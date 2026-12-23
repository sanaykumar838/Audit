(() => {
  const KN = window.KN;
  const U = KN.utils;
  const D = {};
  const API_ORIGIN = 'https://familycard-api.bhata.gov.bd/api/v1';

  D.VERSION = 'v2.2 (PMT-Fix)';

  const normBn = (s) => String(s ?? '')
    .replace(/\u09DF/g, '\u09AF\u09BC')
    .replace(/\u09DC/g, '\u09A1\u09BC')
    .replace(/\u09DD/g, '\u09A2\u09BC')
    .trim();

  // ---- Option maps (exact port of normalize.pyc) ----
  D.GENDER = {
    F: ['নারী', 'মহিলা'],
    M: ['পুরুষ', 'পুষ'],
    H: ['হিজড়া', 'িহজড়া', 'তৃতীয় লিঙ্গ']
  };
  D.MARITAL = {
    single: ['অবিবাহিত', 'অিববািহত'],
    married: ['বিবাহিত', 'িববািহত'],
    widowed: ['বিধবা', 'বিপত্নীক', 'বিধবা/বিপত্নীক', 'িবধবা'],
    divorced: ['তালাকপ্রাপ্ত', 'তালাকপ্রাপ্তা', 'তালাক'],
    separated: ['দাম্পত্য বিচ্ছিন্ন', 'স্বামী পরিত্যক্তা', 'স্বামী নিগৃহীতা', 'পিরতা']
  };
  D.RELATION = {
    self: ['নিজ', 'িনজ'],
    spouse: ['স্বামী', 'স্ত্রী', 'স্বামী/স্ত্রী', 'ামী'],
    child: ['কন্যা', 'পুত্র', 'ছেলে', 'মেয়ে', 'সন্তান', 'কনা'],
    parent: ['মা', 'বাবা', 'পিতা', 'মাতা'],
    sibling: ['ভাই', 'বোন'],
    child_in_law: ['পুত্রবধূ', 'জামাতা', 'পুবধূ', 'ছেলের বউ', 'ছেলের বৌ'],
    grandchild: ['নাতি', 'নাতনি', 'নাতিন', 'নাতনী'],
    sibling_child: ['ভাতিজা', 'ভাতিজি', 'ভাগ্নে', 'ভাগ্নি'],
    parent_in_law: ['শ্বশুর', 'শাশুড়ি', 'শ্বাশুড়ি'],
    domestic_worker: ['গৃহকর্মী', 'বেতনভুক্ত গৃহকর্মী'],
    other: ['অন্যান্য আত্মীয়', 'অনাত্মীয়', 'অন্যান্য'],
    grandparent: ['দাদা', 'দাদী', 'দাদি', 'নানা', 'নানী', 'নানি'],
    sibling_in_law: ['দেবর', 'ননদ', 'শ্যালক/শ্যালিকা', 'শ্যালক', 'শ্যালিকা', 'ভাবী', 'দুলাভাই']
  };
  D.LABORER = {
    agri: ['কৃষি খাতে শ্রম', 'কৃষি খাতে নিয়োজিত'],
    nonagri: ['অকৃষি খাতে শ্রম', 'অকৃষি খাতে নিয়োজিত'],
    both: ['কৃষি ও অকৃষি উভয় খাতে'],
    none: ['শ্রমিক/দিনমজুর নেই']
  };
  D.WALL = {
    straw: ['খড়/বাঁশ/পলিথিন/প্লাস্টিক/ক্যানভাস', 'খড়/বাঁশ'],
    mud: ['কাদামাটি/শক্ত মাটি', 'মাটির'],
    tin: ['টিন (সিআই সিট)', 'টিন', 'টিন/কাঠের', 'টিন/কাঠ'],
    wood: ['কাঠ'],
    brick: ['ইট/সিমেন্ট'],
    mixed: ['মিশ্র ইট/টিন/বাঁশ/কাঠ/মাটি', 'মিশ্র']
  };
  D.ROOF = {
    straw: ['খড়/বাঁশ/পলিথিন/প্লাস্টিক/ক্যানভাস', 'খড়/বাঁশ', 'বাঁশ/খড়'],
    tin: ['টিন (সিআই সিট)', 'টিন', 'টিন/কাঠ'],
    tile: ['টালি', 'ট্যালী'],
    brick: ['ইট/সিমেন্ট']
  };
  D.FLOOR = {
    cement: ['ঢালাই (সিমেন্ট/কংক্রিট/ইট/পোড়ামাটি)', 'ঢালাই'],
    tiles: ['টাইলস/মোজাইক'],
    mud: ['মাটি'],
    wood: ['কাঠ'],
    bamboo: ['বাঁশ/চাটাই/তালগাছ/সুপারি গাছের গুঁড়ি']
  };
  D.TOILET = {
    improved: ['স্যানিটারি/ উন্নত ল্যাট্রিন', 'উন্নত', 'ফ্লাশ', 'স্ল্যাবসহ পিট'],
    unimproved: ['অনুন্নত', 'কাঁচা', 'খোলা/ঝুলন্ত ল্যাট্রিন', 'ঝুলন্ত', 'কাঁচা পায়খানা', 'পিট/গর্ত', 'কাঁচা/ঝুলন্ত'],
    none: ['কোনোটিই নেই', 'খোলা জায়গা', 'টয়লেট নেই']
  };
  D.WATER = {
    supply: ['সাপ্লাই', 'ট্যাপ/পাইপ'],
    tubewell: ['টিউবওয়েল', 'নলকূপ'],
    bottle: ['বোতলজাত পানি/জার'],
    protected_well: ['সুরক্ষিত কূপ/রিংওয়েল'],
    unprotected_well: ['অরক্ষিত কূপ/রিংওয়েল'],
    pond_river: ['পুকুর/নদী/খাল/লেক'],
    spring: ['ঝরনা/ছড়া/ঝিরি'],
    rain: ['বৃষ্টির পানি'],
    tanker: ['ট্যাংকার-ট্রাক'],
    ro_psf: ['রিভার্স ওসমোসিস/পিএসএফ'],
    atm: ['ওয়াটার এটিএম বুথ', 'ওয়াটার এটিএম বুথ (ড্রিংকওয়েল)'],
    well: ['কূপ/কুয়া']
  };
  D.FUEL = {
    straw: ['খড়/পাতা/তুষ/ভুষি'],
    wood: ['কাঠ/খড়ি/লাকড়ি'],
    dung: ['কাঠকয়লা/চারকোল/শুকনো গোবর', 'গোবর', 'কয়লা/চারকোল/শুকনো গোবর'],
    kerosene: ['কেরোসিন/প্যারাফিন'],
    diesel: ['পেট্রোল/ডিজেল'],
    electric: ['বিদ্যুৎ'],
    supply_gas: ['সাপ্লাই গ্যাস', 'পাইপলাইন গ্যাস', 'প্রাকৃতিক গ্যাস'],
    lpg: ['এলপিজি গ্যাস'],
    biogas: ['বায়োগ্যাস'],
    other: ['অন্যান্য']
  };
  D.ELECTRICITY = {
    grid: ['জাতীয় গ্রিড'],
    solar: ['সৌরবিদ্যুৎ/সোলার', 'সোলার', 'সৌরবিদ্যুৎ(সোলার)'],
    none: ['বিদ্যুৎ সুবিধা নেই', 'নেই']
  };
  D.TENURE = {
    own: ['নিজস্ব', 'নিজ'],
    rent: ['ভাড়া (একক)', 'ভাড়া'],
    sublet: ['ভাড়া (সাবলেট)', 'সাবলেট'],
    rent_free: ['বিনা ভাড়া', 'বিনা ভাড়ায়'],
    khas_other: ['খাস জমি', 'অন্যের জমি', 'সরকারী খাস জমি/ আশ্রয়ন', 'সরকারি খাস জমি/আশ্রয়ন', 'আশ্রয়ন']
  };
  D.LOCATION = {
    rural: ['ইউনিয়ন/পল্লী এলাকায়'],
    pourashava: ['জেলা পৌরসভা/উপজেলার পৌরসভা/যে কোন পৌরসভায়'],
    city: ['সিটি কর্পোরেশন', 'সিটি কর্পোরেশন এলাকায়'],
    upazila_town: ['কেন্দ্রীয উপজেলায়/উপজেলা শহরে', 'কেন্দ্রীয় উপজেলায়/উপজেলা শহরে', 'উপজেলা শহরে'],
    cantonment: ['ক্যান্টনমেন্ট বা সেনানিবাস', 'সেনানিবাস', 'ক্যান্টনমেন্ট']
  };
  D.URBAN = new Set(['pourashava', 'city', 'upazila_town', 'cantonment']);
  D.HEALTH = {
    capable: ['কর্মক্ষম'],
    incapable: ['সম্পূর্ণ অক্ষম', 'অক্ষম'],
    partial: ['আংশিক কর্মক্ষম'],
    disabled: ['প্রতিবন্ধী']
  };
  D.OCC = {
    farming: ['কৃষিকাজ', 'কৃষক', 'কৃষিকাজ (শস্য/মৎস্য/প্রাণি/বন)'],
    business: ['ব্যবসা'],
    private_job: ['বেসরকারি চাকরি'],
    govt_job: ['সরকারি চাকরি'],
    day_labor: ['দিনমজুর', 'কৃষি/অকৃষি দিনমজুর'],
    garment: ['গার্মেন্টস কর্মী'],
    rickshaw: ['রিকশা/ভ্যানচালক'],
    transport: ['পরিবহন শ্রমিক'],
    hotel: ['হোটেল/রেস্টুরেন্ট কর্মী'],
    domestic: ['গৃহকর্মী'],
    student: ['ছাত্র/ছাত্রী'],
    trainee: ['শিক্ষানবিশ'],
    unemployed: ['বেকার'],
    retired: ['অবসরপ্রাপ্ত/পেনশনভোগী', 'পেনশনভোগী'],
    elderly: ['বয়স্ক/অক্ষম/অসুস্থ'],
    housewife: ['গৃহিণী', 'গৃহীনি'],
    other: ['অন্যান্য']
  };
  D.ASSETS = {
    computer: ['কম্পিউটার/ল্যাপটপ'],
    car: ['মোটর কার', 'মোটর কার (সেডান/মাইক্রো/SUV/জিপ)', 'কার', 'গাড়ী', 'গাড়ি'],
    motorcycle: ['মোটর সাইকেল', 'মোটরসাইকেল'],
    tv: ['টেলিভিশন'],
    mobile: ['মোবাইল ফোন'],
    camera: ['ক্যামেরা'],
    fridge: ['রেফ্রিজারেটর/ওভেন/ওয়াশিং মেশিন'],
    carpet: ['কার্পেট'],
    pump: ['কৃষি সেচের পাওয়ার পাম্প', 'সেচ পাম্প'],
    solar: ['সোলার প্যানেল'],
    fan: ['বৈদ্যুতিক পাখা'],
    sofa: ['সোফা সেট'],
    bed: ['খাট'],
    dining_table: ['ডাইনিং টেবিল'],
    almirah: ['আলমারি/ওয়ারড্রব/শোকেস/ড্রেসিং টেবিল', 'আলমারি/ওয়ারড্রব /শোকেস/ ড্রেসিং টেবিল'],
    tiller: ['পাওয়ার টিলার'],
    tubewell: ['টিউবওয়েল'],
    boat: ['নৌকা'],
    bicycle: ['সাইকেল', 'বাইসাইকেল', 'সাইকেল/রিকশা'],
    heater: ['হিটার/ইনডাকশন চুলা'],
    dish: ['ভিসিআর/ভিসিপি/ডিশ সংযোগ']
  };

  // Normalize all option strings so nukta variants (য়/য়, ড়/ড়, ঢ়/ঢ়) always match
  for (const map of [
    D.GENDER, D.MARITAL, D.RELATION, D.LABORER, D.WALL, D.ROOF, D.FLOOR,
    D.TOILET, D.WATER, D.FUEL, D.ELECTRICITY, D.TENURE, D.LOCATION,
    D.HEALTH, D.OCC, D.ASSETS
  ]) {
    for (const k of Object.keys(map)) {
      map[k] = map[k].map(normBn);
    }
  }

  D.ASSET_BN = {
    computer: 'কম্পিউটার/ল্যাপটপ', car: 'মোটর কার', motorcycle: 'মোটরসাইকেল',
    tv: 'টেলিভিশন', mobile: 'মোবাইল ফোন', camera: 'ক্যামেরা',
    fridge: 'ফ্রিজ/ওভেন/ওয়াশিং মেশিন', carpet: 'কার্পেট', pump: 'সেচ পাম্প',
    solar: 'সোলার প্যানেল', fan: 'বৈদ্যুতিক পাখা', sofa: 'সোফা সেট',
    bed: 'খাট', dining_table: 'ডাইনিং টেবিল', almirah: 'আলমারি/শোকেস',
    tiller: 'পাওয়ার টিলার', tubewell: 'টিউবওয়েল', boat: 'নৌকা',
    bicycle: 'সাইকেল', heater: 'হিটার/ইনডাকশন', dish: 'ডিশ সংযোগ'
  };
  D.WALL_BN = { straw: 'খড়/বাঁশ/পলিথিন', mud: 'মাটি', tin: 'টিন', wood: 'কাঠ', brick: 'ইট/সিমেন্ট', mixed: 'মিশ্র' };
  D.FLOOR_BN = { mud: 'মাটি', bamboo: 'বাঁশ/চাটাই', wood: 'কাঠ', cement: 'ঢালাই', tiles: 'টাইলস/মোজাইক' };
  D.ROOF_BN = { straw: 'খড়/বাঁশ/পলিথিন', tin: 'টিন', tile: 'টালি', brick: 'ইট/সিমেন্ট' };

  // Built-in fallback lookup map (from live fc.bhata.gov.bd lookups)
  const FALLBACK_LOOKUPS = {
    // Gender (2)
    23: 'পুরুষ', 24: 'নারী', 95: 'হিজড়া',
    // Education (8)
    88: 'নিরক্ষর/কোনো শিক্ষা প্রতিষ্ঠানে যায়নি', 188: 'প্লে / নার্সারি / কেজি / প্রাক-প্রাথমিক',
    189: '১ম শ্রেণির শিক্ষার্থী', 190: '১ম–৪র্থ শ্রেণি পাশ', 191: '৫ম/পিইসি/ইবতেদায়ী',
    192: '৬ষ্ঠ–৭ম', 89: 'অষ্টম শ্রেণি / জেএসসি / জেডিসি', 193: '৯ম',
    90: 'এসএসসি / দাখিল / ও-লেভেল', 91: 'এইচএসসি / আলিম / এ-লেভেল',
    92: 'স্নাতক (সম্মান)', 93: 'স্নাতকোত্তর / কামিল', 194: 'পিএইচডি',
    195: 'এমবিবিএস/বিডিএস', 196: 'নার্সিং/মিডওয়াইফারি', 197: 'ইঞ্জিনিয়ারিং (বিএসসি+)',
    198: 'ডিপ্লোমা', 199: 'উপানুষ্ঠানিক', 94: 'অন্যান্য',
    // Disability type (11)
    247: 'শারীরিক প্রতিবন্ধিতা', 248: 'দৃষ্টি প্রতিবন্ধিতা', 249: 'শ্রবণ প্রতিবন্ধিতা',
    250: 'বাক প্রতিবন্ধিতা', 251: 'বুদ্ধি প্রতিবন্ধিতা', 252: 'মানসিক প্রতিবন্ধিতা',
    253: 'অটিজম', 254: 'শ্রবণ-দৃষ্টিপ্রতিবন্ধিতা', 255: 'মস্তিষ্কের ক্ষতিজনিত',
    256: 'বহুমাত্রিক', 257: 'ডাউন সিনড্রোম', 258: 'অন্যান্য',
    // Marital (32)
    101: 'বিবাহিত', 102: 'অবিবাহিত', 103: 'বিধবা', 104: 'স্বামী নিগৃহীতা',
    244: 'তালাকপ্রাপ্ত', 245: 'দাম্পত্য বিচ্ছিন্ন', 276: 'বিপত্নীক',
    // Occupation (34)
    109: 'শ্রমজীবী', 181: 'গৃহীনি', 150: 'দিনমজুর', 151: 'কৃষিকাজ',
    149: 'ব্যবসা', 107: 'চাকুরি', 106: 'শিক্ষার্থী', 108: 'কর্মহীন', 110: 'অন্যান্য',
    // Nominee relation (38)
    138: 'স্বামী/স্ত্রী', 139: 'পরিবারের সদস্য', 140: 'নিকট আত্মীয়', 141: 'পিতা/মাতা',
    // Relation (41)
    260: 'নিজ', 157: 'পিতা', 158: 'মাতা', 159: 'স্বামী', 160: 'পুত্র', 161: 'কন্যা',
    173: 'দাদা', 174: 'দাদী', 175: 'ভাই', 176: 'বোন', 177: 'শ্বশুর', 178: 'শ্বাশুড়ি',
    179: 'দেবর', 180: 'ননদ', 182: 'ছেলের বউ', 183: 'নাতি', 184: 'নাতিন', 186: 'স্ত্রী',
    187: 'জামাতা', 262: 'বেতনভুক্ত গৃহকর্মী', 263: 'অন্যান্য আত্মীয়', 264: 'অনাত্মীয়', 265: 'শ্যালক/শ্যালিকা',
    // Health (43)
    203: 'কর্মক্ষম', 204: 'সম্পূর্ণ অক্ষম', 205: 'আংশিক কর্মক্ষম', 206: 'প্রতিবন্ধী',
    // Livelihood (44)
    210: 'কৃষিকাজ (শস্য/মৎস্য/প্রাণি/বন)', 211: 'ব্যবসা', 212: 'বেসরকারি চাকরি',
    213: 'সরকারি চাকরি', 214: 'কৃষি/অকৃষি দিনমজুর', 215: 'গার্মেন্টস কর্মী',
    216: 'রিকশা/ভ্যানচালক', 217: 'পরিবহন শ্রমিক', 218: 'হোটেল/রেস্টুরেন্ট কর্মী',
    219: 'গৃহকর্মী', 220: 'ছাত্র/ছাত্রী', 221: 'শিক্ষানবিশ', 222: 'বেকার',
    223: 'অবসরপ্রাপ্ত/পেনশনভোগী', 224: 'বয়স্ক/অক্ষম/অসুস্থ', 225: 'গৃহিণী',
    275: 'প্রযোজ্য নয়(শিশুদের ক্ষেত্রে)', 226: 'অন্যান্য',
    // Literacy (45)
    241: 'পড়তে ও লিখতে পারেন', 242: 'শুধু পড়তে পারেন', 243: 'কোনোটিই পারেন না'
  };

  let lookupCache = { ...FALLBACK_LOOKUPS };
  let lookupsPromise = null;
  const inFlight = new Map();

  D.getVueRoot = () => {
    const app = document.querySelector('#app');
    if (app && app.__vue__) return app.__vue__.$root || app.__vue__;
    const el = [...document.querySelectorAll('div')].find((x) => x.__vue__);
    return el ? (el.__vue__.$root || el.__vue__) : null;
  };

  D.getToken = () => {
    const r = D.getVueRoot();
    return (
      r?.$store?.state?.familyCardToken ||
      r?.$store?.state?.token ||
      localStorage.getItem('familyCardToken') ||
      localStorage.getItem('token') ||
      sessionStorage.getItem('familyCardToken') ||
      sessionStorage.getItem('token') ||
      ''
    );
  };

  D.ensureLookups = async (tok) => {
    if (!tok) return lookupCache;
    if (lookupsPromise) return lookupsPromise;

    lookupsPromise = (async () => {
      const types = [2, 8, 11, 32, 34, 38, 41, 43, 44, 45];
      const headers = { Authorization: 'Bearer ' + tok, Accept: 'application/json' };
      let okCount = 0;

      await Promise.all(types.map(async (t) => {
        try {
          const res = await fetch(`${API_ORIGIN}/global/lookup/get/${t}?lang=bn`, { headers });
          if (!res.ok) return;
          okCount++;
          const j = await res.json();
          const arr = Array.isArray(j)
            ? j
            : (Array.isArray(j?.data)
                ? j.data
                : (Array.isArray(j?.data?.data)
                    ? j.data.data
                    : Object.values(j || {}).find(Array.isArray) || []));
          for (const item of arr) {
            if (item && item.id != null) {
              const label = normBn(item.value_bn || item.name_bn || item.value_en || item.name_en || '');
              if (label) lookupCache[+item.id] = label;
            }
          }
        } catch (e) {}
      }));

      if (okCount === 0) lookupsPromise = null;
      return lookupCache;
    })();

    return lookupsPromise;
  };

  // ---- Normalizer helpers (exact port of normalize.pyc) ----
  const pickVal = (...vals) => {
    for (const v of vals) {
      if (v !== null && v !== undefined && String(v).trim() !== '') {
        return String(v).trim();
      }
    }
    return '';
  };

  const objLabel = (o) => {
    if (!o || typeof o !== 'object') return '';
    return normBn(pickVal(o.value_bn, o.name_bn, o.value_en, o.name_en));
  };

  const codeOf = (raw, opts, cutoff = 0.6) => {
    if (U.isNa(raw)) return null;
    return U.bestOption(normBn(raw), opts, cutoff)[0];
  };

  const yesnoOf = (raw) => {
    if (typeof raw === 'boolean') return raw;
    if (raw === 1 || raw === '1') return true;
    if (raw === 0 || raw === '0') return false;
    if (U.isNa(raw)) return null;
    const s = normBn(raw);
    const sl = s.toLowerCase();
    const sk = U.skeleton(s);
    if (sk === 'হ' || sk === 'হযা' || sk === 'হযাঁ' || s.startsWith('হ') || sl === 'yes' || sl === 'true') return true;
    if (sk === 'ন' || sl === 'no' || sl === 'false') return false;
    return null;
  };

  const relationOf = (raw) => {
    if (U.isNa(raw)) return null;
    const r = normBn(raw);
    if (r === 'ী' || r === '্রী') return 'spouse';
    const sk = U.skeleton(r);
    if (sk === 'ম' || sk === 'সতর' || sk === 'সবম') return 'spouse';
    return codeOf(r, D.RELATION, 0.5);
  };

  const landOf = (raw) => {
    if (U.isNa(raw)) return null;
    const s = normBn(raw);
    const t = U.toAsciiDigits(s);
    const nums = (t.match(/\d+(?:\.\d+)?/g) || []).map(Number);
    if (/নেই|নই|জমি নেই/.test(s) && !nums.length) return 'none';
    if (nums.length) {
      const mx = Math.max(...nums);
      if (mx > 0.5 && (nums.length > 1 || !/কম|নিচে|িনেচ|নীচে/.test(s))) return 'gt050';
      if (mx <= 0.5 && /কম|নিচে|িনেচ|নীচে|পর্যন্ত/.test(s)) return 'le050';
      if (mx === 0.5 && /বেশি|বশী|বিশ|উপর|উপের|অধিক/.test(s)) return 'gt050';
    }
    return null;
  };

  const ageBandOf = (raw) => {
    if (!raw) return null;
    const nums = (U.toAsciiDigits(raw).match(/\d+/g) || []).map((x) => parseInt(x, 10));
    if (nums.length >= 2) return [nums[0], nums[1]];
    if (nums.length === 1) {
      return /উপর|উপের|ঊর্ধ্ব|বেশি|বশী/.test(String(raw)) ? [nums[0], 200] : [0, nums[0]];
    }
    return null;
  };

  const extractLocation = (locObj, addressStr, postCode) => {
    const out = {
      division: '', district: '', upazila: '', union: '', ward: '',
      address: String(addressStr || '').trim(),
      post_code: String(postCode || '').trim(),
      adminAll: []
    };
    let cur = locObj;
    let guard = 0;
    while (cur && typeof cur === 'object' && guard < 10) {
      guard++;
      const bn = normBn(cur.name_bn || '');
      const en = String(cur.name_en || '').trim();
      const val = bn || en;
      if (bn) out.adminAll.push(bn);
      if (en) out.adminAll.push(en);
      const tp = String(cur.type || '').toLowerCase();
      if (tp === 'division' && !out.division) out.division = val;
      else if (tp === 'district' && !out.district) out.district = val;
      else if ((tp === 'thana' || tp === 'upazila' || tp === 'city_corporation' || tp === 'city_corp' || tp === 'district_pouroshava' || tp === 'district_pourashava') && !out.upazila) out.upazila = val;
      else if ((tp === 'union' || tp === 'pourashava' || tp === 'pouroshava') && !out.union) out.union = val;
      else if (tp === 'ward' && !out.ward) out.ward = val;
      cur = cur.parent;
    }
    return out;
  };

  D.normalizeApiResponse = (json) => {
    const a = json.application || json || {};
    const lk = (id) => (id !== null && id !== undefined && lookupCache[+id]) ? normBn(lookupCache[+id]) : '';

    const bdt = U.parseIsoToBdt(a.created_at || a.updated_at);
    const refDate = bdt ? bdt.refDate : null;

    // 1. Subvariables (PMT) — supports both grouped {header, values[]} and flat formats
    const subs = Array.isArray(a.subvariable) ? a.subvariable : [];
    const subEntries = [];
    const subByPid = {};
    const assetRawList = [];

    for (const x of subs) {
      if (!x || typeof x !== 'object') continue;
      if (x.header && Array.isArray(x.values)) {
        const pid = +x.header.id;
        const pbn = normBn(x.header.name_bn || '');
        const pen = String(x.header.name_en || '');
        const vals = x.values
          .map((v) => normBn(pickVal(v?.name_bn, v?.pivot?.value, v?.value, v?.name_en)))
          .filter((v) => v !== '');
        if (pid === 47 || pbn.includes('পরিসম্পদ')) {
          for (const val of vals) {
            if (!U.isNa(val)) assetRawList.push(val);
          }
        } else if (vals.length) {
          const joined = vals.join(', ');
          subByPid[pid] = joined;
          subEntries.push({ pid, pbn, pen, val: joined });
        }
      } else {
        const pid = +x.parent_id;
        const pbn = normBn(x.parent?.name_bn || '');
        const pen = String(x.parent?.name_en || '');
        const val = normBn(pickVal(x.name_bn, x.pivot?.value, x.value, x.name_en));
        if (pid === 47 || pbn.includes('পরিসম্পদ')) {
          if (val && !U.isNa(val)) assetRawList.push(val);
        } else if (val !== '') {
          subByPid[pid] = val;
          subEntries.push({ pid, pbn, pen, val });
        }
      }
    }
    const getSub = (pid, rx) => {
      if (subByPid[pid] !== undefined) return subByPid[pid];
      if (!rx) return '';
      const hit = subEntries.find((e) => rx.test(e.pbn + ' ' + e.pen));
      return hit ? hit.val : '';
    };

    // 2. Additional fields (with fallback to unique_additional_fields)
    const addis = Array.isArray(a.allow_addi_field_value) ? a.allow_addi_field_value : [];
    const addiByFid = {};
    for (const x of addis) {
      const fid = +x.additional_field_id;
      const val = normBn(pickVal(x.value_bn, x.pivot?.value, x.value, x.value_en));
      if (val !== '') addiByFid[fid] = val;
    }
    if (json.unique_additional_fields && typeof json.unique_additional_fields === 'object') {
      for (const [k, obj] of Object.entries(json.unique_additional_fields)) {
        const fid = +(obj?.id ?? k);
        if (addiByFid[fid] !== undefined) continue;
        const firstVal = Array.isArray(obj?.allow_addi_field_values) ? obj.allow_addi_field_values[0] : null;
        const val = normBn(pickVal(firstVal?.value_bn, firstVal?.value, obj?.pivot?.value, firstVal?.value_en));
        if (val !== '') addiByFid[fid] = val;
      }
    }
    const getAddi = (fid, rx) => {
      if (addiByFid[fid] !== undefined) return addiByFid[fid];
      if (!rx) return '';
      const hit = addis.find((x) => rx.test(normBn(x.allow_addi_field?.name_bn || '') + ' ' + String(x.allow_addi_field?.name_en || '')));
      return hit ? normBn(pickVal(hit.value_bn, hit.pivot?.value, hit.value, hit.value_en)) : '';
    };

    // 3. Assets
    const assets = new Set();
    const assetsBlank = assetRawList.length === 0;
    for (const part of assetRawList) {
      const c = codeOf(part, D.ASSETS, 0.6);
      if (c) assets.add(c);
    }

    // 4. Addresses
    const cur = extractLocation(a.current_location, a.current_address, a.current_post_code);
    const perm = extractLocation(a.permanent_location, a.permanent_address, a.permanent_post_code);

    // 5. Account & Nominee
    const isMfs = (+a.account_type === 2) || (!!a.mfs && !a.bank);
    const rawAccNo = U.toAsciiDigits(a.account_number || '').replace(/\s+/g, '');
    const rawMfsNo = U.toAsciiDigits(a.mfs_number || '').replace(/\s+/g, '');
    const accOwnerRaw = objLabel(a.account_owner);
    const nomRelRaw = normBn(
      objLabel(a.get_nominee_relationship) ||
      lk(a.nominee_relation_with_beneficiary) ||
      (typeof a.nominee_relation_with_beneficiary === 'string' && !/^\d+$/.test(a.nominee_relation_with_beneficiary.trim())
        ? a.nominee_relation_with_beneficiary
        : '')
    );

    // 6. Family members (use application.family_members for complete fields)
    const rawMembers = (Array.isArray(a.family_members) && a.family_members.length)
      ? a.family_members
      : (json.family_members || []);

    const members = rawMembers.map((m, idx) => {
      const dobRaw = m.dob || m.date_of_birth || '';
      const dob = U.parseDate(dobRaw);
      const relRaw = objLabel(m.relationship) || lk(m.relationship_id);
      const genderRaw = lk(m.gender_id) || objLabel(m.gender);
      const marId = m.maritial_status_id ?? m.marital_status_id;
      const marRaw = lk(marId) || objLabel(m.marital_status) || objLabel(m.maritial_status);
      const eduRaw = lk(m.education_status_id) || objLabel(m.education_status);
      const litRaw = lk(m.literacy_id) || objLabel(m.literacy);
      const healthRaw = lk(m.health_condition_id) || objLabel(m.health_condition);
      const livRaw = lk(m.livelihood_profession_id) || objLabel(m.livelihood_profession);
      const disTypeRaw = lk(m.disability_type_id) || objLabel(m.disability_type);
      const idType = String(m.verification_type) === '1'
        ? 'NID'
        : (String(m.verification_type) === '2' ? 'BRN' : null);
      const idNo = U.toAsciiDigits(m.verification_number || '').trim();
      const mob = U.isNa(m.mobile_number) ? '' : U.toAsciiDigits(m.mobile_number || '').trim();
      const income = U.parseIntBn(m.estimate_annual_income) || 0;

      return {
        line: idx + 1,
        name_bn: String(m.name_bn || '').trim(),
        name_en: String(m.name_en || '').trim(),
        dob,
        dob_impossible: U.isImpossibleDate(dobRaw),
        age: refDate ? U.ageOn(dob, refDate) : null,
        id_type: idType,
        id_no: idNo,
        relation: relationOf(relRaw),
        relation_raw: relRaw,
        gender: codeOf(genderRaw, D.GENDER),
        marital: codeOf(marRaw, D.MARITAL),
        mobile: mob,
        income,
        govt_employee: yesnoOf(m.is_gov_job_holder),
        disabled: yesnoOf(m.is_member_disabled),
        disability_type: disTypeRaw,
        student: yesnoOf(m.is_currently_student),
        education: eduRaw,
        literacy: litRaw,
        health: codeOf(healthRaw, D.HEALTH),
        livelihood: codeOf(livRaw, D.OCC, 0.6),
        livelihood_raw: livRaw
      };
    });

    // 7. Cash usages
    const cashList = json.cash_usages || a.cash_usages || [];
    const moneyItems = cashList.map((x) => [
      normBn(x.value_bn || x.value_en || ''),
      U.parseIntBn(x.amount) || 0,
      String(x.keyword || ''),
      x.lookup_id ?? null
    ]);
    const moneySum = moneyItems.reduce((s, x) => s + x[1], 0);
    const moneyTotal = U.parseIntBn(json.cash_usage_cap ?? a.cash_usage_cap);

    // 8. Applicant record
    const appDobRaw = a.date_of_birth || '';
    const appDob = U.parseDate(appDobRaw);
    const ageField = U.parseIntBn(a.age);
    const appAge = ageField !== null ? ageField : (appDob && refDate ? U.ageOn(appDob, refDate) : null);
    const appGenderRaw = lk(a.gender_id) || objLabel(a.gender);
    const appMaritalRaw = objLabel(a.marital_status) || lk(a.marital_status_id);
    const locCode = codeOf(getSub(530, /অবস্থিত|Location/i), D.LOCATION);
    const isUrban = D.URBAN.has(locCode)
      || (+a.current_location_type_id === 1)
      || (+a.current_location_type_id === 3)
      || !!a.current_city_corp_id
      || !!a.current_district_pourashava_id;

    const abroad = (U.parseIntBn(getAddi(139, /বিদেশে.*পুরুষ|Male.*abroad/i)) || 0)
      + (U.parseIntBn(getAddi(140, /বিদেশে.*মহিলা|Female.*abroad/i)) || 0)
      + (U.parseIntBn(getAddi(141, /বিদেশে.*হিজড়া|Hijra.*abroad/i)) || 0);

    return {
      id: a.id,
      app_id: U.toAsciiDigits(a.application_id || '').trim(),
      app_bdt: bdt,
      ref_date: refDate,
      name_bn: String(a.name_bn || '').trim(),
      name_en: String(a.name_en || '').trim(),
      gender: codeOf(appGenderRaw, D.GENDER),
      nid: U.toAsciiDigits(a.verification_number || '').trim(),
      mobile: U.isNa(a.mobile) ? '' : U.toAsciiDigits(a.mobile || '').trim(),
      dob: appDob,
      age: appAge,
      age_field: ageField,
      marital: codeOf(appMaritalRaw, D.MARITAL),
      father_bn: U.isNa(a.father_name_bn) ? '' : String(a.father_name_bn).trim(),
      father_en: U.isNa(a.father_name_en) ? '' : String(a.father_name_en).trim(),
      mother_bn: U.isNa(a.mother_name_bn) ? '' : String(a.mother_name_bn).trim(),
      mother_en: U.isNa(a.mother_name_en) ? '' : String(a.mother_name_en).trim(),
      cur,
      perm,
      is_urban: isUrban,
      account_type: isMfs ? 'MFS' : (a.bank ? 'ব্যাংক' : ''),
      bank_name: String(a.bank?.name_bn || a.mfs?.name_bn || '').trim(),
      account_owner_self: U.isNa(accOwnerRaw)
        ? null
        : (U.skeleton(accOwnerRaw) === 'নজ' || U.skeleton(accOwnerRaw) === 'নিজ'),
      account_name: U.isNa(a.account_name) ? '' : String(a.account_name).trim(),
      account_no: isMfs ? '' : rawAccNo,
      mfs_number: isMfs ? (rawMfsNo || rawAccNo) : rawMfsNo,
      branch: String(a.branch?.name_bn || a.branch?.name_en || '').trim(),
      nominee_name_bn: U.isNa(a.nominee_bn) ? '' : String(a.nominee_bn).trim(),
      nominee_name_en: U.isNa(a.nominee_en) ? '' : String(a.nominee_en).trim(),
      nominee_relation: relationOf(nomRelRaw),
      nominee_id: U.toAsciiDigits(a.nominee_verification_number || '').trim(),
      nominee_dob: U.parseDate(a.nominee_date_of_birth),
      nominee_dob_impossible: U.isImpossibleDate(a.nominee_date_of_birth),
      nominee_address: U.isNa(a.nominee_address) ? '' : String(a.nominee_address).trim(),
      hh_size: U.parseIntBn(getSub(1, /সদস্য সংখ্যা|Households size/i)),
      family_size_hdr: U.parseIntBn(a.no_of_family_members),
      children: U.parseIntBn(getSub(7, /শিশু সংখ্যা|Number of children/i)),
      head_age_band: ageBandOf(getSub(12, /প্রধানের বয়স|head is aged/i)),
      head_edu: getSub(14, /প্রধানের শিক্ষা|Head's Education/i),
      spouse_edu: getSub(18, /স্বামীর শিক্ষা|level of spouse/i),
      laborer: codeOf(getSub(22, /শ্রমিক|Other members' occupation/i), D.LABORER),
      land: landOf(getSub(25, /জমির পরিমাণ|Land Ownership/i)),
      remittance: yesnoOf(getSub(29, /বিদেশে.*অর্থ|remittance/i)),
      wall: codeOf(getSub(30, /দেয়াল|Main Room Wall/i), D.WALL),
      roof: codeOf(getSub(393, /ছাদ|Main Room Roof/i), D.ROOF),
      floor: codeOf(getSub(536, /মেঝে|ফ্লোর|floor/i), D.FLOOR),
      dining: yesnoOf(getSub(33, /খাবার ঘর|dining/i)),
      kitchen: yesnoOf(getSub(36, /রান্নাঘর|kitchen/i)),
      water: codeOf(getSub(40, /খাবার পানি|Drinking Water/i), D.WATER),
      toilet: codeOf(getSub(41, /পায়খানা|টয়লেট|Latrine/i), D.TOILET),
      rooms: U.parseIntBn(getSub(500, /রুম\/কক্ষ|Number of Rooms/i)),
      location: locCode,
      fuel: codeOf(getSub(548, /জ্বালানি|primary fuel/i), D.FUEL),
      electricity: codeOf(getSub(567, /বিদ্যুৎ|electricity/i), D.ELECTRICITY),
      tenure: codeOf(getSub(571, /মালিকানা ধরণ|বসতঘরের মালিকানা/i), D.TENURE),
      ethnic: yesnoOf(getSub(576, /নৃগোষ্ঠী|ethnic/i)),
      lpg_kg: U.parseIntBn(getSub(579, /এলপিজি|LPG/i)),
      assets,
      assets_blank: assetsBlank,
      male_n: U.parseIntBn(getAddi(75, /পুরুষ সদস্য|No\. of Male/i)),
      female_n: U.parseIntBn(getAddi(77, /নারী সদস্য|Female/i)),
      hijra_n: U.parseIntBn(getAddi(142, /পরিবারে হিজড়া|Hijra member$/i)),
      abroad,
      members,
      applicant: members.find((m) => m.relation === 'self') || null,
      money_total: moneyTotal,
      money_sum: moneySum,
      money_items: moneyItems,
      thumbs: {
        photo: json.image || a.image || '',
        house: json.house_image || a.house_image || '',
        signature: json.signature || a.signature || ''
      }
    };
  };

  D.fetchApplication = async (id) => {
    const key = String(id || '');
    if (inFlight.has(key)) return inFlight.get(key);

    const tok = D.getToken();
    if (!tok) throw new Error('লগইন টোকেন পাওয়া যায়নি — পোর্টালে লগইন করা আছে কি না দেখুন।');

    const req = (async () => {
      await D.ensureLookups(tok);
      const res = await fetch(`${API_ORIGIN}/family-card/applications/applied/${key}?lang=bn`, {
        headers: { Authorization: 'Bearer ' + tok, Accept: 'application/json' },
        cache: 'no-store'
      });
      if (!res.ok) throw new Error(`API ত্রুটি (${res.status})`);
      const json = await res.json();
      return D.normalizeApiResponse(json);
    })();

    inFlight.set(key, req);
    try {
      return await req;
    } finally {
      inFlight.delete(key);
    }
  };

  KN.data = D;
})();
