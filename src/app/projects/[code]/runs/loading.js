import Card from "@/components/Card";
import { Bone, SkeletonPage } from "@/components/Skeleton";

// The runs list: a filter panel beside the list on wide screens, compact
// controls above the list on narrow ones.
export default function Loading() {
  return (
    <SkeletonPage width="full">
      <div className="mb-6">
        <Bone className="h-8 w-24" />
        <Bone className="mt-1 h-5 w-40" />
      </div>

      <div className="grid gap-8 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start">
        <aside>
          {/* Narrow screens */}
          <div className="lg:hidden">
            <Bone className="mb-4 h-10 w-full max-w-sm" radius="lg" />
            <Bone className="h-9 w-28" />
          </div>
          {/* Wide screens */}
          <Card className="hidden space-y-5 lg:block">
            <div className="space-y-2">
              <Bone className="mb-2 h-3 w-14" />
              {Array.from({ length: 4 }).map((_, i) => (
                <Bone key={i} className="h-9 w-full" radius="lg" />
              ))}
            </div>
            <div className="space-y-2 border-t pt-5">
              <Bone className="mb-2 h-3 w-20" />
              <Bone className="h-8 w-44" />
              <Bone className="h-8 w-44" />
            </div>
            <div className="space-y-2 border-t pt-5">
              <Bone className="mb-2 h-3 w-16" />
              <Bone className="h-9 w-full" />
              <Bone className="h-9 w-full" />
              <Bone className="h-9 w-full" />
              <Bone className="h-5 w-32" />
            </div>
          </Card>
        </aside>

        <div className="min-w-0">
          <Bone className="mb-3 h-5 w-32" />
          <ul className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <li key={i}>
                <Card>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 space-y-1.5">
                      <Bone className="h-5 w-2/5" />
                      <Bone className="h-4 w-1/4" />
                      <Bone className="h-3 w-1/3" />
                    </div>
                    <Bone className="h-6 w-20" radius="full" />
                  </div>
                  <Bone className="mt-3.5 h-2.5 w-full" radius="full" />
                  <div className="mt-2 flex gap-2">
                    <Bone className="h-6 w-16" radius="full" />
                    <Bone className="h-6 w-14" radius="full" />
                    <Bone className="h-6 w-20" radius="full" />
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </SkeletonPage>
  );
}
