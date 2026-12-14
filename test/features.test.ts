import { describe, expect, it } from 'vitest';
import { onRedirect, onSettled, startAuthReturn } from '../src/shared/authReturn.js';
import { expandLink, guessComponent, isDeployCommand, linksFor, normalizeEnvs, parseDeploy } from '../src/shared/envs.js';
import { parseViperOsc } from '../src/shared/osc.js';
import { QUESTIONS, quizRound } from '../src/shared/quiz.js';
import { newGame, step, turn } from '../src/shared/snake.js';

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
  it('has well-formed questions with unique text', () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(30);
    for (const q of QUESTIONS) {
      expect(q.options.length).toBe(4);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(4);
      expect(new Set(q.options).size).toBe(4);
    }
    expect(new Set(QUESTIONS.map((q) => q.q)).size).toBe(QUESTIONS.length);
  });
  it('draws a stable round for a seed', () => {
    expect(quizRound(5, 42).map((q) => q.q)).toEqual(quizRound(5, 42).map((q) => q.q));
    expect(new Set(quizRound(5, 7).map((q) => q.q)).size).toBe(5);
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
