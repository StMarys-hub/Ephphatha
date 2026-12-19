/**
 * EPHPHATHA DOMAIN LAYER: 12 PERIODS OF SALVATION HISTORY & 365-DAY CURRICULUM ENGINE
 * Architecture: Pure Domain Logic (Zero UI / DOM coupling)
 */

import { DAILY_TITLES } from './dailyTitles.js';
import { BIY_PDF_PLAN_365, translatePassageRefToMalayalam } from './biyReadingPlan365.js';
import { YOUTUBE_365_MAP } from './youtubeBibleMap.js';

export const DEFAULT_PERIODS = [
  {
    id: 1, code: '01', name: 'Early World', name_ml: 'ആദിമ ലോകം',
    span: 'Genesis 1–11', span_ml: 'ഉൽപത്തി 1–11', day_start: 1, day_end: 5,
    theme: 'Creation & Fall', theme_ml: 'സൃഷ്ടിയും വീഴ്ചയും',
    accent_hex: '#5B8CAE', bg_soft_light: '#EEF4F8', bg_soft_dark: '#222B34',
    gdrive_folder: '/01_Early_World/',
    era_date: 'Primeval History (Creation – c. 2000 BC)',
    geography: 'Eden, Mesopotamia, Tigris & Euphrates Valley, Babel',
    lineage: 'Adam & Eve → Seth → Enoch → Noah → Shem'
  },
  {
    id: 2, code: '02', name: 'Patriarchs', name_ml: 'പിതാക്കന്മാർ',
    span: 'Genesis 12–50', span_ml: 'ഉൽപത്തി 12–50', day_start: 6, day_end: 26,
    theme: 'Covenant Fathers', theme_ml: 'ഉടമ്പടിയുടെ പിതാക്കന്മാർ',
    accent_hex: '#9E5B66', bg_soft_light: '#F6EEF0', bg_soft_dark: '#2E2328',
    gdrive_folder: '/02_Patriarchs/',
    era_date: 'c. 2000 – 1650 BC (Middle Bronze Age)',
    geography: 'Ur, Haran, Canaan (Shechem, Bethel, Hebron), Egypt',
    lineage: 'Abraham & Sarah → Isaac & Rebekah → Jacob (Israel) → 12 Tribes'
  },
  {
    id: 3, code: '03', name: 'Egypt & Exodus', name_ml: 'ഈജിപ്തും പുറപ്പാടും',
    span: 'Exodus 1–40', span_ml: 'പുറപ്പാട് 1–40', day_start: 27, day_end: 51,
    theme: 'Liberation & Law', theme_ml: 'വിമോചനവും നിയമവും',
    accent_hex: '#A85A5A', bg_soft_light: '#F7EFEF', bg_soft_dark: '#2F2325',
    gdrive_folder: '/03_Egypt_And_Exodus/',
    era_date: 'c. 15th–13th c. BC (Exodus Era)',
    geography: 'Goshen (Nile Delta), Red Sea, Mount Sinai (Horeb)',
    lineage: 'Levi → Kohath → Amram → Moses, Aaron & Miriam'
  },
  {
    id: 4, code: '04', name: 'Desert Wanderings', name_ml: 'മരുഭൂമിയിലെ യാത്ര',
    span: 'Numbers 1–36', span_ml: 'സംഖ്യ 1–36', day_start: 52, day_end: 80,
    theme: 'Wilderness Testing', theme_ml: 'മരുഭൂമിയിലെ പരീക്ഷണങ്ങൾ',
    accent_hex: '#9C7A5B', bg_soft_light: '#F5F0EB', bg_soft_dark: '#2D2824',
    gdrive_folder: '/04_Desert_Wanderings/',
    era_date: '40 Years in the Wilderness',
    geography: 'Sinai Wilderness, Kadesh-Barnea, Plains of Moab',
    lineage: 'Moses & Eleazar → Joshua & Caleb'
  },
  {
    id: 5, code: '05', name: 'Conquest & Judges', name_ml: 'കാനാൻ വിജയവും ന്യായാധിപന്മാരും',
    span: 'Joshua, Judges, 1 Sam 1–8 & John', span_ml: 'ജോഷ്വ, ന്യായാധിപന്മാർ, 1 സാമുവൽ 1–8, യോഹന്നാൻ', day_start: 81, day_end: 105,
    theme: 'Promised Land', theme_ml: 'വാഗ്ദത്ത ഭൂമി',
    accent_hex: '#578A66', bg_soft_light: '#EDF4EF', bg_soft_dark: '#222D27',
    gdrive_folder: '/05_Conquest_And_Judges/',
    era_date: 'c. 1220 – 1050 BC (Iron Age I)',
    geography: 'Jordan River, Jericho, Shiloh, Hill Country of Judah',
    lineage: 'Joshua → Deborah, Gideon, Samson → Ruth & Boaz → Samuel'
  },
  {
    id: 6, code: '06', name: 'Royal Kingdom', name_ml: 'രാജകീയ രാജ്യം',
    span: '1 Sam 9–31, 2 Sam, 1 Kgs 1–11 & Mark', span_ml: '1 സാമുവൽ 9–31, 2 സാമുവൽ, 1 രാജാക്കന്മാർ 1–11, മർക്കോസ്', day_start: 106, day_end: 161,
    theme: 'Davidic Throne', theme_ml: 'ദാവീദിന്റെ സിംഹാസനം',
    accent_hex: '#8C6278', bg_soft_light: '#F4EFF2', bg_soft_dark: '#2B2329',
    gdrive_folder: '/07_Royal_Kingdom/',
    era_date: 'c. 1050 – 930 BC (United Monarchy)',
    geography: 'Hebron, Jerusalem (City of David & Solomon’s Temple)',
    lineage: 'Saul → King David → King Solomon'
  },
  {
    id: 7, code: '07', name: 'Divided Kingdom', name_ml: 'വിഭജിക്കപ്പെട്ട രാജ്യം',
    span: '1 Kgs 12–22, 2 Kgs 1–17', span_ml: '1 രാജാക്കന്മാർ 12–22, 2 രാജാക്കന്മാർ 1–17', day_start: 162, day_end: 183,
    theme: 'North vs. South', theme_ml: 'ഇസ്രായേലും യൂദായും',
    accent_hex: '#6B7C8E', bg_soft_light: '#EFF2F5', bg_soft_dark: '#252A32',
    gdrive_folder: '/09_Divided_Kingdom/',
    era_date: '930 – 722 BC',
    geography: 'Samaria (North) & Jerusalem (South)',
    lineage: 'Rehoboam, Hezekiah (South) | Elijah, Elisha, Hosea, Amos (North)'
  },
  {
    id: 8, code: '08', name: 'Exile', name_ml: 'പ്രവാസം',
    span: '2 Kgs 18–25, Prophets, Tobit & Judith', span_ml: '2 രാജാക്കന്മാർ 18–25, പ്രവാചകന്മാർ, തോബിത്, യൂദിത്ത്', day_start: 184, day_end: 266,
    theme: 'Captivity & Hope', theme_ml: 'പ്രവാസവും പ്രത്യാശയും',
    accent_hex: '#5484A4', bg_soft_light: '#ECF2F7', bg_soft_dark: '#212A33',
    gdrive_folder: '/10_Exile/',
    era_date: '722 – 538 BC (Assyrian & Babylonian Captivities)',
    geography: 'Nineveh, Jerusalem, Babylon (Chebar Canal)',
    lineage: 'Josiah → Zedekiah | Prophets Isaiah, Jeremiah, Ezekiel, Daniel, Tobit'
  },
  {
    id: 9, code: '09', name: 'Return', name_ml: 'മടങ്ങിവരവ്',
    span: 'Ezra, Nehemiah, Esther', span_ml: 'എസ്രാ, നെഹെമിയ, എസ്തേർ', day_start: 267, day_end: 281,
    theme: 'Rebuilding Jerusalem', theme_ml: 'ജെറുസലേമിന്റെ പുനർനിർമ്മാണം',
    accent_hex: '#AE844B', bg_soft_light: '#F7F2EA', bg_soft_dark: '#2E2921',
    gdrive_folder: '/12_Return/',
    era_date: '538 – c. 400 BC (Persian Period)',
    geography: 'Babylon, Susa, Rebuilt Jerusalem & Second Temple',
    lineage: 'Zerubbabel, Ezra, Nehemiah, Esther, Haggai, Zechariah, Malachi'
  },
  {
    id: 10, code: '10', name: 'Maccabean Revolt', name_ml: 'മക്കബായ വിപ്ലവം',
    span: '1–2 Maccabees, Sirach, Wisdom', span_ml: '1–2 മക്കബായർ, പ്രഭാഷകൻ, ജ്ഞാനം', day_start: 282, day_end: 312,
    theme: 'Heroic Fidelity', theme_ml: 'ധീരമായ വിശ്വസ്തത',
    accent_hex: '#AC6E4E', bg_soft_light: '#F7EFEA', bg_soft_dark: '#2F2622',
    gdrive_folder: '/13_Maccabean_Revolt/',
    era_date: '167 – 63 BC (Crisis from 175 BC)',
    geography: 'Modin, Judea, Rededicated Temple in Jerusalem',
    lineage: 'Mattathias → Judas Maccabeus, Jonathan, Simon'
  },
  {
    id: 11, code: '11', name: 'Messianic Fulfillment', name_ml: 'മിശിഹായുടെ പൂർത്തീകരണം',
    span: 'Gospel of Luke 1–24', span_ml: 'ലൂക്കാ 1–24', day_start: 313, day_end: 321,
    theme: 'Christ the Redeemer', theme_ml: 'ക്രിസ്തു രക്ഷകൻ',
    accent_hex: '#A88948', bg_soft_light: '#F6F2E8', bg_soft_dark: '#2D2920',
    gdrive_folder: '/14_Messianic_Fulfillment/',
    era_date: 'c. 4 BC – AD 33',
    geography: 'Nazareth, Bethlehem, Sea of Galilee, Jerusalem, Golgotha',
    lineage: 'Jesus of Nazareth, Incarnate Word & Redeemer'
  },
  {
    id: 12, code: '12', name: 'The Church', name_ml: 'തിരുസഭ',
    span: 'Acts, Epistles, Revelation', span_ml: 'അപ്പ. പ്രവർത്തനങ്ങൾ, ലേഖനങ്ങൾ, വെളിപാട്', day_start: 322, day_end: 365,
    theme: 'Holy Spirit & Mission', theme_ml: 'പരിശുദ്ധാത്മാവും പ്രേഷിതദൗത്യവും',
    accent_hex: '#5D7FA8', bg_soft_light: '#EDF1F7', bg_soft_dark: '#222935',
    gdrive_folder: '/15_The_Church/',
    era_date: 'AD 33 – c. AD 95 (Apostolic Era & New Jerusalem)',
    geography: 'Jerusalem, Antioch, Corinth, Rome, Patmos',
    lineage: 'Peter, Paul, John & the Apostles → The Universal Church'
  }
];

