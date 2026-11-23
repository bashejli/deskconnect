import { db, ipHash, codeHash, readBody, noStore } from '../lib/db.js';

export default async function handler(req, res) {
  noStore(res);
  if (req.method !== 'POST') return res.status(405).json({ ok: false });

  try {
    const code = String(readBody(req).code || '').replace(/\s/g, '');
    if (!/^\d{6}$/.test(code)) return res.status(400).json({ ok: false, error: 'bad_code' });

    const since = new Date(Date.now() - 120 * 1000).toISOString();
    const { data, error } = await db()
      .from('dc_agents')
      .select('local_ip, port, pc_name, ip_hash')
      .eq('code_hash', codeHash(code))
      .gt('updated_at', since)
      .order('updated_at', { ascending: false })
      .limit(5);
    if (error) throw error;

    if (!data || !data.length) return res.status(404).json({ ok: false, error: 'not_found' });

    // nëse disa PC kanë të njëjtin kod, parapëlqe atë në të njëjtin rrjet
    const mine = ipHash(req);
    const a = data.find((r) => r.ip_hash === mine) || data[0];

    res.status(200).json({
      ok: true,
      name: a.pc_name,
      url: `http://${a.local_ip}:${a.port}/?code=${code}`,
      sameNetwork: a.ip_hash === mine,
    });
  } catch (e) {
    console.error('lookup:', e.message);
    res.status(500).json({ ok: false });
  }
}