"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useMemo,
  useState,
} from "react";
import { createPortal } from "react-dom";
import Badge from "./Badge";
import Button from "./Button";
import Modal from "./Modal";
import SearchInput from "./SearchInput";
import {
  ChevronRightIcon,
  CloseIcon,
  PlusIcon,
} from "./icons";
import { PRIORITY_STYLES } from "@/lib/badgeStyles";
import { formatId } from "@/lib/displayId";
import { formatStatusLabel } from "@/lib/formatLabel";
import { filterCases, groupCases, MAX_ROWS } from "@/lib/pickerFilter";
import { PRIORITIES } from "@/lib/testCaseValidation";

// Checkbox colour as an inline style: no new class name needed.
const ACCENT = { accentColor: "var(--color-primary)" };

const PRIORITY_CHIPS = [
  ["", "All"],
  ...[...PRIORITIES].reverse().map((p) => [p, formatStatusLabel(p)]),
];

function Row({ tc, prefix, checked, onToggle, showModules }) {
  return (
    <label
      className={`flex cursor-pointer items-center gap-3 px-3 py-2 text-sm ${
        checked ? "bg-primary-light" : "hover:bg-slate-50"
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={() => onToggle(tc.id)}
        className="h-4 w-4 shrink-0"
        style={ACCENT}
      />
      <span className="w-16 shrink-0 font-mono text-xs text-slate-500">
        {formatId(prefix, tc.seq_number)}
      </span>
      <span className="min-w-0 flex-1 truncate" title={tc.title}>
        {tc.title}
      </span>
      {showModules && tc.modules.length > 0 && (
        <span className="hidden shrink-0 items-center gap-1 md:flex">
          {tc.modules.slice(0, 2).map((m) => (
            <span
              key={m.id}
              className="rounded-full border px-2 py-0.5 text-xs text-slate-600"
            >
              {m.name}
            </span>
          ))}
          {tc.modules.length > 2 && (
            <span className="text-xs text-slate-500">
              +{tc.modules.length - 2}
            </span>
          )}
        </span>
      )}
      <Badge className={PRIORITY_STYLES[tc.priority]}>
        {formatStatusLabel(tc.priority)}
      </Badge>
    </label>
  );
}

function TooMany({ shown, total }) {
  if (total <= shown) return null;
  return (
    <p className="px-3 py-2 text-xs text-slate-500">
      Showing the first {shown} of {total}. Search to narrow the list.
    </p>
  );
}

function DialogBody({
  action,
  parentField,
  parentId,
  parentName,
  parentLabel,
  cases,
  casePrefix,
  grouped,
  onClose,
  // Collect mode (the create screens): no server action. The chosen ids are
  // handed to onConfirm and the parent keeps them until it is submitted.
  onConfirm = null,
  initialSelected = [],
}) {
  const collect = typeof onConfirm === "function";
  const [search, setSearch] = useState("");
  const [priority, setPriority] = useState("");
  const [onlyUnassigned, setOnlyUnassigned] = useState(false);
  // The selection lives here, not in the checkboxes, so searching, filtering
  // or collapsing a group can never lose it.
  const [selected, setSelected] = useState(() => new Set(initialSelected));
  const [openGroups, setOpenGroups] = useState(() => new Set());

  // The action reports problems as { error }; success closes the dialog.
  const [state, formAction, isPending] = useActionState(
    async (_previous, formData) => (await action(formData)) ?? null,
    null,
  );
  useEffect(() => {
    if (state && !state.error) onClose();
  }, [state, onClose]);

  // Submitted by hand instead of <form action={...}>: React resets a form after
  // its action finishes, which would un-tick the checkboxes after an error
  // while the selection (and the counter) still has them.
  function handleSubmit(event) {
    event.preventDefault();
    if (collect) {
      // Stop here: this dialog sits inside a page that has its own form.
      event.stopPropagation();
      onConfirm([...selected]);
      onClose();
      return;
    }
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  const filtered = useMemo(
    () =>
      filterCases(cases, {
        search,
        priority,
        onlyUnassigned,
        prefix: casePrefix,
      }),
    [cases, search, priority, onlyUnassigned, casePrefix],
  );
  const groups = useMemo(
    () => (grouped ? groupCases(filtered) : null),
    [grouped, filtered],
  );
  const isFiltering = search.trim() !== "" || priority !== "" || onlyUnassigned;

  function toggle(id) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function selectMany(ids) {
    setSelected((previous) => new Set([...previous, ...ids]));
  }
  function toggleGroup(key) {
    setOpenGroups((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const row = (tc) => (
    <Row
      key={tc.id}
      tc={tc}
      prefix={casePrefix}
      checked={selected.has(tc.id)}
      onToggle={toggle}
      showModules={!grouped}
    />
  );

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col"
      style={{ maxHeight: "80vh" }}
    >
      {!collect && <input type="hidden" name={parentField} value={parentId} />}
      {!collect &&
        [...selected].map((id) => (
          <input key={id} type="hidden" name="testCaseIds" value={id} />
        ))}

      <div style={{ paddingRight: 32 }}>
        <h2 className="text-lg font-semibold">Add test cases</h2>
        <p className="text-sm text-slate-500">to {parentName}</p>
      </div>

      <SearchInput
        className="mt-4"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        // Enter must not submit the form while searching.
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault();
          // Escape clears a search first; it closes the dialog only when the
          // box is already empty.
          if (e.key === "Escape" && search) {
            e.preventDefault();
            e.stopPropagation();
            setSearch("");
          }
        }}
        placeholder={`Search by title or ID, e.g. ${casePrefix}-12`}
        ariaLabel="Search test cases"
      />

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {PRIORITY_CHIPS.map(([value, label]) => (
          <button
            key={value || "all"}
            type="button"
            aria-pressed={priority === value}
            onClick={() => setPriority(value)}
            className={`rounded-full border px-3 py-1 text-xs font-medium ${
              priority === value
                ? "border-primary bg-primary text-white"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            {label}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={onlyUnassigned}
            onChange={(e) => setOnlyUnassigned(e.target.checked)}
            className="h-4 w-4"
            style={ACCENT}
          />
          Not in any module
        </label>
      </div>

      <div className="mt-4 flex min-h-0 flex-1 flex-col overflow-hidden rounded border">
        <div className="flex items-center justify-between gap-3 border-b px-3 py-2 text-xs text-slate-500">
          <span>
            {isFiltering
              ? `${filtered.length} of ${cases.length} test cases match`
              : collect
                ? `${cases.length} test cases available`
                : `${cases.length} test cases not in this ${parentLabel}`}
          </span>
          <span className="flex items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              disabled={filtered.length === 0}
              onClick={() => selectMany(filtered.map((tc) => tc.id))}
            >
              Select all {filtered.length}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={selected.size === 0}
              onClick={() => setSelected(new Set())}
            >
              Clear
            </Button>
          </span>
        </div>

        <div className="min-h-0 flex-1 divide-y overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-500">
              No test cases match. Try a different search or clear the filters.
            </p>
          ) : groups ? (
            groups.map((group) => {
              const isOpen = isFiltering || openGroups.has(group.key);
              return (
                <div key={group.key}>
                  <div className="flex items-center justify-between bg-slate-50 px-3 py-2">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => toggleGroup(group.key)}
                      className="flex items-center gap-2 text-sm font-medium text-slate-700"
                    >
                      <ChevronRightIcon
                        size={16}
                        className={`transition-transform duration-200 ${
                          isOpen ? "rotate-90" : ""
                        }`}
                      />
                      {group.label} ({group.cases.length})
                    </button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => selectMany(group.cases.map((tc) => tc.id))}
                    >
                      Select all {group.cases.length}
                    </Button>
                  </div>
                  {isOpen && (
                    <div className="expand-in divide-y border-t">
                      {group.cases.slice(0, MAX_ROWS).map(row)}
                      <TooMany shown={MAX_ROWS} total={group.cases.length} />
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <>
              {filtered.slice(0, MAX_ROWS).map(row)}
              <TooMany shown={MAX_ROWS} total={filtered.length} />
            </>
          )}
        </div>
      </div>

      {state?.error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {state.error}
        </p>
      )}

      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="text-sm text-slate-600" aria-live="polite">
          {selected.size} selected
        </p>
        <div className="flex items-center gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={!collect && selected.size === 0}
            loading={isPending}
          >
            {isPending
              ? "Adding..."
              : collect
                ? selected.size === 0
                  ? "Done"
                  : `Use ${selected.size} test case${selected.size === 1 ? "" : "s"}`
                : `Add ${selected.size} test case${selected.size === 1 ? "" : "s"}`}
          </Button>
        </div>
      </div>

      {/* Last in the page order so the search box gets the focus when it opens. */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute right-3 top-3 rounded p-2 text-slate-500 hover:bg-slate-100"
      >
        <CloseIcon size={18} />
      </button>
    </form>
  );
}

// The "Add test cases" button and its dialog, for a module or a suite.
//   cases    the test cases that are NOT in it yet:
//            [{ id, seq_number, title, priority, modules: [{ id, name }] }]
//   grouped  true on a suite: rows sit under collapsible module headings
export default function AddTestCasesDialog({
  action,
  parentField,
  parentId,
  parentName,
  parentLabel,
  cases,
  casePrefix,
  grouped = false,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const isEmpty = cases.length === 0;

  return (
    <>
      <Button
        type="button"
        onClick={() => setIsOpen(true)}
        disabled={isEmpty}
        title={
          isEmpty
            ? `Every test case is already in this ${parentLabel}.`
            : undefined
        }
      >
        <PlusIcon size={16} className="mr-1.5" />
        Add test cases
      </Button>
      {isOpen && (
        <Modal
          label="Add test cases"
          size="lg"
          onClose={() => setIsOpen(false)}
        >
          <DialogBody
            action={action}
            parentField={parentField}
            parentId={parentId}
            parentName={parentName}
            parentLabel={parentLabel}
            cases={cases}
            casePrefix={casePrefix}
            grouped={grouped}
            onClose={() => setIsOpen(false)}
          />
        </Modal>
      )}
    </>
  );
}

// The same picker for the "new module" and "new suite" screens. It is drawn
// into document.body, outside the page's own form, so it can never submit it.
export function CasePickerDialog({
  cases,
  casePrefix,
  grouped = false,
  parentName,
  parentLabel,
  initialSelected,
  onConfirm,
  onClose,
}) {
  return createPortal(
    <Modal label="Add test cases" size="lg" onClose={onClose}>
      <DialogBody
        action={null}
        parentField=""
        parentId=""
        parentName={parentName}
        parentLabel={parentLabel}
        cases={cases}
        casePrefix={casePrefix}
        grouped={grouped}
        initialSelected={initialSelected}
        onConfirm={onConfirm}
        onClose={onClose}
      />
    </Modal>,
    document.body,
  );
}
