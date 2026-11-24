(() => {
  const SITE = window.SITE || {};
  const $ = (id) => document.getElementById(id);

  const UI = {
    sq: {
      back: '← Faqja kryesore',
      download: 'Shkarko për Windows',
      releases: 'Versionet në GitHub',
      loading: 'Po ngarkohet...',
      error: 'Udhëzuesi nuk u ngarkua. Provo përsëri.',
      title: 'Udhëzuesi',
    },
    en: {
      back: '← Home',
      download: 'Download for Windows',
      releases: 'Releases on GitHub',
      loading: 'Loading...',
      error: 'The guide could not be loaded. Please try again.',
      title: 'Guide',
    },
  };

  let lang =
    localStorage.getItem('dc_site_lang') ||
    ((navigator.language || '').toLowerCase().startsWith('sq') ? 'sq' : 'en');
  if (!UI[lang]) lang = 'en';

  const cache = {};
  let seq = 0;

  // ---------- Markdown i vogël (ndërton DOM, pa innerHTML) ----------
  function makeLink(label, url) {
    const sw = /(?:^|\/)README\.(sq|en)\.md$/i.exec(url);
    if (sw) {
      const a = document.createElement('a');
      a.href = '#';
      a.textContent = label;
      a.onclick = (e) => {
        e.preventDefault();
        setLang(sw[1].toLowerCase());
        window.scrollTo(0, 0);
      };
      return a;
    }
    if (/^https?:\/\//i.test(url) || url.startsWith('/') || url.startsWith('#')) {
      const a = document.createElement('a');
      a.href = url;
      a.textContent = label;
      if (/^https?:\/\//i.test(url)) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }
      return a;
    }
    return document.createTextNode(label);
  }

  function inline(parent, text) {
    const re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\[[^\]]+\]\([^)\s]+\))/g;
    let last = 0;
    let m;
    while ((m = re.exec(text))) {
      if (m.index > last) parent.append(text.slice(last, m.index));
      const tok = m[0];
      if (tok[0] === '`') {
        const c = document.createElement('code');
        c.textContent = tok.slice(1, -1);
        parent.append(c);
      } else if (tok.startsWith('**')) {
        const b = document.createElement('strong');
        inline(b, tok.slice(2, -2));
        parent.append(b);
      } else {
        const lm = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(tok);
        parent.append(lm ? makeLink(lm[1], lm[2]) : tok);
      }
      last = re.lastIndex;
    }
    if (last < text.length) parent.append(text.slice(last));
  }

  const isSpecial = (l) =>
    /^```/.test(l) || /^#{1,3}\s/.test(l) || /^\s*[-*]\s+/.test(l) || /^\s*\d+\.\s+/.test(l) || /^>\s?/.test(l);

  function render(md, root) {
    root.textContent = '';
    const lines = md.replace(/\r/g, '').split('\n');
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      if (!line.trim()) {
        i++;
        continue;
      }

      if (line.startsWith('```')) {
        const buf = [];
        i++;
        while (i < lines.length && !lines[i].startsWith('```')) buf.push(lines[i++]);
        i++;
        const pre = document.createElement('pre');
        const code = document.createElement('code');
        code.textContent = buf.join('\n');
        pre.append(code);
        root.append(pre);
        continue;
      }

      let m = /^(#{1,3})\s+(.*)$/.exec(line);
      if (m) {
        const h = document.createElement('h' + m[1].length);
        inline(h, m[2].trim());
        root.append(h);
        i++;
        continue;
      }

      if (/^\s*[-*]\s+/.test(line)) {
        const ul = document.createElement('ul');
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
          const li = document.createElement('li');
          inline(li, lines[i].replace(/^\s*[-*]\s+/, ''));
          ul.append(li);
          i++;
        }
        root.append(ul);
        continue;
      }

      if (/^\s*\d+\.\s+/.test(line)) {
        const ol = document.createElement('ol');
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          const li = document.createElement('li');
          inline(li, lines[i].replace(/^\s*\d+\.\s+/, ''));
          ol.append(li);
          i++;
        }
        root.append(ol);
        continue;
      }

      if (/^>\s?/.test(line)) {
        const bq = document.createElement('blockquote');
        const buf = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ''));
        const p = document.createElement('p');
        inline(p, buf.join(' '));
        bq.append(p);
        root.append(bq);
        continue;
      }

      const buf = [];
      while (i < lines.length && lines[i].trim() && !isSpecial(lines[i])) buf.push(lines[i++].trim());
      const p = document.createElement('p');
      inline(p, buf.join(' '));
      root.append(p);
    }
  }

  // ---------- Ngarkimi ----------
  async function load(l) {
    if (cache[l]) return cache[l];
    const r = await fetch('/docs/README.' + l + '.md', { cache: 'no-cache' });
    if (!r.ok) throw new Error('http ' + r.status);
    const text = new TextDecoder('utf-8').decode(await r.arrayBuffer());
    cache[l] = text;
    return text;
  }

  function paintChrome() {
    const ui = UI[lang];
    document.documentElement.lang = lang;
    document.title = 'DeskConnect · ' + ui.title;
    $('back').textContent = ui.back;

    const dl = $('dl');
    dl.hidden = !SITE.DOWNLOAD_URL;
    if (SITE.DOWNLOAD_URL) {
      dl.href = SITE.DOWNLOAD_URL;
      dl.textContent = ui.download;
    }

    const rel = $('rel');
    rel.hidden = !SITE.RELEASES_URL;
    if (SITE.RELEASES_URL) {
      rel.href = SITE.RELEASES_URL;
      rel.textContent = ui.releases;
    }

    document.querySelectorAll('[data-lang]').forEach((b) => {
      b.classList.toggle('on', b.dataset.lang === lang);
    });
  }

  async function setLang(l) {
    if (!UI[l]) return;
    lang = l;
    localStorage.setItem('dc_site_lang', l);
    paintChrome();

    const mine = ++seq;
    const doc = $('doc');
    doc.textContent = UI[l].loading;
    try {
      const md = await load(l);
      if (mine !== seq) return;
      render(md, doc);
    } catch {
      if (mine !== seq) return;
      doc.textContent = UI[l].error;
    }
  }

  document.querySelectorAll('[data-lang]').forEach((b) => {
    b.onclick = () => setLang(b.dataset.lang);
  });

  setLang(lang);
})();