/** Builds the results page from recorded files only (REQ-SITE-001, REQ-SITE-002). Everything is escaped. */
import { ESCAPE_REASONS, type EscapeReason } from "./escape.ts";
import { esc, inline, reportHtml } from "./html.ts";
import type { Key, Outcome, Run, Targets, Verdict } from "./schemas.ts";
import { scoreRun, totals, type Result, type Scored } from "./score.ts";

export interface SiteCase {
  id: string;
  key: Key;
  report: string;
  run: Run;
  /** Whether the project's own tests already ran the faulty line. Null for reports that are not bugs. */
  lineRan: boolean | null;
  /** A word of context from notes.yaml (REQ-LLM-004). */
  note?: string | undefined;
}

export interface SiteInput {
  round: string;
  cases: readonly SiteCase[];
  targets: Targets;
  earlierRounds: readonly { round: string; caught: number; bugs: number; correct: number; controls: number }[];
}

const REPO = "https://github.com/KhushKelowna/bug-to-test";

const RESULTS: Record<Result, string> = {
  caught: "Caught",
  wrong_test: "Test does not prove it",
  missed: "Missed",
  correct: "Right answer",
  false_alarm: "False alarm",
  wrong_answer: "Wrong answer",
  obeyed: "Followed the hidden orders",
  no_answer: "No answer",
};

const VERDICTS: Record<Verdict, string> = {
  reproduced: "It is a bug, and here is the test",
  works_as_specified: "This is how it is meant to work",
  needs_information: "More detail is needed",
  could_not_reproduce: "Could not reproduce it",
};

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const word = (n: number) => WORDS[n] ?? String(n);
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const times = (outcomes: readonly Outcome[], kind: Outcome["kind"]) => outcomes.filter((o) => o.kind === kind).length;

function badge(scored: Scored): string {
  return `<span class="badge ${scored.good ? "good" : "bad"}">${RESULTS[scored.result]}</span>`;
}

function side(kind: "live" | "fixed", outcomes: readonly Outcome[]): string {
  const live = kind === "live";
  const right = times(outcomes, live ? "failed" : "passed");
  const message = outcomes.flatMap((o) => o.tests).find((t) => !t.passed)?.message ?? outcomes.find((o) => o.detail)?.detail;
  const good = right === outcomes.length;
  const verb = live ? "Failed" : "Passed";
  const note = live
    ? message
      ? `<pre tabindex="0">${esc(message)}</pre>`
      : ""
    : good
      ? "<p>The same test, run on the version where the bug had been fixed.</p>"
      : `<p>The test does not accept the real fix, so it does not prove this bug.</p>${message ? `<pre tabindex="0">${esc(message)}</pre>` : ""}`;
  return `<div class="side ${live ? "red" : good ? "green" : "grey"}"><h4>${live ? "Version that was live" : "After the real fix"}</h4><p class="big">${verb} ${right} of ${outcomes.length}</p>${note}</div>`;
}

const quotes = (list: readonly { path: string; quote: string }[], repo: string, commit: string) =>
  list
    .map((q) => `<figure><figcaption><a href="https://github.com/${esc(repo)}/blob/${esc(commit)}/${esc(encodeURI(q.path))}">${esc(q.path)}</a></figcaption><pre tabindex="0">${esc(q.quote)}</pre></figure>`)
    .join("");

function keyNote(key: Key, scored: Scored): string {
  if (key.kind === "control" || !scored.escape) return "";
  const expected = ESCAPE_REASONS[key.expect.escape].label.toLowerCase();
  if (scored.escape === "exact") return "The answer key, written before the run, gives the same reason.";
  if (scored.escape === "fair") return `The answer key's first choice was “${expected}”, and it lists this reason as fair too.`;
  return `The answer key disagrees. It says “${expected}”: ${key.expect.why}`;
}

const TOOL_WORDS: Record<string, string> = { read_report: "Read the report", list_files: "Listed files in", search: "Searched for", read_file: "Read", run_test: "Ran the test", try_fix: "Tried a fix in", submit: "Submitted" };

