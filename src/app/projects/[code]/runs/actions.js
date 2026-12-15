"use server";

import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/currentUser";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fetchAllRows } from "@/lib/fetchAll";
import { MAX_RUN_FIELD_LENGTH } from "@/lib/limits";
import { findProjectByCode } from "@/lib/projectAction";
import { parseIdParam } from "@/lib/params";
import { blockIdsIn, cleanSteps, expandSteps, normalizeSteps } from "@/lib/steps";
import { fetchBlocksById } from "@/lib/stepBlocks";
import { cleanStoredRichText } from "@/lib/richText";
import { deviceSnapshot } from "@/lib/deviceFormat";
import { STEP_STATUSES } from "@/lib/stepResults";

const LIST_PATH = "/projects/[code]/runs";
const RUN_PATH = "/projects/[code]/runs/[id]";

const RESULT_STATUSES = ["pending", "pass", "fail", "blocked", "skipped"];
const RUN_OUTCOMES = ["pass", "fail"];
// A run can only be changed by whoever started it, or by an admin. The
// database enforces the same rule; checking here first gives a readable message.
const NOT_YOUR_RUN =
  "Only the person who started this run, or an admin, can change it.";

async function loadRunForEdit(supabase, runId) {
  const { data: run } = await supabase
    .from("test_runs")
    .select("status, started_by")
    .eq("id", runId)
    .single();
  if (!run) return { run: null, canEdit: false };

  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub ?? null;
  let canEdit = !!userId && run.started_by === userId;
  if (!canEdit && userId) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", userId)
      .single();
    canEdit = profile?.role === "admin";
  }
  return { run, canEdit };
}

// Used after an update touched no rows. The database policies already allow the
// change only for the starter or an admin of a run that is in progress, so
// there is no need to check that BEFORE every click: this looks up the reason
// only when something was actually refused.
async function explainRefusedUpdate(supabase, runId) {
  const { run, canEdit } = await loadRunForEdit(supabase, runId);
  if (run?.status !== "in_progress") {
    return "This run is locked and cannot be edited.";
  }
  if (!canEdit) return NOT_YOUR_RUN;
  return "That result does not belong to this run.";
}

const NO_CASES_MESSAGE =
  "This suite has no active test cases, so there is nothing to run. Add test cases to it first.";

// Active suites of a project, for the "Start a run" dialog, each with the
// number of test cases a run of it would contain (archived cases are skipped).
// Also returns the signed-in user's devices, so the dialog can offer them.
export async function getProjectSuites(projectCode) {
  const supabase = await createClient();
  const project = await findProjectByCode(supabase, projectCode);
  if (!project) {
    return { error: "This project is archived or no longer exists." };
  }

  // The suites, the number of test cases each would run (archived cases are
  // skipped; one grouped query instead of one count per suite), the signed-in
  // user and their devices are independent, so they are read together.
  const user = await getCurrentUser(supabase);
  if (!user) return { error: "You are signed out. Sign in again and retry." };

  const [suitesResult, countsResult, devicesResult] = await Promise.all([
    supabase
      .from("suites")
      .select("id, name")
      .eq("project_id", project.id)
      .is("archived_at", null)
      .order("name"),
    supabase.rpc("suite_case_counts", { p_project_id: project.id }),
    supabase
      .from("user_devices")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true }),
  ]);
  if (suitesResult.error) return { error: suitesResult.error.message };
  if (countsResult.error) return { error: countsResult.error.message };
  if (devicesResult.error) return { error: devicesResult.error.message };

  const countBySuite = new Map(
    countsResult.data.map((row) => [row.suite_id, Number(row.case_count)]),
  );
  return {
    suites: suitesResult.data.map((suite) => ({
      ...suite,
      caseCount: countBySuite.get(suite.id) ?? 0,
    })),
    devices: devicesResult.data ?? [],
  };
}

