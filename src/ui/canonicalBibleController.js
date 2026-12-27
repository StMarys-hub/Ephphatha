/**
 * EPHPHATHA UI LAYER: CANONICAL CATHOLIC BIBLE CONTROLLER (73 Books in Sacred Order)
 * Provides independent canonical Bible browsing, instant search, chapter picking,
 * and continuous sequential reading with official Catholic POC Bible (പി.ഒ.സി. ബൈബിൾ).
 */

import {
  CANONICAL_BIBLE_BOOKS,
  filterCanonicalBooks,
  getCanonicalBookByName,
  getCanonicalBookByPocId,
  getNextCanonicalChapter,
  getPrevCanonicalChapter
} from '../domain/canonicalBible.js';
import {
  fetchPassageWithFailover,
  getCachedPassageInstant,
  getPreferredBibleVersion,
  resolveVerseLocation
} from '../adapters/bibleFailoverGateway.js';
import { getAllRecordsMapSync, getAllRecordsSync, putRecord, deleteRecord } from '../adapters/indexedDbRepo.js';
import { enqueueCloudSyncMutation } from '../adapters/syncWorkerClient.js';
import { shareOrSaveVerseCard } from '../domain/crdtEngine.js';
import {
  attachVerseVersionSwitcher,
  beginVerseVersionScope,
  createVerseActionButton,
  getActiveVerseTexts,
  refreshVerseBadgeForMode,
  schedulePassageVersionPrefetch,
  setVerseActionButtonIcon,
  updateVerseActionButton
} from './verseVersionSwitcher.js';
import { christmasSpeechEngine } from '../adapters/christmasSpeechEngine.js';

export const canonicalState = {
  activeFilter: 'ALL',
  searchQuery: '',
  searchMode: 'books', // 'books' | 'verses'
  selectedPocId: 1,
  selectedChapter: 1,
  activeViewMode: 'catalog', // 'catalog' | 'reader'
  langMode: 'bilingual' // 'bilingual' | 'en' | 'ml'
};

let verseSearchDebounceId = null;

let deps = {
  audioEngine: null
};

function syncCanonicalCardBookmarkUi(card, bookmarkId, { syncNoteInput = false } = {}) {
  if (!card || !bookmarkId) return;
  const saved = getAllRecordsMapSync('bookmarks')?.[bookmarkId] || null;
  const isSaved = Boolean(saved);
  const noteText = String(saved?.note || '');
  const hasNote = Boolean(noteText.trim());

  card.classList.toggle('verse-highlighted', isSaved);

  const searchSaveBtn = card.querySelector('[data-search-save-btn="true"]');
  if (searchSaveBtn) {
    searchSaveBtn.classList.toggle('active-bookmark', isSaved);
    searchSaveBtn.textContent = isSaved ? '🔖 Saved' : '🔖 Save';
  }

  const bmBtn = card.querySelector('[data-canonical-bm-btn="true"]');
  if (bmBtn) {
    updateVerseActionButton(bmBtn, {
      title: isSaved ? 'Remove highlight & bookmark' : 'Highlight & bookmark verse',
      isActive: isSaved
    });
  }

  const noteBtn = card.querySelector('[data-canonical-note-btn="true"]');
  if (noteBtn) {
    updateVerseActionButton(noteBtn, {
      title: hasNote ? 'View or edit personal note' : 'Add personal note',
      isActive: hasNote
    });
  }

  const notePreview = card.querySelector('.verse-note-chip');
  if (notePreview) {
    if (hasNote) {
      notePreview.textContent = `📝 ${noteText}`;
      notePreview.classList.remove('hidden');
    } else {
      notePreview.textContent = '';
      notePreview.classList.add('hidden');
    }
  }

  const noteEditor = card.querySelector('.verse-note-editor');
  const noteInput = card.querySelector('.verse-note-input');
  if (noteInput && (syncNoteInput || !noteEditor || noteEditor.classList.contains('hidden'))) {
    noteInput.value = noteText;
  }
}

export function syncCanonicalCardBookmarkState(bookmarkId) {
  if (!bookmarkId || typeof document === 'undefined') return;
  document.querySelectorAll('#bible-verses-stream .verse-card, #bible-verse-search-results .verse-card').forEach(card => {
    if (card.dataset.bookmarkId === bookmarkId) {
      syncCanonicalCardBookmarkUi(card, bookmarkId, { syncNoteInput: true });
    }
  });
}

