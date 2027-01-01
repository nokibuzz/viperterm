import { execFile } from 'node:child_process';
import { readFile, statfs } from 'node:fs/promises';
import { cpus, homedir, totalmem, freemem } from 'node:os';
import { cpuLoad, cpuTimes, parseMeminfo, parseSwapUsage, parseVmStat, type CpuTimes, type SystemStats } from '../shared/monitor.js';

const run = (file: string, args: string[]) => new Promise<string>((done) => execFile(file, args, { timeout: 2000 }, (err, out) => done(err ? '' : out)));

/** Processor, memory, swap and disk for the load widget. Windows that ask at the same time share one reading. */
export class SystemMonitor {
  private cpu?: CpuTimes;
  private last?: { at: number; stats: Promise<SystemStats> };

  read(now = Date.now()): Promise<SystemStats> {
    if (!this.last || now - this.last.at > 1000) this.last = { at: now, stats: this.sample() };
    return this.last.stats;
  }

  private async sample(): Promise<SystemStats> {
    const before = this.cpu;
    this.cpu = cpuTimes(cpus());
    const cpu = before && cpuLoad(before, this.cpu);
    const total = totalmem();
    const [memory, disk] = await Promise.all([this.memory(), statfs(homedir()).catch(() => undefined)]);
    return {
      cpu,
      memory: { used: memory.used ?? total - freemem(), total },
      swap: memory.swap,
      disk: disk && { used: (disk.blocks - disk.bavail) * disk.bsize, total: disk.blocks * disk.bsize },
    };
  }

  private async memory(): Promise<{ used?: number; swap?: SystemStats['swap'] }> {
    if (process.platform === 'linux') return parseMeminfo(await readFile('/proc/meminfo', 'utf8').catch(() => ''));
    const [vm, swap] = await Promise.all([run('/usr/bin/vm_stat', []), run('/usr/sbin/sysctl', ['-n', 'vm.swapusage'])]);
    return { used: parseVmStat(vm), swap: parseSwapUsage(swap) };
  }
}
