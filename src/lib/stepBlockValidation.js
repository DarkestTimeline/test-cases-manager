// Reading and validating the Step Block form. Pure JavaScript, so it runs in
// server actions and in tests alike.

import { MAX_TITLE_LENGTH } from "./limits";
import { isBlockRef, normalizeSteps, readStepsField, validateSteps } from "./steps";

function clean(value) {
  return typeof value === "string" ? value.trim() : "";
}

export function readStepBlockForm(formData) {
  const { steps, error: stepsError } = readStepsField(formData, "steps");
  return {
    title: clean(formData.get("title")),
    // A Step Block holds plain steps only. The editor never offers block
    // references here, so drop any that arrive (they would otherwise be copied
    // into run snapshots as raw reference objects).
    steps: steps.filter((step) => !isBlockRef(step)),
    stepsError,
  };
}

// Returns { field: message }. For the steps there can also be stepRows,
// { rowIndex: message }, shown under the matching row of the editor.
export function validateStepBlock(values) {
  const errors = {};
  if (!values.title) errors.title = "Step block title is required.";
  else if (values.title.length > MAX_TITLE_LENGTH)
    errors.title = `Step block title must be ${MAX_TITLE_LENGTH} characters or fewer.`;

  if (values.stepsError) {
    errors.steps = values.stepsError;
  } else {
    const stepRows = validateSteps(values.steps);
    if (Object.keys(stepRows).length > 0) {
      errors.steps = "Fix the highlighted steps.";
      errors.stepRows = stepRows;
    } else if (normalizeSteps(values.steps).length === 0) {
      // A block with no steps would be useless to insert anywhere.
      errors.steps = "Add at least one step.";
    }
  }
  return errors;
}
