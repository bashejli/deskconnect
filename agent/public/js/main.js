let currentTab = null;
let ws = null;
let retryTimer = null;
let retryCount = 0;
let pingTimer = null;
let lastPong = 0;
let wantConnected = false; // true = duam të jemi të lidhur (rilidhet vetë nëse humbet)
let appShown = false;
let pairState = null; // [çelësi, vars] i mesazhit nën kodin

function renderPair() {
  $('pairMsg').textContent = pairState ? t(pairState[0], pairState[1]) : '';
}

function pairMsg(key, vars) {
  pairState = key ? [key, vars] : null;
  renderPair();
}

// ---------- Statusi ----------
function renderStatus() {
  const c = DC.conn;
  let txt;
  if (c.status === 'connected') {
    txt = t('st.connected', { pc: c.pcName }) + (c.rtt != null ? ' • ' + c.rtt + ' ms' : '');
  } else if (c.status === 'connecting') {
    txt = t('st.connecting');
  } else if (c.status === 'reconnecting') {
    txt = t('st.reconnecting');
  } else {
    txt = t('st.disconnected');
  }
  // pika me ngjyrë vizatohet nga CSS, prandaj heqim emoji-n në fillim
  $('s').textContent = txt.replace(/^[^\p{L}\p{N}]+/u, '');
  $('s').dataset.state = c.status;

  const showBanner = appShown && c.status !== 'connected';
  $('banner').style.display = showBanner ? 'flex' : 'none';
  $('bannerTxt').textContent =
    c.status === 'connecting' ? t('banner.connecting') : t('banner.reconnecting', { n: retryCount });

  DC.statusListeners.forEach((fn) => {
    try {
      fn(c);
    } catch {}
  });
}

function setStatus(status, pcName) {
  DC.conn.status = status;
  if (pcName) DC.conn.pcName = pcName;
  if (status !== 'connected') DC.conn.rtt = null;
  renderStatus();
}

function showScreen() {
  $('pair').style.display = appShown ? 'none' : 'block';
  $('app').style.display = appShown ? 'block' : 'none';
  $('reconnect').style.display = !appShown && token() ? 'block' : 'none';
}

// ---------- Tab-et ----------
function setTab(name) {
  if (currentTab && currentTab !== name) DC.modules[currentTab]?.onHide?.();
  currentTab = name;

  document.querySelectorAll('#panels .panel').forEach((p) => {
    p.style.display = p.id === 'tab-' + name ? 'block' : 'none';
  });
  document.querySelectorAll('#tabs .tab').forEach((b) => {
    b.classList.toggle('on', b.dataset.tab === name);
  });

  window.scrollTo(0, 0);
  DC.modules[name].onShow?.();
}

// ---------- Socket ----------
const notifyDisconnected = () => DC.order.forEach((n) => DC.modules[n].onDisconnected?.());

function stopPing() {
  clearInterval(pingTimer);
  pingTimer = null;
}

function startPing() {
  stopPing();
  lastPong = Date.now();
  pingTimer = setInterval(() => {
    if (!ws || ws.readyState !== 1) return;
    if (Date.now() - lastPong > 12000) {
      dropConnection(); // lidhje e vdekur (p.sh. u ndërrua Wi-Fi)
      return;
    }
    send({ type: 'ping', t: Date.now() });
  }, 4000);
}

function closeSocket() {
  if (!ws) return;
  const old = ws;
  ws = null;
  DC.ws = null;
  old.onopen = null;
  old.onmessage = null;
  old.onclose = null;
  old.onerror = null;
  try {
    old.close();
  } catch {}
}

function stopAndReset(msgKey) {
  wantConnected = false;
  clearTimeout(retryTimer);
  retryCount = 0;
  closeSocket();
  stopPing();
  notifyDisconnected();
  appShown = false;
  setStatus('disconnected');
  showScreen();
  pairMsg(msgKey);
}

function scheduleRetry() {
  clearTimeout(retryTimer);
  const delay = Math.min(10000, 1000 * 2 ** Math.min(retryCount, 4)); // 1s, 2s, 4s, 8s, 10s
  retryCount++;
  retryTimer = setTimeout(tryReconnect, delay);
}

function tryReconnect() {
  clearTimeout(retryTimer);
  if (!token()) return;
  wantConnected = true;
  setStatus(appShown ? 'reconnecting' : 'connecting');
  openSocket(() => ({ type: 'auth', token: token() }));
}

function handleClose() {
  stopPing();
  const wasShown = appShown;
  ws = null;
  DC.ws = null;
  notifyDisconnected();

  if (wantConnected && DC.settings.get('autoReconnect') && token()) {
    setStatus(wasShown ? 'reconnecting' : 'connecting');
    scheduleRetry();
  } else {
    stopAndReset(wasShown ? 'pair.lost' : 'pair.failed');
  }
}

function dropConnection() {
  closeSocket();
  handleClose();
}

