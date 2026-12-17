import type { InboxEvent, InboxSourceHealth, InboxTaskInfo } from '../shared/types.js';

export interface InboxCard {
  id: string;
  bucket: 'now' | 'today' | 'digest';
  rule: string;
  reason: string;
  title: string;
  ref?: string;
  url?: string;
  /** What the card is about: "task", "meeting", "mr", "deploy"… (Dev Inbox 0.4+). */
  kind?: string;
  /** Where it comes from: your named Jira board ("Payments sprint"), "Jira · other", GitLab, Teams… (Dev Inbox 0.5+). */
  category?: string;
  /** Your own task (card id "task:<id>"). */
  task?: InboxTaskInfo;
  at: string;
  synthetic?: boolean;
}

/** The task id of a task card, for Done, Edit and Delete. */
export const taskIdOf = (c: InboxCard): string | undefined => (c.task || c.kind === 'task' ? /^task:([0-9a-f]{3,16})$/i.exec(c.id)?.[1] : undefined);

export interface InboxSession {
  id: string;
  kind: string;
  tool: string;
  where: string;
  state: string;
  waitingFor?: string;
  detail?: string;
  exitCode?: number;
  at: string;
}

export interface InboxState {
  cards: Map<string, InboxCard>;
  sessions: Map<string, InboxSession>;
  /** Health of each source (GitLab, Jira…): a failing query shows here even when other sources work. */
  sources: Map<string, InboxSourceHealth>;
  /** From the stream's first line. */
  version?: string;
  synthetic?: boolean;
  /** False when Dev Inbox has no setup yet (0.4+): the panel shows Setup instead of an empty list. */
  configured?: boolean;
}

export const emptyInbox = (): InboxState => ({ cards: new Map(), sessions: new Map(), sources: new Map() });

/** Apply one Dev Inbox event. Returns a new state object (maps are copied only when touched). */
export function applyEvent(state: InboxState, e: InboxEvent): InboxState {
  switch (e.type) {
    case 'card.added':
    case 'card.changed': {
      const cards = new Map(state.cards);
      const { type: _t, ...card } = e;
      cards.set(e.id, card);
      return { ...state, cards };
    }
    case 'card.removed': {
      const cards = new Map(state.cards);
      cards.delete(e.id);
      return { ...state, cards };
    }
    case 'session': {
      const sessions = new Map(state.sessions);
      const { type: _t, ...s } = e;
      sessions.set(e.id, s);
      return { ...state, sessions };
    }
    case 'session.end': {
      const sessions = new Map(state.sessions);
      sessions.delete(e.id);
      return { ...state, sessions };
    }
    case 'source': {
      const sources = new Map(state.sources);
      const { type: _t, ...h } = e;
      sources.set(e.id, h);
      return { ...state, sources };
    }
    case 'ready':
      return { ...state, version: e.version, synthetic: e.synthetic, configured: e.configured };
    default:
      return state;
  }
}

export const failingSources = (state: InboxState) => [...state.sources.values()].filter((s) => !s.ok);

export const needsYou = (state: InboxState) => [...state.cards.values()].filter((c) => c.bucket === 'now').length + [...state.sessions.values()].filter((s) => s.state === 'waiting' || s.state === 'failed').length;
