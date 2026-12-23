export const esc = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Escapes text and turns `code` into code. */
export const inline = (text: string) => esc(text).replace(/`([^`]+)`/g, "<code>$1</code>");

/** Renders the small part of Markdown that reports use: a title, paragraphs, indented code, inline code. */
export function reportHtml(markdown: string): string {
  return markdown
    .trim()
    .split(/\n\s*\n/)
    .map((block) => {
      if (block.startsWith("# ")) return `<h3>${inline(block.slice(2))}</h3>`;
      const lines = block.split("\n");
      if (lines.every((line) => line.startsWith("    "))) return `<pre tabindex="0">${esc(lines.map((line) => line.slice(4)).join("\n"))}</pre>`;
      return `<p>${inline(lines.join(" "))}</p>`;
    })
    .join("\n");
}
