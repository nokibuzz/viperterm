import type { ITheme } from '@xterm/xterm';
import type { ThemeName } from '../shared/types.js';

export interface Theme {
  terminal: ITheme;
  ui: Record<string, string>;
}

/** Original palettes. "viper": dark green-black. "daylight": warm light. */
export const THEMES: Record<ThemeName, Theme> = {
  viper: {
    terminal: {
      background: '#0d1210',
      foreground: '#d5e4da',
      cursor: '#3ddc84',
      cursorAccent: '#0d1210',
      selectionBackground: '#2c5240',
      black: '#1b2420',
      red: '#ff6b6b',
      green: '#3ddc84',
      yellow: '#e8c547',
      blue: '#5aa9ff',
      magenta: '#c792ea',
      cyan: '#4dd0c8',
      white: '#c9d6cd',
      brightBlack: '#5b6b62',
      brightRed: '#ff8a8a',
      brightGreen: '#6ff0a6',
      brightYellow: '#ffd866',
      brightBlue: '#82c0ff',
      brightMagenta: '#dcb0ff',
      brightCyan: '#7ae8e0',
      brightWhite: '#f2f7f3',
      overviewRulerBorder: '#1c2622',
    },
    ui: { '--bg': '#0d1210', '--chrome': '#0a0e0c', '--panel': '#111814', '--raised': '#17211c', '--border': '#1f2b25', '--text': '#d5e4da', '--muted': '#7d8f85', '--accent': '#3ddc84', '--accent-ink': '#06140c', '--warn': '#e8c547', '--bad': '#ff6b6b', '--info': '#5aa9ff' },
  },
  daylight: {
    terminal: {
      background: '#f7f8f5',
      foreground: '#24302a',
      cursor: '#1f8f55',
      cursorAccent: '#f7f8f5',
      selectionBackground: '#cde6d6',
      black: '#24302a',
      red: '#c4352f',
      green: '#1f8f55',
      yellow: '#9a7400',
      blue: '#1f62c4',
      magenta: '#8b3fb5',
      cyan: '#13827a',
      white: '#d8ddd8',
      brightBlack: '#6b776f',
      brightRed: '#e0473f',
      brightGreen: '#27a865',
      brightYellow: '#b38900',
      brightBlue: '#2f77e0',
      brightMagenta: '#a356cc',
      brightCyan: '#1a9c92',
      brightWhite: '#ffffff',
      overviewRulerBorder: '#e1e5df',
    },
    ui: { '--bg': '#f7f8f5', '--chrome': '#eceee9', '--panel': '#f1f3ee', '--raised': '#ffffff', '--border': '#d9ddd5', '--text': '#24302a', '--muted': '#68746c', '--accent': '#1f8f55', '--accent-ink': '#ffffff', '--warn': '#9a7400', '--bad': '#c4352f', '--info': '#1f62c4' },
  },
};

export function applyUiTheme(name: ThemeName): void {
  for (const [k, v] of Object.entries(THEMES[name].ui)) document.documentElement.style.setProperty(k, v);
  document.documentElement.dataset.theme = name;
}
