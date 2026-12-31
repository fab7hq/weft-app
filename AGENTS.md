# weft-app

Weft on the web and phone. The app draws what the person's machine says. The Worker only signs people in and keeps their machines' addresses.

Read [ARCHITECTURE.md](ARCHITECTURE.md) for the parts and how they work together, and [ENGINEERING.md](ENGINEERING.md) before writing code.

## Commands

```sh
npm test                   # after each change: web and Worker
npm run typecheck
npm run e2e                # Playwright, on phone, tablet and desktop sizes
npx playwright test e2e/<name>.spec.ts --project iphone    # one spec
npm run gallery            # pictures of every screen
```

## Layout

| Path | What it is |
| --- | --- |
| `web/src/machine.ts`, `said.ts` | The connection to the machine, and what it last said |
| `web/src/nav.ts` | Where the person is, and Back |
| `web/src/views/` | The screens |
| `web/src/viewer/` | The file viewer, also built into the desktop app |
| `worker/` | GitHub sign-in and machine addresses, on Cloudflare |
| `e2e/fake-machine.ts` | The machine the browser tests talk to |

## Rules

- **The machine decides.** The app never works out the state of an agent, a team or an Eval by itself.
- **No conversation, message or push passes through the Worker.**
- **One screen, every size.** Phone and desktop show the same thing and the same words.
- **Answering takes two steps:** choose, then press the button. A tap on an option sends nothing.
- **An error shows a few words, by its code.** Never the raw text.
- **Say it when the connection is lost.** Never send again by itself.

## Files made elsewhere

- `web/public/words.json` comes from [weft](https://github.com/fab7hq/weft), expected in `../weft`. Change the words there, then run `npm run words`.
- `npm run viewer` builds the file viewer and copies it into `../weft`. Run it after changing `web/src/viewer/`, and commit the copy in weft.

## Tests

- A fix comes with a test that fails without it. Do not test colours or icons.
- Keep `e2e/fake-machine.ts` saying exactly what weft's daemon says.
