import { MAX_NAME_LENGTH } from "./limits";

export function cleanText(value) {
  return typeof value === "string" ? value.trim() : "";
}

export function readNameForm(formData) {
  return {
    name: cleanText(formData.get("name")),
    description: cleanText(formData.get("description")),
  };
}

export function validateNameForm(values, noun) {
  const errors = {};
  if (!values.name) errors.name = `${noun} name is required.`;
  else if (values.name.length > MAX_NAME_LENGTH)
    errors.name = `${noun} name must be ${MAX_NAME_LENGTH} characters or fewer.`;
  return errors;
}
