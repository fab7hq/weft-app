// Files an Eval should skip: each finding as a project's settings say it, its
// line's button, and what an Eval counted and did not read.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { findingWhat, fixLabel, inSettings, lineWords, megabytes, notRead, type Finding } from '../src/skip';
import { use } from '../src/words';

const words: Record<string, string> = JSON.parse(readFileSync('web/public/words.json', 'utf8'));

beforeEach(() => use(words));

const finding = (f: Partial<Finding> & Pick<Finding, 'kind' | 'path'>): Finding => ({ files: 0, bytes: 0, commits: 0, kinds_of_files: [], fix: null, ...f });

/** What the check found in fab7. */
const OUTPUT = finding({ kind: 'untracked_bulk', path: 'output/', files: 329, kinds_of_files: [['png', 300], ['json', 29]], fix: { file: '.gitignore', line: '/output/' } });
const EVIDENCE = finding({ kind: 'data_bulk', path: 'research/papers/to-err-is-agentic/evidence/', files: 13708, kinds_of_files: [['json', 13708]], fix: { file: '.gitattributes', line: 'research/papers/*/evidence/** linguist-generated=true' } });
const MEDIA = finding({ kind: 'committed_media', path: 'marketing/weft/assets/final/', files: 24, kinds_of_files: [['png', 20], ['mp4', 4]], fix: { file: '.gitattributes', line: 'marketing/weft/assets/final/** linguist-generated=true' } });
const DIST = finding({ kind: 'committed_build', path: 'web/dist/', files: 41, fix: { file: '.gitattributes', line: 'web/dist/** linguist-generated=true' } });
const DUMP = finding({ kind: 'large_text', path: 'data/dump.sql', files: 1, bytes: 48_200_000, fix: { file: '.gitattributes', line: 'data/dump.sql linguist-generated=true' } });
const HOMEPAGE = finding({ kind: 'sub_repo', path: 'homepage/', files: 12 });

describe('a finding', () => {
  it('says what it holds, after its path, by its kind', () => {
    expect(findingWhat(OUTPUT)).toBe('329 files Git does not track');
    expect(findingWhat(EVIDENCE)).toBe('13,708 data files (json)');
    expect(findingWhat({ ...EVIDENCE, kinds_of_files: [['json', 9], ['csv', 3], ['jsonl', 2], ['tsv', 1]] })).toBe('13,708 data files (json, csv, jsonl)');
    expect(findingWhat(MEDIA)).toBe('24 images and videos');
    expect(findingWhat(DIST)).toBe('41 files a build wrote');
    expect(findingWhat(DUMP)).toBe('48 MB of text');
  });

  it('is taken with a button named for the file its line goes in', () => {
    expect(fixLabel(OUTPUT.fix!)).toBe('Add to .gitignore');
    expect(fixLabel(EVIDENCE.fix!)).toBe('Mark as generated');
  });

  it('has its line wrapped only between its words', () => {
    expect(lineWords(EVIDENCE.fix!.line)).toEqual(['research/papers/*/evidence/**', 'linguist-generated=true']);
    expect(lineWords('/output/')).toEqual(['/output/']);
  });

  it('says a size in megabytes of a million bytes, rounded, at least 1', () => {
    expect(megabytes(48_200_000)).toBe('48 MB');
    expect(megabytes(2_540_000)).toBe('3 MB');
    expect(megabytes(1_499_999)).toBe('1 MB');
    expect(megabytes(300_000)).toBe('1 MB');
    expect(megabytes(1_234_000_000)).toBe('1,234 MB');
  });

  it('is data with no kind of file said as its files alone', () => {
    expect(findingWhat({ ...EVIDENCE, kinds_of_files: [] })).toBe('13,708 files');
  });
});

describe('a project\'s settings', () => {
  it('list every finding but a nested repository', () => {
    expect(inSettings([OUTPUT, HOMEPAGE, EVIDENCE, MEDIA, DUMP])).toEqual([OUTPUT, EVIDENCE, MEDIA, DUMP]);
    expect(inSettings([HOMEPAGE])).toEqual([]);
  });
});


describe('what an Eval did not read', () => {
  /** 11.16, less what was ignored. */
  const ROWS = [
    { kind: 'generated' as const, folder: 'research/papers/to-err-is-agentic/evidence/', files: 13708 },
    { kind: 'binary' as const, folder: 'marketing/weft/assets/final/', files: 12 },
    { kind: 'binary' as const, folder: 'weft-app/web/public/', files: 4 },
    { kind: 'binary' as const, folder: 'site/', files: 2 },
    { kind: 'binary' as const, folder: 'logo.png', files: 1 },
    { kind: 'lock' as const, folder: 'weft/Cargo.lock', files: 1 },
    { kind: 'lock' as const, folder: 'weft-app/package-lock.json', files: 1 },
  ];

  it('is a row per kind, counted, with its folder; up to three single files named apart, else the largest folder and how many others', () => {
    expect(notRead(ROWS)).toEqual({
      total: '13,729 files counted',
      rows: [
        { kind: 'generated', count: '13,708 generated', where: ['research/papers/to-err-is-agentic/evidence/'], more: null },
        { kind: 'binary', count: '19 binary', where: ['marketing/weft/assets/final/'], more: 'and 3 other folders' },
        { kind: 'lock', count: '2 lock', where: ['weft/Cargo.lock', 'weft-app/package-lock.json'], more: null },
      ],
    });
  });

  it('names three single files, and a fourth as one of the others', () => {
    const locks = ['a/Cargo.lock', 'b/package-lock.json', 'c/uv.lock', 'd/yarn.lock'].map((folder) => ({ kind: 'lock' as const, folder, files: 1 }));
    expect(notRead(locks.slice(0, 3))?.rows[0].where).toEqual(['a/Cargo.lock', 'b/package-lock.json', 'c/uv.lock']);
    expect(notRead(locks)?.rows[0]).toMatchObject({ where: ['a/Cargo.lock'], more: 'and 3 other folders' });
    expect(notRead([{ kind: 'binary', folder: 'art/', files: 5 }, { kind: 'binary', folder: 'logo.png', files: 1 }])?.rows[0]).toMatchObject({ where: ['art/'], more: 'and 1 other folder' });
  });

  it('says several files at the top as no folder, and one other folder as one', () => {
    expect(notRead([{ kind: 'vendored', folder: '', files: 3 }])?.rows).toEqual([{ kind: 'vendored', count: '3 vendored', where: [], more: null }]);
    expect(notRead([{ kind: 'binary', folder: 'art/', files: 5 }, { kind: 'binary', folder: '', files: 2 }])?.rows[0]).toEqual({ kind: 'binary', count: '7 binary', where: ['art/'], more: 'and 1 other folder' });
  });

  it('counts one file as one, and is nothing when nothing was left unread', () => {
    expect(notRead([{ kind: 'lock', folder: 'Cargo.lock', files: 1 }])?.total).toBe('1 file counted');
    expect(notRead([])).toBeNull();
  });
});
