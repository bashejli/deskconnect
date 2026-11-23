window.DC = {
  modules: {},
  order: [],
  ws: null,
  conn: { status: 'disconnected', pcName: '', rtt: null },
  statusListeners: [],
  register(m) {
    this.modules[m.name] = m;
    this.order.push(m.name);
  },
};

// ---------- Cilësimet ----------
const DEFAULT_SETTINGS = {
  theme: 'dark', // auto | dark | light
  lang: 'auto', // auto | sq | en
  sens: 1.6, // ndjeshmëria e touchpad-it
  vibration: true,
  sound: false,
  autoReconnect: true,
  layout: {}, // { control: [{id, visible}], media: [...] }
};

DC.settings = (() => {
  let data = { ...DEFAULT_SETTINGS };
  try {
    const saved = JSON.parse(localStorage.getItem('dc_settings') || '{}');
    if (saved && typeof saved === 'object') data = { ...data, ...saved };
  } catch {}
  if (!data.layout || typeof data.layout !== 'object') data.layout = {};

  const listeners = [];
  const persist = () => {
    try {
      localStorage.setItem('dc_settings', JSON.stringify(data));
    } catch {}
  };

  return {
    get: (k) => data[k],
    set(k, v) {
      data[k] = v;
      persist();
      listeners.forEach((fn) => fn(k, v));
    },
    reset() {
      data = { ...DEFAULT_SETTINGS, layout: {} };
      persist();
      listeners.forEach((fn) => fn(null, null));
    },
    onChange: (fn) => listeners.push(fn),
  };
})();

DC.applyTheme = () => {
  const t = DC.settings.get('theme');
  const dark =
    t === 'dark' || (t === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
};
DC.applyTheme();
try {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => DC.applyTheme());
} catch {}

// ---------- PC-të e ruajtura në këtë telefon ----------
DC.pcs = {
  list() {
    try {
      const l = JSON.parse(localStorage.getItem('dc_pcs') || '[]');
      return Array.isArray(l) ? l : [];
    } catch {
      return [];
    }
  },
  save(list) {
    try {
      localStorage.setItem('dc_pcs', JSON.stringify(list));
    } catch {}
  },
  upsert(host, name) {
    const l = this.list().filter((p) => p.host !== host);
    l.unshift({ host, name, lastConnected: Date.now() });
    this.save(l.slice(0, 20));
  },
  remove(host) {
    this.save(this.list().filter((p) => p.host !== host));
  },
};

// ---------- Ndihmës ----------
const $ = (id) => document.getElementById(id);
const clampN = (v, a, b) => Math.min(b, Math.max(a, v));
const send = (o) => DC.ws && DC.ws.readyState === 1 && DC.ws.send(JSON.stringify(o));
const token = () => localStorage.getItem('dc_token') || '';
const api = (url, opts = {}) =>
  fetch(url, { ...opts, headers: { ...(opts.headers || {}), 'x-token': token() } });

// Reagimi: dridhje + tingull
const haptic = (ms = 15) => {
  if (DC.settings.get('vibration') && navigator.vibrate) {
    try {
      navigator.vibrate(ms);
    } catch {}
  }
};

let audioCtx = null;
const sfx = (freq = 880) => {
  if (!DC.settings.get('sound')) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.08, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.06);
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + 0.07);
  } catch {}
};

const feedback = () => {
  haptic();
  sfx();
};

function deviceName() {
  const ua = navigator.userAgent;
  const os = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
    ? 'iPad'
    : /Android/.test(ua)
    ? 'Android'
    : /Windows/.test(ua)
    ? 'Windows'
    : /Mac/.test(ua)
    ? 'Mac'
    : 'Phone';
  const br = /EdgA?\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
    ? 'Opera'
    : /SamsungBrowser/.test(ua)
    ? 'Samsung Browser'
    : /Firefox|FxiOS/.test(ua)
    ? 'Firefox'
    : /Chrome|CriOS/.test(ua)
    ? 'Chrome'
    : /Safari/.test(ua)
    ? 'Safari'
    : 'Browser';
  return os + ' • ' + br;
}

function mkBtn(label, fn) {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = fn;
  return b;
}

function fmtSize(b) {
  if (b < 1024) return b + ' B';
  if (b < 1024 ** 2) return (b / 1024).toFixed(1) + ' KB';
  if (b < 1024 ** 3) return (b / 1024 ** 2).toFixed(1) + ' MB';
  return (b / 1024 ** 3).toFixed(2) + ' GB';
}

async function copyToPhone(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {}
  ta.remove();
  return ok;
}

function addTransfer(title, container) {
  const d = document.createElement('div');
  d.className = 'item';
  const name = document.createElement('div');
  name.className = 'txt';
  name.textContent = title;
  const bar = document.createElement('div');
  bar.className = 'bar';
  const fill = document.createElement('div');
  fill.className = 'fill';
  bar.appendChild(fill);
  const pct = document.createElement('div');
  pct.className = 'meta';
  pct.textContent = '0%';
  d.appendChild(name);
  d.appendChild(bar);
  d.appendChild(pct);
  (container || $('transfers')).prepend(d);
  return {
    set(p) {
      const v = Math.max(0, Math.min(1, p));
      fill.style.width = v * 100 + '%';
      pct.textContent = Math.round(v * 100) + '%';
    },
    done() {
      fill.style.width = '100%';
      pct.textContent = t('transfer.done');
    },
    fail() {
      d.classList.add('fail');
      pct.textContent = t('transfer.fail');
    },
  };
}

async function download(dir, name, size, container) {
  const tr = addTransfer('⬇ ' + name, container);
  try {
    const r = await api('/api/download?dir=' + dir + '&name=' + encodeURIComponent(name));
    if (!r.ok) throw new Error('http ' + r.status);
    const total = Number(r.headers.get('content-length')) || size || 0;
    const reader = r.body.getReader();
    const chunks = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      tr.set(total ? got / total : 0);
    }
    const url = URL.createObjectURL(new Blob(chunks));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    tr.done();
  } catch {
    tr.fail();
  }
}