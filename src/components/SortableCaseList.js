"use client";

import { useState } from "react";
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
  arrayMove,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { formatId } from "@/lib/displayId";
import ActionForm from "@/components/ActionForm";
import ConfirmButton from "@/components/ConfirmButton";
import Badge from "@/components/Badge";
import { PRIORITY_STYLES } from "@/lib/badgeStyles";
import { formatStatusLabel } from "@/lib/formatLabel";

function SortableRow({
  linkedCase,
  casePrefix,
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
  } = useSortable({ id: linkedCase.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };
  const testCase = linkedCase.test_cases;

  return (
    <li
      ref={setNodeRef}
      style={style}
      className="border rounded p-2 flex justify-between items-center bg-white"
    >
      <div className="flex items-center gap-2">
        <span
          {...attributes}
          {...listeners}
          className="cursor-grab text-slate-400 touch-none px-1"
        >
          ⠿
        </span>
        <span className="flex items-center gap-2">
          {testCase.seq_number && (
            <span className="text-slate-400 mr-2">
              {formatId(casePrefix, testCase.seq_number)}
            </span>
          )}
          {testCase.title}
          <Badge className={PRIORITY_STYLES[testCase.priority]}>
            {formatStatusLabel(testCase.priority)}
          </Badge>
          {testCase.archived_at && (
            <Badge className="bg-slate-200 text-slate-600">Archived</Badge>
          )}
        </span>
      </div>
      <ActionForm action={remove} errorClassName="mt-1 text-xs text-danger">
        <input type="hidden" name={linkField} value={linkedCase.id} />
        <input type="hidden" name={parentField} value={parentId} />
        <ConfirmButton
          message={`Remove this test case from the ${parentLabel}?`}
          variant="ghostDanger"
        >
          Remove
        </ConfirmButton>
      </ActionForm>
    </li>
  );
}

export default function SortableCaseList({
  linkedCases: initialLinkedCases,
  casePrefix = "TC",
  parentId,
  parentLabel,
  parentField,
  linkField,
  reorder,
  remove,
}) {
  const [linkedCases, setLinkedCases] = useState(initialLinkedCases);
  const [saveError, setSaveError] = useState(null);
  const [prevInitialLinkedCases, setPrevInitialLinkedCases] =
    useState(initialLinkedCases);

  if (initialLinkedCases !== prevInitialLinkedCases) {
    setPrevInitialLinkedCases(initialLinkedCases);
    setLinkedCases(initialLinkedCases);
  }

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  async function handleDragEnd(event) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = linkedCases.findIndex((lc) => lc.id === active.id);
    const newIndex = linkedCases.findIndex((lc) => lc.id === over.id);
    const reordered = arrayMove(linkedCases, oldIndex, newIndex);

    setLinkedCases(reordered);
    setSaveError(null);

    let result;
    try {
      result = await reorder(
        parentId,
        reordered.map((lc) => lc.id),
      );
    } catch {
      result = { error: "Could not save the new order. Please try again." };
    }
    if (result?.error) {
      setLinkedCases(linkedCases);
      setSaveError(result.error);
    }
  }

  if (linkedCases.length === 0) {
    return <p className="text-slate-500 mb-6">None yet.</p>;
  }

  return (
    <DndContext
      id="sortable-cases"
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      {saveError && (
        <p role="alert" className="mb-2 text-sm text-danger">
          {saveError}
        </p>
      )}
      <SortableContext
        items={linkedCases.map((lc) => lc.id)}
        strategy={verticalListSortingStrategy}
      >
        <ul className="space-y-2 mb-6">
          {linkedCases.map((lc) => (
            <SortableRow
              key={lc.id}
              linkedCase={lc}
              casePrefix={casePrefix}
              parentId={parentId}
              parentLabel={parentLabel}
              parentField={parentField}
              linkField={linkField}
              remove={remove}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
