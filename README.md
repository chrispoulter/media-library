# Media Library — Electron React Starter

A Windows-first media library built on the reusable Electron React starter. The renderer is a React SPA; the Electron main process is the local backend. No HTTP server or database is required.

## Using Media Library

1. Run `npm ci` and `npm run dev`.
2. Open Settings, choose your Movies and TV shows folders, and save. The app recursively scans supported local video files.
3. Browse Movies, TV shows or the 30 most recently modified titles. Search or sort by title/date. Open a title to view details, seasons and episodes; use Play to launch your OS default player.
4. Optionally paste your TMDB **API Read Access Token** (Bearer token, not the short v3 API key) under Settings. Posters, descriptions and release years are retrieved automatically. Fetch missing metadata or refresh all metadata manually. No token is required to browse or play local files.

Supported examples: `Example Movie (2024).mkv`, `Example.Movie.2024.1080p.mp4`, `Example.Show.S01E02.mkv`, `Example Show/Season 1/S01E02.mp4`. TV grouping is based on the parsed show name. Files without recognised episode numbering are skipped with a warning; symlinks are skipped. Date ordering uses filesystem modification time, not the date a file was copied. Metadata matching uses movie primary release year or TV premiere year when available, and prefers exact title/year matches. Add an explicit year in parentheses to distinguish remakes or ambiguous titles. When no exact title matches, the app uses TMDB’s ranked results, including alternative titles, while respecting any known year. A missing or ambiguous year can still lead to incorrect metadata. Artwork URLs/metadata are cached locally; poster images are loaded from TMDB. This is a separate app identity from the original Media Library and does not import its settings or cache.

This product uses the TMDB API but is not endorsed or certified by TMDB.

## Stack

- Electron, electron-vite, Vite, TypeScript strict mode, npm and Node.js 24 LTS
- React, React Router (hash routing), TanStack Query, Tailwind CSS, shadcn-style local UI primitives, Lucide and Sonner
- React Hook Form and Zod, shared IPC contracts, electron-store, electron-log
- electron-builder, electron-updater, NSIS, GitHub Actions, Dependabot
- ESLint, Prettier, Vitest, React Testing Library, Playwright

The lockfile pins the tested dependency resolution. Keep Electron current and review major dependency upgrades.

## Start a new application

1. Create a repository from this template, or clone it. To start without the Media Library feature, use the pre-feature starter commit `f121210` or remove the library feature, routes and corresponding main/preload/shared contracts.
2. Install Node.js 24 LTS and npm; Git and VS Code are recommended.
3. Set a unique application identity before releasing to users:

```bash
npm ci
npm run configure -- my-app "My App" com.example.myapp
npm run format
npm run dev
```

The configuration script changes the npm package name, display name, app ID and development user-data directory. It updates the lockfile. Replace the Media Library product artwork in the build/resources folders and review the license. If you change an existing published app's identifier, installed copies may no longer update or find their settings.

## Commands

| Command                | Purpose                                                      |
| ---------------------- | ------------------------------------------------------------ |
| `npm ci`               | Reproducible installation, including the Electron executable |
| `npm run dev`          | Development with renderer HMR                                |
| `npm run start`        | Preview built output                                         |
| `npm run typecheck`    | Check main/preload and renderer types                        |
| `npm run lint`         | ESLint                                                       |
| `npm run format`       | Format source                                                |
| `npm run format:check` | Check formatting                                             |
| `npm test`             | Unit and component tests                                     |
| `npm run build`        | Typecheck and build all three Electron targets               |
| `npm run test:e2e`     | Build and run desktop smoke tests on a desktop-capable host  |
| `npm run build:win`    | Windows NSIS installer                                       |
| `npm run build:mac`    | macOS installer (run on macOS)                               |
| `npm run build:linux`  | Linux AppImage and DEB (run on Linux)                        |

## Architecture

