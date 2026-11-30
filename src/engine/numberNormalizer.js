// Complete number parser (0-100 in Hindi, Marathi, and English; Roman + Devanagari),
// Devanagari digit conversion, fractional lakhs (dhai/adich = 2.5), and Aadhaar/OTP guard.

import { tokenize } from './textUtils';

const DEVANAGARI_DIGITS = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9'
};

const WORD_TO_NUM = {
  // 0-19 English
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100,

  // Fractional lakhs
  dedh: 1.5, deed: 1.5, did: 1.5, 'डेढ़': 1.5, 'दीड': 1.5,
  dhai: 2.5, dhaai: 2.5, adich: 2.5, adeech: 2.5, 'ढाई': 2.5, 'अडीच': 2.5,

  // 0-19 Hindi + Marathi Roman
  shunya: 0, ek: 1, do: 2, don: 2, teen: 3, tin: 3, char: 4, chaar: 4,
  paanch: 5, panch: 5, pach: 5, chhe: 6, chah: 6, saha: 6, saat: 7, sat: 7,
  aath: 8, ath: 8, nau: 9, nav: 9, das: 10, daha: 10, gyarah: 11, akra: 11,
  barah: 12, bara: 12, terah: 13, tera: 13, chaudah: 14, chauda: 14,
  pandrah: 15, pandhra: 15, solah: 16, sola: 16, satrah: 17, satra: 17,
  atharah: 18, athra: 18, unnees: 19, ekonis: 19,

  // 0-19 Hindi + Marathi Devanagari
  'शून्य': 0, 'एक': 1, 'दो': 2, 'दोन': 2, 'तीन': 3, 'चार': 4,
  'पांच': 5, 'पाँच': 5, 'पाच': 5, 'छह': 6, 'सहा': 6, 'सात': 7, 'आठ': 8,
  'नौ': 9, 'नऊ': 9, 'दस': 10, 'दहा': 10, 'ग्यारह': 11, 'अकरा': 11,
  'बारह': 12, 'बारा': 12, 'तेरह': 13, 'तेरा': 13, 'चौदह': 14, 'चौदा': 14,
  'पंद्रह': 15, 'पंधरा': 15, 'सोलह': 16, 'सोळा': 16, 'सत्रह': 17, 'सतरा': 17,
  'अठारह': 18, 'अठरा': 18, 'उन्नीस': 19, 'एकोणीस': 19,

  // 20-100 Hindi Roman
  bees: 20, bis: 20, ikkees: 21, ikkis: 21, baaees: 22, bais: 22,
  teees: 23, teis: 23, chaubees: 24, chaubis: 24, pachchees: 25, pachis: 25,
  chhabbees: 26, chhabis: 26, sattaaees: 27, sattais: 27, atthaaees: 28, atthais: 28,
  untees: 29, untis: 29, tees: 30, tis: 30, iktees: 31, iktis: 31,
  battees: 32, battis: 32, taintees: 33, taintis: 33, chauntees: 34, chauntis: 34,
  paintees: 35, paintis: 35, chhattees: 36, chhatis: 36, saintees: 37, saintis: 37,
  adtees: 38, arttees: 38, untaalees: 39, untalis: 39, chaalees: 40, chalis: 40,
  iktaalees: 41, iktalis: 41, bayaalees: 42, bayalis: 42, taintaalees: 43, taintalis: 43,
  chawaalees: 44, chawalis: 44, paintaalees: 45, paintalis: 45, pachalis: 45,
  chhiyaalees: 46, chhiyalis: 46, saintaalees: 47, saintalis: 47, adtaalees: 48, artalis: 48,
  unchaas: 49, unchas: 49, pachaas: 50, pachas: 50, ikyaavan: 51, ikyavan: 51,
  baavan: 52, bavan: 52, tirpan: 53, trepan: 53, chauvan: 54, chawan: 54,
  pachpan: 55, chhappan: 56, sattaavan: 57, sattavan: 57, atthaavan: 58, atthavan: 58,
  unsath: 59, saath: 60, sath: 60, iksath: 61, baasath: 62, basath: 62,
  tirsath: 63, tresath: 63, chaunsath: 64, chausath: 64, painsath: 65, pensath: 65,
  chhiyaasath: 66, chhiyasath: 66, sadsath: 67, sarsath: 67, adsath: 68, arsath: 68,
  unhattar: 69, sattar: 70, ikhattar: 71, bahattar: 72, tihattar: 73,
  chauhattar: 74, pachhattar: 75, pachattar: 75, chhihattar: 76, satattar: 77,
  sathattar: 77, athattar: 78, athhattar: 78, unyaasi: 79, unyasi: 79, unasi: 79,
  assi: 80, ikyaasi: 81, ikyasi: 81, bayaasi: 82, bayasi: 82, tiraasi: 83, tirasi: 83,
  chauraasi: 84, chaurasi: 84, pachaasi: 85, pachasi: 85, chhiyaasi: 86, chhiyasi: 86,
  sattaasi: 87, sattasi: 87, atthaasi: 88, atthasi: 88, navaasi: 89, navasi: 89,
  nabbe: 90, ikyaanbe: 91, ikyanve: 91, baanbe: 92, banve: 92, tiraanbe: 93, tiranve: 93,
  chauraanbe: 94, chauranve: 94, pachaanbe: 95, panchanbe: 95, panchanve: 95,
  chhiyaanbe: 96, chhiyanve: 96, sattaanbe: 97, sattanve: 97, atthaanbe: 98, atthanve: 98,
  ninyaanbe: 99, ninyanve: 99, sau: 100,

  // 20-100 Marathi Roman
  vees: 20, vis: 20, ekvees: 21, ekvis: 21, baavees: 22, bavis: 22,
  tevees: 23, tevis: 23, chovees: 24, chovis: 24, panchvees: 25, panchvis: 25,
  savvees: 26, savvis: 26, sattaavees: 27, sattavis: 27, atthaavees: 28, atthavis: 28,
  ekontees: 29, ekontis: 29, ektees: 31, ektis: 31,
  tehtees: 33, tehtis: 33, chautees: 34, chautis: 34, pastees: 35, pastis: 35,
  sadtees: 37, sadtis: 37, ekonchaalees: 39, ekonchalis: 39,
  ekkechaalees: 41, ekkechalis: 41, bechaalees: 42, bechalis: 42,
  trechaalees: 43, trechalis: 43, chaurechaalees: 44, chaurechalis: 44,
  panchechaalees: 45, panchechalis: 45, shehechaalees: 46, shehechalis: 46,
  sattechaalees: 47, sattechalis: 47, aththechaalees: 48, atthechalis: 48,
  ekonpannaas: 49, ekonpannas: 49, pannaas: 50, pannas: 50,
  ekkaavan: 51, ekkavan: 51, trepann: 53, chaupann: 54,
  panchaavan: 55, panchavan: 55, chhappann: 56,
  ekonsaath: 59, ekonsath: 59, eksasht: 61, baasasht: 62, basasht: 62,
  tresasht: 63, chausasht: 64, paasasht: 65, pasasht: 65, sahasasht: 66,
  sadsasht: 67, adsasht: 68, ekonsattar: 69, ekkahattar: 71,
  tryaahattar: 73, tryahattar: 73, chauryaahattar: 74, chauryahattar: 74,
  panchaahattar: 75, panchahattar: 75, shahaahattar: 76, shahahattar: 76,
  sattyaahattar: 77, satyahattar: 77, aththyaahattar: 78, athyahattar: 78,
  ekonainshi: 79, ainshi: 80, aishi: 80, ekkyainshi: 81, byainshi: 82,
  tryainshi: 83, chauryainshi: 84, panchyainshi: 85, shahainshi: 86,
  sattyainshi: 87, aththyainshi: 88, ekonnavvad: 89, navvad: 90,
  ekkyannav: 91, byannav: 92, tryannav: 93, chauryannav: 94, panchyannav: 95,
  shahannav: 96, sattyannav: 97, aththyannav: 98, navvyannav: 99, shambhar: 100,

  // 20-100 Hindi Devanagari
  'बीस': 20, 'इक्कीस': 21, 'बाईस': 22, 'तेईस': 23, 'चौबीस': 24, 'पच्चीस': 25,
  'छब्बीस': 26, 'सत्ताईस': 27, 'अट्ठाईस': 28, 'उनतीस': 29, 'तीस': 30,
  'इकतीस': 31, 'बत्तीस': 32, 'तैंतीस': 33, 'चौंतीस': 34, 'पैंतीस': 35,
  'छत्तीस': 36, 'सैंतीस': 37, 'अड़तीस': 38, 'उनतालीस': 39, 'चालीस': 40,
  'इकतालीस': 41, 'बयालीस': 42, 'तैंतालीस': 43, 'चवालीस': 44, 'पैंतालीस': 45,
  'छियालीस': 46, 'सैंतालीस': 47, 'अड़तालीस': 48, 'उनचास': 49, 'पचास': 50,
  'इक्यावन': 51, 'बावन': 52, 'तिरपन': 53, 'चौवन': 54, 'पचपन': 55,
  'छप्पन': 56, 'सत्तावन': 57, 'अट्ठावन': 58, 'उनसठ': 59, 'साठ': 60,
  'इकसठ': 61, 'बासठ': 62, 'तिरसठ': 63, 'चौंसठ': 64, 'पैंसठ': 65,
  'छियासठ': 66, 'सड़सठ': 67, 'अड़सठ': 68, 'उनहत्तर': 69, 'सत्तर': 70,
  'इकहत्तर': 71, 'बहत्तर': 72, 'बहात्तर': 72, 'तिहत्तर': 73, 'चौहत्तर': 74,
  'पचहत्तर': 75, 'छिहत्तर': 76, 'सतहत्तर': 77, 'अठहत्तर': 78, 'उनासी': 79, 'उन्यासी': 79,
  'अस्सी': 80, 'इक्यासी': 81, 'बयासी': 82, 'तिरासी': 83, 'चौरासी': 84,
  'पचासी': 85, 'छियासी': 86, 'सत्तासी': 87, 'अट्ठासी': 88, 'नवासी': 89,
  'नब्बे': 90, 'इक्यानवे': 91, 'बानवे': 92, 'तिरानवे': 93, 'चौरानवे': 94,
  'पचानवे': 95, 'पंचानेवे': 95, 'छियानवे': 96, 'सत्तानवे': 97, 'अट्ठानवे': 98,
  'निन्यानवे': 99, 'सौ': 100,

  // 20-100 Marathi Devanagari
  'वीस': 20, 'एकवीस': 21, 'बावीस': 22, 'तेवीस': 23, 'चोवीस': 24, 'पंचवीस': 25,
  'सव्वीस': 26, 'सत्तावीस': 27, 'अठ्ठावीस': 28, 'एकोणतीस': 29,
  'एकतीस': 31, 'तेहतीस': 33, 'चौतीस': 34, 'पस्तीस': 35, 'सदतीस': 37, 'अडतीस': 38,
  'एकोणचाळीस': 39, 'चाळीस': 40, 'एक्केचाळीस': 41, 'बेचाळीस': 42, 'त्रेचाळीस': 43,
  'चौरेचाळीस': 44, 'पंचेचाळीस': 45, 'शेहेचाळीस': 46, 'सत्तेचाळीस': 47, 'अठ्ठेचाळीस': 48,
  'एकोणपन्नास': 49, 'पन्नास': 50, 'एक्कावन्न': 51, 'बावन्न': 52, 'त्रेपन्न': 53,
  'चौपन्न': 54, 'पंचावन्न': 55, 'छप्पन्न': 56, 'सत्तावन्न': 57, 'अठ्ठावन्न': 58,
  'एकोणसाठ': 59, 'एकसष्ट': 61, 'बासष्ट': 62, 'त्रेसष्ट': 63, 'चौसष्ट': 64,
  'पासष्ट': 65, 'सहासष्ट': 66, 'सदसष्ट': 67, 'अडसष्ट': 68, 'एकोणसत्तर': 69,
  'एक्काहत्तर': 71, 'बाहत्तर': 72, 'त्र्याहत्तर': 73, 'चौऱ्याहत्तर': 74,
  'पंचाहत्तर': 75, 'शहाहत्तर': 76, 'सत्त्याहत्तर': 77, 'अठ्ठ्याहत्तर': 78,
  'एकोणऐंशी': 79, 'ऐंशी': 80, 'एक्क्याऐंशी': 81, 'ब्याऐंशी': 82, 'त्र्याऐंशी': 83,
  'चौऱ्याऐंशी': 84, 'पंच्याऐंशी': 85, 'शहाऐंशी': 86, 'सत्त्याऐंशी': 87, 'अठ्ठ्याऐंशी': 88,
  'एकोणनव्वद': 89, 'नव्वद': 90, 'एक्क्याण्णव': 91, 'ब्याण्णव': 92, 'त्र्याण्णव': 93,
  'चौऱ्याण्णव': 94, 'पंच्याण्णव': 95, 'शहाण्णव': 96, 'सत्त्याण्णव': 97, 'अठ्ठ्याण्णव': 98,
  'नव्याण्णव': 99, 'शंभर': 100
};

