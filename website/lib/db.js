import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';

let client = null;

export function db() {
  if (!client) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY');
    client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return client;
}

export function hash(value) {
  const salt = process.env.HASH_SALT;
  if (!salt) throw new Error('missing HASH_SALT');
  return crypto.createHash('sha256').update(salt + '|' + String(value)).digest('hex');
}

function expandV6(ip) {
  const [head, tail] = ip.split('::');
  const h = head ? head.split(':') : [];
  const t = tail !== undefined && tail ? tail.split(':') : [];
  const full = tail === undefined ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t];
  return full.map((x) => x.padStart(4, '0'));
}

// IPv4 → vetë IP-ja; IPv6 → prefiksi /64 (i njëjti për gjithë pajisjet e rrjetit)
export function ipKey(raw) {
  let ip = String(raw || '').trim();
  if (ip.startsWith('::ffff:')) ip = ip.slice(7);
  if (ip.includes(':')) {
    try {
      return expandV6(ip).slice(0, 4).join(':');
    } catch {
      return ip;
    }
  }
  return ip;
}

export function clientIp(req) {
  const h = req.headers;
  const raw =
    h['x-vercel-forwarded-for'] || h['x-forwarded-for'] || h['x-real-ip'] || (req.socket && req.socket.remoteAddress) || '';
  return String(raw).split(',')[0].trim();
}

export const ipHash = (req) => hash('ip:' + ipKey(clientIp(req)));
export const codeHash = (code) => hash('code:' + code);

export function readBody(req) {
  const b = req.body;
  if (b && typeof b === 'object') return b;
  if (typeof b === 'string') {
    try {
      return JSON.parse(b);
    } catch {}
  }
  return {};
}

export const noStore = (res) => res.setHeader('Cache-Control', 'no-store');