/**
 * Authoritative 15-Folder Audio Hierarchy matching the official Bible in a Year Reading Plan PDF
 * (12 Salvation History Periods + 3 Messianic Checkpoints: John, Mark, Matthew).
 */
export const PDF_AUDIO_FOLDERS_15 = [
  { seq: 1, folder: '01_Early_World', local_folder: '1.Early World', name: 'Early World', day_start: 1, day_end: 5, is_checkpoint: false },
  { seq: 2, folder: '02_Patriarchs', local_folder: '2.Patriarchs', name: 'Patriarchs', day_start: 6, day_end: 26, is_checkpoint: false },
  { seq: 3, folder: '03_Egypt_And_Exodus', local_folder: '3.Egypt & Exodus', name: 'Egypt & Exodus', day_start: 27, day_end: 51, is_checkpoint: false },
  { seq: 4, folder: '04_Desert_Wanderings', local_folder: '4.Desert Wanderings', name: 'Desert Wanderings', day_start: 52, day_end: 80, is_checkpoint: false },
  { seq: 5, folder: '05_Conquest_And_Judges', local_folder: '5.Conquest and Judges', name: 'Conquest & Judges', day_start: 81, day_end: 98, is_checkpoint: false },
  { seq: 6, folder: '06_Messianic_Checkpoint_John', local_folder: '6.Messianic Checkpoint', name: 'Messianic Checkpoint (John)', day_start: 99, day_end: 105, is_checkpoint: true, gospel: 'John' },
  { seq: 7, folder: '07_Royal_Kingdom', local_folder: '7.Royal Kingdom', name: 'Royal Kingdom', day_start: 106, day_end: 153, is_checkpoint: false },
  { seq: 8, folder: '08_Messianic_Checkpoint_Mark', local_folder: '8.Messianic Checkpoint', name: 'Messianic Checkpoint (Mark)', day_start: 154, day_end: 161, is_checkpoint: true, gospel: 'Mark' },
  { seq: 9, folder: '09_Divided_Kingdom', local_folder: '9.Divided Kingdom', name: 'Divided Kingdom', day_start: 162, day_end: 183, is_checkpoint: false },
  { seq: 10, folder: '10_Exile', local_folder: '10.Exile', name: 'Exile', day_start: 184, day_end: 257, is_checkpoint: false },
  { seq: 11, folder: '11_Messianic_Checkpoint_Matthew', local_folder: '11.Messianic Checkpoint', name: 'Messianic Checkpoint (Matthew)', day_start: 258, day_end: 266, is_checkpoint: true, gospel: 'Matthew' },
  { seq: 12, folder: '12_Return', local_folder: '12.Return', name: 'Return', day_start: 267, day_end: 281, is_checkpoint: false },
  { seq: 13, folder: '13_Maccabean_Revolt', local_folder: '13.Maccabean Revolt', name: 'Maccabean Revolt', day_start: 282, day_end: 312, is_checkpoint: false },
  { seq: 14, folder: '14_Messianic_Fulfillment', local_folder: '14.Messianic Fulfillment', name: 'Messianic Fulfillment', day_start: 313, day_end: 321, is_checkpoint: false },
  { seq: 15, folder: '15_The_Church', local_folder: '15.The Church', name: 'The Church', day_start: 322, day_end: 365, is_checkpoint: false }
];

