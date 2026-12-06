import { MAX_TITLE_LENGTH } from "./limits";
import { parseIdParam } from "./params";
import { readStepsField, validateSteps } from "./steps";
import { cleanStoredRichText } from "./richText";

export const PRIORITIES = ["low", "medium", "high", "critical"];
export const DEFAULT_PRIORITY = "medium";
export const MAX_IMPORT_ROWS = 500;

function clean(value) {
  return typeof value === "string" ? value.trim() : "";
}

// Used by the import preview and by the server. Returns a list of problems.
export function validateRow(row) {
  const errors = [];
  if (!clean(row?.title)) errors.push("Missing title");
  else if (clean(row.title).length > MAX_TITLE_LENGTH) errors.push("Title is too long");
  return errors;
}

// Reads the create/edit form into trimmed values.
export function readTestCaseForm(formData) {
  const moduleIds = formData
    .getAll("moduleIds")
    .map((id) => parseIdParam(clean(id)))
    .filter(Boolean);

  const { steps, error: stepsError } = readStepsField(formData, "steps");

  return {
    title: clean(formData.get("title")),
    // Rich text, stored as JSON in the text column (older plain text still reads fine).
    preconditions: cleanStoredRichText(formData.get("preconditions")),
    steps,
    stepsError,
    priority: clean(formData.get("priority")).toLowerCase(),
    moduleIds: [...new Set(moduleIds)],
  };
}

// Returns { fieldName: "message" }. An empty object means valid.
export function validateTestCase(values) {
  const errors = {};
  if (!values.title) errors.title = "Title is required.";
  else if (values.title.length > MAX_TITLE_LENGTH)
    errors.title = `Title must be ${MAX_TITLE_LENGTH} characters or fewer.`;
  if (!PRIORITIES.includes(values.priority))
    errors.priority = "Choose a valid priority.";

  if (values.stepsError) {
    errors.steps = values.stepsError;
  } else {
    // { rowIndex: message }, shown under the matching step row.
    const stepRows = validateSteps(values.steps);
    if (Object.keys(stepRows).length > 0) {
      errors.steps = "Fix the highlighted steps.";
      errors.stepRows = stepRows;
    }
  }
  return errors;
}
