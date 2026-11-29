import Link from "next/link";
import Card from "@/components/Card";
import { PAGE } from "@/lib/pageWidths";

export const metadata = { title: "Page not found" };

// Shown for any address that does not exist, and when a page calls notFound()
// (an item that was removed, or an address typed wrong). It sits inside the
// normal layout, so the sidebar and the theme are still there.
export default function NotFound() {
  return (
    <main className={PAGE.narrow}>
      <Card className="text-center">
        <p className="text-sm font-medium text-slate-500">404</p>
        <h1 className="mt-1 mb-2">Page not found</h1>
        <p className="mb-5 text-sm text-slate-600">
          This page does not exist, or the item it showed has been removed.
        </p>
        <Link
          href="/projects"
          className="inline-block rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-hover"
        >
          Back to projects
        </Link>
      </Card>
    </main>
  );
}
