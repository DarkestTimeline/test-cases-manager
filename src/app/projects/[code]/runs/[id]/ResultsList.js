"use client";

import { countByStatus } from "@/lib/runStatus";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { updateResult, updateResultNotes, updateStepResult } from "../actions";
import { STATUS_STYLES, RUN_STATUS_STYLES, RESOLVED_ACCENT } from "@/lib/badgeStyles";
import Button from "@/components/Button";
import Badge from "@/components/Badge";
import { visibleSteps } from "@/components/StepsView";
import RunSteps, { ResultButtons } from "./RunSteps";
import { useRunLive } from "./RunLive";
import { rollupStepStatus } from "@/lib/stepResults";
import RichTextEditor from "@/components/RichTextEditor";
import RichTextView from "@/components/RichTextView";
import { isRichTextEmpty } from "@/lib/richText";
import { formatStatusLabel } from "@/lib/formatLabel";
import { CheckIcon, ChevronRightIcon } from "@/components/icons";

function summarize(results) {
  const counts = countByStatus(results);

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
  runId,
  isLocked,
  isExpanded,
  onToggle,
}) {
  // What is marked on this page (see RunLive.js). The page is not re-rendered
  // by the server after each click, so this is where the current state lives.
  const { overrides, statusOf, patch } = useRunLive();

  // Counts follow the statuses as they are marked.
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
            <span className="text-slate-500">
              <ChevronRightIcon
                size={16}
                className={`transition-transform duration-200 ${
                  isExpanded ? "rotate-90" : ""
                }`}
              />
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
        <ul id={panelId} className="expand-in space-y-3">
          {results.map((result) => (
            <ResultItem
              key={result.id}
              // A card that is opened again starts from what was just marked
              // (status, step results, saved note), not from the page data
              // as it was when the page loaded.
              result={{ ...result, ...overrides[result.id] }}
              runId={runId}
              isLocked={isLocked}
              onPatch={patch}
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

  // Statuses marked on this page, so the sections react at once.
  const { statusOf } = useRunLive();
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

  return (
    <div className="space-y-6">
      {!isLocked && (
        <p className="text-xs text-slate-500">
          Tip: hover a step (or a test case) and press{" "}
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
          to mark it quickly. Pressing a step's current result again clears it.
        </p>
      )}

      {sections.map((section) => (
        <ModuleSection
          key={section.key}
          sectionKey={section.key}
          title={section.title}
          results={section.results}
          runId={runId}
          isLocked={isLocked}
          isExpanded={expanded.has(section.key)}
          onToggle={() => toggle(section.key)}
        />
      ))}
    </div>
  );
}

const SHORTCUT_MAP = { p: "pass", f: "fail", b: "blocked", s: "skipped" };

const OFFLINE_MESSAGE =
  "Could not reach the server. Check your connection and try again.";

function ResultItem({ result, runId, isLocked, onPatch }) {
  const router = useRouter();
  const [status, setStatus] = useState(result.status);
  const [notes, setNotes] = useState(result.notes || "");
  const [isHovered, setIsHovered] = useState(false);
  const [saveError, setSaveError] = useState(null);
  // Counts successful saves; each one replays the little "Saved" tick.
  const [savedTick, setSavedTick] = useState(0);

  // Per-step results. The case status follows from them (rolled up here for
  // an instant screen update, and by the database for the saved value) until
  // the case result is set by hand.
  const steps = useMemo(() => visibleSteps(result.steps), [result.steps]);
  const hasSteps = steps.length > 0;
  const [stepResults, setStepResults] = useState(result.step_results ?? {});
  const [overridden, setOverridden] = useState(Boolean(result.status_overridden));
  const [hoveredStepId, setHoveredStepId] = useState(null);
  const [showManual, setShowManual] = useState(false);
  const latestStepRequest = useRef(0);

  // A failed save: refresh when the run was finished or cancelled elsewhere.
  function errorMessage(outcome) {
    if (/locked/i.test(outcome.error)) router.refresh();
    return outcome.error;
  }

  // Saves the case result to the server. Returns an error message, or null
  // when it worked.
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
    return outcome?.error ? errorMessage(outcome) : null;
  }

  // Saves the note only. Returns an error message, or null when it worked.
  async function saveNote(nextNotes) {
    let outcome;
    try {
      outcome = await updateResultNotes({
        resultId: result.id,
        runId,
        notes: nextNotes,
      });
    } catch {
      return OFFLINE_MESSAGE;
    }
    return outcome?.error ? errorMessage(outcome) : null;
  }

  // Sets the case result by hand (the case buttons, or a key pressed while no
  // step is hovered).
  const handleStatusClick = useCallback(
    async (newStatus) => {
      if (isLocked) return;
      const previous = status;
      const previousOverridden = overridden;
      setStatus(newStatus);
      setOverridden(true);
      setSaveError(null);
      onPatch(result.id, { status: newStatus, status_overridden: true });
      const error = await save(newStatus, notes);
      if (error) {
        // Not saved: put the card, and the counts above it, back as they were.
        setStatus(previous);
        setOverridden(previousOverridden);
        onPatch(result.id, {
          status: previous,
          status_overridden: previousOverridden,
        });
        setSaveError(error);
        return;
      }
      // The note was saved along with the result.
      onPatch(result.id, { notes });
      setSavedTick((tick) => tick + 1);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isLocked, status, overridden, notes, result.id, runId, onPatch],
  );

  // Sets one step's result (clicking the current result again clears it). The
  // screen follows at once; the database answers with the saved case status.
  const handleStepClick = useCallback(
    async (stepId, requested) => {
      if (isLocked) return;
      const next = stepResults[stepId]?.status === requested ? null : requested;

      const previous = { stepResults, status, overridden };
      const nextResults = { ...stepResults };
      if (next) nextResults[stepId] = { status: next };
      else delete nextResults[stepId];
      const nextStatus = rollupStepStatus(steps, nextResults);

      setStepResults(nextResults);
      setStatus(nextStatus);
      setOverridden(false);
      setSaveError(null);
      onPatch(result.id, {
        status: nextStatus,
        step_results: nextResults,
        status_overridden: false,
      });

      const requestNumber = ++latestStepRequest.current;
      let outcome;
      try {
        outcome = await updateStepResult({
          resultId: result.id,
          runId,
          stepId,
          status: next,
        });
      } catch {
        outcome = { error: OFFLINE_MESSAGE };
      }

      if (outcome?.error) {
        const message = errorMessage(outcome);
        // Only the newest click is put back; an older one that failed while a
        // newer one was already shown just reports the problem.
        if (requestNumber === latestStepRequest.current) {
          setStepResults(previous.stepResults);
          setStatus(previous.status);
          setOverridden(previous.overridden);
          onPatch(result.id, {
            status: previous.status,
            step_results: previous.stepResults,
            status_overridden: previous.overridden,
          });
        }
        setSaveError(message);
        return;
      }
      setSavedTick((tick) => tick + 1);

      // The saved status wins if it differs from the one worked out here.
      if (
        requestNumber === latestStepRequest.current &&
        outcome.status &&
        outcome.status !== nextStatus
      ) {
        setStatus(outcome.status);
        onPatch(result.id, { status: outcome.status });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isLocked, stepResults, status, overridden, steps, result.id, runId, onPatch],
  );

  async function handleSaveNotes() {
    if (isLocked) return;
    setSaveError(null);
    const error = await saveNote(notes);
    if (error) setSaveError(`The note was not saved: ${error}`);
    else {
      onPatch(result.id, { notes });
      setSavedTick((tick) => tick + 1);
    }
  }

  useEffect(() => {
    if (!isHovered || isLocked) return;

    function handleKeyDown(e) {
      const tag = e.target.tagName;
      // Typing in a field (the rich text note editor is contenteditable) must
      // not count as a Pass / Fail shortcut.
      if (tag === "INPUT" || tag === "TEXTAREA" || e.target.isContentEditable) return;
      // Ctrl+F (find), Ctrl+S, Ctrl+P and friends belong to the browser, and a
      // held key would keep toggling the result.
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;

      const newStatus = SHORTCUT_MAP[e.key.toLowerCase()];
      if (!newStatus) return;
      // A hovered step takes the key; otherwise it marks the whole case.
      if (hoveredStepId) handleStepClick(hoveredStepId, newStatus);
      else handleStatusClick(newStatus);
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isHovered, isLocked, hoveredStepId, handleStatusClick, handleStepClick]);

  return (
    <li
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        setHoveredStepId(null);
      }}
      className={`border rounded-lg p-4 transition-shadow transition-colors ${RESOLVED_ACCENT[status] || ""} ${isHovered && !isLocked && !hoveredStepId ? "ring-2 ring-primary" : ""}`}
    >
      <div className="flex justify-between items-start gap-3">
        <h3 className="text-base font-semibold text-slate-900">
          {result.test_case_code && (
            <span className="text-slate-400 font-normal mr-2">
              {result.test_case_code}
            </span>
          )}
          {result.title}
        </h3>
        <div className="flex items-center gap-2">
          {savedTick > 0 && (
            <span
              key={savedTick}
              role="status"
              className="saved-flash inline-flex items-center gap-1 text-xs font-medium text-success"
            >
              <CheckIcon size={12} />
              Saved
            </span>
          )}
          <Badge className={STATUS_STYLES[status]}>
            {formatStatusLabel(status)}
          </Badge>
        </div>
      </div>

      {hasSteps ? (
        <div className="mt-3">
          <RunSteps
            steps={steps}
            stepResults={stepResults}
            isLocked={isLocked}
            hoveredStepId={hoveredStepId}
            onHoverStep={setHoveredStepId}
            onStepStatus={handleStepClick}
          />
        </div>
      ) : (
        <p className="mt-3 text-sm text-slate-400">
          No steps recorded.
        </p>
      )}

      {!isLocked &&
        (hasSteps ? (
          // The steps drive the case result, so setting it by hand is tucked
          // away: a quiet line that opens the case buttons.
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t pt-3">
            {showManual || overridden ? (
              <>
                <span className="text-xs text-slate-500">
                  {overridden
                    ? "Case result set by hand. Marking a step again goes back to the steps."
                    : "Set the case result:"}
                </span>
                <ResultButtons status={status} onPick={handleStatusClick} label="Case result" />
                {!overridden && (
                  <Button variant="ghost" onClick={() => setShowManual(false)}>
                    Cancel
                  </Button>
                )}
              </>
            ) : (
              <>
                <span className="text-xs text-slate-500">
                  Case result follows the steps.
                </span>
                <Button variant="ghost" onClick={() => setShowManual(true)}>
                  Set it by hand
                </Button>
              </>
            )}
          </div>
        ) : (
          <div className="mt-3">
            <ResultButtons status={status} onPick={handleStatusClick} label="Case result" />
          </div>
        ))}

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
