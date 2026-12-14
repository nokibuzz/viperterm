// App icon: viper skin as the background, the realistic viper (shared with ViperCue) in the
// top-left corner, and the terminal prompt: a green chevron and a red cursor.
// Renders build/icon.png and build/icon.icns (macOS: sips + iconutil).
import { Resvg } from '@resvg/resvg-js';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const snake = readFileSync('build/snake.png').toString('base64');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#16271d"/><stop offset="1" stop-color="#050807"/>
    </linearGradient>
    <radialGradient id="scale" cx="0.5" cy="0.9" r="0.75">
      <stop offset="0" stop-color="#2c7a4e"/><stop offset="0.7" stop-color="#173d28"/><stop offset="1" stop-color="#0d2016"/>
    </radialGradient>
    <radialGradient id="glow" cx="0.28" cy="0.3" r="0.65">
      <stop offset="0" stop-color="#3ddc84" stop-opacity="0.18"/><stop offset="1" stop-color="#3ddc84" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="vignette" cx="0.5" cy="0.5" r="0.75">
      <stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.55"/>
    </radialGradient>
    <!-- viper skin: fish-scale rows, each row drawn under the one above it -->
    <pattern id="skin" width="64" height="64" patternUnits="userSpaceOnUse">
      <circle cx="0" cy="64" r="32" fill="url(#scale)" stroke="#3ddc84" stroke-opacity="0.28" stroke-width="2"/><circle cx="64" cy="64" r="32" fill="url(#scale)" stroke="#3ddc84" stroke-opacity="0.28" stroke-width="2"/>
      <circle cx="32" cy="32" r="32" fill="url(#scale)" stroke="#3ddc84" stroke-opacity="0.28" stroke-width="2"/>
      <circle cx="0" cy="0" r="32" fill="url(#scale)" stroke="#3ddc84" stroke-opacity="0.28" stroke-width="2"/><circle cx="64" cy="0" r="32" fill="url(#scale)" stroke="#3ddc84" stroke-opacity="0.28" stroke-width="2"/>
    </pattern>
    <clipPath id="tile"><rect x="100" y="100" width="824" height="824" rx="186"/></clipPath>
  </defs>
  <g clip-path="url(#tile)">
    <rect x="100" y="100" width="824" height="824" fill="url(#bg)"/>
    <rect x="100" y="100" width="824" height="824" fill="url(#skin)" opacity="0.75"/>
    <rect x="100" y="100" width="824" height="824" fill="url(#glow)"/>
    <rect x="100" y="100" width="824" height="824" fill="url(#vignette)"/>
    <!-- the viper sits in the top-left corner, about a sixth of the tile -->
    <image x="150" y="150" width="340" height="340" xlink:href="data:image/png;base64,${snake}"/>
    <!-- the prompt: a green chevron and a red cursor -->
    <path d="M196 652 L290 720 L196 788" fill="none" stroke="#3ddc84" stroke-width="40" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="336" y="752" width="170" height="40" rx="12" fill="#ff4d4d"/>
  </g>
  <rect x="100" y="100" width="824" height="824" rx="186" fill="none" stroke="#3ddc84" stroke-opacity="0.35" stroke-width="6"/>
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
