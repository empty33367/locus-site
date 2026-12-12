(() => {
  const TG_ORIGIN = 'https://t.me';
  const TG_PATH = '/loxmoghot';
  const TG_BASE = `${TG_ORIGIN}${TG_PATH}`;
  const MAX_NOTE_LENGTH = 1000;
  const MAX_TELEGRAM_TEXT_LENGTH = 4096;

  const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const rub = (n) => `${Math.round(n).toLocaleString('ru-RU')} ₽`;

  const sanitizeNote = (raw, maxLength = MAX_NOTE_LENGTH) => {
    if (typeof raw !== 'string') return '';
    return raw
      .replace(/\r\n?/g, '\n')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      .slice(0, maxLength);
  };

  const buildTelegramUrl = (lines) => {
    const u = new URL(TG_PATH, TG_ORIGIN);
    if (Array.isArray(lines) && lines.length) {
      u.searchParams.set('text', lines.join('\n'));
    }
    return u.toString();
  };

  const parseTrustedTelegramHref = (rawHref) => {
    if (typeof rawHref !== 'string' || !rawHref) return { safeHref: TG_BASE, payload: '' };
    try {
      const parsed = new URL(rawHref);
      const trusted =
        parsed.protocol === 'https:' &&
        parsed.hostname === 't.me' &&
        parsed.pathname === TG_PATH &&
        !parsed.username &&
        !parsed.password &&
        !parsed.port;
      if (!trusted) return { safeHref: TG_BASE, payload: '' };
      const payload = sanitizeNote(parsed.searchParams.get('text') || '', MAX_TELEGRAM_TEXT_LENGTH);
      const safe = new URL(TG_PATH, TG_ORIGIN);
      if (payload) safe.searchParams.set('text', payload);
      return { safeHref: safe.toString(), payload };
    } catch {
      return { safeHref: TG_BASE, payload: '' };
    }
  };

  const copyToClipboard = async (text) => {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {}
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.className = 'sr-only';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  };

  const toastEl = document.getElementById('toast');
  let toastTimer = 0;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2300);
  }

  async function copyWithFeedback(text, okMsg) {
    const ok = await copyToClipboard(text);
    if (ok) {
      showToast(okMsg);
    } else {
      showToast('Не удалось скопировать');
    }
  }

  function createRangeTweener(priceEl, daysEl) {
    let cur = null;
    let raf = 0;
    const fmtPrice = (a, b) => {
      const ra = Math.round(a / 100) * 100;
      const rb = Math.round(b / 100) * 100;
      return `${ra.toLocaleString('ru-RU')} – ${rb.toLocaleString('ru-RU')} ₽`;
    };
    const fmtDays = (a, b) => `Срок: ${Math.max(1, Math.round(a))} – ${Math.max(2, Math.round(b))} дн.`;
    return {
      to(target, instant = false) {
        cancelAnimationFrame(raf);
        if (instant || !cur || reduceMotion.matches) {
          cur = { ...target };
          priceEl.textContent = `${Math.round(target.minP).toLocaleString('ru-RU')} – ${Math.round(target.maxP).toLocaleString('ru-RU')} ₽`;
          daysEl.textContent = fmtDays(target.minD, target.maxD);
          return;
        }
        const from = { ...cur };
        const start = performance.now();
        const dur = 160;
        const step = (now) => {
          const t = Math.min(1, (now - start) / dur);
          const e = 1 - Math.pow(1 - t, 3);
          cur = {
            minP: from.minP + (target.minP - from.minP) * e,
            maxP: from.maxP + (target.maxP - from.maxP) * e,
            minD: from.minD + (target.minD - from.minD) * e,
            maxD: from.maxD + (target.maxD - from.maxD) * e
          };
          if (t < 1) {
            priceEl.textContent = fmtPrice(cur.minP, cur.maxP);
            daysEl.textContent = fmtDays(cur.minD, cur.maxD);
            raf = requestAnimationFrame(step);
          } else {
            cur = { ...target };
            priceEl.textContent = `${Math.round(target.minP).toLocaleString('ru-RU')} – ${Math.round(target.maxP).toLocaleString('ru-RU')} ₽`;
            daysEl.textContent = fmtDays(target.minD, target.maxD);
          }
        };
        raf = requestAnimationFrame(step);
      },
      cancel() {
        cancelAnimationFrame(raf);
      }
    };
  }

  const CALC = {
    web: {
      name: 'Сайт / веб-сервис',
      step2Sub: 'Выберите тип сайта и нужные функции, смета обновится сразу',
      subtypes: [
        { key: 'web-landing', name: 'Лендинг', price: 7000, min: 3, max: 4, desc: 'Одностраничный сайт для презентации товара, услуги или мероприятия.', features: ['До 6–8 блоков под ваш контент', 'Форма заявки с уведомлением в Telegram', 'Адаптация под телефоны и планшеты', 'Базовая SEO-настройка'] },
        { key: 'web-shop', name: 'Каталог / магазин', price: 11000, min: 5, max: 7, desc: 'Многостраничный сайт или интернет-магазин с каталогом и фильтрами.', features: ['Каталог позиций с поиском и фильтрами', 'Корзина и оформление заказа', 'Админ-панель для товаров и заявок', 'Уведомления о заказах в Telegram'] },
        { key: 'web-service', name: 'Веб-сервис / ЛК', price: 15000, min: 7, max: 10, desc: 'Веб-сервис с регистрацией, ролями и личным кабинетом.', features: ['Авторизация и личный кабинет', 'База данных заявок, статусов и оплат', 'Связка с Telegram-ботом и API', 'Панель управления со статистикой'] },
        { key: 'web-calc', name: 'Сайт с расчётом цены', price: 19900, min: 5, max: 8, desc: 'Лендинг с расчётом стоимости по вашему прайсу.', features: ['До 6 блоков', 'Один калькулятор до 10 параметров', 'Смета и заявка в Telegram', 'Адаптация под смартфоны'] }
      ],
      options: [
        { key: 'web-admin', name: 'Админка и база данных', price: 3500, days: 1, desc: 'Управление страницами, товарами и заявками' },
        { key: 'web-pay', name: 'Приём онлайн-оплаты', price: 3500, days: 1, desc: 'Оплата картой или СБП с фиксацией статуса' },
        { key: 'web-tg', name: 'Уведомления в Telegram', price: 1500, days: 0, desc: 'Пересылка всех форм и заказов вам в чат' },
        { key: 'web-deploy', name: 'Настройка хостинга и SSL', price: 2000, days: 1, desc: 'Настройка нового хостинга, DNS и HTTPS' }
      ]
    },
    bot: {
      name: 'Telegram-бот',
      step2Sub: 'Выберите формат бота и нужные функции, смета обновится сразу',
      subtypes: [
        { key: 'bot-lead', name: 'Бот для заявок', price: 3500, min: 2, max: 3, desc: 'Бот-визитка, анкета для заявок или сбор контактов.', features: ['Меню с кнопками и переходами', 'Пересылка заявок вам в Telegram', 'Ответы на частые вопросы и прайс', 'Запуск на подготовленном сервере'] },
        { key: 'bot-shop', name: 'Бот-магазин', price: 6500, min: 3, max: 5, desc: 'Продажа товаров или цифровых услуг прямо внутри Telegram.', features: ['Каталог с фото, описанием и ценами', 'Корзина и оформление заказа', 'Ручное подтверждение заказа продавцом', 'Уведомления о заказах и остатках'] },
        { key: 'bot-webapp', name: 'Бот + панель / Mini App', price: 10000, min: 5, max: 8, desc: 'Сложный бот с базой данных, веб-панелью или встроенным Mini App.', features: ['База пользователей и истории заказов', 'Веб-админка и статистика', 'Промокоды и скидки', 'Интеграция с CRM, таблицами или сайтом'] },
        { key: 'bot-booking', name: 'Бот для записи', price: 14900, min: 5, max: 7, desc: 'Запись на услуги и мероприятия в Telegram.', features: ['Одно расписание', 'Бронь и отмена', 'Напоминание о записи', 'Список участников для организатора'] },
        { key: 'bot-support', name: 'Бот поддержки', price: 9900, min: 4, max: 6, desc: 'Обращения клиентов в одном чате команды.', features: ['Приём вопросов', 'Номер обращения', 'Ответ из чата команды', 'Закрытие обращения'] }
      ],
      options: [
        { key: 'bot-pay', name: 'Приём оплат (карты / крипта)', price: 3500, days: 1, desc: 'Оплата и автовыдача товара после подтверждения' },
        { key: 'bot-admin', name: 'Веб-админка / таблицы', price: 3000, days: 2, desc: 'Управление каталогом и выгрузка в Google Sheets' },
        { key: 'bot-ref', name: 'Рассылки и рефералка', price: 2500, days: 1, desc: 'Сегментированные рассылки, бонусы и приглашения' },
        { key: 'bot-server', name: 'Подготовка нового VPS', price: 2000, days: 1, desc: 'Настройка окружения, автоперезапуска и резервных копий' }
      ]
    },
    desktop: {
      name: 'Программа для Windows',
      step2Sub: 'Выберите тип программы и нужные функции, смета обновится сразу',
      subtypes: [
        { key: 'desk-parser', name: 'Парсер в Excel / CSV', price: 5000, min: 3, max: 4, desc: 'Сбор данных с нужных сайтов и выгрузка в аккуратную таблицу.', features: ['Парсинг нужных полей и категорий', 'Экспорт в Excel (.xlsx) или CSV', 'Конфиг с настройками и фильтрами', 'Запуск в один клик'] },
        { key: 'desk-auto', name: 'Автоматизация', price: 6500, min: 4, max: 6, desc: 'Автоматизация рутинных действий в браузере, формах и кабинетах.', features: ['Многопоточная обработка очередей', 'HTTP/SOCKS5-прокси и паузы', 'Повторные попытки при сбоях', 'Подробный лог и отчёт прогона'] },
        { key: 'desk-gui', name: 'Утилита с окном (GUI)', price: 8500, min: 5, max: 7, desc: 'Полноценное приложение для Windows с кнопками и прогресс-баром.', features: ['Окно управления с прогресс-баром', 'Сохранение профилей и настроек', 'Готовая сборка без установки Python', 'При желании отчёты в Telegram'] },
        { key: 'desk-excel', name: 'Сверка прайсов', price: 9900, min: 3, max: 5, desc: 'Сравнение двух таблиц Excel по артикулу.', features: ['Два согласованных шаблона XLSX', 'Поиск новых и удалённых позиций', 'Отчёт об изменениях цен', 'Окно выбора файлов для Windows'] },
        { key: 'desk-docs', name: 'Генератор документов', price: 9900, min: 4, max: 6, desc: 'Заполнение шаблона из таблицы.', features: ['Один шаблон DOCX', 'Загрузка XLSX', 'Документ на каждую строку', 'Проверка обязательных полей'] }
      ],
      options: [
        { key: 'desk-xlsx', name: 'Форматированный Excel', price: 2000, days: 1, desc: 'Чистые листы с фильтрами и шириной колонок' },
        { key: 'desk-proxy', name: 'Потоки и прокси', price: 3000, days: 1, desc: 'Многопоточность и ротация HTTP/SOCKS5-прокси' },
        { key: 'desk-gui', name: 'Окно управления (GUI)', price: 3500, days: 2, desc: 'Интерфейс для Windows с прогресс-баром и настройками' },
        { key: 'desk-logs', name: 'Логи и расписание', price: 1500, days: 0, desc: 'Журнал работы, конфиг и автозапуск по таймеру' }
      ]
    },
    custom: {
      name: 'Доработка проекта',
      step2Sub: 'Выберите задачу и дополнительные работы по проверке или ускорению',
      subtypes: [
        { key: 'cust-bugs', name: 'Исправление багов', price: 2500, min: 1, max: 2, desc: 'Точечная диагностика и быстрое устранение сбоев.', features: ['Исправление 1–3 критичных ошибок', 'Правки логики, форм и вёрстки', 'Контрольная проверка после деплоя', 'Резервная копия перед правками'] },
        { key: 'cust-speed', name: 'Ускорение работы', price: 4000, min: 2, max: 3, desc: 'Оптимизация скорости сайта, бота или базы данных.', features: ['Профилирование запросов и скриптов', 'SQL-индексы и кэширование', 'Устранение падений под нагрузкой', 'Отчёт о приросте скорости'] },
        { key: 'cust-api', name: 'Новый модуль / API', price: 5000, min: 2, max: 4, desc: 'Расширение проекта новыми функциями и интеграциями.', features: ['Интеграция оплат, CRM или Telegram', 'Новые команды, экраны или отчёты', 'Настройка окружения на сервере', 'Передача чистого diff-а'] }
      ],
      options: [
        { key: 'cust-audit', name: 'Аудит кода и уязвимостей', price: 2000, days: 1, desc: 'Проверка безопасности и логических ошибок' },
        { key: 'cust-opt', name: 'Оптимизация БД', price: 2500, days: 1, desc: 'Индексы, кэширование и ускорение отклика' },
        { key: 'cust-api', name: 'Интеграция API / оплаты', price: 3000, days: 1, desc: 'Связка с CRM, платёжками или Telegram' },
        { key: 'cust-move', name: 'Перенос на сервер', price: 2000, days: 1, desc: 'Миграция файлов, базы и SSL без простоя' }
      ]
    }
  };

  const SERVICES = {
    web: {
      badge: 'Веб-сервис · от 3 дней',
      title: 'Сайты и веб-сервисы',
      desc: 'Делаю быстрые сайты, магазины и личные кабинеты, которые одинаково аккуратно работают на телефонах и компьютерах.',
      metric: '10 дней',
      task: 'Сделать понятный кабинет, где клиенты выбирают тариф, видят историю заявок и оплачивают доступ онлайн.',
      result: 'Быстрый интерфейс на телефоне и ПК, автоматическое обновление статусов и уведомления в Telegram.',
      deliverables: ['Аккуратная работа на телефонах, планшетах и ПК', 'Удобная админка для текстов, товаров и заявок', 'Формы заявок, уведомления и онлайн-оплата', 'Запуск на домене и 30 дней поддержки'],
      stack: 'HTML5 / CSS3 · Vanilla JS · Python / FastAPI · SQLite / PostgreSQL · Nginx + SSL',
      steps: ['Фиксирую структуру экранов, сценарии заявок и набор модулей до старта кода.', 'Верстаю адаптивный интерфейс вручную, без тяжёлых конструкторов и лишних скриптов.', 'Подключаю бэкенд на FastAPI, базу данных, формы и платежи; проверяю на мобильных.', 'Настраиваю домен, HTTPS-сертификат, передаю исходники и остаюсь на связи 30 дней.']
    },
    bot: {
      badge: 'Telegram-бот · от 2 дней',
      title: 'Telegram-боты',
      desc: 'Делаю ботов для продаж, автовыдачи товаров, приёма заявок и автоматизации работы с клиентами 24/7.',
      metric: '2 сек',
      task: 'Принимать оплату круглосуточно и сразу выдавать клиентам заказы без участия человека.',
      result: 'Покупатель оплачивает картой или криптой и получает заказ за пару секунд, а статистика видна в админке.',
      deliverables: ['Удобное меню с кнопками и быстрый отклик', 'Приём оплат и выгрузка заказов в БД или CRM', 'Рассылки и встроенная панель администратора', 'Запуск на VPS 24/7 и 30 дней гарантии'],
      stack: 'Python 3.12 · aiogram 3 · SQLite / PostgreSQL · Telegram Mini Apps · VPS',
      steps: ['Продумываю карту команд, кнопок и сценариев, чтобы пользователь не путался в меню.', 'Пишу асинхронную логику на Python + aiogram 3 с защитой от дублей и сбоев сети.', 'Подключаю SQLite/PostgreSQL, оплату и админку; тестирую на реальном боте.', 'Ставлю бота на VPS под systemd-контроль, настраиваю бэкапы и передаю исходники.']
    },
    desktop: {
      badge: 'Windows · от 3 дней',
      title: 'Программы для Windows',
      desc: 'Пишу десктопные утилиты под Windows для сбора данных с сайтов, многопоточной автоматизации и выгрузки отчётов.',
      metric: '15 000+',
      task: 'Регулярно проверять цены по тысячам карточек с нескольких площадок и сводить их в чистую таблицу.',
      result: 'Утилита под Windows собирает 15 000+ позиций за один прогон и сразу сохраняет готовый файл .xlsx.',
      deliverables: ['Готовое приложение без настройки Python', 'Многопоточность и ротация прокси', 'Чистая выгрузка в Excel (.xlsx) или CSV', 'Понятное окно управления с прогресс-баром и логами'],
      stack: 'Python 3.12 · HTTPX / Asyncio · Playwright · openpyxl (.xlsx) · PyInstaller',
      steps: ['Разбираю структуру целевых сайтов и подбираю быстрый способ сбора.', 'Реализую многопоточную обработку, прокси-пул и обработку ошибок.', 'Настраиваю оформление отчётов в Excel (.xlsx) или графическое окно.', 'Собираю готовое приложение, тестирую на чистой Windows и передаю исходники.']
    },
    custom: {
      badge: 'Доработка · от 1 дня',
      title: 'Доработка и ремонт проектов',
      desc: 'Разберусь в готовом сайте, боте или программе: найду причину ошибок, ускорю работу и добавлю нужные модули.',
      metric: '3.5×',
      task: 'Проект тормозил, падал при всплеске посетителей и терял часть заявок.',
      result: 'Найдены и исправлены узкие места в запросах к БД и скриптах: загрузка страниц ускорилась в 3.5 раза.',
      deliverables: ['Быстрый поиск и исправление ошибок в коде', 'Ускорение загрузки страниц и запросов к БД', 'Новые разделы, интеграции с API и оплата', 'Перенос на новый сервер без потери данных'],
      stack: 'Python / FastAPI / aiogram · HTML / CSS / JS · SQLite / PostgreSQL · Linux VPS',
      steps: ['Изучаю код и логи ошибок, воспроизвожу проблему локально перед правками.', 'Озвучиваю точную причину сбоя, план исправлений и фиксированную стоимость.', 'Вношу изменения с резервной копией рабочей базы и файлов.', 'Проверяю стабильность под нагрузкой и передаю понятный отчёт.']
    }
  };

  const PROJECTS = {
    ramiksgame: {
      badge: 'Реальный проект',
      live: true,
      title: 'Telegram-бот @RamiksGame',
      summary: 'Бот записи на настольные игры, кинопоказы и мероприятия с бронированием столов, кабинетом ведущего и встроенной админ-панелью.',
      task: 'Автоматизировать запись гостей на игры и бронь столов, распределение смен между ведущими в общем чате и управление расписанием без ручной переписки.',
      arch: 'Асинхронное ядро на Python 3.12 + aiogram 3 и aiosqlite, фоновый планировщик APScheduler, middleware согласия на обработку ПДн, импорт каталога из CSV/JSON и автотесты.',
      stack: 'Python 3.12 · aiogram 3 · aiosqlite · APScheduler · pydantic-settings · systemd',
      list: [
        'Каталог мероприятий с обложками, запись гостей, отмена до дедлайна и бронь столов',
        'Разделение на 3 роли: гость, кабинет ведущего (разбор игр из чата) и админ-панель в боте',
        'Фоновые напоминания игрокам до старта и автопроверка набора минимума участников',
        'Middleware согласия на обработку ПДн, загрузка каталога из CSV/JSON и 4 набора автотестов'
      ],
      extUrl: 'https://t.me/RamiksGame',
      extLabel: 'Открыть @RamiksGame',
      preset: { service: 'bot', subtype: 'bot-webapp', opts: ['bot-server'] }
    },
    'locus-site': {
      badge: 'Реальный проект',
      live: true,
      title: 'Сайт Locus Dev',
      summary: 'Этот сайт: быстрая статика без тяжёлых конструкторов, локальные шрифты и 3-шаговый калькулятор стоимости.',
      task: 'Собрать быстрый и понятный сайт частного разработчика с расчётом стоимости и удобной версией для телефона.',
      arch: 'Чистый HTML5 + CSS3 + Vanilla JS без фреймворков, локальные шрифты и строгий CSP.',
      stack: 'HTML5 · CSS3 · Vanilla JS · Strict CSP',
      list: [
        '3-шаговый калькулятор стоимости с автопересчётом цены и сроков',
        'Подробные разборы услуг и проектов с быстрым переходом в расчёт',
        'Локальные шрифты и быстрая загрузка без сторонних зависимостей',
        'Адаптивная вёрстка под телефоны и строгая защита CSP'
      ],
      extUrl: '',
      extLabel: '',
      preset: { service: 'web', subtype: 'web-calc', opts: ['web-deploy'] }
    },
    'demo-crm': {
      badge: 'Пример решения',
      live: false,
      title: 'Личный кабинет и CRM-панель для бизнеса',
      summary: 'Готовая схема веб-сервиса для приёма заявок, ведения клиентов и контроля статусов заказов.',
      task: 'Заменить разрозненные таблицы единым веб-интерфейсом, где менеджеры ведут заявки по статусам, а владелец видит аналитику и получает уведомления.',
      arch: 'Бэкенд на FastAPI с REST API, база SQLite или PostgreSQL для масштабирования, адаптивный веб-интерфейс и связка с Telegram Bot API.',
      stack: 'FastAPI · SQLite / PostgreSQL · HTML / JS · Telegram Bot API · Nginx',
      list: [
        'Авторизация и разделение прав доступа (администратор / оператор)',
        'Воронка статусов заявок с историей изменений и фильтрами',
        'Мгновенные уведомления в Telegram о новых заявках и оплатах',
        'Экспорт отчётов и автоматическое резервное копирование базы'
      ],
      extUrl: '',
      extLabel: '',
      preset: { service: 'web', subtype: 'web-service', opts: [] }
    },
    'demo-parser': {
      badge: 'Пример решения',
      live: false,
      title: 'Многопоточный парсер цен в Excel',
      summary: 'Программа под Windows для регулярного сбора тысяч товарных позиций без ручного копирования.',
      task: 'Автоматизировать ежедневный мониторинг ассортимента и цен с нескольких сайтов с защитой от блокировок и выгрузкой в чистый отчёт Excel.',
      arch: 'Многопоточный движок на Python + HTTPX / Playwright, ротация HTTP/SOCKS5-прокси, генерация отчёта через openpyxl и сборка автономного приложения под Windows.',
      stack: 'Python 3.12 · Threads / Proxy · Playwright · openpyxl (.xlsx) · PyInstaller',
      list: [
        'Запуск на Windows в один клик без установки Python',
        'Многопоточный сбор 15 000+ позиций с ротацией прокси',
        'Готовый файл .xlsx с колонками, фильтрами и выделением изменений цены',
        'Подробный журнал работы и сохранение настроек между запусками'
      ],
      extUrl: '',
      extLabel: '',
      preset: { service: 'desktop', subtype: 'desk-parser', opts: ['desk-xlsx', 'desk-proxy'] }
    }
  };

  // Smooth height morph + sliding segmented pill helper
  const morphTimers = new WeakMap();
  function morphStage(stageEl, mutateFn, animate = true) {
    if (!stageEl || !animate || reduceMotion.matches) {
      mutateFn();
      if (stageEl) {
        stageEl.style.height = '';
        stageEl.style.overflow = '';
        stageEl.style.transition = '';
      }
      return;
    }
    clearTimeout(morphTimers.get(stageEl));
    const fromH = stageEl.getBoundingClientRect().height;
    stageEl.style.transition = 'none';
    stageEl.style.height = `${fromH}px`;
    stageEl.style.overflow = 'hidden';

    mutateFn();

    stageEl.style.height = 'auto';
    const toH = stageEl.getBoundingClientRect().height;
    if (Math.abs(toH - fromH) < 1) {
      stageEl.style.height = '';
      stageEl.style.overflow = '';
      stageEl.style.transition = '';
      return;
    }
    stageEl.style.height = `${fromH}px`;
    void stageEl.offsetHeight;
    stageEl.style.transition = 'height 160ms cubic-bezier(0.23, 1, 0.32, 1)';
    stageEl.style.height = `${toH}px`;

    const done = () => {
      clearTimeout(morphTimers.get(stageEl));
      stageEl.style.height = '';
      stageEl.style.overflow = '';
      stageEl.style.transition = '';
      stageEl.removeEventListener('transitionend', onEnd);
    };
    const onEnd = (e) => {
      if (e.target === stageEl && e.propertyName === 'height') done();
    };
    stageEl.addEventListener('transitionend', onEnd);
    morphTimers.set(stageEl, setTimeout(done, 190));
  }

  function syncSegThumb(barEl, instant = false) {
    if (!barEl) return;
    const thumb = barEl.querySelector('.seg-thumb');
    const active = barEl.querySelector('.calc-tab.is-active');
    if (!thumb || !active) return;
    const w = active.offsetWidth;
    const h = active.offsetHeight;
    const x = active.offsetLeft;
    const y = active.offsetTop;
    if (!w || !h) return;
    if (instant || reduceMotion.matches) {
      const prev = thumb.style.transition;
      thumb.style.transition = 'none';
      thumb.style.width = `${w}px`;
      thumb.style.height = `${h}px`;
      thumb.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      void thumb.offsetWidth;
      thumb.style.transition = prev;
    } else {
      thumb.style.width = `${w}px`;
      thumb.style.height = `${h}px`;
      thumb.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    }
  }

  // Header, mobile nav, active links
  const headerEl = document.getElementById('site-header');
  const navLinks = Array.from(document.querySelectorAll('.nav a[href^="#"]'));
  const syncHeader = () => {
    const y = window.scrollY;
    if (headerEl) headerEl.classList.toggle('is-scrolled', y > 24);
    if (y < 240) navLinks.forEach((a) => a.classList.remove('is-active'));
  };
  syncHeader();
  window.addEventListener('scroll', syncHeader, { passive: true });

  const burgerBtn = document.getElementById('burger-btn');
  const mobileNav = document.getElementById('mobile-nav');
  if (burgerBtn && mobileNav) {
    burgerBtn.addEventListener('click', () => {
      const open = mobileNav.classList.toggle('is-open');
      burgerBtn.setAttribute('aria-expanded', String(open));
    });
    mobileNav.querySelectorAll('a').forEach((a) => {
      a.addEventListener('click', () => {
        mobileNav.classList.remove('is-open');
        burgerBtn.setAttribute('aria-expanded', 'false');
      });
    });
  }

  if ('IntersectionObserver' in window && navLinks.length) {
    const map = new Map(navLinks.map((a) => [a.getAttribute('href').slice(1), a]));
    const navObs = new IntersectionObserver((entries) => {
      if (window.scrollY < 240) return;
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const active = map.get(entry.target.id);
        if (active) navLinks.forEach((a) => a.classList.toggle('is-active', a === active));
      });
    }, { rootMargin: '-28% 0px -58% 0px', threshold: 0 });
    map.forEach((_, id) => { const s = document.getElementById(id); if (s) navObs.observe(s); });
  }

  // Local previews. No requests or bookings leave this page.
  const routes = [
    ['Туры по Кавказу', 'Авторские маршруты в горах', 'Выбрать тур →'],
    ['Домбай', '5 дней · 12–16 июля', 'Следующий тур →'],
    ['Приэльбрусье', '7 дней · 3–9 августа', 'Все туры →']
  ];
  let routeIndex = 0;
  document.getElementById('route').onclick = (event) => {
    routeIndex = (routeIndex + 1) % routes.length;
    const [title, info, label] = routes[routeIndex];
    document.getElementById('route-title').textContent = title;
    document.getElementById('route-info').textContent = info;
    event.currentTarget.textContent = label;
  };

  const message = document.querySelector('.message');
  const times = document.querySelectorAll('.slots button');
  times.forEach(button => {
    button.setAttribute('aria-pressed', 'false');
    button.onclick = () => {
      const selected = button.getAttribute('aria-pressed') === 'false';
      times.forEach(time => time.setAttribute('aria-pressed', String(selected && time === button)));
      message.firstChild.textContent = selected
        ? `Демо-запись на ${button.textContent}` : 'На какое время записать?';
    };
  });

  const exportBtn = document.getElementById('export-btn');
  exportBtn.onclick = () => {
    const rows = ['Артикул;Цена', ...Array.from({ length: 72 }, (_, i) => `LD-${100 + i};${850 + i * 25}`)];
    const file = new Blob(['\uFEFF', rows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = 'locus-demo.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    showToast('Экспортировано 72 демо-позиции');
  };

  // Calculator
  const state = { step: 1, service: 'web', subtype: 'web-landing', opts: new Set(), mult: 1, daysMult: 1, urgLabel: 'Стандартно (без доплаты)' };
  let currentSummaryText = '';

  const calcStepper = document.getElementById('calc-stepper');
  const calcStepsBar = document.getElementById('calc-steps-bar');
  const calcStage = document.getElementById('calc-panels-stage');
  const stepTabs = Array.from(document.querySelectorAll('.calc-steps .calc-tab'));
  const panels = Array.from(document.querySelectorAll('.calc-panel'));
  const prevBtn = document.getElementById('calc-prev');
  const nextBtn = document.getElementById('calc-next');
  const stepHint = document.getElementById('calc-step-hint');
  const subtypesEl = document.getElementById('calc-subtypes');
  const optionsEl = document.getElementById('calc-options');
  const breakdownEl = document.getElementById('calc-breakdown');
  const sendBtn = document.getElementById('calc-send');
  const noteEl = document.getElementById('calc-note');
  const calcTweener = createRangeTweener(document.getElementById('calc-total'), document.getElementById('calc-days'));

  function setStep(n, animate = true) {
    const nextStep = Math.max(1, Math.min(3, n));
    if (nextStep === state.step && animate) return;
    state.step = nextStep;
    calcStepper.dataset.step = String(state.step);
    stepTabs.forEach((b) => {
      const active = Number(b.dataset.step) === state.step;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', String(active));
    });
    syncSegThumb(calcStepsBar, !animate);
    morphStage(calcStage, () => {
      panels.forEach((p) => {
        const match = Number(p.dataset.panel) === state.step;
        p.hidden = !match;
        p.classList.remove('is-entering');
        if (match && animate) {
          void p.offsetWidth;
          p.classList.add('is-entering');
        }
      });
    }, animate);
    prevBtn.disabled = state.step === 1;
    nextBtn.hidden = state.step === 3;
    stepHint.textContent = `Шаг ${state.step} из 3`;
  }

  // Exclude features already priced into the selected package.
  const bundled = {
    'web-landing': ['web-tg'], 'web-calc': ['web-tg'],
    'web-shop': ['web-admin', 'web-tg'], 'web-service': ['web-admin', 'web-tg'],
    'bot-webapp': ['bot-admin'], 'desk-auto': ['desk-proxy'],
    'desk-gui': ['desk-gui'], 'desk-excel': ['desk-gui'],
    'cust-api': ['cust-api'], 'cust-speed': ['cust-opt']
  };
  const plans = [
    { name: 'Без обслуживания', price: 0, desc: 'В течение 30 дней исправляю ошибки в согласованных функциях бесплатно.' },
    { name: 'Базовый', price: 1490, desc: 'Раз в месяц проверяю работу проекта и наличие резервных копий.' },
    { name: 'Стандарт', price: 3990, desc: 'Базовая проверка и до 2 часов доработок в месяц.' },
    { name: 'Расширенный', price: 7990, desc: 'Базовая проверка, приоритетная связь и до 5 часов доработок в месяц.' }
  ];
  const maintenance = document.getElementById('maintenance');
  for (const [index, plan] of plans.entries()) {
    const choice = document.createElement('label');
    choice.className = 'subtype-btn plan-choice';
    choice.innerHTML = `<input type="radio" name="maintenance" value="${index}" ${index === 0 ? 'checked' : ''}>
      <span class="subtype-btn__name">${plan.price ? plan.name : 'Без подписки'}</span>
      <span class="subtype-btn__meta">${plan.price ? rub(plan.price) + '/мес.' : 'Без доплаты'}</span>`;
    maintenance.append(choice);
    if (!plan.price) continue;
    const row = document.createElement('article');
    row.className = 'template-row';
    row.innerHTML = `<div><h3 class="template-row__title">${plan.name}</h3>
      <p class="template-row__desc">${plan.desc}</p></div>
      <strong>${rub(plan.price)}/мес.</strong>
      <a class="link-action" href="https://t.me/loxmoghot">Обсудить тариф ›</a>`;
    row.querySelector('a').href = buildTelegramUrl(['Здравствуйте! Интересует обслуживание проекта.', plan.name + ' · ' + rub(plan.price) + '/мес.', plan.desc]);
    document.getElementById('support-plans').append(row);
  }
  maintenance.onchange = () => updateCalc(true);

  function renderStep2() {
    const cfg = CALC[state.service];
    document.getElementById('calc-step2-sub').textContent = cfg.step2Sub;
    subtypesEl.innerHTML = cfg.subtypes.map((s) => `
      <button type="button" class="subtype-btn ${s.key === state.subtype ? 'is-selected' : ''}" data-st="${s.key}" role="radio" aria-checked="${s.key === state.subtype}">
        <span class="subtype-btn__name">${s.name}</span>
        <span class="subtype-btn__meta">${rub(s.price)} · ${s.min}–${s.max} дн.</span>
      </button>
    `).join('');
    subtypesEl.querySelectorAll('.subtype-btn').forEach((btn) => {
      btn.onclick = () => { state.subtype = btn.dataset.st; renderStep2(); updateCalc(false); };
    });

    const selected = cfg.subtypes.find(s => s.key === state.subtype);
    document.getElementById('calc-included').textContent = 'В цене — ' + selected.features.join(', ') + '. Запуск на подготовленной площадке включён. Хостинг и платные сервисы отдельно.';
    const included = bundled[state.subtype] || [];
    included.forEach(key => state.opts.delete(key));
    optionsEl.innerHTML = cfg.options.filter(o => !included.includes(o.key)).map((o) => {
      const checked = state.opts.has(o.key);
      return `
        <label class="opt-card ${checked ? 'is-checked' : ''}">
          <input type="checkbox" ${checked ? 'checked' : ''} data-opt="${o.key}" />
          <span class="opt-card__top">
            <span>${o.name}</span>
            <span class="opt-card__price">+${rub(o.price)}</span>
          </span>
          <span class="opt-card__desc">${o.desc}</span>
        </label>
      `;
    }).join('');
    optionsEl.querySelectorAll('input').forEach((inp) => {
      inp.onchange = () => {
        if (inp.checked) state.opts.add(inp.dataset.opt);
        else state.opts.delete(inp.dataset.opt);
        inp.closest('.opt-card').classList.toggle('is-checked', inp.checked);
        updateCalc(false);
      };
    });
  }

  function updateCalc(instant = false) {
    const cfg = CALC[state.service];
    const st = cfg.subtypes.find((x) => x.key === state.subtype) || cfg.subtypes[0];
    let addPrice = 0;
    let addDays = 0;
    const rows = [[`${cfg.name} · ${st.name}`, rub(st.price)]];
    const names = [];
    cfg.options.forEach((o) => {
      if (!state.opts.has(o.key) || bundled[st.key]?.includes(o.key)) return;
      addPrice += o.price;
      addDays += o.days;
      names.push(o.name);
      rows.push([o.name, `+${rub(o.price)}`]);
    });
    if (state.mult > 1) rows.push([`Срочность (${state.urgLabel})`, `×${state.mult}`]);

    const minP = (st.price + addPrice) * state.mult;
    const maxP = Math.ceil((minP * 1.25) / 500) * 500;
    const minD = Math.max(1, Math.round((st.min + addDays) * state.daysMult));
    const maxD = Math.max(minD + 1, Math.ceil((st.max + addDays * 1.2) * state.daysMult));

    calcTweener.to({ minP, maxP, minD, maxD }, instant);
    breakdownEl.innerHTML = rows.map(([k, v]) => `<li><span>${k}</span><span>${v}</span></li>`).join('');

    const note = sanitizeNote(noteEl ? noteEl.value : '');
    const priceRangeTxt = `${Math.round(minP).toLocaleString('ru-RU')} – ${maxP.toLocaleString('ru-RU')} ₽`;
    const lines = [
      'Здравствуйте! Хочу обсудить заказ:',
      `• Направление: ${cfg.name}`,
      `• Формат: ${st.name}`,
      `• Модули: ${names.length ? names.join(', ') : 'базовый состав'}`,
      `• Срочность: ${state.urgLabel}`,
      `• Ориентир: ${priceRangeTxt} (${minD}–${maxD} дн.)`
    ];
    const plan = plans[maintenance.querySelector('input:checked').value];
    document.getElementById('plan-details').textContent = plan.desc;
    const monthly = document.getElementById('monthly');
    monthly.hidden = !plan.price;
    monthly.textContent = plan.price ? `Отдельно после 30 дней — ${plan.name}, ${rub(plan.price)}/мес.` : '';
    if (plan.price) lines.push('• ' + monthly.textContent);
    if (note) lines.push(`• Описание: ${note}`);
    currentSummaryText = lines.join('\n');
    sendBtn.href = buildTelegramUrl(lines);
  }

  function jumpToCalc(serviceKey, subtypeKey, optList, noteText) {
    state.service = hasOwn(CALC, serviceKey) ? serviceKey : 'web';
    state.subtype = subtypeKey || CALC[state.service].subtypes[0].key;
    state.opts = new Set(optList || []);
    if (noteText && noteEl) {
      noteEl.value = sanitizeNote(noteText);
      noteEl.style.height = 'auto';
      noteEl.style.height = `${Math.min(noteEl.scrollHeight, 220)}px`;
    }
    document.querySelectorAll('#calc-service .choice-tile').forEach((b) => {
      const match = b.dataset.key === state.service;
      b.classList.toggle('is-selected', match);
      b.setAttribute('aria-pressed', String(match));
    });
    renderStep2();
    updateCalc(false);
    setStep(2, true);
    document.getElementById('calculator').scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  }

  document.querySelectorAll('#calc-service .choice-tile').forEach((btn) => {
    btn.onclick = () => {
      state.service = btn.dataset.key;
      state.subtype = CALC[state.service].subtypes[0].key;
      state.opts.clear();
      document.querySelectorAll('#calc-service .choice-tile').forEach((b) => {
        const match = b === btn;
        b.classList.toggle('is-selected', match);
        b.setAttribute('aria-pressed', String(match));
      });
      renderStep2();
      updateCalc(false);
    };
  });

  document.querySelectorAll('#calc-urgency .subtype-btn').forEach((btn) => {
    btn.onclick = () => {
      state.mult = Number(btn.dataset.mult);
      state.daysMult = Number(btn.dataset.days);
      state.urgLabel = btn.dataset.label;
      document.querySelectorAll('#calc-urgency .subtype-btn').forEach((b) => {
        const match = b === btn;
        b.classList.toggle('is-selected', match);
        b.setAttribute('aria-pressed', String(match));
      });
      updateCalc(false);
    };
  });

  stepTabs.forEach((b) => { b.onclick = () => setStep(Number(b.dataset.step)); });
  prevBtn.onclick = () => setStep(state.step - 1);
  nextBtn.onclick = () => setStep(state.step + 1);
  if (noteEl) {
    noteEl.oninput = () => {
      noteEl.style.height = 'auto';
      noteEl.style.height = `${Math.min(noteEl.scrollHeight, 220)}px`;
      updateCalc(true);
    };
  }
  document.getElementById('calc-copy').onclick = () => copyWithFeedback(currentSummaryText, 'Смета скопирована');

  renderStep2();
  updateCalc(true);
  requestAnimationFrame(() => syncSegThumb(calcStepsBar, true));
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => syncSegThumb(calcStepsBar, true)).catch(() => {});
  }

  // Process live counter + progress bar
  // Local examples use the same pricing data as the calculator.
  const demos = [
    { title: 'Locus Booking', subtitle: 'Запись', service: 'bot', key: 'bot-booking' },
    { title: 'Locus Excel', subtitle: 'Прайсы', service: 'desktop', key: 'desk-excel' },
    { title: 'Locus Shop', subtitle: 'Магазин', service: 'bot', key: 'bot-shop', opts: ['bot-pay'] }
  ];
  const demoList = document.getElementById('demo-list');
  const demoScreen = document.getElementById('demo-screen');
  let activeDemo = demos[0];
  const demoState = { slot: '18:00', booked: false, count: 1, checkout: false, changed: false };
  const demoIcons = [
    '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5 3 3 5-5"/>',
    '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M10 10v10"/>',
    '<path d="M5 7h14l2 14H3L5 7Zm4 2V6a3 3 0 0 1 6 0v3"/>'
  ];
  const demoArt = document.getElementById('demo-art');
  function illustration(index) {
    const gradients = [
      ['#fefeff','#dce6e6'],['#e3eff0','#a0b8bc'],['#bbcfd0','#709699'],
      ['#64bbae','#087267'],['#319e92','#06584e'],['#14746b','#08433e'],
      ['#66ddae','#109168'],['#7abeb2','#115c53']
    ].map(([a,b],i) => `<linearGradient id="demo-g${i}" x2=".35" y2="1">
      <stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`).join('');
    function die(x,y,scale,rotation,blue) {
      const pip = (list,transform) => `<g transform="${transform}" fill="${blue ? '#fff' : '#145f56'}">
        ${list.map(([u,v])=>`<circle cx="${u}" cy="${v}" r="8.5"/>`).join('')}</g>`;
      const base = blue ? 3 : 0;
      return `<g transform="translate(${x} ${y}) rotate(${rotation}) scale(${scale})" stroke-linejoin="round">
        <path fill="url(#demo-g${base+2})" d="M0-94 Q8-94 15-90L89-53Q100-47 100-36V36Q100 48 90 53L12 92Q0 98-12 92L-90 53Q-100 48-100 36V-36Q-100-47-89-53L-15-90Q-8-94 0-94"/>
        <path fill="url(#demo-g${base+1})" d="M-100-36Q-100-47-89-53L0-8V95Q-6 95-12 92L-90 53Q-100 48-100 36Z"/>
        <path fill="url(#demo-g${base})" d="M-89-53L-15-90Q0-98 15-90L89-53Q102-46 89-39L12 0Q0 6-12 0L-89-39Q-102-46-89-53"/>
        <path d="M-94-41L-12 0Q0 6 12 0L94-41M0 4V88" stroke="#fff" opacity=".38" stroke-width="2" fill="none"/>
        ${pip(blue?[[0,0]]:[[-25,-25],[25,25],[0,0],[-25,25],[25,-25]],'matrix(1 .5 -1 .5 0 -46)')}
        ${pip(blue?[[-24,-24],[24,24]]:[[-24,-24],[0,0],[24,24]],'matrix(1 .5 0 .92 -50 24)')}
        ${pip(blue?[[-24,-24],[24,24],[-24,24],[24,-24]]:[[0,0]],'matrix(1 -.5 0 .92 50 24)')}
      </g>`;
    }
    const subjects = [
      die(238,115,.78,13,false)+die(131,171,.89,-12,true),
      `<g transform="rotate(10 220 130)"><rect x="128" y="35" rx="15" width="158" height="195" fill="#87d6b2"/></g>
      <g transform="rotate(-9 178 140)"><rect x="80" y="36" width="185" height="212" rx="17" fill="white"/>
      <rect x="98" y="58" width="149" height="33" rx="5" fill="url(#demo-g6)"/>
      <path d="M98 110h149m-149 28h149m-149 28h149m-149 28h149m-149 28h149M144 98v124m53-124v124" stroke="#d4eae3" stroke-width="4"/>
      <rect x="147" y="141" width="47" height="22" fill="#7edbb6"/></g>
      <rect x="194" y="142" width="107" height="83" rx="16" fill="url(#demo-g6)"/>
      <path d="M217 198l18-20 15 9 25-24m-15 0h15v15" fill="none" stroke="white" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>`,
      `<g transform="rotate(-9 180 140)"><path d="M140 112V74a44 44 0 1 1 88 0v38" fill="none" stroke="#09594e" stroke-width="13"/>
      <path d="M95 81h177l19 145-32 19H82Z" fill="#064a41"/>
      <path d="M95 81h154l10 164H82Z" fill="url(#demo-g7)"/>
      <path d="M129 109v12a42 42 0 1 0 84 0v-12" fill="none" stroke="white" stroke-width="10" stroke-linecap="round"/>
      <path d="M218 173l34-12 41 41-42 42-41-41Z" fill="#fff"/><circle cx="230" cy="184" r="6" fill="#12655a"/></g>`
    ];
    return `<svg viewBox="0 0 360 280" aria-hidden="true"><defs>${gradients}</defs>${subjects[index]}</svg>`;
  }
  function renderDemo() {
    const d = demoState;
    const index = demos.indexOf(activeDemo);
    if (demoArt.dataset.index !== String(index)) {
      demoArt.dataset.index = index;
      demoArt.innerHTML = illustration(index);
    }
    const cfg = CALC[activeDemo.service];
    const tier = cfg.subtypes.find(t => t.key === activeDemo.key);
    const extra = cfg.options.filter(o => activeDemo.opts?.includes(o.key));
    const price = extra.reduce((total, o) => total + o.price, tier.price);
    document.getElementById('demo-price').textContent = 'от ' + rub(price);
    const action = (id, label, attrs = '') =>
      `<button type="button" class="demo-action" data-action="${id}" ${attrs}>${label}</button>`;
    const heading = title => `<div class="demo-product">${activeDemo.title}</div><h3>${title}</h3>`;
    if (activeDemo.key === 'bot-booking') {
      const seats = (d.slot === '18:00' ? 3 : 5) - Number(d.booked);
      demoScreen.innerHTML = heading('Вечер настольных игр') + `
        <p role="status">${d.booked ? 'Место за вами. Суббота в ' + d.slot : 'Суббота · Выберите время'}</p>
        <div class="demo-actions">${d.booked ? action('cancel','Отменить запись') :
          ['18:00','20:00'].map(time => action(time,time,`aria-pressed="${d.slot === time}"`)).join('') + action('book','Записаться')}</div>
        <div class="seats"><span aria-hidden="true">${Array.from({length:8},(_,i)=>`<i class="${i<seats?'free':''}"></i>`).join('')}</span>
          <span aria-live="polite">Свободно ${seats} из 8 мест</span></div>`;
    } else if (activeDemo.key === 'desk-excel') {
      const pairs = [['A-101',1200,1350],['B-204',900,900],['C-318',1800,1590],['D-420',null,790]];
      const rows = pairs.filter(([,a,b]) => !d.changed || a !== b);
      demoScreen.innerHTML = heading('Сверка прайсов') + `
        <table aria-label="Изменения цен в рублях"><thead><tr><th>Артикул</th><th>Было</th><th>Стало</th><th>Разница</th></tr></thead>
        <tbody>${rows.map(([sku,a,b]) => `<tr><td>${sku}</td><td>${a ?? '—'}</td><td>${b}</td><td>${a === null ? 'Новый' : (b > a ? '+' : '') + (b-a)}</td></tr>`).join('')}</tbody></table>
        <div class="demo-actions">${action('filter',d.changed ? 'Все позиции' : 'Только изменения')}
        ${action('download','Скачать CSV')}</div>`;
      demoScreen.querySelector('[data-action="download"]').onclick = () => {
        const csv = ['Артикул;Было;Стало;Разница', ...rows.map(([sku,a,b]) => [sku,a,b,a === null ? 'Новый' : b-a].join(';'))].join('\r\n');
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob(['\ufeff',csv], { type:'text/csv;charset=utf-8' }));
        link.download = 'locus-prices.csv';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 5000);
      };
    } else {
      demoScreen.innerHTML = heading('Шаблон планировщика') + `
        <p class="project-card__desc" role="status">${d.checkout ? 'Демо-заказ оформлен. Списаний нет.' : 'Лицензии · 490 ₽ за штуку'}<br>${d.count} шт. · Итого ${rub(490*d.count)}</p>
        <div class="demo-actions">${d.checkout ? action('reset','Начать заново') :
          action('minus','−','aria-label="Уменьшить количество"'+(d.count === 1 ? ' disabled' : '')) +
          action('plus','+','aria-label="Увеличить количество"'+(d.count === 10 ? ' disabled' : '')) +
          action('checkout','Демо-заказ')}</div>
        <p class="template-row__desc">В расчёт разработки включён модуль приёма платежей.</p>`;
    }
  }
  demoScreen.addEventListener('click', event => {
    const key = event.target.closest('[data-action]')?.dataset.action;
    if (!key || key === 'download') return;
    switch (key) {
      case '18:00': case '20:00': demoState.slot = key; break;
      case 'book': demoState.booked = true; break;
      case 'cancel': demoState.booked = false; break;
      case 'filter': demoState.changed = !demoState.changed; break;
      case 'minus': demoState.count--; break;
      case 'plus': demoState.count++; break;
      case 'checkout': demoState.checkout = true; break;
      case 'reset': demoState.count = 1; demoState.checkout = false; break;
    }
    renderDemo();
    const fallback = {book:'cancel',cancel:'book',checkout:'reset',reset:'checkout',plus:'minus',minus:'plus'};
    (demoScreen.querySelector(`[data-action="${key}"]:enabled`) ||
      demoScreen.querySelector(`[data-action="${fallback[key]}"]`))?.focus({preventScroll:true});
  });
  demos.forEach((demo,index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-controls','demo-screen');
    button.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${demoIcons[index]}</svg>${demo.subtitle}`;
    button.setAttribute('aria-pressed', String(demo === activeDemo));
    button.onclick = () => {
      activeDemo = demo;
      for (const other of demoList.children) other.setAttribute('aria-pressed', String(button === other));
      renderDemo();
    };
    demoList.append(button);
  });
  document.getElementById('demo-order').onclick = () => {
    jumpToCalc(activeDemo.service, activeDemo.key, activeDemo.opts || []);
    document.getElementById('calculator').setAttribute('tabindex','-1');
    document.getElementById('calculator').focus({preventScroll:true});
  };
  renderDemo();

  const processItems = Array.from(document.querySelectorAll('#process-stack .process-item'));
  const processNumEl = document.getElementById('process-active-num');
  const processBarEl = document.getElementById('process-progress');
  let activeProcessStep = 1;
  let processHover = false;

  function setProcessStep(step) {
    if (step === activeProcessStep) return;
    const dir = step > activeProcessStep ? 1 : -1;
    activeProcessStep = step;
    processNumEl.textContent = String(step).padStart(2, '0');
    if (!reduceMotion.matches && processNumEl.animate) {
      processNumEl.animate([
        { opacity: 0.25, transform: `translate3d(0, ${dir * 10}px, 0)` },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' }
      ], { duration: 160, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    }
    processBarEl.dataset.activeStep = String(step);
    processItems.forEach((item) => item.classList.toggle('is-active', Number(item.dataset.step) === step));
  }

  processItems.forEach((item) => {
    const s = Number(item.dataset.step);
    item.addEventListener('pointerenter', () => { processHover = true; setProcessStep(s); });
    item.addEventListener('click', () => setProcessStep(s));
    item.addEventListener('focus', () => setProcessStep(s));
  });
  const processStack = document.getElementById('process-stack');
  if (processStack) processStack.addEventListener('pointerleave', () => { processHover = false; });

  window.addEventListener('scroll', () => {
    if (processHover) return;
    const targetY = window.innerHeight * 0.42;
    let best = activeProcessStep;
    let bestDist = Infinity;
    processItems.forEach((item) => {
      const r = item.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) return;
      const dist = Math.abs((r.top + r.height * 0.5) - targetY);
      if (dist < bestDist) { bestDist = dist; best = Number(item.dataset.step); }
    });
    setProcessStep(best);
  }, { passive: true });

  // FAQ accordion
  document.querySelectorAll('.faq-trigger').forEach((btn) => {
    btn.onclick = () => {
      const item = btn.closest('.faq-item');
      const wasOpen = item.classList.contains('is-open');
      document.querySelectorAll('.faq-item').forEach((other) => {
        other.classList.remove('is-open');
        const tr = other.querySelector('.faq-trigger');
        if (tr) tr.setAttribute('aria-expanded', 'false');
      });
      if (!wasOpen) {
        item.classList.add('is-open');
        btn.setAttribute('aria-expanded', 'true');
      }
    };
  });

  // Modals
  const modalService = document.getElementById('modal-service');
  const modalProject = document.getElementById('modal-project');
  const modalTg = document.getElementById('tg-modal');
  const allModals = [modalService, modalProject, modalTg];
  let lastTriggerEl = null;

  function syncLock() {
    const open = allModals.some((m) => m.classList.contains('is-open'));
    document.documentElement.classList.toggle('modal-open', open);
    document.body.classList.toggle('modal-open', open);
  }

  function openBackdrop(el) {
    lastTriggerEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    allModals.forEach((m) => {
      if (m !== el && m.classList.contains('is-open')) {
        m.classList.remove('is-open');
        m.setAttribute('aria-hidden', 'true');
      }
    });
    el.classList.add('is-open');
    el.setAttribute('aria-hidden', 'false');
    syncLock();
    const closeBtn = el.querySelector('[data-modal-close]');
    if (closeBtn) closeBtn.focus({ preventScroll: true });
  }

  function closeBackdrop(el) {
    el.classList.remove('is-open');
    el.setAttribute('aria-hidden', 'true');
    syncLock();
    if (lastTriggerEl && document.contains(lastTriggerEl)) {
      lastTriggerEl.focus({ preventScroll: true });
      lastTriggerEl = null;
    }
  }

  allModals.forEach((m) => {
    m.addEventListener('click', (e) => { if (e.target === m) closeBackdrop(m); });
    m.querySelectorAll('[data-modal-close]').forEach((btn) => btn.addEventListener('click', () => closeBackdrop(m)));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') allModals.forEach((m) => { if (m.classList.contains('is-open')) closeBackdrop(m); });
  });

  // Modal 1: Service
  let modalServiceKey = 'web';
  let modalTierIdx = 0;
  const modalTabsBar = document.getElementById('modal-tabs-bar');
  const modalTabStage = document.getElementById('modal-tab-stage');
  const modalTweener = createRangeTweener(document.getElementById('modal-price'), document.getElementById('modal-days'));

  function setModalTab(tabKey, animate = true) {
    const ov = tabKey === 'overview';
    const ovEl = document.getElementById('mtab-overview');
    const techEl = document.getElementById('mtab-tech');
    if (animate && ((ov && !ovEl.hidden) || (!ov && !techEl.hidden))) return;

    document.querySelectorAll('[data-mtab]').forEach((t) => {
      const match = t.dataset.mtab === tabKey;
      t.classList.toggle('is-active', match);
      t.setAttribute('aria-selected', String(match));
    });
    syncSegThumb(modalTabsBar, !animate);

    morphStage(modalTabStage, () => {
      ovEl.hidden = !ov;
      techEl.hidden = ov;
      const incoming = ov ? ovEl : techEl;
      incoming.classList.remove('is-entering');
      if (animate) {
        void incoming.offsetWidth;
        incoming.classList.add('is-entering');
      }
    }, animate);
  }

  function openServiceModal(key) {
    modalServiceKey = hasOwn(SERVICES, key) ? key : 'web';
    modalTierIdx = 0;
    const s = SERVICES[modalServiceKey];
    const c = CALC[modalServiceKey];

    setModalTab('overview', false);

    document.getElementById('modal-badge').textContent = s.badge;
    document.getElementById('modal-title').textContent = s.title;
    document.getElementById('modal-desc').textContent = s.desc;
    document.getElementById('modal-case-num').textContent = s.metric;
    document.getElementById('modal-case-task').textContent = s.task;
    document.getElementById('modal-case-result').textContent = s.result;
    document.getElementById('modal-deliverables').innerHTML = s.deliverables.map((d) => `<li>${d}</li>`).join('');
    document.getElementById('modal-stack').textContent = s.stack;
    document.getElementById('modal-steps').innerHTML = s.steps.map((st) => `<li>${st}</li>`).join('');

    const tiersEl = document.getElementById('modal-tiers');
    const tierDetailsEl = document.getElementById('tier-details');
    const tierDetailsBox = document.getElementById('tier-details-box');

    function syncTiers(instant) {
      tiersEl.innerHTML = c.subtypes.map((t, idx) => `
        <button type="button" class="modal-tier ${idx === modalTierIdx ? 'is-selected' : ''}" data-idx="${idx}">
          <span class="modal-tier__name">${t.name}</span>
          <span class="modal-tier__price">${rub(t.price)}</span>
          <span class="modal-tier__days">${t.min}–${t.max} дн.</span>
        </button>
      `).join('');
      tiersEl.querySelectorAll('.modal-tier').forEach((b) => {
        b.onclick = () => {
          const nextIdx = Number(b.dataset.idx);
          if (nextIdx === modalTierIdx) return;
          modalTierIdx = nextIdx;
          syncTiers(false);
        };
      });
      const cur = c.subtypes[modalTierIdx];
      morphStage(tierDetailsEl, () => {
        tierDetailsBox.innerHTML = `
          <p>${cur.desc}</p>
          <ul class="tier-details__features">${cur.features.map((f) => `<li>${f}</li>`).join('')}</ul>
        `;
        tierDetailsBox.classList.remove('is-entering');
        if (!instant) {
          void tierDetailsBox.offsetWidth;
          tierDetailsBox.classList.add('is-entering', 'morph-panel');
        }
      }, !instant);
      const maxP = Math.ceil((cur.price * 1.25) / 500) * 500;
      modalTweener.to({ minP: cur.price, maxP, minD: cur.min, maxD: cur.max }, instant);
      const lines = [
        'Здравствуйте! Интересует разработка:',
        `• Направление: ${s.title}`,
        `• Формат: ${cur.name}`,
        `• Ориентир: ${cur.price.toLocaleString('ru-RU')} – ${maxP.toLocaleString('ru-RU')} ₽ (${cur.min}–${cur.max} дн.)`
      ];
      document.getElementById('modal-tg').href = buildTelegramUrl(lines);
    }
    syncTiers(true);
    openBackdrop(modalService);
    requestAnimationFrame(() => syncSegThumb(modalTabsBar, true));
  }

  document.querySelectorAll('[data-mtab]').forEach((tab) => {
    tab.onclick = () => setModalTab(tab.dataset.mtab, true);
  });

  document.getElementById('modal-to-calc').onclick = () => {
    const c = CALC[modalServiceKey];
    closeBackdrop(modalService);
    jumpToCalc(modalServiceKey, c.subtypes[modalTierIdx].key, [], '');
    showToast('Открыл выбранный формат в калькуляторе');
  };

  document.getElementById('modal-copy').onclick = () => {
    const s = SERVICES[modalServiceKey];
    const t = CALC[modalServiceKey].subtypes[modalTierIdx];
    copyWithFeedback(`${s.title} · ${t.name} (${rub(t.price)}, ${t.min}–${t.max} дн.)`, 'Описание скопировано');
  };

  document.querySelectorAll('.service-row').forEach((row) => {
    row.querySelector('.quick-calc').onclick = () => jumpToCalc(row.dataset.service);
    row.addEventListener('click', (e) => {
      if (e.target.closest('button, a')) return;
      openServiceModal(row.dataset.service);
    });
    row.addEventListener('keydown', (e) => {
      if (e.target === row && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        openServiceModal(row.dataset.service);
      }
    });
  });
  document.querySelectorAll('.open-service-modal').forEach((btn) => {
    btn.addEventListener('click', () => openServiceModal(btn.dataset.service));
  });

  // Modal 2: Project Breakdown
  let activeProjectKey = 'ramiksgame';
  function openProjectModal(key) {
    activeProjectKey = hasOwn(PROJECTS, key) ? key : 'ramiksgame';
    const p = PROJECTS[activeProjectKey];
    const badgeEl = document.getElementById('proj-modal-badge');
    badgeEl.textContent = p.badge;
    badgeEl.className = p.live ? 'modal-kicker modal-kicker--live' : 'modal-kicker';
    document.getElementById('proj-modal-title').textContent = p.title;
    document.getElementById('proj-modal-summary').textContent = p.summary;
    document.getElementById('proj-modal-task').textContent = p.task;
    document.getElementById('proj-modal-arch').textContent = p.arch;
    document.getElementById('proj-modal-stack').textContent = p.stack;
    document.getElementById('proj-modal-list').innerHTML = p.list.map((li) => `<li>${li}</li>`).join('');
    const ext = document.getElementById('proj-modal-ext');
    if (p.extUrl) {
      ext.href = p.extUrl;
      ext.textContent = p.extLabel;
      ext.hidden = false;
    } else {
      ext.hidden = true;
    }
    openBackdrop(modalProject);
  }

  document.getElementById('proj-modal-order').onclick = () => {
    const p = PROJECTS[activeProjectKey];
    closeBackdrop(modalProject);
    jumpToCalc(p.preset.service, p.preset.subtype, p.preset.opts, `Ориентир на проект: ${p.title}`);
    showToast('Подобрал подходящий формат в калькуляторе');
  };

  document.querySelectorAll('.project-card[data-project], .template-row[data-project]').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('button, a')) return;
      openProjectModal(card.dataset.project);
    });
    card.addEventListener('keydown', (e) => {
      if (e.target === card && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        openProjectModal(card.dataset.project);
      }
    });
  });
  document.querySelectorAll('.open-project-modal').forEach((btn) => {
    btn.addEventListener('click', () => openProjectModal(btn.dataset.project));
  });

  // Modal 3: Telegram Transition
  let tgCopyValue = '@loxmoghot';
  function openTgModal(href) {
    const { safeHref, payload } = parseTrustedTelegramHref(href);
    document.getElementById('tg-modal-open').href = safeHref;
    const card = document.getElementById('tg-modal-card');
    const prev = document.getElementById('tg-modal-preview');
    const copyBtn = document.getElementById('tg-modal-copy');

    if (payload) {
      document.getElementById('tg-modal-title').textContent = 'Заявка готова к отправке';
      document.getElementById('tg-modal-desc').textContent = 'Текст уже подставится в личный чат со мной (@loxmoghot). Можно проверить или скопировать перед переходом.';
      card.hidden = false;
      prev.textContent = payload;
      tgCopyValue = payload;
      copyBtn.textContent = 'Скопировать заявку';
    } else {
      document.getElementById('tg-modal-title').textContent = 'Связаться в Telegram';
      document.getElementById('tg-modal-desc').textContent = 'Откроется личный чат со мной в Telegram (@loxmoghot). Опишите задачу в двух словах, отвечу в ближайшее время.';
      card.hidden = true;
      prev.textContent = '';
      tgCopyValue = '@loxmoghot';
      copyBtn.textContent = 'Скопировать @loxmoghot';
    }
    openBackdrop(modalTg);
  }

  document.querySelectorAll('a[href^="https://t.me/loxmoghot"]:not([data-tg-direct])').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      openTgModal(link.href);
    });
  });

  document.getElementById('tg-modal-open').onclick = () => closeBackdrop(modalTg);
  document.getElementById('tg-modal-copy').onclick = () => {
    copyWithFeedback(tgCopyValue, tgCopyValue === '@loxmoghot' ? 'Контакт скопирован' : 'Текст заявки скопирован');
  };

  window.addEventListener('resize', () => {
    syncSegThumb(calcStepsBar, true);
    if (modalService.classList.contains('is-open')) syncSegThumb(modalTabsBar, true);
  }, { passive: true });

  window.addEventListener('pagehide', () => {
    calcTweener.cancel();
    modalTweener.cancel();
    clearTimeout(toastTimer);
  }, { passive: true });
})();
