import { fetchAllRows } from "./fetchAll";
import { buildModuleIndex } from "./moduleIndex";

// The active test cases of a project, each with the modules it is in, in the
// shape the test case picker expects.
export async function loadPickerCases(supabase, projectId) {
  const [cases, links] = await Promise.all([
    fetchAllRows(() =>
      supabase
        .from("test_cases")
        .select("id, seq_number, title, priority")
        .eq("project_id", projectId)
        .is("archived_at", null)
        .order("seq_number"),
    ),
    fetchAllRows(() =>
      supabase
        .from("module_cases")
        .select("id, test_case_id, modules(id, name, archived_at)")
        .eq("project_id", projectId)
        .order("id"),
    ),
  ]);
  const failure = cases.error || links.error;
  if (failure) throw new Error(failure.message);

  const moduleIndex = buildModuleIndex(links.data);
  return cases.data.map((tc) => ({ ...tc, modules: moduleIndex[tc.id] ?? [] }));
}
