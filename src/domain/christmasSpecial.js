/**
 * EPHPHATHA CHRISTMAS SPECIAL: "JOURNEY TO BETHLEHEM"
 * Ad-Hoc 25-Day December Bible Reading Plan (December 1 - 25)
 *
 * Feature Flag:
 *   Set CHRISTMAS_SPECIAL_CONFIG.enabled = false after December to restore
 *   the full 365-Day Bible in a Year Sanctuary with zero data loss.
 *
 * Local-Only Persistence:
 *   Completion state is stored strictly on the user's device in localStorage
 *   (no sign-in, no cloud sync, no external tracking).
 */

export const CHRISTMAS_SPECIAL_CONFIG = Object.freeze({
  enabled: false, // Default auto-takeover OFF: Full 365-Day Bible App opens by default; Christmas Special opens on demand via Special Editions
  planId: 'journey-to-bethlehem-25',
  title: 'Journey to Bethlehem',
  titleMl: 'ബേത്‌ലെഹെമിലേക്കുള്ള യാത്ര',
  subtitle: '25-Day Bible Reading Plan • December 1 – 25',
  subtitleMl: '25 ദിവസത്തെ ക്രിസ്മസ് ബൈബിൾ വായന • ഡിസംബർ 1 – 25',
  heroVerse:
    '“And she gave birth to her firstborn son. She wrapped him in swaddling clothes and laid him in a manger, because there was no room for them in the inn.”',
  heroVerseRef: 'Luke 2:7',
  heroVerseMl:
    '“അവള്‍ തന്‍റെ കടിഞ്ഞൂല്‍ പുത്രനെ പ്രസവിച്ചു. അവനെ പിള്ളക്കച്ചകൊണ്ടു പൊതിഞ്ഞ് പുല്‍ത്തൊട്ടിയില്‍ കിടത്തി. കാരണം, സത്രത്തില്‍ അവര്‍ക്ക് സ്ഥലം ലഭിച്ചില്ല.” — ലൂക്കാ 2:6-7',
  storageKey: 'ephphatha_christmas_25_progress_v1'
});

export const CHRISTMAS_OVERRIDE_KEY = 'ephphatha_xmas_override_full';
export const CHRISTMAS_SESSION_KEY = 'ephphatha_xmas_session_active';

export function enterChristmasSpecialSession() {
  try {
    sessionStorage.setItem(CHRISTMAS_SESSION_KEY, '1');
    return true;
  } catch (_) {
    return false;
  }
}

export function exitChristmasSpecialSession() {
  try {
    sessionStorage.removeItem(CHRISTMAS_SESSION_KEY);
    localStorage.removeItem(CHRISTMAS_OVERRIDE_KEY);
    return true;
  } catch (_) {
    return false;
  }
}

export function isChristmasSessionRequested() {
  try {
    return sessionStorage.getItem(CHRISTMAS_SESSION_KEY) === '1';
  } catch (_) {
    return false;
  }
}

export function isFullAppOverrideActive() {
  try {
    return localStorage.getItem(CHRISTMAS_OVERRIDE_KEY) === '1';
  } catch (_) {
    return false;
  }
}

export function setFullAppOverride(unlockFullApp) {
  try {
    if (unlockFullApp) {
      exitChristmasSpecialSession();
      localStorage.setItem(CHRISTMAS_OVERRIDE_KEY, '1');
    } else {
      enterChristmasSpecialSession();
      localStorage.removeItem(CHRISTMAS_OVERRIDE_KEY);
    }
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Checks URL parameters (`?mode=christmas` / `?mode=full` or `#christmas-day-N`) on boot
 * and cleans query parameters from the address bar.
 */
export function syncChristmasModeFromUrl() {
  if (typeof window === 'undefined') return;
  try {
    const params = new URLSearchParams(window.location.search);
    const mode = (params.get('mode') || '').trim().toLowerCase();
    const hash = String(window.location.hash || '');

    if (mode === 'full' || mode === '365' || params.has('ref')) {
      exitChristmasSpecialSession();
      if (CHRISTMAS_SPECIAL_CONFIG.enabled) setFullAppOverride(true);
      if (params.has('mode')) {
        params.delete('mode');
        const nextSearch = params.toString();
        const cleanUrl = window.location.pathname + (nextSearch ? `?${nextSearch}` : '') + (hash.startsWith('#christmas-day-') ? '' : hash);
        window.history.replaceState({}, '', cleanUrl);
      }
    } else if (mode === 'christmas' || mode === '25') {
      enterChristmasSpecialSession();
      params.delete('mode');
      const nextSearch = params.toString();
      const cleanUrl = window.location.pathname + (nextSearch ? `?${nextSearch}` : '') + hash;
      window.history.replaceState({}, '', cleanUrl);
    } else if (/^#christmas-day-\d+$/i.test(hash)) {
      enterChristmasSpecialSession();
    }
  } catch (_) { /* ignore */ }
}

export function isChristmasSpecialActive() {
  if (isChristmasSessionRequested()) return true;
  if (!CHRISTMAS_SPECIAL_CONFIG.enabled) return false;
  return !isFullAppOverrideActive();
}

/**
 * Hidden shortcut to toggle between Christmas 25-Day Mode and Full 365-Day + Bible Mode:
 *  - Tap the Ephphatha emblem (`.brand-emblem`) 7 times within 5 seconds, OR
 *  - Press Ctrl+Shift+E (Windows/Linux) / Cmd+Shift+E (Mac)
 */
export function bindHiddenModeUnlockGesture({ onToggle = null } = {}) {
  if (typeof window === 'undefined') return;
  if (window.__ephphathaHiddenUnlockBound) return;
  window.__ephphathaHiddenUnlockBound = true;

  const REQUIRED_TAPS = 7;
  const WINDOW_MS = 5000;
  let tapTimestamps = [];

  const triggerToggle = () => {
    const currentlyChristmas = isChristmasSpecialActive();
    const nextFull = currentlyChristmas;
    if (nextFull) {
      exitChristmasSpecialSession();
      if (CHRISTMAS_SPECIAL_CONFIG.enabled) setFullAppOverride(true);
    } else {
      enterChristmasSpecialSession();
    }
    if (typeof onToggle === 'function') {
      onToggle(nextFull);
    } else {
      window.location.reload();
    }
  };

  const brandCluster = document.getElementById('btn-brand-home');
  if (brandCluster) {
    brandCluster.addEventListener('click', (e) => {
      const now = Date.now();
      tapTimestamps = tapTimestamps.filter(ts => now - ts <= WINDOW_MS);
      tapTimestamps.push(now);
      if (tapTimestamps.length >= REQUIRED_TAPS) {
        e.preventDefault();
        e.stopPropagation();
        tapTimestamps = [];
        triggerToggle();
      }
    });
  }

  window.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.shiftKey && String(e.key || '').toLowerCase() === 'e') {
      e.preventDefault();
      triggerToggle();
    }
  });
}

export const CHRISTMAS_SECTIONS = Object.freeze([
  {
    id: 'promise',
    order: 1,
    title: 'THE PROMISE & ROOTS OF BETHLEHEM',
    titleMl: 'വാഗ്ദാനവും ബേത്‌ലെഹെമിന്റെ വേരുകളും',
    subtitle: 'Ancient prophecies of the coming Messiah',
    icon: 'star',
    days: [1, 2, 3, 4, 5]
  },
  {
    id: 'preparing',
    order: 2,
    title: 'PREPARING THE WAY',
    titleMl: 'വഴിയൊരുക്കൽ',
    subtitle: 'Angelic announcements, surrender, and songs of joy',
    icon: 'angel',
    days: [6, 7, 8, 9, 10, 11, 12]
  },
  {
    id: 'waiting',
    order: 3,
    title: 'FAITH IN THE WAITING',
    titleMl: 'കാത്തിരിപ്പിലെ വിശ്വാസം',
    subtitle: 'The eternal mystery of Christ coming in the fullness of time',
    icon: 'manger',
    days: [13, 14, 15, 16, 17]
  },
  {
    id: 'road',
    order: 4,
    title: 'THE ROAD TO BETHLEHEM',
    titleMl: 'ബേത്‌ലെഹെമിലേക്കുള്ള പാത',
    subtitle: 'The Nativity, shepherds, Wise Men, and the Word made flesh',
    icon: 'donkey',
    days: [18, 19, 20, 21, 22, 23, 24, 25]
  }
]);

