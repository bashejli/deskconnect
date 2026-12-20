import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DIR = path.join(os.homedir(), '.deskconnect');
const FILE = path.join(DIR, 'apps.json');
const KINDS = new Set(['app', 'folder', 'file', 'url', 'uri']);

// Lista fillestare. Redaktoje nga skedari apps.json (butoni "Ndrysho listën në PC").
const DEFAULTS = [
  { name: 'Browser', kind: 'url', target: 'https://www.google.com' },
  { name: 'Calculator', kind: 'app', target: 'calc.exe' },
  { name: 'Notepad', kind: 'app', target: 'notepad.exe' },
  { name: 'Task Manager', kind: 'app', target: 'taskmgr.exe' },
  { name: 'Downloads', kind: 'folder', target: '%USERPROFILE%\\Downloads' },
  { name: 'Documents', kind: 'folder', target: '%USERPROFILE%\\Documents' },
  { name: 'Desktop', kind: 'folder', target: '%USERPROFILE%\\Desktop' },
  { name: 'Settings', kind: 'uri', target: 'ms-settings:' },
];

function ensureFile() {
  fs.mkdirSync(DIR, { recursive: true });
  if (!fs.existsSync(FILE)) fs.writeFileSync(FILE, JSON.stringify(DEFAULTS, null, 2));
}

const expand = (s) => s.replace(/%([^%]+)%/g, (m, v) => process.env[v] ?? m);

function load() {
  try {
    ensureFile();
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((x) => x && typeof x.name === 'string' && typeof x.target === 'string' && KINDS.has(x.kind))
      .slice(0, 60)
      .map((x, i) => ({
        id: String(x.id ?? i),
        name: x.name.slice(0, 30),
        kind: x.kind,
        target: expand(x.target),
        args: Array.isArray(x.args) ? x.args.map(String) : [],
      }));
  } catch (e) {
    console.error('apps.json:', e.message);
    return [];
  }
}

function start(file, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(file, args, { detached: true, stdio: 'ignore' });
    p.once('error', reject);
    p.once('spawn', () => {
      p.unref();
      resolve();
    });
  });
}

async function launch(it) {
  if (process.platform !== 'win32') throw new Error('vetëm Windows');
  if (it.kind === 'app') return start(it.target, it.args);
  if (it.kind === 'url' && !/^https?:\/\//i.test(it.target)) throw new Error('URL i pavlefshëm');
  // folder, file, url, uri: i hap Explorer me aplikacionin e paracaktuar
  return start('explorer.exe', [it.target]);
}

export async function handle(msg, ctx) {
  switch (msg.type) {
    case 'apps_list': {
      const items = load().map(({ id, name, kind }) => ({ id, name, kind }));
      ctx.send({ type: 'apps_list', items });
      return true;
    }

    case 'apps_open': {
      const it = load().find((x) => x.id === String(msg.id));
      if (!it) {
        ctx.send({ type: 'apps_fail', name: '' });
        return true;
      }
      try {
        await launch(it);
        ctx.send({ type: 'apps_ok', name: it.name });
      } catch (e) {
        console.error('apps open error:', e.message);
        ctx.send({ type: 'apps_fail', name: it.name });
      }
      return true;
    }

    case 'apps_edit': {
      ensureFile();
      if (process.platform === 'win32') {
        spawn('notepad.exe', [FILE], { detached: true, stdio: 'ignore' })
          .on('error', () => {})
          .unref();
      }
      return true;
    }

    default:
      return false;
  }
}