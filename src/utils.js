(() => {
  const U = {};

  const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
  const MARKS = new Set([...'ঁ়ািীুূৃৄেৈোৌ্ৗ\u200c\u200d']);
  const NUM_IN_TEXT = /(?<![A-Za-z0-9_.])(?<![A-Za-z0-9]-)\d+(?:[.,]\d+)*(?![A-Za-z0-9_.])(?!-[A-Za-z0-9])/g;

  U.toAsciiDigits = (s) => (s === null || s === undefined)
    ? ''
    : String(s).replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));

  U.toBnDigits = (s) => (s === null || s === undefined)
    ? ''
    : String(s).replace(/[0-9]/g, (d) => BN_DIGITS[+d]);

  U.bnText = (s) => (s === null || s === undefined)
    ? ''
    : String(s).replace(NUM_IN_TEXT, (m) => U.toBnDigits(m));

  U.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  U.t = (s) => U.bnText(U.esc(s));

  U.tk = (n) => {
    const s = String(Math.round(Number(n) || 0));
    if (s.length <= 3) return s;
    const neg = s.startsWith('-');
    const body = neg ? s.slice(1) : s;
    if (body.length <= 3) return s;
    const tail = body.slice(-3);
    let head = body.slice(0, -3);
    const parts = [];
    while (head.length > 2) {
      parts.unshift(head.slice(-2));
      head = head.slice(0, -2);
    }
    const res = [head, ...parts, tail].filter(Boolean).join(',');
    return neg ? '-' + res : res;
  };

  U.nm = (x) => {
    if (!x) return '';
    return x.name_bn || x.name_en || ('লাইন ' + x.line);
  };

  U.parseIntBn = (s) => {
    if (s === null || s === undefined || s === '') return null;
    const m = U.toAsciiDigits(s).replace(/,/g, '').match(/-?\d+/);
    return m ? parseInt(m[0], 10) : null;
  };

  U.skeleton = (s) => {
    let t = U.toAsciiDigits(s || '').normalize('NFC').toLowerCase();
    t = t.replace(/য়/g, 'য').replace(/ড়/g, 'ড').replace(/ঢ়/g, 'ঢ');
    let out = '';
    for (const ch of t) {
      if (MARKS.has(ch)) continue;
      if (/[\p{L}\p{N}]/u.test(ch) || ch === 'ং' || ch === 'ঃ') out += ch;
    }
    return out;
  };

  // Port of Python difflib.SequenceMatcher.ratio()
  U.seqRatio = (a, b) => {
    if (!a && !b) return 1.0;
    if (!a || !b) return 0.0;
    if (a === b) return 1.0;

    const findLongest = (alo, ahi, blo, bhi) => {
      let bestI = alo, bestJ = blo, bestSize = 0;
      let j2len = new Map();
      for (let i = alo; i < ahi; i++) {
        const newj2len = new Map();
        const ch = a[i];
        for (let j = blo; j < bhi; j++) {
          if (b[j] === ch) {
            const k = (j2len.get(j - 1) || 0) + 1;
            newj2len.set(j, k);
            if (k > bestSize) {
              bestI = i - k + 1;
              bestJ = j - k + 1;
              bestSize = k;
            }
          }
        }
        j2len = newj2len;
      }
      return [bestI, bestJ, bestSize];
    };

    let matches = 0;
    const stack = [[0, a.length, 0, b.length]];
    while (stack.length) {
      const [alo, ahi, blo, bhi] = stack.pop();
      const [i, j, k] = findLongest(alo, ahi, blo, bhi);
      if (k > 0) {
        matches += k;
        if (alo < i && blo < j) stack.push([alo, i, blo, j]);
        if (i + k < ahi && j + k < bhi) stack.push([i + k, ahi, j + k, bhi]);
      }
    }
    return (2.0 * matches) / (a.length + b.length);
  };

  U.similarity = (a, b) => {
    const sa = U.skeleton(a);
    const sb = U.skeleton(b);
    if (!sa || !sb) return 0.0;
    if (sa === sb) return 1.0;
    let r = U.seqRatio(sa, sb);
    if (sa.includes(sb) || sb.includes(sa)) {
      const boost = 0.85 * Math.min(sa.length, sb.length) / Math.max(sa.length, sb.length) + 0.15;
      if (boost > r) r = boost;
    }
    return r;
  };

  U.bestOption = (value, options, cutoff = 0.55) => {
    let best = null;
    let score = 0.0;
    for (const [code, aliases] of Object.entries(options)) {
      for (const alias of aliases) {
        const sc = U.similarity(value, alias);
        if (sc > score) {
          score = sc;
          best = code;
        }
      }
    }
    return score >= cutoff ? [best, score] : [null, score];
  };

  U.isNa = (v) => {
    if (v === null || v === undefined) return true;
    const s = String(v).trim();
    if (!s) return true;
    if (s.includes('েযাজ নয়') || s.includes('প্রযোজ্য নয়')) return true;
    const sk = U.skeleton(s);
    return sk === 'যজনয' || sk === 'পরযজযনয';
  };

  // ---- Date & Time helpers (bntext.pyc + ISO API dates) ----
  const BN_MONTHS = [
    ['ফেব্রু', 2], ['জানু', 1], ['মার্চ', 3], ['এপ্রি', 4], ['অক্টো', 10],
    ['জুলা', 7], ['িডেস', 12], ['ডিসে', 12], ['মাচ', 3], ['এিপ', 4],
    ['জুন', 6], ['নেভ', 11], ['নভে', 11], ['েফ', 2], ['েম', 5],
    ['মে', 5], ['আগ', 8], ['সে', 9], ['েস', 9], ['অে', 10]
  ];
  const EN_MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

  U.validDate = (y, mo, d) => {
    if (!Number.isInteger(y) || !Number.isInteger(mo) || !Number.isInteger(d)) return null;
    if (y < 1800 || y > 2200 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d) {
      return [y, mo, d];
    }
    return null;
  };

  const extractDateParts = (s) => {
    if (!s) return null;
    const t = U.toAsciiDigits(s).trim();
    // ISO YYYY-MM-DD
    const iso = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (iso) return [+iso[1], +iso[2], +iso[3]];
    // DD Month YYYY
    const mWord = t.match(/(\d{1,2})\s+(\S+)\s+(\d{4})/);
    if (mWord) {
      const w = mWord[2].replace(/^[.,]+|[.,]+$/g, '');
      let mon = null;
      for (const [stem, val] of BN_MONTHS) {
        if (w.startsWith(stem)) { mon = val; break; }
      }
      if (mon === null) mon = EN_MONTHS[w.slice(0, 3).toLowerCase()] || null;
      if (mon !== null) return [+mWord[3], mon, +mWord[1]];
    }
    // DD-MM-YYYY or DD/MM/YYYY
    const mNum = t.match(/(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
    if (mNum) return [+mNum[3], +mNum[2], +mNum[1]];
    return null;
  };

  U.parseDate = (s) => {
    const p = extractDateParts(s);
    return p ? U.validDate(p[0], p[1], p[2]) : null;
  };

  U.isImpossibleDate = (s) => {
    const p = extractDateParts(s);
    return Boolean(p) && U.validDate(p[0], p[1], p[2]) === null;
  };

  U.parseIsoToBdt = (raw) => {
    if (!raw) return null;
    const s = String(raw).trim();
    const dt = new Date(s);
    if (isNaN(dt.getTime())) {
      const d = U.parseDate(s);
      return d ? { y: d[0], mo: d[1], d: d[2], hh: 12, mi: 0, refDate: d, timeBn: '' } : null;
    }
    // Convert UTC timestamp to Bangladesh Time (UTC+6)
    const bdt = new Date(dt.getTime() + 6 * 3600 * 1000);
    const y = bdt.getUTCFullYear();
    const mo = bdt.getUTCMonth() + 1;
    const d = bdt.getUTCDate();
    const hh = bdt.getUTCHours();
    const mi = bdt.getUTCMinutes();
    const h12 = hh % 12 === 0 ? 12 : hh % 12;
    const ampm = hh >= 12 ? 'পিএম' : 'এএম';
    const pad2 = (v) => String(v).padStart(2, '0');
    const timeBn = `${U.toBnDigits(pad2(h12))}:${U.toBnDigits(pad2(mi))} ${ampm}`;
    return { y, mo, d, hh, mi, refDate: [y, mo, d], timeBn };
  };

  U.ageOn = (dob, ref) => {
    if (!dob || !ref) return null;
    const [y, mo, d] = dob;
    const [ry, rmo, rd] = ref;
    return (ry - y) - ((rmo < mo || (rmo === mo && rd < d)) ? 1 : 0);
  };

  // ---- Rule Helpers (rules.pyc exact port) ----
  U.idYear = (no, refYear) => {
    if (!no || no.length !== 17 || !/^\d{4}/.test(no)) return null;
    const y = parseInt(no.slice(0, 4), 10);
    return (y >= 1900 && y <= refYear + 1) ? y : null;
  };

  U.eduYears = (s) => {
    const t = String(s || '');
    if (!t.trim() || t.includes('প্রযোজ্য')) return null;
    if (t.includes('স্নাতকোত্তর') || t.includes('কামিল')) return 16;
    if (t.includes('স্নাতক') || t.includes('ফাজিল')) return 14;
    if (t.includes('এইচএসসি') || t.includes('আলিম') || t.includes('উচ্চ মাধ্যমিক') || t.includes('ডিপ্লোমা')) return 12;
    if (t.includes('এসএসসি') || t.includes('দাখিল') || t.includes('মাধ্যমিক')) return 10;
    if (['প্লে', 'নার্সারি', 'কেজি', 'প্রাক'].some((k) => t.includes(k))) return 0;
    const m = U.toAsciiDigits(t).match(/\d+/);
    if (!m) return null;
    const n = parseInt(m[0], 10);
    return t.includes('শিক্ষার্থী') ? Math.max(0, n - 1) : n;
  };

  U.phoneProblem = (no) => {
    let n = U.toAsciiDigits(no || '').replace(/\D/g, '');
    if (n.startsWith('880')) n = n.slice(2);
    if (!/^01[3-9]\d{8}$/.test(n)) return true;
    const tail = n.slice(3);
    if (new Set(tail).size === 1) return true;
    if ('0123456789'.includes(tail) || '9876543210'.includes(tail)) return true;
    return new Set(n.slice(2)).size <= 2;
  };

  const PLACEHOLDER_RX = /^(test|testing|abc|abcd|xyz|asdf|qwerty|demo|sample|name|nam|na|none|nil|x+|ক+|খ+|অ+|[.\-_\/,\s]+|\d+)$/i;
  U.placeholder = (v) => {
    const t = String(v || '').trim();
    if (!t || U.isNa(t)) return false;
    return PLACEHOLDER_RX.test(t) || (U.skeleton(t).length === 0 && !/[A-Za-z]{2}/.test(t));
  };

  const MALE_T = /^\s*(মোঃ|মো:|মোহাম্মদ|মুহাম্মদ|মোহাম্মাদ|md(?:\.|\b)|mohammad|mohammed|muhammad)/i;
  const FEMALE_T = /^\s*(মোছাঃ|মোসাঃ|মোছা:|মোসা:|মোছাম্মৎ|মোসাম্মৎ|মোসাম্মাত|মিসেস|mst(?:\.|\b)|mosammat|mrs(?:\.|\b))/i;
  U.titleGender = (name) => {
    if (!name) return null;
    if (FEMALE_T.test(name)) return 'F';
    if (MALE_T.test(name)) return 'M';
    return null;
  };

  // ---- Bangla / English Name Transliteration (translit.pyc exact port) ----
  const BN_CLS = {};
  const BN_GROUPS = {
    K: 'কখ', G: 'গঘ', C: 'চছজঝযশষস', T: 'টঠতথৎ', D: 'ডঢদধ',
    N: 'নণঙংঞ', P: 'পফ', B: 'বভ', M: 'ম', R: 'রঋড়ঢ়', L: 'ল', H: 'হঃ'
  };
  for (const [cls, letters] of Object.entries(BN_GROUPS)) {
    for (const ch of letters) BN_CLS[ch] = cls;
  }
  const EN_CLS = [
    ['chh', 'C'], ['kh', 'K'], ['gh', 'G'], ['ch', 'C'], ['jh', 'C'], ['sh', 'C'],
    ['th', 'T'], ['dh', 'D'], ['ph', 'P'], ['bh', 'B'], ['ng', 'N'], ['ck', 'K'],
    ['x', 'KC'], ['q', 'K'], ['k', 'K'], ['g', 'G'], ['c', 'C'], ['j', 'C'],
    ['z', 'C'], ['s', 'C'], ['t', 'T'], ['d', 'D'], ['n', 'N'], ['p', 'P'],
    ['f', 'P'], ['b', 'B'], ['v', 'B'], ['m', 'M'], ['r', 'R'], ['l', 'L'], ['h', 'H']
  ];
  const TITLES_BN = /^\s*(?:মোছাঃ|মোসাঃ|মোছা:|মোসা:|মোঃ|মো:|ডাঃ|ডা:|(?:মোছাম্মৎ|মোসাম্মৎ|মোসাম্মাত|মোছা|মোসা|মোহাম্মদ|মুহাম্মদ|মোহাম্মাদ|মৃত|মৃৃত|মরহুম|মরহুমা|শেখ|সৈয়দ)(?![\u0980-\u09ff]))\s*/;
  const TITLES_EN = /^\s*(mst|mosammat|mosammet|most|md|moh?amm?[aeo]d|muhamm?[ae]d|mohd|late|sk|sheikh|syed|dr|mrs|ms|mr)\b\.?\s*/i;
  const MALE_BN = new Set(['উদ্দীন', 'মিঞা', 'উদ্দিন', 'মিয়া', 'হোসেন', 'হোসাইন']);
  const FEMALE_BN = new Set(['নেছা', 'বেগম', 'খাতুন', 'আখতার', 'নেসা', 'বিবি', 'খানম', 'আক্তার']);
  const MALE_EN = new Set(['mian', 'hossen', 'miya', 'hosen', 'uddin', 'hussain', 'miah', 'uddeen', 'hossain', 'mia']);
  const FEMALE_EN = new Set(['bibi', 'akhtar', 'aktar', 'akter', 'khatoon', 'nesa', 'begum', 'khanom', 'khatun', 'nessa', 'khanam', 'nisa', 'akhter']);

  const stripRx = (t, rx) => {
    let s = String(t || '').trim();
    for (let i = 0; i < 3; i++) s = s.replace(rx, '');
    return s;
  };
  const bnClean = (name) => {
    let t = String(name || '');
    t = t.replace(/(?<![\u0980-\u09ff])আ[ঃ:]\s*/g, 'আব্দুল ');
    t = t.replace(/আু/g, 'আব্দু');
    return stripRx(t, TITLES_BN);
  };
  const bnClasses = (name, stripped = false) => {
    const t = (stripped ? String(name || '') : bnClean(name)).replace(/য়/g, 'য\u09bc');
    const out = [];
    for (let n = 0; n < t.length; n++) {
      const ch = t[n];
      let c = null;
      if (n + 1 < t.length && t[n + 1] === '\u09bc' && (ch === 'য' || ch === 'ড' || ch === 'ঢ')) {
        c = ch === 'য' ? null : 'R';
      } else if (ch === 'য' && n > 0 && t[n - 1] === '্') {
        continue;
      } else {
        c = BN_CLS[ch] || null;
      }
      if (c && (!out.length || out[out.length - 1] !== c)) out.push(c);
    }
    return out.join('');
  };
  const enClasses = (name, stripped = false) => {
    const t = (stripped ? String(name || '') : stripRx(name, TITLES_EN)).toLowerCase().replace(/[^a-z]/g, '');
    const out = [];
    let n = 0;
    while (n < t.length) {
      let matched = false;
      for (const [g, c] of EN_CLS) {
        if (t.startsWith(g, n)) {
          for (const x of c) {
            if (!out.length || out[out.length - 1] !== x) out.push(x);
          }
          n += g.length;
          matched = true;
          break;
        }
      }
      if (!matched) n += 1;
    }
    return out.join('');
  };

  U.nameMatch = (bn, en) => {
    const a = bnClasses(bn);
    const b = enClasses(en);
    if (Math.max(a.length, b.length) < 3 || Math.min(a.length, b.length) < 2) return null;
    let sim = U.seqRatio(a, b);
    const pa = bnClean(bn).split(/[\s.,]+/).filter((w) => bnClasses(w, true));
    const pe = stripRx(en, TITLES_EN).split(/[\s.,]+/).filter((w) => enClasses(w, true));
    if (pa.length === pe.length && pe.length >= 2) {
      for (let i = 0; i < pa.length; i++) {
        const x = pa[i], y = pe[i];
        const yl = y.toLowerCase();
        if ((MALE_BN.has(x) && FEMALE_EN.has(yl)) || (FEMALE_BN.has(x) && MALE_EN.has(yl))) return 0.0;
        const cx = bnClasses(x, true);
        const cy = enClasses(y, true);
        if (Math.min(cx.length, cy.length) >= 2) {
          const r = U.seqRatio(cx, cy);
          if (r < 0.5) sim = Math.min(sim, r);
        }
      }
    }
    return sim;
  };

  // ---- Family Tree HTML (familytree.pyc exact port) ----
  const FT_GROUPS = {
    grandparents: [2, 'c', 'দাদা-দাদি / নানা-নানি', 'blood'],
    parents: [1, 'c', 'বাবা-মা', 'blood'],
    in_laws: [1, 'r', 'শ্বশুর-শাশুড়ি (স্বামীর বাবা-মা)', 'marriage'],
    siblings: [0, 'l', 'ভাই-বোন', 'blood'],
    spouse_siblings: [0, 'r', 'দেবর / ননদ / শ্যালক-শ্যালিকা', 'marriage'],
    sibling_children: [-1, 'l', 'ভাতিজা-ভাতিজি / ভাগ্নে-ভাগ্নি', 'blood'],
    children: [-1, 'c', 'ছেলে-মেয়ে', 'blood'],
    children_spouses: [-1, 'r', 'ছেলের বউ / জামাতা', 'marriage'],
    grandchildren: [-2, 'c', 'নাতি-নাতনি', 'blood']
  };
  const FT_REL_GROUP = {
    grandparent: 'grandparents', parent: 'parents', parent_in_law: 'in_laws',
    sibling: 'siblings', sibling_in_law: 'spouse_siblings', sibling_child: 'sibling_children',
    child: 'children', child_in_law: 'children_spouses', grandchild: 'grandchildren'
  };
  const GENDER_BN = { F: 'নারী', M: 'পুরুষ', H: 'হিজড়া' };
  const MARITAL_BN = { married: 'বিবাহিত', single: 'অবিবাহিত', widowed: 'বিধবা/বিপত্নীক', divorced: 'তালাকপ্রাপ্ত', separated: 'বিচ্ছিন্ন' };
  const WIDOWED_BN = { F: 'বিধবা', M: 'বিপত্নীক' };

  const ftEsc = (v) => (v === null || v === undefined) ? '' : U.esc(U.toBnDigits(String(v)));
  const ftPerson = (m, isRoot = false) => {
    const bits = [];
    if (m.relation_raw) bits.push(m.relation_raw);
    if (m.age !== null && m.age !== undefined) bits.push(`${m.age} বছর`);
    if (GENDER_BN[m.gender]) bits.push(GENDER_BN[m.gender]);
    if (MARITAL_BN[m.marital] && (isRoot || m.age === null || m.age === undefined || m.age >= 18)) {
      bits.push(m.marital === 'widowed' ? (WIDOWED_BN[m.gender] || MARITAL_BN.widowed) : MARITAL_BN[m.marital]);
    }
    const g = m.gender || '';
    const name = m.name_bn || m.name_en || '—';
    const prefix = isRoot ? 'আবেদনকারী · ' : '';
    return `<div class="p ${g}${isRoot ? ' root' : ''}"><b>${ftEsc(name)}</b>${ftEsc(prefix + bits.join(' · '))}</div>`;
  };
  const ftGroup = (key, people) => {
    const [, , cap, kind] = FT_GROUPS[key];
    return `<div class="grp ${kind}"><div class="cap">${ftEsc(cap)} (${ftEsc(people.length)})</div><div class="people">${people.map((p) => ftPerson(p, false)).join('')}</div></div>`;
  };

  U.renderFamilyTreeHtml = (members) => {
    if (!members || !members.length) return '';
    const root = members.find((m) => m.relation === 'self') || members[0];
    const groups = {};
    for (const k of Object.keys(FT_GROUPS)) groups[k] = [];
    const spouse = [];
    const others = [];
    for (const m of members) {
      if (m === root) continue;
      if (m.relation === 'spouse') spouse.push(m);
      else if (FT_REL_GROUP[m.relation]) groups[FT_REL_GROUP[m.relation]].push(m);
      else others.push(m);
    }
    const oldFirst = (a, b) => ((b.age ?? -1) - (a.age ?? -1));
    for (const k of Object.keys(groups)) groups[k].sort(oldFirst);
    others.sort(oldFirst);

    const gens = [2, 1, 0, -1, -2];
    const centreRows = gens.filter((gen) => gen === 0 || Object.entries(FT_GROUPS).some(([k, v]) => v[0] === gen && v[1] === 'c' && groups[k].length));
    const rows = [];
    for (const gen of gens) {
      const cells = { l: '', c: '', r: '' };
      for (const [k, [gg, col]] of Object.entries(FT_GROUPS)) {
        if (gg === gen && groups[k].length) cells[col] = ftGroup(k, groups[k]);
      }
      if (gen === 0) {
        let couple = ftPerson(root, true);
        for (const sp of spouse) {
          couple += '<span class="ring" title="বৈবাহিক সম্পর্ক">║ বিবাহ ║</span>' + ftPerson(sp, false);
        }
        cells.c = `<div class="grp blood" style="border-width:0;background:none;padding:0"><div class="couple">${couple}</div></div>`;
      }
      if (!cells.l && !cells.c && !cells.r) continue;
      const hasBelow = centreRows.some((x) => x < gen);
      const down = Boolean(cells.c) && hasBelow && centreRows.includes(gen);
      for (const col of ['l', 'c', 'r']) {
        rows.push(`<div class="cell ${col}${col === 'c' && down ? ' down' : ''}">${cells[col]}</div>`);
      }
    }
    const othersHtml = others.length
      ? `<div class="grp other" style="margin-top:8px"><div class="cap">অন্যান্য সদস্য (${ftEsc(others.length)})</div><div class="people">${others.map((p) => ftPerson(p, false)).join('')}</div></div>`
      : '';
    const note = ((groups.grandchildren.length && groups.children.length > 1) || (groups.children_spouses.length && groups.children.length))
      ? '<div class="note">কোন নাতি-নাতনি কোন সন্তানের, বা কোন ছেলের বউ/জামাতা কার স্বামী-স্ত্রী — ফরমে লেখা থাকে না, তাই দল হিসেবে দেখানো হয়েছে।</div>'
      : '';
    const legend = '<div class="legend"><span><i style="border-top:3px solid #1d5fa8"></i>রক্ত / জন্মগত সম্পর্ক</span><span><i style="border-top:3px dashed #b4537a"></i>বৈবাহিক সম্পর্ক</span><span><i style="border-top:3px solid #9aa3ad"></i>অন্যান্য</span><span>বাঁয়ে: আবেদনকারীর বাবার বাড়ির দিক · মাঝে: আবেদনকারী, তাঁর বাবা-মা ও সন্তানেরা · ডানে: স্বামীর দিক</span></div>';
    return `<div class="ft"><div class="grid">${rows.join('')}</div>${othersHtml}${note}${legend}</div>`;
  };

  window.KN.utils = U;
})();
