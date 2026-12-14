// Everything modules and suites have in common. A module and a suite are the
// same thing to the code: a named group of test cases kept in order. The two
// "use server" files (modules/actions.js, suites/actions.js) are thin wrappers
// around these functions; each wrapper only says which table it is.
//
// Problems come back as { error } instead of being thrown (a thrown message is
// hidden in production). Nothing here may be wrapped in try/catch around
// redirect(), which works by throwing.

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseIdParam } from "./params";
import { cleanText, readNameForm, validateNameForm } from "./nameValidation";
import { FIX_FIELDS_MESSAGE, formFailure, formSuccess } from "./formState";
import {
  findProject,
  findProjectByCode,
  PROJECT_UNAVAILABLE_MESSAGE,
} from "./projectAction";
import { setArchivedFlag } from "./archive";

export const MODULES = {
  table: "modules",
  linkTable: "module_cases",
  parentKey: "module_id", // column in the link table
  idField: "moduleId", // form field holding the module's id
  linkIdField: "moduleCaseId", // form field holding a link row's id
  noun: "module",
  Noun: "Module",
  route: "modules",
  listPath: "/projects/[code]/modules",
  detailPath: "/projects/[code]/modules/[id]",
  reorderFunction: "reorder_module_cases",
  reorderParam: "p_module_id",
};

export const SUITES = {
  table: "suites",
  linkTable: "suite_cases",
  parentKey: "suite_id",
  idField: "suiteId",
  linkIdField: "suiteCaseId",
  noun: "suite",
  Noun: "Suite",
  route: "suites",
  listPath: "/projects/[code]/suites",
  detailPath: "/projects/[code]/suites/[id]",
  reorderFunction: "reorder_suite_cases",
  reorderParam: "p_suite_id",
};

// A copy that could not be filled would be left behind empty, so archive it.
async function discardClone(supabase, cfg, id) {
  await supabase
    .from(cfg.table)
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id);
}

export async function createItem(cfg, prevState, formData) {
  const values = readNameForm(formData);
  // Test cases picked on the create screen (optional).
  const testCaseIds = [...new Set(formData.getAll("testCaseIds"))];
  if (!testCaseIds.every((value) => parseIdParam(value))) {
    return formFailure(prevState, values, {
      error: "That selection could not be saved. Pick the test cases again.",
    });
  }
  const fieldErrors = validateNameForm(values, cfg.Noun);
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

  // Every picked test case must still exist, active, in this project.
  for (let i = 0; i < testCaseIds.length; i += 100) {
    const chunk = testCaseIds.slice(i, i + 100);
    const { data: found, error: findError } = await supabase
      .from("test_cases")
      .select("id")
      .eq("project_id", project.id)
      .is("archived_at", null)
      .in("id", chunk);
    if (findError || (found ?? []).length !== chunk.length) {
      return formFailure(prevState, values, {
        error:
          "Some of the chosen test cases no longer exist. Pick the test cases again.",
      });
    }
  }

  const { data: created, error } = await supabase
    .from(cfg.table)
    .insert({
      project_id: project.id,
      name: values.name,
      description: values.description || null,
    })
    .select("id")
    .single();
  if (error) {
    return formFailure(prevState, values, {
      error: `Could not create the ${cfg.noun}: ${error.message}`,
    });
  }

  if (testCaseIds.length > 0) {
    const rows = testCaseIds.map((testCaseId, index) => ({
      project_id: project.id,
      [cfg.parentKey]: created.id,
      test_case_id: testCaseId,
      position: index,
    }));
    const { error: linkError } = await supabase.from(cfg.linkTable).insert(rows);
    if (linkError) {
      // Nothing half-made: the empty new item is archived.
      await discardClone(supabase, cfg, created.id);
      return formFailure(prevState, values, {
        error: `Could not add the test cases: ${linkError.message}`,
      });
    }
  }

  revalidatePath(cfg.listPath, "page");
  redirect(`/projects/${project.code}/${cfg.route}/${created.id}`);
}

