"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { countByStatus } from "@/lib/runStatus";
import ProgressBar from "@/components/ProgressBar";
import CopyResultsButton from "@/components/CopyResultsButton";
import { formatResultsHtml, formatResultsText } from "@/lib/resultsText";

// What is marked on this page, kept on the client. Marking a result no longer
// re-renders the whole run page on the server, so everything that depends on
// the results (the progress panel, the Pass/Fail buttons that unlock when
// nothing is pending, a card that is closed and opened again) reads from here.
//
// `initial` is the saved status of every result as the page was rendered;
// `overrides` holds what has been changed on this page since, per result.

const RunLiveContext = createContext(null);

export function useRunLive() {
  const value = useContext(RunLiveContext);
  if (!value) throw new Error("useRunLive must be used inside RunLiveProvider");
  return value;
}

const FIELDS = ["status", "step_results", "status_overridden", "notes"];

export function RunLiveProvider({ initial, children }) {
  const [overrides, setOverrides] = useState({});

  // Merges the given fields into what is known about one result.
  const patch = useCallback((resultId, fields) => {
    setOverrides((prev) => {
      const current = prev[resultId] ?? {};
      const changed = FIELDS.some(
        (key) => key in fields && fields[key] !== current[key],
      );
      if (!changed) return prev;
      return { ...prev, [resultId]: { ...current, ...fields } };
    });
  }, []);

  const statusOf = useCallback(
    (result) => overrides[result.id]?.status ?? result.status,
    [overrides],
  );

  const counts = useMemo(
    () =>
      countByStatus(
        initial.map((r) => ({ status: overrides[r.id]?.status ?? r.status })),
      ),
    [initial, overrides],
  );

  const value = useMemo(
    () => ({ overrides, patch, statusOf, counts, total: initial.length }),
    [overrides, patch, statusOf, counts, initial.length],
  );

  return (
    <RunLiveContext.Provider value={value}>{children}</RunLiveContext.Provider>
  );
}

// The "Progress" block of the side panel.
export function LiveProgress({ rows }) {
  const { counts, total } = useRunLive();
  return (
    <div>
      <p className="mb-2 flex justify-between text-sm">
        <span className="text-slate-500">Progress</span>
        <span className="font-medium text-slate-800">
          {counts.pass} / {total} passed
        </span>
      </p>
      <ProgressBar counts={counts} total={total} />
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        {rows.map((row) => (
          <li key={row.key} className="flex items-center gap-2">
            <span
              data-segment={row.key}
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: row.color }}
            />
            <span className="text-slate-500">{row.label}</span>
            <span className="ml-auto font-medium text-slate-800">
              {counts[row.key]}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Complete / cancel panel body. The Pass / Fail forms and the cancel form are
// rendered on the server and passed in; this only decides whether the Pass /
// Fail forms can be shown yet (nothing left pending).
export function LiveRunActions({ totalCount, complete, cancel }) {
  const { counts } = useRunLive();
  const pending = counts.pending;
  return (
    <>
      {totalCount === 0 ? (
        <p className="text-sm text-slate-500">
          This run has no test cases, so it cannot be completed. Cancel it and
          start a new one.
        </p>
      ) : pending > 0 ? (
        <p className="text-sm text-slate-500">
          {pending} test case{pending !== 1 ? "s" : ""} still pending — mark
          all results before completing this run.
        </p>
      ) : (
        complete
      )}
      {cancel}
    </>
  );
}

// The "copy results" buttons. The text is worked out here from what is marked
// on screen, so it is right even though the page itself is not re-rendered by
// the server after every click. `options` carries only what the text needs
// (id, status and note of each result).
export function LiveCopyResults({ options }) {
  const { overrides } = useRunLive();

  const { plainText, html } = useMemo(() => {
    const merge = (result) => ({
      ...result,
      status: overrides[result.id]?.status ?? result.status,
      notes: overrides[result.id]?.notes ?? result.notes,
    });
    const live = {
      ...options,
      moduleGroups: options.moduleGroups.map((group) => ({
        ...group,
        results: group.results.map(merge),
      })),
      ungrouped: options.ungrouped.map(merge),
    };
    return {
      plainText: formatResultsText(live),
      html: formatResultsHtml(live),
    };
  }, [options, overrides]);

  return <CopyResultsButton plainText={plainText} html={html} />;
}
