import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

/**
 * Shell integration: a few lines that print prompt and command marks (OSC 133), the current folder (OSC 7)
 * and the command line (ViperTerm's OSC 7701). Your own rc files load first and are never edited.
 *
 * zsh: ZDOTDIR points at our folder; each of our files loads yours from your real ZDOTDIR, then we hand
 * ZDOTDIR back after .zshrc. bash: --rcfile loads your profile files, then the snippet.
 */

const ZSH_SWAP_IN = `__vt_dir="$ZDOTDIR"
ZDOTDIR="\${VIPERTERM_USER_ZDOTDIR:-$HOME}"`;
const ZSH_SWAP_OUT = `VIPERTERM_USER_ZDOTDIR="$ZDOTDIR"
ZDOTDIR="$__vt_dir"`;

const loader = (file: string) => `# ViperTerm: load your own ${file}. Your files are never changed.
${ZSH_SWAP_IN}
[[ -f "$ZDOTDIR/${file}" ]] && builtin source "$ZDOTDIR/${file}"
${ZSH_SWAP_OUT}
`;

const ZSHRC = `# ViperTerm: load your own .zshrc, then the integration. Your files are never changed.
${ZSH_SWAP_IN}
[[ -f "$ZDOTDIR/.zshrc" ]] && builtin source "$ZDOTDIR/.zshrc"
VIPERTERM_USER_ZDOTDIR="$ZDOTDIR"
builtin source "$__vt_dir/viperterm.zsh"
# From here on ZDOTDIR is yours again: zsh reads your .zlogin next, and child shells see your setup.
ZDOTDIR="$VIPERTERM_USER_ZDOTDIR"
unset __vt_dir
`;

export const ZSH_INTEGRATION = `# ViperTerm shell integration (zsh)
[[ -o interactive ]] || return 0
[[ -n "$__vt_loaded" ]] && return 0
__vt_loaded=1
__vt_running=""
__vt_precmd() {
  local ec=$?
  [[ -n "$__vt_running" ]] && builtin printf '\\e]133;D;%s\\a' "$ec"
  __vt_running=""
  builtin printf '\\e]7;file://%s%s\\a' "\${HOST}" "\${PWD}"
  builtin printf '\\e]133;A\\a'
}
__vt_preexec() {
  __vt_running=1
  builtin printf '\\e]7701;cmd;%s\\a' "$(builtin printf '%s' "\${1[1,2000]}" | base64 | tr -d '\\n')"
  builtin printf '\\e]133;C\\a'
}
# First in the list, so the exit code is read before other hooks (prompt themes) run.
precmd_functions=(__vt_precmd \${precmd_functions[@]})
preexec_functions+=(__vt_preexec)
viperterm() {
  if [[ $# -eq 0 || "$1" == help || "$1" == -h || "$1" == --help ]]; then
    builtin print -r -- "viperterm open <url>                      open a page in the browser panel
viperterm ext [url]                       open a page in your default browser (no url: the browser panel page)
viperterm env <env> [component] [link]    open an environment link (Argo CD, logs, the app)
viperterm agent [claude|codex|…]          start a coding agent in a new tab here
viperterm skills                          install the agent skill packs (Speedx) in a new tab
viperterm link [word]                     open a quick link or a learning page (the Links panel)
viperterm guide                           what ViperTerm needs to work fully
viperterm show <picture>                  show a picture over the terminal
viperterm notify <text>                   desktop notification
viperterm quiz [java|spring|react|ts|devops|sql|design|git]   interview-style quiz
viperterm snow | matrix | snake | sprint  for fun
viperterm pet [on|off|name <name>]        Vipi, the viper on the status line (vt pet party, vt feed)
(vt is a short name, unless you already have a vt command)"
    return 0
  fi
  builtin printf '\\e]7701;vt;%s;%s\\a' "$VIPERTERM_NONCE" "$(builtin printf '%s\\n' "$@" | base64 | tr -d '\\n')"
}
(( $+functions[vt] || $+aliases[vt] || $+commands[vt] )) || vt() { viperterm "$@"; }
# Shell assist (suggestions, syntax colors, typo fixes, completion): see assist.zsh.
[[ -n "$VIPERTERM_ASSIST" && -r "\${\${(%):-%x}:A:h}/assist.zsh" ]] && builtin source "\${\${(%):-%x}:A:h}/assist.zsh"
`;

