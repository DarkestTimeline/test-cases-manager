"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import ActionForm from "./ActionForm";
import Badge from "./Badge";
import Button from "./Button";
import ConfirmButton from "./ConfirmButton";
import SearchInput from "./SearchInput";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  CloseIcon,
} from "./icons";
import { PRIORITY_STYLES } from "@/lib/badgeStyles";
import {
  filterItems,
  groupItems,
  moveFlat,
  moveWithinGroup,
  PRIORITY_ORDER,
  summarizeItems,
} from "@/lib/caseList";
import { formatId } from "@/lib/displayId";
import { formatStatusLabel } from "@/lib/formatLabel";

// Checkbox colour as an inline style: no new class name needed.
const ACCENT = { accentColor: "var(--color-primary)" };

function Summary({ items }) {
  const { total, archived, byPriority } = summarizeItems(items);
  const parts = [
    `${total} test case${total === 1 ? "" : "s"}`,
    ...PRIORITY_ORDER.filter((p) => byPriority[p]).map(
      (p) => `${byPriority[p]} ${formatStatusLabel(p)}`,
    ),
  ];
  if (archived) parts.push(`${archived} archived`);
  return <p className="mb-3 text-sm text-slate-500">{parts.join(" \u00b7 ")}</p>;
}

// A checkbox that can show "some selected".
function GroupCheckbox({ checked, indeterminate, onChange, label }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      onChange={onChange}
      aria-label={label}
      className="h-4 w-4 shrink-0"
      style={ACCENT}
    />
  );
}

function Row({
  item,
  prefix,
  base,
  checked,
  onToggle,
  dragDisabled,
  parentId,
  parentLabel,
  parentField,
  linkField,
  remove,
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id, disabled: dragDisabled });
  const { testCase } = item;

  return (
    <li
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
      }}
      className={`flex h-9 items-center gap-3 px-3 text-sm ${
        checked ? "bg-primary-light" : "bg-white"
      }`}
    >
      <span
        {...attributes}
        {...listeners}
        aria-label="Drag to reorder"
        title={dragDisabled ? "Clear the filter to reorder" : undefined}
        className={`w-5 shrink-0 touch-none text-center text-slate-400 ${
          dragDisabled ? "cursor-not-allowed opacity-40" : "cursor-grab"
        }`}
      >
        {"\u283f"}
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={() => onToggle(item.id)}
        aria-label={`Select ${testCase.title}`}
        className="h-4 w-4 shrink-0"
        style={ACCENT}
      />
      <span className="w-16 shrink-0 font-mono text-xs text-slate-500">
        {formatId(prefix, testCase.seq_number)}
      </span>
      <Link
        href={`${base}/test-cases/${testCase.id}/edit`}
        title={testCase.title}
        className="min-w-0 flex-1 truncate underline underline-offset-2 hover:text-primary"
      >
        {testCase.title}
      </Link>
      {testCase.archived_at && (
        <Badge className="bg-slate-200 text-slate-600">Archived</Badge>
      )}
      <Badge className={PRIORITY_STYLES[testCase.priority]}>
        {formatStatusLabel(testCase.priority)}
      </Badge>
      <ActionForm
        action={remove}
        className="relative"
        errorClassName="absolute right-0 top-full z-10 mt-1 w-56 rounded border bg-white p-2 text-xs text-danger shadow-lg"
      >
        <input type="hidden" name={linkField} value={item.id} />
        <input type="hidden" name={parentField} value={parentId} />
        <ConfirmButton
          variant="icon"
          aria-label={`Remove ${testCase.title} from this ${parentLabel}`}
          message={`Remove this test case from the ${parentLabel}?`}
          className="rounded p-1"
        >
          <CloseIcon size={14} />
        </ConfirmButton>
      </ActionForm>
    </li>
  );
}

