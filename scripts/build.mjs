// Build: main and preload with esbuild (CommonJS for Electron), the page with Vite.
import { build as esbuild } from 'esbuild';
import { build as vite } from 'vite';
import { cpSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

rmSync('dist', { recursive: true, force: true });
const common = { bundle: true, platform: 'node', target: 'node22', format: 'cjs', sourcemap: true, external: ['electron', 'node-pty'], logLevel: 'warning' };
await esbuild({ ...common, entryPoints: ['src/main/main.ts'], outfile: 'dist/main/main.js' });
await esbuild({ ...common, entryPoints: ['src/preload/preload.ts'], outfile: 'dist/preload/preload.js' });
await vite({ configFile: 'vite.config.mts', logLevel: 'warn' });
// Shell assist: our scripts and the vendored zsh plugins (copied to the user's data folder on start).
cpSync('shell', 'dist/shell', { recursive: true });
cpSync('vendor/shell', 'dist/shell/plugins', { recursive: true });
// The macOS native module (Entra SSO for the browser panel): one universal binary.
execFileSync(process.execPath, ['scripts/native.mjs'], { stdio: 'inherit' });
console.log('built dist/');
