import type { Dispatch, SetStateAction } from 'react';
import type { TopicId } from '../shared/quiz.js';
import eyeIcon from './assets/eye.png';
import viperArt from './assets/viper.png';
import { skillInstallCommand } from '../shared/tabs.js';
import { applyProfile, parseProfile } from '../shared/profiles.js';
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
  openQuiz: (topic?: TopicId) => void;
  setPalette: Dispatch<SetStateAction<'commands' | 'history' | 'agents' | 'goto' | undefined>>;
  getAgents: () => string[];
  nextAttention: () => void;
  copyOutput: () => void;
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
const tabTitle = () => {
  const el = document.querySelector('.tab.active');
  return { title: el?.getAttribute('data-tab-title') ?? '', detail: el?.querySelector('.tab-detail')?.textContent ?? '' };
};
const clickButton = (text: string, scope = document.body) => [...scope.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)?.click();
const typeInto = (input: HTMLInputElement | null, value: string) => {
  if (!input) return;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
};
const screen = (p: TermPane) => {
  const buf = p.term.buffer.active;
  const lines: string[] = [];
  for (let i = 0; i < buf.length; i++) lines.push(buf.getLine(i)?.translateToString(true) ?? '');
  return lines.join('\n');
};

/**
 * VIPERTERM_DEMO=gif: frames for the animated README and portfolio demo (gif-00001.png …, with times in
 * frames.json). Same throwaway HOME as the screenshot demo, with a few history lines for the suggestions.
 */
async function runGifDemo(ctx: () => SmokeCtx): Promise<void> {
  const t0 = Date.now();
  const first = await until(() => ctx().terminals.all()[0], 10000);
  if (!first || !(await until(() => first.prompts.length > 0, 20000))) return api.smokeResult({ ok: false, demo: true });
  clickButton('Not now');
  const write = (p: TermPane, s: string) => api.ptyWrite(p.id, s);
  write(first, 'mkdir -p ~/src && cd ~/src && rm -rf payments-api && git init -q -b main payments-api && cd payments-api && touch README.md && git add . && git -c user.name=Demo -c user.email=demo@example.com commit -qm "Add refund endpoint" && git switch -qc feat/refund-idempotency && touch RefundService.java && clear\r');
  await until(() => first.git.branch === 'feat/refund-idempotency', 8000);
  await sleep(1200);

  const frames: { file: string; t: number }[] = [];
  let recording = true;
  const recorder = (async () => {
    while (recording) {
      const file = `gif-${String(frames.length + 1).padStart(5, '0')}`;
      const t = Date.now();
      await api.smokeShot(file);
      frames.push({ file: `${file}.png`, t });
      await sleep(40);
    }
  })();
  const typeSlow = async (p: TermPane, text: string, ms = 110) => {
    for (const ch of text) {
      write(p, ch);
      await sleep(ms);
    }
  };
  await sleep(700);
  // 1. A suggestion from history: type "git sta", → accepts "git status -sb".
  await typeSlow(first, 'git sta');
  await sleep(1300);
  write(first, '\x1b[C');
  await sleep(700);
  write(first, '\r');
  await sleep(1500);
  // 2. A typo: "gti log" asks to correct it to git.
  await typeSlow(first, 'gti log --oneline');
  await sleep(500);
  write(first, '\r');
  await sleep(1500);
  write(first, 'y');
  await sleep(1800);
  // 3. The inbox panel with Dev Inbox's synthetic cards.
  ctx().setSide('inbox');
  await until(() => ctx().inboxRef.current.cards.size > 0, 15000);
  await sleep(2600);
  // 4. An agent in a split: the tab says what it works on.
  ctx().setSide(undefined);
  ctx().actions.current('split-right');
  const second = await until(() => ctx().terminals.all()[1]?.prompts.length && ctx().terminals.all()[1], 15000);
  if (second) {
    await sleep(500);
    await typeSlow(second, 'claude', 90);
    write(second, '\r');
    await until(() => second.agent === 'Claude Code', 8000);
  }
  await sleep(2600);
  // 5. Focus mode: a 25-minute block with music and notifications held.
  (document.querySelector('[data-focus-button]') as HTMLElement | null)?.click();
  await sleep(1300);
  (document.querySelector('[data-focus-start="25"]') as HTMLElement | null)?.click();
  await sleep(2600);
  recording = false;
  await recorder;
  (document.querySelector('[data-focus-stop]') as HTMLElement | null)?.click();
  api.smokeResult({ ok: true, demo: true, gif: frames, passed: 0, total: 0, seconds: Math.round((Date.now() - t0) / 1000), checks: [] });
}

/**
 * VIPERTERM_DEMO=promo: frames for the portfolio trailer (promo-00001.png …, times in result.json). The app
 * plays the trailer itself: the viper's eye opens out of the dark, the viper strikes with the title, the window
 * zooms in, an agent works and then needs you (Vipi's eyes burn), a failing test passes (the celebration), a build
 * ends in another tab, all tabs on one screen, a picture, the load widget, vt matrix and vt snow, the viper's
 * lesson and an end card. It needs stand-ins in ~/bin (claude, npm, mvnw-demo) and ~/viper.png.
 * Run it with a throwaway HOME (see README → Development), --force-device-scale-factor=1 for more frames.
 */
