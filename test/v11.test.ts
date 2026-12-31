import { describe, expect, it } from 'vitest';
import { KittyFilter, KittyImages, PLACEHOLDER, readPlaceholder } from '../src/shared/kittyImages.js';

const mark = (n: number) => String.fromCodePoint([0x305, 0x30d, 0x30e, 0x310][n]);

describe('Kitty placeholder images', () => {
  it('takes commands out of the stream, also when split anywhere', () => {
    const data = 'a\x1b_Ga=T,U=1,i=7;AAAA\x1b\\b\x1b[1mc';
    for (let cut = 0; cut <= data.length; cut++) {
      const f = new KittyFilter();
      const [one, two] = [f.push(data.slice(0, cut)), f.push(data.slice(cut))];
      expect([one.text + two.text, [...one.commands, ...two.commands]]).toEqual(['ab\x1b[1mc', ['a=T,U=1,i=7;AAAA']]);
    }
  });
  it('writes placeholders as invisible text, also across chunks', () => {
    const cell = PLACEHOLDER + mark(0) + mark(1);
    expect(new KittyFilter().push(`a${cell}${cell}b`).text).toBe(`a\x1b[8m${cell}${cell}\x1b[28mb`);
    const f = new KittyFilter();
    expect(f.push(`a${PLACEHOLDER}`).text + f.push(`${mark(0)}b`).text).toBe(`a\x1b[8m${PLACEHOLDER}${mark(0)}\x1b[28mb`);
  });
  it('joins chunks as Claude Code sends them, then places and deletes', () => {
    const images = new KittyImages();
    expect(images.apply('a=T,U=1,q=2,f=100,i=42,c=16,r=8,p=1,m=1;AAA')).toBe(false);
    expect(images.apply('m=1,q=2;BBB')).toBe(false);
    expect(images.apply('m=0,q=2;CCC')).toBe(true);
    expect(images.images.get(42)).toEqual({ data: 'AAABBBCCC', cols: 16, rows: 8 });
    images.apply('a=p,U=1,q=2,i=42,c=4,r=2,p=1');
    expect(images.images.get(42)).toMatchObject({ cols: 4, rows: 2 });
    images.apply('a=d,d=I,i=42');
    expect(images.images.size).toBe(0);
  });
  it('never reads a file a program names', () => {
    const images = new KittyImages();
    images.apply('a=T,U=1,f=100,t=f,i=1;L2V0Yy9wYXNzd2Q=');
    expect(images.images.size).toBe(0);
  });
  it('reads which image and which piece a cell shows', () => {
    const first = readPlaceholder(PLACEHOLDER + mark(1) + mark(2), 0x637dcf)!;
    expect(first).toEqual({ id: 0x637dcf, row: 1, col: 2, high: 0 });
    expect(readPlaceholder(PLACEHOLDER, 0x637dcf, first)).toMatchObject({ row: 1, col: 3 });
    expect(readPlaceholder(PLACEHOLDER + mark(0) + mark(0) + mark(1), 5)!.id).toBe(0x1000005);
    expect(readPlaceholder('x', 1)).toBeUndefined();
  });
});
