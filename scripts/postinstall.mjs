// npm drops the execute bit on node-pty's prebuilt spawn-helper; without it no shell can start.
import { chmodSync, existsSync, readdirSync } from 'node:fs';

const dir = 'node_modules/node-pty/prebuilds';
if (existsSync(dir)) {
  for (const arch of readdirSync(dir)) {
    const helper = `${dir}/${arch}/spawn-helper`;
    if (existsSync(helper)) chmodSync(helper, 0o755);
  }
}
