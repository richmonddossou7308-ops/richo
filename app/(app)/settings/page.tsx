import { AccountPanel } from "@/components/settings/account-panel";
import { ModelPanel } from "@/components/settings/model-panel";
import { SettingsNav } from "@/components/settings/nav-cards";
import { googleConfigured } from "@/lib/auth";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser();
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
      <div>
        <h1 className="mb-6 text-3xl font-semibold tracking-tight">Réglages</h1>
        <div className="space-y-6"><SettingsNav /><ModelPanel /></div>
      </div>
      <AccountPanel email={user.email} google={googleConfigured()} />
    </div>
  );
}
