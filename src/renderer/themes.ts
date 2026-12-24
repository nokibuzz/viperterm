import type { ITheme } from '@xterm/xterm';
import type { ThemeName } from '../shared/types.js';

export interface Theme {
  terminal: ITheme;
  /** Let xterm lift low-contrast text even when a program supplies its own RGB colors. */
  minimumContrastRatio?: number;
  ui: Record<string, string>;
  /** Color of the faint scale pattern behind everything. */
  scale: string;
}

/**
 * Original palettes. Green is the viper, red its venom, amber its eyes. "matrix" is green on black, for fun.
 */
export const THEMES: Record<ThemeName, Theme> = {
  /** The default: clean neutral gray, no scale pattern, only the faint viper in the corner. */
  graphite: {
    terminal: {
      background: '#232323',
      foreground: '#e3e3e3',
      cursor: '#3ddc84',
      cursorAccent: '#232323',
      selectionBackground: '#4a4a4a',
      black: '#1c1c1c',
      red: '#e5605c',
      green: '#7fcf8b',
      yellow: '#e6c46e',
      blue: '#7ea8d8',
      magenta: '#c19ad8',
      cyan: '#79c6c0',
      white: '#cfcfcf',
      brightBlack: '#6e6e6e',
      brightRed: '#f07c78',
      brightGreen: '#9be0a5',
      brightYellow: '#f2d68e',
      brightBlue: '#9cc0ea',
      brightMagenta: '#d5b4e8',
      brightCyan: '#97dad5',
      brightWhite: '#f5f5f5',
      overviewRulerBorder: '#2c2c2c',
    },
    ui: { '--bg': '#232323', '--chrome': '#1b1b1b', '--panel': '#262626', '--raised': '#2f2f2f', '--border': '#383838', '--text': '#e3e3e3', '--muted': '#8f8f8f', '--accent': '#3ddc84', '--accent-deep': '#1f9d58', '--accent-ink': '#04120a', '--eye': '#e6c46e', '--bad': '#e5605c', '--info': '#7ea8d8' },
    scale: 'none',
  },
  /** Cool slate and soft white for long reads, with distinct diff, code and tool output colors. */
  midnight: {
    minimumContrastRatio: 4.5,
    terminal: {
      background: '#141923',
      foreground: '#dce4f2',
      cursor: '#7fe4d3',
      cursorAccent: '#141923',
      selectionBackground: '#354d70',
      selectionForeground: '#f6f9ff',
      black: '#252e40',
      red: '#ff808f',
      green: '#85d697',
      yellow: '#efbd72',
      blue: '#83b4ff',
      magenta: '#c59aff',
      cyan: '#60cddb',
      white: '#c6cfdf',
      brightBlack: '#8d9cb5',
      brightRed: '#ffa99e',
      brightGreen: '#a5efb4',
      brightYellow: '#ffe09b',
      brightBlue: '#acd3ff',
      brightMagenta: '#e3baff',
      brightCyan: '#92ebe6',
      brightWhite: '#f6f9ff',
      overviewRulerBorder: '#283448',
    },
    ui: { '--bg': '#141923', '--chrome': '#10141d', '--panel': '#192130', '--raised': '#253146', '--border': '#35435b', '--text': '#dce4f2', '--muted': '#a4b4cc', '--accent': '#7fe4d3', '--accent-deep': '#338f88', '--accent-ink': '#0e1b22', '--eye': '#efbd72', '--bad': '#ff808f', '--info': '#83b4ff' },
    scale: 'none',
  },
  viper: {
    terminal: {
      background: '#0b100d',
      foreground: '#d5e4da',
      cursor: '#3ddc84',
      cursorAccent: '#0b100d',
      selectionBackground: '#2c5240',
      black: '#18221d',
      red: '#ff4d4d',
      green: '#3ddc84',
      yellow: '#f0a43a',
      blue: '#5aa9ff',
      magenta: '#c792ea',
      cyan: '#4dd0c8',
      white: '#c9d6cd',
      brightBlack: '#5b6b62',
      brightRed: '#ff7a7a',
      brightGreen: '#6ff0a6',
      brightYellow: '#ffc56b',
      brightBlue: '#82c0ff',
      brightMagenta: '#dcb0ff',
      brightCyan: '#7ae8e0',
      brightWhite: '#f2f7f3',
      overviewRulerBorder: '#1a251f',
    },
    ui: { '--bg': '#0b100d', '--chrome': '#070b09', '--panel': '#0e1511', '--raised': '#152019', '--border': '#1d2a22', '--text': '#d5e4da', '--muted': '#7a8e82', '--accent': '#3ddc84', '--accent-deep': '#1f9d58', '--accent-ink': '#04120a', '--eye': '#f0a43a', '--bad': '#ff4d4d', '--info': '#5aa9ff' },
    scale: '#3ddc84',
  },
  daylight: {
    terminal: {
      background: '#f6f8f4',
      foreground: '#22302a',
      cursor: '#1f8f55',
      cursorAccent: '#f6f8f4',
      selectionBackground: '#cde6d6',
      black: '#22302a',
      red: '#c62f2f',
      green: '#1f8f55',
      yellow: '#a8620c',
      blue: '#1f62c4',
      magenta: '#8b3fb5',
      cyan: '#13827a',
      white: '#d8ddd8',
      brightBlack: '#6b776f',
      brightRed: '#e0473f',
      brightGreen: '#27a865',
      brightYellow: '#c27410',
      brightBlue: '#2f77e0',
      brightMagenta: '#a356cc',
      brightCyan: '#1a9c92',
      brightWhite: '#ffffff',
      overviewRulerBorder: '#e1e5df',
    },
    ui: { '--bg': '#f6f8f4', '--chrome': '#e9ede6', '--panel': '#eff2ec', '--raised': '#ffffff', '--border': '#d6dcd2', '--text': '#22302a', '--muted': '#66736b', '--accent': '#1f8f55', '--accent-deep': '#16703f', '--accent-ink': '#ffffff', '--eye': '#a8620c', '--bad': '#c62f2f', '--info': '#1f62c4' },
    scale: '#1f8f55',
  },
  matrix: {
    terminal: {
      background: '#000000',
      foreground: '#39ff6a',
      cursor: '#39ff6a',
      cursorAccent: '#000000',
      selectionBackground: '#0f4d22',
      black: '#000000',
      red: '#ff4d4d',
      green: '#39ff6a',
      yellow: '#b6ff4d',
      blue: '#2fd17a',
      magenta: '#7dffb0',
      cyan: '#4dffc3',
      white: '#a8ffbf',
      brightBlack: '#1f6b35',
      brightRed: '#ff7a7a',
      brightGreen: '#8affa6',
      brightYellow: '#d4ff8a',
      brightBlue: '#5cf0a0',
      brightMagenta: '#a6ffcc',
      brightCyan: '#8affe0',
      brightWhite: '#e6ffec',
      overviewRulerBorder: '#062b12',
    },
    ui: { '--bg': '#000000', '--chrome': '#000000', '--panel': '#020a04', '--raised': '#06170b', '--border': '#0b2f15', '--text': '#8affa6', '--muted': '#2fa356', '--accent': '#39ff6a', '--accent-deep': '#16a33f', '--accent-ink': '#000000', '--eye': '#b6ff4d', '--bad': '#ff4d4d', '--info': '#4dffc3' },
    scale: '#39ff6a',
  },
};

