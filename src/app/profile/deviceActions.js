"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { parseIdParam } from "@/lib/params";
import { FIX_FIELDS_MESSAGE, formFailure, formSuccess } from "@/lib/formState";
import {
  readDeviceForm,
  toDeviceRow,
  validateDevice,
} from "@/lib/deviceValidation";

const SIGNED_OUT_MESSAGE = "You are signed out. Sign in again and retry.";

export async function createDevice(prevState, formData) {
  const values = readDeviceForm(formData);
  const fieldErrors = validateDevice(values);
  if (Object.keys(fieldErrors).length > 0) {
    return formFailure(prevState, values, {
      error: FIX_FIELDS_MESSAGE,
      fieldErrors,
    });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return formFailure(prevState, values, { error: SIGNED_OUT_MESSAGE });
  }

  // user_id always comes from the session, never from the form.
  const { error } = await supabase
    .from("user_devices")
    .insert({ user_id: user.id, ...toDeviceRow(values) });
  if (error) {
    return formFailure(prevState, values, {
      error: `Could not add the device: ${error.message}`,
    });
  }

  revalidatePath("/profile");
  return formSuccess(prevState, values, "Device added.");
}

export async function updateDevice(prevState, formData) {
  const values = readDeviceForm(formData);
  const deviceId = parseIdParam(formData.get("deviceId"));
  if (!deviceId) {
    return formFailure(prevState, values, {
      error:
        "This device could not be identified. Reload the page and try again.",
    });
  }

  const fieldErrors = validateDevice(values);
  if (Object.keys(fieldErrors).length > 0) {
    return formFailure(prevState, values, {
      error: FIX_FIELDS_MESSAGE,
      fieldErrors,
    });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return formFailure(prevState, values, { error: SIGNED_OUT_MESSAGE });
  }

  const { data: updated, error } = await supabase
    .from("user_devices")
    .update(toDeviceRow(values))
    .eq("id", deviceId)
    .eq("user_id", user.id)
    .select("id");
  if (error) {
    return formFailure(prevState, values, {
      error: `Could not save changes: ${error.message}`,
    });
  }
  if (!updated || updated.length === 0) {
    return formFailure(prevState, values, {
      error: "This device no longer exists.",
    });
  }

  revalidatePath("/profile");
  return formSuccess(prevState, values, "Changes saved.");
}

export async function deleteDevice(formData) {
  const deviceId = parseIdParam(formData.get("deviceId"));
  if (!deviceId) throw new Error("This device could not be identified.");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error(SIGNED_OUT_MESSAGE);

  const { error } = await supabase
    .from("user_devices")
    .delete()
    .eq("id", deviceId)
    .eq("user_id", user.id);
  if (error) throw new Error(error.message);

  revalidatePath("/profile");
}
