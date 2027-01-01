/**
 * EPHPHATHA DOMAIN LAYER: CATHOLIC MEMBER INTERCESSORY PRAYER ENGINE
 * Architecture: Pure Domain Logic (Zero DOM / Network coupling, 100% Offline-Ready)
 *
 * Crafted with Catholic liturgical & pastoral theology (CCC 2634–2636):
 *  - Turns a fellowship "Pray" tap into a genuine 1–2 line intercessory prayer
 *  - Provides 17 distinct Catholic prayers for every day (1..365):
 *      • 3 distinct Salvation History Period / Messianic Checkpoint prayers (45 unique period prayers across 15 eras)
 *      • 4 Scripture-reading intercessory prayers weaving in the member's exact Day passage
 *      • 6 Personal-Touch pastoral prayers (Home & Family, Daily Work, Unspoken Intentions, Health, Gratitude, Mother Mary's Mantle)
 *      • 4 personal Scriptural & Spirit blessings naming the member
 *  - Guarantees different members reading the SAME Day receive DIFFERENT prayers via
 *    member-salted selection + active-group collision avoidance (`excludeTemplateKeys`).
 */

import { DEFAULT_PERIODS, PDF_AUDIO_FOLDERS_15 } from './periods.js';

/**
 * 15 Salvation History Periods & Messianic Checkpoints, each with 3 distinct Catholic prayer voices
 * so multiple fellow group members reading the same day/period never hear the same repeated prayer.
 */
function possessiveEn(name) {
  const s = String(name || '');
  return /[sS]$/.test(s) ? `${s}’` : `${s}’s`;
}

