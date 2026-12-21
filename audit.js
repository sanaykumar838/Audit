(() => {
  const PKEY = '__KN_PRO_PREFS_V2__';
  const HKEY = '__KN_DUP_HASH_V2__';
  const S_SNAP = '__KN_LIST_SNAP_V2__';
  const S_CHK = '__KN_CHECKED_V2__';
  const S_RET = '__KN_PENDING_RET_V2__';

  const DEF_PREFS = { size: 'M', w: 348, h: 66, opacity: 1, autoCheck: true, minimized: false, boxX: null, boxY: null };
  let prefs = { ...DEF_PREFS };
  try { prefs = { ...DEF_PREFS, ...JSON.parse(localStorage.getItem(PKEY) || '{}') }; } catch (e) {}
  const savePrefs = () => { try { localStorage.setItem(PKEY, JSON.stringify(prefs)); } catch (e) {} };

  const loadSS = (k, def) => { try { const v = sessionStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } };
  const saveSS = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  const BN_DIG = '০১২৩৪৫৬৭৮৯';
  const toEn = s => String(s ?? '').replace(/[০-৯]/g, c => BN_DIG.indexOf(c));
  const toBn = s => String(s ?? '').replace(/[0-9]/g, c => BN_DIG[+c]);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const clean = s => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const isPreviewPath = (p = location.pathname) => /\/preview\/\d+/i.test(p);

  const tkBn = n => {
    const s = String(Math.round(Number(n) || 0));
    if (s.length <= 3) return toBn(s);
    let tail = s.slice(-3), head = s.slice(0, -3), parts = [];
    while (head.length > 2) { parts.unshift(head.slice(-2)); head = head.slice(0, -2); }
    if (head) parts.unshift(head);
    return toBn(parts.join(',') + ',' + tail);
  };

  const showToast = (msg) => {
    const oldT = document.getElementById('kn-toast'); if (oldT) oldT.remove();
    const t = document.createElement('div');
    t.id = 'kn-toast';
    t.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:2147483647;background:#0f2942;color:#fff;padding:8px 14px;border-radius:10px;font:600 12px/1.4 system-ui,-apple-system,"Noto Sans Bengali",sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35);border:1px solid rgba(56,189,248,.45);max-width:90vw;text-align:center';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => { try { t.remove(); } catch (e) {} }, 3200);
  };

  const copyTxt = async (txt, okMsg) => {
    try { await navigator.clipboard.writeText(txt); }
    catch (e) {
      const ta = document.createElement('textarea');
      ta.value = txt; ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e2) {}
      ta.remove();
    }
    showToast(okMsg || '✓ কপি হয়েছে');
  };

  // --- Shared State (Persistent across SPA routes & reloads via sessionStorage) ---
  const STATE = window.__KN_STATE__ = window.__KN_STATE__ || {
    mode: 'list',
    stepCancel: false,
    stepping: false,
    lastListSig: '',
    lastAuditUrl: '',
    currentPillText: 'চালু আছে'
  };

  const getSnap = () => loadSS(S_SNAP, { page: 1, start: 1, end: 10, total: 0, pageSize: 10, range: '', items: [] });
  const setSnap = (sn) => saveSS(S_SNAP, sn);
  const getCheckedMap = () => loadSS(S_CHK, {});
  const setCheckedEntry = (id, entry) => {
    if (!id) return;
    const m = getCheckedMap();
    m[String(id)] = entry;
    const ks = Object.keys(m);
    if (ks.length > 400) delete m[ks[0]];
    saveSS(S_CHK, m);
  };
  const getPendingRet = () => loadSS(S_RET, null);
  const setPendingRet = (v) => { try { if (v) sessionStorage.setItem(S_RET, JSON.stringify(v)); else sessionStorage.removeItem(S_RET); } catch (e) {} };

  // --- Vue 2 Tree Helpers (Read-only inspection + Direct 1-request Page Jump) ---
  const getRootVm = () => document.getElementById('app')?.__vue__ || null;

  const walkVue = (fn) => {
    const r = getRootVm();
    if (!r) return;
    const q = [r], seen = new Set();
    while (q.length && seen.size < 700) {
      const vm = q.shift();
      if (!vm || seen.has(vm)) continue;
      seen.add(vm);
      if (fn(vm) === true) return;
      if (vm.$children && vm.$children.length) {
        for (const ch of vm.$children) q.push(ch);
      }
    }
  };

  const readListPagination = () => {
    const txt = toEn(document.body?.innerText || '');
    const m = txt.match(/(\d+)\s*[-–]\s*(\d+)\s*(?:of|এর)\s*(\d+)/i);
    if (!m) return null;
    const s = +m[1], e = +m[2], tot = +m[3];
    const prev = getSnap();
    let ps = prev.pageSize || 10;
    if (e < tot && (e - s + 1) >= 5) ps = e - s + 1;
    else if (s === 1 && e >= 5) ps = e;
    const pg = Math.floor((s - 1) / Math.max(1, ps)) + 1;
    return { start: s, end: e, total: tot, pageSize: ps, page: pg, range: `${s}-${e}` };
  };

  const readVueListItems = () => {
    let listArr = null, listVm = null;
    walkVue(vm => {
      const d = vm.$data;
      if (!d || typeof d !== 'object') return false;
      if (Array.isArray(d.appliedApplications)) { listArr = d.appliedApplications; listVm = vm; return true; }
      for (const [k, v] of Object.entries(d)) {
        if (/applied|applications/i.test(k) && Array.isArray(v) && v.length > 0 && v.length <= 200 && v[0] && typeof v[0] === 'object' && ('id' in v[0] || 'application_id' in v[0])) {
          listArr = v; listVm = vm; return true;
        }
      }
      return false;
    });
    const pg = readListPagination();
    const baseStart = pg ? pg.start : 1;
    const items = (listArr || []).map((row, idx) => ({
      serial: baseStart + idx,
      id: String(row.id || ''),
      app_id: String(row.application_id || row.id || ''),
      name_bn: clean(row.name_bn || row.name_en || ''),
      verified: Boolean(row.verified)
    })).filter(x => x.id);
    return { items, pg, listVm };
  };

  const navigateToPreview = (item, rowIndex) => {
    const cur = readVueListItems();
    if (cur.pg && cur.items.length) {
      setSnap({ ...cur.pg, items: cur.items });
      if (cur.pg.page > 1) setPendingRet({ page: cur.pg.page, start: cur.pg.start, range: cur.pg.range });
      else setPendingRet(null);
    }
    const r = getRootVm();
    if (r && r.$router && item && item.id) {
      const target = `/online-application-family-card/preview/${item.id}`;
      try {
        r.$router.push(target).catch(() => {});
        return;
      } catch (e) {}
    }
    // Safe fallback: click the exact row's Preview button on the current DOM
    const btns = [...document.querySelectorAll('button,a')].filter(b => !(b.closest && b.closest('#kn-audit-panel,#kn-toast')) && /প্রিভিউ/.test(b.innerText || ''));
    if (btns[rowIndex]) btns[rowIndex].click();
    else showToast('প্রিভিউ বাটন পাওয়া যায়নি');
  };

  const navigateBackToList = () => {
    const r = getRootVm();
    if (r && r.$router) {
      try {
        r.$router.push('/online-application-family-card/applied').catch(() => {});
        return;
      } catch (e) {}
    }
    history.back();
  };

  // --- Safe 1-Tap Direct Vue 2 Page Jump (1 Single Server Request!) ---
  const findNextPageBtn = () => {
    const exact = document.querySelector('button[aria-label="Next page"]:not([disabled])');
    if (exact) return exact;
    const btns = [...document.querySelectorAll('button,a')].filter(b => !(b.closest && b.closest('#kn-audit-panel,#kn-toast')) && !b.disabled);
    return btns.find(b => /next page|পরবর্তী পেজ/i.test(b.getAttribute('aria-label') || b.getAttribute('title') || '')) || null;
  };

  const directVueJump = async (targetPage, targetStart) => {
    let tableVm = null, footerVm = null, listVm = null;
    walkVue(vm => {
      const tag = String(vm.$options?.name || vm.$options?._componentTag || '').toLowerCase();
      if (!tableVm && (tag === 'v-data-table' || typeof vm.updateOptions === 'function')) tableVm = vm;
      if (!footerVm && tag === 'v-data-footer') footerVm = vm;
      if (!listVm && vm.$data && Array.isArray(vm.$data.appliedApplications)) listVm = vm;
      return false;
    });

    let triggered = false;
    try {
      if (tableVm && typeof tableVm.updateOptions === 'function') {
        tableVm.updateOptions({ page: targetPage });
        triggered = true;
      } else if (footerVm) {
        const baseOpt = (footerVm.options && typeof footerVm.options === 'object') ? footerVm.options : {};
        footerVm.$emit('update:options', { ...baseOpt, page: targetPage });
        triggered = true;
      }
    } catch (e) {}

    await wait(160);
    // Only touch parent listVm reactive property if tableVm didn't already change it
    try {
      if (listVm && listVm.$data) {
        const d = listVm.$data;
        if (d.options && typeof d.options === 'object' && 'page' in d.options && d.options.page !== targetPage) {
          d.options.page = targetPage; triggered = true;
        } else if (d.pagination && typeof d.pagination === 'object' && 'page' in d.pagination && d.pagination.page !== targetPage) {
          d.pagination.page = targetPage; triggered = true;
        } else if (d.pagination && typeof d.pagination === 'object' && 'current' in d.pagination && d.pagination.current !== targetPage) {
          d.pagination.current = targetPage; triggered = true;
        } else if (typeof d.page === 'number' && d.page !== targetPage) {
          d.page = targetPage; triggered = true;
        } else if (typeof d.currentPage === 'number' && d.currentPage !== targetPage) {
          d.currentPage = targetPage; triggered = true;
        } else if (typeof d.current_page === 'number' && d.current_page !== targetPage) {
          d.current_page = targetPage; triggered = true;
        }
      }
    } catch (e) {}

    if (!triggered) return false;
    // Wait up to 3.6s for slow network to render target page
    for (let i = 0; i < 18; i++) {
      await wait(200);
      const nowP = readListPagination();
      if (nowP && (nowP.page === targetPage || nowP.start >= targetStart)) return true;
    }
    return false;
  };

  // Manual, user-initiated slow step (1.6s human pace + Stop button) ONLY if direct 1-request jump fails
  const slowManualStepToPage = async (targetPage, targetStart) => {
    if (STATE.stepping) return;
    STATE.stepping = true;
    STATE.stepCancel = false;
    renderListMode();
    try {
      let guard = 0;
      while (!STATE.stepCancel && guard < 40) {
        const cur = readListPagination();
        if (!cur || cur.page >= targetPage || cur.start >= targetStart) break;
        const prevStart = cur.start;
        const nb = findNextPageBtn();
        if (!nb) break;
        nb.click();
        // Wait for the page range to actually change (up to 5s on slow 4G)
        let changed = false;
        for (let w = 0; w < 20 && !STATE.stepCancel; w++) {
          await wait(250);
          const af = readListPagination();
          if (af && af.start !== prevStart) { changed = true; break; }
        }
        if (!changed) break;
        // Human-like breathing pause between requests
        await wait(1200);
        guard++;
      }
      const fin = readListPagination();
      if (fin && (fin.page >= targetPage || fin.start >= targetStart)) {
        setPendingRet(null);
        showToast(`✓ পেজ ${toBn(fin.page)} (${toBn(fin.range)})-এ পৌঁছে গেছে`);
      } else if (STATE.stepCancel) {
        showToast('⏹ থামানো হয়েছে');
      } else {
        showToast('নেট ধীর থাকায় থেমে গেছে — আবার চেষ্টা করুন');
      }
    } finally {
      STATE.stepping = false;
      STATE.stepCancel = false;
      renderListMode();
    }
  };

  // --- Persistent, Minimizable, Draggable Panel Container ---
  const applyBoxGeometry = (box) => {
    const vw = window.innerWidth || 390, vh = window.innerHeight || 720;
    if (prefs.minimized) {
      box.style.width = 'auto';
      box.style.maxWidth = Math.min(260, Math.floor(vw * 0.85)) + 'px';
      box.style.maxHeight = '48px';
      box.style.overflow = 'hidden';
      box.style.opacity = '0.96';
    } else {
      const w = Math.min(Math.max(260, prefs.w || 348), Math.floor(vw * 0.95));
      const h = Math.min(Math.max(42, prefs.h || 66), 88);
      box.style.width = w + 'px';
      box.style.maxWidth = '95vw';
      box.style.maxHeight = h + 'vh';
      box.style.overflow = 'auto';
      box.style.opacity = String(Math.min(1, Math.max(0.75, prefs.opacity || 1)));
    }
    if (prefs.boxX !== null && prefs.boxY !== null) {
      const bw = prefs.minimized ? 190 : Math.min(Math.max(260, prefs.w || 348), Math.floor(vw * 0.95));
      const cx = Math.max(6, Math.min(vw - bw - 6, prefs.boxX));
      const cy = Math.max(6, Math.min(vh - 60, prefs.boxY));
      box.style.left = cx + 'px'; box.style.top = cy + 'px';
      box.style.right = 'auto'; box.style.bottom = 'auto';
    } else {
      box.style.right = '10px'; box.style.bottom = '14px';
      box.style.left = 'auto'; box.style.top = 'auto';
    }
  };

  const makeDraggable = (el, handle, onSave, onTap) => {
    if (!handle || handle.__knDragBound) return;
    handle.__knDragBound = true;
    let sx = 0, sy = 0, ol = 0, ot = 0, dragging = false, moved = false;
    const getPt = e => e.touches && e.touches[0] ? e.touches[0] : e;
    const start = (e) => {
      if (e.target && e.target.closest && e.target.closest('button,input,select,a')) return;
      const p = getPt(e), r = el.getBoundingClientRect();
      sx = p.clientX; sy = p.clientY; ol = r.left; ot = r.top; dragging = true; moved = false;
    };
    const move = (e) => {
      if (!dragging) return;
      const p = getPt(e), dx = p.clientX - sx, dy = p.clientY - sy;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
      if (!moved) return;
      if (e.cancelable) e.preventDefault();
      const vw = window.innerWidth || 390, vh = window.innerHeight || 720;
      const nl = Math.max(4, Math.min(vw - el.offsetWidth - 4, ol + dx));
      const nt = Math.max(4, Math.min(vh - 46, ot + dy));
      el.style.left = nl + 'px'; el.style.top = nt + 'px';
      el.style.right = 'auto'; el.style.bottom = 'auto';
    };
    const end = () => {
      if (!dragging) return;
      dragging = false;
      if (moved) {
        if (onSave) { const r = el.getBoundingClientRect(); onSave(Math.round(r.left), Math.round(r.top)); }
      } else if (onTap) {
        onTap();
      }
    };
    handle.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', move, { passive: false });
    window.addEventListener('touchend', end, { passive: true });
    handle.addEventListener('mousedown', start);
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', end);
  };

  const ensurePanel = () => {
    let box = document.getElementById('kn-audit-panel');
    if (!box) {
      box = document.createElement('div');
      box.id = 'kn-audit-panel';
      box.style.cssText = 'position:fixed;z-index:2147483646;background:#f4f7fa;color:#0f2942;border-radius:14px;box-shadow:0 12px 36px rgba(15,41,66,.38);font:13px/1.5 system-ui,-apple-system,"Noto Sans Bengali",sans-serif;border:1.5px solid #93c5fd';
      document.body.appendChild(box);
    }
    box.style.display = 'block';
    applyBoxGeometry(box);
    return box;
  };

  const setMinimized = (val) => {
    prefs.minimized = !!val;
    savePrefs();
    const box = ensurePanel();
    const minEl = box.querySelector('#kn-min-pill');
    const fullEl = box.querySelector('#kn-full-wrap');
    if (minEl && fullEl) {
      minEl.style.display = prefs.minimized ? 'flex' : 'none';
      fullEl.style.display = prefs.minimized ? 'none' : 'block';
    }
    applyBoxGeometry(box);
  };

  const buildSettingsHtml = () => `
<div id="kn-set-box" style="display:none;margin-bottom:9px;background:#fff;border:1.5px solid #93c5fd;border-radius:10px;padding:10px;font-size:12px">
<div style="font-weight:700;color:#1b4372;margin-bottom:7px;display:flex;justify-content:space-between;align-items:center">
<span>⚙️ সেটিংস</span>
<div style="display:flex;gap:5px">
<button id="kn-pos-reset" style="background:#f1f5f9;color:#1b4372;border:1px solid #cbd5e1;border-radius:6px;padding:2px 7px;font-size:11px;cursor:pointer">অবস্থান রিসেট</button>
<button id="kn-clr-btn" style="background:#fff;color:#dc2626;border:1px solid #fecaca;border-radius:6px;padding:2px 7px;font-size:11px;cursor:pointer">ক্যাশ মুছুন</button>
</div>
</div>
<div style="margin-bottom:8px">
<div style="color:#475569;margin-bottom:4px;font-weight:600">পপআপ সাইজ:</div>
<div style="display:flex;gap:6px">
<button class="kn-sz-btn" data-sz="S" style="flex:1;padding:5px;border-radius:6px;border:1px solid #cbd5e1;background:${prefs.size === 'S' ? '#1b4372' : '#f8fafc'};color:${prefs.size === 'S' ? '#fff' : '#0f2942'};font-weight:700;cursor:pointer">ছোট (S)</button>
<button class="kn-sz-btn" data-sz="M" style="flex:1;padding:5px;border-radius:6px;border:1px solid #cbd5e1;background:${prefs.size === 'M' ? '#1b4372' : '#f8fafc'};color:${prefs.size === 'M' ? '#fff' : '#0f2942'};font-weight:700;cursor:pointer">মাঝারি (M)</button>
<button class="kn-sz-btn" data-sz="L" style="flex:1;padding:5px;border-radius:6px;border:1px solid #cbd5e1;background:${prefs.size === 'L' ? '#1b4372' : '#f8fafc'};color:${prefs.size === 'L' ? '#fff' : '#0f2942'};font-weight:700;cursor:pointer">বড় (L)</button>
</div>
</div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
<label style="color:#475569">প্রস্থ: <b id="kn-w-val">${toBn(prefs.w)}</b>px<input id="kn-w-rng" type="range" min="260" max="520" value="${prefs.w}" style="width:100%"></label>
<label style="color:#475569">উচ্চতা: <b id="kn-h-val">${toBn(prefs.h)}</b>%<input id="kn-h-rng" type="range" min="45" max="86" value="${prefs.h}" style="width:100%"></label>
</div>
<label style="display:block;color:#475569;margin-bottom:8px">স্বচ্ছতা: <b id="kn-op-val">${toBn(Math.round((prefs.opacity || 1) * 100))}</b>%<input id="kn-op-rng" type="range" min="75" max="100" value="${Math.round((prefs.opacity || 1) * 100)}" style="width:100%"></label>
<label style="display:flex;align-items:center;gap:7px;margin-bottom:8px;cursor:pointer"><input id="kn-autochk" type="checkbox" ${prefs.autoCheck ? 'checked' : ''}><span><b>অটো যাচাই:</b> প্রিভিউ খুললেই নিজে যাচাই দেখাবে</span></label>
<button id="kn-exit-btn" style="width:100%;background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;padding:6px;border-radius:7px;font-size:11.5px;font-weight:700;cursor:pointer">টুল সম্পূর্ণ বন্ধ করুন</button>
</div>`;

  const bindCommonControls = (box) => {
    const minPill = box.querySelector('#kn-min-pill');
    const dragHdr = box.querySelector('#kn-drag-hdr');
    makeDraggable(box, dragHdr, (x, y) => { prefs.boxX = x; prefs.boxY = y; savePrefs(); });
    makeDraggable(box, minPill, (x, y) => { prefs.boxX = x; prefs.boxY = y; savePrefs(); }, () => setMinimized(false));
    const minBtn = box.querySelector('#kn-min-btn');
    if (minBtn) minBtn.onclick = () => setMinimized(true);

    const setBtn = box.querySelector('#kn-set-btn');
    const setBox = box.querySelector('#kn-set-box');
    if (setBtn && setBox) setBtn.onclick = () => { setBox.style.display = setBox.style.display === 'none' ? 'block' : 'none'; };
    const szMap = { S: { w: 290, h: 52 }, M: { w: 348, h: 66 }, L: { w: 450, h: 82 } };
    box.querySelectorAll('.kn-sz-btn').forEach(btn => {
      btn.onclick = () => {
        const k = btn.getAttribute('data-sz');
        prefs.size = k; prefs.w = szMap[k].w; prefs.h = szMap[k].h; savePrefs(); applyBoxGeometry(box);
        const wr = box.querySelector('#kn-w-rng'), hr = box.querySelector('#kn-h-rng');
        if (wr) { wr.value = prefs.w; box.querySelector('#kn-w-val').textContent = toBn(prefs.w); }
        if (hr) { hr.value = prefs.h; box.querySelector('#kn-h-val').textContent = toBn(prefs.h); }
        box.querySelectorAll('.kn-sz-btn').forEach(b2 => {
          const on = b2.getAttribute('data-sz') === k;
          b2.style.background = on ? '#1b4372' : '#f8fafc'; b2.style.color = on ? '#fff' : '#0f2942';
        });
      };
    });
    const wr = box.querySelector('#kn-w-rng'), hr = box.querySelector('#kn-h-rng'), opr = box.querySelector('#kn-op-rng');
    if (wr) wr.oninput = () => { prefs.size = 'custom'; prefs.w = +wr.value; box.querySelector('#kn-w-val').textContent = toBn(prefs.w); applyBoxGeometry(box); savePrefs(); };
    if (hr) hr.oninput = () => { prefs.size = 'custom'; prefs.h = +hr.value; box.querySelector('#kn-h-val').textContent = toBn(prefs.h); applyBoxGeometry(box); savePrefs(); };
    if (opr) opr.oninput = () => { prefs.opacity = (+opr.value) / 100; box.querySelector('#kn-op-val').textContent = toBn(opr.value); applyBoxGeometry(box); savePrefs(); };
    const ac = box.querySelector('#kn-autochk'), pr = box.querySelector('#kn-pos-reset'), clr = box.querySelector('#kn-clr-btn'), ex = box.querySelector('#kn-exit-btn');
    if (ac) ac.onchange = () => { prefs.autoCheck = ac.checked; savePrefs(); };
    if (pr) pr.onclick = () => { prefs.boxX = null; prefs.boxY = null; savePrefs(); applyBoxGeometry(box); showToast('✓ অবস্থান রিসেট হয়েছে'); };
    if (clr) clr.onclick = () => { localStorage.removeItem(HKEY); sessionStorage.removeItem(S_CHK); showToast('✓ ক্যাশ মুছে ফেলা হয়েছে'); };
    if (ex) ex.onclick = () => {
      STATE.stepCancel = true;
      if (window.__KN_WATCHER__) { clearInterval(window.__KN_WATCHER__); window.__KN_WATCHER__ = null; }
      box.remove(); window.__KN_INSTALLED__ = false;
      showToast('টুল বন্ধ করা হয়েছে');
    };
  };

  // --- List Mode Renderer (Persistent Popup with Preview 41-50 Buttons + Safe 1-Tap Return) ---
  const renderListMode = (showSlowOption = false) => {
    STATE.mode = 'list';
    const box = ensurePanel();
    const { items, pg } = readVueListItems();
    const pend = getPendingRet();
    const checkedMap = getCheckedMap();

    // Update snapshot only when NOT sitting on reset page-1 with an active pending return
    if (pg && items.length) {
      if (pend && pg.page === 1 && pend.page > 1) {
        // Keep pend intact so user can tap Return to Page X
      } else {
        if (pend && (pg.page >= pend.page || pg.start >= pend.start)) setPendingRet(null);
        setSnap({ ...pg, items });
      }
    }

    const activePend = getPendingRet();
    const needReturn = Boolean(activePend && activePend.page > 1 && (!pg || pg.start < activePend.start));
    const pillLabel = pg ? `পেজ ${toBn(pg.page)} (${toBn(pg.range)})` : 'তালিকা';
    STATE.currentPillText = pillLabel;

    const statusDot = (id) => {
      const c = checkedMap[String(id)];
      if (!c) return '';
      if (c.status === 'SERIOUS_CONFLICT') return '<span style="background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5;padding:0 5px;border-radius:999px;font-size:10px;font-weight:700">🔴 গুরুতর</span>';
      if (c.status === 'FIELD_VERIFICATION') return '<span style="background:#fef3c7;color:#92400e;border:1px solid #fcd34d;padding:0 5px;border-radius:999px;font-size:10px;font-weight:700">🟡 অমিল</span>';
      return '<span style="background:#dcfce7;color:#166534;border:1px solid #86efac;padding:0 5px;border-radius:999px;font-size:10px;font-weight:700">🟢 ঠিক</span>';
    };

    const rowsHtml = items.length ? items.map((it, idx) => {
      const chk = checkedMap[String(it.id)];
      const shortName = it.name_bn.length > 22 ? it.name_bn.slice(0, 22) + '…' : (it.name_bn || 'আইডি ' + toBn(it.app_id));
      return `
<div style="display:flex;align-items:center;gap:5px;background:#fff;border:1px solid ${chk ? '#93c5fd' : '#e2e8f0'};border-radius:8px;padding:5px 7px;margin-bottom:5px">
<button class="kn-prev-btn" data-idx="${idx}" style="flex-shrink:0;background:linear-gradient(135deg,#1d4ed8,#2563eb);color:#fff;border:0;border-radius:6px;padding:5px 8px;font-size:11.5px;font-weight:700;cursor:pointer">প্রিভিউ ${toBn(it.serial)}</button>
<div style="flex:1;min-width:0">
<div style="font-size:11.5px;font-weight:700;color:#0f2942;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(shortName)}</div>
<div style="display:flex;align-items:center;gap:4px;margin-top:1px;flex-wrap:wrap">
${statusDot(it.id)}
${it.verified ? '<span style="font-size:10px;color:#15803d;font-weight:600">✓ যাচাইকৃত</span>' : '<span style="font-size:10px;color:#64748b">যাচাই হয়নি</span>'}
</div>
</div>
${(chk && chk.copyText && chk.count > 0) ? `<button class="kn-row-copy" data-id="${esc(it.id)}" title="সমস্যা কপি করুন" style="flex-shrink:0;background:#fff7ed;color:#c2410c;border:1px solid #fdba74;border-radius:6px;padding:4px 6px;font-size:12px;cursor:pointer">📋</button>` : ''}
</div>`;
    }).join('') : `<div style="background:#fff;border:1px solid #dbe4ee;border-radius:9px;padding:10px;font-size:12px;color:#475569;text-align:center">তালিকার সারি লোড হচ্ছে… একটু অপেক্ষা করুন অথবা ↻ চাপুন।</div>`;

    const returnBannerHtml = needReturn ? `
<div style="background:#eff6ff;border:1.5px solid #3b82f6;border-radius:10px;padding:8px 9px;margin-bottom:8px">
<div style="font-size:11.5px;color:#1e3a8a;font-weight:700;margin-bottom:6px">↩ আগের পেজ: পেজ ${toBn(activePend.page)} (${toBn(activePend.range)})</div>
<div style="display:flex;gap:5px;flex-wrap:wrap">
${STATE.stepping
  ? `<button id="kn-stop-step" style="flex:1;background:#dc2626;color:#fff;border:0;padding:8px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer">⏹ থামুন (চলছে...)</button>`
  : `<button id="kn-direct-ret" style="flex:1;background:linear-gradient(135deg,#0284c7,#1d4ed8);color:#fff;border:0;padding:8px 10px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer">↩ পেজ ${toBn(activePend.page)} (${toBn(activePend.range)})-এ ফিরুন</button>`
}
<button id="kn-dismiss-ret" title="বাদ দিন" style="background:#fff;color:#475569;border:1px solid #cbd5e1;padding:8px 9px;border-radius:8px;font-size:11.5px;cursor:pointer">✕</button>
</div>
${showSlowOption && !STATE.stepping ? `<button id="kn-slow-ret" style="width:100%;margin-top:6px;background:#fff;color:#1d4ed8;border:1px solid #93c5fd;padding:6px;border-radius:7px;font-size:11.5px;font-weight:700;cursor:pointer">▶ সরাসরি না হলে ধীরে যান (১.৬ সে./ধাপ • নিরাপদ)</button>` : ''}
</div>` : '';

    box.innerHTML = `
<div id="kn-min-pill" style="display:${prefs.minimized ? 'flex' : 'none'};align-items:center;gap:7px;background:linear-gradient(135deg,#1b4372,#2563eb);color:#fff;padding:8px 12px;border-radius:12px;cursor:pointer;user-select:none;font-weight:700;font-size:12px">
<span>🛡️ খানা নিরীক্ষা</span>
<span style="background:rgba(255,255,255,.2);padding:1px 7px;border-radius:999px;font-size:11px">${esc(pillLabel)}</span>
<span style="font-size:11px">▲</span>
</div>
<div id="kn-full-wrap" style="display:${prefs.minimized ? 'none' : 'block'}">
<div id="kn-drag-hdr" style="background:linear-gradient(135deg,#1b4372,#2563eb);color:#fff;padding:9px 11px;display:flex;justify-content:space-between;align-items:center;position:sticky;top:0;z-index:5;cursor:move;user-select:none">
<div>
<div style="font-size:13.5px;font-weight:700">🛡️ খানা নিরীক্ষা v1.22</div>
<div style="font-size:10px;color:#dbeafe">${pg ? `পেজ ${toBn(pg.page)} • সারি ${toBn(pg.range)} (মোট ${toBn(pg.total)})` : 'তালিকা মোড • টেনে সরাতে পারবেন'}</div>
</div>
<div style="display:flex;gap:5px;align-items:center">
<button id="kn-list-ref" title="তালিকা রিফ্রেশ" style="background:rgba(255,255,255,.18);color:#fff;border:1px solid rgba(255,255,255,.35);padding:3px 7px;border-radius:7px;font-size:12px;cursor:pointer">↻</button>
<button id="kn-set-btn" title="সেটিংস" style="background:rgba(255,255,255,.18);color:#fff;border:1px solid rgba(255,255,255,.35);padding:3px 7px;border-radius:7px;font-size:13px;cursor:pointer">⚙️</button>
<button id="kn-min-btn" title="ছোট করুন" style="background:rgba(255,255,255,.22);color:#fff;border:1px solid rgba(255,255,255,.4);padding:3px 9px;border-radius:7px;font-weight:700;font-size:13px;cursor:pointer">—</button>
</div>
</div>
<div style="padding:9px">
${buildSettingsHtml()}
${returnBannerHtml}
<div style="font-size:11px;color:#475569;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center">
<span><b>এই পেজের আবেদনসমূহ (${toBn(items.length)}টি):</b></span>
<span style="font-size:10px;color:#64748b">ট্যাপ করে প্রিভিউ খুলুন</span>
</div>
${rowsHtml}
</div>
</div>`;

    applyBoxGeometry(box);
    bindCommonControls(box);

    const refBtn = box.querySelector('#kn-list-ref');
    if (refBtn) refBtn.onclick = () => renderListMode(showSlowOption);

    box.querySelectorAll('.kn-prev-btn').forEach(btn => {
      btn.onclick = () => {
        const idx = +btn.getAttribute('data-idx');
        if (items[idx]) navigateToPreview(items[idx], idx);
      };
    });
    box.querySelectorAll('.kn-row-copy').forEach(btn => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-id');
        const c = checkedMap[id];
        if (c && c.copyText) copyTxt(c.copyText, '✓ সমস্যার লেখা কপি হয়েছে — যাচাইয়ে পেস্ট করুন');
      };
    });

    const dRet = box.querySelector('#kn-direct-ret');
    if (dRet && activePend) {
      dRet.onclick = async () => {
        dRet.disabled = true;
        dRet.textContent = `⏳ পেজ ${toBn(activePend.page)}-এ যাওয়া হচ্ছে...`;
        const ok = await directVueJump(activePend.page, activePend.start);
        if (ok) {
          setPendingRet(null);
          showToast(`✓ সরাসরি পেজ ${toBn(activePend.page)} (${toBn(activePend.range)})-এ ফিরে এসেছে`);
          renderListMode(false);
        } else {
          showToast('পোর্টাল সরাসরি জাম্প নেয়নি — নিচের নিরাপদ ধাপ বাটন ব্যবহার করুন');
          renderListMode(true);
        }
      };
    }
    const sRet = box.querySelector('#kn-slow-ret');
    if (sRet && activePend) sRet.onclick = () => slowManualStepToPage(activePend.page, activePend.start);
    const stopBtn = box.querySelector('#kn-stop-step');
    if (stopBtn) stopBtn.onclick = () => { STATE.stepCancel = true; };
    const disRet = box.querySelector('#kn-dismiss-ret');
    if (disRet) disRet.onclick = () => { setPendingRet(null); renderListMode(false); };
  };

  // --- Static Reference Data (Exact fcaudit v1.22.0) ---
  const NO_GAS = new Set(["অভয়নগর", "আক্কেলপুর", "আগৈলঝাড়া", "আজমিরীগঞ্জ", "আটঘরিয়া", "আটোয়ারী", "আত্রাই", "আদমদীঘি", "আদিতমারী", "আমতলী", "আলফাডাঙ্গা", "আলমডাঙ্গা", "আলীকদম", "আশাশুনি", "ইন্দুরকানী", "ঈদগাঁও", "উখিয়া", "উজিরপুর", "উলিপুর", "ওসমানীনগর", "কক্সবাজার সদর", "কচুয়া", "কয়রা", "কলাপাড়া", "কলারোয়া", "কাঁঠালিয়া", "কাউখালী", "কাউনিয়া", "কাজীপুর", "কানাইঘাট", "কামারখন্দ", "কালকিনি", "কালাই", "কালিয়া", "কালীগঞ্জ", "কালুখালী", "কাশিয়ানী", "কাহারোল", "কাহালু", "কিশোরগঞ্জ", "কুড়িগ্রাম সদর", "কুতুবদিয়া", "কেশবপুর", "কোটচাঁদপুর", "কোটালীপাড়া", "কোম্পানীগঞ্জ", "ক্ষেতলাল", "খাগড়াছড়ি সদর", "খানসামা", "গংগাচড়া", "গলাচিপা", "গাংনী", "গাইবান্ধা সদর", "গাবতলী", "গুইমারা", "গুরুদাসপুর", "গোদাগাড়ী", "গোপালগঞ্জ সদর", "গোবিন্দগঞ্জ", "গোমস্তাপুর", "গোয়াইনঘাট", "গোয়ালন্দ", "গোসাইরহাট", "গৌরনদী", "ঘোড়াঘাট", "চকরিয়া", "চন্দনাইশ", "চরভদ্রাসন", "চাঁপাইনবাবগঞ্জ সদর", "চাটমোহর", "চারঘাট", "চিতলমারী", "চিরিরবন্দর", "চিলমারী", "চুয়াডাঙ্গা সদর", "চৌগাছা", "চৌহালী", "জকিগঞ্জ", "জগন্নাথপুর", "জয়পুরহাট সদর", "জলঢাকা", "জাজিরা", "জামালগঞ্জ", "জীবননগর", "জুরাছড়ি", "জৈন্তাপুর", "ঝালকাঠি সদর", "ঝিকরগাছা", "ঝিনাইদহ সদর", "টুঙ্গিপাড়া", "টেকনাফ", "ঠাকুরগাঁও সদর", "ডামুড্যা", "ডাসার", "ডিমলা", "ডুমুরিয়া", "ডোমার", "তানোর", "তারাশ", "তালতলী", "তালা", "তাহিরপুর", "তেঁতুলিয়া", "তেরখাদা", "থানচি", "দশমিনা", "দাকোপ", "দামুড়হুদা", "দিঘলিয়া", "দিনাজপুর সদর", "দিরাই", "দীঘিনালা", "দুপচাঁচিয়া", "দুমকি", "দুর্গাপুর", "দেবহাটা", "দেবীগঞ্জ", "ধর্মপাশা", "ধামইরহাট", "ধুনট", "নওগাঁ সদর", "নগরকান্দা", "নড়াইল সদর", "নড়িয়া", "নন্দীগ্রাম", "নবাবগঞ্জ", "নলছিটি", "নলডাঙ্গা", "নাইক্ষ্যংছড়ি", "নাগেশ্বরী", "নাচোল", "নাজিরপুর", "নাটোর সদর", "নানিয়ারচর", "নিয়ামতপুর", "নেছারাবাদ (স্বরূপকাঠি)", "পঞ্চগড় সদর", "পটুয়াখালী সদর", "পত্নীতলা", "পবা", "পলাশবাড়ী", "পাঁচবিবি", "পাংশা", "পাইকগাছা", "পাটগ্রাম", "পাথরঘাটা", "পানছড়ি", "পার্বতীপুর", "পিরোজপুর সদর", "পীরগঞ্জ", "পীরগাছা", "পুঠিয়া", "পেকুয়া", "পোরশা", "ফকিরহাট", "ফরিদপুর", "ফরিদপুর সদর", "ফুলছড়ি", "ফুলতলা", "ফুলবাড়ী", "বটিয়াঘাটা", "বড়াইগ্রাম", "বদরগঞ্জ", "বদলগাছী", "বরকল", "বরগুনা সদর", "বরিশাল সদর", "বাঁশখালী", "বাউফল", "বাকেরগঞ্জ", "বাগমারা", "বাগাতিপাড়া", "বাগেরহাট সদর", "বাঘা", "বাঘাইছড়ি", "বাঘারপাড়া", "বানারীপাড়া", "বানিয়াচং", "বান্দরবান সদর", "বাবুগঞ্জ", "বামনা", "বালাগঞ্জ", "বালিয়াকান্দি", "বালিয়াডাঙ্গী", "বিরল", "বিরামপুর", "বিলাইছড়ি", "বিশ্বনাথ", "বিশ্বম্ভরপুর", "বীরগঞ্জ", "বেতাগী", "বেলকুচি", "বোচাগঞ্জ", "বোদা", "বোয়ালমারী", "ভাঙ্গা", "ভাঙ্গুড়া", "ভান্ডারিয়া", "ভুরুঙ্গামারী", "ভুল্লী", "ভেদরগঞ্জ", "ভোলাহাট", "মঠবাড়িয়া", "মণিরামপুর", "মধুখালী", "মধ্যনগর", "মহম্মদপুর", "মহাদেবপুর", "মহালছড়ি", "মহেশখালী", "মহেশপুর", "মাগুরা সদর", "মাটিরাঙ্গা", "মাতামুহুরী", "মাদারীপুর সদর", "মানিকছড়ি", "মান্দা", "মির্জাগঞ্জ", "মুকসুদপুর", "মুজিবনগর", "মুলাদী", "মেহেন্দিগঞ্জ", "মেহেরপুর সদর", "মোংলা", "মোকামতলা", "মোরেলগঞ্জ", "মোল্লাহাট", "মোহনপুর", "যশোর সদর", "রাঙ্গাবালী", "রাঙ্গামাটি সদর", "রাজনগর", "রাজবাড়ী সদর", "রাজস্থলী", "রাজাপুর", "রাজারহাট", "রাজিবপুর", "রাজৈর", "রাণীনগর", "রাণীশংকৈল", "রামগড়", "রামপাল", "রামু", "রায়গঞ্জ", "রুমা", "রুহিয়া", "রূপসা", "রোয়াংছড়ি", "রৌমারী", "লংগদু", "লক্ষ্মীছড়ি", "লাখাই", "লামা", "লালপুর", "লালমনিরহাট সদর", "লোহাগাড়া", "শরণখোলা", "শরীয়তপুর সদর", "শান্তিগঞ্জ", "শার্শা", "শালিখা", "শাল্লা", "শিবগঞ্জ", "শিবচর", "শেরপুর", "শৈলকুপা", "শ্যামনগর", "শ্রীপুর", "সদরপুর", "সন্দ্বীপ", "সাঘাটা", "সাতকানিয়া", "সাতক্ষীরা সদর", "সাদুল্লাপুর", "সাপাহার", "সারিয়াকান্দি", "সালথা", "সিংড়া", "সুজানগর", "সুন্দরগঞ্জ", "সোনাতলা", "হরিণাকুন্ডু", "হরিপুর", "হাকিমপুর", "হাতীবান্ধা", "হিজলা"]);

  const DIST_LIST = [
    ["কক্সবাজার", ["cox's bazar", "coxs bazar", "coxsbazar"]], ["কিশোরগঞ্জ", ["kishoreganj", "kishorganj"]],
    ["কুড়িগ্রাম", ["kurigram"]], ["কুমিল্লা", ["cumilla", "comilla"]], ["কুষ্টিয়া", ["kushtia", "kustia"]],
    ["খাগড়াছড়ি", ["khagrachhari", "khagrachari"]], ["খুলনা", ["khulna"]], ["গাইবান্ধা", ["gaibandha", "gaibanda"]],
    ["গাজীপুর", ["gazipur"]], ["গোপালগঞ্জ", ["gopalganj"]], ["চট্টগ্রাম", ["chattogram", "chittagong", "ctg"]],
    ["চাঁদপুর", ["chandpur"]], ["চাঁপাইনবাবগঞ্জ", ["chapainababganj", "chapainawabganj", "chapai nawabganj", "chapainawabgonj"]],
    ["চুয়াডাঙ্গা", ["chuadanga"]], ["জয়পুরহাট", ["joypurhat"]], ["জামালপুর", ["jamalpur"]],
    ["ঝালকাঠি", ["jhalokati", "jhalakathi", "jhalokathi"]], ["ঝিনাইদহ", ["jhenaidah"]], ["টাঙ্গাইল", ["tangail"]],
    ["ঠাকুরগাঁও", ["thakurgaon", "thakurgoan"]], ["ঢাকা", ["dhaka"]], ["দিনাজপুর", ["dinajpur"]],
    ["নওগাঁ", ["naogaon"]], ["নড়াইল", ["narail"]], ["নরসিংদী", ["narsingdi", "narshingdi", "narsinghdi"]],
    ["নাটোর", ["natore"]], ["নারায়ণগঞ্জ", ["narayanganj", "narayangonj"]], ["নীলফামারী", ["nilphamari"]],
    ["নেত্রকোণা", ["netrakona", "netrokona"]], ["নোয়াখালী", ["noakhali"]], ["পঞ্চগড়", ["panchagarh", "panchagar"]],
    ["পটুয়াখালী", ["patuakhali"]], ["পাবনা", ["pabna"]], ["পিরোজপুর", ["pirojpur"]], ["ফরিদপুর", ["faridpur"]],
    ["ফেনী", ["feni"]], ["বগুড়া", ["bogura", "bogra"]], ["বরগুনা", ["barguna"]], ["বরিশাল", ["barishal", "barisal"]],
    ["বাগেরহাট", ["bagerhat"]], ["বান্দরবান", ["bandarban"]], ["ব্রাহ্মণবাড়িয়া", ["brahmanbaria", "b. baria", "brahamanbaria"]],
    ["ভোলা", ["bhola"]], ["ময়মনসিংহ", ["mymensingh"]], ["মাগুরা", ["magura"]], ["মাদারীপুর", ["madaripur"]],
    ["মানিকগঞ্জ", ["manikganj"]], ["মুন্সীগঞ্জ", ["munshiganj"]], ["মেহেরপুর", ["meherpur"]],
    ["মৌলভীবাজার", ["moulvibazar", "maulvibazar", "moulvi bazar"]], ["যশোর", ["jashore", "jessore"]],
    ["রংপুর", ["rangpur"]], ["রাঙ্গামাটি", ["rangamati"]], ["রাজবাড়ী", ["rajbari"]], ["রাজশাহী", ["rajshahi"]],
    ["লক্ষ্মীপুর", ["lakshmipur", "laxmipur"]], ["লালমনিরহাট", ["lalmonirhat"]], ["শরীয়তপুর", ["shariatpur"]],
    ["শেরপুর", ["sherpur"]], ["সাতক্ষীরা", ["satkhira"]], ["সিরাজগঞ্জ", ["sirajganj", "sirajgonj"]],
    ["সিলেট", ["sylhet"]], ["সুনামগঞ্জ", ["sunamganj"]], ["হবিগঞ্জ", ["habiganj"]]
  ];
  const DIVISIONS = new Set(['chattogram', 'barishal', 'রাজশাহী', 'sylhet', 'rajshahi', 'খুলনা', 'রংপুর', 'barisal', 'mymensingh', 'চট্টগ্রাম', 'বরিশাল', 'ঢাকা', 'khulna', 'rangpur', 'dhaka', 'সিলেট', 'chittagong', 'ময়মনসিংহ']);

  const PTS = { CRITICAL: 40, MAJOR: 20, MINOR: 8, INFO: 0 };
  const SEV_RANK = { CRITICAL: 0, MAJOR: 1, MINOR: 2, INFO: 3 };
  const SRC_HH = 'HOUSEHOLD_INFO', SRC_DC = 'DATA_COLLECTION', SRC_NONE = 'NONE';
  const WHO_FIELD = 'মাঠ কর্মকর্তা (সরেজমিন যাচাই)';
  const WHO_SUP = 'সুপারভাইজার (তথ্য সংশোধন)';
  const WHO_BATCH = 'উপজেলা সমাজসেবা অফিসার → মাঠ কর্মকর্তা (সরেজমিন যাচাই)';

  const WALL_BN = { straw: 'খড়/বাঁশ/পলিথিন', mud: 'মাটি', tin: 'টিন', wood: 'কাঠ', brick: 'ইট/সিমেন্ট', mixed: 'মিশ্র' };
  const FLOOR_BN = { mud: 'মাটি', bamboo: 'বাঁশ/চাটাই', wood: 'কাঠ', cement: 'ঢালাই', tiles: 'টাইলস/মোজাইক' };
  const ROOF_BN = { straw: 'খড়/বাঁশ/পলিথিন', tin: 'টিন', tile: 'টালি', brick: 'ইট/সিমেন্ট' };
  const ASSET_BN = {
    computer: 'কম্পিউটার/ল্যাপটপ', car: 'মোটর কার', motorcycle: 'মোটরসাইকেল', tv: 'টেলিভিশন',
    mobile: 'মোবাইল ফোন', camera: 'ক্যামেরা', fridge: 'ফ্রিজ/ওভেন/ওয়াশিং মেশিন', carpet: 'কার্পেট',
    pump: 'সেচ পাম্প', solar: 'সোলার প্যানেল', fan: 'বৈদ্যুতিক পাখা', sofa: 'সোফা সেট',
    bed: 'খাট', dining_table: 'ডাইনিং টেবিল', almirah: 'আলমারি/শোকেস', tiller: 'পাওয়ার টিলার',
    tubewell: 'টিউবওয়েল', boat: 'নৌকা', bicycle: 'সাইকেল', heater: 'হিটার/ইনডাকশন', dish: 'ডিশ সংযোগ'
  };
  const ASSET_PRICE = { computer: 40000, motorcycle: 150000, fridge: 35000, pump: 30000, sofa: 25000, dining_table: 20000, tiller: 150000 };
  const H_ASSETS = ['computer', 'dining_table', 'fridge', 'motorcycle', 'pump', 'sofa', 'tiller'];
  const CONSUMER_DURABLES = ['almirah', 'bed', 'bicycle', 'camera', 'car', 'carpet', 'computer', 'dining_table', 'dish', 'fan', 'fridge', 'heater', 'mobile', 'motorcycle', 'sofa', 'tv'];
  const ASSET_KEYS = ['computer', 'car', 'motorcycle', 'tv', 'mobile', 'camera', 'fridge', 'carpet', 'pump', 'solar', 'fan', 'sofa', 'bed', 'dining_table', 'almirah', 'tiller', 'tubewell', 'boat', 'bicycle', 'heater', 'dish'];
  const URBAN_SET = new Set(['pourashava', 'city', 'upazila_town', 'cantonment']);
  const SALARIED_OCC = new Set(['private_job', 'garment', 'govt_job']);
  const WORK_OCC = new Set(['rickshaw', 'transport', 'garment', 'hotel', 'govt_job', 'business', 'farming', 'private_job', 'day_labor']);
  const LOW_PAY_OCC = new Set(['domestic', 'rickshaw', 'day_labor']);

  // --- Text, Skeleton, SequenceMatcher, Translit & Places ---
  const isNA = s => {
    const t = clean(s).toLowerCase();
    return !t || /^(n\/a|na|none|null|-+|—+|প্রযোজ্য নয়|প্রযোজ্য নয়|উল্লেখ নেই)$/.test(t);
  };
  const parseIntBn = s => { const m = toEn(s).replace(/,/g, '').match(/-?\d+/); return m ? parseInt(m[0], 10) : null; };
  const parseFloatBn = s => { const m = toEn(s).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/); return m ? parseFloat(m[0]) : null; };
  const skel = s => clean(s).toLowerCase()
    .replace(/^(মৃত\.?|মরহুম|মরহুমা|মোঃ|মো:|মোছাঃ|মোসাঃ|মোছা:|মোসা:|মোহাম্মদ|মুহাম্মদ|মোছাম্মৎ|মোসাম্মৎ|শ্রী|শ্রীমতী|md\.?|mst\.?|mrs\.?|mr\.?)\s+/i, '')
    .replace(/[^a-z0-9\u0985-\u09b9\u09dc-\u09df]/g, '');
  const personKey = name => {
    let t = clean(name);
    const rx = /^\s*(মৃত|মৃৃত|মরহুম|মরহুমা|late|মোঃ|মো:|মোহাম্মদ|মুহাম্মদ|মোছাঃ|মোসাঃ|মোছাম্মৎ|মোসাম্মৎ|md\.?|mst\.?)\s*/i;
    for (let i = 0; i < 3; i++) t = t.replace(rx, '');
    const k = skel(t);
    return k.length >= 3 ? k : '';
  };

  const seqRatio = (a, b) => {
    a = String(a || ''); b = String(b || '');
    if (!a && !b) return 1;
    if (!a || !b) return 0;
    const matchCount = (s1, s2) => {
      if (!s1.length || !s2.length) return 0;
      let bestLen = 0, bestI = 0, bestJ = 0;
      const dp = new Int16Array(s2.length + 1);
      for (let i = 1; i <= s1.length; i++) {
        let prev = 0;
        for (let j = 1; j <= s2.length; j++) {
          const cur = dp[j];
          if (s1[i - 1] === s2[j - 1]) {
            dp[j] = prev + 1;
            if (dp[j] > bestLen) { bestLen = dp[j]; bestI = i - bestLen; bestJ = j - bestLen; }
          } else dp[j] = 0;
          prev = cur;
        }
      }
      if (!bestLen) return 0;
      return bestLen + matchCount(s1.slice(0, bestI), s2.slice(0, bestJ)) + matchCount(s1.slice(bestI + bestLen), s2.slice(bestJ + bestLen));
    };
    return (2 * matchCount(a, b)) / (a.length + b.length);
  };

  const TR_BN = {};
  for (const [cls, lts] of Object.entries({ K: 'কখ', G: 'গঘ', C: 'চছজঝযশষস', T: 'টঠতথৎ', D: 'ডঢদধ', N: 'নণঙংঞ', P: 'পফ', B: 'বভ', M: 'ম', R: 'রঋড়ঢ়', L: 'ল', H: 'হঃ' })) {
    for (const ch of lts) TR_BN[ch] = cls;
  }
  const TR_NUKTA = { 'য': '', 'ড': 'R', 'ঢ': 'R' };
  const TR_EN = [['chh', 'C'], ['kh', 'K'], ['gh', 'G'], ['ch', 'C'], ['jh', 'C'], ['sh', 'C'], ['th', 'T'], ['dh', 'D'], ['ph', 'P'], ['bh', 'B'], ['ng', 'N'], ['ck', 'K'], ['x', 'KC'], ['q', 'K'], ['k', 'K'], ['g', 'G'], ['c', 'C'], ['j', 'C'], ['z', 'C'], ['s', 'C'], ['t', 'T'], ['d', 'D'], ['n', 'N'], ['p', 'P'], ['f', 'P'], ['b', 'B'], ['v', 'B'], ['m', 'M'], ['r', 'R'], ['l', 'L'], ['h', 'H']];
  const TR_TITLES_BN = /^\s*(?:মোছাঃ|মোসাঃ|মোছা:|মোসা:|মোঃ|মো:|ডাঃ|ডা:|(?:মোছাম্মৎ|মোসাম্মৎ|মোসাম্মাত|মোছা|মোসা|মোহাম্মদ|মুহাম্মদ|মোহাম্মাদ|মৃত|মৃৃত|মরহুম|মরহুমা|শেখ|সৈয়দ)(?![\u0980-\u09ff]))\s*/;
  const TR_TITLES_EN = /^\s*(mst|mosammat|mosammet|most|md|moh?amm?[aeo]d|muhamm?[ae]d|mohd|late|sk|sheikh|syed|dr|mrs|ms|mr)\b\.?\s*/i;
  const TR_MALE_BN = new Set(['উদ্দীন', 'মিঞা', 'উদ্দিন', 'মিয়া', 'হোসেন', 'হোসাইন']);
  const TR_FEMALE_BN = new Set(['নেছা', 'বেগম', 'খাতুন', 'আখতার', 'নেসা', 'বিবি', 'খানম', 'আক্তার']);
  const TR_MALE_EN = new Set(['mian', 'hossen', 'miya', 'hosen', 'uddin', 'hussain', 'miah', 'uddeen', 'hossain', 'mia']);
  const TR_FEMALE_EN = new Set(['bibi', 'akhtar', 'aktar', 'akter', 'khatoon', 'nesa', 'begum', 'khanom', 'khatun', 'nessa', 'khanam', 'nisa', 'akhter']);
  const trStrip = (t, rx) => { let s = clean(t); for (let i = 0; i < 3; i++) s = s.replace(rx, ''); return s; };
  const trBnClean = name => trStrip(clean(name).replace(/(^|[^\u0980-\u09ff])আ[ঃ:]\s*/g, '$1আব্দুল ').replace(/আু/g, 'আব্দু'), TR_TITLES_BN);
  const bnClasses = (name, stripped = false) => {
    const t = (stripped ? clean(name) : trBnClean(name)).replace(/য়/g, 'য\u09bc');
    const out = [];
    for (let n = 0; n < t.length; n++) {
      const ch = t[n]; let c = null;
      if (n + 1 < t.length && t[n + 1] === '\u09bc' && Object.prototype.hasOwnProperty.call(TR_NUKTA, ch)) c = TR_NUKTA[ch] || null;
      else if (ch === 'য' && n > 0 && t[n - 1] === '\u09cd') continue;
      else c = TR_BN[ch] || null;
      if (c && (!out.length || out[out.length - 1] !== c)) out.push(c);
    }
    return out.join('');
  };
  const enClasses = (name, stripped = false) => {
    const t = (stripped ? clean(name) : trStrip(name, TR_TITLES_EN)).toLowerCase().replace(/[^a-z]/g, '');
    const out = []; let n = 0;
    while (n < t.length) {
      let matched = false;
      for (const [g, c] of TR_EN) {
        if (t.startsWith(g, n)) {
          for (const x of c) { if (!out.length || out[out.length - 1] !== x) out.push(x); }
          n += g.length; matched = true; break;
        }
      }
      if (!matched) n++;
    }
    return out.join('');
  };
  const nameMatch = (bn, en) => {
    const a = bnClasses(bn), b = enClasses(en);
    if (Math.max(a.length, b.length) < 3 || Math.min(a.length, b.length) < 2) return null;
    let s = seqRatio(a, b);
    const pa = trBnClean(bn).split(/[\s.,]+/).filter(w => bnClasses(w, true));
    const pe = trStrip(en, TR_TITLES_EN).split(/[\s.,]+/).filter(w => enClasses(w, true));
    if (pa.length === pe.length && pe.length >= 2) {
      for (let i = 0; i < pa.length; i++) {
        const x = pa[i], y = pe[i].toLowerCase();
        if ((TR_MALE_BN.has(x) && TR_FEMALE_EN.has(y)) || (TR_FEMALE_BN.has(x) && TR_MALE_EN.has(y))) return 0.0;
        const cx = bnClasses(x, true), cy = enClasses(y, true);
        if (Math.min(cx.length, cy.length) >= 2) { const r = seqRatio(cx, cy); if (r < 0.5) s = Math.min(s, r); }
      }
    }
    return s;
  };

  const sameDistrict = (a, b) => !!(a && b && skel(a) === skel(b));
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const findDistricts = (text) => {
    const t = clean(text), low = t.toLowerCase(), hits = [];
    for (const [bn, ens] of DIST_LIST) {
      let idx = t.indexOf(bn);
      while (idx !== -1) { hits.push([idx, bn, bn]); idx = t.indexOf(bn, idx + bn.length); }
      for (const en of ens) {
        const re = new RegExp(`(?<![a-z])${escRe(en)}(?![a-z])`, 'g');
        let m;
        while ((m = re.exec(low)) !== null) hits.push([m.index, bn, t.slice(m.index, m.index + m[0].length)]);
      }
    }
    hits.sort((a, b) => a[0] - b[0]);
    const out = [];
    for (const h of hits) {
      if (out.length && h[0] < out[out.length - 1][0] + out[out.length - 1][2].length && h[2].length <= out[out.length - 1][2].length) continue;
      out.push(h);
    }
    return out;
  };
  const addressDistrict = (text) => {
    let hits = findDistricts(text);
    if (!hits.length) return null;
    if (hits.length >= 2) {
      const toks = clean(text).split(/[,،]/);
      const lastTok = (toks[toks.length - 1] || '').trim().toLowerCase().replace(/^[\s.-]+|[\s.-]+$/g, '');
      const lastHit = hits[hits.length - 1][2].toLowerCase();
      if (DIVISIONS.has(lastHit) && lastHit === lastTok) hits = hits.slice(0, -1);
    }
    return hits[hits.length - 1][1];
  };
  const branchDistrict = (branch) => {
    const b = clean(branch);
    if (b.includes('-')) {
      const hits = findDistricts(b.slice(b.lastIndexOf('-') + 1));
      if (hits.length) return hits[hits.length - 1][1];
    }
    const hits = findDistricts(b);
    return hits.length === 1 ? hits[0][1] : null;
  };

  const BN_MONTHS = { 'জানু': 1, 'ফেব্রু': 2, 'মার্চ': 3, 'মাচ': 3, 'এপ্রিল': 4, 'মে': 5, 'জুন': 6, 'জুলাই': 7, 'আগস্ট': 8, 'আগষ্ট': 8, 'সেপ্টে': 9, 'অক্টো': 10, 'নভে': 11, 'ডিসে': 12, 'jan': 1, 'feb': 2, 'mar': 3, 'apr': 4, 'may': 5, 'jun': 6, 'jul': 7, 'aug': 8, 'sep': 9, 'oct': 10, 'nov': 11, 'dec': 12 };
  const parseDate = s => {
    const t = toEn(clean(s));
    if (!t) return { d: null, imp: false };
    let y, m, day;
    let mm = t.match(/(\d{4})[-\/\.](\d{1,2})[-\/\.](\d{1,2})/);
    if (mm) { y = +mm[1]; m = +mm[2]; day = +mm[3]; }
    else {
      mm = t.match(/(\d{1,2})[-\/\.](\d{1,2})[-\/\.](\d{4})/);
      if (mm) { day = +mm[1]; m = +mm[2]; y = +mm[3]; }
      else {
        for (const [k, v] of Object.entries(BN_MONTHS)) {
          if (t.toLowerCase().includes(k)) {
            const nums = t.match(/\d+/g) || [];
            if (nums.length >= 2) {
              const yr = nums.find(x => x.length === 4), dy = nums.find(x => x.length <= 2);
              if (yr && dy) { y = +yr; m = v; day = +dy; break; }
            }
          }
        }
      }
    }
    if (!y || !m || !day) return { d: null, imp: false };
    const dt = new Date(y, m - 1, day);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== day) return { d: null, imp: true };
    return { d: dt, imp: false, y, m, day };
  };
  const parseDateTime = s => {
    const t = toEn(clean(s));
    const p = parseDate(t);
    if (!p.d) return null;
    const tm = t.match(/(\d{1,2}):(\d{2})\s*(am|pm|এএম|পিএম)?/i);
    if (tm) {
      let h = +tm[1], mi = +tm[2], ap = (tm[3] || '').toLowerCase();
      if ((ap === 'pm' || ap === 'পিএম') && h < 12) h += 12;
      if ((ap === 'am' || ap === 'এএম') && h === 12) h = 0;
      p.d.setHours(h, mi, 0, 0);
    }
    return p.d;
  };
  const ageOn = (dob, ref) => {
    if (!dob || !ref) return null;
    let a = ref.getFullYear() - dob.getFullYear();
    if (ref.getMonth() < dob.getMonth() || (ref.getMonth() === dob.getMonth() && ref.getDate() < dob.getDate())) a--;
    return a;
  };
  const phoneProblem = p => {
    let n = toEn(p).replace(/\D/g, '');
    if (!n) return false;
    if (n.startsWith('880')) n = n.slice(2);
    if (!/^01[3-9]\d{8}$/.test(n)) return true;
    const tail = n.slice(3);
    if (new Set(tail).size === 1) return true;
    if ('0123456789'.includes(tail) || '9876543210'.includes(tail)) return true;
    return new Set(n.slice(2)).size <= 2;
  };
  const isPlaceholder = v => {
    const t = clean(v);
    if (!t || isNA(t)) return false;
    if (/^(test|testing|abc|abcd|xyz|asdf|qwerty|demo|sample|name|nam|na|none|nil|x+|ক+|খ+|অ+|[.\-_/,\s]+|\d+)$/i.test(t)) return true;
    return skel(t).length === 0 && !/[A-Za-z]{2}/.test(t);
  };
  const titleGender = s => {
    const t = clean(s);
    if (!t) return null;
    if (/^\s*(মোছাঃ|মোসাঃ|মোছা:|মোসা:|মোছাম্মৎ|মোসাম্মৎ|মোসাম্মাত|মিসেস|mst(?:\.|\b)|mosammat|mrs(?:\.|\b))/i.test(t)) return 'F';
    if (/^\s*(মোঃ|মো:|মোহাম্মদ|মুহাম্মদ|মোহাম্মাদ|md(?:\.|\b)|mohammad|mohammed|muhammad)/i.test(t)) return 'M';
    return null;
  };
  const eduYears = s => {
    const t = clean(s);
    if (!t || /প্রযোজ্য/.test(t)) return null;
    if (/স্নাতকোত্তর|মাস্টার্স|কামিল|পিএইচডি|দাওরা/.test(t)) return 16;
    if (/স্নাতক|অনার্স|ডিগ্রি|ফাজিল|বিএসসি|বিএ|বিবিএ/.test(t)) return 14;
    if (/এইচএসসি|আলিম|উচ্চ মাধ্যমিক|ডিপ্লোমা/.test(t)) return 12;
    if (/এসএসসি|দাখিল|মাধ্যমিক/.test(t)) return 10;
    if (/প্লে|নার্সারি|কেজি|প্রাক/.test(t)) return 0;
    const m = toEn(t).match(/\d+/);
    if (m) { const n = +m[0]; return /শিক্ষার্থী/.test(t) ? Math.max(0, n - 1) : n; }
    if (/পঞ্চম|প্রাথমিক/.test(t)) return 5;
    if (/অষ্টম|জেএসসি/.test(t)) return 8;
    return null;
  };
  const parseAgeBand = raw => {
    const t = clean(raw);
    if (!t || isNA(t)) return null;
    const nums = (toEn(t).match(/\d+/g) || []).map(Number);
    if (nums.length >= 2) return [nums[0], nums[1]];
    if (nums.length === 1) return /উপর|উপের|ঊর্ধ্ব|বেশি|বশী/.test(t) ? [nums[0], 200] : [0, nums[0]];
    return null;
  };
  const mapOcc = s => {
    const t = clean(s);
    if (!t || isNA(t)) return null;
    if (/সরকারি চাকরি/.test(t)) return 'govt_job';
    if (/বেসরকারি চাকরি/.test(t)) return 'private_job';
    if (/গার্মেন্টস/.test(t)) return 'garment';
    if (/দিনমজুর/.test(t)) return 'day_labor';
    if (/রিকশা|ভ্যান/.test(t)) return 'rickshaw';
    if (/পরিবহন/.test(t)) return 'transport';
    if (/হোটেল|রেস্টুরেন্ট/.test(t)) return 'hotel';
    if (/গৃহকর্মী/.test(t)) return 'domestic';
    if (/কৃষি|কৃষক|চাষ/.test(t)) return 'farming';
    if (/ব্যবসা/.test(t)) return 'business';
    if (/ছাত্র|ছাত্রী|শিক্ষার্থী/.test(t)) return 'student';
    if (/শিক্ষানবিশ/.test(t)) return 'trainee';
    if (/বেকার|কর্মহীন/.test(t)) return 'unemployed';
    if (/অবসরপ্রাপ্ত|পেনশন/.test(t)) return 'retired';
    if (/বয়স্ক|বয়স্ক|অক্ষম|অসুস্থ/.test(t)) return 'elderly';
    if (/গৃহিণী|গৃহিনী/.test(t)) return 'housewife';
    if (/অন্যান্য/.test(t)) return 'other';
    return null;
  };
  const mapRel = s => {
    const r = clean(s);
    if (!r || isNA(r)) return '';
    if (/^(ী|্রী)$/.test(r) || /স্বামী|স্ত্রী|spouse|husband|wife/i.test(r)) return 'spouse';
    if (/নিজ|আবেদনকারী|প্রধান|self|head/i.test(r)) return 'self';
    if (/পুত্রবধূ|জামাতা|ছেলের বউ|ছেলের বৌ|child_in_law/i.test(r)) return 'child_in_law';
    if (/ভাতিজা|ভাতিজি|ভাগ্নে|ভাগ্নি|sibling_child/i.test(r)) return 'sibling_child';
    if (/নাতি|নাতনি|নাতিন|নাতনী|grandchild/i.test(r)) return 'grandchild';
    if (/দাদা|দাদী|দাদি|নানা|নানী|নানি|grandparent/i.test(r)) return 'grandparent';
    if (/শ্বশুর|শাশুড়ি|শ্বাশুড়ি|parent_in_law/i.test(r)) return 'parent_in_law';
    if (/দেবর|ননদ|শ্যালক|শ্যালিকা|ভাবী|দুলাভাই|sibling_in_law/i.test(r)) return 'sibling_in_law';
    if (/গৃহকর্মী|domestic/i.test(r)) return 'domestic_worker';
    if (/কন্যা|পুত্র|ছেলে|মেয়ে|মেয়ে|সন্তান|child|son|daughter/i.test(r)) return 'child';
    if (/পিতা|মাতা|বাবা|মা|parent|father|mother/i.test(r)) return 'parent';
    if (/ভাই|বোন|sibling/i.test(r)) return 'sibling';
    return 'other';
  };
  const mapMarital = s => {
    const m = clean(s);
    if (!m || isNA(m)) return '';
    if (/অবিবাহিত|single/i.test(m)) return 'single';
    if (/বিধবা|বিপত্নীক|widow/i.test(m)) return 'widowed';
    if (/তালাক|divorce/i.test(m)) return 'divorced';
    if (/বিচ্ছিন্ন|পরিত্যক্তা|নিগৃহীতা|পৃথক|separat/i.test(m)) return 'separated';
    if (/বিবাহিত|married/i.test(m)) return 'married';
    return '';
  };
  const mapYesNo = s => {
    if (typeof s === 'boolean') return s;
    const t = clean(s);
    if (!t || isNA(t)) return null;
    if (/^(1|true|yes|হ্যাঁ|হাঁ|হা|হ্যা)$/i.test(t) || t.startsWith('হ্য')) return true;
    if (/^(0|false|no|না|নাই)$/i.test(t)) return false;
    return null;
  };
  const mapHealth = s => {
    const t = clean(s);
    if (!t || isNA(t)) return '';
    if (/সম্পূর্ণ অক্ষম|^অক্ষম$/.test(t)) return 'incapable';
    if (/আংশিক/.test(t)) return 'partial';
    if (/প্রতিবন্ধী/.test(t)) return 'disabled';
    if (/কর্মক্ষম/.test(t)) return 'capable';
    return '';
  };
  const mapLocation = s => {
    const l = clean(s);
    if (!l) return '';
    if (/সিটি কর্পোরেশন|সিটি|city/i.test(l)) return 'city';
    if (/পৌরসভা|pourashava|municipality/i.test(l)) return 'pourashava';
    if (/উপজেলা শহর|কেন্দ্রীয় উপজেলা|upazila.*town/i.test(l)) return 'upazila_town';
    if (/ক্যান্টনমেন্ট|সেনানিবাস|cantonment/i.test(l)) return 'cantonment';
    if (/ইউনিয়ন|ইউনিয়ন|পল্লী|গ্রাম|union|rural/i.test(l)) return 'rural';
    return '';
  };
  const simpleHash = s => {
    if (!s) return '';
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
  };

  // --- Preview Audit Engine (Zero Extra Network Requests!) ---
  const runPreviewAudit = async () => {
    if (window.__KN_RUNNING__) return;
    window.__KN_RUNNING__ = true;
    STATE.mode = 'audit';
    try {
      const box = ensurePanel();
      STATE.currentPillText = 'যাচাই হচ্ছে...';
      box.innerHTML = `
<div id="kn-min-pill" style="display:${prefs.minimized ? 'flex' : 'none'};align-items:center;gap:7px;background:linear-gradient(135deg,#1b4372,#2563eb);color:#fff;padding:8px 12px;border-radius:12px;cursor:pointer;user-select:none;font-weight:700;font-size:12px">
<span>🛡️ খানা নিরীক্ষা</span><span style="font-size:11px">⏳ যাচাই...</span><span>▲</span>
</div>
<div id="kn-full-wrap" style="display:${prefs.minimized ? 'none' : 'block'}">
<div id="kn-drag-hdr" style="background:linear-gradient(135deg,#1b4372,#2563eb);color:#fff;padding:9px 11px;display:flex;justify-content:space-between;align-items:center;cursor:move;user-select:none">
<div style="font-weight:700">🛡️ খানা নিরীক্ষা v1.22</div>
<button id="kn-min-btn" style="background:rgba(255,255,255,.22);color:#fff;border:1px solid rgba(255,255,255,.4);padding:2px 9px;border-radius:7px;font-weight:700;cursor:pointer">—</button>
</div>
<div style="padding:18px;text-align:center;color:#334155">⏳ <b>তথ্য যাচাই চলছে...</b><br><span style="font-size:11.5px;color:#64748b">লোকাল মেমোরি ও ট্যাব পড়া হচ্ছে (অতিরিক্ত সার্ভার কল নেই)</span></div>
</div>`;
      bindCommonControls(box);

      const raw = {};
      const members = [];
      for (let w = 0; w < 22; w++) {
        if (!isPreviewPath()) return;
        const tLen = document.querySelectorAll('[role="tab"],.nav-link,.v-tab,.el-tabs__item,.ant-tabs-tab').length;
        if (tLen >= 4 && /যাচাইকরণ ধরন|জাতীয় পরিচিতি|সম্পূর্ণ নাম/.test(document.body?.innerText || '')) break;
        await wait(250);
      }

      const tabBtns = [...document.querySelectorAll('[role="tab"],.nav-link,.v-tab,.el-tabs__item,.ant-tabs-tab')].filter(el => /যাচাই|ব্যক্তিগত|যোগাযোগ|প্রোগ্রাম|ব্যাংক|যোগ্যতা|পারিবারিক|অর্থ|অতিরিক্ত|সম্মতি/.test(el.innerText || ''));
      const activeTab = tabBtns.find(b => b.classList.contains('active') || b.classList.contains('v-tab--active') || b.getAttribute('aria-selected') === 'true') || tabBtns[0];
      const hdrText = document.body.innerText || '';
      const idMatch = location.pathname.match(/\/preview\/(\d+)/i);
      raw._url_id = idMatch ? idMatch[1] : '';
      const appIdM = hdrText.match(/ID\s*([০-৯0-9]{6,})/i);
      raw.app_id = appIdM ? toEn(appIdM[1]) : raw._url_id;
      const dtM = hdrText.match(/([০-৯0-9]{4}-[০-৯0-9]{2}-[০-৯0-9]{2}\s+[০-৯0-9]{1,2}:[০-৯0-9]{2}\s*(?:এএম|পিএম|AM|PM)?)/i);
      raw.app_dt_raw = dtM ? dtM[1] : '';
      const headings = [...document.querySelectorAll('h1,h2,h3,h4,.applicant-name,.name')].map(e => clean(e.innerText)).filter(Boolean);
      for (const h of headings) {
        if (!raw.name_en && /^[A-Za-z.\-\s]{3,}$/.test(h)) raw.name_en = h;
        if (!raw.name_bn && /[\u0980-\u09ff]{2,}/.test(h) && !/যাচাই|তথ্য|ফ্যামিলি|আবেদন|ডাউনলোড|পূর্ববর্তী/.test(h)) raw.name_bn = h;
      }

      const scrapeCurrentTab = (tabName) => {
        const root = document.querySelector('.v-window-item--active,.tab-pane.active,.tab-content,[role="tabpanel"]') || document.body;
        const els = [...root.querySelectorAll('div,li,tr,dl')];
        for (const el of els) {
          if (el.closest && el.closest('#kn-audit-panel,#kn-toast')) continue;
          if (el.tagName === 'TR') {
            const cells = [...el.querySelectorAll('th,td')].map(c => clean(c.innerText));
            if (cells.length === 2 && cells[0] && cells[1] && cells[0].length < 95) {
              if (!raw[cells[0]]) raw[cells[0]] = cells[1];
              else if (cells[0] === 'জেলা' && raw[cells[0]] !== cells[1] && !raw._perm_district) raw._perm_district = cells[1];
            }
          } else if (el.children.length === 2) {
            const k = clean(el.children[0].innerText), v = clean(el.children[1].innerText);
            if (k && v && k.length < 110 && v.length < 350 && !k.includes('\n') && el.children[0].children.length <= 2) {
              if (!raw[k]) raw[k] = v;
              else if (k === 'জেলা' && raw[k] !== v && !raw._perm_district) raw._perm_district = v;
            }
          }
        }
        if (/পারিবারিক|সদস্য/.test(tabName) && !members.length) {
          const tables = [...root.querySelectorAll('table')];
          for (const tb of tables) {
            const hdrs = [...tb.querySelectorAll('thead th,tr:first-child th')].map(h => clean(h.innerText));
            if (hdrs.length >= 3 && /নাম/.test(hdrs.join(' ')) && /সম্পর্ক|বয়স|বয়স|পেশা|লিঙ্গ|আয়|আয়/.test(hdrs.join(' '))) {
              [...tb.querySelectorAll('tbody tr')].forEach(tr => {
                const cols = [...tr.querySelectorAll('td')].map(td => clean(td.innerText));
                if (cols.length >= 3 && cols.some(Boolean)) {
                  const obj = { _line: members.length + 1, _raw: cols.join(' | ') };
                  hdrs.forEach((h, i) => { if (h) obj[h] = cols[i] || ''; });
                  members.push(obj);
                }
              });
              if (members.length) break;
            }
          }
        }
      };

      // Local-only client-side Vuetify tab scrape (0 server requests)
      for (const btn of tabBtns) {
        try { btn.click(); } catch (e) {}
        await wait(80);
        scrapeCurrentTab(clean(btn.innerText));
      }
      if (activeTab) { try { activeTab.click(); } catch (e) {} }

      // Read Preview Vue 2 Memory ONLY (zero fetch() calls!)
      let vueData = null, vueMembers = null;
      walkVue(vm => {
        const d = vm.$data;
        if (d && d.data && typeof d.data === 'object' && Array.isArray(d.family_members)) {
          vueData = d.data; vueMembers = d.family_members; return true;
        }
        if (d && d.data && typeof d.data === 'object' && Array.isArray(d.data.family_members)) {
          vueData = d.data; vueMembers = d.data.family_members; return true;
        }
        return false;
      });
      if (!vueMembers && vueData && Array.isArray(vueData.family_members)) vueMembers = vueData.family_members;

      const getF = (...pats) => {
        const entries = Object.entries(raw);
        for (const p of pats) {
          const re = p instanceof RegExp ? p : new RegExp(p, 'i');
          for (const [k, v] of entries) { if (re.test(k) && !isNA(v)) return v; }
        }
        return '';
      };
      const getM = (m, ...pats) => {
        const entries = Object.entries(m);
        for (const p of pats) {
          const re = p instanceof RegExp ? p : new RegExp(p, 'i');
          for (const [k, v] of entries) { if (re.test(k) && !isNA(v)) return v; }
        }
        return '';
      };
      const vObjName = o => !o ? '' : (typeof o === 'string' ? o : (o.name_bn || o.name_en || o.title_bn || o.label || ''));

      const refDate = parseDateTime(raw.app_dt_raw || (vueData && vueData.created_at)) || new Date();
      const accTypeRaw = getF(/অ্যাকাউন্ট ধরন|হিসাবের ধরন|পেমেন্ট মাধ্যম/) || vObjName(vueData?.account_type);
      const bankNameRaw = getF(/ব্যাংকের নাম|এমএফএস.*নাম/) || vObjName(vueData?.bank) || vueData?.bank_name || vObjName(vueData?.mfs) || vueData?.mfs_name || '';
      const isMfsAcc = /বিকাশ|নগদ|রকেট|উপায়|উপায়|MFS|মোবাইল ব্যাংকিং/i.test(accTypeRaw + ' ' + bankNameRaw);
      const rawAccNo = toEn(getF(/হিসাব নম্বর|একাউন্ট নম্বর|অ্যাকাউন্ট নম্বর/) || vueData?.account_number || '').replace(/\D/g, '');
      const rawMfsNo = toEn(getF(/এমএফএস নম্বর|MFS.*নম্বর/i)).replace(/\D/g, '') || (isMfsAcc ? rawAccNo : '');

      const permDistFromVue = vueData?.permanent_location?.parent?.parent?.name_bn || vueData?.permanent_location?.district?.name_bn || '';
      const locRaw = getF(/খানাটি বা বাসস্থানটি কোথায় অবস্থিত|খানার অবস্থান|এলাকার ধরন/) || vObjName(vueData?.location_type);

      const rec = {
        app_id: raw.app_id || String(vueData?.application_id || vueData?.id || raw._url_id || ''),
        app_dt_raw: raw.app_dt_raw || String(vueData?.created_at || ''),
        name_bn: raw.name_bn || vueData?.name_bn || getF(/সম্পূর্ণ নাম \(বাংলা\)|আবেদনকারীর নাম/),
        name_en: raw.name_en || vueData?.name_en || getF(/সম্পূর্ণ নাম \(ইংরেজি\)/),
        gender: (() => {
          const g = getF(/^লিঙ্গ|আবেদনকারীর লিঙ্গ/);
          if (/নারী|মহিলা|female/i.test(g)) return 'F';
          if (/পুরুষ|male/i.test(g)) return 'M';
          if (/হিজড়া|হিজড়া|তৃতীয়/.test(g)) return 'H';
          return vueData?.gender_id === 2 ? 'F' : (vueData?.gender_id === 1 ? 'M' : '');
        })(),
        nid: toEn(getF(/জাতীয় পরিচিতি|জাতীয় পরিচিতি|এনআইডি|পরিচয়পত্র|পরিচয়পত্র|NID/i) || vueData?.verification_number || '').replace(/\D/g, ''),
        id_type: /জন্ম/.test(getF(/যাচাইকরণ ধরন|পরিচয়পত্রের ধরন/)) || vueData?.verification_type === 2 ? 'BRN' : 'NID',
        dob_raw: getF(/জন্ম\s*তারিখ/) || vueData?.date_of_birth || '',
        age_field: parseIntBn(getF(/^বয়স|^বয়স|আবেদনকারীর বয়স/)) ?? (vueData?.age != null ? parseIntBn(vueData.age) : null),
        marital: mapMarital(getF(/বৈবাহিক অবস্থা/) || vObjName(vueData?.marital_status)),
        marital_raw: getF(/বৈবাহিক অবস্থা/) || vObjName(vueData?.marital_status),
        mobile: toEn(getF(/মোবাইল নম্বর|ফোন নম্বর/) || vueData?.mobile || '').replace(/\D/g, ''),
        father_bn: getF(/পিতার নাম \(বাংলা\)|পিতার নাম/) || vueData?.father_name_bn || '',
        father_en: getF(/পিতার নাম \(ইংরেজি\)/) || vueData?.father_name_en || '',
        mother_bn: getF(/মাতার নাম \(বাংলা\)|মাতার নাম/) || vueData?.mother_name_bn || '',
        mother_en: getF(/মাতার নাম \(ইংরেজি\)/) || vueData?.mother_name_en || '',
        division: getF(/^বিভাগ|বর্তমান বিভাগ/),
        district: getF(/^জেলা|বর্তমান জেলা/),
        perm_district: getF(/স্থায়ী জেলা|স্থায়ী জেলা/) || raw._perm_district || permDistFromVue || '',
        upazila: getF(/উপজেলা|থানা/),
        union: getF(/ইউনিয়ন|ইউনিয়ন|পৌরসভা/),
        ward: getF(/ওয়ার্ড|ওয়ার্ড/),
        address: getF(/গ্রাম\/বাড়ি|গ্রাম\/বাড়ি|বর্তমান ঠিকানা|গ্রাম.*মহল্লা|বাড়ি.*রাস্তা|রোড নং/) || vueData?.current_address || vueData?.address || '',
        account_type: accTypeRaw,
        bank_name: bankNameRaw,
        branch_name: getF(/ব্যাংক শাখার নাম|শাখার নাম|ব্যাংক শাখা/) || vObjName(vueData?.branch) || vueData?.branch_name || '',
        account_name: getF(/হিসাবের নাম|হিসাবধারীর নাম/) || vueData?.account_name || '',
        account_no: isMfsAcc ? '' : rawAccNo,
        mfs_number: rawMfsNo,
        nominee_name_bn: getF(/নমিনির নাম \(বাংলা\)|নমিনির নাম/) || vueData?.nominee_bn || '',
        nominee_name_en: getF(/নমিনির নাম \(ইংরেজি\)/) || vueData?.nominee_en || '',
        nominee_rel: mapRel(getF(/নমিনির.*সম্পর্ক/) || vObjName(vueData?.get_nominee_relationship)),
        nominee_rel_raw: getF(/নমিনির.*সম্পর্ক/) || vObjName(vueData?.get_nominee_relationship),
        nominee_id: toEn(getF(/নমিনির.*(এনআইডি|পরিচিতি|নিবন্ধন|নম্বর)/) || vueData?.nominee_verification_number || '').replace(/\D/g, ''),
        nominee_dob: parseDate(getF(/নমিনির.*জন্ম\s*তারিখ/) || vueData?.nominee_date_of_birth || ''),
        nominee_addr: getF(/নমিনির.*ঠিকানা/) || vueData?.nominee_address || '',
        wall: (() => { const w = getF(/দেয়াল|দেয়াল/); if (/মিশ্র/.test(w)) return 'mixed'; if (/ইট|সিমেন্ট|পাকা/.test(w)) return 'brick'; if (/খড়|খড়|বাঁশ|পলিথিন|প্লাস্টিক|ছন/.test(w)) return 'straw'; if (/মাটি/.test(w)) return 'mud'; if (/টিন/.test(w)) return 'tin'; if (/কাঠ/.test(w)) return 'wood'; return ''; })(),
        roof: (() => { const r = getF(/ছাদ/); if (/ঢালাই|ইট|সিমেন্ট|পাকা/.test(r)) return 'brick'; if (/টিন/.test(r)) return 'tin'; if (/খড়|খড়|ছন|বাঁশ|পলিথিন/.test(r)) return 'straw'; if (/টালি|ট্যালী/.test(r)) return 'tile'; return ''; })(),
        floor: (() => { const f = getF(/মেঝে/); if (/টাইলস|মোজাইক/.test(f)) return 'tiles'; if (/সিমেন্ট|ঢালাই|পাকা|কংক্রিট/.test(f)) return 'cement'; if (/মাটি/.test(f)) return 'mud'; if (/বাঁশ|চাটাই|গুঁড়ি/.test(f)) return 'bamboo'; if (/কাঠ/.test(f)) return 'wood'; return ''; })(),
        toilet: (() => { const t = getF(/টয়লেট|টয়লেট|পায়খানা|পায়খানা|স্যানিটেশন|ল্যাট্রিন/); if (/কোনোটিই নেই|টয়লেট নেই|খোলা জায়গা/.test(t)) return 'none'; if (/অনুন্নত|কাঁচা|খোলা|ঝুলন্ত|গর্ত/.test(t)) return 'unimproved'; if (/পাকা|স্যানিটারি|ফ্লাশ|উন্নত|স্ল্যাব/.test(t)) return 'improved'; return ''; })(),
        water: (() => { const w = getF(/খাবার পানি|পানির উৎস/); if (/সাপ্লাই|ট্যাপ|পাইপ/.test(w)) return 'supply'; if (/টিউবওয়েল|নলকূপ/.test(w)) return 'tubewell'; if (/পুকুর|নদী|খাল|লেক/.test(w)) return 'pond_river'; return w; })(),
        electricity: (() => { const e = getF(/বিদ্যুৎ|বিদ্যুতের উৎস/); if (/সোলার|সৌর/.test(e)) return 'solar'; if (/নেই|নাই|^না$/.test(e)) return 'none'; if (/জাতীয়|জাতীয়|গ্রিড|পল্লী|পিডিবি|ডেসকো|নেসকো|হ্যাঁ/.test(e)) return 'grid'; return ''; })(),
        fuel: (() => { const f = getF(/রান্নার.*জ্বালানি|জ্বালানি/); if (/সাপ্লাই|পাইপলাইন|প্রাকৃতিক গ্যাস/.test(f)) return 'supply_gas'; if (/এলপিজি|সিলিন্ডার|LPG/i.test(f)) return 'lpg'; if (/বিদ্যুৎ|ইলেকট্রিক|ইনডাকশন/.test(f)) return 'electric'; if (/খড়|পাতা|তুষ/.test(f)) return 'straw'; if (/কাঠ|খড়ি|লাকড়ি/.test(f)) return 'wood'; if (/গোবর|কয়লা|চারকোল/.test(f)) return 'dung'; return f; })(),
        tenure: (() => { const t = getF(/মালিকানা|বাসস্থানের ধরন/); if (/সাবলেট/.test(t)) return 'sublet'; if (/বিনা ভাড়া/.test(t)) return 'rent_free'; if (/ভাড়া/.test(t)) return 'rent'; if (/খাস|আশ্রয়ন|অন্যের/.test(t)) return 'khas_other'; if (/নিজ/.test(t)) return 'own'; return ''; })(),
        location: mapLocation(locRaw),
        lpg_kg: parseFloatBn(getF(/এলপিজি.*ব্যবহার|মাসিক.*এলপিজি/)),
        rooms: parseIntBn(getF(/মোট রুম|মোট কক্ষ|কক্ষের সংখ্যা|কক্ষ সংখ্যা/)),
        dining: mapYesNo(getF(/পৃথক খাবার ঘর|খাবার ঘর/)),
        kitchen: mapYesNo(getF(/পৃথক রান্নাঘর|রান্নাঘর/)),
        hh_size: parseIntBn(getF(/খানার.*সদস্য সংখ্যা|মোট সদস্য/)) ?? (vueData?.no_of_family_members != null ? parseIntBn(vueData.no_of_family_members) : null),
        family_size_hdr: parseIntBn(getF(/পরিবারের সদস্য সংখ্যা/)),
        children: parseIntBn(getF(/শিশুর সংখ্যা|শিশু সংখ্যা/)),
        head_age_band: parseAgeBand(getF(/খানার প্রধানের বয়স|খানা প্রধানের বয়স|প্রধানের বয়স/)),
        head_edu: getF(/খানা প্রধানের শিক্ষা/),
        spouse_edu: getF(/স্বামীর শিক্ষা|স্বামী.*স্ত্রী.*শিক্ষা/),
        abroad: ((parseIntBn(getF(/বিদেশে.*পুরুষ/)) || 0) + (parseIntBn(getF(/বিদেশে.*মহিলা|বিদেশে.*নারী/)) || 0) + (parseIntBn(getF(/বিদেশে.*হিজড়া|বিদেশে.*হিজড়া/)) || 0)) || (parseIntBn(getF(/বিদেশে.*সদস্য|প্রবাসী.*সংখ্যা/)) || 0) || (mapYesNo(getF(/বিদেশে.*থাকে|প্রবাসী/)) ? 1 : 0),
        remittance: mapYesNo(getF(/রেমিট্যান্স|বিদেশ.*অর্থ|বিদেশে অবস্থানরত.*অর্থ/)),
        laborer: (() => { const l = getF(/শ্রমিক|দিনমজুর/); if (/নেই|নই|^না$/.test(l)) return 'none'; if (/উভয়/.test(l)) return 'both'; if (/অকৃষি/.test(l)) return 'nonagri'; if (/কৃষি/.test(l)) return 'agri'; return ''; })(),
        land: (() => {
          const l = getF(/জমির পরিমাণ|মোট জমি/);
          if (!l) return '';
          const nums = (toEn(l).match(/\d+(?:\.\d+)?/g) || []).map(Number);
          if (/নেই|নই|জমি নেই/.test(l) && (!nums.length || Math.max(...nums) === 0)) return 'none';
          if (nums.length && Math.max(...nums) === 0) return 'none';
          if (nums.length && Math.max(...nums) > 0.5 && (nums.length > 1 || !/কম|নিচে|নীচে/.test(l))) return 'gt050';
          if (nums.length && Math.max(...nums) <= 0.5 && /কম|নিচে|নীচে|পর্যন্ত/.test(l)) return 'le050';
          return 'has';
        })(),
        assets_raw: getF(/পরিসম্পদ|সম্পদের তালিকা|আসবাবপত্র|ইলেকট্রনিক/),
        money_total: parseIntBn(getF(/অর্থ ব্যবহারের মোট|মোট.*টাকা|মোট খরচ/)),
        money_items: Object.entries(raw).filter(([k, v]) => /খাদ্য|স্বাস্থ্য|শিক্ষা|ব্যবসা|সঞ্চয়|সঞ্চয়|ঋণ|অন্যান্য খাত|বাসস্থান/.test(k) && !/মোট/.test(k) && parseIntBn(v) !== null).map(([k, v]) => [k, parseIntBn(v)]),
        dup_msg: clean(vueData?.duplicate_message || ''),
        members: []
      };
      rec.dob = parseDate(rec.dob_raw);
      rec.age = rec.age_field ?? (rec.dob.d ? ageOn(rec.dob.d, refDate) : null);
      rec.money_sum = rec.money_items.reduce((s, [, a]) => s + (a || 0), 0);
      rec.assets_blank = isNA(rec.assets_raw);

      const assetSet = new Set();
      const ar = rec.assets_raw;
      if (/ফ্রিজ|রেফ্রিজারেটর|ওভেন|ওয়াশিং|ওয়াশিং/.test(ar)) assetSet.add('fridge');
      if (/টিভি|টেলিভিশন/.test(ar)) assetSet.add('tv');
      if (/ফ্যান|পাখা/.test(ar)) assetSet.add('fan');
      if (/কম্পিউটার|ল্যাপটপ/.test(ar)) assetSet.add('computer');
      if (/মোটর\s*সাইকেল/.test(ar)) assetSet.add('motorcycle');
      if (/সেচ পাম্প|পাওয়ার পাম্প|পাওয়ার পাম্প/.test(ar)) assetSet.add('pump');
      if (/পাওয়ার টিলার|পাওয়ার টিলার|টিলার|ট্রাক্টর/.test(ar)) assetSet.add('tiller');
      if (/সোফা/.test(ar)) assetSet.add('sofa');
      if (/ডাইনিং|খাবার টেবিল/.test(ar)) assetSet.add('dining_table');
      if (/হিটার|ইনডাকশন/.test(ar)) assetSet.add('heater');
      if (/মোবাইল|ফোন/.test(ar)) assetSet.add('mobile');
      if (/খাট|পালঙ্ক/.test(ar)) assetSet.add('bed');
      if (/কার্পেট/.test(ar)) assetSet.add('carpet');
      if (/আলমারি|ওয়ারড্রব|ওয়ারড্রব|শোকেস|ড্রেসিং/.test(ar)) assetSet.add('almirah');
      if (/ডিশ|ভিসিআর|ভিসিপি|কেবল/.test(ar)) assetSet.add('dish');
      if (/সাইকেল|বাইসাইকেল/.test(ar) && !/মোটর\s*সাইকেল/.test(ar.replace(/বাইসাইকেল/g, ''))) assetSet.add('bicycle');
      if (/বাইসাইকেল|সাইকেল\/রিকশা/.test(ar)) assetSet.add('bicycle');
      if (/মোটর কার|প্রাইভেট কার|সেডান|মাইক্রো|SUV|জিপ|গাড়ী|গাড়ী|গাড়ি|গাড়ি/.test(ar)) assetSet.add('car');
      if (/ক্যামেরা/.test(ar)) assetSet.add('camera');
      if (/সোলার প্যানেল/.test(ar)) assetSet.add('solar');
      if (/টিউবওয়েল|টিউবওয়েল/.test(ar)) assetSet.add('tubewell');
      if (/নৌকা/.test(ar)) assetSet.add('boat');
      rec.assets = assetSet;

      // Parse HTML members first
      members.forEach(m => {
        let dobObj = parseDate(getM(m, /জন্ম|dob|birth/i));
        if (!dobObj.d && m._raw) {
          const dm = toEn(m._raw).match(/(\d{4}-\d{2}-\d{2}|\d{1,2}[-\/.]\d{1,2}[-\/.]\d{4}|\d{1,2}\s*(?:জানু|ফেব্রু|মার্চ|মাচ|এপ্রিল|মে|জুন|জুলাই|আগস্ট|আগষ্ট|সেপ্টে|অক্টো|নভে|ডিসে|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[\u0980-\u09ffa-z\.]*\s*\d{4})/i);
          if (dm) dobObj = parseDate(dm[1]);
        }
        let ageVal = parseIntBn(getM(m, /বয়স|বয়স|age/i));
        if (ageVal === null && m._raw) { const am = toEn(m._raw).match(/(\d{1,3})\s*(?:বছর|বৎসর|yr|year)/i); if (am) ageVal = +am[1]; }
        if (ageVal === null && dobObj.d) ageVal = ageOn(dobObj.d, refDate);
        const relRaw = getM(m, /সম্পর্ক/), rel = mapRel(relRaw);
        let gRaw = getM(m, /লিঙ্গ/);
        if (!gRaw && m._raw) { const gm = m._raw.match(/(নারী|মহিলা|পুরুষ|হিজড়া|হিজড়া)/); if (gm) gRaw = gm[1]; }
        if (!gRaw) {
          if (/স্বামী|পুত্র|ছেলে|পিতা|বাবা|ভাই|দাদা|নানা|নাতি|শ্বশুর|দেবর|জামাতা/.test(relRaw)) gRaw = 'পুরুষ';
          else if (/স্ত্রী|কন্যা|মেয়ে|মেয়ে|মাতা|মা|বোন|দাদী|নানী|নাতনি|শাশুড়ি|ননদ|পুত্রবধূ/.test(relRaw)) gRaw = 'নারী';
          else if (rel === 'self' && rec.gender) gRaw = rec.gender === 'F' ? 'নারী' : 'পুরুষ';
        }
        const idNo = toEn(getM(m, /এনআইডি|পরিচিতি|নিবন্ধন|পরিচয়|NID/i)).replace(/\D/g, '');
        const idTypeRaw = getM(m, /পরিচয়.*ধরন|ধরন/);
        const idType = /জন্ম|BRN/i.test(idTypeRaw) ? 'BRN' : (/NID|এনআইডি|জাতীয়/i.test(idTypeRaw) ? 'NID' : (idNo ? (idNo.length === 17 && (ageVal !== null && ageVal < 18) ? 'BRN' : 'NID') : ''));
        const occRaw = getM(m, /পেশা|জীবিকা/);
        rec.members.push({
          line: m._line, name_bn: getM(m, /নাম.*বাংলা|^নাম/), name_en: getM(m, /নাম.*ইংরেজি/),
          rel, rel_raw: relRaw,
          gender: /নারী|মহিলা|^f$/i.test(gRaw) ? 'F' : (/পুরুষ|^m$/i.test(gRaw) ? 'M' : (/হিজড়া|হিজড়া|^h$/i.test(gRaw) ? 'H' : '')),
          dob: dobObj.d || dobObj.imp ? dobObj : (rel === 'self' ? rec.dob : dobObj),
          age: ageVal !== null ? ageVal : (rel === 'self' ? rec.age : null),
          id_no: idNo, id_type: idType,
          marital: mapMarital(getM(m, /বৈবাহিক/)) || (rel === 'self' ? rec.marital : ''),
          marital_raw: getM(m, /বৈবাহিক/) || (rel === 'self' ? rec.marital_raw : ''),
          mobile: toEn(getM(m, /মোবাইল|ফোন/)).replace(/\D/g, ''),
          livelihood: mapOcc(occRaw), livelihood_raw: occRaw,
          govt_employee: mapYesNo(getM(m, /সরকারি চাকরি/)),
          income: parseIntBn(getM(m, /আয়|আয়/)) ?? 0, income_present: !!getM(m, /আয়|আয়/),
          education: getM(m, /শিক্ষা/), literacy: getM(m, /সাক্ষরতা|পড়তে/),
          student: mapYesNo(getM(m, /শিক্ষার্থী/)),
          disabled: mapYesNo(getM(m, /প্রতিবন্ধী/)), disability_type: getM(m, /প্রতিবন্ধিতার ধরন/),
          health: mapHealth(getM(m, /স্বাস্থ্য|সক্ষমতা/))
        });
      });

      // Enrich directly from confirmed Vue 2 family_members structure
      if (Array.isArray(vueMembers) && vueMembers.length && (rec.members.length === 0 || vueMembers.length === rec.members.length)) {
        vueMembers.forEach((am, idx) => {
          const target = rec.members[idx] || (rec.members[idx] = {
            line: idx + 1, name_bn: '', name_en: '', rel: '', rel_raw: '', gender: '', dob: { d: null, imp: false }, age: null,
            id_no: '', id_type: '', marital: '', marital_raw: '', mobile: '', livelihood: null, livelihood_raw: '',
            govt_employee: null, income: 0, income_present: false, education: '', literacy: '', student: null, disabled: null, disability_type: '', health: ''
          });
          if (am.name_bn && !target.name_bn) target.name_bn = clean(am.name_bn);
          if (am.name_en && !target.name_en) target.name_en = clean(am.name_en);
          const rlStr = vObjName(am.relationship);
          if (rlStr && !target.rel_raw) { target.rel_raw = rlStr; target.rel = mapRel(rlStr); }
          if (am.verification_number && !target.id_no) target.id_no = toEn(am.verification_number).replace(/\D/g, '');
          if (am.verification_type != null) target.id_type = am.verification_type === 2 ? 'BRN' : 'NID';
          if (am.estimate_annual_income !== null && am.estimate_annual_income !== undefined && am.estimate_annual_income !== '') {
            target.income = parseIntBn(am.estimate_annual_income) ?? 0;
            target.income_present = true;
          }
          if (typeof am.is_gov_job_holder === 'boolean' && target.govt_employee === null) target.govt_employee = am.is_gov_job_holder;
          if (typeof am.is_member_disabled === 'boolean' && target.disabled === null) target.disabled = am.is_member_disabled;
          if (!target.gender && target.rel_raw) {
            if (/স্বামী|পুত্র|ছেলে|পিতা|বাবা|ভাই|দাদা|নানা|নাতি|শ্বশুর|দেবর|জামাতা/.test(target.rel_raw)) target.gender = 'M';
            else if (/স্ত্রী|কন্যা|মেয়ে|মেয়ে|মাতা|মা|বোন|দাদী|নানী|নাতনি|শাশুড়ি|ননদ|পুত্রবধূ/.test(target.rel_raw)) target.gender = 'F';
            else if (target.rel === 'self' && rec.gender) target.gender = rec.gender;
          }
          if (target.rel === 'self') {
            if (!target.dob.d && rec.dob.d) target.dob = rec.dob;
            if (target.age === null && rec.age !== null) target.age = rec.age;
            if (!target.marital && rec.marital) { target.marital = rec.marital; target.marital_raw = rec.marital_raw; }
            if (!target.livelihood && vueData?.profession) {
              const pr = vObjName(vueData.profession);
              if (pr) { target.livelihood_raw = pr; target.livelihood = mapOcc(pr); }
            }
            if (!target.education && vueData?.education_status) target.education = vObjName(vueData.education_status);
          }
        });
      }

      for (const m of rec.members) {
        if (m.age === null && m.id_no && m.id_no.length === 17) {
          const by = +m.id_no.slice(0, 4);
          if (by >= 1915 && by <= refDate.getFullYear()) m.age = refDate.getFullYear() - by;
        }
      }

      // ============================================================
      // EXACT fcaudit v1.22.0 RULE ENGINE
      // ============================================================
      const findings = [], notes = [], batchNotes = [];
      if (rec.dup_msg) notes.push(`পোর্টাল সতর্কতা: ${rec.dup_msg}`);
      const nm = x => (x && (x.name_bn || x.name_en)) ? (x.name_bn || x.name_en) : ('লাইন ' + (x ? toBn(x.line) : ''));
      const add = (code, sev, src, cat, prob, act, who = null, ptsOverride = null) => {
        findings.push({ code, sev, src, cat, prob, act, who: who || (src === SRC_DC ? WHO_SUP : WHO_FIELD), pts: ptsOverride !== null ? ptsOverride : (PTS[sev] || 0) });
      };

      const holder = rec.members.find(m => m.rel === 'self') || null;
      const spouseMem = rec.members.find(m => m.rel === 'spouse') || null;
      const isUrban = URBAN_SET.has(rec.location) || /পৌরসভা|সিটি/.test(rec.union || '');

      // Module 0: C-1 to C-6
      for (const x of rec.members) {
        if (x.govt_employee === true && !['govt_job', 'retired', null].includes(x.livelihood)) {
          add('C-1', 'MINOR', SRC_DC, 'পেশা, আয় ও সম্পদ', `${nm(x)}-কে 'সরকারি চাকরিজীবী: হ্যাঁ' দেখানো হয়েছে, কিন্তু পেশায় সরকারি চাকরি লেখা নেই।`, 'সদস্যের প্রকৃত পেশা জেনে দুটি উত্তরের যেটি ভুল সেটি সংশোধন করুন।');
        } else if (x.livelihood === 'govt_job' && x.govt_employee === false) {
          add('C-1', 'MINOR', SRC_DC, 'পেশা, আয় ও সম্পদ', `${nm(x)}-এর পেশা 'সরকারি চাকরি', কিন্তু 'সরকারি চাকরিজীবী' প্রশ্নে 'না' দেওয়া।`, 'সদস্যের প্রকৃত পেশা জেনে দুটি উত্তরের যেটি ভুল সেটি সংশোধন করুন।');
        }
        if (SALARIED_OCC.has(x.livelihood) && x.income_present && x.income === 0) {
          add('C-2', 'MINOR', SRC_DC, 'পেশা, আয় ও সম্পদ', `${nm(x)}-এর পেশা চাকরি/গার্মেন্টস, কিন্তু বার্ষিক আয় শূন্য লেখা।`, 'সদস্যের বার্ষিক আয় জেনে আয়ের ঘরটি পূরণ করুন, অথবা পেশা সংশোধন করুন।');
        }
        if (x.income > 0 && x.age !== null && x.age < 10) {
          add('C-3', 'MINOR', SRC_DC, 'পেশা, আয় ও সম্পদ', `${nm(x)} (${toBn(x.age)} বছর)-এর নামে বার্ষিক আয় ${tkBn(x.income)} টাকা লেখা।`, 'আয়টি কোন সদস্যের তা জেনে সঠিক সদস্যের সারিতে বসান।');
        } else if (x.livelihood === 'unemployed' && x.income > 0) {
          add('C-3', 'MINOR', SRC_DC, 'পেশা, আয় ও সম্পদ', `${nm(x)}-কে বেকার দেখানো হয়েছে, অথচ বার্ষিক আয় ${tkBn(x.income)} টাকা।`, 'সদস্যের আয়ের উৎস জেনে পেশা বা আয় সংশোধন করুন।');
        }
        if (x.age !== null && x.age < 15 && WORK_OCC.has(x.livelihood)) {
          add('C-4', 'MINOR', SRC_DC, 'পেশা, আয় ও সম্পদ', `${nm(x)} (${toBn(x.age)} বছর)-এর পেশা কর্মজীবী হিসেবে দেখানো হয়েছে।`, 'জন্মতারিখ ও পেশা যাচাই করে যেটি ভুল সেটি সংশোধন করুন।');
        }
        if (LOW_PAY_OCC.has(x.livelihood) && x.income >= 360000) {
          add('C-5', 'MINOR', SRC_HH, 'পেশা, আয় ও সম্পদ', `${nm(x)}-এর পেশা দিনমজুর/রিকশাচালক/গৃহকর্মী, কিন্তু বার্ষিক আয় ${tkBn(x.income)} টাকা (মাসে প্রায় ${tkBn(x.income / 12)})।`, 'সদস্যের প্রকৃত পেশা ও আয় জেনে যেটি ভুল সেটি সংশোধন করুন।');
        }
        if (x.livelihood === 'day_labor' && x.age !== null && x.age >= 18 && x.income > 0 && x.income < 30000) {
          add('C-6', 'MAJOR', SRC_HH, 'পেশা, আয় ও সম্পদ', `${nm(x)} (${toBn(x.age)} বছর, দিনমজুর)-এর বার্ষিক আয় মাত্র ${tkBn(x.income)} টাকা — দিনে প্রায় ${tkBn(x.income / 300)} টাকা, যা প্রচলিত হারের তুলনায় অস্বাভাবিক কম।`, 'সদস্যের কাছে মাসে কত দিন কাজ ও দিনের মজুরি জেনে বার্ষিক আয় হিসাব করে সংশোধন করুন।');
        }
      }

      // Module 1: L-1.1 to L-1.9
      if (rec.wall === 'brick' && rec.roof === 'brick' && (rec.toilet === 'unimproved' || rec.toilet === 'none')) {
        const sev = ((rec.tenure === 'rent' || rec.tenure === 'sublet') && isUrban) ? 'MINOR' : 'MAJOR';
        add('L-1.1', sev, SRC_HH, 'ঘর, বিদ্যুৎ ও রান্না', 'ঘর পাকা (ইট/সিমেন্টের দেয়াল ও ছাদ), কিন্তু টয়লেট অনুন্নত বা নেই দেখানো হয়েছে।', 'টয়লেটের ধরন সরেজমিনে দেখে সঠিক উত্তরটি সংশোধন করুন।');
      }
      if (rec.electricity === 'none') {
        const heavy = ['fridge', 'heater'].filter(x => rec.assets.has(x)).map(x => ASSET_BN[x]).concat(rec.fuel === 'electric' ? ['রান্নায় বিদ্যুৎ'] : []);
        const light = ['fan', 'tv'].filter(x => rec.assets.has(x)).map(x => ASSET_BN[x]);
        if (heavy.length) add('L-1.2', 'CRITICAL', SRC_HH, 'ঘর, বিদ্যুৎ ও রান্না', `বিদ্যুৎ সংযোগ নেই বলা হয়েছে, অথচ ${heavy.join(', ')} আছে।`, 'বিদ্যুৎ সংযোগ ও যন্ত্রগুলো সরেজমিনে দেখুন; যে উত্তরটি ভুল সেটি সংশোধন করুন।');
        else if (light.length && !rec.assets.has('solar')) add('L-1.2', 'MAJOR', SRC_HH, 'ঘর, বিদ্যুৎ ও রান্না', `বিদ্যুৎ বা সোলার কোনোটিই নেই, অথচ ${light.join(', ')} আছে।`, 'বিদ্যুৎ বা সোলার সংযোগ আছে কি না দেখে বিদ্যুতের উৎস বা পরিসম্পদ সংশোধন করুন।');
      }
      if (rec.electricity === 'solar' && (rec.assets.has('fridge') || rec.assets.has('heater') || rec.fuel === 'electric')) {
        add('L-1.3', 'MAJOR', SRC_HH, 'ঘর, বিদ্যুৎ ও রান্না', 'বিদ্যুতের উৎস সোলার, অথচ ফ্রিজ/হিটার বা বিদ্যুতে রান্না দেখানো হয়েছে।', 'বিদ্যুতের উৎস (জাতীয় গ্রিড না সোলার) সরেজমিনে নিশ্চিত করে সংশোধন করুন।');
      }
      if (rec.roof === 'brick' && (rec.wall === 'straw' || rec.wall === 'mud')) {
        add('L-1.4', 'MAJOR', SRC_DC, 'ঘর, বিদ্যুৎ ও রান্না', 'ছাদ ইট/সিমেন্টের, অথচ দেয়াল খড় বা মাটির — বাস্তবে এমন ঘর হয় না।', 'ঘর দেখে দেয়াল ও ছাদের সঠিক উপকরণ বসিয়ে সংশোধন করুন।');
      }
      if (rec.fuel === 'supply_gas' && rec.upazila && NO_GAS.has(clean(rec.upazila))) {
        add('L-1.7', 'MAJOR', SRC_DC, 'ঘর, বিদ্যুৎ ও রান্না', `ঠিকানার এলাকায় (${rec.upazila}) পাইপলাইন গ্যাস নেই, অথচ রান্নার জ্বালানি 'সাপ্লাই গ্যাস' দেখানো হয়েছে।`, 'জ্বালানি সম্ভবত এলপিজি সিলিন্ডার — নিশ্চিত হয়ে সংশোধন করুন।');
      }
      if (rec.dining === true && rec.rooms === 1) {
        add('L-1.8', 'MINOR', SRC_DC, 'ঘর, বিদ্যুৎ ও রান্না', 'মোট কক্ষ ১টি, অথচ পৃথক খাবার ঘর আছে বলা হয়েছে।', "কক্ষ সংখ্যা ও 'পৃথক খাবার ঘর' — দুটি উত্তরের যেটি ভুল সেটি সংশোধন করুন।");
      }
      const nMem = rec.members.length || rec.hh_size || 0;
      if (rec.rooms !== null && nMem > 0) {
        if (rec.rooms === 0) add('L-1.9', 'MINOR', SRC_DC, 'ঘর, বিদ্যুৎ ও রান্না', `খানার মোট কক্ষ সংখ্যা ০ লেখা, অথচ সদস্য ${toBn(nMem)} জন।`, 'খানায় গিয়ে কক্ষ সংখ্যা জেনে সংশোধন করুন।');
        else {
          const ppr = nMem / rec.rooms;
          if (ppr >= 7 || (ppr >= 5 && nMem >= 9)) {
            add('L-1.9', 'MINOR', SRC_DC, 'ঘর, বিদ্যুৎ ও রান্না', `খানার সদস্য ${toBn(nMem)} জন, কিন্তু মোট কক্ষ মাত্র ${toBn(rec.rooms)}টি — প্রতি কক্ষে গড়ে ${toBn(ppr.toFixed(1))} জন।`, 'খানায় গিয়ে কক্ষ সংখ্যা ও সদস্য-তালিকা মিলিয়ে দেখুন; যেটি ভুল সেটি সংশোধন করুন।');
          }
        }
      }

      // L-1.10 Asset Poverty Paradox
      if (!rec.assets_blank) {
        const durables = CONSUMER_DURABLES.filter(x => rec.assets.has(x));
        const isKutcha = (rec.wall === 'straw' || rec.wall === 'mud') && (rec.floor === 'mud' || rec.floor === 'bamboo') && (rec.roof === 'straw' || rec.roof === 'tin');
        if (isKutcha && durables.length >= 6) {
          const house = `দেয়াল ${WALL_BN[rec.wall] || rec.wall}, মেঝে ${FLOOR_BN[rec.floor] || rec.floor}, ছাদ ${ROOF_BN[rec.roof] || rec.roof}`;
          add('L-1.10', 'MAJOR', SRC_HH, 'পেশা, আয় ও সম্পদ', `ঘর সম্পূর্ণ কাঁচা (${house}), অথচ ${toBn(durables.length)}টি ভোগ্য সম্পদ আছে বলা হয়েছে: ${durables.map(x => ASSET_BN[x]).join(', ')}।`, 'সরেজমিনে আবার গিয়ে ঘর ও প্রতিটি সম্পদ মিলিয়ে দেখুন; যে উত্তর ভুল সেটি সংশোধন করুন।');
        }
      }

      // Income vs Assets + Module 2: L-2.1, L-2.5
      const costly = H_ASSETS.filter(x => rec.assets.has(x));
      let incomeAnalysis = null;
      if (costly.length) {
        const totInc = rec.members.reduce((s, m) => s + Math.max(0, m.income || 0), 0);
        const earners = rec.members.filter(m => (m.income || 0) > 0);
        const abroadMoney = (rec.remittance === true) || (rec.abroad > 0);
        const need = costly.reduce((s, x) => s + (ASSET_PRICE[x] || 0), 0);
        const names = costly.map(x => ASSET_BN[x]).join(', ');
        let decision, risk, reason;
        if (totInc >= need) {
          decision = 'সামঞ্জস্যপূর্ণ'; risk = 'নিম্ন';
          reason = `${toBn(earners.length)} জন সদস্যের মোট বার্ষিক আয় ${tkBn(totInc)} টাকা — ${names} কেনা ও রাখার জন্য (আনুমানিক ${tkBn(need)} টাকা) যথেষ্ট${abroadMoney ? '; এ ছাড়া বিদেশ থেকেও অর্থ আসে' : ''}।`;
        } else if (totInc > 0 || abroadMoney) {
          decision = 'সামঞ্জস্যপূর্ণ'; risk = 'মধ্যম';
          const parts = [totInc > 0 ? `${toBn(earners.length)} জন সদস্যের মোট বার্ষিক আয় ${tkBn(totInc)} টাকা` : 'কোনো সদস্যের আয় লেখা নেই'];
          if (abroadMoney) parts.push('বিদেশ থেকে অর্থ আসে (পরিমাণ ফরমে নেই)');
          reason = `${parts.join('; ')} — আয়ের উৎস আছে, তাই অসামঞ্জস্য নয়; তবে ${names}-এর আনুমানিক দাম ${tkBn(need)} টাকা, যা লেখা আয়ের চেয়ে বেশি।`;
        } else {
          decision = 'অসামঞ্জস্যপূর্ণ'; risk = 'উচ্চ';
          reason = `পরিবারের কোনো সদস্যের আয় লেখা নেই এবং বিদেশ বা অন্য কোনো উৎস থেকে অর্থ আসে না, অথচ ${names} আছে (আনুমানিক দাম ${tkBn(need)} টাকা)।`;
        }
        incomeAnalysis = { household_income: totInc, remittance: abroadMoney, assets: costly.map(x => ASSET_BN[x]), asset_value: need, decision, risk, reason };
        if (rec.members.length > 0 && decision === 'অসামঞ্জস্যপূর্ণ') {
          const skipMoto = costly.length === 1 && costly[0] === 'motorcycle' && rec.members.some(m => m.livelihood === 'transport');
          if (!skipMoto) {
            add('L-2.1', costly.length >= 3 ? 'CRITICAL' : 'MAJOR', SRC_HH, 'পেশা, আয় ও সম্পদ', `পরিবারের কোনো সদস্যের আয় নেই এবং বিদেশ বা অন্য কোনো উৎস থেকে অর্থ আসে না, অথচ ${names} আছে।`, 'সদস্যদের পেশা ও আয় জেনে নিন এবং সম্পদগুলো সরেজমিনে দেখুন; ভুল উত্তর সংশোধন করুন।');
          }
        }
      }
      if (rec.laborer === 'none') {
        const dl = rec.members.filter(m => m.livelihood === 'day_labor');
        if (dl.length) add('L-2.5', 'MINOR', SRC_DC, 'পেশা, আয় ও সম্পদ', `পিএমটি অংশে 'শ্রমিক/দিনমজুর নেই', অথচ সদস্য-তালিকায় ${dl.map(nm).join(', ')} দিনমজুর।`, 'দুটি উত্তরের যেটি ভুল সেটি সংশোধন করুন।');
      }

      // Module 3: L-3.1, L-3.2, L-3.4, L-3.6, D-13, L-3.7
      const hMar = (holder && holder.marital) || rec.marital;
      if (['widowed', 'divorced', 'separated'].includes(hMar) && ((spouseMem && (spouseMem.marital === 'married' || !spouseMem.marital)) || rec.nominee_rel === 'spouse')) {
        add('L-3.1', 'CRITICAL', SRC_HH, 'সদস্য ও পরিবারের তথ্য', `আবেদনকারী ${nm(holder) || rec.name_bn || ''}-কে বিধবা/তালাকপ্রাপ্ত দেখানো হয়েছে, অথচ স্বামী ${spouseMem ? nm(spouseMem) + ' ' : ''}সদস্য-তালিকায় বা নমিনি হিসেবে আছেন।`, 'বর্তমান বৈবাহিক অবস্থা যাচাই করে বৈবাহিক অবস্থা অথবা সদস্য/নমিনির তথ্য সংশোধন করুন।');
      }
      const mother = (holder && holder.gender === 'F') ? holder : ((spouseMem && spouseMem.gender === 'F') ? spouseMem : (rec.gender === 'F' ? { name_bn: rec.name_bn, age: rec.age, line: 1 } : null));
      const mcPairs = [];
      if (mother && mother.age !== null) {
        for (const c of rec.members) { if (c.rel === 'child' && c.age !== null && (mother.age - c.age) < 12) mcPairs.push([mother, c]); }
      }
      const holderAge = (holder && holder.age !== null) ? holder.age : rec.age;
      if (holderAge !== null) {
        const hObj = holder || { name_bn: rec.name_bn, age: holderAge, line: 1 };
        for (const p of rec.members) { if (p.rel === 'parent' && p.gender === 'F' && p.age !== null && (p.age - holderAge) < 12) mcPairs.push([p, hObj]); }
      }
      if (mcPairs.length) {
        const txt = mcPairs.map(([m_, c]) => `${nm(m_)} (${toBn(m_.age)} বছর) ও ${nm(c)} (${toBn(c.age)} বছর) — ব্যবধান ${toBn(m_.age - c.age)} বছর`).join('; ');
        add('L-3.2', 'MAJOR', SRC_DC, 'বয়স ও জন্মতারিখ', `মা ও সন্তানের বয়সের ব্যবধান ১২ বছরের কম: ${txt}।`, 'জন্ম নিবন্ধন/NID দেখে মা ও সন্তানের জন্মতারিখ বা সম্পর্ক যাচাই করে সংশোধন করুন।');
      }
      for (const x of rec.members) {
        if (x.health === 'incapable' && ['day_labor', 'garment', 'rickshaw', 'transport'].includes(x.livelihood)) {
          add('L-3.4', 'MAJOR', SRC_HH, 'সদস্য ও পরিবারের তথ্য', `${nm(x)}-কে সম্পূর্ণ অক্ষম দেখানো হয়েছে, অথচ পেশা কায়িক শ্রম।`, 'স্বাস্থ্য অবস্থা বা পেশার যেটি ভুল সেটি সংশোধন করুন।');
          break;
        }
      }
      const nList = rec.members.length;
      const declaredCounts = [rec.hh_size, rec.family_size_hdr].filter(c => c !== null && c > 0);
      if (nList > 0 && declaredCounts.some(c => c !== nList)) {
        const wrongC = declaredCounts.find(c => c !== nList);
        add('L-3.6', 'MAJOR', SRC_DC, 'সদস্য ও পরিবারের তথ্য', `পিএমটি অংশে খানার সদস্য সংখ্যা ${toBn(wrongC)} জন লেখা, কিন্তু সদস্য-তালিকায় আছেন ${toBn(nList)} জন।`, 'সদস্য-তালিকা আবেদনকারীর সাথে মিলিয়ে খানার সদস্য সংখ্যা বা তালিকা সংশোধন করুন।');
      }
      if (rec.children !== null && nList > 0) {
        const allAges = rec.members.every(m => m.age !== null);
        const u18 = rec.members.filter(m => m.age !== null && m.age < 18).length;
        if (allAges && rec.children !== u18) {
          add('L-3.6', 'MINOR', SRC_DC, 'সদস্য ও পরিবারের তথ্য', `পিএমটি অংশে শিশু ${toBn(rec.children)} জন লেখা, কিন্তু সদস্য-তালিকায় ১৮ বছরের কম ${toBn(u18)} জন।`, 'শিশু সংখ্যা সদস্য-তালিকা অনুযায়ী সংশোধন করুন।');
        } else if (!allAges && u18 > rec.children) {
          add('L-3.6', 'MINOR', SRC_DC, 'সদস্য ও পরিবারের তথ্য', `পিএমটি অংশে শিশু ${toBn(rec.children)} জন লেখা, কিন্তু সদস্য-তালিকায় ১৮ বছরের কম অন্তত ${toBn(u18)} জন।`, 'শিশু সংখ্যা সদস্য-তালিকা অনুযায়ী সংশোধন করুন।');
        }
      }
      const youngMar = rec.members.filter(x => x.age !== null && x.age < 18 && ['married', 'widowed', 'divorced', 'separated'].includes(x.marital));
      if (youngMar.length) {
        const MAR_BN = { married: 'বিবাহিত', widowed: 'বিধবা/বিপত্নীক', divorced: 'তালাকপ্রাপ্ত', separated: 'পৃথক' };
        const whoY = youngMar.map(x => `${nm(x)} (${toBn(x.age)} বছর) — ${MAR_BN[x.marital]}`).join('; ');
        add('D-13', youngMar.some(x => x.age < 15) ? 'MAJOR' : 'MINOR', SRC_DC, 'বয়স ও জন্মতারিখ', `১৮ বছরের কম বয়সী সদস্যকে বিবাহিত দেখানো হয়েছে: ${whoY}।`, 'খানায় সরেজমিনে গিয়ে সদস্যের বয়স ও বৈবাহিক অবস্থা পুনঃযাচাই করুন।', WHO_FIELD);
      }
      if (rec.head_age_band && holderAge !== null) {
        const [lo, hi] = rec.head_age_band;
        if (holderAge < lo || holderAge > hi) {
          const band = hi < 200 ? `${toBn(lo)}–${toBn(hi)}` : `${toBn(lo)}+`;
          add('L-3.6', 'MINOR', SRC_DC, 'সদস্য ও পরিবারের তথ্য', `পিএমটি অংশে খানা প্রধানের বয়স ${band} বছর লেখা, কিন্তু আবেদনকারীর বয়স ${toBn(holderAge)}।`, 'খানা প্রধান অন্য কেউ হলে কিছু করার নেই; আবেদনকারীই খানা প্রধান হলে বয়স-শ্রেণি সংশোধন করুন।');
        }
      }
      const badIds = [], memIds = [];
      for (const x of rec.members) {
        if (x.id_no) {
          memIds.push(x.id_no);
          const badNid = x.id_type === 'NID' && ![10, 13, 17].includes(x.id_no.length);
          const badBrn = x.id_type === 'BRN' && x.id_no.length !== 17;
          const badUnk = !x.id_type && ![10, 13, 17].includes(x.id_no.length);
          if (badNid || badBrn || badUnk) badIds.push(`${nm(x)}: ${x.id_type === 'BRN' ? 'জন্ম নিবন্ধন' : 'NID'} ${toBn(x.id_no.length)} ডিজিট`);
        }
      }
      if (rec.nid && !rec.members.some(m => m.id_no === rec.nid)) {
        if (rec.id_type === 'BRN' ? rec.nid.length !== 17 : ![10, 13, 17].includes(rec.nid.length)) {
          badIds.push(`আবেদনকারী: ${rec.id_type === 'BRN' ? 'জন্ম নিবন্ধন' : 'NID'} ${toBn(rec.nid.length)} ডিজিট`);
        }
      }
      if (memIds.length !== new Set(memIds).size) badIds.push('একই খানায় একই পরিচয় নম্বর একাধিকবার');
      if (badIds.length) add('L-3.7', 'MAJOR', SRC_DC, 'নাম ও পরিচয় নম্বর', `পরিচয় নম্বরে ত্রুটি — ${badIds.join('; ')}।`, 'NID/জন্ম নিবন্ধন সনদ দেখে সঠিক নম্বর বসান।');
      if (rec.nominee_rel === 'self') add('L-3.7', 'MINOR', SRC_DC, 'নমিনি', 'আবেদনকারী নিজেকেই নমিনি করেছেন (সম্পর্ক: নিজ)।', 'পরিবারের অন্য একজন প্রাপ্তবয়স্ক সদস্যকে নমিনি করে সংশোধন করুন।');
      const noBrn = rec.members.filter(x => x.id_type === 'BRN' && !x.id_no).map(nm);
      if (noBrn.length) notes.push(`জন্ম নিবন্ধন নম্বর নেই: ${noBrn.join(', ')}`);

      // Module 4 & 5 & 6
      if (rec.abroad >= 1 && rec.remittance === false) {
        add('L-4.1', 'MAJOR', SRC_HH, 'পেশা, আয় ও সম্পদ', `পরিবারের ${toBn(rec.abroad)} জন সদস্য বিদেশে থাকেন, অথচ গত ২ বছরে কোনো রেমিট্যান্স আসেনি বলা হয়েছে।`, 'প্রবাসী সদস্য কবে গেছেন ও অর্থ পাঠান কি না জেনে রেমিট্যান্সের উত্তর নিশ্চিত বা সংশোধন করুন।');
      }
      if (rec.assets_blank) notes.push('পরিসম্পদের প্রশ্নে একটিও উত্তর দেওয়া নেই — প্রশ্নটি সম্ভবত করা হয়নি');
      if ((rec.mobile || (holder && holder.mobile) || rec.mfs_number) && !rec.assets_blank && !rec.assets.has('mobile')) {
        add('L-5.4', 'MINOR', SRC_DC, 'ঠিকানা, মোবাইল ও ব্যাংক হিসাব', "আবেদনকারীর মোবাইল নম্বর দেওয়া আছে, অথচ পরিসম্পদে 'মোবাইল ফোন' টিক দেওয়া নেই।", "পরিসম্পদের তালিকায় 'মোবাইল ফোন' যোগ করুন।");
      }
      const subDt = parseDateTime(rec.app_dt_raw);
      if (subDt && (subDt.getHours() >= 22 || subDt.getHours() < 6)) {
        const tmPart = clean(rec.app_dt_raw).split(' ').slice(1).join(' ') || rec.app_dt_raw;
        add('T-2', 'MINOR', SRC_DC, 'আবেদন জমার সময়', `আবেদন জমা হয়েছে রাতে (${tmPart})।`, 'তথ্য সংগ্রহকারীর কাছে জেনে নিন তথ্য কখন নেওয়া হয়েছিল; প্রয়োজনে খানায় গিয়ে তথ্য নিশ্চিত করুন।', WHO_FIELD);
      }
      const jan1 = rec.members.filter(x => x.dob && x.dob.d && x.dob.m === 1 && x.dob.day === 1);
      if (jan1.length >= 3) notes.push(`${toBn(jan1.length)} জন সদস্যের জন্মতারিখ ০১ জানুয়ারি — অনুমানে বসানো হয়ে থাকতে পারে`);
      if (rec.money_total !== null && rec.money_sum > 0 && rec.money_sum !== rec.money_total) {
        add('L-5.7', 'MINOR', SRC_DC, 'অর্থ ব্যবহারের পরিকল্পনা', `অর্থ ব্যবহারের মোট ${tkBn(rec.money_total)} টাকা লেখা, কিন্তু খাতগুলোর যোগফল ${tkBn(rec.money_sum)} টাকা।`, 'খাতগুলোর অঙ্ক ও মোট মিলিয়ে সংশোধন করুন।');
      }
      if (rec.district && rec.perm_district && !sameDistrict(rec.district, rec.perm_district)) {
        notes.push('বর্তমান ও স্থায়ী ঠিকানা ভিন্ন জেলায় (অভ্যন্তরীণ অভিবাসী পরিবার — শুধু প্রেক্ষাপট)');
      }

      // Module 9: N-1, E-1..E-4, F-1, T-1, NM-1, AC-1
      const refYear = refDate.getFullYear();
      const idYear = no => {
        if (!no || no.length !== 17 || !/^\d{4}/.test(no)) return null;
        const y = +no.slice(0, 4);
        return (y >= 1900 && y <= refYear + 1) ? y : null;
      };
      for (const x of rec.members) {
        const y = idYear(x.id_no);
        if (y && x.dob && x.dob.y && y !== x.dob.y) {
          const kind = x.id_type === 'NID' ? 'NID' : 'জন্ম নিবন্ধন';
          add('N-1', 'MAJOR', SRC_DC, 'নাম ও পরিচয় নম্বর', `${nm(x)}-এর ${kind} নম্বর ${toBn(y)} সাল দিয়ে শুরু, কিন্তু জন্মতারিখ ${toBn(x.dob.y)} সালের।`, `${kind} সনদ দেখে জন্মতারিখ অথবা নম্বর সংশোধন করুন।`);
        }
      }
      if (rec.nid && rec.dob && rec.dob.y && !rec.members.some(m => m.id_no === rec.nid)) {
        const y = idYear(rec.nid);
        if (y && y !== rec.dob.y) {
          const kind = rec.id_type === 'BRN' ? 'জন্ম নিবন্ধন' : 'NID';
          add('N-1', 'MAJOR', SRC_DC, 'নাম ও পরিচয় নম্বর', `আবেদনকারীর ${kind} নম্বর ${toBn(y)} সাল দিয়ে শুরু, কিন্তু জন্মতারিখ ${toBn(rec.dob.y)} সালের।`, `${kind} সনদ দেখে জন্মতারিখ অথবা নম্বর সংশোধন করুন।`);
        }
      }
      const nomY = idYear(rec.nominee_id);
      if (nomY && rec.nominee_dob && rec.nominee_dob.y && nomY !== rec.nominee_dob.y) {
        add('N-1', 'MAJOR', SRC_DC, 'নাম ও পরিচয় নম্বর', `নমিনি ${rec.nominee_name_bn || rec.nominee_name_en || ''}-এর NID/জন্ম নিবন্ধন ${toBn(nomY)} সাল দিয়ে শুরু, কিন্তু জন্মতারিখ ${toBn(rec.nominee_dob.y)} সালের।`, 'নমিনির NID/জন্ম নিবন্ধন দেখে জন্মতারিখ অথবা নম্বর সংশোধন করুন।');
      }
      for (const x of rec.members) {
        const lv = eduYears(x.education);
        if (lv !== null && x.age !== null && lv >= 1 && x.age < lv + 4) {
          add('E-1', 'MAJOR', SRC_DC, 'শিক্ষা', `${nm(x)}-এর বয়স ${toBn(x.age)} বছর, অথচ শিক্ষা '${x.education}'।`, 'জন্মতারিখ ও শিক্ষাগত যোগ্যতা যাচাই করে যেটি ভুল সেটি সংশোধন করুন।');
        }
        const illit = /কোনোটিই|পারেন না/.test(x.literacy || '');
        if (illit && lv !== null && lv >= 5) add('E-2', 'MINOR', SRC_DC, 'শিক্ষা', `${nm(x)} পড়তে-লিখতে পারেন না বলা হয়েছে, অথচ শিক্ষা '${x.education}'।`, 'সাক্ষরতা বা শিক্ষার যেটি ভুল সেটি সংশোধন করুন।');
        else if (/পড়তে ও লিখতে|পড়তে ও লিখতে/.test(x.literacy || '') && x.age !== null && x.age < 4) add('E-2', 'MINOR', SRC_DC, 'শিক্ষা', `${nm(x)} (${toBn(x.age)} বছর) পড়তে ও লিখতে পারেন বলা হয়েছে।`, 'শিশুর সাক্ষরতার উত্তর সংশোধন করুন।');
        if (x.student === true && x.age !== null && x.age < 3) add('E-3', 'MINOR', SRC_DC, 'শিক্ষা', `${nm(x)} (${toBn(x.age)} বছর)-কে বর্তমানে শিক্ষার্থী দেখানো হয়েছে।`, "জন্মতারিখ বা 'বর্তমানে শিক্ষার্থী' উত্তর সংশোধন করুন।");
      }
      const spLv = spouseMem ? eduYears(spouseMem.education) : null;
      if (spouseMem && spLv !== null && /13|১৩/.test(toEn(rec.spouse_edu) + rec.spouse_edu) && spLv < 10) {
        add('E-4', 'MINOR', SRC_DC, 'শিক্ষা', `পিএমটি অংশে স্বামী/স্ত্রীর শিক্ষা '${rec.spouse_edu}', কিন্তু সদস্য-তালিকায় ${nm(spouseMem)}-এর শিক্ষা '${spouseMem.education}'।`, 'স্বামী/স্ত্রীর প্রকৃত শিক্ষা জেনে পিএমটি অংশ অথবা সদস্য-তালিকা সংশোধন করুন।');
      }
      const hGen = (holder && holder.gender) || rec.gender;
      if (hGen && spouseMem && ['M', 'F'].includes(hGen) && spouseMem.gender === hGen) {
        add('F-1', 'MAJOR', SRC_DC, 'সদস্য ও পরিবারের তথ্য', `আবেদনকারী ${nm(holder) || rec.name_bn || ''} ও স্বামী/স্ত্রী ${nm(spouseMem)} দুজনকেই ${hGen === 'F' ? 'নারী' : 'পুরুষ'} দেখানো হয়েছে।`, 'সদস্যের লিঙ্গ অথবা সম্পর্ক সংশোধন করুন।');
      }
      const wrongT = [];
      for (const x of rec.members) {
        const tg = titleGender(x.name_bn) || titleGender(x.name_en);
        if (tg && ['M', 'F'].includes(x.gender) && tg !== x.gender) wrongT.push(`${nm(x)} (${x.gender === 'F' ? 'নারী' : 'পুরুষ'})`);
      }
      if (!holder && rec.gender) {
        const tgH = titleGender(rec.name_bn) || titleGender(rec.name_en);
        if (tgH && tgH !== rec.gender) wrongT.push(`আবেদনকারী (${rec.gender === 'F' ? 'নারী' : 'পুরুষ'})`);
      }
      for (const [wLbl, bnN, enN, expG] of [['পিতা', rec.father_bn, rec.father_en, 'M'], ['মাতা', rec.mother_bn, rec.mother_en, 'F']]) {
        const tg = titleGender(bnN) || titleGender(enN);
        if (tg && tg !== expG) wrongT.push(`${wLbl}: ${bnN || enN}`);
      }
      if (wrongT.length) add('T-1', 'MINOR', SRC_DC, 'নাম ও পরিচয় নম্বর', `নামের পদবি লিঙ্গের সাথে মেলে না: ${wrongT.join('; ')} ('মোঃ' পুরুষবাচক, 'মোছাঃ/মোসাঃ' নারীবাচক)।`, 'NID দেখে নামের বানান বা লিঙ্গ সংশোধন করুন।');
      if (rec.nominee_id) {
        const nomMem = rec.members.find(x => x.id_no && x.id_no === rec.nominee_id);
        if (nomMem && rec.nominee_dob && rec.nominee_dob.d && nomMem.dob && nomMem.dob.d) {
          if (nomMem.dob.y !== rec.nominee_dob.y || nomMem.dob.m !== rec.nominee_dob.m || nomMem.dob.day !== rec.nominee_dob.day) {
            add('NM-1', 'MINOR', SRC_DC, 'নমিনি', `নমিনি ও সদস্য ${nm(nomMem)}-এর NID এক, কিন্তু জন্মতারিখ আলাদা লেখা।`, 'NID দেখে সঠিক জন্মতারিখ দুই জায়গায় একই করুন।');
          }
        }
        if (rec.nominee_rel === 'spouse' && spouseMem && spouseMem.id_no && spouseMem.id_no !== rec.nominee_id) {
          add('NM-1', 'MINOR', SRC_DC, 'নমিনি', `নমিনিকে স্বামী/স্ত্রী বলা হয়েছে, কিন্তু নমিনির NID সদস্য-তালিকায় ${nm(spouseMem)}-এর NID-এর সাথে মেলে না।`, 'নমিনির NID অথবা সম্পর্ক সংশোধন করুন।');
        }
      }
      if (rec.account_name && (rec.name_bn || rec.name_en)) {
        const s1 = Math.max(
          rec.name_bn ? seqRatio(skel(rec.account_name), skel(rec.name_bn)) : 0,
          rec.name_en ? seqRatio(clean(rec.account_name).toUpperCase(), clean(rec.name_en).toUpperCase()) : 0
        );
        if (s1 < 0.6) add('AC-1', 'MINOR', SRC_HH, 'ঠিকানা, মোবাইল ও ব্যাংক হিসাব', `হিসাবের নাম '${rec.account_name}', কিন্তু আবেদনকারী '${rec.name_bn || rec.name_en}'।`, 'হিসাবের কাগজ দেখে হিসাবের নাম বা নম্বর সংশোধন করুন।');
      }

      // Module 10: D-1 to D-12
      if (rec.age_field !== null && rec.dob && rec.dob.d) {
        const realA = ageOn(rec.dob.d, refDate);
        if (realA !== null && Math.abs(realA - rec.age_field) >= 2) {
          add('D-1', 'MINOR', SRC_DC, 'বয়স ও জন্মতারিখ', `আবেদনকারীর বয়স লেখা ${toBn(rec.age_field)} বছর, কিন্তু জন্মতারিখ অনুযায়ী বয়স ${toBn(realA)} বছর।`, 'NID দেখে জন্মতারিখ ও বয়স সংশোধন করুন।');
        }
      }
      const d2All = [];
      const dobPeople = rec.members.map(x => [nm(x), x.dob]);
      if (!holder && rec.dob && (rec.dob.d || rec.dob.imp)) dobPeople.push(['আবেদনকারী', rec.dob]);
      if (rec.nominee_dob && (rec.nominee_dob.d || rec.nominee_dob.imp)) dobPeople.push([`নমিনি ${rec.nominee_name_bn || rec.nominee_name_en || ''}`.trim(), rec.nominee_dob]);
      for (const [pn, dob] of dobPeople) {
        if (!dob) continue;
        if (dob.imp) d2All.push(`${pn}: জন্মতারিখটি ক্যালেন্ডারে নেই`);
        else if (dob.d) {
          if (dob.d > refDate) d2All.push(`${pn}: জন্মতারিখ আবেদনের তারিখের পরে`);
          if ((refYear - dob.y) > 110) d2All.push(`${pn}: বয়স ১১০ বছরের বেশি`);
        }
      }
      if (d2All.length) add('D-2', 'MAJOR', SRC_DC, 'বয়স ও জন্মতারিখ', `অবাস্তব জন্মতারিখ — ${d2All.join('; ')}।`, 'জন্ম নিবন্ধন/NID দেখে সঠিক জন্মতারিখ বসান।');
      const d3Kids = rec.members.filter(x => x.id_type === 'NID' && x.id_no && x.age !== null && x.age < 16);
      if (d3Kids.length) add('D-3', 'MAJOR', SRC_DC, 'নাম ও পরিচয় নম্বর', `১৬ বছরের কম বয়সীর নামে NID দেওয়া: ${d3Kids.map(x => `${nm(x)} (${toBn(x.age)} বছর)`).join(', ')}।`, 'জন্মতারিখ ও পরিচয় নম্বর যাচাই করে জন্ম নিবন্ধন নম্বর বা সঠিক জন্মতারিখ বসান।');
      if (spouseMem && hMar === 'single') {
        add('D-6', 'MAJOR', SRC_DC, 'সদস্য ও পরিবারের তথ্য', `আবেদনকারীকে অবিবাহিত দেখানো হয়েছে, অথচ সদস্য-তালিকায় স্বামী/স্ত্রী ${nm(spouseMem)} আছেন।`, 'আবেদনকারীর বৈবাহিক অবস্থা অথবা সদস্যের সম্পর্ক সংশোধন করুন।');
      } else if (spouseMem && hMar === 'married' && ['single', 'widowed', 'divorced', 'separated'].includes(spouseMem.marital)) {
        add('D-6', 'MINOR', SRC_DC, 'সদস্য ও পরিবারের তথ্য', `আবেদনকারী বিবাহিত, কিন্তু স্বামী/স্ত্রী ${nm(spouseMem)}-এর বৈবাহিক অবস্থা ভিন্ন লেখা।`, "স্বামী/স্ত্রীর বৈবাহিক অবস্থা 'বিবাহিত' করে সংশোধন করুন।");
      }
      const seenMem = new Map(), d7Dups = [];
      for (const x of rec.members) {
        const nk = skel(x.name_bn || x.name_en), dk = x.dob && x.dob.d ? `${x.dob.y}-${x.dob.m}-${x.dob.day}` : '';
        if (nk && dk) {
          const mk = `${nk}|${dk}`;
          if (seenMem.has(mk)) d7Dups.push(`লাইন ${toBn(seenMem.get(mk))} ও লাইন ${toBn(x.line)}: ${nm(x)}`);
          else seenMem.set(mk, x.line);
        }
      }
      if (d7Dups.length) add('D-7', 'MAJOR', SRC_DC, 'সদস্য ও পরিবারের তথ্য', `একই সদস্য দুবার লেখা — ${d7Dups.join('; ')}।`, 'অতিরিক্ত লাইনটি মুছে সদস্য সংখ্যা সংশোধন করুন।');
      const d8Nums = [['আবেদনকারী', rec.mobile]];
      for (const x of rec.members) { if (x.mobile && x.mobile !== rec.mobile) d8Nums.push([nm(x), x.mobile]); }
      if (rec.mfs_number && rec.mfs_number !== rec.mobile) d8Nums.push(['MFS হিসাব', rec.mfs_number]);
      const d8Bad = d8Nums.filter(([, no]) => no && phoneProblem(no)).map(([w, no]) => `${w}: ${toBn(no)}`);
      if (d8Bad.length) add('D-8', 'MINOR', SRC_DC, 'ঠিকানা, মোবাইল ও ব্যাংক হিসাব', `মোবাইল নম্বর সঠিক নয় বা বানানো মনে হয় — ${d8Bad.join('; ')}।`, 'আবেদনকারীর কাছ থেকে সঠিক মোবাইল নম্বর নিয়ে বসান।');
      const d9Names = [['আবেদনকারী', rec.name_bn], ['আবেদনকারী (ইংরেজি)', rec.name_en], ['পিতা', rec.father_bn], ['মাতা', rec.mother_bn], ['নমিনি', rec.nominee_name_bn], ...rec.members.map(x => [`সদস্য লাইন ${toBn(x.line)}`, x.name_bn || x.name_en])];
      const d9Junk = d9Names.filter(([, v]) => v && isPlaceholder(v)).map(([w, v]) => `${w}: '${v}'`);
      if (d9Junk.length) add('D-9', 'MAJOR', SRC_DC, 'নাম ও পরিচয় নম্বর', `নামের ঘরে অর্থহীন লেখা — ${d9Junk.join('; ')}।`, 'NID/জন্ম নিবন্ধন দেখে সঠিক নাম বসান।');
      const d10Dis = [];
      for (const x of rec.members) {
        const hasT = Boolean(x.disability_type) && !isNA(x.disability_type);
        if (x.disabled === true && !hasT && rec.members.some(m => m.disability_type)) d10Dis.push(`${nm(x)}: প্রতিবন্ধী 'হ্যাঁ', কিন্তু ধরন লেখা নেই`);
        else if (x.disabled === false && hasT) d10Dis.push(`${nm(x)}: প্রতিবন্ধী 'না', কিন্তু ধরন '${x.disability_type}' লেখা`);
      }
      if (d10Dis.length) add('D-10', 'MINOR', SRC_DC, 'সদস্য ও পরিবারের তথ্য', `${d10Dis.join('; ')}।`, 'প্রতিবন্ধিতার উত্তর ও ধরন মিলিয়ে সংশোধন করুন।');
      if (rec.fuel === 'lpg' && rec.lpg_kg === 0) add('D-11', 'MINOR', SRC_DC, 'ঘর, বিদ্যুৎ ও রান্না', 'রান্নার প্রধান জ্বালানি এলপিজি, অথচ মাসে এলপিজি ব্যবহার ০ কেজি লেখা।', 'মাসিক এলপিজি ব্যবহার বা জ্বালানির ধরন সংশোধন করুন।');
      const farmAssets = ['pump', 'tiller'].filter(x => rec.assets.has(x));
      const isFarming = rec.members.some(x => x.livelihood === 'farming') || rec.laborer === 'agri' || rec.laborer === 'both';
      if (farmAssets.length && rec.land === 'none' && !isFarming) {
        add('D-12', 'MINOR', SRC_HH, 'পেশা, আয় ও সম্পদ', `পরিবারের জমি নেই, কেউ কৃষিকাজে নেই, অথচ ${farmAssets.map(x => ASSET_BN[x]).join(', ')} আছে।`, 'সম্পদটি সরেজমিনে দেখে জমি, পেশা বা পরিসম্পদের উত্তর সংশোধন করুন।');
      }

      // Module 11: X-1, X-2, X-4, A-1, X-5
      const x1Pairs = [['আবেদনকারী', rec.name_bn, rec.name_en], ['পিতা', rec.father_bn, rec.father_en], ['মাতা', rec.mother_bn, rec.mother_en], ['নমিনি', rec.nominee_name_bn, rec.nominee_name_en], ...rec.members.filter(x => x.rel !== 'self').map(x => [`সদস্য লাইন ${toBn(x.line)}`, x.name_bn, x.name_en])];
      const x1Odd = [];
      for (const [who_, bn_, en_] of x1Pairs) {
        if (!bn_ || !en_ || isNA(bn_) || isNA(en_)) continue;
        const sm = nameMatch(bn_, en_);
        if (sm !== null && sm < 0.65) x1Odd.push(`${who_}: '${bn_}' / '${en_}'`);
      }
      if (x1Odd.length) add('X-1', 'MINOR', SRC_DC, 'নাম ও পরিচয় নম্বর', `বাংলা ও ইংরেজি নাম মেলে না — ${x1Odd.slice(0, 4).join('; ')}${x1Odd.length > 4 ? '…' : ''}।`, 'NID/জন্ম নিবন্ধন দেখে বাংলা ও ইংরেজি নাম একই ব্যক্তির করে সংশোধন করুন।');
      const homeDists = [rec.district, rec.perm_district].filter(Boolean);
      if (rec.branch_name && homeDists.length && /ব্যাংক/.test(rec.account_type || '')) {
        const bd = branchDistrict(rec.branch_name);
        if (bd && !homeDists.some(d => sameDistrict(bd, d))) add('X-2', 'MINOR', SRC_DC, 'ঠিকানা, মোবাইল ও ব্যাংক হিসাব', `ব্যাংক শাখা '${rec.branch_name}' ${bd} জেলার, কিন্তু খানার ঠিকানা ${homeDists[0]} জেলায়।`, 'আবেদনকারীর কাছে জেনে শাখার নাম নিশ্চিত করুন; ভুল হলে সঠিক শাখা বসান।');
      }
      if (rec.nominee_addr && homeDists.length) {
        const nd = addressDistrict(rec.nominee_addr);
        if (nd && !homeDists.some(d => sameDistrict(nd, d))) add('X-4', 'INFO', SRC_NONE, 'নমিনি', `নমিনির ঠিকানা ${nd} জেলার, কিন্তু খানা ${homeDists[0]} জেলায়।`, 'শুধু জেনে নিন নমিনি কোথায় থাকেন; ঠিকানা ভুল হলে সংশোধন করুন।', WHO_FIELD);
      }
      const addrText = clean(rec.address);
      let addrRest = [];
      if (addrText && !isNA(addrText)) {
        const adminSk = new Set();
        for (const a of [rec.division, rec.district, rec.upazila, rec.union, rec.ward]) {
          if (!a) continue;
          for (const w of a.split(/[\s(),/-]+/)) { const s = skel(w); if (s.length >= 2) adminSk.add(s); }
        }
        const genericSk = new Set(['নং', 'নম্বর', 'ওয়ার্ড', 'ইউনিয়ন', 'উপজেলা', 'জেলা', 'সদর', 'পৌরসভা', 'সিটি', 'কর্পোরেশন', 'বাংলাদেশ', 'পোস্ট', 'ডাকঘর', 'থানা', 'গ্রাম', 'মহল্লা', 'পাড়া', 'রোড', 'বাড়ি'].map(skel));
        for (const w of toEn(addrText).split(/[\s,;:।/()\-]+/)) {
          if (!w || /^\d+$/.test(w)) continue;
          const sw = skel(w);
          if (!adminSk.has(sw) && !genericSk.has(sw) && (sw.length >= 2 || w.length >= 2)) addrRest.push(w);
        }
      }
      if (!addrRest.length) add('A-1', 'MINOR', SRC_DC, 'ঠিকানা, মোবাইল ও ব্যাংক হিসাব', `বর্তমান ঠিকানা অসম্পূর্ণ — শুধু '${addrText || 'ফাঁকা'}' লেখা; গ্রাম/পাড়া/বাড়ির পরিচয় নেই।`, 'গ্রাম/মহল্লা, পাড়া ও বাড়ির পরিচয় যোগ করে ঠিকানা সম্পূর্ণ করুন।');
      const eduMoney = rec.money_items.filter(([lab]) => /শিক্ষা/.test(lab || '')).reduce((s, [, a]) => s + (a || 0), 0);
      const hasPupil = rec.members.some(x => x.student === true || (['child', 'grandchild', 'sibling_child'].includes(x.rel) && x.age !== null && x.age <= 25));
      if (eduMoney > 0 && rec.members.length > 0 && !hasPupil) {
        add('X-5', 'MINOR', SRC_HH, 'অর্থ ব্যবহারের পরিকল্পনা', `অর্থ ব্যবহারের পরিকল্পনায় 'সন্তানের শিক্ষা' খাতে ${tkBn(eduMoney)} টাকা, অথচ সদস্য-তালিকায় কোনো সন্তান বা শিক্ষার্থী নেই।`, 'আবেদনকারীর সাথে কথা বলে খাতটি নিশ্চিত করুন; প্রয়োজনে সংশোধন করুন।');
      }

      // Scoring & Base Verdict
      const hhScore = Math.min(100, findings.filter(f => f.src === SRC_HH).reduce((s, f) => s + f.pts, 0));
      const dcScore = Math.min(100, findings.filter(f => f.src === SRC_DC).reduce((s, f) => s + f.pts, 0));
      const score = Math.round(Math.min(100, Math.max(hhScore, dcScore) + 0.25 * Math.min(hhScore, dcScore)));
      let status = (findings.some(f => f.sev === 'CRITICAL') || score >= 60) ? 'SERIOUS_CONFLICT'
        : ((findings.some(f => f.sev === 'MAJOR') || score >= 25) ? 'FIELD_VERIFICATION' : 'NO_ISSUE_FOUND');

      // Local Batch Checks (B-1, B-2, B-3, B-7, B-8, B-NID — localStorage up to 500)
      let hist = [];
      try { hist = JSON.parse(localStorage.getItem(HKEY) || '[]'); } catch (e) {}
      const ansVec = [
        ...[rec.wall, rec.roof, rec.floor, rec.toilet, rec.water, rec.fuel, rec.electricity, rec.tenure, rec.location, rec.land, rec.laborer, rec.remittance, rec.dining, rec.kitchen, rec.rooms, rec.hh_size, rec.children, rec.head_age_band ? rec.head_age_band.join('-') : '', rec.head_edu, rec.spouse_edu, '', '', rec.abroad, rec.lpg_kg, rec.money_total].map(v => (v === null || v === undefined || v === '') ? '' : String(v)),
        ...ASSET_KEYS.map(a => rec.assets_blank ? '' : (rec.assets.has(a) ? '1' : '0')),
        ...Array.from({ length: 6 }, (_, i) => {
          const m = rec.members[i] || null;
          return ['rel', 'gender', 'age', 'marital', 'education', 'livelihood', 'income'].map(f => {
            const v = m ? m[f] : null;
            return (v === null || v === undefined || v === '') ? '' : String(v);
          });
        }).flat()
      ];
      const allNids = [...new Set([rec.nid, ...rec.members.map(m => m.id_no)].filter(x => x && x.length >= 10))];
      const allMobs = [...new Set([rec.mobile, rec.mfs_number, ...rec.members.map(m => m.mobile)].filter(x => x && x.length >= 11))];
      const allAccs = [];
      if (rec.account_no && rec.account_no.length >= 6) allAccs.push(['ব্যাংক হিসাব', simpleHash(rec.account_no), rec.account_no.slice(-4)]);
      if (rec.mfs_number && rec.mfs_number.length >= 11) allAccs.push(['MFS হিসাব', simpleHash(rec.mfs_number), rec.mfs_number.slice(-4)]);
      const fKey = personKey(rec.father_bn || rec.father_en), mKey = personKey(rec.mother_bn || rec.mother_en);
      const wardKey = [skel(rec.district), skel(rec.upazila), skel(rec.union), toEn(rec.ward).replace(/\D/g, '')].filter(Boolean).join('|');
      const curKey = {
        app_id: rec.app_id, ward: wardKey, ts: subDt ? subDt.getTime() : 0,
        nids: allNids.map(n => [simpleHash(n), n.slice(-4)]), accs: allAccs,
        mobs: allMobs.map(m => [simpleHash(m), m.slice(-4)]),
        par_h: (fKey && mKey) ? simpleHash(`${fKey}|${mKey}`) : '', vec: ansVec
      };
      const others = hist.filter(h => h.app_id && h.app_id !== curKey.app_id);
      const redReasons = [];
      const addBatch = (code, sev, cat, prob, act, redLabel = null) => {
        findings.push({ code, sev, src: SRC_DC, cat, prob, act, who: WHO_BATCH, pts: 0 });
        if (redLabel) {
          if (!redReasons.includes(redLabel)) redReasons.push(redLabel);
          if (sev === 'CRITICAL' || sev === 'MAJOR') status = 'SERIOUS_CONFLICT';
          else if (status === 'NO_ISSUE_FOUND') status = 'FIELD_VERIFICATION';
        } else if ((sev === 'CRITICAL' || sev === 'MAJOR') && status === 'NO_ISSUE_FOUND') status = 'FIELD_VERIFICATION';
      };

      for (const [kind, hv, l4] of curKey.accs) {
        const hitIds = others.filter(o => (o.accs || []).some(([ok, oh]) => ok === kind && oh === hv)).map(o => o.app_id);
        if (hitIds.length) addBatch('B-2', 'CRITICAL', 'অন্য আবেদনের সাথে মিল', `🚩 একই ${kind} নম্বর (…${toBn(l4)}) আরও ${toBn(hitIds.length)}টি খানার আবেদনে দেওয়া (আইডি: ${hitIds.slice(0, 4).map(toBn).join(', ')})।`, 'হিসাবটি কার নামে তা কাগজ দেখে নিশ্চিত করুন।', 'একই হিসাব নম্বর একাধিক খানায়');
      }
      for (const [hv, l4] of curKey.mobs) {
        const hitIds = others.filter(o => (o.mobs || []).some(([oh]) => oh === hv)).map(o => o.app_id);
        if (hitIds.length) addBatch('B-7', hitIds.length >= 3 ? 'MAJOR' : 'MINOR', 'অন্য আবেদনের সাথে মিল', `মোবাইল নম্বর (…${toBn(l4)}) আরও ${toBn(hitIds.length)}টি খানার আবেদনে দেওয়া (আইডি: ${hitIds.slice(0, 4).map(toBn).join(', ')})।`, 'নম্বরটি কার তা জেনে আবেদনকারীর নিজ/পরিবারের নম্বর বসান।');
      }
      if (curKey.par_h && curKey.ward) {
        const hitIds = others.filter(o => o.ward === curKey.ward && o.par_h === curKey.par_h).map(o => o.app_id);
        if (hitIds.length) addBatch('B-3', 'MAJOR', 'অন্য আবেদনের সাথে মিল', `একই ওয়ার্ডে একই পিতা-মাতার সন্তান আরও ${toBn(hitIds.length)}টি আবেদনে আবেদনকারী (আইডি: ${hitIds.slice(0, 4).map(toBn).join(', ')})।`, 'খানাগুলোর আলাদা রান্না/সংসার আছে কি না সরেজমিনে দেখুন।');
      }
      if (curKey.ts && curKey.ward) {
        const wardApps = [curKey, ...others.filter(o => o.ward === curKey.ward && o.ts)].sort((a, b) => a.ts - b.ts);
        let bestCluster = [];
        for (let a = 0; a < wardApps.length; a++) {
          let b = a;
          while (b + 1 < wardApps.length && (wardApps[b + 1].ts - wardApps[a].ts) / 60000 < 20) b++;
          if (b - a + 1 >= 3) {
            const slice = wardApps.slice(a, b + 1);
            if (slice.some(x => x.app_id === curKey.app_id) && slice.length > bestCluster.length) bestCluster = slice;
          }
        }
        if (bestCluster.length >= 3) {
          const othIds = bestCluster.filter(x => x.app_id !== curKey.app_id).map(x => x.app_id);
          addBatch('B-1', 'MINOR', 'আবেদন জমার সময়', `🚩 একই ওয়ার্ডে ২০ মিনিটের মধ্যে একসাথে ${toBn(bestCluster.length)}টি আবেদন জমা পড়েছে (অন্য আইডি: ${othIds.slice(0, 4).map(toBn).join(', ')})।`, 'তথ্য কোথায় বসে নেওয়া হয়েছিল জেনে কয়েকটি খানা যাচাই করুন।', `একই ওয়ার্ডে ২০ মিনিটে ${toBn(bestCluster.length)}টি আবেদন`);
        }
      }
      const wardPeers = curKey.ward ? others.filter(o => o.ward === curKey.ward && o.vec && o.vec.length === ansVec.length) : [];
      let mask = null;
      if (wardPeers.length >= 9) {
        const allV = [ansVec, ...wardPeers.map(o => o.vec)];
        mask = ansVec.map((_, idx) => {
          const col = allV.map(v => v[idx]).filter(x => x !== '');
          if (!col.length) return false;
          const cnt = {}; let mx = 0;
          for (const x of col) { cnt[x] = (cnt[x] || 0) + 1; if (cnt[x] > mx) mx = cnt[x]; }
          return (mx / col.length) < 0.9;
        });
      }
      const curNonEmpty = ansVec.filter(x => x !== '').length;
      const needComp = mask ? Math.max(15, Math.floor(mask.filter(Boolean).length / 2)) : Math.min(40, Math.max(15, Math.floor(curNonEmpty * 0.7)));
      const nearHits = [];
      for (const o of wardPeers) {
        let comp = 0, eq = 0;
        for (let i = 0; i < ansVec.length; i++) {
          if (mask && !mask[i]) continue;
          if (!ansVec[i] && !o.vec[i]) continue;
          comp++;
          if (ansVec[i] === o.vec[i]) eq++;
        }
        if (comp >= needComp && (eq / comp) >= 0.85) nearHits.push([eq / comp, o.app_id]);
      }
      if (nearHits.length) {
        nearHits.sort((a, b) => b[0] - a[0]);
        const topPct = nearHits[0][0], isRed = topPct >= 0.95;
        addBatch('B-8', isRed ? 'CRITICAL' : 'MAJOR', 'অন্য আবেদনের সাথে মিল', `${isRed ? '🚩 ' : ''}এই ফর্মের ${toBn(Math.round(topPct * 100))}% উত্তর আরও ${toBn(nearHits.length)}টি ফর্মের সাথে হুবহু এক (আইডি: ${nearHits.slice(0, 4).map(([, id]) => toBn(id)).join(', ')})।`, 'ফর্মগুলো পাশাপাশি খুলে মিলিয়ে দেখুন; সরেজমিনে যাচাই করুন।', isRed ? 'প্রায় হুবহু একই ফর্ম' : null);
      }
      for (const [hv, l4] of curKey.nids) {
        const hitIds = others.filter(o => (o.nids || []).some(([oh]) => oh === hv)).map(o => o.app_id);
        if (hitIds.length) batchNotes.push(`একই NID/জন্ম নিবন্ধন নম্বর (…${toBn(l4)}) আরও ${toBn(hitIds.length)}টি আবেদনে আছে (আইডি: ${hitIds.slice(0, 4).map(toBn).join(', ')}) — যাচাই করুন।`);
      }
      if (curKey.app_id) { try { localStorage.setItem(HKEY, JSON.stringify([curKey, ...others].slice(0, 500))); } catch (e) {} }

      const seenProb = new Set();
      const dedupFindings = findings.sort((a, b) => (SEV_RANK[a.sev] ?? 9) - (SEV_RANK[b.sev] ?? 9)).filter(f => {
        if (seenProb.has(f.prob)) return false;
        seenProb.add(f.prob);
        return true;
      });
      const copyIssuesText = dedupFindings.length ? dedupFindings.map((f, i) => `${toBn(i + 1)}. ${f.prob} (${f.act})`).join('\n') : 'কোনো সমস্যা পাওয়া যায়নি।';

      // Save result to session cache so List Mode buttons show status & quick copy
      setCheckedEntry(raw._url_id || rec.app_id, { status, count: dedupFindings.length, score, copyText: copyIssuesText });

      // Family Composition & Tree
      const totMem = rec.members.length || rec.hh_size || 0;
      const maleCnt = rec.members.filter(m => m.gender === 'M').length;
      const femCnt = rec.members.filter(m => m.gender === 'F').length;
      const u18Cnt = rec.members.filter(m => m.age !== null && m.age < 18).length;
      const REL_GROUPS = [
        ['grandparent', 'দাদা-দাদি / নানা-নানি', 'blood'], ['parent', 'বাবা-মা', 'blood'],
        ['parent_in_law', 'শ্বশুর-শাশুড়ি', 'marriage'], ['sibling', 'ভাই-বোন', 'blood'],
        ['sibling_in_law', 'দেবর / ননদ / শ্যালক-শ্যালিকা', 'marriage'], ['child', 'ছেলে-মেয়ে', 'blood'],
        ['child_in_law', 'ছেলের বউ / জামাতা', 'marriage'], ['sibling_child', 'ভাতিজা-ভাতিজি / ভাগ্নে-ভাগ্নি', 'blood'],
        ['grandchild', 'নাতি-নাতনি', 'blood']
      ];
      const groupedKeys = new Set(['self', 'spouse', ...REL_GROUPS.map(g => g[0])]);
      const otherMems = rec.members.filter(m => !groupedKeys.has(m.rel));
      const fmtPerson = m => `<div style="border:1px solid #cbd5e1;border-left:4px solid ${m.gender === 'F' ? '#c2417b' : (m.gender === 'M' ? '#1d5fa8' : '#7c3aed')};background:#fff;border-radius:6px;padding:4px 8px;text-align:left"><div style="font-weight:700;font-size:12px;color:#0f2942">${esc(nm(m))}</div><div style="font-size:10.5px;color:#64748b">${esc(m.rel_raw || m.rel || 'সদস্য')}${m.age !== null ? ' · ' + toBn(m.age) + ' বছর' : ''}${m.gender ? ' · ' + (m.gender === 'F' ? 'নারী' : (m.gender === 'M' ? 'পুরুষ' : 'হিজড়া')) : ''}</div></div>`;
      const treeGroupsHtml = REL_GROUPS.map(([k, label, kind]) => {
        const lst = rec.members.filter(m => m.rel === k).sort((a, b) => (b.age ?? -1) - (a.age ?? -1));
        if (!lst.length) return '';
        return `<div style="border:${kind === 'marriage' ? '1.5px dashed #b4537a' : '1.5px solid #9db8dc'};background:#f8fafc;border-radius:8px;padding:6px 8px;width:100%"><div style="font-size:11px;color:${kind === 'marriage' ? '#8a2f57' : '#1f4e79'};font-weight:700;margin-bottom:4px">${label} (${toBn(lst.length)})</div><div style="display:flex;flex-direction:column;gap:4px">${lst.map(fmtPerson).join('')}</div></div>`;
      }).filter(Boolean).join('');

      const treeHtml = `
<div style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:6px 2px">
<div style="border:2px solid #1f4e79;background:#eef4ff;border-radius:8px;padding:6px 10px;text-align:center;width:100%">
<div style="font-weight:700;color:#0f2942;font-size:12.5px">${esc(rec.name_bn || 'আবেদনকারী')}</div>
<div style="font-size:10.5px;color:#475569">আবেদনকারী · নিজ${holderAge !== null ? ' · ' + toBn(holderAge) + ' বছর' : ''}${hGen ? ' · ' + (hGen === 'F' ? 'নারী' : 'পুরুষ') : ''}${rec.marital_raw ? ' · ' + esc(rec.marital_raw) : ''}</div>
</div>
${spouseMem ? `<div style="color:#8a2f57;font-size:10.5px;font-weight:700">║ বিবাহ ║</div><div style="width:100%">${fmtPerson(spouseMem)}</div>` : ''}
${treeGroupsHtml}
${otherMems.length ? `<div style="border:1px solid #9aa3ad;background:#f6f7f9;border-radius:8px;padding:6px 8px;width:100%"><div style="font-size:11px;color:#374151;font-weight:700;margin-bottom:4px">অন্যান্য (${toBn(otherMems.length)})</div><div style="display:flex;flex-direction:column;gap:4px">${otherMems.map(fmtPerson).join('')}</div></div>` : ''}
</div>`;

      // Images on page
      const imgs = [...document.querySelectorAll('img')].filter(i => !(i.closest && i.closest('#kn-audit-panel')) && i.src && i.naturalWidth >= 80 && i.naturalHeight >= 40);
      const pImg = imgs.find(i => i.naturalWidth === 180 && i.naturalHeight === 200) || imgs[0];
      const sImg = imgs.find(i => i.naturalWidth === 200 && i.naturalHeight === 80) || imgs[1];
      const hImg = imgs.find(i => i.naturalWidth === 600 && i.naturalHeight === 400) || imgs[2];

      const stMap = {
        NO_ISSUE_FOUND: { bg: '#dcfce7', bd: '#16a34a', tx: '#14532d', t: 'সাংঘর্ষিক তথ্য নেই', pill: '🟢 ঠিক আছে' },
        FIELD_VERIFICATION: { bg: '#fef3c7', bd: '#d97706', tx: '#78350f', t: 'তথ্যে অমিল — যাচাই ও সংশোধন', pill: `🟡 অমিল (${toBn(dedupFindings.length)})` },
        SERIOUS_CONFLICT: { bg: '#fee2e2', bd: '#dc2626', tx: '#7f1d1d', t: 'গুরুতর সাংঘর্ষিক তথ্য — আগে যাচাই করুন', pill: `🔴 গুরুতর (${toBn(dedupFindings.length)})` }
      };
      const stCfg = { ...stMap[status] };
      if (redReasons.length) stCfg.t = '🚩 রেড ফ্ল্যাগ — ' + redReasons.join('; ');
      STATE.currentPillText = stCfg.pill;

      const sevColor = { CRITICAL: '#dc2626', MAJOR: '#d97706', MINOR: '#0284c7', INFO: '#64748b' };
      const nonInfoN = dedupFindings.filter(f => f.sev !== 'INFO').length;
      const smallNote = (status === 'NO_ISSUE_FOUND' && nonInfoN > 0)
        ? `<div style="margin-top:6px;font-size:11.5px;color:#0369a1;background:#e0f2fe;padding:5px 8px;border-radius:6px">দেওয়া তথ্যগুলোর মধ্যে সাংঘর্ষিক কিছু পাওয়া যায়নি। ${toBn(nonInfoN)}টি ছোট অমিল সংশোধন করা যায়।</div>` : '';

      const actionBoxHtml = dedupFindings.length ? dedupFindings.map((f, i) => `
<div style="background:#fff;border:1px solid #e2e8f0;border-left:4px solid ${sevColor[f.sev]};border-radius:8px;padding:9px 10px;margin-bottom:7px">
<div style="display:flex;justify-content:space-between;align-items:center;gap:5px;margin-bottom:3px;flex-wrap:wrap">
<span style="font-size:11px;font-weight:700;color:${sevColor[f.sev]}">${f.code} • ${f.cat}</span>
<span style="font-size:10px;background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;padding:1px 6px;border-radius:999px">${f.who}</span>
</div>
<div style="font-size:12.5px;color:#0f172a;margin-bottom:4px"><b>${toBn(i + 1)}.</b> ${esc(f.prob)}</div>
<div style="font-size:11.5px;color:#1e40af;background:#f8fafc;padding:4px 7px;border-radius:6px"><b>করণীয়:</b> ${esc(f.act)}</div>
</div>`).join('') : `<div style="background:#fff;border:1px solid #e2e8f0;border-left:4px solid #16a34a;border-radius:8px;padding:9px 11px;font-size:12.5px;color:#0f2942"><b style="color:#1b4372">করণীয়:</b> কিছু করতে হবে না।</div>`;

      const incAnaHtml = incomeAnalysis ? `
<div style="background:#fff;border:1px solid #dbe4ee;border-radius:10px;padding:8px 10px;margin-bottom:8px;font-size:12px">
<div style="font-weight:700;color:#1b4372;margin-bottom:3px">আয় বনাম সম্পদ <span style="font-size:10.5px;padding:1px 6px;border-radius:999px;background:${incomeAnalysis.risk === 'উচ্চ' ? '#fee2e2;color:#b91c1c' : (incomeAnalysis.risk === 'মধ্যম' ? '#fef3c7;color:#92400e' : '#dcfce7;color:#166534')}">${incomeAnalysis.decision} (ঝুঁকি: ${incomeAnalysis.risk})</span></div>
<div style="color:#334155">${esc(incomeAnalysis.reason)}</div>
</div>` : '';

      const notesHtml = (batchNotes.length || notes.length) ? `
<div style="background:#fffbeb;border:1px solid #fde68a;border-radius:9px;padding:8px 10px;margin-bottom:8px;font-size:11.5px;color:#78350f">
<div style="font-weight:700;margin-bottom:3px">ℹ️ অতিরিক্ত নোট</div>
${batchNotes.map(n => `<div style="margin-bottom:3px">• <b>${esc(n)}</b></div>`).join('')}
${notes.map(n => `<div style="margin-bottom:2px">• ${esc(n)}</div>`).join('')}
</div>` : '';

      // Quick strip of current page's Preview buttons + Back to List button
      const snap = getSnap();
      const checkedMap = getCheckedMap();
      const quickStripHtml = snap.items && snap.items.length ? `
<div style="background:#fff;border:1px solid #dbe4ee;border-radius:9px;padding:7px 8px;margin-bottom:8px">
<div style="font-size:10.5px;color:#475569;font-weight:700;margin-bottom:5px">পেজ ${toBn(snap.page)} (${toBn(snap.range)}) — দ্রুত প্রিভিউ:</div>
<div style="display:flex;flex-wrap:wrap;gap:4px">
${snap.items.map((it, idx) => {
  const isCur = String(it.id) === String(raw._url_id);
  const c = checkedMap[String(it.id)];
  const dot = c ? (c.status === 'SERIOUS_CONFLICT' ? '🔴' : (c.status === 'FIELD_VERIFICATION' ? '🟡' : '🟢')) : '';
  return `<button class="kn-q-prev" data-idx="${idx}" style="padding:3px 7px;border-radius:6px;font-size:11px;font-weight:700;cursor:pointer;border:1px solid ${isCur ? '#1d4ed8' : '#cbd5e1'};background:${isCur ? '#1d4ed8' : '#f8fafc'};color:${isCur ? '#fff' : '#0f2942'}">${toBn(it.serial)}${dot ? ' ' + dot : ''}</button>`;
}).join('')}
</div>
</div>` : '';

      box.innerHTML = `
<div id="kn-min-pill" style="display:${prefs.minimized ? 'flex' : 'none'};align-items:center;gap:7px;background:linear-gradient(135deg,#1b4372,#2563eb);color:#fff;padding:8px 12px;border-radius:12px;cursor:pointer;user-select:none;font-weight:700;font-size:12px">
<span>🛡️ খানা নিরীক্ষা</span>
<span style="background:rgba(255,255,255,.2);padding:1px 7px;border-radius:999px;font-size:11px">${esc(stCfg.pill)}</span>
<span style="font-size:11px">▲</span>
</div>
<div id="kn-full-wrap" style="display:${prefs.minimized ? 'none' : 'block'}">
<div id="kn-drag-hdr" style="background:linear-gradient(135deg,#1b4372,#2563eb);color:#fff;padding:9px 11px;display:flex;justify-content:space-between;align-items:center;position:sticky;top:0;z-index:5;cursor:move;user-select:none">
<div>
<div style="font-size:13.5px;font-weight:700">🛡️ খানা নিরীক্ষা v1.22</div>
<div style="font-size:10px;color:#dbeafe">টেনে সরাতে পারবেন • ফ্যামিলি কার্ড যাচাই</div>
</div>
<div style="display:flex;gap:5px;align-items:center">
<button id="kn-recheck" title="আবার যাচাই করুন" style="background:#f59e0b;color:#fff;border:0;padding:4px 8px;border-radius:7px;font-weight:700;font-size:11px;cursor:pointer">↻ চেক</button>
<button id="kn-set-btn" title="সেটিংস" style="background:rgba(255,255,255,.18);color:#fff;border:1px solid rgba(255,255,255,.35);padding:3px 7px;border-radius:7px;font-size:13px;cursor:pointer">⚙️</button>
<button id="kn-min-btn" title="ছোট করুন" style="background:rgba(255,255,255,.22);color:#fff;border:1px solid rgba(255,255,255,.4);padding:3px 9px;border-radius:7px;font-weight:700;font-size:13px;cursor:pointer">—</button>
</div>
</div>
<div style="padding:9px">
${buildSettingsHtml()}
<button id="kn-back-list" style="width:100%;margin-bottom:8px;background:linear-gradient(135deg,#0f766e,#0d9488);color:#fff;border:0;padding:8px 10px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer">← তালিকায় ফিরুন${snap.range ? ` (পেজ ${toBn(snap.page)}: ${toBn(snap.range)})` : ''}</button>
<div style="background:#fff;border:1px solid #dbe4ee;border-radius:11px;padding:10px;margin-bottom:9px">
<div style="font-size:15px;font-weight:700;color:#0f2942">${esc(rec.name_bn || 'আবেদনকারী')}</div>
<div style="font-size:11px;color:#64748b;margin-top:1px">${esc(rec.name_en || '')}${rec.name_en ? ' • ' : ''}আইডি ${toBn(rec.app_id || '—')}${rec.upazila || rec.district ? ' • ' + esc([rec.upazila, rec.district].filter(Boolean).join(', ')) : ''}</div>
<div style="margin-top:8px;background:${stCfg.bg};border:1.5px solid ${stCfg.bd};color:${stCfg.tx};border-radius:9px;padding:7px 9px;font-size:13px;font-weight:700;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:4px">
<span>${esc(stCfg.t)}</span>
${dedupFindings.length ? `<span style="font-size:11px;font-weight:600">সমস্যা: ${toBn(dedupFindings.length)}টি • স্কোর: ${toBn(score)}/১০০</span>` : ''}
</div>
${smallNote}
${dedupFindings.length ? `<button id="kn-copy-iss" style="width:100%;margin-top:8px;background:linear-gradient(135deg,#dc2626,#ea580c);color:#fff;border:0;padding:8px 10px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer">📋 সমস্যাগুলো কপি করুন (যাচাইয়ে পেস্টের জন্য)</button>` : ''}
<div style="margin-top:8px">${actionBoxHtml}</div>
</div>
${notesHtml}
${incAnaHtml}
${quickStripHtml}
<div style="background:#fff;border:1px solid #dbe4ee;border-radius:10px;padding:9px;margin-bottom:8px">
<div style="font-weight:700;color:#0f2942;margin-bottom:4px;font-size:12px">খানার গঠন <span style="font-weight:400;color:#64748b;font-size:11px">(সদস্য-তালিকা অনুযায়ী)</span></div>
<div style="font-size:12px;color:#1e293b">মোট: <b>${toBn(totMem)}</b> • পুরুষ: <b>${toBn(maleCnt)}</b> • নারী: <b>${toBn(femCnt)}</b> • শিশু (&lt;১৮): <b>${toBn(u18Cnt)}</b></div>
</div>
<div style="background:#fff;border:1px solid #dbe4ee;border-radius:10px;padding:9px;margin-bottom:8px">
<div style="font-weight:700;color:#0f2942;font-size:12px">পারিবারিক গাছ <span style="font-weight:400;color:#64748b;font-size:11px">(মূলে আবেদনকারী)</span></div>
${treeHtml}
</div>
${(pImg || hImg || sImg) ? `<div style="background:#fff;border:1px solid #dbe4ee;border-radius:10px;padding:9px;margin-bottom:8px">
<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
${pImg ? `<div style="text-align:center"><img src="${pImg.src}" style="height:68px;border-radius:6px;border:1px solid #cbd5e1;display:block"><div style="font-size:10px;color:#475569;margin-top:2px">আবেদনকারী</div></div>` : ''}
${hImg ? `<div style="text-align:center"><img src="${hImg.src}" style="height:68px;border-radius:6px;border:1px solid #cbd5e1;display:block"><div style="font-size:10px;color:#475569;margin-top:2px">বাসা</div></div>` : ''}
${sImg ? `<div style="text-align:center"><img src="${sImg.src}" style="height:42px;border-radius:6px;border:1px solid #cbd5e1;display:block"><div style="font-size:10px;color:#475569;margin-top:2px">স্বাক্ষর</div></div>` : ''}
</div>
</div>` : ''}
<button id="kn-dbg-btn" style="width:100%;background:#fff;color:#1b4372;border:1px solid #cbd5e1;padding:6px;border-radius:8px;font-size:11px;font-weight:600;cursor:pointer">🔍 ডেটা (${toBn(Object.keys(raw).length)})</button>
<pre id="kn-dbg" style="display:none;margin-top:7px;background:#0f172a;color:#93c5fd;padding:8px;border-radius:8px;font-size:10px;max-height:190px;overflow:auto;white-space:pre-wrap"></pre>
</div>`;

      applyBoxGeometry(box);
      bindCommonControls(box);

      box.querySelector('#kn-back-list').onclick = navigateBackToList;
      box.querySelector('#kn-recheck').onclick = () => runPreviewAudit();
      const cIss = box.querySelector('#kn-copy-iss');
      if (cIss) cIss.onclick = () => copyTxt(copyIssuesText, '✓ সমস্যার লেখা কপি হয়েছে — যাচাইয়ে পেস্ট করুন');
      box.querySelectorAll('.kn-q-prev').forEach(btn => {
        btn.onclick = () => {
          const idx = +btn.getAttribute('data-idx');
          if (snap.items && snap.items[idx]) navigateToPreview(snap.items[idx], idx);
        };
      });
      box.querySelector('#kn-dbg-btn').onclick = () => {
        const el = box.querySelector('#kn-dbg');
        if (el.style.display === 'none') {
          el.textContent = JSON.stringify({
            app_id: rec.app_id, status, score, hhScore, dcScore,
            location: rec.location, perm_district: rec.perm_district,
            vue_mem_ok: Boolean(vueData), members_count: rec.members.length,
            member_ages: rec.members.map(m => m.age), member_genders: rec.members.map(m => m.gender),
            dup_msg: rec.dup_msg
          }, null, 2);
          el.style.display = 'block';
        } else el.style.display = 'none';
      };

      STATE.lastAuditUrl = location.href;
    } catch (e) {
      showToast('খানা নিরীক্ষা ত্রুটি: ' + e.message);
    } finally {
      window.__KN_RUNNING__ = false;
    }
  };

  // --- Zero-Click Persistent Route & List Watcher ---
  const syncUI = (forceAudit = false) => {
    if (isPreviewPath()) {
      if (forceAudit || (prefs.autoCheck && STATE.lastAuditUrl !== location.href)) {
        runPreviewAudit();
      } else {
        ensurePanel();
      }
    } else {
      const { items, pg } = readVueListItems();
      const sig = (pg ? pg.range : '') + '|' + items.map(x => x.id + (x.verified ? '1' : '0')).join(',');
      if (STATE.mode !== 'list' || sig !== STATE.lastListSig || !document.getElementById('kn-audit-panel')) {
        STATE.lastListSig = sig;
        renderListMode(false);
      }
    }
  };

  if (!window.__KN_INSTALLED__) {
    window.__KN_INSTALLED__ = true;
    let lastHref = location.href;
    let wasPrev = isPreviewPath();

    window.__KN_WATCHER__ = setInterval(() => {
      const curPrev = isPreviewPath();
      if (location.href !== lastHref) {
        const prevWasPrev = wasPrev;
        lastHref = location.href;
        wasPrev = curPrev;
        if (!curPrev && prevWasPrev) {
          // Returned from Preview to List: keep popup alive and show 1-tap Return button if portal reset to 1-10
          STATE.lastListSig = '';
          const snap = getSnap();
          if (snap.page > 1) setPendingRet({ page: snap.page, start: snap.start, range: snap.range });
          setTimeout(() => syncUI(false), 450);
        } else if (curPrev) {
          STATE.lastAuditUrl = '';
          if (prefs.autoCheck) syncUI(true);
        }
      } else if (!curPrev) {
        // Detect manual page changes or manual verify status updates on the list page
        const { items, pg } = readVueListItems();
        const sig = (pg ? pg.range : '') + '|' + items.map(x => x.id + (x.verified ? '1' : '0')).join(',');
        if (sig !== STATE.lastListSig && !STATE.stepping) {
          STATE.lastListSig = sig;
          renderListMode(false);
        }
      }
    }, 900);

    // Initial launch: ALWAYS open the persistent popup immediately (never silent/hidden)
    prefs.minimized = false;
    savePrefs();
    syncUI(true);
  } else {
    // Re-tapping the bookmarklet restores the popup if minimized
    setMinimized(false);
    syncUI(isPreviewPath());
  }
})();
