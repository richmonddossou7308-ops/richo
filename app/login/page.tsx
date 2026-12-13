import { LoginForm } from "@/components/auth/forms";
import { googleConfigured } from "@/lib/auth";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const params = await searchParams;
  return <LoginForm google={googleConfigured()} failed={Boolean(params.error)} />;
}
