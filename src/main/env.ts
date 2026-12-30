import { spawnSync } from 'node:child_process';
import { userInfo } from 'node:os';

/**
 * Apps started from Finder or the Dock get a minimal environment (no Homebrew, nvm or npm paths).
 * Read the user's login-shell environment once, so Dev Inbox and other helpers are found.
 */
let cached: NodeJS.ProcessEnv | undefined;

export function userShell(preferred?: string): string {
  if (preferred) return preferred;
  if (process.env.SHELL) return process.env.SHELL;
  try {
    return userInfo().shell || '/bin/zsh';
  } catch {
    return '/bin/zsh';
  }
}

const MARK = '__VIPERTERM_ENV__';

export function loginEnv(shell: string): NodeJS.ProcessEnv {
  if (cached) return cached;
  const base = cleanEnv(process.env);
  try {
    // -i loads .zshrc (where nvm and Homebrew paths often live); output before the marker is ignored.
    const r = spawnSync(shell, ['-ilc', `printf '%s' '${MARK}'; env -0`], { env: base, encoding: 'utf8', timeout: 8000 });
    const out = r.stdout ?? '';
    const at = out.lastIndexOf(MARK);
    if (r.status === 0 && at >= 0) {
      const env: NodeJS.ProcessEnv = {};
      for (const pair of out.slice(at + MARK.length).split('\0')) {
        const eq = pair.indexOf('=');
        if (eq > 0) env[pair.slice(0, eq)] = pair.slice(eq + 1);
      }
      cached = cleanEnv({ ...base, ...env });
      return cached;
    }
  } catch {
    // fall through to the plain environment
  }
  cached = base;
  return cached;
}

/** Drop variables Electron or a parent terminal set, which would confuse programs inside ViperTerm. */
export function cleanEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = { ...env };
  for (const k of Object.keys(out)) {
    if (k.startsWith('ELECTRON_') || k.startsWith('VSCODE_') || k === 'ITERM_SESSION_ID' || k === 'TERM_SESSION_ID' || k === 'GHOSTTY_RESOURCES_DIR' || k === 'TMUX' || k === 'TMUX_PANE') delete out[k];
  }
  delete out.SHLVL;
  delete out._;
  // Linux may not have en_US generated; C.UTF-8 is always there.
  if (!out.LANG) out.LANG = process.platform === 'linux' ? 'C.UTF-8' : 'en_US.UTF-8';
  return out;
}
