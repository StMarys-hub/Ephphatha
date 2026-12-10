/**
 * EPHPHATHA CHRISTMAS SPECIAL: DAILY READING FOCUS CHECK & YALDA (CHRISTMAS DAY) QUIZ
 *
 * Pastoral Persona:
 *   Warm, joyful Syro-Malabar Catholic priest guiding a parishioner through
 *   the Season of Suvara (Annunciation) toward Yalda (Nativity / Christmas).
 *
 * Scope (Strictly Focused):
 *   1. Daily Reading Focus Check (Days 1-25): One thoughtful, passage-specific
 *      A/B/C/D multiple-choice question per day that genuinely tests attentive
 *      reading (non-trivial even for an above-average Syro-Malabar Catholic).
 *   2. Strict Anti-Spoiler Rule: NEVER reveal the answer before the calendar
 *      day of reading arrives (during Dec 1-25) AND before the reader responds.
 *   3. Christmas Day Finale ("Journey to Bethlehem" Quiz): 10 interactive
 *      one-at-a-time questions with joyful Yalda greeting, final score,
 *      heartfelt Christmas message, and traditional Syro-Malabar blessing.
 *
 * Local-Only Persistence:
 *   All answers and quiz scores stay strictly on the reader's device in
 *   localStorage (zero sign-in, zero tracking).
 */

export const DAILY_FOCUS_STORAGE_KEY = 'ephphatha_xmas_daily_focus_v1';
export const YALDA_QUIZ_STORAGE_KEY = 'ephphatha_xmas_yalda_quiz_v1';

/**
 * Checks whether a given day's Focus Check (1..25) is unlocked today.
 * During December 1-25, future days remain sealed until their calendar day arrives
 * so answers are never revealed before the day of reading.
 */
export function isDailyFocusUnlocked(dayNum, now = new Date()) {
  const n = Number(dayNum);
  const safeDay = Number.isInteger(n) && n >= 1 && n <= 25 ? n : 1;
  const month = now.getMonth() + 1;
  const date = now.getDate();
  const isDecemberWindow = month === 12 && date >= 1 && date <= 25;

  if (isDecemberWindow && safeDay > date) {
    return {
      unlocked: false,
      isDecemberWindow: true,
      calendarDay: date,
      unlocksOnLabel: `Dec ${safeDay}`,
      unlocksOnLabelMl: `ഡിസംബർ ${safeDay}`,
      daysRemaining: safeDay - date
    };
  }

  return {
    unlocked: true,
    isDecemberWindow,
    calendarDay: isDecemberWindow ? date : null,
    unlocksOnLabel: `Dec ${safeDay}`,
    unlocksOnLabelMl: `ഡിസംബർ ${safeDay}`,
    daysRemaining: 0
  };
}

/**
 * Strict Christmas Day Finale Quiz gate:
 * Opens ONLY on Christmas Day (December 25).
 */
export function isChristmasQuizUnlocked(now = new Date()) {
  const month = now.getMonth() + 1;
  const date = now.getDate();
  const unlocked = month === 12 && date === 25;
  const daysRemaining = month === 12 && date >= 1 && date < 25 ? (25 - date) : 0;
  return {
    unlocked,
    daysRemaining,
    unlocksOnLabel: 'Dec 25',
    unlocksOnLabelMl: 'ഡിസംബർ 25'
  };
}

export function isYaldaChristmasDay(now = new Date()) {
  return isChristmasQuizUnlocked(now).unlocked;
}

export function getDaysUntilYalda(now = new Date()) {
  return isChristmasQuizUnlocked(now).daysRemaining;
}

export function getChristmasQuizLockedMessage(gate, langMode = 'bilingual') {
  if (langMode === 'ml') {
    return '🔒 ക്രിസ്മസ് ദിന ക്വിസ് ഡിസംബർ 25-ന് മാത്രമേ തുറക്കൂ!';
  }
  const days = gate?.daysRemaining || 0;
  return days > 0
    ? `🔒 The Christmas Day Quiz opens on December 25 (${days} ${days === 1 ? 'day' : 'days'} away)! Complete your Daily Focus Checks to prepare.`
    : '🔒 The Christmas Day Quiz opens exclusively on December 25!';
}

/**
 * 25 Daily Reading Focus Checks (Days 1 - 25).
 * Verified against NABRE, RSV-2CE, and the bundled POC Malayalam Bible,
 * with natural, idiomatic Kerala Syro-Malabar Malayalam.
 */
