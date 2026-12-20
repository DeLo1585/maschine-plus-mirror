# Changelog

All notable changes to M+ Mirror are listed here. Versions follow [Semantic Versioning](https://semver.org/).

## [0.9.6] – 2026-12-20

### Added
- Log file `mplus-mirror.log` in the program folder: everything the console shows, plus connection details such as repeated requests and new sessions. Above 1 MB it is renamed to `mplus-mirror.old.log`.
- Settings → **Problems?**: shows where the log file is, **Copy report** copies versions, settings and the last log lines without IP addresses, and **Report a problem on GitHub** opens a prefilled bug report.
- Issue forms for bug reports and feature requests.

## [0.9.5] – 2026-12-20

### Fixed
- Unstable connections (for example over Wi-Fi) no longer start a new session on the Maschine after every dropped request. Previously a single failed request, even an unimportant one, made M+ Mirror reconnect, which filled the console with "Connected to …" and put extra load on the Maschine.
- A request that fails because the connection was dropped is now sent once more right away. All requests only read, so this is safe.
- A new session is only started when the Maschine reports that the session has expired (for example after a restart) or after three failed requests in a row. Parallel requests share one connection attempt instead of each opening its own session.

## [0.9.4] – 2026-12-20

### Added
- Update check: M+ Mirror asks GitHub at start and once a day whether a newer release exists. If so, a green **Update** button appears next to the name at the top left and opens the download page. Nothing is downloaded automatically. Can be switched off under Settings → Program → "Check for updates".

### Changed
- The about text, README, CONTRIBUTING and SECURITY describe the update check as the only connection outside the local network.
- Releases are now built by a GitHub Actions workflow (Actions → Release → Run workflow) that reads the version from `package.json` and the notes from this changelog.

## [0.9.3] – 2026-12-20

### Changed
- M+ Mirror now opens as a tab in your default browser by default, so it works out of the box with any browser. The own window (Edge/Chrome in app mode) is still available under Settings → Program → "Open on start". Existing installations keep the setting stored in their `settings.json`.
- The closing message now mentions that a browser tab has to be closed by hand.
- README: new sections "How it works", "Tested on", "Made with Claude" and "Contributing".

### Added
- `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, this changelog and a pull request template.

## [0.9.2] – 2026-12-20

First public release.

### Added
- Mirrors both displays of a Maschine+ (firmware 2.4) via its built-in MCP server, with crossfade and fit-to-window scaling.
- Pads 1–16, groups A–H, PLAY, REC, RESTART (loop), PAD MODE, KEYBOARD, CHORDS, STEP and LOCK, drawn in hardware style from the state the Maschine+ reports.
- Header with project, BPM, CPU, scale, Link and Ideas/Song.
- "Displays only" view (key V), display screenshot (key S), pause (space bar).
- Settings dialog with connection test; languages English, German, French and Spanish.
- Frame rate test (`bench.cmd`, `npm run bench`).
- Download packages for Windows, macOS and Linux with SHA-256 checksums.

### Security
- Read-only allowlist of MCP tools; every other tool is refused before a request leaves the computer.
- Interface only on `127.0.0.1`, Host and Origin checks, custom header for changes.
- At most 3 parallel requests to the Maschine, 10 s timeout, 5 MB response limit, polling intervals of at least 200 ms.
- `settings.json` is validated at every start.

[0.9.6]: https://github.com/DeLo1585/maschine-plus-mirror/releases/tag/v0.9.6
[0.9.5]: https://github.com/DeLo1585/maschine-plus-mirror/releases/tag/v0.9.5
[0.9.4]: https://github.com/DeLo1585/maschine-plus-mirror/releases/tag/v0.9.4
[0.9.3]: https://github.com/DeLo1585/maschine-plus-mirror/releases/tag/v0.9.3
[0.9.2]: https://github.com/DeLo1585/maschine-plus-mirror/releases/tag/v0.9.2
