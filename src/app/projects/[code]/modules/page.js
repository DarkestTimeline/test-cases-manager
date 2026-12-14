import { buildListHref } from "@/lib/listHref";
import EmptyState from "@/components/EmptyState";
import { ModulesIcon } from "@/components/icons";
import { createClient } from "@/lib/supabase/server";
import { readSearchParams } from "@/lib/params";
import Link from "next/link";
import { formatId } from "@/lib/displayId";
import { archiveModule, restoreModule } from "./actions";
import Button from "@/components/Button";
import SearchInput from "@/components/SearchInput";
import Card from "@/components/Card";
import { buildSearchFilter } from "@/lib/searchFilter";
import { PAGE } from '@/lib/pageWidths'
import { getProject, getActiveProjects } from "@/lib/project";
import RowMenu from "@/components/RowMenu";
import { parsePage } from "@/lib/pagination";

const PAGE_SIZE = 10;

export const metadata = { title: "Modules" };

export default async function ModulesList({ params, searchParams }) {
  const { code } = await params;
  const project = await getProject(code);
  const base = `/projects/${project.code}`;
  const otherProjects = (await getActiveProjects()).filter(
    (p) => p.code !== project.code,
  );
  const supabase = await createClient();
  const { archived, search, page } = await readSearchParams(searchParams);
  const showingArchived = archived === "true";
  const currentPage = parsePage(page);
  const from = (currentPage - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  let query = supabase
    .from("modules")
    .select("*, module_cases(count)", { count: "exact" })
    .eq("project_id", project.id)
    .order("created_at", { ascending: false })
    .order("seq_number", { ascending: false })
    .range(from, to);

  query = showingArchived
    ? query.not("archived_at", "is", null)
    : query.is("archived_at", null);

  if (search) {
    query = query.or(
      buildSearchFilter(search, { prefix: "M", columns: ["name"] }),
    );
  }

  const { data: modules, error, count } = await query;

  if (error) return <p className="p-8 text-danger">Error: {error.message}</p>;

  const totalPages = Math.ceil((count || 0) / PAGE_SIZE);

  function buildHref(overrides = {}) {
    return buildListHref(`${base}/modules`, {
      archived: archived || null,
      search,
      page: currentPage,
      ...overrides,
    });
  }

  return (
    <main className={PAGE.wide}>
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-6">
        <h1>Modules</h1>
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
          <Button href={`${base}/modules/new`}>+ New Module</Button>
        </div>
      </div>

      <form method="GET" action={`${base}/modules`} className="flex gap-2 mb-6">
        {showingArchived && (
          <input type="hidden" name="archived" value="true" />
        )}
        <SearchInput
            name="search"
            defaultValue={search || ""}
            placeholder="Search by name or code..."
            ariaLabel="Search modules"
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

      {modules.length === 0 ? (
        <EmptyState
          icon={ModulesIcon}
          title={
            search
            ? "No modules match your search."
            : showingArchived
              ? "No archived modules."
              : "No modules yet."
          }
        >
          {!search && !showingArchived && "Modules group related test cases, such as everything about checkout."}
        </EmptyState>
      ) : (
        <>
          <ul className="stagger space-y-3">
            {modules.map((mod) => (
              <li key={mod.id}>
              <Card interactive className="flex justify-between items-start gap-3">
                <Link href={`${base}/modules/${mod.id}`} className="flex-1">
                  <span className="font-semibold">
                    {mod.seq_number && (
                      <span className="text-slate-400 font-normal mr-2">
                        {formatId("M", mod.seq_number)}
                      </span>
                    )}
                    {mod.name}
                  </span>
                  <p className="text-sm text-slate-600 mt-1">
                    {mod.description}
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    {mod.module_cases?.[0]?.count ?? 0} test case
                    {(mod.module_cases?.[0]?.count ?? 0) === 1 ? "" : "s"}
                  </p>
                </Link>
                <div className="flex shrink-0 items-start gap-2">
                  <RowMenu
                    kind="module"
                    id={mod.id}
                    projects={otherProjects}
                    archived={showingArchived}
                    archiveAction={archiveModule}
                    restoreAction={restoreModule}
                    idField="moduleId"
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