// Creates an item from just a name and hands it back instead of redirecting:
// for "create it right here" controls inside other forms (for example a new
// module while writing a test case). An active item that already has this name
// (in any capitalisation) is returned as it is, not duplicated.
// Returns { ok: true, item: { id, name }, existed } or { error }.
export async function createNamedItem(cfg, projectCode, rawName) {
  const values = { name: cleanText(rawName) };
  const fieldErrors = validateNameForm(values, cfg.Noun);
  if (fieldErrors.name) return { error: fieldErrors.name };

  const supabase = await createClient();
  const project = await findProjectByCode(supabase, projectCode);
  if (!project) return { error: PROJECT_UNAVAILABLE_MESSAGE };

  const { data: active, error: readError } = await supabase
    .from(cfg.table)
    .select("id, name")
    .eq("project_id", project.id)
    .is("archived_at", null);
  if (readError) {
    return { error: `Could not check the existing ${cfg.noun}s: ${readError.message}` };
  }
  const match = active.find(
    (item) => item.name.toLowerCase() === values.name.toLowerCase(),
  );
  if (match) return { ok: true, item: match, existed: true };

  const { data: created, error } = await supabase
    .from(cfg.table)
    .insert({ project_id: project.id, name: values.name })
    .select("id, name")
    .single();
  if (error) {
    return { error: `Could not create the ${cfg.noun}: ${error.message}` };
  }

  revalidatePath(cfg.listPath, "page");
  return { ok: true, item: created, existed: false };
}

export async function updateItem(cfg, prevState, formData) {
  const values = readNameForm(formData);
  const id = parseIdParam(formData.get(cfg.idField));
  if (!id) {
    return formFailure(prevState, values, {
      error: `This ${cfg.noun} could not be identified. Reload the page and try again.`,
    });
  }

  const fieldErrors = validateNameForm(values, cfg.Noun);
  if (Object.keys(fieldErrors).length > 0) {
    return formFailure(prevState, values, {
      error: FIX_FIELDS_MESSAGE,
      fieldErrors,
    });
  }

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from(cfg.table)
    .update({ name: values.name, description: values.description || null })
    .eq("id", id)
    .select("id");
  if (error) {
    return formFailure(prevState, values, {
      error: `Could not save changes: ${error.message}`,
    });
  }
  if (!updated || updated.length === 0) {
    return formFailure(prevState, values, {
      error: `This ${cfg.noun} no longer exists.`,
    });
  }

  revalidatePath(cfg.listPath, "page");
  revalidatePath(cfg.detailPath, "page");
  return formSuccess(prevState, values, "Changes saved.");
}

export async function archiveItem(cfg, formData, archive) {
  return setArchivedFlag(
    {
      table: cfg.table,
      idField: cfg.idField,
      noun: cfg.noun,
      revalidate: [cfg.listPath, "page"],
    },
    formData,
    archive,
  );
}

// Copies the item (same project) with the same test cases in the same order.
export async function cloneItem(cfg, formData) {
  const id = parseIdParam(formData.get(cfg.idField));
  if (!id) return { error: `That ${cfg.noun} could not be found.` };

  const supabase = await createClient();
  const { data: source } = await supabase
    .from(cfg.table)
    .select("*, projects(code)")
    .eq("id", id)
    .single();
  if (!source) return { error: `That ${cfg.noun} could not be found.` };

  const { data: clone, error } = await supabase
    .from(cfg.table)
    .insert({
      project_id: source.project_id,
      name: `${source.name} (Copy)`,
      description: source.description,
    })
    .select()
    .single();
  if (error) return { error: `Could not copy the ${cfg.noun}: ${error.message}` };

  const { data: sourceCases, error: casesError } = await supabase
    .from(cfg.linkTable)
    .select("test_case_id")
    .eq(cfg.parentKey, id)
    .order("position");
  if (casesError) {
    await discardClone(supabase, cfg, clone.id);
    return { error: `Could not copy the ${cfg.noun}: ${casesError.message}` };
  }

  if (sourceCases.length > 0) {
    const rows = sourceCases.map((sc, index) => ({
      project_id: source.project_id,
      [cfg.parentKey]: clone.id,
      test_case_id: sc.test_case_id,
      position: index,
    }));
    const { error: insertError } = await supabase.from(cfg.linkTable).insert(rows);
    if (insertError) {
      await discardClone(supabase, cfg, clone.id);
      return {
        error: `Could not copy the ${cfg.noun}: ${insertError.message}`,
      };
    }
  }

  revalidatePath(cfg.listPath, "page");
  redirect(`/projects/${source.projects.code}/${cfg.route}/${clone.id}`);
}

