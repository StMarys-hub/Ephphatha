/**
 * EPHPHATHA UI LAYER: DAILY READING FOCUS CHECK & YALDA (CHRISTMAS DAY) QUIZ UI
 *
 * Strictly scoped to:
 *  1. Every day's Reading Focus Check card inside the Day Reader (Days 1-25)
 *     - Respects strict anti-spoiler rule: sealed before calendar day of reading
 *       (Dec 1-25) and never exposes correct answers before the reader responds.
 *  2. Final Day Quiz ("Christmas Day Finale: Journey to Bethlehem Quiz")
 *     - Interactive one-question-at-a-time modal with joyful Syro-Malabar
 *       Yalda greeting, final score, heartfelt message, and traditional blessing.
 */

import {
  YALDA_FINALE_QUIZ,
  checkYaldaQuizAnswer,
  getChristmasQuizLockedMessage,
  getDailyFocusEntry,
  getDailyFocusQuestion,
  getDailyFocusStats,
  getYaldaFinaleOutcome,
  isChristmasQuizUnlocked,
  isDailyFocusUnlocked,
  loadYaldaQuizRecord,
  saveYaldaQuizResult,
  submitDailyFocusAnswer
} from '../domain/christmasFocusQuiz.js?v=3.7.7';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

/**
 * Renders the Daily Reading Focus Check card inside the Day Reader.
 * NEVER renders `correctIndex` or answer hints into DOM before the reader responds.
 */