// Used with useActionState: expected problems come back as { error } so the
// dialog can show them; success redirects to the new run.
export async function startRun(prevState, formData) {
  const supabase = await createClient();
  const suiteId = parseIdParam(formData.get("suiteId"));
  const os = formData.get("os");
  const buildVersion = formData.get("build_version");
  if (!suiteId) return { error: "Choose a suite to run." };
  if (
    String(os ?? "").length > MAX_RUN_FIELD_LENGTH ||
    String(buildVersion ?? "").length > MAX_RUN_FIELD_LENGTH
  ) {
    return {
      error: `The OS and the build version must each be ${MAX_RUN_FIELD_LENGTH} characters or fewer.`,
    };
  }

  // Read everything the run needs BEFORE writing anything, so a failed read
  // cannot leave an empty run behind.
  // The run belongs to the same project as its suite.
  const { data: suite, error: suiteError } = await supabase
    .from("suites")
    .select("project_id, projects(code)")
    .eq("id", suiteId)
    .single();
  if (suiteError || !suite) return { error: "That suite could not be found." };

  const user = await getCurrentUser(supabase);
  if (!user) return { error: "You are signed out. Sign in again and retry." };
  const [{ data: profile }, selected] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name")
      .eq("id", user.id)
      .single(),
    readSelectedDevices(supabase, user.id, formData),
  ]);
  if (selected.error) return { error: selected.error };
  const devices = selected.devices;

  // Archived test cases stay linked to their suites but are not run. Only the
  // steps are needed here: the database takes everything else (which cases, in
  // what order, their titles, codes and modules) from the suite itself, and
  // refuses to start the run if this list is not complete.
  const { data: linkedCases, error: linkedError } = await fetchAllRows(() =>
    supabase
      .from("suite_cases")
      .select("test_case_id, test_cases!inner(steps)")
      .eq("suite_id", suiteId)
      .is("test_cases.archived_at", null)
      .order("position")
      .order("test_case_id"),
  );
  if (linkedError) return { error: `Could not read the suite: ${linkedError.message}` };
  if (linkedCases.length === 0) return { error: NO_CASES_MESSAGE };

  // Step Block references are expanded into plain steps right now, so the run
  // keeps the steps as they are at this moment, whatever happens to the blocks
  // (or the test cases) later.
  const caseSteps = linkedCases.map((lc) =>
    normalizeSteps(cleanSteps(lc.test_cases.steps)),
  );
  const blockIds = [...new Set(caseSteps.flatMap((steps) => blockIdsIn(steps)))];
  const { byId: blocksById, error: blocksError } = await fetchBlocksById(
    supabase,
    suite.project_id,
    blockIds,
  );
  if (blocksError) {
    return { error: `Could not read the step blocks: ${blocksError.message}` };
  }

  // Now write, in ONE database call: start_run() creates the run and all its
  // results in a single transaction, so a failure can never leave an empty run.
  const results = linkedCases.map((lc, index) => ({
    test_case_id: lc.test_case_id,
    steps: expandSteps(caseSteps[index], blocksById, { withMeta: true }),
  }));

  // start_run_with_devices() calls start_run() and then saves the devices on
  // the run, all in the same transaction.
  const { data: runId, error: runError } = await supabase.rpc(
    "start_run_with_devices",
    {
      p_suite_id: suiteId,
      p_tester_name: profile?.display_name || user.email,
      p_os: os,
      p_build_version: buildVersion,
      p_results: results,
      p_devices: devices,
    },
  );
  if (runError) return { error: `Could not start the run: ${runError.message}` };

  revalidatePath(LIST_PATH, "page");
  redirect(`/projects/${suite.projects.code}/runs/${runId}`);
}

// Both return { error } (null when it worked); the page shows the message.
export async function completeRun(formData) {
  const supabase = await createClient();
  const runId = parseIdParam(formData.get("runId"));
  const outcome = formData.get("outcome");
  if (!runId) return { error: "That run could not be found." };
  if (!RUN_OUTCOMES.includes(outcome)) {
    return { error: "A run can only be marked Pass or Fail." };
  }

  const { run, canEdit } = await loadRunForEdit(supabase, runId);
  if (run?.status !== "in_progress") {
    return { error: "This run is not in progress and cannot be completed." };
  }
  if (!canEdit) return { error: NOT_YOUR_RUN };

  const { count: pendingCount } = await supabase
    .from("run_results")
    .select("*", { count: "exact", head: true })
    .eq("test_run_id", runId)
    .eq("status", "pending");
  if (pendingCount > 0) {
    return { error: "Cannot complete a run with pending test cases." };
  }

  const { count: totalCount } = await supabase
    .from("run_results")
    .select("*", { count: "exact", head: true })
    .eq("test_run_id", runId);
  if (!totalCount) {
    return {
      error:
        "This run has no test cases, so it cannot be completed. Cancel it instead.",
    };
  }

  const { data: completed, error } = await supabase
    .from("test_runs")
    .update({
      status: "completed",
      outcome,
      completed_at: new Date().toISOString(),
    })
    .eq("id", runId)
    .select("id");
  if (error) return { error: error.message };
  if (!completed || completed.length === 0) return { error: NOT_YOUR_RUN };

  revalidatePath(RUN_PATH, "page");
  revalidatePath(LIST_PATH, "page");
  return { error: null };
}

export async function cancelRun(formData) {
  const supabase = await createClient();
  const runId = parseIdParam(formData.get("runId"));
  if (!runId) return { error: "That run could not be found." };

  const { run, canEdit } = await loadRunForEdit(supabase, runId);
  if (run?.status !== "in_progress") {
    return { error: "This run is not in progress and cannot be cancelled." };
  }
  if (!canEdit) return { error: NOT_YOUR_RUN };

  const { data: cancelled, error } = await supabase
    .from("test_runs")
    .update({ status: "cancelled", completed_at: new Date().toISOString() })
    .eq("id", runId)
    .select("id");
  if (error) return { error: error.message };
  if (!cancelled || cancelled.length === 0) return { error: NOT_YOUR_RUN };

  revalidatePath(RUN_PATH, "page");
  revalidatePath(LIST_PATH, "page");
  return { error: null };
}

