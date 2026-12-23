import { z } from "zod";

const PlaceSchema = z.object({ start: z.object({ line: z.number() }), end: z.object({ line: z.number().nullable() }) });
const FileSchema = z.object({ statementMap: z.record(z.string(), PlaceSchema), s: z.record(z.string(), z.number()) });

/** The one line number (from 1) that holds this text, ignoring indentation. */
export function lineOf(content: string, text: string): number {
  const found = content.split("\n").flatMap((line, i) => (line.trim() === text.trim() ? [i + 1] : []));
  if (found.length !== 1) throw new Error(`Expected this line once, found it ${found.length} times: ${text}`);
  return found[0] as number;
}

/**
 * REQ-ESC-004: whether the tests ran a line, from Istanbul's file map. Uses the smallest statement
 * around the line. A file no test loads has no counts, so its lines did not run.
 */
export function lineRan(coverage: unknown, path: string, line: number): boolean {
  const files = z.record(z.string(), z.unknown()).parse(coverage);
  const entry = Object.entries(files).find(([name]) => name.endsWith(`/${path}`));
  if (!entry) return false;
  const file = FileSchema.parse(entry[1]);
  const around = Object.entries(file.statementMap)
    .map(([id, place]) => ({ id, start: place.start.line, end: place.end.line ?? place.start.line }))
    .filter((s) => s.start <= line && s.end >= line)
    .sort((a, b) => a.end - a.start - (b.end - b.start));
  const smallest = around[0];
  return smallest !== undefined && (file.s[smallest.id] ?? 0) > 0;
}