export const CHRISTMAS_25_DAYS = Object.freeze([
  // ── SECTION 1: THE PROMISE & ROOTS OF BETHLEHEM ──────────────────────────
  {
    day: 1,
    dateLabel: 'Dec 1',
    sectionId: 'promise',
    ref: 'Isaiah 7:10-14',
    refMl: 'ഏശയ്യാ 7:10-14',
    title: 'A promised sign',
    titleMl: 'വാഗ്ദാനം ചെയ്യപ്പെട്ട അടയാളം',
    themeWord: 'Emmanuel — God With Us',
    reflectionEn:
      'Centuries before Bethlehem, when fear gripped the house of David, God offered a breathtaking sign: a virgin would conceive and bear a son named Emmanuel—"God is with us." Christmas begins not with our striving to reach heaven, but with God stepping gently into our story.',
    reflectionMl:
      'ബേത്‌ലെഹെമിന് നൂറ്റാണ്ടുകൾക്ക് മുൻപ്, ദാവീദിന്റെ ഭവനത്തെ ഭയം പിടികൂടിയപ്പോൾ ദൈവം ഒരു വലിയ അടയാളം നൽകി: കന്യക ഗർഭം ധരിച്ച് ഒരു പുത്രനെ പ്രസവിക്കും; അവൻ "ദൈവം നമ്മോടുകൂടെ" എന്നർത്ഥമുള്ള ഇമ്മാനുവേൽ എന്നു വിളിക്കപ്പെടും. ദൈവം നമ്മുടെ ചരിത്രത്തിലേക്ക് ഇറങ്ങിവരുന്നതാണ് ക്രിസ്മസിന്റെ തുടക്കം.',
    spiritActionEn:
      'Light a candle this evening and whisper "Emmanuel — God is with us" as you begin this 25-day journey.',
    spiritActionMl:
      'ഇന്ന് വൈകുന്നേരം ഒരു മെഴുകുതിരി കൊളുത്തി "ഇമ്മാനുവേൽ — ദൈവം നമ്മോടുകൂടെ" എന്ന് പ്രാർത്ഥിച്ചുകൊണ്ട് ഈ 25 ദിവസത്തെ യാത്ര ആരംഭിക്കുക.',
    prayerEn:
      'Lord Emmanuel, open our hearts this December to recognize Your quiet presence in our home. Be our light and our peace. Amen.',
    prayerMl:
      'കർത്താവായ ഇമ്മാനുവേലേ, ഈ ഡിസംബറിൽ ഞങ്ങളുടെ ഭവനത്തിൽ അങ്ങയുടെ ശാന്തമായ സാന്നിധ്യം തിരിച്ചറിയാൻ ഹൃദയങ്ങളെ തുറക്കേണമേ. ആമേൻ.'
  },
  {
    day: 2,
    dateLabel: 'Dec 2',
    sectionId: 'promise',
    ref: 'Isaiah 9:2-7',
    refMl: 'ഏശയ്യാ 9:2-7',
    title: 'A Child is born',
    titleMl: 'നമുക്കൊരു ശിശു ജനിച്ചിരിക്കുന്നു',
    themeWord: 'Prince of Peace',
    reflectionEn:
      'The people walking in darkness have seen a great light. God chooses to overthrow despair not with an army, but with a newborn Child—Wonderful Counselor, Mighty God, Everlasting Father, Prince of Peace. His kingdom of peace has no end.',
    reflectionMl:
      'അന്ധകാരത്തിൽ നടന്ന ജനം വലിയൊരു പ്രകാശം കണ്ടു. ഒരു സൈന്യത്താലല്ല, മറിച്ച് വിസ്മയനീയനായ ഉപദേഷ്ടാവും ശക്തനായ ദൈവവും സമാധാനത്തിന്റെ രാജാവുമായ ഒരു ശിശുവിലൂടെയാണ് ദൈവം ഇരുളിനെ ജയിക്കുന്നത്.',
    spiritActionEn:
      'Send a warm message of encouragement or peace to someone walking through a dark or tiring season.',
    spiritActionMl:
      'വിഷമതകളിലൂടെയോ തളർച്ചയിലൂടെയോ കടന്നുപോകുന്ന ഒരാൾക്ക് ഇന്ന് പ്രത്യാശയും സമാധാനവും പകരുന്ന ഒരു സന്ദേശം അയയ്ക്കുക.',
    prayerEn:
      'Prince of Peace, shine Your light into every anxious corner of our lives and let Your kingdom reign in our hearts. Amen.',
    prayerMl:
      'സമാധാനത്തിന്റെ രാജാവേ, ഞങ്ങളുടെ ജീവിതത്തിലെ എല്ലാ ആശങ്കകളിലും അങ്ങയുടെ പ്രകാശം ചൊരിയേണമേ. ആമേൻ.'
  },
  {
    day: 3,
    dateLabel: 'Dec 3',
    sectionId: 'promise',
    ref: 'Isaiah 11:1-10',
    refMl: 'ഏശയ്യാ 11:1-10',
    title: 'The Branch of Jesse',
    titleMl: 'ജെസ്സെയുടെ കുറ്റിയിൽനിന്നുള്ള മുള',
    themeWord: 'Spirit of Wisdom',
    reflectionEn:
      'Out of a cut-down stump—a symbol of brokenness—God raises a tender green shoot. On Him rests the sevenfold Spirit of the Lord: wisdom, understanding, counsel, fortitude, knowledge, piety, and fear of the Lord. Nothing in our lives is too dry for God to bring forth new life.',
    reflectionMl:
      'മുറിക്കപ്പെട്ട കുറ്റിയിൽനിന്ന് ദൈവം പുതിയൊരു മുള കിളിർപ്പിക്കുന്നു. ജ്ഞാനവും ബുദ്ധിയും ആലോചനയും ശക്തിയും ഉള്ള കർത്താവിന്റെ ആത്മാവ് അവനിൽ വസിക്കുന്നു. പുതിയ ജീവൻ നൽകാൻ ദൈവത്തിന് അസാധ്യമായി ഒന്നുമില്ല.',
    spiritActionEn:
      'Before making a decision today, pause for 30 seconds and ask the Holy Spirit for wisdom and gentleness.',
    spiritActionMl:
      'ഇന്ന് ഏതെങ്കിലും തീരുമാനം എടുക്കുന്നതിന് മുൻപ് 30 സെക്കൻഡ് നിശ്ശബ്ദമായി നിന്ന് പരിശുദ്ധാത്മാവിന്റെ ജ്ഞാനത്തിനായി പ്രാർത്ഥിക്കുക.',
    prayerEn:
      'Spirit of the Living God, breathe fresh hope into every weary place in our family and make us instruments of Your gentleness. Amen.',
    prayerMl:
      'ജീവിക്കുന്ന ദൈവത്തിന്റെ ആത്മാവേ, ഞങ്ങളുടെ കുടുംബത്തിലെ തളർന്ന ഇടങ്ങളിൽ പുതിയ പ്രത്യാശ നിറയ്ക്കേണമേ. ആമേൻ.'
  },
  {
    day: 4,
    dateLabel: 'Dec 4',
    sectionId: 'promise',
    ref: 'Micah 5:2-5',
    refMl: 'മീഖാ 5:2-5',
    title: 'The birth in Bethlehem',
    titleMl: 'ബേത്‌ലെഹെമിലെ ജനനം',
    themeWord: 'House of Bread',
    reflectionEn:
      'Bethlehem—"House of Bread"—was tiny and overlooked among the clans of Judah, yet God chose it to be the birthplace of the Eternal Shepherd. God delights in choosing small, humble places and turning them into sanctuaries of His glory.',
    reflectionMl:
      'യൂദാഭവനങ്ങളിൽ ചെറുതായിരുന്ന "അപ്പത്തിന്റെ ഭവനം" എന്നർത്ഥമുള്ള ബേത്‌ലെഹെമിനെയാണ് നിത്യനായ ഇടയന്റെ ജന്മസ്ഥലമായി ദൈവം തിരഞ്ഞെടുത്തത്. എളിമയുള്ള ഇടങ്ങളെയാണ് ദൈവം തന്റെ മഹത്വത്തിന്റെ കൂടാരമാക്കുന്നത്.',
    spiritActionEn:
      'Share a meal or treat with gratitude today, thanking God for the small, quiet blessings in your daily life.',
    spiritActionMl:
      'ഇന്നത്തെ ഭക്ഷണം നന്ദിയോടെ പങ്കുവയ്ക്കുകയും ജീവിതത്തിലെ ചെറിയ അനുഗ്രഹങ്ങൾക്ക് ദൈവത്തിന് നന്ദി പറയുകയും ചെയ്യുക.',
    prayerEn:
      'Good Shepherd born in humble Bethlehem, teach us to treasure humility and to welcome You as our peace. Amen.',
    prayerMl:
      'എളിയ ബേത്‌ലെഹെമിൽ ജനിച്ച നല്ല ഇടയനേ, എളിമയെ സ്നേഹിക്കാനും അങ്ങയെ ഞങ്ങളുടെ സമാധാനമായി സ്വീകരിക്കാനും പഠിപ്പിക്കേണമേ. ആമേൻ.'
  },
  {
    day: 5,
    dateLabel: 'Dec 5',
    sectionId: 'promise',
    ref: 'Jeremiah 23:5-6',
    refMl: 'ജെറെമിയ 23:5-6',
    title: 'The Righteous Branch',
    titleMl: 'നീതിമാനായ ശാഖ',
    themeWord: 'The Lord Our Righteousness',
    reflectionEn:
      'In a world longing for honest leadership and safety, God promises a Righteous King who governs with justice and mercy. His very name is "The Lord Is Our Righteousness"—reminding us that our worth rests not in perfection, but in His grace.',
    reflectionMl:
      'നീതിയും സുരക്ഷിതത്വവും കൊതിക്കുന്ന ലോകത്തിന് ദൈവം നീതിമാനായ ഒരു രാജാവിനെ വാഗ്ദാനം ചെയ്യുന്നു. "കർത്താവ് നമ്മുടെ നീതി" എന്ന അവന്റെ നാമം, നമ്മുടെ യോഗ്യത അവിടുത്തെ കൃപയിലാണെന്ന് നമ്മെ ഓർമ്മിപ്പിക്കുന്നു.',
    spiritActionEn:
      'Practice one quiet act of fairness, honesty, or generosity today without expecting anyone to notice.',
    spiritActionMl:
      'ആരും ശ്രദ്ധിക്കണമെന്ന് പ്രതീക്ഷിക്കാതെ, ഇന്ന് നീതിയുടെയോ ഉദാരതയുടെയോ ഒരു ചെറിയ പ്രവൃത്തി നിശ്ശബ്ദമായി ചെയ്യുക.',
    prayerEn:
      'Righteous King, clothe us in Your mercy and help us walk in truth, kindness, and justice today. Amen.',
    prayerMl:
      'നീതിമാനായ രാജാവേ, അങ്ങയുടെ കരുണയാൽ ഞങ്ങളെ അണിയിക്കുകയും സത്യത്തിലും ദയയിലും നടക്കാൻ സഹായിക്കുകയും ചെയ്യേണമേ. ആമേൻ.'
  },

  // ── SECTION 2: PREPARING THE WAY ─────────────────────────────────────────
  {
    day: 6,
    dateLabel: 'Dec 6',
    sectionId: 'preparing',
    ref: 'Luke 1:5-25',
    refMl: 'ലൂക്കാ 1:5-25',
    title: 'John the Baptist foretold',
    titleMl: 'യോഹന്നാൻ സ്നാപകന്റെ ജനനവിളംബരം',
    themeWord: 'Heard Prayers',
    reflectionEn:
      'Zechariah and Elizabeth prayed faithfully for decades, even when hope seemed past its season. At the altar of incense, Gabriel declared: "Your prayer has been heard." God never forgets a faithful prayer; His timing is always filled with wonder.',
    reflectionMl:
      'സഖറിയായും എലിസബത്തും വർഷങ്ങളോളം വിശ്വസ്തതയോടെ പ്രാർത്ഥിച്ചു. ധൂപപീഠത്തിനരികെ ഗബ്രിയേൽ ദൂതൻ പറഞ്ഞു: "നിന്റെ പ്രാർത്ഥന കേൾക്കപ്പെട്ടിരിക്കുന്നു." ദൈവം ഒരു പ്രാർത്ഥനയും മറക്കുന്നില്ല; അവിടുത്തെ സമയം അത്ഭുതങ്ങൾ നിറഞ്ഞതാണ്.',
    spiritActionEn:
      'Bring one long-held prayer back to God today with renewed trust, and pray for someone waiting on an answer.',
    spiritActionMl:
      'ഏറെ നാളായി ഹൃദയത്തിലുള്ള ഒരു പ്രാർത്ഥന പുതിയ വിശ്വാസത്തോടെ ഇന്ന് ദൈവത്തിന് സമർപ്പിക്കുക.',
    prayerEn:
      'Faithful Father, strengthen our trust when answers seem delayed, and prepare our hearts to welcome Your surprises. Amen.',
    prayerMl:
      'വിശ്വസ്തനായ പിതാവേ, കാത്തിരിപ്പിന്റെ നിമിഷങ്ങളിൽ ഞങ്ങളുടെ വിശ്വാസം ബലപ്പെടുത്തേണമേ. ആമേൻ.'
  },
  {
    day: 7,
    dateLabel: 'Dec 7',
    sectionId: 'preparing',
    ref: 'Luke 1:26-38',
    refMl: 'ലൂക്കാ 1:26-38',
    title: 'An angel visits Mary',
    titleMl: 'മംഗളവാർത്ത',
    themeWord: 'Fiat — Let It Be Done',
    reflectionEn:
      'In quiet Nazareth, Mary hears the greatest invitation in history and responds with luminous courage: "Let it be to me according to your word." Nothing is impossible with God when a humble heart says "Yes."',
    reflectionMl:
      'ശാന്തമായ നസറത്തിൽ വച്ച് മറിയം ചരിത്രത്തിലെ ഏറ്റവും വലിയ വിളി കേൾക്കുകയും ധൈര്യത്തോടെ "നിന്റെ വാക്കുപോലെ എന്നിൽ ഭവിക്കട്ടെ" എന്ന് ഉത്തരം നൽകുകയും ചെയ്തു. എളിയ ഹൃദയം "ആമേൻ" പറയുമ്പോൾ ദൈവത്തിന് അസാധ്യമായി ഒന്നുമില്ല.',
    spiritActionEn:
      'Whisper Mary’s "Yes" today whenever an unexpected interruption or duty asks for your love and patience.',
    spiritActionMl:
      'ഇന്ന് അപ്രതീക്ഷിതമായ ഉത്തരവാദിത്തങ്ങൾ വരുമ്പോൾ ക്ഷമയോടും സ്നേഹത്തോടും കൂടി മറിയത്തിന്റെ "അതെ" ഹൃദയത്തിൽ ഉരുവിടുക.',
    prayerEn:
      'Lord, give us Mary’s courageous surrender. May Your word take flesh in our daily love and service. Amen.',
    prayerMl:
      'കർത്താവേ, മറിയത്തിന്റെ ധൈര്യപൂർണ്ണമായ സമർപ്പണം ഞങ്ങൾക്കും നൽകേണമേ. അങ്ങയുടെ വചനം ഞങ്ങളുടെ ജീവിതത്തിൽ നിറയട്ടെ. ആമേൻ.'
  },
  {
    day: 8,
    dateLabel: 'Dec 8',
    sectionId: 'preparing',
    ref: 'Matthew 1:18-25',
    refMl: 'മത്തായി 1:18-25',
    title: 'An angel visits Joseph',
    titleMl: 'ദൂതൻ ജോസഫിന് പ്രത്യക്ഷപ്പെടുന്നു',
    themeWord: 'Silent Obedience',
    reflectionEn:
      'Joseph is a man of deep tenderness and quiet strength. When plans shatter and confusion weighs heavy, he listens to God’s voice in a dream and wakes up to obey immediately—protecting Mary and naming the Child Jesus, "The Lord saves."',
    reflectionMl:
      'ജോസഫ് കരുണയുടെയും നിശ്ശബ്ദ ശക്തിയുടെയും മനുഷ്യനാണ്. സ്വപ്നത്തിലൂടെ ദൈവസ്വരം കേട്ടപ്പോൾ മടികൂടാതെ ഉണർന്ന് അനുസരിച്ച്, മറിയത്തെ സംരക്ഷിക്കുകയും ശിശുവിന് "രക്ഷകൻ" എന്നർത്ഥമുള്ള യേശു എന്ന് പേരിടുകയും ചെയ്തു.',
    spiritActionEn:
      'Honor someone who serves your family quietly behind the scenes—thank them warmly today.',
    spiritActionMl:
      'നിങ്ങളുടെ കുടുംബത്തിനായി നിശ്ശബ്ദമായി കഷ്ടപ്പെടുന്ന ഒരാൾക്ക് ഇന്ന് ഹൃദയം നിറഞ്ഞ നന്ദി പറയുക.',
    prayerEn:
      'God of St. Joseph, grant us quiet courage to protect those entrusted to us and to obey Your gentle guidance. Amen.',
    prayerMl:
      'വിശുദ്ധ ജോസഫിന്റെ ദൈവമേ, ഞങ്ങളെ ഏൽപ്പിച്ചിരിക്കുന്നവരെ സ്നേഹത്തോടെ സംരക്ഷിക്കാൻ നിശ്ശബ്ദമായ ധൈര്യം നൽകേണമേ. ആമേൻ.'
  },
  {
    day: 9,
    dateLabel: 'Dec 9',
    sectionId: 'preparing',
    ref: 'Luke 1:39-45',
    refMl: 'ലൂക്കാ 1:39-45',
    title: 'Mary visits Elizabeth',
    titleMl: 'മറിയം എലിസബത്തിനെ സന്ദർശിക്കുന്നു',
    themeWord: 'Joyful Visitation',
    reflectionEn:
      'Carrying Christ within her, Mary immediately hurries into the hill country to serve her elderly kinswoman. At the sound of her greeting, the unborn John leaps for joy. Whenever we carry Jesus to others, even a simple greeting becomes a blessing.',
    reflectionMl:
      'യേശുവിനെ ഉദരത്തിൽ വഹിച്ചുകൊണ്ട് മറിയം തിടുക്കത്തിൽ എലിസബത്തിനെ ശുശ്രൂഷിക്കാൻ പുറപ്പെട്ടു. മറിയത്തിന്റെ അഭിവാദനം കേട്ടപ്പോൾ ശിശു ആനന്ദത്താൽ കുതിച്ചുചാടി. യേശുവിനെ മറ്റുള്ളവരിലേക്ക് എത്തിക്കുമ്പോൾ നമ്മുടെ സാന്നിധ്യം തന്നെ അനുഗ്രഹമാകുന്നു.',
    spiritActionEn:
      'Call or visit an elder, relative, or neighbor today purely to bring warmth, listening, and joy.',
    spiritActionMl:
      'ഇന്ന് ഒരു മുതിർന്ന അംഗത്തെയോ ബന്ധുവിനെയോ അയൽവാസിയെയോ വിളിച്ച് സ്നേഹത്തോടെ സംസാരിക്കുകയും സന്തോഷം പങ്കുവയ്ക്കുകയും ചെയ്യുക.',
    prayerEn:
      'Lord Jesus, make our visits, calls, and greetings carriers of Your Holy Spirit and joy to everyone we meet. Amen.',
    prayerMl:
      'കർത്താവായ യേശുവേ, ഞങ്ങളുടെ സന്ദർശനങ്ങളും സംസാരവും മറ്റുള്ളവർക്ക് പരിശുദ്ധാത്മാവിന്റെ സന്തോഷം പകരുന്നതാകട്ടെ. ആമേൻ.'
  },
  {
    day: 10,
    dateLabel: 'Dec 10',
    sectionId: 'preparing',
    ref: 'Luke 1:46-56',
    refMl: 'ലൂക്കാ 1:46-56',
    title: "Mary's joyful song",
    titleMl: 'മറിയത്തിന്റെ സ്തോത്രഗീതം',
    themeWord: 'Magnificat — Gratitude',
    reflectionEn:
      '"My soul magnifies the Lord, and my spirit rejoices in God my Savior!" Mary’s Magnificat is the song of a heart that sees God’s mercy lifting up the lowly and filling the hungry with good things. Gratitude turns our ordinary days into worship.',
    reflectionMl:
      '"എന്റെ ആത്മാവ് കർത്താവിനെ മഹത്വപ്പെടുത്തുന്നു; എന്റെ ചിത്തം എന്റെ രക്ഷകനായ ദൈവത്തിൽ ആനന്ദിക്കുന്നു!" എളിയവരെ ഉയർത്തുന്ന ദൈവകരുണയെക്കുറിച്ചുള്ള മറിയത്തിന്റെ കൃതജ്ഞതാഗീതം നമ്മുടെ ഓരോ ദിവസത്തെയും ആരാധനയാക്കി മാറ്റുന്നു.',
    spiritActionEn:
      'Name three specific blessings from this year aloud with your family or in quiet prayer tonight.',
    spiritActionMl:
      'ഈ വർഷം ദൈവം നൽകിയ മൂന്ന് അനുഗ്രഹങ്ങൾ ഇന്ന് കുടുംബത്തോടൊപ്പമോ പ്രാർത്ഥനയിലോ നന്ദിയോടെ ഓർമ്മിക്കുക.',
    prayerEn:
      'Merciful God, my soul magnifies You for the great things You have done. Fill our home with a spirit of joyful praise. Amen.',
    prayerMl:
      'കരുണയുള്ള ദൈവമേ, അങ്ങ് ഞങ്ങൾക്ക് ചെയ്ത വലിയ കാര്യങ്ങൾക്കായി എന്റെ ആത്മാവ് അങ്ങയെ മഹത്വപ്പെടുത്തുന്നു. ആമേൻ.'
  },
  {
    day: 11,
    dateLabel: 'Dec 11',
    sectionId: 'preparing',
    ref: 'Luke 1:57-66',
    refMl: 'ലൂക്കാ 1:57-66',
    title: 'The birth of John',
    titleMl: 'യോഹന്നാൻ സ്നാപകന്റെ ജനനം',
    themeWord: 'God Is Gracious',
    reflectionEn:
      'When Zechariah writes "His name is John"—meaning "The Lord is gracious"—his tongue is loosed and his first words are praise. Obedience opens our lips to testify to God’s mercy before neighbors and friends.',
    reflectionMl:
      '"അവന്റെ പേര് യോഹന്നാൻ" (ദൈവം കൃപാലുവാണ്) എന്ന് സഖറിയാ എഴുതിയ നിമിഷം അവന്റെ നാവ് തുറക്കപ്പെടുകയും അവൻ ദൈവത്തെ സ്തുതിക്കുകയും ചെയ്തു. ദൈവത്തോടുള്ള അനുസരണം നമ്മുടെ ജീവിതത്തെ സ്തുതിയുടെ സാക്ഷ്യമാക്കുന്നു.',
    spiritActionEn:
      'Speak only words of grace, kindness, and encouragement throughout today—fasting from complaints.',
    spiritActionMl:
      'ഇന്ന് പരാതികൾ ഒഴിവാക്കി, കൃപയും ദയയും പ്രോത്സാഹനവും നിറഞ്ഞ വാക്കുകൾ മാത്രം സംസാരിക്കാൻ ശ്രമിക്കുക.',
    prayerEn:
      'Gracious Lord, open our lips to praise You and let our words today bring healing and joy to others. Amen.',
    prayerMl:
      'കൃപാലുവായ കർത്താവേ, അങ്ങയെ സ്തുതിക്കാൻ ഞങ്ങളുടെ അധരങ്ങളെ തുറക്കേണമേ; ഞങ്ങളുടെ വാക്കുകൾ മറ്റുള്ളവർക്ക് ആശ്വാസമാകട്ടെ. ആമേൻ.'
  },
  {
    day: 12,
    dateLabel: 'Dec 12',
    sectionId: 'preparing',
    ref: 'Luke 1:67-80',
    refMl: 'ലൂക്കാ 1:67-80',
    title: "Zechariah's prophecy",
    titleMl: 'സഖറിയായുടെ പ്രവചനഗീതം',
    themeWord: 'Dawn From On High',
    reflectionEn:
      'Zechariah’s Benedictus celebrates the "tender mercy of our God, whereby the sunrise shall visit us from on high" to guide our feet into the way of peace. Even in winter’s longest nights, dawn is already breaking.',
    reflectionMl:
      '"നമ്മുടെ ദൈവത്തിന്റെ ആർദ്രകരുണയാൽ ഉയരത്തിൽനിന്നുള്ള ഉദയസൂര്യൻ നമ്മെ സന്ദർശിക്കും; നമ്മുടെ പാദങ്ങളെ സമാധാനത്തിന്റെ മാർഗ്ഗത്തിലേക്ക് നയിക്കും." ഏറ്റവും ഇരുണ്ട രാത്രിയിലും പ്രഭാതം ഉദിച്ചുകൊണ്ടിരിക്കുകയാണ്.',
    spiritActionEn:
      'Pray for peace in our world and take one gentle step toward reconciliation or forgiveness in a relationship.',
    spiritActionMl:
      'ലോകസമാധാനത്തിനായി പ്രാർത്ഥിക്കുകയും ഒരു ബന്ധത്തിൽ ക്ഷമയുടെയോ അനുരഞ്ജനത്തിന്റെയോ ഒരു ചെറിയ ചുവടുവയ്പ് നടത്തുകയും ചെയ്യുക.',
    prayerEn:
      'Tender and Merciful God, let the Dawn from on high shine upon us and guide our feet into the way of peace. Amen.',
    prayerMl:
      'ആർദ്രകരുണയുള്ള ദൈവമേ, ഉയരത്തിൽനിന്നുള്ള പ്രകാശം ഞങ്ങളിൽ ഉദിക്കുകയും ഞങ്ങളെ സമാധാനത്തിന്റെ പാതയിൽ നയിക്കുകയും ചെയ്യേണമേ. ആമേൻ.'
  },

  // ── SECTION 3: FAITH IN THE WAITING ──────────────────────────────────────
  {
    day: 13,
    dateLabel: 'Dec 13',
    sectionId: 'waiting',
    ref: 'Romans 1:1-6',
    refMl: 'റോമാ 1:1-6',
    title: 'The Promised Good News',
    titleMl: 'വാഗ്ദാനം ചെയ്യപ്പെട്ട സുവിശേഷം',
    themeWord: 'Called to Belong to Christ',
    reflectionEn:
      'Paul opens his letter to Rome with the heart of Christmas: the Good News promised through the prophets is not an idea, but a Person—Jesus Christ, born of David’s line and declared Son of God. And through Him, you are "called to belong to Jesus Christ."',
    reflectionMl:
      'പ്രവാചകന്മാരിലൂടെ വാഗ്ദാനം ചെയ്യപ്പെട്ട സുവിശേഷം ഒരു ആശയമല്ല, മറിച്ച് ഒരു വ്യക്തിയാണ്—ദാവീദിന്റെ വംശത്തിൽ ജനിച്ച യേശുക്രിസ്തു. അവനിലൂടെ നാം ഓരോരുത്തരും "യേശുക്രിസ്തുവിന്റെ സ്വന്തമാകാൻ വിളിക്കപ്പെട്ടിരിക്കുന്നു."',
    spiritActionEn:
      'Remind yourself and someone in your family today: "We belong to Jesus Christ—we are never alone."',
    spiritActionMl:
      'നാം യേശുക്രിസ്തുവിന്റെ സ്വന്തമാണെന്നും ഒരിക്കലും തനിച്ചല്ലെന്നും ഇന്ന് സ്വയം ഓർമ്മിപ്പിക്കുകയും കുടുംബാംഗങ്ങളോടും പറയുകയും ചെയ്യുക.',
    prayerEn:
      'Father, thank You for the Good News of Your Son. Anchor our identity in belonging to Jesus Christ forever. Amen.',
    prayerMl:
      'പിതാവേ, അങ്ങയുടെ പുത്രനെക്കുറിച്ചുള്ള സുവിശേഷത്തിന് നന്ദി. യേശുക്രിസ്തുവിന്റെ സ്വന്തമായി ജീവിക്കാൻ ഞങ്ങളെ ഉറപ്പിക്കേണമേ. ആമേൻ.'
  },
  {
    day: 14,
    dateLabel: 'Dec 14',
    sectionId: 'waiting',
    ref: 'Romans 5:12-21',
    refMl: 'റോമാ 5:12-21',
    title: 'Christ brings life',
    titleMl: 'ക്രിസ്തു ജീവൻ നൽകുന്നു',
    themeWord: 'Abundant Grace',
    reflectionEn:
      'Where sin and brokenness entered through one man, overflowing grace and eternal life poured into the world through the New Adam, Jesus Christ. Christmas is the birthday of grace—stronger than every failure and deeper than every sorrow.',
    reflectionMl:
      'ഒരു മനുഷ്യനിലൂടെ പാപവും തകർച്ചയും കടന്നുവന്നിടത്ത്, പുതിയ ആദമായ യേശുക്രിസ്തുവിലൂടെ സമൃദ്ധമായ കൃപയും നിത്യജീവനും ലോകത്തിലേക്ക് ഒഴുകിയെത്തി. എല്ലാ പരാജയങ്ങളെക്കാളും വലിയ കൃപയുടെ പിറന്നാളാണ് ക്രിസ്മസ്.',
    spiritActionEn:
      'Let go of one past regret today, entrusting it completely to the overflowing mercy of Christ.',
    spiritActionMl:
      'പഴയ ഒരു കുറ്റബോധമോ ഖേദമോ ഇന്ന് ക്രിസ്തുവിന്റെ അനന്തമായ കരുണയ്ക്ക് പൂർണ്ണമായി സമർപ്പിച്ച് മനസ്സ് സ്വതന്ത്രമാക്കുക.',
    prayerEn:
      'Lord Jesus, where weakness abounds in us, let Your grace abound all the more. Thank You for bringing us new life. Amen.',
    prayerMl:
      'കർത്താവായ യേശുവേ, ഞങ്ങളുടെ ബലഹീനതകളിൽ അങ്ങയുടെ കൃപ സമൃദ്ധമായി വർഷിക്കേണമേ. പുതിയ ജീവൻ നൽകിയതിന് നന്ദി. ആമേൻ.'
  },
  {
    day: 15,
    dateLabel: 'Dec 15',
    sectionId: 'waiting',
    ref: 'Galatians 4:4-7',
    refMl: 'ഗലാത്തിയാ 4:4-7',
    title: 'Just the right time',
    titleMl: 'കാലസമ്പൂർണ്ണതയിൽ',
    themeWord: 'Abba, Father',
    reflectionEn:
      '"When the fullness of time had come, God sent forth his Son, born of woman..." Why? So that we might be adopted as God’s beloved sons and daughters, crying out "Abba! Father!" Christmas makes us family with God forever.',
    reflectionMl:
      '"കാലസമ്പൂർണ്ണത വന്നപ്പോൾ ദൈവം തന്റെ പുത്രനെ സ്ത്രീയിൽനിന്ന് ജാതനായി അയച്ചു." നാം ദൈവത്തിന്റെ മക്കളാകാനും "ആബ്ബാ, പിതാവേ" എന്ന് വിളിക്കാനും വേണ്ടിയാണ് ക്രിസ്തു വന്നത്. ക്രിസ്മസ് നമ്മെ ദൈവകുടുംബത്തിന്റെ ഭാഗമാക്കുന്നു.',
    spiritActionEn:
      'Spend two quiet minutes simply sitting with God as a beloved child—no rush, just calling Him "Abba, Father."',
    spiritActionMl:
      'തിരക്കുകളെല്ലാം മാറ്റിവച്ച്, ദൈവത്തിന്റെ പ്രിയപ്പെട്ട മകൻ/മകൾ എന്ന നിലയിൽ "ആബ്ബാ, പിതാവേ" എന്ന് വിളിച്ച് രണ്ട് മിനിറ്റ് ശാന്തമായി പ്രാർത്ഥിക്കുക.',
    prayerEn:
      'Abba, Father, thank You for sending Your Son at just the right time and welcoming us as Your beloved children. Amen.',
    prayerMl:
      'ആബ്ബാ, പിതാവേ, കാലസമ്പൂർണ്ണതയിൽ അങ്ങയുടെ പുത്രനെ അയച്ച് ഞങ്ങളെ അങ്ങയുടെ മക്കളാക്കിയതിന് ഹൃദയം നിറഞ്ഞ നന്ദി. ആമേൻ.'
  },
  {
    day: 16,
    dateLabel: 'Dec 16',
    sectionId: 'waiting',
    ref: 'Philippians 2:5-11',
    refMl: 'ഫിലിപ്പി 2:5-11',
    title: 'Jesus became like us',
    titleMl: 'യേശു നമ്മെപ്പോലെയായി',
    themeWord: 'Humble Love',
    reflectionEn:
      'The King of the Universe did not cling to His heavenly majesty; He emptied Himself, taking the form of a servant and being born in human likeness. True greatness in God’s kingdom always looks like humble, self-giving love.',
    reflectionMl:
      'പ്രപഞ്ചത്തിന്റെ രാജാവ് തന്റെ സ്വർഗ്ഗീയ മഹത്വം മുറുകെപ്പിടിക്കാതെ സ്വയം ശൂന്യനാക്കി ദാസന്റെ രൂപം സ്വീകരിച്ച് മനുഷ്യനായി പിറന്നു. എളിമയുള്ളതും സ്വയം നൽകുന്നതുമായ സ്നേഹമാണ് ദൈവരാജ്യത്തിലെ യഥാർത്ഥ മഹത്വം.',
    spiritActionEn:
      'Choose the humblest chore or act of service in your home today and do it with a joyful smile.',
    spiritActionMl:
      'വീട്ടിലെ ഏറ്റവും എളിയ ഒരു ജോലി ഇന്ന് പുഞ്ചിരിയോടും സ്നേഹത്തോടും കൂടി സ്വയം ഏറ്റെടുത്ത് ചെയ്യുക.',
    prayerEn:
      'Humble Savior, shape our minds to be like Yours—quick to serve, gentle in spirit, and generous in love. Amen.',
    prayerMl:
      'വിനീതനായ രക്ഷകാ, അങ്ങയുടെ അതേ മനോഭാവം ഞങ്ങളിലും ഉളവാക്കേണമേ—സേവിക്കാനും സ്നേഹിക്കാനും ഞങ്ങളെ പഠിപ്പിക്കേണമേ. ആമേൻ.'
  },
  {
    day: 17,
    dateLabel: 'Dec 17',
    sectionId: 'waiting',
    ref: 'Genesis 3:15; 12:1-3',
    refMl: 'ഉൽപത്തി 3:15; 12:1-3',
    title: "God's long-ago promise",
    titleMl: 'ദൈവത്തിന്റെ പുരാതന വാഗ്ദാനം',
    themeWord: 'Blessed to Bless',
    reflectionEn:
      'From the very dawn of Genesis—the first promise in Eden and the covenant with Abraham—God promised that through one Offspring all families of the earth would be blessed. Christmas is the grand fulfillment of God’s unbroken faithfulness.',
    reflectionMl:
      'ഏദനിലെ ആദ്യ വാഗ്ദാനം മുതൽ അബ്രാഹമുമായുള്ള ഉടമ്പടി വരെ, ഒരു സന്തതിയിലൂടെ ഭൂമിയിലെ സകല കുടുംബങ്ങളും അനുഗ്രഹിക്കപ്പെടുമെന്ന് ദൈവം അരുൾചെയ്തു. ദൈവത്തിന്റെ അചഞ്ചലമായ വിശ്വസ്തതയുടെ പൂർത്തീകരണമാണ് ക്രിസ്മസ്.',
    spiritActionEn:
      'Pray by name for families around the world who need comfort, shelter, or hope this Christmas season.',
    spiritActionMl:
      'ഈ ക്രിസ്മസ് കാലത്ത് ആശ്വാസവും അഭയവും പ്രത്യാശയും ആവശ്യമുള്ള ലോകമെമ്പാടുമുള്ള കുടുംബങ്ങൾക്കായി പ്രാർത്ഥിക്കുക.',
    prayerEn:
      'Eternal Covenant-Keeper, thank You for keeping every promise from Genesis to Bethlehem. Make our family a blessing to others. Amen.',
    prayerMl:
      'വാഗ്ദാനങ്ങൾ പാലിക്കുന്ന നിത്യദൈവമേ, ഉൽപത്തി മുതൽ ബേത്‌ലെഹെം വരെ അങ്ങ് കാണിച്ച വിശ്വസ്തതയ്ക്ക് നന്ദി. ഞങ്ങളുടെ കുടുംബം മറ്റുള്ളവർക്ക് അനുഗ്രഹമാകട്ടെ. ആമേൻ.'
  },

  // ── SECTION 4: THE ROAD TO BETHLEHEM ─────────────────────────────────────
  {
    day: 18,
    dateLabel: 'Dec 18',
    sectionId: 'road',
    ref: 'Luke 2:1-3',
    refMl: 'ലൂക്കാ 2:1-3',
    title: "The Roman Emperor's order",
    titleMl: 'റോമൻ ചക്രവർത്തിയുടെ കല്പന',
    themeWord: 'Divine Providence',
    reflectionEn:
      'Caesar Augustus thought he was simply counting subjects across his empire, yet God was quietly weaving even an emperor’s decree to fulfill Micah’s prophecy in Bethlehem. Even when world events feel uncertain, God’s hand holds history.',
    reflectionMl:
      'അഗസ്റ്റസ് സീസർ തന്റെ സാമ്രാജ്യത്തിൽ കാനേഷുമാരിക്ക് ഉത്തരവിട്ടപ്പോൾ, മീഖായുടെ പ്രവചനം ബേത്‌ലെഹെമിൽ നിറവേറ്റാൻ ദൈവം ആ കല്പനയെപ്പോലും ഉപയോഗിച്ചു. ലോകസംഭവങ്ങൾ അനിശ്ചിതമായി തോന്നുമ്പോഴും ചരിത്രം ദൈവത്തിന്റെ കരങ്ങളിലാണ്.',
    spiritActionEn:
      'Release one worry about the future into God’s providence today, trusting He is at work behind the scenes.',
    spiritActionMl:
      'ഭാവിയെക്കുറിച്ചുള്ള ഒരു ആശങ്ക ഇന്ന് ദൈവപരിപാലനയ്ക്ക് പൂർണ്ണമായി സമർപ്പിച്ച് സമാധാനം നേടുക.',
    prayerEn:
      'Sovereign Lord, we trust Your loving providence over our lives, our families, and our world. Amen.',
    prayerMl:
      'സർവ്വശക്തനായ കർത്താവേ, ഞങ്ങളുടെ ജീവിതത്തിലും കുടുംബത്തിലും ലോകത്തിലും അങ്ങയുടെ സ്നേഹപൂർണ്ണമായ പരിപാലനയിൽ ഞങ്ങൾ ആശ്രയിക്കുന്നു. ആമേൻ.'
  },
  {
    day: 19,
    dateLabel: 'Dec 19',
    sectionId: 'road',
    ref: 'Luke 2:4-5',
    refMl: 'ലൂക്കാ 2:4-5',
    title: "Mary & Joseph's long journey",
    titleMl: 'മറിയത്തിന്റെയും ജോസഫിന്റെയും നീണ്ട യാത്ര',
    themeWord: 'Faithful Steps',
    reflectionEn:
      'Nearly ninety dusty, hilly miles from Nazareth to Bethlehem—taken in quiet faithfulness by Joseph and expectant Mary. God often walks with us not in comfort and ease, but step by step on long, tiring roads.',
    reflectionMl:
      'നസറത്തിൽനിന്ന് ബേത്‌ലെഹെമിലേക്കുള്ള ഏകദേശം തൊണ്ണൂറ് മൈൽ നീളുന്ന കഠിനമായ യാത്ര മറിയവും ജോസഫും വിശ്വസ്തതയോടെ നടന്നു. സുഖസൗകര്യങ്ങളിലല്ല, മറിച്ച് ജീവിതത്തിന്റെ കഠിനമായ പാതകളിലാണ് ദൈവം നമ്മോടൊപ്പം നടക്കുന്നത്.',
    spiritActionEn:
      'Take a peaceful walk or quiet moment today and thank God for walking beside you through this year’s miles.',
    spiritActionMl:
      'ഇന്ന് അല്പനേരം ശാന്തമായി നടക്കുകയോ ഇരിക്കുകയോ ചെയ്തുകൊണ്ട്, ഈ വർഷത്തെ യാത്രകളിൽ കൂടെനടന്ന ദൈവത്തിന് നന്ദി പറയുക.',
    prayerEn:
      'Companion of the road, walk with us when the journey feels long and strengthen our love for one another. Amen.',
    prayerMl:
      'യാത്രയിലെ സഹയാത്രികനായ കർത്താവേ, വഴികൾ നീളുമ്പോൾ ഞങ്ങളോടൊപ്പം നടക്കുകയും പരസ്പരസ്നേഹം വർദ്ധിപ്പിക്കുകയും ചെയ്യേണമേ. ആമേൻ.'
  },
  {
    day: 20,
    dateLabel: 'Dec 20',
    sectionId: 'road',
    ref: 'Luke 2:6',
    refMl: 'ലൂക്കാ 2:6',
    title: 'Arriving in Bethlehem',
    titleMl: 'ബേത്‌ലെഹെമിൽ എത്തിച്ചേരുന്നു',
    themeWord: 'Sacred Expectation',
    reflectionEn:
      '"While they were there, the time came for her to give birth." One quiet sentence holds the breathless hinge of human history. Heaven is inches away from earth. Slow down today and sense the sacred hush of Christ’s nearness.',
    reflectionMl:
      '"അവർ അവിടെ ആയിരിക്കുമ്പോൾ അവൾക്ക് പ്രസവസമയമായി." മനുഷ്യചരിത്രത്തിലെ ഏറ്റവും വലിയ നിമിഷം ഒരു ലളിതമായ വാക്യത്തിൽ ഒളിഞ്ഞിരിക്കുന്നു. സ്വർഗ്ഗം ഭൂമിയെ തൊടുന്ന ആ നിമിഷത്തിന്റെ വിശുദ്ധ നിശ്ശബ്ദത ഇന്ന് അനുഭവിക്കുക.',
    spiritActionEn:
      'Unplug from screens for 15 minutes tonight to enjoy quiet stillness, a Christmas hymn, or family conversation.',
    spiritActionMl:
      'ഇന്ന് രാത്രി 15 മിനിറ്റ് ഫോണും സ്ക്രീനുകളും മാറ്റിവച്ച് ഒരു ക്രിസ്മസ് ഗീതം കേൾക്കുകയോ കുടുംബത്തോടൊപ്പം ശാന്തമായി സമയം ചെലവഴിക്കുകയോ ചെയ്യുക.',
    prayerEn:
      'Lord, quiet the noise around and within us so we may await Your coming with wonder and reverence. Amen.',
    prayerMl:
      'കർത്താവേ, ഞങ്ങളുടെ ചുറ്റുമുള്ളതും ഉള്ളിലുള്ളതുമായ ബഹളങ്ങളെ ശാന്തമാക്കേണമേ; വിസ്മയത്തോടെ അങ്ങയെ കാത്തിരിക്കാൻ സഹായിക്കേണമേ. ആമേൻ.'
  },
  {
    day: 21,
    dateLabel: 'Dec 21',
    sectionId: 'road',
    ref: 'Luke 2:7',
    refMl: 'ലൂക്കാ 2:7',
    title: 'The Birth & The Manger',
    titleMl: 'തിരുപ്പിറവിയും പുൽത്തൊട്ടിയും',
    themeWord: 'Room in the Inn',
    reflectionEn:
      'Wrapped in swaddling cloths and laid in a feeding trough because there was no room in the inn. The Creator of the stars asks only for a humble manger. Today, make room in the inn of your heart—and welcome Christ with tender love.',
    reflectionMl:
      'സത്രത്തിൽ സ്ഥലമില്ലാതിരുന്നതിനാൽ പിള്ളക്കച്ചകൊണ്ട് പൊതിഞ്ഞ് പുൽത്തൊട്ടിയിൽ കിടത്തപ്പെട്ട നക്ഷത്രങ്ങളുടെ സ്രഷ്ടാവ്! അവിടുന്ന് ആവശ്യപ്പെടുന്നത് എളിയ ഒരു ഹൃദയം മാത്രമാണ്. ഇന്ന് നമ്മുടെ ഹൃദയത്തിൽ ഉണ്ണിയേശുവിനായി ഇടം ഒരുക്കാം.',
    spiritActionEn:
      'Give generously today—donate food, clothing, or a thoughtful gift to someone who might feel left out this Christmas.',
    spiritActionMl:
      'ഈ ക്രിസ്മസിൽ ഒറ്റപ്പെട്ടുപോകാൻ സാധ്യതയുള്ള ഒരാൾക്ക് ഭക്ഷണമോ വസ്ത്രമോ സ്നേഹസമ്മാനമോ ഉദാരമായി പങ്കുവയ്ക്കുക.',
    prayerEn:
      'Infant Jesus, there is room for You in our hearts and in our home. Come, dwell with us forever. Amen.',
    prayerMl:
      'ഉണ്ണിയേശുവേ, ഞങ്ങളുടെ ഹൃദയത്തിലും ഭവനത്തിലും അങ്ങേക്ക് ഇടമുണ്ട്. വന്ന് ഞങ്ങളോടുകൂടെ എന്നും വസിക്കേണമേ. ആമേൻ.'
  },
  {
    day: 22,
    dateLabel: 'Dec 22',
    sectionId: 'road',
    ref: 'Luke 2:8-14',
    refMl: 'ലൂക്കാ 2:8-14',
    title: 'Angels appear to shepherds',
    titleMl: 'മാലാഖമാർ ഇടയന്മാർക്ക് പ്രത്യക്ഷപ്പെടുന്നു',
    themeWord: 'Glory in the Highest',
    reflectionEn:
      'Heaven’s first birth announcement went not to palaces, but to night-shift shepherds in the fields: "Fear not, for behold, I bring you good news of great joy for all people!" Then the sky erupted: "Glory to God in the highest, and on earth peace!"',
    reflectionMl:
      'സ്വർഗ്ഗത്തിലെ ആദ്യ തിരുപ്പിറവി സന്ദേശം കൊട്ടാരങ്ങളിലേക്കല്ല, രാത്രിയിൽ ആടുകളെ കാത്തിരുന്ന ഇടയന്മാരിലേക്കാണ് എത്തിയത്: "ഭയപ്പെടേണ്ടാ! സകല ജനത്തിനും വേണ്ടിയുള്ള വലിയ സന്തോഷത്തിന്റെ സദ്വാർത്ത ഞാൻ നിങ്ങളെ അറിയിക്കുന്നു."',
    spiritActionEn:
      'Sing or listen to a joyful Christmas carol ("Gloria in Excelsis Deo" / "Silent Night") with your loved ones today.',
    spiritActionMl:
      'പ്രിയപ്പെട്ടവരോടൊപ്പം ഇന്ന് ഒരു ക്രിസ്മസ് കരോൾ ഗീതം സന്തോഷത്തോടെ പാടുകയോ കേൾക്കുകയോ ചെയ്യുക.',
    prayerEn:
      'Glory to God in the highest! Banish all fear from our hearts and fill our home with the angels’ song of peace. Amen.',
    prayerMl:
      'അത്യുന്നതങ്ങളിൽ ദൈവത്തിന് മഹത്വം! ഞങ്ങളുടെ ഹൃദയങ്ങളിലെ ഭയമെല്ലാം അകറ്റി മാലാഖമാരുടെ സമാധാനഗീതം നിറയ്ക്കേണമേ. ആമേൻ.'
  },
  {
    day: 23,
    dateLabel: 'Dec 23',
    sectionId: 'road',
    ref: 'Luke 2:15-20',
    refMl: 'ലൂക്കാ 2:15-20',
    title: 'Shepherds find the Baby',
    titleMl: 'ഇടയന്മാർ ഉണ്ണിയേശുവിനെ കണ്ടെത്തുന്നു',
    themeWord: 'Pondering in the Heart',
    reflectionEn:
      'The shepherds hurried to Bethlehem, saw the Child, and went back glorifying God—while Mary treasured all these things, pondering them in her heart. True Christmas spirit holds both: joyful witness and quiet wonder.',
    reflectionMl:
      'ഇടയന്മാർ തിടുക്കത്തിൽ ബേത്‌ലെഹെമിലെത്തി ശിശുവിനെ കണ്ട് ദൈവത്തെ സ്തുതിച്ചുകൊണ്ട് മടങ്ങി; മറിയമാകട്ടെ ഇവയെല്ലാം ഹൃദയത്തിൽ സംഗ്രഹിച്ച് ധ്യാനിച്ചു. സന്തോഷകരമായ സാക്ഷ്യവും ശാന്തമായ ധ്യാനവുമാണ് യഥാർത്ഥ ക്രിസ്മസ് ചൈതന്യം.',
    spiritActionEn:
      'Pause before bed tonight like Mary—treasure in your heart one moment of grace you witnessed today.',
    spiritActionMl:
      'ഇന്ന് രാത്രി ഉറങ്ങുന്നതിനു മുൻപ് മറിയത്തെപ്പോലെ, ഇന്ന് അനുഭവിച്ച ഒരു ദൈവകൃപയുടെ നിമിഷം ഹൃദയത്തിൽ നന്ദിയോടെ ധ്യാനിക്കുക.',
    prayerEn:
      'Lord, give us the shepherds’ eager joy and Mary’s contemplative heart as Christmas Eve draws near. Amen.',
    prayerMl:
      'കർത്താവേ, ക്രിസ്മസ് അടുക്കുമ്പോൾ ഇടയന്മാരുടെ ആനന്ദവും മറിയത്തിന്റെ ധ്യാനാത്മക ഹൃദയവും ഞങ്ങൾക്ക് നൽകേണമേ. ആമേൻ.'
  },
  {
    day: 24,
    dateLabel: 'Dec 24',
    sectionId: 'road',
    ref: 'Matthew 2:1-12',
    refMl: 'മത്തായി 2:1-12',
    title: 'Wise Men follow the Star',
    titleMl: 'ജ്ഞാനികൾ നക്ഷത്രത്തെ പിന്തുടരുന്നു',
    themeWord: 'Adoration & Gifts',
    reflectionEn:
      'Guided by a radiant star from afar, the Wise Men rejoiced exceedingly when it rested over the Child. Falling down in worship, they offered gold, frankincense, and myrrh—and returned home by another way. Encountering Jesus always transforms our path.',
    reflectionMl:
      'അകലെനിന്ന് നക്ഷത്രത്തെ പിന്തുടർന്ന് എത്തിയ ജ്ഞാനികൾ ശിശുവിനെ കണ്ട് അത്യധികം ആനന്ദിച്ചു; സാഷ്ടാംഗം വീണ് ആരാധിച്ച് പൊന്നും കുന്തിരിക്കവും മീറയും കാഴ്ചവച്ച് മറ്റൊരു വഴിയിലൂടെ മടങ്ങി. യേശുവിനെ കണ്ടുമുട്ടുന്നത് നമ്മുടെ ജീവിതപാതയെ എന്നും പുതുക്കുന്നു.',
    spiritActionEn:
      'Offer Jesus your own gift on Christmas Eve: your love, a forgiven hurt, or a promise of faithful prayer.',
    spiritActionMl:
      'ക്രിസ്മസ് രാവായ ഇന്ന് ഉണ്ണിയേശുവിന് നിങ്ങളുടെ ഹൃദയത്തിന്റെ കാഴ്ച സമർപ്പിക്കുക—സ്നേഹം, ക്ഷമ, അല്ലെങ്കിൽ പ്രാർത്ഥനയുടെ വാഗ്ദാനം.',
    prayerEn:
      'Star of Bethlehem, lead us to kneel in wonder before Christ the King, and send us forth renewed in Your light. Amen.',
    prayerMl:
      'ബേത്‌ലെഹെമിലെ നക്ഷത്രമേ, രാജാവായ ക്രിസ്തുവിന്റെ മുൻപിൽ വിസ്മയത്തോടെ ആരാധിക്കാനും പുതിയ വെളിച്ചത്തിൽ നടക്കാനും ഞങ്ങളെ നയിക്കേണമേ. ആമേൻ.'
  },
  {
    day: 25,
    dateLabel: 'Dec 25',
    sectionId: 'road',
    ref: 'John 1:1-14',
    refMl: 'യോഹന്നാൻ 1:1-14',
    title: 'The Word becomes flesh',
    titleMl: 'വചനം മാംസമായി നമ്മുടെയിടയിൽ വസിച്ചു',
    themeWord: 'Merry Christmas — Light of the World',
    reflectionEn:
      '"And the Word became flesh and dwelt among us, full of grace and truth." The Light shines in the darkness, and the darkness has never overcome it. Merry Christmas! May the newborn Christ fill your home with grace upon grace today and always.',
    reflectionMl:
      '"വചനം മാംസമായി നമ്മുടെയിടയിൽ വസിച്ചു. കൃപയും സത്യവും നിറഞ്ഞ അവന്റെ മഹത്വം നാം കണ്ടു." അന്ധകാരത്തിൽ പ്രകാശം ഉദിക്കുന്നു; അന്ധകാരം അതിനെ കീഴടക്കിയിട്ടില്ല. ഏവർക്കും അനുഗ്രഹീതമായ ക്രിസ്മസ് ആശംസകൾ!',
    spiritActionEn:
      'Read John 1:1-14 aloud together with family or friends today and wish everyone you meet the peace of Christ!',
    spiritActionMl:
      'ഇന്ന് കുടുംബാംഗങ്ങളോടും സുഹൃത്തുക്കളോടുമൊപ്പം യോഹന്നാൻ 1:1-14 ഉറക്കെ വായിക്കുകയും ക്രിസ്തുവിന്റെ സമാധാനം എല്ലാവർക്കും ആശംസിക്കുകയും ചെയ്യുക!',
    prayerEn:
      'Word Made Flesh, thank You for pitching Your tent among us! Bless our family, our loved ones, and the whole world with Your joy and peace this Christmas. Amen.',
    prayerMl:
      'മാംസമായ ദൈവവചനമേ, ഞങ്ങളുടെയിടയിൽ വസിക്കാൻ വന്നതിന് നന്ദി! ഈ ക്രിസ്മസിൽ ഞങ്ങളുടെ കുടുംബത്തെയും ലോകം മുഴുവനെയും അങ്ങയുടെ സമാധാനത്താലും സന്തോഷത്താലും അനുഗ്രഹിക്കേണമേ. ആമേൻ.'
  }
]);