const PERIOD_INTERCESSORY_PRAYERS = {
  '01_Early_World': {
    labelEn: 'Early World',
    labelMl: 'ആദിമ ലോകം',
    templates: [
      {
        suffix: 'a',
        source: 'cf. Gen 1:2',
        en: (name, passage) =>
          `Creator God, breathe Your Spirit upon ${name} in ${passage} today; renew ${name} in Your image and light. Amen.`,
        ml: (name, passageMl) =>
          `സ്രഷ്ടാവായ ദൈവമേ, ഇന്ന് ${passageMl} ധ്യാനിക്കുന്ന ${name}-ൽ അങ്ങയുടെ ആത്മാവിനെ വർഷിച്ച് അങ്ങയുടെ പ്രകാശത്തിൽ നയിക്കണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'b',
        source: 'cf. Gen 1:31',
        en: (name, passage) =>
          `Heavenly Father, as ${name} ponders ${passage} today, fill ${name} with wonder at Your goodness and covenant mercy. Amen.`,
        ml: (name, passageMl) =>
          `സ്വർഗ്ഗീയ പിതാവേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-നെ അങ്ങയുടെ നന്മയിലും ഉടമ്പടിക്കരുണയിലും നിറയ്ക്കണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'c',
        source: 'cf. Gen 9:13',
        en: (name, passage) =>
          `Merciful Lord, place Your rainbow of promise over ${name} through ${passage} today, guarding ${name} in steadfast peace. Amen.`,
        ml: (name, passageMl) =>
          `കരുണാമയനായ കർത്താവേ, ഇന്ന് ${passageMl} ധ്യാനിക്കുന്ന ${name}-ന്റെ മേൽ അങ്ങയുടെ വാഗ്ദാനത്തിന്റെ സമാധാനം വർഷിക്കണമേ. ആമ്മേൻ.`
      }
    ]
  },
  '02_Patriarchs': {
    labelEn: 'Patriarchs',
    labelMl: 'പിതാക്കന്മാർ',
    templates: [
      {
        suffix: 'a',
        source: 'cf. Gen 15:6',
        en: (name, passage) =>
          `Heavenly Father, as ${name} walks with the Patriarchs in ${passage} today, bless ${name} with Abraham’s steadfast faith and peace. Amen.`,
        ml: (name, passageMl) =>
          `സ്വർഗ്ഗീയ പിതാവേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-ന് അബ്രഹാമിന്റെ ഉറച്ച വിശ്വാസവും സമാധാനവും നൽകണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'b',
        source: 'cf. Gen 28:15',
        en: (name, passage) =>
          `God of Abraham, Isaac, and Jacob, walk closely beside ${name} through ${passage} today and guard every step in Your grace. Amen.`,
        ml: (name, passageMl) =>
          `അബ്രഹാമിന്റെയും ഇസഹാക്കിന്റെയും യാക്കോബിന്റെയും ദൈവമേ, ഇന്ന് ${passageMl} ധ്യാനിക്കുന്ന ${name}-ന്റെ ഓരോ ചുവടും അങ്ങയുടെ കൃപയാൽ കാക്കണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'c',
        source: 'cf. Gen 50:20',
        en: (name, passage) =>
          `Lord of Providence, weave every joy and trial for ${name} into grace as ${name} meditates on ${passage} today. Amen.`,
        ml: (name, passageMl) =>
          `ദൈവപരിപാലനയുടെ കർത്താവേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-ന്റെ ജീവിതത്തിലെ ഓരോ അനുഭവവും അനുഗ്രഹമാക്കി മാറ്റണമേ. ആമ്മേൻ.`
      }
    ]
  },
  '03_Egypt_And_Exodus': {
    labelEn: 'Egypt & Exodus',
    labelMl: 'ഈജിപ്തും പുറപ്പാടും',
    templates: [
      {
        suffix: 'a',
        source: 'cf. Exod 13:21',
        en: (name, passage) =>
          `Lord of the Covenant, lead ${name} by Your pillar of light through ${passage} today, into the freedom of Christ our Passover. Amen.`,
        ml: (name, passageMl) =>
          `ഉടമ്പടിയുടെ കർത്താവേ, ഇന്ന് ${passageMl} ധ്യാനിക്കുന്ന ${name}-നെ അങ്ങയുടെ പ്രകാശസ്തംഭത്താൽ നയിച്ച് ക്രിസ്തുവിന്റെ സ്വാതന്ത്ര്യത്തിൽ നിറയ്ക്കണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'b',
        source: 'cf. Exod 3:14',
        en: (name, passage) =>
          `Living God of the Burning Bush, reveal Your holy presence to ${name} in ${passage} today and steady ${possessiveEn(name)} heart in trust. Amen.`,
        ml: (name, passageMl) =>
          `എരിയുന്ന മുൾപ്പടർപ്പിൽ പ്രത്യക്ഷനായ ദൈവമേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-ന് അങ്ങയുടെ വിശുദ്ധ സാന്നിധ്യം വെളിപ്പെടുത്തണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'c',
        source: 'cf. Exod 15:2',
        en: (name, passage) =>
          `Lord our Strength and Song, deliver ${name} from every worry through ${passage} today and fill ${name} with grateful joy. Amen.`,
        ml: (name, passageMl) =>
          `ഞങ്ങളുടെ ബലവും കീർത്തനവുമായ കർത്താവേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-നെ എല്ലാ ഉത്കണ്ഠകളിൽ നിന്നും മോചിപ്പിച്ച് സന്തോഷം നൽകണമേ. ആമ്മേൻ.`
      }
    ]
  },
  '04_Desert_Wanderings': {
    labelEn: 'Desert Wanderings',
    labelMl: 'മരുഭൂമിയിലെ യാത്ര',
    templates: [
      {
        suffix: 'a',
        source: 'cf. Num 11 / John 6',
        en: (name, passage) =>
          `Faithful Shepherd, nourish ${name} with daily Bread from heaven through ${passage}, and keep ${name} steadfast in every season. Amen.`,
        ml: (name, passageMl) =>
          `വിശ്വസ്തനായ ഇടയനേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-നെ സ്വർഗ്ഗീയ മന്നയാൽ പോഷിപ്പിച്ച് എല്ലാ യാത്രകളിലും ഉറപ്പോടെ കാക്കണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'b',
        source: 'cf. Num 14:24',
        en: (name, passage) =>
          `Patient Lord, grant ${name} a trusting spirit like Caleb and Joshua in ${passage} today, even when the path feels long. Amen.`,
        ml: (name, passageMl) =>
          `ക്ഷമാശീലനായ കർത്താവേ, ഇന്ന് ${passageMl} ധ്യാനിക്കുന്ന ${name}-ന് ദീർഘമായ വഴികളിലും തളരാത്ത വിശ്വാസത്തിന്റെ ആത്മാവിനെ നൽകണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'c',
        source: 'cf. Num 21:9',
        en: (name, passage) =>
          `Lord Jesus, lift ${possessiveEn(name)} gaze to Your saving Cross through ${passage} today, bringing healing and quiet renewal. Amen.`,
        ml: (name, passageMl) =>
          `കർത്താവായ യേശുവേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-ന്റെ ദൃഷ്ടികൾ അങ്ങയുടെ രക്ഷാകരമായ കുരിശിലേക്ക് ഉയർത്തി സൗഖ്യവും നവീകരണവും നൽകണമേ. ആമ്മേൻ.`
      }
    ]
  },
  '05_Conquest_And_Judges': {
    labelEn: 'Conquest & Judges',
    labelMl: 'കാനാൻ വിജയം',
    templates: [
      {
        suffix: 'a',
        source: 'cf. Josh 1:9',
        en: (name, passage) =>
          `Lord of Hosts, grant ${name} Joshua’s quiet courage in ${passage} today; stay beside ${name} wherever the day leads. Amen.`,
        ml: (name, passageMl) =>
          `സൈന്യങ്ങളുടെ കർത്താവേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-ന് ജോഷ്വായുടെ ധൈര്യവും ശക്തിയും നൽകി കൂടെ നടക്കണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'b',
        source: 'cf. Josh 24:15',
        en: (name, passage) =>
          `Faithful God, bless ${name} and ${possessiveEn(name)} household through ${passage} today with joyful devotion to serve You alone. Amen.`,
        ml: (name, passageMl) =>
          `വിശ്വസ്തനായ ദൈവമേ, ഇന്ന് ${passageMl} ധ്യാനിക്കുന്ന ${name}-നെയും കുടുംബത്തെയും അങ്ങയെ മാത്രം സേവിക്കാനുള്ള ഭക്തിയാൽ അനുഗ്രഹിക്കണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'c',
        source: 'cf. 1 Sam 3:10',
        en: (name, passage) =>
          `Lord who calls by name, give ${name} Samuel’s listening heart in ${passage} today: “Speak, Lord, Your servant is listening.” Amen.`,
        ml: (name, passageMl) =>
          `പേരുചൊല്ലി വിളിക്കുന്ന കർത്താവേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-ന് സാമുവലിനെപ്പോലെ അങ്ങയുടെ സ്വരം ശ്രവിക്കുന്ന ഹൃദയം നൽകണമേ. ആമ്മേൻ.`
      }
    ]
  },
  '06_Messianic_Checkpoint_John': {
    labelEn: 'Gospel of John',
    labelMl: 'യോഹന്നാന്റെ സുവിശേഷം',
    templates: [
      {
        suffix: 'a',
        source: 'cf. John 15:5',
        en: (name, passage) =>
          `Lord Jesus, Eternal Word, let ${name} abide deeply in Your love through ${passage} today and be filled with Your living peace. Amen.`,
        ml: (name, passageMl) =>
          `നിത്യവചനമായ യേശുവേ, ഇന്ന് ${passageMl} ധ്യാനിക്കുന്ന ${name}-നെ അങ്ങയുടെ സ്നേഹത്തിലും സമാധാനത്തിലും ആഴത്തിൽ വസിപ്പിക്കണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'b',
        source: 'cf. John 8:12',
        en: (name, passage) =>
          `Christ, Light of the World, shine brightly upon ${name} in ${passage} today so no shadow can dim ${possessiveEn(name)} hope. Amen.`,
        ml: (name, passageMl) =>
          `ലോകത്തിന്റെ പ്രകാശമായ ക്രിസ്തുവേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-ന്റെ മേൽ അങ്ങയുടെ വെളിച്ചം പ്രകാശിപ്പിച്ച് പ്രത്യാശ വർദ്ധിപ്പിക്കണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'c',
        source: 'cf. John 6:35',
        en: (name, passage) =>
          `Jesus, Bread of Life, satisfy the deepest hunger of ${possessiveEn(name)} soul through ${passage} today with Your Eucharistic grace. Amen.`,
        ml: (name, passageMl) =>
          `ജീവന്റെ അപ്പമായ യേശുവേ, ഇന്ന് ${passageMl} ധ്യാനിക്കുന്ന ${name}-ന്റെ ആത്മാവിന്റെ ദാഹം അങ്ങയുടെ ദിവ്യകൃപയാൽ തൃപ്തിപ്പെടുത്തണമേ. ആമ്മേൻ.`
      }
    ]
  },
  '07_Royal_Kingdom': {
    labelEn: 'Royal Kingdom',
    labelMl: 'രാജകീയ രാജ്യം',
    templates: [
      {
        suffix: 'a',
        source: 'cf. Ps 51:10',
        en: (name, passage) =>
          `Christ our King, form in ${name} a heart after Your own heart through ${passage} today, rich in wisdom and mercy. Amen.`,
        ml: (name, passageMl) =>
          `രാജാവായ ക്രിസ്തുവേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-ൽ അങ്ങയുടെ ഹൃദയത്തിന് ഇണങ്ങിയ ജ്ഞാനവും കരുണയും നിറയ്ക്കണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'b',
        source: 'cf. 1 Kgs 3:9',
        en: (name, passage) =>
          `Lord of Wisdom, grant ${name} Solomon’s discerning heart in ${passage} today to recognize Your gentle will in every choice. Amen.`,
        ml: (name, passageMl) =>
          `ജ്ഞാനത്തിന്റെ കർത്താവേ, ഇന്ന് ${passageMl} ധ്യാനിക്കുന്ന ${name}-ന് സോളമനെപ്പോലെ വിവേകമുള്ള ഹൃദയം നൽകണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'c',
        source: 'cf. Ps 23:1',
        en: (name, passage) =>
          `Good Shepherd, refresh ${name} beside quiet waters through ${passage} today and anoint ${name} with gladness. Amen.`,
        ml: (name, passageMl) =>
          `നല്ല ഇടയനായ കർത്താവേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-നെ ശാന്തമായ ജലാശയക്കരയിൽ നയിച്ച് ആനന്ദത്താൽ അഭിഷേകം ചെയ്യണമേ. ആമ്മേൻ.`
      }
    ]
  },
  '08_Messianic_Checkpoint_Mark': {
    labelEn: 'Gospel of Mark',
    labelMl: 'മർക്കോസിന്റെ സുവിശേഷം',
    templates: [
      {
        suffix: 'a',
        source: 'Mark 7:34',
        en: (name, passage) =>
          `Lord Jesus, speak “Ephphatha — Be Opened” over ${name} in ${passage} today, opening ears and heart to follow You with joy. Amen.`,
        ml: (name, passageMl) =>
          `കർത്താവായ യേശുവേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-ന്റെ മേൽ “എഫ്ഫാത്താ — തുറക്കപ്പെടട്ടെ” എന്ന് അരുളിച്ചെയ്ത് ഹൃദയം തുറക്കണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'b',
        source: 'cf. Mark 4:39',
        en: (name, passage) =>
          `Jesus, Master of wind and sea, speak “Peace, be still” over every storm around ${name} as ${name} reads ${passage} today. Amen.`,
        ml: (name, passageMl) =>
          `കാറ്റിനെയും കടലിനെയും ശാന്തമാക്കുന്ന യേശുവേ, ഇന്ന് ${passageMl} ധ്യാനിക്കുന്ന ${name}-ന്റെ ജീവിതത്തിലെ എല്ലാ കൊടുങ്കാറ്റുകളിലും സമാധാനം നൽകണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'c',
        source: 'cf. Mark 10:45',
        en: (name, passage) =>
          `Christ the Servant-King, strengthen ${name} in humble love through ${passage} today and walk closely beside ${name}. Amen.`,
        ml: (name, passageMl) =>
          `ദാസനും രാജാവുമായ ക്രിസ്തുവേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-നെ വിനയപൂർവ്വമായ സ്നേഹത്തിൽ ശക്തിപ്പെടുത്തി കൂടെ നടക്കണമേ. ആമ്മേൻ.`
      }
    ]
  },
  '09_Divided_Kingdom': {
    labelEn: 'Divided Kingdom',
    labelMl: 'വിഭജിക്കപ്പെട്ട രാജ്യം',
    templates: [
      {
        suffix: 'a',
        source: 'cf. 1 Kgs 19:12',
        en: (name, passage) =>
          `God of Elijah, help ${name} hear Your gentle whisper in ${passage} today, and guard ${name} in undivided devotion to You. Amen.`,
        ml: (name, passageMl) =>
          `ഏലിയായുടെ ദൈവമേ, ഇന്ന് ${passageMl} ധ്യാനിക്കുന്ന ${name}-ന് അങ്ങയുടെ ശാന്തസ്വരം കേൾക്കാനും അങ്ങയോട് വിശ്വസ്തത പുലർത്താനും കൃപ നൽകണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'b',
        source: 'cf. 1 Kgs 19:7',
        en: (name, passage) =>
          `Merciful Father, renew ${possessiveEn(name)} strength when the journey feels heavy, as ${name} meditates on ${passage} today. Amen.`,
        ml: (name, passageMl) =>
          `കരുണാമയനായ പിതാവേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-ന് യാത്രയിൽ തളർച്ച തോന്നുമ്പോൾ പുതിയ ബലവും ആശ്വാസവും നൽകണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'c',
        source: 'cf. 2 Kgs 6:17',
        en: (name, passage) =>
          `Lord of Heaven, open ${possessiveEn(name)} eyes through ${passage} today to see Your unseen protection surrounding ${name} in love. Amen.`,
        ml: (name, passageMl) =>
          `സ്വർഗ്ഗത്തിന്റെ കർത്താവേ, ഇന്ന് ${passageMl} ധ്യാനിക്കുന്ന ${name}-ന് അങ്ങയുടെ അദൃശ്യമായ സംരക്ഷണം തിരിച്ചറിയാൻ കണ്ണുകൾ തുറക്കണമേ. ആമ്മേൻ.`
      }
    ]
  },
  '10_Exile': {
    labelEn: 'Exile',
    labelMl: 'പ്രവാസം',
    templates: [
      {
        suffix: 'a',
        source: 'cf. Jer 29:11',
        en: (name, passage) =>
          `God of all consolation, surround ${name} with prophetic hope in ${passage} today, and send Your angels to guard ${name} on every path. Amen.`,
        ml: (name, passageMl) =>
          `എല്ലാ ആശ്വാസത്തിന്റെയും ദൈവമേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-നെ പ്രത്യാശയാലും മാലാഖമാരുടെ കാവലാലും പൊതിയണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'b',
        source: 'cf. Isa 40:31',
        en: (name, passage) =>
          `Everlasting God, renew ${name} on eagles’ wings through ${passage} today so ${name} may walk in peace and never grow weary. Amen.`,
        ml: (name, passageMl) =>
          `നിത്യനായ ദൈവമേ, ഇന്ന് ${passageMl} ധ്യാനിക്കുന്ന ${name}-നെ കഴുകനെപ്പോലെ ചിറകടിച്ചുയരാൻ പുതിയ ശക്തിയാൽ നവീകരിക്കണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'c',
        source: 'cf. Tob 5:17',
        en: (name, passage) =>
          `Lord of Mercy, send St. Raphael’s healing companionship to ${name} through ${passage} today, bringing light and joy to ${possessiveEn(name)} home. Amen.`,
        ml: (name, passageMl) =>
          `കരുണയുടെ കർത്താവേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-നും കുടുംബത്തിനും വിശുദ്ധ റഫായേൽ മാലാഖയുടെ കാവലും സൗഖ്യവും നൽകണമേ. ആമ്മേൻ.`
      }
    ]
  },
  '11_Messianic_Checkpoint_Matthew': {
    labelEn: 'Gospel of Matthew',
    labelMl: 'മത്തായിയുടെ സുവിശേഷം',
    templates: [
      {
        suffix: 'a',
        source: 'cf. Matt 1:23',
        en: (name, passage) =>
          `Emmanuel, God-with-us, bless ${name} through ${passage} today with the grace of the Beatitudes and peace in home and heart. Amen.`,
        ml: (name, passageMl) =>
          `നമ്മോടുകൂടെയുള്ള ദൈവമായ ഇമ്മാനുവേലേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-നെയും കുടുംബത്തെയും സുവിശേഷഭാഗ്യങ്ങളാൽ അനുഗ്രഹിക്കണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'b',
        source: 'cf. Matt 11:28',
        en: (name, passage) =>
          `Gentle and humble Jesus, give ${name} deep rest in Your Sacred Heart as ${name} ponders ${passage} today. Amen.`,
        ml: (name, passageMl) =>
          `ശാന്തശീലനും വിനീതഹൃദയനുമായ യേശുവേ, ഇന്ന് ${passageMl} ധ്യാനിക്കുന്ന ${name}-ന് അങ്ങയുടെ തിരുഹൃദയത്തിൽ ആഴമായ ആശ്വാസം നൽകണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'c',
        source: 'cf. Matt 28:20',
        en: (name, passage) =>
          `Risen Christ, remind ${name} through ${passage} today that You are with ${name} always, even to the end of the age. Amen.`,
        ml: (name, passageMl) =>
          `ഉത്ഥിതനായ ക്രിസ്തുവേ, യുഗാന്ത്യം വരെ അങ്ങ് എന്നും കൂടെയുണ്ടെന്ന വാഗ്ദാനം ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-ന് ഉറപ്പാക്കണമേ. ആമ്മേൻ.`
      }
    ]
  },
  '12_Return': {
    labelEn: 'Return',
    labelMl: 'മടങ്ങിവരവ്',
    templates: [
      {
        suffix: 'a',
        source: 'cf. Neh 8:10',
        en: (name, passage) =>
          `Lord of renewal, let the joy of the Lord be strength for ${name} in ${passage} today, rebuilding every hope in Your grace. Amen.`,
        ml: (name, passageMl) =>
          `നവീകരണത്തിന്റെ കർത്താവേ, ഇന്ന് ${passageMl} ധ്യാനിക്കുന്ന ${name}-ന് കർത്താവിന്റെ സന്തോഷം ശക്തിയായി മാറട്ടെ. ആമ്മേൻ.`
      },
      {
        suffix: 'b',
        source: 'cf. Esth 4:14',
        en: (name, passage) =>
          `Gracious God, grant ${name} Queen Esther’s courageous trust through ${passage} today, knowing You guide ${name} for such a time as this. Amen.`,
        ml: (name, passageMl) =>
          `കൃപാനിധിയായ ദൈവമേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-ന് എസ്തേറിന്റെ ധീരമായ ആശ്രയവും ദൈവപരിപാലനയുടെ ഉറപ്പും നൽകണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'c',
        source: 'cf. Ezra 7:10',
        en: (name, passage) =>
          `Heavenly Father, keep Your gracious hand upon ${name} in ${passage} today as ${name} seeks and lives Your holy Word. Amen.`,
        ml: (name, passageMl) =>
          `സ്വർഗ്ഗീയ പിതാവേ, ഇന്ന് ${passageMl} ധ്യാനിക്കുന്ന ${name}-ന്റെ മേൽ അങ്ങയുടെ അനുഗ്രഹഹസ്തം എന്നും വസിക്കട്ടെ. ആമ്മേൻ.`
      }
    ]
  },
  '13_Maccabean_Revolt': {
    labelEn: 'Maccabean Revolt',
    labelMl: 'മക്കബായ വിപ്ലവം',
    templates: [
      {
        suffix: 'a',
        source: 'cf. Wis 7:7',
        en: (name, passage) =>
          `Lord of Wisdom, strengthen ${name} with heroic fidelity through ${passage} today, and illuminate every choice with Your Spirit. Amen.`,
        ml: (name, passageMl) =>
          `ജ്ഞാനത്തിന്റെ കർത്താവേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-ന് ധീരമായ വിശ്വസ്തതയും പരിശുദ്ധാത്മാവിന്റെ വെളിച്ചവും നൽകണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'b',
        source: 'cf. Sir 2:6',
        en: (name, passage) =>
          `Faithful Lord, anchor ${name} in steadfast trust through ${passage} today; reward ${possessiveEn(name)} perseverance with enduring peace. Amen.`,
        ml: (name, passageMl) =>
          `വിശ്വസ്തനായ കർത്താവേ, ഇന്ന് ${passageMl} ധ്യാനിക്കുന്ന ${name}-നെ അചഞ്ചലമായ ആശ്രയത്തിൽ ഉറപ്പിച്ച് ശാശ്വതസമാധാനം നൽകണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'c',
        source: 'cf. Wis 3:1',
        en: (name, passage) =>
          `Eternal Father, hold ${name} safely in Your loving hand through ${passage} today and fill ${name} with serene courage. Amen.`,
        ml: (name, passageMl) =>
          `നിത്യപിതാവേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-നെ അങ്ങയുടെ സ്നേഹകരങ്ങളിൽ സുരക്ഷിതമായി കാത്തുസൂക്ഷിക്കണമേ. ആമ്മേൻ.`
      }
    ]
  },
  '14_Messianic_Fulfillment': {
    labelEn: 'Gospel of Luke',
    labelMl: 'ലൂക്കായുടെ സുവിശേഷം',
    templates: [
      {
        suffix: 'a',
        source: 'cf. Luke 24:32',
        en: (name, passage) =>
          `Risen Lord, walk with ${name} as on the road to Emmaus in ${passage} today, setting ${possessiveEn(name)} heart aflame with Your Word. Amen.`,
        ml: (name, passageMl) =>
          `ഉത്ഥിതനായ കർത്താവേ, എമ്മാവൂസ് വഴിയിലെന്നപോലെ ഇന്ന് ${passageMl} ധ്യാനിക്കുന്ന ${name}-നോടൊപ്പം നടന്ന് ഹൃദയം വചനത്താൽ ജ്വലിപ്പിക്കണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'b',
        source: 'cf. Luke 1:38',
        en: (name, passage) =>
          `Lord Jesus, through Our Lady’s intercession in ${passage} today, grant ${name} a joyful, trusting “yes” to Your holy will. Amen.`,
        ml: (name, passageMl) =>
          `കർത്താവായ യേശുവേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-ന് പരിശുദ്ധ അമ്മയുടെ മധ്യസ്ഥതയാൽ അങ്ങയുടെ തിരുഹിതത്തിന് സന്തോഷത്തോടെ “ആമ്മേൻ” പറയാൻ കൃപ നൽകണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'c',
        source: 'cf. Luke 15:20',
        en: (name, passage) =>
          `Father of Mercies, embrace ${name} with tender compassion through ${passage} today and fill ${name} with the joy of Your Gospel. Amen.`,
        ml: (name, passageMl) =>
          `കരുണയുടെ പിതാവേ, ഇന്ന് ${passageMl} ധ്യാനിക്കുന്ന ${name}-നെ അങ്ങയുടെ ആർദ്രസ്നേഹത്താൽ ആശ്ലേഷിച്ച് സുവിശേഷാനന്ദം നൽകണമേ. ആമ്മേൻ.`
      }
    ]
  },
  '15_The_Church': {
    labelEn: 'The Church',
    labelMl: 'തിരുസഭ',
    templates: [
      {
        suffix: 'a',
        source: 'cf. Acts 2:42',
        en: (name, passage) =>
          `Come, Holy Spirit, kindle Pentecost grace in ${name} through ${passage} today, uniting ${name} with the Communion of Saints. Amen.`,
        ml: (name, passageMl) =>
          `പരിശുദ്ധാത്മാവേ എഴുന്നള്ളി വരണമേ; ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-നെ പെന്തക്കുസ്താ കൃപയാലും വിശുദ്ധരുടെ കൂട്ടായ്മയാലും നിറയ്ക്കണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'b',
        source: 'cf. Rom 8:28',
        en: (name, passage) =>
          `Lord Jesus, through ${passage} today, pour out Your Spirit of peace upon ${name} and make all things work together for good. Amen.`,
        ml: (name, passageMl) =>
          `കർത്താവായ യേശുവേ, ഇന്ന് ${passageMl} ധ്യാനിക്കുന്ന ${name}-ൽ സമാധാനത്തിന്റെ ആത്മാവിനെ വർഷിച്ച് സകലതും നന്മയ്ക്കായി പരിണമിപ്പിക്കണമേ. ആമ്മേൻ.`
      },
      {
        suffix: 'c',
        source: 'cf. Rev 21:5',
        en: (name, passage) =>
          `Christ, Alpha and Omega, make all things new in ${name} through ${passage} today, anchoring ${name} in everlasting hope. Amen.`,
        ml: (name, passageMl) =>
          `ആൽഫയും ഒമേഗയുമായ ക്രിസ്തുവേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-ൽ സകലതും നവീകരിച്ച് നിത്യപ്രത്യാശയിൽ ഉറപ്പിക്കണമേ. ആമ്മേൻ.`
      }
    ]
  }
};

