import { exec } from 'node:child_process';

const DELAY = 15; // sekonda deri te fikja/rinisja, që mund të anulohet

const run = (cmd) =>
  exec(cmd, { windowsHide: true }, (err) => {
    if (err) console.error('power error:', err.message);
  });

function power(action, confirm) {
  if (process.platform !== 'win32') {
    console.warn('power: veprimet mbështeten vetëm në Windows');
    return;
  }
  if (action === 'lock') run('rundll32.exe user32.dll,LockWorkStation');
  else if (action === 'sleep' && confirm) run('rundll32.exe powrprof.dll,SetSuspendState 0,1,0');
  else if (action === 'restart' && confirm) run(`shutdown /r /t ${DELAY}`);
  else if (action === 'shutdown' && confirm) run(`shutdown /s /t ${DELAY}`);
}

export async function handle(msg) {
  if (msg.type === 'tools_power') {
    power(String(msg.action), msg.confirm === true);
    return true;
  }
  if (msg.type === 'tools_power_cancel') {
    if (process.platform === 'win32') run('shutdown /a');
    return true;
  }
  return false;
}