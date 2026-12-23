import type { Edit } from "./schemas.ts";

/** Applies one edit, which must match exactly once. */
export function applyEdit(content: string, edit: Edit): { ok: true; content: string } | { ok: false; problem: string } {
  const first = content.indexOf(edit.old_text);
  if (first === -1) return { ok: false, problem: `old_text is not in ${edit.path}. Copy it from the file exactly, without line numbers.` };
  if (content.indexOf(edit.old_text, first + 1) !== -1) return { ok: false, problem: `old_text is in ${edit.path} more than once. Include more of the lines around it.` };
  return { ok: true, content: content.slice(0, first) + edit.new_text + content.slice(first + edit.old_text.length) };
}
