/* НОВОСТИ НА НЕМЕЦКОМ: выпуск раз в неделю (пн), 5–6 коротких новостей, текст отдельно под уровень A1/A2/B1/B2.
   Данные: data/news/index.json {latest, days:[{d, n}]}, data/news/<дата>.json {date, items:[{id, topic, ru, src:{name,url}, lv:{A1:{t,x,v,q,au?}}}]}.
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
    play: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/></svg>',
    stop: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>',
    snd: ic('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
    chk: ic('<path d="M5 12.5l4.5 4.5L19 7.5"/>'), ext: ic('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>')
  };

  /* ---------- данные ---------- */
  const get = u => fetch(u, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json() });
  let IDX = null; const DAY = {};
  const idx = () => IDX || (IDX = get('data/news/index.json').catch(e => { IDX = null; throw e }));
  const day = d => DAY[d] || (DAY[d] = get('data/news/' + d + '.json').catch(e => { delete DAY[d]; throw e }));
  const st = () => { try { return JSON.parse(localStorage.getItem('dvnews')) || {} } catch (e) { return {} } };
  const stSet = o => { try { localStorage.setItem('dvnews', JSON.stringify(o)) } catch (e) { } };
  const curLv = () => { const l = st().lv; return LVS.includes(l) ? l : 'A2' };
  const setLv = l => { const o = st(); o.lv = l; stSet(o) };
  const res = (d, id, lv) => (st().r || {})[d + '/' + id + '/' + lv];
  const setRes = (d, id, lv, v) => { const o = st(); (o.r = o.r || {})[d + '/' + id + '/' + lv] = v; stSet(o) };
  const pickLv = it => { const l = curLv(); if (it.lv[l]) return l; return LVS.find(x => it.lv[x]) };
  const dLong = d => { const t = new Date(d + 'T12:00:00'); return `${WD[t.getDay()]}, ${t.getDate()} ${MON[t.getMonth()]}` };
  const todayIso = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}` };
  const dShort = d => { const t = new Date(d + 'T12:00:00'); return `${t.getDate()} ${MON[t.getMonth()]}` };
  const ru = (n, a, b, c) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c };
  const shuf = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]] } return a };

  /* ---------- озвучка: свой mp3 (OmniVoice), если есть, иначе голос браузера ---------- */
  const SP = { a: null, btn: null };
  function spStop() { try { speechSynthesis.cancel() } catch (e) { } if (SP.a) { SP.a.pause(); SP.a = null } if (SP.btn) { SP.btn.classList.remove('on'); SP.btn.innerHTML = SP.btn.dataset.idle; SP.btn = null } }
  function deVoice() { try { const v = speechSynthesis.getVoices().filter(v => /^de/i.test(v.lang)); return v.find(v => /Anna|Petra|Markus|Google/i.test(v.name)) || v[0] } catch (e) { return null } }
  function say(text, btn, au, rate) {
    const was = SP.btn === btn && btn; spStop(); if (was) return;
    if (btn) { SP.btn = btn; btn.dataset.idle = btn.dataset.idle || btn.innerHTML; btn.classList.add('on'); btn.innerHTML = I.stop + 'Стоп' }
    const done = () => { if (SP.btn === btn) spStop() };
    if (au) { const a = new Audio(au); SP.a = a; a.onended = done; a.play().catch(() => { SP.a = null; tts(text, done, rate) }); return }
    tts(text, done, rate);
  }
  function tts(text, done, rate) {
    if (!window.speechSynthesis) return done();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'de-DE'; u.rate = rate || .92; const v = deVoice(); if (v) u.voice = v;
    u.onend = u.onerror = done; speechSynthesis.speak(u);
  }

  /* ---------- общие куски ---------- */
  const app = () => Q('#app');
  const top = (back, title) => typeof topbar === 'function' ? topbar(back, title) : `<div class="top"><a class="iconbtn" href="#${back}" aria-label="Назад">${I.back}</a><div class="ttl">${title}</div></div>`;
  const chip = t => { const c = TOP[t] || ['Новости', '#eee', '#555']; return `<span class="nw-tp" style="--b:${c[1]};--f:${c[2]}">${E(c[0])}</span>` };
  const lvBar = (lv, cls = '') => `<div class="nw-lvs ${cls}" role="radiogroup" aria-label="Уровень">${LVS.map(l => `<button type="button" role="radio" aria-checked="${l === lv}" class="nw-lv${l === lv ? ' on' : ''}" data-lv="${l}" style="--c:${LVBG[l]}"><b>${l}</b><small>${LVN[l]}</small></button>`).join('')}</div>`;
  const onLv = (root, fn) => QQ('.nw-lv', root).forEach(b => b.onclick = () => { if (b.dataset.lv === curLv()) return; setLv(b.dataset.lv); fn() });
  const loading = () => { const a = app(); if (a) a.innerHTML = top('', 'Новости') + `<div class="nw-empty"><img src="img/pip_normal.webp" alt=""><p>Пип несёт свежую газету…</p></div>` };
  const fail = () => { const a = app(); if (a) a.innerHTML = top('', 'Новости') + `<div class="nw-empty"><img src="img/pip_sad.webp" alt=""><p>Новости не загрузились. Проверь интернет и обнови страницу.</p></div>` };
  const fin = () => { scrollTo(0, 0); try { if (typeof mkAfter === 'function') mkAfter(app()) } catch (e) { } };

  /* ---------- список новостей дня ---------- */
  async function viewDay(d) {
    const ix = await idx(); d = d || ix.latest; const J = await day(d); const lv = curLv();
    const days = (ix.days || []).map(x => x.d || x).filter(x => x !== d).slice(0, 7);
    const isNew = d === ix.latest, isToday = d === todayIso();
    const cards = J.items.map((it, i) => {
      const l = pickLv(it), L = it.lv[l], r = res(d, it.id, l);
      const badge = r ? `<span class="nw-done${r[0] === r[1] ? ' ok' : ''}">${I.chk}${r[0]}/${r[1]}</span>` : `<span class="nw-go">${I.chev}</span>`;
      return `<a class="nw-card" href="#vk-news-${d}-${it.id}">${it.img ? `<img class="nw-th" src="${E(it.img)}" alt="" loading="lazy">` : `<div class="nw-n">${i + 1}</div>`}<div class="grow"><div class="nw-meta">${chip(it.topic)}${l !== lv ? `<span class="nw-tp" style="--b:#eee;--f:#555">${l}</span>` : ''}</div><div class="nw-ct" lang="de">${E(L.t)}</div><div class="nw-cr">${E(it.ru)}</div></div>${badge}</a>`
    }).join('');
    app().innerHTML = top('', 'Новости') + `
      <div class="nw-hero"><img src="img/pip_happy.webp" alt="Пип"><div class="grow"><div class="nw-k">${isToday ? 'Сегодня' : isNew ? 'Свежий выпуск' : 'Архив'} · ${dLong(d)}</div><h1>Новости на немецком</h1><p>${J.items.length} ${ru(J.items.length, 'короткая новость', 'короткие новости', 'коротких новостей')}. Текст под твой уровень, слова и вопросы как на экзамене.</p></div></div>
      ${lvBar(lv)}
      <div class="nw-list">${cards}</div>
      ${days.length ? `<div class="sec-title">Прошлые выпуски</div><div class="nw-days">${days.map(x => `<a class="nw-day" href="#vk-news-${x}">${dShort(x)}</a>`).join('')}${d !== ix.latest ? `<a class="nw-day on" href="#vk-news">Свежий выпуск</a>` : ''}</div>` : ''}
      <p class="tiny muted nw-foot">Тексты написаны для учеников по фактам из открытых новостных источников, ссылка на источник есть под каждой новостью.</p>`;
    onLv(app(), () => viewDay(d));
    fin();
  }

  /* ---------- одна новость ---------- */
  async function viewItem(d, id) {
    const J = await day(d); const i = J.items.findIndex(x => x.id === id); if (i < 0) return viewDay(d);
    const it = J.items[i], lv = pickLv(it), L = it.lv[lv], nx = J.items[i + 1];
    const plain = L.t + '. ' + L.x.join(' ');
    const qs = L.q.map((q, n) => {
      if (q.k === 'rf') return `<div class="nw-q" data-n="${n}"><div class="nw-qs" lang="de"><span class="nw-qn">${n + 1}</span>${E(q.s)}</div><div class="nw-opts two"><button type="button" class="nw-o" data-v="1">Richtig</button><button type="button" class="nw-o" data-v="0">Falsch</button></div></div>`;
      const o = shuf(q.o.map((t, k) => ({ t, k })));
      return `<div class="nw-q" data-n="${n}"><div class="nw-qs" lang="de"><span class="nw-qn">${n + 1}</span>${E(q.q)}</div><div class="nw-opts">${o.map((x, j) => `<button type="button" class="nw-o" data-v="${x.k}"><i>${'abc'[j]}</i><span lang="de">${E(x.t)}</span></button>`).join('')}</div></div>`;
    }).join('');
    const r0 = res(d, id, lv);
    app().innerHTML = top('vk-news' + (d ? '-' + d : ''), 'Новости') + `
      <div class="nw-art">
        <div class="nw-meta">${chip(it.topic)}<span class="nw-date">${dShort(d)}</span></div>
        ${lvBar(lv, 'mini')}
        <h1 class="nw-h" lang="de">${E(L.t)}</h1>
        <div class="nw-sub">${E(it.ru)}</div>
        ${it.img ? `<figure class="nw-fig"><img src="${E(it.img)}" alt="${E(it.alt || '')}"></figure>` : ''}
        <div class="nw-acts"><button type="button" class="btn small nw-say">${I.play}Слушать</button><button type="button" class="btn small nw-slow">${I.snd}Медленно</button></div>
        <div class="gcard nw-text" lang="de">${L.x.map(p => `<p>${E(p)}</p>`).join('')}</div>
        <div class="nw-tip"><img src="img/ic_pipdict.webp" alt="">Выдели незнакомое слово, и Пип переведёт его и сохранит в твой словарь.</div>
        <div class="sec-title">Слова из новости</div>
        <div class="gcard nw-voc">${L.v.map(([de, r]) => `<div class="nw-w"><button type="button" class="nw-ws" data-t="${E(de)}" aria-label="Послушать">${I.snd}</button><b lang="de">${E(de)}</b><span>${E(r)}</span></div>`).join('')}</div>
        <div class="sec-title">Проверь себя</div>
        <div class="nw-qz">${qs}</div>
        <div class="nw-res" ${r0 ? '' : 'hidden'}>${r0 ? resHtml(r0) : ''}</div>
        <div class="nw-src">Факты: <a href="${E(it.src.url)}" target="_blank" rel="noopener">${E(it.src.name)} ${I.ext}</a><span>Текст написан для учеников, оригинал на другом языке или сложнее.</span></div>
        <div class="nw-nav">${nx ? `<a class="btn primary" href="#vk-news-${d}-${nx.id}">Следующая новость ${I.next}</a>` : `<a class="btn primary" href="#vk-news${d ? '-' + d : ''}">Все новости выпуска</a>`}</div>
        ${it.img ? `<p class="nw-ai">Иллюстрация создана ИИ</p>` : ''}
      </div>`;
    const root = app();
    onLv(root, () => viewItem(d, id));
    Q('.nw-say', root).onclick = e => say(plain, e.currentTarget, L.au, .95);
    Q('.nw-slow', root).onclick = e => say(plain, e.currentTarget, null, .72);
    QQ('.nw-ws', root).forEach(b => b.onclick = () => say(b.dataset.t, null, null, .85));
    const ans = {};
    QQ('.nw-q', root).forEach(box => {
      const n = +box.dataset.n, q = L.q[n];
      QQ('.nw-o', box).forEach(b => b.onclick = () => {
        if (n in ans) return;
        const v = +b.dataset.v, ok = q.k === 'rf' ? (v === 1) === q.a : v === q.c;
        ans[n] = ok; box.classList.add('done');
        b.classList.add(ok ? 'ok' : 'no');
        if (!ok) QQ('.nw-o', box).forEach(x => { const xv = +x.dataset.v; if (q.k === 'rf' ? (xv === 1) === q.a : xv === q.c) x.classList.add('right') });
        if (Object.keys(ans).length === L.q.length) {
          const s = Object.values(ans).filter(Boolean).length, r = [s, L.q.length]; setRes(d, id, lv, r);
          const el = Q('.nw-res', root); el.hidden = false; el.innerHTML = resHtml(r); el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });
    });
    fin();
  }
  const resHtml = r => { const all = r[0] === r[1]; return `<img src="img/${all ? 'pip_happy' : r[0] ? 'pip_normal' : 'pip_sad'}.webp" alt=""><div><b>${r[0]} из ${r[1]}</b><span>${all ? 'Всё понял, отлично!' : r[0] ? 'Почти. Перечитай абзац, где ошибся.' : 'Попробуй уровень полегче или послушай текст ещё раз.'}</span></div>` };

  /* ---------- маршрут и плитка ---------- */
  function route(h) {
    spStop(); css(); try { if (typeof mkHide === 'function') mkHide() } catch (e) { }
    h = String(h || '').replace(/^#/, '');
    const m = h.match(/^vk-news(?:-(\d{4}-\d{2}-\d{2}))?(?:-([a-z0-9-]+))?$/);
    if (!IDX) loading();
    const go = m && m[2] ? viewItem(m[1], m[2]) : viewDay(m && m[1]);
    go.catch(fail);
  }
  function tile() {
    css();
    const lv = curLv();
    idx().then(ix => day(ix.latest)).then(J => { const el = Q('#nwtile .nw-tn'); if (el) el.textContent = `${J.date === todayIso() ? 'Сегодня' : 'Выпуск ' + dShort(J.date)} · ${J.items.length} ${ru(J.items.length, 'новость', 'новости', 'новостей')}` }).catch(() => { });
    return `<a id="nwtile" class="nw-tile" href="#vk-news"><img src="img/pip_happy.webp" alt=""><div class="grow"><div class="nw-tk">Чтение на немецком</div><div class="nw-tt">Новости на немецком</div><div class="nw-tn">Свежие новости на твоём уровне</div></div><span class="nw-tl" style="--c:${LVBG[lv]}">${lv}</span></a>`;
  }

  /* ---------- стили ---------- */
  let CSS = 0;
  function css() {
    if (CSS) return; CSS = 1;
    const s = document.createElement('style'); s.id = 'nw-css';
    s.textContent = `
