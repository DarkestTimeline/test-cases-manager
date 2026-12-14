import { fetchAllRows } from "@/lib/fetchAll";
import ActionForm from "@/components/ActionForm";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProject, getActiveProjects } from "@/lib/project";
import CloneToProjectButton from "@/components/CloneToProjectButton";
import { parseIdParam } from "@/lib/params";
import {
  addTestCasesToModule,
  updateModule,
  cloneModule,
  reorderModuleCases,
  removeTestCasesFromModule,
} from "../actions";
import { formatId } from "@/lib/displayId";
import Button from "@/components/Button";
import Badge from "@/components/Badge";
import BackLink from "@/components/BackLink";
import CaseList from "@/components/CaseList";
import AddTestCasesDialog from "@/components/AddTestCasesDialog";
import { buildModuleIndex } from "@/lib/moduleIndex";
import { PAGE } from "@/lib/pageWidths";
import NameDescriptionForm from "@/components/NameDescriptionForm";

export default async function ModuleDetail({ params }) {
  const { code, id: rawId } = await params;
  const project = await getProject(code);
  const otherProjects = (await getActiveProjects()).filter(
    (p) => p.code !== project.code,
  );
  const id = parseIdParam(rawId);
  if (!id) notFound();
  const supabase = await createClient();

  const { data: mod } = await supabase
    .from("modules")
    .select("*")
    .eq("id", id)
    .eq("project_id", project.id)
    .maybeSingle();
  if (!mod) notFound();

  // Only the columns the page shows (not every test case's steps), read page
  // by page so a big project is not cut off at 1000 rows.
  const { data: linkedCases, error: linkedError } = await fetchAllRows(() =>
    supabase
      .from("module_cases")
      .select(
        "id, test_case_id, position, test_cases(id, seq_number, title, priority, archived_at)",
      )
      .eq("module_id", id)
      .order("position")
      .order("id"),
  );

  const { data: allTestCases, error: casesError } = await fetchAllRows(() =>
    supabase
      .from("test_cases")
      .select("id, seq_number, title, priority")
      .eq("project_id", project.id)
      .is("archived_at", null)
      .order("seq_number"),
  );
  // Which other modules each case is in, for the tags in the dialog.
  const { data: moduleCasesRaw, error: moduleCasesError } = await fetchAllRows(
    () =>
      supabase
        .from("module_cases")
        .select("id, test_case_id, modules(id, name, archived_at)")
        .eq("project_id", project.id)
        .order("id"),
  );
  if (linkedError || casesError || moduleCasesError) {
    throw new Error((linkedError || casesError || moduleCasesError).message);
  }

  const linkedIds = new Set(linkedCases.map((lc) => lc.test_case_id));
  const moduleIndex = buildModuleIndex(moduleCasesRaw);
  const pickerCases = allTestCases
    .filter((tc) => !linkedIds.has(tc.id))
    .map((tc) => ({ ...tc, modules: moduleIndex[tc.id] ?? [] }));

  return (
    <main className={PAGE.wide}>
      <BackLink href={`/projects/${project.code}/modules`} label="Modules" />
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <Badge
          className={
            mod.archived_at
              ? "bg-slate-200 text-slate-600"
              : "bg-emerald-100 text-emerald-700"
          }
        >
          {mod.archived_at ? "Archived" : "Active"}
        </Badge>
        {mod.seq_number && (
          <span className="text-slate-400 text-sm">
            {formatId("M", mod.seq_number)}
          </span>
        )}
        <ActionForm action={cloneModule}>
          <input type="hidden" name="moduleId" value={mod.id} />
          <Button type="submit" variant="secondary" size="sm">
            Clone
          </Button>
        </ActionForm>
        <CloneToProjectButton
          kind="module"
          id={mod.id}
          projects={otherProjects}
        />
      </div>

      <NameDescriptionForm
        action={updateModule}
        hiddenFields={{ moduleId: mod.id }}
        initialValues={{
          name: mod.name ?? "",
          description: mod.description ?? "",
        }}
        submitLabel="Save Changes"
        pendingLabel="Saving..."
        large
        className="space-y-3 mb-8 border-b pb-6"
      />

      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h2>Test Cases in this Module</h2>
        <AddTestCasesDialog
          action={addTestCasesToModule}
          parentField="moduleId"
          parentId={mod.id}
          parentName={mod.name}
          parentLabel="module"
          cases={pickerCases}
          casePrefix={project.code}
        />
      </div>
      <CaseList
        items={linkedCases.map((lc) => ({
          id: lc.id,
          testCase: lc.test_cases,
          module: null,
        }))}
        casePrefix={project.code}
        projectCode={project.code}
        parentId={mod.id}
        parentLabel="module"
        parentField="moduleId"
        linkField="moduleCaseId"
        reorder={reorderModuleCases}
        remove={removeTestCasesFromModule}
      />
    </main>
  );
}