/**
 * The 6 Expanding Covenants of Salvation History (Couple -> Family -> Tribe -> Nation -> Kingdom -> Universal Church)
 */
export const SIX_COVENANTS = [
  { id: 1, mediator: 'Adam', mediator_ml: 'ആദം', scope: 'Couple', scope_ml: 'ദമ്പതികൾ', sign: 'Sabbath', ref: 'Gen 1–2', periodId: 1 },
  { id: 2, mediator: 'Noah', mediator_ml: 'നോഹ', scope: 'Family', scope_ml: 'കുടുംബം', sign: 'Rainbow', ref: 'Gen 9', periodId: 1 },
  { id: 3, mediator: 'Abraham', mediator_ml: 'അബ്രാഹം', scope: 'Tribe', scope_ml: 'ഗോത്രം', sign: 'Circumcision', ref: 'Gen 12–17', periodId: 2 },
  { id: 4, mediator: 'Moses', mediator_ml: 'മോശ', scope: 'Nation', scope_ml: 'ജനത', sign: 'Passover & Law', ref: 'Exod 19–24', periodId: 3 },
  { id: 5, mediator: 'David', mediator_ml: 'ദാവീദ്', scope: 'Kingdom', scope_ml: 'രാജ്യം', sign: 'Throne & Temple', ref: '2 Sam 7', periodId: 6 },
  { id: 6, mediator: 'Jesus', mediator_ml: 'യേശു', scope: 'Universal Church', scope_ml: 'തിരുസഭ', sign: 'New Covenant', ref: 'Luke 22', periodId: 11 }
];

