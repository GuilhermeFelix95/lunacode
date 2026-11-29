# Luna

Luna is an open-source Agentic Development Environment (ADE) that runs the coding CLIs already installed on your machine. It is a GUI orchestrator, not a CLI replacement or an AI provider.

## Supported CLIs

Luna detects supported CLIs from your `PATH` and reuses your existing logins and session history:

- **Claude Code**
- **Codex**
- **OpenCode**
- **Antigravity**

## Downloads

Prebuilt installers for Windows (`.exe`), macOS (`.dmg` / `.zip`), and Linux (`.AppImage` / `.deb`) are available on [GitHub Releases](https://github.com/GuilhermeFelix95/lunacode/releases).

## Development

Requirements: Node.js >= 20 and `pnpm`.

```bash
pnpm install
pnpm --filter @luna/app dev
```

### Verification

```bash
pnpm format:check
pnpm lint
pnpm --filter @luna/app typecheck
pnpm test
pnpm --filter @luna/app build
```

## License

Apache-2.0
