(() => {
  const TG_ORIGIN = 'https://t.me';
  const TG_PATH = '/loxmoghot';
  const TG_URL = `${TG_ORIGIN}${TG_PATH}`;
  const MAX_NOTE_LENGTH = 1000;

  const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

  const cssEscape = (val) => CSS.escape(String(val));

  const setChildren = (container, nodes) => {
    if (container) container.replaceChildren(...nodes);
  };

  const copyTextToClipboard = async (text) => {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // запасной вариант для http и старых браузеров
      }
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.className = 'sr-only';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  };

  const reduceMotionMQ = window.matchMedia('(prefers-reduced-motion: reduce)');

  const clampNumber = (value, fallback, min = 0, max = 1_000_000) => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(max, Math.max(min, parsed));
  };

  const sanitizeNoteInput = (rawValue) => {
    if (typeof rawValue !== 'string') return '';
    return rawValue
      .replace(/\r\n?/g, '\n')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      .slice(0, MAX_NOTE_LENGTH);
  };

  const buildTelegramOrderUrl = (lines) => {
    const url = new URL(TG_PATH, TG_ORIGIN);
    if (Array.isArray(lines) && lines.length > 0) {
      url.searchParams.set('text', lines.join('\n'));
    }
    return url.toString();
  };

  const parseTrustedTelegramHref = (rawHref) => {
    if (typeof rawHref !== 'string' || !rawHref) {
      return { safeHref: TG_URL, payload: '' };
    }
    try {
      const parsed = new URL(rawHref);
      const isTrusted =
        parsed.protocol === 'https:' &&
        parsed.hostname === 't.me' &&
        parsed.pathname === TG_PATH &&
        !parsed.username &&
        !parsed.password &&
        !parsed.port;

      if (!isTrusted) {
        return { safeHref: TG_URL, payload: '' };
      }

      const payload = sanitizeNoteInput(parsed.searchParams.get('text') || '');
      const safeUrl = new URL(TG_PATH, TG_ORIGIN);
      if (payload) {
        safeUrl.searchParams.set('text', payload);
      }
      return { safeHref: safeUrl.toString(), payload };
    } catch {
      return { safeHref: TG_URL, payload: '' };
    }
  };

  // звук при копировании и виброотклик
  let audioCtx = null;
  function ensureAudioCtx() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try {
      if (!audioCtx) audioCtx = new Ctx();
      return audioCtx;
    } catch {
      return null;
    }
  }

  function resumeAudioCtx() {
    const ctx = ensureAudioCtx();
    if (!ctx || ctx.state !== 'suspended') return Promise.resolve();
    try {
      return Promise.resolve(ctx.resume()).catch(() => {});
    } catch {
      return Promise.resolve();
    }
  }

  // пауза звука и анимации при скрытии вкладки
  let heroEmblemCtrl = { reset() {}, stop() {}, onScroll() {}, onResize() {} };
  const syncTabVisibility = () => {
    if (document.hidden) {
      heroEmblemCtrl.stop();
      if (audioCtx && audioCtx.state === 'running') {
        Promise.resolve(audioCtx.suspend()).catch(() => {});
      }
    }
  };
  document.addEventListener('visibilitychange', syncTabVisibility);
  syncTabVisibility();

  document.addEventListener('pointerdown', resumeAudioCtx, { once: true, passive: true });

  const HAPTICS = {
    tap: 6,
    on: 8,
    off: 5,
    toggle: 9,
    open: [7, 18, 6],
    close: 5,
    success: [7, 26, 11],
    error: [12, 26, 12, 26, 12]
  };
  let lastHapticAt = 0;

  function haptic(kind = 'tap') {
    if (reduceMotionMQ.matches || !navigator.vibrate) return;
    const now = performance.now();
    if (now - lastHapticAt < 35) return;
    lastHapticAt = now;
    const pattern = typeof kind === 'string' ? (HAPTICS[kind] ?? HAPTICS.tap) : kind;
    try {
      navigator.vibrate(pattern);
    } catch {
    }
  }

  function playCopySound() {
    haptic('success');
    try {
      const ctx = ensureAudioCtx();
      if (!ctx) return;

      const trigger = () => {
        const now = ctx.currentTime;
        const masterFilter = ctx.createBiquadFilter();
        masterFilter.type = 'lowpass';
        masterFilter.frequency.setValueAtTime(4200, now);
        masterFilter.connect(ctx.destination);

        const tone = (freq, startAt, peakGain, decaySec, overtoneRatio) => {
          const baseOsc = ctx.createOscillator();
          const baseGain = ctx.createGain();
          baseOsc.type = 'sine';
          baseOsc.frequency.setValueAtTime(freq, startAt);

          baseGain.gain.setValueAtTime(0.0001, startAt);
          baseGain.gain.linearRampToValueAtTime(peakGain, startAt + 0.003);
          baseGain.gain.exponentialRampToValueAtTime(0.0001, startAt + decaySec);

          baseOsc.connect(baseGain);
          baseGain.connect(masterFilter);
          baseOsc.start(startAt);
          baseOsc.stop(startAt + decaySec + 0.015);

          const overOsc = ctx.createOscillator();
          const overGain = ctx.createGain();
          overOsc.type = 'sine';
          overOsc.frequency.setValueAtTime(freq * 2, startAt);

          overGain.gain.setValueAtTime(0.0001, startAt);
          overGain.gain.linearRampToValueAtTime(peakGain * overtoneRatio, startAt + 0.003);
          overGain.gain.exponentialRampToValueAtTime(0.0001, startAt + decaySec * 0.5);

          overOsc.connect(overGain);
          overGain.connect(masterFilter);
          overOsc.start(startAt);
          overOsc.stop(startAt + decaySec * 0.5 + 0.015);
        };

        tone(987.77, now, 0.028, 0.068, 0.14);
        tone(1318.51, now + 0.048, 0.034, 0.125, 0.12);
      };

      if (ctx.state === 'suspended') resumeAudioCtx().then(trigger).catch(() => {});
      else trigger();
    } catch {
    }
  }

  // шапка при скролле и активный пункт меню
  const headerEl = document.querySelector('.header');
  let lastHeaderScrolled = null;
  const syncHeader = (scrollY = window.scrollY) => {
    if (!headerEl) return;
    const scrolled = scrollY > 36;
    if (scrolled !== lastHeaderScrolled) {
      lastHeaderScrolled = scrolled;
      headerEl.classList.toggle('is-scrolled', scrolled);
    }
  };
  syncHeader();

  const navLinks = Array.from(document.querySelectorAll('.nav a[href^="#"]'));
  if (navLinks.length && 'IntersectionObserver' in window) {
    const linkById = new Map(
      navLinks.map((a) => [a.getAttribute('href').slice(1), a])
    );
    const navObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const active = linkById.get(entry.target.id);
          if (!active) return;
          navLinks.forEach((a) => a.classList.toggle('is-active', a === active));
        });
      },
      { rootMargin: '-28% 0px -58% 0px', threshold: 0 }
    );
    linkById.forEach((_, id) => {
      const sec = document.getElementById(id);
      if (sec) navObserver.observe(sec);
    });
  }

  // мобильное меню
  const burgerBtn = document.getElementById('burger-btn');
  const mobileNav = document.getElementById('mobile-nav');

  if (burgerBtn && mobileNav) {
    burgerBtn.addEventListener('click', () => {
      const isOpen = mobileNav.classList.toggle('open');
      burgerBtn.setAttribute('aria-expanded', String(isOpen));
      haptic(isOpen ? 'toggle' : 'close');
    });

    mobileNav.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        haptic('tap');
        mobileNav.classList.remove('open');
        burgerBtn.setAttribute('aria-expanded', 'false');
      });
    });
  }

  document.querySelectorAll('.hero__actions a, a.brand, .final-cta a, .footer__top').forEach((link) => {
    link.addEventListener('click', () => haptic('tap'));
  });

  // плавный скролл по якорям
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      const href = link.getAttribute('href');
      if (!href || href === '#') return;
      const smooth = !reduceMotionMQ.matches;
      if (href === '#top') {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
        return;
      }
      const target = document.getElementById(href.slice(1));
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
    });
  });

  // логотип LD в hero и параллакс
  function initHeroEmblem() {
    const heroEl = document.querySelector('.hero');
    const stageEl = document.getElementById('hero-stage');
    const gridEl = document.getElementById('emblem-grid');
    const monolithEl = document.getElementById('emblem-monolith');
    const wireEl = document.getElementById('emblem-wire');
    if (!heroEl || !stageEl || !gridEl || !monolithEl || !wireEl) {
      return { reset() {}, stop() {}, onScroll() {}, onResize() {} };
    }

    const finePointerMQ = window.matchMedia('(hover: hover) and (pointer: fine)');
    const actionsEl = heroEl.querySelector('.hero__actions');
    const railEl = heroEl.querySelector('.hero__rail');

    const setEnergized = (on) => stageEl.classList.toggle('is-energized', Boolean(on));
    [actionsEl, railEl].forEach((el) => {
      if (!el) return;
      el.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'mouse') setEnergized(true);
      }, { passive: true });
      el.addEventListener('pointerleave', (e) => {
        if (e.pointerType === 'mouse') setEnergized(false);
      }, { passive: true });
    });
    if (actionsEl) {
      actionsEl.addEventListener('focusin', () => setEnergized(true));
      actionsEl.addEventListener('focusout', () => setEnergized(false));
    }

    let heroLeft = 0;
    let heroTopDoc = 0;
    let heroWidth = 0;
    let heroHeight = 900;
    let isHeroVisible = true;
    let rafId = 0;
    let animIdleTimer = 0;
    let lastTickTime = 0;
    let lastTransformKey = '';

    let ptrX = 0;
    let ptrY = 0;
    let x = 0;
    let y = 0;
    let vx = 0;
    let vy = 0;

    const measureHero = () => {
      const rect = heroEl.getBoundingClientRect();
      heroLeft = rect.left;
      heroTopDoc = rect.top + window.scrollY;
      heroWidth = rect.width;
      heroHeight = rect.height || 900;
    };

    const setAnimating = (active) => {
      clearTimeout(animIdleTimer);
      if (active) {
        stageEl.classList.add('is-animating');
        animIdleTimer = setTimeout(() => {
          if (!rafId) stageEl.classList.remove('is-animating');
        }, 200);
      } else {
        stageEl.classList.remove('is-animating');
      }
    };

    const getScrollOffset = (scrollY = window.scrollY) => {
      const h = heroHeight || 900;
      return Math.min(1, Math.max(0, scrollY / h));
    };

    const applyTransforms = (cx, cy, s) => {
      const sy = s * 28;
      const gx = (cx * 7).toFixed(2);
      const gy = (cy * 7 - sy * 0.25).toFixed(2);
      const mx = (cx * 15).toFixed(2);
      const my = (cy * 15 - sy * 0.6).toFixed(2);
      const wx = (cx * 23).toFixed(2);
      const wy = (cy * 23 - sy * 0.95).toFixed(2);
      const key = `${gx},${gy}|${mx},${my}|${wx},${wy}`;
      if (key === lastTransformKey) return;
      lastTransformKey = key;
      gridEl.style.transform = `translate3d(${gx}px, ${gy}px, 0)`;
      monolithEl.style.transform = `translate3d(${mx}px, ${my}px, 0)`;
      wireEl.style.transform = `translate3d(${wx}px, ${wy}px, 0)`;
    };

    const stopLoop = () => {
      cancelAnimationFrame(rafId);
      rafId = 0;
      lastTickTime = 0;
    };

    const tick = (now) => {
      rafId = 0;
      if (reduceMotionMQ.matches || !isHeroVisible || document.hidden) {
        setAnimating(false);
        return;
      }
      const dt = lastTickTime ? Math.min(32, Math.max(4, now - lastTickTime)) / 16.667 : 1;
      lastTickTime = now;
      const scrollNorm = getScrollOffset();
      const tx = ptrX;
      const ty = ptrY;
      const damp = Math.pow(0.78, dt);
      const pull = 0.085 * dt;

      vx = (vx + (tx - x) * pull) * damp;
      vy = (vy + (ty - y) * pull) * damp;
      x += vx * dt;
      y += vy * dt;

      applyTransforms(x, y, scrollNorm);

      if (Math.hypot(tx - x, ty - y) >= 0.001 || Math.hypot(vx, vy) >= 0.001) {
        setAnimating(true);
        rafId = requestAnimationFrame(tick);
      } else {
        x = tx;
        y = ty;
        vx = 0;
        vy = 0;
        lastTickTime = 0;
        applyTransforms(x, y, scrollNorm);
        setAnimating(true);
      }
    };

    const kick = () => {
      if (reduceMotionMQ.matches || !isHeroVisible || document.hidden) return;
      setAnimating(true);
      if (!rafId) {
        lastTickTime = 0;
        rafId = requestAnimationFrame(tick);
      }
    };

    heroEl.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || !finePointerMQ.matches || reduceMotionMQ.matches) return;
      if (!heroWidth || !heroHeight) measureHero();
    }, { passive: true });

    heroEl.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || !finePointerMQ.matches || reduceMotionMQ.matches) return;
      if (!heroWidth || !heroHeight) measureHero();
      const viewTop = heroTopDoc - window.scrollY;
      const nx = ((e.clientX - heroLeft) / heroWidth - 0.5) * 2;
      const ny = ((e.clientY - viewTop) / heroHeight - 0.5) * 2;
      ptrX = Math.max(-1, Math.min(1, nx));
      ptrY = Math.max(-1, Math.min(1, ny));
      kick();
    }, { passive: true });

    heroEl.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse') return;
      ptrX = 0;
      ptrY = 0;
      kick();
    }, { passive: true });

    measureHero();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(measureHero).catch(() => {});
    }

    if ('IntersectionObserver' in window) {
      const obs = new IntersectionObserver(
        (entries) => {
          isHeroVisible = entries.some((entry) => entry.isIntersecting);
          if (!isHeroVisible) {
            stopLoop();
            setAnimating(false);
          } else {
            kick();
          }
        },
        { threshold: 0 }
      );
      obs.observe(heroEl);
    }

    return {
      onScroll(scrollY) {
        if (reduceMotionMQ.matches || !isHeroVisible || document.hidden) return;
        setAnimating(true);
        applyTransforms(x, y, getScrollOffset(scrollY));
      },
      onResize() {
        measureHero();
      },
      reset() {
        stopLoop();
        setAnimating(false);
        ptrX = 0;
        ptrY = 0;
        x = 0;
        y = 0;
        vx = 0;
        vy = 0;
        lastTransformKey = '';
        [gridEl, monolithEl, wireEl].forEach((el) => {
          el.style.transform = '';
        });
      },
      stop() {
        stopLoop();
        setAnimating(false);
      }
    };
  }

  heroEmblemCtrl = initHeroEmblem();

  // автовысота textarea
  const textareaRafs = new WeakMap();
  function autoResizeTextarea(el) {
    if (!el) return;
    cancelAnimationFrame(textareaRafs.get(el));
    textareaRafs.set(el, requestAnimationFrame(() => {
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
    }));
  }

  document.querySelectorAll('.auto-textarea').forEach((ta) => {
    ta.addEventListener('input', () => autoResizeTextarea(ta));
  });

  // уведомление и буфер обмена
  const toastEl = document.getElementById('toast');
  let toastTimer = null;
  function showToast(text) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2400);
  }

  async function copyWithFeedback(text, successMsg) {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      playCopySound();
      showToast(successMsg);
    } else {
      haptic('error');
      showToast('Не удалось скопировать');
    }
  }

  // калькулятор стоимости
  const CALC_CONFIG = {
    web: {
      name: 'Сайт / веб-сервис',
      step2Sub: 'Выберите тип сайта и нужные функции, смета обновится сразу',
      subtypes: [
        { key: 'web-landing', name: 'Лендинг', price: 7000, minDays: 3, maxDays: 4, daysLabel: '3–4 дн.' },
        { key: 'web-shop', name: 'Многостраничник / каталог', price: 11000, minDays: 5, maxDays: 7, daysLabel: '5–7 дн.' },
        { key: 'web-service', name: 'Веб-сервис / ЛК', price: 15000, minDays: 7, maxDays: 10, daysLabel: '7–10 дн.' }
      ],
      options: [
        { key: 'web-admin', name: 'Админка и база данных', price: 3500, days: 1, desc: 'Управление страницами, товарами и заявками через личную панель' },
        { key: 'web-pay', name: 'Приём онлайн-оплаты', price: 3500, days: 1, desc: 'Подключу оплату картой или СБП с автоматической фиксацией статуса' },
        { key: 'web-tg', name: 'Уведомления заявок в Telegram', price: 1500, days: 0, desc: 'Мгновенная пересылка всех форм и заказов вам в личку или чат' },
        { key: 'web-deploy', name: 'Домен, SSL и запуск на хостинге', price: 2000, days: 1, desc: 'Подберу тариф, настрою HTTPS и запущу сайт на вашем домене' }
      ]
    },
    bot: {
      name: 'Telegram-бот',
      step2Sub: 'Выберите формат бота и нужные функции, смета обновится сразу',
      subtypes: [
        { key: 'bot-lead', name: 'Бот для заявок / визитка', price: 3500, minDays: 2, maxDays: 3, daysLabel: '2–3 дн.' },
        { key: 'bot-shop', name: 'Бот-магазин с автовыдачей', price: 6500, minDays: 3, maxDays: 5, daysLabel: '3–5 дн.' },
        { key: 'bot-webapp', name: 'Бот + веб-панель / Mini App', price: 10000, minDays: 5, maxDays: 8, daysLabel: '5–8 дн.' }
      ],
      options: [
        { key: 'bot-pay', name: 'Приём оплат — карты / крипта', price: 3500, days: 1, desc: 'Встроенная оплата и автоматическая выдача товара после чека' },
        { key: 'bot-admin', name: 'Веб-админка / выгрузка в таблицы', price: 3000, days: 2, desc: 'Управление каталогом и заказами через браузер или Google Sheets' },
        { key: 'bot-ref', name: 'Рассылки и реферальная система', price: 2500, days: 1, desc: 'Сегментированные рассылки по базе, бонусы и приглашения' },
        { key: 'bot-server', name: 'Настройка сервера 24/7', price: 2000, days: 1, desc: 'Размещение на VPS, автоперезапуск при сбоях и резервные копии БД' }
      ]
    },
    desktop: {
      name: 'Программа для ПК (.exe)',
      step2Sub: 'Выберите тип программы и нужные функции, смета обновится сразу',
      subtypes: [
        { key: 'desk-parser', name: 'Парсер сайтов в Excel / CSV', price: 5000, minDays: 3, maxDays: 4, daysLabel: '3–4 дн.' },
        { key: 'desk-auto', name: 'Автоматизация действий / браузера', price: 6500, minDays: 4, maxDays: 6, daysLabel: '4–6 дн.' },
        { key: 'desk-gui', name: 'Десктоп-утилита с окном (GUI)', price: 8500, minDays: 5, maxDays: 7, daysLabel: '5–7 дн.' }
      ],
      options: [
        { key: 'desk-xlsx', name: 'Красивый экспорт в Excel (.xlsx)', price: 2000, days: 1, desc: 'Форматированные листы с заголовками, шириной колонок и фильтрами' },
        { key: 'desk-proxy', name: 'Многопоточность и ротация прокси', price: 3000, days: 1, desc: 'Ускорение сбора в несколько потоков с поддержкой HTTP/SOCKS5' },
        { key: 'desk-gui', name: 'Графический интерфейс управления', price: 3500, days: 2, desc: 'Удобное окно для Windows с кнопками, настройками и прогресс-баром' },
        { key: 'desk-logs', name: 'Логи, настройки и автозапуск', price: 1500, days: 0, desc: 'Сохранение конфигурации, журнал работы и запуск по расписанию' }
      ]
    },
    custom: {
      name: 'Доработка проекта',
      step2Sub: 'Выберите задачу и дополнительные работы по проверке или ускорению',
      subtypes: [
        { key: 'cust-bugs', name: 'Поиск и исправление багов', price: 2500, minDays: 1, maxDays: 2, daysLabel: '1–2 дн.' },
        { key: 'cust-speed', name: 'Ускорение сайта / бота / БД', price: 4000, minDays: 2, maxDays: 3, daysLabel: '2–3 дн.' },
        { key: 'cust-api', name: 'Новый модуль или интеграция API', price: 5000, minDays: 2, maxDays: 4, daysLabel: '2–4 дн.' }
      ],
      options: [
        { key: 'cust-audit', name: 'Аудит кода и уязвимостей', price: 2000, days: 1, desc: 'Проверка безопасности, узких мест и логических ошибок проекта' },
        { key: 'cust-opt', name: 'Оптимизация запросов и скорости', price: 2500, days: 1, desc: 'Кэширование, индексы БД и ускорение загрузки / отклика' },
        { key: 'cust-api', name: 'Подключение внешнего API / оплаты', price: 3000, days: 1, desc: 'Интеграция с CRM, платёжным шлюзом, Telegram или внешним сервисом' },
        { key: 'cust-move', name: 'Перенос на другой хостинг / сервер', price: 2000, days: 1, desc: 'Миграция файлов, базы, SSL и настройка работы без простоя' }
      ]
    }
  };

  const calcStepper = document.getElementById('calc-stepper');
  const calcStepTabs = Array.from(document.querySelectorAll('.calc-step-tab'));
  const calcPanels = Array.from(document.querySelectorAll('.calc-panel'));
  const calcPrevBtn = document.getElementById('calc-prev');
  const calcNextBtn = document.getElementById('calc-next');
  const calcStepHint = document.getElementById('calc-step-hint');
  const calcStepPill = document.getElementById('calc-step-pill');
  const calcSummaryBadge = document.getElementById('calc-summary-badge');
  const calcStep2Sub = document.getElementById('calc-step2-sub');

  const serviceGroup = document.getElementById('calc-service');
  const subtypeContainer = document.getElementById('calc-subtypes');
  const optionsContainer = document.getElementById('calc-options');
  const urgencyGroup = document.getElementById('calc-urgency');
  const notesEl = document.getElementById('calc-note');
  const totalEl = document.getElementById('calc-total');
  const daysEl = document.getElementById('calc-days');
  const breakdownEl = document.getElementById('calc-breakdown');
  const sendTgBtn = document.getElementById('send-tg');
  const copyTzBtn = document.getElementById('copy-tz');

  let currentCalcStep = 1;
  const panelEnterTimers = new WeakMap();

  function triggerPanelEnter(el) {
    if (!el || reduceMotionMQ.matches) return;
    clearTimeout(panelEnterTimers.get(el));
    el.classList.remove('is-entering');
    requestAnimationFrame(() => {
      el.classList.add('is-entering');
      const clear = () => {
        clearTimeout(panelEnterTimers.get(el));
        el.classList.remove('is-entering');
      };
      el.addEventListener('animationend', clear, { once: true });
      panelEnterTimers.set(el, setTimeout(clear, 300));
    });
  }

  function setCalcStep(nextStep, animate = true) {
    const step = Math.min(3, Math.max(1, Number(nextStep) || 1));
    currentCalcStep = step;

    if (calcStepper) {
      calcStepper.classList.remove('calc-stepper--step-1', 'calc-stepper--step-2', 'calc-stepper--step-3');
      calcStepper.classList.add(`calc-stepper--step-${step}`);
    }

    calcStepTabs.forEach((tab) => {
      const tabStep = Number(tab.dataset.step);
      const isActive = tabStep === step;
      tab.classList.toggle('active', isActive);
      tab.classList.toggle('is-done', tabStep < step);
      tab.setAttribute('aria-selected', String(isActive));
    });

    calcPanels.forEach((panel) => {
      const isActive = Number(panel.dataset.panel) === step;
      panel.hidden = !isActive;
      panel.classList.toggle('is-active', isActive);
      if (isActive && animate) triggerPanelEnter(panel);
      else if (!isActive) {
        clearTimeout(panelEnterTimers.get(panel));
        panel.classList.remove('is-entering');
      }
    });

    if (calcPrevBtn) calcPrevBtn.disabled = step === 1;
    if (calcNextBtn) calcNextBtn.hidden = step === 3;
    if (calcStepHint) calcStepHint.textContent = `Шаг ${step} из 3`;
    if (calcStepPill) calcStepPill.textContent = `Шаг ${step} / 3`;
  }

  calcStepTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const targetStep = Number(tab.dataset.step);
      if (targetStep !== currentCalcStep) haptic('tap');
      setCalcStep(targetStep);
    });
  });

  if (calcPrevBtn) {
    calcPrevBtn.addEventListener('click', () => {
      haptic('tap');
      setCalcStep(currentCalcStep - 1);
    });
  }

  if (calcNextBtn) {
    calcNextBtn.addEventListener('click', () => {
      haptic('tap');
      setCalcStep(currentCalcStep + 1);
    });
  }

  const calcState = {
    serviceKey: 'web',
    subtypeKey: 'web-landing',
    selectedOptions: new Set(),
    urgencyLabel: 'Стандартно (без доплаты)',
    urgencyMult: 1,
    daysMult: 1
  };

  const servicePlaceholders = {
    web: 'Напишите в свободной форме, что должен делать сайт или сервис…',
    bot: 'Напишите в свободной форме, что должен делать бот…',
    desktop: 'Напишите в свободной форме, что должна делать программа…',
    custom: 'Напишите в свободной форме, что уже есть и что нужно доработать…'
  };

  let currentTzText = '';
  const formatNum = (n) => Math.round(n).toLocaleString('ru-RU');
  const formatRub = (n) => `${formatNum(n)} ₽`;
  const formatPriceRange = (min, max) => `${formatNum(min)} – ${formatNum(max)} ₽`;
  const formatDaysRange = (min, max) => `${Math.round(min)} – ${Math.round(max)} дн.`;

  // вилка цены +25..35% с округлением до 500 ₽
  const calcSpread = (complexity = 0) => Math.min(1.35, 1.25 + Math.max(0, complexity));

  function calcEstimateRange(basePrice, baseDays, complexity = 0, explicitMaxDays = 0) {
    const spread = calcSpread(complexity);
    const minPrice = Math.round(basePrice);
    const maxPrice = Math.max(minPrice + 500, Math.round((minPrice * spread) / 500) * 500);
    const minDays = Math.max(1, Math.round(baseDays));
    const maxDays = explicitMaxDays > 0
      ? Math.max(minDays + 1, Math.ceil(explicitMaxDays))
      : Math.max(minDays + 1, Math.ceil(minDays * spread));
    return { minPrice, maxPrice, minDays, maxDays };
  }

  // плавная смена чисел в смете
  function createRangeTweener(dur, applyRange) {
    let current = null;
    let rafId = 0;

    return {
      cancel() {
        cancelAnimationFrame(rafId);
        rafId = 0;
      },
      reset() {
        cancelAnimationFrame(rafId);
        rafId = 0;
        current = null;
      },
      to(target, instant) {
        cancelAnimationFrame(rafId);
        if (instant || current === null || reduceMotionMQ.matches) {
          current = { ...target };
          applyRange(current);
          return;
        }
        const from = { ...current };
        const t0 = performance.now();
        const step = (now) => {
          const p = Math.min(1, (now - t0) / dur);
          const e = 1 - Math.pow(1 - p, 3);
          current = {
            minPrice: from.minPrice + (target.minPrice - from.minPrice) * e,
            maxPrice: from.maxPrice + (target.maxPrice - from.maxPrice) * e,
            minDays: from.minDays + (target.minDays - from.minDays) * e,
            maxDays: from.maxDays + (target.maxDays - from.maxDays) * e
          };
          applyRange(current);
          if (p < 1) rafId = requestAnimationFrame(step);
          else {
            rafId = 0;
            current = { ...target };
            applyRange(current);
          }
        };
        rafId = requestAnimationFrame(step);
      }
    };
  }

  const summaryTweener = createRangeTweener(260, (range) => {
    if (!totalEl || !daysEl) return;
    totalEl.textContent = formatPriceRange(range.minPrice, range.maxPrice);
    daysEl.textContent = `Срок: ${formatDaysRange(range.minDays, range.maxDays)}`;
  });

  // строки детализации сметы
  const rowTimers = new WeakMap();

  function createBreakdownRow(key, label, value) {
    const li = document.createElement('li');
    li.dataset.key = key;
    const labelSpan = document.createElement('span');
    labelSpan.textContent = label;
    const valueSpan = document.createElement('span');
    valueSpan.textContent = value;
    li.append(labelSpan, valueSpan);
    return li;
  }

  function renderBreakdown(rows) {
    if (!breakdownEl) return;
    const instant = reduceMotionMQ.matches;
    const existing = new Map();
    breakdownEl.querySelectorAll('li:not(.row-out)').forEach((li) => existing.set(li.dataset.key, li));
    const firstRender = existing.size === 0 && !breakdownEl.children.length;

    let cursor = breakdownEl.firstElementChild;
    const skipOut = () => { while (cursor && cursor.classList.contains('row-out')) cursor = cursor.nextElementSibling; };

    rows.forEach(([key, label, value]) => {
      let li = existing.get(key);
      if (li) {
        existing.delete(key);
        li.children[0].textContent = label;
        if (li.children[1].textContent !== value) {
          li.children[1].textContent = value;
          if (!instant && !firstRender) {
            li.classList.remove('val-bump');
            requestAnimationFrame(() => li.classList.add('val-bump'));
          }
        }
      } else {
        const exiting = breakdownEl.querySelector(`li.row-out[data-key="${cssEscape(key)}"]`);
        if (exiting) {
          clearTimeout(rowTimers.get(exiting));
          exiting.remove();
        }
        li = createBreakdownRow(key, label, value);
        if (!firstRender && !instant) {
          li.classList.add('row-in');
          const clearIn = () => li.classList.remove('row-in');
          li.addEventListener('animationend', clearIn, { once: true });
          rowTimers.set(li, setTimeout(clearIn, 280));
        }
      }
      skipOut();
      if (li === cursor) cursor = cursor.nextElementSibling;
      else breakdownEl.insertBefore(li, cursor);
    });

    existing.forEach((li) => {
      clearTimeout(rowTimers.get(li));
      li.classList.remove('row-in', 'val-bump');
      if (instant) {
        li.remove();
        return;
      }
      li.classList.add('row-out');
      const removeRow = () => {
        clearTimeout(rowTimers.get(li));
        if (li.parentNode) li.remove();
      };
      li.addEventListener('animationend', removeRow, { once: true });
      rowTimers.set(li, setTimeout(removeRow, 200));
    });
  }

  function getCalcServiceCfg(key = calcState.serviceKey) {
    return hasOwn(CALC_CONFIG, key) ? CALC_CONFIG[key] : CALC_CONFIG.web;
  }

  function getActiveSubtype(cfg = getCalcServiceCfg()) {
    return cfg.subtypes.find((st) => st.key === calcState.subtypeKey) || cfg.subtypes[0];
  }

  function createSubtypeCard(subtype, isActive) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = isActive ? 'subtype-card active' : 'subtype-card';
    btn.dataset.subtypeKey = subtype.key;
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(isActive));

    const title = document.createElement('span');
    title.className = 'subtype-card__title';
    title.textContent = subtype.name;

    const meta = document.createElement('span');
    meta.className = 'subtype-card__meta';

    const price = document.createElement('span');
    price.className = 'subtype-card__price';
    price.textContent = formatRub(subtype.price);

    const days = document.createElement('span');
    days.className = 'subtype-card__days';
    days.textContent = subtype.daysLabel;

    meta.append(price, days);
    btn.append(title, meta);
    btn.addEventListener('click', () => selectCalcSubtype(subtype.key));
    return btn;
  }

  function renderCalcSubtypes(cfg) {
    if (!subtypeContainer) return;
    const nodes = cfg.subtypes.map((st) => createSubtypeCard(st, st.key === calcState.subtypeKey));
    setChildren(subtypeContainer, nodes);
  }

  function createOptionCard(opt, isChecked) {
    const label = document.createElement('label');
    label.className = isChecked ? 'option-card is-checked' : 'option-card';
    label.dataset.optionKey = opt.key;

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = String(opt.price);
    input.checked = isChecked;
    input.dataset.optionKey = opt.key;
    input.dataset.days = String(opt.days);
    input.dataset.name = opt.name;
    input.addEventListener('change', () => toggleCalcOption(opt.key, input.checked, label));

    const head = document.createElement('span');
    head.className = 'option-card__head';

    const box = document.createElement('span');
    box.className = 'option-card__box';
    box.setAttribute('aria-hidden', 'true');

    const title = document.createElement('span');
    title.className = 'option-card__title';
    title.textContent = opt.name;

    const price = document.createElement('span');
    price.className = 'option-card__price';
    price.textContent = `+${formatRub(opt.price)}`;

    head.append(box, title, price);

    const desc = document.createElement('span');
    desc.className = 'option-card__desc';
    desc.textContent = opt.desc;

    label.append(input, head, desc);
    return label;
  }

  function renderCalcOptions(cfg) {
    if (!optionsContainer) return;
    const nodes = cfg.options.map((opt) => createOptionCard(opt, calcState.selectedOptions.has(opt.key)));
    setChildren(optionsContainer, nodes);
  }

  function selectCalcSubtype(subtypeKey) {
    const cfg = getCalcServiceCfg();
    const next = cfg.subtypes.find((st) => st.key === subtypeKey);
    if (!next || calcState.subtypeKey === next.key) return;
    haptic('tap');
    calcState.subtypeKey = next.key;
    if (subtypeContainer) {
      subtypeContainer.querySelectorAll('.subtype-card').forEach((card) => {
        const active = card.dataset.subtypeKey === next.key;
        card.classList.toggle('active', active);
        card.setAttribute('aria-checked', String(active));
      });
    }
    updateCalculator();
  }

  function toggleCalcOption(optionKey, checked, cardEl) {
    if (checked) calcState.selectedOptions.add(optionKey);
    else calcState.selectedOptions.delete(optionKey);
    if (cardEl) cardEl.classList.toggle('is-checked', checked);
    haptic(checked ? 'on' : 'off');
    updateCalculator();
  }

  let lastCalcSummary = null;

  function syncCalcOrderText() {
    if (!lastCalcSummary) return;
    const { cfg, subtype, selectedNames, range } = lastCalcSummary;
    const notes = sanitizeNoteInput(notesEl ? notesEl.value : '');
    const lines = [
      'Здравствуйте! Хочу обсудить заказ:',
      `• Направление: ${cfg.name}`,
      `• Формат: ${subtype.name}`,
      `• Модули: ${selectedNames.length ? selectedNames.join(', ') : 'базовый состав'}`,
      `• Срочность: ${calcState.urgencyLabel}`,
      `• Ориентир: ${formatPriceRange(range.minPrice, range.maxPrice)} (${formatDaysRange(range.minDays, range.maxDays)})`
    ];
    if (notes) lines.push(`• Описание: ${notes}`);

    currentTzText = lines.join('\n');
    if (sendTgBtn) sendTgBtn.href = buildTelegramOrderUrl(lines);
  }

  function updateCalculator() {
    const cfg = getCalcServiceCfg();
    const subtype = getActiveSubtype(cfg);
    let optionsSum = 0;
    let optionsDays = 0;
    const rows = [['base', `${cfg.name} · ${subtype.name}`, formatRub(subtype.price)]];
    const selectedNames = [];

    cfg.options.forEach((opt) => {
      if (!calcState.selectedOptions.has(opt.key)) return;
      optionsSum += opt.price;
      optionsDays += opt.days;
      selectedNames.push(opt.name);
      rows.push([opt.key, opt.name, `+${formatRub(opt.price)}`]);
    });

    if (calcState.urgencyMult > 1) {
      rows.push(['urg', 'Срочность', `×${calcState.urgencyMult}`]);
    }

    const total = (subtype.price + optionsSum) * calcState.urgencyMult;
    const minDays = Math.max(1, Math.round((subtype.minDays + optionsDays) * calcState.daysMult));
    const maxDays = Math.max(minDays + 1, Math.ceil((subtype.maxDays + optionsDays * 1.25) * calcState.daysMult));
    const complexity = selectedNames.length * 0.02 + (calcState.urgencyMult > 1 ? 0.02 : 0);
    const range = calcEstimateRange(total, minDays, complexity, maxDays);

    summaryTweener.to(range, false);
    renderBreakdown(rows);
    lastCalcSummary = { cfg, subtype, selectedNames, range };
    syncCalcOrderText();
  }

  function setNotesPlaceholder(key) {
    if (!notesEl) return;
    const next = hasOwn(servicePlaceholders, key)
      ? servicePlaceholders[key]
      : servicePlaceholders.web;
    if (notesEl.placeholder !== next) notesEl.placeholder = next;
  }

  function selectCalcService(serviceKey, preset = null) {
    const cfg = getCalcServiceCfg(serviceKey);
    const resolvedKey = hasOwn(CALC_CONFIG, serviceKey) ? serviceKey : 'web';
    const isSameService = calcState.serviceKey === resolvedKey;

    calcState.serviceKey = resolvedKey;
    calcState.selectedOptions.clear();

    const presetSubtype = preset && preset.subtypeKey
      ? cfg.subtypes.find((st) => st.key === preset.subtypeKey)
      : null;
    calcState.subtypeKey = presetSubtype ? presetSubtype.key : cfg.subtypes[0].key;

    if (preset && Array.isArray(preset.options)) {
      const validKeys = new Set(cfg.options.map((opt) => opt.key));
      preset.options.forEach((optKey) => {
        if (validKeys.has(optKey)) calcState.selectedOptions.add(optKey);
      });
    }

    if (serviceGroup) {
      serviceGroup.querySelectorAll('.choice-card').forEach((card) => {
        const active = card.dataset.key === resolvedKey;
        card.classList.toggle('active', active);
        card.setAttribute('aria-pressed', String(active));
      });
    }

    if (calcSummaryBadge) calcSummaryBadge.textContent = cfg.name;
    if (calcStep2Sub) calcStep2Sub.textContent = cfg.step2Sub;
    setNotesPlaceholder(resolvedKey);
    renderCalcSubtypes(cfg);
    renderCalcOptions(cfg);
    if (!isSameService) haptic('tap');
    updateCalculator();
  }

  if (serviceGroup) {
    serviceGroup.querySelectorAll('.choice-card').forEach((btn) => {
      btn.addEventListener('click', () => selectCalcService(btn.dataset.key || 'web'));
    });
  }

  if (urgencyGroup) {
    const urgencyCards = Array.from(urgencyGroup.querySelectorAll('.urgency-card'));
    urgencyCards.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!btn.classList.contains('active')) haptic('tap');
        urgencyCards.forEach((b) => {
          b.classList.remove('active');
          b.setAttribute('aria-pressed', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-pressed', 'true');
        calcState.urgencyLabel = btn.dataset.label || 'Стандартно (без доплаты)';
        calcState.urgencyMult = clampNumber(btn.dataset.mult, 1, 0.5, 10);
        calcState.daysMult = clampNumber(btn.dataset.daysMult, 1, 0.1, 10);
        updateCalculator();
      });
    });
  }

  if (notesEl) notesEl.addEventListener('input', syncCalcOrderText);

  if (copyTzBtn) {
    copyTzBtn.addEventListener('click', () => copyWithFeedback(currentTzText, 'Смета скопирована'));
  }

  setCalcStep(1, false);
  selectCalcService('web');

  let calcScrollTimer = 0;
  function jumpToCalculatorPreset(serviceKey, preset = null, noteText = '') {
    selectCalcService(serviceKey, preset);
    if (noteText && notesEl) {
      notesEl.value = sanitizeNoteInput(noteText);
      autoResizeTextarea(notesEl);
      syncCalcOrderText();
    }
    setCalcStep(2);
    clearTimeout(calcScrollTimer);
    calcScrollTimer = setTimeout(() => {
      const calcEl = document.getElementById('calculator');
      if (calcEl) calcEl.scrollIntoView({ behavior: reduceMotionMQ.matches ? 'auto' : 'smooth' });
    }, reduceMotionMQ.matches ? 0 : 180);
  }

  // модалка услуги
  const serviceCatalog = {
    web: {
      badge: 'Веб-сервис · от 3 дней',
      title: 'Сайты и веб-сервисы',
      desc: 'Делаю быстрые сайты, магазины и личные кабинеты, которые одинаково аккуратно работают на телефонах и компьютерах.',
      caseStudy: {
        metric: '10 дней',
        title: 'Личный кабинет и CRM-панель',
        task: 'Сделать понятный кабинет, где клиенты выбирают тариф, видят историю заявок и оплачивают доступ онлайн.',
        result: 'Быстрый интерфейс на телефоне и ПК, автоматическое обновление статусов и уведомления в Telegram.'
      },
      deliverables: [
        'Аккуратная работа на телефонах, планшетах и ПК',
        'Удобная админка для редактирования текстов, товаров и заявок',
        'Подключение форм заявок, уведомлений и онлайн-оплаты',
        'Подберу хостинг под задачу, запущу на домене и дам 30 дней поддержки'
      ],
      tiers: [
        { subtypeKey: 'web-landing', name: 'Лендинг', price: 7000, minDays: 3, maxDays: 4,
          desc: 'Одностраничный сайт для презентации товара, услуги или мероприятия.',
          features: ['До 6–8 блоков под ваш продукт и контент', 'Форма заявки с мгновенным уведомлением в Telegram', 'Полная адаптация под телефоны и планшеты', 'Базовая настройка для поиска (Яндекс и Google)'] },
        { subtypeKey: 'web-shop', name: 'Многостраничник / каталог', price: 11000, minDays: 5, maxDays: 7,
          desc: 'Многостраничный сайт или интернет-магазин с каталогом и фильтрами.',
          features: ['Каталог позиций с поиском и фильтрами', 'Корзина, оформление заказа и онлайн-оплата', 'Админ-панель для товаров, цен и заявок', 'Уведомления о новых заказах в Telegram'] },
        { subtypeKey: 'web-service', name: 'Веб-сервис / ЛК', price: 15000, minDays: 7, maxDays: 10,
          desc: 'Веб-сервис с регистрацией, ролями и личным кабинетом.',
          features: ['Авторизация и личный кабинет пользователя', 'База данных заявок, статусов и оплат', 'Интеграция с Telegram-ботом и внешними API', 'Панель управления со статистикой'] }
      ],
      techStack: ['HTML5 / CSS3', 'Vanilla JS', 'Python / FastAPI', 'SQLite / PostgreSQL', 'Nginx + SSL'],
      techSteps: [
        'Фиксирую структуру экранов, сценарии заявок и набор модулей до старта кода.',
        'Верстаю адаптивный интерфейс вручную, без тяжёлых конструкторов и лишних скриптов.',
        'Подключаю бэкенд на FastAPI, базу данных, формы и платежи; проверяю на мобильных.',
        'Настраиваю домен, HTTPS-сертификат, передаю исходники и остаюсь на связи 30 дней.'
      ],
      guarantee: 'Работаете напрямую со мной: весь код пишу и тестирую лично, передаю полные исходники без привязки к конструкторам.'
    },
    bot: {
      badge: 'Telegram-бот · от 2 дней',
      title: 'Telegram-боты',
      desc: 'Делаю ботов для продаж, автовыдачи товаров, приёма заявок и автоматизации работы с клиентами 24/7.',
      caseStudy: {
        metric: '2 сек',
        title: 'Магазин цифровых товаров с автовыдачей',
        task: 'Принимать оплату круглосуточно и сразу выдавать клиентам заказы без участия человека.',
        result: 'Покупатель оплачивает картой или криптой и получает заказ за пару секунд, а статистика сразу видна в админке.'
      },
      deliverables: [
        'Удобное меню с кнопками и быстрый отклик на команды',
        'Приём оплат и выгрузка заказов в базу, Google Sheets или CRM',
        'Рассылки по пользователям и встроенная панель администратора',
        'Подберу VPS под нагрузку, запущу 24/7 и дам 30 дней гарантии'
      ],
      tiers: [
        { subtypeKey: 'bot-lead', name: 'Бот для заявок', price: 3500, minDays: 2, maxDays: 3,
          desc: 'Бот-визитка, анкета для заявок или автоматическая запись клиентов.',
          features: ['Меню с кнопками и логикой переходов', 'Сбор заявок с пересылкой вам в Telegram', 'Ответы на частые вопросы и прайс', 'Стабильная работа 24/7 на сервере'] },
        { subtypeKey: 'bot-shop', name: 'Бот-магазин', price: 6500, minDays: 3, maxDays: 5,
          desc: 'Продажа товаров или цифровых услуг прямо внутри Telegram.',
          features: ['Каталог товаров с фото, описанием и ценами', 'Корзина и оплата картой или криптой', 'Мгновенная автовыдача после подтверждения оплаты', 'Уведомления о заказах и остатках'] },
        { subtypeKey: 'bot-webapp', name: 'Бот + панель / Mini App', price: 10000, minDays: 5, maxDays: 8,
          desc: 'Сложный бот с базой данных, веб-панелью или встроенным Mini App.',
          features: ['База пользователей, балансов и истории заказов', 'Веб-админка: рассылки, статистика и управление', 'Реферальная система и промокоды', 'Интеграция с CRM, таблицами или сайтом'] }
      ],
      techStack: ['Python 3.12', 'aiogram 3', 'SQLite / PostgreSQL', 'Telegram Mini Apps', 'Systemd / VPS'],
      techSteps: [
        'Продумываю карту команд, кнопок и сценариев, чтобы пользователь не путался в меню.',
        'Пишу асинхронную логику на Python + aiogram 3 с защитой от дублей и сбоев сети.',
        'Подключаю SQLite/PostgreSQL, оплату и админку; прогоняю тестовые сценарии на реальном боте.',
        'Ставлю бота на VPS под systemd-контроль, настраиваю бэкапы и передаю все исходники.'
      ],
      guarantee: 'Бот не зависит от сторонних конструкторов с ежемесячной подпиской — код и база полностью принадлежат вам.'
    },
    desktop: {
      badge: 'Windows .exe · от 3 дней',
      title: 'Программы для ПК (.exe)',
      desc: 'Пишу десктопные утилиты под Windows для сбора данных с сайтов, многопоточной автоматизации и выгрузки отчётов.',
      caseStudy: {
        metric: '15 000+',
        title: 'Сбор цен конкурентов в Excel',
        task: 'Регулярно проверять цены по тысячам карточек с нескольких площадок и сводить их в чистую таблицу.',
        result: 'Утилита под Windows собирает 15 000+ позиций за один прогон и сразу сохраняет готовый файл .xlsx.'
      },
      deliverables: [
        'Один исполняемый файл .exe — запуск в клик без ручной настройки Python',
        'Высокая скорость работы, многопоточность и ротация прокси',
        'Чистая выгрузка готовых отчётов в Excel (.xlsx) или CSV',
        'Понятное окно управления с прогресс-баром и логами'
      ],
      tiers: [
        { subtypeKey: 'desk-parser', name: 'Парсер в Excel', price: 5000, minDays: 3, maxDays: 4,
          desc: 'Сбор данных с нужных сайтов и выгрузка в аккуратную таблицу.',
          features: ['Парсинг нужных полей и категорий', 'Экспорт в Excel (.xlsx) или CSV', 'Конфиг с настройками и фильтрами', 'Инструкция и готовый запуск в один клик'] },
        { subtypeKey: 'desk-auto', name: 'Автоматизация', price: 6500, minDays: 4, maxDays: 6,
          desc: 'Автоматизация рутинных действий в браузере, формах и личных кабинетах.',
          features: ['Многопоточная обработка очередей задач', 'Поддержка HTTP/SOCKS5-прокси и пауз', 'Повторные попытки и обход типовых ограничений', 'Подробный лог и отчёт по итогам прогона'] },
        { subtypeKey: 'desk-gui', name: 'Утилита с окном (GUI)', price: 8500, minDays: 5, maxDays: 7,
          desc: 'Полноценное приложение для Windows с кнопками и визуальным интерфейсом.',
          features: ['Аккуратное окно управления с прогресс-баром', 'Сохранение профилей и настроек в один файл', 'Запуск в один .exe без установки библиотек', 'При желании — отчёты прямо в Telegram'] }
      ],
      techStack: ['Python 3.12', 'HTTPX / Asyncio', 'Playwright', 'openpyxl (.xlsx)', 'PyInstaller (.exe)'],
      techSteps: [
        'Разбираю структуру целевых сайтов и подбираю быстрый способ сбора (API-запросы или браузер).',
        'Реализую многопоточную обработку, прокси-пул, обработку ошибок и чистый парсинг.',
        'Настраиваю оформление отчётов в Excel (.xlsx) или графическое окно под ваши сценарии.',
        'Собираю автономный .exe, тестирую на чистой Windows и передаю исходный код с инструкцией.'
      ],
      guarantee: 'Передаю и готовый .exe файл, и чистый исходный код на Python — сможете легко масштабировать инструмент позже.'
    },
    custom: {
      badge: 'Доработка · от 1 дня',
      title: 'Доработка и ремонт проектов',
      desc: 'Разберусь в готовом сайте, боте или программе: найду причину ошибок, ускорю работу и добавлю нужные модули.',
      caseStudy: {
        metric: '3.5×',
        title: 'Ускорение и исправление готового сайта',
        task: 'Проект тормозил, падал при всплеске посетителей и терял часть заявок.',
        result: 'Нашёл и исправил узкие места в запросах к БД и скриптах — загрузка страниц ускорилась в 3.5 раза.'
      },
      deliverables: [
        'Быстрый поиск и исправление ошибок в существующем коде',
        'Ускорение загрузки страниц, запросов к БД и мобильной вёрстки',
        'Добавление новых разделов, интеграций с API или приёма оплаты',
        'Подберу оптимальный хостинг, перенесу проект без потери данных'
      ],
      tiers: [
        { subtypeKey: 'cust-bugs', name: 'Исправление багов', price: 2500, minDays: 1, maxDays: 2,
          desc: 'Точечная диагностика и быстрое устранение сбоев.',
          features: ['Исправление 1–3 критичных ошибок', 'Правки логики, форм, кнопок и вёрстки', 'Контрольная проверка после деплоя'] },
        { subtypeKey: 'cust-speed', name: 'Ускорение работы', price: 4000, minDays: 2, maxDays: 3,
          desc: 'Оптимизация скорости сайта, бота или базы данных.',
          features: ['Профилирование медленных запросов и скриптов', 'Оптимизация SQL-индексов и кэширования', 'Устранение утечек и падений под нагрузкой'] },
        { subtypeKey: 'cust-api', name: 'Новый модуль / API', price: 5000, minDays: 2, maxDays: 4,
          desc: 'Расширение проекта новыми функциями и внешними интеграциями.',
          features: ['Интеграция платёжных шлюзов, CRM или Telegram', 'Добавление новых команд, страниц или отчётов', 'Перенос и настройка окружения на сервере'] }
      ],
      techStack: ['Python / FastAPI / aiogram', 'HTML / CSS / JS', 'SQLite / PostgreSQL', 'Профилирование и логи', 'Linux VPS / Nginx'],
      techSteps: [
        'Изучаю код и логи ошибок, воспроизвожу проблему локально перед любыми правками.',
        'Озвучиваю точную причину сбоя, план исправлений и фиксированную стоимость.',
        'Аккуратно вношу изменения с резервной копией рабочей базы и файлов.',
        'Проверяю стабильность под нагрузкой и объясняю простым языком, что было исправлено.'
      ],
      guarantee: 'Ничего не ломаю в продакшене: все правки тестирую отдельно и делаю бэкап до переноса на рабочий сервер.'
    }
  };

  const projectCatalog = {
    ramiksgame: {
      badge: 'Реальный проект',
      isLive: true,
      title: 'Telegram-бот @RamiksGame',
      summary: 'Действующий игровой и интерактивный Telegram-бот, созданный и поддерживаемый лично мной.',
      task: 'Сделать игрового бота в Telegram с быстрым откликом, удобным кнопочным меню и стабильной работой 24/7.',
      architecture: 'Асинхронное ядро на Python + aiogram, база данных SQLite, постоянный процесс на VPS под systemd с контролем перезапуска.',
      stack: ['Python 3.12', 'aiogram', 'SQLite', 'VPS 24/7', 'systemd'],
      implemented: [
        'Игровая механика с мгновенной реакцией на кнопки и команды',
        'Защита от повторных нажатий и некорректных состояний',
        'Стабильный круглосуточный аптайм на сервере без участия владельца'
      ],
      externalUrl: 'https://t.me/RamiksGame',
      externalLabel: 'Открыть @RamiksGame',
      calcPreset: { serviceKey: 'bot', subtypeKey: 'bot-webapp', options: ['bot-server'] }
    },
    'locus-site': {
      badge: 'Реальный проект',
      isLive: true,
      title: 'Сайт Locus Dev',
      summary: 'Этот сайт: быстрая статика без тяжёлых конструкторов, локальные шрифты и 3-шаговый калькулятор стоимости.',
      task: 'Собрать быстрый и понятный сайт частного разработчика с расчётом стоимости и удобной версией для телефона.',
      architecture: 'Чистый HTML5 + CSS3 + Vanilla JS без фреймворков, локальные шрифты без внешних запросов и строгий CSP.',
      stack: ['HTML5', 'CSS3', 'Vanilla JS', 'Strict CSP'],
      implemented: [
        '3-шаговый калькулятор стоимости с автопересчётом цены и сроков',
        'Подробные карточки услуг и кейсов с быстрым переходом в расчёт',
        'Полностью локальные шрифты — сайт открывается быстро и без внешних зависимостей',
        'Адаптивная вёрстка под телефоны и строгая защита CSP'
      ],
      externalUrl: '',
      externalLabel: '',
      calcPreset: { serviceKey: 'web', subtypeKey: 'web-landing', options: ['web-tg', 'web-deploy'] }
    },
    'demo-crm': {
      badge: 'Пример решения',
      isLive: false,
      title: 'Личный кабинет и CRM-панель для бизнеса',
      summary: 'Готовая схема веб-сервиса для приёма заявок, ведения клиентов и контроля статусов заказов.',
      task: 'Заменить разрозненные таблицы единым веб-интерфейсом, где менеджеры ведут заявки по статусам, а владелец видит аналитику и получает уведомления.',
      architecture: 'Бэкенд на FastAPI с REST API, база SQLite или PostgreSQL для масштабирования, адаптивный веб-интерфейс и связка с Telegram Bot API.',
      stack: ['FastAPI', 'SQLite / PostgreSQL', 'HTML / JS', 'Telegram Bot API', 'Nginx'],
      implemented: [
        'Авторизация и разделение прав доступа (администратор / оператор)',
        'Воронка статусов заявок с историей изменений и фильтрами',
        'Мгновенные уведомления в Telegram о новых заявках и оплатах',
        'Экспорт отчётов и автоматическое резервное копирование базы'
      ],
      externalUrl: '',
      externalLabel: '',
      calcPreset: { serviceKey: 'web', subtypeKey: 'web-service', options: ['web-admin', 'web-tg'] }
    },
    'demo-parser': {
      badge: 'Пример решения',
      isLive: false,
      title: 'Многопоточный парсер цен в Excel (.exe)',
      summary: 'Программа под Windows для регулярного сбора тысяч товарных позиций без ручного копирования.',
      task: 'Автоматизировать ежедневный мониторинг ассортимента и цен с нескольких сайтов с защитой от блокировок и выгрузкой в чистый отчёт Excel.',
      architecture: 'Многопоточный движок на Python + HTTPX / Playwright, ротация HTTP/SOCKS5-прокси, генерация форматированного отчёта через openpyxl и упаковка в один .exe.',
      stack: ['Python 3.12', 'Threads / Proxy', 'Playwright', 'openpyxl (.xlsx)', 'PyInstaller .exe'],
      implemented: [
        'Запуск из одного .exe файла на Windows без установки Python',
        'Многопоточный сбор 15 000+ позиций с ротацией прокси и повторными попытками',
        'Готовый файл .xlsx с колонками, фильтрами и выделением изменений цены',
        'Подробный журнал работы и сохранение настроек между запусками'
      ],
      externalUrl: '',
      externalLabel: '',
      calcPreset: { serviceKey: 'desktop', subtypeKey: 'desk-parser', options: ['desk-xlsx', 'desk-proxy'] }
    }
  };

  const modalBackdrop = document.getElementById('modal-service');
  const modalBadge = document.getElementById('modal-service-badge');
  const modalTitle = document.getElementById('modal-service-title');
  const modalDesc = document.getElementById('modal-service-desc');
  const modalCase = document.getElementById('modal-case');
  const modalCaseMetric = document.getElementById('modal-case-metric');
  const modalCaseTitle = document.getElementById('modal-case-title');
  const modalCaseTask = document.getElementById('modal-case-task');
  const modalCaseResult = document.getElementById('modal-case-result');
  const modalDeliverables = document.getElementById('modal-deliverables');
  const modalTiers = document.getElementById('modal-tiers');
  const modalPrice = document.getElementById('modal-price');
  const modalDays = document.getElementById('modal-days');
  const modalTgBtn = document.getElementById('modal-tg-btn');
  const modalToCalcBtn = document.getElementById('modal-to-calc-btn');
  const modalCopyBtn = document.getElementById('modal-copy-btn');
  const modalCloseBtn = document.getElementById('modal-close-btn');
  const modalTabs = Array.from(document.querySelectorAll('#modal-service-tabs .modal-tab'));
  const modalTabPanels = Array.from(document.querySelectorAll('#modal-service .modal-tab-panel'));
  const modalTechStackEl = document.getElementById('modal-tech-stack');
  const modalTechStepsEl = document.getElementById('modal-tech-steps');
  const modalTechGuaranteeEl = document.getElementById('modal-tech-guarantee');

  const projectModalBackdrop = document.getElementById('modal-project');
  const projectModalBadge = document.getElementById('project-modal-badge');
  const projectModalTitle = document.getElementById('project-modal-title');
  const projectModalSummary = document.getElementById('project-modal-summary');
  const projectModalTask = document.getElementById('project-modal-task');
  const projectModalArch = document.getElementById('project-modal-arch');
  const projectModalStack = document.getElementById('project-modal-stack');
  const projectModalList = document.getElementById('project-modal-list');
  const projectModalOrderBtn = document.getElementById('project-modal-order');
  const projectModalExternalLink = document.getElementById('project-modal-external');
  const projectModalCloseBtn = document.getElementById('project-modal-close');

  let activeModalService = 'web';
  let activeTierIndex = 0;
  let activeProjectKey = 'ramiksgame';
  let currentModalText = '';

  const tierDetails = document.getElementById('tier-details');
  const tierDetailsBox = document.getElementById('tier-details-box');
  const modalTweener = createRangeTweener(240, (range) => {
    if (modalPrice) modalPrice.textContent = formatPriceRange(range.minPrice, range.maxPrice);
    if (modalDays) modalDays.textContent = formatDaysRange(range.minDays, range.maxDays);
  });

  function setServiceModalTab(tabKey, animate = true) {
    const nextTab = tabKey === 'tech' ? 'tech' : 'overview';
    modalTabs.forEach((btn) => {
      const active = btn.dataset.modalTab === nextTab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    modalTabPanels.forEach((panel) => {
      const active = panel.dataset.modalPanel === nextTab;
      panel.hidden = !active;
      panel.classList.toggle('is-active', active);
      if (active && animate) triggerPanelEnter(panel);
      else if (!active) {
        clearTimeout(panelEnterTimers.get(panel));
        panel.classList.remove('is-entering');
      }
    });
  }

  modalTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!btn.classList.contains('active')) haptic('tap');
      setServiceModalTab(btn.dataset.modalTab);
    });
  });

  function renderStackTags(container, tags) {
    if (!container) return;
    const nodes = (tags || []).map((tag) => {
      const li = document.createElement('li');
      li.className = 'stack-tag';
      li.textContent = tag;
      return li;
    });
    setChildren(container, nodes);
  }

  function renderServiceTechTab(item) {
    renderStackTags(modalTechStackEl, item.techStack);
    if (modalTechStepsEl) {
      const stepNodes = (item.techSteps || []).map((text) => {
        const li = document.createElement('li');
        li.textContent = text;
        return li;
      });
      setChildren(modalTechStepsEl, stepNodes);
    }
    if (modalTechGuaranteeEl) {
      modalTechGuaranteeEl.textContent = item.guarantee || '';
    }
  }

  function renderTierDetailsNodes(container, tier, shouldAnimate) {
    const animate = shouldAnimate && !reduceMotionMQ.matches;
    let index = 0;

    const titleEl = document.createElement('p');
    titleEl.className = 'tier-details__title';
    titleEl.textContent = `${tier.name} — что входит`;
    if (animate) {
      titleEl.classList.add('td-in');
      titleEl.style.setProperty('--i', String(index++));
    }

    const descEl = document.createElement('p');
    descEl.className = 'tier-details__desc';
    descEl.textContent = tier.desc;
    if (animate) {
      descEl.classList.add('td-in');
      descEl.style.setProperty('--i', String(index++));
    }

    const listEl = document.createElement('ul');
    listEl.className = 'tier-details__list';
    tier.features.forEach((feature) => {
      const li = document.createElement('li');
      li.textContent = feature;
      if (animate) {
        li.classList.add('td-in');
        li.style.setProperty('--i', String(index++));
      }
      listEl.appendChild(li);
    });

    setChildren(container, [titleEl, descEl, listEl]);
  }

  function renderDeliverablesList(container, deliverables, shouldAnimate) {
    if (!container) return;
    const animate = shouldAnimate && !reduceMotionMQ.matches;
    const items = deliverables.map((text, idx) => {
      const li = document.createElement('li');
      li.textContent = text;
      if (animate) {
        li.classList.add('deliv-in');
        li.style.setProperty('--i', String(idx));
      }
      return li;
    });
    setChildren(container, items);
  }

  function renderTierButtons(container, tiers, onSelectTier) {
    const buttons = tiers.map((tier, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = idx === 0 ? 'tier-btn active' : 'tier-btn';

      const nameSpan = document.createElement('span');
      nameSpan.textContent = tier.name;

      const tierRange = calcEstimateRange(tier.price, tier.minDays, idx * 0.05, tier.maxDays);
      const priceSpan = document.createElement('span');
      priceSpan.className = 'tier-price';
      priceSpan.textContent = formatPriceRange(tierRange.minPrice, tierRange.maxPrice);

      const daysSpan = document.createElement('span');
      daysSpan.className = 'tier-days';
      daysSpan.textContent = formatDaysRange(tierRange.minDays, tierRange.maxDays);

      btn.append(nameSpan, priceSpan, daysSpan);
      btn.addEventListener('click', () => {
        if (btn.classList.contains('active')) return;
        haptic('tap');
        buttons.forEach((other) => other.classList.remove('active'));
        btn.classList.add('active');
        onSelectTier(idx);
      });
      return btn;
    });
    setChildren(container, buttons);
  }

  function showTierDetails(t, animateSwap) {
    if (!tierDetails || !tierDetailsBox || !t) return;
    renderTierDetailsNodes(tierDetailsBox, t, animateSwap && tierDetails.classList.contains('open'));
    if (!tierDetails.classList.contains('open')) {
      if (reduceMotionMQ.matches) tierDetails.classList.add('open');
      else requestAnimationFrame(() => tierDetails.classList.add('open'));
    }
  }

  function updateModalSummary(instant = false) {
    if (!hasOwn(serviceCatalog, activeModalService)) return;
    const item = serviceCatalog[activeModalService];
    const tier = item.tiers[activeTierIndex] || item.tiers[0];
    if (!tier) return;
    const range = calcEstimateRange(tier.price, tier.minDays, activeTierIndex * 0.05, tier.maxDays);
    modalTweener.to(range, instant);

    const lines = [
      'Здравствуйте! Интересует разработка:',
      `• Направление: ${item.title}`,
      `• Формат: ${tier.name}`,
      `• Ориентир: ${formatPriceRange(range.minPrice, range.maxPrice)} (${formatDaysRange(range.minDays, range.maxDays)})`
    ];
    currentModalText = lines.join('\n');
    if (modalTgBtn) modalTgBtn.href = buildTelegramOrderUrl(lines);
  }

  function openServiceModal(serviceKey) {
    if (!modalBackdrop || !hasOwn(serviceCatalog, serviceKey)) return;
    const item = serviceCatalog[serviceKey];
    activeModalService = serviceKey;
    activeTierIndex = 0;

    setServiceModalTab('overview', false);
    if (modalBadge) modalBadge.textContent = item.badge || item.title;
    if (modalTitle) modalTitle.textContent = item.title;
    if (modalDesc) modalDesc.textContent = item.desc;
    if (modalCase) {
      const cs = item.caseStudy;
      modalCase.hidden = !cs;
      if (cs) {
        if (modalCaseMetric) modalCaseMetric.textContent = cs.metric;
        if (modalCaseTitle) modalCaseTitle.textContent = cs.title;
        if (modalCaseTask) modalCaseTask.textContent = cs.task;
        if (modalCaseResult) modalCaseResult.textContent = cs.result;
      }
    }
    renderDeliverablesList(modalDeliverables, item.deliverables, true);
    renderServiceTechTab(item);

    renderTierButtons(modalTiers, item.tiers, (idx) => {
      activeTierIndex = idx;
      showTierDetails(item.tiers[activeTierIndex], true);
      updateModalSummary(false);
    });

    if (tierDetails) tierDetails.classList.remove('open');
    showTierDetails(item.tiers[0], false);

    modalTweener.reset();
    updateModalSummary(true);
    openModal(modalBackdrop);
  }

  function openProjectModal(projectKey) {
    if (!projectModalBackdrop || !hasOwn(projectCatalog, projectKey)) return;
    const item = projectCatalog[projectKey];
    activeProjectKey = projectKey;

    if (projectModalBadge) {
      projectModalBadge.textContent = item.badge;
      projectModalBadge.className = item.isLive
        ? 'project-badge project-badge--live'
        : 'project-badge project-badge--demo';
    }
    if (projectModalTitle) projectModalTitle.textContent = item.title;
    if (projectModalSummary) projectModalSummary.textContent = item.summary;
    if (projectModalTask) projectModalTask.textContent = item.task;
    if (projectModalArch) projectModalArch.textContent = item.architecture;
    renderStackTags(projectModalStack, item.stack);
    renderDeliverablesList(projectModalList, item.implemented, true);

    if (projectModalExternalLink) {
      if (item.externalUrl) {
        projectModalExternalLink.href = item.externalUrl;
        projectModalExternalLink.textContent = `${item.externalLabel} ↗`;
        projectModalExternalLink.hidden = false;
      } else {
        projectModalExternalLink.hidden = true;
        projectModalExternalLink.removeAttribute('href');
        projectModalExternalLink.textContent = '';
      }
    }

    openModal(projectModalBackdrop);
  }

  function bindCardTriggers(btnSel, cardSel, attr, openFn) {
    document.querySelectorAll(btnSel).forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openFn(btn.dataset[attr]);
      });
    });

    document.querySelectorAll(cardSel).forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target && e.target.closest && e.target.closest('button, a, input, textarea, select')) return;
        const sel = window.getSelection ? String(window.getSelection()).trim() : '';
        if (sel.length > 0) return;
        openFn(card.dataset[attr]);
      });
      card.addEventListener('keydown', (e) => {
        if (e.target !== card) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openFn(card.dataset[attr]);
        }
      });
    });
  }

  bindCardTriggers('.open-service-modal', '.service-card[data-service]', 'service', openServiceModal);
  bindCardTriggers('.open-project-modal', '.portfolio-card[data-project]', 'project', openProjectModal);

  if (projectModalOrderBtn) {
    projectModalOrderBtn.addEventListener('click', () => {
      const item = hasOwn(projectCatalog, activeProjectKey) ? projectCatalog[activeProjectKey] : null;
      if (!item || !item.calcPreset) return;
      haptic('toggle');
      closeModal(projectModalBackdrop);
      jumpToCalculatorPreset(item.calcPreset.serviceKey, item.calcPreset, `Ориентир на проект: ${item.title}`);
      showToast('Подобрал подходящий формат в калькуляторе');
    });
  }

  // активный этап при скролле
  function initProcessSteps() {
    const section = document.getElementById('process');
    const stack = document.getElementById('process-stack');
    const activeNumEl = document.getElementById('process-active-num');
    const progressEl = document.getElementById('process-progress');
    if (!section || !stack) return { onScroll() {}, onResize() {}, stop() {} };

    const cards = Array.from(stack.querySelectorAll('.process-card[data-step]'));
    if (!cards.length) return { onScroll() {}, onResize() {}, stop() {} };

    const cardIndex = new Map(cards.map((c, i) => [c, i]));
    const cardCenters = new Array(cards.length).fill(0);
    let viewportH = window.innerHeight || 900;
    let activeStep = 0;
    let hoveredStep = 0;
    let isVisible = false;
    let numAnim = null;

    const parseStep = (raw) => clampNumber(raw, 1, 1, cards.length);

    const setActiveStep = (nextRaw) => {
      const step = parseStep(nextRaw);
      if (step === activeStep) return;
      const prevStep = activeStep;
      activeStep = step;
      const padded = String(step).padStart(2, '0');
      if (activeNumEl) {
        activeNumEl.textContent = padded;
        if (prevStep && !reduceMotionMQ.matches && typeof activeNumEl.animate === 'function') {
          if (numAnim) numAnim.cancel();
          const dir = step > prevStep ? 1 : -1;
          numAnim = activeNumEl.animate(
            [
              { opacity: 0.2, transform: `translate3d(0, ${dir * 12}px, 0)` },
              { opacity: 1, transform: 'translate3d(0, 0, 0)' }
            ],
            { duration: 240, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
          );
        }
      }
      if (progressEl) progressEl.dataset.activeStep = String(step);
      cards.forEach((card) => {
        card.classList.toggle('is-active', parseStep(card.dataset.step) === step);
      });
    };

    const syncFromScroll = (scrollY) => {
      if (!isVisible || hoveredStep) return;
      const targetDocY = scrollY + viewportH * 0.42;
      let bestStep = activeStep || 1;
      let bestDist = Infinity;
      for (let i = 0; i < cards.length; i += 1) {
        const center = cardCenters[i];
        if (!center) continue;
        const dist = Math.abs(center - targetDocY);
        if (dist < bestDist) {
          bestDist = dist;
          bestStep = parseStep(cards[i].dataset.step);
        }
      }
      setActiveStep(bestStep);
    };

    cards.forEach((card) => {
      const step = parseStep(card.dataset.step);
      card.addEventListener('pointerenter', (e) => {
        if (e.pointerType !== 'mouse') return;
        hoveredStep = step;
        setActiveStep(step);
      }, { passive: true });
      card.addEventListener('pointerleave', (e) => {
        if (e.pointerType === 'mouse' && hoveredStep === step) hoveredStep = 0;
      }, { passive: true });
      card.addEventListener('click', () => {
        haptic('tap');
        setActiveStep(step);
      });
      card.addEventListener('focus', () => setActiveStep(step));
    });

    stack.addEventListener('pointerleave', () => {
      hoveredStep = 0;
    }, { passive: true });

    let cardsObs = null;
    const observeCards = () => {
      if (!('IntersectionObserver' in window)) return;
      if (cardsObs) cardsObs.disconnect();
      cardsObs = new IntersectionObserver(
        (entries) => {
          const sy = window.scrollY;
          let updated = false;
          entries.forEach((entry) => {
            if (entry.target === section) {
              isVisible = entry.isIntersecting;
              return;
            }
            const idx = cardIndex.get(entry.target);
            if (idx !== undefined && entry.boundingClientRect.height > 0) {
              cardCenters[idx] = entry.boundingClientRect.top + sy + entry.boundingClientRect.height * 0.5;
              updated = true;
            }
          });
          if (isVisible && !hoveredStep && updated) syncFromScroll(sy);
        },
        { rootMargin: '300px 0px', threshold: 0 }
      );
      cardsObs.observe(section);
      cards.forEach((c) => cardsObs.observe(c));
    };

    observeCards();

    if ('ResizeObserver' in window) {
      const calcEl = document.getElementById('calculator');
      if (calcEl) {
        let firstRO = true;
        new ResizeObserver(() => {
          if (firstRO) { firstRO = false; return; }
          observeCards();
        }).observe(calcEl);
      }
    }

    setActiveStep(1);

    return {
      onScroll(scrollY) {
        syncFromScroll(scrollY);
      },
      onResize() {
        viewportH = window.innerHeight || 900;
        observeCards();
      },
      stop() {
        if (numAnim) {
          numAnim.cancel();
          numAnim = null;
        }
      }
    };
  }

  const processCtrl = initProcessSteps();

  // общий обработчик скролла и ресайза через rAF
  let scrollRaf = 0;
  const runScrollFrame = () => {
    scrollRaf = 0;
    const y = window.scrollY;
    syncHeader(y);
    heroEmblemCtrl.onScroll(y);
    processCtrl.onScroll(y);
  };
  const scheduleScrollFrame = () => {
    if (!scrollRaf) scrollRaf = requestAnimationFrame(runScrollFrame);
  };
  window.addEventListener('scroll', scheduleScrollFrame, { passive: true });

  let resizeRaf = 0;
  const scheduleResizeFrame = () => {
    if (!resizeRaf) {
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        heroEmblemCtrl.onResize();
        processCtrl.onResize();
      });
    }
  };
  window.addEventListener('resize', scheduleResizeFrame, { passive: true });

  if (modalCopyBtn) {
    modalCopyBtn.addEventListener('click', () => copyWithFeedback(currentModalText, 'Описание заявки скопировано'));
  }

  const MODAL_FOCUS_SELECTOR = 'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), [tabindex]:not([tabindex="-1"])';
  let lastFocusedTrigger = null;

  function getActiveModalBackdrop() {
    if (tgModalBackdrop && tgModalBackdrop.classList.contains('open')) return tgModalBackdrop;
    if (projectModalBackdrop && projectModalBackdrop.classList.contains('open')) return projectModalBackdrop;
    if (modalBackdrop && modalBackdrop.classList.contains('open')) return modalBackdrop;
    return null;
  }

  function getModalFocusables(backdrop) {
    const dialog = backdrop ? backdrop.querySelector('.modal-dialog') : null;
    if (!dialog) return [];
    return Array.from(dialog.querySelectorAll(MODAL_FOCUS_SELECTOR)).filter(
      (el) => !el.hidden && !el.closest('[hidden]') && el.getClientRects().length > 0
    );
  }

  function openModalFocus(backdrop) {
    if (!getActiveModalBackdrop() && document.activeElement instanceof HTMLElement) {
      lastFocusedTrigger = document.activeElement;
    }
    const focusables = getModalFocusables(backdrop);
    const target = focusables[0] || backdrop.querySelector('.modal-dialog');
    if (target) {
      if (!target.hasAttribute('tabindex') && target.classList.contains('modal-dialog')) {
        target.setAttribute('tabindex', '-1');
      }
      requestAnimationFrame(() => target.focus({ preventScroll: true }));
    }
  }

  function restoreModalFocus() {
    if (getActiveModalBackdrop()) return;
    if (lastFocusedTrigger && document.contains(lastFocusedTrigger)) {
      lastFocusedTrigger.focus({ preventScroll: true });
    }
    lastFocusedTrigger = null;
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (tgModalBackdrop && tgModalBackdrop.classList.contains('open')) closeModal(tgModalBackdrop);
      else if (projectModalBackdrop && projectModalBackdrop.classList.contains('open')) closeModal(projectModalBackdrop);
      else if (modalBackdrop && modalBackdrop.classList.contains('open')) closeModal(modalBackdrop);
      else if (mobileNav && mobileNav.classList.contains('open')) {
        mobileNav.classList.remove('open');
        if (burgerBtn) burgerBtn.setAttribute('aria-expanded', 'false');
      }
      return;
    }

    if (e.key === 'Tab') {
      const activeModal = getActiveModalBackdrop();
      if (!activeModal) return;
      const focusables = getModalFocusables(activeModal);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !activeModal.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !activeModal.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    }
  });

  // модалка telegram
  const tgModalBackdrop = document.getElementById('tg-modal');
  const tgModalTitle = document.getElementById('tg-modal-title');
  const tgModalDesc = document.getElementById('tg-modal-desc');
  const tgModalCard = document.getElementById('tg-modal-card');
  const tgModalPreview = document.getElementById('tg-modal-preview');
  const tgModalOpenBtn = document.getElementById('tg-modal-open');
  const tgModalCopyBtn = document.getElementById('tg-modal-copy');
  const tgModalCloseBtn = document.getElementById('tg-modal-close');
  let tgCopyValue = '@loxmoghot';

  const modalAnimTimers = new WeakMap();

  function animateModalBackdrop(backdrop) {
    if (!backdrop || reduceMotionMQ.matches) return;
    clearTimeout(modalAnimTimers.get(backdrop));
    backdrop.classList.add('is-animating');
    modalAnimTimers.set(backdrop, setTimeout(() => {
      backdrop.classList.remove('is-animating');
    }, 280));
  }

  function syncModalScrollLock() {
    const anyOpen =
      Boolean(modalBackdrop && modalBackdrop.classList.contains('open')) ||
      Boolean(projectModalBackdrop && projectModalBackdrop.classList.contains('open')) ||
      Boolean(tgModalBackdrop && tgModalBackdrop.classList.contains('open'));
    document.documentElement.classList.toggle('modal-open', anyOpen);
    document.body.classList.toggle('modal-open', anyOpen);
  }

  function openModal(backdrop) {
    if (!backdrop) return;
    haptic('open');
    openModalFocus(backdrop);
    animateModalBackdrop(backdrop);
    backdrop.classList.add('open');
    backdrop.setAttribute('aria-hidden', 'false');
    syncModalScrollLock();
  }

  function closeModal(backdrop) {
    if (backdrop) {
      animateModalBackdrop(backdrop);
      backdrop.classList.remove('open');
      backdrop.setAttribute('aria-hidden', 'true');
    }
    syncModalScrollLock();
    restoreModalFocus();
  }

  function bindModalClose(backdrop, closeBtn) {
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        haptic('close');
        closeModal(backdrop);
      });
    }
    if (backdrop) {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
          haptic('close');
          closeModal(backdrop);
        }
      });
    }
  }

  bindModalClose(modalBackdrop, modalCloseBtn);
  bindModalClose(projectModalBackdrop, projectModalCloseBtn);
  bindModalClose(tgModalBackdrop, tgModalCloseBtn);

  function openTgModal(href) {
    if (!tgModalBackdrop) return;
    const { safeHref, payload } = parseTrustedTelegramHref(href);

    if (tgModalOpenBtn) tgModalOpenBtn.href = safeHref;
    if (payload) {
      if (tgModalTitle) tgModalTitle.textContent = 'Заявка готова к отправке';
      if (tgModalDesc) tgModalDesc.textContent = 'Текст уже подставится в личный чат со мной (@loxmoghot). Можно проверить или скопировать перед переходом.';
      if (tgModalCard) tgModalCard.hidden = false;
      if (tgModalPreview) {
        tgModalPreview.textContent = payload;
        tgModalPreview.hidden = false;
      }
      tgCopyValue = payload;
      if (tgModalCopyBtn) tgModalCopyBtn.textContent = 'Скопировать заявку';
    } else {
      if (tgModalTitle) tgModalTitle.textContent = 'Связаться в Telegram';
      if (tgModalDesc) tgModalDesc.textContent = 'Откроется личный чат со мной в Telegram (@loxmoghot). Опишите задачу в двух словах — отвечу в ближайшее время.';
      if (tgModalCard) tgModalCard.hidden = true;
      if (tgModalPreview) {
        tgModalPreview.hidden = true;
        tgModalPreview.textContent = '';
      }
      tgCopyValue = '@loxmoghot';
      if (tgModalCopyBtn) tgModalCopyBtn.textContent = 'Скопировать @loxmoghot';
    }

    [modalBackdrop, projectModalBackdrop].forEach((b) => {
      if (b && b.classList.contains('open')) {
        animateModalBackdrop(b);
        b.classList.remove('open');
        b.setAttribute('aria-hidden', 'true');
      }
    });
    openModal(tgModalBackdrop);
  }

  document.querySelectorAll('a[href^="https://t.me/loxmoghot"]:not([data-tg-direct])').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      openTgModal(link.href);
    });
  });

  if (tgModalOpenBtn) {
    tgModalOpenBtn.addEventListener('click', () => {
      haptic('success');
      closeModal(tgModalBackdrop);
    });
  }
  if (tgModalCopyBtn) {
    tgModalCopyBtn.addEventListener('click', () => {
      copyWithFeedback(tgCopyValue, tgCopyValue === '@loxmoghot' ? 'Контакт скопирован' : 'Текст заявки скопирован');
    });
  }

  if (modalToCalcBtn) {
    modalToCalcBtn.addEventListener('click', () => {
      haptic('toggle');
      const targetKey = activeModalService;
      const item = hasOwn(serviceCatalog, targetKey) ? serviceCatalog[targetKey] : null;
      const tier = item ? (item.tiers[activeTierIndex] || item.tiers[0]) : null;
      closeModal(modalBackdrop);
      jumpToCalculatorPreset(targetKey, tier ? { subtypeKey: tier.subtypeKey } : null);
    });
  }

  // faq аккордеон
  document.querySelectorAll('.faq-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = btn.closest('.faq-item');
      if (!item) return;
      const isOpen = item.classList.contains('open');
      haptic(isOpen ? 'close' : 'tap');

      document.querySelectorAll('.faq-item').forEach((other) => {
        other.classList.remove('open');
        const otherBtn = other.querySelector('.faq-btn');
        if (otherBtn) otherBtn.setAttribute('aria-expanded', 'false');
      });

      if (!isOpen) {
        item.classList.add('open');
        btn.setAttribute('aria-expanded', 'true');
      }
    });
  });

  // появление блоков при скролле
  const reveals = Array.from(document.querySelectorAll('.reveal'));
  const revealTimers = new WeakMap();
  let revealObserver = null;
  let remainingReveals = 0;

  function finishReveal(el) {
    clearTimeout(revealTimers.get(el));
    el.style.removeProperty('--stagger');
    el.classList.remove('is-revealing');
    el.classList.add('visible', 'reveal-done');
  }

  function triggerReveal(el, delayMs = 0) {
    if (reduceMotionMQ.matches) {
      finishReveal(el);
      return;
    }
    if (delayMs > 0) {
      el.style.setProperty('--stagger', `${delayMs}ms`);
    }
    el.classList.add('is-revealing', 'visible');
    const cleanupMs = 320 + delayMs + 120;
    revealTimers.set(el, setTimeout(() => finishReveal(el), cleanupMs));
  }

  if (reduceMotionMQ.matches) {
    reveals.forEach(finishReveal);
  } else {
    const heroEls = reveals
      .filter((el) => el.hasAttribute('data-hero'))
      .sort((a, b) => Number(a.dataset.hero) - Number(b.dataset.hero));
    const scrollEls = reveals.filter((el) => !el.hasAttribute('data-hero'));

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        heroEls.forEach((el, i) => triggerReveal(el, i * 65));
      });
    });

    if ('IntersectionObserver' in window && scrollEls.length) {
      remainingReveals = scrollEls.length;
      revealObserver = new IntersectionObserver(
        (entries, obs) => {
          let batchIdx = 0;
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const delay = Math.min(batchIdx * 35, 140);
            batchIdx += 1;
            triggerReveal(entry.target, delay);
            obs.unobserve(entry.target);
            remainingReveals = Math.max(0, remainingReveals - 1);
          });
          if (remainingReveals === 0) {
            obs.disconnect();
            revealObserver = null;
          }
        },
        { threshold: 0.02, rootMargin: '0px 0px 0px 0px' }
      );
      scrollEls.forEach((el) => revealObserver.observe(el));
    } else {
      scrollEls.forEach(finishReveal);
    }
  }

  reduceMotionMQ.addEventListener('change', (e) => {
    if (e.matches) {
      heroEmblemCtrl.reset();
      summaryTweener.cancel();
      modalTweener.cancel();
      if (revealObserver) {
        revealObserver.disconnect();
        revealObserver = null;
      }
      reveals.forEach(finishReveal);
    }
  });

  // сброс таймеров при выходе со страницы
  window.addEventListener('pagehide', () => {
    heroEmblemCtrl.stop();
    summaryTweener.cancel();
    modalTweener.cancel();
    processCtrl.stop();
    cancelAnimationFrame(scrollRaf);
    cancelAnimationFrame(resizeRaf);
    scrollRaf = 0;
    resizeRaf = 0;
    clearTimeout(toastTimer);
    clearTimeout(calcScrollTimer);
    [modalBackdrop, projectModalBackdrop, tgModalBackdrop].forEach((b) => {
      if (!b) return;
      clearTimeout(modalAnimTimers.get(b));
      b.classList.remove('is-animating');
    });
    if (audioCtx && audioCtx.state === 'running') {
      Promise.resolve(audioCtx.suspend()).catch(() => {});
    }
  }, { passive: true });

  window.addEventListener('pageshow', (e) => {
    syncTabVisibility();
    if (e.persisted) {
      syncModalScrollLock();
    }
  }, { passive: true });
})();
