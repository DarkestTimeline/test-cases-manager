"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseIdParam } from "@/lib/params";
import { readNameForm, validateNameForm } from "@/lib/nameValidation";
import { FIX_FIELDS_MESSAGE, formFailure, formSuccess } from "@/lib/formState";
import { findProject, PROJECT_UNAVAILABLE_MESSAGE } from "@/lib/projectAction";

const LIST_PATH = "/projects/[code]/modules";
const DETAIL_PATH = "/projects/[code]/modules/[id]";

// A copy that could not be filled would be left behind empty, so archive it.
async function discardClone(supabase, id) {
  await supabase
    .from("modules")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id);
}

export async function createModule(prevState, formData) {
  const values = readNameForm(formData);
  const fieldErrors = validateNameForm(values, "Module");
  if (Object.keys(fieldErrors).length > 0) {
    return formFailure(prevState, values, {
      error: FIX_FIELDS_MESSAGE,
      fieldErrors,
    });
  }

  const supabase = await createClient();
  const project = await findProject(supabase, formData);
  if (!project) {
    return formFailure(prevState, values, {
      error: PROJECT_UNAVAILABLE_MESSAGE,
    });
  }

  const { data: module, error } = await supabase
    .from("modules")
    .insert({
      project_id: project.id,
      name: values.name,
      description: values.description || null,
    })
    .select("id")
    .single();
  if (error) {
    return formFailure(prevState, values, {
      error: `Could not create the module: ${error.message}`,
    });
  }

  revalidatePath(LIST_PATH, "page");
  redirect(`/projects/${project.code}/modules/${module.id}`);
}

export async function updateModule(prevState, formData) {
  const values = readNameForm(formData);
  const moduleId = parseIdParam(formData.get("moduleId"));
  if (!moduleId) {
    return formFailure(prevState, values, {
      error:
        "This module could not be identified. Reload the page and try again.",
    });
  }

  const fieldErrors = validateNameForm(values, "Module");
  if (Object.keys(fieldErrors).length > 0) {
    return formFailure(prevState, values, {
      error: FIX_FIELDS_MESSAGE,
      fieldErrors,
    });
  }

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from("modules")
    .update({ name: values.name, description: values.description || null })
    .eq("id", moduleId)
    .select("id");
  if (error) {
    return formFailure(prevState, values, {
      error: `Could not save changes: ${error.message}`,
    });
  }
  if (!updated || updated.length === 0) {
    return formFailure(prevState, values, {
      error: "This module no longer exists.",
    });
  }

  revalidatePath(LIST_PATH, "page");
  revalidatePath(DETAIL_PATH, "page");
  return formSuccess(prevState, values, "Changes saved.");
}

export async function archiveModule(formData) {
  const supabase = await createClient();
  const moduleId = formData.get("moduleId");

  const { error } = await supabase
    .from("modules")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", moduleId);
  if (error) throw new Error(error.message);

  revalidatePath(LIST_PATH, "page");
}

export async function restoreModule(formData) {
  const supabase = await createClient();
  const moduleId = formData.get("moduleId");

  const { error } = await supabase
    .from("modules")
    .update({ archived_at: null })
    .eq("id", moduleId);
  if (error) throw new Error(error.message);

  revalidatePath(LIST_PATH, "page");
}

