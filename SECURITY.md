# Security Policy

## Supported versions
Only the [latest release](https://github.com/DeLo1585/maschine-plus-mirror/releases/latest) gets fixes. Please update before you report a problem.

## Reporting a vulnerability
Please **don't** open a public issue for security problems. Report them privately instead:

1. Go to the [Security tab](https://github.com/DeLo1585/maschine-plus-mirror/security) of this repository.
2. Click **Report a vulnerability** and describe the problem, how to reproduce it and what an attacker could do with it.

You'll get an answer as soon as possible, usually within a week. This is a free hobby project, so there is no bug bounty. Once the problem is fixed, it is mentioned in the [changelog](CHANGELOG.md), and you are credited if you want.

## What counts
Examples of problems worth reporting:
- M+ Mirror sends anything other than read-only requests to the Maschine+, or writes files on it
- the interface can be reached from other devices, or another website in your browser can control it
- files outside the program folder can be read through the interface
- the update check contacts anything other than `api.github.com` and `github.com`, sends data about you or your Maschine, or downloads or runs anything
- `settings.json` or responses from the Maschine can make the program run commands or crash in a way that affects the computer

## What is out of scope
- **The Maschine+ MCP server itself.** It is part of the Native Instruments firmware and has no password: every device in your network can reach it while it is switched on. That isn't a problem of M+ Mirror. Switch the server on only while you need it and only on networks you trust.
- Problems that need someone who already controls your computer or your user account.
- Problems in Node.js, your browser or your operating system. Please report them to their makers.
