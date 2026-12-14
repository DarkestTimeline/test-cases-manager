import Card from "@/components/Card";
import { Bone, SkeletonPage } from "@/components/Skeleton";

// The project dashboard: header with actions, five stat cards, then run lists.
export default function Loading() {
  return (
    <SkeletonPage width="wide">
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <Bone className="h-6 w-14" />
            <Bone className="h-8 w-56" />
          </div>
          <Bone className="mt-2 h-5 w-72" />
        </div>
        <div className="flex gap-2">
          <Bone className="h-9 w-24" />
          <Bone className="h-9 w-20" />
          <Bone className="h-9 w-24" />
        </div>
      </div>

      <div className="mb-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Card key={i}>
            <Bone className="mx-auto h-9 w-12" />
            <Bone className="mx-auto mt-1 h-5 w-28" />
          </Card>
        ))}
      </div>

      <div className="mb-3 flex items-center justify-between">
        <Bone className="h-7 w-40" />
        <Bone className="h-5 w-16" />
      </div>
      <ul className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <li key={i}>
            <Card className="flex items-center justify-between gap-3">
              <div className="flex-1">
                <Bone className="h-6 w-1/3" />
                <Bone className="h-5 w-1/4" />
              </div>
              <Bone className="h-6 w-20" radius="full" />
            </Card>
          </li>
        ))}
      </ul>
    </SkeletonPage>
  );
}
