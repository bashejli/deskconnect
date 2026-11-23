(() => {
  let fdir = 'shared';
  let list = null; // lista e fundit e files-ve
  let listErr = false;

  function upload(file) {
    return new Promise((resolve) => {
      const tr = addTransfer('⬆ ' + file.name);
      const x = new XMLHttpRequest();
      x.open('POST', '/api/upload');
      x.setRequestHeader('x-token', token());
      x.setRequestHeader('x-filename', encodeURIComponent(file.name));
      x.upload.onprogress = (e) => {
        if (e.lengthComputable) tr.set(e.loaded / e.total);
      };
      x.onload = () => {
        if (x.status === 200) tr.done();
        else tr.fail();
        resolve();
      };
      x.onerror = () => {
        tr.fail();
        resolve();
      };
      x.send(file);
    });
  }

  async function uploadAll(files) {
    for (const f of files) await upload(f);
    if (fdir === 'received') loadFiles();
  }

  function renderList() {
    const box = $('fileList');
    box.textContent = '';
    if (listErr) {
      box.textContent = t('files.listErr');
      return;
    }
    if (!list) return;
    if (!list.length) {
      box.textContent = t('empty');
      return;
    }
    for (const f of list) {
      const d = document.createElement('div');
      d.className = 'item';
      const name = document.createElement('div');
      name.className = 'txt';
      name.textContent = f.name;
      const meta = document.createElement('div');
      meta.className = 'meta';
      meta.textContent = fmtSize(f.size) + ' • ' + fmtDateTime(f.mtime);
      d.appendChild(name);
      d.appendChild(meta);
      d.appendChild(mkBtn(t('files.download'), () => download(fdir, f.name, f.size)));
      box.appendChild(d);
    }
  }

  async function loadFiles() {
    try {
      const r = await api('/api/files?dir=' + fdir);
      if (!r.ok) throw new Error();
      list = await r.json();
      listErr = false;
    } catch {
      listErr = true;
    }
    renderList();
  }

  function init() {
    document.querySelectorAll('#tab-files .dirBtn').forEach((b) => {
      b.onclick = () => {
        fdir = b.dataset.dir;
        document.querySelectorAll('#tab-files .dirBtn').forEach((x) => x.classList.toggle('on', x === b));
        loadFiles();
      };
    });
    $('fRefresh').onclick = loadFiles;
    $('fOpen').onclick = () => api('/api/open-folder?dir=' + fdir, { method: 'POST' });

    document.querySelectorAll('#tab-files [data-pick]').forEach((b) => {
      b.onclick = () => {
        const inp = $('fileIn');
        if (b.dataset.pick) inp.setAttribute('accept', b.dataset.pick);
        else inp.removeAttribute('accept');
        inp.click();
      };
    });

    $('fileIn').onchange = (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (files.length) uploadAll(files);
    };

    const drop = $('drop');
    ['dragenter', 'dragover'].forEach((ev) =>
      drop.addEventListener(ev, (e) => {
        e.preventDefault();
        drop.classList.add('over');
      })
    );
    ['dragleave', 'drop'].forEach((ev) =>
      drop.addEventListener(ev, (e) => {
        e.preventDefault();
        drop.classList.remove('over');
      })
    );
    drop.addEventListener('drop', (e) => {
      const files = Array.from(e.dataTransfer.files || []);
      if (files.length) uploadAll(files);
    });
  }

  DC.register({ name: 'files', init, onShow: loadFiles, onLang: renderList });
})();