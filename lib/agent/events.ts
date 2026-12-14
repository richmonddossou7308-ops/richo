import type { ChatWireEvent } from "@/lib/ai/types";

export type PlanStep = { id: string; title: string; state: "pending" | "active" | "done" | "failed" };

export type FeedEvent =
  | ChatWireEvent
  | { type: "degraded" }
  | { type: "plan"; steps: PlanStep[] }
  | { type: "activity"; id: string; title: string; detail: string; state: "active" | "done" | "failed" | "wait" }
  | { type: "approval"; id: string; title: string; detail: string }
  | { type: "skills"; names: string[] };