export function initCanonicalBibleView(dependencies = {}) {
  deps = { ...deps, ...dependencies };

  // 1. Search Input Filter & Enter Key Quick Jump + Full-Text Verse Search Mode
  const searchInput = document.getElementById('bible-search-input');
  const clearSearchBtn = document.getElementById('btn-clear-bible-search');
  const modeBooksBtn = document.getElementById('btn-search-mode-books');
  const modeVersesBtn = document.getElementById('btn-search-mode-verses');

  const setSearchMode = (mode) => {
    canonicalState.searchMode = mode === 'verses' ? 'verses' : 'books';
    const isVerses = canonicalState.searchMode === 'verses';
    modeBooksBtn?.classList.toggle('active', !isVerses);
    modeVersesBtn?.classList.toggle('active', isVerses);

    if (searchInput) {
      searchInput.placeholder = isVerses
        ? 'Search verses in EN or മലയാളം (e.g. light, shepherd, സ്നേഹം)...'
        : 'Search book by starting letter (e.g. M → Matthew, Mark, Malachi...)';
    }

    document.getElementById('bible-search-autocomplete')?.classList.add('hidden');
    document.getElementById('bible-filter-pills')?.classList.toggle('hidden', isVerses);
    document.getElementById('bible-books-grid')?.classList.toggle('hidden', isVerses);
    document.getElementById('bible-verse-search-results')?.classList.toggle('hidden', !isVerses);

    if (isVerses) {
      renderBibleVerseSearchResults(canonicalState.searchQuery);
    } else {
      renderBibleCatalogGrid();
    }
  };

  modeBooksBtn?.addEventListener('click', () => setSearchMode('books'));
  modeVersesBtn?.addEventListener('click', () => {
    setSearchMode('verses');
    searchInput?.focus();
  });

  searchInput?.addEventListener('input', (e) => {
    canonicalState.searchQuery = e.target.value.trim();
    if (clearSearchBtn) {
      clearSearchBtn.classList.toggle('hidden', !canonicalState.searchQuery);
    }
    if (canonicalState.searchMode === 'verses') {
      if (verseSearchDebounceId) clearTimeout(verseSearchDebounceId);
      verseSearchDebounceId = setTimeout(() => {
        renderBibleVerseSearchResults(canonicalState.searchQuery);
      }, 150);
    } else {
      renderBibleAutocompleteDropdown();
      renderBibleCatalogGrid();
    }
  });

  searchInput?.addEventListener('focus', () => {
    if (canonicalState.searchMode === 'books' && canonicalState.searchQuery) {
      renderBibleAutocompleteDropdown();
    }
  });

  document.addEventListener('click', (e) => {
    const wrap = document.querySelector('.bible-search-input-wrap');
    const dropdown = document.getElementById('bible-search-autocomplete');
    if (dropdown && wrap && !wrap.contains(e.target)) {
      dropdown.classList.add('hidden');
    }
  });

  searchInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      if (canonicalState.searchMode === 'verses') {
        if (verseSearchDebounceId) clearTimeout(verseSearchDebounceId);
        renderBibleVerseSearchResults(canonicalState.searchQuery);
        return;
      }
      const matched = filterCanonicalBooks(canonicalState.searchQuery, canonicalState.activeFilter);
      if (matched.length >= 1) {
        document.getElementById('bible-search-autocomplete')?.classList.add('hidden');
        openBibleChapterModal(matched[0]);
      } else if (canonicalState.searchQuery.length >= 2) {
        setSearchMode('verses');
      }
    } else if (e.key === 'Escape') {
      document.getElementById('bible-search-autocomplete')?.classList.add('hidden');
    }
  });

  clearSearchBtn?.addEventListener('click', () => {
    if (searchInput) searchInput.value = '';
    canonicalState.searchQuery = '';
    clearSearchBtn.classList.add('hidden');
    document.getElementById('bible-search-autocomplete')?.classList.add('hidden');
    if (canonicalState.searchMode === 'verses') {
      renderBibleVerseSearchResults('');
    } else {
      renderBibleCatalogGrid();
    }
    searchInput?.focus();
  });

  // Populate Quick-Jump Dropdown in Catalog and Reader Toolbar
  populateQuickBookDropdowns();

  // 2. Category Filter Pills
  document.querySelectorAll('#bible-filter-pills [data-bible-filter]').forEach(pill => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('#bible-filter-pills [data-bible-filter]').forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      canonicalState.activeFilter = pill.getAttribute('data-bible-filter') || 'ALL';
      renderBibleCatalogGrid();
    });
  });

  // 3. Close Chapter Modal
  document.getElementById('btn-close-chapter-modal')?.addEventListener('click', () => {
    document.getElementById('bible-chapter-modal')?.classList.add('hidden');
  });

  document.getElementById('bible-chapter-modal')?.addEventListener('click', (e) => {
    if (e.target.id === 'bible-chapter-modal') {
      document.getElementById('bible-chapter-modal')?.classList.add('hidden');
    }
  });

  // 4. Return to Books Catalog buttons
  document.getElementById('btn-bible-back-to-catalog')?.addEventListener('click', returnToCatalog);
  document.getElementById('btn-bible-return-catalog-bottom')?.addEventListener('click', returnToCatalog);

  // 5. Resume Reading Banner Button
  document.getElementById('btn-bible-resume')?.addEventListener('click', () => {
    const last = getLastReadPosition();
    if (last) {
      openCanonicalChapter(last.pocId, last.chapter);
    }
  });

  // 6. Language Switcher Pills in Reader Toolbar
  const langPills = [
    { id: 'btn-canonical-lang-en-ml', mode: 'bilingual' },
    { id: 'btn-canonical-lang-ml', mode: 'ml' },
    { id: 'btn-canonical-lang-en', mode: 'en' }
  ];

  langPills.forEach(({ id, mode }) => {
    document.getElementById(id)?.addEventListener('click', () => {
      canonicalState.langMode = mode;
      langPills.forEach(p => {
        document.getElementById(p.id)?.classList.toggle('active', p.mode === mode);
      });
      applyLanguageModeToReader();
    });
  });

  // Render initial catalog
  renderBibleCatalogGrid();

  // Initialize auto-hiding sticky toolbar on scroll down
  initToolbarAutoHideOnScroll();

  // Initialize zero-footprint contextual Quick Search & Scroll-to-Top on Bible catalog
  initCatalogQuickSearchTrigger();
}

export function renderBibleView() {
  const last = getLastReadPosition();
  const banner = document.getElementById('bible-resume-banner');
  const titleEl = document.getElementById('bible-resume-title');

  if (last && banner && titleEl) {
    const book = getCanonicalBookByPocId(last.pocId);
    titleEl.textContent = `${book.en} Chapter ${last.chapter} • ${book.ml} ${last.chapter}`;
    banner.classList.remove('hidden');
  } else if (banner) {
    banner.classList.add('hidden');
  }

  if (canonicalState.activeViewMode === 'reader') {
    document.getElementById('bible-catalog-pane')?.classList.add('hidden');
    document.getElementById('bible-reader-pane')?.classList.remove('hidden');
  } else {
    document.getElementById('bible-catalog-pane')?.classList.remove('hidden');
    document.getElementById('bible-reader-pane')?.classList.add('hidden');
    renderBibleCatalogGrid();
  }
}

export function returnToCatalog() {
  christmasSpeechEngine.stop();
  canonicalState.activeViewMode = 'catalog';
  document.getElementById('bible-reader-pane')?.classList.add('hidden');
  document.getElementById('bible-catalog-pane')?.classList.remove('hidden');
  document.querySelector('.bible-reader-toolbar')?.classList.remove('toolbar-hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  renderBibleView();
}

function getLastReadPosition() {
  try {
    const raw = localStorage.getItem('ephphatha_canonical_last_read');
    if (raw) return JSON.parse(raw);
  } catch (_) {}
  return null;
}

export function renderBibleAutocompleteDropdown() {
  const dropdown = document.getElementById('bible-search-autocomplete');
  if (!dropdown) return;

  const q = String(canonicalState.searchQuery || '').trim();
  if (!q) {
    dropdown.classList.add('hidden');
    dropdown.innerHTML = '';
    return;
  }

  const matched = filterCanonicalBooks(q, canonicalState.activeFilter);
  dropdown.innerHTML = '';

  if (matched.length === 0) {
    const emptyRow = document.createElement('div');
    emptyRow.className = 'bible-autocomplete-empty';
    emptyRow.textContent = `No books starting with "${q}"`;
    dropdown.appendChild(emptyRow);
    dropdown.classList.remove('hidden');
    return;
  }

  const qLen = q.length;
  const qLower = q.toLowerCase();

  matched.forEach(book => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'bible-autocomplete-item';

    const enMatch = book.en.toLowerCase().startsWith(qLower);
    const enHtml = enMatch
      ? `<strong class="prefix-highlight">${book.en.slice(0, qLen)}</strong>${book.en.slice(qLen)}`
      : book.en;

    const mlMatch = (book.ml || '').toLowerCase().startsWith(qLower);
    const mlHtml = mlMatch
      ? `<strong class="prefix-highlight">${book.ml.slice(0, qLen)}</strong>${book.ml.slice(qLen)}`
      : book.ml;

    item.innerHTML = `
      <div class="bible-autocomplete-left">
        <span class="bible-autocomplete-en">${enHtml}</span>
        <span class="bible-autocomplete-ml lang-ml">${mlHtml}</span>
      </div>
      <span class="bible-autocomplete-meta">${book.chapters} Ch ➔</span>
    `;

    item.addEventListener('click', () => {
      dropdown.classList.add('hidden');
      openBibleChapterModal(book);
    });

    dropdown.appendChild(item);
  });

  dropdown.classList.remove('hidden');
}

