/** Updates from the GitHub releases of ViperTerm. Pure functions, tested in test/. */

export const REPO = 'nokibuzz/viperterm';
export const RELEASE_FEED = `https://api.github.com/repos/${REPO}/releases/latest`;
const DOWNLOADS = `https://github.com/${REPO}/releases/download/`;

export interface Release {
  version: string;
  /** The universal zip. */
  url: string;
  /** Hex SHA-256 that GitHub computed for the zip. */
  sha256: string;
  size: number;
}

export interface UpdateState {
  /** The version that runs now. */
  current: string;
  /** available: click to download. ready: downloaded and checked, restart to use it. */
  status: 'idle' | 'checking' | 'latest' | 'available' | 'downloading' | 'ready' | 'installing' | 'error';
  latest?: string;
  /** 0–100 while downloading. */
  progress?: number;
  error?: string;
}

/** Negative when a is older than b. Versions look like 0.9.0. */
export function compareVersions(a: string, b: string): number {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
}

/** Reads GitHub's release JSON. Undefined unless it has a universal zip of this repo with a checksum. */
export function parseRelease(json: unknown): Release | undefined {
  const r = json as { tag_name?: unknown; assets?: unknown } | null;
  const version = typeof r?.tag_name === 'string' ? r.tag_name.replace(/^v/, '') : '';
  if (!/^\d+\.\d+\.\d+$/.test(version) || !Array.isArray(r?.assets)) return undefined;
  const url = `${DOWNLOADS}v${version}/ViperTerm-${version}-universal.zip`;
  const asset = (r.assets as { browser_download_url?: unknown; digest?: unknown; size?: unknown }[]).find((a) => a?.browser_download_url === url);
  const sha256 = typeof asset?.digest === 'string' ? /^sha256:([0-9a-f]{64})$/.exec(asset.digest)?.[1] : undefined;
  if (!asset || !sha256) return undefined;
  return { version, url, sha256, size: Number(asset.size) || 0 };
}
