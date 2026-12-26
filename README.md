# Media Library

A desktop application for organizing and browsing your personal collection of movies and TV shows. Built with Electron, React and TypeScript.

## Features

- **Movies** — Browse, search and sort your movie collection, with posters, descriptions and release years.
- **TV Shows** — Browse your TV collection with seasons and episode listings.
- **Recently Added** — View up to 100 of the most recently modified items across both libraries.
- **Media Details** — View movie and episode file paths and open files in your default media player.
- **Metadata** — Automatically retrieve movie and TV show information and posters, with local caching and manual refresh.
- **Settings** — Configure media directories, theme preference and metadata provider credentials.
- **Light / Dark / System theme** — Follow the system preference or select a theme manually.
- **Persistent window state** — Restore window size, position and maximized state across restarts.
- **Automatic updates** — Check at startup or manually in Settings. Native dialogs ask before downloading in the background and restarting to install.

## Supported Formats

`mp4` `mkv` `avi` `mov` `wmv` `m4v` `webm` `mpg` `mpeg` `ts` `m2ts`

## Tech Stack

| Layer              | Technology                                       |
| ------------------ | ------------------------------------------------ |
| Desktop shell      | Electron                                         |
| UI                 | React, TypeScript, React Router, TanStack Query  |
| Styling            | Tailwind CSS, Lucide, Sonner                     |
| Forms & validation | React Hook Form, Zod                             |
| Build tooling      | Vite, electron-vite                              |
| Local storage      | electron-store, JSON files, Electron safeStorage |
| Logging            | electron-log                                     |
| Packaging          | electron-builder                                 |
| Auto-update        | electron-updater                                 |
| Testing            | Vitest, React Testing Library, Playwright        |
| CI/CD              | GitHub Actions                                   |

## Recommended IDE Setup

