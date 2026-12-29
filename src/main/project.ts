import { readdir, readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { projectKind } from '../shared/project.js';
import type { TabIconId } from '../shared/tabs.js';

/** The kind of project a folder belongs to: the nearest folder that tells, up to the git root. Never your home folder. */
export async function findProject(cwd: string, root: string | undefined, home: string): Promise<TabIconId | undefined> {
  for (let dir = cwd, i = 0; i < 12 && dir !== home && dir !== '/'; dir = dirname(dir), i++) {
    try {
      const files = await readdir(dir);
      const pkg = join(dir, 'package.json');
      const text = files.includes('package.json') && (await stat(pkg)).size < 1_000_000 ? await readFile(pkg, 'utf8') : undefined;
      const kind = projectKind(files, text);
      if (kind) return kind;
    } catch {
      // a folder we may not read tells nothing
    }
    if (!root || dir === root) return undefined;
  }
  return undefined;
}
