"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { updateResult } from "../actions";
import { STATUS_STYLES, RUN_STATUS_STYLES } from "@/lib/badgeStyles";
import Button from "@/components/Button";
import Badge from "@/components/Badge";
import StepsView from "@/components/StepsView";
import RichTextEditor from "@/components/RichTextEditor";
import RichTextView from "@/components/RichTextView";
import { isRichTextEmpty } from "@/lib/richText";
import { formatStatusLabel } from "@/lib/formatLabel";

function summarize(results) {
  const counts = {
    pass: results.filter((r) => r.status === "pass").length,
    fail: results.filter((r) => r.status === "fail").length,
    blocked: results.filter((r) => r.status === "blocked").length,
    skipped: results.filter((r) => r.status === "skipped").length,
    pending: results.filter((r) => r.status === "pending").length,
  };

  let label = "Passed";
  let style = STATUS_STYLES.pass;

  if (counts.pending > 0) {
    label = "In Progress";
    style = RUN_STATUS_STYLES.in_progress;
  } else if (counts.fail > 0 || counts.blocked > 0) {
    label = "Failed";
    style = STATUS_STYLES.fail;
  }

  return { counts, label, style };
}

function ModuleSection({
  sectionKey,
  title,
  results,
  statusOf,
  runId,
  isLocked,
  isExpanded,
  onToggle,
  onStatusChange,
}) {
  // Counts follow the statuses as they are marked, before the page data refreshes.
  const { counts, label, style } = summarize(
    results.map((r) => ({ ...r, status: statusOf(r) })),
  );
  const panelId = `section-${sectionKey}`;

  return (
    <div>
      <h2 className="mb-2 border-b pb-1">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isExpanded}
          aria-controls={panelId}
          className="w-full flex justify-between items-center text-left"
        >
          <span className="flex items-center gap-2">
            <span className="text-sm text-slate-400">
              {isExpanded ? "▼" : "▶"}
            </span>
            {title}
          </span>
          <span className="flex items-center gap-2 font-normal">
            <span className="text-xs text-slate-500">
              {counts.pass}/{results.length} passed
            </span>
            <Badge className={style}>{label}</Badge>
          </span>
        </button>
      </h2>
      {isExpanded && (
        <ul id={panelId} className="space-y-3">
          {results.map((result) => (
            <ResultItem
              key={result.id}
              // A card that is opened again starts from the status just marked,
              // not from the page data that may not have refreshed yet.
              result={{ ...result, status: statusOf(result) }}
              runId={runId}
              isLocked={isLocked}
              onStatusChange={onStatusChange}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

const NO_MODULE_KEY = "no-module";

export default function ResultsList({
  moduleGroups,
  ungroupedResults,
  runId,
  isLocked,
}) {
  const sections = [
    ...moduleGroups.map((group) => ({
      key: group.module.id,
      title: group.module.name,
      results: group.results,
    })),
    ...(ungroupedResults.length > 0
      ? [{ key: NO_MODULE_KEY, title: "No Module", results: ungroupedResults }]
      : []),
  ];

  // Statuses marked on this page, so the sections react at once instead of
  // waiting for the page data to refresh.
  const [statusById, setStatusById] = useState({});
  const statusOf = (result) => statusById[result.id] ?? result.status;
  const pendingIn = (section) =>
    section.results.filter((r) => statusOf(r) === "pending").length;

  // A run in progress opens at the first section that still has work to do
  // (a new run: the first section; one left half done: where it was left off).
  // A finished or cancelled run shows everything.
  const [expanded, setExpanded] = useState(() => {
    if (isLocked) return new Set(sections.map((s) => s.key));
    const firstOpen = sections.find((s) =>
      s.results.some((r) => r.status === "pending"),
    );
    return new Set(firstOpen ? [firstOpen.key] : []);
  });

  // When a section runs out of pending results, open the next one that has
  // some. Nothing is ever closed automatically, so the page does not jump
  // under the cursor.
  const previousPending = useRef(null);
  useEffect(() => {
    const now = {};
    sections.forEach((s) => {
      now[s.key] = pendingIn(s);
    });
    const before = previousPending.current;
    previousPending.current = now;
    if (!before || isLocked) return;

    const finished = sections.findIndex(
      (s) => before[s.key] > 0 && now[s.key] === 0,
    );
    if (finished === -1) return;
    const next =
      sections.slice(finished + 1).find((s) => now[s.key] > 0) ??
      sections.slice(0, finished).find((s) => now[s.key] > 0);
    if (next) setExpanded((prev) => new Set(prev).add(next.key));
  });

  function toggle(key) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const handleStatusChange = useCallback((resultId, status) => {
    setStatusById((prev) => ({ ...prev, [resultId]: status }));
  }, []);

  return (
    <div className="space-y-6">
      {!isLocked && (
        <p className="text-xs text-slate-400">
          Tip: hover a test case and press{" "}
          <kbd className="px-1 py-0.5 bg-slate-100 rounded border text-slate-600">
            P
          </kbd>{" "}
          <kbd className="px-1 py-0.5 bg-slate-100 rounded border text-slate-600">
            F
          </kbd>{" "}
          <kbd className="px-1 py-0.5 bg-slate-100 rounded border text-slate-600">
            B
          </kbd>{" "}
          <kbd className="px-1 py-0.5 bg-slate-100 rounded border text-slate-600">
            S
          </kbd>{" "}
          to mark it quickly.
        </p>
      )}

      {sections.map((section) => (
        <ModuleSection
          key={section.key}
          sectionKey={section.key}
          title={section.title}
          results={section.results}
          statusOf={statusOf}
          runId={runId}
          isLocked={isLocked}
          isExpanded={expanded.has(section.key)}
          onToggle={() => toggle(section.key)}
          onStatusChange={handleStatusChange}
        />
      ))}
    </div>
  );
}

const SHORTCUT_MAP = { p: "pass", f: "fail", b: "blocked", s: "skipped" };

const RESOLVED_ACCENT = {
  pass: "border-l-4 border-l-success bg-success/5",
  fail: "border-l-4 border-l-danger bg-danger/5",
  blocked: "border-l-4 border-l-warning bg-warning/5",
  skipped: "border-l-4 border-l-skip bg-skip/5",
};

const OFFLINE_MESSAGE =
  "Could not reach the server. Check your connection and try again.";

function ResultItem({ result, runId, isLocked, onStatusChange }) {
  const router = useRouter();
  const [status, setStatus] = useState(result.status);
  const [notes, setNotes] = useState(result.notes || "");
  const [isHovered, setIsHovered] = useState(false);
  const [saveError, setSaveError] = useState(null);

  // Saves to the server. Returns an error message, or null when it worked.
  async function save(nextStatus, nextNotes) {
    let outcome;
    try {
      outcome = await updateResult({
        resultId: result.id,
        status: nextStatus,
        notes: nextNotes,
        runId,
      });
    } catch {
      return OFFLINE_MESSAGE;
    }
    if (outcome?.error) {
      // Most likely the run was finished or cancelled elsewhere: bring this
      // page up to date.
      if (/locked/i.test(outcome.error)) router.refresh();
      return outcome.error;
    }
    return null;
  }

  const handleStatusClick = useCallback(
    async (newStatus) => {
      if (isLocked) return;
      const previous = status;
      setStatus(newStatus);
      setSaveError(null);
      onStatusChange?.(result.id, newStatus);
      const error = await save(newStatus, notes);
      if (error) {
        // Not saved: put the card, and the counts above it, back as they were.
        setStatus(previous);
        onStatusChange?.(result.id, previous);
        setSaveError(error);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isLocked, status, notes, result.id, runId, onStatusChange],
  );

  async function handleSaveNotes() {
    if (isLocked) return;
    setSaveError(null);
    const error = await save(status, notes);
    if (error) setSaveError(`The note was not saved: ${error}`);
  }

  useEffect(() => {
    if (!isHovered || isLocked) return;

    function handleKeyDown(e) {
      const tag = e.target.tagName;
      // Typing in a field (the rich text note editor is contenteditable) must
      // not count as a Pass / Fail shortcut.
      if (tag === "INPUT" || tag === "TEXTAREA" || e.target.isContentEditable) return;

      const newStatus = SHORTCUT_MAP[e.key.toLowerCase()];
      if (newStatus) {
        handleStatusClick(newStatus);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isHovered, isLocked, handleStatusClick]);

  return (
    <li
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`border rounded-lg p-4 transition-shadow transition-colors ${RESOLVED_ACCENT[status] || ""} ${isHovered && !isLocked ? "ring-2 ring-primary" : ""}`}
    >
      <div className="flex justify-between items-start gap-3">
        <h2 className="text-base font-semibold text-slate-900">
          {result.test_case_code && (
            <span className="text-slate-400 font-normal mr-2">
              {result.test_case_code}
            </span>
          )}
          {result.title}
        </h2>
        <Badge className={STATUS_STYLES[status]}>
          {formatStatusLabel(status)}
        </Badge>
      </div>

      {Array.isArray(result.steps) && result.steps.length > 0 ? (
        <div className="mt-3">
          <StepsView steps={result.steps} />
        </div>
      ) : (
        <p className="mt-3 text-sm text-slate-400">
          No steps recorded.
        </p>
      )}

      {!isLocked && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            onClick={() => handleStatusClick("pass")}
            disabled={isLocked}
            variant="success"
            size="sm"
            className={
              status === "pass" ? "ring-2 ring-offset-1 ring-success" : ""
            }
          >
            Pass
          </Button>
          <Button
            onClick={() => handleStatusClick("fail")}
            disabled={isLocked}
            variant="danger"
            size="sm"
            className={
              status === "fail" ? "ring-2 ring-offset-1 ring-danger" : ""
            }
          >
            Fail
          </Button>
          <Button
            onClick={() => handleStatusClick("blocked")}
            disabled={isLocked}
            variant="warning"
            size="sm"
            className={
              status === "blocked" ? "ring-2 ring-offset-1 ring-warning" : ""
            }
          >
            Blocked
          </Button>
          <Button
            onClick={() => handleStatusClick("skipped")}
            disabled={isLocked}
            variant="skip"
            size="sm"
            className={
              status === "skipped" ? "ring-2 ring-offset-1 ring-skip" : ""
            }
          >
            Skipped
          </Button>
        </div>
      )}

      {saveError && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {saveError}
        </p>
      )}

      {isLocked ? (
        !isRichTextEmpty(notes) && (
          <div className="mt-3 rounded bg-slate-50 p-2 text-sm text-slate-600">
            <p className="font-medium text-slate-800">Note</p>
            <RichTextView value={notes} />
          </div>
        )
      ) : (
        (status === "fail" || status === "blocked" || status === "skipped") && (
          <div className="mt-3">
            {/* Saves when focus leaves the note (not when it only moves to
                the formatting toolbar inside it). */}
            <div
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) handleSaveNotes();
              }}
            >
              <RichTextEditor
                ariaLabel="Note"
                placeholder="Add a note..."
                rows={2}
                defaultValue={notes}
                onChange={(doc) => setNotes(doc ? JSON.stringify(doc) : "")}
              />
            </div>
            <Button
              onClick={handleSaveNotes}
              disabled={isLocked}
              variant="primary"
              size="md"
              className="mt-1"
            >
              Save Note
            </Button>
          </div>
        )
      )}
    </li>
  );
}