export function renderDailyFocusCardHtml(day, langMode = 'bilingual', now = new Date(), entryOverride = null) {
  const showEn = langMode === 'bilingual' || langMode === 'en';
  const showMl = langMode === 'bilingual' || langMode === 'ml';
  const isMlOnly = langMode === 'ml';
  const unlockInfo = isDailyFocusUnlocked(day.day, now);
  const question = getDailyFocusQuestion(day.day);
  const entry = entryOverride || getDailyFocusEntry(day.day);
  const hasAnswered = Boolean(entry && Number.isInteger(entry.selectedIndex));
  const isDay25 = day.day === 25;
  const quizGate = isDay25 ? isChristmasQuizUnlocked(now) : null;

  const kickerLabel = isDay25
    ? (isMlOnly ? '✝️ തിരുപ്പിറവി തിരുനാൾ • വായനാപരിശോധന' : '✝️ FEAST OF THE NATIVITY • READING FOCUS CHECK')
    : (isMlOnly ? '✝️ മംഗളവാർത്താക്കാലം • വായനാപരിശോധന' : '✝️ SEASON OF SUBARA • READING FOCUS CHECK');

  if (!unlockInfo.unlocked) {
    return `
      <section class="xmas-focus-card is-sealed" id="xmas-daily-focus-card" aria-label="Daily Reading Focus Check">
        <div class="xmas-focus-header">
          <div class="xmas-focus-kicker-row">
            <span class="xmas-focus-kicker ${isMlOnly ? 'lang-ml' : ''}" ${isMlOnly ? 'lang="ml"' : ''}>${kickerLabel}</span>
            <span class="xmas-focus-status-pill is-locked ${isMlOnly ? 'lang-ml' : ''}" ${isMlOnly ? 'lang="ml"' : ''}>🔒 ${isMlOnly ? `${escapeHtml(unlockInfo.unlocksOnLabelMl)}-ന് തുറക്കും` : `Opens ${escapeHtml(unlockInfo.unlocksOnLabel)}`}</span>
          </div>
          <h3 class="${isMlOnly ? 'lang-ml' : ''}" ${isMlOnly ? 'lang="ml"' : ''}>
            ${isMlOnly ? 'ഇന്നത്തെ വായനാപരിശോധന' : 'Reading Focus Check'}
          </h3>
        </div>

        <div class="xmas-focus-sealed-body">
          <div class="xmas-focus-sealed-icon" aria-hidden="true">🕯️</div>
          <div class="xmas-focus-sealed-text">
            ${showEn ? `
              <p class="xmas-focus-sealed-title">Sealed until ${escapeHtml(unlockInfo.unlocksOnLabel)} (${unlockInfo.daysRemaining} ${unlockInfo.daysRemaining === 1 ? 'day' : 'days'} away)</p>
              <p class="xmas-focus-sealed-desc">
                Peace be with you, dear friend! In our Journey to Bethlehem, each day’s focus question and answer remain gently sealed until the day of reading arrives — so every morning’s Scripture opens fresh in your heart.
              </p>
            ` : ''}
            ${showMl ? `
              <p class="xmas-focus-sealed-ml lang-ml" lang="ml">
                ${escapeHtml(unlockInfo.unlocksOnLabelMl)} വരെ കാത്തിരിക്കാം — ഓരോ ദിവസത്തെയും ചോദ്യവും ഉത്തരവും ആ ദിവസം എത്തുമ്പോൾ മാത്രമേ തുറക്കൂ.
              </p>
            ` : ''}
          </div>
        </div>
      </section>
    `;
  }

  const optionsHtml = question.options.map((opt, idx) => {
    let stateClass = '';
    let stateIcon = '';
    let srStatus = '';
    if (hasAnswered) {
      if (idx === question.correctIndex) {
        stateClass = 'is-correct';
        stateIcon = '✓';
        srStatus = '<span class="sr-only">Correct answer</span>';
      } else if (idx === entry.selectedIndex) {
        stateClass = 'is-selected-wrong';
        stateIcon = '✕';
        srStatus = '<span class="sr-only">Your choice, incorrect</span>';
      } else {
        stateClass = 'is-dimmed';
      }
    }

    return `
      <button
        type="button"
        class="xmas-focus-opt-btn ${stateClass}"
        data-xmas-focus-opt="${idx}"
        ${hasAnswered ? 'disabled' : ''}
        aria-pressed="${hasAnswered && entry.selectedIndex === idx ? 'true' : 'false'}"
      >
        <span class="xmas-focus-opt-letter" aria-hidden="true">${escapeHtml(opt.key)}</span>
        <span class="xmas-focus-opt-copy">
          ${showEn ? `<span class="xmas-focus-opt-en">${escapeHtml(opt.en)}</span>` : ''}
          ${showMl ? `<span class="xmas-focus-opt-ml lang-ml" lang="ml">${escapeHtml(opt.ml)}</span>` : ''}
        </span>
        ${srStatus}
        ${stateIcon ? `<span class="xmas-focus-opt-mark" aria-hidden="true">${stateIcon}</span>` : ''}
      </button>
    `;
  }).join('');

  const feedbackHtml = hasAnswered ? `
    <div class="xmas-focus-feedback ${entry.isCorrect ? 'is-correct' : 'is-gentle'}" id="xmas-focus-feedback-box" tabindex="-1" role="status" aria-live="polite">
      <div class="xmas-focus-feedback-head">
        <span class="${isMlOnly ? 'lang-ml' : ''}" ${isMlOnly ? 'lang="ml"' : ''}>
          ${entry.isCorrect
            ? (isMlOnly ? '🌟 വളരെ നന്നായി — കൃത്യമായ ഉത്തരം!' : '🌟 Pastoral Joy — Attentive Reading!')
            : (isMlOnly ? '🕊️ ഒരു ചെറിയ ഓർമ്മപ്പെടുത്തൽ' : '🕊️ Gentle Pastoral Guidance')}
        </span>
        <span class="xmas-focus-verse-clue">📖 ${escapeHtml(question.verseClue)}</span>
      </div>
      ${showEn ? `<p class="xmas-focus-feedback-en">${escapeHtml(entry.isCorrect ? question.feedbackCorrectEn : question.feedbackGentleEn)}</p>` : ''}
      ${showMl ? `<p class="xmas-focus-feedback-ml lang-ml" lang="ml">${escapeHtml(entry.isCorrect ? question.feedbackCorrectMl : question.feedbackGentleMl)}</p>` : ''}
    </div>
  ` : '';

  const statusPillText = hasAnswered
    ? (entry.isCorrect
      ? (isMlOnly ? '✓ ശരിയായ ഉത്തരം' : '✓ Focused')
      : (isMlOnly ? '✓ വായിച്ചു' : '✓ Reviewed'))
    : (isMlOnly ? '1 ചോദ്യം • A–D' : '1 Question • A–D');

  return `
    <section class="xmas-focus-card ${hasAnswered ? 'is-answered' : ''}" id="xmas-daily-focus-card" aria-label="Daily Reading Focus Check">
      <div class="xmas-focus-header">
        <div class="xmas-focus-kicker-row">
          <span class="xmas-focus-kicker ${isMlOnly ? 'lang-ml' : ''}" ${isMlOnly ? 'lang="ml"' : ''}>${kickerLabel}</span>
          <span class="xmas-focus-status-pill ${hasAnswered ? (entry.isCorrect ? 'is-correct' : 'is-reviewed') : ''} ${isMlOnly ? 'lang-ml' : ''}" ${isMlOnly ? 'lang="ml"' : ''}>
            ${statusPillText}
          </span>
        </div>
        <h3 class="${isMlOnly ? 'lang-ml' : ''}" ${isMlOnly ? 'lang="ml"' : ''}>
          ${isMlOnly ? 'വായനാപരിശോധന' : 'Reading Focus Check'}
        </h3>
      </div>

      <div class="xmas-focus-pastoral-note">
        <span class="xmas-focus-priest-icon" aria-hidden="true">🕊️</span>
        <div>
          ${showEn ? `<p class="xmas-focus-greeting-en">${escapeHtml(question.pastoralGreetingEn)}</p>` : ''}
          ${showMl ? `<p class="xmas-focus-greeting-ml lang-ml" lang="ml">${escapeHtml(question.pastoralGreetingMl)}</p>` : ''}
        </div>
      </div>

      <div class="xmas-focus-question-box">
        ${showEn ? `<p class="xmas-focus-q-en">${escapeHtml(question.questionEn)}</p>` : ''}
        ${showMl ? `<p class="xmas-focus-q-ml lang-ml" lang="ml">${escapeHtml(question.questionMl)}</p>` : ''}
      </div>

      <div class="xmas-focus-options" role="group" aria-label="Multiple choice options">
        ${optionsHtml}
      </div>

      ${feedbackHtml}

      ${isDay25 ? `
        <div class="xmas-day25-quiz-cta ${quizGate.unlocked ? '' : 'is-sealed'}">
          <div class="xmas-day25-quiz-cta-text">
            <strong class="${isMlOnly ? 'lang-ml' : ''}" ${isMlOnly ? 'lang="ml"' : ''}>
              ${isMlOnly ? '🌟 ക്രിസ്മസ് ദിന ക്വിസ്' : '🌟 Christmas Day Finale: Journey to Bethlehem Quiz'}
            </strong>
            <span class="${isMlOnly ? 'lang-ml' : ''}" ${isMlOnly ? 'lang="ml"' : ''}>
              ${quizGate.unlocked
                ? (isMlOnly ? '10 ചോദ്യങ്ങളിലൂടെ ബേത്‌ലെഹെം യാത്ര ആഘോഷിക്കാം — സീറോ-മലബാർ ക്രിസ്മസ് ആശീർവാദത്തോടെ!' : 'Celebrate the Nativity with 10 interactive questions and a traditional Syro-Malabar Christmas blessing!')
                : (isMlOnly ? 'ഈ ക്വിസ് ക്രിസ്മസ് ദിനത്തിൽ (ഡിസംബർ 25) മാത്രമേ തുറക്കൂ.' : 'This special finale quiz opens exclusively on Christmas Day (December 25).')}
            </span>
          </div>
          <button
            type="button"
            class="xmas-primary-btn ${quizGate.unlocked ? '' : 'is-locked'}"
            id="btn-day25-start-yalda-quiz"
            ${quizGate.unlocked ? '' : 'aria-disabled="true"'}
          >
            <span aria-hidden="true">${quizGate.unlocked ? '🎄' : '🔒'}</span>
            <span class="${isMlOnly ? 'lang-ml' : ''}" ${isMlOnly ? 'lang="ml"' : ''}>${quizGate.unlocked
              ? (isMlOnly ? 'ക്രിസ്മസ് ക്വിസ് തുടങ്ങാം' : 'Start Christmas Quiz')
              : (isMlOnly ? 'ഡിസംബർ 25-ന് തുറക്കും' : 'Opens Dec 25 (Christmas Day)')}</span>
          </button>
        </div>
      ` : ''}
    </section>
  `;
}

