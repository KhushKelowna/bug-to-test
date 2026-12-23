# Guardrails let a hard wait through, with no warning

I installed the plugin and skipped the settings screen, because the docs say the folders default
to "tests" and "src/pages". Then I added `await page.waitForTimeout(1000)` to tests/login.spec.ts
and the edit went straight through. The guard should have blocked it.

There was no error at all. From the debug log, the guard hook was started like this:

    guard-hook --tests ${user_config.tests_dir} --pages ${user_config.pages_dir}

So the placeholders were never replaced. Whatever the reason for that, a guard that can't read
its settings should use the default folders. It shouldn't quietly guard nothing.
