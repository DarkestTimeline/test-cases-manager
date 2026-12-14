"use client";

import Button from "./Button";
import FormSubmitButton from "./FormSubmitButton";

// The buttons at the bottom of a form: the main action, and a Cancel that
// leaves the page without saving (when there is somewhere to go back to).
export default function FormActions({ submitLabel, pendingLabel, cancelHref }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <FormSubmitButton pendingLabel={pendingLabel}>
        {submitLabel}
      </FormSubmitButton>
      {cancelHref && (
        <Button href={cancelHref} variant="secondary">
          Cancel
        </Button>
      )}
    </div>
  );
}
