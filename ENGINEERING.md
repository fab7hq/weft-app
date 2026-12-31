# How weft-app's code is written

[ARCHITECTURE.md](ARCHITECTURE.md) says what the parts are. This file says how each part is written, and what checks it.

**Every rule names its check:** the compiler, a test, or a reader. "Reader" means that no tool can see it, so whoever reviews the change looks for it.

## Shape

| Rule | Why | Checked by |
| --- | --- | --- |
| Views draw. They get a model and acts, and never call `request` themselves | A flow is tested without a browser, and two screens cannot differ | `web/test/architecture.test.ts` |
| Imports go one way: views → models and acts → connection → words. No circles | A part can be read and changed alone | `web/test/architecture.test.ts` |
| The machine decides. A model arranges what it said and adds no state of its own | A phone that guesses disagrees with the desktop | Reader |
| Each signal has one module that writes it. Others call its functions | Otherwise nobody knows who changed it | Reader |
| What is under way is in one table | Two answers to "is it busy?" disagree | Reader |
| A file stays under 600 lines | | `web/test/architecture.test.ts` |

## Data

| Rule | Why | Checked by |
| --- | --- | --- |
| What comes over the socket, from the Worker or out of storage is checked once, where it comes in, and typed from there on | A cast is a guess the compiler believes | Reader; tests with broken messages |
| A message not understood is dropped and changes nothing | A newer Weft must not break an older page | Tests |
| Unknown is a value of its own, never empty and never false | "Could not read the questions" is not "there are no questions" | Reader |
| No `any`. A `!` or an `as` says why it holds | | The compiler; reader |

## Waiting and failing

| Rule | Why | Checked by |
| --- | --- | --- |
| Every request handles three answers: yes, no with a code, and lost | The third is ordinary on a phone | Reader; browser tests |
| What the person wrote stays until the machine has said yes | Losing words is the worst fault a page can have | Browser tests |
| An error shows words by its code, never raw text | | Reader |
| An answer that comes after its screen has gone, or for another machine, changes nothing | | Tests |
| Timers and listeners are removed by what added them | A page stays open for days | Reader |

## Screens

| Rule | Checked by |
| --- | --- |
| Everything works with a keyboard. Real buttons and links, not clickable boxes | Browser tests |
| A dialog takes the focus, keeps it, and gives it back. Escape closes it, unless it asks for an answer | Browser tests |
| Trees, menus and tabs move with the arrow keys | Browser tests |
| A control has a name. A picture alone has a label | `Sign` asks for one |
| A thing to touch is at least 44 px high on a phone, 24 px elsewhere | Browser tests |
| What changes by itself is announced once, not every second | Reader |
| `prefers-reduced-motion` stops all motion | Reader |
| Every screen has its empty, loading, failed and offline state | Browser tests; the gallery |
| Words come from `words.json` | Reader |

## The Worker

| Rule | Why |
| --- | --- |
| Each route says who may call it, and checks it first | It is open to everyone |
| Input is checked before use | |
| Tokens are kept as hashes and never logged | |
| It keeps as little as it can | What is not kept cannot be lost |

## Tests

- A fix comes with a test that fails without it.
- Logic is tested in `web/test`, what a person does in `e2e`.
- `e2e/fake-machine.ts` says exactly what weft's daemon says.
- A test waits for something to appear, never for a time to pass.

## Sources

[WCAG 2.2](https://www.w3.org/TR/WCAG22/), [ARIA patterns](https://www.w3.org/WAI/ARIA/apg/patterns/), [Preact signals](https://preactjs.com/guide/v10/signals/), [Workers best practices](https://developers.cloudflare.com/workers/best-practices/).