export function bindDailyFocusEvents(container, day, { langMode, showToast, onOpenYaldaQuiz, onFocusUpdated } = {}) {
  const card = container.querySelector('#xmas-daily-focus-card');
  if (!card) return;

  card.querySelectorAll('[data-xmas-focus-opt]').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-xmas-focus-opt'));
      const res = submitDailyFocusAnswer(day.day, idx);
      if (!res.ok) {
        if (res.locked && typeof showToast === 'function') {
          showToast(`🔒 This focus check opens on ${res.unlocksOnLabel}.`);
        }
        return;
      }

      const wrapper = document.createElement('div');
      wrapper.innerHTML = renderDailyFocusCardHtml(day, langMode, new Date(), res.saved ? null : res.entry);
      const nextCard = wrapper.firstElementChild;
      if (nextCard) {
        card.replaceWith(nextCard);
        bindDailyFocusEvents(container, day, { langMode, showToast, onOpenYaldaQuiz, onFocusUpdated });
        const feedbackEl = nextCard.querySelector('#xmas-focus-feedback-box');
        if (feedbackEl) {
          feedbackEl.focus({ preventScroll: true });
          feedbackEl.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
        }
      }

      if (typeof showToast === 'function') {
        if (!res.saved) {
          showToast('⚠️ Could not save locally — browser storage may be restricted.');
        } else {
          showToast(res.isCorrect
            ? '🌟 Well done! Attentive reading saved locally.'
            : '🕊️ Pastoral insight revealed — keep pondering today’s Word!');
        }
      }
      if (res.saved && typeof onFocusUpdated === 'function') onFocusUpdated();
    });
  });

  const day25QuizBtn = card.querySelector('#btn-day25-start-yalda-quiz');
  if (day25QuizBtn && typeof onOpenYaldaQuiz === 'function') {
    day25QuizBtn.addEventListener('click', () => onOpenYaldaQuiz());
  }
}

/**
 * Renders the Overview "Christmas Day Finale: Journey to Bethlehem Quiz" card.
 * Respects langMode ('bilingual' | 'en' | 'ml').
 */
