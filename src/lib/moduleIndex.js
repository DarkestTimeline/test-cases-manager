// From the module_cases rows of a project (each with its module), which modules
// every test case is in: { [testCaseId]: [{ id, name }] }, A-Z by name.
// Archived modules are left out.
export function buildModuleIndex(rows) {
  const index = {};
  for (const row of rows) {
    const mod = row.modules;
    if (!mod || mod.archived_at) continue;
    (index[row.test_case_id] ??= []).push({ id: mod.id, name: mod.name });
  }
  for (const list of Object.values(index)) {
    list.sort(
      (a, b) =>
        a.name.toLowerCase().localeCompare(b.name.toLowerCase()) ||
        a.id.localeCompare(b.id),
    );
  }
  return index;
}
