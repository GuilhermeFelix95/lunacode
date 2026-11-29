# Contributing to Luna

Thank you for your interest in contributing to Luna. Bug reports, focused fixes, documentation, tests, and improvements are welcome. Luna is a Windows-first GUI that orchestrates coding CLIs installed by the user; contributions should preserve that role and the project's security boundaries.

## Before you start

- Check [open issues](https://github.com/GuilhermeFelix95/lunacode/issues) and [pull requests](https://github.com/GuilhermeFelix95/lunacode/pulls) to avoid duplicate work.
- For a large change or one that changes user-facing behavior, open an issue first to discuss its scope and approach.
- Do not post details of an unpatched security vulnerability in a public issue. Use a private GitHub Security Advisory if that option is available; otherwise contact the maintainer privately.

## Set up your environment

Luna is a pnpm monorepo built with Electron and TypeScript, with development focused on Windows. Use Windows, Node.js 20 or later, pnpm 12.15.0, and Git.

```powershell
git clone https://github.com/GuilhermeFelix95/lunacode.git
cd lunacode
pnpm install
pnpm --filter @luna/app dev
```

To start an agent session, install one supported CLI (`claude`, `codex`, `opencode`, or `agy`) and sign in through that CLI. Luna detects executables on `PATH`; it does not install CLIs.

## Make a change

1. Create a fork and a branch from `main`.
2. Use a descriptive branch name, such as `feat/new-adapter`, `fix/session-error`, or `docs/installation-guide`.
3. Keep changes focused and follow existing patterns. Write code, comments, and technical documentation in English. User-facing UI text must use i18n for English and pt-BR.
4. To add a CLI, create an isolated adapter in `adapters/<cli>` using the shared interface. Do not add CLI-specific behavior to the application.
5. To add an IPC channel, update the shared contract, the main-process handler, and the preload API. Process and file access must continue through typed IPC.
6. Never add credentials, tokens, API keys, prompts, or agent output to source code, fixtures, or logs.

## Run local checks

Before opening a pull request, run the available checks:

```powershell
pnpm format:check
pnpm lint
pnpm -r --if-present typecheck
pnpm test
pnpm --filter @luna/app build
```

Vitest unit tests are required for adapter logic. If a check cannot be run, say which one and why in the pull request.

## Open a pull request

- Center each PR on one problem or one feature. It may touch multiple packages when those changes are needed for the same outcome.
- Split unrelated changes into separate PRs. If the change spans several features or needs a broad design decision, discuss it in an issue first and consider delivering it in reviewable steps.
- There is no fixed line-count limit. The maintainer may ask to split a diff when its scope makes careful review difficult.
- Open the PR against `main` and describe the problem, the solution, and the user-visible effects.
- Link a related issue when there is one.
- List the checks you ran and include screenshots for UI changes.
- A PR is ready to merge when the required `check` CI job passes, review feedback is resolved, and a maintainer approves it.

Commit messages follow the style used in the repository, for example `feat(area): summary` or `fix(area): summary`.

## License for contributions

By intentionally submitting a contribution for inclusion in Luna, you make it available under the Apache License 2.0 terms, as described in section 5 of the license, unless a separate agreement applies. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
