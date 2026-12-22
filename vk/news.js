/* НОВОСТИ НА НЕМЕЦКОМ: выпуск раз в неделю (пн), 5–6 коротких новостей, текст отдельно под уровень A1/A2/B1/B2.
   Данные: data/news/index.json {latest, days:[{d, n}]}, data/news/<дата>.json {date, items:[{id, topic, ru, img, alt, src:{name,url}, lv:{A1:{t,x,v,q}}}]} (без озвучки).
   q: {k:'rf', s, a} — richtig/falsch; {k:'mc', q, o:[...], c} — a/b/c (варианты перемешиваются при показе).
   Маршруты: #vk-news · #vk-news-<дата> · #vk-news-<дата>-<id>. Подключение в vk.js: VKNEWS.route(hash), VKNEWS.tile().
   Хранилище: localStorage dvnews = {lv, r:{'<дата>/<id>/<lv>': [верно, всего]}}. Сборка данных: tools/news/ (ежедневная задача). */
window.VKNEWS = (() => {
  const LVS = ['A1', 'A2', 'B1', 'B2'];
  const LVN = { A1: 'Начальный', A2: 'Базовый', B1: 'Средний', B2: 'Выше среднего' };
  const LVBG = { A1: '#cbe35a', A2: '#f4e170', B1: '#6fc0e2', B2: '#7fa2ff' };
  const TOP = {
    Wissenschaft: ['Наука', '#e6ecff', '#3550a8'], Wirtschaft: ['Экономика', '#fff1cc', '#8a5a00'], Gesellschaft: ['Общество', '#ffe4ec', '#a2345c'],
    Verkehr: ['Транспорт', '#e2f4ea', '#1e6b43'], Alltag: ['Повседневное', '#f4e9dc', '#7a4e22'], Politik: ['Политика', '#e9e6f8', '#4b3b99'],
    Sport: ['Спорт', '#dff3f6', '#0f6878'], Kultur: ['Культура', '#fbe6dc', '#9a3f18'], Umwelt: ['Природа', '#e8f4d8', '#3f6b12'], Welt: ['Мир', '#e4eef7', '#25507a']
  };
  const MON = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const WD = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
  const E = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const Q = (s, r = document) => r.querySelector(s), QQ = (s, r = document) => [...r.querySelectorAll(s)];
  const ic = d => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    back: ic('<path d="M15 5l-7 7 7 7"/>'), next: ic('<path d="M5 12h14M13 6l6 6-6 6"/>'), chev: ic('<path d="M9 5l7 7-7 7"/>'),
    chk: ic('<path d="M5 12.5l4.5 4.5L19 7.5"/>'), plus: ic('<path d="M12 5.5v13M5.5 12h13"/>'), ext: ic('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>')
  };

  /* ---------- данные ---------- */
  const get = u => fetch(u, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json() });
  let IDX = null; const DAY = {};
  const idx = () => IDX || (IDX = get('data/news/index.json').catch(e => { IDX = null; throw e }));
  const day = d => DAY[d] || (DAY[d] = get('data/news/' + d + '.json').catch(e => { delete DAY[d]; throw e }));
  const st = () => { try { return JSON.parse(localStorage.getItem('dvnews')) || {} } catch (e) { return {} } };
  const stSet = o => { try { localStorage.setItem('dvnews', JSON.stringify(o)) } catch (e) { } };
  /* 22.12: пока уровень новостей не выбран вручную, берём уровень из настройки профиля */
  const obLv = () => { try { const v = NICK ? localStorage.getItem('vklv:' + nkey(NICK)) : ''; return { A0: 'A1', C1: 'B2' }[v] || v } catch (e) { return '' } };
  const curLv = () => { const l = st().lv || obLv(); return LVS.includes(l) ? l : 'A2' };
  const setLv = l => { const o = st(); o.lv = l; stSet(o) };
  const res = (d, id, lv) => (st().r || {})[d + '/' + id + '/' + lv];
  const setRes = (d, id, lv, v) => { const o = st(); (o.r = o.r || {})[d + '/' + id + '/' + lv] = v; stSet(o) };
  const pickLv = it => { const l = curLv(); if (it.lv[l]) return l; return LVS.find(x => it.lv[x]) };
  const dLong = d => { const t = new Date(d + 'T12:00:00'); return `${WD[t.getDay()]}, ${t.getDate()} ${MON[t.getMonth()]}` };
  const todayIso = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}` };
  const WD_DE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'], MON_DE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const dDe = d => { const t = new Date(d + 'T12:00:00'); return `${WD_DE[t.getDay()]}, ${t.getDate()}. ${MON_DE[t.getMonth()]} ${t.getFullYear()}` };
  const dShort = d => { const t = new Date(d + 'T12:00:00'); return `${t.getDate()} ${MON[t.getMonth()]}` };
  const ru = (n, a, b, c) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c };
  const shuf = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]] } return a };

  /* ---------- общие куски ---------- */
  const app = () => Q('#app');
  const top = (back, title) => typeof topbar === 'function' ? topbar(back, title) : `<div class="top"><a class="iconbtn" href="#${back}" aria-label="Назад">${I.back}</a><div class="ttl">${title}</div></div>`;
  const chip = t => { const c = TOP[t] || ['Новости', '#eee', '#555']; return `<span class="nw-tp" style="--b:${c[1]};--f:${c[2]}">${E(c[0])}</span>` };
  const lvBar = (lv, cls = '') => `<div class="nw-lvs ${cls}" role="radiogroup" aria-label="Уровень">${LVS.map(l => `<button type="button" role="radio" aria-checked="${l === lv}" class="nw-lv${l === lv ? ' on' : ''}" data-lv="${l}" aria-label="${l} · ${LVN[l]}"><span class="nw-lc"><img src="img/lc_${l.toLowerCase()}.webp" alt=""></span><small>${LVN[l]}</small></button>`).join('')}</div>`;
  /* выбор уровня: щелчок или стрелки (как у обычной группы переключателей), после перерисовки фокус остаётся на уровне */
  const onLv = (root, fn) => {
    const bs = QQ('.nw-lv', root);
    const pick = l => { if (l === curLv()) return; setLv(l); Promise.resolve(fn()).then(() => { const b = Q('.nw-lv.on', app()); if (b) b.focus({ preventScroll: true }) }).catch(() => { }) };
    bs.forEach((b, i) => {
      b.onclick = () => pick(b.dataset.lv);
      b.onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); pick(bs[(i + d + bs.length) % bs.length].dataset.lv) };
    });
  };
  /* SEQ: номер последней отрисовки. Ответ, пришедший после перехода на другой выпуск или новость, не рисуется. */
  let SEQ = 0;
  const live = t => t === SEQ && /^#vk-news/.test(location.hash);
  const loading = () => { const a = app(); if (a) a.innerHTML = top('', 'Новости') + `<div class="nw-empty" role="status"><img src="img/pip_normal.webp" alt=""><p>Пип несёт свежую газету…</p></div>` };
  const fail = () => {
    const a = app(); if (!a || !/^#vk-news/.test(location.hash)) return;
    a.innerHTML = top('', 'Новости') + `<div class="nw-empty" role="alert"><img src="img/pip_sad.webp" alt=""><p>Новости не загрузились. Проверь интернет и попробуй ещё раз.</p><button type="button" class="btn primary nw-retry">Повторить</button></div>`;
    const b = Q('.nw-retry', a); if (b) { b.onclick = () => route(location.hash); b.focus({ preventScroll: true }) }
  };
  const empty = (_t, msg) => { app().innerHTML = top('', 'Новости') + `<div class="nw-empty" role="status"><img src="img/pip_normal.webp" alt=""><p>${msg}</p></div>`; fin() };
  /* старый экран заменён: фокус на заголовок, чтобы клавиатура и экранный диктор начинали с начала новой страницы */
  const fin = () => {
    scrollTo(0, 0); try { if (typeof mkAfter === 'function') mkAfter(app()) } catch (e) { }
    const ae = document.activeElement; if (ae && ae !== document.body && document.contains(ae)) return;
    const h = Q('#app h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }) }
  };

  /* ---------- список новостей дня ---------- */
  async function viewDay(d, t = ++SEQ) {
    const ix = await idx(); if (!live(t)) return; d = d || ix.latest; const J = await day(d); if (!live(t)) return; const lv = curLv();
    const all = (ix.days || []).map(x => x.d || x), days = all.filter(x => x !== d).slice(0, 7), no = all.indexOf(d);
    const items = (J.items || []).filter(it => it && it.lv && pickLv(it));
    if (!items.length) return empty(t, 'В этом выпуске пока нет новостей. Загляни позже.');
    const cards = items.map((it, i) => {
      const l = pickLv(it), L = it.lv[l], r = res(d, it.id, l);
      const badge = r ? `<span class="nw-done${r[0] === r[1] ? ' ok' : ''}">${I.chk}${r[0]}/${r[1]}</span>` : `<span class="nw-go">${I.chev}</span>`;
      return `<a class="nw-card" href="#vk-news-${d}-${it.id}">${it.img ? `<img class="nw-th" src="${E(it.img)}" alt="" loading="lazy">` : `<div class="nw-n">${i + 1}</div>`}<div class="grow"><div class="nw-meta">${chip(it.topic)}${l !== lv ? `<span class="nw-tp" style="--b:#eee;--f:#555">${l}</span>` : ''}</div><div class="nw-ct" lang="de">${E(L.t)}</div><div class="nw-cr">${E(it.ru)}</div></div>${badge}</a>`
    }).join('');
    app().innerHTML = top('', 'Новости') + `
      <header class="nw-mast" lang="de"><div class="nw-mt"><span>Nachrichten für Deutschlernende</span><span>Wochenausgabe</span></div><h1>Pips Wochenblatt</h1><div class="nw-ml"><span>Ausgabe ${no < 0 ? all.length || 1 : all.length - no}</span><span>${dDe(d)}</span></div></header>
      ${lvBar(lv)}
      <div class="nw-list">${cards}</div>
      ${days.length ? `<div class="sec-title">Прошлые выпуски</div><div class="nw-days">${days.map(x => `<a class="nw-day" href="#vk-news-${x}">${dShort(x)}</a>`).join('')}${d !== ix.latest ? `<a class="nw-day on" href="#vk-news">Свежий выпуск</a>` : ''}</div>` : ''}
      <p class="tiny muted nw-foot">Тексты написаны для учеников по фактам из открытых новостных источников, ссылка на источник есть под каждой новостью.</p>`;
    onLv(app(), () => viewDay(d));
    fin();
  }

  /* ---------- одна новость ---------- */
  // Подпись к свободному фото с Wikimedia Commons: автор, ссылка на файл, лицензия
  function cred(c) {
    if (!c) return '';
    const lic = c.licenseUrl ? `<a href="${E(c.licenseUrl)}" target="_blank" rel="noopener">${E(c.license)}</a>` : E(c.license);
    return `<p class="nw-ai nw-cap">Фото: ${E(c.author)} / <a href="${E(c.page)}" target="_blank" rel="noopener">Wikimedia Commons</a>, ${lic}</p>`;
  }
  async function viewItem(d, id, t = ++SEQ) {
    if (!d) { const ix = await idx(); if (!live(t)) return; d = ix.latest }
    const J = await day(d); if (!live(t)) return;
    const list = (J.items || []).filter(it => it && it.lv && pickLv(it)), i = list.findIndex(x => x.id === id); if (i < 0) return viewDay(d, t);
    const it = list[i], lv = pickLv(it), L = it.lv[lv], nx = list[i + 1];
    L.x = L.x || []; L.v = L.v || []; L.q = L.q || [];
    const qs = L.q.map((q, n) => {
      const qid = `nwq${n}`;
      if (q.k === 'rf') return `<div class="nw-q" data-n="${n}"><div class="nw-qs" lang="de" id="${qid}"><span class="nw-qn">${n + 1}</span>${E(q.s)}</div><div class="nw-opts two" role="group" aria-labelledby="${qid}"><button type="button" class="nw-o" data-v="1" lang="de">Richtig</button><button type="button" class="nw-o" data-v="0" lang="de">Falsch</button></div></div>`;
      const o = shuf((q.o || []).map((t, k) => ({ t, k })));
      return `<div class="nw-q" data-n="${n}"><div class="nw-qs" lang="de" id="${qid}"><span class="nw-qn">${n + 1}</span>${E(q.q)}</div><div class="nw-opts" role="group" aria-labelledby="${qid}">${o.map((x, j) => `<button type="button" class="nw-o" data-v="${x.k}"><i aria-hidden="true">${'abcdef'[j] || ''}</i><span lang="de">${E(x.t)}</span></button>`).join('')}</div></div>`;
    }).join('');
    const r0 = res(d, id, lv);
    app().innerHTML = top('vk-news' + (d ? '-' + d : ''), 'Новости') + `
      <div class="nw-art">
        ${lvBar(lv, 'mini')}
        <div class="nw-paper">
          <div class="nw-rub" lang="de"><span>${E(it.topic)}</span><span>${dDe(d)}</span></div>
          <h1 class="nw-h" lang="de">${E(L.t)}</h1>
          <p class="nw-sub">${E(it.ru)}</p>
          <div class="nw-by" lang="de"><span>Niveau ${lv}</span><span>Lesezeit ${Math.max(1, Math.round(L.x.join(' ').split(/\s+/).length / 130))} Min.</span></div>
          ${it.img ? `<figure class="nw-fig${it.credit ? ' cm' : ''}"><img src="${E(it.img)}" alt="${E(it.alt || '')}"></figure>` : ''}
          <div class="gcard nw-text" lang="de">${L.x.map(p => `<p>${E(p)}</p>`).join('')}</div>
        </div>
        <div class="nw-tip"><img src="img/ic_pipdict.webp" alt="">Выдели незнакомое слово, и Пип переведёт его и сохранит в твой словарь.</div>
        ${L.v.length ? `<div class="nw-vh"><div class="sec-title">Слова из новости</div><button type="button" class="nw-all"></button></div>
        <div class="nw-voc">${L.v.map(([de, r], j) => `<div class="nw-w"><b lang="de">${E(de)}</b><span>${E(r)}</span><button type="button" class="nw-add" data-j="${j}"></button></div>`).join('')}</div>` : ''}
        ${L.q.length ? `<div class="sec-title">Проверь себя</div>
        <div class="nw-qz">${qs}</div>` : ''}
        <div class="nw-res" role="status" aria-live="polite" ${r0 ? '' : 'hidden'}>${r0 ? resHtml(r0) : ''}</div>
        ${it.src && it.src.name ? `<div class="nw-src">Факты: ${/^https?:\/\//i.test(it.src.url || '') ? `<a href="${E(it.src.url)}" target="_blank" rel="noopener">${E(it.src.name)} ${I.ext}<span class="nw-sr"> (откроется в новой вкладке)</span></a>` : `<b>${E(it.src.name)}</b>`}<span>Текст написан для учеников, оригинал на другом языке или сложнее.</span></div>` : ''}
        <div class="nw-nav">${nx ? `<a class="btn primary" href="#vk-news-${d}-${nx.id}">Следующая новость ${I.next}</a>` : `<a class="btn primary" href="#vk-news${d ? '-' + d : ''}">Все новости выпуска</a>`}</div>
        ${it.img ? (it.credit ? cred(it.credit) : `<p class="nw-ai">Иллюстрация создана ИИ</p>`) : ''}
      </div>`;
    const root = app();
    onLv(root, () => viewItem(d, id));
    vocInit(root, L);
    const ans = {};
    QQ('.nw-q', root).forEach(box => {
      const n = +box.dataset.n, q = L.q[n];
      QQ('.nw-o', box).forEach(b => b.onclick = () => {
        if (n in ans) return;
        const v = +b.dataset.v, ok = q.k === 'rf' ? (v === 1) === q.a : v === q.c;
        ans[n] = ok; box.classList.add('done');
        const mark = (x, cls, txt) => { x.classList.add(cls); x.insertAdjacentHTML('beforeend', `<span class="nw-sr" lang="ru">, ${txt}</span>`) };
        mark(b, ok ? 'ok' : 'no', ok ? 'верно' : 'неверно');
        if (!ok) QQ('.nw-o', box).forEach(x => { const xv = +x.dataset.v; if (q.k === 'rf' ? (xv === 1) === q.a : xv === q.c) mark(x, 'right', 'правильный ответ') });
        QQ('.nw-o', box).forEach(x => x.setAttribute('aria-disabled', 'true'));
        if (Object.keys(ans).length === L.q.length) {
          const s = Object.values(ans).filter(Boolean).length, r = [s, L.q.length]; setRes(d, id, lv, r);
          const el = Q('.nw-res', root); el.hidden = false; el.innerHTML = resHtml(r); el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
        }
      });
    });
    fin();
  }
  const resHtml = r => { const all = r[0] === r[1]; return `<img src="img/${all ? 'pip_happy' : r[0] ? 'pip_normal' : 'pip_sad'}.webp" alt=""><div><b>${r[0]} из ${r[1]}</b><span>${all ? 'Всё понял, отлично!' : r[0] ? 'Почти. Перечитай абзац, где ошибся.' : 'Попробуй уровень полегче или перечитай текст ещё раз.'}</span></div>` };

  /* ---------- «В мои слова»: тот же словарь, что у выделения (W, wordAdd, wSave из index.html) ---------- */
  const canW = () => typeof wordAdd === 'function' && typeof W === 'object' && typeof wNorm === 'function';
  const inW = de => { try { const x = W[wNorm(de)]; return !!(x && !x.del) } catch (e) { return false } };
  const ctxOf = (de, L) => { const stem = de.replace(/^(der|die|das|sich)\s+/i, '').split(/\s+/)[0].slice(0, 5).toLowerCase(); for (const p of L.x) for (const sn of p.split(/(?<=[.!?])\s+/)) if (sn.toLowerCase().includes(stem)) return sn; return '' };
  function addW(de, r, L) {
    const ctx = ctxOf(de, L), k = wordAdd(de, ctx); if (!k) return false;
    const x = W[k]; if (x && !(x.tr && x.tr.tr)) { x.tr = { base: de, tr: r, hint: '', ex: ctx }; x.ts = Date.now(); if (typeof wSave === 'function') wSave() }
    return true;
  }
  function vocInit(root, L) {
    const all = Q('.nw-all', root), btns = QQ('.nw-add', root);
    if (!all) return;
    if (!canW()) { all.remove(); btns.forEach(b => b.remove()); return }
    const paint = () => {
      let left = 0;
      btns.forEach(b => { const on = inW(L.v[+b.dataset.j][0]); if (!on) left++; b.classList.toggle('on', on); b.innerHTML = on ? `${I.chk}В словаре` : `${I.plus}В мои слова`; b.setAttribute('aria-pressed', on) });
      all.hidden = !left; all.innerHTML = `${I.plus}Добавить все${left < L.v.length ? ` (${left})` : ''}`;
    };
    btns.forEach(b => b.onclick = () => { const [de, r] = L.v[+b.dataset.j]; if (!inW(de)) addW(de, r, L); paint(); try { if (typeof mkAfter === 'function') mkAfter(root) } catch (e) { } });
    all.onclick = () => { L.v.forEach(([de, r]) => { if (!inW(de)) addW(de, r, L) }); paint(); try { if (typeof mkAfter === 'function') mkAfter(root) } catch (e) { } };
    paint();
  }

  /* ---------- маршрут и плитка ---------- */
  function route(h) {
    css(); try { if (typeof mkHide === 'function') mkHide() } catch (e) { }
    h = String(h || '').replace(/^#/, '');
    const m = h.match(/^vk-news(?:-(\d{4}-\d{2}-\d{2}))?(?:-([a-z0-9-]+))?$/);
    const d = m && m[1];
    if (!IDX || (d && !DAY[d])) loading();
    const go = m && m[2] ? viewItem(d, m[2]) : viewDay(d), t = SEQ;
    go.catch(() => { if (t === SEQ) fail() });
  }
  function tile() {
    css();
    const lv = curLv();
    idx().then(ix => day(ix.latest).then(J => {
      const el = Q('#nwtile'); if (!el) return;
      const list = (J.items || []).filter(x => x && x.lv && pickLv(x)); if (!list.length) return;
      const it = list[0], l = pickLv(it), L = it.lv[l], more = list.length - 1;
      Q('.nt-date', el).textContent = dDe(J.date || ix.latest);
      Q('.nt-no', el).textContent = `Ausgabe ${(ix.days || []).length || 1}`;
      Q('.nt-body', el).innerHTML = `${it.img ? `<img class="nt-img" src="${E(it.img)}" alt="" loading="lazy">` : ''}<div class="nt-txt"><div class="nt-rub" lang="de">${E(it.topic)}</div><div class="nt-h" lang="de">${E(L.t)}</div><div class="nt-ru">${E(it.ru)}</div><div class="nt-more">${more > 0 ? `и ещё ${more} ${ru(more, 'новость', 'новости', 'новостей')} · ` : ''}<b>Читать</b> ${I.next}</div></div>`;
    })).catch(() => { });
    return `<a id="nwtile" class="nt" href="#vk-news" aria-label="Новости на немецком"><div class="nt-top"><span>Nachrichten für Deutschlernende</span><span class="nt-lv" style="--c:${LVBG[lv]}">${lv}</span></div><div class="nt-mast" lang="de">Pips Wochenblatt</div><div class="nt-line" lang="de"><span class="nt-no">Ausgabe</span><span class="nt-date"></span></div><div class="nt-body"><div class="nt-txt"><div class="nt-h">Новости на немецком</div><div class="nt-ru">Свежий выпуск на твоём уровне</div></div></div></a>`;
  }


  /* ---------- стили ---------- */
  let CSS = 0;
  function css() {
    if (CSS) return; CSS = 1;
    const f = document.createElement('link'); f.rel = 'stylesheet'; f.href = 'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;800&family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;1,8..60,400&display=swap'; document.head.append(f);
    const s = document.createElement('style'); s.id = 'nw-css';
    s.textContent = `
