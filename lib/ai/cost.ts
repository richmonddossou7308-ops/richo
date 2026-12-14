import type { TokenUsage } from "./types";

export function estimateUsd(usage: TokenUsage, rawInput = process.env.XINGCHI_INPUT_USD_PER_MILLION, rawOutput = process.env.XINGCHI_OUTPUT_USD_PER_MILLION): {
  usd: number | null;
  note: string;
} {
  if (!rawInput?.trim() || !rawOutput?.trim()) {
    return {
      usd: null,
      note: "Seuls les jetons sont comptés pour le moment.",
    };
  }
  const input = Number(rawInput);
  const output = Number(rawOutput);
  if (!Number.isFinite(input) || !Number.isFinite(output) || input < 0 || output < 0) {
    return { usd: null, note: "Seuls les jetons sont comptés pour le moment." };
  }
  const usd = (usage.inputTokens * input + usage.outputTokens * output) / 1_000_000;
  return {
    usd,
    note: "Estimation indicative.",
  };
}
