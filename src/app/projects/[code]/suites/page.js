import { buildListHref } from "@/lib/listHref";
import EmptyState from "@/components/EmptyState";
import { SuitesIcon } from "@/components/icons";
import { createClient } from "@/lib/supabase/server";
import { readSearchParams } from "@/lib/params";
import Link from "next/link";
import { formatId } from "@/lib/displayId";
import { archiveSuite, restoreSuite } from "./actions";
import Button from "@/components/Button";
import SearchInput from "@/components/SearchInput";
import Card from "@/components/Card";
import { buildSearchFilter } from "@/lib/searchFilter";
import { PAGE } from '@/lib/pageWidths'
import { getProject, getActiveProjects } from "@/lib/project";
import RowMenu from "@/components/RowMenu";
import StartRunButton from "@/components/StartRunButton";
import LocalTime from "@/components/LocalTime";
import { lastRunInfo } from "@/lib/lastRun";
import { parsePage } from "@/lib/pagination";

const PAGE_SIZE = 10;

export const metadata = { title: "Suites" };

export default async function SuitesList({ params, searchParams }) {
  const { code } = await params;
  const project = await getProject(code);
  const base = `/projects/${project.code}`;
  const otherProjects = (await getActiveProjects()).filter(
    (p) => p.code !== project.code,
  );
  const { archived, search, page } = await readSearchParams(searchParams);
  const showingArchived = archived === "true";
  const currentPage = parsePage(page);
  const from = (currentPage - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const supabase = await createClient();
  let query = supabase
    .from("suites")
    .select("*, suite_cases(count), test_runs(started_at, status, outcome)", { count: "exact" })
    .eq("project_id", project.id)
    .order("started_at", { referencedTable: "test_runs", ascending: false })
    .limit(1, { referencedTable: "test_runs" })
    .order("created_at", { ascending: false })
    .order("seq_number", { ascending: false })
    .range(from, to);

  query = showingArchived
    ? query.not("archived_at", "is", null)
    : query.is("archived_at", null);

  if (search) {
    query = query.or(
      buildSearchFilter(search, { prefix: "S", columns: ["name"] }),
    );
  }

  const { data: suites, error, count } = await query;

  if (error) return <p className="p-8 text-danger">Error: {error.message}</p>;

  const totalPages = Math.ceil((count || 0) / PAGE_SIZE);

  function buildHref(overrides = {}) {
    return buildListHref(`${base}/suites`, {
      archived: archived || null,
      search,
      page: currentPage,
      ...overrides,
    });
  }

  return (
    <main className={PAGE.wide}>
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-6">
        <h1>Suites</h1>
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
          <Button href={`${base}/suites/new`}>+ New Suite</Button>
        </div>
      </div>

      <form method="GET" action={`${base}/suites`} className="flex gap-2 mb-6">
        {showingArchived && (
          <input type="hidden" name="archived" value="true" />
        )}
        <SearchInput
            name="search"
            defaultValue={search || ""}
            placeholder="Search by name or code..."
            ariaLabel="Search suites"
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
      </form>

      {suites.length === 0 ? (
        <EmptyState
          icon={SuitesIcon}
          title={
            search
            ? "No suites match your search."
            : showingArchived
              ? "No archived suites."
              : "No suites yet."
          }
        >
          {!search && !showingArchived && "A suite is the set of test cases you run together. Create one, then start a run from it."}
        </EmptyState>
      ) : (
        <>
          <ul className="stagger space-y-3">
            {suites.map((suite) => (
              <li key={suite.id}>
              <Card interactive className="flex justify-between items-start gap-3">
                <Link href={`${base}/suites/${suite.id}`} className="flex-1">
                  <span className="font-semibold">
                    {suite.seq_number && (
                      <span className="text-slate-400 font-normal mr-2">
                        {formatId("S", suite.seq_number)}
                      </span>
                    )}
                    {suite.name}
                  </span>
                  <p className="text-sm text-slate-600 mt-1">
                    {suite.description}
                  </p>
                  <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span>
                      {suite.suite_cases?.[0]?.count ?? 0} test case
                      {(suite.suite_cases?.[0]?.count ?? 0) === 1 ? "" : "s"}
                    </span>
                    {(() => {
                      const last = lastRunInfo(suite.test_runs?.[0]);
                      return (
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${last.dot}`}
                          />
                          {last.text}
                          {last.at && (
                            <>
                              {" "}
                              <LocalTime value={last.at} format="date" />
                            </>
                          )}
                        </span>
                      );
                    })()}
                  </p>
                </Link>
                <div className="flex shrink-0 items-start gap-2">
                  {!showingArchived && !project.archived_at && (
                    <StartRunButton
                      projectCode={project.code}
                      suiteId={suite.id}
                      variant="inline"
                    />
                  )}
                  <RowMenu
                    kind="suite"
                    id={suite.id}
                    projects={otherProjects}
                    archived={showingArchived}
                    archiveAction={archiveSuite}
                    restoreAction={restoreSuite}
                    idField="suiteId"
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
