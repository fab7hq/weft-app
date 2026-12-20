// A file named in the message field: the word at the caret that starts with
// `@`, as every agent app's own input takes one.

export interface Mention { from: number; sought: string }

/** The `@` word the caret is at the end of. */
export function mentionAt(text: string, caret: number): Mention | null {
  const word = /(?:^|\s)@(\S*)$/.exec(text.slice(0, caret));
  return word && { from: caret - word[1].length - 1, sought: word[1] };
}

/** `@` put at the caret, a word of its own. */
export function adding(text: string, caret: number): { text: string; caret: number } {
  const before = text.slice(0, caret);
  const said = before && !/\s$/.test(before) ? ' @' : '@';
  return { text: before + said + text.slice(caret), caret: caret + said.length };
}

/** The file picked, in the place of the word it was sought by; the caret after it. */
export function put(text: string, at: Mention, file: string): { text: string; caret: number } {
  const rest = text.slice(at.from + 1 + at.sought.length);
  const said = `@${file}${/^\s/.test(rest) ? '' : ' '}`;
  return { text: text.slice(0, at.from) + said + rest, caret: at.from + said.length };
}