export function renderBibleCatalogGrid() {
  const container = document.getElementById('bible-books-grid');
  if (!container) return;

  const books = filterCanonicalBooks(canonicalState.searchQuery, canonicalState.activeFilter);
  container.innerHTML = '';

  if (books.length === 0) {
    const emptyNotice = document.createElement('div');
    emptyNotice.style.cssText = 'grid-column: 1 / -1; text-align: center; padding: 2rem 1rem; color: var(--text-secondary);';
    const icon = document.createElement('div');
    icon.style.cssText = 'font-size: 1.5rem; margin-bottom: 0.5rem;';
    icon.textContent = '🔍';

    const msg = document.createElement('p');
    msg.style.fontWeight = '600';
    msg.textContent = `No books match "${canonicalState.searchQuery}"`;

    const btnRow = document.createElement('div');
    btnRow.style.cssText = 'display: flex; gap: 0.5rem; justify-content: center; flex-wrap: wrap; margin-top: 0.75rem;';

    if (canonicalState.searchQuery.length >= 2) {
      const searchVersesBtn = document.createElement('button');
      searchVersesBtn.type = 'button';
      searchVersesBtn.className = 'ergonomic-btn primary-period';
      searchVersesBtn.textContent = `🔍 Search "${canonicalState.searchQuery}" in Verses`;
      searchVersesBtn.addEventListener('click', () => {
        document.getElementById('btn-search-mode-verses')?.click();
      });
      btnRow.appendChild(searchVersesBtn);
    }

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'ergonomic-btn';
    resetBtn.textContent = 'Reset Filter';
    resetBtn.addEventListener('click', () => {
      const searchInput = document.getElementById('bible-search-input');
      if (searchInput) searchInput.value = '';
      canonicalState.searchQuery = '';
      canonicalState.activeFilter = 'ALL';
      document.querySelectorAll('#bible-filter-pills [data-bible-filter]').forEach(p => {
        p.classList.toggle('active', p.getAttribute('data-bible-filter') === 'ALL');
      });
      document.getElementById('btn-clear-bible-search')?.classList.add('hidden');
      renderBibleCatalogGrid();
    });
    btnRow.appendChild(resetBtn);

    emptyNotice.appendChild(icon);
    emptyNotice.appendChild(msg);
    emptyNotice.appendChild(btnRow);
    container.appendChild(emptyNotice);
    return;
  }

  books.forEach(book => {
    const card = document.createElement('div');
    card.className = 'bible-book-card';
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');

    const paddedNum = String(book.pocId).padStart(2, '0');
    const badgeCategory = book.isDeuterocanonical ? `${book.category} • Deuterocanon` : book.category;

    card.innerHTML = `
      <div class="bible-book-top-row">
        <span class="bible-book-num">#${paddedNum}</span>
        <span class="bible-book-badge ${book.isDeuterocanonical ? 'deutero' : ''}">${badgeCategory}</span>
      </div>
      <div class="bible-book-name-row">
        <span class="bible-book-name-en">${book.en}</span>
        <span class="bible-book-name-ml">${book.ml}</span>
      </div>
      <div class="bible-book-bottom-row">
        <span>📖 ${book.chapters} ${book.chapters === 1 ? 'Chapter' : 'Chapters'}</span>
        <span style="color: var(--period-color); font-weight: 700;">Open ➔</span>
      </div>
    `;

    const openHandler = () => openBibleChapterModal(book);
    card.addEventListener('click', openHandler);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openHandler();
      }
    });

    container.appendChild(card);
  });
}

function appendHighlightedText(parentEl, text, query) {
  const str = String(text || '');
  const q = String(query || '').trim();
  if (!q) {
    parentEl.textContent = str;
    return;
  }
  const lower = str.toLowerCase();
  const qLower = q.toLowerCase();
  let lastIdx = 0;
  let idx = lower.indexOf(qLower, lastIdx);
  while (idx !== -1) {
    if (idx > lastIdx) {
      parentEl.appendChild(document.createTextNode(str.slice(lastIdx, idx)));
    }
    const mark = document.createElement('mark');
    mark.className = 'bible-search-mark';
    mark.textContent = str.slice(idx, idx + q.length);
    parentEl.appendChild(mark);
    lastIdx = idx + q.length;
    idx = lower.indexOf(qLower, lastIdx);
  }
  if (lastIdx < str.length) {
    parentEl.appendChild(document.createTextNode(str.slice(lastIdx)));
  }
}

export function renderBibleVerseSearchResults(rawQuery = '') {
  const container = document.getElementById('bible-verse-search-results');
  if (!container) return;
  container.textContent = '';

  const q = String(rawQuery || '').trim();
  if (q.length < 2) {
    const hint = document.createElement('div');
    hint.className = 'bible-verse-search-hint';
    hint.textContent = 'Type at least 2 characters to search English & Malayalam verses in your local Scripture vault.';
    container.appendChild(hint);
    return;
  }

  const qLower = q.toLowerCase();
  const cachedPassages = getAllRecordsSync('scripture_cache') || [];
  const seenRefs = new Set();
  const matches = [];

  for (const passage of cachedPassages) {
    const verses = Array.isArray(passage?.verses) ? passage.verses : [];
    for (const v of verses) {
      const enText = String(v.en || '');
      const mlText = String(v.ml || '');
      const refEn = String(v.ref_en || passage.reference_en || '');
      const refMl = String(v.ref_ml || passage.reference_ml || '');
      if (
        enText.toLowerCase().includes(qLower) ||
        mlText.toLowerCase().includes(qLower) ||
        refEn.toLowerCase().includes(qLower)
      ) {
        const dedupeKey = `${refEn}|${v.verse}`;
        if (seenRefs.has(dedupeKey)) continue;
        seenRefs.add(dedupeKey);
        matches.push({ passage, v, refEn, refMl });
      }
    }
  }

  const summary = document.createElement('div');
  summary.className = 'bible-verse-search-summary';
  const maxShow = 50;
  summary.textContent = matches.length === 0
    ? `No cached verses match "${q}". Open chapters in the Bible Reader to cache more books offline.`
    : (matches.length > maxShow
      ? `Showing top ${maxShow} of ${matches.length} matches for "${q}"`
      : `${matches.length} ${matches.length === 1 ? 'match' : 'matches'} for "${q}"`);
  container.appendChild(summary);

  if (matches.length === 0) return;

  const bookmarksMap = getAllRecordsMapSync('bookmarks');

  matches.slice(0, maxShow).forEach(({ passage, v, refEn, refMl }) => {
    // Parse book & chapter from refEn (e.g. "Genesis 1:3" or "1 Samuel 3:10")
    const refMatch = refEn.match(/^(.+?)\s+(\d+)(?::(\d+))?$/);
    const parsedBook = refMatch ? getCanonicalBookByName(refMatch[1]) : null;
    const parsedChapter = refMatch ? Number(refMatch[2]) : (v.chapter || 1);

    const card = document.createElement('article');
    card.className = 'verse-card bible-search-result-card';

    const header = document.createElement('div');
    header.className = 'verse-card-header';

    const refBadge = document.createElement('span');
    refBadge.className = 'verse-num-badge';
    refBadge.textContent = refMl ? `${refEn} • ${refMl}` : refEn;

    const actions = document.createElement('div');
    actions.className = 'verse-actions';

    const bmId = parsedBook
      ? `bm_canonical_${parsedBook.pocId}_${parsedChapter}_v${v.verse}`
      : `bm_search_${refEn.replace(/\s+/g, '_')}_v${v.verse}`;
    card.dataset.bookmarkId = bmId;
    const isSaved = Boolean(bookmarksMap[bmId]);
    if (isSaved) card.classList.add('verse-highlighted');

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.dataset.searchSaveBtn = 'true';
    saveBtn.className = `verse-icon-btn ${isSaved ? 'active-bookmark' : ''}`;
    saveBtn.textContent = isSaved ? '🔖 Saved' : '🔖 Save';
    saveBtn.addEventListener('click', async () => {
      const active = getAllRecordsMapSync('bookmarks');
      const existing = active[bmId];
      if (existing) {
        const deletedSnapshot = { ...existing };
        const syncPromise = enqueueCloudSyncMutation('REMOVE_BOOKMARK', 'appDataFolder/bookmarks.json', { id: bmId });
        const delPromise = deleteRecord('bookmarks', bmId);
        syncCanonicalCardBookmarkState(bmId);
        deps.onBookmarkChange?.();
        const refLabel = refEn || deletedSnapshot.referenceEn || 'Verse';
        deps.showUndoToast?.({
          message: deletedSnapshot.note
            ? `Removed bookmark & note (${refLabel})`
            : `Removed bookmark (${refLabel})`,
          onUndo: async () => {
            const addSyncPromise = enqueueCloudSyncMutation('ADD_BOOKMARK', 'appDataFolder/bookmarks.json', deletedSnapshot);
            const putPromise = putRecord('bookmarks', deletedSnapshot);
            syncCanonicalCardBookmarkState(bmId);
            deps.onBookmarkChange?.();
            await Promise.all([addSyncPromise, putPromise]);
          }
        });
        await Promise.all([syncPromise, delPromise]);
      } else {
        const record = {
          id: bmId,
          dayNumber: null,
          pocId: parsedBook?.pocId || undefined,
          chapter: parsedChapter || undefined,
          periodName: parsedBook?.category || 'Scripture',
          referenceEn: refEn || `${passage.reference_en}:${v.verse}`,
          referenceMl: refMl || `${passage.reference_ml}:${v.verse}`,
          verseNumber: v.verse,
          en: v.en,
          ml: v.ml || '',
          note: ''
        };
        const syncPromise = enqueueCloudSyncMutation('ADD_BOOKMARK', 'appDataFolder/bookmarks.json', record);
        const putPromise = putRecord('bookmarks', record);
        syncCanonicalCardBookmarkState(bmId);
        deps.onBookmarkChange?.();
        await Promise.all([syncPromise, putPromise]);
      }
    });
    actions.appendChild(saveBtn);

    if (parsedBook) {
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'verse-icon-btn';
      openBtn.textContent = 'Open Ch ➔';
      openBtn.addEventListener('click', async () => {
        await openCanonicalChapter(parsedBook.pocId, parsedChapter);
        const target = document.getElementById(`canonical-verse-${parsedChapter}-${v.verse}`);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
          target.classList.add('audio-active-verse');
          setTimeout(() => target.classList.remove('audio-active-verse'), 2200);
        }
      });
      actions.appendChild(openBtn);
    }

    header.appendChild(refBadge);
    header.appendChild(actions);
    card.appendChild(header);

    const body = document.createElement('div');
    body.className = 'verse-body';
    if (v.en) {
      const pEn = document.createElement('p');
      pEn.className = 'verse-text-en';
      appendHighlightedText(pEn, v.en, q);
      body.appendChild(pEn);
    }
    if (v.ml) {
      const pMl = document.createElement('p');
      pMl.className = 'verse-text-ml lang-ml';
      appendHighlightedText(pMl, v.ml, q);
      body.appendChild(pMl);
    }
    card.appendChild(body);
    container.appendChild(card);
  });
}

