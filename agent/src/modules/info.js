import si from 'systeminformation';

async function snapshot() {
  const [load, mem, bat, wifi] = await Promise.all([
    si.currentLoad(),
    si.mem(),
    si.battery(),
    si.wifiConnections().catch(() => []),
  ]);

  const used = mem.total - mem.available;
  const w = wifi && wifi[0];

  return {
    cpu: Math.round(load.currentLoad),
    ram: {
      used,
      total: mem.total,
      percent: Math.round((used / mem.total) * 100),
    },
    battery: bat.hasBattery
      ? { percent: Math.round(bat.percent), charging: !!bat.isCharging }
      : null,
    wifi: w ? { ssid: w.ssid, signal: w.quality } : null,
  };
}

function stop(ws) {
  if (ws.infoTimer) {
    clearInterval(ws.infoTimer);
    ws.infoTimer = null;
  }
}

function start(ctx) {
  const { ws, send } = ctx;
  let busy = false;

  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      send({ type: 'info', data: await snapshot() });
    } catch (e) {
      console.error('info error:', e.message);
    } finally {
      busy = false;
    }
  };

  tick();
  ws.infoTimer = setInterval(tick, 2000);
}

export async function handle(msg, ctx) {
  switch (msg.type) {
    case 'info_start':
      stop(ctx.ws);
      start(ctx);
      return true;
    case 'info_stop':
      stop(ctx.ws);
      return true;
    default:
      return false;
  }
}

export function release(ws) {
  if (ws) stop(ws);
}