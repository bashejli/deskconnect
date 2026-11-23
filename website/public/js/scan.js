(() => {
  let stream = null;
  let timer = null;
  let running = false;
  let detector = null;
  let canvas = null;
  let ctx = null;

  function loadJsQR() {
    if (window.jsQR) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = '/js/vendor/jsQR.js';
      s.onload = () => (window.jsQR ? resolve() : reject(new Error('noqr')));
      s.onerror = () => reject(new Error('noqr'));
      document.head.appendChild(s);
    });
  }

  async function start(video, onText) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('nocam');

    detector = null;
    if ('BarcodeDetector' in window) {
      try {
        detector = new BarcodeDetector({ formats: ['qr_code'] });
      } catch {
        detector = null;
      }
    }
    if (!detector) await loadJsQR();

    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false,
    });
    video.srcObject = stream;
    await video.play();

    running = true;
    canvas = document.createElement('canvas');
    ctx = canvas.getContext('2d', { willReadFrequently: true });

    const tick = async () => {
      if (!running) return;
      try {
        if (video.readyState >= 2 && video.videoWidth) {
          let text = null;
          if (detector) {
            const codes = await detector.detect(video);
            if (codes.length) text = codes[0].rawValue;
          } else {
            const w = Math.min(video.videoWidth, 640);
            const h = Math.round((w * video.videoHeight) / video.videoWidth);
            canvas.width = w;
            canvas.height = h;
            ctx.drawImage(video, 0, 0, w, h);
            const img = ctx.getImageData(0, 0, w, h);
            const r = window.jsQR(img.data, w, h, { inversionAttempts: 'dontInvert' });
            if (r) text = r.data;
          }
          if (text && onText(text) === true) return; // true = ndalo skanimin
        }
      } catch {}
      if (running) timer = setTimeout(tick, 150);
    };
    tick();
  }

  function stop() {
    running = false;
    clearTimeout(timer);
    if (stream) stream.getTracks().forEach((tr) => tr.stop());
    stream = null;
  }

  window.DCScan = { start, stop };
})();