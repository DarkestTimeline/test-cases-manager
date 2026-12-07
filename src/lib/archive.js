import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { parseIdParam } from "./params";

// Archives (archive = true) or restores one row of a table. Returns
// { error } (null when it worked) so the button can show a problem; a thrown
// message would be hidden in production.
//   table      "modules", "test_cases", ...
//   idField    the form field that holds the row's id ("moduleId", ...)
//   noun       "module", "test case" ... for the messages
//   revalidate the page to refresh, as [path, type]
export async function setArchivedFlag(
  { table, idField, noun, revalidate },
  formData,
  archive,
) {
  const id = parseIdParam(formData.get(idField));
  if (!id) return { error: `That ${noun} could not be found.` };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from(table)
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq("id", id)
    .select("id");
  if (error) {
    return {
      error: `Could not ${archive ? "archive" : "restore"} the ${noun}: ${error.message}`,
    };
  }
  if (!data || data.length === 0) {
    return { error: `That ${noun} could not be found.` };
  }

  revalidatePath(...revalidate);
  return { error: null };
}
