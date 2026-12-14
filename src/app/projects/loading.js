import { Bone, SkeletonPage } from "@/components/Skeleton";

// The Projects page is a grid of project cards: this mirrors it.
export default function Loading() {
  return (
    <SkeletonPage width="wide">
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Bone className="h-8 w-32" />
          <Bone className="mt-1 h-5 w-52" />
        </div>
        <div className="flex gap-2">
          <Bone className="h-9 w-28" />
          <Bone className="h-9 w-32" />
        </div>
      </div>

      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <li key={i}>
            <div className="flex flex-col rounded-xl border bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-start gap-3">
                <Bone className="h-11 w-11 shrink-0" radius="lg" />
                <div className="flex-1 space-y-1.5">
                  <Bone className="h-5 w-2/3" />
                  <Bone className="h-4 w-16" />
                </div>
              </div>
              <div className="mb-5 min-h-10 space-y-0">
                <Bone className="h-5 w-full" />
                <Bone className="h-5 w-3/5" />
              </div>
              <div className="space-y-3">
                <div className="flex gap-4">
                  <Bone className="h-5 w-16" />
                  <Bone className="h-5 w-20" />
                  <Bone className="h-5 w-14" />
                </div>
                <div className="border-t pt-3">
                  <Bone className="h-4 w-40" />
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </SkeletonPage>
  );
}
