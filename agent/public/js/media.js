(() => {
  function init() {
    document.querySelectorAll('#tab-media [data-m]').forEach((b) => {
      b.onclick = () => {
        const msg = { type: b.dataset.m };
        if (b.dataset.dir) msg.dir = b.dataset.dir;
        if (b.dataset.secs) msg.secs = Number(b.dataset.secs);
        if (b.dataset.mode) msg.mode = b.dataset.mode;
        if (msg.type === 'media_vol_up' || msg.type === 'media_vol_down') msg.count = 2;
        send(msg);
      };
    });
  }

  DC.register({ name: 'media', label: 'Media', init });
})();