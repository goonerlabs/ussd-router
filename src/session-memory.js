'use strict';

const MAX_SESSIONS = 10_000;

/**
 * Remembers what each step of a live session showed, so that a later step uses
 * the menu that the user saw and a repeated request does not run a screen again.
 */
function createSessionMemory({ ttlMs, now }) {
  const sessions = new Map(); // ordered from oldest to newest

  function makeRoom() {
    for (const [id, session] of sessions) {
      const isExpired = now() - session.startedAt > ttlMs;
      if (!isExpired && sessions.size < MAX_SESSIONS) return;
      sessions.delete(id);
    }
  }

  function stepsOf(id) {
    const known = sessions.get(id);
    if (known && now() - known.startedAt <= ttlMs) return known.steps;
    sessions.delete(id);
    makeRoom();
    const session = { startedAt: now(), steps: new Map() };
    sessions.set(id, session);
    return session.steps;
  }

  /** Run `open` once per session and trail. Requests that overlap share the run. */
  return function once(sessionId, trail, open) {
    const steps = stepsOf(sessionId);
    if (!steps.has(trail)) steps.set(trail, open());
    return steps.get(trail);
  };
}

module.exports = { createSessionMemory };
