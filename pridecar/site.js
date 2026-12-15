(() => {
  /* ===== Настройки. Номер WhatsApp меняется здесь и подставляется во все кнопки ===== */
  const WHATSAPP = '996508991000';
  const LIVE = 'https://andreyyourchenko.com/pridecar/';
  /* Строки, которые подставляет скрипт, приходят со страницы на её языке (window.PCT); ниже — русские на случай, если их нет */
  const T = Object.assign({
    hello: 'Здравствуйте! Хочу узнать стоимость работ для своей машины.', ask: 'Здравствуйте! Прошу рассчитать стоимость.',
    svc: 'Услуги: ', car: 'Автомобиль: ', when: 'Когда: ', src: 'Источник: ',
    empty: 'Пока ничего не отмечено. Можно отправить и так: остальное уточним в чате.',
    mapHint: 'Нажмите, чтобы двигать карту', mapTitle: 'Карта 2ГИС: PrideCar, улица Абсамата Масалиева, 246а',
    cbPhone: 'Напишите номер телефона: по нему перезвоним.', cbSending: 'Отправляем…',
    cbOk: 'Заявка принята. Перезвоним в рабочее время: каждый день с 10:00 до 20:00.',
    cbFail: 'С сайта заявка не ушла. Отправьте номер в WhatsApp: сообщение уже набрано.', cbWa: 'Отправить номер в WhatsApp', cbCall: 'или позвоните:',
    cbAsk: 'Здравствуйте! Перезвоните мне, пожалуйста.', cbName: 'Имя: ', cbTel: 'Телефон: ',
    cbPreview: 'В предпросмотре заявка не отправляется: это работает только на сайте.'
  }, window.PCT || {});
  const HELLO = document.body.dataset.hello || T.hello;

  const wa = text => 'https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(text);
  const $ = id => document.getElementById(id);
  const calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const framed = window.self !== window.top;
  const hasIO = 'IntersectionObserver' in window;

  /* Пока открыто любое окно (меню, заявка, ролик), у страницы есть класс modal. Он нужен во встроенном браузере
     Telegram: там страница видна над окном, и на это время она прячется (см. стили .tg.modal). */
  const root = document.documentElement;
  if (window.MutationObserver) {
    const syncModal = () => root.classList.toggle('modal', !!document.querySelector('dialog[open]'));
    const watch = new MutationObserver(syncModal);
    document.querySelectorAll('dialog').forEach(d => watch.observe(d, { attributes: true, attributeFilter: ['open'] }));
  }

  /* Служебное: адрес с ?debug=1 показывает сверху, каким браузером страница себя считает. Нужно, чтобы по одному
     скриншоту с телефона понять, сработало ли распознавание встроенного браузера. */
  if (/[?&]debug=1/.test(location.search)) {
    const m = window.webkit && window.webkit.messageHandlers, vv = window.visualViewport, bar = document.querySelector('.bar');
    const box = document.createElement('pre');
    box.style.cssText = 'margin:0;padding:12px 16px;background:#fff;color:#000;font:12px/1.45 monospace;white-space:pre-wrap;word-break:break-all;position:relative;z-index:30';
    box.textContent = ['версия: ' + (root.getAttribute('data-v') || 'нет'), 'режим: ' + root.className, 'шапка: ' + (bar ? getComputedStyle(bar).position : 'нет'),
      'TelegramWebviewProxy: ' + !!window.TelegramWebviewProxy, 'contentInterface: ' + !!(m && m.contentInterface), 'performAction: ' + !!(m && m.performAction),
      'окно: ' + innerWidth + '×' + innerHeight + (vv ? ', видимая часть ' + Math.round(vv.width) + '×' + Math.round(vv.height) + ' со сдвигом ' + Math.round(vv.offsetTop) : ''),
      'экран: ' + screen.width + '×' + screen.height + ', плотность ' + devicePixelRatio, navigator.userAgent].join('\n');
    document.body.insertBefore(box, document.body.firstChild);
  }

  /* В предпросмотре внутри Claude страницы услуг открываются на живом сайте: там между файлами не походить */
  if (framed) document.documentElement.classList.add('framed');
  if (framed) document.querySelectorAll('a[href]').forEach(a => {
    const h = a.getAttribute('href');
    if (/^(?:ky\/)?[a-z-]+\.html(#[\w-]*)?$/.test(h)) a.href = LIVE + h;
  });

  /* Метка источника: если на сайт пришли по ссылке с utm_source, она попадёт в текст заявки */
  let tail = '';
  try {
    const q = new URLSearchParams(location.search);
    const src = (q.get('utm_source') || '').slice(0, 40), camp = (q.get('utm_campaign') || '').slice(0, 60);
    if (src) tail = '\n' + T.src + src + (camp ? ' / ' + camp : '');
  } catch (e) {}
  document.querySelectorAll('.js-wa').forEach(a => { a.href = wa(HELLO + tail); });

  /* ===== Метки рекламы и заявки =====
     Метки из адреса (utm_source, gclid и другие) запоминаются в браузере на 30 дней и уходят вместе с заявкой: так видно,
     какая реклама её привела. Заявки принимает адрес /api/lead на самом сайте (серверная часть лежит в Cloudflare,
     ключ от CRM хранится там же, в страницах его нет). В предпросмотре внутри Claude ничего не отправляется. */
  const LEAD_URL = '/api/lead';
  const MARKS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'fbclid', 'yclid'];
  const marks = (() => {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem('pc_marks') || '{}') || {}; } catch (e) { saved = {}; }
    if (!saved.t || Date.now() - saved.t > 30 * 864e5) saved = {};
    try {
      const q = new URLSearchParams(location.search), fresh = {};
      MARKS.forEach(k => { const v = (q.get(k) || '').slice(0, 200); if (v) fresh[k] = v; });
      if (Object.keys(fresh).length) {
        saved = Object.assign(fresh, { t: Date.now(), landing: location.href.slice(0, 500), ref: document.referrer.slice(0, 300) });
        try { localStorage.setItem('pc_marks', JSON.stringify(saved)); } catch (e) {}
      } else if (!saved.ref && document.referrer && document.referrer.indexOf(location.origin) !== 0) saved.ref = document.referrer.slice(0, 300);
    } catch (e) {}
    return saved;
  })();
  /* Отправка на сайт. beacon — для нажатий по ссылкам: запрос уходит, даже если страница тут же сменится на WhatsApp.
     Возвращает обещание с true, если сайт ответил, что принял заявку. */
  const sendLead = (data, beacon) => {
    if (framed) return Promise.resolve(false);
    let body;
    try { body = JSON.stringify(Object.assign({ marks, page: location.href.slice(0, 500), lang: root.lang || 'ru' }, data)); } catch (e) { return Promise.resolve(false); }
    if (beacon) { try { if (navigator.sendBeacon && navigator.sendBeacon(LEAD_URL, new Blob([body], { type: 'text/plain' }))) return Promise.resolve(true); } catch (e) {} }
    if (!window.fetch) return Promise.resolve(false);
    return fetch(LEAD_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body, keepalive: true })
      .then(r => (r.ok ? r.json() : null)).then(j => !!(j && j.ok === true), () => false);
  };
  /* Переход в WhatsApp отмечаем один раз за визит для каждого набора «откуда нажали, что отметили» */
  const waSeen = data => {
    const key = 'pc_wa_' + [data.where, (data.services || []).join(','), data.car || '', data.when || ''].join('|');
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch (e) {}
    sendLead(Object.assign({ type: 'whatsapp' }, data), true);
  };
  document.querySelectorAll('.js-wa').forEach(a => a.addEventListener('click', () => waSeen({ where: 'кнопка на странице' })));

  /* Картинки ниже первого экрана догружаем сразу после загрузки страницы, чтобы при прокрутке не было пустых рамок */
  const warm = () => document.querySelectorAll('img[loading="lazy"]').forEach(i => { i.loading = 'eager'; });
  if (document.readyState === 'complete') setTimeout(warm, 400); else window.addEventListener('load', () => setTimeout(warm, 400));

  /* На широком экране первый вопрос раскрыт, на телефоне все свёрнуты: так короче листать */
  if (window.matchMedia && matchMedia('(min-width: 900px)').matches) { const d = document.querySelector('.faq details'); if (d) d.open = true; }

  /* ===== Свет в боксе: первый экран главной =====
     Пока кадр грузится, в темноте видна только вывеска. Когда кадр готов, лампы включаются (см. @keyframes lamp). */
  const scene = document.querySelector('.scene');
  if (scene) {
    const pic = scene.querySelector('.scene-pic img');
    let lit = false;
    const light = () => { if (!lit) { lit = true; scene.classList.add('on'); } };
    if (calm || !pic) light();
    else {
      const ready = () => setTimeout(light, 420);
      if (pic.complete && pic.naturalWidth) ready(); else { pic.addEventListener('load', ready, { once: true }); pic.addEventListener('error', light, { once: true }); }
      setTimeout(light, 3200);
    }
  }

  /* ===== Заявка на расчёт: окно поверх страницы =====
     Любая кнопка «Узнать цену» открывает окно на том месте, где человек сейчас. Кнопка с data-svc сразу отмечает услугу.
     Если браузер не умеет окна, кнопка остаётся обычной ссылкой в WhatsApp. */
  const form = $('sheet'), priceBox = $('price');
  const lock = on => { document.documentElement.style.overflow = on ? 'hidden' : ''; };
  if (form) {
    const send = $('send'), sum = $('sum'), car = $('car');
    /* что отмечено в окне: услуги, машина, срок */
    const picked = () => {
      const whenEl = form.querySelector('input[name="when"]:checked');
      return { services: [...form.querySelectorAll('input[name="svc"]:checked')].map(i => i.value), car: car.value.trim().slice(0, 80), when: whenEl ? whenEl.value : '' };
    };
    const lines = p => {
      const a = [];
      if (p.services.length) a.push(T.svc + p.services.join(', '));
      if (p.car) a.push(T.car + p.car);
      if (p.when) a.push(T.when + p.when);
      return a;
    };
    const update = () => {
      const shown = lines(picked());
      send.href = wa((shown.length ? T.ask + '\n' + shown.join('\n') : HELLO) + tail);
      sum.textContent = shown.length ? shown.join('\n') : T.empty;
    };
    send.addEventListener('click', () => waSeen(Object.assign({ where: 'окно «Узнать цену»' }, picked())));
    form.addEventListener('input', update);
    form.addEventListener('change', update);
    form.addEventListener('submit', e => { e.preventDefault(); send.focus(); });
    car.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); car.blur(); } });
    update();

    /* ===== «Перезвоните мне» =====
       Номер и всё, что отмечено в окне, уходят на сайт, оттуда менеджерам. Если сайт заявку не принял, человек не остаётся
       ни с чем: под кнопкой появляется готовое сообщение в WhatsApp с его номером и телефон студии.
       На телефоне блок стоит под кнопкой WhatsApp; на широком экране переезжает в конец прокручиваемой части окна,
       чтобы закреплённая кнопка WhatsApp не уезжала. */
    const cb = $('cb'), cbBtn = $('cb-send');
    if (cb && cbBtn) {
      const cbName = $('cb-name'), cbPhone = $('cb-phone'), cbMsg = $('cb-msg'), cbHp = $('cb-hp');
      const bodyBox = form.querySelector('.price-body'), footBox = form.querySelector('.price-foot');
      const wideCb = window.matchMedia ? window.matchMedia('(min-width:700px)') : null;
      const place = () => { const to = wideCb && wideCb.matches ? bodyBox : footBox; if (to && cb.parentNode !== to) to.appendChild(cb); };
      place();
      if (wideCb) { if (wideCb.addEventListener) wideCb.addEventListener('change', place); else if (wideCb.addListener) wideCb.addListener(place); }
      const telText = '+' + WHATSAPP.replace(/(\d{3})(?=\d)/g, '$1 ');
      const say = (text, kind) => { cbMsg.textContent = text; cbMsg.className = 'cb-msg' + (kind ? ' is-' + kind : ''); };
      const fail = (name, phone) => {
        const text = [T.cbAsk, name ? T.cbName + name : '', T.cbTel + phone].concat(lines(picked())).filter(Boolean).join('\n') + tail;
        say(T.cbFail, 'bad');
        const a = document.createElement('a'); a.className = 'btn btn-line cb-wa'; a.href = wa(text); a.target = '_blank'; a.rel = 'noopener'; a.textContent = T.cbWa;
        const or = document.createElement('span'); or.className = 'cb-or'; or.textContent = T.cbCall + ' ';
        const c = document.createElement('a'); c.href = 'tel:+' + WHATSAPP; c.textContent = telText; or.appendChild(c);
        cbMsg.appendChild(a); cbMsg.appendChild(or);
      };
      let busy = false;
      const go = () => {
        if (busy) return;
        const name = cbName.value.trim().slice(0, 80), phone = cbPhone.value.trim().slice(0, 24), digits = phone.replace(/\D/g, '');
        if (digits.length < 9 || digits.length > 15) { cbPhone.classList.add('is-bad'); cbPhone.setAttribute('aria-invalid', 'true'); say(T.cbPhone, 'bad'); cbPhone.focus(); return; }
        if (framed) { say(T.cbPreview); return; }
        busy = true; cbBtn.disabled = true; say(T.cbSending);
        sendLead(Object.assign({ type: 'callback', name, phone, hp: cbHp ? cbHp.value.slice(0, 80) : '' }, picked())).then(ok => {
          busy = false; cbBtn.disabled = false;
          if (ok) { say(T.cbOk, 'ok'); cbName.value = ''; cbPhone.value = ''; } else fail(name, phone);
        });
      };
      cbBtn.addEventListener('click', go);
      cbName.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); cbPhone.focus(); } });
      cbPhone.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
      cbPhone.addEventListener('input', () => {
        if (!cbPhone.classList.contains('is-bad')) return;
        cbPhone.classList.remove('is-bad'); cbPhone.removeAttribute('aria-invalid'); say('');
      });
    }

    if (priceBox && typeof priceBox.showModal === 'function') {
      const openPrice = svc => {
        if (svc) { const box = [...form.querySelectorAll('input[name="svc"]')].find(i => i.value === svc); if (box) { box.checked = true; update(); } }
        const m = $('menu'); if (m && m.open) m.close();
        if (!priceBox.open) { priceBox.showModal(); lock(true); }
        const top = form.querySelector('.price-body'); form.scrollTop = 0; if (top) top.scrollTop = 0;
      };
      document.querySelectorAll('.js-price').forEach(a => {
        a.setAttribute('role', 'button'); a.setAttribute('aria-haspopup', 'dialog');
        a.addEventListener('click', e => { e.preventDefault(); openPrice(a.dataset.svc || ''); });
      });
      $('price-x').addEventListener('click', () => priceBox.close());
      priceBox.addEventListener('click', e => { if (e.target === priceBox) priceBox.close(); });
      priceBox.addEventListener('close', () => lock(false));
    } else {
      document.querySelectorAll('.js-price').forEach(a => { a.href = wa(HELLO + tail); });
    }
  }

  /* ===== Цены: на телефоне раздел раскрывается по нажатию, на широком экране открыты все три ===== */
  const tGroups = [...document.querySelectorAll('.t-group')];
  if (tGroups.length && window.matchMedia) {
    const wideT = window.matchMedia('(min-width:900px)');
    const setT = () => tGroups.forEach(g => { g.open = wideT.matches; });
    setT();
    if (wideT.addEventListener) wideT.addEventListener('change', setT); else if (wideT.addListener) wideT.addListener(setT);
    tGroups.forEach(g => g.querySelector('summary').addEventListener('click', e => { if (wideT.matches) e.preventDefault(); }));
  }

  /* ===== «Что с машиной?»: три ответа на одном месте ===== */
  const tabBtns = [...document.querySelectorAll('.tabs [role="tab"]')];
  if (tabBtns.length) {
    const pans = tabBtns.map(b => $(b.getAttribute('aria-controls')));
    const pick = (i, focus) => {
      tabBtns.forEach((b, k) => { const on = k === i; b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; pans[k].hidden = !on; pans[k].classList.toggle('is-in', on); });
      if (focus) tabBtns[i].focus();
    };
    tabBtns.forEach((b, i) => {
      b.addEventListener('click', () => pick(i));
      b.addEventListener('keydown', e => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (d) { e.preventDefault(); pick((i + d + tabBtns.length) % tabBtns.length, true); }
      });
    });
    pans.forEach((p, k) => { p.hidden = k !== 0; });
    /* ссылка вида #pan-tuning открывает нужный ответ */
    const fromHash = () => { const k = pans.findIndex(p => '#' + p.id === location.hash); if (k >= 0) pick(k); };
    fromHash(); window.addEventListener('hashchange', fromHash);
  }

  /* ===== Меню на телефоне: окно на весь экран ===== */
  const menu = $('menu');
  if (menu && typeof menu.showModal === 'function') {
    const openBtn = $('menu-open');
    openBtn.addEventListener('click', () => { menu.showModal(); lock(true); });
    $('menu-close').addEventListener('click', () => menu.close());
    menu.addEventListener('close', () => { if (!(priceBox && priceBox.open)) lock(false); });
    menu.querySelectorAll('a:not(.js-price)').forEach(a => a.addEventListener('click', () => menu.close()));
  } else if ($('menu-open')) {
    /* очень старый браузер без окон: кнопка меню ведёт к ссылкам в подвале */
    $('menu-open').addEventListener('click', () => { const f = document.querySelector('.foot'); if (f) f.scrollIntoView(); });
  }

  /* ===== Фото до и после =====
     Линию можно тянуть за круг и за любое место фото, мышью и пальцем.
     Обычное касание переносит линию в эту точку. Вертикальный свайп по фото листает страницу как обычно. */
  const ba = $('ba');
  if (ba) {
    const knob = $('ba-knob'), baRange = $('ba-range');
    const setX = p => { p = Math.max(0, Math.min(100, p)); ba.style.setProperty('--x', p.toFixed(2) + '%'); baRange.value = Math.round(p); };
    const xFrom = e => { const r = ba.getBoundingClientRect(); if (r.width) setX((e.clientX - r.left) / r.width * 100); };
    let pid = null, pulling = false, x0 = 0, y0 = 0, touched = false;
    const take = e => { pulling = true; try { ba.setPointerCapture(e.pointerId); } catch (err) {} };
    ba.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      touched = true;
      pid = e.pointerId; x0 = e.clientX; y0 = e.clientY; pulling = false;
      const onKnob = knob.contains(e.target);
      if (e.pointerType === 'mouse' || onKnob) { e.preventDefault(); take(e); if (!onKnob) xFrom(e); }
    });
    ba.addEventListener('pointermove', e => {
      if (e.pointerId !== pid) return;
      if (!pulling) {
        const dx = Math.abs(e.clientX - x0), dy = Math.abs(e.clientY - y0);
        if (dx < 8 || dx < dy) return;
        take(e);
      }
      xFrom(e);
    });
    ['pointerup', 'pointercancel'].forEach(n => ba.addEventListener(n, e => { if (e.pointerId === pid) { pid = null; pulling = false; } }));
    ba.addEventListener('click', e => { touched = true; if (!knob.contains(e.target)) xFrom(e); });
    baRange.addEventListener('input', () => { touched = true; setX(+baRange.value); });

    /* Одно движение: когда до фото долистали и оба кадра загружены, линия проходит от «до» к середине.
       Половина машины разбита, половина целая, и видно, что линию можно двигать. */
    if (!calm && hasIO) {
      const pics = [...ba.querySelectorAll('img')];
      const ready = () => Promise.all(pics.map(i => (i.complete && i.naturalWidth) ? 1 : new Promise(r => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); })));
      const once = new IntersectionObserver(es => {
        if (!es[0].isIntersecting) return;
        once.disconnect();
        if (touched) return;
        setX(100);
        Promise.race([ready(), new Promise(r => setTimeout(r, 2500))]).then(() => setTimeout(() => {
          const from = 100, to = 50, dur = 1500, t0 = performance.now();
          const tick = now => {
            if (touched) return;
            const k = Math.min(1, (now - t0) / dur), ease = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
            setX(from + (to - from) * ease);
            if (k < 1) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }, 350));
      }, { threshold: .45 });
      once.observe(ba);
    }
  }

  /* ===== Меню в шапке подсвечивает раздел, до которого долистали ===== */
  if (hasIO) {
    const links = [...document.querySelectorAll('.nav a[href^="#"]')];
    const ids = [...new Set(links.map(a => a.getAttribute('href').slice(1)))].filter(id => $(id));
    if (ids.length) {
      const spy = new IntersectionObserver(es => es.forEach(e => {
        if (!e.isIntersecting) return;
        links.forEach(a => { if (a.getAttribute('href') === '#' + e.target.id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
      }), { rootMargin: '-40% 0px -55% 0px' });
      document.querySelectorAll('main > section[id]').forEach(s => spy.observe(s));
    }
  }

  /* ===== Ленты машин и видео: на телефоне листают пальцем, на широком экране есть стрелки ===== */
  document.querySelectorAll('.arrows[data-for]').forEach(box => {
    const rail = $(box.dataset.for); if (!rail) return;
    const [prev, next] = box.querySelectorAll('button');
    /* стрелка сдвигает ленту на две карточки и ставит её ровно по началу карточки */
    const go = dir => {
      const lis = [...rail.children].filter(el => el.tagName === 'LI'); if (!lis.length) return;
      const pos = lis.map(li => li.offsetLeft - lis[0].offsetLeft), max = rail.scrollWidth - rail.clientWidth;
      let i = 0; pos.forEach((p, k) => { if (Math.abs(p - rail.scrollLeft) < Math.abs(pos[i] - rail.scrollLeft)) i = k; });
      rail.scrollTo({ left: Math.min(max, pos[Math.max(0, Math.min(lis.length - 1, i + dir * 2))]), behavior: calm ? 'auto' : 'smooth' });
    };
    const bar = document.querySelector('.rail-bar[data-for="' + box.dataset.for + '"]');
    const sync = () => {
      const max = rail.scrollWidth - rail.clientWidth;
      prev.disabled = rail.scrollLeft < 8;
      next.disabled = rail.scrollLeft > max - 8;
      box.style.visibility = max < 8 ? 'hidden' : '';
      if (bar) {
        bar.hidden = max < 8;
        bar.style.setProperty('--w', Math.max(14, rail.clientWidth / rail.scrollWidth * 100).toFixed(1) + '%');
        bar.style.setProperty('--p', max > 0 ? Math.min(1, Math.max(0, rail.scrollLeft / max)).toFixed(3) : '0');
      }
    };
    prev.addEventListener('click', () => go(-1));
    next.addEventListener('click', () => go(1));
    let syncing = false;
    rail.addEventListener('scroll', () => { if (!syncing) { syncing = true; requestAnimationFrame(() => { syncing = false; sync(); }); } }, { passive: true });
    window.addEventListener('resize', sync);
    sync();
  });

  /* ===== Карта 2ГИС =====
     Официальный виджет 2ГИС с карточкой студии: адрес, часы, вход, маршрут. Грузится, когда до блока осталось меньше экрана.
     Пока по карте не нажали, она не перехватывает прокрутку страницы. В предпросмотре внутри Claude чужие окна запрещены,
     поэтому там на месте карты остаётся адрес. */
  const mapBox = $('map');
  /* карты нет (предпросмотр, блокировщик, нет сети): остаётся адрес и появляется ссылка «Открыть в 2ГИС» */
  const noMap = () => { mapBox.classList.add('off'); document.documentElement.classList.add('nomap'); };
  if (mapBox && framed) noMap();
  if (mapBox && !framed) {
    const d = mapBox.dataset;
    const src = 'https://widgets.2gis.com/widget?type=firmsonmap&options=' + encodeURIComponent(JSON.stringify(
      { pos: { lat: +d.lat, lon: +d.lon, zoom: 16 }, opt: { city: d.city }, org: d.org }));
    let frame = null;
    /* Карточка в виджете шириной 385 px и стоит в 60 px от левого края. В блоке уже 470 px прячем левую полосу с кнопками
       масштаба (55 px), а в блоке уже 400 px ещё и уменьшаем виджет целиком: карточка всегда видна полностью. */
    const fit = () => {
      if (!frame) return;
      const w = mapBox.clientWidth, h = mapBox.clientHeight;
      if (!w || !h) return;
      const hide = w < 470 ? 55 : 0, k = w < 400 ? w / 400 : 1;
      frame.style.width = (hide ? Math.max(455, Math.round(w / k) + hide) : w) + 'px';
      frame.style.height = Math.round(h / k) + 'px';
      frame.style.transform = 'translateX(' + (-hide * k).toFixed(2) + 'px) scale(' + k.toFixed(4) + ')';
    };
    const start = () => {
      if (frame) return;
      frame = document.createElement('iframe');
      frame.title = T.mapTitle;
      frame.addEventListener('load', () => mapBox.classList.add('ready'), { once: true });
      mapBox.appendChild(frame);
      fit();
      frame.src = src;
      const cover = document.createElement('button');
      cover.type = 'button'; cover.className = 'map-cover';
      const hint = document.createElement('span'); hint.textContent = T.mapHint; cover.appendChild(hint);
      cover.addEventListener('click', () => { mapBox.classList.add('live'); frame.focus(); });
      mapBox.appendChild(cover);
      mapBox.addEventListener('mouseleave', () => mapBox.classList.remove('live'));
      if ('ResizeObserver' in window) new ResizeObserver(fit).observe(mapBox); else window.addEventListener('resize', fit);
    };
    /* Сначала проверяем, что 2ГИС отвечает. Если сеть или блокировщик его не пускают, на месте карты остаётся адрес. */
    const tryStart = () => {
      if (!window.fetch) return start();
      fetch(src, { mode: 'no-cors', credentials: 'omit' }).then(start, noMap);
    };
    if (hasIO) {
      const near = new IntersectionObserver(es => { if (es[0].isIntersecting) { near.disconnect(); tryStart(); } }, { rootMargin: '900px 0px' });
      near.observe(mapBox);
      /* карта ушла с экрана больше чем наполовину — снова не мешает листать страницу */
      new IntersectionObserver(es => { if (es[0].intersectionRatio < .5) mapBox.classList.remove('live'); }, { threshold: [0, .5] }).observe(mapBox);
    } else tryStart();
  }

  /* ===== Видео прямо на сайте =====
     На своём домене ролик открывается в окне поверх страницы (встроенный плеер Instagram).
     В предпросмотре внутри Claude чужие окна запрещены, поэтому там ссылка просто ведёт в Instagram. */
  const player = $('player');
  if (player && !framed && typeof player.showModal === 'function') {
    const box = $('player-box');
    const closePlayer = () => { box.textContent = ''; if (player.open) player.close(); };
    document.querySelectorAll('.js-vid').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      const f = document.createElement('iframe');
      f.src = 'https://www.instagram.com/reel/' + a.dataset.code + '/embed/';
      f.title = a.dataset.title; f.allow = 'autoplay; encrypted-media; picture-in-picture'; f.allowFullscreen = true;
      box.textContent = ''; box.appendChild(f);
      $('player-title').textContent = a.dataset.title;
      $('player-link').href = a.href;
      player.showModal();
    }));
    $('player-x').addEventListener('click', closePlayer);
    player.addEventListener('click', e => { if (e.target === player) closePlayer(); });
    player.addEventListener('close', () => { box.textContent = ''; });
  }
})();