async function runPromoDemo(ctx: () => SmokeCtx): Promise<void> {
  const t0 = Date.now();
  const first = await until(() => ctx().terminals.all()[0], 10000);
  if (!first || !(await until(() => first.prompts.length > 0, 20000))) return api.smokeResult({ ok: false, demo: true });
  clickButton('Not now');
  const write = (p: TermPane, text: string) => api.ptyWrite(p.id, text);
  write(first, 'mkdir -p ~/src && cd ~/src && rm -rf payments-api && git init -q -b main payments-api && cd payments-api && touch README.md && git add . && git -c user.name=Demo -c user.email=demo@example.com commit -qm "Add refund endpoint" && git switch -qc feat/refund-idempotency && touch RefundService.java RefundServiceTest.java && cp ~/bin/mvnw-demo ./mvnw && rm -f ~/.mvnw-ran\r');
  await until(() => first.git.branch === 'feat/refund-idempotency', 8000);
  // The status line shows the last command: make it a plain one, then clear the screen with Ctrl+L.
  write(first, 'git status -s\r');
  await sleep(800);
  write(first, '\x0c');

  const style = document.createElement('style');
  style.textContent = `
    html, body { background: #000 !important; }
    #root { transform-origin: 50% 50%; transition: transform 1.5s cubic-bezier(.2,.75,.1,1), opacity .9s ease, filter 1s ease, border-radius 1.5s ease;
            border-radius: 18px; overflow: hidden; box-shadow: 0 40px 120px rgba(0,0,0,.8), 0 0 0 1px rgba(120,220,150,.22), 0 0 80px rgba(61,220,132,.18); }
    #root.p-small { transform: scale(.6) rotateX(8deg); }
    #root.p-hidden { opacity: 0; }
    #root.p-full { border-radius: 0; box-shadow: none; }
    #root.p-dim { filter: blur(8px) brightness(.25); transform: scale(.92); }
    .p-stage { position: fixed; inset: 0; z-index: 99990; pointer-events: none; display: grid; place-items: center;
               font-family: -apple-system, 'SF Pro Display', system-ui, sans-serif; color: #e9f5ec; }
    .p-bg { position: fixed; inset: 0; z-index: -1; background: radial-gradient(90% 70% at 50% 45%, #0f2a18 0%, #050c07 55%, #000 100%); opacity: 0; transition: opacity 1.2s; }
    .p-bg.on { opacity: 1; }
    .p-eye { position: absolute; width: 360px; height: 360px; opacity: 0; transform: scale(.7); filter: brightness(.2) blur(6px);
             transition: opacity 1.4s ease, transform 2.2s cubic-bezier(.2,.7,.1,1), filter 1.6s ease; }
    .p-eye.on { opacity: 1; transform: scale(1); filter: brightness(1) blur(0) drop-shadow(0 0 60px #e0222f88); }
    .p-eye.away { opacity: 0; transform: scale(3.2); filter: blur(10px) brightness(1.4); transition: opacity .7s ease, transform .8s cubic-bezier(.6,0,.8,.4), filter .8s; }
    .p-eye img { width: 100%; height: 100%; }
    .p-cursor { position: absolute; left: 50.2%; top: 31.5%; width: 4.4%; height: 36%; transform: translateX(-50%) rotate(0deg); border-radius: 4px;
                background: #3dff7a; box-shadow: 0 0 22px #3dff7a, 0 0 50px #3dff7a99; opacity: 0; }
    .p-eye.on .p-cursor { animation: p-blink 1s steps(1) .9s infinite; }
    @keyframes p-blink { 0% { opacity: .85; } 50% { opacity: 0; } }
    .p-viper { position: absolute; width: 420px; height: 420px; opacity: 0; }
    .p-viper.strike { animation: p-strike 2.6s cubic-bezier(.2,.9,.25,1) forwards; }
    @keyframes p-strike { 0% { opacity: 0; transform: translateY(300px) scale(.2); filter: blur(12px); }
      14% { opacity: 1; transform: translateY(-24px) scale(1.15); filter: blur(0) drop-shadow(0 0 50px #3ddc84cc); }
      24% { transform: translateY(0) scale(1); filter: drop-shadow(0 0 40px #3ddc84aa); }
      100% { opacity: 1; transform: translateY(-40px) scale(.62); filter: drop-shadow(0 0 30px #3ddc8488); } }
    .p-wave { position: absolute; width: 40px; height: 40px; border-radius: 50%; border: 3px solid #7dffa4; box-shadow: 0 0 30px #3ddc84; opacity: 0; }
    .p-wave.go { animation: p-wave 1.3s cubic-bezier(.1,.6,.3,1) forwards; }
    .p-wave.red { border-color: #ff4a55; box-shadow: 0 0 30px #e0222f; }
    @keyframes p-wave { 0% { opacity: 1; transform: scale(1); } 100% { opacity: 0; transform: scale(34); } }
    .p-title { position: absolute; top: 58%; text-align: center; opacity: 0; transform: translateY(16px); transition: opacity .9s ease, transform .9s ease; }
    .p-title.on { opacity: 1; transform: none; }
    .p-title h1 { margin: 0; font-size: 92px; font-weight: 850; letter-spacing: -2px; line-height: 1;
                  background: linear-gradient(90deg, #a8ffc4, #2fd46b 45%, #ff4a55); -webkit-background-clip: text; color: transparent;
                  filter: drop-shadow(0 6px 30px #3ddc8455); }
    .p-title p { margin: 14px 0 0; font-size: 26px; color: #c3dccb; font-weight: 500; }
    .p-title .url { display: inline-block; margin-top: 18px; font: 600 22px 'SF Mono', Menlo, monospace; color: #7dffa4; padding: 9px 18px;
                    border: 1px solid rgba(125,255,164,.4); border-radius: 12px; background: rgba(6,20,11,.8); }
    .p-title .small { font-size: 18px; color: #7fa68a; margin-top: 10px; }
    .p-cap { position: fixed; left: 50%; bottom: 52px; z-index: 99998; pointer-events: none; opacity: 0; transform: translate(-50%, 16px) scale(.98);
             transition: opacity .45s ease, transform .45s cubic-bezier(.2,.8,.2,1); padding: 14px 28px; border-radius: 16px; white-space: nowrap;
             font: 700 27px -apple-system, system-ui, sans-serif; letter-spacing: -.2px; color: #f1fff5; background: rgba(4,14,8,.9);
             border: 1px solid rgba(125,255,164,.45); box-shadow: 0 14px 50px rgba(0,0,0,.6), 0 0 30px rgba(61,220,132,.18); }
    .p-cap.on { opacity: 1; transform: translate(-50%, 0) scale(1); }
    .p-cap.red { border-color: rgba(255,90,95,.6); box-shadow: 0 14px 50px rgba(0,0,0,.6), 0 0 30px rgba(224,34,47,.3); }
    .p-cap kbd, .p-cap code { font: 700 24px 'SF Mono', Menlo, monospace; color: #7dffa4; }
    .p-cap.red b { color: #ff6a70; }
  `;
  document.head.appendChild(style);
  const root = document.getElementById('root')!;
  root.classList.add('p-small', 'p-hidden');
  const stage = document.createElement('div');
  stage.className = 'p-stage';
  stage.innerHTML = `<div class="p-bg"></div><div class="p-eye"><img src="${eyeIcon}" alt=""><i class="p-cursor"></i></div>
    <div class="p-wave"></div><div class="p-wave red"></div><img class="p-viper" src="${viperArt}" alt="">
    <div class="p-title"><h1>ViperTerm</h1><p>The terminal that knows which agent needs you</p></div>`;
  document.body.appendChild(stage);
  const $ = (sel: string) => stage.querySelector(sel) as HTMLElement;
  const cap = document.createElement('div');
  cap.className = 'p-cap';
  document.body.appendChild(cap);
  const caption = async (html?: string, red = false) => {
    cap.classList.remove('on');
    if (!html) return;
    await sleep(300);
    cap.innerHTML = html;
    cap.classList.toggle('red', red);
    cap.classList.add('on');
  };
  const typeSlow = async (p: TermPane, text: string, ms = 60) => {
    for (const ch of text) {
      write(p, ch);
      await sleep(ms);
    }
  };
  const run = async (p: TermPane, text: string, ms = 60) => {
    await typeSlow(p, text, ms);
    await sleep(200);
    write(p, '\r');
  };
  await sleep(1200);

  const frames: { file: string; t: number }[] = [];
  let recording = true;
  const recorder = (async () => {
    while (recording) {
      const file = `promo-${String(frames.length + 1).padStart(5, '0')}`;
      const t = Date.now();
      await api.smokeShot(file);
      frames.push({ file: `${file}.png`, t });
      await sleep(25);
    }
  })();

  // 1. The eye opens out of the dark; its pupil is a blinking cursor.
  await sleep(400);
  $('.p-bg').classList.add('on');
  $('.p-eye').classList.add('on');
  await sleep(2700);
  // 2. The eye rushes at you, the viper strikes, the title.
  $('.p-eye').classList.replace('on', 'away');
  await sleep(350);
  $('.p-viper').classList.add('strike');
  await sleep(320);
  $('.p-wave').classList.add('go');
  setTimeout(() => $('.p-wave.red').classList.add('go'), 220);
  await sleep(900);
  $('.p-title').classList.add('on');
  await sleep(2300);
  // 3. Into the app.
  $('.p-title').classList.remove('on');
  $('.p-viper').style.transition = 'opacity .8s';
  $('.p-viper').style.opacity = '0';
  $('.p-viper').classList.remove('strike');
  root.classList.remove('p-hidden');
  await sleep(1000);
  $('.p-bg').classList.remove('on');
  root.classList.remove('p-small');
  root.classList.add('p-full');
  await sleep(1500);
  first.focus();
  first.seen();

  const vipi = () => document.querySelector('[data-vipi]') as HTMLElement | null;
  /** Close in on a place of the window; without one, back to the whole window. */
  const closeIn = (e?: Element | null, scale = 4.4, y = 0.58) => {
    const r = e?.getBoundingClientRect();
    if (!r) return void (root.style.transform = '');
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    root.style.transformOrigin = `${cx}px ${cy}px`;
    root.style.transform = `translate(${innerWidth / 2 - cx}px, ${innerHeight * y - cy}px) scale(${scale})`;
  };
  const openTab = async () => {
    const n = ctx().terminals.all().length;
    ctx().actions.current('new-tab');
    return (await until(() => ctx().terminals.all().length > n && ctx().terminals.all().at(-1)!.prompts.length > 0 && ctx().terminals.all().at(-1), 15000)) || undefined;
  };

  // 4. An agent works in its own tab: a hollow mark.
  await caption('Your coding agent works in its own tab…');
  const agent = await openTab();
  if (agent) {
    await run(agent, 'claude', 70);
    await until(() => agent.agent === 'Claude Code', 8000);
    await sleep(1000);
    ctx().actions.current('tab-1');
    // 5. It needs you: the mark turns yellow and Vipi's eyes burn.
    await until(() => agent.status() === 'attention', 9000);
    await caption('…and the second it <b>needs you</b>, the viper\u2019s eyes burn', true);
    await sleep(900);
    closeIn(vipi());
    await sleep(2500);
    closeIn();
    await sleep(1300);
    await caption('One click takes you there');
    await sleep(700);
    vipi()?.click();
    await sleep(1100);
    write(agent, 'y\r');
    await sleep(700);
    ctx().actions.current('tab-1');
  }

  // 6. A failing test, then the fix passes: the viper strikes.
  await sleep(200);
  first.focus();
  await caption('Tests fail…', true);
  await run(first, './mvnw test', 45);
  await until(() => first.last?.text?.includes('mvnw') && first.last.exit === 1, 8000);
  await sleep(900);
  await caption('…you fix it…');
  await run(first, './mvnw test', 45);
  await until(() => document.querySelector('[data-celebrate]'), 8000);
  await caption();
  await sleep(3300);

  // 7. Something ends in another tab: Vipi turns red and says what.
  const build = await openTab();
  if (build) {
    await run(build, 'npm run build', 45);
    await sleep(300);
    ctx().actions.current('tab-1');
    await caption('A build ends in another tab? Vipi tells you', true);
    await until(() => vipi()?.dataset.vipi === 'finished', 9000);
    await sleep(500);
    closeIn(vipi(), 3, 0.6);
    await sleep(2200);
    closeIn();
    await sleep(1200);
    vipi()?.click();
    await sleep(700);
    first.seen();
  }

  // 8. All tabs on one screen, and one tile dragged onto another.
  const log = await openTab();
  if (log) write(log, 'clear; git log --stat --oneline\r');
  const dev = await openTab();
  if (dev) write(dev, 'clear; npm run dev\r');
  await sleep(500);
  ctx().actions.current('tab-1');
  await caption('<kbd>⌥⌘G</kbd> all your tabs on one screen');
  await sleep(500);
  ctx().actions.current('toggle-board');
  await sleep(300);
  // All of them are on the screen now: no news for Vipi.
  for (const p of ctx().terminals.all()) p.seen();
  await sleep(2300);
  await caption('Drag them where you want');
  const tiles = [...document.querySelectorAll<HTMLElement>('.tab-body.tile')];
  const head = tiles[0]?.querySelector('.tile-head')?.getBoundingClientRect();
  const target = tiles.at(-1)?.getBoundingClientRect();
  if (head && target) {
    const from = { clientX: head.left + 60, clientY: head.top + head.height / 2 };
    const fire = (type: string, on: EventTarget, at: { clientX: number; clientY: number }) => on.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, ...at }));
    const at = (k: number) => ({ clientX: from.clientX + (target.left + target.width / 2 - from.clientX) * k, clientY: from.clientY + (target.top + target.height / 2 - from.clientY) * k });
    fire('pointerdown', tiles[0].querySelector('.tile-head')!, from);
    for (let i = 1; i <= 24; i++) {
      fire('pointermove', window, at(0.5 - Math.cos((Math.PI * i) / 24) / 2));
      await sleep(50);
    }
    await sleep(500);
    fire('pointerup', window, at(1));
  }
  await sleep(1900);
  ctx().actions.current('tab-1');
  ctx().actions.current('toggle-board');
  await sleep(300);

  // 9. A picture over the terminal, then the load widget.
  first.focus();
  await caption('<kbd>⌘</kbd>+click a picture\u2019s path, or <code>vt show</code>');
  await run(first, 'vt show ~/viper.png', 50);
  await until(() => document.querySelector('[data-picture=shown]'), 4000);
  await sleep(2100);
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  await caption('CPU and memory, when it gets heavy');
  ctx().saveSettings({ monitor: 'always' });
  const widget = await until(() => /\d%/.test(document.querySelector('[data-load=CPU] b')?.textContent ?? '') && document.querySelector('[data-load-widget]'), 6000);
  await sleep(900);
  if (widget) closeIn(widget, 2.4, 0.42);
  await sleep(2400);
  closeIn();
  await sleep(1000);
  ctx().saveSettings({ monitor: 'off' });

  // 10. vt matrix with the Matrix theme, vt snow.
  await caption('And between builds: <code>vt matrix</code>');
  ctx().saveSettings({ theme: 'matrix' });
  ctx().setFx({ matrix: true });
  await sleep(2300);
  ctx().setFx({ snow: true });
  ctx().saveSettings({ theme: 'graphite' });
  await caption('<code>vt snow</code>');
  await sleep(1500);
  ctx().setFx({});

  // 11. Seven clicks on Vipi: the big viper and its lesson.
  await caption('Seven clicks on Vipi…');
  await sleep(700);
  for (let i = 0; i < 7; i++) {
    vipi()?.click();
    await sleep(130);
  }
  await caption();
  await sleep(4600);

  // 12. End card: the eye, the title, the download.
  root.classList.add('p-dim');
  $('.p-eye').className = 'p-eye';
  $('.p-eye').style.top = '17%';
  $('.p-eye').style.width = $('.p-eye').style.height = '230px';
  $('.p-title').innerHTML = '<h1>ViperTerm 1.1</h1><p>Your agents and your shell in one window</p><p class="small">Free · macOS and Linux</p><div class="url">github.com/nokibuzz/viperterm</div>';
  $('.p-title').style.top = '48%';
  await sleep(100);
  $('.p-eye').classList.add('on');
  await sleep(400);
  $('.p-title').classList.add('on');
  await sleep(4200);
  recording = false;
  await recorder;
  api.smokeResult({ ok: true, demo: true, gif: frames, passed: 0, total: 0, seconds: Math.round((Date.now() - t0) / 1000), checks: [] });
}

