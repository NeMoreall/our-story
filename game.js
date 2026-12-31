/* =========================================================
   НАША ИСТОРИЯ — логика игры (для Дашеньки 💗)
   Пароль-дата → прыжки по плиткам вправо вдвоём → воспоминания
   → 3 вопроса с подарками → новогодний финал.
   Контент лежит в data.js — здесь его менять не нужно.
   ========================================================= */
(() => {
  'use strict';

  const DATA = window.GAME_DATA || {};
  const $ = (sel, root = document) => root.querySelector(sel);

  /* ---------- DOM ---------- */
  const app = $('#app');
  const stage = $('#stage');
  const world = $('#world');
  const charEl = $('#char');

  const hud = $('#hud');
  const heartsEl = $('#hearts');
  const progressLabel = $('#progress-label');
  const progressFill = $('#progress-fill');
  const soundBtn = $('#sound-btn');
  const nowPlaying = $('#now-playing');

  const lockScreen = $('#lock-screen');
  const lockCard = $('.lock-card', lockScreen);
  const lockFields = $('#lock-fields');
  const lockDay = $('#lock-day');
  const lockMonth = $('#lock-month');
  const lockYear = $('#lock-year');
  const lockBtn = $('#lock-btn');
  const lockError = $('#lock-error');

  const startScreen = $('#start-screen');
  const memoryModal = $('#memory-modal');
  const quizModal = $('#quiz-modal');
  const rewardModal = $('#reward-modal');
  const finalScreen = $('#final-screen');
  const finalCard = $('.final-card', finalScreen);
  const tapHint = $('#tap-hint');
  const tapHintText = $('#tap-hint-text');
  const toastEl = $('#toast');
  const bgm = $('#bgm');

  const memorySheet = $('.sheet', memoryModal);
  const memoryPhotoWrap = $('#memory-photo-wrap');
  const memoryPhoto = $('#memory-photo');
  const memoryFallbackEmoji = $('#memory-fallback-emoji');
  const memoryDate = $('#memory-date');
  const memoryTitle = $('#memory-title');
  const memoryText = $('#memory-text');
  const memoryNext = $('#memory-next');

  const quizCard = $('.quiz-card', quizModal);
  const quizQuestionEl = $('#quiz-question');
  const quizOptionsEl = $('#quiz-options');
  const quizHintEl = $('#quiz-hint');

  const rewardCard = $('.reward-card', rewardModal);
  const rewardBadgeEl = $('#reward-badge');
  const rewardTextEl = $('#reward-text');
  const rewardNoteEl = $('#reward-note');
  const rewardNext = $('#reward-next');

  /* ---------- Иконки и константы ---------- */
  const HEART_SVG =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.6-4.7-10.1-9.2C.3 8.8 1.9 5 5.6 5c2 0 3.5 1.1 4.4 2.6C10.9 6.1 12.4 5 14.4 5c3.7 0 5.3 3.8 3.7 6.8C15.6 16.3 12 21 12 21z"/></svg>';

  const SOUND_ON_SVG =
    '<svg class="icon-on" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6.5 8.5h-3v7h3L11 19z" fill="currentColor" stroke="none"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
  const SOUND_OFF_SVG =
    '<svg class="icon-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6.5 8.5h-3v7h3L11 19z" fill="currentColor" stroke="none"/><path d="m16 9 5 6"/><path d="m21 9-5 6"/></svg>';

  const PALETTE = ['pink', 'lilac', 'peach', 'mint', 'sky'];
  const LETTERS = ['А', 'Б', 'В', 'Г', 'Д', 'Е'];

  /* ---------- Состояние ---------- */
  const state = {
    locked: true,
    started: false,
    finished: false,
    busy: true,
    current: 0,
    hearts: 3,
    maxHearts: 3,
    muted: false,
    steps: [],
    tileEls: [],
    memoriesOpened: 0,
    lastLabel: 'Наша история',
    jump: null
  };

  /* ---------- Геометрия (горизонтальная) ---------- */
  const geo = {
    W: 0,
    H: 0,
    tile: 74,
    stepX: 105,
    waveAmp: 28,
    baseX: 105,
    baseY: 480,
    camX: 0,
    camY: 0
  };

  const charPos = { x: 0, y: 0 };
  let quizCurrent = null;
  const skylineSize = { W: 0, H: 0 };

  /* =========================================================
     Звуки (WebAudio, без файлов)
     ========================================================= */
  const sfx = (() => {
    let ctx = null;

    function ensure() {
      if (state.muted) return null;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) {
        try {
          ctx = new AC();
        } catch (_) {
          return null;
        }
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    }

    function tone({ freq, to, dur = 0.14, type = 'sine', vol = 0.12, delay = 0 }) {
      const c = ensure();
      if (!c) return;
      const t = c.currentTime + delay;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(vol, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(c.destination);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    }

    function melody(notes, step = 0.085, dur = 0.24, type = 'triangle', vol = 0.1) {
      notes.forEach((f, i) => tone({ freq: f, dur, type, vol, delay: i * step }));
    }

    return {
      unlock() {
        const c = ensure();
        if (c && c.state === 'suspended') c.resume().catch(() => {});
      },
      jump() {
        tone({ freq: 420, to: 780, dur: 0.19, type: 'sine', vol: 0.11 });
      },
      land() {
        tone({ freq: 230, to: 150, dur: 0.12, type: 'sine', vol: 0.15 });
        tone({ freq: 880, to: 1180, dur: 0.14, type: 'triangle', vol: 0.055, delay: 0.03 });
      },
      open() {
        tone({ freq: 660, to: 990, dur: 0.18, type: 'sine', vol: 0.075 });
      },
      click() {
        tone({ freq: 700, to: 900, dur: 0.08, type: 'sine', vol: 0.065 });
      },
      unlocked() {
        melody([523.25, 659.25, 783.99, 1046.5, 1318.5], 0.07, 0.26, 'sine', 0.09);
        melody([261.63, 392], 0.07, 0.5, 'triangle', 0.045);
      },
      correct() {
        melody([523.25, 659.25, 783.99, 1046.5], 0.085, 0.24, 'triangle', 0.1);
      },
      reward() {
        melody([659.25, 830.61, 987.77, 1318.5, 1567.98], 0.075, 0.28, 'triangle', 0.095);
        tone({ freq: 392, dur: 0.7, type: 'sine', vol: 0.05, delay: 0.05 });
      },
      wrong() {
        tone({ freq: 230, to: 130, dur: 0.26, type: 'sawtooth', vol: 0.055 });
        tone({ freq: 180, to: 110, dur: 0.26, type: 'sine', vol: 0.09, delay: 0.02 });
      },
      final() {
        melody([523.25, 659.25, 783.99, 1046.5, 1318.5], 0.11, 0.42, 'sine', 0.095);
        tone({ freq: 392, dur: 0.9, type: 'triangle', vol: 0.05, delay: 0.1 });
        tone({ freq: 523.25, dur: 1.1, type: 'triangle', vol: 0.045, delay: 0.55 });
      }
    };
  })();

  function vibrate(pattern) {
    if (state.muted) return;
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch (_) {
      /* ignore */
    }
  }

  /* =========================================================
     Шаги игры: старт → воспоминания/вопросы → финал
     ========================================================= */
  function buildSteps() {
    const memories = Array.isArray(DATA.memories) ? DATA.memories : [];
    const rawQuestions = Array.isArray(DATA.questions) ? DATA.questions : [];
    const total = Math.max(1, memories.length);

    const questions = rawQuestions
      .map((q, i) => ({
        ...q,
        _order: i,
        after: Math.max(1, Math.min(total, Number(q.after) || 1))
      }))
      .sort((a, b) => a.after - b.after || a._order - b._order);

    const steps = [{ type: 'start' }];
    let qi = 0;

    memories.forEach((memory, i) => {
      steps.push({ type: 'memory', memory, memIndex: i + 1 });
      while (qi < questions.length && questions[qi].after <= i + 1) {
        steps.push({ type: 'question', question: questions[qi], qIndex: qi + 1 });
        qi++;
      }
    });
    while (qi < questions.length) {
      steps.push({ type: 'question', question: questions[qi], qIndex: qi + 1 });
      qi++;
    }

    steps.push({ type: 'final' });
    return steps;
  }

  /* Плитки идут слева направо лёгкой волной */
  function tileLocalPos(i) {
    return {
      x: i * geo.stepX,
      y: -geo.waveAmp * Math.sin((i * Math.PI) / 2)
    };
  }

  function footPos(i) {
    const p = tileLocalPos(i);
    return { x: p.x, y: p.y - geo.tile / 2 + 4 };
  }

  /* Если фото названо 01.png вместо 01.jpg — игра сама попробует
     другие расширения и найдёт файл. */
  function photoCandidates(photo) {
    if (!photo || typeof photo !== 'string') return [];
    const m = /^(.*)\.(jpe?g|png|webp|gif)$/i.exec(photo);
    if (!m) return [photo];
    const base = m[1];
    const current = m[2].toLowerCase();
    const order = current === 'jpeg' ? ['jpeg', 'jpg', 'png', 'webp', 'gif'] : ['jpg', 'jpeg', 'png', 'webp', 'gif'];
    return [current, ...order.filter((e) => e !== current)].map((ext) => `${base}.${ext}`);
  }

  /* =========================================================
     Отрисовка мира
     ========================================================= */
  function buildTiles() {
    world.querySelectorAll('.tile').forEach((el) => el.remove());

    state.tileEls = state.steps.map((step) => {
      const el = document.createElement('div');
      el.className = 'tile';

      if (step.type === 'start') {
        el.classList.add('tile--start');
        const icon = document.createElement('span');
        icon.className = 'tile__icon';
        icon.textContent = '🏠';
        el.appendChild(icon);
      } else if (step.type === 'memory') {
        const mem = step.memory || {};
        const color = mem.color || PALETTE[(step.memIndex - 1) % PALETTE.length];
        el.classList.add('tile--memory', 'tile--' + color);
        const icon = document.createElement('span');
        icon.className = 'tile__icon';
        icon.textContent = mem.emoji || '💗';
        el.appendChild(icon);
      } else if (step.type === 'question') {
        el.classList.add('tile--question');
        const q = document.createElement('span');
        q.className = 'tile__q';
        q.textContent = '?';
        el.appendChild(q);
      } else {
        el.classList.add('tile--final');
        const icon = document.createElement('span');
        icon.className = 'tile__icon';
        icon.textContent = '💖';
        el.appendChild(icon);
      }

      world.insertBefore(el, charEl);
      return el;
    });
  }

  function markTiles() {
    state.tileEls.forEach((el, i) => {
      el.classList.remove('is-current', 'is-next', 'is-done', 'is-far', 'is-landed');
      if (i === state.current) el.classList.add('is-current');
      else if (i === state.current + 1) el.classList.add('is-next');
      else if (i < state.current) el.classList.add('is-done');
      else el.classList.add('is-far');
    });
  }

  function updateWorldTransform() {
    world.style.transform = `translate3d(${(geo.baseX - geo.camX).toFixed(2)}px, ${(geo.baseY - geo.camY).toFixed(2)}px, 0)`;
  }

  function layout() {
    const wasJumping = !!state.jump;
    if (wasJumping) state.jump = null;

    geo.W = app.clientWidth || window.innerWidth;
    geo.H = app.clientHeight || window.innerHeight;

    geo.tile = Math.round(Math.max(48, Math.min(82, geo.W * 0.19, geo.H * 0.15)));
    geo.stepX = geo.tile * 1.42;
    geo.waveAmp = geo.tile * 0.38;
    geo.baseX = geo.W * 0.27;
    geo.baseY = geo.H * 0.57;

    document.documentElement.style.setProperty('--tile', geo.tile + 'px');

    state.tileEls.forEach((el, i) => {
      const p = tileLocalPos(i);
      el.style.translate = `${p.x}px ${p.y}px`;
    });

    const foot = footPos(state.current);
    charPos.x = foot.x;
    charPos.y = foot.y;
    charEl.style.translate = `${foot.x}px ${foot.y}px`;
    charEl.style.setProperty('--tilt', '0deg');

    if (!wasJumping) {
      geo.camX = tileLocalPos(state.current).x;
      geo.camY = tileLocalPos(state.current).y;
    }
    updateWorldTransform();
    buildSkyline();

    if (wasJumping) {
      finishJump();
    }
  }

  /* =========================================================
     Прыжок (вправо, вдвоём за руку)
     ========================================================= */
  function jumpToNext() {
    if (!state.started || state.finished || state.busy || state.jump) return;
    if (state.current >= state.steps.length - 1) return;

    const next = state.current + 1;
    const from = footPos(state.current);
    const to = footPos(next);

    state.busy = true;
    state.current = next;

    state.jump = {
      from,
      to,
      t0: performance.now(),
      dur: 620,
      arc: Math.max(58, geo.tile * 0.95),
      tilt: 6
    };

    charEl.classList.remove('is-landing');
    charEl.classList.add('is-jumping');
    markTiles();
    hideTapHint();
    sfx.jump();
  }

  function finishJump() {
    const landed = state.current;
    state.jump = null;

    charEl.classList.remove('is-jumping');
    charEl.classList.add('is-landing');
    window.setTimeout(() => charEl.classList.remove('is-landing'), 430);
    charEl.style.setProperty('--tilt', '0deg');

    const tileEl = state.tileEls[landed];
    if (tileEl) {
      tileEl.classList.add('is-landed');
      window.setTimeout(() => tileEl.classList.remove('is-landed'), 470);
    }

    sfx.land();
    vibrate(12);

    const foot = footPos(landed);
    spawnWorldBurst(foot.x, foot.y - geo.tile * 0.4, 4);

    window.setTimeout(() => {
      if (state.current !== landed || state.finished) return;
      const step = state.steps[landed];
      if (!step) return;
      if (step.type === 'memory') openMemory(step);
      else if (step.type === 'question') openQuiz(step);
      else if (step.type === 'final') openFinal();
    }, 300);
  }

  /* =========================================================
     Искры и конфетти
     ========================================================= */
  function spawnWorldBurst(x, y, n) {
    const chars = ['💗', '✨', '💖', '⭐'];
    for (let i = 0; i < n; i++) {
      const p = document.createElement('span');
      p.className = 'particle';
      p.textContent = chars[Math.floor(Math.random() * chars.length)];
      const angle = -Math.PI * (0.15 + Math.random() * 0.7);
      const dist = 30 + Math.random() * 42;
      p.style.translate = `${x + (Math.random() - 0.5) * geo.tile * 0.7}px ${y}px`;
      p.style.setProperty('--dx', `${(Math.cos(angle) * dist).toFixed(1)}px`);
      p.style.setProperty('--dy', `${(Math.sin(angle) * dist).toFixed(1)}px`);
      p.style.setProperty('--rot', `${((Math.random() - 0.5) * 80).toFixed(0)}deg`);
      p.style.fontSize = `${12 + Math.random() * 8}px`;
      world.appendChild(p);
      window.setTimeout(() => p.remove(), 950);
    }
  }

  function spawnScreenBurst(container, x, y, n) {
    const chars = ['💗', '✨', '💖', '⭐', '💕', '🎁'];
    for (let i = 0; i < n; i++) {
      const b = document.createElement('span');
      b.className = 'burst';
      b.textContent = chars[Math.floor(Math.random() * chars.length)];
      const angle = Math.random() * Math.PI * 2;
      const dist = 55 + Math.random() * 85;
      b.style.left = `${x}px`;
      b.style.top = `${y}px`;
      b.style.setProperty('--dx', `${(Math.cos(angle) * dist).toFixed(0)}px`);
      b.style.setProperty('--dy', `${(Math.sin(angle) * dist - 24).toFixed(0)}px`);
      b.style.setProperty('--rot', `${((Math.random() - 0.5) * 140).toFixed(0)}deg`);
      b.style.fontSize = `${13 + Math.random() * 9}px`;
      container.appendChild(b);
      window.setTimeout(() => b.remove(), 1050);
    }
  }

  /* =========================================================
     Оверлеи, HUD, подсказки
     ========================================================= */
  function openOverlay(el) {
    el.classList.add('is-open');
    el.setAttribute('aria-hidden', 'false');
  }

  function closeOverlay(el) {
    el.classList.remove('is-open');
    el.setAttribute('aria-hidden', 'true');
  }

  function setProgress(fraction, label) {
    const pct = Math.max(0, Math.min(100, Math.round(fraction * 100)));
    progressFill.style.width = pct + '%';
    if (label) progressLabel.textContent = label;
  }

  function renderHearts(effect) {
    heartsEl.innerHTML = '';
    for (let i = 0; i < state.maxHearts; i++) {
      const span = document.createElement('span');
      span.className = 'heart' + (i < state.hearts ? '' : ' heart--empty');
      span.innerHTML = HEART_SVG;
      if (effect === 'lost' && i === state.hearts) span.classList.add('is-lost');
      if (effect === 'gain' && i < state.hearts) span.classList.add('is-gain');
      heartsEl.appendChild(span);
    }
  }

  function updateTapHint() {
    const show =
      state.started &&
      !state.finished &&
      !state.busy &&
      !state.jump &&
      state.current < state.steps.length - 1;

    if (!show) {
      hideTapHint();
      return;
    }

    const next = state.steps[state.current + 1];
    tapHintText.textContent =
      next && next.type === 'final'
        ? 'Нажми, чтобы открыть финал 💖'
        : 'Нажми на экран, чтобы прыгнуть';
    tapHint.classList.remove('is-hidden');
  }

  function hideTapHint() {
    tapHint.classList.add('is-hidden');
  }

  let toastTimer = 0;
  function showToast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('is-visible'), 1700);
  }

  /* =========================================================
     Экран-пароль
     ========================================================= */
  function clearLockError() {
    lockError.classList.remove('is-visible');
    lockError.textContent = '';
  }

  function submitLock() {
    if (!state.locked) return;
    const L = DATA.lock || {};
    const day = Number(lockDay.value);
    const month = Number(lockMonth.value);
    const year = Number(lockYear.value);

    const ok = day === Number(L.day || 20) && month === Number(L.month || 9) && year === Number(L.year || 2026);

    if (!ok) {
      lockError.textContent = L.error || 'Не подходит… Вспомни тот самый день 🥺';
      lockError.classList.add('is-visible');
      lockFields.classList.remove('is-shake');
      void lockFields.offsetWidth;
      lockFields.classList.add('is-shake');
      sfx.wrong();
      vibrate([12, 40, 12]);
      lockDay.focus();
      if (lockDay.select) lockDay.select();
      return;
    }

    state.locked = false;
    clearLockError();
    lockFields.classList.remove('is-shake');
    lockCard.classList.add('is-unlocked');
    lockDay.disabled = true;
    lockMonth.disabled = true;
    lockYear.disabled = true;
    lockBtn.disabled = true;
    sfx.unlocked();
    vibrate(25);

    window.setTimeout(() => {
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      closeOverlay(lockScreen);
      openOverlay(startScreen);
      sfx.open();
    }, 800);
  }

  function initLock() {
    const L = DATA.lock || {};
    $('#lock-badge').textContent = L.badge || 'только для Дашеньки 💌';
    $('#lock-title').textContent = L.title || 'Этот подарок — тебе';
    $('#lock-text').textContent = L.text || '';
    $('#lock-hint').textContent = L.hint || '';
    lockBtn.textContent = L.button || 'Открыть 💗';

    const fields = [lockDay, lockMonth, lockYear];

    fields.forEach((el, i) => {
      el.addEventListener('input', () => {
        el.value = el.value.replace(/\D/g, '');
        clearLockError();
        if (el.value.length >= Number(el.maxLength) && i < fields.length - 1) {
          fields[i + 1].focus();
        }
      });

      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          submitLock();
          return;
        }
        if (e.key === 'Backspace' && el.value === '' && i > 0) {
          fields[i - 1].focus();
        }
      });

      el.addEventListener('paste', (e) => {
        const text = ((e.clipboardData || window.clipboardData).getData('text') || '').replace(/\D/g, '');
        if (text.length >= 8) {
          e.preventDefault();
          lockDay.value = text.slice(0, 2);
          lockMonth.value = text.slice(2, 4);
          lockYear.value = text.slice(4, 8);
          clearLockError();
          lockYear.focus();
        }
      });
    });

    lockBtn.addEventListener('click', submitLock);
  }

  /* =========================================================
     Воспоминание
     ========================================================= */
  function openMemory(step) {
    const m = step.memory || {};
    const idx = step.memIndex;
    const total = (DATA.memories || []).length || 1;

    state.busy = true;
    hideTapHint();

    memorySheet.scrollTop = 0;

    memoryDate.textContent = m.date || '';
    memoryDate.style.display = m.date ? '' : 'none';
    memoryTitle.textContent = m.title || '';
    memoryText.textContent = m.text || '';

    memoryFallbackEmoji.textContent = m.emoji || '💞';
    memoryPhoto.alt = m.title ? `Фото: ${m.title}` : 'Наше фото';
    memoryPhotoWrap.classList.remove('has-photo');
    memoryPhotoWrap.classList.add('no-photo');

    const candidates = photoCandidates(m.photo);
    let ci = 0;

    memoryPhoto.onload = () => {
      memoryPhotoWrap.classList.add('has-photo');
      memoryPhotoWrap.classList.remove('no-photo');
    };
    memoryPhoto.onerror = () => {
      ci++;
      if (ci < candidates.length) {
        memoryPhoto.src = candidates[ci];
        return;
      }
      memoryPhotoWrap.classList.remove('has-photo');
      memoryPhotoWrap.classList.add('no-photo');
    };

    if (candidates.length) {
      memoryPhoto.src = candidates[0];
      if (memoryPhoto.complete && memoryPhoto.naturalWidth > 0) {
        memoryPhotoWrap.classList.add('has-photo');
        memoryPhotoWrap.classList.remove('no-photo');
      }
    } else {
      memoryPhoto.removeAttribute('src');
    }

    state.memoriesOpened = Math.max(state.memoriesOpened, idx);
    state.lastLabel = `Воспоминание ${idx} из ${total}`;
    setProgress(idx / total, state.lastLabel);

    openOverlay(memoryModal);
    sfx.open();
  }

  function closeMemory() {
    if (!memoryModal.classList.contains('is-open')) return;
    closeOverlay(memoryModal);
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    state.busy = false;
    sfx.click();
    updateTapHint();
  }

  /* =========================================================
     Вопрос
     ========================================================= */
  function openQuiz(step) {
    const q = step.question || {};
    const total = (DATA.memories || []).length || 1;

    state.busy = true;
    hideTapHint();
    quizCurrent = { q, step, done: false };

    quizCard.scrollTop = 0;
    quizQuestionEl.textContent = q.question || '';
    quizHintEl.textContent = '';
    quizHintEl.classList.remove('is-visible');
    quizOptionsEl.innerHTML = '';

    (q.options || []).forEach((opt, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quiz-option';
      btn.dataset.index = String(i);

      const letter = document.createElement('span');
      letter.className = 'quiz-option__letter';
      letter.textContent = LETTERS[i] || String(i + 1);

      const text = document.createElement('span');
      text.className = 'quiz-option__text';
      text.textContent = opt;

      btn.append(letter, text);
      btn.addEventListener('click', () => onAnswer(btn, i));
      quizOptionsEl.appendChild(btn);
    });

    setProgress(state.memoriesOpened / total, 'Вопрос о нас');

    openOverlay(quizModal);
    sfx.open();
  }

  function onAnswer(btn, index) {
    const cur = quizCurrent;
    if (!cur || cur.done || btn.disabled) return;

    const q = cur.q;
    const correctIndex = Number(q.correct);
    const buttons = Array.from(quizOptionsEl.children);

    if (index === correctIndex) {
      cur.done = true;
      btn.classList.remove('is-revealed');
      btn.classList.add('is-correct');
      quizHintEl.classList.remove('is-visible');

      sfx.correct();
      vibrate(25);

      const r = btn.getBoundingClientRect();
      const mr = quizModal.getBoundingClientRect();
      spawnScreenBurst(quizModal, r.left - mr.left + r.width / 2, r.top - mr.top + r.height / 2, 8);

      if (state.hearts <= 0) {
        state.hearts = state.maxHearts;
        renderHearts('gain');
      }

      window.setTimeout(() => {
        if (!quizCurrent || quizCurrent !== cur) return;
        closeOverlay(quizModal);
        quizCurrent = null;
        openReward(cur.step);
      }, 720);
      return;
    }

    /* Неправильный ответ */
    btn.classList.add('is-wrong');
    btn.disabled = true;
    sfx.wrong();
    vibrate([12, 40, 12]);

    state.hearts = Math.max(0, state.hearts - 1);
    renderHearts('lost');

    if (state.hearts <= 0) {
      quizHintEl.textContent = 'Не переживай! Вот правильный ответ — нажми на него 💗';
      quizHintEl.classList.add('is-visible');

      window.setTimeout(() => {
        if (!quizCurrent || quizCurrent !== cur || cur.done) return;
        const correctBtn = buttons[correctIndex];
        if (!correctBtn) return;
        correctBtn.classList.add('is-correct', 'is-revealed');
        buttons.forEach((b, i) => {
          if (i !== correctIndex) b.disabled = true;
        });
      }, 500);
    } else {
      quizHintEl.textContent = q.hint || 'Подумай ещё разок — у тебя всё получится 💭';
      quizHintEl.classList.add('is-visible');
    }
  }

  /* =========================================================
     Награда за правильный ответ (подсказка, где подарок)
     ========================================================= */
  function openReward(step) {
    const qi = step.qIndex || 1;
    const q = step.question || {};
    const rewards = Array.isArray(DATA.rewards) ? DATA.rewards : [];
    const fromList = typeof rewards[qi - 1] === 'string' ? rewards[qi - 1].trim() : '';
    const text = (typeof q.reward === 'string' && q.reward.trim()) || fromList || 'Посмотри под подушкой';
    const note = typeof q.rewardNote === 'string' ? q.rewardNote : DATA.rewardNote;

    rewardBadgeEl.textContent = DATA.rewardBadge || 'Верно! 🎉';
    rewardTextEl.textContent = text;
    rewardNoteEl.textContent = note || '';
    rewardNoteEl.style.display = note ? '' : 'none';
    rewardCard.scrollTop = 0;

    state.busy = true;
    hideTapHint();
    openOverlay(rewardModal);
    sfx.reward();
    vibrate(20);
    spawnScreenBurst(rewardModal, geo.W / 2, geo.H * 0.4, 14);
  }

  function closeReward() {
    if (!rewardModal.classList.contains('is-open')) return;
    closeOverlay(rewardModal);
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    state.busy = false;
    const total = (DATA.memories || []).length || 1;
    setProgress(state.memoriesOpened / total, state.lastLabel);
    updateTapHint();
    sfx.click();
  }

  /* =========================================================
     Финал
     ========================================================= */
  function buildCollage() {
    const wrap = $('#final-collage');
    wrap.innerHTML = '';

    const all = DATA.memories || [];
    const f = DATA.final || {};
    let idxs = (Array.isArray(f.photos) ? f.photos : [])
      .map((n) => Number(n))
      .filter((n) => n >= 1 && n <= all.length)
      .slice(0, 3);
    if (!idxs.length) idxs = all.slice(0, 3).map((_, i) => i + 1);

    idxs.forEach((memNo) => {
      const m = all[memNo - 1] || {};

      const card = document.createElement('div');
      card.className = 'polaroid';

      const photo = document.createElement('div');
      photo.className = 'polaroid__photo';

      const emoji = document.createElement('span');
      emoji.textContent = m.emoji || '💞';
      photo.appendChild(emoji);

      const candidates = photoCandidates(m.photo);
      if (candidates.length) {
        const img = document.createElement('img');
        img.alt = m.title || '';
        let ci = 0;
        img.addEventListener('load', () => {
          emoji.style.display = 'none';
        });
        img.addEventListener('error', () => {
          ci++;
          if (ci < candidates.length) img.src = candidates[ci];
          else img.remove();
        });
        img.src = candidates[0];
        photo.appendChild(img);
      }

      const caption = document.createElement('div');
      caption.className = 'polaroid__caption';
      caption.textContent = m.date || m.title || `#${memNo}`;

      card.append(photo, caption);
      wrap.appendChild(card);
    });
  }

  function buildFamily() {
    const f = DATA.final || {};
    const wrap = $('.final-family', finalScreen);
    const titleEl = $('#final-family-title');
    const list = $('#final-family-list');
    const fam = Array.isArray(f.family) ? f.family : [];

    titleEl.textContent = f.familyTitle || '';
    wrap.style.display = fam.length ? '' : 'none';
    list.innerHTML = '';

    fam.forEach((item, i) => {
      const row = document.createElement('div');
      row.className = 'final-family__item' + (i === 0 ? ' final-family__item--main' : '');

      const icon = document.createElement('span');
      icon.className = 'final-family__icon';
      icon.textContent = item.icon || '💗';

      const text = document.createElement('span');
      text.textContent = item.text || '';

      row.append(icon, text);
      list.appendChild(row);
    });
  }

  function buildFinalFx() {
    const fx = $('#final-fx');
    fx.innerHTML = '';

    const emojis = ['💗', '💖', '💕', '✨', '🤍', '❄️', '🎄'];
    for (let i = 0; i < 22; i++) {
      const h = document.createElement('span');
      h.className = 'final-heart';
      h.textContent = emojis[i % emojis.length];
      h.style.left = `${(Math.random() * 96).toFixed(1)}%`;
      h.style.fontSize = `${(14 + Math.random() * 20).toFixed(0)}px`;
      h.style.setProperty('--dur', `${(5 + Math.random() * 5).toFixed(1)}s`);
      h.style.setProperty('--delay', `${(Math.random() * 4).toFixed(1)}s`);
      h.style.setProperty('--sway', `${(Math.random() * 70 - 35).toFixed(0)}px`);
      h.style.setProperty('--op', (0.45 + Math.random() * 0.4).toFixed(2));
      fx.appendChild(h);
    }
  }

  function openFinal() {
    state.finished = true;
    state.busy = true;
    hideTapHint();
    setProgress(1, 'Финал 💖');

    const f = DATA.final || {};
    $('#final-badge').textContent = f.badge || 'С Новым годом! 🎄';
    $('#final-title').textContent = f.title || 'С Новым годом, любимая ❤️';

    const textWrap = $('#final-text');
    textWrap.innerHTML = '';
    const lines = Array.isArray(f.text) ? f.text : f.text ? [f.text] : [];
    lines
      .filter((line) => typeof line === 'string' && line.trim())
      .forEach((line) => {
        const p = document.createElement('p');
        p.textContent = line;
        textWrap.appendChild(p);
      });

    $('#final-sign').textContent = f.sign || '';

    buildCollage();
    buildFamily();
    buildFinalFx();
    finalCard.scrollTop = 0;

    openOverlay(finalScreen);
    sfx.final();
    vibrate([30, 40, 30, 40, 80]);
  }

  function resetGame() {
    closeOverlay(finalScreen);
    closeOverlay(rewardModal);
    closeOverlay(quizModal);
    closeOverlay(memoryModal);
    quizCurrent = null;

    state.finished = false;
    state.busy = false;
    state.current = 0;
    state.jump = null;
    state.hearts = state.maxHearts;
    state.memoriesOpened = 0;
    state.lastLabel = 'Наша история';

    $('#final-fx').innerHTML = '';
    toastEl.classList.remove('is-visible');

    charEl.classList.remove('is-jumping', 'is-landing');
    charEl.style.setProperty('--tilt', '0deg');

    layout();
    markTiles();
    renderHearts();
    setProgress(0, 'Наша история');
    updateTapHint();
    sfx.click();
  }

  /* =========================================================
     Музыка: плейлист по кругу с плавными переходами
     ========================================================= */
  const music = { list: [], index: 0, targetVol: 0.5, fails: 0, npTimer: 0, tick: 0 };

  function setupMusic() {
    const m = DATA.music || {};
    music.targetVol = typeof m.volume === 'number' ? Math.max(0, Math.min(1, m.volume)) : 0.5;
    music.list = (Array.isArray(m.playlist) ? m.playlist : []).filter((t) => t && typeof t.src === 'string' && t.src);
    bgm.volume = 0;

    bgm.addEventListener('ended', () => {
      if (!music.list.length) return;
      music.index = (music.index + 1) % music.list.length;
      loadTrack(true);
    });
    bgm.addEventListener('error', () => {
      if (!music.list.length) return;
      music.fails++;
      if (music.fails >= music.list.length) return;
      music.index = (music.index + 1) % music.list.length;
      loadTrack(state.started && !state.muted);
    });
    bgm.addEventListener('playing', () => {
      music.fails = 0;
    });

    music.tick = window.setInterval(updateMusicVolume, 80);
  }

  function updateNowPlaying(title) {
    if (!title || state.muted) return;
    nowPlaying.textContent = '♪ ' + title;
    nowPlaying.classList.add('is-visible');
    window.clearTimeout(music.npTimer);
    music.npTimer = window.setTimeout(() => nowPlaying.classList.remove('is-visible'), 4200);
  }

  function loadTrack(autoplay) {
    if (!music.list.length) return;
    const t = music.list[music.index % music.list.length];
    bgm.muted = state.muted;
    bgm.volume = 0;
    bgm.src = t.src;
    if (autoplay) {
      try {
        const p = bgm.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (_) {
        /* ignore */
      }
      if (state.started && !state.muted) updateNowPlaying(t.title);
    }
  }

  function playMusic() {
    if (!music.list.length || state.muted) return;
    if (!bgm.getAttribute('src')) loadTrack(false);
    bgm.muted = state.muted;
    try {
      const p = bgm.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) {
      /* ignore */
    }
    const t = music.list[music.index % music.list.length];
    if (state.started && t) updateNowPlaying(t.title);
  }

  function updateMusicVolume() {
    if (!music.list.length || bgm.paused) return;
    const d = bgm.duration;
    if (!isFinite(d) || d <= 0) return;
    const t = bgm.currentTime;
    const fadeIn = Math.min(1, t / 1.0);
    const fadeOut = Math.min(1, Math.max(0, (d - t) / 1.4));
    bgm.volume = Math.max(0, Math.min(1, music.targetVol * Math.min(fadeIn, fadeOut)));
  }

  function toggleSound(e) {
    if (e) e.stopPropagation();
    state.muted = !state.muted;
    soundBtn.classList.toggle('is-muted', state.muted);
    bgm.muted = state.muted;
    if (state.muted) {
      nowPlaying.classList.remove('is-visible');
    } else {
      sfx.unlock();
      sfx.click();
      playMusic();
    }
  }

  /* =========================================================
     Старт игры
     ========================================================= */
  function startGame() {
    if (!state.started) {
      state.started = true;
      state.busy = false;

      sfx.unlock();
      sfx.click();

      closeOverlay(startScreen);
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();

      hud.classList.add('is-visible');
      hud.setAttribute('aria-hidden', 'false');

      playMusic();
      updateTapHint();
    }
  }

  /* =========================================================
     Фон: звёзды, сердечки, снег, ночной город
     ========================================================= */
  function initSky() {
    const starsEl = $('#stars');
    const starsCount = Math.round(Math.min(70, Math.max(38, (window.innerWidth * window.innerHeight) / 9000)));
    const starFrag = document.createDocumentFragment();

    for (let i = 0; i < starsCount; i++) {
      const s = document.createElement('span');
      s.className = 'star';
      const big = Math.random() > 0.82;
      const size = big ? 2.8 + Math.random() * 1.6 : 1.5 + Math.random() * 1.6;
      s.style.width = s.style.height = `${size.toFixed(1)}px`;
      s.style.left = `${(Math.random() * 100).toFixed(2)}%`;
      s.style.top = `${(Math.pow(Math.random(), 1.25) * 72).toFixed(2)}%`;
      s.style.setProperty('--dur', `${(2 + Math.random() * 3.2).toFixed(2)}s`);
      s.style.setProperty('--delay', `${(-Math.random() * 4).toFixed(2)}s`);
      starFrag.appendChild(s);
    }
    starsEl.appendChild(starFrag);

    const floatersEl = $('#floaters');
    const emojis = ['💗', '✨', '💖', '🤍', '💫', '💕', '⭐'];
    for (let i = 0; i < 8; i++) {
      const f = document.createElement('span');
      f.className = 'floater';
      f.textContent = emojis[i % emojis.length];
      f.style.left = `${(4 + Math.random() * 88).toFixed(1)}%`;
      f.style.setProperty('--size', `${(14 + Math.random() * 13).toFixed(0)}px`);
      f.style.setProperty('--dur', `${(14 + Math.random() * 12).toFixed(1)}s`);
      f.style.setProperty('--delay', `${(-Math.random() * 20).toFixed(1)}s`);
      f.style.setProperty('--sway', `${(Math.random() * 60 - 30).toFixed(0)}px`);
      f.style.setProperty('--op', (0.24 + Math.random() * 0.28).toFixed(2));
      floatersEl.appendChild(f);
    }

    const snowEl = $('#snow');
    for (let i = 0; i < 26; i++) {
      const f = document.createElement('span');
      f.className = 'snowflake';
      const size = 2 + Math.random() * 3.4;
      f.style.width = f.style.height = `${size.toFixed(1)}px`;
      f.style.left = `${(Math.random() * 100).toFixed(2)}%`;
      f.style.setProperty('--dur', `${(9 + Math.random() * 11).toFixed(1)}s`);
      f.style.setProperty('--delay', `${(-Math.random() * 18).toFixed(1)}s`);
      f.style.setProperty('--drift', `${(Math.random() * 60 - 30).toFixed(0)}px`);
      f.style.setProperty('--op', (0.4 + Math.random() * 0.45).toFixed(2));
      snowEl.appendChild(f);
    }
  }

  function buildSkyline() {
    const host = $('#skyline');
    if (!host) return;
    const W = Math.max(200, Math.round(host.clientWidth || geo.W || 390));
    const H = Math.max(80, Math.round(host.clientHeight || 160));
    if (skylineSize.W === W && skylineSize.H === H) return;
    skylineSize.W = W;
    skylineSize.H = H;
    host.innerHTML = '';

    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');

    let seed = 20260101;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const add = (tag, attrs) => {
      const el = document.createElementNS(NS, tag);
      for (const k in attrs) el.setAttribute(k, attrs[k]);
      svg.appendChild(el);
      return el;
    };

    const colors = ['#ffd98a', '#ffe8b0', '#ffb3cf', '#9fd6ff', '#ffd98a'];
    const scale = Math.min(W, 640) / 390;

    const row = (fill, snowOp, minH, maxH, minW, maxW) => {
      let x = -10 * scale;
      while (x < W + 10) {
        const w = (minW + rnd() * (maxW - minW)) * scale;
        const h = H * (minH + rnd() * (maxH - minH));
        const top = H - h;

        add('rect', {
          x: x.toFixed(1),
          y: top.toFixed(1),
          width: w.toFixed(1),
          height: (h + 2).toFixed(1),
          fill
        });
        add('rect', {
          x: (x - 2).toFixed(1),
          y: (top - 3).toFixed(1),
          width: (w + 4).toFixed(1),
          height: 5,
          rx: 2.5,
          fill: '#ffffff',
          opacity: snowOp
        });

        const cellW = 13 * scale;
        const cellH = 16 * scale;
        const cols = Math.floor((w - 8 * scale) / cellW);
        const rows = Math.floor((h - 10 * scale) / cellH);
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            if (rnd() < 0.4) continue;
            const wx = x + 6 * scale + c * cellW;
            const wy = top + 9 * scale + r * cellH;
            if (wy + 8 * scale > H - 4) continue;
            add('rect', {
              x: wx.toFixed(1),
              y: wy.toFixed(1),
              width: (6 * scale).toFixed(1),
              height: (8 * scale).toFixed(1),
              rx: 1.2,
              fill: colors[Math.floor(rnd() * colors.length)],
              opacity: (0.5 + rnd() * 0.45).toFixed(2)
            });
          }
        }
        x += w + (rnd() < 0.22 ? 5 * scale : 0);
      }
    };

    row('#2e185e', 0.2, 0.34, 0.7, 36, 78);
    row('#1b0d3f', 0.32, 0.18, 0.5, 46, 100);

    host.appendChild(svg);
  }

  /* =========================================================
     Главный цикл анимации
     ========================================================= */
  let lastT = 0;

  function frame(now) {
    const dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0.016;
    lastT = now;

    let x = charPos.x;
    let y = charPos.y;

    if (state.jump) {
      const j = state.jump;
      let t = (now - j.t0) / j.dur;
      if (t > 1) t = 1;
      if (t < 0) t = 0;

      const te = t * t * (3 - 2 * t);
      x = j.from.x + (j.to.x - j.from.x) * te;
      y = j.from.y + (j.to.y - j.from.y) * te - j.arc * Math.sin(Math.PI * t);
      const tilt = Math.sin(Math.PI * 2 * t) * j.tilt;
      charEl.style.setProperty('--tilt', `${tilt.toFixed(2)}deg`);

      if (t >= 1) {
        finishJump();
      }
    }

    if (!state.jump) {
      const foot = footPos(state.current);
      x = foot.x;
      y = foot.y;
      if (!charEl.classList.contains('is-jumping')) {
        charEl.style.setProperty('--tilt', '0deg');
      }
    }

    charPos.x = x;
    charPos.y = y;
    charEl.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`;

    const currentPos = tileLocalPos(state.current);
    const targetX = state.jump ? x : currentPos.x;
    const targetY = currentPos.y;
    const kx = 1 - Math.exp(-6.5 * dt);
    const ky = 1 - Math.exp(-6 * dt);
    geo.camX += (targetX - geo.camX) * kx;
    geo.camY += (targetY - geo.camY) * ky;
    updateWorldTransform();

    requestAnimationFrame(frame);
  }

  /* =========================================================
     Инициализация
     ========================================================= */
  function init() {
    const st = DATA.start || {};
    $('#start-badge').textContent = st.badge || 'для Дашеньки 💌';
    $('#start-title').textContent = st.title || 'Наша история';
    $('#start-text').textContent = st.text || '';
    $('#start-btn-text').textContent = st.button || 'Начать';
    $('#start-note').textContent = st.note || '';
    document.title = st.title ? `${st.title} 💗` : 'Наша история 💗';

    soundBtn.innerHTML = SOUND_ON_SVG + SOUND_OFF_SVG;

    state.steps = buildSteps();
    buildTiles();

    state.maxHearts = 3;
    state.hearts = state.maxHearts;
    renderHearts();

    initSky();
    setupMusic();
    initLock();

    layout();
    markTiles();
    setProgress(0, 'Наша история');
    updateTapHint();

    /* События */
    $('#start-btn').addEventListener('click', startGame);
    memoryNext.addEventListener('click', closeMemory);
    rewardNext.addEventListener('click', closeReward);
    $('#replay-btn').addEventListener('click', resetGame);
    soundBtn.addEventListener('click', toggleSound);

    stage.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      if (!state.started || state.finished || state.busy || state.jump) return;
      jumpToNext();
    });

    window.addEventListener('keydown', (e) => {
      const isAction = e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowUp' || e.code === 'ArrowRight';
      if (!isAction) return;

      // на экране пароля работает только Enter в полях
      if (state.locked || lockScreen.classList.contains('is-open')) return;

      const ae = document.activeElement;
      if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) return;
      if (ae && ae.tagName === 'BUTTON') return; // нативная активация кнопок

      e.preventDefault();

      if (!state.started) {
        startGame();
        return;
      }
      if (state.finished) return;
      if (memoryModal.classList.contains('is-open')) {
        closeMemory();
        return;
      }
      if (rewardModal.classList.contains('is-open')) {
        closeReward();
        return;
      }
      if (state.busy || state.jump) return;
      jumpToNext();
    });

    window.addEventListener('resize', layout);
    window.addEventListener('orientationchange', () => window.setTimeout(layout, 220));

    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
