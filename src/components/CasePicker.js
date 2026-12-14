"use client";

import { useMemo, useState } from "react";
import Badge from "./Badge";
import Button from "./Button";
import { CasePickerDialog } from "./AddTestCasesDialog";
import { ModulesPickerDialog, moduleGroups } from "./AddModulesDialog";
import { CloseIcon, ModulesIcon, PlusIcon } from "./icons";
import { PRIORITY_STYLES } from "@/lib/badgeStyles";
import { formatId } from "@/lib/displayId";
import { formatStatusLabel } from "@/lib/formatLabel";

// "Test cases" section of the new module / new suite form. The choice is held
// by the parent (`ids`), so it survives a failed submit; it is sent with the
// form as hidden "testCaseIds" fields.
export default function CasePicker({
  cases,
  casePrefix,
  ids,
  onChange,
  noun,
  grouped = false,
  emptyText,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [modulesOpen, setModulesOpen] = useState(false);
  const byId = useMemo(() => new Map(cases.map((tc) => [tc.id, tc])), [cases]);
  const chosen = ids.map((id) => byId.get(id)).filter(Boolean);
  const noCases = cases.length === 0;
  // Only suites offer whole modules.
  const hasModules = useMemo(() => grouped && moduleGroups(cases).length > 0, [grouped, cases]);
  const addFromModules = (moduleCaseIds) =>
    onChange([...new Set([...ids, ...moduleCaseIds])]);

  return (
    <section>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium">
          Test cases <span className="font-normal text-slate-500">(optional)</span>
        </h2>
        {chosen.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {hasModules && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setModulesOpen(true)}
              >
                Add modules
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setIsOpen(true)}
            >
              Change selection
            </Button>
          </div>
        )}
      </div>

      {chosen.map((tc) => (
        <input key={tc.id} type="hidden" name="testCaseIds" value={tc.id} />
      ))}

      {chosen.length === 0 ? (
        <div className="rounded border border-dashed p-6 text-center">
          <p className="mx-auto max-w-md text-sm text-slate-600">
            {noCases
              ? `This project has no test cases yet. Create some, then add them to the ${noun}.`
              : emptyText}
          </p>
          {!noCases && (
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {hasModules && (
                <Button type="button" onClick={() => setModulesOpen(true)}>
                  <ModulesIcon size={16} className="mr-1.5" />
                  Add modules
                </Button>
              )}
              <Button
                type="button"
                variant={hasModules ? "secondary" : "primary"}
                onClick={() => setIsOpen(true)}
              >
                <PlusIcon size={16} className="mr-1.5" />
                Add test cases
              </Button>
            </div>
          )}
        </div>
      ) : (
        <>
          <p className="mb-2 text-xs text-slate-500" aria-live="polite">
            {chosen.length} test case{chosen.length === 1 ? "" : "s"} will be
            added.
          </p>
          <ul className="max-h-72 divide-y overflow-y-auto rounded border">
            {chosen.map((tc) => (
              <li key={tc.id} className="flex items-center gap-3 px-3 py-1.5 text-sm">
                <span className="w-16 shrink-0 font-mono text-xs text-slate-500">
                  {formatId(casePrefix, tc.seq_number)}
                </span>
                <span className="min-w-0 flex-1 truncate" title={tc.title}>
                  {tc.title}
                </span>
                <Badge className={PRIORITY_STYLES[tc.priority]}>
                  {formatStatusLabel(tc.priority)}
                </Badge>
                <Button
                  type="button"
                  variant="iconDanger"
                  className="rounded p-2"
                  aria-label={`Remove ${tc.title}`}
                  onClick={() => onChange(ids.filter((id) => id !== tc.id))}
                >
                  <CloseIcon size={14} />
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}

      {modulesOpen && (
        <ModulesPickerDialog
          cases={cases}
          parentName={`the new ${noun}`}
          onConfirm={addFromModules}
          onClose={() => setModulesOpen(false)}
        />
      )}

      {isOpen && (
        <CasePickerDialog
          cases={cases}
          casePrefix={casePrefix}
          grouped={grouped}
          parentName={`the new ${noun}`}
          parentLabel={noun}
          initialSelected={ids}
          onConfirm={onChange}
          onClose={() => setIsOpen(false)}
        />
      )}
    </section>
  );
}
