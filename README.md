<p align="center"><img src="build/icon.png" width="128" alt="ViperTerm icon"></p>

# ViperTerm

A terminal for your own zsh or bash, with three things one key away: your inbox, your coding agents and a
browser.

- **A normal terminal first.** It runs your login shell with your dotfiles. Plugins such as
  zsh-autosuggestions, fzf, oh-my-zsh or powerlevel10k keep working, because ViperTerm loads your rc files
  and never edits them. It has tabs, splits, WebGL rendering and session restore.
- **It knows what needs you.** Each tab shows a status dot. Claude Code, Codex and other agents show as
  *working* or *your turn*. A finished command in a background tab shows ✓ or ✗. A bell or a program
  notification raises a badge and a desktop notification.
- **Inbox panel (⌘I).** Shows [Dev Inbox](https://github.com/nokibuzz/dev-inbox): merge requests waiting for
  you, failed pipelines, Jira issues, and agent sessions. A card opens in the browser panel. An agent row
  focuses its tab.
- **Browser panel (⌘B).** A real Chromium view next to your shell, with its own cookie store. Iframes would
  not work here, because most sites (GitLab, Jira, Confluence) refuse to load in one. ⌘+click a link in the
  terminal to open it here.

> **Status: early (v0.1).** macOS only. Built and smoke-tested on an Intel Mac. The Apple Silicon build is
> signed and packaged but not yet run on real hardware. The app is ad-hoc signed and **not notarized**. See
> [First start](#first-start).

## Install

**One command** (downloads the latest release for your Mac, copies it to Applications, opens it):

```bash
curl -fsSL https://raw.githubusercontent.com/nokibuzz/viperterm/main/install.sh | bash
```

Run the same command again to update. Read [`install.sh`](install.sh) first if you like; it is 40 lines.

**Or by hand:** download `ViperTerm-<version>-arm64.dmg` (Apple Silicon) or `-x64.dmg` (Intel) from
[Releases](https://github.com/nokibuzz/viperterm/releases), then drag ViperTerm to Applications.

### First start

ViperTerm is not notarized by Apple yet. A DMG downloaded in a browser is therefore blocked the first time:

- macOS 15 and later: open the app once. Then go to **System Settings → Privacy & Security** and click
  **Open Anyway**.
- Or, in a terminal: `xattr -dr com.apple.quarantine /Applications/ViperTerm.app`

The install script does this step for you. On a managed (company) Mac, check your IT policy first: some
policies block apps that are not notarized.

## Use

| Keys | Action |
|---|---|
| ⌘T / ⌘W | New tab / close pane (asks first if something is running) |
| ⌘D / ⇧⌘D | Split right / split down |
| ⌥⌘ + arrows | Move between panes |
| ⌘1…⌘9, ⇧⌘[ ⇧⌘] | Go to a tab |
| ⇧⌘P | Command palette |
| ⌘R | Search shell history (zsh and bash history, plus commands run in ViperTerm). Enter types the command; you press Enter to run it. |
| ⌘F | Find in the terminal |
| ⌘K | Clear |
| ⌘↑ / ⌘↓ | Jump to the previous / next command |
| ⌘I / ⌘B | Inbox panel / browser panel |
| ⌘= ⌘- ⌘0 | Text size |
| ⌘← ⌘→ ⌘⌫ | Start of line, end of line, delete line (like Terminal.app) |
| ⌥← ⌥→ | Word left, word right |

Option still types characters such as `@`, `š` or `[` on European keyboards. To use Option as Meta (Alt)
instead, run *Option as Meta* in the palette.

### Shell integration

ViperTerm sees where a command starts and ends, its exit code, its duration and the current folder. It uses
standard escape sequences: OSC 133 for prompt and command marks, and OSC 7 for the folder. With this it:

- puts a green or red mark next to each command (hover for exit code and duration);
- shows the last command in the pane footer;
- jumps between commands with ⌘↑ and ⌘↓;
- opens new tabs and splits in the same folder;
- notifies you when a long command (15 s or more) finishes in a tab you are not looking at.

How it loads, without touching your files:

- **zsh:** ViperTerm starts zsh with `ZDOTDIR` pointing at its own folder. Each file there first loads
  *your* `.zshenv`, `.zprofile` and `.zshrc` from your real `ZDOTDIR`. Then it adds two hooks and gives
  `ZDOTDIR` back.
- **bash:** `--rcfile` loads your profile like a login shell, then adds the hooks.
- **Other shells** (fish, nu) start as login shells, without integration.

To turn it off, set `"shellIntegration": false` in settings.

### Agents on tabs

ViperTerm reads the foreground process of each tab. When it is Claude Code, Codex, Gemini CLI, Aider,
opencode or Cursor Agent, the tab shows that agent as one of these:

- **working:** output in the last 3 seconds;
- **your turn:** the agent is quiet;
- **needs you:** the agent rang the bell or sent a notification.

To get *needs you* for permission prompts, let the agent notify the terminal:

- **Claude Code:** `/config` → Notifications → *terminal bell*, or iTerm2-style notifications (OSC 9).
- **Codex:** turn on `tui.notifications` in `~/.codex/config.toml`. Whether Codex then reaches ViperTerm
  (OSC 9 or the bell) is not verified yet; the Dev Inbox Codex hooks work either way.

Dev Inbox hooks give a more exact status (for example *waiting for permission*). That status appears in the
inbox panel.

### Dev Inbox

The inbox panel runs `dev-inbox events --initial` and only reads its output. It never changes Dev Inbox
state. To set it up:

1. Install Dev Inbox once:
   `git clone https://github.com/nokibuzz/dev-inbox.git && cd dev-inbox && npm ci && npm run build && npm link`
2. Open the panel (⌘I) and click **Setup**. The Dev Inbox wizard opens in a new tab. Connect GitLab, Jira or
   the sources you can access. Sources you cannot get a token for can stay off:
   `dev-inbox source argocd off`.
3. **Doctor** shows what works.

If `dev-inbox` is not on your PATH, the panel asks how to run it, for example
`node ~/dev-inbox/dist/cli.js`. Until real sources are connected, the panel says **SYNTHETIC DATA**.

## Settings

Run ⌘, or *Open settings file* in the palette. Settings are one JSON file at
`~/Library/Application Support/ViperTerm/settings.json`:

```json
{
  "fontFamily": "\"JetBrains Mono\", \"MesloLGS NF\", Menlo, monospace",
  "fontSize": 13,
  "theme": "viper",
  "shell": "/bin/zsh",
  "shellIntegration": true,
  "links": "browser",
  "notifyAfterSeconds": 15,
  "macOptionIsMeta": false,
  "restoreSession": true,
  "devInbox": { "enabled": true, "command": "dev-inbox" }
}
```

Themes: `viper` (dark) and `daylight` (light). `links` sets where ⌘+click opens a link: `browser` (the panel)
or `external` (your default browser). ⇧⌘+click opens the other one.

## Privacy and safety

- No telemetry, no accounts, no network calls of its own. The browser panel loads only the pages you open,
  and a search in its URL bar goes to DuckDuckGo.
- The browser panel is sandboxed, has no access to ViperTerm or your files, and loads only `http` and
  `https`. Its cookies are kept apart from the app.
- Session restore keeps tab layout and folders, not terminal output.
- ViperTerm stores in-app command history in its data folder, so ⌘R can find it. Your shell history files
  are only read.

## Roadmap

Next:

- Map Dev Inbox agent sessions to tabs by tty, so *waiting for permission* shows on the tab itself.
- App-level suggestions from history and the current folder, next to zsh-autosuggestions.
- Settings screen, more themes, font picker, final icon.
- Signed and notarized builds, auto-update.
- Confluence and Microsoft Teams (calendar) cards through Dev Inbox.
- Linux build.

For fun, behind slash commands in the palette:

- `/snow`: snow mode, with flakes falling over the terminal.
- `/quiz`: quiz mode, short questions while a long build runs.
- Mini tasks: small timed challenges between commands.

## Development

```bash
npm ci
npm run dev        # build and start
npm test           # unit tests
npm run typecheck
npm run dist       # DMG and zip for arm64 and x64 in release/
```

Stack: Electron 45, xterm.js 6 (WebGL), node-pty 1.1, React 19, Vite 8.

- The main process (`src/main`) owns the shells, the Dev Inbox process and the browser view.
- The page (`src/renderer`) talks to the main process only through the bridge in `src/preload`.
- Pure logic (layout tree, escape sequences, history) is in `src/shared` and has tests in `test/`.

To smoke-test without touching your own session:

```bash
VIPERTERM_SMOKE=/tmp/vt npx electron .
```

The app starts a shell and runs a command. It checks the integration marks, then writes `/tmp/vt/result.json`
and a screenshot, and quits.

Electron is used because it is the fastest path to a solid xterm.js terminal with a real browser view in
the same window. The terminal view is kept behind one class (`TermPane`), so the renderer can change later.

## License

Apache-2.0