/**
 * 4 additional Reading-Anchored Catholic prayers (weave in the member's exact Day passage)
 */
const UNIVERSAL_READING_PRAYERS = [
  {
    key: 'reading:ephphatha',
    eyebrowEn: (name, day) => `Ephphatha Prayer for ${name} · Day ${day}`,
    eyebrowMl: (name, day) => `${name}-നുള്ള എഫ്ഫാത്താ പ്രാർത്ഥന · ദിവസം ${day}`,
    sourceTag: (passage) => `Mark 7:34 · ${passage}`,
    en: (name, passage) =>
      `Lord Jesus, speak “Ephphatha” over ${name} in ${passage} today, opening mind and heart to Your living Word. Amen.`,
    ml: (name, passageMl) =>
      `കർത്താവായ യേശുവേ, ഇന്ന് ${passageMl} വായിക്കുന്ന ${name}-ന്റെ മനസ്സും ഹൃദയവും അങ്ങയുടെ ജീവനുള്ള വചനത്തിനായി തുറക്കണമേ. ആമ്മേൻ.`
  },
  {
    key: 'reading:lamp',
    eyebrowEn: (name, day) => `Scripture Light for ${name} · Day ${day}`,
    eyebrowMl: (name, day) => `${name}-നുള്ള വചനദീപ പ്രാർത്ഥന · ദിവസം ${day}`,
    sourceTag: (passage) => `Ps 119:105 · ${passage}`,
    en: (name, passage) =>
      `Heavenly Father, let ${passage} be a lamp for ${possessiveEn(name)} feet and a gentle light for ${possessiveEn(name)} path today. Amen.`,
    ml: (name, passageMl) =>
      `സ്വർഗ്ഗീയ പിതാവേ, ഇന്ന് വായിക്കുന്ന ${passageMl} ${name}-ന്റെ പാദങ്ങൾക്ക് വിളക്കും പാതയ്ക്ക് പ്രകാശവുമായി മാറട്ടെ. ആമ്മേൻ.`
  },
  {
    key: 'reading:living_word',
    eyebrowEn: (name, day) => `Living Word Prayer for ${name} · Day ${day}`,
    eyebrowMl: (name, day) => `${name}-നുള്ള ജീവനുള്ള വചനപ്രാർത്ഥന · ദിവസം ${day}`,
    sourceTag: (passage) => `cf. Heb 4:12 · ${passage}`,
    en: (name, passage) =>
      `Come, Holy Spirit, make ${passage} alive and fruitful in ${name} today, bearing peace, wisdom, and charity. Amen.`,
    ml: (name, passageMl) =>
      `പരിശുദ്ധാത്മാവേ, ഇന്ന് ധ്യാനിക്കുന്ന ${passageMl} ${name}-ൽ ഫലദായകമാക്കി സമാധാനവും ജ്ഞാനവും സ്നേഹവും വളർത്തണമേ. ആമ്മേൻ.`
  },
  {
    key: 'reading:mary_ponder',
    eyebrowEn: (name, day) => `Marian Scripture Prayer for ${name} · Day ${day}`,
    eyebrowMl: (name, day) => `${name}-നുള്ള മരിയൻ വചനപ്രാർത്ഥന · ദിവസം ${day}`,
    sourceTag: (passage) => `cf. Luke 2:19 · ${passage}`,
    en: (name, passage) =>
      `Lord Jesus, like Mary who treasured Your Word in her heart, let ${name} keep the grace of ${passage} close all day. Amen.`,
    ml: (name, passageMl) =>
      `കർത്താവായ യേശുവേ, തിരുവചനം ഹൃദയത്തിൽ സംഗ്രഹിച്ച പരിശുദ്ധ അമ്മയെപ്പോലെ ${name}-നും ഇന്ന് ${passageMl}-ന്റെ കൃപ കാത്തുസൂക്ഷിക്കാൻ സഹായിക്കണമേ. ആമ്മേൻ.`
  }
];