/**
 * The 3 Gold Messianic Checkpoints woven into the 365-Day Reading Plan
 */
export const MESSIANIC_CHECKPOINTS = [
  {
    id: 'cp1',
    number: 1,
    afterPeriodId: 5,
    gospel: 'Gospel of John',
    gospel_ml: 'യോഹന്നാന്റെ സുവിശേഷം',
    day_start: 99,
    day_end: 105,
    summary: 'Pause in the Old Testament to meet Jesus, the Eternal Word (John 1–21).',
    summary_ml: 'പഴയനിയമ യാത്രയ്ക്കിടയിൽ നിത്യവചനമായ യേശുവിനെ കാണുന്ന ഘട്ടം (യോഹന്നാൻ 1–21).'
  },
  {
    id: 'cp2',
    number: 2,
    afterPeriodId: 6,
    gospel: 'Gospel of Mark',
    gospel_ml: 'മർക്കോസിന്റെ സുവിശേഷം',
    day_start: 154,
    day_end: 161,
    summary: 'Walk with Christ the Servant-King — including "Ephphatha!" on Day 157 (Mark 1–16).',
    summary_ml: 'ദാസനും രാജാവുമായ ക്രിസ്തുവിനൊപ്പം — 157-ാം ദിവസം “എഫ്ഫാത്താ!” (മർക്കോസ് 1–16).'
  },
  {
    id: 'cp3',
    number: 3,
    afterPeriodId: 8,
    gospel: 'Gospel of Matthew',
    gospel_ml: 'മത്തായിയുടെ സുവിശേഷം',
    day_start: 258,
    day_end: 266,
    summary: 'Discover Jesus as the promised Son of David fulfilling the Prophets (Matthew 1–28).',
    summary_ml: 'പ്രവാചകന്മാരുടെ വാഗ്ദാനങ്ങൾ നിറവേറ്റുന്ന ദാവീദിന്റെ പുത്രനായ യേശു (മത്തായി 1–28).'
  }
];

