const BANNED: readonly { pattern: RegExp; message: string }[] = [
  { pattern: /\b(?:it|test|describe)(?:\.\w+)*\.(?:skip|only|todo|fails|skipIf|runIf)\b/, message: "Do not skip, focus or invert tests (.skip, .only, .todo, .fails, .skipIf, .runIf)." },
  { pattern: /\btoMatch(?:Inline|File)?Snapshot\b|\btoThrowErrorMatching(?:Inline)?Snapshot\b/, message: "Do not use snapshots. Assert the value that matters." },
  { pattern: /\b(?:readFile|readFileSync|createReadStream|openSync)\b|\?raw\b/, message: "Do not read files as text. Test what the code does, not what it says." },
  { pattern: /\bexpect\.(?:unreachable|fail)\b|\bassert\.fail\b/, message: "Do not force a failure. Compare a real result with what it should be." },
];

/** Blanks out comments, so a comment that mentions a banned word is fine. Strings are kept. */
function withoutComments(source: string): string {
  return source.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (_all, text: string | undefined) => text ?? " ");
}

/** REQ-RULE-002: everything wrong with a proposed test, as messages that say what to do instead. */
export function testProblems(source: string): string[] {
  const code = withoutComments(source);
  const problems = BANNED.filter((rule) => rule.pattern.test(code)).map((rule) => rule.message);
  const count = [...code.matchAll(/(?<![.\w])(?:it|test)(?:\.each\b[\s\S]*?\)|)\s*\(/g)].length;
  if (count === 0) problems.push("The file has no test. Write one to three with it(...).");
  if (count > 3) problems.push(`The file has ${count} tests. Write at most three.`);
  if (!/\bexpect\s*\(/.test(code)) problems.push("The test asserts nothing. Use expect(...).");
  return problems;
}