/**
 * VIPERTERM_DEMO: a demo scene for README and portfolio screenshots. Run it with a throwaway HOME that has a
 * plain prompt and a stand-in `claude` script (see README → Development), so no real name or host shows.
 */
async function runDemo(ctx: () => SmokeCtx): Promise<void> {
  const t0 = Date.now();
  const type = (p: TermPane, cmd: string) => api.ptyWrite(p.id, `${cmd}\r`);
  const first = await until(() => ctx().terminals.all()[0], 10000);
  if (!first || !(await until(() => first.prompts.length > 0, 20000))) return api.smokeResult({ ok: false, demo: true });
  clickButton('Not now');
  type(first, 'mkdir -p ~/src && cd ~/src && rm -rf payments-api web-app && git init -q -b main payments-api && git init -q -b main web-app && cd payments-api && touch README.md && git add . && git -c user.name=Demo -c user.email=demo@example.com commit -qm init && git switch -qc feat/refund-idempotency && touch RefundService.java RefundServiceTest.java && clear');
  await until(() => first.git.branch === 'feat/refund-idempotency', 8000);
  type(first, 'claude');
  await until(() => first.agent === 'Claude Code', 8000);
  ctx().actions.current('split-right');
  const second = await until(() => ctx().terminals.all()[1]?.prompts.length && ctx().terminals.all()[1], 15000);
  if (second) type(second, 'clear && git status -sb && ./mvnw -q test -Dtest=RefundServiceTest 2>/dev/null || echo "Tests run: 12, Failures: 0, Errors: 0"');
  await sleep(800);
  ctx().actions.current('new-tab');
  const third = await until(() => ctx().terminals.all()[2]?.prompts.length && ctx().terminals.all()[2], 15000);
  if (third) {
    type(third, 'cd ../web-app && clear');
    await until(() => third.cwd?.endsWith('web-app'), 5000);
    type(third, 'npm run dev');
  }
  await sleep(800);
  ctx().actions.current('new-tab');
  const fourth = await until(() => ctx().terminals.all()[3]?.prompts.length && ctx().terminals.all()[3], 15000);
  if (fourth) type(fourth, 'cd ~/src/web-app && clear');
  await sleep(800);
  ctx().actions.current('tab-1');
  await sleep(300);
  ctx().actions.current('focus-left');
  ctx().setSide('inbox');
  await until(() => ctx().inboxRef.current.cards.size > 0, 20000);
  await sleep(2500);
  await api.smokeShot('demo');
  ctx().setSide('envs');
  await sleep(800);
  await api.smokeShot('demo-envs');
  ctx().setSide('links');
  await sleep(800);
  await api.smokeShot('demo-links');
  ctx().setSide('guide');
  await sleep(1200);
  await api.smokeShot('demo-guide');
  ctx().openQuiz('spring');
  await sleep(600);
  await api.smokeShot('demo-quiz');
  ctx().setGame(undefined);
  const box = (sel: string) => [...document.querySelectorAll(sel)].map((e) => { const r = e.getBoundingClientRect(); return [e.className, Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; });
  api.smokeResult({ ok: true, demo: true, layout: { split: box('.tab-body:not([style*=none]) .split, .tab-body:not([style*=none]) .split-child, .tab-body:not([style*=none]) .pane, .tab-body:not([style*=none]) .pane-term, .tab-body:not([style*=none]) .xterm') }, passed: 0, total: 0, seconds: Math.round((Date.now() - t0) / 1000), checks: [] });
}

/** Tabs on one screen, Vipi's news from another tab, its lesson, the picture view and the load widget. */
async function runTileChecks(ctx: () => SmokeCtx, p: TermPane, check: (name: string, ok: unknown, detail?: unknown) => void): Promise<void> {
  const tabs = () => ctx().getTabs();
  const act = (a: MenuAction) => ctx().actions.current(a);
  const start = tabs().length;
  const mood = () => document.querySelector('[data-vipi]')?.getAttribute('data-vipi');
  const open = async () => {
    const n = ctx().terminals.all().length;
    act('new-tab');
    return until(() => ctx().terminals.all().length > n && ctx().terminals.all().at(-1)!.prompts.length > 0 && ctx().terminals.all().at(-1), 15000);
  };
  const tiles = () => [...document.querySelectorAll<HTMLElement>('.tab-body.tile')];
  const box = (e: Element) => e.getBoundingClientRect();
  const tileOf = (q: TermPane) => q.el.closest<HTMLElement>('.tab-body')!;
  const drag = async (from: Element, to: { x: number; y: number }, shot?: string) => {
    const r = box(from);
    const at = { clientX: r.left + 40, clientY: r.top + r.height / 2 };
    const fire = (type: string, target: EventTarget, xy: { clientX: number; clientY: number }) => target.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, ...xy }));
    fire('pointerdown', from, at);
    from.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, ...at }));
    await sleep(60);
    for (let i = 1; i <= 4; i++) {
      fire('pointermove', window, { clientX: at.clientX + ((to.x - at.clientX) * i) / 4, clientY: at.clientY + ((to.y - at.clientY) * i) / 4 });
      await sleep(60);
    }
    if (shot) await api.smokeShot(shot);
    fire('pointerup', window, { clientX: to.x, clientY: to.y });
    await sleep(250);
  };

  const second = (await open())!;
  const colsAlone = second.term.cols;
  // A tab dragged from the list goes beside the one on the screen.
  act('tab-1');
  await sleep(200);
  const area = box(document.querySelector('.workspace')!);
  await drag(document.querySelectorAll('.tab')[start], { x: area.right - 30, y: area.top + area.height / 2 }, 'tiles-drop');
  check('a tab dragged from the list shows beside the current one', tiles().length === 2 && box(tileOf(second)).left > box(tileOf(p)).left + 50, tiles().length);
  check('both terminals fit their tiles', await until(() => second.term.cols < colsAlone * 0.6, 3000), { colsAlone, cols: second.term.cols });
  const third = (await open())!;
  check('a new tab joins the screen', await until(() => tiles().length === 3, 2000), tiles().length);
  act('toggle-board');
  check('⌥⌘G goes back to one tab at a time', await until(() => !tiles().length && [...document.querySelectorAll<HTMLElement>('.tab-body')].filter((e) => e.offsetParent).length === 1, 2000));
  const fourth = (await open())!;
  const fifth = (await open())!;
  act('toggle-board');
  check('⌥⌘G shows every tab, also those opened since', await until(() => tiles().length === start + 4, 2000), tiles().length);
  ctx().setPalette('commands');
  const choose = async (label: string) => {
    const item = await until(() => [...document.querySelectorAll('.palette-item .label')].find((e) => e.textContent === label), 2000);
    item?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  };
  await choose('Arrange all tabs: grid');
  await sleep(500);
  for (const [q, cmd] of [[p, 'ls -la /'], [second, 'git -C /tmp/vtsmoke-repo log --oneline 2>/dev/null || date'], [third, 'df -h'], [fourth, 'uptime'], [fifth, 'ps | head']] as const) api.ptyWrite(q.id, `clear; ${cmd}\r`);
  await sleep(1200);
  await api.smokeShot('tiles');
  const overlap = tiles().some((a, i) => tiles().some((b, j) => i < j && box(a).left < box(b).right - 2 && box(b).left < box(a).right - 2 && box(a).top < box(b).bottom - 2 && box(b).top < box(a).bottom - 2));
  check('the grid covers the screen without overlaps', !overlap && Math.abs(tiles().reduce((n, e) => n + box(e).width * box(e).height, 0) / (area.width * area.height) - 1) < 0.02);
  // Middle of a tile: the two swap. A line between tiles resizes them.
  const [a, b] = [box(tileOf(p)), box(tileOf(fifth))];
  await drag(tileOf(p).querySelector('[data-tile-head]')!, { x: b.left + b.width / 2, y: b.top + b.height / 2 });
  check('a tile dropped on the middle of another swaps with it', Math.abs(box(tileOf(p)).left - b.left) < 2 && Math.abs(box(tileOf(fifth)).left - a.left) < 2);
  const lineEl = document.querySelector('[data-tile-line=root]')!;
  const before = box(tileOf(fifth)).height;
  await drag(lineEl, { x: area.left + 60, y: area.top + area.height * 0.7 });
  check('dragging the line between tiles resizes them', box(tileOf(fifth)).height > before * 1.2, { before, after: box(tileOf(fifth)).height });
  fifth.el.closest('.pane')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  check('a click on a tile makes it the current tab', await until(() => tileOf(fifth).classList.contains('current') && fifth.el.contains(document.activeElement), 2000));
  tileOf(fifth).querySelector<HTMLElement>('[data-tile-head] button')?.click();
  check('⤢ shows one tab alone', await until(() => !tiles().length && tileOf(fifth).offsetParent, 2000));

  // Vipi: another tab is done. Red, and a click goes there.
  await until(() => fifth.el.contains(document.activeElement), 2000);
  const goThere = async () => {
    document.querySelector<HTMLElement>('[data-vipi]')?.click();
    return until(() => tileOf(second).offsetParent && mood() !== 'finished', 2000);
  };
  for (const q of ctx().terminals.all()) q.seen();
  await until(() => mood() !== 'finished', 2000);
  api.ptyWrite(second.id, 'clear; sleep 1\r');
  check('Vipi turns red when a command in another tab is done', await until(() => mood() === 'finished', 5000) && document.querySelector('.vipi-bubble')?.textContent?.includes('is done'), [mood(), document.querySelector('.vipi-bubble')?.textContent]);
  await sleep(300);
  await api.smokeShot('vipi-finished');
  check('a click on Vipi goes to that tab', await goThere(), mood());
  act('tab-9');
  await sleep(1400);
  // An agent's turn: output for a while, then silence.
  second.agent = 'Claude Code';
  for (let i = 0; i < 12; i++) {
    second.write('.');
    second.agent = 'Claude Code';
    await sleep(250);
  }
  const keep = setInterval(() => (second.agent = 'Claude Code'), 50);
  check('Vipi turns red when an agent in another tab finishes its turn', await until(() => mood() === 'finished', 7000), mood());
  clearInterval(keep);
  check('the next news shows right after a click', await goThere(), mood());
  act('tab-9');
  await sleep(1500);
  const resting = mood() === 'content';
  for (let i = 0; i < 7; i++) {
    document.querySelector<HTMLElement>('[data-vipi]')?.click();
    await sleep(120);
  }
  check('seven clicks on Vipi bring the viper and a lesson', await until(() => (document.querySelector('[data-celebrate=lesson] .celebrate-title')?.textContent?.length ?? 0) > 20, 2000));
  await sleep(1900);
  await api.smokeShot('lesson');
  check('the seven clicks start no rest', mood() !== 'yum' && (mood() === 'content') === resting, mood());
  await until(() => !document.querySelector('[data-celebrate]'), 9000);

  // Pictures: a path with spaces, as an agent prints it.
  const red = 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAoCAIAAAADnC86AAAALUlEQVR4nO3NMQkAAAwDsPo3vckolED+5JKKzioWi8VisVgsFovFYrFYLB6NH6r1OhvW1o1iAAAAAElFTkSuQmCC';
  api.ptyWrite(fifth.id, `clear; mkdir -p "/tmp/vtsmoke pics"; echo ${red} | base64 -d > "/tmp/vtsmoke pics/My photo 1.png"; echo "Saved to /tmp/vtsmoke pics/My photo 1.png"\r`);
  await until(() => /^Saved to/m.test(screen(fifth)), 4000);
  await sleep(300);
  const screenEl = fifth.term.element!.querySelector<HTMLElement>('.xterm-screen')!;
  const buf = fifth.term.buffer.active;
  const row = Array.from({ length: fifth.term.rows }, (_, i) => i).find((i) => buf.getLine(buf.viewportY + i)?.translateToString(true).startsWith('Saved to')) ?? 0;
  const s = box(screenEl);
  const at = { bubbles: true, composed: true, button: 0, clientX: s.left + (s.width / fifth.term.cols) * 27.5, clientY: s.top + (s.height / fifth.term.rows) * (row + 0.5), ...(api.platform === 'darwin' ? { metaKey: true } : { ctrlKey: true }) };
  for (const type of ['mousemove', 'mousedown', 'mouseup']) {
    screenEl.dispatchEvent(new MouseEvent(type, at));
    await sleep(200);
  }
  check('⌘+click on a picture path with spaces shows the picture', await until(() => document.querySelector('[data-picture=shown]') && document.querySelector('.picture-card header')?.textContent?.includes('40 × 40'), 4000), document.querySelector('.picture-card')?.textContent);
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  check('Escape closes it and the keyboard is back in the terminal', await until(() => !document.querySelector('[data-picture]') && fifth.el.contains(document.activeElement), 2000));
  const shown = (await api.settings()).monitor;
  ctx().saveSettings({ monitor: 'always' });
  check('the load widget shows CPU, memory and disk', await until(() => ['CPU', 'Memory', 'Disk'].every((n) => /\d%/.test(document.querySelector(`[data-load=${n}] b`)?.textContent ?? '')), 7000), document.querySelector('[data-load-widget]')?.textContent);
  check('the mouse goes through the widget to the terminal', (() => { const w = box(document.querySelector('.load-row')!); return document.elementFromPoint(w.left + 20, w.top + 6)?.closest('.term-host'); })());
  const shot = fifth;
  api.ptyWrite(shot.id, "clear; for i in 1 2 3 4 5 6; do printf '%0.sviper ' {1..40}; echo; done; vt show \"/tmp/vtsmoke pics/none.png\"\r");
  check('vt show explains a missing file', await until(() => screen(shot).includes('no such file'), 3000));
  await api.smokeShot('load-widget');
  ctx().saveSettings({ monitor: 'off' });
  check('the widget can be turned off', await until(() => !document.querySelector('[data-load-widget]'), 2000));
  ctx().saveSettings({ monitor: shown });
  // The tab marks: four shapes, and nothing that moves without end unless you ask for it.
  const [failing, passing, asking] = ctx().terminals.all().filter((q) => q !== shot).slice(-3);
  const markOf = (q: TermPane) => document.querySelectorAll('.tab .dot')[tabs().findIndex((t) => t.active === q.id)];
  api.ptyWrite(failing.id, 'clear; false\r');
  api.ptyWrite(passing.id, 'clear; true\r');
  asking.attention = 'May I run this?';
  api.ptyWrite(shot.id, 'clear; sleep 7\r');
  check('tab marks tell working, done, failed and waiting apart', await until(() => markOf(shot)?.matches('.running') && markOf(failing)?.matches('.failed') && markOf(passing)?.matches('.done') && markOf(asking)?.matches('.attention') && new Set([shot, failing, passing, asking].map((q) => { const s = getComputedStyle(markOf(q)); return [s.backgroundColor, s.boxShadow, s.clipPath].join(); })).size === 4, 4000), [shot, failing, passing, asking].map((q) => markOf(q)?.className));
  await api.smokeShot('tab-marks');
  const endless = () => document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations === Infinity).length;
  check('nothing moves without end by default', endless() === 0, endless());
  ctx().saveSettings({ fullAnimations: true });
  check('full animations bring the pulsing marks back', await until(() => endless() >= 2, 2000), endless());
  ctx().saveSettings({ fullAnimations: false });
  check('and they turn off again', await until(() => endless() === 0, 2000), endless());
  asking.attention = undefined;
  api.ptyWrite(shot.id, '\x03');
  await until(() => shot.status() !== 'running', 3000);
  while (tabs().length > start) {
    const n = tabs().length;
    act('tab-9');
    await sleep(100);
    act('close');
    if (!(await until(() => tabs().length < n, 4000))) break;
  }
  act('tab-1');
  await sleep(300);
}

