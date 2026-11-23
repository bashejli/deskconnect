import * as control from './control.js';
import * as media from './media.js';
import * as clipboard from './clipboard.js';
import * as info from './info.js';
import * as devices from './devices.js';

const modules = [control, media, clipboard, info, devices];

export async function route(msg, ctx) {
  try {
    for (const m of modules) {
      if (await m.handle(msg, ctx)) return true;
    }
    return false;
  } catch (e) {
    console.error('module error:', e.message);
    return true;
  }
}

export function releaseAll(ws) {
  modules.forEach((m) => m.release?.(ws));
}