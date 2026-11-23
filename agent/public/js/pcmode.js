(() => {
  // ?phone=1 → mos e shfaq faqen e PC-së, përdore si telefon
  if (new URLSearchParams(location.search).has('phone')) return;

  Object.assign(DC.langs.sq, {
    'pc.title': 'Lidhe telefonin',
    'pc.sub': 'Skano QR code-in me kamerën e telefonit.',
    'pc.code': 'Kodi',
    'pc.or': 'Ose hap këtë adresë në telefon dhe fut kodin:',
    'pc.wifi': 'Telefoni dhe PC-ja duhet të jenë në të njëjtin Wi-Fi.',
    'pc.connected': '✅ Një telefon u lidh!',
    'pc.offline': 'Agent-i nuk përgjigjet',
    'pc.cloudOn': 'Çiftimi online: aktiv',
    'pc.cloudOff': 'Çiftimi online: joaktiv (QR dhe adresa lokale funksionojnë)',
    'pc.cloudPending': 'Çiftimi online: po lidhet...',
    'pc.cloudErr': 'Çiftimi online: gabim (kontrollo cloudUrl)',
    'pc.usePhone': 'Përdore këtë faqe si telefon',
  });

  Object.assign(DC.langs.en, {
    'pc.title': 'Connect your phone',
    'pc.sub': 'Scan the QR code with your phone camera.',
    'pc.code': 'Code',
    'pc.or': 'Or open this address on the phone and enter the code:',
    'pc.wifi': 'The phone and the PC must be on the same Wi-Fi.',
    'pc.connected': '✅ A phone just connected!',
    'pc.offline': 'The Agent is not responding',
    'pc.cloudOn': 'Online pairing: on',
    'pc.cloudOff': 'Online pairing: off (QR and the local address still work)',
    'pc.cloudPending': 'Online pairing: connecting...',
    'pc.cloudErr': 'Online pairing: error (check cloudUrl)',
    'pc.usePhone': 'Use this page as a phone',
  });

  const cloudKey = {
    on: 'pc.cloudOn',
    off: 'pc.cloudOff',
    pending: 'pc.cloudPending',
    error: 'pc.cloudErr',
  };

  let root = null;
  let data = null;
  let offline = false;
  let lastCode = null;
  let okUntil = 0;
  let stop = false;

  function build() {
    root = document.createElement('div');
    root.id = 'pcmode';
    root.innerHTML =
      '<div class="pcm-card">' +
      '<div class="logo"><svg class="ic"><use href="#i-monitor"/></svg></div>' +
      '<h2 data-i18n="pc.title"></h2>' +
      '<p class="meta" data-i18n="pc.sub"></p>' +
      '<img id="pcmQr" alt="QR">' +
      '<div class="pcm-codelabel" data-i18n="pc.code"></div>' +
      '<div id="pcmCode" class="pcm-code">--- ---</div>' +
      '<p class="meta"><span data-i18n="pc.or"></span><br><b id="pcmUrl"></b></p>' +
      '<p class="meta" data-i18n="pc.wifi"></p>' +
      '<div id="pcmOk" class="pcm-ok"></div>' +
      '<p class="meta" id="pcmCloud"></p>' +
      '<a class="pcm-link" href="?phone=1" data-i18n="pc.usePhone"></a>' +
      '</div>';
    document.body.appendChild(root);
    applyI18n(root);
  }

  function render() {
    if (!root || !data) return;
    $('pcmQr').src = data.qr;
    $('pcmCode').textContent = data.code.slice(0, 3) + ' ' + data.code.slice(3);
    $('pcmUrl').textContent = data.base;
    $('pcmCloud').textContent = t(cloudKey[data.cloud] || 'pc.cloudOff');
    $('pcmOk').textContent = offline ? t('pc.offline') : Date.now() < okUntil ? t('pc.connected') : '';
    root.classList.toggle('stale', offline);
  }

  async function poll() {
    let d = null;
    try {
      const r = await fetch('/api/pairing-info', { cache: 'no-store' });
      if (r.status === 403 && !root) {
        stop = true; // nuk jemi në PC-në e Agent-it (p.sh. telefon)
        return;
      }
      if (r.ok) d = await r.json();
    } catch {}

    if (!d) {
      if (root) {
        offline = true;
        render();
      }
      return;
    }

    offline = false;
    if (!root) build();
    if (lastCode && d.code !== lastCode) okUntil = Date.now() + 8000; // kodi ndryshon pasi çiftohet një telefon
    lastCode = d.code;
    data = d;
    render();
  }

  async function loop() {
    await poll();
    if (!stop) setTimeout(loop, 3000);
  }

  DC.langListeners.push(render);
  loop();
})();