export function getChristmasDayByNumber(dayNum) {
  const n = Number(dayNum);
  return CHRISTMAS_25_DAYS.find(d => d.day === n) || CHRISTMAS_25_DAYS[0];
}

const CHRISTMAS_DAY_ICONS = Object.freeze([
  '🕯️', '☀️', '🌿', '🍞', '👑',
  '🪔', '🕊️', '🌙', '⛰️', '🎵',
  '✍️', '🌅', '📜', '💧', '🏠',
  '✝️', '🌍', '🏛️', '🥾', '✨',
  '🪵', '🎺', '🐑', '⭐', '🌟'
]);

/**
 * Returns deterministic, visually distinct per-day opening-card styling tokens
 * so no two adjacent days (day - 1, day, day + 1) look visually identical.
 *
 * - palette: Cool <-> Warm ping-pong ('0'..'6'), with dedicated 'christmas' on Day 25
 * - pattern: 3 distinct geometric accent motifs ('0' = top ribbon, '1' = left double pillar, '2' = corner starlight glow)
 * - icon: 25 unique passage-matched sacred symbols
 */
export function getChristmasDayCardVisual(dayNum) {
  const n = Number(dayNum);
  const safeDay = Number.isInteger(n) && n >= 1 && n <= 25 ? n : 1;
  return {
    day: safeDay,
    palette: safeDay === 25 ? 'christmas' : String((safeDay - 1) % 7),
    pattern: String((safeDay - 1) % 3),
    icon: CHRISTMAS_DAY_ICONS[safeDay - 1] || '✦',
    dayNumPadded: String(safeDay).padStart(2, '0')
  };
}

