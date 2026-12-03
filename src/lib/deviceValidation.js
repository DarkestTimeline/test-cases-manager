import { cleanText } from "@/lib/nameValidation";

export const DEVICE_TYPES = [
  { value: "phone", label: "Phone" },
  { value: "tablet", label: "Tablet" },
  { value: "laptop", label: "Laptop" },
  { value: "desktop", label: "Desktop" },
  { value: "other", label: "Other" },
];

const TYPE_VALUES = DEVICE_TYPES.map((t) => t.value);

// Maximum characters per field (keeps the list readable; not a database rule).
export const DEVICE_LIMITS = {
  name: 100,
  cpu: 100,
  gpu: 100,
  ram: 50,
  os: 100,
  notes: 1000,
};

export function readDeviceForm(formData) {
  return {
    name: cleanText(formData.get("name")),
    deviceType: cleanText(formData.get("deviceType")),
    cpu: cleanText(formData.get("cpu")),
    gpu: cleanText(formData.get("gpu")),
    ram: cleanText(formData.get("ram")),
    os: cleanText(formData.get("os")),
    notes: cleanText(formData.get("notes")),
  };
}

export function validateDevice(values) {
  const errors = {};
  if (!values.name) errors.name = "Model or name is required.";
  if (!TYPE_VALUES.includes(values.deviceType)) {
    errors.deviceType = "Choose a device type.";
  }
  for (const [field, max] of Object.entries(DEVICE_LIMITS)) {
    if (!errors[field] && values[field].length > max) {
      errors[field] = `Keep this under ${max} characters.`;
    }
  }
  return errors;
}

// Form values -> database columns. Empty optional fields are stored as null.
export function toDeviceRow(values) {
  const orNull = (v) => (v === "" ? null : v);
  return {
    name: values.name,
    device_type: values.deviceType,
    cpu: orNull(values.cpu),
    gpu: orNull(values.gpu),
    ram: orNull(values.ram),
    os: orNull(values.os),
    notes: orNull(values.notes),
  };
}