export const GOSPEL_CHECKPOINT_CONTEXT = {
  John: {
    era_date: 'c. AD 27–33 (Public Ministry & Passion; Prologue from Eternity, John 1:1–18)',
    geography: 'Bethany beyond the Jordan, Cana, Samaria, Galilee, Jerusalem & Golgotha',
    lineage: 'Jesus Christ, the Eternal Word (Logos) & Son of God',
    summary: (day) =>
      `Day ${day} (Messianic Checkpoint — Gospel of John): Contemplates Jesus Christ, the Eternal Word made flesh (John 1:14), through His Seven Signs, "I AM" discourses, Bread of Life teaching, High Priestly Prayer, Passion, and Resurrection.`,
    summary_ml:
      'മിശിഹാ ചെക്ക്‌പോയിന്റ് — വിശുദ്ധ യോഹന്നാന്റെ സുവിശേഷം (യോഹന്നാൻ 1–21): രക്ഷാകര ചരിത്രത്തിൽ, മാംസം ധരിച്ച നിത്യവചനമായ യേശുക്രിസ്തുവിന്റെ അടയാളങ്ങളും ("ഞാൻ ആകുന്നു" പ്രഭാഷണങ്ങളും) പീഡാനുഭവവും ഉത്ഥാനവും ധ്യാനിക്കുന്നു.'
  },
  Mark: {
    era_date: 'c. AD 27–33 (Galilean Ministry to Jerusalem)',
    geography: 'Jordan River, Capernaum, Sea of Galilee, Caesarea Philippi, Jerusalem & Golgotha',
    lineage: 'Jesus Christ, Suffering Servant & Son of God (Petrine Witness Tradition)',
    summary: (day) =>
      `Day ${day} (Messianic Checkpoint — Gospel of Mark): Proclaims the Gospel of Jesus Christ, the Son of God (Mark 1:1; 15:39), rooted in Simon Peter’s apostolic witness of the Suffering Servant who gives His life as a ransom for many (Mark 10:45).`,
    summary_ml:
      'മിശിഹാ ചെക്ക്‌പോയിന്റ് — വിശുദ്ധ മർക്കോസിന്റെ സുവിശേഷം (മർക്കോസ് 1–16): പത്രോസ് ശ്ലീഹായുടെ പ്രേഷിത സാക്ഷ്യത്തിലൂടെ, അനേകർക്കുവേണ്ടി മോചനദ്രവ്യമായി ജീവൻ നൽകുന്ന സഹനദാസനും ദൈവപുത്രനുമായ യേശുക്രിസ്തുവിനെ ധ്യാനിക്കുന്നു.'
  },
  Matthew: {
    era_date: 'c. 6–4 BC – AD 33 (Infancy under Herod through the Great Commission)',
    geography: 'Bethlehem, Nazareth, Capernaum, Sea of Galilee, Mount of Beatitudes, Jerusalem & Golgotha',
    lineage: 'Jesus Christ, Son of David & Son of Abraham (Matthew 1:1)',
    summary: (day) =>
      `Day ${day} (Messianic Checkpoint — Gospel of Matthew): Reveals Jesus Christ as the Son of David and Son of Abraham—the New Moses who fulfills the Law and the Prophets in the Sermon on the Mount (Matt 5–7) and commissions His Church to all nations (Matt 28:18–20).`,
    summary_ml:
      'മിശിഹാ ചെക്ക്‌പോയിന്റ് — വിശുദ്ധ മത്തായിയുടെ സുവിശേഷം (മത്തായി 1–28): അബ്രാഹത്തിന്റെയും ദാവീദിന്റെയും പുത്രനായ യേശുക്രിസ്തുവിലൂടെ നിയമവും പ്രവാചകന്മാരും പൂർത്തിയാകുന്നതും ഗിരിപ്രഭാഷണവും മഹാനിയോഗവും (മത്തായി 28) ധ്യാനിക്കുന്നു.'
  }
};