function onAuthed(m) {
  retryCount = 0;
  wantConnected = true;
  pairMsg('');
  DC.pcs.upsert(location.host, m.pcName);

  const wasShown = appShown;
  appShown = true;
  setStatus('connected', m.pcName);
  showScreen();
  startPing();

  if (!wasShown) setTab(DC.order[0]);
  else DC.modules[currentTab]?.onShow?.(); // rilidhje: rifresko tab-in aktual
  DC.order.forEach((n) => DC.modules[n].onConnected?.());
}

function onError(m) {
  if (m.reason === 'invalid_code' || m.reason === 'invalid_token') {
    if (m.reason === 'invalid_token') localStorage.removeItem('dc_token');
    stopAndReset('err.' + m.reason);
  } else {
    console.warn('Agent error:', m.reason, m.got || '');
  }
}

function openSocket(buildMsg) {
  closeSocket();
  const sock = new WebSocket(`ws://${location.host}/ws`);
  ws = sock;
  DC.ws = sock;

  sock.onopen = () => sock.send(JSON.stringify(buildMsg()));

  sock.onmessage = (e) => {
    let m;
    try {
      m = JSON.parse(e.data);
    } catch {
      return;
    }

    if (m.type === 'paired') {
      localStorage.setItem('dc_token', m.token);
      onAuthed(m);
    } else if (m.type === 'authed') {
      onAuthed(m);
    } else if (m.type === 'pong') {
      lastPong = Date.now();
      DC.conn.rtt = Date.now() - m.t;
      renderStatus();
    } else if (m.type === 'error') {
      onError(m);
    } else {
      DC.order.forEach((n) => DC.modules[n].onMessage?.(m));
    }
  };

  sock.onclose = () => {
    if (ws !== sock) return;
    handleClose();
  };
  sock.onerror = () => {}; // onclose vazhdon logjikën
}

// ---------- API për modulet (Settings) ----------
DC.disconnect = () => {
  send({ type: 'disconnect' });
  stopAndReset(null);
};

DC.forget = () => {
  send({ type: 'forget' });
  localStorage.removeItem('dc_token');
  DC.pcs.remove(location.host);
  stopAndReset(null);
};

// ---------- Nisja ----------
async function boot() {
  const tabs = $('tabs');
  const panels = $('panels');

  const htmls = await Promise.all(
    DC.order.map((n) =>
      fetch('/tabs/' + n + '.html')
        .then((r) => r.text())
        .catch(() => t('load.err'))
    )
  );

  DC.order.forEach((name, i) => {
    const b = document.createElement('button');
    b.className = 'tab';
    b.dataset.tab = name;
    b.innerHTML = '<svg class="ic"><use href="#i-' + name + '"/></svg><span data-i18n="tab.' + name + '"></span>';
    b.onclick = () => setTab(name);
    tabs.appendChild(b);

    const p = document.createElement('div');
    p.className = 'panel';
    p.id = 'tab-' + name;
    p.innerHTML = htmls[i];
    panels.appendChild(p);
  });

  for (const name of DC.order) {
    try {
      DC.modules[name].init?.();
    } catch (e) {
      console.error('init error in ' + name, e);
    }
  }

  // reagim (dridhje/tingull) për çdo buton
  document.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('button')) feedback();
  });

  $('go').onclick = () => {
    const code = $('code').value.trim();
    if (!code) {
      pairMsg('pair.needCode');
      return;
    }
    pairMsg('');
    wantConnected = true;
    retryCount = 0;
    setStatus('connecting');
    openSocket(() => ({ type: 'pair', code, deviceName: deviceName() }));
  };

  $('reconnect').onclick = () => {
    pairMsg('');
    retryCount = 0;
    tryReconnect();
  };
  $('bannerRetry').onclick = () => {
    retryCount = 0;
    tryReconnect();
  };
  $('bannerStop').onclick = () => DC.disconnect();

  // rilidhje kur faqja kthehet përpara ose kthehet interneti
  const wake = () => {
    if (!wantConnected || !token()) return;
    if (!ws || ws.readyState !== 1) {
      retryCount = 0;
      tryReconnect();
    } else if (Date.now() - lastPong > 8000) {
      dropConnection();
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') wake();
  });
  window.addEventListener('online', wake);

  // kur ndryshon gjuha, rifresko tekstet e statusit dhe të mesazhit
  DC.langListeners.push(() => {
    renderStatus();
    renderPair();
  });

  showScreen();
  DC.applyLang(); // vendos tekstet e gjuhës (dhe thërret renderStatus)

  // QR: hapet me ?code=... dhe çiftohet vetë
  const urlCode = new URLSearchParams(location.search).get('code');
  if (urlCode) {
    $('code').value = urlCode;
    history.replaceState(null, '', location.pathname);
    $('go').click();
  } else if (token()) {
    tryReconnect();
  }
}

boot();