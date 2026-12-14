"use client";

import Button from "@/components/Button";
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
          <p className="mb-4 text-xs text-slate-500">Reference: {error.digest}</p>
        )}
        <div className="mt-5 flex justify-center gap-3">
          <Button type="button" onClick={reset}>
            Try again
          </Button>
          <Button href="/projects" variant="secondary">
            Back to projects
          </Button>
        </div>
      </Card>
    </main>
  );
}
