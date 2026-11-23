(() => {
  let dragging = false;
  const sens = () => clampN(Number(DC.settings.get('sens')) || 1.6, 0.3, 5);

  function setDrag(on) {
    dragging = on;
    $('drag').textContent = t(on ? 'control.dragOn' : 'control.dragOff');
    $('drag').classList.toggle('on', on);
  }

  function init() {
    const pad = $('pad');
    let last = null, dist = 0, fingers = 0, startT = 0;

    const pt = (e) => {
      let x = 0, y = 0;
      for (const tc of e.touches) {
        x += tc.clientX;
        y += tc.clientY;
      }
      return { x: x / e.touches.length, y: y / e.touches.length };
    };

    pad.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (e.touches.length === 1) {
        dist = 0;
        fingers = 1;
        startT = Date.now();
      }
      fingers = Math.max(fingers, e.touches.length);
      last = pt(e);
    }, { passive: false });

    pad.addEventListener('touchmove', (e) => {
      e.preventDefault();
      const p = pt(e);
      const dx = p.x - last.x, dy = p.y - last.y;
      last = p;
      dist += Math.abs(dx) + Math.abs(dy);
      if (e.touches.length >= 2) send({ type: 'scroll', dy: -dy * 2 });
      else send({ type: 'mouse_move', dx: dx * sens(), dy: dy * sens() });
    }, { passive: false });

    pad.addEventListener('touchend', (e) => {
      e.preventDefault();
      if (e.touches.length === 0) {
        if (dist < 8 && Date.now() - startT < 300) {
          send({ type: 'mouse_click', button: fingers >= 2 ? 'right' : 'left' });
          feedback();
        }
        fingers = 0;
      }
    }, { passive: false });

    $('bl').onclick = () => send({ type: 'mouse_click', button: 'left' });
    $('br').onclick = () => send({ type: 'mouse_click', button: 'right' });
    $('bd').onclick = () => send({ type: 'mouse_double' });
    $('zi').onclick = () => send({ type: 'zoom', dir: 'in', amount: 1 });
    $('zo').onclick = () => send({ type: 'zoom', dir: 'out', amount: 1 });

    $('drag').onclick = () => {
      setDrag(!dragging);
      send({ type: dragging ? 'mouse_down' : 'mouse_up', button: 'left' });
    };

    $('snd').onclick = () => {
      if ($('txt').value) send({ type: 'key_type', text: $('txt').value });
      $('txt').value = '';
    };
    $('kbs').onclick = () => send({ type: 'key_press', key: 'backspace' });
    $('ken').onclick = () => send({ type: 'key_press', key: 'enter' });

    setDrag(false);
  }

  DC.register({
    name: 'control',
    init,
    onLang: () => setDrag(dragging),
    // Agent-i e lëshon butonin e mbajtur kur humbet lidhja
    onDisconnected: () => {
      if (dragging) setDrag(false);
    },
  });
})();