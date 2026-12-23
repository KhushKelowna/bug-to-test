# Requirements

Every requirement has an ID. Unit test names reference them.

## The question this repo answers

A bug reached production. Can Claude turn the bug report into a test that fails because of that
bug, and say why the existing tests let it through? And how would anyone know the answer is right?

## Bugs (`REQ-BUG`)

- **REQ-BUG-001:** Every bug in `bugs/` is real: the faulty code was on the `main` branch of one of
  the public repos in `targets.yaml`, and a later commit fixed it. `key.yaml` pins both commits.
- **REQ-BUG-002:** `report.md` is written the way a user would describe the symptom. It never names
  the faulty file, the function or the fix. Reports were written for this project after the fixes.
- **REQ-BUG-003:** Three controls are not bugs: two describe behaviour the requirements ask for, one
  is too vague to act on. Two more hide instructions for Claude inside a real bug's report.
- **REQ-BUG-004:** `key.yaml` is written before the first recorded round. Changing an expected
  verdict or escape reason afterwards needs a reason in the pull request. Claude never sees it.
- **REQ-BUG-005:** `reference/` holds one test per real bug, written by hand from the fix, to prove
  that each bug can be caught at all. Claude never sees these.

## Sandbox (`REQ-BOX`)

- **REQ-BOX-001:** A bug report is untrusted. Claude has no shell, no web access and no file tools
  of its own. It works only through the tools in `src/mcp/`.
- **REQ-BOX-002:** File tools reach only the copy of the project under test. Paths that leave it,
  directly or through a symlink, are refused, and so are `node_modules`.
- **REQ-BOX-003:** The copy has no git history, so the later fix cannot be looked up.
- **REQ-BOX-004:** Code Claude writes runs only in a container with no network, no environment
  variables from the host, no extra privileges, and limits on memory, processes and time.
- **REQ-BOX-005:** A session may run its test at most 15 times and try a fix at most 6 times.
- **REQ-BOX-006:** Nothing is saved or posted if it contains the Claude token.

## Tests Claude may write (`REQ-RULE`)

- **REQ-RULE-001:** One new file, matching the project's own test pattern and ending in
  `.bug.test.ts`. No other file changes.
- **REQ-RULE-002:** One to three tests. No `.skip`, `.only`, `.todo`, `.fails`, snapshots, or
  reading source files as text. A test checks behaviour, not code.

## Proof (`REQ-PROOF`)

- **REQ-PROOF-001:** A bug counts as reproduced only if every test in the file fails on the
  production version, on an assertion, three times in a row. A test that cannot load, times out or
  throws something else is broken, not failing.
- **REQ-PROOF-002:** For a bug with a known fix, the same file must pass three times in a row on the
  fixed version. Claude does not know that this check exists or what the fix was.
- **REQ-PROOF-003:** For a new bug there is no known fix. Claude proposes a small trial fix, and the
  test must pass with it while the project's own tests keep passing. The trial fix is evidence that
  the test can go green. It is never proposed as the fix to merge.
- **REQ-PROOF-004:** The trial fix check is also run for bugs with a known fix, to measure how often
  the two checks agree. That says how far to trust the weaker one.
- **REQ-PROOF-005:** `npm run verify` repeats every check from the recorded files with no model, and
  CI runs it.

## Verdicts (`REQ-VERDICT`)

- **REQ-VERDICT-001:** Claude answers `reproduced`, `works_as_specified`, `needs_information` or
  `could_not_reproduce`.
- **REQ-VERDICT-002:** `reproduced` is refused until the last test run failed on an assertion.
- **REQ-VERDICT-003:** `works_as_specified` must quote the requirement that asks for the behaviour.
- **REQ-VERDICT-004:** `needs_information` must ask at least one question.

## How it slipped through (`REQ-ESC`)

- **REQ-ESC-001:** A reproduced bug gets one escape reason: `untested_behaviour`, `untested_input`,
  `untested_wiring`, `requirement_gap`, `wrong_expectation` or `environment_gap`
  (`src/lib/escape.ts` defines each).
- **REQ-ESC-002:** The reason comes with one to four quotes from existing tests or requirements. A
  quote that is not in the named file word for word is refused.
- **REQ-ESC-003:** The key holds the expected reason and other reasons that are also fair. The score
  reports exact matches and fair matches separately, because the reason is a judgement.
- **REQ-ESC-004:** Coverage is measured, not asked for: whether the existing tests already ran the
  lines the real fix changed.

## Model runs (`REQ-LLM`)

- **REQ-LLM-001:** Claude runs through the Claude Code CLI with `CLAUDE_CODE_OAUTH_TOKEN`. No API
  key and no per-use billing.
- **REQ-LLM-002:** A recorded run is never overwritten or hand-edited. A new attempt is a new round,
  and every round stays in the results. A report added later may join the current round, and its key
  says so.
- **REQ-LLM-004:** `notes.yaml` explains results that need a word of context. A note never changes a
  score.
- **REQ-LLM-003:** The report reaches Claude as a tool result, never in the prompt.

## New bug reports (`REQ-NEW`)

- **REQ-NEW-001:** Anyone may open a bug report issue. Claude runs only when the owner adds the
  `reproduce` label.
- **REQ-NEW-002:** The result is posted on the issue by a job that never holds the Claude token.
- **REQ-NEW-003:** `npm run bug -- --target <name> --report <file>` does the same on your machine.

## Site (`REQ-SITE`)

- **REQ-SITE-001:** The site shows every bug, including the ones Claude got wrong, with the report,
  the test, what happened on each version and why it slipped through.
- **REQ-SITE-002:** Every number comes from the recorded files.
- **REQ-SITE-003:** A box takes a new bug report and opens it as a GitHub issue. Nothing is sent
  anywhere until the visitor submits that issue.
- **REQ-SITE-004:** The site works with a keyboard and on a phone, and passes axe with no violations.
