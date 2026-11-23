(() => {
  const S = DC.settings;
  const GROUP_TABS = ['control', 'media'];
  const TAB_TITLE_KEYS = { control: 'set.tabControl', media: 'set.tabMedia' };
  const defaults = {}; // { control: [{id, titleKey}], ... } sipas radhës fillestare në HTML
  const HOST_OK = /^[\w.\-:\[\]]+$/;
  let lastDevices = null; // { list, current }

  // ---------- Toggles / gjuha / tema / ndjeshmëria ----------
  function applyToggles() {
    document.querySelectorAll('#tab-settings .tgl').forEach((b) => {
      const on = !!S.get(b.dataset.setting);
      b.classList.toggle('on', on);
      b.textContent = t(on ? 'tgl.on' : 'tgl.off');
    });
  }

  function renderThemeButtons() {
    document.querySelectorAll('#tab-settings .themeBtn').forEach((b) => {
      b.classList.toggle('on', b.dataset.theme === S.get('theme'));
    });
  }

  function renderLangButtons() {
    document.querySelectorAll('#tab-settings .langBtn').forEach((b) => {
      b.classList.toggle('on', b.dataset.lang === S.get('lang'));
    });
  }

  function renderSens() {
    const v = clampN(Number(S.get('sens')) || 1.6, 0.5, 4);
    $('sens').value = v;
    $('sensVal').textContent = v.toFixed(1);
  }

  // ---------- Layout ----------
  function collectDefaults() {
    for (const tb of GROUP_TABS) {
      const panel = $('tab-' + tb);
      if (!panel) continue;
      defaults[tb] = Array.from(panel.querySelectorAll(':scope > [data-group]')).map((el) => ({
        id: el.dataset.group,
        titleKey: el.dataset.titleKey || '',
      }));
    }
  }

  // kombinon radhën e ruajtur me grupet ekzistuese (grupet e reja shtohen në fund)
  function currentLayout(tb) {
    const saved = (S.get('layout') || {})[tb] || [];
    const ids = (defaults[tb] || []).map((g) => g.id);
    const out = [];
    for (const s of saved) {
      if (ids.includes(s.id) && !out.some((o) => o.id === s.id)) {
        out.push({ id: s.id, visible: s.visible !== false });
      }
    }
    for (const id of ids) {
      if (!out.some((o) => o.id === id)) out.push({ id, visible: true });
    }
    return out;
  }

  function applyLayout() {
    for (const tb of GROUP_TABS) {
      const panel = $('tab-' + tb);
      if (!panel) continue;
      for (const g of currentLayout(tb)) {
        const el = panel.querySelector(':scope > [data-group="' + g.id + '"]');
        if (!el) continue;
        panel.appendChild(el);
        el.style.display = g.visible ? '' : 'none';
      }
    }
  }

  function saveLayout(tb, list) {
    const l = { ...(S.get('layout') || {}) };
    l[tb] = list;
    S.set('layout', l);
    applyLayout();
    renderLayout();
  }

  function renderLayout() {
    const box = $('layoutBox');
    box.textContent = '';
    for (const tb of GROUP_TABS) {
      if (!defaults[tb]) continue;
      const h = document.createElement('div');
      h.className = 'label';
      h.textContent = t(TAB_TITLE_KEYS[tb]);
      box.appendChild(h);

      const list = currentLayout(tb);
      list.forEach((g, i) => {
        const def = defaults[tb].find((x) => x.id === g.id) || {};
        const row = document.createElement('div');
        row.className = 'item layrow';

        const name = document.createElement('span');
        name.textContent = def.titleKey ? t(def.titleKey) : g.id;
        name.style.opacity = g.visible ? '1' : '0.4';
        row.appendChild(name);

        row.appendChild(
          mkBtn('↑', () => {
            if (i === 0) return;
            [list[i - 1], list[i]] = [list[i], list[i - 1]];
            saveLayout(tb, list);
          })
        );
        row.appendChild(
          mkBtn('↓', () => {
            if (i === list.length - 1) return;
            [list[i + 1], list[i]] = [list[i], list[i + 1]];
            saveLayout(tb, list);
          })
        );
        row.appendChild(
          mkBtn(g.visible ? '👁' : '🚫', () => {
            list[i].visible = !list[i].visible;
            saveLayout(tb, list);
          })
        );
        box.appendChild(row);
      });
    }
  }

  // ---------- Lidhja ----------
  function renderConn() {
    if (!$('cnStatus')) return;
    const c = DC.conn;
    const names = {
      connected: 'set.cnConnected',
      connecting: 'set.cnConnecting',
      reconnecting: 'set.cnReconnecting',
      disconnected: 'set.cnDisconnected',
    };
    $('cnStatus').textContent = t(names[c.status] || 'set.cnDisconnected');
    $('cnPc').textContent = c.pcName || '-';
    $('cnHost').textContent = location.host;
    $('cnPing').textContent = c.rtt != null && c.status === 'connected' ? c.rtt + ' ms' : '-';
  }

  function renderPcs() {
    const box = $('pcList');
    box.textContent = '';
    const list = DC.pcs.list();
    if (!list.length) {
      box.textContent = t('set.noPcs');
      return;
    }
    for (const p of list) {
      const d = document.createElement('div');
      d.className = 'item';

      const name = document.createElement('div');
      name.className = 'txt';
      name.textContent = p.name + (p.host === location.host ? t('set.here') : '');

      const meta = document.createElement('div');
      meta.className = 'meta';
      meta.textContent = p.host + ' • ' + fmtDate(p.lastConnected);

      d.appendChild(name);
      d.appendChild(meta);

      const row = document.createElement('div');
      row.className = 'row';
      if (p.host !== location.host && HOST_OK.test(p.host)) {
        row.appendChild(
          mkBtn(t('set.open'), () => {
            location.href = 'http://' + p.host + '/';
          })
        );
      }
      row.appendChild(
        mkBtn(t('set.forget'), () => {
          DC.pcs.remove(p.host);
          renderPcs();
        })
      );
      d.appendChild(row);
      box.appendChild(d);
    }
  }

  function renderDevices() {
    const box = $('devList');
    box.textContent = '';
    if (!lastDevices) return;
    const { list, current } = lastDevices;
    if (!list.length) {
      box.textContent = t('set.noPhones');
      return;
    }
    for (const dv of list) {
      const d = document.createElement('div');
      d.className = 'item';

      const name = document.createElement('div');
      name.className = 'txt';
      name.textContent = (dv.online ? '🟢 ' : '⚪ ') + dv.name + (dv.id === current ? t('set.thisPhone') : '');

      const meta = document.createElement('div');
      meta.className = 'meta';
      meta.textContent = t('set.paired', { date: fmtDateTime(dv.pairedAt) });

      d.appendChild(name);
      d.appendChild(meta);
      d.appendChild(
        mkBtn(t('set.remove'), () => {
          if (dv.id === current) {
            if (confirm(t('set.confirmRemoveSelf'))) DC.forget();
          } else if (confirm(t('set.confirmRemoveOther', { name: dv.name }))) {
            send({ type: 'device_remove', id: dv.id });
          }
        })
      );
      box.appendChild(d);
    }
  }

  function refreshAll() {
    applyToggles();
    renderThemeButtons();
    renderLangButtons();
    renderSens();
    renderLayout();
    renderConn();
    renderPcs();
    renderDevices();
  }

  function init() {
    collectDefaults();
    applyLayout();

    document.querySelectorAll('#tab-settings .tgl').forEach((b) => {
      b.onclick = () => {
        S.set(b.dataset.setting, !S.get(b.dataset.setting));
        applyToggles();
      };
    });

    document.querySelectorAll('#tab-settings .themeBtn').forEach((b) => {
      b.onclick = () => {
        S.set('theme', b.dataset.theme);
        DC.applyTheme();
        renderThemeButtons();
      };
    });

    document.querySelectorAll('#tab-settings .langBtn').forEach((b) => {
      b.onclick = () => DC.setLang(b.dataset.lang); // thërret onLang → refreshAll
    });

    $('sens').oninput = () => {
      S.set('sens', Number($('sens').value));
      $('sensVal').textContent = Number($('sens').value).toFixed(1);
    };

    $('cnDisc').onclick = () => DC.disconnect();
    $('cnForget').onclick = () => {
      if (confirm(t('set.confirmForget'))) DC.forget();
    };
    $('devRefresh').onclick = () => send({ type: 'devices_list' });

    $('layReset').onclick = () => {
      S.set('layout', {});
      applyLayout();
      renderLayout();
    };

    $('stReset').onclick = () => {
      if (!confirm(t('set.confirmResetAll'))) return;
      S.reset();
      DC.applyTheme();
      applyLayout();
      DC.applyLang(); // thërret onLang → refreshAll
    };

    DC.statusListeners.push(renderConn);
    refreshAll();
  }

  DC.register({
    name: 'settings',
    init,
    onLang: refreshAll,
    onShow: () => {
      refreshAll();
      send({ type: 'devices_list' });
    },
    onMessage: (m) => {
      if (m.type === 'devices') {
        lastDevices = { list: m.devices, current: m.current };
        renderDevices();
      }
    },
  });
})();