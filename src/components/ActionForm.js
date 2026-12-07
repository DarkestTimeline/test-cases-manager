"use client";

import { useActionState } from "react";

// A <form> for a server action that reports problems as { error } (instead of
// throwing, which production hides behind a generic error page). The message
// appears under the form's content. Use it like a normal <form action={...}>.
export default function ActionForm({
  action,
  children,
  className,
  errorClassName = "mt-2 text-sm text-danger",
  onSubmit,
}) {
  const [state, formAction] = useActionState(
    async (_previous, formData) => (await action(formData)) ?? null,
    null,
  );

  return (
    <form action={formAction} className={className} onSubmit={onSubmit}>
      {children}
      {state?.error && (
        <p role="alert" className={errorClassName}>
          {state.error}
        </p>
      )}
    </form>
  );
}