export const DAILY_FOCUS_QUESTIONS = Object.freeze([
  {
    day: 1,
    verseClue: 'Isaiah 7:12-13',
    pastoralGreetingEn: 'Shlama (Peace) to you, dear friend, as we begin our Season of Subara (Annunciation)! Let us check how closely your heart followed Isaiah’s exchange with King Ahaz today.',
    pastoralGreetingMl: 'ഈശോമിശിഹായ്ക്ക് സ്തുതിയായിരിക്കട്ടെ! മംഗളവാർത്താക്കാലത്തെ നമ്മുടെ ഈ യാത്ര തുടങ്ങുമ്പോൾ, ആഹാസ് രാജാവും ഏശയ്യാ പ്രവാചകനും തമ്മിൽ നടന്ന സംഭാഷണം എത്ര ശ്രദ്ധയോടെ വായിച്ചുവെന്ന് നോക്കാം.',
    questionEn: 'In Isaiah 7:10-14, before the sign of Emmanuel is announced, why did King Ahaz refuse to ask the Lord for a sign — and how did Isaiah answer the house of David?',
    questionMl: 'ഏശയ്യാ 7:10-14-ൽ, ഇമ്മാനുവേലിന്റെ അടയാളം പറയുന്നതിനു മുൻപ് ആഹാസ് രാജാവ് അടയാളം ചോദിക്കാൻ കൂട്ടാക്കാതിരുന്നത് എന്തുകൊണ്ടാണ്? അപ്പോൾ ഏശയ്യാ ദാവീദിന്റെ ഭവനത്തോട് എന്തു പറഞ്ഞു?',
    options: [
      { key: 'A', en: 'Ahaz demanded a sign from the heights of heaven, and Isaiah praised his boldness', ml: 'ആകാശത്തോളം ഉയർന്ന ഒരു അടയാളം ആഹാസ് ആവശ്യപ്പെട്ടു; ഏശയ്യാ അവന്റെ ധൈര്യത്തെ അഭിനന്ദിച്ചു' },
      { key: 'B', en: 'Ahaz said he would not ask or test the Lord, and Isaiah asked if wearying mortals was not enough that they must weary God too', ml: 'കർത്താവിനെ പരീക്ഷിക്കില്ലെന്ന് ആഹാസ് പറഞ്ഞു; മനുഷ്യരെ മടുപ്പിക്കുന്നതു പോരാഞ്ഞിട്ടാണോ ദൈവത്തിന്റെ ക്ഷമ കൂടി പരീക്ഷിക്കുന്നതെന്ന് ഏശയ്യാ ചോദിച്ചു' },
      { key: 'C', en: 'Ahaz asked for a sign from the depths of Sheol, and Isaiah warned him to wait seven years', ml: 'പാതാളത്തോളം ആഴമുള്ള അടയാളം ആഹാസ് ചോദിച്ചു; ഏഴു വർഷം കാത്തിരിക്കാൻ ഏശയ്യാ പറഞ്ഞു' },
      { key: 'D', en: 'Ahaz remained silent in fear, and Isaiah instructed him to offer a sacrifice at the altar', ml: 'പേടിച്ച് ആഹാസ് മിണ്ടാതിരുന്നു; ബലിപീഠത്തിൽ ബലിയർപ്പിക്കാൻ ഏശയ്യാ നിർദ്ദേശിച്ചു' }
    ],
    correctIndex: 1,
    feedbackCorrectEn: 'Sharp focus, dear pilgrim! Ahaz cloaked his unbelief in pious words ("I will not tempt the Lord"), and Isaiah rebuked the house of David for wearying God’s patience (Isaiah 7:12-13) — yet God graciously gave the sign of Emmanuel anyway!',
    feedbackCorrectMl: 'വളരെ നന്നായി ശ്രദ്ധിച്ചു! കർത്താവിനെ പരീക്ഷിക്കില്ലെന്ന് ആഹാസ് ഒഴിഞ്ഞുമാറിയപ്പോൾ, മനുഷ്യരെ മടുപ്പിക്കുന്നതു പോരാഞ്ഞിട്ടാണോ ദൈവത്തിന്റെ ക്ഷമ കൂടി പരീക്ഷിക്കുന്നതെന്ന് ഏശയ്യാ ചോദിച്ചു (ഏശയ്യാ 7:12-13). എന്നിട്ടും ദൈവം കരുണയോടെ ഇമ്മാനുവേലിന്റെ അടയാളം നൽകി!',
    feedbackGentleEn: 'Take a closer look at Isaiah 7:12-13: Ahaz refused saying he would not ask or test the Lord, and Isaiah challenged the house of David for wearying not only mortals but God Himself — before promising Emmanuel.',
    feedbackGentleMl: 'ഏശയ്യാ 7:12-13 ഒന്നുകൂടി വായിച്ചുനോക്കൂ: കർത്താവിനെ പരീക്ഷിക്കില്ലെന്ന് ആഹാസ് പറഞ്ഞപ്പോൾ, മനുഷ്യരെ അസഹ്യപ്പെടുത്തുന്നതു പോരാഞ്ഞിട്ടാണോ എന്റെ ദൈവത്തിന്റെ ക്ഷമ പരീക്ഷിക്കുന്നതെന്നാണ് ഏശയ്യാ ചോദിച്ചത്.'
  },
  {
    day: 2,
    verseClue: 'Isaiah 9:4 (NABRE 9:3)',
    pastoralGreetingEn: 'Peace be with you on Day 2 of Subara! Beyond the famous titles of the newborn Child, Isaiah recalls a vivid Old Testament deliverance.',
    pastoralGreetingMl: 'മംഗളവാർത്താക്കാല യാത്രയുടെ രണ്ടാം ദിനത്തിൽ സമാധാനം ആശംസിക്കുന്നു! പിറക്കാനിരിക്കുന്ന ശിശുവിന്റെ പേരുകൾ എല്ലാവർക്കുമറിയാം — എന്നാൽ അതിനു തൊട്ടുമുൻപ് ഏശയ്യാ ഓർമ്മിപ്പിക്കുന്ന ആ പഴയനിയമ ദിനം ശ്രദ്ധിച്ചോ?',
    questionEn: 'In Isaiah 9:2-7, to which historical day of deliverance does the prophet compare God shattering the yoke and rod of the oppressor?',
    questionMl: 'ഏശയ്യാ 9:2-7-ൽ, മർദ്ദകന്റെ നുകവും ദണ്ഡും തകർത്തുകളയുന്നതിനെ ഏതു പഴയനിയമ വിജയദിനത്തോടാണ് പ്രവാചകൻ ഉപമിക്കുന്നത്?',
    options: [
      { key: 'A', en: 'The day of the Red Sea crossing', ml: 'ചെങ്കടൽ കടന്ന ദിവസം' },
      { key: 'B', en: 'The day of the fall of Jericho', ml: 'ജെറീക്കോ തകർന്ന ദിവസം' },
      { key: 'C', en: 'The day of Mount Carmel', ml: 'കാർമ്മൽ മലയിലെ ദിവസം' },
      { key: 'D', en: 'The day of Midian', ml: 'മിദിയാന്റെ നാൾ' }
    ],
    correctIndex: 3,
    feedbackCorrectEn: 'Attentive reading! Isaiah compares God’s victory to "the day of Midian" (Isaiah 9:4 / NABRE 9:3) — recalling Gideon’s miraculous triumph achieved by God’s power, not human might.',
    feedbackCorrectMl: 'കൊള്ളാം, കൃത്യമായ ഉത്തരം! "മിദിയാന്റെ നാളിലെന്നപോലെ" എന്നാണ് ഏശയ്യാ പറയുന്നത് (ഏശയ്യാ 9:4) — മനുഷ്യബലം കൊണ്ടല്ല, ദൈവശക്തിയാൽ ഗിദയോൻ നേടിയ വിജയത്തിന്റെ ഓർമ്മ!',
    feedbackGentleEn: 'Look back at Isaiah 9:4 (NABRE 9:3): the prophet says God has shattered the oppressor’s yoke and rod "as on the day of Midian" — pointing to Gideon’s deliverance won by God alone.',
    feedbackGentleMl: 'ഏശയ്യാ 9:4 ഒന്നുകൂടി നോക്കാം: "മിദിയാന്റെ നാളിലെന്നപോലെ" മർദ്ദകന്റെ നുകവും ദണ്ഡും തകർത്തുകളഞ്ഞുവെന്നാണ് പ്രവാചകൻ പറയുന്നത്.'
  },
  {
    day: 3,
    verseClue: 'Isaiah 11:3-5',
    pastoralGreetingEn: 'Joyful greetings in Christ! Today Isaiah described the Spirit-filled Shoot of Jesse and the way He governs with true justice.',
    pastoralGreetingMl: 'ഈശോയിൽ സ്നേഹവന്ദനം! ജസ്‌സെയുടെ കുറ്റിയിൽനിന്ന് കിളിർക്കുന്ന മുള എങ്ങനെയാണ് നീതി നടപ്പാക്കുകയെന്ന് ഇന്ന് നാം വായിച്ചു.',
    questionEn: 'According to Isaiah 11:3-5, how will the Shoot of Jesse avoid unjust judgment, and what two virtues will be the belt around His waist?',
    questionMl: 'ഏശയ്യാ 11:3-5 പ്രകാരം, ജസ്‌സെയുടെ മുള എന്തിനെ അടിസ്ഥാനമാക്കിയല്ല വിധിക്കുക? ഏതു രണ്ടു ഗുണങ്ങൾകൊണ്ടാണ് അവിടുന്ന് അരമുറുക്കുക?',
    options: [
      { key: 'A', en: 'Not by outward appearance or hearsay; girded with righteousness/justice and faithfulness', ml: 'കണ്ണുകൊണ്ടു കാണുന്നതോ ചെവികൊണ്ടു കേൾക്കുന്നതോ മാത്രം വച്ചല്ല; നീതിയും വിശ്വസ്തതയുംകൊണ്ട് അരമുറുക്കും' },
      { key: 'B', en: 'Not by the testimony of kings; girded with mercy and humility', ml: 'രാജാക്കന്മാരുടെ സാക്ഷ്യം വച്ചല്ല; കരുണയും എളിമയുംകൊണ്ട് അരമുറുക്കും' },
      { key: 'C', en: 'Not by consulting the elders at the gate; girded with wisdom and fortitude', ml: 'കവാടത്തിലെ മൂപ്പന്മാരോട് ആലോചിച്ചിട്ടല്ല; ജ്ഞാനവും ശക്തിയുംകൊണ്ട് അരമുറുക്കും' },
      { key: 'D', en: 'Not by written decrees alone; girded with truth and peace', ml: 'എഴുതിയ നിയമങ്ങൾ മാത്രം വച്ചല്ല; സത്യവും സമാധാനവുംകൊണ്ട് അരമുറുക്കും' }
    ],
    correctIndex: 0,
    feedbackCorrectEn: 'Wonderful attentiveness! He will not judge by what His eyes see or His ears hear, and "justice/righteousness shall be the band around his waist, and faithfulness a belt upon his hips" (Isaiah 11:3-5).',
    feedbackCorrectMl: 'വളരെ നന്നായി! കണ്ണുകൊണ്ടു കാണുന്നതുകൊണ്ടോ ചെവികൊണ്ടു കേൾക്കുന്നതുകൊണ്ടോ മാത്രം അവിടുന്ന് വിധിക്കുകയില്ല; നീതിയും വിശ്വസ്തതയുംകൊണ്ടാണ് അരമുറുക്കുന്നത് (ഏശയ്യാ 11:3-5).',
    feedbackGentleEn: 'Revisit Isaiah 11:3-5 warmly: the Messiah will not judge by outward appearance or hearsay, and He will be girded with righteousness/justice and faithfulness.',
    feedbackGentleMl: 'ഏശയ്യാ 11:3-5 ഒന്നുകൂടി ഓർക്കാം: കണ്ണുകൊണ്ടു കാണുന്നതോ ചെവികൊണ്ടു കേൾക്കുന്നതോ മാത്രം വച്ചല്ല വിധിക്കുക; നീതിയും വിശ്വസ്തതയുംകൊണ്ടാണ് അരമുറുക്കുക.'
  },
  {
    day: 4,
    verseClue: 'Micah 5:5 (NABRE 5:4)',
    pastoralGreetingEn: 'Peace of Bethlehem to you! Every believer knows Micah names Bethlehem — let us check a striking detail right at the end of today’s passage.',
    pastoralGreetingMl: 'ബേത്‌ലെഹെമിന്റെ സമാധാനം നിങ്ങളോടുകൂടെ! മീഖാ ബേത്‌ലെഹെമിനെക്കുറിച്ച് പ്രവചിച്ചത് നമുക്കെല്ലാവർക്കുമറിയാം — എന്നാൽ ഇന്നത്തെ വായനയുടെ അവസാന വാക്യത്തിലെ ആ പ്രത്യേക കണക്ക് ശ്രദ്ധിച്ചോ?',
    questionEn: 'In Micah 5:2-5, when Assyria invades the land, how many shepherds and how many princes/leaders does the prophet say will be raised against them — and what does the passage declare the Ruler Himself shall be?',
    questionMl: 'മീഖാ 5:2-5-ൽ, അസ്സീറിയാ നാട് ആക്രമിക്കുമ്പോൾ അവർക്കെതിരേ എത്ര ഇടയന്മാരെയും എത്ര പ്രഭുക്കന്മാരെയും അണിനിരത്തുമെന്നാണ് പറയുന്നത്? വരാനിരിക്കുന്ന ഭരണാധികാരി നമുക്ക് എന്തായിരിക്കും?',
    options: [
      { key: 'A', en: 'Twelve shepherds and three judges; He shall be our fortress', ml: 'പന്ത്രണ്ട് ഇടയന്മാരും മൂന്നു ന്യായാധിപന്മാരും; അവിടുന്ന് നമ്മുടെ കോട്ടയായിരിക്കും' },
      { key: 'B', en: 'Three shepherds and seven kings; He shall be our righteousness', ml: 'മൂന്ന് ഇടയന്മാരും ഏഴു രാജാക്കന്മാരും; അവിടുന്ന് നമ്മുടെ നീതിയായിരിക്കും' },
      { key: 'C', en: 'Seven shepherds and eight princes/leaders; He shall be peace', ml: 'ഏഴ് ഇടയന്മാരും എട്ടു പ്രഭുക്കന്മാരും; അവിടുന്ന് നമ്മുടെ സമാധാനമായിരിക്കും' },
      { key: 'D', en: 'Ten shepherds and twelve elders; He shall be our light', ml: 'പത്ത് ഇടയന്മാരും പന്ത്രണ്ട് മൂപ്പന്മാരും; അവിടുന്ന് നമ്മുടെ പ്രകാശമായിരിക്കും' }
    ],
    correctIndex: 2,
    feedbackCorrectEn: 'Truly attentive reading! Micah 5:5 (NABRE 5:4) declares "He shall be peace," and against Assyria "we shall raise seven shepherds and eight princes" — poetic Hebrew completeness for total protection!',
    feedbackCorrectMl: 'നന്നായി ശ്രദ്ധിച്ചല്ലോ! "അവൻ നമ്മുടെ സമാധാനമായിരിക്കും" എന്നും അസ്സീറിയായ്ക്കെതിരേ "ഏഴ് ഇടയന്മാരെയും എട്ടു പ്രഭുക്കന്മാരെയും അണിനിരത്തും" എന്നുമാണ് മീഖാ 5:5 പറയുന്നത്!',
    feedbackGentleEn: 'Look closely at Micah 5:5 (NABRE 5:4): the Ruler Himself "shall be peace," and when Assyria treads the land, "seven shepherds and eight princes" will be raised against them.',
    feedbackGentleMl: 'മീഖാ 5:5 ഒന്നുകൂടി നോക്കാം: "അവൻ നമ്മുടെ സമാധാനമായിരിക്കും" എന്നും അസ്സീറിയായ്ക്കെതിരേ "ഏഴ് ഇടയന്മാരെയും എട്ടു പ്രഭുക്കന്മാരെയും അണിനിരത്തും" എന്നുമാണ് പ്രവാചകൻ പറയുന്നത്.'
  },
  {
    day: 5,
    verseClue: 'Jeremiah 23:6',
    pastoralGreetingEn: 'Blessings as we conclude Section 1 ("The Promise")! Today’s passage from Jeremiah is brief — just two verses rich with covenant meaning.',
    pastoralGreetingMl: 'ഒന്നാം ഭാഗം പൂർത്തിയാക്കുമ്പോൾ ഹൃദയം നിറഞ്ഞ അനുഗ്രഹം! രണ്ടേ രണ്ടു വാക്യങ്ങളേയുള്ളൂ ഇന്നത്തെ ജെറെമിയ വായനയ്ക്ക് — അതിലെ ഒരു പ്രധാന കാര്യം ശ്രദ്ധിച്ചോ?',
    questionEn: 'In Jeremiah 23:5-6, which two parts of God’s divided people are explicitly named as experiencing salvation and safety in the days of the Righteous Branch?',
    questionMl: 'ജെറെമിയ 23:5-6-ൽ, നീതിയുടെ ശാഖയുടെ നാളുകളിൽ രക്ഷയും സുരക്ഷിതത്വവും നേടുമെന്ന് പ്രത്യേകം പേരെടുത്തു പറയുന്ന രണ്ടു ജനതകൾ ഏതെല്ലാമാണ്?',
    options: [
      { key: 'A', en: 'Judah and Israel', ml: 'യൂദായും ഇസ്രായേലും' },
      { key: 'B', en: 'Jerusalem and Bethlehem', ml: 'ജെറുസലേമും ബേത്‌ലെഹെമും' },
      { key: 'C', en: 'Zion and Samaria', ml: 'സീയോനും സമരിയായും' },
      { key: 'D', en: 'Galilee and Judea', ml: 'ഗലീലിയും യൂദയായും' }
    ],
    correctIndex: 0,
    feedbackCorrectEn: 'Spot on! "In his days Judah shall be saved, and Israel shall dwell in security" (Jeremiah 23:6) — the coming Messiah heals the ancient division of the kingdom!',
    feedbackCorrectMl: 'കൃത്യമായി ഓർത്തു! "അവന്റെ നാളുകളിൽ യൂദാ രക്ഷിക്കപ്പെടും; ഇസ്രായേൽ സുരക്ഷിതമായിരിക്കും" (ജെറെമിയ 23:6) — വേർപിരിഞ്ഞ ജനത്തെ ക്രിസ്തു വീണ്ടും ഒന്നിപ്പിക്കുന്നു!',
    feedbackGentleEn: 'Revisit Jeremiah 23:6 gently: "In his days Judah shall be saved, and Israel shall dwell in security" — showing that the Righteous King reunites and protects all of God’s people.',
    feedbackGentleMl: 'ജെറെമിയ 23:6 ഓർക്കാം: "അവന്റെ നാളുകളിൽ യൂദാ രക്ഷിക്കപ്പെടും; ഇസ്രായേൽ സുരക്ഷിതമായിരിക്കും" എന്നാണ് കർത്താവ് അരുളിച്ചെയ്യുന്നത്.'
  },
  {
    day: 6,
    verseClue: 'Luke 1:5, 24',
    pastoralGreetingEn: 'Welcome to Section 2: Preparing the Way! Today St. Luke opens his Gospel with careful historical details about Zechariah and Elizabeth.',
    pastoralGreetingMl: 'രണ്ടാം ഭാഗമായ "വഴിയൊരുക്കലിലേക്ക്" സ്വാഗതം! സഖറിയായെയും എലിസബത്തിനെയും കുറിച്ച് വിശുദ്ധ ലൂക്കാ കുറിച്ചുവച്ച രണ്ടു കൃത്യമായ വിവരങ്ങൾ നിങ്ങൾ ശ്രദ്ധിച്ചോ?',
    questionEn: 'In Luke 1:5-25, to which priestly division did Zechariah belong, and how long did Elizabeth stay in seclusion after conceiving John?',
    questionMl: 'ലൂക്കാ 1:5-25-ൽ, സഖറിയാ ഏതു പുരോഹിതഗണത്തിൽപ്പെട്ടവനായിരുന്നു? ഗർഭം ധരിച്ചശേഷം എലിസബത്ത് എത്ര മാസത്തേക്കാണ് പുറത്തിറങ്ങാതെ കഴിഞ്ഞുകൂടിയത്?',
    options: [
      { key: 'A', en: 'Division of Zadok; three months', ml: 'സാദോക്കിന്റെ ഗണം; മൂന്നു മാസം' },
      { key: 'B', en: 'Division of Aaron; six months', ml: 'അഹറോന്റെ ഗണം; ആറു മാസം' },
      { key: 'C', en: 'Division of Abijah; five months', ml: 'അബിയായുടെ ഗണം; അഞ്ചു മാസം' },
      { key: 'D', en: 'Division of Eleazar; forty days', ml: 'എലെയാസറിന്റെ ഗണം; നാൽപ്പതു ദിവസം' }
    ],
    correctIndex: 2,
    feedbackCorrectEn: 'Outstanding focus! Zechariah belonged to the priestly division of Abijah (Luke 1:5), and Elizabeth remained in quiet seclusion for five months (Luke 1:24) — praising God for taking away her reproach.',
    feedbackCorrectMl: 'അതിമനോഹരം! സഖറിയാ അബിയായുടെ ഗണത്തിൽപ്പെട്ട പുരോഹിതനായിരുന്നു (ലൂക്കാ 1:5); എലിസബത്ത് അഞ്ചു മാസത്തേക്ക് മറ്റുള്ളവരുടെ മുൻപിൽ പ്രത്യക്ഷപ്പെടാതെ കഴിഞ്ഞുകൂടി (ലൂക്കാ 1:24).',
    feedbackGentleEn: 'Look back at Luke 1:5 and 1:24: Zechariah was of the priestly division of Abijah (Elizabeth was of the daughters of Aaron), and Elizabeth stayed in seclusion for five months.',
    feedbackGentleMl: 'ലൂക്കാ 1:5, 24 ഒന്നുകൂടി നോക്കാം: സഖറിയാ അബിയായുടെ ഗണത്തിൽപ്പെട്ട പുരോഹിതനായിരുന്നു; എലിസബത്ത് അഞ്ചു മാസത്തേക്കാണ് ഏകാന്തതയിൽ കഴിഞ്ഞുകൂടിയത്.'
  },
  {
    day: 7,
    verseClue: 'Luke 1:26, 29',
    pastoralGreetingEn: 'A blessed Subara (Annunciation) day to you! Every Syro-Malabar Catholic knows Mother Mary’s Fiat — let us check two subtle details at the opening of Gabriel’s visit.',
    pastoralGreetingMl: 'അനുഗ്രഹീതമായ മംഗളവാർത്താ ദിനം! പരിശുദ്ധ അമ്മയുടെ "ഇതാ കർത്താവിന്റെ ദാസി" നമുക്കെല്ലാവർക്കും കാണാപ്പാഠമാണ് — എന്നാൽ ഗബ്രിയേൽ ദൂതൻ എത്തിയ തുടക്കത്തിലെ രണ്ടു ചെറിയ കാര്യങ്ങൾ ശ്രദ്ധിച്ചോ?',
    questionEn: 'In Luke 1:26-38, in which month of Elizabeth’s pregnancy was Gabriel sent to Nazareth, and what was Mary’s immediate inner reaction to his first greeting?',
    questionMl: 'ലൂക്കാ 1:26-38-ൽ, എലിസബത്ത് ഗർഭിണിയായതിന്റെ എത്രാം മാസത്തിലാണ് ഗബ്രിയേൽ ദൂതൻ നസറത്തിലേക്കു വന്നത്? ദൂതന്റെ ആദ്യ അഭിവാദനം കേട്ടപ്പോൾ മറിയത്തിന് ആദ്യം എന്തു തോന്നി?',
    options: [
      { key: 'A', en: 'In the fifth month; she asked Gabriel for a confirming sign from heaven', ml: 'അഞ്ചാം മാസം; ഉറപ്പിനായി ആകാശത്തുനിന്ന് ഒരു അടയാളം ചോദിച്ചു' },
      { key: 'B', en: 'In the sixth month; she was greatly troubled and pondered this greeting', ml: 'ആറാം മാസം; അവൾ വളരെ അസ്വസ്ഥയായി, ഈ അഭിവാദനത്തിന്റെ അർത്ഥമെന്തെന്ന് ആലോചിച്ചു' },
      { key: 'C', en: 'In the third month; she bowed down immediately and sang a hymn of praise', ml: 'മൂന്നാം മാസം; ഉടൻ മുട്ടുകുത്തി സ്തോത്രഗീതം പാടി' },
      { key: 'D', en: 'In the eighth month; she hurried at once to tell Joseph in Nazareth', ml: 'എട്ടാം മാസം; ഉടൻതന്നെ ജോസഫിനെ അറിയിക്കാൻ ഓടി' }
    ],
    correctIndex: 1,
    feedbackCorrectEn: 'Deeply attentive! Gabriel came in the sixth month (Luke 1:26), and Mary’s first response was not blind rush — she was greatly troubled and thoughtfully pondered the meaning of the greeting (Luke 1:29).',
    feedbackCorrectMl: 'വളരെ നന്നായി ശ്രദ്ധിച്ചു! ആറാം മാസത്തിലാണ് ഗബ്രിയേൽ ദൂതൻ എത്തിയത് (ലൂക്കാ 1:26); അഭിവാദനം കേട്ട് മറിയം വളരെ അസ്വസ്ഥയായി അതിന്റെ അർത്ഥമെന്തെന്ന് ആഴത്തിൽ ചിന്തിച്ചു (ലൂക്കാ 1:29).',
    feedbackGentleEn: 'Check Luke 1:26 and 1:29: Gabriel was sent in the sixth month of Elizabeth’s pregnancy, and Mary was "greatly troubled" and pondered what sort of greeting this might be.',
    feedbackGentleMl: 'ലൂക്കാ 1:26, 29 ഓർക്കാം: ആറാം മാസത്തിലാണ് ദൂതൻ വന്നത്; അഭിവാദനം കേട്ട് മറിയം വളരെ അസ്വസ്ഥയായി അതിന്റെ അർത്ഥമെന്തെന്ന് ചിന്തിച്ചു.'
  },
  {
    day: 8,
    verseClue: 'Matthew 1:20',
    pastoralGreetingEn: 'Peace of St. Joseph be with your home! Today St. Matthew revealed how heaven addressed Joseph in his quiet night of trial.',
    pastoralGreetingMl: 'വിശുദ്ധ യൗസേപ്പിതാവിന്റെ സമാധാനം നിങ്ങളുടെ ഭവനത്തിൽ നിറയട്ടെ! സ്വപ്നത്തിൽ പ്രത്യക്ഷപ്പെട്ട ദൂതൻ ജോസഫിനെ ഏതു പേരിലാണ് വിളിച്ചതെന്ന് ശ്രദ്ധിച്ചോ?',
    questionEn: 'In Matthew 1:20, by what exact royal title does the angel of the Lord address Joseph in the dream before telling him not to fear taking Mary as his wife?',
    questionMl: 'മത്തായി 1:20-ൽ, മറിയത്തെ ഭാര്യയായി സ്വീകരിക്കാൻ പേടിക്കേണ്ടെന്ന് പറയുന്നതിനു മുൻപ് ദൈവദൂതൻ ജോസഫിനെ എങ്ങനെയാണ് വിളിച്ചത്?',
    options: [
      { key: 'A', en: '"Joseph, righteous man of Nazareth"', ml: '"നസറത്തിലെ നീതിമാനായ ജോസഫ്"' },
      { key: 'B', en: '"Joseph, servant of the Most High"', ml: '"അത്യുന്നതന്റെ ദാസനായ ജോസഫ്"' },
      { key: 'C', en: '"Joseph, son of Abraham"', ml: '"അബ്രാഹത്തിന്റെ പുത്രനായ ജോസഫ്"' },
      { key: 'D', en: '"Joseph, son of David"', ml: '"ദാവീദിന്റെ പുത്രനായ ജോസഫ്"' }
    ],
    correctIndex: 3,
    feedbackCorrectEn: 'Sharp eyes! Addressing him as "Joseph, son of David" (Matthew 1:20) reminds us that through Joseph’s legal adoption and naming of Jesus, the Child inherits the royal throne of David!',
    feedbackCorrectMl: 'കൃത്യമായി ശ്രദ്ധിച്ചു! "ദാവീദിന്റെ പുത്രനായ ജോസഫ്" (മത്തായി 1:20) എന്ന വിളിയാണ് ഉണ്ണിയേശുവിനെ ദാവീദിന്റെ രാജവംശത്തിലേക്ക് നിയമപരമായി ചേർക്കുന്നത്!',
    feedbackGentleEn: 'Notice Matthew 1:20 carefully: the angel greets him specifically as "Joseph, son of David" — highlighting Joseph’s decisive role in fulfilling the Davidic Messiah prophecy.',
    feedbackGentleMl: 'മത്തായി 1:20 ഒന്നുകൂടി നോക്കാം: "ദാവീദിന്റെ പുത്രനായ ജോസഫ്" എന്നാണ് ദൂതൻ അവനെ വിളിച്ചത്.'
  },
  {
    day: 9,
    verseClue: 'Luke 1:45',
    pastoralGreetingEn: 'Joyful greetings! Today we stood in Zechariah’s home as Elizabeth spoke the very first beatitude of the New Testament.',
    pastoralGreetingMl: 'സന്തോഷപൂർണ്ണമായ വന്ദനം! പുതിയ നിയമത്തിലെ ആദ്യത്തെ "ഭാഗ്യവതി" പ്രഖ്യാപനം ഇന്ന് എലിസബത്തിന്റെ അധരങ്ങളിൽനിന്ന് നാം കേട്ടു.',
    questionEn: 'In Luke 1:39-45, with what exact beatitude does Elizabeth conclude her Spirit-filled greeting to Mary?',
    questionMl: 'ലൂക്കാ 1:39-45-ൽ, എലിസബത്ത് മറിയത്തോടുള്ള തന്റെ അഭിവാദനം അവസാനിപ്പിക്കുമ്പോൾ മറിയത്തെ എന്തിനാണ് "ഭാഗ്യവതി" എന്നു വിളിക്കുന്നത്?',
    options: [
      { key: 'A', en: 'Blessed for hurrying across the hill country to serve her kinswoman', ml: 'ചാർച്ചക്കാരിയെ ശുശ്രൂഷിക്കാൻ മലമ്പ്രദേശത്തേക്ക് തിടുക്കത്തിൽ എത്തിയതുകൊണ്ട്' },
      { key: 'B', en: 'Blessed because her song of praise shall echo through all generations', ml: 'എല്ലാ തലമുറകളിലും അവളുടെ സ്തുതിഗീതം മുഴങ്ങുന്നതുകൊണ്ട്' },
      { key: 'C', en: 'Blessed for believing that what was spoken by the Lord would be fulfilled', ml: 'കർത്താവ് അരുളിച്ചെയ്ത കാര്യങ്ങൾ നിറവേറുമെന്ന് വിശ്വസിച്ചതുകൊണ്ട്' },
      { key: 'D', en: 'Blessed for being chosen in humility from the town of Nazareth', ml: 'നസറത്തിൽനിന്ന് എളിമയോടെ തിരഞ്ഞെടുക്കപ്പെട്ടതുകൊണ്ട്' }
    ],
    correctIndex: 2,
    feedbackCorrectEn: 'Beautifully noticed! Elizabeth crowns Mary as the first disciple of faith: "Blessed is she who believed that what was spoken to her by the Lord would be fulfilled" (Luke 1:45).',
    feedbackCorrectMl: 'മനോഹരമായ ഉത്തരം! "കർത്താവ് അരുളിച്ചെയ്ത കാര്യങ്ങൾ നിറവേറുമെന്ന് വിശ്വസിച്ചവൾ ഭാഗ്യവതി" (ലൂക്കാ 1:45) — വിശ്വാസത്തിന്റെ ആദ്യ ശിഷ്യയാണ് പരിശുദ്ധ അമ്മ!',
    feedbackGentleEn: 'Savor Luke 1:45: Elizabeth concludes with the Gospel’s first beatitude — "Blessed is she who believed that what was spoken to her by the Lord would be fulfilled."',
    feedbackGentleMl: 'ലൂക്കാ 1:45 ഹൃദയത്തിൽ വയ്ക്കാം: "കർത്താവ് അരുളിച്ചെയ്ത കാര്യങ്ങൾ നിറവേറുമെന്ന് വിശ്വസിച്ചവൾ ഭാഗ്യവതി" എന്നാണ് എലിസബത്ത് പറഞ്ഞത്.'
  },
  {
    day: 10,
    verseClue: 'Luke 1:55-56',
    pastoralGreetingEn: 'May your spirit rejoice in God our Savior! Let us check the closing covenant promise and quiet narrative note at the end of Mary’s Magnificat.',
    pastoralGreetingMl: 'രക്ഷകനായ ദൈവത്തിൽ നിങ്ങളുടെ ആത്മാവ് ആനന്ദിക്കട്ടെ! മറിയത്തിന്റെ സ്തോത്രഗീതത്തിന്റെ അവസാന രണ്ടു വാക്യങ്ങളിലെ കാര്യങ്ങൾ ശ്രദ്ധിച്ചോ?',
    questionEn: 'In Luke 1:54-56, which patriarch does Mary name at the close of her Magnificat, and how long did she remain with Elizabeth before returning home?',
    questionMl: 'ലൂക്കാ 1:54-56-ൽ, സ്തോത്രഗീതത്തിന്റെ അവസാനം മറിയം ഏതു പൂർവ്വപിതാവിനെയാണ് ഓർമ്മിക്കുന്നത്? മറിയം എലിസബത്തിന്റെ വീട്ടിൽ എത്ര നാൾ താമസിച്ചു?',
    options: [
      { key: 'A', en: 'Abraham; about three months', ml: 'അബ്രാഹം; ഏകദേശം മൂന്നു മാസം' },
      { key: 'B', en: 'King David; about six months', ml: 'ദാവീദ് രാജാവ്; ഏകദേശം ആറു മാസം' },
      { key: 'C', en: 'Jacob; about forty days', ml: 'യാക്കോബ്; ഏകദേശം നാൽപ്പതു ദിവസം' },
      { key: 'D', en: 'Moses; until the day of circumcision', ml: 'മോശ; പരിച്ഛേദനദിവസം വരെ' }
    ],
    correctIndex: 0,
    feedbackCorrectEn: 'Exact focus! Mary recalls God’s promise "to Abraham and his descendants forever" (Luke 1:55) and remained with Elizabeth about three months before returning home (Luke 1:56).',
    feedbackCorrectMl: 'കൃത്യമായി ഓർത്തു! "അബ്രാഹത്തോടും അവന്റെ സന്തതികളോടും എന്നേക്കുമായി ചെയ്ത വാഗ്ദാനം" ഓർമ്മിച്ച മറിയം, മൂന്നു മാസത്തോളം എലിസബത്തിന്റെ കൂടെ താമസിച്ചു (ലൂക്കാ 1:55-56).',
    feedbackGentleEn: 'Check Luke 1:55-56: Mary closes her canticle invoking God’s promise to Abraham and his descendants, and then remained with Elizabeth for about three months.',
    feedbackGentleMl: 'ലൂക്കാ 1:55-56 ഒന്നുകൂടി നോക്കാം: അബ്രാഹത്തോടും സന്തതികളോടും ചെയ്ത വാഗ്ദാനമാണ് മറിയം ഓർമ്മിക്കുന്നത്; മൂന്നു മാസത്തോളം എലിസബത്തിന്റെ കൂടെ താമസിച്ചശേഷമാണ് മടങ്ങിയത്.'
  },
  {
    day: 11,
    verseClue: 'Luke 1:61-62',
    pastoralGreetingEn: 'Peace and grace to you! Today we attended John’s eighth-day naming ceremony with Zechariah and Elizabeth’s neighbors.',
    pastoralGreetingMl: 'ദൈവകൃപയും സമാധാനവും! എട്ടാം ദിവസം യോഹന്നാന് പേരിടാൻ കൂടിയ ബന്ധുക്കളും അയൽക്കാരും പറഞ്ഞ ഒരു ചെറിയ കാര്യം ഇന്ന് ശ്രദ്ധിച്ചോ?',
    questionEn: 'In Luke 1:59-62, what specific objection did the neighbors and relatives raise against naming the child John, and how did they then ask Zechariah?',
    questionMl: 'ലൂക്കാ 1:59-62-ൽ, കുഞ്ഞിന് യോഹന്നാൻ എന്നു പേരിടാൻ എലിസബത്ത് പറഞ്ഞപ്പോൾ ബന്ധുക്കൾ എന്താണ് എതിർപ്പു പറഞ്ഞത്? തുടർന്ന് അവർ സഖറിയായോട് എങ്ങനെയാണ് ചോദിച്ചത്?',
    options: [
      { key: 'A', en: 'They objected that the name belonged only to prophets, and handed him a scroll', ml: 'ആ പേര് പ്രവാചകന്മാർക്കുള്ളതാണെന്നു പറഞ്ഞു; അവന് ഒരു ചുരുൾ കൊടുത്തു' },
      { key: 'B', en: 'They objected that the Law required the father’s name, and sent for the chief priest', ml: 'നിയമപ്രകാരം അപ്പന്റെ പേരാണ് ഇടേണ്ടതെന്നു പറഞ്ഞു; പ്രധാനപുരോഹിതനെ വിളിച്ചുവരുത്തി' },
      { key: 'C', en: 'They objected that Elizabeth should wait until the fortieth day, and asked Zechariah to nod', ml: 'നാൽപ്പതാം ദിവസം വരെ കാത്തിരിക്കണമെന്നു പറഞ്ഞു; സഖറിയായോട് തലയാട്ടാൻ പറഞ്ഞു' },
      { key: 'D', en: 'They objected that no one among her relatives had that name, and made signs to Zechariah', ml: 'ബന്ധുക്കളിലാർക്കും ആ പേരില്ലല്ലോ എന്നു പറഞ്ഞു; സഖറിയായോട് ആംഗ്യം കാണിച്ചു ചോദിച്ചു' }
    ],
    correctIndex: 3,
    feedbackCorrectEn: 'Sharp reading! They protested "There is no one among your relatives who has this name" (Luke 1:61), and then made signs to Zechariah (Luke 1:62) — suggesting he may have been unable to hear as well as speak!',
    feedbackCorrectMl: 'വളരെ നന്നായി ശ്രദ്ധിച്ചു! "നിന്റെ ബന്ധുക്കളിലാർക്കും ഈ പേര് ഇല്ലല്ലോ" എന്നു പറഞ്ഞ അവർ, സഖറിയായോട് ആംഗ്യം കാണിച്ചാണ് ചോദിച്ചത് (ലൂക്കാ 1:61-62).',
    feedbackGentleEn: 'Revisit Luke 1:61-62: the relatives objected that no one among her kindred bore the name John, and then they made signs to Zechariah to find out what he wanted the child called.',
    feedbackGentleMl: 'ലൂക്കാ 1:61-62 ഓർക്കാം: ബന്ധുക്കളിലാർക്കും ഈ പേരില്ലല്ലോ എന്നു പറഞ്ഞശേഷം, ആംഗ്യം കാണിച്ചാണ് അവർ സഖറിയായോട് ചോദിച്ചത്.'
  },
  {
    day: 12,
    verseClue: 'Luke 1:76, 80',
    pastoralGreetingEn: 'Halfway to Bethlehem — blessings to you! After Zechariah’s Benedictus, St. Luke adds a quiet verse about young John’s hidden years.',
    pastoralGreetingMl: 'ബേത്‌ലെഹെം യാത്രയുടെ പകുതിയിൽ എത്തിനിൽക്കുന്ന നിങ്ങൾക്ക് അനുഗ്രഹം! സഖറിയായുടെ പ്രവചനത്തിലെയും തൊട്ടുതാഴെയുള്ള അവസാന വാക്യത്തിലെയും രണ്ടു കാര്യങ്ങൾ നോക്കാം.',
    questionEn: 'In Luke 1:76-80, what exact title does Zechariah prophesy for the child John, and where does verse 80 say John lived until his public manifestation to Israel?',
    questionMl: 'ലൂക്കാ 1:76-80-ൽ, കുഞ്ഞായ യോഹന്നാൻ എന്ത് എന്നു വിളിക്കപ്പെടുമെന്നാണ് സഖറിയാ പ്രവചിച്ചത്? ഇസ്രായേലിനു വെളിപ്പെടുന്നതുവരെ അവൻ എവിടെയായിരുന്നുവെന്നാണ് 80-ാം വാക്യം പറയുന്നത്?',
    options: [
      { key: 'A', en: '"Priest of the New Covenant"; in the Temple courts of Jerusalem', ml: '"പുതിയ ഉടമ്പടിയുടെ പുരോഹിതൻ"; ജെറുസലേം ദേവാലയാങ്കണത്തിൽ' },
      { key: 'B', en: '"Prophet of the Most High"; in the desert/wilderness', ml: '"അത്യുന്നതന്റെ പ്രവാചകൻ"; മരുഭൂമിയിൽ' },
      { key: 'C', en: '"Voice of the Shepherd"; in the hill country of Judea', ml: '"ഇടയന്റെ സ്വരം"; യൂദയായിലെ മലനാട്ടിൽ' },
      { key: 'D', en: '"Herald of Bethlehem"; in the village of Nazareth', ml: '"ബേത്‌ലെഹെമിന്റെ വിളംബരക്കാരൻ"; നസറത്തിൽ' }
    ],
    correctIndex: 1,
    feedbackCorrectEn: 'Excellent attention! Zechariah calls him "prophet of the Most High" (Luke 1:76), and verse 80 tells us John grew strong in spirit and lived "in the desert" until his public manifestation to Israel.',
    feedbackCorrectMl: 'കൊള്ളാം, കൃത്യമായ ഉത്തരം! "അത്യുന്നതന്റെ പ്രവാചകൻ" എന്നാണ് സഖറിയാ വിളിച്ചത് (ലൂക്കാ 1:76); ഇസ്രായേലിനു വെളിപ്പെടുന്നതുവരെ യോഹന്നാൻ മരുഭൂമിയിലായിരുന്നു (ലൂക്കാ 1:80).',
    feedbackGentleEn: 'Look closely at Luke 1:76 and 1:80: John is called "prophet of the Most High," and he remained "in the desert" until the day of his manifestation to Israel.',
    feedbackGentleMl: 'ലൂക്കാ 1:76, 80 ഒന്നുകൂടി നോക്കാം: "അത്യുന്നതന്റെ പ്രവാചകൻ" എന്നാണ് സഖറിയാ പ്രവചിച്ചത്; ഇസ്രായേലിനു വെളിപ്പെടുന്നതുവരെ യോഹന്നാൻ മരുഭൂമിയിലായിരുന്നു.'
  },
  {
    day: 13,
    verseClue: 'Romans 1:4',
    pastoralGreetingEn: 'Welcome to Section 3: Faith in the Waiting! Today St. Paul opened his letter to Rome with a dense, jewel-like summary of Christ’s identity.',
    pastoralGreetingMl: 'മൂന്നാം ഭാഗമായ "കാത്തിരിപ്പിലെ വിശ്വാസത്തിലേക്ക്" സ്വാഗതം! റോമാക്കാർക്കുള്ള ലേഖനത്തിന്റെ തുടക്കത്തിൽ വിശുദ്ധ പൗലോസ് യേശുവിനെക്കുറിച്ച് പറയുന്ന ആഴമുള്ള ഒരു സത്യം നോക്കാം.',
    questionEn: 'In Romans 1:3-4, alongside being descended from David according to the flesh, through what decisive event does St. Paul say Jesus was established Son of God in power according to the Spirit of holiness?',
    questionMl: 'റോമാ 1:3-4-ൽ, ദാവീദിന്റെ വംശത്തിൽ ജനിച്ച യേശു ഏതു സംഭവത്തിലൂടെയാണ് വിശുദ്ധിയുടെ ആത്മാവനുസരിച്ച് ശക്തിയിൽ ദൈവപുത്രനായി വെളിപ്പെട്ടതെന്ന് പൗലോസ് പറയുന്നു?',
    options: [
      { key: 'A', en: 'Through resurrection from the dead', ml: 'മരിച്ചവരിൽനിന്നുള്ള ഉത്ഥാനത്തിലൂടെ' },
      { key: 'B', en: 'Through His baptism in the Jordan River', ml: 'ജോർദ്ദാൻ നദിയിലെ ജ്ഞാനസ്നാനത്തിലൂടെ' },
      { key: 'C', en: 'Through His Transfiguration on the mountain', ml: 'മലമുകളിലെ രൂപാന്തരീകരണത്തിലൂടെ' },
      { key: 'D', en: 'Through the testimony of the prophets in Scripture', ml: 'വിശുദ്ധലിഖിതങ്ങളിലെ പ്രവാചകസാക്ഷ്യത്തിലൂടെ' }
    ],
    correctIndex: 0,
    feedbackCorrectEn: 'Spot on! Paul pairs the Incarnation (descended from David) with the Paschal Mystery: established Son of God in power "by resurrection from the dead" (Romans 1:4)!',
    feedbackCorrectMl: 'വളരെ നന്നായി! ദാവീദിന്റെ വംശത്തിലെ മനുഷ്യാവതാരത്തോടൊപ്പം "മരിച്ചവരിൽനിന്നുള്ള ഉത്ഥാനം വഴി" അവിടുന്ന് ശക്തിയിൽ ദൈവപുത്രനായി വെളിപ്പെട്ടുവെന്നാണ് റോമാ 1:4 പറയുന്നത്!',
    feedbackGentleEn: 'Revisit Romans 1:4 carefully: Jesus was established Son of God in power according to the Spirit of holiness "through resurrection from the dead."',
    feedbackGentleMl: 'റോമാ 1:4 ഒന്നുകൂടി നോക്കൂ: "മരിച്ചവരിൽനിന്നുള്ള ഉത്ഥാനം വഴി"യാണ് അവിടുന്ന് ശക്തിയിൽ ദൈവപുത്രനായി നിശ്ചയിക്കപ്പെട്ടത്.'
  },
  {
    day: 14,
    verseClue: 'Romans 5:14',
    pastoralGreetingEn: 'May God’s abundant grace sustain you! Today St. Paul unpacked the profound theology of Adam and Christ in Romans 5.',
    pastoralGreetingMl: 'ദൈവത്തിന്റെ സമൃദ്ധമായ കൃപ നിങ്ങളോടൊപ്പമുണ്ടാകട്ടെ! ആദവും ക്രിസ്തുവും തമ്മിലുള്ള പൗലോസിന്റെ ആഴമേറിയ വിവരണം എത്ര ശ്രദ്ധയോടെ വായിച്ചുവെന്ന് നോക്കാം.',
    questionEn: 'In Romans 5:14, across which exact span of history does St. Paul say death reigned even over those who did not sin like Adam — and what does he call Adam in relation to Christ?',
    questionMl: 'റോമാ 5:14-ൽ, ആദത്തിന്റെ പാപം പോലെ പാപം ചെയ്യാത്തവരുടെമേൽപ്പോലും ആരുടെ കാലം മുതൽ ആരുടെ കാലം വരെയാണ് മരണം വാണത്? വരാനിരുന്ന ക്രിസ്തുവുമായുള്ള ബന്ധത്തിൽ ആദത്തെ പൗലോസ് എന്താണ് വിളിക്കുന്നത്?',
    options: [
      { key: 'A', en: 'From Noah to David; Adam is the shadow of the covenant', ml: 'നോഹ മുതൽ ദാവീദ് വരെ; ആദം ഉടമ്പടിയുടെ നിഴലാണ്' },
      { key: 'B', en: 'From Abraham to the prophets; Adam is the firstborn of creation', ml: 'അബ്രാഹം മുതൽ പ്രവാചകന്മാർ വരെ; ആദം സൃഷ്ടിയുടെ ആദ്യജാതനാണ്' },
      { key: 'C', en: 'From Adam to Moses; Adam is a type/prefigurement of the one who was to come', ml: 'ആദത്തിന്റെ കാലം മുതൽ മോശയുടെ കാലം വരെ; ആദം വരാനിരുന്നവന്റെ പ്രതിരൂപമാണ്' },
      { key: 'D', en: 'From Moses to John the Baptist; Adam is the witness of the old law', ml: 'മോശ മുതൽ യോഹന്നാൻ സ്നാപകൻ വരെ; ആദം പഴയ നിയമത്തിന്റെ സാക്ഷിയാണ്' }
    ],
    correctIndex: 2,
    feedbackCorrectEn: 'Brilliant theological focus! Death reigned "from Adam to Moses," and Paul calls Adam "a type (prefigurement) of the one who was to come" (Romans 5:14) — Christ, the New Adam!',
    feedbackCorrectMl: 'അതിമനോഹരമായി ശ്രദ്ധിച്ചു! "ആദത്തിന്റെ കാലംമുതൽ മോശയുടെ കാലംവരെ" മരണം ആധിപത്യം പുലർത്തി; "ആദം വരാനിരുന്നവന്റെ പ്രതിരൂപമാണ്" (റോമാ 5:14) — പുതിയ ആദമായ ക്രിസ്തുവിന്റെ പ്രതിരൂപം!',
    feedbackGentleEn: 'Check Romans 5:14 again: St. Paul notes that death reigned "from Adam to Moses" (before the Mosaic Law was given) and describes Adam as "a type of the one who was to come."',
    feedbackGentleMl: 'റോമാ 5:14 ഓർക്കാം: ആദത്തിന്റെ കാലംമുതൽ മോശയുടെ കാലംവരെയാണ് മരണം ആധിപത്യം പുലർത്തിയത്; ആദം "വരാനിരുന്നവന്റെ പ്രതിരൂപമാണ്."'
  },
  {
    day: 15,
    verseClue: 'Galatians 4:4-5',
    pastoralGreetingEn: 'Peace to you, beloved child of God! Everyone remembers "Abba, Father!" — let us check the exact twin condition of Christ’s birth right before it.',
    pastoralGreetingMl: 'ദൈവത്തിന്റെ പ്രിയ മക്കൾക്ക് സമാധാനം! "ആബ്ബാ, പിതാവേ!" എന്ന വാക്ക് എല്ലാവർക്കുമറിയാം — അതിനു തൊട്ടുമുൻപ് ഈശോയുടെ ജനനത്തെക്കുറിച്ച് പൗലോസ് പറഞ്ഞ മറ്റൊരു പ്രധാന കാര്യം ശ്രദ്ധിച്ചോ?',
    questionEn: 'In Galatians 4:4-5, besides being "born of a woman," what second condition of Christ’s birth does St. Paul name — and for what exact purpose?',
    questionMl: 'ഗലാത്തിയാ 4:4-5-ൽ, "സ്ത്രീയിൽനിന്നു ജാതനായി" എന്നതിനോടൊപ്പം ഈശോയുടെ ജനനത്തെക്കുറിച്ച് പൗലോസ് പറയുന്ന രണ്ടാമത്തെ കാര്യം എന്താണ്? അത് എന്തിനുവേണ്ടിയായിരുന്നു?',
    options: [
      { key: 'A', en: 'Born in David’s house — to restore the earthly kingdom of Israel', ml: 'ദാവീദിന്റെ ഭവനത്തിൽ ജനിച്ചു — ഇസ്രായേലിന്റെ രാജ്യം പുനഃസ്ഥാപിക്കാൻ' },
      { key: 'B', en: 'Born under the law — to ransom those under the law for adoption', ml: 'നിയമത്തിന് അധീനനായി ജനിച്ചു — നിയമത്തിൻകീഴുള്ളവരെ മോചിപ്പിച്ച് ദൈവമക്കളായി ദത്തെടുക്കാൻ' },
      { key: 'C', en: 'Born in poverty — to abolish every offering of the Jerusalem Temple', ml: 'ദാരിദ്ര്യത്തിൽ ജനിച്ചു — ജെറുസലേം ദേവാലയത്തിലെ ബലികൾ അവസാനിപ്പിക്കാൻ' },
      { key: 'D', en: 'Born in secret — to hide the mystery of grace from earthly rulers', ml: 'രഹസ്യമായി ജനിച്ചു — ലോകത്തിലെ ഭരണാധികാരികളിൽനിന്ന് കൃപയുടെ രഹസ്യം മറയ്ക്കാൻ' }
    ],
    correctIndex: 1,
    feedbackCorrectEn: 'Spot on! Christ was "born of a woman, born under the law, to ransom those under the law, so that we might receive adoption" (Galatians 4:4-5) — no longer slaves, but heirs of God!',
    feedbackCorrectMl: 'കൃത്യമായ ഉത്തരം! "നിയമത്തിന് അധീനനായി ജനിച്ചു; അങ്ങനെ നമ്മെ പുത്രന്മാരായി ദത്തെടുക്കേണ്ടതിന് അവിടുന്ന് നിയമത്തിന് അധീനരായവരെ വിമുക്തരാക്കി" (ഗലാത്തിയാ 4:4-5)!',
    feedbackGentleEn: 'Look closely at Galatians 4:4-5: Christ was "born under the law, to ransom those under the law, so that we might receive adoption as sons."',
    feedbackGentleMl: 'ഗലാത്തിയാ 4:4-5 ഒന്നുകൂടി നോക്കാം: ഈശോ "നിയമത്തിന് അധീനനായി ജനിച്ചു" — നിയമത്തിൻകീഴുള്ളവരെ മോചിപ്പിച്ച് നമ്മെ ദൈവമക്കളായി ദത്തെടുക്കാൻ!'
  },
  {
    day: 16,
    verseClue: 'Philippians 2:8-9',
    pastoralGreetingEn: 'Peace of the humble Christ be with you! Today we prayed St. Paul’s Christ-hymn in Philippians 2 — notice the sharp turning point at its center.',
    pastoralGreetingMl: 'വിനീതനായ ഈശോയുടെ സമാധാനം നിങ്ങളോടുകൂടെ! ഫിലിപ്പി രണ്ടാം അധ്യായത്തിലെ ആ മനോഹരമായ ക്രിസ്തുഗീതത്തിന്റെ നടുവിലെ വലിയ വഴിത്തിരിവ് ശ്രദ്ധിച്ചോ?',
    questionEn: 'In Philippians 2:8-9, what exact climax of obedience does St. Paul add after saying Christ became "obedient to death" — and what did God immediately grant Him in return?',
    questionMl: 'ഫിലിപ്പി 2:8-9-ൽ, ക്രിസ്തു "മരണംവരെ അനുസരണമുള്ളവനായി" എന്ന് പറഞ്ഞശേഷം പൗലോസ് പ്രത്യേകം കൂട്ടിച്ചേർക്കുന്ന വാക്ക് ഏതാണ്? അതിനാൽ പിതാവായ ദൈവം അവിടുത്തേക്കു നൽകിയത് എന്താണ്?',
    options: [
      { key: 'A', en: 'Even to fasting in the desert; God granted Him the throne of Solomon', ml: 'മരുഭൂമിയിലെ ഉപവാസം വരെയും; ദൈവം അവിടുത്തേക്ക് സോളമന്റെ സിംഹാസനം നൽകി' },
      { key: 'B', en: 'Even to exile among the nations; God granted Him the keys of Jerusalem', ml: 'ജനതകളുടെയിടയിലെ പ്രവാസം വരെയും; ദൈവം അവിടുത്തേക്ക് ജെറുസലേമിന്റെ താക്കോൽ നൽകി' },
      { key: 'C', en: 'Even to silence before Pilate; God granted Him a crown of twelve stars', ml: 'പീലാത്തോസിന്റെ മുൻപിലെ മൗനം വരെയും; ദൈവം അവിടുത്തേക്ക് പന്ത്രണ്ടു നക്ഷത്രങ്ങളുടെ കിരീടം നൽകി' },
      { key: 'D', en: 'Even death on a cross; God greatly exalted Him and gave Him the name above every name', ml: 'അതേ, കുരിശുമരണം വരെയും; ദൈവം അവിടുത്തെ അത്യധികം ഉയർത്തി എല്ലാ നാമങ്ങൾക്കും ഉപരിയായ നാമം നൽകി' }
    ],
    correctIndex: 3,
    feedbackCorrectEn: 'Deeply attentive! Paul intensifies Christ’s humility with "even death on a cross" — and therefore God greatly exalted Him and bestowed on Him the name above every name (Philippians 2:8-9)!',
    feedbackCorrectMl: 'വളരെ നന്നായി! "അതേ, കുരിശുമരണം വരെ" എന്ന് പൗലോസ് എടുത്തുപറയുന്നു — അതിനാൽ ദൈവം അവിടുത്തെ അത്യധികം ഉയർത്തുകയും എല്ലാ നാമങ്ങൾക്കും ഉപരിയായ നാമം നൽകുകയും ചെയ്തു (ഫിലിപ്പി 2:8-9)!',
    feedbackGentleEn: 'Revisit Philippians 2:8-9: Christ humbled Himself becoming obedient to death, "even death on a cross" — because of this, God greatly exalted Him and gave Him the name above every name.',
    feedbackGentleMl: 'ഫിലിപ്പി 2:8-9 ഓർക്കാം: "അതേ, കുരിശുമരണം വരെ" അനുസരണമുള്ളവനായതിനാൽ, ദൈവം അവിടുത്തെ അത്യധികം ഉയർത്തി എല്ലാ നാമങ്ങൾക്കും ഉപരിയായ നാമം നൽകി.'
  },
  {
    day: 17,
    verseClue: 'Genesis 12:1',
    pastoralGreetingEn: 'Blessings as we complete Section 3! Today we paired the first Good News promised in Eden (Genesis 3:15) with God’s call to Abram.',
    pastoralGreetingMl: 'മൂന്നാം ഭാഗം പൂർത്തിയാക്കുമ്പോൾ അനുഗ്രഹങ്ങൾ! ഏദനിലെ ആദ്യ വാഗ്ദാനവും അബ്രാമിനോടുള്ള ദൈവവിളിയും ഇന്ന് നാം ഒരുമിച്ചു വായിച്ചു.',
    questionEn: 'In Genesis 12:1, what exact three things did the Lord command Abram to leave behind before going to the land God would show him?',
    questionMl: 'ഉൽപത്തി 12:1-ൽ, ദൈവം കാണിച്ചുതരുന്ന നാട്ടിലേക്കു പുറപ്പെടുന്നതിനു മുൻപ് ഏതു മൂന്നു കാര്യങ്ങൾ വിട്ടുപോരാനാണ് കർത്താവ് അബ്രാമിനോടു പറഞ്ഞത്?',
    options: [
      { key: 'A', en: 'His flocks, his silver, and his tents', ml: 'ആട്ടിൻപറ്റത്തെയും വെള്ളിയെയും കൂടാരങ്ങളെയും' },
      { key: 'B', en: 'His country/land, his kindred/relatives, and his father’s house', ml: 'സ്വന്തം ദേശത്തെയും ബന്ധുക്കളെയും പിതൃഭവനത്തെയും' },
      { key: 'C', en: 'His city, his elders, and his ancestral altar', ml: 'നഗരത്തെയും മൂപ്പന്മാരെയും പൂർവ്വിക ബലിപീഠത്തെയും' },
      { key: 'D', en: 'His former name, his servants, and his inheritance', ml: 'പഴയ പേരിനെയും ദാസന്മാരെയും സ്വത്തിനെയും' }
    ],
    correctIndex: 1,
    feedbackCorrectEn: 'Attentive reading! God called Abram to leave his country, his kindred, and his father’s house (Genesis 12:1) — a step-by-step detachment of trust that blossoms into blessing for all nations!',
    feedbackCorrectMl: 'നന്നായി ശ്രദ്ധിച്ചു! "നിന്റെ ദേശത്തെയും ബന്ധുക്കളെയും പിതൃഭവനത്തെയും വിട്ട്" പുറപ്പെടാനാണ് ദൈവം അബ്രാമിനോടു പറഞ്ഞത് (ഉൽപത്തി 12:1).',
    feedbackGentleEn: 'Check Genesis 12:1 warmly: the Lord told Abram to leave three widening circles of belonging — his country/land, his kindred/relatives, and his father’s house.',
    feedbackGentleMl: 'ഉൽപത്തി 12:1 ഒന്നുകൂടി നോക്കാം: "നിന്റെ ദേശത്തെയും ബന്ധുക്കളെയും പിതൃഭവനത്തെയും വിട്ട്" പോകാനാണ് കർത്താവ് അബ്രാമിനോടു കല്പിച്ചത്.'
  },
  {
    day: 18,
    verseClue: 'Luke 2:2',
    pastoralGreetingEn: 'Welcome to Section 4: The Road to Bethlehem! We all know Caesar Augustus issued the census — let us check the second historical name St. Luke records.',
    pastoralGreetingMl: 'നാലാം ഭാഗമായ "ബേത്‌ലെഹെമിലേക്കുള്ള പാതയിലേക്ക്" സ്വാഗതം! അഗസ്റ്റസ് സീസറുടെ കല്പന എല്ലാവർക്കുമറിയാം — എന്നാൽ അന്നു സിറിയാ ഭരിച്ചിരുന്ന ദേശാധിപതിയുടെ പേര് ശ്രദ്ധിച്ചോ?',
    questionEn: 'In Luke 2:1-3, who was the Roman governor of Syria when this first enrollment (census) took place?',
    questionMl: 'ലൂക്കാ 2:1-3 പ്രകാരം, ഈ ആദ്യത്തെ പേരെഴുത്ത് (കാനേഷുമാരി) നടന്നപ്പോൾ സിറിയായിലെ ദേശാധിപതി ആരായിരുന്നു?',
    options: [
      { key: 'A', en: 'Pontius Pilate', ml: 'പൊന്തിയോസ് പീലാത്തോസ്' },
      { key: 'B', en: 'Lysanias', ml: 'ലിസാനിയാസ്' },
      { key: 'C', en: 'Quirinius', ml: 'ക്വിരിനിയോസ്' },
      { key: 'D', en: 'Archelaus', ml: 'അർക്കലാവോസ്' }
    ],
    correctIndex: 2,
    feedbackCorrectEn: 'Sharp historical focus! Luke 2:2 anchors the Nativity in real world history: "This was the first enrollment, when Quirinius was governor of Syria."',
    feedbackCorrectMl: 'കൊള്ളാം, കൃത്യമായി ഓർത്തു! "ക്വിരിനിയോസ് സിറിയായിൽ ദേശാധിപതി ആയിരിക്കുമ്പോഴാണ്" ആദ്യത്തെ പേരെഴുത്ത് നടന്നതെന്ന് ലൂക്കാ 2:2 പറയുന്നു.',
    feedbackGentleEn: 'Look back at Luke 2:2: St. Luke specifies that this first enrollment took place "when Quirinius was governor of Syria" — showing Christmas is not myth, but history!',
    feedbackGentleMl: 'ലൂക്കാ 2:2 ഓർക്കാം: "ക്വിരിനിയോസ് സിറിയായിൽ ദേശാധിപതി ആയിരിക്കുമ്പോഴാണ്" ഈ ആദ്യത്തെ പേരെഴുത്ത് നടന്നത്.'
  },
  {
    day: 19,
    verseClue: 'Luke 2:4-5',
    pastoralGreetingEn: 'Peace on the road! Today’s two verses trace Joseph and Mary’s exact pilgrimage route across the Holy Land.',
    pastoralGreetingMl: 'യാത്രയിൽ സമാധാനം! ഇന്നത്തെ രണ്ടു വാക്യങ്ങളിൽ ജോസഫും മറിയവും ഏതു പ്രദേശത്തുനിന്ന് എവിടേക്കാണ് യാത്ര ചെയ്തതെന്ന് ശ്രദ്ധിച്ചോ?',
    questionEn: 'In Luke 2:4-5, between which two regions did Joseph and Mary travel — and why does Luke specifically call Bethlehem "the city of David" here?',
    questionMl: 'ലൂക്കാ 2:4-5 പ്രകാരം, ജോസഫും മറിയവും ഏതു രണ്ടു പ്രദേശങ്ങൾക്കിടയിലാണ് യാത്ര ചെയ്തത്? ഇവിടെ ബേത്‌ലെഹെമിനെ "ദാവീദിന്റെ പട്ടണം" എന്നു ലൂക്കാ എടുത്തുപറയുന്നത് എന്തുകൊണ്ട്?',
    options: [
      { key: 'A', en: 'From Galilee to Judea; because Joseph belonged to the house and lineage of David', ml: 'ഗലീലിയിൽനിന്ന് യൂദയായിലേക്ക്; ജോസഫ് ദാവീദിന്റെ കുടുംബത്തിലും വംശത്തിലും പെട്ടവനായിരുന്നതുകൊണ്ട്' },
      { key: 'B', en: 'From Samaria to Judea; because King David was anointed there by Samuel', ml: 'സമരിയായിൽനിന്ന് യൂദയായിലേക്ക്; സാമുവൽ ദാവീദിനെ അവിടെ അഭിഷേകം ചെയ്തതുകൊണ്ട്' },
      { key: 'C', en: 'From Perea to Galilee; because the Roman census office stood there', ml: 'പേരെയായിൽനിന്ന് ഗലീലിയിലേക്ക്; റോമൻ കാനേഷുമാരി കാര്യാലയം അവിടെയായിരുന്നതുകൊണ്ട്' },
      { key: 'D', en: 'From Idumea to Judea; because Mary’s relatives lived there', ml: 'ഇദുമെയായിൽനിന്ന് യൂദയായിലേക്ക്; മറിയത്തിന്റെ ബന്ധുക്കൾ അവിടെ താമസിച്ചിരുന്നതുകൊണ്ട്' }
    ],
    correctIndex: 0,
    feedbackCorrectEn: 'Attentive pilgrim! Joseph went up from Nazareth in Galilee to Bethlehem in Judea ("the city of David") specifically because he belonged to the house and lineage of David (Luke 2:4-5).',
    feedbackCorrectMl: 'വളരെ നന്നായി! ജോസഫ് ദാവീദിന്റെ കുടുംബത്തിലും വംശത്തിലും പെട്ടവനായിരുന്നതുകൊണ്ടാണ് ഗലീലിയിലെ നസറത്തിൽനിന്ന് യൂദയായിലെ "ദാവീദിന്റെ പട്ടണമായ" ബേത്‌ലെഹെമിലേക്ക് പോയത് (ലൂക്കാ 2:4-5).',
    feedbackGentleEn: 'Revisit Luke 2:4-5: Joseph traveled from Galilee (Nazareth) to Judea (Bethlehem, the city of David) because he belonged to the house and family of David.',
    feedbackGentleMl: 'ലൂക്കാ 2:4-5 ഓർക്കാം: ജോസഫ് ദാവീദിന്റെ കുടുംബത്തിലും വംശത്തിലും പെട്ടവനായിരുന്നതുകൊണ്ടാണ് ഗലീലിയിൽനിന്ന് യൂദയായിലെ ബേത്‌ലെഹെമിലേക്കു പോയത്.'
  },
  {
    day: 20,
    verseClue: 'Luke 2:6',
    pastoralGreetingEn: 'Hush and wonder, dear friend! Today’s reading is a single quiet verse — let us check what St. Luke actually writes vs. what people often add from tradition.',
    pastoralGreetingMl: 'വിശുദ്ധ നിശ്ശബ്ദതയുടെ ദിനം! ഒരൊറ്റ വാക്യമാണ് ഇന്നത്തെ വായന — ലൂക്കാ 2:6-ൽ യഥാർത്ഥത്തിൽ എന്താണ് എഴുതിയിരിക്കുന്നത് എന്ന് സൂക്ഷ്മമായി നോക്കാം.',
    questionEn: 'In the brief reading of Luke 2:6, what is the sole fact St. Luke records once Joseph and Mary are in Bethlehem?',
    questionMl: 'ലൂക്കാ 2:6 എന്ന ഈ ഒരൊറ്റ വാക്യത്തിൽ, ജോസഫും മറിയവും ബേത്‌ലെഹെമിൽ ആയിരിക്കുമ്പോൾ നടന്നതായി സുവിശേഷകൻ രേഖപ്പെടുത്തുന്ന കാര്യം എന്താണ്?',
    options: [
      { key: 'A', en: 'Joseph searched for a midwife among his relatives in Bethlehem', ml: 'ബേത്‌ലെഹെമിലെ ബന്ധുക്കളുടെയിടയിൽ ജോസഫ് സഹായം തേടി' },
      { key: 'B', en: 'A radiant star appeared directly above the town of Bethlehem', ml: 'ബേത്‌ലെഹെം പട്ടണത്തിനു മുകളിൽ ഒരു പ്രകാശമുള്ള നക്ഷത്രം ഉദിച്ചു' },
      { key: 'C', en: 'An angel appeared to Joseph a second time announcing the hour', ml: 'സമയമായെന്ന് അറിയിക്കാൻ ദൂതൻ ജോസഫിന് വീണ്ടും പ്രത്യക്ഷപ്പെട്ടു' },
      { key: 'D', en: 'While they were there, the time came (days were fulfilled) for her to give birth', ml: 'അവർ അവിടെയായിരിക്കുമ്പോൾ അവൾക്കു പ്രസവസമയമായി' }
    ],
    correctIndex: 3,
    feedbackCorrectEn: 'Quietly attentive! Luke 2:6 says nothing of stars, midwives, or second visions — simply that "while they were there, the time came for her to have her child." Pure sacred hush!',
    feedbackCorrectMl: 'നന്നായി ശ്രദ്ധിച്ചല്ലോ! നക്ഷത്രമോ രണ്ടാമത്തെ ദർശനമോ ഒന്നുമല്ല — "അവിടെയായിരിക്കുമ്പോൾ അവൾക്കു പ്രസവസമയമടുത്തു" എന്ന ലളിതവും ശാന്തവുമായ വാക്യമാണ് ലൂക്കാ 2:6!',
    feedbackGentleEn: 'Pause over Luke 2:6: St. Luke records only that "while they were there" in Bethlehem, the days were fulfilled for her to give birth — holding the hinge of history in one quiet line.',
    feedbackGentleMl: 'ലൂക്കാ 2:6 ഒന്നുകൂടി വായിക്കാം: "അവിടെയായിരിക്കുമ്പോൾ അവൾക്കു പ്രസവസമയമടുത്തു" എന്ന ഒരൊറ്റ വാക്യമാണ് സുവിശേഷകൻ ഇവിടെ കുറിക്കുന്നത്.'
  },
  {
    day: 21,
    verseClue: 'Luke 2:7',
    pastoralGreetingEn: 'Joy to your heart! Today we kneel at the manger in Luke 2:7 — notice the exact pair of actions and the exact reason St. Luke gives.',
    pastoralGreetingMl: 'ഹൃദയം നിറഞ്ഞ സന്തോഷം! പുൽത്തൊട്ടിക്കരികെ നിൽക്കുമ്പോൾ, ലൂക്കാ 2:7-ൽ സുവിശേഷകൻ പറയുന്ന ആ കാരണം ശ്രദ്ധിക്കാം.',
    questionEn: 'In Luke 2:7, after wrapping the Child in swaddling clothes and laying Him in a manger, what exact reason does St. Luke state for why they were there?',
    questionMl: 'ലൂക്കാ 2:7-ൽ, ഉണ്ണിയേശുവിനെ പിള്ളക്കച്ചകൊണ്ടു പൊതിഞ്ഞ് പുൽത്തൊട്ടിയിൽ കിടത്താൻ ഇടയായ കാരണമായി സുവിശേഷകൻ പറയുന്നത് എന്താണ്?',
    options: [
      { key: 'A', en: 'Because the Roman census officials closed the town gates at dusk', ml: 'സന്ധ്യയായപ്പോൾ റോമൻ ഉദ്യോഗസ്ഥർ പട്ടണവാതിൽ അടച്ചതുകൊണ്ട്' },
      { key: 'B', en: 'Because Joseph’s relatives in Bethlehem had traveled to Jerusalem', ml: 'ബേത്‌ലെഹെമിലെ ജോസഫിന്റെ ബന്ധുക്കൾ ജെറുസലേമിലേക്കു പോയിരുന്നതുകൊണ്ട്' },
      { key: 'C', en: 'Because there was no room for them in the inn', ml: 'കാരണം, സത്രത്തിൽ അവർക്കു സ്ഥലം ലഭിച്ചില്ല' },
      { key: 'D', en: 'Because the shepherds offered their cave outside the town walls', ml: 'പട്ടണത്തിനു പുറത്തുള്ള ഗുഹ ഇടയന്മാർ അവർക്കായി നൽകിയതുകൊണ്ട്' }
    ],
    correctIndex: 2,
    feedbackCorrectEn: 'Tenderly attentive! Luke 2:7 gives one unforgettable reason — "because there was no room for them in the inn." May our hearts always be a warm home for Infant Jesus!',
    feedbackCorrectMl: 'ഹൃദയം തൊടുന്ന വചനം! "കാരണം, സത്രത്തിൽ അവർക്കു സ്ഥലം ലഭിച്ചില്ല" (ലൂക്കാ 2:7) — നമ്മുടെ ഹൃദയത്തിൽ എന്നും ഉണ്ണിയേശുവിന് ഇടമുണ്ടാകട്ടെ!',
    feedbackGentleEn: 'Revisit Luke 2:7 warmly: St. Luke states simply that Mary wrapped Him in swaddling clothes and laid Him in a manger "because there was no room for them in the inn."',
    feedbackGentleMl: 'ലൂക്കാ 2:7 ഓർക്കാം: "കാരണം, സത്രത്തിൽ അവർക്കു സ്ഥലം ലഭിച്ചില്ല" എന്നതാണ് സുവിശേഷകൻ പറയുന്ന കാരണം.'
  },
  {
    day: 22,
    verseClue: 'Luke 2:11',
    pastoralGreetingEn: 'Glory to God in the highest! Today the angel proclaimed Heaven’s birth announcement — listen closely to the exact three titles spoken in Luke 2:11.',
    pastoralGreetingMl: 'അത്യുന്നതങ്ങളിൽ ദൈവത്തിന് മഹത്വം! മാലാഖ ഇടയന്മാരോട് വിളിച്ചുപറഞ്ഞ ലൂക്കാ 2:11-ലെ ആ മൂന്നു നാമങ്ങൾ ശ്രദ്ധിച്ചോ?',
    questionEn: 'In Luke 2:11, what exact three titles does the angel proclaim together for the Child born "today in the city of David"?',
    questionMl: 'ലൂക്കാ 2:11-ൽ, "ദാവീദിന്റെ പട്ടണത്തിൽ ഇന്നു ജനിച്ചിരിക്കുന്ന" ശിശുവിനെക്കുറിച്ച് മാലാഖ ഒരുമിച്ചു പറയുന്ന മൂന്നു നാമങ്ങൾ ഏതെല്ലാമാണ്?',
    options: [
      { key: 'A', en: 'Savior, Christ (Messiah), and Lord', ml: 'രക്ഷകൻ, ക്രിസ്തു (മിശിഹാ), കർത്താവ്' },
      { key: 'B', en: 'Prophet, Priest, and King', ml: 'പ്രവാചകൻ, പുരോഹിതൻ, രാജാവ്' },
      { key: 'C', en: 'Emmanuel, Prince of Peace, and Good Shepherd', ml: 'ഇമ്മാനുവേൽ, സമാധാനത്തിന്റെ രാജാവ്, നല്ല ഇടയൻ' },
      { key: 'D', en: 'Son of David, Holy One, and Light of the World', ml: 'ദാവീദിന്റെ പുത്രൻ, പരിശുദ്ധൻ, ലോകത്തിന്റെ പ്രകാശം' }
    ],
    correctIndex: 0,
    feedbackCorrectEn: 'Gloria in excelsis Deo! "For today in the city of David a Savior has been born for you who is Christ and Lord" (Luke 2:11) — the only place in the Gospels where "Christ" and "Lord" are joined directly together!',
    feedbackCorrectMl: 'അത്യുന്നതങ്ങളിൽ ദൈവത്തിന് സ്തുതി! "ഒരു രക്ഷകൻ, കർത്താവായ ക്രിസ്തു" (ലൂക്കാ 2:11) — രക്ഷകൻ, ക്രിസ്തു, കർത്താവ് എന്നീ മൂന്നു മഹത്തായ നാമങ്ങളും ഇവിടെ ഒന്നിക്കുന്നു!',
    feedbackGentleEn: 'Check Luke 2:11 warmly: the angel announces "a Savior... who is Christ and Lord" (Savior, Messiah/Christ, and Lord) born today in the city of David.',
    feedbackGentleMl: 'ലൂക്കാ 2:11 ഓർക്കാം: "ഒരു രക്ഷകൻ, കർത്താവായ ക്രിസ്തു" — രക്ഷകൻ, ക്രിസ്തു, കർത്താവ് എന്നീ മൂന്നു നാമങ്ങളാണ് മാലാഖ പറഞ്ഞത്.'
  },
  {
    day: 23,
    verseClue: 'Luke 2:15-20',
    pastoralGreetingEn: 'Peace on Christmas Eve’s threshold! We all treasure Mary pondering in her heart — let us check the exact sequence of what the shepherds did.',
    pastoralGreetingMl: 'ക്രിസ്മസ് രാവിന്റെ പടിവാതിൽക്കൽ സമാധാനം! മറിയം ഹൃദയത്തിൽ സംഗ്രഹിച്ച് ധ്യാനിച്ചത് എല്ലാവർക്കുമറിയാം — എന്നാൽ ഇടയന്മാർ ചെയ്ത കാര്യങ്ങളുടെ ക്രമം ശ്രദ്ധിച്ചോ?',
    questionEn: 'In Luke 2:15-20, what exact three-part sequence did the shepherds carry out after the angels departed into heaven?',
    questionMl: 'ലൂക്കാ 2:15-20-ൽ, മാലാഖമാർ സ്വർഗ്ഗത്തിലേക്കു മടങ്ങിയശേഷം ഇടയന്മാർ ചെയ്ത കാര്യങ്ങളുടെ കൃത്യമായ ക്രമം ഏതാണ്?',
    options: [
      { key: 'A', en: 'They went in haste, offered a young lamb at the manger, and stayed until the eighth day', ml: 'തിടുക്കത്തിൽ പോയി ആട്ടിൻകുട്ടിയെ കാഴ്ചവച്ച് എട്ടാം ദിവസം വരെ അവിടെ താമസിച്ചു' },
      { key: 'B', en: 'They went in haste, found the Child, made known the message, and returned praising God', ml: 'അതിവേഗം പോയി ശിശുവിനെ കണ്ടു, സന്ദേശം മറ്റുള്ളവരെ അറിയിച്ചു, ദൈവത്തെ സ്തുതിച്ചുകൊണ്ട് മടങ്ങി' },
      { key: 'C', en: 'They went in haste, found Mary and Joseph, and kept the vision silent at Mary’s request', ml: 'അതിവേഗം പോയി മറിയത്തെയും ജോസഫിനെയും കണ്ടു, മറിയം പറഞ്ഞതനുസരിച്ച് രഹസ്യമായി സൂക്ഷിച്ചു' },
      { key: 'D', en: 'They went in haste, sang the angels’ hymn in the town square, and reported to the priests', ml: 'അതിവേഗം പോയി പട്ടണചത്വരത്തിൽ മാലാഖമാരുടെ ഗീതം പാടി പുരോഹിതരെ അറിയിച്ചു' }
    ],
    correctIndex: 1,
    feedbackCorrectEn: 'Wonderful focus! They went in haste (v.16), became the first evangelists by making known the message (v.17), and returned glorifying and praising God (v.20)!',
    feedbackCorrectMl: 'വളരെ നന്നായി! അവർ അതിവേഗം പോയി ശിശുവിനെ കണ്ടു (വാ.16), ആ സദ്വാർത്ത മറ്റുള്ളവരെ അറിയിച്ചു (വാ.17), ദൈവത്തെ മഹത്വപ്പെടുത്തിയും സ്തുതിച്ചും തിരിച്ചുപോയി (വാ.20)!',
    feedbackGentleEn: 'Trace Luke 2:16-20 carefully: the shepherds went in haste, made known the message told them about the Child, and returned glorifying and praising God.',
    feedbackGentleMl: 'ലൂക്കാ 2:16-20 ഒന്നുകൂടി നോക്കാം: അവർ അതിവേഗം പോയി ശിശുവിനെ കണ്ടു, കേട്ട കാര്യങ്ങൾ മറ്റുള്ളവരെ അറിയിച്ചു, ദൈവത്തെ സ്തുതിച്ചുകൊണ്ട് തിരിച്ചുപോയി.'
  },
  {
    day: 24,
    verseClue: 'Matthew 2:3, 7',
    pastoralGreetingEn: 'Blessed Christmas Eve! Everyone knows the Magi’s three gifts — let us test your focus on what unfolded earlier in Jerusalem.',
    pastoralGreetingMl: 'അനുഗ്രഹീതമായ ക്രിസ്മസ് രാവ്! ജ്ഞാനികൾ കൊണ്ടുവന്ന മൂന്നു കാഴ്ചകൾ എല്ലാവർക്കുമറിയാം — എന്നാൽ അതിനു മുൻപ് ജെറുസലേമിൽ നടന്ന രണ്ടു കാര്യങ്ങൾ ശ്രദ്ധിച്ചോ?',
    questionEn: 'In Matthew 2:3-7, who else was troubled along with King Herod when the Magi arrived — and what specific detail did Herod secretly ascertain from the Magi?',
    questionMl: 'മത്തായി 2:3-7-ൽ, ജ്ഞാനികൾ എത്തിയപ്പോൾ ഹേറോദേസ് രാജാവിനോടൊപ്പം മറ്റാരൊക്കെയാണ് അസ്വസ്ഥരായത്? ഹേറോദേസ് ജ്ഞാനികളെ രഹസ്യമായി വിളിച്ച് ചോദിച്ചറിഞ്ഞത് എന്താണ്?',
    options: [
      { key: 'A', en: 'Only the Roman garrison; the exact road the Magi traveled from the East', ml: 'റോമൻ പടയാളികൾ മാത്രം; കിഴക്കുനിന്ന് അവർ വന്ന വഴി ഏതാണെന്ന്' },
      { key: 'B', en: 'The elders of Bethlehem; the value of the treasures they carried', ml: 'ബേത്‌ലെഹെമിലെ മൂപ്പന്മാർ; അവർ കൊണ്ടുവന്ന കാഴ്ചകളുടെ വിലയെത്രയാണെന്ന്' },
      { key: 'C', en: 'The governor of Syria; the number of wise men in their caravan', ml: 'സിറിയായിലെ ദേശാധിപതി; സംഘത്തിൽ എത്ര ജ്ഞാനികൾ ഉണ്ടെന്ന്' },
      { key: 'D', en: 'All Jerusalem with him; the exact time when the star had appeared', ml: 'അവനോടൊപ്പം ജെറുസലേം മുഴുവനും; നക്ഷത്രം പ്രത്യക്ഷപ്പെട്ടത് കൃത്യമായി എപ്പോഴാണെന്ന്' }
    ],
    correctIndex: 3,
    feedbackCorrectEn: 'Sharp eyes! "All Jerusalem with him" was troubled (Matthew 2:3), and Herod secretly asked the Magi the exact time the star had appeared (Matthew 2:7) — a chilling detail foreshadowing his later plot.',
    feedbackCorrectMl: 'കൃത്യമായി ശ്രദ്ധിച്ചു! ഹേറോദേസിനോടൊപ്പം "ജെറുസലേം മുഴുവനും" അസ്വസ്ഥമായി (മത്തായി 2:3); നക്ഷത്രം പ്രത്യക്ഷപ്പെട്ടത് എപ്പോഴാണെന്ന് അവൻ രഹസ്യമായി ചോദിച്ചറിഞ്ഞു (മത്തായി 2:7).',
    feedbackGentleEn: 'Look back at Matthew 2:3 and 2:7: "all Jerusalem with him" was greatly troubled, and Herod summoned the Magi secretly to ascertain the exact time of the star’s appearance.',
    feedbackGentleMl: 'മത്തായി 2:3, 7 ഓർക്കാം: ഹേറോദേസിനോടൊപ്പം "ജെറുസലേം മുഴുവനും" അസ്വസ്ഥമായി; നക്ഷത്രം പ്രത്യക്ഷപ്പെട്ടത് എപ്പോഴാണെന്നാണ് അവൻ രഹസ്യമായി അന്വേഷിച്ചറിഞ്ഞത്.'
  },
  {
    day: 25,
    verseClue: 'John 1:12-13',
    pastoralGreetingEn: 'Merry Christmas, dear friend! Glory to God in the highest! Let us check a profound theological detail right before John 1:14.',
    pastoralGreetingMl: 'അനുഗ്രഹീതമായ തിരുപ്പിറവി (ക്രിസ്മസ്) ആശംസകൾ! അത്യുന്നതങ്ങളിൽ ദൈവത്തിന് സ്തുതി! യോഹന്നാൻ 1:14-ന് തൊട്ടുമുൻപുള്ള ആഴമേറിയ ഒരു വചനം ശ്രദ്ധിച്ചോ?',
    questionEn: 'In John 1:12-13, those who receive the Word and believe in His name become children of God — born NOT of which exact three human origins?',
    questionMl: 'യോഹന്നാൻ 1:12-13-ൽ, വചനത്തെ സ്വീകരിച്ച് അവിടുത്തെ നാമത്തിൽ വിശ്വസിക്കുന്നവർ ദൈവമക്കളായി ജനിക്കുന്നത് ഏതു മൂന്നു കാര്യങ്ങളിൽനിന്നല്ല എന്നാണ് പറയുന്നത്?',
    options: [
      { key: 'A', en: 'Not of blood, nor of the will of the flesh, nor of human/man’s will', ml: 'രക്തത്തിൽനിന്നോ ശാരീരികാഭിലാഷത്തിൽനിന്നോ പുരുഷന്റെ ഇച്ഛയിൽനിന്നോ അല്ല' },
      { key: 'B', en: 'Not of the Law, nor of the Temple, nor of circumcision', ml: 'നിയമത്തിൽനിന്നോ ദേവാലയത്തിൽനിന്നോ പരിച്ഛേദനത്തിൽനിന്നോ അല്ല' },
      { key: 'C', en: 'Not of earthly wealth, nor of royal lineage, nor of human wisdom', ml: 'സമ്പത്തിൽനിന്നോ രാജവംശത്തിൽനിന്നോ മാനുഷിക ജ്ഞാനത്തിൽനിന്നോ അല്ല' },
      { key: 'D', en: 'Not of water, nor of fire, nor of earthly breath', ml: 'വെള്ളത്തിൽനിന്നോ അഗ്നിയിൽനിന്നോ ഭൗമിക ശ്വാസത്തിൽനിന്നോ അല്ല' }
    ],
    correctIndex: 0,
    feedbackCorrectEn: 'Hallelujah and Merry Christmas! We are born of God — "not by natural generation (blood), nor by human choice (will of the flesh), nor by a man’s decision" (John 1:13) — because the Word became flesh for us! Now celebrate with the Christmas Day Finale Quiz!',
    feedbackCorrectMl: 'ഹല്ലേലൂയാ, ഏവർക്കും സന്തോഷകരമായ ക്രിസ്മസ് ആശംസകൾ! "രക്തത്തിൽനിന്നോ ശാരീരികാഭിലാഷത്തിൽനിന്നോ പുരുഷന്റെ ഇച്ഛയിൽനിന്നോ അല്ല, ദൈവത്തിൽനിന്നത്രേ" നാം ജനിക്കുന്നത് (യോഹന്നാൻ 1:13)! ഇനി ക്രിസ്മസ് ദിന ക്വിസ് കളിക്കാം!',
    feedbackGentleEn: 'Savor John 1:13 this Christmas Day: children of God are born "not of blood, nor of the will of the flesh, nor of the will of man, but of God."',
    feedbackGentleMl: 'യോഹന്നാൻ 1:13 ഹൃദയത്തിൽ സൂക്ഷിക്കാം: "രക്തത്തിൽനിന്നോ ശാരീരികാഭിലാഷത്തിൽനിന്നോ പുരുഷന്റെ ഇച്ഛയിൽനിന്നോ അല്ല, ദൈവത്തിൽനിന്നത്രേ" നാം ദൈവമക്കളാകുന്നത്.'
  }
]);

