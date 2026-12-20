(() => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  let listening = false;
  let msgTimer = null;
  let shotTimer = null;
  let lastShot = null;

  function say(key, vars) {
    $('qkMsg').textContent = key ? t(key, vars) : '';
    clearTimeout(msgTimer);
    if (key) msgTimer = setTimeout(() => ($('qkMsg').textContent = ''), 4500);
  }

  function recLang() {
    const l = DC.settings.get('lang');
    if (l === 'sq') return 'sq-AL';
    if (l === 'en') return 'en-US';
    return navigator.language || 'en-US';
  }

  function renderMic() {
    const b = $('qkMic');
    b.textContent = t(listening ? 'quick.micOn' : 'quick.micOff');
    b.style.display = SR ? '' : 'none';
  }

  function stopMic() {
    if (rec) {
      rec.onend = null;
      try {
        rec.stop();
      } catch {}
    }
    rec = null;
    listening = false;
    renderMic();
  }

  function startMic() {
    if (!SR) {
      say('quick.micNone');
      return;
    }
    const r = new SR();
    r.lang = recLang();
    r.continuous = true;
    r.interimResults = true;
    const box = $('qkText');
    const base = box.value ? box.value.replace(/\s+$/, '') + ' ' : '';
    let finalTxt = '';
    r.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const tr = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalTxt += tr;
        else interim += tr;
      }
      box.value = base + finalTxt + interim;
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') say('quick.micDenied');
      else if (e.error !== 'no-speech' && e.error !== 'aborted') say('quick.micError', { e: e.error });
    };
    r.onend = () => {
      listening = false;
      rec = null;
      renderMic();
    };
    try {
      r.start();
      rec = r;
      listening = true;
    } catch {
      say('quick.micError', { e: 'start' });
    }
    renderMic();
  }

  function normalizeLink(v) {
    v = v.trim();
    if (!v) return '';
    if (!/^https?:\/\//i.test(v)) {
      if (/^[^\s/]+\.[^\s/]+/.test(v)) v = 'https://' + v;
      else return '';
    }
    try {
      return new URL(v).href;
    } catch {
      return '';
    }
  }

  function onMessage(m) {
    if (m.type === 'quick_ok') {
      if (m.what === 'text') {
        $('qkText').value = '';
        say('quick.typed');
      } else if (m.what === 'link') {
        $('qkLink').value = '';
        say('quick.linkOpened');
      }
    } else if (m.type === 'quick_fail') {
      if (m.what === 'shot') {
        clearTimeout(shotTimer);
        $('qkShot').disabled = false;
        say('quick.failShot');
      } else {
        say(m.what === 'link' ? 'quick.failLink' : 'quick.failText');
      }
    } else if (m.type === 'quick_shot') {
      clearTimeout(shotTimer);
      $('qkShot').disabled = false;
      lastShot = { src: 'data:' + m.mime + ';base64,' + m.data, name: m.name };
      $('qkImg').src = lastShot.src;
      $('qkShotBox').style.display = 'block';
    }
  }

  function init() {
    renderMic();

    $('qkMic').onclick = () => (listening ? stopMic() : startMic());
    $('qkClear').onclick = () => {
      $('qkText').value = '';
    };

    $('qkType').onclick = () => {
      stopMic();
      const text = $('qkText').value.trim();
      if (!text) return say('quick.empty');
      send({ type: 'quick_text', text, enter: $('qkEnter').checked });
    };

    $('qkOpen').onclick = () => {
      const url = normalizeLink($('qkLink').value);
      if (!url) return say('quick.badLink');
      send({ type: 'quick_link', url });
    };

    $('qkShot').onclick = () => {
      $('qkShot').disabled = true;
      say('quick.taking');
      send({ type: 'quick_shot' });
      clearTimeout(shotTimer);
      shotTimer = setTimeout(() => {
        $('qkShot').disabled = false;
        say('quick.failShot');
      }, 15000);
    };

    $('qkSave').onclick = () => {
      if (!lastShot) return;
      const a = document.createElement('a');
      a.href = lastShot.src;
      a.download = lastShot.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
    };

    DC.langListeners.push(renderMic);
  }

  DC.register({
    name: 'quick',
    label: 'Quick',
    init,
    onMessage,
    onHide: stopMic,
    onDisconnected: stopMic,
  });
})();