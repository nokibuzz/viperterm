import { describe, expect, it } from 'vitest';
import { InboxProcess } from '../src/main/inbox.js';
import { mergeSettings } from '../src/main/settings.js';
import { terminalTheme, THEMES } from '../src/renderer/themes.js';
import { DEFAULT_SETTINGS, THEME_NAMES } from '../src/shared/types.js';

describe('optional Dev Inbox', () => {
  it('keeps command and demo preferences across toggles', () => {
    const devInbox = { enabled: true, command: '/opt/dev-inbox', demo: true };
    const settings = mergeSettings(DEFAULT_SETTINGS, { devInbox });
    const off = mergeSettings(settings, { devInbox: { enabled: false } });
    expect(off.devInbox.enabled).toBe(false);
    expect(mergeSettings(off, { devInbox: { enabled: true } }).devInbox).toEqual(devInbox);
  });

  it('does not discover or run tools while disabled', async () => {
    const unexpected = (): never => { throw new Error('unexpected Dev Inbox access'); };
    const inbox = new InboxProcess({
      enabled: () => false, shell: unexpected, env: unexpected, command: unexpected,
      onEvent: unexpected, onStatus: (s) => expect(s.state).toBe('off'),
    });
    inbox.command = 'previous-command';
    inbox.restart();
    expect(inbox.command).toBeUndefined();
    expect(inbox.resolve()).toBeUndefined();
    expect(await inbox.find()).toEqual([]);
    expect(await inbox.run(['focus', '25'])).toMatchObject({ ok: false });
    expect(await inbox.run(['task', 'list'])).toMatchObject({ ok: false });
  });
});

function luminance(hex: string): number {
  const [r, g, b] = hex.slice(1).match(/../g)!.map((c) => parseInt(c, 16) / 255)
    .map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

describe('midnight', () => {
  it('is selectable without changing the default or the other themes', () => {
    expect(THEME_NAMES).toContain('midnight');
    expect(mergeSettings(DEFAULT_SETTINGS, { theme: 'midnight' }).theme).toBe('midnight');
    expect(DEFAULT_SETTINGS.theme).toBe('graphite');
    expect(THEMES.midnight.minimumContrastRatio).toBe(4.5);
    expect(THEMES.graphite.minimumContrastRatio).toBeUndefined();
    expect(terminalTheme('midnight', true).background).toBe(THEMES.midnight.ui['--bg'] + '00');
  });

  it('keeps text, muted details, ANSI hues and selections legible', () => {
    const { terminal: t, ui } = THEMES.midnight;
    const readable = (fg: string, bg: string) => expect((luminance(fg) + 0.05) / (luminance(bg) + 0.05), fg).toBeGreaterThanOrEqual(4.5);
    for (const color of [t.foreground, t.brightBlack, t.red, t.green, t.yellow, t.blue, t.magenta, t.cyan, t.white, t.brightRed, t.brightGreen, t.brightYellow, t.brightBlue, t.brightMagenta, t.brightCyan, t.brightWhite]) {
      readable(color!, t.background!);
    }
    readable(t.selectionForeground!, t.selectionBackground!);
    for (const key of ['--text', '--muted', '--bad', '--info', '--eye', '--accent']) readable(ui[key], ui['--raised']);
  });
});
