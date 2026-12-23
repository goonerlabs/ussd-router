'use strict';

const { Ctx } = require('./screen-context.js');
const { FAILURE_REPLY, parseInputs, render, follow } = require('./navigation.js');
const { createSessionMemory } = require('./session-memory.js');

const DEFAULT_SESSION_TTL_MS = 10 * 60 * 1000;

/**
 * A router for USSD apps on Africa's Talking.
 *
 * Each request holds the full trail of inputs (`"1*2*500"`). The router walks
 * that trail from the start screen. It remembers the screens of a live session
 * in this process. After a restart it runs the screens again.
 */
function createRouter(options = {}) {
  const {
    start = 'start',
    sessionTtlMs = DEFAULT_SESSION_TTL_MS,
    onError = (error) => console.error('[ussd-router]', error),
    now = Date.now,
  } = options;
  const screens = new Map();
  const openOnce = createSessionMemory({ ttlMs: sessionTtlMs, now });

  function screen(name, handler) {
    if (typeof name !== 'string') throw new TypeError('screen name must be a string');
    if (typeof handler !== 'function') throw new TypeError('screen handler must be a function');
    screens.set(name, handler);
    return router;
  }

  async function open(nameOrHandler, ctx) {
    const handler = typeof nameOrHandler === 'function' ? nameOrHandler : screens.get(nameOrHandler);
    if (!handler) throw new Error(`screen "${nameOrHandler}" is not registered`);
    const result = await handler(ctx);
    if (!result || typeof result !== 'object') {
      throw new TypeError('a screen must return ctx.con, ctx.end, ctx.prompt or ctx.menu');
    }
    return result;
  }

  async function walk(request) {
    const inputs = parseInputs(request.text);

    const show = (nameOrHandler, history) => {
      const run = () => open(nameOrHandler, new Ctx(request, history[history.length - 1], history));
      if (!request.sessionId) return run();
      return openOnce(`${request.phoneNumber}|${request.sessionId}`, history.join('*'), run);
    };

    let shown = await show(start, []);
    for (let i = 0; i < inputs.length; i++) {
      const next = follow(shown, inputs[i]);
      if (next.reply) return next.reply;
      shown = await show(next.screen, inputs.slice(0, i + 1));
    }
    return shown;
  }

  /** Answer one request body with a `CON ` or `END ` string. Never rejects. */
  async function handle(request) {
    try {
      return render(await walk(request || {}));
    } catch (error) {
      // Without a valid reply, the phone of the user hangs.
      report(error);
      return FAILURE_REPLY;
    }
  }

  function report(error) {
    try {
      onError(error);
    } catch (reportError) {
      console.error('[ussd-router] onError failed', reportError);
    }
  }

  const router = { screen, handle, get start() { return start; } };
  return router;
}

/** Express handler: reads `req.body` and replies with `text/plain`. */
function expressHandler(router) {
  return async function ussd(req, res) {
    const reply = await router.handle(req.body);
    res.set('Content-Type', 'text/plain');
    res.send(reply);
  };
}

module.exports = { createRouter, expressHandler, Ctx, parseInputs };
