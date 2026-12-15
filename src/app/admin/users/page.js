import LocalTime from "@/components/LocalTime";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/currentUser";
import { redirect } from "next/navigation";
import { toggleUserRole, toggleUserActive } from "../actions";
import Badge from "@/components/Badge";
import Card from "@/components/Card";
import ConfirmButton from "@/components/ConfirmButton";
import { formatStatusLabel } from "@/lib/formatLabel";
import { PAGE } from '@/lib/pageWidths'

export const metadata = { title: "Manage users" };

export default async function AdminUsersPage() {
  const supabase = await createClient();
  const user = await getCurrentUser(supabase);
  const { data: currentProfile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (currentProfile?.role !== "admin") {
    redirect("/projects");
  }

  const { data: profiles } = await supabase
    .from("profiles")
    .select("*")
    .order("display_name");

  return (
    <main className={PAGE.medium}>
      <h1 className="mb-6">Manage Users</h1>
      <ul className="space-y-3">
        {profiles.map((profile) => (
          <li key={profile.id}>
          <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="font-medium">{profile.display_name}</p>
              <p className="break-all text-sm text-slate-500">{profile.email}</p>
              <p className="text-xs text-slate-400">
                Member since{" "}
                <LocalTime value={profile.created_at} format="date" />
              </p>
              <div className="flex gap-2 mt-1">
                <Badge className="bg-primary-light text-primary">
                  {formatStatusLabel(profile.role)}
                </Badge>
                <Badge
                  className={
                    profile.is_active
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-slate-200 text-slate-600"
                  }
                >
                  {profile.is_active ? "Active" : "Deactivated"}
                </Badge>
              </div>
            </div>
            {profile.id !== user.id && (
              <div className="flex flex-wrap gap-2">
                <form action={toggleUserRole}>
                  <input type="hidden" name="userId" value={profile.id} />
                  <input
                    type="hidden"
                    name="newRole"
                    value={profile.role === "admin" ? "user" : "admin"}
                  />
                  <ConfirmButton
                    variant="secondary"
                    size="sm"
                    message={
                      profile.role === "admin"
                        ? `Remove admin rights from ${profile.display_name}?`
                        : `Give ${profile.display_name} admin rights?`
                    }
                    confirmVariant="primary"
                    confirmLabel={
                      profile.role === "admin" ? "Demote" : "Promote"
                    }
                  >
                    {profile.role === "admin"
                      ? "Demote to User"
                      : "Promote to Admin"}
                  </ConfirmButton>
                </form>
                <form action={toggleUserActive}>
                  <input type="hidden" name="userId" value={profile.id} />
                  <input
                    type="hidden"
                    name="newActive"
                    value={(!profile.is_active).toString()}
                  />
                  <ConfirmButton
                    variant={profile.is_active ? "danger" : "success"}
                    confirmVariant={profile.is_active ? "danger" : "success"}
                    confirmLabel={profile.is_active ? "Deactivate" : "Reactivate"}
                    size="sm"
                    message={
                      profile.is_active
                        ? `Deactivate ${profile.display_name}? They will no longer be able to use the app.`
                        : `Reactivate ${profile.display_name}?`
                    }
                  >
                    {profile.is_active ? "Deactivate" : "Reactivate"}
                  </ConfirmButton>
                </form>
              </div>
            )}
          </Card>
          </li>
        ))}
      </ul>
    </main>
  );
}
