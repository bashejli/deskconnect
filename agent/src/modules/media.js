import { keyboard, Key } from '@nut-tree-fork/nut-js';

async function tap(...keys) {
  await keyboard.pressKey(...keys);
  await keyboard.releaseKey(...keys);
}

const count = (n) => Math.max(1, Math.min(25, Math.round(Number(n)) || 1));

export async function handle(msg) {
  switch (msg.type) {
    case 'media_playpause':
      await tap(Key.AudioPlay);
      return true;

    case 'media_next':
      await tap(Key.AudioNext);
      return true;

    case 'media_prev':
      await tap(Key.AudioPrev);
      return true;

    case 'media_vol_up':
      for (let i = 0; i < count(msg.count); i++) await tap(Key.AudioVolUp);
      return true;

    case 'media_vol_down':
      for (let i = 0; i < count(msg.count); i++) await tap(Key.AudioVolDown);
      return true;

    case 'media_mute':
      await tap(Key.AudioMute);
      return true;

    // Timeline: kërcim para/prapa (funksionon kur playeri është në fokus)
    // 5 sek = shigjetat, 10 sek = J / L (YouTube)
    case 'media_seek': {
      const back = msg.dir === 'back';
      const big = Number(msg.secs) >= 10;
      const key = big ? (back ? Key.J : Key.L) : back ? Key.Left : Key.Right;
      await tap(key);
      return true;
    }

    // Fullscreen: F (YouTube, VLC...) ose F11 (browser)
    case 'media_fullscreen':
      await tap(msg.mode === 'f11' ? Key.F11 : Key.F);
      return true;

    default:
      return false;
  }
}