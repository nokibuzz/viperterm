import type { InboxEvent, InboxSourceHealth } from '../shared/types.js';

export interface InboxCard {
  id: string;
  bucket: 'now' | 'today' | 'digest';
  rule: string;
  reason: string;
  title: string;
  ref?: string;
  url?: string;
  at: string;
  synthetic?: boolean;
}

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
      return { ...state, version: e.version, synthetic: e.synthetic };
    default:
      return state;
  }
}

export const failingSources = (state: InboxState) => [...state.sources.values()].filter((s) => !s.ok);

export const needsYou = (state: InboxState) => [...state.cards.values()].filter((c) => c.bucket === 'now').length + [...state.sessions.values()].filter((s) => s.state === 'waiting' || s.state === 'failed').length;
