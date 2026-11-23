import { db, ipHash, codeHash, readBody, noStore } from '../lib/db.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PRIVATE_IP = /^(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})$/;

export default async function handler(req, res) {
  noStore(res);
  if (req.method !== 'POST') return res.status(405).json({ ok: false });

  try {
    const b = readBody(req);
    const agentId = String(b.agentId || '');
    const code = String(b.code || '');
    const ip = String(b.ip || '');
    const port = Number(b.port);
    const name = String(b.name || 'PC').slice(0, 60);

    if (
      !UUID.test(agentId) ||
      !/^\d{6}$/.test(code) ||
      !PRIVATE_IP.test(ip) ||
      !Number.isInteger(port) ||
      port < 1024 ||
      port > 65535
    ) {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }

    const supabase = db();
    const { error } = await supabase.from('dc_agents').upsert({
      agent_id: agentId,
      code_hash: codeHash(code),
      ip_hash: ipHash(req),
      local_ip: ip,
      port,
      pc_name: name,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;

    // pastro rreshtat e vjetër (Agent-ë që nuk punojnë më)
    await supabase
      .from('dc_agents')
      .delete()
      .lt('updated_at', new Date(Date.now() - 10 * 60 * 1000).toISOString());

    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('register:', e.message);
    res.status(500).json({ ok: false });
  }
}