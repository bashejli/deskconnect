(() => {
  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem(k);
        return v === null ? d : JSON.parse(v);
      } catch {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch {}
    },
  };

  let cd = null;

  function setPowerUi() {
    const on = !!store.get('dc_tools_power', false);
    $('tlPowerOn').checked = on;
    $('tlPowerBtns').querySelectorAll('button').forEach((b) => (b.disabled = !on));
  }

  function stopCountdown() {
    clearInterval(cd);
    cd = null;
    $('tlCd').style.display = 'none';
  }

  function startCountdown(action) {
    stopCountdown();
    let n = 15;
    const label = t('tools.' + action);
    const render = () => ($('tlCdTxt').textContent = t('tools.cd', { a: label, n }));
    render();
    $('tlCd').style.display = 'flex';
    cd = setInterval(() => {
      n--;
      if (n <= 0) stopCountdown();
      else render();
    }, 1000);
  }

  function doPower(action) {
    if (!store.get('dc_tools_power', false)) return;
    if (action === 'lock') {
      send({ type: 'tools_power', action });
      return;
    }
    if (!confirm(t('tools.confirm.' + action))) return;
    if (action === 'restart' || action === 'shutdown') {
      if (!confirm(t('tools.confirm2'))) return;
    }
    send({ type: 'tools_power', action, confirm: true });
    if (action === 'restart' || action === 'shutdown') startCountdown(action);
  }

  function init() {
    $('tlPowerOn').onchange = (e) => {
      store.set('dc_tools_power', e.target.checked);
      setPowerUi();
    };
    $('tlPowerBtns').querySelectorAll('[data-p]').forEach((b) => {
      b.onclick = () => doPower(b.dataset.p);
    });
    $('tlCdCancel').onclick = () => {
      send({ type: 'tools_power_cancel' });
      stopCountdown();
    };
    setPowerUi();
  }

  DC.register({ name: 'tools', label: 'Power', init });
})();