export const BASH_RC = `# ViperTerm shell integration (bash). Loads your profile like a login shell; your files are never changed.
[ -f /etc/profile ] && . /etc/profile
if [ -f "$HOME/.bash_profile" ]; then . "$HOME/.bash_profile"
elif [ -f "$HOME/.bash_login" ]; then . "$HOME/.bash_login"
elif [ -f "$HOME/.profile" ]; then . "$HOME/.profile"; fi
if [ ! -f "$HOME/.bash_profile" ] && [ -f "$HOME/.bashrc" ]; then . "$HOME/.bashrc"; fi
__vt_running=""
__vt_at_prompt=""
__vt_prompt_start() {
  local ec=$?
  [ -n "$__vt_running" ] && printf '\\e]133;D;%s\\a' "$ec"
  __vt_running=""
  __vt_at_prompt=1
  return $ec
}
__vt_hist_num() {
  local h
  h=$(HISTTIMEFORMAT= builtin history 1 2>/dev/null)
  h="\${h#"\${h%%[![:space:]]*}"}"
  printf '%s' "\${h%%[!0-9]*}"
}
__vt_prompt_end() {
  printf '\\e]7;file://%s%s\\a' "$HOSTNAME" "$PWD"
  printf '\\e]133;A\\a'
  __vt_hist=$(__vt_hist_num)
  __vt_at_prompt=""
}
__vt_preexec() {
  [ -n "$COMP_LINE" ] && return
  [ -n "$__vt_at_prompt" ] && return
  [ -n "$__vt_running" ] && return
  case "$BASH_COMMAND" in __vt_prompt_start*|__vt_prompt_end*) return ;; esac
  __vt_running=1
  # The whole line from history ("make; ./run"); BASH_COMMAND only has its first command. A line that did not
  # go into history (HISTCONTROL=ignorespace) keeps BASH_COMMAND.
  local __vt_cmd="$BASH_COMMAND" __vt_h
  __vt_h=$(HISTTIMEFORMAT= builtin history 1 2>/dev/null)
  __vt_h="\${__vt_h#"\${__vt_h%%[![:space:]]*}"}"
  if [ -n "$__vt_h" ] && [ "\${__vt_h%%[!0-9]*}" != "$__vt_hist" ]; then
    __vt_h="\${__vt_h#"\${__vt_h%%[!0-9]*}"}"
    __vt_h="\${__vt_h#\\*}"
    __vt_cmd="\${__vt_h#"\${__vt_h%%[![:space:]]*}"}"
  fi
  printf '\\e]7701;cmd;%s\\a' "$(printf '%s' "\${__vt_cmd:0:2000}" | base64 | tr -d '\\n')"
  printf '\\e]133;C\\a'
}
trap '__vt_preexec' DEBUG
PROMPT_COMMAND="__vt_prompt_start; \${PROMPT_COMMAND:+$PROMPT_COMMAND; }__vt_prompt_end"
viperterm() {
  if [ $# -eq 0 ] || [ "$1" = help ] || [ "$1" = -h ] || [ "$1" = --help ]; then
    printf '%s\\n' "viperterm open <url>                      open a page in the browser panel
viperterm ext [url]                       open a page in your default browser (no url: the browser panel page)
viperterm env <env> [component] [link]    open an environment link (Argo CD, logs, the app)
viperterm agent [claude|codex|…]          start a coding agent in a new tab here
viperterm skills                          install the agent skill packs (Speedx) in a new tab
viperterm link [word]                     open a quick link or a learning page (the Links panel)
viperterm guide                           what ViperTerm needs to work fully
viperterm show <picture>                  show a picture over the terminal
viperterm notify <text>                   desktop notification
viperterm quiz [java|spring|react|ts|devops|sql|design|git]   interview-style quiz
viperterm snow | matrix | snake | sprint  for fun
viperterm pet [on|off|name <name>]        Vipi, the viper on the status line (vt pet party, vt feed)
(vt is a short name, unless you already have a vt command)"
    return 0
  fi
  printf '\\e]7701;vt;%s;%s\\a' "$VIPERTERM_NONCE" "$(printf '%s\\n' "$@" | base64 | tr -d '\\n')"
}
type vt >/dev/null 2>&1 || vt() { viperterm "$@"; }
# Shell assist (completion, history search, typo fixes): see assist.bash.
[ -n "$VIPERTERM_ASSIST" ] && [ -r "\${BASH_SOURCE[0]%/*}/assist.bash" ] && . "\${BASH_SOURCE[0]%/*}/assist.bash"
`;

