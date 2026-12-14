import Card from "@/components/Card";
import { Bone, SkeletonPage } from "@/components/Skeleton";

// A run: summary and actions in a side panel, results (grouped by module) beside it.
export default function Loading() {
  return (
    <SkeletonPage width="full">
      <Bone className="mb-4 h-6 w-32" />

      <div className="mt-4 grid gap-8 lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start">
        <aside className="space-y-4">
          <Card className="space-y-5">
            <div className="space-y-2.5">
              <Bone className="h-4 w-10" />
              <Bone className="h-8 w-3/4" />
              <Bone className="h-6 w-24" radius="full" />
            </div>
            <div>
              <div className="mb-2 flex justify-between">
                <Bone className="h-4 w-16" />
                <Bone className="h-4 w-24" />
              </div>
              <Bone className="h-2.5 w-full" radius="full" />
              <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Bone key={i} className="h-5 w-full" />
                ))}
              </div>
            </div>
            <div className="space-y-2.5 border-t pt-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex justify-between gap-4">
                  <Bone className="h-4 w-14" />
                  <Bone className="h-4 w-28" />
                </div>
              ))}
            </div>
          </Card>
          <Card className="space-y-3">
            <div className="flex justify-between gap-2">
              <Bone className="h-4 w-16" />
              <Bone className="h-4 w-32" />
            </div>
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="flex gap-3">
                <Bone className="h-8 w-8" />
                <div className="flex-1 space-y-1.5">
                  <Bone className="h-4 w-1/2" />
                  <Bone className="h-3.5 w-full" />
                </div>
              </div>
            ))}
          </Card>
          <Card className="hidden lg:block">
            <Bone className="h-4 w-full" />
            <Bone className="mt-1.5 h-4 w-3/5" />
            <div className="mt-4 border-t pt-4">
              <Bone className="h-10 w-full" />
            </div>
          </Card>
        </aside>

        <div className="min-w-0">
          {/* the "hover a test case and press P, F, B or S" tip */}
          <Bone className="mb-4 h-6 w-80 max-w-full" />
          <div className="space-y-6">
            {/* the section being worked on is open, the others are collapsed */}
            <div>
              <div className="mb-3 flex items-center gap-3 border-b pb-2">
                <Bone className="h-5 w-5" />
                <Bone className="h-6 w-48" />
                <Bone className="ml-auto h-5 w-24" />
              </div>
              <ul className="space-y-3">
                {Array.from({ length: 2 }).map((_, i) => (
                  <li key={i}>
                    {/* a pending case: a plain bordered box, like the real one */}
                    <div className="space-y-3 rounded-lg border p-4">
                      <div className="flex justify-between gap-3">
                        <Bone className="h-6 w-1/2" />
                        <Bone className="h-6 w-16" radius="full" />
                      </div>
                      <Bone className="h-5 w-3/4" />
                      <Bone className="h-5 w-1/2" />
                      <div className="flex gap-2">
                        <Bone className="h-9 w-16" />
                        <Bone className="h-9 w-14" />
                        <Bone className="h-9 w-20" />
                        <Bone className="h-9 w-20" />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 border-b pb-2">
                <Bone className="h-5 w-5" />
                <Bone className="h-6 w-40" />
                <Bone className="ml-auto h-5 w-24" />
              </div>
            ))}

            <Card className="lg:hidden">
              <Bone className="h-4 w-full" />
              <div className="mt-4 border-t pt-4">
                <Bone className="h-10 w-full" />
              </div>
            </Card>
          </div>
        </div>
      </div>
    </SkeletonPage>
  );
}
