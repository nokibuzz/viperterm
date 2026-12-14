import type { Dispatch, SetStateAction } from 'react';
import type { MenuAction, Settings } from '../shared/types.js';
import { api } from './api.js';
import type { InboxState } from './inbox.js';
import type { ActivityEntry, SideView } from './SidePanel.js';
import type { TermPane, Terminals } from './terminals.js';

/**
 * VIPERTERM_SMOKE: a scripted run through the real app. It types standard commands into a real shell,
 * drives tabs, panels, themes and the fun modes, checks the browser panel against a local test site, and
 * writes every check to result.json (plus screenshots). Never runs in normal use.
 */
export interface SmokeCtx {
  terminals: Terminals;
  inboxRef: { current: InboxState };
  actions: { current: (a: MenuAction) => void };
  setSide: Dispatch<SetStateAction<SideView | undefined>>;
  setFx: Dispatch<SetStateAction<{ snow?: boolean; matrix?: boolean }>>;
  setGame: Dispatch<SetStateAction<'quiz' | 'snake' | 'sprint' | 'about' | undefined>>;
  saveSettings: (p: Partial<Settings>) => void;
  getActivity: () => ActivityEntry[];
  getDeployOffer: () => { env?: string; component?: string; links: unknown[] } | undefined;
  getTabs: () => { layout: unknown; active: string }[];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(fn: () => T | undefined | false | Promise<T | undefined | false>, ms = 10000): Promise<T | undefined> {
  const t = Date.now();
  while (Date.now() - t < ms) {
    const v = await fn();
    if (v) return v;
    await sleep(100);
  }
  return undefined;
}
const screen = (p: TermPane) => {
  const buf = p.term.buffer.active;
  const lines: string[] = [];
  for (let i = 0; i < buf.length; i++) lines.push(buf.getLine(i)?.translateToString(true) ?? '');
  return lines.join('\n');
};

export async function runSmoke(ctx: () => SmokeCtx): Promise<void> {
  const checks: { name: string; ok: boolean; detail?: unknown }[] = [];
  const check = (name: string, ok: unknown, detail?: unknown) => checks.push({ name, ok: !!ok, detail });
  const t0 = Date.now();
  try {
    const first = await until(() => ctx().terminals.all()[0], 10000);
    if (!first) throw new Error('no pane');
    const p = first;
    check('shell starts and shows a prompt', await until(() => p.prompts.length > 0, 20000), { ms: Date.now() - t0 });
    check('shell integration is active', p.integration);

    const run = async (cmd: string, ms = 15000) => {
      const before = p.last;
      api.ptyWrite(p.id, `${cmd}\r`);
      return until(() => p.last !== before && p.last, ms);
    };

    let r = await run('echo vt-smoke-$((40+2))');
    check('echo: output and exit 0', r?.exit === 0 && screen(p).includes('vt-smoke-42'), r && { text: r.text, exit: r.exit });
    check('command line captured (OSC 7701)', r?.text === 'echo vt-smoke-$((40+2))', r?.text);
    r = await run('false');
    check('false: exit code 1 recorded', r?.exit === 1, r?.exit);
    r = await run('cd /tmp && pwd');
    check('cd updates the folder (OSC 7)', /tmp$/.test(p.cwd ?? ''), p.cwd);
    r = await run('ls -la / | head -3');
    check('ls | head', r?.exit === 0 && /total|drwx/.test(screen(p)), r?.exit);
    r = await run("printf 'unicode: čćžšđ ✓ 🐍\\n'");
    check('unicode and emoji render', screen(p).includes('čćžšđ ✓'), r?.exit);
    r = await run('seq 1 30000', 30000);
    const seqMs = r ? (r.end ?? 0) - r.start : -1;
    check('30,000 lines of output', r?.exit === 0 && screen(p).includes('30000'), { ms: seqMs });
    r = await run('sleep 2');
    check('duration measured (sleep 2)', r && (r.end ?? 0) - r.start >= 1900, r && (r.end ?? 0) - r.start);
    r = await run('git --version');
    check('git runs', r?.exit === 0, r?.exit);
    r = await run('rm -rf /tmp/vtsmoke-repo && git init -q /tmp/vtsmoke-repo && cd /tmp/vtsmoke-repo && touch a.txt b.txt');
    const git = await until(() => p.git.branch && p.git.dirty === 2 && p.git, 6000);
    check('git branch and changed files in the footer', git, p.git);

    // A fake coding agent: a script named claude that keeps printing.
    await run("mkdir -p /tmp/vtsmoke-bin && printf '#!/bin/sh\\nwhile true; do echo thinking; sleep 0.3; done\\n' > /tmp/vtsmoke-bin/claude && chmod +x /tmp/vtsmoke-bin/claude");
    api.ptyWrite(p.id, '/tmp/vtsmoke-bin/claude\r');
    const agent = await until(() => p.agent === 'Claude Code' && p.status() === 'working', 8000);
    check('agent on the tab: Claude Code working', agent, { agent: p.agent, status: p.status(), fg: p.fgAll });
    const beforeStop = p.last;
    api.ptyWrite(p.id, '\x03');
    const stopped = await until(() => p.last !== beforeStop && p.last, 6000);
    check('Ctrl+C stops it (exit 130)', stopped?.exit === 130, stopped?.exit);
    check('agent gone after it stops', await until(() => !p.agent, 5000), p.agent);

    // Splits and the bell in a pane you are not looking at.
    ctx().actions.current('split-right');
    const split = await until(() => ctx().terminals.all().length === 2 && ctx().terminals.all()[1].prompts.length > 0, 15000);
    check('split right opens a second shell', split);
    api.ptyWrite(p.id, "sleep 0.5; printf '\\a'\r");
    check('bell in a background pane raises a badge', await until(() => p.status() === 'attention', 6000), p.status());
    ctx().actions.current('close');
    check('close pane returns to one pane', await until(() => ctx().terminals.all().length === 1, 5000));
    ctx().actions.current('focus-left');
    await sleep(300);

    // The browser panel, against a local site whose sign-in ends on the dashboard.
    const port = await api.smokeServer();
    const settle = (url: string, title: string) => until(async () => {
      const b = await api.smokeBrowser();
      return b && b.url === url && b.title === title && !b.loading && b;
    }, 15000);
    await run(`vt open http://127.0.0.1:${port}/app/payments`);
    let b = await settle(`http://127.0.0.1:${port}/app/payments`, 'ok payments');
    check('vt open + same-origin sign-in comes back to the page', b, b ?? (await api.smokeBrowser()));
    await run(`vt open http://localhost:${port}/app/web`);
    b = await settle(`http://localhost:${port}/app/web`, 'ok web');
    check('cross-origin sign-in (SSO) comes back to the page', b, b ?? (await api.smokeBrowser()));

    // Environment links and the deploy offer.
    ctx().saveSettings({
      environments: { list: [{ name: 'staging' }, { name: 'prod' }], components: [{ name: 'payments' }], links: [{ name: 'App', url: `http://127.0.0.1:${port}/app/{component}?env={env}` }], deployCommands: ['echo deploy'], afterDeploy: 'ask' },
    });
    await sleep(500);
    await run('vt env staging payments');
    b = await settle(`http://127.0.0.1:${port}/app/payments?env=staging`, 'ok payments');
    check('vt env opens the expanded link', b, b ?? (await api.smokeBrowser()));
    await run('echo deploy prod payments');
    const offer = await until(() => ctx().getDeployOffer(), 4000);
    check('deploy command offers prod · payments links', offer?.env === 'prod' && offer.component === 'payments' && offer.links.length === 1, offer);
    await run("printf '\\033]7701;vt;wrongkey;b3BlbgpodHRwOi8vZXZpbC5leGFtcGxlCg==\\a'");
    await sleep(400);
    const after = await api.smokeBrowser();
    check('vt sequence without the shell key is ignored', screen(p).includes("ignored a command without this shell's key") && !after?.url.includes('evil'), after?.url);
    check('activity lists every command', ctx().getActivity().length >= 12 && ctx().getActivity().some((a) => a.text === 'false' && a.exit === 1), ctx().getActivity().length);

    if (api.smokeInbox) check('dev inbox panel has cards', await until(() => ctx().inboxRef.current.cards.size > 0, 20000), ctx().inboxRef.current.cards.size);

    // Looks: panels, themes and fun modes, each with a screenshot.
    await run('clear; ls -G / ; git -C /tmp/vtsmoke-repo status --short');
    ctx().setSide('browser');
    await sleep(600);
    await api.smokeShot('browser');
    ctx().setSide(api.smokeInbox ? 'inbox' : 'activity');
    await sleep(600);
    await api.smokeShot('viper');
    ctx().setSide('envs');
    await sleep(400);
    await api.smokeShot('envs');
    ctx().saveSettings({ theme: 'daylight' });
    await sleep(700);
    await api.smokeShot('daylight');
    ctx().saveSettings({ theme: 'matrix' });
    ctx().setFx({ matrix: true });
    await sleep(1500);
    await api.smokeShot('matrix');
    check('matrix rain draws', document.querySelector('[data-fx=matrix]'));
    ctx().setFx({ snow: true });
    ctx().saveSettings({ theme: 'viper' });
    await sleep(1200);
    await api.smokeShot('snow');
    check('snow falls', document.querySelector('[data-fx=snow]'));
    ctx().setFx({});
    ctx().setGame('quiz');
    await sleep(400);
    check('quiz opens', document.querySelector('[data-fun=quiz]'));
    await api.smokeShot('quiz');
    ctx().setGame('snake');
    await sleep(900);
    check('snake game opens', document.querySelector('[data-fun=snake]'));
    await api.smokeShot('snake');
    ctx().setGame('sprint');
    await sleep(300);
    check('type sprint opens', document.querySelector('[data-fun=sprint]'));
    ctx().setGame(undefined);
  } catch (err) {
    check('no crash', false, String(err));
  }
  api.smokeResult({ ok: checks.every((c) => c.ok), passed: checks.filter((c) => c.ok).length, total: checks.length, seconds: Math.round((Date.now() - t0) / 1000), checks });
}