/**
 * Set as $BROWSER inside ViperTerm: programs that open a web page (gh, vite, python's webbrowser) send it to the
 * browser panel. It uses the same per-shell secret as `vt`. Without a terminal, or for other URLs, it falls back to
 * macOS `open`.
 */
export const browserScript = (platform: NodeJS.Platform = process.platform) => {
  // Linux: xdg-open may itself read $BROWSER, which would call this script again.
  const open = platform === 'darwin' ? '/usr/bin/open' : 'env -u BROWSER xdg-open';
  return `#!/bin/sh
# ViperTerm: open a web page in the browser panel. Falls back to the system's opener.
url="$1"
case "$url" in
  http://*|https://*) ;;
  *) exec ${open} "$@" ;;
esac
if [ -n "$VIPERTERM_NONCE" ] && { : > /dev/tty; } 2>/dev/null; then
  printf '\\033]7701;vt;%s;%s\\007' "$VIPERTERM_NONCE" "$(printf 'open\\n%s\\n' "$url" | base64 | tr -d '\\n')" > /dev/tty
else
  exec ${open} "$url"
fi
`;
};

export interface ShellLaunch {
  file: string;
  args: string[];
  env: Record<string, string>;
}

/** Copies a folder with readFileSync, which also reads from the app's asar archive. */
function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from)) {
    const src = join(from, name);
    if (statSync(src).isDirectory()) copyTree(src, join(to, name));
    else writeFileSync(join(to, name), readFileSync(src));
  }
}

/**
 * Write the integration files under `dir` (the app's data folder). Cheap; done on every start.
 * `assets` holds the shell assist scripts and plugins (dist/shell in the app; shell/ and vendor/shell in the repo).
 */
export function installIntegration(dir: string, assets?: string): void {
  const zsh = join(dir, 'zsh');
  mkdirSync(zsh, { recursive: true });
  writeFileSync(join(zsh, '.zshenv'), loader('.zshenv'));
  writeFileSync(join(zsh, '.zprofile'), loader('.zprofile'));
  writeFileSync(join(zsh, '.zshrc'), ZSHRC);
  writeFileSync(join(zsh, '.zlogin'), loader('.zlogin'));
  writeFileSync(join(zsh, 'viperterm.zsh'), ZSH_INTEGRATION);
  writeFileSync(join(dir, 'viperterm.bash'), BASH_RC);
  writeFileSync(join(dir, 'viperterm-open'), browserScript());
  chmodSync(join(dir, 'viperterm-open'), 0o755);
  if (assets && existsSync(join(assets, 'assist.zsh'))) {
    writeFileSync(join(zsh, 'assist.zsh'), readFileSync(join(assets, 'assist.zsh')));
    writeFileSync(join(dir, 'assist.bash'), readFileSync(join(assets, 'assist.bash')));
    if (existsSync(join(assets, 'plugins'))) copyTree(join(assets, 'plugins'), join(zsh, 'plugins'));
  }
}

export interface ShellAssistSettings {
  autosuggest: boolean;
  highlight: boolean;
  autocorrect: boolean;
  completion: boolean;
  tools: boolean;
}

/** VIPERTERM_ASSIST for the shell: the parts that are on, e.g. "autosuggest,highlight,completion". */
export function assistEnv(a: ShellAssistSettings): string {
  return (['autosuggest', 'highlight', 'autocorrect', 'completion', 'tools'] as const).filter((k) => a[k]).join(',');
}

/** How to start `shell` as a login shell, with or without the integration. */
export function shellLaunch(shell: string, dir: string, integration: boolean, env: NodeJS.ProcessEnv): ShellLaunch {
  const name = basename(shell);
  if (integration && name === 'zsh') {
    return { file: shell, args: ['-l'], env: { ZDOTDIR: join(dir, 'zsh'), VIPERTERM_USER_ZDOTDIR: env.ZDOTDIR || env.HOME || '' } };
  }
  if (integration && name === 'bash') return { file: shell, args: ['--rcfile', join(dir, 'viperterm.bash'), '-i'], env: {} };
  return { file: shell, args: ['-l'], env: {} };
}
