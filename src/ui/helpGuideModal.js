/**
 * EPHPHATHA HELP, STORY & DAILY GUIDE MODAL CONTROLLER
 * Plain, warm, human-written English & everyday Kerala Malayalam for ages 10–80+.
 */

const HELP_COPY = {
  en: {
    eyebrow: '❓ Ephphatha Guide',
    title: 'Background & How It Helps',
    subtitle: 'Simple daily Bible reading & listening (Ages 10–80+)',
    tabs: {
      about: '📖 Background',
      howto: '🧭 Daily Habit',
      options: '🗂️ Options',
      tips: '💡 Easy Tips'
    },
    footerShare: '📤 Share App',
    footerInstall: '📲 Install App',
    aboutBannerTitle: '📖 “Ephphatha — Be Opened” (Mark 7:34)',
    aboutBannerBody:
      'Just as Jesus said <em>“Ephphatha”</em> to open the ears of the deaf man, our prayer is that God opens our hearts to hear His Word every day. In just <strong>15–20 minutes a day</strong>, anyone can read and listen through all <strong>73 books of the Holy Bible in 365 days</strong>.',
    aboutBannerSubMl:
      '‘എഫ്ഫാത്താ’ എന്നാൽ ‘തുറക്കപ്പെടുക’. ദിവസവും 15–20 മിനിറ്റ് കൊണ്ട് വിശുദ്ധ ബൈബിൾ (73 പുസ്തകങ്ങൾ) മലയാളത്തിലും ഇംഗ്ലീഷിലും വായിക്കാനും കേൾക്കാനും കൂടെനിൽക്കുന്ന ആത്മീയ കൂട്ടാളി.',
    aboutBackgroundHeading: 'Background',
    aboutBenefitsHeading: 'How It Helps You Every Day',
    aboutBackgroundCards: [
      {
        icon: '⛪',
        title: 'How Ephphatha Started',
        body: 'Created by <strong>St. Mary’s Syro-Malabar Church, Charlotte, NC</strong> and coordinated by the <strong>Marian Women’s Ministry</strong> with <strong>Fr. Rajeev Valiyaveettil</strong>. What began as a parish Bible-in-a-Year initiative grew into a quiet spiritual sanctuary open to families and parishes everywhere.'
      },
      {
        icon: '🎙️',
        title: 'Read by Parish Families & Priests',
        body: 'Every day’s Malayalam readings are recorded by <strong>volunteer readers from our parish families</strong>, followed by a short daily reflection and blessing by <strong>Fr. Joseph Alex</strong>. English audio (<strong>Fr. Mike Schmitz</strong>) is also built right in.'
      }
    ],
    aboutBenefitCards: [
      {
        icon: '🗺️',
        title: 'Understand the Whole Story of the Bible',
        body: 'Instead of getting lost reading cover-to-cover, the 365-day plan follows the <strong>12 Periods of the Great Adventure Bible Timeline</strong>—so the story of the Holy Bible makes clear sense from Genesis to Revelation.'
      },
      {
        icon: '👨‍👩‍👧‍👦',
        title: 'Helpful for Every Age — Kids, Parents & Seniors',
        body: 'Kids can read English and Malayalam side-by-side, busy parents can listen while driving or cooking, and seniors can use larger text and clear audio without eye strain.'
      },
      {
        icon: '🕊️',
        title: 'Builds a Peaceful Daily Habit',
        body: 'Track your 365-day progress, join seasonal <strong>Special Editions</strong> (Christmas active now; Lent/Easter &amp; Pentecost coming soon), save favorite verses and personal prayer notes, or walk together with family and friends in <strong>Groups</strong>.'
      },
      {
        icon: '🌍',
        title: 'Bilingual & Ready Even Offline',
        body: 'Read English (<strong>NABRE, RSV-2CE, BSB, WEB</strong>) and Malayalam (<strong>POC, MOV</strong>) together or one at a time. Your notes and bookmarks stay private on your device and work even without internet.'
      }
    ],
    howtoSteps: [
      {
        num: '1',
        title: 'Start on Day 1 — Any Day of the Year',
        body: 'You don’t have to wait for January 1. Tap <strong>Reading</strong> at the bottom and start with Day 1 (just 2–3 short passages a day), or set your own <strong>Start Date</strong> in <strong>⚙️ Settings</strong>.'
      },
      {
        num: '2',
        title: 'Listen When Your Hands Are Busy',
        body: 'Driving, cooking, or taking a walk? Tap <strong>▶ Play</strong> in the bottom audio bar. Switch between <strong>ML</strong> (Malayalam) and <strong>EN</strong> (English) anytime, or tap <strong>1x</strong> to change speed.'
      },
      {
        num: '3',
        title: 'Missed a Day? Just Keep Going',
        body: 'Never feel guilty if life gets busy—just pick up right where you left off. Tap <strong>☐ Complete</strong> when done; finishing all days of an Era unlocks a shareable <strong>Milestone Card</strong> in <strong>365 Plan</strong>.'
      },
      {
        num: '4',
        title: 'Walk Together in a Prayer & Reading Group',
        body: 'Save favorite verses with the Bookmark or Note icon (view anytime via <strong>🔖</strong> in the top bar), or open <strong>Groups</strong> to start a named family or parish group, invite others with a code or link, tap <strong>🙏 Pray</strong> once a day to read a personalized prayer for each member, and share reflections &amp; prayers.'
      }
    ],
    optionsCards: [
      { icon: '🏠', title: 'Home', body: 'Quick start for today’s reading, audio, Special Editions, your progress bar, Share (with A4 QR poster), and Help.' },
      { icon: '📖', title: 'Reading', body: 'Your daily 365-day passages, short historical notes, prayer journal, and audio player.' },
      { icon: '🔍', title: 'Bible (73 Books)', body: 'Search and read any book or chapter in the Old & New Testaments in English, Malayalam, or side-by-side.' },
      { icon: '📅', title: '365 Plan', body: 'View all 12 Periods, your completed day checkmarks, Era Milestone Cards, and printable 365-day schedule.' },
      { icon: '🤝', title: 'Groups', body: 'Start a named family or parish group (or join by invite code with a Yes/No confirmation) to track progress together, tap <strong>🙏 Pray</strong> once daily for a personalized member prayer card, rename your group anytime (✏️), and share reflections &amp; prayers.' },
      { icon: '🔖', title: 'Saved (Top Bar 🔖)', body: 'Tap <code>🔖</code> in the top bar anytime to search &amp; filter your saved verses and notes—tap it again to return to where you were.' },
      { icon: '⚙️', title: 'Top Bar (AA • 🔖 • 🌙 • ? • ⚙️)', body: 'Adjust reader &amp; prayer text size up to 160% (<code>AA</code>), toggle Saved verses (<code>🔖</code>), switch between Sanctuary Color Light &amp; Slate Dark mode (<code>🌙</code>/<code>☀️</code>), open this Guide (<code>?</code>), or manage Account, Bible translation, fonts &amp; reminders (<code>⚙️</code>).' }
    ],
    tipsCards: [
      {
        icon: '🔄',
        title: 'Compare Translations on Any Verse',
        body: 'Tap any verse badge (like <em>Genesis 1:1</em>) or gently swipe left/right on a verse to switch between <strong>NABRE ↔ RSV-2CE ↔ BSB ↔ WEB</strong> and <strong>POC ↔ MOV</strong> without losing your place.'
      },
      {
        icon: '🔊',
        title: 'Listen Continuously, Verse by Verse',
        body: 'Tap the speaker icon on any verse to hear it read aloud in English or Malayalam—it automatically continues to the next verse so kids and seniors can listen comfortably.'
      },
      {
        icon: '☁️',
        title: 'Save &amp; Restore Progress on Any Device',
        body: 'Tap the <strong>👤 Profile</strong> icon in the top bar to sign in once. Your completed days, streak, settings, and Fellowship group stay synced if you switch phones or reconnect later.'
      },
      {
        icon: '🔔',
        title: 'Daily Morning Reminder (5:00 AM)',
        body: 'Turn on the gentle 5:00 AM daily reminder or add a phone calendar alarm in <strong>⚙️ Settings</strong> to begin each morning with God’s Word.'
      },
      {
        icon: '🌙',
        title: 'Bedtime Sleep Timer',
        body: 'Tap the moon icon (🌙) on the right side of the audio bar to stop playback automatically after 15 min, 30 min, or the end of the reading.'
      },
      {
        icon: '🔤',
        title: 'Bigger, Clearer Text (5 Sizes + Pinch Zoom)',
        body: 'Tap <strong>AA</strong> in the top bar—or simply <strong>pinch in/out</strong> with two fingers—to enlarge Scripture, reflections, and Group prayer cards up to <strong>160%</strong> without crowding the buttons. You can also choose <strong>Strong</strong> or <strong>Bold</strong> contrast in <strong>⚙️ Settings</strong>.'
      },
      {
        icon: '📲',
        title: 'Save to Your Home Screen',
        body: 'Install Ephphatha so it opens in 1 tap like a regular app, even offline. On <strong>iPhone Safari</strong>, tap <strong>•••</strong> (bottom-right) → <strong>Share (⬆)</strong> — or tap <strong>Share (⬆)</strong> at bottom-center — then tap <strong>Add to Home Screen</strong>.'
      }
    ]
  },

  ml: {
    eyebrow: '❓ എഫ്ഫാത്താ സഹായി',
    title: 'ആപ്പിന്റെ പശ്ചാത്തലവും പ്രയോജനവും',
    subtitle: 'കുട്ടികൾക്കും മുതിർന്നവർക്കും എളുപ്പത്തിൽ വായിക്കാനും കേൾക്കാനും',
    tabs: {
      about: '📖 ആപ്പിനെക്കുറിച്ച്',
      howto: '🧭 ഉപയോഗരീതി',
      options: '🗂️ വിഭാഗങ്ങൾ',
      tips: '💡 എളുപ്പവഴികൾ'
    },
    footerShare: '📤 ആപ്പ് പങ്കുവയ്ക്കൂ',
    footerInstall: '📲 ഇൻസ്റ്റാൾ ചെയ്യൂ',
    aboutBannerTitle: '📖 “എഫ്ഫാത്താ — തുറക്കപ്പെടുക” (മർക്കോസ് 7:34)',
    aboutBannerBody:
      '‘എഫ്ഫാത്താ’ എന്നാൽ ‘തുറക്കപ്പെടുക’. ബധിരന്റെ കാതുകൾ യേശു തുറന്നതുപോലെ, ദിവസവും ദൈവവചനം കേൾക്കാൻ നമ്മുടെ ഹൃദയവും തുറക്കപ്പെടട്ടെ എന്നതാണ് ഈ യാത്രയുടെ പ്രാർത്ഥന. ദിവസവും <strong>15–20 മിനിറ്റ്</strong> മാറ്റിവച്ചാൽ ഒരു വർഷം കൊണ്ട് <strong>വിശുദ്ധ ബൈബിൾ (73 പുസ്തകങ്ങൾ)</strong> മുഴുവൻ വായിക്കാനും കേൾക്കാനും കഴിയും.',
    aboutBannerSubMl: '',
    aboutBackgroundHeading: 'ആപ്പിന്റെ പശ്ചാത്തലം',
    aboutBenefitsHeading: 'ദിവസേനയുള്ള പ്രയോജനങ്ങൾ',
    aboutBackgroundCards: [
      {
        icon: '⛪',
        title: 'ഈ ആപ്പ് എങ്ങനെ തുടങ്ങി?',
        body: 'അമേരിക്കയിലെ ഷാർലറ്റ് (NC) <strong>സെന്റ് മേരീസ് സീറോ-മലബാർ ഇടവകയും</strong> <strong>മരിയൻ വിമൻസ് മിനിസ്ട്രിയും</strong> ചേർന്ന് <strong>ഫാ. രാജീവ് വലിയവീട്ടിലിന്റെ</strong> നേതൃത്വത്തിൽ തുടങ്ങിയ ബൈബിൾ വായനാ പദ്ധതിയാണിത്. ഇന്ന് ലോകത്ത് എവിടെയുള്ള കുടുംബങ്ങൾക്കും ഇടവകകൾക്കും ഒരുമിച്ച് ഉപയോഗിക്കാവുന്ന ഒരു ആത്മീയ കൂട്ടാളിയായി ഇത് വളർന്നു.'
      },
      {
        icon: '🎙️',
        title: 'ഇടവകാംഗങ്ങളുടെ ശബ്ദവും വൈദിക സന്ദേശവും',
        body: 'ദിവസേനയുള്ള മലയാളം വായനകൾ നമ്മുടെ ഇടവകയിലെ <strong>കുടുംബാംഗങ്ങൾ</strong> തന്നെ വായിച്ചു റെക്കോർഡ് ചെയ്തവയാണ്. വായനയ്ക്ക് ശേഷം <strong>ഫാ. ജോസഫ് അലക്സിന്റെ</strong> ചെറിയ ധ്യാനവും ആശീർവാദവുമുണ്ട്. ഇംഗ്ലീഷ് ഓഡിയോയും (<strong>Fr. Mike Schmitz</strong>) ഇതിൽ ലഭ്യമാണ്.'
      }
    ],
    aboutBenefitCards: [
      {
        icon: '🗺️',
        title: 'ബൈബിൾ മുഴുവനായി എളുപ്പത്തിൽ മനസ്സിലാക്കാം',
        body: 'ആദ്യം മുതൽ അവസാനം വരെ വായിക്കുമ്പോൾ പലപ്പോഴും ഇടയ്ക്കുവച്ച് തുടർച്ച നഷ്ടപ്പെടാറുണ്ട്. എന്നാൽ <strong>12 ബൈബിൾ കാലഘട്ടങ്ങളായി (Timeline)</strong> ക്രമീകരിച്ചിരിക്കുന്നതിനാൽ ഉൽപത്തി മുതൽ വെളിപാട് വരെ ദൈവത്തിന്റെ രക്ഷാകരചരിത്രം വ്യക്തമായി മനസ്സിലാകും.'
      },
      {
        icon: '👨‍👩‍👧‍👦',
        title: 'കുട്ടികൾക്കും തിരക്കുള്ളവർക്കും മുതിർന്നവർക്കും ഒരുപോലെ സഹായകം',
        body: 'കുട്ടികൾക്ക് മലയാളവും ഇംഗ്ലീഷും ഒരുമിച്ച് വായിച്ചു പഠിക്കാം; ജോലിത്തിരക്കുള്ളവർക്ക് യാത്രയിലോ അടുക്കളയിലോ കേൾക്കാം; മുതിർന്നവർക്ക് വലിയ അക്ഷരങ്ങളിലും തെളിഞ്ഞ ശബ്ദത്തിലും കണ്ണിന് ആയാസമില്ലാതെ ഉപയോഗിക്കാം.'
      },
      {
        icon: '🕊️',
        title: 'ദിവസവും വചനത്തോടൊപ്പം നടക്കാൻ',
        body: '365 ദിവസത്തെ വായനാ പുരോഗതി കാണാനും, ക്രിസ്മസ് (ഇപ്പോൾ ലഭ്യം), നോമ്പ്-ഈസ്റ്റർ (ഉടൻ വരുന്നു) തുടങ്ങിയ <strong>Special Editions</strong> വായിക്കാനും, പ്രിയപ്പെട്ട വചനങ്ങളും പ്രാർത്ഥനാ കുറിപ്പുകളും സൂക്ഷിക്കാനും <strong>Groups</strong> വഴി കുടുംബത്തോടൊപ്പം ഒരുമിച്ച് വായിക്കാനും സഹായിക്കുന്നു.'
      },
      {
        icon: '🌍',
        title: 'മലയാളവും ഇംഗ്ലീഷും • ഇന്റർനെറ്റ് ഇല്ലാതെയും വായിക്കാം',
        body: 'മലയാളം (<strong>POC, MOV</strong>), ഇംഗ്ലീഷ് (<strong>NABRE, RSV-2CE, BSB, WEB</strong>) ബൈബിളുകൾ ഒരേ സ്ക്രീനിലോ ഒറ്റ ഭാഷയായോ വായിക്കാം. നിങ്ങളുടെ കുറിപ്പുകളും ബുക്ക്‌മാർക്കുകളും ഫോണിൽ തന്നെ സുരക്ഷിതമായിരിക്കും; നെറ്റ് ഇല്ലാതെയും വായിക്കാം.'
      }
    ],
    howtoSteps: [
      {
        num: '1',
        title: 'ഇന്നുതന്നെ Day 1 മുതൽ തുടങ്ങാം',
        body: 'ജനുവരി 1 വരെ കാത്തിരിക്കേണ്ട. താഴെയുള്ള <strong>Reading</strong> ബട്ടണിൽ തൊട്ട് Day 1 തുറക്കുക (ദിവസവും 2–3 ചെറിയ വായനകൾ മാത്രം). വേണമെങ്കിൽ <strong>⚙️ Settings</strong>-ൽ നിങ്ങൾ തുടങ്ങുന്ന തീയതി (Start Date) തിരഞ്ഞെടുക്കാം.'
      },
      {
        num: '2',
        title: 'തിരക്കുള്ളപ്പോൾ ഓഡിയോ കേൾക്കാം',
        body: 'ജോലിക്ക് പോകുമ്പോഴോ നടക്കുമ്പോഴോ അടുക്കളയിലോ ആയിരിക്കുമ്പോൾ താഴെയുള്ള <strong>▶ Play</strong> തൊട്ട് കേൾക്കാം. <strong>ML</strong> (മലയാളം), <strong>EN</strong> (ഇംഗ്ലീഷ്) എപ്പോൾ വേണമെങ്കിലും മാറ്റാം; <strong>1x</strong> തൊട്ട് വേഗതയും ക്രമീകരിക്കാം.'
      },
      {
        num: '3',
        title: 'ഒരു ദിവസം വിട്ടുപോയാലും വിഷമിക്കേണ്ട',
        body: 'ഏതെങ്കിലും ദിവസം വായിക്കാൻ പറ്റിയില്ലെങ്കിൽ നിരാശപ്പെടേണ്ട — പിറ്റേന്ന് അവിടെനിന്ന് വീണ്ടും തുടങ്ങാം. ഓരോ ദിവസവും കഴിഞ്ഞാൽ <strong>☐ Complete</strong> തൊടുക; ഒരു ഘട്ടം മുഴുവനാകുമ്പോൾ <strong>365 Plan</strong>-ൽ <strong>അഭിനന്ദന കാർഡ്</strong> ലഭിക്കും.'
      },
      {
        num: '4',
        title: 'കുടുംബത്തോടൊപ്പം ഗ്രൂപ്പായി വായിക്കാം',
        body: 'ഇഷ്ടപ്പെട്ട വചനങ്ങൾ ബുക്ക്‌മാർക്ക് ചെയ്ത് മുകളിലെ <strong>🔖 Saved</strong>-ൽ സൂക്ഷിക്കാം; അല്ലെങ്കിൽ താഴെയുള്ള <strong>Groups</strong>-ൽ കുടുംബത്തിനോ ഇടവകയ്ക്കോ പേരുള്ള ഒരു ഗ്രൂപ്പ് തുടങ്ങി, കോഡ് വഴി ചേർത്ത്, ദിവസേന ഓരോ അംഗത്തിനും <strong>🙏 Pray</strong> തൊട്ട് പ്രത്യേക പ്രാർത്ഥന ചൊല്ലാനും ധ്യാനങ്ങൾ പങ്കുവയ്ക്കാനും കഴിയും.'
      }
    ],
    optionsCards: [
      { icon: '🏠', title: 'Home', body: 'ഇന്നത്തെ വായന, ഓഡിയോ, Special Editions, ഇതുവരെയുള്ള പുരോഗതി, ആപ്പ് പങ്കുവയ്ക്കൽ (A4 QR പോസ്റ്റർ ഉൾപ്പെടെ) എല്ലാം ഒറ്റനോട്ടത്തിൽ.' },
      { icon: '📖', title: 'Reading', body: '365 ദിവസത്തെ വായനകൾ, ചരിത്ര കുറിപ്പ്, പ്രാർത്ഥനാ ഡയറി, ഓഡിയോ പ്ലെയർ.' },
      { icon: '🔍', title: 'Bible (73 പുസ്തകങ്ങൾ)', body: 'പഴയനിയമത്തിലും പുതിയനിയമത്തിലുമുള്ള ഏത് പുസ്തകവും അധ്യായവും മലയാളത്തിലോ ഇംഗ്ലീഷിലോ ഒരുമിച്ചോ തിരഞ്ഞു വായിക്കാം.' },
      { icon: '📅', title: '365 Plan', body: '12 കാലഘട്ടങ്ങളും 6 ഉടമ്പടികളും പൂർത്തിയാക്കിയ ദിവസങ്ങളും അഭിനന്ദന കാർഡുകളും ഇവിടെ കാണാം; 365 ദിവസത്തെ വായനാ പട്ടിക പ്രിന്റ് ചെയ്യാനും സൗകര്യമുണ്ട്.' },
      { icon: '🤝', title: 'Groups', body: 'കുടുംബത്തിനോ സുഹൃത്തുക്കൾക്കോ പേരുള്ള ഗ്രൂപ്പ് തുടങ്ങാം (അല്ലെങ്കിൽ കോഡ് വഴി Yes/No സ്ഥിരീകരണത്തോടെ ചേരാം). ദിവസേന <strong>🙏 Pray</strong> തൊട്ട് ഓരോ അംഗത്തിനും വേണ്ടി പ്രത്യേക പ്രാർത്ഥന ചൊല്ലാനും, ഗ്രൂപ്പിന്റെ പേര് മാറ്റാനും (✏️) പ്രാർത്ഥനകളും ധ്യാനങ്ങളും പങ്കുവയ്ക്കാനും കഴിയും.' },
      { icon: '🔖', title: 'Saved (മുകളിലെ 🔖 ബട്ടൺ)', body: 'നിങ്ങൾ സേവ് ചെയ്ത വചനങ്ങളും കുറിപ്പുകളും തിരഞ്ഞു കണ്ടെത്താൻ മുകളിലെ <code>🔖</code> ബട്ടൺ തൊടുക; വീണ്ടും തൊട്ടാൽ മുമ്പ് വായിച്ചിരുന്ന പേജിലേക്ക് തിരിച്ചുപോകാം.' },
      { icon: '⚙️', title: 'മുകളിലെ ബട്ടണുകൾ (AA • 🔖 • 🌙 • ? • ⚙️)', body: 'വായനയുടെയും പ്രാർത്ഥനാ കാർഡുകളുടെയും അക്ഷരവലിപ്പം കൂട്ടാൻ <code>AA</code>, സേവ് ചെയ്ത വചനങ്ങൾ കാണാൻ <code>🔖</code>, പകൽ/രാത്രി തീം മാറ്റാൻ <code>🌙</code>/<code>☀️</code>, സഹായത്തിന് <code>?</code>, അക്കൗണ്ടും ഫോണ്ടും ഓർമ്മപ്പെടുത്തലും ക്രമീകരിക്കാൻ <code>⚙️</code>.' }
    ],
    tipsCards: [
      {
        icon: '🔄',
        title: 'ഒരേ വചനത്തിന്റെ മറ്റു വിവർത്തനങ്ങൾ കാണാൻ',
        body: 'ഏത് വചനത്തിന്റെയും നമ്പറിൽ തൊട്ടാലോ (ഉദാ: <em>Genesis 1:1</em>) വചനത്തിൽ ചെറുതായി ഇടത്തോട്ടോ വലത്തോട്ടോ നീക്കിയാലോ (swipe) <strong>NABRE ↔ RSV-2CE ↔ BSB ↔ WEB</strong>, <strong>POC ↔ MOV</strong> എന്നിവ തൽക്ഷണം മാറിവായിക്കാം.'
      },
      {
        icon: '🔊',
        title: 'വചനങ്ങൾ തുടർച്ചയായി വായിച്ചുകേൾക്കാൻ',
        body: 'ഏതെങ്കിലും വചനത്തിലെ സ്പീക്കർ ഐക്കണിൽ തൊട്ടാൽ ആ വചനം മുതൽ തുടർച്ചയായി അടുത്തടുത്ത വചനങ്ങൾ മലയാളത്തിലോ ഇംഗ്ലീഷിലോ കേൾക്കാം — കുട്ടികൾക്കും മുതിർന്നവർക്കും ഏറെ സൗകര്യപ്രദം.'
      },
      {
        icon: '☁️',
        title: 'ഫോൺ മാറിയാലും വായന നഷ്ടപ്പെടാതിരിക്കാൻ',
        body: '<strong>⚙️ Settings</strong>-ൽ (അല്ലെങ്കിൽ മുകളിലെ <strong>👤</strong> വഴി) ഒരിക്കൽ സൈൻ-ഇൻ ചെയ്തുവച്ചാൽ, നിങ്ങൾ പൂർത്തിയാക്കിയ ദിവസങ്ങളും ഗ്രൂപ്പും പുതിയ ഫോണിൽ തുറന്നാലും തിരികെ ലഭിക്കും.'
      },
      {
        icon: '🔔',
        title: 'രാവിലെ 5:00 ഓർമ്മപ്പെടുത്തൽ',
        body: 'ദിവസവും രാവിലെ ദൈവവചനത്തോടെ ദിവസം തുടങ്ങാൻ <strong>⚙️ Settings</strong>-ൽ രാവിലെ 5:00 മണിക്കുള്ള ഓർമ്മപ്പെടുത്തലോ ഫോൺ കലണ്ടർ അലാമോ ഓൺ ചെയ്യാം.'
      },
      {
        icon: '🌙',
        title: 'രാത്രി ഉറങ്ങുന്നതിനു മുമ്പ് കേൾക്കാൻ (Sleep Timer)',
        body: 'ഓഡിയോ ബാറിന്റെ വലത്തേ അറ്റത്തുള്ള ചന്ദ്രൻ (🌙) ഐക്കൺ തൊട്ടാൽ 15 മിനിറ്റോ 30 മിനിറ്റോ കഴിയുമ്പോൾ, അല്ലെങ്കിൽ ആ ദിവസത്തെ വായന തീരുമ്പോൾ ഓഡിയോ തനിയെ നിൽക്കും.'
      },
      {
        icon: '🔤',
        title: 'അക്ഷരങ്ങൾ വലുതും തെളിഞ്ഞതുമാക്കാൻ (Pinch Zoom)',
        body: 'മുകളിലെ <strong>AA</strong> തൊട്ടോ സ്ക്രീനിൽ രണ്ടു വിരൽ കൊണ്ട് വലുതാക്കിയോ (pinch) ബൈബിൾ വചനങ്ങളും ഗ്രൂപ്പ് പ്രാർത്ഥനാ കാർഡുകളും <strong>160%</strong> വരെ വലുതാക്കി വായിക്കാം. <strong>⚙️ Settings → Text Contrast</strong>-ൽ <strong>Strong</strong> അല്ലെങ്കിൽ <strong>Bold</strong> തിരഞ്ഞെടുത്താൽ വായന കൂടുതൽ തെളിച്ചമുള്ളതാകും.'
      },
      {
        icon: '📲',
        title: 'ഫോണിൽ ആപ്പായി ഇൻസ്റ്റാൾ ചെയ്യാൻ',
        body: 'ഹോം സ്ക്രീനിൽ ഇൻസ്റ്റാൾ ചെയ്തുവച്ചാൽ സാധാരണ ആപ്പ് പോലെ ഒറ്റ ടാപ്പിൽ തുറന്നു വായിക്കാം. <strong>ഐഫോൺ സഫാരിയിൽ</strong> താഴെ വലതുവശത്തുള്ള <strong>•••</strong> അമർത്തി <strong>Share (⬆)</strong> തിരഞ്ഞെടുക്കുക (അല്ലെങ്കിൽ താഴെ നടുവിലെ <strong>Share (⬆)</strong> അമർത്തുക), തുടർന്ന് <strong>Add to Home Screen</strong> തിരഞ്ഞെടുക്കുക.'
      }
    ]
  }
};