export function openBibleChapterModal(book) {
  const modal = document.getElementById('bible-chapter-modal');
  const titleEl = document.getElementById('bible-chapter-modal-title');
  const subtitleEl = document.getElementById('bible-chapter-modal-subtitle');
  const grid = document.getElementById('bible-modal-chapter-grid');

  if (!modal || !grid) return;

  if (titleEl) titleEl.textContent = `${book.en} • ${book.ml}`;
  if (subtitleEl) {
    const testamentName = book.testament === 'OT' ? 'Old Testament' : 'New Testament';
    const deuteroNote = book.isDeuterocanonical ? ' • Deuterocanonical' : '';
    subtitleEl.textContent = `${book.chapters} ${book.chapters === 1 ? 'Chapter' : 'Chapters'} • ${book.category} (${testamentName}${deuteroNote})`;
  }

  grid.innerHTML = '';
  for (let ch = 1; ch <= book.chapters; ch++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bible-chapter-btn';
    btn.textContent = String(ch);
    btn.title = `${book.en} Chapter ${ch}`;

    const last = getLastReadPosition();
    if (last && last.pocId === book.pocId && last.chapter === ch) {
      btn.classList.add('active');
    }

    btn.addEventListener('click', () => {
      modal.classList.add('hidden');
      openCanonicalChapter(book.pocId, ch);
    });

    grid.appendChild(btn);
  }

  modal.classList.remove('hidden');
}

export async function openCanonicalChapter(pocId, chapterNum) {
  christmasSpeechEngine.stop();
  const book = getCanonicalBookByPocId(pocId);
  const ch = Math.max(1, Math.min(Number(chapterNum), book.chapters));

  canonicalState.selectedPocId = book.pocId;
  canonicalState.selectedChapter = ch;
  canonicalState.activeViewMode = 'reader';

  // Persist last read position
  try {
    localStorage.setItem('ephphatha_canonical_last_read', JSON.stringify({ pocId: book.pocId, chapter: ch }));
  } catch (_) {}

  // Switch UI view to Reader
  document.getElementById('bible-catalog-pane')?.classList.add('hidden');
  const readerPane = document.getElementById('bible-reader-pane');
  if (readerPane) readerPane.classList.remove('hidden');

  // Always ensure toolbar is visible when opening a chapter
  document.querySelector('.bible-reader-toolbar')?.classList.remove('toolbar-hidden');

  // Update Toolbar Title Badge & Quick Selectors
  const titleBadge = document.getElementById('bible-reader-title-badge');
  if (titleBadge) {
    titleBadge.textContent = `${book.en} ${ch} • ${book.ml} ${ch}`;
  }

  const readerBookSelect = document.getElementById('bible-reader-book-select');
  const readerChSelect = document.getElementById('bible-reader-ch-select');
  if (readerBookSelect) {
    readerBookSelect.value = String(book.pocId);
  }
  if (readerChSelect) {
    readerChSelect.innerHTML = '';
    for (let c = 1; c <= book.chapters; c++) {
      const opt = document.createElement('option');
      opt.value = String(c);
      opt.textContent = `Ch ${c}`;
      readerChSelect.appendChild(opt);
    }
    readerChSelect.value = String(ch);
    readerChSelect.onchange = (e) => {
      openCanonicalChapter(book.pocId, Number(e.target.value));
    };
  }

  // Calculate Next & Previous Continuous Navigation
  const prev = getPrevCanonicalChapter(book.pocId, ch);
  const next = getNextCanonicalChapter(book.pocId, ch);

  // Wire mini header buttons
  const prevMiniBtn = document.getElementById('btn-bible-prev-ch-mini');
  const nextMiniBtn = document.getElementById('btn-bible-next-ch-mini');

  if (prevMiniBtn) {
    prevMiniBtn.disabled = Boolean(prev.atStart);
    prevMiniBtn.onclick = () => openCanonicalChapter(prev.pocId, prev.chapter);
  }
  if (nextMiniBtn) {
    nextMiniBtn.disabled = Boolean(next.atEnd);
    nextMiniBtn.onclick = () => openCanonicalChapter(next.pocId, next.chapter);
  }

  // Wire bottom navigation cards
  const prevCard = document.getElementById('btn-bible-prev-ch-card');
  const nextCard = document.getElementById('btn-bible-next-ch-card');
  const prevTitle = document.getElementById('bible-prev-ch-title');
  const nextTitle = document.getElementById('bible-next-ch-title');

  if (prevCard && prevTitle) {
    if (prev.atStart) {
      prevTitle.textContent = 'Genesis 1 (Beginning)';
      prevCard.style.opacity = '0.5';
      prevCard.onclick = null;
    } else {
      prevTitle.textContent = `${prev.book.en} ${prev.chapter} • ${prev.book.ml}`;
      prevCard.style.opacity = '1';
      prevCard.onclick = () => openCanonicalChapter(prev.pocId, prev.chapter);
    }
  }

  if (nextCard && nextTitle) {
    if (next.atEnd) {
      nextTitle.textContent = 'Revelation 22 (End of Canon)';
      nextCard.style.opacity = '0.5';
      nextCard.onclick = null;
    } else {
      nextTitle.textContent = `${next.book.en} ${next.chapter} • ${next.book.ml}`;
      nextCard.style.opacity = '1';
      nextCard.onclick = () => openCanonicalChapter(next.pocId, next.chapter);
    }
  }

  // Display Loading Skeleton
  const versesStream = document.getElementById('bible-verses-stream');
  const jumpBar = document.getElementById('bible-verse-jump-bar');
  if (jumpBar) jumpBar.innerHTML = '';
  if (versesStream) {
    versesStream.innerHTML = `
      <div style="text-align: center; padding: 2.5rem 1rem; color: var(--text-secondary);">
        <div style="font-size: 1.5rem; margin-bottom: 0.5rem;" class="rotating-icon">⏳</div>
        <div style="font-weight: 700; font-size: 1rem; color: var(--text-primary); margin-bottom: 4px;">
          Opening ${book.en} ${ch} • ${book.ml} ${ch}...
        </div>
        <div style="font-size: 0.8rem;">Retrieving authentic Malayalam Bible text</div>
      </div>
    `;
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });

  // Fetch full sequential bilingual chapter using cache-first + 4-Tier failover gateway
  const refEn = `${book.en} ${ch}`;
  const refMl = `${book.ml} ${ch}`;
  const preferredVersion = getPreferredBibleVersion();

  try {
    const cached = await getCachedPassageInstant(refEn, preferredVersion);
    if (cached) {
      renderCanonicalChapterVerses(cached, book, ch);
      return;
    }
    const passageData = await fetchPassageWithFailover(refEn, refMl, { preferredVersion });
    renderCanonicalChapterVerses(passageData, book, ch);
  } catch (err) {
    if (versesStream) {
      versesStream.innerHTML = `
        <div style="text-align: center; padding: 2rem 1rem; color: var(--text-secondary);">
          <div style="font-size: 1.5rem; margin-bottom: 0.5rem;">⚠️</div>
          <p>Failed to load ${refEn}. Please check your connection.</p>
          <button type="button" class="ergonomic-btn" id="btn-retry-canonical-chapter">Retry</button>
        </div>
      `;
      versesStream.querySelector('#btn-retry-canonical-chapter')?.addEventListener('click', () => {
        openCanonicalChapter(pocId, ch);
      });
    }
  }
}

