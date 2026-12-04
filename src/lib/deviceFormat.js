import { DEVICE_TYPES } from "@/lib/deviceValidation";

export function deviceTypeLabel(type) {
  return DEVICE_TYPES.find((t) => t.value === type)?.label ?? "Other";
}

// One-line summary of a device's specs, e.g. "Ryzen 7 5700X · 32 GB · Windows 11".
export function deviceSummary(device) {
  return [device.cpu, device.gpu, device.ram, device.os]
    .filter(Boolean)
    .join(" · ");
}

// The fields of a device that are copied into a run when it starts. The copy
// is independent: editing or deleting the device later does not change it.
export function deviceSnapshot(device) {
  return {
    // Which device this is a copy of, so a rename does not break the link.
    device_id: device.id,
    name: device.name,
    device_type: device.device_type,
    cpu: device.cpu,
    gpu: device.gpu,
    ram: device.ram,
    os: device.os,
    notes: device.notes,
  };
}
