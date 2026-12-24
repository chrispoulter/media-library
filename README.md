# Media Library

A desktop application for organizing and browsing your personal collection of movies and TV shows. Built with Electron, React and TypeScript.

## Features

- **Movies** — Browse, search and sort your movie collection, with posters, descriptions and release years.
- **TV Shows** — Browse your TV collection with seasons and episode listings.
- **Recently Added** — View up to 100 of the most recently modified items across both libraries.
- **Media Details** — View movie and episode file paths and open files in your default media player.
- **Metadata** — Automatically retrieve movie and TV show information and posters from TMDB, with local caching and manual refresh.
- **Settings** — Configure media directories, theme preference and metadata provider credentials.
- **Light / Dark / System theme** — Follow the system preference or select a theme manually.
- **Persistent window state** — Restore window size, position and maximized state across restarts.
- **Automatic updates** — Check for application updates and choose when to download and install them.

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

Use Node.js 26, matching the GitHub Actions workflows.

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

The end-to-end tests build and launch the Electron application using Playwright and require a desktop-capable environment. Automated tests do not call TMDB or open external media players.

## Build

```bash
# Windows (NSIS installer)
npm run build:win

# macOS (DMG)
npm run build:mac

# Linux (AppImage, DEB)
npm run build:linux
```

Build output is written to `dist/`. Windows is the primary supported platform and is tested by CI. macOS and Linux build targets are available but are not covered by the release workflow.

## How Media Scanning Works

The app recursively scans the directories configured in Settings. No database or separate server is required.

- **Movies** — Movie titles are derived from filenames, for example `Example Movie (2024).mkv` or `Example.Movie.2024.1080p.mp4`.
- **TV Shows** — Show titles and season/episode numbers are derived from filenames and folders, for example `Example.Show.S01E02.mkv`, `Example Show 1x02.mp4` or `Example Show/Season 1/S01E02.mp4`. Files without recognized episode numbering are skipped.
- **Recently Added** — Ordering is based on filesystem modification time (`mtime`), not the time a file was copied into the library.

Symbolic links are skipped. Media files are opened with the operating system's default player.

## Metadata & Posters

To enable metadata retrieval, enter your TMDB **API Read Access Token** (the Bearer token, not the short v3 API key) in Settings. A token is not required to browse or play local media.

Metadata matching uses titles and release or premiere years where available. Including the year in a filename helps distinguish remakes and similarly named titles. Ambiguous filenames can still result in incorrect matches.

Metadata and posters are cached locally for offline browsing. You can fetch missing metadata or refresh all metadata from Settings. Existing posters are reused when their URLs have not changed; missing downloads are retried on subsequent scans. Cached posters are retained until manually cleared.

The metadata provider is replaceable through the `MetadataProvider` interface in `src/main/services/metadata`. Provider selection is configured in `src/main/index.ts`.

This product uses the TMDB API but is not endorsed or certified by TMDB.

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

On Windows, application data is stored in:

- Development: `%APPDATA%\media-library-dev`
- Installed application: `%APPDATA%\Media Library`

| File or directory        | Contents                                    |
| ------------------------ | ------------------------------------------- |
| `settings.json`          | Media directories and preferences           |
| `window-state.json`      | Window position, size and maximized state   |
| `media-credentials.json` | Provider credentials encrypted by the OS    |
| `metadata/tmdb.json`     | Cached TMDB metadata                        |
| `posters/tmdb/`          | Downloaded poster images                    |
| `logs/main.log`          | Application, scanning and metadata activity |

Logs rotate at approximately 5 MB, retaining one previous file (`main.old.log`). Logs may contain media titles and poster filenames, but not provider credentials. Review them before sharing.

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

The release workflow runs automatically when a version tag is pushed. It builds Windows x64 and ARM64 installers and publishes them to GitHub Releases with the electron-updater metadata.

```bash
git tag v1.0.0
git push origin v1.0.0
```

Use a new version tag for each release. No additional repository secrets are required for unsigned releases. To sign Windows installers, configure the optional `CSC_LINK` and `CSC_KEY_PASSWORD` secrets.

Automatic updates require the installed application to be able to access the release feed. Private repositories require an authorized update distribution strategy; do not embed a GitHub access token in the application. Development builds do not check for updates.

## License

MIT. See [LICENSE](LICENSE).
