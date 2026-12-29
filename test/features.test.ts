import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { onRedirect, onSettled, startAuthReturn } from '../src/shared/authReturn.js';
import { expandLink, guessComponent, isDeployCommand, linksFor, normalizeEnvs, parseDeploy } from '../src/shared/envs.js';
import { parseViperOsc } from '../src/shared/osc.js';
import { findTopic, QUESTIONS, quizRound, TOPICS } from '../src/shared/quiz.js';
import { findProject } from '../src/main/project.js';
import { projectKind } from '../src/shared/project.js';
import { AGENT_LAUNCHERS, cleanProgramTitle, commandIcon, findAgent, skillInstallCommand, skillPackName, tabIcon, tabTitle } from '../src/shared/tabs.js';
import { newGame, step, turn } from '../src/shared/snake.js';
import { AI_TOOLS, bookmarkGroups, findBookmark, LEARN_AGENTS, normalizeBookmarks } from '../src/shared/links.js';

const envs = normalizeEnvs({
  list: ['dev', { name: 'prod', vars: { host: 'example.com' } }],
  components: ['payments-api', 'web-app'],
  links: [
    { name: 'Argo CD', url: 'https://argocd.{host}/applications/{component}-{env}' },
    { name: 'App', url: 'https://{component}.{env}.example.com/health' },
    { name: 'Prod only', url: 'https://status.example.com/{component}', envs: ['prod'] },
  ],
});

describe('environment links', () => {
  it('accepts the short form and fills templates', () => {
    expect(envs.list.map((e) => e.name)).toEqual(['dev', 'prod']);
    expect(linksFor(envs, 'prod', 'payments-api').map((l) => l.url)).toEqual([
      'https://argocd.example.com/applications/payments-api-prod',
      'https://payments-api.prod.example.com/health',
      'https://status.example.com/payments-api',
    ]);
  });
  it('skips links with a missing value or a wrong environment', () => {
    // dev has no {host}, and "Prod only" is limited to prod.
    expect(linksFor(envs, 'dev', 'web-app').map((l) => l.name)).toEqual(['App']);
    expect(linksFor(envs, 'prod').map((l) => l.name)).toEqual([]);
    expect(linksFor(envs, 'nope', 'web-app')).toEqual([]);
  });
  it('encodes env and component, and refuses non-web URLs', () => {
    expect(expandLink({ name: 'x', url: 'https://x/{component}' }, { name: 'dev' }, { name: 'a b/c' })).toBe('https://x/a%20b%2Fc');
    expect(expandLink({ name: 'x', url: 'javascript:alert("{env}")' }, { name: 'dev' }, undefined)).toBeUndefined();
  });
  it('guesses the component from the repo or folder', () => {
    expect(guessComponent(envs, ['/Users/x/work/Payments-API/src'])).toBe('payments-api');
    expect(guessComponent(envs, [undefined, '/tmp/other'])).toBeUndefined();
  });
  it('spots deploy commands and the environment and component they name', () => {
    expect(isDeployCommand(envs, 'helm upgrade payments-api ./chart -n prod')).toBe(true);
    expect(isDeployCommand(envs, 'git push')).toBe(false);
    expect(parseDeploy(envs, 'argocd app sync payments-api-prod')).toEqual({ env: 'prod', component: 'payments-api' });
    expect(parseDeploy(envs, 'kubectl apply -f devops.yaml')).toEqual({ env: undefined, component: undefined });
    expect(parseDeploy(envs, 'helm upgrade payments-api ./chart -n prod')).toEqual({ env: 'prod', component: 'payments-api' });
  });
});

describe('back to the page after a sign-in', () => {
  const target = 'https://argocd.example.com/applications/payments';
  it('goes back once when a sign-in ends on the dashboard (same origin)', () => {
    let s = startAuthReturn(target, 0);
    s = onRedirect(s, 'https://argocd.example.com/login?return=x')!;
    const r = onSettled(s, 'https://argocd.example.com/applications', 1000);
    expect(r.reload).toBe(target);
    expect(onSettled(r.state, 'https://argocd.example.com/', 2000).reload).toBeUndefined();
  });
  it('goes back after an SSO on another origin', () => {
    let r = onSettled(startAuthReturn(target, 0), 'https://sso.example.com/adfs/ls', 1000);
    expect(r.reload).toBeUndefined();
    r = onSettled(r.state, 'https://argocd.example.com/', 2000);
    expect(r.reload).toBe(target);
  });
  it('stops when you reach the page, navigate yourself, or after 10 minutes', () => {
    expect(onSettled(startAuthReturn(target, 0), target + '/', 10).state).toBeUndefined();
    expect(onSettled(startAuthReturn(target, 0), 'https://argocd.example.com/settings', 10)).toEqual({});
    const left = onSettled(startAuthReturn(target, 0), 'https://sso.example.com/', 10).state;
    expect(onSettled(left, 'https://argocd.example.com/', 11 * 60 * 1000).reload).toBeUndefined();
  });
});

