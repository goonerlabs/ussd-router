'use strict';

const CON = 'CON ';
const END = 'END ';
const FAILURE_REPLY = `${END}Something went wrong.`;

/** Split the `text` field of Africa's Talking into the inputs of the user. */
function parseInputs(text) {
  if (text === undefined || text === null || text === '') return [];
  return String(text).split('*');
}

function render(result) {
  switch (result.kind) {
    case 'menu':
      return CON + [result.title, ...result.items.map((item, i) => `${i + 1}. ${item.label}`)].join('\n');
    case 'prompt':
    case 'con':
      return CON + result.text;
    default:
      return END + result.text;
  }
}

/**
 * What happens when the user enters `input` on a shown screen: either
 * `{ screen }` to open next, or `{ reply }` when there is no next screen.
 */
function follow(result, input) {
  switch (result.kind) {
    case 'menu': {
      const item = result.items[Number(input) - 1];
      return item ? { screen: item.next } : endWith(result.opts.invalidText || 'Invalid choice.');
    }
    case 'prompt':
      return result.next === undefined
        ? endWith('No next screen configured.')
        : { screen: result.next };
    default:
      return { reply: result };
  }
}

const endWith = (text) => ({ reply: { kind: 'end', text } });

module.exports = { FAILURE_REPLY, parseInputs, render, follow };