export function getDailyFocusQuestion(dayNum) {
  const n = Number(dayNum);
  return DAILY_FOCUS_QUESTIONS.find(q => q.day === n) || DAILY_FOCUS_QUESTIONS[0];
}

/**
 * Loads saved daily focus answers from localStorage.
 * Shape: { "1": { selectedIndex: 1, isCorrect: true, answeredAt: ISO }, ... }
 */
export function loadDailyFocusMap() {
  try {
    const raw = localStorage.getItem(DAILY_FOCUS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean = {};
    for (let d = 1; d <= 25; d++) {
      const entry = parsed[String(d)];
      if (!entry || typeof entry !== 'object') continue;
      const q = getDailyFocusQuestion(d);
      const hasAnswer = Number.isInteger(entry.selectedIndex) && entry.selectedIndex >= 0 && entry.selectedIndex < q.options.length;
      if (hasAnswer) {
        clean[String(d)] = {
          selectedIndex: entry.selectedIndex,
          isCorrect: entry.selectedIndex === q.correctIndex,
          answeredAt: typeof entry.answeredAt === 'string' ? entry.answeredAt : null
        };
      }
    }
    return clean;
  } catch (_) {
    return {};
  }
}

function saveDailyFocusMap(map) {
  try {
    localStorage.setItem(DAILY_FOCUS_STORAGE_KEY, JSON.stringify(map));
    return true;
  } catch (_) {
    return false;
  }
}

export function getDailyFocusEntry(dayNum, focusMap = null) {
  const map = focusMap || loadDailyFocusMap();
  return map[String(Number(dayNum))] || null;
}

/**
 * Evaluates and persists a reader's response to a daily focus question.
 * Strictly enforces: NEVER reveal or evaluate before the day of reading!
 */
export function submitDailyFocusAnswer(dayNum, selectedIndex, now = new Date()) {
  const n = Number(dayNum);
  const idx = Number(selectedIndex);
  if (!Number.isInteger(n) || n < 1 || n > 25) {
    return { ok: false, locked: false, error: 'Invalid day number' };
  }
  const unlockInfo = isDailyFocusUnlocked(n, now);
  if (!unlockInfo.unlocked) {
    return {
      ok: false,
      locked: true,
      unlocksOnLabel: unlockInfo.unlocksOnLabel
    };
  }

  const q = getDailyFocusQuestion(n);
  if (!Number.isInteger(idx) || idx < 0 || idx >= q.options.length) {
    return { ok: false, locked: false, error: 'Invalid option index' };
  }

  const map = loadDailyFocusMap();
  const isCorrect = idx === q.correctIndex;
  map[String(n)] = {
    selectedIndex: idx,
    isCorrect,
    answeredAt: new Date().toISOString()
  };
  const saved = saveDailyFocusMap(map);

  return {
    ok: true,
    locked: false,
    saved,
    selectedIndex: idx,
    correctIndex: q.correctIndex,
    isCorrect,
    entry: map[String(n)],
    focusMap: map
  };
}

export function getDailyFocusStats(focusMap = null) {
  const map = focusMap || loadDailyFocusMap();
  let answeredCount = 0;
  let correctCount = 0;
  for (let d = 1; d <= 25; d++) {
    const entry = map[String(d)];
    if (!entry) continue;
    if (Number.isInteger(entry.selectedIndex)) {
      answeredCount++;
      if (entry.isCorrect) correctCount++;
    }
  }
  return { answeredCount, correctCount, totalDays: 25 };
}

/* ============================================================================
 * CHRISTMAS DAY FINALE: "JOURNEY TO BETHLEHEM" QUIZ (10 Interactive Questions)
 * Thoughtful, non-trivial questions spanning all 4 sections of the 25-day plan.
 * ============================================================================ */

export const YALDA_FINALE_QUIZ = Object.freeze({
  titleEn: 'Christmas Day Finale: Journey to Bethlehem Quiz',
  titleMl: 'തിരുപ്പിറവി ക്രിസ്മസ് ക്വിസ്: ബേത്‌ലെഹെമിലേക്കുള്ള യാത്ര',
  blessingGreetingEn:
    'Praise be to Jesus Christ! A joyful and blessed Feast of the Nativity (Christmas) to you and your loved ones! Glory to God in the highest, and on earth peace and good hope to all! You have walked faithfully through the Season of Subara (Annunciation) toward Bethlehem. Let us celebrate together with 10 thoughtful questions — one at a time — drawn from across our entire 25-day Journey to Bethlehem.',
  blessingGreetingMl:
    'ഈശോമിശിഹായ്ക്ക് സ്തുതിയായിരിക്കട്ടെ! നിങ്ങൾക്കും കുടുംബത്തിനും അനുഗ്രഹീതമായ തിരുപ്പിറവി (ക്രിസ്മസ്) ആശംസകൾ! അത്യുന്നതങ്ങളിൽ ദൈവത്തിന് സ്തുതി, ഭൂമിയിൽ മനുഷ്യർക്ക് സമാധാനവും പ്രത്യാശയും! മംഗളവാർത്താക്കാലത്തിലൂടെ ബേത്‌ലെഹെമിലേക്കു നടന്ന ഈ 25 ദിവസത്തെ യാത്രയെ 10 നല്ല ചോദ്യങ്ങളിലൂടെ നമുക്കൊരുമിച്ച് ആഘോഷിക്കാം.',
  questions: Object.freeze([
    {
      id: 1,
      dayRef: 'Day 1 • Isaiah 7:10-14',
      questionEn: 'At the start of our Journey to Bethlehem, which king of Judah refused to ask for a sign saying he would not test the Lord — prompting Isaiah to announce the sign of Emmanuel?',
      questionMl: 'ബേത്‌ലെഹെം യാത്രയുടെ തുടക്കത്തിൽ, കർത്താവിനെ പരീക്ഷിക്കില്ലെന്നു പറഞ്ഞ് അടയാളം ചോദിക്കാൻ കൂട്ടാക്കാതിരുന്ന യൂദാ രാജാവ് ആരാണ്?',
      options: [
        { key: 'A', en: 'King Hezekiah', ml: 'ഹിസ്കിയാ രാജാവ്' },
        { key: 'B', en: 'King Josiah', ml: 'ജോസിയാ രാജാവ്' },
        { key: 'C', en: 'King Ahaz', ml: 'ആഹാസ് രാജാവ്' },
        { key: 'D', en: 'King Uzziah', ml: 'ഉസ്സിയാ രാജാവ്' }
      ],
      correctIndex: 2,
      explainCorrectEn: 'Strong start! It was King Ahaz of Judah (Isaiah 7:10-14) whose refusal led God Himself to give the sign of Emmanuel.',
      explainCorrectMl: 'മികച്ച തുടക്കം! യൂദാ രാജാവായ ആഹാസാണ് അടയാളം ചോദിക്കാൻ വിസമ്മതിച്ചത് (ഏശയ്യാ 7:10-14).',
      explainGentleEn: 'Warm reminder from Isaiah 7:10-14: it was King Ahaz who refused to ask for a sign, before God Himself promised Emmanuel.',
      explainGentleMl: 'ഏശയ്യാ 7:10-14 ഓർക്കാം: ആഹാസ് രാജാവാണ് അടയാളം ചോദിക്കാൻ വിസമ്മതിച്ചത്.'
    },
    {
      id: 2,
      dayRef: 'Day 2 • Isaiah 9:5 (NABRE 9:4)',
      questionEn: 'Right before proclaiming "For to us a child is born," what exact items of warfare does Isaiah declare will be burned as fuel for the fire?',
      questionMl: '"നമുക്ക് ഒരു ശിശു ജനിച്ചിരിക്കുന്നു" എന്നു പറയുന്നതിനു തൊട്ടുമുൻപ്, യുദ്ധത്തിന്റെ ഏതു വസ്തുക്കളാണ് വിറകുപോലെ തീയിൽ കത്തിച്ചാമ്പലാകുമെന്ന് ഏശയ്യാ പറയുന്നത്?',
      options: [
        { key: 'A', en: 'Every warrior’s tramping boot and every garment rolled in blood', ml: 'യോദ്ധാവിന്റെ ചെരിപ്പും രക്തം പുരണ്ട വസ്ത്രവും' },
        { key: 'B', en: 'Every iron chariot and every brass shield of the oppressor', ml: 'മർദ്ദകന്റെ ഇരുമ്പുരഥവും പിച്ചളപ്പരിചയും' },
        { key: 'C', en: 'Every watchtower of the gate and every spear of the garrison', ml: 'കവാടത്തിലെ കാവൽഗോപുരവും പടയാളികളുടെ കുന്തവും' },
        { key: 'D', en: 'Every silver trumpet and every banner raised in battle', ml: 'യുദ്ധത്തിൽ ഉയർത്തിയ വെള്ളിക്കാഹളവും പതാകയും' }
      ],
      correctIndex: 0,
      explainCorrectEn: 'Sharp memory! Isaiah 9:5 (NABRE 9:4) declares that every tramping warrior’s boot and every garment rolled in blood will be burned as fuel for the fire — for the Prince of Peace is born!',
      explainCorrectMl: 'കൃത്യമായി ഓർത്തു! "യോദ്ധാവിന്റെ ചെരിപ്പും രക്തം പുരണ്ട വസ്ത്രവും വിറകുപോലെ അഗ്നിയിൽ ദഹിക്കും" എന്നാണ് ഏശയ്യാ 9:5 പറയുന്നത്!',
      explainGentleEn: 'In Isaiah 9:5 (NABRE 9:4), right before the Child’s birth is announced, the warrior’s tramping boot and blood-stained garment are burned as fuel for the fire.',
      explainGentleMl: 'ഏശയ്യാ 9:5-ൽ, "യോദ്ധാവിന്റെ ചെരിപ്പും രക്തം പുരണ്ട വസ്ത്രവും വിറകുപോലെ അഗ്നിയിൽ ദഹിക്കും" എന്നാണ് പ്രവാചകൻ പറയുന്നത്.'
    },
    {
      id: 3,
      dayRef: 'Day 6 • Luke 1:17',
      questionEn: 'When Angel Gabriel announced John the Baptist’s mission to Zechariah in the Temple, in the spirit and power of which Old Testament prophet would John go before the Lord?',
      questionMl: 'ദേവാലയത്തിൽവച്ച് യോഹന്നാൻ സ്നാപകന്റെ ദൗത്യം അറിയിച്ചപ്പോൾ, ഏതു പഴയനിയമ പ്രവാചകന്റെ ചൈതന്യത്തോടും ശക്തിയോടും കൂടെയാണ് അവൻ കർത്താവിന്റെ മുൻപേ പോകുകയെന്ന് ഗബ്രിയേൽ പറഞ്ഞു?',
      options: [
        { key: 'A', en: 'Isaiah', ml: 'ഏശയ്യാ' },
        { key: 'B', en: 'Elijah', ml: 'ഏലിയാ' },
        { key: 'C', en: 'Jeremiah', ml: 'ജെറെമിയ' },
        { key: 'D', en: 'Elisha', ml: 'ഏലീഷാ' }
      ],
      correctIndex: 1,
      explainCorrectEn: 'Splendid! Gabriel declared John would go before the Lord "in the spirit and power of Elijah" to turn hearts back to God (Luke 1:17).',
      explainCorrectMl: 'വളരെ നന്നായി! "ഏലിയായുടെ ചൈതന്യത്തോടും ശക്തിയോടും കൂടെ" അവൻ കർത്താവിന്റെ മുൻപേ പോകുമെന്നാണ് ഗബ്രിയേൽ പറഞ്ഞത് (ലൂക്കാ 1:17).',
      explainGentleEn: 'In Luke 1:17, Gabriel foretold that John would go before the Lord "in the spirit and power of Elijah" to prepare a people fit for the Lord.',
      explainGentleMl: 'ലൂക്കാ 1:17 പ്രകാരം, "ഏലിയായുടെ ചൈതന്യത്തോടും ശക്തിയോടും കൂടെ"യാണ് യോഹന്നാൻ കർത്താവിനു വഴിയൊരുക്കുന്നത്.'
    },
    {
      id: 4,
      dayRef: 'Day 8 • Matthew 1:19',
      questionEn: 'Before the angel appeared to Joseph in a dream, what exact reason does St. Matthew give for why Joseph decided to divorce Mary quietly?',
      questionMl: 'സ്വപ്നത്തിൽ ദൂതൻ പ്രത്യക്ഷപ്പെടുന്നതിനു മുൻപ്, ജോസഫ് മറിയത്തെ രഹസ്യമായി ഉപേക്ഷിക്കാൻ തീരുമാനിച്ചത് എന്തുകൊണ്ടാണെന്നാണ് വിശുദ്ധ മത്തായി പറയുന്നത്?',
      options: [
        { key: 'A', en: 'Because he hoped to seek counsel from the priests in Jerusalem first', ml: 'ആദ്യം ജെറുസലേമിലെ പുരോഹിതരോട് ആലോചിക്കാൻ കരുതിയതുകൊണ്ട്' },
        { key: 'B', en: 'Because he wanted to wait until Mary returned from visiting Elizabeth', ml: 'മറിയം എലിസബത്തിനെ കണ്ടു മടങ്ങുന്നതുവരെ കാത്തിരിക്കാൻ കരുതിയതുകൊണ്ട്' },
        { key: 'C', en: 'Because he planned to complete his enrollment in Bethlehem before wedding her', ml: 'വിവാഹത്തിനു മുൻപ് ബേത്‌ലെഹെമിലെ പേരെഴുത്തു തീർക്കാൻ കരുതിയതുകൊണ്ട്' },
        { key: 'D', en: 'Because he was a righteous man and unwilling to expose her to public disgrace', ml: 'അവൻ നീതിമാനായതുകൊണ്ടും അവളെ അപമാനിതയാക്കാൻ ഇഷ്ടപ്പെടാതിരുന്നതുകൊണ്ടും' }
      ],
      correctIndex: 3,
      explainCorrectEn: 'Tenderly remembered! Joseph’s righteousness was filled with mercy — "unwilling to expose her to shame, he decided to divorce her quietly" (Matthew 1:19).',
      explainCorrectMl: 'മനോഹരമായി ഓർത്തു! ജോസഫ് നീതിമാനായതുകൊണ്ടും മറിയത്തെ അപമാനിതയാക്കാൻ ഇഷ്ടപ്പെടാതിരുന്നതുകൊണ്ടുമാണ് രഹസ്യമായി ഉപേക്ഷിക്കാൻ തീരുമാനിച്ചത് (മത്തായി 1:19).',
      explainGentleEn: 'In Matthew 1:19, St. Joseph is called a righteous man who was unwilling to expose Mary to public disgrace, choosing quiet mercy.',
      explainGentleMl: 'മത്തായി 1:19-ൽ, ജോസഫ് നീതിമാനാകയാലും മറിയത്തെ അപമാനിതയാക്കാൻ ഇഷ്ടപ്പെടായ്കയാലുമാണ് അങ്ങനെ തീരുമാനിച്ചതെന്നു പറയുന്നു.'
    },
    {
      id: 5,
      dayRef: 'Days 10-11 • Luke 1:56-63',
      questionEn: 'How long did Mary stay with Elizabeth in the hill country, and on which exact day after John’s birth did Zechariah write "John is his name" on a tablet?',
      questionMl: 'മറിയം എലിസബത്തിന്റെ കൂടെ മലനാട്ടിൽ എത്ര നാൾ താമസിച്ചു? യോഹന്നാൻ ജനിച്ചതിന്റെ എത്രാം ദിവസമാണ് സഖറിയാ പലകയിൽ "യോഹന്നാൻ എന്നാണ് അവന്റെ പേര്" എന്ന് എഴുതിയത്?',
      options: [
        { key: 'A', en: 'About five months; on the fortieth day', ml: 'ഏകദേശം അഞ്ചു മാസം; നാൽപ്പതാം ദിവസം' },
        { key: 'B', en: 'About three months; on the eighth day', ml: 'ഏകദേശം മൂന്നു മാസം; എട്ടാം ദിവസം' },
        { key: 'C', en: 'About six months; on the seventh day', ml: 'ഏകദേശം ആറു മാസം; ഏഴാം ദിവസം' },
        { key: 'D', en: 'About two months; on the twelfth day', ml: 'ഏകദേശം രണ്ടു മാസം; പന്ത്രണ്ടാം ദിവസം' }
      ],
      correctIndex: 1,
      explainCorrectEn: 'Precise reading! Mary stayed about three months (Luke 1:56), and Zechariah wrote "John is his name" on the eighth day at John’s circumcision (Luke 1:59, 63).',
      explainCorrectMl: 'കൃത്യമായ ഉത്തരം! മറിയം മൂന്നു മാസത്തോളം താമസിച്ചു (ലൂക്കാ 1:56); എട്ടാം ദിവസത്തെ പരിച്ഛേദനത്തിലാണ് സഖറിയാ പേരെഴുതിയത് (ലൂക്കാ 1:59, 63).',
      explainGentleEn: 'In Luke 1:56 and 1:59-63, Mary stayed about three months, and John was circumcised and named on the eighth day.',
      explainGentleMl: 'ലൂക്കാ 1:56, 59-63 പ്രകാരം, മറിയം മൂന്നു മാസത്തോളം താമസിച്ചു; എട്ടാം ദിവസമാണ് യോഹന്നാന് പേരിട്ടത്.'
    },
    {
      id: 6,
      dayRef: 'Day 14 • Romans 5:14, 19',
      questionEn: 'In Section 3’s reading from Romans 5, St. Paul calls Adam a "type of the one who was to come." Through what exact contrast to Adam’s disobedience are the many made righteous?',
      questionMl: 'റോമാ അഞ്ചാം അധ്യായത്തിൽ, ആദത്തിന്റെ അനുസരണക്കേടിനു വിപരീതമായി എന്തിലൂടെയാണ് അനേകർ നീതിയുള്ളവരാകുമെന്നു വിശുദ്ധ പൗലോസ് പറയുന്നത്?',
      options: [
        { key: 'A', en: 'Through the observance of the Law given to Moses', ml: 'മോശയ്ക്കു നൽകിയ നിയമം പാലിക്കുന്നതിലൂടെ' },
        { key: 'B', en: 'Through the Temple offerings of the priests', ml: 'ദേവാലയത്തിൽ പുരോഹിതർ അർപ്പിക്കുന്ന ബലികളിലൂടെ' },
        { key: 'C', en: 'Through the obedience of the one man, Jesus Christ', ml: 'യേശുക്രിസ്തു എന്ന ഒരു മനുഷ്യന്റെ അനുസരണത്തിലൂടെ' },
        { key: 'D', en: 'Through the wisdom of the ancient prophets', ml: 'പുരാതന പ്രവാചകന്മാരുടെ ജ്ഞാനത്തിലൂടെ' }
      ],
      correctIndex: 2,
      explainCorrectEn: 'Amen! "Just as through the disobedience of the one man the many were made sinners, so through the obedience of the one the many will be made righteous" (Romans 5:19).',
      explainCorrectMl: 'ആമേൻ! "ഒരു മനുഷ്യന്റെ അനുസരണക്കേടിനാൽ അനേകർ പാപികളായിത്തീർന്നതുപോലെ, ഒരു മനുഷ്യന്റെ അനുസരണത്താൽ അനേകർ നീതിയുള്ളവരാകും" (റോമാ 5:19).',
      explainGentleEn: 'In Romans 5:19, Paul contrasts Adam’s disobedience directly with "the obedience of the one" — Jesus Christ — through which many are made righteous.',
      explainGentleMl: 'റോമാ 5:19-ൽ, "ഒരു മനുഷ്യന്റെ അനുസരണത്താൽ അനേകർ നീതിയുള്ളവരാകും" എന്നാണ് പൗലോസ് പറയുന്നത്.'
    },
    {
      id: 7,
      dayRef: 'Day 15 • Galatians 4:6-7',
      questionEn: 'In Galatians 4:6, because we have been adopted as God’s children, whom did God send into our hearts crying out "Abba, Father!"?',
      questionMl: 'ഗലാത്തിയാ 4:6 പ്രകാരം, നാം ദൈവമക്കളായതുകൊണ്ട് "ആബ്ബാ, പിതാവേ!" എന്നു വിളിക്കുന്ന ആരെയാണ് ദൈവം നമ്മുടെ ഹൃദയത്തിലേക്ക് അയച്ചിരിക്കുന്നത്?',
      options: [
        { key: 'A', en: 'The Spirit of His Son', ml: 'തന്റെ പുത്രന്റെ ആത്മാവിനെ' },
        { key: 'B', en: 'The angel of the covenant', ml: 'ഉടമ്പടിയുടെ ദൂതനെ' },
        { key: 'C', en: 'The voice of the prophets', ml: 'പ്രവാചകന്മാരുടെ സ്വരത്തെ' },
        { key: 'D', en: 'The wisdom of the Mosaic Law', ml: 'മോശയുടെ നിയമത്തിന്റെ ജ്ഞാനത്തെ' }
      ],
      correctIndex: 0,
      explainCorrectEn: 'Joyful truth! God sent "the Spirit of his Son into our hearts, crying out, ‘Abba, Father!’" (Galatians 4:6) — a tender Aramaic word cherished in our Syro-Malabar liturgy!',
      explainCorrectMl: 'സന്തോഷകരമായ സത്യം! "ആബ്ബാ!-പിതാവേ! എന്നു വിളിക്കുന്ന തന്റെ പുത്രന്റെ ആത്മാവിനെ ദൈവം നമ്മുടെ ഹൃദയത്തിലേക്ക് അയച്ചിരിക്കുന്നു" (ഗലാത്തിയാ 4:6)!',
      explainGentleEn: 'In Galatians 4:6, St. Paul writes that God sent "the Spirit of his Son" into our hearts, crying out "Abba, Father!"',
      explainGentleMl: 'ഗലാത്തിയാ 4:6 പ്രകാരം, "ആബ്ബാ, പിതാവേ!" എന്നു വിളിക്കുന്ന "തന്റെ പുത്രന്റെ ആത്മാവിനെ"യാണ് ദൈവം നമ്മുടെ ഹൃദയത്തിലേക്ക് അയച്ചിരിക്കുന്നത്.'
    },
    {
      id: 8,
      dayRef: 'Days 20-21 • Luke 2:6-7',
      questionEn: 'In the Nativity account of Luke 2:6-7, what exact birth-order title does St. Luke apply to Jesus — echoing the Mosaic Law’s consecration of the first male child to the Lord?',
      questionMl: 'ലൂക്കാ 2:6-7-ലെ തിരുപ്പിറവി വിവരണത്തിൽ, മോശയുടെ നിയമപ്രകാരം കർത്താവിനു സമർപ്പിക്കപ്പെടുന്ന ആദ്യജാതനെ സൂചിപ്പിക്കുന്ന ഏതു പേരാണ് സുവിശേഷകൻ ഉണ്ണിയേശുവിനു നൽകുന്നത്?',
      options: [
        { key: 'A', en: 'Her "only-begotten son"', ml: 'അവളുടെ "ഏകജാതൻ"' },
        { key: 'B', en: 'Her "beloved son"', ml: 'അവളുടെ "പ്രിയപുത്രൻ"' },
        { key: 'C', en: 'Her "promised son"', ml: 'അവളുടെ "വാഗ്ദത്തപുത്രൻ"' },
        { key: 'D', en: 'Her "firstborn son"', ml: 'അവളുടെ "കടിഞ്ഞൂൽപുത്രൻ"' }
      ],
      correctIndex: 3,
      explainCorrectEn: 'Theologically sharp! Luke calls Jesus her "firstborn son" (Luke 2:6-7) — the Mosaic covenant title under Exodus 13:2 for the first male child consecrated to God.',
      explainCorrectMl: 'വളരെ നന്നായി! "കടിഞ്ഞൂൽപുത്രൻ" (ലൂക്കാ 2:6-7) — പുറപ്പാട് 13:2 പ്രകാരം കർത്താവിനു സമർപ്പിക്കപ്പെടുന്ന ആദ്യജാതനെ സൂചിപ്പിക്കുന്ന പേരാണിത്!',
      explainGentleEn: 'In Luke 2:6-7, St. Luke calls Jesus her "firstborn son" — a covenant title from Exodus 13:2 designating the first male child consecrated to the Lord.',
      explainGentleMl: 'ലൂക്കാ 2:6-7-ൽ, "കടിഞ്ഞൂൽപുത്രൻ" എന്നാണ് സുവിശേഷകൻ ഉണ്ണിയേശുവിനെ വിളിക്കുന്നത്.'
    },
    {
      id: 9,
      dayRef: 'Day 24 • Matthew 2:4, 11',
      questionEn: 'In Matthew 2, whom did King Herod assemble to ask where the Christ was to be born — and in what exact setting did the Magi actually find the Child with Mary?',
      questionMl: 'മത്തായി രണ്ടാം അധ്യായത്തിൽ, ക്രിസ്തു എവിടെയാണ് ജനിക്കുന്നതെന്നു ചോദിക്കാൻ ഹേറോദേസ് ആരെയാണ് വിളിച്ചുകൂട്ടിയത്? ജ്ഞാനികൾ ഉണ്ണിയേശുവിനെ അമ്മയായ മറിയത്തോടുകൂടി എവിടെവച്ചാണ് കണ്ടത്?',
      options: [
        { key: 'A', en: 'The Roman captains; inside a stable cave', ml: 'റോമൻ സൈന്യാധിപന്മാരെ; ഒരു കാലിത്തൊഴുത്തിൽ' },
        { key: 'B', en: 'The elders of Bethlehem; inside an inn', ml: 'ബേത്‌ലെഹെമിലെ മൂപ്പന്മാരെ; ഒരു സത്രത്തിൽ' },
        { key: 'C', en: 'The chief priests and scribes of the people; inside a house', ml: 'പ്രധാനപുരോഹിതന്മാരെയും നിയമജ്ഞരെയും; ഒരു ഭവനത്തിൽ' },
        { key: 'D', en: 'The Pharisees of Galilee; in the Temple courtyard', ml: 'ഗലീലിയിലെ ഫരിസേയരെ; ദേവാലയാങ്കണത്തിൽ' }
      ],
      correctIndex: 2,
      explainCorrectEn: 'What an eagle-eyed reading! Herod assembled "all the chief priests and scribes of the people" (Matt 2:4), and unlike the shepherds at the manger, the Magi entered "the house" (Matt 2:11) to worship the Child!',
      explainCorrectMl: 'കൊള്ളാം, സൂക്ഷ്മമായി വായിച്ചു! ഹേറോദേസ് പ്രധാനപുരോഹിതന്മാരെയും നിയമജ്ഞരെയും വിളിച്ചുകൂട്ടി (മത്തായി 2:4); ജ്ഞാനികൾ "ഭവനത്തിൽ" പ്രവേശിച്ചാണ് ഉണ്ണിയേശുവിനെ ആരാധിച്ചത് (മത്തായി 2:11)!',
      explainGentleEn: 'A detail many miss! In Matthew 2:4 Herod consulted the chief priests and scribes, and in Matthew 2:11 the Magi entered "the house" (not a stable) to find the Child with Mary.',
      explainGentleMl: 'പലരും ശ്രദ്ധിക്കാതെ പോകുന്ന ഒരു കാര്യം! മത്തായി 2:4-ൽ പ്രധാനപുരോഹിതന്മാരെയും നിയമജ്ഞരെയുമാണ് ഹേറോദേസ് വിളിച്ചുകൂട്ടിയത്; മത്തായി 2:11-ൽ ജ്ഞാനികൾ "ഭവനത്തിൽ" പ്രവേശിച്ചാണ് ശിശുവിനെ കണ്ടത്.'
    },
    {
      id: 10,
      dayRef: 'Day 25 • John 1:6-8, 14',
      questionEn: 'In St. John’s Christmas Day Prologue (John 1:6-14), what clarification is emphasized about John the Baptist — and what twofold fullness is revealed in the Word made flesh?',
      questionMl: 'ക്രിസ്മസ് ദിന വായനയായ യോഹന്നാൻ 1:6-14-ൽ, യോഹന്നാൻ സ്നാപകനെക്കുറിച്ച് പ്രത്യേകം വ്യക്തമാക്കുന്നത് എന്താണ്? മാംസമായ വചനത്തിൽ നിറഞ്ഞിരിക്കുന്ന രണ്ടു കാര്യങ്ങൾ ഏതെല്ലാമാണ്?',
      options: [
        { key: 'A', en: 'He was the morning star of Israel; the Word dwelt among us full of power and judgment', ml: 'അവൻ ഇസ്രായേലിന്റെ പ്രഭാതനക്ഷത്രമായിരുന്നു; ശക്തിയും ന്യായവിധിയും നിറഞ്ഞവൻ' },
        { key: 'B', en: 'He came to testify to the light, not be the light; the Word dwelt full of grace and truth', ml: 'അവൻ വെളിച്ചമായിരുന്നില്ല, വെളിച്ചത്തിനു സാക്ഷ്യം നൽകാൻ വന്നവനാണ്; വചനം കൃപയും സത്യവും നിറഞ്ഞവനായി വസിച്ചു' },
        { key: 'C', en: 'He was the priest of the new temple; the Word dwelt among us full of wisdom and justice', ml: 'അവൻ പുതിയ ദേവാലയത്തിലെ പുരോഹിതനായിരുന്നു; ജ്ഞാനവും നീതിയും നിറഞ്ഞവൻ' },
        { key: 'D', en: 'He was the final prophet of Judah; the Word dwelt among us full of mercy and peace', ml: 'അവൻ യൂദായുടെ അവസാന പ്രവാചകനായിരുന്നു; കരുണയും സമാധാനവും നിറഞ്ഞവൻ' }
      ],
      correctIndex: 1,
      explainCorrectEn: 'Hallelujah! John "was not the light, but came to testify to the light" (John 1:7-8), and the Word became flesh and dwelt among us "full of grace and truth" (John 1:14)!',
      explainCorrectMl: 'ഹല്ലേലൂയാ! യോഹന്നാൻ വെളിച്ചമായിരുന്നില്ല, വെളിച്ചത്തിനു സാക്ഷ്യം നൽകാൻ വന്നവനാണ് (യോഹന്നാൻ 1:7-8); വചനം "കൃപയും സത്യവും നിറഞ്ഞവനായി" നമ്മുടെയിടയിൽ വസിച്ചു (യോഹന്നാൻ 1:14)!',
      explainGentleEn: 'In John 1:7-8, St. John clarifies that John the Baptist was not the light but came to testify to the light — and in 1:14, the Word became flesh full of grace and truth.',
      explainGentleMl: 'യോഹന്നാൻ 1:7-8, 14 ഓർക്കാം: യോഹന്നാൻ വെളിച്ചത്തിനു സാക്ഷ്യം നൽകാൻ വന്നവനാണ്; മാംസമായ വചനം "കൃപയും സത്യവും നിറഞ്ഞവൻ"!'
    }
  ])
});

/**
 * Evaluates a single answer in the Christmas Day Finale Quiz without exposing
 * `correctIndex` in DOM attributes beforehand.
 * Enforces the Christmas Day (Dec 25) unlock gate.
 */
export function checkYaldaQuizAnswer(questionIndex, selectedIndex, now = new Date()) {
  if (!isChristmasQuizUnlocked(now).unlocked) {
    return null;
  }
  const qIdx = Number(questionIndex);
  const sIdx = Number(selectedIndex);
  const q = YALDA_FINALE_QUIZ.questions[qIdx];
  if (!q || !Number.isInteger(sIdx) || sIdx < 0 || sIdx >= q.options.length) {
    return null;
  }
  const isCorrect = sIdx === q.correctIndex;
  return {
    questionIndex: qIdx,
    selectedIndex: sIdx,
    correctIndex: q.correctIndex,
    isCorrect,
    explainEn: isCorrect ? q.explainCorrectEn : q.explainGentleEn,
    explainMl: isCorrect ? q.explainCorrectMl : q.explainGentleMl
  };
}

/**
 * Returns a heartfelt pastoral Christmas message and traditional Syro-Malabar
 * Yalda blessing tailored to the reader's final score.
 */
export function getYaldaFinaleOutcome(score, total = YALDA_FINALE_QUIZ.questions.length) {
  const numTotal = Number(total);
  const safeTotal = Number.isInteger(numTotal) && numTotal >= 1 ? numTotal : YALDA_FINALE_QUIZ.questions.length;
  const numScore = Number(score);
  const safeScore = Number.isFinite(numScore) ? Math.max(0, Math.min(safeTotal, Math.floor(numScore))) : 0;
  const ratio = safeScore / safeTotal;

  let tierBadgeEn = '🕯️ Faithful Seeker of Bethlehem';
  let tierBadgeMl = '🕯️ ബേത്‌ലെഹെമിലെ വിശ്വസ്ത യാത്രികൻ';
  let messageEn =
    'Thank you for walking with such love and openness toward the manger! Every verse you pondered this Season of Subara (Annunciation) is a living seed of grace in your heart. Revisit your favorite passages whenever you wish — Infant Jesus delights in your company!';
  let messageMl =
    'ഇത്രയും സ്നേഹത്തോടെ പുൽത്തൊട്ടിയിലേക്കു നടന്നതിന് ഹൃദയം നിറഞ്ഞ നന്ദി! ഈ മംഗളവാർത്താക്കാലത്ത് നിങ്ങൾ ധ്യാനിച്ച ഓരോ വചനവും ഹൃദയത്തിലെ കൃപയുടെ വിത്താണ്. ഇഷ്ടപ്പെട്ട വചനങ്ങൾ എപ്പോൾ വേണമെങ്കിലും വീണ്ടും വായിക്കൂ — ഉണ്ണിയേശു എന്നും നിങ്ങളോടൊപ്പമുണ്ടാകട്ടെ!';

  if (ratio >= 0.9) {
    tierBadgeEn = '🌟 Star of Bethlehem Pilgrim';
    tierBadgeMl = '🌟 ബേത്‌ലെഹെം നക്ഷത്ര യാത്രികൻ';
    messageEn =
      'Magnificent! Like Mother Mary pondering every word in her heart and the Wise Men following the Star with steadfast joy, you listened to Scripture with extraordinary focus and devotion. May this same radiant light shine through your home all year long!';
    messageMl =
      'അതിമനോഹരം! വചനങ്ങൾ ഹൃദയത്തിൽ സംഗ്രഹിച്ച് ധ്യാനിച്ച പരിശുദ്ധ അമ്മയെപ്പോലെയും നക്ഷത്രത്തെ പിന്തുടർന്ന ജ്ഞാനികളെപ്പോലെയും നിങ്ങൾ തിരുവചനം അത്രയും ശ്രദ്ധയോടെ ഹൃദയത്തിലേറ്റി. ഈ ക്രിസ്മസ് വെളിച്ചം വർഷം മുഴുവൻ നിങ്ങളുടെ വീട്ടിൽ പ്രശോഭിക്കട്ടെ!';
  } else if (ratio >= 0.7) {
    tierBadgeEn = '⭐ Joyful Shepherd of Bethlehem';
    tierBadgeMl = '⭐ ബേത്‌ലെഹെമിലെ സന്തോഷ ഇടയൻ';
    messageEn =
      'Well done, dear friend! Like the shepherds hurrying to Bethlehem with eager hearts, you walked attentively through the prophecies, the Annunciation, and the Nativity. May the angels’ song of peace echo in your family this Christmas!';
    messageMl =
      'വളരെ നന്നായി! ആനന്ദത്തോടെ ബേത്‌ലെഹെമിലേക്ക് ഓടിയെത്തിയ ഇടയന്മാരെപ്പോലെ പ്രവചനങ്ങളിലൂടെയും മംഗളവാർത്തയിലൂടെയും തിരുപ്പിറവിയിലൂടെയും നിങ്ങൾ ശ്രദ്ധയോടെ നടന്നു. മാലാഖമാരുടെ സമാധാനഗീതം ഈ ക്രിസ്മസിൽ നിങ്ങളുടെ കുടുംബത്തിൽ നിറയട്ടെ!';
  }

  return {
    score: safeScore,
    total: safeTotal,
    percent: Math.round(ratio * 100),
    tierBadgeEn,
    tierBadgeMl,
    messageEn,
    messageMl,
    blessingEn:
      '“Glory to God in the highest, and on earth peace and good hope to humankind!” May the Newborn Christ Child — Emmanuel, God with us — bless you, your family, and your home with His abiding Shlama (peace), joy, and grace, in the name of the Father, and of the Son, and of the Holy Spirit. Amen.',
    blessingMl:
      '“അത്യുന്നതങ്ങളിൽ ദൈവത്തിന് സ്തുതി, ഭൂമിയിൽ മനുഷ്യർക്ക് സമാധാനവും പ്രത്യാശയും!” ബേത്‌ലെഹെമിൽ പിറന്ന ഇമ്മാനുവേലായ ഉണ്ണിയേശു നിങ്ങളെയും കുടുംബത്തെയും ഭവനത്തെയും തന്റെ സമാധാനത്താലും സന്തോഷത്താലും കൃപയാലും അനുഗ്രഹിക്കട്ടെ — പിതാവിന്റെയും പുത്രന്റെയും പരിശുദ്ധാത്മാവിന്റെയും നാമത്തിൽ. ആമേൻ.'
  };
}

export function loadYaldaQuizRecord() {
  try {
    const raw = localStorage.getItem(YALDA_QUIZ_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    if (typeof parsed.bestScore !== 'number' || !Number.isFinite(parsed.bestScore)) return null;
    const rawTotal = Number(parsed.totalQuestions);
    const total = Number.isInteger(rawTotal) && rawTotal >= 1 ? rawTotal : YALDA_FINALE_QUIZ.questions.length;
    const bestScore = Math.max(0, Math.min(total, Math.floor(parsed.bestScore)));
    const lastScore = Number.isFinite(Number(parsed.lastScore)) ? Math.max(0, Math.min(total, Math.floor(Number(parsed.lastScore)))) : bestScore;
    const attempts = Number.isFinite(Number(parsed.attempts)) ? Math.max(1, Math.floor(Number(parsed.attempts))) : 1;
    return {
      bestScore,
      lastScore,
      totalQuestions: total,
      attempts,
      completedAt: typeof parsed.completedAt === 'string' ? parsed.completedAt : null
    };
  } catch (_) {
    return null;
  }
}

export function saveYaldaQuizResult(score, total = YALDA_FINALE_QUIZ.questions.length) {
  const rawTotal = Number(total);
  const safeTotal = Number.isInteger(rawTotal) && rawTotal >= 1 ? rawTotal : YALDA_FINALE_QUIZ.questions.length;
  const rawScore = Number(score);
  const safeScore = Number.isFinite(rawScore) ? Math.max(0, Math.min(safeTotal, Math.floor(rawScore))) : 0;
  const prev = loadYaldaQuizRecord();
  const next = {
    bestScore: prev ? Math.max(prev.bestScore, safeScore) : safeScore,
    lastScore: safeScore,
    totalQuestions: safeTotal,
    attempts: prev ? prev.attempts + 1 : 1,
    completedAt: new Date().toISOString()
  };
  try {
    localStorage.setItem(YALDA_QUIZ_STORAGE_KEY, JSON.stringify(next));
    return { saved: true, record: next };
  } catch (_) {
    return { saved: false, record: next };
  }
}