export async function addCases(cfg, formData) {
  const id = formData.get(cfg.idField);
  const testCaseIds = formData.getAll("testCaseIds");

  if (testCaseIds.length === 0) return { error: null };
  if (!parseIdParam(id) || !testCaseIds.every((value) => parseIdParam(value))) {
    return { error: "That selection could not be saved." };
  }

  const supabase = await createClient();
  const { data: parent, error: parentError } = await supabase
    .from(cfg.table)
    .select("project_id")
    .eq("id", id)
    .single();
  if (parentError || !parent) {
    return { error: `That ${cfg.noun} could not be found.` };
  }

  // Cases already in it are skipped, so a double submit or a second tab cannot
  // add the same case twice.
  const { data: linked } = await supabase
    .from(cfg.linkTable)
    .select("test_case_id, position")
    .eq(cfg.parentKey, id);

  const alreadyLinked = new Set((linked ?? []).map((row) => row.test_case_id));
  const newIds = [...new Set(testCaseIds)].filter(
    (value) => !alreadyLinked.has(value),
  );
  if (newIds.length === 0) {
    revalidatePath(cfg.detailPath, "page");
    return { error: null };
  }

  const startPosition =
    (linked ?? []).reduce((max, row) => Math.max(max, row.position ?? -1), -1) +
    1;

  // The database refuses test cases from a different project, and a test case
  // in the same place twice (a duplicate that slips past the check above is
  // quietly skipped).
  const rows = newIds.map((testCaseId, index) => ({
    project_id: parent.project_id,
    [cfg.parentKey]: id,
    test_case_id: testCaseId,
    position: startPosition + index,
  }));
  const { error } = await supabase.from(cfg.linkTable).upsert(rows, {
    onConflict: `${cfg.parentKey},test_case_id`,
    ignoreDuplicates: true,
  });
  if (error) return { error: `Could not add the test cases: ${error.message}` };

  revalidatePath(cfg.detailPath, "page");
  return { error: null };
}

// Removes one or more test cases (every link id in the form) in one go.
export async function removeCases(cfg, formData) {
  const linkIds = formData.getAll(cfg.linkIdField);
  if (linkIds.length === 0) return { error: null };
  if (!linkIds.every((value) => parseIdParam(value))) {
    return { error: "That test case could not be found." };
  }

  const supabase = await createClient();
  // In chunks, so a long list never makes the request address too long.
  for (let i = 0; i < linkIds.length; i += 100) {
    const { error } = await supabase
      .from(cfg.linkTable)
      .delete()
      .in("id", linkIds.slice(i, i + 100));
    if (error) {
      revalidatePath(cfg.detailPath, "page");
      return {
        error: `Could not remove the test cases: ${error.message}`,
      };
    }
  }

  revalidatePath(cfg.detailPath, "page");
  return { error: null };
}

// Saves a new order in one database call: all of it or none of it.
export async function reorderCases(cfg, parentId, orderedIds) {
  if (
    !parseIdParam(parentId) ||
    !Array.isArray(orderedIds) ||
    !orderedIds.every((value) => parseIdParam(value))
  ) {
    return { error: "That order could not be saved." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc(cfg.reorderFunction, {
    [cfg.reorderParam]: parentId,
    p_ids: orderedIds,
  });

  // Refresh either way, so the page always shows what is really saved.
  revalidatePath(cfg.detailPath, "page");
  if (error) return { error: `Could not save the new order: ${error.message}` };
  return { error: null };
}