.nw-hero{display:flex;align-items:center;gap:16px;margin-top:6px;padding:18px;border-radius:24px;background:#fff8df;box-shadow:inset 0 0 0 2px #f1e3ae}
.nw-hero img{width:88px;height:88px;flex:none;object-fit:contain}
.nw-hero h1{margin:2px 0 0;font:800 clamp(24px,5vw,32px)/1.05 Nunito,system-ui,sans-serif;letter-spacing:-.03em;text-wrap:balance}
.nw-hero p{margin:6px 0 0;font-size:15px;line-height:1.4;color:#5b5446}
.nw-k{font-size:13px;font-weight:800;color:#8a6a00}
.nw-k::first-letter{text-transform:uppercase}
.nw-lvs{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:14px 0 4px}
.nw-lv{display:flex;flex-direction:column;align-items:center;gap:1px;padding:9px 4px 8px;border:0;border-radius:16px;background:#fff;box-shadow:inset 0 0 0 2px var(--line),0 3px 0 var(--line);cursor:pointer;font-family:Nunito,system-ui,sans-serif;color:var(--text);-webkit-tap-highlight-color:transparent;transition:transform .08s}
.nw-lv b{font-size:19px;font-weight:900;letter-spacing:-.02em;line-height:1.1}
.nw-lv small{font-size:11.5px;font-weight:700;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.nw-lv.on{background:var(--c);box-shadow:inset 0 0 0 2px rgba(0,0,0,.12),0 3px 0 rgba(0,0,0,.14)}
.nw-lv.on small{color:rgba(0,0,0,.62)}
.nw-lv:active{transform:translateY(2px)}
.nw-lvs.mini{grid-template-columns:repeat(4,auto);justify-content:start;gap:6px;margin:12px 0 0}
.nw-lvs.mini .nw-lv{flex-direction:row;padding:5px 12px;border-radius:999px;box-shadow:inset 0 0 0 2px var(--line)}
.nw-lvs.mini .nw-lv b{font-size:14px}.nw-lvs.mini .nw-lv small{display:none}
.nw-lvs.mini .nw-lv.on{box-shadow:inset 0 0 0 2px rgba(0,0,0,.12)}
.nw-list{display:flex;flex-direction:column;gap:10px;margin-top:12px}
.nw-card{display:flex;align-items:center;gap:14px;padding:14px 14px 14px 12px;border-radius:20px;background:#fff;box-shadow:inset 0 0 0 2px var(--line),0 4px 0 var(--line);text-decoration:none;color:inherit;transition:transform .08s}
.nw-card:active{transform:translateY(2px)}
.nw-n{flex:none;align-self:flex-start;width:34px;height:34px;display:grid;place-items:center;border-radius:12px;background:var(--panel-2);font:900 16px/1 Nunito,system-ui,sans-serif;color:var(--muted)}
.nw-meta{display:flex;align-items:center;flex-wrap:wrap;gap:6px}
.nw-tp{display:inline-flex;align-items:center;padding:3px 9px;border-radius:999px;background:var(--b);color:var(--f);font:800 12px/1.3 Nunito,system-ui,sans-serif}
.nw-ct{margin-top:6px;font:800 18px/1.2 Nunito,system-ui,sans-serif;letter-spacing:-.015em;text-wrap:balance}
.nw-cr{margin-top:3px;font-size:13.5px;line-height:1.35;color:var(--muted)}
.nw-go{flex:none;color:#b8b0a0}
.nw-done{flex:none;display:inline-flex;align-items:center;gap:3px;padding:4px 9px;border-radius:999px;background:#fdeee0;color:#a4500e;font:800 13px/1 Nunito,system-ui,sans-serif}
.nw-done.ok{background:#e2f4ea;color:var(--ok-text)}.nw-done svg{width:14px;height:14px}
.nw-days{display:flex;flex-wrap:wrap;gap:8px}
.nw-day{padding:8px 14px;border-radius:999px;background:#fff;box-shadow:inset 0 0 0 2px var(--line);font-weight:800;font-size:14px;color:var(--text);text-decoration:none}
.nw-day.on{background:#fff8df}
.nw-foot{margin-top:22px}
.nw-art{padding-bottom:10px}
.nw-art>.nw-meta{margin-top:10px}
.nw-date{font-size:13px;font-weight:700;color:var(--muted)}
.nw-th{flex:none;align-self:stretch;width:112px;min-height:84px;border-radius:14px;object-fit:cover;background:var(--panel-2)}
.nw-fig{margin:16px 0 0}
.nw-fig img{display:block;width:100%;aspect-ratio:3/2;object-fit:cover;border-radius:22px;background:var(--panel-2)}
.nw-ai{margin:22px 0 0;font-size:11.5px;line-height:1.3;color:var(--muted);opacity:.8;text-align:center}
.nw-h{margin:12px 0 0;font:800 clamp(26px,5.2vw,38px)/1.06 Nunito,system-ui,sans-serif;letter-spacing:-.03em;text-wrap:balance}
.nw-sub{margin-top:6px;font-size:15px;line-height:1.4;color:var(--muted)}
.nw-acts{display:flex;gap:8px;margin-top:14px}
.nw-acts .btn{flex:0 0 auto}
.nw-acts .btn.on{background:#fff8df}
.nw-text{gap:0;padding:20px 20px 6px;font-size:18px;line-height:1.62}
.nw-text p{margin:0 0 14px}
.nw-tip{display:flex;align-items:center;gap:10px;margin-top:10px;padding:10px 12px;border-radius:16px;background:var(--panel-2);font-size:14px;line-height:1.35;color:#5b5446}
.nw-tip img{width:34px;height:34px;flex:none;object-fit:contain}
.nw-voc{gap:0;padding:6px 16px}
.nw-w{display:grid;grid-template-columns:auto minmax(0,1fr) minmax(0,1fr);align-items:center;gap:10px;padding:9px 0;border-bottom:1.5px solid var(--line)}
.nw-w:last-child{border-bottom:0}
.nw-w b{font-weight:800;font-size:16px}.nw-w span{font-size:15px;color:var(--muted)}
.nw-ws{width:34px;height:34px;display:grid;place-items:center;border:0;border-radius:12px;background:#e7eefc;color:var(--blue-text);cursor:pointer}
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
.nw-tile{grid-column:1/-1;display:flex;align-items:center;gap:14px;padding:14px 16px;border-radius:22px;background:#fff8df;box-shadow:inset 0 0 0 2px #f1e3ae,0 4px 0 #f1e3ae;text-decoration:none;color:inherit;transition:transform .08s}
.nw-tile:active{transform:translateY(2px)}
.nw-tile img{width:64px;height:64px;flex:none;object-fit:contain}
.nw-tk{font-size:12.5px;font-weight:800;color:#8a6a00}
.nw-tt{font:800 21px/1.1 Nunito,system-ui,sans-serif;letter-spacing:-.02em}
.nw-tn{margin-top:3px;font-size:14px;color:#5b5446}
.nw-tl{flex:none;padding:6px 11px;border-radius:12px;background:var(--c);font:900 16px/1 Nunito,system-ui,sans-serif}
@media (max-width:520px){.nw-th{width:84px;min-height:84px}.nw-fig img{border-radius:18px}.nw-hero{padding:14px;gap:12px}.nw-hero img{width:64px;height:64px}.nw-lv small{font-size:10.5px}.nw-text{padding:16px 16px 4px;font-size:17px}.nw-w{grid-template-columns:auto 1fr;row-gap:0}.nw-w span{grid-column:2}}
@media (prefers-reduced-motion:reduce){.nw-card,.nw-o,.nw-lv,.nw-tile{transition:none}}`;
    document.head.append(s);
  }

  /* открыли страницу прямо на #vk-news, а файл догрузился позже маршрутизатора */
  if (/^#vk-news/.test(location.hash) && document.querySelector('#app')) setTimeout(() => { if (/^#vk-news/.test(location.hash)) route(location.hash) }, 0);
  return { route, tile };
})();
