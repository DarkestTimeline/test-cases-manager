"use client";

import Link from "next/link";
import Card from "@/components/Card";
import { PAGE } from "@/lib/pageWidths";

// Shown when something goes wrong while a page is loading or an action runs.
// It replaces only the page, so the sidebar stays and nothing the person was
// looking at elsewhere is lost.
export default function Error({ error, reset }) {
  return (
    <main className={PAGE.narrow}>
      <Card className="text-center">
        <h1 className="mb-2">Something went wrong</h1>
        <p className="mb-1 text-sm text-slate-600">
          The page could not be loaded, or the last action did not complete.
          Anything you had saved is safe.
        </p>
        {error?.digest && (
          <p className="mb-4 text-xs text-slate-400">Reference: {error.digest}</p>
        )}
        <div className="mt-5 flex justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-hover"
          >
            Try again
          </button>
          <Link
            href="/projects"
            className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-200"
          >
            Back to projects
          </Link>
        </div>
      </Card>
    </main>
  );
}
