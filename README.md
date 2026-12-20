# M+ Mirror (v0.9.6)

Mirrors a Maschine+ (firmware 2.4) on your computer: both displays as images, plus the pads, groups and the buttons whose state the Maschine+ MCP server provides. The view scales to the window size. The program only reads and never changes anything on the Maschine.

![M+ Mirror showing both displays, the pads and the buttons of a Maschine+](docs/images/main.webp)

**Purpose:** a local helper while you set up your Maschine+ – checking sounds, pads, scripts and skins, or taking screenshots of the displays on your computer. It is not meant for live performance.

**Unofficial, free and non-commercial.** Not affiliated with Native Instruments – see [Disclaimer](#disclaimer).

## Screenshots
| Displays only (key V) | Settings |
|---|---|
| ![Displays-only view, the two displays fill the window](docs/images/displays-only.webp) | ![Settings dialog with connection, display, program and about sections](docs/images/settings.webp) |

The displays are real screenshots taken from a Maschine+ through its MCP server. The pads and buttons are drawn by M+ Mirror from the state the Maschine+ reports.

## How it works
M+ Mirror is a small local web app. A Node.js program on your computer asks the MCP server of the Maschine+ for its state over your network and shows the result as a web page at `http://localhost:8765`. Only your own computer can open this page.

By default the page opens as a tab in your default browser, whichever you use (Edge, Chrome, Firefox, Safari and others). If you prefer a separate window without address bar and tabs, choose Settings → Program → "Open on start" → "own window (Edge/Chrome)". M+ Mirror then opens Edge or Chrome in app mode, or your default browser if neither is installed.

## Download
Get the package for your system from the [latest release](https://github.com/DeLo1585/maschine-plus-mirror/releases/latest):

| System | File | Start with |
|---|---|---|
| Windows 10/11 | `mplus-mirror-<version>-windows.zip` | double-click `start.cmd` |
| macOS | `mplus-mirror-<version>-macos.zip` | double-click `start.command` |
| Linux | `mplus-mirror-<version>-linux.tar.gz` | `./start.sh` |

Unpack it anywhere, for example in your Documents folder. All packages need Node.js (see below). `SHA256SUMS.txt` in the release lists the checksums of the files.

## Requirements
- Node.js 18.17 or newer (Windows, macOS or Linux), no other packages
- On the Maschine+: Settings → SYSTEM → ADVANCED → MCP Server on
- Computer and Maschine on the same network

## Tested on
| | |
|---|---|
| Maschine+ | firmware 2.4.0 |
| Computer | Windows 11 (x64), Node.js 26 |
| Browser | Microsoft Edge |

Last full test on a real Maschine+: version 0.9.2. The macOS and Linux packages are built from the same code but haven't been tested on real machines yet. If you use them, please let me know in an [issue](https://github.com/DeLo1585/maschine-plus-mirror/issues) whether they work.

## Start and quit
- Windows: double-click `start.cmd`
- macOS: double-click `start.command`. The first time, macOS may refuse to open a file downloaded from the internet: right-click it, choose **Open** and confirm.
- Linux: `./start.sh`
- or anywhere: `npm start`

The program opens as a tab in your default browser. You can switch to its own window or to opening nothing under Settings → "Open on start" (see [How it works](#how-it-works)), and you can always open `http://localhost:8765` yourself in any browser.

**Quit** (top right) stops the program and closes the console window. The console only stays open after an error, so you can read the message. Browsers don't let a page close its own tab, so close the tab yourself afterwards (the own window closes automatically).

`settings.json` is created on first start. Don't overwrite it when updating, so your settings are kept.

## Usage
- **Settings:** address (name or IP), port, view, intervals, crossfade, language, window, interface port. "Test connection" checks without saving. The path `/mcp` is fixed (can be changed in `settings.json` under `"path"` if ever needed).
- **Displays only** / key **V:** hides pads and buttons, the displays get bigger. Saved as a setting.
- **Screenshot** / key **S:** saves both displays as a PNG to your downloads folder.
- **Pause** / **space bar:** pauses polling.
- Hovering over a button shows where its state comes from.
- The text of the status line at the bottom can be selected and copied.
- **Update** button (top left, next to the name): appears when a newer version is available on GitHub and opens its download page.

## Problems and log file
M+ Mirror writes everything the console shows into `mplus-mirror.log` in its program folder, plus a few connection details (repeated requests, new sessions) that would only clutter the console. Above 1 MB the file is renamed to `mplus-mirror.old.log` and a new one is started.

If something doesn't work, open **Settings → Problems?**:
- **Copy report** copies the versions, your settings and the last log lines to the clipboard. IP addresses, a custom Maschine address and your home folder are removed.
- **Report a problem on GitHub** opens a [bug report](https://github.com/DeLo1585/maschine-plus-mirror/issues/new?template=bug_report.yml) with version, system and browser already filled in. Paste the report into the last field.

## Update check
M+ Mirror asks GitHub at start and then once a day whether a newer release exists (`https://api.github.com/repos/DeLo1585/maschine-plus-mirror/releases/latest`, or the release page on `github.com` if the API refuses, for example because its hourly limit is used up on a shared network). If there is one, a green **Update** button appears next to the name and the console shows the link. Nothing is downloaded or installed automatically: you download the new package yourself, unpack it and copy your `settings.json` over.

The request contains no data about you or your Maschine. Like every website, GitHub sees your IP address. Without internet, or if GitHub doesn't answer, the check stays silent and tries again a day later. Switch it off under Settings → Program → "Check for updates" → "off" (`"updateCheck": false` in `settings.json`).

## What is shown
| Element | State | Source |
|---|---|---|
| Displays | real, with crossfade | `get_hardware_screenshot` (only changed images are sent) |
| Pads 1–16 | color, name, muted, selected, empty | `list_sounds` |
| Groups A–H | color, name, muted, selected, bank | `list_groups` |
| PLAY, REC | real | `get_transport` |
| RESTART (Loop) | yellow when loop is on | `get_transport.loop_active` |
| PAD MODE | derived (on when Keyboard, Chords and Step are off) | – |
| KEYBOARD | keyboard mode without chords | `get_note_settings.keyboard_mode`, `get_scale_engine.chord_mode` = Off |
| CHORDS | keyboard mode with chords | `keyboard_mode` and `chord_mode` ≠ Off |
| STEP | detected on the display | "STEP MODE" label top left of the left display, compared with a stored mask |
| LOCK | on with snapshot lock (derived) | `get_perform_settings` |
| Header | project, BPM, CPU, scale, Link, Ideas/Song | `get_project`, `get_performance`, `get_scale_engine`, `get_system_settings`, `get_arranger` |

Hidden because the MCP server doesn't provide their state: CHANNEL, PLUG-IN, ARRANGER, MIXER, BROWSER, SAMPLING, PAGE, FILE, SETTINGS, AUTO, MACRO, the 8 display buttons, knobs, encoder, VOLUME, SWING, TEMPO, NOTE REPEAT, touch strip with PITCH/MOD/PERFORM/NOTES, ERASE, TAP, FOLLOW, STOP, SHIFT, FIXED VEL, SCENE, PATTERN, EVENTS, VARIATION, DUPLICATE, SELECT, SOLO, MUTE and pressed pads.

## Polling
Three separate loops run at the same time so they don't slow each other down:
- **Displays** (`screenshotIntervalMs`, default 1000, from 200 ms)
- **Pads/buttons** (`padsIntervalMs`, default 250, from 200 ms): `get_transport`, `list_groups`, `list_sounds`, `get_note_settings`, in parallel
- **Info** (`infoIntervalMs`, default 2000): `get_project`, `get_performance`, `get_scale_engine`, `get_perform_settings`, `get_arranger`, plus `get_system_settings` every 10 s, in parallel

The interface receives changes immediately (long polling). At most 3 requests run against the Maschine at the same time, across all loops.

## Languages
English (default), German, French, Spanish. Switch under Settings → Program → Language. The language applies to the interface, error messages, the console and the frame rate test. Language files are in `public/i18n/<code>.json`. To add a language, copy `en.json`, translate the texts, and it appears in the list automatically.

## Look
Pads and buttons are drawn like backlit rubber pads: brighter in the middle, darker at the edges, colors slightly muted. The selected sound and group are fully lit, the others dimmed, muted ones much darker.

## Crossfade
Setting "Crossfade (ms)", default 150, 0 = off. It is automatically limited to 80 % of the display interval so consecutive images don't blur into each other.

## Colors
Maschine color numbers → RGB in `public/app.js` (`PALETTE`). Measured: 0, 1, 3, 6, 8, 10. The others are estimated.

## Safety
- **Read-only by design.** `src/mcp.mjs` contains a fixed list of the read-only MCP tools M+ Mirror may call (`READ_ONLY_TOOLS`). Every other tool is refused before a request leaves your computer. The display screenshot is always requested without arguments, so it never writes a file on the Maschine.
- **Update check** is the only connection outside your local network. It only reads the latest release number from GitHub's public API, builds the download link itself and can be switched off (see [Update check](#update-check)).
- **Local only.** The interface listens on `127.0.0.1` and is not reachable from other devices. It only answers requests addressed to `localhost`/`127.0.0.1`, and changes need a JSON request with its own header, so other websites in your browser can't control it.
- **`settings.json`** is checked at every start. Invalid values fall back to the default and are reported in the console.
- **The Maschine+ MCP server itself has no password** and can be reached by every device on your network, by M+ Mirror and by any other MCP client. Switch it on only while you need it and only on networks you trust, as Native Instruments also recommends.

## Measuring the frame rate
`bench.cmd` (or `npm run bench`) measures at 1, 2, 4 and 5 images per second (down to the 200 ms minimum) and stops at the first audio overload. Pause M+ Mirror first and let a project play on the Maschine.

## Made with Claude
I make no secret of it: M+ Mirror was built together with [Claude](https://claude.ai), the AI assistant by Anthropic. It's my way of creating the tools I need. I describe what the tool should do, test every version on my own Maschine+ and decide what goes in, and Claude writes most of the code and documentation. That's why Claude also shows up as a contributor in this repository.

## Contributing
Bug reports, ideas and pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first and follow the [Code of Conduct](CODE_OF_CONDUCT.md). Security problems please report privately as described in [SECURITY.md](SECURITY.md). What changed in each version is listed in [CHANGELOG.md](CHANGELOG.md).

## Files
- `server.mjs` – program: MCP polling, local web server (127.0.0.1 only), opens the browser tab or window
- `src/mcp.mjs` – small MCP client (Streamable HTTP)
- `src/update.mjs` – optional update check against GitHub
- `src/log.mjs` – log file `mplus-mirror.log`
- `src/i18n.mjs`, `public/i18n/` – translations
- `public/` – interface
- `docs/images/` – screenshots for this README
- `bench.mjs`, `bench.cmd` – frame rate test
- `start.cmd`, `start.command`, `start.sh` – launchers for Windows, macOS, Linux
- `scripts/package.sh` – builds the download packages (`npm run package`, for maintainers)
- `package.json`, `LICENSE` (MIT)
- `CHANGELOG.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `.github/` – project information and templates

## Disclaimer
**Unofficial project.** M+ Mirror is a free, non-commercial hobby project. It is not affiliated with, endorsed, sponsored or supported by Native Instruments or any of its affiliates. Native Instruments, Maschine and Maschine+ are trademarks of their respective owners. They are used here only to describe which device this tool works with.

**No connection to Native Instruments.** The program only talks to the Maschine+ in your own local network, through the MCP server built into its firmware. It makes no connections to any Native Instruments service, collects no data and sends no telemetry. Its only connection to the internet is the optional update check, which asks GitHub for the number of the latest release and can be switched off.

**No support from Native Instruments.** Please don't contact Native Instruments support about this tool. Questions and bug reports belong in this project's issue tracker.

**No warranty, use at your own risk.** The software is provided "as is", without warranty of any kind, as set out in the license (`LICENSE`). To the extent permitted by applicable law, the authors are not liable for any damage, including loss of data, projects or settings, or malfunctions of your device or computer. M+ Mirror only uses read-only functions, but using the MCP server and third-party tools is at your own risk.
