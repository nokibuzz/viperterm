<p align="center"><img src="docs/icon.png" width="112" alt="ViperTerm icon"></p>

<h1 align="center">ViperTerm</h1>

<p align="center"><b>Your own zsh or bash, plus your coding agents, inbox, browser and environments in the same window.</b><br>
macOS · Apple Silicon and Intel · Linux x86_64 (new) · free and open source (Apache-2.0)</p>

<p align="center"><img src="docs/screenshot.png" alt="ViperTerm with Claude Code working in a split, an npm run dev tab and the inbox panel"></p>
<p align="center"><sub>Demo scene: the agent is a scripted stand-in, and the inbox shows Dev Inbox's synthetic data.</sub></p>

<p align="center"><img src="docs/demo.gif" width="860" alt="Animated demo: a gray suggestion from history accepted with the right arrow, gti corrected to git, the inbox panel, a coding agent in a split, and a focus timer"></p>
<p align="center"><sub>Shell assist (suggestion, typo fix), the inbox, an agent in a split and focus mode. Recorded with
<code>VIPERTERM_DEMO=gif</code> in a throwaway home folder; the agent is a stand-in script.</sub></p>

## Why

A normal day in the terminal also means a browser for merge requests, another for Argo CD or Grafana, and
a chat app. On top of that you keep checking whether Claude Code or Codex is waiting for you. ViperTerm
keeps all of that next to your shell:

