import { HomeChat } from "@/components/chat/home-chat";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await requireUser();
  return <HomeChat name={user.name} />;
}
