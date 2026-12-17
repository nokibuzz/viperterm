// Builds the macOS native module (Microsoft Entra SSO for the browser panel) as one universal N-API binary.
// N-API is stable across Node and Electron versions, so it needs only the Node headers, not Electron's.
// On other systems, or without Xcode's command line tools, it is skipped: the panel then works without it.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const out = 'dist/native/entra_sso.node';
if (process.platform !== 'darwin') {
  console.log('native: skipped (not macOS)');
  process.exit(0);
}
const include = join(dirname(dirname(process.execPath)), 'include', 'node');
if (!existsSync(join(include, 'node_api.h'))) {
  console.error(`native: Node headers not found in ${include}; the Entra SSO module is not built`);
  process.exit(process.env.CI ? 1 : 0);
}
mkdirSync(dirname(out), { recursive: true });
execFileSync(
  'clang++',
  [
    '-bundle', '-undefined', 'dynamic_lookup',
    '-arch', 'arm64', '-arch', 'x86_64',
    '-mmacosx-version-min=12.0',
    '-std=c++17', '-fobjc-arc', '-O2', '-Wall',
    '-DNODE_GYP_MODULE_NAME=entra_sso', '-DNAPI_VERSION=8',
    '-I', include,
    'native/entra_sso.mm',
    '-framework', 'Foundation', '-framework', 'AuthenticationServices',
    '-o', out,
  ],
  { stdio: 'inherit' },
);
console.log(`native: ${out}`);
