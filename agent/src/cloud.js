import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { getCode } from './pairing.js';
import { getLocalIP } from './net.js';

const DIR = path.join(os.homedir(), '.deskconnect');
const FILE = path.join(DIR, 'agent.json');
const BEAT_MS = 30000;

let cfg = null;
let url = '';
let port = 0;
let status = 'off'; // off | pending | on | error
let onChange = null;
let timer = null;

function loadConfig() {
  let c = {};
  try {
    c = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {};
  } catch {}

  let changed = false;
  if (typeof c.agentId !== 'string' || !c.agentId) {
    c.agentId = crypto.randomUUID();
    changed = true;
  }
  if (typeof c.cloudUrl !== 'string') {
    c.cloudUrl = '';
    changed = true;
  }
  if (changed) {
    try {
      fs.mkdirSync(DIR, { recursive: true });
      fs.writeFileSync(FILE, JSON.stringify(c, null, 2));
    } catch {}
  }
  return c;
}

function cleanUrl(u) {
  const s = String(u || '').trim().replace(/\/+$/, '');
  if (/^https:\/\/[A-Za-z0-9.-]+(:\d+)?$/.test(s)) return s;
  if (/^http:\/\/localhost(:\d+)?$/.test(s)) return s;
  return '';
}

function setStatus(s) {
  if (s === status) return;
  status = s;
  if (onChange) onChange();
}

async function beat() {
  if (!url) return;
  const ip = getLocalIP();
  if (ip === 'localhost') return setStatus('error');
  try {
    const r = await fetch(url + '/api/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        agentId: cfg.agentId,
        code: getCode(),
        ip,
        port,
        name: os.hostname(),
      }),
      signal: AbortSignal.timeout(8000),
    });
    setStatus(r.ok ? 'on' : 'error');
  } catch {
    setStatus('error');
  }
}

export const cloudStatus = () => status;
export const cloudUrl = () => url;
export const beatNow = () => {
  beat();
};

export function startCloud(opts) {
  port = opts.port;
  onChange = opts.onChange || null;
  cfg = loadConfig();

  const raw = (process.env.DESKCONNECT_CLOUD_URL || cfg.cloudUrl || '').trim();

  // bosh ose "off" = çiftimi online i çaktivizuar
  if (!raw || raw.toLowerCase() === 'off') {
    status = 'off';
    return;
  }

  url = cleanUrl(raw);
  if (!url) {
    status = 'error';
    return;
  }

  status = 'pending';
  beat();
  timer = setInterval(beat, BEAT_MS);
  timer.unref?.();
}