// Render build/icon.svg to build/icon.png and build/icon.icns (macOS: sips + iconutil).
import { Resvg } from '@resvg/resvg-js';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const png = new Resvg(readFileSync('build/icon.svg'), { fitTo: { mode: 'width', value: 1024 } }).render().asPng();
writeFileSync('build/icon.png', png);
const set = 'build/icon.iconset';
rmSync(set, { recursive: true, force: true });
mkdirSync(set);
for (const size of [16, 32, 128, 256, 512]) {
  for (const scale of [1, 2]) {
    const px = size * scale;
    const name = `${set}/icon_${size}x${size}${scale === 2 ? '@2x' : ''}.png`;
    execFileSync('sips', ['-z', String(px), String(px), 'build/icon.png', '--out', name], { stdio: 'ignore' });
  }
}
execFileSync('iconutil', ['-c', 'icns', set, '-o', 'build/icon.icns']);
rmSync(set, { recursive: true, force: true });
console.log('build/icon.png, build/icon.icns');