.nw-mast,.nw-h,.nt-mast,.nt-h,.nw-ct{font-variant-numeric:lining-nums}
.nw-mast{margin-top:8px;text-align:center;color:#1c1b19}
.nw-mt,.nw-ml{display:flex;justify-content:space-between;gap:10px;font:600 12.5px/1.2 "Source Serif 4",Georgia,serif;font-variant-caps:all-small-caps;letter-spacing:.1em}
.nw-mt{color:#6f695e}
.nw-mast h1{margin:6px 0 0;padding-bottom:8px;overflow-wrap:anywhere;font:800 clamp(30px,8.4vw,58px)/1 "Playfair Display",Georgia,serif;letter-spacing:-.01em;border-bottom:3px double #1c1b19}
.nw-ml{padding:7px 0;border-bottom:1px solid #1c1b19}
.nw-lvs{display:flex;justify-content:space-between;align-items:flex-start;padding:12px 2px 10px;border-bottom:1px solid #1c1b19}
.nw-lv{flex:0 0 auto;display:flex;flex-direction:column;align-items:center;gap:6px;padding:0;border:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
#app .nw-lv{background:none;box-shadow:none;border-radius:0;min-height:0;margin:0}
.nw-lc{display:grid;place-items:center;width:68px;height:68px;border-radius:20px;border:3px solid transparent;box-sizing:border-box}
.nw-lc img{width:52px;height:52px;object-fit:contain;filter:grayscale(1);opacity:.45;transition:filter .2s,opacity .2s}
.nw-lv.on .nw-lc{background:#fff;border-color:#ffc526;box-shadow:0 3px 0 #e6e1d5}
.nw-lv.on .nw-lc img{filter:none;opacity:1}
.nw-lv small{font-size:12px;font-weight:700;line-height:1.1;font-family:inherit;color:var(--muted);white-space:nowrap}
.nw-lv.on small{color:#1c1b19}
.nw-lv:hover:not(.on) .nw-lc img{opacity:.75}
.nw-lv:focus-visible{outline:none}.nw-lv:focus-visible .nw-lc{outline:2px solid #1c1b19;outline-offset:2px}
.nw-lvs.mini{margin-top:10px;padding:0 0 4px;border-bottom:0}
.nw-lvs.mini .nw-lc{width:48px;height:48px;border-radius:14px;border-width:2.5px}
.nw-lvs.mini .nw-lc img{width:36px;height:36px}
.nw-lvs.mini small{font-size:11px}
.nw-list{display:flex;flex-direction:column;gap:10px;margin-top:16px}
.nw-card{display:flex;align-items:center;gap:14px;padding:14px 14px 14px 12px;border-radius:20px;background:#fff;box-shadow:inset 0 0 0 2px var(--line),0 4px 0 var(--line);text-decoration:none;color:inherit;transition:transform .08s}
.nw-card:active{transform:translateY(2px)}
.nw-n{flex:none;align-self:flex-start;width:34px;height:34px;display:grid;place-items:center;border-radius:12px;background:var(--panel-2);font:900 16px/1 Nunito,system-ui,sans-serif;color:var(--muted)}
.nw-meta{display:flex;align-items:center;flex-wrap:wrap;gap:6px}
.nw-tp{display:inline-flex;align-items:center;padding:3px 9px;border-radius:999px;background:var(--b);color:var(--f);font:800 12px/1.3 Nunito,system-ui,sans-serif}
.nw-ct{margin-top:6px;font:700 19px/1.2 "Playfair Display",Georgia,serif;text-wrap:balance;overflow-wrap:break-word;hyphens:auto;-webkit-hyphens:auto}
.nw-card .grow{min-width:0}
.nw-cr{margin-top:3px;font-size:13.5px;line-height:1.35;color:var(--muted)}
.nw-go{flex:none;color:#b8b0a0}
.nw-done{flex:none;display:inline-flex;align-items:center;gap:3px;padding:4px 9px;border-radius:999px;background:#fdeee0;color:#a4500e;font:800 13px/1 Nunito,system-ui,sans-serif}
.nw-done.ok{background:#e2f4ea;color:var(--ok-text)}.nw-done svg{width:14px;height:14px}
.nw-days{display:flex;flex-wrap:wrap;gap:8px}
.nw-day{display:inline-flex;align-items:center;min-height:42px;padding:8px 14px;border-radius:999px;background:#fff;box-shadow:inset 0 0 0 2px var(--line);font-weight:800;font-size:14px;color:var(--text);text-decoration:none}
.nw-day.on{background:#fff8df}
.nw-foot{margin-top:22px}
.nw-art{padding-bottom:10px}
.nw-paper{margin-top:16px;padding-top:10px;border-top:3px double #1c1b19}
.nw-rub,.nw-by{display:flex;justify-content:space-between;gap:12px;font:600 13.5px/1.2 "Source Serif 4",Georgia,serif;font-variant-caps:all-small-caps;letter-spacing:.1em;color:#1c1b19}
.nw-rub{padding-bottom:9px;border-bottom:1px solid #1c1b19}
.nw-by{margin-top:14px;padding:7px 0;border-block:1px solid var(--line);color:var(--muted)}
.nw-date{font-size:13px;font-weight:700;color:var(--muted)}
.nw-th{flex:none;align-self:stretch;width:112px;min-height:84px;border-radius:14px;object-fit:cover;background:var(--panel-2)}
.nw-fig{margin:16px 0 0}
.nw-fig+.gcard{margin-top:16px}
.nw-fig img{display:block;width:100%;aspect-ratio:3/2;object-fit:cover;border-radius:2px;background:var(--panel-2)}
.nw-fig.cm img{aspect-ratio:auto;height:auto;max-height:72vh;object-fit:contain}
.nw-cap a{color:inherit;text-decoration:underline;text-underline-offset:2px}
.nw-ai{margin:22px 0 0;font-size:11.5px;line-height:1.3;color:var(--muted);text-align:center}
.nw-h{margin:18px 0 0;font:700 clamp(30px,5.8vw,46px)/1.08 "Playfair Display",Georgia,serif;letter-spacing:-.005em;text-wrap:balance;overflow-wrap:break-word;hyphens:auto;-webkit-hyphens:auto}
.nw-sub{margin:10px 0 0;font:italic 400 17px/1.45 "Source Serif 4",Georgia,serif;color:#4a463f}
#app .nw-text.gcard{display:block;margin:18px 0 0;padding:0 0 18px;border-radius:0;background:none;box-shadow:none;border-bottom:1px solid #1c1b19;font:400 18.5px/1.6 "Source Serif 4",Georgia,serif;color:#1c1b19;text-align:justify;hyphens:auto;-webkit-hyphens:auto;hanging-punctuation:first}
.nw-text p{margin:0;text-indent:1.3em}.nw-text p:first-child{text-indent:0}
.nw-text p:first-child::first-letter{float:left;margin:.07em .09em 0 0;font:700 3.7em/.8 "Playfair Display",Georgia,serif;color:#1c1b19}
@media (min-width:720px){#app .nw-text.gcard{column-count:2;column-gap:34px;column-rule:1px solid var(--line)}}
.nw-tip{display:flex;align-items:center;gap:10px;margin-top:10px;padding:10px 12px;border-radius:16px;background:var(--panel-2);font-size:14px;line-height:1.35;color:#5b5446}
.nw-tip img{width:34px;height:34px;flex:none;object-fit:contain}
.nw-vh{display:flex;align-items:flex-end;justify-content:space-between;gap:10px}.nw-vh .sec-title{margin-bottom:10px}
.nw-all{flex:none;display:inline-flex;align-items:center;gap:6px;margin:0 0 8px;padding:7px 12px;border:0;border-radius:999px;background:#1c1b19;color:#fff;font:800 13.5px/1 Nunito,system-ui,sans-serif;cursor:pointer}.nw-all[hidden]{display:none}.nw-all svg{width:15px;height:15px}
.nw-voc{padding:4px 16px;border-radius:20px;background:#fff;box-shadow:inset 0 0 0 2px var(--line)}
.nw-add{flex:none;display:inline-flex;align-items:center;gap:5px;padding:6px 11px;border:0;border-radius:999px;background:#e7eefc;color:var(--blue-text);font:800 13px/1 Nunito,system-ui,sans-serif;white-space:nowrap;cursor:pointer;transition:background .15s}.nw-add svg{width:14px;height:14px}
.nw-add.on{background:#e2f4ea;color:var(--ok-text)}
.nw-w{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;align-items:center;gap:10px;padding:9px 0;border-bottom:1.5px solid var(--line)}
.nw-w:last-child{border-bottom:0}
.nw-w b{font-weight:800;font-size:16px}.nw-w span{font-size:15px;color:var(--muted)}.nw-w b,.nw-w span{overflow-wrap:anywhere}
.nw-qz{display:flex;flex-direction:column;gap:10px}
.nw-q{padding:14px;border-radius:20px;background:#fff;box-shadow:inset 0 0 0 2px var(--line)}
.nw-qs{display:flex;gap:10px;font-weight:750;font-size:16.5px;line-height:1.35}
.nw-qn{flex:none;width:26px;height:26px;display:grid;place-items:center;border-radius:9px;background:var(--panel-2);font:900 14px/1 Nunito,system-ui,sans-serif;color:var(--muted)}
.nw-opts{display:flex;flex-direction:column;gap:8px;margin-top:12px}
.nw-opts.two{flex-direction:row}.nw-opts.two .nw-o{flex:1;justify-content:center}
.nw-o{display:flex;align-items:center;gap:10px;min-height:46px;padding:10px 14px;border:0;border-radius:14px;background:var(--panel);box-shadow:inset 0 0 0 2px var(--line),0 3px 0 var(--line);font:750 15.5px/1.3 Nunito,system-ui,sans-serif;color:var(--text);text-align:left;cursor:pointer;transition:transform .08s}
.nw-o:active{transform:translateY(2px)}
.nw-o i{flex:none;width:24px;height:24px;display:grid;place-items:center;border-radius:8px;background:var(--panel-2);font-style:normal;font-weight:900;font-size:13px;color:var(--muted)}
.nw-q.done .nw-o{cursor:default;opacity:.55}
.nw-q.done .nw-o.ok,.nw-q.done .nw-o.right{opacity:1;background:#e2f4ea;color:var(--ok-text);box-shadow:inset 0 0 0 2px #9fd3b3}
.nw-q.done .nw-o.no{opacity:1;background:#fde7e2;color:#b3321a;box-shadow:inset 0 0 0 2px #f1b2a4}
.nw-res{display:flex;align-items:center;gap:14px;margin-top:12px;padding:14px;border-radius:20px;background:#fff8df;box-shadow:inset 0 0 0 2px #f1e3ae}
.nw-res[hidden]{display:none}
.nw-res img{width:56px;height:56px;object-fit:contain}.nw-res b{display:block;font:900 22px/1.1 Nunito,system-ui,sans-serif}.nw-res span{font-size:14.5px;color:#5b5446}
.nw-src{display:flex;flex-direction:column;gap:2px;margin-top:20px;font-size:14px;color:var(--muted)}
.nw-src a{display:inline-flex;align-items:center;gap:4px;font-weight:800;color:var(--blue-text)}
.nw-src a svg{width:14px;height:14px}.nw-src span{font-size:12.5px}
.nw-nav{display:flex;margin-top:18px}.nw-nav .btn{flex:1}
.nw-empty{display:flex;flex-direction:column;align-items:center;gap:10px;padding:60px 20px;text-align:center;color:var(--muted)}
.nw-empty img{width:110px;height:110px;object-fit:contain}
.nw-empty .btn{margin-top:6px}
.nw-sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
#app h1[tabindex="-1"]:focus{outline:none}
.nw-card:focus-visible,.nw-day:focus-visible,.nw-o:focus-visible,.nw-add:focus-visible,.nw-all:focus-visible,.nt:focus-visible{outline:2px solid var(--text);outline-offset:2px}
.nt{grid-column:1/-1;display:block;padding:12px 18px 16px;background:#fbf8f1;color:#1c1b19;text-decoration:none;border-radius:6px;box-shadow:inset 0 0 0 1px #d9d0bd,0 4px 0 #e6dccb;transition:transform .08s}
.nt:active{transform:translateY(2px)}
.nt-top{display:flex;align-items:center;justify-content:space-between;gap:10px;font:600 12px/1 "Source Serif 4",Georgia,serif;font-variant-caps:all-small-caps;letter-spacing:.1em;color:#6f695e}
.nt-lv{padding:4px 8px;border-radius:999px;background:var(--c);color:#1c1b19;font:900 12px/1 Nunito,system-ui,sans-serif;letter-spacing:0;font-variant-caps:normal}
.nt-mast{margin-top:6px;padding-bottom:6px;text-align:center;overflow-wrap:anywhere;font:800 clamp(26px,6.4vw,40px)/1.05 "Playfair Display",Georgia,serif;letter-spacing:-.01em;border-bottom:3px double #1c1b19}
.nt-line{display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid #1c1b19;font:600 12.5px/1.2 "Source Serif 4",Georgia,serif;font-variant-caps:all-small-caps;letter-spacing:.1em}
.nt-body{display:flex;gap:16px;margin-top:14px;align-items:stretch}
.nt-img{flex:none;width:42%;max-width:260px;aspect-ratio:3/2;object-fit:cover;border-radius:2px;background:#eee6d6}
.nt-txt{min-width:0;display:flex;flex-direction:column;overflow-wrap:break-word;hyphens:auto;-webkit-hyphens:auto}
.nt-rub{font:600 12.5px/1 "Source Serif 4",Georgia,serif;font-variant-caps:all-small-caps;letter-spacing:.1em;color:#a2345c}
.nt-h{margin-top:6px;font:700 clamp(19px,4.2vw,24px)/1.15 "Playfair Display",Georgia,serif;text-wrap:balance}
.nt-ru{margin-top:6px;font:italic 400 14.5px/1.4 "Source Serif 4",Georgia,serif;color:#4a463f}
.nt-more{margin-top:auto;padding-top:10px;display:flex;align-items:center;gap:4px;font-size:13.5px;color:#6f695e}.nt-more b{color:#1c1b19}.nt-more svg{width:16px;height:16px}
@media (max-width:520px){.nt{padding:10px 14px 14px}.nt-body{flex-direction:column;gap:10px}.nt-img{width:100%;max-width:none}.nw-w{grid-template-columns:minmax(0,1fr) auto;row-gap:2px}.nw-w span{grid-column:1}.nw-w .nw-add{grid-column:2;grid-row:1/3}.nw-th{width:84px;min-height:84px}.nw-lv small{font-size:11px}#app .nw-text.gcard{font-size:17.5px;text-align:left}}
@media (max-width:400px){.nw-lc{width:56px;height:56px;border-radius:16px}.nw-lc img{width:42px;height:42px}.nw-lv small{font-size:10.5px;white-space:normal;text-align:center;max-width:64px}.nw-mt,.nw-ml{font-size:11.5px;letter-spacing:.06em}}
@media (prefers-reduced-motion:reduce){.nw-card,.nw-o,.nw-lv,.nt,.nw-add,.nw-lc img{transition:none}.nw-card:active,.nw-o:active,.nt:active{transform:none}}`;
    document.head.append(s);
  }

  /* открыли страницу прямо на #vk-news, а файл догрузился позже маршрутизатора */
  if (/^#vk-news/.test(location.hash) && document.querySelector('#app')) setTimeout(() => { if (/^#vk-news/.test(location.hash)) route(location.hash) }, 0);
  return { route, tile };
})();
