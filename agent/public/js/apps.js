(() => {
  const ICON = { app: '🖥️', folder: '📁', file: '📄', url: '🌐', uri: '⚙️' };
  let items = [];
  let msgTimer = null;

  function say(key, vars) {
    $('apMsg').textContent = key ? t(key, vars) : '';
    clearTimeout(msgTimer);
    if (key) msgTimer = setTimeout(() => ($('apMsg').textContent = ''), 3500);
  }

  function render() {
    const q = $('apSearch').value.trim().toLowerCase();
    const box = $('apList');
    box.innerHTML = '';
    const list = items.filter((i) => i.name.toLowerCase().includes(q));
    if (!list.length) {
      box.textContent = t('apps.empty');
      return;
    }
    list.forEach((i) => {
      const b = document.createElement('button');
      b.className = 'ap-btn';
      const ic = document.createElement('span');
      ic.textContent = ICON[i.kind] || '▣';
      const n = document.createElement('span');
      n.textContent = i.name;
      b.append(ic, n);
      b.onclick = () => {
        send({ type: 'apps_open', id: i.id });
        say('apps.opening', { name: i.name });
      };
      box.appendChild(b);
    });
  }

  const refresh = () => send({ type: 'apps_list' });

  function onMessage(m) {
    if (m.type === 'apps_list') {
      items = Array.isArray(m.items) ? m.items : [];
      render();
    } else if (m.type === 'apps_ok') {
      say('apps.opened', { name: m.name });
    } else if (m.type === 'apps_fail') {
      say('apps.failed', { name: m.name });
    }
  }

  function init() {
    $('apSearch').oninput = render;
    $('apRefresh').onclick = refresh;
    $('apEdit').onclick = () => {
      send({ type: 'apps_edit' });
      say('apps.editing');
    };
    DC.langListeners.push(render);
    render();
  }

  DC.register({ name: 'apps', label: 'Apps', init, onShow: refresh, onConnected: refresh, onMessage });
})();