export function getChristmasSectionById(sectionId) {
  return CHRISTMAS_SECTIONS.find(s => s.id === sectionId) || CHRISTMAS_SECTIONS[0];
}

/**
 * Local-only progress storage (no cloud sync, no account required).
 * Returns a plain map: { "1": { completed: true, completedAt: ISOString }, ... }
 */
export function loadChristmasProgress() {
  try {
    const raw = localStorage.getItem(CHRISTMAS_SPECIAL_CONFIG.storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const sanitized = {};
    for (let d = 1; d <= 25; d++) {
      const entry = parsed[String(d)];
      if (entry && entry.completed === true) {
        sanitized[String(d)] = {
          completed: true,
          completedAt: typeof entry.completedAt === 'string' ? entry.completedAt : null
        };
      }
    }
    return sanitized;
  } catch (_) {
    return {};
  }
}

function saveChristmasProgress(progressMap) {
  try {
    localStorage.setItem(CHRISTMAS_SPECIAL_CONFIG.storageKey, JSON.stringify(progressMap));
    return true;
  } catch (_) {
    return false;
  }
}

export function isChristmasDayComplete(dayNum, progressMap = null) {
  const map = progressMap || loadChristmasProgress();
  return Boolean(map[String(dayNum)]?.completed);
}

export function setChristmasDayComplete(dayNum, completed) {
  const n = Number(dayNum);
  if (!Number.isInteger(n) || n < 1 || n > 25) {
    return { progressMap: loadChristmasProgress(), saved: false };
  }
  const map = loadChristmasProgress();
  if (completed) {
    map[String(n)] = {
      completed: true,
      completedAt: new Date().toISOString()
    };
  } else {
    delete map[String(n)];
  }
  const saved = saveChristmasProgress(map);
  return { progressMap: map, saved };
}

export function toggleChristmasDayComplete(dayNum) {
  const current = isChristmasDayComplete(dayNum);
  const { progressMap, saved } = setChristmasDayComplete(dayNum, !current);
  return {
    day: Number(dayNum),
    completed: !current,
    progressMap,
    saved
  };
}

export function getChristmasStats(progressMap = null) {
  const map = progressMap || loadChristmasProgress();
  let completedCount = 0;
  for (let d = 1; d <= 25; d++) {
    if (map[String(d)]?.completed) completedCount++;
  }
  const percent = Math.round((completedCount / 25) * 100);
  return {
    completedCount,
    totalDays: 25,
    percent,
    allComplete: completedCount === 25
  };
}

/**
 * Determines today's highlighted December day (1..25 if current date is in Dec 1..25).
 * Otherwise suggests the next uncompleted day (or Day 1).
 */
export function getChristmasTodayInfo(progressMap = null, now = new Date()) {
  const month = now.getMonth() + 1; // 1..12
  const date = now.getDate();
  const isDecemberWindow = month === 12 && date >= 1 && date <= 25;
  const calendarDay = isDecemberWindow ? date : null;

  const map = progressMap || loadChristmasProgress();
  let nextUncompleted = 1;
  for (let d = 1; d <= 25; d++) {
    if (!map[String(d)]?.completed) {
      nextUncompleted = d;
      break;
    }
    if (d === 25) nextUncompleted = 25;
  }

  return {
    isDecemberWindow,
    calendarDay,
    featuredDay: calendarDay || nextUncompleted,
    nextUncompleted
  };
}
