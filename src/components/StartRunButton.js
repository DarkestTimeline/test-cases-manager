"use client";

import { useActionState, useState } from "react";
import { startRun, getProjectSuites } from "@/app/projects/[code]/runs/actions";
import Button from "./Button";
import Modal from "./Modal";
import FormSubmitButton from "./FormSubmitButton";
import Field from "@/components/Field";
import { PlayIcon } from "./icons";
import DevicePicker from "./DevicePicker";
import { Bone } from "./Skeleton";

// The form inside the dialog. startRun reports problems (an empty suite, a
// database error) as { error }, which is shown here instead of a crash page.
function StartRunForm({ suites, devices, suiteId, onClose }) {
  const [state, formAction] = useActionState(startRun, { error: null });
  const runnable = suites.filter((suite) => suite.caseCount > 0);

  if (runnable.length === 0) {
    return (
      <p className="text-slate-500">
        None of the suites in this project have test cases yet. Add test cases
        to a suite first.
      </p>
    );
  }

  // A suite that was chosen before opening the dialog, unless it is empty.
  const defaultSuite =
    runnable.find((suite) => suite.id === suiteId) ?? runnable[0];

  return (
    <form action={formAction} className="space-y-4">
      <Field label="Suite">
        <select
          name="suiteId"
          required
          defaultValue={defaultSuite.id}
          className="w-full border rounded p-2"
        >
          {suites.map((suite) => (
            <option
              key={suite.id}
              value={suite.id}
              disabled={suite.caseCount === 0}
            >
              {suite.name}
              {suite.caseCount === 0
                ? " (no test cases)"
                : ` (${suite.caseCount} test case${suite.caseCount === 1 ? "" : "s"})`}
            </option>
          ))}
        </select>
      </Field>
      <Field label="OS">
        <input
          type="text"
          name="os"
          placeholder="e.g. macOS 15, Windows 11"
          className="w-full border rounded p-2"
        />
      </Field>
      <Field label="Build / Version">
        <input
          type="text"
          name="build_version"
          placeholder="e.g. v2.4.1"
          className="w-full border rounded p-2"
        />
      </Field>
      <DevicePicker devices={devices} />
      {state?.error && (
        <p role="alert" className="text-danger text-sm">
          {state.error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" size="md" onClick={onClose}>
          Cancel
        </Button>
        <FormSubmitButton size="md" pendingLabel="Starting...">
          Start Run
        </FormSubmitButton>
      </div>
    </form>
  );
}

// Sidebar action. Suites are loaded when the dialog opens, so the list is
// always current and the sidebar needs no data from the page.
export default function StartRunButton({
  projectCode,
  collapsed = false,
  suiteId,
  variant = "sidebar",
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [suites, setSuites] = useState(null); // null while loading
  const [devices, setDevices] = useState([]);
  const [loadError, setLoadError] = useState(null);

  async function open() {
    setIsOpen(true);
    setSuites(null);
    setLoadError(null);
    const result = await getProjectSuites(projectCode);
    if (result.error) setLoadError(result.error);
    else {
      setSuites(result.suites);
      setDevices(result.devices ?? []);
    }
  }

  function close() {
    setIsOpen(false);
  }

  return (
    <>
      {variant === "secondary" ? (
        <Button type="button" variant="secondary" onClick={open}>
          <PlayIcon size={14} className="mr-1.5" />
          Start run
        </Button>
      ) : variant === "inline" ? (
        <Button type="button" size="sm" onClick={open}>
          <PlayIcon size={12} className="mr-1.5" />
          Run
        </Button>
      ) : (
        <button
          type="button"
          onClick={open}
          title={collapsed ? "Start run" : undefined}
          className={`flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-primary-hover ${
            collapsed ? "md:px-0" : ""
          }`}
        >
          <PlayIcon size={14} />
          <span className={collapsed ? "md:hidden" : ""}>Start run</span>
        </button>
      )}

      {isOpen && (
        <Modal label="Start a run" onClose={close}>
          <h2 className="mb-4">Start a Run</h2>

          {loadError ? (
            <p role="alert" className="text-danger text-sm">
              {loadError}
            </p>
          ) : suites === null ? (
            <div aria-busy="true" className="space-y-4 motion-safe:animate-pulse">
              <span className="sr-only">Loading suites…</span>
              {[0, 1, 2].map((i) => (
                <div key={i}>
                  <Bone className="mb-1 h-5 w-16" />
                  <Bone className="h-[42px] w-full" />
                </div>
              ))}
              <div className="flex gap-2">
                <Bone className="h-9 w-28" radius="full" />
                <Bone className="h-9 w-24" radius="full" />
              </div>
              <div className="flex justify-end gap-2">
                <Bone className="h-9 w-20" />
                <Bone className="h-9 w-24" />
              </div>
            </div>
          ) : suites.length === 0 ? (
            <p className="text-slate-500">
              No suites exist in this project yet — create one first.
            </p>
          ) : (
            <StartRunForm
              suites={suites}
              devices={devices}
              suiteId={suiteId}
              onClose={close}
            />
          )}
        </Modal>
      )}
    </>
  );
}
