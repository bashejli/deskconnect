import { mouse, keyboard, Key, Button, Point } from '@nut-tree-fork/nut-js';

mouse.config.autoDelayMs = 0;
keyboard.config.autoDelayMs = 0;

const SCROLL_STEP = 10; // sa njësi nga telefoni = 1 "klik" rrotëze (ndryshoje nëse është shumë shpejt/ngadalë)

const num = (v) => (Number.isFinite(v) ? Math.max(-500, Math.min(500, v)) : 0);
const btn = (b) => (b === 'right' ? Button.RIGHT : b === 'middle' ? Button.MIDDLE : Button.LEFT);

const named = {
  enter: Key.Enter,
  backspace: Key.Backspace,
  tab: Key.Tab,
  escape: Key.Escape,
  delete: Key.Delete,
  space: Key.Space,
  up: Key.Up,
  down: Key.Down,
  left: Key.Left,
  right: Key.Right,
  home: Key.Home,
  end: Key.End,
  pageup: Key.PageUp,
  pagedown: Key.PageDown,
};
for (let i = 1; i <= 12; i++) named['f' + i] = Key['F' + i];

const mods = {
  ctrl: Key.LeftControl,
  alt: Key.LeftAlt,
  shift: Key.LeftShift,
  win: Key.LeftSuper,
};

function resolveKey(name) {
  const k = String(name || '').toLowerCase();
  if (named[k]) return named[k];
  if (/^[a-z]$/.test(k)) return Key[k.toUpperCase()];
  if (/^[0-9]$/.test(k)) return Key['Num' + k];
  return null;
}

// Lëvizjet grumbullohen dhe zbatohen çdo 16ms që të mos ngarkohet PC-ja
let mx = 0, my = 0, sx = 0, sy = 0, busy = false;
const held = new Set();

setInterval(async () => {
  if (busy) return;
  busy = true;
  try {
    const dx = Math.round(mx);
    const dy = Math.round(my);
    if (dx || dy) {
      mx -= dx;
      my -= dy;
      const p = await mouse.getPosition();
      await mouse.setPosition(new Point(p.x + dx, p.y + dy));
    }

    const vy = Math.trunc(sy / SCROLL_STEP);
    if (vy) {
      sy -= vy * SCROLL_STEP;
      if (vy > 0) await mouse.scrollDown(vy);
      else await mouse.scrollUp(-vy);
    }

    const vx = Math.trunc(sx / SCROLL_STEP);
    if (vx) {
      sx -= vx * SCROLL_STEP;
      if (vx > 0) await mouse.scrollRight(vx);
      else await mouse.scrollLeft(-vx);
    }
  } catch (e) {
    console.error('control error:', e.message);
  } finally {
    busy = false;
  }
}, 16);

export async function handle(msg) {
  switch (msg.type) {
    case 'mouse_move':
      mx += num(msg.dx);
      my += num(msg.dy);
      return true;

    case 'scroll': // dy pozitiv = poshtë
      sy += num(msg.dy);
      sx += num(msg.dx);
      return true;

    case 'mouse_click':
      await mouse.click(btn(msg.button));
      return true;

    case 'mouse_double':
      await mouse.doubleClick(Button.LEFT);
      return true;

    case 'mouse_down':
      held.add(btn(msg.button));
      await mouse.pressButton(btn(msg.button));
      return true;

    case 'mouse_up':
      held.delete(btn(msg.button));
      await mouse.releaseButton(btn(msg.button));
      return true;

    case 'zoom': {
      const n = Math.max(1, Math.min(10, Math.round(Math.abs(num(msg.amount)) || 1)));
      await keyboard.pressKey(Key.LeftControl);
      try {
        if (msg.dir === 'out') await mouse.scrollDown(n);
        else await mouse.scrollUp(n);
      } finally {
        await keyboard.releaseKey(Key.LeftControl);
      }
      return true;
    }

    case 'key_type': {
      const text = String(msg.text ?? '').slice(0, 500);
      if (text) await keyboard.type(text);
      return true;
    }

    case 'key_press': {
      const k = resolveKey(msg.key);
      if (!k) return true;
      const m = (Array.isArray(msg.mods) ? msg.mods : []).map((x) => mods[x]).filter(Boolean);
      const keys = [...m, k];
      await keyboard.pressKey(...keys);
      await keyboard.releaseKey(...keys);
      return true;
    }

    default:
      return false;
  }
}

// Lëshon butonat e mbajtur (p.sh. kur shkëputet telefoni gjatë drag)
export function release() {
  for (const b of held) mouse.releaseButton(b).catch(() => {});
  held.clear();
}