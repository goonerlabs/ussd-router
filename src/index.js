'use strict';

/**
 * @goonerlabs/ussd-router
 *
 * A tiny, dependency-free router for building Africa's Talking USSD apps as a
 * state machine of screens.
 *
 * Africa's Talking POSTs `{ sessionId, serviceCode, phoneNumber, text }` to your
 * endpoint on every step, where `text` is the full `*`-joined trail of everything
 * the user has entered (e.g. "1*2*500"). You reply with a plain-text body that
 * starts with `CON ` (keep the session open) or `END ` (hang up).
 *
 * This router replays that trail through your declared screens on each request,
 * so navigation is deterministic and **stateless** — no session store required.
 */

const CON = 'CON ';
const END = 'END ';

/** Split AT's `text` field into the trail of inputs. */
function parseInputs(text) {
  if (text === undefined || text === null || text === '') return [];
  return String(text).split('*');
}

/** Per-request context handed to every screen handler. */
class Ctx {
  constructor(req, input, history) {
    this.sessionId = req.sessionId;
    this.phoneNumber = req.phoneNumber;
    this.serviceCode = req.serviceCode;
    this.text = req.text || '';
    /** The value the user entered to arrive at THIS screen (menu pick or typed input). */
    this.input = input || '';
    /** Every input entered so far, in order. */
    this.history = history || [];
  }

  /** Keep the session open, showing `text`. */
  con(text) {
    return { kind: 'con', text: String(text) };
  }

  /** End the session, showing `text`. */
  end(text) {
    return { kind: 'end', text: String(text) };
  }

  /**
   * Ask for free-text input. The value the user types becomes `ctx.input` of the
   * `next` screen.
   * @param {string} text
   * @param {{ next: string | Function }} opts
   */
  prompt(text, opts) {
    return { kind: 'prompt', text: String(text), next: opts && opts.next };
  }

  /**
   * Render a numbered menu. Each item is `{ label, next }`, where `next` is a
   * registered screen name or an inline handler function. Selecting option N
   * navigates to item N's `next`.
   * @param {string} title
   * @param {Array<{ label: string, next: string | Function }>} items
   * @param {{ invalidText?: string }} [opts]
   */
  menu(title, items, opts) {
    return { kind: 'menu', title: String(title), items: items || [], opts: opts || {} };
  }
}

function renderResult(result) {
  if (!result || typeof result !== 'object') {
    return END + 'Something went wrong.';
  }
  if (result.kind === 'menu') {
    let body = result.title;
    result.items.forEach((item, i) => {
      body += `\n${i + 1}. ${item.label}`;
    });
    return CON + body;
  }
  if (result.kind === 'prompt' || result.kind === 'con') {
    return CON + result.text;
  }
  return END + result.text; // 'end'
}

/** Given a screen's rendered result and the user's next input, compute the transition. */
function step(result, value) {
  if (result.kind === 'menu') {
    const idx = Number(value);
    const item = Number.isInteger(idx) && idx >= 1 ? result.items[idx - 1] : undefined;
    if (!item) {
      return { terminal: true, result: { kind: 'end', text: result.opts.invalidText || 'Invalid choice.' } };
    }
    return { next: item.next, passInput: false };
  }
  if (result.kind === 'prompt') {
    if (result.next === undefined) {
      return { terminal: true, result: { kind: 'end', text: 'No next screen configured.' } };
    }
    return { next: result.next, passInput: true };
  }
  // con / end have nowhere to go — they terminate navigation.
  return { terminal: true, result };
}

/**
 * Create a USSD router.
 * @param {{ start?: string }} [options] - name of the entry screen (default "start").
 */
function createRouter(options) {
  const opts = options || {};
  const start = opts.start || 'start';
  const screens = new Map();

  function resolve(nameOrFn) {
    if (typeof nameOrFn === 'function') return nameOrFn;
    return screens.get(nameOrFn);
  }

  /**
   * Register a screen handler.
   * @param {string} name
   * @param {(ctx: Ctx) => any} handler
   */
  function screen(name, handler) {
    if (typeof name !== 'string') throw new TypeError('screen name must be a string');
    if (typeof handler !== 'function') throw new TypeError('screen handler must be a function');
    screens.set(name, handler);
    return router;
  }

  /**
   * Handle one Africa's Talking request body and return the raw `CON `/`END `
   * response string.
   * @param {{ sessionId?: string, serviceCode?: string, phoneNumber?: string, text?: string }} req
   * @returns {Promise<string>}
   */
  async function handle(req) {
    try {
      const body = req || {};
      const inputs = parseInputs(body.text);
      let current = start;
      let lastInput = '';

      for (let i = 0; i < inputs.length; i++) {
        const handler = resolve(current);
        if (!handler) return END + 'Invalid session.';
        const result = await handler(new Ctx(body, lastInput, inputs.slice(0, i)));
        const t = step(result, inputs[i]);
        if (t.terminal) return renderResult(t.result);
        current = t.next;
        lastInput = t.passInput ? inputs[i] : '';
      }

      const handler = resolve(current);
      if (!handler) return END + 'Invalid option.';
      const result = await handler(new Ctx(body, lastInput, inputs));
      return renderResult(result);
    } catch (err) {
      // A throwing/ rejecting screen handler must still return a valid AT
      // response (END ...) — otherwise the live telco session hangs.
      return END + 'Something went wrong.';
    }
  }

  const router = { screen, handle, get start() { return start; } };
  return router;
}

/** Convenience Express handler: reads `req.body`, replies `text/plain`. */
function expressHandler(router) {
  return async function ussd(req, res) {
    let out;
    try {
      out = await router.handle(req.body || {});
    } catch (err) {
      out = END + 'Something went wrong.';
    }
    res.set('Content-Type', 'text/plain');
    res.send(out);
  };
}

module.exports = { createRouter, expressHandler, Ctx, parseInputs };
