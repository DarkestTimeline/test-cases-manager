// Search, filtering and grouping for the "Add test cases" dialog. Plain
// functions, so they can be tested without a browser.
import { formatId } from "./displayId";

// The dialog draws at most this many rows (per list or group); the search box
// is how you reach the rest.
export const MAX_ROWS = 300;

// cases: [{ id, seq_number, title, priority, modules: [{ id, name }] }]
export function filterCases(
  cases,
  { search = "", priority = "", onlyUnassigned = false, prefix = "" } = {},
) {
  const term = search.trim().toLowerCase();
  return cases.filter((tc) => {
    if (priority && tc.priority !== priority) return false;
    if (onlyUnassigned && tc.modules.length > 0) return false;
    if (!term) return true;
    const id = (formatId(prefix, tc.seq_number) ?? "").toLowerCase();
    return tc.title.toLowerCase().includes(term) || id.includes(term);
  });
}

// Groups by the first module of each case (A-Z, the same rule a run uses);
// cases that are in no module go last.
export function groupCases(cases) {
  const groups = new Map();
  for (const tc of cases) {
    const mod = tc.modules[0] ?? null;
    const key = mod ? mod.id : "none";
    if (!groups.has(key)) {
      groups.set(key, { key, label: mod ? mod.name : "No module", cases: [] });
    }
    groups.get(key).cases.push(tc);
  }
  return [...groups.values()].sort(
    (a, b) =>
      (a.key === "none") - (b.key === "none") ||
      a.label.toLowerCase().localeCompare(b.label.toLowerCase()),
  );
}
