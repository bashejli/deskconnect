DC.langs = DC.langs || {};
DC.langListeners = [];

function resolveLang() {
  const s = DC.settings.get('lang');
  if (s === 'sq' || s === 'en') return s;
  const nav = String(navigator.language || 'en').toLowerCase();
  return nav.startsWith('sq') ? 'sq' : 'en';
}

DC.lang = resolveLang();

function t(key, vars) {
  let s = (DC.langs[DC.lang] || {})[key];
  if (s === undefined) s = (DC.langs.en || {})[key];
  if (s === undefined) s = key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
  return s;
}

const fmtDate = (ts) => new Date(ts).toLocaleDateString(DC.lang);
const fmtDateTime = (ts) => new Date(ts).toLocaleString(DC.lang);
const fmtTime = (ts) => new Date(ts).toLocaleTimeString(DC.lang);

function applyI18n(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  root.querySelectorAll('[data-i18n-ph]').forEach((el) => {
    el.placeholder = t(el.dataset.i18nPh);
  });
}

DC.applyLang = () => {
  DC.lang = resolveLang();
  document.documentElement.lang = DC.lang;
  applyI18n();
  DC.langListeners.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
  DC.order.forEach((n) => {
    try {
      DC.modules[n].onLang?.();
    } catch (e) {
      console.error('onLang error in ' + n, e);
    }
  });
};

DC.setLang = (l) => {
  DC.settings.set('lang', l);
  DC.applyLang();
};