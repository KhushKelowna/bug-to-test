const squash = (text: string) => text.replace(/\s+/g, " ").trim();

/** REQ-ESC-002: whether a quote is in a file word for word. Line breaks and indentation do not matter. */
export function hasQuote(content: string, quote: string): boolean {
  const wanted = squash(quote);
  return wanted.length > 0 && squash(content).includes(wanted);
}