let activeHelpLang = 'en';
let activeHelpTab = 'about';
let helpBound = false;

function renderHelpContent() {
  const copy = HELP_COPY[activeHelpLang] || HELP_COPY.en;
  const isMl = activeHelpLang === 'ml';

  const card = document.querySelector('#help-guide-modal .help-guide-card');
  if (card) card.classList.toggle('help-lang-ml', isMl);

  const setT = (id, txt) => {
    const el = document.getElementById(id);
    if (el) el.textContent = txt;
  };
  setT('help-modal-eyebrow', copy.eyebrow);
  setT('help-modal-title', copy.title);
  setT('help-modal-subtitle', copy.subtitle);
  setT('btn-help-share-app', copy.footerShare);
  setT('btn-help-install-app', copy.footerInstall);

  document.querySelectorAll('[data-help-lang]').forEach((btn) => {
    const match = btn.getAttribute('data-help-lang') === activeHelpLang;
    btn.classList.toggle('active', match);
    btn.setAttribute('aria-pressed', String(match));
  });

  document.querySelectorAll('[data-help-tab]').forEach((btn) => {
    const tabKey = btn.getAttribute('data-help-tab');
    if (tabKey && copy.tabs[tabKey]) {
      btn.textContent = copy.tabs[tabKey];
    }
    const isActive = tabKey === activeHelpTab;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', String(isActive));
  });

  const aboutPanel = document.querySelector('[data-help-panel="about"]');
  if (aboutPanel) {
    const renderCards = (cards = []) => cards.map(c => `
      <div class="help-item-card">
        <div class="help-item-head">
          <span class="help-item-icon" aria-hidden="true">${c.icon}</span>
          <strong>${c.title}</strong>
        </div>
        <p>${c.body}</p>
      </div>
    `).join('');

    aboutPanel.innerHTML = `
      <div class="help-welcome-banner">
        <div class="help-welcome-title">${copy.aboutBannerTitle}</div>
        <p class="help-welcome-text">${copy.aboutBannerBody}</p>
        ${copy.aboutBannerSubMl ? `<p class="help-welcome-ml lang-ml">${copy.aboutBannerSubMl}</p>` : ''}
      </div>
      <div class="help-section-label">${copy.aboutBackgroundHeading}</div>
      <div class="help-feature-list">
        ${renderCards(copy.aboutBackgroundCards)}
      </div>
      <div class="help-section-label">${copy.aboutBenefitsHeading}</div>
      <div class="help-feature-list">
        ${renderCards(copy.aboutBenefitCards)}
      </div>
    `;
  }

  const howtoPanel = document.querySelector('[data-help-panel="howto"]');
  if (howtoPanel) {
    howtoPanel.innerHTML = copy.howtoSteps.map(s => `
      <div class="pwa-install-step">
        <div class="help-step-head">
          <span class="pwa-step-num" aria-hidden="true">${s.num}</span>
          <strong>${s.title}</strong>
        </div>
        <p class="help-step-desc">${s.body}</p>
      </div>
    `).join('');
  }

  const optionsPanel = document.querySelector('[data-help-panel="options"]');
  if (optionsPanel) {
    optionsPanel.innerHTML = `
      <div class="help-feature-list">
        ${copy.optionsCards.map(c => `
          <div class="help-item-card">
            <div class="help-item-head">
              <span class="help-item-icon" aria-hidden="true">${c.icon}</span>
              <strong>${c.title}</strong>
            </div>
            <p>${c.body}</p>
          </div>
        `).join('')}
      </div>
    `;
  }

  const tipsPanel = document.querySelector('[data-help-panel="tips"]');
  if (tipsPanel) {
    tipsPanel.innerHTML = `
      <div class="help-feature-list">
        ${copy.tipsCards.map(c => `
          <div class="help-item-card">
            <div class="help-item-head">
              <span class="help-item-icon" aria-hidden="true">${c.icon}</span>
              <strong>${c.title}</strong>
            </div>
            <p>${c.body}</p>
          </div>
        `).join('')}
      </div>
    `;
  }

  document.querySelectorAll('[data-help-panel]').forEach((panel) => {
    panel.classList.toggle('hidden', panel.getAttribute('data-help-panel') !== activeHelpTab);
  });

  const scrollEl = document.querySelector('#help-guide-modal .help-guide-scroll');
  if (scrollEl) scrollEl.scrollTop = 0;
}

