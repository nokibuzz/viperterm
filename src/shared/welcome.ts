import { compareVersions } from './update.js';

/** What the first window shows on start: the tour (first install), the news (after an update) or nothing. */
export type Welcome = { kind: 'tour' } | { kind: 'news'; from: string };

/** Kept in state.json. `tour` stays pending until you finish or skip it. */
export interface AppState {
  version?: string;
  tour?: 'pending';
}

/** The last version without state.json. */
const BEFORE_STATE = '0.8.2';

/** `used`: ViperTerm ran on this Mac before (it left a session, settings or history). */
export function welcomeFor(state: AppState | undefined, used: boolean, current: string): Welcome | undefined {
  if (state?.tour === 'pending' || (!state && !used)) return { kind: 'tour' };
  const from = state?.version ?? BEFORE_STATE;
  return newsSince(from, current).length ? { kind: 'news', from } : undefined;
}

export interface News {
  version: string;
  items: { title: string; text: string }[];
}

/** Newest first. Add an entry for each release that has something to show. */
export const NEWS: News[] = [
  {
    version: '1.1.0',
    items: [
      { title: 'Much lighter when idle', text: 'Nothing moves all the time any more, so an idle window uses about a tenth of the processor time it did. Vipi moves when something happens or you point at it.' },
      { title: 'Tab marks you can read at a glance', text: 'Hollow: working. Full green: done. Yellow with a halo: waits for your answer. Red cross: failed.' },
      { title: 'Full animations, if you want them', text: 'The palette (⇧⌘P, Full animations) brings the pulsing tab marks back, for more processor time.' },
    ],
  },
  {
    version: '0.12.0',
    items: [
      { title: 'All tabs on one screen', text: '⌥⌘G, or the grid button under the tabs. Drag a tile by its title to move it, drag the lines to resize, or drag one tab from the list next to another. ⌥⌘G again: one tab at a time.' },
      { title: 'Vipi tells you when another tab is done', text: 'It turns red when a command or an agent’s turn ends elsewhere. Click it to go there. Seven quick clicks call the big viper.' },
      { title: 'Pictures from a path', text: '⌘+click the path of a picture, from any agent or tool, to see it right here. vt show photo.png does the same.' },
      { title: 'Load widget', text: 'CPU, memory and disk over the corner of the terminal when either of the first two reaches 80%. The palette (⇧⌘P, Load widget) keeps it always or turns it off.' },
      { title: 'Dev Inbox is off by default', text: 'Turn it on in the palette: Enable Dev Inbox.' },
    ],
  },
  {
    version: '0.11.0',
    items: [{ title: 'Pictures in the terminal', text: 'Claude Code shows the images it reads right in the conversation, and imgcat and chafa work too. Open a new tab or restart claude to get them.' }],
  },
  {
    version: '0.10.0',
    items: [
      { title: 'Open files from the terminal', text: '⌘+click a file path and it opens in your editor, at the line it names. ⇧⌘+click shows it in Finder. Programs and binaries are only shown, never run.' },
      { title: 'ViperTerm on Linux', text: 'A .deb and a .tar.gz for x86_64, installed with the same command as on the Mac.' },
    ],
  },
  {
    version: '0.9.1',
    items: [
      { title: 'Links open in your browser', text: '⌘+click a link in the terminal and it opens in your default browser, without a warning. ⇧⌘+click uses the browser panel; the palette (Links open in) switches the two.' },
    ],
  },
  {
    version: '0.9.0',
    items: [
      { title: 'Tabs on the side', text: 'Your tabs are now a list on the left, with the topic and status of each. ⇧⌘B moves them back to the top.' },
      { title: 'Your own tab names', text: 'Double-click a tab or press ⇧⌘R. An empty name brings the automatic one back.' },
      { title: 'Icons that follow your work', text: 'A tab shows the agent, the tool that runs (npm, git, Docker…) or the project (React, Java…). Otherwise the viper keeps an eye on it.' },
      { title: 'Update button', text: 'The button at the top right lights up when a new version is out. Click it to download, then restart.' },
    ],
  },
];

/** News after `from`, up to `current`. */
export function newsSince(from: string, current: string, all: News[] = NEWS): News[] {
  return all.filter((n) => compareVersions(n.version, from) > 0 && compareVersions(n.version, current) <= 0);
}
