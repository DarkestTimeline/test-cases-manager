import AuthShell from "@/components/AuthShell";
import LoginForm from "./LoginForm";
import { isDemo } from "@/lib/appMode";

const URL_ERRORS = {
  deactivated: "Your account has been deactivated.",
  demo: "Demo account is not set up correctly.",
};

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }) {
  const { error } = await searchParams;
  const initialError =
    typeof error === "string" ? (URL_ERRORS[error] ?? null) : null;

  return (
    <AuthShell>
      <LoginForm initialError={initialError} showDemo={isDemo} />
    </AuthShell>
  );
}