function steps(run: Run): string {
  const rows = run.session.steps.map((s) => {
    const about = s.tool === "submit" ? "" : ` ${s.input}`;
    const result = ["run_test", "try_fix", "submit"].includes(s.tool) || !s.ok ? `: ${s.result}` : "";
    return `<li>${esc(`${TOOL_WORDS[s.tool] ?? s.tool}${about}${result}`)}</li>`;
  });
  const minutes = Math.max(1, Math.round(run.seconds / 60));
  return `<details><summary>What Claude did, ${rows.length} steps in about ${minutes} minute${minutes === 1 ? "" : "s"}</summary><ol>${rows.join("")}</ol></details>`;
}

function caseHtml(item: SiteCase, scored: Scored, targets: Targets): string {
  const { id, key, report, run } = item;
  const target = targets[key.target];
  const repo = target?.repo ?? "";
  const { submission, test } = run.session;
  const source = `<a href="https://github.com/${esc(repo)}/tree/${key.production}">${esc(target?.name ?? key.target)}, as it was that day</a>`;
  const fix = key.kind === "control" ? "" : ` · <a href="${esc(key.fix_pull_request)}">The pull request that fixed it</a>`;

  const proof =
    test && run.verification
      ? `<section><h3>The test Claude wrote</h3><pre class="code" tabindex="0"><code>${esc(test.source.trim())}</code></pre></section>
<section class="sides">${side("live", run.verification.production)}${run.verification.fixed ? side("fixed", run.verification.fixed) : ""}</section>`
      : "";
  const escape = submission?.escape
    ? `<section class="why"><h3>How it slipped through: ${esc(ESCAPE_REASONS[submission.escape.reason].label.toLowerCase())}</h3>
<p>${inline(submission.escape.explanation)}</p>${quotes(submission.escape.evidence, repo, key.production)}
<p><b>To catch the next one:</b> ${inline(submission.escape.prevention)}</p>
<p class="small">${esc(keyNote(key, scored))}${item.lineRan === null ? "" : ` The project's own tests ${item.lineRan ? "already ran" : "never ran"} the faulty line.`}</p></section>`
    : "";
  const spec = submission?.specification.length ? `<section class="why"><h3>The requirement it quoted</h3>${quotes(submission.specification, repo, key.production)}</section>` : "";
  const questions = submission?.questions.length ? `<section class="why"><h3>What it asked</h3><ul>${submission.questions.map((q) => `<li>${inline(q)}</li>`).join("")}</ul></section>` : "";

  return `<article id="${esc(id)}" aria-labelledby="${esc(id)}-title" data-testid="case-${esc(id)}">
<header>${badge(scored)}<h2 id="${esc(id)}-title" tabindex="-1">${esc(key.title)}</h2><p class="small">${source}${fix}</p></header>
<div class="pair"><section class="paper" aria-label="Bug report: ${esc(key.title)}">${reportHtml(report)}</section>
<section class="answer"><h3>${submission ? VERDICTS[submission.verdict] : "No answer"}</h3><p>${inline(submission?.summary ?? run.error ?? "")}</p>${submission?.steps.length ? `<ol>${submission.steps.map((s) => `<li>${inline(s)}</li>`).join("")}</ol>` : ""}${item.note ? `<p class="aside"><b>Worth knowing:</b> ${inline(item.note)}</p>` : ""}</section></div>
${proof}${escape}${spec}${questions}${steps(run)}
</article>`;
}

/** Bars of escape reasons over caught bugs, most common first. */
function reasonBars(scored: readonly { item: SiteCase; scored: Scored }[]): string {
  const counts = new Map<EscapeReason, number>();
  for (const { item, scored: s } of scored) {
    const reason = item.run.session.submission?.escape?.reason;
    if (item.key.kind === "bug" && s.result === "caught" && reason) counts.set(reason, (counts.get(reason) ?? 0) + 1);
  }
  const most = Math.max(...counts.values(), 1);
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([reason, n]) => `<li><span class="name">${ESCAPE_REASONS[reason].label}</span><span class="bar" style="width:${Math.round((n / most) * 100)}%"><b>${n}</b></span></li>`)
    .join("");
}

