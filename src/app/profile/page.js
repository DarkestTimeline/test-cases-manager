import LocalTime from "@/components/LocalTime";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/currentUser";
import ProfileForms from "./ProfileForms";
import Badge from "@/components/Badge";
import Card from "@/components/Card";
import { formatStatusLabel } from "@/lib/formatLabel";
import { PAGE } from "@/lib/pageWidths";
import DevicesCard from "./DevicesCard";

export const metadata = { title: "Profile" };

export default async function ProfilePage() {
  const supabase = await createClient();

  const user = await getCurrentUser(supabase);
  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();
  const { count: runsStarted } = await supabase
    .from("test_runs")
    .select("*", { count: "exact", head: true })
    .eq("started_by", user.id);
  const { data: devices } = await supabase
    .from("user_devices")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  return (
    <main className={PAGE.medium}>
      <h1 className="mb-6">Profile</h1>
      <div className="space-y-8">
        <Card>
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-sm font-semibold text-slate-700">
              Account Info
            </h3>
            <Badge className="bg-primary-light text-primary">
              {formatStatusLabel(profile.role)}
            </Badge>
          </div>
          <dl className="text-sm space-y-1">
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Name</dt>
              <dd className="text-slate-700">{profile.display_name}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Email</dt>
              <dd className="break-all text-right text-slate-700">{user.email}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Member Since</dt>
              <dd className="text-slate-700">
                <LocalTime value={profile.created_at} format="date" />
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Runs Started</dt>
              <dd className="text-slate-700">{runsStarted || 0}</dd>
            </div>
          </dl>
        </Card>

        <DevicesCard devices={devices ?? []} />

        <ProfileForms displayName={profile.display_name} />
      </div>
    </main>
  );
}
