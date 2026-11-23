import { listDevices, removeDevice } from '../pairing.js';

function snapshot(ctx) {
  const online = new Set();
  for (const c of ctx.wss.clients) {
    if (c.authed && c.deviceId) online.add(c.deviceId);
  }
  return {
    type: 'devices',
    current: ctx.ws.deviceId,
    devices: listDevices().map((d) => ({ ...d, online: online.has(d.id) })),
  };
}

export async function handle(msg, ctx) {
  switch (msg.type) {
    case 'devices_list':
      ctx.send(snapshot(ctx));
      return true;

    case 'device_remove': {
      const id = String(msg.id || '');
      // telefoni aktual përdor 'forget'
      if (!id || id === ctx.ws.deviceId) return true;
      removeDevice(id);
      for (const c of ctx.wss.clients) {
        if (c.deviceId === id) c.close();
      }
      ctx.send(snapshot(ctx));
      return true;
    }

    default:
      return false;
  }
}