import ActionForm from "@/components/ActionForm";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProject } from "@/lib/project";
import { getCurrentRole } from "@/lib/currentRole";
import { getCurrentUser } from "@/lib/currentUser";
import { fetchAllRows } from "@/lib/fetchAll";
import { parseIdParam } from "@/lib/params";
import ResultsList from "./ResultsList";
import {
  RunLiveProvider,
  LiveProgress,
  LiveRunActions,
  LiveCopyResults,
} from "./RunLive";
import { completeRun, cancelRun } from "../actions";
import { formatId } from "@/lib/displayId";
import { RUN_STATUS_STYLES, OUTCOME_STYLES } from "@/lib/badgeStyles";
import Badge from "@/components/Badge";
import { formatStatusLabel } from "@/lib/formatLabel";
import ConfirmButton from "@/components/ConfirmButton";
import BackLink from "@/components/BackLink";
import ProgressBar from "@/components/ProgressBar";
import Card from "@/components/Card";
import DevicesPanel from "@/components/DevicesPanel";
import EditRunDevices from "@/components/EditRunDevices";
import LocalTime from "@/components/LocalTime";
import { PAGE } from "@/lib/pageWidths";

const STATUS_ROWS = [
  { key: "pass", label: "Passed", color: "#059669" },
  { key: "fail", label: "Failed", color: "#dc2626" },
  { key: "blocked", label: "Blocked", color: "#d97706" },
  { key: "skipped", label: "Skipped", color: "#9333ea" },
  { key: "pending", label: "Pending", color: "#cbd5e1" },
];

function MetaRow({ label, value }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-slate-800">{value}</dd>
    </div>
  );
}

// Complete / cancel controls. Shown in the side panel on wide screens and
// below the results on narrow ones. Which part is shown (the "still pending"
// message or the Pass / Fail buttons) follows the results as they are marked.
function RunActions({ run, totalCount }) {
  const complete = (
    <>
      <p className="text-sm font-medium mb-3">Mark this run as:</p>
      <div className="flex gap-3">
        <ActionForm action={completeRun} className="flex-1">
          <input type="hidden" name="runId" value={run.id} />
          <input type="hidden" name="outcome" value="pass" />
          <ConfirmButton
            message="Mark this run as Pass and complete it?"
            variant="success"
            confirmVariant="success"
            confirmLabel="Complete as Pass"
            className="w-full"
          >
            ✓ Pass
          </ConfirmButton>
        </ActionForm>
        <ActionForm action={completeRun} className="flex-1">
          <input type="hidden" name="runId" value={run.id} />
          <input type="hidden" name="outcome" value="fail" />
          <ConfirmButton
            message="Mark this run as Fail and complete it?"
            variant="danger"
            confirmLabel="Complete as Fail"
            className="w-full"
          >
            ✕ Fail
          </ConfirmButton>
        </ActionForm>
      </div>
    </>
  );
  const cancel = (
    <div className="mt-4 pt-4 border-t">
      <ActionForm action={cancelRun}>
        <input type="hidden" name="runId" value={run.id} />
        <ConfirmButton
          message="Cancel this run? This cannot be undone."
          variant="dangerOutline"
          confirmLabel="Cancel run"
          cancelLabel="Keep run"
          className="w-full"
        >
          Cancel This Run
        </ConfirmButton>
      </ActionForm>
    </div>
  );
  return (
    <Card>
      <LiveRunActions
        totalCount={totalCount}
        complete={complete}
        cancel={cancel}
      />
    </Card>
  );
}

