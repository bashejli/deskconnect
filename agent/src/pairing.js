import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';

const dir = path.join(os.homedir(), '.deskconnect');
const file = path.join(dir, 'devices.json');
fs.mkdirSync(dir, { recursive: true });

let devices = [];
try {
  devices = JSON.parse(fs.readFileSync(file, 'utf8'));
} catch {}

const save = () => fs.writeFileSync(file, JSON.stringify(devices, null, 2));

let code = '';
export const getCode = () => code;
export const refreshCode = () => {
  code = String(crypto.randomInt(100000, 1000000));
  return code;
};
refreshCode();

// Mbrojtje nga provat e shumta të kodit
const MAX_FAILS = 8;
const FAIL_WINDOW_MS = 10 * 60 * 1000;
const LOCK_MS = 60 * 1000;
let failCount = 0;
let lastFail = 0;
let lockedUntil = 0;

export function pairDevice(inputCode, deviceName) {
  if (Date.now() < lockedUntil) return null;

  if (!inputCode || String(inputCode) !== code) {
    if (Date.now() - lastFail > FAIL_WINDOW_MS) failCount = 0;
    lastFail = Date.now();
    if (++failCount >= MAX_FAILS) {
      failCount = 0;
      lockedUntil = Date.now() + LOCK_MS;
      refreshCode(); // kodi i hamendësuar bëhet i pavlefshëm
    }
    return null;
  }

  failCount = 0;
  const device = {
    id: crypto.randomUUID(),
    name: String(deviceName || 'Phone').slice(0, 50),
    token: crypto.randomBytes(32).toString('hex'),
    pairedAt: new Date().toISOString(),
  };
  devices.push(device);
  save();
  return device;
}

export const authDevice = (token) =>
  devices.find((d) => d.token === token) || null;

export function removeDevice(id) {
  devices = devices.filter((d) => d.id !== id);
  save();
}

export const listDevices = () => devices.map(({ token, ...d }) => d);