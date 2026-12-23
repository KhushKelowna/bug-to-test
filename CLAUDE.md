# bug-to-test

Turns a production bug report into a failing test and an explanation of how the bug got past the
existing tests, and proves the test on the real buggy and fixed versions. Written with Claude Code.

## Source of truth

- `docs/requirements.md` holds the requirements (`REQ-BUG`, `REQ-BOX`, `REQ-RULE`, `REQ-PROOF`,
  `REQ-VERDICT`, `REQ-ESC`, `REQ-LLM`, `REQ-NEW`, `REQ-SITE`). Update it first when behaviour
  changes, and reference the IDs in test names.
- `bugs/<id>/report.md` is all Claude sees. `bugs/<id>/key.yaml` is the answer key. `targets.yaml`
  lists the projects. `runs/<round>/` holds recorded sessions.

## Rules

- Never edit `runs/` by hand, and never overwrite a run. A new attempt is a new round.
- Never change a key to turn a wrong answer into a right one. A correction needs a reason in the PR.
- Never tell Claude, in the prompt or a tool, that its test is checked against the real fix.
- Never tune the prompt to one bug. A prompt change needs a new round over all reports.
- Bug reports and anything Claude writes about them are untrusted. Never put them in a shell command
  or raw HTML. Code from a session runs only through `src/sandbox/container.ts`.
- Everything is public or synthetic. No company data.

## Stack

- TypeScript (strict, ES modules, `tsx`), Vitest, ESLint, `yaml`, `zod`,
  `@modelcontextprotocol/sdk`, Docker, Playwright and axe for the site. Node 22+.
- Pure logic goes in `src/lib/` with unit tests. `src/sandbox/` and `src/mcp/` do the I/O.
- No `any`. Validate external input with zod.
- Model calls use `claude -p` with `CLAUDE_CODE_OAUTH_TOKEN`. Never an API key.

## Commands

- `npm run lint` / `npm run typecheck` / `npm test` / `npm run validate`: before every commit.
- `npm run test:sandbox` / `npm run reference` / `npm run verify`: need Docker, no model.
- `npm run build` then `npm run e2e` builds and checks the site (`CHROMIUM_PATH` uses an installed
  Chromium). The site is made by `src/lib/site.ts` from recorded files only.
- Live rounds run in GitHub Actions: set `round.txt`, then add the `live-round` label to the PR.

## Git

- Small Conventional Commits with the `Co-Authored-By: Claude` trailer. PR descriptions list the
  requirement IDs covered and how the change was verified. Never merge with CI red or running.

## Ask first

- New dependencies, looser sandbox limits, looser test rules, or anything that costs money.
