# Changelog

## 0.2.0

Behaviour changes:
- The router remembers the screens of a live session (in one process, for 10 minutes). A list that changes between two steps can no longer send money to another person, and a repeated request no longer runs a payment screen again.
- `ctx.input` holds the menu pick too, as the README always said. Before, it was empty after a menu.
- An unknown screen name and an empty screen result show `END Something went wrong.` and are reported.

New:
- `onError` option. Errors of screens are no longer dropped in silence (default: `console.error`).
- `sessionTtlMs` and `now` options.
