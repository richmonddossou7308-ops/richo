export async function register() {
  if (process.env.npm_lifecycle_event === "build") return;
  if (process.env.NEXT_RUNTIME && process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startScheduler } = await import("@/lib/scheduler/start");
  startScheduler();
}
