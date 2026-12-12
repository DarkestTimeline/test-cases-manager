// Logic for the list of test cases inside a module or suite. Plain functions, so
// they can be tested without a browser.
//
// An item is { id, testCase: { id, seq_number, title, priority, archived_at },
// module: { id, name } | null }. id is the id of the link row, and module is the
// case's first module by name (the same rule a run uses), or null.
import { formatId } from "./displayId";

export const PRIORITY_ORDER = ["critical", "high", "medium", "low"];

export function summarizeItems(items) {
  const byPriority = {};
  let archived = 0;
  for (const { testCase } of items) {
    byPriority[testCase.priority] = (byPriority[testCase.priority] ?? 0) + 1;
    if (testCase.archived_at) archived += 1;
  }
  return { total: items.length, archived, byPriority };
}

export function filterItems(items, term, prefix = "") {
  const needle = term.trim().toLowerCase();
  if (!needle) return items;
  return items.filter(({ testCase }) => {
    const id = (formatId(prefix, testCase.seq_number) ?? "").toLowerCase();
    return testCase.title.toLowerCase().includes(needle) || id.includes(needle);
  });
}

const keyOf = (item) => (item.module ? item.module.id : "none");

// Groups by module, in the order each module first appears (the order a run
// shows its sections in). Cases that are in no module go last.
export function groupItems(items) {
  const groups = new Map();
  for (const item of items) {
    const key = keyOf(item);
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        label: item.module ? item.module.name : "No module",
        items: [],
      });
    }
    groups.get(key).items.push(item);
  }
  const list = [...groups.values()];
  return [
    ...list.filter((group) => group.key !== "none"),
    ...list.filter((group) => group.key === "none"),
  ];
}

function move(list, from, to) {
  const copy = [...list];
  const [moved] = copy.splice(from, 1);
  copy.splice(to, 0, moved);
  return copy;
}

// Dragging in the flat list: the whole list is reordered.
export function moveFlat(all, activeId, overId) {
  const from = all.findIndex((item) => item.id === activeId);
  const to = all.findIndex((item) => item.id === overId);
  if (from < 0 || to < 0 || from === to) return all;
  return move(all, from, to);
}

// Dragging inside a group: the group's cases are reordered among the places
// they already occupy in the whole list. Other cases never move, so the order
// of the groups themselves does not change. Dropping on another group does
// nothing (returns the same array).
export function moveWithinGroup(all, activeId, overId) {
  const active = all.find((item) => item.id === activeId);
  const over = all.find((item) => item.id === overId);
  if (!active || !over || keyOf(active) !== keyOf(over)) return all;

  const slots = [];
  const members = [];
  all.forEach((item, index) => {
    if (keyOf(item) === keyOf(active)) {
      slots.push(index);
      members.push(item);
    }
  });
  const from = members.findIndex((item) => item.id === activeId);
  const to = members.findIndex((item) => item.id === overId);
  if (from === to) return all;

  const reordered = move(members, from, to);
  const next = [...all];
  slots.forEach((slot, i) => {
    next[slot] = reordered[i];
  });
  return next;
}
