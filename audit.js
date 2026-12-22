(() => {
  if (location.hostname !== 'fc.bhata.gov.bd') {
    alert('আগে fc.bhata.gov.bd খুলুন।');
    return;
  }

  if (window.KN && typeof window.KN.destroy === 'function') {
    try { window.KN.destroy(); } catch (e) {}
  }

  const BASE = (window.__KN_V2_BASE__ || 'https://raw.githubusercontent.com/sanaykumar838/Audit1/main/v2/').replace(/\/?$/, '/');
  const FILES = ['src/utils.js', 'src/data.js', 'src/rules.js', 'src/ui.js'];

  window.KN = { version: '2.0.0', base: BASE };

  const runScript = (code, label) => {
    const s = document.createElement('script');
    s.textContent = code + '\n//# sourceURL=' + label;
    document.head.appendChild(s);
    s.remove();
  };

  (async () => {
    const bust = Date.now();
    for (const file of FILES) {
      const url = `${BASE}${file}?t=${bust}`;
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`${file} (${res.status})`);
      const code = await res.text();
      runScript(code, `kn-v2/${file}`);
    }
    if (!window.KN || !window.KN.ui || typeof window.KN.ui.init !== 'function') {
      throw new Error('UI মডিউল চালু করা যায়নি।');
    }
    window.KN.ui.init();
  })().catch((err) => {
    console.error('[KN v2]', err);
    alert('খানা নিরীক্ষা v2 লোড ব্যর্থ: ' + (err && err.message ? err.message : err));
  });
})();
