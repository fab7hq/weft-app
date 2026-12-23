// The words the app shares with Weft's desktop app come from words.json, never from
// the app's own source.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { agentName, use } from '../src/words';

const words: Record<string, string> = JSON.parse(readFileSync('web/public/words.json', 'utf8'));

describe('words.json', () => {
  it('names an agent by the first line it was asked, else by its harness', () => {
    expect(agentName({ title: 'add a retry\nwith backoff', harness: 'codex' })).toBe('add a retry');
    expect(agentName({ title: null, harness: 'codex' })).toBe('codex');
    expect(agentName({ title: '', harness: 'codex' })).toBe('codex');
  });

  it('holds every word no TSX spells', () => {
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => {
        const p = join(dir, f);
        return statSync(p).isDirectory() ? files(p) : p.endsWith('.tsx') ? [p] : [];
      });
    const found: string[] = [];
    for (const file of files('web/src')) {
      const text = readFileSync(file, 'utf8');
      // String literals, and the text between JSX tags.
      const spans = [...text.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`|>([^<>{}\n]+)</g)].map((m) => ({
        span: (m[1] ?? m[2] ?? m[3] ?? m[4]).trim(),
        jsx: m[4] !== undefined,
      }));
      for (const { span, jsx } of spans) {
        // No connection, at start, may have no words fetched: it spells its own title.
        if (file.endsWith('app.tsx') && span === 'No connection') continue;
        for (const [key, word] of Object.entries(words)) {
          // A sentence is found inside a longer string, a short word only as a
          // string of its own; a lower-case word in code is a name, not a word shown.
          const spelled = word.split(/\{[a-z]+\}/).some((part, _, all) => {
            const p = part.trim();
            if (p === '' || (all.length > 1 && p.length <= 16)) return false;
            // A mark alone (`✓`) is no word: views draw it as a shape.
            if (!/\p{L}/u.test(p)) return false;
            if (!jsx && /^[a-z_]+$/.test(p)) return false;
            // A key's name in code (`e.key === 'Tab'`) is a name too, and so is
            // an Ask's recorded state (`'DONE'`).
            if (!jsx && ['Tab', 'Enter', 'Escape'].includes(p)) return false;
            if (!jsx && span === 'DONE') return false;
            const held = (x: string) => (p.length > 16 ? span.includes(x) : span === x);
            return held(p) || held(p.toUpperCase());
          });
          if (spelled) found.push(`${file}: ${key} in "${span}"`);
        }
      }
    }
    expect(found).toEqual([]);
  });
});