function renderCanonicalChapterVerses(passageData, book, chapterNum) {
  const jumpBar = document.getElementById('bible-verse-jump-bar');
  const versesStream = document.getElementById('bible-verses-stream');
  if (!versesStream) return;

  if (jumpBar) jumpBar.innerHTML = '';
  versesStream.innerHTML = '';

  const verses = passageData.verses || [];
  christmasSpeechEngine.stop();
  if (verses.length === 0) {
    versesStream.innerHTML = `<div style="text-align: center; padding: 2rem;">No verses available for this chapter.</div>`;
    return;
  }

  const preferredVersion = getPreferredBibleVersion();
  const scopeKey = `canonical_${book.pocId}_${chapterNum}_${passageData.translation_en || preferredVersion}`;
  beginVerseVersionScope('bible', scopeKey);

  const bookmarksMap = getAllRecordsMapSync('bookmarks');
  const jumpFrag = document.createDocumentFragment();
  const cardsFrag = document.createDocumentFragment();

  verses.forEach((v, idx) => {
    const vDomId = `canonical-verse-${chapterNum}-${v.verse}`;
    const bookmarkId = `bm_canonical_${book.pocId}_${chapterNum}_v${v.verse}`;
    const existingBookmark = bookmarksMap[bookmarkId] || null;
    const isBookmarked = Boolean(existingBookmark);
    const verseLoc = resolveVerseLocation(
      { ...v, bookId: book.id, pocId: book.pocId, chapter: chapterNum },
      `${book.en} ${chapterNum}`
    );

    // 1. Quick-Jump Pill
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'verse-pill';
    pill.textContent = `v.${v.verse}`;
    pill.addEventListener('click', () => {
      const target = document.getElementById(vDomId);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.classList.add('audio-active-verse');
        setTimeout(() => target.classList.remove('audio-active-verse'), 1800);
      }
    });
    jumpFrag.appendChild(pill);

    // 2. Verse Card
    const card = document.createElement('article');
    card.className = `verse-card ${isBookmarked ? 'verse-highlighted' : ''}`;
    card.id = vDomId;
    card.dataset.verseNumber = String(v.verse);
    card.dataset.bookmarkId = bookmarkId;

    const header = document.createElement('div');
    header.className = 'verse-card-header';

    const numBadge = document.createElement('span');
    numBadge.className = 'verse-num-badge';
    numBadge.dataset.refEn = `${book.en} ${chapterNum}:${v.verse}`;
    numBadge.dataset.refMl = `${book.ml} ${chapterNum}:${v.verse}`;
    numBadge.dataset.bookMl = book.ml;
    numBadge.dataset.verseKey = vDomId;

    const actions = document.createElement('div');
    actions.className = 'verse-actions';

    // Speak Button (TTS) — continues automatically verse by verse through the chapter
    const speakBtn = createVerseActionButton({
      icon: '🔊',
      title: 'Listen from this verse (continues automatically)',
      onClick: () => {
        if (deps.audioEngine && typeof deps.audioEngine.pause === 'function') {
          deps.audioEngine.pause();
        }
        const speakLang = canonicalState.langMode === 'ml' ? 'ml' : 'en';
        const liveVerses = verses.map((vv) => {
          const domId = `canonical-verse-${chapterNum}-${vv.verse}`;
          const texts = getActiveVerseTexts('bible', domId, vv.en, vv.ml || '');
          return { en: texts.en, ml: texts.ml };
        });
        christmasSpeechEngine.startFromVerse(liveVerses, idx, speakLang, {
          scopeId: `bible_${book.pocId}_${chapterNum}`,
          onStateChange: ({ isPlaying, currentIndex }) => {
            versesStream.querySelectorAll('.verse-card.audio-active-verse').forEach(el => {
              el.classList.remove('audio-active-verse');
            });
            versesStream.querySelectorAll('[data-bible-speak-idx]').forEach(b => {
              b.classList.remove('is-speaking-verse');
              setVerseActionButtonIcon(b, '🔊');
              b.title = 'Listen from this verse (continues automatically)';
            });
            if (isPlaying && currentIndex >= 0) {
              const activeVerse = verses[currentIndex];
              const activeDomId = `canonical-verse-${chapterNum}-${activeVerse?.verse}`;
              const activeCard = document.getElementById(activeDomId);
              if (activeCard) {
                activeCard.classList.add('audio-active-verse');
                activeCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
              }
              const activeBtn = versesStream.querySelector(`[data-bible-speak-idx="${currentIndex}"]`);
              if (activeBtn) {
                activeBtn.classList.add('is-speaking-verse');
                setVerseActionButtonIcon(activeBtn, '⏹');
                activeBtn.title = 'Stop continuous verse reading';
              }
            }
          },
          onWarning: (msg) => {
            if (typeof deps.showToast === 'function') deps.showToast(msg);
          }
        });
      }
    });
    speakBtn.dataset.bibleSpeakIdx = String(idx);

    // Bookmark / Highlight Button
    const bmBtn = createVerseActionButton({
      icon: '🔖',
      title: isBookmarked ? 'Remove highlight & bookmark' : 'Highlight & bookmark verse',
      isActive: isBookmarked
    });
    bmBtn.dataset.canonicalBmBtn = 'true';

    const notePreview = document.createElement('div');
    notePreview.className = `verse-note-chip ${existingBookmark?.note ? '' : 'hidden'}`;
    if (existingBookmark?.note) {
      notePreview.textContent = `📝 ${existingBookmark.note}`;
    }

    // Inline Note Button & Editor (declared before toggleHighlightAndBookmark so body-tap note protection can open it)
    const hasNote = Boolean(existingBookmark?.note);
    const noteBtn = createVerseActionButton({
      icon: '📝',
      title: hasNote ? 'View or edit personal note' : 'Add personal note',
      isActive: hasNote
    });
    noteBtn.dataset.canonicalNoteBtn = 'true';

    const noteEditor = document.createElement('div');
    noteEditor.className = 'verse-note-editor hidden';
    const noteInput = document.createElement('input');
    noteInput.type = 'text';
    noteInput.className = 'verse-note-input';
    noteInput.placeholder = 'Write a short reflection or note...';
    noteInput.maxLength = 240;
    noteInput.value = existingBookmark?.note || '';

    const toggleHighlightAndBookmark = async (forceSaveNote = null, { fromBodyTap = false } = {}) => {
      const activeBookmarks = getAllRecordsMapSync('bookmarks');
      const existing = activeBookmarks[bookmarkId];
      if (forceSaveNote === null && fromBodyTap && existing && String(existing.note || '').trim().length > 0) {
        noteInput.value = existing.note || '';
        noteEditor.classList.remove('hidden');
        noteInput.focus();
        deps.showToast?.('📝 Saved note protected — tap 🔖 or 📝 to edit/remove');
        return;
      }

      if (existing && forceSaveNote === null) {
        const deletedSnapshot = { ...existing };
        const syncPromise = enqueueCloudSyncMutation('REMOVE_BOOKMARK', 'appDataFolder/bookmarks.json', { id: bookmarkId });
        const delPromise = deleteRecord('bookmarks', bookmarkId);
        syncCanonicalCardBookmarkUi(card, bookmarkId, { syncNoteInput: true });
        deps.onBookmarkChange?.();
        const refLabel = `${book.en} ${chapterNum}:${v.verse}`;
        deps.showUndoToast?.({
          message: deletedSnapshot.note
            ? `Removed bookmark & note (${refLabel})`
            : `Removed bookmark (${refLabel})`,
          onUndo: async () => {
            const addSyncPromise = enqueueCloudSyncMutation('ADD_BOOKMARK', 'appDataFolder/bookmarks.json', deletedSnapshot);
            const putPromise = putRecord('bookmarks', deletedSnapshot);
            syncCanonicalCardBookmarkUi(card, bookmarkId, { syncNoteInput: true });
            deps.onBookmarkChange?.();
            await Promise.all([addSyncPromise, putPromise]);
          }
        });
        await Promise.all([syncPromise, delPromise]);
      } else {
        const liveTexts = getActiveVerseTexts('bible', vDomId, v.en, v.ml || '');
        const bookmarkRecord = {
          id: bookmarkId,
          dayNumber: null,
          pocId: book.pocId,
          chapter: chapterNum,
          periodName: book.category,
          referenceEn: `${book.en} ${chapterNum}:${v.verse}`,
          referenceMl: `${book.ml} ${chapterNum}:${v.verse}`,
          verseNumber: v.verse,
          en: liveTexts.en,
          ml: liveTexts.ml,
          note: forceSaveNote !== null ? forceSaveNote : (existing?.note || '')
        };
        const syncPromise = enqueueCloudSyncMutation('ADD_BOOKMARK', 'appDataFolder/bookmarks.json', bookmarkRecord);
        const putPromise = putRecord('bookmarks', bookmarkRecord);
        syncCanonicalCardBookmarkUi(card, bookmarkId, { syncNoteInput: forceSaveNote !== null });
        deps.onBookmarkChange?.();
        await Promise.all([syncPromise, putPromise]);
      }
    };

    bmBtn.addEventListener('click', () => toggleHighlightAndBookmark(null, { fromBodyTap: false }));

    const noteSaveBtn = document.createElement('button');
    noteSaveBtn.type = 'button';
    noteSaveBtn.className = 'verse-icon-btn bookmarked';
    noteSaveBtn.textContent = 'Save';
    noteSaveBtn.addEventListener('click', async () => {
      const cleanNote = noteInput.value.trim();
      noteEditor.classList.add('hidden');
      await toggleHighlightAndBookmark(cleanNote);
    });
    noteInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') noteSaveBtn.click();
    });
    noteEditor.appendChild(noteInput);
    noteEditor.appendChild(noteSaveBtn);

    noteBtn.addEventListener('click', () => {
      const activeBookmarks = getAllRecordsMapSync('bookmarks');
      noteInput.value = activeBookmarks[bookmarkId]?.note || '';
      noteEditor.classList.toggle('hidden');
      if (!noteEditor.classList.contains('hidden')) {
        noteInput.focus();
      }
    });

    // Share Button
    const shareBtn = createVerseActionButton({
      icon: '📤',
      title: 'Share verse to WhatsApp / apps or save image card',
      onClick: async () => {
        const liveTexts = getActiveVerseTexts('bible', vDomId, v.en, v.ml || '');
        await shareOrSaveVerseCard({
          periodName: 'Holy Scripture',
          periodAccentHex: '#2B8CBE',
          referenceEn: `${book.en} ${chapterNum}:${v.verse}`,
          referenceMl: `${book.ml} ${chapterNum}:${v.verse}`,
          verseNumber: v.verse,
          textEn: liveTexts.en,
          textMl: liveTexts.ml,
          langMode: canonicalState.langMode || 'bilingual'
        });
      }
    });

    actions.appendChild(speakBtn);
    actions.appendChild(bmBtn);
    actions.appendChild(noteBtn);
    actions.appendChild(shareBtn);

    header.appendChild(numBadge);
    header.appendChild(actions);
    card.appendChild(header);

    // Verse Text Container (Tap-to-Highlight / Bookmark)
    const body = document.createElement('div');
    body.className = 'verse-body verse-body-tappable';
    body.title = 'Tap verse to highlight & save to Saved tab';
    body.addEventListener('click', () => {
      if (Number(card.dataset.suppressBookmarkUntil || 0) > Date.now()) return;
      const sel = window.getSelection ? String(window.getSelection()) : '';
      if (sel.length > 0) return; // Don't toggle if user is selecting text
      toggleHighlightAndBookmark(null, { fromBodyTap: true });
    });

    // English Text
    const enP = document.createElement('p');
    enP.className = 'verse-text-en canonical-verse-en';
    enP.textContent = v.en;
    body.appendChild(enP);

    // Malayalam POC Text
    let mlP = null;
    if (v.ml) {
      mlP = document.createElement('p');
      mlP.className = 'verse-text-ml canonical-verse-ml';
      mlP.textContent = v.ml;
      body.appendChild(mlP);
    }

    // Latin Nova Vulgata Text (Rendered only if Latin is enabled by user)
    const showLatin = localStorage.getItem('ephphatha_show_latin') === 'true';
    if (v.la) {
      const laP = document.createElement('p');
      laP.className = 'verse-text-latin canonical-verse-la';
      laP.innerHTML = `<em>Vulgata:</em> "${v.la}"`;
      if (!showLatin) laP.style.display = 'none';
      body.appendChild(laP);
    }

    card.appendChild(body);
    card.appendChild(notePreview);
    card.appendChild(noteEditor);

    attachVerseVersionSwitcher({
      viewId: 'bible',
      scopeKey,
      verseKey: vDomId,
      location: verseLoc,
      refEn: `${book.en} ${chapterNum}:${v.verse}`,
      refMl: `${book.ml} ${chapterNum}:${v.verse}`,
      bookMl: book.ml,
      mode: canonicalState.langMode || 'bilingual',
      preferredVersion,
      actualEnVer: passageData.translation_en || '',
      defaultEn: v.en,
      defaultMl: v.ml || '',
      cardEl: card,
      badgeEl: numBadge,
      enEl: enP,
      mlEl: mlP,
      onFeedback: (msg) => deps.showToast?.(msg)
    });

    cardsFrag.appendChild(card);
  });

  if (jumpBar) jumpBar.appendChild(jumpFrag);
  versesStream.appendChild(cardsFrag);
  applyLanguageModeToReader();
  schedulePassageVersionPrefetch('bible', [{ bookId: book.id, pocId: book.pocId, chapter: chapterNum }]);
}

