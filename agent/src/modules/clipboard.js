import clipboard from 'clipboardy';
import { keyboard, Key } from '@nut-tree-fork/nut-js';

const MAX_LEN = 50000;
const MAX_HISTORY = 50;

let history = [];
let lastText = null;
let timer = null;
let polling = false;
let nextId = 1;
const subs = new Map(); // ws -> send

function addItem(text, source) {
  const item = { id: nextId++, text, source, time: Date.now() };
  history.unshift(item);
  if (history.length > MAX_HISTORY) history.pop();
  return item;
}

function broadcast(data) {
  for (const send of subs.values()) send(data);
}

async function poll() {
  if (polling || lastText === null) return;
  polling = true;
  try {
    const text = await clipboard.read();
    if (text && text !== lastText) {
      lastText = text;
      const item = addItem(text.slice(0, MAX_LEN), 'pc');
      broadcast({ type: 'clip_new', item });
    }
  } catch {
    // clipboard i zënë nga një program tjetër, provojmë prapë në sekondën tjetër
  } finally {
    polling = false;
  }
}

function ensurePolling() {
  if (timer) return;
  lastText = null;
  timer = setInterval(poll, 1000);
  clipboard
    .read()
    .then((t) => {
      lastText = t;
    })
    .catch(() => {
      lastText = '';
    });
}

function stopPollingIfIdle() {
  if (subs.size === 0 && timer) {
    clearInterval(timer);
    timer = null;
  }
}

export async function handle(msg, ctx) {
  switch (msg.type) {
    case 'clip_start':
      subs.set(ctx.ws, ctx.send);
      ensurePolling();
      ctx.send({ type: 'clip_state', history });
      return true;

    case 'clip_stop':
      subs.delete(ctx.ws);
      stopPollingIfIdle();
      return true;

    case 'clip_get': {
      const text = await clipboard.read().catch(() => '');
      ctx.send({ type: 'clip_current', text: text.slice(0, MAX_LEN) });
      return true;
    }

    case 'clip_set': {
      const text = String(msg.text ?? '').slice(0, MAX_LEN);
      if (!text) return true;

      lastText = text;
      await clipboard.write(text);

      if (!history[0] || history[0].text !== text) {
        const item = addItem(text, 'phone');
        broadcast({ type: 'clip_new', item });
      }

      if (msg.paste) {
        await new Promise((r) => setTimeout(r, 150));
        await keyboard.pressKey(Key.LeftControl, Key.V);
        await keyboard.releaseKey(Key.LeftControl, Key.V);
      }

      ctx.send({ type: 'clip_ok', paste: !!msg.paste });
      return true;
    }

    case 'clip_clear':
      history = [];
      broadcast({ type: 'clip_state', history });
      ctx.send({ type: 'clip_state', history });
      return true;

    default:
      return false;
  }
}

export function release(ws) {
  if (ws) {
    subs.delete(ws);
    stopPollingIfIdle();
  }
}