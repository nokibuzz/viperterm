// App icon: the realistic viper (shared with ViperCue) on a dark tile, with a terminal prompt mark.
// Renders build/icon.png and build/icon.icns (macOS: sips + iconutil).
import { Resvg } from '@resvg/resvg-js';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const snake = readFileSync('build/snake.png').toString('base64');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#13201a"/><stop offset="1" stop-color="#050807"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.45" cy="0.42" r="0.55">
      <stop offset="0" stop-color="#3ddc84" stop-opacity="0.28"/><stop offset="1" stop-color="#3ddc84" stop-opacity="0"/>
    </radialGradient>
    <pattern id="scales" width="56" height="48" patternUnits="userSpaceOnUse">
      <path d="M0 24 Q14 0 28 24 Q42 0 56 24 M-28 48 Q-14 24 0 48 Q14 24 28 48 Q42 24 56 48 Q70 24 84 48" fill="none" stroke="#3ddc84" stroke-opacity="0.07" stroke-width="2"/>
    </pattern>
    <clipPath id="tile"><rect x="100" y="100" width="824" height="824" rx="186"/></clipPath>
  </defs>
  <g clip-path="url(#tile)">
    <rect x="100" y="100" width="824" height="824" fill="url(#bg)"/>
    <rect x="100" y="100" width="824" height="824" fill="url(#scales)"/>
    <rect x="100" y="100" width="824" height="824" fill="url(#glow)"/>
    <image x="150" y="130" width="700" height="700" xlink:href="data:image/png;base64,${snake}"/>
  </g>
  <rect x="100" y="100" width="824" height="824" rx="186" fill="none" stroke="#3ddc84" stroke-opacity="0.3" stroke-width="6"/>
  <!-- the terminal mark: a green prompt and a red cursor -->
  <rect x="610" y="730" width="250" height="130" rx="34" fill="#070b09" stroke="#3ddc84" stroke-opacity="0.5" stroke-width="5"/>
  <path d="M652 762 L700 795 L652 828" fill="none" stroke="#3ddc84" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="728" y="812" width="96" height="22" rx="8" fill="#ff4d4d"/>
</svg>`;
writeFileSync('build/icon.svg', svg.replace(snake, 'SNAKE_PNG_BASE64'));
const png = new Resvg(svg, { fitTo: { mode: 'width', value: 1024 } }).render().asPng();
writeFileSync('build/icon.png', png);
const set = 'build/icon.iconset';
rmSync(set, { recursive: true, force: true });
mkdirSync(set);
for (const size of [16, 32, 128, 256, 512]) {
  for (const scale of [1, 2]) {
    const px = size * scale;
    execFileSync('sips', ['-z', String(px), String(px), 'build/icon.png', '--out', `${set}/icon_${size}x${size}${scale === 2 ? '@2x' : ''}.png`], { stdio: 'ignore' });
  }
}
execFileSync('iconutil', ['-c', 'icns', set, '-o', 'build/icon.icns']);
rmSync(set, { recursive: true, force: true });
console.log('build/icon.png, build/icon.icns');
