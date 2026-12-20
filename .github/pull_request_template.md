## What does this change?
<!-- Short description of the change and why it is needed. Link the issue if there is one, e.g. "Fixes #12". -->

## How was it tested?
<!-- Operating system, browser, Node.js version. Tested with a real Maschine+ (firmware version) or only without one? -->

## Checklist
- [ ] Read-only: no new MCP calls that change anything on the Maschine (new calls are added to `READ_ONLY_TOOLS` in `src/mcp.mjs`)
- [ ] Limits kept: at most 3 parallel requests, intervals of at least 200 ms
- [ ] Interface still only on `127.0.0.1`, no weakened Host/Origin/header checks
- [ ] No new dependencies, no build step, no internet connections besides the existing update check
- [ ] New interface texts added to every file in `public/i18n/`
- [ ] `README.md` and `CHANGELOG.md` updated if users notice the change
- [ ] I have read [CONTRIBUTING.md](../blob/main/CONTRIBUTING.md) and agree that my contribution is published under the MIT License
