import { fetchAllRows } from "@/lib/fetchAll";
import ActionForm from "@/components/ActionForm";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProject, getActiveProjects } from "@/lib/project";
import CloneToProjectButton from "@/components/CloneToProjectButton";
import { parseIdParam } from "@/lib/params";
import {
  addTestCasesToSuite,
  updateSuite,
  cloneSuite,
  reorderSuiteCases,
  removeTestCasesFromSuite,
} from "../actions";
import { formatId } from "@/lib/displayId";
import Button from "@/components/Button";
import Badge from "@/components/Badge";
import BackLink from "@/components/BackLink";
import CaseList from "@/components/CaseList";
import StartRunButton from "@/components/StartRunButton";
import AddModulesDialog from "@/components/AddModulesDialog";
import AddTestCasesDialog from "@/components/AddTestCasesDialog";
import { buildModuleIndex } from "@/lib/moduleIndex";
import { PAGE } from "@/lib/pageWidths";
import NameDescriptionForm from "@/components/NameDescriptionForm";

export default async function SuiteDetail({ params }) {
  const { code, id: rawId } = await params;
  const project = await getProject(code);
  const otherProjects = (await getActiveProjects()).filter(
    (p) => p.code !== project.code,
  );
  const id = parseIdParam(rawId);
  if (!id) notFound();
  const supabase = await createClient();

  const { data: suite } = await supabase
    .from("suites")
    .select("*")
    .eq("id", id)
    .eq("project_id", project.id)
    .maybeSingle();
  if (!suite) notFound();

  // Only the columns the page shows (not every test case's steps), read page
  // by page so a big project is not cut off at 1000 rows.
  const { data: linkedCases, error: linkedError } = await fetchAllRows(() =>
    supabase
      .from("suite_cases")
      .select(
        "id, test_case_id, position, test_cases(id, seq_number, title, priority, archived_at)",
      )
      .eq("suite_id", id)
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
  // The list groups cases by their first module, like a run does.
  const caseItems = linkedCases.map((lc) => ({
    id: lc.id,
    testCase: lc.test_cases,
    module: moduleIndex[lc.test_case_id]?.[0] ?? null,
  }));

  return (
    <main className={PAGE.wide}>
      <BackLink href={`/projects/${project.code}/suites`} label="Suites" />
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <Badge
          className={
            suite.archived_at
              ? "bg-slate-200 text-slate-600"
              : "bg-emerald-100 text-emerald-700"
          }
        >
          {suite.archived_at ? "Archived" : "Active"}
        </Badge>
        {suite.seq_number && (
          <span className="text-slate-400 text-sm">
            {formatId("S", suite.seq_number)}
          </span>
        )}
        <ActionForm action={cloneSuite}>
          <input type="hidden" name="suiteId" value={suite.id} />
          <Button type="submit" variant="secondary" size="sm">
            Clone
          </Button>
        </ActionForm>
        <CloneToProjectButton
          kind="suite"
          id={suite.id}
          projects={otherProjects}
        />
      </div>

      <NameDescriptionForm
        action={updateSuite}
        hiddenFields={{ suiteId: suite.id }}
        initialValues={{
          name: suite.name ?? "",
          description: suite.description ?? "",
        }}
        submitLabel="Save Changes"
        pendingLabel="Saving..."
        large
        className="space-y-3 mb-8 border-b pb-6"
      />

      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h2>Test Cases in this Suite</h2>
        <div className="flex flex-wrap items-center gap-2">
          {!suite.archived_at && !project.archived_at && (
            <StartRunButton
              projectCode={project.code}
              suiteId={suite.id}
              variant="secondary"
            />
          )}
          <AddModulesDialog
            action={addTestCasesToSuite}
            parentField="suiteId"
            parentId={suite.id}
            parentName={suite.name}
            parentLabel="suite"
            cases={pickerCases}
          />
          <AddTestCasesDialog
            action={addTestCasesToSuite}
            parentField="suiteId"
            parentId={suite.id}
            parentName={suite.name}
            parentLabel="suite"
            cases={pickerCases}
            casePrefix={project.code}
            grouped
          />
        </div>
      </div>
      <CaseList
        items={caseItems}
        casePrefix={project.code}
        projectCode={project.code}
        parentId={suite.id}
        parentLabel="suite"
        parentField="suiteId"
        linkField="suiteCaseId"
        reorder={reorderSuiteCases}
        remove={removeTestCasesFromSuite}
        groupable
      />
    </main>
  );
}