export function applyLanguageModeToReader() {
  christmasSpeechEngine.stop();
  const mode = canonicalState.langMode;
  document.querySelectorAll('.canonical-verse-en').forEach(el => {
    el.style.display = (mode === 'bilingual' || mode === 'en') ? 'block' : 'none';
  });
  document.querySelectorAll('.canonical-verse-ml').forEach(el => {
    el.style.display = (mode === 'bilingual' || mode === 'ml') ? 'block' : 'none';
  });
  const showLatin = localStorage.getItem('ephphatha_show_latin') === 'true';
  document.querySelectorAll('.canonical-verse-la').forEach(el => {
    el.style.display = showLatin ? 'block' : 'none';
  });
  document.querySelectorAll('#bible-verses-stream .verse-num-badge').forEach(badge => {
    const verseKey = badge.dataset.verseKey;
    if (verseKey) {
      refreshVerseBadgeForMode('bible', verseKey, mode);
    }
  });
}

/**
 * Populates Quick-Jump Book selector dropdown in Catalog & Reader Toolbar
 */
function populateQuickBookDropdowns() {
  const quickSelect = document.getElementById('bible-quick-book-dropdown');
  const readerBookSelect = document.getElementById('bible-reader-book-select');

  const groups = [
    { label: 'Pentateuch / Torah (5)', filter: b => b.pocId >= 1 && b.pocId <= 5 },
    { label: 'Historical Books (16)', filter: b => b.category === 'Historical' },
    { label: 'Wisdom & Poetry (7)', filter: b => b.category === 'Wisdom' },
    { label: 'Prophetic Books (18)', filter: b => b.category === 'Prophets' },
    { label: 'Gospels & Acts (5)', filter: b => b.category === 'Gospel' || b.en === 'Acts' },
    { label: 'Epistles & Letters (21)', filter: b => b.category === 'Epistle' },
    { label: 'Apocalypse / Revelation (1)', filter: b => b.en === 'Revelation' }
  ];

  if (quickSelect) {
    quickSelect.innerHTML = '<option value="">⚡ Jump to Book (All 73 Books)...</option>';
    groups.forEach(g => {
      const optgroup = document.createElement('optgroup');
      optgroup.label = g.label;
      CANONICAL_BIBLE_BOOKS.filter(g.filter).forEach(b => {
        const opt = document.createElement('option');
        opt.value = String(b.pocId);
        opt.textContent = `${b.pocId}. ${b.en} (${b.ml}) — ${b.chapters} ch`;
        optgroup.appendChild(opt);
      });
      quickSelect.appendChild(optgroup);
    });

    quickSelect.addEventListener('change', (e) => {
      const pocId = Number(e.target.value);
      if (pocId) {
        const book = getCanonicalBookByPocId(pocId);
        if (book) {
          openBibleChapterModal(book);
          quickSelect.value = '';
        }
      }
    });
  }

  if (readerBookSelect) {
    readerBookSelect.innerHTML = '';
    CANONICAL_BIBLE_BOOKS.forEach(b => {
      const opt = document.createElement('option');
      opt.value = String(b.pocId);
      opt.textContent = `${b.en} • ${b.ml}`;
      readerBookSelect.appendChild(opt);
    });

    readerBookSelect.addEventListener('change', (e) => {
      const pocId = Number(e.target.value);
      if (pocId) {
        openCanonicalChapter(pocId, 1);
      }
    });
  }
}

