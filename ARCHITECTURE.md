# How weft-app is built

The web app shows what the person's machine says and passes on what they decide. It keeps no conversation and works nothing out about the work.

[ENGINEERING.md](ENGINEERING.md) says how the code is written.

```
browser or phone ── WebSocket, through the person's tunnel ── weft remote ── daemon
      │
      └── HTTPS ── Worker: sign-in, and where each machine is
```

## The web app (`web/`)

| Part | Files | Job |
| --- | --- | --- |
| Connection | `machine.ts` | The socket, pairing, connecting again, and requests |
| What it said | `said.ts` | What the machine last said: agents, sessions, projects, teams, settings |
| Places | `nav.ts`, `layers.ts` | Where the person is, Back, and the one menu or dialog on top |
| Models | `session.ts`, `conversation.ts`, `teamview.ts`, `weave.ts`, `team*.ts`, `coach.ts`, `making.ts`, `evalview.ts`, `seal.ts`, `layout.ts` | Turn what the machine said into what a screen draws |
| Reads | `reading.ts`, `transcript.ts`, `evalreading.ts`, `history.ts`, `mentioning.ts` | What a screen asks the machine for, and holds while it is open |
| Acts | `acting.ts`, `acts.ts`, `waits.ts`, `jobs.ts`, `speak.ts`, `answering.ts`, `starting.ts`, `pending.ts`, `evalasking.ts`, `sealing.ts`, `undoing.ts`, `teams.ts`, `closing.ts`, `saved.ts`, `bell.ts` | What the person can do, and what is under way |
| Views | `views/` | The screens. A view draws, and asks the machine for nothing itself |
| Viewer | `viewer/` | Shows a file. Also built into the desktop app |
| Device | `store.ts`, `push.ts`, `mic.ts`, `added.ts`, `public/sw.js` | What the browser keeps and can do |

State is in Preact signals. Each signal has one module that writes it.

## A request

1. An act calls `request` in `machine.ts`, with an id of its own when it changes something.
2. The machine answers with `ok`, or with an error that has a code. The code becomes words from `words.json`.
3. If the connection is lost before the answer, the app asks after connecting again what became of that id. It never sends twice.
4. If the machine does not know either, the app says so.

## The Worker (`worker/`)

It signs people in with GitHub, keeps the address of each of their machines, and signs a statement of who asks, good for one minute. The machine checks that statement itself.
No conversation, message, file or push passes through it.

| Who asks | May |
| --- | --- |
| Anyone | Sign in, load the app |
| A signed-in browser | List its machines, get a statement for one, sign out, delete the account |
| A machine, with its own token | Say its address, leave |

Kept in D1: people, sessions (as hashes) and machines. The GitHub token is not kept.

## What the browser keeps

| Where | What |
| --- | --- |
| IndexedDB | The device's keys to each paired machine |
| `localStorage` | Looks, layout, folded rows, unsent words |
| Service worker | The app itself, so that it opens without a network |

## Made elsewhere

`web/public/words.json` comes from [weft](https://github.com/fab7hq/weft), so both apps say the same words. The viewer built here is copied into weft.

## Adding to it

| To add | Do |
| --- | --- |
| A screen | A place in `nav.ts`, a view in `views/`, its line in `views/pages.tsx`, words in weft, a browser test |
| A request | Weft's protocol first. Then the act here, a word for each new code, and the same answer in `e2e/fake-machine.ts` |
| A kind of file | `viewer/kinds.ts`, a renderer in `viewer/render/`, its line in `viewer/factory.ts`. Then `npm run viewer` |

## Made with

| For | Used | Why |
| --- | --- | --- |
| Screens | Preact and signals | Small, and only what changed is drawn again |
| Build | Vite, TypeScript in strict mode | |
| Worker | Cloudflare Workers and D1 | Nothing to run or patch, and it holds little |
| Tests | Vitest; Playwright on phone, tablet and desktop sizes | |
