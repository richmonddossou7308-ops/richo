import "server-only";

import { audit, dueJobs, markJobRun } from "@/lib/domain/data";
import { createConversation } from "@/lib/db/repo";
import { addMessage } from "@/lib/db/repo";
import { publicXingchiConfig } from "@/lib/ai/xingchi";

let started = false;

export function startScheduler() {
  if (started) return;
  started = true;
  setInterval(() => {
    void tick().catch(() => undefined);
  }, 60_000);
}

async function tick() {
  const jobs = await dueJobs(new Date()).catch(() => []);
  for (const job of jobs.slice(0, 1)) {
    await markJobRun(job.id);
    const config = publicXingchiConfig();
    if (!config.keyConfigured) {
      await audit(job.user_id, "job", `${job.label} : Non connecté, clé Xingchi absente.`);
      continue;
    }
    const conversationId = await createConversation(job.user_id);
    await addMessage({
      conversationId,
      role: "user",
      content: `Tâche planifiée « ${job.label} » : ${job.instruction}`,
    });
    await audit(job.user_id, "job", `${job.label} préparée dans la conversation ${conversationId}. Ouvre-la pour lancer Richo.`);
  }
}
