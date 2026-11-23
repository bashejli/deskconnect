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

export function pairDevice(inputCode, deviceName) {
  if (!inputCode || String(inputCode) !== code) return null;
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