/** The terminal theme; with background art on, the terminal is see-through so the scales show behind it. */
export function terminalTheme(name: ThemeName, art: boolean): ITheme {
  const t = THEMES[name].terminal;
  // Retain the background RGB for contrast calculations under transparent panes.
  return art ? { ...t, background: `${t.background}00` } : t;
}

const scales = (color: string, opacity: number) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='44' height='38'><path d='M0 19 Q11 0 22 19 Q33 0 44 19 M-22 38 Q-11 19 0 38 Q11 19 22 38 Q33 19 44 38 Q55 19 66 38' fill='none' stroke='${color}' stroke-opacity='${opacity}' stroke-width='1.2'/></svg>`)}")`;

export function applyUiTheme(name: ThemeName, art = true): void {
  const root = document.documentElement;
  for (const [k, v] of Object.entries(THEMES[name].ui)) root.style.setProperty(k, v);
  const plain = THEMES[name].scale === 'none';
  root.style.setProperty('--scales', plain ? 'none' : scales(THEMES[name].scale, name === 'daylight' ? 0.09 : 0.06));
  root.style.setProperty('--scales-strong', plain ? 'none' : scales(THEMES[name].scale, name === 'daylight' ? 0.16 : 0.13));
  root.dataset.theme = name;
  root.dataset.art = art ? 'on' : 'off';
}
