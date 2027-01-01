/** The load widget in the corner of the terminal. Pure functions, tested in test/. */

/** auto: only while the processor or the memory is at 80% or more. */
export const MONITOR_MODES = ['auto', 'always', 'off'] as const;
export type MonitorMode = (typeof MONITOR_MODES)[number];

export interface SystemStats {
  /** 0–100, all cores together. Undefined until there are two samples. */
  cpu?: number;
  memory: { used: number; total: number };
  /** Undefined when no swap is in use. */
  swap?: { used: number; total: number };
  disk?: { used: number; total: number };
}

export const HIGH = 80;
/** It stays until the load is clearly below the limit, so it does not blink around 80%. */
export const CALM = 75;

export const percent = (v: { used: number; total: number }) => (v.total > 0 ? Math.min(100, Math.round((v.used / v.total) * 100)) : 0);

/** A full disk does not open the widget by itself: it is full all day, and the widget would never leave. */
export function monitorShown(mode: MonitorMode, stats: SystemStats | undefined, shown: boolean): boolean {
  if (mode === 'off' || !stats) return false;
  return mode === 'always' || Math.max(stats.cpu ?? 0, percent(stats.memory)) >= (shown ? CALM : HIGH);
}

export interface CpuTimes {
  idle: number;
  total: number;
}

export function cpuTimes(cpus: { times: Record<string, number> }[]): CpuTimes {
  let idle = 0;
  let total = 0;
  for (const { times } of cpus) {
    idle += times.idle;
    for (const t of Object.values(times)) total += t;
  }
  return { idle, total };
}

export function cpuLoad(from: CpuTimes, to: CpuTimes): number | undefined {
  const total = to.total - from.total;
  return total > 0 ? Math.min(100, Math.max(0, Math.round((1 - (to.idle - from.idle) / total) * 100))) : undefined;
}

/**
 * Memory in use from `vm_stat`, counted as Activity Monitor does: apps, wired and compressed. Free memory as
 * the system reports it is no help on a Mac, where caches fill all of it.
 */
export function parseVmStat(out: string): number | undefined {
  const page = Number(/page size of (\d+) bytes/.exec(out)?.[1]);
  const pages = (name: string) => Number(new RegExp(`^"?${name}"?:\\s+(\\d+)`, 'm').exec(out)?.[1] ?? NaN);
  const used = (pages('Anonymous pages') - pages('Pages purgeable') + pages('Pages wired down') + pages('Pages occupied by compressor')) * page;
  return Number.isFinite(used) ? Math.max(0, used) : undefined;
}

/** `sysctl -n vm.swapusage`: "total = 2048.00M  used = 1024.50M  free = …". */
export function parseSwapUsage(out: string): { used: number; total: number } | undefined {
  const mb = (name: string) => Number(new RegExp(`${name} = ([\\d.]+)M`).exec(out)?.[1] ?? NaN) * 1024 * 1024;
  const [used, total] = [mb('used'), mb('total')];
  return used > 0 && total > 0 ? { used, total } : undefined;
}

/** Linux: /proc/meminfo, in kB. */
export function parseMeminfo(text: string): Pick<SystemStats, 'swap'> & { used?: number } {
  const kb = (name: string) => Number(new RegExp(`^${name}:\\s+(\\d+)`, 'm').exec(text)?.[1] ?? NaN) * 1024;
  const used = kb('MemTotal') - kb('MemAvailable');
  const swap = { used: kb('SwapTotal') - kb('SwapFree'), total: kb('SwapTotal') };
  return { used: Number.isFinite(used) ? used : undefined, swap: swap.used > 0 ? swap : undefined };
}

export function gigabytes(bytes: number): string {
  const gb = bytes / 1024 ** 3;
  return gb >= 100 ? String(Math.round(gb)) : gb.toFixed(1);
}
