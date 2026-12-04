"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { DeviceTypeIcon } from "./DeviceIcon";
import { CheckIcon } from "./icons";
import { deviceSummary, deviceTypeLabel } from "@/lib/deviceFormat";

const DEFAULT_HINT =
  "Selected devices are used in this run. Point at one to see its specs.";

// Chips for choosing which of the user's devices a run uses. Every device
// starts selected. Each selected chip is a checkbox named "deviceId", so the
// form submits exactly the selected ones.
export default function DevicePicker({ devices, selectedIds }) {
  const labelId = useId();
  // Everything is selected unless the caller says which devices to start with.
  const [selected, setSelected] = useState(
    () => new Set(selectedIds ?? devices.map((device) => device.id)),
  );
  const [activeId, setActiveId] = useState(null);

  if (devices.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        You have not added any devices yet.{" "}
        <Link href="/profile" className="text-primary hover:underline">
          Add them on your profile
        </Link>
        .
      </p>
    );
  }

  function toggle(id) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const active = devices.find((device) => device.id === activeId);
  // The specs are shown on a line below the chips (not in a pop-up), so they
  // are never cut off by the scrolling chip area, and they work on focus too.
  const hint = active
    ? [active.name, deviceTypeLabel(active.device_type), deviceSummary(active)]
        .filter(Boolean)
        .join(" · ")
    : DEFAULT_HINT;

  return (
    <div role="group" aria-labelledby={labelId}>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <span id={labelId} className="text-sm font-medium">
          Devices
        </span>
        <span className="flex items-baseline gap-3 text-xs text-slate-500">
          <span>
            {selected.size} of {devices.length} selected
          </span>
          <button
            type="button"
            disabled={selected.size === devices.length}
            onClick={() => setSelected(new Set(devices.map((d) => d.id)))}
            className="font-medium text-primary hover:underline disabled:opacity-40 disabled:no-underline"
          >
            All
          </button>
          <button
            type="button"
            disabled={selected.size === 0}
            onClick={() => setSelected(new Set())}
            className="font-medium text-primary hover:underline disabled:opacity-40 disabled:no-underline"
          >
            None
          </button>
        </span>
      </div>

      <div className="flex max-h-36 flex-wrap gap-2 overflow-y-auto p-1">
        {devices.map((device) => {
          const isOn = selected.has(device.id);
          return (
            <label
              key={device.id}
              className="inline-flex"
              onMouseEnter={() => setActiveId(device.id)}
              onMouseLeave={() => setActiveId(null)}
            >
              <input
                type="checkbox"
                name="deviceId"
                value={device.id}
                checked={isOn}
                onChange={() => toggle(device.id)}
                onFocus={() => setActiveId(device.id)}
                onBlur={() => setActiveId(null)}
                className="peer sr-only"
              />
              <span
                className={`inline-flex min-h-9 cursor-pointer select-none items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-1 ${
                  isOn
                    ? "border-primary bg-primary text-white"
                    : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                }`}
              >
                <DeviceTypeIcon type={device.device_type} size={16} />
                {device.name}
                {/* Always takes up space, so chips do not jump when toggled. */}
                <CheckIcon size={14} className={isOn ? "" : "invisible"} />
              </span>
            </label>
          );
        })}
      </div>

      <p className="mt-2 min-h-10 break-words text-xs leading-relaxed text-slate-500">
        {hint}
      </p>
    </div>
  );
}
