# Contributing to M+ Mirror

Thanks for helping! M+ Mirror is a small, free hobby project, so please be patient with answers. By taking part you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Reporting a bug
The easiest way: in M+ Mirror open **Settings → Problems?**, click **Copy report**, then **Report a problem on GitHub** and paste the report into the form. The report contains the versions, your settings and the last lines of `mplus-mirror.log`, without IP addresses.

Without M+ Mirror at hand, open a [bug report](https://github.com/DeLo1585/maschine-plus-mirror/issues/new?template=bug_report.yml) and describe what you did, what you expected and what happened. Please check logs for private information before you post them. Security problems don't belong in public issues, see [SECURITY.md](SECURITY.md).

## Suggesting a feature
Open an issue and describe what you want to see or do and why. Keep in mind that M+ Mirror can only show what the Maschine+ MCP server provides. Buttons, knobs and pressed pads without a state in the MCP server can't be shown.

## Working on the code
1. Fork the repository and create a branch for your change.
2. Install Node.js 18.17 or newer. There is nothing else to install.
3. Start with `npm start` (or `node server.mjs --no-open` and open `http://localhost:8765` yourself).
4. Test against a real Maschine+ if you can, and say in the pull request whether you did.

### Ground rules
These rules keep the tool safe and easy to use. Pull requests that break them can't be merged.
- **Read-only.** M+ Mirror never changes anything on the Maschine. New MCP calls must be read-only and added to `READ_ONLY_TOOLS` in `src/mcp.mjs`. `get_hardware_screenshot` is always called without arguments.
- **Gentle on the hardware.** Keep the limits: at most 3 parallel requests, intervals of at least 200 ms. The Maschine+ must keep making music while it is mirrored.
- **Local only.** The interface listens on `127.0.0.1` only. Don't weaken the Host, Origin and header checks in `server.mjs`.
- **No dependencies.** Only Node.js built-ins and plain HTML, CSS and JavaScript, no build step.
- **No other connections to the internet** than the optional update check in `src/update.mjs`, and no telemetry.
- **English** for code, comments, commit messages and documentation.
- **All languages.** New interface texts go into every file in `public/i18n/`. If you can't translate one, use the English text and mention it in the pull request.

### Adding a language
Copy `public/i18n/en.json` to `public/i18n/<code>.json` (two-letter code, for example `it.json`), translate the texts and set `_name` to the language name in English. It appears in the language list automatically.

## Pull requests
- One topic per pull request, with a short description of what and why.
- Update `README.md` and `CHANGELOG.md` (section "Unreleased") if users notice the change.

## Releases (maintainer)
1. Raise `version` in `package.json` and add a section `## [x.y.z] – date` to `CHANGELOG.md`.
2. Push to `main`.
3. Actions → **Release** → **Run workflow** → **Run workflow**. GitHub builds the packages and checksums, creates the tag and publishes the release with the notes from the changelog.
- Fill in the checklist of the pull request template.

## Using AI tools
This project is built with the help of Claude (see the README), and AI-assisted contributions are welcome too. You are responsible for what you submit: read it, understand it and test it before you open a pull request.

## License
By contributing you agree that your contribution is published under the [MIT License](LICENSE) of this project.