describe('vt shell command sequence', () => {
  it('decodes arguments and the nonce', () => {
    const b64 = Buffer.from('env\nstaging\npayments api\n').toString('base64');
    expect(parseViperOsc(`vt;abc123;${b64}`)).toEqual({ vt: ['env', 'staging', 'payments api'], nonce: 'abc123' });
    expect(parseViperOsc('vt;abc;%%%')).toBeUndefined();
  });
});

describe('quiz', () => {
  it('has well-formed questions with unique text in every topic', () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(100);
    for (const q of QUESTIONS) {
      expect(q.options.length).toBe(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.why.length).toBeGreaterThan(5);
    }
    expect(new Set(QUESTIONS.map((q) => q.q)).size).toBe(QUESTIONS.length);
    for (const t of TOPICS) expect(QUESTIONS.filter((q) => q.topic === t.id).length).toBeGreaterThanOrEqual(15);
  });
  it('draws a stable round per seed, from one topic, with the right answer still marked', () => {
    const a = quizRound(5, 'java', 42);
    expect(a.map((q) => q.q)).toEqual(quizRound(5, 'java', 42).map((q) => q.q));
    expect(a.every((q) => q.topic === 'java')).toBe(true);
    for (const q of a) {
      const original = QUESTIONS.find((x) => x.q === q.q)!;
      expect(q.options[q.answer]).toBe(original.options[original.answer]);
    }
    expect(new Set(quizRound(5, undefined, 7).map((q) => q.q)).size).toBe(5);
  });
  it('spreads the right answer over all four positions', () => {
    const positions = new Set(quizRound(QUESTIONS.length, undefined, 3).map((q) => q.answer));
    expect(positions).toEqual(new Set([0, 1, 2, 3]));
  });
  it('finds topics by alias', () => {
    expect(findTopic('k8s')).toBe('devops');
    expect(findTopic('TS')).toBe('typescript');
    expect(findTopic('Spring Boot')).toBe('spring');
    expect(findTopic('cobol')).toBeUndefined();
  });
});

describe('tab titles', () => {
  const home = '/Users/me';
  it('shows the agent and its topic, without spinner characters', () => {
    expect(tabTitle({ agent: 'Claude Code', programTitle: '✳ Fix login redirect', cwd: '/Users/me/src/shop', home })).toEqual({ title: 'Claude Code', detail: 'Fix login redirect' });
    expect(tabTitle({ agent: 'Codex', programTitle: 'codex', cwd: '/Users/me/src/shop', home })).toEqual({ title: 'Codex', detail: 'shop' });
  });
  it('shows the running command, then the folder and branch', () => {
    expect(tabTitle({ command: 'npm run dev', cwd: '/Users/me/src/shop', home })).toEqual({ title: 'npm run dev', detail: 'shop' });
    expect(tabTitle({ cwd: '/Users/me/src/shop', home, branch: 'main' })).toEqual({ title: 'shop', detail: 'main' });
    expect(tabTitle({ cwd: home, home }).title).toBe('~');
    expect(tabTitle({ command: 'x'.repeat(60) }).title.length).toBe(28);
    expect(tabTitle({ command: 'cd ../web-app && clear && npm run dev' }).title).toBe('npm run dev');
    expect(tabTitle({ command: 'cd /tmp' }).title).toBe('cd /tmp');
  });
  it('keeps a name you gave the tab, and ignores shell-theme titles', () => {
    expect(tabTitle({ custom: 'backend', agent: 'Codex', cwd: '/a/b' })).toEqual({ title: 'backend', detail: 'Codex' });
    expect(cleanProgramTitle('me@host: ~/src')).toBeUndefined();
  });
  it('picks the icon that says most: agent, running tool, project, last tool, git, the eye', () => {
    const all = { agent: 'Claude Code', command: 'npm run dev', project: 'react', lastCommand: 'docker ps', repo: true } as const;
    expect(tabIcon([all])).toBe('claude');
    expect(tabIcon([{ ...all, agent: undefined }])).toBe('npm');
    expect(tabIcon([{ ...all, agent: undefined, command: 'sleep 5' }])).toBe('react');
    expect(tabIcon([{ lastCommand: 'docker ps', repo: true }])).toBe('docker');
    expect(tabIcon([{ lastCommand: 'ls', repo: true }])).toBe('git');
    expect(tabIcon([{ command: 'sleep 5' }])).toBe('eye');
    expect(tabIcon([])).toBe('eye');
    expect(new Set(AGENT_LAUNCHERS.map((a) => tabIcon([{ agent: a.name }])))).toEqual(new Set(['claude', 'codex', 'gemini', 'cursor', 'opencode', 'aider']));
  });
  it('looks at every pane of a split; the active one wins a tie', () => {
    expect(tabIcon([{ project: 'react' }, { agent: 'Codex' }])).toBe('codex');
    expect(tabIcon([{ command: 'git log' }, { command: 'npm test' }])).toBe('git');
  });
  it('reads the tool from a command line', () => {
    expect(commandIcon('cd web && PORT=1 sudo ./mvnw test')).toBe('maven');
    expect(commandIcon('/usr/bin/python3.12 app.py')).toBe('python');
    expect(commandIcon('git log | less')).toBe('git');
    expect(commandIcon('echo npm')).toBeUndefined();
  });
  it('recognizes the project from its files', () => {
    expect(projectKind(['package.json', 'tsconfig.json'], '{"dependencies":{"react":"19"}}')).toBe('react');
    expect(projectKind(['package.json'], '{"dependencies":{"react":"19","next":"16"}}')).toBe('nextjs');
    expect(projectKind(['pom.xml', 'package.json'], '{}')).toBe('java');
    expect(projectKind(['package.json'], 'not json')).toBe('node');
    expect(projectKind(['notes.txt'])).toBeUndefined();
  });
  it('finds the project from a subfolder, up to the git root only', async () => {
    const root = mkdtempSync(join(tmpdir(), 'vt-'));
    mkdirSync(join(root, 'repo/src/deep'), { recursive: true });
    writeFileSync(join(root, 'pom.xml'), '');
    expect(await findProject(join(root, 'repo/src/deep'), join(root, 'repo'), '/home')).toBeUndefined();
    writeFileSync(join(root, 'repo/go.mod'), '');
    expect(await findProject(join(root, 'repo/src/deep'), join(root, 'repo'), '/home')).toBe('go');
    expect(await findProject(root, undefined, root)).toBeUndefined();
  });
});