| You want to… | In ViperTerm |
|---|---|
| know which agent needs you | Each tab says **Claude Code · Fix login redirect** and gets a yellow mark and *needs you* when the agent rings for you (a permission prompt, for example). |
| see what a tab is doing | Tabs show the agent and its topic, the running command (`npm run dev`), or the folder and git branch, with an icon for the agent, tool or project. Double-click a tab to rename it. |
| see many tabs at once | Tabs are a list on the left, with the name, topic and status of each. ⇧⌘B moves them to the top. |
| start an agent | **✦ agent** in the tab bar, ⇧⌘N or `vt agent codex` opens a new tab in the same folder. |
| open a link without leaving the terminal | ⌘+click, `vt open <url>`, or any tool that opens a browser (`gh`, `vite`, Python). It opens in your default browser; ⇧⌘+click and `vt open` use the built-in browser panel. |
| check a deploy | `vt env prod payments-api` opens Argo CD, logs or the app from your URL patterns. You need no API token. |
| see your merge requests and alerts | The inbox panel (⌘I) shows [Dev Inbox](https://github.com/nokibuzz/dev-inbox) cards. |
| know what to fix after an agent run | ⌘J jumps to the next tab that needs you, and ⌥⌘[ takes you back to where you were. ⌥⌘C copies what the last command printed, to paste into an agent or a ticket. |
| find a pane among many tabs | ⌘P (**Go to anything**) lists every pane, the ones that need you first, with your Inbox cards and recent folders. |
| close a pane by mistake | ⇧⌘T opens it again in the same folder and the same split, for five minutes. |
| keep docs and dashboards one key away | The **Links** panel (⇧⌘L): your quick links, plus AI docs and agentic-development learning material that you can hide. |
| set it up right | The **Guide** panel (⇧⌘G) checks shell integration, agents, Dev Inbox, skills and environment links, with a button for each missing step. |
| type less and fix typos | **Shell assist**: a gray suggestion from your history as you type (→ accepts), syntax colors, `correct gti to git?`, menu completion, and Up/Down that search for what you typed. |
| sign in to company tools in the panel | Microsoft Entra through this Mac's SSO plug-in (once IT allows it), Kerberos and certificates from your company's browser policy. |
| focus for 50 minutes | **◎ Focus** (top right): a timer, focus music, notifications held until the break, and a summary of what came in. |
| practise for an interview while CI runs | `/quiz java`: 123 interview-style questions across 8 topics. |

It is a normal terminal first. Your shell, your dotfiles, oh-my-zsh, powerlevel10k, zsh-autosuggestions and
fzf all keep working, because ViperTerm loads your rc files and never edits them.

> **Status: 1.1.0.** One universal macOS app, and Linux x86_64 packages since 0.10.0 (see [Linux](#linux)). The app is ad-hoc signed and **not
> notarized** (see [First start](#first-start)). Tested on an Intel Mac; not yet run on Apple Silicon
> hardware. [What is tested](#tests).

## Install

```bash
curl -fsSL https://raw.githubusercontent.com/nokibuzz/viperterm/main/install.sh | bash
```

The script downloads the latest release, copies ViperTerm to Applications and opens it. Run it again to
update. It is short: [read it first](install.sh) if you like. For one exact version (a check, or going
back), add `VIPERTERM_VERSION`: `curl -fsSL …/install.sh | VIPERTERM_VERSION=0.5.0 bash`. Settings stay
in `~/Library/Application Support/ViperTerm/` either way; an older version shows themes it does not know
as *viper*.

**Update from the app (0.9.0 and later):** the **↑ Update** button at the top right lights up when a new version
is out. Click it to download, then click **Restart to update**. ViperTerm checks the download against GitHub's
SHA-256 checksum and the app's signature, swaps the app and opens again with your tabs and folders. If the swap
fails, the old version stays.

**Or by hand:** download `ViperTerm-<version>-universal.dmg` from
[Releases](https://github.com/nokibuzz/viperterm/releases) and drag ViperTerm to Applications.

### Linux

The same command installs ViperTerm on Linux x86_64: the `.deb` on Debian and Ubuntu (it asks for `sudo`),
otherwise the `.tar.gz` into `~/.local/opt/viperterm`. It was tested in Ubuntu 24.04 and Debian containers
with a virtual display, not yet on a real Linux desktop.

- Plain Ctrl keys belong to your shell, so shortcuts move up one level: ⌘T is Ctrl+Shift+T, ⇧⌘P is
  Ctrl+Alt+Shift+P, ⌘+click is Ctrl+click. The app shows the Linux keys.
- Update with the install command; the Update button only installs on macOS.
- Company sign-in through the Mac's SSO extension is macOS only.

### First start

ViperTerm is not notarized by Apple yet, so macOS blocks a downloaded DMG the first time:

- Open the app once. Then go to **System Settings → Privacy & Security → Open Anyway**.
- Or run `xattr -dr com.apple.quarantine /Applications/ViperTerm.app`.

The install script does this step for you. On a company Mac, check your IT policy first.

## Your first five minutes

1. **Split and run something.** Press ⌘D, then run `npm run dev` (or any long command) on the right. The tab
   now says `npm run dev`.
2. **Start an agent.** Click **✦ agent** and pick Claude Code or Codex. When it waits for you, the tab shows
   *your turn*. When it asks for permission, the tab gets a yellow mark and *needs you*, and you get a notification.
3. **Open a page.** ⌘+click any link to open it in your default browser. Run `vt open github.com`, or ⇧⌘+click a
   link, to use the browser panel on the right.
4. **Add your environments.** Press ⌘E and click **Insert this example**, then edit the URLs (see
   [Environment links](#environment-links)).
5. **Take a quiz.** Run `vt quiz` and pick a topic with keys 1–9.

The first time, ViperTerm shows a short tour, which you can skip. After an update you see only what is new. Both are
in the palette (*Welcome tour*, *What’s new*). ViperTerm also has a setup [Guide](#guide) (⇧⌘G) and offers to install the
[Speedx](https://github.com/nokibuzz/speedx) agent skills (see [Agent skills](#agent-skills)).

## Keys

| Keys | Action |
|---|---|
| ⌘T / ⇧⌘N | New tab / new agent tab |
| ⌘D / ⇧⌘D | Split right / split down |
| ⌥⌘ + arrows | Move between panes |
| ⌥⌘[ / ⌥⌘] | Back / forward to the panes you used, across tabs (after ⌘J, for example) |
| ⇧⌘↩ | Zoom the pane to fill the tab; again to show the split. ⌃⌘= balances the splits. |
| ⌘1…⌘9, ⇧⌘[ ⇧⌘] | Go to a tab |
| ⌘W / ⇧⌘T | Close the pane (asks first if something is running) / reopen the last closed pane or tab (five minutes) |
| ⌥⇧⌘← / ⌥⇧⌘→ | Move the tab left / right (up / down when the tabs are on the side) |
| ⇧⌘R | Rename the tab |
| ⇧⌘B | Tabs on the side / on the top |
| ⌥⌘G | All tabs on one screen / one tab at a time |
| ⇧⌘P | Command palette: every action, themes, fun, recent folders, or type a web address |
| ⌘P | Go to anything: every pane (the ones that need you first), Inbox cards, recent folders |
| ⌘R | Search shell history. Enter types the command; you press Enter to run it. |
| ⌘F / ⌘K | Find / clear |
| ⌘↑ / ⌘↓ | Jump to the previous / next command |
| ⌘J | Next tab that needs you (red first, then *your turn*, then failed commands) |
| ⌥⌘C | Copy the output of the last command |
| ⌥⌘O | Open the browser panel page in your default browser |
| ⇧↩ | New line in Claude Code, Codex and other agents (sends a line feed) |
| drag a file | Drop files or folders from Finder on a terminal: their paths are typed at the cursor, escaped. Claude Code and Codex attach a dropped image. |
| ⌘B / ⌘E / ⇧⌘A | Browser / environments / activity panel (⌘I: inbox, when it is on) |
| ⇧⌘L / ⇧⌘G | Links and learning / Guide |
| ⌘= ⌘- ⌘0 | Text size |

Option still types `@`, `š` or `[` on European keyboards. To use Option as Meta (Alt), run *Option as
Meta* in the palette.

## Features

### Tabs on one screen

⌥⌘G (or the grid button under the tabs) shows every tab at once, each in its own tile. Arrange them as you like:

- drag a tile by its title to a side of another tile, or to its middle to swap the two;
- drag the lines between tiles to resize them;
- drag one tab from the list onto the terminal to see just those two side by side;
- ⤢ or a double-click on the title shows that tab alone, − takes it off the screen (the tab stays open).

A tab that is not on the screen shows alone when you pick it; pick one of the others to come back. ⌥⌘ + arrows also
move between tiles. *Arrange all tabs* in the palette makes a grid, a row or a column. ViperTerm keeps the
arrangement across ⌥⌘G and restarts.

### Opening files

⌘+click a file path in the terminal (also `file://` links, as agents print them) to open it in your editor, at
the line it names (`src/app.ts:42`). ⇧⌘+click shows it in its folder. Only paths that exist, seen from the
pane's folder, become links.

The editor is the first found of Cursor, VS Code, VSCodium, Zed, Sublime Text and IntelliJ IDEA, else the
system's text editor. Set `"editor"` in the settings to a command, or `"default"` for the system's. Images,
PDFs and office files open in their app (images in ViperTerm first, see below). Apps, binaries and launcher files are only shown, never run.

### Pictures

⌘+click the path of a picture, printed by any agent or tool, to see it over the terminal; Esc closes it. Paths with
spaces work too, and so do HEIC and TIFF on a Mac. `vt show photo.png` does the same. From there you can open it in
its app or show it in its folder.

The terminal shows pictures: the ones Claude Code draws (for example of an image it read), and iTerm2 and Sixel
images from tools such as `imgcat` and `chafa`. ViperTerm sets `CLAUDE_CODE_FORCE_TERMINAL_IMAGES=1` in its
shells, because Claude Code otherwise draws pictures only in terminals it knows by name. Of Kitty's protocol
only the placeholder images Claude Code sends are supported, with the data sent through the terminal. Inside
tmux they may not show. `"images": false` in the settings turns all of it off for new tabs.

### The `vt` command

Inside ViperTerm your shell has a `viperterm` command, with `vt` as its short name. If you already have a
`vt` command, ViperTerm does not define the alias.

```bash
vt open gitlab.example.com/group/project/-/merge_requests   # page in the browser panel
vt env staging payments-api            # first environment link for staging · payments-api
vt env prod payments-api logs          # a named link
vt agent codex                         # Codex in a new tab, same folder
vt skills                              # install or update the agent skill packs
vt link grafana                        # open a quick link or a learning page by a word from its name
vt guide                               # what ViperTerm needs to work fully
vt ext https://example.com             # open a page in your default browser (no url: the panel page)
vt notify "migration done"             # desktop notification
vt quiz spring                         # interview-style quiz (java, spring, react, ts, devops, sql, design, git)
vt snow | vt matrix | vt snake | vt sprint
vt pet [on|off] · vt pet name Mamba    # Vipi, the viper on the status line (vt feed, vt pet party)
```

`vt` works by printing an escape sequence that carries a secret only this shell knows. If a file you `cat`
contains the same sequence, ViperTerm ignores it. No `vt` action runs a command on its own: each one opens a
page, a tab you can see, a notification or a fun mode.

### Agents and tab names

ViperTerm reads the foreground process of each tab. It recognizes Claude Code, Codex, Gemini CLI, Cursor
Agent, opencode and Aider. An agent tab shows one of three states:

- **working:** output in the last 3 seconds;
- **your turn:** the agent is quiet;
- **needs you:** red; the agent rang the bell or sent a notification.

The tab name comes from what runs in it:

- **An agent:** its name and the topic it puts in the window title, for example *Claude Code · Refund
  idempotency key*.
- **A running command:** the command, skipping `cd` and `clear`. So `cd web && npm run dev` reads *npm run dev*.
- **Nothing running:** the folder and its git branch.

Double-click a tab (or press ⇧⌘R) to give it your own name. Escape cancels; an empty name brings the automatic one
back. The name is kept with the session.

The mark on the icon tells the tab's state by shape and color:

| Mark | State |
|---|---|
| hollow, blue | a command or an agent works |
| full, green | it is done (an agent: your turn) |
| full, yellow, with a halo | an agent waits for your answer |
| red cross | the command failed |

The marks stand still. *Full animations (higher CPU usage)* in the palette (`"fullAnimations": true`) makes the working
and waiting ones pulse. It is off by default, see [Processor and memory](#processor-and-memory).

The tab's icon shows what says most about it, over all its panes. In this order:

1. a coding agent;
2. the tool that runs now: npm, git, Docker, Maven, Python, kubectl and more;
3. the project in the folder: React, Next.js, Vue, Angular, Svelte, Java, Go, Rust, Python and more, read from files
   such as `package.json` and `pom.xml`;
4. the last tool you used, then git for a repository;
5. the viper's eye, when nothing is clearer.

The icon stays when you rename the tab. Most marks come from [Simple Icons](https://simpleicons.org) (CC0); the names
and marks belong to their owners.

Tabs are a list on the left; drag its edge to resize it. Press ⇧⌘B to move them to the top and back. The choice is
saved as `"tabBar": "side"` (the default) or `"top"` in the settings file.

To get *needs you* for permission prompts, let the agent notify the terminal:

- **Claude Code:** `/config` → Notifications → *terminal bell*.
- **Codex:** turn on `tui.notifications` in `~/.codex/config.toml`. Whether this reaches ViperTerm (OSC 9 or
  the bell) is not verified yet.

### Browser panel

The browser panel is a real Chromium view next to your shell. It is sandboxed: it loads only `http` and
`https`, and its cookies are kept apart from the app. Pages open there from:

- ⇧⌘+click on a link (⌘+click opens your default browser);
- `vt open <url>`, or a web address typed in the palette (`vt ext <url>` opens your default browser instead);
- **tools that open a browser**, when `links` is `browser`. Then `$BROWSER` points to a small script that sends the page to
  the panel. `gh`, Vite, Python's `webbrowser` and other tools that honor `$BROWSER` open pages there. If you
  set your own `BROWSER`, ViperTerm leaves it alone. Turn this off with `"browserEnv": false`.

**After a sign-in, you land on the page you asked for.** Many sign-in flows end on a dashboard. ViperTerm
notices this, including SSO on another domain and server redirects, and opens your page once more.

**Company sign-in (SSO) in the panel.** The panel signs in the way a company browser does, through what the
company itself set up on the Mac:

- **Microsoft Entra ID with this Mac's sign-in.** Many companies allow work apps only from a managed Mac
  (Conditional Access, "compliant device"). Edge, Safari and Chrome with Microsoft's extension pass that check
  through the Microsoft Enterprise SSO plug-in (Company Portal or Platform SSO). The panel is Chromium with its
  own network stack, which the plug-in does not see, so ViperTerm asks the plug-in itself, through Apple's
  AuthenticationServices API, for the device sign-in headers for `login.microsoftonline.com`: the same request
  Firefox makes (`get_sso_cookies`). The headers go only to Microsoft's sign-in hosts, and never to a log. The
  plug-in decides: until IT adds ViperTerm (`io.github.nokibuzz.viperterm`) to its `AppAllowList`, it answers
  "not allowed", and the Guide offers **Copy the request for IT**. Off with `"browser": { "entraSso": false }`.
- **Kerberos/NTLM** for the hosts in your company's Chrome or Edge policy (`AuthServerAllowlist`, read from
  `/Library/Managed Preferences`), plus your own in `browser.integratedAuth`.
- **Client certificates**: the one the company policy names (`AutoSelectCertificateForUrls`), the only one, or
  the one you pick (remembered until you quit).
- **Sign-in apps**: when the page asks for Company Portal (register this Mac), Microsoft Authenticator, Okta
  Verify or Duo, ViperTerm asks you and opens it. Any other scheme from a web page is ignored.

**Guide → Company sign-in** shows what applies on this Mac. A sign-in stays in the panel: your Chrome and Brave
cookies are never read or copied, and ViperTerm never pretends to be another browser.

**When the company sign-in still refuses the panel.** The panel says which provider refused and why (for
example Microsoft Entra `AADSTS53003`, Conditional Access), and offers:

- **Open in Chrome ↗** (or the browser you pick from the ones installed on this Mac): the page you asked for,
  not the sign-in page;
- **Always open this host outside**, so the next click skips the panel (also in a team profile:
  `"browser": { "external": ["gitlab.example.com", "*.sso.example.com"] }`);
- **Copy details for the service owner**: host, provider, error code, client. No cookies, no tokens. Ask them
  whether there is an approved way to sign in from an embedded browser.

Your Chrome and Brave cookies stay in their own profiles. Dev Inbox tokens stay in Dev Inbox.

### Environment links

Many tools have predictable URLs: only the component and the environment change. Describe the pattern once
in settings (⌘,), under `environments`:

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

<p align="center"><img src="docs/environments.png" width="760" alt="The Envs panel with Argo CD, logs and health links for payments-api in dev"></p>

- **Placeholders.** ViperTerm fills in `{env}` and `{component}`. Add your own values with `vars` on an
  environment or a component. A link with a missing value is not built: the panel names the missing value
  ("missing {logsService}") instead of opening a page for the wrong component or environment.
- **VictoriaLogs with a ready query.** A link with `"type": "victorialogs"` opens the VictoriaLogs UI with a
  LogsQL query for exactly that environment and component, over the last 5 minutes (or `"range": "1h"`).
  Values are quoted safely inside the query:
  ```json
  { "name": "Logs", "type": "victorialogs", "url": "https://logs.example.com/select/vmui/",
    "query": "{team=\"payments\",service_name=\"{logsService}\",environment=\"{logsEnv}\"}", "range": "5m" }
  ```
  with `"vars": { "logsService": "payments-api" }` on the component and `"vars": { "logsEnv": "prod.eu1" }` on
  the environment.
- **Which component.** The Envs panel picks it from the tab's repo or folder name.
- **After a deploy.** When a command from `deployCommands` succeeds, ViperTerm offers the links for the
  environment and component named in it. Both `helm upgrade payments-api -n prod` and
  `argocd app sync payments-api-prod` work. Set `"afterDeploy": "open"` to open the first link right away, or
  `"off"` to turn the offer off.
- **Only where it runs.** Give a component `"envs": ["dev", "prod"]` and the Envs panel offers it only in
  those environments. If you type it in another one, the panel says where it runs. A link can also have
  `"components": [...]`.
- **Where it opens.** Every link row has **▣** (browser panel), **↗** (default browser) and **⧉** (copy).
  A link with `"open": "external"` always opens in your default browser.

### Team profiles

A team profile is one file with the team's environments, components, URL templates and team links. A new
colleague is set up in a minute, without editing settings.

- **Share:** ⌘E → **Export…** saves the environments you see as `<name>.viperterm-profile.json`.
- **Use:** ⌘E → **Import…** shows what changes first: new, changed and removed environments, components and
  links, and anything it skipped. **Add and use** (or **Replace**) applies it. Importing the same file again
  changes nothing.
- **Switch:** the menu in the Envs panel, or *Team profile* in the palette. Your own environments stay as
  they are. A profile with `"folders": ["payments-"]` is picked automatically in tabs whose folder matches.
- **Revert** brings back the version before the last import.
- **What a profile never carries:** tokens, cookies, personal links, local paths, hooks, commands or deploy
  patterns (`deployCommands`, `afterDeploy` stay your own settings). Unknown fields and secret-looking
  values (`token`, `password`…) are dropped on import, and the preview says so. URLs that are not http(s)
  are skipped. A field with the wrong type (for example an object where a list belongs) stops the import
  with its name, and you can pick another file.
- **The preview shows every change that applies**, folder rules and the name included. Importing the same
  file again changes nothing and keeps your Revert point.

```json
{
  "kind": "viperterm-profile", "format": 1, "id": "payments", "name": "Payments team", "revision": 3,
  "environments": {
    "list": [{ "name": "dev", "vars": { "argo": "https://argo.example.com" } }, { "name": "prod", "vars": { "argo": "https://argo-prod.example.com" } }],
    "components": [{ "name": "payments-api", "envs": ["dev", "prod"] }],
    "links": [{ "name": "Argo CD", "url": "{argo}/applications/{env}-{component}" }]
  },
  "links": [{ "name": "Team board", "url": "https://jira.example.com/board/1" }]
}
```

Raise `revision` when you change the file, so colleagues see "revision 3 → 4" in the preview.

**Dev Inbox defaults.** A profile may carry an `inbox` section with the team's Jira site and board ids, GitLab
URL and groups, and the Microsoft tenant and app id for Teams and Outlook. **Setup** in the Inbox panel then
runs `dev-inbox wizard --profile …` with these defaults, and each person types only their own tokens. A
token, password or secret field in `inbox` stops the import.

```json
"inbox": {
  "jira": { "site": "your-company.atlassian.net", "boards": [101, 202] },
  "gitlab": { "url": "https://gitlab.example.com", "groups": ["acme/payments"] },
  "microsoft": { "tenant": "your-company.com", "clientId": "00000000-0000-0000-0000-000000000000" }
}
```

### Panel or default browser

`vt open <url>` opens a page in the browser panel. `vt ext <url>` opens it in this Mac's default browser.
`vt ext` without a URL, or ⌥⌘O, sends the page in the panel there. On a sign-in page it sends the page you
asked for, not the sign-in page.

### Links and learning

The **Links** panel (⇧⌘L) has three lists. Click opens the page in the browser panel; Shift+click opens your
default browser. Every link is also in the palette, and `vt link <word>` opens one by name.

- **Quick links:** your own. Open a page in the browser panel and click **+ Add the browser page**, or list
  them in settings:
  `"bookmarks": { "builtIn": true, "links": [{ "name": "Team board", "url": "https://jira.example.com/board" }] }`.
- **AI tools:** docs for Claude Code, the Claude API, Codex, Cursor, MCP and the MCP Registry, Spring AI,
  LangChain4j, AGENTS.md, skills.sh and Speedx.
- **Learn agentic development:** Anthropic's *Building effective agents*, *Writing tools for agents* and
  *Effective context engineering*, 12-factor agents, the Anthropic courses and cookbooks, the Hugging Face
  agents course, DeepLearning.AI short courses and the Agentic Harness Lab.

The two built-in lists are on by default. Hide them with **Hide learning lists** in the panel, the palette,
or `"builtIn": false`.

<p align="center"><img src="docs/links.png" width="760" alt="The Links panel with AI tools docs and learning material next to a Claude Code tab"></p>

### Guide

The **Guide** panel (⇧⌘G, `vt guide`) lists what ViperTerm needs and checks it live: shell integration,
coding agents on your PATH, agent notifications, Dev Inbox, the Speedx skills, environment links, links,
`$BROWSER` and updates. Each missing step has a button: install, insert an example, copy a config line or
open the right panel. It opens once on first start.

<p align="center"><img src="docs/guide.png" width="760" alt="The Guide panel: shell integration, agents, Dev Inbox and environment links checked"></p>

### Agent skills

On first start, ViperTerm offers to install [Speedx](https://github.com/nokibuzz/speedx): 14 skills for
Claude Code, Codex and Cursor (ticket triage, review, verified changes, handover). The offer appears only if
the skills are not in `~/.claude/skills` or `~/.agents/skills` yet.

- **Install in a new tab** runs this command in a tab you can see:
  `npx -y skills add nokibuzz/speedx -g -a claude-code codex cursor -s '*' -y`.
- **Not now** hides the offer until the next start. **Don't ask again** hides it for good.
- To update later, run `vt skills` or *Agent skills* in the palette.
- To add other packs, or to turn the offer off, edit `skillPacks` in settings, for example
  `["nokibuzz/speedx", "you/your-skills"]` or `[]`.

The [skills CLI](https://www.skills.sh/docs/cli) collects telemetry by default. On a company laptop, follow
the [Speedx offline install](https://github.com/nokibuzz/speedx/blob/main/SETUP.md#company-laptop) instead.

### Dev Inbox

Dev Inbox is off until you choose **Enable Dev Inbox** in the command palette (⇧⌘P). Updating from 0.11.0 or older
turns it off once, unless you set your own `devInbox.command`. **Disable Dev Inbox** closes the panel, removes its buttons, ⌘I, cards and setup prompts, and stops the event stream
and file watcher. Profile imports ignore the `inbox` section and exports leave it out. **Enable Dev Inbox**
restores the integration with your saved settings. The switch is also available
as `devInbox.enabled` in `settings.json`.

The inbox panel runs `dev-inbox events --initial` and only reads its output. It never changes Dev Inbox
state.

1. Install the tested Dev Inbox once (Node 22 or newer; no global `npm link` needed):
   ```bash
   git clone --branch v0.4.0 https://github.com/nokibuzz/dev-inbox.git ~/dev-inbox
   cd ~/dev-inbox && npm ci && npm run build
   ```
   **Already have `~/dev-inbox`** (main, or an older tag)? Move it to the tested tag; this is also how you
   update to a later tag:
   ```bash
   cd ~/dev-inbox && git fetch --tags origin && git checkout v0.4.0 && npm ci && npm run build
   ```
   The panel offers the same command (**Update to v0.4.0 in a tab**) when it finds an old checkout, and a short
   note with **Update in a tab** when the Dev Inbox works but is older than v0.4.0. `git pull`
   does not work on a tag checkout. `npm link` is only needed to type `dev-inbox` in a shell yourself.
2. Open the panel (⌘I). If ViperTerm does not find it, click **Find Dev Inbox** and **Use**. You never edit
   JSON for this. A hand edit of `settings.json` also applies at once.
3. Click **Setup**. The wizard opens in a new tab, with the active team profile's defaults when it has an
   `inbox` section. Jira and GitLab connect over REST with a personal token (no MCP server, no admin
   setting); Teams and Outlook through Microsoft Graph; alerts can also go to a Teams channel. After each
   token the wizard tests right away and shows the account, the boards or groups and the result. For a source
   you set up before it asks: keep, reconfigure or turn off. Leave a token empty and it offers to set that
   source up later, so it stays off.
4. **Doctor** connects to each source and runs one real read-only query. "Connected" alone is not enough: a
   server can list its tools and still refuse every query (for example a 401 from Jira). **Copy report**
   runs `doctor --copy`: the same report without hosts, e-mails, tokens or your home path, copied for a bug
   report.

ViperTerm checks the Dev Inbox it runs (`dev-inbox version --json`). An older checkout without the
`events`, `wizard` and `doctor` commands is named as such, with the command to update it. The panel counts
as connected only after the first valid event of a type it knows (`ready`, `session`, `card.*`, `source`,
with their required fields), and a source whose queries fail shows a red line in the panel.
Until Setup ran, the panel says Dev Inbox is not set up and offers **Set up**. **Show demo** (here or in the
Guide) fills it with Dev Inbox's synthetic data, marked **SYNTHETIC DATA**, with **Turn off demo** on the
banner. When the wizard writes `~/.dev-inbox/config.json` or `secrets.env`, the panel reloads by itself and the
demo turns off.

**Your tasks.** **+ Task** adds a task: title, priority P1–P4, severity, due date and time, goal, link and
description. It shows as a card (overdue or due soon in *Needs you now*) with **✓** done, **✎** edit and **✕**
delete. Dev Inbox stores it on this Mac (`dev-inbox task`); the form's fields go to it as JSON on stdin, never
through the shell. Needs Dev Inbox v0.4.0.

**Your calendar.** Setup step 4 takes an Outlook or Google calendar link (ICS): today's meetings show in the
panel and a meeting starting soon is a notification.

### Focus mode

**◎ Focus** in the top right starts a focus block (25, 50 or 90 minutes, or your own), with:

- **focus music**: your own audio file (**Choose .mp3…**; .m4a, .wav, .ogg and .flac work too) plays on a loop,
  with play/pause and volume. ViperTerm keeps a copy in its own folder, so tidying Downloads does not stop it. No
  web page, so no ads and no network;
- **fewer interruptions**: notifications that can wait (a finished command) are held. A permission prompt, a
  failed command or a bell still comes. Dev Inbox alerts let only *needs you now* through (`dev-inbox focus`);
- optionally a closed side panel, and a break after the block;
- at the end a chime and **While you focused**: held notifications (click one to jump to its tab) and new
  cards in *Needs you now*.

### Shell integration

ViperTerm sees where each command starts and ends, its exit code, its duration and the current folder. It
uses standard escape sequences: OSC 133 for prompt and command marks, and OSC 7 for the folder. With this it:

- marks each command green or red (hover a mark for its exit code and duration);
- shows the last command, the git branch and the number of changed files in the pane footer;
- lists every command from every tab in the Activity panel (⇧⌘A);
- jumps between commands with ⌘↑ and ⌘↓;
- opens new tabs and splits in the same folder;
- notifies you when a command of 15 s or more finishes in a tab you are not looking at.

How it loads, without touching your files:

- **zsh:** ViperTerm starts zsh with `ZDOTDIR` pointing at its own folder. Each file there first loads
  *your* `.zshenv`, `.zprofile` and `.zshrc`, then adds two hooks and gives `ZDOTDIR` back.
- **bash:** `--rcfile` loads your profile like a login shell, then adds the hooks. This works with the
  bash 3.2 that macOS ships.
- **Other shells** (fish, nu) start as login shells, without integration.

To turn it off, set `"shellIntegration": false`.

### Shell assist

On a fresh Mac, zsh has no suggestions, no colors and a plain completion. In ViperTerm's terminals you get,
without installing anything:

| | zsh | bash |
|---|---|---|
| Suggestion from your history as you type (gray); → or End accepts, ⌥→ one word | ✓ ([zsh-autosuggestions](https://github.com/zsh-users/zsh-autosuggestions)) | — |
| Syntax colors while you type: an unknown command is red | ✓ ([zsh-syntax-highlighting](https://github.com/zsh-users/zsh-syntax-highlighting)) | — |
| `gti status` → *correct gti to git? [y]es [n]o*; an unknown command names the closest ones | ✓ | folder typos in `cd`; closest commands in bash 4 or newer |
| Completion menu you move in with the arrows, case-insensitive and partial-word matches | ✓ | case-insensitive, all matches at once, bash-completion if installed |
| ↑ and ↓ search the history for what you already typed | ✓ | ✓ |
| fzf (Ctrl+R fuzzy history, Ctrl+T files) and zoxide (`z <folder>`), if installed | ✓ | ✓ |

What you set up yourself wins. A plugin you load (oh-my-zsh's `zsh-autosuggestions`, for example) is not
loaded twice, and a zstyle or key you bound is not changed. It runs after your `.zshrc`, only in ViperTerm,
and your files stay as they are. The two plugins ship inside the app, unchanged, with their licenses
([vendor/shell](vendor/shell)).

**Guide → Shell assist** turns each part on or off (new tabs), and offers `brew install fzf zoxide` when they
are missing. In settings: `"shellAssist": { "autosuggest": true, "highlight": true, "autocorrect": true,
"completion": true, "tools": true }`. bash on macOS is 3.2, which cannot run a handler for unknown
commands; the closest-command hint needs bash 4 or newer.

### Quiz and fun

<p align="center"><img src="docs/quiz.png" width="760" alt="A Spring Boot quiz question over the terminal"></p>

- `/quiz`: 123 original, interview-style questions on Java, Spring Boot, React, JavaScript & TypeScript,
  DevOps & Kubernetes, databases & SQL, system design & HTTP, and git & shell. A round has five questions.
  The answers are shuffled every time, and each one comes with a short explanation. ViperTerm keeps your best
  score per topic.
- `/snake`: the viper mini game. Use the arrows or WASD; your best score is kept.
- `/sprint`: type a real-world command as fast as you can.
- `/snow` and `/matrix`: snow or green rain over the window. The terminal keeps working underneath.
- **Vipi**: the ViperTerm viper as a small emblem in the middle of the status line. It moves only when
  something happens or you point at it, and dims after two quiet minutes. A green ring is around it while a command or an agent works, it flashes
  green on a passing command and shakes red on a failing one, and a deploy that passes gives it a new skin.
  When a command or an agent's turn ends in another tab, Vipi turns red and names it: click to go there. Seven
  quick clicks bring the big viper with a lesson.
  Otherwise, click Vipi for a quick *✓ yum* and 15 quiet minutes. A steady halo shows them,
  without a timer notification. Click again to restart the 15 minutes. Tabs still flag agents
  that need you, Vipi still turns red when another tab is done, and clicking it takes you there. `vt pet off` hides it. `vt pet name Mamba`
  renames it.
- **Celebrations**: when a command that failed passes and the passing run took at least a minute (tests,
  a build, a deploy), the viper strikes across the window with *Green after 3 tries*. In another app you get a
  notification instead. `vt pet celebrate` turns it off; `vt pet party` shows it now. With *reduce motion* on,
  the viper and the message show without motion.

Themes: *graphite* (the default: clean gray, only a faint viper in the corner), *viper* (green and red, faint
scales), *daylight*, *matrix* and *midnight*. Choose **Theme: midnight** in the palette (⇧⌘P) for long
agent sessions. It pairs a dark slate background with soft white text, distinct ANSI colors for diffs
and logs, and xterm contrast adjustment for custom colors. [Preview Midnight with sample agent output](docs/midnight.png).

You can turn the background art off in the palette too. Updating from 0.5.0 or older moves you from
*viper*, the old default, to *graphite* once. A theme you picked yourself stays.

### Load widget

CPU, memory (counted as Activity Monitor does), swap and disk, see-through, in the top right corner of the terminal. It
comes by itself when CPU or memory reaches 80% and leaves below 75%. *Load widget* in the palette keeps it always
or turns it off (`"monitor": "auto"`, `"always"` or `"off"`). The mouse goes through it to the text behind.

### Processor and memory

Measured on an Intel i7-9750H with 16 GB, a clean profile, one window, built from source. Processor time is in percent
of one core; your shells and agents are not in it.

| One idle tab | Processor | Memory |
|---|---|---|
| 0.12.0 | 13–16% | about 340 MB |
| 1.1.0 | 1.3–1.6% | about 340 MB |

The difference is the endless animations: each one redraws the window 60 times a second. 1.1.0 has none unless you turn
on *Full animations*. The numbers change with the computer and its load; most of the memory is Electron and the
graphics buffers.

## Settings

Press ⌘, or run *Open settings file*. Settings are one JSON file at
`~/Library/Application Support/ViperTerm/settings.json`:

```json
{
  "fontFamily": "\"JetBrains Mono\", \"MesloLGS NF\", Menlo, monospace",
  "fontSize": 13,
  "theme": "graphite",
  "tabBar": "side",
  "checkUpdates": true,
  "backgroundArt": true,
  "shell": "/bin/zsh",
  "shellIntegration": true,
  "shellAssist": { "autosuggest": true, "highlight": true, "autocorrect": true, "completion": true, "tools": true },
  "links": "external",
  "browserEnv": true,
  "skillPacks": ["nokibuzz/speedx"],
  "bookmarks": { "builtIn": true, "links": [] },
  "profiles": [],
  "activeProfile": "",
  "notifyAfterSeconds": 15,
  "macOptionIsMeta": false,
  "restoreSession": true,
  "devInbox": { "enabled": false, "command": "dev-inbox", "demo": false },
  "focus": { "minutes": 50, "breakMinutes": 10, "music": true, "volume": 40, "holdNotifications": true, "hidePanel": false, "devInbox": true },
  "browser": { "app": "Google Chrome", "external": [], "entraSso": true, "integratedAuth": [] },
  "vipi": { "enabled": true, "name": "Vipi", "celebrate": true, "celebrateAfterSeconds": 60 },
  "monitor": "auto",
  "fullAnimations": false,
  "environments": { "list": [], "components": [], "links": [] }
}
```

`links` sets where ⌘+click opens a link: `external` (your default browser, the default) or `browser` (the panel).
⇧⌘+click uses the other one. Since 0.9.1, settings saved with the old default move to `external` once.
`browser.app` is where ↗ opens pages (empty: the Mac's default); `browser.external` lists hosts that always open
there. Links to hosts of an imported team profile's `browser.external` (e.g. `*.your-company.com`) open there too,
whichever profile is active: use it for company sign-ins that only work in a real browser. `focus.musicFile` is the
focus music file (pick it in ◎ Focus).

## Privacy and safety

- **No telemetry, no accounts.** The one network call of its own asks GitHub for the latest version, on start and
  every six hours. Turn it off with *Check for updates automatically* in the palette (`"checkUpdates": false`).
  The browser panel loads only pages you open.
  A search in its address bar goes to DuckDuckGo.
- **Visible actions.** Agent and skill installs run in a tab you can see. `vt` actions need this shell's
  secret.
- **Session restore** keeps tab names, layout and folders. It does not keep terminal output.
- **History.** ViperTerm keeps the commands you run in ViperTerm in its data folder, so ⌘R can find them.
  It only reads your shell history files.

## Tests

- `npm test`: unit tests. They cover the split layout, escape sequences, history parsing, environment
  templates, VictoriaLogs links and missing values, deploy detection, sign-in return, refused company sign-ins,
  company sign-in (Microsoft hosts, header filter, sign-in apps, managed Chrome/Edge policy, certificate rules),
  `vt` decoding, tab names, agents, skill packs, the quiz bank, links, team profiles (with Dev Inbox defaults,
  several Jira and Argo CD, outside hosts), the focus timer, the shell assist install, the Dev Inbox version
  check and the snake game.
- `VIPERTERM_SMOKE=<dir>`: a scripted run through the real app, with checks and screenshots. The release
  notes give the result for the packaged app. The checks cover:
  - standard commands: echo, `false` (exit 1), `cd`, `ls | head`, unicode and emoji, 30,000 lines of output,
    `sleep 2`, git;
  - the shell assist loaded in a real zsh, and a suggestion from history appearing as you type;
  - tab names for a running command, an idle git folder and an agent with its topic;
  - tab icons for a project, a running tool, git and the eye;
  - the first-install tour and Skip, the news, and the update button finding a newer version;
  - tabs on the top and on the side, the agent icon, and renaming a tab (Enter, Escape, empty name);
  - a stand-in agent detected as *working* and stopped with Ctrl+C (exit 130);
  - splits, a bell badge in a background pane, the *needs you* counter and ⌘J;
  - reopening a closed pane (⇧⌘T), zooming it to the full tab, going back to the pane before, and ⌘P;
  - Vipi hissing at a failing command and eating a passing one, a celebration after a fix, and `vt pet off`;
  - copying the last command's output, and Shift+Enter and Enter as real key presses (only a line feed, only a carriage return);
  - `vt ext` opening the default browser (recorded, not opened, during the run);
  - a dropped folder typed as an escaped path, and an unknown Dev Inbox event not counting as connected;
  - a team profile: components only in their environments, link actions and team links;
  - an old Dev Inbox reported as too old, and the switch back to a working one;
  - the Links panel (built-in lists on and off, `vt link`) and the Guide's live checks;
  - the browser panel: `vt open` with a same-origin sign-in and with SSO, `$BROWSER`, and a web address typed
    in the palette;
  - `vt env`, the deploy offer, and a `vt` sequence without the key being ignored;
  - the agent palette, the Speedx offer, the activity panel and Dev Inbox cards;
  - a synthetic sign-in page that refuses the panel (`AADSTS53003`): named, and **Open in browser** opens the
    page asked for; a host set to open outside skips the panel;
  - the Entra SSO module loading in the app (with no SSO extension on the test Mac);
  - a focus block started and stopped, with the summary;
  - a task added through the form's call, shown with Done/Edit/Delete and marked done; demo off showing **Set up**;
  - the five themes, the quiz topics and every fun mode.
- **Not yet tested:** a real Apple Silicon Mac, a real company SSO (the Microsoft SSO plug-in path is built
  from Firefox's public implementation and never ran against a real Company Portal), real Codex or Claude Code notifications,
  and focus music with a real speaker (the smoke run checks that the file is copied and loaded, not that you hear it).

## Roadmap

- Map Dev Inbox agent sessions to tabs by tty, so *waiting for permission* shows on the right tab without
  the bell.
- Browser tabs in the panel, and a browser view as a split.
- Smarter environment links: learn components from Argo CD or GitLab, and keep one environment per tab.
- Suggestions that know the current folder and the project (npm scripts, Maven goals), and a bash line editor
  with suggestions.
- A settings screen and personal profiles.
- Signed and notarized builds.
- Confluence cards through Dev Inbox; a Linux build.

## Development

```bash
npm ci
npm run dev        # build and start
npm test           # unit tests
npm run typecheck
npm run dist       # universal DMG and zip in release/
VIPERTERM_SMOKE=/tmp/vt npx electron .                    # scripted check of the real app
VIPERTERM_DEMO=1 VIPERTERM_SMOKE=/tmp/vt npx electron .   # demo scene for screenshots
VIPERTERM_DEMO=tiles VIPERTERM_SMOKE=/tmp/vt npx electron . # only the checks of tabs on one screen, Vipi, pictures, load
VIPERTERM_DEMO=gif VIPERTERM_SMOKE=/tmp/vt npx electron . # frames for docs/demo.gif (see frames in result.json)
VIPERTERM_DEMO=promo VIPERTERM_SMOKE=/tmp/vt npx electron . --force-device-scale-factor=1  # trailer frames (eye, strike, agent + Vipi, celebration, tabs on one screen, picture, load, lesson)
```

Run the demo with `HOME` set to a throwaway folder that has a plain `.zshrc`, a stand-in `claude` script and,
for the trailer, `~/bin/mvnw-demo` (a stand-in test run that fails once, then passes), a stand-in `npm`,
`~/viper.png` and `"vipi":
{"celebrateAfterSeconds": 0}` in its settings, so no real name or host appears in the screenshots. Start it with
`env -i` and a fresh data folder: a ViperTerm shell passes on its `ZDOTDIR`, which would load your real `.zshrc`.

Stack: Electron 45, xterm.js 6 (WebGL), node-pty 1.1, React 19, Vite 8.

- The main process (`src/main`) owns the shells, the Dev Inbox process and the browser view.
- The page (`src/renderer`) talks to it only through the bridge in `src/preload`.
- Pure logic lives in `src/shared`, with tests in `test/`.

The viper artwork is shared with [ViperCue](https://github.com/nokibuzz/vipercue).

## License

Apache-2.0
