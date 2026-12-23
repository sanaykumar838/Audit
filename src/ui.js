(() => {
  const KN = window.KN;
  const U = KN.utils;
  const D = KN.data;
  const R = KN.rules;

  const UI_VERSION = 'v2.6';
  const STYLE_ID = 'kn-v2-style';
  const ROOT_ID = 'kn-v2-root';
  const LIST_KEY = 'kn_v2_last_list';
  const LAST_VIEW_KEY = 'kn_v2_last_viewed';

  let rootEl = null;
  let pollTimer = null;
  let lastPreviewId = null;
  let minimized = false;
  let returning = false;
  let jumping = false;
  let cameFromList = false;
  let currentListPage = 1;
  let returnPage = 1;
  let jumpNotice = '';
  let runSeq = 0;
  let lastResult = null;
  let dragState = null;
  let currentPageRows = [];
  let lastListRenderSig = '';
  const pageItemMap = new Map();

  const fmtText = (s) => U.esc(U.bnText(s == null ? '' : String(s))).replace(/\n/g, '<br>');

  const isIncompleteAddrIssue = (x) => {
    if (!x) return false;
    const code = String(x.code || x.rule || x.id || '').toUpperCase();
    if (code === 'A-1') return true;
    const prob = String(x.problem || '');
    return /ঠিকানা\s*অসম্পূর্ণ/.test(prob) || /গ্রাম\/পা[ড়ড়]া\/বা[ড়ড়]ির\s*পরিচ[য়য়]\s*নেই/.test(prob);
  };

  const loadedAt = (() => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return U.toBnDigits(`${hh}:${mm}`);
  })();

  function detectDataVersion() {
    if (D?.VERSION) return { label: D.VERSION, ok: true };
    if (typeof D?.ensureLookups !== 'function') return { label: 'Zero-API', ok: true };
    if (String(D.ensureLookups).includes('lookupsPromise')) return { label: 'v2.1 (নতুন)', ok: true };
    return { label: 'v2.0 (পুরোনো)', ok: false };
  }

  const CSS = `
#${ROOT_ID}{position:fixed;top:12px;right:12px;width:min(440px,calc(100vw - 24px));max-height:calc(100vh - 24px);z-index:2147483640;font-family:"Kalpurush","Noto Sans Bengali","Nirmala UI",system-ui,sans-serif;color:#111827;font-size:15px;line-height:1.5;display:flex;flex-direction:column;background:#ffffff;border:2px solid #1f4e79;border-radius:12px;box-shadow:0 12px 34px rgba(16,24,40,.28);overflow:hidden}
#${ROOT_ID}.min{width:auto;max-height:none;border-radius:99px}
#${ROOT_ID} *{box-sizing:border-box}
#${ROOT_ID} .kn-hd{background:#1f4e79;color:#fff;padding:8px 12px;display:flex;align-items:center;gap:6px;cursor:move;user-select:none;touch-action:none}
#${ROOT_ID}.min .kn-hd{padding:7px 12px}
#${ROOT_ID} .kn-title{font-weight:700;font-size:15px;flex:1;white-space:nowrap}
#${ROOT_ID} .kn-hbtn{background:rgba(255,255,255,.18);color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:6px;padding:3px 9px;font-size:13px;cursor:pointer;font-family:inherit;font-weight:700;white-space:nowrap}
#${ROOT_ID} .kn-hbtn:hover{background:rgba(255,255,255,.3)}
#${ROOT_ID} .kn-hjump{background:#f59e0b;color:#111827;border:0;border-radius:99px;padding:4px 10px;font-size:13px;cursor:pointer;font-family:inherit;font-weight:700;white-space:nowrap}
#${ROOT_ID} .kn-hjump:hover{background:#d97706;color:#fff}
#${ROOT_ID} .kn-hjump:disabled{opacity:.7;cursor:wait}
#${ROOT_ID} .kn-hide{display:none!important}
#${ROOT_ID}.min #kn-v2-ref{display:none}
#${ROOT_ID} .kn-body{padding:12px;overflow:auto;flex:1;background:#eef2f6}
#${ROOT_ID}.min .kn-body,#${ROOT_ID}.min .kn-ver{display:none}
#${ROOT_ID} .kn-ver{background:#e2e8f0;color:#334155;font-size:12px;padding:4px 10px;border-top:1px solid #cbd5e1;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
#${ROOT_ID} .kn-ver .ok{color:#15803d;font-weight:700}
#${ROOT_ID} .kn-ver .warn{color:#b42318;font-weight:700}
#${ROOT_ID} .kn-card{background:#fff;border:1px solid #c9d2dd;border-radius:10px;padding:12px}
#${ROOT_ID} .kn-run{width:100%;background:#1f4e79;color:#fff;border:0;border-radius:9px;padding:12px 14px;font-size:16px;font-weight:700;cursor:pointer;margin-bottom:8px;font-family:inherit;box-shadow:0 4px 10px rgba(31,78,121,.22)}
#${ROOT_ID} .kn-run:hover{background:#163a5c}
#${ROOT_ID} .kn-run:disabled{opacity:.65;cursor:wait}
#${ROOT_ID} .kn-jump-big{width:100%;background:#d97706;color:#fff;border:0;border-radius:9px;padding:10px 12px;font-size:15px;font-weight:700;cursor:pointer;margin-bottom:8px;font-family:inherit}
#${ROOT_ID} .kn-jump-big:hover{background:#b45309}
#${ROOT_ID} .kn-jump-big:disabled{opacity:.65;cursor:wait}
#${ROOT_ID} .kn-qp{margin:0 0 10px}
#${ROOT_ID} .kn-qp-hd{font-size:13px;font-weight:700;color:#1f4e79;margin:0 0 6px;display:flex;justify-content:space-between;align-items:center}
#${ROOT_ID} .kn-qp-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
#${ROOT_ID} .kn-qp-btn{background:#f1f5f9;color:#0f172a;border:1.5px solid #cbd5e1;border-radius:8px;padding:8px 4px;font-size:14px;font-weight:700;cursor:pointer;font-family:inherit;text-align:center;line-height:1.1}
#${ROOT_ID} .kn-qp-btn:hover{background:#dbeafe;border-color:#1f4e79;color:#1f4e79}
#${ROOT_ID} .kn-qp-btn:active{transform:scale(.96)}
#${ROOT_ID} .kn-qp-btn.last{background:#fef3c7;border-color:#d97706;color:#78350f}
#${ROOT_ID} .kn-last-box{background:#fffbeb;border:1.5px solid #f59e0b;border-radius:8px;padding:8px 10px;font-size:13px;color:#78350f;margin-bottom:8px}
#${ROOT_ID} .kn-last-box b{color:#111827}
#${ROOT_ID} .kn-notice{background:#fef2f2;border:1px solid #fca5a5;color:#991b1b;border-radius:8px;padding:7px 9px;font-size:13px;margin-bottom:8px}
#${ROOT_ID} .kn-hint{text-align:center;color:#475569;font-size:13px;margin:2px 0 10px}
#${ROOT_ID} .kn-back{width:100%;background:#1f7a5c;color:#fff;border:0;border-radius:8px;padding:8px 12px;font-size:15px;font-weight:700;cursor:pointer;margin-bottom:10px;font-family:inherit}
#${ROOT_ID} .kn-back:hover{background:#165e46}
#${ROOT_ID} .kn-back:disabled{opacity:.65;cursor:wait}
#${ROOT_ID} .kn-back.sub{margin-bottom:0}
#${ROOT_ID} h3{margin:0;font-size:20px;color:#111827}
#${ROOT_ID} .muted{color:#374151;font-size:14px}
#${ROOT_ID} .verdict{font-size:18px;font-weight:700;padding:8px 12px;border-radius:8px;margin:10px 0;border:2px solid}
#${ROOT_ID} .verdict.ok{background:#dcfce7;color:#14532d;border-color:#15803d}
#${ROOT_ID} .verdict.bad{background:#ffedd5;color:#7c2d12;border-color:#c2410c}
#${ROOT_ID} .kn-copy{width:100%;background:#c2410c;color:#fff;border:0;border-radius:8px;padding:9px 12px;font-size:15px;font-weight:700;cursor:pointer;margin:0 0 10px;font-family:inherit}
#${ROOT_ID} .kn-copy:hover{background:#9a3412}
#${ROOT_ID} .kn-copy.done{background:#15803d}
#${ROOT_ID} .issue{border:2px solid #c9d2dd;border-left:7px solid #c2410c;border-radius:8px;padding:9px 11px;margin:8px 0;background:#fff}
#${ROOT_ID} .issue.ok{border-left-color:#15803d}
#${ROOT_ID} .issue .lab{font-weight:700;display:inline-block;min-width:62px}
#${ROOT_ID} .issue .p{margin-bottom:6px}
#${ROOT_ID} .issue .a{background:#f3f7fc;border-radius:6px;padding:6px 9px}
#${ROOT_ID} .issue .a .lab{color:#1f4e79}
#${ROOT_ID} .sect{font-size:16px;margin:14px 0 6px;color:#1f4e79;font-weight:700}
#${ROOT_ID} .comp{border:2px solid #c9d2dd;border-radius:8px;padding:8px 12px;margin:8px 0;background:#fff;font-size:14px}
#${ROOT_ID} .comp ul,#${ROOT_ID} .comp ol{margin:4px 0 0;padding-left:20px}
#${ROOT_ID} .risk{font-weight:700;padding:0 8px;border-radius:99px}
#${ROOT_ID} .risk.bad{background:#fde2e1;color:#9a1c12}
#${ROOT_ID} .ft-wrap{overflow-x:auto;padding-bottom:4px}
#${ROOT_ID} .ft{margin:6px 0;min-width:340px}
#${ROOT_ID} .ft .grid{display:grid;grid-template-columns:1fr 1.6fr 1fr;gap:8px;align-items:start}
#${ROOT_ID} .ft .cell{min-height:1px;position:relative}
#${ROOT_ID} .ft .cell.c.down::after{content:"";position:absolute;left:50%;bottom:-8px;height:8px;border-left:3px solid #1d5fa8}
#${ROOT_ID} .ft .grp{border:2px solid #9db8dc;border-radius:8px;padding:4px 6px 6px;background:#fff}
#${ROOT_ID} .ft .grp.blood{border-color:#1d5fa8}
#${ROOT_ID} .ft .grp.marriage{border:2px dashed #b4537a}
#${ROOT_ID} .ft .grp.other{border-color:#9aa3ad;background:#f6f7f9}
#${ROOT_ID} .ft .cap{font-size:12px;font-weight:700;margin:0 0 4px;color:#1f4e79}
#${ROOT_ID} .ft .grp.marriage .cap{color:#8a2f57}
#${ROOT_ID} .ft .grp.other .cap{color:#374151}
#${ROOT_ID} .ft .people{display:flex;flex-wrap:wrap;gap:5px}
#${ROOT_ID} .ft .p{border:1px solid #c9d2dd;border-radius:6px;padding:2px 6px;background:#fff;font-size:12px;line-height:1.3;min-width:82px;max-width:190px}
#${ROOT_ID} .ft .p b{display:block;font-size:13px}
#${ROOT_ID} .ft .p.F{border-left:4px solid #c2417b}
#${ROOT_ID} .ft .p.M{border-left:4px solid #1d5fa8}
#${ROOT_ID} .ft .p.H{border-left:4px solid #7c3aed}
#${ROOT_ID} .ft .couple{display:flex;flex-direction:column;align-items:center;gap:2px}
#${ROOT_ID} .ft .root{border:3px solid #1f4e79;background:#eef4ff}
#${ROOT_ID} .ft .ring{font-weight:700;color:#8a2f57;font-size:12px}
#${ROOT_ID} .ft .legend{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:11px;color:#374151;margin-top:6px}
#${ROOT_ID} .ft .legend i{display:inline-block;width:18px;height:0;vertical-align:middle;margin-right:4px}
#${ROOT_ID} .ft .note{font-size:11px;color:#374151;margin-top:4px}
#${ROOT_ID} .thumbs{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 2px}
#${ROOT_ID} .thumbs figure{margin:0;font-size:12px;color:#374151;text-align:center;max-width:120px}
#${ROOT_ID} .thumbs img{height:82px;max-width:116px;object-fit:cover;border:1px solid #c9d2dd;border-radius:6px;display:block;margin:0 auto 2px;background:#fff}
#${ROOT_ID} .kn-msg{text-align:center;padding:12px 8px;color:#374151;font-size:14px}
#${ROOT_ID} .kn-err{color:#b42318;font-weight:700;text-align:center;padding:12px}
.v-data-table tbody tr.kn-last-row{background:#fef3c7!important;box-shadow:inset 5px 0 0 #d97706!important;transition:background .25s ease}
.v-data-table tbody tr.kn-last-row:hover{background:#fde68a!important}
`;

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  function findListComponent(vm, d = 0) {
    if (!vm || d > 10) return null;
    if (vm.$options?.name === 'FamilyCardAppliedList') return vm;
    for (const c of vm.$children || []) {
      const hit = findListComponent(c, d + 1);
      if (hit) return hit;
    }
    return null;
  }

  function findChildByName(vm, names, d = 0) {
    if (!vm || d > 10) return null;
    const n = String(vm.$options?.name || '').toLowerCase();
    if (names.includes(n)) return vm;
    for (const c of vm.$children || []) {
      const hit = findChildByName(c, names, d + 1);
      if (hit) return hit;
    }
    return null;
  }

  function isOnListPage() {
    return location.pathname.includes('/online-application-family-card/applied');
  }

  function getPreviewId() {
    const m = location.pathname.match(/\/online-application-family-card\/preview\/(\d+)/);
    return m ? m[1] : null;
  }

  function getSavedList() {
    try { return JSON.parse(sessionStorage.getItem(LIST_KEY) || 'null'); } catch (e) { return null; }
  }

  function saveReturnTarget(page, fullPath) {
    const p = Number(page) > 0 ? Number(page) : 1;
    returnPage = p;
    const prev = getSavedList();
    const path = fullPath || prev?.fullPath || '/online-application-family-card/applied';
    try {
      sessionStorage.setItem(LIST_KEY, JSON.stringify({ fullPath: path, page: p, ts: Date.now() }));
    } catch (e) {}
  }

  function getLastViewed() {
    try { return JSON.parse(sessionStorage.getItem(LAST_VIEW_KEY) || 'null'); } catch (e) { return null; }
  }

  function saveLastViewed(patch) {
    const prev = getLastViewed();
    const same = prev && patch.id && String(prev.id) === String(patch.id);
    const merged = Object.assign(same ? { ...prev } : {}, patch, { ts: Date.now() });
    try {
      sessionStorage.setItem(LAST_VIEW_KEY, JSON.stringify(merged));
    } catch (e) {}
    return merged;
  }

  function getPaginationInfo(root) {
    const listVm = findListComponent(root);
    const perPage = Number(listVm?.options?.itemsPerPage) || 10;
    const pagEl = document.querySelector('.v-data-footer__pagination');
    let domPage = null;
    let total = null;
    let startSerial = 1;
    if (pagEl) {
      const txt = U.toAsciiDigits(pagEl.textContent || '');
      const m = txt.match(/(\d+)\s*[-–]\s*(\d+)(?:\s*(?:of|\/|এর)\s*(\d+))?/i);
      if (m) {
        const st = parseInt(m[1], 10);
        if (st >= 1) {
          startSerial = st;
          domPage = Math.floor((st - 1) / perPage) + 1;
        }
        if (m[3]) total = parseInt(m[3], 10);
      }
    }
    const vmPage = Number(listVm?.options?.page) || null;
    return {
      listVm,
      perPage,
      domPage,
      vmPage,
      page: domPage || vmPage || 1,
      startSerial,
      total
    };
  }

  function isTableLoading(listVm) {
    if (listVm && (listVm.loading === true || listVm.isLoading === true)) return true;
    if (document.querySelector('.v-data-table--loading, .v-data-table__progress .v-progress-linear--active')) return true;
    return false;
  }

  function getVisibleDataRows() {
    const rows = [...document.querySelectorAll('.v-data-table tbody tr')];
    return rows.filter((tr) => {
      if (tr.classList.contains('v-data-table__empty-wrapper')) return false;
      if (tr.querySelector('.v-data-table__empty-wrapper')) return false;
      if (tr.querySelectorAll('td').length < 2) return false;
      return true;
    });
  }

  function captureListPageItems(root, startSerial) {
    const isItemArr = (arr) =>
      Array.isArray(arr) &&
      arr.length > 0 &&
      arr[0] &&
      typeof arr[0] === 'object' &&
      arr[0].id != null &&
      ('application_id' in arr[0] || 'name_bn' in arr[0] || 'name_en' in arr[0]);

    let raw = null;
    const listVm = findListComponent(root);
    if (listVm) {
      const dataObj = listVm.$data || listVm;
      for (const key of Object.keys(dataObj)) {
        if (isItemArr(dataObj[key])) { raw = dataObj[key]; break; }
      }
    }
    if (!raw) {
      const tbl = document.querySelector('.v-data-table');
      const v = tbl?.__vue__;
      if (v && isItemArr(v.items)) raw = v.items;
      else if (v && isItemArr(v.$props?.items)) raw = v.$props.items;
    }

    const domRows = getVisibleDataRows();
    const list = [];

    if (raw && raw.length) {
      raw.forEach((it, idx) => {
        const entry = {
          rowIndex: idx,
          id: String(it.id),
          serial: startSerial + idx,
          app_id: U.toAsciiDigits(it.application_id || '').trim(),
          name: String(it.name_bn || it.name_en || '').trim()
        };
        pageItemMap.set(entry.id, entry);
        list.push(entry);
      });
    } else if (domRows.length) {
      domRows.forEach((_, idx) => {
        list.push({
          rowIndex: idx,
          id: '',
          serial: startSerial + idx,
          app_id: '',
          name: ''
        });
      });
    }

    currentPageRows = list;
  }

  function findRowPreviewBtn(tr) {
    if (!tr) return null;
    const candidates = [...tr.querySelectorAll('button, a')];
    return (
      candidates.find((el) => /প্রিভিউ|preview/i.test(el.textContent || '')) ||
      candidates.find((el) => el.querySelector('.mdi-eye, .fa-eye')) ||
      candidates.find((el) => (el.getAttribute('href') || '').includes('/preview/')) ||
      candidates[candidates.length - 1] ||
      null
    );
  }

  function openRowPreview(item) {
    if (!item || jumping || returning || !isOnListPage()) return;
    const root = D.getVueRoot();
    const info = getPaginationInfo(root);
    if (isTableLoading(info.listVm)) return;

    saveReturnTarget(currentListPage, root?.$route?.fullPath);
    if (item.id || item.app_id || item.name) {
      saveLastViewed({
        id: item.id || '',
        serial: item.serial,
        app_id: item.app_id || '',
        name: item.name || ''
      });
    }

    const domRows = getVisibleDataRows();
    let tr = null;
    if (item.app_id) {
      tr = domRows.find((r) => U.toAsciiDigits(r.textContent || '').includes(item.app_id)) || null;
    }
    if (!tr && item.rowIndex >= 0 && item.rowIndex < domRows.length) {
      tr = domRows[item.rowIndex];
    }

    const btn = findRowPreviewBtn(tr);
    if (btn) {
      btn.click();
      return;
    }

    if (item.id) {
      const target = `/online-application-family-card/preview/${item.id}`;
      if (root?.$router && typeof root.$router.push === 'function') {
        Promise.resolve(root.$router.push(target)).catch(() => { location.href = target; });
      } else {
        location.href = target;
      }
    }
  }

  function highlightLastViewedRow(scrollIntoView = false) {
    document.querySelectorAll('.v-data-table tbody tr.kn-last-row').forEach((tr) => {
      tr.classList.remove('kn-last-row');
    });
    if (!isOnListPage()) return false;

    const lv = getLastViewed();
    if (!lv || (!lv.app_id && !lv.name)) return false;

    const rows = document.querySelectorAll('.v-data-table tbody tr');
    for (const tr of rows) {
      const rawTxt = tr.textContent || '';
      const asciiTxt = U.toAsciiDigits(rawTxt);
      const hit = lv.app_id
        ? asciiTxt.includes(lv.app_id)
        : (lv.name && rawTxt.includes(lv.name));
      if (hit) {
        tr.classList.add('kn-last-row');
        if (scrollIntoView) {
          try { tr.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
        }
        return true;
      }
    }
    return false;
  }

  function shouldShowJump() {
    return isOnListPage() && !getPreviewId() && returnPage > 1 && currentListPage !== returnPage;
  }

  function updateHeaderJumpButton() {
    const btn = rootEl?.querySelector('#kn-v2-jump');
    if (!btn) return;
    if (shouldShowJump()) {
      btn.classList.remove('kn-hide');
      btn.disabled = jumping;
      btn.textContent = jumping ? 'যাচ্ছি…' : `↪ পেজ ${U.toBnDigits(returnPage)}`;
    } else {
      btn.classList.add('kn-hide');
    }
  }

  function getListRenderSig(lv) {
    const rowsSig = currentPageRows.map((r) => `${r.serial}:${r.id || r.rowIndex}`).join(',');
    return [
      isOnListPage() ? 1 : 0,
      currentListPage,
      returnPage,
      shouldShowJump() ? 1 : 0,
      jumping ? 1 : 0,
      jumpNotice,
      rowsSig,
      lv?.id || '',
      lv?.app_id || '',
      lv?.serial || '',
      lv?.issues ?? ''
    ].join('|');
  }

  function renderListPanel(force = false) {
    const body = rootEl?.querySelector('#kn-v2-body');
    if (!body || getPreviewId()) return;

    const lv = getLastViewed();
    const sig = getListRenderSig(lv);
    if (!force && sig === lastListRenderSig) return;
    lastListRenderSig = sig;

    const jumpHtml = shouldShowJump()
      ? `<button class="kn-jump-big" id="kn-v2-jump-big" ${jumping ? 'disabled' : ''}>${jumping ? 'পেজ লোড হচ্ছে…' : `↪ শেষ পেজে যান (পেজ ${U.toBnDigits(returnPage)})`}</button>`
      : '';

    let qpHtml = '';
    if (isOnListPage() && currentPageRows.length) {
      const firstS = U.toBnDigits(currentPageRows[0].serial);
      const lastS = U.toBnDigits(currentPageRows[currentPageRows.length - 1].serial);
      const btns = currentPageRows.map((item, idx) => {
        const isLast = !!(
          lv && (
            (lv.id && item.id && String(lv.id) === String(item.id)) ||
            (lv.app_id && item.app_id && lv.app_id === item.app_id)
          )
        );
        const title = item.name ? `${U.toBnDigits(item.serial)}. ${item.name}` : `প্রিভিউ ${U.toBnDigits(item.serial)}`;
        return `<button class="kn-qp-btn${isLast ? ' last' : ''}" data-kn-idx="${idx}" title="${U.esc(title)}">${U.toBnDigits(item.serial)}</button>`;
      }).join('');

      qpHtml = `<div class="kn-qp">
        <div class="kn-qp-hd">
          <span>প্রিভিউ খুলুন (পেজ ${U.toBnDigits(currentListPage)})</span>
          <span>${firstS}–${lastS}</span>
        </div>
        <div class="kn-qp-grid">${btns}</div>
      </div>`;
    }

    let lastHtml = '';
    if (lv && (lv.name || lv.app_id)) {
      const badge = lv.issues === 0
        ? ' · ✅ সমস্যা নেই'
        : (lv.issues > 0 ? ` · ⚠️ ${U.toBnDigits(lv.issues)}টি সমস্যা` : '');
      const serialTxt = lv.serial ? `#${U.toBnDigits(lv.serial)} · ` : '';
      lastHtml = `<div class="kn-last-box">
        শেষ দেখা: <b>${U.esc(lv.name || '—')}</b><br>
        ${serialTxt}${lv.app_id ? `আইডি ${U.toBnDigits(lv.app_id)}` : ''}${badge}
      </div>`;
    }

    const noticeHtml = jumpNotice ? `<div class="kn-notice">${U.esc(jumpNotice)}</div>` : '';
    const idleMsg = qpHtml
      ? ''
      : (isOnListPage()
          ? '<div class="kn-msg">তালিকার নম্বর লোড হচ্ছে…</div>'
          : '<div class="kn-msg">প্রিভিউ পেইজ খুললে এখানে <b>খানা নিরীক্ষা</b> বাটন দেখাবে।</div>');

    body.innerHTML = `<div class="kn-card">
      ${jumpHtml}
      ${noticeHtml}
      ${qpHtml}
      ${lastHtml}
      ${idleMsg}
    </div>`;

    const jb = body.querySelector('#kn-v2-jump-big');
    if (jb) jb.onclick = () => jumpToPage(returnPage);

    body.querySelectorAll('.kn-qp-btn').forEach((btn) => {
      btn.onclick = () => {
        const idx = parseInt(btn.getAttribute('data-kn-idx'), 10);
        if (!Number.isNaN(idx) && currentPageRows[idx]) {
          openRowPreview(currentPageRows[idx]);
        }
      };
    });
  }

  async function jumpToPage(targetPage) {
    if (jumping || !isOnListPage()) return;
    let target = Number(targetPage);
    if (!target || target < 1) return;

    jumping = true;
    jumpNotice = '';
    currentPageRows = [];
    lastListRenderSig = '';
    updateHeaderJumpButton();
    if (!minimized) renderListPanel(true);

    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    try {
      const root = D.getVueRoot();
      let info = getPaginationInfo(root);

      const waitInit = Date.now() + 3500;
      while (Date.now() < waitInit && isTableLoading(info.listVm)) {
        await sleep(150);
        info = getPaginationInfo(root);
      }

      if (info.total && (target - 1) * info.perPage >= info.total) {
        target = Math.max(1, Math.ceil(info.total / info.perPage));
        saveReturnTarget(target);
      }

      if (info.domPage === target) {
        currentListPage = target;
        captureListPageItems(root, info.startSerial);
        highlightLastViewedRow(true);
        return;
      }

      const listVm = info.listVm;
      const tableEl = document.querySelector('.v-data-table');
      const tableVm = tableEl?.__vue__ || findChildByName(listVm || root, ['v-data-table', 'vdatatable']);
      const pagVm = findChildByName(listVm || root, ['v-pagination', 'vpagination']);

      if (listVm && listVm.options && typeof listVm.options === 'object') {
        listVm.options = Object.assign({}, listVm.options, { page: target });
      } else if (tableVm && tableVm.options && typeof tableVm.options === 'object') {
        tableVm.$emit('update:options', Object.assign({}, tableVm.options, { page: target }));
      } else if (pagVm) {
        pagVm.$emit('input', target);
      }

      await sleep(450);
      info = getPaginationInfo(root);

      if (!isTableLoading(listVm) && info.domPage !== target) {
        if (tableVm) {
          const opts = Object.assign({}, listVm?.options || tableVm.options || {}, { page: target });
          tableVm.$emit('update:options', opts);
          tableVm.$emit('update:page', target);
        }
        if (pagVm) pagVm.$emit('input', target);
        await sleep(450);
      }

      const deadline = Date.now() + 6000;
      while (Date.now() < deadline) {
        info = getPaginationInfo(root);
        if (!isTableLoading(listVm) && info.domPage === target) break;
        await sleep(180);
      }

      info = getPaginationInfo(root);
      currentListPage = info.page;

      if (info.domPage === target) {
        captureListPageItems(root, info.startSerial);
        highlightLastViewedRow(true);
      } else {
        jumpNotice = `পেজ ${U.toBnDigits(target)}-এ স্বয়ংক্রিয়ভাবে যাওয়া যায়নি — নিচের তীর (>) চেপে যান।`;
        setMin(false);
      }
    } catch (e) {
      jumpNotice = 'পেজ বদলানো যায়নি — টেবিলের নিচের তীর (>) চেপে যান।';
      setMin(false);
    } finally {
      jumping = false;
      lastListRenderSig = '';
      updateHeaderJumpButton();
      if (!getPreviewId()) renderListPanel(true);
    }
  }

  function getBackLabel() {
    return returnPage > 1
      ? `← তালিকায় ফিরুন (শেষ পেজ: ${U.toBnDigits(returnPage)})`
      : '← তালিকায় ফিরুন';
  }

  function returnToList() {
    if (returning) return;
    returning = true;
    runSeq++;
    lastPreviewId = null;
    lastResult = null;
    currentPageRows = [];
    lastListRenderSig = '';

    const bk = rootEl?.querySelector('#kn-v2-back');
    if (bk) bk.disabled = true;
    setMin(false);
    const body = rootEl?.querySelector('#kn-v2-body');
    if (body) {
      body.innerHTML = '<div class="kn-card"><div class="kn-msg">তালিকায় ফেরা হচ্ছে…</div></div>';
    }

    const saved = getSavedList();
    const root = D.getVueRoot();
    const fallbackPath = saved?.fullPath || '/online-application-family-card/applied';

    const finish = () => {
      setTimeout(() => {
        returning = false;
        if (!getPreviewId()) {
          setMin(!isOnListPage());
          handleListState();
          renderListPanel(true);
          updateHeaderJumpButton();
        }
      }, 550);
    };

    if (cameFromList && window.history.length > 1) {
      if (root?.$router && typeof root.$router.back === 'function') {
        root.$router.back();
      } else {
        history.back();
      }
      finish();
      return;
    }

    if (root?.$router && typeof root.$router.replace === 'function') {
      Promise.resolve(root.$router.replace(fallbackPath)).catch(() => {
        location.href = fallbackPath;
      }).finally(finish);
      return;
    }

    location.href = fallbackPath;
  }

  function setMin(v) {
    minimized = v;
    if (!rootEl) return;
    rootEl.classList.toggle('min', minimized);
    const btn = rootEl.querySelector('#kn-v2-min');
    if (btn) btn.textContent = minimized ? 'খুলুন' : '−';
  }

  function bindDragOnce(handle) {
    const onMove = (e) => {
      if (!dragState || !rootEl) return;
      const pt = e.touches ? e.touches[0] : e;
      const nx = Math.max(4, Math.min(window.innerWidth - 60, dragState.left + (pt.clientX - dragState.x)));
      const ny = Math.max(4, Math.min(window.innerHeight - 44, dragState.top + (pt.clientY - dragState.y)));
      rootEl.style.left = nx + 'px';
      rootEl.style.top = ny + 'px';
      rootEl.style.right = 'auto';
    };
    const onUp = () => { dragState = null; };
    const onDown = (e) => {
      if (e.target.closest('button')) return;
      const pt = e.touches ? e.touches[0] : e;
      const rect = rootEl.getBoundingClientRect();
      dragState = { x: pt.clientX, y: pt.clientY, left: rect.left, top: rect.top };
    };
    handle.addEventListener('mousedown', onDown);
    handle.addEventListener('touchstart', onDown, { passive: true });
    window.addEventListener('mousemove', onMove);
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchend', onUp);
    KN._cleanupDrag = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchend', onUp);
    };
  }

  function renderReadyForPreview(id) {
    setMin(false);
    updateHeaderJumpButton();
    const body = rootEl?.querySelector('#kn-v2-body');
    if (!body) return;

    body.innerHTML = `<div class="kn-card">
      <button class="kn-run" id="kn-v2-run">🛡️ খানা নিরীক্ষা</button>
      <div class="kn-hint">এই আবেদনটি যাচাই করতে উপরের বাটনে চাপুন</div>
      <button class="kn-back sub" id="kn-v2-back">${getBackLabel()}</button>
    </div>`;

    const runBtn = body.querySelector('#kn-v2-run');
    const backBtn = body.querySelector('#kn-v2-back');
    if (runBtn) runBtn.onclick = () => runForPreview(id);
    if (backBtn) backBtn.onclick = returnToList;
  }

  function renderComp(c) {
    if (!c) return '';
    return `<div class="comp"><b>খানার গঠন</b> <span class="muted">(সদস্য-তালিকা অনুযায়ী)</span><ul>
      <li>খানার মোট সদস্য: ${U.bnText(c.total)}</li>
      <li>পুরুষ (ছেলে শিশুসহ): ${U.bnText(c.male)}</li>
      <li>নারী (মেয়ে শিশুসহ): ${U.bnText(c.female)}</li>
      ${c.hijra ? `<li>হিজড়া: ${U.bnText(c.hijra)}</li>` : ''}
      ${c.children !== null && c.children !== undefined ? `<li>এর মধ্যে শিশু (১৮ বছরের কম): ${U.bnText(c.children)}</li>` : ''}
    </ul></div>`;
  }

  function renderIncome(x) {
    if (!x || x.decision !== 'অসামঞ্জস্যপূর্ণ') return '';
    return `<div class="comp"><b>আয় বনাম দামি সম্পদ</b><ol>
      <li>মোট পারিবারিক বার্ষিক আয় (রেমিট্যান্সসহ): ${U.bnText(U.tk(x.household_income))} টাকা${x.remittance ? ' + বিদেশ থেকে অর্থ (পরিমাণ ফরমে নেই)' : ''}</li>
      <li>সিদ্ধান্ত: <b>${U.esc(x.decision)}</b></li>
      <li>ঝুঁকি লেভেল: <span class="risk bad">${U.esc(x.risk)}</span></li>
      <li>বিশদ কারণ: ${fmtText(x.reason)}</li>
    </ol></div>`;
  }

  function renderThumbs(th) {
    if (!th) return '';
    const map = [
      ['photo', 'আবেদনকারীর ছবি'],
      ['house', 'বাসার ছবি (স্বয়ংক্রিয় যাচাই নেই, নিজে দেখে নিন)'],
      ['signature', 'স্বাক্ষর']
    ];
    const items = map.filter(([k]) => th[k]).map(([k, cap]) =>
      `<figure><img src="${U.esc(th[k])}" alt="" loading="lazy" onerror="this.parentElement.style.display='none'"><figcaption>${cap}</figcaption></figure>`
    );
    return items.length ? `<div class="thumbs">${items.join('')}</div>` : '';
  }

  function renderResult(res, id) {
    lastResult = res;
    const xs = res.action_plan || [];
    saveLastViewed({
      id: String(id || lastPreviewId || ''),
      app_id: U.toAsciiDigits(res.application_id || '').trim(),
      name: res.applicant_name || '',
      issues: xs.length
    });

    const body = rootEl.querySelector('#kn-v2-body');
    const listHtml = xs.length
      ? xs.map((x, k) => `<div class="issue">
          <div class="p"><span class="lab">সমস্যা ${U.bnText(k + 1)}:</span> ${fmtText(x.problem)}</div>
          <div class="a"><span class="lab">করণীয়:</span> ${fmtText(x.action)}</div>
        </div>`).join('')
      : `<div class="issue ok"><div class="a"><span class="lab">করণীয়:</span> কিছু করতে হবে না।</div></div>`;

    const copyBtn = xs.length
      ? `<button class="kn-copy" id="kn-v2-copy">📋 সমস্যাগুলো কপি করুন (যাচাইয়ে পেস্টের জন্য)</button>`
      : '';

    body.innerHTML = `<div class="kn-card">
      <button class="kn-back" id="kn-v2-back">${getBackLabel()}</button>
      <h3>${U.esc(res.applicant_name)}</h3>
      <div class="muted">${U.esc(res.applicant_name_en)}${res.applicant_name_en ? ' · ' : ''}আইডি ${U.bnText(res.application_id || '—')}${res.area ? ' · ' + U.esc(res.area) : ''}</div>
      <div class="verdict ${xs.length ? 'bad' : 'ok'}">${xs.length ? `${U.bnText(xs.length)}টি সমস্যা পাওয়া গেছে` : 'কোনো সমস্যা নেই'}</div>
      ${copyBtn}
      ${listHtml}
      ${renderIncome(res.income_asset_analysis)}
      <div class="sect">খানা ও ছবি</div>
      ${renderComp(res.household_composition)}
      ${res.family_tree_html ? `<div class="comp"><b>খানার গঠন — পারিবারিক গাছ</b> <span class="muted">(মূলে আবেদনকারী)</span><div class="ft-wrap">${res.family_tree_html}</div></div>` : ''}
      ${renderThumbs(res.thumbs)}
    </div>`;

    body.scrollTop = 0;
    body.querySelector('#kn-v2-back').onclick = returnToList;
    const cp = body.querySelector('#kn-v2-copy');
    if (cp) {
      cp.onclick = () => {
        const text = xs.map((x, k) => `${U.bnText(k + 1)}. ${U.bnText(x.problem)}`).join('\n');
        const done = () => {
          cp.classList.add('done');
          cp.textContent = '✅ কপি হয়েছে!';
          setTimeout(() => {
            cp.classList.remove('done');
            cp.textContent = '📋 সমস্যাগুলো কপি করুন (যাচাইয়ে পেস্টের জন্য)';
          }, 1800);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
        } else {
          fallbackCopy(text, done);
        }
      };
    }
  }

  function fallbackCopy(text, cb) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    ta.remove();
    cb();
  }

  async function runForPreview(id) {
    const seq = ++runSeq;
    lastPreviewId = id;
    lastResult = null;
    setMin(false);

    const body = rootEl.querySelector('#kn-v2-body');
    body.innerHTML = `<div class="kn-card">
      <button class="kn-back" id="kn-v2-back">${getBackLabel()}</button>
      <div class="kn-msg">আবেদনের তথ্য যাচাই হচ্ছে…</div>
    </div>`;
    const bkLoading = body.querySelector('#kn-v2-back');
    if (bkLoading) bkLoading.onclick = returnToList;

    try {
      const rec = await D.fetchApplication(id);
      if (seq !== runSeq || getPreviewId() !== id) return;
      const res = R.runAudit(rec);
      if (Array.isArray(res?.action_plan)) {
        res.action_plan = res.action_plan.filter((x) => !isIncompleteAddrIssue(x));
      }
      renderResult(res, id);
    } catch (err) {
      if (seq !== runSeq || getPreviewId() !== id) return;
      body.innerHTML = `<div class="kn-card">
        <button class="kn-run" id="kn-v2-run">🛡️ আবার খানা নিরীক্ষা করুন</button>
        <div class="kn-err">যাচাই করা যায়নি: ${U.esc(err && err.message ? err.message : err)}</div>
        <button class="kn-back sub" id="kn-v2-back">${getBackLabel()}</button>
      </div>`;
      const runBtn = body.querySelector('#kn-v2-run');
      const bk = body.querySelector('#kn-v2-back');
      if (runBtn) runBtn.onclick = () => runForPreview(id);
      if (bk) bk.onclick = returnToList;
    }
  }

  function handleListState() {
    if (!isOnListPage() || jumping) return;
    cameFromList = true;
    const root = D.getVueRoot();
    const info = getPaginationInfo(root);
    currentListPage = info.page;
    if (!isTableLoading(info.listVm) && (info.domPage || getVisibleDataRows().length)) {
      captureListPageItems(root, info.startSerial);
    }
    highlightLastViewedRow(false);
    updateHeaderJumpButton();
    if (!minimized) renderListPanel(false);
  }

  function tick() {
    if (!rootEl || returning) return;
    const pid = getPreviewId();
    if (pid) {
      if (pid !== lastPreviewId) {
        runSeq++;
        jumpNotice = '';
        currentPageRows = [];
        lastListRenderSig = '';
        if (cameFromList) {
          const root = D.getVueRoot();
          saveReturnTarget(currentListPage, root?.$route?.fullPath);
        }
        const fromTable = pageItemMap.get(String(pid));
        if (fromTable) {
          saveLastViewed(fromTable);
        } else {
          saveLastViewed({ id: String(pid) });
        }
        lastPreviewId = pid;
        lastResult = null;
        renderReadyForPreview(pid);
      }
    } else if (lastPreviewId !== null) {
      runSeq++;
      lastPreviewId = null;
      lastResult = null;
      currentPageRows = [];
      lastListRenderSig = '';
      setMin(!isOnListPage());
      handleListState();
      renderListPanel(true);
      updateHeaderJumpButton();
    } else {
      handleListState();
    }
  }

  function buildShell() {
    injectStyle();
    const old = document.getElementById(ROOT_ID);
    if (old) old.remove();
    const dv = detectDataVersion();
    rootEl = document.createElement('div');
    rootEl.id = ROOT_ID;
    rootEl.innerHTML = `
      <div class="kn-hd" id="kn-v2-drag">
        <span class="kn-title">🛡️ খানা নিরীক্ষা ${UI_VERSION}</span>
        <button class="kn-hjump kn-hide" id="kn-v2-jump"></button>
        <button class="kn-hbtn" id="kn-v2-ref" title="আবার যাচাই করুন">↻</button>
        <button class="kn-hbtn" id="kn-v2-min">−</button>
      </div>
      <div class="kn-body" id="kn-v2-body"></div>
      <div class="kn-ver" id="kn-v2-ver">
        <span>UI: <b>${UI_VERSION}</b> · Data: <span class="${dv.ok ? 'ok' : 'warn'}">${U.esc(dv.label)}</span></span>
        <span>লোড: ${loadedAt}</span>
      </div>
    `;
    document.body.appendChild(rootEl);
    bindDragOnce(rootEl.querySelector('#kn-v2-drag'));
    rootEl.querySelector('#kn-v2-jump').onclick = () => jumpToPage(returnPage);
    rootEl.querySelector('#kn-v2-min').onclick = () => {
      setMin(!minimized);
      if (!minimized && !getPreviewId()) renderListPanel(true);
    };
    rootEl.querySelector('#kn-v2-ref').onclick = () => {
      const pid = getPreviewId();
      if (pid) runForPreview(pid);
    };
  }

  KN.version = UI_VERSION;
  KN.ui = {
    init() {
      const saved = getSavedList();
      if (saved && Number(saved.page) > 1) returnPage = Number(saved.page);
      buildShell();
      const pid = getPreviewId();
      if (pid) {
        lastPreviewId = pid;
        renderReadyForPreview(pid);
      } else {
        setMin(!isOnListPage());
        handleListState();
        renderListPanel(true);
        updateHeaderJumpButton();
      }
      pollTimer = setInterval(tick, 450);
    }
  };

  KN.destroy = () => {
    runSeq++;
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (KN._cleanupDrag) { KN._cleanupDrag(); KN._cleanupDrag = null; }
    document.querySelectorAll('.v-data-table tbody tr.kn-last-row').forEach((tr) => {
      tr.classList.remove('kn-last-row');
    });
    const el = document.getElementById(ROOT_ID);
    if (el) el.remove();
    const st = document.getElementById(STYLE_ID);
    if (st) st.remove();
    rootEl = null;
  };
})();