describe('agents and skill packs', () => {
  it('finds an agent by a short word', () => {
    expect(findAgent('claude')?.bin).toBe('claude');
    expect(findAgent('cursor')?.bin).toBe('cursor-agent');
    expect(findAgent('Codex')?.name).toBe('Codex');
    expect(findAgent('vim')).toBeUndefined();
  });
  it('builds the install command for valid packs only', () => {
    expect(skillInstallCommand(['nokibuzz/speedx'])).toBe("npx -y skills add nokibuzz/speedx -g -a claude-code codex cursor -s '*' -y");
    expect(skillInstallCommand(['a/b; rm -rf ~'])).toBe('');
    expect(skillPackName('nokibuzz/speedx')).toBe('speedx');
  });
});

describe('snake mini game', () => {
  const fixed = () => 0;
  it('moves, eats, grows and dies at the wall', () => {
    let g = newGame(10, 5, fixed);
    g = { ...g, food: { x: 7, y: 2 } };
    g = step(g, fixed);
    expect(g.body[0]).toEqual({ x: 7, y: 2 });
    expect(g.score).toBe(1);
    expect(g.body.length).toBe(4);
    for (let i = 0; i < 5; i++) g = step(g, fixed);
    expect(g.over).toBe(true);
  });
  it('ignores a turn straight back into itself', () => {
    const g = newGame(10, 5, fixed);
    expect(turn(g, 'left').next).toBe('right');
    expect(turn(g, 'up').next).toBe('up');
  });
});

describe('links and learning', () => {
  it('shows the built-in lists by default and hides them when turned off', () => {
    expect(bookmarkGroups(normalizeBookmarks(undefined)).map((g) => g.id)).toEqual(['mine', 'ai', 'learn']);
    expect(bookmarkGroups(normalizeBookmarks({ builtIn: false })).map((g) => g.id)).toEqual(['mine']);
  });
  it('accepts plain URLs and drops anything that is not a web link', () => {
    const s = normalizeBookmarks({ links: ['https://grafana.example.com/', { name: 'Board', url: 'https://jira.example.com/board' }, { name: 'x', url: 'javascript:alert(1)' }, 'file:///etc/passwd'] as never });
    expect(s.links).toEqual([{ name: 'grafana.example.com', url: 'https://grafana.example.com/' }, { name: 'Board', url: 'https://jira.example.com/board' }]);
  });
  it('finds a link by a word, your own links first', () => {
    const s = normalizeBookmarks({ links: [{ name: 'MCP team notes', url: 'https://notes.example.com' }] });
    expect(findBookmark(s, 'mcp')?.url).toBe('https://notes.example.com');
    expect(findBookmark(s, 'context engineering')?.url).toContain('context-engineering');
    expect(findBookmark(normalizeBookmarks({ builtIn: false }), 'mcp')).toBeUndefined();
  });
  it('built-in links are https and unique', () => {
    const all = [...AI_TOOLS, ...LEARN_AGENTS].map((b) => b.url);
    expect(all.every((u) => u.startsWith('https://'))).toBe(true);
    expect(new Set(all).size).toBe(all.length);
  });
});
