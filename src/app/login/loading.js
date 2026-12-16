import { AuthCardSkeleton } from "@/components/Skeleton";
import { isDemo } from "@/lib/appMode";

export default function Loading() {
  return <AuthCardSkeleton fields={2} showDemo={isDemo} />;
}