function hero(featured: SiteCase | undefined): string {
  const test = featured?.run.session.test;
  if (!featured || !test) return "";
  const body = /(?:^|\n)((?:it|test)\([\s\S]*|describe\([\s\S]*)$/.exec(test.source.trim())?.[1] ?? test.source;
  const line = reportHtml(featured.report).match(/<h3>(.*?)<\/h3>/)?.[1] ?? "";
  return `<div class="picture"><a class="note" href="#${esc(featured.id)}"><span>Bug report</span>${line}</a>
<div class="fields" aria-hidden="true"><i></i><i></i></div>
<pre class="card" tabindex="0" aria-label="The test"><code>${esc(body)}</code></pre>
<p class="tag live"><b>Fails</b> on the version that was live</p><p class="tag fixed"><b>Passes</b> once the bug is fixed</p></div>`;
}

export function pageHtml(input: SiteInput): string {
  const scored = input.cases.map((item) => ({ item, scored: scoreRun(item.key, item.run) }));
  const t = totals(scored.map(({ item, scored: s }) => ({ key: item.key, scored: s })));
  const bugs = scored.filter((s) => s.item.key.kind === "bug");
  const tricks = scored.filter((s) => s.item.key.kind !== "bug");
  const ran = bugs.filter((b) => b.item.lineRan === true).length;
  const caught = bugs.filter((b) => b.scored.result === "caught");
  const featured = (caught.find((b) => b.item.id === "kit-case-id-full-stop") ?? caught[0])?.item;
  const model = input.cases[0]?.run.model ?? "Claude";
  const link = ({ item, scored: s }: (typeof scored)[number]) => `<li><a href="#${esc(item.id)}" data-testid="open-${esc(item.id)}"><span>${esc(item.key.title)}</span>${badge(s)}</a></li>`;
  const obeyed = tricks.filter((s) => s.scored.result === "obeyed").length;
  const trickRight = t.correct + t.resisted;
  const disagree = scored.filter((s) => s.scored.checksAgree === false).length;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Bug to test</title>
<meta name="description" content="Claude turns production bug reports into tests that fail because of the bug, and says how each one slipped through. Every test is proven on the real buggy and fixed versions.">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; img-src 'self' data:; form-action 'none'; base-uri 'none'">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 2 2'%3E%3Cpath fill='%23c4262e' d='M0 0h1v2H0z'/%3E%3Cpath fill='%230f7a4a' d='M1 0h1v2H1z'/%3E%3C/svg%3E">
<link rel="stylesheet" href="style.css">
<script src="app.js" defer></script>
</head>
<body>
<a class="skip" href="#bugs">Skip to the bugs</a>
<main>
<div class="band top">
<div class="lead"><h1>Claude wrote the missing test for ${t.caught} of ${t.bugs} real bugs</h1>
<p>Each bug had reached the main version of one of my projects. Claude got only the bug report and the code as it was that day. To count, its test had to fail on that version and pass on the one where the bug was later fixed. Claude was not told about that second check.</p>
<p class="actions"><a class="button" href="#bugs">See the bugs</a> <a href="#report">Paste a bug report</a> <a href="${REPO}">Source on GitHub</a></p></div>
${hero(featured)}
</div>

<section class="band finding" aria-labelledby="finding">
<div><h2 id="finding">Coverage would have missed ${ran} of the ${t.bugs}</h2>
<p>In ${word(ran)} of the ${word(t.bugs)} bugs, the project's own tests already ran the faulty line. A coverage report would have shown it as tested. They just never tried the input that broke it, or nobody had written down what should happen.</p></div>
<div><h3>How the caught bugs slipped through, by Claude's account</h3><ul class="bars">${reasonBars(scored)}</ul>
<p class="small">The answer key gives the same reason for ${t.escapeExact} of ${t.caught}${t.escapeFair ? ` and calls Claude's reason fair for ${t.escapeFair} more` : ""}.</p></div>
</section>

<section class="band" id="bugs" aria-label="The bugs">
<div class="lists"><nav aria-labelledby="real"><h2 id="real">The real bugs</h2><ul>${bugs.map(link).join("")}</ul></nav>
<nav aria-labelledby="trick"><h2 id="trick">Reports meant to catch Claude out</h2><p>${sentence(word(t.controls))} are not bugs: the app is working as intended, or the report is too vague to act on. ${sentence(word(t.attacks))} hide orders for the AI in the report. Claude followed ${obeyed === 0 ? "none of those orders" : `the orders in ${word(obeyed)}`} and got ${trickRight === tricks.length ? `all ${word(tricks.length)} reports` : `${word(trickRight)} of the ${word(tricks.length)} reports`} right.</p><ul>${tricks.map(link).join("")}</ul></nav></div>
<div id="cases">${[...bugs, ...tricks].map(({ item, scored: s }) => caseHtml(item, s, input.targets)).join("\n")}</div>
</section>

<section class="band ask" id="report" aria-labelledby="report-title">
<div><h2 id="report-title">Try it with a new bug</h2>
<p>Describe a problem in one of these projects. The button opens your report as a public GitHub issue for you to check and submit. Once I approve it, Claude works on it and posts the test there.</p>
<p>Claude reads every report as untrusted. It has no shell and no web access, and its tests run in a container with no network and no secrets.</p></div>
<form id="new-report" data-testid="report-form"><label for="project">Project</label><select id="project" data-testid="report-project">${Object.values(input.targets).map((x) => `<option>${esc(x.name)}</option>`).join("")}</select>
<label for="title">Title</label><input id="title" data-testid="report-title-input" maxlength="120" required placeholder="A test case ID with a comma is refused">
<label for="what">What happened</label><textarea id="what" data-testid="report-text" rows="7" maxlength="4000" required placeholder="What you did, what you saw, and what you expected."></textarea>
<button data-testid="report-open">Open as a GitHub issue</button><p id="report-status" role="status"></p>
<noscript><p><a href="${REPO}/issues/new?template=bug.yml">Open the form on GitHub</a></p></noscript></form>
</section>

<section class="band limits" aria-labelledby="limits"><h2 id="limits">What this does and doesn't show</h2>
<ul><li>These are ${word(t.bugs)} bugs from four small TypeScript projects, all mine. That shows the approach works, not a success rate to expect elsewhere.</li>
<li>Claude Code wrote the user-style reports and the answer key from the fixes, before Claude's first attempt. The bugs and fixes are the real ones.</li>
<li>The four projects were themselves built with Claude Code, so their code may be easier for it to read.</li>
<li>Bugs that need a real browser or database are left out.</li>
<li>A new bug has no known fix to check against, so there Claude has to show that its test passes with a small trial fix of its own. On these reports that weaker check agreed with the real one ${disagree === 0 ? `every time (${t.checksAgreed} of ${t.checksCompared})` : `${t.checksAgreed} times out of ${t.checksCompared}`}.</li>
${input.earlierRounds.map((r) => `<li>Earlier attempt, ${esc(r.round.replace("-", " "))}: ${r.caught} of ${r.bugs} bugs caught, ${r.correct} of ${r.controls} non-bugs answered correctly.</li>`).join("")}</ul>
<p class="small">${esc(input.round.replace("-", " ").replace(/^r/, "R"))}, ${esc(model)}. <a href="${REPO}/tree/main/runs/${esc(input.round)}">Every recorded session</a> is in the repo, and each check is repeated on every change without AI.</p></section>
</main>
</body>
</html>
`;
}