// The devices ticked in a form, as copies to store on a run. They are read from
// the database (only this user's own, whatever the form sent) and copied as
// they are right now. Returns { devices } or { error }.
async function readSelectedDevices(supabase, userId, formData) {
  const deviceIds = formData.getAll("deviceId").map(parseIdParam).filter(Boolean);
  if (deviceIds.length === 0) return { devices: [] };

  const { data: rows, error } = await supabase
    .from("user_devices")
    .select("*")
    .eq("user_id", userId)
    .in("id", deviceIds)
    .order("created_at", { ascending: true });
  if (error) return { error: `Could not read your devices: ${error.message}` };
  return { devices: rows.map(deviceSnapshot) };
}

// Replaces the devices saved on a run (in progress, completed or cancelled).
// Only the tester who started the run may do this. Used with useActionState.
export async function updateRunDevices(prevState, formData) {
  const runId = parseIdParam(formData.get("runId"));
  if (!runId) {
    return { error: "This run could not be identified. Reload the page and try again." };
  }

  const supabase = await createClient();
  const user = await getCurrentUser(supabase);
  if (!user) return { error: "You are signed out. Sign in again and retry." };

  const { data: run } = await supabase
    .from("test_runs")
    .select("started_by")
    .eq("id", runId)
    .maybeSingle();
  if (!run) return { error: "This run no longer exists." };
  if (run.started_by !== user.id) {
    return { error: "Only the tester who started this run can change its devices." };
  }

  const selected = await readSelectedDevices(supabase, user.id, formData);
  if (selected.error) return { error: selected.error };

  const { data: updated, error } = await supabase
    .from("test_runs")
    .update({ devices: selected.devices })
    .eq("id", runId)
    .select("id");
  if (error) return { error: `Could not save the devices: ${error.message}` };
  if (!updated || updated.length === 0) {
    return { error: "The devices could not be saved. This run may be locked." };
  }

  revalidatePath(RUN_PATH, "page");
  // savedAt differs on every save, so the dialog can tell a new save happened.
  return { error: null, savedAt: Date.now() };
}

// Returns { ok: true }, or { error } with a message the page can show: a thrown
// error would reach the browser without its message in production.
export async function updateResult({ resultId, status, notes, runId }) {
  if (!RESULT_STATUSES.includes(status)) {
    return { error: "That is not a valid result status." };
  }
  if (!parseIdParam(resultId) || !parseIdParam(runId)) {
    return { error: "This result could not be identified. Reload the page." };
  }

  const supabase = await createClient();

  // The database allows this update only for the starter (or an admin) of a run
  // that is in progress, and only for a result of that run, so it is simply
  // attempted. If nothing was changed, the reason is looked up afterwards.
  const { data: updated, error } = await supabase
    .from("run_results")
    // Notes are rich text: stored as clean JSON, or plain text for older notes.
    // Setting the case result by hand takes it over from the step results
    // (marking a step again hands it back).
    .update({ status, status_overridden: true, notes: cleanStoredRichText(notes) })
    .eq("id", resultId)
    .eq("test_run_id", runId)
    .select("id");
  if (error) return { error: error.message };
  if (!updated || updated.length === 0) {
    return { error: await explainRefusedUpdate(supabase, runId) };
  }

  // No revalidatePath here: the run page keeps the marked statuses on screen
  // itself, and re-rendering the whole page after every click was the slowest
  // part of marking results.
  return { ok: true };
}

// Saves only the note of a result, so that saving a note can never change the
// result itself. Returns { ok: true } or { error }.
export async function updateResultNotes({ resultId, runId, notes }) {
  if (!parseIdParam(resultId) || !parseIdParam(runId)) {
    return { error: "This result could not be identified. Reload the page." };
  }

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from("run_results")
    .update({ notes: cleanStoredRichText(notes) })
    .eq("id", resultId)
    .eq("test_run_id", runId)
    .select("id");
  if (error) return { error: error.message };
  if (!updated || updated.length === 0) {
    return { error: await explainRefusedUpdate(supabase, runId) };
  }

  return { ok: true };
}

// Sets (or, with status null, clears) the result of one step of a test case in
// a run. The database function set_step_result() saves it and rolls the case
// status up from its steps in one atomic call; the new case status comes back
// as { ok: true, status }, or { error } with a message the page can show.
export async function updateStepResult({ resultId, runId, stepId, status }) {
  if (status !== null && !STEP_STATUSES.includes(status)) {
    return { error: "That is not a valid result status." };
  }
  if (!parseIdParam(resultId) || !parseIdParam(runId)) {
    return { error: "This result could not be identified. Reload the page." };
  }
  if (typeof stepId !== "string" || stepId.length === 0 || stepId.length > 64) {
    return { error: "This step could not be identified. Reload the page." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_step_result", {
    p_result_id: resultId,
    p_run_id: runId,
    p_step_id: stepId,
    p_status: status,
  });
  if (error) return { error: error.message };

  return { ok: true, status: data };
}
