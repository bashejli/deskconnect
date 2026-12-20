(() => {
  const nav = document.getElementById('tabs');
  if (!nav) return;
  new MutationObserver((list) => {
    for (const m of list) {
      const el = m.target;
      if (el.classList && el.classList.contains('tab') && el.classList.contains('on')) {
        try {
          el.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
        } catch {}
      }
    }
  }).observe(nav, { subtree: true, attributes: true, attributeFilter: ['class'] });
})();