export function initHelpGuideModal({ isStandalone = false, onShare, onInstall } = {}) {
  if (helpBound) return;
  helpBound = true;

  const modal = document.getElementById('help-guide-modal');
  const closeModal = () => {
    modal?.classList.add('hidden');
    document.body.style.overflow = '';
  };

  document.getElementById('btn-close-help-modal')?.addEventListener('click', closeModal);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal && !modal.classList.contains('hidden')) {
      closeModal();
    }
  });

  document.querySelectorAll('[data-help-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeHelpTab = btn.getAttribute('data-help-tab') || 'about';
      renderHelpContent();
    });
  });

  document.querySelectorAll('[data-help-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeHelpLang = btn.getAttribute('data-help-lang') === 'ml' ? 'ml' : 'en';
      renderHelpContent();
    });
  });

  document.getElementById('btn-help-share-app')?.addEventListener('click', () => {
    closeModal();
    if (typeof onShare === 'function') onShare();
  });

  document.getElementById('btn-help-install-app')?.addEventListener('click', () => {
    closeModal();
    if (typeof onInstall === 'function') onInstall();
  });

  const helpInstallBtn = document.getElementById('btn-help-install-app');
  if (helpInstallBtn) helpInstallBtn.classList.toggle('hidden', Boolean(isStandalone));
}

export function openHelpGuideModal({ tab = 'about', lang = null, isStandalone = false } = {}) {
  const modal = document.getElementById('help-guide-modal');
  if (!modal) return;
  activeHelpTab = tab || 'about';
  if (lang === 'ml' || lang === 'en') {
    activeHelpLang = lang;
  }
  const helpInstallBtn = document.getElementById('btn-help-install-app');
  if (helpInstallBtn) helpInstallBtn.classList.toggle('hidden', Boolean(isStandalone));
  renderHelpContent();
  modal.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

export { HELP_COPY };
