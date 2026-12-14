import ActionForm from "@/components/ActionForm";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProject } from "@/lib/project";
import { getCurrentRole } from "@/lib/currentRole";
import { fetchAllRows } from "@/lib/fetchAll";
import { parseIdParam } from "@/lib/params";
import ResultsList from "./ResultsList";
import { completeRun, cancelRun } from "../actions";
import { formatId } from "@/lib/displayId";
import { RUN_STATUS_STYLES, OUTCOME_STYLES } from "@/lib/badgeStyles";
import Badge from "@/components/Badge";
import { formatStatusLabel } from "@/lib/formatLabel";
import ConfirmButton from "@/components/ConfirmButton";
import BackLink from "@/components/BackLink";
import ProgressBar from "@/components/ProgressBar";
import Card from "@/components/Card";
import CopyResultsButton from "@/components/CopyResultsButton";
import DevicesPanel from "@/components/DevicesPanel";
import EditRunDevices from "@/components/EditRunDevices";
import LocalTime from "@/components/LocalTime";
import { PAGE } from "@/lib/pageWidths";
import { formatResultsHtml, formatResultsText } from "@/lib/resultsText";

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
// below the results on narrow ones.
function RunActions({ run, pendingCount, totalCount }) {
  return (
    <Card>
      {totalCount === 0 ? (
        <p className="text-sm text-slate-500">
          This run has no test cases, so it cannot be completed. Cancel it and
          start a new one.
        </p>
      ) : pendingCount > 0 ? (
        <p className="text-sm text-slate-500">
          {pendingCount} test case{pendingCount !== 1 ? "s" : ""} still pending
          — mark all results before completing this run.
        </p>
      ) : (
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
      )}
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
    </Card>
  );
}

export default async function RunDetail({ params }) {
  const supabase = await createClient();
  const { code, id: rawId } = await params;
  const project = await getProject(code);
  const id = parseIdParam(rawId);
  if (!id) notFound();

  const [{ data: run }, { data: results, error: resultsError }] = await Promise.all([
    supabase
      .from("test_runs")
      .select("*, suites(name, seq_number)")
      .eq("id", id)
      .eq("project_id", project.id)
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
  if (!run) notFound();
  if (resultsError) throw new Error(resultsError.message);

  // The tester who started the run can change its devices, from their own list.
  const {
    data: { user },
  } = await supabase.auth.getUser();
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
  const totalCount = results.length;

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
  const resultsOptions = shareable && {
    suiteName: run.suites.name,
    productName: project.name,
    buildVersion: run.build_version,
    os: run.os,
    moduleGroups,
    ungrouped,
    devices: run.devices,
    state: run.status,
  };
  const resultsText = shareable ? formatResultsText(resultsOptions) : null;
  const resultsHtml = shareable ? formatResultsHtml(resultsOptions) : null;
  const isActive = run.status === "in_progress";

  return (
    <main className={PAGE.full}>
      <BackLink
        href={`/projects/${project.code}/runs`}
        label="Runs"
      />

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

            <div>
              <p className="mb-2 flex justify-between text-sm">
                <span className="text-slate-500">Progress</span>
                <span className="font-medium text-slate-800">
                  {counts.pass} / {totalCount} passed
                </span>
              </p>
              <ProgressBar counts={counts} total={totalCount} />
              <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                {STATUS_ROWS.map((row) => (
                  <li key={row.key} className="flex items-center gap-2">
                    <span
                      data-segment={row.key}
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: row.color }}
                    />
                    <span className="text-slate-500">{row.label}</span>
                    <span className="ml-auto font-medium text-slate-800">
                      {counts[row.key]}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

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

          {resultsText && (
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
              <CopyResultsButton plainText={resultsText} html={resultsHtml} />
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
              <RunActions
                run={run}
                pendingCount={counts.pending}
                totalCount={results.length}
              />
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
              <RunActions
                run={run}
                pendingCount={counts.pending}
                totalCount={results.length}
              />
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
