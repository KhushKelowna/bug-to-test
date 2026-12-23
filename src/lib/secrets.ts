const TOKEN = /sk-ant-[A-Za-z0-9_-]{10,}/;

/** REQ-BOX-006: whether text holds a Claude token, given the one in use when there is one. */
export function holdsSecret(text: string, token: string | undefined): boolean {
  return TOKEN.test(text) || (token !== undefined && token.length >= 8 && text.includes(token));
}
