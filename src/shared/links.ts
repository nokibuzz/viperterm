/** Bookmarks: your quick links, plus built-in AI docs and agentic-development learning material (on by default). */

export interface Bookmark {
  name: string;
  url: string;
  /** One line on what it is. */
  note?: string;
}

export interface BookmarkSettings {
  /** Show the built-in "AI tools" and "Learn agentic development" lists. */
  builtIn: boolean;
  /** Your own quick links, e.g. the team board or a dashboard. */
  links: Bookmark[];
}

export const DEFAULT_BOOKMARKS: BookmarkSettings = { builtIn: true, links: [] };

export const AI_TOOLS: Bookmark[] = [
  { name: 'Claude Code docs', url: 'https://code.claude.com/docs', note: 'Commands, hooks, skills, MCP' },
  { name: 'Claude API docs', url: 'https://docs.claude.com', note: 'Models, tool use, prompt caching' },
  { name: 'Codex docs', url: 'https://developers.openai.com/codex', note: 'CLI, AGENTS.md, skills' },
  { name: 'Cursor docs', url: 'https://cursor.com/docs', note: 'Agent, rules, skills' },
  { name: 'Model Context Protocol', url: 'https://modelcontextprotocol.io', note: 'MCP guides and specification' },
  { name: 'MCP Registry', url: 'https://registry.modelcontextprotocol.io', note: 'Find MCP servers' },
  { name: 'Spring AI reference', url: 'https://docs.spring.io/spring-ai/reference/', note: 'Java: chat, tools, MCP' },
  { name: 'LangChain4j docs', url: 'https://docs.langchain4j.dev', note: 'Java agents and RAG' },
  { name: 'AGENTS.md', url: 'https://agents.md', note: 'Instructions file for coding agents' },
  { name: 'skills.sh', url: 'https://www.skills.sh', note: 'Agent skill catalog' },
  { name: 'Speedx skills', url: 'https://github.com/nokibuzz/speedx', note: 'Ticket, review, verified changes' },
];

export const LEARN_AGENTS: Bookmark[] = [
  { name: 'Building effective agents', url: 'https://www.anthropic.com/engineering/building-effective-agents', note: 'Workflows vs agents: start here' },
  { name: 'Writing tools for agents', url: 'https://www.anthropic.com/engineering/writing-tools-for-agents', note: 'Tool design and evaluation' },
  { name: 'Effective context engineering', url: 'https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents', note: 'What to put in the context' },
  { name: 'Claude Code best practices', url: 'https://www.anthropic.com/engineering/claude-code-best-practices', note: 'Agentic coding habits' },
  { name: 'Anthropic engineering blog', url: 'https://www.anthropic.com/engineering', note: 'Harnesses, evals, multi-agent' },
  { name: '12-factor agents', url: 'https://github.com/humanlayer/12-factor-agents', note: 'Principles for production agents' },
  { name: 'Anthropic courses', url: 'https://github.com/anthropics/courses', note: 'Prompting and tool use, hands-on' },
  { name: 'Claude cookbooks', url: 'https://github.com/anthropics/claude-cookbooks', note: 'Runnable agent recipes' },
  { name: 'Hugging Face agents course', url: 'https://huggingface.co/learn/agents-course', note: 'Free course with exercises' },
  { name: 'DeepLearning.AI short courses', url: 'https://www.deeplearning.ai/short-courses/', note: 'Agents, MCP, evals' },
  { name: 'Agentic Harness Lab', url: 'https://nokibuzz.github.io/agentic-harness-lab/dist/put.html', note: 'A learning path: harness, evals, safety' },
];

export interface BookmarkGroup {
  id: 'mine' | 'ai' | 'learn';
  title: string;
  items: Bookmark[];
}

/** True when the URL's host matches one of the patterns ("gitlab.example.com", "*.example.com"). */
export function hostMatches(url: string, patterns: string[]): boolean {
  let host: string;
  try {
    host = new URL(url).host.toLowerCase();
  } catch {
    return false;
  }
  return patterns.some((p) => (p.startsWith('*.') ? host === p.slice(2) || host.endsWith(p.slice(1)) : host === p));
}

const isWeb = (u: unknown): u is string => typeof u === 'string' && /^https?:\/\/\S+$/i.test(u);

/** Accepts `{ name, url }` objects or plain URL strings; drops anything that is not an http(s) link. */
export function normalizeBookmarks(raw: Partial<BookmarkSettings> | undefined): BookmarkSettings {
  const links = (Array.isArray(raw?.links) ? raw.links : [])
    .map((l: unknown) => (typeof l === 'string' ? { name: l.replace(/^https?:\/\//i, '').replace(/\/$/, ''), url: l } : (l as Bookmark)))
    .filter((l) => l && isWeb(l.url))
    .map((l) => ({ name: String(l.name || l.url), url: l.url, ...(l.note ? { note: String(l.note) } : {}) }));
  return { builtIn: typeof raw?.builtIn === 'boolean' ? raw.builtIn : DEFAULT_BOOKMARKS.builtIn, links };
}

export function bookmarkGroups(s: BookmarkSettings): BookmarkGroup[] {
  const groups: BookmarkGroup[] = [{ id: 'mine', title: 'Quick links', items: s.links }];
  if (s.builtIn) groups.push({ id: 'ai', title: 'AI tools', items: AI_TOOLS }, { id: 'learn', title: 'Learn agentic development', items: LEARN_AGENTS });
  return groups;
}

/** Finds a bookmark by a word from its name ("vt link mcp"). Your links win over built-in ones. */
export function findBookmark(s: BookmarkSettings, word: string): Bookmark | undefined {
  const w = word.trim().toLowerCase();
  if (!w) return undefined;
  const all = bookmarkGroups(s).flatMap((g) => g.items);
  return all.find((b) => b.name.toLowerCase() === w) ?? all.find((b) => b.name.toLowerCase().includes(w));
}

/** The Dev Inbox release ViperTerm is tested with, and how to install it (no global npm link needed). */
export const DEV_INBOX_REF = 'v0.5.0';
/** Moves an existing Dev Inbox checkout (main, a branch or an older tag) to the tested tag and builds it. */
export const devInboxUpdate = (dir = '~/dev-inbox') => `cd ${dir} && git fetch --tags origin && git checkout ${DEV_INBOX_REF} && npm ci && npm run build`;
export const DEV_INBOX_INSTALL = `git clone --branch ${DEV_INBOX_REF} https://github.com/nokibuzz/dev-inbox.git ~/dev-inbox
cd ~/dev-inbox && npm ci && npm run build`;

/** True when version a (e.g. "0.2.0") is older than tag b (e.g. "v0.3.0"). Unknown versions are not older. */
export function olderThan(a: string | undefined, b: string): boolean {
  const parse = (v: string) => v.replace(/^v/, '').split('.').map((x) => Number.parseInt(x, 10) || 0);
  if (!a || !/^\d/.test(a)) return false;
  const [x, y] = [parse(a), parse(b)];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0);
  return false;
}

/** The checkout behind "node <dir>/dist/cli.js", else the default ~/dev-inbox. */
export function checkoutDir(cmd: string): string {
  const m = /(?:^|\s)'?([^'\s]+)\/dist\/cli\.js/.exec(cmd);
  return m?.[1] ?? '~/dev-inbox';
}

