import { Bone, SkeletonPage } from "@/components/Skeleton";

// Back link, badge row with the clone button, title, then the step block form.
export default function Loading() {
  return (
    <SkeletonPage width="wide">
      <Bone className="mb-4 h-6 w-32" />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Bone className="h-6 w-16" radius="full" />
        <Bone className="h-5 w-10" />
        <Bone className="h-7 w-32" />
      </div>
      <Bone className="mb-6 h-8 w-56" />
      <div className="space-y-4">
        <Bone className="h-4 w-16" />
        <div>
          <Bone className="mb-1 h-5 w-12" />
          <Bone className="h-[42px] w-full" />
        </div>
        <div>
          <Bone className="mb-1 h-5 w-16" />
          <Bone className="h-64 w-full" />
        </div>
        <div className="flex gap-2">
          <Bone className="h-9 w-36" />
          <Bone className="h-9 w-20" />
        </div>
      </div>
    </SkeletonPage>
  );
}