/**
 * 6 Personal-Touch Pastoral Intercessory Prayers (Home & Family, Daily Work, Quiet Intentions,
 * Health & Safety, Gratitude for Fellowship, and Mother Mary's Mantle) — warm, heartfelt, 1–2 lines.
 */
const PERSONAL_TOUCH_PRAYERS = [
  {
    key: 'personal:home_family',
    eyebrowEn: (name) => `Home & Family Prayer for ${name}`,
    eyebrowMl: (name) => `${name}-നും കുടുംബത്തിനും വേണ്ടിയുള്ള പ്രാർത്ഥന`,
    sourceTag: () => 'Personal Prayer · Home & Family',
    en: (name) =>
      `Lord Jesus, bless ${name} and everyone ${name} loves today; fill ${possessiveEn(name)} home with warmth, peace, and Your gentle protection. Amen.`,
    ml: (name) =>
      `കർത്താവായ യേശുവേ, ഇന്ന് ${name}-നെയും പ്രിയപ്പെട്ടവരെയും അനുഗ്രഹിക്കണമേ; ആ ഭവനത്തിൽ സ്നേഹവും സമാധാനവും അങ്ങയുടെ കാവലും നിറയട്ടെ. ആമ്മേൻ.`
  },
  {
    key: 'personal:daily_work',
    eyebrowEn: (name) => `Daily Strength for ${name}`,
    eyebrowMl: (name) => `${name}-ന്റെ ദിനകർമ്മങ്ങൾക്കുള്ള പ്രാർത്ഥന`,
    sourceTag: () => 'cf. Psalm 90:17 · Daily Strength',
    en: (name) =>
      `Heavenly Father, bless the work of ${possessiveEn(name)} hands today; lighten every burden and grant ${name} calm clarity and restful peace. Amen.`,
    ml: (name) =>
      `സ്വർഗ്ഗീയ പിതാവേ, ഇന്ന് ${name} ചെയ്യുന്ന എല്ലാ പ്രവൃത്തികളെയും അനുഗ്രഹിക്കണമേ; ഭാരങ്ങൾ ലഘൂകരിച്ച് മനസ്സിന് ശാന്തതയും തെളിമയും നൽകണമേ. ആമ്മേൻ.`
  },
  {
    key: 'personal:unspoken_heart',
    eyebrowEn: (name) => `Quiet Heart Prayer for ${name}`,
    eyebrowMl: (name) => `${name}-ന്റെ ഹൃദയനിയോഗങ്ങൾക്കുള്ള പ്രാർത്ഥന`,
    sourceTag: () => 'Personal Prayer · Quiet Trust',
    en: (name) =>
      `Loving Lord, You know the quiet hopes and unspoken prayers in ${possessiveEn(name)} heart today—hold ${name} close and answer with tender grace. Amen.`,
    ml: (name) =>
      `സ്നേഹനിധിയായ കർത്താവേ, ${name}-ന്റെ ഹൃദയത്തിലെ പറയാത്ത പ്രാർത്ഥനകളും പ്രതീക്ഷകളും അങ്ങ് അറിയുന്നു; അങ്ങയുടെ ആർദ്രകൃപയാൽ അവ നിറവേറ്റണമേ. ആമ്മേൻ.`
  },
  {
    key: 'personal:health_protection',
    eyebrowEn: (name) => `Health & Protection for ${name}`,
    eyebrowMl: (name) => `${name}-ന്റെ ആരോഗ്യത്തിനും കാവലിനുമായുള്ള പ്രാർത്ഥന`,
    sourceTag: () => 'cf. Psalm 121:8 · Health & Safety',
    en: (name) =>
      `Jesus, Divine Healer, guard ${name} in body, mind, and spirit today; keep ${name} safe in every coming and going. Amen.`,
    ml: (name) =>
      `ദിവ്യവൈദ്യനായ യേശുവേ, ഇന്ന് ${name}-ന്റെ ശരീരത്തെയും മനസ്സിനെയും ആത്മാവിനെയും സുരക്ഷിതമായി കാത്തുസൂക്ഷിച്ച് ആരോഗ്യവും ബലവും നൽകണമേ. ആമ്മേൻ.`
  },
  {
    key: 'personal:fellowship_gratitude',
    eyebrowEn: (name) => `Thanksgiving for ${name}`,
    eyebrowMl: (name) => `${name}-നായുള്ള കൃതജ്ഞതാ പ്രാർത്ഥന`,
    sourceTag: () => 'cf. Philippians 1:3 · Fellowship',
    en: (name) =>
      `Gracious God, thank You for the gift of ${name} walking beside us in Scripture; bless ${name} with fresh joy and faithful perseverance. Amen.`,
    ml: (name) =>
      `കൃപാനിധിയായ ദൈവമേ, വചനയാത്രയിൽ ഞങ്ങളോടൊപ്പം നടക്കുന്ന ${name}-നായി അങ്ങേയ്ക്ക് നന്ദി; പുതിയ സന്തോഷവും വിശ്വാസസ്ഥിരതയും നൽകണമേ. ആമ്മേൻ.`
  },
  {
    key: 'personal:marian_mantle',
    eyebrowEn: (name) => `Motherly Intercession for ${name}`,
    eyebrowMl: (name) => `${name}-നുള്ള മാതൃമധ്യസ്ഥ പ്രാർത്ഥന`,
    sourceTag: () => 'Personal Prayer · Mother Mary',
    en: (name) =>
      `Blessed Mother Mary, wrap ${name} in your tender mantle today and lead ${name} ever closer to the loving heart of Jesus. Amen.`,
    ml: (name) =>
      `പരിശുദ്ധ അമ്മേ മറിയമേ, ഇന്ന് ${name}-നെ അങ്ങയുടെ മാതൃസംരക്ഷണത്തിൽ പൊതിഞ്ഞ് ഈശോയുടെ സ്നേഹഹൃദയത്തിലേക്ക് അടുപ്പിക്കണമേ. ആമ്മേൻ.`
  }
];

