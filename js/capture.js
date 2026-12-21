/* Снимки и запись экрана. В браузере захват начинается с системного выбора
   источника; в настольной оболочке можно подключить нативный мост capture_app. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
  let shot = null, rec = null, picker = null, activeFontTarget = null;
  /* Кегль подписи на снимке — 28 pt в координатах изображения; шрифт тот же,
     что у интерфейса. Один источник для канвы и поля ввода. */
  const TEXT_PT = 28, TEXT_FONT = 'system-ui, -apple-system, Segoe UI, sans-serif';

  const appSettings = () => (typeof S !== 'undefined' ? S.settings : null);
  /* Элементы, которые маскируются на снимке и записи. Один список на все
     места: плашка предупреждения, клик по элементу и сам снимок. Порядок —
     от внешнего к вложенному: раскрывать нужно самый внешний, иначе фильтр
     остаётся на родителе и элемент продолжает выглядеть скрытым. */
  const PRIVACY_SELECTORS = [
    '#side-balance','.head__pill--balance','.chat-head','.chat-list','.chat-list__row','.chat-item',
    '.msg','.msg__bubble','.avatar','.order-card','.order-row','.order-detail','.profile-card',
    '.person-row','.person-card','.tbl-wrap','.rp-file-row','.aw-win--active .card'
  ];
  /* Самый внешний маскированный узел вокруг клика: если размыт и список, и
     строка внутри, раскрывать нужно список, иначе фильтр родителя остаётся. */
  const privacyTargetOf = node => {
    if (!node || !node.closest) return null;
    const sel = PRIVACY_SELECTORS.join(',');
    let best = node.closest(sel), cur = best;
    while (cur){
      const parent = cur.parentElement && cur.parentElement.closest(sel);
      if (!parent) break;
      best = parent; cur = parent;
    }
    return best;
  };
  /* Маска аватаров дорисовывается на холсте, а не CSS-фильтром: у круглого
     элемента filter:blur даёт рваный левый край (края фильтра обрезаются
     границей круга). Холст с blur + clip по кругу даёт ровный ореол. */
  const AVATAR_SEL = '.avatar,.msg__av,.chat-av,.person-av';
  /* Маску аватара рисуем прямо в его стилях: размытые цвета и градиент
     «стекла», с переполнением в 2 px. Медальон ШВАЦ не нужен — реверсивная
     маска давала артефакт среза слева у sticky-аватара группы. */
  const blurAvatars = () => {
    document.querySelectorAll(AVATAR_SEL).forEach(a => {
      if (!a || a.dataset.privMask || a.querySelector('[data-priv-av]')) return;
      /* Готовые маски из child-разметки (старые наложения) снимаем: фильтр
         теперь живёт на самом аватаре. */
      a.querySelectorAll('[data-priv-av]').forEach(n => n.remove());
      const r = a.getBoundingClientRect();
      if (r.width < 8 || r.height < 8) return;
      if (getComputedStyle(a).position === 'static') a.style.position = 'relative';
      /* Не обрезаем blur рамкой аватара: жёсткий clip давал «срез слева».
         Ореол выходит за круг мягко и не цепляет край ленты. */
      a.style.setProperty('filter', 'blur(5px)', 'important');
      /* В чате аватар у самого края ленты: даём ореолу место слева, иначе
         он упирается в границу контейнера и обрезается. */
      if (a.closest && a.closest('.chat-msgs')) a.style.setProperty('margin-left', '7px', 'important');
      a.style.setProperty('user-select', 'none', 'important');
      /* Точки статуса внутри аватара blur ломает и срезает — прячем их. */
      a.querySelectorAll('.dot').forEach(d => { d.dataset.privDot = d.style.visibility || ''; d.style.visibility = 'hidden'; });
      a.dataset.privMask = '1';
    });
  };
  const unblurAvatars = () => {
    document.querySelectorAll('[data-priv-mask]').forEach(a => {
      a.style.removeProperty('filter');
      a.style.removeProperty('overflow');
      a.style.removeProperty('margin-left');
      a.style.removeProperty('user-select');
      a.querySelectorAll('.dot[data-priv-dot]').forEach(d => { d.style.visibility = d.dataset.privDot || ''; delete d.dataset.privDot; });
      delete a.dataset.privMask;
    });
    document.querySelectorAll('[data-priv-av]').forEach(c => c.remove());
  };
  const privacyOn = () => {
    const st = appSettings();
    if (!(st && st.capturePrivacy === false)){
      document.body.classList.add('capture-privacy');
      ensurePrivacyPill();
      blurAvatars();
    }
  };
  const privacyOff = () => {
    document.body.classList.remove('capture-privacy');
    document.querySelector('.cap-privacy-pill')?.remove();
    unblurAvatars();
  };
    const waitFrame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  /* Снимок берём не в момент клика, а когда интерфейс уже закрылся, а курсор
     остановился: иначе в кадр попадает закрывающееся меню и «первый» кадр. */
  const waitSettled = (min = 240) => new Promise(res => {
    const t0 = Date.now();
    const tick = () => {
      const closing = document.querySelector('.modal-mask.closing,.aw-win--closing');
      if ((!closing && Date.now() - t0 >= min) || Date.now() - t0 > 900) res();
      else setTimeout(tick, 40);
    };
    tick();
  });
  /* Ждём именно остановку курсора: любое движение (и прокрутка, и клавиши)
     откладывает кадр, снимок берётся через idle мс покоя. Потолок нужен,
     чтобы съёмка не зависла, если курсор двигают непрерывно. */
  /* Последняя позиция курсора: getDisplayMedia не рисует указатель на
     кадре, поэтому при захвате дорисовываем его сами — в последней точке. */
  let lastCursor = null;
  const trackCursor = e => { if (e && typeof e.clientX === 'number'){ lastCursor = { x: e.clientX, y: e.clientY }; } };
  window.addEventListener('pointermove', trackCursor, { passive:true, capture:true });
  window.addEventListener('pointerdown', trackCursor, { passive:true, capture:true });
  const paintCursor = (g, w, h) => {
    if (!g || !lastCursor) return;
    const sx = w / Math.max(1, innerWidth), sy = h / Math.max(1, innerHeight);
    g.save();
    g.translate(lastCursor.x * sx, lastCursor.y * sy);
    g.scale(sx * 1.15, sy * 1.15);
    g.beginPath(); g.moveTo(0,0); g.lineTo(0,18); g.lineTo(4.6,13.8); g.lineTo(7.6,20.4); g.lineTo(10.4,19.2); g.lineTo(7.4,12.6); g.lineTo(13.4,12.4); g.closePath();
    g.fillStyle = '#fff'; g.strokeStyle = '#111'; g.lineWidth = 1.4; g.lineJoin = 'round';
    g.fill(); g.stroke();
    g.restore();
  };
  const waitCursorIdle = (idle = 300, max = 2600) => new Promise(res => {
    let idleTimer = null, capTimer = null, done = false;
    const events = ['pointermove','pointerdown','pointerup','wheel','scroll','keydown','touchmove'];
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(idleTimer);
      clearTimeout(capTimer);
      events.forEach(t => window.removeEventListener(t, reset, true));
      res();
    };
    const reset = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(finish, idle);
    };
    events.forEach(t => window.addEventListener(t, reset, { capture: true, passive: true }));
    capTimer = setTimeout(finish, max);
    reset();
  });

  /* Плашка «Конфиденциальные данные скрыты» — не псевдоэлемент, а кнопка:
     по нажатию объясняем правила маскирования и даём раскрыть всё. */
  const WARN_TEXT = 'На снимках и записях балансы, заказы, люди и переписки автоматически размываются. Чтобы раскрыть один элемент, нажмите на него во время съёмки. Полностью отключить маску можно в профиле — это видно в журнале.';
  function ensurePrivacyPill(){
    let pill = document.querySelector('.cap-privacy-pill');
    if (!pill){
      pill = el('button', 'cap-privacy-pill', '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4.5 6v6c0 4.6 3.2 7.9 7.5 9 4.3-1.1 7.5-4.4 7.5-9V6L12 3Z"/><path d="M9.5 12l1.8 1.8 3.4-3.6"/></svg><span>Конфиденциальные данные скрыты</span>');
      pill.type = 'button';
      pill.setAttribute('aria-label', 'Конфиденциальные данные скрыты — что это значит');
      pill.addEventListener('click', e => {
        e.preventDefault(); e.stopPropagation();
        openModal({ title:'Конфиденциальные данные', narrow:true, modalClass:'cap-privacy-modal',
          body:`<p class="small" style="margin:0 0 8px">${WARN_TEXT}</p>
            <p class="small faint" style="margin:0">Пока действует маска, клик по размытому элементу предлагает раскрыть только его или все данные.</p>`,
          footer:'<button class="btn btn--ghost" type="button" data-cap-warn-x>Понятно</button><button class="btn btn--danger" type="button" data-cap-warn-all>Показать все данные</button>',
          onMount:(m,c)=>{
            m.querySelector('[data-cap-warn-x]').onclick=c;
            m.querySelector('[data-cap-warn-all]').onclick=()=>{ document.body.classList.remove('capture-privacy'); c(); };
          }
        });
      });
      document.body.appendChild(pill);
    }
    return pill;
  }

  function notice(text, kind = 'info') {
    if (typeof toast === 'function') toast(text, kind);
    else console.log(text);
  }

  function captureError(e) {
    privacyOff();
    notice('Не удалось захватить экран: ' + (e && e.message ? e.message : e), 'err');
  }


  /* prepare вызывается, когда поток уже получен и системное окно выбора
     источника закрылось: только тогда страница снова видит курсор, и можно
     дождаться его остановки перед кадром. */
  async function grabFrame(prepare) {
    const native = window.electronAPI || window.multitool || window.pywebview?.api;
    const nativeCap = native && (native.captureApp || native.capture_app);
    if (nativeCap) {
      const r = await nativeCap.call(native);
      if (r?.data || r?.dataUrl) return loadCanvas(r.data || r.dataUrl);
      if (r?.error) throw new Error(r.error);
    }
    if (!navigator.mediaDevices?.getDisplayMedia) throw new Error('браузер не поддерживает захват экрана');
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 24, displaySurface: 'browser' }, audio: false, preferCurrentTab: true
    });
    try {
      const video = el('video'); video.muted = true; video.playsInline = true; video.srcObject = stream;
      await new Promise((res, rej) => { video.onloadedmetadata = res; video.onerror = rej; setTimeout(res, 1600); });
      await video.play();
      if (prepare) await prepare();
      const c = document.createElement('canvas');
      c.width = video.videoWidth || innerWidth * devicePixelRatio;
      c.height = video.videoHeight || innerHeight * devicePixelRatio;
      c.getContext('2d').drawImage(video, 0, 0);
      paintCursor(c.getContext('2d'), c.width, c.height);
      return c;
    } finally { stream.getTracks().forEach(t => t.stop()); }
  }

  function loadCanvas(src) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0); res(c); };
      img.onerror = rej; img.src = src;
    });
  }

  function download(dataUrl, name) {
    const a = document.createElement('a'); a.href = dataUrl; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }

  function dataUrlToFile(dataUrl, name = 'screenshot.png') {
    const [meta, b64] = dataUrl.split(',');
    const mime = (meta.match(/data:([^;]+)/) || [])[1] || 'image/png';
    const bin = atob(b64); const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new File([arr], name, { type: mime });
  }



  /* Единая панель пометок для записи и скринов: инструменты, палитра
     цветов (открывается/закрывается по нажатию на кружок), отмена,
     повтор и очистка. */
  function annotToolsHtml(){
    const ico = (d,w=16)=>`<svg viewBox="0 0 24 24" width="${w}" height="${w}"><path d="${d}" fill="currentColor"/></svg>`;
    return `<div class="cap-palette cap-color-editor" role="dialog" aria-label="Редактор цвета">
      <div class="cap-ce-sv" data-ce-sv><span class="cap-ce-thumb" data-ce-thumb></span></div>
      <label class="cap-ce-hue"><input type="range" data-ce-h min="0" max="360" step="1" value="0" aria-label="Оттенок"></label>
      <div class="cap-ce-nums">
        <label>R<input type="number" data-ce-r min="0" max="255" step="1" value="255" aria-label="Красный"></label>
        <label>G<input type="number" data-ce-g min="0" max="255" step="1" value="92" aria-label="Зелёный"></label>
        <label>B<input type="number" data-ce-b min="0" max="255" step="1" value="92" aria-label="Синий"></label>
      </div>
      <label class="cap-ce-hexrow"><span class="cap-ce-dot"></span><input class="cap-ce-hex-in" data-ce-hex-in type="text" value="#FF5C5C" maxlength="7" aria-label="HEX"></label>
    </div>
    <button type="button" data-atool="cursor" title="Курсор — нажимать элементы приложения">${ico('M5 3l14 8-6 1-3 7L5 3Z')}</button>
    <button type="button" data-atool="hand" title="Рука — двигать и растягивать выделенное">${ico('M8 11V6.5a1.5 1.5 0 0 1 3 0V11m0 0V5a1.5 1.5 0 0 1 3 0v6m0 0V6.5a1.5 1.5 0 0 1 3 0V14c0 4.2-2.8 7-7 7H9a5.5 5.5 0 0 1-5.5-5.5v-3a1.5 1.5 0 0 1 3 0V14',17)}</button>
    <button type="button" data-atool="select" title="Выделить элемент">⬚</button>
    <button type="button" data-atool="rect" title="Прямоугольник">▭</button>
    <button type="button" data-atool="ellipse" title="Эллипс">◯</button>
    <button type="button" data-atool="arrow" title="Стрелка">↗</button>
    <button type="button" data-atool="pen" title="Маркер">✎</button>
    <button type="button" data-atool="text" title="Текст">T</button>
    <span class="cap-fontctl" data-fontctl title="Размер текста"><button type="button" data-fs-dec title="Меньше шрифт">A−</button><span class="cap-fs-val" data-fs-val>28</span><button type="button" data-fs-inc title="Больше шрифт">A+</button></span>
    <span class="spacer"></span>
    <button type="button" class="cap-sw" data-color="#ff5c5c" style="--c:#ff5c5c" title="Красный"></button>
    <button type="button" class="cap-sw" data-color="#ffd166" style="--c:#ffd166" title="Жёлтый"></button>
    <button type="button" class="cap-sw" data-color="#4cc9f0" style="--c:#4cc9f0" title="Голубой"></button>
    <button type="button" class="cap-sw" data-color="#ffffff" style="--c:#ffffff" title="Белый"></button>
    <button type="button" data-color-toggle class="cap-color-btn" title="Выбор цветов" aria-label="Выбор цветов"><span class="cap-color-dot"></span></button>
    <span class="spacer"></span>
    <button type="button" data-cap-undo title="Отменить">↶</button>
    <button type="button" data-cap-redo title="Повторить">↷</button>
    <button type="button" data-cap-clear title="Очистить">⌫</button>`;
  }

  function wireAnnotTools(root, api){
    const bar = root.querySelector('.cap-tools'); if (!bar) return null;
    const palette = bar.querySelector('.cap-palette');
    const cbtn = bar.querySelector('[data-color-toggle]');
    const dot = bar.querySelector('.cap-color-dot');
    let curH = 0, curS = 100, curV = 60;
    const parseHex = hex => {
      const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex || ''));
      let r=255,g=92,b=92;
      if (m){ let h=m[1]; if (h.length===3) h=h.split('').map(x=>x+x).join(''); r=parseInt(h.slice(0,2),16); g=parseInt(h.slice(2,4),16); b=parseInt(h.slice(4,6),16); }
      return [r,g,b];
    };
    const toHex = (r,g,b) => '#'+[r,g,b].map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('');
    const rgbToHsv = (r,g,b) => {
      r/=255; g/=255; b/=255;
      const mx=Math.max(r,g,b), mn=Math.min(r,g,b), d=mx-mn;
      let h=0, s=0; const v=mx;
      if (d){ s = mx ? d/mx : 0; h = mx===r ? (g-b)/d+(g<b?6:0) : mx===g ? (b-r)/d+2 : (r-g)/d+4; h*=60; }
      return { h, s:s*100, v:v*100 };
    };
    const hsvToRgb = (h,s,v) => {
      h=((h%360)+360)%360; s=Math.max(0,Math.min(100,s))/100; v=Math.max(0,Math.min(100,v))/100;
      const c=v*s, x=c*(1-Math.abs((h/60)%2-1)), m=v-c;
      let r=0,g=0,b=0;
      if (h<60){r=c;g=x;} else if (h<120){r=x;g=c;} else if (h<180){g=c;b=x;} else if (h<240){g=x;b=c;} else if (h<300){r=x;b=c;} else {r=c;b=x;}
      return [Math.round((r+m)*255), Math.round((g+m)*255), Math.round((b+m)*255)];
    };
    const svEl = bar.querySelector('[data-ce-sv]');
    const thumbEl = bar.querySelector('[data-ce-thumb]');
    const hueEl = bar.querySelector('[data-ce-h]');
    const rEl = bar.querySelector('[data-ce-r]'), gEl = bar.querySelector('[data-ce-g]'), bEl = bar.querySelector('[data-ce-b]');
    const hexEl = bar.querySelector('[data-ce-hex-in]');
    const ceDot = bar.querySelector('.cap-ce-dot');
    const setVal = (el, val) => { if (el && document.activeElement !== el) el.value = val; };
    const paintEditor = (r,g,b) => {
      const hx = toHex(r,g,b);
      if (dot) dot.style.background = hx;
      if (ceDot) ceDot.style.background = hx;
      bar.querySelectorAll('.cap-sw').forEach(b => b.classList.toggle('on', String(b.dataset.color).toLowerCase() === hx.toLowerCase()));
      if (svEl) svEl.style.background = `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${Math.round(curH)} 100% 50%))`;
      if (thumbEl){ thumbEl.style.left = curS + '%'; thumbEl.style.top = (100 - curV) + '%'; thumbEl.style.background = hx; }
      setVal(hueEl, Math.round(curH)); setVal(rEl, r); setVal(gEl, g); setVal(bEl, b); setVal(hexEl, hx.toUpperCase());
      return hx;
    };
    const applyRgb = (r,g,b,fromHsv) => {
      if (!fromHsv){
        const hsv = rgbToHsv(r,g,b);
        if (hsv.v > 0.5){ if (hsv.s > 0.5) curH = hsv.h; curS = hsv.s; }
        curV = hsv.v;
      }
      return paintEditor(r,g,b);
    };
    const syncColor = c => {
      const [r,g,b] = parseHex(c);
      const hsv = rgbToHsv(r,g,b);
      if (hsv.v > 0.5){ if (hsv.s > 0.5) curH = hsv.h; curS = hsv.s; }
      curV = hsv.v;
      paintEditor(r,g,b);
    };
    const commitRgb = (r,g,b,fromHsv) => { const hx = applyRgb(r,g,b,fromHsv); api.setColor(hx); return hx; };
    if (cbtn && palette) cbtn.onclick = e => {
      e.stopPropagation();
      const on = !palette.classList.contains('open');
      palette.classList.toggle('open', on);
      cbtn.classList.toggle('on', on);
      document.body.classList.toggle('cap-palette-open', on);
      if (on) syncColor(api.getColor());
    };
    bar.querySelectorAll('.cap-sw').forEach(b => b.onclick = () => { api.setColor(b.dataset.color); syncColor(b.dataset.color); });
    if (hueEl) hueEl.oninput = () => { curH = +hueEl.value; const [r,g,b] = hsvToRgb(curH, curS, curV); api.setColor(applyRgb(r,g,b,true)); };
    if (svEl){
      let svDrag = false;
      const svMove = e => {
        const r = svEl.getBoundingClientRect();
        curS = Math.max(0, Math.min(100, (e.clientX - r.left) / Math.max(1, r.width) * 100));
        curV = Math.max(0, Math.min(100, (1 - (e.clientY - r.top) / Math.max(1, r.height)) * 100));
        const [rr,gg,bb] = hsvToRgb(curH, curS, curV);
        api.setColor(applyRgb(rr,gg,bb,true));
      };
      svEl.addEventListener('pointerdown', e => { e.preventDefault(); svDrag = true; try { svEl.setPointerCapture(e.pointerId); } catch(err){} svMove(e); });
      svEl.addEventListener('pointermove', e => { if (svDrag) svMove(e); });
      const svEnd = () => { svDrag = false; };
      svEl.addEventListener('pointerup', svEnd); svEl.addEventListener('pointercancel', svEnd);
    }
    [rEl,gEl,bEl].forEach(el => { if (el) el.oninput = () => {
      const r = Math.max(0, Math.min(255, +(rEl?.value || 0)));
      const g = Math.max(0, Math.min(255, +(gEl?.value || 0)));
      const b = Math.max(0, Math.min(255, +(bEl?.value || 0)));
      commitRgb(r,g,b,false);
    }; });
    if (hexEl) hexEl.oninput = () => { const v = hexEl.value.trim(); if (/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)){ const [r,g,b] = parseHex(v); commitRgb(r,g,b,false); } };
    const fsVal = bar.querySelector('[data-fs-val]');
    const syncFont = () => { if (fsVal && api.getFontSize) fsVal.textContent = api.getFontSize(); };
    const fsStep = d => { if (!api.setFontSize) return; const cur = api.getFontSize ? api.getFontSize() : 28; const next = Math.max(10, Math.min(96, cur + d)); api.setFontSize(next); if (activeFontTarget) activeFontTarget(next); syncFont(); };
    const fsDec = bar.querySelector('[data-fs-dec]'), fsInc = bar.querySelector('[data-fs-inc]');
    if (fsDec) fsDec.onclick = () => fsStep(-2);
    if (fsInc) fsInc.onclick = () => fsStep(2);
    [fsDec, fsInc].forEach(b => { if (b) b.addEventListener('pointerdown', e => e.preventDefault()); });
    syncFont();
    const setActive = t => { bar.querySelectorAll('[data-atool]').forEach(x => x.classList.toggle('on', x.dataset.atool === t)); bar.classList.toggle('is-text-tool', t === 'text'); };
    bar.querySelectorAll('[data-atool]').forEach(b => b.onclick = () => {
      api.setTool(b.dataset.atool);
      setActive(b.dataset.atool);
    });
    const u = bar.querySelector('[data-cap-undo]'); if (u) u.onclick = api.undo;
    const r = bar.querySelector('[data-cap-redo]'); if (r) r.onclick = api.redo;
    const cl = bar.querySelector('[data-cap-clear]'); if (cl) cl.onclick = api.clear;
    const onDoc = e => {
      if (palette && palette.classList.contains('open') && !e.target.closest('.cap-palette') && !e.target.closest('[data-color-toggle]')){
        palette.classList.remove('open'); if (cbtn) cbtn.classList.remove('on');
        document.body.classList.remove('cap-palette-open');
      }
    };
    document.addEventListener('pointerdown', onDoc, true);
    setActive(api.getTool());
    syncColor(api.getColor());
    return { setActive, syncColor, syncFont, cleanup(){ document.removeEventListener('pointerdown', onDoc, true); document.body.classList.remove('cap-palette-open'); } };
  }

  /* Пока идёт снимок, редактор или запись — новый захват не запускаем:
     иначе два окна выбора источника и два редактора поверх друг друга. */
  let capturing = false;
  const busyBusy = () => capturing || !!shot || !!rec;
  async function startShot(mode = 'shot', onAttach = null) {
    if (busyBusy()) { notice('Захват уже идёт — завершите текущий','warn'); return; }
    capturing = true;
    try {
      /* Снимок редактируется прямо поверх приложения: кадр не берём,
         пока пользователь не нажмёт ✓. */
      await waitSettled();
      const xs = new Set(), ys = new Set();
      [...document.querySelectorAll('body *')].forEach(el=>{
        if (el.closest('.cap-editor,.cap-tools,.cap-rec-live,.cap-rec-bar,.cap-picker,.modal-mask')) return;
        const r=el.getBoundingClientRect(), cs=getComputedStyle(el);
        if (r.width<6 || r.height<6 || r.bottom<0 || r.right<0 || r.top>innerHeight || r.left>innerWidth) return;
        if (cs.visibility==='hidden' || cs.display==='none' || +cs.opacity===0) return;
        [r.left,r.right,r.left+r.width/2].forEach(v=>xs.add(Math.round(v)));
        [r.top,r.bottom,r.top+r.height/2].forEach(v=>ys.add(Math.round(v)));
      });
      openEditor(null, onAttach, {xs:[...xs], ys:[...ys], scale:1});
    } catch (e) { captureError(e); } finally { capturing = false; }
  }

  function openEditor(base, onAttach, guides={xs:[],ys:[],scale:1}) {
    /* Без готового кадра редактор работает прозрачным слоем поверх
       приложения: пометки рисуются прямо на живом экране, а кадр
       захватывается в картинку только по кнопке ✓. */
    const live = !base;
    if (shot) shot.root.remove();
    document.querySelectorAll('.cap-editor').forEach(r => r.remove());
    const root = el('div', 'cap-editor' + (live ? ' cap-editor--live' : ''));
    root.innerHTML = `<div class="cap-editor__stage"><canvas></canvas></div>
      <div class="cap-tools">${annotToolsHtml()}
        <span class="spacer"></span>
        <span class="cap-zoomctl" role="group" aria-label="Масштаб"><button type="button" data-cap-zoom-out title="Уменьшить" aria-label="Уменьшить">−</button><button type="button" data-cap-zoom-val title="Сбросить масштаб" aria-label="Сбросить масштаб">100%</button><button type="button" data-cap-zoom-in title="Увеличить" aria-label="Увеличить">+</button></span>
        <button type="button" data-cap-crop title="Обрезать" aria-label="Обрезать">✂</button>
        <button type="button" data-cap-rec title="Записать видео" aria-label="Записать видео"><svg viewBox="0 0 24 24" width="14" height="14" style="display:block"><circle cx="12" cy="12" r="6" fill="#e5484d"/></svg></button>
        ${onAttach ? `<button class="btn btn--ghost btn--sm" data-cap-attach>Вложить</button>` : ''}
        <button type="button" data-cap-x title="Закрыть" aria-label="Закрыть">×</button>
        <button type="button" class="cap-ready" data-cap-save title="Готово" aria-label="Готово">✓</button>
      </div>`;
    document.body.appendChild(root);
    const canvas = $('canvas', root), ctx = canvas.getContext('2d');
    let toolbar = null;
    /* Масштаб снимка: кнопки − / % / +, Ctrl/⌘+колесо и перетаскивание
       холста рукой при увеличении. Снимок сохраняется в исходном размере —
       масштаб только для просмотра и точной обводки. */
    let viewZoom = 1, panX = 0, panY = 0;
    const zoomVal = $('[data-cap-zoom-val]', root);
    /* Курсор зависит и от инструмента, и от того, тащат кадр прямо сейчас:
       при панорамировании — «grabbing», иначе на увеличенном кадре «grab». */
    let panning = false, grabbing = false;
    const syncCursor = () => {
      if (panning || grabbing){ canvas.style.cursor = 'grabbing'; return; }
      if (shot && shot.tool === 'cursor'){ canvas.style.cursor = 'default'; return; }
      if (shot && shot.tool === 'hand'){ canvas.style.cursor = 'grab'; return; }
      if (shot && shot.tool !== 'select'){ canvas.style.cursor = 'crosshair'; return; }
      canvas.style.cursor = viewZoom > 1 ? 'grab' : 'crosshair';
    };
    const applyView = () => {
      canvas.style.transformOrigin = 'center center';
      canvas.style.transform = `translate(${panX}px, ${panY}px) scale(${viewZoom})`;
      syncCursor();
      if (zoomVal) zoomVal.textContent = Math.round(viewZoom * 100) + '%';
      root.classList.toggle('is-zoomed', viewZoom > 1);
    };
    const setZoom = (next, ax, ay) => {
      if (live) return;
      const prev = viewZoom;
      viewZoom = Math.max(1, Math.min(5, +next.toFixed(2)));
      if (viewZoom === 1){ panX = panY = 0; }
      else if (ax != null && prev !== viewZoom){
        /* Приближаем к точке курсора/центру, а не к левому верхнему углу. */
        const f = viewZoom / prev - 1;
        panX -= (ax - innerWidth / 2) * f;
        panY -= (ay - innerHeight / 2) * f;
      }
      applyView();
    };
    shot = { root, base, live, tool: live ? 'cursor' : 'hand', crop: null, shapes: [], redo: [], sel:null, color:'#ff5c5c', fontSize: TEXT_PT, line: 4, onAttach, canvas, guides, get viewZoom(){return viewZoom}, get pan(){return {x:panX,y:panY}} };
    if (live) root.classList.add('is-cursor');
    toolbar = wireAnnotTools(root, {
      getTool:()=>shot.tool,
      setTool:t=>{ shot.tool=t; root.classList.toggle('is-cursor', t==='cursor'); if (t!=='select'){ hoverTarget=null; hoverCur=null; hoverAlpha=0; shot.hoverBox=null; } if (t!=='hand'){ setHandHover(null); shot.sel=null; } syncCursor(); draw(); },
      getColor:()=>shot.color,
      setColor:c=>{ shot.color=c; },
      getFontSize:()=>shot.fontSize || TEXT_PT,
      setFontSize:v=>{ shot.fontSize = v; },
      undo:()=>{ if(shot.shapes.length){ shot.redo.push(shot.shapes.pop()); draw(); } },
      redo:()=>{ if(shot.redo.length){ shot.shapes.push(shot.redo.pop()); draw(); } },
      clear:()=>{ shot.shapes=[]; shot.redo=[]; shot.sel=null; draw(); }
    });
    const zoomIn = $('[data-cap-zoom-in]', root), zoomOut = $('[data-cap-zoom-out]', root);
    if (zoomIn) zoomIn.onclick = ()=>setZoom(viewZoom * 1.25, innerWidth/2, innerHeight/2);
    if (zoomOut) zoomOut.onclick = ()=>setZoom(viewZoom / 1.25, innerWidth/2, innerHeight/2);
    if (zoomVal) zoomVal.onclick = ()=>setZoom(1);
    canvas.addEventListener('wheel', e => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      setZoom(viewZoom * (e.deltaY < 0 ? 1.12 : 1/1.12), e.clientX, e.clientY);
    }, { passive:false });
    applyView();
    const bbox = sh => {
      if (sh.tool === 'pen' && sh.points && sh.points.length){ const xs=sh.points.map(p=>p.x), ys=sh.points.map(p=>p.y); return {x:Math.min(...xs),y:Math.min(...ys),w:Math.max(...xs)-Math.min(...xs),h:Math.max(...ys)-Math.min(...ys)}; }
      if (sh.tool === 'text'){
        const k = sh.k || 1, m = document.createElement('canvas').getContext('2d');
        let w = 0, h = (sh.fs || TEXT_PT) * k;
        if (sh.runs && sh.runs.length){
          sh.runs.forEach(r => {
            const fs = (r.fs || sh.fs || TEXT_PT) * k;
            m.font = `700 ${fs}px ${TEXT_FONT}`;
            w += m.measureText(r.t || '').width;
            h = Math.max(h, fs);
          });
        } else {
          m.font = `700 ${h}px ${TEXT_FONT}`;
          w = m.measureText(sh.text || '').width;
        }
        return { x:sh.x||0, y:sh.y||0, w:Math.max(12, w), h:Math.max(12, h * 1.2) };
      }
      const x = sh.x || 0, y = sh.y || 0, w = sh.w || 0, h = sh.h || 0;
      return { x:Math.min(x, x + w), y:Math.min(y, y + h), w:Math.abs(w), h:Math.abs(h) };
    };
    const drawShape = (x, sh) => {
      if (!sh) return;
      const bb = bbox(sh), cx = bb.x+bb.w/2, cy = bb.y+bb.h/2;
      x.save(); x.translate(cx,cy); x.rotate(sh.rot||0); x.translate(-cx,-cy); x.strokeStyle = sh.color || '#ff5c5c'; x.fillStyle = x.strokeStyle; x.lineWidth = sh.width || 4; x.lineCap='round'; x.lineJoin='round';
      if (sh.tool === 'rect' || sh.tool === 'select'){
        if (sh.tool === 'select') x.setLineDash([7,4]);
        x.strokeRect(sh.x, sh.y, sh.w, sh.h);
      } else if (sh.tool === 'ellipse'){
        x.beginPath(); x.ellipse(sh.x+sh.w/2, sh.y+sh.h/2, Math.abs(sh.w)/2, Math.abs(sh.h)/2, 0, 0, Math.PI*2); x.stroke();
      } else if (sh.tool === 'arrow'){
        const ex=sh.x+sh.w, ey=sh.y+sh.h; x.beginPath(); x.moveTo(sh.x,sh.y); x.lineTo(ex,ey); x.stroke();
        const a=Math.atan2(ey-sh.y,ex-sh.x), l=14+sh.width*3;
        x.beginPath(); x.moveTo(ex,ey); x.lineTo(ex-l*Math.cos(a-.5),ey-l*Math.sin(a-.5)); x.moveTo(ex,ey); x.lineTo(ex-l*Math.cos(a+.5),ey-l*Math.sin(a+.5)); x.stroke();
      } else if (sh.tool === 'pen'){
        if (!sh.points.length) return; x.beginPath(); x.moveTo(sh.points[0].x, sh.points[0].y);
        sh.points.slice(1).forEach(p=>x.lineTo(p.x,p.y)); x.stroke();
      } else if (sh.tool === 'text'){
        /* Кегль в точках снимка: 28 pt — столько же, сколько в поле ввода.
           Разноразмерные фрагменты текста рисуем последовательно. */
        x.textBaseline = 'top';
        const k = sh.k || 1;
        if (sh.runs && sh.runs.length){
          let tx = sh.x;
          sh.runs.forEach(r => {
            const fs = (r.fs || sh.fs || TEXT_PT) * k;
            x.font = `700 ${fs}px ${TEXT_FONT}`;
            x.fillText(r.t || '', tx, sh.y);
            tx += x.measureText(r.t || '').width;
          });
        } else {
          x.font = `700 ${(sh.fs || TEXT_PT) * k}px ${TEXT_FONT}`;
          x.fillText(sh.text || '', sh.x, sh.y);
        }
      }
      x.restore();
    };
    let handHover = null, handHoverA = 0, handHoverRaf = 0;
    const draw = () => {
      if (shot.base) ctx.drawImage(shot.base, 0, 0);
      else ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (shot.crop && shot.base) {
        const c = shot.crop; ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.42)'; ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.clearRect(c.x,c.y,c.w,c.h); ctx.drawImage(shot.base,c.x,c.y,c.w,c.h,c.x,c.y,c.w,c.h);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.setLineDash([7,4]); ctx.strokeRect(c.x,c.y,c.w,c.h); ctx.restore();
      }
      if (handHover && handHoverA > .01 && shot.tool === 'hand'){
        const hb = bbox(handHover), pd = 4;
        const x = hb.x - pd, y = hb.y - pd, w = hb.w + pd * 2, h = hb.h + pd * 2;
        ctx.save();
        ctx.globalAlpha = handHoverA * .9;
        ctx.fillStyle = 'rgba(76,201,240,.12)';
        ctx.strokeStyle = 'rgba(76,201,240,.9)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, y, w, h, 6); else ctx.rect(x, y, w, h);
        ctx.fill(); ctx.stroke(); ctx.restore();
      }
      shot.shapes.forEach(sh=>drawShape(ctx,sh));
      /* Рамка-превью элемента под курсором — тонкая, чтобы не путать с выделением. */
      if (shot.hoverBox && shot.tool === 'select'){
        const hb = shot.hoverBox;
        ctx.save(); ctx.globalAlpha = (shot.hoverAlpha == null ? 1 : shot.hoverAlpha); ctx.strokeStyle = '#4cc9f0'; ctx.lineWidth = 2; ctx.setLineDash([7,4]);
        ctx.strokeRect(hb.x, hb.y, hb.w, hb.h); ctx.restore();
      }
      if (shot.sel){ const bb=bbox(shot.sel); ctx.save(); { const sel0=shot.sel; const c0={x:bb.x+bb.w/2,y:bb.y+bb.h/2}; if(sel0.rot){ ctx.translate(c0.x,c0.y); ctx.rotate(sel0.rot); ctx.translate(-c0.x,-c0.y); } } const pulse = .5 + .5*Math.sin(performance.now()/320); const t0 = shot.sel.t0 || (shot.sel.t0 = performance.now()); const rise = Math.min(1, (performance.now()-t0)/180); ctx.globalAlpha = rise; ctx.strokeStyle=`rgba(76,201,240,${.72+.28*pulse})`; ctx.lineWidth=2; ctx.setLineDash([5,4]); ctx.strokeRect(bb.x,bb.y,bb.w,bb.h); ctx.setLineDash([]); [[bb.x,bb.y],[bb.x+bb.w,bb.y],[bb.x,bb.y+bb.h],[bb.x+bb.w,bb.y+bb.h]].forEach(p=>{ctx.fillStyle='#fff';ctx.fillRect(p[0]-4,p[1]-4,8,8);ctx.strokeRect(p[0]-4,p[1]-4,8,8);}); const rx=bb.x+bb.w/2, ry=bb.y-22; ctx.beginPath(); ctx.arc(rx,ry,5,0,Math.PI*2); ctx.fillStyle='#4cc9f0'; ctx.fill(); ctx.restore(); }
    };
    let drag = null;
    const snap = p => { const th=9*shot.guides.scale; let bestX=null,bestY=null,dx=th,dy=th; (shot.guides.xs||[]).forEach(v=>{if(Math.abs(p.x-v)<dx){dx=Math.abs(p.x-v);bestX=v;}}); (shot.guides.ys||[]).forEach(v=>{if(Math.abs(p.y-v)<dy){dy=Math.abs(p.y-v);bestY=v;}}); return {x:bestX??p.x,y:bestY??p.y}; };
    const pt = e => { const r = canvas.getBoundingClientRect(); return { x:(e.clientX-r.left)*canvas.width/r.width, y:(e.clientY-r.top)*canvas.height/r.height }; };
    /* Рамка-превью: снимок — статичный кадр, поэтому «элемент» под курсором
       выделяем по направляющим из живого DOM (границы всех узлов окна).
       При наведении показываем ту рамку, которую получит клик. */
    const hoverRectAt = p => {
      const xs = shot.guides.xs || [], ys = shot.guides.ys || [], sc = shot.guides.scale || 1;
      if (!xs.length || !ys.length) return null;
      const t = 10 * sc;
      const near = (list, v) => { let best = null, d = t; list.forEach(x => { const dd = Math.abs(x - v); if (dd < d){ d = dd; best = x; } }); return best; };
      const l = near(xs, p.x), r2 = near(xs, p.x);
      /* Кандидаты рамки — ближайшие направляющие слева и справа, сверху и снизу. */
      let left = null, right = null, top = null, bottom = null;
      xs.forEach(v => { if (v < p.x - 1 && (left == null || v > left)) left = v; if (v > p.x + 1 && (right == null || v < right)) right = v; });
      ys.forEach(v => { if (v < p.y - 1 && (top == null || v > top)) top = v; if (v > p.y + 1 && (bottom == null || v < bottom)) bottom = v; });
      if (left == null || right == null || top == null || bottom == null) return null;
      const w = right - left, h = bottom - top;
      if (w < 6 || h < 6) return null;
      return { x:left, y:top, w, h };
    };
    /* Выделение элемента как в записи: живой elementsFromPoint под курсором,
       с плавной доводкой рамки-превью. */
    const pickElementRect = (cx, cy) => {
      const list = document.elementsFromPoint(cx, cy).filter(el => !(el.closest && el.closest('.cap-editor,.cap-tools,.cap-shot-bar,.cap-rec-live,.cap-rec-bar,.cap-picker,.cap-zoom-pick,.cap-privacy-pill')));
      const t = list.find(el => el && el !== document.documentElement && el !== document.body);
      if (!t) return null;
      const r = t.getBoundingClientRect(), cr = canvas.getBoundingClientRect();
      const sx = canvas.width / Math.max(1, cr.width), sy = canvas.height / Math.max(1, cr.height);
      return { x:(r.left - cr.left) * sx, y:(r.top - cr.top) * sy, w:r.width * sx, h:r.height * sy };
    };
    let hoverTarget = null, hoverCur = null, hoverAlpha = 0, hoverRaf = 0;
    const stepHover = () => {
      hoverRaf = 0;
      if (!shot) return;
      const tgt = hoverTarget;
      if (!tgt){
        if (hoverAlpha > 0.02){
          hoverAlpha = Math.max(0, hoverAlpha - 0.14);
          shot.hoverBox = hoverCur; shot.hoverAlpha = hoverAlpha; draw();
          hoverRaf = requestAnimationFrame(stepHover);
        } else { hoverAlpha = 0; hoverCur = null; shot.hoverBox = null; shot.hoverAlpha = 1; draw(); }
        return;
      }
      if (!hoverCur) hoverCur = { ...tgt };
      else ['x','y','w','h'].forEach(k => { hoverCur[k] += (tgt[k] - hoverCur[k]) * 0.3; });
      hoverAlpha = Math.min(1, hoverAlpha + 0.18);
      shot.hoverBox = hoverCur; shot.hoverAlpha = hoverAlpha; draw();
      const done = ['x','y','w','h'].every(k => Math.abs(tgt[k] - hoverCur[k]) < 0.35) && hoverAlpha >= 1;
      if (done){ hoverCur = { ...tgt }; shot.hoverBox = hoverCur; shot.hoverAlpha = 1; draw(); }
      else hoverRaf = requestAnimationFrame(stepHover);
    };
    const setHoverTarget = r => {
      const same = (!r && !hoverTarget) || (r && hoverTarget && Math.abs(r.x-hoverTarget.x)<0.5 && Math.abs(r.y-hoverTarget.y)<0.5 && Math.abs(r.w-hoverTarget.w)<0.5 && Math.abs(r.h-hoverTarget.h)<0.5);
      if (same) return;
      hoverTarget = r;
      if (!hoverRaf) hoverRaf = requestAnimationFrame(stepHover);
    };
    const stepHandHover = () => {
      handHoverRaf = 0;
      if (!shot) return;
      if (handHover && shot.tool === 'hand' && !drag && !mode){
        handHoverA = Math.min(1, handHoverA + .16); draw();
        if (handHoverA < 1) handHoverRaf = requestAnimationFrame(stepHandHover);
      } else {
        handHoverA = Math.max(0, handHoverA - .16);
        if (handHoverA > .01){ draw(); handHoverRaf = requestAnimationFrame(stepHandHover); }
        else { handHover = null; handHoverA = 0; draw(); }
      }
    };
    const setHandHover = s => {
      if (s === handHover) return;
      handHover = s;
      if (!handHoverRaf) handHoverRaf = requestAnimationFrame(stepHandHover);
    };
    const startShape = p => ({ tool:shot.tool, x:p.x, y:p.y, w:0, h:0, color:shot.color, width:shot.line, points:[p] });
    let mode=null, last=null;
    /* Проверка попадания с учётом поворота: точку возвращаем в систему
       фигуры (обратный поворот вокруг её центра), иначе после поворота
       выделение схватывалось по старой, неповёрнутой рамке. */
    const unrot = (p, sh) => {
      const b = bbox(sh), cx = b.x + b.w/2, cy = b.y + b.h/2, a = -(sh.rot || 0);
      const dx = p.x - cx, dy = p.y - cy;
      return { x: cx + dx*Math.cos(a) - dy*Math.sin(a), y: cy + dx*Math.sin(a) + dy*Math.cos(a) };
    };
    const distSeg = (q, a, b) => {
      const vx = b.x - a.x, vy = b.y - a.y, wx = q.x - a.x, wy = q.y - a.y;
      const len2 = vx * vx + vy * vy;
      const t = len2 ? Math.max(0, Math.min(1, (wx * vx + wy * vy) / len2)) : 0;
      return Math.hypot(q.x - (a.x + vx * t), q.y - (a.y + vy * t));
    };
    const hit = p => [...shot.shapes].reverse().find(sh => {
      const q = unrot(p, sh);
      if (sh.tool === 'arrow'){
        return distSeg(q, { x:sh.x, y:sh.y }, { x:sh.x + (sh.w || 0), y:sh.y + (sh.h || 0) }) <= 9;
      }
      if (sh.tool === 'pen' && sh.points && sh.points.length > 1){
        for (let i = 1; i < sh.points.length; i++){
          if (distSeg(q, sh.points[i - 1], sh.points[i]) <= 8) return true;
        }
        return false;
      }
      const b = bbox(sh);
      return q.x >= b.x - 6 && q.x <= b.x + b.w + 6 && q.y >= b.y - 6 && q.y <= b.y + b.h + 6;
    });
    /* Ручки повёрнутой фигуры стоят на повёрнутой рамке, а не на прямой. */
    const handlePt = (hx, hy, sh) => {
      const b = bbox(sh), cx = b.x + b.w/2, cy = b.y + b.h/2, a = sh.rot || 0;
      const dx = hx - cx, dy = hy - cy;
      return [cx + dx*Math.cos(a) - dy*Math.sin(a), cy + dx*Math.sin(a) + dy*Math.cos(a)];
    };
    const handleAt = p => {
      if(!shot.sel)return null;
      const s0 = shot.sel, b = bbox(s0);
      const hs = { nw:[b.x,b.y], ne:[b.x+b.w,b.y], sw:[b.x,b.y+b.h], se:[b.x+b.w,b.y+b.h], rot:[b.x+b.w/2,b.y-22] };
      return Object.keys(hs).find(k=>{
        const q = handlePt(hs[k][0], hs[k][1], s0);
        return Math.hypot(p.x-q[0], p.y-q[1]) < 12;
      }) || null;
    };
    /* Пока выделение активно — пульсация обводки и мягкое появление/уход. */
    let selRaf = 0;
    const keepSelAlive = () => {
      if (selRaf) return;
      const step = () => {
        if (!shot || !shot.sel){ selRaf = 0; if (shot) draw(); return; }
        draw(); selRaf = requestAnimationFrame(step);
      };
      selRaf = requestAnimationFrame(step);
    };
    let lastC = null;
    canvas.addEventListener('pointerdown', e => {
      const raw = pt(e); const p = (mode || drag) ? raw : snap(raw);
      if (shot.tool === 'hand'){
        const h = handleAt(p);
        if (h && shot.sel){
          mode = h; last = p;
          shot._orig = { x:shot.sel.x||0, y:shot.sel.y||0, w:shot.sel.w||0, h:shot.sel.h||0, rot:shot.sel.rot||0, points: shot.sel.points ? shot.sel.points.map(q=>({x:q.x,y:q.y})) : null };
          keepSelAlive();
          canvas.setPointerCapture(e.pointerId);
          syncCursor(); draw(); return;
        }
        const s = hit(p);
        if (s){
          if (shot.sel !== s){ shot.sel = s; keepSelAlive(); }
          mode='grab'; grabbing=true; last=p; shot._grab = { sh:s }; canvas.setPointerCapture(e.pointerId); syncCursor(); draw(); return;
        }
        shot.sel = null;
        if (viewZoom > 1){ mode='pan'; panning = true; grabbing=true; syncCursor(); lastC={x:e.clientX,y:e.clientY}; canvas.setPointerCapture(e.pointerId); return; }
        draw(); return;
      }
      if (shot.tool === 'text'){
        const hitText = [...shot.shapes].reverse().find(sh => {
          if (sh.tool !== 'text') return false;
          const q = unrot(p, sh), b = bbox(sh);
          return q.x >= b.x - 6 && q.x <= b.x + b.w + 6 && q.y >= b.y - 6 && q.y <= b.y + b.h + 6;
        });
        inlineText(hitText ? { x:hitText.x, y:hitText.y } : p, hitText || null);
        return;
      }
      if (shot.tool === 'select'){
        /* Как в записи: клик оставляет пунктирную рамку элемента под курсором. */
        const hb = hoverCur ? { ...hoverCur } : (pickElementRect(e.clientX, e.clientY) || hoverRectAt(p));
        if (hb) shot.shapes.push({ tool:'select', x:hb.x, y:hb.y, w:hb.w, h:hb.h, color:'#4cc9f0' });
        draw(); return;
      }

      drag = p; const sh = startShape(p); shot.shapes.push(sh); shot.sel=null; canvas.setPointerCapture(e.pointerId); draw();
    });
    canvas.addEventListener('pointermove', e => {
      if (shot.tool === 'hand' && !mode && !drag){
        setHandHover(hit(pt(e)));
      } else if (handHover){ setHandHover(null); }
      if (shot.tool === 'select' && !mode && !drag){
        setHoverTarget(pickElementRect(e.clientX, e.clientY));
      }
      if (mode === 'pan' && lastC){
        panX += e.clientX - lastC.x; panY += e.clientY - lastC.y;
        /* Не даём утащить кадр целиком за пределы сцены. */
        const r = canvas.getBoundingClientRect();
        const limX = Math.max(120, r.width / 2), limY = Math.max(120, r.height / 2);
        panX = Math.max(-limX, Math.min(limX, panX));
        panY = Math.max(-limY, Math.min(limY, panY));
        lastC={x:e.clientX,y:e.clientY}; applyView(); return;
      }
      const raw=pt(e); const p=(mode||drag)?raw:snap(raw);
      if (mode === 'grab' && shot._grab){
        const s = shot._grab.sh, dx = p.x - last.x, dy = p.y - last.y;
        if (s.points) s.points = s.points.map(q=>({x:q.x+dx, y:q.y+dy}));
        s.x = (s.x||0) + dx; s.y = (s.y||0) + dy; last = p; draw(); return;
      }
      if (mode && shot.sel){ const s=shot.sel,o=shot._orig; if(mode==='move'){ s.x=o.x+(p.x-last.x); s.y=o.y+(p.y-last.y); if(s.points) s.points=s.points.map(q=>({x:q.x+(p.x-last.x),y:q.y+(p.y-last.y)})); }
        else if(mode==='rot'){ const b=bbox(s); s.rot=Math.atan2(p.y-(b.y+b.h/2),p.x-(b.x+b.w/2))+Math.PI/2; }
        else { const b=bbox(o); const q=unrot(p, s); if(mode==='se'){s.w=q.x-b.x;s.h=q.y-b.y;} if(mode==='nw'){s.x=q.x;s.y=q.y;s.w=b.x+b.w-q.x;s.h=b.y+b.h-q.y;} if(mode==='ne'){s.y=q.y;s.w=q.x-b.x;s.h=b.y+b.h-q.y;} if(mode==='sw'){s.x=q.x;s.w=b.x+b.w-q.x;s.h=q.y-b.y;} }
        draw(); return;
      }
      if (!drag) return; const sh=shot.shapes[shot.shapes.length-1]; if(!sh)return;
      if (sh.tool==='pen'){ sh.points.push(p); }
      else { sh.w=p.x-drag.x; sh.h=p.y-drag.y; }
      draw();
    });
    const end = () => { drag = null; mode=null; last=null; lastC=null; panning = false; grabbing = false; shot._grab = null; syncCursor(); shot.snapLines=null; draw(); };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointerleave', ()=>{ setHoverTarget(null); setHandHover(null); });
    const keys=e=>{ if(!e.ctrlKey&&!e.metaKey)return; if(e.key==='z'||e.key==='Z'){e.preventDefault();e.stopPropagation(); if(e.shiftKey)$('[data-cap-redo]',root).click(); else $('[data-cap-undo]',root).click();} else if(e.key==='y'||e.key==='Y'){e.preventDefault();e.stopPropagation();$('[data-cap-redo]',root).click();} };
    document.addEventListener('keydown',keys,true);
    /* Поле ввода текста совпадает по кеглю с тем, что печатается на снимке:
       пользователь видит ровно тот размер, который получится в кадре. */
    const inlineText = (p, editShape) => {
      const cr = canvas.getBoundingClientRect();
      const scale = cr.width / canvas.width;
      const sx = cr.left + p.x * scale, sy = cr.top + p.y * scale;
      const pxFor = fs => fs * (shot.guides.scale || 1) * scale;
      const baseFs = editShape ? (editShape.fs || TEXT_PT) : (shot.fontSize || TEXT_PT);
      let baseSize = baseFs;
      const textColor = editShape ? (editShape.color || shot.color) : shot.color;
      const original = editShape ? { ...editShape, runs: editShape.runs ? editShape.runs.map(r => ({ ...r })) : null } : null;
      if (editShape){
        const idx = shot.shapes.indexOf(editShape);
        if (idx >= 0) shot.shapes.splice(idx, 1);
        draw();
      }
      const fontPx = pxFor(baseFs);
      const fontCss = `700 ${fontPx}px ${TEXT_FONT}`;
      const inp = document.createElement('div');
      inp.className = 'cap-text-input';
      inp.contentEditable = 'true';
      inp.spellcheck = false;
      inp.dataset.placeholder = 'Текст';
      Object.assign(inp.style, {
        position:'fixed', left:sx+'px', top:sy+'px', zIndex:9000,
        display:'inline-block', whiteSpace:'pre', minWidth: Math.max(40, fontPx * 3.2) + 'px',
        background:'transparent', color:textColor, caretColor:textColor,
        border:'0', outline:'none', borderRadius:'0', padding:'0', margin:'0',
        font:fontCss, lineHeight:'1.2',
        textShadow:'0 1px 2px rgba(0,0,0,.25)'
      });
      document.body.appendChild(inp);
      if (editShape){
        const runs = editShape.runs && editShape.runs.length ? editShape.runs : [{ t: editShape.text || '', fs: editShape.fs || TEXT_PT }];
        runs.forEach(r => {
          const fs = r.fs || editShape.fs || TEXT_PT, t = r.t || '';
          if (Math.abs(fs - baseSize) < .01) inp.appendChild(document.createTextNode(t));
          else {
            const sp = document.createElement('span');
            sp.dataset.fs = String(fs);
            sp.style.fontSize = pxFor(fs) + 'px';
            sp.textContent = t;
            inp.appendChild(sp);
          }
        });
      }
      /* Смена размера без выделения перестраивает весь текст, с выделением —
         только выделенный фрагмент, сразу в поле ввода и в кадре. */
      const applySize = v => {
        const px = pxFor(v);
        const sel = window.getSelection();
        const inside = sel && sel.rangeCount && inp.contains(sel.getRangeAt(0).commonAncestorContainer);
        const range = inside ? sel.getRangeAt(0) : null;
        if (range && !range.collapsed){
          const frag = range.extractContents();
          const span = document.createElement('span');
          span.dataset.fs = String(v);
          span.style.fontSize = px + 'px';
          span.appendChild(frag);
          range.insertNode(span);
          const nr = document.createRange(); nr.selectNodeContents(span);
          sel.removeAllRanges(); sel.addRange(nr);
        } else {
          baseSize = v;
          inp.style.fontSize = px + 'px';
          const text = inp.textContent || '';
          inp.textContent = text;
          if (document.activeElement === inp && sel){
            const r = document.createRange(); r.selectNodeContents(inp); r.collapse(false);
            sel.removeAllRanges(); sel.addRange(r);
          }
        }
      };
      activeFontTarget = applySize;
      inp.addEventListener('paste', e => {
        e.preventDefault();
        const text = (e.clipboardData || window.clipboardData).getData('text/plain') || '';
        if (document.execCommand) document.execCommand('insertText', false, text);
      });
      const runsOf = () => {
        const out = [];
        const walk = (node, inheritedFs) => {
          if (node.nodeType === 3){
            const t = node.nodeValue || '';
            if (!t) return;
            const last = out[out.length - 1];
            if (last && last.fs === inheritedFs) last.t += t;
            else out.push({ t, fs: inheritedFs });
            return;
          }
          let fs = inheritedFs;
          if (node.nodeType === 1 && node.dataset && node.dataset.fs) fs = +node.dataset.fs || inheritedFs;
          node.childNodes.forEach(ch => walk(ch, fs));
        };
        walk(inp, baseSize);
        return out;
      };
      let fin = false;
      const done = cancel => {
        if (fin) return; fin = true;
        const runs = runsOf();
        const t = runs.map(r => r.t).join('').trim();
        if (activeFontTarget === applySize) activeFontTarget = null;
        inp.remove();
        if (cancel && original){ shot.shapes.push(original); draw(); return; }
        if (t){
          const base = original ? { ...original } : { tool:'text', x:p.x, y:p.y, color:textColor, width:shot.line, k: shot.guides.scale || 1 };
          shot.shapes.push({ ...base, tool:'text', text:t, runs, color:textColor, fs: baseSize });
        }
        draw();
      };
      inp.onblur = () => done(false);
      inp.onkeydown = e => {
        if (e.key === 'Enter'){ e.preventDefault(); done(false); }
        else if (e.key === 'Escape'){ e.preventDefault(); done(true); }
      };
      setTimeout(()=>{
        inp.focus();
        try {
          const r = document.createRange(); r.selectNodeContents(inp); r.collapse(false);
          const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
        } catch(err){}
      }, 0);
    };
    $('[data-cap-x]',root).onclick = close;
    let liveBusy = false;
    /* Live-снимок: кадр снимаем только сейчас — по ✓ (или «Вложить»),
       а нарисованные поверх приложения пометки накладываем уже на кадр. */
    const liveShot = async finish => {
      if (!live || liveBusy || !shot) return;
      liveBusy = true;
      const shapes = shot.shapes.slice();
      root.style.visibility = 'hidden';
      try {
        privacyOn(); await waitSettled();
        const frame = await grabFrame(waitCursorIdle);
        privacyOff();
        const out = document.createElement('canvas'); out.width = frame.width; out.height = frame.height;
        const x = out.getContext('2d'); x.drawImage(frame, 0, 0);
        const k = out.width / Math.max(1, innerWidth);
        const ky = out.height / Math.max(1, innerHeight);
        x.save(); x.scale(k, ky);
        shapes.forEach(sh => drawShape(x, sh));
        x.restore();
        const url = out.toDataURL('image/jpeg', .86);
        finish(url);
        close();
      } catch (e) { root.style.visibility = ''; captureError(e); }
      finally { liveBusy = false; }
    };
    $('[data-cap-save]',root).onclick = ()=>{
      if (live){ liveShot(url => download(url, 'audiowizard-shot-'+Date.now()+'.jpg')); return; }
      download(compose(), 'audiowizard-shot-'+Date.now()+'.jpg'); close();
    };
    const attach = $('[data-cap-attach]',root);
    if (attach) attach.onclick = ()=>{
      if (live){ liveShot(url => onAttach(dataUrlToFile(url, 'screenshot.jpg'))); return; }
      onAttach(dataUrlToFile(compose(), 'screenshot.jpg')); close();
    };
    /* Кроп: нажали ✂ → клики по кадру выделяют область → кнопка
       становится красной галочкой, и она обрезает. Раньше приходилось
       нажимать ту же кнопку второй раз, и это было неочевидно. */
    const cropBtn = $('[data-cap-crop]',root);
    const applyCropBtn = (() => {
      const b = document.createElement('button');
      b.dataset.capCropApply = '';
      b.title = 'Применить обрезку';
      b.setAttribute('aria-label', 'Применить обрезку');
      b.textContent = '✓';
      b.className = 'cap-crop-apply';
      b.hidden = true;
      cropBtn.after(b);
      b.onclick = () => applyCrop();
      return b;
    })();
    const syncCropBtn = () => {
      const on = shot.tool === 'crop';
      cropBtn.classList.toggle('on', on);
      applyCropBtn.hidden = !(on && shot.crop && shot.crop.w >= 4 && shot.crop.h >= 4);
    };
    cropBtn.onclick = () => {
      if (shot.tool === 'crop' && shot.crop){ applyCrop(); return; }
      shot.tool='crop'; shot.crop=null; canvas.style.cursor='crosshair'; if (toolbar) toolbar.setActive(''); syncCropBtn();
      toast('Обведите нужную область на кадре, затем нажмите «✓»','info');
    };
    canvas.addEventListener('pointerdown', e => {
      if (shot.tool !== 'crop') return;
      const p=pt(e); drag=p; shot.crop={x:p.x,y:p.y,w:0,h:0}; canvas.setPointerCapture(e.pointerId);
    }, true);
    canvas.addEventListener('pointermove', e => {
      if (shot.tool !== 'crop' || !drag) return; const p=pt(e); shot.crop={x:Math.min(drag.x,p.x),y:Math.min(drag.y,p.y),w:Math.abs(p.x-drag.x),h:Math.abs(p.y-drag.y)}; draw();
    }, true);
    canvas.addEventListener('pointerup', ()=>{ if(shot.tool==='crop'){ drag=null; syncCropBtn(); } }, true);
    /* Перезахват: тот же экран, свежий кадр — аннотации сбрасываем,
       чтобы они не «висели» на изменившейся картинке. */
    const recBtn = $('[data-cap-rec]', root);
    if (recBtn) recBtn.onclick = ()=>{ try { openRecord(()=>close()); } catch(e){} };
    function applyCrop(){
      if (!shot || !shot.base) return;
      const c=shot.crop; if(!c||c.w<4||c.h<4){toast('Сначала выделите область','warn');return;}
      const out=document.createElement('canvas'); out.width=Math.max(1,Math.round(c.w)); out.height=Math.max(1,Math.round(c.h)); out.getContext('2d').drawImage(shot.base,c.x,c.y,c.w,c.h,0,0,out.width,out.height);
      shot.base=out; shot.crop=null; shot.shapes=[]; canvas.width=out.width; canvas.height=out.height; draw(); toast('Кроп применён','ok'); shot.tool='hand'; setZoom(1); syncCropBtn();
    }
    function compose(){
      const out=document.createElement('canvas'); out.width=shot.base.width; out.height=shot.base.height; const x=out.getContext('2d'); x.drawImage(shot.base,0,0); shot.shapes.forEach(sh=>drawShape(x,sh));
      return out.toDataURL('image/jpeg', .86);
    }
    function close(){
      if (root.dataset.closing) return;
      root.dataset.closing = '1';
      document.removeEventListener('keydown',keys,true);
      if (toolbar) toolbar.cleanup();
      if (hoverRaf) cancelAnimationFrame(hoverRaf);
      root.classList.add('is-closing');
      const tools = root.querySelector('.cap-tools'); if (tools) tools.classList.add('is-hiding');
      root.style.pointerEvents = 'none';
      shot = null;
      setTimeout(() => root.remove(), 200);
    }
    if (live){ canvas.width = innerWidth; canvas.height = innerHeight; }
    else { canvas.width=base.width; canvas.height=base.height; }
    draw();
  }

  function openMenu() {
    openWinModal({ title:'Снимок экрана', icon:'app', narrow:true, locked:true, backdrop:true, backdropBlur:false,
      body:`<div class="stack" style="gap:10px">
        <p class="small muted" style="margin:0">Снимок приложения с автоматической маской баланса, заказов, людей и переписок. Маску можно отключить в профиле.</p>
        <button class="btn btn--soft" data-cap="shot">Сделать снимок</button>
        <button class="btn btn--ghost" data-cap="record">Записать экран</button>
        <p class="tiny faint" style="margin:0">В браузере система один раз спросит, что захватывать. В настольной сборке используется нативный захват.</p>
      </div>`,
      footer:'<button class="btn btn--ghost" data-x>Закрыть</button>',
      onMount:(m,c)=>{ m.querySelectorAll('[data-cap]').forEach(b=>b.onclick=()=>{ const mode=b.dataset.cap; c(); if(mode==='record') setTimeout(openRecord,0); else startShot(); }); m.querySelector('[data-x]').onclick=c; }
    });
  }

  function openRecord(onStart) {
    if (capturing || (shot && !onStart)){ notice('Сначала завершите текущий снимок','warn'); return; }
    if (rec && rec.stop){
      confirmModal({ title:'Запись уже идёт', text:'Остановить и сохранить текущую запись, затем начать новую?', okText:'Сохранить и начать новую', danger:true }).then(ok=>{ if(!ok) return; rec.stop(); setTimeout(openRecord, 700); });
      return;
    }
    openWinModal({ title:'Запись экрана', icon:'app', narrow:true, locked:true, backdrop:true, backdropBlur:false,
      body:`<div class="stack" style="gap:10px"><p class="small muted" style="margin:0">Браузер попросит выбрать вкладку или окно для записи. Конфиденциальные данные маскируются.</p><label class="check"><input type="checkbox" id="self-mic"><span class="box"></span><span>Записывать микрофон</span></label><p class="tiny faint" style="margin:0">Микрофон — единственное, на что система может попросить разрешение.</p></div>`,
      footer:'<button class="btn btn--ghost" data-x>Отмена</button><button class="btn btn--primary" data-start>Начать запись</button>',
      onMount:(m,c)=>{ m.querySelector('[data-x]').onclick=c; m.querySelector('[data-start]').onclick=()=>{ const mic=!!m.querySelector('#self-mic').checked; c(); if (onStart) onStart(); startSelfRecording(mic); }; }
    });
  }

  /* Снимаем маску не только с найденного узла, но и со всех скрытых
     предков и потомков внутри него: иначе родительский фильтр продолжает
     размывать элемент, и «раскрыть только это» визуально не срабатывает. */
  const revealOnly = node => {
    if (!node) return;
    [...document.querySelectorAll(PRIVACY_SELECTORS.join(','))].forEach(el => {
      if (el === node || el.contains(node) || node.contains(el)){
        el.style.setProperty('filter','none','important');
        el.style.setProperty('user-select','auto','important');
      }
    });
  };
  function askReveal(target, openedBy){
    openModal({ title:'Раскрыть данные?', narrow:true, modalClass:'cap-privacy-modal',
      body:'<p class="small muted">На записи/снимке этот элемент скрыт. Раскрыть только его или все заблюренные данные?</p>',
      footer:'<button class="btn btn--ghost" type="button" data-cap-cancel>Оставить скрытым</button><button class="btn btn--soft" type="button" data-cap-only>Только это</button><button class="btn btn--danger" type="button" data-cap-all>Все данные</button>',
      onMount:(m,c)=>{
        const only = () => { revealOnly(target); c(); };
        m.querySelector('[data-cap-cancel]').onclick=c;
        m.querySelector('[data-cap-only]').onclick=only;
        m.querySelector('[data-cap-all]').onclick=()=>{ document.body.classList.remove('capture-privacy'); c(); };
      }
    });
  }

  async function startSelfRecording(mic){
    if (rec) { notice('Запись уже идёт','warn'); return; }
    if (capturing || shot) { notice('Сначала завершите текущий снимок','warn'); return; }
    capturing = true;
    try {
      privacyOn(); document.body.classList.add('is-recording');
      const stream = await navigator.mediaDevices.getDisplayMedia({ video:{frameRate:24,displaySurface:'browser'}, audio:false, preferCurrentTab:true });
      const video = el('video'); video.muted=true; video.playsInline=true; video.srcObject=stream;
      await new Promise((res,rej)=>{ video.onloadedmetadata=res; video.onerror=rej; setTimeout(res,1200); });
      await video.play();
      const vw=video.videoWidth||innerWidth*devicePixelRatio, vh=video.videoHeight||innerHeight*devicePixelRatio;
      document.querySelectorAll('.cap-rec-live,.cap-rec-bar').forEach(n=>n.remove());
      const root=el('div','cap-rec-live'); root.innerHTML='<canvas class="cap-anno"></canvas><div class="cap-tools cap-rec-tools">' + annotToolsHtml() + '</div>';
      document.body.appendChild(root);
      const anno=$('.cap-anno',root); anno.width=innerWidth*devicePixelRatio; anno.height=innerHeight*devicePixelRatio; anno.style.width=innerWidth+'px'; anno.style.height=innerHeight+'px';
      const actx=anno.getContext('2d'); let tool='cursor', shapes=[], redo=[], drawing=null, drawColor='#ff5c5c', drawFontSize=22;
      /* Кадр записи ограничен 1440×900: интерфейс остаётся читаемым, а вес
         видео падает в разы — полноразмерный Retina-холст давал ~13 МБ за 20 с. */
      const k=Math.min(1,1440/vw,900/vh);
      const cw=Math.max(2,Math.round(vw*k/2)*2), chh=Math.max(2,Math.round(vh*k/2)*2);
      const canvas=document.createElement('canvas'); canvas.width=cw; canvas.height=chh; const ctx=canvas.getContext('2d');
      const out=canvas.captureStream(24); let micStream=null;
      /* Дорожка видео из холста — нужна, чтобы просить у потока кадр
         вручную: иначе в моменты паузы отрисовки MediaRecorder обрывает
         запись на зуме. */
      const vTrack = out.getVideoTracks && out.getVideoTracks()[0];
      /* Волна-капелька от клика и наезд камеры на выбранную область —
         одноместные состояния записи, живут вне разметки. */
      let ripples = [], zoom = null;
      if (mic){ try { micStream=await navigator.mediaDevices.getUserMedia({audio:true}); micStream.getAudioTracks().forEach(t=>out.addTrack(t)); } catch(e){ notice('Микрофон недоступен — запись без звука','warn'); } }
      const mp4Types=['video/mp4;codecs=avc1.42E01E','video/mp4;codecs=avc1.42001E','video/mp4;codecs=avc1','video/mp4']; const webm=MediaRecorder.isTypeSupported('video/webm;codecs=vp9')?'video/webm;codecs=vp9':'video/webm'; const mime=mp4Types.find(t=>MediaRecorder.isTypeSupported(t))||webm; const ext=mime.includes('mp4')?'mp4':'webm'; const chunks=[]; const mr=new MediaRecorder(out,{mimeType:mime,videoBitsPerSecond:1400000,audioBitsPerSecond:64000});
      mr.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      const bar=el('div','cap-rec-bar','<b>● Запись</b><span class="cap-rec-time">00:00</span><button class="btn btn--ghost btn--sm" data-recsnap>Снимок</button><button class="btn btn--ghost btn--sm" data-rzoom>Зум</button><button class="btn btn--ghost btn--sm" data-pause>Пауза</button><button class="btn btn--ghost btn--sm" data-cancel title="Прервать запись без сохранения">Отменить</button><button class="btn btn--danger btn--sm" data-stop>Остановить</button>'); document.body.appendChild(bar);
      const drawShapes=(c,scale=1)=>{ shapes.forEach(sh=>{ c.save(); c.strokeStyle=sh.color||'#ff5c5c';c.fillStyle=c.strokeStyle;c.lineWidth=4*scale;c.lineCap='round';c.lineJoin='round'; if(sh.tool==='rect'||sh.tool==='select'){if(sh.tool==='select')c.setLineDash([7*scale,4*scale]);c.strokeRect(sh.x*scale,sh.y*scale,sh.w*scale,sh.h*scale);} else if(sh.tool==='ellipse'){c.beginPath();c.ellipse((sh.x+sh.w/2)*scale,(sh.y+sh.h/2)*scale,Math.abs(sh.w/2)*scale,Math.abs(sh.h/2)*scale,0,0,Math.PI*2);c.stroke();} else if(sh.tool==='arrow'){const ex=(sh.x+sh.w)*scale,ey=(sh.y+sh.h)*scale;c.beginPath();c.moveTo(sh.x*scale,sh.y*scale);c.lineTo(ex,ey);c.stroke();const a=Math.atan2(sh.h,sh.w),l=16*scale;c.beginPath();c.moveTo(ex,ey);c.lineTo(ex-l*Math.cos(a-.5),ey-l*Math.sin(a-.5));c.moveTo(ex,ey);c.lineTo(ex-l*Math.cos(a+.5),ey-l*Math.sin(a+.5));c.stroke();} else if(sh.tool==='pen'){c.beginPath();sh.points.forEach((p,i)=>i?c.lineTo(p.x*scale,p.y*scale):c.moveTo(p.x*scale,p.y*scale));c.stroke();} else if(sh.tool==='text'){c.textBaseline='top';if(sh.runs&&sh.runs.length){let tx=sh.x*scale;sh.runs.forEach(r=>{const fs=(r.fs||sh.fs||22)*scale;c.font=`700 ${fs}px ${TEXT_FONT}`;c.fillText(r.t||'',tx,sh.y*scale);tx+=c.measureText(r.t||'').width;});}else{c.font=`700 ${(sh.fs || 22) * scale}px ${TEXT_FONT}`;c.fillText(sh.text||'',sh.x*scale,sh.y*scale);}} c.restore(); }); };
      let hoverBox = null, hoverTarget = null, hoverCur = null, hoverAlpha = 0, hoverRaf = 0;
      let handHover = null, handHoverA = 0, handHoverRaf = 0;
      const shapeBox = sh => {
        if (sh.tool === 'pen' && sh.points && sh.points.length){
          const xs = sh.points.map(p=>p.x), ys = sh.points.map(p=>p.y);
          return { x:Math.min(...xs), y:Math.min(...ys), w:Math.max(...xs)-Math.min(...xs), h:Math.max(...ys)-Math.min(...ys) };
        }
        if (sh.tool === 'text'){
          const m = document.createElement('canvas').getContext('2d');
          let w = 0, fs = sh.fs || 22;
          if (sh.runs && sh.runs.length){
            sh.runs.forEach(r => {
              const rf = r.fs || sh.fs || 22;
              m.font = `700 ${rf}px ${TEXT_FONT}`;
              w += m.measureText(r.t || '').width;
              fs = Math.max(fs, rf);
            });
          } else {
            m.font = `700 ${fs}px ${TEXT_FONT}`;
            w = m.measureText(sh.text || '').width;
          }
          return { x:sh.x||0, y:sh.y||0, w:Math.max(24, w), h:Math.max(18, fs * 1.25) };
        }
        const x = sh.x || 0, y = sh.y || 0, w = sh.w || 0, h = sh.h || 0;
        return { x:Math.min(x, x + w), y:Math.min(y, y + h), w:Math.abs(w), h:Math.abs(h) };
      };
      const redraw=()=>{
        actx.clearRect(0,0,anno.width,anno.height);
        actx.save(); actx.scale(devicePixelRatio,devicePixelRatio);
        drawShapes(actx,1);
        if (handHover && handHoverA > .01 && tool === 'hand'){
          const b = shapeBox(handHover), pd = 4;
          actx.save();
          actx.globalAlpha = handHoverA * .9;
          actx.fillStyle = 'rgba(76,201,240,.12)';
          actx.strokeStyle = 'rgba(76,201,240,.9)';
          actx.lineWidth = 1.5;
          actx.beginPath();
          if (actx.roundRect) actx.roundRect(b.x-pd, b.y-pd, b.w+pd*2, b.h+pd*2, 6); else actx.rect(b.x-pd, b.y-pd, b.w+pd*2, b.h+pd*2);
          actx.fill(); actx.stroke(); actx.restore();
        }
        /* Рамка кропа зума: видно, какая область попадёт в кадр. */
        if (zoom){ actx.save(); actx.strokeStyle='#4cc9f0'; actx.lineWidth=2; actx.setLineDash([7,4]); actx.strokeRect(zoom.x,zoom.y,zoom.w,zoom.h); actx.restore(); }
        if (hoverBox){ actx.save(); actx.globalAlpha = hoverAlpha; actx.strokeStyle='#4cc9f0'; actx.lineWidth=2; actx.setLineDash([7,4]); actx.strokeRect(hoverBox.x,hoverBox.y,hoverBox.w,hoverBox.h); actx.restore(); }
        actx.restore();
      };
      const stepHover = () => {
        hoverRaf = 0; if (!rec) return;
        const tgt = hoverTarget;
        if (!tgt){
          if (hoverAlpha > 0.02){ hoverAlpha = Math.max(0, hoverAlpha - 0.14); hoverBox = hoverCur; redraw(); hoverRaf = requestAnimationFrame(stepHover); }
          else { hoverAlpha = 0; hoverCur = null; hoverBox = null; redraw(); }
          return;
        }
        if (!hoverCur) hoverCur = { ...tgt };
        else ['x','y','w','h'].forEach(k => { hoverCur[k] += (tgt[k] - hoverCur[k]) * 0.3; });
        hoverAlpha = Math.min(1, hoverAlpha + 0.18);
        hoverBox = hoverCur; redraw();
        const done = ['x','y','w','h'].every(k => Math.abs(tgt[k] - hoverCur[k]) < 0.35) && hoverAlpha >= 1;
        if (done){ hoverCur = { ...tgt }; hoverBox = hoverCur; hoverAlpha = 1; redraw(); }
        else hoverRaf = requestAnimationFrame(stepHover);
      };
      const setHoverTarget = r => {
        const same = (!r && !hoverTarget) || (r && hoverTarget && Math.abs(r.x-hoverTarget.x)<0.5 && Math.abs(r.y-hoverTarget.y)<0.5 && Math.abs(r.w-hoverTarget.w)<0.5 && Math.abs(r.h-hoverTarget.h)<0.5);
        if (same) return;
        hoverTarget = r;
        if (!hoverRaf) hoverRaf = requestAnimationFrame(stepHover);
      };
      const stepHandHover = () => {
        handHoverRaf = 0; if (!rec) return;
        if (handHover && tool === 'hand' && !dragShape){
          handHoverA = Math.min(1, handHoverA + .16); redraw();
          if (handHoverA < 1) handHoverRaf = requestAnimationFrame(stepHandHover);
        } else {
          handHoverA = Math.max(0, handHoverA - .16);
          if (handHoverA > .01){ redraw(); handHoverRaf = requestAnimationFrame(stepHandHover); }
          else { handHover = null; handHoverA = 0; redraw(); }
        }
      };
      const setHandHover = s => {
        if (s === handHover) return;
        handHover = s;
        if (!handHoverRaf) handHoverRaf = requestAnimationFrame(stepHandHover);
      };
      let busy=false;
      /* Кадр записи: камера (наезд) → рисунки → волны от кликов. */
      const paintRipple = (c, r, scale) => {
        const age = (performance.now() - r.t) / 520;
        if (age >= 1) return;
        const k = scale;
        c.save();
        c.globalAlpha = (1 - age) * .85;
        c.strokeStyle = '#4cc9f0';
        c.lineWidth = 3 * k;
        c.beginPath();
        c.ellipse(r.x*k, r.y*k, (10 + age * 34) * k, (10 + age * 34) * k * .62, 0, 0, Math.PI * 2);
        c.stroke();
        /* Капля: точка в месте клика, чуть темнее к краю. */
        c.globalAlpha = Math.max(0, 1 - age * .7) * .9;
        c.fillStyle = '#4cc9f0';
        c.beginPath(); c.arc(r.x*k, r.y*k, Math.max(3.5, 7 - age * 3) * k, 0, Math.PI * 2); c.fill();
        c.restore();
      };
      /* Кадр прямо из видеопотока: после возврата с зума на холсте может
         лежать старая картинка, поэтому снимок берём свежий. */
      const freshFrame = () => {
        const c = document.createElement('canvas');
        c.width = canvas.width; c.height = canvas.height;
        const g = c.getContext('2d');
        if (video && video.videoWidth) g.drawImage(video, 0, 0, c.width, c.height);
        else g.drawImage(canvas, 0, 0);
        paintCursor(g, c.width, c.height);
        return c;
      };
      const pump=()=>{
        if(!mr||mr.state==='inactive'||mr.state==='paused') return;
        ripples = ripples.filter(r => performance.now() - r.t < 520);
        if (zoom){
          /* Плавный наезд: к центру выбранной области, 520 мс с easing. */
          const p = Math.min(1, (performance.now() - zoom.t0) / 520);
          const e = 1 - Math.pow(1 - p, 3);
          /* Кроп в координатах видео: рамка нарисована в CSS-пикселях,
             а video.videoWidth — в пикселях кадра (Retina ×2), поэтому
             без пересчёта кадр уезжал за холст и запись «замирала». */
          const kx = vw / Math.max(1, innerWidth), ky = vh / Math.max(1, innerHeight);
          const cx = (zoom.x + zoom.w / 2) * kx, cy = (zoom.y + zoom.h / 2) * ky;
          const z = 1 + (zoom.k - 1) * e;
          ctx.save();
          ctx.translate(canvas.width / 2, canvas.height / 2);
          ctx.scale(z, z);
          ctx.translate(-cx * (canvas.width / vw), -cy * (canvas.height / vh));
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          ctx.restore();
        } else {
          ctx.drawImage(video,0,0,canvas.width,canvas.height);
        }
        drawShapes(ctx,canvas.width/innerWidth);
        ripples.forEach(r => paintRipple(ctx, r, canvas.width / innerWidth));
        /* captureStream(24) сам берёт кадр с холста по таймеру — и пока
           «Зум» только существует, картинка на мгновение не менялась,
           поток считал её статичной и MediaRecorder обрывал запись.
           Нативный requestFrame держит дорожку живой на каждом кадре. */
        try { if (vTrack && typeof vTrack.requestFrame === 'function') vTrack.requestFrame(); } catch(e){}
      };
      mr.start(500); const tick=setInterval(pump,41); pump();
      /* Счётчик идёт только пока запись активна: на паузе время замирает. */
      let recAccum=0, recRun=Date.now();
      const paintRecTime=()=>{
        const elapsed=recAccum + (recRun==null ? 0 : Date.now()-recRun);
        const s=Math.floor(elapsed/1000);
        const tm=$('.cap-rec-time',bar);
        if(tm) tm.textContent=String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
      };
      paintRecTime();
      const timer=setInterval(paintRecTime,250);
      const stop=()=>{ if(!rec) return; clearInterval(tick); clearInterval(timer); mr.stop(); };
      $('[data-stop]',bar).onclick=stop;
      const hitShapeAt = (x, y) => {
        for (let i = shapes.length - 1; i >= 0; i--){
          const sh = shapes[i]; if (!sh) continue;
          const b = shapeBox(sh);
          if (x >= b.x - 6 && x <= b.x + b.w + 6 && y >= b.y - 6 && y <= b.y + b.h + 6) return sh;
        }
        return null;
      };
      const recInlineText = (p, editShape) => {
        const original = editShape ? { ...editShape, runs: editShape.runs ? editShape.runs.map(r => ({ ...r })) : null } : null;
        if (editShape){
          const idx = shapes.indexOf(editShape);
          if (idx >= 0) shapes.splice(idx, 1);
          redraw();
        }
        let baseSize = editShape ? (editShape.fs || drawFontSize) : drawFontSize;
        const textColor = editShape ? (editShape.color || drawColor) : drawColor;
        const fontCss = v => `700 ${v}px ${TEXT_FONT}`;
        const inp = document.createElement('div');
        inp.className = 'cap-text-input';
        inp.contentEditable = 'true'; inp.spellcheck = false; inp.dataset.placeholder = 'Текст';
        Object.assign(inp.style, {
          position:'fixed', zIndex:10000, left:p.x+'px', top:p.y+'px',
          display:'inline-block', whiteSpace:'pre', minWidth:Math.max(90, baseSize * 3.2)+'px',
          background:'transparent', color:textColor, caretColor:textColor,
          border:'0', outline:'none', padding:'0', margin:'0',
          font:fontCss(baseSize), lineHeight:'1.2'
        });
        document.body.appendChild(inp);
        if (editShape){
          const runs = editShape.runs && editShape.runs.length ? editShape.runs : [{ t: editShape.text || '', fs: editShape.fs || drawFontSize }];
          runs.forEach(r => {
            const fs = r.fs || editShape.fs || drawFontSize, t = r.t || '';
            if (Math.abs(fs - baseSize) < .01) inp.appendChild(document.createTextNode(t));
            else { const sp = document.createElement('span'); sp.dataset.fs = String(fs); sp.style.fontSize = fs + 'px'; sp.textContent = t; inp.appendChild(sp); }
          });
        }
        const applyFs = v => {
          const sel = window.getSelection();
          const inside = sel && sel.rangeCount && inp.contains(sel.getRangeAt(0).commonAncestorContainer);
          const range = inside ? sel.getRangeAt(0) : null;
          if (range && !range.collapsed){
            const frag = range.extractContents();
            const span = document.createElement('span');
            span.dataset.fs = String(v); span.style.fontSize = v + 'px'; span.appendChild(frag);
            range.insertNode(span);
            const nr = document.createRange(); nr.selectNodeContents(span);
            sel.removeAllRanges(); sel.addRange(nr);
          } else {
            baseSize = v;
            inp.style.fontSize = v + 'px';
            const text = inp.textContent || '';
            inp.textContent = text;
            if (document.activeElement === inp && sel){
              const r = document.createRange(); r.selectNodeContents(inp); r.collapse(false);
              sel.removeAllRanges(); sel.addRange(r);
            }
          }
        };
        activeFontTarget = applyFs;
        inp.addEventListener('paste', e => {
          e.preventDefault();
          const text = (e.clipboardData || window.clipboardData).getData('text/plain') || '';
          if (document.execCommand) document.execCommand('insertText', false, text);
        });
        const runsOf = () => {
          const out = [];
          const walk = (node, inheritedFs) => {
            if (node.nodeType === 3){
              const t = node.nodeValue || ''; if (!t) return;
              const last = out[out.length - 1];
              if (last && last.fs === inheritedFs) last.t += t; else out.push({ t, fs: inheritedFs });
              return;
            }
            let fs = inheritedFs;
            if (node.nodeType === 1 && node.dataset && node.dataset.fs) fs = +node.dataset.fs || inheritedFs;
            node.childNodes.forEach(ch => walk(ch, fs));
          };
          walk(inp, baseSize);
          return out;
        };
        setTimeout(()=>{
          inp.focus();
          try {
            const r = document.createRange(); r.selectNodeContents(inp); r.collapse(false);
            const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
          } catch(err){}
        }, 0);
        let fin = false;
        const done = cancel => {
          if (fin) return; fin = true;
          if (activeFontTarget === applyFs) activeFontTarget = null;
          const runs = runsOf();
          const v = runs.map(r => r.t).join('').trim();
          inp.remove();
          if (cancel && original){ shapes.push(original); redraw(); return; }
          if (v){
            if (original) shapes.push({ ...original, text: v, runs, fs: baseSize, color: textColor });
            else shapes.push({ tool:'text', x:p.x, y:p.y, text:v, runs, color:textColor, fs: baseSize });
          }
          redraw();
        };
        inp.onblur = () => done(false);
        inp.onkeydown = ev => {
          if (ev.key === 'Enter'){ ev.preventDefault(); done(false); }
          else if (ev.key === 'Escape'){ ev.preventDefault(); done(true); }
        };
      };
      let dragShape = null;
      const recToolbar = wireAnnotTools(root, {
        getTool:()=>tool,
        setTool:t=>{ tool=t; anno.style.pointerEvents=(t==='cursor')?'none':'auto'; anno.style.cursor = t==='hand' ? 'grab' : (t==='cursor' ? 'default' : 'crosshair'); if (t!=='select') setHoverTarget(null); if (t!=='hand') setHandHover(null); },
        getColor:()=>drawColor,
        setColor:c=>{ drawColor=c; },
        getFontSize:()=>drawFontSize,
        setFontSize:v=>{ drawFontSize=v; },
        undo:()=>{ if(shapes.length){ redo.push(shapes.pop()); redraw(); } },
        redo:()=>{ if(redo.length){ shapes.push(redo.pop()); redraw(); } },
        clear:()=>{ shapes=[]; redo=[]; redraw(); }
      });
      const pt=e=>({x:e.clientX,y:e.clientY});
      /* Клик видно на видео: короткая волна-капелька в точке нажатия,
         даже когда инструмент — «Курсор» и событие уходит в приложение. */
      window.addEventListener('pointerdown', e => {
        if (!rec) return;
        if (e.target.closest && e.target.closest('.cap-rec-bar,.cap-rec-live,.cap-tools,.cap-editor,.modal-mask')) return;
        ripples.push({ x:e.clientX, y:e.clientY, t:performance.now() });
      }, true);
      /* Наезд камеры на область: кроп-рамкой в режиме «Обрезать». */
      const applyZoom = box => {
        if (!box) return;
        zoom = { ...box, t0: performance.now(), k: Math.max(1.6, Math.min(6, innerWidth / Math.max(80, box.w))) };
        redraw();
        notice('Наезд камеры — сброс повторным нажатием «Зум»','info');
      };
      const zbtn = $('[data-rzoom]', bar);
      const startZoomPick = () => {
        if (zoom){ zoom = null; zbtn.classList.remove('on'); redraw(); return; }
        /* Любое нажатие запускает новое выделение. Раньше сюда срабатывало
           и нажатие по самой кнопке «Зум»: выделение начиналось в точке
           кнопки в панели, панель исчезала из-под пальца, и pointerup
           не приходил — запись «замирала». Кнопку и панель пропускаем. */
        let box = null, start = null;
        const pickMove = e => { if (!start) return; box = { x:Math.min(start.x,e.clientX), y:Math.min(start.y,e.clientY), w:Math.abs(e.clientX-start.x), h:Math.abs(e.clientY-start.y) }; pickDraw(); };
        const pickDown = e => {
          if (e.target && e.target.closest && e.target.closest('.cap-rec-bar')) return;
          start = { x:e.clientX, y:e.clientY };
          box = { x:start.x, y:start.y, w:0, h:0 };
        };
        const pickUp = () => {
          window.removeEventListener('pointermove', pickMove, true);
          window.removeEventListener('pointerup', pickUp, true);
          window.removeEventListener('pointercancel', pickUp, true);
          window.removeEventListener('pointerdown', pickDown, true);
          pickCv.remove();
          if (box && box.w > 40 && box.h > 40){ applyZoom(box); zbtn.classList.add('on'); }
          else notice('Область слишком мала — выделите её заново','warn');
        };
        const ov = el('div', 'cap-zoom-pick');
        const pickCv = el('canvas');
        pickCv.style.cssText = 'position:fixed;inset:0;z-index:9600;cursor:crosshair;width:100vw;height:100vh';
        ov.appendChild(pickCv);
        document.body.appendChild(pickCv);
        const pctx = pickCv.getContext('2d');
        pickCv.width = innerWidth; pickCv.height = innerHeight;
        const pickDraw = () => {
          pctx.clearRect(0,0,innerWidth,innerHeight);
          pctx.fillStyle = 'rgba(8,10,16,.35)'; pctx.fillRect(0,0,innerWidth,innerHeight);
          if (box && box.w > 0 && box.h > 0){ pctx.clearRect(box.x, box.y, box.w, box.h); pctx.strokeStyle = '#4cc9f0'; pctx.lineWidth = 2; pctx.setLineDash([6,4]); pctx.strokeRect(box.x, box.y, box.w, box.h); }
        };
        window.addEventListener('pointerdown', pickDown, true);
        window.addEventListener('pointermove', pickMove, true);
        window.addEventListener('pointerup', pickUp, true);
        window.addEventListener('pointercancel', pickUp, true);
        pickDraw();
      };
      anno.addEventListener('pointerdown',e=>{ if(tool==='cursor')return; if(tool==='hand'){ const s=hitShapeAt(e.clientX,e.clientY); if(s){ dragShape={ sh:s, sx:e.clientX, sy:e.clientY, x:s.x||0, y:s.y||0, pts:s.points?s.points.map(p=>({x:p.x,y:p.y})):null }; anno.style.cursor='grabbing'; try{ anno.setPointerCapture(e.pointerId); }catch(err){} } return; } const p=pt(e); if(tool==='select'){ const list=document.elementsFromPoint(e.clientX,e.clientY).filter(el=>!el.closest('.cap-rec-live,.cap-rec-bar,.cap-tools')); const t=list.find(el=>el && el!==document.documentElement && el!==document.body); if(!t)return; const r=t.getBoundingClientRect(); shapes.push({tool:'select',x:r.left,y:r.top,w:r.width,h:r.height,color:'#4cc9f0'}); redraw(); return; } if(tool==='text'){ e.preventDefault(); const hitText=[...shapes].reverse().find(sh=>{ if(sh.tool!=='text') return false; const b=shapeBox(sh); return p.x>=b.x-6&&p.x<=b.x+b.w+6&&p.y>=b.y-6&&p.y<=b.y+b.h+6; }); recInlineText(hitText?{x:hitText.x,y:hitText.y}:p, hitText||null); return;} drawing={tool,x:p.x,y:p.y,w:0,h:0,points:[p],color:drawColor}; shapes.push(drawing); });
      anno.addEventListener('pointermove',e=>{
        if (dragShape){
          const d = dragShape, dx = e.clientX - d.sx, dy = e.clientY - d.sy;
          d.sh.x = d.x + dx; d.sh.y = d.y + dy;
          if (d.pts) d.sh.points = d.pts.map(p=>({x:p.x+dx, y:p.y+dy}));
          redraw(); return;
        }
        if (tool==='hand' && !drawing){ setHandHover(hitShapeAt(e.clientX, e.clientY)); }
        else if (handHover){ setHandHover(null); }
        if (tool==='select' && !drawing){
          const list=document.elementsFromPoint(e.clientX,e.clientY).filter(el=>!el.closest('.cap-rec-live,.cap-rec-bar,.cap-tools'));
          const t=list.find(el=>el && el!==document.documentElement && el!==document.body);
          const r=t?t.getBoundingClientRect():null;
          setHoverTarget(r?{x:r.left,y:r.top,w:r.width,h:r.height}:null);
        } else if (!drawing && hoverTarget){ setHoverTarget(null); }
        if(!drawing)return;const p=pt(e);drawing.w=p.x-drawing.x;drawing.h=p.y-drawing.y;drawing.points.push(p);redraw();});
      anno.addEventListener('pointerleave',()=>{ if (tool==='select') setHoverTarget(null); setHandHover(null); });
      const endRecDraw = ()=>{ drawing=null; if (dragShape){ dragShape=null; if (tool==='hand') anno.style.cursor='grab'; } };
      anno.addEventListener('pointerup',endRecDraw);
      anno.addEventListener('pointercancel',endRecDraw);
      /* Снимок во время записи сразу сохраняется файлом, без второй панели:
         запись продолжается, кадр учитывает текущий зум. */
      $('[data-recsnap]', bar).onclick = () => {
        /* Свежий кадр из видеопотока, а не последний отрисованный на холсте:
           иначе при возврате с зума остаётся старая картинка. */
        const c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height;
        const cx0 = c.getContext('2d');
        const fresh = freshFrame();
        if (zoom){
          const kx = vw / Math.max(1, innerWidth), ky = vh / Math.max(1, innerHeight);
          const cx = (zoom.x + zoom.w / 2) * kx, cy = (zoom.y + zoom.h / 2) * ky;
          cx0.save();
          cx0.translate(c.width / 2, c.height / 2); cx0.scale(zoom.k, zoom.k);
          cx0.translate(-cx * (c.width / vw), -cy * (c.height / vh));
          cx0.drawImage(fresh, 0, 0, c.width, c.height);
          cx0.restore();
        } else {
          cx0.drawImage(fresh, 0, 0);
        }
        download(c.toDataURL('image/jpeg', .86), 'audiowizard-shot-'+Date.now()+'.jpg');
        notice('Снимок сохранён','ok');
      };
      $('[data-rzoom]', bar).onclick = startZoomPick;
      /* cancelled = прервать без сохранения: чанки выбрасываем, файл не
         скачиваем. Ждём события stop, иначе захват завершится раньше нас. */
      let cancelled = false;
      const finalStop=()=>{ clearInterval(tick); clearInterval(timer); if(rec) rec.zoomOn = false; if(mr.state!=='inactive') mr.stop(); };
      const cancelRec=()=>{
        if (!rec) return;
        cancelled = true;
        notice('Запись отменена — файл не сохранён','info');
        finalStop();
      };
      const cleanup = ()=>{
        try { if (recToolbar) recToolbar.cleanup(); } catch(e){}
        if (hoverRaf) { cancelAnimationFrame(hoverRaf); hoverRaf = 0; }
        zoom = null; ripples = [];
        if (micStream) micStream.getTracks().forEach(t=>t.stop());
        stream.getTracks().forEach(t=>t.stop());
        privacyOff(); document.body.classList.remove('is-recording');
        if (rec && rec.reveal) document.removeEventListener('click', rec.reveal, true);
        root.classList.add('is-closing'); bar.classList.add('is-hiding');
        const rt = root.querySelector('.cap-tools'); if (rt) rt.classList.add('is-hiding');
        root.style.pointerEvents = 'none';
        setTimeout(() => { root.remove(); bar.remove(); }, 200);
        rec = null;
        /* Сервисный флаг загрузки снимается здесь же: раньше он оставался
           true после записи, и следующий снимок/запись отвечали «уже идёт». */
        capturing = false;
      };
      mr.onstop=()=>{
        if (!cancelled){
          const blob=new Blob(chunks,{type:mime});
          const a=document.createElement('a'); a.href=URL.createObjectURL(blob);
          a.download='audiowizard-recording-'+Date.now()+'.'+ext;
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(()=>URL.revokeObjectURL(a.href),1000);
          notice('Запись сохранена','ok');
        }
        cleanup();
      };
      /* Клик по скрытому элементу и по самой плашке открывает один и тот же
         диалог. Раскрываем самый внешний скрытый узел вокруг точки клика. */
      const reveal = e => {
        if (!document.body.classList.contains('capture-privacy')) return;
        if (e.target.closest && e.target.closest('.modal-mask,.cap-editor,.cap-rec-bar,.cap-tools,.cap-privacy-pill')) return;
        const t = privacyTargetOf(e.target);
        if (!t) return;
        e.preventDefault(); e.stopPropagation();
        askReveal(t);
      };
      document.addEventListener('click', reveal, true);
      rec={mr, reveal};
      // Keep a reliable stop that doesn't depend on the closure's rec check.
      $('[data-stop]',bar).onclick=finalStop;
      $('[data-pause]',bar).onclick=()=>{
        if(mr.state==='recording'){ mr.pause(); recAccum += Date.now()-recRun; recRun=null; paintRecTime(); $('[data-pause]',bar).textContent='Продолжить'; }
        else if(mr.state==='paused'){ recRun=Date.now(); mr.resume(); paintRecTime(); $('[data-pause]',bar).textContent='Пауза'; }
      };
      rec.stop=finalStop;
      const cancelBtn = $('[data-cancel]',bar);
      if (cancelBtn) cancelBtn.onclick = cancelRec;
    } catch(e){ privacyOff(); document.body.classList.remove('is-recording'); capturing = false; captureError(e); }
  }

  window.CaptureStudio = { open:openMenu, shot:startShot, shotToFile:(cb)=>startShot('shot',cb), record:openRecord };
})();
