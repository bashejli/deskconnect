(() => {
  const gb = (b) => (b / 1024 ** 3).toFixed(1) + ' GB';
  const levelColor = (p) => (p >= 90 ? 'var(--danger)' : p >= 75 ? 'var(--warn)' : 'var(--accent)');
  let last = null;

  function ring(id, pct, color) {
    const el = $(id);
    el.style.setProperty('--p', clampN(Number(pct) || 0, 0, 100));
    el.style.setProperty('--c', color);
  }

  function renderInfo(d) {
    last = d;

    $('cpuT').textContent = d.cpu + '%';
    ring('cpuR', d.cpu, levelColor(d.cpu));

    $('ramT').textContent = d.ram.percent + '%';
    $('ramD').textContent = gb(d.ram.used) + ' / ' + gb(d.ram.total);
    ring('ramR', d.ram.percent, levelColor(d.ram.percent));

    if (d.battery) {
      $('batT').textContent = d.battery.percent + '%';
      $('batD').textContent = d.battery.charging ? t('info.charging') : '';
      ring('batR', d.battery.percent, d.battery.percent <= 20 && !d.battery.charging ? 'var(--danger)' : 'var(--ok)');
    } else {
      $('batT').textContent = '—';
      $('batD').textContent = t('info.noBattery');
      ring('batR', 0, 'var(--ok)');
    }

    $('wifiT').textContent = d.wifi
      ? t('info.wifiConn', { ssid: d.wifi.ssid, n: d.wifi.signal })
      : t('info.noWifi');
  }

  DC.register({
    name: 'info',
    onShow: () => send({ type: 'info_start' }),
    onHide: () => send({ type: 'info_stop' }),
    onLang: () => {
      if (last) renderInfo(last);
    },
    onMessage: (m) => {
      if (m.type === 'info') renderInfo(m.data);
    },
  });
})();