// The test cases of a module or suite.
//   items      [{ id (the link row), testCase, module }]  see lib/caseList.js
//   groupable  true on a suite: offers "Grouped" (by module, like a run) and
//              "Flat list"; false on a module, which is one group already
//   reorder    (parentId, orderedLinkIds) => { error }
//   remove     (formData) => { error }, reads every linkField value
export default function CaseList({
  items: initialItems,
  casePrefix = "TC",
  projectCode,
  parentId,
  parentLabel,
  parentField,
  linkField,
  reorder,
  remove,
  groupable = false,
}) {
  const base = `/projects/${projectCode}`;
  const [items, setItems] = useState(initialItems);
  const [prevInitialItems, setPrevInitialItems] = useState(initialItems);
  if (initialItems !== prevInitialItems) {
    setPrevInitialItems(initialItems);
    setItems(initialItems);
  }

  const [saveError, setSaveError] = useState(null);
  const [filter, setFilter] = useState("");
  const [view, setView] = useState(groupable ? "grouped" : "flat");
  const [selected, setSelected] = useState(() => new Set());
  const [collapsed, setCollapsed] = useState(() => new Set());

  const isFiltering = filter.trim() !== "";
  const visible = useMemo(
    () => filterItems(items, filter, casePrefix),
    [items, filter, casePrefix],
  );
  const groups = view === "grouped" ? groupItems(visible) : null;

  // Only ids still in the list count (after a remove, or a refresh).
  const itemIds = new Set(items.map((item) => item.id));
  const selectedIds = [...selected].filter((id) => itemIds.has(id));

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  function toggle(id) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function setMany(ids, on) {
    setSelected((previous) => {
      const next = new Set(previous);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });
  }
  function toggleGroup(key) {
    setCollapsed((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function handleDragEnd({ active, over }) {
    if (!over || active.id === over.id) return;
    const next =
      view === "grouped"
        ? moveWithinGroup(items, active.id, over.id)
        : moveFlat(items, active.id, over.id);
    if (next === items) return;

    const previous = items;
    setItems(next);
    setSaveError(null);

    let result;
    try {
      result = await reorder(
        parentId,
        next.map((item) => item.id),
      );
    } catch {
      result = { error: "Could not save the new order. Please try again." };
    }
    if (result?.error) {
      setItems(previous);
      setSaveError(result.error);
    }
  }

  const renderRow = (item) => (
    <Row
      key={item.id}
      item={item}
      prefix={casePrefix}
      base={base}
      checked={selected.has(item.id)}
      onToggle={toggle}
      dragDisabled={isFiltering}
      parentId={parentId}
      parentLabel={parentLabel}
      parentField={parentField}
      linkField={linkField}
      remove={remove}
    />
  );

  const headerClass =
    "flex items-center gap-3 border-b bg-slate-50 px-3 py-2 text-sm";
  const count = selectedIds.length;

  return (
    <div>
      {items.length > 0 && <Summary items={items} />}

      {items.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <SearchInput
            className="flex-1"
            style={{ minWidth: 192 }}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter by title or ID"
            ariaLabel="Filter test cases"
          />
          {groupable && (
            <div
              role="group"
              aria-label="View"
              className="flex overflow-hidden rounded border text-sm"
            >
              {[
                ["grouped", "Grouped"],
                ["flat", "Flat list"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={view === value}
                  onClick={() => setView(value)}
                  className={`px-3 py-2 ${
                    view === value
                      ? "bg-primary text-white"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {count > 0 && (
        <ActionForm
          action={remove}
          className="mb-3"
          errorClassName="mt-2 text-sm text-danger"
        >
          <input type="hidden" name={parentField} value={parentId} />
          {selectedIds.map((id) => (
            <input key={id} type="hidden" name={linkField} value={id} />
          ))}
          <div className="flex items-center gap-3 rounded border bg-white px-3 py-2 text-sm">
            <span aria-live="polite">{count} selected</span>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setSelected(new Set())}
            >
              Clear
            </Button>
            <ConfirmButton
              variant="dangerOutline"
              className="ml-auto"
              message={`Remove ${count} test case${count === 1 ? "" : "s"} from this ${parentLabel}?`}
            >
              Remove {count} from {parentLabel}
            </ConfirmButton>
          </div>
        </ActionForm>
      )}

      {saveError && (
        <p role="alert" className="mb-2 text-sm text-danger">
          {saveError}
        </p>
      )}

      {items.length === 0 ? (
        <p className="mb-6 text-slate-500">None yet.</p>
      ) : visible.length === 0 ? (
        <p className="mb-6 text-sm text-slate-500">
          No test cases match the filter.
        </p>
      ) : (
        <DndContext
          id="case-list"
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          {groups ? (
            groups.map((group) => {
              const ids = group.items.map((item) => item.id);
              const chosen = ids.filter((id) => selected.has(id)).length;
              const isOpen = isFiltering || !collapsed.has(group.key);
              return (
                <section
                  key={group.key}
                  className="mb-3 overflow-hidden rounded border"
                >
                  <div className={headerClass}>
                    <span className="w-5 shrink-0" aria-hidden="true" />
                    <GroupCheckbox
                      checked={chosen === ids.length}
                      indeterminate={chosen > 0 && chosen < ids.length}
                      onChange={() => setMany(ids, chosen !== ids.length)}
                      label={`Select all in ${group.label}`}
                    />
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => toggleGroup(group.key)}
                      className="flex items-center gap-1.5 font-semibold"
                    >
                      {isOpen ? (
                        <ChevronDownIcon size={16} />
                      ) : (
                        <ChevronRightIcon size={16} />
                      )}
                      {group.label}
                    </button>
                    <span className="text-xs text-slate-500">
                      {group.items.length}
                    </span>
                  </div>
                  {isOpen && (
                    <SortableContext
                      items={ids}
                      strategy={verticalListSortingStrategy}
                    >
                      <ul className="divide-y">{group.items.map(renderRow)}</ul>
                    </SortableContext>
                  )}
                </section>
              );
            })
          ) : (
            <div className="mb-3 overflow-hidden rounded border">
              <div className={headerClass}>
                    <span className="w-5 shrink-0" aria-hidden="true" />
                <GroupCheckbox
                  checked={visible.every((item) => selected.has(item.id))}
                  indeterminate={
                    visible.some((item) => selected.has(item.id)) &&
                    !visible.every((item) => selected.has(item.id))
                  }
                  onChange={() =>
                    setMany(
                      visible.map((item) => item.id),
                      !visible.every((item) => selected.has(item.id)),
                    )
                  }
                  label="Select all"
                />
                <span className="font-semibold">All test cases</span>
                <span className="text-xs text-slate-500">{visible.length}</span>
              </div>
              <SortableContext
                items={visible.map((item) => item.id)}
                strategy={verticalListSortingStrategy}
              >
                <ul className="divide-y">{visible.map(renderRow)}</ul>
              </SortableContext>
            </div>
          )}
        </DndContext>
      )}
    </div>
  );
}