export function renderOverviewYaldaCardHtml(stats, langMode = 'bilingual', now = new Date()) {
  const showEn = langMode === 'bilingual' || langMode === 'en';
  const showMl = langMode === 'bilingual' || langMode === 'ml';
  const isMlOnly = langMode === 'ml';
  const focusStats = getDailyFocusStats();
  const quizRecord = loadYaldaQuizRecord();
  const quizGate = isChristmasQuizUnlocked(now);
  const isChristmasDay = quizGate.unlocked;
  const daysLeft = quizGate.daysRemaining;
  const highlightMode = isChristmasDay;

  const badgeText = isMlOnly
    ? (isChristmasDay
      ? '🌟 തിരുപ്പിറവി (ക്രിസ്മസ്) ക്വിസ് • ഇന്ന് തുറന്നു'
      : (stats.allComplete
        ? '🌟 25 വായനകളും പൂർത്തിയായി • ഡിസംബർ 25-ന് തുറക്കും'
        : (daysLeft > 0
          ? `🔒 ക്രിസ്മസ് ദിന ക്വിസ് • ക്രിസ്മസിന് ${daysLeft} ദിവസം`
          : '🔒 ക്രിസ്മസ് ദിന ക്വിസ് • ഡിസംബർ 25-ന് മാത്രം')))
    : (isChristmasDay
      ? '🌟 CHRISTMAS DAY FINALE • LIVE TODAY'
      : (stats.allComplete
        ? '🌟 ALL 25 READINGS COMPLETE • OPENS DEC 25'
        : (daysLeft > 0
          ? `🔒 CHRISTMAS DAY FINALE • ${daysLeft} ${daysLeft === 1 ? 'DAY' : 'DAYS'} TO CHRISTMAS`
          : '🔒 CHRISTMAS DAY FINALE • OPENS DEC 25 ONLY')));

  const ctaIcon = isChristmasDay ? '🎄' : '🔒';
  const ctaText = isChristmasDay
    ? (quizRecord
      ? (isMlOnly ? 'ക്വിസ് വീണ്ടും കളിക്കാം' : 'Retake Christmas Quiz')
      : (isMlOnly ? 'ക്രിസ്മസ് ക്വിസ് തുടങ്ങാം' : 'Start Christmas Quiz'))
    : (isMlOnly ? 'ഡിസംബർ 25-ന് (ക്രിസ്മസ് ദിനം) തുറക്കും' : 'Opens on Christmas Day (Dec 25)');

  return `
    <section class="xmas-yalda-card ${highlightMode ? 'is-yalda-live' : 'is-quiz-sealed'}" aria-labelledby="xmas-yalda-card-title">
      <div class="xmas-yalda-card-top">
        <span class="xmas-yalda-badge ${isMlOnly ? 'lang-ml' : ''}" ${isMlOnly ? 'lang="ml"' : ''}>${escapeHtml(badgeText)}</span>
        ${quizRecord ? `
          <span class="xmas-yalda-score-pill">🏆 ${isMlOnly ? 'മികച്ച സ്കോർ' : 'Best'}: ${quizRecord.bestScore}/${quizRecord.totalQuestions}</span>
        ` : ''}
      </div>

      <div class="xmas-yalda-card-body">
        <div class="xmas-yalda-card-copy">
          ${showEn ? `<h3 id="xmas-yalda-card-title">Journey to Bethlehem — Christmas Quiz</h3>` : `<h3 id="xmas-yalda-card-title" class="lang-ml" lang="ml">ബേത്‌ലെഹെമിലേക്കുള്ള യാത്ര — ക്രിസ്മസ് ക്വിസ്</h3>`}
          ${showEn && showMl ? `<p class="xmas-yalda-card-ml lang-ml" lang="ml">ബേത്‌ലെഹെമിലേക്കുള്ള യാത്ര — തിരുപ്പിറവി ക്രിസ്മസ് ക്വിസ് (10 ചോദ്യങ്ങൾ)</p>` : ''}
          ${showEn ? `
            <p class="xmas-yalda-card-desc" id="xmas-yalda-card-desc">
              ${isChristmasDay
                ? 'Celebrate Christmas Day (the Feast of the Nativity) with 10 thoughtful questions — one at a time — across our 25-day Season of <em>Subara</em> (Annunciation) readings, concluding with a traditional Syro-Malabar Christmas blessing.'
                : 'Sealed until <strong>Christmas Day (December 25)</strong> — prepare by completing each day’s Reading Focus Check as we journey toward Bethlehem.'}
            </p>
          ` : `
            <p class="xmas-yalda-card-desc lang-ml" lang="ml" id="xmas-yalda-card-desc">
              ${isChristmasDay
                ? '25 ദിവസത്തെ മംഗളവാർത്താക്കാല വായനകളെ ആസ്പദമാക്കിയുള്ള 10 നല്ല ചോദ്യങ്ങളിലൂടെ തിരുപ്പിറവി ആഘോഷിക്കാം — സീറോ-മലബാർ ക്രിസ്മസ് ആശീർവാദത്തോടെ!'
                : 'ക്രിസ്മസ് ദിനത്തിൽ (ഡിസംബർ 25) മാത്രം തുറക്കുന്ന പ്രത്യേക ക്വിസ് — ഓരോ ദിവസത്തെയും വായനാപരിശോധന പൂർത്തിയാക്കി തയ്യാറെടുക്കാം.'}
            </p>
          `}
          <div class="xmas-yalda-mini-stats">
            <span class="${isMlOnly ? 'lang-ml' : ''}" ${isMlOnly ? 'lang="ml"' : ''}>✦ ${isMlOnly ? 'വായനാപരിശോധന' : 'Daily Focus Checks'}: <strong>${focusStats.answeredCount}/25</strong></span>
          </div>
        </div>

        <div class="xmas-yalda-card-actions">
          <button
            type="button"
            class="xmas-primary-btn xmas-yalda-start-btn ${isChristmasDay ? '' : 'is-locked'}"
            id="btn-start-christmas-quiz"
            aria-describedby="xmas-yalda-card-desc"
            ${isChristmasDay ? '' : 'aria-disabled="true"'}
          >
            <span aria-hidden="true">${ctaIcon}</span>
            <span class="${isMlOnly ? 'lang-ml' : ''}" ${isMlOnly ? 'lang="ml"' : ''}>${escapeHtml(ctaText)}</span>
          </button>
        </div>
      </div>
    </section>
  `;
}

