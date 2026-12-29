// electron-builder afterSign hook (macOS). The ad-hoc signature electron-builder writes on the universal
// app was seen to make the app crash at launch (SIGSEGV) while a fresh ad-hoc signature works. So: sign the
// whole bundle again, verify it, and launch it once; a crash here stops the build instead of shipping.
const { execFileSync, spawnSync } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

exports.default = async function afterSign(context) {
  if (context.electronPlatformName !== 'darwin') return;
  const app = join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  execFileSync('codesign', ['--force', '--deep', '--preserve-metadata=entitlements', '--sign', '-', app], { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
  // CI runners may have no window session; the launch check runs on local release builds.
  if (process.env.CI) return;
  // Launch check: the app must still be running after 6 seconds.
  const userData = mkdtempSync(join(tmpdir(), 'viperterm-launch-'));
  const bin = join(app, 'Contents', 'MacOS', context.packager.appInfo.productFilename);
  const r = spawnSync('/bin/sh', ['-c', `"$0" --user-data-dir="$1" & pid=$!; sleep 6; if kill -0 $pid 2>/dev/null; then kill $pid; exit 0; fi; wait $pid; exit 1`, bin, userData], { stdio: 'inherit' });
  rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  if (r.status !== 0) throw new Error(`ViperTerm crashed at launch after signing: ${app}`);
  console.log(`  • after-sign: re-signed and launched ${app}`);
};
