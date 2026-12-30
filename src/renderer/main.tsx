import { linuxText } from '../shared/platform.js';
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

document.documentElement.classList.add(`platform-${api.platform}`);
// Linux: key names and "Finder" in the interface read as they are there. Terminal output is left alone.
if (api.platform === 'linux') {
  const fix = (node: Node) => {
    if (node instanceof Element) {
      if (node.closest('.xterm')) return;
      for (const name of ['title', 'aria-label', 'placeholder']) {
        const value = node.getAttribute(name);
        if (value && linuxText(value) !== value) node.setAttribute(name, linuxText(value));
      }
      node.childNodes.forEach(fix);
    } else if (node.nodeType === Node.TEXT_NODE && node.nodeValue && !node.parentElement?.closest('.xterm') && linuxText(node.nodeValue) !== node.nodeValue) node.nodeValue = linuxText(node.nodeValue);
  };
  new MutationObserver((changes) => {
    for (const c of changes) {
      if (c.type === 'childList') c.addedNodes.forEach(fix);
      else fix(c.target);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['title', 'aria-label', 'placeholder'] });
}
