// The rate the machine reads speech at, and where its words stand in a draft.
import { describe, expect, it } from 'vitest';
import { RATE, Slower } from '../src/mic';
import { find, megabytes, placed } from '../src/voice';

/** A tone of `hz` as a microphone at `rate` hears it, a second long, in pieces: how strong it is after, and how many samples. */
function tone(rate: number, hz: number): [strong: number, samples: number] {
  const slower = new Slower(rate);
  const all = Float32Array.from({ length: rate }, (_, i) => Math.sin((i / rate) * hz * 2 * Math.PI) / 2);
  const out: number[] = [];
  for (let at = 0; at < rate; at += 441) {
    const bytes = new DataView(slower.take(all.slice(at, at + 441)).buffer);
    for (let i = 0; i < bytes.byteLength; i += 2) out.push(bytes.getInt16(i, true) / 32_768);
  }
  const middle = out.slice(2_000, 14_000);
  return [Math.sqrt(middle.reduce((a, s) => a + s * s, 0) / middle.length) * 2 * Math.SQRT2, out.length];
}

describe('what the microphone heard', () => {
  it.each([48_000, 44_100, 24_000, RATE])('keeps its loudness and length from %i samples a second', (rate) => {
    const [strong, samples] = tone(rate, 1_000);
    expect(strong).toBeCloseTo(1, 1);
    expect(Math.abs(samples - RATE)).toBeLessThan(40);
  });
  it('loses what the slower rate would turn into another sound', () => {
    expect(tone(48_000, 11_000)[0]).toBeLessThan(0.02);
  });
});

describe('words spoken into a draft', () => {
  it.each([
    ['', 'Show it', '', 'Show it', 7],
    ['Look,', 'then show it', '', 'Look, then show it', 18],
    ['Look\n', 'show', 'now', 'Look\nshow now', 9],
    ['Look ', 'show', '.', 'Look show.', 9],
    ['Look', '', ' now', 'Look now', 4],
  ])('%j + %j + %j', (before, words, after, text, end) => {
    expect(placed(before, words, after)).toEqual({ text, end });
  });
});

it('a language is found by how it begins first, and not once it is added', () => {
  const pack = (id: string, name: string, state = 'none') => ({ id, name, size: 1, state: state as 'none', got: 0 });
  const packs = [pack('lt', 'Lithuanian, Latvian'), pack('en', 'English, Vietish', 'here'), pack('vi', 'Vietnamese')];
  expect(find(packs, ' VI').map((p) => p.id)).toEqual(['vi', 'lt']);
  expect(find(packs, '').length).toBe(2);
  expect(megabytes(33_400_935)).toBe('32');
});
