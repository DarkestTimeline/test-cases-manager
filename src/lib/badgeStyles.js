export const STATUS_STYLES = {
  pending: "bg-slate-100 text-slate-700",
  pass: "bg-emerald-100 text-emerald-700",
  fail: "bg-red-100 text-red-700",
  blocked: "bg-amber-100 text-amber-700",
  skipped: "bg-purple-100 text-purple-700",
};

export const RUN_STATUS_STYLES = {
  in_progress: "bg-primary-light text-primary",
  completed: "bg-dark text-white",
  cancelled: "bg-orange-100 text-orange-700",
};

export const OUTCOME_STYLES = {
  pass: "bg-emerald-100 text-emerald-700",
  fail: "bg-red-100 text-red-700",
  cancelled: "bg-slate-200 text-slate-600",
};

export const PRIORITY_STYLES = {
  low: "bg-slate-100 text-slate-600",
  medium: "bg-primary-light text-primary",
  high: "bg-amber-100 text-amber-700",
  critical: "bg-red-100 text-red-700",
};

// The coloured left edge and faint tint of a resolved card: used by the test
// cases of a run, and by the steps inside them.
export const RESOLVED_ACCENT = {
  pass: "border-l-4 border-l-success bg-success/5",
  fail: "border-l-4 border-l-danger bg-danger/5",
  blocked: "border-l-4 border-l-warning bg-warning/5",
  skipped: "border-l-4 border-l-skip bg-skip/5",
};
