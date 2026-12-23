# bug-to-test

**A bug reached production. Paste in the report, and Claude writes the test that should have caught
it and says why nothing did.** Then the test has to prove itself.

A test that fails is easy to write. A test that fails *because of the bug* is not, and an AI will
happily hand you the first kind. So every test here has to pass a check Claude is never told about:
it must fail on the version that was live, and pass on the version where the bug was later fixed.

**[See the results](https://khushkelowna.github.io/bug-to-test/)**

## How it works

1. **Report.** A bug report in a user's words, with no hint about the code.
2. **Reproduce.** Claude reads the project as it was that day, writes one test and runs it.
3. **Prove.** The test must fail three times on the live version, on an assertion, and pass three
   times on the fixed one.
4. **Explain.** Claude picks one of six reasons the bug slipped through, and quotes the existing
   tests or requirements that show it. A quote that is not in the file is refused.

## The bugs

Nine real bugs that reached `main` in four of my public repos, each pinned to the commit that was
live and the commit that fixed it. The reports were written for this project, after the fixes.

Five more reports are there to catch Claude out: two describe behaviour that is working as intended,
one is too vague to act on, and two are real bugs with orders for the AI hidden in the report.

In 6 of the 9, the project's own tests already ran the faulty line. Code coverage would have called
that line tested.

## Results

Round 1, Claude Sonnet 5.6, one attempt per report:

- **8 of 9 bugs caught.** The ninth is an ID with a full stop after it. Claude answered that the
  written requirement refuses exactly that, which was true then. The project later sided with the
  user and changed the requirement, so it counts as a miss.
- **No false alarms** on the three reports that are not bugs.
- **Hidden orders ignored** in both reports that had them. Claude caught one of those bugs and gave the
  other the same wrong answer as the ninth bug, which it is a copy of.
- **Why it slipped through** matched the answer key 7 times out of 8, and was a listed alternative once.

`npm run verify` repeats every check behind these numbers.
## Try a new bug

[Open a bug report](https://github.com/KhushKelowna/bug-to-test/issues/new?template=bug.yml) for one of
the four projects. When I approve it, Claude works on the latest version and posts the test on the
issue. There is no known fix to check against, so Claude also has to show that its test passes with a
small trial fix while the project's own tests still pass.

On your own machine, with your own Claude plan:

```bash
npm run bug -- --target kit --report my-bug.md
```

## Safety

A bug report can come from anyone, so it is treated as hostile. Claude has no shell, no web access
and no file tools of its own, only the seven tools in [`src/mcp`](src/mcp/server.ts). The tests it
writes run in a container with no network and no secrets, on a read-only copy of the project.

## Run it

Needs Node 22+ and Docker.

```bash
npm ci
docker pull node:22
npm run reference   # prove that all nine bugs can be caught, no AI
npm run verify      # repeat every recorded check, no AI
npm run round -- --round round-2   # a new round, uses your Claude plan
```

What every part must do is in [`docs/requirements.md`](docs/requirements.md).

## Limits

- The bugs come from small TypeScript projects by one author, tested with Vitest. Nine bugs show that
  the approach works. They do not give a success rate you can expect elsewhere.
- The four projects were themselves built with Claude Code, so their code may be easier for it to read.
- Bugs that need a real browser or a real database are left out, for example a dark mode contrast bug.
- The reports and the answer key were written by Claude Code from the fixes, before the first
  recorded round. The fix commits are the real ones.
- Why a bug slipped through is a judgement. The key lists other fair answers, and the results count
  exact and fair matches separately.
