(() => {
  const SITE = window.SITE || {};
  const $ = (id) => document.getElementById(id);

  // ---------- Gjuha ----------
  let lang =
    localStorage.getItem('dc_site_lang') ||
    ((navigator.language || '').toLowerCase().startsWith('sq') ? 'sq' : 'en');

  const t = (k) => {
    let s = (window.SITE_LANGS[lang] || {})[k];
    if (s === undefined) s = (window.SITE_LANGS.en || {})[k];
    return s === undefined ? k : s;
  };

  const msgs = {};
  const paint = (id) => {
    $(id).textContent = msgs[id] ? t(msgs[id]) : '';
  };
  const say = (id, key) => {
    msgs[id] = key || null;
    paint(id);
  };

  // ---------- Siguria: lejohen vetëm adresat private ----------
  const PRIVATE_IP = /^(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})$/;

  function safeTarget(text) {
    let u;
    try {
      u = new URL(String(text).trim());
    } catch {
      return null;
    }
    if (u.protocol !== 'http:' || !PRIVATE_IP.test(u.hostname)) return null;
    const port = Number(u.port || 80);
    if (!(port >= 1024 && port <= 65535)) return null;
    const code = u.searchParams.get('code');
    if (code && !/^\d{6}$/.test(code)) return null;
    return 'http://' + u.hostname + ':' + port + '/' + (code ? '?code=' + code : '');
  }

  const go = (url) => {
    location.href = url;
  };

  // ---------- Mode PC / telefon ----------
  const detectedPhone =
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1); // iPadOS
  let mode = detectedPhone ? 'phone' : 'pc';
  let manual = false;

  function renderDetected() {
    $('detected').textContent = manual ? '' : t(detectedPhone ? 'detected.phone' : 'detected.pc');
  }

  function setMode(m, isManual) {
    mode = m;
    manual = !!isManual;
    $('view-pc').hidden = m !== 'pc';
    $('view-phone').hidden = m !== 'phone';
    $('modePc').classList.toggle('on', m === 'pc');
    $('modePhone').classList.toggle('on', m === 'phone');
    if (m !== 'phone') stopCam();
    if (m === 'phone') loadFound();
    renderDetected();
  }

  // ---------- Butonat e shkarkimit ----------
  function setLink(el, url, textKey, soonKey) {
    if (url) {
      el.href = url;
      el.classList.remove('disabled');
      el.removeAttribute('aria-disabled');
      el.textContent = t(textKey);
    } else {
      el.removeAttribute('href');
      el.classList.add('disabled');
      el.setAttribute('aria-disabled', 'true');
      el.textContent = t(soonKey);
    }
  }

  function renderLinks() {
    setLink($('dlBtn'), SITE.DOWNLOAD_URL, 'pc.download', 'pc.soon');
    setLink($('playBtn'), SITE.PLAY_STORE_URL, 'apps.android', 'apps.soon');
    setLink($('appBtn'), SITE.APP_STORE_URL, 'apps.ios', 'apps.iosSoon');
    $('openAgent').href = SITE.AGENT_LOCAL_URL || 'http://localhost:4455/';
  }

  // ---------- PC të zbuluara ----------
  let found = [];

  function renderFound() {
    const list = $('foundList');
    list.textContent = '';
    $('foundCard').hidden = !found.length;
    for (const p of found) {
      const row = document.createElement('div');
      row.className = 'pcrow';
      const name = document.createElement('span');
      name.textContent = '🖥 ' + p.name;
      const a = document.createElement('a');
      a.className = 'btn';
      a.href = p.url;
      a.textContent = t('ph.openPc');
      row.append(name, a);
      list.append(row);
    }
  }

  async function loadFound() {
    try {
      const r = await fetch('/api/discover', { cache: 'no-store' });
      const j = await r.json();
      found = (j.pcs || [])
        .map((p) => ({ name: String(p.name || 'PC').slice(0, 60), url: safeTarget(p.url) }))
        .filter((p) => p.url);
    } catch {
      found = [];
    }
    renderFound();
  }

  // ---------- Tab-et e telefonit ----------
  function setPTab(name) {
    $('pane-scan').hidden = name !== 'scan';
    $('pane-code').hidden = name !== 'code';
    $('tabScan').classList.toggle('on', name === 'scan');
    $('tabCode').classList.toggle('on', name === 'code');
    if (name !== 'scan') stopCam();
    if (name === 'code') $('codeIn').focus();
  }

  // ---------- Kamera ----------
  let camOn = false;

  function renderCamBtn() {
    $('camBtn').textContent = t(camOn ? 'ph.stopCam' : 'ph.startCam');
  }

  function stopCam() {
    window.DCScan.stop();
    camOn = false;
    $('scanbox').classList.remove('live');
    renderCamBtn();
  }

  function onScan(text) {
    const target = safeTarget(text);
    if (!target) {
      say('scanMsg', 'ph.badQr');
      return false;
    }
    window.DCScan.stop();
    say('scanMsg', 'ph.opening');
    go(target);
    return true;
  }

  async function toggleCam() {
    if (camOn) {
      stopCam();
      return;
    }
    say('scanMsg', null);
    try {
      await window.DCScan.start($('cam'), onScan);
      camOn = true;
      $('scanbox').classList.add('live');
      renderCamBtn();
      say('scanMsg', 'ph.camHint');
    } catch (e) {
      stopCam();
      say('scanMsg', e && e.message === 'noqr' ? 'ph.noQr' : 'ph.camErr');
    }
  }

  // ---------- Kodi manual ----------
  async function connectCode() {
    const code = $('codeIn').value.replace(/\D/g, '');
    if (code.length !== 6) {
      say('codeMsg', 'ph.needCode');
      return;
    }
    say('codeMsg', 'ph.looking');
    $('codeBtn').disabled = true;
    try {
      const r = await fetch('/api/lookup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      if (r.status === 404) {
        say('codeMsg', 'ph.notFound');
        return;
      }
      const j = await r.json();
      const target = r.ok && j.ok ? safeTarget(j.url) : null;
      if (!target) throw new Error('bad');
      say('codeMsg', 'ph.opening');
      go(target);
    } catch {
      say('codeMsg', 'ph.error');
    } finally {
      $('codeBtn').disabled = false;
    }
  }

  // ---------- Gjuha: aplikimi ----------
  function applyLang() {
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });
    document.querySelectorAll('[data-i18n-ph]').forEach((el) => {
      el.placeholder = t(el.dataset.i18nPh);
    });
    document.querySelectorAll('[data-lang]').forEach((b) => {
      b.classList.toggle('on', b.dataset.lang === lang);
    });
    ['scanMsg', 'codeMsg'].forEach(paint);
    renderDetected();
    renderLinks();
    renderCamBtn();
    renderFound();
  }

  // ---------- Nisja ----------
  document.querySelectorAll('[data-lang]').forEach((b) => {
    b.onclick = () => {
      lang = b.dataset.lang;
      localStorage.setItem('dc_site_lang', lang);
      applyLang();
    };
  });

  $('modePc').onclick = () => setMode('pc', true);
  $('modePhone').onclick = () => setMode('phone', true);
  $('tabScan').onclick = () => setPTab('scan');
  $('tabCode').onclick = () => setPTab('code');
  $('camBtn').onclick = toggleCam;
  $('codeBtn').onclick = connectCode;
  $('codeIn').addEventListener('input', () => {
    $('codeIn').value = $('codeIn').value.replace(/\D/g, '').slice(0, 6);
  });
  $('codeIn').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') connectCode();
  });
  window.addEventListener('pagehide', stopCam);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopCam();
  });

  applyLang();
  setMode(mode, false);
  setPTab('scan');
})();