# Development guidelines

## Project structure

- `src/main`: Electron lifecycle, filesystem access, metadata, storage and IPC handlers.
- `src/preload`: typed and restricted bridge between main and renderer processes.
- `src/renderer/src`: React UI, feature components and hooks.
- `src/shared`: contracts, types and validation shared between processes.
- `tests/e2e`: Playwright tests against the built desktop application.

## Code style

- Prefer readable, descriptive names and straightforward control flow over terse expressions.
- Use braces for conditional statements and blank lines between logical blocks.
- Prefer named functions for non-trivial operations; avoid deeply nested expressions.
- Explain non-obvious decisions in comments, not the behaviour of obvious code.
- Follow the existing formatting and folder conventions.

## Engineering principles

- Keep changes focused on the requested behaviour; avoid unrelated refactoring.
- Prefer existing library functionality over custom implementations.
- Avoid speculative abstractions, unnecessary settings and new dependencies without a concrete need.
- Separate responsibilities when it improves readability, not merely to reduce file length.
- Preserve sandboxing, context isolation, IPC validation and encrypted credentials.
- Keep live library IPC state in the app-level React provider. Updates are handled in the main process using native dialogs. Use TanStack Query for ordinary request/response operations.
- Keep metadata caching and IPC progress updates efficient. Do not cache transient failures as successful searches.
- Test application behaviour and regressions rather than third-party library internals.

## Checks

Use the Node.js version in `.nvmrc`. Run `npm ci` to install dependencies.

Before opening a PR, run `npm run format:check`, `npm run lint`, `npm test` and `npm run test:e2e`. On headless Linux, use `xvfb-run -a npm run test:e2e`. See the README for packaging and release instructions.
