import os from 'os';

export function getLocalIP() {
  const all = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const n of list) {
      if ((n.family === 'IPv4' || n.family === 4) && !n.internal) all.push(n.address);
    }
  }
  return all.find((a) => a.startsWith('192.168.')) || all[0] || 'localhost';
}

const HOST_RE = /^(localhost|\d{1,3}(\.\d{1,3}){3}|\[[0-9a-f:]+\])$/i;

// true vetëm nëse kërkesa vjen nga vetë kompjuteri ku punon Agent-i
export function isLocalRequest(req) {
  // mbrojtje nga DNS rebinding: Host duhet të jetë IP ose localhost, jo domain
  const host = String(req.headers.host || '').replace(/:\d+$/, '');
  if (!HOST_RE.test(host)) return false;

  let addr = req.socket.remoteAddress || '';
  if (addr.startsWith('::ffff:')) addr = addr.slice(7);

  const mine = new Set(['127.0.0.1', '::1']);
  for (const list of Object.values(os.networkInterfaces())) {
    for (const n of list) mine.add(n.address);
  }
  return mine.has(addr);
}