const ENGLISH_TENS = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90
};

const ENGLISH_UNITS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9
};

export function normalizeDevanagariDigits(text) {
  return (text || '').replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] || d);
}

export function collapseDigitSeparators(text) {
  let s = normalizeDevanagariDigits(text || '');
  let prev = '';
  while (s !== prev) {
    prev = s;
    s = s.replace(/(\d)[\s.-]+(\d)/g, '$1$2');
  }
  return s;
}

export function normalizeSpokenNumbers(rawText) {
  let text = normalizeDevanagariDigits(rawText || '');

  text = text.replace(/two[\s-]+point[\s-]+five/gi, '2.5');
  text = text.replace(/one[\s-]+point[\s-]+five/gi, '1.5');
  text = text.replace(/one[\s-]+hundred/gi, '100');

  const parts = text.split(/(\s+|[,?.!।;:"'()[\]{}]+)/);
  const out = [];
  for (let i = 0; i < parts.length; i += 1) {
    const raw = parts[i];
    const clean = raw.toLowerCase().trim();

    if (Object.prototype.hasOwnProperty.call(ENGLISH_TENS, clean)) {
      const nextSep = parts[i + 1] || '';
      const nextWord = (parts[i + 2] || '').toLowerCase().trim();
      if (/^[\s-]+$/.test(nextSep) && Object.prototype.hasOwnProperty.call(ENGLISH_UNITS, nextWord)) {
        out.push(String(ENGLISH_TENS[clean] + ENGLISH_UNITS[nextWord]));
        i += 2;
        continue;
      }
    }

    if (clean.includes('-')) {
      const [left, right] = clean.split('-');
      if (
        Object.prototype.hasOwnProperty.call(ENGLISH_TENS, left) &&
        Object.prototype.hasOwnProperty.call(ENGLISH_UNITS, right)
      ) {
        out.push(String(ENGLISH_TENS[left] + ENGLISH_UNITS[right]));
        continue;
      }
    }

    if (Object.prototype.hasOwnProperty.call(WORD_TO_NUM, clean)) {
      out.push(String(WORD_TO_NUM[clean]));
    } else {
      out.push(raw);
    }
  }

  return out.join('');
}

export function extractPercentage(rawText) {
  const normalized = normalizeSpokenNumbers(rawText);

  // Take the LAST valid percentage match (handles "72% nahi, 78% hai")
  const pctMatches = Array.from(
    normalized.matchAll(
      /(\d{2,3}(?:\.\d+)?)\s*(%|percent|per\s*cent|pratishat|takke|टक्के|प्रतिशत|परसेंट)/gi
    )
  );
  for (let i = pctMatches.length - 1; i >= 0; i -= 1) {
    const val = parseFloat(pctMatches[i][1]);
    if (val >= 20 && val <= 100) return val;
  }

  const correctionMatch = normalized.match(
    /(?:nahi|nahin|नहीं|नाही)[^0-9]{0,12}(\d{2,3}(?:\.\d+)?)/i
  );
  if (correctionMatch) {
    const val = parseFloat(correctionMatch[1]);
    if (val >= 20 && val <= 100) return val;
  }

  const marksMatch = normalized.match(
    /(?:marks|12th|barvi|barahvi|pcm|score|percentage|aaye|mile|aahe|मार्क्स|बारहवीं)[^0-9]{0,15}(\d{2,3}(?:\.\d+)?)/i
  );
  if (marksMatch) {
    const val = parseFloat(marksMatch[1]);
    if (val >= 20 && val <= 100) return val;
  }

  return null;
}

export function extractStandaloneNumber(rawText) {
  const normalized = normalizeSpokenNumbers(rawText).trim();
  const match = normalized.match(/^[^0-9]*(\d{2,3}(?:\.\d+)?)[^0-9]*$/);
  if (match) {
    const val = parseFloat(match[1]);
    if (val >= 20 && val <= 100) return val;
  }
  return null;
}

export function extractIncomeInLakhs(rawText) {
  const normalized = normalizeSpokenNumbers(rawText);

  const lakhMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(lakh|lac|lakhs|लाख)/i);
  if (lakhMatch) {
    return parseFloat(lakhMatch[1]);
  }

  const compact = normalized.replace(/,/g, '');
  const rawRupees = compact.match(/(?:^|[^\d])(\d{5,7})(?:$|[^\d])/);
  if (rawRupees) {
    const rupees = parseInt(rawRupees[1], 10);
    if (rupees >= 30000 && rupees <= 5000000) {
      return Number((rupees / 100000).toFixed(2));
    }
  }

  return null;
}

export function hasSensitiveIdDigits(rawText) {
  if (!rawText) return false;
  const collapsed = collapseDigitSeparators(rawText);

  if (/(?:^|[^\d])\d{12}(?:$|[^\d])/.test(collapsed)) {
    return true;
  }

  const tokens = tokenize(collapsed);
  const hasOtpWord = tokens.includes('otp') || tokens.includes('ओटीपी');
  if (hasOtpWord) {
    if (/(?:otp|ओटीपी)[^\d]{0,20}\d{4,8}(?:$|[^\d])/i.test(collapsed)) {
      return true;
    }
    if (/(?:^|[^\d])\d{4,8}[^\d]{0,20}(?:otp|ओटीपी)/i.test(collapsed)) {
      return true;
    }
  }

  return false;
}

export function formatRupeesSpoken(amount, lang) {
  const map = {
    120000: {
      hinglish: 'ek lakh bees hazaar rupaye',
      hindi: 'एक लाख बीस हजार रुपये',
      marathi: 'एक लाख वीस हजार रुपये',
      english: 'one lakh twenty thousand rupees'
    },
    110000: {
      hinglish: 'ek lakh das hazaar rupaye',
      hindi: 'एक लाख दस हजार रुपये',
      marathi: 'एक लाख दहा हजार रुपये',
      english: 'one lakh ten thousand rupees'
    },
    95000: {
      hinglish: 'panchaanbe hazaar rupaye',
      hindi: 'पचानवे हजार रुपये',
      marathi: 'पंच्याण्णव हजार रुपये',
      english: 'ninety five thousand rupees'
    },
    60000: {
      hinglish: 'saath hazaar rupaye',
      hindi: 'साठ हजार रुपये',
      marathi: 'साठ हजार रुपये',
      english: 'sixty thousand rupees'
    },
    180000: {
      hinglish: 'ek lakh assi hazaar rupaye',
      hindi: 'एक लाख अस्सी हजार रुपये',
      marathi: 'एक लाख ऐंशी हजार रुपये',
      english: 'one lakh eighty thousand rupees'
    },
    170000: {
      hinglish: 'ek lakh sattar hazaar rupaye',
      hindi: 'एक लाख सत्तर हजार रुपये',
      marathi: 'एक लाख सत्तर हजार रुपये',
      english: 'one lakh seventy thousand rupees'
    },
    155000: {
      hinglish: 'ek lakh pachpan hazaar rupaye',
      hindi: 'एक लाख पचपन हजार रुपये',
      marathi: 'एक लाख पंचावन्न हजार रुपये',
      english: 'one lakh fifty five thousand rupees'
    },
    5000: {
      hinglish: 'paanch hazaar rupaye',
      hindi: 'पांच हजार रुपये',
      marathi: 'पाच हजार रुपये',
      english: 'five thousand rupees'
    }
  };

  if (map[amount] && map[amount][lang]) {
    return map[amount][lang];
  }
  return `rupees ${Number(amount).toLocaleString('en-IN')}`;
}

export function formatINR(amount) {
  return `₹${Number(amount).toLocaleString('en-IN')}`;
}
