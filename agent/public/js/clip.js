(() => {
  let items = [];

  function renderHistory() {
    const box = $('clipList');
    box.textContent = '';
    if (!items.length) {
      box.textContent = t('empty');
      return;
    }
    for (const it of items) {
      const d = document.createElement('div');
      d.className = 'item';

      const meta = document.createElement('div');
      meta.className = 'meta';
      meta.textContent = t(it.source === 'pc' ? 'clip.srcPc' : 'clip.srcPhone') + ' • ' + fmtTime(it.time);

      const txt = document.createElement('div');
      txt.className = 'txt';
      txt.textContent = it.text.length > 200 ? it.text.slice(0, 200) + '…' : it.text;

      const row = document.createElement('div');
      row.className = 'row';
      row.appendChild(
        mkBtn(t('clip.copy'), async () => {
          $('clipMsg').textContent = (await copyToPhone(it.text)) ? t('clip.copied') : t('clip.copyFail');
        })
      );
      row.appendChild(mkBtn(t('clip.sendPc'), () => send({ type: 'clip_set', text: it.text })));
      if (/^https?:\/\/\S+$/i.test(it.text.trim())) {
        row.appendChild(mkBtn(t('clip.open'), () => window.open(it.text.trim(), '_blank', 'noopener')));
      }

      d.appendChild(meta);
      d.appendChild(txt);
      d.appendChild(row);
      box.appendChild(d);
    }
  }

  function init() {
    $('clipSend').onclick = () => {
      if ($('clipIn').value) send({ type: 'clip_set', text: $('clipIn').value });
    };
    $('clipPaste').onclick = () => {
      if ($('clipIn').value) send({ type: 'clip_set', text: $('clipIn').value, paste: true });
    };
    $('clipGet').onclick = () => send({ type: 'clip_get' });
    $('clipCopyOut').onclick = async () => {
      if (!$('clipOut').value) return;
      $('clipMsg').textContent = (await copyToPhone($('clipOut').value)) ? t('clip.copied') : t('clip.copyFail');
    };
    $('clipClear').onclick = () => send({ type: 'clip_clear' });
    renderHistory();
  }

  function onMessage(m) {
    if (m.type === 'clip_state') {
      items = m.history;
      renderHistory();
    } else if (m.type === 'clip_new') {
      items.unshift(m.item);
      if (items.length > 50) items.pop();
      renderHistory();
    } else if (m.type === 'clip_current') {
      $('clipOut').value = m.text;
    } else if (m.type === 'clip_ok') {
      $('clipMsg').textContent = t(m.paste ? 'clip.sentPaste' : 'clip.sent');
    }
  }

  DC.register({
    name: 'clip',
    init,
    onMessage,
    onLang: () => {
      renderHistory();
      $('clipMsg').textContent = '';
    },
    onConnected: () => send({ type: 'clip_start' }),
  });
})();