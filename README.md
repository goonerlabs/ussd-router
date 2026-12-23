# @goonerlabs/ussd-router

A tiny, **dependency-free** state-machine router for [Africa's Talking](https://africastalking.com/) USSD apps.

USSD is stateless: Africa's Talking POSTs `{ sessionId, serviceCode, phoneNumber, text }` to your endpoint on every step, where `text` is the full `*`-joined trail of everything the user has entered so far (e.g. `"1*2*500"`). You reply with a plain-text body that starts with `CON ` (keep the session open) or `END ` (hang up).

This router lets you declare your app as a set of **screens** and replays that trail through them on each request — so you don't need a session store.

```
npm install @goonerlabs/ussd-router
```

## Quick start (Express)

```js
const express = require('express');
const { createRouter, expressHandler } = require('@goonerlabs/ussd-router');

const router = createRouter({ start: 'main' });

router.screen('main', (ctx) =>
  ctx.menu('Welcome to MyApp', [
    { label: 'Check balance', next: 'balance' },
    { label: 'Buy airtime',   next: 'airtime' },
    { label: 'Help',          next: (c) => c.end('Call 100 for help.') },
  ])
);

router.screen('balance', async (ctx) => {
  const balance = await wallet.balanceOf(ctx.phoneNumber);
  return ctx.end(`Your balance is ${balance}.`);
});

router.screen('airtime', (ctx) => ctx.prompt('Enter amount:', { next: 'airtime:confirm' }));

router.screen('airtime:confirm', (ctx) =>
  ctx.end(`You're buying ${ctx.input} airtime. Thank you!`)
);

const app = express();
app.use(express.urlencoded({ extended: false })); // AT posts form-encoded
app.post('/ussd', expressHandler(router));
app.listen(3000);
```

Point your Africa's Talking USSD channel at `POST /ussd` and dial in.

## How it works

On every request the router starts at the entry screen and walks the input trail:

- a **menu** maps the user's numeric pick to the chosen item's `next` screen;
- a **prompt** sends the typed value to the `next` screen as `ctx.input`;
- a **terminal** (`ctx.end`) closes the session.

The router remembers the screens of a live session, in this process, for 10 minutes. This gives two protections:

- A menu keeps the options that the user saw, even when the list behind it changes before the next step.
- A repeated request of the same step gets the same reply, and the screen does not run again.

**This memory does not survive a restart, and processes do not share it.** Then the trail is replayed from the start. So keep menus and prompts free of side effects, and protect each payment with a key that all processes share, for example with [`@goonerlabs/idempotency`](https://github.com/goonerlabs/idempotency) and the key `${ctx.sessionId}:${ctx.text}`. If you run more than one process, send each session to the same one, or build menus from data that cannot change during a session.

Africa's Talking joins the inputs with `*`, so a `*` that the user types looks like two inputs. Do not ask for text that can contain `*`.

## API

### `createRouter(options?)`
| Option | Meaning |
|---|---|
| `start` | Entry screen name (default `"start"`) |
| `sessionTtlMs` | How long the screens of a session are remembered (default 10 minutes) |
| `onError` | Gets each error of a screen, also an unknown screen name (default: `console.error`). The user sees `END Something went wrong.` |
| `now` | Clock function (default `Date.now`), injectable for tests |

### `router.screen(name, handler)`
Registers a screen. `handler(ctx)` may be async and returns one of the `ctx` results below. Chainable.

### `router.handle(req) → Promise<string>`
Takes an Africa's Talking request body and returns the raw `CON `/`END ` string.

### `ctx`
| Member | Description |
|---|---|
| `ctx.sessionId` / `ctx.phoneNumber` / `ctx.serviceCode` / `ctx.text` | Raw request fields |
| `ctx.input` | The value entered to reach this screen (menu pick or typed text) |
| `ctx.history` | Every input so far, in order |
| `ctx.menu(title, items, opts?)` | Numbered menu; `items` are `{ label, next }`; `next` is a screen name or inline handler. `opts.invalidText` customises the bad-pick message. |
| `ctx.prompt(text, { next })` | Ask for free input; the typed value becomes the next screen's `ctx.input` |
| `ctx.con(text)` | Keep the session open with raw text |
| `ctx.end(text)` | End the session |

### `expressHandler(router)`
Returns an Express handler that reads `req.body` and replies `text/plain`.

## Testing

Zero runtime dependencies; tests use the Node built-in runner:

```
npm test   # node --test
```

## License

MIT © Owolabi Adeyemi ([goonerlabs](https://github.com/goonerlabs))
