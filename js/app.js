/* ============================================================
   Audiowizard Workspace — оболочка, роутер, роли, PWA
   ============================================================ */
'use strict';

const APP = (() => {

  /* ---------- Роутер ---------- */
  let route = { name:'dash', param:null };
  /* Скелетон НЕ показывается автоматически — только по требованию в тяжёлых/асинхронных
     операциях (showSkeleton). Длительность по умолчанию — для двойного клика по меню */
  const SKELETON_MS = 460;
  /* Города профиля: город задаёт часовой пояс дедлайнов. По умолчанию Москва. */
  const TZ_CITIES = [
    ['Москва','Europe/Moscow',55.7558,37.6173], ['Санкт-Петербург','Europe/Moscow',59.9343,30.3351], ['Калининград','Europe/Kaliningrad',54.7104,20.4522],
    ['Самара','Europe/Samara',53.1959,50.1002], ['Екатеринбург','Asia/Yekaterinburg',56.8389,60.6057], ['Омск','Asia/Omsk',54.9885,73.3242],
    ['Новосибирск','Asia/Novosibirsk',55.0084,82.9357], ['Красноярск','Asia/Krasnoyarsk',56.0153,92.8932], ['Иркутск','Asia/Irkutsk',52.2870,104.3050],
    ['Якутск','Asia/Yakutsk',62.0355,129.6755], ['Владивосток','Asia/Vladivostok',43.1155,131.8855], ['Магадан','Asia/Magadan',59.5638,150.8035],
    ['Петропавловск-Камчатский','Asia/Kamchatka',53.0370,158.6559], ['Минск','Europe/Minsk',53.9006,27.5590], ['Алматы','Asia/Almaty',43.2389,76.8897],
    ['Тбилиси','Asia/Tbilisi',41.7151,44.8271], ['Ереван','Asia/Yerevan',40.1872,44.5152], ['Баку','Asia/Baku',40.4093,49.8671], ['Ташкент','Asia/Tashkent',41.2995,69.2401],
    ['Бишкек','Asia/Bishkek',42.8746,74.5698], ['Дубай','Asia/Dubai',25.2048,55.2708], ['Стамбул','Europe/Istanbul',41.0082,28.9784],
    ['Лондон','Europe/London',51.5074,-0.1278], ['Берлин','Europe/Berlin',52.5200,13.4050], ['Париж','Europe/Paris',48.8566,2.3522],
    ['Нью-Йорк','America/New_York',40.7128,-74.0060], ['Лос-Анджелес','America/Los_Angeles',34.0522,-118.2437]
  ];

  /* Подпись города: UTC-смещение и текущее местное время — чтобы пояс
     выбирали глазами, а не по названию IANA. */
  const tzOptionLabel = (city, zone) => {
    try {
      const now = new Date();
      const parts = new Intl.DateTimeFormat('ru-RU', { timeZone: zone, hour:'2-digit', minute:'2-digit', timeZoneName:'shortOffset' }).formatToParts(now);
      const get = t => (parts.find(p=>p.type===t) || {}).value || '';
      const off = get('timeZoneName').replace('GMT','UTC') || 'UTC';
      return `${city} · ${off} · ${get('hour')}:${get('minute')}`;
    } catch(e){ return `${city} · ${zone}`; }
  };

  /* Ближайший город по координатам: для кнопки «Определить». */
  const nearestTzCity = (lat, lon) => {
    let best = null, bestD = Infinity;
    TZ_CITIES.forEach(([city, tz, clat, clon]) => {
      if (clat == null || clon == null) return;
      const dLat = lat - clat;
      const dLon = (lon - clon) * Math.cos(lat * Math.PI / 180);
      const d = dLat*dLat + dLon*dLon;
      if (d < bestD){ bestD = d; best = [city, tz]; }
    });
    return best;
  };

  /* Эталон NAV для сброса порядка меню */
  const NAV_DEFAULT = [
    { sec:'Рабочее', items:[
      { route:'dash', title:'Дашборд', icon:'home', roles:['admin','top_manager','manager','executor','client'] },
      { route:'orders', title:'Заказы', icon:'orders', roles:['admin','top_manager','manager','executor','client'] },
      { route:'clients', title:'Клиенты', icon:'clients', roles:['admin','top_manager','manager'] },
      { route:'executors', title:'Исполнители', icon:'executors', roles:['admin','top_manager','manager'] },
      { route:'projects', title:'Проекты и папки', icon:'projects', roles:['admin','top_manager','manager','client'] }
    ]},
    { sec:'ИИ-сервисы', items:[
      { route:'ai-transcribe', title:'ИИ-стенограммы', icon:'mic', roles:['admin','top_manager','manager','executor','client'] },
      { route:'ai-texts', title:'ИИ-копирайтинг', icon:'edit', roles:['admin','top_manager','manager','executor','client'] },
      { route:'ai-translate', title:'ИИ-переводы', icon:'globe', roles:['admin','top_manager','manager','executor','client'] }
    ]},
    { sec:'Общение', items:[
      { route:'chats', title:'Чаты', icon:'chats', roles:['admin','top_manager','manager','executor','client'] },
      { route:'tickets', title:'Тикеты', icon:'tickets', roles:['admin','top_manager','manager'] },
      { route:'ideas', title:'Идеи', icon:'bulb', roles:['admin','top_manager','manager','executor','client'] },
      { route:'kanban', title:'Канбан', icon:'kanban', roles:['admin','top_manager','manager','executor'] }
    ]},
    { sec:'Инструменты', items:[
      { route:'tools', title:'Импорт / экспорт', icon:'import', roles:['admin','top_manager','manager'] },
      { route:'niches', title:'Ниши и специализации', icon:'palette', roles:['admin','top_manager','manager'] },
      { route:'audit', title:'Журнал аудита', icon:'terminal', roles:['admin','top_manager','manager'] },
      { route:'settings', title:'Настройки', icon:'settings', roles:['admin','top_manager','manager','executor','client'] }
    ]}
  ];

  let NAV = JSON.parse(JSON.stringify(NAV_DEFAULT));
  window.NAV = NAV; /* доступно для windows.js */
  window.NAV_DEFAULT = NAV_DEFAULT;

  function navFor(user){
    if (!user) return [];
    const hidden = (isProd() && S.settings.hiddenRoutes) || [];
    const custom = prefsFor().navCustomOrder;
    if (custom){
      /* Полностью кастомный порядок (перетаскивание) хранит СНИМОК ролей на момент
         настройки. Берём роли из NAV_DEFAULT по маршруту, иначе после расширения
         прав менеджеры продолжали видеть старое «только admin». */
      const rolesByRoute = new Map();
      NAV_DEFAULT.forEach(s => s.items.forEach(i => rolesByRoute.set(i.route, i.roles)));
      return custom.map(s => ({ sec:s.sec, items:(s.items||[])
        .map(i => ({ ...i, roles: rolesByRoute.get(i.route) || i.roles }))
        .filter(i => i.roles.includes(user.role) && !hidden.includes(i.route)) }))
        .filter(s => s.items && s.items.length);
    }
    return NAV.map(s => ({ sec:s.sec, items:s.items.filter(i=>i.roles.includes(user.role) && !hidden.includes(i.route)) })).filter(s=>s.items.length);
  }

  /* При сильном зуме (pinch/double-tap) снимаем дорогое стекло с активного
     окна: при десятке окон backdrop-filter даёт артефакты и «дёрганый» рендер. */
  function syncPageZoom(){
    const z = !!(window.visualViewport && window.visualViewport.scale > 1.01);
    if (document.body) document.body.classList.toggle('page-zoomed', z);
  }
  if (window.visualViewport){
    window.visualViewport.addEventListener('resize', syncPageZoom, { passive:true });
    window.visualViewport.addEventListener('scroll', syncPageZoom, { passive:true });
  }

  /* Ссылки-переходы внутри окна (например «Все заказы» на дашборде) тоже
     должны открывать раздел в окне, а не менять hash всей страницы. */
  document.addEventListener('click', e => {
    const a = e.target && e.target.closest ? e.target.closest('#windows-layer .aw-win a[href^="#/"]') : null;
    if (!a) return;
    const w = a.closest('.aw-win');
    if (!w || typeof w._switchTo !== 'function') return;
    e.preventDefault(); e.stopPropagation();
    const parts = String(a.getAttribute('href') || '').replace(/^#\//, '').split('/');
    if (parts[0]) w._switchTo(parts[0], parts[1] || null);
  }, true);

  /* Запоминаем, из какого окна начался клик: если кнопка внутри окна
     вызывает go(), раздел должен открыться в этом окне. */
  document.addEventListener('pointerdown', e => {
    const w = e.target && e.target.closest ? e.target.closest('#windows-layer .aw-win') : null;
    window.__navSourceWin = (w && typeof w._switchTo === 'function') ? w : null;
  }, true);

  function go(name, param=null){
    const fromWin = window.__navSourceWin;
    window.__navSourceWin = null;
    if (fromWin && fromWin.isConnected && typeof fromWin._switchTo === 'function' && !String(name).startsWith('err')){
      fromWin._switchTo(name, param);
      return;
    }
    /* мобильный drawer: закрыть при переходе */
    { const sd = document.querySelector('.side'); if (sd && sd.classList.contains('open')){ sd.classList.remove('open'); document.querySelector('.side-scrim')?.remove(); } }
    /* память скролла: позиция запоминается на раздел и восстанавливается */
    const scrollMem = window.__scrollMem || (window.__scrollMem = {});
    if (route.name) scrollMem[route.name] = window.scrollY;
    if (typeof AI !== 'undefined' && AI.stopPlayback) AI.stopPlayback();
    if (user()){
      const allowed = navFor(user()).some(s=>s.items.some(i=>i.route===name)) || name.startsWith('err') || !!(EXTRA_ROUTES[name] && EXTRA_ROUTES[name].includes(user().role));
      if (!allowed){ toast('Раздел недоступен для вашей роли','warn'); name = 'dash'; }
    }
    /* прод: раздел скрыт админом → дашборд */
    if (isProd() && (S.settings.hiddenRoutes||[]).includes(name) && name !== 'dash'){ toast('Раздел скрыт администратором в продакшене','warn'); name = 'dash'; }
    /* Предыдущий маршрут — для отката при двойном клике по меню */
    if (route.name && route.name !== name) window.__prevRoute = { name: route.name, param: route.param };
    route = { name, param, msg: null };
    location.hash = '#/' + name + (param ? '/'+param : '');
    render();
    const dr = $('#app .side'); if (dr && dr.classList.contains('open')){ dr.classList.remove('open'); const sc = $('.side-scrim'); if (sc){ sc.classList.add('closing'); setTimeout(()=>sc.remove(), 320); } }
  }

  /* Цвет системной плашки/адресной строки на телефоне берётся из акцента,
     а не из статичной меты в index.html. */
  let __favBase = null;
  function syncBrandColor(){
    const meta = document.querySelector('meta[name="theme-color"]');
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
    if (meta && accent) meta.setAttribute('content', accent);
    if (!accent) return;
    /* Фавиконка тоже красится акцентом: подставляем SVG как data-URI. */
    const paint = base => {
      const svg = base.replace(/#b49dd6/gi, accent);
      let link = document.querySelector('link[rel="icon"][type="image/svg+xml"]');
      if (!link){
        link = document.createElement('link');
        link.rel = 'icon'; link.type = 'image/svg+xml';
        document.head.appendChild(link);
      }
      link.href = 'data:image/svg+xml,' + encodeURIComponent(svg);
    };
    if (__favBase){ paint(__favBase); return; }
    fetch('icons/favicon.svg', { cache: 'force-cache' })
      .then(r => r.text())
      .then(t => { __favBase = t; paint(t); })
      .catch(()=>{});
  }
  window.__syncBrandColor = syncBrandColor;

  function parseHash(){
    const h = (location.hash||'').replace(/^#\/?/,'');
    if (!h) return null;
    const [name, param, msg] = h.split('/');
    return { name: name||'dash', param: param||null, msg: msg||null };
  }

  /* ---------- Рендер оболочки ---------- */
  function user(){ return me(); }

  /* Настройки интерфейса — у каждого аккаунта свои: zen-режим, позиция
     плавающего аватара, свёрнутость меню и черновики не переходят между
     пользователями. До входа используем общий fallback. */
  function prefsFor(u2){
    u2 = u2 || user();
    if (!u2) return S.draftPrefs || (S.draftPrefs = {});
    if (!u2.prefs) u2.prefs = {};
    return u2.prefs;
  }

  /* Фон-дудлы — часть оформления профиля: у каждого пользователя свой. */
  const appBgCur = () => {
    try {
      const pf = prefsFor();
      if (pf && (pf.appBg === 'doodle' || pf.appBg === 'none')) return pf.appBg;
    } catch(e){}
    return (S.settings && S.settings.appBg) || 'doodle';
  };

  function unreadTotal(){
    const u = user(); if (!u) return 0;
    let n = noDemo(S.notifs).filter(x=>!x.owner_id || (u && x.owner_id===u.id)).filter(x=>!(x.read||{})[u.id]).length;
    chatForUser(u).forEach(c=>{ const ui = chatUnreadUI(c, u.id); n += ui.count || 0; });
    if (isStaff(u.role)) n += noDemo(S.tickets).filter(t=>t.status==='new' && (t.created_at > (u.ticketsReadAt||0))).length;
    return n;
  }

  /* HTML боковой навигации — единый шаблон для полной отрисовки и точечного
     обновления меню (сброс порядка, перестановка) без перерисовки контента. */
  function navInnerHTML(u2){
    const nav = navFor(u2);
    return nav.map(sec=>`<div class="side__sec ${prefsFor().closedSecs && prefsFor().closedSecs.includes(sec.sec)?'closed':''}" data-sec-title="${esc(sec.sec)}">${esc(sec.sec)}<svg class="ico ico-sm sec-arrow"><use href="#i-chev-d"/></svg></div><div class="side__sec-items" data-sec-items="${esc(sec.sec)}">${sec.items.map(it=>`
              ${(() => {
                /* Единый индикатор: точка окна и точка непрочитанных — одна и та же.
                   Раньше это были две разные точки в разных углах, и при закрытии
                   окна «точка» визуально телепортировалась наверх. */
                const isChats = it.route === 'chats';
                const isTickets = it.route === 'tickets' && isStaff(u2.role);
                const cnt = isChats ? unreadChats(u2) : isTickets ? noDemo(S.tickets).filter(t => t.status === 'new').length : 0;
                return `<a class="side__link ${route.name===it.route?'on':''}${cnt?' has-unread':''}" href="#/${it.route}" title="${esc(it.title)}" draggable="false" data-tour="${it.route==='orders'?'orders-link':''}" data-route="${esc(it.route)}" data-sec="${esc(sec.sec)}">
                ${icon(it.icon)}<span class="lbl">${it.title}</span><span class="win-dot"></span>
                ${cnt?`<span class="side__link__cnt">${cnt}</span>`:''}
              </a>`;
              })()}`).join('')}</div>`).join('');
  }

  /* Снять подсветку цели: после перестановки она не должна «залипать». */
  function clearHoverMarks(){
    document.querySelectorAll('.menu-drop-hover, .menu-drop-hover-sec')
      .forEach(x => x.classList.remove('menu-drop-hover', 'menu-drop-hover-sec'));
  }

  /* Обновить только боковое меню (сброс порядка и т.п.) — без рендера контента. */
  function renderNavOnly(){
    const navEl = document.querySelector('.side__nav');
    const u = user();
    if (!navEl || !u){ render(); return; }
    clearHoverMarks();
    const sc = navEl.scrollTop;
    navEl.innerHTML = navInnerHTML(u);
    navEl.scrollTop = sc;
    bindNavMenu();
    /* Сброс порядка — мягко проявляем меню вместо мгновенной подмены */
    if (!window.matchMedia || !window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      try { navEl.animate([{ opacity:.45 }, { opacity:1 }], { duration:200, easing:'ease-out' }); } catch(e){}
    }
  }

  /* Перестановка меню без перерисовки вьюпорта: двигаем существующие узлы
     боковой навигации по актуальному NAV. Контент и скролл не трогаем. */
  function reorderNavDom(){
    const navEl = document.querySelector('.side__nav');
    const u = user();
    if (!navEl || !u) return false;
    const nav = navFor(u);
    /* FLIP: запоминаем позиции до перестановки и плавно догоняем новые */
    const flipNodes = [...navEl.querySelectorAll('.side__link, .side__sec')];
    const flipBefore = new Map(flipNodes.map(n => [n, n.getBoundingClientRect()]));
    const heads = [...navEl.querySelectorAll(':scope > .side__sec[data-sec-title]')];
    /* Ссылки ищем по всему меню, а не внутри текущего раздела: иначе перенос
       пункта в другой раздел не находил его в целевой коробке и запускал
       полную перерисовку меню без FLIP. */
    const links = new Map([...navEl.querySelectorAll('.side__link[data-route]')].map(l => [l.dataset.route, l]));
    const pairs = [];
    for (const sec of nav){
      const head = heads.find(h => h.dataset.secTitle === sec.sec);
      const box = head && head.nextElementSibling && head.nextElementSibling.classList.contains('side__sec-items')
        ? head.nextElementSibling : null;
      if (!head || !box) return false;
      for (const it of sec.items){
        const link = links.get(it.route);
        if (!link) return false;
        link.dataset.sec = sec.sec;
      }
      sec.items.forEach(it => box.appendChild(links.get(it.route)));
      pairs.push([head, box]);
    }
    const wanted = new Set(nav.map(s => s.sec));
    heads.forEach(h => {
      if (wanted.has(h.dataset.secTitle)) return;
      const box = h.nextElementSibling;
      if (box && box.classList.contains('side__sec-items')) box.remove();
      h.remove();
    });
    pairs.forEach(([h, box]) => { navEl.appendChild(h); navEl.appendChild(box); });
    if (!window.matchMedia || !window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      flipNodes.forEach(n => {
        const a = flipBefore.get(n);
        if (!a || !n.isConnected) return;
        const b = n.getBoundingClientRect();
        const dx = a.left - b.left, dy = a.top - b.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
        try { n.animate([{ transform:`translate(${dx}px,${dy}px)` }, { transform:'none' }], { duration:200, easing:'cubic-bezier(.22,.61,.36,1)' }); } catch(e){}
      });
    }
    clearHoverMarks();
    return true;
  }

  /* Баланс платформы — деньги, которые сейчас лежат на балансах людей.
     Раньше это была константа 100 000 из демо-данных: у всех одинаковая и
     не менялась ни от штрафов, ни от начислений. Считаем из состояния. */
  function platformBalance(){
    return noDemo(S.users || []).reduce((sum, u) => sum + (Number(u.ext && u.ext.earned) || 0), 0);
  }
  /* Плашку баланса видит каждый авторизованный пользователь: у клиента
     это его личный доступный баланс, у стаффа дополнительно — баланс
     платформы в истории операций. */
  function balanceVisible(){
    return !!user();
  }
  function hideBalance(){
    const u = user();
    return !!(u && u.ext && u.ext.hideBalance);
  }
  function balanceText(){
    return hideBalance() ? '••••' : fmtMoney(myBalance());
  }
  /* У каждого профиля — только его личный баланс. Платформенный итог
     (сумма всех балансов) показываем отдельно в панели баланса, иначе
     в демо админ, топ-менеджер и менеджер видели одну и ту же цифру. */
  function myBalance(){
    const u = user();
    if (!u) return 0;
    return window.Finance ? Finance.balanceOf(u.id) : Math.round(Number(u.ext && u.ext.earned) || 0);
  }
  function balanceCaption(){
    return 'Мой баланс';
  }
  /* Обновляем плашки без полного рендера оболочки: штраф или выплата
     должны менять цифру сразу. */
  function refreshSideBalance(){
    const txt = balanceText();
    document.querySelectorAll('#side-balance .side__balance-meta b, #net-pill b').forEach(b => { b.textContent = txt; });
    const cap = balanceCaption();
    const lbl = document.querySelector('#side-balance .side__balance-meta > span');
    if (lbl) lbl.textContent = cap;
    const pill = document.querySelector('#net-pill');
    if (pill) pill.title = cap;
  }
  window.refreshSideBalance = refreshSideBalance;

  /* Клики по пунктам и разделам меню. Меню умеет перерисовываться без
     полного рендера (сброс порядка из контекстного меню), поэтому
     обработчики навешиваем отдельной функцией — иначе новые ссылки
     остаются без кликов и двойной клик по ним не открывает окно. */
  function bindNavMenu(){
    /* Клик по пункту меню: одинарный — мгновенный переход; двойной (второй клик
       во время skeleton-load, ~0.5с) — открыть раздел в отдельном окне
       (всегда НОВОЕ окно, даже если уже есть). */
    $$('a.side__link', document).forEach(a=>a.addEventListener('click', e=>{
      e.preventDefault();
      const rt = a.getAttribute('href').slice(2);
      const now = Date.now();
      /* Двойной клик по тому же пункту — ВСЕГДА новое окно раздела,
         даже если окна этого раздела уже есть. */
      if (window.__navDbl && window.__navDbl.route === rt && (now - window.__navDbl.t) < SKELETON_MS){
        const from = window.__navDbl.from;   /* {name, param} — сохранить ДО обнуления */
        window.__navDbl = null;
        clearTimeout(window.__navDblTimer);
        try { Windows.spawn(rt); } catch(err){}
        if (from && from.name !== rt && from.name !== route.name){ go(from.name, from.param); }
        return;
      }
      window.__navDbl = { route: rt, t: now, from: { name: route.name, param: route.param } };
      clearTimeout(window.__navDblTimer);
      window.__navDblTimer = setTimeout(() => { window.__navDbl = null; }, SKELETON_MS + 60);
      /* У пункта есть СВЁРНУТЫЕ окна — первый клик разворачивает их.
         Если все окна уже развёрнуты — переходим в раздел. */
      if (window.Windows && Windows.hasWindow && Windows.hasWindow(rt)
          && Windows.hasMinimized && Windows.hasMinimized()){
        try { Windows.restoreAll(); } catch(err){}
        return;
      }
      go(rt);
    }));
    $$('.side__sec[data-sec-title]', document).forEach(sec=>{
      sec.addEventListener('click', ()=>{
        sec.classList.toggle('closed');
        const items = document.querySelector(`.side__sec-items[data-sec-items="${sec.dataset.secTitle}"]`);
        if (items){ items.style.overflow = 'hidden';
          /* Схлопывание должно идти от фактической высоты: после раскрытия
             maxHeight стоял 'none', а none → 0px не анимируется — раздел
             закрывался рывком. Фиксируем высоту, затем ведём к нулю. */
          if (sec.classList.contains('closed')){
            items.style.maxHeight = items.scrollHeight + 'px';
            void items.offsetHeight;
            items.style.maxHeight = '0px';
          } else {
            items.style.maxHeight = items.scrollHeight + 'px';
            setTimeout(()=>{ items.style.maxHeight = 'none'; }, 320);
          }
        }
        prefsFor().closedSecs = prefsFor().closedSecs || [];
        const title = sec.dataset.secTitle;
        if (sec.classList.contains('closed')){ if (!prefsFor().closedSecs.includes(title)) prefsFor().closedSecs.push(title); }
        else prefsFor().closedSecs = prefsFor().closedSecs.filter(x => x !== title);
        saveState();
      });
    });
    /* Восстановить индикаторы-точки окон на ссылках после перерисовки меню */
    if (window.Windows && Windows && Windows.refreshAllIndicators) Windows.refreshAllIndicators();
  }

  function renderShell(content){
    const u = user();
    const isMobile = window.matchMedia('(max-width:960px)').matches;
    document.body.classList.toggle('side-collapsed', !!prefsFor().sideCollapsed && !isMobile);
    document.body.classList.toggle('no-anim', !!(S.settings && S.settings.noAnim));
    const collapsed = document.body.classList.contains('side-collapsed');
    const nav = navFor(u);
    const unread = unreadTotal();
    /* Один h1 на страницу: у разделов остаются h2 в шапке, а этот скрыт
       визуально — скринридер получает понятный заголовок страницы. */
    const h1Text = (() => {
      if (route.name === 'err' || !isKnownRoute(route.name)) return 'Страница не найдена';
      if (u && !canOpenRoute(route.name, u.role)) return 'Доступ запрещён';
      const item = NAV_DEFAULT.reduce((acc, s) => acc || s.items.find(i => i.route === route.name), null);
      return item ? item.title : 'Audiowizard Workspace';
    })();

    const navScrollMem = document.querySelector('.side__nav')?.scrollTop || 0;
    /* #bg-doodles создаётся ОДИН раз в boot() и живёт вне #app: иначе каждый
       рендер (переход, перезагрузка) пересоздавал слой и дудлы «проявлялись
       на ходу» заново. */
    $('#app').innerHTML = `
      ${collapsed ? '' : ''}
      <div class="shell ${collapsed?'shell--collapsed':''}">
        <aside class="side" id="side">
          <div class="side__brand">
            <span class="side__brand-logo" id="brand-click" title="О программе" role="button" tabindex="0">${icon('logo-full')}</span>
            <span class="side__brand-name">${__t('nav.brand','Audiowizard')}<small>workspace</small></span>
            <button class="iconbtn side__close" id="side-close" aria-label="Закрыть меню" title="Закрыть">${icon('x')}</button>
            <button class="iconbtn side__burger" id="burger" aria-label="Меню" title="Свернуть/развернуть меню">${icon('menu')}</button>
          </div>
          <nav class="side__nav" data-tour="nav">
            ${navInnerHTML(u)}
          </nav>
          <div class="side__foot">
            ${balanceVisible()?`<button class="side__balance" id="side-balance" type="button" title="История баланса">
              <span class="side__balance-ico">${icon('card','ico-sm')}</span>
              <span class="side__balance-meta"><span>${balanceCaption()}</span><b>${balanceText()}</b></span>
              <span class="side__balance-chev">${icon('chev-r','ico-sm')}</span>
            </button>`:''}
            <div class="side__user" id="side-user" data-tour="user">
              ${avatarHTML(u)}
              <span class="side__user-meta"><b>${esc(u.full_name)}</b><span>${ROLE_LABEL[u.role]}</span></span>
              <span class="side__user-arrow">${icon('chev-r','ico-sm')}</span>
            </div>
          </div>
        </aside>
        <header class="head">
          <div class="head__mtools" id="mobile-tools">
            <button class="iconbtn head__burger" id="mobile-menu" aria-label="Меню" title="Меню">${icon('menu')}</button>
            <button class="iconbtn head__msearch" id="m-search" aria-label="Поиск" title="Поиск">${icon('search')}</button>
          </div>
          <div class="head__search" data-tour="search" id="open-search">
            <div class="fake-input">${icon('search')}<input id="head-search-input" placeholder="Глобальный поиск…" autocomplete="off" spellcheck="false">${isNarrowUI() ? '' : `<span class="kbd" id="head-search-hint">${fmtKeys(S.keys && S.keys.search)}</span>`}</div>
          </div>
          <div class="head__right">
                        <div class="head__ops" id="head-actions">
              <button class="iconbtn head-actions__main" id="btn-new" title="Новый заказ${isNarrowUI() ? '' : ` (${fmtKeys(S.keys && S.keys.newOrder)})`}" aria-label="Новый заказ">${icon('cart')}</button>
              <button class="iconbtn head-actions__arrow" id="btn-actions-arrow" title="Выбрать действие" aria-label="Выбрать действие" aria-haspopup="true">${icon('chev-d','ico-sm')}</button>
            </div>
            <div class="head__pill head__pill--balance">
              ${balanceVisible()?`<span class="head-balance" id="net-pill" title="${balanceCaption()}">${icon('card','ico-sm')}<b>${balanceText()}</b></span>`:''}

              <span class="sep" aria-hidden="true"></span>
              <button class="iconbtn" id="btn-bell" data-tour="bell" aria-label="Уведомления"><span class="bell-ico">${icon('bell')}${unread?`<span class="bell-cnt">${unread>99?'99+':unread}</span>`:''}</span></button>
            </div>
          </div>
        </header>
        <div class="m-search-back" id="m-search-back" hidden></div>
        <h1 class="sr-only" id="page-h1">${esc(h1Text)}</h1>
        <main class="main view" id="main"></main>
        <footer class="foot">
          <a href="#/docs" data-doc="Пользовательское соглашение">Пользовательское соглашение</a>
          <a href="#/docs" data-doc="Политика конфиденциальности">Политика конфиденциальности</a>
          <a href="#/docs" data-doc="Правила сервиса">Правила сервиса</a>
          <a href="#/docs" data-doc="Справка и FAQ">Справка и FAQ</a>
          <span class="foot__ver">
            ${!((S.product||{}).beta === false) ? '<span class="beta-badge">Beta</span>' : ''}
            <span>v${esc((S.product||{}).version || '0.1-prototype')}</span>
            <button class="btn btn--ghost btn--sm" id="btn-update-check">${icon('refresh')} Обновления</button>
          </span>
        </footer>
      </div>`;

    { const nv = document.querySelector('.side__nav'); if (nv && navScrollMem) nv.scrollTop = navScrollMem; }
    { document.removeEventListener('scroll', window.__toTopHandler);
      window.__toTopHandler = () => { const tt = document.querySelector('.to-top'); if (tt) tt.classList.toggle('show', window.scrollY >= 500); };
      document.addEventListener('scroll', window.__toTopHandler, { passive: true });
      window.__toTopHandler();
    }
    /* Плашки и поиск гаснут и теряют размытие вслед за скроллом,
       плавно догоняя цель; при скролле вверх так же плавно возвращаются. */
    { document.removeEventListener('scroll', window.__pillsHandler);
      window.__pTarget = 0;  /* целевое растворение 0..1 (0 = полностью видно) */
      window.__pOff = 0;     /* текущее плавное значение */
      window.__pRaf = 0;
      window.__pillsFrozen = false;
      if (window.__pillPrevY === undefined) window.__pillPrevY = window.scrollY;
      const ACC = 40;        /* первые 40px скролла плашки не трогают */
      const FADE = 80;       /* дистанция полного растворения при скролле ВНИЗ */
      const FADE_MS = 160;   /* плавность следования (экспоненциальное сглаживание) */
      /* В zen меню выезжает за 0.3s — плашки растворяются тем же темпом, чтобы
         движение было согласованным. В обычном режиме реакция быстрее. */
      const fadeMs = () => document.body.classList.contains('zen-toggling') ? 300 : FADE_MS;
      /* Слева на телефоне — такая же стеклянная плашка (меню + поиск):
         растворяется по той же логике, что и правые. На десктопе она скрыта
         (display:none), поэтому в работу списка фактически не попадает. */
      const pillEls = () => [document.querySelector('.head__right'), document.querySelector('#open-search'),
        document.querySelector('.head__mtools')].filter(Boolean);
      let pillLastT = 0;
      const pillTick = ts => {
        window.__pRaf = 0;
        const list = pillEls();
        if (!list.length) return;
        /* Сглаживание по ВРЕМЕНИ (а не по кадрам): при просадке FPS
           растворение всё равно доходит до цели за те же ~160мс. */
        const now = ts || performance.now();
        const dt = pillLastT ? Math.min(64, now - pillLastT) : 16.7;
        pillLastT = now;
        const k = Math.min(1, dt / fadeMs());
        window.__pOff += (window.__pTarget - window.__pOff) * k;
        if (Math.abs(window.__pTarget - window.__pOff) < 0.012) window.__pOff = window.__pTarget;
        /* Рисуем от ТЕКУЩЕГО значения __pOff, а не от цели __pTarget: иначе при
           сбросе (наведение/хоткей) плашки проявлялись МГНОВЕННО до конца —
           цель уже 0, а интерполяция __pOff ещё плавно шла к ней. */
        /* Пока открыт мобильный поиск, плашки не растворяются: поле поиска
           должно оставаться видимым на любом скролле. */
        const p = document.body.classList.contains('m-search-open') ? 0 : Math.min(1, Math.max(0, window.__pOff));
        /* Стекло гаснет вместе с blur: силу размытия считаем здесь же и
           отдаём плашкам переменными. На обёртки opacity/filter не ставим —
           они создают backdrop root и отключают backdrop-filter у стекла. */
        if (p <= 0.001) {
          document.documentElement.style.removeProperty('--pill-fade');
          document.documentElement.style.removeProperty('--pill-blur');
        } else {
          document.documentElement.style.setProperty('--pill-fade', p.toFixed(3));
          document.documentElement.style.setProperty('--pill-blur', (16 * (1 - p)).toFixed(2) + 'px');
        }
        const fullyOut = p > 0.9;
        list.forEach(el => {
          /* Растворение, а не уезд: плашки гаснут (opacity) с мягким
             размытием по мере скролла и так же проявляются обратно. */
          el.style.transform = '';
          /* Клики недоступны только когда плашка почти растворилась;
             до этого наведение проявляет её полностью. */
          el.style.pointerEvents = p > 0.6 ? 'none' : '';
          el.dataset.pillHidden = fullyOut ? '1' : '';
        });
        document.body.classList.toggle('pills-hide', fullyOut);

        if (Math.abs(window.__pTarget - window.__pOff) > 0.005) window.__pRaf = requestAnimationFrame(pillTick);
        else pillLastT = 0;
      };
      const paint = t => {
        window.__pTarget = Math.min(1, Math.max(0, t));
        if (!window.__pRaf) window.__pRaf = requestAnimationFrame(pillTick);
      };
      const reveal = () => paint(0);
      window.__pillsReveal = reveal;
      const pillContainsActive = () => {
        const a = document.activeElement;
        if (!a || a === document.body) return false;
        return !!(a.closest && (a.closest('.head__search') || a.closest('.head__right') || a.closest('.head')));
      };
      /* Растворение плашек по ТЗ пользователя:
   - скролл ВНИЗ в любой позиции — плавный раствор;
   - скролл ВВЕРХ в любом месте — плавное проявление (никакой «защёлки»);
   - наведение на не до конца исчезнувшие / хоткей — плавно проявляются
     полностью, эффект СБРАСЫВАЕТСЯ: следующий скролл вниз отсчитывается
     с нуля (`__pillsAcc` = 0);
   - после полного раствора плашки неинтерактивны (pointer-events:none). */
      window.__pillsAcc = 0; /* накопленное растворение 0..1 (после сброса = 0) */
      const PILL_STEP = 1 / FADE; /* растворение на 1px скролла */
      window.__pillsHandler = () => {
        const y = window.scrollY;
        if (document.body.classList.contains('m-search-open')){ window.__pillsAcc = 0; paint(0); return; }
        const prev = (window.__pillPrevY == null) ? y : window.__pillPrevY;
        window.__pillPrevY = y;
        /* Настоящий скролл всегда «размораживает» плашки: если пользователь
           начал листать, плашки должны снова следовать за скроллом (гаснуть
           вниз, проявляться вверх) — даже если фокус/последний клик оставил
           __pillsFrozen = true (иначе плашка «залипала» после клика по ней). */
        if (window.__pillsFrozen && Math.abs(y - prev) > 0.5){
          window.__pillsFrozen = false;
        }
        if (window.__pillsFrozen) return;
        if (y <= ACC){ window.__pillsAcc = 0; paint(0); return; }
        const dy = y - prev;
        if (dy > 0) window.__pillsAcc = Math.min(1, window.__pillsAcc + dy * PILL_STEP);
        else if (dy < 0) window.__pillsAcc = Math.max(0, window.__pillsAcc + dy * PILL_STEP);
        paint(window.__pillsAcc);
      };
      /* Сброс эффекта: плавное полное проявление + следующий скролл вниз
         пойдёт с нуля (вызывается по наведению и по хоткею поиска). */
      const pillsReset = () => {
        window.__pillsAcc = 0;
        paint(0);
      };
      window.__pillsReset = pillsReset;
      /* Взаимодействие с плашками (наведение/клик/фокус) — окончательное проявление.
         Пока курсор или фокус на шапке, растворение заморожено; после ухода —
         снова следует за скроллом. document-слушатели навешиваем один раз. */
      if (!window.__pillsBound){
        window.__pillsBound = true;
        const isPill = el => !!(el && el.closest && el.closest('.head__search, .head__right, .head__mtools'));
        document.addEventListener('pointerover', e => {
          if (!isPill(e.target)) return;
          window.__pillHover = true;
          window.__pillsFrozen = true;
          /* Наведение на ещё не до конца исчезнувшие плашки: плавное полное
             проявление + СБРОС эффекта (следующий скролл вниз отсчитывается
             от нового положения). */
          pillsReset();
        }, true);
        document.addEventListener('pointerout', e => {
          if (!isPill(e.target)) return;
          const to = e.relatedTarget;
          if (to && to.closest && to.closest('.head__search, .head__right, .head__mtools')) return;
          window.__pillHover = false;
          setTimeout(() => {
            if (!window.__pillHover && !window.__pillContainsActive()){
              window.__pillsFrozen = false;
              window.__pillsHandler && window.__pillsHandler();
            }
          }, 0);
        }, true);
        document.addEventListener('pointerdown', e => {
          const pEl = e.target.closest && e.target.closest('.head__search, .head__right, .head__mtools, .head');
          if (!pEl) return;
          /* Невидимая плашка (полностью растворена) — не интерактивна:
             клик по ней (или по шапке, где она живёт) не должен её «будить».
             Приходит событие на .head-обёртке, поэтому проверяем по плашкам
             ВНУТРИ неё, а не по самой обёртке (обёртка всегда прозрачна). */
          const inner = pEl.matches('.head__search, .head__right, .head__mtools') ? pEl : pEl.querySelector('.head__search, .head__right, .head__mtools');
          const anyHidden = inner && parseFloat(getComputedStyle(inner).opacity) <= 0.15;
          if (anyHidden) return;
          window.__pillsFrozen = true;
        }, true);
        document.addEventListener('pointerup', () => {
          setTimeout(() => {
            if (!window.__pillHover && !window.__pillContainsActive()){
              window.__pillsFrozen = false;
              window.__pillsHandler && window.__pillsHandler();
            }
          }, 0);
        }, true);
        document.addEventListener('focusin', () => {
          if (!window.__pillContainsActive || !window.__pillContainsActive()) return;
          window.__pillsFrozen = true;
        }, true);
        document.addEventListener('focusout', () => {
          setTimeout(() => {
            if (!window.__pillHover && !window.__pillContainsActive()){
              window.__pillsFrozen = false;
              window.__pillsHandler && window.__pillsHandler();
            }
          }, 60);
        }, true);
      }
      window.__pillContainsActive = pillContainsActive;
      document.addEventListener('scroll', window.__pillsHandler, { passive: true });
      window.__pillsHandler();
    }
    const prevRouteName = window.__lastRouteName; window.__lastRouteName = route.name;
    $('#main').replaceChildren(content);
    /* Кнопка «Наверх» для длинных страниц */
    { document.querySelector('.to-top')?.remove();
      const tt = document.createElement('button');
      tt.className = 'to-top';
      tt.title = 'Наверх'; tt.setAttribute('aria-label', 'Наверх');
      tt.innerHTML = icon('chev-d');
      tt.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
      document.body.appendChild(tt);
    }
    { const mem = window.__scrollMem || {};
      requestAnimationFrame(() => {
        window.scrollTo(0, mem[route.name] || 0);
        /* После восстановления позиции плашки не должны никуда уезжать:
           накопление начинается с нуля и сработает только на новом скролле. */
        if (window.__pillsAcc !== undefined) window.__pillsAcc = 0;
        if (window.__pillsTarget !== undefined) window.__pillsTarget = 0;
        const pr = document.querySelector('.head__right');
        if (pr) pr.style.transform = '';
      });
    }
    /* Плавный вход вида при смене страницы.
   Скелетоны по умолчанию НЕ показываем: контент рендерится локально и мгновенно.
   Красивая заглушка доступна по требованию — showSkeleton(el, ms). */
    {
      const mainEl = $('#main');
      mainEl.classList.remove('view-in'); void mainEl.offsetWidth; mainEl.classList.add('view-in');
    }
    if (prefsFor().zen) applyZen(true, { skipFullscreen:true });
    const closeSideDrawer = ()=>{
      const side = $('#side');
      if (side) side.classList.remove('open');
      const sc = document.querySelector('.side-scrim');
      if (sc && !sc.classList.contains('closing')){
        sc.classList.remove('show');
        sc.classList.add('closing');
        setTimeout(()=>sc.remove(), 320);
      }
    };
    const openSideDrawer = ()=>{
      const side = $('#side');
      if (!side) return;
      /* Повторное нажатие на кнопку меню закрывает drawer, а не игнорируется */
      if (side.classList.contains('open')){ closeSideDrawer(); return; }
      side.classList.add('open');
      const sc = document.createElement('div'); sc.className = 'side-scrim';
      sc.onclick = ()=>closeSideDrawer();
      /* Scrim кладём внутрь .shell: у оболочки свой stacking context (z-index:1),
         и body-оверлей оказывался выше всей панели, перекрывая кнопку закрытия. */
      const host = document.querySelector('.shell') || document.body;
      host.appendChild(sc);
      requestAnimationFrame(()=>sc.classList.add('show'));
    };
    { const sc = $('#side-close'); if (sc) sc.onclick = e=>{ e.stopPropagation(); closeSideDrawer(); }; }
    /* Esc и возврат к десктопной ширине закрывают drawer */
    if (!window.__sideDrawerKeys){
      window.__sideDrawerKeys = true;
      document.addEventListener('keydown', e=>{
        if (e.key === 'Escape' && document.querySelector('.side.open')) closeSideDrawer();
      });
      const mq = window.matchMedia('(max-width:960px)');
      const onMq = ()=>{ if (!mq.matches) closeSideDrawer(); };
      if (mq.addEventListener) mq.addEventListener('change', onMq);
      else if (mq.addListener) mq.addListener(onMq);
    }
    $('#burger').onclick = ()=>{
      if (window.matchMedia('(max-width:960px)').matches){
        openSideDrawer();
      } else {
        const on = !document.body.classList.contains('side-collapsed');
        document.body.classList.toggle('side-collapsed', on);
        document.querySelector('.shell').classList.toggle('shell--collapsed', on);
        prefsFor().sideCollapsed = on;
        saveState();
        /* без render(): класс сам переводит рельс, CSS-анимация ширины не обрывается */
      }
    };
    { const mm = $('#mobile-menu'); if (mm) mm.onclick = ()=>{ if (window.matchMedia('(max-width:960px)').matches) openSideDrawer(); }; }
    $('#side-user').onclick = e=>userMenu(e.currentTarget);
    document.querySelectorAll('.foot a[data-doc]').forEach(a=>{
      a.onclick = ()=>{ window.__openDocTitle = a.dataset.doc; };
    });
    /* Логотип открывает то же окно «О приложении», что и пункт настроек */
    $('#brand-click').onclick = ()=>openAboutWin();
    $('#brand-click').onkeydown = e=>{ if (e.key==='Enter') openAboutWin(); };
    const sc2 = $('#side-collapse');
    sc2 && (sc2.onclick = e=>{ e.stopPropagation(); document.body.classList.toggle('side-collapsed'); document.querySelector('.shell').classList.toggle('shell--collapsed', document.body.classList.contains('side-collapsed')); prefsFor().sideCollapsed = document.body.classList.contains('side-collapsed'); saveState(); });
    { const sw = $('#open-search'), si = $('#head-search-input');
      if (sw && si){
        /* Поиск свёрнут в иконку и распахивается по клику (как раньше) */
        sw.onclick = ()=>{ sw.classList.add('is-open'); requestAnimationFrame(()=> si.focus()); };
        si.addEventListener('blur', ()=>{ if (!si.value.trim()) setTimeout(()=> sw.classList.remove('is-open'), 140); });
        si.addEventListener('keydown', e=>{ if (e.key === 'Escape'){ si.value = ''; si.blur(); sw.classList.remove('is-open'); } });
      } }
    /* Мобильный поиск: иконка в шапке распахивает поле во всю ширину
       поверх страницы, фон под ним размывается. */
    { const mb = $('#m-search'), mback = $('#m-search-back'), sw = $('#open-search'), si = $('#head-search-input');
      const closeM = ()=>{
        if (!document.body.classList.contains('m-search-open')) return;
        document.body.classList.remove('m-search-open');
        if (mback) mback.hidden = true;
        if (sw) sw.classList.remove('is-open');
        if (si) si.blur();
        window.__pillsFrozen = false;
        if (typeof closeHeaderSearch === 'function') closeHeaderSearch();
      };
      window.__closeMobileSearch = closeM;
      if (mb && sw && si) mb.onclick = ()=>{
        if (typeof closeSideDrawer === 'function') closeSideDrawer();
        /* Пока открыт поиск, поле должно быть видно ВСЕГДА: гасим эффект
           «плашки растворились при скролле» и замораживаем его до закрытия. */
        if (window.__pillsReset) window.__pillsReset();
        window.__pillsFrozen = true;
        document.body.classList.remove('pills-hide');
        if (sw){ sw.style.opacity = ''; sw.style.filter = ''; sw.style.pointerEvents = ''; delete sw.dataset.pillHidden; }
        document.body.classList.add('m-search-open');
        if (mback) mback.hidden = false;
        sw.classList.add('is-open');
        /* Фокус сразу в обработчике клика: на iOS клавиатура открывается
           только при синхронном focus() — по таймеру вызов игнорируется. */
        try { si.focus({ preventScroll:true }); } catch(e){ si.focus(); }
        requestAnimationFrame(()=>{ if (document.body.classList.contains('m-search-open') && document.activeElement !== si) si.focus({ preventScroll:true }); });
      };
      if (mback) mback.onmousedown = e=>{ e.preventDefault(); closeM(); };
      if (!window.__mSearchBound){
        window.__mSearchBound = true;
        /* capture: обработчик поля в ui.js останавливает всплытие Escape */
        document.addEventListener('keydown', e=>{ if (e.key === 'Escape' && window.__closeMobileSearch) window.__closeMobileSearch(); }, true);
        window.addEventListener('hashchange', ()=>{ if (window.__closeMobileSearch) window.__closeMobileSearch(); });
        document.addEventListener('click', e=>{
          if (!document.body.classList.contains('m-search-open')) return;
          if (e.target.closest('.head-search-dd .palette__item')) setTimeout(()=>{ if (window.__closeMobileSearch) window.__closeMobileSearch(); }, 0);
        }, true);
      }
    }
    bindHeaderSearch();
    $('#btn-bell').onclick = ()=>toggleNotifPanel();
    { const sb = $('#side-balance'); if (sb) sb.onclick = ()=>{ closeSideDrawer(); showBalanceHistory(); }; }
    const netPill = $('#net-pill');
    if (netPill) netPill.onclick = ()=>{
      /* Повторный клик по балансу закрывает уже открытую плашку */
      const open = document.querySelector('.bal-panel');
      if (open){
        if (typeof open.__close === 'function') open.__close();
        else { open.classList.add('closing'); setTimeout(()=>open.remove(), 168); }
        return;
      }
      showBalanceHistory();
    };
    /* Быстрые действия: горячая кнопка (иконка = текущее действие) + стрелка-селектор.
       Клик по иконке запускает выбранное действие; список меняет выбор и иконку. */
    /* Быстрые действия есть у всех ролей, но набор свой. */
    const quickActions = (QUICK_BY_ROLE[u.role] || ['chats'])
      .map(id => id === '-' ? '-' : QA[id]).filter(Boolean);
    let quickSel = (quickActions.find(a => a !== '-') || {}).id;
    /* Последнее быстрое действие — своё у каждого профиля. */
    const quickKey = 'aw_quick:' + (u.id || 'anon');
    try { const qs = localStorage.getItem(quickKey); if (qs && quickActions.some(a=>a.id===qs)) quickSel = qs; } catch(e){}
    const quickSelAction = () => quickActions.find(a=>a.id===quickSel) || quickActions[0];
    window.runQuickSel = () => quickSelAction().run();
    const bnw = $('#btn-new');
    const setQuickIcon = () => {
      if (!bnw) return;
      const a = quickSelAction();
      bnw.innerHTML = icon(a.icon);
      /* Подсказка — только для действия «Новый заказ», актуальная из настроек */
      const hk = (!isNarrowUI() && a.id === 'order' && S.keys && S.keys.newOrder) ? ' (' + fmtKeys(S.keys.newOrder) + ')' : '';
      bnw.title = a.label + hk;
      bnw.setAttribute('aria-label', a.label);
    };
    /* Настройки меняют хоткей без перерисовки шапки — обновляем подсказку вживую */
    window.refreshQuickHint = setQuickIcon;
    if (bnw){
      setQuickIcon();
      bnw.onclick = e=>{ e.stopPropagation(); runQuickSel(); };
    }
    const baa = $('#btn-actions-arrow');
    if (baa){
      baa.onclick = e=>{
        e.stopPropagation();
        showDropdown(baa, quickActions.map(a=>{
          if (a === '-') return '-';
          return {
            label:a.label, icon:a.icon,
            onClick:()=>{
              /* Выбираем действие как горячее (меняет иконку) И сразу выполняем его */
              quickSel = a.id;
              try { localStorage.setItem(quickKey, a.id); } catch(err){}
              setQuickIcon();
              a.run();
            }
          };
        }), { alignRight:true });
        /* Плашка СПИСКА быстрых действий: правый край совпадает с правым
           краем плашки иконок, сверху — лёгкий отступ. */
        const ddq = document.querySelector('.dd');
        const pillq = document.querySelector('.head__pill--balance');
        if (ddq && pillq && !ddq.classList.contains('emoji-panel')){
          const pr = pillq.getBoundingClientRect();
          const w = ddq.offsetWidth, h = ddq.offsetHeight;
          ddq.style.left = Math.max(10, Math.min(pr.right - w, window.innerWidth - w - 10)) + 'px';
          ddq.style.top = Math.min(pr.bottom + 4, window.innerHeight - h - 10) + 'px';
        }
      };
    }
    $('#btn-update-check').onclick = ()=>checkUpdates(true);

    /* Драг меню теперь в js/navdrag.js (NavDrag) */

    bindNavMenu();
  }

  function unreadChats(u){
    return chatForUser(u).reduce((a,c)=>{ const ui = chatUnreadUI(c, u.id); return a + (ui.count||0); },0);
  }

  /* Эффективный режим темы: если system — фактический по ОС */
  function effMode(u){
    if ((u.mode||'system') !== 'system') return u.mode;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  /* Быстрые действия — единый список для обычного режима и zen */
const QA = {
  order:      { id:'order',      label:'Новый заказ',           icon:'cart',      run:()=>CRM.openOrderForm() },
  calc:       { id:'calc',       label:'Калькулятор услуг',     icon:'calc',      run:()=>CRM.openCalculator() },
  client:     { id:'client',     label:'Добавить клиента',      icon:'user-plus', run:()=>CRM.openPersonForm('client', null) },
  executor:   { id:'executor',   label:'Добавить исполнителя',  icon:'user-plus', run:()=>CRM.openPersonForm('executor', null) },
  chats:      { id:'chats',      label:'Новый чат',             icon:'chats',     run:()=>{ if (window.matchMedia && window.matchMedia('(max-width:960px)').matches){ go('chats'); return; } try { Windows.spawn('chats'); } catch(err){ go('chats'); } } },
  transcribe: { id:'transcribe', label:'ИИ-стенограммы',        icon:'mic',       run:()=>go('ai-transcribe') },
  texts:      { id:'texts',      label:'ИИ-копирайтинг',        icon:'edit',      run:()=>go('ai-texts') },
  translate:  { id:'translate',  label:'ИИ-переводы',           icon:'globe',     run:()=>go('ai-translate') },
  myorders:   { id:'myorders',   label:'Мои заказы',            icon:'orders',    run:()=>go('orders') },
  ticket:     { id:'ticket',     label:'Обращение в поддержку', icon:'tickets',   run:()=>CRM.openTicket() },
  shot:       { id:'shot',       label:'Снимок экрана',          icon:'clip',      run:()=>window.CaptureStudio && CaptureStudio.open() },
  report:     { id:'report',     label:'Сообщить о проблеме',   icon:'alert',     run:()=>reportProblem() },
  invite:     { id:'invite',     label:'Пригласить в приложение', icon:'user-plus', run:()=>{ if (window.openInvites) window.openInvites(); else toast('Приглашения — в разделе «Люди»','info'); } },
  kanban:     { id:'kanban',     label:'Канбан задач',          icon:'kanban',    run:()=>go('kanban') },
  planner:    { id:'planner',    label:'Умный планировщик',     icon:'calendar',  run:()=>go('settings','reminders') },
  team:       { id:'team',       label:'Исполнители',           icon:'executor',  run:()=>go('executors') }
};
const QUICK_BY_ROLE = {
  admin:       ['order','calc','client','executor','-','chats','transcribe','texts','translate','-','shot','planner','invite','report'],
  top_manager: ['order','calc','client','executor','-','chats','transcribe','texts','translate','-','shot','invite','report'],
  manager:     ['order','calc','client','-','chats','texts','kanban','-','shot','invite','report'],
  client:      ['order','calc','-','chats','-','shot','report'],
  executor:    ['myorders','-','chats','transcribe','translate','-','shot','invite','report']
};

  function userMenu(anchor){
    const u = user();
    const isMobile = window.matchMedia && window.matchMedia('(max-width:960px)').matches;
    const isZen = document.body.classList.contains('zen');
    /* В zen — те же быстрые действия, что в обычном режиме, и всегда сверху */
    const quickNow = (QUICK_BY_ROLE[u.role] || ['chats'])
      .map(id => id === '-' ? '-' : QA[id]).filter(Boolean);
    const items = [
      { label:u.full_name, header:true },
      { label:'Профиль', icon:'clients', onClick:()=>go('settings','profile') },
      { label:'Настройки', icon:'settings', hint:'Ctrl+,', onClick:()=>go('settings') },
      { label:'Тема: '+(MODE_LABEL[effMode(u)]), icon:'palette', hint:'Ctrl+Shift+Y', keepOpen:true, onClick:(it)=>{ cycleTheme(true); it.label = 'Тема: '+(MODE_LABEL[effMode(user())]); } },
      { label:'Акцент: '+(ACCENT_LABEL[u.accent||'violet']), icon:'sparkle', keepOpen:true, onClick:(it)=>{ const list = ACCENT_LIST; u.accent = list[(list.indexOf(u.accent||'violet')+1)%list.length]; saveState(); applyTheme(u.mode,u.accent); it.label = 'Акцент: '+ACCENT_LABEL[u.accent]; toast('Акцент: '+ACCENT_LABEL[u.accent],'info'); } },
      ...(document.body.classList.contains('zen') ? [{ label:'Показать меню', icon:'shrink', onClick:()=>toggleZen() }]:[]),
      ...(!document.body.classList.contains('zen') && !isMobile ? [{ label:'Полноэкранный режим', icon:'expand', hint:'скрыть меню и топбар', onClick:()=>toggleZen() }]:[]),
      '-',
      /* «Быстрые действия» — раскрывающийся пункт (как раньше): при наведении
         показывает подменю, клик закрепляет. В подменю — быстрые действия +
         пункты меню (разделы). Только в zen (плашка по аватару); в обычном
         режиме подменю не нужно — быстрые действия есть в верхней плашке. */
      ...(isZen ? [{ label:'Быстрые действия', icon:'chev-r', hint:'', submenu:true, keepOpen:true }, '-'] : []),
      { label:'Выйти', icon:'exit', danger:true, onClick:()=>logout() }
    ];
    const dd = showDropdown(anchor, items);
    if (!dd) return;
    /* Подменю быстрых действий: наведение — показать, клик — закрепить/открепить */
    const qBtn = dd.querySelector('[data-i="'+items.indexOf(items.find(it=>it.label==='Быстрые действия'))+'"]');
    if (qBtn){
      let subDD = null, pinned = false, hoverTimer = null, subItems = null;
      /* Подменю гаснет так же плавно, как и появляется (в zen это заметно:
         раньше плашка исчезала рывком). */
      const removeSub = () => {
        if (!subDD) return;
        const el = subDD; subDD = null;
        el.classList.add('closing');
        el.style.pointerEvents = 'none';
        setTimeout(()=>el.remove(), 170);
      };
      const buildSub = () => {
        if (subDD) { subDD.remove(); subDD = null; }
        /* Быстрые действия (те же, что в плашке иконок) + пункты меню (разделы) */
        const acts = [
          ...quickNow.map(a => a === '-' ? { sep:true } : ({ label:a.label, icon:a.icon, onClick:()=>{ removeSub(); closeDropdown(); a.run(); } })),
          ...(quickNow.some(a => a !== '-') ? [{ header:true, label:'Разделы' }] : []),
          ...navFor(u).flatMap(sec => sec.items.map(it => ({ label:it.title, icon:it.icon, onClick:()=>{ removeSub(); closeDropdown(); go(it.route); } })))
        ];
        subItems = acts.filter(a => !a.header && !a.sep);
        subDD = document.createElement('div');
        subDD.className = 'dd';
        subDD.style.maxHeight = '70vh';
        subDD.style.overflowY = 'auto';
        subDD.innerHTML = acts.map(it => {
          if (it.header) return `<div class="dd__label">${esc(it.label)}</div>`;
          if (it.sep) return '<div class="dd__sep"></div>';
          return `<button class="dd__item" data-i>${it.icon?icon(it.icon):''}<span style="flex:1">${esc(it.label)}</span></button>`;
        }).join('');
        document.body.appendChild(subDD);
        const r = qBtn.getBoundingClientRect();
        let left = r.right + 6, top = r.top;
        if (left + subDD.offsetWidth > window.innerWidth - 10) left = r.left - subDD.offsetWidth - 6;
        subDD.style.left = left+'px';
        subDD.style.top = Math.max(10, Math.min(top, window.innerHeight - subDD.offsetHeight - 10))+'px';
        subDD.addEventListener('click', e => {
          const b = e.target.closest('[data-i]');
          if (!b) return;
          const idx = [...subDD.querySelectorAll('[data-i]')].indexOf(b);
          if (idx >= 0 && subItems[idx]) subItems[idx].onClick();
        });
        subDD.addEventListener('mouseenter', () => { clearTimeout(hoverTimer); });
        subDD.addEventListener('mouseleave', () => { if (!pinned) hoverTimer = setTimeout(removeSub, 250); });
      };
      qBtn.addEventListener('mouseenter', () => { clearTimeout(hoverTimer); if (!pinned) buildSub(); });
      qBtn.addEventListener('mouseleave', () => { if (!pinned) hoverTimer = setTimeout(removeSub, 250); });
      qBtn.addEventListener('click', e => {
        e.stopPropagation();
        if (pinned){ pinned = false; removeSub(); return; }
        pinned = true; clearTimeout(hoverTimer);
        if (!subDD) buildSub();
      });
      const closeAll = (e) => {
        if (pinned && subDD && !subDD.contains(e.target) && e.target !== qBtn && !qBtn.contains(e.target) && e.target !== dd && !dd.contains(e.target)) {
          pinned = false; removeSub(); closeDropdown();
        }
      };
      document.addEventListener('pointerdown', closeAll);
    }
  }

  /* ---------- О программе (модалка по клику на логотип) ---------- */
  /* Состояние серверов в «О приложении» (только staff). Прототип: значения
     условные; в проде — реальные метрики кластера и очереди синхронизации. */
  function serverStateHtml(){
    const p = S.product || {};
    const cur = { name:'msk-1 (текущий)', region:'Москва', status:'онлайн', ping:12, cpu:34, ram:58, disk:41, online:24, uptime:'17д 4ч', db:'PostgreSQL 16', sync:'синхронизирован', last:'12 сек назад' };
    const others = [
      { name:'msk-2', region:'Москва', status:'онлайн', ping:18, cpu:47, ram:61, disk:52, online:19 },
      { name:'spb-1', region:'Санкт-Петербург', status:'онлайн', ping:27, cpu:22, ram:39, disk:33, online:11 },
      { name:'fra-1', region:'Франкфурт', status:'замедлен', ping:86, cpu:73, ram:81, disk:64, online:7 }
    ];
    const dot = s => s==='онлайн' ? 'var(--green)' : 'var(--yellow)';
    const bar = (label, v, color) => `<div style="display:flex;align-items:center;gap:8px"><span class="small faint" style="width:56px;flex:none">${label}</span><span style="flex:1;height:6px;border-radius:99px;background:var(--border);overflow:hidden"><span style="display:block;height:100%;width:${Math.max(0,Math.min(100,v))}%;background:${color};border-radius:99px"></span></span><b class="small" style="width:34px;text-align:right">${v}%</b></div>`;
    return `<div class="card card-pad" style="background:var(--bg-2)">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
        <b class="small" style="letter-spacing:.05em;text-transform:uppercase;font-size:10.5px;color:var(--muted)">Серверы и синхронизация</b>
        <span class="small faint" style="margin-left:auto">кластер · ${others.length+1}</span>
      </div>
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
        <span class="dot" style="width:8px;height:8px;border-radius:50%;display:inline-block;background:${dot(cur.status)};flex:none"></span>
        <b class="small">${esc(cur.name)}</b>
        <span class="small faint">${esc(cur.region)} · ${esc(cur.status)} · ${cur.ping} мс</span>
      </div>
      <div class="stack" style="gap:6px;margin-bottom:8px">
        ${bar('CPU', cur.cpu, 'var(--accent)')}
        ${bar('RAM', cur.ram, 'var(--yellow)')}
        ${bar('Диск', cur.disk, 'var(--green)')}
      </div>
      <div class="small faint" style="line-height:1.6">Онлайн: <b>${cur.online}</b> · аптайм ${esc(cur.uptime)} · БД ${esc(cur.db)}<br>Синхронизация: <b style="color:var(--green)">${esc(cur.sync)}</b>, последняя ${esc(cur.last)}<br>Версия ${esc(p.version||'0.1-prototype')} · сборка ${esc(String(p.build||''))}</div>
      <div style="margin-top:10px;border-top:1px solid var(--border);padding-top:8px">
        <div class="small faint" style="margin-bottom:4px">Другие серверы</div>
        ${others.map(o=>`<div style="display:flex;align-items:center;gap:8px;padding:2px 0"><span class="dot" style="width:8px;height:8px;border-radius:50%;display:inline-block;background:${dot(o.status)};flex:none"></span><b class="small" style="min-width:58px">${esc(o.name)}</b><span class="small faint">${esc(o.region)} · ${o.ping} мс · CPU ${o.cpu}% · онлайн ${o.online}</span></div>`).join('')}
      </div>
      <div class="small faint" style="margin-top:8px">Прототип: значения условные. В проде — реальные метрики кластера, репликации и очереди синхронизации.</div>
    </div>`;
  }

  function aboutWindowHTML(opts){
      const o = opts || {};
      const logoBtn = !!o.logoButton;
      /* Компактная модалка (по клику на лого): только шапка и серверы.
         История версий, модели развертывания и лишние кнопки остаются
         в полном разделе настроек. */
      const modal = !!o.modal;
      const models = modal ? '' : `<div class="card card-pad"><h3 style="margin-bottom:12px">Модели развертывания</h3>
        <div class="cols-2 grid">
          <div class="card card-pad" style="background:var(--bg-2)"><div class="row">${icon('cloud')}<b>On-Demand (SaaS)</b><span class="badge c-green">активна</span></div>
            <p class="small muted" style="margin-top:8px">Облачная модель: только браузер и интернет. AI-сервисы по подписке.</p></div>
          <div class="card card-pad" style="background:var(--bg-2)"><div class="row">${icon('server')}<b>On-Premise</b><span class="badge c-gray">в разработке</span></div>
            <p class="small muted" style="margin-top:8px">Локальное развертывание в контуре клиента: Docker, лицензия, защищённый репозиторий обновлений.</p></div>
        </div></div>`;
      /* Патчноуты: один и тот же отфильтрованный список для истории в настройках
         и для «последнего обновления» в компактной модалке. Свежие — сверху. */
      const changelogList = () => S.changelog
        .filter(v => !isProd() ? true : (v.id==='v0' || v.id==='cur' || !v.demo))
        .slice()
        .sort((a,b)=> (b.created_at||0)-(a.created_at||0));
      const noteHtml = v => `<div class="ver-item"><span class="ver-badge">v${esc(v.version)}</span>
          <span><b class="small">${esc(v.title)}</b>${v.content?`<p class="small muted" style="margin-top:3px">${esc(v.content).replace(/\n/g,'<br>')}</p>`:''}<span class="faint" style="font-size:11px">${fmtDate(v.created_at)}</span></span></div>`;
      const history = modal ? '' : `<div class="card card-pad"><h3 style="margin-bottom:6px">История обновлений</h3>
        ${changelogList().map(noteHtml).join('')}</div>`;
      /* Модалка по клику на лого: полной истории там не место, но последняя
         запись патчноутов должна быть видна — она и была раньше. */
      const latestNote = (()=>{
        if (!modal) return '';
        const list = changelogList();
        /* «Прототип» — это ПЕРВАЯ версия, а не последнее обновление: берём
           самую свежую настоящую запись, v0 — только если других нет
           (например, в прод-режиме демо-записи скрыты). */
        const v = list.find(x => x.id !== 'v0') || list[0];
        if (!v) return '';
        return `<div class="card card-pad"><h3 style="margin-bottom:6px">Последнее обновление</h3>${noteHtml(v)}</div>`;
      })();
      const issue = modal ? '' : `<div class="card card-pad" style="border-color:color-mix(in srgb,var(--accent) 30%,transparent)"><h3 style="margin-bottom:6px">Сообщить о проблеме</h3>
        <p class="small muted" style="margin-bottom:10px">Что-то работает не так или есть идея? Напишите парой строк — мы получим сообщение.</p>
        <div class="field"><input class="input" id="ab-issue" placeholder="Коротко: что случилось или что улучшить"></div>
        <div class="field" style="margin-top:8px"><textarea class="input" id="ab-issue-detail" rows="2" placeholder="Подробности (необязательно)"></textarea></div>
        <div class="row" style="gap:8px;margin-top:8px"><button class="btn btn--primary btn--sm" id="ab-issue-send">${icon('send')} Отправить</button><span class="small faint" id="ab-issue-msg"></span></div></div>`;
      return `<div class="card card-pad row" style="gap:16px">
        ${logoBtn
          ? `<button type="button" class="about-section__logo" id="ab-open" title="Открыть «О приложении»" aria-label="Открыть «О приложении»"><span class="side__brand-logo logo-mark--lg">${icon('logo-full')}</span></button>`
          : `<span class="side__brand-logo logo-mark--lg">${icon('logo-full')}</span>`}
        <div><b style="font-size:16px">Audiowizard Workspace</b><div class="small muted">Версия ${esc((S.product||{}).version || '0.1-prototype')} · сборка ${(S.product||{}).build || 216} ${((S.product||{}).beta !== false)?'<span class="beta-badge">Beta</span>':''}</div></div>
        ${modal ? '' : `<span class="spacer"></span><button class="btn btn--soft btn--sm" id="ab-tour">${icon('bulb')} Пройти тур</button><button class="btn btn--soft btn--sm" id="ab-check">${icon('refresh')} Проверить обновления</button>`}</div>
      ${latestNote}
      ${isStaff((me() || {}).role) ? serverStateHtml() : ''}
      ${models}${history}${issue}`;
    }

  /* Раздел настроек — тот же состав, что и в окне «О приложении»:
     серверы, модели развертывания, история обновлений и обращение.
     Логотип в шапке — кнопка: открывает модалку с размытым фоном. */
  function aboutSectionHTML(){
    return `<div class="stack about-body">${aboutWindowHTML({ logoButton:true })}</div>`;
  }

  /* «О приложении» — окно поверх интерфейса: открывается и из настроек,
     и кликом по лого. */
  let aboutWin = null;
  function openAboutWin(){
    if (aboutWin && aboutWin.el && aboutWin.el.isConnected) return;
    /* Обычная модалка с затемнением и размытием фона (как было раньше),
       а не плавающее окно оконного менеджера. */
    aboutWin = openModal({
      title:'О приложении', wide:true,
      body:`<div class="stack about-body" id="about-win">${aboutWindowHTML({ modal:true })}</div>`,
      onMount:(el)=>{ bindAboutWindow(el, me() || {}); },
      onClose:()=>{ aboutWin = null; }
    });
  }

  /* Привязка полей окна «О приложении» (тур, проверка обновлений, обращение).
     Вынесена из settingsView: окно открывается и кнопкой в меню, и по лого. */
  function bindAboutWindow(el, u2){
    if (!el) return;
    const uu = u2 || me() || {};
    const t = $('#ab-tour', el), c = $('#ab-check', el), snd = $('#ab-issue-send', el);
    if (t) t.onclick = ()=>{ uu.tour_completed=false; saveState(); startTour(0); };
    if (c) c.onclick = ()=>checkUpdates(true);
    if (snd) snd.onclick = ()=>{
      const subj = ($('#ab-issue', el).value || '').trim();
      if (!subj){ toast('Опишите проблему в одном предложении','warn'); return; }
      const detail = ($('#ab-issue-detail', el).value || '').trim();
      S.tickets.unshift({ id:uid(), user_id:uu.id, subject:subj, message:detail||subj, order_id:null, status:'new', created_at:Date.now(), resolved_at:null });
      logAudit('Обращение из «О приложении»: '+subj, 'Тикет');
      saveState(); $('#ab-issue', el).value = ''; $('#ab-issue-detail', el).value = '';
      $('#ab-issue-msg', el).textContent = 'Отправлено, спасибо!';
      toast('Сообщение отправлено — мы получили его','ok');
    };
  }

  /* ---------- Уведомления ---------- */
  function toggleNotifPanel(){
    const ex = $('.notif-panel');
    if (ex){
      /* Плавное закрытие вместо мгновенного remove() */
      ex.classList.add('closing');
      setTimeout(()=>ex.remove(), 180);
      return;
    }
    const u = user();
    const panel = document.createElement('div');
    panel.className = 'notif-panel';
    /* Группировка уведомлений по пунктам: Все / Новые / категории */
    const nfAll = noDemo(S.notifs).filter(x=>!x.owner_id || (u && x.owner_id===u.id));
    const nfCat = n => {
      const ic = String(n.icon||'').replace('i-','');
      return ic==='orders' ? 'orders' : ic==='chats' ? 'chats' : ic==='tickets' ? 'tickets' : 'system';
    };
    const nfCats = [['all','Все'],['new','Новые'],['orders','Заказы'],['chats','Чаты'],['tickets','Тикеты'],['system','Система']]
      .filter(([k])=> k==='all' || k==='new' || nfAll.some(n=>nfCat(n)===k));
    let nfTab = 'all';
    const nfMatch = n => nfTab==='all' ? true : nfTab==='new' ? !(n.read||{})[u.id] : nfCat(n)===nfTab;
    const nfListHtml = () => {
      const list = nfAll.filter(nfMatch).slice(0, 30);
      return list.map(n=>`
          <div class="notif-item ${(n.read||{})[u.id]?'':'unread'}" data-nf="${n.id}">
            <span class="notif-ico">${icon(String(n.icon||'bell').replace('i-',''),'ico-sm')}</span>
            <span style="min-width:0"><span class="t">${esc(n.title)}</span>${n.bc
              ? `<div class="nf-bc">${esc(n.text)}</div><span class="small faint">${timeAgo(n.t)} · нажмите, чтобы развернуть</span>`
              : `<span class="d">${esc(n.text)} · ${timeAgo(n.t)}</span>`}</span>
          </div>`).join('') || '<div class="empty">'+icon('bell')+'<span>Пока пусто</span></div>';
    };
    panel.innerHTML = `
      <div class="notif-panel__h">${icon('bell')} Уведомления <span class="spacer"></span>
        <button class="btn btn--ghost btn--sm" id="nf-readall">Прочитать все</button></div>
      <div class="notif-tabs">${nfCats.map(([k,label])=>{
        const cnt = k==='all' ? nfAll.length : k==='new' ? nfAll.filter(n=>!(n.read||{})[u.id]).length : nfAll.filter(n=>nfCat(n)===k).length;
        return `<button type="button" class="chip ${k===nfTab?'on':''}" data-nf-tab="${k}">${label}${cnt?` <span class="faint">${cnt}</span>`:''}</button>`;
      }).join('')}</div>
      <div class="notif-list">${nfListHtml()}</div>
      <div style="padding:10px 14px;border-top:1px solid var(--border)"><button class="btn btn--ghost btn--sm btn--block" id="nf-open-tickets">${icon('tickets')} ${isStaff(u.role)?'Все тикеты':'Сообщить о проблеме'}</button></div>`;
    document.body.appendChild(panel);
    panel.addEventListener('click', e=>{
      if (e.target.id==='nf-readall'){ S.notifs.forEach(n=>{ (n.read=n.read||{})[u.id]=true; }); chatForUser(u).forEach(c=>{ (c.unread=c.unread||{})[u.id]=Date.now(); }); u.ticketsReadAt = Date.now(); saveState(); panel.remove(); render(); return; }
      const tabBtn = e.target.closest('[data-nf-tab]');
      if (tabBtn){
        nfTab = tabBtn.dataset.nfTab;
        panel.querySelectorAll('[data-nf-tab]').forEach(b=>b.classList.toggle('on', b===tabBtn));
        const listEl = panel.querySelector('.notif-list');
        if (listEl) listEl.innerHTML = nfListHtml();
        return;
      }
      if (e.target.id==='nf-open-tickets'){ panel.remove(); isStaff(u.role)?go('tickets'):CRM.openTicket(); return; }
      const it = e.target.closest('[data-nf]');
      if (it){
        const n = S.notifs.find(x=>x.id===it.dataset.nf);
        (n.read = n.read||{})[u.id] = true;
        saveState();
        /* Напоминание из колокольчика ведёт в «Напоминания», а не просто
           закрывает панель. Старые записи узнаём по иконке и заголовку. */
        const isReminder = n.kind === 'reminder' || (String(n.icon||'') === 'i-clock' && /^Напоминание\b/.test(String(n.title||'')));
        if (isReminder){
          const reminder = (S.reminders || []).find(r => r.id === n.reminder_id);
          const todoId = reminder && reminder.todo_id;
          panel.classList.add('closing');
          setTimeout(()=>{
            panel.remove();
            go('settings','reminders');
            if (todoId) setTimeout(()=>{
              const row = document.querySelector(`[data-td-id="${todoId}"]`);
              if (!row) return;
              try { row.scrollIntoView({ block:'center', behavior:'smooth' }); } catch(e){}
              row.classList.add('td-flash');
              setTimeout(()=>row.classList.remove('td-flash'), 1250);
            }, 300);
          }, 170);
          return;
        }
        if (n.bc){
          it.classList.toggle('bc-open');
          const bx = it.querySelector('.nf-bc');
          if (bx) bx.style.maxHeight = it.classList.contains('bc-open') ? '220px' : '';
          return;
        }
        /* Маршрутизация клика по типу/иконке уведомления */
        const ic = String(n.icon||'').replace('i-','');
        const t = String(n.title||'');
        if (t.startsWith('Доступна версия')) checkUpdates(true);
        else if (ic === 'tickets' || /тикет|заявк/i.test(t)) go('tickets');
        else if (ic === 'orders' || /AW-/.test(t)) go('orders');
        else if (ic === 'chats' || ic === 'chat') go('chats');
        else if (ic === 'clients') go('clients');
        else if (ic === 'executors' || /исполнител/i.test(t)) go('executors');
        panel.remove(); render();
      }
    });
    let closed = false;
    const closePanel = (delay=180) => {
      if (closed) return; closed = true;
      panel.classList.add('closing');
      setTimeout(()=>{ panel.remove(); document.removeEventListener('mousedown', h); }, delay);
    };
    window.__closeNotifPanel = closePanel;
    function h(e){ if (!panel.contains(e.target) && !(e.target.closest && e.target.closest('#btn-bell'))) closePanel(); }
    setTimeout(()=>document.addEventListener('mousedown', h), 50);
  }

  /* ---------- Баланс: история списаний и начислений ---------- */
  function showBalanceHistory(){
    const u = user();
    if (!u) return;
    const staff = isStaff(u.role);
    const ops = [];
    if (staff){
      /* Стафф видит деньги платформы: аудит + финансовые события заказов. */
      noDemo(S.audit || []).forEach(a => {
        const txt = a.action || '';
        if (/начислен|начисление|платёж|платеж|оплат|списани|баланс/i.test(txt)){
          ops.push({ t:a.t, kind: /списани|платёж|платеж|оплат/.test(txt) ? 'out' : 'in', text: txt, user:a.user });
        }
      });
      noDemo(S.orders || []).forEach(o => {
        (o.history || []).forEach(h => {
          const txt = h.txt || '';
          if (/начислен|заработок|оплата|платёж|платеж|списани|аннулирован/i.test(txt)){
            ops.push({ t:h.t, kind: /списани|аннулирован|платёж|платеж|оплат/.test(txt) ? 'out' : 'in',
              text: (o.order_id ? o.order_id + ': ' : '') + txt, user: (clientById(o.client_id) || {}).full_name || '' });
          }
        });
      });
    } else {
      /* Личная история: только свои заказы, выплаты и штрафы. Раньше в
         плашке были чужие операции, а итог — общий баланс платформы,
         поэтому цифра не сходилась с профилем. */
      noDemo(S.orders || []).forEach(o => {
        if (!(o.executors || []).some(e => e.uid === u.id)) return;
        (o.history || []).forEach(h => {
          const txt = h.txt || '';
          if (!/начислен|заработок|оплат|платёж|платеж|выплат|аннулирован|корректировк|вычитка/i.test(txt)) return;
          ops.push({ t:h.t, kind: /начислен|заработок|возврат/i.test(txt) ? 'in' : 'out',
            text: (o.order_id ? o.order_id + ': ' : '') + txt, user:'' });
        });
      });
      (S.fines || []).filter(f => f.uid === u.id).forEach(f => {
        ops.push({ t:f.created_at, kind:'out', text:'Штраф: ' + f.reason, user:'' });
        if (f.revoked_at) ops.push({ t:f.revoked_at, kind:'in', text:'Штраф отменён: ' + f.reason, user:'' });
      });
    }
    ops.sort((a,b)=>b.t-a.t);
    const top = ops.slice(0, 20);
    const total = window.Finance ? Finance.balanceOf(u.id) : Math.round(Number(u.ext && u.ext.earned) || 0);
    const totalLabel = 'Мой баланс';
    /* Плашка-панель (как уведомления): открывается под балансом,
       закрывается по клику мимо или по Esc. */
    const oldPanel = document.querySelector('.bal-panel');
    if (oldPanel) oldPanel.remove();
    const panel = document.createElement('div');
    panel.className = 'bal-panel';
    panel.innerHTML = `
      <div class="bal-head">${icon('card')} ${staff ? 'Мой баланс и операции платформы' : 'Моя история баланса'} <span class="spacer"></span>
        <button class="iconbtn bal-close" aria-label="Закрыть">${icon('x','ico-sm')}</button></div>
      <div class="bal-list">${top.length
        ? top.map(op => `<div class="bal-item ${op.kind}"><span class="bal-ico">${icon(op.kind==='out'?'minus':'plus','ico-sm')}</span>
            <span class="bal-main"><span class="t">${esc(op.text)}</span><span class="d">${esc(op.user||'')}${op.user?' · ':''}${fmtDT(op.t)}</span></span></div>`).join('')
        : `<div class="empty">${icon('card')}<span>Операций пока нет</span></div>`}</div>
      <div class="bal-foot"><span>${totalLabel}</span><b>${hideBalance() ? '••••' : fmtMoney(total)}</b></div>
      ${staff ? `<div class="bal-foot bal-foot--sub"><span>Баланс платформы</span><b>${hideBalance() ? '••••' : fmtMoney(platformBalance())}</b></div>` : ''}`;
    document.body.appendChild(panel);
    /* Позиция задаётся в CSS — та же, что у панели уведомлений
       (top от --head-h, right 14px), чтобы плашки стояли ровно друг под другом. */
    panel.querySelector('.bal-close').onclick = () => {
      panel.classList.add('closing');
      setTimeout(()=>panel.remove(), 168);
    };
    let closed = false;
    const close = () => {
      if (closed) return; closed = true;
      panel.classList.add('closing');
      setTimeout(()=>panel.remove(), 168);
      document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k);
    };
    /* Даём внешнему коду (кнопке баланса) штатно закрыть плашку — со снятием слушателей */
    panel.__close = close;
    const h = e => { if (!panel.contains(e.target) && !(e.target.closest && e.target.closest('#net-pill'))) close(); };
    const k = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('mousedown', h);
    document.addEventListener('keydown', k);
  }

  /* Обновить точку онлайн/аватар пользователя в левом меню без перезагрузки */
  function updateSideAvatar(){
    const wrap = document.querySelector('#side-user');
    const box = wrap && wrap.querySelector('.avatar');
    const uu = user();
    if (wrap && box && uu && typeof avatarHTML === 'function'){
      const tmp = document.createElement('div');
      tmp.innerHTML = avatarHTML(uu);
      const nn = tmp.firstElementChild;
      if (nn) wrap.replaceChild(nn, box);
    }
  }
  /* ---------- Авторизация ---------- */
  const EYE_SLASH = '<svg class="input-eye__slash" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.9 1.9 14.1 14.1"/></svg>';
  /* ---------- «Печатает…» (как в ТГ) ----------
     Состояние живёт в localStorage (общее для вкладок) с TTL 5 секунд:
     пока человек набирает, отметка обновляется; перестал — истекает сама. */
  const TYPING_TTL = 5000;
  let __typingMap = {};
  function typingRead(){
    try {
      const raw = localStorage.getItem('aw_typing');
      __typingMap = raw ? (JSON.parse(raw) || {}) : {};
    } catch(e){ __typingMap = {}; }
    const now = Date.now();
    Object.keys(__typingMap).forEach(cid=>{
      const map = __typingMap[cid] || {};
      Object.keys(map).forEach(uid=>{ if (now - map[uid] > TYPING_TTL) delete map[uid]; });
      if (!Object.keys(map).length) delete __typingMap[cid];
    });
    return __typingMap;
  }
  function typingWrite(){
    try { localStorage.setItem('aw_typing', JSON.stringify(__typingMap)); } catch(e){}
    if (typeof window.__typingChanged === 'function') window.__typingChanged();
  }
  function typingSet(chatId, userId){
    if (!chatId || !userId) return;
    typingRead();
    __typingMap[chatId] = __typingMap[chatId] || {};
    __typingMap[chatId][userId] = Date.now();
    typingWrite();
  }
  function typingClear(chatId, userId){
    typingRead();
    if (__typingMap[chatId] && __typingMap[chatId][userId]){
      delete __typingMap[chatId][userId];
      if (!Object.keys(__typingMap[chatId]).length) delete __typingMap[chatId];
      typingWrite();
    }
  }
  function typingWho(chatId, exceptId){
    const map = typingRead()[chatId] || {};
    const now = Date.now();
    return Object.keys(map)
      .filter(uid => uid !== exceptId && now - map[uid] <= TYPING_TTL)
      .map(uid => userById(uid))
      .filter(Boolean);
  }
  function typingShortName(full){
    const parts = String(full||'').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'Кто-то';
    /* Юрлица: «ИП Иванов», «ООО «Медиа-Лайн»» — берём два первых слова */
    if (parts.length > 1 && /^(ИП|ООО|АО|ЗАО|ПАО|НКО|ФГУП|МУП)$/i.test(parts[0])) return parts.slice(0,2).join(' ');
    return parts[0];
  }
  function typingLabel(list){
    if (!list || !list.length) return '';
    const names = list.map(x => typingShortName(x.full_name));
    if (names.length === 1) return names[0] + ' печатает';
    if (names.length === 2) return names[0] + ' и ' + names[1] + ' печатают';
    return 'Несколько человек печатают';
  }

  /* ---------- Регистрация по приглашению ---------- */
  function parseToken(){
    const m = (location.hash||'').match(/join\?.*token=([A-Za-z0-9]+)/);
    return m ? m[1] : null;
  }
  /* Реферальный код из ссылки: #/join?ref=CODE */
  function parseRef(){
    const m = (location.hash||'').match(/[?&]ref=([^&\s]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  }
  /* Демо-вход: ровно ОДИН аккаунт на роль (клиенты тоже), с учётом скрытых ролей */
  function demoChipsFor(tab){
    const order = (tab === 'client') ? ['client','executor'] : ['admin','top_manager','manager','executor'];
    const hidden = (S.settings && S.settings.demoHiddenRoles) || [];
    return order.filter(r => !hidden.includes(r))
      .map(r => noDemo(S.users).find(u => u.role === r))
      .filter(Boolean);
  }
  const MASCOT_ROBOT_SVG = `<svg class="mascot-svg" viewBox="0 0 180 200" role="img" aria-label="Робот"><ellipse cx="90" cy="190" rx="50" ry="6" fill="#202124" opacity=".12"/>
  <g stroke="none">
    <circle cx="90" cy="22" r="5" fill="var(--accent)"/><circle cx="99" cy="25" r="5" fill="color-mix(in srgb,var(--accent) 62%,#fff)"/>
    <circle cx="90" cy="32" r="5" fill="color-mix(in srgb,var(--accent) 34%,#fff)"/><circle cx="81" cy="25" r="5" fill="var(--accent-2,var(--accent))"/>
  </g>
  <g stroke="var(--mascot-line,#3b3155)" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">
    <path d="M90 50V31" fill="none"/>
    <rect class="m-ear" x="14" y="82" width="15" height="40" rx="7.5" fill="var(--accent)"/>
    <rect class="m-ear" x="151" y="82" width="15" height="40" rx="7.5" fill="var(--accent-2,var(--accent))"/>
    <rect x="30" y="56" width="120" height="88" rx="30" fill="#fff"/>
    <rect x="46" y="73" width="88" height="54" rx="21" fill="var(--mascot-screen,color-mix(in srgb,var(--accent) 16%,#fff))" stroke="none"/>
    <ellipse cx="58" cy="115" rx="7.5" ry="4.3" fill="var(--mascot-cheek)" opacity="var(--mascot-cheek-op,.55)" stroke="none"/>
    <ellipse cx="122" cy="115" rx="7.5" ry="4.3" fill="var(--mascot-cheek)" opacity="var(--mascot-cheek-op,.55)" stroke="none"/>
    <path d="M60 81c5-4 11-4 16 0M104 81c5-4 11-4 16 0" fill="none" stroke="var(--mascot-brow,#4a3563)" stroke-width="2.8"/>
    <g class="m-eyes">
      <ellipse cx="70" cy="96" rx="9.5" ry="12" fill="var(--mascot-eye,#202124)" stroke="none"/>
      <ellipse cx="110" cy="96" rx="9.5" ry="12" fill="var(--mascot-eye,#202124)" stroke="none"/>
      <circle cx="73" cy="91" r="3" fill="var(--mascot-pupil,#fff)" stroke="none"/>
      <circle cx="113" cy="91" r="3" fill="var(--mascot-pupil,#fff)" stroke="none"/>
    </g>
    <!-- Фирменные губки «:3»: ровные лепестки-губы, как повёрнутая тройка -->
    <g class="m-kitty-mouth" >
      <path d="M81.4 109.2c1.7 5 5.4 5 8.6.2 3.2 4.8 6.9 4.8 8.6-.2" fill="none" stroke="var(--mascot-mouth,#5a3f78)" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
    <rect x="44" y="146" width="92" height="44" rx="20" fill="#fff"/>
    <circle cx="66" cy="168" r="5" fill="var(--accent)" stroke="none"/>
    <circle cx="82" cy="168" r="5" fill="color-mix(in srgb,var(--accent) 62%,#fff)" stroke="none"/>
    <circle cx="98" cy="168" r="5" fill="color-mix(in srgb,var(--accent) 34%,#fff)" stroke="none"/>
    <circle cx="114" cy="168" r="5" fill="var(--accent-2,var(--accent))" stroke="none"/>
    <path d="M59 150c-8 2-13 8-14 16M121 150c8 2 13 8 14 16" fill="none"/>
    <path d="M72 190v4M108 190v4" fill="none"/>
  </g>
  </svg>`;
  const MASCOT_ROBOT_ERROR_SVG = `<svg class="mascot-svg" viewBox="0 0 180 200" role="img" aria-label="Растерянный робот"><ellipse cx="90" cy="190" rx="50" ry="6" fill="#202124" opacity=".12"/>
  <g stroke="none">
    <circle cx="90" cy="22" r="5" fill="var(--accent)"/><circle cx="99" cy="25" r="5" fill="color-mix(in srgb,var(--accent) 62%,#fff)"/>
    <circle cx="90" cy="32" r="5" fill="color-mix(in srgb,var(--accent) 34%,#fff)"/><circle cx="81" cy="25" r="5" fill="var(--accent-2,var(--accent))"/>
  </g>
  <g stroke="var(--mascot-line,#3b3155)" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">
    <path d="M90 50V31" fill="none"/>
    <rect class="m-ear" x="14" y="82" width="15" height="40" rx="7.5" fill="var(--accent)"/>
    <rect class="m-ear" x="151" y="82" width="15" height="40" rx="7.5" fill="var(--accent-2,var(--accent))"/>
    <rect x="30" y="56" width="120" height="88" rx="30" fill="#fff"/>
    <rect x="46" y="73" width="88" height="54" rx="21" fill="var(--mascot-screen,color-mix(in srgb,var(--accent) 16%,#fff))" stroke="none"/>
    <ellipse cx="58" cy="115" rx="7.5" ry="4.3" fill="var(--mascot-cheek)" opacity="var(--mascot-cheek-op,.55)" stroke="none"/>
    <ellipse cx="122" cy="115" rx="7.5" ry="4.3" fill="var(--mascot-cheek)" opacity="var(--mascot-cheek-op,.55)" stroke="none"/>
    <path d="M58 82c5-4 10-3 15 2M107 84c5-5 10-6 15-2" fill="none" stroke="var(--mascot-brow,#4a3563)" stroke-width="2.8"/>
    <g class="m-eyes">
      <ellipse cx="70" cy="98" rx="8.6" ry="10.6" fill="var(--mascot-eye,#202124)" stroke="none"/>
      <ellipse cx="110" cy="98" rx="8.6" ry="10.6" fill="var(--mascot-eye,#202124)" stroke="none"/>
      <circle cx="73" cy="94" r="2.8" fill="var(--mascot-pupil,#fff)" stroke="none"/>
      <circle cx="113" cy="94" r="2.8" fill="var(--mascot-pupil,#fff)" stroke="none"/>
    </g>
    <!-- Мигание бантиком: вместо глаз на миг появляются «> <» -->
    <g class="m-blink">
      <path d="M66.4 91.4l7.2 6.6-7.2 6.6" fill="none" stroke="var(--mascot-eye,#202124)" stroke-width="4.8" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M113.6 91.4l-7.2 6.6 7.2 6.6" fill="none" stroke="var(--mascot-eye,#202124)" stroke-width="4.8" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
    <path d="M74 114c5-5 8.6 5 14 0s9 5 14 0" fill="none" stroke="var(--mascot-mouth,#5a3f78)" stroke-width="3.8"/>
    <path d="M128 82c-4 6-3 12 1 12 4 0 5-6 1-12Z" fill="var(--accent-2,var(--accent))" stroke="var(--mascot-line,#3b3155)" stroke-width="2"/>
    <rect x="44" y="146" width="92" height="44" rx="20" fill="#fff"/>
    <circle cx="66" cy="168" r="5" fill="var(--accent)" stroke="none"/>
    <circle cx="82" cy="168" r="5" fill="color-mix(in srgb,var(--accent) 62%,#fff)" stroke="none"/>
    <circle cx="98" cy="168" r="5" fill="color-mix(in srgb,var(--accent) 34%,#fff)" stroke="none"/>
    <circle cx="114" cy="168" r="5" fill="var(--accent-2,var(--accent))" stroke="none"/>
    <path d="M59 150c-8 2-13 8-14 16M121 150c8 2 13 8 14 16" fill="none"/>
    <path d="M72 190v4M108 190v4" fill="none"/>
  </g>
  </svg>`;
    const mascotHuman = n => (window.MASCOT_HUMAN_SVG && window.MASCOT_HUMAN_SVG[n])
      || `<img class="welcome-mascot welcome-mascot--human" src="assets/mascot-human-${n}.svg" alt="">`;
    function mascotsHTML(cls=''){
    return `<div class="welcome-mascots ${cls}" aria-hidden="true">
      <div class="welcome-mascots__side welcome-mascots__side--left">
        ${mascotHuman(1)}
        ${mascotHuman(3)}
        ${mascotHuman(4)}
      </div>
      <span class="welcome-mascot welcome-mascot--robot mascot-art">${MASCOT_ROBOT_SVG}</span>
      <div class="welcome-mascots__side welcome-mascots__side--right">
        ${mascotHuman(5)}
        ${mascotHuman(2)}
      </div>
    </div>`;
  }
  function renderJoin(inv){
    if (!inv) inv = { token:'', role:'client', limit:0, used:0, revoked:true };
    const st = inviteStatus(inv);
    const stMsg = {
      used:    'Эта ссылка-приглашение уже использована (лимит исчерпан).',
      expired: 'Срок действия ссылки истёк. Попросите новое приглашение.',
      revoked: 'Ссылка отозвана. Попросите новое приглашение.'
    }[st];
    if (st !== 'active'){
      $('#app').innerHTML = `
        <div class="auth">
          <div class="auth__aurora"></div>
          ${appBgCur() !== 'none' ? `<div class="auth__doodles" aria-hidden="true"></div>` : ''}
          <div class="auth__card">
            <div class="auth__logo">${icon('logo-full')}</div>
            <h1 class="auth__title">Приглашение недоступно</h1>
            <p class="small muted" style="text-align:center">${stMsg}</p>
            <button class="btn btn--primary btn--block" style="margin-top:14px" onclick="location.hash=''">${icon('exit')} Ко входу</button>
          </div>
        </div>`;
      return;
    }
    const inviter = inv.referrerId ? userById(inv.referrerId) : (inv.createdBy ? userById(inv.createdBy) : null);
    $('#app').innerHTML = `
      <div class="auth">
        <div class="auth__aurora"></div>
        ${appBgCur() !== 'none' ? `<div class="auth__doodles" aria-hidden="true"></div>` : ''}
        <div class="auth__card auth__card--join">
          <div class="auth__logo">${icon('logo-full')}</div>
          <h1 class="auth__title">Вас пригласили в Audiowizard</h1>
          <p class="auth__sub">${inviter? `Пригласил(а): <b>${esc(inviter.full_name)}</b> · `:''}Роль: <b>${ROLE_LABEL[inv.role]||inv.role}</b>${inv.email? ' · '+esc(inv.email):''}</p>
          <div id="login-error"></div>
          <form id="join-form">
            <div class="field"><label>Имя и фамилия</label>
              <div class="input-wrap">${icon('clients')}<input class="input" id="jf-name" autocomplete="name" placeholder="Иван Петров" style="padding-left:36px"></div></div>
            <div class="field" style="margin-top:10px"><label>Логин</label>
              <div class="input-wrap">${icon('key')}<input class="input" id="jf-login" autocomplete="username" placeholder="ivan" style="padding-left:36px"></div></div>
            <div class="field" style="margin-top:10px"><label>Email</label>
              <div class="input-wrap">${icon('mail')}<input class="input" id="jf-email" type="email" autocomplete="email" placeholder="ivan@mail.ru" value="${esc(inv.email||'')}" style="padding-left:36px"></div></div>
            <div class="field" style="margin-top:10px"><label>Пароль</label>
              <div class="input-wrap has-eye">${icon('lock')}<input class="input" id="jf-pw" type="password" autocomplete="new-password" placeholder="минимум 6 символов" style="padding-left:36px">
                <button type="button" class="input-eye" id="jf-eye" aria-label="Показать пароль">${icon('eye','ico-sm')}</button></div></div>
            <button class="btn btn--primary btn--block" type="submit" style="margin-top:16px">${icon('user-plus')} Создать аккаунт</button>
          </form>
          <p class="small faint" style="text-align:center;margin-top:12px"><a href="#" id="join-cancel">Отмена — ко входу</a></p>
        </div>
      </div>`;
    const eye = $('#jf-eye'); let shown=false;
    eye.onclick = ()=>{ shown=!shown; $('#jf-pw').type = shown?'text':'password'; };
    $('#join-cancel').onclick = e=>{ e.preventDefault(); location.hash=''; };
    $('#join-form').onsubmit = async e=>{
      e.preventDefault();
      const name = $('#jf-name').value.trim();
      const login = norm($('#jf-login').value);
      const email = norm($('#jf-email').value);
      const pw = $('#jf-pw').value;
      if (!name || !login || !email || !pw){ $('#login-error').innerHTML = `<div class="auth-error">${icon('info')} Заполните все поля</div>`; return; }
      if (pw.length < 6){ $('#login-error').innerHTML = `<div class="auth-error">${icon('info')} Пароль — минимум 6 символов</div>`; return; }
      if (S.users.some(x=>norm(x.username)===login)){ $('#login-error').innerHTML = `<div class="auth-error">${icon('x-c','ico-sm')} Логин уже занят</div>`; return; }
      if (S.users.some(x=>norm(x.email)===email)){ $('#login-error').innerHTML = `<div class="auth-error">${icon('x-c','ico-sm')} Email уже используется</div>`; return; }
      /* Повторная проверка токена: мог быть использован между открытием и отправкой */
      if (!inviteValid(inv)){ renderJoin(inv); return; }
      const nu = { id:uid(), username:login, email, role:inv.role, full_name:name,
        phone:'', about:'', mode:'system', accent:'violet', is_online:true, avatar:'',
        consent_marketing:false, tour_completed:false, created_at:Date.now(),
        ext:{ status:'active', workStatus:'work' } };
      try { await pwSet(nu, pw); } catch(err){ nu.pw = pw; }
      S.users.push(nu);
      /* Приглашение по токену → тоже считается рефералом пригласившего */
      if (inv.token){ consumeInvite(inv.token, nu.id); }
      const refOwnerId = inv.referrerId || inv.createdBy || null;
      if (refOwnerId && refOwnerId !== nu.id){
        try { addReferral(nu.id, refOwnerId, inv.token ? 'invite' : 'link'); } catch(e){}
      }
      logAudit('Регистрация по приглашению: '+name+' ('+ROLE_LABEL[inv.role]+')','Авторизация');
      saveState();
      /* Найдём создателя приглашения и уведомим его */
      const creator = inv.createdBy ? userById(inv.createdBy) : null;
      if (creator && typeof pushNotifTo==='function') pushNotifTo(creator, 'Приглашение принято', name+' зарегистрировался(лась) как '+ROLE_LABEL[inv.role], 'i-user-plus');
      doLogin(nu.id);
    };
  }

  function renderLogin(tab='staff'){
    $('#app').innerHTML = `
      <div class="auth">
        <div class="auth__aurora"></div>
        ${appBgCur() !== 'none' ? `<div class="auth__doodles" aria-hidden="true"></div>` : ''}
        <div class="auth__card">
          <div class="auth__logo">${icon('logo-full')}</div>
          <h1 class="auth__title">Audiowizard Workspace</h1>
          <p class="auth__sub">Единая платформа для работы с контентом</p>
          <div class="tabs" style="margin-bottom:16px">
            <button class="tab ${tab==='staff'?'on':''}" data-tab="staff">${icon('lock','ico-sm')} Сотрудник</button>
            <button class="tab ${tab==='client'?'on':''}" data-tab="client">${icon('clients','ico-sm')} Клиентский портал</button>
          </div>
          <div id="login-error"></div>
          <form id="login-form" autocomplete="off">
            <div class="field"><label>Логин или Email</label>
              <div class="input-wrap">${icon('clients')}<input class="input" id="lg" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="логин или email" value="${esc(S.rememberedLogin||'')}" style="padding-left:36px"></div></div>
            <div class="field" style="margin-top:12px"><label>Пароль</label>
              <div class="input-wrap has-eye">${icon('key')}<input class="input" id="pw" type="password" autocomplete="current-password" placeholder="••••••••" style="padding-left:36px">
                <button type="button" class="input-eye" id="eye" aria-label="Показать пароль">${icon('eye','ico-sm')}${EYE_SLASH}</button></div></div>
            <div class="auth__foot-row">
              <label class="check"><input type="checkbox" id="remember" ${S.rememberedLogin?'checked':''}><span class="box"><svg><use href="#i-check-c"/></svg></span><span class="small muted">Запомнить меня</span></label>
              <a href="#" id="forgot">Забыли пароль?</a>
            </div>
            <button class="btn btn--primary btn--block" type="submit" style="margin-top:16px">${icon('exit')} Войти</button>
          </form>
          <div class="auth__demo" id="demo-block" style="display:${S.settings.demoEnabled!==false?'':'none'}">
            <div class="auth__demo-label"><span>Демо-вход</span><span class="badge c-gray">включён админом</span></div>
            <div id="demo-chips">
              ${demoChipsFor(tab).map(u=>`<button type="button" class="demo-chip" data-demo="${u.id}" title="${esc(u.full_name)} · ${esc(u.email)}">${avatarHTML(u,'avatar--sm')} ${esc(u.full_name.split(' ')[0])} · ${ROLE_LABEL[u.role]}</button>`).join('')}
            </div>
          </div>
          <p class="small faint" style="text-align:center;margin-top:16px">Входя, вы принимаете <a href="#" data-legal="Пользовательское соглашение">Условия сервиса</a> и <a href="#" data-legal="Политика конфиденциальности">Политику конфиденциальности</a></p>
        </div>
      </div>`;

    $$('.tab', $('#app')).forEach(t=>t.onclick=()=>{
      // плавное переключение вкладки: fade-slide контента демо-чипов, без перерисовки карточки
      document.querySelectorAll('.auth__card .tab').forEach(x=>x.classList.toggle('on', x===t));
      const isClient = t.dataset.tab === 'client';
      /* Одинаковое число чипов на обеих вкладках — карточка не меняет высоту */
      const chips = demoChipsFor(isClient ? 'client' : 'staff');
      const block = document.querySelector('#demo-chips');
      if (!block || S.settings.demoEnabled === false) return;
      block.style.transition = 'opacity 0.18s var(--ease), transform 0.18s var(--ease)';
      block.style.opacity = '0'; block.style.transform = 'translateY(6px)';
      setTimeout(()=>{
        const uniq = []; const seen = new Set();
        chips.forEach(u => { if (!seen.has(u.id)) { seen.add(u.id); uniq.push(u); } });
        block.innerHTML = uniq.map(u=>`<button type="button" class="demo-chip" data-demo="${u.id}" title="${esc(u.full_name)} · ${esc(u.email)}">${avatarHTML(u,'avatar--sm')} ${esc(u.full_name.split(' ')[0])} · ${ROLE_LABEL[u.role]}</button>`).join('');
        block.querySelectorAll('.demo-chip').forEach(c=>c.onclick=()=>doLogin(c.dataset.demo, true));
        block.style.opacity = '1'; block.style.transform = 'none';
        document.querySelector('#login-error').innerHTML = '';
      }, 190);
    });
    $$('.demo-chip', $('#app')).forEach(c=>c.onclick=()=>doLogin(c.dataset.demo, true));
    /* Документы доступны и до входа: открываем текстом, без перехода на #/docs */
    $$('[data-legal]', $('#app')).forEach(a=>{
      a.onclick = (e)=>{ e.preventDefault(); openLegalDoc(a.dataset.legal); };
    });
    {
      const block = document.querySelector('#demo-chips');
      const demo = document.querySelector('.auth__demo');
      if (block && demo) demo.classList.toggle('no-chips', !block.children.length);
    }
    /* Если карточка входа целиком уместилась — она не должна скроллиться:
       автоскролл оставляем только когда контент реально не влезает. */
    {
      const fitCard = () => {
        const card = document.querySelector('.auth__card');
        if (!card) return;
        card.classList.toggle('auth__card--fit', card.scrollHeight <= card.clientHeight + 1);
      };
      fitCard();
      window.addEventListener('resize', fitCard, { passive: true });
    }
    $('#forgot').onclick = e=>{ e.preventDefault(); toast('Ссылка для восстановления отправлена на почту (демо)','info'); };
    let shown = false;
    const paintEye = () => {
      /* Только переключаем класс: узел штриха остаётся нетронутым, поэтому
         transition stroke-dashoffset плавно прочерчивает линию в обе стороны.
         (i-eye-off в спрайте идентичен i-eye — крестик и есть этот штрих.) */
      const btn = $('#eye');
      btn.classList.toggle('is-off', shown);
      btn.setAttribute('aria-label', shown ? 'Скрыть пароль' : 'Показать пароль');
    };
    paintEye();
    $('#eye').onclick = ()=>{ shown = !shown; $('#pw').type = shown ? 'text' : 'password'; paintEye(); };
    $('#login-form').onsubmit = async e=>{
      e.preventDefault();
      const lg = norm($('#lg').value), pw = $('#pw').value;
      const u2 = S.users.find(x=>norm(x.username)===lg||norm(x.email)===lg);
      /* Сверка через PBKDF2: в сохранении нет открытого пароля. */
      let pwOk = false;
      if (u2){ try { pwOk = await pwVerify(u2, pw); } catch(err){ pwOk = false; } }
      if (!u2 || !pwOk){ $('#login-error').innerHTML = `<div class="auth-error">${icon('x-c','ico-sm')} Неверный логин или пароль</div>`; return; }
      if (u2.role==='client' && tab==='staff' || ['admin','top_manager','manager'].includes(u2.role) && tab==='client'){
        $('#login-error').innerHTML = `<div class="auth-error">${icon('info')} Это ${ROLE_LABEL[u2.role].toLowerCase()} — выберите соответствующую вкладку входа</div>`; return;
      }
      if (u2.ext && u2.ext.status === 'blacklisted'){
        $('#login-error').innerHTML = `<div class="auth-error">${icon('x-c','ico-sm')} Аккаунт заблокирован администратором (чёрный список)</div>`; return;
      }
      if ($('#remember').checked) S.rememberedLogin = u2.username; else S.rememberedLogin = null;
      doLogin(u2.id);
    };
  }

  function doLogin(uidv, demo=false){
    if (demo && S.settings.demoEnabled === false){ toast('Демо-вход отключён администратором', 'warn'); return; }
    const u2 = userById(uidv);
    if (!u2) return;
    /* Чёрный список: вход запрещён в любом виде (форма, демо, восстановление сессии) */
    if ((u2.ext && u2.ext.status === 'blacklisted')){
      toast('Аккаунт заблокирован — доступ запрещён (ЧС)', 'err');
      S.currentUserId = null; S.rememberedLogin = null;
      try { sessionStorage.removeItem('aw_uid'); } catch(e){}
      saveState();
      render();
      return;
    }
    S.currentUserId = uidv;
    try { sessionStorage.setItem('aw_uid', uidv); } catch(e){}
    /* Сетевой статус при входе уважает рабочий: «Не работаю» = офлайн,
       «Работаю»/по умолчанию = онлайн. */
    u2.is_online = u2.ext && u2.ext.workStatus === 'not_working' ? false : true;
    logAudit(demo ? `Демо-вход: ${u2.full_name}` : `Вход: ${u2.full_name}`, 'Авторизация');
    saveState();
    applyTheme(u2.mode, u2.accent);
    /* Полноэкранный режим запоминается между входами: если был включён,
       возвращаемся в него В ЖЕСТЕ входа (клик — это user gesture для requestFullscreen).
       render() затем просто применит класс zen, не запрашивая fullscreen дважды. */
    if (prefsFor(u2).zen){
      try { if (typeof requestFs === 'function') requestFs(); } catch(e){}
    }
    toast(`Добро пожаловать, ${u2.full_name.split(' ')[0]}!`, 'ok');
    go('dash');
    setTimeout(()=>{
      if (!u2.tour_completed) offerOnboarding();
      else checkProfileCompleteness();
    }, 400);
  }

  /* ---------- Звук новых сообщений ---------- */
  let __msgAudioCtx = null;
  /* Ненавязчивый двухнотный «тик» (WebAudio, без внешних файлов) */
  function playMsgSound(){
    try{
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      __msgAudioCtx = __msgAudioCtx || new AC();
      const ctx = __msgAudioCtx;
      if (ctx.state === 'suspended'){ ctx.resume(); }
      const t0 = ctx.currentTime;
      const note = (freq, start, dur, vol) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine'; osc.frequency.value = freq;
        gain.gain.setValueAtTime(0, t0 + start);
        gain.gain.linearRampToValueAtTime(vol, t0 + start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0006, t0 + start + dur);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(t0 + start); osc.stop(t0 + start + dur + 0.03);
      };
      note(880, 0, 0.09, 0.2);
      note(1245, 0.07, 0.11, 0.15);
    }catch(e){}
  }
  /* Звук включён для чата? (по умолчанию — да, отключается в шапке) */
  function chatSoundOn(ch){
    if (!ch) return false;
    if (ch.soundOff) return false;
    if (S.settings && S.settings.soundEnabled === false) return false;
    return true;
  }

  /* Сообщить о проблеме: форма → тикет */
  function reportProblem(){
    openWinModal({ narrow:true, title:'Сообщить о проблеме',
      body:`<div class="stack" style="gap:12px">
        <div class="field"><label>Что случилось</label><input class="input" id="rp-subject" placeholder="Коротко: что сломалось"></div>
        <div class="field"><label>Подробности</label><textarea class="input" id="rp-msg" rows="4" placeholder="Шаги, ожидание и факт — что хотели и что получилось"></textarea></div>
        <div class="field">
          <label>Скриншот или файл</label>
          <label class="file-btn" for="rp-file">${icon('clip')} <span>Выбрать файл</span></label>
          <button type="button" class="btn btn--ghost btn--sm" id="rp-shot" style="margin-left:6px">${icon('clip')} Сделать снимок</button>
          <input class="input" type="file" id="rp-file" accept="image/*,.pdf,.zip,.doc,.docx,.xls,.xlsx,.txt" multiple hidden>
          <div id="rp-files" class="stack" style="gap:4px;margin-top:6px"></div>
          <p class="small faint">Файлы добавляются в тикет локально (до ~4 МБ каждый).</p>
        </div>
        <p class="small faint">Обращение попадёт к администратору как тикет.</p>
      </div>`,
      footer:`<button class="btn btn--ghost" data-x>Отмена</button><button class="btn btn--primary" data-send>Отправить</button>`,
      onMount:(m2,c2)=>{
        const files = [];
        const fList = m2.querySelector('#rp-files');
        const fInp = m2.querySelector('#rp-file');
        if (fInp) fInp.addEventListener('change', ()=>{
          [...(fInp.files||[])].forEach(f=>{
            if (f.size > 4*1024*1024){ toast('Файл слишком большой (лимит 4 МБ)','warn'); return; }
            const fr = new FileReader();
            fr.onload = ()=>{
              const item = { name: f.name, type: f.type, size: f.size, dataUrl: String(fr.result) };
              files.push(item);
              const row = document.createElement('div');
              row.className = 'rp-file-row';
              const preview = /^image\//.test(f.type) ? `<img src="${item.dataUrl}" alt="" style="max-width:56px;max-height:42px;border-radius:6px;object-fit:cover">` : '';
              row.innerHTML = preview + `<span class="small" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(f.name)}</span><button type="button" class="iconbtn" title="Убрать">${icon('x','ico-sm')}</button>`;
              row.querySelector('button').onclick = ()=>{ row.remove(); files.splice(files.indexOf(item),1); };
              fList.appendChild(row);
            };
            fr.readAsDataURL(f);
          });
          fInp.value = '';
        });
        const shotBtn = m2.querySelector('#rp-shot');
        if (shotBtn) shotBtn.onclick = ()=>{ if (!window.CaptureStudio) return; CaptureStudio.shotToFile(file=>{ const dt=new DataTransfer(); dt.items.add(file); fInp.files=dt.files; fInp.dispatchEvent(new Event('change')); }); };
        m2.querySelector('[data-send]').onclick = ()=>{
          const sub = m2.querySelector('#rp-subject').value.trim();
          const msg = m2.querySelector('#rp-msg').value.trim();
          if (!sub){ toast('Опишите проблему в заголовке','warn'); return; }
          S.tickets.unshift({ id:uid(), user_id:user().id, subject:sub, message:msg||sub, order_id:null, status:'new', created_at:Date.now(), resolved_at:null, attachments: files.length ? files : undefined });
          logAudit('Обращение отправлено: '+sub + (files.length ? ' (+'+files.length+' файл(ов))' : ''), 'Тикет'); saveState(); c2();
          toast('Спасибо! Обращение отправлено администратору','ok');
        };
      } });
  }

  /* Полноэкранный режим: меню и топбар скрыты, выход — плавающая кнопка или Esc */
let zenAvatar = null;
  let zenDrag = null;
  let zenDragInit = false;
  let zenSuppressClick = false; /* подавляет клик сразу после перетаскивания */

  /* ---------- Полноэкранный режим браузера (синхронизирован с zen) ---------- */
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement || null;
  /* Keyboard Lock (Chromium): в полном экране забираем Esc у браузера — иначе
     он выходит из фуллскрина сам, и Esc «съедается» до того, как приложение
     закроет глобальный поиск. С блокировкой Esc приходит в наш обработчик,
     а выход из режима — только по нашему решению. В браузерах без поддержки
     (Safari/Firefox) всё работает как раньше — мягкий фолбэк. */
  function lockEsc(){
    try{
      if (navigator.keyboard && navigator.keyboard.lock){
        const p = navigator.keyboard.lock(['Escape']);
        if (p && p.catch) p.catch(()=>{});
        return true;
      }
    }catch(e){}
    return false;
  }
  function unlockEsc(){
    try{ if (navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock(); }catch(e){}
  }
  function requestFs(){
    if (window.matchMedia && window.matchMedia('(max-width:960px)').matches) return;
    try{
      const el = document.documentElement;
      const fn = el.requestFullscreen || el.webkitRequestFullscreen;
      if (!fn) return;
      const r = fn.call(el);
      if (r && r.then){
        /* Блокировку просим только после успешного входа: до фуллскрина
           браузер её отклоняет. */
        r.then(()=> lockEsc()).catch(()=>{});
      } else {
        setTimeout(lockEsc, 60);
      }
    }catch(e){}
  }
  function exitFs(){
    unlockEsc();
    try{
      const fn = document.exitFullscreen || document.webkitExitFullscreen;
      if (fn && fsEl()){ const r = fn.call(document); if (r && r.catch) r.catch(()=>{}); }
    }catch(e){}
  }

  /* Открытый «слой» поверх приложения: палитра глобального поиска, выпадашки,
     модалка. Esc сначала гасит такой слой и только потом трогает режим.
     Класс .closing тоже считается — запрос из браузера может прийти раньше,
     чем оверлей доиграет анимацию закрытия. */
  function overlayOpen(){
    return !!document.querySelector('.palette-mask, .head-search-dd, .dd, .modal-mask');
  }

  function applyZen(on, opts = {}){
    /* На мобильном полноэкранный режим не используется: даже сохранённый
       zen снимаем, чтобы меню и топбар не пропадали. */
    if (on && window.matchMedia && window.matchMedia('(max-width:960px)').matches){
      try { prefsFor().zen = false; saveState(); } catch(e){}
      on = false;
    }
    /* На время смены режима гасим переходы шапки и чатовых плашек:
       иначе они «телепортируются» к поиску, пока .head меняет left. */
    document.body.classList.add('zen-toggling');
    clearTimeout(window.__zenToggleT);
    window.__zenToggleT = setTimeout(()=>document.body.classList.remove('zen-toggling'), 380);
    document.body.classList.toggle('zen', on);
    try { window.__syncChatPads && window.__syncChatPads(); } catch(e){}
    if (on){
      /* Геометрия поля ввода стабилизируется после анимации zen — привязываем
         аватар к полю ещё раз, иначе он «отрывается» при входе и скролле. */
      [420, 800].forEach(d => setTimeout(() => {
        try { window.__syncChatPads && window.__syncChatPads(); } catch(e){}
      }, d));
    }
    /* Режим меняет геометрию ленты (паддинги/высоту) — пересчитываем
       естественные позиции дат, иначе «залипшей» считалась не та дата. */
    requestAnimationFrame(() => { try { window.__cacheDaySepTops && window.__cacheDaySepTops(); } catch(e){} });
    /* Включаем/выключаем настоящий полноэкранный режим браузера.
       При восстановлении состояния на старте (без жеста пользователя)
       запрос пропускаем — браузер всё равно его отклонит. */
    if (!opts.skipFullscreen){ on ? requestFs() : exitFs(); }
    /* Анимация перехода — на CSS: шапка с плашками плавно гаснет и появляется
       (opacity .3s), парящее меню слева выезжает за левый край и въезжает
       обратно (transform .3s, правило body.zen .side). Скролл-растворение
       плашек на время режима замораживаем, чтобы оно не конфликтовало
       с фейдом шапки. */
    window.__pillsFrozen = on;
    if (!on){
      /* Выход: возвращаем плашкам управление скроллом. Видимость определяет
         позиция скролла (у верха — видны, глубже — растворены), а не
         принудительный reveal — иначе после выхода из фуллскрина плашки
         «выскакивали» даже на прокрученной странице. */
      if (typeof window.__pillsHandler === 'function') window.__pillsHandler();
    } else if (window.__pTarget !== undefined){
      /* Вход: уводим плашки в растворение синхронно с фейдом шапки */
      window.__pTarget = 1;
    }
    if (zenAvatar){ zenAvatar.remove(); zenAvatar = null; }
    if (on){
      /* Перед входом в полноэкранный режим запоминаем высоту чатов:
         при выходе вернём ровно её, чтобы плашки не «растягивались вниз»
         (повторный пересчёт fitChats даёт другие пиксели из-за осевшего
         лейаута/скроллбара). */
      const vw = document.querySelector('.view--chats');
      window.__preZenChatsH = vw ? vw.style.getPropertyValue('--chats-h') : '';
      window.__preZenWin = { w: window.innerWidth, h: window.innerHeight };
      if (!zenDragInit){ initZenDrag(); zenDragInit = true; }
    }
    if (!on){
      /* Выход: возвращаем запомненную высоту чатов 1:1. */
      if (window.__preZenChatsH){
        const vw = document.querySelector('.view--chats');
        if (vw) vw.style.setProperty('--chats-h', window.__preZenChatsH);
      }
      window.__preZenChatsH = '';
      /* Если размер окна не менялся — оставляем ровно ту высоту, что была до
         zen (пересчёт давал +6px, и низ «уезжал» вниз). Пересчитываем только
         когда окно действительно изменилось. */
      const win0 = window.__preZenWin;
      window.__preZenWin = null;
      /* Выход из фуллскрина: плашки сверху с поиском плавно проявляются
         (раньше они оставались растворёнными — отрисовка шла по scrollY). */
      try { if (typeof window.__pillsReset === 'function') window.__pillsReset(); } catch(e){}
      [80, 260].forEach(ms => setTimeout(() => {
        try {
          const sameSize = win0 && win0.w === window.innerWidth && win0.h === window.innerHeight;
          if (!sameSize && window.__fitChatsHandler) window.__fitChatsHandler();
          try { window.__syncChatPads && window.__syncChatPads(); } catch(e){}
        } catch(e){}
      }, ms));
      return;
    }
    const ex = document.createElement('button');
    ex.className = 'zen-avatar';
    ex.title = 'Меню';
    ex.setAttribute('aria-label', 'Меню');
ex.innerHTML = avatarHTML(user(), '');
    ex.onclick = e => { e.stopPropagation(); if (zenSuppressClick) return; userMenu(ex); };
    ex.addEventListener('mousedown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      const r = ex.getBoundingClientRect();
      const dragTimer = setTimeout(() => {
        zenDrag = { sx:e.clientX, sy:e.clientY, ox:r.left, oy:r.top, moved:false };
        ex.style.transition = 'none';
        ex.classList.add('zen-avatar--drag');
        document.body.classList.add('zen-dragging');
        showDropZones();
      }, 150);
      const onUpEarly = () => { clearTimeout(dragTimer); document.removeEventListener('mouseup', onUpEarly); };
      document.addEventListener('mouseup', onUpEarly);
    });
    zenAvatar = ex;
    document.body.appendChild(ex);
    snapToCorner(prefsFor().zenAvatarPos || 'bl', false);
  }

  function snapToCorner(corner, animate){
    if (!zenAvatar) return;
    const aw = 42, gap = 12;
    /* Плавающий аватар в полноэкранном режиме всегда стоит в одном из
       четырёх углов экрана. Позиция «низ по центру» (bc) больше не
       используется: визуально это и было «аватар посередине». */
    const c = (corner === 'tl' || corner === 'tr' || corner === 'bl' || corner === 'br') ? corner : 'bl';
    const left = (c === 'tl' || c === 'bl') ? gap : window.innerWidth - aw - gap;
    const top = (c === 'tl' || c === 'tr') ? gap : window.innerHeight - aw - gap;
    zenAvatar.style.left = left + 'px';
    zenAvatar.style.top = top + 'px';
    /* Иначе вместе с CSS bottom:12px кнопка растягивается по высоте
       (top+bottom без height) и аватар уезжает/перекрывает поле ввода. */
    zenAvatar.style.bottom = 'auto';
    zenAvatar.style.right = 'auto';
    zenAvatar.style.transform = '';
    if (animate){
      zenAvatar.style.transition = 'left .32s var(--ease), top .32s var(--ease), opacity .25s var(--ease), transform .25s var(--ease)';
    } else {
      zenAvatar.style.transition = 'none';
    }
    zenAvatar.style.opacity = '.35';
    zenAvatar.style.cursor = 'grab';
    zenAvatar.dataset.pos = c;
    document.body.classList.toggle('zen-corner-br', c === 'br');
    if (animate) setTimeout(() => { if (zenAvatar) zenAvatar.style.transition = ''; }, 380);
  }

  function initZenDrag(){
    document.addEventListener('mousemove', e => {
      if (!zenDrag || !zenAvatar) return;
      const dx = e.clientX - zenDrag.sx, dy = e.clientY - zenDrag.sy;
      if (Math.abs(dx) + Math.abs(dy) > 4) zenDrag.moved = true;
      if (zenDrag.moved){
        let left = zenDrag.ox + dx, top = zenDrag.oy + dy;
        left = Math.max(8, Math.min(left, window.innerWidth - 52));
        top = Math.max(8, Math.min(top, window.innerHeight - 52));
        zenAvatar.style.left = left + 'px'; zenAvatar.style.top = top + 'px';
        zenAvatar.style.right = 'auto'; zenAvatar.style.bottom = 'auto';
        const corner = (left + 21) < window.innerWidth/2 ? ((top + 21) < window.innerHeight/2 ? 'tl' : 'bl') : ((top + 21) < window.innerHeight/2 ? 'tr' : 'br');
        highlightDropZone(corner);
      }
    });
    /* Завершение перетаскивания: возвращаем аватар в ближайший угол.
       Вызывается и по mouseup, и по blur/visibilitychange/pointercancel —
       иначе отпущенная вне окна мышь оставляла аватар посреди экрана. */
    function endZenDrag(){
      if (!zenDrag || !zenAvatar) return;
      const wasMoved = zenDrag.moved;
      zenDrag = null;
      zenAvatar.classList.remove('zen-avatar--drag');
      document.body.classList.remove('zen-dragging');
      try { hideDropZones(); } catch(e){}
      if (wasMoved){
        zenSuppressClick = true;
        setTimeout(() => { zenSuppressClick = false; }, 100);
        const left = parseFloat(zenAvatar.style.left), top = parseFloat(zenAvatar.style.top);
        const cx = (isNaN(left) ? 12 : left) + 21, cy = (isNaN(top) ? 12 : top) + 21;
        const corner = cx < window.innerWidth/2 ? (cy < window.innerHeight/2 ? 'tl' : 'bl') : (cy < window.innerHeight/2 ? 'tr' : 'br');
        prefsFor().zenAvatarPos = corner; saveState();
        snapToCorner(corner, true);
      } else {
        snapToCorner(prefsFor().zenAvatarPos || 'bl', false);
      }
    }
    document.addEventListener('mouseup', endZenDrag);
    window.addEventListener('blur', endZenDrag);
    document.addEventListener('mouseleave', endZenDrag);
    document.addEventListener('visibilitychange', () => { if (document.hidden) endZenDrag(); });
    document.addEventListener('pointercancel', endZenDrag);
  }

  /* При изменении размеров окна или входе/выходе из полноэкранного режима
     позиция zen-аватара пересчитывается — иначе он «зависает» не в углу. */
  if (!window.__zenResizeBound){
    window.__zenResizeBound = true;
    const re = () => { if (zenAvatar && !zenDrag) snapToCorner(prefsFor().zenAvatarPos || 'bl', false); };
    window.addEventListener('resize', re, { passive: true });
    ['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => document.addEventListener(ev, re));
  }
  function showDropZones(){
    hideDropZones();
    ['bl','br','tr','tl'].forEach(c => {
      const dz = document.createElement('div');
      dz.className = 'zen-dropzone';
      dz.dataset.corner = c;
      const pos = {
        bl:'left:12px;bottom:12px;width:80px;height:80px;border-radius:16px',
        br:'right:12px;bottom:12px;width:80px;height:80px;border-radius:16px',
        tl:'left:12px;top:12px;width:80px;height:80px;border-radius:16px',
        tr:'right:12px;top:12px;width:80px;height:80px;border-radius:16px'
      };
      dz.style.cssText = pos[c] + ';position:fixed;z-index:2098;pointer-events:none;border:2px dashed var(--border-2);background:var(--bg-2);opacity:.4;transition:opacity .25s var(--ease),background .25s var(--ease),border-color .25s var(--ease)';
      document.body.appendChild(dz);
    });
  }
  function hideDropZones(){
    document.querySelectorAll('.zen-dropzone').forEach(el => el.remove());
  }
  function highlightDropZone(corner){
    document.querySelectorAll('.zen-dropzone').forEach(el => {
      const on = el.dataset.corner === corner;
      el.style.opacity = on ? '1' : '.4';
      el.style.background = on ? 'var(--accent-soft)' : 'var(--bg-2)';
      el.style.borderColor = on ? 'var(--accent)' : 'var(--border-2)';
      el.style.borderStyle = on ? 'solid' : 'dashed';
    });
  }
  function toggleZen(){
    if (window.matchMedia && window.matchMedia('(max-width:960px)').matches) return;
    const on = !document.body.classList.contains('zen');
    prefsFor().zen = on; saveState();
    applyZen(on);
    toast(on ? 'Полноэкранный режим: Esc — выход' : 'Обычный режим', 'info');
  }
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !document.body.classList.contains('zen')) return;
    /* Открытый поиск/дропдаун закрывается первым, zen не трогаем */
    if (overlayOpen()){ window.__escLayerAt = Date.now(); return; }
    toggleZen();
  });

  /* Esc в настоящем полном экране браузер забирает себе: событие keydown мы
     получаем, но выйти из фуллскрина силой нельзя. Поэтому при уходе из него
     смотрим, открыт ли слой поверх (глобальный поиск и т.п.): если да — слой
     закрывается, zen остаётся, а полный экран возвращаем на следующем жесте.
     Совсем без слоя Esc действительно выключает и фуллскрин, и zen. */
  let fsRestoreArmed = false;
  function armFsRestore(){
    if (fsRestoreArmed) return;
    fsRestoreArmed = true;
    const back = (ev)=>{
      if (ev && ev.type === 'keydown' && ev.key === 'Escape') return;
      /* Клик по аватару/меню — это выход из zen, возвращать фуллскрин незачем */
      if (ev && ev.type === 'pointerdown' && ev.target && ev.target.closest && ev.target.closest('.zen-avatar, .dd, .modal-mask')) return;
      setTimeout(()=>{
        disarm();
        if (!document.body.classList.contains('zen') || !prefsFor().zen || fsEl()) return;
        requestFs();
      }, 0);
    };
    const disarm = ()=>{
      document.removeEventListener('pointerdown', back, true);
      document.removeEventListener('keydown', back, true);
      fsRestoreArmed = false;
    };
    document.addEventListener('pointerdown', back, true);
    document.addEventListener('keydown', back, true);
  }

  const onFsChange = ()=>{
    if (fsEl()){
      /* В фуллскрине и zen — держим Esc у себя (если браузер поддерживает) */
      if (document.body.classList.contains('zen')) lockEsc();
      return;
    }
    if (!document.body.classList.contains('zen')) return;
    /* После выхода из фуллскрина innerHeight/лейаут обновляются не мгновенно:
       считаем высоту чатов отложенно, иначе страница «растягивалась» вниз. */
    setTimeout(() => { try { if (window.__fitChatsHandler) window.__fitChatsHandler(); } catch(e){} }, 120);
    setTimeout(() => { try { if (window.__fitChatsHandler) window.__fitChatsHandler(); } catch(e){} }, 320);
    if (overlayOpen() || (Date.now() - (window.__escLayerAt || 0)) < 450){ armFsRestore(); return; }
    prefsFor().zen = false; saveState();
    applyZen(false, { skipFullscreen:true });
    toast('Обычный режим', 'info');
  };
  document.addEventListener('fullscreenchange', onFsChange);
  document.addEventListener('webkitfullscreenchange', onFsChange);

  function logout(){
    const u2 = user();
    if (u2) u2.is_online = false;
    logAudit(`Выход: ${u2.full_name}`, 'Авторизация');
    S.currentUserId = null;
    /* После явного выхода логин не должен подставляться в форму: иначе
       на экране входа остаётся имя предыдущего пользователя. */
    S.rememberedLogin = null;
    /* Опасное состояние: окна не должны переживать выход — иначе после
       входа другим пользователем на экране остаются чужие окна. */
    try { if (window.Windows && typeof Windows.closeAll === 'function') Windows.closeAll(); } catch(e){}
    /* Окна не должны всплывать следующему пользователю: чистим сохранённое
       состояние окон (в closeWindow оно пишется асинхронно через 180мс). */
    try { localStorage.removeItem('aw_wins_state'); } catch(e){}
    try { sessionStorage.removeItem('aw_wins'); } catch(e){}
    /* Полноэкранный режим не должен переживать выход: снимаем класс zen
       и убираем плавающий аватар (иначе на экране входа остаётся
       некликабельный аватар в углу). */
    document.body.classList.remove('zen');
    exitFs();
    if (zenAvatar){ zenAvatar.remove(); zenAvatar = null; }
    if (window.__zenDropZones){ window.__zenDropZones.forEach && window.__zenDropZones(); }
    document.querySelectorAll('.zen-avatar,.zen-dd,.dz,.drop-zone').forEach(el => el.remove());
    try { sessionStorage.removeItem('aw_uid'); } catch(e){}
    /* Секция настроек не должна переживать выход: иначе после входа менее
       привилегированным пользователем откроется закешированная админская
       вкладка (критический баг безопасности). */
    settingsSection = '';
    saveState();
    location.hash = '';
    render();
  }

  function checkProfileCompleteness(){
    const u2 = user();
    if (!u2.about || !u2.phone){
      openWinModal({ narrow:true, title:'Заполните профиль',
        body:`<p class="small muted">Обязательные поля профиля не заполнены. Рекомендуем добавить «О себе» и проверить контакты — это видят коллеги и заказчики.</p>`,
        footer:`<button class="btn btn--ghost" data-x>Позже</button><button class="btn btn--primary" data-go>Заполнить</button>`,
        onMount:(m2,c2)=>{ m2.querySelector('[data-x]').onclick=c2; m2.querySelector('[data-go]').onclick=()=>{ c2(); go('settings','profile'); }; } });
    }
  }

  /* ---------- Тур ---------- */
  /* Шаги тура. video — короткий ролик (H.264, 12 к/с, без звука, ~0,2 МБ):
     тяжёлые видео не тянем, показываем их только на своём шаге. */
  /* Шаги тура. Вместо видео — вектора: каждая сцена повторяет интерфейс
     приложения и анимируется по кругу (только transform/opacity — дёшево
     и без разметки). Ничего не грузится и не выходит за карточку. */
  const TOUR = [
    { sel:'[data-tour="nav"]', selMobile:'#mobile-menu', t:'Навигация', d:'Дашборд, заказы, чаты, идеи и инструменты — всё в меню.', scene:'nav' },
    { sel:'[data-tour="search"]', t:'Глобальный поиск', d:'Ctrl K — палетка команд: заказы, клиенты, действия и переходы.', scene:'search' },
    { sel:'[data-tour="bell"]', t:'Центр уведомлений', d:'Изменения заказов, патчноуты и тикеты — всё в одном месте.', scene:'bell' },
    { sel:'[data-tour="orders-link"]', t:'Заказы', d:'Цветовые статусы строк, живые фильтры и групповые операции.', scene:'orders', route:'orders' },
    { sel:'[data-tour="orders-link"]', t:'Окна: как создать', d:'Перетащите пункт меню в рабочую область или дважды щёлкните по нему — раздел откроется в отдельном окне. То же есть в правом клике по меню: «Открыть в окне».', scene:'winCreate', route:'orders' },
    { sel:'[data-tour="orders-link"]', t:'Окна: свернуть и развернуть', d:'Двойной клик по шапке разворачивает окно на весь экран, повторный — возвращает прежний размер.', scene:'winSize', route:'orders' },
    { sel:'[data-tour="orders-link"]', t:'Окна: тащить за заголовок', d:'Заголовок — ручка перетаскивания. Окно не уезжает за край: оно упирается в границу экрана.', scene:'winDrag', route:'orders' },
    { sel:'[data-tour="orders-link"]', t:'Окна: правый клик по заказу', d:'Контекстное меню даёт быстрые действия без похода в карточку: статус, задача, чат.', scene:'winMenu', route:'orders' },
    { sel:'[data-tour="user"]', t:'Профиль и темы', d:'Аватар, настройки, пять тем оформления и выход. Настройки сохраняются в профиле.', scene:'tasks', route:'settings' }
  ];

  /* Сцены 340×200: рамка окна повторяет настоящую шапку с тремя точками,
     тело — полосы интерфейса. Все элементы внутри viewBox. */
  const TOUR_SCENES = {
    nav: `<svg class="tour-scene" viewBox="0 0 340 200" role="img" aria-label="Навигация по ролям">
      <rect x="10" y="12" width="104" height="176" rx="12" fill="var(--panel)" stroke="var(--border-2)"/>
      <circle cx="30" cy="32" r="7" fill="var(--accent)"/>
      <rect x="44" y="28" width="46" height="8" rx="4" fill="var(--border-2)"/>
      <g class="t-sway">
        <rect x="18" y="52" width="86" height="20" rx="7" fill="var(--accent-soft)"/>
        <rect x="28" y="58" width="54" height="8" rx="4" fill="var(--accent)"/>
        <rect x="18" y="80" width="86" height="20" rx="7" fill="none"/>
        <rect x="28" y="86" width="62" height="8" rx="4" fill="var(--border)"/>
        <rect x="18" y="108" width="86" height="20" rx="7" fill="none"/>
        <rect x="28" y="114" width="48" height="8" rx="4" fill="var(--border)"/>
      </g>
      <rect x="18" y="150" width="86" height="26" rx="9" fill="var(--bg-2)" stroke="var(--border)"/>
      <circle cx="32" cy="163" r="7" fill="var(--accent-2)"/>
      <rect x="44" y="159" width="48" height="8" rx="4" fill="var(--border)"/>
      <rect x="126" y="12" width="204" height="176" rx="12" fill="var(--panel)" stroke="var(--border-2)"/>
      <rect x="142" y="28" width="96" height="10" rx="5" fill="var(--border-2)"/>
      <rect x="142" y="50" width="172" height="54" rx="10" fill="var(--bg-2)" stroke="var(--border)"/>
      <rect x="154" y="62" width="66" height="8" rx="4" fill="var(--border-2)"/>
      <rect x="154" y="80" width="94" height="8" rx="4" fill="var(--border)"/>
      <rect x="142" y="116" width="82" height="54" rx="10" fill="var(--accent-soft)"/>
      <rect x="232" y="116" width="82" height="54" rx="10" fill="var(--bg-2)" stroke="var(--border)"/>
    </svg>`,
    search: `<svg class="tour-scene" viewBox="0 0 340 200" role="img" aria-label="Палетка команд Ctrl K">
      <rect x="10" y="12" width="320" height="24" rx="9" fill="var(--panel)" stroke="var(--border-2)"/>
      <circle cx="26" cy="24" r="5.5" fill="none" stroke="var(--accent)" stroke-width="2"/>
      <path d="M30 28l4 4" stroke="var(--accent)" stroke-width="2" stroke-linecap="round"/>
      <rect x="42" y="20" width="120" height="8" rx="4" fill="var(--border)"/>
      <rect x="286" y="18" width="30" height="12" rx="4" fill="var(--bg-2)" stroke="var(--border)"/>
      <g class="t-caret"><rect x="42" y="20" width="2" height="8" fill="var(--accent)"/></g>
      <rect x="10" y="46" width="212" height="140" rx="12" fill="var(--panel)" stroke="var(--accent)" opacity=".9"/>
      <rect x="22" y="58" width="90" height="8" rx="4" fill="var(--border-2)"/>
      <g class="t-rows">
        <rect x="22" y="76" width="188" height="18" rx="7" fill="var(--accent-soft)"/>
        <rect x="32" y="82" width="72" height="7" rx="3.5" fill="var(--accent)"/>
        <rect x="22" y="100" width="188" height="18" rx="7" fill="none"/>
        <rect x="32" y="106" width="98" height="7" rx="3.5" fill="var(--border)"/>
        <rect x="22" y="124" width="188" height="18" rx="7" fill="none"/>
        <rect x="32" y="130" width="60" height="7" rx="3.5" fill="var(--border)"/>
      </g>
      <rect x="232" y="46" width="98" height="140" rx="12" fill="var(--bg-2)" stroke="var(--border)"/>
      <rect x="244" y="58" width="60" height="8" rx="4" fill="var(--border-2)"/>
      <rect x="244" y="76" width="74" height="8" rx="4" fill="var(--border)"/>
      <rect x="244" y="92" width="52" height="8" rx="4" fill="var(--border)"/>
      <g class="t-fade"><rect x="244" y="112" width="74" height="22" rx="8" fill="var(--accent)" opacity=".22"/></g>
    </svg>`,
    bell: `<svg class="tour-scene" viewBox="0 0 340 200" role="img" aria-label="Центр уведомлений">
      <g class="t-ring">
        <path d="M300 44c-7 0-12 6-12 13v10l-4 6h32l-4-6v-10c0-7-5-13-12-13Z" fill="none" stroke="var(--accent)" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M296 76h8" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round"/>
      </g>
      <circle cx="310" cy="40" r="9" fill="var(--red,#e5484d)"/>
      <rect x="10" y="12" width="212" height="176" rx="12" fill="var(--panel)" stroke="var(--border-2)"/>
      <rect x="24" y="26" width="104" height="10" rx="5" fill="var(--border-2)"/>
      <g class="t-rows">
        <rect x="24" y="48" width="184" height="34" rx="9" fill="var(--accent-soft)"/>
        <rect x="36" y="56" width="94" height="8" rx="4" fill="var(--accent)"/>
        <rect x="36" y="70" width="140" height="6" rx="3" fill="var(--border)"/>
        <rect x="24" y="90" width="184" height="30" rx="9" fill="var(--bg-2)" stroke="var(--border)"/>
        <rect x="36" y="98" width="72" height="7" rx="3.5" fill="var(--border-2)"/>
        <rect x="36" y="109" width="120" height="6" rx="3" fill="var(--border)"/>
        <rect x="24" y="128" width="184" height="30" rx="9" fill="none"/>
        <rect x="36" y="136" width="86" height="7" rx="3.5" fill="var(--border)"/>
      </g>
      <rect x="234" y="12" width="96" height="176" rx="12" fill="var(--bg-2)" stroke="var(--border)"/>
    </svg>`,
    orders: `<svg class="tour-scene" viewBox="0 0 340 200" role="img" aria-label="Заказы: статусы и фильтры">
      <rect x="10" y="12" width="320" height="176" rx="12" fill="var(--panel)" stroke="var(--border-2)"/>
      <rect x="24" y="26" width="70" height="18" rx="7" fill="var(--accent-soft)"/>
      <rect x="32" y="32" width="44" height="7" rx="3.5" fill="var(--accent)"/>
      <rect x="102" y="26" width="58" height="18" rx="7" fill="var(--bg-2)" stroke="var(--border)"/>
      <rect x="164" y="26" width="46" height="18" rx="7" fill="var(--bg-2)" stroke="var(--border)"/>
      <g class="t-rows">
        <rect x="24" y="56" width="292" height="22" rx="7" fill="var(--bg-2)" stroke="var(--border)"/>
        <circle cx="38" cy="67" r="5" fill="var(--accent)"/>
        <rect x="50" y="63" width="70" height="8" rx="4" fill="var(--border-2)"/>
        <rect x="240" y="63" width="60" height="8" rx="4" fill="var(--border)"/>
        <rect x="24" y="84" width="292" height="22" rx="7" fill="var(--bg-2)" stroke="var(--border)"/>
        <circle cx="38" cy="95" r="5" fill="var(--yellow,#f5a524)"/>
        <rect x="50" y="91" width="86" height="8" rx="4" fill="var(--border-2)"/>
        <rect x="240" y="91" width="60" height="8" rx="4" fill="var(--border)"/>
        <rect x="24" y="112" width="292" height="22" rx="7" fill="var(--bg-2)" stroke="var(--border)"/>
        <circle cx="38" cy="123" r="5" fill="var(--green,#30a46c)"/>
        <rect x="50" y="119" width="58" height="8" rx="4" fill="var(--border-2)"/>
        <rect x="240" y="119" width="60" height="8" rx="4" fill="var(--border)"/>
      </g>
      <g class="t-fade"><rect x="24" y="112" width="292" height="22" rx="7" fill="var(--accent-soft)" opacity=".7"/></g>
      <rect x="24" y="150" width="92" height="22" rx="8" fill="var(--accent)"/>
      <rect x="36" y="157" width="62" height="8" rx="4" fill="#fff" opacity=".85"/>
    </svg>`,
    winCreate: `<svg class="tour-scene" viewBox="0 0 340 200" role="img" aria-label="Окно из меню: перетащить или двойной клик">
      <rect x="10" y="12" width="104" height="176" rx="12" fill="var(--panel)" stroke="var(--border-2)"/>
      <rect x="22" y="26" width="70" height="8" rx="4" fill="var(--border-2)"/>
      <g class="t-menu">
        <rect x="18" y="48" width="88" height="22" rx="7" fill="none"/>
        <rect x="26" y="55" width="54" height="8" rx="4" fill="var(--border)"/>
        <rect x="18" y="76" width="88" height="22" rx="7" fill="var(--accent-soft)"/>
        <rect x="26" y="83" width="62" height="8" rx="4" fill="var(--accent)"/>
        <rect x="18" y="104" width="88" height="22" rx="7" fill="none"/>
        <rect x="26" y="111" width="46" height="8" rx="4" fill="var(--border)"/>
      </g>
      <g class="t-drag-window">
        <rect x="110" y="70" width="66" height="36" rx="7" fill="var(--panel)" stroke="var(--accent)"/>
        <path d="M110 80h66" stroke="var(--accent)" opacity=".45"/>
        <rect x="118" y="88" width="40" height="6" rx="3" fill="var(--border)"/>
      </g>
      <rect x="190" y="34" width="138" height="132" rx="12" fill="var(--panel)" stroke="var(--border-2)" stroke-dasharray="6 5"/>
      <rect x="204" y="48" width="84" height="9" rx="4.5" fill="var(--border-2)"/>
      <rect x="204" y="66" width="108" height="8" rx="4" fill="var(--border)"/>
      <rect x="204" y="82" width="92" height="8" rx="4" fill="var(--border)"/>
      <g class="t-plus"><circle cx="258" cy="118" r="16" fill="var(--accent-soft)"/><path d="M258 110v16M250 118h16" stroke="var(--accent)" stroke-width="3" stroke-linecap="round"/></g>
      <path d="M112 98c18 14 54 22 86 22" stroke="var(--accent)" stroke-width="2" stroke-dasharray="5 5" fill="none" opacity=".65"/>
    </svg>`,
    winSize: `<svg class="tour-scene" viewBox="0 0 340 200" role="img" aria-label="Окно: двойной клик по шапке разворачивает окно">
      <rect x="10" y="12" width="320" height="176" rx="12" fill="var(--bg-2)" stroke="var(--border)"/>
      <g class="t-grow" transform-origin="170px 100px">
        <rect x="28" y="34" width="284" height="140" rx="12" fill="var(--panel)" stroke="var(--accent)"/>
        <path d="M28 58h284" stroke="var(--accent)" opacity=".4"/>
        <rect x="44" y="48" width="104" height="8" rx="4" fill="var(--border-2)"/>
        <circle cx="290" cy="46" r="5" fill="var(--border-2)"/>
      </g>
      <g class="t-tap"><circle cx="170" cy="52" r="13" fill="none" stroke="var(--accent)" stroke-width="2.4"/></g>
      <rect x="44" y="72" width="80" height="8" rx="4" fill="var(--border-2)"/>
      <rect x="44" y="88" width="120" height="8" rx="4" fill="var(--border)"/>
    </svg>`,
    winDrag: `<svg class="tour-scene" viewBox="0 0 340 200" role="img" aria-label="Окно: перетаскивание за заголовок, упор в край">
      <rect x="10" y="12" width="320" height="176" rx="12" fill="var(--bg-2)" stroke="var(--border)"/>
      <rect x="18" y="20" width="304" height="160" rx="10" fill="none" stroke="var(--border-2)" stroke-dasharray="5 5"/>
      <g class="t-slide">
        <rect x="26" y="38" width="196" height="118" rx="12" fill="var(--panel)" stroke="var(--accent)"/>
        <path d="M26 62h196" stroke="var(--accent)" opacity=".4"/>
        <path d="M42 54h14M49 47v14M44 49l10 10M54 49l-10 10" stroke="var(--border-2)" stroke-width="2" stroke-linecap="round"/>
        <rect x="66" y="50" width="80" height="8" rx="4" fill="var(--border-2)"/>
        <rect x="38" y="76" width="98" height="8" rx="4" fill="var(--border)"/>
        <rect x="38" y="92" width="130" height="8" rx="4" fill="var(--border)"/>
        <rect x="38" y="108" width="64" height="8" rx="4" fill="var(--border)"/>
      </g>
      <g class="t-stop"><path d="M214 44v132" stroke="var(--red,#e5484d)" stroke-width="2.6" stroke-linecap="round"/></g>
    </svg>`,
    winMenu: `<svg class="tour-scene" viewBox="0 0 340 200" role="img" aria-label="Правый клик по заказу: контекстное меню">
      <rect x="10" y="12" width="320" height="176" rx="12" fill="var(--panel)" stroke="var(--border-2)"/>
      <rect x="24" y="26" width="292" height="26" rx="8" fill="var(--bg-2)" stroke="var(--border)"/>
      <rect x="36" y="35" width="70" height="8" rx="4" fill="var(--border-2)"/>
      <rect x="24" y="58" width="292" height="26" rx="8" fill="var(--bg-2)" stroke="var(--border)"/>
      <rect x="36" y="67" width="92" height="8" rx="4" fill="var(--border-2)"/>
      <g class="t-pop" transform-origin="120px 90px">
        <rect x="24" y="90" width="150" height="92" rx="10" fill="var(--panel)" stroke="var(--accent)" filter="url(#none)"/>
        <rect x="36" y="102" width="86" height="8" rx="4" fill="var(--border-2)"/>
        <rect x="36" y="120" width="110" height="8" rx="4" fill="var(--border)"/>
        <rect x="36" y="138" width="74" height="8" rx="4" fill="var(--border)"/>
        <rect x="36" y="156" width="98" height="8" rx="4" fill="var(--border)"/>
      </g>
      <g class="t-tap"><circle cx="70" cy="67" r="12" fill="none" stroke="var(--accent)" stroke-width="2.4"/></g>
    </svg>`,
    tasks: `<svg class="tour-scene" viewBox="0 0 340 200" role="img" aria-label="Планировщик и подпункты услуг">
      <rect x="14" y="16" width="150" height="168" rx="12" fill="var(--panel)" stroke="var(--border-2)"/>
      <rect x="30" y="34" width="86" height="9" rx="4.5" fill="var(--border-2)"/>
      <g class="t-rows">
        <rect x="30" y="58" width="18" height="18" rx="6" fill="var(--accent)"/>
        <path d="M34 67l4 4 7-8" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"/>
        <rect x="56" y="62" width="88" height="9" rx="4.5" fill="var(--border)"/>
        <rect x="56" y="118" width="12" height="3" rx="1.5" fill="var(--accent)" opacity=".7"/>
        <rect x="72" y="118" width="56" height="9" rx="4.5" fill="var(--border)" opacity=".8"/>
      </g>
      <rect x="178" y="16" width="148" height="168" rx="12" fill="var(--panel)" stroke="var(--border-2)"/>
      <rect x="192" y="34" width="64" height="9" rx="4.5" fill="var(--border-2)"/>
      <rect x="192" y="56" width="120" height="26" rx="8" fill="var(--bg-2)" stroke="var(--border)"/>
      <rect x="192" y="88" width="120" height="26" rx="8" fill="var(--accent-soft)" stroke="var(--accent)" opacity=".85"/>
      <rect x="192" y="128" width="120" height="8" rx="4" fill="var(--border)"/>
      <rect x="192" y="144" width="88" height="8" rx="4" fill="var(--border)"/>
      <rect x="192" y="160" width="52" height="14" rx="7" fill="var(--accent)"/>
    </svg>`
  };
  function offerOnboarding(){
    const u2 = user();
    const openWelcome = ()=>openModal({
      title:'Добро пожаловать!', modalClass:'modal--welcome', narrow:true, hideTitle:true, dismissible:false,
      /* Маскоты — сразу в .modal: окно строится и красится одним кадром,
         без переезда строки после вставки и без видимой отрисовки. */
      decor: mascotsHTML('welcome-mascots--modal welcome-mascots--float'),
      body:`<div class="welcome-intro" data-ob-intro>
          <span class="welcome-kicker welcome-kicker--brand" data-welcome-brand>Audiowizard Workspace</span>
          <div class="welcome-hero"><h2>Добро пожаловать в свою мастерскую</h2><p>Профиль уже создан. Можно сразу настроить имя, аватар и оформление — или отложить это на потом и вернуться к работе.</p></div>
          <p class="tiny faint welcome-intro__hint">Настройка занимает меньше минуты. Отложить можно в любой момент — приветствие вернётся при следующем входе.</p>
        </div>
        <div class="welcome-form is-hidden" data-ob-form>
        <div class="welcome-hero"><span class="welcome-kicker">Настройка профиля</span><h2>Пара деталей — и готово</h2><p>Эти данные видят коллеги и заказчики. Всё можно изменить позже в настройках.</p></div>
        <div class="stack" style="gap:12px;margin-top:14px">
          <div class="field"><label>Как к вам обращаться</label><input class="input" id="ob-name" value="${esc(u2.full_name)}"></div>
          <div class="field"><label>О себе</label><textarea class="input" id="ob-about" placeholder="Пара слов для коллег" rows="2">${esc(u2.about||'')}</textarea></div>
          <div class="field"><label>Город и часовой пояс</label>
            <select class="input" id="ob-city">${TZ_CITIES.map(([c,z])=>`<option value="${c}|${z}" ${((u2.city||'Москва')+'|'+(u2.tz||'Europe/Moscow'))===c+'|'+z?'selected':''}>${esc(tzOptionLabel(c,z))}</option>`).join('')}</select>
            <div class="tiny faint" style="margin-top:6px">Время дедлайнов будет в вашем часовом поясе. По умолчанию — Москва.</div>
          </div>
          <div class="row" style="gap:14px;align-items:center">
            <div style="position:relative;width:64px;height:64px">
              <span id="ob-avatar-preview" class="avatar avatar--lg" style="width:64px;height:64px">${initials(u2.full_name)}</span>
              <input type="file" id="ob-avatar-file" accept="image/*" hidden>
            </div>
            <button class="btn btn--ghost btn--sm" id="ob-avatar">${icon('edit')} Загрузить аватар</button>
          </div>
<div class="field"><label>Оформление</label>
            <div class="seg" id="ob-mode">${MODE_LIST.map(m=>`<button data-m="${m}" class="${(u2.mode||'system')===m?'on':''}">${MODE_LABEL[m]}</button>`).join('')}</div>
            <div class="chips" id="ob-accent" style="margin-top:8px">${ACCENT_LIST.map(a=>`<span class="chip ${(u2.accent||'violet')===a?'on':''}" data-a="${a}">${ACCENT_LABEL[a]}</span>`).join('')}</div>
          </div>
          <div class="field"><label>Фон приложения</label>
            <div class="seg" id="ob-appbg" style="flex-wrap:wrap">
              ${[['doodle','Дудлы'],['none','Без фона']]
                .map(([v,label])=>`<button data-bg="${v}" class="${(appBgCur()==='doodle'?'doodle':'none')===v?'on':''}">${label}</button>`).join('')}
            </div>
            <div class="tiny faint" style="margin-top:6px">Мягкий рукописный узор за интерфейсом — можно сменить позже в настройках.</div>
          </div>
        </div>
        </div>`,
      footer:`<button class="btn btn--ghost" data-later>Отложить</button><button class="btn btn--primary" data-begin>Начать настройку</button><button class="btn btn--ghost is-hidden" data-skip>Пропустить</button><button class="btn btn--primary is-hidden" data-go>Сохранить и начать тур</button>`,
      onMount:(m2,c2)=>{
        const wm = m2.querySelector('.modal');
        if (wm){ const cx=document.createElement('button'); cx.className='modal-float-x'; cx.type='button'; cx.setAttribute('aria-label','Закрыть'); cx.textContent='×'; cx.onclick=c2; wm.appendChild(cx); }
        /* Два этапа: сначала только маскоты и выбор, затем — поля профиля.
           На первом этапе нет ни скролла, ни формы. */
        const intro = m2.querySelector('[data-ob-intro]');
        const form = m2.querySelector('[data-ob-form]');
        const later = m2.querySelector('[data-later]');
        const begin = m2.querySelector('[data-begin]');
        const skip = m2.querySelector('[data-skip]');
        const save = m2.querySelector('[data-go]');
        const body2 = wm && wm.querySelector('.modal__b');
        const showSetup = on => {
          if (wm) wm.classList.toggle('is-setup', on);
          if (intro) intro.classList.toggle('is-hidden', on);
          if (form) form.classList.toggle('is-hidden', !on);
          if (later) later.classList.toggle('is-hidden', on);
          if (begin) begin.classList.toggle('is-hidden', on);
          if (skip) skip.classList.toggle('is-hidden', !on);
          if (save) save.classList.toggle('is-hidden', !on);
          if (body2 && on) body2.scrollTop = 0;
        };
        if (begin) begin.onclick = ()=>{
          showSetup(true);
          const n = m2.querySelector('#ob-name');
          if (n) setTimeout(()=>n.focus(), 60);
        };
        if (later) later.onclick = ()=>{ c2(); };
        /* При скролле тела окна маскоты отъезжают наверх и гаснут — не наезжают на поля. */
        if (body2) body2.addEventListener('scroll', ()=>body2.classList.toggle('is-scrolled', body2.scrollTop > 12), { passive:true });
        let avatarData = null;
        m2.querySelector('#ob-avatar').onclick = ()=>m2.querySelector('#ob-avatar-file').click();
        m2.querySelector('#ob-avatar-file').onchange = e=>{
          const f = e.target.files[0]; if (!f) return;
          openAvatarCropper(f, webp => {
            avatarData = webp;
            const pv = m2.querySelector('#ob-avatar-preview');
            pv.style.backgroundImage = `url('${avatarData}')`;
            pv.textContent = '';
          });
        };
        m2.querySelectorAll('#ob-mode button').forEach(b=>b.onclick=()=>{
          m2.querySelectorAll('#ob-mode button').forEach(x=>x.classList.remove('on')); b.classList.add('on');
          u2.mode = b.dataset.m; applyTheme(u2.mode, u2.accent);
        });
        m2.querySelectorAll('#ob-accent .chip').forEach(ch=>ch.onclick=()=>{
          m2.querySelectorAll('#ob-accent .chip').forEach(x=>x.classList.remove('on')); ch.classList.add('on');
          u2.accent = ch.dataset.a; applyTheme(u2.mode, u2.accent);
        });
        m2.querySelectorAll('#ob-appbg [data-bg]').forEach(btn=>btn.onclick=()=>{
          const v = btn.dataset.bg;
          prefsFor().appBg = v; try { saveState(); } catch(e){}
          S.settings.appBgDoodles = (v === 'doodle');
          applyAppBg();
          m2.querySelectorAll('#ob-appbg [data-bg]').forEach(b=>b.classList.toggle('on', b.dataset.bg===v));
        });
        m2.querySelector('[data-skip]').onclick = ()=>{ u2.tour_completed = true; saveState(); c2(); toast('Профиль сохранён. Тур можно запустить позже из профиля', 'info'); };
        m2.querySelector('[data-go]').onclick = ()=>{
          const name = m2.querySelector('#ob-name').value.trim();
          if (name) u2.full_name = name;
          u2.about = m2.querySelector('#ob-about').value.trim();
          const obCity = m2.querySelector('#ob-city');
          if (obCity){ const [city,tz] = String(obCity.value || '').split('|'); if (city && tz){ u2.city = city; u2.tz = tz; } }
          if (avatarData) u2.avatar = avatarData;
          u2.tour_completed = true;
          logAudit('Онбординг: профиль настроен', 'Профиль');
          saveState(); c2(); startTour(0); toast('Профиль готов — добро пожаловать!', 'ok');
        };
      } });

    /* Окно показываем, когда шрифты и графика уже готовы, и только после
       кадра вёрстки: первый видимый кадр — сразу с маскотами, без видимой
       постепенной отрисовки. */
    const showWelcome = ()=>requestAnimationFrame(()=>requestAnimationFrame(openWelcome));
    try {
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(showWelcome, showWelcome);
      else showWelcome();
    } catch(e){ showWelcome(); }
  }
  function showInstallHint(){
    if (!S || !S.settings) return;
    const sys = {
      share:'<svg viewBox="0 0 24 24"><path d="M12 16V4m0 0L8 8m4-4 4 4M5 14v5h14v-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
      apple:'<svg viewBox="0 0 24 24"><path d="M16.7 12.6c0-2.5 2-3.7 2.1-3.8-1.2-1.7-3-1.9-3.6-1.9-1.5-.1-3 1-3.7 1-.7 0-2-.9-3.3-.9-1.7 0-3.2 1-4.1 2.5-1.8 3.1-.5 7.7 1.3 10.2.9 1.3 1.9 2.7 3.3 2.6 1.3-.1 1.8-.8 3.4-.8s2 .8 3.4.8c1.4 0 2.3-1.3 3.1-2.6.9-1.3 1.3-2.6 1.3-2.7-.1 0-2.9-1.1-2.9-4.4ZM14.2 5.3c.7-.9 1.2-2.1 1.1-3.3-1.1 0-2.3.7-3 1.6-.6.7-1.2 1.9-1 3 1.2.1 2.3-.6 2.9-1.3Z" fill="currentColor"/></svg>',
      android:'<svg viewBox="0 0 24 24"><path d="M7 9h10v8a2 2 0 0 1-2 2h-1v2h-2v-2h-2v2H8v-2H7a2 2 0 0 1-2-2V9Zm-3 0a1 1 0 0 1 1 1v6a1 1 0 0 1-2 0v-6a1 1 0 0 1 1-1Zm16 0a1 1 0 0 1 1 1v6a1 1 0 0 1-2 0v-6a1 1 0 0 1 1-1ZM8 4.5l-1-1M16 4.5l1-1M7 7h10a5 5 0 0 0-10 0Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="9" cy="5.5" r=".8" fill="currentColor"/><circle cx="15" cy="5.5" r=".8" fill="currentColor"/></svg>',
      windows:'<svg viewBox="0 0 24 24"><path d="M3 5.5 10.5 4v7H3V5.5Zm8.5-1.7L21 2v9h-9.5V3.8ZM3 12h7.5v7L3 17.5V12Zm8.5 0H21v9l-9.5-1.8V12Z" fill="currentColor"/></svg>'
    };
    openModal({ narrow:true, title:'Приложение на главном экране', modalClass:'modal--install', hideTitle:true, dismissible:false,
      body:`<div class="welcome-hero" style="padding-bottom:4px"><span class="welcome-kicker">Быстрый доступ</span><h2>Всегда под рукой</h2><p>Добавьте Audiowizard на экран — приложение откроется без адресной строки и будет работать как обычное.</p></div>
      <div class="stack" style="gap:12px">
        <div class="card card-pad install-row" style="background:var(--bg-2)"><span class="sys-ico">${sys.apple}</span><div>
          <b class="small">iPhone / iPad — Safari</b> <span class="share-ico" title="Поделиться">${sys.share}</span>
          <p class="small" style="margin:6px 0 0">Нажмите кнопку <b>«Поделиться»</b> <span class="muted">(квадрат со стрелкой вверх)</span> → <b>«На экран „Домой“»</b> → «Добавить».</p>
        </div></div>
        <div class="card card-pad install-row" style="background:var(--bg-2)"><span class="sys-ico">${sys.android}</span><div>
          <b class="small">Android — Chrome</b> <span class="share-ico" title="Поделиться">${sys.share}</span>
          <p class="small" style="margin:6px 0 0">Откройте меню <b>⋮</b> справа сверху → <b>«Добавить на главный экран»</b> или «Установить приложение» → подтвердите.</p>
        </div></div>
        <div class="card card-pad install-row" style="background:var(--bg-2)"><span class="sys-ico">${sys.windows}</span><div>
          <b class="small">Windows / macOS — Chrome, Edge, Safari</b> <span class="share-ico" title="Поделиться">${sys.share}</span>
          <p class="small" style="margin:6px 0 0">Нажмите <b>«Поделиться»</b> в браузере и выберите <b>«Установить приложение»</b> / «Добавить в Dock». В Chrome и Edge также можно нажать иконку установки в адресной строке.</p>
        </div></div>
        <p class="tiny faint" style="margin:0">Если кнопки «Поделиться» нет — откройте меню браузера и найдите пункт «Установить приложение».</p>
      </div>`,
      footer:`<button class="btn btn--primary" data-x>Понятно</button>`,
      onMount:(m2,c2)=>{ const b=m2.querySelector('[data-x]'); if (b) b.onclick=c2; const wm=m2.querySelector('.modal'); if(wm){ const cx=document.createElement('button'); cx.className='modal-float-x'; cx.type='button'; cx.setAttribute('aria-label','Закрыть'); cx.textContent='×'; cx.onclick=c2; wm.appendChild(cx); } }
    });
  }
  let tourKeyHandler = null;
  function tourSteps(){
    /* На телефоне оконный режим — это sheet без перетаскивания и ресайза,
       поэтому шаги про окна там только путают. */
    return isNarrowUI() ? TOUR.filter(s => !String(s.scene||'').startsWith('win')) : TOUR;
  }
  function startTour(i){
    if (tourKeyHandler){ document.removeEventListener('keydown', tourKeyHandler); tourKeyHandler = null; }
    const steps = tourSteps();
    if (i < 0) i = 0;
    if (i >= steps.length){ user().tour_completed = true; saveState(); go('dash'); toast('Тур завершён — отличная работа!','ok'); setTimeout(showInstallHint, 260); return; }
    /* Старые карточки убираем до расчёта новой: иначе они копятся и
       перекрывают друг друга при быстрых переходах. */
    document.querySelectorAll('.tour-card,.tour-spot').forEach(n=>n.remove());
    const step = steps[i];
    /* Шаг сам переключает раздел: про заказы и окна — на «Заказы», про
       профиль — в настройки. Возврат на шаг назад тоже вернёт раздел. */
    if (step.route && route.name !== step.route){ go(step.route); setTimeout(()=>startTour(i), 420); return; }
    /* Шаг без привязки к элементу (сцены окон) показываем по центру, а не
       пропускаем: раньше `$(undefined)` давал null и тур перепрыгивал
       сразу несколько шагов. */
    const isMob = !!(window.matchMedia && matchMedia('(max-width:960px)').matches);
    const el = (isMob && step.selMobile) ? ($(step.selMobile) || (step.sel ? $(step.sel) : null))
      : (step.sel ? $(step.sel) : null);
    const r = el ? el.getBoundingClientRect() : null;
    const hasSpot = !!(r && r.width > 2 && r.height > 2 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth);
    let spot = null;
    if (hasSpot){
      spot = document.createElement('div'); spot.className = 'tour-spot';
      Object.assign(spot.style, { left:r.left-6+'px', top:r.top-6+'px', width:r.width+12+'px', height:r.height+12+'px' });
    }
    const card = document.createElement('div'); card.className = 'tour-card';
    const cardH = step.scene ? 360 : 200;
    let top, left;
    if (hasSpot){
      top = Math.max(14, Math.min(innerHeight - cardH - 8, r.bottom + 14 + cardH > innerHeight ? r.top - cardH : r.bottom + 14));
      /* Узкую подсветку в боковом меню карточка не накрывает: встаёт справа. */
      const beside = r.left < 300 && r.right < 430;
      left = Math.max(14, Math.min(beside ? r.right + 14 : r.left, innerWidth - 346));
    } else {
      top = Math.max(14, Math.round((innerHeight - cardH) / 2));
      left = Math.max(14, Math.round((innerWidth - Math.min(346, innerWidth - 28)) / 2));
    }
    Object.assign(card.style, { top: top+'px', left: left+'px' });
    card.classList.toggle('tour-card--video', !!step.video);
    card.innerHTML = `
      <div class="row row--between"><b>${step.t}</b><span class="badge c-gray">${i+1} / ${steps.length}</span></div>
      <p class="small muted" style="margin:8px 0 ${step.video?'10px':'14px'}">${step.d}</p>
      ${step.scene ? `<figure class="tour-figure">${TOUR_SCENES[step.scene] || ''}</figure>` : ''}
      <div class="row tour-card__nav">
        <button class="btn btn--ghost btn--sm" data-prev ${i===0?'hidden':''}>${icon('chev-l','ico-sm')} Назад</button>
        <button class="btn btn--ghost btn--sm" data-skip>Пропустить</button>
        <span class="spacer"></span>
        <button class="btn btn--primary btn--sm" data-next>${i===steps.length-1?'Готово':'Далее'} ${icon('arrow-r','ico-sm')}</button>
      </div>`;
    if (spot) document.body.appendChild(spot);
    document.body.appendChild(card);
    tourKeyHandler = e => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target && e.target.closest) ? e.target.closest('input,textarea,select,[contenteditable="true"]') : null;
      if (tag) return;
      const dir = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1
        : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : 0;
      if (!dir) return;
      const btn = card.querySelector(dir < 0 ? '[data-prev]' : '[data-next]');
      if (!btn || btn.hidden) return;
      e.preventDefault();
      btn.click();
    };
    document.addEventListener('keydown', tourKeyHandler);
    /* Карточка и подсветка уходят мягко: резкое remove() читалось как
       «мигнуло и пропало», особенно на кнопке «Пропустить». */
    const closeTour = done => {
      if (tourKeyHandler){ document.removeEventListener('keydown', tourKeyHandler); tourKeyHandler = null; }
      card.classList.add('tour-card--out');
      if (spot) spot.classList.add('tour-spot--out');
      setTimeout(()=>{ if (spot) spot.remove(); card.remove(); if (done) done(); }, 190);
    };
    card.querySelector('[data-skip]').onclick = ()=>closeTour(()=>{
      user().tour_completed = true; saveState(); setTimeout(showInstallHint, 260);
    });
    card.querySelector('[data-prev]').onclick = ()=>{ if (spot) spot.remove(); card.remove(); startTour(i-1); };
    card.querySelector('[data-next]').onclick = ()=>{
      if (i === steps.length-1){
        closeTour(()=>{ user().tour_completed = true; saveState(); go('dash'); toast('Тур завершён — отличная работа!','ok'); setTimeout(showInstallHint, 260); });
        return;
      }
      if (spot) spot.remove(); card.remove(); startTour(i+1);
    };
  }

  /* ---------- Cookie banner ---------- */
  function showMaintBanner(){
    const m = S.settings.maintenance || {};
    if (!m.active) return;
    if (document.querySelector('.maint-banner')) return;
    const el = document.createElement('div');
    el.className = 'maint-banner';
    el.innerHTML = `${icon('alert')}<div><b>Технические работы</b> ${m.message?'· '+esc(m.message):''}${m.start?'<br><span class="small muted">С '+fmtDT(m.start)+(m.end?' до '+fmtDT(m.end):'')+'</span>':''}</div>`;
    document.body.appendChild(el);
  }
  function maybeCookieBanner(){
    if (S.cookiesAccepted) return;
    const el = document.createElement('div');
    el.className = 'cookie-bar';
    el.innerHTML = `${icon('cookie')}
      <div><b class="small">Мы используем кеш и cookies</b>
      <p class="small muted" style="margin:4px 0 10px">Локальное хранение черновиков, темы и сессии. Данные не покидают ваш браузер.</p>
      <div class="row"><button class="btn btn--primary btn--sm" data-ok>Хорошо</button><button class="btn btn--ghost btn--sm" data-detail>Подробнее</button></div></div>`;
    document.body.appendChild(el);
    el.querySelector('[data-ok]').onclick = ()=>{ S.cookiesAccepted = true; saveState(); el.classList.add('is-hiding'); setTimeout(()=>el.remove(), 240); };
    el.querySelector('[data-detail]').onclick = ()=>openModal({
      title:'Cookies и локальное хранение', narrow:true,
      body:`<div class="small" style="line-height:1.65;color:var(--text-2)">Мы храним в браузере черновики, тему, настройки интерфейса и сессию. Эти данные не отправляются на сервер и не используются для рекламы. Очистить их можно в настройках браузера; после очистки потребуется войти снова.</div>`,
      footer:'<button class="btn btn--primary" data-x>Понятно</button>',
      onMount:(m,c)=>{ const b=m.querySelector('[data-x]'); if(b) b.onclick=c; }
    });
  }

  /* ==================== ВИТРИНЫ ==================== */

  /* ---------- Дашборд ---------- */
  function dashView(root){
    const u = user();
    const allOrders = ordersFor(u);
    const orders = allOrders.filter(o=>o.status!=='archived');
    /* Архив — мягкое удаление: заказ остаётся в БД, но уходит из выручки,
       оборота, среднего чека и доли. Возврат из архива возвращает метрики. */
    const done = allOrders.filter(o=>o.status==='done');
    const revenue = done.reduce((a,o)=>a+o.total,0);
    const active = orders.filter(o=>['waiting','work'].includes(o.status)).length;
    const onlineExecs = noDemo(S.users).filter(x=>x.role==='executor'&&x.is_online&&x.ext.status==='active').length;
    const avg = done.length ? Math.round(revenue/done.length) : 0;
    const hello = new Date().getHours();
    const greet = hello<5?'Доброй ночи':hello<12?'Доброе утро':hello<18?'Добрый день':'Добрый вечер';
    /* Местное время (с учётом часового пояса пользователя) */
    const nowTxt = new Date().toLocaleTimeString('ru-RU', { hour:'2-digit', minute:'2-digit' });
    const weekday = new Date().toLocaleDateString('ru-RU', { weekday:'long' });

    /* серия за 14 дней */
    const series = Array.from({length:14},(_,i)=>{
      const d0 = new Date(); d0.setHours(0,0,0,0); d0.setDate(d0.getDate()-13+i);
      const t0 = d0.getTime(), t1 = t0 + DAY;
      return allOrders.filter(o=>o.status==='done'&&o.history.some(h=>h.t>=t0&&h.t<t1&&h.txt.includes('Выполнено'))).reduce((a,o)=>a+o.total,0);
    });
    const maxV = Math.max(...series, 1);
    const W=520,H=120;
    const pts = series.map((v,i)=>`${(i/(13))*(W-8)+4},${H-8-(v/maxV)*(H-24)}`).join(' ');
    const area = `4,${H-8} ${pts} ${(W-8)},${H-8}`;

    /* статусы donut */
    const stCounts = {}; orders.forEach(o=>stCounts[o.status]=(stCounts[o.status]||0)+1);
    const donutColors = { draft:'var(--gray)', waiting:'var(--tint-wait)', work:'var(--yellow)', done:'var(--green)', revision:'var(--orange)', problem:'var(--red)' };
    let acc = 0; const C = 2*Math.PI*40;
    /* Видимые сегменты + невидимые «ободки» той же дуги: тонкое кольцо
       шириной 14px плохо ловит курсор, а 26px — попадание без промахов. */
    const donutSegs = [], donutHits = [];
    Object.entries(stCounts).forEach(([st,n])=>{
      const frac = n/orders.length;
      const dash = `${(frac*C).toFixed(1)} ${C}`;
      const off = `${(-acc*C).toFixed(1)}`;
      donutSegs.push(`<circle class="donut-seg" data-st="${st}" data-n="${n}" r="40" cx="60" cy="60" fill="none" stroke="${donutColors[st]||'var(--gray)'}" stroke-width="14" stroke-dasharray="${dash}" stroke-dashoffset="${off}" transform="rotate(-90 60 60)"/>`);
      donutHits.push(`<circle class="donut-hit" data-st="${st}" data-n="${n}" r="40" cx="60" cy="60" fill="none" stroke="transparent" stroke-width="26" stroke-dasharray="${dash}" stroke-dashoffset="${off}" transform="rotate(-90 60 60)"/>`);
      acc += frac;
    });
    const donut = donutSegs.join('') + donutHits.join('');

    const topExecs = noDemo(S.users.filter(x=>x.role==='executor'&&x.ext.status==='active')).sort((a,b)=>{
      const ba = window.Finance ? Finance.balanceOf(a.id) : (Number(a.ext.earned)||0);
      const bb = window.Finance ? Finance.balanceOf(b.id) : (Number(b.ext.earned)||0);
      return bb - ba;
    }).slice(0,4);
    const topClients = noDemo(S.users.filter(x=>x.role==='client')).map(c=>({c, sum:noDemo(S.orders).filter(o=>(o.client_ids?.includes(c.id)||o.client_id===c.id)&&o.status!=='archived').reduce((a,o)=>a+o.total,0)})).sort((a,b)=>b.sum-a.sum).slice(0,4);
    const recent = orders.slice().sort((a,b)=>b.created_at-a.created_at).slice(0,5);

    const isAdmin = u.role==='admin';
    const isExec = u.role==='executor', isClient = u.role==='client';
    const canAnalytics = ['admin','top_manager','manager'].includes(u.role);
    const regAllUsers = canAnalytics ? regUsersAll() : [];
    const reg14 = canAnalytics ? regDaySeries(regAllUsers, 14) : [];
    const reg14Total = reg14.reduce((a,d) => a + d.total, 0);
    const regTotalAll = regAllUsers.length;
    const regClientsAll = regAllUsers.filter(x => x.role === 'client').length;
    const regExecutorsAll = regAllUsers.filter(x => x.role === 'executor').length;
    const reg14Max = Math.max(1, ...reg14.map(d => d.total));
    const reg14Bars = reg14.map((d,i) => {
      const bw = 320 / 14, h = (d.total / reg14Max) * 44, hc = (d.clients / reg14Max) * 44, he = (d.executors / reg14Max) * 44;
      const x = i * bw + 2, y = 53 - h;
      return `<g class="reg-bar" data-ri="${i}"><rect class="rb-e" x="${x}" y="${y}" width="${bw-4}" height="${he}" rx="2"/><rect class="rb-c" x="${x}" y="${y+he}" width="${bw-4}" height="${hc}" rx="2"/><rect class="reg-hit" x="${i*bw}" y="0" width="${bw}" height="64"/></g>`;
    }).join('');

    root.innerHTML = `
      <div class="dash-hero" data-tour="hero">
        <div style="flex:1;position:relative;z-index:1">
          <h2>${__t('dash.greeting', greet)}, ${esc(u.full_name.split(' ')[0])}!</h2>
          <p class="muted small">${__t('dash.subtitle', isExec?'Ваши заказы и заработок':isClient?'Ваши заказы и проекты':isAdmin?'Рабочая панель':'Ваши заказы, клиенты и команда')} · ${fmtDate(Date.now())} · ${esc(u.city || 'Москва')} · <span class="dash-clock">${__t('dash.clock', nowTxt)}</span></p>
        </div>
        <div class="chart-wrap chart-wrap--hero" style="position:relative;z-index:1">
          <svg class="spark" width="220" height="70" viewBox="0 0 220 70">
            <polyline class="line" points="${Array.from({length:14},(_,i)=>`${i/13*212+4},${58-(series[i]/maxV)*44}`).join(' ')}"/>
            ${series.map((v,i)=>v>0?`<circle cx="${i/13*212+4}" cy="${58-(v/maxV)*44}" r="2.6" fill="var(--accent)"/>`:'').join('')}
            <line class="spark-guide" x1="0" x2="0" y1="6" y2="64"/>
            <circle class="spark-dot" cx="0" cy="0" r="3.6"/>
            <g class="spark-hits">${series.map((_,i)=>`<rect x="${(i*220/14).toFixed(1)}" y="0" width="${(220/14).toFixed(1)}" height="70"/>`).join('')}</g>
          </svg>
          <div class="chart-tip" id="hero-tip"></div>
        </div>
      </div>
      <div class="card" style="margin-top:12px"><div class="card-h"><h3>Последние заказы</h3><a href="#/orders" class="small">Все заказы →</a></div>
        <div class="tbl-wrap" style="border:0;border-radius:0">
          <table class="tbl"><tbody>
          ${recent.map(o=>`<tr class="${STATUS_META[o.status].row}"><td><span class="order-id">${o.order_id}</span></td>
            <td>${esc((clientById(o.client_id)||{}).full_name||'')}</td><td>${nicheChip(o.nish_id)}</td>
            <td>${statusChip(o.status)}</td><td class="pay-cell">${fmtMoney(o.total)}</td>
            <td class="small faint">${fmtDate(o.created_at)}</td></tr>`).join('')}
          </tbody></table></div></div>
      <div class="cols-2 grid" style="margin-top:12px">
        <div class="card"><div class="card-h"><h3>Статусы заказов</h3><a href="#/orders" class="small">Все заказы →</a></div>
          <div class="card-b row" style="gap:22px">
            <svg width="120" height="120" viewBox="0 0 120 120" id="donut">${donut}<text x="60" y="56" text-anchor="middle" fill="var(--text)" font-size="22" font-weight="700" id="donut-c">${orders.length}</text><text x="60" y="74" text-anchor="middle" fill="var(--muted)" font-size="10" id="donut-l">заказов</text></svg>
            <div class="donut-legend" style="flex:1">
              ${Object.entries(stCounts).map(([st,n])=>`<div class="row" data-st="${st}"><span class="dot" style="background:${donutColors[st]||'var(--gray)'}"></span>${STATUS_META[st].label}<b>${n}</b></div>`).join('')}
            </div>
          </div></div>
        <div class="card"><div class="card-h"><h3>${isClient?'Расходы по дням':'Выручка по дням'}</h3><span class="row" style="gap:10px;align-items:center"><span class="small faint">14 дней</span><button type="button" class="small rev-link" data-rev-detail>Подробнее</button></span></div>
          <div class="card-b">
            <div class="chart-wrap" id="rev-chart">
              <svg class="spark" width="100%" height="130" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
                <polygon class="area" points="${area}"/>
                <polyline class="line" points="${pts}"/>
                <line class="grid-l" x1="4" y1="${H-8}" x2="${W-8}" y2="${H-8}"/>
                <line class="spark-guide" x1="0" x2="0" y1="6" y2="${H-4}"/>
                <circle class="spark-dot" cx="0" cy="0" r="3.4"/>
                <g class="spark-hits">${series.map((_,i)=>`<rect x="${(i*W/14).toFixed(1)}" y="0" width="${(W/14).toFixed(1)}" height="${H}"/>`).join('')}</g>
              </svg>
              <div class="chart-tip" id="rev-tip"></div>
            </div>
            <div class="row small faint" style="justify-content:space-between"><span>13 дн назад</span><span>пик: ${fmtMoney(maxV)}</span><span>сегодня</span></div>
          </div></div>
      </div>
            <div class="cols-4 grid" style="margin-top:12px">
        <div class="metric"><div class="metric__label">${icon(isAdmin?'card':'chart','ico-sm')} ${isClient?'Расходы (выполнено)':isAdmin?'Чистая выручка':'Выручка (выполнено)'}</div>
          <div class="metric__value">${fmtMoney(revenue)}</div>
          <div class="metric__delta"><span class="delta-up">▲ 12%</span> за 14 дней</div>
          <button type="button" class="metric__more" data-rev-detail>Детализация →</button>
          <span class="metric__ico c-green">${icon('card')}</span></div>
        <div class="metric"><div class="metric__label">${icon('orders','ico-sm')} Активные заказы</div>
          <div class="metric__value">${active}</div>
          <div class="metric__delta">${orders.filter(o=>o.status==='problem').length?`<span class="delta-down">● ${orders.filter(o=>o.status==='problem').length} проблемных</span>`:'без проблем'} </div>
          ${canAnalytics?'<button type="button" class="metric__more" data-active-detail>Детализация →</button>':''}
          <span class="metric__ico c-blue">${icon('orders')}</span></div>
        <div class="metric"><div class="metric__label">${icon('executors','ico-sm')} Исполнители онлайн</div>
          <div class="metric__value">${onlineExecs}</div>
          <div class="metric__delta">из ${noDemo(S.users.filter(x=>x.role==='executor'&&x.ext.status==='active')).length} активных</div>
          <span class="metric__ico c-violet">${icon('executors')}</span></div>
        <div class="metric"><div class="metric__label">${icon('calc','ico-sm')} Средний чек</div>
          <div class="metric__value">${fmtMoney(avg)}</div>
          <div class="metric__delta">${done.length} выполненных заказов</div>
          <span class="metric__ico c-yellow">${icon('calc')}</span></div>
      </div>

      ${!canAnalytics?``:`
      <div class="cols-2 grid" style="margin-top:12px">
        <div class="card"><div class="card-h"><h3>ТОП исполнителей</h3><a href="#/executors" class="small">Все →</a></div>
          <div class="card-b stack" style="gap:2px">
            ${topExecs.map((e2,i)=>{const bal = window.Finance ? Finance.balanceOf(e2.id) : (Number(e2.ext.earned)||0); return `<div class="list-row"><span class="rank rank--${i+1}">${i+1}</span>${avatarHTML(e2)}<span style="flex:1;min-width:0"><b class="small">${esc(e2.full_name)}</b><div class="cell-sub">${esc(e2.ext.specializations[0]||'')}</div></span><b class="small ${bal<0?'neg':''}">${fmtMoney(bal)}</b></div>`;}).join('')}
          </div></div>
        <div class="card"><div class="card-h"><h3>ТОП клиентов</h3><a href="#/clients" class="small">Все →</a></div>
          <div class="card-b stack" style="gap:2px">
            ${topClients.map(({c,sum},i)=>`<div class="list-row"><span class="rank rank--${i+1}">${i+1}</span>${avatarHTML(c)}<span style="flex:1;min-width:0"><b class="small">${esc(c.full_name)}</b><div class="cell-sub">${c.ordersCount||noDemo(S.orders.filter(o=>o.client_id===c.id)).length} заказов</div></span><b class="small">${fmtMoney(sum)}</b></div>`).join('')}
          </div></div>
      </div>
      ${canAnalytics?`
      <div class="card" style="margin-top:12px">
        <div class="card-h"><h3>${icon('users')} Пользователи</h3><span class="row" style="gap:10px;align-items:center"><span class="badge ${reg14Total?'c-green':'c-gray'}">+${reg14Total} за 14 дней</span><button type="button" class="rev-link" data-reg-detail>Детализация →</button></span></div>
        <div class="card-b">
          <div class="reg-row">
            <div class="reg-summary">
              <div class="reg-total"><b>${regTotalAll}</b><span class="small muted">всего пользователей</span></div>
              <div class="reg-split"><span class="dot" style="background:var(--accent)"></span><b>${regClientsAll}</b> клиентов</div>
              <div class="reg-split"><span class="dot" style="background:var(--green)"></span><b>${regExecutorsAll}</b> исполнителей</div>
            </div>
            ${reg14Total ? `<div class="chart-wrap chart-wrap--reg">
              <svg class="reg-chart" viewBox="0 0 320 64" preserveAspectRatio="none" aria-label="Приток пользователей за 14 дней">
                <line class="rb-base" x1="0" y1="53" x2="320" y2="53"/>
                ${reg14Bars}
              </svg>
              <div class="chart-tip" id="reg-tip"></div>
            </div>` : `<div class="reg-empty small faint">За 14 дней новых регистраций нет</div>`}
          </div>
          <div class="small faint" style="margin-top:4px">приток за 14 дней по дате регистрации</div>
        </div>
      </div>`:''}`}
      ${canAnalytics?`
      <div class="card" style="margin-top:12px"><div class="card-h"><h3>${icon('chart')} Использование функций платформы</h3><span class="badge c-gray">согласие на статистику</span></div>
        <div class="card-b stack" style="gap:10px">
          ${noDemo(S.featureUsage).map(f=>`<div class="bar-row"><span class="small">${esc(f.name)}</span><span class="progress"><span style="width:${f.share*2.6}%"></span></span><b>${f.share}%</b></div>`).join('')}
        </div></div>`:`
      <div class="card" style="display:none;margin-top:12px"><div class="card-h"><h3>Активность команды</h3><span class="badge c-gray">14 дней</span></div>
        <div class="card-b stack" style="gap:10px">
            ${noDemo(S.featureUsage).slice(0,4).map(f=>`<div class="bar-row"><span class="small">${esc(f.name)}</span><span class="progress"><span style="width:${f.share*2.6}%"></span></span><b>${f.share}%</b></div>`).join('')}
        </div></div>`}
      `;

    $$('[data-oid]', root).forEach(el=>el.onclick=()=>CRM.openOrderDetail(el.dataset.oid));
    $$('[data-rev-detail]', root).forEach(el=>el.onclick=e=>{ e.preventDefault(); openRevenueDetail(); });
    $$('[data-active-detail]', root).forEach(el=>el.onclick=e=>{ e.preventDefault(); openActiveOrdersDetail(); });
    $$('[data-reg-detail]', root).forEach(el=>el.onclick=e=>{ e.preventDefault(); openRegistrationsDetail(); });
    /* Графики реагируют на курсор: направляющая, точка и подсказка по дню */
    const sparkLabels = Array.from({length:14},(_,i)=>{
      const d = new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate()-13+i);
      return d.toLocaleDateString('ru-RU',{ day:'numeric', month:'short' });
    });
    const bindSparkHover = (svg, tip, posX, posY) => {
      if (!svg || !tip) return;
      const guide = svg.querySelector('.spark-guide');
      const dot = svg.querySelector('.spark-dot');
      const hits = [...svg.querySelectorAll('.spark-hits rect')];
      const wrap = tip.parentElement;
      const show = i => {
        const v = series[i] || 0;
        if (guide){ guide.setAttribute('x1', posX(i)); guide.setAttribute('x2', posX(i)); }
        if (dot){ dot.setAttribute('cx', posX(i)); dot.setAttribute('cy', posY(v)); }
        svg.classList.add('is-hover');
        const r = (hits[i] || svg).getBoundingClientRect();
        const wr = wrap.getBoundingClientRect();
        const left = Math.min(Math.max(r.left + r.width/2 - wr.left, 48), Math.max(48, wr.width - 48));
        tip.style.left = left + 'px';
        tip.innerHTML = `<b>${sparkLabels[i]}</b><span>${fmtMoney(v)}</span>`;
        tip.classList.add('on');
      };
      const hide = ()=>{ svg.classList.remove('is-hover'); tip.classList.remove('on'); };
      hits.forEach((r, i)=>{
        r.addEventListener('mouseenter', ()=>show(i));
        r.addEventListener('mousemove', ()=>show(i));
      });
      svg.addEventListener('mouseleave', hide);
    };
    bindSparkHover(root.querySelector('.chart-wrap--hero svg'), root.querySelector('#hero-tip'),
      i => i/13*212+4, v => 58-(v/maxV)*44);
    bindSparkHover(root.querySelector('#rev-chart svg'), root.querySelector('#rev-tip'),
      i => (i/13)*(W-8)+4, v => H-8-(v/maxV)*(H-24));
    bindChartSelect(root.querySelector('.chart-wrap--hero'), { items: series.map((v,i)=>({ label: sparkLabels[i], value: v })), hit:'.spark-hits rect' });
    bindChartSelect(root.querySelector('#rev-chart'), { items: series.map((v,i)=>({ label: sparkLabels[i], value: v })), hit:'.spark-hits rect', top:true });
    const regWrap = root.querySelector('.chart-wrap--reg');
    if (regWrap){
      bindRegHover(regWrap, reg14);
      bindChartSelect(regWrap, { items: reg14, hit:'[data-ri]', indexAttr:'ri', value:i=>Number(reg14[i].total)||0, top:true, period:c=>`${c} ${dayPlural(c)}` });
    }
    /* Donut: сегмент под курсором показывается в центре и подсвечивает легенду */
    const donutSvg = root.querySelector('#donut');
    if (donutSvg){
      const cEl = donutSvg.querySelector('#donut-c');
      const lEl = donutSvg.querySelector('#donut-l');
      const totalN = orders.length;
      const legendRows = root.querySelectorAll('.donut-legend .row');
      const reset = ()=>{
        if (cEl) cEl.textContent = totalN;
        if (lEl) lEl.textContent = 'заказов';
        legendRows.forEach(r => r.classList.remove('on'));
      };
      donutSvg.querySelectorAll('.donut-hit').forEach(hit=>{
        const st = hit.dataset.st;
        const vis = donutSvg.querySelector(`.donut-seg[data-st="${st}"]`);
        hit.addEventListener('mouseenter', ()=>{
          if (vis) vis.classList.add('is-on');
          if (cEl) cEl.textContent = hit.dataset.n;
          if (lEl) lEl.textContent = (STATUS_META[st] || {}).label || '';
          legendRows.forEach(r => r.classList.toggle('on', r.dataset.st === st));
        });
        hit.addEventListener('mouseleave', ()=>{
          if (vis) vis.classList.remove('is-on');
          reset();
        });
      });
    }
    /* Живые часы: обновляем ровно на границе каждой минуты (полная синхронизация с системными часами).
       Ищем часы в живом DOM, а не в захваченном root (render создаёт новые элементы). */
    clearTimeout(window.__dashClockTimer);
    const clockTick = () => {
      const el = document.querySelector('.dash-clock');
      if (el && document.body.contains(el)){
        el.textContent = new Date().toLocaleTimeString('ru-RU', { hour:'2-digit', minute:'2-digit', timeZone: currentTz() });
      }
      const now = new Date();
      const msToNextMinute = (60 - now.getSeconds()) * 1000 - now.getMilliseconds() + 20;
      window.__dashClockTimer = setTimeout(clockTick, msToNextMinute);
    };
    clockTick();
  }

  /* ---------- Детализация выручки: любые периоды + разбивка по заказам ---------- */
  let revRange = null;
  const REV_PRESETS = [
    { id:'7',   label:'7 дней',   days:7 },
    { id:'30',  label:'30 дней',  days:30 },
    { id:'90',  label:'90 дней',  days:90 },
    { id:'365', label:'Год',      days:365 },
    { id:'all', label:'Всё время', days:0 }
  ];
  /* Дата выполнения заказа: первая запись истории «Выполнено» */
  function revDoneAt(o){
    const h = (o.history || []).find(x => String((x && x.txt) || '').includes('Выполнено'));
    return (h && h.t) ? h.t : (o.updated_at || o.created_at);
  }
  function revDayStart(ts){ const d = new Date(ts); d.setHours(0,0,0,0); return d.getTime(); }
  function revISO(ts){ const d = new Date(ts); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); }
  function revFromISO(s){
    const p = String(s || '').split('-').map(Number);
    if (p.length !== 3 || !p[0] || !p[1] || !p[2]) return null;
    return new Date(p[0], p[1]-1, p[2]).getTime();
  }
  function revRangeFor(preset, firstAt){
    const today = revDayStart(Date.now());
    if (preset === 'all') return { preset:'all', from: revDayStart(firstAt || today), to: today + DAY };
    const days = (REV_PRESETS.find(p => p.id === preset) || { days:30 }).days;
    return { preset, from: today - (days-1)*DAY, to: today + DAY };
  }
  function revClientName(o){
    const c = clientById(o.client_id) || ((o.client_ids || []).map(id => userById(id)).filter(Boolean)[0]);
    return c ? c.full_name : '';
  }
  function revExecNames(o){
    return (o.executors || []).map(e => userById(e.uid)).filter(Boolean).map(x => {
      const parts = String(x.full_name || '').split(' ');
      return parts[0] + (parts[1] ? ' ' + parts[1][0] + '.' : '');
    });
  }
  function revExecFullNames(o){
    return (o.executors || []).map(e => userById(e.uid)).filter(Boolean).map(x => x.full_name);
  }
  const revPlural = n => (n%10===1 && n%100!==11) ? 'заказ'
    : ((n%10>=2 && n%10<=4 && !(n%100>=12 && n%100<=14)) ? 'заказа' : 'заказов');
  const svcPlural = n => (n%10===1 && n%100!==11) ? 'услуга'
    : ((n%10>=2 && n%10<=4 && !(n%100>=12 && n%100<=14)) ? 'услуги' : 'услуг');
  const dayPlural = n => (n%10===1 && n%100!==11) ? 'день'
    : ((n%10>=2 && n%10<=4 && !(n%100>=12 && n%100<=14)) ? 'дня' : 'дней');
  /* ---------- Экспорт детализации: сводка + расшифровка ---------- */
  const REV_COLS = ['Заказ','Клиент','Ниша','Проект','Менеджер','Исполнители','Выполнен','Сумма','Доля, %','Исполнителям','Менеджеру','Админу','Остаток','Оплачено клиентом','Долг','Долг исполнителям','Долг менеджеру','Статус'];
  const revNum = v => (Math.round((Number(v) || 0) * 100) / 100).toFixed(2).replace('.', ',');
  /* Объём заказа: аудио — минуты; файлы — суммы по исполнителям;
     иначе — явный o.volume. Для агрегатов по услугам/специализациям. */
  function revOrderVolume(o){
    const audio = Number(o.audio) || 0;
    if (audio > 0) return { v: Math.round(audio * 10) / 10, u: 'мин' };
    let sum = 0;
    (o.files || []).forEach(f => {
      if (!f) return;
      if (f.volumes && typeof f.volumes === 'object'){
        Object.values(f.volumes).forEach(v => { sum += Number(v) || 0; });
      } else {
        sum += Number(f.volume || f.size || f.pages || 0) || 0;
      }
    });
    if (!sum) sum = Number(o.volume) || 0;
    const unit = o.volume_unit || (String(o.nish_id) === 'n1' ? 'мин' : 'стр.');
    return { v: Math.round(sum * 10) / 10, u: unit };
  }
  function revData(rows, total, from, to){
    const u = user();
    const days = Math.max(1, Math.round((revDayStart(to - 1) - revDayStart(from)) / DAY) + 1);
    /* Оборот привязан к выбранному периоду: все неархивные заказы,
       созданные в нём. Архив — мягкое удаление и в оборот не входит. */
    const allDone = ordersFor(u).filter(o => o.status !== 'archived' && (Number(o.created_at) || 0) >= from && (Number(o.created_at) || 0) < to);
    const allTotal = allDone.reduce((a,o) => a + (Number(o.total) || 0), 0);
    const top = rows.reduce((a,x) => (!a || (Number(x.o.total)||0) > (Number(a.o.total)||0)) ? x : a, null);
    const list = rows.map(x => {
      const o = x.o;
      const sp = window.Finance ? Finance.split(o) : { exec:0, manager:0, admin:0, left:0 };
      const dbt = window.Finance ? Finance.debts(o) : { total:0, exec:0, manager:0 };
      const mgr = userById(o.manager_id) || {};
      const vol = revOrderVolume(o);
      return {
        order_id: o.order_id || '',
        client: revClientName(o),
        service: o.service || '',
        niche: nicheName(o.nish_id),
        project: (S.projects.find(p => p.id === o.project_id) || {}).name || '',
        manager: mgr.full_name || '',
        executors: revExecFullNames(o).join(', '),
        done_at: revISO(x.at),
        total: Number(o.total) || 0,
        share: total ? (Number(o.total) || 0) / total * 100 : 0,
        exec_total: sp.exec || 0,
        manager_fee: sp.manager || 0,
        admin: sp.admin || 0,
        left: sp.left || 0,
        paid_amount: Number(o.paid_amount) || 0,
        debt: dbt.total || 0,
        debt_exec: dbt.exec || 0,
        debt_manager: dbt.manager || 0,
        volume: vol.v,
        volume_unit: vol.u,
        status: (STATUS_META[o.status] || {}).label || o.status || ''
      };
    });
    /* Расшифровка по исполнителям и по дням — для отдельных листов Excel */
    const byExecutor = [];
    rows.forEach(x => {
      const o = x.o;
      (o.executors || []).forEach(e => {
        const ex = userById(e.uid) || {};
        const amount = Number(e.amount) || 0;
        const paid = Math.max(0, Math.min(amount, Number(e.paid != null ? e.paid : (e.is_paid ? amount : 0)) || 0));
        byExecutor.push({ order_id: o.order_id || '', executor: ex.full_name || e.uid, amount, paid, debt: Math.max(0, amount - paid) });
      });
    });
    const dayMap = new Map();
    rows.forEach(x => {
      const d = revISO(x.at);
      const cur = dayMap.get(d) || { date: d, orders: 0, revenue: 0 };
      cur.orders += 1;
      cur.revenue += Number(x.o.total) || 0;
      dayMap.set(d, cur);
    });
    const byDay = [...dayMap.values()].sort((a,b) => a.date.localeCompare(b.date));
    const sumBy = key => list.reduce((a,r) => a + (Number(r[key]) || 0), 0);
    return {
      meta: {
        generated_at: new Date().toISOString(),
        generated_by: u ? u.full_name : '',
        period: { from: revISO(from), to: revISO(to - DAY), days, label: fmtDate(from) + ' — ' + fmtDate(to - DAY) },
        preset: revRange ? revRange.preset : 'custom',
        note: 'Только выполненные заказы'
      },
      totals: {
        revenue: total,
        orders: rows.length,
        avg: rows.length ? Math.round(total / rows.length) : 0,
        top: top ? (Number(top.o.total) || 0) : 0,
        share_of_all: allTotal ? total / allTotal * 100 : 0,
        admin: sumBy('admin'),
        manager: sumBy('manager_fee'),
        left: sumBy('left'),
        system: allTotal
      },
      rows: list,
      byExecutor,
      byDay
    };
  }
  /* ---------- Статистика по разрезам: услуги, клиенты, исполнители ----------
     Одна и та же структура метрики для всех таблиц: выручка, заказы,
     средний чек, доля выручки, долг. Исполнителю дополнительно —
     начислено, оплачено и его долг. */
  const REV_AGG_DIMS = {
    service:  { label: 'Услуги',        empty: 'Без услуги',    none: 'Услуг за период нет' },
    niche:    { label: 'Специализации', empty: 'Без специализации', none: 'Специализаций за период нет' },
    client:   { label: 'Клиенты',       empty: 'Без клиента',   none: 'Клиентов за период нет' },
    executor: { label: 'Исполнители',   empty: 'Без исполнителя', none: 'Исполнителей за период нет' }
  };
  function revAggDims(){ return ['niche', 'client', 'executor']; }
  function revAggDim(dim){
    const staff = ['admin','top_manager','manager'].includes((typeof me === 'function' && me() ? me().role : ''));
    const dims = staff ? revAggDims() : ['niche'];
    return dims.includes(dim) ? dim : 'niche';
  }
  function revAggLabel(dim, key){
    const d = REV_AGG_DIMS[dim];
    return key || d.empty;
  }
  /* Метрики одного разреза. Используется в интерфейсе и в экспорте. */
  function revAggMetrics(dim, items, revenue){
    const vol = true;
    const list = (items || []).map(it => ({
      key: it.key,
      label: it.label,
      revenue: Number(it.revenue) || 0,
      orders: it.orders || 0,
      avg: it.orders ? Math.round((Number(it.revenue) || 0) / it.orders) : 0,
      share: revenue ? (Number(it.revenue) || 0) / revenue * 100 : 0,
      debt: Number(it.debt) || 0,
      volume: vol ? Number(it.volume) || 0 : null,
      volume_unit: vol ? (it.volume_unit || '') : null,
      avg_volume: vol && it.orders ? Math.round((Number(it.volume) || 0) / it.orders * 10) / 10 : null,
      services: it.services || null,
      accrued: dim === 'executor' ? Number(it.accrued) || 0 : null,
      paid: dim === 'executor' ? Number(it.paid) || 0 : null,
      exec_debt: dim === 'executor' ? Number(it.debt) || 0 : null
    }));
    return list.sort((a, b) => b.revenue - a.revenue || a.label.localeCompare(b.label, 'ru'));
  }
  /* Метаданные заказа (услуга и объём) — из строк детализации: у заказов
     исполнителя своих полей нет, а объём и услуга нужны и там. */
  function revAggServices(map, revenue){
    return [...map.values()].map(s => ({
      key: s.key,
      label: s.label,
      revenue: s.revenue,
      orders: s.orders,
      avg: s.orders ? Math.round(s.revenue / s.orders) : 0,
      share: revenue ? s.revenue / revenue * 100 : 0,
      debt: s.debt,
      volume: s.volume,
      volume_unit: s.volume_unit,
      avg_volume: s.orders ? Math.round(s.volume / s.orders * 10) / 10 : null,
      accrued: s.accrued != null ? s.accrued : null,
      paid: s.paid != null ? s.paid : null
    })).sort((a, b) => b.revenue - a.revenue || a.label.localeCompare(b.label, 'ru'));
  }
  function revAggregate(rows, byExecutor, dim, revenue){
    const meta = new Map();
    (rows || []).forEach(r => { if (r.order_id) meta.set(r.order_id, r); });
    if (dim === 'executor'){
      /* Исполнители — из расшифровки заказ/исполнитель: сумма долей равна
         выручке, оплата и долг считаются по каждому исполнителю, а объём и
         услуга подтягиваются из метаданных заказа (один раз на заказ). */
      const map = new Map();
      (byExecutor || []).forEach(r => {
        const key = r.executor || '';
        const o = meta.get(r.order_id) || {};
        const amount = Number(r.amount) || 0;
        const paid = Number(r.paid) || 0;
        const cur = map.get(key) || { key, label: revAggLabel(dim, key), revenue:0, orders:0, debt:0,
          volume:0, volume_unit:'', accrued:0, paid:0, orderSet:new Set(), services:new Map() };
        cur.revenue += amount;
        cur.accrued += amount;
        cur.paid += paid;
        cur.debt += Number(r.debt) || 0;
        const sk = o.service || '';
        const sv = cur.services.get(sk) || { key:sk, label:revAggLabel('service', sk), revenue:0, orders:0, debt:0,
          volume:0, volume_unit:'', accrued:0, paid:0, orderSet:new Set() };
        sv.revenue += amount;
        sv.accrued += amount;
        sv.paid += paid;
        sv.debt += Number(r.debt) || 0;
        if (r.order_id && !sv.orderSet.has(r.order_id)){
          sv.orderSet.add(r.order_id);
          sv.orders += 1;
          sv.volume += Number(o.volume) || 0;
          if (!sv.volume_unit) sv.volume_unit = o.volume_unit || '';
        }
        cur.services.set(sk, sv);
        if (r.order_id && !cur.orderSet.has(r.order_id)){
          cur.orderSet.add(r.order_id);
          cur.orders += 1;
          cur.volume += Number(o.volume) || 0;
          if (!cur.volume_unit) cur.volume_unit = o.volume_unit || '';
        }
        map.set(key, cur);
      });
      return revAggMetrics(dim, [...map.values()].map(g => ({ ...g, services: revAggServices(g.services, revenue) })), revenue);
    }
    /* Клиенты — по уникальным заказам, с разрезом по услугам внутри. */
    const map = new Map();
    (rows || []).forEach(r => {
      const key = r[dim] || '';
      const cur = map.get(key) || { key, label: revAggLabel(dim, key), revenue:0, orders:0, debt:0,
        volume:0, volume_unit:'', services:new Map() };
      cur.revenue += Number(r.total) || 0;
      cur.orders += 1;
      cur.debt += Number(r.debt) || 0;
      cur.volume += Number(r.volume) || 0;
      if (!cur.volume_unit) cur.volume_unit = r.volume_unit || '';
      const sk = r.service || '';
      const sv = cur.services.get(sk) || { key:sk, label:revAggLabel('service', sk), revenue:0, orders:0, debt:0, volume:0, volume_unit:'' };
      sv.revenue += Number(r.total) || 0;
      sv.orders += 1;
      sv.debt += Number(r.debt) || 0;
      sv.volume += Number(r.volume) || 0;
      if (!sv.volume_unit) sv.volume_unit = r.volume_unit || '';
      cur.services.set(sk, sv);
      map.set(key, cur);
    });
    return revAggMetrics(dim, [...map.values()].map(g => ({ ...g, services: revAggServices(g.services, revenue) })), revenue);
  }
  function revNicheAggregate(rows, revenue){
    const map = new Map();
    (rows || []).forEach(r => {
      const key = r.niche || '';
      const g = map.get(key) || { key, label: revAggLabel('niche', key), revenue:0, orders:0, debt:0, volume:0, volume_unit:'', services:new Map() };
      g.revenue += Number(r.total) || 0;
      g.orders += 1;
      g.debt += Number(r.debt) || 0;
      g.volume += Number(r.volume) || 0;
      if (!g.volume_unit) g.volume_unit = r.volume_unit || '';
      const sk = r.service || '';
      const s = g.services.get(sk) || { key:sk, label:revAggLabel('service', sk), revenue:0, orders:0, debt:0, volume:0, volume_unit:'' };
      s.revenue += Number(r.total) || 0;
      s.orders += 1;
      s.debt += Number(r.debt) || 0;
      s.volume += Number(r.volume) || 0;
      if (!s.volume_unit) s.volume_unit = r.volume_unit || '';
      g.services.set(sk, s);
      map.set(key, g);
    });
    return revAggMetrics('niche', [...map.values()].map(g => ({
      ...g,
      services: revAggMetrics('service', [...g.services.values()], revenue)
    })), revenue);
  }
  function revAggStats(rows, byExecutor, revenue){
    const out = {};
    revAggDims().forEach(dim => {
      out[dim] = dim === 'niche' ? revNicheAggregate(rows, revenue) : revAggregate(rows, byExecutor, dim, revenue);
    });
    return out;
  }

  function revDownload(name, blob){
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 4000);
  }
  function revFileName(data, ext){
    return 'vyruchka_' + data.meta.period.from + '_' + data.meta.period.to + '.' + ext;
  }
  function revSum(data, key){
    return data.rows.reduce((a,r) => a + (Number(r[key]) || 0), 0);
  }
  function revExportCsv(data){
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const lines = [REV_COLS.map(q).join(';')];
    data.rows.forEach(r => {
      lines.push([r.order_id, r.client, r.niche, r.project, r.manager, r.executors, r.done_at,
        revNum(r.total), r.share.toFixed(1).replace('.', ','), revNum(r.exec_total),
        revNum(r.manager_fee), revNum(r.admin), revNum(r.left), revNum(r.paid_amount),
        revNum(r.debt), revNum(r.debt_exec), revNum(r.debt_manager), r.status].map(q).join(';'));
    });
    lines.push(['Итого', data.rows.length + ' ' + revPlural(data.rows.length), '', '', '', '', '',
      revNum(data.totals.revenue), '100,0', revNum(revSum(data,'exec_total')),
      revNum(revSum(data,'manager_fee')), revNum(revSum(data,'admin')), revNum(revSum(data,'left')),
      revNum(revSum(data,'paid_amount')), revNum(revSum(data,'debt')), revNum(revSum(data,'debt_exec')),
      revNum(revSum(data,'debt_manager')), ''].map(q).join(';'));
    revDownload(revFileName(data, 'csv'), new Blob(['\ufeff' + lines.join('\r\n')], { type:'text/csv;charset=utf-8' }));
    toast(`Детализация: ${data.rows.length} ${revPlural(data.rows.length)} в CSV`, 'ok');
  }
  function revExportXlsx(data){
    const header = REV_COLS;
    const rows = data.rows.map(r => [r.order_id, r.client, r.niche, r.project, r.manager, r.executors,
      r.done_at, r.total, +r.share.toFixed(1), r.exec_total, r.manager_fee, r.admin, r.left,
      r.paid_amount, r.debt, r.debt_exec, r.debt_manager, r.status]);
    rows.push(['Итого', data.rows.length + ' ' + revPlural(data.rows.length), '', '', '', '', '',
      data.totals.revenue, 100, revSum(data,'exec_total'), revSum(data,'manager_fee'),
      revSum(data,'admin'), revSum(data,'left'), revSum(data,'paid_amount'),
      revSum(data,'debt'), revSum(data,'debt_exec'), revSum(data,'debt_manager'), '']);
    const summary = [
      ['Детализация выручки', ''],
      ['Период', data.meta.period.label],
      ['Дней', data.meta.period.days],
      ['Выручка', data.totals.revenue],
      ['Админам', data.totals.admin],
      ['Менеджерам', data.totals.manager],
      ['Свободный остаток', data.totals.left],
      ['Общий оборот системы', data.totals.system],
      ['Заказов', data.totals.orders],
      ['Средний чек', data.totals.avg],
      ['Крупнейший заказ', data.totals.top],
      ['Доля от всей выручки, %', +data.totals.share_of_all.toFixed(1)],
      ['Сформировано', new Date().toLocaleString('ru-RU')],
      ['Пользователь', data.meta.generated_by],
      ['Примечание', data.meta.note]
    ];
    const execSum = k => data.byExecutor.reduce((a,r) => a + (Number(r[k]) || 0), 0);
    const execRows = [['Заказ','Исполнитель','Доля','Оплачено','Долг']];
    data.byExecutor.forEach(r => execRows.push([r.order_id, r.executor, r.amount, r.paid, r.debt]));
    execRows.push(['Итого', '', execSum('amount'), execSum('paid'), execSum('debt')]);
    const dayRows = [['Дата','Заказов','Выручка']];
    data.byDay.forEach(r => dayRows.push([r.date, r.orders, r.revenue]));
    dayRows.push(['Итого', data.totals.orders, data.totals.revenue]);
    const book = { 'Сводка': summary, 'Заказы': [header, ...rows], 'Исполнители': execRows, 'По дням': dayRows };
    revAggDims().forEach(dim => {
      const stats = dim === 'niche'
        ? revNicheAggregate(data.rows, data.totals.revenue)
        : revAggregate(data.rows, data.byExecutor, dim, data.totals.revenue);
      if (!stats.length) return;
      const exec = dim === 'executor';
      const sum = k => stats.reduce((a, r) => a + (Number(r[k]) || 0), 0);
      if (dim === 'niche'){
        const head = ['Специализация', 'Услуга', 'Выручка', 'Заказов', 'Объём', 'Ср. объём', 'Средний чек', 'Доля выручки, %', 'Долг'];
        const aggRows = [];
        stats.forEach(g => {
          aggRows.push([g.label, 'Все услуги', g.revenue, g.orders, g.volume || '', g.avg_volume || '', g.avg, +g.share.toFixed(1), g.debt]);
          (g.services || []).forEach(s => {
            aggRows.push(['', s.label, s.revenue, s.orders, s.volume || '', s.avg_volume || '', s.avg, +s.share.toFixed(1), s.debt]);
          });
        });
        aggRows.push(['Итого', '', data.totals.revenue, data.totals.orders, sum('volume'), '', data.totals.avg, 100, sum('debt')]);
        book['По специализациям'] = [head, ...aggRows];
        return;
      }
      const head = [REV_AGG_DIMS[dim].label, 'Выручка', 'Заказов', 'Средний чек', 'Доля выручки, %']
        .concat(exec ? ['Начислено', 'Оплачено'] : [], ['Долг']);
      const aggRows = stats.map(r => [r.label, r.revenue, r.orders, r.avg, +r.share.toFixed(1)]
        .concat(exec ? [r.accrued, r.paid] : [], [r.debt]));
      aggRows.push(['Итого', sum('revenue'), data.totals.orders, data.totals.avg, 100]
        .concat(exec ? [sum('accrued'), sum('paid')] : [], [sum('debt')]));
      book['По ' + REV_AGG_DIMS[dim].label.toLowerCase()] = [head, ...aggRows];
    });
    revDownload(revFileName(data, 'xlsx'), new Blob([AWX.writeSheets(book)], { type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    toast(`Детализация: ${data.rows.length} ${revPlural(data.rows.length)} в Excel`, 'ok');
  }
  function revExportJson(data){
    revDownload(revFileName(data, 'json'), new Blob([JSON.stringify(data, null, 2)], { type:'application/json;charset=utf-8' }));
    toast('Детализация выгружена в JSON', 'ok');
  }
  function revCopyTsv(data){
    const lines = [REV_COLS.join('\t')];
    data.rows.forEach(r => {
      lines.push([r.order_id, r.client, r.niche, r.project, r.manager, r.executors, r.done_at,
        revNum(r.total), r.share.toFixed(1).replace('.', ','), revNum(r.exec_total),
        revNum(r.manager_fee), revNum(r.admin), revNum(r.left), revNum(r.paid_amount),
        revNum(r.debt), revNum(r.debt_exec), revNum(r.debt_manager), r.status].join('\t'));
    });
    const text = lines.join('\n');
    if (navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(()=>toast('Таблица скопирована','ok')).catch(()=>toast('Не удалось скопировать','err'));
    } else toast('Копирование недоступно','warn');
  }
  function drawRevenueDetail(box, u, base, firstAt){
    const from = revRange.from, to = revRange.to;
    const rows = base.filter(x => x.at >= from && x.at < to).sort((a,b) => b.at - a.at);
    const total = rows.reduce((a,x) => a + (x.o.total || 0), 0);
    const avg = rows.length ? total / rows.length : 0;
    const top = rows.reduce((a,x) => (!a || (x.o.total||0) > (a.o.total||0)) ? x : a, null);
    const days = Math.max(1, Math.round((revDayStart(to - 1) - revDayStart(from)) / DAY) + 1);
    const data = revData(rows, total, from, to);
    const agg = revAggStats(data.rows, data.byExecutor, total);
    const series = revChartSeries(rows, from, to);
    const bucketWord = series.bucketDays === 1 ? 'дням' : series.bucketDays === 7 ? 'неделям' : 'месяцам';
    const labelEvery = Math.max(1, Math.ceil(series.items.length / 7));
    const mgrItems = revManagerItems(data.rows);
    const mgrMax = Math.max(1, ...mgrItems.map(x => x.value));
    const mgrBars = mgrItems.length
      ? mgrItems.map(x => `<div class="rev-bar-row" title="${esc(x.label)}: ${fmtMoney(x.value)}"><span class="rev-bar-name">${esc(x.label)}</span><span class="rev-bar-track"><span class="rev-bar-fill" style="width:${Math.max(2, Math.round(x.value / mgrMax * 100))}%"></span></span><b>${fmtMoney(x.value)}</b></div>`).join('')
      : '<div class="small faint">Нет данных</div>';

    /* В карточке выручки — доля именно этого профиля, без пояснений. */
    const role = u.role;
    const myShare = role === 'admin' ? data.totals.admin
      : (role === 'manager' || role === 'top_manager') ? data.totals.manager
      : role === 'executor'
        ? rows.reduce((sum, x) => sum + (x.o.executors || []).filter(e => e.uid === u.id)
            .reduce((s, e) => s + (Number(e.amount) || 0), 0), 0)
        : total;
    const myShareLabel = role === 'admin' ? 'Выручка админа'
      : (role === 'manager' || role === 'top_manager') ? 'Выручка менеджера'
      : role === 'executor' ? 'Выручка исполнителя' : 'Расходы';

    const presetHtml = REV_PRESETS.map(p =>
      `<button type="button" class="btn btn--sm ${revRange.preset === p.id ? 'btn--primary' : 'btn--ghost'}" data-rp="${p.id}">${p.label}</button>`).join('');

    box.innerHTML = `
      <div class="rev-toolbar">
        <div class="rev-presets">${presetHtml}</div>
        <div class="rev-range">
          <label>с <input type="date" id="rev-from" value="${revISO(from)}" aria-label="Начало периода"></label>
          <label>по <input type="date" id="rev-to" value="${revISO(to - DAY)}" aria-label="Конец периода"></label>
          <button type="button" class="btn btn--ghost btn--sm" data-rev-apply>Применить</button>
          <button type="button" class="btn btn--soft btn--sm" data-rev-export>${icon('export','ico-sm')} Экспорт</button>
        </div>
      </div>
      <div class="rev-period small muted">${fmtDate(from)} — ${fmtDate(to - DAY)} · ${days} ${dayPlural(days)} · только выполненные заказы</div>
      <div class="rev-cards">
        <div class="rev-card"><span class="small muted">${myShareLabel}</span><b>${fmtMoney(myShare)}</b></div>
        <div class="rev-card rev-card--reserve">
          <span class="small muted">Свободный остаток</span>
          <b class="${Finance.reserveBalance()<0?'neg':''}">${fmtMoney(Finance.reserveBalance())}</b>
          <div class="rev-reserve-actions">
            ${role==='admin'?`<button class="iconbtn rev-reserve-adj" type="button" data-rev-reserve-adjust title="Изменить резерв">${icon('edit','ico-sm')}</button>`:''}
            <button class="iconbtn rev-reserve-hist" type="button" data-rev-reserve-history title="История резерва">${icon('clock','ico-sm')}<span>История</span></button>
          </div>
        </div>
        <div class="rev-card" title="Все неархивные заказы, созданные в выбранном периоде"><span class="small muted">Оборот за период</span><b>${fmtMoney(data.totals.system)}</b></div>
        <div class="rev-card"><span class="small muted">Заказов</span><b>${rows.length}</b></div>
        <div class="rev-card"><span class="small muted">Средний чек</span><b>${rows.length ? fmtMoney(Math.round(avg)) : '—'}</b></div>
        <div class="rev-card"><span class="small muted">Крупнейший заказ</span><b>${top ? fmtMoney(top.o.total || 0) : '—'}</b></div>
      </div>
      ${rows.length ? `<div class="rev-charts">
        <div class="rev-chart-block">
          <div class="row row--between rev-chart-head"><b class="small">${role === 'client' ? 'Расходы по' : 'Выручка по'} ${bucketWord}</b><span class="small faint">${fmtMoney(total)}</span></div>
          ${chartBars(series.items, { height:150, labelEvery, aria:'Выручка по дням' })}
        </div>
        <div class="rev-chart-block" style="display:${['admin','top_manager','manager'].includes(role)?'':'none'}">
          <div class="row row--between rev-chart-head"><b class="small">Выручка по менеджерам</b><span class="small faint">${fmtMoney(total)}</span></div>
          <div class="rev-bars">${mgrBars}</div>
        </div>
      </div>` : ''}
      <div class="rev-stats" id="rev-stats" data-ragg-view>${rows.length ? revAggViewHtml(agg, revAggDim(revAggState.dim), total) : ''}</div>
      ${rows.length ? `
      <div class="row row--between rev-actions">
        <b class="small">Заказы периода</b>
      </div>
      <div class="tbl-wrap rev-tbl"><table class="tbl">
        <thead><tr><th>Заказ</th><th>Клиент</th><th>Ниша</th><th>Исполнители</th><th>Выполнен</th><th class="pay-cell">Сумма</th><th class="pay-cell">Доля</th></tr></thead>
        <tbody>${rows.map(x => {
          const o = x.o;
          const share = total ? (o.total / total * 100) : 0;
          return `<tr>
            <td><span class="order-id">${esc(o.order_id || '')}</span></td>
            <td>${esc(revClientName(o))}</td>
            <td>${nicheChip(o.nish_id)}</td>
            <td class="small">${esc(revExecNames(o).join(', ') || '—')}</td>
            <td class="small faint">${fmtDate(x.at)}</td>
            <td class="pay-cell">${fmtMoney(o.total || 0)}</td>
            <td class="pay-cell small">${share.toFixed(1).replace('.', ',')}%</td>
          </tr>`;
        }).join('')}</tbody>
        <tfoot><tr><td colspan="5"><b>Итого: ${rows.length} ${revPlural(rows.length)}</b></td>
          <td class="pay-cell"><b>${fmtMoney(total)}</b></td><td class="pay-cell"><b>100,0%</b></td></tr></tfoot>
      </table></div>` : `<div class="empty" style="padding:26px 0">${icon('chart')}<span>За этот период выполненных заказов нет</span></div>`}
    `;

    box.querySelectorAll('[data-rp]').forEach(b => b.onclick = () => {
      revRange = revRangeFor(b.dataset.rp, firstAt);
      drawRevenueDetail(box, u, base, firstAt);
    });
    const apply = box.querySelector('[data-rev-apply]');
    if (apply) apply.onclick = () => {
      const f = revFromISO(box.querySelector('#rev-from').value);
      const t2 = revFromISO(box.querySelector('#rev-to').value);
      if (f == null || t2 == null){ toast('Укажите обе даты периода', 'warn'); return; }
      if (f > t2){ toast('Дата начала позже даты окончания', 'warn'); return; }
      revRange = { preset:'custom', from:f, to: t2 + DAY };
      drawRevenueDetail(box, u, base, firstAt);
    };
    const dailyWrap = box.querySelector('.rev-charts .rev-chart-block .chart-wrap');
    if (dailyWrap){
      bindChartBars(dailyWrap, series.items, item => `<b>${esc(item.fullLabel)}</b><span>${fmtMoney(item.value)} · ${item.count} ${revPlural(item.count)}</span>`);
      bindChartSelect(dailyWrap, { items: series.items, top:true,
        period:c => series.bucketDays === 1 ? `${c} ${dayPlural(c)}` : series.bucketDays === 7 ? `${c} нед.` : `${c} мес.` });
    }
    if (box.querySelector('#rev-stats')) bindRevAgg(box, agg, revAggDim(revAggState.dim), total);
    const rvHist = box.querySelector('[data-rev-reserve-history]');
    if (rvHist) rvHist.onclick = (e)=>{ e.stopPropagation(); openReserveHistory(); };
    const rvAdj = box.querySelector('[data-rev-reserve-adjust]');
    if (rvAdj) rvAdj.onclick = (e)=>{ e.stopPropagation(); openReserveAdjust(1); };
    const expBtn = box.querySelector('[data-rev-export]');
    if (expBtn) expBtn.onclick = () => showDropdown(expBtn, [
      { label:'Excel (.xlsx)', icon:'table', onClick:()=>revExportXlsx(data) },
      { label:'CSV для Excel', icon:'export', onClick:()=>revExportCsv(data) },
      { label:'JSON (данные)', icon:'file', onClick:()=>revExportJson(data) },
      '-',
      { label:'Копировать таблицу', icon:'copy', onClick:()=>revCopyTsv(data) }
    ], { alignRight:true });
  }
  function openRevenueDetail(){
    const u = user();
    const base = ordersFor(u).filter(o => o.status === 'done').map(o => ({ o, at: revDoneAt(o) }));
    const firstAt = base.length ? Math.min(...base.map(x => x.at)) : Date.now();
    if (!revRange) revRange = revRangeFor('30', firstAt);
    openWinModal({
      title:(me() && me().role === 'client') ? 'Детализация расходов' : 'Детализация выручки', icon:'chart', wide:true,
      body:'<div id="rev-detail" style="min-height:620px"></div>',
      onMount:(host) => {
        const box = host.querySelector('#rev-detail');
        if (box) drawRevenueDetail(box, u, base, firstAt);
      }
    });
  }

  let regRange = null;

  function canSeeAnalytics(){
    const u = user();
    return !!u && ['admin','top_manager','manager'].includes(u.role);
  }

  const ACTIVE_COLS = ['Заказ','Клиент','Ниша','Проект','Менеджер','Исполнители','Создан','Дедлайн','Статус','Сумма','Оплачено','Долг'];

  function activeOrderData(u){
    const rows = ordersFor(u).filter(o => ['waiting','work'].includes(o.status)).sort((a,b) => {
      const da = a.deadline || 9e15, db = b.deadline || 9e15;
      return da - db || (b.created_at || 0) - (a.created_at || 0);
    });
    const list = rows.map(o => {
      const total = Number(o.total) || 0;
      const paid = Number(o.paid_amount) || 0;
      return {
        id: o.id,
        order_id: o.order_id || '',
        client: revClientName(o),
        service: o.service || '',
        niche: nicheName(o.nish_id),
        project: (S.projects.find(p => p.id === o.project_id) || {}).name || '',
        manager: (userById(o.manager_id) || {}).full_name || '',
        executors: revExecFullNames(o).join(', '),
        created_ts: o.created_at || 0,
        created_at: o.created_at ? revISO(o.created_at) : '',
        deadline_ts: o.deadline || 0,
        deadline: o.deadline ? revISO(o.deadline) : '',
        status: (STATUS_META[o.status] || {}).label || o.status || '',
        total,
        paid,
        debt: Math.max(0, total - paid),
        overdue: !!(o.deadline && o.deadline < Date.now())
      };
    });
    const total = list.reduce((a,r) => a + r.total, 0);
    const paid = list.reduce((a,r) => a + r.paid, 0);
    const debt = list.reduce((a,r) => a + r.debt, 0);
    const byStatus = [...new Set(list.map(r => r.status))].map(status => {
      const rs = list.filter(r => r.status === status);
      return { status, count: rs.length, total: rs.reduce((a,r) => a + r.total, 0), debt: rs.reduce((a,r) => a + r.debt, 0) };
    }).sort((a,b) => b.total - a.total);
    const byManager = [...new Set(list.map(r => r.manager || 'Без менеджера'))].map(manager => {
      const rs = list.filter(r => (r.manager || 'Без менеджера') === manager);
      return { manager, count: rs.length, total: rs.reduce((a,r) => a + r.total, 0), debt: rs.reduce((a,r) => a + r.debt, 0) };
    }).sort((a,b) => b.total - a.total);
    return {
      meta: {
        generated_at: new Date().toISOString(),
        generated_by: (u && u.full_name) || '',
        date: revISO(Date.now()),
        note: 'Текущие заказы в статусах «В ожидании» и «В работе»'
      },
      totals: { count: list.length, total, paid, debt, overdue: list.filter(r => r.overdue).length, avg: list.length ? Math.round(total / list.length) : 0 },
      rows: list,
      byStatus,
      byManager
    };
  }

  function activeFileName(data, ext){
    return 'aktivnye_zakazy_' + data.meta.date + '.' + ext;
  }

  function activeExportCsv(data){
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const lines = [ACTIVE_COLS.map(q).join(';')];
    data.rows.forEach(r => {
      lines.push([r.order_id, r.client, r.niche, r.project, r.manager, r.executors,
        r.created_at, r.deadline, r.status, revNum(r.total), revNum(r.paid), revNum(r.debt)].map(q).join(';'));
    });
    lines.push(['Итого', data.rows.length + ' заказов', '', '', '', '', '', '', '',
      revNum(data.totals.total), revNum(data.totals.paid), revNum(data.totals.debt)].map(q).join(';'));
    revDownload(activeFileName(data, 'csv'), new Blob(['\ufeff' + lines.join('\r\n')], { type:'text/csv;charset=utf-8' }));
    toast(`Активные заказы: ${data.rows.length} в CSV`, 'ok');
  }

  function activeExportXlsx(data){
    const rows = data.rows.map(r => [r.order_id, r.client, r.niche, r.project, r.manager, r.executors,
      r.created_at, r.deadline, r.status, r.total, r.paid, r.debt]);
    rows.push(['Итого', data.rows.length + ' заказов', '', '', '', '', '', '', '',
      data.totals.total, data.totals.paid, data.totals.debt]);
    const summary = [
      ['Детализация активных заказов', ''],
      ['Дата', data.meta.date],
      ['Активных заказов', data.totals.count],
      ['Сумма', data.totals.total],
      ['Оплачено клиентом', data.totals.paid],
      ['Долг клиентов', data.totals.debt],
      ['Просрочено', data.totals.overdue],
      ['Средний чек', data.totals.avg],
      ['Сформировано', new Date().toLocaleString('ru-RU')],
      ['Пользователь', data.meta.generated_by],
      ['Примечание', data.meta.note]
    ];
    const statusRows = [['Статус','Заказов','Сумма','Долг']];
    data.byStatus.forEach(r => statusRows.push([r.status, r.count, r.total, r.debt]));
    statusRows.push(['Итого', data.totals.count, data.totals.total, data.totals.debt]);
    const managerRows = [['Менеджер','Заказов','Сумма','Долг']];
    data.byManager.forEach(r => managerRows.push([r.manager, r.count, r.total, r.debt]));
    managerRows.push(['Итого', data.totals.count, data.totals.total, data.totals.debt]);
    const book = { 'Сводка': summary, 'Заказы': [ACTIVE_COLS, ...rows], 'По статусам': statusRows, 'По менеджерам': managerRows };
    revDownload(activeFileName(data, 'xlsx'), new Blob([AWX.writeSheets(book)], { type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    toast(`Активные заказы: ${data.rows.length} в Excel`, 'ok');
  }

  function activeExportJson(data){
    revDownload(activeFileName(data, 'json'), new Blob([JSON.stringify(data, null, 2)], { type:'application/json;charset=utf-8' }));
    toast('Активные заказы выгружены в JSON', 'ok');
  }

  function activeCopyTsv(data){
    const lines = [ACTIVE_COLS.join('\t')];
    data.rows.forEach(r => {
      lines.push([r.order_id, r.client, r.niche, r.project, r.manager, r.executors,
        r.created_at, r.deadline, r.status, r.total, r.paid, r.debt].join('\t'));
    });
    const text = lines.join('\n');
    if (navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(() => toast('Таблица скопирована','ok')).catch(() => toast('Не удалось скопировать','err'));
    } else toast('Копирование недоступно','warn');
  }

  function drawActiveDetail(box, u, close){
    const data = activeOrderData(u);
    const deadline = activeDeadlineItems(data.rows);
    box.innerHTML = `
      <div class="rev-toolbar">
        <div class="rev-presets"><span class="badge c-blue">Текущие</span></div>
        <div class="rev-range">
          <span class="small faint">${fmtDate(Date.now())}</span>
          <button type="button" class="btn btn--soft btn--sm" data-active-export>${icon('export','ico-sm')} Экспорт</button>
        </div>
      </div>
      <div class="rev-period small muted">${data.totals.count} активных · только «В ожидании» и «В работе»</div>
      <div class="rev-cards">
        <div class="rev-card"><span class="small muted">Активных заказов</span><b>${data.totals.count}</b></div>
        <div class="rev-card"><span class="small muted">Сумма</span><b>${fmtMoney(data.totals.total)}</b></div>
        <div class="rev-card"><span class="small muted">Оплачено клиентом</span><b>${fmtMoney(data.totals.paid)}</b></div>
        <div class="rev-card"><span class="small muted">Долг клиентов</span><b>${fmtMoney(data.totals.debt)}</b></div>
        <div class="rev-card"><span class="small muted">Просрочено</span><b>${data.totals.overdue}</b></div>
      </div>
      ${data.rows.length ? `<div class="rev-chart-block">
        <div class="row row--between rev-chart-head"><b class="small">По дедлайнам</b><span class="small faint">${data.totals.count} активных</span></div>
        ${chartBars(deadline, { height:150, showValue:true, aria:'Активные заказы по дедлайнам' })}
      </div>` : ''}
      ${data.rows.length ? `
      <div class="row row--between rev-actions"><b class="small">Активные заказы</b></div>
      <div class="tbl-wrap rev-tbl"><table class="tbl">
        <thead><tr><th>Заказ</th><th>Клиент</th><th>Ниша</th><th>Менеджер</th><th>Исполнители</th><th>Дедлайн</th><th>Статус</th><th class="pay-cell">Сумма</th><th class="pay-cell">Долг</th></tr></thead>
        <tbody>${data.rows.map(r => `<tr data-aid="${r.id}" style="cursor:pointer">
          <td><span class="order-id">${esc(r.order_id)}</span></td>
          <td>${esc(r.client || '—')}</td>
          <td class="small">${esc(r.niche || '—')}</td>
          <td class="small">${esc(r.manager || '—')}</td>
          <td class="small">${esc(r.executors || '—')}</td>
          <td class="small ${r.overdue ? 'overdue' : 'faint'}">${r.deadline_ts ? fmtDate(r.deadline_ts) : '—'}</td>
          <td>${esc(r.status)}</td>
          <td class="pay-cell">${fmtMoney(r.total)}</td>
          <td class="pay-cell">${fmtMoney(r.debt)}</td>
        </tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="7"><b>Итого: ${data.rows.length}</b></td>
          <td class="pay-cell"><b>${fmtMoney(data.totals.total)}</b></td>
          <td class="pay-cell"><b>${fmtMoney(data.totals.debt)}</b></td></tr></tfoot>
      </table></div>` : `<div class="empty" style="padding:26px 0">${icon('orders')}<span>Активных заказов сейчас нет</span></div>`}
    `;
    const dlWrap = box.querySelector('.rev-chart-block .chart-wrap');
    if (dlWrap){
      bindChartBars(dlWrap, deadline, item => `<b>${esc(item.label)}</b><span>${item.value} · ${fmtMoney(item.sum)}</span>`);
      bindChartSelect(dlWrap, { items: deadline, value:i=>Number(deadline[i].sum)||0, top:true, period:c=>`${c} ${revPlural(c)}` });
    }
    const exp = box.querySelector('[data-active-export]');
    if (exp) exp.onclick = () => showDropdown(exp, [
      { label:'Excel (.xlsx)', icon:'table', onClick:() => activeExportXlsx(data) },
      { label:'CSV для Excel', icon:'export', onClick:() => activeExportCsv(data) },
      { label:'JSON (данные)', icon:'file', onClick:() => activeExportJson(data) },
      '-',
      { label:'Копировать таблицу', icon:'copy', onClick:() => activeCopyTsv(data) }
    ], { alignRight:true });
    box.querySelectorAll('[data-aid]').forEach(tr => tr.onclick = () => {
      const id = tr.dataset.aid;
      close();
      setTimeout(() => { try { CRM.openOrderDetail(id); } catch(e){} }, 420);
    });
  }

  function chartBucketDays(days){
    return days > 120 ? 30 : days > 45 ? 7 : 1;
  }

  function revChartSeries(base, from, to){
    const days = Math.max(1, Math.round((revDayStart(to - 1) - revDayStart(from)) / DAY) + 1);
    const bucketDays = chartBucketDays(days);
    const sum = new Map(), cnt = new Map();
    base.forEach(x => {
      const k = revISO(x.at);
      sum.set(k, (sum.get(k) || 0) + (Number(x.o.total) || 0));
      cnt.set(k, (cnt.get(k) || 0) + 1);
    });
    const items = [];
    for (let i = 0; i < days; i += bucketDays){
      const t0 = revDayStart(from) + i * DAY;
      const t1 = Math.min(revDayStart(from) + (i + bucketDays) * DAY, to);
      let value = 0, count = 0;
      for (let t = t0; t < t1; t += DAY){
        const k = revISO(t);
        value += sum.get(k) || 0;
        count += cnt.get(k) || 0;
      }
      const end = t1 - DAY;
      const d0 = new Date(t0), d1 = new Date(end);
      const label = bucketDays === 30
        ? d0.toLocaleDateString('ru-RU', { month:'short' })
        : d0.toLocaleDateString('ru-RU', { day:'numeric', month:'short' });
      const fullLabel = bucketDays === 1
        ? label
        : d0.toLocaleDateString('ru-RU', { day:'numeric', month:'short' }) + ' — ' + d1.toLocaleDateString('ru-RU', { day:'numeric', month:'short' });
      items.push({ label, fullLabel, value, count, t0, t1 });
    }
    return { items, bucketDays, days };
  }

  function regChartSeries(rows, from, to){
    const days = Math.max(1, Math.round((revDayStart(to - 1) - revDayStart(from)) / DAY) + 1);
    const bucketDays = chartBucketDays(days);
    const cMap = new Map(), eMap = new Map();
    rows.forEach(r => {
      if (!r.created_at) return;
      const k = r.created_at;
      if (r.roleRaw === 'client') cMap.set(k, (cMap.get(k) || 0) + 1);
      else eMap.set(k, (eMap.get(k) || 0) + 1);
    });
    const items = [];
    for (let i = 0; i < days; i += bucketDays){
      const t0 = revDayStart(from) + i * DAY;
      const t1 = Math.min(revDayStart(from) + (i + bucketDays) * DAY, to);
      let clients = 0, executors = 0;
      for (let t = t0; t < t1; t += DAY){
        const k = revISO(t);
        clients += cMap.get(k) || 0;
        executors += eMap.get(k) || 0;
      }
      const end = t1 - DAY;
      const d0 = new Date(t0), d1 = new Date(end);
      const label = bucketDays === 30
        ? d0.toLocaleDateString('ru-RU', { month:'short' })
        : d0.toLocaleDateString('ru-RU', { day:'numeric', month:'short' });
      const fullLabel = bucketDays === 1
        ? label
        : d0.toLocaleDateString('ru-RU', { day:'numeric', month:'short' }) + ' — ' + d1.toLocaleDateString('ru-RU', { day:'numeric', month:'short' });
      items.push({ label, fullLabel, clients, executors, total:clients + executors, t0, t1 });
    }
    return { items, bucketDays, days };
  }

  function revManagerItems(rows){
    const map = new Map();
    rows.forEach(r => {
      const k = r.manager || 'Без менеджера';
      map.set(k, (map.get(k) || 0) + (Number(r.total) || 0));
    });
    return [...map].map(([label, value]) => ({ label, value })).sort((a,b) => b.value - a.value);
  }

  /* ---------- Блок статистики в окне детализации ---------- */
  const REV_AGG_PAGE = 10;
  const revAggState = { dim:'niche', q:'', page:{ niche:1, client:1, executor:1 } };
  function revAggFmtPct(v){ return (Number(v) || 0).toFixed(1).replace('.', ',') + '%'; }
  const REV_VOL_UNITS = { min:'мин', char:'знаков', char_ns:'знаков без пробелов', page:'стр.', other:'др.' };
  function revAggFmtVol(v, unit){
    const label = unit ? (REV_VOL_UNITS[unit] || unit) : '';
    return (Number(v) || 0).toLocaleString('ru-RU', { maximumFractionDigits: 1 }) + (label ? ' ' + label : '');
  }
  function revAggHead(dim){
    const exec = dim === 'executor';
    const vol = true;
    const isClient = !!(typeof me === 'function' && me() && me().role === 'client');
    return `<thead><tr>
      <th class="ragg-name">${esc(dim === 'niche' ? 'Специализация / услуга' : REV_AGG_DIMS[dim].label)}</th>
      <th class="pay-cell">${isClient ? 'Расходы' : 'Выручка'}</th>
      <th class="pay-cell">Заказов</th>
      ${vol ? '<th class="pay-cell">Объём</th><th class="pay-cell">Ср. объём</th>' : ''}
      <th class="pay-cell">Средний чек</th>
      <th class="pay-cell">Доля ${isClient ? 'расходов' : 'выручки'}</th>
      ${exec ? '<th class="pay-cell">Начислено</th><th class="pay-cell">Оплачено</th>' : ''}
      <th class="pay-cell">Долг</th>
    </tr></thead>`;
  }
  function revAggRowHtml(r, dim, total, maxShare, cls=''){
    const exec = dim === 'executor';
    const vol = true;
    const share = total ? (r.revenue / total * 100) : 0;
    const barW = maxShare ? Math.max(2, Math.round(share / maxShare * 100)) : 0;
    return `<tr class="${cls}">
      <td class="ragg-name ${cls.includes('ragg-sub') ? 'ragg-sub-name' : ''}"><span class="ragg-title" title="${esc(r.label)}">${esc(r.label)}</span>${(r.services || []).length ? `<span class="ragg-group-count">${r.services.length} ${svcPlural(r.services.length)}</span>` : ''}<span class="ragg-meter" aria-hidden="true"><i style="width:${barW}%"></i></span></td>
      <td class="pay-cell"><b>${fmtMoney(r.revenue)}</b></td>
      <td class="pay-cell">${r.orders}</td>
      ${vol ? `<td class="pay-cell">${r.volume ? revAggFmtVol(r.volume, r.volume_unit) : '—'}</td><td class="pay-cell">${r.avg_volume ? revAggFmtVol(r.avg_volume, r.volume_unit) : '—'}</td>` : ''}
      <td class="pay-cell">${r.orders ? fmtMoney(r.avg) : '—'}</td>
      <td class="pay-cell">${revAggFmtPct(share)}</td>
      ${exec ? `<td class="pay-cell">${fmtMoney(r.accrued)}</td><td class="pay-cell">${fmtMoney(r.paid)}</td>` : ''}
      <td class="pay-cell ${r.debt ? '' : 'faint'}">${fmtMoney(r.debt)}</td>
    </tr>`;
  }
  function revAggViewHtml(stats, dim, revenue){
    const all = stats[dim] || [];
    const q = revAggState.q.trim().toLowerCase();
    let items = all;
    if (q){
      /* Поиск ищет и по услугам внутри строки: у клиентов и исполнителей
         разрез по услугам тоже есть, иначе совпадение по услуге не найти. */
      items = all.map(g => {
        const groupMatch = g.label.toLowerCase().includes(q);
        const services = (g.services || []).filter(s => s.label.toLowerCase().includes(q));
        if (!groupMatch && !services.length) return null;
        return { ...g, services: groupMatch ? (g.services || []) : services };
      }).filter(Boolean);
    }
    const pages = Math.max(1, Math.ceil(items.length / REV_AGG_PAGE));
    const page = Math.min(Math.max(1, revAggState.page[dim] || 1), pages);
    revAggState.page[dim] = page;
    const from = items.length ? (page - 1) * REV_AGG_PAGE + 1 : 0;
    const to = Math.min(items.length, page * REV_AGG_PAGE);
    const slice = items.slice(from ? from - 1 : 0, to);
    const maxShare = items.reduce((a, r) => {
      let m = Math.max(a, revenue ? r.revenue / revenue * 100 : 0);
      (r.services || []).forEach(s => { m = Math.max(m, revenue ? s.revenue / revenue * 100 : 0); });
      return m;
    }, 0);
    const dims = ['admin','top_manager','manager'].includes((typeof me === 'function' && me() ? me().role : '')) ? revAggDims() : ['niche'];
    const tabs = dims.map(d => `<button type="button" class="${d === dim ? 'on' : ''}" data-ragg-tab="${d}">${esc(REV_AGG_DIMS[d].label)}</button>`).join('');
    const body = slice.length
      ? slice.map(r => revAggRowHtml(r, dim, revenue, maxShare, (r.services || []).length ? 'ragg-group' : '')
          + (r.services || []).map(s => revAggRowHtml(s, dim, revenue, maxShare, 'ragg-sub')).join('')).join('')
      : `<tr><td colspan="${dim === 'executor' ? 10 : 8}" class="ragg-empty">${q ? `Ничего не найдено по запросу «${esc(revAggState.q.trim())}»` : esc(REV_AGG_DIMS[dim].none)}</td></tr>`;
    const found = q ? `<span class="faint">найдено ${items.length} из ${all.length}</span>` : `<span class="faint">${all.length} в разрезе</span>`;
    const note = dim === 'executor'
      ? '<div class="small faint ragg-note">Доля выручки — от общей выручки периода: остальное уходит админу, менеджеру и в свободный остаток. Под каждым исполнителем — разрез по услугам: заказы, объём и суммы.</div>'
      : dim === 'client'
        ? '<div class="small faint ragg-note">Под каждым клиентом — разрез по услугам: сколько заказов, объём и суммы по каждой услуге.</div>'
        : dim === 'niche'
          ? '<div class="small faint ragg-note">Услуги сгруппированы внутри специализаций: строка специализации — итог, ниже — её услуги.</div>'
          : '';
    return `
      <div class="ragg-card card">
        <div class="ragg-head">
          <div class="row row--between ragg-title-row">
            <b class="small">Статистика по разрезам</b>
            <span class="small faint">выручка ${fmtMoney(revenue)}</span>
          </div>
          <div class="ragg-tools">
            <div class="seg ragg-seg" role="tablist" aria-label="Разрез статистики">${tabs}</div>
            <div class="input-wrap ragg-search">
              ${icon('search','ico-sm')}
              <input class="input" type="search" id="ragg-q" data-ragg-q value="${esc(revAggState.q)}" placeholder="Поиск по названию" aria-label="Поиск в статистике">
            </div>
          </div>
        </div>
        <div class="tbl-wrap ragg-tbl"><table class="tbl">
          ${revAggHead(dim)}
          <tbody id="ragg-body" class="ragg-body">${body}</tbody>
        </table></div>
        ${note}
        <div class="ragg-foot">
          <span class="small">${found}</span>
          <div class="ragg-pager" role="group" aria-label="Страницы">
            <button type="button" class="btn btn--ghost btn--sm" data-ragg-page="-1" ${page <= 1 ? 'disabled' : ''} aria-label="Назад">${icon('chev-l','ico-sm')}</button>
            <span class="small faint ragg-page-num" id="ragg-page-num">${page} / ${pages}</span>
            <button type="button" class="btn btn--ghost btn--sm" data-ragg-page="1" ${page >= pages ? 'disabled' : ''} aria-label="Вперёд">${icon('chev-r','ico-sm')}</button>
          </div>
        </div>
      </div>`;
  }
  /* Перерисовка только тела таблицы: поиск и пагинация не трогают окно. */
  function revAggPaint(root, stats, dim, revenue){
    const body = root.querySelector('#ragg-body');
    if (!body) return;
    const itemsAll = stats[dim] || [];
    const q = revAggState.q.trim().toLowerCase();
    let items = itemsAll;
    if (q){
      if (dim === 'niche'){
        items = itemsAll.map(g => {
          const groupMatch = g.label.toLowerCase().includes(q);
          const services = (g.services || []).filter(s => s.label.toLowerCase().includes(q));
          if (!groupMatch && !services.length) return null;
          return { ...g, services: groupMatch ? (g.services || []) : services };
        }).filter(Boolean);
      } else {
        items = itemsAll.filter(r => r.label.toLowerCase().includes(q));
      }
    }
    const pages = Math.max(1, Math.ceil(items.length / REV_AGG_PAGE));
    const page = Math.min(Math.max(1, revAggState.page[dim] || 1), pages);
    revAggState.page[dim] = page;
    const slice = items.slice((page - 1) * REV_AGG_PAGE, page * REV_AGG_PAGE);
    const maxShare = items.reduce((a, r) => {
      let m = Math.max(a, revenue ? r.revenue / revenue * 100 : 0);
      (r.services || []).forEach(s => { m = Math.max(m, revenue ? s.revenue / revenue * 100 : 0); });
      return m;
    }, 0);
    body.innerHTML = slice.length
      ? (dim === 'niche'
        ? slice.map(g => revAggRowHtml(g, 'niche', revenue, maxShare, 'ragg-group') + (g.services || []).map(s => revAggRowHtml(s, 'service', revenue, maxShare, 'ragg-sub')).join('')).join('')
        : slice.map(r => revAggRowHtml(r, dim, revenue, maxShare)).join(''))
      : `<tr><td colspan="${dim === 'client' ? 6 : 8}" class="ragg-empty">${q ? `Ничего не найдено по запросу «${esc(revAggState.q.trim())}»` : esc(REV_AGG_DIMS[dim].none)}</td></tr>`;
    const num = root.querySelector('#ragg-page-num');
    if (num) num.textContent = page + ' / ' + pages;
    root.querySelectorAll('[data-ragg-page]').forEach(b => {
      const dir = Number(b.dataset.raggPage) || 0;
      b.disabled = dir < 0 ? page <= 1 : page >= pages;
    });
    const found = root.querySelector('.ragg-foot > .small');
    if (found) found.innerHTML = q ? `<span class="faint">найдено ${items.length} из ${itemsAll.length}</span>` : `<span class="faint">${itemsAll.length} в разрезе</span>`;
  }
  function revAggSwitch(root, stats, dim, revenue){
    const card = root.querySelector('.ragg-card');
    if (card) card.classList.add('is-fading');
    setTimeout(() => {
      const host = root.querySelector('[data-ragg-view]');
      if (!host) return;
      host.innerHTML = revAggViewHtml(stats, dim, revenue);
      const card2 = root.querySelector('.ragg-card');
      if (card2){
        card2.classList.remove('is-fading');
        card2.classList.add('is-in');
        setTimeout(() => card2.classList.remove('is-in'), 220);
      }
      bindRevAgg(root, stats, dim, revenue);
    }, 110);
  }
  function bindRevAgg(root, stats, dim, revenue){
    root.querySelectorAll('[data-ragg-tab]').forEach(b => b.onclick = () => {
      const next = revAggDim(b.dataset.raggTab);
      if (next === dim) return;
      revAggState.dim = next;
      revAggSwitch(root, stats, next, revenue);
    });
    const q = root.querySelector('[data-ragg-q]');
    if (q){
      let t = 0;
      q.oninput = () => {
        clearTimeout(t);
        t = setTimeout(() => { revAggState.q = q.value; revAggState.page[dim] = 1; revAggPaint(root, stats, dim, revenue); }, 120);
      };
      q.onkeydown = e => {
        if (e.key === 'Enter'){ e.preventDefault(); clearTimeout(t); revAggState.q = q.value; revAggState.page[dim] = 1; revAggPaint(root, stats, dim, revenue); }
      };
      q.onchange = () => { revAggState.q = q.value; revAggState.page[dim] = 1; revAggPaint(root, stats, dim, revenue); };
    }
    root.querySelectorAll('[data-ragg-page]').forEach(b => b.onclick = () => {
      const dir = Number(b.dataset.raggPage) || 0;
      const itemsAll = stats[dim] || [];
      const qv = revAggState.q.trim().toLowerCase();
      const n = (qv ? itemsAll.filter(r => r.label.toLowerCase().includes(qv)) : itemsAll).length;
      const pages = Math.max(1, Math.ceil(n / REV_AGG_PAGE));
      revAggState.page[dim] = Math.min(pages, Math.max(1, (revAggState.page[dim] || 1) + dir));
      revAggPaint(root, stats, dim, revenue);
    });
  }

  function activeDeadlineItems(rows){
    const today = revDayStart(Date.now());
    const defs = [
      { key:'overdue', label:'Просрочено', color:'var(--red)' },
      { key:'today', label:'Сегодня', color:'var(--orange)' },
      { key:'soon', label:'3 дня', color:'var(--yellow)' },
      { key:'week', label:'Неделя', color:'var(--accent)' },
      { key:'later', label:'Позже', color:'var(--green)' },
      { key:'none', label:'Без срока', color:'var(--gray)' }
    ];
    const bucket = r => {
      const t = r.deadline_ts;
      if (!t) return 'none';
      if (t < today) return 'overdue';
      if (t < today + DAY) return 'today';
      if (t < today + 4 * DAY) return 'soon';
      if (t < today + 8 * DAY) return 'week';
      return 'later';
    };
    return defs.map(d => {
      const rs = rows.filter(r => bucket(r) === d.key);
      return { label:d.label, value:rs.length, valueLabel:rs.length, sum:rs.reduce((a,r) => a + r.total, 0), color:d.color };
    });
  }

  function chartBars(items, opts = {}){
    const W = 560, H = opts.height || 150, top = 18, base = H - 22;
    const n = Math.max(1, items.length), slot = W / n;
    const bw = Math.max(6, Math.min(38, slot - 8));
    const max = Math.max(1, ...items.map(x => Number(x.value) || 0));
    const labelEvery = Math.max(1, Math.floor(opts.labelEvery || 1));
    const bars = items.map((x, i) => {
      const v = Number(x.value) || 0;
      const h = v ? Math.max(2, Math.round(v / max * (base - top))) : 0;
      const cx = slot * i + slot / 2, x0 = cx - bw / 2, y0 = base - h;
      const showLabel = i % labelEvery === 0 || i === items.length - 1;
      return `<g class="chart-bar" data-i="${i}">
        <rect class="chart-fill" x="${x0}" y="${y0}" width="${bw}" height="${h}" rx="4" fill="${x.color || 'var(--accent)'}"></rect>
        ${opts.showValue ? `<text class="chart-val" x="${cx}" y="${Math.max(12, y0 - 4)}" text-anchor="middle">${esc(x.valueLabel != null ? x.valueLabel : v)}</text>` : ''}
        ${showLabel ? `<text class="chart-lbl" x="${cx}" y="${base + 14}" text-anchor="middle">${esc(x.label)}</text>` : ''}
        <rect class="chart-hit" x="${slot * i}" y="0" width="${slot}" height="${base}"></rect>
      </g>`;
    }).join('');
    return `<div class="chart-wrap chart-wrap--bars"><svg class="bar-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(opts.aria || 'График')}">${bars}</svg><div class="chart-tip"></div></div>`;
  }

  function chartStackedBars(items, opts = {}){
    const W = 560, H = opts.height || 150, top = 18, base = H - 22;
    const n = Math.max(1, items.length), slot = W / n;
    const bw = Math.max(6, Math.min(38, slot - 8));
    const max = Math.max(1, ...items.map(x => Number(x.total) || 0));
    const labelEvery = Math.max(1, Math.floor(opts.labelEvery || 1));
    const bars = items.map((x, i) => {
      const he = Math.round((Number(x.executors) || 0) / max * (base - top));
      const hc = Math.round((Number(x.clients) || 0) / max * (base - top));
      const cx = slot * i + slot / 2, x0 = cx - bw / 2, y0 = base - he - hc;
      const showLabel = i % labelEvery === 0 || i === items.length - 1;
      return `<g class="chart-bar" data-i="${i}">
        <rect class="chart-fill" x="${x0}" y="${y0}" width="${bw}" height="${he}" rx="3" fill="var(--green)"></rect>
        <rect class="chart-fill" x="${x0}" y="${y0 + he}" width="${bw}" height="${hc}" rx="3" fill="var(--accent)"></rect>
        ${showLabel ? `<text class="chart-lbl" x="${cx}" y="${base + 14}" text-anchor="middle">${esc(x.label)}</text>` : ''}
        <rect class="chart-hit" x="${slot * i}" y="0" width="${slot}" height="${base}"></rect>
      </g>`;
    }).join('');
    return `<div class="chart-wrap chart-wrap--bars"><svg class="bar-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(opts.aria || 'График')}">${bars}</svg><div class="chart-tip"></div></div>`;
  }

  function bindChartBars(wrap, items, tipFn){
    if (!wrap) return;
    const tip = wrap.querySelector('.chart-tip');
    if (!tip) return;
    const groups = [...wrap.querySelectorAll('.chart-bar')];
    const show = (g, i) => {
      groups.forEach(x => x.classList.remove('on'));
      g.classList.add('on');
      tip.innerHTML = tipFn(items[i], i);
      tip.classList.add('on');
      const r = g.querySelector('.chart-hit').getBoundingClientRect();
      const wr = wrap.getBoundingClientRect();
      tip.style.left = Math.min(Math.max(r.left + r.width / 2 - wr.left, 64), Math.max(64, wr.width - 64)) + 'px';
    };
    groups.forEach((g, i) => {
      const hit = g.querySelector('.chart-hit');
      if (!hit) return;
      hit.addEventListener('mouseenter', () => show(g, i));
      hit.addEventListener('mousemove', () => show(g, i));
      hit.addEventListener('mouseleave', () => { g.classList.remove('on'); tip.classList.remove('on'); });
    });
    wrap.addEventListener('mouseleave', () => tip.classList.remove('on'));
  }

  /* Выделение области на графике: тянем по дням/столбцам — считаем сумму
     за отрезок; одиночный клик снимает выделение. */
  function bindChartSelect(wrap, opts = {}){
    if (!wrap) return;
    const svg = wrap.querySelector('svg');
    const items = opts.items || [];
    const n = items.length;
    if (!svg || !n) return;
    const hitSel = opts.hit || '.chart-hit';
    const hits = [...svg.querySelectorAll(hitSel)];
    if (!hits.length) return;
    const valueAt = opts.value || (i => Number((items[i] || {}).value) || 0);
    const labelAt = opts.label || (i => (items[i] || {}).label || '');
    const fmt = opts.fmt || fmtMoney;
    const period = opts.period || (c => `${c} ${dayPlural(c)}`);
    let out = wrap.querySelector('.chart-sel');
    if (!out){
      out = document.createElement('div');
      out.className = 'chart-sel' + (opts.top ? ' chart-sel--top' : '');
      wrap.appendChild(out);
    }
    const NS = 'http://www.w3.org/2000/svg';
    const layer = document.createElementNS(NS, 'g');
    layer.setAttribute('class', 'chart-sel-bands');
    svg.appendChild(layer);

    /* Выделение — набор диапазонов. Мышь без модификаторов заменяет выбор,
       Shift расширяет последний диапазон от его края, Ctrl/Cmd добавляет
       или убирает точку — как в таблицах и дашбордах. */
    let ranges = [];
    let drag = null;
    let moved = false;

    const rangesWord = c => {
      if (c % 10 === 1 && c % 100 !== 11) return 'диапазон';
      if (c % 10 >= 2 && c % 10 <= 4 && !(c % 100 >= 12 && c % 100 <= 14)) return 'диапазона';
      return 'диапазонов';
    };
    const normalize = list => {
      const src = list.map(([a,b]) => [Math.min(a,b), Math.max(a,b)]).sort((x,y) => x[0] - y[0]);
      const res = [];
      src.forEach(r => {
        const last = res[res.length - 1];
        if (last && r[0] <= last[1] + 1) last[1] = Math.max(last[1], r[1]);
        else res.push([r[0], r[1]]);
      });
      return res;
    };
    const covers = i => ranges.some(([lo,hi]) => i >= lo && i <= hi);
    const preview = () => {
      if (!drag) return ranges;
      const t = [Math.min(drag.start, drag.end), Math.max(drag.start, drag.end)];
      if (drag.mode === 'replace') return [t];
      if (drag.mode === 'extend' && drag.base != null){
        return normalize([...ranges.slice(0, -1), [Math.min(drag.base, t[0]), Math.max(drag.base, t[1])]]);
      }
      return normalize([...ranges, t]);
    };
    const idxAt = e => {
      let best = 0, bestD = Infinity;
      for (let i = 0; i < hits.length; i++){
        const r = hits[i].getBoundingClientRect();
        if (e.clientX >= r.left && e.clientX <= r.right) return i;
        const d = Math.abs(e.clientX - (r.left + r.width / 2));
        if (d < bestD){ bestD = d; best = i; }
      }
      return best;
    };
    const toSvg = (x, y) => {
      const m = svg.getScreenCTM && svg.getScreenCTM();
      if (!m) return { x:0, y:0 };
      const p = svg.createSVGPoint(); p.x = x; p.y = y;
      const q = p.matrixTransform(m.inverse());
      return { x:q.x, y:q.y };
    };
    const paint = () => {
      const list = preview();
      layer.innerHTML = '';
      if (!list.length){
        out.classList.remove('on');
        out.textContent = '';
        out.title = '';
        return;
      }
      const idx = new Set();
      list.forEach(([lo,hi]) => { for (let i = lo; i <= hi; i++) idx.add(i); });
      list.forEach(([lo,hi]) => {
        const r1 = hits[lo] && hits[lo].getBoundingClientRect();
        const r2 = hits[hi] && hits[hi].getBoundingClientRect();
        if (!r1 || !r2) return;
        const p1 = toSvg(r1.left, r1.top), p2 = toSvg(r2.right, r2.bottom);
        const rect = document.createElementNS(NS, 'rect');
        rect.setAttribute('class', 'chart-sel-band');
        rect.setAttribute('x', p1.x);
        rect.setAttribute('y', 0);
        rect.setAttribute('width', Math.max(2, p2.x - p1.x));
        rect.setAttribute('height', (svg.viewBox && svg.viewBox.baseVal.height) || p2.y);
        layer.appendChild(rect);
      });
      let sum = 0;
      idx.forEach(i => { sum += valueAt(i); });
      const first = Math.min(...idx), last = Math.max(...idx);
      const head = list.length > 1
        ? `${list.length} ${rangesWord(list.length)}`
        : `${esc(labelAt(first))} — ${esc(labelAt(last))}`;
      out.innerHTML = `<b>${head}</b> · ${period(idx.size)} · <b>${fmt(sum)}</b><span class="chart-sel__hint">Shift — расширить · Ctrl — добавить</span>`;
      out.title = 'Shift — расширить выделение, Ctrl/Cmd — добавить или убрать точку, клик — сбросить';
      out.classList.add('on');
    };
    svg.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const i = idxAt(e);
      let mode = e.shiftKey ? 'extend' : ((e.ctrlKey || e.metaKey) ? 'add' : 'replace');
      let base = null;
      if (mode === 'extend'){
        if (!ranges.length) mode = 'replace';
        else {
          const last = ranges[ranges.length - 1];
          base = i <= last[0] ? last[1] : last[0];
        }
      }
      drag = { start:i, end:i, mode, base };
      moved = false;
      wrap.classList.add('is-selecting');
      try { svg.setPointerCapture(e.pointerId); } catch(err){}
      paint();
    });
    svg.addEventListener('pointermove', e => {
      if (!drag) return;
      const i = idxAt(e);
      if (i !== drag.end){ drag.end = i; moved = true; }
      paint();
    });
    const end = e => {
      if (!drag) return;
      const { start, end: endIdx, mode, base } = drag;
      const lo = Math.min(start, endIdx), hi = Math.max(start, endIdx);
      drag = null;
      wrap.classList.remove('is-selecting');
      try { svg.releasePointerCapture(e.pointerId); } catch(err){}
      if (mode === 'replace'){
        ranges = moved ? [[lo, hi]] : [];
      } else if (mode === 'extend'){
        if (!moved){
          if (ranges.length){
            const last = ranges[ranges.length - 1];
            const b = endIdx <= last[0] ? last[1] : last[0];
            ranges = normalize([...ranges.slice(0, -1), [Math.min(b, endIdx), Math.max(b, endIdx)]]);
          }
        } else if (base != null){
          ranges = normalize([...ranges.slice(0, -1), [Math.min(base, lo), Math.max(base, hi)]]);
        }
      } else if (mode === 'add'){
        if (!moved){
          if (covers(endIdx)){
            const next = [];
            ranges.forEach(([a2,b2]) => {
              if (endIdx < a2 || endIdx > b2){ next.push([a2,b2]); return; }
              if (a2 <= endIdx - 1) next.push([a2, endIdx - 1]);
              if (endIdx + 1 <= b2) next.push([endIdx + 1, b2]);
            });
            ranges = normalize(next);
          } else {
            ranges = normalize([...ranges, [endIdx, endIdx]]);
          }
        } else {
          ranges = normalize([...ranges, [lo, hi]]);
        }
      }
      moved = false;
      paint();
    };
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', () => { drag = null; wrap.classList.remove('is-selecting'); paint(); });
    return { clear(){ ranges = []; drag = null; paint(); } };
  }

  function bindRegHover(wrap, items){
    if (!wrap) return;
    const tip = wrap.querySelector('.chart-tip');
    if (!tip) return;
    const groups = [...wrap.querySelectorAll('[data-ri]')];
    const show = (g, i) => {
      groups.forEach(x => x.classList.remove('on'));
      g.classList.add('on');
      const x = items[i];
      tip.innerHTML = `<b>${esc(x.label)}</b><span>+${x.total} · ${x.clients} клиентов, ${x.executors} исполнителей</span>`;
      tip.classList.add('on');
      const r = g.getBoundingClientRect();
      const wr = wrap.getBoundingClientRect();
      tip.style.left = Math.min(Math.max(r.left + r.width / 2 - wr.left, 64), Math.max(64, wr.width - 64)) + 'px';
    };
    groups.forEach((g, i) => {
      g.addEventListener('mouseenter', () => show(g, i));
      g.addEventListener('mousemove', () => show(g, i));
      g.addEventListener('mouseleave', () => { g.classList.remove('on'); tip.classList.remove('on'); });
    });
    wrap.addEventListener('mouseleave', () => tip.classList.remove('on'));
  }

  function openActiveOrdersDetail(){
    if (!canSeeAnalytics()){ toast('Детализация доступна администраторам и менеджерам','warn'); return; }
    const u = user();
    openWinModal({
      title:'Активные заказы', icon:'orders', wide:true,
      body:'<div id="active-detail" style="min-height:620px"></div>',
      onMount:(host, close) => {
        const box = host.querySelector('#active-detail');
        if (box) drawActiveDetail(box, u, close);
      }
    });
  }

  const REG_COLS = ['Пользователь','Роль','Логин','Email','Телефон','Зарегистрирован','Статус','Заказов'];

  function regUsersAll(){
    return noDemo(S.users).filter(x => x.role === 'client' || x.role === 'executor');
  }

  function regOrderCounts(){
    const clients = new Map(), executors = new Map();
    noDemo(S.orders).forEach(o => {
      const ids = o.client_ids && o.client_ids.length ? o.client_ids : (o.client_id ? [o.client_id] : []);
      ids.forEach(id => clients.set(id, (clients.get(id) || 0) + 1));
      (o.executors || []).forEach(e => executors.set(e.uid, (executors.get(e.uid) || 0) + 1));
    });
    return { clients, executors };
  }

  function regDaySeries(users, days){
    const today = revDayStart(Date.now());
    return Array.from({ length:days }, (_, i) => {
      const t0 = today - (days - 1 - i) * DAY, t1 = t0 + DAY;
      const clients = users.filter(x => x.role === 'client' && x.created_at >= t0 && x.created_at < t1).length;
      const executors = users.filter(x => x.role === 'executor' && x.created_at >= t0 && x.created_at < t1).length;
      return { t:t0, clients, executors, total:clients + executors, label:new Date(t0).toLocaleDateString('ru-RU',{day:'numeric',month:'short'}) };
    });
  }

  function regData(rows, from, to){
    const counts = regOrderCounts();
    const list = rows.map(p => {
      const isClient = p.role === 'client';
      const status = (p.ext && p.ext.status) || 'active';
      return {
        uid:p.id,
        name:p.full_name || '',
        roleRaw:p.role,
        role:isClient ? 'Клиент' : 'Исполнитель',
        username:p.username || '',
        email:p.email || '',
        phone:p.phone || '',
        created_ts:p.created_at || 0,
        created_at:p.created_at ? revISO(p.created_at) : '',
        created_label:p.created_at ? fmtDate(p.created_at) : '—',
        statusRaw:status,
        status:status === 'blacklisted' ? 'В чёрном списке' : 'Активный',
        orders:(isClient ? counts.clients.get(p.id) : counts.executors.get(p.id)) || 0
      };
    });
    const dayMap = new Map();
    list.forEach(r => {
      if (!r.created_at) return;
      const cur = dayMap.get(r.created_at) || { date:r.created_at, clients:0, executors:0, total:0 };
      if (r.roleRaw === 'client') cur.clients += 1; else cur.executors += 1;
      cur.total += 1;
      dayMap.set(r.created_at, cur);
    });
    const byDay = [...dayMap.values()].sort((a,b) => a.date.localeCompare(b.date));
    const byRole = ['client','executor'].map(role => {
      const rs = list.filter(r => r.roleRaw === role);
      return { role, label:role === 'client' ? 'Клиенты' : 'Исполнители', total:rs.length, active:rs.filter(r => r.statusRaw !== 'blacklisted').length, blacklisted:rs.filter(r => r.statusRaw === 'blacklisted').length };
    });
    const days = Math.max(1, Math.round((revDayStart(to - 1) - revDayStart(from)) / DAY) + 1);
    return {
      meta: {
        generated_at:new Date().toISOString(),
        generated_by:(user() && user().full_name) || '',
        period:{ from:revISO(from), to:revISO(to - DAY), days, label:fmtDate(from) + ' — ' + fmtDate(to - DAY) },
        preset:regRange ? regRange.preset : 'custom',
        note:'Клиенты и исполнители по дате регистрации'
      },
      totals:{
        total:list.length,
        clients:list.filter(r => r.roleRaw === 'client').length,
        executors:list.filter(r => r.roleRaw === 'executor').length,
        active:list.filter(r => r.statusRaw !== 'blacklisted').length,
        blacklisted:list.filter(r => r.statusRaw === 'blacklisted').length,
        avg:list.length ? Math.round(list.length / days * 10) / 10 : 0
      },
      rows:list, byDay, byRole
    };
  }

  function regFileName(data, ext){
    return 'prirost_polzovateley_' + data.meta.period.from + '_' + data.meta.period.to + '.' + ext;
  }

  function regExportCsv(data){
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const lines = [REG_COLS.map(q).join(';')];
    data.rows.forEach(r => {
      lines.push([r.name, r.role, r.username, r.email, r.phone, r.created_at, r.status, r.orders].map(q).join(';'));
    });
    lines.push(['Итого: ' + data.rows.length + ' пользователей', '', '', '', '', '', '', data.rows.reduce((a,r) => a + r.orders, 0)].map(q).join(';'));
    revDownload(regFileName(data, 'csv'), new Blob(['\ufeff' + lines.join('\r\n')], { type:'text/csv;charset=utf-8' }));
    toast(`Приток пользователей: ${data.rows.length} в CSV`, 'ok');
  }

  function regExportXlsx(data){
    const rows = data.rows.map(r => [r.name, r.role, r.username, r.email, r.phone, r.created_at, r.status, r.orders]);
    rows.push(['Итого: ' + data.rows.length + ' пользователей', '', '', '', '', '', '', data.rows.reduce((a,r) => a + r.orders, 0)]);
    const summary = [
      ['Приток зарегистрированных пользователей', ''],
      ['Период', data.meta.period.label],
      ['Дней', data.meta.period.days],
      ['Всего новых', data.totals.total],
      ['Клиенты', data.totals.clients],
      ['Исполнители', data.totals.executors],
      ['Активные', data.totals.active],
      ['В чёрном списке', data.totals.blacklisted],
      ['В среднем в день', data.totals.avg],
      ['Сформировано', new Date().toLocaleString('ru-RU')],
      ['Пользователь', data.meta.generated_by],
      ['Примечание', data.meta.note]
    ];
    const dayRows = [['Дата','Клиенты','Исполнители','Всего']];
    data.byDay.forEach(r => dayRows.push([r.date, r.clients, r.executors, r.total]));
    dayRows.push(['Итого', data.totals.clients, data.totals.executors, data.totals.total]);
    const roleRows = [['Роль','Всего','Активные','В чёрном списке']];
    data.byRole.forEach(r => roleRows.push([r.label, r.total, r.active, r.blacklisted]));
    roleRows.push(['Итого', data.totals.total, data.totals.active, data.totals.blacklisted]);
    const book = { 'Сводка':summary, 'Пользователи':[REG_COLS, ...rows], 'По дням':dayRows, 'По ролям':roleRows };
    revDownload(regFileName(data, 'xlsx'), new Blob([AWX.writeSheets(book)], { type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    toast(`Приток пользователей: ${data.rows.length} в Excel`, 'ok');
  }

  function regExportJson(data){
    revDownload(regFileName(data, 'json'), new Blob([JSON.stringify(data, null, 2)], { type:'application/json;charset=utf-8' }));
    toast('Приток пользователей выгружен в JSON', 'ok');
  }

  function regCopyTsv(data){
    const lines = [REG_COLS.join('\t')];
    data.rows.forEach(r => {
      lines.push([r.name, r.role, r.username, r.email, r.phone, r.created_at, r.status, r.orders].join('\t'));
    });
    const text = lines.join('\n');
    if (navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(() => toast('Таблица скопирована','ok')).catch(() => toast('Не удалось скопировать','err'));
    } else toast('Копирование недоступно','warn');
  }

  function drawRegDetail(box, u, base, firstAt, close){
    const from = regRange.from, to = regRange.to;
    const rows = base.filter(x => (x.created_at || 0) >= from && (x.created_at || 0) < to).sort((a,b) => (b.created_at || 0) - (a.created_at || 0));
    const data = regData(rows, from, to);
    const days = Math.max(1, Math.round((revDayStart(to - 1) - revDayStart(from)) / DAY) + 1);
    const series = regChartSeries(data.rows, from, to);
    const bucketWord = series.bucketDays === 1 ? 'дням' : series.bucketDays === 7 ? 'неделям' : 'месяцам';
    const labelEvery = Math.max(1, Math.ceil(series.items.length / 7));
    const presetHtml = REV_PRESETS.map(p =>
      `<button type="button" class="btn btn--sm ${regRange.preset === p.id ? 'btn--primary' : 'btn--ghost'}" data-rgp="${p.id}">${p.label}</button>`).join('');
    box.innerHTML = `
      <div class="rev-toolbar">
        <div class="rev-presets">${presetHtml}</div>
        <div class="rev-range">
          <label>с <input type="date" id="reg-from" value="${revISO(from)}" aria-label="Начало периода"></label>
          <label>по <input type="date" id="reg-to" value="${revISO(to - DAY)}" aria-label="Конец периода"></label>
          <button type="button" class="btn btn--ghost btn--sm" data-reg-apply>Применить</button>
          <button type="button" class="btn btn--soft btn--sm" data-reg-export>${icon('export','ico-sm')} Экспорт</button>
        </div>
      </div>
      <div class="rev-period small muted">${fmtDate(from)} — ${fmtDate(to - DAY)} · ${days} ${dayPlural(days)} · регистрации клиентов и исполнителей</div>
      <div class="rev-cards">
        <div class="rev-card"><span class="small muted">Всего новых</span><b>${data.totals.total}</b></div>
        <div class="rev-card"><span class="small muted">Клиенты</span><b>${data.totals.clients}</b></div>
        <div class="rev-card"><span class="small muted">Исполнители</span><b>${data.totals.executors}</b></div>
        <div class="rev-card"><span class="small muted">Активные</span><b>${data.totals.active}</b></div>
        <div class="rev-card"><span class="small muted">В чёрном списке</span><b>${data.totals.blacklisted}</b></div>
      </div>
      ${data.rows.length ? `<div class="rev-chart-block">
        <div class="row row--between rev-chart-head"><b class="small">Регистрации по ${bucketWord}</b><span class="small faint">${data.totals.total}</span></div>
        ${chartStackedBars(series.items, { height:150, labelEvery, aria:'Приток пользователей' })}
      </div>` : ''}
      ${data.rows.length ? `
      <div class="row row--between rev-actions"><b class="small">Зарегистрировались</b></div>
      <div class="tbl-wrap rev-tbl"><table class="tbl">
        <thead><tr><th>Пользователь</th><th>Роль</th><th>Логин</th><th>Контакты</th><th>Зарегистрирован</th><th>Заказов</th><th>Статус</th></tr></thead>
        <tbody>${data.rows.map(r => `<tr data-rgu="${r.uid}" data-rgr="${r.roleRaw}" style="cursor:pointer">
          <td><b class="small">${esc(r.name)}</b></td>
          <td><span class="badge c-gray">${esc(r.role)}</span></td>
          <td class="small">${esc(r.username || '—')}</td>
          <td class="small">${esc([r.email, r.phone].filter(Boolean).join(' · ') || '—')}</td>
          <td class="small faint">${r.created_label}</td>
          <td class="small">${r.orders}</td>
          <td>${r.statusRaw === 'blacklisted' ? '<span class="badge c-red">В чёрном списке</span>' : '<span class="badge c-green">Активный</span>'}</td>
        </tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="7"><b>Итого: ${data.rows.length}</b></td></tr></tfoot>
      </table></div>` : `<div class="empty" style="padding:26px 0">${icon('users')}<span>За этот период новых пользователей нет</span></div>`}
    `;
    box.querySelectorAll('[data-rgp]').forEach(b => b.onclick = () => {
      regRange = revRangeFor(b.dataset.rgp, firstAt);
      drawRegDetail(box, u, base, firstAt, close);
    });
    const apply = box.querySelector('[data-reg-apply]');
    if (apply) apply.onclick = () => {
      const f = revFromISO(box.querySelector('#reg-from').value);
      const t2 = revFromISO(box.querySelector('#reg-to').value);
      if (f == null || t2 == null){ toast('Укажите обе даты периода','warn'); return; }
      if (f > t2){ toast('Дата начала позже даты окончания','warn'); return; }
      regRange = { preset:'custom', from:f, to:t2 + DAY };
      drawRegDetail(box, u, base, firstAt, close);
    };
    const regWrap = box.querySelector('.rev-chart-block .chart-wrap');
    if (regWrap){
      bindChartBars(regWrap, series.items, item => `<b>${esc(item.fullLabel)}</b><span>+${item.total} · ${item.clients} клиентов, ${item.executors} исполнителей</span>`);
      bindChartSelect(regWrap, { items: series.items, value:i=>Number(series.items[i].total)||0, top:true,
        period:c => series.bucketDays === 1 ? `${c} ${dayPlural(c)}` : series.bucketDays === 7 ? `${c} нед.` : `${c} мес.` });
    }
    const exp = box.querySelector('[data-reg-export]');
    if (exp) exp.onclick = () => showDropdown(exp, [
      { label:'Excel (.xlsx)', icon:'table', onClick:() => regExportXlsx(data) },
      { label:'CSV для Excel', icon:'export', onClick:() => regExportCsv(data) },
      { label:'JSON (данные)', icon:'file', onClick:() => regExportJson(data) },
      '-',
      { label:'Копировать таблицу', icon:'copy', onClick:() => regCopyTsv(data) }
    ], { alignRight:true });
    box.querySelectorAll('[data-rgu]').forEach(tr => tr.onclick = () => {
      const uid2 = tr.dataset.rgu, role = tr.dataset.rgr;
      if (close) close();
      setTimeout(() => { try { CRM.openPersonCard(uid2, role); } catch(e){} }, 420);
    });
  }

  function openRegistrationsDetail(){
    if (!canSeeAnalytics()){ toast('Детализация доступна администраторам и менеджерам','warn'); return; }
    const base = regUsersAll();
    const firstAt = base.length ? Math.min(...base.map(x => x.created_at || Date.now())) : Date.now();
    if (!regRange) regRange = revRangeFor('all', firstAt);
    const u = user();
    openWinModal({
      title:'Приток пользователей', icon:'users', wide:true,
      body:'<div id="reg-detail" style="min-height:620px"></div>',
      onMount:(host, close) => {
        const box = host.querySelector('#reg-detail');
        if (box) drawRegDetail(box, u, base, firstAt, close);
      }
    });
  }

  /* ---------- Чаты ---------- */
  /* Тултип-статус пользователя для аватаров: «В сети» или «Был(а) … назад».
     Точного времени последнего визита в данных нет — для офлайна считаем по
     последнему сообщению автора в чате (если оно есть) или «давно». */
  function userOnlineTitle(uid, chatMsgs){
    const p = userById(uid);
    if (!p) return '';
    if (p.is_online) return 'В сети';
    const byU = chatMsgs.filter(m => m.user_id === uid);
    const last = byU.length ? byU[byU.length - 1].created_at : null;
    if (!last) return 'Был(а) давно';
    const diff = Date.now() - last;
    const min = Math.floor(diff / 60000);
    if (min < 1) return 'Был(а) только что';
    if (min < 60) return `Был(а) ${min} мин назад`;
    const h = Math.floor(min / 60);
    if (h < 24) return `Был(а) ${h} ч назад`;
    const d = Math.floor(h / 24);
    return `Был(а) ${d} дн назад`;
  }
  let curChat = null;
  /* Для плавного появления: какие сообщения уже были отрисованы в этом чате.
     Новые (которых не было) получают .msg--in, история — нет. */
  let chatRenderedChatId = null;
  let chatRenderedIds = new Set();
  /* Запомненный скролл ленты по каждому чату: при переключении вкладок меню
     и чатов положение списка сообщений сохраняется, а при первом открытии
     чата по умолчанию показываем самое последнее сообщение (низ ленты). */
  let chatScrollMap = {};
  /* Плавное исчезновение: сначала схлопываем узлы в текущем DOM, потом удаляем данные */
  function animateMsgsOut(ids, done){
    const box = document.querySelector('#chat-msgs');
    const list = (ids || []).filter(Boolean);
    const nodes = list.map(id => box && box.querySelector(`[data-msg="${id}"]`)).filter(Boolean);
    if (!nodes.length){ done(); return; }
    nodes.forEach(el => {
      el.style.maxHeight = el.offsetHeight + 'px';
      el.style.overflow = 'hidden';
    });
    void box.offsetHeight;
    requestAnimationFrame(()=> nodes.forEach(el => el.classList.add('msg--out')));
    setTimeout(done, 220);
  }
  /* Личное сообщение: найти или создать ЛС с пользователем и открыть его */
  function openDirectChat(otherId){
    const uu = user();
    const other = userById(otherId);
    if (!uu) return;
    /* ЛС с самим собой = «Избранное» (как в ТГ) */
    if (otherId === uu.id){
      let f = noDemo(S.chats).find(c=>c.type==='direct' && c.isSelf && (c.member_ids||[]).includes(uu.id) && c.is_active !== false);
      if (!f){
        f = { id:uid(), type:'direct', isSelf:true, name:'Избранное', member_ids:[uu.id],
          created_at:Date.now(), is_active:true };
        S.chats.push(f);
        saveState();
      }
      curChat = f.id;
      chatSel.set.clear(); chatSel.mode = false;
      /* На телефоне раздел чатов сначала показывал список: идём через
         отложенное открытие, чтобы диалог встал сразу. */
      if (typeof window.openChatAt === 'function') window.openChatAt(f.id);
      else if (typeof go === 'function') go('chats'); else location.hash = '#/chats';
      return;
    }
    if (!other) return;
    /* Клиент общается с исполнителем ТОЛЬКО через менеджера/чат заказа —
       прямое ЛС клиент↔исполнитель недоступно. Исполнитель менеджеру
       написать может (исполнитель ≠ клиент). */
    if (uu.role === 'client' && other.role === 'executor'){
      if (typeof toast === 'function') toast('Связь с исполнителем — через менеджера (чат по заказу)', 'warn');
      return;
    }
    let d = noDemo(S.chats).find(c=>c.type==='direct'
      && (c.member_ids||[]).includes(uu.id) && (c.member_ids||[]).includes(otherId)
      && c.is_active !== false);
    if (!d){
      d = { id:uid(), type:'direct', name: other.full_name, member_ids:[uu.id, otherId],
        created_at:Date.now(), is_active:true };
      S.chats.push(d);
      saveState();
    }
    curChat = d.id;
    chatSel.set.clear(); chatSel.mode = false;
    /* Диалог открывается сразу, а не через список чатов (мобильный). */
    if (typeof window.openChatAt === 'function') window.openChatAt(d.id);
    else if (typeof go === 'function') go('chats');
    else { location.hash = '#/chats'; }
  }
  window.openDirectChat = openDirectChat;
  /* Открыть конкретный чат (для глобального поиска): переход на чаты,
     открытие чата и подсветка сообщения через __pendingChatOpen */
  window.__pendingChatOpen = null;
  window.openChatAt = (chatId, msgId) => {
    window.__pendingChatOpen = { id: chatId, msgId: msgId || null };
    if (typeof go === 'function') go('chats');
    else location.hash = '#/chats';
  };
  /* Ответ на сообщение (сохраняется между перерисовками чата) */
  let chatReplyTo = null;
  /* Окно, в течение которого плашка считается «только что открытой»: чат
     перерисовывается повторно (фокус, прокрутка), и класс анимации не должен
     теряться между рендерами. */
  const chatBarAnimUntil = { reply:0, edit:0 };
  let chatEditMsg = null;  /* редактируемое сообщение (как в ТГ) */
  let chatSel = { set: new Set(), mode:false };  /* групповое выделение сообщений (как в ТГ) */
  /* Esc полностью снимает выделение сообщений */
  document.addEventListener('keydown', e=>{
    if (e.key !== 'Escape') return;
    if (!chatSel.mode && !chatSel.set.size) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    const bar = document.querySelector('.chat-sel');
    const done = ()=>{
      chatSel.set.clear(); chatSel.mode = false;
      document.querySelectorAll('.msg--sel').forEach(el=>el.classList.remove('msg--sel'));
      document.querySelectorAll('.chat-sel').forEach(el=>el.remove());
    };
    if (bar && !bar.classList.contains('closing')){
      bar.classList.add('closing');
      setTimeout(done, 150);
    } else if (!bar) done();
  }, true);

  /* ---------- Реакции: плавная смена аватары ↔ цифра ---------- */
  function reactAvHtml(x, em){
    return `<span class="react-av" style="${x.avatar?`background-image:url('${x.avatar}')`:`${avatarGrad(x.full_name)}`}" title="${esc(x.full_name)} : ${em}">${x.avatar?'':initials(x.full_name)}</span>`;
  }
  function reactionFaceHtml(ids, em){
    if (ids.length > 3) return `<span class="react-n">${ids.length}</span>`;
    return `<span class="react-avs">${ids.slice(0,3).map(id2=>{const x=userById(id2); return x?reactAvHtml(x, em):'';}).join('')}</span>`;
  }
  /* Точечное обновление пилюли без перерисовки ленты: аватары и цифра сменяют
     друг друга кроссфейдом, ширина меняется плавно; цифра внутри режима —
     сразу, без анимации. */
  /* Плавная смена высоты пузыря при реакциях: новая плашка добавляет строку,
     и пузырь раньше «прыгал». Запоминаем высоту до перерисовки и анимируем
     к новой — без скачка. */
  function bubbleHeightOf(mid){
    const el = document.querySelector('.msg[data-msg="' + mid + '"] .msg__bubble');
    return el ? el.offsetHeight : 0;
  }
  /* Ширина пузыря плавно подстраивается под реакцию и время: если они
     не помещаются в одну строку, пузырь расширяется ровно настолько,
     чтобы встать с небольшим отступом, но не шире разумного предела. */
  function bubbleWidthOf(mid){
    const el = document.querySelector('.msg[data-msg="' + mid + '"] .msg__bubble');
    return el ? el.offsetWidth : 0;
  }
  function animateBubbleWidth(mid, prevW){
    if (!prevW) return;
    const el = document.querySelector('.msg[data-msg="' + mid + '"] .msg__bubble');
    if (!el) return;
    const nextW = el.offsetWidth;
    if (!nextW || Math.abs(nextW - prevW) < 1) return;
    el.style.width = prevW + 'px';
    el.style.overflow = 'hidden';
    el.getBoundingClientRect();
    el.style.transition = 'width .18s var(--ease)';
    el.style.width = nextW + 'px';
    setTimeout(()=>{ el.style.width = ''; el.style.transition = ''; el.style.overflow = ''; }, 230);
  }
  /* После снятия последней реакции у короткого сообщения время должно
     вернуться в строку текста, как при обычном рендере. Точечно, без
     перерисовки ленты: иначе элементы справа остаются в отдельной строке. */
  function restoreInlineTime(mid){
    const msg = document.querySelector('.msg[data-msg="' + mid + '"]');
    if (!msg) return;
    /* Вложения (фото, файл, голосовое) и артефакты держат время в подвале:
       возвращать его в строку текста нельзя — это и ломало голосовые. */
    if (msg.querySelector('.msg__img, .msg__file, .vn, .msg__artifact, .poll')) return;
    if (msg.querySelector('.react-pill')) return;
    const txt = msg.querySelector('.txt');
    if (!txt) return;
    /* Текстовые сообщения держат реакции в отдельной строке .msg__meta-row:
       после снятия последней пилюли время возвращается в строку текста. */
    const metaRow = msg.querySelector('.msg__meta-row');
    if (metaRow){
      const t = metaRow.querySelector('.time');
      metaRow.remove();
      if (t){
        t.classList.add('time--in');
        const meta = document.createElement('span');
        meta.className = 'msg__meta';
        meta.appendChild(t);
        txt.appendChild(meta);
      }
      msg.classList.add('msg--nofoot');
      return;
    }
    const foot = msg.querySelector('.msg__foot');
    const time = foot && foot.querySelector('.time');
    if (!foot || !time) return;
    /* Пустой подвал оставляет собственный отступ пузыря — его снимаем,
       иначе после снятия реакции под текстом висит лишняя полоса. */
    foot.remove();
    time.classList.add('time--in');
    txt.appendChild(time);
    msg.classList.add('msg--nofoot');
  }
  function animateBubbleHeight(mid, prevH){
    if (!prevH) return;
    /* Вызывается сразу после renderChat, в том же такте: старую высоту
       ставим до отрисовки кадра, поэтому пузырь не «прыгает» вниз-вверх. */
    const el = document.querySelector('.msg[data-msg="' + mid + '"] .msg__bubble');
    if (!el) return;
    const nextH = el.offsetHeight;
    if (!nextH || Math.abs(nextH - prevH) < 1) return;
    el.style.height = prevH + 'px';
    el.style.overflow = 'hidden';
    el.getBoundingClientRect();
    el.style.transition = 'height .18s var(--ease)';
    el.style.height = nextH + 'px';
    setTimeout(() => { el.style.height = ''; el.style.transition = ''; el.style.overflow = ''; }, 230);
    scheduleBalanceReactions();
  }

  /* ТГ-раскладка реакций: пузырь расширяется так, чтобы пилюли и мета встали
     в одну строку; если реакций слишком много, часть пилюль переносится на
     новую строку ВМЕСТЕ с мета (мета никогда не остаётся одна). */
  let balanceRaf = 0;
  function balanceReactionMeta(scope){
    const rootEl = scope || document;
    rootEl.querySelectorAll('.msg__meta-row, .msg__foot').forEach(row => {
      row.querySelectorAll('.msg__meta-br').forEach(b => b.remove());
      const rx = row.querySelector('.msg__reactions');
      const time = row.querySelector('.time');
      const pills = rx ? [...rx.querySelectorAll('.react-pill')] : [];
      if (!rx || !time || !pills.length) return;
      const shared = () => {
        const t = time.getBoundingClientRect();
        if (!t.width) return true;
        return pills.some(p => { const r = p.getBoundingClientRect(); return r.width > 0 && r.bottom > t.top + 2 && r.top < t.bottom - 2; });
      };
      if (shared()) return;
      for (let i = pills.length - 1; i >= 0; i--){
        row.querySelectorAll('.msg__meta-br').forEach(b => b.remove());
        const br = document.createElement('span');
        br.className = 'msg__meta-br';
        br.setAttribute('aria-hidden', 'true');
        rx.insertBefore(br, pills[i]);
        if (shared() || i === 0) break;
      }
    });
  }
  function maxBubbleWidth(b){
    const chat = b.closest('.chat-msgs');
    const chatW = chat ? chat.clientWidth : innerWidth;
    const grp = b.closest('.msg-group');
    const av = grp && !grp.classList.contains('msg-group--own') ? ((grp.querySelector(':scope > .avatar')?.offsetWidth || 32) + 8) : 0;
    const grpMax = Math.min(560, chatW * 0.92);
    const colMax = Math.max(120, grpMax - av);
    return Math.min(560, colMax * 0.92);
  }
  function setBubbleMin(b, val){
    b.style.minWidth = val || '';
    const m = b.closest('.msg');
    if (m) m.style.minWidth = val || '';
  }
  function expandBubbleMin(b, targetPx){
    const maxTotal = maxBubbleWidth(b);
    const target = Math.min(Math.ceil(targetPx), Math.ceil(maxTotal));
    const curW = b.getBoundingClientRect().width;
    const curMin = parseFloat(b.style.minWidth) || 0;
    /* Пузырь только расширяем; сужаем лишь если окно стало уже прежнего. */
    if (curW > maxTotal + 1){ setBubbleMin(b, Math.max(1, target) + 'px'); return target; }
    if (target > Math.max(curW, curMin) + .5) setBubbleMin(b, target + 'px');
    return target;
  }
  function fitMetaBox(b, contentNeeded){
    const cs = getComputedStyle(b);
    const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
    const extra = (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
    const maxTotal = maxBubbleWidth(b);
    const maxContent = Math.max(20, maxTotal - pad - extra);
    const content = Math.min(contentNeeded, maxContent);
    expandBubbleMin(b, cs.boxSizing === 'border-box' ? content + pad + extra : content);
    return content;
  }
  function fitReactionWidths(scope){
    const rootEl = scope || document;
    rootEl.querySelectorAll('.msg__meta-row, .msg__foot').forEach(row => {
      const b = row.closest('.msg__bubble'); if (!b) return;
      const rx = row.querySelector('.msg__reactions');
      const time = row.querySelector('.time');
      const pills = rx ? [...rx.querySelectorAll('.react-pill')] : [];
      if (!rx || !time || !pills.length) return;
      const rs = getComputedStyle(row);
      const gap = parseFloat(rs.columnGap) || parseFloat(rs.gap) || 6;
      const widths = pills.map(p => p.getBoundingClientRect().width).concat([time.getBoundingClientRect().width]);
      if (!widths.every(w => w > 0)) return;
      const contentNeeded = widths.reduce((a,w)=>a+w,0) + gap * (widths.length - 1) + 1;
      fitMetaBox(b, contentNeeded);
    });
  }
  function fitInlineMeta(scope){
    const rootEl = scope || document;
    rootEl.querySelectorAll('.msg__bubble').forEach(b => {
      if (b.querySelector('.msg__meta-row')) return;
      const txt = b.querySelector('.txt'); if (!txt) return;
      const meta = txt.querySelector('.msg__meta'); if (!meta) return;
      if (b.querySelector('.msg__foot')) return;
      const nodes = [...txt.childNodes].filter(n => n !== meta && (n.nodeType === 3 || (n.nodeType === 1 && !n.classList.contains('msg__meta'))));
      if (!nodes.length) return;
      const measure = () => {
        const range = document.createRange();
        try { range.setStartBefore(nodes[0]); range.setEndAfter(nodes[nodes.length - 1]); } catch(e){ return null; }
        const rects = [...range.getClientRects()].filter(r => r.width > 1);
        if (!rects.length) return null;
        const mr = meta.getBoundingClientRect();
        if (!mr.width) return null;
        const tops = [...new Set(rects.map(r => Math.round(r.top)))].sort((a,b)=>a-b);
        const lastTop = tops[tops.length - 1];
        const lastRects = rects.filter(r => Math.round(r.top) === lastTop);
        const topY = Math.min(...lastRects.map(r => r.top));
        const botY = Math.max(...lastRects.map(r => r.bottom));
        const onLast = mr.bottom > topY + 2 && mr.top < botY - 2;
        const lastW = Math.max(...lastRects.map(r => r.right)) - Math.min(...lastRects.map(r => r.left));
        return { mr, onLast, lastW };
      };
      let info = measure(); if (!info) return;
      const cs = getComputedStyle(b), ms = getComputedStyle(meta);
      const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
      const extra = (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
      const gap = parseFloat(ms.marginLeft) || 8;
      const maxContent = maxBubbleWidth(b) - pad - extra;
      /* Мета должна стоять на последней строке текста (и для многострочных
         тоже): расширяем пузырь по ширине последней строки, пока она не
         вместит время; если максимум исчерпан — мета уходит вправо вниз. */
      for (let pass = 0; pass < 5 && info && !info.onLast; pass++){
        const contentNeeded = Math.ceil(info.lastW + gap + info.mr.width) + 9;
        if (contentNeeded > maxContent) break;
        const target = cs.boxSizing === 'border-box' ? contentNeeded + pad + extra : contentNeeded;
        const cur = b.getBoundingClientRect().width;
        if (Math.ceil(target) <= cur + .5) break;
        expandBubbleMin(b, target);
        info = measure();
      }
    });
  }
  let chatScrollGuardRaf = 0;
  function captureChatScroll(rootEl){
    return [...rootEl.querySelectorAll('.chat-msgs')].map(box => {
      const br = box.getBoundingClientRect();
      const atBottom = (box.scrollHeight - box.scrollTop - box.clientHeight) < 16;
      let anchor = null, anchorTop = 0;
      if (!atBottom){
        for (const m of box.querySelectorAll('.msg, .msg-system')){
          const r = m.getBoundingClientRect();
          if (r.bottom > br.top + 1){ anchor = m; anchorTop = r.top - br.top; break; }
        }
      }
      return { box, top: box.scrollTop, atBottom, anchor, anchorTop };
    });
  }
  function restoreChatScroll(states){
    states.forEach(st => {
      const box = st.box; if (!box || !box.isConnected) return;
      if (st.atBottom){ box.scrollTop = Math.max(0, box.scrollHeight - box.clientHeight); return; }
      if (st.anchor && st.anchor.isConnected){
        const br = box.getBoundingClientRect(), ar = st.anchor.getBoundingClientRect();
        const delta = (ar.top - br.top) - st.anchorTop;
        if (Math.abs(delta) > .5) box.scrollTop += delta;
      } else box.scrollTop = st.top;
    });
  }
  function guardChatScroll(states, ms){
    if (!states.length) return;
    if (chatScrollGuardRaf) cancelAnimationFrame(chatScrollGuardRaf);
    const t0 = performance.now();
    const step = () => {
      restoreChatScroll(states);
      if (performance.now() - t0 < ms) chatScrollGuardRaf = requestAnimationFrame(step);
      else chatScrollGuardRaf = 0;
    };
    chatScrollGuardRaf = requestAnimationFrame(step);
  }
  function layoutMessageMeta(scope, animate = true, preRects = null, shrinkMap = null){
    const rootEl = scope || document;
    const scrollStates = captureChatScroll(rootEl);
    const bubbles = [...rootEl.querySelectorAll('.msg__bubble')];
    const states = bubbles.map(b => {
      const pre = preRects && preRects.get(b);
      const r = pre || b.getBoundingClientRect();
      const tr = b.style.transition;
      if (b.__metaAnim){ try { b.__metaAnim.cancel(); } catch(e){} b.__metaAnim = null; }
      b.style.transition = 'none';
      return { b, prevW: r.width, prevH: r.height, tr };
    });
    let animated = false;
    try {
      /* При снятии последней реакции пузырю разрешено сжаться обратно к
         исходной ширине: сначала убираем прежний min-width, чтобы измерить
         естественную ширину, затем при необходимости возвращаем базовую. */
      if (shrinkMap) shrinkMap.forEach((target, b) => {
        if (rootEl.contains(b)) setBubbleMin(b, '');
      });
      fitReactionWidths(scope);
      balanceReactionMeta(scope);
      fitInlineMeta(scope);
      if (shrinkMap) shrinkMap.forEach((target, b) => {
        if (rootEl.contains(b) && target != null && +target > 0) setBubbleMin(b, Math.ceil(+target) + 'px');
      });
      const next = states.map(({ b }) => b.getBoundingClientRect());
      restoreChatScroll(scrollStates);
      const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      states.forEach(({ b, prevW, prevH, tr }, i) => {
        const nextW = next[i].width, nextH = next[i].height;
        const m = b.closest('.msg');
        const finish = () => { b.style.overflow = ''; b.style.transition = tr || ''; };
        if (!animate || reduce || !b.animate){ finish(); return; }
        const allowShrink = !!(shrinkMap && shrinkMap.has(b));
        const growW = nextW > prevW + .5;
        const shrinkW = allowShrink && nextW < prevW - .5;
        const frames = [{}, {}];
        let doAnim = false;
        if (growW || shrinkW){ frames[0].minWidth = prevW + 'px'; frames[1].minWidth = nextW + 'px'; doAnim = true; }
        if (Math.abs(nextH - prevH) > .5){ frames[0].height = prevH + 'px'; frames[1].height = nextH + 'px'; b.style.overflow = 'hidden'; doAnim = true; }
        if (!doAnim){ finish(); return; }
        const opts = { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)' };
        const anim = b.animate(frames, opts);
        let animM = null;
        if (m && m.animate && (growW || shrinkW)) animM = m.animate([{ minWidth: prevW + 'px' }, { minWidth: nextW + 'px' }], opts);
        animated = true;
        const done = () => {
          if (b.__metaAnim !== anim) return;
          b.__metaAnim = null;
          try { if (animM) animM.cancel(); } catch(e){}
          finish();
        };
        b.__metaAnim = anim;
        anim.onfinish = done;
        anim.oncancel = () => { if (b.__metaAnim === anim){ b.__metaAnim = null; finish(); } };
      });
      if (animated) guardChatScroll(scrollStates, 260);
    } catch(e){
      states.forEach(({ b, tr }) => { b.style.transition = tr || ''; b.style.overflow = ''; });
      restoreChatScroll(scrollStates);
    }
  }
  function scheduleBalanceReactions(){
    if (balanceRaf) cancelAnimationFrame(balanceRaf);
    balanceRaf = requestAnimationFrame(() => { balanceRaf = 0; layoutMessageMeta(); });
    setTimeout(() => layoutMessageMeta(), 240);
  }
  window.addEventListener('resize', () => { clearTimeout(window.__balTimer); window.__balTimer = setTimeout(() => layoutMessageMeta(), 140); });
  /* Пилюли реакций перестраиваются по убыванию с плавным переездом (FLIP):
     при смене количества они не перескакивают рывком, а съезжают на место. */
  function sortReactionRow(row, model){
    if (!row || !model) return;
    const pills = [...row.querySelectorAll('.react-pill')];
    if (pills.length < 2) return;
    const countOf = p => {
      const em = String(p.dataset.react || '').split('|')[1];
      return (((model || {}).reactions || {})[em] || []).length;
    };
    const before = new Map(pills.map(p => [p, p.getBoundingClientRect()]));
    const sorted = [...pills].sort((a,b) => countOf(b) - countOf(a));
    if (pills.every((p,i) => p === sorted[i])) return;
    sorted.forEach(p => row.appendChild(p));
    sorted.forEach(p => {
      const old = before.get(p); if (!old) return;
      const now = p.getBoundingClientRect();
      const dx = old.left - now.left, dy = old.top - now.top;
      if (!dx && !dy) return;
      p.style.transition = 'none';
      p.style.transform = `translate(${dx}px,${dy}px)`;
      requestAnimationFrame(()=>{
        p.style.transition = 'transform .22s var(--ease)';
        p.style.transform = '';
        p.addEventListener('transitionend', ()=>{ p.style.transition=''; p.style.transform=''; }, { once:true });
      });
    });
  }
  function patchReactionPill(pill, ids, em){
    if (!pill) return;
    const face = pill.querySelector('.react-face');
    if (!face) return;
    /* Частые клики: убираем «призраков» и незавершённые анимации прошлого
       патча — иначе они копятся (до десятков) и лицо реакции раздувается. */
    face.querySelectorAll('.react-av--ghost, .react-face__ghost').forEach(g=>g.remove());
    face.style.width = '';
    try { face.getAnimations().forEach(a=>a.cancel()); } catch(e){}
    const seq = (face.__patchSeq = (face.__patchSeq || 0) + 1);
    const toNum = ids.length > 3;
    const wasNum = face.classList.contains('react-face--num');
    if (toNum && wasNum){
      const n = face.querySelector('.react-n');
      if (n) n.textContent = ids.length;
      return;
    }
    if (!toNum && !wasNum){
      /* Аватары → аватары: новые «попают», снятые плавно уходят со своих мест */
      const oldAvs = [...face.querySelectorAll('.react-av')];
      const faceRect = face.getBoundingClientRect();
      const oldW = Math.round(faceRect.width);
      const ghosts = oldAvs.map(a=>{
        const r = a.getBoundingClientRect();
        const c = a.cloneNode(true);
        c.classList.add('react-av--ghost');
        c.style.cssText = `left:${Math.round(r.left-faceRect.left)}px;top:${Math.round(r.top-faceRect.top)}px;width:${Math.round(r.width)}px;height:${Math.round(r.height)}px;position:absolute;animation:reactAvOut .2s var(--ease) forwards`;
        return { el:c, title:a.getAttribute('title') };
      });
      const newTitles = new Set(ids.slice(0,3).map(id2=>{const x=userById(id2); return x ? `${x.full_name} : ${em}` : '';}).filter(Boolean));
      const hadTitles = new Set(oldAvs.map(a=>a.getAttribute('title')));
      face.innerHTML = reactionFaceHtml(ids, em);
      face.querySelectorAll('.react-av').forEach(a=>{
        if (!hadTitles.has(a.getAttribute('title'))){
          a.style.animationDelay = '';
          a.classList.remove('react-face__enter'); void a.offsetWidth; a.classList.add('react-face__enter');
        }
      });
      ghosts.filter(g=>!newTitles.has(g.title)).forEach(g=>face.appendChild(g.el));
      if (ghosts.some(g=>!newTitles.has(g.title))){
        face.style.width = 'auto';
        const newW = Math.round(face.getBoundingClientRect().width);
        face.style.width = oldW + 'px';
        try {
          const anim = face.animate([{ width: oldW + 'px' }, { width: newW + 'px' }],
            { duration: 200, easing: 'cubic-bezier(.2,.7,.2,1)' });
          anim.onfinish = ()=>{ face.style.width = ''; };
        } catch(e){}
        setTimeout(()=>{ if (face.__patchSeq !== seq) return; face.style.width = ''; face.querySelectorAll('.react-av--ghost').forEach(g=>g.remove()); }, 380);
      }
      return;
    }
    /* Смена режима: лицо гаснет, меняет содержимое и проявляется заново.
       Старая копия не накладывается — текст прежних аватаров не просвечивает. */
    const oldW = Math.round(face.getBoundingClientRect().width);
    face.innerHTML = reactionFaceHtml(ids, em);
    face.classList.toggle('react-face--num', toNum);
    face.style.width = 'auto';
    const newW = Math.round(face.getBoundingClientRect().width);
    face.style.width = oldW + 'px';
    const first = face.firstElementChild;
    if (first){
      if (first.classList.contains('react-avs')){
        [...first.querySelectorAll('.react-av')].forEach((a,i)=>{
          a.style.animationDelay = (i*35) + 'ms';
          a.classList.add('react-face__enter');
        });
      } else {
        first.classList.add('react-face__enter');
      }
    }
    const done = ()=>{ if (face.__patchSeq !== seq) return; face.style.width = ''; face.style.opacity = ''; };
    try {
      face.animate([
        { opacity: 1, width: oldW + 'px', offset: 0 },
        { opacity: 0, width: oldW + 'px', offset: .35 },
        { opacity: 0, width: newW + 'px', offset: .6 },
        { opacity: 1, width: newW + 'px', offset: 1 }
      ], { duration: 240, easing: 'cubic-bezier(.2,.7,.2,1)' }).onfinish = done;
    } catch(e){}
    setTimeout(done, 420);
  }
  function chatsView(root){
    root.classList.add('view--chats');
    /* Высота лейаута считается от реального положения футера (или низа экрана),
       поэтому снизу остаётся органичный отступ, а сообщения прокручиваются
       внутри контейнера и не растягивают страницу. */
    /* Мобильный режим: список и чат — по очереди, как в ТГ (не оба разом).
       Пока чат не выбран — список; при входе в чат — плашка чата с «назад». */
    const isMobileChats = () => window.matchMedia('(max-width: 960px)').matches;
    const mobilePane = (showList) => {
      const lay = root.querySelector('.chats-layout');
      const list = root.querySelector('.chat-list');
      const main = root.querySelector('.chat-main');
      const back = root.querySelector('#chat-back');
      if (!lay) return;
      /* Переходы включаем после первого кадра: при первичной раскладке
         список уже должен стоять на месте, без анимации из пустоты. */
      if (!lay.classList.contains('chats-pane-anim')) requestAnimationFrame(()=>lay.classList.add('chats-pane-anim'));
      if (!isMobileChats()){
        lay.classList.remove('chats-layout--withlist');
        root.classList.remove('chats-chat-open');
        if (list) list.classList.remove('open');
        if (back) back.style.display = 'none';
        return;
      }
      lay.classList.toggle('chats-layout--withlist', showList);
      root.classList.toggle('chats-chat-open', !showList);
      if (list){ list.classList.toggle('open', showList); list.setAttribute('aria-hidden', showList ? 'false' : 'true'); list.inert = !showList; }
      if (main){ main.setAttribute('aria-hidden', showList ? 'true' : 'false'); main.inert = showList; }
      if (back) back.style.display = showList ? 'none' : 'flex';
    };
    window.__chatsMobilePane = mobilePane;
    const fitChats = () => {
      if (!document.body.contains(root) || document.body.classList.contains('zen')) return;
      const host = root.getBoundingClientRect();
      const foot = document.querySelector('.foot');
      /* Доступная высота = экран минус верх вида минус футер минус органичный
         отступ снизу. Так страница не прокручивается ни на десктопе, ни на мобильном. */
      const footH = foot ? foot.offsetHeight : 0;
      const ph = root.querySelector('.page-head');
      const phH = ph ? ph.offsetHeight + (parseFloat(getComputedStyle(ph).marginBottom) || 0) : 0;
      const avail = Math.round(window.innerHeight - host.top - phH - footH - 24);
      root.style.setProperty('--chats-h', Math.max(280, avail) + 'px');
    };
    /* Отступы ленты от шапки и поля ввода — одинаковые сверху и снизу.
       Иначе первые сообщения/дата прячутся под шапкой. */
    /* Хвост короткого пузыря (реакции + время) держится в строке, пока прижат
       к правому краю. Если текст переносится и хвост остался в середине строки —
       уводим его отдельной строкой вправо: у длинных сообщений время висело
       посередине пузыря (было видно на сообщениях Павла Смирнова). */
    const fitMsgTails = (box) => {
      if (!box || !box.querySelectorAll) return;
      box.querySelectorAll('.txt--react-inline').forEach(txt => {
        const tail = txt.querySelector('.msg__tail-inline');
        const bubble = txt.closest('.msg__bubble');
        if (!tail || !bubble) return;
        const cs = getComputedStyle(bubble);
        const right = bubble.getBoundingClientRect().right - (parseFloat(cs.paddingRight) || 0);
        const tr = tail.getBoundingClientRect();
        if (!tr.width) return;
        /* хвост у правого края и не вылезает — оставляем в строке */
        if (tr.right <= right + 1 && right - tr.right <= 3) return;
        txt.classList.remove('txt--react-inline');
        const foot = document.createElement('div');
        foot.className = 'msg__foot msg__foot--tail';
        foot.appendChild(tail);
        bubble.appendChild(foot);
      });
    };
    /* Мета с реакциями должна оставаться на последней строке: если она
       перенеслась, расширяем пузырь ровно до нужной ширины (в пределах
       колонки) — переход min-width делает это плавно. */
    const fitInlineTails = (box) => {
      if (!box || !box.querySelectorAll) return;
      box.querySelectorAll('.msg__bubble .txt > .msg__tail-inline').forEach(tail => {
        const txt = tail.parentElement;
        const bubble = txt && txt.closest('.msg__bubble');
        if (!bubble) return;
        bubble.style.minWidth = '';
        const tr = tail.getBoundingClientRect();
        const nr = txt.getBoundingClientRect();
        if (!tr.width || !nr.width) return;
        if (tr.top <= nr.top + 4) return;
        const need = Math.ceil(nr.width + tr.width + 10);
        const max = Math.ceil((bubble.parentElement || bubble).getBoundingClientRect().width);
        if (need <= max + 1) bubble.style.minWidth = need + 'px';
      });
    };
    window.__fitTails = fitInlineTails;
    const syncChatPads = () => {
      const cm = root.querySelector('.chat-main');
      if (!cm) return;
      const head = cm.querySelector('.chat-head');
      const input = cm.querySelector('.chat-input');
      const zen = document.body.classList.contains('zen');
      const headH = head ? head.offsetHeight : 0;
      const inH = input ? input.offsetHeight : 0;
      /* Раскладка ещё не готова: высоты 0. Не сбрасываем паддинги в 8px —
         иначе при входе в чат лента сначала прыгает вверх, потом вниз. */
      if (!headH || !inH) return;
      const gap = 8;
      const msgs0 = root.querySelector('.chat-msgs');
      const mr = msgs0 ? msgs0.getBoundingClientRect() : null;
      const hr = head ? head.getBoundingClientRect() : null;
      const ir = input ? input.getBoundingClientRect() : null;
      const top = (mr && hr) ? (hr.bottom - mr.top + gap) : (zen ? 10 + headH + gap : headH + gap);
      const bottom = (mr && ir) ? (mr.bottom - ir.top + gap) : (inH + gap);
      cm.style.setProperty('--chat-pad-top', Math.round(top) + 'px');
      cm.style.setProperty('--chat-pad-bottom', Math.round(bottom) + 'px');
      /* Фейды в zen должны лежать у кромок ЭКРАНА, а не контейнера: сохраняем
         смещения ленты от верха/низа экрана для маски. */
      const msgs = root.querySelector('.chat-msgs');
      if (msgs){
        if (zen){
          const r = msgs.getBoundingClientRect();
          msgs.style.setProperty('--zen-top-off', Math.round(r.top) + 'px');
          msgs.style.setProperty('--zen-bottom-gap', Math.round(window.innerHeight - r.bottom) + 'px');
        } else {
          msgs.style.removeProperty('--zen-top-off');
          msgs.style.removeProperty('--zen-bottom-gap');
        }
      }
      /* В zen аватар привязан к полю ввода — пересчитать позицию, если
         раскладка/высота поля изменились (иначе он отрывается от поля). */
      try { if (zen) snapToCorner(prefsFor().zenAvatarPos || 'bl', false); } catch(e){}
      /* Пады только что сдвинули сообщения — пересчитать «естественные»
         позиции дат. Кэш, снятый ДО syncChatPads, устаревает (на перезагрузке
         пады ещё дефолтные) — и дата в чате перестаёт закрепляться. */
      try { window.__cacheDaySepTops && window.__cacheDaySepTops(); } catch(e){}
    };
    window.__syncChatPads = syncChatPads;
    root.__syncChatPads = syncChatPads;
    root.__fitChats = fitChats;
    /* Мини-чат в углу (Jivo-стиль): плавающая панель с последними сообщениями */
    const widgetEl = () => document.getElementById('chat-widget');
    const closeWidget = () => { const w = widgetEl(); if (w) w.remove(); };
    const renderWidget = () => {
      let w = widgetEl();
      if (!w){ w = document.createElement('div'); w.id = 'chat-widget'; w.className = 'chat-widget'; document.body.appendChild(w); }
      const c = S.chats.find(x => x.id === curChat);
      const last = S.messages.filter(m => m.chat_id === curChat).slice(-4);
      w.innerHTML = `<div class="chat-widget__head"><b>${esc(c ? c.name : 'Чат')}</b><span class="spacer"></span>
          <button class="iconbtn" data-w-open title="Открыть чат">${icon('expand','ico-sm')}</button>
          <button class="iconbtn" data-w-close title="Свернуть">${icon('x','ico-sm')}</button></div>
        <div class="chat-widget__body">${last.length
          ? last.map(m => `<div class="cw-msg"><b>${esc(((userById(m.user_id)||{}).full_name||'').split(' ')[0])}</b>: ${esc((m.text||'').slice(0,70))}</div>`).join('')
          : '<div class="small faint">Сообщений пока нет</div>'}</div>`;
      w.querySelector('[data-w-close]').onclick = minimizeWidget;
      w.querySelector('[data-w-open]').onclick = () => { closeWidget(); const t = $('#chat-t', root); if (t) t.focus(); };
      return w;
    };
    /* Свернуть чат-виджет в компактную кнопку у края экрана (как Jivo):
       окно не «телепортируется», виджет плавно сворачивается в булб в углу. */
    const minimizeWidget = () => {
      const w = widgetEl();
      if (!w) return;
      w.classList.add('chat-widget--closing');
      setTimeout(() => {
        if (!widgetEl()) return;
        const c = S.chats.find(x => x.id === curChat);
        w.className = 'chat-widget chat-widget--dock';
        w.innerHTML = `<button class="chat-widget__bubble" title="Развернуть чат (${esc(c ? c.name : '')})">${icon('chats')}</button>`;
        w.querySelector('.chat-widget__bubble').onclick = () => { w.remove(); renderWidget(); };
      }, 160);
    };
    window.__chatWidget = { render: renderWidget, close: closeWidget, minimize: minimizeWidget };
  /* Поле ввода чата растёт под текст до разумного предела, дальше — скролл */
  const growChatInput = (ta)=>{
    if (!ta) return;
    cancelAnimationFrame(ta.__growRAF || 0);
    /* Меряем высоту при auto, но возвращаем текущую: следующий кадр плавно
       доводит её до цели. Без этого height менялся скачком. */
    const prev = ta.offsetHeight;
    ta.style.height = 'auto';
    const next = Math.min(ta.scrollHeight, 140);
    ta.style.height = prev + 'px';
    ta.__growRAF = requestAnimationFrame(()=>{ ta.style.height = next + 'px'; });
  };
  document.addEventListener('input', e=>{
    if (e.target && e.target.id === 'chat-t') growChatInput(e.target);
  }, true);
  /* Дата в чате: глобальное делегирование — перерисовка ленты не рвёт обработчик */
  const dayTargetTop = (nb, mid)=>{
    /* Цель — сама плашка этой даты: встаёт на sticky-позицию, под ней
       сразу первое сообщение дня, и дата не переключается на соседнюю. */
    const sepEl = nb.querySelector('.day-sep[data-ds="' + mid + '"]');
    if (!sepEl) return null;
    const off = parseFloat(getComputedStyle(nb).paddingTop) || 0;
    /* У sticky-даты и rect, и offsetTop смещены к верху. Берём естественную
       позицию из кэша, иначе — снимаем sticky на один замер. */
    let nat = sepEl.__natTop;
    if (nat == null){
      const stick = sepEl.classList.contains('on-scroll');
      if (stick) sepEl.classList.remove('on-scroll');
      nat = nb.scrollTop + sepEl.getBoundingClientRect().top - nb.getBoundingClientRect().top;
      if (stick) sepEl.classList.add('on-scroll');
    }
    const raw = nat - off;
    const max = nb.scrollHeight - nb.clientHeight;
    const top = Math.max(0, Math.min(max, raw));
    return { top, moved: Math.abs(nb.scrollTop - top) > 4 };
  };
  const openDayList = (nb, sep, x, y)=>{
    const seps = [...nb.querySelectorAll('.day-sep[data-ds]')];
    if (!seps.length) return;
    nb.__daySepPinned = sep.dataset.ds; /* плашка дат открыта — дата не рассеивается */
    sep.classList.remove('dim'); /* клик по дате — фиксируем её, не даём рассеяться */
    showDropdown(sep, seps.map(sp=>({
      label: sp.textContent.trim(),
      icon: 'calendar',
      onClick: ()=>{ const rr = dayTargetTop(nb, sp.dataset.ds); if (rr) nb.scrollTo({ top: rr.top, behavior: 'smooth' }); }
    })), { x, y });
  };
  document.addEventListener('click', (e)=>{
    const sep = e.target && e.target.closest && e.target.closest('.day-sep[data-ds]');
    /* Клик НЕ по дате — закрыл плашку дат (или просто клик мимо): снимаем
       «закрепление», чтобы дата снова могла рассеиваться по таймеру. */
    if (!sep){
      document.querySelectorAll('.chat-msgs').forEach(b => { b.__daySepPinned = null; });
    }
    if (!sep) return;
    const nb = sep.closest('.chat-msgs') || document.querySelector('.chat-msgs');
    if (!nb) return;
    const canScroll = (nb.scrollHeight - nb.clientHeight) > 4;
    const r0 = dayTargetTop(nb, sep.dataset.ds);
    if (!r0) return;
    const nowT = Date.now();
    const prev = nb.__daySepClick;
    if (prev && (nowT - prev.t) < 120) return; /* тот же клик пришёл вторым обработчиком */
    const second = prev && prev.ds === sep.dataset.ds && (nowT - prev.t) < 4000;
    nb.__daySepClick = { ds: sep.dataset.ds, t: nowT };
    if (!second){
      if (canScroll) nb.scrollTo({ top: r0.top, behavior: 'smooth' });
      return; /* первый клик — только скролл */
    }
    if (canScroll && r0.moved){
      nb.scrollTo({ top: r0.top, behavior: 'smooth' });
      return; /* с момента первого клика прокрутили — снова скроллим */
    }
    nb.__daySepClick = null;
    openDayList(nb, sep, e.clientX, e.clientY);
  });
  /* Правый клик по дате — сразу та же плашка выбора дат, без скролла */
  document.addEventListener('contextmenu', (e)=>{
    const sep = e.target && e.target.closest && e.target.closest('.chat-msgs .day-sep[data-ds]');
    if (!sep) return;
    const nb = sep.closest('.chat-msgs');
    if (!nb) return;
    e.preventDefault();
    openDayList(nb, sep, e.clientX, e.clientY);
  });
    /* Фон чата убран: чат использует единый дудл-фон приложения (подложка не нужна) */
    function applyChatBg(cm){
      if (!cm) return;
      cm.classList.remove('chat-bg--doodle','chat-bg--wave','chat-bg--none');
      cm.style.backgroundImage = 'none';
      cm.style.backgroundSize = '';
      cm.style.backgroundPosition = '';
    }
    const u = user();
    const staffPeople = ['admin','top_manager','manager'].includes(u.role);
    const canSeeClientLinks = staffPeople;
    const canSeeExecutorLinks = staffPeople || u.role === 'executor';
    const orderVisible = o => {
      if (!o) return false;
      if (['admin','top_manager'].includes(u.role)) return true;
      return o.client_id === u.id || (o.client_ids||[]).includes(u.id)
        || (o.executors||[]).some(x => x.uid === u.id) || o.manager_id === u.id;
    };
    /* Стабильные номера людей нужны для #c/#e ещё до открытия раздела «Люди». */
    (()=>{
      S.settings = S.settings || {};
      let seq = Math.max(1, S.settings._personSeq || 0);
      let changed = false;
      noDemo(S.users).filter(x => x.role === 'client' || x.role === 'executor').forEach(p => {
        p.ext = p.ext || {};
        if (p.ext.num == null){ p.ext.num = ++seq; changed = true; }
      });
      if (changed){ S.settings._personSeq = seq; try { saveState(); } catch(e){} }
    })();
    const allChats = chatForUser(u);
    /* Архив чатов (как в ТГ): скрытые чаты лежат в списке архива у пользователя */
    let archMode = false;
    const chats = () => allChats.filter(c => isArchived(c, u) === archMode);
    let curList = chats();
    curChat = curList.find(c=>c.id===curChat) ? curChat : curList[0]?.id;
    let emojiOpen = false;

    /* Ключевые слова для подсказок смайлов. Срабатывают, только если в поле
       введено ровно это слово/фраза — без другого текста вокруг. */
    const EMOJI_HINTS = {
      'привет':['👋','😀'], 'здравствуйте':['👋'], 'пока':['👋'], 'до свидания':['👋'],
      'спасибо':['🙏','🤝'], 'благодарю':['🙏'], 'пожалуйста':['🤝'],
      'любовь':['❤️','😍'], 'люблю':['❤️','😍'], 'сердце':['❤️'],
      'грусть':['😢'], 'грустно':['😢'], 'печаль':['😢'], 'плачу':['😢'],
      'смех':['😂'], 'смешно':['😂'], 'хаха':['😂'], 'шутка':['😂'],
      'радость':['😀','🎉'], 'ура':['🎉','🙌'], 'праздник':['🎉'], 'день рождения':['🎉','🥳'],
      'круто':['🔥','💯'], 'огонь':['🔥'], 'супер':['🔥','💯'], 'класс':['👍','🔥'],
      'ок':['👌','👍'], 'окей':['👌'], 'хорошо':['👍','✅'], 'согласен':['👍','✅'],
      'да':['✅'], 'нет':['❌'], 'вопрос':['❓','🤔'], 'думаю':['🤔'],
      'идея':['💡'], 'важно':['⚠️','📌'], 'срочно':['⏰','⚡'], 'дедлайн':['⏰','📌'],
      'работа':['💼','📝'], 'деньги':['💰'], 'оплата':['💰','✅'],
      'время':['⏰'], 'кофе':['☕'], 'музыка':['🎧','🎶'], 'звук':['🎧'], 'аудио':['🎧'],
      'текст':['📝'], 'перевод':['📝','🌐'], 'солнце':['☀️'], 'ночь':['🌙'], 'луна':['🌙'],
      'дождь':['🌧️'], 'поздравляю':['🎉','🥳'], 'молодец':['👏','🏆'], 'победа':['🏆','🎉'],
      'устал':['😴'], 'спать':['😴'], 'злюсь':['😠'], 'больно':['🤕']
    };

    const renderList = ()=>{
      $$('.chat-item', root).forEach(el=>el.classList.toggle('on', el.dataset.ch===curChat));
    };

    /* ---------- Отрисовка «печатает…» (шапка + превью списка) ---------- */
    const typingHtml = (label)=>`<span class="typing-label"><span class="typing-text">${esc(label)}</span><span class="typing-dots"><i></i><i></i><i></i></span></span>`;
    const refreshTyping = ()=>{
      if (!document.body.contains(root)) return;
      /* Шапка активного чата */
      const sub = root.querySelector('#chat-head-sub');
      if (sub && curChat){
        const active = S.chats.find(x=>x.id===curChat);
        const who = typingWho(curChat, u.id);
        if (who.length){
          sub.dataset.base = sub.dataset.base || sub.textContent;
          sub.innerHTML = typingHtml(typingLabel(who));
          sub.classList.add('is-typing');
        } else if (sub.classList.contains('is-typing')){
          sub.textContent = sub.dataset.base != null ? sub.dataset.base : (active ? (active.description||'') : '');
          sub.classList.remove('is-typing');
        }
      }
      /* Превью в списке чатов */
      $$('.chat-item', root).forEach(el=>{
        const cid = el.dataset.ch;
        const pEl = el.querySelector('.p');
        if (!pEl) return;
        const who = typingWho(cid, u.id);
        if (who.length){
          if (pEl.dataset.base == null) pEl.dataset.base = pEl.textContent;
          pEl.textContent = typingLabel(who) + '…';
          pEl.classList.add('is-typing');
        } else if (pEl.classList.contains('is-typing')){
          pEl.textContent = pEl.dataset.base != null ? pEl.dataset.base : '';
          pEl.classList.remove('is-typing');
        }
      });
    };
    window.__typingChanged = refreshTyping;
    if (window.__typingTimer) clearInterval(window.__typingTimer);
    window.__typingTimer = setInterval(refreshTyping, 1000);
    if (!window.__typingStorage){
      window.__typingStorage = e => { if (e.key === 'aw_typing') refreshTyping(); };
      window.addEventListener('storage', window.__typingStorage);
    }

    /* Живое обновление превью в списке чатов (как в ТГ): черновик
       показывается меткой «Черновик:», после отправки/очистки превью
       пересоздаётся из последнего сообщения. Base не кэшируем — строим
       заново, чтобы не висло устаревшее превью после отправки. */
    const chatItemPreviewHtml = c => {
      const last = S.messages.filter(m=>m.chat_id===c.id).slice(-1)[0];
      const draft = chatDraftText(c).replace(/\s+/g,' ').trim();
      if (draft) return '<span class="chat-draft-prep">Черновик:</span> ' + esc(draft);
      if (!last) return esc(c.description||'');
      const author = userById(last.user_id);
      const text = String(last.text||'').replace(/\s+/g,' ').trim();
      if (last.user_id === u.id) return 'Вы: ' + esc(text);
      /* ЛС: имя собеседника очевидно (оно в заголовке) — показываем только текст, как в ТГ.
         В групповых чатах — имя автора перед текстом, чтобы было видно, кто написал. */
      if (c.type === 'direct') return esc(text);
      return esc((author ? author.full_name : '—') + ': ' + text);
    };
    const refreshDraftPreview = ()=>{
      if (!document.body.contains(root)) return;
      $$('.chat-item', root).forEach(el=>{
        const cid = el.dataset.ch;
        const pEl = el.querySelector('.p');
        if (!pEl || pEl.classList.contains('is-typing')) return;
        const c = S.chats.find(x=>x.id===cid);
        if (!c) return;
        pEl.innerHTML = chatItemPreviewHtml(c);
      });
    };
    window.__refreshDraftPreview = refreshDraftPreview;

    /* Аккуратная пересборка списка чатов (без мигалок): обновляем кэш allChats,
         пересоздаём содержимое .chat-list__scroll, сохраняя его скролл, и
         заново вешаем клики. Скролл контейнера и позиция чтения не сбиваются. */
    const rerenderChatList = ()=>{
      const sc = root.querySelector('.chat-list__scroll');
      if (!sc) return;
      const st = sc.scrollTop;
      allChats.length = 0; allChats.push(...chatForUser(u));
      curList = chats();
      if (!curList.some(c=>c.id===curChat)) curChat = curList[0]?.id || null;
      sc.innerHTML = groupChats(chats()).map(x=>{
        if (x.chat) return chatItemHtml(x.chat);
        return `<div class="chat-sec" data-sec="${x.key}">${esc(x.label)}</div>`;
      }).join('');
      bindChatItems();
      sc.scrollTop = st;
      renderList();
    };

    /* Переключение чата с лёгкой анимацией: новый чат плавно въезжает
       (лёгкий сдвиг + fade), как при смене диалога в ТГ. */
    const switchChat = (id, dir)=>{
      /* Пустое ЛС удаляется при выходе из чата (как в ТГ): если из личного
         сообщения так и не отправили ни одного сообщения, чат исчезает
         из списка. Проверяем на уходе со старого чата. */
      try {
        const pruned = typeof pruneEmptyDirects === 'function' ? pruneEmptyDirects() : 0;
        if (pruned){
          saveState();
          /* Сразу аккуратно убираем удалённый чат из DOM-списка — не ждём
             перезагрузки и не мигаем. */
          rerenderChatList();
        }
      } catch(e){}
      curChat = id;
      chatSel.set.clear(); chatSel.mode = false;
      /* Выбор чата в узком окне выходит из списка к ленте. Фильтры «Все/Архив»
         вызывают renderChat, но список при этом скрывать не должны. */
      { const hostWin = root.closest('.aw-win'); if (hostWin) hostWin.classList.remove('aw-win--chat-list'); }
      try { mobilePane(false); } catch(e){}
      chatReplyTo = null; chatEditMsg = null;
      const main = root.querySelector('.chat-main');
      if (!main) return;
      /* В полноэкранном режиме панель чата тоже перерисовываем: раньше здесь
         был ранний return, из-за него клик по списку в zen менял подсветку,
         но сам чат оставался прежним. */
      clearTimeout(main.__switchTimer);
      main.classList.remove('chat-switch--left','chat-switch--right');
      /* Принудительный reflow, чтобы класс снялся до добавления нового */
      void main.offsetWidth;
      main.classList.add(dir === 'right' ? 'chat-switch--right' : 'chat-switch--left');
      renderChat();
      try { mobilePane(false); } catch(e){}
      main.__switchTimer = setTimeout(()=>{
        const m2 = root.querySelector('.chat-main');
        if (m2) m2.classList.remove('chat-switch--left','chat-switch--right');
      }, 340);
    };

    /* Упоминания @username / @все в тексте сообщения — кликабельны.
       Русское написание — основное (не нужно переключать клавиатуру),
       латинское @all поддерживаем для старых сообщений и привычки.
       Держим на уровне chatsView: вызывается и из renderChat, и из обработчиков
       (раскрытие длинного сообщения), где const из renderChat недоступна. */
    /* Групповые упоминания по ролям: @админы, @менеджеры, @исполнители, @клиенты.
       Слова — строчными; латиница/падежи не поддерживаем, чтобы не ловить лишнее. */
    const ROLE_TAGS = [
      { role:'admin',       words:['администраторы','админы','админ'], label:'админы',        hint:'администраторы' },
      { role:'top_manager', words:['топ-менеджеры','топы'],           label:'топ-менеджеры', hint:'топ-менеджеры' },
      { role:'manager',     words:['менеджеры','менеджер'],           label:'менеджеры',     hint:'менеджеры' },
      { role:'executor',    words:['исполнители','исполнитель'],      label:'исполнители',   hint:'исполнители' },
      { role:'client',      words:['клиенты','клиент'],               label:'клиенты',       hint:'клиенты' }
    ];
    /* Теги специализаций исполнителей: @стенографирование, @копирайтинг… */
    const specWord = name => String(name || '').toLowerCase().replace(/[^а-яёa-z0-9]+/gi, '-').replace(/^-+|-+$/g, '');
    const SPEC_TAGS = (() => {
      const map = new Map();
      noDemo(S.users).filter(x => x.role === 'executor').forEach(x => {
        ((x.ext && x.ext.specializations) || []).forEach(n => {
          const w = specWord(n);
          if (w && !map.has(w)) map.set(w, { word: w, label: n });
        });
      });
      return [...map.values()];
    })();
    const roleTagByWord = w => ROLE_TAGS.find(r => r.words.includes(String(w || '').toLowerCase())) || null;
    const roleWordsRe = () => new RegExp('@(' + ROLE_TAGS.flatMap(r => r.words).join('|') + ')(?![а-яёa-z])', 'gi');

    const renderMentions = txt => {
      let h = esc(txt);
      h = h.replace(/@(все|all)(?![а-яёa-z])/gi, '<span class="msg-mention msg-mention--all" data-mention="all" role="button">@все</span>');
      /* Роли — до общего правила: кириллица в \w не входит, но порядок важен */
      h = h.replace(roleWordsRe(), (mm, w) => {
        const rt = roleTagByWord(w);
        return `<span class="msg-mention msg-mention--role" data-mention-role="${rt ? rt.role : ''}" role="button">@${esc(w)}</span>`;
      });
      /* Специализации — до общего правила (дефис в слове) */
      SPEC_TAGS.forEach(t => {
        const re = new RegExp('@' + t.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![а-яёa-z0-9-])', 'gi');
        h = h.replace(re, mm => `<span class="msg-mention msg-mention--role" data-mention-spec="${esc(t.word)}" role="button">${mm}</span>`);
      });
      h = h.replace(/@([\w.-]+)/g, (m2, un) => `<span class="msg-mention" data-mention="${esc(un)}" role="button">@${esc(un)}</span>`);
      /* #c5 — клиент, #e6 — исполнитель, #AW-1049 — заказ. Ссылка ставится
         только на существующий и доступный текущей роли объект. */
      h = h.replace(/#([ce])(\d+)(?![\w-])|#(AW-\d+)/gi, (full, kind, num, orderId) => {
        if (orderId){
          const o = S.orders.find(x => String(x.order_id).toUpperCase() === String(orderId).toUpperCase());
          if (!o || !orderVisible(o)) return full;
          return `<span class="chat-hash" data-hash-kind="order" data-hash-id="${esc(o.id)}" role="button">${esc(full)}</span>`;
        }
        const role = String(kind).toLowerCase() === 'c' ? 'client' : 'executor';
        if (role === 'client' && !canSeeClientLinks) return full;
        if (role === 'executor' && !canSeeExecutorLinks) return full;
        const person = S.users.find(x => x.role === role && String(x.ext && x.ext.num) === String(num));
        if (!person) return full;
        return `<span class="chat-hash" data-hash-kind="${role}" data-hash-id="${esc(person.id)}" role="button">${esc(full)}</span>`;
      });
      return h.replace(/\n/g, '<br>');
    };

    /* ---------- Голосовые: волна и плеер как в ТГ ---------- */
    const VOICE_BARS = 44;
    /* Псевдо-волна до декодирования: детерминированная по id, чтобы лента не «прыгала» */
    const voiceBarsHtml = (seed) => {
      let h = 0; const str = String(seed || 'v');
      for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
      const rnd = () => { h = (h * 1664525 + 1013904223) >>> 0; return h / 4294967296; };
      let out = '';
      for (let i = 0; i < VOICE_BARS; i++){
        const shape = 0.45 + 0.25 * Math.sin((i / VOICE_BARS) * Math.PI * 2.4);
        const v = Math.max(0.16, Math.min(1, shape * 0.5 + rnd() * 0.6));
        out += '<i style="height:' + Math.round(v * 100) + '%"></i>';
      }
      return out;
    };
    const voiceHtml = (m) => {
      const src = (m.file && m.file.dataUrl) ? m.file.dataUrl : '';
      const dur = (m.file && m.file.duration) ? m.file.duration : 0;
      return '<div class="vn" data-voice="' + esc(m.id || '') + '" data-dur="' + dur + '">' +
        '<button type="button" class="vn__play" data-vn-play aria-label="Воспроизвести">' + icon('play','ico-sm') + '</button>' +
        '<div class="vn__main">' +
          '<div class="vn__wave" data-vn-wave>' + voiceBarsHtml(m.id) + '</div>' +
          '<div class="vn__row"><span class="vn__time" data-vn-time>' + fmtDur(dur) + '</span>' +
          '<button type="button" class="vn__speed" data-vn-speed title="Скорость воспроизведения">1×</button></div>' +
        '</div>' +
        '<audio preload="metadata" data-vn-audio src="' + esc(src) + '"></audio>' +
      '</div>';
    };
    /* Настоящие пики: декодируем аудио и кэшируем по src */
    const decodeVoicePeaks = async (src, n) => {
      try {
        const ACtx = window.AudioContext || window.webkitAudioContext;
        if (!ACtx) return null;
        const ctx = window.__voicePeakCtx || (window.__voicePeakCtx = new ACtx());
        const res = await fetch(src);
        const buf = await res.arrayBuffer();
        const audio = await ctx.decodeAudioData(buf);
        const ch = audio.getChannelData(0);
        const total = ch.length || 1;
        const step = Math.max(1, Math.floor(total / n));
        const out = [];
        for (let i = 0; i < n; i++){
          let max = 0;
          const start = i * step;
          const stride = Math.max(1, Math.floor(step / 120));
          for (let j = 0; j < step; j += stride){
            const v = Math.abs(ch[start + j] || 0);
            if (v > max) max = v;
          }
          out.push(max);
        }
        const mx = Math.max.apply(null, out.concat([0.0001]));
        return out.map(p => Math.max(0.14, Math.min(1, p / mx)));
      } catch(e){ return null; }
    };
    const applyVoicePeaks = (bars, peaks) => {
      if (!bars || !peaks || !peaks.length) return;
      bars.forEach((b, i) => {
        const v = peaks[Math.min(peaks.length - 1, Math.floor(i * peaks.length / bars.length))];
        if (v) b.style.height = Math.round(v * 100) + '%';
      });
    };
    const bindVoicePlayers = (root) => {
      const wraps = root.querySelectorAll('[data-voice]');
      wraps.forEach(wrap => {
        if (wrap.__vnBound) return;
        wrap.__vnBound = true;
        const audio = wrap.querySelector('[data-vn-audio]');
        const playBtn = wrap.querySelector('[data-vn-play]');
        const wave = wrap.querySelector('[data-vn-wave]');
        const timeEl = wrap.querySelector('[data-vn-time]');
        const speedBtn = wrap.querySelector('[data-vn-speed]');
        if (!audio || !playBtn || !wave) return;
        /* Показ ФАКТИЧЕСКОЙ длительности ДО воспроизведения: если в данных
           duration нет (0:00) — дозагружаем из метаданных аудио и подставляем
           в строку времени, пока пользователь не начал слушать. */
        let durShown = false;
        const showTotalDur = () => {
          if (durShown || !timeEl) return;
          const d = isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
          if (d > 0){
            timeEl.textContent = fmtDur(d);
            durShown = true;
          }
        };
        const bars = [...wave.querySelectorAll('i')];
        const paint = () => {
          const d = isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
          const p = d ? Math.min(1, Math.max(0, audio.currentTime / d)) : 0;
          const cnt = Math.round(p * bars.length);
          bars.forEach((b, i) => b.classList.toggle('on', i < cnt));
          wrap.style.setProperty('--vn-p', (p * 100).toFixed(2) + '%');
          if (timeEl){
            /* До воспроизведения — полная длительность; во время — текущая позиция */
            const cur = audio.currentTime || 0;
            if (!audio.paused || cur > 0.05) timeEl.textContent = fmtDur(cur);
            else showTotalDur();
            wrap.classList.toggle('vn--playing', !audio.paused);
          }
          if (d && wrap.dataset.dur !== String(d)) wrap.dataset.dur = String(d);
        };
        const setIcon = playing => { playBtn.innerHTML = icon(playing ? 'pause' : 'play', 'ico-sm'); playBtn.setAttribute('aria-label', playing ? 'Пауза' : 'Воспроизвести'); };
        playBtn.onclick = (e) => {
          e.stopPropagation();
          if (audio.paused){
            /* Одновременно играет только одно голосовое (как в ТГ) */
            document.querySelectorAll('[data-vn-audio]').forEach(a2 => { if (a2 !== audio) { try { a2.pause(); } catch(err){} } });
            audio.play().catch(()=> toast('Не удалось воспроизвести аудио', 'err'));
          } else audio.pause();
        };
        audio.addEventListener('play', ()=> setIcon(true));
        audio.addEventListener('pause', ()=>{ setIcon(false); paint(); });
        audio.addEventListener('ended', ()=>{ try { audio.currentTime = 0; } catch(err){} setIcon(false); paint(); });
        audio.addEventListener('timeupdate', paint);
        audio.addEventListener('loadedmetadata', paint);
        wave.addEventListener('click', (e) => {
          const r = wave.getBoundingClientRect();
          const d = audio.duration;
          if (!isFinite(d) || d <= 0) return;
          const frac = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
          try { audio.currentTime = frac * d; } catch(err){}
          paint();
        });
        if (speedBtn){
          const speeds = [1, 1.5, 2];
          speedBtn.onclick = (e) => {
            e.stopPropagation();
            const cur = audio.playbackRate || 1;
            const next = speeds[(speeds.indexOf(cur) + 1) % speeds.length];
            audio.playbackRate = next;
            speedBtn.textContent = next === 1 ? '1×' : String(next).replace('.', ',') + '×';
            speedBtn.classList.toggle('vn__speed--fast', next !== 1);
          };
        }
        paint();
        const src = audio.getAttribute('src');
        if (src){
          const key = src.length > 160 ? src.slice(-160) : src;
          const cache = window.__voicePeaks || (window.__voicePeaks = new Map());
          if (cache.has(key)) applyVoicePeaks(bars, cache.get(key));
          else decodeVoicePeaks(src, bars.length).then(peaks => {
            if (!peaks) return;
            cache.set(key, peaks);
            applyVoicePeaks(bars, peaks);
          });
        }
      });
    };

    /* Участники чата для упоминаний: прямые member_ids/участники или те, кто писал */
    const chatMembers = (ch) => {
      if (ch.type==='corporate' || ch.type==='company') return noDemo(S.users).map(x=>x.id);
      if (ch.member_ids && ch.member_ids.length) return ch.member_ids;
      if (ch.participants && ch.participants.length) return ch.participants;
      if (ch.client_id) return [ch.client_id];
      return [...new Set(S.messages.filter(mm=>mm.chat_id===ch.id && mm.user_id).map(mm=>mm.user_id))];
    };
    /* Уведомление адресату упоминания или ответа на его сообщение — даже при
       выключенных уведомлениях чата. Ответ на своё сообщение = такой же пинг:
       в колокольчике, в списке чатов (метка «@») и в счётчике непрочитанных.
       Отметку непрочитанного ставим строго ДО сообщения (created_at − 1):
       если поставить «сейчас», только что пришедший ответ окажется раньше
       отметки и пинг не появится в списке. */
    const notifyMentioned = (uidv, whoName, chatName, msgText, opts) => {
      const tu = userById(uidv);
      if (!tu) return;
      const o = opts || {};
      const at = Number(o.at) || Date.now();
      const isReply = o.kind === 'reply';
      pushNotifTo(tu, (isReply ? 'Ответ на ваше сообщение в «' : 'Вас упомянули в «') + chatName + '»',
        whoName + ': ' + String(msgText||'').slice(0,90), 'i-chats');
      /* Непрочитанное в самом чате для адресата — даже если чат замьючен */
      const ch = (o.chat_id && S.chats.find(x=>x.id===o.chat_id)) || S.chats.find(x=>x.id===curChat);
      if (ch){
        ch.unread = ch.unread || {};
        const prev = Number(ch.unread[uidv]) || 0;
        const mark = Math.max(0, at - 1);
        ch.unread[uidv] = prev > 0 ? Math.min(prev, mark) : mark;
      }
      try { saveState(); } catch(e){}
    };

    /* «Закреплённая» сверху дата — последняя из тех, чей верх в документе
       уже ушёл выше верхнего края полосы (offsetTop <= scrollTop): она
       стоит у верха при прокрутке. Остальные даты лежат ниже края (в потоке)
       и гаснут. */
    /* Естественные позиции дат относительно содержимого ленты. Снимаются один
       раз при рендере (пока ни одна не залипла) — иначе проверка «дошла ли до
       верха» опиралась на уже смещённый sticky-прямоугольник и дата мигала. */
    const cacheDaySepTops = (box) => {
      if (!box) return false;
      /* Снимаем sticky-класс на время замера: у залипшей даты rect смещён
         к верхнему краю, и «естественная» позиция получилась бы неверной. */
      const pinned = box.querySelector('.day-sep.on-scroll');
      if (pinned) pinned.classList.remove('on-scroll');
      const seps = Array.from(box.querySelectorAll('.day-sep'));
      if (!seps.length) return false;
      /* Раскладка ещё не готова (перезагрузка, анимация окна): rect у дат
         нулевой. Такой кэш (всё по нулям) ломал закрепление даты — ждём
         следующий вызов после раскладки. */
      if (!seps.some(d => d.getBoundingClientRect().height > 0)) return false;
      const contentTop = box.getBoundingClientRect().top - box.scrollTop;
      seps.forEach(d => {
        d.__natTop = d.getBoundingClientRect().top - contentTop;
      });
      return true;
    };
    window.__cacheDaySepTops = () => {
      try { const b = $('#chat-msgs', root); if (b && cacheDaySepTops(b)) updateDaySep(b); } catch(e){}
    };
    const updateDaySep = (box) => {
      try {
        /* Закреплённая плашка может переехать (свернули/развернули окно,
           появилась/исчезла): каждый раз берём её низ как ориентир для даты. */
        const pinBar = root.querySelector('.pinned-msg-bar');
        if (pinBar && !pinBar.hidden){
          const pr = pinBar.getBoundingClientRect(), br = box.getBoundingClientRect();
          /* Sticky отсчитывается от контентной части: верхний паддинг ленты
             (66px) уже сдвигает дату, поэтому из смещения его вычитаем. */
          const padTop = parseFloat(getComputedStyle(box).paddingTop) || 0;
          box.style.setProperty('--pin-off', Math.max(0, Math.round(pr.bottom - br.top - padTop) + 6) + 'px');
        } else if (pinBar){
          box.style.setProperty('--pin-off', '0px');
        }
        const seps = Array.from(box.querySelectorAll('.day-sep'));
        let pinned = null;
        /* Перед замером снимаем sticky-класс: у залипшей даты offsetTop уже
           смещён к верху, и дата «подтверждала» бы своё залипание сама.
           После расчёта класс вернём — в том же кадре, без мигания. */
        seps.forEach(d => d.classList.remove('on-scroll'));
        /* Залипает ПОСЛЕДНЯЯ дата, чей верх уже достиг/прошёл верхнюю грань
           полосы (relTop < 8), но следующая за ней ещё не дошла (иначе
           записались бы две подряд). В начале ленты ни одна не дошла —
           липнет первая (она и есть «текущий день» сверху). */
        const boxTop = box.getBoundingClientRect().top;
        /* Порог = реальный top залипания: в zen дата встаёт под плашкой названия
           чата (вплотную, ~6px от верха контента ленты), в обычном режиме —
           у верха полосы (8px). Фиксированные 8px в zen «отклеивали» уже
           прилипшую дату, и она мигала/накладывалась. */
        /* «Естественная» позиция даты = padding-top ленты + offsetTop.
           offsetTop не зависит от sticky-смещения и скролла, поэтому закрепление
           работает сразу после перезагрузки (кэш rect-ов там ещё не готов). */
        const padTop = parseFloat(getComputedStyle(box).paddingTop) || 0;
        const off = padTop; /* порог = верх контента под шапкой */
        const passed = d => ((d.offsetTop || 0) - box.scrollTop) <= off + 1;
        for (const d of seps) {
          if (passed(d)) pinned = d;
        }
        seps.forEach(d => d.classList.toggle('on-scroll', d === pinned));
        /* Пока идёт скролл — залипшая дата яркая; после остановки через
           ~2с бездействия плавно рассеивается (.dim), при возобновлении
           скролла снова проявляется. Даты в потоке не трогаем. */
        const idle = box.__daySepIdleTimer;
        if (idle) clearTimeout(idle);
        seps.forEach(d=>{ if (d !== pinned) return; d.classList.remove('dim'); });
        /* Если дата перестала быть залипшей (ушла вверх), следов dim не
           остаётся — снимаем со всех, кроме той, что сейчас липнет. */
        seps.forEach(d=>{ if (d !== pinned) d.classList.remove('dim'); });
        box.__daySepIdleTimer = setTimeout(()=>{
          try {
            if (!box.isConnected) return;
            /* Плашка дат открыта по клику — дату не рассеиваем, чтобы по ней
               можно было кликнуть повторно, пока список открыт. */
            if (box.__daySepPinned) return;
            const p = box.querySelector('.day-sep.on-scroll');
            if (p) p.classList.add('dim');
          } catch(e){}
        }, 2000);
      } catch(e){}
    };
    let lastRenderedChat = null;
    const renderChat = ()=>{
      const c = S.chats.find(x=>x.id===curChat);
      if (!c) return;
      /* Запомнить скролл ПРЕДЫДУЩЕГО чата (если переключаемся) — он сохранится
         и восстановится при возврате. */
      if (chatRenderedChatId && chatRenderedChatId !== c.id){
        const curBox = document.querySelector('#chat-msgs');
        if (curBox) chatScrollMap[chatRenderedChatId] = { scrollTop: curBox.scrollTop, scrollHeight: curBox.scrollHeight };
      }
      const msgs = noDemo(S.messages.filter(m=>m.chat_id===c.id)).sort((a,b)=>a.created_at-b.created_at);
      /* Снимок «что уже было на экране»: новые сообщения анимируем появлением,
         при первом открытии чата (prevRenderIds === null) — не анимируем вовсе. */
      const prevRenderIds = (chatRenderedChatId === c.id) ? chatRenderedIds : null;
      chatRenderedChatId = c.id;
      chatRenderedIds = new Set(msgs.map(m=>m.id));

      /* Отметки прочтения: сообщения, видимые мной (не мои), помечаются прочитанными.
         Делаем один проход и сохраняем, только если что-то изменилось. */
      {
        let dirty = false;
        msgs.forEach(mm=>{
          if (mm.user_id !== u.id){
            if (!mm.readBy) mm.readBy = [];
            else if (!Array.isArray(mm.readBy)) mm.readBy = [];
            if (!mm.readBy.includes(u.id)){ mm.readBy.push(u.id); dirty = true; }
          }
        });
        if (dirty) { try { saveState(); } catch(e){} }
      }
      /* Системные строки-действия, как в Telegram: «X закрепил сообщение» */
      const pushChatAction = (txt)=>{ S.messages.push({ id:uid(), chat_id:c.id, user_id:null, type:'system', text:txt, created_at:Date.now() }); saveState(); };
      const canModerate = isStaff(u.role);
      /* «Не работаю» = невидимка: статус в чатах не показываем */
      const ghost = !!(u.ext && u.ext.workStatus === 'not_working');

      let lastDay = '';
      /* Порог «короткого времени» для группировки (как в ТГ): сообщения одного
         автора идут в одну группу, только если между ними < 8 минут. */
      const GROUP_MS = 8 * 60 * 1000;
      /* Группы сообщений одного автора подряд: у группы один аватар, снизу.
         Аватар sticky — при скролле прилипает к низу области сообщений. */
      const blocks = msgs.map((m, mi) => {
        const day = new Date(m.created_at).toDateString();
        if (m.type === 'system'){
          return { userId:null, own:false, sys:true, daySep:'', html:`<div class="msg-system" data-msg="${m.id}"><span>${esc(m.text)}</span></div>` };
        }
        /* Кнопка-дата: клик скроллит к первому сообщению этого дня */
        const daySep = day !== lastDay ? `<div class="day-sep" data-ds="${m.id}"><span role="button" tabindex="0" title="К первому сообщению этого дня">${new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long'}).format(m.created_at)}</span></div>` : '';
        lastDay = day;
        const own = m.user_id === u.id;
        const author = userById(m.user_id);
        let whoColor = '';
        if (!own && author){
          const AV_COLORS = ['#7a95c4','#c4907a','#8fb0a0','#c4a57a','#9a8fc0','#b08fb0','#7ab0b0','#c0a08a'];
          let hue = 0; const n = (author.full_name||'').trim();
          for (let i = 0; i < n.length; i++) hue = (hue * 31 + n.charCodeAt(i)) >>> 0;
          whoColor = AV_COLORS[hue % AV_COLORS.length];
        }
        const repSrc = m.reply_to ? S.messages.find(x=>x.id===m.reply_to) : null;
        const repAuthor = repSrc ? userById(repSrc.user_id) : null;
        const quoteHtml = repSrc ? `<div class="msg__quote" data-quote="${repSrc.id}"><b>${esc(repAuthor?repAuthor.full_name:'—')}</b><span>${esc((m.reply_text || repSrc.text || '').slice(0,90))}</span></div>` : '';
        const fwdAuthor = m.forwarded_from ? userById(m.forwarded_from.user_id) : null;
        const fwdHtml = m.forwarded_from ? `<div class="msg__fwd">${icon('send','ico-sm')} Переслано${fwdAuthor?' от '+esc(fwdAuthor.full_name):''}</div>` : '';
        /* Ответы на это сообщение: стрелка со счётчиком, как в ТГ */
        const repliesN = msgs.reduce((acc,x)=>acc + (x.reply_to === m.id ? 1 : 0), 0);
        const repliesBtn = repliesN ? `<button class="msg__replies" data-replies="${m.id}" title="Посмотреть ответы">${icon('chev-r','ico-sm')}<span>${repliesN}</span></button>` : '';
        /* Язычок — только у последнего сообщения группы (правило 8 минут) */
        const nxm = msgs[mi + 1];
        const isTail = !(nxm && nxm.type !== 'system' && nxm.user_id === m.user_id
          && new Date(nxm.created_at).toDateString() === day
          && (nxm.created_at - m.created_at) < GROUP_MS);
        /* Порядок пилюль — как в ТГ: чем больше поставили, тем левее.
           Равные количества держат порядок первого появления, чтобы
           плашки не перескакивали местами на каждом клике. */
        const reactions = m.reactions ? Object.entries(m.reactions)
          .filter(([,us])=>us.length)
          .sort((a,b)=> (b[1].length - a[1].length))
          .map(([em,us])=>{
          return `<button class="react-pill ${us.includes(u.id)?'on':''}" data-react="${m.id}|${em}" title="Реакция ${em}">${em}<span class="react-face${us.length>3?' react-face--num':''}">${reactionFaceHtml(us, em)}</span></button>`;
        }).join('') : '';
        /* Опрос ищем по poll_id самого сообщения: раньше брался первый опрос чата,
           и все опросы в переписке показывали варианты самого первого. */
        const msgPoll = m.poll_id ? S.polls.find(pp=>pp.id===m.poll_id) : null;
        const pollHtml = msgPoll ? pollHTML(msgPoll, u) : '';
        /* Карточки-артефакты: контакт и заказ (как в ТГ) */
        const isArtifact = (m.type === 'contact' || m.type === 'order' || m.type === 'voice');
        const artifactHtml = m.type === 'contact'
          ? (()=>{
              const p2 = userById(m.contact_id);
              const masked = u.role === 'client' ? (p2 && ['client','executor'].includes(p2.role))
                : (u.role === 'executor' && p2 && p2.role === 'client');
              if (masked) return `<span class="msg__artifact msg__artifact--masked"><span class="msg__artifact-ico">${icon('eye-off','ico-sm')}</span><span class="msg__artifact-txt"><b>XXXX</b><span class="small muted">контакт скрыт</span></span></span>`;
              return `<button type="button" class="msg__artifact" data-contact="${esc(m.contact_id||'')}"><span class="avatar avatar--sm avatar--grad" style="${avatarGrad(p2?p2.full_name:'—')}">${initials(p2?p2.full_name:'—')}</span><span class="msg__artifact-txt"><b>${esc(p2?p2.full_name:'—')}</b><span class="small muted">${esc(p2?(ROLE_LABEL[p2.role]||''):'')}</span></span></button>`;
            })()
          : m.type === 'order'
          ? (()=>{
              const o = S.orders.find(x=>x.order_id===m.order_ref) || S.orders.find(x=>x.id===m.order_ref);
              if (!orderVisible(o)) return `<span class="msg__artifact msg__artifact--masked"><span class="msg__artifact-ico">${icon('eye-off','ico-sm')}</span><span class="msg__artifact-txt"><b>XXXX</b><span class="small muted">заказ скрыт</span></span></span>`;
              return `<button type="button" class="msg__artifact" data-order-ref="${esc(m.order_ref||'')}"><span class="msg__artifact-ico">${icon('orders')}</span><span class="msg__artifact-txt"><b>${esc(m.order_ref||'—')}</b><span class="small muted">${esc((clientById(o&&o.client_id)||{}).full_name||'')}${o && !(u && u.role==='executor')?' · '+fmtMoney(o.total):''}</span></span></button>`;
            })()
          : '';
        /* Длинные сообщения обрезаем (как в WhatsApp): превью + «Показать ещё» */
        const LONG_CUT = 340;
        const isLong = (m.text||'').length > LONG_CUT;
        let txtRender;
        if (isLong){
          txtRender = `<span class="txt-c">${esc(m.text.slice(0, LONG_CUT))}…</span>` +
            `<button type="button" class="msg__more" data-mid="${m.id}" title="Раскрыть сообщение">Показать ещё (${m.text.length - LONG_CUT})</button>`;
        } else {
          txtRender = renderMentions(m.text);
        }
        /* Вложения: фото, файл, голосовое */
        const fileHtml = m.file ? (m.type === 'image'
          ? `<img class="msg__img" src="${esc(m.file.dataUrl||'')}" alt="${esc(m.file.name||'изображение')}" loading="lazy">`
          : m.type === 'voice'
            ? voiceHtml(m)
            : m.type === 'video'
              ? `<video class="msg__video" src="${esc(m.file.dataUrl||'')}" controls preload="metadata" playsinline></video>`
              : m.type === 'audio'
                ? `<audio class="msg__audio" src="${esc(m.file.dataUrl||'')}" controls preload="metadata"></audio>`
                : `<a class="msg__file" href="${esc(m.file.dataUrl||'')}" download="${esc(m.file.name||'файл')}">${icon('clip','ico-sm')}<span>${esc(m.file.name||'файл')}</span></a>`) : '';
        /* Время с галочками, счётчиком ответов и пометкой «изменено».
           Без реакций и вложений его можно пустить прямо в строку с текстом
           (float справа): короткое сообщение остаётся одной строкой, длинное
           получает время у правого края последней строки. Отдельная нижняя
           строка нужна только реакциям — они и меняют высоту пузыря. */
        const timeInner = `${repliesBtn}${m.edited?`<span class="msg__edited" title="${esc('Изменено ' + fmtDT(m.editedAt||m.created_at))}">изменено</span>`:''}${fmtTime(m.created_at)}${own?`<span class="ticks" title="${(m.readBy||[]).length?('Прочитано'):'Доставлено, ещё не прочитано'}"><span class="ticks__ic ${(m.readBy||[]).length>0?'on':''}">${(m.readBy||[]).length>0?icon('checks','ico-sm'):icon('check','ico-sm')}</span></span>`:''}`;
        /* Мета (реакции и время) живёт в конце текста: пока группа влезает,
           она стоит на последней строке; не влезла — переносится целиком. */
        const txtOnly = !fileHtml && !artifactHtml && !pollHtml;
        /* Без реакций время стоит прямо в строке текста (float справа).
           С реакциями они уходят отдельной строкой под текстом: пилюли
           всегда у левого края пузыря, время — справа на той же строке;
           не хватило места — мета переносится вместе с ними. */
        const timeHtml = `<span class="time time--in">${timeInner}</span>`;
        const metaInline = reactions ? '' : `<span class="msg__meta">${timeHtml}</span>`;
        const metaRow = reactions ? `<div class="msg__meta-row"><div class="msg__reactions">${reactions}</div>${timeHtml}</div>` : '';
        return {
          userId: m.user_id, own, daySep, created_at: m.created_at,
          html: `<div class="msg ${own?'msg--own':''}${isTail ? ' msg--tail' : ''}${chatSel.set.has(m.id) ? ' msg--sel' : ''}" data-msg="${m.id}">
            <button type="button" class="msg-quick" data-quick="${m.id}" title="Поставить 👍" aria-label="Поставить 👍">👍</button>
            <div class="msg__bubble">
              ${own?'':`<div class="who" data-av-uid="${esc(m.user_id||'')}" title="Открыть профиль" style="cursor:pointer;${whoColor?`color:${whoColor};`:''}"><span class="who__name">${esc(author.full_name)}</span>${isStaff(author.role)?`<span class="role-mark role-mark--${author.role}" title="${esc(ROLE_LABEL[author.role])}">${icon('shield','ico-sm')}</span>`:''}${c.owner_id===m.user_id?'<span class="chat-role-tag chat-role-tag--owner">владелец</span>':''}${canModerate&&ghost?' <span class="ghost-mode-note">'+icon('eye-off','ico-sm')+' невидимка</span>':''}</div>`}
              ${fwdHtml}
              ${quoteHtml}
              <div class="txt">${m.pinned?`<span class="msg__pin-ico" title="Закреплено">${icon('pin','ico-sm')}</span>`:''}${m.type==='poll'?`<span class="msg__poll-ico">${icon('poll','ico-sm')}</span>`:''}${isArtifact ? '' : txtRender}${txtOnly?metaInline:''}</div>
              ${txtOnly?metaRow:''}
              ${fileHtml}
              ${artifactHtml}
              ${pollHtml}
              ${txtOnly?'':`<div class="msg__foot">${reactions?`<div class="msg__reactions">${reactions}</div>`:''}${timeHtml}</div>`}
            </div>
          </div>`
        };
      });
      /* Порог "короткого времени" для группировки (логика ТГ): сообщения
         одного автора идут в одну группу, только если между ними < 8 минут.
         За пределами порога — новая группа (обособленно, с отступом). */
      const groups = [];
      blocks.forEach(b => {
        const last = groups[groups.length - 1];
        const same = last && !b.daySep && !b.sys && !last.sys
          && last.userId === b.userId && last.own === b.own
          && (b.created_at - (last.lastT || 0)) < GROUP_MS;
        if (same){ last.items.push(b.html); last.lastT = b.created_at; }
        else groups.push({ userId: b.userId, own: b.own, sys: b.sys, daySep: b.daySep, items: [b.html], lastT: b.created_at });
      });
      const msgsHtml = groups.map(g => {
        const author = userById(g.userId);
        let av = g.own ? '' : avatarHTML(author, 'avatar--sm');
        /* Тултип статуса и якорь профиля на аватаре автора */
        if (!g.own) av = av.replace('<span class="avatar',
          `<span data-av-uid="${esc(g.userId)}" title="${esc(userOnlineTitle(g.userId, msgs))}" class="avatar`);
        if (g.sys) return `${g.daySep || ''}${g.items.join('')}`;
        return `${g.daySep || ''}<div class="msg-group ${g.own?'msg-group--own':''}">${av}<div class="msg-group__col">${g.items.join('')}</div></div>`;
      }).join('');

const cm = root.querySelector('.chat-main');
      /* Скролл ленты чата: запоминаем его при каждом рендере (переключение
         вкладок меню / чатов) и восстанавливаем позже. При первом открытии
         чата без истории скролла — по умолчанию в самый низ (последнее сообщение). */
      const mem = chatScrollMap[c.id];
      let savedScroll = mem ? mem.scrollTop : 0, savedScrollHeight = mem ? mem.scrollHeight : 0;
      /* Плашки ответа/редактирования: запоминаем, была ли плашка на экране до
         перерисовки, чтобы анимировать только первое появление и плавное
         исчезновение, а не каждый рендер. */
      const sameChatBefore = lastRenderedChat === c.id;
      const oldReplyBar = sameChatBefore ? root.querySelector('.chat-main #chat-reply') : null;
      const oldEditBar = sameChatBefore ? root.querySelector('.chat-main #chat-edit') : null;
      const replyBarSrc = (chatReplyTo && chatReplyTo.chat_id === c.id) ? chatReplyTo : null;
      const editBarSrc = (chatEditMsg && chatEditMsg.chat_id === c.id) ? chatEditMsg : null;
      const replyBarIn = !!replyBarSrc && (!oldReplyBar || Date.now() < chatBarAnimUntil.reply);
      const editBarIn = !!editBarSrc && (!oldEditBar || Date.now() < chatBarAnimUntil.edit);
      if (replyBarSrc && !oldReplyBar) chatBarAnimUntil.reply = Date.now() + 420;
      if (editBarSrc && !oldEditBar) chatBarAnimUntil.edit = Date.now() + 420;
      const replySrc = (chatReplyTo && chatReplyTo.chat_id === c.id) ? chatReplyTo : null;
      const replyAuthor = replySrc ? userById(replySrc.user_id) : null;
      const replyPrev = replySrc ? `<div class="chat-reply${replyBarIn ? ' chat-reply--in' : ''}" id="chat-reply">
          <span class="chat-reply__bar"></span>
          <div class="chat-reply__txt"><b>${esc(replyAuthor?replyAuthor.full_name:'—')}</b><span class="${replySrc.replyText?'chat-reply__quote':''}">${esc((replySrc.replyText || replySrc.text || '').slice(0,110))}</span></div>
          <button class="iconbtn" id="chat-reply-x" title="Отменить ответ">${icon('x')}</button>
        </div>` : '';
      const editSrc = (chatEditMsg && chatEditMsg.chat_id === c.id) ? chatEditMsg : null;
      const selPrev = (chatSel.mode && c.id === curChat) ? `<div class="chat-sel" id="chat-sel">
          <b>Выбрано: <span id="chat-sel-n">${chatSel.set.size}</span></b>
          <span class="spacer"></span>
          <button class="btn btn--ghost btn--sm" id="chat-sel-fwd">${icon('send','ico-sm')} Переслать</button>
          <button class="btn btn--ghost btn--sm btn--danger" id="chat-sel-del">${icon('trash','ico-sm')} Удалить</button>
          <button class="iconbtn" id="chat-sel-x" title="Снять выделение">${icon('x','ico-sm')}</button>
        </div>` : '';
      const editPrev = editSrc ? `<div class="chat-edit${editBarIn ? ' chat-reply--in' : ''}" id="chat-edit" title="Нажмите, чтобы перейти к сообщению">
          <span class="chat-reply__bar chat-edit__bar"></span>
          <div class="chat-reply__txt"><b>Редактирование</b><span>${esc((editSrc.text||'').slice(0,110))}</span></div>
          <button class="iconbtn" id="chat-edit-x" title="Отменить редактирование">${icon('x')}</button>
        </div>` : '';
      /* Сохраняем фокус и позицию курсора ДО пересоздания DOM: после отправки
         сообщения (renderChat пересоздаёт #chat-t) поле ввода не должно
         терять фокус — курсор продолжает стоять в текстовой области. */
      const prevFocus = document.activeElement;
      const prevFocusWasInput = !!(prevFocus && (prevFocus.id==='chat-t' || prevFocus.tagName==='TEXTAREA'));
      const prevSel = prevFocusWasInput && prevFocus.setSelectionRange
        ? [prevFocus.selectionStart, prevFocus.selectionEnd] : null;
      root.querySelector('.chat-main').innerHTML = `
        <div class="chat-head">
          <button class="iconbtn" id="chat-back" style="display:none">${icon('chev-l')}</button>
          <span class="chat-head__av chat-head__av--lv">${avatarHTML({ full_name:c.name, avatar:c.avatar, is_online:true }, '')}</span>
          <div class="chat-head__meta"><b>${esc(c.name)}</b><span id="chat-head-sub">${esc(c.description||'')}</span></div>
          <span class="spacer"></span>
          ${ghost?'<span class="ghost-mode-note">'+icon('eye-off','ico-sm')+' режим невидимки</span>':''}
          <button class="iconbtn sound-toggle ${c.soundOff?'is-off':''}" id="chat-sound" title="${c.soundOff?'Включить звук новых сообщений':'Выключить звук новых сообщений'}" aria-label="Звук новых сообщений">${icon('bell')}${EYE_SLASH}</button>
          <button class="iconbtn" id="chat-more">${icon('more')}</button>
        </div>
<div class="pinned-msg-bar" id="chat-pinned" hidden></div>
        <div class="chat-msgs" id="chat-msgs">${msgsHtml || '<div class="empty">'+icon('chats')+'<span>Сообщений ещё нет — напишите первым</span></div>'}</div>
        ${replyPrev}
        ${editPrev}
        ${selPrev}
        <div class="chat-input">
          <input type="file" id="chat-file" hidden accept="image/*,video/*,audio/*,.gif,.webp,.pdf,.doc,.docx,.xls,.xlsx,.txt,.zip">
          <button class="iconbtn" id="btn-attach" title="Прикрепить файл">${icon('clip')}</button>
          <textarea id="chat-t" rows="1" placeholder="Сообщение…">${editSrc?esc(editSrc.text||''):''}</textarea>
          <div class="chat-emoji-hints" id="chat-emoji-hints" aria-hidden="true"></div>
          <div class="chat-hash-hints" id="chat-hash-hints" aria-hidden="true"></div>
          <button class="iconbtn" id="btn-emoji" title="Стикеры и эмодзи">${icon('sticker')}</button>
          <button class="btn btn--primary btn--icon chat-send-toggle" id="btn-send" aria-label="Отправить" title="Отправить">
            <span class="chat-send-ic" id="send-ic-mic" title="Голосовое сообщение">${icon('mic')}</span>
            <span class="chat-send-ic chat-send-ic--plane" id="send-ic-plane" title="Отправить">${icon('send')}</span>
          </button>
        </div>`;
      /* Закрытую плашку не выдёргиваем мгновенно: возвращаем её новым слоем и
         гасим тем же движением, что и появление. */
      (() => {
        const cm2 = root.querySelector('.chat-main');
        if (!cm2) return;
        [['#chat-reply', oldReplyBar], ['#chat-edit', oldEditBar]].forEach(([sel, old]) => {
          if (!old || cm2.querySelector(sel)) return;
          old.removeAttribute('id');
          old.classList.remove('chat-reply--in');
          old.classList.add('chat-reply--ghost');
          cm2.appendChild(old);
          requestAnimationFrame(() => old.classList.add('chat-reply--out'));
          setTimeout(() => old.remove(), 280);
        });
      })();
      const box = $('#chat-msgs', root);
      if (box){ layoutMessageMeta(box, false); scheduleBalanceReactions(); }
      const hideUntilReady = box && lastRenderedChat !== c.id;
      if (box) lastRenderedChat = c.id;
      if (hideUntilReady) box.style.visibility = 'hidden';
      if (box){
        /* Уже виденный чат/переключение вкладки: восстанавливаем запомненный скролл.
           Совсем новый чат (без истории скролла) — показываем низ (последнее сообщение).
           Применяем после раскладки (rAF), чтобы scrollHeight был уже актуален. */
        const isNewChat = !(mem && mem.scrollHeight > 0);
        const scrollToBottom = () => {
          if (!box.isConnected || box.scrollHeight <= 0) return;
          box.scrollTop = box.scrollHeight;
          chatScrollMap[c.id] = { scrollTop: box.scrollTop, scrollHeight: box.scrollHeight };
        };
        /* Целевая позиция ленты: низ, если читали у низа, иначе — сохранённая. */
        const initialTarget = () => {
          if (mem && mem.scrollHeight > 0){
            const ch = box.clientHeight || 0;
            return (savedScroll + ch >= mem.scrollHeight - 60) ? box.scrollHeight : savedScroll;
          }
          return box.scrollHeight; /* первый показ — в самый низ */
        };
        /* СРАЗУ, в том же кадре, до первой отрисовки. Раньше позиция ставилась
           только в двойном rAF — первый кадр показывал НАЧАЛО ленты, и при
           переключении чатов было лёгкое мерцание «верха». Чтение clientHeight/
           scrollHeight форсирует раскладку, поэтому позиция уже верна к paint. */
        if (box.scrollHeight > 0){
          box.scrollTop = initialTarget();
          chatScrollMap[c.id] = { scrollTop: box.scrollTop, scrollHeight: box.scrollHeight };
        }
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (!box.isConnected || box.scrollHeight <= 0) return;
          /* После перезагрузки шапка чата может быть ещё не измерена — верхний
             паддинг встал бы 8px вместо 63px, и дата не закреплялась. */
          try { syncChatPads(); } catch(e){}
          try { fitMsgTails(box); } catch(e){}
          try { fitInlineTails(box); } catch(e){}
          box.scrollTop = initialTarget();
          chatScrollMap[c.id] = { scrollTop: box.scrollTop, scrollHeight: box.scrollHeight };
          if (hideUntilReady) box.style.visibility = '';
          /* Раскладка готова — снимаем корректные «естественные» позиции дат. */
          try { if (cacheDaySepTops(box)) updateDaySep(box); } catch(e){}
          /* Ещё раз после анимации окна и подгрузки шрифтов: размеры шапки
             стабилизируются позже первого кадра. */
          [120, 480].forEach(delay => setTimeout(() => {
            requestAnimationFrame(() => {
              if (!box.isConnected) return;
              try { syncChatPads(); } catch(e){}
              try { fitMsgTails(box); } catch(e){}
          try { fitInlineTails(box); } catch(e){}
            });
          }, delay));
          /* Новый чат: лента продолжает расти (контент догружается, окно только
             открылось и ещё анимируется, syncChatPads ставит нижний паддинг позже).
             Одиночной установки scrollTop не хватает — последнее сообщение
             остаётся под плашкой ввода после открытия чата после reload.
             Дожимаем до низа ещё раз ПОСЛЕ стабилизации раскладки: сразу (90мс)
             и после анимации появления окна (420мс). */
          if (isNewChat){
            [90, 420].forEach(delay => setTimeout(() => {
              requestAnimationFrame(() => {
                if (!box.isConnected) return;
                if (box.scrollTop + box.clientHeight >= box.scrollHeight - 40) scrollToBottom();
              });
            }, delay));
          }
        }));
        if (hideUntilReady) setTimeout(()=>{ try { if (box.isConnected) box.style.visibility = ''; } catch(e){} }, 450);
        cacheDaySepTops(box);
        box.addEventListener('scroll', () => {
          chatScrollMap[c.id] = { scrollTop: box.scrollTop, scrollHeight: box.scrollHeight };
        }, { passive:true });
      }
      /* Новые сообщения (которых не было в прошлом рендере этого чата) въезжают
         плавно; остальная лента остаётся неподвижной. */
      if (box && prevRenderIds){
        box.querySelectorAll('[data-msg]').forEach(el => {
          if (!prevRenderIds.has(el.dataset.msg)) el.classList.add('msg--in');
        });
      }
      try { bindVoicePlayers(root); } catch(e){}
      /* Свайп-ответ (мобильный жест, как в ТГ): чужое сообщение — вправо,
         своё — влево. Срабатывает при горизонтальном сдвиге > 60px. */
      if (box){
        let sx = 0, sy = 0, cur = null, tracking = false;
        box.addEventListener('pointerdown', e=>{
          if (e.pointerType !== 'touch') return;
          const el = e.target.closest('.msg');
          if (!el) return;
          sx = e.clientX; sy = e.clientY; cur = el; tracking = true;
        });
        box.addEventListener('pointermove', e=>{
          if (!tracking || !cur) return;
          const dx = e.clientX - sx, dy = e.clientY - sy;
          if (Math.abs(dx) < 8) return;
          if (Math.abs(dy) > Math.abs(dx)){ tracking = false; cur.style.transform = ''; return; }
          cur.style.transform = 'translateX(' + Math.max(-90, Math.min(90, dx * 0.6)) + 'px)';
        });
        box.addEventListener('pointerup', e=>{
          if (!tracking || !cur){ tracking = false; return; }
          const dx = e.clientX - sx, dy = e.clientY - sy;
          const mm = S.messages.find(x=>x.id === cur.dataset.msg);
          const own = mm && mm.user_id === u.id;
          cur.style.transform = '';
          tracking = false;
          if (mm && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && (own ? dx < 0 : dx > 0)){
            chatReplyTo = mm; delete chatReplyTo.replyText; renderChat();
            const tt = $('#chat-t', root); if (tt) tt.focus();
          }
          cur = null;
        });
        box.addEventListener('pointercancel', ()=>{ tracking = false; if (cur) cur.style.transform = ''; cur = null; });
      }
      /* Панель «Закреплено» в шапке чата (как в ТГ) */
      /* Закреплено может быть несколько: показываем последнее, остальные — в
         списке. Закрепления с истёкшим сроком снимаем на лету. */
      const nowPin = Date.now();
      msgs.forEach(mm => { if (mm.pinned && mm.pinned_until && mm.pinned_until <= nowPin){ mm.pinned = false; mm.pinned_until = null; } });
      /* Дата закреплённого сообщения: короткий формат под текстом. */
      const pinDate = ts => {
        const d = new Date(Number(ts) || Date.now());
        return d.toLocaleDateString('ru-RU', { day:'2-digit', month:'short' }) + ', ' +
          d.toLocaleTimeString('ru-RU', { hour:'2-digit', minute:'2-digit' });
      };
      /* Листаем от нижнего к верхнему: сначала сообщение ниже в ленте (новее),
         затем — выше (старее), как список закреплённых в ТГ. */
      const pinnedList = msgs.filter(mm => mm.pinned)
        .sort((a,b) => (b.created_at||0) - (a.created_at||0));
      const pinnedMsg = pinnedList[0] || null;
      const pbar = $('#chat-pinned', root);
      if (pbar){
        if (pinnedMsg){
          const pa = userById(pinnedMsg.user_id);
          pbar.hidden = false;
          pbar.innerHTML = `<span class="pinned-msg-bar__ico">${icon('pin','ico-sm')}</span>
            <span class="pinned-msg-bar__body"><b>${esc(pa?pa.full_name:'')}</b><span>${esc((pinnedMsg.text||'').slice(0,80))}</span></span>
            ${pinnedList.length > 1 ? `<span class="pinned-msg-bar__cnt">${pinnedList.length}</span>` : ''}
            <button class="iconbtn" id="chat-pinned-x" aria-label="Открепить">${icon('x','ico-sm')}</button>`;
          /* Плашка закреплённого занимает верх: дата должна липнуть ниже неё. */
          if (box){
            /* Смещение считаем от верха ленты, а не от высоты плашки: плашка
               висит на 62px ниже шапки, поэтому одна её высота неверна и
               закрывала первое сообщение и верхнюю дату. */
            const pr = pbar.getBoundingClientRect(), br = box.getBoundingClientRect();
            /* Дата липнет ровно к низу плашки: собственный отступ 4px у
               разделителя и даёт тот самый «естественный» зазор. Раньше
               здесь прибавлялось ещё 8px, и дата висела заметно ниже. */
            box.style.setProperty('--pin-off', Math.max(0, Math.round(pr.bottom - br.top)) + 'px');
          }
          if (window.__pinnedShownId !== pinnedMsg.id){
            window.__pinnedShownId = pinnedMsg.id;
            window.__pinCycle = 0;
            pbar.classList.add('pin-in');
            setTimeout(()=>{ try { pbar.classList.remove('pin-in'); } catch(e){} }, 220);
          }
          const px = pbar.querySelector('#chat-pinned-x');
          if (px) px.onclick = ()=>{
            pinnedMsg.pinned = false; pinnedMsg.pinned_until = null; saveState();
            pbar.classList.add('closing');
            setTimeout(()=>{ try { renderChat(); } catch(e){} }, 160);
          };
          /* Клик по плашке — список ВСЕХ закреплённых, как в ТГ */
          pbar.style.cursor = 'pointer';
          /* Левый клик — листаем закреплённые по одному; правый — список. */
          pbar.onclick = (ev)=>{
            if (ev.target.closest('#chat-pinned-x')) return;
            if (!pinnedList.length) return;
            /* Первый клик показывает СЛЕДУЮЩЕЕ закреплённое, а не то же. */
            const idx = ((window.__pinCycle || 0) + (pinnedList.length > 1 ? 1 : 0)) % pinnedList.length;
            const mm = pinnedList[idx];
            const t = box && box.querySelector('.msg[data-msg="' + mm.id + '"]');
            if (t){
              t.scrollIntoView({ block:'center', behavior:'smooth' });
              t.classList.add('msg--flash');
              setTimeout(()=>{ try { t.classList.remove('msg--flash'); } catch(e){} }, 1300);
            }
            /* Плашка показывает то закреплённое, к которому пролистали. */
            const bodyEl2 = pbar.querySelector('.pinned-msg-bar__body');
            if (bodyEl2){
              const pa2 = userById(mm.user_id);
              bodyEl2.innerHTML = `<b>${esc(pa2?pa2.full_name:'')}</b><span>${esc((mm.text||'').slice(0,80))}</span>`;
            }
            window.__pinCycle = idx;
            /* Пока идёт плавная прокрутка к выбранному закреплённому,
               плашка не должна перебиваться авто-обновлением по скроллу. */
            window.__pinManualUntil = Date.now() + 900;
          };
          pbar.oncontextmenu = (ev)=>{
            ev.preventDefault();
            if (ev.target.closest('#chat-pinned-x')) return;
            if (typeof showDropdown !== 'function') return;
            if (!pinnedList.length) return;
            const goTo = mm => { const t = box && box.querySelector('.msg[data-msg="' + mm.id + '"]');
              if (t){ t.scrollIntoView({ block:'center', behavior:'smooth' }); t.classList.add('msg--flash'); setTimeout(()=>t.classList.remove('msg--flash'), 1300); } };
            const unpin = mm => { mm.pinned = false; mm.pinned_until = null; saveState(); renderChat(); };
            showDropdown(pbar, [
              ...pinnedList.map(mm => { const aa = userById(mm.user_id);
                return { label: (aa ? aa.full_name + ': ' : '') + String(mm.text || '').slice(0, 60), icon:'pin', onClick:()=>goTo(mm) }; }),
              '-',
              ...pinnedList.map(mm => ({ label: 'Открепить: ' + String(mm.text || '').slice(0, 40), icon:'x', onClick:()=>unpin(mm) })),
              ...(pinnedList.length > 1 ? [{ label:'Открепить все', icon:'trash', danger:true, onClick:()=>{
                  msgs.forEach(mm => { mm.pinned = false; mm.pinned_until = null; });
                  saveState(); renderChat();
              } }] : [])
            ], {});
          };
          /* Шапка отражает то закреплённое, к которому прокрутили: берём
             ближайшее закреплённое выше видимой области. */
          window.__paintPinned = ()=>{
            if (window.__pinManualUntil && Date.now() < window.__pinManualUntil) return;
            const b = box; if (!b || !pinnedList.length) return;
            const bodyEl = document.querySelector('#chat-pinned .pinned-msg-bar__body');
            if (!bodyEl) return;
            /* Активное закреплённое — последнее, до которого долистали
               (верхняя граница не важна, важно, что оно уже в кадре). */
            const bTop = b.getBoundingClientRect().top;
            const yOf = el => el.getBoundingClientRect().top - bTop + b.scrollTop;
            /* Активное — последнее закреплённое, чей верх уже ушёл выше
               края ленты: при прокрутке плашка меняется вслед за ним. */
            const edge = b.scrollTop + 8;
            let best = null;
            pinnedList.forEach(mm => {
              const el = b.querySelector('.msg[data-msg="' + mm.id + '"]');
              if (!el) return;
              const y = yOf(el);
              if (y <= edge && (!best || y > best.y)) best = { mm, y };
            });
            if (!best){
              pinnedList.forEach(mm => {
                const el = b.querySelector('.msg[data-msg="' + mm.id + '"]');
                if (!el) return;
                const y = yOf(el);
                if (!best || y < best.y) best = { mm, y };
              });
            }
            const active = best ? best.mm : pinnedList[0];
            const pa = userById(active.user_id);
            bodyEl.innerHTML = `<b>${esc(pa?pa.full_name:'')}</b><span>${esc((active.text||'').slice(0,80))}</span>`;
          };
          if (box){
            /* Перевешиваем обработчик на актуальный контейнер: после
               перерисовки прежний узел уже не тот, что скроллится. */
            if (box.__pinHandler) box.removeEventListener('scroll', box.__pinHandler);
            box.__pinHandler = ()=>{ try { window.__paintPinned && window.__paintPinned(); } catch(e){} };
            box.addEventListener('scroll', box.__pinHandler, { passive:true });
          }
          try { window.__paintPinned(); } catch(e){}
        } else {
          pbar.hidden = true; pbar.innerHTML = '';
          if (box) box.style.setProperty('--pin-off', '0px');
        }
      }
      /* Клик по дате: если дата ещё НЕ залипла — плавный скролл к первому
         сообщению этого дня (и она залипнет у верха). Если дата уже
         залипла (стоит у верха) — повторный клик открывает список ВСЕХ
         дат чата, где есть сообщения, и можно перейти к любой (как в ТГ).
         DOM перечитываем на момент клика: чат пересоздаётся рендерами. */
      if (box){
        /* Даты берём из самих плашек: msgs может быть уже отфильтрован,
           и список оказывался пустым. */
        const allDayLabels = [...box.querySelectorAll('.day-sep[data-ds]')].map(sep => ({
          key: sep.textContent.trim(),
          firstId: sep.dataset.ds
        }));
        const dayLabel = key => key;
        const scrollToMsg = (mid)=>{
          const b2 = $('#chat-msgs', root);
          const t = b2 && b2.querySelector('.msg[data-msg="' + mid + '"]');
          if (!t || !b2 || !b2.scrollTo) return { moved:false };
          const top = Math.max(0, t.offsetTop - 34); /* запас под sticky-дату */
          const moved = Math.abs(b2.scrollTop - top) > 4;
          b2.scrollTo({ top, behavior: 'smooth' });
          return { moved };
        };
      }
      /* Сообщения идут от верхней плашки вниз: прижатие к низу при малом
         числе сообщений убрано (создавало пустоту под плашкой). */
      if (box) box.style.paddingTop = '';
      try { syncChatPads(); } catch(e){}
      try { if (widgetEl()) { renderWidget(); widgetEl().classList.add('pulse'); } } catch(e){}
      /* Применить сохранённый фон чата к контейнеру */
      applyChatBg(root.querySelector('.chat-main'));
      /* Кнопка «Вниз»: создаём ВСЕГДА (если в чате есть что прокручивать) и
         только прячем/показываем по факту прокрутки. Раньше она создавалась
         лишь когда при открытии пользователь был не у низа — и не появлялась,
         если он уходил вверх уже после открытия. */
      const oldDown = root.querySelector('.chat-msgs-down');
      if (oldDown) oldDown.remove();
      const downBtn = document.createElement('button');
      downBtn.className = 'chat-msgs-down';
      downBtn.innerHTML = icon('chev-d');
      downBtn.title = 'Вниз';
      downBtn.onclick = () => { const b = $('#chat-msgs', root); if (b) b.scrollTo({ top: b.scrollHeight, behavior: 'smooth' }); };
      downBtn.classList.add('is-hidden');
      /* Счётчик новых входящих (как в ТГ): растёт, пока пользователь не у низа */
      let newCount = 0;
      const newCountEl = document.createElement('span');
      newCountEl.className = 'chat-msgs-down__cnt';
      newCountEl.hidden = true;
      downBtn.appendChild(newCountEl);
      const bumpNew = ()=>{
        const b = $('#chat-msgs', root);
        const atBottom = !b || (b.scrollHeight - b.scrollTop - b.clientHeight) < 60;
        if (atBottom){ newCount = 0; newCountEl.hidden = true; return; }
        newCount++;
        newCountEl.textContent = newCount;
        newCountEl.hidden = false;
        /* Пинг: лёгкая пульсация бейджа */
        newCountEl.classList.remove('ping');
        void newCountEl.offsetWidth;
        newCountEl.classList.add('ping');
      };
      const resetNew = ()=>{
        newCount = 0; newCountEl.hidden = true;
      };
      downBtn.appendChild(newCountEl);
      downBtn.onclick = () => {
        const b = $('#chat-msgs', root);
        if (b) b.scrollTo({ top: b.scrollHeight, behavior: 'smooth' });
        resetNew();
      };
      downBtn.__bump = bumpNew;
      root.querySelector('.chat-main').appendChild(downBtn);
      /* Плавное появление/скрытие: класс .is-hidden вместо атрибута hidden.
         При показе сначала снимаем скрытие в начале кадра, чтобы браузер
         зафиксировал состояние opacity:0 и запустил transition. */
      let __downVisible = false, __downTimer = null;
      const setDownVisible = (show)=>{
        if (!!show === __downVisible) return;
        __downVisible = !!show;
        clearTimeout(__downTimer);
        if (!show){ downBtn.classList.add('is-hidden'); return; }
        downBtn.classList.add('is-hidden');
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
          if (!downBtn.isConnected || !__downVisible) return;
          downBtn.classList.remove('is-hidden');
        }));
      };
      downBtn.__setVisible = setDownVisible;
      const syncDown = () => {
        const b = $('#chat-msgs', root);
        if (!b || !downBtn.isConnected) return;
        setDownVisible((b.scrollHeight - b.scrollTop - b.clientHeight) >= 60);
        if ((b.scrollHeight - b.scrollTop - b.clientHeight) < 60) resetNew();
      };
      syncDown();
      /* Пересчитываем и при изменении размеров (zen, окна, ресайз) */
      if (window.__chatDownResize) window.removeEventListener('resize', window.__chatDownResize);
      window.__chatDownResize = syncDown;
      window.addEventListener('resize', () => { syncDown(); if (window.__cacheDaySepTops) window.__cacheDaySepTops(); });
      /* Память прокрутки чата (по ID чата) */
      box && box.addEventListener('scroll', () => {
        try { sessionStorage.setItem('chatScroll_' + c.id, String(box.scrollTop)); } catch(e){}
        const dd = root.querySelector('.chat-msgs-down');
        if (dd && typeof dd.__setVisible === 'function') dd.__setVisible(box.scrollHeight - box.scrollTop - box.clientHeight >= 60);
        else if (dd) dd.hidden = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
        /* Растворение у верхнего края: пока полоса прокручена (верхний край
           ушёл), класс fade-top даёт градиентную маску — сообщение тает,
           уходя под верхнюю плашку. (В zen плашка парит над полосой.) */
        box.classList.toggle('fade-top', box.scrollTop > 2);
        /* Плашки дат: дата в потоке видна, только пока «закреплена» сверху
           (стоит ровно у верхнего края полосы при прокрутке). Отлипла — гаснет. */
        updateDaySep(box);
      }, { passive:true });
      /* При открытии чата сразу гасим даты потока (видна лишь закреплённая). */
      setTimeout(() => { try { updateDaySep(box); } catch(e){} }, 0);
      (c.unread = c.unread||{})[u.id] = Date.now(); saveState();
      /* Открыли чат — пинг прочитан: сразу гасим «@» и счётчик в списке,
         не дожидаясь полной перерисовки страницы. */
      {
        const li = root.querySelector('.chat-item[data-ch="' + c.id + '"]');
        if (li) li.querySelectorAll('.chat-item__at, .chat-item__unread').forEach(n => n.remove());
      }

      /* Панель выражений (как у ТГ): вкладки «Смайлы» и «Опрос» */
      const EMOJI_SET = ['😀','😂','😍','👍','👏','🙌','🔥','❤️','😮','😢','🎉','☕','✅','⚠️','💡','🤝','🎧','📝','⏰','🚀','💯','🤔','😅','🫡'];
      /* Полный набор для реакций: не только 5-6 заготовленных, любые смайлы */
      const ALL_EMOJI = ['😀','😂','😍','👍','👏','🙌','🔥','❤️','😮','😢','🎉','☕','✅','⚠️','💡','🤝','🎧','📝','⏰','🚀','💯','🤔','😅','🫡','🥳','😎','🤗','😇','🙈','🙉','🎶','📢','💪','👀','✨','⭐️','🌸','🍀','🌈','⚡','🎯','📌','🧩','🎲','🏆','🍕','🍩','🎬','🎤','🎹','🎸','📚','☀️','🌙','⛅','❄️','🍽️','🛠️','💰','📈','🧠','🎓','👋'];
      const closeEmoji = () => { closeDropdown(); emojiOpen = false; };
      $('#btn-emoji', root).onclick = e=>{
        emojiOpen = !emojiOpen;
        if (!emojiOpen) return;
        hideEmojiHints();
        const dd = showDropdown(e.currentTarget, [], { force:true });
        if (!dd) return;
        dd.className = 'dd emoji-panel';
        /* Ширина — по сетке смайлов (8 колонок), без пустого запаса справа. */
        dd.style.width = 'min(300px, calc(100vw - 24px))';
        /* Жёсткий потолок высоты: при добавлении вариантов опроса панель
           растёт, а её край уезжал за нижнюю границу экрана */
        dd.style.maxHeight = 'min(560px, calc(100dvh - 24px))';
        const renderTabs = (tab) => {
          dd.innerHTML =
            `<div class="emoji-tabs"><button data-tab="emoji" class="${tab==='emoji'?'on':''}">${icon('smile','ico-sm')} Смайлы</button><button data-tab="poll" class="${tab==='poll'?'on':''}">${icon('poll','ico-sm')} Опрос</button><button data-tab="art" class="${tab==='art'?'on':''}">${icon('clip','ico-sm')} Артефакты</button></div>
             <div class="emoji-body">${tab==='emoji'
               ? `<div class="emoji-pop">${EMOJI_SET.map(em=>`<button type="button" data-em="${em}">${em}</button>`).join('')}</div>`
               : tab==='poll' ? `<div class="poll-quick">
                    <div class="field"><label>Вопрос</label><input class="input" id="pq-q" placeholder="О чём спросим?"></div>
                    <div id="pq-opts">
                      ${[1,2].map(n=>`<div class="field pq-opt"><label>Вариант ${n}</label><input class="input" placeholder="Вариант ${n}"></div>`).join('')}
                    </div>
                    <div class="row" style="margin-top:2px">
                      <label class="check"><input type="checkbox" id="pq-anon"><span class="box"><svg><use href="#i-check-c"/></svg></span><span class="small">Анонимное голосование</span></label>
                      <label class="check"><input type="checkbox" id="pq-multi"><span class="box"><svg><use href="#i-check-c"/></svg></span><span class="small">Несколько ответов</span></label>
                    </div>
                    <div class="row"><button class="btn btn--ghost btn--sm" id="pq-add">${icon('plus','ico-sm')} Добавить вариант</button><span class="spacer"></span><button class="btn btn--primary btn--sm" id="pq-go">${icon('poll','ico-sm')} Создать</button></div>
                  </div>` : `<div class="art-quick">
                    <p class="small faint" style="margin:0 0 8px">Поделиться карточкой</p>
                    <div class="row" style="gap:8px;flex-wrap:wrap">
                      <button class="btn btn--ghost btn--sm" data-art="contact">Контакт</button>
                      <button class="btn btn--ghost btn--sm" data-art="order">Заказ</button>
                    </div>
                    <p class="small faint" style="margin:10px 0 0">Фото и файлы — через скрепку.</p>
                  </div>`}</div>`;
          if (tab==='emoji'){
            dd.querySelectorAll('[data-em]').forEach(b=>b.onclick = ()=>{
              const t = $('#chat-t', root); t.value += b.dataset.em; growChatInput(t); t.focus();
              /* Плашку не закрываем: смайлов подряд обычно нужно несколько.
                 Раньше каждый выбор закрывал панель, и её приходилось звать заново. */
              positionDD();
            });
          } else if (tab==='poll'){
            const optsBox = dd.querySelector('#pq-opts');
            const renumber = ()=> [...optsBox.querySelectorAll('.pq-opt')].forEach((row,i)=>{
              row.querySelector('label').textContent = 'Вариант ' + (i+1);
              row.querySelector('input').placeholder = 'Вариант ' + (i+1);
            });
            const addOpt = ()=>{
              const n = optsBox.querySelectorAll('.pq-opt').length;
              if (n >= 10){ toast('Максимум 10 вариантов','warn'); return; }
              const row = document.createElement('div');
              row.className = 'field pq-opt';
              row.innerHTML = `<label>Вариант ${n+1}</label><input class="input" placeholder="Вариант ${n+1}">`;
              optsBox.appendChild(row);
              renumber();
              positionDD(); /* панель выросла — пересчитаем позицию, чтобы не уехала за экран */
              row.querySelector('input').focus();
              row.querySelector('input').addEventListener('keydown', ev=>{ if (ev.key==='Enter'){ ev.preventDefault(); go(); } });
            };
            const go = () => {
              const q = dd.querySelector('#pq-q').value.trim();
              const opts = [...optsBox.querySelectorAll('input')].map(i=>i.value.trim()).filter(Boolean);
              if (!q || opts.length < 2){ toast('Заполните вопрос и минимум два варианта','warn'); return; }
              const p = { id:uid(), chat_id:c.id, user_id:u.id, question:q, options:opts, votes:{},
                anonymous: !!(dd.querySelector('#pq-anon') && dd.querySelector('#pq-anon').checked),
                maxVotes: (dd.querySelector('#pq-multi') && dd.querySelector('#pq-multi').checked) ? 0 : 1,
                created_at:Date.now() };
              S.polls.push(p);
              S.messages.push({ id:uid(), chat_id:c.id, user_id:u.id, text:`Опрос: ${q}`, type:'poll', poll_id:p.id, created_at:Date.now(), reactions:{} });
              saveState(); renderChat(); closeEmoji(); toast('Опрос создан','ok');
            };
            dd.querySelector('#pq-go').onclick = go;
            dd.querySelector('#pq-add').onclick = addOpt;
            [dd.querySelector('#pq-q'), ...optsBox.querySelectorAll('input')].forEach(el=>el && el.addEventListener('keydown', ev=>{ if (ev.key==='Enter'){ ev.preventDefault(); go(); } }));
          }
        };
        const anchorBtn = e.currentTarget;
        /* Позиция панели пересчитывается заново при каждом переключении вкладки:
           вкладка «Опрос» выше, и без пересчёта панель уезжала за пределы экрана. */
        const positionDD = () => {
          const r = anchorBtn.getBoundingClientRect();
          const ddW = dd.offsetWidth, ddH = dd.offsetHeight;
          /* На телефоне панель шире кнопки смайликов и при привязке к ней
             упиралась в правый край: выравниваем по левому краю поля ввода,
             чтобы плашка вставала левее и не давала горизонтальный скролл. */
          const composer = isNarrowUI() ? root.querySelector('.chat-input') : null;
          const anchorLeft = composer ? Math.max(10, composer.getBoundingClientRect().left) : r.left;
          const x = Math.max(10, Math.min(anchorLeft, window.innerWidth - ddW - 10));
          let y = (r.bottom + 6 + ddH > window.innerHeight) ? (r.top - ddH - 6) : (r.bottom + 6);
          y = Math.max(10, Math.min(y, Math.max(10, window.innerHeight - ddH - 10)));
          dd.style.left = x + 'px';
          dd.style.top = y + 'px';
        };
        renderTabs('emoji');
        const emojiObs = new MutationObserver(()=>{ if (!document.body.contains(dd)){ emojiOpen = false; emojiObs.disconnect(); } });
        emojiObs.observe(document.body, { childList:true, subtree:true });
        dd.addEventListener('pointerdown', ev=>{ if (ev.target.closest('[data-tab]')) ev.stopPropagation(); });
        dd.addEventListener('click', ev=>{
          const tb = ev.target.closest('[data-tab]');
          if (tb){ renderTabs(tb.dataset.tab); positionDD(); ev.stopPropagation(); }
        });
        dd.addEventListener('click', ev=>{
          const art = ev.target.closest('[data-art]');
          if (!art) return;
          closeEmoji();
          if (art.dataset.art === 'contact') pickPerson(); else pickOrder();
        });
        positionDD();
      };
      /* Опрос создаётся во вкладке «Опрос» панели стикеров/эмодзи */
      $('#btn-send', root).onclick = sendMsg;

      /* Вложения: фото и файлы (dataURL, хранится локально) */
      const fileInp = $('#chat-file', root);
      /* Вложения-артефакты (как в ТГ): контакт и заказ отдельными карточками */
      const sendArtifact = (type, data, label)=>{
        S.messages.push({ id:uid(), chat_id:c.id, user_id:u.id, text:label, type, ...data,
          created_at:Date.now(), reactions:{} });
        saveState(); renderChat();
      };
      const pickPerson = ()=>{
        const list = noDemo(S.users).filter(x=>x.id!==u.id).slice(0,60);
        const body = `<div class="stack" style="gap:2px;max-height:56vh;overflow:auto">${list.map(x=>`<button type="button" class="list-row art-pick" data-pick="${esc(x.id)}"><span class="avatar avatar--sm avatar--grad" style="${avatarGrad(x.full_name)}">${initials(x.full_name)}</span><span style="flex:1;min-width:0"><b class="small">${esc(x.full_name)}</b><div class="cell-sub">${esc(ROLE_LABEL[x.role]||'')}</div></span></button>`).join('')}</div>`;
        openWinModal({ title:'Отправить контакт', narrow:true, body, onMount:(host, close)=>{
          host.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{
            const p2 = userById(b.dataset.pick);
            close && close();
            sendArtifact('contact', { contact_id:b.dataset.pick }, 'Контакт: ' + (p2?p2.full_name:''));
            toast('Контакт отправлен','ok');
          });
        }});
      };
      const pickOrder = ()=>{
        const list = ordersFor(u).filter(o=>o.status!=='archived').slice(0,60);
        const body = `<div class="stack" style="gap:2px;max-height:56vh;overflow:auto">${list.map(o=>`<button type="button" class="list-row art-pick" data-pick="${esc(o.order_id)}"><span class="msg__artifact-ico">${icon('orders')}</span><span style="flex:1;min-width:0"><b class="small">${esc(o.order_id)}</b><div class="cell-sub">${esc((clientById(o.client_id)||{}).full_name||'')} · ${fmtMoney(o.total)}</div></span></button>`).join('')}</div>`;
        openWinModal({ title:'Отправить заказ', narrow:true, body, onMount:(host, close)=>{
          host.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{
            close && close();
            sendArtifact('order', { order_ref:b.dataset.pick }, 'Заказ ' + b.dataset.pick);
            toast('Заказ отправлен','ok');
          });
        }});
      };
      const inviteToChat = ()=>{
        const members = new Set(chatMembers(c));
        const list = noDemo(S.users).filter(x=>!members.has(x.id));
        if (!list.length){ toast('Все уже в чате','info'); return; }
        const body = `<div class="stack" style="gap:2px;max-height:56vh;overflow:auto">${list.map(x=>`<button type="button" class="list-row art-pick" data-inv="${esc(x.id)}"><span class="avatar avatar--sm avatar--grad" style="${avatarGrad(x.full_name)}">${initials(x.full_name)}</span><span style="flex:1;min-width:0"><b class="small">${esc(x.full_name)}</b><div class="cell-sub">${esc(ROLE_LABEL[x.role]||'')}</div></span></button>`).join('')}</div>`;
        openWinModal({ title:'Пригласить в чат', narrow:true, body, onMount:(host, close)=>{
          host.querySelectorAll('[data-inv]').forEach(b=>b.onclick=()=>{
            const id2 = b.dataset.inv;
            c.member_ids = c.member_ids || [];
            if (!c.member_ids.includes(id2)) c.member_ids.push(id2);
            c.participants = c.participants || [];
            if (!c.participants.includes(id2)) c.participants.push(id2);
            const p2 = userById(id2);
            pushChatAction(`${u.full_name} добавил(а) ${p2?p2.full_name:'участника'} в чат`);
            saveState(); close && close(); renderChat();
            toast('Участник добавлен','ok');
          });
        }});
      };
      window.__inviteToChat = inviteToChat;
      /* Сжатие фото: в localStorage немного места, поэтому крупные снимки
         ужимаем до 1600 px по длинной стороне и JPEG 0.82. Прозрачные PNG
         и анимации (gif) не трогаем — иначе пропадёт прозрачность и кадры. */
      const shrinkImage = (file) => new Promise(resolve => {
        if (!/^image\//.test(file.type) || /gif|svg/.test(file.type)){ resolve(file); return; }
        const keepPng = /png/.test(file.type);
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          try {
            const k = Math.min(1, 1600 / Math.max(img.width, img.height));
            if (k === 1 && file.size <= 700 * 1024){ URL.revokeObjectURL(url); resolve(file); return; }
            const cv = document.createElement('canvas');
            cv.width = Math.max(1, Math.round(img.width * k));
            cv.height = Math.max(1, Math.round(img.height * k));
            cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
            /* Прозрачность проверяем на уменьшенной копии: если её нет, PNG
               кодируем в JPEG — иначе шумный снимок не влезает в лимит. */
            let alpha = false;
            if (keepPng){
              try {
                const sc = document.createElement('canvas');
                sc.width = 64; sc.height = 64;
                const g2 = sc.getContext('2d');
                g2.drawImage(cv, 0, 0, 64, 64);
                const px = g2.getImageData(0, 0, 64, 64).data;
                for (let i = 3; i < px.length; i += 4){ if (px[i] < 250){ alpha = true; break; } }
              } catch(e){ alpha = true; }
            }
            const asPng = keepPng && alpha;
            const enc = (blob) => {
              URL.revokeObjectURL(url);
              if (!blob || blob.size >= file.size){ resolve(file); return; }
              const base = file.name.replace(/\.[a-z0-9]+$/i, '');
              resolve(new File([blob], asPng ? file.name : base + '.jpg', { type: asPng ? 'image/png' : 'image/jpeg' }));
            };
            cv.toBlob(b => {
              /* даже непрозрачный PNG бывает тяжёлым — тогда добиваем в JPEG */
              if (b && b.size > 3.2 * 1024 * 1024 && asPng){ cv.toBlob(enc, 'image/jpeg', 0.82); return; }
              enc(b);
            }, asPng ? 'image/png' : 'image/jpeg', 0.82);
          } catch(e) { URL.revokeObjectURL(url); resolve(file); }
        };
        img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
        img.src = url;
      });
      const sendAttachment = (file)=>{
        if (!file) return;
        const kind = /^image\//.test(file.type) ? 'image' : /^video\//.test(file.type) ? 'video' : /^audio\//.test(file.type) ? 'audio' : 'file';
        /* Фото сначала сжимаем, потом проверяем объём: крупный снимок уедет
           ужатым, а не будет отвергнут. Видео и звук (и всё несжимаемое)
           проверяем на потолок 3,5 МБ — предел localStorage после base64. */
        shrinkImage(file).then(payload => {
          if (payload.size > 3.5 * 1024 * 1024){ toast(kind === 'image' ? 'Фото слишком большое даже после сжатия' : 'Файл больше 3,5 МБ — локальное хранилище не вместит его', 'warn'); return; }
          const rd = new FileReader();
          rd.onload = ()=>{
            const label = kind === 'image' ? 'Фото' : kind === 'video' ? 'Видео' : kind === 'audio' ? 'Аудио' : 'Файл: ' + payload.name;
            S.messages.push({ id:uid(), chat_id:c.id, user_id:u.id, text:label,
              type:kind, file:{ name:payload.name, type:payload.type, dataUrl:rd.result },
              created_at:Date.now(), reactions:{} });
            saveState(); renderChat();
            toast(kind === 'image' ? 'Фото отправлено' : kind === 'video' ? 'Видео отправлено' : kind === 'audio' ? 'Аудио отправлено' : 'Файл отправлен', 'ok');
          };
          rd.readAsDataURL(payload);
        });
      };
      if (fileInp){
        const at = $('#btn-attach', root);
        if (at) at.onclick = e => showDropdown(e.currentTarget, [
          { label:'Фото или файл', icon:'clip', onClick:()=>fileInp.click() },
          { label:'Контакт', icon:'clients', onClick:pickPerson },
          { label:'Заказ', icon:'orders', onClick:pickOrder }
        ]);
        fileInp.onchange = ()=>{ const f = fileInp.files && fileInp.files[0]; if (f) sendAttachment(f); fileInp.value=''; };
      }

      /* Голосовые сообщения: нажатие — запись, повторное — отправка */
      let recorder = null, chunks = [], recCancel = false, recTimer = null, recStream = null;
      /* Микрофон встроен в кнопку-переключатель (как в ТГ): при пустом поле
         кнопка становится микрофоном, при вводе — самолётиком. */
      const voiceBtn = $('#btn-send', root);
      const setVoiceBtnRec = (on)=>{
        if (!voiceBtn) return;
        voiceBtn.classList.toggle('rec-on', on);
        /* Иконки не переключаем через display: плавный морф микрофон↔самолётик
           делает CSS-кроссфейд по классу chat-send-has-text. */
      };
      const rmVoiceBar = ()=>{
        const vb = root.querySelector('.voicebar');
        if (vb && !vb.classList.contains('closing')){
          vb.classList.add('closing');
          setTimeout(()=>{ try { vb.remove(); } catch(e){} }, 240);
        }
        if (recTimer){ clearInterval(recTimer); recTimer = null; }
        setVoiceBtnRec(false);
      };
      const finishVoice = (cancel)=>{
        if (!recorder) return;
        recCancel = cancel;
        try { if (recorder.state !== 'inactive') recorder.stop(); } catch(e){}
      };
      if (voiceBtn) voiceBtn.onclick = async ()=>{
        /* Во время записи клик = отправить; пауза/отмена — в панели записи */
        if (recorder){
          if (recorder.state === 'recording' || recorder.state === 'paused'){ finishVoice(false); trimTimer(); return; }
          return;
        }
        /* Есть текст — кнопка отправляет сообщение (самолётик), запись только при пустом поле */
        {
          const tt = $('#chat-t', root);
          if (tt && tt.value.trim().length){ sendMsg(); return; }
        }
        try{
          recStream = await navigator.mediaDevices.getUserMedia({ audio:true });
          recorder = new MediaRecorder(recStream); chunks = []; recCancel = false;
          recorder.ondataavailable = ev=>{ if (ev.data && ev.data.size) chunks.push(ev.data); };
          recorder.onstop = ()=>{
            const st = recStream; recStream = null;
            if (st) st.getTracks().forEach(t=>t.stop());
            const wasCancel = recCancel;
            const rec = recorder; recorder = null;
            rmVoiceBar();
            if (wasCancel || !chunks.length) return; /* отменено — не отправляем */
            /* MIME берём у самого рекордера: Chrome пишет audio/webm, Safari —
               audio/mp4. Жёсткий webm ломал воспроизведение в Safari. */
            const mime = (rec && rec.mimeType) || 'audio/webm';
            const ext = /mp4|m4a/.test(mime) ? 'm4a' : (/ogg/.test(mime) ? 'ogg' : 'webm');
            const blob = new Blob(chunks, { type: mime });
            const rd = new FileReader();
            rd.onload = ()=>{
              if (!document.body.contains(root)) return;
              /* Фактическая длительность записи (а не 0:00): берём по таймеру
                 панели; округляем до секунд, минимум 1. */
              const recSec = Math.max(1, Math.round((Date.now()-t0)/1000));
              S.messages.push({ id:uid(), chat_id:c.id, user_id:u.id, text:'Голосовое сообщение', type:'voice',
                file:{ name:'voice.'+ext, type:mime, dataUrl:rd.result, duration: recSec }, created_at:Date.now(), reactions:{} });
              saveState(); renderChat();
              toast('Голосовое отправлено','ok');
            };
            rd.readAsDataURL(blob);
          };
          recorder.start();
          setVoiceBtnRec(true);
          /* Панель записи: таймер, пауза, отмена */
          let vb = document.createElement('div');
          vb.className = 'voicebar';
          const t0 = Date.now();
          const tick = ()=>{
            const s = Math.floor((Date.now()-t0)/1000);
            const m = Math.floor(s/60), sec = s%60;
            const el = vb.querySelector('.voicebar__time');
            if (el) el.textContent = (m<10?'0':'')+m+':'+(sec<10?'0':'')+sec;
          };
          vb.innerHTML = `<span class="voicebar__rec"></span><span class="voicebar__time">00:00</span>
            <button class="iconbtn" id="vb-pause" title="Пауза">${icon('pause')}</button>
            <button class="iconbtn" id="vb-cancel" title="Отменить запись">${icon('x')}</button>`;
          root.querySelector('.chat-main').appendChild(vb);
          recTimer = setInterval(tick, 500); tick();
          vb.querySelector('#vb-cancel').onclick = () => finishVoice(true);
          const pb = vb.querySelector('#vb-pause');
          pb.onclick = () => {
            if (!recorder) return;
            if (recorder.state === 'recording'){
              try { recorder.pause(); } catch(e){}
              pb.innerHTML = icon('play'); pb.title = 'Продолжить';
              vb.classList.add('paused');
            } else if (recorder.state === 'paused'){
              try { recorder.resume(); } catch(e){}
              pb.innerHTML = icon('pause'); pb.title = 'Пауза';
              vb.classList.remove('paused');
            }
          };
          toast('Идёт запись — Esc отменит, микрофон отправит','info');
        }catch(err){
          toast('Микрофон недоступен: ' + (err && err.message || 'нет доступа'), 'err');
        }
      };
      const trimTimer = ()=>{
        /* подтяжка таймера — ничего не делаем, таймер живёт в панели */
      };
      /* Esc при записи голосового — отмена, Enter — отправка (как с текстом).
       Обработчик висит на root (всплывает после обработчика textarea),
       поэтому перехват работает и когда фокус в поле ввода. */
      const voiceEsc = e => {
        if (e.key === 'Enter' && recorder){
          e.preventDefault(); e.stopPropagation();
          finishVoice(false);
          return;
        }
        if (e.key === 'Escape' && recorder){
          e.preventDefault(); e.stopPropagation();
          finishVoice(true);
        }
      };
      root.addEventListener('keydown', voiceEsc);
      const replyX = $('#chat-reply-x', root);
      if (replyX) replyX.onclick = ()=>{ chatReplyTo = null; renderChat(); };
      const editX = $('#chat-edit-x', root);
      if (editX) editX.onclick = ()=>{ chatEditMsg = null; renderChat(); };
      const editBar = $('#chat-edit', root);
      if (editBar && editSrc){
        editBar.style.cursor = 'pointer';
        editBar.addEventListener('click', e=>{
          if (e.target.closest('#chat-edit-x')) return;
          const boxEl = $('#chat-msgs', root);
          const mEl = boxEl && boxEl.querySelector('.msg[data-msg="'+editSrc.id+'"]');
          if (mEl){ mEl.scrollIntoView({ block:'center', behavior:'smooth' }); mEl.classList.add('msg--flash'); setTimeout(()=>mEl.classList.remove('msg--flash'), 1600); }
        });
      }
      const bindSelPanel = ()=>{
        const selPanel = root.querySelector('#chat-sel');
        if (!selPanel) return;
        $('#chat-sel-x', root).onclick = ()=>{
        const bar = root.querySelector('.chat-sel');
        const done = ()=>{
          chatSel.mode = false; chatSel.set.clear();
          root.querySelectorAll('.msg--sel').forEach(el=>el.classList.remove('msg--sel'));
          if (bar) bar.remove();
        };
        if (bar){ bar.classList.add('closing'); setTimeout(done, 150); } else done();
      };
        $('#chat-sel-del', root).onclick = async ()=>{
          const n1 = chatSel.set.size;
          const plural = (n2)=>{ if (n2%10===1 && n2%100!==11) return 'сообщение'; if (n2%10>=2 && n2%10<=4 && !(n2%100>=12 && n2%100<=14)) return 'сообщения'; return 'сообщений'; };
          const ok = await confirmModal({ title:`Удалить ${n1} ${plural(n1)}?`, okText:'Удалить', danger:true, text:'Действие нельзя отменить.' });
          if (!ok) return;
          const ids = [...chatSel.set];
          const cnt = ids.length;
          chatSel.set.clear(); chatSel.mode = false;
          animateMsgsOut(ids, ()=>{
            S.messages = S.messages.filter(x=>!ids.includes(x.id));
            logAudit(`Удалено сообщений: ${cnt} в «${c.name}»`,'Чат');
            pushChatAction(`${u.full_name} удалил(а) ${cnt} ${plural(cnt)}`);
            saveState(); renderChat();
          });
        };
        $('#chat-sel-fwd', root).onclick = ()=>{
          const list = [...chatSel.set].map(id=>S.messages.find(x=>x.id===id)).filter(Boolean);
          if (!list.length) return;
          openForwardList(list);
          chatSel.set.clear(); chatSel.mode = false;
          const bar = root.querySelector('.chat-sel');
          if (bar) bar.remove();
          root.querySelectorAll('.msg--sel').forEach(el=>el.classList.remove('msg--sel'));
        };
      };
      bindSelPanel();
      /* Плашка выделения создаётся без полного рендера чата (иначе лента мерцает) */
      const showSelBar = ()=>{
        if (!chatSel.mode) return null;
        let bar = root.querySelector('.chat-sel');
        if (!bar){
          bar = document.createElement('div');
          bar.className = 'chat-sel';
          bar.id = 'chat-sel';
          bar.innerHTML = `<b>Выбрано: <span id="chat-sel-n">${chatSel.set.size}</span></b>
            <span class="spacer"></span>
            <button class="btn btn--ghost btn--sm" id="chat-sel-fwd">${icon('send','ico-sm')} Переслать</button>
            <button class="btn btn--ghost btn--sm btn--danger" id="chat-sel-del">${icon('trash','ico-sm')} Удалить</button>
            <button class="iconbtn" id="chat-sel-x" title="Снять выделение">${icon('x','ico-sm')}</button>`;
          const input = root.querySelector('.chat-input');
          if (input) input.before(bar); else root.querySelector('.chat-main').appendChild(bar);
          bindSelPanel();
        }
        const cnt = bar.querySelector('#chat-sel-n');
        if (cnt) cnt.textContent = chatSel.set.size;
        return bar;
      };
      const chatTa = $('#chat-t', root);
      growChatInput(chatTa);
      const emojiHints = $('#chat-emoji-hints', root);
      const normHint = (s)=>String(s||'').trim().toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').replace(/[.,!?;:…]+$/,'');
      const hideEmojiHints = ()=>{
        if (!emojiHints) return;
        emojiHints.classList.remove('is-on');
        emojiHints.setAttribute('aria-hidden','true');
      };
      const updateEmojiHints = ()=>{
        if (!emojiHints) return;
        if (emojiOpen){ hideEmojiHints(); return; }
        const key = normHint(chatTa.value);
        const list = key ? EMOJI_HINTS[key] : null;
        if (!list || !list.length){ hideEmojiHints(); return; }
        emojiHints.innerHTML = list.map(em=>`<button type="button" data-hint-em="${em}" title="Вставить ${em}">${em}</button>`).join('');
        emojiHints.querySelectorAll('[data-hint-em]').forEach(b=>{
          /* mousedown не даём забрать фокус у textarea — иначе клик теряется */
          b.onmousedown = ev=>ev.preventDefault();
          b.onclick = ()=>{
            chatTa.value = b.dataset.hintEm;
            growChatInput(chatTa);
            chatTa.focus();
            try { chatTa.dispatchEvent(new Event('input', { bubbles:true })); } catch(e){}
            hideEmojiHints();
          };
        });
        emojiHints.classList.add('is-on');
        emojiHints.setAttribute('aria-hidden','false');
      };
      chatTa.addEventListener('input', updateEmojiHints);
      /* Подсказки #c5 / #e6 / #AW-1049 с плавным появлением. */
      const hashHints = $('#chat-hash-hints', root);
      const hideHashHints = ()=>{ if (hashHints){ hashHints.classList.remove('is-on'); hashHints.setAttribute('aria-hidden','true'); } };
      const updateHashHints = ()=>{
        if (!hashHints || !chatTa) return;
        const before = chatTa.value.slice(0, chatTa.selectionStart || 0);
        const m = /(?:^|\s)(#(?:[ce]?\d*|AW-?\d*))$/i.exec(before);
        if (!m){ hideHashHints(); return; }
        const token = m[1];
        const q = token.slice(1).toLowerCase();
        const list = [];
        if (canSeeExecutorLinks && (!q || q.startsWith('e'))) S.users.filter(x => x.role === 'executor' && x.ext && x.ext.num && (!q.slice(1) || String(x.ext.num).includes(q.slice(1)))).slice(0, 4).forEach(x => list.push({ insert:'#e' + x.ext.num, label:'#e' + x.ext.num + ' · ' + x.full_name }));
        if (canSeeClientLinks && (!q || q.startsWith('c'))) S.users.filter(x => x.role === 'client' && x.ext && x.ext.num && (!q.slice(1) || String(x.ext.num).includes(q.slice(1)))).slice(0, 4).forEach(x => list.push({ insert:'#c' + x.ext.num, label:'#c' + x.ext.num + ' · ' + x.full_name }));
        if (!q || q.startsWith('aw')) S.orders.filter(o => orderVisible(o) && (!q.slice(2) || String(o.order_id).toLowerCase().includes(q))).slice(0,4).forEach(o => list.push({ insert:'#' + o.order_id, label:'#' + o.order_id + ' · ' + fmtMoney(o.total) }));
        if (!list.length){ hideHashHints(); return; }
        hashHints.innerHTML = list.map((it, i)=>`<button type="button" data-hash-pick="${esc(it.insert)}"><span>${esc(it.label)}</span><small>${i+1}</small></button>`).join('');
        hashHints.querySelectorAll('[data-hash-pick]').forEach(b=>{
          b.onmousedown = ev => ev.preventDefault();
          b.onclick = ()=>{
            const start = before.length - token.length;
            const end = chatTa.selectionStart || start + token.length;
            chatTa.value = chatTa.value.slice(0, start) + b.dataset.hashPick + ' ' + chatTa.value.slice(end);
            const pos = start + b.dataset.hashPick.length + 1;
            chatTa.focus();
            try { chatTa.setSelectionRange(pos, pos); } catch(e){}
            chatTa.dispatchEvent(new Event('input', { bubbles:true }));
            hideHashHints();
          };
        });
        hashHints.classList.add('is-on');
        hashHints.setAttribute('aria-hidden','false');
      };
      chatTa.addEventListener('input', updateHashHints);
      chatTa.addEventListener('keydown', ev=>{ if (ev.key === 'Escape'){ hideEmojiHints(); hideHashHints(); } });
      /* Восстановление фокуса: если пользователь печатал (фокус был в поле),
         после пересоздания DOM возвращаем курсор в текстовую область —
         отправка (кнопка/Enter) не должна выбрасывать из режима набора. */
      if (prevFocusWasInput && chatTa){
        try{
          chatTa.focus();
          if (prevSel && chatTa.setSelectionRange) chatTa.setSelectionRange(prevSel[0], prevSel[1]);
        }catch(e){}
      }
      /* Упоминания: дропдаун участников при вводе @ (как в ТГ) */
      let mentionDD = null, mentionClosing = false;
      const closeMentionDD = ()=>{
        if (mentionDD && !mentionClosing){
          mentionClosing = true;
          mentionDD.classList.add('chat-mention-dd--closing');
          setTimeout(()=>{ if (mentionDD){ mentionDD.remove(); mentionDD = null; } mentionClosing = false; }, 150);
        } else if (mentionDD){ /* уже в процессе закрытия — ничего */ }
      };
      /* null (а не ''), иначе первый же «@» не открывал список: пустой
         запрос совпадал с начальным значением и openMentionDD не вызывался. */
      let mentionQuery = null;
      const openMentionDD = ()=>{
        if (mentionDD){ mentionDD.remove(); mentionDD = null; mentionClosing = false; }
        const uidv = user().id;
        const ids = [...new Set(chatMembers(c).filter(id2=>id2 && id2!==uidv))];
        const q = mentionQuery.trim().toLowerCase();
        let people = ids.map(id2=>userById(id2)).filter(Boolean);
        /* Динамическая фильтрация: показываем только тех, кто подходит под введённое */
        if (q){
          people = people.filter(x=>
            (x.full_name||'').toLowerCase().includes(q) ||
            (x.username||'').toLowerCase().includes(q));
        }
        const showAll = !q || 'all'.includes(q) || 'всем участникам'.includes(q);
        const rows = [
          ...(showAll ? [`<button class="dd__item" data-mention="all"><span style="flex:1">@все — всем участникам</span></button>`] : []),
          ...(() => {
            const tags = SPEC_TAGS.filter(t => !q || t.label.toLowerCase().includes(q) || t.word.includes(q));
            if (!tags.length) return [];
            return [`<button class="dd__item" data-spec-toggle><span style="flex:1">Специальные теги (${tags.length})</span><span class="muted">▾</span></button>`,
              `<div class="dd__specs" data-spec-box hidden>${tags.map(t => `<button class="dd__item" data-mention-spec="${esc(t.word)}"><span style="flex:1">@${esc(t.word)} — ${esc(t.label)}</span></button>`).join('')}</div>`];
          })(),
          ...ROLE_TAGS.filter(r => !q || r.words.some(w => w.includes(q))).map(r =>
            `<button class="dd__item" data-mention-role="${r.role}" data-mention-word="${r.label}"><span style="flex:1">@${r.label} — все ${r.hint}</span></button>`),
          ...people.map(x=>`<button class="dd__item" data-mention="${esc(x.username||x.full_name)}"><span style="flex:1">@${esc(x.username||x.full_name)}</span></button>`)
        ].join('');
        if (!rows){ mentionQuery=''; return; }
        mentionDD = document.createElement('div');
        mentionDD.className = 'dd chat-mention-dd';
        mentionDD.innerHTML = rows;
        document.body.appendChild(mentionDD);
        /* Плашка всегда НАД полем ввода (как в ТГ), слева по полю */
        const r = chatTa.getBoundingClientRect();
        mentionDD.style.left = r.left + 'px';
        mentionDD.style.top = Math.max(8, r.top - mentionDD.offsetHeight - 8) + 'px';
        mentionDD.addEventListener('click', ev=>{
          const tg = ev.target.closest('[data-spec-toggle]');
          if (tg){
            const bx = mentionDD.querySelector('[data-spec-box]');
            if (bx){
              const open2 = !bx.hidden;
              bx.hidden = open2;
              tg.classList.toggle('on', !open2);
              tg.querySelector('.muted') && (tg.querySelector('.muted').textContent = open2 ? '▾' : '▴');
            }
            ev.stopPropagation(); return;
          }
          const sp = ev.target.closest('[data-mention-spec]');
          if (sp){
            const cur2 = chatTa.value; const at2 = cur2.lastIndexOf('@');
            chatTa.value = (at2 >= 0 ? cur2.slice(0, at2) : cur2) + '@' + sp.dataset.mentionSpec + ' ';
            growChatInput(chatTa);
            chatTa.focus(); closeMentionDD(); return;
          }
          const b = ev.target.closest('[data-mention],[data-mention-role]');
          if (!b) return;
          const tok = b.dataset.mentionRole ? '@' + (b.dataset.mentionWord || b.dataset.mentionRole) + ' '
            : (b.dataset.mention === 'all' ? '@все ' : '@' + b.dataset.mention + ' ');
          const cur = chatTa.value;
          const at = cur.lastIndexOf('@');
          chatTa.value = (at >= 0 ? cur.slice(0, at) : cur) + tok;
          growChatInput(chatTa);
          chatTa.focus();
          closeMentionDD();
        });
      };
      let __typingThrottle = 0;
      const pingTyping = ()=>{
        const has = chatTa.value.trim().length > 0;
        if (!has){ typingClear(c.id, u.id); return; }
        const now = Date.now();
        if (now - __typingThrottle > 1200){ __typingThrottle = now; typingSet(c.id, u.id); }
      };
      chatTa.addEventListener('keydown', ()=>{ try { pingTyping(); } catch(e){} });
      chatTa.addEventListener('input', ()=>{
        try { pingTyping(); } catch(e){}
        const val = chatTa.value;
        const at = val.lastIndexOf('@');
        const after = at >= 0 ? val.slice(at+1) : '';
        const q = after.replace(/\s+/g,' ');
        if (at >= 0 && !/\s/.test(after) && after.length <= 24){
          if (q !== mentionQuery){ mentionQuery = q; openMentionDD(); }
        } else { mentionQuery=''; closeMentionDD(); }
        void draftSave();
        try { refreshDraftPreview(); } catch(e){}
        /* Как в ТГ: пустое поле — микрофон, начали вводить — самолётик.
           Смена плавная (CSS fade/scale на .chat-send-ic). */
        const sendBtn = root.querySelector('#btn-send');
        if (sendBtn){
          const hasText = val.trim().length > 0;
          sendBtn.classList.toggle('chat-send-has-text', hasText);
          sendBtn.title = hasText ? 'Отправить' : 'Голосовое сообщение';
        }
      });
      chatTa.addEventListener('keydown', e=>{
        if (mentionDD && (e.key==='ArrowDown'||e.key==='ArrowUp')){
          e.preventDefault();
          const items = [...mentionDD.querySelectorAll('[data-mention]')];
          let i = items.findIndex(x=>x.classList.contains('on'));
          i = e.key==='ArrowDown' ? (i+1)%items.length : (i-1+items.length)%items.length;
          items.forEach(x=>x.classList.remove('on')); items[i].classList.add('on'); items[i].scrollIntoView({block:'nearest'});
          return;
        }
        if (mentionDD && e.key==='Enter'){
          const it = mentionDD.querySelector('[data-mention].on') || mentionDD.querySelector('[data-mention]');
          if (it && !e.shiftKey){ e.preventDefault(); it.click(); return; }
        }
        if (mentionDD && e.key==='Escape'){ closeMentionDD(); return; }
        /* Esc в режиме редактирования — отмена (как в ТГ), без отправки */
        if (e.key==='Escape' && chatEditMsg && chatEditMsg.chat_id === c.id){
          e.preventDefault();
          chatEditMsg = null;
          const ta = $('#chat-t', root);
          if (ta) ta.value = '';
          draftSave();
          renderChat();
          return;
        }
        if (e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); sendMsg(); }
      });
      /* Черновик сообщения (как в ТГ): сохраняется в sessionStorage на чат
         и восстанавливается после перезагрузки страницы */
      const draftKey = 'chatDraft_' + c.id;
      const draftSave = ()=>{
        try { sessionStorage.setItem(draftKey, chatTa.value); } catch(e){}
      };
      const draftLoad = ()=>{
        try { return sessionStorage.getItem(draftKey) || ''; } catch(e){ return ''; }
      };
      if (!editSrc && !chatTa.value) chatTa.value = draftLoad();
      growChatInput(chatTa);
      updateEmojiHints();
      /* Черновик после жёсткой перезагрузки: сразу показываем самолётик, а не микрофон */
      {
        const sb = root.querySelector('#btn-send');
        if (sb && chatTa.value.trim().length){
          sb.classList.add('chat-send-has-text');
          sb.title = 'Отправить';
        }
      }
      chatTa.addEventListener('input', ()=>{
        try { draftSave(); } catch(e){}
      });
      chatTa.addEventListener('blur', ()=>{ try { draftSave(); } catch(e){} });

      function sendMsg(){
        const t = $('#chat-t', root);
        const text = t.value.trim();
        /* Как в ТГ: если поле пустое — кнопка-самолёт является микрофоном.
           Клик по ней в этом состоянии запускает запись голосового. */
        if (!text){
          const vb = voiceBtn;
          if (vb) vb.click();
          return;
        }
        if (/\+?7[\s(-]?\d{3}[\s)-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/.test(text) && c.type!=='corporate'){
          toast('Автомодерация: похоже на персональные данные. Сообщение отправлено без телефона.', 'warn');
        }
        const clean = text.replace(/\+?7[\s(-]?\d{3}[\s)-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/g, '[скрыт модерацией]');
        if (chatEditMsg && chatEditMsg.chat_id === c.id){
          /* Редактирование (как в ТГ): обновляем текст, новое сообщение не создаём */
          const em = S.messages.find(x=>x.id===chatEditMsg.id);
          const replyTarget = (chatReplyTo && chatReplyTo.chat_id === c.id) ? chatReplyTo.id : null;
          if (em){
            em.text = clean;
            em.edited = true; em.editedAt = Date.now();
            /* Кто редактировал — не показываем (как в ТГ): только пометка
               «изменено» у самого сообщения, без системной строки в ленте. */
          }
          chatReplyTo = null; chatEditMsg = null;
          saveState();
          renderChat();
          return;
        }
        const replyTarget = (chatReplyTo && chatReplyTo.chat_id === c.id) ? chatReplyTo.id : null;
        const replyTextFrag = (chatReplyTo && chatReplyTo.chat_id === c.id && chatReplyTo.replyText) ? chatReplyTo.replyText : null;
        const members = chatForUser(u).find(x=>x.id===c.id)
          ? (c.client_id ? [c.client_id] : (S.messages.filter(mm=>mm.chat_id===c.id&&mm.user_id!==c.id).map(mm=>mm.user_id)))
          : [];
        const deliverTo = [...new Set(members.filter(mid=>mid && mid!==u.id && userById(mid)))].slice(0,50);
        /* Упоминания @имя / @все (и старое @all): оповещаем упомянутых (даже при замьюченном чате) */
        const mentionIds = [];
        {
          const ta = $('#chat-t', root);
          if (ta) closeMentionDD && closeMentionDD();
          const mU = [...new Set((clean.match(/@([\w.-]+)/g)||[]).map(x=>x.slice(1).toLowerCase()))];
          const allTag = /@(все|all)(?![а-яёa-z])/i.test(clean);
          if (allTag){
            const ids = [...new Set(chatMembers(c).filter(id2=>id2 && id2!==u.id))];
            ids.forEach(id2=>{ if (userById(id2)) mentionIds.push(id2); });
          } else {
            mU.forEach(un=>{
              const tu = S.users.find(x=>x.id!==u.id && (x.username||'').toLowerCase()===un || (x.full_name||'').toLowerCase()===un);
              if (tu && !mentionIds.includes(tu.id)) mentionIds.push(tu.id);
            });
          }
        }
        /* @специализация — оповещаем исполнителей с этой специализацией */
        {
          SPEC_TAGS.forEach(t => {
            const re2 = new RegExp('@' + t.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![а-яёa-z0-9-])', 'i');
            if (!re2.test(clean)) return;
            noDemo(S.users).forEach(u2 => {
              if (u2 && u2.role === 'executor' && ((u2.ext && u2.ext.specializations) || []).includes(t.label) && u2.id !== u.id && !mentionIds.includes(u2.id)) mentionIds.push(u2.id);
            });
          });
        }
        /* @роль — оповещаем всех участников чата с этой ролью */
        {
          ROLE_TAGS.forEach(r => {
            if (!new RegExp('@(' + r.words.join('|') + ')(?![а-яёa-z])', 'i').test(clean)) return;
            noDemo(S.users).forEach(u2 => {
              if (u2 && u2.role === r.role && u2.id !== u.id && !mentionIds.includes(u2.id)) mentionIds.push(u2.id);
            });
          });
        }
        const msgObj = { id:uid(), chat_id:c.id, user_id:u.id, text:clean, type:'text', created_at:Date.now(), reactions:{}, reply_to:replyTarget || undefined, reply_text: replyTextFrag || undefined, deliveredTo: deliverTo };
        /* Ответ на сообщение = пинг его автора (как ответ в ТГ), а не только упоминание */
        let replyAuthorId = null;
        if (replyTarget){
          const src = S.messages.find(x=>x.id===replyTarget);
          if (src && src.user_id && src.user_id !== u.id){
            replyAuthorId = src.user_id;
            if (!mentionIds.includes(src.user_id)) mentionIds.push(src.user_id);
          }
        }
        if (mentionIds.length) msgObj.mentions = mentionIds;
        S.messages.push(msgObj);
        /* Уведомления упомянутым и автору исходника: в колокольчик + непрочитанное чата,
           независимо от мьюта. Автору ответа — отдельный текст уведомления. */
        if (mentionIds.length){
          mentionIds.forEach(uid2=>{
            const tu2 = userById(uid2);
            if (tu2 && uid2 !== u.id) notifyMentioned(uid2, u.full_name, c.name || 'чат', clean, {
              kind: uid2 === replyAuthorId ? 'reply' : 'mention',
              at: msgObj.created_at,
              chat_id: c.id
            });
          });
        }
        chatReplyTo = null;
        try { typingClear(c.id, u.id); } catch(e){}
        try { sessionStorage.removeItem('chatDraft_' + c.id); } catch(e){}

        saveState();
        t.value = '';
        /* До рендера фиксируем «читаем у низа»: иначе поздний rAF в renderChat
           восстановит старую позицию и сообщение уедет за экран. */
        {
          const pre = $('#chat-msgs', root);
          if (pre) chatScrollMap[c.id] = { scrollTop: pre.scrollHeight, scrollHeight: pre.scrollHeight };
        }
        renderChat();
        try { refreshDraftPreview(); } catch(e){}
        try { rerenderChatList(); } catch(e){}
        /* Своё сообщение ВСЕГДА прижимает чат к низу (как в ТГ), даже если
           читали выше — отправка сбрасывает позицию чтения в самый конец. */
        {
          const nb = $('#chat-msgs', root);
          if (nb) nb.scrollTop = nb.scrollHeight;
        }
        /* ответ коллеги для живости демо */
        if (Math.random() < 0.7){
          const others = S.users.filter(x=>x.id!==u.id && (isStaff(x.role)||x.role==='executor'||x.role==='client') && chatForUser(x).some(ch=>ch.id===c.id));
          const who = others[Math.floor(Math.random()*others.length)];
          const replies = ['Принято 👍','Смотрю сейчас','Сделаю к вечеру','Спасибо, взял в работу!','Хорошо, уточню у клиента','Отлично, продолжаем 🚀'];
          setTimeout(()=>{
            if (!document.body.contains(root)) return;
            /* Как в ТГ: сначала «печатает…», затем приходит сообщение */
            try { typingSet(c.id, who.id); } catch(e){}
            if (curChat===c.id && typeof refreshTyping === 'function') refreshTyping();
            setTimeout(()=>{
              if (!document.body.contains(root)) return;
              try { typingClear(c.id, who.id); } catch(e){}
              S.messages.push({ id:uid(), chat_id:c.id, user_id:who.id, text:replies[Math.floor(Math.random()*replies.length)], type:'text', created_at:Date.now(), reactions:{} });
              saveState();
              try { rerenderChatList(); } catch(e){}
              if (curChat===c.id){ renderChat(); const db = root.querySelector('.chat-msgs-down'); if (db && typeof db.__bump==='function') db.__bump(); }
              if (curChat===c.id && chatSoundOn(c)) playMsgSound();
            }, 1100 + Math.random()*900);
          }, 700 + Math.random()*900);
        }
      }

      const backBtn = root.querySelector('#chat-back');
      if (backBtn) backBtn.onclick = () => {
        const hostWin = root.closest('.aw-win');
        if (hostWin && hostWin.classList.contains('aw-win--narrow-chats')){
          /* Плавно: лента гаснет и уезжает влево, затем выезжает список. */
          if (hostWin.classList.contains('aw-win--chat-list')) return;
          hostWin.classList.add('aw-win--pane-out');
          clearTimeout(hostWin.__paneTimer);
          hostWin.__paneTimer = setTimeout(() => {
            hostWin.classList.remove('aw-win--pane-out');
            hostWin.classList.add('aw-win--chat-list');
          }, 160);
          return;
        }
        try { mobilePane(true); } catch(e){}
      };
      const soundBtn = $('#chat-sound', root);
      if (soundBtn){
        soundBtn.onclick = ()=>{
          c.soundOff = !c.soundOff;
          saveState();
          soundBtn.classList.toggle('is-off', !!c.soundOff);
          soundBtn.title = c.soundOff ? 'Включить звук новых сообщений' : 'Выключить звук новых сообщений';
          toast(c.soundOff ? 'Звук новых сообщений выключен' : 'Звук новых сообщений включён','info');
          /* Проба звука при включении — чтобы сразу было понятно, как звучит */
          if (!c.soundOff) playMsgSound();
        };
      }
      $('#chat-more', root).onclick = e=>showDropdown(e.currentTarget, [
        { label: c.pinned ? 'Открепить чат' : 'Закрепить чат', icon:'pin', onClick:()=>{
            const was = !!c.pinned;
            c.pinned = !was; saveState();
            pushChatAction(`${u.full_name} ${c.pinned?'закрепил(а)':'открепил(а)'} чат`);
            toast(c.pinned ? 'Чат закреплён' : 'Чат откреплён', 'ok');
            /* Та же анимация, что и из контекстного меню списка */
            window.__chatPinAnim = was ? 'unpin-anim' : 'pin-anim';
            APP.render();
          } },
        { label:'Отметить как непрочитанное', icon:'bell', onClick:()=>{
            const lastM = S.messages.filter(x=>x.chat_id===c.id).sort((a,b)=>b.created_at-a.created_at)[0];
            c.unread = c.unread || {};
            c.unread[u.id] = lastM ? lastM.created_at - 1 : Date.now() - 1;
            saveState();
            if (curChat === c.id) curChat = null; /* иначе отметка чтения тут же сбросится */
            APP.render();
            toast('Чат отмечен как непрочитанный','ok');
          } },
        ...(c.type!=='direct' && canModerate ? [{ label:'Пригласить в чат', icon:'plus', onClick:()=>{ try { inviteToChat(); } catch(e){} } }] : []),
        { label:'Уведомления чата: вкл', icon:'bell', onClick:()=>{ toast('Уведомления чата включены','info'); } },
        { label:'Не беспокоить 1 час', icon:'clock', onClick:()=>{ toast('Чат в режиме «Не беспокой до '+fmtTime(Date.now()+3600000),'info'); } },
        /* Порядок пунктов: архив — самый последний, сразу под удалением и без
           разделителя: это «отложить» после «удалить», а не часть настроек. */
        ...(canModerate ? ['-', { label:'Удалить чат (90 дней на восстановление)', icon:'trash', danger:true, onClick:()=>confirmModal({ title:'Удалить чат?', text:'Чат будет отключён. Восстановление возможно в течение 90 дней из бекапа.', okText:'Удалить', danger:true }).then(ok=>{ if(ok){ c.is_active=false; logAudit(`Чат удалён: ${c.name}`,'Чат'); saveState(); toast('Чат удалён. Восстановление доступно 90 дней','ok'); APP.render(); } }) }] : ['-']),
        { label: isArchived(c, u) ? 'Вернуть из архива' : 'В архив', icon:'archive', onClick:()=>{
            const arch = isArchived(c, u);
            setArchived(c, u, !arch);
            toast(arch ? 'Чат возвращён из архива' : 'Чат скрыт в архив','ok');
            if (!arch && curChat === c.id) curChat = null;
            APP.render();
          } }
      ]);

      /* Карточка чата (как в ТГ): клик по аватару в шапке — название, описание,
         участники; название/описание редактируют staff (админы/менеджеры). */
      const openChatInfo = ()=>{
        const canEdit = canModerate;
        const membersIds = [...new Set(chatMembers(c))];
        const membersList = membersIds.map(id2=>userById(id2)).filter(Boolean);
        const typeLabel = ({corporate:'Рабочий чат', order:'Чат заказа', group:'Группа', direct:'Личное сообщение', company:'Компания', manager:'Управленческий чат'})[c.type] || 'Чат';
        const body = `
          <div class="chat-info-head">
            ${avatarHTML({ full_name:c.name, avatar:c.avatar },'avatar--md')}
            <div>
              <b style="font-size:16px">${esc(c.name)}</b>
              <div class="small faint">${typeLabel} · участников: ${membersList.length}${c.owner_id?' · владелец: '+esc((userById(c.owner_id)||{}).full_name||'—'):''}</div>
              ${canEdit?`<label class="btn btn--ghost btn--sm" style="margin-top:6px;cursor:pointer">
                ${icon('image','ico-sm')} Сменить аватар
                <input type="file" id="ci-avatar" accept="image/*" hidden>
              </label>`:''}
            </div>
          </div>
          <div class="field" style="margin-top:12px"><label>Название</label>
            ${canEdit?`<input class="input" id="ci-name" value="${esc(c.name)}">`:`<div class="ci-static">${esc(c.name)||'—'}</div>`}
          </div>
          <div class="field"><label>Описание</label>
            ${canEdit?`<textarea class="input" id="ci-desc" rows="2">${esc(c.description||'')}</textarea>`:`<div class="ci-static">${esc(c.description||'—')}</div>`}
          </div>
          <div class="field"><label>Участники (${membersList.length})</label>
            <input class="input" id="ci-members-q" placeholder="Поиск по участникам" autocomplete="off" style="margin-bottom:8px">
            <div class="chat-info-members" id="ci-members-list">${membersList.map(x=>`
              <div class="chat-info-member" data-member="${esc(x.id)}" title="Открыть профиль">
                <span class="chat-info-member__av" data-mem-av="${esc(x.id)}" title="Открыть профиль">${avatarHTML(x,'avatar--sm')}</span>
                <div class="chat-info-member__meta"><b class="chat-info-member__nick" data-mem-dm="${esc(x.id)}" title="Написать (ЛС)">${esc(x.full_name)}</b><span class="small faint">${esc(ROLE_LABEL[x.role]||x.role)}</span></div>
                ${c.owner_id===x.id?'<span class="chat-role-tag chat-role-tag--owner">владелец</span>':''}
                ${canModerate && c.owner_id!==x.id ? `<button class="btn btn--ghost btn--sm" data-chat-admin="${esc(x.id)}" title="${(c.admins||[]).includes(x.id)?'Снять админа чата':'Сделать админом чата'}">${(c.admins||[]).includes(x.id)?'− админ':'+ админ'}</button>`:''}
              </div>`).join('') || '<div class="small faint">Участников нет</div>'}
            </div>
          </div>`;
        openWinModal({ narrow:true, title:'О чате', icon:'chats',
          body,
          footer: canEdit ? `<button class="btn btn--ghost" data-x>Отмена</button><button class="btn btn--primary" data-save>Сохранить</button>` : '',
          onMount:(m2,c2)=>{
            /* Клик по участнику — карточка профиля (там же «Написать») */
            /* Поиск по участникам: фильтруем по имени, нику и роли */
            const qEl = m2.querySelector('#ci-members-q');
            const listEl = m2.querySelector('#ci-members-list');
            if (qEl && listEl){
              const emptyMsg = document.createElement('div');
              emptyMsg.className = 'small faint';
              emptyMsg.textContent = 'Никого не найдено';
              emptyMsg.hidden = true;
              listEl.appendChild(emptyMsg);
              qEl.addEventListener('input', ()=>{
                const q = qEl.value.trim().toLowerCase();
                let shown = 0;
                listEl.querySelectorAll('.chat-info-member').forEach(row=>{
                  const hit = !q || row.textContent.toLowerCase().includes(q);
                  row.hidden = !hit;
                  if (hit) shown++;
                });
                emptyMsg.hidden = shown > 0;
              });
            }
            m2.querySelectorAll('.chat-info-member[data-member]').forEach(row=>{
              row.onclick = (ev)=>{
                if (ev.target.closest('[data-chat-admin]')) return;
                const av = ev.target.closest('[data-mem-av]');
                const dm = ev.target.closest('[data-mem-dm]');
                const uid2 = row.dataset.member;
                if (dm){ /* ник → ЛС, как в Telegram: сначала закрыть окно */
                  ev.stopPropagation();
                  c2();
                  setTimeout(()=>{
                    try {
                      if (typeof window.openDirectChat === 'function') window.openDirectChat(uid2);
                      else if (typeof CRM !== 'undefined' && CRM.openPersonCard) CRM.openPersonCard(uid2);
                    } catch(e){}
                  }, 180);
                  return;
                }
                /* Клик по строке или аватару — карточка профиля.
                   CRM — const в crm.js (лексический глобал), а НЕ свойство window:
                   проверять нужно typeof CRM, иначе окно профиля не открывалось. */
                try { if (typeof CRM !== 'undefined' && typeof CRM.openPersonCard === 'function') CRM.openPersonCard(uid2); } catch(e){}
              };
            });
            m2.querySelectorAll('[data-chat-admin]').forEach(btn=>btn.onclick = ()=>{
              const id2 = btn.dataset.chatAdmin;
              c.admins = c.admins || [];
              const i = c.admins.indexOf(id2);
              if (i >= 0) c.admins.splice(i,1); else c.admins.push(id2);
              saveState();
              logAudit((i>=0?'Снят админ чата: ':'Назначен админ чата: ') + ((userById(id2)||{}).full_name||id2) + ' — «' + c.name + '»', 'Чат');
              toast(i>=0?'Админ чата снят':'Назначен админ чата','ok');
              c2(); openChatInfo();
            });
            /* Смена аватара чата: выбор файла → dataURL → c.avatar, сохранение */
            const avInp = m2.querySelector('#ci-avatar');
            if (avInp){
              avInp.addEventListener('change', ()=>{
                const f = avInp.files && avInp.files[0];
                if (!f) return;
                if (!f.type.startsWith('image/')){ toast('Нужен файл изображения','err'); return; }
                /* Тот же кроппер, что и для личных аватаров */
                openAvatarCropper(f, webp => {
                  c.avatar = webp;
                  saveState();
                  logAudit(`Аватар чата обновлён: ${c.name}`, 'Чат');
                  toast('Аватар чата обновлён','ok');
                  /* Моментальное обновление шапки и списка */
                  try { renderChat(); } catch(e){}
                  try { APP.render(); } catch(e){}
                  c2(); openChatInfo();
                });
              });
            }
            if (canEdit){
              m2.querySelector('[data-x]').onclick = c2;
              m2.querySelector('[data-save]').onclick = ()=>{
                const nm = (m2.querySelector('#ci-name').value||'').trim();
                const ds = (m2.querySelector('#ci-desc').value||'').trim();
                if (!nm){ toast('Название не может быть пустым','warn'); return; }
                c.name = nm; c.description = ds; saveState();
                logAudit('Обновлена информация о чате «'+nm+'»','Чат');
                c2(); renderChat(); toast('Информация сохранена','ok');
              };
            }
          } });
      };
      /* В ЛС шапка ведёт в профиль собеседника, в группах — в «О чате» */
      const openHeadTarget = ()=>{
        if (c.type === 'direct'){
          const otherId = (c.member_ids||[]).find(id2=>id2 && id2!==u.id);
          if (otherId){
            try {
              if (typeof CRM !== 'undefined' && CRM.openPersonCard){ CRM.openPersonCard(otherId); return; }
            } catch(e){}
          }
        }
        openChatInfo();
      };
      const headAv = root.querySelector('.chat-head .avatar');
      if (headAv){
        headAv.style.cursor = 'pointer';
        headAv.title = c.type==='direct' ? 'Профиль' : 'Информация о чате';
        headAv.addEventListener('click', e=>{ e.stopPropagation(); openHeadTarget(); });
      }
      const headMeta = root.querySelector('.chat-head__meta');
      if (headMeta){
        headMeta.style.cursor = 'pointer';
        headMeta.title = c.type==='direct' ? 'Профиль' : 'Информация о чате и участники';
        headMeta.addEventListener('click', e=>{ e.stopPropagation(); openHeadTarget(); });
      }

      box.addEventListener('click', e=>{
        /* Только левая кнопка мыши: правый клик (контекстное меню) не должен
           ставить реакции и открывать меню реакций. */
        if (e.button !== 0) return;
        /* Клик по цитате ответа — скролл к исходному сообщению с подсветкой */
        const qEl = e.target.closest('.msg__quote');
        if (qEl){
          const target = box.querySelector(`.msg[data-msg="${qEl.dataset.quote}"]`);
          if (target){
            target.scrollIntoView({ block:'center', behavior:'smooth' });
            target.classList.add('msg--flash');
            setTimeout(()=>target.classList.remove('msg--flash'), 1300);
          }
          return;
        }
        /* Раскрытие длинного сообщения: подставляем полный текст плавно */
        const moreBtn = e.target.closest('.msg__more');
        if (moreBtn){
          const mid = moreBtn.dataset.mid;
          const src = S.messages.find(x=>x.id===mid);
          const cEl = moreBtn.closest('.msg') && moreBtn.closest('.msg').querySelector('.txt-c');
          if (src && cEl){
            cEl.style.transition = 'opacity .25s var(--ease)';
            cEl.style.opacity = '0';
            moreBtn.style.transition = 'opacity .2s var(--ease)';
            setTimeout(()=>{
              cEl.innerHTML = renderMentions(src.text);
              cEl.style.opacity = '1';
              moreBtn.style.opacity = '0';
              setTimeout(()=>moreBtn.remove(), 180);
            }, 220);
          }
          return;
        }
        const repBtn = e.target.closest('[data-replies]');
        if (repBtn){
          const src = repBtn.dataset.replies;
          const first = S.messages.filter(x=>x.chat_id===c.id && x.reply_to===src).sort((a,b)=>a.created_at-b.created_at)[0];
          if (first){
            const t = box.querySelector('.msg[data-msg="' + first.id + '"]');
            if (t){ t.scrollIntoView({ block:'center', behavior:'smooth' }); t.classList.add('msg--flash'); setTimeout(()=>t.classList.remove('msg--flash'), 1300); }
          }
          return;
        }
        const qk = e.target.closest('[data-quick]');
        if (qk){ applyLike(qk.closest('.msg')); return; }
        const rBtn = e.target.closest('[data-react]');
        if (rBtn){
          const [mid, em] = rBtn.dataset.react.split('|');
          const prevRect = bubblePre(mid);
          const m = S.messages.find(x=>x.id===mid);
          m.reactions = m.reactions||{};
          m.reactions[em] = m.reactions[em]||[];
          const i = m.reactions[em].indexOf(u.id);
          /* Как в ТГ: повторное нажатие на реакцию снимает её */
          if (i >= 0) m.reactions[em].splice(i,1);
          else m.reactions[em].push(u.id);
          if (!m.reactions[em].length) delete m.reactions[em];
          saveState();
          /* Точечно: аватары ↔ цифра плавно, без перерисовки ленты */
          const ids = m.reactions[em] || [];
          if (!ids.length){
            rBtn.classList.add('react-fade');
            /* Без renderChat: перерисовка ленты сдвигала скролл и все
               сообщения дёргались. Убираем только пилюлю и её строку. */
            const msgNow = rBtn.closest('.msg');
            const bNow = msgNow && msgNow.querySelector('.msg__bubble');
            const baseW = bNow && bNow.__reactBaseW;
            if (bNow) delete bNow.__reactBaseW;
            setTimeout(()=>{
              const row = rBtn.closest('.msg__reactions');
              const msgEl = rBtn.closest('.msg');
              rBtn.remove();
              /* Отступ под строку реакций снимаем классом, а не удалением
                 узла: так он уходит плавно вместе с margin-bottom. */
              if (row && !row.querySelector('.react-pill')){
                row.classList.add('is-gone');
                if (msgEl) msgEl.classList.add('msg--noreact');
                setTimeout(()=>{
                  const preNow = bubblePre(mid);
                  const wasIn = row.isConnected;
                  row.remove();
                  if (msgEl) msgEl.classList.remove('msg--noreact');
                  if (wasIn) relayoutReaction(mid, preNow);
                }, 220);
              }
              restoreInlineTime(mid);
              relayoutReaction(mid, prevRect, baseW != null ? baseW : null);
            }, 190);
          } else {
            patchReactionPill(rBtn, ids, em);
            sortReactionRow(rBtn.closest('.msg__reactions'), m);
            rBtn.classList.toggle('on', ids.includes(u.id));
            relayoutReaction(mid, prevRect);
          }
          return;
        }
        /* Групповое выделение: клик по сообщению в режиме выделения */
        if (chatSel.mode){
          const msgEl = e.target.closest('.msg');
          if (msgEl && !e.target.closest('.react-pill') && !e.target.closest('.msg__more') && !e.target.closest('.msg__replies') && !e.target.closest('.poll__opt') && !e.target.closest('.msg__audio')){
            const mid = msgEl.dataset.msg;
            chatSel.set.has(mid) ? chatSel.set.delete(mid) : chatSel.set.add(mid);
            msgEl.classList.toggle('msg--sel');
            const cnt = document.querySelector('#chat-sel-n');
            if (cnt) cnt.textContent = chatSel.set.size;
            return;
          }
        }
        /* Левый клик по сообщению ничего не открывает: меню — только по правой
           кнопке. Реакции остаются на клик по пилюле выше. */
      });

      /* Правая кнопка по сообщению: реакции смайликом, ответ, пересылка, копирование, удаление */
      box.addEventListener('contextmenu', e=>{
        /* Правый клик по опросу: отмена своего голоса. Проверяем раньше
           сообщения — опрос вложен в .msg, иначе меню сообщения перехватит. */
        const pollEl = e.target.closest('.poll[data-poll]');
        if (pollEl){
          const poll = S.polls.find(x=>x.id===pollEl.dataset.poll);
          if (poll){
            e.preventDefault(); e.stopPropagation();
            const mine = poll.options.filter(o=>(poll.votes[o]||[]).includes(u.id));
            const isAuthor = u.id === poll.user_id || u.role === 'admin';
            const whoItems = ()=>{
              /* «Кто проголосовал»: список по вариантам */
              if (poll.anonymous){ toast('Опрос анонимный — результаты видны, авторы — нет','info'); return; }
              const rows = poll.options.map(o=>{
                const us = (poll.votes[o]||[]).map(id=>{ const x=userById(id); return x?x.full_name:'—'; });
                return `<div class="row row--between" style="padding:7px 0;border-bottom:1px solid var(--border)"><span class="small">${esc(o)}</span><span class="small muted">${us.length?esc(us.join(', ')):'—'}</span></div>`;
              }).join('') || '<p class="small faint">Пока никто не голосовал</p>';
              openWinModal({ narrow:true, title:'Кто проголосовал',
                body:`<div class="stack" style="gap:2px">${rows}</div>` });
            };
            const items = [
              { label:'Кто проголосовал', icon:'clients', onClick:whoItems },
              ...(mine.length ? [{ label:'Отменить голос', icon:'x', onClick:()=>{
                  poll.options.forEach(o=>{
                    const arr = poll.votes[o] || [];
                    const i = arr.indexOf(u.id);
                    if (i >= 0) arr.splice(i,1);
                  });
                  saveState(); toast('Голос отменён','ok');
                  /* Плавно: снимаем заливку/проценты, рендер — после перехода */
                  const pv = document.querySelector('.poll[data-poll="'+poll.id+'"]');
                  if (pv){
                    const total = Object.values(poll.votes).reduce((a,v)=>a+v.length,0);
                    pv.querySelectorAll('[data-vote]').forEach(v=>{
                      const o = v.dataset.vote.slice(v.dataset.vote.indexOf('|')+1);
                      const arr = poll.votes[o] || [];
                      v.classList.toggle('voted', arr.includes(u.id));
                      const pct = total ? Math.round(arr.length/total*100) : 0;
                      const f = v.querySelector('.fill'); if (f) f.style.transform = 'scaleX(' + (pct/100) + ')';
                      const b = v.querySelector('b'); if (b) b.textContent = arr.length + ' · ' + pct + '%';
                    });
                    setTimeout(()=>{ try { renderChat(); } catch(e){} }, 320);
                  } else {
                    renderChat();
                  }
                } }] : []),
              ...(isAuthor ? [{ label:'Настройки опроса', icon:'settings', onClick:()=>{
                  const subMenuAnchors = [
                    { label: poll.anonymous ? 'Открытое голосование' : 'Анонимное голосование', icon:'eye-off',
                      keepOpen:true, onClick:(it)=>{ poll.anonymous = !poll.anonymous; saveState(); renderChat(); it.label = poll.anonymous?'Открытое голосование':'Анонимное голосование'; } },
                    { label:'Число ответов: 1', icon:'poll', checked: poll.maxVotes===1,
                      keepOpen:true, onClick:(it)=>{ poll.maxVotes=1; saveState(); renderChat(); } },
                    { label:'Число ответов: несколько', icon:'poll', checked: !poll.maxVotes,
                      keepOpen:true, onClick:(it)=>{ poll.maxVotes=0; saveState(); renderChat(); } },
                    { label:'Число ответов: до 3', icon:'poll', checked: poll.maxVotes===3,
                      keepOpen:true, onClick:(it)=>{ poll.maxVotes=3; saveState(); renderChat(); } }
                  ];
                  showDropdown(pollEl, subMenuAnchors, { x:e.clientX, y:e.clientY, force:true });
                } }] : [])
            ];
            showDropdown(pollEl, items, { x:e.clientX, y:e.clientY });
            return;
          }
        }
        const el = e.target.closest('.msg');
        if (!el) return;
        e.preventDefault(); e.stopPropagation();
        const m = S.messages.find(x=>x.id===el.dataset.msg);
        if (!m) return;
        const toggleReaction = (em)=>{
          const prevRect = bubblePre(m.id);
          {
            const mNow = box.querySelector('.msg[data-msg="' + m.id + '"]');
            const bNow = mNow && mNow.querySelector('.msg__bubble');
            if (bNow && !mNow.querySelector('.react-pill') && prevRect) bNow.__reactBaseW = prevRect.width;
          }
          m.reactions = m.reactions || {};
          m.reactions[em] = m.reactions[em] || [];
          const idx = m.reactions[em].indexOf(u.id);
          idx>=0 ? m.reactions[em].splice(idx,1) : m.reactions[em].push(u.id);
          if (!m.reactions[em].length) delete m.reactions[em];
          saveState();
          /* Точечно: без перерисовки ленты, только нужный пузырь. */
          const pill = box.querySelector('.react-pill[data-react="' + m.id + '|' + em + '"]');
          const ids = m.reactions[em] || [];
          if (!ids.length){
            if (pill){
              const msgNow = pill.closest('.msg');
              const bNow = msgNow && msgNow.querySelector('.msg__bubble');
              const baseW = bNow && bNow.__reactBaseW;
              if (bNow) delete bNow.__reactBaseW;
              pill.classList.add('react-fade');
              setTimeout(()=>{
                const row = pill.closest('.msg__reactions');
                const msgEl = pill.closest('.msg');
                pill.remove();
                if (row && !row.querySelector('.react-pill')){
                  row.classList.add('is-gone');
                  if (msgEl) msgEl.classList.add('msg--noreact');
                  setTimeout(()=>{
                    const preNow = bubblePre(m.id);
                    const wasIn = row.isConnected;
                    row.remove();
                    if (msgEl) msgEl.classList.remove('msg--noreact');
                    if (wasIn) relayoutReaction(m.id, preNow);
                  }, 220);
                }
                restoreInlineTime(m.id);
                relayoutReaction(m.id, prevRect, baseW != null ? baseW : null);
              }, 190);
            } else relayoutReaction(m.id, prevRect, null);
            return;
          }
          if (pill){
            patchReactionPill(pill, ids, em);
            sortReactionRow(pill.closest('.msg__reactions'), m);
            pill.classList.toggle('on', ids.includes(u.id));
            relayoutReaction(m.id, prevRect);
          } else {
            const msgEl = box.querySelector('.msg[data-msg="' + m.id + '"]');
            const bubble = msgEl && msgEl.querySelector('.msg__bubble');
            if (bubble){
              const foot = bubble.querySelector('.msg__foot');
              const txt = bubble.querySelector('.txt');
              let row = foot ? foot.querySelector('.msg__reactions') : bubble.querySelector(':scope > .msg__meta-row > .msg__reactions');
              if (!row){
                row = document.createElement('div');
                row.className = 'msg__reactions';
                if (foot) foot.insertBefore(row, foot.firstChild);
                else {
                  const metaRow = document.createElement('div');
                  metaRow.className = 'msg__meta-row';
                  metaRow.appendChild(row);
                  const t = txt && txt.querySelector('.time');
                  if (t){
                    t.classList.add('time--in');
                    const tm = t.closest('.msg__meta');
                    metaRow.appendChild(t);
                    if (tm && !tm.querySelector('.time')) tm.remove();
                  }
                  if (txt && txt.insertAdjacentElement) txt.insertAdjacentElement('afterend', metaRow);
                  else bubble.appendChild(metaRow);
                }
              }
              if (row) row.insertAdjacentHTML('beforeend', `<button class="react-pill on react-pill--in" data-react="${m.id}|${em}" title="Реакция ${em}">${em}<span class="react-face">${reactionFaceHtml(ids, em)}</span></button>`);
              if (msgEl) msgEl.classList.add('msg--reacting');
              relayoutReaction(m.id, prevRect);
              setTimeout(()=>{ try { window.__fitTails && window.__fitTails(bubble); } catch(e){} }, 40);
            } else {
              renderChat();
            }
          }
        };
        const repliesToThis = S.messages.filter(x=>x.chat_id===c.id && x.reply_to===m.id).sort((a,b)=>a.created_at-b.created_at);
        /* Выделенный фрагмент текста в этом сообщении (для цитаты, как в ТГ):
           читаем ПРЯМО СЕЙЧАС — клик по пункту меню сбросит выделение. */
        let selFrag = '';
        try {
          const s = String(window.getSelection ? window.getSelection() : '');
          const inside = e.target.closest('.msg__bubble');
          if (s.trim() && inside) selFrag = s.trim().slice(0, 300);
          /* Мобильный: выделение к моменту клика по пункту меню часто уже
             схлопнуто. Берём последний выделенный фрагмент этого пузыря. */
          else if (!s.trim()){
            const lf = window.__chatLastFrag;
            if (lf && lf.id === m.id) selFrag = lf.text;
            else if (inside && inside.__lastSel) selFrag = inside.__lastSel;
          }
        } catch(err){}
        const items = [
          /* Выделили текст — «Цитировать» первым пунктом, как в ТГ. */
          ...(selFrag ? [{ label:'Цитировать', icon:'copy', onClick:()=>{
              chatReplyTo = m; chatReplyTo.replyText = selFrag;
              renderChat(); const t = $('#chat-t', root); if (t) { t.focus(); }
              toast('Фрагмент будет процитирован в ответе','info');
            } }] : []),
          ...(m.user_id!==u.id ? [{ label:'Ответить лично', icon:'chats', onClick:()=>{
              if (m.user_id) openDirectChat(m.user_id);
            } }] : []),
          { label:'Выделить', icon:'check-c', onClick:()=>{
              if (!chatSel.mode){ chatSel.set.clear(); chatSel.mode = true; }
              chatSel.set.add(m.id);
              const el = document.querySelector('.msg[data-msg="'+m.id+'"]');
              if (el) el.classList.add('msg--sel');
              showSelBar();
              toast('Выделяйте сообщения кликом — и пересылайте или удаляйте','info');
            } },
          { label:'Ответить', icon:'chev-l', onClick:()=>{
              chatReplyTo = m;
              if (selFrag && selFrag.length) chatReplyTo.replyText = selFrag;
              else delete chatReplyTo.replyText;
              renderChat(); const t = $('#chat-t', root); if (t) t.focus();
            } },
          ...(m.user_id===u.id ? [{ label:'Редактировать', icon:'edit', onClick:()=>{
              chatEditMsg = m; chatReplyTo = null; renderChat();
              const t = $('#chat-t', root); if (t){ t.focus(); t.setSelectionRange(t.value.length, t.value.length); }
            } }] : []),
          ...(repliesToThis.length ? [{ label:`Посмотреть ответы (${repliesToThis.length})`, icon:'chev-r', onClick:()=>{
              const t = box.querySelector('.msg[data-msg="' + repliesToThis[0].id + '"]');
              if (t){ t.scrollIntoView({ block:'center', behavior:'smooth' }); t.classList.add('msg--flash'); setTimeout(()=>t.classList.remove('msg--flash'), 1300); }
            } }] : []),
          { label:'Копировать ссылку', icon:'copy', onClick:()=>{
              const url = location.origin + location.pathname + '#/chats/' + m.chat_id + '/' + m.id;
              const done = ()=> toast('Ссылка на сообщение скопирована','ok');
              const fallback = ()=>{
                const ta = document.createElement('textarea');
                ta.value = url; ta.style.position='fixed'; ta.style.opacity='0';
                document.body.appendChild(ta); ta.select();
                try { document.execCommand('copy'); } catch(e){}
                ta.remove(); done();
              };
              if (navigator.clipboard && navigator.clipboard.writeText){
                navigator.clipboard.writeText(url).then(done, fallback);
              } else fallback();
            } },
          { label:'Переслать…', icon:'send', onClick:()=>openForwardMenu(m) },
          ...(m.pinned
            ? [{ label:'Открепить сообщение', icon:'pin', onClick:()=>{
                m.pinned = false; m.pinned_until = null; saveState(); renderChat();
                toast('Сообщение откреплено','ok');
              } }]
            : [{ label:'Закрепить', icon:'pin', children: [['навсегда', 0], ['на сутки', 86400000], ['на неделю', 7*86400000], ['на месяц', 30*86400000]].map(([word, ms]) => ({
                label: word.charAt(0).toUpperCase() + word.slice(1), icon:'pin', onClick:()=>{
                  m.pinned = true; m.pinned_at = Date.now(); m.pinned_until = ms ? Date.now() + ms : null;
                  saveState();
                  try { pushChatAction(`${u.full_name} закрепил(а) сообщение`); } catch(e){}
                  toast('Сообщение закреплено на ' + word,'ok'); renderChat();
                }
              })) }]),

          { label:'Копировать текст', icon:'copy', onClick:()=>{
              try { navigator.clipboard.writeText(m.text||''); toast('Текст скопирован','ok'); }
              catch(err){ toast('Не удалось скопировать','err'); }
            } },
          '-',
          { label:'Данные о сообщении', icon:'info', onClick:()=>{
              const fmt2 = ts => new Date(ts).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
              const names = ids => (ids||[]).filter(Boolean).map(id=>{ const x=userById(id); return x?x.full_name:'—'; });
              const own = m.user_id === u.id;
              const del = names(m.deliveredTo);
              const read = names(m.readBy);
              const rows = [];
              rows.push(`<p class="small faint">${own?'Отправлено':'Получено'} · ${fmt2(m.created_at)}</p>`);
              if (own){
                if (del.length) rows.push(`<div class="dd__info-row"><b>Доставлено (${del.length})</b></div><div class="dd__info-names">${esc(del.slice(0,15).join(', '))}${del.length>15?' и ещё '+(del.length-15):''}</div>`);
                /* Кто НЕ прочитал: получатели минус прочитавшие */
                const recipients = (m.deliveredTo||[]).filter(id2=>!((m.readBy||[]).includes(id2)));
                const notRead = names(recipients);
                rows.push(read.length
                  ? `<div class="dd__info-row"><b>Прочитано (${read.length})</b> · ${icon('checks','ico-sm')}</div><div class="dd__info-names">${esc(read.slice(0,15).join(', '))}${read.length>15?' и ещё '+(read.length-15):''}</div>`
                  : `<div class="dd__info-row"><b>Прочитано</b></div><div class="dd__info-names">ещё никем</div>`);
                if (notRead.length) rows.push(`<div class="dd__info-row"><b>Не прочитали (${notRead.length})</b></div><div class="dd__info-names">${esc(notRead.slice(0,15).join(', '))}${notRead.length>15?' и ещё '+(notRead.length-15):''}</div>`);
              } else {
                if (read.length) rows.push(`<div class="dd__info-row"><b>Прочитано (${read.length})</b></div><div class="dd__info-names">${esc(read.slice(0,15).join(', '))}${read.length>15?' и ещё '+(read.length-15):''}</div>`);
              }
              const ract = m.reactions ? Object.entries(m.reactions).filter(([,us])=>us.length) : [];
              if (ract.length){
                rows.push('<div class="dd__info-row" style="margin-top:6px"><b>Реакции</b></div>');
                ract.forEach(([em,us])=>{
                  const nm = us.map(id2=>{ const x=userById(id2); return x?x.full_name:'—'; });
                  rows.push(`<div class="dd__info-names" style="margin-bottom:4px">${em} · ${us.length} — ${esc(nm.slice(0,10).join(', '))}${nm.length>10?' и ещё '+(nm.length-10):''}</div>`);
                });
              } else {
                rows.push('<div class="dd__info-names">Реакций пока нет</div>');
              }
              openWinModal({ narrow:true, title:'Данные о сообщении',
                body:`<div class="dd__info" style="gap:3px">${rows.join('')}</div>` });
            } }
        ];
        if (m.user_id===u.id || canModerate) items.push('-', { label:'Удалить сообщение', icon:'trash', danger:true, onClick:()=>{
          animateMsgsOut([m.id], ()=>{
            S.messages = S.messages.filter(x=>x.id!==m.id);
            logAudit(`Сообщение удалено в «${c.name}»`,'Чат'); saveState(); renderChat();
            try { refreshDraftPreview(); rerenderChatList(); } catch(e){}
          });
        }});
        const dd = showDropdown(el, items, { x:e.clientX, y:e.clientY, emojis: EMOJI_SET, onEmoji: toggleReaction });
        /* Данные о сообщении (как в WhatsApp): время, доставлено, прочитано */
        if (dd){
          const fmt2 = ts => new Date(ts).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
          const names = ids => (ids||[]).filter(Boolean).map(id=>{ const x=userById(id); return x?x.full_name:'—'; });
          const del = names(m.deliveredTo), read = names(m.readBy);
          const own = m.user_id === u.id;
          const rows = [];
          rows.push(`<span class="dd__info-time">${own?'Отправлено':'Получено'} · ${fmt2(m.created_at)}</span>`);
          if (own){
            if (del.length) rows.push(`<span class="dd__info-row"><b>Доставлено (${del.length})</b></span><span class="dd__info-names">${esc(del.slice(0,12).join(', '))}${del.length>12?' и ещё '+(del.length-12):''}</span>`);
            if (read.length) rows.push(`<span class="dd__info-row"><b>Прочитано (${read.length})</b> · ${icon('checks','ico-sm')}</span><span class="dd__info-names">${esc(read.slice(0,12).join(', '))}${read.length>12?' и ещё '+(read.length-12):''}</span>`);
            else rows.push(`<span class="dd__info-row"><b>Прочитано</b></span><span class="dd__info-names">ещё никем</span>`);
          } else {
            if (read.length) rows.push(`<span class="dd__info-row"><b>Прочитано (${read.length})</b></span><span class="dd__info-names">${esc(read.slice(0,12).join(', '))}${read.length>12?' и ещё '+(read.length-12):''}</span>`);
          }
          /* Реакции в данных о сообщении (как в ТГ) */
          {
            const ract = m.reactions ? Object.entries(m.reactions).filter(([,us])=>us.length) : [];
            if (ract.length){
              rows.push('<span class="dd__info-row"><b>Реакции</b> · ' + icon('smile','ico-sm') + '</span>');
              ract.forEach(([em,us])=>{
                const nm = us.map(id2=>{ const x=userById(id2); return x?x.full_name:'—'; });
                rows.push(`<span class="dd__info-names">${em} · ${us.length} — ${esc(nm.slice(0,8).join(', '))}${nm.length>8?' и ещё '+(nm.length-8):''}</span>`);
              });
            }
          }
          dd.insertAdjacentHTML('afterbegin', `<div class="dd__info">${rows.join('')}</div>`);
        }
      });
       /* Двойной клик по сообщению: поставить/убрать реакцию 👍 с анимацией */
    const bubblePre = (mid) => {
      const el = box && box.querySelector('.msg[data-msg="' + mid + '"] .msg__bubble');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { width: r.width, height: r.height };
    };
    const relayoutReaction = (mid, pre, shrinkTo) => {
      const msgEl = box && box.querySelector('.msg[data-msg="' + mid + '"]');
      const bubble = msgEl && msgEl.querySelector('.msg__bubble');
      if (!bubble) return;
      const r = pre || bubble.getBoundingClientRect();
      const map = new Map([[bubble, { width: r.width, height: r.height }]]);
      const shrinkMap = shrinkTo !== undefined ? new Map([[bubble, shrinkTo]]) : null;
      layoutMessageMeta(box, true, map, shrinkMap);
    };
    const rerenderKeepScroll = ()=>{
      const sc = box ? box.scrollTop : 0;
      const wasBottom = box ? (box.scrollHeight - box.scrollTop - box.clientHeight) < 90 : false;
      renderChat();
      const nb = $('#chat-msgs', root);
      if (nb){ nb.scrollTop = wasBottom ? nb.scrollHeight : sc; }
    };
    /* Быстрый лайк 👍: двойной клик/тап или кнопка при наведении */
    let suppressLikeUntil = 0;
    const applyLike = (el2)=>{
      if (!el2) return;
      const mm = S.messages.find(x=>x.id===el2.dataset.msg);
      if (!mm) return;
      const prevRect = bubblePre(mm.id);
      {
        const mNow = box.querySelector('.msg[data-msg="' + mm.id + '"]');
        const bNow = mNow && mNow.querySelector('.msg__bubble');
        if (bNow && !mNow.querySelector('.react-pill') && prevRect) bNow.__reactBaseW = prevRect.width;
      }
      mm.reactions = mm.reactions || {};
      const arr = mm.reactions['👍'] = mm.reactions['👍'] || [];
      const i = arr.indexOf(u.id);
      if (i >= 0) arr.splice(i,1); else arr.push(u.id);
      if (!arr.length) delete mm.reactions['👍'];
      saveState();
      try { if (navigator.vibrate) navigator.vibrate(12); } catch(err){}
      const pill = el2.querySelector('.react-pill[data-react="' + mm.id + '|👍"]');
      if (arr.length && pill){
        patchReactionPill(pill, arr, '👍');
        sortReactionRow(pill.closest('.msg__reactions'), mm);
        pill.classList.toggle('on', arr.includes(u.id));
        relayoutReaction(mm.id, prevRect);
      } else if (!arr.length && pill){
        const bubbleBase = el2.querySelector('.msg__bubble');
        const baseW = bubbleBase && bubbleBase.__reactBaseW;
        if (bubbleBase) delete bubbleBase.__reactBaseW;
        pill.classList.add('react-fade');
        el2.classList.add('msg--reacting');
        setTimeout(()=>{
          const row = pill.closest('.msg__reactions');
          pill.remove();
          if (row && !row.querySelector('.react-pill')){
            row.classList.add('is-gone');
            el2.classList.add('msg--noreact');
            setTimeout(()=>{
              const preNow = bubblePre(mm.id);
              const wasIn = row.isConnected;
              row.remove();
              el2.classList.remove('msg--noreact');
              if (wasIn) relayoutReaction(mm.id, preNow);
            }, 220);
          }
          restoreInlineTime(mm.id);
          relayoutReaction(mm.id, prevRect, baseW != null ? baseW : null);
        }, 190);
      } else if (arr.length){
        /* Первая реакция: достраиваем строку реакций на месте, без перерисовки
           всей ленты — иначе на телефоне двойной тап мерцал и терял тап. */
        const bubble = el2.querySelector('.msg__bubble');
        if (bubble){
          /* Реакции всегда у левого края. У текстовых сообщений — отдельная
             строка .msg__meta-row под текстом (время переезжает в неё справа),
             у файлов и голосовых — в существующий подвал .msg__foot. */
          const foot = bubble.querySelector('.msg__foot');
          const txt = bubble.querySelector('.txt');
          let row = foot ? foot.querySelector('.msg__reactions') : bubble.querySelector(':scope > .msg__meta-row > .msg__reactions');
          if (!row){
            row = document.createElement('div');
            row.className = 'msg__reactions';
            if (foot){
              foot.insertBefore(row, foot.firstChild);
            } else {
              const metaRow = document.createElement('div');
              metaRow.className = 'msg__meta-row';
              metaRow.appendChild(row);
              const t = txt && txt.querySelector('.time');
              if (t){
                t.classList.add('time--in');
                const m = t.closest('.msg__meta');
                metaRow.appendChild(t);
                if (m && !m.querySelector('.time')) m.remove();
              }
              if (txt && txt.insertAdjacentElement) txt.insertAdjacentElement('afterend', metaRow);
              else bubble.appendChild(metaRow);
            }
          }
          if (row) row.insertAdjacentHTML('beforeend',
            `<button class="react-pill on react-pill--in" data-react="${mm.id}|👍" title="Реакция 👍">👍<span class="react-face">${reactionFaceHtml(arr, '👍')}</span></button>`);
          el2.classList.add('msg--reacting');
          relayoutReaction(mm.id, prevRect);
          setTimeout(()=>{ try { window.__fitTails && window.__fitTails(bubble); } catch(e){} }, 40);
        } else {
          rerenderKeepScroll();
        }
      } else {
        rerenderKeepScroll();
        relayoutReaction(mm.id, prevRect);
      }
      setTimeout(()=>el2.classList.remove('msg--reacting'), 1300);
    };
    /* Запоминаем выделенный фрагмент вместе с id сообщения: к моменту клика
       по пункту меню выделение уже схлопнуто, и без запаса цитата брала
       весь текст пузыря. */
    document.addEventListener('selectionchange', ()=>{
      try {
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed) return;
        const node = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
        const msgEl = node && node.closest && node.closest('.msg');
        const txt = sel.toString().trim();
        if (msgEl && txt) window.__chatLastFrag = { id: msgEl.dataset.msg, text: txt.slice(0, 300) };
        if (msgEl) msgEl.__lastSel = txt.slice(0, 300);
      } catch(err){}
    });
    /* Клик по цитате выделяет в исходном сообщении ровно процитированный
       фрагмент, а не весь пузырь. capture — чтобы прежний обработчик,
       выделявший сообщение целиком, не перебил выделение. */
    box.addEventListener('click', e=>{
      const q = e.target.closest('.msg__quote');
      if (!q) return;
      const src = document.querySelector('.msg[data-msg="' + q.dataset.quote + '"]');
      if (!src) return;
      const frag = (q.querySelector('span')?.textContent || '').trim();
      const txt = src.querySelector('.txt');
      if (!frag || !txt) return;
      e.preventDefault(); e.stopPropagation();
      const needle = frag.slice(0, 24);
      const walker = document.createTreeWalker(txt, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())){
        const i = n.textContent.indexOf(needle);
        if (i < 0) continue;
        const r = document.createRange();
        r.setStart(n, i);
        r.setEnd(n, Math.min(n.textContent.length, i + frag.length));
        const sel = window.getSelection();
        sel.removeAllRanges(); sel.addRange(r);
        /* Подсветка: рамка поверх выделенного фрагмента, чтобы было видно,
           что именно процитировано. */
        try {
          const bubble = src.querySelector('.msg__bubble');
          if (bubble){
            const br = bubble.getBoundingClientRect();
            [...r.getClientRects()].forEach(rc => {
              const d = document.createElement('div');
              d.className = 'quote-hl';
              d.style.cssText = `left:${rc.left-br.left}px;top:${rc.top-br.top}px;width:${rc.width}px;height:${rc.height}px`;
              bubble.appendChild(d);
              setTimeout(()=>{ try { d.remove(); } catch(e){} }, 2400);
            });
          }
        } catch(e){}
        src.scrollIntoView({ block:'center', behavior:'smooth' });
        break;
      }
    }, true);
    box.addEventListener('dblclick', e=>{
      if (chatSel.mode || Date.now() < suppressLikeUntil) return;
      const el2 = e.target.closest('.msg');
      if (!el2) return;
      if (e.target.closest('.react-pill') || e.target.closest('.msg__more') || e.target.closest('.msg__replies')
          || e.target.closest('.poll__opt') || e.target.closest('a') || e.target.closest('.msg__audio')) return;
      applyLike(el2);
    });
    /* Мобильный: двойной тап по сообщению ставит 👍 (с вибрацией) */
    let lastTapT = 0, lastTapId = null;
    box.addEventListener('touchend', e=>{
      if (chatSel.mode) return;
      const el2 = e.target.closest('.msg');
      if (!el2) return;
      if (e.target.closest('.react-pill, .msg__more, .msg__replies, .poll__opt, a, .msg__audio, .msg-quick')) return;
      const now = Date.now();
      const id = el2.dataset.msg;
      /* Сравниваем по id: после точечной правки узел мог быть пересоздан. */
      if (now - lastTapT < 320 && id && lastTapId === id){
        applyLike(document.querySelector('.msg[data-msg="' + id + '"]') || el2);
        suppressLikeUntil = Date.now() + 700;
        lastTapT = 0; lastTapId = null;
      } else { lastTapT = now; lastTapId = id; }
    }, { passive: true });
    };

    /* Пересылка: выбор ОДНОГО ИЛИ НЕСКОЛЬКИХ чатов-получателей */
    const openForwardMenu = (m)=>{
      const targets = noDemo(S.chats).filter(t=>t.id!==m.chat_id && t.is_active!==false);
      if (!targets.length){ toast('Нет других чатов для пересылки','info'); return; }
      openWinModal({ narrow:true, title:'Переслать сообщение',
        body:`<div class="fwd-list">${targets.map(t=>`
            <label class="fwd-item"><input type="checkbox" value="${t.id}">
              <span class="fwd-item__name">${esc(t.name)}</span>
            </label>`).join('')}</div>
          <p class="small faint" style="margin:8px 2px 0">Можно выбрать несколько чатов</p>`,
        footer:`<button class="btn btn--ghost" data-x>Отмена</button>
                <button class="btn btn--primary" data-go>Переслать</button>`,
        onMount:(mm, close)=>{
          mm.querySelector('[data-x]').onclick = close;
          mm.querySelector('[data-go]').onclick = ()=>{
            const ids = [...mm.querySelectorAll('.fwd-item input:checked')].map(i=>i.value);
            if (!ids.length){ toast('Выберите хотя бы один чат','err'); return; }
            ids.forEach(id=>{ const t = S.chats.find(x=>x.id===id); if (t) forwardTo(m, t, true); });
            saveState();
            const n = ids.length, w = (n%10===1 && n%100!==11) ? 'чат' : ((n%10>=2 && n%10<=4) && !(n%100>=12 && n%100<=14) ? 'чата' : 'чатов');
            toast(`Переслано в ${n} ${w}`,'ok');
            close();
            if (ids.includes(curChat)) renderChat();
          };
        } });
    };
    /* Пересылка нескольких выделенных сообщений */
    const openForwardList = (msgs)=>{
      const fromChat = msgs[0] && msgs[0].chat_id;
      const targets = noDemo(S.chats).filter(t=>t.id!==fromChat && t.is_active!==false);
      if (!targets.length){ toast('Нет других чатов для пересылки','info'); return; }
      openWinModal({ narrow:true, title:`Переслать сообщений: ${msgs.length}`,
        body:`<div class="fwd-list">${targets.map(t=>`
            <label class="fwd-item"><input type="checkbox" value="${t.id}">
              <span class="fwd-item__name">${esc(t.name)}</span>
            </label>`).join('')}</div>
          <p class="small faint" style="margin:8px 2px 0">Можно выбрать несколько чатов</p>`,
        footer:`<button class="btn btn--ghost" data-x>Отмена</button>
                <button class="btn btn--primary" data-go>Переслать</button>`,
        onMount:(mm, close)=>{
          mm.querySelector('[data-x]').onclick = close;
          mm.querySelector('[data-go]').onclick = ()=>{
            const ids = [...mm.querySelectorAll('.fwd-item input:checked')].map(i=>i.value);
            if (!ids.length){ toast('Выберите хотя бы один чат','err'); return; }
            ids.forEach(id=>{ const t = S.chats.find(x=>x.id===id); if (!t) return;
              msgs.forEach(m=>{
                S.messages.push({ id:uid(), chat_id:t.id, user_id:u.id, text:m.text||'', type:'text',
                  created_at:Date.now(), reactions:{}, file:m.file?{...m.file}:undefined,
                  forwarded_from:{ user_id:m.user_id, chat_id:m.chat_id } });
              });
            });
            saveState();
            const n = ids.length, w = (n%10===1 && n%100!==11) ? 'чат' : ((n%10>=2 && n%10<=4) && !(n%100>=12 && n%100<=14) ? 'чата' : 'чатов');
            toast(`Переслано в ${n} ${w} (${msgs.length} сообщ.)`,'ok');
            close();
            if (ids.includes(curChat)) renderChat();
          };
        } });
    };
    const forwardTo = (m, target, silent)=>{
      S.messages.push({ id:uid(), chat_id:target.id, user_id:u.id, text:m.text||'', type:'text',
        created_at:Date.now(), reactions:{}, forwarded_from:{ user_id:m.user_id, chat_id:m.chat_id } });
      if (!silent) saveState();
      if (!silent) toast(`Переслано в «${target.name}»`,'ok');
      if (!silent && curChat===target.id) renderChat();
    };

    const pollHTML = (p, u2)=>{
      const totalVotes = Object.values(p.votes).reduce((a,v)=>a+v.length,0);
      const pBadges = `<span class="poll__badges">${p.anonymous?`<span class="poll__badge">${icon('eye-off','ico-sm')} анонимно</span>`:`<span class="poll__badge">${icon('clients','ico-sm')} открыто</span>`}<span class="poll__badge">${p.maxVotes===1?'один ответ':(p.maxVotes>1?`до ${p.maxVotes} ответов`:'несколько ответов')}</span></span>`;
      return `<div class="poll" data-poll="${p.id}"><b class="small">${esc(p.question)}</b>${pBadges}
        ${p.options.map(o=>{
          const n = (p.votes[o]||[]).length;
          const pct = totalVotes?Math.round(n/totalVotes*100):0;
          const voted = (p.votes[o]||[]).includes(u2.id);
          return `<div class="poll__opt ${voted?'voted':''}" data-vote="${p.id}|${esc(o)}"><span class="fill" style="transform:scaleX(${pct/100})"></span><span>${esc(o)}<span class="poll__check">${icon('check-c','ico-sm')}</span><b>${n} · ${pct}%</b></span></div>`;
        }).join('')}</div>`;
    };
    /* Голосование в опросах + клик по аватару → профиль пользователя */
    root.addEventListener('click', e=>{
      const vote = e.target.closest('[data-vote]');
      if (vote){
        const [pid, opt] = vote.dataset.vote.split('|');
        const poll = S.polls.find(x=>x.id===pid);
        if (poll && !poll.votes[opt]?.includes(u.id)){
          const maxV = poll.maxVotes || 0;
          if (maxV > 0){
            const my = poll.options.filter(o=>(poll.votes[o]||[]).includes(u.id)).length;
            if (my >= maxV){
              toast(`Можно выбрать не более ${maxV} ${maxV===1?'ответа':'ответов'}`, 'warn');
              return;
            }
          }
          poll.votes[opt] = poll.votes[opt] || [];
          poll.votes[opt].push(u.id);
          saveState();
          /* Плавное отражение голоса: подсветка без резкой перерисовки */
          vote.classList.add('voted','voted-now');
          const fill = vote.querySelector('.fill');
          if (fill){
            const tot = Object.values(poll.votes).reduce((a,v)=>a+v.length,0);
            const pct = tot ? Math.round((poll.votes[opt]||[]).length / tot * 100) : 0;
            fill.style.transform = 'scaleX(' + (pct/100) + ')';
          }
          setTimeout(()=>{ try { renderChat(); } catch(e){} }, 460);
        }
        return;
      }
      /* Режим выделения сообщений: клики ВНУТРИ сообщения (ник, аватар,
         упоминания, артефакты) не открывают ЛС/карточки — переключение
         выделения уже обработал box-обработчик (он глубже и срабатывает
         раньше при всплытии). Голосование в опросах остаётся доступным. */
      if (chatSel && chatSel.mode && e.target.closest('.msg') && !e.target.closest('[data-vote]')) return;
      const roleTag = e.target.closest('[data-mention-role]');
      if (roleTag){
        const rt = ROLE_TAGS.find(x => x.role === roleTag.dataset.mentionRole);
        /* Обработчик живёт вне renderChat — чат берём по curChat, а не по `c` */
        const chRole = S.chats.find(x => x.id === curChat);
        if (rt && chRole){
          /* Тег читается как «все менеджеры» — показываем всех с этой ролью
             на платформе (демо-персоны исключаем), а не только участников чата. */
          const ids = noDemo(S.users).filter(x => x && x.role === rt.role).map(x => x.id);
          const rows = ids.length
            ? ids.map(id2 => { const x = userById(id2); return `<div class="row" style="gap:9px;padding:6px 0">${avatarHTML(x,'avatar--sm')}<span style="flex:1;min-width:0"><b class="small">${esc(x.full_name)}</b><div class="cell-sub">${esc(ROLE_LABEL[x.role]||'')}</div></span></div>`; }).join('')
            : `<p class="small faint">В чате нет участников с ролью «${esc(ROLE_LABEL[rt.role]||rt.role)}»</p>`;
          openWinModal({ narrow:true, title:'Упоминание роли: @' + rt.label, body:`<div class="stack" style="gap:2px">${rows}</div>` });
        }
        return;
      }
      const mnt = e.target.closest('[data-mention]');
      if (mnt){
        const un = mnt.dataset.mention;
        const tu = S.users.find(x=>x.username===un || x.full_name===un);
        if (tu) openDirectChat(tu.id);
        return;
      }
      /* Карточки-артефакты: контакт открывает ЛС, заказ — карточку заказа */
      const hashEl = e.target.closest('[data-hash-kind]');
      if (hashEl){
        const kind = hashEl.dataset.hashKind, id = hashEl.dataset.hashId;
        if (kind === 'order'){
          const o = S.orders.find(x => x.id === id);
          if (!o || !orderVisible(o)){ toast('Нет доступа к этому заказу', 'err'); return; }
          if (window.CRM && CRM.openOrderDetail) CRM.openOrderDetail(o.id);
        } else if (kind === 'client' || kind === 'executor'){
          if (kind === 'client' && !canSeeClientLinks){ toast('Нет доступа к клиентам', 'err'); return; }
          if (kind === 'executor' && !canSeeExecutorLinks){ toast('Нет доступа к исполнителям', 'err'); return; }
          const person = S.users.find(x => x.id === id && x.role === kind);
          if (person && typeof CRM !== 'undefined' && CRM.openPersonCard) CRM.openPersonCard(person.id, kind);
        }
        return;
      }
      const artC = e.target.closest('[data-contact]');
      if (artC){
        const pu = userById(artC.dataset.contact);
        if (pu) openDirectChat(pu.id);
        return;
      }
      const artO = e.target.closest('[data-order-ref]');
      if (artO){
        const ref = artO.dataset.orderRef;
        const o2 = S.orders.find(x=>x.order_id===ref) || S.orders.find(x=>x.id===ref);
        if (!o2){ toast('Заказ не найден','err'); return; }
        /* Доступ только участникам процесса: клиент(ы), исполнители,
           менеджер заказа, админ/топ-менеджер. Чужие — не перейдут по ссылке. */
        const me2 = user();
        const allowed = ['admin','top_manager'].includes(me2.role)
          || o2.client_id === me2.id
          || (o2.client_ids||[]).includes(me2.id)
          || (o2.executors||[]).some(x => x.uid === me2.id)
          || o2.manager_id === me2.id;
        if (!allowed){ toast('Нет доступа: вы не участник этого заказа','err'); return; }
        if (window.CRM && CRM.openOrderDetail) CRM.openOrderDetail(o2.id);
        return;
      }
      const av = e.target.closest('[data-av-uid]');
      if (av){
        /* В режиме выделения клик по АВАТАРУ ГРУППЫ (он вне .msg, box-обработчик
           его не тоглит) выделяет все сообщения группы — вся группа считается
           частью выделения, ЛС не открывается. */
        if (chatSel && chatSel.mode){
          const grp = e.target.closest('.msg-group');
          if (grp){
            grp.querySelectorAll('.msg[data-msg]').forEach(mEl => {
              const mid = mEl.dataset.msg;
              chatSel.set.has(mid) ? chatSel.set.delete(mid) : chatSel.set.add(mid);
              mEl.classList.toggle('msg--sel');
            });
            const cntN = document.querySelector('#chat-sel-n');
            if (cntN) cntN.textContent = chatSel.set.size;
            return;
          }
        }
        const pu = userById(av.dataset.avUid);
        if (pu) openDirectChat(pu.id);
      }
    });

    const chatKey = c => {
      if (c.pinned) return 'pin';
      if (c.type==='direct') return 'direct';
      if (c.type==='group') return 'group';
      if (c.type==='order') return 'order';
      return 'other';
    };
    const CHAT_SECS = [
      { key:'pin',    label:'Закреплённые' },
      { key:'direct', label:'Личные сообщения' },
      { key:'group',  label:'Группы' },
      { key:'order',  label:'Заказы' },
      { key:'other',  label:'Рабочие чаты' }
    ];
    const groupChats = list => {
      const byKey = {};
      list.forEach(c=>{ (byKey[chatKey(c)] = byKey[chatKey(c)] || []).push(c); });
      const secs = [];
      CHAT_SECS.forEach(sec=>{
        const arr = byKey[sec.key] || [];
        if (!arr.length) return;
        arr.sort((a,b)=>((b.pinned?1:0)-(a.pinned?1:0)) || (lastMsgAt(b)-lastMsgAt(a)));
        secs.push({ key:sec.key, label:sec.label });
        arr.forEach(c=>secs.push({ key:sec.key, chat:c }));
      });
      return secs;
    };
    const lastMsgAt = c => {
      const last = S.messages.filter(m=>m.chat_id===c.id).slice(-1)[0];
      return last ? last.created_at : (c.created_at||0);
    };
    /* Черновик сообщения для чата (как в ТГ): показываем в превью
       вместо последнего сообщения, если текст ещё не отправлен. */
    const chatDraftText = c => {
      try { return sessionStorage.getItem('chatDraft_' + c.id) || ''; } catch(e){ return ''; }
    };
    /* Список чатов в левой колонке: обычные секции или пустое состояние архива
       (заголовок, пояснение, кнопка назад), как в ТГ. */
    const archListInner = (isArch, list) => {
      const items = groupChats(list).map(x=>{
        if (x.chat) return chatItemHtml(x.chat);
        return `<div class="chat-sec" data-sec="${x.key}">${esc(x.label)}</div>`;
      }).join('');
      if (items) return items;
      if (!isArch) return `<div class="empty">${icon('chats')}<span>Чатов пока нет</span></div>`;
      return `<div class="chat-empty-arch">
        <span class="chat-empty-arch__ico">${icon('archive')}</span>
        <b>В архиве пока пусто</b>
        <p>Сюда попадают чаты, которые вы убрали из списка. Вернуть чат можно в любой момент.</p>
        <button type="button" class="btn btn--ghost btn--sm" id="chat-empty-arch-back">${icon('chats','ico-sm')} Ко всем чатам</button>
      </div>`;
    };
    const chatItemHtml = c => {
      const last = S.messages.filter(m=>m.chat_id===c.id).slice(-1)[0];
      const un = chatUnreadUI(c, u.id);
      return `<div class="chat-item ${c.id===curChat?'on':''} ${c.pinned?'is-pinned':''}" data-ch="${c.id}">
        ${avatarHTML({ full_name:c.name, avatar:c.avatar, is_online:c.type==='corporate' },'avatar--sm')}
        <div class="chat-item__meta">
          <div class="t"><b>${c.pinned?`<span class="chat-item__pin" title="Закреплён">${icon('pin','ico-sm')}</span>`:''}${esc(c.name)}</b><time>${last?fmtTime(last.created_at):''}</time></div>
          <div class="p">${chatItemPreviewHtml(c)}</div>
        </div>
        ${c.soundOff?`<span class="chat-item__mute" title="Уведомления выключены">${icon('bell','ico-sm')}<svg class="chat-item__mute-slash" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.9 1.9 14.1 14.1"/></svg></span>`:''}
        ${un.mentioned?`<span class="chat-item__at" title="${un.replyToMe?'Ответ на ваше сообщение':'Вас упомянули'}">${icon('at-sign','ico-sm')}</span>`:''}
        ${un.count?`<span class="chat-item__unread">${un.count}</span>`:(un.dot?`<span class="chat-item__unread chat-item__unread--dot" title="Непрочитанный"></span>`:'')}
      </div>`;
    };

    root.innerHTML = `
      <div class="page-head" style="margin-bottom:12px"><div><h2>Чаты</h2><div class="sub">Корпоративные, заказные, групповые и чаты компаний</div></div>
        <div class="page-actions">
          <button class="iconbtn qa-iconbtn" id="btn-chat-search" title="Поиск по сообщениям">${icon('search')}</button>
          <button class="iconbtn qa-iconbtn" id="btn-new-chat" title="Новый чат">${icon('user-plus')}</button>
          <button class="iconbtn qa-iconbtn" id="btn-new-group" title="Новая группа">${icon('users')}</button>
          <button class="btn btn--primary" id="btn-broadcast" style="display:none">${icon('send')} <span class="bc-full">Массовое сообщение</span><span class="bc-short">Рассылка</span></button>
        </div></div>
      <div class="chat-search-panel" id="chat-search-panel" hidden>
        <div class="chat-search-row">
          ${icon('search','ico-lg')}
          <input id="chat-search-input" class="input" placeholder="Поиск по сообщениям…" autocomplete="off">
          <button class="iconbtn" id="chat-search-clear" title="Очистить">${icon('x')}</button>
        </div>
        <div class="chat-search-results" id="chat-search-results"></div>
      </div>
      <div class="chats-layout">
        <div class="chat-list">
          <div class="chat-filter-row">
            <button class="chip ${archMode?'':'on'}" id="chat-f-all">${icon('chats','ico-sm')} Все</button>
            <button class="chip ${archMode?'on':''}" id="chat-f-arch">${icon('archive','ico-sm')} Архив</button>
          </div>
          <div class="chat-list__scroll">
          ${archListInner(archMode, chats())}
        </div></div>
        <div class="chat-main" id="chat-main"></div>
      </div>`;

    /* Анимация закрепления: класс ставится на контейнер, который создаётся
       только что, иначе предыдущий узел удаляется вместе с анимацией. */
    if (window.__chatPinAnim){
      const host0 = root.querySelector('.chat-list__scroll');
      if (host0){ host0.classList.add(window.__chatPinAnim); window.__chatPinAnim = null; }
    }

    fitChats();
    requestAnimationFrame(fitChats);
    if (window.__fitChatsHandler) window.removeEventListener('resize', window.__fitChatsHandler);
    window.__fitChatsHandler = fitChats;
    window.addEventListener('resize', fitChats);
    window.addEventListener('resize', () => {
      const lay = root.querySelector('.chats-layout');
      const wasList = !!(lay && lay.classList.contains('chats-layout--withlist'));
      try { mobilePane(isMobileChats() ? wasList : false); } catch(e){}
    });

    const bindArchFilter = ()=>{
      const fAll = $('#chat-f-all', root), fArch = $('#chat-f-arch', root);
      if (!fAll || !fArch) return;
      const apply = ()=>{
        fAll.classList.toggle('on', !archMode);
        fArch.classList.toggle('on', archMode);
        curList = chats();
        if (!curList.some(c=>c.id===curChat) || archMode) curChat = curList[0]?.id || null;
        /* Характерная анимация смены «Все»/«Архив» (как листание в ТГ):
           1) старый список плавно уезжает в сторону переключения (по x) и тает;
           2) в момент максимума контент подменяется;
           3) новый список въезжает с противоположной стороны. */
        const sc = root.querySelector('.chat-list__scroll');
        if (sc){
          const dir = archMode ? -1 : 1; /* в «Архив» — влево, обратно — вправо */
          window.__archAnimBusy = true;
          sc.style.transition = 'none';
          sc.style.transform = 'translateX(0)';
          sc.style.opacity = '1';
          void sc.offsetWidth;
          sc.style.transition = 'opacity .14s var(--ease), transform .16s var(--ease)';
          sc.style.transform = 'translateX(' + (dir * 26) + 'px)';
          sc.style.opacity = '0';
          clearTimeout(window.__archAnimT);
          window.__archAnimT = setTimeout(()=>{
            if (!sc.isConnected) return;
            sc.innerHTML = archListInner(archMode, chats());
            bindChatItems();
            renderChat();
            sc.style.transition = 'none';
            sc.style.transform = 'translateX(' + (-dir * 26) + 'px)';
            sc.style.opacity = '0';
            void sc.offsetWidth;
            sc.style.transition = 'opacity .16s var(--ease), transform .18s var(--ease)';
            sc.style.transform = 'translateX(0)';
            sc.style.opacity = '1';
            setTimeout(()=>{
              if (sc.isConnected){ sc.style.transition = ''; sc.style.transform = ''; sc.style.opacity = ''; }
              window.__archAnimBusy = false;
            }, 200);
          }, 170);
          return;
        }
        sc.innerHTML = archListInner(archMode, chats());
        bindChatItems();
        renderChat();
      };
      fAll.onclick = ()=>{ archMode = false; apply(); };
      fArch.onclick = ()=>{ archMode = true; apply(); };
    };
    bindArchFilter();
    window.__archUi = { chats, archMode: ()=>archMode };
    const bc = $('#btn-broadcast', root);
    bc.style.display = isStaff(user().role) ? '' : 'none';
    bc.onclick = ()=>{
      const ROLES = ['admin','top_manager','manager','executor','client'];
      const sel = new Set(['client']);
      openWinModal({ narrow:true, title:'Массовое сообщение',
        body:`<div class="field"><label>Заголовок</label><input class="input" id="bc-h" placeholder="Например: Новые тарифы"></div>
          <div class="field" style="margin-top:10px"><label>Текст уведомления</label><textarea class="input" id="bc-t" rows="4" placeholder="Подробности — текст покажем целиком по клику"></textarea></div>
          <div class="field" style="margin-top:10px"><label>Кому отправить</label>
            <div class="stack" style="gap:2px">${ROLES.map(r=>`<label class="check" style="display:flex;align-items:center;gap:8px"><input type="checkbox" data-bc-role="${r}" ${r==='client'?'checked':''}><span class="box"><svg><use href="#i-check-c"/></svg></span><span class="small">${esc(ROLE_LABEL[r]||r)}</span></label>`).join('')}</div>
          </div>
          <p class="small faint" id="bc-count" style="margin-top:8px"></p>`,
        footer:`<button class="btn btn--ghost" data-x>Отмена</button><button class="btn btn--primary" data-send>Отправить</button>`,
        onMount:(m2,c2)=>{
          const targets = ()=> noDemo(S.users).filter(x => sel.has(x.role) && x.id !== user().id);
          const upd = ()=>{ const el = m2.querySelector('#bc-count'); if (el) el.textContent = 'Получателей: ' + targets().length + ' (системное уведомление каждому)'; };
          upd();
          m2.querySelectorAll('[data-bc-role]').forEach(cb=>cb.onchange=()=>{
            if (cb.checked) sel.add(cb.dataset.bcRole); else sel.delete(cb.dataset.bcRole);
            upd();
          });
          m2.querySelector('[data-x]').onclick=c2;
          m2.querySelector('[data-send]').onclick=()=>{
            const text = (m2.querySelector('#bc-t').value||'').trim();
            const title = (m2.querySelector('#bc-h').value||'').trim() || 'Массовое сообщение';
            if (!text){ toast('Введите текст','err'); return; }
            const list = targets();
            if (!list.length){ toast('Нет получателей с выбранными ролями','warn'); return; }
            list.forEach(t=>{
              S.notifs.unshift({ id:uid(), icon:'i-bell', title, text, t:Date.now(), read:{}, owner_id:t.id, bc:true });
            });
            saveState();
            logAudit('Массовое сообщение: ' + list.length + ' получателей (' + [...sel].map(r=>ROLE_LABEL[r]||r).join(', ') + ')', 'Рассылка');
            toast('Отправлено ' + list.length + ' получателям','ok');
            c2();
          };
        } });
    };

    /* ---- Поиск по сообщениям (как в ТГ: оверлей под шапкой) ---- */
    const searchPanel = $('#chat-search-panel', root);
    const searchInput = $('#chat-search-input', root);
    const searchRes = $('#chat-search-results', root);
    let searchTimer = null;
    const highlightIn = (txt, q) => {
      if (!txt || !q) return esc(txt||'');
      const i = txt.toLowerCase().indexOf(q.toLowerCase());
      if (i < 0) return esc(txt);
      return esc(txt.slice(0,i)) + '<mark>' + esc(txt.slice(i, i+q.length)) + '</mark>' + esc(txt.slice(i+q.length));
    };
    const runSearch = () => {
      const q = (searchInput.value||'').trim().toLowerCase();
      searchRes.innerHTML = '';
      if (q.length < 2){ searchRes.innerHTML = '<div class="chat-search-empty">Введите минимум 2 символа</div>'; return; }
      /* Сначала чаты, найденные по НАЗВАНИЮ (как в ТГ — отдельный блок сверху) */
      const byName = chatForUser(u).filter(c=>
        (c.name||'').toLowerCase().includes(q) || (c.description||'').toLowerCase().includes(q));
      const found = [];
      chatForUser(u).forEach(c=>{
        noDemo(S.messages).forEach(m=>{
          if (m.chat_id !== c.id) return;
          if (!m.text) return;
          if (!m.text.toLowerCase().includes(q)) return;
          found.push({ chat:c, m });
        });
      });
      if (!byName.length && !found.length){
        searchRes.innerHTML = '<div class="chat-search-empty">Ничего не найдено по запросу «'+esc(q)+'»</div>'; return;
      }
      const shown = found.slice(0, 40);
      const nameHits = byName.slice(0, 8).map(c=>`
        <div class="chat-search-hit chat-search-hit--name" data-chat-id="${c.id}">
          ${avatarHTML({ full_name:c.name, avatar:c.avatar },'avatar--xs')}
          <div class="chat-search-hit__body">
            <div class="t"><b>${highlightIn(c.name, q)}</b><span class="who" style="color:var(--accent)">${icon('chats','ico-sm')}</span></div>
            <div class="p">${esc(c.description||'')}</div>
          </div>
        </div>`).join('');
      const msgHits = shown.map(f=>{
        const author = userById(f.m.user_id);
        const t = new Date(f.m.created_at);
        return `<div class="chat-search-hit" data-msg-id="${f.m.id}" data-chat-id="${f.chat.id}">
          ${avatarHTML({ full_name:f.chat.name },'avatar--xs')}
          <div class="chat-search-hit__body">
            <div class="t"><b>${esc(f.chat.name)}</b><span class="who">${author?'<span style="color:var(--faint)">'+esc(author.full_name)+'</span>':''}</span><time>${fmtTime(t)}</time></div>
            <div class="p">${highlightIn(f.m.text, q)}</div>
          </div>
        </div>`;
      }).join('');
      searchRes.innerHTML = (nameHits ? `<div class="chat-search-cat">Чаты</div>${nameHits}` : '')
        + (msgHits ? `<div class="chat-search-cat">Сообщения</div>${msgHits}` : '')
        + (found.length > shown.length ? `<div class="chat-search-more">И ещё ${found.length - shown.length} сообщений…</div>` : '');
    };
    searchInput.addEventListener('input', ()=>{ clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, 160); });
    $('#chat-search-clear', root).onclick = ()=>{ searchInput.value=''; runSearch(); };
    $('#btn-chat-search', root).onclick = ()=>{
      const showing = !searchPanel.classList.contains('closing') && !searchPanel.classList.contains('open');
      if (showing){
        /* Открытие: убрать hidden, включить анимацию вниз */
        searchPanel.hidden = false;
        requestAnimationFrame(()=>{
          searchPanel.classList.remove('closing');
          searchPanel.classList.add('open');
        });
        searchInput.focus(); runSearch();
      } else {
        /* Закрытие: запустить обратную анимацию, убрать из DOM по завершении */
        searchPanel.classList.remove('open');
        searchPanel.classList.add('closing');
        setTimeout(()=>{ searchPanel.classList.remove('closing'); searchPanel.hidden = true; }, 190);
      }
    };
    let searchFlashTimer = null;
    searchRes.addEventListener('click', e=>{
      const hit = e.target.closest('.chat-search-hit');
      if (!hit) return;
      searchPanel.classList.remove('open');
      searchPanel.classList.add('closing');
      setTimeout(()=>{ searchPanel.classList.remove('closing'); searchPanel.hidden = true; }, 190);
      switchChat(hit.dataset.chatId, 'right');
      renderList();
      const msgId = hit.dataset.msgId;
      if (msgId){
        clearTimeout(searchFlashTimer);
        const tryFlash = ()=>{
          const box = root.querySelector('#chat-msgs');
          const el = box && box.querySelector('.msg[data-msg="'+msgId+'"]');
          if (el){
            el.scrollIntoView({ block:'center' });
            el.classList.add('msg--flash');
            searchFlashTimer = setTimeout(()=>el.classList.remove('msg--flash'), 2600);
          } else if (Date.now() < performance.now()+0){}
        };
        /* Сообщение может появиться после перерисовки; пробуем с задержкой */
        setTimeout(tryFlash, 120);
        setTimeout(tryFlash, 400);
      }
    });

    /* ---- Новый чат: поиск людей по всей платформе (написать можно всем) ---- */
    const openNewChat = ()=>{
      const people = noDemo(S.users).filter(x=>x.id !== u.id);
      openWinModal({ narrow:true, title:'Новый чат',
        body:`<div class="field"><input class="input" id="nc-q" placeholder="Имя, роль…" autocomplete="off"></div>
          <div class="pick-list" id="nc-list">${people.map(p=>`
            <div class="pick-item" data-id="${p.id}" role="button" tabindex="0">
              ${avatarHTML(p,'avatar--xs')}
              <div class="pick-item__meta"><b>${esc(p.full_name)}</b><span class="small faint">${esc(ROLE_LABEL[p.role]||p.role)}</span></div>
              <span class="pick-item__go" title="Написать">${icon('chev-r','ico-sm')}</span>
            </div>`).join('')}</div>`,
        onMount:(m2,c2)=>{
          const box = m2.querySelector('#nc-list');
          const q = m2.querySelector('#nc-q');
          const render = ()=>{
            const v = (q.value||'').trim().toLowerCase();
            box.querySelectorAll('.pick-item').forEach(it=>{
              it.style.display = (!v || it.textContent.toLowerCase().includes(v)) ? '' : 'none';
            });
          };
          q.addEventListener('input', render);
          box.addEventListener('click', e=>{
            const it = e.target.closest('.pick-item');
            if (!it) return;
            c2();
            openDirectChat(it.dataset.id);
          });
          q.focus();
        } });
    };
    $('#btn-new-chat', root).onclick = openNewChat;

    /* ---- Новая группа (как в ТГ) ---- */
    const openNewGroup = ()=>{
      const people = noDemo(S.users).filter(x=>x.id !== u.id);
      openWinModal({ narrow:true, title:'Новая группа',
        body:`<div class="field"><label>Название</label><input class="input" id="ng-name" placeholder="Название группы" autocomplete="off"></div>
          <div class="field"><label>Участники (${people.length} на платформе)</label><input class="input" id="ng-q" placeholder="Поиск участников…" autocomplete="off"></div>
          <div class="pick-list pick-list--check" id="ng-list">${people.map(p=>`
            <label class="pick-item pick-item--check" data-id="${p.id}">
              ${avatarHTML(p,'avatar--xs')}
              <div class="pick-item__meta"><b>${esc(p.full_name)}</b><span class="small faint">${esc(ROLE_LABEL[p.role]||p.role)}</span></div>
              <span class="check"><input type="checkbox" data-mem="${p.id}"><span class="box">${icon('check-c')}</span></span>
            </label>`).join('')}</div>`,
        footer:`<button class="btn btn--ghost" data-x>Отмена</button><button class="btn btn--primary" data-go>Создать группу</button>`,
        onMount:(m2,c2)=>{
          const list = m2.querySelector('#ng-list');
          const q = m2.querySelector('#ng-q');
          const nm = m2.querySelector('#ng-name');
          q.addEventListener('input', ()=>{
            const v = q.value.trim().toLowerCase();
            list.querySelectorAll('.pick-item').forEach(it=>{ it.style.display = (!v || it.textContent.toLowerCase().includes(v)) ? '' : 'none'; });
          });
          m2.querySelector('[data-x]').onclick = c2;
          m2.querySelector('[data-go]').onclick = ()=>{
            const name = (nm.value||'').trim();
            const ids = [...list.querySelectorAll('input[type=checkbox]:checked')].map(i=>i.dataset.mem);
            if (!ids.length){ toast('Выберите хотя бы одного участника','warn'); return; }
            const g = { id:uid(), type:'group', name: name || 'Группа (' + ids.slice(0,2).map(id2=>{const x=userById(id2);return x?x.full_name.split(' ')[0]:'—';}).join(', ') + ')',
              description:'Групповой чат · участников: ' + (ids.length+1),
              member_ids:[u.id, ...ids], participants:[u.id, ...ids], created_at:Date.now(), is_active:true, unread:{} };
            S.chats.push(g);
            saveState();
            logAudit('Создана группа «'+ g.name +'»','Чаты');
            curChat = g.id;
            c2();
            APP.render();
            if (window.__lastRouteName === 'chats' && document.querySelector('.chat-main')){
              const main = document.querySelector('.chat-main');
              main.classList.remove('chat-switch--left','chat-switch--right');
              void main.offsetWidth;
              main.classList.add('chat-switch--left');
              setTimeout(()=>{ const m2=document.querySelector('.chat-main'); if (m2) m2.classList.remove('chat-switch--left','chat-switch--right'); }, 340);
            }
            toast('Группа создана','ok');
          };
          nm.focus();
        } });
    };
    $('#btn-new-group', root).onclick = openNewGroup;

    const bindChatItems = ()=>{
      /* Кнопка «Ко всем чатам» в пустом архиве — возврат к списку всех чатов */
      const archBack = $('#chat-empty-arch-back', root);
      if (archBack){
        archBack.onclick = ()=>{ archMode = false; bindArchFilter && bindArchFilter(); const fa = $('#chat-f-all', root); if (fa) fa.click(); };
      }
      $$('.chat-item', root).forEach(el=>{
        el.onclick = ()=>{
          const prev = curChat;
          const ids = [...document.querySelectorAll('.chat-item')];
          const iPrev = ids.findIndex(x=>x.dataset.ch===prev);
          const iNext = ids.findIndex(x=>x.dataset.ch===el.dataset.ch);
          switchChat(el.dataset.ch, iNext >= iPrev && iPrev !== -1 ? 'right' : 'left');
          renderList();
        };
        el.addEventListener('contextmenu', e=>{
          const ch = S.chats.find(x=>x.id===el.dataset.ch);
          if (!ch) return;
          e.preventDefault(); e.stopPropagation();
          /* Прочитанность по видимому бейджу — всегда совпадает с тем, что видит пользователь */
          const isUnreadChat = !!el.querySelector('.chat-item__unread');
          const sys = isSystemChat(ch);
          const archived = isArchived(ch, u);
          const menu = [
            { label: isUnreadChat ? 'Отметить как прочитанное' : 'Отметить как непрочитанное', icon: isUnreadChat ? 'check-c' : 'bell', onClick:()=>{
                const lastM = S.messages.filter(x=>x.chat_id===ch.id).sort((a,b)=>b.created_at-a.created_at)[0];
                ch.unread = ch.unread || {};
                if (isUnreadChat){
                  ch.unread[u.id] = Date.now();
                  toast('Чат отмечен как прочитанный','ok');
                } else {
                  ch.unread[u.id] = lastM ? lastM.created_at - 1 : Date.now() - 1;
                  if (curChat === ch.id) curChat = null;
                  toast('Чат отмечен как непрочитанный','ok');
                }
                saveState();
                APP.render();
              } },
            { label: ch.pinned ? 'Открепить чат' : 'Закрепить чат', icon:'pin', onClick:()=>{
                const was = ch.pinned;
                ch.pinned = !was; saveState();
                toast(ch.pinned ? 'Чат закреплён' : 'Чат откреплён', 'ok');
                window.__chatPinAnim = was ? 'unpin-anim' : 'pin-anim';
                APP.render();
              } },
            { label: ch.soundOff ? 'Включить уведомления' : 'Выключить уведомления', icon: ch.soundOff ? 'bell' : 'eye-off', onClick:()=>{
                ch.soundOff = !ch.soundOff; saveState();
                toast(ch.soundOff ? 'Уведомления чата выключены' : 'Уведомления чата включены', 'ok');
                APP.render();
              } },
            ...(!sys ? [
              '-',
              { label: archived ? 'Вернуть из архива' : 'В архив', icon:'archive', onClick:()=>{
                  setArchived(ch, u, !archived);
                  toast(archived ? 'Чат возвращён из архива' : 'Чат скрыт в архив','ok');
                  if (!archived && curChat === ch.id) curChat = null;
                  APP.render();
                } },
              { label:'Удалить из списка', icon:'trash', danger:true, onClick:()=>{
                  confirmModal({ title:'Удалить чат из списка?', text:'Чат будет удалён из вашего списка чатов. Это действие необратимо для вас.', okText:'Удалить', danger:true }).then(ok=>{
                    if (ok){
                      const arr = archiveIds(u);
                      if (!arr.includes(ch.id)){
                        /* удаляем: скрываем навсегда через отдельный список удалённых */
                        u.ext = u.ext || {};
                        u.ext.chatRemoved = u.ext.chatRemoved || [];
                        if (!u.ext.chatRemoved.includes(ch.id)) u.ext.chatRemoved.push(ch.id);
                      }
                      if (curChat === ch.id) curChat = null;
                      saveState();
                      APP.render();
                      toast('Чат удалён из списка','ok');
                    }
                  });
                } }
            ] : [])
          ];
          showDropdown(el, menu, { x:e.clientX, y:e.clientY });
        });
      });
    };
    bindChatItems();
    let pendingChat = null;
    try {
      pendingChat = window.__pendingChatOpen;
      if (pendingChat && pendingChat.id && S.chats.some(x=>x.id===pendingChat.id)){
        curChat = pendingChat.id;
        chatSel.set.clear(); chatSel.mode = false;
      }
      window.__pendingChatOpen = null;
      mobilePane(!(pendingChat && pendingChat.id));
    } catch(e){}
    /* Один рендер: раньше при открытии чата из поиска/ссылки лента
       перерисовывалась дважды подряд — список чатов и шапка мерцали. */
    renderChat();
    if (pendingChat && pendingChat.id && S.chats.some(x=>x.id===pendingChat.id)){
      renderList();
      if (pendingChat.msgId){
        let tries = 0;
        const flash = ()=>{
          const box = root.querySelector('#chat-msgs');
          const el = box && box.querySelector('.msg[data-msg="'+pendingChat.msgId+'"]');
          if (el){ el.scrollIntoView({ block:'center' }); el.classList.add('msg--flash'); setTimeout(()=>el.classList.remove('msg--flash'), 2600); }
          else if (tries++ < 5) setTimeout(flash, 120);
        };
        setTimeout(flash, 150);
      }
    }
    /* В полноэкранном режиме убираем наложение: заголовок «Чаты» и кнопку рассылки */
    if (document.body.classList.contains('zen')){
      root.classList.add('zen-chats');
    }
  }

  /* ---------- Тикеты ---------- */
  function ticketsView(root){
    const u = user();
    const counts = () => `${noDemo(S.tickets).length} всего · новых: ${noDemo(S.tickets).filter(t=>t.status==='new').length} · в работе: ${noDemo(S.tickets).filter(t=>t.status==='in_progress').length} · решено: ${noDemo(S.tickets).filter(t=>t.status==='resolved').length}`;
    const ticketRow = (t) => {
      const author = userById(t.user_id)||{};
      return `<div class="ticket-row" data-t="${t.id}">
        <span class="badge ${({new:'c-red',in_progress:'c-yellow',resolved:'c-green'})[t.status]}"><span class="dot"></span>${({new:'Новое',in_progress:'В работе',resolved:'Решено'})[t.status]}</span>
        <span style="flex:1;min-width:0"><b class="small">#${t.id.slice(0,4).toUpperCase()} · ${esc(t.subject)}</b>
        <div class="cell-sub">${esc(author.full_name||'')}${t.order_id?` · заказ ${esc(t.order_id)}`:''} · ${timeAgo(t.created_at)}</div></span>
        <button class="btn btn--ghost btn--sm" data-next="${t.id}">${t.status==='new'?'Взять в работу':t.status==='in_progress'?'Решить':'Архив'}</button>
      </div>`;
    };
    root.innerHTML = `
      <div class="page-head"><div><h2>Тикеты</h2><div class="sub" id="tk-count">${counts()}</div></div>
          ${u.role==='admin'?`<div class="page-actions"><button class="btn btn--ghost btn--sm" id="tk-exp">${icon('export')} Экспорт CSV</button></div>`:''}</div>
      <div id="tk-list">${noDemo(S.tickets).map(ticketRow).join('') || `<div class="empty">${icon('tickets')}<span>Тикетов нет</span></div>`}</div>`;
    const tkExp = root.querySelector('#tk-exp');
    if (tkExp) tkExp.onclick = ()=>{
      const rows = [['№','Статус','Тема','Сообщение','Автор','Заказ','Создан']];
      noDemo(S.tickets).forEach(t=>{ const a = userById(t.user_id)||{}; rows.push([t.id.slice(0,4).toUpperCase(), {new:'Новое', in_progress:'В работе', resolved:'Решено'}[t.status]||t.status, t.subject, String(t.message||'').replace(/\s+/g,' '), a.full_name||'', t.order_id? (S.orders.find(o=>o.id===t.order_id)||{}).order_id||t.order_id : '', fmtDT(t.created_at)]); });
      const csv = rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(';')).join('\n');
      const aEl = document.createElement('a');
      aEl.href = URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv'})); aEl.download = 'tickets.csv'; aEl.click();
      setTimeout(()=>URL.revokeObjectURL(aEl.href), 4000);
      logAudit('Экспорт тикетов CSV', 'Тикеты'); saveState();
    };
    $$('[data-next]', root).forEach(b=>b.onclick = ()=>{
      const t = S.tickets.find(x=>x.id===b.dataset.next);
      t.status = t.status==='new'?'in_progress':t.status==='in_progress'?'resolved':'resolved';
      if (t.status==='resolved') t.resolved_at = Date.now();
      logAudit(`Тикет: ${t.subject} → ${t.status}`, 'Тикет');
      saveState(); toast('Статус тикета обновлён','ok');
      /* Обновляем только эту строку и счётчики, раздел не перерисовываем */
      const row = b.closest('.ticket-row');
      const meta = {new:['c-red','Новое','Взять в работу'], in_progress:['c-yellow','В работе','Решить'], resolved:['c-green','Решено','Архив']}[t.status];
      const badge = row && row.querySelector('.badge');
      if (badge && meta){ badge.className = 'badge ' + meta[0]; badge.innerHTML = '<span class="dot"></span>' + meta[1]; b.textContent = meta[2]; }
      const cnt = root.querySelector('#tk-count');
      if (cnt) cnt.textContent = counts();
    });
    const openTicket = (t)=>{
      if (!t) return;
      openWinModal({ title:`Тикет · ${t.subject}`, narrow:true, route:'tickets',
        body:`<p class="small" style="color:var(--text-2)">${nl2br(t.message)}</p><p class="small faint" style="margin-top:10px">От: ${esc((userById(t.user_id)||{}).full_name)} ${t.order_id?'· заказ '+t.order_id:''} · ${fmtDT(t.created_at)}</p>`,
        footer:`<button class="btn btn--primary" data-x>Закрыть</button>`,
        onMount:(m2,c2)=>m2.querySelector('[data-x]').onclick=c2 });
    };
    const bindTicketRow = (r)=>{
      const open = e=>{ if (e.target.closest('button')) return; openTicket(S.tickets.find(x=>x.id===r.dataset.t)); };
      r.onclick = open;
      /* Двойной клик по строке — та же модалка (единое правило) */
      r.addEventListener('dblclick', open);
    };
    $$('.ticket-row', root).forEach(bindTicketRow);
    /* Новый тикет из любого раздела: добавляем строку на место, без render */
    window.__ticketCreated = (t) => {
      if (!root.isConnected || !t) return;
      const list = root.querySelector('#tk-list');
      if (!list) return;
      const empty = list.querySelector('.empty');
      if (empty) empty.remove();
      list.insertAdjacentHTML('afterbegin', ticketRow(t));
      const row = list.querySelector(`.ticket-row[data-t="${t.id}"]`);
      if (row) bindTicketRow(row);
      const cnt = root.querySelector('#tk-count');
      if (cnt) cnt.textContent = counts();
    };
  }
  /* ---------- Идеи ---------- */
  function ideasView(root){
    const u = user();
    const visGroup = isStaff(u.role) ? 'all' : u.role;
    let filter = 'all';
    const render = ()=>{
      const list = noDemo(S.ideas).filter(i=>{
        if (i.status==='deleted') return false;
        if (isStaff(u.role)) return true;
        if (i.status==='hidden') return false;
        return ['all', visGroup].includes(i.visibility);
      }).sort((a,b)=>b.likes-a.likes);
      const shown = filter==='all' ? list : list.filter(i=>i.visibility===filter || (isStaff(u.role)&&filter==='all'));
      root.innerHTML = `
        <div class="page-head"><div><h2>Идеи улучшений</h2><div class="sub">${noDemo(S.ideas).length} всего · активных: ${noDemo(S.ideas).filter(i=>i.status!=='hidden').length} · скрытых: ${noDemo(S.ideas).filter(i=>i.status==='hidden').length}</div></div>
          <div class="page-actions">${u.role==='admin'?`<button class="btn btn--ghost btn--sm" id="idea-exp">${icon('export')} Экспорт CSV</button>`:''}<button class="btn btn--primary" id="idea-new">${icon('bulb')} Предложить идею</button></div></div>
        <div class="filters">${['all','executors','clients'].map(f=>`<span class="chip ${filter===f?'on':''}" data-f="${f}">${({all:'Все',executors:'От исполнителей',clients:'От клиентов'})[f]}</span>`).join('')}</div>
        <div class="cols-2 grid">
          ${shown.map(i=>{
            const author = userById(i.user_id)||{};
            const liked = (i.likedBy||[]).includes(u.id);
            const top = i === list[0] && i.likes >= 5;
            return `<div class="idea-card ${top?'idea-card--top':''} ${i.status==='hidden'?'bl':''}" data-idea="${i.id}" style="${i.status==='hidden'?'opacity:.55':''}">
              ${top?`<span class="badge c-accent idea-top-badge">🔥 топ идея</span>`:''}
              <div class="row" style="gap:10px">${avatarHTML(author,'avatar--sm')}<b class="small" style="flex:1;min-width:0">${esc(i.title)}</b>${i.rewarded?'<span class="badge c-green">награждена</span>':''}</div>
              <p class="small" style="color:var(--text-2)">${esc(i.description)}</p>
              <div class="row" style="margin-top:2px">
                <button class="idea-like ${liked?'on':''}" data-like="${i.id}">${icon('heart')} ${i.likes}</button>
                <span class="small faint">${esc(author.full_name)} · ${timeAgo(i.created_at)}</span>
                <span class="spacer"></span>
                ${isStaff(u.role)?`<button class="iconbtn" data-mod="${i.id}" style="width:30px;height:30px">${icon('more')}</button>`:''}
              </div>
            </div>`;
          }).join('') || `<div class="empty" style="grid-column:1/-1">${icon('bulb')}<span>Идей пока нет</span></div>`}
        </div>`;
      $$('.idea-card[data-idea]', root).forEach(card=>{
        card.addEventListener('dblclick', ev=>{
          if (ev.target.closest('button,a,input,textarea,select')) return;
          const it = S.ideas.find(x=>x.id === card.dataset.idea);
          if (!it) return;
          const a2 = userById(it.user_id) || {};
          openWinModal({ narrow:true, title:'Идея', route:'ideas',
            body:`<div class="stack" style="gap:10px"><b>${esc(it.title)}</b><p class="small" style="white-space:pre-wrap;color:var(--text-2)">${esc(it.description||'')}</p><p class="small faint">${esc(a2.full_name||'')} · ${fmtDT(it.created_at)} · голосов: ${it.likes||0} · ${({all:'Все',executors:'Исполнители',clients:'Клиенты'})[it.visibility]||it.visibility}</p></div>`,
            footer:`<button class="btn btn--primary" data-x>Закрыть</button>`,
            onMount:(m2,c2)=>m2.querySelector('[data-x]').onclick=c2 });
        });
      });
      $('#idea-new', root).onclick = ()=>openWinModal({ narrow:true, title:'Новая идея',
        body:`<div class="stack" style="gap:12px"><div class="field"><label>Заголовок</label><input class="input" id="i-t" placeholder="Коротко о главном"></div>
          <div class="field"><label>Описание</label><textarea class="input" id="i-d" placeholder="Что улучшить и как это поможет"></textarea></div></div>`,
        footer:`<button class="btn btn--ghost" data-x>Отмена</button><button class="btn btn--primary" data-send>Опубликовать</button>`,
        onMount:(m2,c2)=>{ m2.querySelector('[data-x]').onclick=c2;
          m2.querySelector('[data-send]').onclick=()=>{
            const t = m2.querySelector('#i-t').value.trim(); if (!t){ toast('Добавьте заголовок','err'); return; }
            S.ideas.unshift({ id:uid(), user_id:u.id, title:t, description:m2.querySelector('#i-d').value, likes:0, likedBy:[], visibility:isStaff(u.role)?'all':u.role, status:'active', rewarded:false, created_at:Date.now() });
            logAudit('Новая идея: '+t, 'Идеи'); saveState(); toast('Идея опубликована — спасибо!','ok'); c2(); APP.render();
          }; } });
    const ideaExp = root.querySelector('#idea-exp'); ideaExp && (ideaExp.onclick = ()=>{
      const rows = [['Заголовок','Описание','Автор','Голоса','Видимость','Статус','Дата']];
      [...noDemo(S.ideas)].filter(i=>i.status!=='deleted').sort((a,b)=>b.likes-a.likes).forEach(i=>{
        const a = userById(i.user_id)||{};
        rows.push([i.title, String(i.description||'').replace(/\s+/g,' '), a.full_name||'', i.likes, {all:'Все', executors:'Исполнители', clients:'Клиенты'}[i.visibility]||i.visibility, i.status==='hidden'?'Скрыта':'Активна', fmtDT(i.created_at)]);
      });
      const csv = rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(';')).join('\n');
      const aEl = document.createElement('a');
      aEl.href = URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv'})); aEl.download = 'ideas.csv'; aEl.click();
      setTimeout(()=>URL.revokeObjectURL(aEl.href), 4000);
      logAudit('Экспорт идей CSV', 'Идеи'); saveState();
    });
      $$('[data-like]', root).forEach(b=>b.onclick = ()=>{
        const i = S.ideas.find(x=>x.id===b.dataset.like);
        i.likedBy = i.likedBy||[];
        const p = i.likedBy.indexOf(u.id);
        if (p>=0){ i.likedBy.splice(p,1); i.likes--; } else { i.likedBy.push(u.id); i.likes++; }
        saveState(); render();
      });
      $$('[data-f]', root).forEach(ch=>ch.onclick=()=>{ filter=ch.dataset.f; render(); });
      $$('[data-mod]', root).forEach(b=>b.onclick = e=>showDropdown(e.currentTarget, [
        { label:'Скрыть', icon:'eye-off', onClick:()=>{ const i=S.ideas.find(x=>x.id===b.dataset.mod); i.status = i.status==='hidden'?'active':'hidden'; saveState(); render(); } },
        { label:'Удалить', icon:'trash', danger:true, onClick:()=>{ S.ideas = S.ideas.filter(x=>x.id!==b.dataset.mod); saveState(); render(); } }
      ]));
    };
    render();
  }

  /* ---------- Ниши (админ) ---------- */
  function nichesView(root){
    const render = ()=>{
      root.innerHTML = `
        <div class="page-head"><div><h2>Ниши и специализации</h2><div class="sub">Основа расширения платформы на любые услуги</div></div>
          <button class="btn btn--primary" id="niche-add">${icon('plus')} Новая ниша</button></div>
        <div class="cols-3 grid">
          ${S.niches.map(n=>`<div class="card"><div class="card-h"><h3>${esc(n.name)}</h3>
            <div class="row" style="gap:4px"><button class="iconbtn" style="width:30px;height:30px" data-del="${n.id}">${icon('trash')}</button></div></div>
            <div class="card-b stack" style="gap:6px">
              <p class="small faint">${esc(n.description||'')}</p>
              ${S.specializations.filter(s=>s.nish_id===n.id).map(s=>`<div class="row row--between list-row" style="padding:6px 8px"><span class="small">${esc(s.name)}</span><button class="iconbtn" style="width:26px;height:26px" data-delspec="${s.id}">${icon('x','ico-sm')}</button></div>`).join('')}
              <button class="btn btn--ghost btn--sm btn--block" data-addspec="${n.id}">${icon('plus')} Специализация</button>
            </div></div>`).join('')}
        </div>`;
      $('#niche-add', root).onclick = ()=>{
        openWinModal({ narrow:true, title:'Новая ниша',
          body:`<div class="field"><label>Название *</label><input class="input" id="niche-name"></div>`,
          footer:`<button class="btn btn--ghost" data-x>Отмена</button><button class="btn btn--primary" data-n-save>Добавить</button>`,
          onMount:(m2,close)=>{
            m2.querySelector('[data-x]').onclick = close;
            m2.querySelector('[data-n-save]').onclick = ()=>{
              const name = m2.querySelector('#niche-name').value.trim();
              if (!name){ toast('Введите название','warn'); return; }
              S.niches.push({ id:uid(), name, description:'' });
              logAudit(`Создана ниша: ${name}`,'Ниши'); saveState(); close(); render(); toast('Ниша добавлена','ok');
            };
          } });
      };
      $$('[data-addspec]', root).forEach(b=>b.onclick = ()=>{
        openWinModal({ narrow:true, title:'Новая специализация',
          body:`<div class="field"><label>Название *</label><input class="input" id="sp-name" placeholder="Например: Субтитры"></div>`,
          footer:`<button class="btn btn--ghost" data-x>Отмена</button><button class="btn btn--primary" data-sp-save>Добавить</button>`,
          onMount:(m2,close)=>{
            m2.querySelector('[data-x]').onclick = close;
            m2.querySelector('[data-sp-save]').onclick = ()=>{
              const name = m2.querySelector('#sp-name').value.trim();
              if (!name){ toast('Введите название','warn'); return; }
              S.specializations.push({ id:uid(), nish_id:b.dataset.addspec, name });
              logAudit(`Создана специализация: ${name}`,'Ниши'); saveState(); close(); render(); toast('Специализация добавлена','ok');
            };
          } });
      });
      $$('[data-delspec]', root).forEach(b=>b.onclick = ()=>{ S.specializations = S.specializations.filter(s=>s.id!==b.dataset.delspec); saveState(); render(); });
      $$('[data-del]', root).forEach(b=>b.onclick = async ()=>{
        const n = S.niches.find(x=>x.id===b.dataset.del);
        if (!n) return;
        const ok = await confirmModal({ title:`Удалить нишу «${n.name}»?`, danger:true, okText:'Удалить', text:`Все связанные специализации (${S.specializations.filter(s=>s.nish_id===n.id).length}) будут удалены каскадом.` });
        if (!ok) return;
        b.disabled = true;
        const card = b.closest('.card');
        const commit = ()=>{
          S.specializations = S.specializations.filter(s=>s.nish_id!==n.id);
          S.niches = S.niches.filter(x=>x.id!==n.id);
          saveState(); render(); toast('Ниша удалена','ok');
        };
        const reduce = S.settings.noAnim || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        if (!card || reduce){ commit(); return; }
        /* Удаление так же плавно, как добавление: карточка гаснет и складывается,
           и только потом список перерисовывается. */
        card.style.overflow = 'hidden';
        card.style.maxHeight = card.offsetHeight + 'px';
        card.style.transition = 'opacity .18s var(--ease), transform .18s var(--ease), max-height .24s var(--ease), margin .24s var(--ease), padding .24s var(--ease)';
        requestAnimationFrame(()=>{
          card.style.opacity = '0';
          card.style.transform = 'translateY(-6px)';
          card.style.maxHeight = '0px';
          card.style.marginTop = '0px';
          card.style.marginBottom = '0px';
          card.style.paddingTop = '0px';
          card.style.paddingBottom = '0px';
        });
        setTimeout(commit, 260);
      });
    };
    render();
  }

  /* ---------- Аудит (админ) ---------- */
  function auditView(root){
    let fUser = '', fQ = '';
    const render = ()=>{
      const list = noDemo(S.audit).filter(a=>{
        if (fUser && a.user!==fUser) return false;
        if (fQ && !norm(a.action+a.entity).includes(norm(fQ))) return false;
        return true;
      });
      const users = Array.from(new Set(noDemo(S.audit).map(a=>a.user)));
      root.innerHTML = `
        <div class="page-head"><div><h2>Журнал аудита</h2><div class="sub">IP, действия и сущности · автоматический анализ аномалий</div></div>
          <button class="btn btn--ghost" id="al-exp">${icon('export')} Экспорт CSV</button></div>
        <div class="filters">
          <div class="input-wrap">${icon('search')}<input class="input" id="al-q" placeholder="Команда или действие…" value="${esc(fQ)}"></div>
          <select class="input" id="al-user"><option value="">Все пользователи</option>${users.map(us=>`<option ${fUser===us?'selected':''}>${esc(us)}</option>`).join('')}</select>
        </div>
        <div class="tbl-wrap card"><table class="tbl">
          <thead><tr><th>Время</th><th>Пользователь</th><th>Действие</th><th>Сущность</th><th>IP</th></tr></thead>
          <tbody>${list.slice(0,60).map(a=>`<tr>
            <td class="small faint" style="white-space:nowrap">${fmtDT(a.t)}</td>
            <td class="small">${esc(a.user)}</td>
            <td class="small">${esc(a.action)}</td>
            <td><span class="badge badge--outline">${esc(a.entity)}</span></td>
            <td class="small mono">${esc(a.ip)}</td></tr>`).join('')}</tbody></table></div>
        <p class="small faint" style="margin-top:8px">${icon('shield','ico-sm')} Аномалии (частые смены IP, массовые действия, нехарактерное время) создают алерт администратору автоматически.</p>`;
      const q = $('#al-q', root);
      q.oninput = ()=>liveSearch(()=>{ fQ=q.value; render(); });
      $('#al-user', root).onchange = e=>{ fUser=e.target.value; render(); };
      $('#al-exp', root).onclick = ()=>{
        const csv = 'Время;Пользователь;Действие;Сущность;IP\n'+S.audit.map(a=>[fmtDT(a.t),a.user,a.action,a.entity,a.ip].join(';')).join('\n');
        const aEl = document.createElement('a');
        aEl.href = URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv'})); aEl.download='audit-log.csv'; aEl.click();
      };
    };
    render();
  }

  /* ---------- Настройки ---------- */
  let settingsSection = '';
  /* Телефон: настройки — список разделов, выбранный открывается экраном с «Назад» */
  const isMobileSettings = () => !!(window.matchMedia && window.matchMedia('(max-width: 860px)').matches);

  /* ---------- Нумерация заказов ---------- */
  function orderIdCfg(){
    const c = S.settings.orderIds = Object.assign(
      { default:{ mode:'auto', who:'client', date:'start' }, byUser:{}, pending:{} },
      S.settings.orderIds || {});
    return c;
  }
  function orderIdRuleText(r){
    if (!r || r.mode !== 'initials') return 'AW-N (по умолчанию)';
    return `Инициалы ${r.who === 'manager' ? 'менеджера' : 'клиента'} · ${r.date === 'end' ? 'дедлайн' : 'начало'}`;
  }
  const OID_TRANSLIT = { а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'ts',ч:'ch',ш:'sh',щ:'sch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya' };
  function oidInitials(name){
    const words = String(name || '').toLowerCase().match(/[а-яёa-z]+/g) || [];
    const skip = new Set(['ооо','оао','зао','ип','llc','ltd','inc','the']);
    const sig = words.filter(w => !skip.has(w));
    return (sig.slice(0, 3).map(w => OID_TRANSLIT[w[0]] || w[0]).join('') || 'ord').toUpperCase();
  }
  function oidDM(){
    const d = new Date();
    return String(d.getDate()).padStart(2, '0') + String(d.getMonth() + 1).padStart(2, '0');
  }
  function orderIdsHTML(){
    const u = me();
    const admin = ['admin','top_manager'].includes(u.role);
    const c = orderIdCfg();
    const people = admin ? (S.users || []).filter(x => ['admin','top_manager','manager'].includes(x.role)) : [];
    const startUid = u.id;
    const mine = (c.byUser || {})[startUid] || c.default;
    const pend = (c.pending || {})[u.id];
    const pendingRows = admin ? Object.entries(c.pending || {}).map(([uid, r]) => {
      const usr = (S.users || []).find(x => x.id === uid) || {};
      return `<div class="row row--between" style="padding:6px 0;border-bottom:1px solid var(--border);gap:8px">
        <span class="small" style="min-width:0">${esc(usr.full_name || uid)} · ${esc(orderIdRuleText(r))}</span>
        <span class="row" style="gap:6px;flex:none"><button class="btn btn--sm btn--primary" data-oid-ok="${uid}">Одобрить</button><button class="btn btn--sm btn--ghost" data-oid-no="${uid}">Отклонить</button></span>
      </div>`;
    }).join('') : '';
    return `<div class="card card-pad">
      <h3 style="margin-bottom:6px">Нумерация заказов</h3>
      <p class="small faint">Правило задаётся отдельно для каждого профиля. По умолчанию — AW-N; второй вариант — латинские инициалы клиента или менеджера и дата через дефис. Занятый номер получает -1, -2…</p>
      <div class="cols-2 grid" style="gap:12px;margin-top:10px">
        ${admin?`<div class="field" style="grid-column:1/-1"><label>Профиль</label><select class="input" id="oid-user">
          <option value="__all">По умолчанию (все)</option>
          ${people.map(x=>`<option value="${x.id}" ${x.id===startUid?'selected':''}>${esc(x.full_name)} · ${esc(ROLE_LABEL[x.role]||x.role)}</option>`).join('')}
        </select></div>`:''}
        <div class="field"><label>Формат</label><select class="input" id="oid-mode">
          <option value="auto" ${(mine.mode||'auto')==='auto'?'selected':''}>AW-N (по умолчанию)</option>
          <option value="initials" ${mine.mode==='initials'?'selected':''}>Инициалы + дата</option>
        </select></div>
        <div class="field"><label>Чьи инициалы</label><select class="input" id="oid-who">
          <option value="client" ${(mine.who||'client')==='client'?'selected':''}>Клиента</option>
          <option value="manager" ${mine.who==='manager'?'selected':''}>Менеджера</option>
        </select></div>
        <div class="field"><label>Дата в номере</label><select class="input" id="oid-date">
          <option value="start" ${(mine.date||'start')==='start'?'selected':''}>Начало заказа</option>
          <option value="end" ${mine.date==='end'?'selected':''}>Дедлайн</option>
        </select></div>
      </div>
      <p class="small" id="oid-preview" style="margin-top:8px"></p>
      <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">
        <button class="btn btn--primary btn--sm" id="oid-save">${admin ? 'Сохранить правило профиля' : 'Отправить на одобрение'}</button>
        ${!admin && pend ? `<span class="badge badge--warn">На одобрении: ${esc(orderIdRuleText(pend))}</span>` : ''}
        ${!admin && !pend && (c.byUser||{})[u.id] ? `<span class="badge badge--ok">Действует: ${esc(orderIdRuleText(c.byUser[u.id]))}</span>` : ''}
      </div>
      ${admin && pendingRows ? `<div style="margin-top:12px"><b class="small">Запросы менеджеров</b>${pendingRows}</div>` : ''}
    </div>`;
  }
  function bindOrderIds(el){
    const u = me();
    const admin = ['admin','top_manager'].includes(u.role);
    const c = orderIdCfg();
    const userSel = el.querySelector('#oid-user');
    const sampleClient = ((S.users || []).find(x => x.role === 'client') || {}).full_name || 'Иван Петров';
    const ruleNow = () => ({
      mode: el.querySelector('#oid-mode').value,
      who: el.querySelector('#oid-who').value,
      date: el.querySelector('#oid-date').value
    });
    const fill = (r) => {
      const set = (id, v) => { const e = el.querySelector(id); if (e) e.value = v; };
      set('#oid-mode', (r && r.mode) || 'auto');
      set('#oid-who', (r && r.who) || 'client');
      set('#oid-date', (r && r.date) || 'start');
      preview();
    };
    const preview = ()=>{
      const r = ruleNow();
      const uid = userSel ? userSel.value : u.id;
      const whoName = uid === '__all' ? (u.full_name || '') : (((S.users || []).find(x => x.id === uid) || {}).full_name || '');
      const name = r.who === 'manager' ? whoName : sampleClient;
      const base = r.mode === 'initials' ? (oidInitials(name) + '-' + oidDM()) : 'AW-1043';
      const el2 = el.querySelector('#oid-preview');
      if (el2) el2.innerHTML = `Пример: <b>${esc(base)}</b> · при совпадении ${esc(base)}-1`;
    };
    if (userSel) userSel.onchange = ()=>{
      fill(userSel.value === '__all' ? c.default : (((c.byUser || {})[userSel.value]) || c.default));
    };
    ['#oid-mode','#oid-who','#oid-date'].forEach(q => {
      const e = el.querySelector(q); if (e) e.onchange = preview;
    });
    preview();
    const save = el.querySelector('#oid-save');
    if (save) save.onclick = ()=>{
      const rule = ruleNow();
      const uid = userSel ? userSel.value : u.id;
      if (!admin){
        c.pending = c.pending || {};
        c.pending[u.id] = rule;
        toast('Правило отправлено на одобрение', 'ok');
      } else if (uid === '__all'){
        c.default = rule;
        toast('Общее правило сохранено', 'ok');
      } else {
        c.byUser = c.byUser || {};
        c.byUser[uid] = rule;
        toast('Правило профиля сохранено', 'ok');
      }
      try { logAudit(`Нумерация заказов: ${orderIdRuleText(rule)} — ${uid==='__all'?'все':((S.users.find(x=>x.id===uid)||{}).full_name||uid)}`, 'Настройки'); } catch(e){}
      saveState(); APP.render();
    };
    el.querySelectorAll('[data-oid-ok]').forEach(b => b.onclick = ()=>{
      const uid = b.dataset.oidOk;
      c.byUser = c.byUser || {};
      c.byUser[uid] = c.pending[uid];
      delete c.pending[uid];
      saveState(); toast('Правило одобрено', 'ok'); APP.render();
    });
    el.querySelectorAll('[data-oid-no]').forEach(b => b.onclick = ()=>{
      delete c.pending[b.dataset.oidNo];
      saveState(); toast('Запрос отклонён', 'info'); APP.render();
    });
  }

  /* ---------- Выплаты и платёжные провайдеры ---------- */
  function scStateBadge(st){
    const map = { approved:['badge--ok','Подтверждён'], pending:['badge--warn','Ждёт подтверждения'], rejected:['badge--err','Отклонён'], none:['badge--outline','Не привязан'] };
    const [cls,label] = map[st] || map.none;
    return `<span class="badge ${cls}">${label}</span>`;
  }
  function payoutProvider(){ return Object.assign({ key:'smartcat', name:'Smartcat', commission:4, topupBonus:5, enabled:true }, ((S.settings.integrations||{}).payout||{})); }
  const RESERVE_TYPE_LABELS = {
    manual_in:'Пополнение', manual_out:'Списание', manual:'Корректировка',
    orderLeft:'Остаток заказа', refund:'Возврат', tax:'Налоги',
    payout:'Выплата', correction:'Корректировка'
  };
  function reserveTypeText(type){ return RESERVE_TYPE_LABELS[type] || 'Движение'; }
  function openReserveHistory(){
    const rows = Finance.reserveList();
    openWinModal({
      title:'История страховочного резерва', icon:'card', wide:true,
      body:`<div class="card card-pad" style="margin:0">
        <div class="row row--between" style="margin-bottom:10px"><span class="small muted">Текущий остаток</span><b>${fmtMoney(Finance.reserveBalance())}</b></div>
        ${rows.length ? `<div class="tbl-wrap"><table class="tbl">
          <thead><tr><th>Дата</th><th>Сумма</th><th>Тип</th><th>Причина</th><th>Автор</th><th></th></tr></thead>
          <tbody>${rows.map(e => {
            const when = new Date(e.at).toLocaleString('ru-RU', { day:'2-digit', month:'2-digit', year:'2-digit', hour:'2-digit', minute:'2-digit' });
            const sign = (Number(e.amount) || 0) > 0 ? '+' : '';
            return `<tr>
              <td class="small faint" style="white-space:nowrap">${when}</td>
              <td class="pay-cell"><b class="${Number(e.amount)<0?'neg':''}">${sign}${fmtMoney(e.amount)}</b></td>
              <td class="small">${esc(reserveTypeText(e.type))}</td>
              <td class="small">${esc(e.reason || '')}${e.comment ? `<br><span class="faint">${esc(e.comment)}</span>` : ''}</td>
              <td class="small faint">${e.source === 'auto' ? 'Автоматически' : esc(e.author_name || 'Админ')}</td>
              <td style="white-space:nowrap"><button class="iconbtn" type="button" data-rv-edit="${esc(e.id)}" title="Исправить">${icon('edit','ico-sm')}</button><button class="iconbtn" type="button" data-rv-del="${esc(e.id)}" title="Удалить">${icon('trash','ico-sm')}</button></td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>` : '<div class="empty" style="padding:26px 0">Нет движений резерва</div>'}
      </div>`,
      onMount:(m, close)=>{
        m.querySelectorAll('[data-rv-edit]').forEach(b => b.onclick = ()=>{
          const e = rows.find(x => x.id === b.dataset.rvEdit);
          if (!e) return;
          const em = openModal({
            title:'Исправить движение резерва', narrow:true,
            body:`<div class="stack" style="gap:10px">
              <div class="field"><label>Сумма, ₽</label><input class="input" id="rv-edit-amount" type="number" step="1" value="${e.amount}"><span class="small faint">Минус — списание.</span></div>
              <div class="field"><label>Причина *</label><textarea class="input" id="rv-edit-reason" rows="3" placeholder="Почему изменили движение">${esc(e.reason || '')}</textarea></div>
              <div class="field"><label>Комментарий</label><input class="input" id="rv-edit-comment" value="${esc(e.comment || '')}" placeholder="Необязательно"></div>
            </div>`,
            footer:`<button class="btn btn--ghost" data-c>Отмена</button><button class="btn btn--primary" data-ok>Сохранить</button>`
          });
          const amount = em.el.querySelector('#rv-edit-amount');
          const reason = em.el.querySelector('#rv-edit-reason');
          const comment = em.el.querySelector('#rv-edit-comment');
          const save = ()=>{
            const amt = Math.round(Number(String(amount.value).replace(',', '.')) || 0);
            if (!amt){ toast('Укажите ненулевую сумму', 'warn'); amount.focus(); return; }
            if (!reason.value.trim()){ toast('Укажите причину', 'warn'); reason.focus(); return; }
            if (Finance.reserveUpdate(e.id, { amount: amt, reason: reason.value, comment: comment.value })){
              em.close(); close(); setTimeout(openReserveHistory, 180);
            } else {
              toast('Не удалось сохранить движение', 'warn');
            }
          };
          em.el.querySelector('[data-ok]').onclick = save;
          em.el.querySelector('[data-c]').onclick = ()=>em.close();
          [amount, comment].forEach(inp => inp.addEventListener('keydown', ev=>{
            if (ev.key === 'Enter'){ ev.preventDefault(); save(); }
          }));
          setTimeout(()=>{ amount.focus(); amount.select(); }, 30);
        });
        m.querySelectorAll('[data-rv-del]').forEach(b => b.onclick = ()=>{
          const e = rows.find(x => x.id === b.dataset.rvDel);
          if (!e || !confirm('Удалить движение резерва? Баланс пересчитается.')) return;
          if (Finance.reserveDelete(e.id)){ close(); setTimeout(openReserveHistory, 180); }
        });
      }
    });
  }
  function openReserveAdjust(dir){
    const bal = Finance.reserveBalance();
    const isIn = dir > 0;
    openWinModal({
      title: isIn ? 'Пополнить страховочный резерв' : 'Списать из страховочного резерва',
      icon:'card', narrow:true,
      body:`<div class="stack" style="gap:12px">
        <div class="row row--between small"><span class="muted">Текущий остаток</span><b class="${bal<0?'neg':''}">${fmtMoney(bal)}</b></div>
        <div class="field"><label>Сумма, ₽ *</label><input class="input" id="reserve-amount" type="number" min="1" step="1" inputmode="numeric" placeholder="Например, 25000"></div>
        <div class="field"><label>Причина *</label><textarea class="input" id="reserve-reason" rows="3" placeholder="${isIn?'Из прибыли, возврат неизрасходованного аванса…':'Возврат клиенту, срочная замена исполнителя…'}"></textarea></div>
        <div class="field"><label>Комментарий</label><input class="input" id="reserve-comment" placeholder="Необязательно: номер заказа, документ, договорённость"></div>
        <p class="small faint" style="margin:0">${isIn?'Сумма добавится к остатку резерва.':'Сумма спишется из резерва; больше остатка списать нельзя.'}</p>
      </div>`,
      footer:`<button class="btn btn--ghost" data-x>Отмена</button><button class="btn ${isIn?'btn--primary':'btn--danger'}" data-reserve-save>${isIn?'Пополнить':'Списать'}</button>`,
      onMount:(m, close)=>{
        m.querySelector('[data-x]').onclick = close;
        m.querySelector('[data-reserve-save]').onclick = ()=>{
          const amount = Math.round(Number(m.querySelector('#reserve-amount').value) || 0);
          const reason = m.querySelector('#reserve-reason').value.trim();
          const comment = m.querySelector('#reserve-comment').value.trim();
          if (amount <= 0){ toast('Укажите сумму больше нуля','warn'); return; }
          if (!reason){ toast('Укажите причину движения','warn'); return; }
          if (!isIn && amount > bal){ toast('Нельзя списать больше остатка резерва','warn'); return; }
          const rec = Finance.reserveAdjust(isIn ? amount : -amount, reason, { comment });
          if (!rec){ toast('Не удалось изменить резерв','err'); return; }
          close();
          toast(isIn ? `Резерв пополнен на ${fmtMoney(amount)}` : `Из резерва списано ${fmtMoney(amount)}`, 'ok');
          try { APP.render(); } catch(e){}
        };
      }
    });
  }
  function payoutsHTML(){
    const u = me();
    const staff = ['admin','top_manager','manager'].includes(u.role);
    const p = Finance.payoutCfg();
    const cfg = Finance.cfg();
    const prov = payoutProvider();
    const provName = esc(prov.name || 'Smartcat');
    const topupBonus = Number(prov.topupBonus ?? 5);
    const topups = (((S.settings.integrations || {}).payout || {}).topups) || [];
    const pend = Finance.pending();
    const skip = Finance.skipInfo();
    const nextCutTs = Finance.nextCut();
    const fmtCut = ts => new Date(ts).toLocaleString('ru-RU', { day:'numeric', month:'long', hour:'2-digit', minute:'2-digit', timeZone:'Europe/Moscow' }) + ' МСК';
    const myId = u.id;
    const reserve = Finance.reserveBalance();
    const reserveRows = Finance.reserveList().slice(0, 8);
    const canReserve = u.role === 'admin';
    const reserveRules = Finance.reserveRules();
    const reserveTypeLabel = RESERVE_TYPE_LABELS;
    const reserveRowsHtml = reserveRows.length ? reserveRows.map(e => {
      const when = new Date(e.at).toLocaleString('ru-RU', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' });
      const sign = (Number(e.amount) || 0) > 0 ? '+' : '';
      return `<div class="row row--between" style="padding:7px 0;border-bottom:1px solid var(--border);gap:12px;align-items:flex-start">
        <span class="small" style="min-width:0">
          <b class="${Number(e.amount)<0?'neg':''}" style="white-space:nowrap">${sign}${fmtMoney(e.amount)}</b>
          <span class="faint"> · ${esc(reserveTypeLabel[e.type] || e.type || 'Движение')}</span><br>
          <span>${esc(e.reason || '')}</span>
          <span class="faint">${e.comment ? ' · ' + esc(e.comment) : ''}</span><br>
          <span class="faint">${when} · ${e.source === 'auto' ? 'автоматически' : esc(e.author_name || 'Админ')}</span>
        </span>
      </div>`;
    }).join('') : '<p class="small faint" style="padding:10px 0;margin:0">Движений пока нет. Резерв начнёт учитываться с первого пополнения.</p>';
    const reserveHtml = !staff ? '' : `<div class="card card-pad" id="reserve-card">
      <div class="row row--between" style="gap:16px;align-items:flex-start;flex-wrap:wrap">
        <div style="min-width:220px;flex:1">
          <h3 style="margin-bottom:6px">Страховочный резерв</h3>
          <p class="small faint" style="margin:0;max-width:620px">Деньги платформы на случай возвратов, срочных замен и налоговых обязательств. Каждое движение фиксируется с причиной и автором, поэтому остаток всегда можно объяснить.</p>
        </div>
        <div style="text-align:right;flex:none">
          <div class="small muted">Остаток</div>
          <b style="font-size:22px;white-space:nowrap" class="${reserve<0?'neg':''}" data-reserve-balance>${fmtMoney(reserve)}</b>
        </div>
      </div>
      ${canReserve ? `<div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap;align-items:center">
        <button class="btn btn--primary btn--sm" type="button" id="reserve-add">Пополнить</button>
        <button class="btn btn--ghost btn--sm" type="button" id="reserve-sub">Списать</button>
        <label class="check" style="display:flex;align-items:center;gap:7px;margin-left:2px">
          <input type="checkbox" id="reserve-rule-left" ${reserveRules.orderLeft?'checked':''}>
          <span class="box"><svg><use href="#i-check-c"/></svg></span>
          <span class="small">Пополнять свободным остатком выполненных заказов</span>
        </label>
      </div>` : ''}
      <div style="margin-top:14px">
        <div class="row row--between" style="margin-bottom:2px"><b class="small">История движений</b><button class="rev-link" type="button" id="reserve-all">Вся история →</button></div>
        ${reserveRowsHtml}
      </div>
    </div>`;
    const rows = Object.entries(pend.byUser).map(([uid, amount]) => {
      const usr = userById(uid) || { full_name:uid };
      const sc = Finance.scOf(uid);
      return `<div class="row row--between" style="padding:6px 0;border-bottom:1px solid var(--border)">
        <span class="small"><b>${esc(usr.full_name)}</b> · ${esc(usr.role==='executor'?'исполнитель':usr.role==='manager'||usr.role==='top_manager'?'менеджер':'админ')}
          <span class="faint">${sc.status==='approved'?'· '+provName+' '+esc(sc.login||'—'):'· '+provName+' не привязан'}</span></span>
        <b class="small" style="white-space:nowrap">${fmtMoney(amount)}</b>
      </div>`;
    }).join('') || '<p class="small faint">В текущем периоде долгов нет.</p>';
    const allOrders = Finance.payoutOrders();
    const exclSet = new Set(Finance.excludedIds());
    const list = allOrders.map(o => {
      const d = Finance.debts(o);
      const names = Object.keys(d.byUser).map(uid => (userById(uid)||{}).full_name).filter(Boolean).join(', ');
      const off = exclSet.has(o.order_id);
      return `<div class="row row--between" style="padding:5px 0;gap:8px;${off?'opacity:.55':''}">
        <span class="small" style="min-width:0">${esc(o.order_id)} · ${esc(names)}${off?' · <span class="faint">не в выплате</span>':''}</span>
        <span class="row" style="gap:8px;flex:none"><b class="small" style="white-space:nowrap">${fmtMoney(d.total)}</b>
          <button class="btn btn--sm ${off?'btn--soft':'btn--ghost'}" data-po-exc="${esc(o.order_id)}" data-back="${off?1:0}">${off?'Вернуть':'Убрать'}</button></span>
      </div>`;
    }).join('') || '<p class="small faint">Нет выполненных заказов с неоплаченными долями.</p>';

    const scRows = (S.users||[]).filter(x => x.ext && ['executor','manager','top_manager'].includes(x.role) && (staff || x.id===myId)).map(x => {
      const sc = Finance.scOf(x.id);
      return `<div class="row row--between" data-sc-row="${esc(x.full_name+' '+(sc.login||''))}" style="padding:6px 0;border-bottom:1px solid var(--border);gap:8px">
        <span class="small" style="min-width:0">${esc(x.full_name)} ${scStateBadge(sc.status)}<br><span class="faint">${esc(sc.login||'логин не указан')}</span></span>
        <span class="row" style="gap:6px;flex:none">
          ${staff && sc.status==='pending'?`<button class="btn btn--sm btn--primary" data-sc-ok="${x.id}">Подтвердить</button><button class="btn btn--sm btn--ghost" data-sc-no="${x.id}">Отклонить</button>`:''}
          ${staff && sc.status!=='approved'?`<button class="btn btn--sm btn--soft" data-sc-req="${x.id}">${sc.login?'Запросить заново':'Прикрепить'}</button>`:''}
          ${x.id===myId && sc.status!=='approved'?`<button class="btn btn--sm btn--soft" data-sc-req="${x.id}">Привязать свой аккаунт</button>`:''}
        </span>
      </div>`;
    }).join('');

    const myDebt = (() => {
      const mine = [];
      (S.orders||[]).forEach(o => { const d = Finance.debts(o); if (d.byUser[myId]) mine.push({o, amount:d.byUser[myId]}); });
      return mine.reduce((a,x)=>a+x.amount,0);
    })();
    const myNet = Math.round(myDebt * (1 - Finance.cfg().commission / 100));

    return `
    ${reserveHtml}
    <div class="card card-pad">
      <h3 style="margin-bottom:6px">Выплаты</h3>
      <p class="small faint">По умолчанию — 1-го и 15-го числа в 15:00 МСК. В выплату попадают <b>все выполненные заказы с неоплаченными долями</b> — в том числе завершённые вне текущего периода. Любой заказ можно убрать из выплаты вручную и вернуть обратно.</p>
      <div class="row row--between" style="margin-top:10px;gap:10px;flex-wrap:wrap">
        <span class="badge ${p.enabled?'badge--ok':'badge--outline'}">${p.enabled?'Расписание включено':'Расписание выключено'}</span>
        <span class="badge badge--outline badge--period">${esc(Finance.fmtPeriod(pend.period))}</span>
      </div>
      <p class="small" style="margin-top:8px">Ближайшая выплата по расписанию: <b>${fmtCut(nextCutTs)}</b>${skip?` · <span class="badge badge--warn">разово отменена</span>`:''}</p>
    </div>

    ${staff?`<div class="card card-pad">
      <h3 style="margin-bottom:10px">Расписание</h3>
      <div class="cols-2 grid" style="gap:12px">
        <div class="field"><label>Дни месяца</label><input class="input" id="po-days" value="${p.days.join(', ')}" placeholder="1, 15"></div>
        <div class="field"><label>Время (МСК)</label><input class="input" id="po-time" type="time" value="${esc(p.time)}"></div>
        <div class="field"><label>Автоматически</label>
          <label class="check" style="display:flex;padding-top:6px"><input type="checkbox" id="po-auto" ${p.auto?'checked':''}><span class="box"><svg><use href="#i-check-c"/></svg></span><span class="small">по расписанию</span></label>
          <label class="check" style="display:flex;margin-top:6px"><input type="checkbox" id="po-on" ${p.enabled?'checked':''}><span class="box"><svg><use href="#i-check-c"/></svg></span><span class="small">выплаты включены</span></label></div>
      </div>
      <p class="small faint" style="margin-top:8px">Доли админа и менеджера настраиваются в «Калькуляторе и услугах».</p>
      <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">
        <button class="btn btn--primary btn--sm" id="po-save">Сохранить расписание</button>
        <button class="btn btn--soft btn--sm" id="po-run">Выплатить сейчас</button>
        ${p.enabled&&p.auto?`<button class="btn btn--ghost btn--sm" id="po-skip">${skip?'Вернуть выплату':'Отменить разово'}</button>`:''}
        <button class="btn btn--ghost btn--sm" id="po-export">Экспорт для ${provName}</button>
        <span class="small faint" style="flex-basis:100%">В выгрузку попадают только подтверждённые ${provName}-аккаунты; остальным — обычная ручная выплата.</span>
      </div>
    </div>`:''}

    <div class="card card-pad">
      <h3 style="margin-bottom:8px">К выплате ${staff?'сейчас':''}</h3>
      ${staff?`
      <div class="row row--between" style="margin-bottom:8px"><span class="small faint">Итого</span><b>${fmtMoney(pend.total)}</b></div>
      <div class="row row--between" style="margin-bottom:10px"><span class="small faint">Сборы провайдера (ориентир) / на руки</span><b class="small">${fmtMoney(pend.commission)} / ${fmtMoney(pend.net)}</b></div>`:`
      <div class="row row--between" style="margin-bottom:10px"><span class="small faint">К выплате за вычетом ${cfg.commission}%</span><b>${fmtMoney(myNet)}</b></div>`}
      ${staff?rows:''}
      ${staff?`<h4 class="small" style="margin:12px 0 4px">Заказы к выплате${pend.excluded?' · убрано вручную: '+pend.excluded:''}</h4>${list}`:''}
      ${!staff?`<p class="small faint">Выплата приходит на привязанный аккаунт ${provName} или вне системы — по договорённости с менеджером. Сумма «на руки» — ориентир, итоговая зависит от способа выплаты.</p>`:''}
    </div>

    <div class="card card-pad">
      <h3 style="margin-bottom:8px">${provName}</h3>
      <p class="small faint">Аккаунт прикрепляет админ или менеджер, либо исполнитель сам — с подтверждением менеджера или админа.</p>
      <input class="input" id="sc-q" placeholder="Поиск по имени или логину" style="margin:8px 0">
      <div class="sc-list" id="sc-list">${scRows}</div>
      <button class="btn btn--ghost btn--sm" id="sc-more" style="margin-top:8px">Показать ещё</button>
    </div>

    ${u.role==='admin' ? `<div class="card card-pad" style="margin-top:14px">
      <h3 style="margin-bottom:6px">Пополнение ${provName}</h3>
      <p class="small faint">Пополнение на счёт ${provName}. Админу начисляется ${topupBonus}% от суммы, уведомление приходит в колокольчик.</p>
      <div class="row" style="gap:8px;flex-wrap:wrap;align-items:flex-end">
        <div class="field" style="flex:1;min-width:190px"><label>Сумма пополнения, ₽</label><input class="input" id="sc-topup-amount" type="number" min="0" step="1" placeholder="Например, 10000"></div>
        <button class="btn btn--primary btn--sm" id="sc-topup">Пополнить</button>
      </div>
      <div class="small faint" id="sc-topup-info" style="margin-top:8px">Будет начислено 0 ₽ (${topupBonus}%).</div>
      ${topups.length ? `<div class="small faint" style="margin-top:8px">Последние пополнения:<br>${topups.slice(0,3).map(t => `${fmtDT(t.at)} — ${fmtMoney(t.amount)} · +${fmtMoney(t.bonus)}`).join('<br>')}</div>` : ''}
    </div>` : ''}`;
  }
  function bindPayouts(el){
    const p = Finance.payoutCfg();
    /* Имя провайдера нужно и обработчикам (текст подтверждения ручной
       выплаты), а не только разметке — раньше оно было только в payoutsHTML
       и кнопка «Выплатить сейчас» падала с provName is not defined. */
    const provName = payoutProvider().name || 'Smartcat';
    const topupAmount = el.querySelector('#sc-topup-amount');
    const topupInfo = el.querySelector('#sc-topup-info');
    const topupBtn = el.querySelector('#sc-topup');
    const topupRate = Number(payoutProvider().topupBonus ?? 5);
    const paintTopup = ()=>{
      const amount = Math.max(0, Math.round(Number(topupAmount ? topupAmount.value : 0) || 0));
      if (topupInfo) topupInfo.textContent = `Будет начислено ${fmtMoney(Math.round(amount * topupRate / 100))} (${topupRate}%).`;
    };
    if (topupAmount){
      topupAmount.addEventListener('input', paintTopup);
      paintTopup();
    }
    if (topupBtn) topupBtn.onclick = ()=>{
      const amount = Math.max(0, Math.round(Number(topupAmount ? topupAmount.value : 0) || 0));
      if (!amount){ toast('Укажите сумму пополнения','warn'); return; }
      const admin = me();
      const bonus = Math.round(amount * topupRate / 100);
      S.settings.integrations = S.settings.integrations || {};
      S.settings.integrations.payout = S.settings.integrations.payout || {};
      const ip = S.settings.integrations.payout;
      ip.topups = Array.isArray(ip.topups) ? ip.topups : [];
      ip.topups.unshift({ id:uid(), at:Date.now(), amount, bonus, by:admin.id });
      ip.topups = ip.topups.slice(0, 20);
      Finance.credit(admin.id, bonus);
      pushNotifTo(admin, `Пополнение ${payoutProvider().name || 'Smartcat'}`,
        `Пополнение ${fmtMoney(amount)} · начислено ${topupRate}%: ${fmtMoney(bonus)}`,
        'i-card', { kind:'smartcat_topup', amount, bonus });
      try { logAudit(`Пополнение ${payoutProvider().name || 'Smartcat'} ${fmtMoney(amount)}; админу ${topupRate}% — ${fmtMoney(bonus)}`, 'Финансы'); } catch(e){}
      saveState();
      APP.render();
    };
    const rAdd = el.querySelector('#reserve-add');
    if (rAdd) rAdd.onclick = ()=>openReserveAdjust(1);
    const rSub = el.querySelector('#reserve-sub');
    if (rSub) rSub.onclick = ()=>openReserveAdjust(-1);
    const rAll = el.querySelector('#reserve-all');
    if (rAll) rAll.onclick = ()=>openReserveHistory();
    const rRule = el.querySelector('#reserve-rule-left');
    if (rRule) rRule.onchange = ()=>{
      S.settings.finance = Object.assign({}, S.settings.finance, {
        reserveRules: Object.assign({}, (S.settings.finance || {}).reserveRules, { orderLeft: rRule.checked })
      });
      saveState();
      try { logAudit(rRule.checked ? 'Включено автопополнение резерва из остатка выполненных заказов' : 'Выключено автопополнение резерва из остатка выполненных заказов', 'Финансы'); } catch(e){}
      toast(rRule.checked ? 'Правило включено: остаток новых выполненных заказов будет попадать в резерв' : 'Автопополнение резерва выключено', 'ok');
    };
    el.querySelectorAll('[data-po-exc]').forEach(b => b.onclick = ()=>{
      const id = b.dataset.poExc, back = b.dataset.back === '1';
      Finance.setExcluded(id, !back);
      toast(back ? `${id} возвращён в выплату` : `${id} убран из выплаты`, 'info');
      APP.render();
    });
    const save = el.querySelector('#po-save');
    if (save) save.onclick = ()=>{
      const days = String((el.querySelector('#po-days')||{}).value||'').split(/[^0-9]+/).map(Number).filter(d=>d>=1&&d<=28);
      const time = ((el.querySelector('#po-time')||{}).value||'15:00').trim() || '15:00';
      /* cfg в этом обработчике нет: комиссия — ориентир провайдера, здесь не сохраняется */
      S.settings.payout = Object.assign({}, p, {
        enabled: !!((el.querySelector('#po-on')||{}).checked),
        auto: !!((el.querySelector('#po-auto')||{}).checked),
        days: days.length?days:p.days, time
      });
      saveState(); toast('Расписание выплат сохранено','ok');
      try { logAudit('Настройка выплат: дни '+S.settings.payout.days.join(',')+' в '+time+' МСК','Оплата'); } catch(e){}
      APP.render();
    };
    const skipBtn = el.querySelector('#po-skip');
    if (skipBtn) skipBtn.onclick = ()=>{
      const on = !Finance.skipInfo();
      const s = Finance.skipNextPayout(on);
      const when = s ? new Date(s.at).toLocaleString('ru-RU', { day:'numeric', month:'long', hour:'2-digit', minute:'2-digit', timeZone:'Europe/Moscow' }) + ' МСК' : '';
      toast(on ? `Выплата ${when} отменена разово` : 'Разовая отмена снята — выплата снова в расписании', 'info');
      try { logAudit(on ? 'Разовая отмена выплаты по расписанию' : 'Разовая отмена выплаты снята', 'Оплата'); } catch(e){}
      APP.render();
    };
    const run = el.querySelector('#po-run');
    if (run) run.onclick = async ()=>{
      const pend = Finance.pending();
      if (!pend.orders.length){ toast('В этом периоде нет неоплаченных выполненных заказов','info'); return; }
      const ok = await confirmModal({
        title:'Выплатить сейчас?', okText:'Выплатить '+fmtMoney(pend.total),
        text:`Будет закрыто ${pend.orders.length} заказов. Исполнителям и менеджерам — ${fmtMoney(pend.total)}, комиссия ${provName} ${cfgCom()}% (индивидуальна): ${fmtMoney(pend.commission)}. На руки — ${fmtMoney(pend.net)}.`,
        checkbox:'Проверил суммы и получателей'
      });
      if (!ok) return;
      const r = Finance.runPayout({ manual:true });
      if (r.ok){
        toast(`Выплата ${fmtMoney(r.total)} проведена`,'ok');
        if (typeof CRM !== 'undefined' && CRM.refreshMoneyUsers) CRM.refreshMoneyUsers(Object.keys(r.byUser || {}));
        APP.render();
      }
      else toast(r.why,'warn');
    };
    function cfgCom(){ return Finance.cfg().commission; }
    const exp = el.querySelector('#po-export');
    if (exp) exp.onclick = ()=>{
      const pend = Finance.pending();
      const uids = Object.keys(pend.byUser).filter(uid => Finance.isPayoutRecipient(uid));
      if (!uids.length){ toast('Нет данных для экспорта','info'); return; }
      const payloads = uids.map(uid => Finance.smartcatPayload(uid, pend.orders.filter(o => Finance.debts(o).byUser[uid]))).filter(Boolean);
      if (!payloads.length){ toast('Нет подтверждённых '+provName+'-аккаунтов — выгружать нечего','warn'); return; }
      const amount = payloads.reduce((s,p) => s + (Number(p.totals && p.totals.amount) || 0), 0);
      const commission = payloads.reduce((s,p) => s + (Number(p.totals && p.totals.commission) || 0), 0);
      const skipped = uids.length - payloads.length;
      const data = { schema:'smartcat.payout.batch.v1', generatedAt:new Date().toISOString(), period:{ from:new Date(pend.period.from).toISOString(), to:new Date(pend.period.to).toISOString() }, payouts: payloads, totals:{ amount, commission, net:amount-commission } };
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
      a.download='smartcat-payout-'+new Date().toISOString().slice(0,10)+'.json'; a.click();
      toast('Smartcat: '+payloads.length+' получателей'+(skipped?', пропущено без привязки: '+skipped:''),'ok');
    };
    /* Список аккаунтов: постранично, чтобы не рендерить сотни строк сразу */
    const scPage = 8; let scShown = scPage;
    const scRowsAll = ()=> [...el.querySelectorAll('#sc-list [data-sc-row]')];
    const scApply = ()=>{
      const q = (el.querySelector('#sc-q')?.value || '').trim().toLowerCase();
      let visible = 0;
      scRowsAll().forEach(r=>{
        const match = !q || r.dataset.scRow.toLowerCase().includes(q);
        if (!match){ r.hidden = true; return; }
        visible++;
        r.hidden = visible > scShown;
      });
      const more = el.querySelector('#sc-more');
      if (more){ const total = scRowsAll().filter(r=>!q || r.dataset.scRow.toLowerCase().includes(q)).length; more.hidden = total <= scShown; }
    };
    const scq = el.querySelector('#sc-q');
    if (scq) scq.oninput = ()=>{ scShown = scPage; scApply(); };
    const scMore = el.querySelector('#sc-more');
    if (scMore) scMore.onclick = ()=>{ scShown += scPage; scApply(); };
    scApply();
    el.querySelectorAll('[data-sc-ok]').forEach(b=>b.onclick=()=>{ Finance.approveSmartcat(b.dataset.scOk); toast('Аккаунт подтверждён','ok'); APP.render(); });
    el.querySelectorAll('[data-sc-no]').forEach(b=>b.onclick=()=>{ Finance.rejectSmartcat(b.dataset.scNo); toast('Запрос отклонён','warn'); APP.render(); });
    el.querySelectorAll('[data-sc-req]').forEach(b=>b.onclick=()=>{
      const uid=b.dataset.scReq; const usr=userById(uid); if(!usr) return;
      const cur=Finance.scOf(uid);
      const pname = payoutProvider().name || 'платёжный сервис';
      openWinModal({ title:'Привязка аккаунта', narrow:true, icon:'card',
        body:`<p class="small">Логин в ${esc(pname)} для <b>${esc(usr.full_name)}</b>. Запрос уйдёт на подтверждение.</p>
          <div class="field" style="margin-top:10px"><label>Логин</label><input class="input" id="sc-login" value="${esc(cur.login||'')}" autocomplete="off"></div>`,
        footer:`<button class="btn btn--ghost" data-x>Отмена</button><button class="btn btn--primary" data-send>Отправить запрос</button>`,
        onMount:(mm,cl)=>{
          mm.querySelector('[data-x]').onclick = cl;
          const inp = mm.querySelector('#sc-login'); if (inp) setTimeout(()=>inp.focus(), 60);
          mm.querySelector('[data-send]').onclick = ()=>{
            const login=(inp.value||'').trim();
            if(!login){ toast('Укажите логин','warn'); inp.focus(); return; }
            Finance.requestSmartcat(uid, login);
            toast('Запрос на привязку отправлен на подтверждение','ok');
            cl(); APP.render();
          };
        } });
    });
  }
  /* Тип записи: у админа ToDo — это ещё и идеи продукта с багами, а не
     только рабочие поручения. Тип хранится в самой записи (t.type). */
  const TODO_TYPES = {
    task: { label:'Задача', cls:'c-gray' },
    idea: { label:'Идея', cls:'c-violet' },
    bug:  { label:'Баг', cls:'c-red' }
  };
  let todoFilter = 'all';
  function todoType(t){ return TODO_TYPES[t && t.type] ? t.type : 'task'; }

  /* Связи ToDo: напоминание, тикет или заказ. В записи храним reminder_id,
     link_type ('ticket'|'order') и link_id — без дублирования текста. */
  const TODO_LINK_ICON = { ticket:'tickets', order:'orders' };
  const todoTicketIdOf = t => t ? (t.link_ticket || (t.link_type === 'ticket' ? t.link_id : '') || '') : '';
  const todoOrderIdOf = t => t ? (t.link_order || (t.link_type === 'order' ? t.link_id : '') || '') : '';
  const todoLinkInfo = (type, id) => {
    if (!type || !id) return null;
    if (type === 'ticket'){
      const tk = (S.tickets||[]).find(x=>x.id===id);
      return { type:'ticket', id, label: tk ? '#'+tk.id.slice(0,4).toUpperCase() : 'Тикет',
        sub: tk ? (tk.subject||'') : 'не найден', alive:!!tk };
    }
    if (type === 'order'){
      const o = (S.orders||[]).find(x=>x.id===id);
      return { type:'order', id, label: o ? (o.order_id||'Заказ') : 'Заказ',
        sub: o ? ((clientById(o.client_id)||{}).full_name||'') : 'не найден', alive:!!o };
    }
    return null;
  };
  const todoLinkOf = t => {
    const type = t && (t.link_type || (todoTicketIdOf(t) ? 'ticket' : todoOrderIdOf(t) ? 'order' : ''));
    const id = type === 'ticket' ? todoTicketIdOf(t) : type === 'order' ? todoOrderIdOf(t) : '';
    return todoLinkInfo(type, id);
  };
  const todoLinksOf = t => [
    ['ticket', todoTicketIdOf(t)],
    ['order', todoOrderIdOf(t)]
  ].map(([type,id]) => todoLinkInfo(type,id)).filter(Boolean);
  const todoReminderOf = t => t && t.reminder_id ? (S.reminders||[]).find(r=>r.id===t.reminder_id) : null;
  const todoLocalInput = ts => {
    const d = new Date(ts); if (!isFinite(d.getTime())) return '';
    const p = n => String(n).padStart(2,'0');
    return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  const todoLinkPickHtml = (ticketId, orderId) => {
    const parts = [];
    if (ticketId){
      const l = todoLinkInfo('ticket', ticketId);
      if (l) parts.push(`${icon('tickets','ico-sm')}<span>${esc(l.label)}</span>`);
    }
    if (orderId){
      const l = todoLinkInfo('order', orderId);
      if (l) parts.push(`${icon('orders','ico-sm')}<span>${esc(l.label)}</span>`);
    }
    return parts.length ? parts.join('<span class="td-link-pick__sep">·</span>') : 'Без связи';
  };
  const TODO_STATUS_SHORT = { waiting:'В ожидании', work:'В работе', done:'Выполнен', revision:'Доработка', problem:'Проблема', draft:'Черновик', archived:'Архив' };
  const todoLinkItems = (u2, type, cur) => {
    if (type === 'ticket'){
      return noDemo(S.tickets||[]).filter(x=>isStaff(u2.role) || x.user_id===u2.id)
        .sort((a,b)=>(b.created_at||0)-(a.created_at||0))
        .map(tk=>({ type:'ticket', id:tk.id, label:'#'+tk.id.slice(0,4).toUpperCase(),
          sub:tk.subject||'', meta:{new:'Новое',in_progress:'В работе',resolved:'Решено'}[tk.status]||tk.status||'' }));
    }
    const curOrder = cur && (cur.order_id || (cur.link_type === 'order' ? cur.link_id : ''));
    return ordersFor(u2).filter(o=>o.status!=='archived' || o.id === curOrder)
      .sort((a,b)=>(b.created_at||0)-(a.created_at||0))
      .map(o=>({ type:'order', id:o.id, label:o.order_id||'Заказ',
        sub:(clientById(o.client_id)||{}).full_name||'', meta:TODO_STATUS_SHORT[o.status]||o.status||'' }));
  };
  const todoLinkPicker = (u2, cur) => new Promise(resolve => {
    const sel = {
      ticket_id: (cur && (cur.ticket_id || (cur.link_type === 'ticket' ? cur.link_id : ''))) || '',
      order_id: (cur && (cur.order_id || (cur.link_type === 'order' ? cur.link_id : ''))) || ''
    };
    let tab = sel.order_id && !sel.ticket_id ? 'order' : 'ticket';
    let page = 0, q = '', settled = false, paintT = 0;
    const done = v => { if (settled) return; settled = true; resolve(v); };
    const m = openWinModal({
      title:'Связать задачу', narrow:true, route:'settings',
      body:`<div class="stack" style="gap:10px">
        <div class="seg" id="td-pick-tabs">
          <button type="button" data-pick-tab="ticket" class="${tab==='ticket'?'on':''}">Тикеты</button>
          <button type="button" data-pick-tab="order" class="${tab==='order'?'on':''}">Заказы</button>
        </div>
        <div class="field"><input class="input" id="td-pick-q" placeholder="Поиск: номер, тема, клиент" autocomplete="off"></div>
        <div id="td-pick-list" class="stack" style="gap:6px"></div>
        <div class="row row--between" id="td-pick-pager" style="gap:8px">
          <button class="btn btn--ghost btn--sm" type="button" id="td-pick-prev">←</button>
          <span class="small faint" id="td-pick-info"></span>
          <button class="btn btn--ghost btn--sm" type="button" id="td-pick-next">→</button>
        </div>
      </div>`,
      footer:`<button class="btn btn--ghost" data-clear>Без связи</button><span class="spacer"></span><button class="btn btn--ghost" data-c>Отмена</button><button class="btn btn--primary" data-ok>Готово</button>`,
      onClose:()=>done(null)
    });
    const list = m.el.querySelector('#td-pick-list');
    const info = m.el.querySelector('#td-pick-info');
    const prev = m.el.querySelector('#td-pick-prev');
    const next = m.el.querySelector('#td-pick-next');
    const search = m.el.querySelector('#td-pick-q');
    const PAGE = 7;
    const render = () => {
      const all = todoLinkItems(u2, tab, cur);
      const text = q.trim().toLowerCase();
      const items = text ? all.filter(x => (x.label+' '+x.sub+' '+x.meta+' '+x.id).toLowerCase().includes(text)) : all;
      const pages = Math.max(1, Math.ceil(items.length / PAGE));
      if (page >= pages) page = pages - 1;
      const slice = items.slice(page*PAGE, page*PAGE + PAGE);
      list.innerHTML = slice.map(x=>{
        const on = x.type === 'ticket' ? sel.ticket_id === x.id : sel.order_id === x.id;
        return `<button type="button" class="td-pick-item ${on?'on':''}" data-pick-type="${esc(x.type)}" data-pick-id="${esc(x.id)}">
          <span class="badge ${x.type==='ticket'?'c-gray':'c-violet'}">${x.type==='ticket'?'Тикет':'Заказ'}</span>
          <span style="flex:1;min-width:0"><b class="small">${esc(x.label)}</b><br><span class="faint" style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.sub||'—')}</span></span>
          ${on ? '<span class="badge c-green">выбрано</span>' : `<span class="small faint" style="white-space:nowrap">${esc(x.meta||'')}</span>`}
        </button>`;
      }).join('') || '<p class="small faint" style="padding:10px 0;margin:0">Ничего не найдено</p>';
      if (info) info.textContent = `Стр. ${page+1} из ${pages} · ${items.length}`;
      if (prev) prev.disabled = page <= 0;
      if (next) next.disabled = page >= pages - 1;
      m.el.querySelectorAll('[data-pick-tab]').forEach(b=>b.classList.toggle('on', b.dataset.pickTab===tab));
    };
    const paint = (animate=false) => {
      clearTimeout(paintT);
      if (!animate){ render(); return; }
      list.classList.add('is-switching');
      paintT = setTimeout(()=>{
        render();
        list.classList.remove('is-switching');
        list.classList.add('is-entering');
        requestAnimationFrame(()=>list.classList.remove('is-entering'));
      }, 120);
    };
    m.el.querySelectorAll('[data-pick-tab]').forEach(b=>b.onclick=()=>{ tab=b.dataset.pickTab; page=0; q=''; if (search) search.value=''; paint(true); });
    if (search) search.oninput = ()=>{ q=search.value; page=0; paint(false); };
    if (prev) prev.onclick = ()=>{ if (page>0){ page--; paint(true); } };
    if (next) next.onclick = ()=>{ page++; paint(true); };
    list.onclick = e=>{
      const b = e.target.closest('[data-pick-type]');
      if (!b) return;
      const type = b.dataset.pickType, id = b.dataset.pickId;
      if (type === 'ticket') sel.ticket_id = sel.ticket_id === id ? '' : id;
      else sel.order_id = sel.order_id === id ? '' : id;
      paint(false);
    };
    const clear = m.el.querySelector('[data-clear]');
    if (clear) clear.onclick = ()=>{ done({ ticket_id:'', order_id:'' }); m.close(); };
    const cancel = m.el.querySelector('[data-c]');
    if (cancel) cancel.onclick = ()=>{ done(null); m.close(); };
    const ok = m.el.querySelector('[data-ok]');
    if (ok) ok.onclick = ()=>{ done({ ticket_id:sel.ticket_id, order_id:sel.order_id }); m.close(); };
    paint(false);
  });
  const todoLinkChip = (t, type, id) => {
    const l = todoLinkInfo(type, id); if (!l) return '';
    return `<button type="button" class="td-link ${l.alive?'':'is-dead'}" data-td-link="${esc(t.id)}" data-td-link-type="${esc(type)}" data-td-link-id="${esc(id)}" title="${esc(type==='ticket'?'Открыть тикет':'Открыть заказ')}">${icon(TODO_LINK_ICON[type],'ico-sm')}<span>${esc(l.label)}</span></button>`;
  };
  const todoReminderChip = t => {
    const r = todoReminderOf(t); if (!r) return '';
    const when = r.done ? 'напоминание закрыто'
      : new Date(r.at).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
    return `<span class="td-remind ${r.done?'is-done':''}" title="Напоминание">${icon('clock','ico-sm')}<span>${esc(when)}</span></span>`;
  };
  const todoSubs = t => {
    if (!Array.isArray(t.subtasks)) return [];
    return t.subtasks.map((x, i) => typeof x === 'string'
      ? { id: (t.id || 't') + '-s' + i, text: x, done: false }
      : { id: x.id || ((t.id || 't') + '-s' + i), text: String(x.text || ''), done: !!x.done });
  };
  const todoSubsHTML = t => {
    const subs = todoSubs(t);
    if (!subs.length) return '';
    return `<span class="td-subs">${subs.map(s => `<span class="td-sub ${s.done?'is-done':''}" data-td-sub-row="${esc(s.id)}">
      <label class="check" style="gap:5px;margin:0"><input type="checkbox" data-td-sub-toggle="${esc(s.id)}" ${s.done?'checked':''}><span class="box"><svg><use href="#i-check-c"/></svg></span></label>
      <span class="td-sub__text">${esc(s.text)}</span>
      <button type="button" class="iconbtn" data-td-sub-edit="${esc(s.id)}" title="Редактировать подпункт">${icon('edit','ico-sm')}</button>
      <button type="button" class="iconbtn" data-td-sub-del="${esc(s.id)}" title="Удалить подпункт">${icon('x','ico-sm')}</button>
    </span>`).join('')}<button type="button" class="btn btn--ghost btn--sm td-sub-add" data-td-sub-add="${esc(t.id)}">${icon('plus','ico-sm')} Подпункт</button></span>`;
  };
  const todoMeta = t => {
    const parts = [...todoLinksOf(t).map(l=>todoLinkChip(t, l.type, l.id)), todoReminderChip(t)].filter(Boolean);
    const subs = todoSubs(t);
    if (subs.length) parts.push(`<span class="td-remind" title="Подпункты">${icon('check-c','ico-sm')}<span>${subs.length} подп.</span></span>`);
    if (Array.isArray(t.files) && t.files.length) parts.push(`<span class="td-remind" title="Файлы">${icon('clip','ico-sm')}<span>${t.files.length} файл(ов)</span></span>`);
    const extra = [];
    if (Array.isArray(t.files) && t.files.length) extra.push(`<span class="small faint">${t.files.map(f=>`<a href="${esc(f.dataUrl||'')}" download="${esc(f.name||'файл')}">${esc(f.name||'файл')}</a>`).join(' · ')}</span>`);
    return (parts.length || extra.length) ? `<span class="td-meta">${parts.join('')}${extra.join('')}</span>` : '';
  };
  const todoCloseReminder = t => {
    const r = todoReminderOf(t);
    if (r && !r.done){ r.done = true; r.fired = true; }
  };
  const todoExportMeta = t => {
    const meta = [];
    todoLinksOf(t).forEach(l => meta.push((l.type==='ticket'?'тикет ':'заказ ')+l.label+(l.sub?' · '+l.sub:'')));
    const r = todoReminderOf(t);
    if (r) meta.push(`напоминание: ${new Date(r.at).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}${r.done?' (закрыто)':''}`);
    if (t && t.archived) meta.unshift('архив');
    return meta.length ? `  > ${meta.join(' · ')}` : '';
  };
  function openTodoTicket(id){
    const t = (S.tickets||[]).find(x=>x.id===id);
    if (!t){ toast('Тикет не найден','warn'); return; }
    openWinModal({ title:`Тикет · ${t.subject}`, narrow:true, route:'tickets',
      body:`<p class="small" style="color:var(--text-2)">${nl2br(t.message)}</p><p class="small faint" style="margin-top:10px">От: ${esc((userById(t.user_id)||{}).full_name||'')} ${t.order_id?'· заказ '+esc(t.order_id):''} · ${fmtDT(t.created_at)}</p>`,
      footer:`<button class="btn btn--primary" data-x>Закрыть</button>`,
      onMount:(m2,c2)=>{ const x=m2.querySelector('[data-x]'); if (x) x.onclick=c2; } });
  }

  /* ---------- Услуги калькулятора: экспорт и импорт ---------- */
  /* Один формат на все виды выгрузки: ниша, услуга, цена, единица, маржа.
     Импорт узнаёт колонки по заголовку, нишу — по названию или id. */
  function calcSvcRows(){
    const out = [['Ниша','Услуга','Цена','Единица','Маржа']];
    (S.niches || []).forEach(n => (S.calcServices[n.id] || []).forEach(s => {
      out.push([n.name, s.name, Number(s.price) || 0, s.unit || '', Number(s.margin) || 0]);
    }));
    return out;
  }
  function calcSvcCsv(){
    const cell = v => /[;"\n]/.test(String(v)) ? '"' + String(v).replace(/"/g,'""') + '"' : String(v);
    return '\ufeff' + calcSvcRows().map(r => r.map(cell).join(';')).join('\r\n');
  }
  function calcSvcJson(){
    const services = {};
    (S.niches || []).forEach(n => {
      services[n.name] = (S.calcServices[n.id] || []).map(s => ({ name:s.name, price:Number(s.price)||0, unit:s.unit||'', margin:Number(s.margin)||0 }));
    });
    return JSON.stringify({ version:1, exported_at:new Date().toISOString(),
      niches:(S.niches||[]).map(n=>({ id:n.id, name:n.name })), services }, null, 2);
  }
  function calcSvcDownload(name, content, mime){
    const blob = new Blob([content], { type:mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 4000);
  }
  /* Скачивание JSON-пакетов миграции и бекапов. */
  function migDownload(name, obj){
    calcSvcDownload(name, JSON.stringify(obj, null, 2), 'application/json');
  }
  function exportCalcServices(kind){
    const k = kind === 'csv' || kind === 'json' ? kind : 'xlsx';
    if (!dataRequestGate({ kind:'export', entity:'calc-services:'+k, title:'Экспорт услуг калькулятора',
      details:'Формат: ' + k.toUpperCase() + ' · все услуги и цены' })) return;
    const stamp = new Date().toISOString().slice(0,10);
    if (k === 'csv') calcSvcDownload(`uslugi_${stamp}.csv`, calcSvcCsv(), 'text/csv;charset=utf-8');
    else if (k === 'json') calcSvcDownload(`uslugi_${stamp}.json`, calcSvcJson(), 'application/json');
    else calcSvcDownload(`uslugi_${stamp}.xlsx`, AWX.writeSheets({ 'Услуги': calcSvcRows() }), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    logAudit(`Экспорт услуг калькулятора (${k.toUpperCase()})`, 'Настройки');
    toast(`Услуги выгружены: ${k.toUpperCase()}`, 'ok');
  }
  function calcSvcNum(v){
    const s = String(v == null ? '' : v).replace(/[₽\s\u00a0]/g, '').replace(',', '.');
    if (s === '') return 0;
    const n = Number(s);
    return isFinite(n) ? n : null;
  }
  function calcSvcNiche(v){
    const s = String(v == null ? '' : v).trim().toLowerCase();
    if (!s) return null;
    const n = (S.niches || []).find(x => x.id.toLowerCase() === s || x.name.toLowerCase() === s);
    return n ? n.id : null;
  }
  function calcSvcParseCsv(text){
    const src = String(text || '').replace(/^\ufeff/, '');
    const first = src.split(/\r?\n/)[0] || '';
    const delim = (first.match(/;/g)||[]).length >= (first.match(/,/g)||[]).length ? ';' : ',';
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < src.length; i++){
      const ch = src[i];
      if (q){
        if (ch === '"'){ if (src[i+1] === '"'){ cur += '"'; i++; } else q = false; }
        else cur += ch;
      }
      else if (ch === '"') q = true;
      else if (ch === delim){ row.push(cur); cur = ''; }
      else if (ch === '\n'){ row.push(cur); rows.push(row); row = []; cur = ''; }
      else if (ch !== '\r') cur += ch;
    }
    row.push(cur);
    if (row.length > 1 || row[0] !== '') rows.push(row);
    return rows;
  }
  const CALC_SVC_HEADERS = {
    niche:['ниша','категория','направление'],
    name:['услуга','название','наименование'],
    price:['цена','цена, ₽','стоимость','цена руб'],
    unit:['единица','ед.','единица измерения','за что'],
    margin:['маржа','маржа, %','маржа %','маржа платформы']
  };
  function calcSvcParseTable(rows){
    const items = [], errors = [];
    const norm = v => String(v == null ? '' : v).trim().toLowerCase();
    const head = (rows[0] || []).map(norm);
    const idx = key => {
      for (const nm of CALC_SVC_HEADERS[key]){ const i = head.indexOf(nm); if (i >= 0) return i; }
      return -1;
    };
    let cols = { niche:idx('niche'), name:idx('name'), price:idx('price'), unit:idx('unit'), margin:idx('margin') };
    const hasHeader = cols.name >= 0 || cols.niche >= 0 || cols.price >= 0;
    if (!hasHeader) cols = { niche:0, name:1, price:2, unit:3, margin:4 };
    for (let r = hasHeader ? 1 : 0; r < rows.length; r++){
      const row = rows[r] || [];
      const name = String(row[cols.name] == null ? '' : row[cols.name]).trim();
      if (!name) continue;
      const nid = calcSvcNiche(row[cols.niche]);
      if (!nid){ errors.push(`строка ${r+1}: ниша «${String(row[cols.niche]||'').trim()||'—'}» не найдена`); continue; }
      const price = cols.price >= 0 ? calcSvcNum(row[cols.price]) : 0;
      if (price == null || price < 0){ errors.push(`строка ${r+1}: цена не число`); continue; }
      const margin = cols.margin >= 0 ? calcSvcNum(row[cols.margin]) : 0;
      items.push({ nid, name, price:Math.round(price), unit:String(row[cols.unit]||'').trim(),
        margin:Math.min(90, Math.max(0, Math.round(margin || 0))) });
    }
    return { items, errors };
  }
  function calcSvcParseJson(data){
    const items = [], errors = [];
    const push = (nid, s) => {
      const name = String((s && s.name) || '').trim();
      if (!name) return;
      const price = calcSvcNum(s.price);
      if (price == null || price < 0){ errors.push(`«${name}»: цена не число`); return; }
      items.push({ nid, name, price:Math.round(price), unit:String(s.unit || '').trim(),
        margin:Math.min(90, Math.max(0, Math.round(calcSvcNum(s.margin) || 0))) });
    };
    const fromMap = (map, allowId) => {
      Object.entries(map || {}).forEach(([key, list]) => {
        const nid = calcSvcNiche(key) || (allowId && S.calcServices[key] ? key : null);
        if (!nid){ errors.push(`ниша «${key}» не найдена`); return; }
        (Array.isArray(list) ? list : []).forEach(s => push(nid, s));
      });
    };
    if (Array.isArray(data)){
      data.forEach(x => {
        const nid = calcSvcNiche(x.niche || x.nish_id || x.niche_name);
        if (!nid) errors.push(`«${x.name || '—'}»: ниша не найдена`); else push(nid, x);
      });
    } else if (data && data.services && typeof data.services === 'object'){
      fromMap(data.services, false);
    } else if (data && data.calcServices && typeof data.calcServices === 'object'){
      fromMap(data.calcServices, true);
    } else {
      errors.push('неизвестный формат JSON');
    }
    return { items, errors };
  }
  function calcSvcApply(items){
    let added = 0, updated = 0;
    items.forEach(it => {
      const list = S.calcServices[it.nid] = S.calcServices[it.nid] || [];
      const ex = list.find(s => String(s.name).trim().toLowerCase() === it.name.toLowerCase());
      if (ex){ ex.price = it.price; ex.unit = it.unit; ex.margin = it.margin; updated++; }
      else { list.push({ id:'cs' + uid(), name:it.name, price:it.price, unit:it.unit, margin:it.margin }); added++; }
    });
    return { added, updated };
  }
  function calcSvcPickFile(){
    return new Promise(res => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.xlsx,.csv,.json';
      inp.style.display = 'none';
      document.body.appendChild(inp);
      inp.addEventListener('change', () => { const f = inp.files && inp.files[0]; inp.remove(); res(f || null); });
      inp.click();
    });
  }
  async function importCalcServices(file){
    if (!dataRequestGate({ kind:'import', entity:'calc-services', title:'Импорт услуг калькулятора',
      details:'Загрузка услуг, цен и единиц из XLSX/CSV/JSON' })) return null;
    const f = file || await calcSvcPickFile();
    if (!f) return null;
    const nm = String(f.name || '').toLowerCase();
    let parsed = null;
    try {
      if (nm.endsWith('.json')) parsed = calcSvcParseJson(JSON.parse(await f.text()));
      else if (nm.endsWith('.csv')) parsed = calcSvcParseTable(calcSvcParseCsv(await f.text()));
      else {
        const wb = await AWX.read(f);
        const sh = (wb.sheets || [])[0];
        parsed = calcSvcParseTable(sh ? sh.rows : []);
      }
    } catch(e){
      toast('Не удалось прочитать файл: ' + ((e && e.message) || e), 'err');
      return null;
    }
    if (!parsed || !parsed.items.length){
      toast((parsed && parsed.errors[0]) || 'В файле не нашлось услуг', 'warn');
      return null;
    }
    const ok = await confirmModal({
      title:'Импорт услуг',
      okText:'Импортировать',
      text:`В файле ${parsed.items.length} ${parsed.items.length === 1 ? 'услуга' : 'услуг'}${parsed.errors.length ? `, пропущено ${parsed.errors.length}` : ''}. Совпадающие по нише и названию обновятся, новые добавятся.`
    });
    if (!ok) return null;
    const res = calcSvcApply(parsed.items);
    logAudit(`Импорт услуг: добавлено ${res.added}, обновлено ${res.updated}${parsed.errors.length ? `, пропущено ${parsed.errors.length}` : ''}`, 'Настройки');
    saveState();
    toast(`Импорт услуг: +${res.added} · обновлено ${res.updated}${parsed.errors.length ? ` · пропущено ${parsed.errors.length}` : ''}`, 'ok');
    return { changed:true, added:res.added, updated:res.updated, skipped:parsed.errors.length };
  }
  function calcSvcNormVal(nid, sid){
    const v = (((S.calcSettings || {}).dailyNormSvc || {})[nid] || {})[sid];
    return v != null && Number(v) > 0 ? v : '';
  }
  function calcSvcRowsHTML(nid){
    const showMargin = user().role === 'admin';
    const list = S.calcServices[nid] || [];
    return list.map(s => `<tr data-sid="${s.id}"${s.parent ? ` class="calc-svc-sub"` : ''}>
      <td><input class="input" data-f="name" value="${esc(s.name)}" style="padding:6px 10px;min-width:220px"></td>
      <td><input class="input" data-f="desc" value="${esc(s.desc||'')}" placeholder="Описание для калькулятора" style="padding:6px 10px;min-width:240px"></td>
      <td><input class="input" data-f="price" type="number" min="0" value="${s.price}" style="padding:6px 10px;width:100px"></td>
      <td><input class="input" data-f="unit" value="${esc(s.unit||'')}" style="padding:6px 10px"></td>
      <td ${showMargin?'':'hidden'}><input class="input" data-f="margin" type="number" min="0" max="90" value="${s.margin||0}" style="padding:6px 10px;width:76px"></td>
      <td><input class="input" data-f="norm" type="number" min="0" step="0.1" value="${calcSvcNormVal(nid,s.id)}" placeholder="${dailyNormFor(nid)||'—'}" style="padding:6px 10px;width:86px"></td>
      <td style="width:76px;white-space:nowrap"><button class="iconbtn" data-sub-add="${s.id}" title="Добавить подпункт — уточнение внутри услуги">${icon('plus','ico-sm')}</button><button class="iconbtn" data-del="${s.id}" title="Удалить услугу">${icon('trash')}</button></td>
    </tr>`).join('');
  }
  function calcExtraRowsHTML(nid){
    const list = (((S.calcSettings || {}).extras || {})[nid]) || [];
    /* Подпункты стоят сразу под своей опцией — как у услуг. */
    const ordered = list.filter(e => e && !e.parent)
      .flatMap(e => [e, ...list.filter(x => x && x.parent === e.id)]);
    const rest = list.filter(e => e && e.parent && !list.some(p => p && p.id === e.parent));
    return [...ordered, ...rest].map(e => `<tr data-eid="${e.id}"${e.parent ? ` class="calc-extra-sub" data-eparent="${esc(e.parent)}"` : ''}>
      <td><input class="input" data-ef="name" value="${esc(e.name||'')}" placeholder="${e.parent?'Название подпункта':'Название опции'}" style="padding:6px 10px${e.parent?';padding-left:26px':''}"></td>
      <td><input class="input" data-ef="price" type="number" min="0" value="${Number(e.price)||0}" style="padding:6px 10px;width:100px"></td>
      <td><input class="input" data-ef="pct" type="number" min="0" max="200" value="${Number(e.pct)||0}" style="padding:6px 10px;width:86px"></td>
      <td><input class="input" data-ef="unit" value="${esc(e.unit||'')}" placeholder="за час / % от стоимости" style="padding:6px 10px"></td>
      <td><label class="check"><input type="checkbox" data-ef="active" ${e.active!==false?'checked':''}><span class="box"><svg><use href="#i-check-c"/></svg></span></label></td>
      <td style="width:76px;white-space:nowrap"><button class="iconbtn" data-esub-add="${e.id}" title="Добавить подпункт опции">${icon('plus','ico-sm')}</button><button class="iconbtn" data-extra-del="${e.id}" title="Удалить опцию">${icon('trash','ico-sm')}</button></td>
    </tr>`).join('');
  }
  /* Калькулятор в CRM живёт отдельным файлом — отдаём ему те же функции */
  window.CalcServices = { exportServices:exportCalcServices, importServices:importCalcServices };

  /* ---------- Юридические документы ---------- */
  /* Тексты по умолчанию — их же правит админ в «Справке и документах».
     С экрана входа документы открываются модалкой: маршрут #/docs там
     недоступен, пока пользователь не вошёл (раньше ссылки вели в никуда). */
  const DEFAULT_DOCUMENTS = [
    { title:'Пользовательское соглашение', body:'Договор между пользователем и сервисом Audiowizard: предмет, права и обязанности сторон, порядок оказания услуг обработки контента, ответственность и порядок разрешения споров. Актуальная редакция от 01.08.2026.' },
    { title:'Политика конфиденциальности', body:'Мы обрабатываем персональные данные (ФИО, контакты, реквизиты) в целях исполнения заказов. Данные хранятся с шифрованием AES-256, не передаются третьим лицам, кроме случаев, предусмотренных законодательством РФ. Вы можете запросить удаление данных в любой момент.' },
    { title:'Правила сервиса', body:'Квоты и ограничения: чаевые не более 100% стоимости заказа и 10 000 ₽ разово; файлы удаляются автоматически через 90 дней; рейтинги исполнителей изменяются через голосование менеджеров; материалы заказов принадлежат заказчику (ст. 146, 183 УК РФ).' },
    { title:'Справка и FAQ', body:'Как создать заказ: раздел «Заказы» → «Новый заказ» → заполните карточку. Как загрузить файл: перетащите его в форму заказа. Как сменить тему: аватар → «Тема».' }
  ];
  function legalDocs(){
    const list = (S.settings && S.settings.documents) || [];
    return list.length ? list : DEFAULT_DOCUMENTS;
  }
  function openLegalDoc(title){
    const doc = legalDocs().find(x => String(x.title || '').trim() === String(title || '').trim())
      || { title: title || 'Документ', body: 'Текст документа пока не заполнен.' };
    openModal({
      title: esc(doc.title),
      narrow: true,
      body: `<div class="small" style="white-space:pre-line;line-height:1.6;color:var(--text-2)">${esc(doc.body || '')}</div>`,
      footer: '<button class="btn btn--primary" data-legal-ok>Понятно</button>',
      onMount: (m, close) => {
        const b = m.querySelector('[data-legal-ok]');
        if (b) b.onclick = close;
      }
    });
  }

  function settingsView(root, section){
    const u = user();
    /* Раздел пришёл из маршрута (#/settings/profile) или это вход в настройки */
    const fromRoute = !!section;
    section = section || settingsSection || 'profile';
    let sections = [
      ['profile','Профиль','clients'], ['look','Внешний вид','palette'], ['notify','Уведомления и рассылки','bell'],
      ['reminders','Напоминания','clock'],
      ['security','Безопасность','shield'], ['keys','Горячие клавиши','terminal'],
      ['docs','Справка и документы','file'],
      ...(['admin','top_manager','manager','executor'].includes(u.role)?[['payouts','Выплаты и оплата','card']]:[]),
      ...(['admin','top_manager','manager'].includes(u.role)?[['orderids','Нумерация заказов','cart']]:[]),
      ...(['admin','top_manager','manager'].includes(u.role)?[['calc','Калькулятор и услуги','calc']]:[]),
      ...(u.role==='admin'?[['tech','Технические работы','alert']]:[]),
      ...(u.role==='admin'?[['product','Демо-режим и версии','flag'],['data','Данные и бекапы','db']]:[]),
      /* «О приложении» — всегда последний пункт, у всех ролей */
      ['about','О приложении','info']
    ];
    /* На телефоне клавиатурных сокращений нет: раздел «Горячие клавиши»
       целиком убираем, чтобы в настройках не мелькали «CTRL + …». */
    if (isNarrowUI()) sections = sections.filter(s => s[0] !== 'keys');
    /* Защита: если запрошенная секция недоступна текущей роли (её нет в
       списке), принудительно показываем профиль. Закрывает утечку, когда
       админская вкладка «пережила» выход и вход менее привилегированным
       пользователем. */
    if (!sections.some(s=>s[0]===section)) section = 'profile';
    if (settingsSection !== section) settingsSection = section;
    /* Роли для доступа к документам — все роли системы (клиенты и исполнители тоже) */
    const ALL_DOC_ROLES = [
      { id:'admin',       label:'Админ' },
      { id:'top_manager', label:'Топ-менеджер' },
      { id:'manager',     label:'Менеджер' },
      { id:'executor',    label:'Исполнитель' },
      { id:'client',      label:'Клиент' }
    ];
    const docRolesLabel = d => (!d.roles || !d.roles.length)
      ? 'Все'
      : ALL_DOC_ROLES.filter(r => d.roles.includes(r.id)).map(r => r.label).join(', ');
    const renderSec = (animate = true)=>{
      const el = root.querySelector('#set-body');
      if (el.__calcClick){ el.removeEventListener('click', el.__calcClick); el.__calcClick = null; }
      if (section==='profile') el.innerHTML = profileHTML(u);
      if (section==='look') el.innerHTML = lookHTML(u);
      if (section==='notify') el.innerHTML = notifyHTML(u);
      if (section==='reminders') el.innerHTML = todosHTML(u);
      if (section==='security') el.innerHTML = securityHTML(u);
      if (section==='keys') el.innerHTML = keysHTML();
      if (section==='docs') el.innerHTML = docsHTML();
      if (section==='about') el.innerHTML = aboutSectionHTML();
      if (section==='calc') el.innerHTML = calcHTML();
      if (section==='data') el.innerHTML = dataHTML();
      if (section==='product') el.innerHTML = productHTML();
      if (section==='tech') el.innerHTML = techHTML();
      if (section==='payouts') el.innerHTML = payoutsHTML();
      if (section==='orderids') el.innerHTML = orderIdsHTML();
      /* Анимация только при переключении секции: на первом открытии настроек
         не запускаем её одновременно с .view-in, иначе страница мигает дважды. */
      el.classList.remove('set-sec-in');
      if (animate){ void el.offsetWidth; el.classList.add('set-sec-in'); }
      if (section==='calc') bindCalc(el); else if (section==='product') bindProduct(el); else if (section==='tech') bindTech(el);
      else if (section==='payouts') bindPayouts(el);
      else if (section==='orderids') bindOrderIds(el);
      else bindSection(section, el);
    };
    root.innerHTML = `
      <div class="page-head"><div><h2>${__t('settings.title','Настройки')}</h2><div class="sub">${__t('settings.subtitle','Профиль, внешний вид, безопасность и документы')}</div></div></div>
      <div class="settings-grid${isMobileSettings() && fromRoute ? ' set-detail' : ''}">
        <div class="settings-nav card card-pad" style="padding:8px">
          ${sections.map(([id,label,ic])=>`<button class="side__link ${section===id?'on':''}" data-sec="${id}" style="width:100%">${icon(ic)}<span>${label}</span></button>`).join('')}
        </div>
        <div class="set-main">
          <button class="btn btn--ghost btn--sm set-back" type="button" data-set-back ${isMobileSettings() && fromRoute ? '' : 'hidden'}>${icon('chev-r','ico-sm')} Настройки</button>
          <div id="set-body" class="stack"></div>
        </div>
      </div>`;
    /* Телефон: список разделов ↔ экран раздела, с плавным переходом */
    const mobileState = (detail, animate)=>{
      const grid = root.querySelector('.settings-grid');
      if (!grid) return;
      grid.classList.toggle('set-detail', !!detail);
      const back = root.querySelector('[data-set-back]');
      if (back) back.hidden = !detail;
      if (animate){
        const target = detail ? root.querySelector('.set-main') : root.querySelector('.settings-nav');
        if (target){ target.classList.remove('set-in'); void target.offsetWidth; target.classList.add('set-in'); }
      }
    };
    const backBtn = root.querySelector('[data-set-back]');
    /* Телефон: при «Назад» список разделов встаёт туда, где его оставили.
       scrollIntoView уводил его на самый верх — под липкую шапку, и бургер
       закрывал первый пункт. */
    let navScroll = 0;
    if (backBtn) backBtn.onclick = ()=>{
      mobileState(false, true);
      const nav = root.querySelector('.settings-nav');
      if (!nav || !isMobileSettings()) return;
      const headEl = document.querySelector('.head');
      const headH = headEl ? Math.round(headEl.getBoundingClientRect().height) : 60;
      /* Ниже этого порога прокручивать нельзя: список окажется под шапкой */
      const floor = Math.max(0, Math.round(nav.getBoundingClientRect().top + window.scrollY - headH - 10));
      const y = Math.max(floor, navScroll);
      try { window.scrollTo({ top: y, behavior:'smooth' }); }
      catch(e){ window.scrollTo(0, y); }
    };
    $$('[data-sec]', root).forEach(b=>b.onclick=()=>{
      section=b.dataset.sec; settingsSection=section; $$('[data-sec]',root).forEach(x=>x.classList.toggle('on', x===b)); renderSec();
      /* Раздел настроек живёт в адресе: F5 не должен возвращать «Профиль» */
      if (route.name === 'settings' && location.hash !== '#/settings/' + section){
        try { history.replaceState(null, '', '#/settings/' + section); } catch(e){}
      }
      if (isMobileSettings()){
        navScroll = window.scrollY;
        mobileState(true, true);
        /* После входа в раздел показываем его начало, а не середину списка,
           с которой пришли. Двойной вызов гасит scroll anchoring браузера. */
        window.scrollTo(0, 0);
        requestAnimationFrame(()=>{ try { window.scrollTo({ top:0, behavior:'smooth' }); } catch(e){ window.scrollTo(0,0); } });
      }
    });
    renderSec(false);

    function profileHTML(u2){
      return `<div class="card card-pad"><h3 style="margin-bottom:14px">Профиль</h3>
        <div class="row" style="gap:16px;margin-bottom:16px">
          <span class="avatar avatar--lg" id="pf-avatar-preview" title="Нажмите для просмотра" style="${u2.avatar?`background-image:url('${u2.avatar}')`:''}${u2.avatar?'':'display:inline-flex'}">${u2.avatar?'':initials(u2.full_name)}<span class="dot dot--online"></span></span>
          <div><button class="btn btn--ghost btn--sm" id="pf-avatar">${icon('edit')} Загрузить аватар</button>
          <input type="file" id="pf-avatar-file" accept="image/*" hidden>
          ${u2.avatar?`<button class="btn btn--ghost btn--sm" id="pf-avatar-clear" style="margin-left:6px">${icon('trash')} Убрать</button>`:''}
          <p class="small faint" style="margin-top:6px">Загрузите своё фото — коллеги и заказчики увидят того, с кем работают</p></div>
        </div>
        <div class="cols-2 grid" style="gap:12px">
          <div class="field"><label>ФИО / Название</label><input class="input" id="pf-name" value="${esc(u2.full_name)}"></div>
          <div class="field"><label>Логин</label><input class="input" id="pf-login" value="${esc(u2.username)}" autocomplete="off" spellcheck="false"></div>
          <div class="field"><label>Email</label><input class="input" id="pf-email" value="${esc(u2.email)}"></div>
          <div class="field"><label>Телефон</label><input class="input" id="pf-phone" value="${esc(u2.phone)}"></div>
        </div>
        <div class="field" style="margin-top:12px"><label>Город (часовой пояс)</label>
          <div class="row" style="gap:8px;align-items:center">
            <select class="input" id="pf-city" style="flex:1">${TZ_CITIES.map(([c,z])=>`<option value="${c}|${z}" ${((u2.city||'Москва')+'|'+(u2.tz||'Europe/Moscow'))===c+'|'+z?'selected':''}>${esc(tzOptionLabel(c,z))}</option>`).join('')}</select>
            <button class="btn btn--ghost btn--sm" type="button" id="pf-geo" style="flex:none">Определить</button>
          </div>
          <div class="tiny faint" style="margin-top:4px">В списке — UTC и текущее местное время. Время дедлайнов — в вашем поясе; VPN может подменить пояс, проверьте город.</div>
        </div>
        <div class="cols-2 grid" style="gap:12px;margin-top:12px">
          <div class="field"><label>Пол</label><select class="input" id="pf-gender">
            <option value="">Не указан</option>
            <option value="female" ${u2.gender==='female'?'selected':''}>Женский</option>
            <option value="male" ${u2.gender==='male'?'selected':''}>Мужской</option>
          </select></div>
          <div class="field"><label>Дата рождения</label><input class="input" type="date" id="pf-birthdate" max="${new Date().toISOString().slice(0,10)}" value="${esc(u2.birthdate||'')}"></div>
        </div>
        <div class="field" style="margin-top:12px"><label>О себе</label><textarea class="input" id="pf-about">${esc(u2.about||'')}</textarea></div>
        <div class="row row--between" style="margin-top:12px"><b class="small">Рабочий статус</b>
          <div class="seg" id="pf-ws"><button data-w="working" class="${u2.ext&&u2.ext.workStatus==='not_working'?'':'on'}">Работаю</button><button data-w="not_working" class="${u2.ext&&u2.ext.workStatus==='not_working'?'on':''}">Не работаю</button></div></div>
        ${u2.role==='executor'?`<div class="row row--between" style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border)">
          <div><b class="small">Брать заказы из пула автоматически</b>
            <div class="small faint">Новые заказы без исполнителей по вашим специализациям будут сразу назначаться вам, пока вы «Работаете». Это ваше согласие: без него никто не назначает вас принудительно.</div></div>
          <label class="switch" title="Автозабор из пула"><input type="checkbox" id="pf-auto-take" ${u2.ext&&u2.ext.autoTake?'checked':''}><span class="tr"></span></label>
        </div>`:''}
        <div class="row row--between" style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border)">
          <div><b class="small">Скрывать баланс</b>
            <div class="small faint">Показывать суммы как •••• в шапке, меню и снимках экрана.</div></div>
          <label class="switch" title="Скрывать баланс"><input type="checkbox" id="pf-hide-balance" ${u2.ext&&u2.ext.hideBalance?'checked':''}><span class="tr"></span></label>
        </div>
        <div class="row row--between" style="margin-top:12px">
          <div><b class="small">Маскировать чувствительные данные</b>
            <div class="small faint">На снимках и записи экрана скрывать баланс, заказы, людей и переписки.</div></div>
          <label class="switch" title="Маскировать на снимках"><input type="checkbox" id="pf-capture-privacy" ${S.settings.capturePrivacy!==false?'checked':''}><span class="tr"></span></label>
        </div>
        <div class="row row--between" style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border)">
          <div><b class="small">Черновики заказов</b>
            <div class="small faint">Незаполненная форма заказа сохраняется локально и предлагается при следующем открытии.</div></div>
          <label class="check" title="Автосохранять черновик"><input type="checkbox" id="draft-auto" ${prefsFor().autoDraft!==false?'checked':''}><span class="box"><svg><use href="#i-check-c"/></svg></span></label>
        </div>
        <div class="row row--between" style="margin-top:10px;padding-left:2px">
          <div class="small muted" style="flex:1;min-width:0">Спрашивать «Сохранить черновик?» при закрытии формы</div>
          <label class="check" title="Показывать вопрос при закрытии"><input type="checkbox" id="draft-ask" ${prefsFor().noAskDraft?'':'checked'}><span class="box"><svg><use href="#i-check-c"/></svg></span></label>
        </div>
        <div class="row" style="margin-top:10px;gap:8px" id="draft-actions" hidden>
          <span class="small faint" id="draft-last" style="align-self:center"></span>
          <button class="btn btn--ghost btn--sm" id="draft-clear">${icon('trash','ico-sm')} Очистить черновик</button>
        </div>
        <p class="small faint" style="margin-top:14px">${icon('check-c','ico-sm')} Все изменения сохраняются автоматически.</p></div>`;
    }
    function lookHTML(u2){
      const mode = u2.mode || 'system';
      const accent = u2.accent || 'red';
      return `<div class="card card-pad"><h3 style="margin-bottom:6px">Тема</h3>
        <p class="small muted" style="margin-bottom:10px">Системная следует настройкам ОС. Тёмная — по умолчанию.</p>
        <div class="seg" id="lk-mode">${MODE_LIST.map(m=>`<button data-m="${m}" class="${mode===m?'on':''}">${MODE_LABEL[m]}</button>`).join('')}</div>
        <h3 style="margin:18px 0 6px">Цвет акцента</h3>
        <p class="small muted" style="margin-bottom:10px">Отдельно от темы: одинаково работает в тёмной и светлой.</p>
        <div class="grid" style="grid-template-columns:repeat(2,1fr)">
          ${ACCENT_LIST.map(a=>`<div class="theme-card accent-card ${accent===a?'on':''}" data-accent="${a}">
            <div class="theme-card__preview accent-preview" data-acc="${a}"><span class="ap-dot"></span><span class="ap-dot ap-dot2"></span></div>
            <div class="theme-card__name">${ACCENT_LABEL[a]} ${accent===a?icon('check-c','ico-sm'):''}</div>
          </div>`).join('')}
        </div>
        ${accent==='custom'?`<div class="row" style="gap:10px;margin-top:8px"><input type="color" id="lk-custom-color" value="${S.settings.customAccentColor||'#8f78b0'}" style="width:40px;height:40px;border-radius:10px;border:1px solid var(--border-2);padding:0;cursor:pointer;background:none"><button class="btn btn--ghost btn--sm" id="lk-custom-apply">${icon('check-c')} Применить</button></div>`:''}
        <h3 style="margin:18px 0 6px">Фон приложения</h3>
        <p class="small muted" style="margin-bottom:10px">Мягкий рукописный дудл-фон за интерфейсом.</p>
        <div class="seg" id="lk-appbg" style="flex-wrap:wrap">
          ${[['none','Без фона'],['doodle','Дудлы']]
            .map(([v,label])=>`<button data-bg="${v}" class="${(appBgCur()==='doodle'?'doodle':'none')===v?'on':''}">${label}</button>`).join('')}
        </div>
        <div class="row row--between" style="margin-top:14px"><span><b style="font-size:14px">Отключить анимации</b><br><span class="muted" style="font-size:13px">Убирает плавные переходы и переливы.</span></span>
          <label class="switch"><input type="checkbox" id="lk-noanim" ${S.settings.noAnim?'checked':''}><span class="tr"></span></label></div>
      </div>`;
    }
    function calcHTML(){
      const rows = nid => calcSvcRowsHTML(nid);
      const enabledLangs = Array.isArray((S.calcSettings || {}).languages) && S.calcSettings.languages.length
        ? new Set(S.calcSettings.languages) : null;
      const langList = (typeof SMARTCAT_LANGUAGES !== 'undefined' ? SMARTCAT_LANGUAGES : [])
        .map(([code, name]) => ({ code, label: smartcatLanguageName(code, name) }))
        .sort((a, b) => a.label.localeCompare(b.label, 'ru'));
      /* Ставки «с языка» и «на язык». Старое одно число делили пополам,
         чтобы цена пары не выросла после перехода на два направления. */
      const oldLangRate = code => Math.max(0, Math.min(200, Number((((S.calcSettings || {}).langPctByCode || {})[code]) ?? (S.calcSettings || {}).langPct ?? 10)));
      const langFromVal = code => Math.max(0, Math.min(100, Number((((S.calcSettings || {}).langFromPctByCode || {})[code]) ?? 5)));
      const langToVal = code => Math.max(0, Math.min(100, Number((((S.calcSettings || {}).langToPctByCode || {})[code]) ?? defaultLangToRate(code))));
      const pending = S.settings && S.settings.calcPending;
      const pendingHtml = pending ? `<div class="card card-pad" style="border-color:var(--accent);margin-bottom:12px">
        <b class="small">Изменения на согласовании</b>
        <p class="small faint" style="margin-top:4px">${esc((userById(pending.author)||{}).full_name || 'Сотрудник')} · ${fmtDT(pending.at)}</p>
        ${pending.comment ? `<div class="small" style="margin-top:6px"><b>Комментарий:</b> ${esc(pending.comment)}</div>` : ''}
        ${Array.isArray(pending.changes) && pending.changes.length ? `<div class="small" style="margin-top:6px"><b>Что меняется:</b><ul style="margin:4px 0 0 18px;padding:0">${pending.changes.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
        ${u.role==='admin' ? `<div class="row" style="gap:8px;margin-top:8px"><button class="btn btn--primary btn--sm" data-calc-approve>Принять</button><button class="btn btn--ghost btn--sm" data-calc-reject>Отклонить</button></div>` : `<p class="small" style="margin-top:6px">Ждёт подтверждения администратора.</p>`}
      </div>` : '';
      const financeCard = `<div class="card card-pad" style="margin-bottom:12px"><h3>Доли в заказе</h3>
        <p class="small muted" style="margin-bottom:10px">Доли от суммы каждого заказа. Действуют на новые заказы; в конкретном заказе менеджер может изменить свою долю.</p>
        <div class="cols-2 grid" style="gap:12px">
          ${u.role==='admin'?`<div class="field"><label>Доля админа в заказе, %</label><input class="input" id="calc-admin-margin" type="number" min="0" max="100" step="1" value="${Finance.cfg().adminMargin}"></div>`:''}
          <div class="field"><label>Доля менеджера по умолчанию, %</label><input class="input" id="calc-manager-fee" type="number" min="0" max="100" step="1" value="${Finance.cfg().managerFee}"></div>
          <div class="field"><label>Надбавка за язык по умолчанию, %</label><input class="input" id="calc-lang-pct" type="number" min="0" max="100" step="1" value="${Number(S.calcSettings.langPct ?? 10)}"></div>
        </div>
      </div>`;
      return `${pendingHtml}${financeCard}<div class="card card-pad" style="margin-bottom:12px"><h3 style="margin-bottom:6px">Гонорары менеджеров</h3>
        <p class="small muted" style="margin-bottom:10px">Потолок гонорара — процент от суммы заказа, выше которого менеджер не поднимет свой гонорар. Меняет только администратор.</p>
        <div class="cols-2 grid" style="gap:13px">
          <div class="field"><label>Потолок гонорара менеджера, % от суммы</label><input class="input" id="fee-manager" type="number" min="0" max="100" value="${(S.settings.feeCeilings||{}).manager ?? 25}"></div>
          <div class="field"><label>Потолок гонорара топ-менеджера, % от суммы</label><input class="input" id="fee-top" type="number" min="0" max="100" value="${(S.settings.feeCeilings||{}).top_manager ?? 25}"></div>
          <div class="field"><label>Оплата по квалификации: 1 / 2 / 3 уровень</label>
            <div class="row" style="gap:6px">
              <input class="input" id="qual-1" type="number" min="0.1" max="2" step="0.05" value="${(S.settings.qualPay||{})['1'] ?? 0.8}">
              <input class="input" id="qual-2" type="number" min="0.1" max="2" step="0.05" value="${(S.settings.qualPay||{})['2'] ?? 0.9}">
              <input class="input" id="qual-3" type="number" min="0.1" max="2" step="0.05" value="${(S.settings.qualPay||{})['3'] ?? 1}">
            </div>
            <div class="small faint">Множитель к оплате исполнителя; ниже 3 — ещё и обязательная вычитка.</div>
          </div>
        </div>
        <button class="btn btn--primary btn--sm" id="fee-save" style="margin-top:10px">Сохранить потолки</button>
      </div><div class="card card-pad" style="margin-bottom:12px"><h3>Сроки</h3>
        <p class="small muted" style="margin-bottom:10px">Норма объёма в сутки: срок исполнителя = объём ÷ норма. Клиенту показывается срок с запасом (+30% по умолчанию).</p>
        <div class="field" style="max-width:240px"><label>Запас клиенту, %</label><input class="input" id="calc-buffer" type="number" min="0" max="200" step="1" value="${clientBufferPct()}"></div>
      </div><div class="card card-pad"><h3 style="margin-bottom:6px">Услуги калькулятора</h3>
        <p class="small muted" style="margin-bottom:10px">Перечень услуг, стоимость и маржа платформы — по нишам. Настраивается администратором — владельцем платформы. Калькулятор принимает ввод с клавиатуры.</p>
        <div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:8px;align-items:center">
          <div class="input-wrap" style="flex:1;min-width:220px;max-width:420px">${icon('search')}
            <input class="input" id="calc-svc-q" type="search" placeholder="Поиск по названию или единице" autocomplete="off" spellcheck="false" aria-label="Поиск по услугам" style="padding-left:36px"></div>
          <span class="small faint" id="calc-svc-found"></span>
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:10px">
          <button class="btn btn--ghost btn--sm" data-svc-export="xlsx" type="button">${icon('export')} XLSX</button>
          <button class="btn btn--ghost btn--sm" data-svc-export="csv" type="button">CSV</button>
          <button class="btn btn--ghost btn--sm" data-svc-export="json" type="button">JSON</button>
          <span class="spacer"></span>
          <button class="btn btn--soft btn--sm" data-svc-import type="button">${icon('import')} Импорт услуг</button>
        </div>
        ${S.niches.map(n=>`<div class="card card-pad calc-niche-card" data-calc-niche="${n.id}" style="background:var(--bg-2);margin-top:10px">
          <div class="row row--between"><b class="small">${esc(n.name)}</b>
            <button class="btn btn--ghost btn--sm" data-add="${n.id}">${icon('plus')} Услуга</button></div>
          <div class="tbl-wrap calc-svc-wrap" style="margin-top:8px;border:0"><table class="tbl" style="min-width:940px">
            <thead><tr><th>Услуга</th><th>Описание</th><th>Цена, ₽</th><th>Единица</th><th ${u.role==='admin'?'':'hidden'}>Маржа в цене, %<input class="input" data-margin-all="${n.id}" type="number" min="0" max="90" placeholder="все" style="width:58px;padding:3px 6px;font-size:11px;margin-left:6px" title="Выставить маржу всем услугам группы"></th><th>Норма, ед./сутки<input class="input" data-norm-all="${n.id}" type="number" min="0" step="0.1" placeholder="все" style="width:58px;padding:3px 6px;font-size:11px;margin-left:6px" title="Выставить норму всем услугам группы"></th><th></th></tr></thead>
            <tbody data-niche="${n.id}">${rows(n.id)}</tbody>
          </table></div>
          <div class="row" style="gap:10px;margin-top:10px;flex-wrap:wrap;align-items:flex-end">
            <div class="field" style="max-width:170px"><label>Мин. цена, ₽</label>
              <input class="input" data-min-price="${n.id}" type="number" min="0" step="50" value="${minPriceFor(n.id)}"></div>
            <div class="field" style="max-width:200px"><label>Мин. оплата исполнителю, ₽</label>
              <input class="input" data-min-exec="${n.id}" type="number" min="0" step="10" value="${minExecPriceFor(n.id)}"></div>
            <div class="field" style="max-width:190px"><label>Норма объёма в сутки</label>
              <input class="input" data-daily-norm="${n.id}" type="number" min="0" step="0.1" value="${dailyNormFor(n.id) || ''}" placeholder="ед./сутки"></div>
            <div class="field" style="max-width:150px"><label>Срок, дней</label>
              <input class="input" data-deadline-days="${n.id}" type="number" min="0" step="1" value="${deadlineDaysFor(n.id) || ''}" placeholder="авто"></div>
            <div class="field" style="max-width:210px"><label>Надбавка за срочность, %</label>
              <input class="input" data-rush-pct="${n.id}" type="number" min="0" max="200" step="1" value="${rushPctFor(n.id)}"></div>
            <span class="small faint" style="margin-bottom:8px">0 — общий минимум из «Выплат» и авто-срок. Срочность применяется, если срок короче обычного.</span>
          </div>
          <div class="row row--between" style="margin-top:12px"><span class="small muted">Доп. опции</span>
            <button class="btn btn--ghost btn--sm" data-add-extra="${n.id}" type="button">${icon('plus')} Опция</button></div>
          <div class="tbl-wrap" style="margin-top:6px;border:0"><table class="tbl" style="min-width:0">
            <thead><tr><th>Опция</th><th>Цена, ₽</th><th>Надбавка, %</th><th>Единица</th><th>Вкл.</th><th></th></tr></thead>
            <tbody data-extra="${n.id}">${calcExtraRowsHTML(n.id)}</tbody>
          </table></div>
        </div>`).join('')}
        <div class="card card-pad calc-lang-card" style="background:var(--bg-2);margin-top:10px">
          <div class="row row--between" style="gap:10px;flex-wrap:wrap">
            <b class="small">Языки переводов</b>
            <span class="small faint calc-lang-legend"><span class="calc-lang-rate calc-lang-rate--demo">5</span> / <span class="calc-lang-rate calc-lang-rate--demo">15</span> → 15% за пару</span>
            <span class="small faint" id="calc-langs-count"></span>
          </div>
          <p class="small muted" style="margin:6px 0 8px">Все языки Smartcat по-русски. Найдите нужные и отметьте доступные в калькуляторе. Для каждого языка две ставки: «с» — когда язык оригинал, «на» — когда язык перевода. В паре действует ставка языка перевода («на»): при обмене пары целевым становится другой язык, поэтому цена меняется. Для редкой пары без общего популярного языка калькулятор строит маршрут через английский или русский и считает каждое плечо отдельно.</p>
          <div class="input-wrap">${icon('search')}<input class="input" id="calc-lang-q" type="search" placeholder="Поиск языка: немецкий, китайский…" autocomplete="off" spellcheck="false" aria-label="Поиск языка" style="padding-left:36px"></div>
          <div class="calc-lang-list" id="calc-langs">
            ${langList.map(l => `<label class="check calc-lang-item" data-lang-row data-search="${esc(norm(l.label + ' ' + l.code))}">
              <input type="checkbox" class="calc-lang-cb" value="${esc(l.code)}" ${!enabledLangs || enabledLangs.has(l.code) ? 'checked' : ''}>
              <span class="box"><svg><use href="#i-check-c"/></svg></span>
              <span class="calc-lang-name">${esc(l.label)}</span>
              <span class="calc-lang-fromto" title="Надбавка с языка и на язык, % к сумме">
                <span class="calc-lang-rate-label">с</span><span class="calc-lang-rate-wrap"><input class="input calc-lang-rate" data-lang-from="${esc(l.code)}" type="number" min="0" max="100" step="1" aria-label="Надбавка с языка ${esc(l.label)}, %" value="${langFromVal(l.code)}"><span class="calc-lang-rate-unit">%</span></span>
                <span class="calc-lang-rate-label">на</span><span class="calc-lang-rate-wrap"><input class="input calc-lang-rate" data-lang-to="${esc(l.code)}" type="number" min="0" max="100" step="1" aria-label="Надбавка на язык ${esc(l.label)}, %" value="${langToVal(l.code)}"><span class="calc-lang-rate-unit">%</span></span>
              </span>
            </label>`).join('')}
          </div>
          <div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap">
            <button class="btn btn--ghost btn--sm" type="button" data-langs-all>Выбрать все</button>
            <button class="btn btn--ghost btn--sm" type="button" data-langs-none>Оставить один</button>
            <span class="small faint" id="calc-langs-found"></span>
          </div>
        </div>
        <p class="small faint" id="calc-svc-empty" hidden style="margin:10px 0 0"></p>
        <button class="btn btn--primary" id="calc-save" style="margin-top:14px">${icon('check-c')} Сохранить услуги</button>
      </div>
      <div class="card card-pad" style="margin-top:14px">
        <h3 style="margin-bottom:6px">Промокоды и скидки</h3>
        <p class="small muted" style="margin-bottom:12px">Код, процент и условие. «Разовый» гасится после применения, «за объём» включается сам, когда часов стенограмм не меньше указанного.</p>
        <div class="tbl-wrap" style="border:0"><table class="tbl" style="min-width:0">
          <thead><tr><th>Код</th><th>Скидка, %</th><th>Условие</th><th>От, ч</th><th>Ниша</th><th>Активен</th><th></th></tr></thead>
          <tbody id="promo-rows">${promoRows()}</tbody>
        </table></div>
        <div class="row" style="gap:8px;margin-top:10px">
          <button class="btn btn--ghost btn--sm" id="promo-add" type="button">${icon('plus')} Промокод</button>
          <button class="btn btn--primary btn--sm" id="promo-save" type="button">${icon('check-c')} Сохранить промокоды</button>
        </div>
      </div>`;
    }
    /* Строки промокодов: одна разметка для рендера и добавления новой. */
    function promoRow(p){
      return `<tr data-promo="${p.id}">
        <td><input class="input" data-pf="code" value="${esc(p.code)}" style="padding:6px 10px;width:120px"></td>
        <td><input class="input" data-pf="percent" type="number" min="0" max="90" value="${+p.percent || 0}" style="padding:6px 10px;width:80px"></td>
        <td><select class="input" data-pf="kind" style="padding:6px 10px">
          <option value="once" ${p.kind !== 'volume' ? 'selected' : ''}>Разовый</option>
          <option value="volume" ${p.kind === 'volume' ? 'selected' : ''}>За объём</option>
        </select></td>
        <td><input class="input" data-pf="minHours" type="number" min="0" value="${+p.minHours || 0}" style="padding:6px 10px;width:80px"></td>
        <td><select class="input" data-pf="nish" style="padding:6px 10px;max-width:150px">
          <option value="" ${!p.nish ? 'selected' : ''}>Все ниши</option>
          ${(S.niches || []).map(n => `<option value="${esc(n.id)}" ${p.nish === n.id ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}
        </select></td>
        <td><label class="check"><input type="checkbox" data-pf="active" ${p.active !== false ? 'checked' : ''}><span class="box"><svg><use href="#i-check-c"/></svg></span></label></td>
        <td><button class="iconbtn" type="button" data-promo-del="${p.id}" title="Удалить">${icon('trash','ico-sm')}</button></td>
      </tr>`;
    }
    function promoRows(){
      return (S.settings.promos || []).map(promoRow).join('');
    }
    function todosHTML(u2){
      /* Умный планировщик: ToDo список, отсортированный от наиболее важного
         к наименее важному (приоритет 1 = критично … 5 = не срочно).
         Хранится в S.todos (per-user); заготовки-варианты — для всех ролей. */
      const mine = (S.todos||[]).filter(t=>t.owner_id===u2.id);
      const active = mine.filter(t=>!t.archived);
      const archived = mine.filter(t=>t.archived);
      const byPrio = (a,b)=> (a.done?1:0)-(b.done?1:0) || (a.prio||5)-(b.prio||5) || ((b.created_at||0)-(a.created_at||0));
      const sorted = [...active].sort(byPrio);
      const openCount = sorted.filter(t=>!t.done).length;
      const isAdminTodo = u2.role === 'admin';
      const OPEN_BUGS = sorted.filter(t=>!t.done && todoType(t)==='bug').length;
      const CNT = { all: sorted.length, task:0, idea:0, bug:0 };
      sorted.forEach(t => { CNT[todoType(t)]++; });
      const PRESETS = isAdminTodo
        ? ['Исправить баг: ', 'Идея: ', 'Проверить релиз', 'Разобрать отчёты об ошибках', 'Обновить бриф Клоду']
        : ['Позвонить клиенту', 'Проверить статус заказов', 'Согласовать счёт',
           'Поставить задачу исполнителю', 'Ответить на тикеты', 'Проверить дедлайны',
           'Обновить документы', 'Подготовить отчёт', 'Разобрать почту'];
      const PRIO_LABEL = { 1:'Критично', 2:'Важно', 3:'Обычно', 4:'Не срочно', 5:'Когда-нибудь' };
      return `<div class="card card-pad">
        <h3 style="margin-bottom:10px">Умный планировщик (ToDo)</h3>
        <p class="small muted" style="margin:0 0 12px">Задачи сортируются от важного к наименее важному.${OPEN_BUGS ? ` <span class="badge c-red" style="margin-left:4px">открытых багов: ${OPEN_BUGS}</span>` : ''} Варианты для быстрого старта — ниже.</p>
        <div class="row td-add-row" style="gap:8px;margin-bottom:8px;flex-wrap:wrap">
          <div class="field" style="flex:1;min-width:180px"><input class="input" id="td-text" placeholder="Что нужно сделать?"></div>
          <div class="field" style="flex:none;max-width:130px">
            <select class="input" id="td-type">
              ${Object.entries(TODO_TYPES).map(([k,v])=>`<option value="${k}">${v.label}</option>`).join('')}
            </select>
          </div>
          <div class="field" style="flex:none;max-width:180px">
            <select class="input" id="td-prio">
              ${[1,2,3,4,5].map(p=>`<option value="${p}">${p} — ${PRIO_LABEL[p]}</option>`).join('')}
            </select>
          </div>
          <div style="align-self:center"><button class="btn btn--primary btn--sm" id="td-add">${icon('plus','ico-sm')} Добавить</button></div>
        </div>
        <div class="row" style="gap:8px;margin-bottom:8px;flex-wrap:wrap">
          <div class="field" style="flex:1;min-width:190px"><label class="small faint">Связать с</label>
            <input type="hidden" id="td-link-ticket" value="">
            <input type="hidden" id="td-link-order" value="">
            <button type="button" class="input td-link-pick" id="td-link-pick" data-td-pick>Без связи</button></div>
          <div class="field" style="flex:none;max-width:230px"><label class="small faint">Напомнить</label>
            <input class="input" type="datetime-local" id="td-remind-at"></div>
          <div class="field" style="flex:none;max-width:150px"><label class="small faint">Повтор</label>
            <select class="input" id="td-repeat"><option value="none">Не повторять</option><option value="daily">Ежедневно</option><option value="weekly">Еженедельно</option><option value="monthly">Ежемесячно</option></select></div>
        </div>
        <div class="row" style="gap:12px;margin-bottom:8px;flex-wrap:wrap;align-items:center">
          <label class="check" style="display:flex;align-items:center;gap:8px"><input type="checkbox" id="td-notify" checked><span class="box"><svg><use href="#i-check-c"/></svg></span><span class="small">Уведомить в колокольчик</span></label>
          <label class="btn btn--ghost btn--sm" style="cursor:pointer">${icon('clip','ico-sm')} Файл<input type="file" id="td-files" multiple hidden></label>
          <span class="small faint" id="td-files-list">Файлы не выбраны</span>
        </div>
        <div class="field" style="margin-bottom:10px"><label class="small faint">Подпункты — каждый с новой строки</label>
          <textarea class="input" id="td-subtasks" rows="2" placeholder="Подпункт 1&#10;Подпункт 2"></textarea></div>
        <div class="chips" style="gap:6px;margin-bottom:12px">
          ${PRESETS.map(p=>`<span class="chip" data-td-preset="${esc(p)}" style="cursor:pointer">${esc(p)}</span>`).join('')}
        </div>
        ${sorted.length ? `<div class="chips" id="td-filters" style="gap:6px;margin:0 0 12px">
          ${[['all','Все'],['task','Задачи'],['bug','Баги'],['idea','Идеи']].map(([k,l])=>`<span class="chip ${todoFilter===k?'on':''}" data-td-filter="${k}" style="cursor:pointer">${l}${CNT[k]?` · ${CNT[k]}`:''}</span>`).join('')}
        </div>` : ''}
        ${sorted.length ? `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 8px">
          <label class="check" style="gap:6px;flex:none"><input type="checkbox" id="td-sel-all" ${openCount?'':'disabled'} aria-label="Выбрать все задачи"><span class="box"><svg><use href="#i-check-c"/></svg></span><span class="small">Выбрать все</span></label>
          <span class="spacer"></span>
          <span class="small faint" id="td-sel-cnt"></span>
          <button class="btn btn--ghost btn--sm" type="button" id="td-close-sel" disabled>Закрыть выбранные</button>
          <button class="btn btn--soft btn--sm" type="button" id="td-close-all" ${openCount?'':'disabled'}>Закрыть все</button>
        </div>
        <div class="stack" style="gap:8px">${sorted.map(t=>{
          const lbl = PRIO_LABEL[t.prio] || ('Приоритет '+t.prio);
          const ty = todoType(t);
          return `<div class="row row--between td-row" data-td-id="${t.id}" data-td-type="${ty}" style="padding:10px 12px;border:1px solid var(--border);border-radius:12px;${t.done?'opacity:.55':''}${todoFilter!=='all'&&todoFilter!==ty?'display:none':''}">
            <span class="small" style="display:flex;gap:8px;align-items:center;min-width:0">
              <label class="check" style="gap:0;flex:none;margin:0" title="Выбрать задачу">
                <input type="checkbox" data-td-check value="${esc(t.id)}" ${t.done?'disabled':''} aria-label="Выбрать задачу">
                <span class="box"><svg><use href="#i-check-c"/></svg></span>
              </label>
              <button type="button" class="td-partial ${t.partial?'on':''}" data-td-partial="${t.id}" title="В процессе / частично выполнено" aria-pressed="${t.partial?'true':'false'}">${icon('check','ico-sm')}</button>
              ${t.done?'<span class="badge c-green">готово</span>':t.partial?'<span class="badge c-orange">в процессе</span>':`<span class="badge ${t.prio===1?'c-red':(t.prio===2?'c-orange':'c-gray')}" title="Приоритет ${t.prio} из 5">${esc(lbl)}</span>`}
              <span class="badge ${TODO_TYPES[ty].cls}" title="Тип записи">${TODO_TYPES[ty].label}</span>
              <span style="display:flex;flex-direction:column;gap:2px;min-width:0"><b style="overflow-wrap:anywhere">${esc(t.text)}</b>${todoMeta(t)}${todoSubsHTML(t)}</span>
            </span>
            <span style="display:flex;gap:6px;align-items:center">
              <button class="iconbtn" data-td-edit="${t.id}" title="Редактировать">${icon('edit','ico-sm')}</button>
              ${t.done?`<button class="btn btn--ghost btn--sm" data-td-archive="${t.id}">В архив</button><button class="btn btn--ghost btn--sm" data-td-reopen="${t.id}">В незакрытое</button>`:`<button class="btn btn--ghost btn--sm" data-td-done="${t.id}">Готово</button>`}
              <button class="iconbtn" data-td-del="${t.id}" title="Удалить">${icon('trash','ico-sm')}</button>
            </span>
          </div>`; }).join('')}</div>`
        : '<p class="small faint">Пока пусто — добавьте первую задачу или выберите вариант ниже</p>'}
        ${archived.length ? `<div class="td-archive" style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border)">
          <div class="row row--between" style="margin-bottom:8px"><b class="small">Архив</b><span class="small faint">${archived.length}</span></div>
          <div class="stack" style="gap:8px">${archived.map(t=>{
            const ty = todoType(t);
            return `<div class="row row--between td-row td-archived" data-td-id="${t.id}" data-td-type="${ty}">
              <span class="small" style="display:flex;gap:8px;align-items:center;min-width:0"><span class="badge c-gray">архив</span><span class="badge ${TODO_TYPES[ty].cls}">${TODO_TYPES[ty].label}</span><span style="display:flex;flex-direction:column;gap:2px;min-width:0"><b style="overflow-wrap:anywhere">${esc(t.text)}</b>${todoMeta(t)}</span></span>
              <span style="display:flex;gap:6px;align-items:center"><button class="btn btn--ghost btn--sm" data-td-restore="${t.id}">Вернуть</button><button class="btn btn--ghost btn--sm" data-td-reopen="${t.id}">В незакрытое</button><button class="iconbtn" data-td-del="${t.id}" title="Удалить">${icon('trash','ico-sm')}</button></span>
            </div>`; }).join('')}</div>
        </div>` : ''}
        <div class="row row--between" style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);gap:10px;flex-wrap:wrap">
          <div style="flex:1;min-width:190px"><b class="small">Обмен с ИИ-помощниками</b>
            <div class="small faint">Экспорт — Markdown с приоритетами и заданием для ассистента. Импорт принимает текст, Markdown или JSON, в том числе ответ ИИ.</div></div>
          <div class="row" style="gap:6px">
            <button class="btn btn--ghost btn--sm" type="button" data-td-exp>${icon('export')} Экспорт</button>
            <button class="btn btn--ghost btn--sm" type="button" data-td-imp>${icon('import')} Импорт</button>
          </div>
        </div>
      </div>`;
    }

    /* ---- ToDo для ИИ: выгрузка в Markdown и разбор ответа ---- */
    const TODO_PRIO = { 1:'Критично', 2:'Важно', 3:'Обычно', 4:'Не срочно', 5:'Когда-нибудь' };
    const todoNorm = s => String(s||'').replace(/\s+/g,' ').trim().toLowerCase();

    function todoExportText(u2){
      const mine = (S.todos||[]).filter(t=>t.owner_id===u2.id);
      const open = mine.filter(t=>!t.done), done = mine.filter(t=>t.done);
      const when = new Date().toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
      const role = (typeof ROLE_LABEL!=='undefined' && ROLE_LABEL[u2.role]) || u2.role;
      const lines = [
        `# ToDo — ${u2.full_name}`,
        '',
        `_Выгружено ${when} · Audiowizard Workspace · роль: ${role}_`,
        '',
        `Открыто: ${open.length} · выполнено: ${done.length} · всего: ${mine.length}`,
        `Баги: ${open.filter(t=>todoType(t)==='bug').length} · идеи: ${open.filter(t=>todoType(t)==='idea').length} · задачи: ${open.filter(t=>todoType(t)==='task').length}`,
        '',
        '## Задание для ИИ-помощника',
        'Ты — помощник по планированию рабочего дня. Ниже мой список задач с приоритетами.',
        '',
        '1. Предложи порядок выполнения на сегодня — от критичного к незначительному.',
        '2. Сгруппируй похожие задачи и оцени время на каждую.',
        '3. Отметь, что стоит делегировать или отложить.',
        '',
        'Ответ — короткий план без пересказа списка.',
        '',
        '## Задачи'
      ];
      const byPrio = (a,b) => ((a.prio||3)-(b.prio||3)) || ((b.created_at||0)-(a.created_at||0));
      const rest = [...open].sort(byPrio);
      if (!rest.length) lines.push('', 'Открытых задач нет.');
      for (let p=1; p<=5; p++){
        const list = rest.filter(t => (t.prio||3) === p);
        if (!list.length) continue;
        lines.push('', `### ${p} — ${TODO_PRIO[p]}`);
        list.forEach(t => {
          lines.push(`- [ ] (P${p}) ${todoType(t)!=='task' ? '['+TODO_TYPES[todoType(t)].label.toLowerCase()+'] ' : ''}${String(t.text||'').trim()}`);
          const m = todoExportMeta(t); if (m) lines.push(m);
        });
      }
      if (done.length){
        lines.push('', '### Выполнено');
        [...done].sort((a,b)=>((b.created_at||0)-(a.created_at||0))).forEach(t => {
          lines.push(`- [x] (P${t.prio||3}) ${todoType(t)!=='task' ? '['+TODO_TYPES[todoType(t)].label.toLowerCase()+'] ' : ''}${String(t.text||'').trim()}`);
          const m = todoExportMeta(t); if (m) lines.push(m);
        });
      }
      lines.push('', '## Правила',
        '- (P1) — критично, (P5) — когда-нибудь.',
        '- Строка «[x]» — уже сделана, повторно её не предлагай.',
        '- Этот же список можно вернуть в приложение через «Импорт» в настройках.');
      return lines.join('\n');
    }

    /* Разбор импорта: JSON или текст/Markdown. Понимает наш собственный
       формат, списки «- [ ] (P2) …», «P2 …», «!2 …» и нумерованные строки. */
    function todoParseImport(text){
      const raw = String(text||'');
      const items = [], seen = new Set();
      const add = (value, prio, isDone, type) => {
        let t = String(value||'')
          .replace(/^[-–—•*]\s*/, '')
          .replace(/\s+/g,' ')
          .replace(/[\s.;,]+$/,'')
          .trim();
        /* Тип может прийти пометкой в тексте: [баг], [идея], [задача]. */
        let ty = todoType({ type });
        const mark = t.match(/^\[(баг|идея|задача|bug|idea|task)\]\s*/i);
        if (mark){
          const m = mark[1].toLowerCase();
          ty = (m === 'баг' || m === 'bug') ? 'bug' : (m === 'идея' || m === 'idea') ? 'idea' : 'task';
          t = t.slice(mark[0].length).trim();
        }
        if (t.length < 2 || t.length > 200) return;
        if (!/[0-9a-zа-яё]/i.test(t)) return;
        const key = todoNorm(t);
        if (seen.has(key)) return;
        seen.add(key);
        items.push({ text:t, prio:Math.min(5, Math.max(1, parseInt(prio,10)||3)), type:ty, done:!!isDone });
      };
      let j = null;
      try { j = JSON.parse(raw.trim()); } catch(e){ j = null; }
      if (j){
        const arr = Array.isArray(j) ? j : (Array.isArray(j.todos) ? j.todos : (Array.isArray(j.tasks) ? j.tasks : null));
        if (arr){
          arr.forEach(x => {
            if (typeof x === 'string') add(x, 3, false);
            else if (x && typeof x === 'object') add(x.text || x.title || x.task, x.prio || x.priority || 3, x.done || x.completed, x.type);
          });
          if (items.length) return items;
        }
      }
      let lines = raw.split(/\r?\n/);
      /* Если есть раздел «Задачи» — берём только его: инструкции для
         ассистента и служебную шапку в список не тащим. */
      const start = lines.findIndex(l => /^#{1,6}\s*задач/i.test(l.trim()));
      if (start >= 0) lines = lines.slice(start + 1);
      lines.forEach(line => {
        let s = line.trim();
        if (!s) return;
        if (/^#{1,6}\s/.test(s)) return;
        if (/^[-*_]{3,}$/.test(s)) return;
        if (/^[>_|]/.test(s)) return;
        let isDone = false;
        const cb = s.match(/^(?:[-*•]\s*)?\[( |x|X)\]\s*(.*)$/);
        if (cb){ isDone = cb[1].toLowerCase() === 'x'; s = cb[2]; }
        s = s.replace(/^[-–—•*]\s*/, '').replace(/^\d+[.)]\s*/, '');
        let prio = 3;
        const pm = s.match(/^\(?\s*[Pp]\s*([1-5])\s*\)?[.:)\s—-]*(.*)$/) || s.match(/^!\s*([1-5])[.:)\s—-]+(.*)$/);
        if (pm){ prio = +pm[1]; s = pm[2] || ''; }
        add(s, prio, isDone);
      });
      return items;
    }

    function notifyHTML(u2){
      const chats = chatForUser(u2);
      return `<div class="card card-pad"><h3 style="margin-bottom:12px">Push-уведомления</h3>
        <div class="stack" style="gap:10px">
          ${[['Заказы: изменения статусов',true],['Чаты: все новые сообщения',true],['Уведомления о версиях и патчноутах',true],['Тикеты и идеи (для менеджеров)',isStaff(u2.role)]]
            .map(([label,on])=>`<label class="check"><input type="checkbox" checked="${on?'':undefined}"><span class="box"><svg><use href="#i-check-c"/></svg></span><span class="small">${label}</span></label>`).join('')}
        </div></div>
        <div class="card card-pad"><h3 style="margin-bottom:12px">Чаты: тонкая настройка</h3>
          <div class="stack" style="gap:10px">
            ${chats.map(c=>`<div class="row row--between"><span class="small">${esc(c.name)}</span><label class="switch"><input type="checkbox" checked data-chat-mute="${c.id}"><span class="tr"></span></label></div>`).join('')}
          </div></div>
        <div class="card card-pad"><h3 style="margin-bottom:8px">Рассылки</h3>
          <p class="small muted" style="margin-bottom:10px">Системные уведомления (статус заказа, сообщения) не зависят от этой настройки.</p>
          <div class="row row--between"><span class="small">Информационные и маркетинговые рассылки</span>
            <label class="switch"><input type="checkbox" id="nf-marketing" ${u2.consent_marketing?'checked':''}><span class="tr"></span></label></div>
          <button class="btn btn--danger btn--sm" id="nf-unsub-all" style="margin-top:12px">Отписаться от всех рассылок</button>
        </div>`;
    }
    function securityHTML(u2){
      /* Реальные сессии из журнала аудита (в проде демо-записи отфильтрованы) */
      const realAudit = noDemo(S.audit || []);
      const sess = realAudit.slice(0, 3);
      const suspicious = realAudit.filter(a => a.entity === 'Безопасность').slice(0, 2);
      return `<div class="card card-pad"><h3 style="margin-bottom:6px">Активные сессии</h3>
        <p class="small muted" style="margin-bottom:8px">Устройства, браузеры и IP-адреса ваших сессий.</p>
        <div class="sess-list">${(()=>{
          const ua = navigator.userAgent || '';
          const os = /iPhone|iPad/.test(ua) ? 'iPhone · Safari' : /Android/.test(ua) ? 'Android · Chrome' : /Mac/.test(ua) ? 'macOS · Safari' : /Windows/.test(ua) ? 'Windows · Chrome' : 'Браузер';
          const list = sess.length ? sess : [{ ip:'—', t:Date.now() }, { ip:'—', t:Date.now() - 86400000 }, { ip:'—', t:Date.now() - 172800000 }];
          const devices = [os, 'iPhone · Safari', 'Windows · Chrome'];
          return list.map((s,i)=>{
            const devTxt = s.dev || devices[i] || 'Браузер';
            const ipTxt = s.ip || '—';
            return `<div class="sess-item${i===0?' is-current':''}">
              <span class="sess-ico">${icon('device')}</span>
              <span class="sess-main"><b>${esc(String(devTxt).slice(0,64))}</b><span>IP ${esc(ipTxt)} · вход ${fmtTime(s.t || Date.now())}</span></span>
              <span class="sess-badge">${i===0?'Текущая':'Активна'}</span>
            </div>`;
          }).join('');
        })()}</div>
        <button class="btn btn--danger btn--sm" id="sec-revoke" style="margin-top:12px">${icon('exit')} Выйти на всех устройствах</button></div>
      <div class="card card-pad"><h3 style="margin-bottom:10px">Двухфакторная аутентификация</h3>
        <div class="row row--between"><span class="small">SMS-код на номер ${esc(u2.phone)}</span><button class="btn btn--soft btn--sm" id="sec-2fa">Включить</button></div>
        <p class="small faint" style="margin-top:8px">Код никому не сообщается. Сотрудники поддержки никогда не запрашивают его.</p></div>
      ${u2.role==='admin' && suspicious.length ? `<div class="card card-pad"><h3 style="margin-bottom:10px">Подозрительная активность</h3>
        <div class="log-box">${suspicious.map(a=>`<div class="err">${esc(a.user||'Система')} — ${esc(String(a.action).slice(0,80))} (${fmtDate(a.t)})</div>`).join('')}</div></div>`:''}`;
    }
    function keysHTML(){
      const mobile = window.matchMedia && window.matchMedia('(max-width:960px)').matches;
      const cur = user();
      const defs = [
        ['Поиск / палетка команд','search'],
        ...(cur && cur.role !== 'executor' ? [['Новый заказ','newOrder']] : []),
        ['Настройки','settings'],
        ['Переключить тему','theme'],
        ...(!mobile ? [['Полноэкранный режим','zen']] : [])
      ];
      const fmt = c => String(c||'').split('+').map((p,i)=> i===0 ? p.toUpperCase() : (p===''?'':p.toUpperCase())).map(x=>x===' '?'SPACE':x).join(' + ');
      return `<div class="card card-pad"><h3 style="margin-bottom:12px">Горячие клавиши</h3>
        ${defs.map(([label,id])=>`<div class="session-row key-row" data-kbind="${id}">${icon('terminal')}<span class="small">${label}</span>
          <button class="iconbtn" data-kreset="${id}" title="Сбросить">${icon('refresh')}</button>
          <button class="btn btn--ghost btn--sm kbd" data-key="${id}" title="Клик — переназначить">${fmt(S.keys && S.keys[id])}</button></div>`).join('')}
        <p class="small faint" style="margin-top:12px">Кликните по комбинации и нажмите новую. Запись идёт в вашем браузере.</p>
        <p class="small faint" style="margin-top:6px">Ctrl и Cmd на macOS считаются одним модификатором.</p>
        <button class="btn btn--ghost btn--sm" data-kreset-all style="margin-top:10px">${icon('refresh')} Вернуть все по умолчанию</button></div>`;
    }
    /* ---------- Согласование правок документов ----------
       Правки не-админов не применяются сразу: создаётся заявка, админ видит
       конкретный дифф (что было / что станет) и одобряет или отклоняет. */
    function docRequests(){
      S.docRequests = S.docRequests || [];
      return S.docRequests;
    }
    function askApprovalComment(title, hint){
      return new Promise(resolve => {
        let done = false;
        const finish = v => { if (!done){ done = true; resolve(v); } };
        openWinModal({ narrow:true, title:title || 'Комментарий к изменениям',
          body:`<div class="field"><label>Комментарий (необязательно)</label>
            <textarea class="input" id="ac-note" rows="3" placeholder="Поясните администратору, что и зачем меняете"></textarea>
            <p class="small faint" style="margin-top:6px">${esc(hint || 'Комментарий увидит администратор при согласовании.')}</p></div>`,
          footer:`<button class="btn btn--ghost" data-x>Отмена</button><button class="btn btn--primary" data-ok>Отправить на согласование</button>`,
          onMount:(m, close)=>{
            m.querySelector('[data-x]').onclick = () => { finish(null); close(); };
            m.querySelector('[data-ok]').onclick = () => { finish(m.querySelector('#ac-note').value.trim()); close(); };
          },
          onClose:()=>finish(null)
        });
      });
    }
    function notifyAdmins(title, text){
      S.notifs.unshift({ id:uid(), icon:'i-file', title, text, t:Date.now(), read:{} });
    }
    function docDiffHtml(oldText, newText){
      const a = String(oldText||'').split('\n').map(s=>s.trim()).filter(Boolean);
      const b = String(newText||'').split('\n').map(s=>s.trim()).filter(Boolean);
      const setA = new Set(a), setB = new Set(b);
      const rows = [];
      a.forEach(l => { if (!setB.has(l)) rows.push(`<div class="diff-row diff-del">− ${esc(l)}</div>`); });
      b.forEach(l => { if (!setA.has(l)) rows.push(`<div class="diff-row diff-add">+ ${esc(l)}</div>`); });
      return rows.length ? rows.join('') : '<div class="small faint">Изменений в тексте нет</div>';
    }

    /* Роли для доступа к документам — все роли системы (клиенты и исполнители тоже) */
    function docsHTML(){
      let docs = S.settings.documents || DEFAULT_DOCUMENTS.map(d => ({ ...d }));
      if (!S.settings.documents) S.settings.documents = docs;
      docs = S.settings.documents;
      /* Доступ к документам: d.roles — кто видит. Нет поля — видят все.
         Админ видит всё и настраивает доступ; остальные — только разрешённое. */
      const meRole = user().role;
      const canSeeDoc = d => meRole === 'admin' || !d.roles || !d.roles.length || d.roles.includes(meRole);
      const openTitle = window.__openDocTitle || null;
      window.__openDocTitle = null;
      if (openTitle) setTimeout(() => {
        try {
          const el = [...document.querySelectorAll('.doc-acc')].find(x => {
            const t = x.querySelector('.doc-t');
            return t && t.textContent.trim() === openTitle;
          });
          if (el){ el.classList.add('open'); el.scrollIntoView({ block:'center', behavior:'smooth' }); }
        } catch(e){}
      }, 140);
      const roleLabel = d => docRolesLabel(d);
      const visibleDocs = docs.map((d,i)=>({ d, i })).filter(x => canSeeDoc(x.d));
      /* Рендер тела документа: вложения-токены [[m:N]] заменяются на
         изображения/видео, приложенные к документу. */
      const renderDocBody = (d)=>{
        const exc = d.media && d.media.length ? d.media : [];
        const escBody = esc(d.body || '');
        return escBody.replace(/\[\[m:(\d+)\]\]/g, (_, idx)=>{
          const m = exc[+idx];
          if (!m) return '';
          return m.type.startsWith('video/')
            ? `<video controls playsinline src="${m.src}" style="max-width:100%;border-radius:12px;margin:8px 0"></video>`
            : `<img src="${m.src}" alt="" style="max-width:100%;border-radius:12px;margin:8px 0">`;
        }).replace(/\n/g,'<br>');
      };
      return `<div class="stack">
        ${visibleDocs.map(({d,i})=>`<div class="doc-acc${openTitle && d.title===openTitle ? ' open' : ''}"><div class="summary" role="button" tabindex="0">${icon('file')} <span class="doc-t">${esc(d.title)}</span>${icon('chev-d','ico-sm')}</div><div class="doc-body">${renderDocBody(d)}</div>
          ${['admin','top_manager','manager'].includes(meRole)?`<div class="doc-edit"><button class="btn btn--ghost btn--sm" data-edit-doc="${i}">${icon('edit')} Редактировать</button>
            <button class="btn btn--ghost btn--sm doc-del" data-del-doc="${i}" title="Удалить документ">${icon('trash')} Удалить</button>
            ${meRole==='admin'?`<button type="button" class="doc-access" data-doc-access="${i}" aria-expanded="false">
                <span>Доступ: <b>${(d.roles&&d.roles.length)?esc(roleLabel(d)):'все'}</b></span>
                <svg class="doc-access__chev"><use href="#i-chev-d"/></svg>
              </button>
              <span class="doc-roles" data-doc-roles-box="${i}">
                  ${ALL_DOC_ROLES.map(r=>`<label class="check" style="display:inline-flex;align-items:center;gap:4px"><input type="checkbox" data-doc-role="${r.id}" data-doc-idx="${i}" ${(d.roles||[]).includes(r.id)?'checked':''}><span class="box"><svg><use href="#i-check-c"/></svg></span><span class="small">${esc(r.label)}</span></label>`).join('')}
                  <span class="small faint">(ничего — видят все)</span>
                </span>`:''}</div>`:''}
        </div>`).join('')}
        ${['admin','top_manager','manager'].includes(user().role)?`<button class="btn btn--ghost btn--sm" id="doc-add" style="margin-top:8px">${icon('plus')} Добавить документ</button>`:''}
        ${(() => {
          const reqs = docRequests();
          const pending = reqs.filter(r => r.status === 'pending');
          if (user().role === 'admin' && pending.length){
            return `<div class="card card-pad doc-reqs">
              <h3 style="margin-bottom:10px">Заявки на изменение документов <span class="badge c-yellow">${pending.length}</span></h3>
              ${pending.map(r => `<div class="doc-req">
                <div class="doc-req__head"><b>${esc(r.docTitle)}</b>
                  <span class="small faint">${esc(r.authorName)} · ${fmtDT(r.created_at)}</span></div>
                ${r.comment ? `<div class="small" style="margin:4px 0 8px"><b>Комментарий:</b> ${esc(r.comment)}</div>` : ''}
                ${r.kind === 'create' ? '<div class="small muted" style="margin-bottom:6px">Предлагается новый документ</div>' : r.kind === 'delete' ? '<div class="small muted" style="margin-bottom:6px">Предлагается УДАЛИТЬ документ</div>' : ''}
                ${r.title !== r.prevTitle ? `<div class="small" style="margin-bottom:6px">Название: <span class="diff-del">${esc(r.prevTitle)}</span> → <span class="diff-add">${esc(r.title)}</span></div>` : ''}
                ${r.kind === 'delete' ? `<div class="doc-diff"><div class="diff-row diff-del">− ${esc(r.docTitle)}</div></div>` : r.kind === 'create' ? `<div class="doc-diff"><div class="diff-row diff-add">+ ${esc(r.title)}</div><div class="diff-row diff-add">+ ${esc(r.body||'')}</div></div>` : `<div class="doc-diff">${docDiffHtml(r.prevBody, r.body)}</div>`}
                <div class="row" style="gap:8px;margin-top:10px">
                  <button class="btn btn--primary btn--sm" data-doc-approve="${r.id}">${icon('check-c','ico-sm')} Одобрить</button>
                  <button class="btn btn--ghost btn--sm" data-doc-reject="${r.id}">${icon('x-c','ico-sm')} Отклонить</button>
                </div>
              </div>`).join('')}
            </div>`;
          }
          const mine = pending.filter(r => r.authorId === user().id);
          if (mine.length){
            return `<div class="docs-note" style="border-color:var(--yellow)">${icon('clock','ico-sm')} На согласовании у администратора: ${mine.map(r => esc(r.docTitle)).join(', ')}</div>`;
          }
          return '';
        })()}
        <p class="docs-note">${icon('info','ico-sm')} Актуальные версии документов также доступны в футере сайта и отправляются в центр уведомлений при обновлении.</p></div>`;
    }
    function productHTML(){
      const notes = (S.product && S.product.notes) || [];
      return `<div class="card card-pad" style="border-color:var(--accent);border-width:1.5px"><h3 style="margin-bottom:10px">Демо-режим и версии</h3>
        <div class="row row--between" style="margin-bottom:12px"><span class="small">Показывать бейдж «Beta» в футере и шапке</span>
          <label class="switch"><input type="checkbox" id="pr-beta" ${S.product&&S.product.beta?'checked':''}><span class="tr"></span></label></div>
        <div class="cols-2 grid" style="gap:12px">
          <div class="field"><label>Версия</label><input class="input" id="pr-version" value="${esc(S.product&&S.product.version || '0.1-prototype')}"></div>
          <div class="field"><label>Сборка</label><input class="input" id="pr-build" value="${(S.product&&S.product.build) || 216}"></div>
        </div>
        <div class="row row--between" style="margin:12px 0;padding:10px 12px;background:var(--accent-soft);border-radius:12px"><span class="small"><b>Демо-вход и демо-данные</b><br><span class="muted">Включайте для показа демо-входа и демо-данных, выключайте для чистого запуска — данные при этом не удаляются</span></span>
          <label class="switch"><input type="checkbox" id="pr-demo" ${(S.settings.demoEnabled!==false)?'checked':''}><span class="tr"></span></label></div>
        <div class="field" style="margin-top:12px"><label>Демо-роли на экране входа</label>
          <p class="small faint" style="margin:0 0 8px">Снимите галочку, чтобы скрыть роль из демо-входа.</p>
          <div class="stack" style="gap:6px">
            ${[['admin','Администратор'],['top_manager','ТОП-менеджеры'],['manager','Менеджеры'],['client','Клиенты'],['executor','Исполнители']].map(([role,label])=>
              `<label class="check">
                <input type="checkbox" data-demo-role="${role}" ${(S.settings.demoHiddenRoles||[]).includes(role)?'':'checked'}>
                <span class="box"><svg><use href="#i-check-c"/></svg></span>
                <span class="small">${label}</span>
              </label>`).join('')}
          </div></div>
        <div class="field" style="margin-top:12px"><label>Разделы меню</label>
          <p class="small faint" style="margin:0 0 8px">Клик по разделу меняет состояние: скрыт → Beta → прод. Beta — значок в заголовке, прод — виден в продакшене, скрыт — нет в меню (кроме админа).</p>
          <div class="stack" style="gap:8px">
            ${NAV.map(sec=>{ const its = sec.items.filter(it=>it.route!=='settings');
              if (!its.length) return '';
              return `<div class="bstate-sec"><div class="small" style="font-weight:700;margin:2px 0 6px">${esc(sec.sec)}</div>
                <div class="row" style="gap:8px;flex-wrap:wrap">
                ${its.map(it=>{
                  const st = isBetaRoute(it.route) ? 'beta' : ((S.settings.hiddenRoutes||[]).includes(it.route) ? '' : 'prod');
                  const icons = { '': '', beta: '<svg><use href="#i-check"/></svg>', prod: '<svg><use href="#i-check-c"/></svg>' };
                  return `<button type="button" class="bstate ${st?('bstate--'+st):''}" data-pr-state="${esc(it.route)}" data-state="${st}" title="Клик: скрыт → Beta → прод"><span class="bstate__box">${icons[st]}</span><span class="small">${esc(it.title)}</span></button>`;
                }).join('')}
                </div></div>`;
            }).join('')}
          </div></div>
        <div class="field" style="margin-top:12px"><label>Патчноуты (по одной на строку)</label>
          <textarea class="input" id="pr-notes" rows="4">${esc(notes.join('\n'))}</textarea></div>
        <button class="btn btn--primary" id="pr-save" style="margin-top:12px">${icon('check-c')} Сохранить</button>
        <p class="small faint" style="margin-top:8px">Управляет админ — владелец платформы. Изменения видны всем после следующего входа.</p>
      </div>`;
    }
    function techHTML(){
      const m = S.settings.maintenance || {};
      return `<div class="card card-pad" style="border-color:var(--accent);border-width:1.5px"><h3 style="margin-bottom:10px">Технические работы</h3>
        <div class="row row--between" style="margin-bottom:12px"><span class="small">Режим обслуживания</span>
          <label class="switch"><input type="checkbox" id="tc-on" ${m.active?'checked':''}><span class="tr"></span></label></div>
        <div class="field" style="margin-top:10px"><label>Сообщение</label><input class="input" id="tc-msg" value="${esc(m.message||'')}" placeholder="Проводятся технические работы…"></div>
        <div class="cols-2 grid" style="gap:12px;margin-top:10px">
          <div class="field"><label>Начало</label><input class="input" id="tc-start" type="datetime-local" value="${m.start||''}"></div>
          <div class="field"><label>Окончание</label><input class="input" id="tc-end" type="datetime-local" value="${m.end||''}"></div>
        </div>
        <p class="small faint" style="margin-top:8px">При включённом режиме пользователи увидят баннер с указанными сроками.</p>
        <button class="btn btn--primary" id="tc-save" style="margin-top:10px">${icon('check-c')} Сохранить</button></div>`;
    }
    function bindTech(el){
      const saveM = () => {
        S.settings.maintenance = S.settings.maintenance || {};
        S.settings.maintenance.active = el.querySelector('#tc-on').checked;
        S.settings.maintenance.message = el.querySelector('#tc-msg').value.trim();
        S.settings.maintenance.start = el.querySelector('#tc-start').value;
        S.settings.maintenance.end = el.querySelector('#tc-end').value;
        saveState(); toast('Техработы сохранены','ok');
        const b = document.querySelector('.maint-banner');
        if (b) b.remove();
        if (S.settings.maintenance.active) showMaintBanner();
      };
      el.querySelector('#tc-on').onchange = saveM;
      el.querySelector('#tc-save').onclick = saveM;
    }
    const TEAM_KIND = { client:'Клиенты', executor:'Исполнители', mixed:'Смешанная', partner:'Партнёры' };
    const membersWord = n => n===1 ? 'участник' : (n>=2 && n<=4 ? 'участника' : 'участников');
    function teamRowsHTML(){
      const teams = S.teams || [];
      if (!teams.length) return '<p class="small faint">Команд пока нет. Создайте первую — это задел под общие аккаунты.</p>';
      return teams.map(t=>{
        const n = (t.member_ids || []).length;
        const owner = t.owner_id ? ((userById(t.owner_id) || {}).full_name || '') : '';
        return `<div class="session-row" style="gap:8px;flex-wrap:wrap">
          <span class="badge c-blue">${esc(TEAM_KIND[t.kind] || t.kind || 'Команда')}</span>
          <span style="flex:1;min-width:150px"><b class="small">${esc(t.name)}</b>
            <div class="cell-sub">${n} ${membersWord(n)}${owner ? ` · владелец: ${esc(owner)}` : ''}</div></span>
          <button class="btn btn--ghost btn--sm" type="button" data-team-edit="${t.id}">Изменить</button>
          <button class="iconbtn" type="button" data-team-del="${t.id}" title="Удалить команду">${icon('trash','ico-sm')}</button>
        </div>`;
      }).join('');
    }
    function backupRowsHTML(){
      if (!S.backups.length) return '<p class="small faint">Бекапов пока нет</p>';
      return S.backups.map(b=>{
        const has = !!(window.Migrate && Migrate.readBackup(b.id));
        const summary = b.summary ? ` · ${b.summary.users} проф. / ${b.summary.orders} зак.` : '';
        const size = b.size ? ` · ${Math.round(b.size/1024)} КБ` : '';
        return `<div class="session-row" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">${icon('db')}
          <span style="flex:1;min-width:170px"><b class="small">${esc(b.name)}</b>
            <div class="cell-sub">${b.type==='auto'?'автоматический':'ручной'} · ${fmtDT(b.t)} · схема ${b.schema||1}${size}${summary}</div></span>
          <span class="badge ${has?'c-green':'c-gray'}">${has?'целостность ок':'только метаданные'}</span>
          ${has?`<button class="btn btn--ghost btn--sm" type="button" data-bk-dl="${b.id}">Скачать</button><button class="btn btn--soft btn--sm" type="button" data-bk-restore="${b.id}">Восстановить</button>`:''}
        </div>`;
      }).join('');
    }
    function openTeamForm(team){
      const isNew = !team;
      const t = team || { id:'team' + uid(), name:'', kind:'client', owner_id:'', member_ids:[], status:'active', created_at:Date.now() };
      const kind = t.kind || 'client';
      const pool = S.users.filter(u => {
        if (kind === 'client') return u.role === 'client';
        if (kind === 'executor') return u.role === 'executor';
        if (kind === 'partner') return u.role !== 'admin';
        return true;
      });
      openWinModal({ narrow:true, title: isNew ? 'Новая команда (Team)' : 'Команда: ' + t.name, route:'settings',
        body:`<div class="stack" style="gap:12px">
          <div class="field"><label>Название *</label><input class="input" id="tm-name" value="${esc(t.name)}" placeholder="Например: VoiceLab — команда">
            <div class="small" id="tm-err" style="color:var(--red);display:none;margin-top:4px">Введите название команды</div></div>
          <div class="field"><label>Тип команды</label><select class="input" id="tm-kind">
            ${Object.entries(TEAM_KIND).map(([k,l])=>`<option value="${k}" ${kind===k?'selected':''}>${l}</option>`).join('')}
          </select></div>
          <div class="field"><label>Владелец</label><select class="input" id="tm-owner">
            <option value="">— не назначен —</option>
            ${pool.map(u=>`<option value="${u.id}" ${t.owner_id===u.id?'selected':''}>${esc(u.full_name)}</option>`).join('')}
          </select></div>
          <div class="field"><label>Участники</label>
            <div class="small faint" style="margin-bottom:6px">Отметьте аккаунты, чтобы привязать к команде; снимите галочку — отвязать.</div>
            <div class="stack" style="gap:6px;max-height:240px;overflow:auto" id="tm-members">
              ${pool.map(u=>`<label class="check small" style="gap:8px"><input type="checkbox" value="${u.id}" ${(t.member_ids||[]).includes(u.id)?'checked':''}><span class="box"><svg><use href="#i-check-c"/></svg></span><span>${esc(u.full_name)} <span class="faint">${esc(ROLE_LABEL[u.role]||u.role)}</span></span></label>`).join('') || '<span class="small faint">Нет подходящих профилей</span>'}
            </div></div>
          <p class="small faint">В финальной версии команда сможет выступать заказчиком или исполнителем, иметь общий баланс и роли участников.</p>
        </div>`,
        footer:`<button class="btn btn--ghost" type="button" data-x>Отмена</button><button class="btn btn--primary" type="button" data-tm-save>${isNew?'Создать':'Сохранить'}</button>`,
        onMount:(m2, close)=>{
          const nameEl = m2.querySelector('#tm-name');
          const errEl = m2.querySelector('#tm-err');
          const save = ()=>{
            const name = (nameEl.value || '').trim();
            if (!name){
              /* Без названия кнопка раньше «молчала»: показываем ошибку
                 у поля и ставим фокус, чтобы клик давал понятный результат. */
              if (errEl) errEl.style.display = '';
              nameEl.classList.add('is-err');
              nameEl.focus();
              toast('Введите название команды','warn');
              return;
            }
            if (errEl) errEl.style.display = 'none';
            nameEl.classList.remove('is-err');
            const next = {
              ...t,
              name,
              kind: m2.querySelector('#tm-kind').value,
              owner_id: m2.querySelector('#tm-owner').value || null,
              member_ids: [...m2.querySelectorAll('#tm-members input:checked')].map(i=>i.value),
              status: t.status || 'active',
              created_at: t.created_at || Date.now()
            };
            S.teams = S.teams || [];
            const i = S.teams.findIndex(x=>x.id===t.id);
            if (i >= 0) S.teams[i] = next; else S.teams.push(next);
            logAudit((isNew?'Создана команда: ':'Команда обновлена: ') + name, 'Команды');
            saveState(); close(); renderSec(); toast(isNew?'Команда создана':'Команда сохранена','ok');
          };
          /* Делегируем клик по окну: футер добавляется в окно отдельным
             элементом, и прямой onclick по кнопке мог не сработать. */
          m2.addEventListener('click', e => {
            if (e.target.closest('[data-tm-save]')){ e.preventDefault(); save(); }
            else if (e.target.closest('[data-x]')){ e.preventDefault(); close(); }
          });
          nameEl.addEventListener('input', ()=>{
            if (nameEl.value.trim()){
              if (errEl) errEl.style.display = 'none';
              nameEl.classList.remove('is-err');
            }
          });
        }
      });
    }
    function applyMigPayload(payload, mode, doBackup){
      if (doBackup){
        const bk = Migrate.createBackup('auto', 'before-import-' + new Date().toISOString().slice(0,16).replace(/[T:]/g,'-') + '.json');
        if (bk && bk.error){ toast(bk.error, 'err'); return false; }
      }
      if (mode === 'merge') Migrate.merge(payload); else Migrate.replace(payload);
      saveState();
      logAudit('Импорт пакета миграции: ' + (mode === 'merge' ? 'дополнение профилей' : 'замена данных'), 'Миграция');
      toast('Импорт завершён — перезагружаем приложение', 'ok');
      setTimeout(()=>location.reload(), 650);
      return true;
    }
    function openMigPreview(pack, fileName){
      const v = Migrate.validate(pack);
      if (!v.ok){ toast(v.errors[0] || 'Пакет повреждён', 'err'); return; }
      const diff = Migrate.diff(v.payload);
      const meta = v.meta || {};
      openWinModal({ narrow:true, title:'Импорт пакета миграции', route:'settings',
        body:`<div class="stack" style="gap:10px">
          <div class="small">Файл: <b>${esc(fileName)}</b><br>Схема: <b>${v.schema}</b>${meta.build ? ` · сборка ${meta.build}` : ''} · ${v.scope === 'profiles' ? 'профили и настройки' : 'полный пакет'}</div>
          <div class="small">В пакете: профилей <b>${(v.payload.users||[]).length}</b>, заказов <b>${(v.payload.orders||[]).length || 0}</b>, команд <b>${(v.payload.teams||[]).length}</b>.</div>
          <div class="small">Профили: новых <b>${diff.add.length}</b>, обновлений <b>${diff.update.length}</b>.</div>
          ${v.warnings.length ? `<div class="small" style="color:var(--yellow)">${v.warnings.map(w=>esc(w)).join('<br>')}</div>` : ''}
          <div class="field"><label>Режим</label><select class="input" id="mig-mode">
            <option value="replace">Заменить всё (полный перенос)</option>
            <option value="merge" ${v.scope === 'profiles' ? 'selected' : ''}>Дополнить профили и настройки</option>
          </select></div>
          <label class="check small"><input type="checkbox" id="mig-backup" checked><span class="box"><svg><use href="#i-check-c"/></svg></span><span>Создать бекап перед импортом</span></label>
        </div>`,
        footer:`<button class="btn btn--ghost" data-x>Отмена</button><button class="btn btn--primary" data-mig-go>Импортировать</button>`,
        onMount:(m2, close)=>{
          m2.querySelector('[data-x]').onclick = close;
          m2.querySelector('[data-mig-go]').onclick = ()=>{
            const mode = m2.querySelector('#mig-mode').value;
            const doBackup = m2.querySelector('#mig-backup').checked;
            close();
            applyMigPayload(v.payload, mode, doBackup);
          };
        }
      });
    }
    function dataHTML(){
      return `<div class="card card-pad"><h3 style="margin-bottom:6px">Бекапы</h3>
        <p class="small muted" style="margin-bottom:10px">Снимки состояния с версией схемы. Бекапы невозможно удалить никому; перед импортом и сбросом создаётся автоматический.</p>
        <button class="btn btn--primary btn--sm" id="dt-backup">${icon('db')} Создать бекап</button>
        <div class="stack" style="margin-top:12px">${backupRowsHTML()}</div></div>
      <div class="card card-pad" style="margin-top:14px"><h3 style="margin-bottom:6px">Миграция данных</h3>
        <p class="small muted" style="margin-bottom:10px">Перенос всех настроек и профилей в другую версию приложения. Пакет содержит версию схемы, проверяется при импорте и автоматически обновляется до текущей.</p>
        <div class="small faint" style="margin-bottom:10px">Схема v${window.Migrate ? Migrate.schemaVersion : 2} · сборка ${(S.product||{}).build || '—'} · профилей ${(S.users||[]).length} · заказов ${(S.orders||[]).length}</div>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <button class="btn btn--primary btn--sm" id="mig-export-full" type="button">${icon('export')} Полный пакет</button>
          <button class="btn btn--soft btn--sm" id="mig-export-profiles" type="button">${icon('export')} Профили и настройки</button>
          <button class="btn btn--ghost btn--sm" id="mig-import" type="button">${icon('import')} Импорт пакета</button>
        </div>
        <input type="file" id="mig-file" accept=".json,application/json" hidden>
        <div class="small" id="mig-status" style="margin-top:8px"></div>
      </div>
      <div class="card card-pad" style="margin-top:14px">
        <h3 style="margin-bottom:6px">Командные аккаунты (Team)</h3>
        <p class="small muted" style="margin-bottom:10px">Группы клиентов, исполнителей и партнёров. Задел: общий доступ, баланс и заказы от имени команды.</p>
        <button class="btn btn--primary btn--sm" id="team-add" type="button">${icon('plus')} Создать команду</button>
        <div class="stack" style="margin-top:10px">${teamRowsHTML()}</div>
      </div>
      <div class="card card-pad" style="border-color:var(--red)">
        <h3 style="margin-bottom:6px;color:var(--red)">Сброс данных</h3>
        <p class="small muted">Перед сбросом автоматически создаётся полный бекап. Все данные вернутся к исходному состоянию.</p>
        <button class="btn btn--danger btn--sm" id="dt-reset" style="margin-top:12px">${icon('trash')} Сбросить данные</button></div>
      <div class="card card-pad" style="margin-top:14px"><h3 style="margin-bottom:6px">Меню</h3>
        <p class="small muted" style="margin-bottom:10px">Сбросить порядок и видимость разделов и пунктов меню к заводским настройкам.</p>
        <button class="btn btn--ghost btn--sm" id="dt-menu-reset">${icon('refresh')} Сбросить меню</button></div>`;
    }

    function describeCalcChanges(beforeServices, afterServices, beforeSettings, afterSettings, beforeFinance, afterFinance){
      const out = [];
      const nicheName = nid => ((S.niches || []).find(n => n.id === nid) || {}).name || nid;
      const flat = obj => Object.entries(obj || {}).flatMap(([nid, list]) => (Array.isArray(list) ? list : []).map(x => ({ nid, ...x })));
      const key = x => x.nid + '|' + (x.id || x.name);
      const before = flat(beforeServices), after = flat(afterServices);
      const bm = new Map(before.map(x => [key(x), x])), am = new Map(after.map(x => [key(x), x]));
      after.forEach(x => {
        const old = bm.get(key(x));
        if (!old){ out.push(`Добавлена услуга «${x.name}» (${nicheName(x.nid)})`); return; }
        if (old.name !== x.name) out.push(`Услуга «${old.name}» → «${x.name}» (${nicheName(x.nid)})`);
        if (+old.price !== +x.price) out.push(`«${x.name}»: цена ${old.price || 0} → ${x.price || 0} ₽`);
        if ((old.unit || '') !== (x.unit || '')) out.push(`«${x.name}»: единица «${old.unit || '—'}» → «${x.unit || '—'}»`);
        if (+old.margin !== +x.margin) out.push(`«${x.name}»: маржа ${old.margin || 0}% → ${x.margin || 0}%`);
        if ((old.desc || '') !== (x.desc || '')) out.push(`«${x.name}»: изменено описание`);
      });
      before.forEach(x => { if (!am.has(key(x))) out.push(`Удалена услуга «${x.name}» (${nicheName(x.nid)})`); });
      const num = v => Number(v) || 0;
      const cmpMap = (label, keyName, b, a) => {
        const keys = new Set([...Object.keys(b || {}), ...Object.keys(a || {})]);
        keys.forEach(k => { const bv = num((b || {})[k]), av = num((a || {})[k]); if (bv !== av) out.push(`${label} «${nicheName(k)}»: ${bv} → ${av}`); });
      };
      const bs = beforeSettings || {}, as = afterSettings || {};
      cmpMap('Мин. цена', 'minPrice', bs.minPrice, as.minPrice);
      cmpMap('Мин. оплата исполнителю', 'minExecPrice', bs.minExecPrice, as.minExecPrice);
      cmpMap('Срок, дней', 'deadlineDays', bs.deadlineDays, as.deadlineDays);
      cmpMap('Надбавка за срочность, %', 'rushPct', bs.rushPct, as.rushPct);
      const bufVal = x => { const n = Number(x && x.clientBufferPct); return Number.isFinite(n) ? n : 30; };
      if (bufVal(bs) !== bufVal(as)) out.push(`Запас клиенту: ${bufVal(bs)}% → ${bufVal(as)}%`);
      const allLangCodes = (typeof SMARTCAT_LANGUAGES !== 'undefined' && Array.isArray(SMARTCAT_LANGUAGES)) ? SMARTCAT_LANGUAGES.map(x => x[0]) : [];
      const langArr = x => (Array.isArray(x) && x.length ? x.slice() : allLangCodes.slice());
      const langSig = x => langArr(x).sort().join(',');
      if (langSig(bs.languages) !== langSig(as.languages)){
        const lc = x => (Array.isArray(x) && x.length ? x.length : 'все');
        out.push(`Языки переводов: ${lc(bs.languages)} → ${lc(as.languages)}`);
      }
      const bf = beforeFinance || {}, af = afterFinance || {};
      if (num(bf.adminMargin) !== num(af.adminMargin)) out.push(`Доля админа: ${num(bf.adminMargin)}% → ${num(af.adminMargin)}%`);
      if (num(bf.managerFee) !== num(af.managerFee)) out.push(`Доля менеджера: ${num(bf.managerFee)}% → ${num(af.managerFee)}%`);
      const extras = o => Object.entries(o || {}).flatMap(([nid, list]) => (Array.isArray(list) ? list : []).map(e => ({ nid, ...e })));
      const be = extras(bs.extras), ae = extras(as.extras);
      const eb = new Map(be.map(x => [x.nid + '|' + x.name, x])), ea = new Map(ae.map(x => [x.nid + '|' + x.name, x]));
      ae.forEach(x => { const old = eb.get(x.nid + '|' + x.name); if (!old) out.push(`Добавлена опция «${x.name}»`); else if (+old.price !== +x.price || +old.pct !== +x.pct) out.push(`Опция «${x.name}»: ${old.price || 0} ₽ / ${old.pct || 0}% → ${x.price || 0} ₽ / ${x.pct || 0}%`); });
      be.forEach(x => { if (!ea.has(x.nid + '|' + x.name)) out.push(`Удалена опция «${x.name}»`); });
      const uniq = [...new Set(out)];
      if (uniq.length > 12) return [...uniq.slice(0, 12), `…и ещё ${uniq.length - 12} изменений`];
      return uniq.length ? uniq : ['Без изменений'];
    }

    function bindCalc(el){
      /* Содержимое #set-body пересоздаётся при каждой перерисовке секции,
         поэтому обработчики нужно навешивать заново (раньше calcBound
         оставался на контейнере и кнопки согласования не работали). */
      const calcApprove = el.querySelector('[data-calc-approve]');
      if (calcApprove) calcApprove.onclick = ()=>{
        const p = S.settings.calcPending;
        if (!p) return;
        S.calcServices = p.services || S.calcServices;
        S.calcSettings = p.settings || S.calcSettings;
        if (p.finance) S.settings.finance = p.finance;
        S.settings.calcPending = null;
        try { logAudit('Согласованы услуги калькулятора: '+(userById(p.author)||{}).full_name,'Настройки'); } catch(e){}
        saveState(); toast('Изменения приняты','ok'); renderSec();
      };
      const calcReject = el.querySelector('[data-calc-reject]');
      if (calcReject) calcReject.onclick = ()=>{
        S.settings.calcPending = null;
        saveState(); toast('Изменения отклонены','warn'); renderSec();
      };
      el.querySelectorAll('[data-svc-export]').forEach(b => {
        b.onclick = () => exportCalcServices(b.dataset.svcExport);
      });
      const calcSvcFilter = ()=>{
        const input = el.querySelector('#calc-svc-q');
        const raw = input ? input.value.trim() : '';
        const q = norm(raw);
        let shown = 0;
        el.querySelectorAll('[data-calc-niche]').forEach(card => {
          let visible = 0;
          card.querySelectorAll('tbody[data-niche] tr[data-sid]').forEach(tr => {
            const name = (tr.querySelector('[data-f="name"]') || {}).value || '';
            const unit = (tr.querySelector('[data-f="unit"]') || {}).value || '';
            const ok = !q || norm(name + ' ' + unit).includes(q);
            tr.hidden = !ok;
            if (ok) visible++;
          });
          card.hidden = !!q && visible === 0;
          shown += visible;
        });
        const found = el.querySelector('#calc-svc-found');
        if (found) found.textContent = q ? `Найдено: ${shown}` : '';
        const empty = el.querySelector('#calc-svc-empty');
        if (empty){
          empty.hidden = !q || shown > 0;
          empty.textContent = q && !shown ? `Ничего не найдено по запросу «${raw}»` : '';
        }
      };
      const svcQ = el.querySelector('#calc-svc-q');
      if (svcQ) svcQ.addEventListener('input', calcSvcFilter);
      calcSvcFilter();
      const langBox = el.querySelector('#calc-langs');
      const langCbs = langBox ? [...langBox.querySelectorAll('.calc-lang-cb')] : [];
      const langsCount = el.querySelector('#calc-langs-count');
      const langsFound = el.querySelector('#calc-langs-found');
      const paintLangsCount = ()=>{
        if (langsCount) langsCount.textContent = `Выбрано: ${langCbs.filter(c => c.checked).length} из ${langCbs.length}`;
      };
      langCbs.forEach(cb => cb.addEventListener('change', ()=>{
        if (!langCbs.some(c => c.checked)){
          cb.checked = true;
          if (typeof toast === 'function') toast('Оставьте хотя бы один язык', 'warn');
        }
        paintLangsCount();
      }));
      paintLangsCount();
      const langQ = el.querySelector('#calc-lang-q');
      const filterLangs = ()=>{
        const q = norm(langQ ? langQ.value : '');
        let shown = 0;
        el.querySelectorAll('[data-lang-row]').forEach(row => {
          const ok = !q || row.dataset.search.includes(q);
          row.hidden = !ok;
          if (ok) shown++;
        });
        if (langsFound) langsFound.textContent = q ? `Найдено: ${shown}` : '';
      };
      if (langQ) langQ.addEventListener('input', filterLangs);
      const langsAll = el.querySelector('[data-langs-all]');
      if (langsAll) langsAll.onclick = ()=>{ langCbs.forEach(c => { c.checked = true; }); paintLangsCount(); };
      const langsNone = el.querySelector('[data-langs-none]');
      if (langsNone) langsNone.onclick = ()=>{
        langCbs.forEach((c, i) => { c.checked = i === 0; });
        paintLangsCount();
        if (typeof toast === 'function') toast('Оставлен один язык — снимите его и выберите другой', 'info');
      };
      const svcImport = el.querySelector('[data-svc-import]');
      if (svcImport) svcImport.onclick = async () => {
        const r = await importCalcServices();
        if (r && r.changed){
          el.querySelectorAll('tbody[data-niche]').forEach(tb => { tb.innerHTML = calcSvcRowsHTML(tb.dataset.niche); });
          calcSvcFilter();
        }
      };
      const feeSave = el.querySelector('#fee-save');
      if (feeSave) feeSave.onclick = ()=>{
        const m = Math.max(0, Math.min(100, +el.querySelector('#fee-manager').value || 0));
        const t = Math.max(0, Math.min(100, +el.querySelector('#fee-top').value || 0));
        S.settings.feeCeilings = { manager:m, top_manager:t };
        {
          const qv = n => { const inp = el.querySelector('#qual-' + n); const v = inp ? +inp.value : NaN;
            return Number.isFinite(v) && v > 0 ? Math.min(2, Math.max(0.1, v)) : [0.8, 0.9, 1][n - 1]; };
          S.settings.qualPay = { 1: qv(1), 2: qv(2), 3: qv(3) };
        }
        saveState();
        logAudit('Потолки гонораров: менеджер ' + m + '%, топ-менеджер ' + t + '%', 'Настройки');
        toast('Потолки гонораров сохранены', 'ok');
      };
      /* Маржа по группе: одно значение на всю нишу, без правки строк */
      el.querySelectorAll('[data-margin-all]').forEach(inp=>{
        const applyAll = ()=>{
          if (inp.value === '') return;
          const v = Math.min(90, Math.max(0, +inp.value || 0));
          const tb = el.querySelector('tbody[data-niche="' + inp.dataset.marginAll + '"]');
          if (!tb) return;
          tb.querySelectorAll('[data-f="margin"]').forEach(f => { f.value = v; });
        };
        inp.addEventListener('change', applyAll);
        inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); applyAll(); } });
      });
      el.querySelectorAll('[data-norm-all]').forEach(inp=>{
        const applyAll = ()=>{
          if (inp.value === '') return;
          const v = Math.max(0, +inp.value || 0);
          const tb = el.querySelector('tbody[data-niche="' + inp.dataset.normAll + '"]');
          if (!tb) return;
          tb.querySelectorAll('[data-f="norm"]').forEach(f => { f.value = v; });
        };
        inp.addEventListener('change', applyAll);
        inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); applyAll(); } });
      });
      const saveCalc = async ()=>{
        const isAdmin = user().role === 'admin';
        let calcComment = '';
        const beforeServices = isAdmin ? null : JSON.parse(JSON.stringify(S.calcServices || {}));
        const beforeSettings = isAdmin ? null : JSON.parse(JSON.stringify(S.calcSettings || {}));
        const beforeFinance = isAdmin ? null : JSON.parse(JSON.stringify(S.settings.finance || {}));
        el.querySelectorAll('tbody[data-niche]').forEach(tb=>{
          const nid = tb.dataset.niche;
          const list = [];
          const normMap = {};
          tb.querySelectorAll('tr[data-sid]').forEach(tr=>{
            const g = f => tr.querySelector(`[data-f="${f}"]`).value.trim();
            const name = g('name');
            if (!name) return;
            const item = { id: tr.dataset.sid, name, desc: g('desc'), price: +g('price')||0, unit: g('unit'), margin: Math.min(90, Math.max(0, +g('margin')||0)) };
            if (tr.dataset.parent) item.parent = tr.dataset.parent;
            list.push(item);
            const nv = Math.max(0, Number(g('norm')) || 0);
            if (nv) normMap[tr.dataset.sid] = nv;
          });
          S.calcServices[nid] = list;
          const extras = [];
          const etb = el.querySelector(`tbody[data-extra="${nid}"]`);
          if (etb) etb.querySelectorAll('tr[data-eid]').forEach(tr=>{
            const gf = f => tr.querySelector(`[data-ef="${f}"]`);
            const name = gf('name').value.trim();
            if (!name) return;
            const prev = (((S.calcSettings || {}).extras || {})[nid] || []).find(x => x && x.id === tr.dataset.eid) || {};
            const parent = tr.dataset.eparent || prev.parent || '';
            const unit = gf('unit').value.trim();
            extras.push({ id: tr.dataset.eid, name, price: Math.max(0, +gf('price').value || 0), pct: Math.max(0, Math.min(200, +((gf('pct')||{}).value) || 0)), unit, active: !!gf('active').checked,
              /* Подчинение и «много копий» настраиваются только кодом/миграцией — при сохранении их не теряем. */
              ...(parent ? { parent } : {}), ...(prev.multi ? { multi: true } : {}) });
          });
          S.calcSettings = S.calcSettings || { rushPct:{}, extras:{}, minPrice:{}, minExecPrice:{}, deadlineDays:{}, dailyNorm:{}, clientBufferPct:30 };
          S.calcSettings.extras[nid] = extras;
          S.calcSettings.minPrice = S.calcSettings.minPrice || {};
          S.calcSettings.minExecPrice = S.calcSettings.minExecPrice || {};
          S.calcSettings.deadlineDays = S.calcSettings.deadlineDays || {};
          S.calcSettings.dailyNorm = S.calcSettings.dailyNorm || {};
          S.calcSettings.dailyNormSvc = S.calcSettings.dailyNormSvc || {};
          S.calcSettings.dailyNormSvc[nid] = normMap;
          const num = sel => Math.max(0, Math.round(+((el.querySelector(sel) || {}).value) || 0));
          S.calcSettings.minPrice[nid] = num(`[data-min-price="${nid}"]`);
          S.calcSettings.minExecPrice[nid] = num(`[data-min-exec="${nid}"]`);
          S.calcSettings.deadlineDays[nid] = num(`[data-deadline-days="${nid}"]`);
          S.calcSettings.dailyNorm[nid] = Math.max(0, Number((el.querySelector(`[data-daily-norm="${nid}"]`)||{}).value) || 0);
          const rp = el.querySelector(`[data-rush-pct="${nid}"]`);
          S.calcSettings.rushPct[nid] = Math.max(0, Math.min(200, +((rp || {}).value) || 0));
        });
        S.calcSettings.clientBufferPct = Math.max(0, Math.min(200, Number((el.querySelector('#calc-buffer')||{}).value) || 0));
        const lpEl = el.querySelector('#calc-lang-pct');
        if (lpEl) S.calcSettings.langPct = Math.max(0, Math.min(100, Number(lpEl.value) || 0));
        const langFromMap = {}, langToMap = {}, langRateMap = {};
        el.querySelectorAll('[data-lang-from]').forEach(inp=>{ langFromMap[inp.dataset.langFrom] = Math.max(0, Math.min(100, Number(inp.value) || 0)); });
        el.querySelectorAll('[data-lang-to]').forEach(inp=>{ langToMap[inp.dataset.langTo] = Math.max(0, Math.min(100, Number(inp.value) || 0)); });
        Object.keys(langFromMap).forEach(code=>{ langRateMap[code] = Math.round((langFromMap[code] + (langToMap[code] || 0)) / 2); });
        S.calcSettings.langFromPctByCode = langFromMap;
        S.calcSettings.langToPctByCode = langToMap;
        S.calcSettings.langPctByCode = langRateMap;
        const langsSel = el.querySelector('#calc-langs');
        const chosenLangs = langsSel ? [...langsSel.querySelectorAll('.calc-lang-cb:checked')].map(o => o.value) : [];
        if (!chosenLangs.length){ toast('Оставьте хотя бы один язык в калькуляторе', 'warn'); return; }
        S.calcSettings.languages = chosenLangs;
        const adminMarginEl = el.querySelector('#calc-admin-margin');
        const managerFeeEl = el.querySelector('#calc-manager-fee');
        if (adminMarginEl || managerFeeEl){
          S.settings.finance = Object.assign({}, S.settings.finance, {
            ...(adminMarginEl ? { adminMargin: Math.max(0, Math.min(100, +adminMarginEl.value || 0)) } : {}),
            ...(managerFeeEl ? { managerFee: Math.max(0, Math.min(100, +managerFeeEl.value || 0)) } : {})
          });
        }
        if (!isAdmin){
          const proposedServices = JSON.parse(JSON.stringify(S.calcServices || {}));
          const proposedSettings = JSON.parse(JSON.stringify(S.calcSettings || {}));
          const proposedFinance = JSON.parse(JSON.stringify(S.settings.finance || {}));
          const changes = describeCalcChanges(beforeServices, proposedServices, beforeSettings, proposedSettings, beforeFinance, proposedFinance);
          const noChanges = changes.length === 1 && changes[0] === 'Без изменений';
          S.calcServices = beforeServices;
          S.calcSettings = beforeSettings;
          S.settings.finance = beforeFinance;
          if (noChanges){ toast('Изменений нет','info'); renderSec(); return; }
          const c = await askApprovalComment('Изменения калькулятора', 'Поясните администратору, что изменилось в услугах, языках или долях.');
          if (c === null){ renderSec(); return; }
          calcComment = c;
          S.settings.calcPending = { author: user().id, at: Date.now(), services: proposedServices, settings: proposedSettings, finance: proposedFinance, changes, comment: calcComment };
          saveState();
          try {
            notifyAdmins('Заявка на изменение калькулятора',
              `${user().full_name} предлагает изменения в услугах или настройках калькулятора${calcComment ? ' — «'+calcComment.slice(0,120)+'»' : ''} — требуется согласование администратора`);
          } catch(e){}
          toast('Отправлено администратору на согласование','ok');
          renderSec();
          return;
        }
        logAudit('Услуги калькулятора обновлены', 'Настройки');
        saveState();
        toast('Услуги и настройки срочности сохранены', 'ok');
      };
      const save = async ()=>{
        if (el.__calcSaving) return;
        el.__calcSaving = true;
        try { await saveCalc(); } finally { el.__calcSaving = false; }
      };
      /* Удаление строки: сначала плавно гасим, потом убираем из DOM. */
      const calcRowOut = (tr, after) => {
        if (!tr){ after && after(); return; }
        const reduce = (S.settings && S.settings.noAnim) || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
        if (reduce){ tr.remove(); after && after(); calcSvcFilter(); return; }
        tr.style.pointerEvents = 'none';
        tr.style.transition = 'opacity .16s var(--ease), transform .16s var(--ease)';
        tr.style.opacity = '0';
        tr.style.transform = 'translateY(-3px)';
        setTimeout(()=>{ tr.remove(); after && after(); calcSvcFilter(); }, 170);
      };
      const addRow = nid => {
        const q = el.querySelector('#calc-svc-q');
        if (q && q.value){ q.value = ''; calcSvcFilter(); }
        const tb = el.querySelector(`tbody[data-niche="${nid}"]`);
        if (!tb) return;
        const id = 'cs' + uid();
        const tr = document.createElement('tr');
        tr.dataset.sid = id;
        tr.className = 'calc-new-row';
        tr.innerHTML = `
          <td><input class="input" data-f="name" placeholder="Название услуги" style="padding:6px 10px;min-width:220px"></td>
          <td><input class="input" data-f="desc" placeholder="Описание для калькулятора" style="padding:6px 10px;min-width:240px"></td>
          <td><input class="input" data-f="price" type="number" min="0" value="0" style="padding:6px 10px;width:100px"></td>
          <td><input class="input" data-f="unit" placeholder="за час / за трек" style="padding:6px 10px"></td>
          <td><input class="input" data-f="margin" type="number" min="0" max="90" value="20" style="padding:6px 10px;width:76px"></td>
          <td><input class="input" data-f="norm" type="number" min="0" step="0.1" placeholder="${dailyNormFor(nid)||'—'}" style="padding:6px 10px;width:86px"></td>
          <td style="width:40px"><button class="iconbtn" data-del="${id}" title="Удалить">${icon('trash')}</button></td>`;
        tb.appendChild(tr);
        const inp = tr.querySelector('[data-f="name"]');
        if (inp) setTimeout(()=>inp.focus(), 30);
      };
      /* Подпункт услуги: та же таблица, но строка помечена родителем и
         сдвинута влево. В калькуляторе он идёт отдельной услугой-уточнением. */
      const addSubRow = parentId => {
        /* Таблица ищется в группе родителя: `tbody[data-niche]` без значения
           подхватывал чужую (первую) группу и подпункт уезжал не туда. */
        const parentRow = el.querySelector(`tr[data-sid="${parentId}"]`);
        const tb = parentRow ? parentRow.closest('tbody[data-niche]') : el.querySelector('tbody[data-niche]');
        if (!tb) return;
        const nid = tb.dataset.niche;
        const id = 'cs' + uid();
        const tr = document.createElement('tr');
        tr.dataset.sid = id;
        tr.dataset.parent = parentId;
        tr.className = 'calc-new-row calc-svc-sub';
        tr.innerHTML = `
          <td><input class="input" data-f="name" placeholder="Название подпункта" style="padding:6px 10px;min-width:220px"></td>
          <td><input class="input" data-f="desc" placeholder="Чем отличается от основной услуги" style="padding:6px 10px;min-width:240px"></td>
          <td><input class="input" data-f="price" type="number" min="0" value="0" style="padding:6px 10px;width:100px"></td>
          <td><input class="input" data-f="unit" placeholder="за страницу / за шт" style="padding:6px 10px"></td>
          <td><input class="input" data-f="margin" type="number" min="0" max="90" value="20" style="padding:6px 10px;width:76px"></td>
          <td><input class="input" data-f="norm" type="number" min="0" step="0.1" placeholder="${dailyNormFor(nid)||'—'}" style="padding:6px 10px;width:86px"></td>
          <td style="width:76px;white-space:nowrap"><button class="iconbtn" data-del="${id}" title="Удалить подпункт">${icon('trash','icon-sm')}</button></td>`;
        /* Ставим сразу под родителем, до следующего равного уровня. */
        const sib = [...tb.querySelectorAll('tr[data-sid]')].filter(r => r === tb.querySelector(`tr[data-sid="${parentId}"]`) || r.dataset.parent === parentId);
        const last = sib[sib.length - 1];
        if (last && last.nextSibling) tb.insertBefore(tr, last.nextSibling); else tb.appendChild(tr);
        const inp = tr.querySelector('[data-f="name"]');
        if (inp) setTimeout(()=>inp.focus(), 30);
      };
      const addExtraRow = nid => {
        const tb = el.querySelector(`tbody[data-extra="${nid}"]`);
        if (!tb) return;
        const id = 'ce' + uid();
        const tr = document.createElement('tr');
        tr.dataset.eid = id;
        tr.className = 'calc-new-row';
        tr.innerHTML = `
          <td><input class="input" data-ef="name" placeholder="Название опции" style="padding:6px 10px"></td>
          <td><input class="input" data-ef="price" type="number" min="0" value="0" style="padding:6px 10px;width:100px"></td>
          <td><input class="input" data-ef="pct" type="number" min="0" max="200" value="0" style="padding:6px 10px;width:86px"></td>
          <td><input class="input" data-ef="unit" placeholder="за час / % от стоимости" style="padding:6px 10px"></td>
          <td><label class="check"><input type="checkbox" data-ef="active" checked><span class="box"><svg><use href="#i-check-c"/></svg></span></label></td>
          <td style="width:40px"><button class="iconbtn" data-extra-del="${id}" title="Удалить опцию">${icon('trash','ico-sm')}</button></td>`;
        tb.appendChild(tr);
        const inp = tr.querySelector('[data-ef="name"]');
        if (inp) setTimeout(()=>inp.focus(), 30);
      };
      /* Подпункт опции: строка под родителем, в расчёте — вместе с ним. */
      const addExtraSubRow = pid => {
        const parentRow = el.querySelector(`tr[data-eid="${pid}"]`);
        const tb = parentRow && parentRow.closest('tbody[data-extra]');
        if (!tb) return;
        const id = 'ce' + uid();
        const tr = document.createElement('tr');
        tr.dataset.eid = id; tr.dataset.eparent = pid;
        tr.className = 'calc-new-row calc-extra-sub';
        tr.innerHTML = `
          <td><input class="input" data-ef="name" placeholder="Название подпункта" style="padding:6px 10px;padding-left:26px"></td>
          <td><input class="input" data-ef="price" type="number" min="0" value="0" style="padding:6px 10px;width:100px"></td>
          <td><input class="input" data-ef="pct" type="number" min="0" max="200" value="0" style="padding:6px 10px;width:86px"></td>
          <td><input class="input" data-ef="unit" placeholder="за копию / за документ" style="padding:6px 10px"></td>
          <td><label class="check"><input type="checkbox" data-ef="active" checked><span class="box"><svg><use href="#i-check-c"/></svg></span></label></td>
          <td style="width:76px;white-space:nowrap"><button class="iconbtn" data-esub-add="${id}" title="Добавить подпункт опции">${icon('plus','ico-sm')}</button><button class="iconbtn" data-extra-del="${id}" title="Удалить подпункт">${icon('trash','ico-sm')}</button></td>`;
        /* Сразу под родителем, после его последнего подпункта. */
        const subs = [...tb.querySelectorAll(`tr[data-eparent="${pid}"]`)];
        const last = subs.length ? subs[subs.length - 1] : parentRow;
        if (last.nextSibling) tb.insertBefore(tr, last.nextSibling); else tb.appendChild(tr);
        const inp = tr.querySelector('[data-ef="name"]');
        if (inp) setTimeout(()=>inp.focus(), 30);
      };
      const onCalcClick = e=>{
        const esub = e.target.closest('[data-esub-add]');
        if (esub){ addExtraSubRow(esub.dataset.esubAdd); return; }
        const exDel = e.target.closest('[data-extra-del]');
        if (exDel){ calcRowOut(exDel.closest('tr')); toast('Опция удалена — не забудьте сохранить','info'); return; }
        const addEx = e.target.closest('[data-add-extra]');
        if (addEx){ addExtraRow(addEx.dataset.addExtra); return; }
        const del = e.target.closest('[data-del]');
        if (del){ calcRowOut(del.closest('tr')); toast('Строка удалена — не забудьте сохранить','info'); return; }
        const subAdd = e.target.closest('[data-sub-add]');
        if (subAdd){ addSubRow(subAdd.dataset.subAdd); return; }
        const add = e.target.closest('[data-add]');
        if (add) addRow(add.dataset.add);
        const promoSave = e.target.closest('#promo-save');
        if (promoSave){
          const list = [];
          const seen = new Set();
          let dup = '';
          el.querySelectorAll('tbody#promo-rows tr[data-promo]').forEach(tr=>{
            const g = f => tr.querySelector(`[data-pf="${f}"]`);
            const code = String(g('code').value || '').trim().toUpperCase();
            if (!code) return;
            if (seen.has(code)) dup = code;
            seen.add(code);
            list.push({
              id: tr.dataset.promo,
              code,
              percent: Math.min(90, Math.max(0, +g('percent').value || 0)),
              kind: g('kind').value === 'volume' ? 'volume' : 'once',
              minHours: Math.max(0, +g('minHours').value || 0),
              nish: g('nish') ? String(g('nish').value || '') : '',
              active: !!g('active').checked,
              used_by: (S.settings.promos || []).find(x => x.id === tr.dataset.promo)?.used_by || []
            });
          });
          if (dup){ toast(`Код ${dup} уже есть — промокоды должны быть уникальны`, 'err'); return; }
          S.settings.promos = list;
          saveState();
          logAudit('Промокоды обновлены', 'Настройки');
          toast('Промокоды сохранены', 'ok');
          return;
        }
        if (e.target.closest('#promo-add')){
          S.settings.promos = S.settings.promos || [];
          let n = 10, code = 'NEW10';
          const taken = new Set((S.settings.promos || []).map(x => String(x.code || '').toUpperCase()));
          while (taken.has(code)){ n += 1; code = 'NEW' + n; }
          const p = { id:'pm' + uid(), code, percent:10, kind:'once', minHours:0, nish:'', active:true, used_by:[] };
          S.settings.promos.push(p);
          const tb = el.querySelector('#promo-rows');
          if (tb){
            tb.insertAdjacentHTML('beforeend', promoRow(p));
            const tr = tb.lastElementChild;
            if (tr) tr.classList.add('calc-new-row');
            const inp = tr && tr.querySelector('[data-pf="code"]');
            if (inp) setTimeout(()=>{ inp.focus(); inp.select(); }, 30);
          }
          toast('Промокод добавлен — задайте код и сохраните', 'info');
          return;
        }
        const promoDel = e.target.closest('[data-promo-del]');
        if (promoDel){
          const tr = promoDel.closest('tr');
          calcRowOut(tr, ()=>{
            S.settings.promos = (S.settings.promos || []).filter(x => x.id !== promoDel.dataset.promoDel);
            saveState();
          });
          return;
        }
        if (e.target.closest('#calc-save')) save();
      };
      el.__calcClick = onCalcClick;
      el.addEventListener('click', onCalcClick);
    }
    function bindProduct(el){
      /* Beta/прод разделов: три состояния — скрыт (пусто) → Beta (галочка)
         → прод (двойная галочка) → снова скрыт. Прод пишем в hiddenRoutes
         (скрытые в продакшене), Beta — в betaRoutes. */
      el.querySelectorAll('[data-pr-state]').forEach(btn=>{
        btn.addEventListener('click', ()=>{
          const route = btn.dataset.prState;
          const cur = btn.dataset.state;
          const next = cur === '' ? 'beta' : cur === 'beta' ? 'prod' : '';
          const beta = new Set(S.settings.betaRoutes||[]);
          const hidden = new Set(S.settings.hiddenRoutes||[]);
          beta.delete(route); hidden.delete(route);
          if (next === 'beta') beta.add(route);
          else if (next === '') hidden.add(route);
          S.settings.betaRoutes = [...beta];
          S.settings.hiddenRoutes = [...hidden];
          btn.dataset.state = next;
          btn.classList.remove('bstate--beta','bstate--prod');
          if (next) btn.classList.add('bstate--'+next);
          const box = btn.querySelector('.bstate__box');
          if (box) box.innerHTML = next==='beta' ? '<svg><use href="#i-check"/></svg>' : next==='prod' ? '<svg><use href="#i-check-c"/></svg>' : '';
          saveState();
          logAudit('Раздел: ' + route + ' → ' + ({beta:'Beta',prod:'прод','':''}[next] || 'скрыт'),'Настройки');
          toast({beta:'Раздел помечен как Beta',prod:'Раздел виден в продакшене','':''}[next] || 'Раздел скрыт','ok');
          /* Точечное обновление: НЕ перерисовываем всё приложение, иначе
             меню и настройки сбрасываются. Кнопка уже обновлена выше. */
        });
      });
      el.querySelector('#pr-beta').addEventListener('change', e=>{
        S.product = S.product || {};
        S.product.beta = e.target.checked;
        saveState(); toast('Бейдж Beta: ' + (e.target.checked ? 'показывается' : 'скрыт'), 'ok');
        APP.render();
      });
      el.querySelectorAll('[data-demo-role]').forEach(cb=>cb.addEventListener('change', ()=>{
        S.settings = S.settings || {};
        S.settings.demoHiddenRoles = S.settings.demoHiddenRoles || [];
        const role = cb.dataset.demoRole;
        const i = S.settings.demoHiddenRoles.indexOf(role);
        if (cb.checked && i >= 0) S.settings.demoHiddenRoles.splice(i,1);
        if (!cb.checked && i < 0) S.settings.demoHiddenRoles.push(role);
        saveState();
        toast(cb.checked ? 'Роль снова видна на входе' : 'Роль скрыта из демо-входа', 'info');
      }));
      el.querySelector('#pr-demo').addEventListener('change', e=>{
        S.settings = S.settings || {};
        S.settings.demoEnabled = e.target.checked;
        if (e.target.checked){
          /* Перезапуск демо: чистые балансы и никаких действующих штрафов,
             иначе карточка штрафов снова разойдётся с балансом. */
          (S.users || []).forEach(u => { u.ext = u.ext || {}; u.ext.earned = 100000; });
          (S.fines || []).forEach(f => {
            if (f.revoked_at) return;
            f.revoked_at = Date.now();
            f.revoked_by = 'system';
            f.revoked_reason = 'Сброс демо-режима';
          });
          saveState();
          toast('Демо включён: балансы сброшены до 100 000 ₽', 'ok');
        } else {
          saveState();
          toast('Демо-вход отключён полностью', 'ok');
        }
        APP.render();
      });
      el.querySelector('#pr-save').onclick = ()=>{
        S.product = S.product || {};
        S.product.version = el.querySelector('#pr-version').value.trim() || '0.1-prototype';
        S.product.build = +el.querySelector('#pr-build').value || S.product.build || 1;
        S.product.notes = el.querySelector('#pr-notes').value.split('\n').map(s=>s.trim()).filter(Boolean);
        /* Синхронизация version.json — файл отражает настройки продукта */
        try{
          const vj = { version: S.product.version, build: S.product.build, released: new Date().toISOString(), critical: false, notes: S.product.notes };
          fetch('version.json', { method:'PUT', body: JSON.stringify(vj, null, 2) }).catch(()=>{});
        }catch(e){}
        syncChangelogProduct();
        logAudit('Продукт: версия/патчноуты обновлены', 'Настройки');
        saveState(); toast('Продукт обновлён', 'ok'); APP.render();
      };
    }
    function bindSection(sec, el){
      if (sec==='keys'){
        /* Переназначение: клик по комбинации → поймать нажатие → сохранить */
        let listenStopped = false;
        $$('[data-key]', el).forEach(btn => {
          btn.onclick = e => {
            e.stopPropagation();
            if (listenStopped && btn.__listening){ btn.__listening = false; btn.classList.remove('recording'); return; }
            btn.__listening = true;
            btn.classList.add('recording');
            btn.textContent = 'Нажмите комбинацию…';
            const id = btn.dataset.key;
            const capture = ev => {
              ev.preventDefault(); ev.stopPropagation();
              /* Esc — отмена переназначения */
              if (ev.key === 'Escape'){
                document.removeEventListener('keydown', capture, true);
                btn.__listening = false;
                btn.classList.remove('recording');
                btn.textContent = (S.keys && S.keys[id] || DEFAULT_KEYS[id] || '').split('+').map(p=>p==='space'?'SPACE':p.toUpperCase()).join(' + ');
                return;
              }
              const mods = [];
              if (ev.ctrlKey || ev.metaKey) mods.push('ctrl');
              if (ev.shiftKey) mods.push('shift');
              if (ev.altKey) mods.push('alt');
              let k = ev.key.toLowerCase();
              if (k === ' ') k = 'space';
              if (ev.altKey && k.startsWith('altgraph')) k = k.replace('altgraph', '');
              if (!/^[a-z0-9,.+=\-\[\]\\;'\/]$/.test(k) && k !== ' ' && k !== 'space') return; // одиночные клавиши
              const combo = [...mods, k].join('+');
              if (!mods.length){ toast('Нужны модификаторы (Ctrl/Shift/Alt)','warn'); return; }
              document.removeEventListener('keydown', capture, true);
              btn.__listening = false;
              btn.classList.remove('recording');
              S.keys = S.keys || {};
              S.keys[id] = combo;
              saveState();
              btn.textContent = combo.split('+').map(p=>p==='space'?'SPACE':p.toUpperCase()).join(' + ');
              /* Живая подсказка у поля поиска */
              const hint = document.getElementById('head-search-hint');
              if (hint && id === 'search') hint.textContent = fmtKeys(combo);
              if (window.refreshQuickHint) window.refreshQuickHint();
              toast('Горячая клавиша обновлена','ok');
            };
            document.addEventListener('keydown', capture, true);
          };
        });
        $$('[data-kreset]', el).forEach(btn => {
          btn.onclick = e => {
            e.stopPropagation();
            const id = btn.dataset.kreset;
            S.keys = S.keys || {};
            S.keys[id] = DEFAULT_KEYS[id];
            saveState();
            renderSec();
            const hint = document.getElementById('head-search-hint');
            if (hint && id === 'search') hint.textContent = fmtKeys(DEFAULT_KEYS[id]);
            if (window.refreshQuickHint) window.refreshQuickHint();
            toast('Сброшено к значению по умолчанию','ok');
          };
        });
        const btnAll = el.querySelector('[data-kreset-all]');
        if (btnAll) btnAll.onclick = () => {
          S.keys = { ...DEFAULT_KEYS };
          saveState(); renderSec();
          const hint = document.getElementById('head-search-hint');
          if (hint) hint.textContent = fmtKeys(DEFAULT_KEYS.search);
          if (window.refreshQuickHint) window.refreshQuickHint();
          toast('Все горячие клавиши сброшены','ok');
        };
        return;
      }
      if (sec==='profile'){
        $('#pf-avatar', el).onclick = ()=>$('#pf-avatar-file', el).click();
        $('#pf-avatar-file', el).onchange = e=>{
          const f = e.target.files[0]; if (!f) return;
          openAvatarCropper(f, webp => {
            u.avatar = webp;
            saveState(); toast('Аватар сохранён','ok'); renderSec(); APP.render();
          });
        };
        const pfClear = $('#pf-avatar-clear', el);
        if (pfClear) pfClear.onclick = ()=>{
          u.avatar = '';
          saveState(); toast('Аватар убран','ok'); renderSec(); APP.render();
        };
        $('#pf-avatar-preview', el).onclick = ()=>{
          if (!u.avatar) return;
          openWinModal({ title:u.full_name, narrow:true,
            body:`<div style="text-align:center"><img src="${u.avatar}" style="max-width:100%;border-radius:20px;max-height:50vh;box-shadow:var(--sh-2)"></div>`,
            footer:'<button class="btn btn--primary" data-x>Закрыть</button>',
            onMount:(m2,c2)=>{ m2.querySelector('[data-x]').onclick=c2; }
          });
        };
        /* Автосохранение: каждое изменение поля/переключателя применяется сразу,
           кнопка «Сохранить» не нужна. */
        const pfCommit = (what, extra) => {
          logAudit('Профиль: '+what, 'Профиль');
          saveState();
          if (extra) extra();
        };
        const pfInputs = [['#pf-name','full_name'],['#pf-email','email'],['#pf-phone','phone'],['#pf-about','about']];
        pfInputs.forEach(([sel,key])=>{
          const inp = $(sel, el);
          if (!inp) return;
          inp.addEventListener('input', ()=>{
            const v = inp.value.trim();
            if (key==='full_name') u.full_name = v || u.full_name;
            else if (key==='email') u.email = v || u.email;
            else if (key==='phone') u.phone = v || u.phone;
            else if (key==='about') u.about = v;
            pfCommit(key, ()=>APP && APP.render && requestAnimationFrame(APP.render));
            toast('Профиль сохранён','ok');
          });
        });
        /* Город определяет часовой пояс, в котором показываются дедлайны. */
        const pfCity = $('#pf-city', el);
        if (pfCity) pfCity.addEventListener('change', ()=>{
          const [city,tz] = String(pfCity.value || '').split('|');
          if (!city || !tz) return;
          u.city = city; u.tz = tz;
          pfCommit('город '+city, ()=>APP && APP.render && requestAnimationFrame(APP.render));
          toast('Город сохранён: '+city,'ok');
        });
        const pfGeo = $('#pf-geo', el);
        if (pfGeo) pfGeo.onclick = ()=>{
          const applyCity = (city, tz, msg) => {
            u.city = city; u.tz = tz;
            if (pfCity) pfCity.value = city+'|'+tz;
            pfCommit('город '+city, ()=>APP && APP.render && requestAnimationFrame(APP.render));
            toast(msg, 'ok');
          };
          const byBrowserTz = () => {
            let tz = '';
            try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch(e){}
            const hit = TZ_CITIES.find(([c,z])=>z===tz);
            if (hit) applyCity(hit[0], hit[1], 'Определено по поясу браузера: '+hit[0]);
            else toast('Пояс браузера'+(tz?' ('+tz+')':'')+' не сопоставлен с городом — выберите вручную','warn');
          };
          if (!navigator.geolocation){ byBrowserTz(); return; }
          toast('Определяем город…','info');
          navigator.geolocation.getCurrentPosition(
            pos => {
              const hit = nearestTzCity(pos.coords.latitude, pos.coords.longitude);
              if (!hit){ byBrowserTz(); return; }
              let sysTz = '';
              try { sysTz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch(e){}
              const vpn = !!(sysTz && sysTz !== hit[1]);
              applyCity(hit[0], hit[1], vpn
                ? 'Определено: '+hit[0]+' · пояс браузера '+sysTz+' отличается — возможно, VPN'
                : 'Определено: '+hit[0]);
            },
            byBrowserTz,
            { enableHighAccuracy:false, timeout:6000, maximumAge:600000 }
          );
        };
        const pfGender = $('#pf-gender', el);
        if (pfGender) pfGender.addEventListener('change', ()=>{
          u.gender = pfGender.value;
          pfCommit('пол', ()=>APP && APP.render && requestAnimationFrame(APP.render));
          toast('Пол сохранён','ok');
        });
        const pfBirth = $('#pf-birthdate', el);
        if (pfBirth) pfBirth.addEventListener('change', ()=>{
          if (pfBirth.value && new Date(pfBirth.value) > new Date()){
            toast('Дата рождения не может быть в будущем','warn');
            pfBirth.value = u.birthdate || '';
            return;
          }
          u.birthdate = pfBirth.value;
          pfCommit('дата рождения', ()=>APP && APP.render && requestAnimationFrame(APP.render));
          toast('Дата рождения сохранена','ok');
        });
        /* Логин меняем аккуратно: только a-z, 0-9, точка, дефис, подчёркивание;
           проверяем занятость и не даём сохранить пустое/короткое. */
        const pfLogin = $('#pf-login', el);
        if (pfLogin){
          pfLogin.addEventListener('change', ()=>{
            const val = pfLogin.value.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
            if (val.length < 3){ toast('Логин: минимум 3 символа (a-z, 0-9, . _ -)','err'); pfLogin.value = u.username || ''; return; }
            if (val === (u.username || '')){ pfLogin.value = val; return; }
            if (S.users.some(x => x.id !== u.id && norm(x.username) === val)){ toast('Этот логин уже занят','err'); pfLogin.value = u.username || ''; return; }
            u.username = val;
            pfLogin.value = val;
            pfCommit('логин «'+val+'»', ()=>APP && APP.render && requestAnimationFrame(APP.render));
            toast('Логин изменён','ok');
          });
        }
        /* Черновики заказов: автосохранение, вопрос при закрытии, очистка */
        const hideBal = $('#pf-hide-balance', el);
        if (hideBal){
          hideBal.addEventListener('change', ()=>{
            u.ext = u.ext || {};
            u.ext.hideBalance = hideBal.checked;
            document.body.classList.toggle('hide-balance', hideBal.checked);
            logAudit('Баланс: '+(hideBal.checked?'скрыт':'показан'), 'Профиль');
            saveState(); refreshSideBalance();
            toast(hideBal.checked ? 'Баланс скрыт' : 'Баланс снова виден', 'ok');
          });
        }
        const capPriv = $('#pf-capture-privacy', el);
        if (capPriv){
          capPriv.addEventListener('change', async ()=>{
            if (!capPriv.checked){
              const ok = await confirmModal({ title:'Отключить скрытие данных?', text:'На снимках и записи будут видны баланс, заказы, профили, переписки и содержимое артефактов. Включайте только если действительно нужно.', okText:'Отключить', danger:true });
              if (!ok){ capPriv.checked = true; return; }
            }
            S.settings.capturePrivacy = capPriv.checked;
            saveState();
            toast(capPriv.checked ? 'Маскирование снимков включено' : 'Внимание: чувствительные данные больше не скрываются', capPriv.checked?'ok':'warn');
          });
        }
        const draftAuto = $('#draft-auto', el);
        if (draftAuto){
          draftAuto.addEventListener('change', ()=>{
            prefsFor().autoDraft = draftAuto.checked;
            if (!draftAuto.checked){ try { if (window.DraftsDB) DraftsDB.del('order-form'); else if (DraftsDB) DraftsDB.del('order-form'); } catch(e){ } }
            logAudit('Черновики заказов: '+(draftAuto.checked?'вкл':'выкл'), 'Настройки');
            saveState(); renderDraftStatus();
            toast(draftAuto.checked ? 'Черновики включены' : 'Черновики выключены, сохранённый удалён', 'ok');
          });
        }
        const draftAsk = $('#draft-ask', el);
        if (draftAsk){
          draftAsk.addEventListener('change', ()=>{
            prefsFor().noAskDraft = !draftAsk.checked;
            logAudit('Вопрос о черновике: '+(draftAsk.checked?'вкл':'выкл'), 'Настройки');
            saveState();
            toast(draftAsk.checked ? 'Вопрос при закрытии включён' : 'Вопрос отключён — черновик сохраняется всегда', 'ok');
          });
        }
        const draftClear = $('#draft-clear', el);
        if (draftClear) draftClear.onclick = ()=>{ try { if (window.DraftsDB) DraftsDB.del('order-form'); else if (DraftsDB) DraftsDB.del('order-form'); } catch(e){} renderDraftStatus(); toast('Черновик очищен','ok'); };
        const renderDraftStatus = ()=>{
          const actions = $('#draft-actions', el);
          const last = $('#draft-last', el);
          if (!actions) return;
          DraftsDB && DraftsDB.get('order-form').then(d=>{
            if (d && d.val){
              actions.hidden = false;
              if (last) last.textContent = 'Черновик от ' + fmtDT(d.t);
            } else {
              actions.hidden = true;
            }
          }).catch(()=>{ actions.hidden = true; });
        };
        window.__renderDraftStatus = renderDraftStatus;
        renderDraftStatus();
        $$('#pf-ws button', el).forEach(b=>b.onclick=()=>{
          u.ext = u.ext || {};
          u.ext.workStatus=b.dataset.w;
          /* Рабочий статус управляет сетевым: «Не работаю» = офлайн,
             «Работаю» = онлайн. Раньше пользователь оставался «в сети». */
          u.is_online = (b.dataset.w === 'working');
          logAudit(`Рабочий статус: ${u.full_name} → ${b.dataset.w==='working'?'Работаю':'Не работаю'}`, 'Профиль');
          saveState(); renderSec(); updateSideAvatar();
        });
        const at = $('#pf-auto-take', el);
        if (at) at.onchange = ()=>{
          u.ext = u.ext || {};
          u.ext.autoTake = !!at.checked;
          logAudit(`Автозабор из пула: ${u.full_name} → ${at.checked?'включён':'выключен'}`, 'Профиль');
          saveState();
          toast(at.checked ? 'Автозабор включён — заказы по вашим специализациям будете получать сразу' : 'Автозабор выключен', 'ok');
        };
      }
      if (sec==='look'){
        const markSel = () => {
          el.querySelectorAll('#lk-mode button').forEach(b=>b.classList.toggle('on', b.dataset.m === (u.mode||'system')));
          el.querySelectorAll('[data-accent]').forEach(c=>c.classList.toggle('on', c.dataset.accent === (u.accent||'violet')));
        };
        el.querySelectorAll('#lk-mode button').forEach(b=>b.onclick = ()=>{
          u.mode = b.dataset.m; saveState(); applyTheme(u.mode, u.accent);
          logAudit(`Тема: ${MODE_LABEL[u.mode]}`, 'Настройки');
          toast(`Тема: ${MODE_LABEL[u.mode]}`, 'ok');
          markSel(); refreshBgThemes(); /* перерисовываем фоны под новый режим */
        });
        el.querySelectorAll('[data-accent]').forEach(c=>c.onclick = ()=>{
          u.accent = c.dataset.accent; saveState(); applyTheme(u.mode, u.accent);
          logAudit(`Акцент: ${ACCENT_LABEL[u.accent||'violet']}`, 'Настройки');
          toast(`Акцент: ${ACCENT_LABEL[u.accent||'violet']}`, 'ok');
          markSel(); refreshBgThemes();
        });
        const customApply = el.querySelector('#lk-custom-apply');
        if (customApply) customApply.onclick = () => {
          const hex = el.querySelector('#lk-custom-color').value;
          if (!/^#[0-9a-fA-F]{6}$/.test(hex)) { toast('Некорректный цвет','warn'); return; }
          S.settings.customAccentColor = hex;
          u.accent = 'custom'; saveState(); applyTheme(u.mode, u.accent);
          logAudit('Акцент: свой цвет '+hex, 'Настройки');
          toast('Свой цвет применён','ok'); markSel(); refreshBgThemes();
        };
        const noAnim = el.querySelector('#lk-noanim');
        if (noAnim) noAnim.onchange = e=>{
          S.settings.noAnim = e.target.checked;
          document.body.classList.toggle('no-anim', e.target.checked);
          logAudit('Анимации: '+(e.target.checked?'отключены':'включены'), 'Настройки');
          saveState(); toast(e.target.checked?'Анимации отключены':'Анимации включены','ok');
        };
        const appBgSel = el.querySelector('#lk-appbg');
        if (appBgSel) appBgSel.querySelectorAll('[data-bg]').forEach(btn=>btn.onclick = ()=>{
          const v = btn.dataset.bg;
          prefsFor().appBg = v; try { saveState(); } catch(e){}
          S.settings.appBgDoodles = (v === 'doodle');
          logAudit(`Фон приложения: ${({none:'без фона', doodle:'дудлы'})[v]||v}`, 'Настройки');
          saveState(); applyAppBg();
          /* Без APP.render(): полная перерисовка давала вспышку на заставке/входе.
             Слой узора на экране входа добавляем/убираем на месте. */
          try {
            const auth = document.querySelector('.auth');
            const layer = document.querySelector('.auth__doodles');
            if (auth && v === 'none' && layer) layer.remove();
            if (auth && v !== 'none' && !layer) auth.insertAdjacentHTML('afterbegin', '<div class="auth__doodles" aria-hidden="true"></div>');
          } catch(e){}
          appBgSel.querySelectorAll('[data-bg]').forEach(b=>b.classList.toggle('on', b.dataset.bg===v));
          toast(`Фон приложения: ${({none:'выключен', doodle:'дудлы'})[v]||v}`,'ok');
        });
      }
      if (sec==='reminders'){
        /* --- Умный планировщик (ToDo) --- */
        const tdLinkPick = el.querySelector('#td-link-pick');
        if (tdLinkPick) tdLinkPick.onclick = async ()=>{
          const ticketHidden = el.querySelector('#td-link-ticket');
          const orderHidden = el.querySelector('#td-link-order');
          const cur = { ticket_id: ticketHidden ? ticketHidden.value : '', order_id: orderHidden ? orderHidden.value : '' };
          const v = await todoLinkPicker(u, cur);
          if (!v) return;
          if (ticketHidden) ticketHidden.value = v.ticket_id || '';
          if (orderHidden) orderHidden.value = v.order_id || '';
          tdLinkPick.innerHTML = todoLinkPickHtml(ticketHidden ? ticketHidden.value : '', orderHidden ? orderHidden.value : '');
        };
        const tdAdd = el.querySelector('#td-add');
        if (tdAdd) tdAdd.onclick = ()=>{
          const t = el.querySelector('#td-text').value.trim();
          if (!t){ toast('Введите задачу','warn'); return; }
          const prio = +el.querySelector('#td-prio').value || 3;
          const type = todoType({ type: el.querySelector('#td-type') && el.querySelector('#td-type').value });
          const linkTicket = el.querySelector('#td-link-ticket');
          const linkOrder = el.querySelector('#td-link-order');
          const rid = uid();
          const remindVal = el.querySelector('#td-remind-at') ? el.querySelector('#td-remind-at').value : '';
          const repeat = (el.querySelector('#td-repeat') || {}).value || 'none';
          const notify = !!(el.querySelector('#td-notify') && el.querySelector('#td-notify').checked);
          const subtasks = String((el.querySelector('#td-subtasks') || {}).value || '').split(/\r?\n/).map(x=>x.trim()).filter(Boolean).slice(0, 40).map(text => ({ id:uid(), text, done:false }));
          const fileInput = el.querySelector('#td-files');
          const pickedFiles = fileInput && fileInput.files ? [...fileInput.files].slice(0, 6) : [];
          const finish = (files) => {
            let reminder_id = '';
            if (remindVal){
              const at = new Date(remindVal).getTime();
              if (!isFinite(at) || at <= Date.now()){ toast('Время напоминания должно быть в будущем','warn'); return; }
              S.reminders = S.reminders || [];
              const r = { id:uid(), owner_id:u.id, text:t, at, repeat, notify, done:false, fired:false, created_at:Date.now(), todo_id:rid };
              S.reminders.push(r); reminder_id = r.id;
            }
            S.todos = S.todos || [];
            S.todos.push({ id:rid, owner_id:u.id, text:t, prio, type, done:false, partial:false, archived:false,
              reminder_id, link_ticket:(linkTicket && linkTicket.value)||'', link_order:(linkOrder && linkOrder.value)||'',
              subtasks, files, created_at:Date.now() });
            saveState(); toast(reminder_id?'Задача добавлена, напоминание создано':'Задача добавлена','ok'); renderSec();
          };
          if (!pickedFiles.length){ finish([]); return; }
          Promise.all(pickedFiles.map(f => new Promise(resolve => {
            const fr = new FileReader();
            fr.onload = () => resolve({ name:f.name, type:f.type, dataUrl:String(fr.result || '') });
            fr.onerror = () => resolve(null);
            fr.readAsDataURL(f);
          }))).then(list => finish(list.filter(Boolean)));
        };
        /* Подпункты — отдельные вложенные записи с чекбоксом, правкой и удалением. */
        (S.todos || []).forEach(t => { if (Array.isArray(t.subtasks)) t.subtasks = todoSubs(t); });
        const findSub = sid => {
          for (const t of (S.todos || [])){
            const sub = todoSubs(t).find(x => x.id === sid);
            if (sub) return { todo:t, sub };
          }
          return null;
        };
        const editSub = (todo, sub) => {
          const isNew = !sub;
          openWinModal({ narrow:true, title: isNew ? 'Новый подпункт' : 'Подпункт',
            body:`<div class="field"><label>Текст подпункта</label><input class="input" id="td-sub-text" value="${esc(sub ? sub.text : '')}" placeholder="Что сделать?"></div>`,
            footer:`<button class="btn btn--ghost" data-x>Отмена</button><button class="btn btn--primary" data-ok>Сохранить</button>`,
            onMount:(m2,c2)=>{
              const inp = m2.querySelector('#td-sub-text');
              const save = ()=>{
                const text = (inp.value || '').trim();
                if (!text){ toast('Введите текст подпункта','warn'); return; }
                todo.subtasks = todoSubs(todo);
                if (sub){
                  const x = todo.subtasks.find(v => v.id === sub.id);
                  if (x) x.text = text;
                } else {
                  todo.subtasks.push({ id:uid(), text, done:false });
                }
                saveState(); c2(); renderSec(); toast(isNew?'Подпункт добавлен':'Подпункт сохранён','ok');
              };
              m2.querySelector('[data-x]').onclick = c2;
              m2.querySelector('[data-ok]').onclick = save;
              inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); save(); } });
              setTimeout(()=>inp.focus(), 30);
            }
          });
        };
        if (!el.__tdSubBound){
          el.__tdSubBound = 1;
          el.addEventListener('click', e => {
            const add = e.target.closest('[data-td-sub-add]');
            if (add){
              const todo = (S.todos || []).find(t => t.id === add.dataset.tdSubAdd);
              if (todo) editSub(todo, null);
              return;
            }
            const rowEl = e.target.closest('[data-td-sub-row]');
            if (!rowEl) return;
            const found = findSub(rowEl.dataset.tdSubRow);
            if (!found) return;
            if (e.target.closest('[data-td-sub-edit]')) editSub(found.todo, found.sub);
            if (e.target.closest('[data-td-sub-del]')){
              found.todo.subtasks = todoSubs(found.todo).filter(x => x.id !== found.sub.id);
              saveState(); renderSec(); toast('Подпункт удалён','ok');
            }
          });
          el.addEventListener('change', e => {
            const cb = e.target.closest('[data-td-sub-toggle]');
            if (!cb) return;
            const found = findSub(cb.dataset.tdSubToggle);
            if (!found) return;
            found.todo.subtasks = todoSubs(found.todo).map(x => x.id === found.sub.id ? { ...x, done: cb.checked } : x);
            saveState();
          });
        }
        const tdText = el.querySelector('#td-text');
        if (tdText) tdText.addEventListener('keydown', e=>{ if (e.key==='Enter') tdAdd && tdAdd.click(); });
        el.querySelectorAll('[data-td-preset]').forEach(ch=>ch.onclick=()=>{
          /* Подсказка только заполняет поле — задачу пользователь утверждает
             кнопкой «Добавить» (или Enter), а не кликом по варианту. */
          const inp = el.querySelector('#td-text');
          if (!inp) return;
          inp.value = ch.dataset.tdPreset;
          inp.focus();
          try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch(e){}
        });
        /* Редактирование уже добавленной задачи (в том числе выполненной).
           Модалка с текстом, типом и приоритетом — «утверждённую» запись
           можно поправить, не удаляя и не создавая заново. */
        const todoEditModal = t => new Promise(resolve => {
          const m = openModal({
            title:'Редактировать задачу', narrow:true,
            body:`<div class="stack" style="gap:10px">
              <div class="field"><label>Текст задачи</label><input class="input" id="td-edit-text" value="${esc(t.text)}"></div>
              <div class="cols-2 grid" style="gap:10px">
                <div class="field"><label>Тип</label><select class="input" id="td-edit-type">
                  ${Object.entries(TODO_TYPES).map(([k,v])=>`<option value="${k}" ${todoType(t)===k?'selected':''}>${v.label}</option>`).join('')}
                </select></div>
                <div class="field"><label>Приоритет</label><select class="input" id="td-edit-prio">
                  ${[1,2,3,4,5].map(p=>`<option value="${p}" ${(+t.prio||3)===p?'selected':''}>${p} — ${TODO_PRIO[p]}</option>`).join('')}
                </select></div>
              </div>
              <div class="cols-2 grid" style="gap:10px">
                <div class="field"><label>Связать с</label>
                  <input type="hidden" id="td-edit-link-ticket" value="${esc(todoTicketIdOf(t))}">
                  <input type="hidden" id="td-edit-link-order" value="${esc(todoOrderIdOf(t))}">
                  <button type="button" class="input td-link-pick" id="td-edit-link-pick">${todoLinkPickHtml(todoTicketIdOf(t), todoOrderIdOf(t))}</button>
                </div>
                <div class="field"><label>Напомнить</label><input class="input" type="datetime-local" id="td-edit-remind" value="${(()=>{const r=todoReminderOf(t);return r && !r.done && r.at > Date.now()?todoLocalInput(r.at):'';})()}"></div>
              </div>
            </div>`,
            footer:`<button class="btn btn--ghost" data-c>Отмена</button><button class="btn btn--primary" data-ok>Сохранить</button>`,
            onClose:()=>resolve(null)
          });
          const inp = m.el.querySelector('#td-edit-text');
          const editLinkPick = m.el.querySelector('#td-edit-link-pick');
          if (editLinkPick) editLinkPick.onclick = async ()=>{
            const ticketHidden = m.el.querySelector('#td-edit-link-ticket');
            const orderHidden = m.el.querySelector('#td-edit-link-order');
            const cur = { ticket_id: ticketHidden ? ticketHidden.value : '', order_id: orderHidden ? orderHidden.value : '' };
            const v = await todoLinkPicker(u, cur);
            if (!v) return;
            if (ticketHidden) ticketHidden.value = v.ticket_id || '';
            if (orderHidden) orderHidden.value = v.order_id || '';
            editLinkPick.innerHTML = todoLinkPickHtml(ticketHidden ? ticketHidden.value : '', orderHidden ? orderHidden.value : '');
          };
          const ok = m.el.querySelector('[data-ok]');
          const save = ()=>{
            const text = inp.value.trim();
            if (!text){ toast('Введите текст задачи','warn'); inp.focus(); return; }
            const remindVal = m.el.querySelector('#td-edit-remind').value;
            if (remindVal){
              const at = new Date(remindVal).getTime();
              if (!isFinite(at) || at <= Date.now()){ toast('Время напоминания должно быть в будущем','warn'); return; }
            }
            const ticketHidden = m.el.querySelector('#td-edit-link-ticket');
            const orderHidden = m.el.querySelector('#td-edit-link-order');
            resolve({ text, type: todoType({ type: m.el.querySelector('#td-edit-type').value }), prio: +m.el.querySelector('#td-edit-prio').value || 3,
              ticket_id:(ticketHidden && ticketHidden.value)||'', order_id:(orderHidden && orderHidden.value)||'', remind_at:remindVal });
            m.close();
          };
          ok.onclick = save;
          m.el.querySelector('[data-c]').onclick = ()=>{ resolve(null); m.close(); };
          inp.addEventListener('keydown', e=>{ if (e.key==='Enter'){ e.preventDefault(); save(); } });
          setTimeout(()=>{ inp.focus(); inp.select(); }, 30);
        });
        el.querySelectorAll('[data-td-edit]').forEach(b=>b.onclick=async()=>{
          const t = (S.todos||[]).find(x=>x.id===b.dataset.tdEdit);
          if (!t) return;
          const v = await todoEditModal(t);
          if (!v) return;
          t.text = v.text; t.type = v.type; t.prio = v.prio;
          t.link_ticket = v.ticket_id; t.link_order = v.order_id;
          t.link_type = ''; t.link_id = '';
          let r = todoReminderOf(t);
          if (v.remind_at){
            const at = new Date(v.remind_at).getTime();
            if (r){ r.text = v.text; r.at = at; r.done = false; r.fired = false; r.notify = true; }
            else {
              r = { id:uid(), owner_id:u.id, text:v.text, at, repeat:'none', notify:true, done:false, fired:false, created_at:Date.now(), todo_id:t.id };
              S.reminders = S.reminders || []; S.reminders.push(r); t.reminder_id = r.id;
            }
          } else if (r){
            S.reminders = (S.reminders||[]).filter(x=>x.id!==r.id);
            t.reminder_id = '';
          }
          saveState(); renderSec(); toast('Задача обновлена','ok');
        });
        /* Фильтр по типу — без перерисовки: прячем строки на месте. */
        el.querySelectorAll('[data-td-filter]').forEach(ch=>ch.onclick=()=>{
          todoFilter = ch.dataset.tdFilter;
          el.querySelectorAll('[data-td-filter]').forEach(x=>x.classList.toggle('on', x===ch));
          el.querySelectorAll('[data-td-type]').forEach(row=>{
            row.style.display = todoFilter === 'all' || row.dataset.tdType === todoFilter ? '' : 'none';
          });
        });
        const tdFade = (row, cb)=>{
          const noAnim = (S.settings && S.settings.noAnim) || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
          if (!row || noAnim){ cb(); return; }
          row.style.overflow = 'hidden';
          row.style.maxHeight = row.offsetHeight + 'px';
          row.style.transition = 'opacity .18s ease, transform .18s ease, max-height .22s ease, margin .22s ease, padding .22s ease, border-width .22s ease';
          requestAnimationFrame(()=>{
            row.style.opacity = '0';
            row.style.transform = 'translateY(-4px)';
            row.style.maxHeight = '0px';
            row.style.marginTop = '0'; row.style.marginBottom = '0';
            row.style.paddingTop = '0'; row.style.paddingBottom = '0';
            row.style.borderWidth = '0';
          });
          setTimeout(cb, 230);
        };
        const tdReveal = id => {
          setTimeout(()=>{
            const row = document.querySelector(`[data-td-id="${id}"]`);
            if (!row) return;
            row.classList.add('td-enter');
            try { row.scrollIntoView({ block:'nearest', behavior:'smooth' }); } catch(e){}
            setTimeout(()=>row.classList.remove('td-enter'), 650);
          }, 40);
        };
        el.querySelectorAll('[data-td-done]').forEach(b=>b.onclick=()=>{
          const t = (S.todos||[]).find(x=>x.id===b.dataset.tdDone);
          if (!t) return;
          tdFade(b.closest('.td-row'), ()=>{
            t.done = true; t.partial = false; t.archived = false; todoCloseReminder(t);
            saveState(); renderSec(); toast('Задача выполнена','ok');
          });
        });
        el.querySelectorAll('[data-td-partial]').forEach(b=>b.onclick=()=>{
          const t = (S.todos||[]).find(x=>x.id===b.dataset.tdPartial);
          if (!t) return;
          t.partial = !t.partial;
          if (t.partial) t.done = false;
          saveState(); renderSec(); toast(t.partial?'Отмечено: в процессе':'Отметка «в процессе» снята','ok');
        });
        el.querySelectorAll('[data-td-archive]').forEach(b=>b.onclick=()=>{
          const t = (S.todos||[]).find(x=>x.id===b.dataset.tdArchive);
          if (!t) return;
          tdFade(b.closest('.td-row'), ()=>{
            t.archived = true; t.done = true; t.partial = false; todoCloseReminder(t);
            saveState(); renderSec(); toast('Задача в архиве','ok');
          });
        });
        el.querySelectorAll('[data-td-restore]').forEach(b=>b.onclick=()=>{
          const t = (S.todos||[]).find(x=>x.id===b.dataset.tdRestore);
          if (!t) return;
          tdFade(b.closest('.td-row'), ()=>{
            t.archived = false;
            saveState(); renderSec(); tdReveal(t.id); toast('Задача возвращена из архива','ok');
          });
        });
        el.querySelectorAll('[data-td-reopen]').forEach(b=>b.onclick=()=>{
          const t = (S.todos||[]).find(x=>x.id===b.dataset.tdReopen);
          if (!t) return;
          tdFade(b.closest('.td-row'), ()=>{
            t.archived = false; t.done = false; t.partial = false;
            const r = todoReminderOf(t);
            if (r && r.done && r.at > Date.now()){ r.done = false; r.fired = false; }
            saveState(); renderSec(); tdReveal(t.id); toast('Задача возвращена в работу','ok');
          });
        });
        el.querySelectorAll('[data-td-link]').forEach(b=>b.onclick=()=>{
          const l = todoLinkInfo(b.dataset.tdLinkType, b.dataset.tdLinkId);
          if (!l) return;
          if (!l.alive){ toast(l.type==='ticket'?'Тикет не найден':'Заказ не найден','warn'); return; }
          if (l.type==='ticket') openTodoTicket(l.id);
          else if (typeof CRM !== 'undefined' && CRM.openOrderDetail) CRM.openOrderDetail(l.id);
          else toast('Не удалось открыть заказ','err');
        });
        el.querySelectorAll('[data-td-del]').forEach(b=>b.onclick=()=>{
          const id = b.dataset.tdDel;
          S.todos = (S.todos||[]).filter(x=>x.id!==id);
          S.reminders = (S.reminders||[]).filter(x=>x.todo_id!==id);
          saveState(); renderSec();
        });
        /* Массовое закрытие: выбранная группа задач или все открытые разом */
        const tdBulkChecks = ()=>Array.from(el.querySelectorAll('[data-td-check]')).filter(c=>!c.disabled);
        const tdSelAll = el.querySelector('#td-sel-all');
        const tdSelCnt = el.querySelector('#td-sel-cnt');
        const tdCloseSel = el.querySelector('#td-close-sel');
        const tdCloseAll = el.querySelector('#td-close-all');
        const syncTdBulk = ()=>{
          const checks = tdBulkChecks();
          const n = checks.filter(c=>c.checked).length;
          if (tdSelCnt) tdSelCnt.textContent = n ? `Выбрано: ${n}` : '';
          if (tdCloseSel) tdCloseSel.disabled = !n;
          if (tdSelAll){
            tdSelAll.checked = checks.length > 0 && n === checks.length;
            tdSelAll.indeterminate = n > 0 && n < checks.length;
          }
        };
        tdBulkChecks().forEach(c=>c.onchange = syncTdBulk);
        if (tdSelAll) tdSelAll.onchange = ()=>{
          tdBulkChecks().forEach(c=>c.checked = tdSelAll.checked);
          syncTdBulk();
        };
        if (tdCloseSel) tdCloseSel.onclick = ()=>{
          const ids = new Set(tdBulkChecks().filter(c=>c.checked).map(c=>c.value));
          if (!ids.size) return;
          (S.todos||[]).forEach(t=>{ if (t.owner_id===u.id && ids.has(t.id)){ t.done = true; t.partial = false; todoCloseReminder(t); } });
          saveState(); toast(`Закрыто задач: ${ids.size}`,'ok'); renderSec();
        };
        if (tdCloseAll) tdCloseAll.onclick = ()=>{
          const open = (S.todos||[]).filter(t=>t.owner_id===u.id && !t.done);
          if (!open.length) return;
          open.forEach(t=>{ t.done = true; t.partial = false; todoCloseReminder(t); });
          saveState(); toast(`Закрыто задач: ${open.length}`,'ok'); renderSec();
        };
        syncTdBulk();
        /* ToDo → ИИ: показываем готовый Markdown, копируем или скачиваем */
        const tdExp = el.querySelector('[data-td-exp]');
        if (tdExp) tdExp.onclick = ()=>{
          const text = todoExportText(u);
          const iso = new Date().toISOString().slice(0,10);
          const fileName = `todo-${u.username || 'me'}-${iso}.md`;
          openWinModal({
            title:'Экспорт ToDo для ИИ', icon:'export', narrow:true,
            body:`<div class="stack" style="gap:10px">
              <p class="small muted" style="margin:0">Шапка, приоритеты и задание для ассистента. Текст можно править прямо здесь, затем скопировать или скачать — вернуть список можно через «Импорт».</p>
              <textarea class="input" id="td-exp-text" rows="11" spellcheck="false" style="font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.5"></textarea>
            </div>`,
            footer:`<button class="btn btn--ghost" data-x>Закрыть</button><button class="btn btn--ghost" id="td-exp-copy">${icon('copy')} Скопировать</button><button class="btn btn--primary" id="td-exp-dl">${icon('export')} Скачать .md</button>`,
            onMount:(host)=>{
              const ta = host.querySelector('#td-exp-text');
              if (ta) ta.value = text;
              const copyBtn = host.querySelector('#td-exp-copy');
              if (copyBtn) copyBtn.onclick = ()=>{
                const ok = ()=> toast('ToDo скопирован для ИИ','ok');
                if (navigator.clipboard && navigator.clipboard.writeText){
                  navigator.clipboard.writeText(ta ? ta.value : text).then(ok, ()=>{
                    if (ta){ ta.select(); try { document.execCommand('copy'); } catch(e){} ok(); }
                  });
                } else if (ta){
                  ta.select(); try { document.execCommand('copy'); } catch(e){} ok();
                }
              };
              const dl = host.querySelector('#td-exp-dl');
              if (dl) dl.onclick = ()=>{
                const blob = new Blob([ta ? ta.value : text], { type:'text/markdown;charset=utf-8' });
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob); a.download = fileName;
                document.body.appendChild(a); a.click(); a.remove();
                setTimeout(()=>URL.revokeObjectURL(a.href), 4000);
                logAudit('Экспорт ToDo для ИИ','Планировщик');
                toast('Файл ToDo скачан','ok');
              };
            }
          });
        };
        /* ИИ → ToDo: вставка текста или файл, повторы не добавляются */
        const tdImp = el.querySelector('[data-td-imp]');
        if (tdImp) tdImp.onclick = ()=>{
          openWinModal({
            title:'Импорт ToDo', icon:'import', narrow:true,
            body:`<div class="stack" style="gap:10px">
              <p class="small muted" style="margin:0">Вставьте список задач — текст, Markdown или JSON. Подойдёт и ответ ИИ, и файл экспорта. Повторы не добавляются.</p>
              <textarea class="input" id="td-imp-text" rows="9" spellcheck="false" placeholder="- [ ] (P2) Позвонить клиенту"></textarea>
              <div class="row row--between" style="gap:8px;flex-wrap:wrap">
                <label class="btn btn--ghost btn--sm" style="cursor:pointer">${icon('file','ico-sm')} Выбрать файл<input type="file" id="td-imp-file" accept=".md,.markdown,.txt,.json" hidden></label>
                <span class="small faint" id="td-imp-cnt">Задач не найдено</span>
              </div>
            </div>`,
            footer:`<button class="btn btn--ghost" data-x>Отмена</button><button class="btn btn--primary" id="td-imp-go" disabled>Добавить</button>`,
            onMount:(host, close)=>{
              const ta = host.querySelector('#td-imp-text');
              const go = host.querySelector('#td-imp-go');
              const cnt = host.querySelector('#td-imp-cnt');
              const existing = new Set((S.todos||[]).filter(t=>t.owner_id===u.id).map(t=>todoNorm(t.text)));
              let parsed = [];
              const fresh = ()=> parsed.filter(x=>!existing.has(todoNorm(x.text)));
              const refresh = ()=>{
                parsed = todoParseImport(ta ? ta.value : '');
                const list = fresh();
                if (go) go.disabled = !list.length;
                if (cnt){
                  const dup = parsed.length - list.length;
                  cnt.textContent = !parsed.length ? 'Задач не найдено'
                    : `Найдено: ${parsed.length}${dup ? ` · уже есть: ${dup}` : ''}`;
                }
              };
              if (ta) ta.addEventListener('input', refresh);
              refresh();
              const file = host.querySelector('#td-imp-file');
              if (file) file.onchange = ()=>{
                const f = file.files && file.files[0];
                if (!f) return;
                const rd = new FileReader();
                rd.onload = ()=>{ if (ta){ ta.value = String(rd.result || ''); refresh(); toast('Файл прочитан','ok'); } };
                rd.onerror = ()=> toast('Не удалось прочитать файл','err');
                rd.readAsText(f, 'utf-8');
              };
              if (go) go.onclick = ()=>{
                const list = fresh();
                if (!list.length) return;
                S.todos = S.todos || [];
                list.forEach(x=>{
                  S.todos.push({ id:uid(), owner_id:u.id, text:x.text, prio:x.prio, done:x.done, created_at:Date.now() });
                  existing.add(todoNorm(x.text));
                });
                const added = list.length, skipped = parsed.length - added;
                saveState();
                logAudit(`Импорт ToDo: добавлено ${added}${skipped ? `, пропущено ${skipped}` : ''}`,'Планировщик');
                close && close();
                renderSec();
                toast(`Добавлено задач: ${added}${skipped ? ` · пропущено: ${skipped}` : ''}`,'ok');
              };
            }
          });
        };
      }
      if (sec==='notify'){
        $('#nf-marketing', el).onchange = e=>{ u.consent_marketing = e.target.checked; logAudit(`Рассылки: ${e.target.checked?'включены':'отключены'}`,'Рассылки'); saveState(); toast(e.target.checked?'Подписка подтверждена':'Рассылки отключены','ok'); };
        $('#nf-unsub-all', el).onclick = async ()=>{
          const ok = await confirmModal({ title:'Отписаться от всех рассылок?', okText:'Отписаться', danger:true, text:'Маркетинговые письма и push прекратятся. Системные уведомления продолжат работать.' });
          if (ok){ u.consent_marketing = false; logAudit('Отписка от всех рассылок','Рассылки'); saveState(); toast('Вы отписаны от всех рассылок','ok'); APP.render(); }
        };
        $$('[data-chat-mute]', el).forEach(sw=>sw.onchange=()=>toast(sw.checked?'Уведомления чата включены':'Чат в режиме «Не беспокоить»','info'));
      }
      if (sec==='security'){
        $('#sec-revoke', el).onclick = async ()=>{
          const ok = await confirmModal({ title:'Завершить все сессии?', okText:'Завершить', danger:true, text:'Все токены будут аннулированы, кроме текущей сессии.' });
          if (ok){ logAudit('Все сессии завершены','Безопасность'); toast('Другие сессии завершены','ok'); }
        };
        $('#sec-2fa', el).onclick = ()=>wipModal('Двухфакторная аутентификация');
      }
      if (sec==='about'){
        bindAboutWindow(el, u);
        const ab = $('#ab-open', el);
        if (ab) ab.onclick = ()=>openAboutWin();
      }
      if (sec==='docs'){
        /* Аккордеон документов: клик по шапке переключает класс .open.
           Обратная анимация (сворачивание) идёт через CSS transition по
           max-height — плавно в обе стороны. */
        el.querySelectorAll('.doc-acc').forEach(acc => {
          const sum = acc.querySelector('.summary');
          if (!sum) return;
          const toggle = () => {
            acc.classList.toggle('open');
          };
          sum.addEventListener('click', toggle);
          sum.addEventListener('keydown', e => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
          });
        });
                /* Раскрывающийся доступ: чекбоксы с плавной анимацией */
        el.querySelectorAll('[data-doc-access]').forEach(btn=>{
          btn.onclick = ()=>{
            const box = el.querySelector('[data-doc-roles-box="' + btn.dataset.docAccess + '"]');
            if (!box) return;
            const open = box.classList.toggle('open');
            btn.setAttribute('aria-expanded', open ? 'true' : 'false');
          };
        });
        el.querySelectorAll('[data-doc-role]').forEach(cb => cb.onchange = ()=>{
          const i = +cb.dataset.docIdx;
          const doc = S.settings.documents[i];
          if (!doc) return;
          const acc = cb.closest('.doc-acc');
          const checked = acc ? [...acc.querySelectorAll('[data-doc-role]')].filter(x=>x.checked).map(x=>x.dataset.docRole) : [];
          doc.roles = checked;
          saveState();
          /* Подпись на кнопке «Доступ: …» — всегда актуальная: вместо «все»
             показываем выбранные роли/вариант, когда они есть. */
          try {
            const btn = acc && acc.querySelector('.doc-access');
            if (btn){
              const lb = btn.querySelector('b');
              if (lb) lb.textContent = checked.length ? docRolesLabel(doc) : 'все';
            }
          } catch(e){}
          logAudit('Доступ к документу «' + doc.title + '»: ' + (checked.length ? docRolesLabel(doc) : 'все'), 'Документы');
          toast('Доступ обновлён','ok');
        });
        el.querySelectorAll('[data-edit-doc]').forEach(btn=>btn.onclick = ()=>{
          const i = +btn.dataset.editDoc;
          const doc = S.settings.documents[i];
          if (!doc) return;
          openWinModal({ narrow:true, title:'Редактировать документ', route:'docs',
            body:`<div class="stack" style="gap:12px">
              <div class="field"><label>Название</label><input class="input" id="dc-title" value="${esc(doc.title)}"></div>
              <div class="field"><label>Содержание</label><textarea class="input" id="dc-body" rows="6">${esc(doc.body)}</textarea></div>
              <div id="dc-media"></div>
              <div class="field"><label>Вложение (скриншот или видео)</label>
                <label class="file-btn" for="dc-file">${icon('clip')} <span>Прикрепить</span></label>
                <input type="file" id="dc-file" accept="image/*,video/*" hidden>
                <p class="small faint" style="margin-top:5px">Медиа подставляется в текст по токену: вставьте <span class="mono">[[m:0]]</span>, <span class="mono">[[m:1]]</span>… где нужно.</p>
              </div>
            </div>`,
            footer:`<button class="btn btn--ghost" data-x>Отмена</button><button class="btn btn--primary" data-save>Сохранить</button>`,
            onMount:(m2,c2)=>{
              const media = (doc.media||[]).slice();
              const mediaBox = m2.querySelector('#dc-media');
              const fInp = m2.querySelector('#dc-file');
              const drawMedia = ()=>{
                mediaBox.innerHTML = media.length ? `<div class="stack" style="gap:6px">${media.map((m,j)=>`
                  <div class="rp-file-row" style="gap:8px">${m.type.startsWith('video/')
                    ? `<video src="${m.src}" muted style="max-height:46px;max-width:64px;border-radius:6px">`
                    : `<img src="${m.src}" style="max-height:46px;max-width:64px;border-radius:6px;object-fit:cover">`}
                    <span class="mono small">[[m:${j}]]</span><span class="small faint">${esc(m.name)}</span>
                    <span class="spacer"></span><button class="iconbtn" title="Убрать">${icon('x','ico-sm')}</button>
                  </div>`).join('')}</div>` : '<span class="small faint">Нет вложений</span>';
                mediaBox.querySelectorAll('button').forEach((b,j)=>b.onclick=()=>{ media.splice(j,1); drawMedia(); });
              };
              drawMedia();
              if (fInp) fInp.addEventListener('change', ()=>{
                [...(fInp.files||[])].forEach(f=>{
                  if (f.size > 6*1024*1024){ toast('Медиа слишком большое (>6 МБ)','warn'); return; }
                  const fr = new FileReader();
                  fr.onload = ()=>{ media.push({ name:f.name, type:f.type, src:String(fr.result) }); drawMedia(); };
                  fr.readAsDataURL(f);
                });
                fInp.value = '';
              });
              m2.querySelector('[data-x]').onclick=c2; m2.querySelector('[data-save]').onclick=async ()=>{
              const newTitle = m2.querySelector('#dc-title').value.trim() || doc.title;
              const newBody = m2.querySelector('#dc-body').value;
              const pay = { title:newTitle, body:newBody, media: media.length ? media : undefined };
              const sameDoc = newTitle === doc.title && newBody === (doc.body || '') && JSON.stringify(media) === JSON.stringify(doc.media || []);
              if (sameDoc){ toast('Изменений нет','info'); return; }
              if (user().role === 'admin'){
                S.settings.documents[i].title = pay.title;
                S.settings.documents[i].body = pay.body;
                S.settings.documents[i].media = pay.media;
                logAudit('Документ обновлён: '+newTitle, 'Документы');
                saveState(); c2(); renderSec(); toast('Документ сохранён','ok');
                return;
              }
              /* Не-админ: спрашиваем необязательный комментарий в отдельном окне */
              const comment = await askApprovalComment('Правка документа «'+doc.title+'»');
              if (comment === null) return;
              docRequests().unshift({
                id:uid(), kind:'edit', docIndex:i, docTitle:doc.title,
                title:newTitle, body:newBody, prevTitle:doc.title, prevBody:doc.body,
                authorId:user().id, authorName:user().full_name, comment,
                created_at:Date.now(), status:'pending'
              });
              notifyAdmins(`Заявка на правку документа «${doc.title}»`,
                `${user().full_name} предлагает изменения${comment ? ' — «'+comment.slice(0,120)+'»' : ''} — требуется согласование администратора`);
              logAudit(`Заявка на правку документа: ${doc.title}`, 'Документы');
              saveState(); c2(); renderSec();
              toast('Правка отправлена администратору на согласование','ok');
            }; }
          });
        });
        /* Удаление документа: админ удаляет сразу, остальные — через заявку */
        el.querySelectorAll('[data-del-doc]').forEach(btn=>btn.onclick = async ()=>{
          const i = +btn.dataset.delDoc;
          const doc = S.settings.documents[i];
          if (!doc) return;
          if (user().role === 'admin'){
            const ok = await confirmModal({ title:`Удалить документ «${doc.title}»?`, danger:true, okText:'Удалить',
              text:'Документ исчезнет из справки. Отменить действие нельзя.' });
            if (!ok) return;
            S.settings.documents.splice(i,1);
            logAudit('Документ удалён: '+doc.title, 'Документы');
            saveState(); renderSec(); toast('Документ удалён','ok');
            return;
          }
          /* Менеджер: заявка на удаление — решает администратор */
          const delComment = await askApprovalComment('Удаление документа «'+doc.title+'»');
          if (delComment === null) return;
          docRequests().unshift({
            id:uid(), kind:'delete', docIndex:i, docTitle:doc.title,
            title:doc.title, body:'', prevTitle:doc.title, prevBody:doc.body,
            authorId:user().id, authorName:user().full_name, comment:delComment,
            created_at:Date.now(), status:'pending'
          });
          notifyAdmins(`Заявка на удаление документа «${doc.title}»`,
            `${user().full_name} предлагает удалить документ${delComment ? ' — «'+delComment.slice(0,120)+'»' : ''} — требуется согласование администратора`);
          logAudit(`Заявка на удаление документа: ${doc.title}`, 'Документы');
          saveState(); renderSec();
          toast('Заявка на удаление отправлена администратору','ok');
        });
        /* Одобрение / отклонение заявок (только админ видит кнопки) */
        el.querySelectorAll('[data-doc-approve]').forEach(btn=>btn.onclick = ()=>{
          const r = docRequests().find(x => x.id === btn.dataset.docApprove);
          if (!r || r.status !== 'pending') return;
          if (r.kind === 'delete'){
            const idx = S.settings.documents.findIndex(d => d.title === r.docTitle);
            if (idx >= 0) S.settings.documents.splice(idx,1);
          } else if (r.kind === 'create') S.settings.documents.push({ title:r.title, body:r.body });
          else {
            const target = S.settings.documents[r.docIndex];
            if (target){ target.title = r.title; target.body = r.body; }
          }
          r.status = 'approved'; r.decidedAt = Date.now(); r.decidedBy = user().full_name;
          logAudit(`Правка документа одобрена: ${r.title}`, 'Документы');
          saveState(); renderSec(); toast('Правка применена к документу','ok');
        });
        el.querySelectorAll('[data-doc-reject]').forEach(btn=>btn.onclick = ()=>{
          const r = docRequests().find(x => x.id === btn.dataset.docReject);
          if (!r || r.status !== 'pending') return;
          r.status = 'rejected'; r.decidedAt = Date.now(); r.decidedBy = user().full_name;
          logAudit(`Правка документа отклонена: ${r.title}`, 'Документы');
          saveState(); renderSec(); toast('Заявка отклонена','ok');
        });
        const docAdd = el.querySelector('#doc-add');
        if (docAdd) docAdd.onclick = ()=>{
          openWinModal({ narrow:true, title:'Новый документ', route:'docs',
            body:`<div class="stack" style="gap:12px">
              <div class="field"><label>Название</label><input class="input" id="dc-title" placeholder="Название документа"></div>
              <div class="field"><label>Содержание</label><textarea class="input" id="dc-body" rows="6" placeholder="Текст…"></textarea></div>
              <div id="dc-media"></div>
              <div class="field"><label>Вложение (скриншот или видео)</label>
                <label class="file-btn" for="dc-file">${icon('clip')} <span>Прикрепить</span></label>
                <input type="file" id="dc-file" accept="image/*,video/*" hidden>
                <p class="small faint" style="margin-top:5px">Медиа подставляется в текст по токену: вставьте <span class="mono">[[m:0]]</span>, <span class="mono">[[m:1]]</span>… где нужно.</p>
              </div>
              <div class="field"><label>Доступ</label>
                <div class="stack" style="gap:4px">${ALL_DOC_ROLES.map(r=>`<label class="check" style="display:inline-flex;align-items:center;gap:6px"><input type="checkbox" class="dc-role" value="${r.id}"><span class="box"><svg><use href="#i-check-c"/></svg></span><span class="small">${esc(r.label)}</span></label>`).join('')}</div>
                <p class="small faint" style="margin-top:6px">Ничего не выбрано — документ увидят все роли.</p>
              </div>
            </div>`,
            footer:`<button class="btn btn--ghost" data-x>Отмена</button><button class="btn btn--primary" data-save>Добавить</button>`,
            onMount:(m2,c2)=>{
              const media = [];
              const mediaBox = m2.querySelector('#dc-media');
              const fInp = m2.querySelector('#dc-file');
              const drawMedia = ()=>{
                mediaBox.innerHTML = media.length ? `<div class="stack" style="gap:6px">${media.map((m,j)=>`
                  <div class="rp-file-row" style="gap:8px">${m.type.startsWith('video/')
                    ? `<video src="${m.src}" muted style="max-height:46px;max-width:64px;border-radius:6px">`
                    : `<img src="${m.src}" style="max-height:46px;max-width:64px;border-radius:6px;object-fit:cover">`}
                    <span class="mono small">[[m:${j}]]</span><span class="small faint">${esc(m.name)}</span>
                    <span class="spacer"></span><button class="iconbtn" title="Убрать">${icon('x','ico-sm')}</button>
                  </div>`).join('')}</div>` : '<span class="small faint">Нет вложений</span>';
                mediaBox.querySelectorAll('button').forEach((b,j)=>b.onclick=()=>{ media.splice(j,1); drawMedia(); });
              };
              drawMedia();
              if (fInp) fInp.addEventListener('change', ()=>{
                [...(fInp.files||[])].forEach(f=>{
                  if (f.size > 6*1024*1024){ toast('Медиа слишком большое (>6 МБ)','warn'); return; }
                  const fr = new FileReader();
                  fr.onload = ()=>{ media.push({ name:f.name, type:f.type, src:String(fr.result) }); drawMedia(); };
                  fr.readAsDataURL(f);
                });
                fInp.value = '';
              });
              m2.querySelector('[data-x]').onclick=c2; m2.querySelector('[data-save]').onclick=async ()=>{
              const t = m2.querySelector('#dc-title').value.trim();
              const body = m2.querySelector('#dc-body').value;
              const roles = [...m2.querySelectorAll('.dc-role')].filter(x=>x.checked).map(x=>x.value);
              if (!t){ toast('Введите название','warn'); return; }
              if (user().role === 'admin'){
                S.settings.documents.push({ title:t, body, media: media.length ? media : undefined, roles: roles.length ? roles : undefined });
                logAudit('Документ добавлен: '+t + (roles.length ? ' (доступ: '+roles.join(', ')+')' : ' (все)'), 'Документы');
                saveState(); c2(); renderSec(); toast('Документ добавлен','ok');
                return;
              }
              const comment = await askApprovalComment('Новый документ «'+t+'»');
              if (comment === null) return;
              docRequests().unshift({
                id:uid(), kind:'create', docTitle:t,
                title:t, body, roles: roles.length ? roles : undefined, prevTitle:'', prevBody:'',
                authorId:user().id, authorName:user().full_name, comment,
                created_at:Date.now(), status:'pending'
              });
              notifyAdmins(`Заявка на новый документ «${t}»`,
                `${user().full_name} предлагает добавить документ${comment ? ' — «'+comment.slice(0,120)+'»' : ''} — требуется согласование администратора`);
              logAudit(`Заявка на новый документ: ${t}`, 'Документы');
              saveState(); c2(); renderSec();
              toast('Документ отправлен администратору на согласование','ok');
            }; }
          });
        };
      }
      if (sec==='data'){
        const mres = el.querySelector('#dt-menu-reset');
        if (mres) mres.onclick = () => {
          NAV = JSON.parse(JSON.stringify(NAV_DEFAULT));
          window.NAV = NAV;
          delete prefsFor().navCustom; delete prefsFor().navCustomOrder;
          saveState(); toast('Меню сброшено к заводским настройкам','ok'); APP.render();
        };

        const bkBtn = el.querySelector('#dt-backup');
        if (bkBtn) bkBtn.onclick = ()=>{
          const meta = Migrate.createBackup('manual');
          if (!meta || meta.error){ toast((meta && meta.error) || 'Не удалось создать бекап','err'); return; }
          saveState();
          logAudit('Создан ручной бекап: ' + meta.name, 'Бекап');
          toast('Бекап создан','ok');
          renderSec();
        };

        el.querySelectorAll('[data-team-edit]').forEach(b=>b.onclick=()=>{
          const t = (S.teams || []).find(x=>x.id === b.dataset.teamEdit);
          if (t) openTeamForm(t);
        });
        el.querySelectorAll('[data-team-del]').forEach(b=>b.onclick=async()=>{
          const t = (S.teams || []).find(x=>x.id === b.dataset.teamDel);
          if (!t) return;
          const ok = await confirmModal({ title:`Удалить команду «${t.name}»?`, text:'Профили останутся, но выйдут из команды.', okText:'Удалить', danger:true });
          if (!ok) return;
          S.teams = (S.teams || []).filter(x=>x.id !== t.id);
          logAudit('Удалена команда: ' + t.name, 'Команды');
          saveState(); renderSec(); toast('Команда удалена','ok');
        });
        const teamAdd = el.querySelector('#team-add');
        if (teamAdd) teamAdd.onclick = ()=>openTeamForm(null);

        const expFull = el.querySelector('#mig-export-full');
        if (expFull) expFull.onclick = ()=>{
          const stamp = new Date().toISOString().slice(0,10);
          migDownload(`aw-migration-full-${stamp}.json`, Migrate.snapshot('full'));
          logAudit('Экспорт полного пакета миграции','Миграция');
          toast('Полный пакет скачан','ok');
        };
        const expProf = el.querySelector('#mig-export-profiles');
        if (expProf) expProf.onclick = ()=>{
          const stamp = new Date().toISOString().slice(0,10);
          migDownload(`aw-migration-profiles-${stamp}.json`, Migrate.snapshot('profiles'));
          logAudit('Экспорт профилей и настроек','Миграция');
          toast('Пакет профилей скачан','ok');
        };
        const impBtn = el.querySelector('#mig-import');
        const impFile = el.querySelector('#mig-file');
        if (impBtn && impFile){
          impBtn.onclick = ()=>impFile.click();
          impFile.onchange = async ()=>{
            const f = impFile.files && impFile.files[0];
            if (!f) return;
            try {
              const pack = JSON.parse(await f.text());
              openMigPreview(pack, f.name);
            } catch(err){
              toast('Не удалось прочитать JSON-пакет','err');
            }
            impFile.value = '';
          };
        }
        el.querySelectorAll('[data-bk-dl]').forEach(b=>b.onclick=()=>{
          const pack = Migrate.readBackup(b.dataset.bkDl);
          if (!pack){ toast('Файл бекапа не найден','err'); return; }
          const meta = (S.backups || []).find(x=>x.id === b.dataset.bkDl);
          const name = (meta ? meta.name : 'backup').replace(/\.json$/i,'');
          migDownload(name + '-payload.json', {
            format:'audiowizard-migration', formatVersion:1, schema:pack.schema || SCHEMA_VERSION,
            scope:'full', exported_at:new Date().toISOString(), payload:pack.payload
          });
          toast('Бекап скачан','ok');
        });
        el.querySelectorAll('[data-bk-restore]').forEach(b=>b.onclick=async()=>{
          const id = b.dataset.bkRestore;
          const meta = (S.backups || []).find(x=>x.id === id);
          const ok = await confirmModal({ title:'Восстановить бекап?', text:`${meta ? esc(meta.name) + ' от ' + fmtDT(meta.t) : 'Выбранный снимок'}. Текущие данные будут заменены, перед восстановлением создаётся новый снимок.`, okText:'Восстановить', danger:true });
          if (!ok) return;
          Migrate.createBackup('auto','before-restore-' + new Date().toISOString().slice(0,16).replace(/[T:]/g,'-') + '.json');
          const r = Migrate.restoreBackup(id);
          if (r.error){ toast(r.error,'err'); return; }
          toast('Бекап восстановлен — перезагружаем','ok');
          setTimeout(()=>location.reload(), 650);
        });

        const resetBtn = el.querySelector('#dt-reset');
        if (resetBtn) resetBtn.onclick = async ()=>{
          const ok = await confirmModal({ title:'Сбросить данные?', okText:'Сбросить', danger:true, text:'Будет создан полный бекап, затем данные вернутся к исходным.' });
          if (!ok) return;
          const pre = Migrate.createBackup('auto','pre-reset-' + Date.now() + '.json');
          if (pre && pre.error){ toast(pre.error,'err'); return; }
          const backups = S.backups;
          localStorage.removeItem(LS_KEY);
          S = seedState();
          S.backups = backups;
          saveState();
          toast('Данные сброшены, бекап сохранён','ok');
          setTimeout(()=>location.reload(), 600);
        };
      }
    }
  }

  /* ---------- Страницы ошибок ---------- */
  function errView(root, code){
    const texts = {
      '404': ['Страница не найдена','Такой страницы нет — возможно, её перенесли или ссылка устарела.'],
      '403': ['Доступ запрещён','У вашей роли нет прав на этот раздел. Обратитесь к администратору.'],
      '500': ['Что-то сломалось, но мы уже чиним','Критическая ошибка зафиксирована: инцидент #ERR-4821. Менеджеры получили уведомление.'],
      'ddos': ['Проверка активности','Обнаружена чрезмерная частота запросов. Подтвердите, что вы человек — проверка завершится автоматически.']
    };
    const [t, d] = texts[code] || texts['404'];
    root.innerHTML = `<div class="err-page">
      <div class="err-mascot mascot-art" aria-hidden="true">${MASCOT_ROBOT_ERROR_SVG}</div>
      <div class="err-code">${code==='ddos'?'DDoS':esc(code)}</div>
      <h2>${t}</h2><p>${d}</p>
      ${code==='ddos'?`<div class="progress" style="max-width:260px;margin-top:10px"><span id="ddos-bar" style="width:0%"></span></div><span class="small faint" id="ddos-cnt">3</span>`:''}
      <div class="row" style="margin-top:16px">
        <button class="btn btn--primary" onclick="location.hash='#/dash'">${icon('home')} На главную</button>
        ${code==='404'?`<button class="btn btn--ghost" onclick="APP.openPalette&&openPalette()">${icon('search')} Поиск</button>`:''}
      </div></div>`;
    if (code==='ddos'){
      let n = 3;
      const bar = $('#ddos-bar', root), cnt = $('#ddos-cnt', root);
      const iv = setInterval(()=>{
        n -= 0.1; bar.style.width = ((3-n)/3*100)+'%';
        if (n<=0){ clearInterval(iv); cnt.textContent = 'проверка пройдена ✓'; setTimeout(()=>go('dash'), 700); }
        else cnt.textContent = Math.ceil(n);
      }, 100);
    }
  }

  /* ---------- Документы (для футера) ---------- */
  function docsView(root){ settingsView(root, 'docs'); }

  /* ---------- PWA: регистрация, обновления, офлайн ---------- */
  let swReg = null;
  /* Запрет правого клика мыши глобально — разрешён только в зонах собственных контекстных меню */
document.addEventListener('contextmenu', e => {
  if (e.target.closest('.side__nav')) return; /* меню: своё контекстное меню (в любом состоянии) */
  if (e.target.closest('[data-ctx="order"]') || e.target.closest('.kanban') || e.target.closest('.tbl-wrap')) return;
  e.preventDefault();
  return false;
});
/* Долгое нажатие на тач-экране = правый клик: интерфейс слушает contextmenu,
   и на телефоне без этого меню было недоступно. Гасим последующий click,
   иначе меню открывается и сразу закрывается. */
function initLongPress(){
  if (window.__longPressReady) return;
  window.__longPressReady = true;
  let timer = null, start = null, fired = false;
  const cancel = ()=>{ clearTimeout(timer); timer = null; start = null; };
  document.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch') return;
    if (e.target.closest('input,textarea,select,[contenteditable],.cap-editor,.modal-mask,.cap-rec-bar,.cap-tools')) return;
    /* Нажатие должно попасть в интерфейс, а не в уведомление/тост поверх него. */
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    if (!hit || hit.closest('.toast,.toasts,.cookie-bar,.tour-card,.cap-privacy-pill')) return;
    start = { x:e.clientX, y:e.clientY, target: hit };
    fired = false;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!start) return;
      fired = true;
      const ev = new MouseEvent('contextmenu', { bubbles:true, cancelable:true, clientX:start.x, clientY:start.y });
      start.target.dispatchEvent(ev);
      try { navigator.vibrate && navigator.vibrate(12); } catch(e){}
    }, 480);
  }, true);
  document.addEventListener('pointermove', e => {
    if (!start) return;
    if (Math.abs(e.clientX - start.x) > 8 || Math.abs(e.clientY - start.y) > 8) cancel();
  }, true);
  document.addEventListener('pointerup', () => cancel(), true);
  document.addEventListener('pointercancel', () => cancel(), true);
  /* Событие-контекст-меню уже отрисовано — глушим парный тап. */
  document.addEventListener('click', e => {
    if (!fired) return;
    fired = false;
    e.preventDefault(); e.stopPropagation();
  }, true);
}
function initPWA(){
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('sw.js').then(reg=>{
      swReg = reg;
      reg.addEventListener('updatefound', ()=>{
        const nw = reg.installing;
        nw && nw.addEventListener('statechange', ()=>{ if (nw.state==='installed' && navigator.serviceWorker.controller) notifyUpdate(); });
      });
    }).catch(()=>{ /* file:// — SW недоступен, приложение работает локально */ });
  }
  function notifyUpdate(){
    toast('Новая версия загружена. Установить сейчас?', 'info', 'Доступно обновление', {
      action: {
        label:'Обновить', icon:'refresh',
        onClick:()=>{
          try { swReg && swReg.waiting && swReg.waiting.postMessage({type:'SKIP_WAITING'}); } catch(e){}
          setTimeout(()=>location.reload(), 300);
        }
      }
    });
  }
  async function checkUpdates(manual){
    if (!location.protocol.startsWith('http')){ if (manual) toast('Проверка обновлений доступна при запуске по http(s); при локальном файле приложение всегда актуально', 'info'); return; }
    try{
      const res = await fetch('version.json', { cache:'no-store' });
      const data = await res.json();
      /* Источник истины — S.product (настраивается админом); version.json отражает его.
         Если файл впереди (развёртывание новой версии) — предлагаем обновление. */
      const appV = (S.product && S.product.version) || '0.1-prototype';
      const serverV = data.version || appV;
      if (manual) toast(`Приложение актуально: ${serverV}`, 'info', 'Проверка обновлений');
      const known = localStorage.getItem('aw_seen_ver');
      if (known && known !== serverV) notifyUpdate();
      localStorage.setItem('aw_seen_ver', serverV);
    }catch(e){ if (manual) toast('Не удалось проверить обновления (нет сервера в демо-режиме)','warn'); }
  }

  /* ---------- Обновление сборки ----------
     Вкладка может остаться открытой со старым кодом (SPA + service worker),
     поэтому сверяем именно номер сборки: version.json читаем в обход кеша.
     Без этого после выкладки новой сборки пользователь видел прежнее поведение
     и справедливо считал, что ничего не исправлено. */
  async function checkBuild(){
    if (!location.protocol.startsWith('http')) return;
    try{
      const res = await fetch('version.json?_=' + Date.now(), { cache:'no-store' });
      const d = await res.json();
      const srv = Number(d && d.build || 0);
      const cur = Number(window.__BUILD_NUM__ || 0);
      if (!srv || !cur || srv <= cur) return;
      if (window.__buildNotified === srv) return;
      window.__buildNotified = srv;
      toast(`Открыта сборка ${cur}, на сервере уже ${srv}. Обновите страницу, чтобы увидеть изменения.`,
        'info', 'Доступно обновление', { action:{ label:'Обновить', icon:'refresh', onClick: hardReload } });
    }catch(e){}
  }
  async function hardReload(){
    try{
      if ('serviceWorker' in navigator){
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.unregister()));
      }
      if (window.caches){
        const ks = await caches.keys();
        await Promise.all(ks.filter(k => k.startsWith('aw-')).map(k => caches.delete(k)));
      }
    }catch(e){}
    location.reload();
  }
  window.__checkBuild = checkBuild;

  /* ---------- Горячие клавиши ---------- */
  /* На телефоне клавиатурных сокращений нет — подсказки о них не показываем. */
  function isNarrowUI(){ return !!(window.matchMedia && window.matchMedia('(max-width:960px)').matches); }
  /* "ctrl+shift+f" → "Ctrl Shift F" (для подсказок) */
  function fmtKeys(combo){
    if (!combo) return '';
    return String(combo).split('+').filter(Boolean).map(p => p === 'space' ? 'SPACE' : p.toUpperCase()).join(' ');
  }
  /* Совпадение события с комбинацией вида "ctrl+shift+f".
     Ctrl и Meta (Cmd) считаются эквивалентными модификаторами. */
  function keyMatch(e, combo){
    if (!combo) return false;
    const parts = String(combo).toLowerCase().split('+').filter(Boolean);
    const key = parts.pop();
    const needC = parts.includes('ctrl'), needS = parts.includes('shift'),
          needA = parts.includes('alt'), needM = parts.includes('meta');
    /* Ctrl ⇄ Cmd: либо совпадает явно, либо любая из них при запросе ctrl */
    const hasPrimary = e.ctrlKey || e.metaKey;
    const wantPrimary = needC || needM;
    if (wantPrimary !== hasPrimary) return false;
    if (needS !== e.shiftKey) return false;
    if (needA !== e.altKey) return false;
    if (!needC && !needM && (e.ctrlKey || e.metaKey)) return false;
    let k = e.key.toLowerCase();
    if (k === ' ') k = 'space';
    return k === key;
  }
  const KEY_ACTIONS = {
    search: () => { if (user()){
      /* По ТЗ: вызов поиска по хоткею плавно проявляет плашки даже после
         полного раствора и сбрасывает эффект (точка отсчёта — новая позиция). */
      try { if (typeof window.__pillsReset === 'function') window.__pillsReset(); } catch(e){}
      /* В полноэкранном режиме (шапка скрыта) — палетка команд с размытым фоном. */
      if (document.body.classList.contains('zen')){ openPalette(); return; }
      const i = document.getElementById('head-search-input');
      /* Фокус после кадра, чтобы плашки успели плавно проявиться */
      setTimeout(() => { const el = document.getElementById('head-search-input'); if (el) el.focus(); }, 40);
      if (i) i.focus();
    } },
    newOrder: () => { if (user() && ['admin','top_manager','manager','client'].includes(user().role)){ if (typeof CRM !== 'undefined' && CRM.openOrderForm) CRM.openOrderForm(); } },
    settings: () => { if (user()) go('settings'); },
    theme: () => { if (user()) cycleTheme(); },
    zen: () => { if (user()) toggleZen(); }
  };
  function initKeys(){
    document.addEventListener('keydown', e=>{
      if (e.key==='Escape'){ closeDropdown(); closePalette(); return; }
      /* Резервный шорткат «/»: на macOS Cmd+K часто перехватывает браузер
         (поиск в адресной строке), поэтому нужен путь без модификаторов. */
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey){
        const t = e.target;
        const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
        if (!typing && user()){ e.preventDefault(); KEY_ACTIONS.search(); return; }
      }
      for (const id of Object.keys(KEY_ACTIONS)){
        if (keyMatch(e, S.keys && S.keys[id])){
          e.preventDefault();
          KEY_ACTIONS[id]();
          return;
        }
      }
    });
  }
  function cycleTheme(silent){
    const u = user(); if (!u) return;
    /* Тёмная ↔ светлая. Если новая тема совпадает с системной —
       неявно возвращаем режим «системная» (следует за ОС). */
    const sys = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    const cur = (u.mode || 'system') === 'system' ? sys : u.mode;
    const next = cur === 'dark' ? 'light' : 'dark';
    u.mode = (next === sys) ? 'system' : next;
    saveState(); applyTheme(u.mode, u.accent);
    if (!silent) toast(`Тема: ${MODE_LABEL[effMode(u)]}`, 'info');
    if (!silent) render();
  }

  /* Пересоздать фоны после смены темы/акцента */
  function refreshBgThemes(){
    /* Обновляем градиент-перелив на существующем слое, НЕ пересоздавая его:
       innerHTML='' убирал узор на кадр и давал мигание при смене акцента. */
    try { applyAppBg(); } catch(e){}
    document.querySelectorAll('.chat-main').forEach(cm => {
      try { applyChatBg(cm); } catch(e){}
    });
  }
  /* Фон приложения: оригинальный SVG-паттерн Telegram (pattern-20), нейтральный серый
   с «переливом» сверху вниз (градиент в самом SVG); согласуется с акцентом темы. */
  function applyAppBg(){
    document.body.className = document.body.className.replace(/app-bg--\S+/g, '').trim();
    document.body.style.backgroundImage = '';
    document.body.style.backgroundSize = '';
    document.body.style.backgroundPosition = '';
    document.body.style.backgroundBlendMode = '';
    document.body.style.backgroundColor = '';
    document.body.classList.add('app-bg--none');
    const cur = appBgCur() === 'doodle' ? 'doodle' : 'none';
    const layer = document.getElementById('bg-doodles');
    if (cur === 'none'){
      const gone = layer && layer.querySelector('.dd--full');
      if (gone){
        /* плавно гасим, чтобы переключение было видно, и убираем только после */
        gone.style.opacity = '0';
        setTimeout(()=>{ if (appBgCur() === 'none') layer.innerHTML = ''; }, 320);
      } else if (layer) layer.innerHTML = '';
      return;
    }
    document.body.classList.remove('app-bg--none');
    document.body.classList.add('app-bg--doodle');
    if (!layer) return;
    const a = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#8f78b0';
    /* Сырой паттерн кэшируем один раз; при смене темы пересобираем только цвета.
       ОДИН тонкий слой линий. Перелив задаётся ГРАДИЕНТОМ В САМОМ stroke (url(#g)) —
       переливаются линии, а не фон: пустоты между ними остаются нейтральными. */
    const t = document.documentElement.dataset.theme || '';
    const isLight = t.includes('light');
    const mk = (a, b, c, d, e) => {
      const idx = t.includes('red') ? 0 : t.includes('green') ? 1 : t.includes('blue') ? 2 : t.includes('mono') ? 3 : 4;
      return { c1: a[idx], c2: b[idx], c3: c[idx], c4: d[idx], c5: e[idx] };
    };
    /* Палитра: верх-лево тёплый, середина голубая, низ-право холодная бирюза. */
    /* Светлая тема: те же переходы, но приглушённо-тёмные стопы — иначе
       пастель на светлом фоне даёт нулевой контраст (линии сливались с фоном). */
    const P = isLight ? mk(
      //        red              green            blue             mono             violet
      ['#f2d9d3', '#e0efdf', '#dfe8f6', '#ececec', '#e9def5'],   // c1 верх: мягкий тон акцента
      ['#d9b0a4', '#b8d4bd', '#b6c9e6', '#cbcbcb', '#cdb6e8'],   // c2: плотнее — верх читается
      ['#c07b70', '#7fb08c', '#7f97c4', '#9a948c', '#9a7fc4'],   // c3: середина
      ['#3f8c80', '#a85590', '#b07a35', '#8d8175', '#8d9f3f'],   // c4: уходим в антагонист
      ['#2e7d74', '#8f3a72', '#9a6530', '#6b6157', '#6f8a2a']    // c5 низ-право: антагонист, средний тон
    ) : mk(
      //        red              green            blue             mono             violet
      ['#3a2027', '#1e3329', '#1b2a3f', '#2b2b2b', '#2e2344'],   // c1 верх: приглушённый акцент
      ['#a35a6e', '#4fa37f', '#4f7fbf', '#7d7d7d', '#8a6cc7'],   // c2: светлее — верх не тонет в фоне
      ['#a83f52', '#37916f', '#3f6fb0', '#7a7268', '#6d55a0'],   // c3: середина
      ['#17b3a6', '#c93fa8', '#e0872b', '#d8cbb8', '#9ac23a'],   // c4: уходим в антагонист
      ['#00e8d8', '#ff4fd0', '#ffab2e', '#fff3e0', '#d4f24a']    // c5 низ-право: антагонист, максимум
    );
    const C1 = P.c1, C2 = P.c2, C3 = P.c3, C4 = P.c4, C5 = P.c5;
    /* Перелив: два мягких цветовых пятна (тёплое сверху-слева, холодное снизу-справа)
       поверх диагонального градиента — цвет «гуляет» по кадру, а не просто темнеет. */
    /* Тёмная тема: затухание сверху не нужно — светлый текст на тёмном фоне
       держит контраст и без него, поэтому узор идёт ровно от верха.
       Светлая тема: мягкий верх остаётся, иначе тёмные линии спорят с текстом. */
    const grad = isLight
      ? `radial-gradient(120% 85% at 2% 0%, ${C2} 0%, transparent 30%),` +
        `radial-gradient(145% 125% at 100% 100%, ${C5} 10%, transparent 62%),` +
        `linear-gradient(125deg, ${C1} 0%, ${C2} 26%, ${C3} 52%, ${C4} 78%, ${C5} 100%)`
      : `radial-gradient(145% 125% at 100% 100%, ${C5} 10%, transparent 62%),` +
        `linear-gradient(125deg, ${C2} 0%, ${C3} 44%, ${C4} 74%, ${C5} 100%)`;
    /* Один URL на все места (preload, маски CSS и слой): версия в query
       делала из той же картинки второй сетевой запрос — браузер видел
       другой ключ кэша. Свежесть узора обеспечивает service worker:
       PRECACHE обновляется вместе со сборкой. */
    const maskUrl = 'url("bg/pattern-ai.svg?v=1502")';
    const cacheKey = cur + '|' + t + '|bg11';
    /* Единая отрисовка: маску ставим ВСЕГДА. После перерисовки разметки
       (#bg-doodles пересоздаётся при навигации) слой терял маску и узор «отваливался». */
    const paint = (bg, mask) => {
      let el = null;
      for (const ch of layer.children){ if (/dd--full/.test(ch.className)) { el = ch; break; } }
      let fresh = false;
      if (!el){
        layer.innerHTML = '';
        el = document.createElement('span');
        el.className = 'dd--full';
        layer.appendChild(el);
        fresh = true;
      }
      el.style.backgroundImage = bg;
      el.style.backgroundSize = '100% 100%';
      /* Ровный узор по всему экрану: затухание к центру нужно только заставке. */
      el.style.webkitMaskImage = mask;
      el.style.maskImage = mask;
      /* Фиксированный тайл (холст 1600×3200 → 1:2): масштаб не зависит от высоты экрана */
      el.style.webkitMaskSize = '440px 880px';
      el.style.maskSize = '440px 880px';
      el.style.webkitMaskRepeat = 'repeat';
      el.style.maskRepeat = 'repeat';
      el.style.webkitMaskPosition = 'top left';
      el.style.maskPosition = 'top left';
      if (fresh){ el.style.opacity = '0'; requestAnimationFrame(()=>{ el.style.opacity = ''; }); }
      else el.style.opacity = '';
      /* маска по АЛЬФЕ, а не по яркости: иначе светлота линий зависит от цвета SVG
         и в светлой теме узор почти исчезает */
      el.style.maskMode = 'alpha';
      el.style.webkitMaskMode = 'alpha';
      layer.querySelectorAll('.dd--alt, .dd--glow').forEach(x => x.remove());
      document.body.style.setProperty('--dd-svg', mask);
      document.body.style.setProperty('--dd-mask', mask);
      /* Тот же градиент отдаём окнам: они переиспользуют холст, не перерисовывая его. */
      document.body.style.setProperty('--dd-grad', bg);
    };
    if (applyAppBg._bgCache && applyAppBg._bgCache.key === cacheKey){
      paint(applyAppBg._bgCache.bg, applyAppBg._bgCache.mask);
      return;
    }
    applyAppBg._bgCache = { key: cacheKey, bg: grad, mask: maskUrl };
    paint(grad, maskUrl);
  }
  /* Красивая заглушка-скелетон ПО ТРЕБОВАНИЮ (для тяжёлых/асинхронных мест).
     Показывает прозрачный слой с плашками поверх скрытого контента; по истечении
     времени (или по вызову cancel) снимает её. Контент скрывается visibility,
     поэтому сквозь заглушку видны настоящие дудлы фона. */
  function showSkeleton(mainEl, ms = SKELETON_MS){
    const m = mainEl || document.getElementById('main');
    if (!m) return { cancel:()=>{} };
    const sk = document.createElement('div'); sk.className = 'view-sk';
    sk.innerHTML = '<i style="width:36%"></i><i></i><i></i><i></i><i></i><i></i>';
    m.classList.add('view-sk--on');
    m.appendChild(sk);
    let done = false;
    const cancel = () => {
      if (done) return; done = true;
      clearTimeout(timer);
      sk.remove(); m.classList.remove('view-sk--on');
    };
    const timer = setTimeout(cancel, ms);
    return { cancel, el: sk };
  }
  window.showSkeleton = showSkeleton; /* доступно из любого кода (окна, асинхронные операции) */

  const NAV_VIEWS = {
    dash: r => dashView(r), orders: r => CRM.ordersView(r), clients: r => CRM.peopleView(r, 'client'),
    executors: r => CRM.peopleView(r, 'executor'), projects: r => CRM.projectsView(r), chats: r => chatsView(r),
    tickets: r => ticketsView(r), ideas: r => ideasView(r), kanban: r => CRM.kanbanView(r), tools: r => CRM.toolsView(r),
'ai-transcribe': r => AI.transcribeView(r), 'ai-texts': r => AI.textsView(r), 'ai-translate': r => AI.translateView(r),
    'multitool': r => AI.multiToolDemoView(r),
    niches: r => nichesView(r), audit: r => auditView(r), settings: r => settingsView(r, route.param), docs: r => docsView(r)
  };
  window.NAV_VIEWS = NAV_VIEWS; /* доступно для windows.js */
  /* Маршруты вне меню (футер/служебные), доступные ролям напрямую. */
  const EXTRA_ROUTES = { docs: ['admin','top_manager','manager','executor','client'], multitool: ['admin','top_manager','manager','executor','client'] };

  /* Доступ по роли: маршрут должен быть разрешён в NAV (или в EXTRA_ROUTES).
     Раньше «Ниши и специализации» и «Журнал аудита» были скрыты из меню,
     но открывались по прямой ссылке #/audit и #/niches. */
  /* Маршрут существует в приложении (неважно, доступен ли роли): нужно,
     чтобы неизвестный адрес показывал 404, а не «403 Доступ запрещён». */
  function isKnownRoute(name){
    if (!name) return false;
    if (name === 'err') return true;
    return !!(NAV_VIEWS[name] || EXTRA_ROUTES[name] ||
      NAV_DEFAULT.some(s => s.items.some(i => i.route === name)));
  }
  function canOpenRoute(name, role){
    if (name === 'err') return true;
    if (NAV_DEFAULT.some(s => s.items.some(i => i.route === name && i.roles.includes(role)))) return true;
    return !!(EXTRA_ROUTES[name] && EXTRA_ROUTES[name].includes(role));
  }

  let __autoTickAt = 0;
  function payoutAutoTick(){
    const t = Date.now();
    if (t - __autoTickAt < 60000) return;
    __autoTickAt = t;
    try {
      const r = Finance.autoTick(t);
      /* Банк-выплата по расписанию меняет балансы — обновляем открытые
         карточки, чтобы они не показывали сумму до выплаты. */
      if (r && r.ok && r.byUser && typeof CRM !== 'undefined' && CRM.refreshMoneyUsers){
        CRM.refreshMoneyUsers(Object.keys(r.byUser));
      }
    } catch(e){}
  }

  function render(){
    const u = user();
    if (u) payoutAutoTick();
    if (!u){
      const tok = parseToken();
      if (tok){
        renderJoin(inviteById(tok) || { token:tok, role:'client', limit:0, used:0, revoked:true });
        return;
      }
      const rc = parseRef();
      if (rc){
        const referrer = userByRefCode(rc);
        if (referrer) renderJoin({ refCode: rc, referrerId: referrer.id, role: refConfig().role || 'client', limit:0, used:0 });
        else renderJoin({ token:'', role:'client', limit:0, used:0, revoked:true });
        return;
      }
      renderLogin(); return;
    }
    /* Окно текущего раздела ещё закрывается. Сначала даём ему доиграть
       анимацию и погаснуть точке в меню, и только потом перерисовываем
       раздел: render() заменяет меню и обрывает гашение. */
    if (window.Windows && Windows.isClosing && Windows.isClosing(route.name) && !Windows.hasWindow(route.name)){
      clearTimeout(render._afterClose);
      render._afterClose = setTimeout(()=>{ render._afterClose = null; render(); }, 400);
      return;
    }
    if (render._afterClose){ clearTimeout(render._afterClose); render._afterClose = null; }
    const main = document.createElement('div');
    const name = route.name;
    const viewFn = NAV_VIEWS[name];
    if (name === 'err') errView(main, route.param || '404');
    else if (!isKnownRoute(name)) errView(main, '404');
    else if (!canOpenRoute(name, u.role)) errView(main, '403');
    else if (viewFn) viewFn(main);
    else errView(main, '404');
    /* Beta-режим: значок рядом с названием раздела */
    try {
      if (isBetaRoute(name)){
        const h2 = main.querySelector('.page-head h2');
        if (h2 && !h2.querySelector('.beta-badge')){
          h2.insertAdjacentHTML('beforeend', ' <span class="beta-badge">Beta</span>');
        }
      }
    } catch(e){}
    renderShell(main);
    /* Слой дудлов живёт вне #app — заполняем его один раз на рендер */
    applyAppBg();
  }

  /* ---------- Старт ---------- */
  /* История обновлений: свежая запись отражает актуальную версию приложения */
  function syncChangelogProduct(){
    const p = S.product || {};
    if (!p.version) return;
    S.changelog = S.changelog || [];
    /* Демо-записи старых бета-версий приводим к версии прототипа */
    S.changelog.forEach(v => { if (v.demo && /^0\.9\./.test(v.version)) v.version = '0.1-prototype'; });
    /* Системная запись «Прототип» (v0) — всегда на месте, независимо от демо/удалений */
    if (!S.changelog.some(v => v.id === 'v0')){
      S.changelog.push({ id:'v0', version:'0.1-prototype', title:'Прототип Audiowizard Workspace',
        content:'Первая версия приложения', created_at: Date.now()-3600000*24*20, is_published:true });
    }
    const cur = S.changelog[0];
    /* Если текущая версия продукта = версия записи-прототипа (v0) — не дублируем:
       патчноут про прототип остаётся единственной записью. */
    const isProtoCurrent = p.version === '0.1-prototype';
    if (isProtoCurrent){
      S.changelog = S.changelog.filter(v => v.id !== 'cur');
      return;
    }
    if (cur && cur.version === p.version && cur.title === (p.notes && p.notes.length ? p.notes[0] : '')) return;
    S.changelog.unshift({
      id:'cur', version: p.version, title: (p.notes && p.notes.length ? p.notes[0] : 'Текущая версия'),
      content: (p.notes || []).join('\n') || 'Актуальная сборка приложения.',
      created_at: Date.now(), is_published:true
    });
  }
  const BUILD_NUM = (() => { const m = (typeof VER !== 'undefined' ? VER : '').match(/(\d+)$/); return m ? +m[1] : (window.__BUILD_NUM__ || 1); })();
  /* ---------- «Думающие» клиенты: напоминания и удаление по сроку ---------- */
  function thinkingOwner(c){
    const mid = c.ext && c.ext.managerId;
    const m = mid ? S.users.find(x=>x.id===mid) : null;
    return m || S.users.find(x=>x.role==='admin') || null;
  }
  /* Колокольчик в плашке: живое обновление счётчика и «звон» при новом
     уведомлении текущего пользователя — без перерисовки всего шелла. */
  function refreshBellCount(){
    try{
      const ico = document.querySelector('#btn-bell .bell-ico');
      if (!ico) return;
      const n = (typeof unreadTotal === 'function') ? unreadTotal() : 0;
      let cnt = ico.querySelector('.bell-cnt');
      if (n <= 0){ if (cnt) cnt.remove(); return; }
      if (!cnt){ cnt = document.createElement('span'); cnt.className = 'bell-cnt'; ico.appendChild(cnt); }
      cnt.textContent = n > 99 ? '99+' : String(n);
    }catch(e){}
  }
  function ringBell(){
    try{
      const ico = document.querySelector('#btn-bell .bell-ico');
      if (!ico) return;
      ico.classList.remove('bell-ring');
      void ico.offsetWidth;
      ico.classList.add('bell-ring');
      clearTimeout(ico.__ringT);
      ico.__ringT = setTimeout(()=>{ ico.classList.remove('bell-ring'); }, 900);
    }catch(e){}
  }
  function pushNotifTo(owner, title, text, iconName, meta){
    S.notifs = S.notifs || [];
    const n = { id:uid(), icon:iconName||'i-clients', title, text, t:Date.now(), read:{}, owner_id: owner?owner.id:null };
    if (meta) Object.assign(n, meta);
    S.notifs.unshift(n);
    const meU = (typeof me === 'function') ? me() : null;
    if (!owner || (meU && owner.id === meU.id)){
      /* В реальном времени: обновляем счётчик, «звоним» колокольчиком,
         показываем тост и плавно возвращаем верхние плашки, если их
         растворил скролл. */
      refreshBellCount();
      ringBell();
      try{
        if (text && title) toast(text, 'info', title);
        else toast(title || text || 'Новое уведомление', 'info');
      }catch(e){}
      try{ if (typeof window.__pillsReset === 'function') window.__pillsReset(); }catch(e){}
    }
    try{ saveState(); }catch(e){}
  }
  /* Публичный хелпер: другие модули (CRM, чаты) шлют уведомления с живым
     отображением — тост, «звон» колокольчика и возврат плашек. */
  window.pushNotifTo = pushNotifTo;
  function runThinkingSweep(){
    const now = Date.now(), DAY = 86400000;
    let changed = false;
    const list = (S.users||[]).filter(x=>x.role==='client' && x.ext && x.ext.thinking && x.ext.thinking.deleteAt);
    list.forEach(c=>{
      const th = c.ext.thinking;
      const owner = thinkingOwner(c);
      if (now >= th.deleteAt){
        const nm = c.full_name;
        /* Данные клиента стираются: профиль, привязки заказов, авторство сообщений */
        S.users = S.users.filter(x=>x.id!==c.id);
        (S.orders||[]).forEach(o=>{ if (o.client_id===c.id) o.client_id=''; });
        (S.messages||[]).forEach(m2=>{ if (m2.user_id===c.id) m2.user_id=null; });
        (S.chats||[]).forEach(ch=>{ if (ch.client_id===c.id && ch.type==='client') ch.is_active=false; });
        try { if (S.currentUserId===c.id){ S.currentUserId=null; sessionStorage.removeItem('aw_uid'); } } catch(e){}
        pushNotifTo(owner, 'Данные клиента удалены', `«${nm}» — срок «думает» истёк`, 'i-trash');
        logAudit(`Данные клиента «${nm}» удалены по истечении срока`, 'Клиенты');
        changed = true;
        return;
      }
      const before = th.remindBefore!=null ? th.remindBefore : 3;
      const remindAt = th.deleteAt - before*DAY;
      const dayPassed = !th.lastRemind || (now - th.lastRemind) > DAY;
      if (now >= remindAt && dayPassed){
        const left = Math.max(0, Math.ceil((th.deleteAt - now)/DAY));
        pushNotifTo(owner, 'Клиент «думает»: скоро удаление', `«${c.full_name}» — через ${left} дн. Проверьте, нужен ли клиент`, 'i-clock');
        th.lastRemind = now;
        changed = true;
      }
    });
    if (changed) saveState();
  }

  /* Следующий срок повторного напоминания */
  function nextRepeatAt(at, repeat){
    const d = new Date(at);
    if (repeat === 'daily') return d.getTime() + 86400000;
    if (repeat === 'weekly') return d.getTime() + 7*86400000;
    if (repeat === 'monthly'){
      const day = d.getDate(), h = d.getHours(), mi = d.getMinutes(), se = d.getSeconds(), ms = d.getMilliseconds();
      const m = new Date(d.getFullYear(), d.getMonth()+1, 1, h, mi, se, ms);
      const last = new Date(m.getFullYear(), m.getMonth()+1, 0).getDate();
      m.setDate(Math.min(day, last));
      return m.getTime();
    }
    return null;
  }

  function runReminderSweep(){
    const now = Date.now();
    let changed = false;
    S.reminders = S.reminders || [];
    S.reminders.forEach(r=>{
      if (r.done || r.at > now) return;
      if (r.notify){
        const owner = S.users.find(x=>x.id===r.owner_id) || null;
        pushNotifTo(owner, 'Напоминание', r.text, 'i-clock', { kind:'reminder', reminder_id:r.id });
      }
      r.lastFiredAt = Date.now();
      const rep = r.repeat || 'none';
      if (rep === 'none'){
        r.fired = true;
      } else {
        /* Сдвигаем на следующий срок (пропускаем периоды, которые прошли офлайн) */
        let t2 = nextRepeatAt(r.at, rep), guard = 0;
        while (t2 !== null && t2 <= now && guard++ < 400) t2 = nextRepeatAt(t2, rep);
        r.at = t2 !== null ? t2 : r.at + 86400000;
        r.fired = false;
      }
      changed = true;
    });
    if (changed) saveState();
  }

  function boot(){
    try {
      loadState();
      /* Пароли в сохранении — только хэши. Миграция фоном: вход не ждёт её,
         а старый открытый pw нужен лишь до первого успешного входа. */
      setTimeout(() => { try { pwMigrateAll(); } catch(e){} }, 0);
      /* Согласование номера сборки: настройки показывают фактическую сборку приложения */
      S.product = S.product || {};
      if (S.product.build !== BUILD_NUM){ S.product.build = BUILD_NUM; try { saveState(); } catch(e){} }
      syncChangelogProduct();
      try {
        const su = sessionStorage.getItem('aw_uid');
        if (su){
          const surv = userById(su);
          /* Пользователь из чёрного списка не входит даже по сохранённой сессии */
          if (surv && surv.ext && surv.ext.status === 'blacklisted'){
            sessionStorage.removeItem('aw_uid');
            S.currentUserId = null; S.rememberedLogin = null;
          } else if (surv){
            S.currentUserId = su;
          }
        }
      } catch(e){}
      applyTheme(user()?.mode || 'system', user()?.accent || 'violet');
      try { syncBrandColor(); } catch(e){}
      initKeys();
      initPWA();
      initLongPress();
      const h = parseHash();
      if (h) route = h;
      if (!user() && !route.name.startsWith('err') && !parseToken() && !parseRef()) route = { name:'login' };
      try { runThinkingSweep(); } catch(e){ console.error(e); }
      try { runReminderSweep(); } catch(e){ console.error(e); }
      render();
      showMaintBanner();
    maybeCookieBanner();
    checkUpdates(false);
    /* Новая сборка могла появиться, пока вкладка была открыта */
    setTimeout(()=>{ try { checkBuild(); } catch(e){} }, 2200);
    document.addEventListener('visibilitychange', ()=>{ if (!document.hidden) { try { checkBuild(); } catch(e){} } });
    /* Восстановление открытых окон после перезагрузки (только для залогиненного пользователя) */
    if (user() && window.Windows && typeof Windows.restoreSavedWins === 'function'){
      try { setTimeout(() => Windows.restoreSavedWins(), 150); } catch(e){}
    }
    /* URL-действия из ярлыков PWA */
    const q = new URLSearchParams(location.search);
    if (q.get('action')==='new-order' && user() && isStaff(user().role)){ setTimeout(()=>CRM.openOrderForm(), 80); }
    if (q.get('action')==='search' && user()) setTimeout(openPalette, 300);
    /* Ссылка вида #/chats/<чат>/<сообщение> открывает диалог и подсвечивает
       сообщение — по ней участник чата попадает ровно в нужное место. */
    const openDeepLink = (r)=>{
      if (!r || r.name!=='chats' || !r.param || !r.msg) return;
      const key = r.param + '/' + r.msg;
      if (window.__lastDeepLink === key) return;
      window.__lastDeepLink = key;
      /* go('chats') на уже открытом разделе не перерисовывает вид, поэтому
         ставим отложенное открытие и просим рендер сами. */
      setTimeout(()=>{ try { window.__pendingChatOpen = { id:r.param, msgId:r.msg }; render(); } catch(e){} }, 40);
    };
    openDeepLink(route);
    window.addEventListener('hashchange', ()=>{
      const h2 = parseHash();
      if (h2 && (h2.name!==route.name || h2.param!==route.param || (h2.msg||null)!==(route.msg||null))){ route = h2; render(); }
      openDeepLink(h2);
    });
    /* Пересоздание дудл-фонов при смене темы/акцента приложения */
    try {
      const themeObs = new MutationObserver(() => {
        clearTimeout(themeObs._t);
        themeObs._t = setTimeout(() => { try { refreshBgThemes(); } catch(e){} try { window.__syncBrandColor && window.__syncBrandColor(); } catch(e){} }, 40);
      });
      themeObs.observe(document.documentElement, { attributes:true, attributeFilter:['data-theme'] });
    } catch(e){}
      /* Успешная загрузка снимает счётчик аварийного восстановления. */
      try { sessionStorage.removeItem('aw_boot_stage'); } catch(e){}
    } catch(bootErr){
      console.error('Boot failed:', bootErr);
      /* Аварийное восстановление: сначала сбрасываем кэш и service worker,
         затем — локальное состояние (с резервной копией). Так застрявшая
         ошибка загрузки не оставляет пользователя без приложения. */
      let ss = null;
      try { ss = sessionStorage; ss.setItem('__aw', '1'); ss.removeItem('__aw'); } catch(e){ ss = null; }
      const stage = ss ? Number(ss.getItem('aw_boot_stage') || 0) : 3;
      const showFatal = () => {
        const sp = $('#splash');
        if (!sp) return;
        sp.classList.remove('gone');
        sp.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;gap:10px;padding:24px;max-width:520px;text-align:center">
          <b style="color:var(--red)">Ошибка загрузки приложения</b>
          <span class="small muted" style="word-break:break-all">${esc(bootErr && bootErr.message || bootErr)}</span>
          <div class="row" style="gap:8px;flex-wrap:wrap;justify-content:center">
            <button class="btn btn--ghost" onclick="location.reload()">Перезагрузить</button>
            <button class="btn btn--primary" onclick="try{localStorage.removeItem('aw_state_v1')}catch(e){};try{localStorage.clear()}catch(e){};location.reload()">Сбросить данные</button>
          </div>
        </div>`;
      };
      if (!ss || stage >= 2){ showFatal(); return; }
      try {
        if (stage === 0){
          ss.setItem('aw_boot_stage', '1');
          const jobs = [];
          if ('serviceWorker' in navigator) jobs.push(navigator.serviceWorker.getRegistrations().then(rs => Promise.all(rs.map(r => r.unregister()))).catch(()=>{}));
          if (window.caches) jobs.push(caches.keys().then(ks => Promise.all(ks.map(k => caches.delete(k)))).catch(()=>{}));
          Promise.race([Promise.all(jobs), new Promise(r => setTimeout(r, 900))]).then(()=>location.reload());
          return;
        }
        if (stage === 1){
          ss.setItem('aw_boot_stage', '2');
          try {
            const raw = localStorage.getItem('aw_state_v1');
            if (raw) localStorage.setItem('aw_state_broken_' + Date.now(), raw);
            localStorage.removeItem('aw_state_v1');
          } catch(e){}
          setTimeout(()=>location.reload(), 80);
          return;
        }
      } catch(e){}
      showFatal();
    }
  }

  function ensureBgLayer(){
    if (!document.getElementById('bg-doodles')){
      const el = document.createElement('div');
      el.id = 'bg-doodles';
      el.setAttribute('aria-hidden', 'true');
      document.body.insertBefore(el, document.body.firstChild);
    }
    return document.getElementById('bg-doodles');
  }
  document.addEventListener('DOMContentLoaded', () => { try { ensureBgLayer(); } catch(e){} boot(); });
  /* Сначала гарантированно убираем заставку, потом всё остальное:
     если что-то ниже упадёт, экран не останется в вечной загрузке. */
  setTimeout(()=>{ const sp = $('#splash'); sp && sp.classList.add('gone'); setTimeout(()=>sp && sp.remove(), 600); }, 1400);
  try {
    /* Дудлы на заставке включены по умолчанию (рисуются CSS сразу, без «дорисовки»),
       выключаем только если фон в настройках отключён. */
    const sp = $('#splash');
    let bgOn = true;
    const raw = localStorage.getItem('aw_state_v1');
    if (raw){
      const st = JSON.parse(raw);
      const cu = (st.users || []).find(u => u.id === st.currentUserId);
      const own = cu && cu.prefs && cu.prefs.appBg;
      /* Заставка знает только сохранённое состояние: берём фон последнего профиля. */
      bgOn = !(own === 'none' || (own === undefined && st.settings && st.settings.appBg === 'none'));
    }
    if (sp && !bgOn) sp.classList.add('no-doodles');
  } catch(e){}

  /* Экспортируем хелперы персистентности для NavDrag */
  window.APP = {
    _persistNav: (movedEl, placeholder) => {
      prefsFor().navCustom = true;
      prefsFor().navCustomOrder = JSON.parse(JSON.stringify(NAV.map(s => ({ sec:s.sec, items:s.items.map(it => ({ route:it.route, title:it.title, icon:it.icon, roles:it.roles })) }))));
      saveState();
      const navEl = document.querySelector('.side__nav');
      if (navEl && movedEl && movedEl.dataset && movedEl.dataset.route){
        /* Возвращаем «гостя» в меню до перестановки: рендер контента не нужен.
           Если плейсхолдер ещё жив — ставим узел ровно на его место, чтобы
           FLIP считал позиции от настоящего старого порядка. */
        movedEl.classList.remove('menu-drag-live');
        movedEl.style.cssText = '';
        if (placeholder && placeholder.isConnected && placeholder.parentNode){
          placeholder.parentNode.replaceChild(movedEl, placeholder);
        } else {
          const secName = ((NAV.find(s => s.items.some(i => i.route === movedEl.dataset.route)) || {}).sec) || '';
          let head = null;
          navEl.querySelectorAll(':scope > .side__sec[data-sec-title]').forEach(h => { if (h.dataset.secTitle === secName) head = h; });
          const box = head && head.nextElementSibling && head.nextElementSibling.classList.contains('side__sec-items')
            ? head.nextElementSibling : null;
          if (box) { box.appendChild(movedEl); movedEl.dataset.sec = secName; }
          else movedEl.remove();
        }
      }
      if (navEl && reorderNavDom()){ clearHoverMarks(); return; }
      if (movedEl && movedEl.isConnected) movedEl.remove();
      renderNavOnly();
    },
    _navCtx: e => {
      e.preventDefault();
      const link = e.target.closest('.side__link');
      const sec = e.target.closest('.side__sec[data-sec-title]');
      const items = [];
      if (link){
        const route = link.dataset.route;
        items.push({ label:'Перейти в раздел', icon:'chev-r', onClick:()=>{ window.__navDbl = null; go(route); } });
        items.push({ label:'Открыть в окне', icon:'app', onClick:()=>{ window.__navDbl = null; try { Windows.spawn(route); } catch(err){} } });
        /* Действия ниже относятся только к окнам ЭТОГО пункта меню.
           Они идут до разделителя; общие операции — после него. */
        if (window.Windows && Windows.hasWindow && Windows.hasWindow(route)){
          if (Windows.hasMinimizedRoute && Windows.hasMinimizedRoute(route)){
            items.push({ label:'Развернуть все окна раздела', icon:'chev-u', onClick:()=>{ try { Windows.restoreRoute(route); } catch(err){} } });
          }
          if (Windows.hasExpandedRoute && Windows.hasExpandedRoute(route)){
            items.push({ label:'Свернуть окна раздела', icon:'chev-d', onClick:()=>{ try { Windows.minimizeRoute(route); } catch(err){} } });
          }
          items.push({ label:'Закрыть окна раздела', icon:'x', danger:true, onClick:()=>{ try { Windows.closeRoute(route); } catch(err){} } });
        }
      }
      /* Общие операции со всеми окнами — отдельной группой после разделителя. */
      if (window.Windows && Windows.hasOpenWins && Windows.hasOpenWins()){
        if (items.length) items.push('-');
        if (Windows.hasMinimized && Windows.hasMinimized()){
          items.push({ label:'Развернуть все окна разделов', icon:'chev-u', onClick:()=>{ try { Windows.restoreAll(); } catch(err){} } });
        }
        if (Windows.hasExpanded && Windows.hasExpanded()){
          items.push({ label:'Свернуть все окна разделов', icon:'chev-d', onClick:()=>{ try { Windows.minimizeAll(); } catch(err){} } });
        }
        items.push({ label:'Закрыть все окна разделов', icon:'x', danger:true, onClick:()=>{ try { Windows.closeAll(); } catch(err){} } });
      }
      items.push('-');
      items.push({ label:'Сбросить меню по умолчанию', icon:'archive', onClick:()=>{ NAV = JSON.parse(JSON.stringify(NAV_DEFAULT)); window.NAV = NAV; delete prefsFor().navCustom; delete prefsFor().navCustomOrder; saveState(); clearHoverMarks(); toast('Меню сброшено','ok'); renderNavOnly(); } });
      showDropdown(e.target, items, { x:e.clientX, y:e.clientY });
    }
  };
  return { go, render, navFor, cycleTheme, checkUpdates, openPalette, toggleZen };
})();