/**
 * Auto-hiding sticky navigation bar when scrolling down to read,
 * smoothly returning when scrolling up to navigate.
 */
function initToolbarAutoHideOnScroll() {
  let lastScrollY = window.scrollY || 0;
  let ticking = false;
  const SCROLL_THRESHOLD = 8; // Small delta to prevent micro-jitter

  window.addEventListener('scroll', () => {
    if (!ticking) {
      window.requestAnimationFrame(() => {
        handleToolbarScroll();
        ticking = false;
      });
      ticking = true;
    }
  }, { passive: true });

  function handleToolbarScroll() {
    const readerPane = document.getElementById('bible-reader-pane');
    if (!readerPane || readerPane.classList.contains('hidden')) return;

    const toolbar = document.querySelector('.bible-reader-toolbar');
    if (!toolbar) return;

    const currentScrollY = Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);
    const delta = currentScrollY - lastScrollY;

    // Always show toolbar when near the top of the passage
    if (currentScrollY <= 40) {
      toolbar.classList.remove('toolbar-hidden');
      lastScrollY = currentScrollY;
      return;
    }

    // Ignore tiny scroll changes
    if (Math.abs(delta) < SCROLL_THRESHOLD) {
      return;
    }

    if (delta > 0) {
      // User is scrolling DOWN to read verses -> hide toolbar to maximize vertical reading area
      toolbar.classList.add('toolbar-hidden');
    } else {
      // User is scrolling UP -> reveal navigation toolbar
      toolbar.classList.remove('toolbar-hidden');
    }

    lastScrollY = currentScrollY;
  }
}

/**
 * Zero-Footprint Quick Search & Scroll-to-Top on the Bible Catalog:
 * - Zero permanent screen footprint (stays hidden while search input is in view).
 * - Appears only when search bar is scrolled out of view AND user scrolls upward,
 *   then auto-hides after 2.8s of scroll idle.
 * - Focuses the search input synchronously inside the user tap so mobile keyboards
 *   open immediately while smoothly scrolling to the top.
 */
