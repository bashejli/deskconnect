import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import { pipeline } from 'stream/promises';
import express from 'express';
import { PDFDocument, degrees } from 'pdf-lib';
import { authDevice } from './pairing.js';

const ROOT = path.join(os.homedir(), 'DeskConnect');

export const dirs = {
  shared: path.join(ROOT, 'Shared'), // PC -> Telefon
  received: path.join(ROOT, 'Received'), // Telefon -> PC
  signatures: path.join(ROOT, 'Signatures'), // firmat PNG
  signed: path.join(ROOT, 'Signed'), // PDF të nënshkruara
};

for (const d of Object.values(dirs)) fs.mkdirSync(d, { recursive: true });

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function cleanName(raw) {
  let n = String(raw || '');
  try {
    n = decodeURIComponent(n);
  } catch {}
  n = path
    .basename(n)
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/[. ]+$/, '')
    .trim()
    .slice(0, 200);
  return n && n !== '.' && n !== '..' ? n : 'file';
}

function uniqueName(dir, name) {
  if (!fs.existsSync(path.join(dir, name))) return name;
  const ext = path.extname(name);
  const base = path.basename(name, ext);
  for (let i = 1; i < 1000; i++) {
    const candidate = `${base} (${i})${ext}`;
    if (!fs.existsSync(path.join(dir, candidate))) return candidate;
  }
  return `${Date.now()}_${name}`;
}

function listDir(dir) {
  const out = [];
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!d.isFile() || d.name.endsWith('.part')) continue;
    try {
      const st = fs.statSync(path.join(dir, d.name));
      out.push({ name: d.name, size: st.size, mtime: st.mtimeMs });
    } catch {}
  }
  return out.sort((a, b) => b.mtime - a.mtime).slice(0, 200);
}

function clamp(n, min, max, fallback) {
  n = Number(n);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

const auth = (req, res, next) => {
  if (authDevice(req.headers['x-token'])) return next();
  res.status(401).json({ error: 'unauthorized' });
};

export function registerFileRoutes(app) {
  // Lista e files-ve
  app.get('/api/files', auth, (req, res) => {
    const dir = dirs[req.query.dir];
    if (!dir) return res.status(400).json({ error: 'bad_dir' });
    try {
      res.json(listDir(dir));
    } catch {
      res.status(500).json({ error: 'list_failed' });
    }
  });

  // Telefon -> PC (stream direkt në disk, me progress nga klienti)
  app.post('/api/upload', auth, async (req, res) => {
    const name = uniqueName(dirs.received, cleanName(req.headers['x-filename']));
    const dest = path.join(dirs.received, name);
    const tmp = dest + '.part';
    try {
      await pipeline(req, fs.createWriteStream(tmp));
      await fs.promises.rename(tmp, dest);
      res.json({ ok: true, name });
    } catch {
      fs.promises.unlink(tmp).catch(() => {});
      if (!res.headersSent) res.status(500).json({ ok: false });
    }
  });

  // PC -> Telefon
  app.get('/api/download', auth, (req, res) => {
    const dir = dirs[req.query.dir];
    if (!dir) return res.status(400).json({ error: 'bad_dir' });
    const name = path.basename(String(req.query.name || ''));
    const file = path.join(dir, name);

    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) return res.status(404).json({ error: 'not_found' });
      res.setHeader('Content-Length', st.size);
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(name)}`);
      const stream = fs.createReadStream(file);
      stream.on('error', () => res.destroy());
      stream.pipe(res);
    });
  });

  // Hap folderin në Explorer te PC
  app.post('/api/open-folder', auth, (req, res) => {
    const dir = dirs[req.query.dir];
    if (!dir) return res.status(400).json({ error: 'bad_dir' });
    try {
      const p = spawn('explorer.exe', [dir], { detached: true, stdio: 'ignore' });
      p.on('error', () => {});
      p.unref();
    } catch {}
    res.json({ ok: true });
  });

  // Ruan firmën PNG që vjen nga telefoni
  app.post('/api/signature', auth, express.raw({ type: () => true, limit: '8mb' }), async (req, res) => {
    const buf = req.body;
    if (!Buffer.isBuffer(buf) || buf.length < 8 || !buf.subarray(0, 8).equals(PNG_SIG)) {
      return res.status(400).json({ ok: false, error: 'not_png' });
    }
    try {
      const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
      const name = uniqueName(dirs.signatures, `signature-${stamp}.png`);
      await fs.promises.writeFile(path.join(dirs.signatures, name), buf);
      res.json({ ok: true, name });
    } catch {
      res.status(500).json({ ok: false });
    }
  });

  // Vendos firmën në PDF dhe e ruan si kopje të re në folderin Signed
  // x, y = këndi i sipërm-majtas i firmës, w = gjerësia (të gjitha si pjesë 0..1 e faqes siç shfaqet)
  app.post('/api/sign-pdf', auth, express.json({ limit: '100kb' }), async (req, res) => {
    const b = req.body || {};
    const dir = dirs[b.dir];
    const name = path.basename(String(b.name || ''));
    const sigName = path.basename(String(b.signature || ''));
    if (!dir || !name.toLowerCase().endsWith('.pdf') || !sigName.toLowerCase().endsWith('.png')) {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }

    try {
      const pdf = await PDFDocument.load(await fs.promises.readFile(path.join(dir, name)));
      const img = await pdf.embedPng(await fs.promises.readFile(path.join(dirs.signatures, sigName)));
      const pages = pdf.getPages();

      const xF = clamp(b.x, 0, 1, 0.6);
      const yF = clamp(b.y, 0, 1, 0.85);
      const wF = clamp(b.w, 0.05, 0.9, 0.25);

      let targets;
      if (b.page === 'all') {
        targets = pages;
      } else {
        const i = Math.min(pages.length, Math.max(1, Math.round(Number(b.page)) || 1)) - 1;
        targets = [pages[i]];
      }

      for (const p of targets) {
        const box = p.getCropBox();
        const W = box.width;
        const H = box.height;
        const rot = ((Math.round((((p.getRotation().angle % 360) + 360) % 360) / 90) * 90) % 360);
        const swap = rot === 90 || rot === 270;

        // përmasat e faqes ashtu siç shfaqet (pas rrotullimit)
        const Wd = swap ? H : W;
        const Hd = swap ? W : H;

        const wd = wF * Wd;
        const hd = (wd * img.height) / img.width;
        const left = xF * Wd;
        const top = yF * Hd;

        // këndi i poshtëm-majtas i firmës në koordinatat e faqes së parrotulluar
        let x, y;
        switch (rot) {
          case 90:
            x = top + hd;
            y = left;
            break;
          case 180:
            x = W - left;
            y = top + hd;
            break;
          case 270:
            x = W - top - hd;
            y = H - left;
            break;
          default:
            x = left;
            y = H - top - hd;
        }

        p.drawImage(img, {
          x: box.x + x,
          y: box.y + y,
          width: wd,
          height: hd,
          rotate: degrees(rot),
        });
      }

      const out = uniqueName(dirs.signed, cleanName(path.basename(name, path.extname(name)) + '-signed.pdf'));
      await fs.promises.writeFile(path.join(dirs.signed, out), await pdf.save());
      res.json({ ok: true, name: out });
    } catch {
      res.status(500).json({ ok: false, error: 'sign_failed' });
    }
  });
}