/**
 * Eye-Comfort Subdued Muted Indicators across all 12 Periods
 * Uses low-saturation muted pastels & soft jewel tones for gentle prolonged reading in Slate-Charcoal Dark Mode & Parchment Light Mode.
 */
export const PERIOD_THEME_TOKENS = {
  1: {
    light: { accent: '#3E6F8E', text: '#2F5770', bgSoft: '#ECF3F7' },
    dark:  { accent: '#6C9BB8', text: '#9CC0D6', bgSoft: 'rgba(108, 155, 184, 0.12)' }
  },
  2: {
    light: { accent: '#874C56', text: '#6E3B44', bgSoft: '#F5ECEE' },
    dark:  { accent: '#B57882', text: '#D4A5AD', bgSoft: 'rgba(181, 120, 130, 0.12)' }
  },
  3: {
    light: { accent: '#8F4B4B', text: '#733A3A', bgSoft: '#F6EDED' },
    dark:  { accent: '#B87474', text: '#D6A3A3', bgSoft: 'rgba(184, 116, 116, 0.12)' }
  },
  4: {
    light: { accent: '#826347', text: '#684E37', bgSoft: '#F4EFE9' },
    dark:  { accent: '#B39172', text: '#CFB59D', bgSoft: 'rgba(179, 145, 114, 0.12)' }
  },
  5: {
    light: { accent: '#447252', text: '#34593F', bgSoft: '#EBF2ED' },
    dark:  { accent: '#6D9E7B', text: '#9AC2A6', bgSoft: 'rgba(109, 158, 123, 0.12)' }
  },
  6: {
    // Period 6: Royal Kingdom — Warm subdued plum-burgundy (eye-comfort, zero harsh purple)
    light: { accent: '#7D5168', text: '#5E3B4E', bgSoft: '#F3ECF0' },
    dark:  { accent: '#B0849B', text: '#D4B4C5', bgSoft: 'rgba(176, 132, 155, 0.13)' }
  },
  7: {
    light: { accent: '#526273', text: '#3E4B59', bgSoft: '#EDF0F3' },
    dark:  { accent: '#8394A6', text: '#B0BDCB', bgSoft: 'rgba(131, 148, 166, 0.12)' }
  },
  8: {
    light: { accent: '#3E6B89', text: '#2E526B', bgSoft: '#EBF1F6' },
    dark:  { accent: '#6896B5', text: '#99BBD1', bgSoft: 'rgba(104, 150, 181, 0.12)' }
  },
  9: {
    light: { accent: '#8C6836', text: '#6E5027', bgSoft: '#F5EFE6' },
    dark:  { accent: '#BA9662', text: '#D6BC94', bgSoft: 'rgba(186, 150, 98, 0.12)' }
  },
  10: {
    light: { accent: '#8F593D', text: '#70442D', bgSoft: '#F5EDE8' },
    dark:  { accent: '#B88265', text: '#D4AC96', bgSoft: 'rgba(184, 130, 101, 0.12)' }
  },
  11: {
    light: { accent: '#876D35', text: '#695326', bgSoft: '#F4F0E6' },
    dark:  { accent: '#B59B60', text: '#D2BF92', bgSoft: 'rgba(181, 155, 96, 0.12)' }
  },
  12: {
    light: { accent: '#46658C', text: '#344D6B', bgSoft: '#EBF0F6' },
    dark:  { accent: '#7293BA', text: '#A1B9D6', bgSoft: 'rgba(114, 147, 186, 0.12)' }
  }
};

