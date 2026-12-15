import { buildListHref } from "@/lib/listHref";
import EmptyState from "@/components/EmptyState";
import { TestCasesIcon } from "@/components/icons";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { formatId } from "@/lib/displayId";
import { archiveTestCase, restoreTestCase } from "./actions";
import Button from "@/components/Button";
import Card from "@/components/Card";
import SearchInput from "@/components/SearchInput";
import AutoSubmitForm from "@/components/AutoSubmitForm";
import Badge from "@/components/Badge";
import CollapsibleFilters from "@/components/CollapsibleFilters";
import { PRIORITY_STYLES } from "@/lib/badgeStyles";
import { formatStatusLabel } from "@/lib/formatLabel";
import { buildSearchFilter } from "@/lib/searchFilter";
import { PAGE } from '@/lib/pageWidths'
import { getProject, getActiveProjects } from "@/lib/project";
import RowMenu from "@/components/RowMenu";
import { describeSteps } from "@/lib/steps";
import { parsePage } from "@/lib/pagination";
import { parseIdParam, readSearchParams } from "@/lib/params";

const PAGE_SIZE = 10;

export const metadata = { title: "Test Cases" };

export default async function TestCasesList({ params, searchParams }) {
  const { code } = await params;
  const project = await getProject(code);
  const base = `/projects/${project.code}`;
  const supabase = await createClient();
  const { archived, search, page, priority, moduleId } = await readSearchParams(searchParams);
  const showingArchived = archived === "true";
  const currentPage = parsePage(page);
  const from = (currentPage - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  // The module filter is a join done by the database. (Fetching the module's
  // case IDs first and sending them back in the URL stops working once a
  // module has a few hundred cases.) An ID that is not valid is ignored.
  const moduleFilter = parseIdParam(moduleId);

  let query = supabase
    .from("test_cases")
    .select(moduleFilter ? "*, module_cases!inner(module_id)" : "*", {
      count: "exact",
    })
    .eq("project_id", project.id)
    .order("created_at", { ascending: false })
    .order("seq_number", { ascending: false })
    .range(from, to);

  query = showingArchived
    ? query.not("archived_at", "is", null)
    : query.is("archived_at", null);

  if (search) {
    query = query.or(
      buildSearchFilter(search, {
        prefix: project.code,
        columns: ["title", "steps_text"],
      }),
    );
  }
  if (priority) query = query.eq("priority", priority);

  if (moduleFilter) query = query.eq("module_cases.module_id", moduleFilter);

  // The list, the module filter options and the other projects (for "clone
  // to project") do not depend on each other, so they are read together.
  const [{ data: testCases, error, count }, { data: modules }, activeProjects] =
    await Promise.all([
      query,
      supabase
        .from("modules")
        .select("id, name")
        .eq("project_id", project.id)
        .is("archived_at", null)
        .order("name"),
      getActiveProjects(),
    ]);

  if (error) {
    return <p className="p-8 text-danger">Error: {error.message}</p>;
  }

  const otherProjects = activeProjects.filter((p) => p.code !== project.code);
  const totalPages = Math.ceil((count || 0) / PAGE_SIZE);

  function buildHref(overrides = {}) {
    return buildListHref(`${base}/test-cases`, {
      archived: archived || null,
      search,
      priority,
      moduleId,
      page: currentPage,
      ...overrides,
    });
  }

  const advancedFilterCount = [priority, moduleId].filter(Boolean).length;

  return (
    <main className={PAGE.wide}>
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-6">
        <h1>Test Cases</h1>
        <div className="flex flex-wrap gap-2">
          <Button
            href={buildHref({
              archived: showingArchived ? null : "true",
              page: 1,
            })}
            variant="secondary"
          >
            {showingArchived ? "View Active" : "View Archived"}
          </Button>
          <Button href={`${base}/test-cases/new`}>+ New Test Case</Button>
        </div>
      </div>

      <AutoSubmitForm action={`${base}/test-cases`} className="mb-2">
        {showingArchived && (
          <input type="hidden" name="archived" value="true" />
        )}
        <div className="flex gap-2 mb-2">
          <SearchInput
            name="search"
            defaultValue={search || ""}
            placeholder="Search title, steps or code..."
            ariaLabel="Search test cases"
            className="flex-1 max-w-xs"
          />
          <Button type="submit">Search</Button>
          {search && (
            <Button
              href={buildHref({ search: null, page: 1 })}
              variant="ghost"
              className="self-center"
            >
              Clear search
            </Button>
          )}
        </div>

        <CollapsibleFilters activeCount={advancedFilterCount}>
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
            <select
              name="priority"
              defaultValue={priority || ""}
              className="border rounded p-2 text-sm h-9 w-full sm:w-auto focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="">Any Priority</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
            <select
              name="moduleId"
              defaultValue={moduleId || ""}
              className="border rounded p-2 text-sm h-9 w-full sm:w-auto focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="">Any Module</option>
              {modules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            {advancedFilterCount > 0 && (
              <Button
                href={buildHref({ priority: null, moduleId: null, page: 1 })}
                variant="ghost"
              >
                Clear
              </Button>
            )}
          </div>
        </CollapsibleFilters>
      </AutoSubmitForm>

      {testCases.length === 0 ? (
        <EmptyState
          icon={TestCasesIcon}
          title={
            search || advancedFilterCount > 0
            ? "No test cases match your filters."
            : showingArchived
              ? "No archived test cases."
              : "No test cases yet."
          }
        >
          {!search && advancedFilterCount === 0 && !showingArchived && "Test cases describe what to check, step by step."}
        </EmptyState>
      ) : (
        <>
          <ul className="stagger space-y-3">
            {testCases.map((tc) => (
              <li key={tc.id}>
              <Card interactive className="flex justify-between items-start gap-3">
                <Link href={`${base}/test-cases/${tc.id}/edit`} className="flex-1">
                  <span className="font-semibold text-slate-900">
                    {tc.seq_number && (
                      <span className="text-slate-400 font-normal mr-2">
                        {formatId(project.code, tc.seq_number)}
                      </span>
                    )}
                    {tc.title}
                  </span>
                  <Badge className={`${PRIORITY_STYLES[tc.priority]} ml-2`}>
                    {formatStatusLabel(tc.priority)}
                  </Badge>
                  {describeSteps(tc.steps) && (
                    <p className="text-sm text-slate-500 mt-1">
                      {describeSteps(tc.steps)}
                    </p>
                  )}
                </Link>
                <div className="flex shrink-0 items-start gap-2">
                  <RowMenu
                    kind="test_case"
                    id={tc.id}
                    projects={otherProjects}
                    archived={showingArchived}
                    archiveAction={archiveTestCase}
                    restoreAction={restoreTestCase}
                    idField="testCaseId"
                  />
                </div>
              </Card>
              </li>
            ))}
          </ul>

          {totalPages > 1 && (
            <div className="flex justify-between items-center mt-6">
              {currentPage > 1 ? (
                <Button
                  href={buildHref({ page: currentPage - 1 })}
                  variant="ghost"
                >
                  ← Previous
                </Button>
              ) : (
                <span className="text-sm text-slate-300">← Previous</span>
              )}
              <span className="text-sm text-slate-500">
                Page {currentPage} of {totalPages}
              </span>
              {currentPage < totalPages ? (
                <Button
                  href={buildHref({ page: currentPage + 1 })}
                  variant="ghost"
                >
                  Next →
                </Button>
              ) : (
                <span className="text-sm text-slate-300">Next →</span>
              )}
            </div>
          )}
        </>
      )}
    </main>
  );
}
