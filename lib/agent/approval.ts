type Decision = "allow" | "deny" | "always";

const waiters = new Map<string, (value: Decision) => void>();

export function waitForDecision(id: string, signal: AbortSignal, ms = 120_000): Promise<Decision | "timeout"> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      waiters.delete(id);
      resolve("timeout");
    }, ms);
    waiters.set(id, (value) => {
      clearTimeout(timer);
      waiters.delete(id);
      resolve(value);
    });
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        waiters.delete(id);
        resolve("deny");
      },
      { once: true },
    );
  });
}

export function decide(id: string, value: Decision) {
  const waiter = waiters.get(id);
  if (!waiter) return false;
  waiter(value);
  return true;
}
