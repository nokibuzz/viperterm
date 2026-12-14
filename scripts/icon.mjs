// App icon: a terminal window themed with viper scales. The realistic viper (shared with ViperCue)
// sits in the top-left corner of the screen; a green prompt and a red cursor fill the rest.
// Renders build/icon.png and build/icon.icns (macOS: sips + iconutil).
import { Resvg } from '@resvg/resvg-js';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const snake = readFileSync('build/snake.png').toString('base64');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#14231b"/><stop offset="1" stop-color="#050807"/>
    </linearGradient>
    <linearGradient id="bar" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#22362b"/><stop offset="1" stop-color="#17251d"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.3" cy="0.35" r="0.6">
      <stop offset="0" stop-color="#3ddc84" stop-opacity="0.22"/><stop offset="1" stop-color="#3ddc84" stop-opacity="0"/>
    </radialGradient>
    <!-- viper scales: overlapping arcs, the terminal's own theme -->
    <pattern id="scales" width="64" height="56" patternUnits="userSpaceOnUse">
      <path d="M0 28 Q16 0 32 28 Q48 0 64 28 M-32 56 Q-16 28 0 56 Q16 28 32 56 Q48 28 64 56 Q80 28 96 56" fill="none" stroke="#3ddc84" stroke-opacity="0.16" stroke-width="3"/>
    </pattern>
    <clipPath id="tile"><rect x="100" y="100" width="824" height="824" rx="186"/></clipPath>
  </defs>
  <g clip-path="url(#tile)">
    <rect x="100" y="100" width="824" height="824" fill="url(#bg)"/>
    <rect x="100" y="214" width="824" height="710" fill="url(#scales)"/>
    <rect x="100" y="214" width="824" height="710" fill="url(#glow)"/>
    <!-- window bar -->
    <rect x="100" y="100" width="824" height="114" fill="url(#bar)"/>
    <rect x="100" y="212" width="824" height="4" fill="#3ddc84" fill-opacity="0.25"/>
    <circle cx="206" cy="157" r="21" fill="#ff4d4d"/>
    <circle cx="270" cy="157" r="21" fill="#f0a43a"/>
    <circle cx="334" cy="157" r="21" fill="#3ddc84"/>
    <!-- the viper sits in the top-left corner of the screen, about a sixth of it -->
    <image x="148" y="246" width="320" height="320" xlink:href="data:image/png;base64,${snake}"/>
    <!-- terminal output next to it -->
    <rect x="512" y="300" width="300" height="24" rx="12" fill="#9fe8bf" fill-opacity="0.32"/>
    <rect x="512" y="360" width="220" height="24" rx="12" fill="#9fe8bf" fill-opacity="0.24"/>
    <rect x="512" y="420" width="260" height="24" rx="12" fill="#9fe8bf" fill-opacity="0.18"/>
    <rect x="512" y="480" width="150" height="24" rx="12" fill="#ff4d4d" fill-opacity="0.45"/>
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
