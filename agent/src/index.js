import express from 'express';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import qrcode from 'qrcode-terminal';
import QRCode from 'qrcode';
import { getCode, refreshCode, pairDevice, authDevice, removeDevice } from './pairing.js';
import { route, releaseAll } from './modules/index.js';
import { registerFileRoutes, dirs } from './files.js';
import { getLocalIP, isLocalRequest } from './net.js';
import { startCloud, beatNow, cloudStatus, cloudUrl } from './cloud.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 4455;

function cloudLine() {
  const s = cloudStatus();
  if (s === 'on') return `aktiv (${cloudUrl()})`;
  if (s === 'pending') return 'po lidhet...';
  if (s === 'error') return 'GABIM (kontrollo cloudUrl te .deskconnect\\agent.json dhe internetin)';
  return 'joaktiv (QR dhe adresa lokale funksionojnë njëlloj)';
}

function printPairing() {
  const url = `http://${getLocalIP()}:${PORT}/?code=${getCode()}`;
  console.clear();
  console.log('=== DeskConnect Agent ===');
  console.log(`PC: ${os.hostname()}`);
  console.log(`Adresa: ${url}`);
  console.log(`Kodi manual: ${getCode()}\n`);
  qrcode.generate(url, { small: true });
  console.log('\nSkano QR-in me telefonin (duhet të jetë në të njëjtin Wi-Fi).');
  console.log(`Çiftimi online: ${cloudLine()}`);
  console.log(`\nPC -> Telefon: ${dirs.shared}`);
  console.log(`Telefon -> PC: ${dirs.received}`);
}

const app = express();
app.get('/health', (req, res) => res.json({ app: 'DeskConnect', name: os.hostname() }));

// Të dhënat për faqen e PC-së (QR + kod). Vetëm nga vetë kompjuteri.
let qrCache = { url: '', data: '' };
app.get('/api/pairing-info', async (req, res) => {
  if (!isLocalRequest(req)) return res.status(403).json({ error: 'local_only' });
  res.setHeader('Cache-Control', 'no-store');

  const base = `http://${getLocalIP()}:${PORT}`;
  const url = `${base}/?code=${getCode()}`;
  try {
    if (qrCache.url !== url) {
      qrCache = { url, data: await QRCode.toDataURL(url, { margin: 1, width: 360 }) };
    }
    res.json({
      name: os.hostname(),
      code: getCode(),
      base,
      url,
      qr: qrCache.data,
      cloud: cloudStatus(),
      cloudUrl: cloudUrl(),
    });
  } catch {
    res.status(500).json({ error: 'qr_failed' });
  }
});

registerFileRoutes(app);

// pdf.js (për shfaqjen e faqes së PDF-së te Signature Pad)
const pdfjsDir = path.join(__dirname, '..', 'node_modules', 'pdfjs-dist');
app.use('/pdfjs', express.static(path.join(pdfjsDir, 'build')));
app.use('/pdfjs-cmaps', express.static(path.join(pdfjsDir, 'cmaps')));
app.use('/pdfjs-fonts', express.static(path.join(pdfjsDir, 'standard_fonts')));

app.use(express.static(path.join(__dirname, '..', 'public')));

const server = http.createServer(app);
server.requestTimeout = 0; // lejon upload të mëdhenj (video, APK) pa u ndërprerë
const wss = new WebSocketServer({ server, path: '/ws' });

const send = (ws, data) => ws.readyState === 1 && ws.send(JSON.stringify(data));

wss.on('connection', (ws) => {
  ws.authed = false;
  ws.fails = 0;

  ws.on('close', () => releaseAll(ws));

  ws.on('message', async (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (!ws.authed) {
      if (msg.type === 'pair') {
        const device = pairDevice(msg.code, msg.deviceName);
        if (!device) {
          send(ws, { type: 'error', reason: 'invalid_code' });
          if (++ws.fails >= 5) ws.close();
          return;
        }
        ws.authed = true;
        ws.deviceId = device.id;
        send(ws, { type: 'paired', token: device.token, pcName: os.hostname() });
        refreshCode();
        printPairing();
        beatNow(); // kodi i ri shkon menjëherë në cloud
      } else if (msg.type === 'auth') {
        const device = authDevice(msg.token);
        if (!device) {
          send(ws, { type: 'error', reason: 'invalid_token' });
          if (++ws.fails >= 5) ws.close();
          return;
        }
        ws.authed = true;
        ws.deviceId = device.id;
        send(ws, { type: 'authed', pcName: os.hostname() });
      }
      return;
    }

    switch (msg.type) {
      case 'ping':
        send(ws, { type: 'pong', t: msg.t });
        break;
      case 'disconnect':
        ws.close();
        break;
      case 'forget':
        removeDevice(ws.deviceId);
        ws.close();
        break;
      default:
        if (!(await route(msg, { ws, wss, send: (data) => send(ws, data) }))) {
          send(ws, { type: 'error', reason: 'unknown_type', got: msg.type });
        }
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  printPairing();
  startCloud({ port: PORT, onChange: printPairing });
});