/* ============================================================================
 * INTERACTIVE CHRISTMAS DAY FINALE QUIZ MODAL (One Question at a Time)
 * ============================================================================ */

let activeQuizOverlay = null;
let activeQuizKeyDownHandler = null;
let activeQuizOnCloseCallback = null;
let previousFocusedEl = null;
let previousFocusSelector = null;

function getFocusableElements(container) {
  if (!container) return [];
  return Array.from(
    container.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])')
  ).filter(el => el.offsetParent !== null);
}

export function closeYaldaQuizModal() {
  if (activeQuizKeyDownHandler) {
    window.removeEventListener('keydown', activeQuizKeyDownHandler);
    activeQuizKeyDownHandler = null;
  }
  if (activeQuizOverlay) {
    activeQuizOverlay.remove();
    activeQuizOverlay = null;
  }
  document.body.classList.remove('xmas-modal-open');

  const onClose = activeQuizOnCloseCallback;
  activeQuizOnCloseCallback = null;
  if (typeof onClose === 'function') {
    onClose();
  }

  if (previousFocusedEl && document.contains(previousFocusedEl) && typeof previousFocusedEl.focus === 'function') {
    previousFocusedEl.focus({ preventScroll: true });
  } else if (previousFocusSelector) {
    try {
      const fallbackEl = document.querySelector(previousFocusSelector);
      if (fallbackEl && typeof fallbackEl.focus === 'function') {
        fallbackEl.focus({ preventScroll: true });
      }
    } catch (_) { /* ignore invalid selector */ }
  }
  previousFocusedEl = null;
  previousFocusSelector = null;
}

