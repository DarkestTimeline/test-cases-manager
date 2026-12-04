// Per-step results in a test run.
//
// run_results.step_results is an object keyed by the step's id (the ids in the
// run's own steps snapshot):
//   { "<step id>": { "status": "pass" | "fail" | "blocked" | "skipped" } }
// A step with no entry is pending. Pure JavaScript, so it runs in the browser
// and in server code alike.

export const STEP_STATUSES = ["pass", "fail", "blocked", "skipped"];

// The status marked on a step, or null when it has none yet.
export function stepStatusOf(stepResults, stepId) {
  return stepResults?.[stepId]?.status ?? null;
}

// The case status that follows from its steps. This MUST give the same answer
// as the rollup_step_status() database function (migration 007): the browser
// uses it to update the screen at once, and the database stores the real value.
//   any step failed                  -> fail
//   else any step blocked            -> blocked
//   else some step has no result     -> pending
//   else at least one step passed    -> pass
//   else (every step skipped)        -> skipped
export function rollupStepStatus(steps, stepResults) {
  if (!steps || steps.length === 0) return "pending";
  const counts = { pass: 0, fail: 0, blocked: 0, skipped: 0, pending: 0 };
  for (const step of steps) {
    counts[stepStatusOf(stepResults, step.id) ?? "pending"] += 1;
  }
  if (counts.fail > 0) return "fail";
  if (counts.blocked > 0) return "blocked";
  if (counts.pending > 0) return "pending";
  if (counts.pass > 0) return "pass";
  return "skipped";
}