export async function cloneModule(formData) {
  const supabase = await createClient();
  const moduleId = formData.get("moduleId");
  if (!parseIdParam(moduleId)) throw new Error("That module could not be found.");

  // The copy stays in the same project as the original.
  const { data: source } = await supabase
    .from("modules")
    .select("*, projects(code)")
    .eq("id", moduleId)
    .single();
  if (!source) throw new Error("That module could not be found.");

  const { data: clone, error } = await supabase
    .from("modules")
    .insert({
      project_id: source.project_id,
      name: `${source.name} (Copy)`,
      description: source.description,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  const { data: sourceCases, error: casesError } = await supabase
    .from("module_cases")
    .select("test_case_id")
    .eq("module_id", moduleId)
    .order("position");

  if (casesError) {
    await discardClone(supabase, clone.id);
    throw new Error(casesError.message);
  }

  if (sourceCases.length > 0) {
    const rowsToInsert = sourceCases.map((sc, index) => ({
      project_id: source.project_id,
      module_id: clone.id,
      test_case_id: sc.test_case_id,
      position: index,
    }));
    const { error: insertError } = await supabase
      .from("module_cases")
      .insert(rowsToInsert);
    if (insertError) {
      await discardClone(supabase, clone.id);
      throw new Error(insertError.message);
    }
  }

  revalidatePath(LIST_PATH, "page");
  redirect(`/projects/${source.projects.code}/modules/${clone.id}`);
}

export async function addTestCasesToModule(formData) {
  const supabase = await createClient();
  const moduleId = formData.get("moduleId");
  const testCaseIds = formData.getAll("testCaseIds");

  if (testCaseIds.length === 0) return;
  if (
    !parseIdParam(moduleId) ||
    !testCaseIds.every((id) => parseIdParam(id))
  ) {
    throw new Error("That selection could not be saved.");
  }

  const { data: parent, error: parentError } = await supabase
    .from("modules")
    .select("project_id")
    .eq("id", moduleId)
    .single();
  if (parentError || !parent) throw new Error("That module could not be found.");

  // Cases already in the module are skipped, so a double submit or a second tab
  // cannot add the same case twice.
  const { data: linked } = await supabase
    .from("module_cases")
    .select("test_case_id, position")
    .eq("module_id", moduleId);

  const alreadyLinked = new Set((linked ?? []).map((row) => row.test_case_id));
  const newIds = [...new Set(testCaseIds)].filter(
    (id) => !alreadyLinked.has(id),
  );
  if (newIds.length === 0) {
    revalidatePath(DETAIL_PATH, "page");
    return;
  }

  const startPosition =
    (linked ?? []).reduce((max, row) => Math.max(max, row.position ?? -1), -1) +
    1;

  // The database refuses test cases from a different project.
  const rowsToInsert = newIds.map((testCaseId, index) => ({
    project_id: parent.project_id,
    module_id: moduleId,
    test_case_id: testCaseId,
    position: startPosition + index,
  }));

  // The database allows a test case in a module only once; a duplicate that slips
  // past the check above (two tabs at the same moment) is quietly skipped.
  const { error } = await supabase
    .from("module_cases")
    .upsert(rowsToInsert, {
      onConflict: "module_id,test_case_id",
      ignoreDuplicates: true,
    });
  if (error) throw new Error(error.message);

  revalidatePath(DETAIL_PATH, "page");
}

export async function removeTestCaseFromModule(formData) {
  const supabase = await createClient();
  const moduleCaseId = formData.get("moduleCaseId");

  const { error } = await supabase
    .from("module_cases")
    .delete()
    .eq("id", moduleCaseId);
  if (error) throw new Error(error.message);

  revalidatePath(DETAIL_PATH, "page");
}

// Returns { error } instead of throwing so the sortable list can put the
// order back and say so (a thrown message is hidden in production).
export async function reorderModuleCases(moduleId, orderedIds) {
  if (
    !parseIdParam(moduleId) ||
    !Array.isArray(orderedIds) ||
    !orderedIds.every((id) => parseIdParam(id))
  ) {
    return { error: "That order could not be saved." };
  }

  const supabase = await createClient();
  const results = await Promise.all(
    orderedIds.map((id, index) =>
      supabase
        .from("module_cases")
        .update({ position: index })
        .eq("id", id)
        .eq("module_id", moduleId),
    ),
  );

  // Refresh either way: after a partial failure the page shows what was saved.
  revalidatePath(DETAIL_PATH, "page");
  if (results.some((result) => result.error)) {
    return { error: "Could not save the new order. Please try again." };
  }
  return { error: null };
}