/**
 * 4 Personal Catholic Scriptural & Spirit Blessings (naming the member warmly)
 */
const UNIVERSAL_PERSONAL_BLESSINGS = [
  {
    key: 'blessing:aaronic',
    eyebrowEn: (name) => `Scriptural Blessing for ${name}`,
    eyebrowMl: (name) => `${name}-നുള്ള തിരുവചന ആശീർവാദം`,
    sourceTag: () => 'Numbers 6:24–26',
    en: (name) =>
      `May the Lord bless and keep ${name}, let His face shine upon ${name} with grace, and grant ${name} His peace. Amen.`,
    ml: (name) =>
      `കർത്താവ് ${name}-നെ അനുഗ്രഹിക്കുകയും കാക്കുകയും ചെയ്യട്ടെ; അവിടുന്ന് തിരുമുഖം പ്രകാശിപ്പിച്ച് കൃപയും സമാധാനവും നൽകട്ടെ. ആമ്മേൻ.`
  },
  {
    key: 'blessing:philippians',
    eyebrowEn: (name) => `Holy Spirit Intercession for ${name}`,
    eyebrowMl: (name) => `${name}-നുള്ള പരിശുദ്ധാത്മ മധ്യസ്ഥ പ്രാർത്ഥന`,
    sourceTag: () => 'cf. Philippians 1:6',
    en: (name) =>
      `Come, Holy Spirit, fill ${name} with grace and joy today, completing the good work God has begun in ${name}. Amen.`,
    ml: (name) =>
      `പരിശുദ്ധാത്മാവേ, ഇന്ന് ${name}-നെ കൃപയാലും ആനന്ദത്താലും നിറച്ച് ദൈവം ആരംഭിച്ച നല്ല പ്രവൃത്തി പൂർത്തിയാക്കണമേ. ആമ്മേൻ.`
  },
  {
    key: 'blessing:peace_of_christ',
    eyebrowEn: (name) => `Peace of Christ for ${name}`,
    eyebrowMl: (name) => `${name}-നുള്ള ക്രിസ്തുവിന്റെ സമാധാനപ്രാർത്ഥന`,
    sourceTag: () => 'cf. John 14:27',
    en: (name) =>
      `Lord Jesus, surround ${name} with the peace the world cannot give, and keep ${possessiveEn(name)} heart calm and joyful in You. Amen.`,
    ml: (name) =>
      `കർത്താവായ യേശുവേ, ലോകത്തിന് നൽകാനാവാത്ത അങ്ങയുടെ സമാധാനത്താൽ ${name}-നെ പൊതിഞ്ഞ് ഹൃദയത്തിന് ശാന്തിയും ആനന്ദവും നൽകണമേ. ആമ്മേൻ.`
  },
  {
    key: 'blessing:colossians',
    eyebrowEn: (name) => `Apostolic Blessing for ${name}`,
    eyebrowMl: (name) => `${name}-നുള്ള പ്രേഷിത ആശീർവാദം`,
    sourceTag: () => 'cf. Colossians 1:9–11',
    en: (name) =>
      `Heavenly Father, fill ${name} with spiritual wisdom and endurance today, so ${name} may walk worthily with grateful joy. Amen.`,
    ml: (name) =>
      `സ്വർഗ്ഗീയ പിതാവേ, ഇന്ന് ${name}-നെ ആത്മീയ ജ്ഞാനത്താലും സ്ഥിരതയാലും നിറച്ച് കൃതജ്ഞതയോടെ നടക്കാൻ അനുഗ്രഹിക്കണമേ. ആമ്മേൻ.`
  }
];

