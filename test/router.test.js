'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const { createRouter, expressHandler, parseInputs } = require('../src/index.js');

function build() {
  const r = createRouter({ start: 'main' });
  r.screen('main', (ctx) =>
    ctx.menu('Welcome', [
      { label: 'Balance', next: 'balance' },
      { label: 'Buy airtime', next: 'airtime' },
      { label: 'Help', next: (c) => c.end('Call 100.') },
    ])
  );
  r.screen('balance', (ctx) => ctx.end('Your balance is 500.'));
  r.screen('airtime', (ctx) => ctx.prompt('Enter amount:', { next: 'airtime:confirm' }));
  r.screen('airtime:confirm', (ctx) => ctx.end(`Buying ${ctx.input} airtime for ${ctx.phoneNumber}.`));
  return r;
}

test('renders the entry menu when text is empty', async () => {
  const out = await build().handle({ text: '' });
  assert.strictEqual(out, 'CON Welcome\n1. Balance\n2. Buy airtime\n3. Help');
});

test('navigates a menu choice to a terminal screen', async () => {
  assert.strictEqual(await build().handle({ text: '1' }), 'END Your balance is 500.');
});

test('a prompt screen renders CON', async () => {
  assert.strictEqual(await build().handle({ text: '2' }), 'CON Enter amount:');
});

test('prompt passes typed input to the next screen', async () => {
  const out = await build().handle({ text: '2*500', phoneNumber: '+234800' });
  assert.strictEqual(out, 'END Buying 500 airtime for +234800.');
});

test('inline handler option works', async () => {
  assert.strictEqual(await build().handle({ text: '3' }), 'END Call 100.');
});

test('invalid menu choice ends with the default message', async () => {
  assert.strictEqual(await build().handle({ text: '9' }), 'END Invalid choice.');
});

test('custom invalidText is honoured', async () => {
  const r = createRouter({ start: 's' });
  r.screen('s', (c) => c.menu('Pick', [{ label: 'A', next: 'a' }], { invalidText: 'Nope.' }));
  r.screen('a', (c) => c.end('A'));
  assert.strictEqual(await r.handle({ text: '5' }), 'END Nope.');
});

test('history exposes the full input trail', async () => {
  const r = createRouter({ start: 'm' });
  r.screen('m', (c) => c.menu('M', [{ label: 'x', next: 'p' }]));
  r.screen('p', (c) => c.prompt('val?', { next: 'done' }));
  r.screen('done', (c) => c.end(`history=${c.history.join(',')} input=${c.input}`));
  assert.strictEqual(await r.handle({ text: '1*42' }), 'END history=1,42 input=42');
});

test('expressHandler replies text/plain', async () => {
  const handler = expressHandler(build());
  let contentType, body;
  const res = {
    set: (k, v) => { if (k === 'Content-Type') contentType = v; },
    send: (b) => { body = b; },
  };
  await handler({ body: { text: '1' } }, res);
  assert.strictEqual(contentType, 'text/plain');
  assert.strictEqual(body, 'END Your balance is 500.');
});

test('parseInputs splits the trail', () => {
  assert.deepStrictEqual(parseInputs(''), []);
  assert.deepStrictEqual(parseInputs(null), []);
  assert.deepStrictEqual(parseInputs('1*2*3'), ['1', '2', '3']);
});
