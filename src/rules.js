(() => {
  const KN = window.KN;
  const U = KN.utils;
  const D = KN.data;

  const H_ASSETS = new Set(['computer', 'motorcycle', 'fridge', 'pump', 'sofa', 'dining_table', 'tiller']);
  const ASSET_PRICE = {
    computer: 40000, motorcycle: 150000, fridge: 35000,
    pump: 30000, sofa: 25000, dining_table: 20000, tiller: 150000
  };
  const CONSUMER_DURABLES = new Set([
    'mobile', 'bed', 'bicycle', 'heater', 'camera', 'carpet', 'sofa', 'car',
    'computer', 'motorcycle', 'fridge', 'almirah', 'dish', 'fan', 'tv', 'dining_table'
  ]);
  const PARADOX_MIN_DURABLES = 6;
  const SALARIED_OCC = new Set(['garment', 'private_job', 'govt_job']);
  const WORK_OCC = new Set(['transport', 'garment', 'govt_job', 'rickshaw', 'day_labor', 'hotel', 'business', 'farming', 'private_job']);
  const LOW_PAY_OCC = new Set(['day_labor', 'domestic', 'rickshaw']);
  const DAY_WAGE_FLOOR = 500;
  const MIN_WORK_DAYS = 60;
  const WORK_DAYS_YEAR = 300;
  const LOW_PAY_HIGH_INCOME = 360000;
  const CROWD_PPR = 7;
  const MOTHER_GAP = 12;
  const CHILD_AGE = 18;
  const SEV_ORDER = { CRITICAL: 0, MAJOR: 1, MINOR: 2, INFO: 3 };

  const GENERIC_ADDR = new Set([
    'নং', 'নম্বর', 'ওয়ার্ড', 'ইউনিয়ন', 'উপজেলা', 'জেলা', 'সদর',
    'পৌরসভা', 'সিটি', 'কর্পোরেশন', 'বাংলাদেশ', 'পোস্ট', 'ডাকঘর',
    'থানা', 'গ্রাম', 'মহল্লা', 'পাড়া', 'রোড', 'বাড়ি'
  ].map(U.skeleton));

  function composition(members) {
    if (!members || !members.length) return null;
    const ages = members.map((x) => x.age);
    const hasNull = ages.some((a) => a === null || a === undefined);
    return {
      total: members.length,
      male: members.filter((x) => x.gender === 'M').length,
      female: members.filter((x) => x.gender === 'F').length,
      hijra: members.filter((x) => x.gender !== 'M' && x.gender !== 'F').length,
      children: hasNull ? null : ages.filter((a) => a < CHILD_AGE).length
    };
  }

  function runAudit(r) {
    const items = [];
    const m = r.members || [];
    const h = r.applicant || null;
    const sp = m.find((x) => x.relation === 'spouse') || null;
    const add = (code, severity, problem, action) => {
      items.push({ code, severity, problem, action });
    };

    // ---- Module 0: Member occupation & income (C-1 .. C-6) ----
    const floorWage = DAY_WAGE_FLOOR * MIN_WORK_DAYS;
    for (const x of m) {
      if (x.govt_employee === true && x.livelihood && x.livelihood !== 'govt_job' && x.livelihood !== 'retired') {
        add('C-1', 'MINOR',
          `${U.nm(x)}-কে 'সরকারি চাকরিজীবী: হ্যাঁ' দেখানো হয়েছে, কিন্তু পেশায় সরকারি চাকরি লেখা নেই।`,
          'সদস্যের প্রকৃত পেশা জেনে দুটি উত্তরের যেটি ভুল সেটি সংশোধন করুন।');
      } else if (x.livelihood === 'govt_job' && x.govt_employee === false) {
        add('C-1', 'MINOR',
          `${U.nm(x)}-এর পেশা 'সরকারি চাকরি', কিন্তু 'সরকারি চাকরিজীবী' প্রশ্নে 'না' দেওয়া।`,
          'সদস্যের প্রকৃত পেশা জেনে দুটি উত্তরের যেটি ভুল সেটি সংশোধন করুন।');
      }
      if (SALARIED_OCC.has(x.livelihood) && x.income === 0) {
        add('C-2', 'MINOR',
          `${U.nm(x)}-এর পেশা চাকরি/গার্মেন্টস, কিন্তু বার্ষিক আয় শূন্য লেখা।`,
          'সদস্যের বার্ষিক আয় জেনে আয়ের ঘরটি পূরণ করুন, অথবা পেশা সংশোধন করুন।');
      }
      if ((x.income || 0) > 0 && x.age !== null && x.age < 10) {
        add('C-3', 'MINOR',
          `${U.nm(x)} (${x.age} বছর)-এর নামে বার্ষিক আয় ${U.tk(x.income)} টাকা লেখা।`,
          'আয়টি কোন সদস্যের তা জেনে সঠিক সদস্যের সারিতে বসান।');
      } else if (x.livelihood === 'unemployed' && (x.income || 0) > 0) {
        add('C-3', 'MINOR',
          `${U.nm(x)}-কে বেকার দেখানো হয়েছে, অথচ বার্ষিক আয় ${U.tk(x.income)} টাকা।`,
          'সদস্যের আয়ের উৎস জেনে পেশা বা আয় সংশোধন করুন।');
      }
      if (x.age !== null && x.age < 15 && WORK_OCC.has(x.livelihood)) {
        add('C-4', 'MINOR',
          `${U.nm(x)} (${x.age} বছর)-এর পেশা কর্মজীবী হিসেবে দেখানো হয়েছে।`,
          'জন্মতারিখ ও পেশা যাচাই করে যেটি ভুল সেটি সংশোধন করুন।');
      }
      if (LOW_PAY_OCC.has(x.livelihood) && (x.income || 0) >= LOW_PAY_HIGH_INCOME) {
        add('C-5', 'MINOR',
          `${U.nm(x)}-এর পেশা দিনমজুর/রিকশাচালক/গৃহকর্মী, কিন্তু বার্ষিক আয় ${U.tk(x.income)} টাকা (মাসে প্রায় ${U.tk(x.income / 12)})।`,
          'সদস্যের প্রকৃত পেশা ও আয় জেনে যেটি ভুল সেটি সংশোধন করুন।');
      }
      if (x.livelihood === 'day_labor' && x.age !== null && x.age >= 18 && (x.income || 0) > 0 && x.income < floorWage) {
        const perDay = x.income / WORK_DAYS_YEAR;
        add('C-6', 'MAJOR',
          `${U.nm(x)} (${x.age} বছর, দিনমজুর)-এর বার্ষিক আয় মাত্র ${U.tk(x.income)} টাকা — দিনে প্রায় ${U.tk(perDay)} টাকা, মাসে প্রায় ${U.tk(x.income / 12)} টাকা, যা দিনমজুরির প্রচলিত হারের তুলনায় অস্বাভাবিক কম।`,
          'সদস্যের কাছে মাসে কত দিন কাজ ও দিনের মজুরি জেনে বার্ষিক আয় হিসাব করে সংশোধন করুন।');
      }
    }

    // ---- Module 1: Housing & utility (L-1.1 .. L-1.4, L-1.8, L-1.9; L-1.7 skipped) ----
    const a = r.assets || new Set();
    if (r.wall === 'brick' && r.roof === 'brick' && (r.toilet === 'unimproved' || r.toilet === 'none')) {
      const sev = ((r.tenure === 'rent' || r.tenure === 'sublet') && r.is_urban) ? 'MINOR' : 'MAJOR';
      add('L-1.1', sev,
        'ঘর পাকা (ইট/সিমেন্টের দেয়াল ও ছাদ), কিন্তু টয়লেট অনুন্নত বা নেই দেখানো হয়েছে।',
        'টয়লেটের ধরন সরেজমিনে দেখে সঠিক উত্তরটি সংশোধন করুন।');
    }
    if (r.electricity === 'none') {
      const heavy = ['fridge', 'heater'].filter((k) => a.has(k)).map((k) => D.ASSET_BN[k]);
      if (r.fuel === 'electric') heavy.push('রান্নায় বিদ্যুৎ');
      const light = ['fan', 'tv'].filter((k) => a.has(k)).map((k) => D.ASSET_BN[k]);
      if (heavy.length) {
        add('L-1.2', 'CRITICAL',
          `বিদ্যুৎ সংযোগ নেই বলা হয়েছে, অথচ ${heavy.join(', ')} আছে।`,
          'বিদ্যুৎ সংযোগ ও যন্ত্রগুলো সরেজমিনে দেখুন; যে উত্তরটি ভুল সেটি সংশোধন করুন।');
      } else if (light.length && !a.has('solar')) {
        add('L-1.2', 'MAJOR',
          `বিদ্যুৎ বা সোলার কোনোটিই নেই, অথচ ${light.join(', ')} আছে।`,
          'বিদ্যুৎ বা সোলার সংযোগ আছে কি না দেখে বিদ্যুতের উৎস বা পরিসম্পদ সংশোধন করুন।');
      }
    }
    if (r.electricity === 'solar' && (a.has('fridge') || a.has('heater') || r.fuel === 'electric')) {
      add('L-1.3', 'MAJOR',
        'বিদ্যুতের উৎস সোলার, অথচ ফ্রিজ/হিটার বা বিদ্যুতে রান্না দেখানো হয়েছে।',
        'বিদ্যুতের উৎস (জাতীয় গ্রিড না সোলার) সরেজমিনে নিশ্চিত করে সংশোধন করুন।');
    }
    if (r.roof === 'brick' && (r.wall === 'straw' || r.wall === 'mud')) {
      add('L-1.4', 'MAJOR',
        'ছাদ ইট/সিমেন্টের, অথচ দেয়াল খড় বা মাটির — বাস্তবে এমন ঘর হয় না।',
        'ঘর দেখে দেয়াল ও ছাদের সঠিক উপকরণ বসিয়ে সংশোধন করুন।');
    }
    if (r.dining === true && r.rooms === 1) {
      add('L-1.8', 'MINOR',
        'মোট কক্ষ ১টি, অথচ পৃথক খাবার ঘর আছে বলা হয়েছে।',
        "কক্ষ সংখ্যা ও 'পৃথক খাবার ঘর' — দুটি উত্তরের যেটি ভুল সেটি সংশোধন করুন।");
    }
    const nMem = m.length || r.hh_size || 0;
    if (r.rooms !== null && r.rooms !== undefined && nMem > 0) {
      if (r.rooms === 0) {
        add('L-1.9', 'MINOR',
          `খানার মোট কক্ষ সংখ্যা ০ লেখা, অথচ সদস্য ${nMem} জন।`,
          'খানায় গিয়ে কক্ষ সংখ্যা জেনে সংশোধন করুন।');
      } else {
        const ppr = nMem / r.rooms;
        if (ppr >= CROWD_PPR) {
          add('L-1.9', 'MINOR',
            `খানার সদস্য ${nMem} জন, কিন্তু মোট কক্ষ মাত্র ${r.rooms}টি — প্রতি কক্ষে গড়ে ${ppr.toFixed(1)} জন, যা স্বাভাবিকের তুলনায় অনেক বেশি।`,
            'খানায় গিয়ে কক্ষ সংখ্যা ও সদস্য-তালিকা মিলিয়ে দেখুন; যেটি ভুল সেটি সংশোধন করুন।');
        }
      }
    }

    // ---- Asset poverty paradox (L-1.10) ----
    if (!r.assets_blank) {
      const goods = [...a].filter((x) => CONSUMER_DURABLES.has(x)).sort();
      const kutcha = (r.wall === 'straw' || r.wall === 'mud')
        && (r.floor === 'mud' || r.floor === 'bamboo')
        && (r.roof === 'straw' || r.roof === 'tin');
      if (kutcha && goods.length >= PARADOX_MIN_DURABLES) {
        const house = `দেয়াল ${D.WALL_BN[r.wall] || r.wall}, মেঝে ${D.FLOOR_BN[r.floor] || r.floor}, ছাদ ${D.ROOF_BN[r.roof] || r.roof}`;
        const names = goods.map((x) => D.ASSET_BN[x]).join(', ');
        add('L-1.10', 'MAJOR',
          `ঘর সম্পূর্ণ কাঁচা (${house}), অথচ ${goods.length}টি ভোগ্য সম্পদ আছে বলা হয়েছে: ${names}।`,
          'সরেজমিনে আবার গিয়ে ঘর ও প্রতিটি সম্পদ মিলিয়ে দেখুন, এবং অবস্থানসহ (জিও-ট্যাগ করা) ঘর ও সম্পদের ছবি তুলে রাখুন; যে উত্তর ভুল সেটি সংশোধন করুন।');
      }
    }

    // ---- Income vs Assets & Module 2 (L-2.1, L-2.5) ----
    let incomeAnalysis = null;
    const costly = [...a].filter((x) => H_ASSETS.has(x)).sort();
    if (costly.length) {
      const totalInc = m.reduce((s, x) => s + (x.income || 0), 0);
      const earners = m.filter((x) => (x.income || 0) > 0);
      const abroadMoney = r.remittance === true || (r.abroad || 0) > 0;
      const need = costly.reduce((s, x) => s + (ASSET_PRICE[x] || 0), 0);
      const names = costly.map((x) => D.ASSET_BN[x]).join(', ');
      let decision, risk, reason;
      if (totalInc >= need) {
        decision = 'সামঞ্জস্যপূর্ণ'; risk = 'নিম্ন';
        reason = `${earners.length} জন সদস্যের মোট বার্ষিক আয় ${U.tk(totalInc)} টাকা — ${names} কেনা ও রাখার জন্য (আনুমানিক ${U.tk(need)} টাকা) যথেষ্ট${abroadMoney ? '; এ ছাড়া বিদেশ থেকেও অর্থ আসে' : ''}। খানা প্রধানের নিজের আয় না থাকলেও এটি স্বাভাবিক।`;
      } else if (totalInc > 0 || abroadMoney) {
        decision = 'সামঞ্জস্যপূর্ণ'; risk = 'মধ্যম';
        const parts = [totalInc > 0 ? `সদস্যদের মোট বার্ষিক আয় ${U.tk(totalInc)} টাকা` : 'কোনো সদস্যের আয় লেখা নেই'];
        if (abroadMoney) parts.push('বিদেশ থেকে অর্থ আসে (পরিমাণ ফরমে নেই)');
        reason = `${parts.join('; ')} — আয়ের উৎস আছে, তাই অসামঞ্জস্য নয়; তবে ${names}-এর আনুমানিক দাম ${U.tk(need)} টাকা, যা লেখা আয়ের চেয়ে বেশি — সরেজমিনে গেলে জেনে নিতে পারেন কীভাবে কেনা হয়েছে (কিস্তি, উপহার, জমানো টাকা)।`;
      } else {
        decision = 'অসামঞ্জস্যপূর্ণ'; risk = 'উচ্চ';
        reason = `পরিবারের কোনো সদস্যের আয় লেখা নেই এবং বিদেশ বা অন্য কোনো উৎস থেকে অর্থ আসে না, অথচ ${names} আছে (আনুমানিক দাম ${U.tk(need)} টাকা)।`;
      }
      incomeAnalysis = {
        household_income: totalInc,
        remittance: abroadMoney,
        assets: costly.map((x) => D.ASSET_BN[x]),
        asset_value: need,
        decision,
        risk,
        reason
      };

      const onlyMotoTransport = costly.length === 1 && costly[0] === 'motorcycle' && m.some((x) => x.livelihood === 'transport');
      if (decision === 'অসামঞ্জস্যপূর্ণ' && !onlyMotoTransport) {
        const sev = costly.length >= 3 ? 'CRITICAL' : 'MAJOR';
        add('L-2.1', sev,
          `পরিবারের কোনো সদস্যের আয় নেই এবং বিদেশ বা অন্য কোনো উৎস থেকে অর্থ আসে না, অথচ ${names} আছে।`,
          'সদস্যদের পেশা ও আয় জেনে নিন এবং সম্পদগুলো সরেজমিনে দেখুন; আয়, সম্পদ বা অর্থের উৎসের উত্তর ভুল হলে সংশোধন করুন।');
      }
    }
    if (r.laborer === 'none') {
      const dayLaborers = m.filter((x) => x.livelihood === 'day_labor');
      if (dayLaborers.length) {
        add('L-2.5', 'MINOR',
          `পিএমটি অংশে 'শ্রমিক/দিনমজুর নেই', অথচ সদস্য-তালিকায় ${dayLaborers.map(U.nm).join(', ')} দিনমজুর।`,
          'দুটি উত্তরের যেটি ভুল সেটি সংশোধন করুন।');
      }
    }

    // ---- Module 3: Family structure & internal consistency (L-3.1, L-3.2, L-3.4, L-3.6, D-13, L-3.7) ----
    const brokenMar = new Set(['widowed', 'divorced', 'separated']);
    if (h && (brokenMar.has(h.marital) || brokenMar.has(r.marital))) {
      if ((sp && sp.marital === 'married') || r.nominee_relation === 'spouse') {
        add('L-3.1', 'CRITICAL',
          `আবেদনকারী ${U.nm(h)}-কে বিধবা/তালাকপ্রাপ্ত দেখানো হয়েছে, অথচ স্বামী ${sp ? U.nm(sp) : ''} সদস্য-তালিকায় বা নমিনি হিসেবে আছেন।`,
          'বর্তমান বৈবাহিক অবস্থা যাচাই করে বৈবাহিক অবস্থা অথবা সদস্য/নমিনির তথ্য সংশোধন করুন।');
      }
    }
    const mother = (h && h.gender === 'F') ? h : ((sp && sp.gender === 'F') ? sp : null);
    const mcPairs = [];
    if (mother && mother.age !== null) {
      for (const c of m) {
        if (c.relation === 'child' && c.age !== null) mcPairs.push([mother, c]);
      }
    }
    if (h && h.age !== null) {
      for (const p of m) {
        if (p.relation === 'parent' && p.gender === 'F' && p.age !== null) mcPairs.push([p, h]);
      }
    }
    const closePairs = mcPairs.filter(([mo, ch]) => (mo.age - ch.age) < MOTHER_GAP);
    if (closePairs.length) {
      const txt = closePairs.map(([mo, ch]) => `${U.nm(mo)} (${mo.age} বছর) ও ${U.nm(ch)} (${ch.age} বছর)`).join('; ');
      add('L-3.2', 'MAJOR',
        `মা ও সন্তানের বয়সের ব্যবধান ১২ বছরের কম: ${txt}।`,
        'জন্ম নিবন্ধন/NID দেখে মা ও সন্তানের জন্মতারিখ বা সম্পর্ক যাচাই করে সংশোধন করুন।');
    }
    const physicalOcc = new Set(['day_labor', 'garment', 'rickshaw', 'transport']);
    for (const x of m) {
      if (x.health === 'incapable' && physicalOcc.has(x.livelihood)) {
        add('L-3.4', 'MAJOR',
          `${U.nm(x)}-কে সম্পূর্ণ অক্ষম দেখানো হয়েছে, অথচ পেশা কায়িক শ্রম।`,
          'স্বাস্থ্য অবস্থা বা পেশার যেটি ভুল সেটি সংশোধন করুন।');
        break;
      }
    }
    const nList = m.length;
    const counts = [r.hh_size, r.family_size_hdr].filter((c) => c !== null && c !== undefined && c > 0);
    if (nList > 0 && counts.some((c) => c !== nList)) {
      const wrongCount = counts.find((c) => c !== nList);
      add('L-3.6', 'MAJOR',
        `পিএমটি অংশে খানার সদস্য সংখ্যা ${wrongCount} জন লেখা, কিন্তু সদস্য-তালিকায় আছেন ${nList} জন।`,
        'সদস্য-তালিকা আবেদনকারীর সাথে মিলিয়ে পিএমটি অংশের খানার সদস্য সংখ্যা বা সদস্য-তালিকা সংশোধন করুন।');
    }
    const comp = composition(m);
    if (r.children !== null && r.children !== undefined && comp && comp.children !== null && r.children !== comp.children) {
      add('L-3.6', 'MINOR',
        `পিএমটি অংশে শিশু ${r.children} জন লেখা, কিন্তু সদস্য-তালিকায় ১৮ বছরের কম ${comp.children} জন।`,
        'শিশু সংখ্যা সদস্য-তালিকা অনুযায়ী সংশোধন করুন।');
    }
    const marBnMap = { married: 'বিবাহিত', widowed: 'বিধবা/বিপত্নীক', divorced: 'তালাকপ্রাপ্ত', separated: 'পৃথক' };
    const youngMar = m.filter((x) => x.age !== null && x.age < CHILD_AGE && marBnMap[x.marital]);
    if (youngMar.length) {
      const sev = youngMar.some((x) => x.age < 15) ? 'MAJOR' : 'MINOR';
      const who = youngMar.map((x) => `${U.nm(x)} (${x.age} বছর) — ${marBnMap[x.marital]}`).join('; ');
      add('D-13', sev,
        `১৮ বছরের কম বয়সী সদস্যকে বিবাহিত দেখানো হয়েছে: ${who}।`,
        'খানায় সরেজমিনে গিয়ে সদস্যের বয়স (জন্ম নিবন্ধন দেখে) ও বৈবাহিক অবস্থা পুনঃযাচাই করুন; যা বাস্তবে সঠিক পাওয়া যায় সেটিই রাখুন — শুধু লেখার ভুল প্রমাণিত হলে তবেই সংশোধন করুন।');
    }
    if (r.head_age_band && h && h.age !== null && !(r.head_age_band[0] <= h.age && h.age <= r.head_age_band[1])) {
      const [lo, hi] = r.head_age_band;
      const band = hi < 200 ? `${lo}-${hi}` : `${lo}+`;
      add('L-3.6', 'MINOR',
        `পিএমটি অংশে খানা প্রধানের বয়স ${band} বছর লেখা, কিন্তু আবেদনকারীর বয়স ${h.age}।`,
        'খানা প্রধান অন্য কেউ হলে কিছু করার নেই; আবেদনকারীই খানা প্রধান হলে বয়স-শ্রেণি সংশোধন করুন।');
    }
    const ids = m.map((x) => x.id_no).filter(Boolean);
    const badIds = [];
    for (const x of m) {
      if (!x.id_no) continue;
      if (x.id_type === 'NID' && ![10, 13, 17].includes(x.id_no.length)) {
        badIds.push(`${U.nm(x)}: NID ${x.id_no.length} ডিজিট`);
      } else if (x.id_type === 'BRN' && x.id_no.length !== 17) {
        badIds.push(`${U.nm(x)}: জন্ম নিবন্ধন ${x.id_no.length} ডিজিট`);
      }
    }
    if (ids.length !== new Set(ids).size) badIds.push('একই খানায় একই পরিচয় নম্বর একাধিকবার');
    if (badIds.length) {
      add('L-3.7', 'MAJOR',
        `পরিচয় নম্বরে ত্রুটি — ${badIds.join('; ')}।`,
        'NID/জন্ম নিবন্ধন সনদ দেখে সঠিক নম্বর বসান।');
    }
    if (r.nominee_relation === 'self') {
      add('L-3.7', 'MINOR',
        'আবেদনকারী নিজেকেই নমিনি করেছেন (সম্পর্ক: নিজ)।',
        'পরিবারের অন্য একজন প্রাপ্তবয়স্ক সদস্যকে নমিনি করে সংশোধন করুন।');
    }

    // ---- Module 4: Remittance (L-4.1) ----
    if ((r.abroad || 0) >= 1 && r.remittance === false) {
      add('L-4.1', 'MAJOR',
        `পরিবারের ${r.abroad} জন সদস্য বিদেশে থাকেন, অথচ গত ২ বছরে কোনো রেমিট্যান্স আসেনি বলা হয়েছে।`,
        'প্রবাসী সদস্য কবে গেছেন ও অর্থ পাঠান কি না জেনে রেমিট্যান্সের উত্তর নিশ্চিত বা সংশোধন করুন।');
    }

    // ---- Module 5: Data collection quality (L-5.4, T-2, L-5.7) ----
    const hasMobile = Boolean(r.mobile || (h && h.mobile) || r.mfs_number);
    if (hasMobile && !r.assets_blank && !a.has('mobile')) {
      add('L-5.4', 'MINOR',
        "আবেদনকারীর মোবাইল নম্বর দেওয়া আছে, অথচ পরিসম্পদে 'মোবাইল ফোন' টিক দেওয়া নেই।",
        "পরিসম্পদের তালিকায় 'মোবাইল ফোন' যোগ করুন।");
    }
    if (r.app_bdt && (r.app_bdt.hh >= 22 || r.app_bdt.hh < 6)) {
      add('T-2', 'MINOR',
        `আবেদন জমা হয়েছে রাতে (${r.app_bdt.timeBn})।`,
        'তথ্য সংগ্রহকারীর কাছে জেনে নিন তথ্য কখন নেওয়া হয়েছিল; প্রয়োজনে খানায় গিয়ে তথ্য নিশ্চিত করুন।');
    }
    // L-5.7: only trigger when sum > cap (2500)
    if (r.money_total !== null && r.money_total !== undefined && r.money_sum > r.money_total) {
      add('L-5.7', 'MINOR',
        `অর্থ ব্যবহারের মোট ${U.tk(r.money_total)} টাকা লেখা, কিন্তু খাতগুলোর যোগফল ${U.tk(r.money_sum)} টাকা।`,
        'খাতগুলোর অঙ্ক ও মোট মিলিয়ে সংশোধন করুন।');
    }

    // ---- Module 9: ID year, Education, Gender, Titles, Nominee, Account (N-1, E-1..E-4, F-1, T-1, NM-1, AC-1; M-* skipped) ----
    const refYear = r.ref_date ? r.ref_date[0] : 2100;
    for (const x of m) {
      const y = U.idYear(x.id_no, refYear);
      if (y && x.dob && y !== x.dob[0]) {
        const kind = x.id_type === 'NID' ? 'NID' : 'জন্ম নিবন্ধন';
        add('N-1', 'MAJOR',
          `${U.nm(x)}-এর ${kind} নম্বর ${y} সাল দিয়ে শুরু, কিন্তু জন্মতারিখ ${x.dob[0]} সালের।`,
          `${kind} সনদ দেখে জন্মতারিখ অথবা নম্বর সংশোধন করুন।`);
      }
    }
    const nomY = U.idYear(r.nominee_id, refYear);
    if (nomY && r.nominee_dob && nomY !== r.nominee_dob[0]) {
      const nName = r.nominee_name_bn || r.nominee_name_en || '';
      add('N-1', 'MAJOR',
        `নমিনি ${nName}-এর NID/জন্ম নিবন্ধন ${nomY} সাল দিয়ে শুরু, কিন্তু জন্মতারিখ ${r.nominee_dob[0]} সালের।`,
        'নমিনির NID/জন্ম নিবন্ধন দেখে জন্মতারিখ অথবা নম্বর সংশোধন করুন।');
    }
    for (const x of m) {
      const lv = U.eduYears(x.education);
      if (lv !== null && x.age !== null && lv >= 1 && x.age < lv + 4) {
        add('E-1', 'MAJOR',
          `${U.nm(x)}-এর বয়স ${x.age} বছর, অথচ শিক্ষা '${x.education}'।`,
          'জন্মতারিখ ও শিক্ষাগত যোগ্যতা যাচাই করে যেটি ভুল সেটি সংশোধন করুন।');
      }
      const lit = x.literacy || '';
      const illiterate = lit.includes('কোনোটিই') || lit.includes('পারেন না');
      if (illiterate && lv !== null && lv >= 5) {
        add('E-2', 'MINOR',
          `${U.nm(x)} পড়তে-লিখতে পারেন না বলা হয়েছে, অথচ শিক্ষা '${x.education}'।`,
          'সাক্ষরতা বা শিক্ষার যেটি ভুল সেটি সংশোধন করুন।');
      } else if (lit.includes('পড়তে ও লিখতে') && x.age !== null && x.age < 4) {
        add('E-2', 'MINOR',
          `${U.nm(x)} (${x.age} বছর) পড়তে ও লিখতে পারেন বলা হয়েছে।`,
          'শিশুর সাক্ষরতার উত্তর সংশোধন করুন।');
      }
      if (x.student === true && x.age !== null && x.age < 3) {
        add('E-3', 'MINOR',
          `${U.nm(x)} (${x.age} বছর)-কে বর্তমানে শিক্ষার্থী দেখানো হয়েছে।`,
          "জন্মতারিখ বা 'বর্তমানে শিক্ষার্থী' উত্তর সংশোধন করুন।");
      }
    }
    const spLv = sp ? U.eduYears(sp.education) : null;
    if (sp && spLv !== null && (U.toAsciiDigits(r.spouse_edu || '').includes('13') || (r.spouse_edu || '').includes('১৩')) && spLv < 10) {
      add('E-4', 'MINOR',
        `পিএমটি অংশে স্বামী/স্ত্রীর শিক্ষা '${r.spouse_edu}', কিন্তু সদস্য-তালিকায় ${U.nm(sp)}-এর শিক্ষা '${sp.education}'।`,
        'স্বামী/স্ত্রীর প্রকৃত শিক্ষা জেনে পিএমটি অংশ অথবা সদস্য-তালিকা সংশোধন করুন।');
    }
    if (h && sp && (h.gender === 'M' || h.gender === 'F') && sp.gender === h.gender) {
      const gWord = h.gender === 'F' ? 'নারী' : 'পুরুষ';
      add('F-1', 'MAJOR',
        `আবেদনকারী ${U.nm(h)} ও স্বামী/স্ত্রী ${U.nm(sp)} দুজনকেই ${gWord} দেখানো হয়েছে।`,
        'সদস্যের লিঙ্গ অথবা সম্পর্ক সংশোধন করুন।');
    }
    const wrongTitles = [];
    for (const x of m) {
      const tg = U.titleGender(x.name_bn) || U.titleGender(x.name_en);
      if (tg && (x.gender === 'M' || x.gender === 'F') && tg !== x.gender) {
        wrongTitles.push(`${U.nm(x)} (${x.gender === 'F' ? 'নারী' : 'পুরুষ'})`);
      }
    }
    for (const [whoLbl, bnN, enN, expG] of [
      ['পিতা', r.father_bn, r.father_en, 'M'],
      ['মাতা', r.mother_bn, r.mother_en, 'F']
    ]) {
      const tg = U.titleGender(bnN) || U.titleGender(enN);
      if (tg && tg !== expG) wrongTitles.push(`${whoLbl}: ${bnN || enN}`);
    }
    if (wrongTitles.length) {
      add('T-1', 'MINOR',
        `নামের পদবি লিঙ্গের সাথে মেলে না: ${wrongTitles.join('; ')} ('মোঃ' পুরুষবাচক, 'মোছাঃ/মোসাঃ' নারীবাচক)।`,
        'NID দেখে নামের বানান বা লিঙ্গ সংশোধন করুন।');
    }
    if (r.nominee_id) {
      const mem = m.find((x) => x.id_no && x.id_no === r.nominee_id);
      if (mem && r.nominee_dob && mem.dob && mem.dob.join('-') !== r.nominee_dob.join('-')) {
        add('NM-1', 'MINOR',
          `নমিনি ও সদস্য ${U.nm(mem)}-এর NID এক, কিন্তু জন্মতারিখ আলাদা লেখা।`,
          'NID দেখে সঠিক জন্মতারিখ দুই জায়গায় একই করুন।');
      }
      if (r.nominee_relation === 'spouse' && sp && sp.id_no && sp.id_no !== r.nominee_id) {
        add('NM-1', 'MINOR',
          `নমিনিকে স্বামী/স্ত্রী বলা হয়েছে, কিন্তু নমিনির NID সদস্য-তালিকায় ${U.nm(sp)}-এর NID-এর সাথে মেলে না।`,
          'নমিনির NID অথবা সম্পর্ক সংশোধন করুন।');
      }
    }
    if (r.account_name && (r.name_bn || r.name_en)) {
      const s1 = Math.max(
        U.similarity(r.account_name, r.name_bn || ''),
        U.similarity(r.account_name.toUpperCase(), (r.name_en || '').toUpperCase())
      );
      if (s1 < 0.6) {
        add('AC-1', 'MINOR',
          `হিসাবের নাম '${r.account_name}', কিন্তু আবেদনকারী '${r.name_bn || r.name_en}'।`,
          'হিসাবের কাগজ দেখে হিসাবের নাম বা নম্বর সংশোধন করুন।');
      }
    }

    // ---- Module 10: Dates, NID age, Marital, Duplicates, Mobile, Junk, Disability, LPG, Farm (D-1..D-12) ----
    if (r.age_field !== null && r.age_field !== undefined && r.dob && r.ref_date) {
      const real = U.ageOn(r.dob, r.ref_date);
      if (real !== null && Math.abs(real - r.age_field) >= 2) {
        add('D-1', 'MINOR',
          `আবেদনকারীর বয়স লেখা ${r.age_field} বছর, কিন্তু জন্মতারিখ অনুযায়ী বয়স ${real} বছর।`,
          'NID দেখে জন্মতারিখ ও বয়স সংশোধন করুন।');
      }
    }
    const peopleDobs = m.map((x) => [U.nm(x), x.dob]);
    if (r.nominee_dob || r.nominee_dob_impossible) {
      peopleDobs.push([`নমিনি ${r.nominee_name_bn || r.nominee_name_en || ''}`.trim(), r.nominee_dob]);
    }
    const futureBad = [], oldBad = [], nonDay = [];
    if (r.ref_date) {
      const refKey = r.ref_date[0] * 10000 + r.ref_date[1] * 100 + r.ref_date[2];
      for (const [n, d] of peopleDobs) {
        if (!d) continue;
        const dk = d[0] * 10000 + d[1] * 100 + d[2];
        if (dk > refKey) futureBad.push(`${n}: জন্মতারিখ আবেদনের তারিখের পরে`);
        if (r.ref_date[0] - d[0] > 110) oldBad.push(`${n}: বয়স ১১০ বছরের বেশি`);
      }
    }
    for (const x of m) {
      if (x.dob_impossible) nonDay.push(`${U.nm(x)}: জন্মতারিখটি ক্যালেন্ডারে নেই (যেমন ৩১ ফেব্রুয়ারি)`);
    }
    if (r.nominee_dob_impossible) {
      nonDay.push(`নমিনি ${r.nominee_name_bn || r.nominee_name_en || ''}: জন্মতারিখটি ক্যালেন্ডারে নেই (যেমন ৩১ ফেব্রুয়ারি)`);
    }
    const d2All = [...futureBad, ...oldBad, ...nonDay];
    if (d2All.length) {
      add('D-2', 'MAJOR',
        `অবাস্তব জন্মতারিখ — ${d2All.join('; ')}।`,
        'জন্ম নিবন্ধন/NID দেখে সঠিক জন্মতারিখ বসান।');
    }
    const nidKids = m.filter((x) => x.id_type === 'NID' && x.id_no && x.age !== null && x.age < 16);
    if (nidKids.length) {
      add('D-3', 'MAJOR',
        `১৬ বছরের কম বয়সীর নামে NID দেওয়া: ${nidKids.map((x) => `${U.nm(x)} (${x.age} বছর)`).join(', ')}।`,
        'জন্মতারিখ ও পরিচয় নম্বর যাচাই করে জন্ম নিবন্ধন নম্বর বা সঠিক জন্মতারিখ বসান।');
    }
    const hMar = (h && h.marital) || r.marital;
    if (sp && hMar === 'single') {
      add('D-6', 'MAJOR',
        `আবেদনকারীকে অবিবাহিত দেখানো হয়েছে, অথচ সদস্য-তালিকায় স্বামী/স্ত্রী ${U.nm(sp)} আছেন।`,
        'আবেদনকারীর বৈবাহিক অবস্থা অথবা সদস্যের সম্পর্ক সংশোধন করুন।');
    } else if (sp && hMar === 'married' && ['single', 'widowed', 'divorced', 'separated'].includes(sp.marital)) {
      add('D-6', 'MINOR',
        `আবেদনকারী বিবাহিত, কিন্তু স্বামী/স্ত্রী ${U.nm(sp)}-এর বৈবাহিক অবস্থা ভিন্ন লেখা।`,
        "স্বামী/স্ত্রীর বৈবাহিক অবস্থা 'বিবাহিত' করে সংশোধন করুন।");
    }
    const seenMem = new Map();
    const dups = [];
    for (const x of m) {
      const sk = U.skeleton(x.name_bn || x.name_en || '');
      const dk = x.dob ? x.dob.join('-') : '';
      if (!sk || !dk) continue;
      const key = `${sk}|${dk}`;
      if (seenMem.has(key)) dups.push(`লাইন ${seenMem.get(key)} ও লাইন ${x.line}: ${U.nm(x)}`);
      else seenMem.set(key, x.line);
    }
    if (dups.length) {
      add('D-7', 'MAJOR',
        `একই সদস্য দুবার লেখা — ${dups.join('; ')}।`,
        'অতিরিক্ত লাইনটি মুছে সদস্য সংখ্যা সংশোধন করুন।');
    }
    const phoneNums = [['আবেদনকারী', r.mobile]];
    for (const x of m) {
      if (x.mobile && x.mobile !== r.mobile) phoneNums.push([U.nm(x), x.mobile]);
    }
    if (r.mfs_number && r.mfs_number !== r.mobile) phoneNums.push(['MFS হিসাব', r.mfs_number]);
    const badMob = phoneNums.filter(([, no]) => no && U.phoneProblem(no)).map(([w, no]) => `${w}: ${no}`);
    if (badMob.length) {
      add('D-8', 'MINOR',
        `মোবাইল নম্বর সঠিক নয় বা বানানো মনে হয় — ${badMob.join('; ')}।`,
        'আবেদনকারীর কাছ থেকে সঠিক মোবাইল নম্বর নিয়ে বসান।');
    }
    const nameFields = [
      ['আবেদনকারী', r.name_bn], ['আবেদনকারী (ইংরেজি)', r.name_en],
      ['পিতা', r.father_bn], ['মাতা', r.mother_bn], ['নমিনি', r.nominee_name_bn],
      ...m.map((x) => [`সদস্য লাইন ${x.line}`, x.name_bn || x.name_en])
    ];
    const junkNames = nameFields.filter(([, v]) => v && U.placeholder(v)).map(([w, v]) => `${w}: '${v}'`);
    if (junkNames.length) {
      add('D-9', 'MAJOR',
        `নামের ঘরে অর্থহীন লেখা — ${junkNames.join('; ')}।`,
        'NID/জন্ম নিবন্ধন দেখে সঠিক নাম বসান।');
    }
    const disIssues = [];
    for (const x of m) {
      const hasType = Boolean(x.disability_type) && !U.isNa(x.disability_type);
      if (x.disabled === true && !hasType) disIssues.push(`${U.nm(x)}: প্রতিবন্ধী 'হ্যাঁ', কিন্তু ধরন লেখা নেই`);
      else if (x.disabled === false && hasType) disIssues.push(`${U.nm(x)}: প্রতিবন্ধী 'না', কিন্তু ধরন '${x.disability_type}' লেখা`);
    }
    if (disIssues.length) {
      add('D-10', 'MINOR',
        `${disIssues.join('; ')}।`,
        'প্রতিবন্ধিতার উত্তর ও ধরন মিলিয়ে সংশোধন করুন।');
    }
    if (r.fuel === 'lpg' && r.lpg_kg === 0) {
      add('D-11', 'MINOR',
        'রান্নার প্রধান জ্বালানি এলপিজি, অথচ মাসে এলপিজি ব্যবহার ০ কেজি লেখা।',
        'মাসিক এলপিজি ব্যবহার বা জ্বালানির ধরন সংশোধন করুন।');
    }
    const farmAssets = ['pump', 'tiller'].filter((k) => a.has(k));
    const isFarming = m.some((x) => x.livelihood === 'farming') || r.laborer === 'agri' || r.laborer === 'both';
    if (farmAssets.length && r.land === 'none' && !isFarming) {
      const lbls = farmAssets.map((k) => D.ASSET_BN[k]).join(', ');
      add('D-12', 'MINOR',
        `পরিবারের জমি নেই, কেউ কৃষিকাজে নেই, অথচ ${lbls} আছে।`,
        'সম্পদটি সরেজমিনে দেখে জমি, পেশা বা পরিসম্পদের উত্তর সংশোধন করুন।');
    }

    // ---- Module 11: Translit (X-1), Address (A-1), Education spend (X-5); X-2 & X-4 skipped ----
    const namePairs = [
      ['আবেদনকারী', r.name_bn, r.name_en],
      ['পিতা', r.father_bn, r.father_en],
      ['মাতা', r.mother_bn, r.mother_en],
      ['নমিনি', r.nominee_name_bn, r.nominee_name_en],
      ...m.filter((x) => x.relation !== 'self').map((x) => [`সদস্য লাইন ${x.line}`, x.name_bn, x.name_en])
    ];
    const oddNames = [];
    for (const [who, bnN, enN] of namePairs) {
      if (!bnN || !enN || U.isNa(bnN) || U.isNa(enN) || /[\ue000-\uf8ff]/.test(bnN)) continue;
      const sim = U.nameMatch(bnN, enN);
      if (sim !== null && sim < 0.65) oddNames.push(`${who}: '${bnN}' / '${enN}'`);
    }
    if (oddNames.length) {
      add('X-1', 'MINOR',
        `বাংলা ও ইংরেজি নাম মেলে না — ${oddNames.slice(0, 4).join('; ')}${oddNames.length > 4 ? '…' : ''}।`,
        'NID/জন্ম নিবন্ধন দেখে বাংলা ও ইংরেজি নাম একই ব্যক্তির করে সংশোধন করুন।');
    }
    const addrText = (r.cur && r.cur.address) ? r.cur.address : '';
    let addrRest = [];
    if (!U.isNa(addrText) && addrText.trim()) {
      const adminSk = new Set();
      const adminVals = [r.cur.division, r.cur.district, r.cur.upazila, r.cur.union, r.cur.ward, ...(r.cur.adminAll || [])];
      for (const av of adminVals) {
        for (const w of String(av || '').split(/[\s(),\/-]+/)) {
          const sk = U.skeleton(w);
          if (sk.length >= 2) adminSk.add(sk);
        }
      }
      for (const w of U.toAsciiDigits(addrText).split(/[\s,;:।\/()\-]+/)) {
        if (!w || /^\d+$/.test(w)) continue;
        const sk = U.skeleton(w);
        if (adminSk.has(sk) || GENERIC_ADDR.has(sk)) continue;
        if ((sk || w).length >= 2) addrRest.push(w);
      }
    }
    if (!addrRest.length) {
      const shown = addrText.trim() || 'ফাঁকা';
      add('A-1', 'MINOR',
        `বর্তমান ঠিকানা অসম্পূর্ণ — শুধু '${shown}' লেখা; গ্রাম/পাড়া/বাড়ির পরিচয় নেই।`,
        'গ্রাম/মহল্লা, পাড়া ও বাড়ির পরিচয় (বাড়ির নাম বা কাছের চিহ্ন) যোগ করে ঠিকানা সম্পূর্ণ করুন।');
    }
    const eduSpend = (r.money_items || [])
      .filter(([lab, , kw, lid]) => kw === 'FC_CASH_USAGE_EDUCATION' || lid === 268 || String(lab || '').includes('শিক্ষা'))
      .reduce((s, [, amt]) => s + (amt || 0), 0);
    const hasPupil = m.some((x) => x.student === true)
      || m.some((x) => ['child', 'grandchild', 'sibling_child'].includes(x.relation) && x.age !== null && x.age <= 25);
    if (eduSpend > 0 && m.length > 0 && !hasPupil) {
      add('X-5', 'MINOR',
        `অর্থ ব্যবহারের পরিকল্পনায় 'সন্তানের শিক্ষা' খাতে ${U.tk(eduSpend)} টাকা, অথচ সদস্য-তালিকায় কোনো সন্তান বা শিক্ষার্থী নেই।`,
        'আবেদনকারীর সাথে কথা বলে খাতটি নিশ্চিত করুন; সন্তান খানার সদস্য হলে সদস্য-তালিকায় যোগ করুন, নইলে খাত সংশোধন করুন।');
    }

    // ---- Sort & deduplicate action_plan (exact fcaudit/rules.pyc) ----
    items.sort((x, y) => (SEV_ORDER[x.severity] ?? 9) - (SEV_ORDER[y.severity] ?? 9));
    const seen = new Set();
    const actionPlan = [];
    for (const it of items) {
      if (!it.problem || seen.has(it.problem)) continue;
      seen.add(it.problem);
      actionPlan.push(it);
    }

    return {
      application_id: r.app_id,
      applicant_name: r.name_bn || r.name_en || '—',
      applicant_name_en: r.name_en || '',
      area: [r.cur?.upazila, r.cur?.district].filter(Boolean).join(', '),
      action_plan: actionPlan,
      income_asset_analysis: incomeAnalysis,
      household_composition: comp,
      family_tree_html: U.renderFamilyTreeHtml(m),
      thumbs: r.thumbs
    };
  }

  KN.rules = { runAudit };
})();
