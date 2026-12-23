import { z } from "zod";
import { SERVER } from "./prompt.ts";

const InitSchema = z.object({ type: z.literal("system"), subtype: z.literal("init"), model: z.string(), mcp_servers: z.array(z.object({ name: z.string(), status: z.string() })) });
const ResultSchema = z.object({ type: z.literal("result"), subtype: z.string(), is_error: z.boolean(), num_turns: z.number().optional(), result: z.string().optional() });

export type StreamResult = { ok: true; model: string; turns: number | null } | { ok: false; problem: string };

/** Reads the CLI's stream. A run that never really started, such as one over the usage limit, is a problem and not an answer. */
export function readStream(stdout: string): StreamResult {
  const events = stdout.split("\n").flatMap((line): unknown[] => {
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  });
  const init = events.map((e) => InitSchema.safeParse(e)).find((r) => r.success)?.data;
  const result = events.map((e) => ResultSchema.safeParse(e)).findLast((r) => r.success)?.data;
  if (!init) return { ok: false, problem: "Claude Code did not start." };
  if (!init.mcp_servers.some((s) => s.name === SERVER && s.status !== "failed")) return { ok: false, problem: "The tool server did not start." };
  if (!result) return { ok: false, problem: "Claude Code stopped without a result." };
  if (result.is_error && result.subtype !== "error_max_turns") return { ok: false, problem: `Claude Code failed: ${(result.result ?? result.subtype).slice(0, 300)}` };
  return { ok: true, model: init.model, turns: result.num_turns ?? null };
}