/**
 * Returns accessible contrast-optimized color tokens for a given period ID.
 */
export function getPeriodTokens(periodId, isDark = true) {
  const pId = Number(periodId) || 1;
  const pTokens = PERIOD_THEME_TOKENS[pId] || PERIOD_THEME_TOKENS[1];
  return isDark ? pTokens.dark : pTokens.light;
}

/**
 * Deterministically builds all 365 days of the curriculum, merging online overrides
 * from `schedule_manifest_v3.json` with algorithmic canonical mapping across the 12 periods.
 */
export function buildFull365Curriculum(manifestData = {}) {
  const manifestPeriodsById = new Map(
    (Array.isArray(manifestData.periods) ? manifestData.periods : []).map(p => [Number(p.id), p])
  );
  // Always enforce authoritative PDF day_start / day_end boundaries while preserving manifest metadata (e.g. gdrive_folder_id)
  const periods = DEFAULT_PERIODS.map(defP => {
    const ov = manifestPeriodsById.get(defP.id) || {};
    return {
      ...ov,
      ...defP,
      gdrive_folder_id: ov.gdrive_folder_id || defP.gdrive_folder_id || ''
    };
  });

  const featuredDays = manifestData.featured_days || {};
  const scheduleByDay = {};

  for (let day = 1; day <= 365; day++) {
    const period = periods.find(p => day >= p.day_start && day <= p.day_end) || periods[0];
    const dayOffsetInPeriod = day - period.day_start;
    const paddedDay = String(day).padStart(3, '0');
    const [pdfFirst, pdfSecond, pdfThird] = BIY_PDF_PLAN_365[day] || ['Genesis 1–2', '', 'Psalm 19'];
    const readings = {
      narrative: pdfFirst || '',
      narrative_ml: translatePassageRefToMalayalam(pdfFirst || ''),
      supplemental: pdfSecond || '',
      supplemental_ml: translatePassageRefToMalayalam(pdfSecond || ''),
      psalm_wisdom: pdfThird || '',
      psalm_wisdom_ml: translatePassageRefToMalayalam(pdfThird || '')
    };

    const ytRec = YOUTUBE_365_MAP?.[String(day)];
    const dailyTitle = DAILY_TITLES[day];
    const featured = featuredDays[String(day)] || null;
    const audioFolder = PDF_AUDIO_FOLDERS_15.find(f => day >= f.day_start && day <= f.day_end) || PDF_AUDIO_FOLDERS_15[0];
    const episodeTitleEn = ytRec?.episode_title || featured?.episode_title || dailyTitle?.en || `${period.name} — Day ${dayOffsetInPeriod + 1}`;
    const episodeTitleMl = featured?.episode_title_ml || dailyTitle?.ml || `${period.name_ml} — ദിവസം ${dayOffsetInPeriod + 1}`;

    const checkpointCtx = audioFolder.is_checkpoint ? GOSPEL_CHECKPOINT_CONTEXT[audioFolder.gospel] : null;
    const historicalContext = featured?.historical_context || (checkpointCtx
      ? {
          era_date: checkpointCtx.era_date,
          geography: checkpointCtx.geography,
          lineage: checkpointCtx.lineage,
          summary: typeof checkpointCtx.summary === 'function' ? checkpointCtx.summary(day) : checkpointCtx.summary,
          summary_ml: checkpointCtx.summary_ml,
          reflection_prompt: `As you meditate on ${pdfFirst}${pdfThird ? ' and ' + pdfThird : ''}, how is the Lord speaking "Ephphatha — Be Opened" into your life today?`
        }
      : {
          era_date: period.era_date,
          geography: period.geography,
          lineage: period.lineage,
          summary: `Day ${day} continues the ${period.name} narrative (${period.span}), illuminating the theme of ${period.theme} within the unfolding covenant plan of Salvation History.`,
          summary_ml: `രക്ഷാകര ചരിത്രത്തിലെ '${period.name_ml}' (${period.span_ml}) കാലഘട്ടത്തിലൂടെയുള്ള ${day}-ാം ദിവസത്തെ വായനയും ധ്യാനവും.`,
          reflection_prompt: `As you meditate on ${pdfFirst}${pdfThird ? ' and ' + pdfThird : ''}, how is the Lord speaking "Ephphatha — Be Opened" into your life today?`
        });

    scheduleByDay[day] = {
      ...(featured || {}),
      day_number: day,
      period_id: period.id,
      period,
      audio_folder: audioFolder.folder,
      messianic_checkpoint: audioFolder.is_checkpoint ? { name: audioFolder.name, gospel: audioFolder.gospel, folder: audioFolder.folder } : null,
      episode_title: episodeTitleEn,
      episode_title_ml: episodeTitleMl,
      readings,
      gdrive_audio_file_id: featured?.gdrive_audio_file_id || `1Ephphatha_Day_${paddedDay}_${period.code}_64kbps_HEAAC`,
      audio_duration_sec: featured?.audio_duration_sec || (1200 + ((day * 37) % 420)),
      historical_context: historicalContext
    };
  }

  return { periods, scheduleByDay };
}