export function openYaldaQuizModal({ langMode = 'bilingual', readerName = '', showToast = null, onQuizFinished = null, onComplete = null, now = new Date() } = {}) {
  const sessionOpenedAt = now instanceof Date ? now : new Date();
  const quizGate = isChristmasQuizUnlocked(sessionOpenedAt);
  if (!quizGate.unlocked) {
    if (typeof showToast === 'function') {
      showToast(getChristmasQuizLockedMessage(quizGate, langMode));
    }
    return false;
  }

  closeYaldaQuizModal();
  previousFocusedEl = document.activeElement;
  previousFocusSelector = previousFocusedEl && previousFocusedEl.id ? `#${previousFocusedEl.id}` : '#btn-start-christmas-quiz';

  const showEn = langMode === 'bilingual' || langMode === 'en';
  const showMl = langMode === 'bilingual' || langMode === 'ml';
  const isMlOnly = langMode === 'ml';
  const total = YALDA_FINALE_QUIZ.questions.length;

  const session = {
    stage: 'greeting', // 'greeting' | 'question' | 'result'
    currentIndex: 0,
    score: 0,
    completedResult: null,
    currentAnswerResult: null
  };

  activeQuizOnCloseCallback = () => {
    if (session.completedResult && typeof onComplete === 'function') {
      onComplete(session.completedResult.score, session.completedResult.total);
    }
  };

  const overlay = document.createElement('div');
  overlay.id = 'xmas-yalda-quiz-modal';
  overlay.className = 'xmas-quiz-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'xmas-quiz-modal-title');
  activeQuizOverlay = overlay;

  activeQuizKeyDownHandler = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeYaldaQuizModal();
      return;
    }
    if (e.key === 'Tab') {
      const sheet = overlay.querySelector('.xmas-quiz-sheet');
      const focusables = getFocusableElements(sheet);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !sheet.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !sheet.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    }
  };
  window.addEventListener('keydown', activeQuizKeyDownHandler);

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      closeYaldaQuizModal();
    }
  });

  function renderModal() {
    const cleanName = readerName ? `, ${escapeHtml(readerName)}` : '';

    if (session.stage === 'greeting') {
      overlay.innerHTML = `
        <div class="xmas-quiz-sheet">
          <div class="xmas-quiz-topbar">
            <span class="xmas-quiz-kicker">🌟 ${isMlOnly ? 'തിരുപ്പിറവി ക്രിസ്മസ് ക്വിസ്' : 'CHRISTMAS DAY FINALE QUIZ'}</span>
            <button type="button" class="xmas-quiz-close-btn" id="btn-xmas-quiz-close" aria-label="Close Christmas Quiz">✕</button>
          </div>

          <div class="xmas-quiz-greeting-body">
            <div class="xmas-quiz-star-seal" aria-hidden="true">✦</div>
            <h2 class="xmas-quiz-title ${isMlOnly ? 'lang-ml' : ''}" id="xmas-quiz-modal-title" tabindex="-1" ${isMlOnly ? 'lang="ml"' : ''}>
              ${isMlOnly ? `അനുഗ്രഹീതമായ ക്രിസ്മസ് ആശംസകൾ${cleanName}!` : `Merry Christmas${cleanName}!`}
            </h2>
            ${showEn && showMl ? `<p class="xmas-quiz-subtitle-ml lang-ml" lang="ml">${escapeHtml(YALDA_FINALE_QUIZ.titleMl)}</p>` : ''}

            <div class="xmas-quiz-pastoral-card">
              ${showEn ? `<p>${escapeHtml(YALDA_FINALE_QUIZ.blessingGreetingEn)}</p>` : ''}
              ${showMl ? `<p class="xmas-quiz-ml-p lang-ml" lang="ml">${escapeHtml(YALDA_FINALE_QUIZ.blessingGreetingMl)}</p>` : ''}
            </div>

            <div class="xmas-quiz-meta-pills">
              <span>📖 ${isMlOnly ? `${total} ചോദ്യങ്ങൾ` : `${total} Interactive Questions`}</span>
              <span>🕊️ ${isMlOnly ? 'ഓരോ ചോദ്യമായി' : 'One Question at a Time'}</span>
              <span>✝️ ${isMlOnly ? 'ക്രിസ്മസ് ആശീർവാദം' : 'Syro-Malabar Christmas Blessing'}</span>
            </div>

            <div class="xmas-quiz-footer-row">
              <button type="button" class="xmas-primary-btn xmas-quiz-cta-btn" id="btn-xmas-quiz-begin">
                <span>${isMlOnly ? 'ചോദ്യം 1 തുടങ്ങാം →' : 'Begin Question 1 →'}</span>
              </button>
            </div>
          </div>
        </div>
      `;

      overlay.querySelector('#btn-xmas-quiz-close')?.addEventListener('click', closeYaldaQuizModal);
      overlay.querySelector('#btn-xmas-quiz-begin')?.addEventListener('click', () => {
        session.stage = 'question';
        session.currentIndex = 0;
        session.score = 0;
        session.currentAnswerResult = null;
        renderModal();
      });
      overlay.querySelector('#btn-xmas-quiz-begin')?.focus({ preventScroll: true });
      return;
    }

    if (session.stage === 'question') {
      const q = YALDA_FINALE_QUIZ.questions[session.currentIndex];
      const answered = session.currentAnswerResult;
      const pct = Math.round(((session.currentIndex + (answered ? 1 : 0)) / total) * 100);
      const isLast = session.currentIndex === total - 1;

      const optionsHtml = q.options.map((opt, idx) => {
        let cls = '';
        let mark = '';
        let srStatus = '';
        if (answered) {
          if (idx === answered.correctIndex) {
            cls = 'is-correct';
            mark = '✓';
            srStatus = '<span class="sr-only">Correct answer</span>';
          } else if (idx === answered.selectedIndex) {
            cls = 'is-selected-wrong';
            mark = '✕';
            srStatus = '<span class="sr-only">Your choice, incorrect</span>';
          } else {
            cls = 'is-dimmed';
          }
        }
        return `
          <button
            type="button"
            class="xmas-focus-opt-btn ${cls}"
            data-yalda-opt="${idx}"
            ${answered ? 'disabled' : ''}
            aria-pressed="${answered && answered.selectedIndex === idx ? 'true' : 'false'}"
          >
            <span class="xmas-focus-opt-letter" aria-hidden="true">${escapeHtml(opt.key)}</span>
            <span class="xmas-focus-opt-copy">
              ${showEn ? `<span class="xmas-focus-opt-en">${escapeHtml(opt.en)}</span>` : ''}
              ${showMl ? `<span class="xmas-focus-opt-ml lang-ml" lang="ml">${escapeHtml(opt.ml)}</span>` : ''}
            </span>
            ${srStatus}
            ${mark ? `<span class="xmas-focus-opt-mark" aria-hidden="true">${mark}</span>` : ''}
          </button>
        `;
      }).join('');

      overlay.innerHTML = `
        <div class="xmas-quiz-sheet">
          <div class="xmas-quiz-sticky-head">
            <div class="xmas-quiz-topbar">
              <span class="xmas-quiz-kicker">
                ${isMlOnly ? `ചോദ്യം ${session.currentIndex + 1} / ${total} • സ്കോർ: ${session.score}` : `Question ${session.currentIndex + 1} of ${total} • Score: ${session.score}`}
              </span>
              <button type="button" class="xmas-quiz-close-btn" id="btn-xmas-quiz-close" aria-label="Close Christmas Quiz">✕</button>
            </div>
            <div class="xmas-quiz-progress-track" role="progressbar" aria-label="Quiz progress" aria-valuenow="${session.currentIndex + 1}" aria-valuemin="1" aria-valuemax="${total}">
              <div class="xmas-quiz-progress-fill" style="width: ${Math.max(8, pct)}%;"></div>
            </div>
          </div>

          <div class="xmas-quiz-question-body">
            <span class="xmas-quiz-day-pill">📖 ${escapeHtml(q.dayRef)}</span>
            <h2 class="xmas-quiz-q-title ${isMlOnly ? 'lang-ml' : ''}" id="xmas-quiz-modal-title" tabindex="-1" ${isMlOnly ? 'lang="ml"' : ''}>
              ${showEn ? escapeHtml(q.questionEn) : escapeHtml(q.questionMl)}
            </h2>
            ${showEn && showMl ? `<p class="xmas-quiz-q-ml lang-ml" lang="ml">${escapeHtml(q.questionMl)}</p>` : ''}

            <div class="xmas-focus-options" role="group" aria-label="Answer choices">
              ${optionsHtml}
            </div>

            ${answered ? `
              <div class="xmas-focus-feedback ${answered.isCorrect ? 'is-correct' : 'is-gentle'}" id="xmas-quiz-feedback-box" tabindex="-1" role="status" aria-live="polite">
                <div class="xmas-focus-feedback-head">
                  <span class="${isMlOnly ? 'lang-ml' : ''}" ${isMlOnly ? 'lang="ml"' : ''}>
                    ${answered.isCorrect
                      ? (isMlOnly ? '🌟 വളരെ നന്നായി — കൃത്യമായ ഉത്തരം!' : '🌟 Wonderful — Correct!')
                      : (isMlOnly ? '🕊️ ഒരു ചെറിയ ഓർമ്മപ്പെടുത്തൽ' : '🕊️ Gentle Pastoral Note')}
                  </span>
                  <span class="xmas-focus-verse-clue">${escapeHtml(q.dayRef)}</span>
                </div>
                ${showEn ? `<p class="xmas-focus-feedback-en">${escapeHtml(answered.explainEn)}</p>` : ''}
                ${showMl ? `<p class="xmas-focus-feedback-ml lang-ml" lang="ml">${escapeHtml(answered.explainMl)}</p>` : ''}
              </div>

              <div class="xmas-quiz-footer-row">
                <button type="button" class="xmas-primary-btn xmas-quiz-cta-btn" id="btn-xmas-quiz-next">
                  <span>${isLast
                    ? (isMlOnly ? 'സ്കോറും ക്രിസ്മസ് ആശീർവാദവും കാണാം →' : 'See Final Score &amp; Christmas Blessing →')
                    : (isMlOnly ? `അടുത്ത ചോദ്യം (${session.currentIndex + 2}/${total}) →` : `Next Question (${session.currentIndex + 2}/${total}) →`)}</span>
                </button>
              </div>
            ` : `
              <p class="xmas-quiz-wait-hint ${isMlOnly ? 'lang-ml' : ''}" ${isMlOnly ? 'lang="ml"' : ''}>
                ${isMlOnly ? 'ശരിയായ ഉത്തരം (A, B, C, D) തിരഞ്ഞെടുക്കൂ.' : 'Choose an option (A, B, C, or D) to continue.'}
              </p>
            `}
          </div>
        </div>
      `;

      overlay.querySelector('#btn-xmas-quiz-close')?.addEventListener('click', closeYaldaQuizModal);

      overlay.querySelectorAll('[data-yalda-opt]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (session.currentAnswerResult) return;
          const idx = Number(btn.getAttribute('data-yalda-opt'));
          const evaluated = checkYaldaQuizAnswer(session.currentIndex, idx, sessionOpenedAt);
          if (!evaluated) return;
          session.currentAnswerResult = evaluated;
          if (evaluated.isCorrect) session.score++;
          renderModal();
        });
      });

      const nextBtn = overlay.querySelector('#btn-xmas-quiz-next');
      if (nextBtn) {
        nextBtn.addEventListener('click', () => {
          if (isLast) {
            saveYaldaQuizResult(session.score, total);
            session.completedResult = { score: session.score, total };
            if (typeof onQuizFinished === 'function') {
              onQuizFinished(session.score, total);
            }
            session.stage = 'result';
            renderModal();
          } else {
            session.currentIndex++;
            session.currentAnswerResult = null;
            renderModal();
          }
        });
        const feedbackEl = overlay.querySelector('#xmas-quiz-feedback-box');
        if (feedbackEl) {
          feedbackEl.focus({ preventScroll: true });
          feedbackEl.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
        } else {
          nextBtn.focus({ preventScroll: true });
        }
      } else {
        overlay.querySelector('#xmas-quiz-modal-title')?.focus({ preventScroll: true });
      }
      return;
    }

    // Stage: 'result'
    const outcome = getYaldaFinaleOutcome(session.score, total);
    overlay.innerHTML = `
      <div class="xmas-quiz-sheet">
        <div class="xmas-quiz-topbar">
          <span class="xmas-quiz-kicker">🌟 ${isMlOnly ? 'ക്രിസ്മസ് ക്വിസ് പൂർത്തിയായി' : 'CHRISTMAS QUIZ COMPLETE'}</span>
          <button type="button" class="xmas-quiz-close-btn" id="btn-xmas-quiz-close" aria-label="Close Christmas Quiz">✕</button>
        </div>

        <div class="xmas-quiz-result-body">
          <div class="xmas-quiz-score-ring">
            <span class="xmas-quiz-score-num">${outcome.score} / ${outcome.total}</span>
            <span class="xmas-quiz-score-pct">${outcome.percent}%</span>
          </div>

          <div class="xmas-quiz-tier-badge ${isMlOnly ? 'lang-ml' : ''}" ${isMlOnly ? 'lang="ml"' : ''}>
            ${showEn ? escapeHtml(outcome.tierBadgeEn) : escapeHtml(outcome.tierBadgeMl)}
          </div>
          ${showEn && showMl ? `<p class="xmas-quiz-tier-ml lang-ml" lang="ml">${escapeHtml(outcome.tierBadgeMl)}</p>` : ''}

          <h2 class="xmas-quiz-title ${isMlOnly ? 'lang-ml' : ''}" id="xmas-quiz-modal-title" tabindex="-1" ${isMlOnly ? 'lang="ml"' : ''}>
            ${isMlOnly ? `അനുഗ്രഹീതമായ ക്രിസ്മസ് ആശംസകൾ${cleanName}!` : `Merry Christmas${cleanName}!`}
          </h2>

          <div class="xmas-quiz-pastoral-card">
            ${showEn ? `<p>${escapeHtml(outcome.messageEn)}</p>` : ''}
            ${showMl ? `<p class="xmas-quiz-ml-p lang-ml" lang="ml">${escapeHtml(outcome.messageMl)}</p>` : ''}
          </div>

          <div class="xmas-quiz-blessing-box">
            <div class="xmas-quiz-blessing-label ${isMlOnly ? 'lang-ml' : ''}" ${isMlOnly ? 'lang="ml"' : ''}>
              ✝️ ${isMlOnly ? 'സീറോ-മലബാർ ക്രിസ്മസ് ആശീർവാദം' : 'Traditional Syro-Malabar Christmas Blessing'}
            </div>
            ${showEn ? `<p class="xmas-quiz-blessing-en">${escapeHtml(outcome.blessingEn)}</p>` : ''}
            ${showMl ? `<p class="xmas-quiz-blessing-ml lang-ml" lang="ml">${escapeHtml(outcome.blessingMl)}</p>` : ''}
          </div>

          <div class="xmas-quiz-result-actions">
            <button type="button" class="xmas-primary-btn" id="btn-xmas-quiz-share">
              <span>📤 ${isMlOnly ? 'സ്കോർ പങ്കുവയ്ക്കാം' : 'Share My Christmas Score'}</span>
            </button>
            <button type="button" class="xmas-secondary-btn" id="btn-xmas-quiz-retake">
              <span>🔄 ${isMlOnly ? 'വീണ്ടും കളിക്കാം' : 'Retake Quiz'}</span>
            </button>
            <button type="button" class="xmas-secondary-btn" id="btn-xmas-quiz-done">
              <span>${isMlOnly ? 'യാത്രയിലേക്ക് മടങ്ങാം' : 'Return to Journey'}</span>
            </button>
          </div>
        </div>
      </div>
    `;

    overlay.querySelector('#btn-xmas-quiz-close')?.addEventListener('click', closeYaldaQuizModal);
    overlay.querySelector('#btn-xmas-quiz-done')?.addEventListener('click', closeYaldaQuizModal);
    overlay.querySelector('#btn-xmas-quiz-retake')?.addEventListener('click', () => {
      session.stage = 'question';
      session.currentIndex = 0;
      session.score = 0;
      session.currentAnswerResult = null;
      renderModal();
    });
    overlay.querySelector('#btn-xmas-quiz-share')?.addEventListener('click', async () => {
      const text = isMlOnly
        ? [
            `🌟 ബേത്‌ലെഹെമിലേക്കുള്ള യാത്ര — തിരുപ്പിറവി ക്രിസ്മസ് ക്വിസ്`,
            `സ്കോർ: ${outcome.score}/${outcome.total} (${outcome.tierBadgeMl})`,
            ``,
            `✝️ “അത്യുന്നതങ്ങളിൽ ദൈവത്തിന് സ്തുതി, ഭൂമിയിൽ മനുഷ്യർക്ക് സമാധാനവും പ്രത്യാശയും!” അനുഗ്രഹീതമായ ക്രിസ്മസ് ആശംസകൾ!`
          ].join('\n')
        : [
            `🌟 Journey to Bethlehem — Christmas Day Quiz`,
            `Score: ${outcome.score}/${outcome.total} (${outcome.tierBadgeEn})`,
            ``,
            `✝️ “Glory to God in the highest, and on earth peace and good hope to humankind!” Merry Christmas!`
          ].join('\n');
      try {
        if (navigator.share) {
          await navigator.share({ title: 'Journey to Bethlehem — Christmas Quiz', text });
          return;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          if (typeof showToast === 'function') showToast('📋 Christmas quiz score & blessing copied!');
          return;
        }
      } catch (_) { /* ignore */ }
      if (typeof showToast === 'function') showToast('Sharing is not supported in this browser.');
    });

    overlay.querySelector('#xmas-quiz-modal-title')?.focus({ preventScroll: true });
  }

  document.body.classList.add('xmas-modal-open');
  document.body.appendChild(overlay);
  renderModal();
}
