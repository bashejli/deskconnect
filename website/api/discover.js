import { db, ipHash, noStore } from '../lib/db.js';

export default async function handler(req, res) {
  noStore(res);
  if (req.method !== 'GET') return res.status(405).json({ ok: false });

  try {
    const since = new Date(Date.now() - 120 * 1000).toISOString();
    const { data, error } = await db()
      .from('dc_agents')
      .select('local_ip, port, pc_name')
      .eq('ip_hash', ipHash(req))
      .gt('updated_at', since)
      .order('updated_at', { ascending: false })
      .limit(5);
    if (error) throw error;

    res.status(200).json({
      ok: true,
      pcs: (data || []).map((r) => ({ name: r.pc_name, url: `http://${r.local_ip}:${r.port}/` })),
    });
  } catch (e) {
    console.error('discover:', e.message);
    res.status(500).json({ ok: false, pcs: [] });
  }
}