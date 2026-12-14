"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import Modal from "@/components/Modal";
import Button from "@/components/Button";
import StepsEditor from "@/components/StepsEditor";
import { createStepBlockInline } from "@/app/projects/[code]/step-blocks/actions";
import { formatId } from "@/lib/displayId";
import { MAX_TITLE_LENGTH } from "@/lib/limits";
import { richTextToPlainText } from "@/lib/richText";
import {
  ACTION_REQUIRED_MESSAGE,
  isBlockRef,
  isStepEmpty,
  normalizeSteps,
  validateSteps,
} from "@/lib/steps";

// Dialog for creating a Step Block without leaving the test case form. It is
// rendered into document.body, outside the test case <form>, so Enter in its
// fields can never submit the test case.
//
// Two modes:
//   - `rows` given: "save as step block". Lists the test case's steps; the
//     chosen ones (they must sit next to each other) become the block, and the
//     test case then points to the block instead of holding those steps.
//   - `rows` null: "new step block". An empty steps editor to write one from
//     scratch.
//
// onCreated(block, firstIndex, lastIndex) gets the created block (and, in the
// first mode, the range of rows it replaces).
export default function StepBlockDialog({
  projectCode,
  rows = null,
  labels = [],
  blockMap = {},
  initialSelected = [],
  onCreated,
  onClose,
}) {
  const saving = Array.isArray(rows);
  const [title, setTitle] = useState("");
  const [selected, setSelected] = useState(() => new Set(initialSelected));
  const [newRows, setNewRows] = useState([]);
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(false);

  const chosen = [...selected].sort((a, b) => a - b);
  const contiguous = chosen.every(
    (value, i) => i === 0 || value === chosen[i - 1] + 1,
  );
  const hasContent = saving
    ? chosen.some((i) => !isStepEmpty(rows[i]))
    : newRows.some((row) => !isStepEmpty(row));
  const canCreate = !pending && title.trim() !== "" && hasContent && contiguous;

  function toggle(index) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  async function create() {
    if (!canCreate) return;
    setError(null);

    // The steps the block will hold, with the number each has in the editor
    // (for the messages).
    const source = saving ? chosen.map((i) => rows[i]) : newRows;
    const numbers = saving ? chosen.map((i) => labels[i]?.start) : source.map((_, i) => i + 1);
    const filled = [];
    const filledNumbers = [];
    source.forEach((step, i) => {
      if (isStepEmpty(step)) return;
      filled.push(step);
      filledNumbers.push(numbers[i]);
    });
    const rowErrors = validateSteps(filled);
    const firstBad = Object.keys(rowErrors).map(Number).sort((a, b) => a - b)[0];
    if (firstBad !== undefined) {
      setError(`Step ${filledNumbers[firstBad]}: ${ACTION_REQUIRED_MESSAGE}`);
      return;
    }

    setPending(true);
    const result = await createStepBlockInline(
      projectCode,
      title,
      normalizeSteps(filled),
    );
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    onCreated(
      result.block,
      saving ? chosen[0] : null,
      saving ? chosen[chosen.length - 1] : null,
    );
  }

  return createPortal(
    <Modal
      onClose={onClose}
      label={saving ? "Save as step block" : "New step block"}
      size="lg"
    >
      <h2 className="mb-1 text-lg font-semibold">
        {saving ? "Save steps as a step block" : "New step block"}
      </h2>
      <p className="mb-4 text-sm text-slate-600">
        {saving
          ? "The chosen steps become a step block, and this test case uses the block instead. Editing the block later changes every test case that uses it."
          : "The block is added to this test case once it is created. Editing it later changes every test case that uses it."}
      </p>

      <label className="block">
        <span className="mb-1 block text-sm font-medium">
          Title
          <span aria-hidden="true" className="ml-0.5 text-danger">
            *
          </span>
        </span>
        <input
          type="text"
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (saving) create();
            }
          }}
          maxLength={MAX_TITLE_LENGTH}
          placeholder="For example: Sign in as a standard user"
          className="w-full rounded border p-2 text-sm"
        />
      </label>

      <div className="mt-4">
        {saving ? (
          <>
            <p className="mb-1 text-sm font-medium">Steps to include</p>
            <ul className="max-h-72 space-y-1 overflow-y-auto">
              {rows.map((row, i) => {
                const isBlock = isBlockRef(row);
                const block = isBlock ? blockMap[row.block_id] : null;
                const preview = isBlock
                  ? null
                  : [row.action, row.data, row.expected]
                      .map((cell) => (cell ? richTextToPlainText(cell) : ""))
                      .find(Boolean);
                const label = labels[i] ?? { start: i + 1, end: i + 1 };
                return (
                  <li key={row.id}>
                    <label
                      className={`flex items-start gap-2 rounded border p-2 text-sm ${
                        isBlock ? "bg-slate-50 text-slate-500" : ""
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        disabled={isBlock}
                        checked={selected.has(i)}
                        onChange={() => toggle(i)}
                      />
                      <span className="w-10 shrink-0 text-slate-500">
                        {label.end > label.start
                          ? `${label.start}–${label.end}`
                          : label.start}
                      </span>
                      <span className="min-w-0 flex-1 line-clamp-2">
                        {isBlock ? (
                          <>
                            Step block{" "}
                            {block?.seq_number
                              ? `${formatId("SB", block.seq_number)} `
                              : ""}
                            {block?.title}
                            <span className="ml-2 text-xs">
                              (a block cannot contain another block)
                            </span>
                          </>
                        ) : (
                          preview || (
                            <span className="italic text-slate-500">
                              Empty step
                            </span>
                          )
                        )}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
            {!contiguous && (
              <p role="alert" className="mt-1 text-xs text-danger">
                Choose steps that sit next to each other.
              </p>
            )}
          </>
        ) : (
          <>
            <p className="mb-2 text-sm font-medium">Steps</p>
            <StepsEditor name="blockSteps" onChange={setNewRows} />
          </>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
        {!canCreate && !pending && (
          <p className="mr-auto text-xs text-slate-500">
            {title.trim() === ""
              ? "Add a title to continue."
              : !hasContent
                ? "Add at least one step to continue."
                : "Choose steps that sit next to each other."}
          </p>
        )}
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="button"
          onClick={create}
          disabled={!canCreate && !pending}
          loading={pending}
        >
          {pending ? "Creating..." : "Create step block"}
        </Button>
      </div>
    </Modal>,
    document.body,
  );
}