[VS Code](https://code.visualstudio.com/) + [ESLint](https://marketplace.visualstudio.com/items?itemName=dbaeumer.vscode-eslint) + [Prettier](https://marketplace.visualstudio.com/items?itemName=esbenp.prettier-vscode)

## Project Setup

Use the Node.js version specified in `.nvmrc` (currently 26). CI and release workflows read the same file, and `package.json` declares the supported major version.

### Install

```bash
npm ci
```

### Development

```bash
npm run dev
```

### Typecheck

```bash
npm run typecheck
```

### Lint & Format

```bash
npm run lint
npm run format
npm run format:check
```

### Tests

```bash
npm test
npm run test:e2e
```

The end-to-end tests build and launch the Electron application using Playwright and require a desktop-capable environment. On headless Linux, run `xvfb-run -a npm run test:e2e`. Automated tests do not call TMDB or open external media players.

Focus tests on critical application behaviour: media scanning and matching, caching, playback, settings, security, updates and core user journeys. Prefer meaningful regression tests over coverage targets, tests of third-party UI components or assertions tied to internal implementation details. Verify the packaged installer, real update delivery and playback manually.

## Build

```bash
# Windows (NSIS installer)
npm run build:win

# macOS (DMG, ZIP)
npm run build:mac

# Linux (AppImage, DEB)
npm run build:linux
```

Build output is written to `dist/`. Build on the operating system you are targeting. CI checks and tests each branch on Ubuntu; the release workflow builds and packages on Windows, macOS and Linux.

## How Media Scanning Works

The app recursively scans the directories configured in Settings. No database or separate server is required. Successfully searched titles (including titles with no provider match) are cached. Use **Refresh all metadata** in Settings to explicitly repeat those searches. Missing poster downloads are retried without repeating metadata searches.

- **Movies** — Movie titles are derived from filenames, for example `Example Movie (2024).mkv` or `Example.Movie.2024.1080p.mp4`.
- **TV Shows** — Show titles and season/episode numbers are derived from filenames and folders, for example `Example.Show.S01E02.mkv`, `Example Show 1x02.mp4` or `Example Show/Season 1/S01E02.mp4`. Files without recognized episode numbering are skipped.
- **Recently Added** — Ordering is based on filesystem modification time (`mtime`), not the time a file was copied into the library.

Symbolic links are skipped. Media files are opened with the operating system's default player.

## Sample Media Library

Generate a reusable sample library for manual testing:

```bash
npm run generate:sample-media
```

Set the media directories in Settings to the absolute paths of:

- `test-media/movies`
- `test-media/tv-shows`

The generator creates placeholder video files with real titles, varied extensions and staggered modification times. They are not playable videos. The generated directory is ignored by Git.

## Application Icons

Regenerate the application and installer icons from `resources/icon.svg`:

```bash
npm run generate:icons
```

To use a different source image:

```bash
npm run generate:icons -- path/to/source.png
```

The script generates `resources/icon.png` and the PNG, ICO and ICNS icons in `build/`.

## Local Data

Application data is stored in the operating system's standard application-data directory:

- Windows: `%APPDATA%`
- macOS: `~/Library/Application Support/`
- Linux: `~/.config/` (or `$XDG_CONFIG_HOME`)

The application uses the `media-library-dev` subdirectory in development and `Media Library` when installed.

| File or directory        | Contents                                    |
| ------------------------ | ------------------------------------------- |
| `settings.json`          | Media directories and preferences           |
| `window-state.json`      | Window position, size and maximized state   |
| `media-credentials.json` | Provider credentials encrypted by the OS    |
| `metadata/`              | Cached metadata                             |
| `posters/`               | Downloaded poster images                    |
| `logs/main.log`          | Application, scanning and metadata activity |

Logs rotate at approximately 5 MB, retaining one previous file (`main.old.log`). For detailed per-title metadata diagnostics, launch the application with the environment variable `MEDIA_LIBRARY_LOG_LEVEL=debug`. Logs may contain media titles and poster filenames, but not provider credentials. Review them before sharing.

## Project Structure

```text
src/
├── main/                 # Electron main process
│   ├── app/              # Window lifecycle and application setup
│   ├── infrastructure/   # Logging, credentials and window state
│   ├── ipc/              # IPC handlers
│   └── services/         # Media scanning, metadata, posters and updates
├── preload/              # Secure IPC bridge
├── renderer/             # React application
│   └── src/
│       ├── app/          # Routing, providers and theme
│       ├── components/   # Shared UI components
│       ├── features/     # Movies, TV shows and settings
│       ├── layouts/      # Application layout
│       ├── lib/          # Frontend helpers
│       └── styles/       # Tailwind CSS and theme
└── shared/               # Shared contracts, types and validation
scripts/                  # Sample media and icon generators
tests/e2e/                # Playwright desktop tests
.github/workflows/        # CI and release workflows
```

The main process handles filesystem access and network requests. The renderer runs with context isolation and sandboxing enabled and communicates with the main process through the preload IPC bridge.

## Releases

The release workflow runs automatically when a version tag is pushed. It builds the following packages on native runners, then publishes all assets and electron-updater metadata in one GitHub Release:

| Platform | Architectures                       | Packages       |
| -------- | ----------------------------------- | -------------- |
| Windows  | x64, ARM64                          | NSIS installer |
| macOS    | Universal (Intel and Apple Silicon) | DMG, ZIP       |
| Linux    | x64                                 | AppImage, DEB  |

Unit and end-to-end tests run in CI, not during release packaging. Confirm CI has passed for the commit you intend to tag.

You can also run the Release workflow manually from GitHub Actions to build installers without publishing a release. Manual builds use a version such as `1.0.0-ci.42`, based on the package version and workflow run number, and are available as workflow artifacts.

```bash
git tag v1.0.0
git push origin v1.0.0
```

Use a new version tag for each release. No additional repository secrets are required for unsigned or ad-hoc-signed test builds. Configure these optional repository secrets for signed distribution:

- Windows: `CSC_LINK` and `CSC_KEY_PASSWORD`.
- macOS: `MAC_CSC_LINK` and `MAC_CSC_KEY_PASSWORD` for a Developer ID Application certificate; `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID` for notarization.

Without a Mac signing certificate, the workflow creates ad-hoc-signed builds for testing. These are not suitable for general distribution or automatic updates. macOS requires Developer ID signing and notarization for normal distribution; automatic updates require a properly signed application. Unsigned Windows installers may display security warnings.

Automatic updates require the installed application to be able to access the release feed. Private repositories require an authorized update distribution strategy; do not embed a GitHub access token in the application. Development builds do not check for updates.

## License

MIT. See [LICENSE](LICENSE).
