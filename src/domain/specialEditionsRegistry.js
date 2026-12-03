/**
 * EPHPHATHA SPECIAL EDITIONS REGISTRY
 * Lightweight, zero-dependency catalog of seasonal liturgical reading plans
 * (Christmas, Lent/Easter, Pentecost, etc.).
 *
 * Reads progress directly from each edition's localStorage key so opening the
 * Special Editions Hub never loads full scripture/reflection datasets.
 */

function countCompletedInStorage(storageKey, totalDays) {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return 0;
    let count = 0;
    for (let d = 1; d <= totalDays; d++) {
      if (parsed[String(d)]?.completed === true) count++;
    }
    return count;
  } catch (_) {
    return 0;
  }
}

export const SPECIAL_EDITIONS = Object.freeze([
  {
    id: 'journey-to-bethlehem',
    status: 'active', // 'active' | 'coming_soon'
    season: 'Advent & Christmas • Dec 1 – 25',
    icon: '🌟',
    title: 'Journey to Bethlehem',
    titleMl: 'ബേത്‌ലെഹെമിലേക്കുള്ള യാത്ര',
    description:
      '25-day Christmas Bible reading plan with bilingual NABRE/RSV-2CE & POC Malayalam scripture, daily reflections, Bethlehem prayers, and 5:00 AM reminders.',
    accent: '#E8BC5F',
    storageKey: 'ephphatha_christmas_25_progress_v1',
    totalDays: 25,
    getProgressLabel() {
      const done = countCompletedInStorage(this.storageKey, this.totalDays);
      return `${done} / ${this.totalDays} Days Completed`;
    }
  },
  {
    id: 'lent-easter-journey',
    status: 'coming_soon',
    season: 'Lent & Holy Week • Upcoming',
    icon: '✝️',
    title: 'Journey to the Resurrection',
    titleMl: 'ഉയിർപ്പിലേക്കുള്ള യാത്ര (നോമ്പും ഈസ്റ്ററും)',
    description:
      '40-day Lenten & Holy Week Scripture walk through the Passion, Cross, and Easter Resurrection in English & POC Malayalam.',
    accent: '#9B72CF',
    storageKey: 'ephphatha_easter_40_progress_v1',
    totalDays: 40,
    getProgressLabel() {
      return 'Opening for Lent & Easter';
    }
  },
  {
    id: 'pentecost-novena',
    status: 'coming_soon',
    season: 'Eastertide • Upcoming',
    icon: '🕊️',
    title: 'Upper Room — Pentecost Novena',
    titleMl: 'സെഹിയോൻ മാളിക — പെന്തക്കുസ്താ നൊവേന',
    description:
      '9 days of Scripture readings and Holy Spirit prayers preparing hearts from Ascension to Pentecost Sunday.',
    accent: '#D96B52',
    storageKey: 'ephphatha_pentecost_9_progress_v1',
    totalDays: 9,
    getProgressLabel() {
      return 'Opening for Pentecost';
    }
  }
]);
