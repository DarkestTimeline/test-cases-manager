"use client";

import { useActionState } from "react";
import { updateDisplayName, updatePassword } from "./actions";
import Button from "@/components/Button";
import Card from "@/components/Card";
import Field, { RequiredNote } from "@/components/Field";
import PasswordInput from "@/components/PasswordInput";
import TurnstileWidget from "@/components/TurnstileWidget";

const nameInitialState = { error: null, success: null };
const passwordInitialState = { error: null, success: null };

export default function ProfileForms({ displayName }) {
  const [nameState, nameFormAction, isNamePending] = useActionState(
    updateDisplayName,
    nameInitialState,
  );
  const [passwordState, passwordFormAction, isPasswordPending] = useActionState(
    updatePassword,
    passwordInitialState,
  );

  return (
    <>
      <Card>
      <form action={nameFormAction} className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-700">Display Name</h3>
        {nameState.error && (
          <p role="alert" className="text-danger text-sm">
            {nameState.error}
          </p>
        )}
        {nameState.success && (
          <p role="status" className="text-success text-sm">
            {nameState.success}
          </p>
        )}
        <Field label="Name">
          <input
            type="text"
            name="displayName"
            defaultValue={displayName}
            required
            className="w-full border rounded p-2"
          />
        </Field>
        <Button type="submit" size="sm" loading={isNamePending}>
          {isNamePending ? "Saving..." : "Save Name"}
        </Button>
      </form>
      </Card>

      <Card>
      <form action={passwordFormAction} className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-700">
          Change Password
        </h3>
        <RequiredNote allRequired />
        {passwordState.error && (
          <p role="alert" className="text-danger text-sm">
            {passwordState.error}
          </p>
        )}
        {passwordState.success && (
          <p role="status" className="text-success text-sm">
            {passwordState.success}
          </p>
        )}
        <Field label="Current Password">
          <PasswordInput
            name="currentPassword"
            autoComplete="current-password"
            required
            className="w-full border rounded p-2"
          />
        </Field>
        <Field label="New Password" hint="At least 12 characters.">
          <PasswordInput
            name="newPassword"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={72}
            className="w-full border rounded p-2"
          />
        </Field>
        <Field label="Confirm New Password">
          <PasswordInput
            name="confirmPassword"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={72}
            className="w-full border rounded p-2"
          />
        </Field>
        <TurnstileWidget resetSignal={passwordState} />
        <Button type="submit" size="sm" loading={isPasswordPending}>
          {isPasswordPending ? "Updating..." : "Update Password"}
        </Button>
      </form>
      </Card>
    </>
  );
}
