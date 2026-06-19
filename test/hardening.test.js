'use strict';

// Regression tests for the 0.1.1 hardening pass.
const { test } = require('node:test');
const assert = require('node:assert');
const { createRouter, expressHandler } = require('../src/index.js');

test('a throwing handler ends the session cleanly instead of hanging', async () => {
  const r = createRouter({ start: 'main' });
  r.screen('main', () => {
    throw new Error('db down');
  });
  const out = await r.handle({ text: '' });
  assert.match(out, /^END /);
});

test('a rejecting async handler is caught and ends cleanly', async () => {
  const r = createRouter({ start: 'main' });
  r.screen('main', async () => {
    throw new Error('async boom');
  });
  assert.match(await r.handle({ text: '' }), /^END /);
});

test('a handler that throws mid-trail still ends cleanly', async () => {
  const r = createRouter({ start: 'main' });
  r.screen('main', (c) => c.menu('M', [{ label: 'Pay', next: 'pay' }]));
  r.screen('pay', () => {
    throw new Error('chain timeout');
  });
  assert.match(await r.handle({ text: '1' }), /^END /);
});

test('expressHandler still replies (text/plain + END) when a handler throws', async () => {
  const r = createRouter({ start: 'main' });
  r.screen('main', () => {
    throw new Error('boom');
  });
  const handler = expressHandler(r);
  let contentType, body;
  const res = {
    set: (k, v) => { if (k === 'Content-Type') contentType = v; },
    send: (b) => { body = b; },
  };
  await handler({ body: { text: '' } }, res);
  assert.strictEqual(contentType, 'text/plain');
  assert.match(body, /^END /);
});

test('every response path is prefixed CON or END (incl. malformed trails)', async () => {
  const r = createRouter({ start: 'main' });
  r.screen('main', (c) => c.menu('M', [{ label: 'A', next: 'a' }]));
  r.screen('a', (c) => c.end('done'));
  for (const text of ['', '1', '9', '1*2', '*', '1**2', '*1', 'x', '1*']) {
    const out = await r.handle({ text });
    assert.match(out, /^(CON|END) /, `text=${JSON.stringify(text)} -> ${out}`);
  }
});
