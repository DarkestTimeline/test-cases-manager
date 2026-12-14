import Card from "./Card";
import AuthShell from "./AuthShell";
import { PAGE } from "@/lib/pageWidths";

const RADIUS = { default: "rounded", lg: "rounded-lg", full: "rounded-full" };

export function Bone({ className = "", radius = "default" }) {
  return <div className={`bg-slate-200 ${RADIUS[radius]} ${className}`} />;
}

export function SkeletonPage({ width = "wide", children }) {
  return (
    <main
      aria-busy="true"
      className={`${PAGE[width]} motion-safe:animate-pulse`}
    >
      <span className="sr-only">Loading…</span>
      {children}
    </main>
  );
}

// A list page: title and buttons, a search row, then rows shaped like the
// real ones (name, description, count and the "..." menu). Test case rows
// have no count line (compactRows, which the filter toggle implies).
export function ListPageSkeleton({
  rows = 6,
  hasFilterToggle = false,
  subtitle = false,
}) {
  const compactRows = hasFilterToggle;
  return (
    <SkeletonPage width="wide">
      <div
        className={`flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 ${
          subtitle ? "mb-2" : "mb-6"
        }`}
      >
        <Bone className="h-8 w-40" />
        <div className="flex gap-2">
          <Bone className="h-9 w-32" />
          <Bone className="h-9 w-36" />
        </div>
      </div>
      {subtitle && <Bone className="mb-6 h-5 w-72 max-w-full" />}

      <div className={`flex gap-2 ${hasFilterToggle ? "mb-2" : "mb-6"}`}>
        <Bone className="h-[38px] max-w-xs flex-1" />
        <Bone className="h-[38px] w-20" />
      </div>

      {hasFilterToggle && <Bone className="h-5 w-28 mb-8" />}

      <ul className="space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <li key={i}>
            <Card className="flex justify-between items-start gap-3">
              <div className="flex-1">
                <Bone className="h-6 w-2/5" />
                <Bone className="mt-1 h-5 w-3/4" />
                {!compactRows && <Bone className="mt-2 h-4 w-24" />}
              </div>
              <Bone className="h-[30px] w-[30px]" />
            </Card>
          </li>
        ))}
      </ul>
    </SkeletonPage>
  );
}

export function FormPageSkeleton({
  fieldHeights = [],
  showBackLink = true,
  showModules = false,
  showCasePicker = false,
  width = "wide",
}) {
  return (
    <SkeletonPage width={width}>
      {showBackLink && <Bone className="h-6 w-32 mb-4" />}
      <Bone className="h-8 w-56 mb-6" />
      <div className="space-y-4">
        <Bone className="h-4 w-16" />
        {fieldHeights.map((height, i) => (
          <div key={i}>
            <Bone className="h-5 w-28 mb-1" />
            <Bone className={`w-full ${height}`} />
          </div>
        ))}
        {showModules && (
          <div>
            <Bone className="h-5 w-20 mb-1" />
            <div className="space-y-1">
              <Bone className="h-10 w-full" />
              <Bone className="h-10 w-full" />
              <Bone className="h-10 w-full" />
            </div>
          </div>
        )}
        {showCasePicker && (
          <div>
            <Bone className="mb-2 h-5 w-40" />
            <Bone className="h-36 w-full" />
          </div>
        )}
        <div className="flex gap-2">
          <Bone className="h-9 w-36" />
          <Bone className="h-9 w-20" />
        </div>
      </div>
    </SkeletonPage>
  );
}

// A module or suite page: badge row with the clone buttons, the name form,
// then "Test Cases in this ..." with its filter and grouped rows.
//   isSuite  adds Start run and the Grouped / Flat toggle
export function DetailPageSkeleton({ isSuite = false, groups = 1, rows = 4 }) {
  return (
    <SkeletonPage width="wide">
      <Bone className="mb-4 h-6 w-32" />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Bone className="h-6 w-16" radius="full" />
        <Bone className="h-5 w-10" />
        {isSuite && <Bone className="h-7 w-14" />}
        <Bone className="h-7 w-32" />
      </div>

      <div className="mb-8 space-y-3 border-b pb-6">
        <Bone className="h-4 w-16" />
        <div>
          <Bone className="mb-1 h-5 w-12" />
          <Bone className="h-[50px] w-full" />
        </div>
        <div>
          <Bone className="mb-1 h-5 w-24" />
          <Bone className="h-[66px] w-full" />
        </div>
        <Bone className="h-9 w-32" />
      </div>

      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <Bone className="h-7 w-56" />
        <div className="flex gap-2">
          {isSuite && <Bone className="h-9 w-28" />}
          {isSuite && <Bone className="h-9 w-32" />}
          <Bone className="h-9 w-36" />
        </div>
      </div>

      <Bone className="mb-3 h-5 w-64 max-w-full" />
      <div className="mb-3 flex flex-wrap gap-2">
        <Bone className="h-[38px] min-w-48 flex-1" />
        {isSuite && <Bone className="h-[38px] w-40" />}
      </div>

      {Array.from({ length: groups }).map((_, g) => (
        <div key={g} className="mb-3 overflow-hidden rounded border">
          <div className="flex h-[37px] items-center gap-3 border-b bg-slate-50 px-3">
            <Bone className="h-4 w-5" />
            <Bone className="h-4 w-4" />
            <Bone className="h-5 w-32" />
          </div>
          <ul className="divide-y">
            {Array.from({ length: rows }).map((_, i) => (
              <li key={i} className="flex h-9 items-center gap-3 px-3">
                <Bone className="h-4 w-5" />
                <Bone className="h-4 w-4" />
                <Bone className="h-4 w-16" />
                <Bone className="h-4 flex-1" />
                <Bone className="h-6 w-16" radius="full" />
                <Bone className="h-4 w-4" />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </SkeletonPage>
  );
}

export function AuthCardSkeleton({ fields = 2, showDemo = false }) {
  return (
    <AuthShell>
      <div aria-busy="true" className="motion-safe:animate-pulse">
        <span className="sr-only">Loading…</span>
        <Bone className="mb-6 h-6 w-28" />
        <div className="space-y-4">
          {Array.from({ length: fields }).map((_, i) => (
            <div key={i}>
              <Bone className="mb-1 h-5 w-16" />
              <Bone className="h-[42px] w-full" />
            </div>
          ))}
          <Bone className="h-10 w-full" />
        </div>
        {showDemo && (
          <>
            <div className="my-6 flex items-center gap-3">
              <div className="flex-1 border-t" />
              <Bone className="h-4 w-4" />
              <div className="flex-1 border-t" />
            </div>
            <Bone className="h-10 w-full" />
            <Bone className="mx-auto mt-2 h-4 w-56 max-w-full" />
          </>
        )}
        <Bone className="mx-auto mt-6 h-5 w-48" />
      </div>
    </AuthShell>
  );
}
