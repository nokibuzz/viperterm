<p align="center"><img src="build/icon.png" width="128" alt="ViperTerm icon"></p>

# ViperTerm

A terminal for your own zsh or bash. It also gives you your inbox, your coding agents, a browser and your
environments, each one key away.

- **A normal terminal first.** It runs your login shell with your dotfiles. Plugins such as
  zsh-autosuggestions, fzf, oh-my-zsh or powerlevel10k keep working, because ViperTerm loads your rc files
  and never edits them. It has tabs, splits, WebGL rendering and session restore.
- **It knows what needs you.** Each tab shows a status scale:
  - Claude Code, Codex and other agents show as *working* or *your turn*.
  - A finished command in a background tab shows ✓ or ✗.
  - A bell or a program notification raises a red badge and a desktop notification.
- **Inbox (⌘I).** [Dev Inbox](https://github.com/nokibuzz/dev-inbox) cards: merge requests waiting for you,
  failed pipelines, Jira issues, agent sessions.
- **Browser (⌘B).** A real Chromium view next to your shell. ⌘+click a link to open it there. After a
  sign-in, it comes back to the page you asked for.
- **Environments (⌘E).** Open Argo CD, logs or the app itself for `staging · payments-api` with one click,
  or with `vt env staging payments-api`. You need no API token, only the URL pattern.
- **Activity (⇧⌘A).** Every command from every tab, with its exit code and duration. Click one to jump to it.
- **The viper theme.** Green and red, faint scales, and the viper in the background. The tab bar is the
  snake's body. *daylight* and *matrix* themes are included.

> **Status: early (v0.2).** macOS only, as one universal app (Apple Silicon and Intel). The app is
> ad-hoc signed and **not notarized**. See [First start](#first-start). What was tested is listed under
> [Tests](#tests).

## Install

**One command.** It downloads the latest release, copies it to Applications and opens it:

```bash
curl -fsSL https://raw.githubusercontent.com/nokibuzz/viperterm/main/install.sh | bash
```

Run the same command again to update. You can read [`install.sh`](install.sh) first; it is short.

**Or by hand:** download `ViperTerm-<version>-universal.dmg` from
[Releases](https://github.com/nokibuzz/viperterm/releases) and drag ViperTerm to Applications. The same app
runs natively on Apple Silicon and on Intel. *About ViperTerm* in the palette (⇧⌘P) shows which one you are on.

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
| ⇧⌘P | Command palette (also: themes, fun, recent folders, environment links, About) |
| ⌘R | Search shell history. Enter types the command; you press Enter to run it. |
| ⌘F | Find in the terminal |
| ⌘K | Clear |
| ⌘↑ / ⌘↓ | Jump to the previous / next command |
| ⌘I / ⌘B / ⌘E / ⇧⌘A | Inbox / browser / environments / activity |
| ⌘= ⌘- ⌘0 | Text size |
| ⌘← ⌘→ ⌘⌫ | Start of line, end of line, delete line (like Terminal.app) |
| ⌥← ⌥→ | Word left, word right |

Option still types characters such as `@`, `š` or `[` on European keyboards. To use Option as Meta (Alt)
instead, run *Option as Meta* in the palette.

### The `vt` command

Inside ViperTerm, your shell has a `viperterm` command, with `vt` as its short name. `vt` is not defined if
you already have a `vt` command.

```bash
vt open gitlab.example.com/group/project/-/merge_requests   # page in the browser panel
vt env staging payments-api            # first environment link for staging · payments-api
vt env prod payments-api logs          # a named link
vt notify "migration done"             # desktop notification
vt snow | vt matrix | vt quiz | vt snake
```

It works by sending an escape sequence with a secret that only this shell knows. If a file you `cat`
contains the same sequence, ViperTerm ignores it.

### Environment links

Many tools have predictable URLs. Only the component and the environment change, for example
`https://argocd.example.com/applications/payments-api-staging`. Describe the pattern once in settings
(⌘,), under `environments`:

```json
"environments": {
  "list": ["dev", "staging", { "name": "prod", "vars": { "domain": "example.com" } }],
  "components": ["payments-api", "web-app"],
  "links": [
    { "name": "Argo CD", "url": "https://argocd.example.com/applications/{component}-{env}" },
    { "name": "Logs", "url": "https://grafana.example.com/explore?var-app={component}&var-env={env}" },
    { "name": "App", "url": "https://{component}.{env}.example.com/health" },
    { "name": "Status", "url": "https://status.{domain}/{component}", "envs": ["prod"] }
  ],
  "deployCommands": ["argocd app sync", "helm upgrade", "kubectl apply", "./deploy"],
  "afterDeploy": "ask"
}
```

- **Placeholders.** `{env}` and `{component}` are filled in for you. You can add your own values with
  `vars`, for an environment or a component. A link with a value missing is skipped.
- **Which component.** The Envs panel picks the component from the tab's repo or folder name.
- **After a deploy.** When a command from `deployCommands` succeeds, ViperTerm offers the links for the
  environment and component named in it. `helm upgrade payments-api -n prod` and
  `argocd app sync payments-api-prod` both work. Set `"afterDeploy": "open"` to open the first link right
  away, or `"off"` to turn the offer off.
- **Sign-in.** If the page asks you to sign in, sign in once in the browser panel. Many sign-in flows end on
  a dashboard, not on the page you asked for. ViperTerm notices this and opens your page once more. Cookies
  stay until you clear them.

### Shell integration

ViperTerm sees where a command starts and ends, its exit code, its duration and the current folder. It uses
standard escape sequences: OSC 133 for prompt and command marks, and OSC 7 for the folder. With this it:

- puts a green or red mark next to each command (hover for exit code and duration);
- shows the last command, the git branch and the number of changed files in the pane footer;
- jumps between commands with ⌘↑ and ⌘↓;
- opens new tabs and splits in the same folder;
- notifies you when a long command (15 s or more) finishes in a tab you are not looking at.

How it loads, without touching your files:

- **zsh:** ViperTerm starts zsh with `ZDOTDIR` pointing at its own folder. Each file there first loads
  *your* `.zshenv`, `.zprofile` and `.zshrc`. Then it adds two hooks and gives `ZDOTDIR` back.
- **bash:** `--rcfile` loads your profile like a login shell, then adds the hooks. This works with the
  bash 3.2 that macOS ships.
- **Other shells** (fish, nu) start as login shells, without integration.

To turn it off, set `"shellIntegration": false` in settings.

### Agents on tabs

ViperTerm reads the foreground process of each tab. When it is Claude Code, Codex, Gemini CLI, Aider,
opencode or Cursor Agent, the tab shows one of these:

- **working:** output in the last 3 seconds;
- **your turn:** the agent is quiet;
- **needs you:** red; the agent rang the bell or sent a notification.

To get *needs you* for permission prompts, let the agent notify the terminal:

- **Claude Code:** `/config` → Notifications → *terminal bell*.
- **Codex:** turn on `tui.notifications` in `~/.codex/config.toml`. Whether Codex then reaches ViperTerm
  (OSC 9 or the bell) is not verified yet. The Dev Inbox Codex hooks work either way.

### Dev Inbox

The inbox panel runs `dev-inbox events --initial` and only reads its output. It never changes Dev Inbox
state.

1. Install Dev Inbox once:
   `git clone https://github.com/nokibuzz/dev-inbox.git && cd dev-inbox && npm ci && npm run build && npm link`
2. Open the panel (⌘I) and click **Setup**. The wizard opens in a new tab. Connect the sources you can access,
   for example GitLab and Jira. Turn off the ones you cannot get a token for: `dev-inbox source argocd off`.
3. **Doctor** shows what works.

If `dev-inbox` is not on your PATH, the panel asks how to run it, for example
`node ~/dev-inbox/dist/cli.js`. Until real sources are connected, the panel says **SYNTHETIC DATA**.

### For fun

These are in the palette, or available as `vt` commands:

- `/snow`: snow falls over the window. The terminal keeps working underneath.
- `/matrix`: green rain. Pair it with the *matrix* theme.
- `/quiz`: five developer questions (git, shell, HTTP, Kubernetes, SQL, Spring, TypeScript), keys 1–4.
- `/snake`: the viper mini game. Arrows or WASD; your best score is kept.
- `/sprint`: type a real-world command as fast as you can and see your words per minute.

## Settings

Press ⌘, or run *Open settings file*. Settings are one JSON file at
`~/Library/Application Support/ViperTerm/settings.json`:

```json
{
  "fontFamily": "\"JetBrains Mono\", \"MesloLGS NF\", Menlo, monospace",
  "fontSize": 13,
  "theme": "viper",
  "backgroundArt": true,
  "shell": "/bin/zsh",
  "shellIntegration": true,
  "links": "browser",
  "notifyAfterSeconds": 15,
  "macOptionIsMeta": false,
  "restoreSession": true,
  "devInbox": { "enabled": true, "command": "dev-inbox" },
  "environments": { "list": [], "components": [], "links": [] }
}
```

- `theme`: `viper`, `daylight` or `matrix`.
- `backgroundArt`: shows or hides the scales and the viper behind the terminal.
- `links`: where ⌘+click opens a link, `browser` (the panel) or `external` (your default browser).
  ⇧⌘+click opens the other one.

## Privacy and safety

- **No telemetry, no accounts, no network calls of its own.** The browser panel loads only the pages you
  open. A search in its URL bar goes to DuckDuckGo.
- **The browser panel is sandboxed.** It has no access to ViperTerm or your files, and loads only `http` and
  `https`. Its cookies are kept apart from the app.
- **`vt` actions need this shell's secret.** No action can run a command. They open a page, a notification
  or a fun mode.
- **Session restore keeps tab layout and folders.** It does not keep terminal output.
- **Command history.** ViperTerm keeps the commands you run in ViperTerm in its data folder, so ⌘R can find
  them. It only reads your shell history files.

## Tests

- `npm test`: 27 unit tests. They cover the split layout, escape sequences, history parsing, environment
  templates, deploy detection, sign-in return, `vt` decoding, the quiz bank, the snake game, settings and
  the Dev Inbox stream.
- `VIPERTERM_SMOKE=<dir>`: a scripted run through the real app, 30 checks. It writes `result.json` and
  screenshots to `<dir>`. Last run (packaged universal app, Intel Mac): **30/30 with zsh, 29/29 with bash
  3.2** (without the Dev Inbox check). The checks:
  - standard commands: echo, `false` (exit 1), `cd`, `ls | head`, unicode and emoji, 30,000 lines of output
    (129 ms), `sleep 2` duration, git;
  - the git footer;
  - a fake agent detected as *working* and stopped with Ctrl+C (exit 130);
  - splits, and a bell badge in a background pane;
  - `vt open` with a same-origin sign-in and with a cross-origin SSO, both returning to the requested page;
  - `vt env`, the deploy offer, and a `vt` sequence without the key being ignored;
  - activity, Dev Inbox cards, the three themes and every fun mode.
- **Not yet tested:** a real Apple Silicon Mac, a real company SSO, and real Codex or Claude Code
  notifications.

## Roadmap

- Map Dev Inbox agent sessions to tabs by tty, so *waiting for permission* shows on the tab itself.
- Smarter environment links: learn components from Argo CD or GitLab, and keep one environment per tab.
- App-level suggestions from history and the current folder, next to zsh-autosuggestions.
- A settings screen, theme editor and font picker; personal profiles for work and home projects.
- Signed and notarized builds, auto-update.
- Confluence and Microsoft Teams (calendar) cards through Dev Inbox.
- More mini tasks; Linux build.

## Development

```bash
npm ci
npm run dev        # build and start
npm test           # unit tests
npm run typecheck
npm run dist       # universal DMG and zip in release/
VIPERTERM_SMOKE=/tmp/vt npx electron .   # scripted check of the real app
```

Stack: Electron 45, xterm.js 6 (WebGL), node-pty 1.1, React 19, Vite 8.

- The main process (`src/main`) owns the shells, the Dev Inbox process and the browser view.
- The page (`src/renderer`) talks to the main process only through the bridge in `src/preload`.
- Pure logic is in `src/shared`, with tests in `test/`. It covers the layout tree, escape sequences,
  environments, sign-in return, the quiz and the game.

The viper artwork is shared with [ViperCue](https://github.com/nokibuzz/vipercue).

## License

Apache-2.0
