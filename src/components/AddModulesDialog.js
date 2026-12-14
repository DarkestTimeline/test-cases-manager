"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useMemo,
  useState,
} from "react";
import { createPortal } from "react-dom";
import Button from "./Button";
import Modal from "./Modal";
import { ModulesIcon } from "./icons";

// Checkbox colour as an inline style: no new class name needed.
const ACCENT = { accentColor: "var(--color-primary)" };

// The modules found in a list of test cases ({ id, modules: [{ id, name }] }),
// each with the ids of the test cases it holds, A-Z.
export function moduleGroups(cases) {
  const map = new Map();
  for (const tc of cases) {
    for (const mod of tc.modules ?? []) {
      if (!map.has(mod.id)) map.set(mod.id, { id: mod.id, name: mod.name, caseIds: [] });
      map.get(mod.id).caseIds.push(tc.id);
    }
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function ModulesBody({
  cases,
  parentName,
  note,
  submitLabel,
  pending = false,
  error = null,
  onSubmit,
  onClose,
}) {
  const groups = useMemo(() => moduleGroups(cases), [cases]);
  const [chosen, setChosen] = useState(() => new Set());

  // A test case that is in two chosen modules is counted (and added) once.
  const ids = useMemo(() => {
    const set = new Set();
    for (const group of groups) {
      if (chosen.has(group.id)) group.caseIds.forEach((id) => set.add(id));
    }
    return [...set];
  }, [groups, chosen]);

  function toggle(id) {
    setChosen((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        // This dialog can sit inside a page that has its own form.
        event.stopPropagation();
        onSubmit(ids);
      }}
      className="flex flex-col"
      style={{ maxHeight: "80vh" }}
    >
      <h2 className="text-lg font-semibold">Add modules</h2>
      <p className="text-sm text-slate-500">to {parentName}</p>
      <p className="mt-3 text-sm text-slate-600">{note}</p>

      <div className="mt-4 min-h-0 flex-1 overflow-y-auto rounded border">
        {groups.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500">
            There are no modules with test cases to add.
          </p>
        ) : (
          <ul className="divide-y">
            {groups.map((group) => (
              <li key={group.id}>
                <label
                  className={`flex cursor-pointer items-center gap-3 px-3 py-2 text-sm ${
                    chosen.has(group.id) ? "bg-primary-light" : "hover:bg-slate-50"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={chosen.has(group.id)}
                    onChange={() => toggle(group.id)}
                    className="h-4 w-4 shrink-0"
                    style={ACCENT}
                  />
                  <span className="min-w-0 flex-1 truncate" title={group.name}>
                    {group.name}
                  </span>
                  <span className="shrink-0 text-xs text-slate-500">
                    {plural(group.caseIds.length, "test case")}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600" aria-live="polite">
          {plural(chosen.size, "module")} · {plural(ids.length, "test case")}
        </p>
        <div className="flex items-center gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={chosen.size === 0 || pending}>
            {pending ? "Adding..." : submitLabel(ids.length)}
          </Button>
        </div>
      </div>
    </form>
  );
}

// For the "new suite" screen: no server action, the test cases of the chosen
// modules are handed to onConfirm. Drawn into document.body, outside the
// page's own form.
export function ModulesPickerDialog({ cases, parentName, onConfirm, onClose }) {
  return createPortal(
    <Modal label="Add modules" size="lg" onClose={onClose}>
      <ModulesBody
        cases={cases}
        parentName={parentName}
        note="Adds every test case in the modules you choose. A test case in more than one module is added once."
        submitLabel={(n) => `Use ${plural(n, "test case")}`}
        onSubmit={(ids) => {
          onConfirm(ids);
          onClose();
        }}
        onClose={onClose}
      />
    </Modal>,
    document.body,
  );
}

function ActionBody({ action, parentField, parentId, onClose, ...rest }) {
  const [state, formAction, isPending] = useActionState(
    async (_previous, formData) => (await action(formData)) ?? null,
    null,
  );
  useEffect(() => {
    if (state && !state.error) onClose();
  }, [state, onClose]);

  function submit(ids) {
    const formData = new FormData();
    formData.set(parentField, parentId);
    ids.forEach((id) => formData.append("testCaseIds", id));
    startTransition(() => formAction(formData));
  }

  return (
    <ModulesBody
      {...rest}
      pending={isPending}
      error={state?.error}
      onSubmit={submit}
      onClose={onClose}
      submitLabel={(n) => `Add ${plural(n, "test case")}`}
    />
  );
}

// The "Add modules" button and dialog for a suite's page. `cases` are the test
// cases that are NOT in the suite yet, so test cases it already holds are
// never offered again.
export default function AddModulesDialog({
  action,
  parentField,
  parentId,
  parentName,
  parentLabel,
  cases,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const hasModules = useMemo(() => moduleGroups(cases).length > 0, [cases]);

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        onClick={() => setIsOpen(true)}
        disabled={!hasModules}
        title={
          hasModules
            ? undefined
            : `No module has test cases that are not already in this ${parentLabel}.`
        }
      >
        <ModulesIcon size={16} className="mr-1.5" />
        Add modules
      </Button>
      {isOpen && (
        <Modal label="Add modules" size="lg" onClose={() => setIsOpen(false)}>
          <ActionBody
            action={action}
            parentField={parentField}
            parentId={parentId}
            parentName={parentName}
            cases={cases}
            note={`Adds every test case in the modules you choose. Test cases already in this ${parentLabel} are skipped.`}
            onClose={() => setIsOpen(false)}
          />
        </Modal>
      )}
    </>
  );
}
