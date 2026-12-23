'use strict';

/** Passed to each screen handler: the request, plus one method per kind of reply. */
class Ctx {
  constructor(request, input = '', history = []) {
    this.sessionId = request.sessionId;
    this.phoneNumber = request.phoneNumber;
    this.serviceCode = request.serviceCode;
    this.text = request.text || '';
    /** What the user entered to reach this screen: a menu pick or typed text. */
    this.input = input;
    /** Every input so far, in order. */
    this.history = history;
  }

  /** Keep the session open and show `text`. */
  con(text) {
    return { kind: 'con', text: String(text) };
  }

  /** End the session and show `text`. */
  end(text) {
    return { kind: 'end', text: String(text) };
  }

  /** Ask for typed input. It becomes `ctx.input` of the `next` screen. */
  prompt(text, { next } = {}) {
    return { kind: 'prompt', text: String(text), next };
  }

  /** Show a numbered menu. A pick opens the `next` screen of that item. */
  menu(title, items = [], opts = {}) {
    return { kind: 'menu', title: String(title), items, opts };
  }
}

module.exports = { Ctx };