```text
src/
  main/
    app/            Window lifecycle, native menu, sender validation
    ipc/            IPC endpoint registration
    services/       Application services
    infrastructure/ Logging, credential encryption and window state
    index.ts        Composition root
  preload/          Minimal, explicit contextBridge API
  shared/           DTOs, Zod schemas, app configuration, channel identifiers
  renderer/
    src/
      app/          Providers, router, theme and error boundary
      components/ui Reusable local UI primitives
      features/     Feature-specific pages, components and hooks
      layouts/      Application shell
      lib/          Shared frontend helpers
      styles/       Tailwind theme
tests/e2e/           Desktop smoke tests
```

The main process is ESM; the preload is bundled CommonJS for Electron's sandbox restrictions; the renderer is an ordinary React SPA. The renderer must never import main-process code or Node APIs. Keep shared modules free of privileged dependencies.

### Add a feature

1. Define contract data and validation in `src/shared`.
2. Implement logic in a main service, with platform operations in infrastructure.
3. Register the IPC handler with sender and input validation.
4. Add the narrow operation to DesktopApi and preload.
5. Build a feature query/mutation hook and UI under `renderer/src/features`.
6. Add a route and tests.

The included button is a small local shadcn-style primitive, not a complete generated shadcn component library. The `components.json` and Tailwind theme provide a starting point when adding components; review generated components and theme tokens before use.

### Local data and security

Packaged applications use Electron's OS-standard user-data path. Development is isolated under a separate app-data folder. Settings, window geometry and log files are independent files.

- Sandbox and context isolation are enabled, Node integration is disabled, navigation/popups and permission requests are denied by default.
- The packaged renderer has a restrictive CSP, allowing images from TMDB only in addition to local resources. The development-only CSP allows Vite fast-refresh/HMR.
- Only explicitly exposed IPC methods cross the preload bridge. Validate inputs in the main process; TypeScript types alone are not validation.
- The TMDB read access token is encrypted using safeStorage and stored separately from ordinary settings. The adapter refuses insecure Linux basic-text fallback. The token is not returned to the renderer. TMDB receives media titles and movie years, never local paths.
- Do not send tokens through logs or embed secrets in the renderer bundle. No telemetry is enabled.
- Logs rotate at approximately 5 MB into `main.old.log`, retaining one previous file. File logs include information, warnings and errors; the development console also includes debug messages. Library scanning and metadata refreshes log counts and timings, and failed lookups or playback may include media titles or filenames. Credentials and request headers are not logged by the library service. Review log contents before sharing, and review retention/privacy requirements per project.
- Background tasks should be cancellable and kept off the UI thread. Add database access only if requirements justify it.

## Releases

CI checks formatting, lint, tests, builds and the desktop smoke test on Windows. Release workflow builds Windows x64 and ARM64 installers and publishes release assets and electron-updater metadata after a version tag.

Before release:

- Configure a unique app identity, artwork, and the target repository. electron-builder infers GitHub publishing details from the git remote.
- Set `CSC_LINK` and `CSC_KEY_PASSWORD` repository secrets for production signing, or adapt the job for your approved signing service. Keep certificates outside version control. Unsigned development builds are possible; do not distribute unsigned production installers.
- Ensure the GitHub Releases feed is reachable by installed apps. Private GitHub repos need a separately authorised update distribution strategy; don't embed a PAT.
- Test installation, update from an older version, restart and uninstall on clean target machines. Publishing is not enabled during local builds.
- macOS and Linux build commands are included, but those release jobs are not enabled by default. macOS distribution requires signing/notarisation; additional targets need testing.

```bash
git tag v0.1.0
git push origin v0.1.0
```

App checks for updates at launch after five seconds. The user chooses when to download and restart. Development builds deliberately disable updating. Manual update status and actions are available under Settings.

## Validation

The template includes unit tests for settings validation, trusted sender URL matching, filename parsing, recursive scanning and path containment, a component interaction test and a Playwright test for scanning movies/TV, browsing and restoring preferences after restart. The automated tests do not call TMDB or launch external media players. The Playwright Electron API is experimental; desktop smoke tests require a suitable desktop environment. Real signed release and update acceptance tests need the target OS and signing credentials.

## License

MIT.
