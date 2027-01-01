import { linuxAccelerator } from '../shared/platform.js';
import { app, BrowserWindow, Menu, type MenuItemConstructorOptions } from 'electron';
import type { MenuAction } from '../shared/types.js';

/** App menu. Shortcuts live here so they work even while the terminal or the browser has focus. */
export function buildMenu(opts: { inboxEnabled: boolean; newWindow: () => void; openSettings: () => void }): Menu {
  const send = (action: MenuAction) => () => BrowserWindow.getFocusedWindow()?.webContents.send('menu', action);
  const mac = process.platform === 'darwin';
  const keys = (a: string) => (mac ? a : linuxAccelerator(a));
  const item = (label: string, accelerator: string, action: MenuAction): MenuItemConstructorOptions => ({ label, accelerator: keys(accelerator), click: send(action) });
  const template: MenuItemConstructorOptions[] = [
    {
      label: app.name,
      submenu: [
        { role: 'about' },
        { label: 'Check for Updates…', click: send('check-updates') },
        { type: 'separator' },
        { label: 'Settings…', accelerator: 'CmdOrCtrl+,', click: opts.openSettings },
        ...(mac ? ([{ type: 'separator' }, { role: 'services' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }] as const) : []),
        { type: 'separator' },
        { role: 'quit', accelerator: keys('CmdOrCtrl+Q') },
      ],
    },
    {
      label: 'Shell',
      submenu: [
        item('New Tab', 'CmdOrCtrl+T', 'new-tab'),
        item('New Agent Tab…', 'CmdOrCtrl+Shift+N', 'new-agent'),
        { label: 'New Window', accelerator: keys('CmdOrCtrl+N'), click: opts.newWindow },
        { type: 'separator' },
        item('Split Right', 'CmdOrCtrl+D', 'split-right'),
        item('Split Down', 'CmdOrCtrl+Shift+D', 'split-down'),
        { type: 'separator' },
        item('Rename Tab…', 'CmdOrCtrl+Shift+R', 'rename-tab'),
        item('Close', 'CmdOrCtrl+W', 'close'),
        item('Reopen Closed Pane', 'CmdOrCtrl+Shift+T', 'reopen-closed'),
      ],
    },
    {
      label: 'Edit',
      submenu: [
        // Linux: only copy and paste; Ctrl+Z, Ctrl+X and Ctrl+A belong to the shell.
        ...(mac
          ? ([{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] as const)
          : ([{ role: 'copy', accelerator: 'Ctrl+Shift+C' }, { role: 'paste', accelerator: 'Ctrl+Shift+V' }] as const)),
        { type: 'separator' },
        item('Find…', 'CmdOrCtrl+F', 'find'),
        item('Clear', 'CmdOrCtrl+K', 'clear'),
        item('Copy Last Output', 'CmdOrCtrl+Alt+C', 'copy-output'),
        item('Open Page in Default Browser', 'CmdOrCtrl+Alt+O', 'external-page'),
        item('Next Tab That Needs You', 'CmdOrCtrl+J', 'next-attention'),
        item('Search History…', 'CmdOrCtrl+R', 'history'),
      ],
    },
    {
      label: 'View',
      submenu: [
        item('Command Palette…', 'CmdOrCtrl+Shift+P', 'palette'),
        item('Go to Anything…', 'CmdOrCtrl+P', 'go-to'),
        ...(opts.inboxEnabled ? [item('Inbox', 'CmdOrCtrl+I', 'toggle-inbox')] : []),
        item('Browser', 'CmdOrCtrl+B', 'toggle-browser'),
        item('Activity', 'CmdOrCtrl+Shift+A', 'toggle-activity'),
        item('Environment Links', 'CmdOrCtrl+E', 'toggle-envs'),
        item('Links and Learning', 'CmdOrCtrl+Shift+L', 'toggle-links'),
        item('Guide', 'CmdOrCtrl+Shift+G', 'toggle-guide'),
        { type: 'separator' },
        item('All Tabs on One Screen', 'CmdOrCtrl+Alt+G', 'toggle-board'),
        item('Tabs on the Side or Top', 'CmdOrCtrl+Shift+B', 'toggle-tab-bar'),
        { type: 'separator' },
        item('Previous Command', 'CmdOrCtrl+Up', 'prompt-prev'),
        item('Next Command', 'CmdOrCtrl+Down', 'prompt-next'),
        { type: 'separator' },
        item('Bigger Text', 'CmdOrCtrl+=', 'font-bigger'),
        item('Smaller Text', 'CmdOrCtrl+-', 'font-smaller'),
        item('Actual Size', 'CmdOrCtrl+0', 'font-reset'),
        { type: 'separator' },
        { role: 'togglefullscreen' },
        { role: 'toggleDevTools', accelerator: mac ? 'Alt+CmdOrCtrl+I' : 'F12' },
      ],
    },
    {
      label: 'Window',
      submenu: [
        item('Next Tab', 'CmdOrCtrl+Shift+]', 'next-tab'),
        item('Previous Tab', 'CmdOrCtrl+Shift+[', 'prev-tab'),
        { type: 'separator' },
        item('Focus Pane Left', 'CmdOrCtrl+Alt+Left', 'focus-left'),
        item('Focus Pane Right', 'CmdOrCtrl+Alt+Right', 'focus-right'),
        item('Focus Pane Up', 'CmdOrCtrl+Alt+Up', 'focus-up'),
        item('Focus Pane Down', 'CmdOrCtrl+Alt+Down', 'focus-down'),
        item('Back to Previous Pane', 'CmdOrCtrl+Alt+[', 'pane-back'),
        item('Forward to Next Pane', 'CmdOrCtrl+Alt+]', 'pane-forward'),
        { type: 'separator' },
        item('Zoom Pane', 'CmdOrCtrl+Shift+Enter', 'zoom-pane'),
        item('Balance Splits', 'CmdOrCtrl+Ctrl+=', 'balance-splits'),
        item('Move Tab Left', 'CmdOrCtrl+Alt+Shift+Left', 'move-tab-left'),
        item('Move Tab Right', 'CmdOrCtrl+Alt+Shift+Right', 'move-tab-right'),
        { type: 'separator' },
        ...Array.from({ length: 9 }, (_, i) => item(`Tab ${i + 1}`, `CmdOrCtrl+${i + 1}`, `tab-${i + 1}` as MenuAction)),
        { type: 'separator' },
        ...(mac ? ([{ role: 'minimize' }, { role: 'zoom' }, { role: 'front' }] as const) : []),
      ],
    },
  ];
  return Menu.buildFromTemplate(template);
}
