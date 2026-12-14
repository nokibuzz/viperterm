import '@xterm/xterm/css/xterm.css';
import { createRoot } from 'react-dom/client';
import { api } from './api.js';
import { App } from './App.js';
import './styles.css';
import { setHomeDir } from './terminals.js';
import { applyUiTheme } from './themes.js';

void (async () => {
  const settings = await api.settings();
  setHomeDir(api.home);
  applyUiTheme(settings.theme);
  createRoot(document.getElementById('root')!).render(<App initialSettings={settings} />);
})();