/**
 * Grace-First Streak Engine
 * Computes active reading streak, Grace Shield protection (prevents punitive streak loss
 * on a missed day), and overall 365-day progress metrics.
 */
export function calculateGraceStreak(completedDaysMap = {}, currentSelectedDay = 1) {
  const completedNumbers = Object.keys(completedDaysMap)
    .filter(k => completedDaysMap[k]?.completed)
    .map(Number)
    .sort((a, b) => a - b);

  const totalCompleted = completedNumbers.length;
  const percentComplete = Math.min(100, Number(((totalCompleted / 365) * 100).toFixed(1)));

  if (totalCompleted === 0) {
    return {
      streakDays: 0,
      totalCompleted: 0,
      percentComplete: 0,
      graceShieldsAvailable: 2,
      graceShieldActiveToday: false,
      nextRecommendedDay: 1
    };
  }

  // Count consecutive or 1-day-grace-bridged streak from highest completed day backwards
  let streak = 1;
  let graceUsed = 0;
  for (let i = completedNumbers.length - 1; i > 0; i--) {
    const diff = completedNumbers[i] - completedNumbers[i - 1];
    if (diff === 1) {
      streak++;
    } else if (diff === 2 && graceUsed < 2) {
      // Grace Shield bridges a 1-day gap without breaking the believer's encouragement!
      streak++;
      graceUsed++;
    } else {
      break;
    }
  }

  const maxDay = completedNumbers[completedNumbers.length - 1];
  const nextRecommendedDay = Math.min(365, maxDay + 1);

  return {
    streakDays: streak,
    totalCompleted,
    percentComplete,
    graceShieldsAvailable: Math.max(0, 2 - graceUsed),
    graceShieldActiveToday: graceUsed > 0,
    nextRecommendedDay
  };
}

