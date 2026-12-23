'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const { createRouter } = require('../src/index.js');

const session = { sessionId: 's1', phoneNumber: '+234800' };

function transferRouter(recipients, options) {
  const router = createRouter({ start: 'send', ...options });
  return router.screen('send', (ctx) =>
    ctx.menu('Send to', recipients.map((name) => ({
      label: name,
      next: (c) => c.prompt(`Amount for ${name}`, {
        next: (d) => d.end(`Sent ${d.input} to ${name}`),
      }),
    })))
  );
}

test('a list that changes during a session does not change who is paid', async () => {
  const recipients = ['Ada', 'Bola'];
  const router = transferRouter(recipients);
  await router.handle({ ...session, text: '' });
  assert.strictEqual(await router.handle({ ...session, text: '2' }), 'CON Amount for Bola');
  recipients.unshift('Zed');
  assert.strictEqual(await router.handle({ ...session, text: '2*500' }), 'END Sent 500 to Bola');
});

function paymentRouter(options) {
  const router = createRouter({ start: 'menu', ...options });
  router.payments = 0;
  router.screen('menu', (ctx) => ctx.menu('M', [{ label: 'Pay', next: 'pay' }]));
  router.screen('pay', async (ctx) => {
    router.payments++;
    return ctx.end('Paid');
  });
  return router;
}

test('repeated and overlapping requests of one session pay once', async () => {
  const router = paymentRouter();
  const pay = () => router.handle({ ...session, text: '1' });
  assert.deepStrictEqual(await Promise.all([pay(), pay()]), ['END Paid', 'END Paid']);
  assert.strictEqual(await pay(), 'END Paid');
  assert.strictEqual(router.payments, 1);
});

test('another session, another phone or an expired session starts fresh', async () => {
  let clock = 0;
  const router = paymentRouter({ sessionTtlMs: 1000, now: () => clock });
  await router.handle({ ...session, text: '1' });
  await router.handle({ ...session, sessionId: 's2', text: '1' });
  await router.handle({ ...session, phoneNumber: '+234801', text: '1' });
  assert.strictEqual(router.payments, 3);
  clock = 1001;
  await router.handle({ ...session, text: '1' });
  assert.strictEqual(router.payments, 4);
});

test('ctx.input holds the menu pick', async () => {
  const router = createRouter();
  router.screen('start', (ctx) => ctx.menu('M', [{ label: 'x', next: (c) => c.end(c.input) }]));
  assert.strictEqual(await router.handle({ text: '1' }), 'END 1');
});

test('onError gets handler errors, unknown screens and empty results', async () => {
  const errors = [];
  const router = createRouter({ onError: (error) => errors.push(error.message) });
  const screens = [() => { throw new Error('db down'); }, () => undefined, (c) => c.menu('M', [{ label: 'x', next: 'typo' }])];
  for (const handler of screens) {
    router.screen('start', handler);
    assert.strictEqual(await router.handle({ text: '1' }), 'END Something went wrong.');
  }
  assert.match(errors[0], /db down/);
  assert.match(errors[1], /must return/);
  assert.match(errors[2], /"typo" is not registered/);
});

test('an onError that throws does not break the reply', async () => {
  const router = createRouter({ onError: () => { throw new Error('logger down'); } });
  assert.strictEqual(await router.handle({ text: '' }), 'END Something went wrong.');
});
