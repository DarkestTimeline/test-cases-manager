"use client";

import { Fragment, useActionState, useEffect, useRef, useState } from "react";
import Button from "@/components/Button";
import Card from "@/components/Card";
import ConfirmButton from "@/components/ConfirmButton";
import Field, { RequiredNote } from "@/components/Field";
import FormSubmitButton from "@/components/FormSubmitButton";
import DeviceIcon from "@/components/DeviceIcon";
import { EditIcon, TrashIcon } from "@/components/icons";
import { DEVICE_LIMITS, DEVICE_TYPES } from "@/lib/deviceValidation";
import { deviceTypeLabel } from "@/lib/deviceFormat";
import { createDevice, deleteDevice, updateDevice } from "./deviceActions";

const initialState = {
  error: null,
  fieldErrors: {},
  values: null,
  success: null,
  attempt: 0,
};

const EMPTY_VALUES = {
  name: "",
  deviceType: "phone",
  cpu: "",
  gpu: "",
  ram: "",
  os: "",
  notes: "",
};

function toFormValues(device) {
  return {
    name: device.name,
    deviceType: device.device_type,
    cpu: device.cpu ?? "",
    gpu: device.gpu ?? "",
    ram: device.ram ?? "",
    os: device.os ?? "",
    notes: device.notes ?? "",
  };
}

function DeviceForm({ device, onDone }) {
  const [state, formAction] = useActionState(
    device ? updateDevice : createDevice,
    initialState,
  );
  const handledAttempt = useRef(0);

  // Close the form once a save succeeds.
  useEffect(() => {
    if (state.success && state.attempt !== handledAttempt.current) {
      handledAttempt.current = state.attempt;
      onDone();
    }
  }, [state, onDone]);

  const values = state.values ?? (device ? toFormValues(device) : EMPTY_VALUES);
  const errors = state.fieldErrors ?? {};
  const inputClass = (field) =>
    `w-full border rounded p-2${errors[field] ? " border-danger" : ""}`;

  return (
    <form key={state.attempt} action={formAction} className="space-y-3">
      {device && <input type="hidden" name="deviceId" value={device.id} />}
      <RequiredNote />
      {state.error && (
        <p role="alert" className="text-danger text-sm">
          {state.error}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Model or name" required error={errors.name}>
          <input
            type="text"
            name="name"
            defaultValue={values.name}
            required
            maxLength={DEVICE_LIMITS.name}
            placeholder="e.g. Galaxy S24"
            className={inputClass("name")}
          />
        </Field>
        <Field label="Device type" error={errors.deviceType}>
          <select
            name="deviceType"
            defaultValue={values.deviceType}
            className={inputClass("deviceType")}
          >
            {DEVICE_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="CPU" error={errors.cpu}>
          <input
            type="text"
            name="cpu"
            defaultValue={values.cpu}
            maxLength={DEVICE_LIMITS.cpu}
            placeholder="e.g. Snapdragon 8 Gen 3"
            className={inputClass("cpu")}
          />
        </Field>
        <Field label="GPU" error={errors.gpu}>
          <input
            type="text"
            name="gpu"
            defaultValue={values.gpu}
            maxLength={DEVICE_LIMITS.gpu}
            placeholder="e.g. Adreno 750"
            className={inputClass("gpu")}
          />
        </Field>
        <Field label="RAM" error={errors.ram}>
          <input
            type="text"
            name="ram"
            defaultValue={values.ram}
            maxLength={DEVICE_LIMITS.ram}
            placeholder="e.g. 8 GB"
            className={inputClass("ram")}
          />
        </Field>
        <Field
          label="OS"
          hint="Include the name, e.g. Android 14 or Windows 11 23H2."
          error={errors.os}
        >
          <input
            type="text"
            name="os"
            defaultValue={values.os}
            maxLength={DEVICE_LIMITS.os}
            placeholder="e.g. Android 14"
            className={inputClass("os")}
          />
        </Field>
      </div>
      <Field label="Notes" error={errors.notes}>
        <textarea
          name="notes"
          defaultValue={values.notes}
          rows={2}
          maxLength={DEVICE_LIMITS.notes}
          placeholder="e.g. Rooted, beta OS, shared team device"
          className={inputClass("notes")}
        />
      </Field>

      <div className="flex gap-2">
        <FormSubmitButton size="sm" pendingLabel="Saving…">
          {device ? "Save changes" : "Add device"}
        </FormSubmitButton>
        <Button type="button" variant="secondary" size="sm" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function DeviceTile({ device, onEdit }) {
  const specs = [
    ["CPU", device.cpu],
    ["GPU", device.gpu],
    ["RAM", device.ram],
    ["OS", device.os],
  ].filter(([, value]) => value);

  return (
    <div className="flex h-full flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-center gap-3">
        <DeviceIcon type={device.device_type} />
        <div className="min-w-0 flex-1">
          <p className="break-words text-[15px] font-semibold text-slate-800">
            {device.name}
          </p>
          <p className="text-xs text-slate-500">
            {deviceTypeLabel(device.device_type)}
          </p>
        </div>
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Edit ${device.name}`}
            className="rounded-md p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <EditIcon size={18} />
          </button>
          <form action={deleteDevice}>
            <input type="hidden" name="deviceId" value={device.id} />
            <ConfirmButton
              aria-label={`Delete ${device.name}`}
              message={`Delete ${device.name}? This cannot be undone.`}
              confirmLabel="Delete"
              variant="dangerIcon"
              className="p-2"
            >
              <TrashIcon size={18} />
            </ConfirmButton>
          </form>
        </div>
      </div>

      {specs.length > 0 && (
        <dl className="grid grid-cols-[2.75rem_minmax(0,1fr)] items-baseline gap-x-2 gap-y-1.5 text-sm">
          {specs.map(([label, value]) => (
            <Fragment key={label}>
              <dt className="text-xs font-medium text-slate-500">{label}</dt>
              <dd className="break-words text-slate-800">{value}</dd>
            </Fragment>
          ))}
        </dl>
      )}

      {device.notes && (
        <p className="mt-auto whitespace-pre-wrap border-t border-slate-200 pt-2.5 text-xs text-slate-500">
          {device.notes}
        </p>
      )}
    </div>
  );
}

export default function DevicesCard({ devices }) {
  // null = nothing open, "new" = add form, otherwise the id being edited.
  const [mode, setMode] = useState(null);
  const close = () => setMode(null);
  const count = `${devices.length} ${devices.length === 1 ? "device" : "devices"}`;

  return (
    <Card>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-700">Devices</h3>
          <p className="text-xs text-slate-500">{count}</p>
        </div>
        {mode !== "new" && (
          <Button size="sm" onClick={() => setMode("new")}>
            Add device
          </Button>
        )}
      </div>

      {mode === "new" && (
        <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <DeviceForm onDone={close} />
        </div>
      )}

      {devices.length === 0 && mode !== "new" && (
        <p className="text-sm text-slate-500">
          No devices yet. Add the devices you test with.
        </p>
      )}

      {devices.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2">
          {devices.map((device) => (
            <li
              key={device.id}
              className={mode === device.id ? "sm:col-span-2" : undefined}
            >
              {mode === device.id ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <DeviceForm device={device} onDone={close} />
                </div>
              ) : (
                <DeviceTile device={device} onEdit={() => setMode(device.id)} />
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
