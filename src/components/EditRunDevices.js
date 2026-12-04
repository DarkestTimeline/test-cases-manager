"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { updateRunDevices } from "@/app/projects/[code]/runs/actions";
import Button from "./Button";
import DevicePicker from "./DevicePicker";
import FormSubmitButton from "./FormSubmitButton";
import Modal from "./Modal";

function EditForm({ runId, devices, selectedIds, onClose }) {
  const [state, formAction] = useActionState(updateRunDevices, {
    error: null,
    savedAt: 0,
  });
  const handledSave = useRef(0);

  // Close the dialog once a save has gone through.
  useEffect(() => {
    if (state.savedAt && state.savedAt !== handledSave.current) {
      handledSave.current = state.savedAt;
      onClose();
    }
  }, [state, onClose]);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="runId" value={runId} />
      <DevicePicker devices={devices} selectedIds={selectedIds} />
      {state.error && (
        <p role="alert" className="text-danger text-sm">
          {state.error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" size="md" onClick={onClose}>
          Cancel
        </Button>
        <FormSubmitButton size="md" pendingLabel="Saving...">
          Save devices
        </FormSubmitButton>
      </div>
    </form>
  );
}

// "Edit" link for the run's Devices card. `devices` are the signed-in tester's
// own devices; `current` is what is saved on the run now.
export default function EditRunDevices({ runId, devices, current }) {
  const [isOpen, setIsOpen] = useState(false);

  // The run keeps copies. Newer copies remember which device they came from
  // (device_id); older ones are matched by name and type.
  const selectedIds = devices
    .filter((device) =>
      (current ?? []).some((used) =>
        used.device_id
          ? used.device_id === device.id
          : used.name === device.name && used.device_type === device.device_type,
      ),
    )
    .map((device) => device.id);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="min-h-9 rounded-md px-2 text-sm font-medium text-primary hover:underline"
      >
        Edit
      </button>

      {isOpen && (
        <Modal label="Edit run devices" onClose={() => setIsOpen(false)}>
          <h2 className="mb-1">Edit devices</h2>
          <p className="mb-4 text-sm text-slate-500">
            Choose the devices used in this run.
          </p>
          <EditForm
            runId={runId}
            devices={devices}
            selectedIds={selectedIds}
            onClose={() => setIsOpen(false)}
          />
        </Modal>
      )}
    </>
  );
}