function initCatalogQuickSearchTrigger() {
  const pillBtn = document.getElementById('btn-bible-quick-search');
  const searchInput = document.getElementById('bible-search-input');
  const viewBible = document.getElementById('view-bible');
  const catalogPane = document.getElementById('bible-catalog-pane');
  const bibleNavBtn = document.querySelector('[data-nav-tab="bible"]');

  if (!pillBtn || !searchInput || !viewBible || !catalogPane) return;

  let isSearchBarVisible = true;
  let lastScrollY = window.scrollY || 0;
  let ticking = false;
  let hideTimerId = null;

  const isCatalogActive = () =>
    !viewBible.classList.contains('hidden') && !catalogPane.classList.contains('hidden');

  const hidePill = () => {
    if (hideTimerId) {
      clearTimeout(hideTimerId);
      hideTimerId = null;
    }
    pillBtn.classList.remove('visible');
  };

  const showPillWithIdleAutoHide = () => {
    if (!isCatalogActive() || isSearchBarVisible) {
      hidePill();
      return;
    }
    pillBtn.classList.add('visible');
    if (hideTimerId) clearTimeout(hideTimerId);
    hideTimerId = setTimeout(() => {
      pillBtn.classList.remove('visible');
      hideTimerId = null;
    }, 2800);
  };

  const triggerTopAndSearchFocus = () => {
    hidePill();
    // Focus synchronously within user gesture so mobile keyboards open immediately
    searchInput.focus({ preventScroll: true });
    if (searchInput.value) {
      searchInput.select();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  pillBtn.addEventListener('click', triggerTopAndSearchFocus);

  // Tapping the active Bible bottom-nav tab while scrolled down also jumps to search
  bibleNavBtn?.addEventListener('click', () => {
    const currentY = Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);
    if (isCatalogActive() && currentY > 120) {
      triggerTopAndSearchFocus();
    }
  });

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        isSearchBarVisible = Boolean(entry?.isIntersecting);
        if (isSearchBarVisible) {
          hidePill();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(searchInput);
  }

  window.addEventListener(
    'scroll',
    () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        ticking = false;
        const currentY = Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);
        const delta = currentY - lastScrollY;
        lastScrollY = currentY;

        if (!isCatalogActive() || currentY <= 180) {
          hidePill();
          return;
        }

        if (!('IntersectionObserver' in window)) {
          isSearchBarVisible = currentY <= 220;
        }

        if (delta < -6 && !isSearchBarVisible) {
          showPillWithIdleAutoHide();
        } else if (delta > 16) {
          hidePill();
        }
      });
    },
    { passive: true }
  );
}

const ALLOWED_PARISH_RETURN_ORIGINS = new Set([
  'https://stmarys-hub.github.io',
  'https://stmarysyroclt.org',
  'https://www.stmarysyroclt.org',
  'https://parish-7tg.pages.dev',
  'http://127.0.0.1:4321',
  'http://localhost:4321',
]);

const DEFAULT_PARISH_LITURGY_URL = 'https://stmarys-hub.github.io/syro-malabar-clt/liturgy';

function resolveSafeParishReturnUrl(rawReturnTo) {
  if (typeof rawReturnTo === 'string' && rawReturnTo.trim()) {
    try {
      const parsed = new URL(rawReturnTo.trim());
      if (ALLOWED_PARISH_RETURN_ORIGINS.has(parsed.origin)) {
        return parsed.toString();
      }
    } catch (_) { /* fall back to default */ }
  }
  return DEFAULT_PARISH_LITURGY_URL;
}

/**
 * Safely parses a Scripture citation (e.g. "Luke 2:21-38", "Acts 6:8-7:2, 54-60", "Sirach 2:7-11")
 * against the 73-book Catholic canonical allowlist, opens the chapter in the Canonical Bible
 * reader, highlights the requested verse range, and displays a dismissible liturgical banner.
 */
export async function openCanonicalPassageByRef(rawRef, { label = '', from = '', returnTo = '' } = {}) {
  if (typeof rawRef !== 'string' || !rawRef.trim()) return false;
  const cleaned = rawRef.replace(/[–—]/g, '-').trim().slice(0, 100);
  const match = cleaned.match(
    /^([1-3]?\s*[A-Za-z][A-Za-z\s.'-]{1,30}?)\s+(\d{1,3})(?::(\d{1,3})(?:\s*-\s*(\d{1,3}))?)?/
  );
  if (!match) return false;

  const bookName = match[1].trim();
  const chapterNum = Number(match[2]);
  const startVerse = match[3] ? Number(match[3]) : null;
  const endVerse = match[4] ? Number(match[4]) : startVerse;

  const book = getCanonicalBookByName(bookName);
  if (!book || !Number.isFinite(chapterNum)) return false;

  await openCanonicalChapter(book.pocId, chapterNum);

  const versesStream = document.getElementById('bible-verses-stream');
  if (!versesStream) return true;

  // Render an XSS-safe dismissible Liturgical Reading Banner using textContent only
  const existingBanner = document.getElementById('ephphatha-liturgy-deeplink-banner');
  if (existingBanner) existingBanner.remove();

  const banner = document.createElement('div');
  banner.id = 'ephphatha-liturgy-deeplink-banner';
  banner.setAttribute('role', 'status');
  banner.style.cssText =
    'margin: 0 0 14px 0; padding: 12px 16px; border-radius: 12px; border: 1px solid rgba(196, 154, 69, 0.55); background: rgba(196, 154, 69, 0.12); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; font-size: 0.9rem;';

  const infoWrap = document.createElement('div');
  const heading = document.createElement('strong');
  heading.textContent = label
    ? `${label.slice(0, 60)}: ${cleaned}`
    : `Holy Qurbana Reading: ${cleaned}`;
  infoWrap.appendChild(heading);

  const sub = document.createElement('div');
  sub.style.cssText = 'font-size: 0.8rem; opacity: 0.85; margin-top: 2px;';
  sub.textContent = startVerse
    ? `Highlighted vv. ${startVerse}${endVerse && endVerse > startVerse ? `–${endVerse}` : ''} • English & Malayalam POC Catholic Bible`
    : 'Opened in English & Malayalam POC Catholic Bible';
  infoWrap.appendChild(sub);
  banner.appendChild(infoWrap);

  const actionsWrap = document.createElement('div');
  actionsWrap.style.cssText = 'display: flex; align-items: center; gap: 10px;';

  if (from === 'parish-web') {
    const backLink = document.createElement('a');
    backLink.href = resolveSafeParishReturnUrl(returnTo);
    backLink.rel = 'noopener noreferrer';
    backLink.textContent = "← St. Mary's Liturgy";
    backLink.style.cssText = 'font-weight: 700; text-decoration: underline; font-size: 0.82rem; color: inherit;';
    actionsWrap.appendChild(backLink);
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Dismiss reading banner');
  closeBtn.textContent = '×';
  closeBtn.style.cssText =
    'border: none; background: transparent; color: inherit; font-size: 1.25rem; line-height: 1; cursor: pointer; padding: 2px 6px;';
  closeBtn.addEventListener('click', () => banner.remove());
  actionsWrap.appendChild(closeBtn);
  banner.appendChild(actionsWrap);

  versesStream.insertAdjacentElement('beforebegin', banner);

  // Highlight requested liturgical verse range & scroll first verse into view
  if (startVerse) {
    const endV = Math.max(startVerse, endVerse || startVerse);
    let firstEl = null;
    for (let v = startVerse; v <= endV; v++) {
      const card = document.getElementById(`canonical-verse-${chapterNum}-${v}`);
      if (card) {
        card.style.borderLeft = '4px solid #C49A45';
        card.style.background = 'rgba(196, 154, 69, 0.10)';
        if (!firstEl) firstEl = card;
      }
    }
    if (firstEl) {
      setTimeout(() => {
        firstEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
    }
  }

  return true;
}
