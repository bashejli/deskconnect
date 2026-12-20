import { keyboard, Key, screen, FileType } from '@nut-tree-fork/nut-js';
import clipboard from 'clipboardy';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const MAX_TEXT = 5000;
const MAX_SHOT = 12 * 1024 * 1024; // 12 MB
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// radhë: veprimet me tastierë/clipboard nuk duhet të përzihen
let queue = Promise.resolve();
const enqueue = (fn) => {
  const p = queue.then(fn, fn);
  queue = p.catch(() => {});
  return p;
};

async function typeText(text, enter) {
  let old = null;
  try {
    old = await clipboard.read();
  } catch {}
  const oldDelay = keyboard.config.autoDelayMs;
  keyboard.config.autoDelayMs = 0;
  try {
    await clipboard.write(text);
    await sleep(120);
    await keyboard.pressKey(Key.LeftControl, Key.V);
    await keyboard.releaseKey(Key.LeftControl, Key.V);
    if (enter) {
      await sleep(80);
      await keyboard.pressKey(Key.Enter);
      await keyboard.releaseKey(Key.Enter);
    }
    await sleep(400);
  } finally {
    keyboard.config.autoDelayMs = oldDelay;
    if (old !== null) {
      try {
        await clipboard.write(old); // rikthen clipboard-in e mëparshëm
      } catch {}
    }
  }
}

function openLink(url) {
  return new Promise((resolve, reject) => {
    let u;
    try {
      u = new URL(url);
    } catch {
      return reject(new Error('URL i pavlefshëm'));
    }
    if ((u.protocol !== 'http:' && u.protocol !== 'https:') || url.length > 2000) {
      return reject(new Error('lejohen vetëm http/https'));
    }
    if (process.platform !== 'win32') return reject(new Error('vetëm Windows'));
    const p = spawn('explorer.exe', [u.href], { detached: true, stdio: 'ignore' });
    p.once('error', reject);
    p.once('spawn', () => {
      p.unref();
      resolve();
    });
  });
}

async function takeShot() {
  const dir = path.join(os.tmpdir(), 'deskconnect-shot');
  await fs.mkdir(dir, { recursive: true });
  const name = 'shot-' + Date.now();
  let file = await screen.capture(name, FileType.JPG, dir);
  if (typeof file !== 'string') file = path.join(dir, name + '.jpg');
  try {
    const buf = await fs.readFile(file);
    if (buf.length > MAX_SHOT) throw new Error('foto shumë e madhe');
    return { buf, name: name + '.jpg' };
  } finally {
    fs.unlink(file).catch(() => {});
  }
}

export async function handle(msg, ctx) {
  switch (msg.type) {
    case 'quick_text': {
      const text = String(msg.text ?? '').slice(0, MAX_TEXT);
      if (!text) return true;
      try {
        await enqueue(() => typeText(text, msg.enter === true));
        ctx.send({ type: 'quick_ok', what: 'text' });
      } catch (e) {
        console.error('quick text error:', e.message);
        ctx.send({ type: 'quick_fail', what: 'text' });
      }
      return true;
    }

    case 'quick_link': {
      try {
        await openLink(String(msg.url ?? ''));
        ctx.send({ type: 'quick_ok', what: 'link' });
      } catch (e) {
        console.error('quick link error:', e.message);
        ctx.send({ type: 'quick_fail', what: 'link' });
      }
      return true;
    }

    case 'quick_shot': {
      try {
        const { buf, name } = await takeShot();
        ctx.send({ type: 'quick_shot', mime: 'image/jpeg', name, data: buf.toString('base64') });
      } catch (e) {
        console.error('quick shot error:', e.message);
        ctx.send({ type: 'quick_fail', what: 'shot' });
      }
      return true;
    }

    default:
      return false;
  }
}