export default async function RunDetail({ params }) {
  const supabase = await createClient();
  const { code, id: rawId } = await params;
  const id = parseIdParam(rawId);
  if (!id) notFound();

  // Everything here is independent, so it is read together. (The run is looked
  // up by id alone and checked against the project afterwards.)
  const [project, user, { data: run }, { data: results, error: resultsError }] =
    await Promise.all([
    getProject(code),
    getCurrentUser(supabase),
    supabase
      .from("test_runs")
      .select("*, suites(name, seq_number)")
      .eq("id", id)
      .maybeSingle(),
    // A big run can have more than the 1000 rows one request returns.
    fetchAllRows(() =>
      supabase
        .from("run_results")
        .select("*")
        .eq("test_run_id", id)
        .order("position")
        .order("id"),
    ),
  ]);
  if (!run || run.project_id !== project.id) notFound();
  if (resultsError) throw new Error(resultsError.message);

  // The tester who started the run can change its devices, from their own list.
  const canEditDevices = !!user && run.started_by === user.id;
  // The starter (or an admin) can fill in, complete and cancel an open run;
  // everyone else sees it read-only. The database enforces the same rule.
  const role = canEditDevices ? null : await getCurrentRole(supabase);
  const canManage = canEditDevices || role === "admin";
  const { data: myDevices } = canEditDevices
    ? await supabase
        .from("user_devices")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true })
    : { data: [] };

  const counts = {
    pass: results.filter((r) => r.status === "pass").length,
    fail: results.filter((r) => r.status === "fail").length,
    blocked: results.filter((r) => r.status === "blocked").length,
    skipped: results.filter((r) => r.status === "skipped").length,
    pending: results.filter((r) => r.status === "pending").length,
  };

  // Results are grouped by the module each test case was in when the run
  // started, so moving a case to another module later does not regroup a run.
  const grouped = {};
  const ungrouped = [];
  results.forEach((r) => {
    if (r.module_id) {
      if (!grouped[r.module_id]) {
        grouped[r.module_id] = {
          module: { id: r.module_id, name: r.module_name },
          results: [],
        };
      }
      grouped[r.module_id].results.push(r);
    } else {
      ungrouped.push(r);
    }
  });
  const moduleGroups = Object.values(grouped);

  // The "copy results" content. A finished run, one still in progress and a
  // cancelled one can all be shared; the text says which it is.
  const shareable = ["completed", "in_progress", "cancelled"].includes(
    run.status,
  );
  // Only what the copied text needs goes to the browser (not every result's
  // steps); the text itself is built there from what is marked on screen.
  const slim = ({ id, status, notes }) => ({ id, status, notes });
  const resultsOptions = shareable && {
    suiteName: run.suites.name,
    productName: project.name,
    buildVersion: run.build_version,
    os: run.os,
    moduleGroups: moduleGroups.map((group) => ({
      module: { id: group.module.id, name: group.module.name },
      results: group.results.map(slim),
    })),
    ungrouped: ungrouped.map(slim),
    devices: run.devices,
    state: run.status,
  };
  const isActive = run.status === "in_progress";

  return (
    <main className={PAGE.full}>
      <BackLink
        href={`/projects/${project.code}/runs`}
        label="Runs"
      />

      {/* Keyed by the saved state, so a refresh that brings a different saved
          state (the run completed or cancelled, or changed elsewhere) starts
          the on-screen marks again from it. */}
      <RunLiveProvider
        key={`${run.status}|${counts.pass}.${counts.fail}.${counts.blocked}.${counts.skipped}.${counts.pending}`}
        initial={results.map((r) => ({ id: r.id, status: r.status }))}
      >
      <div className="mt-4 grid gap-8 lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start">
        <aside className="run-aside space-y-4">
          <Card className="space-y-5">
            <div>
              {run.suites.seq_number && (
                <p className="text-sm text-slate-400">
                  {formatId("S", run.suites.seq_number)}
                </p>
              )}
              <h1 className="text-xl">{run.suites.name}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge className={RUN_STATUS_STYLES[run.status]}>
                  {formatStatusLabel(run.status)}
                </Badge>
                {run.outcome && (
                  <Badge className={OUTCOME_STYLES[run.outcome]}>
                    {formatStatusLabel(run.outcome)}
                  </Badge>
                )}
                {run.status === "cancelled" && !run.outcome && (
                  <Badge className="bg-slate-100 text-slate-500">
                    No Outcome
                  </Badge>
                )}
              </div>
            </div>

            <LiveProgress rows={STATUS_ROWS} />

            <dl className="space-y-2 border-t pt-4 text-sm">
              <MetaRow label="Tester" value={run.tester_name} />
              {run.os && <MetaRow label="OS" value={run.os} />}
              {run.build_version && (
                <MetaRow label="Build" value={run.build_version} />
              )}
              <MetaRow
                label="Started"
                value={<LocalTime value={run.started_at} />}
              />
              {run.completed_at && (
                <MetaRow
                  label="Completed"
                  value={<LocalTime value={run.completed_at} />}
                />
              )}
            </dl>
          </Card>

          <DevicesPanel
            devices={run.devices}
            editor={
              canEditDevices ? (
                <EditRunDevices
                  runId={run.id}
                  devices={myDevices ?? []}
                  current={run.devices}
                />
              ) : null
            }
          />

          {resultsOptions && (
            <Card className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-700">
                Share results
              </h3>
              {run.status !== "completed" && (
                <p className="text-xs font-medium text-amber-700">
                  {"\u26a0\ufe0f "}
                  {run.status === "in_progress"
                    ? "This run is still in progress. The copied text says so."
                    : "This run was cancelled before it finished. The copied text says so."}
                </p>
              )}
              <p className="text-xs text-slate-500">
                Fill in the [bracketed] parts after pasting.
              </p>
              <LiveCopyResults options={resultsOptions} />
            </Card>
          )}

          {isActive && !canManage && (
            <Card>
              <p className="text-sm text-slate-500">
                Only {run.tester_name} or an admin can change this run. You are
                viewing it read-only.
              </p>
            </Card>
          )}

          {isActive && canManage && (
            <div className="hidden lg:block">
              <RunActions run={run} totalCount={results.length} />
            </div>
          )}
        </aside>

        <div className="min-w-0">
          <ResultsList
            moduleGroups={moduleGroups}
            ungroupedResults={ungrouped}
            runId={id}
            isLocked={!isActive || !canManage}
          />

          {isActive && canManage && (
            <div className="mt-6 lg:hidden">
              <RunActions run={run} totalCount={results.length} />
            </div>
          )}
        </div>
      </div>
      </RunLiveProvider>
    </main>
  );
}
