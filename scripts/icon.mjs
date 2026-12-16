// App icon: a black bezel around a green "screen" of viper skin with a faint red zigzag, the realistic
// viper (shared with ViperCue) in the top-left corner and the terminal prompt in the bottom-right corner:
// a green chevron and a red cursor. Renders build/icon.png and build/icon.icns (macOS: sips + iconutil).
import { Resvg } from '@resvg/resvg-js';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const snake = readFileSync('build/snake.png').toString('base64');
const S = { x: 150, y: 150, w: 724, h: 724, r: 138 }; // the screen inside the bezel
const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bezel" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1c1d1c"/><stop offset="0.5" stop-color="#0a0b0a"/><stop offset="1" stop-color="#000000"/>
    </linearGradient>
    <linearGradient id="bezelEdge" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.22"/><stop offset="0.5" stop-color="#ffffff" stop-opacity="0.04"/><stop offset="1" stop-color="#ffffff" stop-opacity="0.1"/>
    </linearGradient>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#173322"/><stop offset="1" stop-color="#06110b"/>
    </linearGradient>
    <radialGradient id="scale" cx="0.5" cy="0.9" r="0.75">
      <stop offset="0" stop-color="#2f8553"/><stop offset="0.7" stop-color="#18432b"/><stop offset="1" stop-color="#0d2216"/>
    </radialGradient>
    <radialGradient id="glow" cx="0.3" cy="0.28" r="0.7">
      <stop offset="0" stop-color="#3ddc84" stop-opacity="0.2"/><stop offset="1" stop-color="#3ddc84" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="vignette" cx="0.5" cy="0.5" r="0.72">
      <stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.6"/>
    </radialGradient>
    <linearGradient id="glare" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity="0.07"/><stop offset="0.45" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
    <!-- viper skin: fish-scale rows, each row drawn under the one above it -->
    <pattern id="skin" width="56" height="56" patternUnits="userSpaceOnUse" x="${S.x}" y="${S.y}">
      <g fill="url(#scale)" stroke="#5be39a" stroke-opacity="0.3" stroke-width="2">
        <circle cx="0" cy="56" r="28"/><circle cx="56" cy="56" r="28"/>
        <circle cx="28" cy="28" r="28"/>
        <circle cx="0" cy="0" r="28"/><circle cx="56" cy="0" r="28"/>
      </g>
    </pattern>
    <radialGradient id="redScale" cx="0.5" cy="0.9" r="0.75">
      <stop offset="0" stop-color="#d42a33"/><stop offset="0.7" stop-color="#7a1218"/><stop offset="1" stop-color="#3d070b"/>
    </radialGradient>
    <pattern id="redSkin" width="56" height="56" patternUnits="userSpaceOnUse" x="${S.x}" y="${S.y}">
      <g fill="url(#redScale)" stroke="#ff8a8a" stroke-opacity="0.35" stroke-width="2">
        <circle cx="0" cy="56" r="28"/><circle cx="56" cy="56" r="28"/>
        <circle cx="28" cy="28" r="28"/>
        <circle cx="0" cy="0" r="28"/><circle cx="56" cy="0" r="28"/>
      </g>
    </pattern>
    <!-- where the red scales show: a viper's dorsal zigzag between the viper and the prompt -->
    <mask id="zigzag" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024">
      <path d="M60 655 L150 572 L240 655 L330 572 L420 655 L510 572 L600 655 L690 572 L780 655 L870 572 L960 655" fill="none" stroke="#fff" stroke-width="36" stroke-linejoin="miter"/>
    </mask>
    <clipPath id="screen"><rect x="${S.x}" y="${S.y}" width="${S.w}" height="${S.h}" rx="${S.r}"/></clipPath>
    <clipPath id="tile"><rect x="100" y="100" width="824" height="824" rx="186"/></clipPath>
  </defs>
  <!-- bezel -->
  <g clip-path="url(#tile)">
    <rect x="100" y="100" width="824" height="824" fill="url(#bezel)"/>
  </g>
  <rect x="102" y="102" width="820" height="820" rx="184" fill="none" stroke="url(#bezelEdge)" stroke-width="4"/>
  <!-- screen -->
  <g clip-path="url(#screen)">
    <rect x="${S.x}" y="${S.y}" width="${S.w}" height="${S.h}" fill="url(#bg)"/>
    <rect x="${S.x}" y="${S.y}" width="${S.w}" height="${S.h}" fill="url(#skin)" opacity="0.82"/>
    <rect x="${S.x}" y="${S.y}" width="${S.w}" height="${S.h}" fill="url(#redSkin)" mask="url(#zigzag)" opacity="0.78"/>
    <rect x="${S.x}" y="${S.y}" width="${S.w}" height="${S.h}" fill="url(#glow)"/>
    <rect x="${S.x}" y="${S.y}" width="${S.w}" height="${S.h}" fill="url(#vignette)"/>
    <!-- the viper, top-left -->
    <image x="178" y="170" width="330" height="330" xlink:href="data:image/png;base64,${snake}"/>
    <!-- the prompt, bottom-right: a green chevron and a red cursor -->
    <path d="M574 690 L660 750 L574 810" fill="none" stroke="#3ddc84" stroke-width="38" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="696" y="774" width="128" height="38" rx="11" fill="#ff4d4d"/>
    <rect x="${S.x}" y="${S.y}" width="${S.w}" height="${S.h}" fill="url(#glare)"/>
  </g>
  <rect x="${S.x}" y="${S.y}" width="${S.w}" height="${S.h}" rx="${S.r}" fill="none" stroke="#000" stroke-opacity="0.6" stroke-width="4"/>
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