export async function runSmoke(ctx: () => SmokeCtx): Promise<void> {
  // The demo scenes show the Inbox, which is off until you turn it on.
  if (api.smokeDemo && !['tiles', 'promo'].includes(api.smokeDemoKind ?? '')) ctx().saveSettings({ devInbox: { ...(await api.settings()).devInbox, enabled: true } });
  if (api.smokeDemo && api.smokeDemoKind !== 'tiles') return api.smokeDemoKind === 'gif' ? runGifDemo(ctx) : api.smokeDemoKind === 'promo' ? runPromoDemo(ctx) : runDemo(ctx);
  const checks: { name: string; ok: boolean; detail?: unknown }[] = [];
  const check = (name: string, ok: unknown, detail?: unknown) => checks.push({ name, ok: !!ok, detail });
  const t0 = Date.now();
  // A dialog nobody can answer would stop the run: record it and say yes.
  const confirms: string[] = [];
  window.confirm = (m) => (confirms.push(String(m)), true);
  try {
    const first = await until(() => ctx().terminals.all()[0], 10000);
    if (!first) throw new Error('no pane');
    const p = first;
    check('shell starts and shows a prompt', await until(() => p.prompts.length > 0, 20000), { ms: Date.now() - t0 });
    check('shell integration is active', p.integration);
    if (api.smokeDemoKind === 'tiles') {
      // VIPERTERM_DEMO=tiles: only the checks of tabs on one screen, Vipi, pictures and the load widget.
      clickButton('Not now');
      await runTileChecks(ctx, p, check);
      return api.smokeResult({ ok: checks.every((c) => c.ok), passed: checks.filter((c) => c.ok).length, total: checks.length, seconds: Math.round((Date.now() - t0) / 1000), checks });
    }
    if (!api.smokeInbox) check('Dev Inbox is off until you turn it on', !(await api.settings()).devInbox.enabled && !document.querySelector('button[title^="Inbox"]'));
    ctx().saveSettings({ devInbox: { ...(await api.settings()).devInbox, enabled: true } });

    // The first-install tour: every step, the tab choice, then Skip. After it, the news and the update button.
    const tourStep = () => document.querySelector('[data-welcome=tour]')?.getAttribute('data-step');
    const next = () => document.querySelector<HTMLElement>('[data-welcome-next]')?.click();
    check('a first install starts with the tour, tabs on the side', (await until(() => tourStep() === '0', 3000)) && document.querySelector('.tabs-side .tab'));
    await api.smokeShot('tour-1');
    next();
    await until(() => tourStep() === '1', 1000);
    document.querySelector<HTMLElement>('[data-place=top]')?.click();
    check('the tour moves the tabs to the top', await until(() => document.querySelector('.titlebar .tab'), 2000));
    document.querySelector<HTMLElement>('[data-place=side]')?.click();
    await until(() => document.querySelector('.tabs-side .tab'), 2000);
    await api.smokeShot('tour-2');
    next();
    await until(() => tourStep() === '2', 1000);
    await api.smokeShot('tour-3');
    document.querySelector<HTMLElement>('[data-welcome-skip]')?.click();
    check('Skip closes the tour', await until(() => !document.querySelector('[data-welcome]'), 1000));
    ctx().setPalette('commands');
    const newsItem = await until(() => [...document.querySelectorAll('.palette-item .label')].find((e) => e.textContent === 'What’s new in ViperTerm'), 2000);
    newsItem?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    check('the news lists what is new, without the tour', await until(() => document.querySelectorAll('[data-welcome=news] li').length > 0, 2000));
    await api.smokeShot('news');
    clickButton('Got it');
    document.querySelector<HTMLElement>('[data-update]')?.click();
    check('the update button finds a newer version', await until(() => document.querySelector('[data-update=available]')?.textContent?.includes('Update to 99.0.0'), 3000));
    await sleep(200);

    // The skill-pack offer (Speedx): the smoke home has no skills, so it shows; dismiss it for this session.
    const offer0 = await until(() => document.querySelector('[data-skills-command]'), 5000);
    check('skills offer shows the Speedx install command', offer0?.textContent === skillInstallCommand(['nokibuzz/speedx']), offer0?.textContent);
    clickButton('Not now');
    check('skills offer closes on "Not now"', await until(() => !document.querySelector('[data-skills-offer]'), 2000));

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
    // Shell assist: loaded in the shell, and a gray suggestion from history appears as you type (zsh).
    r = await run('echo "assist=[$VIPERTERM_ASSIST_LOADED]"');
    const loaded = [...screen(p).matchAll(/assist=\[([^\]$]*)\]/g)].pop()?.[1] ?? '';
    const bash = /bash$/.test((await api.settings()).shell ?? '');
    if (bash) {
      check('shell assist loads in bash (completion, typo fixes)', loaded === 'completion,autocorrect' || loaded.startsWith('completion,') && /autocorrect/.test(loaded), loaded);
    } else {
      check('shell assist loads (completion, suggestions, typo fixes, colors)', /completion/.test(loaded) && /autosuggest/.test(loaded) && /autocorrect/.test(loaded) && /highlight/.test(loaded), loaded);
      api.ptyWrite(p.id, 'echo vt-smo');
      check('suggestion from history as you type', await until(() => screen(p).trimEnd().endsWith('echo vt-smoke-$((40+2))'), 4000), screen(p).trimEnd().split('\n').slice(-1));
      api.ptyWrite(p.id, '\x15');
      await sleep(300);
    }
    r = await run('cd /tmp && pwd');
    check('cd updates the folder (OSC 7)', /tmp$/.test(p.cwd ?? ''), p.cwd);
    r = await run('ls -la / | head -3');
    check('ls | head', r?.exit === 0 && /total|drwx/.test(screen(p)), r?.exit);
    r = await run("printf 'unicode: čćžšđ ✓ 🐍\\n'");
    check('unicode and emoji render', screen(p).includes('čćžšđ ✓'), r?.exit);
    r = await run('seq 1 30000', 30000);
    const seqMs = r ? (r.end ?? 0) - r.start : -1;
    check('30,000 lines of output', r?.exit === 0 && screen(p).includes('30000'), { ms: seqMs });
    const beforeSleep = p.last;
    api.ptyWrite(p.id, 'sleep 2\r');
    check('tab title shows the running command', await until(() => tabTitle().title === 'sleep 2', 1800), tabTitle());
    r = await until(() => p.last !== beforeSleep && p.last, 8000);
    check('duration measured (sleep 2)', r && (r.end ?? 0) - r.start >= 1900, r && (r.end ?? 0) - r.start);
    r = await run("printf 'line-a\\nline-b\\n'");
    check('last command output can be copied (⌥⌘C)', p.lastCommandOutput() === 'line-a\nline-b', p.lastCommandOutput());
    ctx().copyOutput();
    check('copy output confirms with the line count', await until(() => document.querySelector('[data-toast]')?.textContent === 'Copied 2 lines of output', 2000), document.querySelector('[data-toast]')?.textContent);
    r = await run('git --version');
    check('git runs', r?.exit === 0, r?.exit);
    r = await run('rm -rf /tmp/vtsmoke-repo && git init -q /tmp/vtsmoke-repo && cd /tmp/vtsmoke-repo && touch a.txt b.txt');
    const git = await until(() => p.git.branch && p.git.dirty === 2 && p.git, 6000);
    check('git branch and changed files in the footer', git, p.git);
    check('idle tab title: folder and git branch', await until(() => tabTitle().title === 'vtsmoke-repo' && tabTitle().detail === p.git.branch, 3000), tabTitle());

    // Icons follow the work: the project, the running tool, git, and the eye when nothing is clear.
    const icon = () => document.querySelector('.tab.active [data-tab-icon]')?.getAttribute('data-tab-icon');
    check('a plain git folder has the git icon', await until(() => icon() === 'git', 3000), icon());
    await run(`rm -rf /tmp/vtsmoke-icons && mkdir -p /tmp/vtsmoke-icons/{shop-web,orders-api,notes,bin} && echo '{"dependencies":{"react":"19"}}' > /tmp/vtsmoke-icons/shop-web/package.json && touch /tmp/vtsmoke-icons/orders-api/pom.xml && printf '#!/bin/sh\\nsleep 3\\n' > /tmp/vtsmoke-icons/bin/npm && chmod +x /tmp/vtsmoke-icons/bin/npm`);
    await run('cd /tmp/vtsmoke-icons/shop-web');
    check('a React project has the React icon', await until(() => icon() === 'react', 3000), icon());
    const beforeNpm = p.last;
    api.ptyWrite(p.id, '/tmp/vtsmoke-icons/bin/npm run dev\r');
    check('a running npm command has the npm icon', await until(() => icon() === 'npm', 2800), icon());
    await until(() => p.last !== beforeNpm, 6000);
    check('the React icon comes back after it', await until(() => icon() === 'react', 2000), icon());
    const extra: string[] = [];
    for (const [cmd, want] of [['cd /tmp/vtsmoke-icons/orders-api', 'java'], ['cd /tmp/vtsmoke-icons/notes', 'eye'], ['cd /tmp/vtsmoke-icons/notes; docker --version >/dev/null 2>&1', 'docker']]) {
      const known = new Set(ctx().terminals.all().map((x) => x.id));
      ctx().actions.current('new-tab');
      const q = await until(() => ctx().terminals.all().find((x) => !known.has(x.id) && x.prompts.length > 0), 15000);
      if (!q) break;
      extra.push(q.id);
      api.ptyWrite(q.id, `${cmd}\r`);
      check(`icon: ${want}`, await until(() => icon() === want && q.last, 4000), icon());
    }
    await api.smokeShot('icons-side');
    ctx().actions.current('toggle-tab-bar');
    await until(() => document.querySelector('.titlebar .tab'), 2000);
    await sleep(300);
    await api.smokeShot('icons-top');
    ctx().actions.current('toggle-tab-bar');
    for (const id of [...extra].reverse()) {
      await until(() => !ctx().terminals.get(id)?.busy(), 5000);
      ctx().actions.current('close');
      await sleep(300);
    }
    await until(() => ctx().getTabs().length === 1, 3000);
    await run('cd /tmp/vtsmoke-repo');

    // A fake coding agent: a script named claude that keeps printing.
    // It sets a window title the way Claude Code does (a spinner and the topic).
    await run(`mkdir -p /tmp/vtsmoke-bin && printf '%s\\n' '#!/bin/sh' 'printf "\\033]2;✳ Fix login redirect\\007"' 'while true; do echo thinking; sleep 0.3; done' > /tmp/vtsmoke-bin/claude && chmod +x /tmp/vtsmoke-bin/claude`);
    api.ptyWrite(p.id, '/tmp/vtsmoke-bin/claude\r');
    const agent = await until(() => p.agent === 'Claude Code' && p.status() === 'working', 8000);
    check('agent on the tab: Claude Code working', agent, { agent: p.agent, status: p.status(), fg: p.fgAll });
    check('agent tab title: Claude Code · its topic', await until(() => tabTitle().title === 'Claude Code' && tabTitle().detail === 'Fix login redirect', 3000), tabTitle());
    // Tabs on the side: the agent's icon, your own name, Escape keeps the old one, an empty name goes back to automatic.
    ctx().actions.current('toggle-tab-bar');
    await until(() => document.querySelector('.titlebar .tab.active'), 3000);
    await sleep(500);
    const colsTop = p.term.cols;
    ctx().actions.current('toggle-tab-bar');
    check('⇧⌘B moves the tabs to the side and the terminal refits', await until(() => document.querySelector('.tabs-side .tab.active') && !document.querySelector('.titlebar .tab') && p.term.cols < colsTop, 3000), { colsTop, cols: p.term.cols });
    check('the agent tab gets the Claude icon', await until(() => document.querySelector('.tab.active [data-tab-icon=claude]'), 2000));
    const rename = async (value: string, key: string) => {
      ctx().actions.current('rename-tab');
      const input = await until(() => document.querySelector<HTMLInputElement>('.tab-rename'), 2000);
      await sleep(200);
      const focused = !!input && document.activeElement === input;
      typeInto(input ?? null, value);
      input?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      await until(() => !document.querySelector('.tab-rename'), 2000);
      return focused;
    };
    check('⇧⌘R renames the tab, and the icon stays', (await rename('My backend', 'Enter')) && (await until(() => tabTitle().title === 'My backend' && tabTitle().detail === 'Claude Code' && document.querySelector('.tab.active [data-tab-icon=claude]'), 2000)), tabTitle());
    await api.smokeShot('tabs-side');
    await rename('oops', 'Escape');
    check('Escape keeps the old tab name', tabTitle().title === 'My backend', tabTitle());
    check('the keyboard goes back to the terminal after renaming', await until(() => document.activeElement?.classList.contains('xterm-helper-textarea'), 2000));
    await rename('', 'Enter');
    check('an empty name brings the automatic one back', await until(() => tabTitle().title === 'Claude Code', 2000), tabTitle());
    const beforeStop = p.last;
    api.ptyWrite(p.id, '\x03');
    const stopped = await until(() => p.last !== beforeStop && p.last, 6000);
    check('Ctrl+C stops it (exit 130)', stopped?.exit === 130, stopped?.exit);
    check('agent gone after it stops', await until(() => !p.agent, 5000), p.agent);

    // Real key presses (keydown, keypress, keyup through Chromium): Shift+Enter must send only a line feed
    // (a new line in Claude Code and Codex), Enter only a carriage return. Reads every byte for 0.8 s.
    const keyProbe = (n: number) => `clear; python3 -c "import sys,tty,select,os;tty.setraw(0);b=os.read(0,1);r=select.select([0],[],[],0.8)[0];b+=os.read(0,8) if r else b'';print('KEY${n}',repr(b))"\r`;
    const pressed = async (n: number, mods: ('shift' | 'alt' | 'control' | 'meta')[]) => {
      api.ptyWrite(p.id, keyProbe(n));
      await sleep(1200);
      p.term.focus();
      await api.smokeKey('Enter', mods);
      await until(() => screen(p).includes(`KEY${n} `), 4000);
      const line = screen(p).split('\n').find((l) => l.includes(`KEY${n} `)) ?? '';
      await until(() => p.prompts.length > 0 && !p.current, 3000);
      return line.trim();
    };
    const shiftEnter = await pressed(1, ['shift']);
    check('Shift+Enter (real key press) sends only a line feed', shiftEnter.endsWith("b'\\n'"), shiftEnter);
    const enter = await pressed(2, []);
    check('Enter (real key press) sends only a carriage return', enter.endsWith("b'\\r'"), enter);

    // Dropping a folder from Finder types its escaped path at the cursor (an agent then attaches it).
    api.ptyWrite(p.id, `clear; python3 -c "import sys,tty,select,os;tty.setraw(0);b=os.read(0,64);r=select.select([0],[],[],0.8)[0];b+=os.read(0,64) if r else b'';print('DROP',repr(b))"\r`);
    await sleep(1200);
    const dt = new DataTransfer();
    dt.setData('text/uri-list', 'file:///tmp/vtsmoke%20drop/retest%20(1)');
    p.el.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
    const highlighted = p.el.classList.contains('drop-target');
    p.el.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    await until(() => screen(p).includes('DROP '), 4000);
    const dropped = (screen(p).split('\n').find((l) => l.includes('DROP ')) ?? '').trim();
    check('dropping a folder types its escaped path', highlighted && dropped.endsWith("b'/tmp/vtsmoke\\\\ drop/retest\\\\ \\\\(1\\\\) '"), { highlighted, dropped });
    await until(() => p.prompts.length > 0 && !p.current, 3000);

    // The key and drop probes leave the terminal in raw mode.
    await run('stty sane');

    // Splits and the bell in a pane you are not looking at.
    ctx().actions.current('split-right');
    const split = await until(() => ctx().terminals.all().length === 2 && ctx().terminals.all()[1].prompts.length > 0, 15000);
    check('split right opens a second shell', split);
    api.ptyWrite(p.id, "sleep 0.5; printf '\\a'\r");
    check('bell in a background pane raises a badge', await until(() => p.status() === 'attention', 6000), p.status());
    await sleep(500);
    await api.smokeShot('vipi-alert');
    check('title bar shows how many tabs need you', await until(() => document.querySelector('[data-needs-chip]')?.textContent?.startsWith('1 needs you'), 2000), document.querySelector('[data-needs-chip]')?.textContent);
    ctx().nextAttention();
    check('⌘J jumps to the pane that needs you', await until(() => p.status() !== 'attention' && !document.querySelector('[data-needs-chip]'), 3000), p.status());
    ctx().actions.current('focus-right');
    await sleep(200);
    ctx().actions.current('close');
    check('close pane returns to one pane', await until(() => ctx().terminals.all().length === 1, 5000));
    ctx().actions.current('focus-left');
    await sleep(300);

    // Reopen the closed pane, zoom it, go back to the pane before, Go to Anything.
    const tabOf = () => ctx().getTabs().find((t) => JSON.stringify(t.layout).includes(p.id));
    ctx().actions.current('reopen-closed');
    check('⇧⌘T reopens the closed pane in the split', await until(() => ctx().terminals.all().length === 2 && tabOf()?.active !== p.id, 8000), ctx().terminals.all().length);
    const reopened = ctx().terminals.get(tabOf()!.active)!;
    await until(() => reopened.prompts.length > 0 && screen(reopened).trim().length > 0, 8000);
    const colsBefore = reopened.term.cols;
    const textBefore = screen(reopened).trim().slice(0, 80);
    ctx().actions.current('zoom-pane');
    const zoomed = await until(() => {
      const z = document.querySelector('.tab-body.zoom .pane.zoomed') as HTMLElement | null;
      const body = z?.closest('.tab-body') as HTMLElement | null;
      return z && body && Math.abs(z.getBoundingClientRect().width - body.getBoundingClientRect().width) < 2;
    }, 3000);
    check('⇧⌘↩ zooms the pane to fill the tab', zoomed && (await until(() => reopened.term.cols > colsBefore * 1.6, 3000)), { colsBefore, cols: reopened.term.cols, textBefore, text: screen(reopened).trim().slice(0, 80), cwd: reopened.cwd });
    await sleep(600);
    await api.smokeShot('zoom');
    ctx().actions.current('pane-back');
    check('⌥⌘[ goes back to the pane before, and leaves zoom', await until(() => tabOf()?.active === p.id && !document.querySelector('.tab-body.zoom'), 3000), tabOf()?.active);
    ctx().setPalette('goto');
    const gotoLabels = () => [...document.querySelectorAll('.palette-item .label')].map((e) => e.textContent ?? '');
    check('⌘P lists every pane', await until(() => document.querySelector('.palette input[placeholder^="Go to"]') && document.querySelectorAll('.palette-item[class*="palette-item"]').length >= 2, 2000), gotoLabels().slice(0, 4));
    ctx().setPalette(undefined);
    ctx().actions.current('pane-forward');
    await until(() => tabOf()?.active !== p.id, 2000);
    ctx().actions.current('close');
    await until(() => ctx().terminals.all().length === 1, 5000);
    ctx().actions.current('focus-left');
    await sleep(300);

    // Vipi on the status line: hisses at a failing command, eats a passing one; a celebration after a fix.
    const vipiMoodNow = () => document.querySelector('[data-vipi]')?.getAttribute('data-vipi');
    check('Vipi shows on the status line', await until(() => vipiMoodNow(), 3000), vipiMoodNow());
    await run('false');
    check('Vipi hisses at a failing command', await until(() => vipiMoodNow() === 'hiss', 2000), vipiMoodNow());
    await api.smokeShot('vipi-hiss');
    await sleep(2400);
    await run('true');
    check('Vipi eats a passing command', await until(() => vipiMoodNow() === 'eat', 2000), vipiMoodNow());
    ctx().saveSettings({ vipi: { enabled: true, name: 'Vipi', celebrate: true, celebrateAfterSeconds: 0 } });
    await sleep(300);
    await run('rm -f /tmp/vtsmoke-fixed; test -f /tmp/vtsmoke-fixed');
    await run('touch /tmp/vtsmoke-fixed');
    await run('rm -f /tmp/vtsmoke-nothing; test -f /tmp/vtsmoke-fixed');
    check('a command that passes after failing is celebrated', await until(() => document.querySelector('[data-celebrate] .celebrate-title')?.textContent === 'Green after 2 tries', 3000), { shown: document.querySelector('[data-celebrate]')?.textContent, recent: ctx().getActivity().slice(0, 4).map((a) => [a.text, a.exit, Math.round((a.end - a.start) / 100) / 10]) });
    await sleep(1300);
    await api.smokeShot('celebrate');
    await run('vt pet off');
    check('vt pet off hides Vipi', await until(() => !document.querySelector('[data-vipi]'), 3000));
    await run('vt pet on');
    await until(() => document.querySelector('[data-vipi]'), 3000);
    ctx().saveSettings({ vipi: { enabled: true, name: 'Vipi', celebrate: true, celebrateAfterSeconds: 60 } });

    // The browser panel, against a local site whose sign-in ends on the dashboard.
    const port = await api.smokeServer();
    const settle = (url: string, title: string) => until(async () => {
      const b = await api.smokeBrowser();
      return b && b.url === url && b.title === title && !b.loading && b;
    }, 15000);
    // Pictures: Kitty placeholders (Claude Code), iTerm2 (imgcat) and Sixel (chafa).
    const red = 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAoCAIAAAADnC86AAAALUlEQVR4nO3NMQkAAAwDsPo3vckolED+5JKKzioWi8VisVgsFovFYrFYLB6NH6r1OhvW1o1iAAAAAElFTkSuQmCC';
    const marks = ['\\314\\205', '\\314\\215', '\\314\\216', '\\314\\220'];
    const cellsOf = (row: number) => marks.map((col) => `\\364\\216\\273\\256${marks[row]}${col}`).join('');
    await run(`clear; printf '\\033_Ga=T,U=1,q=2,f=100,i=66051,c=4,r=2;${red}\\033\\\\\\033[38;2;1;2;3m${cellsOf(0)}\\n${cellsOf(1)}\\033[0m\\n'; printf 'CLAUDE=%s\\n' "$CLAUDE_CODE_FORCE_TERMINAL_IMAGES"`);
    const redPixels = (canvas: HTMLCanvasElement | null | undefined) => {
      if (!canvas?.width) return 0;
      const d = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 240 && d[i + 1] < 20 && d[i + 2] < 20 && d[i + 3] > 240) n++;
      return n;
    };
    const paneCanvas = (sel: string) => p.term.element?.querySelector<HTMLCanvasElement>(sel);
    check('a Kitty placeholder picture is drawn (Claude Code)', await until(() => redPixels(paneCanvas('canvas.kitty-images')) > 200, 4000), redPixels(paneCanvas('canvas.kitty-images')));
    check('the shell tells Claude Code that pictures work', /CLAUDE=1/.test(screen(p)), screen(p).slice(-200));
    await api.smokeShot('images');
    await run(`clear; printf '\\033]1337;File=inline=1;size=102;width=6;height=3:${red}\\007\\n\\n\\n\\n'`);
    check('an iTerm2 inline picture is drawn (imgcat)', await until(() => redPixels(paneCanvas('canvas.xterm-image-layer')) > 200, 4000), [...(p.term.element?.querySelectorAll('canvas') ?? [])].map((c) => c.className));
    await run(`clear; printf '\\033Pq"1;1;40;12#0;2;100;0;0#0!40~-!40~\\033\\\\\\n\\n'`);
    check('a Sixel picture is drawn (chafa)', await until(() => redPixels(paneCanvas('canvas.xterm-image-layer')) > 200, 4000));
    await run('clear');
    // ⌘+click on links: your default browser (recorded, not opened), also when the text hides the address.
    check('links open in your default browser by default', (await api.settings()).links === 'external');
    await run(`clear; printf '\\033]8;;https://example.com/hidden\\033\\\\HIDDENLINK\\033]8;;\\033\\\\\\nhttps://example.com/plain\\n'`);
    const asked = confirms.length;
    const clickLink = async (text: string, mods: { metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean }) => {
      const screenEl = [...document.querySelectorAll<HTMLElement>('.xterm-screen')].find((e) => e.offsetParent)!;
      const box = screenEl.getBoundingClientRect();
      const buf = p.term.buffer.active;
      const row = Array.from({ length: p.term.rows }, (_, i) => i).find((i) => buf.getLine(buf.viewportY + i)?.translateToString(true).startsWith(text)) ?? 0;
      const at = { bubbles: true, composed: true, button: 0, clientX: box.left + (box.width / p.term.cols) * 2.5, clientY: box.top + (box.height / p.term.rows) * (row + 0.5), ...mods };
      for (const type of ['mousemove', 'mousedown', 'mouseup']) {
        screenEl.dispatchEvent(new MouseEvent(type, at));
        await sleep(150);
      }
    };
    const MOD = api.platform === 'darwin' ? { metaKey: true } : { ctrlKey: true };
    const opened = async (url: string) => (await api.smokeOpened()).includes(url);
    await clickLink('HIDDENLINK', {});
    check('a click without ⌘ opens nothing', !(await opened('https://example.com/hidden')));
    await clickLink('HIDDENLINK', MOD);
    check('⌘+click opens a hidden link in the default browser, with no warning', (await until(() => opened('https://example.com/hidden'), 3000)) && confirms.length === asked, { confirms, opened: await api.smokeOpened() });
    await clickLink('https://example.com/plain', MOD);
    check('⌘+click opens a plain link in the default browser', await until(() => opened('https://example.com/plain'), 3000), await api.smokeOpened());
    // File paths: ⌘+click opens them in the editor, ⇧ shows them in their folder; binaries are never opened.
    await run(`mkdir -p /tmp/vtsmoke-files/src && cd /tmp/vtsmoke-files && printf 'one\\ntwo\\n' > src/app.ts && printf '\\0\\1' > blob.bin && printf '#!/bin/sh\\necho "$@" >> /tmp/vtsmoke-files/editor.log\\n' > code && chmod +x code && rm -f editor.log`);
    const editorWas = (await api.settings()).editor;
    ctx().saveSettings({ editor: '/tmp/vtsmoke-files/code' });
    await sleep(500);
    await run(`clear; printf 'src/app.ts:2\\nblob.bin\\n\\033]8;;file:///tmp/vtsmoke-files/src/app.ts\\033\\\\FILELINK\\033]8;;\\033\\\\\\n'`);
    const edits = async () => (await api.findFiles(undefined, ['/tmp/vtsmoke-files/editor.log']))[0];
    await clickLink('src/app.ts:2', {});
    await sleep(500);
    check('a click on a path without ⌘ opens nothing', !(await edits()));
    await clickLink('src/app.ts:2', MOD);
    check('⌘+click on a path starts the editor', await until(edits, 4000));
    await clickLink('blob.bin', MOD);
    check('⌘+click on a binary only shows it in its folder', await until(async () => (await api.smokeOpened()).some((u) => u.startsWith('shown:') && u.endsWith('/blob.bin')), 3000), await api.smokeOpened());
    await clickLink('src/app.ts:2', { ...MOD, shiftKey: true });
    check('⇧⌘+click shows a file in its folder', await until(async () => (await api.smokeOpened()).some((u) => u.startsWith('shown:') && u.endsWith('/src/app.ts')), 3000), await api.smokeOpened());
    await clickLink('FILELINK', MOD);
    await sleep(800);
    await run('clear; cat editor.log');
    const log = () => Array.from({ length: p.term.rows }, (_, i) => p.term.buffer.active.getLine(p.term.buffer.active.viewportY + i)?.translateToString(true) ?? '');
    await until(() => log().filter((l) => l.includes('src/app.ts')).length >= 2, 3000);
    check('the editor gets the line, and file:// links open too', log().some((l) => /^-g \S*src\/app\.ts:2$/.test(l)) && log().some((l) => /^\S*src\/app\.ts$/.test(l)), log().slice(0, 6));
    ctx().saveSettings({ editor: editorWas });
    await run('cd ~');
    // The rest of the browser checks use the panel.
    ctx().saveSettings({ links: 'browser' });
    await sleep(300);
    await run(`vt open http://127.0.0.1:${port}/app/payments`);
    let b = await settle(`http://127.0.0.1:${port}/app/payments`, 'ok payments');
    check('vt open + same-origin sign-in comes back to the page', b, b ?? (await api.smokeBrowser()));
    await run(`vt open http://localhost:${port}/app/web`);
    b = await settle(`http://localhost:${port}/app/web`, 'ok web');
    check('cross-origin sign-in (SSO) comes back to the page', b, b ?? (await api.smokeBrowser()));
    // vt ext: the default browser of this Mac (recorded, not opened, in a smoke run).
    await run('vt ext https://example.com/team-board');
    check('vt ext opens the default browser', await until(async () => (await api.smokeOpened()).includes('https://example.com/team-board'), 3000), await api.smokeOpened());
    await run('vt ext');
    check('vt ext without a url opens the panel page in the default browser', await until(async () => (await api.smokeOpened()).includes(`http://localhost:${port}/app/web`), 3000), await api.smokeOpened());
    // Programs that use $BROWSER (gh, vite, python) open pages in the panel.
    // A new tab: $BROWSER is set when the shell starts.
    const before = new Set(ctx().terminals.all().map((x) => x.id));
    ctx().actions.current('new-tab');
    const tool = await until(() => ctx().terminals.all().find((x) => !before.has(x.id) && x.prompts.length > 0), 15000);
    if (tool) api.ptyWrite(tool.id, `"$BROWSER" http://127.0.0.1:${port}/app/fromtool\r`);
    b = await settle(`http://127.0.0.1:${port}/app/fromtool`, 'ok fromtool');
    check('$BROWSER opens a page in the browser panel', b, b ?? (await api.smokeBrowser()));
    await until(() => !tool?.busy(), 5000);
    if (tool) ctx().actions.current('close');
    await until(() => ctx().getTabs().length === 1, 3000);
    // Company sign-in that refuses the embedded browser: named, with the page you asked for one click away.
    await run(`vt open 'http://127.0.0.1:${port}/adfs/ls/?wa=wsignin1.0'`);
    const sso = await until(() => document.querySelector('[data-browser-sso]'), 6000);
    check('a refused company sign-in is named, with Open in browser', sso?.textContent?.includes('AADSTS53003'), sso?.textContent ?? (await api.smokeBrowser()));
    (document.querySelector('[data-sso-open]') as HTMLButtonElement | null)?.click();
    check('Open in browser opens the page you asked for', await until(async () => (await api.smokeOpened()).some((u) => u.includes('/adfs/ls/')), 3000), await api.smokeOpened());
    // Company sign-in support is installed: the native Entra SSO module loads (this Mac may have no SSO extension).
    const signIn = await api.browserSignIn();
    // The module is macOS only.
    check('company sign-in: Entra SSO module loads, status has no credentials', signIn.entra.module === (api.platform === 'darwin' ? 'ok' : 'missing') && typeof signIn.entra.available === 'boolean' && !JSON.stringify(signIn).includes('RefreshTokenCredential":'), signIn);
    // A host set to "always open outside" skips the panel.
    ctx().saveSettings({ browser: { ...(await api.settings()).browser, external: [`localhost:${port}`] } });
    await sleep(300);
    await run(`vt open http://localhost:${port}/app/outside`);
    check('a host set to open outside goes to the browser, not the panel', await until(async () => (await api.smokeOpened()).includes(`http://localhost:${port}/app/outside`), 3000), await api.smokeOpened());
    ctx().saveSettings({ browser: { ...(await api.settings()).browser, external: [] } });

    // Focus mode, top right, with your own music file (the smoke run picks a generated tone, SYNTHETIC).
    ctx().saveSettings({ focus: { ...(await api.settings()).focus, music: true, breakMinutes: 0 } });
    (document.querySelector('[data-focus-button]') as HTMLButtonElement | null)?.click();
    (await until(() => document.querySelector('[data-focus-choose]'), 2000) as HTMLButtonElement | null)?.click();
    check('focus music takes your own audio file and keeps a copy', await until(async () => /smoke tone/.test(document.querySelector('[data-focus-track]')?.textContent ?? '') && /\/focus-music\/smoke tone\.wav$/.test((await api.settings()).focus.musicFile), 3000), (await api.settings()).focus.musicFile);
    (await until(() => document.querySelector('[data-focus-start="25"]'), 2000) as HTMLButtonElement | null)?.click();
    check('focus starts a 25 min block', await until(() => /^◎ (25:00|24:[45]\d)$/.test(document.querySelector('[data-focus-button]')?.textContent ?? ''), 3000), document.querySelector('[data-focus-button]')?.textContent);
    (document.querySelector('[data-focus-button]') as HTMLButtonElement | null)?.click();
    check('focus music plays the file, no web page', await until(() => /♪ smoke tone⏸/.test(document.querySelector('[data-focus-music]')?.textContent ?? ''), 5000), document.querySelector('[data-focus-music]')?.textContent);
    (document.querySelector('[data-focus-button]') as HTMLButtonElement | null)?.click();
    await api.smokeShot('focus');
    (document.querySelector('[data-focus-button]') as HTMLButtonElement | null)?.click();
    (await until(() => document.querySelector('[data-focus-stop]'), 2000) as HTMLButtonElement | null)?.click();
    check('stopping focus shows what arrived meanwhile', await until(() => document.querySelector('[data-focus-summary]') && document.querySelector('[data-focus-button]')?.textContent === '◎ Focus', 3000), document.querySelector('[data-focus-button]')?.textContent);
    (document.querySelector('[data-focus-button]') as HTMLButtonElement | null)?.click();

    await run('vt agent nosuchagent');
    check('vt agent with an unknown name explains', await until(() => screen(p).includes('unknown agent "nosuchagent"'), 2000));
    ctx().setPalette('agents');
    const agentList = await until(() => document.querySelector('.palette') && (document.querySelectorAll('.palette-item').length === ctx().getAgents().length || document.querySelector('.palette-empty')), 2000);
    check('agent palette lists the agents found on PATH', agentList, ctx().getAgents());
    ctx().setPalette('commands');
    await until(() => document.querySelector('.palette input[placeholder^="Type a command"]'), 2000);
    typeInto(document.querySelector('.palette input'), 'example.com/docs');
    check('palette offers to open a typed web address', await until(() => document.querySelector('.palette-item .label')?.textContent === 'Open in browser panel: example.com/docs', 2000), [document.querySelectorAll('.palette input').length, (document.querySelector('.palette input') as HTMLInputElement)?.value, [...document.querySelectorAll('.palette-item .label')].slice(0,3).map((e) => e.textContent)]);
    ctx().setPalette(undefined);
    await sleep(200);

    // Links: your quick links plus the built-in AI and learning lists, which can be hidden.
    ctx().setSide('links');
    const groups = () => [...document.querySelectorAll('[data-links-group]')].map((g) => g.getAttribute('data-links-group')).join(',');
    check('links panel: quick links, AI tools, learning (on by default)', await until(() => groups() === 'mine,ai,learn', 3000), groups());
    await api.smokeShot('links');
    ctx().saveSettings({ bookmarks: { builtIn: false, links: [{ name: 'Team board', url: `http://127.0.0.1:${port}/app/board` }] } });
    check('learning lists can be turned off', await until(() => groups() === 'mine' && document.querySelector('[data-links-group=mine] .row-title')?.textContent === 'Team board', 3000), groups());
    await run('vt link team');
    b = await settle(`http://127.0.0.1:${port}/app/board`, 'ok board');
    check('vt link opens a quick link in the panel', b, b ?? (await api.smokeBrowser()));
    ctx().saveSettings({ bookmarks: { builtIn: true, links: [] } });
    // Guide: what ViperTerm needs, checked live.
    ctx().setSide('guide');
    const step = (id: string) => document.querySelector(`[data-guide-step=${id}]`)?.getAttribute('data-state');
    check('guide checks shell integration live', await until(() => step('shell') === 'ok' && document.querySelectorAll('[data-guide-step]').length === 11 && !!document.querySelector('[data-assist=autosuggest]'), 3000), step('shell'));
    check('guide offers Show demo for Dev Inbox', !api.smokeInbox || document.querySelector('[data-guide-action2=inbox]'), document.querySelector('[data-guide-action2=inbox]')?.textContent);
    await api.smokeShot('guide');
    ctx().setSide(undefined);

    // A team profile: components only in their environments, and the same actions on every link row.
    ctx().saveSettings({
      profiles: applyProfile([], parseProfile(JSON.stringify({ kind: 'viperterm-profile', format: 1, id: 'smoke-team', name: 'Smoke team', revision: 1, environments: { list: [{ name: 'us' }, { name: 'eu' }], components: [{ name: 'web-app', envs: ['us'] }, { name: 'batch-worker', envs: ['eu'] }], links: [{ name: 'App', url: `http://127.0.0.1:${port}/app/{component}?env={env}` }] }, links: [{ name: 'Team board', url: `http://127.0.0.1:${port}/app/teamboard` }] })).profile!),
      activeProfile: 'smoke-team',
    });
    localStorage.setItem('env', 'us');
    ctx().setSide('envs');
    check('team profile is active in Envs', await until(() => (document.querySelector('[data-profile-select]') as HTMLSelectElement | null)?.value === 'smoke-team', 3000));
    typeInto(document.querySelector('[data-component-input]'), 'batch-worker');
    check('a component outside the environment says where it runs', await until(() => document.querySelector('[data-not-in-env]')?.textContent?.includes('eu'), 2000), document.querySelector('[data-not-in-env]')?.textContent);
    typeInto(document.querySelector('[data-component-input]'), 'web-app');
    check('link rows have open here / default browser / copy', await until(() => document.querySelectorAll('[data-env-link] [data-link-actions] button').length === 3, 2000));
    (document.querySelector('[data-env-link] [data-link-actions] button[title="Copy link"]') as HTMLButtonElement | null)?.click();
    check('copy link confirms', await until(() => document.querySelector('[data-toast]')?.textContent === 'Link copied', 2000));
    ctx().setSide('links');
    check('team links show while the profile is active', await until(() => document.querySelector('[data-links-group=team] .row-title')?.textContent === 'Team board', 2000));
    ctx().saveSettings({ profiles: [], activeProfile: '' });
    await sleep(300);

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

    if (api.smokeInbox) {
      check('dev inbox panel has cards', await until(() => ctx().inboxRef.current.cards.size > 0, 20000), ctx().inboxRef.current.cards.size);
      check('dev inbox reports its version (ready event)', ctx().inboxRef.current.version, ctx().inboxRef.current.version);
      // Your own task: added through the form's IPC (JSON on stdin), shown as a card, marked done.
      ctx().setSide('inbox');
      const added = await api.inboxTask('add', undefined, { title: 'Smoke task: write the runbook', priority: 'P1', severity: 'high', goal: 'on-call can follow it', due: new Date(Date.now() + 30 * 60_000).toISOString() });
      check('a task is saved by Dev Inbox', added.ok && added.task?.id, added);
      const taskCard = await until(() => document.querySelector('[data-card-kind=task] [data-task-actions]'), 12000);
      check('the task shows as a card with Done, Edit, Delete', taskCard, [...ctx().inboxRef.current.cards.keys()]);
      await api.smokeShot('inbox-task');
      (document.querySelector('[data-card-kind=task] [data-task-actions] button[title=Done]') as HTMLButtonElement | null)?.click();
      check('Done removes the task card', await until(() => !document.querySelector('[data-card-kind=task]'), 12000));
      // Demo off: an unconfigured Dev Inbox says so and offers Setup instead of synthetic cards.
      ctx().saveSettings({ devInbox: { ...(await api.settings()).devInbox, demo: false } });
      check('demo off: Setup instead of synthetic cards', await until(() => document.querySelector('[data-inbox-unconfigured]') && !document.querySelector('[data-inbox-demo]'), 20000), ctx().inboxRef.current.configured);
      ctx().saveSettings({ devInbox: { ...(await api.settings()).devInbox, demo: true } });
      await until(() => ctx().inboxRef.current.cards.size > 0, 20000);
      // An old Dev Inbox (no version, events, wizard or doctor) is named as such, with how to fix it.
      const good = (await api.settings()).devInbox.command;
      await run(`printf '%s\\n' '#!/bin/sh' 'echo "TypeError [ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL]: Unexpected argument" >&2' 'exit 1' > /tmp/vtsmoke-bin/old-dev-inbox && chmod +x /tmp/vtsmoke-bin/old-dev-inbox`);
      ctx().saveSettings({ devInbox: { enabled: true, command: '/tmp/vtsmoke-bin/old-dev-inbox' } });
      ctx().setSide('inbox');
      check('an old Dev Inbox is reported as too old, with Find', await until(() => document.querySelector('[data-inbox-setup=incompatible]') && document.querySelector('[data-inbox-find]'), 15000), (await api.inboxStatus()));
      // A Dev Inbox that answers the version check but sends an event type ViperTerm does not know is not "running".
      await run(`printf '%s\\n' '#!/bin/sh' 'if [ "$1" = version ]; then echo "{\\"name\\":\\"dev-inbox\\",\\"version\\":\\"9.9.9\\",\\"commands\\":[\\"events\\",\\"wizard\\",\\"doctor\\"]}"; exit 0; fi' 'echo starting up' 'echo "{\\"type\\":\\"hello\\",\\"id\\":\\"x\\"}"' 'sleep 30' > /tmp/vtsmoke-bin/odd-dev-inbox && chmod +x /tmp/vtsmoke-bin/odd-dev-inbox`);
      ctx().saveSettings({ devInbox: { enabled: true, command: '/tmp/vtsmoke-bin/odd-dev-inbox' } });
      await sleep(6000);
      const odd = await api.inboxStatus();
      check('an unknown event type does not count as connected', odd.state === 'starting', odd);
      ctx().saveSettings({ devInbox: { enabled: true, command: good } });
      check('back to the working Dev Inbox', await until(async () => (await api.inboxStatus()).state === 'running', 20000), await api.inboxStatus());
    }

    check('graphite is the default theme, plain gray with no scale pattern', document.documentElement.dataset.theme === 'graphite' && getComputedStyle(document.documentElement).getPropertyValue('--scales').trim() === 'none', document.documentElement.dataset.theme);
    // Turn off the whole integration from the palette while its panel is open.
    const chooseCommand = async (label: string) => {
      ctx().setPalette('commands');
      const item = await until(() => [...document.querySelectorAll('.palette-item .label')].find((e) => e.textContent === label), 2000);
      item?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    };
    ctx().setSide('inbox');
    await until(() => document.querySelector('.side-tabs .on')?.textContent === 'Inbox', 2000);
    await chooseCommand('Disable Dev Inbox');
    check('disabling Inbox closes the panel and clears its cards', await until(() => !document.querySelector('aside.side, button[title^="Inbox"]') && !ctx().inboxRef.current.cards.size, 3000));
    check('disabled Inbox has no stream, command or log', (await api.inboxStatus()).state === 'off' && !await api.inboxCommand() && !(await api.inboxLog()).length);
    ctx().actions.current('toggle-inbox');
    await sleep(150);
    check('⌘I cannot open a disabled Inbox', !document.querySelector('aside.side'));
    ctx().setSide('guide');
    check('Guide and side tabs omit Inbox', await until(() => step('shell') && !/inbox/i.test(document.querySelector('aside.side')?.textContent ?? ''), 2000));
    ctx().setSide(undefined);
    ctx().setPalette('commands');
    check('only the enable action remains', await until(() => gotoLabels().filter((l) => /inbox/i.test(l)).join() === 'Enable Dev Inbox', 2000));
    await chooseCommand('Theme: midnight');
    check('midnight applies to an existing terminal', await until(() => document.documentElement.dataset.theme === 'midnight' && p.term.options.minimumContrastRatio === 4.5, 2000));
    document.querySelector<HTMLElement>('[data-vipi]')?.click();
    check('Vipi acknowledges a click', await until(() => vipiMoodNow() === 'yum', 1000));
    await run('false');
    check('Vipi rests through command reactions', await until(() => vipiMoodNow() === 'content' && !document.querySelector('.vipi-bubble') && !document.querySelector('.vipi')?.getAnimations({ subtree: true }).length, 4000));
    document.querySelector<HTMLButtonElement>('[data-deploy-offer] button.icon')?.click();
    // A sample agent reply, including ANSI, indexed and RGB colors.
    const review = [
      '  \\033[1;36mReview\\033[0m   src/session.ts',
      '',
      '  The client gives up on the first timeout. Retry transient failures up to three times.',
      '  Keep authentication failures on the existing error path.',
      '',
      '  \\033[34m@@ -14,4 +14,4 @@  createSession()\\033[0m',
      '    const client = new Client({',
      '  \\033[31m-   retries: 0,\\033[0m',
      '  \\033[32m+   retries: 3,\\033[0m',
      '      timeout: 5000,',
      '    });',
      '',
      '  \\033[35mTests\\033[0m    \\033[32m12 passed\\033[0m   \\033[33m1 skipped\\033[0m   \\033[90m0.42s\\033[0m',
      '  \\033[38;5;244mSkipped the integration test because the local service is offline.\\033[0m',
      '',
      '  \\033[38;2;110;135;195mNext step\\033[0m   Run the integration test with the service running.',
      '',
    ].join('\\r\\n');
    await run(`printf '${review}' > review.ansi`);
    await run('clear; cat review.ansi');
    await sleep(400);
    await api.smokeShot('midnight');
    await chooseCommand('Enable Dev Inbox');
    check('enabling Inbox restores the button and stream', await until(() => document.querySelector('button[title^="Inbox"]') && (!api.smokeInbox || ctx().inboxRef.current.cards.size > 0), 15000));
    await chooseCommand('Theme: graphite');
    check('switching away restores normal contrast', await until(() => p.term.options.minimumContrastRatio === 1, 2000));

    await runTileChecks(ctx, p, check);

    // Looks: panels, themes and fun modes, each with a screenshot.
    await run('clear; ls -G / ; git -C /tmp/vtsmoke-repo status --short');
    ctx().setSide('browser');
    await sleep(600);
    await api.smokeShot('browser');
    ctx().setSide(api.smokeInbox ? 'inbox' : 'activity');
    await sleep(600);
    await api.smokeShot('graphite');
    ctx().saveSettings({ theme: 'viper' });
    await sleep(700);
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
    ctx().saveSettings({ theme: 'graphite' });
    await sleep(1200);
    await api.smokeShot('snow');
    check('snow falls', document.querySelector('[data-fx=snow]'));
    ctx().setFx({});
    ctx().openQuiz();
    await sleep(400);
    check('quiz opens with the topic list', document.querySelector('[data-fun=quiz] [data-quiz=topics]'));
    await api.smokeShot('quiz-topics');
    ctx().setGame(undefined);
    await sleep(100);
    ctx().openQuiz('java');
    await sleep(400);
    check('quiz starts a Java round', document.querySelector('[data-fun=quiz] header')?.textContent?.includes('Java') && document.querySelectorAll('.quiz-options button').length === 4);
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