export const MEMBER_PRAYER_VARIANT_COUNT =
  3 + UNIVERSAL_READING_PRAYERS.length + PERSONAL_TOUCH_PRAYERS.length + UNIVERSAL_PERSONAL_BLESSINGS.length; // 17 distinct templates per day

function hashStringFnv1a(input) {
  const str = String(input || '');
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function sanitizePrayerMemberName(rawName) {
  const cleaned = String(rawName || '')
    .replace(/<[^>]*>/g, '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return { en: 'this pilgrim', ml: 'ഈ വിശ്വാസി', isFallback: true };
  const clipped = cleaned.length > 36 ? `${cleaned.slice(0, 35).trim()}…` : cleaned;
  return { en: clipped, ml: clipped, isFallback: false };
}

function sanitizePassageLabel(raw, fallback) {
  const cleaned = String(raw || '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48);
  return cleaned || fallback;
}

/**
 * Builds the complete ordered catalog of 11 distinct Catholic prayer templates
 * for a given member and reading day.
 */
function buildDayPrayerCatalog({ nameObj, safeDay, audioFolder, periodPrayer, passageEn, passageMl }) {
  const catalog = [];

  // 0..2: 3 distinct Salvation History Period / Messianic Checkpoint prayers
  for (const tpl of periodPrayer.templates) {
    catalog.push({
      templateKey: `period:${audioFolder.folder}:${tpl.suffix}`,
      isReadingAnchored: true,
      eyebrowEn: `Prayer for ${nameObj.en} · Day ${safeDay} (${periodPrayer.labelEn})`,
      eyebrowMl: `${nameObj.ml}-നു വേണ്ടിയുള്ള പ്രാർത്ഥന · ദിവസം ${safeDay}`,
      textEn: tpl.en(nameObj.en, passageEn),
      textMl: tpl.ml(nameObj.ml, passageMl),
      sourceTag: `${passageEn} · ${tpl.source}`
    });
  }

  // 3..6: 4 Scripture-reading intercessory prayers weaving in the exact passage
  for (const tpl of UNIVERSAL_READING_PRAYERS) {
    catalog.push({
      templateKey: tpl.key,
      isReadingAnchored: true,
      eyebrowEn: tpl.eyebrowEn(nameObj.en, safeDay),
      eyebrowMl: tpl.eyebrowMl(nameObj.ml, safeDay),
      textEn: tpl.en(nameObj.en, passageEn),
      textMl: tpl.ml(nameObj.ml, passageMl),
      sourceTag: tpl.sourceTag(passageEn)
    });
  }

  // 7..12: 6 Personal-Touch pastoral prayers (Home & Family, Daily Work, Unspoken Heart, Health, Fellowship, Marian)
  for (const tpl of PERSONAL_TOUCH_PRAYERS) {
    catalog.push({
      templateKey: tpl.key,
      isReadingAnchored: false,
      isPersonalTouch: true,
      eyebrowEn: tpl.eyebrowEn(nameObj.en, safeDay),
      eyebrowMl: tpl.eyebrowMl(nameObj.ml, safeDay),
      textEn: tpl.en(nameObj.en),
      textMl: tpl.ml(nameObj.ml),
      sourceTag: tpl.sourceTag()
    });
  }

  // 13..16: 4 personal Catholic Scriptural & Spirit blessings
  for (const tpl of UNIVERSAL_PERSONAL_BLESSINGS) {
    catalog.push({
      templateKey: tpl.key,
      isReadingAnchored: false,
      isPersonalTouch: false,
      eyebrowEn: tpl.eyebrowEn(nameObj.en, safeDay),
      eyebrowMl: tpl.eyebrowMl(nameObj.ml, safeDay),
      textEn: tpl.en(nameObj.en),
      textMl: tpl.ml(nameObj.ml),
      sourceTag: tpl.sourceTag()
    });
  }

  return catalog;
}

/**
 * Computes a deterministic, member-salted starting prayer index that avoids repeating
 * any template already used for another fellow member in the same group session.
 *
 * @param {object} params
 * @param {string} [params.memberId]
 * @param {string} [params.memberName]
 * @param {number} [params.currentDay]
 * @param {string} [params.dayKey] - Local YYYY-MM-DD calendar key so prayers refresh naturally each day
 * @param {Iterable<string>} [params.excludeTemplateKeys] - Template keys already assigned to other members
 */
export function selectInitialMemberPrayerVariant({
  memberId = '',
  memberName = '',
  currentDay = 1,
  dayKey = '',
  excludeTemplateKeys = []
} = {}) {
  const safeDay = Math.max(1, Math.min(365, Math.floor(Number(currentDay) || 1)));
  const audioFolder =
    PDF_AUDIO_FOLDERS_15.find(f => safeDay >= f.day_start && safeDay <= f.day_end) ||
    PDF_AUDIO_FOLDERS_15[0];
  const periodPrayer =
    PERIOD_INTERCESSORY_PRAYERS[audioFolder.folder] ||
    PERIOD_INTERCESSORY_PRAYERS['01_Early_World'];

  const templateKeys = [
    ...periodPrayer.templates.map(t => `period:${audioFolder.folder}:${t.suffix}`),
    ...UNIVERSAL_READING_PRAYERS.map(t => t.key),
    ...PERSONAL_TOUCH_PRAYERS.map(t => t.key),
    ...UNIVERSAL_PERSONAL_BLESSINGS.map(t => t.key)
  ];

  // Count usage of each key (supports both Set and frequency Array for large >17 member groups)
  const usageCounts = new Map();
  if (excludeTemplateKeys && typeof excludeTemplateKeys[Symbol.iterator] === 'function') {
    for (const k of excludeTemplateKeys) {
      if (typeof k === 'string' && k) {
        usageCounts.set(k, (usageCounts.get(k) || 0) + 1);
      }
    }
  }

  const salt = `${String(memberId || '').trim()}|${String(memberName || '').trim().toLowerCase()}|${dayKey || safeDay}`;
  const hash = hashStringFnv1a(salt);

  // Naturally blend Reading-Anchored (0..6) and Personal-Touch (7..12) prayers first so praying through
  // a group weaves Scripture readings with warm personal intercessions, then fall through to Scriptural Blessings (13..16).
  const primaryPoolCount = 3 + UNIVERSAL_READING_PRAYERS.length + PERSONAL_TOUCH_PRAYERS.length; // 13
  const primaryStart = hash % primaryPoolCount;
  for (let offset = 0; offset < primaryPoolCount; offset++) {
    const idx = (primaryStart + offset) % primaryPoolCount;
    if ((usageCounts.get(templateKeys[idx]) || 0) === 0) {
      return idx;
    }
  }

  const blessingCount = UNIVERSAL_PERSONAL_BLESSINGS.length; // 4
  const blessingStart = (hash >>> 3) % blessingCount;
  for (let offset = 0; offset < blessingCount; offset++) {
    const idx = primaryPoolCount + ((blessingStart + offset) % blessingCount);
    if ((usageCounts.get(templateKeys[idx]) || 0) === 0) {
      return idx;
    }
  }

  // Fallback for groups with >17 members all prayed for in one session: pick least-used template
  let bestIdx = hash % templateKeys.length;
  let bestCount = Infinity;
  for (let offset = 0; offset < templateKeys.length; offset++) {
    const idx = (hash + offset) % templateKeys.length;
    const c = usageCounts.get(templateKeys[idx]) || 0;
    if (c < bestCount) {
      bestCount = c;
      bestIdx = idx;
    }
  }
  return bestIdx;
}

/**
 * Generates a 1–2 line Catholic intercessory prayer for a fellow group member.
 *
 * @param {object} params
 * @param {string} params.memberName - Member's display name
 * @param {string} [params.memberId] - Member's unique ID (salts selection so two people on the same day get different prayers)
 * @param {number} params.currentDay - Member's current reading day (1..365)
 * @param {object|null} [params.dayPlan] - Optional entry from `appState.scheduleByDay[day]`
 * @param {number} [params.variantIndex] - Explicit variant index (0..10). If omitted, selects a unique unused variant automatically.
 * @param {string} [params.dayKey] - Optional YYYY-MM-DD local calendar day key
 * @param {Iterable<string>} [params.excludeTemplateKeys] - Optional template keys already used for other members
 */
export function getMemberIntercessoryPrayer({
  memberName = '',
  memberId = '',
  currentDay = 1,
  dayPlan = null,
  variantIndex = undefined,
  dayKey = '',
  excludeTemplateKeys = []
} = {}) {
  const safeDay = Math.max(1, Math.min(365, Math.floor(Number(currentDay) || 1)));
  const nameObj = sanitizePrayerMemberName(memberName);

  const audioFolder =
    PDF_AUDIO_FOLDERS_15.find(f => safeDay >= f.day_start && safeDay <= f.day_end) ||
    PDF_AUDIO_FOLDERS_15[0];
  const periodObj =
    dayPlan?.period ||
    DEFAULT_PERIODS.find(p => safeDay >= p.day_start && safeDay <= p.day_end) ||
    DEFAULT_PERIODS[0];

  const periodPrayer =
    PERIOD_INTERCESSORY_PRAYERS[audioFolder.folder] ||
    PERIOD_INTERCESSORY_PRAYERS['01_Early_World'];

  const passageEn = sanitizePassageLabel(
    dayPlan?.readings?.narrative || periodObj?.span,
    `Day ${safeDay} Scripture`
  );
  const passageMl = sanitizePassageLabel(
    dayPlan?.readings?.narrative_ml || periodObj?.span_ml,
    `${safeDay}-ാം ദിവസത്തെ തിരുവചനം`
  );

  const catalog = buildDayPrayerCatalog({
    nameObj,
    safeDay,
    audioFolder,
    periodPrayer,
    passageEn,
    passageMl
  });

  const resolvedIndex = variantIndex === undefined || variantIndex === null
    ? selectInitialMemberPrayerVariant({
        memberId,
        memberName: nameObj.en,
        currentDay: safeDay,
        dayKey,
        excludeTemplateKeys
      })
    : ((Math.floor(Number(variantIndex) || 0) % catalog.length) + catalog.length) % catalog.length;

  const chosen = catalog[resolvedIndex] || catalog[0];

  return {
    variantIndex: resolvedIndex,
    totalVariants: catalog.length,
    templateKey: chosen.templateKey,
    dayNumber: safeDay,
    passageRef: passageEn,
    isReadingAnchored: chosen.isReadingAnchored,
    eyebrowEn: chosen.eyebrowEn,
    eyebrowMl: chosen.eyebrowMl,
    textEn: chosen.textEn,
    textMl: chosen.textMl,
    sourceTag: chosen.sourceTag
  };
}
