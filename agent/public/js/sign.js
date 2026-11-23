(() => {
  // ---------- Mesazhet (ruhen si çelës, që të ndërrojnë gjuhë) ----------
  const msgs = {};
  function paintMsg(id) {
    const m = msgs[id];
    $(id).textContent = m ? t(m[0], m[1]) : '';
  }
  function say(id, key, vars) {
    msgs[id] = key ? [key, vars] : null;
    paintMsg(id);
  }

  // ---------- Signature pad ----------
  let cv, cx;
  let strokes = [], redoStack = [], tool = 'pen', color = '#000000', cur = null, raf = 0, dpr = 1;

  function drawStroke(c, s) {
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.lineWidth = s.size;
    c.strokeStyle = s.color;
    c.globalCompositeOperation = s.tool === 'eraser' ? 'destination-out' : 'source-over';
    const p = s.points;
    c.beginPath();
    c.moveTo(p[0].x, p[0].y);
    if (p.length === 1) {
      c.lineTo(p[0].x + 0.01, p[0].y);
    } else {
      for (let i = 1; i < p.length - 1; i++) {
        const mx = (p[i].x + p[i + 1].x) / 2;
        const my = (p[i].y + p[i + 1].y) / 2;
        c.quadraticCurveTo(p[i].x, p[i].y, mx, my);
      }
      c.lineTo(p[p.length - 1].x, p[p.length - 1].y);
    }
    c.stroke();
    c.restore();
  }

  function redraw() {
    cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.clearRect(0, 0, cv.width, cv.height);
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const s of strokes) drawStroke(cx, s);
  }

  function schedule() {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      redraw();
    });
  }

  function resizeCanvas() {
    dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    if (!w) return;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    redraw();
  }

  const cvPos = (e) => {
    const r = cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  function setTool(tl) {
    tool = tl;
    $('sgPen').classList.toggle('on', tl === 'pen');
    $('sgEra').classList.toggle('on', tl === 'eraser');
  }

  function setColor(c) {
    color = c;
    $('sgBlack').classList.toggle('on', c === '#000000');
    $('sgBlue').classList.toggle('on', c !== '#000000');
    setTool('pen');
  }

  // PNG transparent, e prerë te skajet e firmës
  function exportPng() {
    return new Promise((resolve) => {
      const w = cv.width, h = cv.height;
      const data = cx.getImageData(0, 0, w, h).data;
      let minX = w, minY = h, maxX = -1, maxY = -1;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (data[(y * w + x) * 4 + 3] > 8) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX < 0) return resolve(null);
      const pad = Math.round(4 * dpr);
      minX = Math.max(0, minX - pad);
      minY = Math.max(0, minY - pad);
      maxX = Math.min(w - 1, maxX + pad);
      maxY = Math.min(h - 1, maxY + pad);
      const out = document.createElement('canvas');
      out.width = maxX - minX + 1;
      out.height = maxY - minY + 1;
      out.getContext('2d').drawImage(cv, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
      out.toBlob(resolve, 'image/png');
    });
  }

  // ---------- Firma në PDF ----------
  let pdfDir = 'received';
  let pdfSel = null;
  let pdfDoc = null;
  let pdfNum = 1;
  let pvZoom = 1;
  let pageAspect = 1.414; // lartësia / gjerësia e faqes
  let renderSeq = 0;
  let renderTask = null;
  let pvPos = { x: 0.55, y: 0.8 };
  let pvW = 0.25;
  let sigUrl = null;
  let pvWrap, pv, pvCv, pvSig;
  let pvDrag = null;
  let pdfjsPromise = null;

  let pdfList = null; // PDF-të e listuara
  let pdfListErr = false;
  let sigList = []; // emrat e firmave PNG
  let signedName = null; // PDF-ja e fundit e nënshkruar

  // pdf.js ngarkohet vetëm kur duhet
  function ensurePdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (!pdfjsPromise) {
      pdfjsPromise = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = '/pdfjs/pdf.min.js';
        s.onload = () => {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.js';
          resolve(window.pdfjsLib);
        };
        s.onerror = () => {
          pdfjsPromise = null;
          reject(new Error('nolib'));
        };
        document.head.appendChild(s);
      });
    }
    return pdfjsPromise;
  }

  function renderPdfList() {
    const box = $('pdfList');
    box.textContent = '';
    if (pdfListErr) {
      box.textContent = t('files.listErr');
      return;
    }
    if (!pdfList) return;
    if (!pdfList.length) {
      box.textContent = t('sign.noPdf');
      return;
    }
    for (const f of pdfList) {
      const d = document.createElement('div');
      d.className = 'item';
      const name = document.createElement('div');
      name.className = 'txt';
      name.textContent = f.name + (pdfSel && pdfSel.dir === pdfDir && pdfSel.name === f.name ? ' ✔' : '');
      d.appendChild(name);
      d.appendChild(mkBtn(t('sign.select'), () => selectPdf(pdfDir, f.name)));
      box.appendChild(d);
    }
  }

  async function loadPdfList() {
    try {
      const r = await api('/api/files?dir=' + pdfDir);
      if (!r.ok) throw new Error();
      pdfList = (await r.json()).filter((f) => /\.pdf$/i.test(f.name));
      pdfListErr = false;
    } catch {
      pdfListErr = true;
    }
    renderPdfList();
  }

  async function selectPdf(dir, name) {
    say('pdfMsg', 'sign.opening');
    try {
      const lib = await ensurePdfJs();
      const r = await api('/api/download?dir=' + dir + '&name=' + encodeURIComponent(name));
      if (!r.ok) throw new Error('http');
      const data = new Uint8Array(await r.arrayBuffer());
      const doc = await lib.getDocument({
        data,
        cMapUrl: '/pdfjs-cmaps/',
        cMapPacked: true,
        standardFontDataUrl: '/pdfjs-fonts/',
      }).promise;

      if (pdfDoc) pdfDoc.destroy().catch(() => {});
      pdfDoc = doc;
      pdfSel = { dir, name };
      pdfNum = 1;
      $('pgNum').max = doc.numPages;
      $('pgNum').value = 1;
      say('pdfMsg', 'sign.selected', { name, n: doc.numPages });
      pvWrap.style.display = 'block';
      await renderPage();
      renderPdfList();
    } catch (e) {
      pdfSel = null;
      pdfDoc = null;
      pvWrap.style.display = 'none';
      say('pdfMsg', e && e.message === 'nolib' ? 'sign.noLib' : 'sign.openFail');
    }
  }

  async function renderPage() {
    if (!pdfDoc) return;
    const seq = ++renderSeq;
    if (renderTask) {
      try {
        renderTask.cancel();
      } catch {}
      renderTask = null;
    }
    try {
      const page = await pdfDoc.getPage(pdfNum);
      if (seq !== renderSeq) return;

      const base = page.getViewport({ scale: 1 });
      pageAspect = base.height / base.width;

      const cssW = Math.max(200, Math.round(pvWrap.clientWidth * pvZoom));
      pv.style.width = cssW + 'px';

      let out = Math.min(window.devicePixelRatio || 1, 2);
      if (cssW * out > 3200) out = 3200 / cssW;
      const vp = page.getViewport({ scale: (cssW / base.width) * out });

      pvCv.width = Math.round(vp.width);
      pvCv.height = Math.round(vp.height);
      updatePreview();

      renderTask = page.render({ canvasContext: pvCv.getContext('2d'), viewport: vp });
      await renderTask.promise;
    } catch (e) {
      if (e && e.name === 'RenderingCancelledException') return;
      say('pdfMsg', 'sign.renderErr');
    }
  }

  function updatePreview() {
    if (!pdfDoc) return;
    const asp = pvSig.naturalWidth && pvSig.naturalHeight ? pvSig.naturalHeight / pvSig.naturalWidth : 0.4;
    const hF = (pvW * asp) / pageAspect;
    pvPos.x = clampN(pvPos.x, 0, Math.max(0, 1 - pvW));
    pvPos.y = clampN(pvPos.y, 0, Math.max(0, 1 - hF));
    pvSig.style.left = pvPos.x * 100 + '%';
    pvSig.style.top = pvPos.y * 100 + '%';
    pvSig.style.width = pvW * 100 + '%';
  }

  function renderSigSel(selectName) {
    const sel = $('sigSel');
    const prev = selectName || sel.value;
    sel.textContent = '';
    if (!sigList.length) {
      const o = document.createElement('option');
      o.value = '';
      o.textContent = t('sign.noSig');
      sel.appendChild(o);
      return;
    }
    for (const name of sigList) {
      const o = document.createElement('option');
      o.value = name;
      o.textContent = name;
      sel.appendChild(o);
    }
    if (prev && sigList.includes(prev)) sel.value = prev;
  }

  async function loadSigList(selectName) {
    try {
      const r = await api('/api/files?dir=signatures');
      if (!r.ok) throw new Error();
      sigList = (await r.json()).filter((f) => /\.png$/i.test(f.name)).map((f) => f.name);
      renderSigSel(selectName);
      loadSigImage();
    } catch {}
  }

  async function loadSigImage() {
    const name = $('sigSel').value;
    if (sigUrl) {
      URL.revokeObjectURL(sigUrl);
      sigUrl = null;
    }
    if (!name) {
      pvSig.removeAttribute('src');
      return;
    }
    try {
      const r = await api('/api/download?dir=signatures&name=' + encodeURIComponent(name));
      if (!r.ok) throw new Error();
      sigUrl = URL.createObjectURL(await r.blob());
      pvSig.src = sigUrl;
    } catch {}
  }

  function renderSignedBtn() {
    const box = $('signTransfers');
    box.textContent = '';
    if (signedName) {
      const name = signedName;
      box.appendChild(mkBtn(t('sign.dlSigned'), () => download('signed', name, 0, box)));
    }
  }

  function init() {
    // pad
    cv = $('sigCv');
    cx = cv.getContext('2d');

    cv.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      cv.setPointerCapture(e.pointerId);
      const size = Number($('sgSize').value);
      cur = {
        tool,
        color,
        size: tool === 'eraser' ? Math.max(14, size * 4) : size,
        points: [cvPos(e)],
      };
      strokes.push(cur);
      redoStack = [];
      schedule();
    });
    cv.addEventListener('pointermove', (e) => {
      if (!cur) return;
      cur.points.push(cvPos(e));
      schedule();
    });
    const endStroke = () => {
      cur = null;
    };
    cv.addEventListener('pointerup', endStroke);
    cv.addEventListener('pointercancel', endStroke);

    $('sgPen').onclick = () => setTool('pen');
    $('sgEra').onclick = () => setTool('eraser');
    $('sgBlack').onclick = () => setColor('#000000');
    $('sgBlue').onclick = () => setColor('#1a3fd6');
    $('sgUndo').onclick = () => {
      if (strokes.length) redoStack.push(strokes.pop());
      redraw();
    };
    $('sgRedo').onclick = () => {
      if (redoStack.length) strokes.push(redoStack.pop());
      redraw();
    };
    $('sgClear').onclick = () => {
      strokes = [];
      redoStack = [];
      redraw();
    };

    $('sgSave').onclick = async () => {
      const blob = await exportPng();
      if (!blob) {
        say('sgMsg', 'sign.drawFirst');
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'signature.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      say('sgMsg', 'sign.pngSaved');
    };

    $('sgSend').onclick = async () => {
      const blob = await exportPng();
      if (!blob) {
        say('sgMsg', 'sign.drawFirst');
        return;
      }
      try {
        const r = await api('/api/signature', {
          method: 'POST',
          headers: { 'content-type': 'image/png' },
          body: blob,
        });
        const j = await r.json();
        if (!r.ok || !j.ok) throw new Error();
        say('sgMsg', 'sign.sentOk', { name: j.name });
        loadSigList(j.name);
      } catch {
        say('sgMsg', 'sign.sentFail');
      }
    };

    // PDF
    pvWrap = $('pvWrap');
    pv = $('pv');
    pvCv = $('pvCv');
    pvSig = $('pvSig');

    pvSig.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      pvSig.setPointerCapture(e.pointerId);
      const r = pv.getBoundingClientRect();
      pvDrag = {
        ox: (e.clientX - r.left) / r.width - pvPos.x,
        oy: (e.clientY - r.top) / r.height - pvPos.y,
      };
    });
    pvSig.addEventListener('pointermove', (e) => {
      if (!pvDrag) return;
      const r = pv.getBoundingClientRect();
      pvPos.x = (e.clientX - r.left) / r.width - pvDrag.ox;
      pvPos.y = (e.clientY - r.top) / r.height - pvDrag.oy;
      updatePreview();
    });
    const pvEnd = () => {
      pvDrag = null;
    };
    pvSig.addEventListener('pointerup', pvEnd);
    pvSig.addEventListener('pointercancel', pvEnd);
    pvSig.addEventListener('load', updatePreview);

    $('sigSel').onchange = loadSigImage;

    $('pgNum').oninput = () => {
      if (!pdfDoc) return;
      const n = clampN(Math.round(Number($('pgNum').value) || 1), 1, pdfDoc.numPages);
      if (n !== pdfNum) {
        pdfNum = n;
        renderPage();
      }
    };
    $('pgPrev').onclick = () => {
      if (!pdfDoc) return;
      pdfNum = Math.max(1, pdfNum - 1);
      $('pgNum').value = pdfNum;
      renderPage();
    };
    $('pgNext').onclick = () => {
      if (!pdfDoc) return;
      pdfNum = Math.min(pdfDoc.numPages, pdfNum + 1);
      $('pgNum').value = pdfNum;
      renderPage();
    };
    $('pgLast').onclick = () => {
      if (!pdfDoc) return;
      pdfNum = pdfDoc.numPages;
      $('pgNum').value = pdfNum;
      renderPage();
    };

    $('pvSize').oninput = () => {
      pvW = Number($('pvSize').value) / 100;
      updatePreview();
    };

    document.querySelectorAll('#tab-sign .zoomBtn').forEach((b) => {
      b.onclick = () => {
        pvZoom = Number(b.dataset.zoom);
        document.querySelectorAll('#tab-sign .zoomBtn').forEach((x) => x.classList.toggle('on', x === b));
        renderPage();
      };
    });

    document.querySelectorAll('#tab-sign [data-nx]').forEach((b) => {
      b.onclick = () => {
        const step = 0.004;
        pvPos.x += Number(b.dataset.nx) * step;
        pvPos.y += Number(b.dataset.ny) * step;
        updatePreview();
      };
    });

    $('pdfRefresh').onclick = loadPdfList;
    document.querySelectorAll('#tab-sign .pdfDir').forEach((b) => {
      b.onclick = () => {
        pdfDir = b.dataset.pdfdir;
        document.querySelectorAll('#tab-sign .pdfDir').forEach((x) => x.classList.toggle('on', x === b));
        loadPdfList();
      };
    });

    $('pdfGo').onclick = async () => {
      if (!pdfSel) {
        say('pdfMsg', 'sign.pickPdf');
        return;
      }
      if (!$('sigSel').value) {
        say('pdfMsg', 'sign.needSig');
        return;
      }
      say('pdfMsg', 'sign.placing');
      try {
        const r = await api('/api/sign-pdf', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            dir: pdfSel.dir,
            name: pdfSel.name,
            signature: $('sigSel').value,
            page: $('pgAll').checked ? 'all' : pdfNum,
            x: pvPos.x,
            y: pvPos.y,
            w: pvW,
          }),
        });
        const j = await r.json();
        if (!r.ok || !j.ok) throw new Error();
        signedName = j.name;
        say('pdfMsg', 'sign.done', { name: j.name });
        renderSignedBtn();
      } catch {
        say('pdfMsg', 'sign.failed');
      }
    };

    let rzTimer = null;
    window.addEventListener('resize', () => {
      if ($('tab-sign').style.display !== 'block') return;
      resizeCanvas();
      clearTimeout(rzTimer);
      rzTimer = setTimeout(() => {
        if (pdfDoc) renderPage();
      }, 250);
    });

    renderSigSel();
  }

  function onShow() {
    resizeCanvas();
    loadSigList();
    loadPdfList();
    if (pdfDoc) renderPage();
  }

  function onLang() {
    paintMsg('sgMsg');
    paintMsg('pdfMsg');
    renderPdfList();
    renderSigSel();
    renderSignedBtn();
  }

  DC.register({ name: 'sign', init, onShow, onLang });
})();