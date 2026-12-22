/* ВИДЕОКУРС «Немецкий за 50 уроков»: уровни → уроки → видео (YouTube), конспект, слова, 6 игр, тесты,
   повтор ошибок и связи урок ↔ тема ↔ задание экзамена ↔ слово.
   Данные: vk/index.wasm (список уроков, темы, связи), vk/<LV>.wasm (уроки уровня), vk/exam.wasm (задание → темы),
   vk/words.wasm (слово → уроки). Сборка: course/build/build_site.py. Прогресс — в общем P сайта:
   vw<key> просмотр · vq<key> тест · vg<key>.<игра> игры · vb<LV>_<блок> контрольная блока · vf<LV> итог уровня ·
   vx<item> ошибка (s — раз ошибся, t — верно подряд, done — исправлена). */
const VK = (() => {
  const LVN = { A00: 'С нуля', A0: 'Первые шаги', A1: 'Начальный', A2: 'Базовый', B1: 'Средний', B2: 'Выше среднего', C1: 'Продвинутый', GR: 'Грамматика' };
  const LVS = Object.keys(LVN).filter(l => l !== 'GR');
  const LVBG = { A00: '#86e6d5', A0: '#7fd77a', A1: '#cbe35a', A2: '#f4e170', B1: '#6fc0e2', B2: '#7fa2ff', C1: '#a98bff', GR: '#ffb15c' };   /* цвета из заставки автора (выбор пользователя 29.11) */
  const SITE_LV = { A00: 'a1', A0: 'a1', A1: 'a1', A2: 'a2', B1: 'b1', B2: 'b2', C1: 'b2', GR: 'b1' };
  const SITE_ORD = ['a1', 'a2', 'b1', 'b2'];
  const BLOCK = 5, PASS = .7, PASS_FINAL = .75;
  /* 03.12 unslop: одна система иконок вместо символов шрифта (у ✓ ✕ ▶ ↻ разная толщина в разных шрифтах) */
  const gi = (d, fill) => `<svg class="vk-gi" viewBox="0 0 24 24" aria-hidden="true" ${fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"'}>${d}</svg>`;
  const SV_CHK = gi('<path d="M5 12.5l4.5 4.5L19 7.5"/>'), SV_X = gi('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'), SV_PLUS = gi('<path d="M12 5.5v13M5.5 12h13"/>'),
    SV_PLAY = gi('<path d="M8 5.5v13l10.5-6.5z"/>', 1), SV_RE = gi('<path d="M19 12a7 7 0 1 1-2.05-4.95"/><path d="M19 4.5v4h-4"/>'), SV_UP = gi('<path d="M6.5 14.5L12 9l5.5 5.5"/>'), SV_DN = gi('<path d="M6.5 9.5L12 15l5.5-5.5"/>'), SV_STAR = gi('<path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/>', 1);
  const GAMES = [
    { k: 'pairs', n: 'Пары', s: 'Слово и перевод', i: 'ic_puzzle', need: j => j.vocab.length >= 4 },
    { k: 'build', n: 'Собери предложение', s: 'Слова по порядку', i: 'ic_write', need: j => buildable(j).length >= 3 },
    { k: 'listen', n: 'На слух', s: 'Что сказал Пип?', i: 'ui_listen', need: j => j.sents.length >= 3 && !!window.speechSynthesis },
    { k: 'speed', n: 'Скорость', s: '60 секунд: верно или нет', i: 'ui_streak', need: j => j.vocab.length >= 4 },
    { k: 'gaps', n: 'Пропуски', s: 'Вставь слово', i: 'ic_gap', need: j => j.gaps.length >= 2 },
    { k: 'write', n: 'Напиши слово', s: 'По-русски → по-немецки', i: 'ic_pipbook', need: j => j.vocab.length >= 4 },
    { k: 'fix', n: 'Найди ошибку', s: 'Нажми на неверное слово', i: 'ui_review', need: j => (j.fix || []).length >= 3 },
  ];
  let IX = null, IXP = null, LC = {}, EXM = null, WRD = null, BYKEY = {}, BYTAG = {};
  let TAB = 'notes', STREAK = 0, OPEN1 = null;
  document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[data-vko]'); if (a) OPEN1 = a.dataset.vko }, true);

  /* ---------- utils ---------- */
  const shuf = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]] } return a };
  const pick = (a, n) => shuf(a).slice(0, n);
  const fmtT = t => { t = Math.max(0, t | 0); const h = t / 3600 | 0, m = (t % 3600) / 60 | 0, s = t % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0') };
  const kLabel = k => { const [lv, no] = k.split('_'); if (lv === 'GR') { const L = BYKEY[k]; return L && L.glv && IX ? L.glv + '-гр' + (grOf(L.glv).indexOf(L) + 1) : 'гр-' + (+no) } return lv + '-' + (+no) };
  const GR_AU = false;   /* озвучка фраз грамматики ещё не сделана: игру «На слух» в уроках GR не показываем */
  const lvName = lv => lv === 'GR' ? 'Грамматика' : lv;
  const lvOf = k => k.split('_')[0];
  const noOf = k => +k.split('_')[1];
  const ru = (n, a, b, c) => { const x = n % 10, y = n % 100; return x === 1 && y !== 11 ? a : x >= 2 && x <= 4 && (y < 12 || y > 14) ? b : c };
  const pct = (s, t) => t ? Math.round(s / t * 100) : 0;
  const starN = p => p >= .95 ? 3 : p >= .8 ? 2 : p >= .6 ? 1 : 0;
  const stars = (s, t) => { if (!t) return ''; const n = starN(s / t); return `<span class="vk-stars" aria-label="${n} из 3">${SV_STAR.repeat(n)}<i>${SV_STAR.repeat(3 - n)}</i></span>` };
  const dnorm = s => String(s || '').toLowerCase().replace(/ß/g, 'ss').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/[.,!?;:„“"«»()]/g, '').replace(/\s+/g, ' ').trim();
  const lev = (a, b) => { if (Math.abs(a.length - b.length) > 2) return 9; const d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t } } return d[b.length] };
  const sayBtn = (t, label = '') => `<button class="vk-say" type="button" data-say="${esc(t)}" aria-label="Озвучить"><img src="img/ui_say.webp" alt="">${label}</button>`;
  const load = () => IXP || (IXP = gz('vk/index.wasm').then(j => {
    IX = j; BYKEY = {}; BYTAG = {};
    j.lessons.forEach(([key, yt, dur, title, tags, goal, has]) => {
      const L = { key, yt, dur, title: title || 'Урок ' + noOf(key), tags, goal, has: !!has, lv: lvOf(key), no: noOf(key) };
      BYKEY[key] = L; tags.forEach((t, i) => (BYTAG[t] || (BYTAG[t] = [])).push([L, i]));
    });
    Object.entries(j.grLv || {}).forEach(([k, v]) => { if (BYKEY[k]) BYKEY[k].glv = v });
    return j;
  }).catch(e => { IXP = null; throw e }));
  const lvLoad = lv => LC[lv] || (LC[lv] = gz('vk/' + lv + '.wasm').catch(e => { delete LC[lv]; throw e }));
  const lesson = async key => { const d = await lvLoad(lvOf(key)); return d[key] || null };
  const examLoad = () => EXM ? Promise.resolve(EXM) : gz('vk/exam.wasm').then(j => EXM = j);
  const wordsLoad = () => WRD ? Promise.resolve(WRD) : gz('vk/words.wasm').then(j => WRD = j);
  const lessonsOf = lv => IX.lessons.map(x => BYKEY[x[0]]).filter(L => L.lv === lv);
  const grOf = lv => IX.lessons.map(x => BYKEY[x[0]]).filter(L => L.lv === 'GR' && L.glv === lv);   /* грамматика уровня, в порядке тем */
  const seqOf = L => L.lv === 'GR' ? grOf(L.glv) : lessonsOf(L.lv);
  const homeLv = L => L.lv === 'GR' ? (L.glv || 'A1') : L.lv;
  const secIdx = slug => { const s = SECS.find(x => x.slug === slug); return s ? s.idx : -1 };
  const exHref = (slug, id) => { const si = secIdx(slug); return si < 0 ? null : `#e-${si}-${id}` };
  const exTitle = id => (IX && IX.titles && IX.titles[id]) || 'Задание ' + id;
  const loading = (t = 'Пип включает видеокурс…') => { $('#app').innerHTML = `<div class="loading"><div><img src="img/pip_normal.webp" alt=""><p>${t}</p></div></div>` };
  const fail = h => { if (typeof h === 'string' && location.hash.slice(1) !== h) return; logE('fail'); $('#app').innerHTML = topbar('', 'Видеокурс') + '<div class="empty"><img src="img/pip_sad.webp" alt=""><p>Видеокурс не загрузился. Проверь интернет и обнови страницу.</p><div class="btns" style="justify-content:center"><button class="btn primary" type="button" onclick="location.reload()">Обновить</button></div></div>' };
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-say]'); if (b && b.closest('#app')) { e.preventDefault(); sayWord(b.dataset.say) } });


  /* ---------- VOICE: Piper, голос de_DE-thorsten-high, озвучено заранее (course/tts/gen_audio.py).
     vk/au.wasm: текст → [пачка, смещение, длина]; vk/au/<пачка>.mp3: склеенные mp3. Чего нет в индексе — голос браузера.
     На опубликованном сайте пачки лежат в хранилище артефакта (/_blob/<id>, строка base64 в .js, course/tts/pack_assets.py):
     vk/au_ids.json — {пачка: id}. Локально без него берутся mp3. ---------- */
  const AU = { idx: null, ids: {}, p: null, packs: {}, ctx: null, src: null, n: 0 };
  const auKey = s => String(s || '').replace(/\s+/g, ' ').trim();
  const auIdx = () => AU.p || (AU.p = Promise.all([gz('vk/au.wasm').catch(() => ({})), fetch('vk/au_ids.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : {}).catch(() => ({}))]).then(([j, ids]) => { AU.ids = ids || {}; return AU.idx = j || {} }));
  const b64buf = s => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u.buffer };
  /* 03.12: размер пачки из индекса идёт в адрес, иначе кэш картинок/звука (sw.js) отдаёт старую пачку к новому индексу и слово молчит */
  const auSz = g => { if (!AU.sz && AU.idx) { AU.sz = {}; for (const k in AU.idx || {}) { const r = AU.idx[k], e = r[1] + r[2]; if (!(AU.sz[r[0]] >= e)) AU.sz[r[0]] = e } } return (AU.sz || {})[g] || 0 };
  const auMp3 = g => fetch('vk/au/' + g + '.mp3?s=' + auSz(g), { cache: 'no-cache' }).then(r => { if (!r.ok) throw 0; return r.arrayBuffer() });
  const auPack = g => AU.packs[g] || (AU.packs[g] = (AU.ids[g]
    ? fetch('/_blob/' + AU.ids[g]).then(r => { if (!r.ok) throw 0; return r.text() }).then(t => b64buf(t.trim().replace(/^"|"$/g, ''))).catch(() => auMp3(g))
    : auMp3(g)).catch(e => { delete AU.packs[g]; throw e }));
  const auWarm = texts => auIdx().then(() => { const gs = new Set(); texts.forEach(t => { const r = AU.idx[auKey(t)]; if (r) gs.add(r[0]) }); [...gs].slice(0, 4).forEach(g => auPack(g).catch(() => { })) });
  function vkToast(t) { let el = document.getElementById('vktoast'); if (!el) { el = document.createElement('div'); el.id = 'vktoast'; el.className = 'vk-toast'; document.body.append(el) } el.textContent = t; el.classList.add('on'); clearTimeout(vkToast.t); vkToast.t = setTimeout(() => el.classList.remove('on'), 2200) }
  const noVoice = () => vkToast('Для этого текста озвучки пока нет');
  const AU_RATE = .9;   /* скорость озвучки: голос Piper записан в быстром темпе, для ученика замедляем без изменения высоты */
  /* 03.12: громкость озвучки выравнивается: отдельные слова в паках записаны на ~6 дБ тише предложений.
     Каждая запись доводится до одной средней громкости речи (−22 дБFS по активной части), сверху ограничитель от перегруза */
  const AU_T = -22;
  function auLevel(ab) {
    const x = ab.getChannelData(0), n = 480; let s = 0, c = 0, pk = 0;
    for (let i = 0; i + n <= x.length; i += n) { let e = 0; for (let j = i; j < i + n; j++) { const v = x[j]; e += v * v; const a = v < 0 ? -v : v; if (a > pk) pk = a } e /= n; if (e > 3.16e-5) { s += e; c++ } }
    if (!c) return 1; let g = Math.pow(10, (AU_T - 10 * Math.log10(s / c)) / 20); g = Math.min(4, Math.max(.6, g)); if (pk && pk * g > 1.2) g = Math.max(.6, 1.2 / pk); return g;
  }
  function auOut() { if (!AU.lim) { const l = AU.ctx.createDynamicsCompressor(); l.threshold.value = -3; l.knee.value = 0; l.ratio.value = 20; l.attack.value = .002; l.release.value = .12; l.connect(AU.ctx.destination); AU.lim = l } return AU.lim }
  function auRoute() {
    if (AU.g) return true; if (!AU.ctx || !AU.el || AU.ctx.state !== 'running') return false;
    try { const sn = AU.ctx.createMediaElementSource(AU.el), g = AU.ctx.createGain(); sn.connect(g); g.connect(auOut()); AU.g = g } catch (e) { AU.g = null } return !!AU.g;
  }
  function pipSay(t, orig, rate) {
    orig = Date.now() - (AU.sayClick || 0) < 900 ? noVoice : () => { };   /* голос браузера не используем; «озвучки нет» — только на нажатие кнопки озвучки, не на автоозвучку в играх */
    const k = auKey(t), my = ++AU.n;
    try { if (!AU.ctx) AU.ctx = new (window.AudioContext || window.webkitAudioContext)(); if (AU.ctx.state === 'suspended') AU.ctx.resume() } catch (e) { return orig(t) }
    if (window.speechSynthesis) speechSynthesis.cancel(); try { AU.src && AU.src.stop() } catch (e) { } try { AU.el && AU.el.pause() } catch (e) { }
    if (!AU.el) { try { AU.el = new Audio(); AU.el.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='; const pr0 = AU.el.play(); if (pr0 && pr0.catch) pr0.catch(() => { }) } catch (e) { AU.el = null } }
    const viaBuffer = (buf, r) => new Promise((ok, no) => AU.ctx.decodeAudioData(buf.slice(r[1], r[1] + r[2]), ok, no)).then(ab => { if (my !== AU.n) return; const sn = AU.ctx.createBufferSource(); sn.buffer = ab; sn.playbackRate.value = rate || AU_RATE; const gn = AU.ctx.createGain(); gn.gain.value = auLevel(ab); sn.connect(gn); gn.connect(auOut()); sn.start(); AU.src = sn });
    const viaAudio = (buf, r) => { const a = AU.el; if (!a) return Promise.reject(0);
      if (AU.url) URL.revokeObjectURL(AU.url); AU.url = URL.createObjectURL(new Blob([buf.slice(r[1], r[1] + r[2])], { type: 'audio/mpeg' }));
      a.src = AU.url; a.preservesPitch = true; a.mozPreservesPitch = true; a.webkitPreservesPitch = true; a.defaultPlaybackRate = rate || AU_RATE; a.playbackRate = rate || AU_RATE;
      const seg = buf.slice(r[1], r[1] + r[2]);
      const lv = auRoute() ? new Promise(ok => { try { AU.ctx.decodeAudioData(seg, ab => ok(auLevel(ab)), () => ok(1)) } catch (e) { ok(1) } }) : Promise.resolve(1);
      return lv.then(g => { if (my !== AU.n) return; if (AU.g) AU.g.gain.value = g; return a.play() }) };
    const go = () => { const r = AU.idx && AU.idx[k]; if (!r) return orig(t);
      auPack(r[0]).then(buf => { if (my !== AU.n) return; return viaAudio(buf, r).catch(() => viaBuffer(buf, r)) }).catch(() => { if (my === AU.n) orig(t) }) };
    AU.idx ? go() : auIdx().then(go);
  }
  const auInstall = () => { if (typeof window.sayWord === 'function' && !window.sayWord.pip) { const orig = window.sayWord; window.sayWord = Object.assign((t, rate) => pipSay(t, orig, rate), { pip: 1 }); try { window.speak = (text, btn) => pipSay(text, orig) } catch (e) { } } };
  setTimeout(auInstall, 0); document.addEventListener('DOMContentLoaded', auInstall);
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-say],.vk-say,.say,.spk,[onclick*="speak"],[onclick*="sayWord"],[aria-label="Озвучить"],[aria-label="Послушать"],.vk-lbtn,#vks2')) AU.sayClick = Date.now() }, true);
  /* ---------- progress ---------- */
  const watched = k => !!(pr('vw' + k) && pr('vw' + k).done);
  const quizP = k => pr('vq' + k);
  const passed = k => { const q = quizP(k); return !!(q && q.done) };
  const gameP = (k, g) => pr('vg' + k + '.' + g);
  const gamesDone = k => GAMES.filter(g => gameP(k, g.k) && gameP(k, g.k).t).length;
  function saveBest(id, s, t, passPct) {
    const cur = pr(id), better = !cur || !cur.t || s / t > cur.s / cur.t;
    const done = (cur && cur.done) || (passPct != null ? s / t >= passPct : 1);
    save(id, better ? { done: done ? 1 : 0, s, t } : { done: done ? 1 : 0, s: cur.s, t: cur.t });
  }
  /* ошибки: неверно → в список; два верных подряд → исправлена */
  function mark(item, ok) {
    const id = 'vx' + item, c = pr(id);
    if (!ok) { save(id, { done: 0, s: ((c && c.s) || 0) + 1, t: 0 }); return }
    if (c && !c.done) { const t = (c.t || 0) + 1; save(id, { done: t >= 2 ? 1 : 0, s: c.s, t }) }
  }
  const openErr = pref => Object.entries(P).filter(([id, v]) => id.startsWith('vx' + (pref || '')) && v && !v.done && v.s).map(([id, v]) => [id.slice(2), v]).sort((a, b) => (b[1].ts || 0) - (a[1].ts || 0));
  const lastKey = () => LS.get('vklast:' + nkey(NICK));
  const setLastKey = k => LS.set('vklast:' + nkey(NICK), k);
  const wcLast = () => { const v = LS.get('vkwclv:' + nkey(NICK)); return /^(A0|A1|A2|B1|B2|C1)$/.test(v || '') ? v : '' };
  const wcBegun = () => Object.keys(P).some(k => k.startsWith('vc'));   /* уровень слов ставит и настройка, поэтому «Продолжить» только после первой карточки */
  const wcHref = () => wcLast() ? '#vk-w-' + wcLast() + '-go' : '#vk-w';

  /* неверные варианты должны быть правдоподобными: та же часть речи, похожая длина, сначала слова этого же урока.
     Иначе ответ угадывается без знания слова (глагол против существительного, фраза против слова). */
  const wKind = v => { const d = String(v.de || '').trim(), r = String(v.ru || '').trim().split(/[,;(]/)[0].trim(), last = d.split(/\s+/).pop();
    if (/^(ноль|один|одна|два|две|три|четыре|пять|шесть|семь|восемь|девять|десять|сорок|сто|тысяча|\S+дцать|\S+десят|\S+надцать)(\s|$)/i.test(r)) return 'm';
    if (/(ть|ться|чь|ти|тись)$/.test(r) && /^[a-zäöüß]/.test(last)) return 'v';
    if (/^(der|die|das)\s/i.test(d) || (/^[A-ZÄÖÜ]/.test(d) && d.split(/\s+/).length <= 2)) return 'n';
    if (d.split(/\s+/).length > 2) return 'p';
    return 'a' };
  function decoys(v, own, pool, n, field) {
    const kind = wKind(v), base = String(v[field]), seen = new Set([base]), ownSet = new Set(own);
    const pre = x => { let i = 0; const y = String(x); while (i < y.length && i < base.length && y[i].toLowerCase() === base[i].toLowerCase()) i++; return i };
    const cand = [...own, ...pool].filter(x => x && x.ru !== v.ru && x.de !== v.de && x[field]).map(x => [(wKind(x) === kind ? 0 : 6) + Math.min(3, Math.abs(String(x[field]).length - base.length) / 4) + (ownSet.has(x) ? 0 : .8) - (field === 'de' ? Math.min(1.5, pre(x.de.replace(/^(der|die|das)\s+/i, '')) * .5) : 0) + Math.random() * 1.2, x]).sort((a, b) => a[0] - b[0]);
    const out = []; for (const [, x] of cand) { const t = String(x[field]); if (seen.has(t)) continue; seen.add(t); out.push(t); if (out.length >= n) break }
    return out;
  }
  /* ---------- items → questions ---------- */
  function buildable(j) { return j.sents.filter(s => { const n = s.de.split(/\s+/).length; return n >= 3 && n <= 10 }) }
  function itemQ(key, j, item, lvData) {
    // item: '<type><index>' ; types q quiz, g gap, v vocab, s sentence
    const t = item[0], i = +item.slice(1), id = key + '.' + item;
    if (t === 'q') { const q = j.quiz[i]; if (!q) return null; return { id, key, kind: 'mc', p: q.q, opts: shuf([q.a, ...q.w]), a: q.a, why: q.why, t: ruleT(key, j, q.q + ' ' + q.a + ' ' + (q.why || '')) } }
    if (t === 'g') { const g = j.gaps[i]; if (!g) return null; return { id, key, kind: 'mc', gap: g.s, sub: g.ru, opts: shuf([g.a, ...g.w]), a: g.a, de: 1, t: ruleT(key, j, g.s.replace('___', g.a) + ' ' + (g.ru || '')) } }
    if (t === 'v') {
      const v = j.vocab[i]; if (!v) return null;
      const dir = Math.random() < .5;
      const wrong = decoys(v, j.vocab, Object.values(lvData || {}).flatMap(x => x.vocab || []), 3, dir ? 'ru' : 'de');
      return dir ? { id, key, kind: 'mc', p: 'Как переводится?', big: v.de, say: v.de, opts: shuf([v.ru, ...wrong]), a: v.ru }
        : { id, key, kind: 'mc', p: 'Как это по-немецки?', big: v.ru, opts: shuf([v.de, ...wrong]), a: v.de, de: 1 };
    }
    if (t === 's') { const s = j.sents[i]; if (!s) return null; return { id, key, kind: 'build', p: s.ru, a: s.de, t: s.t } }
    if (t === 'f') { const f = (j.fix || [])[i]; if (!f) return null; return { id, key, kind: 'fix', s: f.s, a: f.a, why: f.why, t: ruleT(key, j, f.s + ' ' + f.a + ' ' + (f.why || '')) } }
    return null;
  }
  /* грамматика: пункт конспекта, где объясняют правило вопроса (по общим словам) → минута для «Пересмотреть объяснение» */
  function ruleT(key, j, txt) {
    if (lvOf(key) !== 'GR' || !j.notes || !j.notes.length) return undefined;
    const ws = new Set((String(txt).toLowerCase().match(/[a-zäöüßа-яё]{3,}/g) || []).filter(w => !STOPW.has(w)));
    let best = null, bs = 1;
    j.notes.forEach(n => { const nt = (n.h + ' ' + n.x + ' ' + (n.ex || []).map(e => e.de).join(' ')).toLowerCase(); let sc = 0; ws.forEach(w => { if (nt.includes(w)) sc++ }); if (sc > bs) { bs = sc; best = n } });
    return best ? best.t | 0 : undefined;
  }
  const lessonItems = (j, kinds = 'qgvs') => [
    ...(kinds.includes('q') ? j.quiz.map((_, i) => 'q' + i) : []),
    ...(kinds.includes('g') ? j.gaps.map((_, i) => 'g' + i) : []),
    ...(kinds.includes('f') ? (j.fix || []).map((_, i) => 'f' + i) : []),
    ...(kinds.includes('v') ? j.vocab.map((_, i) => 'v' + i) : []),
    ...(kinds.includes('s') ? j.sents.map((s, i) => [s, i]).filter(([s]) => { const n = s.de.split(/\s+/).length; return n >= 3 && n <= 10 }).map(([, i]) => 's' + i) : []),
  ];
  /* которое правило в уроке объясняет этот пункт: ближайший пункт конспекта до времени предложения или первый */
  const noteFor = (j, t) => { if (!j.notes || !j.notes.length) return null; if (t == null) return j.notes[0]; let b = j.notes[0]; for (const n of j.notes) if (n.t <= t) b = n; return b };

  /* ---------- video ---------- */
  const ytSrc = (L, start, auto, native) => `https://www.youtube-nocookie.com/embed/${esc(L.yt)}?enablejsapi=1&controls=${native ? 1 : 0}&disablekb=${native ? 0 : 1}&fs=${native ? 1 : 0}&iv_load_policy=3&rel=0&playsinline=1&modestbranding=1${auto ? '&autoplay=1' : ''}${start ? '&start=' + (start | 0) : ''}&origin=${encodeURIComponent(location.origin)}`;
  const vIc = (d, w = 22) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="currentColor" aria-hidden="true">${d}</svg>`;
  const VIC = { play: '<path d="M8 5v14l11-7z"/>', pause: '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>', back: '<path d="M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z"/><text x="12" y="15.4" font-size="6.2" font-weight="800" text-anchor="middle" font-family="-apple-system,Arial">10</text>', fwd: '<path d="M12 5V2l5 4-5 4V7a5 5 0 1 0 5 5h2a7 7 0 1 1-7-7z"/><text x="12" y="15.4" font-size="6.2" font-weight="800" text-anchor="middle" font-family="-apple-system,Arial">10</text>', fs: '<path d="M5 5h5v2H7v3H5zM14 5h5v5h-2V7h-3zM5 14h2v3h3v2H5zM17 14h2v5h-5v-2h3z"/>', sub: '<path d="M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm2 7v2h4v-2zm6 0v2h6v-2zm-6 3.5v2h7v-2zm9 0v2h3v-2z"/>' };
  /* свой плеер поверх YouTube (панель, перемотка и субтитры по образцу расширения Deutsch Immersion) */
  function videoHtml(L, start, resumed) {
    return `<div class="vk-video" id="vkv" tabindex="0"><iframe id="vkyt" src="${ytSrc(L, start)}" title="${esc(L.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
    <div class="vp" id="vp"><img class="vp-poster" alt="" src="https://i.ytimg.com/vi/${esc(L.yt)}/hq720.jpg"><div class="vp-click"></div>
      <div class="vp-top"><span class="vp-chip">${L.lv === 'GR' ? L.glv + ' · грамматика' : L.lv + ' · урок ' + L.no}</span><span class="vp-chip t" hidden></span></div>
      <button class="vp-big" type="button" aria-label="Смотреть">${vIc(VIC.play, 34)}</button>
      <div class="vp-raw" hidden>Нажми на видео ещё раз</div>
      <div class="vp-subs empty"><div class="vp-line"></div></div>
      <button class="vp-skipb" type="button" hidden></button><button class="vp-back" type="button" hidden>← Свой плеер</button><div class="vp-adn" hidden>Реклама YouTube: её можно пропустить в окне видео</div>
      <div class="vp-bar"><div class="vp-seek" role="slider" aria-label="Перемотка" tabindex="0"><div class="track"><div class="oks"></div><div class="fill"></div></div><div class="mks"></div><div class="knob"></div><div class="tip"></div></div>
        <div class="vp-row"><button type="button" data-a="play" aria-label="Пуск или пауза">${vIc(VIC.play)}</button><button type="button" data-a="back" aria-label="Назад на 10 секунд">${vIc(VIC.back)}</button><button type="button" data-a="fwd" aria-label="Вперёд на 10 секунд">${vIc(VIC.fwd)}</button><span class="vp-time">0:00</span><span class="vp-sp"></span><button type="button" data-a="subs" aria-label="Субтитры" aria-pressed="true">${vIc(VIC.sub)}</button><button type="button" class="txt" data-a="rate" aria-label="Скорость">1×</button><button type="button" data-a="fs" aria-label="На весь экран">${vIc(VIC.fs)}</button></div></div>
      <div class="vp-ov" hidden></div></div></div><div id="vpq"></div>
    <div class="row between wrap vk-vbar"><span class="tiny muted">Урок ${kLabel(L.key)} · ${Math.round(L.dur / 60)} мин${resumed ? ' · продолжаем с ' + fmtT(start) : ''}</span><a class="tiny" href="https://www.youtube.com/watch?v=${esc(L.yt)}" target="_blank" rel="noopener">Открыть на YouTube</a></div>`;
  }
  const YT = { live: false, cur: 0, key: null };
  function ytCmd(func, args = []) { const f = $('#vkyt'); if (f && f.contentWindow) f.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), '*') }
  function ytSeek(t, L) {
    const f = $('#vkyt'); if (!f) { OPEN1 = L.key; location.hash = '#vk-' + L.key + '@' + (t | 0); return }   /* нет плеера на этой странице (повтор тем) — открываем урок с этого места */
    const from = YT.cur || 0;
    { const k1 = segAt(t); if (k1 >= 0) VP.gated.add('a' + k1) }
    if (YT.live) { ytCmd('seekTo', [t, true]); ytCmd('playVideo') }
    else { f.src = ytSrc(L, t, 1, VP.native); VP.want = t; VP.wantAt = 0 }
    VP.prev = t; YT.cur = t; VP.ended = false; VP.seekAt = Date.now(); vpOvClose();
    f.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (YT.live && VP.L === L) vpSkipGate(from, t);
  }
  addEventListener('message', e => {
    if (!/youtube/.test(e.origin || '')) return; { const f0 = $('#vkyt'); if (!f0 || e.source !== f0.contentWindow) return }
    let d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data } catch (er) { return }
    if (!d) return; YT.live = true;
    const inf = d.info; if (!inf || !YT.key) return;
    if (inf.playerState != null) VP.st = inf.playerState;
    const Lx = BYKEY[YT.key];
    if (inf.duration && Lx) { const ad = Math.abs(inf.duration - Lx.dur) > 25 && inf.duration < Lx.dur * .6; if (ad !== !!VP.ad) { VP.ad = ad; const vp0 = $('#vp'); if (vp0) { vp0.classList.toggle('ad', ad); const n = $('.vp-adn', vp0); if (n) n.hidden = !ad } } if (!ad) VP.dur = inf.duration }
    if (VP.ad) return;
    if (inf.playbackRate) VP.rate = inf.playbackRate;
    let ct = inf.currentTime;
    if (ct != null && VP.want != null) { if (Math.abs(ct - VP.want) < 6) VP.want = null; else if (VP.st === 1 && ct > 1 && Date.now() - (VP.wantAt || (VP.wantAt = Date.now())) > 4000) VP.want = null; else ct = null }
    if (ct != null) YT.cur = ct;
    const L = BYKEY[YT.key];
    if (L && ct != null) {
      if (ct > 5 && Date.now() - (YT.ps || 0) > 15000) { YT.ps = Date.now(); save('vp' + L.key, { done: 0, s: ct | 0, t: L.dur | 0 }) }
      if (!watched(L.key) && ct > L.dur * .7) { save('vw' + L.key, { done: 1, s: 0, t: 0 }); const b = $('#vkw'); if (b) wBtn(b, L.key) }
    }
    if (L && VP.L === L) vpUpdate();
  });
  function ytListen() { const f = $('#vkyt'); if (!f) return; f.addEventListener('load', () => { YT.live = false; f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'vkyt' }), '*') }) }
  function wBtn(b, key) { const w = watched(key); b.className = 'btn small' + (w ? ' vk-on' : ''); b.innerHTML = w ? SV_CHK + 'Просмотрено' : 'Отметить просмотренным' }

  /* ---------- views ---------- */
  function route(h) {
    if (/^vk-news/.test(h)) return window.VKNEWS ? VKNEWS.route(h) : null;
    if (h === 'vk-games') return viewGames();
    if (h === 'vk-verb' || h === 'vk-verb-go' || h === 'vk-verb-list') { auInstall(); document.onkeydown = null; $('#app').onclick = null; return h === 'vk-verb' ? viewVerb() : h === 'vk-verb-go' ? runVerb() : viewVerbList() }
    auInstall();
    document.onkeydown = null; YT.key = null; $('#app').onclick = null;
    let m;
    load().then(() => { if (location.hash.slice(1) !== h) return;
      if (h === 'vk') return viewCourse();
      if (h === 'vk-err') return viewErrors();
      if (h === 'vk-mist') return viewMist();
      if (h === 'vk-weak') return viewWeak();
      if (h === 'vk-rev') return viewRev();
      if (h === 'vk-mix') return runMix();
      if (h === 'vk-day') return viewDay();
      if (h === 'vk-w-day') return runWC(null, 1);
      if (h === 'vk-art') return viewArtErr();
      if (h === 'vk-g') return viewTags();
      if (h === 'vk-w') return viewWC();
      if (h === 'vk-w-all-go') return runWC(null);
      if (h === 'vk-w-my') return runMy();
      if (h === 'vk-w-gap') return runGap();
      if (h === 'vk-w-quick') return runQuick();
      if (h === 'vk-w-listen') return runListen();
      if (h === 'vk-w-radio') return viewRadio();
      if (h === 'vk-admin') return viewAdmin();
      if (m = h.match(/^vk-w-(A0|A1|A2|B1|B2|C1)$/)) return viewWCLevel(m[1]);
      if (m = h.match(/^vk-w-(A0|A1|A2|B1|B2|C1)-go$/)) return runWC(m[1]);
      if (m = h.match(/^vk-g-([a-z0-9-]+)$/)) return viewTag(m[1]);
      if (m = h.match(/^vk-(A00|A0|A1|A2|B1|B2|C1|GR)$/)) return viewLevel(m[1]);
      if (m = h.match(/^vk-(A00|A0|A1|A2|B1|B2|C1)-gr$/)) return runBlock('GR', m[1]);
      if (m = h.match(/^vk-(A00|A0|A1|A2|B1|B2|C1|GR)-b(\d+)$/)) return runBlock(m[1], +m[2]);
      if (m = h.match(/^vk-(A00|A0|A1|A2|B1|B2|C1|GR)-final$/)) return runFinal(m[1]);
      if (m = h.match(/^vk-((?:A00|A0|A1|A2|B1|B2|C1|GR)_\d{2,3})(?:~([a-z]+))?(?:@(\d+))?$/)) return viewLesson(m[1], m[2], m[3] ? +m[3] : 0);
      if (m = h.match(/^vk-((?:A00|A0|A1|A2|B1|B2|C1|GR)_\d{2,3})-jump$/)) return runJump(m[1]);
      if ((m = h.match(/^vk-((?:A00|A0|A1|A2|B1|B2|C1|GR)_\d{2,3})-(?:test|g-[a-z]+)$/)) && BYKEY[m[1]] && lockOf(BYKEY[m[1]])) return viewLocked(BYKEY[m[1]], lockOf(BYKEY[m[1]]));
      if (m = h.match(/^vk-((?:A00|A0|A1|A2|B1|B2|C1|GR)_\d{2,3})-test$/)) return runLessonTest(m[1]);
      if (m = h.match(/^vk-((?:A00|A0|A1|A2|B1|B2|C1|GR)_\d{2,3})-g-([a-z]+)$/)) return runGame(m[1], m[2]);
      if (m = h.match(/^vk-((?:A00|A0|A1|A2|B1|B2|C1|GR)_\d{2,3})-err$/)) return viewErrors(m[1]);
      viewCourse();
    }).catch(() => fail(h));
    if (!IX) loading();
  }

  /* course home */
  function viewCourse() {
    const all = IX.lessons.map(x => BYKEY[x[0]]), has = all.filter(L => L.has), done = all.filter(L => passed(L.key)).length;
    const lk = lastKey(), L0 = lk && BYKEY[lk], errs = openErr().length;
    const next = L0 || has.find(L => !passed(L.key)) || has[0];
    $('#app').innerHTML = topbar('', 'Видеокурс') + `
    <div class="hero"><img src="img/pip_happy.webp" alt="Пип"><div class="grow"><h1>Немецкий за 50 уроков</h1><div class="say" style="margin-top:8px">${nf(all.length)} видеоуроков от нуля до C1. После каждого: конспект, слова, игры и тест, а ещё задания экзамена на ту же грамматику.</div></div></div>
    ${next ? `<a class="item vk-cont" href="#vk-${next.key}" style="margin-top:12px"><img class="vk-lvi" src="img/lc_${next.lv.toLowerCase()}.webp" alt="${next.lv}"><div class="grow"><div class="t">${esc(next.title)}</div><div class="s">${L0 ? 'Продолжить' : 'Начать'} · урок ${kLabel(next.key)}</div></div><span class="chip blue">дальше</span></a>` : ''}
    <div class="sec-title">Уровни</div>
    <div class="vk-lvls">${LVS.map(lv => {
      const ls = all.filter(L => homeLv(L) === lv); if (!ls.length) return ''; const d = ls.filter(L => passed(L.key)).length, h = ls.filter(L => L.has).length;
      return `<a class="xtile" href="#vk-${lv}" style="--c:${LVBG[lv]};background:${LVBG[lv]}"><div class="lg"><img class="vk-lc" src="img/lc_${lv.toLowerCase()}.webp" alt="${lv}"></div><div class="xn">${LVN[lv]}</div><div class="s vk-cn"><b>${ls.length}</b><span>ур.</span></div>${h < ls.length ? `<div class="s">готово ${h}</div>` : ''}${d ? `<div class="s" style="margin-top:auto">пройдено ${d}</div><div class="bar thin"><i style="width:${pct(d, ls.length)}%"></i></div>` : ''}</a>`
    }).join('')}</div>
    <div class="sec-title">Тренировка</div>
    <a class="item vk-wfeat" href="#vk-w"><img class="ic" src="img/ic_pipdict.webp" alt=""><div class="grow"><div class="t">Карточки слов</div><div class="s" id="vkwdue">Слова A0–C1</div></div><div class="r"><span id="vkwchip"></span><span class="btn small primary">Учить</span></div></a>
    <div class="vk-tr3">${(n => `<a class="tile" href="#vk-rev"><img src="img/vk_test.webp" alt=""><div class="n">Повтор тем</div><div class="s">${n ? nf(n) + ' ' + ru(n, 'ждёт', 'ждут', 'ждут') : 'пока пусто'}</div>${n ? `<span class="chip blue">${nf(n)}</span>` : ''}</a>`)(dueTopics().length)}
      <a class="tile" href="#vk-err"><img src="img/ui_review.webp" alt=""><div class="n">Ошибки</div><div class="s">${errs ? 'на повтор' : 'нет ошибок'}</div>${errs ? `<span class="chip bad">${nf(errs)}</span>` : ''}</a>
      <a class="tile" href="#vk-g"><img src="img/ic_puzzle.webp" alt=""><div class="n">Грамматика</div><div class="s">по темам</div></a>
    </div>
    <p class="tiny muted" style="margin-top:22px">Видео: YouTube-канал «Немецкий язык по плейлистам», плейлист «Немецкий язык за 50 уроков». Конспекты и упражнения собраны по расшифровкам уроков. Озвучка немецкого: Piper, голос Thorsten.${done ? ` Пройдено уроков: ${nf(done)}.` : ''}</p>`;
    scrollTo(0, 0);
    wcDueTotal().then(n => { const c = $('#vkwchip'), t = $('#vkwdue'); if (c && n) { c.outerHTML = `<span class="chip bad">${nf(n)}</span>`; t.textContent = `${nf(n)} ${ru(n, 'слово', 'слова', 'слов')} на сегодня` } });
  }

  /* level */
  function viewLevel(lv) {
    if (lv === 'GR') return viewCourse();
    if (finDone(lv)) lessonsOf(lv).forEach(L => { if (L.has && !passed(L.key) && !openErr(L.key + '.').length) save('vq' + L.key, { done: 1, s: 0, t: 0 }) });
    const dn = L => passed(L.key) || !L.has && watched(L.key), ls = lessonsOf(lv), has = ls.filter(L => L.has), d = ls.filter(dn).length;
    const next = has.find(L => !passed(L.key)) || ls.find(L => !L.has && !watched(L.key));   /* 22.12: у C1 уроки только видео, текущий = первый непросмотренный */
    const blocks = []; for (let i = 0; i < ls.length; i += BLOCK) blocks.push(ls.slice(i, i + BLOCK));
    const fin = pr('vf' + lv);
    $('#app').innerHTML = topbar('vk', `${lv} · ${LVN[lv]}`) + `
    <div class="start"><img class="vk-lvi big" src="img/lc_${lv.toLowerCase()}.webp" alt="${lv}"><div class="grow"><div class="row between"><b>${nf(d)} из ${nf(ls.length)} пройдено</b><span class="tiny muted">${has.length && has.length < ls.length ? `готово ${has.length} из ${ls.length}` : ''}</span></div><div class="bar" style="margin-top:8px"><i style="width:${pct(d, ls.length)}%"></i></div></div>
    <div class="btns">${next ? `<a class="btn primary" href="#vk-${next.key}">${IC.play}${d ? 'Следующий урок' : 'Начать с урока'} ${kLabel(next.key)}</a>` : has.length ? `<a class="btn primary" href="#vk-${lv}-final">Итоговый тест уровня</a>` : ''}</div>
</div>
    <a class="item vk-wlv" href="#vk-w-${WOF[lv]}-go" style="margin-top:12px"><img class="ic" src="img/ic_pipdict.webp" alt=""><div class="grow"><div class="t">Слова уровня ${WOF[lv]}: карточки</div><div class="s">Все слова уровня из видео-тренажёра автора, с повтором по дням</div></div><div class="r">${IC.chev}</div></a>
    <div class="vk-road" style="--c:${(LVC[lv] || LVC.A1)[0]}"><svg class="vk-rd" aria-hidden="true"><path class="b"/><path class="p"/><path class="m"/></svg>${blocks.map((b, bi) => {
      const bh = b.filter(L => L.has).length, bp = pr('vb' + lv + '_' + (bi + 1)), bd = b.filter(dn).length, cur = next && b.includes(next) ? next : null;
      const [c1, c2] = LVC[lv] || LVC.A1, last = b[b.length - 1], topic = islTopic(b);
      const dim = !bd && !cur && b.every(L => !L.has || lockOf(L));
      const chest = bh >= 2 ? islTest(`#vk-${lv}-b${bi + 1}`, `Контрольная по блоку ${bi + 1}`, bp && bp.done, false) : '';
      return `<details class="vk-isl${dim ? ' dim' : ''}${bi % 2 ? ' rev' : ''}${cur ? ' cu' : ''}" style="--c:${c1};--d:${c2}"><summary><div class="hh"><div class="hx"><div class="h"><b>Уроки ${b[0].no}–${last.no}</b></div>${topic ? `<div class="tp">${esc(topic)}</div>` : ''}<div class="pg" role="img" aria-label="Пройдено ${bd} из ${b.length}">${b.map((x, i) => `<i${i < bd ? ' class="on"' : ''}></i>`).join('')}</div><div class="tg">Список уроков</div></div><img class="prp" src="img/rd_${RDP[bi % RDP.length]}.webp" alt=""></div>
      <div class="dots">${b.map(L => islCoin(L, next)).join('')}${chest}</div>${cur ? `<div class="cn"><b>Урок ${cur.no}.</b> ${/^Урок \d+$/.test(cur.title) ? `Видео, ${Math.round(cur.dur / 60)} мин` : esc(cur.title)}</div>` : ''}</summary>
      <div class="list">${b.map(L => lessonRow(L)).join('')}</div></details>`
    }).join('')}</div>
    ${grSec(lv)}
    ${has.length >= 5 ? `<div class="sec-title">Итог</div><a class="item vk-blk vk-fin${fin && fin.done ? ' done' : ''}" href="#vk-${lv}-final"><img class="ic" src="img/ui_win.webp" alt=""><div class="grow"><div class="t">Итоговый тест уровня ${lv}</div><div class="s">30 вопросов по всему уровню, сначала из твоих ошибок · зачёт 75 %</div></div><div class="r">${fin && fin.t ? `<span class="chip ${fin.done ? 'ok' : 'bad'}">${pct(fin.s, fin.t)}%</span>` : ''}${IC.chev}</div></a>` : ''}`;
    roadInit();
    scrollTo(0, 0);
  }
  /* 03.12: змейка уроков. Одна дорога через все кружки уровня: ряд слева направо, поворот по краю вниз, ряд справа налево. Пройденная часть цветом уровня */
  /* плавная кривая через точки (Catmull-Rom → кубические Безье); end: до какой точки рисовать */
  function roadPath(P, end) {
    const f = v => Math.round(v * 10) / 10, n = end == null ? P.length - 1 : end, g = i => P[Math.max(0, Math.min(P.length - 1, i))];
    let d = `M${f(P[0][0])},${f(P[0][1])}`;
    for (let i = 0; i < n; i++) { const a = g(i - 1), b = g(i), c = g(i + 1), e = g(i + 2);
      d += ` C${f(b[0] + (c[0] - a[0]) / 6)},${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)},${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])},${f(c[1])}` }
    return d }
  function roadDraw(box) {
    const svg = $('.vk-rd', box); if (!svg || !box.isConnected) return;
    const isl = $$('.vk-isl', box);
    /* в ряду одна мягкая дуга, через ряд в другую сторону */
    isl.forEach((el, bi) => { const cs = $$('.dots>.vk-mc', el), n = cs.length;
      cs.forEach((e, i) => { const t = n > 2 ? Math.round(13 * Math.sin(Math.PI * i / (n - 1)) * (bi % 2 ? -1 : 1)) : 0; if (e.style.top !== t + 'px') e.style.top = t + 'px' }) });
    const B = box.getBoundingClientRect(), W = B.width;
    const pos = e => { const r = e.getBoundingClientRect(); return [r.left - B.left + r.width / 2, r.top - B.top + r.height / 2 + 3] };
    const rows = isl.map(el => ({ cs: $$('.dots>.vk-mc', el), ch: $('.dots>.vk-mch', el), rev: el.classList.contains('rev') })).filter(r => r.cs.length);
    if (!rows.length) return;
    rows.forEach((r, i) => { if (!r.ch) return; const nx = rows[i + 1], y0 = pos(r.cs[r.cs.length - 1])[1], D = r.ch.parentElement.getBoundingClientRect();
      const yc = nx ? (y0 + pos(nx.cs[0])[1]) / 2 : y0 + 70, t = Math.round(yc + B.top - D.top - r.ch.offsetHeight / 2 - 3);
      if (r.ch.style.top !== t + 'px') r.ch.style.top = t + 'px' });
    /* одна плавная кривая: кружки ряда + точки полуэллипса на повороте (вершина — контрольная) */
    const P = []; let ci = -1;
    rows.forEach((r, i) => {
      r.cs.forEach(e => { if (ci < 0 && e.classList.contains('cur')) ci = P.length; P.push(pos(e)) });
      const a = P[P.length - 1], nx = rows[i + 1];
      if (nx) { const b = pos(nx.cs[0]), ex = (a[0] + b[0]) / 2, ey = (a[1] + b[1]) / 2, side = r.ch ? pos(r.ch)[0] : (r.rev ? 24 : W - 24), rx = side - ex, ry = (b[1] - a[1]) / 2;
        for (let g = -60; g <= 60; g += 30) { const t = g * Math.PI / 180; P.push([ex + rx * Math.cos(t), ey + ry * Math.sin(t)]) } }
      else if (r.ch) { const c = pos(r.ch), rx = c[0] - a[0], ry = c[1] - a[1];
        for (let g = -60; g <= 0; g += 30) { const t = g * Math.PI / 180; P.push([a[0] + rx * Math.cos(t), c[1] + ry * Math.sin(t)]) } } });
    const last = rows[rows.length - 1].cs, end = ci >= 0 ? ci : last[last.length - 1].classList.contains('ok') ? P.length - 1 : 0;
    svg.setAttribute('width', W); svg.setAttribute('height', B.height); svg.setAttribute('viewBox', `0 0 ${Math.round(W)} ${Math.round(B.height)}`);
    const d = roadPath(P), [pb, pp, pm] = svg.children; pb.setAttribute('d', d); pm.setAttribute('d', d); pp.setAttribute('d', end > 0 ? roadPath(P, end) : '') }
  /* список уроков блока открывается шторкой снизу: змейка не разъезжается */
  function lsClose() { const o = $('#vk-ls'); if (!o) return; o.removeAttribute('id'); o.classList.add('out'); setTimeout(() => { o.remove(); if (!$('#vk-ls')) { document.body.classList.remove('vk-ls-on'); document.body.style.paddingRight = '' } }, 180); const f = lsOpen.from; lsOpen.from = null; if (f && f.isConnected && o.contains(document.activeElement)) f.focus({ preventScroll: true }) }
  function lsOpen(det) {
    lsClose(); lsOpen.from = $('summary', det); const t = ($('.h b', det) || {}).textContent || 'Уроки', o = document.createElement('div');
    o.id = 'vk-ls'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', t);
    o.innerHTML = `<div class="bd" data-lsx></div><div class="pn"><div class="hd"><b>${esc(t)}</b><button type="button" class="x" data-lsx aria-label="Закрыть">${SV_X}</button></div><div class="list">${$('.list', det).innerHTML}</div></div>`;
    const sb = innerWidth - document.documentElement.clientWidth; document.body.append(o); if (sb > 0) document.body.style.paddingRight = sb + 'px'; document.body.classList.add('vk-ls-on'); $('.x', o).focus({ preventScroll: true }) }
  if (!window.__vkls) { window.__vkls = 1;
    document.addEventListener('click', e => {
      if (e.target.closest('[data-lsx]')) { lsClose(); return }
      const sm = e.target.closest('.vk-road .vk-isl>summary'); if (!sm || e.target.closest('a')) return;
      e.preventDefault(); lsOpen(sm.parentElement) }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#vk-ls')) lsClose() });
    addEventListener('hashchange', lsClose) }
  function roadInit() {
    const box = $('#app .vk-road'); if (!box) return; const go = () => roadDraw(box); go();
    if (roadInit.ro) roadInit.ro.disconnect(); if (roadInit.rz) removeEventListener('resize', roadInit.rz);
    if (window.ResizeObserver) (roadInit.ro = new ResizeObserver(go)).observe(box); else addEventListener('resize', roadInit.rz = go) }
  const SND = (() => {
    let ac = null, last = 0, mute = 0;
    const on = () => { try { return localStorage.getItem('dv_snd') !== '0' } catch (e) { return true } };
    const ctx = () => { if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ac = new A() } if (ac.state === 'suspended') ac.resume(); return ac };
    const tone = (f, t0, dur, type, vol, f2) => { const c = ctx(); if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + t0;
      o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.05) };
    const S = {
      tap: () => tone(700, 0, .05, 'sine', .035),
      right: () => { tone(880, 0, .14, 'triangle', .13); tone(1318.5, .08, .3, 'triangle', .13); tone(2637, .08, .22, 'sine', .025) },
      wrong: () => { tone(330, 0, .13, 'triangle', .12, 300); tone(247, .11, .24, 'triangle', .12, 220) },
      win: () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { tone(f, i * .09, i === 3 ? .6 : .18, 'triangle', .12); if (i === 3) tone(2093, .3, .45, 'sine', .03) }),
      lose: () => [440, 392, 349.2].forEach((f, i) => tone(f, i * .14, .26, 'triangle', .08))
    };
    return { on, set(v) { try { localStorage.setItem('dv_snd', v ? '1' : '0') } catch (e) { } },
      play(n) { if (!on() || !S[n] || mute > performance.now()) return; if (n === 'win' || n === 'lose') mute = performance.now() + 400; const t = performance.now(); if (n === 'tap' && t - last < 80) return; last = t; try { S[n]() } catch (e) { } } };
  })();
  /* верно/ошибка: ловим появление классов right/wrong на вариантах ответа. Массовая проверка (больше 3 сразу) звучит итогом в afterEx */
  { let q = null; const flush = () => { const { w, n } = q; q = null; if (n > 3) return; SND.play(w ? 'wrong' : 'right') };
    new MutationObserver(ms => { for (const m of ms) { const el = m.target, old = m.oldValue || ''; if (!el.classList) continue;
      const gr = el.classList.contains('right') && !/(^|\s)right(\s|$)/.test(old), gw = el.classList.contains('wrong') && !/(^|\s)wrong(\s|$)/.test(old);
      if (!gr && !gw) continue; if (!q) { q = { r: 0, w: 0, n: 0 }; setTimeout(flush, 40) } q.n++; if (gr) q.r++; if (gw) q.w++ } })
      .observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    document.addEventListener('pointerdown', e => { const b = e.target.closest && e.target.closest('.po,.opt,button,.vk-nav a,.vk-mc,.sg,.vk-ibtn,[role="button"]'); if (b && !b.closest('[data-say],.vk-say,.vk-spk,[aria-label^="Озвучить"]') && !b.disabled) SND.play('tap') }, true) }
  const LVC = { A00: ['#22a88f', '#17806c'], A0: ['#3fae39', '#2e8729'], A1: ['#6fa312', '#55800a'], A2: ['#e0a414', '#b5820c'], B1: ['#2a93c8', '#1f73a0'], B2: ['#4a6fe6', '#3654bb'], C1: ['#7c57e0', '#5f40b5'], GR: ['#ee8420', '#c36a12'] };
  const SV_OK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>', SV_LK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="11" width="12" height="9" rx="2"/><path d="M9 11V8a3 3 0 0 1 6 0v3"/></svg>', SV_GO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.5v13l10-6.5z" fill="#fff" stroke="none"/></svg>';
  const RDP = ['brezel', 'bus', 'turm', 'rad', 'haus', 'post', 'baum', 'koffer'];
  function islCoin(L, next, n, w) {
    const no = n || L.no, ok = passed(L.key) || !L.has && watched(L.key), cur = L === next, lk = !ok && !cur && L.has && lockOf(L), na = !L.has;
    const st = ok ? 'ok' : cur ? 'cur' : lk ? 'lk' : na ? 'na' : 'op', t = `${w || 'Урок'} ${no}${L.has ? ': ' + L.title : ''}`;
    return `<a class="vk-mc ${st}" href="#vk-${L.key}" title="${esc(t)}" aria-label="${esc(t)}">${ok ? SV_OK : cur ? SV_GO : `<b>${no}</b>`}</a>` }
  const islTopic = b => { const tc = {}; b.forEach(L => (L.tags || []).slice(0, 2).forEach(t => tc[t] = (tc[t] || 0) + 1)); return Object.keys(tc).sort((x, y) => tc[y] - tc[x]).slice(0, 2).map(t => IX.tags[t] ? IX.tags[t][1] : t).join(', ') };
  function isl7(o) {
    const b = o.items, bd = b.filter(x => passed(x.L.key)).length, cur = b.find(x => x.L === o.next), nx = cur || b.find(x => x.L.has && !passed(x.L.key)), w = o.word;
    const dim = !bd && !cur && b.every(x => !x.L.has || lockOf(x.L)), topic = islTopic(b.map(x => x.L));
    const segs = b.map(x => { const ok = passed(x.L.key), c = x === cur, lk = !ok && !c && x.L.has && lockOf(x.L), t = `${w} ${x.n}${x.L.has ? ': ' + x.L.title : ''}`;
      return `<a class="sg${ok ? ' ok' : c ? ' cur' : lk ? ' lk' : ''}" href="#vk-${x.L.key}" title="${esc(t)}" aria-label="${esc(t)}"></a>` }).join('');
    const mins = x => x.L.dur ? ` · ${Math.round(x.L.dur / 60)} мин` : '';
    const nxt = nx ? `<a class="nx" href="#vk-${nx.L.key}"><span class="no">${nx.n}</span><div class="grow"><div class="k">${cur ? 'Следующая' : 'Дальше в блоке'}${mins(nx)}</div><div class="t">${esc(nx.L.title)}</div></div></a>${cur ? `<a class="vk-ibtn" href="#vk-${nx.L.key}">${IC.play}${watched(nx.L.key) ? 'Продолжить' : 'Начать'} ${w === 'Тема' ? 'тему' : 'урок'} ${nx.n}</a>` : ''}`
      : `<div class="vk-idone">${SV_OK}${b.some(x => x.L.has) ? 'Всё пройдено' : 'Скоро'}${o.test && !o.test[2] && b.some(x => x.L.has) ? ', осталась контрольная' : ''}</div>`;
    return `<div class="vk-isl vk-i7${dim ? ' dim' : ''}" style="--c:${o.c};--d:${o.d}"><div class="h"><b>${o.title}</b><span>${bd} / ${b.length}</span></div>${topic ? `<div class="tp">${esc(topic)}</div>` : ''}
      <div class="sgs">${segs}${o.test ? islTest(...o.test) : ''}</div>${nxt}<details class="all"><summary>${o.list}</summary><div class="list">${b.map(x => lessonRow(x.L, x.n)).join('')}</div></details></div>`
  }
  const islTest = (href, label, done, off) => `<a class="vk-mch${done ? ' ok' : ''}${off ? ' off' : ''}" href="${href}" aria-label="${esc(label)}" title="${esc(label)}"><img src="img/vk_test.webp" alt=""></a>`;
  function lessonRow(L, n) {
    if (!n && L.lv === 'GR' && L.glv) n = grOf(L.glv).indexOf(L) + 1;
    const q = quizP(L.key), w = watched(L.key), g = L.has ? gamesDone(L.key) : 0;
    const lk = lockOf(L), rep = L.has && !(q && q.done) && finDone(L.lv), cls = q && q.done ? ' done' : q && q.t || rep ? ' fail' : lk ? ' vk-lk' : '';
    const chips = [w ? `<span class="chip vk-gic" title="Видео просмотрено">${SV_PLAY}${SV_CHK}</span>` : '', g ? `<span class="chip gold" title="Игр пройдено">${g}/${L.lv === 'GR' ? 7 : 6}</span>` : '', q && q.t ? `<span class="chip ${q.done ? 'ok' : 'bad'}">${pct(q.s, q.t)}%</span>` : '', rep ? '<span class="chip bad">повторить</span>' : ''].join('');
    return `<a class="item${cls}" href="#vk-${L.key}"><span class="vk-num${(n || L.no) > 99 ? ' l' : ''}" style="background:${LVBG[homeLv(L)]}"><small>${L.lv === 'GR' ? 'тема' : 'урок'}</small>${n || L.no}</span><div class="grow"><div class="t">${esc(L.has ? L.title : 'Урок ' + L.no)}</div><div class="s">${L.has ? (L.tags.slice(0, 2).map(t => IX.tags[t] ? IX.tags[t][1] : t).join(' · ')) + ' · ' : 'конспект готовится · '}${Math.round(L.dur / 60)} мин</div></div><div class="r">${lk ? `<span class="vk-lock" title="Сначала сдай тест урока ${lk.no}">${lockIc()}</span>` : chips}</div></a>`;
  }
  /* урок открыт, когда сданы мини-тесты всех предыдущих уроков уровня, у которых есть тест */
  const finDone = lv => { const f = pr('vf' + lv); return !!(f && f.done) };
  /* 22.12: «Пропустить» на экране закрытого урока. Открытый так урок остаётся открытым; сдал его тест, открыт и следующий. Пропущенные уроки не зачитываются */
  const opK = () => 'vkopn:' + nkey(NICK), opGet = () => { try { return NICK ? JSON.parse(LS.get(opK()) || '[]') : [] } catch (e) { return [] } };
  const opAdd = k => { const a = opGet(); if (NICK && !a.includes(k)) LS.set(opK(), JSON.stringify(a.concat(k).slice(-60))) };
  function lockOf(L) { if (L.lv === 'GR' || finDone(L.lv)) return null; let lk = null, pv = null; for (const x of lessonsOf(L.lv)) { if (x.key === L.key) break; if (x.has) { pv = x; if (!lk && !passed(x.key)) lk = x } } return !lk || pv && passed(pv.key) || opGet().includes(L.key) ? null : lk }
  const lockIc = () => IC.vklock || (IC.vklock = svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'));
  const homeIc = () => '<img src="img/ui_home.webp" alt="" width="30" height="30" style="width:30px;height:30px;object-fit:contain">';   /* объёмный домик в стиле остальных иконок сайта */
  const homeBtn = () => `<a class="iconbtn" href="#" aria-label="На главную">${homeIc()}</a>`;
  function viewLocked(L, lk) {
    const need = lessonsOf(L.lv).filter(x => x.no < L.no && x.has && !passed(x.key)).length, n = Math.min(loadOf(L.lv).jump, Math.max(4, need * 2));
    $('#app').innerHTML = topbar('vk-' + L.lv, `<span class="muted">${L.lv} · урок ${L.no}</span>`, homeBtn()) + `<div class="start done vk-lockv"><img src="img/vk_test.webp" alt=""><h2>Уже смотрел уроки до ${L.no}-го?</h2><p class="muted">Пройди быстрый тест: ${n} ${ru(n, 'вопрос', 'вопроса', 'вопросов')} по пропущенным урокам, чтобы освежить память. Сдашь, и урок ${L.no} откроется, а ${need} ${ru(need, 'пропущенный урок', 'пропущенных урока', 'пропущенных уроков')} Пип зачтёт. Если ошибёшься, он подскажет, какие темы пересмотреть.</p><div class="btns"><a class="btn primary" href="#vk-${L.key}-jump">Быстрый тест · ${n} ${ru(n, 'вопрос', 'вопроса', 'вопросов')}</a><a class="btn" href="#vk-${lk.key}">Идти по порядку: урок ${lk.no}</a></div><button class="vk-prskip" id="vklkskp" type="button">Пропустить и открыть урок ${L.no}</button></div>`;
    $('#vklkskp').onclick = () => { opAdd(L.key); const h = '#vk-' + L.key; if (location.hash === h) viewLesson(L.key); else location.hash = h };
    scrollTo(0, 0);
  }
  /* спросить Пипа по теме урока (capability sample; переписка живёт до перезагрузки) */
  const ASK = {};
  function askPip(host, L, j) {
    if (!host) return;
    const H = ASK[L.key] || (ASK[L.key] = []);
    host.innerHTML = `<div class="card vk-ask"><div class="hd"><img src="img/pip_normal.webp" alt=""><div class="grow"><b>Не понял тему? Спроси Пипа</b><div class="small muted">Ответит по этому уроку: по-русски, с примерами на немецком.</div></div></div><div class="vk-alog"></div><div class="vk-asg">${['Объясни тему проще', 'Дай 5 примеров с переводом', 'Какие тут типичные ошибки?'].map(t => `<button class="chip blue" type="button">${t}</button>`).join('')}</div><div class="vk-aq"><textarea class="ed" rows="1" placeholder="Свой вопрос по теме урока" aria-label="Вопрос Пипу"></textarea><button class="btn primary" type="button">Спросить</button></div></div>`;
    const log = $('.vk-alog', host), ta = $('textarea', host), go = $('.vk-aq .btn', host);
    const add = (cls, t) => { const d = document.createElement('div'); d.className = cls; d.textContent = t; log.append(d); return d };
    H.forEach(m => add(m.role === 'user' ? 'vk-qm' : 'vk-am', m.show || m.content));
    const ctx = () => [`Урок ${L.lv} ${L.no}: ${L.title}.`, j.goal ? 'Цель: ' + j.goal : '', j.summary || '', ...(j.notes || []).map(n => n.h + ': ' + n.x + (n.ex || []).slice(0, 2).map(e => ` (${e.de} — ${e.ru})`).join(''))].filter(Boolean).join('\n').slice(0, 6000);
    const clean = t => String(t || '').replace(/\*\*|__/g, '').replace(/^#+\s*/gm, '').replace(/^\s*[*-]\s+/gm, '— ');
    let busy = false;
    const ask = async q => {
      q = String(q || '').trim(); if (!q || busy) return; busy = true; go.disabled = true; ta.value = '';
      add('vk-qm', q); const a = add('vk-am', 'Пип думает…');
      const done = () => { busy = false; go.disabled = false };
      const sm = typeof sampleCap === 'function' ? await sampleCap() : null;
      if (!sm) { a.textContent = 'Вопросы Пипу работают, когда сайт открыт в claude.ai.'; return done() }
      const content = H.length ? q : `Ты Пип, дружелюбный репетитор немецкого. Ученик смотрит видеоурок и не понял тему. Отвечай по-русски, просто и коротко (до 150 слов). Немецкие примеры давай с переводом. Пиши обычным текстом без markdown: без звёздочек, решёток и таблиц; пункты списка начинай с новой строки и «—». Если вопрос не про немецкий язык, мягко верни к теме урока.\n\nМатериал урока:\n${ctx()}\n\nВопрос ученика: ${q}`;
      const msgs = [...H.map(m => ({ role: m.role, content: m.content })), { role: 'user', content }];
      try {
        const r = await sm(msgs, { onText: ({ text }) => { a.textContent = clean(text) }, cache: false });
        const t = clean(r && r.text); a.textContent = t || 'Пип не нашёл ответа. Спроси по-другому.';
        if (t) H.push({ role: 'user', content, show: q }, { role: 'assistant', content: t });
      } catch (e) { a.textContent = e && e.code === 'rate_limited' ? 'Пип отвечает слишком часто. Подожди минуту и спроси снова.' : e && e.code === 'not_granted' ? 'Вопросы Пипу выключены в доступах этой страницы.' : 'Не получилось ответить. Попробуй ещё раз.' }
      done();
    };
    go.onclick = () => ask(ta.value);
    ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(ta.value) } };
    $('.vk-asg', host).onclick = e => { const b = e.target.closest('button'); if (b) ask(b.textContent) };
  }

  /* «Вернуться к видео»: ушёл из урока на тему, задание экзамена и т. п. — плашка ведёт обратно на то же место видео */
  let CURL = null, RET = null;
  const LRE = /^vk-((?:A00|A0|A1|A2|B1|B2|C1|GR)_\d{2,3})(?:~[a-z]+)?(?:@\d+)?$/;
  function retPill() {
    const h = decodeURIComponent(location.hash.slice(1)), m = h.match(LRE);
    let el = document.getElementById('vkret');
    if (m) { CURL = m[1]; RET = null }
    else { if (CURL) { RET = { key: CURL, t: YT.cur | 0 }; CURL = null } if (h === '' || h === 'vk' || /^vk-(A00|A0|A1|A2|B1|B2|C1|GR)$/.test(h)) RET = null }
    const L = RET && BYKEY && BYKEY[RET.key];
    if (!L || h.startsWith('vk-' + RET.key + '-')) { if (el) el.remove(); return }
    if (!el) { el = document.createElement('div'); el.id = 'vkret'; el.className = 'vk-ret'; document.body.append(el) }
    el.innerHTML = `<a href="#vk-${L.key}${RET.t > 5 ? '@' + Math.max(0, RET.t - 2) : ''}">${IC.prev || '‹'}<span>Вернуться к видео · урок ${kLabel(L.key)}</span></a><button type="button" aria-label="Скрыть">×</button>`;
    $('button', el).onclick = () => { RET = null; el.remove() };
    el.classList.toggle('up', !!document.querySelector('.actions'));
  }
  const noStar = r => { $$('img[src$="img/ui_star.webp"]', r || document).forEach(im => { im.src = 'img/vk_test.webp' }); ['a1', 'a2', 'b1', 'b2'].forEach(k => $$(`img[src$="img/lvl_${k}.webp"]`, r || document).forEach(im => { im.src = `img/lvl_${k}s.webp?v=1203b` }))  /* ?v: новый адрес, чтобы кэш не держал старого Пипа */ };
  const isDash = t => /^\s*[-–—]{1,3}\s*$/.test(t);
  const isHead = t => { t = t.trim(); return t.length > 0 && t.length <= 48 && !/\n/.test(t) && !/^[-–—•]\s/.test(t) && (!/[.,;!]$/.test(t) || /^(Text|Teil|Anzeige|Situation|Aufgabe)\s*\d+\.$/i.test(t)) };
  function dashFix(app) {
    $$('p:not([data-vd])', app).forEach(p => {
      p.setAttribute('data-vd', '1'); if (p.children.length || !isDash(p.textContent)) return;
      const n = p.nextElementSibling, nn = n && n.nextElementSibling;
      if (n && n.tagName === 'P' && !n.children.length && isHead(n.textContent) && nn && !isDash(nn.textContent)) { p.classList.add('vk-dash'); n.classList.add('vk-rh') }
      else p.classList.add(n ? 'vk-rule' : 'vk-dash');
    });
    $$('.pins:not([data-vd]),.gx:not([data-vd])', app).forEach(el => {
      el.setAttribute('data-vd', '1'); if (el.childNodes.length !== 1 || el.firstChild.nodeType !== 3) return;
      const ps = el.textContent.split(/\n{2,}/); if (!ps.some(isDash)) return;
      const fr = document.createDocumentFragment(); let first = true;
      ps.forEach((t, i) => { if (isDash(t)) return; if (!first) fr.append('\n\n'); first = false;
        if (i && isDash(ps[i - 1]) && isHead(t) && ps[i + 1] != null && !isDash(ps[i + 1])) { const b = document.createElement('b'); b.textContent = t; fr.append(b) } else fr.append(t) });
      el.replaceChildren(fr);
    });
  }
  /* на весь экран: настоящий полноэкранный режим, где он есть; на iPhone его для блоков нет, тогда плеер сам растягивается на весь экран */
  function vkFsOff(box) { box.classList.remove('vk-fs'); document.documentElement.classList.remove('vk-fsm'); const x = $('.vk-fsx', box); if (x) x.remove(); if (box._fsKey) { removeEventListener('keydown', box._fsKey); box._fsKey = null } }
  function vkFs(box) {
    if (document.fullscreenElement) return void document.exitFullscreen().catch(() => { });
    if (document.webkitFullscreenElement) return void document.webkitExitFullscreen();
    if (box.classList.contains('vk-fs')) return vkFsOff(box);
    const lock = () => { try { screen.orientation.lock('landscape').catch(() => { }) } catch (er) { } };
    const on = () => {
      box.classList.add('vk-fs'); document.documentElement.classList.add('vk-fsm'); lock(); vkFs.box = box;
      box.insertAdjacentHTML('beforeend', `<button class="vk-fsx" type="button" aria-label="Выйти из полноэкранного режима">${vIc('<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>', 22)}</button>`);
      $('.vk-fsx', box).onclick = e => { e.stopPropagation(); vkFsOff(box) };
      box._fsKey = e => { if (e.key === 'Escape') vkFsOff(box) }; addEventListener('keydown', box._fsKey) };
    if (box.requestFullscreen && document.fullscreenEnabled) return void box.requestFullscreen().then(lock).catch(on);
    if (box.webkitRequestFullscreen && document.webkitFullscreenEnabled) { try { box.webkitRequestFullscreen(); return } catch (e) { } }
    on();
  }
  /* 10.12: ушёл со страницы, пока плеер растянут на весь экран (iPhone, автопереход к следующему уроку): снимаем запрет прокрутки */
  addEventListener('hashchange', () => { const b = vkFs.box; if (b) { vkFs.box = null; vkFsOff(b) } });
  /* «·» как разделитель на сайте не используем: «… · 12» в кнопке становится значком-счётчиком, в остальном тексте точка меняется на запятую */
  const SEPSKIP = 'SCRIPT,STYLE,TEXTAREA,INPUT,OPTION,CODE,PRE';
  const HINTS = { 'Нажми — перевернётся. Смахни вправо — знаю, влево — не знаю.': 'Нажми на карточку, чтобы перевернуть. Смахни вправо, если знаешь, или влево, если нет', 'Пробел или клик — перевернуть · → знаю · ← не знаю': 'Пробел или клик переворачивает карточку. Стрелка вправо: знаю, влево: не знаю' };
  function sepFix(root) {
    if (!root) return;
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.nodeValue.includes('·') || n.nodeValue.includes(' — ')) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
    const todo = []; let n; while ((n = tw.nextNode())) todo.push(n);
    todo.forEach(n => {
      const el = n.parentElement; if (!el || SEPSKIP.includes(el.tagName) || el.closest('[lang="de"],.sheet,.vk-gx .vk-gv')) return;
      const v = n.nodeValue;
      if (HINTS[v.trim()]) { n.nodeValue = HINTS[v.trim()]; return }
      if (!v.includes('·')) return;
      const m = v.match(/^([\s\S]*\S)\s*·\s*(\d[\d\s ]*)\s*$/), host = el.closest('button,.btn,.vk-aerr,.chip,.vk-gck');
      if (m && host && !n.nextSibling) { n.nodeValue = m[1]; const b = document.createElement('span'); b.className = 'vk-badge'; b.textContent = m[2].trim(); el.insertBefore(b, n.nextSibling); return }
      n.nodeValue = v.replace(/^\s*·\s*/, n.previousSibling ? ', ' : '').replace(/\s*·\s*/g, ', ');
    });
  }
  function sepWatch() {
    const TECH = /^(Выдели слово в тексте|Нажми на карточку, чтобы увидеть перевод|Зажми слово, чтобы перевести)/;
    const techHide = () => $$('#app p.tiny.muted:not([data-th])').forEach(x => { x.dataset.th = '1'; if (TECH.test(x.textContent.trim())) x.hidden = true });
    let q = false; const run = () => { q = false; try { sepFix(document.body); techHide() } catch (e) { console.warn('sepFix', e) } };
    run(); new MutationObserver(() => { if (!q) { q = true; requestAnimationFrame(run) } }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  /* значки «Озвучить» и «В словарь» на карточке слова: плотнее и в одном стиле с кнопками */
  function newIcons() { try {
    IC.snd = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 9.5v5h3.8l5.2 4.3V5.2L7.3 9.5z" fill="currentColor"/><path d="M15.8 9.2a4 4 0 0 1 0 5.6M18.4 6.6a7.7 7.7 0 0 1 0 10.8"/></svg>';
    IC.book = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 3.5h11a1 1 0 0 1 1 1v16l-6.5-4.2-6.5 4.2v-16a1 1 0 0 1 1-1z"/><path d="M12 7.6v5.2M9.4 10.2h5.2"/></svg>';
  } catch (e) { } }
  function topGlass() {
    if (document.getElementById('vk-glass')) return;
    const g = document.createElement('div'); g.id = 'vk-glass'; g.setAttribute('aria-hidden', 'true'); document.body.append(g);
  }
  const NICK_ERR = 'Ник только латиницей: от 2 до 20 символов, буквы a–z, цифры, _ или -';
  /* кэш картинок и озвучки в браузере (sw.js): при повторном заходе картинки берутся сразу из кэша; в артефакте claude.ai не включается */
  try { if ('serviceWorker' in navigator && /github\.io$|^localhost$|^127\./.test(location.hostname)) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { })) } catch (e) { }
  /* 05.12: установка на телефон («На экран Домой») и значок вкладки: манифест, значки, цвет шапки. index.html не трогаем, теги добавляются здесь */
  try { if (/github\.io$|^localhost$|^127\./.test(location.hostname)) { const H = document.head, add = (tag, at) => { const el = document.createElement(tag); for (const k in at) el.setAttribute(k, at[k]); H.append(el) };
    if (!H.querySelector('link[rel="manifest"]')) add('link', { rel: 'manifest', href: 'app.webmanifest' });
    if (!H.querySelector('link[rel~="icon"]')) add('link', { rel: 'icon', type: 'image/png', href: 'img/app_64.png' });
    if (!H.querySelector('link[rel="apple-touch-icon"]')) add('link', { rel: 'apple-touch-icon', href: 'img/app_180.png' });
    [['theme-color', '#faf7f0'], ['apple-mobile-web-app-capable', 'yes'], ['mobile-web-app-capable', 'yes'], ['apple-mobile-web-app-title', 'JudioDeutsch'], ['apple-mobile-web-app-status-bar-style', 'default']].forEach(([n, c]) => { if (!H.querySelector(`meta[name="${n}"]`)) add('meta', { name: n, content: c }) });
    if (!document.documentElement.lang) document.documentElement.lang = 'ru' } } catch (e) { }
  /* 05.12: в заданиях экзамена горячие клавиши A–D и Enter не должны срабатывать вместе с Ctrl/Cmd/Alt (Cmd+C менял ответ, Alt+← отменял «назад»)
     и не должны перехватывать Enter на кнопке или ссылке, где стоит фокус */
  addEventListener('keydown', e => { if (!location.hash.startsWith('#e-')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return e.stopPropagation();
    if (e.key === 'Enter' && e.target.closest && e.target.closest('button,a,summary,select,[role=button]')) e.stopPropagation() }, true);
  /* если при запуске что-то упало и на экране так и остался один значок загрузки, показываем понятное сообщение с кнопкой */
  addEventListener('unhandledrejection', () => setTimeout(() => { try { const a = document.getElementById('app'); if (a && a.children.length === 1 && a.querySelector('.loading')) a.innerHTML = '<div class="start done"><img src="img/pip_sad.webp" alt=""><h2>Не получилось открыть</h2><p class="muted">Проверь интернет и обнови страницу.</p><div class="btns"><button class="btn primary" onclick="location.reload()">Обновить</button></div></div>' } catch (x) { } }, 8000));
  addEventListener('DOMContentLoaded', () => { try { const LAT = /^[A-Za-z0-9_-]{2,20}$/; NICK_RE.test = n => LAT.test(n) || (typeof nicks === 'function' && nicks().includes(n)) } catch (e) { } const app = document.getElementById('app'); if (!app) return; topGlass(); sepWatch(); newIcons(); noStar(app); const tick = () => { noStar(app); try { sepFix(app) } catch (e) { } addHome(app); dictCards(app); exSay(app); extLinks(app); dashFix(app); artHook(app); $$('.player:not([data-r9])', app).forEach(el => { const a = el._a; if (!a) return; el.dataset.r9 = 1; const S = [.9, .8, 1, 1.2]; let k = 0; a.defaultPlaybackRate = a.playbackRate = S[0]; a.preservesPitch = true; const b = $('.sp', el); if (b) { b.textContent = '0.9×'; b.onclick = e => { k = (k + 1) % S.length; a.playbackRate = S[k]; e.currentTarget.textContent = String(S[k]).replace(/^0?\./, '0.') + '×' } } }); $$('.chip.ok', app).forEach(c => { if (c.textContent.trim() === 'есть ключ') c.remove() }); { const ne = document.getElementById('nkerr'); if (ne && /^От 2 до 20 символов/.test(ne.textContent)) ne.textContent = NICK_ERR; const ni = document.getElementById('nk'); if (ni && !ni.dataset.lat) { ni.dataset.lat = 1; ni.placeholder = 'Латиницей, например: anna_b1'; ni.setAttribute('inputmode', 'latin'); ni.setAttribute('lang', 'en') } } $$('button:not([data-art])', app).forEach(b => { const t = b.textContent.trim().toLowerCase(); if (t === 'der' || t === 'die' || t === 'das') b.dataset.art = t }); $$('.gstat', app).forEach(g => { const sp = g.querySelector('span'), d = String(sp ? sp.textContent : '').trim().length; if (g.dataset.d !== String(d)) g.dataset.d = d }); if (location.hash.length < 2) $$('.tiny.muted', app).forEach(el => { if (el.firstChild && el.firstChild.nodeType === 3 && /vorbereitung\.com/i.test(el.firstChild.nodeValue)) el.firstChild.nodeValue = el.firstChild.nodeValue.replace(/\s*deutsch-?vorbereitung\.com/i, '') }); $$('.chip.gold', app).forEach(c => { if (c.textContent.trim() === 'ответы Claude') c.remove() }); $$('a.xtile[href*="beruf"]:not([data-lv])', app).forEach(t => { t.setAttribute('data-lv', '1'); const m = (t.getAttribute('href') || '').match(/#ex-([abc][12])-/), lg = t.querySelector('.lg'); const im = lg && lg.querySelector('img[src$="lg_beruf.webp"]'); if (m && im) { im.src = 'img/lg_beruf_i.webp'; im.removeAttribute('style'); im.classList.add('vk-xli'); lg.insertAdjacentHTML('beforeend', `<span class="vk-xlv">${m[1].toUpperCase()} Beruf</span>`) } }); $$('a.xtile[href*="pflege"]:not([data-pf])', app).forEach(t => { t.setAttribute('data-pf', '1'); { const lg = t.querySelector('.lg img[src$="lg_telc.webp"]'); if (lg) { lg.src = 'img/lg_telc_s.webp'; lg.style.height = '30px' } } t.insertAdjacentHTML('beforeend', '<img class="vk-pf" src="img/g_pflege.webp" alt="">') }) }; tick(); new MutationObserver(tick).observe(app, { childList: true, subtree: true }) });
  /* словарь + карточки слов: на странице «Мой словарь» сверху карточки по уровням и кнопка «учить мои слова карточками» */
  /* 03.12: в «Моём словаре» пример (предложение из новости или задания) тоже озвучивается; подсказку-инструкцию не показываем */
  function exSay(app) {
    if (location.hash !== '#dict') return;
    $$('.dw .ex[lang="de"]:not([data-sx])', app).forEach(x => { x.dataset.sx = 1; const t = x.textContent.trim(), i = t.lastIndexOf(' ') + 1; x.innerHTML = `${esc(t.slice(0, i))}<span class="vk-exnw">${esc(t.slice(i))}<button class="vk-exsay" type="button" data-sayex aria-label="Озвучить пример">${IC.snd}</button></span>` });
    $$('#app p.small.muted:not([data-th])').forEach(x => { x.dataset.th = 1; if (/^Выдели слово или фразу в любом задании/.test(x.textContent.trim())) x.hidden = true });
    if (!exSay.on) { exSay.on = 1; document.addEventListener('click', e => { const b = e.target.closest('[data-sayex]'); if (!b) return; e.stopPropagation(); const x = b.closest('.ex'); if (x) sayWord(x.textContent.trim()) }, true) }
  }
  function dictCards(app) {
    if (location.hash !== '#dict' || app.querySelector('#vkdict')) return;
    const top = app.querySelector('.top'); if (!top || typeof myWords !== 'function') return;
    const mine = myWords().filter(x => x.tr && x.tr.tr).length;
    const box = mkEl(`<div id="vkdict"><a class="item vk-wfeat" id="vkdgo" href="#vk-w"><img class="ic" src="img/ic_pipdict.webp" alt=""><div class="grow"><div class="t">Карточки слов</div><div class="s" id="vkdd">Слова по уровням A0–C1</div></div><div class="r"><span class="btn small primary">Учить</span></div></a><div class="vk-dlv" id="vkdlv"></div>${mine ? `<a class="btn vk-dmy" href="#vk-w-my">Учить мои слова карточками · ${nf(mine)}</a>` : ''}<div class="sec-title">Мои слова</div></div>`);
    top.after(box);
    allDecks().then(ds => {
      const el = document.getElementById('vkdlv'); if (!el) return; let due = 0;
      el.innerHTML = WLV.filter(lv => ds[lv]).map(lv => { const st = wStats(ds[lv]); due += st.due; return `<a class="vk-dl" href="#vk-w-${lv}-go" style="--c:${LVBG[lv]}"><img src="img/lc_${lv.toLowerCase()}.webp" alt="${lv}"><span>${nf(st.all)} ${ru(st.all, 'слово', 'слова', 'слов')}</span></a>` }).join('');
      if (due) { document.getElementById('vkdd').textContent = `${nf(due)} ${ru(due, 'слово', 'слова', 'слов')} на сегодня`; document.getElementById('vkdgo').setAttribute('href', '#vk-w-all-go') } else document.getElementById('vkdgo').setAttribute('href', wcHref());
    }).catch(() => { });
  }
  const wFold = t => String(t || '').toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss').replace(/\s+/g, ' ').trim();
  function runMy() {
    const ws = (typeof myWords === 'function' ? myWords() : []).filter(x => x.tr && x.tr.tr).map(x => ({ de: x.tr.base || x.w, ru: x.tr.tr, forms: '', ex: x.tr.ex || '', exru: x.tr.hint || '' }));
    const head = topbar('dict', 'Мои слова');
    if (!ws.length) { $('#app').innerHTML = head + `<div class="empty"><img src="img/pip_normal.webp" alt=""><p>В словаре пока нет слов с переводом. Выдели слово в любом задании и нажми «Перевести».</p></div>`; return }
    $('#app').innerHTML = head + '<div id="vkfc"></div>'; scrollTo(0, 0);
    fcDeck($('#vkfc'), shuf(ws).slice(0, 20), { rate: () => null, pool: ws, end: (okL, hardL, again) => {
      const nNo = hardL.length;
      const end = mkEl(`<div class="start done"><img src="img/pip_happy.webp" alt=""><h2>${nNo ? 'Все слова круга выучены' : 'Все слова круга знаешь'}</h2><div class="fc-sum"><div class="ok"><b>${okL.length}</b><span>знал сразу</span></div><div class="no"><b>${nNo}</b><span>трудных выучил</span></div></div>${hardHtml(hardL)}<div class="btns"></div></div>`);
      const bs = $('.btns', end), add = (t, cls, fn) => { const b = mkEl(`<button class="btn ${cls}" type="button">${t}</button>`); b.onclick = fn; bs.append(b) };
      add('Ещё круг', 'primary', runMy); if (nNo) add('Закрепить трудные', '', again);
      bs.append(mkEl('<a class="btn" href="#dict">В словарь</a>')); return end } });
  }
  /* ---------- сохранность прогресса на устройстве ----------
     Код сайта прогресс по времени не удаляет. Стереть его может сам браузер (очистка данных сайта, Safari через 7 дней без захода).
     Поэтому: 1) просим браузер не вытеснять хранилище, 2) держим вторую копию в IndexedDB и возвращаем её, если localStorage оказался пуст. */
  const BK = { db: null, t: 0 };
  const bkOpen = () => new Promise((res, rej) => { try { const r = indexedDB.open('dv_backup', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) } catch (e) { rej(e) } });
  const bkDo = async (mode, fn) => { const db = BK.db || (BK.db = await bkOpen()); return new Promise((res, rej) => { const tx = db.transaction('kv', mode), rq = fn(tx.objectStore('kv')); tx.oncomplete = () => res(rq && rq.result); tx.onerror = tx.onabort = () => rej(tx.error) }) };
  const BK_RE = /^(dv_nick$|dv_nicks$|dvp:|dvd:|dvlast:|vklast:|vkwclv:|vklv:|vkgoal:|vkpl:|vkrs:|vkopn:|vkart:|dv_wcdir$|vksub$|dv_goal$|dv_wctype$|dv_swh$|dv_wcau$|dv_wcprs$)/;
  const bkNow = async () => { try { const o = {}; for (const k of Object.keys(localStorage)) if (BK_RE.test(k)) { o[k] = localStorage.getItem(k); if (/^dvp:/.test(k)) { try { JSON.parse(o[k]) } catch (er) { return } } } await bkDo('readwrite', st => st.put({ at: Date.now(), o }, 'ls')) } catch (e) { } };
  const bkSave = () => { clearTimeout(BK.t); BK.t = setTimeout(bkNow, 3000) };
  async function bkRestore() {
    try {
      if (localStorage.getItem('dv_nick') || localStorage.getItem('dv_nicks') || sessionStorage.getItem('dv_bk')) return;   /* есть данные или уже пробовали */
      const r = await bkDo('readonly', st => st.get('ls')); if (!r || !r.o || !r.o.dv_nick) return;
      sessionStorage.setItem('dv_bk', '1');
      for (const [k, v] of Object.entries(r.o)) localStorage.setItem(k, v);
      location.reload();
    } catch (e) { }
  }
  const lsWorks = () => { try { localStorage.setItem('dv_t', '1'); const ok = localStorage.getItem('dv_t') === '1'; localStorage.removeItem('dv_t'); return ok } catch (e) { return false } };
  addEventListener('DOMContentLoaded', () => {
    bkRestore();
    try { if (typeof LS === 'object' && LS && !LS.vkbk) { const s0 = LS.set, d0 = LS.del; LS.set = (k, v) => { s0(k, v); bkSave() }; LS.del = k => { d0(k); bkSave() }; LS.vkbk = 1 } } catch (e) { }
    try { if (navigator.storage && navigator.storage.persist && !/Firefox/.test(navigator.userAgent)) navigator.storage.persist().catch(() => { }) } catch (e) { }
    addEventListener('pagehide', () => { clearTimeout(BK.t); bkNow() });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { clearTimeout(BK.t); bkNow() } });
    setTimeout(bkSave, 4000);
  });
  function extLinks(app) {
    if (!TL.ext || !VP.L || !/^#vk-/.test(location.hash)) return;
    app.querySelectorAll('button[data-seek]').forEach(b => { const a = document.createElement('a'); a.className = b.className; a.href = ytUrl(VP.L, +b.dataset.seek); a.target = '_blank'; a.rel = 'noopener'; a.innerHTML = b.innerHTML; b.replaceWith(a) });
  }
  function addHome(app) {
    const top = app.querySelector('.top'); if (!top || !location.hash.slice(1)) return;
    { const hm = top.querySelector('a[aria-label="На главную"]'), b0 = top.querySelector('a.iconbtn[aria-label="Назад"]'); if (hm && b0 && hm !== b0 && b0.nextElementSibling !== hm) b0.after(hm) }   /* «домой» всегда сразу после стрелки */
    if (top.querySelector('a[href="#"]')) return;                 /* «Назад» уже ведёт на главную или кнопка «Домой» уже есть */
    const bk = top.querySelector('a.iconbtn[aria-label="Назад"]') || top.querySelector('a.iconbtn');
    if (bk) bk.insertAdjacentHTML('afterend', homeBtn()); else top.insertAdjacentHTML('afterbegin', homeBtn());
  }
  let HPREV = location.hash;
  function soloSkip() {
    const h = location.hash, was = HPREV; HPREV = h;
    if (!/^#(lv|ex)-/.test(h)) return;
    const ts = $$('#app > .tiles > .tile'); if (ts.length !== 1 || $('#app .xtiles')) return;
    const to = ts[0].getAttribute('href') || ''; if (!/^#s-\d+$/.test(to)) return;
    const inside = new RegExp('^#(s|e)-' + to.slice(3) + '(-|$)').test(was);
    HPREV = inside ? '' : to; location.replace(inside ? '#' : to);
  }
  addEventListener('hashchange', () => { if (!/^#vk/.test(location.hash)) document.onkeydown = null }); addEventListener('hashchange', () => setTimeout(soloSkip, 0));
  addEventListener('hashchange', () => { setTimeout(retPill, 60); setTimeout(() => { const el = document.getElementById('vkret'); if (el) el.classList.toggle('up', !!document.querySelector('.actions')) }, 900) });
  { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Nunito:ital,wght@0,400..1000;1,400..1000&display=swap'; document.head.append(l) }

  /* ---------- темы урока: чек-лист по пунктам конспекта (отрезки видео), «проверь себя», понятое видео пропускает,
     через 3 / 7 / 14 / 30 дней тема возвращается на проверку. Прогресс: vt<урок>.<пункт> = {done, s: ступень, t: день проверки} ---------- */
  const TIV = [0, 3, 7, 14, 30, 60, 120];
  const TL = { key: null, segs: [], seen: new Set(), auto: true, bk: -1, open: false };
  const tId = (k, i) => 'vt' + k + '.' + i;
  const tSt = (k, i) => { const q = pr(tId(k, i)); if (!q || !q.done) return 'new'; return q.t <= today() ? 'due' : 'ok' };
  const dueTopics = () => Object.entries(P).filter(([id, v]) => id.startsWith('vt') && v && v.done && v.t <= today()).map(([id]) => { const r = id.slice(2), d = r.lastIndexOf('.'); return [r.slice(0, d), +r.slice(d + 1)] });
  function segsOf(L, j) {
    const ns = (j.notes || []).map((x, i) => ({ x, i })).filter(o => o.x.t != null).sort((a, b) => a.x.t - b.x.t);
    return ns.map((o, k) => ({ i: o.i, h: o.x.h, a: o.x.t | 0, b: (ns[k + 1] ? ns[k + 1].x.t : L.dur) | 0 }));
  }
  function tQs(L, j, i) {
    const nt = (j.notes || [])[i], out = []; if (!nt) return out;
    const others = (j.notes || []).flatMap((m, k) => k === i ? [] : (m.ex || []));
    const endp = x => (x.match(/[.!?…]+$/) || [''])[0], strip = x => x.replace(/[.!?…]+$/, '');
    const variants = de => { const w = strip(de).split(/\s+/), e = endp(de), v = new Set();
      if (w.length >= 3) {
        const a = w.slice(); a.splice(1, 0, a.pop()); v.add(a.join(' ') + e);
        const b = w.slice(); [b[b.length - 1], b[b.length - 2]] = [b[b.length - 2], b[b.length - 1]]; v.add(b.join(' ') + e);
        const c = w.slice(); c.push(c.splice(1, 1)[0]); v.add(c.join(' ') + e);
        if (w.length >= 4) { const d = w.slice(); [d[1], d[2]] = [d[2], d[1]]; v.add(d.join(' ') + e) }
      }
      v.delete(de); return [...v] };
    const ex = nt.ex || [];
    /* порядок слов спрашиваем только по настоящему предложению; пара слов вроде «das Land - die Länder» идёт вопросом «как это по-немецки» */
    const isSent = d => /[.!?]$/.test(d) && d.split(/\s+/).length >= 3 && !/ [-–—] /.test(d);
    const e0 = ex.find(e => isSent(e.de));
    if (e0) {
      let ds = shuf(variants(e0.de));
      if (ds.length < 3) ds = ds.concat(shuf(others.map(e => e.de).filter(d => d !== e0.de && isSent(d))));
      ds = [...new Set(ds)].filter(d => d !== e0.de).slice(0, 3);
      if (ds.length) out.push({ p: `Как правильно сказать: «${e0.ru}»?`, opts: shuf([e0.de, ...ds]), a: e0.de, de: 1, why: nt.x });
    } else if (ex[0]) {
      const pool = [...new Set(others.map(e => e.de).filter(d => d !== ex[0].de))];
      const ds = shuf(pool.filter(d => !isSent(d))).concat(shuf(pool.filter(isSent))).slice(0, 3);
      if (ds.length) out.push({ p: 'Как это по-немецки?', big: ex[0].ru, opts: shuf([ex[0].de, ...ds]), a: ex[0].de, de: 1, why: nt.x });
    }
    const lat = t => (String(t || '').toLowerCase().match(/[a-zäöüß]{4,}/g) || []);
    const words = new Set(lat(nt.h + ' ' + nt.x));
    const qz = (j.quiz || []).find(q => lat(q.q + ' ' + q.a + ' ' + (q.why || '')).some(w => words.has(w)));
    if (qz) out.push({ p: qz.q, opts: shuf([qz.a, ...qz.w]), a: qz.a, why: qz.why || nt.x });
    else if (ex[1]) { const ds = shuf(others.map(e => e.ru).filter(r => r !== ex[1].ru)).slice(0, 3); if (ds.length) out.push({ p: 'Что это значит?', big: ex[1].de, opts: shuf([ex[1].ru, ...ds]), a: ex[1].ru, why: nt.x }) }
    return out;
  }
  function tCheck(box, L, j, seg, after) {
    const qs = tQs(L, j, seg.i); let qi = 0, ok = 0;
    if (!qs.length) { box.innerHTML = '<p class="small muted" style="margin:0">Для этой темы вопросов нет: посмотри отрывок и переходи дальше.</p>'; return }
    const show = () => {
      delete box.dataset.lk;
      if (qi >= qs.length) {
        const good = ok === qs.length, id = tId(L.key, seg.i), c = pr(id);
        let days = 0;
        if (good) { const bx = Math.min(TIV.length - 1, Math.max(1, ((c && c.done && c.s) || 0) + 1)); days = TIV[bx]; save(id, { done: 1, s: bx, t: today() + days }) }
        else save(id, { done: 0, s: 0, t: 0 });
        box.innerHTML = `<div class="vk-tres ${good ? 'ok' : 'no'}">${good ? `Понял. Этот отрывок видео теперь можно пропускать. Через ${days} ${ru(days, 'день', 'дня', 'дней')} Пип спросит снова, не забыл ли.` : 'Пока не получилось. Посмотри этот отрывок ещё раз и проверь себя снова.'}</div><div class="btns">${good ? '' : `<button class="btn small primary" type="button" data-seek="${seg.a}">${SV_PLAY}Смотреть с ${fmtT(seg.a)}</button>`}<button class="btn small" type="button" data-done>Готово</button></div>`;
        $('[data-done]', box).onclick = e => { e.stopPropagation(); after() };
        return;
      }
      const q = qs[qi];
      box.innerHTML = `<div class="tiny muted">Вопрос ${qi + 1} из ${qs.length}</div><div class="vk-tqp">${esc(q.p)}</div>${q.big ? `<div class="vk-tqb" lang="de">${esc(q.big)}</div>` : ''}<div class="opts">${q.opts.map((o, oi) => `<button class="opt" type="button" data-o="${oi}"${q.de ? ' lang="de"' : ''}><kbd>${oi + 1}</kbd>${esc(o)}</button>`).join('')}</div><div class="vk-tfb" aria-live="polite"></div>`;
      box.onkeydown = e => { if (box.dataset.lk || e.ctrlKey || e.metaKey || e.altKey) return; const b = $$('[data-o]', box)['1234'.indexOf(e.key)]; if (b && e.key.length === 1) { e.preventDefault(); e.stopPropagation(); b.click() } };
      box.onclick = e => {
        const b = e.target.closest('[data-o]'); if (!b || box.dataset.lk) return; e.stopPropagation(); box.dataset.lk = 1;
        const right = q.opts[+b.dataset.o] === q.a; if (right) { ok++; goalAdd() }
        $$('.opt', box).forEach(x => { x.classList.add('locked'); if (q.opts[+x.dataset.o] === q.a) x.classList.add('right'); else if (x === b) x.classList.add('wrong') });
        $('.vk-tfb', box).innerHTML = `<div class="fb ${right ? 'ok' : 'no'}">${right ? 'Верно.' : 'Не совсем.'} ${esc(q.why || '')}</div><button class="btn small primary" type="button" data-nx style="margin-top:8px">${qi + 1 < qs.length ? 'Дальше' : 'Итог'}</button>`;
        $('[data-nx]', box).onclick = ev => { ev.stopPropagation(); qi++; show() };
      };
    };
    show();
  }
  function topicList(host, L, j) {
    if (!host) return;
    const segs = segsOf(L, j); TL.key = L.key; TL.segs = segs; TL.seen = new Set(); TL.bk = -1;
    if (!segs.length) { host.innerHTML = ''; return }
    const draw = () => {
      if (!host.isConnected) return;
      const st = segs.map((x, k) => { const t = tSt(L.key, x.i); return t === 'new' && VP.L === L && repOk(k) ? 'ok' : t }), nOk = st.filter(x => x === 'ok').length, nDue = st.filter(x => x === 'due').length;
      const skip = segs.reduce((a, x, k) => a + (st[k] === 'ok' ? x.b - x.a : 0), 0);
      host.innerHTML = `<div class="card vk-tl"><div class="vk-tlh"><div class="grow"><b>Темы урока</b><div class="small muted">Понял ${nOk} из ${segs.length}${skip > 45 ? ` · можно пропустить ${Math.round(skip / 60)} мин` : ''}${nDue ? ` · ${nDue} пора проверить` : ''}</div></div>${nOk && nOk < segs.length && !TL.ext ? `<button class="btn small${TL.auto ? ' vk-on' : ''}" type="button" data-auto>${TL.auto ? SV_CHK + 'Только новое' : 'Смотреть только новое'}</button>` : ''}<button class="btn small vk-tgl" type="button" data-tgl aria-expanded="${TL.open}">${TL.open ? 'Скрыть' : 'Список тем'} ${TL.open ? SV_UP : SV_DN}</button></div>
      <div class="bar thin" style="margin:10px 0 4px"><i style="width:${pct(nOk, segs.length)}%"></i></div>
      <ol class="vk-tls"${TL.open ? '' : ' hidden'}>${segs.map((x, k) => `<li class="vk-ti ${st[k]}"><span class="vk-tdot" aria-hidden="true">${st[k] === 'ok' ? SV_CHK : st[k] === 'due' ? SV_RE : k + 1}</span><div class="grow"><div class="vk-tt">${esc(x.h)}</div><div class="tiny muted">${fmtT(x.a)}–${fmtT(x.b)} · ${Math.max(1, Math.round((x.b - x.a) / 60))} мин${st[k] === 'ok' ? (tSt(L.key, x.i) === 'ok' ? ' · понял' : ` · повтор урока ${VP.rep[k].no}, уже понял`) : st[k] === 'due' ? ' · проверь, не забыл ли' : ''}</div></div>${TL.ext ? `<a class="vk-t" href="${ytUrl(L, x.a)}" target="_blank" rel="noopener" aria-label="Смотреть на YouTube с ${fmtT(x.a)}">${SV_PLAY}${fmtT(x.a)}</a>${st[k] === 'ok' ? '' : `<button class="btn small${k === st.findIndex(y => y !== 'ok') ? ' primary' : ''}" type="button" data-chk="${k}">Проверить</button>`}<div class="vk-tq" hidden></div>` : `<button class="vk-t" type="button" data-seek="${x.a}" aria-label="Смотреть с ${fmtT(x.a)}">${SV_PLAY}${fmtT(x.a)}</button>`}</li>`).join('')}</ol>${TL.ext && TL.open ? `<a class="btn primary" href="#vk-${L.key}-test" style="display:flex;margin-top:10px">Мини-тест урока</a>` : ''}
      <p class="tiny muted" style="margin:8px 0 0"${TL.open ? '' : ' hidden'}>${TL.ext ? 'Посмотрел тему на YouTube? Нажми «Проверить». Понятые темы и повторы из прошлых уроков можно не смотреть.' : 'Видео само встаёт на паузу после темы и задаёт вопрос, а в конце даёт тест. Перемотаешь темы, и он спросит по ним. Понятое и повторы из прошлых уроков можно пропускать.'}</p></div>`;
    };
    draw(); TL.draw = draw;
    host.onclick = e => {
      if (e.target.closest('[data-auto]')) { TL.auto = !TL.auto; draw(); return }
      if (e.target.closest('[data-tgl]')) { TL.open = !TL.open; draw(); return }
      const b = e.target.closest('[data-chk]'); if (!b) return;
      const box = $('.vk-tq', b.closest('li')); if (!box.hidden) { box.hidden = true; return }
      $$('.vk-tq', host).forEach(x => x.hidden = true); box.hidden = false; tCheck(box, L, j, segs[+b.dataset.chk], () => { draw(); vpMarks() });
    };
  }
  /* ---------- PLAYER ---------- */
  /* нагрузка растёт с уровнем: вопросов на паузе, в тесте урока, в быстром тесте «я это знаю» */
  const LOADS = { A00: { gate: 1, test: 5, jump: 6, skip: 3 }, A0: { gate: 1, test: 5, jump: 8, skip: 3 }, A1: { gate: 1, test: 7, jump: 10, skip: 4 }, A2: { gate: 1, test: 8, jump: 12, skip: 4 }, B1: { gate: 2, test: 10, jump: 15, skip: 5 }, B2: { gate: 2, test: 10, jump: 15, skip: 5 }, C1: { gate: 2, test: 10, jump: 15, skip: 5 }, GR: { gate: 1, test: 8, jump: 12, skip: 4 } };
  const loadOf = lv => LOADS[lv] || LOADS.A1, JPASS = .6;
  const VP = { L: null, j: null, segs: [], rep: [], st: -1, dur: 0, rate: 1, prev: 0, gated: new Set(), dis: new Set(), ov: null, subs: null, si: 0, subOn: true, ended: false, idleT: 0, cd: 0, playT: 0 };
  const STOPW = new Set('ich du er sie es wir ihr und oder der die das ein eine nicht ist bin bist sind mit den dem zu in im am auf für von was wie'.split(' '));
  const STOPH = new Set('ich du er sie es wir ihr und oder der die das ein eine nicht ist bin bist sind was wie'.split(' '));
  const hWords = h => new Set((String(h || '').toLowerCase().match(/[a-zäöüß]{2,}|[а-яё]{3,}/g) || []).filter(w => !STOPH.has(w)));
  const sameTopic = (a, b) => { if (!a.size || !b.size) return false; let x = 0, lat = 0; a.forEach(w => { if (b.has(w)) { x++; if (/^[a-zäöüß]/.test(w)) lat++ } }); if (!lat) return false; const u = a.size + b.size - x; return (x >= 2 && x / u >= .6) || (x === u) };
  /* повтор темы: такой же пункт конспекта в одном из 8 предыдущих уроков уровня */
  function repsOf(L, j, lvd) {
    const ls = lessonsOf(L.lv), pos = ls.findIndex(x => x.key === L.key), prev = ls.slice(Math.max(0, pos - 8), pos).reverse();
    return VP.segs.map(sg => { const a = hWords(sg.h); for (const x of prev) { const jj = lvd[x.key]; if (!jj || !jj.notes) continue; const i = jj.notes.findIndex(nt => sameTopic(a, hWords(nt.h))); if (i >= 0) return { key: x.key, i, no: x.no } } return null });
  }
  const repOk = k => { const r = VP.rep[k]; return !!(r && tSt(r.key, r.i) === 'ok') };
  const segKnown = k => { const sg = VP.segs[k]; return !!sg && (tSt(VP.L.key, sg.i) === 'ok' || repOk(k)) };
  const segAt = t => VP.segs.findIndex(x => t >= x.a && t < x.b);
  const vpDur = () => VP.dur || (VP.L && VP.L.dur) || 1;
  const vpPlaying = () => VP.st === 1 || VP.st === 3;
  const NOEMBED = () => !!(window.claude && window.claude.use);
  const ytUrl = (L, t) => `https://www.youtube.com/watch?v=${L.yt}${t > 3 ? '&t=' + (t | 0) + 's' : ''}`;
  function vpExt(L, j) {
    const box = $('#vkv'); if (!box) return;
    Object.assign(VP, { L, j, segs: j ? segsOf(L, j) : [], rep: [], ov: null });
    TL.ext = true; TL.open = true;
    const nx = VP.segs.find((x, k) => !segKnown(k)), t0 = nx ? nx.a : 0;
    box.className = 'vk-ne'; box.removeAttribute('tabindex');
    box.innerHTML = `<img src="img/lvl_vk.webp" alt=""><div class="grow"><b>Видео идёт на YouTube</b><div class="small">Здесь встроить его нельзя. Смотри тему в новой вкладке, потом вернись и нажми «Проверить».</div><a class="btn primary" target="_blank" rel="noopener" href="${ytUrl(L, t0)}">${IC.play}Смотреть${t0 > 3 ? ' с ' + fmtT(t0) : ''}</a></div>`;
    const q = $('#vpq'); if (q) q.innerHTML = '';
    if (j) lvLoad(L.lv).then(lvd => { if (VP.L !== L) return; VP.rep = repsOf(L, j, lvd); if (TL.draw) TL.draw() }).catch(() => { });
  }
  function vpInit(L, j) {
    const vp = $('#vp'); if (!vp) return;
    if (NOEMBED()) return vpExt(L, j);
    TL.ext = false;
    VP.subOn = LS.get('vksub') !== '0'; VP.started = false; VP.drag = false;
    Object.assign(VP, { L, j, segs: j ? segsOf(L, j) : [], rep: [], st: -1, dur: 0, prev: YT.cur || 0, gated: new Set(), dis: new Set(), ov: null, subs: null, si: 0, ended: false });
    const box = $('#vkv'), seek = $('.vp-seek', vp), po = $('.vp-poster', vp);
    po.onerror = () => { if (!po.dataset.f) { po.dataset.f = 1; po.src = `https://i.ytimg.com/vi/${L.yt}/mqdefault.jpg` } else po.remove() };
    const wake = () => { vp.classList.remove('idle'); clearTimeout(VP.idleT); VP.idleT = setTimeout(() => { if (vpPlaying() && !VP.ov && $('#vp')) vp.classList.add('idle') }, 2800) };
    const play = () => { ytCmd('playVideo'); clearTimeout(VP.playT); VP.playT = setTimeout(() => { if (!vpPlaying() && $('#vp')) { vp.classList.add('raw'); $('.vp-raw', vp).hidden = false } }, 1800) };
    const toggle = () => { if (VP.ov) return; if (vpPlaying()) ytCmd('pauseVideo'); else play(); wake() };
    VP.play = play;
    if (matchMedia('(hover: none), (pointer: coarse)').matches) vp.classList.add('raw');
    /* рукопожатие с плеером YouTube повторяем, пока он не ответит: на части устройств событие загрузки приходит раньше, чем плеер готов */
    { const fr = $('#vkyt'); let tries = 0; const hs = setInterval(() => { if (YT.live || !fr.isConnected || ++tries > 40) return clearInterval(hs); try { fr.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'vkyt', channel: 'widget' }), '*') } catch (e) { } }, 800) }
    $('.vp-click', vp).onclick = toggle; $('.vp-big', vp).onclick = toggle;
    box.onpointermove = wake; box.onpointerdown = wake;
    const seekTo = (t, quiet) => { if (VP.ad) return; t = Math.max(0, Math.min(vpDur() - 1, t)); const from = YT.cur || 0; VP.prev = t; YT.cur = t; VP.want = null; VP.ended = false; VP.seekAt = Date.now();
      { const k1 = segAt(t); if (k1 >= 0) VP.gated.add('a' + k1) }
      ytCmd('seekTo', [t, true]); const dg = VP.drag; VP.drag = true; vpUpdate(); VP.drag = dg;   /* конец видео проверяем только после проверки перемотанных тем */
      if (!quiet && !vpSkipGate(from, t) && !dg) vpUpdate() };
    VP.seekTo = seekTo;
    const RATES = [1, 1.25, 1.5, 2, .75];
    $('.vp-row', vp).onclick = e => {
      const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a; wake();
      if (a === 'play') toggle();
      else if (a === 'back') seekTo(YT.cur - 10); else if (a === 'fwd') seekTo(YT.cur + 10);
      else if (a === 'subs') { VP.subOn = !VP.subOn; LS.set('vksub', VP.subOn ? '1' : '0'); vpUpdate() }
      else if (a === 'rate') { const r = RATES[(RATES.indexOf(VP.rate) + 1) % RATES.length]; VP.rate = r; ytCmd('setPlaybackRate', [r]); vpUpdate() }
      else if (a === 'yt') vpNative(true);
      else if (a === 'fs') vkFs(box)
    };
    
    const frac = e => { const r = seek.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) };
    const tip = e => { const t = frac(e) * vpDur(), k = segAt(t), el = $('.tip', seek); el.textContent = fmtT(t) + (k >= 0 ? ' · ' + VP.segs[k].h : ''); el.style.left = Math.max(8, Math.min(92, frac(e) * 100)) + '%' };
    let drag = false, d0 = 0;
    seek.onpointerdown = e => { if (VP.ov || VP.ad) return; drag = true; VP.drag = true; d0 = YT.cur || 0; seek.classList.add('drag'); try { seek.setPointerCapture(e.pointerId) } catch (er) { } tip(e); seekTo(frac(e) * vpDur(), 1) };
    seek.onpointermove = e => { tip(e); if (drag) seekTo(frac(e) * vpDur(), 1) };
    seek.onpointerup = seek.onpointercancel = () => { if (!drag) return; drag = false; VP.drag = false; seek.classList.remove('drag'); if (!vpSkipGate(d0, YT.cur || 0)) vpUpdate() };
    box.onkeydown = e => { if (e.target.closest('.vp-card,input,textarea') || VP.ov || VP.ad) return; if (e.key === ' ' || e.key === 'k') { e.preventDefault(); toggle() } else if (e.key === 'ArrowLeft') { e.preventDefault(); seekTo(YT.cur - 5) } else if (e.key === 'ArrowRight') { e.preventDefault(); seekTo(YT.cur + 5) } };
    $('.vp-skipb', vp).onclick = () => vpSkip();
    $('.vp-back', vp).onclick = () => vpNative(false);
    if (LS.get('vknative') === '1') LS.set('vknative', '0');   /* режим управления YouTube убран */
    new ResizeObserver(() => { if ($('#vp')) vp.style.setProperty('--h', vp.clientHeight + 'px') }).observe(vp);
    vpMarks(); vpUpdate(); subLoad(L).then(d => { if (VP.L === L) { VP.subs = d; vpUpdate() } });
    if (j) lvLoad(L.lv).then(lvd => { if (VP.L !== L) return; VP.rep = repsOf(L, j, lvd); vpMarks(); if (TL.draw) TL.draw() }).catch(() => { });
  }
  /* управление YouTube (шестерёнка с качеством, перемотка, полный экран) вместо нашей панели; паузы с вопросами и субтитры остаются */
  function vpNative(on, quiet) {
    const vp = $('#vp'), box = $('#vkv'), f = $('#vkyt'); if (!vp || !f || !VP.L) return;
    LS.set('vknative', on ? '1' : '0'); VP.native = on;
    vp.classList.toggle('native', on); box.classList.toggle('native', on); $('.vp-back', vp).hidden = !on;
    const po = $('.vp-poster', vp); if (po && on) po.remove();
    const t = Math.max(0, (YT.cur || 0) - 1); YT.live = false; f.src = ytSrc(VP.L, t, !quiet, on);
    if (on && !quiet) vkToast('Качество: шестерёнка внизу видео');
  }
  function vpMarks() {
    const vp = $('#vp'); if (!vp) return; const d = vpDur();
    $('.mks', vp).innerHTML = VP.segs.slice(1).map(x => `<i style="left:${x.a / d * 100}%"></i>`).join('');
    $('.oks', vp).innerHTML = VP.segs.map((x, k) => segKnown(k) ? `<i style="left:${x.a / d * 100}%;width:${(x.b - x.a) / d * 100}%"></i>` : '').join('');
  }
  const subHtml = t => esc(t).replace(/[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß'’-]*(?:\s+[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß'’-]*)*/g, m => `<b lang="de">${m}</b>`);
  const SUBS = {};
  async function subLoad(L) {
    const g = 's' + L.lv;
    const all = SUBS[g] || (SUBS[g] = (async () => {
      await auIdx(); let txt = null;
      if (AU.ids[g]) txt = await fetch('/_blob/' + AU.ids[g]).then(r => r.ok ? r.text() : null).catch(() => null);
      if (!txt) txt = await fetch('vk/sub/' + g + '.json').then(r => r.ok ? r.text() : null);
      const o = JSON.parse(txt); return (Array.isArray(o) ? o[0] : o) || {};
    })());
    try { return (await all)[L.key] || null } catch (e) { delete SUBS[g]; return null }
  }
  function vpUpdate() {
    const vp = $('#vp'); if (!vp || !VP.L) return;
    const ct = YT.cur || 0, d = vpDur(), pl = vpPlaying();
    $('.fill', vp).style.width = Math.min(100, ct / d * 100) + '%'; $('.knob', vp).style.left = Math.min(100, ct / d * 100) + '%';
    $('.vp-time', vp).textContent = fmtT(ct) + ' / ' + fmtT(d);
    { const sk = $('.vp-seek', vp); sk.setAttribute('aria-valuemin', '0'); sk.setAttribute('aria-valuemax', String(d | 0)); sk.setAttribute('aria-valuenow', String(Math.min(ct, d) | 0)); sk.setAttribute('aria-valuetext', fmtT(ct) + ' из ' + fmtT(d)) }
    $('[data-a="play"]', vp).innerHTML = vIc(pl ? VIC.pause : VIC.play);
    $('[data-a="rate"]', vp).textContent = VP.rate + '×';
    $('[data-a="subs"]', vp).setAttribute('aria-pressed', VP.subOn ? 'true' : 'false'); $('[data-a="subs"]', vp).hidden = !VP.subs;
    $('.vp-big', vp).hidden = pl || !!VP.ov;
    if (pl) { const po = $('.vp-poster', vp); if (po) po.remove(); vp.classList.remove('raw'); $('.vp-raw', vp).hidden = true; clearTimeout(VP.playT) } else vp.classList.remove('idle');
    const k = segAt(ct), tc = $('.vp-chip.t', vp); tc.hidden = k < 0; if (k >= 0) tc.textContent = VP.segs[k].h;
    /* субтитры */
    const sb = $('.vp-subs', vp); let line = '';
    if (VP.subs && VP.subOn && !VP.ov) { const S = VP.subs, t = ct * 10; let i = VP.si; if (i >= S.length || S[i][0] > t) i = 0; while (i + 1 < S.length && S[i + 1][0] <= t) i++; VP.si = i; if (S[i] && S[i][0] <= t && t < S[i][1] + 4) line = S[i][2] }
    if (sb.dataset.t !== line) { sb.dataset.t = line; sb.classList.toggle('empty', !line); $('.vp-line', sb).innerHTML = subHtml(line) }
    /* пропуск понятого */
    if (pl) VP.started = true;
    if (VP.want != null) { const k1 = segAt(VP.want); if (k1 >= 0) VP.gated.add('a' + k1) }
    const sk = $('.vp-skipb', vp), can = !!VP.started && k >= 0 && segKnown(k) && !VP.dis.has(k) && !VP.ov && ct < VP.segs[k].b - 6;
    if (can && TL.auto && pl && !VP.gated.has('a' + k)) { VP.gated.add('a' + k); vpSkip(); return }
    sk.hidden = !can;
    if (can && sk.dataset.k !== String(k)) { sk.dataset.k = k; const r = VP.rep[k], own = tSt(VP.L.key, VP.segs[k].i) === 'ok'; sk.innerHTML = `Пропустить ${vIc('<path d="M5 5v14l9-7zM16 5h3v14h-3z"/>', 18)}<small>${own ? 'ты это уже понял' : `повтор из урока ${r.no}, там ты это понял`}</small>` }
    /* пауза с вопросом на границе темы; конец видео */
    if (!VP.ov && VP.j) {
      const pk = segAt(VP.prev);
      if (pl && pk >= 0 && pk < VP.segs.length - 1 && ct >= VP.segs[pk].b && ct > VP.prev && ct - VP.prev < 3 && !segKnown(pk) && VP.segs[pk].b - VP.segs[pk].a >= 40) { VP.prev = ct; if (vpAskSegs([pk], 'gate')) return }
      if (pl && ct - VP.prev >= 3) { if (Date.now() - (VP.seekAt || 0) < 2500) return; const p0 = VP.prev; VP.prev = ct; if (vpSkipGate(p0, ct)) return }
      if (!VP.ended && !VP.drag && (VP.st === 0 || (pl && ct >= d - 1.5 && d > 30))) { VP.prev = ct; return vpEnd() }
    }
    VP.prev = ct;
  }
  function vpSkip() {
    const k = segAt(YT.cur); if (k < 0) return;
    let n = k + 1; while (n < VP.segs.length && segKnown(n)) n++;
    VP.dis.add(k);
    if (n < VP.segs.length) VP.seekTo(VP.segs[n].a, 1); else { ytCmd('pauseVideo'); vpEnd() }
  }
  /* карточка поверх видео; если плеер низкий (телефон) — под видео */
  function vpOv(html, cls) {
    vpOvClose(); const vp = $('#vp'); if (!vp) return null;
    const inside = vp.clientHeight >= 340 || !!document.fullscreenElement, dim = $('.vp-ov', vp);
    dim.hidden = false; dim.className = 'vp-ov' + (cls ? ' ' + cls : '') + (inside ? '' : ' out'); vp.classList.remove('idle');
    let host;
    if (inside) { dim.innerHTML = `<div class="vp-card">${html}</div>`; host = dim.firstElementChild }
    else { dim.innerHTML = `<div class="vp-hint">${/vp-qb/.test(html) ? 'Ответь на вопрос под видео' : 'Продолжение под видео'}</div>`; const q = $('#vpq'); q.innerHTML = `<div class="vp-card out">${html}</div>`; host = q.firstElementChild; setTimeout(() => q.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60) }
    VP.ov = host; vpUpdate(); return host;
  }
  function vpOvClose() { clearInterval(VP.cd); const vp = $('#vp'); VP.ov = null; if (!vp) return; const d = $('.vp-ov', vp); d.hidden = true; d.innerHTML = ''; const q = $('#vpq'); if (q) q.innerHTML = '' }
  const vpResume = t => { vpOvClose(); if (t != null) VP.seekTo(t, 1); VP.play() };
  /* итог ответа поверх карточки вопроса: вердикт, верный ответ, короткое «почему» и кнопка — без прокрутки */
  function vpRes(host, q, good, label, fn, sub) {
    const old = $('.vp-res', host); if (old) old.remove();
    const ans = q.gap ? q.gap.replace('___', q.a) : q.a;
    const r = mkEl(`<div class="vp-res ${good ? 'ok' : 'no'}"><img src="img/${good ? 'pip_happy' : 'pip_sad'}.webp" alt=""><div class="vp-rt">${good ? 'Верно' : 'Не совсем'}</div>${good ? '' : `<div class="vp-ra">Правильно: <b${q.de ? ' lang="de"' : ''}>${esc(ans)}</b></div>`}${q.why ? `<div class="vp-ry">${esc(q.why)}</div>` : ''}${sub ? `<div class="vp-rs">${sub}</div>` : ''}<button class="btn ${good && !sub ? 'go' : 'primary'} vp-rb" type="button">${label}</button></div>`);
    host.scrollTop = 0; host.append(r); const b = $('.vp-rb', r); b.onclick = fn; b.focus({ preventScroll: true });
    if (!host.closest('#vp')) r.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    return b;
  }
  /* вопросы по темам: kind 'gate' — тема только что досмотрена, 'skip' — темы перемотаны (по одному вопросу на тему) */
  function vpAskSegs(ks, kind) {
    const L = VP.L, j = VP.j, items = [];
    ks.forEach(k => { VP.gated.add(k); tQs(L, j, VP.segs[k].i).slice(0, kind === 'gate' ? loadOf(L.lv).gate : 1).forEach(q => items.push({ k, q })) });
    if (!items.length) return false;
    ytCmd('pauseVideo');
    const nT = new Set(items.map(x => x.k)).size;
    const host = vpOv(`<div class="vp-qh"><span class="chip gold">${kind === 'gate' ? 'Проверь себя' : 'Проверка'}</span><b class="vp-qt"></b></div><div class="vp-qb"></div><div class="btns vp-qn"></div>`); if (!host) return true;
    let qi = 0; const res = {};
    const btn = (t, cls, fn) => { const b = mkEl(`<button class="btn small ${cls}" type="button">${t}</button>`); b.onclick = fn; $('.vp-qn', host).append(b); return b };
    const saveSeg = (k, good) => { const id = tId(L.key, VP.segs[k].i), c = pr(id);
      if (good) { const bx = Math.min(TIV.length - 1, Math.max(1, ((c && c.done && c.s) || 0) + 1)); save(id, { done: 1, s: bx, t: today() + TIV[bx] }) } else save(id, { done: 0, s: 0, t: 0 }) };
    const step = () => {
      const it = items[qi]; $('.vp-qn', host).innerHTML = '';
      $('.vp-qt', host).textContent = items.length > 1 ? `${qi + 1} / ${items.length}` : '';
      renderQ($('.vp-qb', host), Object.assign({ kind: 'mc' }, it.q), good => {
        res[it.k] = res[it.k] !== false && good; qi++; if (good) goalAdd();
        if (qi < items.length) return vpRes(host, it.q, good, 'Дальше', () => { $('.vp-res', host).remove(); step() });
        Object.keys(res).forEach(k => saveSeg(+k, res[k])); vpMarks(); if (TL.draw) TL.draw();
        const bad = Object.keys(res).map(Number).filter(k => !res[k]);
        if (!bad.length) return vpRes(host, it.q, good, `Дальше ${vIc(VIC.play, 16)}`, () => vpResume());
        /* ошибся — Пип сам перематывает на начало первой темы с ошибкой; по остальным спросит снова, когда видео до них дойдёт */
        const k0 = Math.min(...bad), sg = VP.segs[k0]; bad.forEach(k => VP.gated.delete(k));
        let left = 12; const go = () => { vpResume(sg.a); const bx = $('#vkv'); if (bx && bx.getBoundingClientRect().top < 0) bx.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, lab = () => `Пересмотреть с ${fmtT(sg.a)} · ${left}`;
        const gb = vpRes(host, it.q, good, lab(), go, `Назад к теме: ${esc(sg.h)}`);
        clearInterval(VP.cd); VP.cd = setInterval(() => { left--; if (!gb.isConnected) return clearInterval(VP.cd); gb.innerHTML = lab(); if (left <= 0) { clearInterval(VP.cd); go() } }, 1000);
      });
    };
    step(); return true;
  }
  /* перемотал вперёд через непройденные темы — стоп и проверка по ним */
  function vpSkipGate(from, to) {
    if (!VP.j || VP.ov || to - from < 3) return false;
    let ks = VP.segs.map((x, k) => k).filter(k => { const x = VP.segs[k]; return x.b > from + .5 && x.b <= to + .5 && x.b - x.a >= 40 && !segKnown(k) });
    if (!ks.length) return false;
    const cap = loadOf(VP.L.lv).skip || 4;
    if (ks.length > cap) ks = shuf(ks).slice(0, cap).sort((a, b) => a - b);
    return vpAskSegs(ks, 'skip');
  }
  /* к какой теме урока относится вопрос теста */
  function segOfQ(q) {
    const txt = [q.p, q.a, q.why, q.gap, q.sub].filter(Boolean).join(' ').toLowerCase(), ws = new Set(txt.match(/[a-zäöüß]{3,}/g) || []);
    let best = -1, bs = 0;
    VP.segs.forEach((sg, k) => { const nt = VP.j.notes[sg.i]; const nw = new Set(((nt.h + ' ' + nt.x + ' ' + (nt.ex || []).map(e => e.de).join(' ')).toLowerCase().match(/[a-zäöüß]{3,}/g) || []).filter(w => !STOPW.has(w))); let x = 0; ws.forEach(w => { if (nw.has(w)) x++ }); if (x > bs) { bs = x; best = k } });
    return best;
  }
  function nextOf(L) { const ls = seqOf(L); return ls[ls.findIndex(x => x.key === L.key) + 1] || null }
  function vpNextHtml(nx, auto) {
    return `<div class="vp-nx"><img src="https://i.ytimg.com/vi/${esc(nx.yt)}/mqdefault.jpg" alt="" onerror="this.remove()"><div class="grow"><div class="vp-nxl">Следующий урок · ${nx.lv} ${nx.no}</div><div class="vp-nxt">${esc(nx.has ? nx.title : 'Урок ' + nx.no)}</div><div class="vp-nxb"><a class="vp-nxgo" href="#vk-${nx.key}">${vIc(VIC.play, 18)}<span>${auto ? 'Смотреть · 10' : 'Смотреть'}</span><i></i></a>${auto ? '<button type="button" class="vp-nxx">Отмена</button>' : ''}</div></div></div>`;
  }
  function vpCount(host, nx) {
    const a = $('.vp-nxgo', host), x = $('.vp-nxx', host); if (!a || !x) return; let left = 10;
    a.classList.add('run');
    VP.cd = setInterval(() => { left--; if (!a.isConnected) return clearInterval(VP.cd); $('span', a).textContent = 'Смотреть · ' + left; if (left <= 0) { clearInterval(VP.cd); go('vk-' + nx.key) } }, 1000);
    x.onclick = () => { clearInterval(VP.cd); a.classList.remove('run'); $('span', a).textContent = 'Смотреть'; x.remove() };
  }
  function vpEnd() {
    const L = VP.L, j = VP.j; if (!L || !j) return; VP.ended = true; ytCmd('pauseVideo');
    const nx = nextOf(L), n = loadOf(L.lv).test;
    const q0 = quizP(L.key);
    if (q0 && q0.done && q0.t) {
      const host = vpOv(`${nx ? vpNextHtml(nx, true) : '<div class="vp-qh"><b>Уровень досмотрен до конца</b></div>'}<div class="btns vp-qn"><button class="btn small" type="button" data-t>Пройти тест ещё раз</button><button class="btn small" type="button" data-r>Смотреть сначала</button></div>`, 'next'); if (!host) return;
      $('[data-t]', host).onclick = () => vpTest(); $('[data-r]', host).onclick = () => vpResume(0);
      if (nx) vpCount(host, nx); return;
    }
    const host = vpOv(`<div class="vp-qh"><span class="chip gold">Урок досмотрен</span><b>Мини-тест: ${n} ${ru(n, 'вопрос', 'вопроса', 'вопросов')}</b></div><p class="small muted" style="margin:0">Зачёт от ${Math.round(PASS * 100)} %.</p><div class="btns vp-qn"><button class="btn primary" type="button" data-t>Начать тест</button><button class="btn small" type="button" data-r>Позже</button></div>`); if (!host) return;
    $('[data-t]', host).onclick = () => vpTest(); $('[data-r]', host).onclick = () => vpOvClose();
  }
  async function vpTest() {
    const L = VP.L, j = VP.j, n = loadOf(L.lv).test; let lvd; try { lvd = await lvLoad(L.lv) } catch (e) { return }
    if (VP.L !== L || !$('#vp')) return;
    const nq = Math.ceil(n * .6), items = [...pick(j.quiz.map((_, i) => 'q' + i), nq), ...pick(j.gaps.map((_, i) => 'g' + i), n - nq)];
    const qs = uniqQ(shuf(items).map(it => itemQ(L.key, j, it, lvd)).filter(Boolean)); if (!qs.length) return;
    ytCmd('pauseVideo');
    const host = vpOv(`<div class="vp-qh"><span class="chip gold">Тест урока</span><b class="vp-qc"></b></div><div class="bar thin"><i style="width:0%"></i></div><div class="vp-qb"></div><div class="btns vp-qn"></div>`); if (!host) return;
    let qi = 0, ok = 0; const wrong = [];
    const step = () => {
      $('.vp-qn', host).innerHTML = ''; $('.vp-qc', host).textContent = `${qi + 1} / ${qs.length}`; $('.bar i', host).style.width = pct(qi, qs.length) + '%';
      renderQ($('.vp-qb', host), qs[qi], good => {
        if (good) ok++; else wrong.push(qs[qi]); mark(qs[qi].id, good); qi++;
        vpRes(host, qs[qi - 1], good, qi < qs.length ? 'Дальше' : 'Итог', () => { const r = $('.vp-res', host); if (r) r.remove(); qi < qs.length ? step() : fin() });
      });
    };
    const fin = () => {
      const good = ok / qs.length >= PASS, nx = nextOf(L);
      SND.play(good ? 'win' : 'lose');
      saveBest('vq' + L.key, ok, qs.length, PASS);
      if (good) { save('vw' + L.key, { done: 1, s: 0, t: 0 }); const wb = $('#vkw'); if (wb) wBtn(wb, L.key) }
      const ks = [...new Set(wrong.map(segOfQ).filter(k => k >= 0))].sort((a, b) => a - b);
      const rec = ks.length ? `<div class="vp-rec"><div class="small"><b>Пип советует пересмотреть:</b></div>${ks.map(k => `<button class="vk-t" type="button" data-rs="${VP.segs[k].a}">${SV_PLAY}${fmtT(VP.segs[k].a)} · ${esc(VP.segs[k].h)}</button>`).join('')}</div>` : '';
      const h = vpOv(`<div class="vp-qh"><span class="chip ${good ? 'ok' : 'bad'}">${ok} / ${qs.length} · ${pct(ok, qs.length)}%</span><b>${good ? (wrong.length ? 'Зачёт, урок пройден.' : 'Без единой ошибки, урок пройден.') : `До зачёта нужно ${Math.round(PASS * 100)} %`}</b></div>${rec}${good && nx ? vpNextHtml(nx, !wrong.length) : ''}<div class="btns vp-qn">${good ? '' : '<button class="btn small primary" type="button" data-t>Пройти тест ещё раз</button>'}<button class="btn small" type="button" data-c>Закрыть</button></div>`, good && !wrong.length ? 'next' : ''); if (!h) return;
      h.onclick = e => { const b = e.target.closest('[data-rs]'); if (b) { e.stopPropagation(); vpResume(+b.dataset.rs) } };
      const t = $('[data-t]', h); if (t) t.onclick = () => vpTest(); $('[data-c]', h).onclick = () => vpOvClose();
      if (good && nx && !wrong.length) vpCount(h, nx);
    };
    step();
  }
  /* «я это уже знаю»: быстрый тест по пропущенным урокам открывает нужный урок */
  async function runJump(key) {
    const L = BYKEY[key]; if (!L) return viewCourse();
    const need = lessonsOf(L.lv).filter(x => x.no < L.no && x.has && !passed(x.key));
    if (!need.length) return go('vk-' + key);
    loading('Пип собирает быстрый тест…');
    let lvd; try { lvd = await lvLoad(L.lv) } catch (e) { return fail('vk-' + key + '-jump') }
    if (location.hash.slice(1) !== 'vk-' + key + '-jump') return;
    const n = Math.min(loadOf(L.lv).jump, Math.max(4, need.length * 2)), sel = [], have = new Set();
    for (let r = 0; r < 8 && sel.length < n * 2; r++) for (const x of shuf(need)) { if (sel.length >= n * 2) break; const jj = lvd[x.key]; if (!jj) continue; const it = shuf(lessonItems(jj, 'qg')).find(i => !have.has(x.key + '.' + i)); if (it) { have.add(x.key + '.' + it); sel.push([x.key, it]) } }
    const qs = uniqQ(shuf(sel).map(([k, it]) => itemQ(k, lvd[k], it, lvd)).filter(Boolean)).slice(0, n);
    runQuiz({ title: `Быстрый тест · до урока ${L.no}`, back: 'vk-' + L.lv, qs, pid: 'vj' + key, pass: JPASS, intro: `${qs.length} ${ru(qs.length, 'вопрос', 'вопроса', 'вопросов')} по урокам до ${L.no}-го: освежим память. Зачёт от ${Math.round(JPASS * 100)} %. Ошибки не страшны: в конце Пип покажет, какие темы стоит пересмотреть.`, onEnd: () => runJump(key),
      onPass: () => need.forEach(x => { if (!passed(x.key)) save('vq' + x.key, { done: 1, s: 0, t: 0 }) }), doneHref: 'vk-' + key, doneLabel: `Открыть урок ${L.no}`, whereTitle: 'Пип советует пересмотреть' });
  }

  async function viewRev() {
    const due = dueTopics();
    if (!due.length) { $('#app').innerHTML = topbar('vk', 'Повтор тем') + `<div class="empty"><img src="img/pip_happy.webp" alt=""><p>Сейчас проверять нечего. Понятые темы уроков вернутся сюда через 3, 7 и 14 дней.</p></div>`; scrollTo(0, 0); return }
    loading('Пип собирает темы…');
    const keys = [...new Set(due.map(d => d[0]))].filter(k => BYKEY[k]), J = {};
    for (const k of keys) { try { J[k] = await lesson(k) } catch (e) { } }
    if (location.hash !== '#vk-rev') return;
    const rows = due.filter(([k, i]) => J[k] && J[k].notes && J[k].notes[i]).map(([k, i]) => { const L = BYKEY[k], seg = segsOf(L, J[k]).find(x => x.i === i) || { i, h: J[k].notes[i].h, a: J[k].notes[i].t | 0, b: L.dur }; return { L, j: J[k], seg } });
    $('#app').innerHTML = topbar('vk', 'Повтор тем', `<span class="cnt">${nf(rows.length)}</span>`) + `<p class="small muted" style="margin:0 2px 12px">Темы, которые ты понял раньше. Ответишь верно, и тема вернётся позже. Ошибёшься, и Пип предложит пересмотреть отрывок.</p>
    <div class="list">${rows.map((r, ri) => `<div class="card vk-ti due" data-r="${ri}" style="border-top:0"><span class="vk-tdot">${SV_RE}</span><div class="grow"><div class="vk-tt">${esc(r.seg.h)}</div><div class="tiny muted">Урок ${kLabel(r.L.key)} · ${esc(r.L.title)}</div></div><a class="vk-t" href="#vk-${r.L.key}@${r.seg.a}">${SV_PLAY}${fmtT(r.seg.a)}</a><button class="btn small primary" type="button" data-chk>Проверить</button><div class="vk-tq" hidden></div></div>`).join('')}</div>`;
    $('#app').onclick = e => { const b = e.target.closest('[data-chk]'); if (!b) return; const c = b.closest('[data-r]'), r = rows[+c.dataset.r], box = $('.vk-tq', c); box.hidden = false; b.remove(); tCheck(box, r.L, r.j, r.seg, () => viewRev()) };
    scrollTo(0, 0);
  }

  /* «Der, die, das»: повтор ошибок. Ошибка = карточка игры, на которую ответили неверно (P['g'+i].s === 0).
     Верный ответ здесь снимает её из ошибок; неверный ставит её ещё раз в конец этого круга (не больше двух раз). */
  let ARTL = null;
  const artData = () => ARTL || (ARTL = fetch('data/g/artikel.json').then(r => r.json()).catch(e => { ARTL = null; throw e }));
  const artBad = L => L.filter(r => { const q = pr('g' + r.i); return q && q.done && !q.s });
  let ARTN = null; const artCount = () => { artData().then(L => { ARTN = artBad(L).length }).catch(() => { }) };
  async function viewArtErr() {
    let L; try { L = await artData() } catch (e) { return fail('vk-art') }
    if (location.hash !== '#vk-art') return;
    let list = shuf(artBad(L)), i = 0, fixed = 0; const total = list.length;
    const head = () => topbar('g-artikel', 'Ошибки · der, die, das');
    const finish = () => {
      const left = artBad(L).length; ARTN = left;
      $('#app').innerHTML = head() + `<div class="start done"><img src="img/${left ? 'pip_happy' : 'pip_fire'}.webp" alt=""><h2>${left ? 'Осталось ошибок: ' + left : total ? 'Все ошибки исправлены' : 'Ошибок пока нет'}</h2><p class="muted">${total ? `Исправлено за этот круг: ${fixed} из ${total}.` : 'Слова, где ты ошибся с артиклем, будут собираться здесь.'}</p><div class="btns">${left ? '<button class="btn primary" id="aerr-again">Пройти ошибки ещё раз</button>' : ''}<a class="btn${left ? '' : ' primary'}" href="#g-artikel">К игре</a></div></div>`;
      const b = $('#aerr-again'); if (b) b.onclick = () => viewArtErr(); scrollTo(0, 0) };
    if (!list.length) return finish();
    const show = () => {
      if (location.hash !== '#vk-art') return; if (i >= list.length) return finish();
      const r = list[i], im = r.im && r.im[0], art = r.o[r.c[0]];
      const img = im ? (typeof im === 'string' ? `<img src="${im}" alt="">` : `<img data-pk='${JSON.stringify(im)}' alt="" class="pkimg">`) : '';
      $('#app').innerHTML = head() + `<div class="row between tiny muted" style="margin:2px 2px 6px"><span>${i + 1} / ${list.length}</span><span>исправлено ${fixed}</span></div><div class="bar thin"><i style="width:${Math.round(i / list.length * 100)}%"></i></div>
      <div class="gcard">${img ? `<div class="gimgs one"><figure>${img}</figure></div>` : ''}<div class="gword" lang="de" id="aerr-w">${esc(r.t)}</div>${r.ru ? `<div class="aerr-ru">${esc(r.ru)}</div>` : ''}<div class="gp">Какой артикль?</div>
      <div class="gopts row">${r.o.map((o, k) => `<button class="opt a-${o}" data-oi="${k}" lang="de">${o}</button>`).join('')}</div><div id="gfb" aria-live="polite"></div></div>
      <div class="actions"><a class="btn side" href="#g-artikel">К игре</a><button class="btn primary" id="gnext" disabled>Дальше${IC.chev}</button></div>`;
      let ans = false;
      $$('.gopts .opt').forEach(b => b.onclick = () => {
        if (ans) return; ans = true; const oi = +b.dataset.oi, ok = r.c.includes(oi);
        $$('.gopts .opt').forEach((x, j) => { x.classList.add('locked'); if (r.c.includes(j)) x.classList.add('right'); else if (j === oi) x.classList.add('wrong') });
        if (ok) { save('g' + r.i, { done: 1, s: 1, t: 1 }); fixed++ } else if ((r._n = (r._n || 0) + 1) <= 2) list.push(r);
        $('#aerr-w').innerHTML = `<span style="color:${ART_C[art] || 'inherit'}">${art}</span> ${esc(r.t)}`;
        $('#gfb').innerHTML = `<div class="gfb ${ok ? 'ok' : 'no'}"><img src="img/${ok ? 'pip_happy' : 'pip_sad'}.webp" alt=""><div><b>${ok ? 'Верно, убрал из ошибок.' : 'Правильно:'}</b> <span lang="de">${art} ${esc(r.t)}</span>${r.ru ? ' · ' + esc(r.ru) : ''}${ok ? '' : '<div class="e">Слово вернётся в конце круга.</div>'}</div></div>`;
        try { sayWord(art + ' ' + r.t) } catch (e) { }
        const n = $('#gnext'); n.disabled = false; n.focus({ preventScroll: true }) });
      $('#gnext').onclick = () => { i++; show() };
      document.onkeydown = e => { if (e.target.closest && e.target.closest('input,textarea')) return; const k = '123'.indexOf(e.key); if (k >= 0 && !ans) { const b = $$('.gopts .opt')[k]; if (b) b.click() } else if (e.key === 'Enter' && ans) { const nx = $('#gnext'); if (nx) { e.preventDefault(); nx.click() } } };
      scrollTo(0, 0) };
    show();
  }
  /* в самой игре: кнопка «Повторить ошибки · N» под полосой прогресса и подсказка после неверного ответа */
  /* порция на день: 10 слов, потом экран «Порция готова» с кнопкой «Ещё 10» (vkart:<ник> = {d: день, goal, n: отвечено сегодня, ok}) */
  const artDay = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate() };
  function artP() { let a = null; try { a = JSON.parse(LS.get('vkart:' + nkey(NICK)) || 'null') } catch (e) { } const d = artDay(); if (!a || a.d !== d) a = { d, goal: 10, n: 0, ok: 0 }; return a }
  const artSave = a => LS.set('vkart:' + nkey(NICK), JSON.stringify(a));
  let ART_ENTRY = false;
  function artPortionDone(app) {
    const a = artP(), err = ARTN || 0;
    app.innerHTML = topbar('', 'Der, die, das') + `<div class="start done" id="art-pd"><img src="img/pip_fire.webp" alt=""><h2>Порция на сегодня готова</h2><p class="muted">Сегодня ${a.n} ${a.n % 10 === 1 && a.n % 100 !== 11 ? 'слово' : a.n % 10 >= 2 && a.n % 10 <= 4 && (a.n % 100 < 12 || a.n % 100 > 14) ? 'слова' : 'слов'}, верно ${a.ok}. Завтра будет новая порция из 10.</p><div class="btns"><button class="btn primary" id="art-more">Ещё 10 слов</button>${err ? `<a class="btn" href="#vk-art">Повторить ошибки · ${err}</a>` : ''}<a class="btn" href="#">Все игры</a></div></div>`;
    $('#art-more').onclick = () => { const b = artP(); b.goal = b.n + 10; artSave(b); ART_ENTRY = false; dispatchEvent(new HashChangeEvent('hashchange')) };
    scrollTo(0, 0);
  }
  function artHook(app) {
    if (!/^#g-artikel(-|$)/.test(location.hash) || $('#art-pd', app)) return;
    /* 03.12: озвучка значком рядом со словом; до ответа без артикля, чтобы не подсказать */
    const gw = $('.gface.gf .gword', app); if (gw && !$('.vk-say', gw)) { const t = gw.textContent.trim(); gw.insertAdjacentHTML('beforeend', ' <button class="vk-say sm" type="button" aria-label="Озвучить"><img src="img/ui_say.webp" alt=""></button>'); const b = $('.vk-say', gw); b.onclick = b.onkeydown = e => { if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return; e.stopPropagation(); e.preventDefault(); sayWord(t) } }
    const ap = artP();
    if (ART_ENTRY && $('.gopts', app)) { ART_ENTRY = false; if (ap.n >= ap.goal) return artPortionDone(app) }
    const row = $('.row.between.tiny.muted', app);
    if (row && $('.gcard', app)) { const sp = row.firstElementChild, txt = `Сегодня ${Math.min(ap.n, ap.goal)} из ${ap.goal}`; if (sp && sp.textContent !== txt) sp.textContent = txt;
      const g = $('#gdone', app); if (g && !/^всего/.test(g.textContent)) g.textContent = 'всего ' + g.textContent;
      const bi = $('.bar.thin i', app), w = Math.round(Math.min(ap.n, ap.goal) / ap.goal * 100) + '%'; if (bi && bi.style.width !== w) bi.style.width = w }
    const nb = $('.gfb', app); if (nb && !nb.dataset.cnt) { nb.dataset.cnt = 1; ap.n++; if (nb.classList.contains('ok')) ap.ok++; artSave(ap);
      const sp = row && row.firstElementChild; if (sp) sp.textContent = `Сегодня ${Math.min(ap.n, ap.goal)} из ${ap.goal}`;
      const bi = $('.bar.thin i', app); if (bi) bi.style.width = Math.round(Math.min(ap.n, ap.goal) / ap.goal * 100) + '%';
      const nx = $('#gnext', app); if (nx && ap.n >= ap.goal) nx.innerHTML = 'Готово на сегодня' + IC.chev }
    if (ARTN === null) { artCount(); return }
    const fb = $('.gfb.no', app); if (fb && !fb.dataset.aerr) { fb.dataset.aerr = 1; ARTN++; const d = fb.querySelector('div'); if (d) d.insertAdjacentHTML('beforeend', '<div class="e">Слово попало в «Повторить ошибки».</div>') }
    const ok = $('.gfb.ok', app); if (ok && !ok.dataset.aerr) { ok.dataset.aerr = 1; artCount() }
    let a = $('#vk-aerr', app);
    const bar = $('.bar.thin', app) || $('.start.done .btns', app); if (!bar) return;
    if (!ARTN) { if (a) a.remove(); return }
    const html = `Повторить ошибки<span class="vk-badge">${ARTN}</span>`;
    if (!a) { bar.insertAdjacentHTML(bar.classList.contains('btns') ? 'afterbegin' : 'afterend', `<a class="vk-aerr" id="vk-aerr" href="#vk-art">${html}</a>`); a = $('#vk-aerr', app) }
    else if (a.innerHTML !== html) a.innerHTML = html;
  }
  addEventListener('hashchange', () => { if (/^#g-artikel/.test(location.hash)) { ART_ENTRY = true; artCount() } });
  if (/^#g-artikel/.test(location.hash)) ART_ENTRY = true;

  /* 04.12: игра «Неправильные глаголы» (#vk-verb). Данные: vk/verben.json (course/verben/build_verben.py).
     Карточка глагола: сначала Präteritum (3 варианта), потом Perfekt с hat или ist (4 варианта).
     Повтор по интервалам: P['iv'+глагол] = {b: ступень 0–5, d: день следующего показа}; выучен = ступень 3 и выше. */
  let VBL = null;
  const vbData = () => VBL || (VBL = fetch('vk/verben.json?v=1205').then(r => r.json()).catch(e => { VBL = null; throw e }));
  const VB_INT = [0, 1, 3, 7, 16, 35], VB_LVS = ['A1', 'A2', 'B1', 'B2'];
  const vbSt = v => pr('iv' + v.v);
  const vbLearned = v => { const q = vbSt(v); return !!(q && q.b >= 3) };
  const vbLv = () => { const x = LS.get('vkverblv') || ''; return VB_LVS.includes(x) ? x : '' };
  const vbPool = L => { const lv = vbLv(); return lv ? L.filter(v => v.lv === lv) : L };
  const VB_NOTE = {
    hs: 'Движение — с ist. С прямым дополнением — с hat: <span lang="de">Ich habe das Auto gefahren.</span>',
    ziehen: 'Тянуть — с hat: <span lang="de">Er hat den Wagen gezogen.</span> Переехать, двинуться — с ist: <span lang="de">Sie ist nach Köln gezogen.</span>',
    umziehen: 'Переехать — с ist: <span lang="de">Ich bin umgezogen.</span> Переодеться — с hat: <span lang="de">Ich habe mich umgezogen.</span>',
    ausziehen: 'Съехать — с ist: <span lang="de">Er ist ausgezogen.</span> Снять одежду — с hat: <span lang="de">Er hat die Jacke ausgezogen.</span>',
    verderben: 'Испортиться — с ist: <span lang="de">Die Milch ist verdorben.</span> Испортить что-то — с hat: <span lang="de">Er hat mir den Abend verdorben.</span>',
    reißen: 'Порваться — с ist: <span lang="de">Das Seil ist gerissen.</span> Рвать что-то — с hat: <span lang="de">Er hat das Papier in Stücke gerissen.</span>',
    stoßen: 'Толкнуть — с hat: <span lang="de">Er hat mich gestoßen.</span> Наткнуться — с ist: <span lang="de">Ich bin auf ein Problem gestoßen.</span>',
    frieren: 'Мёрзнуть — с hat: <span lang="de">Ich habe gefroren.</span> Замёрзнуть, превратиться в лёд — с ist: <span lang="de">Der See ist gefroren.</span>',
    brechen: 'Сломаться — с ist: <span lang="de">Der Ast ist gebrochen.</span> Сломать что-то — с hat: <span lang="de">Er hat sich den Arm gebrochen.</span>',
    treten: 'Шагнуть, войти — с ist: <span lang="de">Er ist ins Zimmer getreten.</span> Ударить ногой — с hat: <span lang="de">Er hat den Ball getreten.</span>',
    schwimmen: 'Плыть куда-то — с ist: <span lang="de">Ich bin ans Ufer geschwommen.</span> Просто плавать можно и с hat.',
    stehen: 'На юге Германии и в Австрии говорят <span lang="de">ist gestanden</span>, на экзамене — <span lang="de">hat gestanden</span>.',
    sitzen: 'На юге Германии и в Австрии говорят <span lang="de">ist gesessen</span>, на экзамене — <span lang="de">hat gesessen</span>.',
    liegen: 'На юге Германии и в Австрии говорят <span lang="de">ist gelegen</span>, на экзамене — <span lang="de">hat gelegen</span>.' };
  const vbPerf = v => (v.a === 's' ? 'ist ' : v.a === 'h' ? 'hat ' : 'ist ') + v.pp;
  const vbSay = v => { try { sayWord(`${v.v}, ${v.p}, ${vbPerf(v)}`) } catch (e) { } };
  async function viewVerb() {
    let L; try { L = await vbData() } catch (e) { return fail('vk-verb') }
    if (location.hash !== '#vk-verb') return;
    const lv = vbLv(), pool = vbPool(L), t = today();
    const learned = pool.filter(vbLearned).length, due = pool.filter(v => { const q = vbSt(v); return q && q.d <= t }).length, fresh = pool.filter(v => !vbSt(v)).length;
    const chip = (k, n) => `<button class="vb-lv${lv === k ? ' on' : ''}" type="button" aria-pressed="${lv === k}" data-lv="${k}">${k || 'Все'} <span>${n}</span></button>`;
    $('#app').innerHTML = topbar('vk-games', 'Неправильные глаголы') + `
    <div class="vb-intro"><img src="img/g_verben.webp" alt=""><div><p>Три формы, которые надо знать наизусть: <b lang="de">gehen — ging — ist gegangen</b>.</p><p class="muted">В карточке сначала выбираешь Präteritum, потом Perfekt с hat или ist. Ошибки вернутся в конце раунда, выученные глаголы — через несколько дней.</p></div></div>
    <div class="vb-lvs">${chip('', L.length)}${VB_LVS.map(k => chip(k, L.filter(v => v.lv === k).length)).join('')}</div>
    <div class="vb-stat"><div><b>${learned}</b><span>выучено из ${pool.length}</span></div><div><b>${due}</b><span>повторить сегодня</span></div><div><b>${fresh}</b><span>новых</span></div></div>
    <div class="btns vb-btns"><a class="btn primary" href="#vk-verb-go">${due ? 'Повторить и учить дальше' : fresh ? 'Учить 10 глаголов' : 'Повторить ещё раз'}${IC.chev}</a><a class="btn" href="#vk-verb-list">Таблица глаголов</a></div>`;
    $$('.vb-lv').forEach(b => b.onclick = () => { LS.set('vkverblv', b.dataset.lv); viewVerb() });
    scrollTo(0, 0);
  }
  function vbRound(L) {
    const pool = vbPool(L), t = today();
    const due = pool.filter(v => { const q = vbSt(v); return q && q.d <= t }).sort((a, b) => vbSt(a).d - vbSt(b).d);
    const fresh = pool.filter(v => !vbSt(v));
    let list = due.slice(0, 10); if (list.length < 10) list = list.concat(fresh.slice(0, 10 - list.length));
    if (list.length < 10) list = list.concat(pool.filter(v => !list.includes(v)).sort((a, b) => (vbSt(a) || {}).d - (vbSt(b) || {}).d).slice(0, 10 - list.length));
    return shuf(list);
  }
  async function runVerb() {
    let L; try { L = await vbData() } catch (e) { return fail('vk-verb-go') }
    if (location.hash !== '#vk-verb-go') return;
    const list = vbRound(L), n0 = list.length, miss = new Set(); let i = 0, ok = 0;
    const head = () => topbar('vk-verb', 'Неправильные глаголы');
    const finish = () => {
      const pool = vbPool(L), learned = pool.filter(vbLearned).length;
      $('#app').innerHTML = head() + `<div class="start done"><img src="img/${ok >= n0 - 1 ? 'pip_fire' : 'pip_happy'}.webp" alt=""><h2>Раунд готов</h2><p class="muted">С первого раза верно ${ok} из ${n0}. Выучено ${learned} из ${pool.length}.</p><div class="btns"><a class="btn primary" href="#vk-verb-go" id="vb-more">Ещё 10 глаголов</a><a class="btn" href="#vk-verb-list">Таблица глаголов</a><a class="btn" href="#vk-games">Все игры</a></div></div>`;
      $('#vb-more').onclick = e => { e.preventDefault(); runVerb() }; document.onkeydown = null; scrollTo(0, 0) };
    const show = () => {
      if (location.hash !== '#vk-verb-go') return; if (i >= list.length) return finish();
      const v = list[i], po = shuf(v.po.map((o, k) => [o, k])), fo = shuf(v.fo.map((o, k) => [o, k]));
      const opts = (a, st) => a.map(([o, k], j) => `<button class="opt" data-st="${st}" data-k="${k}" lang="de"><kbd>${j + 1}</kbd>${esc(o)}</button>`).join('');
      $('#app').innerHTML = head() + `<div class="row between tiny muted" style="margin:2px 2px 6px"><span>${Math.min(i + 1, n0)} / ${n0}${i >= n0 ? ' · повтор' : ''}</span><span>верно ${ok}</span></div><div class="bar thin"><i style="width:${Math.round(Math.min(i, n0) / n0 * 100)}%"></i></div>
      <div class="gcard"><div class="gword" lang="de">${esc(v.v)} <button class="vk-say sm" type="button" aria-label="Озвучить" id="vb-say"><img src="img/ui_say.webp" alt=""></button></div><div class="aerr-ru">${esc(v.ru)}</div>
      <div class="vb-step" id="vb-s1"><div class="gp">Präteritum · <span lang="de">gestern er/sie …</span></div><div class="gopts vb-o">${opts(po, 1)}</div></div>
      <div class="vb-step" id="vb-s2" hidden><div class="gp">Perfekt · <span lang="de">er/sie …</span></div><div class="gopts vb-o">${opts(fo, 2)}</div></div><div id="gfb" aria-live="polite"></div></div>
      <div class="actions"><a class="btn side" href="#vk-verb">Выйти</a><button class="btn primary" id="gnext" disabled>Дальше${IC.chev}</button></div>`;
      $('#vb-say').onclick = e => { e.preventDefault(); try { sayWord(v.v) } catch (x) { } };
      let step = 1, good = true;
      const pick = b => {
        const st = +b.dataset.st; if (st !== step) return;
        const k = +b.dataset.k, right = st === 1 ? k === 0 : v.fc.includes(k);
        $$(`.opt[data-st="${st}"]`).forEach(x => { x.classList.add('locked'); const kk = +x.dataset.k; if (st === 1 ? kk === 0 : v.fc.includes(kk)) x.classList.add('right'); else if (x === b) x.classList.add('wrong') });
        if (!right) good = false;
        if (st === 1) { step = 2; $('#vb-s2').hidden = false; return }
        step = 3;
        const q = vbSt(v) || { b: 0 }, first = !miss.has(v.v), t = today();
        if (good) { const early = q.d > t, nb = early ? q.b : Math.min((q.b || 0) + 1, 5); save('iv' + v.v, { b: nb, d: early ? q.d : t + VB_INT[nb] }); if (first) ok++ }
        else { save('iv' + v.v, { b: 0, d: t }); if (first) { miss.add(v.v); list.push(v) } }
        const note = VB_NOTE[v.v] || (v.a === 'hs' ? VB_NOTE.hs : '') || '';
        $('#gfb').innerHTML = `<div class="gfb ${good ? 'ok' : 'no'}"><img src="img/${good ? 'pip_happy' : 'pip_sad'}.webp" alt=""><div><b>${good ? 'Верно!' : 'Запомни:'}</b> <span lang="de">${esc(v.v)} — ${esc(v.p)} — ${esc(vbPerf(v))}</span>${note ? `<div class="e">${note}</div>` : ''}${good ? '' : '<div class="e">Глагол вернётся в конце раунда.</div>'}</div></div>`;
        vbSay(v);
        const n = $('#gnext'); n.disabled = false; n.focus({ preventScroll: true });
        const fb = $('#gfb'); if (fb && fb.getBoundingClientRect().bottom > innerHeight - 90) scrollBy({ top: fb.getBoundingClientRect().bottom - innerHeight + 110, behavior: 'smooth' });
      };
      $$('.vb-o .opt').forEach(b => b.onclick = () => pick(b));
      $('#gnext').onclick = () => { i++; show() };
      document.onkeydown = e => { if (e.target.closest && e.target.closest('input,textarea')) return;
        const d = '1234'.indexOf(e.key); if (d >= 0 && step < 3) { const b = $$(`.opt[data-st="${step}"]`)[d]; if (b) b.click() } else if (e.key === 'Enter' && step === 3) { const nx = $('#gnext'); if (nx) { e.preventDefault(); nx.click() } } };
      scrollTo(0, 0) };
    show();
  }
  async function viewVerbList() {
    let L; try { L = await vbData() } catch (e) { return fail('vk-verb-list') }
    if (location.hash !== '#vk-verb-list') return;
    $('#app').innerHTML = topbar('vk-verb', 'Таблица глаголов') + `<p class="muted" style="margin:2px 0 12px">Нажми на строку, чтобы послушать. Зелёная точка — глагол выучен.</p>` +
      VB_LVS.map(k => `<div class="vk-sec"><h2>${k}</h2></div><div class="vb-tab">${L.filter(v => v.lv === k).map(v => `<button class="vb-r${vbLearned(v) ? ' ok' : ''}" data-v="${esc(v.v)}" type="button"><span class="f" lang="de"><b>${esc(v.v)}</b> · ${esc(v.p)} · ${esc(vbPerf(v))}${v.a === 'hs' ? ' / hat' : ''}</span><span class="r">${esc(v.ru)}</span></button>`).join('')}</div>`).join('') +
      `<div class="btns vb-btns"><a class="btn primary" href="#vk-verb-go">Учить глаголы${IC.chev}</a></div>`;
    $$('.vb-r').forEach(b => b.onclick = () => { const v = L.find(x => x.v === b.dataset.v); if (v) vbSay(v) });
    scrollTo(0, 0);
  }

  /* lesson */
  async function viewLesson(key, tab, at) {
    const L = BYKEY[key]; if (!L) return viewCourse();
    if (OPEN1 && OPEN1 !== key) OPEN1 = null;
    { const lk = lockOf(L); if (lk && OPEN1 !== key) return viewLocked(L, lk) }
    let j = null; if (L.has) { loading('Пип открывает урок…'); try { j = await lesson(key) } catch (e) { return location.hash.startsWith('#vk-' + key) ? fail() : undefined } }
    if (!location.hash.startsWith('#vk-' + key)) return;
    setLastKey(key); if (L.lv === 'GR') LS.set('vkgrlast:' + nkey(NICK), key); YT.key = key; TL.key = null;
    if (tab) TAB = tab; if (!j) TAB = 'notes'; const rj = Date.now() - RSJ < 8000; RSJ = 0; rsMark(); rsTab(TAB); if (OPEN1 === key) { const o = rsRaw(); if (o && !o.op) { o.op = 1; rsSet(o) } }
    const ls = seqOf(L), pos = ls.findIndex(x => x.key === key), prev = ls[pos - 1], next = ls[pos + 1];
    const errN = openErr(key + '.').length, pp = pr('vp' + key), st = at ? Math.max(0, Math.min(at, L.dur - 5)) : (pp && pp.s > 20 && pp.s < L.dur - 30 ? pp.s - 3 : 0);
    YT.cur = st || 0; VP.want = st > 0 ? st : null; VP.wantAt = 0;
    $('#app').innerHTML = topbar('vk-' + homeLv(L), `<span class="muted">${L.lv === 'GR' ? L.glv + ' · грамматика ' + (pos + 1) : L.lv + ' · ' + L.no} / ${ls.length}</span>`, homeBtn() + `<a class="iconbtn" ${prev ? `href="#vk-${prev.key}"` : 'aria-disabled="true"'} aria-label="Предыдущий урок">${IC.prev}</a><a class="iconbtn" ${next ? `href="#vk-${next.key}"` : 'aria-disabled="true"'} aria-label="Следующий урок">${IC.next}</a>`) + `
    <div class="vk-lesson"><div class="vk-vcol"><h2 class="vk-h">${esc(L.title)}</h2>${j && j.goal ? `<p class="muted vk-goal">${esc(j.goal)}</p>` : ''}
    ${videoHtml(L, st, !at && st)}
    <div class="row wrap" style="gap:8px;margin:10px 0 14px"><button class="btn small" id="vkw"></button>${j ? L.tags.map(t => `<a class="chip blue" href="#vk-g-${t}">${esc(IX.tags[t] ? IX.tags[t][1] : t)}</a>`).join('') : ''}${grMore(L)}</div><div id="vktl"></div>
    </div><div class="vk-tcol">${j ? `<div class="tabs vk-tabs" id="vkt" role="tablist">${[['notes', 'Конспект'], ['words', 'Слова'], ['games', 'Игры'], ['test', 'Тест'], ['exam', 'Экзамен']].map(([k, t]) => `<button type="button" role="tab" aria-selected="${TAB === k}" data-t="${k}" class="${TAB === k ? 'on' : ''}">${t}${k === 'games' && errN ? ` <span class="vk-dot">${errN}</span>` : ''}</button>`).join('')}</div><div id="vkc"></div><div id="vkask"></div>`
        : `<div class="empty"><img src="img/pip_normal.webp" alt=""><p>Конспект и упражнения к этому уроку Пип ещё готовит. Пока посмотри видео.</p></div>`}
    ${next ? `<a class="item" href="#vk-${next.key}" style="margin-top:18px"><span class="vk-num${next.no > 99 ? ' l' : ''}" style="background:${LVBG[next.lv]}"><small>урок</small>${next.no}</span><div class="grow"><div class="t">${esc(next.title)}</div><div class="s">Следующий урок</div></div><div class="r">${IC.chev}</div></a>` : ''}</div></div>`;
    wBtn($('#vkw'), key); $('#vkw').onclick = () => { if (watched(key)) save('vw' + key, { done: 0, s: 0, t: 0 }); else save('vw' + key, { done: 1, s: 0, t: 0 }); wBtn($('#vkw'), key) };
    ytListen(); vpInit(L, j); plBar();
    if (!j) { scrollTo(0, 0); return }
    const draw = () => { $$('#vkt button').forEach(b => { b.classList.toggle('on', b.dataset.t === TAB); b.setAttribute('aria-selected', b.dataset.t === TAB) }); const c = $('#vkc'); c.innerHTML = ''; ({ notes: tabNotes, words: tabWords, games: tabGames, test: tabTest, exam: tabExam })[TAB](c, L, j); mkAfter(c) };
    $('#vkt').onclick = e => { const b = e.target.closest('button'); if (!b) return; TAB = b.dataset.t; rsTab(TAB); draw() };
    $('#app').onclick = e => { const a = e.target.closest('[data-seek]'); if (a && a.closest('#app')) { e.preventDefault(); ytSeek(+a.dataset.seek, L) } };
    draw(); topicList($('#vktl'), L, j); askPip($('#vkask'), L, j); scrollTo(0, 0); if (rj && TAB !== 'notes') { const t = $('#vkt'); if (t) scrollTo(0, Math.max(0, t.getBoundingClientRect().top + scrollY - 76)) }
  }
  const seekBtn = t => `<button class="vk-t" type="button" data-seek="${t | 0}" aria-label="Смотреть с ${fmtT(t)}">${SV_PLAY}${fmtT(t)}</button>`;
  function tabNotes(c, L, j) {
    c.innerHTML = `<div class="vk-sum">${esc(j.summary || '')}</div>
    <div class="sheet vk-notes">${(j.notes || []).map(n => `<section><div class="row between" style="align-items:flex-start;gap:8px"><h3>${esc(n.h)}</h3>${seekBtn(n.t)}</div><p>${esc(n.x)}</p>${(n.ex || []).map(e => `<div class="vk-ex"><div class="grow"><div lang="de"><b>${esc(e.de)}</b></div><div class="small muted">${esc(e.ru)}</div></div>${sayBtn(e.de)}</div>`).join('')}</section>`).join('')}
    ${(j.tables || []).filter(t => t.rows && t.rows.length).map(t => `<section><h3>${esc(t.h)}</h3><table class="vk-tbl">${t.rows.map(r => `<tr>${r.map((x, i) => `<td${i ? ' lang="de"' : ''}>${esc(x)}</td>`).join('')}</tr>`).join('')}</table></section>`).join('')}</div>
    <details class="pickl vk-phr"><summary>${IC.chev}Фразы из урока<span class="cnt">${j.sents.length}</span></summary>
    <div class="list">${j.sents.map(s => `<div class="vk-ex card"><div class="grow"><div lang="de"><b>${esc(s.de)}</b></div><div class="small muted">${esc(s.ru)}</div></div>${sayBtn(s.de)}${s.t ? seekBtn(s.t) : ''}</div>`).join('')}</div></details>
    <div class="btns" style="margin-top:16px"><button class="btn primary" data-go="games">К играм${IC.chev}</button><button class="btn" data-go="test">Мини-тест</button></div>`;
    $$('[data-go]', c).forEach(b => b.onclick = () => { TAB = b.dataset.go; $(`#vkt [data-t="${TAB}"]`).click() });
  }
  let WTV = 'cards';
  async function tabWords(c, L, j) {
    const inDict = v => { const k = wNorm(v.de); return W[k] && !W[k].del };
    const n = j.vocab.length, wl = WOF[L.lv];
    c.innerHTML = `<div class="vk-wbar"><div class="tabs" id="vkwv" role="tablist"><button type="button" role="tab" aria-selected="${WTV === 'cards'}" data-v="cards" class="${WTV === 'cards' ? 'on' : ''}">Карточки</button><button type="button" role="tab" aria-selected="${WTV === 'list'}" data-v="list" class="${WTV === 'list' ? 'on' : ''}">Списком</button></div><span class="small muted">${n} ${ru(n, 'слово', 'слова', 'слов')} из урока</span></div><div id="vkwb"></div>`;
    const body = $('#vkwb', c);
    $('#vkwv', c).onclick = e => { const b = e.target.closest('[data-v]'); if (!b || b.dataset.v === WTV) return; WTV = b.dataset.v; tabWords(c, L, j) };
    const add = i => { const v = j.vocab[i]; const k = wordAdd(v.de, (j.sents.find(s => s.de.toLowerCase().includes(wNorm(v.de).split(' ')[0])) || {}).de || ''); if (!k) return; W[k].tr = { base: v.de + (v.f ? ' · ' + v.f : ''), tr: v.ru, hint: 'Из видеоурока ' + kLabel(L.key) }; wSave(); const b = $(`[data-add="${i}"]`, body); if (b) { b.innerHTML = SV_CHK; b.classList.add('on') } };
    if (WTV === 'cards') {
      const exOf = v => j.sents.find(s => s.de.toLowerCase().includes(nw(v.de).split(' ')[0])) || null;
      const items = j.vocab.map((v, i) => { const s = exOf(v); return { i, de: v.de, ru: v.ru, forms: v.f, ex: s ? s.de : '', exru: s ? s.ru : '' } });
      auWarm(items.slice(0, 4).map(w => w.de));
      const rate = (w, r) => { if (r === 'grad') return null; const ok = r === 'ok', id = 'vx' + L.key + '.v' + w.i, prev = P[id] ? Object.assign({}, P[id]) : null; mark(L.key + '.v' + w.i, ok);
        return () => { if (prev) P[id] = Object.assign(prev, { ts: Date.now() }); else P[id] = { done: 0, s: 0, t: 0, ts: Date.now() }; store.set(P); cloudDirty(id) } };
      fcDeck(body, shuf(items), { rate, pool: items, end: (okL, noL, again) => { lesAdd(L.key).catch(() => { });
        const nNo = noL.length;
        const end = mkEl(`<div class="start done"><img src="img/pip_happy.webp" alt=""><h2>${nNo ? 'Слова урока выучены' : 'Все слова урока знаешь'}</h2><p class="muted">${nNo ? 'Трудные слова попадут в «Повтор ошибок», чтобы вернуться к ним позже.' : (wl ? `Дальше все слова уровня ${wl} с повтором по дням.` : 'Слова урока закреплены.')}</p><div class="fc-sum"><div class="ok"><b>${okL.length}</b><span>знал сразу</span></div><div class="no"><b>${nNo}</b><span>трудных выучил</span></div></div>${hardHtml(noL)}<div class="btns"></div></div>`);
        const bs = $('.btns', end), btn = (t, cls, fn) => { const b = mkEl(`<button class="btn ${cls}" type="button">${t}</button>`); b.onclick = fn; bs.append(b); return b };
        if (nNo) { btn('Закрепить трудные', 'primary', again); const d = btn('Трудные в мой словарь', '', () => { noL.forEach(w => add(w.i)); d.textContent = 'Добавлено в словарь'; d.disabled = true }) }
        else btn('Пройти снова', '', () => tabWords(c, L, j));
        if (wl) bs.append(mkEl(`<a class="btn${nNo ? '' : ' primary'}" href="#vk-w-${wl}">Все слова ${wl}: карточки</a>`)); return end } });
      return;
    }
    body.innerHTML = `<p class="small muted" style="margin:0 2px 10px">«+» кладёт слово в «Мой словарь» вместе с переводом.</p>
    <div class="list" id="vkwl">${j.vocab.map((v, i) => `<div class="dw vk-w" data-i="${i}"><div class="grow"><div class="w" lang="de">${esc(v.de)}${v.f ? ` <span class="muted small">· ${esc(v.f)}</span>` : ''}</div><div class="tr">${esc(v.ru)}</div><div class="ex vk-also" data-w="${esc(nw(v.de))}"></div></div>${sayBtn(v.de)}<button class="iconbtn sm vk-add${inDict(v) ? ' on' : ''}" type="button" data-add="${i}" aria-label="В мой словарь">${inDict(v) ? SV_CHK : SV_PLUS}</button></div>`).join('')}</div>
    <div class="btns" style="margin-top:14px"><button class="btn" id="vkall">Все слова в мой словарь</button><a class="btn" href="#vk-${L.key}-g-pairs">Учить в игре «Пары»</a>${WOF[L.lv] ? `<a class="btn" href="#vk-w-${WOF[L.lv]}">Все слова ${WOF[L.lv]}: карточки</a>` : ''}</div>`;
    body.onclick = e => { const b = e.target.closest('[data-add]'); if (b) add(+b.dataset.add) };
    $('#vkall', body).onclick = () => { j.vocab.forEach((_, i) => add(i)); $('#vkall', body).textContent = 'Добавлено в словарь' };
    try { const wm = await wordsLoad(); $$('.vk-also', body).forEach(x => { const o = (wm[x.dataset.w] || []).filter(k => k !== L.key).slice(0, 4); if (o.length) x.innerHTML = 'Ещё в уроках: ' + o.map(k => `<a href="#vk-${k}">${kLabel(k)}</a>`).join(', ') }) } catch (e) { }
  }
  function tabGames(c, L, j) {
    const errs = openErr(L.key + '.');
    c.innerHTML = `${errs.length ? `<a class="item fail" href="#vk-${L.key}-err" style="margin-bottom:12px"><img class="ic" src="img/ui_review.webp" alt=""><div class="grow"><div class="t">Повторить ошибки урока</div><div class="s">${errs.length} ${ru(errs.length, 'ошибка', 'ошибки', 'ошибок')}: исправлена после двух верных ответов подряд</div></div><div class="r"><span class="chip bad">${errs.length}</span></div></a>` : ''}
    <div class="gtiles">${GAMES.filter(g => g.need(j) && !(g.k === 'listen' && L.lv === 'GR' && !GR_AU)).map(g => { const p = gameP(L.key, g.k); return `<a class="gtile" href="#vk-${L.key}-g-${g.k}"><span class="ib" style="background:var(--panel-2)"><img src="img/${g.i}.webp" alt=""></span><div class="n">${g.n}</div><div class="s">${g.s}</div>${p && p.t ? `<div class="c">${stars(p.s, p.t)} <b>${p.s}/${p.t}</b></div>` : ''}</a>` }).join('')}</div>`;
  }
  function tabTest(c, L, j) {
    const q = quizP(L.key);
    c.innerHTML = `<div class="start${q && q.done ? ' done' : ''}"><img src="img/${q && q.done ? 'pip_fire' : 'vk_test'}.webp" alt=""><div class="grow"><b>Мини-тест урока ${kLabel(L.key)}</b><div class="small muted">${loadOf(L.lv).test} вопросов: правило, формы и пропуски. Зачёт от 70 %. Тест сам появится в плеере, когда досмотришь видео.</div>${q && q.t ? `<div class="small" style="margin-top:6px">Лучший результат: <b>${q.s} / ${q.t}</b> ${stars(q.s, q.t)}</div>` : ''}</div><div class="btns"><a class="btn primary" href="#vk-${L.key}-test">${q && q.t ? 'Пройти ещё раз' : 'Начать тест'}</a></div></div>`;
  }
  async function tabExam(c, L, j) {
    const near = SITE_LV[L.lv], ord = SITE_ORD.slice(SITE_ORD.indexOf(near)).concat(SITE_ORD.slice(0, SITE_ORD.indexOf(near)).reverse());
    const tags = L.tags.filter(t => t !== 'wortschatz' && t !== 'redemittel').concat(L.tags.filter(t => t === 'wortschatz' || t === 'redemittel'));
    const exRows = tag => (IX.tagEx[tag] || []).slice().sort((a, b) => ord.indexOf(a[2]) - ord.indexOf(b[2]) || b[4] - a[4] || b[3] - a[3]).slice(0, 5);
    const lx = IX.lessonEx[L.key] || [];
    c.innerHTML = `<p class="small muted" style="margin:0 2px 12px">Задания из экзаменов на сайте, где нужна грамматика и слова этого урока. Решишь задание и вернёшься сюда кнопкой «Назад».</p>
    ${tags.map(t => { const rows = exRows(t), ss = (IX.tagSent[t] || []).slice().sort((a, b) => ord.indexOf(a[3]) - ord.indexOf(b[3])).slice(0, 3); const T = IX.tags[t] || [t, t, []];
      if (!rows.length && !ss.length) return '';
      return `<div class="sec-title">${esc(T[1])} · ${esc(T[0])}</div>${T[2].length ? `<p class="tiny muted" style="margin:-4px 2px 8px">Важно на экзамене: ${T[2].map(esc).join(', ')}</p>` : ''}
      ${ss.length ? `<div class="card vk-real"><div class="tiny muted" style="margin-bottom:6px">Так это выглядит в настоящих заданиях</div>${ss.map(([s, id, slug, lv]) => { const h = exHref(slug, id); return `<div class="vk-rs"><span lang="de">${esc(s)}</span> ${h ? `<a class="tiny" href="${h}">${lv.toUpperCase()} · ${esc(exTitle(id))}</a>` : ''}</div>` }).join('')}</div>` : ''}
      <div class="list" style="margin-top:8px">${rows.map(([id, slug, lv, n, sb]) => exRow(id, slug, lv, sb ? `${n} ${ru(n, 'пропуск', 'пропуска', 'пропусков')} на эту тему` : `${n} ${ru(n, 'пример', 'примера', 'примеров')} в тексте`)).join('')}</div>
      <a class="tiny" href="#vk-g-${t}" style="display:inline-block;margin:8px 2px 0">Вся тема «${esc(T[1])}»: уроки и задания →</a>` }).join('')}
    ${lx.length ? `<div class="sec-title">Задания со словами урока</div><div class="list">${lx.map(([id, slug, lv, ws]) => exRow(id, slug, lv, 'слова: ' + ws.join(', '))).join('')}</div>` : ''}`;
    if (!c.innerHTML.includes('class="item')) c.insertAdjacentHTML('beforeend', '<div class="empty"><img src="img/pip_normal.webp" alt=""><p>Для этого урока подходящих заданий экзамена не нашлось. Попробуй тест и игры.</p></div>');
  }
  function exRow(id, slug, lv, sub) {
    const h = exHref(slug, id); if (!h) return ''; const s = SECS[secIdx(slug)], p = pr(id);
    const chip = p && p.done ? (p.t ? `<span class="chip ${p.s === p.t ? 'ok' : 'bad'}">${p.s}/${p.t}</span>` : `<span class="chip ok vk-gic">${SV_CHK}</span>`) : '';
    return `<a class="item" href="${h}"><img class="ic" src="img/${SICON[s.s] || 'ui_star'}.webp" alt=""><div class="grow"><div class="t">${esc(exTitle(id))}</div><div class="s">${LV[lv] ? LV[lv].code : lv} ${esc(s.exam)} · ${esc(s.name)} · ${esc(sub)}</div></div><div class="r">${chip}</div></a>`;
  }

  /* ---------- quiz runner (тесты, контрольные, повтор ошибок) ---------- */
  /* один и тот же вопрос встречается в разных уроках: в одном тесте он нужен один раз */
  const qKey = q => [q.gap || q.p || '', q.big || '', q.a || ''].join('|').toLowerCase().replace(/\s+/g, ' ');
  const uniqQ = qs => { const seen = new Set(); return qs.filter(q => { const k = qKey(q); if (seen.has(k)) return false; seen.add(k); return true }) };
  function runQuiz({ title, back, qs, pid, pass, intro, onEnd, onPass, doneHref, doneLabel, whereTitle, fin }) {
    document.onkeydown = null; qs = uniqQ(qs);
    if (!qs.length) { $('#app').innerHTML = topbar(back, esc(title)) + '<div class="empty"><img src="img/pip_happy.webp" alt=""><p>Здесь пока нечего повторять.</p></div>'; return }
    let i = 0, ok = 0; const wrong = [];
    const RQ = pid && !qs.some(q => q.on), rq = RQ ? rsQ(pid) : null; if (rq) { qs = rq.qs; i = rq.i; ok = rq.ok; wrong.push(...rq.w.map(n => qs[n]).filter(Boolean)) }
    const keep = () => { if (!RQ) return; const o = rsRaw() || {}; o.h = rsBase(location.hash); o.ts = Date.now(); o.q = { p: pid, h: o.h, t: title, i: i + 1, ok, w: wrong.map(q => qs.indexOf(q)), qs, ts: o.ts }; rsSet(o) };
    const step = () => {
      const q = qs[i];
      $('#app').innerHTML = topbar(back, esc(title), `<span class="gstat" title="Серия верных ответов"><img src="img/ui_streak.webp" alt=""><span>${STREAK}</span></span>`) + `
      <div class="row between tiny muted" style="margin:2px 2px 6px"><span>${i + 1} / ${qs.length}</span><span>верно ${ok}</span></div><div class="bar thin"><i style="width:${pct(i, qs.length)}%"></i></div>
      ${i === 0 && intro ? `<p class="small muted" style="margin:10px 2px 0">${intro}</p>` : ''}
      <div class="gcard" id="vkq"></div>
      <div class="actions"><a class="btn side" href="#${back}">Выйти</a><button class="btn primary" id="vkn" disabled>Дальше${IC.chev}</button></div>`;
      const box = $('#vkq'), nb = $('#vkn');
      const finish = good => { oneOff(nb);
        if (good) ok++; else wrong.push(q); STREAK = good ? STREAK + 1 : 0; $('.gstat span').textContent = STREAK;
        if (q.on) q.on(good); else mark(q.id, good); if (good) goalAdd(); keep(); nb.disabled = false; nb.focus();
      };
      renderQ(box, q, finish); oneBtn(box, nb);
      nb.onclick = () => { if (nb._c) return nb._c.click(); i++; if (i < qs.length) step(); else end() };
      document.onkeydown = e => { if (e.target.matches('input,textarea')) return; if (e.key === 'Enter' && !nb.disabled) { e.preventDefault(); nb.click() } else { const k = '1234'.indexOf(e.key); const b = $$('#vkq .gopts .opt')[k]; if (k >= 0 && b) b.click() } };
    };
    const end = () => {
      document.onkeydown = null;
      const p = ok / qs.length, good = pass == null || p >= pass; if (pid || fin) rsEnd(pid);
      if (pid) saveBest(pid, ok, qs.length, pass);
      if (good && onPass) onPass(); if (fin) fin();
      const lkey = pid && pid.startsWith('vq') && pass != null && good ? pid.slice(2) : null;
      let nextL = null; if (lkey && BYKEY[lkey]) { save('vw' + lkey, { done: 1, s: 0, t: 0 }); lesAdd(lkey).then(n => { const e = $('#app .vk-okline'); if (n && e) e.textContent += ` Завтра повторим ${plWords(n)} из урока.` }).catch(() => { }); const ls_ = seqOf(BYKEY[lkey]); nextL = ls_[ls_.findIndex(x => x.key === lkey) + 1] || null }
      const img = p === 1 ? 'pip_fire' : good ? 'pip_happy' : 'pip_sad';
      SND.play(pass == null ? (p >= .7 ? 'win' : 'lose') : good ? 'win' : 'lose');
      $('#app').innerHTML = topbar(back, esc(title)) + `<div class="start done"><img src="img/${img}.webp" alt=""><h2>${ok} / ${qs.length} · ${pct(ok, qs.length)}%</h2>${stars(ok, qs.length)}
      <p class="muted">${pass == null ? (wrong.length ? 'Ошибки остаются в повторе, пока не ответишь верно два раза подряд.' : 'Без ошибок.') : good ? (p === 1 ? 'Без единой ошибки, зачёт.' : 'Зачёт. Ошибки ниже, их можно повторить.') : `До зачёта нужно ${Math.round(pass * 100)} %. Посмотри объяснения ниже и попробуй ещё раз.`}</p>
      ${lkey ? `<p class="small vk-okline">Урок пройден.${nextL && nextL.lv !== 'GR' ? ` Дальше урок ${nextL.no}.` : ''}</p>` : ''}
      <div class="btns">${nextL ? `<a class="btn go" href="#vk-${nextL.key}">Урок ${nextL.no}${IC.chev}</a>` : ''}${wrong.length ? `<button class="btn primary" id="vkr">Повторить ошибки · ${wrong.length}</button>` : ''}<button class="btn" id="vka">Ещё раз</button>${good && doneHref ? `<a class="btn go" href="#${doneHref}">${doneLabel}${IC.chev}</a>` : `<a class="btn" href="#${back}">Готово</a>`}</div></div>
      ${wrong.length ? `<div class="sec-title">${whereTitle || 'Где это объясняют'}</div><div class="list">${wrong.map(q => whereRow(q)).join('')}</div>` : ''}`;
      const r = $('#vkr'); if (r) r.onclick = () => runQuiz({ title: 'Ошибки: ' + title, back, qs: wrong.map(q => Object.assign({}, q, { opts: q.opts ? shuf(q.opts) : q.opts })), intro: 'Те же вопросы, варианты перемешаны.' });
      $('#vka').onclick = () => onEnd ? onEnd() : route(location.hash.slice(1));
      scrollTo(0, 0);
    };
    if (i < qs.length) step(); else end(); scrollTo(0, 0);
  }
  function whereRow(q) {
    const L = BYKEY[q.key]; if (!L) return '';
    const t = q.t != null ? q.t : null; const ans = q.kind === 'build' || q.kind === 'fix' ? q.a : (q.gap ? q.gap.replace('___', q.a) : q.big ? q.big.replace(/[.!?]$/, '') + ': ' + q.a : q.a);
    return `<a class="item" data-vko="${L.key}" href="#vk-${L.key}${t ? '@' + t : ''}"><img class="vk-lvi" src="img/lc_${L.lv.toLowerCase()}.webp" alt="${L.lv}"><div class="grow"><div class="t" lang="de">${esc(ans)}</div><div class="s">Урок ${kLabel(L.key)} · ${esc(L.title)}${t ? (L.lv === 'GR' ? ' · пересмотреть объяснение с ' : ' · смотреть с ') + fmtT(t) : ''}</div></div><div class="r">${IC.chev}</div></a>`;
  }
  function renderQ(box, q, done) {
    if (q.kind === 'build') return renderBuild(box, q, done);
    if (q.kind === 'fix') return renderFix(box, q, done);
    const gapHtml = q.gap ? `<div class="vk-gap" lang="de">${esc(q.gap).replace('___', '<span class="vk-blank">…</span>')}</div>${q.sub ? `<div class="gp">${esc(q.sub)}</div>` : ''}` : '';
    const long = q.opts.some(o => o.length > 22);
    box.innerHTML = `${q.big ? `<div class="gword${q.big.length > 18 ? ' sm' : ''}"${q.say ? ' lang="de"' : ''}>${esc(q.big)}</div>${q.say ? `<div style="text-align:center">${sayBtn(q.say, ' Послушать')}</div>` : ''}` : ''}${gapHtml}
      ${q.p ? `<div class="gp${q.gap ? '' : ' vk-qp'}">${esc(q.p)}</div>` : ''}
      <div class="gopts${long ? ' long' : q.opts.some(o => o.length > 7) ? ' vk-two' : q.opts.length <= 4 ? ' row' : ''}">${q.opts.map((o, oi) => `<button class="opt" data-oi="${oi}"${q.de ? ' lang="de"' : ''}>${esc(o)}</button>`).join('')}</div><div class="vkfb" aria-live="polite"></div>`;
    let ans = false;
    $$('.gopts .opt', box).forEach(b => b.onclick = () => {
      if (ans) return; ans = true; const v = q.opts[+b.dataset.oi], ok = v === q.a;
      $$('.gopts .opt', box).forEach((x, j) => { x.classList.add('locked'); if (q.opts[j] === q.a) x.classList.add('right'); else if (x === b) x.classList.add('wrong') });
      if (q.gap) $('.vk-blank', box).textContent = q.a;
      feedback(box, ok, ok ? '' : `Правильно: <b${q.de ? ' lang="de"' : ''}>${esc(q.a)}</b>`, q.why);
      if (q.de && q.gap) sayWord(q.gap.replace('___', q.a));
      done(ok);
    });
  }
  function feedback(box, ok, extra, why) {
    const pip = ok ? (STREAK >= 4 ? 'pip_fire' : 'pip_happy') : 'pip_sad';
    $('.vkfb', box).innerHTML = `<div class="gfb ${ok ? 'ok' : 'no'}"><img src="img/${pip}.webp" alt=""><div><b>${ok ? (STREAK >= 4 ? `Серия ${STREAK + 1}!` : 'Верно.') : 'Не совсем.'}</b> ${extra || ''}${why ? `<div class="e">${esc(why)}</div>` : ''}</div></div>`;
  }
  /* собери предложение: плитки → строка */
  function tokens(s) { return s.replace(/\s+/g, ' ').trim().split(' ') }
  function renderBuild(box, q, done) {
    const tk = tokens(q.a).map(w => w.replace(/[.,!?;:…]+$/, '') || w), order = shuf(tk.map((w, i) => i)); if (order.every((x, i) => x === i) && tk.length > 1) order.reverse();
    const line = [];
    box.innerHTML = `<div class="gp">Собери по-немецки:</div><div class="vk-ru">${esc(q.p)}</div><div class="vk-line" id="vkl" aria-live="polite"></div><div class="vk-pool" id="vkp"></div><div class="btns"><button class="btn" id="vkchk" disabled>Проверить</button></div><div class="vkfb" aria-live="polite"></div>`;
    const pool = $('#vkp', box), ln = $('#vkl', box);
    const paint = () => {
      ln.innerHTML = line.length ? line.map((i, p) => `<button class="vk-tile" data-p="${p}" lang="de">${esc(tk[i])}</button>`).join('') : '<span class="tiny muted">нажимай на слова по порядку</span>';
      pool.innerHTML = order.map(i => `<button class="vk-tile${line.includes(i) ? ' used' : ''}" data-i="${i}" lang="de"${line.includes(i) ? ' disabled' : ''}>${esc(tk[i])}</button>`).join('');
      $('#vkchk', box).disabled = line.length !== tk.length;
    };
    let fin = false;
    pool.onclick = e => { const b = e.target.closest('[data-i]'); if (!b || fin) return; line.push(+b.dataset.i); paint() };
    ln.onclick = e => { const b = e.target.closest('[data-p]'); if (!b || fin) return; line.splice(+b.dataset.p, 1); paint() };
    $('#vkchk', box).onclick = () => {
      if (fin) return; fin = true; const got = line.map(i => tk[i]).join(' '), ok = got === q.a.replace(/\s+/g, ' ').trim() || dnorm(got) === dnorm(q.a);
      ln.classList.add(ok ? 'ok' : 'no'); $('#vkchk', box).remove(); pool.innerHTML = '';
      feedback(box, ok, ok ? '' : `Правильно: <b lang="de">${esc(q.a)}</b>`); sayWord(q.a); done(ok);
    };
    paint();
  }

  /* ---------- tests ---------- */
  async function runLessonTest(key) {
    const L = BYKEY[key]; if (!L || !L.has) return viewLesson(key);
    let j; try { j = await lesson(key) } catch (e) { return fail('vk-' + key + '-test') }
    const lvd = await lvLoad(L.lv);
    const nT = loadOf(L.lv).test, nF = j.fix && j.fix.length ? 2 : 0, nQ = Math.ceil((nT - nF) * .6), items = [...pick((j.fix || []).map((_, i) => 'f' + i), nF), ...pick(j.quiz.map((_, i) => 'q' + i), nQ), ...pick(j.gaps.map((_, i) => 'g' + i), nT - nF - nQ)];
    const qs = shuf(items).map(it => itemQ(key, j, it, lvd)).filter(Boolean);
    if (location.hash !== '#vk-' + key + '-test') return; runQuiz({ title: 'Тест · урок ' + kLabel(key), back: 'vk-' + key + '~test', qs, pid: 'vq' + key, pass: PASS, onEnd: () => runLessonTest(key) });
  }
  async function poolFor(keys, n, kinds) {
    const out = [];
    for (const k of keys) { const L = BYKEY[k]; if (!L || !L.has) continue; const lvd = await lvLoad(L.lv); const j = lvd[k]; if (!j) continue; lessonItems(j, kinds).forEach(it => out.push([k, it])) }
    return out;
  }
  async function runBlock(lv, b) {
    loading('Пип собирает контрольную…'); const h0 = location.hash;
    const GB = lv === 'GR' ? ['грамматика ' + b, grOf(b).map(L => L.key)] : null;
    const ls = GB ? GB[1].filter(k => BYKEY[k] && BYKEY[k].has) : lessonsOf(lv).slice((b - 1) * BLOCK, b * BLOCK).map(L => L.key);
    let pool; try { pool = await poolFor(ls, 15, lv === 'GR' ? 'qgfs' : 'qgvs') } catch (e) { return fail(h0.slice(1)) }
    const lvd = await lvLoad(lv);
    const by = {}; pool.forEach(([k, it]) => (by[k] || (by[k] = [])).push(it));
    const keys = Object.keys(by); const per = Math.ceil(15 / Math.max(1, keys.length)); let sel = [];
    keys.forEach(k => { const its = by[k]; const mix = [...pick(its.filter(x => x[0] === 'q' || x[0] === 'g' || x[0] === 'f'), Math.ceil(per * .6)), ...pick(its.filter(x => x[0] === 'v' || x[0] === 's'), per)]; sel.push(...mix.slice(0, per).map(it => [k, it])) });
    sel = shuf(sel).slice(0, 15);
    if (location.hash !== h0) return; runQuiz({ title: GB ? 'Контрольная · ' + GB[0] : `Контрольная · ${lv} блок ${b}`, back: 'vk-' + (GB ? b : lv), qs: sel.map(([k, it]) => itemQ(k, lvd[k], it, lvd)).filter(Boolean), pid: 'vb' + lv + '_' + b, pass: PASS, intro: GB ? `Вопросы по грамматике уровня ${b}: правила, пропуски, «найди ошибку» и сборка предложений.` : `Вопросы по урокам ${ls.length ? BYKEY[ls[0]].no + '–' + BYKEY[ls[ls.length - 1]].no : (b - 1) * BLOCK + 1 + '–' + b * BLOCK}: тест, пропуски, слова и сборка предложений.`, onEnd: () => runBlock(lv, b) });
  }
  async function runFinal(lv) {
    loading('Пип собирает итоговый тест…'); const h0 = location.hash;
    let lvd; try { lvd = await lvLoad(lv) } catch (e) { return fail(h0.slice(1)) }
    const err = openErr(lv + '_').map(([id]) => { const d = id.indexOf('.'); return [id.slice(0, d), id.slice(d + 1)] }).filter(([k]) => lvd[k]);
    const pool = await poolFor(Object.keys(lvd), 0, lv === 'GR' ? 'qgfs' : 'qgs');
    const sel = [...pick(err, 10)]; const have = new Set(sel.map(x => x.join('.')));
    for (const x of shuf(pool)) { if (sel.length >= 30) break; if (!have.has(x.join('.'))) { sel.push(x); have.add(x.join('.')) } }
    if (location.hash !== h0) return; runQuiz({ title: `Итоговый тест · ${lvName(lv)}`, back: 'vk-' + lv, qs: shuf(sel).map(([k, it]) => itemQ(k, lvd[k], it, lvd)).filter(Boolean), pid: 'vf' + lv, pass: PASS_FINAL, intro: 'Вопросы по всему уровню. Сначала то, где ты ошибался.', onEnd: () => runFinal(lv) });
  }
  async function viewErrors(key) {
    const h0 = location.hash, errs = openErr(key ? key + '.' : '');
    const qs = [];
    for (const [id] of errs.slice(0, 20)) { const d = id.indexOf('.'), k = id.slice(0, d), it = id.slice(d + 1); const L = BYKEY[k]; if (!L || !L.has) continue; try { const lvd = await lvLoad(L.lv); const j = lvd[k]; const q = j && itemQ(k, j, it, lvd); if (q) qs.push(q) } catch (e) { } }
    if (location.hash !== h0) return;
    if (!qs.length) { $('#app').innerHTML = topbar(key ? 'vk-' + key + '~games' : 'vk', 'Повтор ошибок') + `<div class="empty"><img src="img/pip_fire.webp" alt=""><p>Ошибок для повтора нет.</p></div>`; scrollTo(0, 0); return }
    runQuiz({ title: key ? 'Ошибки · урок ' + kLabel(key) : 'Повтор ошибок', back: key ? 'vk-' + key + '~games' : 'vk', qs: shuf(qs), intro: `Ошибка уходит из списка после двух верных ответов подряд. Сейчас в повторе: ${errs.length}.`, onEnd: () => viewErrors(key) });
  }

  /* ---------- games ---------- */
  async function runGame(key, gk) {
    const L = BYKEY[key], G = GAMES.find(g => g.k === gk); if (!L || !L.has || !G) return viewLesson(key);
    let j, lvd; try { lvd = await lvLoad(L.lv); j = lvd[key] } catch (e) { return fail('vk-' + key + '-g-' + gk) }
    if (location.hash !== '#vk-' + key + '-g-' + gk) return; if (!j || !G.need(j)) return viewLesson(key, 'games');
    document.onkeydown = null;
    const back = 'vk-' + key + '~games';
    $('#app').innerHTML = topbar(back, esc(G.n), `<span class="gstat" title="Серия верных ответов"><img src="img/ui_streak.webp" alt=""><span>${STREAK}</span></span>`) + `<p class="tiny muted" style="margin:0 2px 8px">Урок ${kLabel(key)} · ${esc(L.title)}</p><div id="vkg"></div>`;
    const box = $('#vkg');
    const end = (s, t, note) => {
      document.onkeydown = null; saveBest('vg' + key + '.' + gk, s, t);
      const p = s / t, img = p === 1 ? 'pip_fire' : p >= .6 ? 'pip_happy' : 'pip_sad';
      const others = GAMES.filter(g => g.k !== gk && g.need(j) && !(gameP(key, g.k) && gameP(key, g.k).t));
      const nx = others[0];
      box.innerHTML = `<div class="start done"><img src="img/${img}.webp" alt=""><h2>${s} / ${t}</h2>${stars(s, t)}<p class="muted">${note || (p === 1 ? 'Ни одной ошибки.' : 'Ошибки попали в повтор.')}</p>
      <div class="btns">${nx ? `<a class="btn primary" href="#vk-${key}-g-${nx.k}">Дальше: ${nx.n}</a>` : `<a class="btn primary" href="#vk-${key}-test">Мини-тест урока</a>`}<button class="btn" id="vkag">Ещё раз</button><a class="btn" href="#${back}">Все игры</a></div></div>`;
      $('#vkag').onclick = () => runGame(key, gk); scrollTo(0, 0);
    };
    const tick = ok => { STREAK = ok ? STREAK + 1 : 0; const g = $('.gstat span'); if (g) g.textContent = STREAK };
    ({ pairs: gPairs, build: gBuild, listen: gListen, speed: gSpeed, gaps: gGaps, write: gWrite, fix: gFix })[gk](box, key, j, lvd, end, tick);
    scrollTo(0, 0);
  }
  /* Пары: до 2 раундов по 6 */
  function gPairs(box, key, j, lvd, end, tick) {
    const all = shuf(j.vocab.map((v, i) => [v, i])); const rounds = [all.slice(0, 6), all.slice(6, 12)].filter(r => r.length >= 4);
    let r = 0, s = 0, t = 0;
    const round = () => {
      const R = rounds[r], left = shuf(R), right = shuf(R); let selL = null, selR = null, left_n = R.length; const missed = new Set(); const t0 = Date.now();
      box.innerHTML = `<div class="row between tiny muted" style="margin:0 2px 8px"><span>Раунд ${r + 1} из ${rounds.length}</span><span>Соедини слово и перевод</span></div><div class="vk-pairs"><div>${left.map(([v, i]) => `<button class="vk-pc" data-i="${i}" data-side="l" lang="de">${esc(v.de)}</button>`).join('')}</div><div>${right.map(([v, i]) => `<button class="vk-pc" data-i="${i}" data-side="r">${esc(v.ru)}</button>`).join('')}</div></div>`;
      const tryMatch = () => {
        if (selL == null || selR == null) return; const bl = $(`.vk-pc[data-side="l"][data-i="${selL}"]`, box), br = $(`.vk-pc[data-side="r"][data-i="${selR}"]`, box);
        if (selL === selR) { bl.classList.add('done'); br.classList.add('done'); bl.disabled = br.disabled = true; tick(true); if (!missed.has(selL)) { s++; mark(key + '.v' + selL, true) } t++; left_n--; if (!left_n) { r++; setTimeout(() => r < rounds.length ? round() : end(s, t, `Время раунда: ${Math.round((Date.now() - t0) / 1000)} с.`), 450) } }
        else { [bl, br].forEach(b => { b.classList.add('bad'); setTimeout(() => b.classList.remove('bad', 'sel'), 450) }); missed.add(selL); missed.add(selR); mark(key + '.v' + selL, false); tick(false) }
        bl.classList.remove('sel'); br.classList.remove('sel'); selL = selR = null;
      };
      box.onclick = e => { const b = e.target.closest('.vk-pc'); if (!b || b.disabled) return; const i = +b.dataset.i; if (b.dataset.side === 'l') { $$('.vk-pc[data-side="l"]', box).forEach(x => x.classList.remove('sel')); selL = i; sayWord(j.vocab[i].de) } else { $$('.vk-pc[data-side="r"]', box).forEach(x => x.classList.remove('sel')); selR = i } b.classList.add('sel'); tryMatch() };
    };
    round();
  }
  /* последовательность вопросов внутри игры */
  /* 22.12: в заданиях со своей проверкой (написать слово, собрать предложение) кнопка одна: сначала «Проверить», после ответа «Дальше» */
  const oneBtn = (box, nb) => { const c = $('#vkok,#vkchk', box); if (!c) return; nb._t = nb.innerHTML; nb._c = c; c.style.display = 'none'; nb.innerHTML = 'Проверить';
    const up = () => { if (nb._c) nb.disabled = c.disabled }; up(); new MutationObserver(up).observe(c, { attributes: true, attributeFilter: ['disabled'] }) };
  const oneOff = nb => { if (nb._c) { nb.innerHTML = nb._t; nb._c = null } };
  function seq(box, qs, end, tick, note) {
    let i = 0, s = 0;
    const step = () => {
      box.innerHTML = `<div class="row between tiny muted" style="margin:0 2px 6px"><span>${i + 1} / ${qs.length}</span><span>верно ${s}</span></div><div class="bar thin"><i style="width:${pct(i, qs.length)}%"></i></div><div class="gcard" id="vkq"></div><div class="actions"><button class="btn primary" id="vkn" disabled>Дальше${IC.chev}</button></div>`;
      const q = qs[i], nb = $('#vkn', box);
      const fin = ok => { oneOff(nb); if (ok === null) { nb.disabled = false; nb.click(); return } if (ok) s++; tick(ok); mark(q.id, ok); nb.disabled = false; nb.focus() };
      (q.render || renderQ)($('#vkq', box), q, fin); oneBtn($('#vkq', box), nb);
      nb.onclick = () => { if (nb._c) return nb._c.click(); i++; i < qs.length ? step() : end(s, qs.length, note) };
      document.onkeydown = e => { if (e.target.matches('input,textarea')) return; if (e.key === 'Enter' && !nb.disabled) { e.preventDefault(); nb.click() } else { const k = '1234'.indexOf(e.key); const b = $$('#vkq .gopts .opt', box)[k]; if (k >= 0 && b) b.click() } };
    };
    step();
  }
  function gBuild(box, key, j, lvd, end, tick) {
    const its = pick(j.sents.map((s, i) => [s, i]).filter(([s]) => { const n = s.de.split(/\s+/).length; return n >= 3 && n <= 10 }), 6);
    seq(box, its.map(([, i]) => itemQ(key, j, 's' + i, lvd)), end, tick);
  }
  function gFix(box, key, j, lvd, end, tick) { seq(box, shuf((j.fix || []).map((_, i) => itemQ(key, j, 'f' + i, lvd))).filter(Boolean), end, tick) }
  /* «Найди ошибку»: слова предложения — кнопки; ошибка = слова, которых нет в исправленном варианте (по общей подпоследовательности) */
  function fixDiff(s, a) {
    const cl = w => w.replace(/[.,!?;:…„“"«»]+/g, ''), A = tokens(s), B = tokens(a), x = A.map(cl), y = B.map(cl);
    const m = x.length, n = y.length, D = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = m - 1; i >= 0; i--) for (let k = n - 1; k >= 0; k--) D[i][k] = x[i] === y[k] ? D[i + 1][k + 1] + 1 : Math.max(D[i + 1][k], D[i][k + 1]);
    const badA = new Set(), badB = new Set(); let i = 0, k = 0, gap = [];
    while (i < m || k < n) { if (i < m && k < n && x[i] === y[k]) { i++; k++ } else if (k >= n || (i < m && D[i + 1][k] >= D[i][k + 1])) badA.add(i++); else { gap.push(i); badB.add(k++) } }
    if (!badA.size) gap.forEach(g => { if (g > 0) badA.add(g - 1); if (g < m) badA.add(g) });   /* слово пропущено: верно — соседние */
    return { A, B, badA, badB };
  }
  function renderFix(box, q, done) {
    const { A, B, badA, badB } = fixDiff(q.s, q.a);
    box.innerHTML = `<div class="gp">Найди ошибку и нажми на неё</div><div class="vk-fx" lang="de">${A.map((w, i) => `<button class="vk-tile" type="button" data-i="${i}">${esc(w)}</button>`).join('')}</div><div class="vkfb" aria-live="polite"></div>`;
    let fin = false;
    $('.vk-fx', box).onclick = e => { const b = e.target.closest('[data-i]'); if (!b || fin) return; fin = true; const ok = badA.has(+b.dataset.i);
      $$('.vk-fx .vk-tile', box).forEach((x, i) => { x.disabled = true; if (badA.has(i)) x.classList.add('vk-fxbad'); if (x === b) x.classList.add(ok ? 'vk-fxhit' : 'vk-fxmiss') });
      feedback(box, ok, `Правильно: <span lang="de">${B.map((w, i) => badB.has(i) ? `<b class="vk-fxok">${esc(w)}</b>` : esc(w)).join(' ')}</span>`, q.why);
      done(ok) };
  }
  function gGaps(box, key, j, lvd, end, tick) { seq(box, shuf(j.gaps.map((_, i) => itemQ(key, j, 'g' + i, lvd))), end, tick) }
  function gListen(box, key, j, lvd, end, tick) {
    const its = pick(j.sents.map((s, i) => [s, i]), 6), pool = [...j.sents, ...Object.values(lvd).flatMap(x => x.sents || [])];
    const qs = its.map(([s, i]) => {
      const n = s.de.length, ws = new Set(s.de.toLowerCase().match(/[a-zäöüß]+/g) || []), sim = x => (x.de.toLowerCase().match(/[a-zäöüß]+/g) || []).filter(w => ws.has(w)).length;
      const others = [...new Set(pool.filter(x => x.de !== s.de && Math.abs(x.de.length - n) < Math.max(12, n * .5)).map(x => x.de))].map(d => [sim({ de: d }) + Math.random() * .9, d]).sort((a, b) => b[0] - a[0]).slice(0, 2).map(x => x[1]);
      while (others.length < 2) { const x = pool[Math.random() * pool.length | 0]; if (x.de !== s.de && !others.includes(x.de)) others.push(x.de) }
      return { id: key + '.s' + i, key, kind: 'mc', opts: shuf([s.de, ...others]), a: s.de, de: 1, why: s.ru, render: renderListen };
    });
    seq(box, qs, end, tick);
  }
  function renderListen(box, q, done) {
    const say = rate => sayWord(q.a, rate);
    box.innerHTML = `<div class="gp">Послушай и выбери, что прозвучало</div><div class="row" style="justify-content:center;gap:10px"><button class="btn primary vk-lbtn" id="vks1"><img src="img/ui_say.webp" alt=""> Слушать</button><button class="btn" id="vks2">Медленно</button></div>
      <div class="gopts long">${q.opts.map((o, oi) => `<button class="opt" data-oi="${oi}" lang="de">${esc(o)}</button>`).join('')}</div><div class="vkfb" aria-live="polite"></div>`;
    $('#vks1', box).onclick = () => say(.9); $('#vks2', box).onclick = () => say(.62); setTimeout(() => say(.9), 250);
    let ans = false;
    $$('.gopts .opt', box).forEach(b => b.onclick = () => { if (ans) return; ans = true; const ok = q.opts[+b.dataset.oi] === q.a; $$('.gopts .opt', box).forEach((x, k) => { x.classList.add('locked'); if (q.opts[k] === q.a) x.classList.add('right'); else if (x === b) x.classList.add('wrong') }); feedback(box, ok, '', q.why); done(ok) });
  }
  function gSpeed(box, key, j, lvd, end, tick) {
    const V = j.vocab.map((v, i) => [v, i]), others = [...j.vocab, ...Object.values(lvd).flatMap(x => x.vocab || [])];
    let left = 60, s = 0, n = 0, cur = null, timer = 0, best = gameP(key, 'speed');
    const next = () => { if (!$('#vkw1', box)) return; const [v, i] = V[Math.random() * V.length | 0]; const truth = Math.random() < .5; let ruw = v.ru; if (!truth) { const o = decoys(v, j.vocab, others, 3, 'ru'); ruw = o[Math.random() * o.length | 0] || v.ru; if (ruw === v.ru) cur = null } cur = { v, i, truth: ruw === v.ru ? true : truth, ruw }; $('#vkw1', box).textContent = v.de; $('#vkw2', box).textContent = ruw; $('#vkw1', box).parentElement.classList.remove('ok', 'no') };
    box.innerHTML = `<div class="gcard vk-speed"><div class="row between"><span class="vk-timer" id="vkt1">60</span><span class="tiny muted">${best && best.t ? 'рекорд ' + best.s : 'отвечай быстро'}</span><span class="vk-score" id="vksc">0</span></div><div class="vk-pair"><div class="gword" id="vkw1" lang="de">…</div><div class="vk-eq">=</div><div class="gword sm" id="vkw2">…</div></div><div class="btns"><button class="btn vk-no" id="vkno">${SV_X}Неверно <kbd>←</kbd></button><button class="btn go" id="vkyes">${SV_CHK}Верно <kbd>→</kbd></button></div></div><p class="tiny muted" style="text-align:center;margin-top:10px">Ошибки попадают в повтор. Время пошло сразу.</p>`;
    const answer = yes => { if (!cur || left <= 0) return; const ok = yes === cur.truth; n++; if (ok) s++; tick(ok); mark(key + '.v' + cur.i, ok); $('#vksc', box).textContent = s; const pe = $('#vkw1', box).parentElement; pe.classList.add(ok ? 'ok' : 'no'); cur = null; setTimeout(next, ok ? 120 : 650) };
    $('#vkyes', box).onclick = () => answer(true); $('#vkno', box).onclick = () => answer(false);
    document.onkeydown = e => { if (e.key === 'ArrowRight') answer(true); else if (e.key === 'ArrowLeft') answer(false) };
    next();
    timer = setInterval(() => { left--; const t = $('#vkt1', box); if (!t) { clearInterval(timer); return } t.textContent = left; t.classList.toggle('low', left <= 10); if (left <= 0) { clearInterval(timer); end(s, Math.max(n, 1), `За 60 секунд: ${s} верных из ${n}.`) } }, 1000);
    addEventListener('hashchange', () => clearInterval(timer), { once: true });
  }
  function gWrite(box, key, j, lvd, end, tick) {
    const its = pick(j.vocab.map((v, i) => [v, i]), 6);
    seq(box, its.map(([v, i]) => ({ id: key + '.v' + i, key, v, render: renderWrite })), end, tick);
  }
  function renderWrite(box, q, done) {
    const v = q.v, base = v.de.replace(/\s*\(.*?\)/g, '').trim(), m = base.match(/^(der|die|das)\s+(.+)$/i);
    box.innerHTML = `<div class="gp">Напиши по-немецки${m ? ' с артиклем' : ''}</div><div class="gword sm">${esc(v.ru)}</div><div class="picks"><input id="vki" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Слово по-немецки" placeholder="${m ? 'der / die / das + слово' : 'слово'}" lang="de"><div class="vk-uml">${['ä', 'ö', 'ü', 'ß'].map(c => `<button type="button" class="btn small" data-c="${c}">${c}</button>`).join('')}</div><button class="btn primary" id="vkok">Проверить</button><button class="vk-prskip" id="vkskp" type="button">Пропустить</button></div><div class="vkfb" aria-live="polite"></div>`;
    const inp = $('#vki', box); setTimeout(() => inp.focus(), 50);
    $('.vk-uml', box).onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; const p = inp.selectionStart; inp.value = inp.value.slice(0, p) + b.dataset.c + inp.value.slice(inp.selectionEnd); inp.focus(); inp.setSelectionRange(p + 1, p + 1) };
    let fin = false;
    const check = () => {
      if (fin) return; if (!inp.value.trim()) { inp.focus(); return } fin = true; inp.disabled = true;
      const got = dnorm(inp.value), want = dnorm(base), noArt = m ? dnorm(m[2]) : null, gotWord = got.replace(/^(der|die|das)\s+/, '');
      let ok = false, extra = '';
      if (got === want) ok = true;
      else if (m && gotWord === noArt && got !== want) { ok = !/^(der|die|das)\s/.test(got); extra = ok ? `Не забудь артикль: <b lang="de">${esc(base)}</b>` : `Артикль другой: <b lang="de">${esc(base)}</b>`; if (!ok) ok = false }
      else if (lev(got, want) === 1 || (noArt && lev(gotWord, noArt) === 1 && got.startsWith(want.split(' ')[0]))) { ok = true; extra = `Почти: правильно <b lang="de">${esc(base)}</b>` }
      else extra = `Правильно: <b lang="de">${esc(base)}</b>`;
      if (m && ok && !/^(der|die|das)\s/.test(got)) { ok = false; extra = `Нужен артикль: <b lang="de">${esc(base)}</b>` }
      feedback(box, ok, extra, v.f ? 'Форма: ' + v.f : ''); sayWord(base); $('#vkok', box).remove(); $('#vkskp', box).remove(); done(ok);
    };
    $('#vkok', box).onclick = check; $('#vkskp', box).onclick = () => { if (!fin) { fin = true; done(null) } }; inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); check() } };
  }

  /* ---------- grammar topics ---------- */
  function viewTags() {
    const rows = Object.entries(IX.tags).map(([t, T]) => [t, T, (BYTAG[t] || []).filter(([L]) => L.has), (IX.tagEx[t] || []).length]).filter(r => r[2].length || r[3]);
    rows.sort((a, b) => b[2].length - a[2].length);
    $('#app').innerHTML = topbar('vk', 'Темы грамматики') + `<p class="small muted" style="margin:0 2px 12px">Тема связывает уроки, где её объясняют, и задания экзамена, где она нужна.</p>
    <div class="search" style="margin-bottom:12px">${SRCH}<input id="vkq" type="search" placeholder="Например: Perfekt, Passiv, Dativ" aria-label="Поиск темы" autocomplete="off"></div><div class="list" id="vktl"></div>`;
    const draw = () => { const v = ($('#vkq').value || '').trim().toLowerCase(); $('#vktl').innerHTML = rows.filter(([t, T]) => !v || (T[0] + ' ' + T[1]).toLowerCase().includes(v)).map(([t, T, ls, ne]) => { const d = ls.filter(([L]) => passed(L.key)).length; return `<a class="item" href="#vk-g-${t}"><div class="grow"><div class="t">${esc(T[1])}</div><div class="s">${esc(T[0])}</div></div><div class="r"><span class="chip">${ls.length} ${ru(ls.length, 'урок', 'урока', 'уроков')}</span>${ne ? `<span class="chip blue">${ne} в экзамене</span>` : ''}${d ? `<span class="chip ok vk-gic">${SV_CHK}${d}</span>` : ''}</div></a>` }).join('') || '<p class="muted small">Ничего не нашлось.</p>' };
    $('#vkq').oninput = draw; draw(); scrollTo(0, 0);
  }
  function viewTag(t) {
    const T = IX.tags[t]; if (!T) return viewTags();
    const ls = (BYTAG[t] || []).filter(([L]) => L.has).sort((a, b) => a[1] - b[1] || LVS.indexOf(a[0].lv) - LVS.indexOf(b[0].lv) || a[0].no - b[0].no);
    const byLv = {}; ls.forEach(([L, i]) => (byLv[L.lv] || (byLv[L.lv] = [])).push([L, i]));
    const ex = IX.tagEx[t] || [], sb = ex.filter(x => x[4]), tx = ex.filter(x => !x[4]), ss = IX.tagSent[t] || [];
    const exList = arr => { const g = {}; arr.forEach(x => (g[x[2]] || (g[x[2]] = [])).push(x)); return SITE_ORD.filter(l => g[l]).map(l => `<div class="tiny muted" style="margin:10px 2px 6px;font-weight:800">${LV[l].code}</div><div class="list">${g[l].slice(0, 6).map(([id, slug, lv, n, isSb]) => exRow(id, slug, lv, isSb ? `${n} ${ru(n, 'пропуск', 'пропуска', 'пропусков')} на эту тему` : `${n} ${ru(n, 'пример', 'примера', 'примеров')} в тексте`)).join('')}</div>`).join('') };
    const gr = ls.filter(([L]) => L.lv === 'GR');
    $('#app').innerHTML = topbar('vk-g', esc(T[1])) + `<h2 class="vk-h">${esc(T[1])}</h2><p class="muted" style="margin:4px 2px 8px">${esc(T[0])}</p>
    ${T[2].length ? `<div class="row wrap" style="gap:6px;margin-bottom:6px">${T[2].map(p => `<span class="chip gold">${esc(p)}</span>`).join('')}</div>` : ''}
    ${gr.length ? `<div class="sec-title">Объясняет Yehor · грамматика</div><div class="list" id="vkgrl">${gr.map(([L]) => lessonRow(L)).join('')}</div>` : ''}
    <div class="sec-title">${gr.length ? 'Ещё в видеокурсе' : 'Где объясняют'}</div>${ls.length ? LVS.filter(l => byLv[l]).map(l => `<div class="tiny muted" style="margin:10px 2px 6px;font-weight:800">${l} · ${LVN[l]}</div><div class="list">${byLv[l].map(([L, i]) => lessonRow(L).replace('<div class="r">', i ? '<div class="r"><span class="chip">попутно</span>' : '<div class="r">')).join('')}</div>`).join('') : '<p class="small muted">Уроков на эту тему пока нет: часть расшифровок ещё готовится.</p>'}
    ${ss.length ? `<div class="sec-title">В настоящих заданиях</div><div class="card vk-real">${ss.map(([s, id, slug, lv]) => { const h = exHref(slug, id); return `<div class="vk-rs"><span lang="de">${esc(s)}</span> ${h ? `<a class="tiny" href="${h}">${lv.toUpperCase()} · ${esc(exTitle(id))}</a>` : ''}</div>` }).join('')}</div>` : ''}
    ${sb.length ? `<div class="sec-title">Sprachbausteine на эту тему</div>${exList(sb)}` : ''}
    ${tx.length ? `<div class="sec-title">Тексты экзамена с этой конструкцией</div>${exList(tx)}` : ''}`;
    if (gr.length) lvLoad('GR').then(d => gr.forEach(([L]) => { const a = $(`#vkgrl a[href="#vk-${L.key}"]`), f = d[L.key] && fragOf(L, d[L.key], t); if (!a || !f || !f.exact) return; a.setAttribute('href', `#vk-${L.key}@${f.a}`); const sb = $('.s', a); if (sb) sb.insertAdjacentHTML('afterbegin', `<b>Тема с ${fmtT(f.a)}</b> · `) })).catch(() => { });
    scrollTo(0, 0);
  }

  /* ---------- ГРАММАТИКА (GR): 81 видео Deutsch mit Yehor по 11 блокам тем; все уроки открыты ---------- */
  const grLast = () => { const k = LS.get('vkgrlast:' + nkey(NICK)); return k && BYKEY[k] ? BYKEY[k] : null };
  function grStat() { const ls = IX ? lessonsOf('GR') : []; return { ls, d: ls.filter(L => passed(L.key)).length, L: grLast() } }
  function grItem() {
    const { ls, d, L } = grStat(); if (!ls.length) return '';
    return `<a class="item vk-gri" href="#vk-GR"><img class="ic" src="img/lc_gr.webp" alt=""><div class="grow"><div class="t">Грамматика с нуля · ${nf(ls.length)} ${ru(ls.length, 'урок', 'урока', 'уроков')}</div><div class="s">${L ? 'Последний: ' + esc(L.title) : 'Правила по темам: видео, конспект, игры и «Найди ошибку»'}</div>${d ? `<div class="bar thin" style="margin-top:6px"><i style="width:${pct(d, ls.length)}%"></i></div>` : ''}</div><div class="r">${d ? `<span class="chip ok">${nf(d)}</span>` : ''}${IC.chev}</div></a>`;
  }
  function grTile() {
    const { ls, d, L } = grStat(); if (!ls.length) return '';
    return `<a class="vk-bn vk-grb" href="#vk-${L ? L.key : 'GR'}"><div class="k">${nf(ls.length)} ${ru(ls.length, 'урок', 'урока', 'уроков')} · Deutsch mit Yehor</div><div class="t">Грамматика <em>с нуля</em></div><div class="s">${L ? `Продолжить: ${esc(L.title)}` : 'Каждое правило: видео, конспект, игры и «Найди ошибку»'}</div><div class="rw"><span class="cta">${IC.play}${L ? 'Смотреть' : 'Начать'}</span>${d ? `<div class="pr"><i><b style="width:${pct(d, ls.length)}%"></b></i><small>пройдено ${nf(d)} из ${nf(ls.length)}</small></div>` : ''}</div><img src="img/lc_gr.webp" alt=""></a>${L ? '<a class="tiny" href="#vk-GR" style="grid-column:1/-1;display:inline-block;margin:0 2px">Все темы грамматики →</a>' : ''}`;
  }
  function grMore(L) {
    if (L.lv === 'GR') return '<span class="tiny muted" style="flex-basis:100%">Видео: YouTube-канал Deutsch mit Yehor</span>';
    const t = L.tags.find(x => x !== 'wortschatz' && x !== 'redemittel'), G = t && grFor(t);
    return G ? `<a class="chip gold" href="#vk-${G.key}" title="${esc(G.title)}">Правило подробно: ${esc(G.title.split(':')[0])}</a>` : '';
  }
  function grSec(lv) {
    const g = grOf(lv); if (!g.length) return '';
    const gh = g.filter(L => L.has).length, bp = pr('vbGR_' + lv), next = g.find(L => L.has && !passed(L.key));
    return `<div class="sec-title">Грамматика ${lv} · ${g.length} ${ru(g.length, 'тема', 'темы', 'тем')}</div>${isl7({ title: `Темы 1–${g.length}`, items: g.map((L, k) => ({ L, n: k + 1 })), next, c: '#2bb39a', d: '#1d8a76', word: 'Тема', list: 'Все темы',
      test: gh >= 2 ? [`#vk-${lv}-gr`, `Контрольная по грамматике ${lv}`, bp && bp.done, false] : null })}<div class="list" style="margin-top:12px">
      ${gh >= 2 ? `<a class="item vk-blk${bp && bp.done ? ' done' : ''}" href="#vk-${lv}-gr"><img class="ic" src="img/vk_test.webp" alt=""><div class="grow"><div class="t">Контрольная по грамматике ${lv}</div><div class="s">15 вопросов: правила, пропуски, «найди ошибку»</div></div><div class="r">${bp && bp.t ? `<span class="chip ${bp.done ? 'ok' : 'bad'}">${pct(bp.s, bp.t)}%</span>` : ''}${IC.chev}</div></a>` : ''}</div>`;
  }
  function viewGrammar() {
    const { ls, d, L } = grStat(), has = ls.filter(x => x.has), fin = pr('vfGR'), B = IX.grBlocks || [];
    const next = L && !passed(L.key) ? L : has.find(x => !passed(x.key));
    $('#app').innerHTML = topbar('vk', 'Грамматика') + `
    <div class="start"><img class="vk-lvi big" src="img/lc_gr.webp" alt=""><div class="grow"><div class="row between"><b>${nf(d)} из ${nf(ls.length)} пройдено</b><span class="tiny muted">${has.length < ls.length ? `готово ${has.length} из ${ls.length}` : ''}</span></div><div class="bar" style="margin-top:8px"><i style="width:${pct(d, ls.length)}%"></i></div></div>
    <div class="btns">${next ? `<a class="btn primary" href="#vk-${next.key}">${IC.play}${next === L ? 'Продолжить' : d ? 'Следующая тема' : 'Начать'} · ${esc(next.title)}</a>` : has.length ? '<a class="btn primary" href="#vk-GR-final">Итоговый тест грамматики</a>' : ''}<a class="btn" href="#vk-g">Темы и задания экзамена</a></div>
    <p class="tiny muted">Видео: YouTube-канал Deutsch mit Yehor</p>
</div>
    ${B.map(([name, keys], bi) => {
      const bl = keys.map(k => BYKEY[k]).filter(Boolean), bh = bl.filter(x => x.has).length, bd = bl.filter(x => passed(x.key)).length, bp = pr('vbGR_' + (bi + 1));
      return `<div class="sec-title">${bi + 1}. ${esc(name)}<span class="tiny muted" style="margin-left:8px;font-weight:700">${bd} / ${bl.length}</span></div><div class="list">${bl.map(x => lessonRow(x)).join('')}
      ${bh >= 2 ? `<a class="item vk-blk${bp && bp.done ? ' done' : ''}" href="#vk-GR-b${bi + 1}"><img class="ic" src="img/vk_test.webp" alt=""><div class="grow"><div class="t">Контрольная: ${esc(name)}</div><div class="s">15 вопросов по ${bh} ${ru(bh, 'уроку', 'урокам', 'урокам')} блока${bh < bl.length ? ` (готовы ${bh} из ${bl.length})` : ''}</div></div><div class="r">${bp && bp.t ? `<span class="chip ${bp.done ? 'ok' : 'bad'}">${pct(bp.s, bp.t)}%</span>` : ''}${IC.chev}</div></a>` : ''}</div>`;
    }).join('')}
    ${has.length >= 5 ? `<div class="sec-title">Итог</div><a class="item vk-blk vk-fin${fin && fin.done ? ' done' : ''}" href="#vk-GR-final"><img class="ic" src="img/ui_win.webp" alt=""><div class="grow"><div class="t">Итоговый тест грамматики</div><div class="s">30 вопросов по всем темам, сначала из твоих ошибок · зачёт 75 %</div></div><div class="r">${fin && fin.t ? `<span class="chip ${fin.done ? 'ok' : 'bad'}">${pct(fin.s, fin.t)}%</span>` : ''}${IC.chev}</div></a>` : ''}`;
    scrollTo(0, 0);
  }

  /* ---------- 22.12: план на сегодня. Одна очередь на день: слова, пройденное (темы и ошибки уроков), урок, экзамен.
     vkpl:<ник> = {d: день, sg: цель|уровень, L: [{k, h: ссылка, t, s, im, ok: когда сделан, …}]}. Собирается один раз в день ---------- */
  const PLK = () => 'vkpl:' + nkey(NICK), PL_T = 2;
  const plGet = () => { if (!NICK) return null; try { const o = JSON.parse(LS.get(PLK()) || 'null'); return o && o.d === today() && o.L && o.L.length ? o : null } catch (e) { return null } };
  const plSet = o => LS.set(PLK(), JSON.stringify(o));
  const plSig = () => (LS.get('vkgoal:' + nkey(NICK)) || '') + '|' + myLv() + '|' + GOAL + '|2';
  const plCur = o => o ? o.L.find(x => !x.ok) : null;
  const plTs = (re, from) => Object.entries(P).some(([id, v]) => re.test(id) && v && (v.ts || 0) >= from);
  const oldErr = () => openErr('').filter(([id, v]) => dayOfTs(v.ts || 0) < today() && BYKEY[id.slice(0, id.indexOf('.'))]);   /* сегодняшние ошибки спросим завтра */
  let PLP = null, PLPK = '', PLM = 0, PLF = null;
  function plEnsure() {
    const o = plGet(), sg = plSig(); if (o && (o.sg === sg || o.L.some(x => x.ok))) return Promise.resolve(o);
    const k = nkey(NICK) + today() + sg; if (PLP && PLPK === k) return PLP;
    PLPK = k; return PLP = plMake(sg).then(r => { if (r) plSet(r); return r }).catch(e => { PLP = null; throw e });
  }
  function plLesson() {
    const lk = BYKEY[lastKey() || ''], open = L => L && (L.has ? !passed(L.key) : !watched(L.key)); if (open(lk)) return lk;   /* 22.12: урок без конспекта (C1, часть B2) тоже в плане: шаг = посмотреть видео */
    if (lk) { const q = seqOf(lk), i = q.indexOf(lk), n = q.slice(i + 1).find(open) || q.find(open); if (n) return n }
    const lv = lk ? homeLv(lk) : myLv() === 'A0' ? 'A00' : myLv(); if (!lv) return null;
    const O = ['A00', 'A0', 'A1', 'A2', 'B1', 'B2', 'C1']; for (const l of O.slice(O.indexOf(lv))) { const n = lessonsOf(l).find(open); if (n) return n } return null;
  }
  function plExam(goal) {
    const m = mqDue()[0]; if (m) return { h: `#e-${m.si}-${m.id}`, t: 'Исправить ошибку', s: mqTitle(m.si, m.id), im: 'vk_test' };
    const gl = getLast(), [si, id] = String(gl || '').split('-').map(Number), sc = gl ? SECS[si] : null, und = r => !(P[r[0]] && P[r[0]].done);
    if (sc) {
      const i = sc.list.findIndex(r => r[0] === id); let S = sc, r = sc.list.slice(Math.max(0, i)).find(und) || sc.list.find(und);
      if (!r) { S = SECS.find(x => x.lv === sc.lv && x.exam === sc.exam && x.list.some(und)); r = S && S.list.find(und) }
      if (r) return { h: `#e-${SECS.indexOf(S)}-${r[0]}`, t: secLbl(S), s: r[1], im: 'vk_test' };
    }
    const f = goal ? firstStep(1) : null; return f && !f.cl ? { h: f.href, t: f.t, s: f.s, im: 'vk_test' } : null;
  }
  async function plMake(sg) {
    await load(); const ds = await allDecks(), all = Object.values(ds).flat(), day = 864e5, now = Date.now();
    const lk = BYKEY[lastKey() || ''], goal = LS.get('vkgoal:' + nkey(NICK)) || '', exG = /^(exam|work|citizen)$/.test(goal);
    const lv = myLv() || (lk ? WOF[homeLv(lk)] : ''), any = Object.values(P).some(v => v && v.done); if (!lv && !any) return null;
    const t0 = new Date().setHours(0, 0, 0, 0), L = []; let min = 0;
    const due = Math.min(WC_N, wcCap(all.filter(isDue).length)), fresh = lv && ds[lv] ? ds[lv].filter(w => !wst(w)).length : 0, nw = due >= 15 ? 0 : Math.min(GOAL, WC_N - due, fresh);
    if (due + nw) { min += (due * 8 + nw * 35) / 60; L.push({ k: 'w', h: '#vk-w-day', t: due ? 'Слова' : 'Новые слова', s: due ? [`${due} повторить`, nw ? `${nw} ${ru(nw, 'новое', 'новых', 'новых')}` : ''].filter(Boolean).join(', ') : `${plWords(nw)} уровня ${lv}`, im: 'ui_review', lv, nw, sd: sdGet().length }) }
    const nt = Math.min(3, dueTopics().filter(([k]) => BYKEY[k]).length), ne = Math.min(10 - nt * 2, oldErr().length);
    if (nt + ne) { min += (nt * 2 + ne) / 3; L.push({ k: 'm', h: '#vk-mix', t: 'Вспомнить пройденное', s: [nt ? `${nt} ${ru(nt, 'тема', 'темы', 'тем')}` : '', ne ? `${ne} ${ru(ne, 'ошибка', 'ошибки', 'ошибок')}` : ''].filter(Boolean).join(', '), im: 'ic_puzzle' }) }
    const rec = plTs(/^v[pqwt][A-Z]/, now - 14 * day), lsn = !exG || (lk && rec) || !plExam(exG) ? plLesson() : null;
    if (lsn) { min += lsn.has ? Math.min(12, lsn.dur / 60 / 3) : lsn.dur / 60; L.push({ k: 'l', h: '#vk-' + lsn.key, t: 'Урок ' + kLabel(lsn.key), s: lsn.has ? lsn.title : `Видео, ${Math.round(lsn.dur / 60)} мин`, im: 'ic_pipbook', ids: [], ok: plTs(/^v[qw][A-Z]/, t0) ? now : 0 }) }
    const ex = exG || mqDue().length || plTs(/^\d+$/, now - 14 * day) || !lsn ? plExam(exG) : null;
    if (ex) { min += 5; L.push({ k: 'e', ...ex, ok: plTs(/^\d+$/, t0) ? now : 0 }) }
    return L.length ? { d: today(), sg, min: Math.max(5, Math.round(min / 5) * 5), L } : null;
  }
  function plDone(k) {
    const o = plGet(), it = o && o.L.find(x => x.k === k); if (!it || it.ok) return;
    it.ok = Date.now(); plSet(o); PLF = { k, h: location.hash }; plBar(); plHook(); navDraw();
  }
  function plNote(id, v) {
    if (PLM || !NICK || !v || !v.done) return; id = String(id); const h = location.hash;
    if (/^\d+$/.test(id)) { if (/^#e-/.test(h)) { for (let i = 0; i < (v.s || 0); i++) goalAdd(); plDone('e') } return }
    if (/^v[qw][A-Z]/.test(id)) return plDone('l');
    if (/^vt[A-Z]/.test(id) && /^#vk-[A-Z]/.test(h)) { const o = plGet(), it = o && o.L.find(x => x.k === 'l'); if (!it || it.ok || it.ids.includes(id)) return; it.ids.push(id); plSet(o); if (it.ids.length >= PL_T) plDone('l'); else plBar() }
  }
  const plNextA = () => { const n = plCur(plGet()); return `<a class="btn primary vk-pln" href="${n ? esc(n.h) : '#vk-day'}">${n ? 'Дальше: ' + esc(n.t) : 'Итог дня'}${IC.chev}</a>` };
  /* шаг сделан: на экране итога первой стоит кнопка следующего шага */
  function plHook() {
    if (!PLF || PLF.h !== location.hash || $('.vk-lesson') || $('.vk-pln')) return;
    const res = $('#result'), bs = res && res.children.length ? res : $('#app .start.done .btns'); if (!bs) return;
    $$('.btn.primary,.btn.go', bs).forEach(b => b.classList.remove('primary', 'go'));
    if (bs === res) $$('#app .actions .btn.primary').forEach(b => b.classList.remove('primary'));
    bs.insertAdjacentHTML(bs === res ? 'beforeend' : 'afterbegin', plNextA());
  }
  addEventListener('hashchange', () => { if (PLF && PLF.h !== location.hash) PLF = null });
  new MutationObserver(() => { try { plHook() } catch (e) { } }).observe(document.body, { childList: true, subtree: true });
  /* полоска плана в уроке: сколько тем осталось до конца шага, потом кнопка дальше */
  function plBar() {
    const top = $('#app > .top'), old = $('#app > .vk-plb'), o = plGet(), it = o && o.L.find(x => x.k === 'l'); if (old) old.remove();
    if (!top || !it || !$('.vk-lesson') || (it.ok && !(PLF && PLF.k === 'l'))) return;
    const c = Math.min(PL_T, it.ids.length), vid = !(BYKEY[(location.hash.match(/^#vk-([A-Z0-9]+_\d+)/) || [])[1]] || { has: 1 }).has;
    top.after(mkEl(it.ok ? `<div class="vk-plb ok"><img src="img/pip_happy.webp" alt=""><b>Урок на сегодня готов</b>${plNextA()}</div>`
      : `<div class="vk-plb"><b>${vid ? 'Посмотри видео' : c ? 'Осталась 1 тема' : 'Разбери 2 темы или сдай тест'}</b><i class="${c > 0 ? 'on' : ''}"></i>${vid ? '' : '<i></i>'}</div>`));
  }
  const plWords = n => `${n} ${ru(n, 'слово', 'слова', 'слов')}`;
  async function plTom() {
    await load(); const td = today(), all = Object.values(await allDecks()).flat(), n = Math.min(WC_N, all.filter(w => { const p = wst(w); return p && p.t <= td + 1 }).length);
    const o = plGet(), hl = o && o.L.some(x => x.k === 'l'), L = hl ? plLesson() : null, e = !L && o && o.L.some(x => x.k === 'e');
    const r = [n ? plWords(n) + ' на повтор' : '', L ? 'урок ' + kLabel(L.key) : e ? 'новое задание экзамена' : ''].filter(Boolean); return r.length ? 'Завтра: ' + r.join(' и ') : 'Завтра будет новый план';
  }
  const weekH = () => { const td = today(), g = goalGet(), act = new Set(), mon = td - (new Date().getDay() + 6) % 7; Object.values(P).forEach(v => { if (v && v.ts) act.add(dayOfTs(v.ts)) }); if (g.last) act.add(g.last);
    return [0, 1, 2, 3, 4, 5, 6].map(i => { const d = mon + i, on = act.has(d); return `<div class="dd${on ? ' on' : ''}${d === td ? ' td' : ''}${d > td ? ' fu' : ''}" title="${on ? 'Занимался' : ''}"></div>` }).join('') };
  const weekCard = st => `<div class="vk-p2c"><div class="h"><b>Эта неделя</b><span><img src="img/ui_flame.webp" alt="">${st} ${ru(st, 'день', 'дня', 'дней')}</span></div><div class="wk"><div>Пн</div><div>Вт</div><div>Ср</div><div>Чт</div><div>Пт</div><div>Сб</div><div>Вс</div>${weekH()}</div></div>`;
  function plCard(o, more) {
    const rs = rsGet(), rk = rs ? rsBase(rs.h).replace(/-test$/, '') : '', own = rs && o.L.some(x => !x.ok && rsBase(x.h) === rk), cur = own ? o.L.find(x => !x.ok && rsBase(x.h) === rk) : plCur(o), n = o.L.filter(x => x.ok).length;   /* 22.12: незаконченное занятие из плана = текущий шаг, место пишем в самом шаге */
    if (!cur) { const c = mkEl(`<div class="vk-pl all"><div class="vk-plall"><img src="img/ui_win.webp" alt=""><div class="grow"><b>План на сегодня готов</b><span data-tom>Завтра будет новый план</span></div></div><div class="btns"><a class="btn" href="${esc(more || '#vk')}">Ещё немного</a><a class="btn" href="#vk-day">Итог дня</a></div></div>`); { const r = rsGet(); if (r) $('.vk-plall', c).insertAdjacentHTML('afterend', rsRow(r)) }
      plTom().then(t => { $('[data-tom]', c).textContent = t }).catch(() => { }); return c }
    return mkEl(`<div class="vk-pl"><div class="vk-plh"><b>План на сегодня</b><span>${n ? `${n} из ${o.L.length}` : `около ${o.min} минут`}</span></div>${rs && !own ? rsRow(rs) : ''}
      <ol>${o.L.map(x => `<li class="${x.ok ? 'ok' : x === cur ? 'cur' : ''}"><a href="${esc(own && x === cur ? rs.h : x.h)}"${own && x === cur ? ' data-rs' : ''}><img src="img/${esc(x.im)}.webp" alt=""><span class="grow"><b>${esc(x.t)}</b><i>${esc(own && x === cur && rs.s && (x.k === 'l' || rs.im === 'vk_test' && x.k !== 'e') ? rs.s : x.s)}</i></span><span class="c" aria-label="${x.ok ? 'Сделано' : 'Ещё не сделано'}">${x.ok ? SV_CHK : ''}</span></a></li>`).join('')}</ol>
      <a class="btn primary" ${rs ? 'data-rs ' : ''}href="${esc(rs ? rs.h : cur.h)}">${IC.play}${n || rs ? 'Продолжить' : 'Начать'}</a></div>`);
  }
  function plFill(slot, cn, likely) {
    const more = cn ? cn.getAttribute('href') : '', old = () => cn ? slot.replaceWith(cn) : slot.remove(), o = plGet();
    if (o && (o.sg === plSig() || o.L.some(x => x.ok))) { const h = $('.vk-hint', slot.parentElement); if (h && !plCur(o)) h.textContent = 'На сегодня всё, отдыхай'; slot.replaceChildren(plCard(o, more)); if (!IX && rsGet()) load().then(() => { if (slot.isConnected && $('.vk-pl', slot)) slot.replaceChildren(plCard(plGet() || o, more)); navDraw() }).catch(() => { }); return }
    if (!likely) return old();
    slot.replaceChildren(mkEl('<div class="vk-pl wait" aria-busy="true"><div class="vk-plh"><b>План на сегодня</b></div><ol><li></li><li></li><li></li></ol></div>'));
    plEnsure().then(p => p ? slot.replaceChildren(plCard(p, more)) : old()).catch(old);
  }
  function viewDay() {
    const o = plGet(), cur = plCur(o); if (!o || cur) { location.replace('#'); return }
    const td = today(), g = goalGet(), st = g.last >= td - 1 ? g.st || 0 : 0, by = re => Object.entries(P).filter(([id, v]) => re.test(id) && v && v.done && v.ts && dayOfTs(v.ts) === td).length;
    const T = [[by(/^vc/), 'слово', 'слова', 'слов'], [by(/^vt/), 'тема', 'темы', 'тем'], [by(/^\d+$/), 'задание', 'задания', 'заданий']].filter(x => x[0]).map(x => `<div><b>${nf(x[0])}</b><span>${ru(x[0], x[1], x[2], x[3])}</span></div>`);
    $('#app').innerHTML = topbar('', 'Итог дня') + `<div class="start done vk-day"><img src="img/pip_fire.webp" alt=""><h2>${st > 1 ? `${st} ${ru(st, 'день', 'дня', 'дней')} подряд` : 'План на сегодня готов'}</h2><p class="muted" data-tom>Завтра будет новый план</p>
      ${T.length ? `<div class="stats" style="grid-template-columns:repeat(${T.length},minmax(0,1fr))">${T.join('')}</div>` : ''}${weekCard(st)}<div class="btns"><a class="btn primary" href="#">На главную</a></div></div>`;
    SND.play('win'); scrollTo(0, 0); plTom().then(t => { const e = $('#app .vk-day [data-tom]'); if (e) e.textContent = t }).catch(() => { });
  }
  /* «Вспомнить пройденное»: темы, которым пора на проверку, вперемешку со старыми ошибками из уроков */
  async function runMix() {
    loading('Пип собирает вопросы…'); const qs = [], seen = new Set(), uni = q => { const k = qKey(q); return seen.has(k) ? false : (seen.add(k), true) }; let nt = 0;
    for (const [k, i] of dueTopics()) {
      if (nt >= 3) break; const L = BYKEY[k]; if (!L) continue; let j; try { j = await lesson(k) } catch (e) { continue }
      const tq = j ? tQs(L, j, i).slice(0, 2).map(q => ({ ...q, kind: 'mc' })).filter(uni) : []; if (!tq.length) continue; nt++;
      const r = { c: 0, ok: 0 }; tq.forEach(q => qs.push({ ...q, id: tId(k, i), key: k, t: j.notes[i].t | 0, on: good => { r.c++; if (good) r.ok++; if (r.c === tq.length) tSave(k, i, r.ok === r.c) } }));
    }
    for (const [id] of oldErr()) { if (qs.length >= 10) break; const d = id.indexOf('.'), k = id.slice(0, d); try { const lvd = await lvLoad(lvOf(k)), q = lvd[k] && itemQ(k, lvd[k], id.slice(d + 1), lvd); if (q && uni(q)) qs.push(q) } catch (e) { } }
    if (location.hash !== '#vk-mix') return;
    if (!qs.length) { $('#app').innerHTML = topbar('', 'Вспомнить пройденное') + '<div class="start done"><img src="img/pip_happy.webp" alt=""><h2>Всё помнишь</h2><p class="muted">Сейчас повторять нечего.</p><div class="btns"><a class="btn primary" href="#">На главную</a></div></div>'; scrollTo(0, 0); return plDone('m') }
    runQuiz({ title: 'Вспомнить пройденное', back: '', qs: shuf(qs), fin: () => plDone('m') });
  }
  const tSave = (k, i, good) => { const id = tId(k, i), c = pr(id); if (good) { const bx = Math.min(TIV.length - 1, Math.max(1, ((c && c.done && c.s) || 0) + 1)); save(id, { done: 1, s: bx, t: today() + TIV[bx] }) } else save(id, { done: 0, s: 0, t: 0 }) };
  /* слова пройденного урока сами встают на повтор со следующего дня. Берём карточку из колоды: там картинка, пример и озвучка */
  async function lesAdd(key) {
    const j = await lesson(key), L = BYKEY[key], ds = await allDecks(); if (!j || !L) return 0;
    const lv = WOF[homeLv(L)], M = new Map(), N = new Map(), full = d => String(d || '').trim().replace(/\s*\(.*?\)/g, '').toLowerCase();
    for (const l of [lv, ...WLV.filter(x => x !== lv)]) for (const w of ds[l] || []) { const a = full(w.de), b = nw(w.de) + (artOf(w.de) ? '|n' : ''); if (!M.has(a)) M.set(a, w); if (!N.has(b)) N.set(b, w) }
    let n = 0; PLM = 1;
    try { for (const v of j.vocab || []) { const w = M.get(full(v.de)) || N.get(nw(v.de) + (artOf(v.de) ? '|n' : '')); if (!w || wst(w)) continue; save(wid(w), { done: 1, s: 0, t: today() + 1, iv: 0, e: 2.5, lp: 0 }); n++ } } finally { PLM = 0 }
    return n;
  }

  /* ---------- hooks for the rest of the site ---------- */
  /* плитка на главной */
  /* шапка главной по макету пользователя: приветствие, словарь и профиль кнопками, карточка «Продолжить».
     index.html не трогаем: перестраиваем готовую шапку сразу после отрисовки главной */
  /* 22.12: первый шаг на главной по цели и уровню из настройки. Пока не открыто ни одно задание и ни один урок */
  const myLv = () => { const v = LS.get('vklv:' + nkey(NICK)) || wcLast(); return /^(A0|A1|A2|B1|B2|C1)$/.test(v) ? v : '' };
  function firstStep(ex) {
    const lk = lastKey(); if (lk && !ex) return { k: 'Продолжить', b: 'Дальше', im: 'lc_' + lvOf(lk).toLowerCase(), href: '#vk-' + lk, t: 'Урок ' + kLabel(lk), s: 'Видеокурс', key: lk };
    const lv = myLv(), goal = LS.get('vkgoal:' + nkey(NICK)) || ''; if (!lv) return null;
    const l = lv.toLowerCase(), E = (IDX.levels[l] || {}).exams, o = { k: 'Начни отсюда', b: 'Начать' };
    if (goal === 'exam' && E) return { ...o, im: 'ob_g_exam', href: '#lv-' + l, t: 'Экзамен ' + lv, s: 'Выбери свой: ' + Object.values(E).map(x => x.name).filter(x => !/Beruf|Pflege/.test(x)).join(', ') };
    if (goal === 'work' && E && E[l + '-beruf']) return { ...o, im: 'ob_g_work', href: '#ex-' + l + '-beruf', t: lv + ' Beruf', s: 'Задания экзамена для работы' };
    if (goal === 'citizen' && !/^A[01]$/.test(lv) && IDX.levels.de) return { ...o, im: 'ob_g_citizen', href: '#lv-de', t: 'Einbürgerungstest', s: 'Тест на гражданство' };
    const cl = lv === 'A0' ? 'A00' : lv;
    return { ...o, im: 'lc_' + cl.toLowerCase(), href: '#vk-' + cl, t: 'Видеокурс ' + cl, s: 'Первый урок уровня', cl };
  }
  function homeHead() {
    const hero = $('#app > .hero'); if (!hero) return;
    const nx = hero.nextElementSibling, last = nx && nx.matches('a.item') ? nx : null;
    const done = Object.entries(P).filter(([id, v]) => v && v.done && /^\d+$/.test(id)).length;
    const say = $('.say', hero), rest = say ? say.textContent.replace(/^Привет,.*?!\s*/, '') : '';
    const pers = svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>');
    const st0 = (() => { try { const g = goalGet(); return g.last >= today() - 1 ? g.st || 0 : 0 } catch (e) { return 0 } })(), nw = (() => { try { return myWords().length } catch (e) { return 0 } })();
    const hd = mkEl(`<div class="vk-hd vk-hdD"><div class="vk-hdt"><a class="vk-logo" href="#" aria-label="JudioDeutsch, на главную"><img src="img/logo_jd.webp?v=1203b" alt="JudioDeutsch"></a>${st0 ? `<span class="vk-hfl" title="${st0} ${ru(st0, 'день', 'дня', 'дней')} подряд"><i class="vk-hfn" data-d="${String(st0).length}"><img src="img/ui_streak_n.webp" alt=""><b>${st0}</b></i><span>${ru(st0, 'день', 'дня', 'дней')} подряд</span></span>` : '<span class="vk-hfl off"><i class="vk-hfn" data-d="1"><img src="img/ui_streak_n.webp" alt=""><b>0</b></i><i>Начни серию сегодня</i></span>'}<a class="iconbtn vk-hdb" href="#dict" aria-label="Мои слова: слова, которые ты выделил в заданиях" title="Мои слова"><img src="img/ic_pipdict.webp" alt="">${nw ? `<b class="vk-hdc">${nw > 99 ? '99+' : nw}</b>` : ''}</a><a class="vk-ava" href="#me" aria-label="Мой профиль" title="Мой профиль"><img src="img/ui_profile.webp" alt=""></a></div>
      <div class="vk-psay"><img src="img/pip_happy.webp" alt=""><div class="vk-bub"><b>Hallo, ${esc(NICK)}!</b><span class="vk-hint">${done ? `Решено ${nf(done)} ${ru(done, 'упражнение', 'упражнения', 'упражнений')}` : 'С чего начнём?'}</span></div></div></div>`);
    { const e = exGet(), left = e && e.d ? Math.ceil((new Date(e.d + 'T12:00') - Date.now()) / 864e5) : -1, h = $('.vk-hint', hd); if (h && left >= 0) h.textContent = left ? `До экзамена ${left} ${ru(left, 'день', 'дня', 'дней')}` : 'Сегодня экзамен. Удачи' }
    let cn0 = null;
    if (last) {
      const im = $('img', last), t = $('.t', last), sb = $('.s', last);
      cn0 = (mkEl(`<a class="vk-cnt" href="${esc(last.getAttribute('href'))}"><span class="ib"><img src="${esc(im ? im.getAttribute('src') : 'img/ui_star.webp')}" alt=""></span><div class="grow"><div class="k">Продолжить</div><div class="t">${esc(t ? t.textContent : '')}</div><div class="s">${esc(sb ? sb.textContent.replace(/^Продолжить\s*[·,]\s*/, '') : '')}</div></div><span class="btn primary small">${IC.play}Дальше</span></a>`));
      last.remove();
    } else {
      const f = firstStep();
      if (f) {
        const c = mkEl(`<a class="vk-cnt" href="${esc(f.href)}"><span class="ib"><img src="img/${f.im}.webp" alt=""></span><div class="grow"><div class="k">${f.k}</div><div class="t">${esc(f.t)}</div><div class="s">${esc(f.s)}</div></div><span class="btn primary small">${IC.play}${f.b}</span></a>`);
        cn0 = c;
        if (f.key || f.cl) load().then(() => { const L = f.key ? BYKEY[f.key] : lessonsOf(f.cl).find(x => x.has); if (!L) { if (f.cl) { c.href = '#vk-w-' + f.cl + '-go'; $('.t', c).textContent = 'Слова ' + f.cl; $('.s', c).textContent = 'Карточки уровня' } return } c.href = '#vk-' + L.key; $('.t', c).textContent = 'Урок ' + kLabel(L.key); $('.s', c).textContent = L.title }).catch(() => { });
      }
    }
    { const ps = $('.vk-psay', hd), slot = mkEl('<div class="vk-plw"></div>'), card = mkEl('<div class="vk-hcard"></div>'); if (ps) { ps.replaceWith(card); card.append(ps, slot); plFill(slot, cn0, !!(cn0 || done)) } }
    if (!lsWorks()) hd.append(mkEl('<div class="note">Браузер не даёт сохранять прогресс на этом устройстве (приватный режим или запрет хранения). Войди в Claude, тогда прогресс сохранится в облаке.</div>'));
    hero.replaceWith(hd);
    { const wl = wcLast(), wb = mkEl(`<a class="vk-wcb" href="${wcHref()}"><span class="vk-wcc" aria-hidden="true"><img src="img/wc_apple.webp" alt=""><b lang="de">der Apfel</b><i>яблоко</i></span><div class="grow"><div class="t">Популярные слова</div><div class="s"><span data-n>Слова от A0 до C1</span></div></div><span class="btn small go">${wl && wcBegun() ? 'Продолжить ' + wl : 'Начать'}</span></a>`);
      hd.after(wb); prgTile(wb);
      { const q = $('#app > .search'), rs = $('#app > #res'), tt = $$('#app > .sec-title').find(x => /поиск по названию/i.test(x.textContent)); if (q && rs) { if (tt) tt.remove(); q.classList.add('vk-hsr'); hd.after(q, rs); const i = $('input', q); if (i) i.placeholder = 'Найти задание: Kita, Wohnung' } } wcIdx().then(() => { const n = Object.values(WCI || {}).reduce((x, y) => x + (y.n || 0), 0), el = $('[data-n]', wb); if (n && el) el.textContent = `${nf(n)} ${ru(n, 'слово', 'слова', 'слов')} от A0 до C1` }).catch(() => { }) }
    { const st = $$('#app > .sec-title').find(x => x.textContent.trim() === 'Игры'), g = st && st.nextElementSibling && st.nextElementSibling.matches('.gtiles') ? st.nextElementSibling : null;
      if (st && g) { const ims = $$('a.gtile img', g).slice(0, 3).map(i => i.getAttribute('src')), n = $$('a.gtile', g).length + 1;
        const bn = mkEl(`<a class="vk-gmb" href="#vk-games"><div class="grow"><div class="k">${n} ${ru(n, 'игра', 'игры', 'игр')}</div><div class="t">Игры</div><div class="s">Артикли, слова и слух за пару минут</div><span class="go">Играть${IC.chev}</span></div><div class="ims" aria-hidden="true">${ims.map(x => `<span><img src="${esc(x)}" alt=""></span>`).join('')}</div></a>`);
        st.replaceWith(bn); g.remove() } }
    const SEC = { 'Уровень': ['Готовлюсь к экзамену', 'Задания как на настоящем экзамене. Выбери свой уровень.'], 'Игры': ['Игры', 'Артикли, слова и слух за пару минут'] };
    $$('#app > .sec-title').forEach(el => { const x = SEC[el.textContent.trim()]; if (x) el.outerHTML = `<div class="vk-sec"><h2>${x[0]}</h2><p>${x[1]}</p></div>` });
    $$('#app .lvl[href^="#lv-"]:not(.wide) .tiny').forEach(t => { const b = $('b', t); if (b) t.innerHTML = `<b>${esc(b.textContent)}</b><span>упр.</span>` });
    { const t = $('#app .lvl.wide[href="#lv-de"] .tiny'), b = t && $('b', t); if (b) t.innerHTML = `<b>${esc(b.textContent)}</b><span>упр.</span>` }
    $$('#app .lvl[href^="#lv-"]:not(.wide) .code').forEach(c => { const k = c.textContent.trim().toLowerCase(); if (/^[ab][12]$/.test(k)) c.innerHTML = `<img class="vk-lc" src="img/lc_${k}.webp" alt="${k.toUpperCase()}">` });
  }
  { const s = document.createElement('script'); s.src = 'vk/news.js?v=1222-lv2'; document.head.append(s) }
  /* 12.12: раскладка для ПК (меню слева, поиск сверху, главная в две колонки) */
  { const s = document.createElement('script'); s.src = 'vk/desk.js?v=1222-rs2'; s.async = false; document.head.append(s) }
  { const s = document.createElement('script'); s.src = 'vk/fx.js?v=1222-fx1'; s.async = false; document.head.append(s) }   /* 22.12: микроанимации */
  const exDirty = () => /^#e-/.test(location.hash) && !!document.querySelector('#app .po.sel') && !(document.querySelector('#result') && document.querySelector('#result').children.length);
  addEventListener('beforeunload', e => { if (exDirty()) { e.preventDefault(); e.returnValue = '' } });
  document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a || !exDirty() || a.getAttribute('href') === location.hash) return;
    if (!confirm('Выйти из задания? Отмеченные ответы не сохранятся. Текст письма сохраняется сам.')) { e.preventDefault(); e.stopPropagation() } }, true);
  /* страница игр: берём сетку игр, которую строит главная index.html, и показываем её отдельно */
  const VB_TILE = () => `<a class="gtile wide" href="#vk-verb"><span class="ib" style="background:#fff1dc"><img src="img/g_verben.webp" alt=""></span><div class="tx"><div class="n">Неправильные глаголы</div><div class="s">gehen — ging — ist gegangen</div></div></a>`;
  function viewGames() {
    if (typeof viewHome !== 'function') return;
    viewHome();
    const st = $$('#app > .sec-title').find(x => x.textContent.trim() === 'Игры'), g = st && st.nextElementSibling && st.nextElementSibling.matches('.gtiles') ? st.nextElementSibling : null;
    const n = g ? $$('a.gtile', g).length : 0;
    $('#app').innerHTML = topbar('', 'Игры') + `<p class="muted" style="margin:2px 0 14px">Артикли, слова и слух за пару минут${n ? ` · ${n + 1} ${ru(n + 1, 'игра', 'игры', 'игр')}` : ''}</p>` + (g ? g.outerHTML.replace(/(<a class="gtile wide"[\s\S]*?<\/a>)/, '$1' + VB_TILE()) : '<p class="muted">Игры скоро появятся.</p>');
    scrollTo(0, 0);
  }
  function homeTile() {
    auInstall(); queueMicrotask(() => { try { homeHead() } catch (e) { } });
    const tile = (L, d, all) => { const pct = all ? Math.round(d / all * 100) : 0;
      return `<a class="vk-bn" href="#vk${L ? '-' + L.key : ''}"><div class="k">${nf(all || 399)} видеоуроков · A00–C1</div><div class="t">Немецкий за 50 уроков</div><div class="s">${L ? `Продолжить: урок ${kLabel(L.key)} · ${esc(L.title)}` : 'Видео, конспект, игры и тест к каждому уроку'}</div><div class="rw"><span class="cta">${IC.play}${L ? 'Смотреть' : 'Начать'}</span>${d ? `<div class="pr"><i><b style="width:${pct}%"></b></i><small>пройдено ${nf(d)} из ${nf(all)}</small></div>` : ''}</div><picture><source media="(max-width:640px)" srcset="img/vk_bn_fgm.webp"><img src="img/vk_bn_fg.webp" alt=""></picture></a>${L ? `<a class="tiny vk-allc" href="#vk" style="grid-column:1/-1;margin:0 2px">Все уровни курса →</a>` : ''}` };
    const draw = () => { const el = $('#vkhome'); if (!el || !IX) return; const lk = lastKey(); el.innerHTML = tile(lk && BYKEY[lk], IX.lessons.filter(x => passed(x[0])).length, IX.lessons.length) };
    load().then(draw).catch(() => { });
    return `<div class="vk-sec"><h2>Учу язык с нуля</h2><p>Видеоуроки от A00 до C1 с вопросами и тестами</p></div><div id="vkhome" class="levels">${tile(null, 0, 0)}</div>${window.VKNEWS ? `<div class="vk-sec vk-newsec"><h2>Новости</h2><p>Свежие новости на немецком под твой уровень</p></div>` + VKNEWS.tile() : ''}`;
  }
  /* подходящий урок по теме: главный тег, ближе к уровню задания, с данными */
  /* урок грамматики по теме: где этот пункт объясняют (tg в конспекте), сначала уроки, где тема главная; короче отрывок — точнее */
  function lessonsForTag(t, grd, n = 1) {
    const clip = L => { const N = grd && grd[L.key] && grd[L.key].notes; if (!N) return 0; const f = fragOf(L, grd[L.key], t); return f.exact ? f.b - f.a : 0 };
    return (BYTAG[t] || []).filter(([L]) => L.has && L.lv === 'GR' && clip(L) > 0).sort((a, b) => a[1] - b[1] || a[0].no - b[0].no).slice(0, n).map(x => x[0]);
  }
  function grFor(t) { const r = (BYTAG[t] || []).filter(([L]) => L.has && L.lv === 'GR').sort((a, b) => a[1] - b[1] || a[0].no - b[0].no)[0]; return r ? r[0] : null }
  /* после проверки задания: неверные пропуски → тема → урок; для текстов — грамматика текста */
  async function afterEx(s, r, box) {
    { const nr = $$('#app .right').length, nw = $$('#app .wrong').length; SND.play(!nr && !nw ? 'win' : nw / Math.max(nr, 1) <= .4 ? 'win' : 'lose') }
    logE('ex', { i: r && r.i, r: $$('#app .right').length, w: $$('#app .wrong').length });
    if (!box) return;
    let grd; try { await load(); await examLoad(); grd = await lvLoad('GR') } catch (e) { return }
    const g = EXM.g[r.i], wrongN = $$('.gap.wrong[data-n]').map(b => b.dataset.n);
    let cnt = {};
    if (g) { (wrongN.length ? wrongN : Object.keys(g)).forEach(n => (g[n] || []).slice(0, 1).forEach(t => cnt[t] = (cnt[t] || 0) + 1)) }
    else (EXM.x[r.i] || []).forEach(([t, c]) => cnt[t] = c);
    const tags = Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(x => x[0]).filter(t => t !== 'wortschatz' && t !== 'redemittel');
    const rows = tags.map(t => [t, lessonsForTag(t, grd)]).filter(x => x[1].length).slice(0, 3);
    if (!rows.length) return;
    const head = g ? (wrongN.length ? 'Повтори правило: ошибки в пропусках на эти темы' : 'Грамматика в этих пропусках') : 'Грамматика в этом тексте';
    const card = (t, L) => `<div class="vk-gc" data-k="${L.key}" data-tag="${t}"><img class="vk-lvi" src="img/lc_${L.lv.toLowerCase()}.webp" alt="${L.lv}"><div class="grow"><a class="vk-gck" href="#vk-g-${t}">${esc(IX.tags[t][1])}${g && wrongN.length ? ` · ${cnt[t]}` : ''}</a><a class="vk-gcn" href="#vk-${L.key}" data-vko="${L.key}">${esc(L.title)}</a><div class="vk-gcs">Грамматика ${L.glv || ''}, Deutsch mit Yehor<span data-fr></span></div><button class="vk-gp" type="button" aria-label="Смотреть объяснение здесь, под заданием">${vIc(VIC.play, 16)}<span>Смотреть здесь</span></button></div><div class="vk-gv" hidden></div></div>`;
    box.insertAdjacentHTML('beforeend', `<div class="vk-link vk-gx"><div class="vk-gxh">${head}</div>${rows.map(([t, ls]) => ls.map(L => card(t, L)).join('')).join('')}</div>`);
    const blk = box.lastElementChild, FR = {};
    const frag = async c => { const k = c.dataset.k + '|' + c.dataset.tag; if (FR[k]) return FR[k]; const L = BYKEY[c.dataset.k]; let fr = { a: 0, b: Math.min(L.dur, 300) };
      try { fr = fragOf(L, await lesson(L.key), c.dataset.tag); fr.subs = await subLoad(L).catch(() => null);
        /* тема с самого начала урока: пропускаем приветствие («Друзья, привет… ставьте лайк») по субтитрам */
        if (fr.a < 2 && fr.subs) { const hi = /привет|приветству|канал|плейлист|лайк|подпис|уровен|уровн|продолжаем/i; const s1 = fr.subs.find(x => x[0] / 10 < 40 && !hi.test(x[2])); if (s1 && s1[0] / 10 > 4 && s1[0] / 10 < fr.b - 30) fr.a = Math.floor(s1[0] / 10) } } catch (e) { }
      return FR[k] = fr };
    const shut = c => { c.classList.remove('on'); const v = $('.vk-gv', c); if (v._off) v._off(); v.hidden = true; v.innerHTML = ''; $('.vk-gp', c).innerHTML = `${vIc(VIC.play, 16)}<span>Смотреть здесь</span>` };
    $$('.vk-gc', blk).forEach(c => frag(c).then(fr => { const L = BYKEY[c.dataset.k], sp = $('[data-fr]', c); if (sp) sp.textContent = `, отрывок ${fmtT(fr.a)}–${fmtT(fr.b)}`;
      /* в окне Claude встроить YouTube нельзя: стрелка открывает этот отрывок на YouTube */
      if (NOEMBED()) { const b = $('.vk-gp', c); if (b && b.tagName === 'BUTTON') b.outerHTML = `<a class="vk-gp" target="_blank" rel="noopener" aria-label="Смотреть тему на YouTube" href="https://www.youtube.com/watch?v=${esc(L.yt)}&t=${fr.a | 0}s">${vIc(VIC.play, 16)}<span>Смотреть на YouTube</span></a>` } }));
    blk.addEventListener('click', async e => {
      const t = e.target.closest('a.vk-gcn'); if (t) { const pb = $('button.vk-gp', t.closest('.vk-gc')); if (pb) { e.preventDefault(); if (!t.closest('.vk-gc').classList.contains('on')) pb.click(); return } }
      const b = e.target.closest('button.vk-gp'); if (!b) return;
      const c = b.closest('.vk-gc'), L = BYKEY[c.dataset.k], v = $('.vk-gv', c);
      if (c.classList.contains('on')) return shut(c);
      const fr = await frag(c); $$('.vk-gc.on', blk).forEach(shut);
      if (typeof stopAudio === 'function') stopAudio();
      c.classList.add('on'); v.hidden = false; $('.vk-gp', c).innerHTML = `${vIc('<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>', 16)}<span>Свернуть видео</span>`;
      const rest = Math.max(0, Math.round((L.dur - (fr.b - fr.a)) / 60));
      v.innerHTML = `<div class="vk-video vk-mini" tabindex="0"><iframe title="${esc(L.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" src="${ytSrc(L, fr.a, 1)}"></iframe>
        <div class="vp"><img class="vp-poster" alt="" src="https://i.ytimg.com/vi/${esc(L.yt)}/hq720.jpg"><div class="vp-click"></div>
          <button class="vp-big" type="button" aria-label="Смотреть">${vIc(VIC.play, 34)}</button><div class="vp-raw" hidden>Нажми на видео ещё раз</div>
          <div class="vp-subs empty"><div class="vp-line"></div></div>
          <div class="vp-bar"><div class="vp-seek" role="slider" aria-label="Перемотка отрывка" tabindex="0"><div class="track"><div class="fill"></div></div><div class="knob"></div></div>
            <div class="vp-row"><button type="button" data-a="play" aria-label="Пуск или пауза">${vIc(VIC.play)}</button><button type="button" data-a="back" aria-label="Назад на 10 секунд">${vIc(VIC.back)}</button><button type="button" data-a="fwd" aria-label="Вперёд на 10 секунд">${vIc(VIC.fwd)}</button><span class="vp-time">0:00</span><span class="vp-sp"></span><button type="button" data-a="subs" aria-label="Субтитры" aria-pressed="true">${vIc(VIC.sub)}</button><button type="button" data-a="fs" aria-label="На весь экран">${vIc(VIC.fs)}</button></div></div></div>
        <div class="vk-gvo" hidden><img src="img/pip_happy.webp" alt=""><b>Тема разобрана</b><span>В уроке ещё ${rest} мин: примеры и упражнения.</span><div class="btns"><a class="btn small primary" href="#vk-${L.key}@${fr.b | 0}" data-vko="${L.key}">Смотреть урок дальше</a><button class="btn small" type="button" data-again>Ещё раз</button></div></div></div>
        <div class="vk-gvr"><span class="tiny muted">Отрывок ${fmtT(fr.a)}–${fmtT(fr.b)} из урока ${kLabel(L.key)}</span><a class="vk-gvm" href="#vk-${L.key}@${fr.a | 0}" data-vko="${L.key}">Открыть урок целиком →</a></div>`;
      miniPlayer(v, L, fr); setTimeout(() => v.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 80);
    });
  }
  /* отрывок урока по теме: пункт конспекта, в заголовке или тексте которого есть слова из названия темы */
  function fragOf(L, j, t) {
    const N = j && j.notes, i = N ? N.findIndex(n => (n.tg || []).includes(t)) : -1;
    if (i >= 0) { let k = i; while (k + 2 < N.length && (N[k + 1].tg || []).includes(t) && N[k + 2].t - N[i].t <= 300) k++;   /* соседние пункты той же темы — вместе, но отрывок не длиннее 5 минут */ const a = N[i].t | 0, b = k + 1 < N.length ? N[k + 1].t | 0 : L.dur; return { a, b: Math.min(L.dur, Math.max(b, a + 45)), exact: 1 } }
    const sg = j && j.notes ? segsOf(L, j) : []; if (!sg.length) return { a: 0, b: Math.min(L.dur, 300) };
    const T = IX.tags[t] || [], ws = [...new Set(((T[0] || '') + ' ' + (T[1] || '')).toLowerCase().match(/[a-zäöüßа-яё]{4,}/g) || [])];
    let best = 0, bs = 0;
    sg.forEach((x, k) => { const nt = j.notes[x.i] || {}, h = String(x.h || '').toLowerCase(), txt = (nt.x || '').toLowerCase(); let sc = 0; ws.forEach(w => { if (h.includes(w)) sc += 3; else if (txt.includes(w)) sc += 1 }); if (sc > bs) { bs = sc; best = k } });
    return { a: sg[best].a | 0, b: Math.min(L.dur, Math.max(sg[best].b, sg[best].a + 45)) };
  }
  /* свой маленький плеер отрывка (тот же вид, что у плеера урока): перемотка только внутри отрывка, субтитры, в конце — совет открыть урок целиком */
  function miniPlayer(v, L, fr) {
    const box = $('.vk-video', v), f = $('iframe', v), vp = $('.vp', v), seek = $('.vp-seek', vp), ov = $('.vk-gvo', v), len = Math.max(1, fr.b - fr.a);
    let cur = fr.a, st = -1, done = false, si = 0, subOn = LS.get('vksub') !== '0', idleT = 0, playT = 0, n = 0;
    const post = o => { try { f.contentWindow.postMessage(JSON.stringify(o), '*') } catch (e) { } }, cmd = (func, args = []) => post({ event: 'command', func, args });
    const playing = () => st === 1 || st === 3;
    const wake = () => { vp.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => { if (playing() && ov.hidden && vp.isConnected) vp.classList.add('idle') }, 2800) };
    const ui = () => {
      const pr = Math.max(0, Math.min(1, (cur - fr.a) / len)) * 100;
      $('.fill', vp).style.width = pr + '%'; $('.knob', vp).style.left = pr + '%';
      $('.vp-time', vp).textContent = fmtT(Math.max(0, Math.min(len, cur - fr.a))) + ' / ' + fmtT(len);
      $('[data-a="play"]', vp).innerHTML = vIc(playing() ? VIC.pause : VIC.play);
      $('[data-a="subs"]', vp).setAttribute('aria-pressed', subOn ? 'true' : 'false'); $('[data-a="subs"]', vp).hidden = !fr.subs;
      $('.vp-big', vp).hidden = playing() || !ov.hidden;
      if (playing()) { const po = $('.vp-poster', vp); if (po) po.remove(); vp.classList.remove('raw'); $('.vp-raw', vp).hidden = true; clearTimeout(playT) } else vp.classList.remove('idle');
      const sb = $('.vp-subs', vp); let line = '';
      if (fr.subs && subOn && ov.hidden) { const S = fr.subs, t = cur * 10; let i = si; if (i >= S.length || S[i][0] > t) i = 0; while (i + 1 < S.length && S[i + 1][0] <= t) i++; si = i; if (S[i] && S[i][0] <= t && t < S[i][1] + 4) line = S[i][2] }
      if (sb.dataset.t !== line) { sb.dataset.t = line; sb.classList.toggle('empty', !line); $('.vp-line', sb).innerHTML = subHtml(line) }
    };
    const end = () => { if (done) return; done = true; cmd('pauseVideo'); st = 2; cur = fr.b; if (document.fullscreenElement === box) document.exitFullscreen(); ov.hidden = false; ui() };
    const seekTo = t => { t = Math.max(fr.a, Math.min(fr.b - 1, t)); cur = t; cmd('seekTo', [t, true]); ui() };
    const play = () => { cmd('playVideo'); clearTimeout(playT); playT = setTimeout(() => { if (!playing() && vp.isConnected) { vp.classList.add('raw'); $('.vp-raw', vp).hidden = false } }, 1800) };
    const toggle = () => { if (!ov.hidden) return; if (playing()) cmd('pauseVideo'); else play(); wake() };
    const hs = setInterval(() => { if (!f.isConnected || ++n > 40) return clearInterval(hs); post({ event: 'listening', id: 'vkg', channel: 'widget' }) }, 700);
    const h = e => {
      if (!f.isConnected) return off();
      if (e.source !== f.contentWindow) return; let d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data } catch (er) { return }
      const inf = d && d.info; if (!inf) return; clearInterval(hs);
      if (inf.playerState != null && !done) st = inf.playerState;
      if (inf.currentTime != null && !done) { cur = inf.currentTime; if (cur >= fr.b - .3 || st === 0) return end(); if (cur < fr.a - 3) cmd('seekTo', [fr.a, true]) }
      ui();
    };
    const off = () => { removeEventListener('message', h); clearInterval(hs); clearTimeout(idleT); clearTimeout(playT) };
    v._off = off; addEventListener('message', h);
    if (matchMedia('(hover: none), (pointer: coarse)').matches) vp.classList.add('raw');   /* на телефоне первый тап должен попасть в сам YouTube, иначе видео не стартует */
    $('.vp-click', vp).onclick = toggle; $('.vp-big', vp).onclick = toggle; box.onpointermove = wake; box.onpointerdown = wake;
    $('.vp-row', vp).onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a; wake();
      if (a === 'play') toggle(); else if (a === 'back') seekTo(cur - 10); else if (a === 'fwd') seekTo(cur + 10);
      else if (a === 'subs') { subOn = !subOn; LS.set('vksub', subOn ? '1' : '0'); ui() }
      else if (a === 'fs') vkFs(box) };
    
    const frac = e => { const r = seek.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) };
    let drag = false;
    seek.onpointerdown = e => { if (!ov.hidden) return; drag = true; try { seek.setPointerCapture(e.pointerId) } catch (er) { } seekTo(fr.a + frac(e) * len) };
    seek.onpointermove = e => { if (drag) seekTo(fr.a + frac(e) * len) };
    seek.onpointerup = seek.onpointercancel = () => { drag = false };
    box.onkeydown = e => { if (!ov.hidden) return; if (e.key === ' ' || e.key === 'k') { e.preventDefault(); toggle() } else if (e.key === 'ArrowLeft') { e.preventDefault(); seekTo(cur - 5) } else if (e.key === 'ArrowRight') { e.preventDefault(); seekTo(cur + 5) } };
    $('[data-again]', ov).onclick = () => { done = false; ov.hidden = true; seekTo(fr.a); play() };
    ui();
  }
  const EXAMS = ['Goethe A1', 'Goethe A2', 'Goethe B1', 'Goethe B2', 'Goethe C1', 'telc A1', 'telc A2', 'telc B1', 'telc B2', 'telc C1', 'DTZ A2–B1', 'telc B1·B2 Beruf', 'ÖSD B1', 'ÖSD B2', 'Einbürgerungstest'];
  const EXK = () => 'dvexam:' + nkey(NICK);
  const exGet = () => { try { return JSON.parse(LS.get(EXK()) || 'null') } catch (e) { return null } };
  const dayOfTs = ts => Math.floor((ts - new Date(ts).getTimezoneOffset() * 6e4) / 864e5);
  function p2Render(wl, l) {
    const hero = $('#app > .hero'); if (location.hash !== '#me' || !hero || $('#app .vk-p2')) return;
    const sync = $('.sync', hero), lvl = (() => { try { return wcLast() || '' } catch (e) { return '' } })();
    const td = today(), g = goalGet(), st = g.last >= td - 1 ? g.st || 0 : 0;
    const MN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
    let ex = 0; Object.entries(P).forEach(([id, v]) => { if (v && v.done && /^\d+$/.test(id)) ex++ });
    const aw = [[st >= 7, 'ui_flame', 'Неделя подряд', `${Math.min(st, 7)} / 7`], [l > 0, 'ui_win', 'Первый урок', l ? 'сдан' : 'впереди'], [ex >= 100, 'ui_star', '100 заданий', `${Math.min(ex, 100)} / 100`]];
    const exH = () => { const e = exGet(); if (!e || !e.n) return `<button class="vk-p2x empty" type="button" id="p2ex"><img src="img/ui_win.webp" alt=""><div class="grow"><b>Мой экзамен</b><span>Выбери экзамен и дату, Пип посчитает дни</span></div><span class="go">Выбрать</span></button>`;
      const dt = e.d ? new Date(e.d + 'T12:00') : null, left = dt ? Math.ceil((dt - Date.now()) / 864e5) : null, lc = (e.n.match(/[ABC][12]/) || [''])[0];
      return `<button class="vk-p2x" type="button" id="p2ex">${lc ? `<img src="img/lc_${lc.toLowerCase()}.webp" alt="${lc}">` : '<img src="img/ui_win.webp" alt="">'}<div class="grow"><b>${esc(e.n)}</b><span>${dt ? `Экзамен ${dt.getDate()} ${MN[dt.getMonth()]}` : 'Дата не выбрана'}</span></div>${left != null && left >= 0 ? `<div class="d">${left}<small>${ru(left, 'день', 'дня', 'дней')}</small></div>` : ''}</button>` };
    const box = mkEl(`<div class="vk-p2wrap"><div class="vk-p2"><div class="av"><img src="img/pip_happy.webp" alt=""></div><div class="grow"><b>${esc(NICK)}</b><span>${sync ? esc(sync.textContent) : ''}</span><div class="ch">${lvl ? `<i>${lvl}</i>` : ''}${wl ? `<i>${nf(wl)} ${ru(wl, 'слово', 'слова', 'слов')}</i>` : ''}${st ? `<i>${st} ${ru(st, 'день', 'дня', 'дней')} подряд</i>` : ''}</div></div></div>
      <div id="p2exw">${exH()}</div>
      ${weekCard(st)}
      <div class="sec-title">Награды</div><div class="vk-p2a">${aw.map(([on, ic, t, s2]) => `<div class="${on ? '' : 'off'}"><img src="img/${ic}.webp" alt=""><b>${t}</b><span>${s2}</span></div>`).join('')}</div>
      <button class="vk-p2s" type="button" id="p2snd" role="switch" aria-checked="${SND.on()}"><b>Звуки на сайте</b><span>Верный ответ, ошибка, итог теста</span><i></i></button></div>`);
    hero.replaceWith(box);
    { const sw = $('#p2snd'); if (sw) sw.onclick = () => { const v = !SND.on(); SND.set(v); sw.setAttribute('aria-checked', v); if (v) SND.play('right') } }
    const bind = () => { const b = $('#p2ex'); if (b) b.onclick = () => { const e = exGet() || {}, w = $('#p2exw');
      w.innerHTML = `<div class="vk-p2f"><label>Экзамен<select id="p2n">${EXAMS.map(n => `<option${n === e.n ? ' selected' : ''}>${n}</option>`).join('')}</select></label><label>Дата<input type="date" id="p2d" value="${e.d || ''}"></label><div class="btns"><button class="btn primary" type="button" id="p2s">Сохранить</button>${e.n ? '<button class="btn" type="button" id="p2r">Убрать</button>' : ''}<button class="btn" type="button" id="p2c">Отмена</button></div></div>`;
      $('#p2s').onclick = () => { LS.set(EXK(), JSON.stringify({ n: $('#p2n').value, d: $('#p2d').value })); w.innerHTML = exH(); bind() };
      $('#p2c').onclick = () => { w.innerHTML = exH(); bind() }; const r = $('#p2r'); if (r) r.onclick = () => { LS.del(EXK()); w.innerHTML = exH(); bind() } } };
    bind();
  }
  function profileStats() {
    const ent = Object.entries(P).filter(([id]) => id[0] === 'v');
    const wl = ent.filter(([id, v]) => id.startsWith('vc') && v.done && v.s >= LEARNED).length;
    const l = ent.filter(([id, v]) => id.startsWith('vq') && v.done).length, w = ent.filter(([id, v]) => id.startsWith('vw') && v.done).length, e = ent.filter(([id, v]) => id.startsWith('vx') && !v.done && v.s).length;
    queueMicrotask(() => { try { p2Render(wl, l) } catch (e) { } });
    if (!l && !w && !wl) return '';
    return `<div class="sec-title">Видеокурс</div><div class="stats"><div><b>${nf(w)}</b><span>видео просмотрено</span></div><div><b>${nf(l)}</b><span>уроков сдано</span></div><div><b>${nf(e)}</b><span>ошибок в повторе</span></div>${wl ? `<div><b>${nf(wl)}</b><span>слов выучено</span></div>` : ''}</div>`;
  }

  /* ---------- WORD CARDS: колоды автора по уровням (vk/wc.wasm, vk/wc_<LV>.wasm), интервальный повтор.
     Прогресс: vc<LV>.<n> — done: видел, s: коробка 0–6, t: день следующего показа (дни от 1970 по местному времени). ---------- */
  const WLV = ['A0', 'A1', 'A2', 'B1', 'B2', 'C1'];
  const WOF = { A00: 'A0', A0: 'A0', A1: 'A1', A2: 'A2', B1: 'B1', B2: 'B2', C1: 'C1' };
  const IV = [0, 1, 3, 7, 14, 30, 60], WC_N = 20, WC_NEW = 10, LEARNED = 3;
  const POSN = { n: 'сущ.', v: 'глагол', adj: 'прил.', adv: 'нареч.', pron: 'местоим.', prep: 'предлог', konj: 'союз', num: 'числит.', phr: 'фраза', other: '' };
  let WCI = null, WCIP = null; const WCD = {};
  const wcIdx = () => WCIP || (WCIP = gz('vk/wc.wasm').then(j => WCI = j).catch(e => { WCIP = null; throw e }));
  /* 03.12 готовые ассоциации к словам (по уровню), своя важнее */
  const MNS = {}, mnsLoad = lv => (lv !== 'A0' ? Promise.resolve(null) : fetch('data/wc_mn_' + lv + '.json')).then(r => r && r.ok ? r.json() : {}).catch(() => ({})).then(j => MNS[lv] = j || {});
  const wcDeck = lv => WCD[lv] || (WCD[lv] = Promise.all([gz('vk/wc_' + lv + '.wasm'), MNS[lv] ? 0 : mnsLoad(lv)]).then(([a]) => a.map(r => ({ lv, n: r[0], de: r[1], pl: r[2], pos: r[3], ru: r[4], ex: r[5], exru: r[6], forms: r[7], t: r[8], les: r[9] || [], fr: r[10] || 99999 }))).catch(e => { delete WCD[lv]; throw e }));
  const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
  const wid = w => 'vc' + w.lv + '.' + w.n;
  const wst = w => { const p = pr(wid(w)); return p && p.done ? p : null };
  const isDue = w => { const p = wst(w); return !!p && p.t <= today() };
  const isLearned = w => { const p = wst(w); return !!p && p.s >= LEARNED };
  const wStats = d => { let seen = 0, due = 0, ln = 0; const td = today(); for (const w of d) { const p = wst(w); if (!p) continue; seen++; if (p.t <= td) due++; if (p.s >= LEARNED) ln++ } return { all: d.length, seen, due, ln, fresh: d.length - seen } };
  const nw = w => String(w || '').trim().replace(/^(der|die|das|sich)\s+/i, '').replace(/\s*\(.*?\)/g, '').toLowerCase().replace(/^[\s.,!?]+|[\s.,!?]+$/g, '');
  const noDot = t => String(t || '').replace(/\.\s*$/, '');
  const artOf = de => (de.match(/^(der|die|das)\s/) || [])[1] || '';
  const wDe = de => { const a = artOf(de); return a ? `<span style="color:${ART_C[a]}">${a}</span> ${esc(de.slice(a.length + 1))}` : esc(de) };
  const wMeta = w => [w.pos === 'n' ? (w.pl === 'Pl.' ? 'только мн. ч.' : w.pl && w.pl !== '-' ? 'мн. ' + w.pl : w.pl === '-' ? 'без мн. ч.' : '') : '', w.forms].filter(Boolean).join(' · ');
  const ytAt = (lv, t) => WCI && WCI[lv] && WCI[lv].yt ? `https://www.youtube.com/watch?v=${WCI[lv].yt}&t=${Math.max(0, (t | 0) - 2)}s` : '';
  const wcMode = () => { const v = LS.get('dv_wcdir'); return v === 'de' || v === 'ru' ? v : 'mix' };
  const wcDir = () => wcMode() === 'ru' ? 'ru' : 'de';
  /* 03.12, по статье о кривой забывания: новое слово повторить через 15 минут и через час в тот же день */
  const SD_AT = [15, 60];
  const sdKey = () => 'vkwsd:' + nkey(NICK);
  const sdGet = () => { try { const o = JSON.parse(LS.get(sdKey()) || 'null'); if (o && o.d === today()) return o.L || [] } catch (e) { } return [] };
  const sdSet = L => LS.set(sdKey(), JSON.stringify({ d: today(), L }));
  const sdAdd = id => { const L = sdGet(); if (!L.some(x => x.id === id)) { L.push({ id, at: Date.now(), st: 0 }); sdSet(L) } };
  const sdReady = L => L.filter(x => x.st < SD_AT.length && Date.now() >= x.at + SD_AT[x.st] * 6e4);
  const sdNext = L => { const t = L.filter(x => x.st < SD_AT.length).map(x => x.at + SD_AT[x.st] * 6e4); return t.length ? Math.min(...t) : 0 };
  /* своя ассоциация к слову (мнемоника), хранится на устройстве */
  const mnKey = () => 'vkwmn:' + nkey(NICK);
  const mnAll = () => { try { return JSON.parse(LS.get(mnKey()) || '{}') || {} } catch (e) { return {} } };
  const mnSet = (id, t) => { const m = mnAll(); if (t) m[id] = t; else delete m[id]; LS.set(mnKey(), JSON.stringify(m)) };
  const IC_BULB = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 18h5M10.5 21h3M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3z"/></svg>';
  const mnSug = w => (MNS[w.lv] || {})[w.n] || '';
  const mnInner = (w, op) => { const t = mnAll()[wid(w)], g = mnSug(w); return !op && (t || g) ? `<button class="vk-mna" type="button" data-mnr>${IC_BULB}<span>Показать ассоциацию</span></button>` : !t && g ? `<button class="vk-mnv vk-mns" type="button" data-mn aria-label="Ассоциация, нажми, чтобы изменить">${IC_BULB}<span>${esc(g)}</span></button>` : t ? `<button class="vk-mnv" type="button" data-mn aria-label="Изменить ассоциацию">${IC_BULB}<span>${esc(t)}</span></button>` : `<button class="vk-mna" type="button" data-mn>${IC_BULB}<span>Своя ассоциация</span></button>` };
  const mnH = w => `<div class="vk-mn">${mnInner(w)}</div>`;
  function mnBind(root, w) { $$('.vk-mn', root).forEach(box => { const r = $('[data-mnr]', box); if (r) { r.onclick = e => { e.stopPropagation(); box.innerHTML = mnInner(w, 1); mnBind(box.parentElement, w) }; return } const b = $('[data-mn]', box); if (!b) return; b.onclick = e => { e.stopPropagation();
      box.innerHTML = `<form class="vk-mnf" autocomplete="off"><input class="field" type="text" maxlength="120" placeholder="Например: weather похоже на «ветер»" aria-label="Своя ассоциация" enterkeyhint="done"><button class="btn small primary" type="submit">Сохранить</button></form>`;
      const f = $('form', box), inp = $('input', f); inp.value = mnAll()[wid(w)] || mnSug(w);
      ['keydown', 'pointerdown', 'pointerup', 'click'].forEach(t => f.addEventListener(t, ev => ev.stopPropagation()));
      f.onsubmit = ev => { ev.preventDefault(); mnSet(wid(w), inp.value.trim().slice(0, 120)); box.innerHTML = mnInner(w, 1); mnBind(box.parentElement, w) };
      setTimeout(() => inp.focus({ preventScroll: true }), 30) } }) }

  async function allDecks() { await wcIdx(); const out = {}; for (const lv of WLV) if (WCI[lv]) out[lv] = await wcDeck(lv); return out }
  const WCAP_K = () => 'dvcap:' + nkey(NICK);
  const wcCapSt = () => { let c = {}; try { c = JSON.parse(LS.get(WCAP_K()) || '{}') || {} } catch (e) { } return c };
  /* cap на сегодня: считается один раз при первом заходе за день, до первого занятия (поэтому смотрим last из цели до dayMark) */
  const wcInit = () => { const td = today(); let c = wcCapSt(); if (c.d !== td) { const g = goalGet(), away = g.last ? td - g.last : 0; c = { d: td, n: 0, back: away > 3 ? 1 : 0 }; LS.set(WCAP_K(), JSON.stringify(c)) } return c };
  function wcCap(due) { const c = wcInit(); if (!c.back && c.big == null) { c.big = due > 50 ? 1 : 0; LS.set(WCAP_K(), JSON.stringify(c)) }
    c.cap = c.back ? 15 : c.big ? 30 : 0; return c.cap ? Math.min(due, Math.max(0, c.cap - c.n)) : due }
  const wcCapHit = () => { const c = wcCapSt(); if (c.d === today()) { c.n = (c.n || 0) + 1; LS.set(WCAP_K(), JSON.stringify(c)) } };
  async function wcDueTotal() { try { const ds = await allDecks(); return wcCap(Object.values(ds).reduce((a, d) => a + wStats(d).due, 0)) } catch (e) { return 0 } }

  async function viewWC() {
    let ds; try { ds = await allDecks() } catch (e) { return fail('vk-w') }
    if (location.hash !== '#vk-w') return;
    const st = Object.fromEntries(Object.entries(ds).map(([lv, d]) => [lv, wStats(d)]));
    const dueAll = Object.values(st).reduce((a, s) => a + s.due, 0), due = wcCap(dueAll), capC = Object.assign(wcCapSt(), { cap: wcCapSt().back ? 15 : wcCapSt().big ? 30 : 0 }), ln = Object.values(st).reduce((a, s) => a + s.ln, 0), all = Object.values(st).reduce((a, s) => a + s.all, 0);
    const g = goalGet(), lern = Object.values(st).reduce((a, s) => a + s.seen - s.ln, 0), lastLv = LS.get('vkwclv:' + nkey(NICK)), goHref = due ? '#vk-w-all-go' : '#vk-w-' + (st[lastLv] ? lastLv : WLV.find(l => st[l] && st[l].fresh) || 'A1') + '-go';
    const sdL = sdGet(), sdR = sdReady(sdL).length, sdN = sdNext(sdL), sdM = sdN ? Math.max(1, Math.ceil((sdN - Date.now()) / 6e4)) : 0;
    const qkH = sdR ? `<a class="item vk-qk on" href="#vk-w-quick"><img class="ic" src="img/ui_review.webp" alt=""><div class="grow"><div class="t">Быстрый повтор</div><div class="s">${sdR} ${ru(sdR, 'новое слово', 'новых слова', 'новых слов')} · около минуты</div></div><div class="r">${IC.chev}</div></a>`
      : sdM ? `<div class="item vk-qk"><img class="ic" src="img/ui_review.webp" alt=""><div class="grow"><div class="t">Быстрый повтор через ${sdM} мин</div><div class="s">Новые слова лучше повторить в тот же день</div></div></div>` : '';
    clearTimeout(viewWC.t); if (!sdR && sdN) viewWC.t = setTimeout(() => { if (location.hash === '#vk-w') viewWC() }, Math.min(sdN - Date.now() + 800, 36e5));
    const top = Object.values(ds).flat().filter(w => w.fr < 99999).sort((a, b) => a.fr - b.fr).slice(0, 2000), tk = top.filter(isLearned).length;
    const topH = top.length >= 2000 ? `<div class="vk-top"><div class="h"><b>2000 самых частых слов</b><span><b>${nf(tk)}</b> / 2000</span></div><div class="bar thin"><i style="width:${tk / 20}%"></i></div><div class="s">Это около 80% живой речи</div></div>` : '';
    const backH = capC.back && dueAll ? `<div class="vk-back"><img src="img/pip_happy.webp" alt=""><div class="grow"><div class="t">С возвращением!</div><div class="s">${!due ? 'На сегодня хватит. Остальные слова разложены на следующие дни.' : dueAll > due ? `Начнём с ${due} самых важных слов. Остальные ${nf(dueAll - due)} разложим на следующие дни.` : `Повторим ${due} ${ru(due, 'слово', 'слова', 'слов')}, которые тебя ждали. Это пара минут.`}</div></div></div>` : capC.cap && dueAll > due ? `<div class="vk-back sm"><div class="grow"><div class="s">Сегодня ${capC.cap} повторов. Остальные ${nf(dueAll - due)} разложены на следующие дни, чтобы не было завала.</div></div></div>` : '';
    $('#app').innerHTML = topbar('', 'Карточки слов') + backH + `
    <div class="vk-goal"><div class="vk-gf${g.n >= GOAL ? ' on' : ''}" style="--p:${Math.min(100, g.n / GOAL * 100)}%"><img src="img/pip_fire.webp" alt=""></div><div class="grow"><div class="t">${g.n >= GOAL ? 'Цель на сегодня выполнена' : 'Цель на сегодня'}</div><div class="s"><b>${Math.min(g.n, GOAL)} / ${GOAL}</b> верных ответов${g.st ? ` · ${g.st} ${ru(g.st, 'день', 'дня', 'дней')} подряд` : ''}</div><div class="vk-gsel" role="group" aria-label="Цель в день">${[5, 10, 20].map(n => `<button type="button" data-goaln="${n}" class="${n === GOAL ? 'on' : ''}" aria-pressed="${n === GOAL}">${n}</button>`).join('')}</div></div></div>
    <div class="vk-gst"><div class="a"><b>${nf(due)}</b><span>повторить</span></div><div class="b"><b>${nf(lern)}</b><span>учу</span></div><div class="c"><b>${nf(ln)}</b><span>выучено</span></div></div>
    ${qkH}${(() => { const sn = Object.values(st).reduce((a, x) => a + x.seen, 0); return sn ? `<a class="item" href="#vk-w-radio"><img class="ic" src="img/ui_listen.webp" alt=""><div class="grow"><div class="t">Слушать в дороге</div><div class="s">Пип читает твои слова, ты повторяешь вслух</div></div><div class="r">${IC.chev}</div></a>` : '' })()}${topH}
    <a class="btn primary block vk-gogo" href="${goHref}">${due ? 'Начать повтор' : 'Учить новые слова'}</a>
    <div class="vk-modes"><a class="vk-mode" href="#vk-w-gap" style="--t:#fff4cf"><div class="im"><img src="img/ic_gap.webp" onerror="this.onerror=null;this.src='img/ic_puzzle.webp'" alt=""></div><div class="tx"><b>Вставь слово</b><span>Тест на пропуск</span></div></a><a class="vk-mode" href="#vk-w-listen" style="--t:#e7eefc"><div class="im"><img src="img/ui_listen.webp" alt=""></div><div class="tx"><b>Слушать</b><span>Слово и пример</span></div></a></div>
    <a class="item" href="#dict" style="margin-top:12px"><img class="ic" src="img/ic_notiz.webp" alt=""><div class="grow"><div class="t">Мои слова</div><div class="s">Слова, которые ты сохранил сам</div></div><div class="r">${IC.chev}</div></a>
    <div class="sec-title">Уровни</div>
    <div class="vk-lvls">${WLV.filter(lv => st[lv]).map(lv => { const s = st[lv]; return `<a class="xtile" href="#vk-w-${lv}-go" style="--c:${LVBG[lv]};background:${LVBG[lv]}"><div class="lg"><img class="vk-lc" src="img/lc_${lv.toLowerCase()}.webp" alt="${lv}"></div><div class="xn">${s.seen ? `Выучено ${nf(s.ln)}` : 'Не начато'}</div><div class="s vk-cn"><b>${nf(s.all)}</b><span>${ru(s.all, 'слово', 'слова', 'слов')}</span></div>${s.due ? `<div class="s">повтор ${nf(s.due)}</div>` : ''}${s.seen ? `<div class="bar thin" style="margin-top:auto"><i style="width:${pct(s.ln, s.all)}%"></i></div>` : ''}</a>` }).join('')}
    ${WLV.filter(lv => !st[lv]).map(lv => `<div class="xtile vk-soon" style="--c:${LVBG[lv]};background:${LVBG[lv]}"><div class="lg"><img class="vk-lc" src="img/lc_${lv.toLowerCase()}.webp" alt="${lv}"></div><div class="xn">Скоро</div></div>`).join('')}</div>
    <p class="tiny muted" style="margin-top:22px">Частотность слов: wordfreq (CC BY-SA 4.0). Озвучка: Piper, голос Thorsten.</p>`;
    scrollTo(0, 0);
  }

  async function viewWCLevel(lv, flt) {
    let d; try { await wcIdx(); d = await wcDeck(lv) } catch (e) { return location.hash.startsWith('#vk-w-' + lv) ? fail() : undefined }
    if (!location.hash.startsWith('#vk-w-' + lv)) return;
    const s = wStats(d), I = WCI[lv] || {}, nNew = Math.min(WC_NEW, s.fresh), nDue = Math.min(WC_N, s.due);
    const F = flt || 'all', FL = { all: ['Все', () => true], new: ['Новые', w => !wst(w)], learn: ['Учу', w => wst(w) && !isLearned(w)], ok: ['Выучено', isLearned] };
    $('#app').innerHTML = topbar('vk-w', 'Слова ' + lv) + `
    <div class="vk-whead"><img class="vk-lvi big" src="img/lc_${lv.toLowerCase()}.webp" alt="${lv}"><div class="grow"><h2 class="vk-h" style="margin:0">${nf(s.all)} ${ru(s.all, 'слово', 'слова', 'слов')} уровня ${lv}</h2><div class="small muted">${I.dup ? `${nf(I.dup)} ${ru(I.dup, 'слово', 'слова', 'слов')} из прошлых уровней убрано · ` : ''}выучено ${nf(s.ln)} из ${nf(s.all)}</div><div class="bar thin" style="margin-top:6px"><i style="width:${pct(s.ln, s.all)}%"></i></div></div></div>
    <div class="start${!nDue && !nNew ? ' done' : ''}" style="margin-top:14px"><img src="img/${nDue ? 'ui_review' : !nNew ? 'pip_fire' : 'ui_review'}.webp" alt=""><div class="grow"><b>${nDue || nNew ? 'Карточки на сегодня' : 'На сегодня всё'}</b><div class="small muted">${nDue || nNew ? [nDue ? `${nDue} на повтор` : '', nNew && nDue < WC_N ? `${Math.min(nNew, WC_N - nDue)} ${ru(Math.min(nNew, WC_N - nDue), 'новое', 'новых', 'новых')}` : ''].filter(Boolean).join(' + ') : 'Новые слова уровня кончились, а повтор будет завтра. Можно пройти выученные ещё раз.'}</div></div><div class="btns"><a class="btn primary" href="#vk-w-${lv}-go">${nDue || nNew ? 'Учить' : 'Пройти ещё раз'}</a></div></div>
    <div class="vk-wtools"><div class="tabs" id="vkwf" role="tablist">${Object.entries(FL).map(([k, [t]]) => `<button type="button" role="tab" aria-selected="${k === F}" data-f="${k}" class="${k === F ? 'on' : ''}">${t}</button>`).join('')}</div><input class="field" id="vkwq" type="search" placeholder="Найти слово или перевод" aria-label="Найти слово или перевод" autocomplete="off" spellcheck="false"></div>
    <div class="list" id="vkwl"></div>
    <div class="btns" style="margin-top:14px">${I.yt ? `<a class="btn" href="https://www.youtube.com/watch?v=${I.yt}" target="_blank" rel="noopener">Видео-тренажёр на YouTube</a>` : ''}<a class="btn" href="#vk-${lv === 'A0' ? 'A0' : lv}">Видеоуроки ${lv}</a></div>`;
    const draw = () => { const q = wFold($('#vkwq').value || ''), f = FL[F][1];
      const L = d.filter(w => f(w) && (!q || wFold(w.de).includes(q) || w.ru.toLowerCase().includes(q)));
      $('#vkwl').innerHTML = L.length ? L.slice(0, 400).map(w => { const p = wst(w), m = wMeta(w); return `<div class="dw vk-wr"><span class="vk-box b${p ? Math.min(p.s, 6) : 'n'}" title="${p ? (isLearned(w) ? 'выучено' : 'учу') : 'новое'}"></span><div class="grow"><div class="w" lang="de">${wDe(w.de)}${m ? ` <span class="muted small">· ${esc(m)}</span>` : ''}</div><div class="tr">${esc(w.ru)}</div>${w.ex ? `<div class="ex"><span lang="de">${esc(noDot(w.ex))}</span><br><span class="vk-exru">${esc(noDot(w.exru))}</span></div>` : ''}${false && w.les.length ? `<div class="ex">В уроках: ${w.les.map(k => `<a href="#vk-${k}">${kLabel(k)}</a>`).join(', ')}</div>` : ''}</div>${sayBtn(w.de)}</div>` }).join('') + (L.length > 400 ? `<p class="tiny muted">Показаны первые 400 из ${nf(L.length)}. Уточни поиск.</p>` : '') : '<p class="muted small">Ничего не нашлось.</p>' };
    $('#vkwf').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; $$('#vkwf button').forEach(x => x.classList.toggle('on', x === b)); flt = b.dataset.f; viewWCLevel(lv, flt) };
    $('#vkwq').oninput = draw; draw(); if (!flt) scrollTo(0, 0);
  }

  let WIMG = null, WEMO = {};
  const wJson = u => fetch(u, { cache: 'no-cache' }).then(r => r.ok ? r.json() : {}).catch(() => ({}));
  /* на артефакте иконки лежат одним файлом vk/wemo.wasm (tools/pack_wemo.py), на своём хостинге — отдельными файлами */
  const WPK = { idx: null, buf: null, url: {} };
  const wimgLoad = () => WIMG ? Promise.resolve(WIMG) : Promise.all([wJson('vk/wimg.json'), wJson('vk/wemo.json'), wJson('vk/wemo_pack.json')]).then(([j, e, pk]) => {
    WIMG = {}; for (const [lv, a] of Object.entries(j || {})) WIMG[lv] = new Set(a); WEMO = e || {};
    if (!pk || !Object.keys(pk).length) return WIMG;
    WPK.idx = pk; const got = fetch('vk/wemo.wasm').then(r => { if (!r.ok) throw 0; return r.arrayBuffer() }).then(b => { WPK.buf = b }).catch(() => { WPK.idx = null });
    return Promise.race([got, new Promise(r => setTimeout(r, 4000))]).then(() => WIMG) });
  const wemoSrc = e => { if (!WPK.idx) return 'vk/wemo/' + esc(e) + '.webp'; const r = WPK.idx[e]; if (!r || !WPK.buf) return '';
    return WPK.url[e] || (WPK.url[e] = URL.createObjectURL(new Blob([WPK.buf.slice(r[0], r[0] + r[1])], { type: 'image/webp' }))) };
  const wSrc = w => { if (!WIMG || !w.lv) return ['', 0]; const e = WEMO[w.lv] && WEMO[w.lv][w.n], ph = WIMG[w.lv] && WIMG[w.lv].has(w.n); if (!e && !ph) return ['', 0];
    return [e ? wemoSrc(e) : 'vk/wimg/' + w.lv + '/' + w.n + '.webp', e ? 1 : 0] };
  const wImg = w => { const [src, e] = wSrc(w); if (!src) return '';
    return `<div class="fc-img vk-wim${e ? ' emo' : ''}"><img src="${src}" alt="" decoding="sync" onerror="this.parentNode.remove()"></div>` };
  const wPre = ws => ws.map(w => { const u = wSrc(w)[0]; if (!u) return null; const im = new Image(); im.decoding = 'async'; im.src = u; return im });
  /* ---------- карточки 03.12 (по образцу разбора Duocards): направление вперемешку, слово выделено в примере,
     подсказка со стрелками на обороте, ввод ответа с клавиатуры, сопоставление пар между карточками, дневная цель ---------- */
  const hlFold = s => String(s || '').toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss').replace(/ё/g, 'е');
  /* основы слова для поиска в примере: у глагола без -en/-n, у остального без последней буквы; короткие только целиком */
  const stemsOf = (txt, ru) => { const out = [];
    for (let t of String(txt || '').replace(/\(.*?\)/g, ' ').split(/[\s,;\/]+/)) { t = hlFold(t).replace(ru ? /[^а-я]/g : /[^a-z]/g, '');
      if (!t || /^(der|die|das|den|dem|des|ein|eine|sich|etw|jdn|jdm|zu|и|в|на|с|о|по|к|у|за)$/.test(t)) continue;
      if (t.length <= 3) { out.push({ s: t, x: 1 }); continue }
      const s = !ru && /en$/.test(t) && t.length > 4 ? t.slice(0, -2) : !ru && /[en]$/.test(t) ? t.slice(0, -1) : ru ? t.slice(0, Math.max(3, t.length - 2)) : t.slice(0, Math.max(3, t.length - 1));
      out.push({ s, x: 0 }) }
    return out };
  const exHl = (ex, keys) => { if (!keys.length) return esc(ex); const parts = String(ex || '').split(/([A-Za-zÄÖÜäöüßА-Яа-яЁё]+)/);
    return parts.map((p, i) => { if (i % 2 === 0) return esc(p); const f = hlFold(p); return keys.some(k => k.x ? f === k.s : f.startsWith(k.s)) ? `<b class="vk-hl">${esc(p)}</b>` : esc(p) }).join('') };
  const exDe = w => exHl(noDot(w.ex), stemsOf(w.de + ' ' + (w.forms || ''), false));
  const exRu = w => exHl(noDot(w.exru), stemsOf(String(w.ru || '').split(/[;,]/)[0], true));
  /* проверка набранного ответа: без артикля, умлауты можно писать a/o/u, одна опечатка прощается */
  const tFold = s => hlFold(s).replace(/\(.*?\)/g, ' ').replace(/^\s*(der|die|das|sich)\s+/, '').replace(/[^a-zа-я0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const levD = (a, b) => { const m = a.length, n = b.length; if (Math.abs(m - n) > 2) return 9; let p = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c } return p[n] };
  const typOk = (ans, w, dir) => { const a = tFold(ans); if (!a) return false;
    const T = dir === 'de' ? String(w.ru || '').split(/[,;\/]| или /) : [w.de].concat(String(w.de).split(/\s*[,\/]\s*/));
    return T.some(t => { const b = tFold(t); return b && (a === b || (b.length >= 5 && levD(a, b) <= 1) || (b.length >= 10 && levD(a, b) <= 2)) }) };
  /* дневная цель: 10 верных карточек в день, огонёк и дни подряд. dv_goal = {d: день, n: верных, st: дней подряд, last: последний день с целью} */
  let GOAL = (() => { let n = 10; try { n = +localStorage.getItem('dv_goaln') } catch (e) { } return [5, 10, 20].includes(n) ? n : 10 })();
  const goalGet = () => { let g = {}; try { g = JSON.parse(LS.get('dv_goal') || '{}') || {} } catch (e) { } const td = today();
    if (g.d !== td) { g = { d: td, n: 0, st: g.last >= td - 1 ? g.st || 0 : 0, last: g.last || 0 } } return g };
  const goalAdd = () => { const g = goalGet(); g.n++; if (g.n === GOAL && g.last !== g.d) { g.st = (g.last === g.d - 1 ? g.st || 0 : 0) + 1; g.last = g.d } LS.set('dv_goal', JSON.stringify(g)); return g };
  /* день засчитан за любое занятие: ответ в задании или уроке (save), игра — серия растёт один раз в день */
  const dayMark = () => { try { wcInit() } catch (e) { } const g = goalGet(); if (g.last === g.d) return; g.st = (g.last === g.d - 1 ? g.st || 0 : 0) + 1; g.last = g.d; LS.set('dv_goal', JSON.stringify(g)); try { navDraw() } catch (e) { } };
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-goaln]'); if (!b) return; e.preventDefault(); GOAL = +b.dataset.goaln; LS.set('dv_goaln', GOAL); if (location.hash === '#vk-w') viewWC() });
  /* 03.12: аудио-режим «Слушать в дороге»: слово → пауза на повтор → перевод → слово ещё раз.
     Играет через один <audio> и Media Session, поэтому продолжает с заблокированным экраном. Перевод голосом (голос браузера) — только пока экран включён */
  const RD = { el: null, list: [], i: 0, on: false, tok: 0, res: null, sil: '', sil2: '', pz: 3, ru: true };
  const rdSil = sec => { const n = Math.round(8000 * sec), b = new ArrayBuffer(44 + n), v = new DataView(b), w = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)) };
    w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true); new Uint8Array(b, 44).fill(128);
    return URL.createObjectURL(new Blob([b], { type: 'audio/wav' })) };
  const rdClip = async t => { await auIdx(); const r = AU.idx && AU.idx[auKey(t)]; if (!r) return null; const buf = await auPack(r[0]); return URL.createObjectURL(new Blob([buf.slice(r[1], r[1] + r[2])], { type: 'audio/mpeg' })) };
  const rdAudio = (url, rate) => new Promise(ok => { const a = RD.el; RD.res = ok; a.src = url; a.preservesPitch = a.webkitPreservesPitch = true; a.defaultPlaybackRate = a.playbackRate = rate; a.onended = a.onerror = () => ok(); const pr = a.play(); if (pr && pr.catch) pr.catch(() => ok()) });
  const rdRu = t => new Promise(ok => { try { const ss = window.speechSynthesis; if (!ss) return ok(); const u = new SpeechSynthesisUtterance(String(t).split(/[;,]/)[0]); u.lang = 'ru-RU'; const v = ss.getVoices().find(x => /^ru/i.test(x.lang)); if (!v) return ok(); u.voice = v; u.rate = 1; let done = false; const fin = () => { if (!done) { done = true; ok() } }; u.onend = u.onerror = fin; RD.res = () => { ss.cancel(); fin() }; ss.speak(u); setTimeout(fin, 6000) } catch (e) { ok() } });
  function rdMeta(w) { try { if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: w.de, artist: w.ru, album: 'Пип: слова в дороге', artwork: [{ src: 'img/pip_happy.webp', sizes: '512x512', type: 'image/webp' }] }) } catch (e) { } }
  function rdUi() {
    const w = RD.list[RD.i], c = $('#app .vk-rd'); if (!c) return;
    $('.vk-rdn', c).textContent = RD.list.length ? `${Math.min(RD.i + 1, RD.list.length)} из ${RD.list.length}` : '';
    $('.vk-rdw', c).innerHTML = w ? wDe(w.de) : ''; $('.vk-rdr', c).textContent = w ? w.ru : '';
    const b = $('[data-rd="play"]', c); b.innerHTML = RD.on ? RD_PAUSE : RD_PLAY; b.setAttribute('aria-label', RD.on ? 'Пауза' : 'Слушать');
    try { if ('mediaSession' in navigator) navigator.mediaSession.playbackState = RD.on ? 'playing' : 'paused' } catch (e) { }
  }
  async function rdPlay() {
    const my = ++RD.tok;
    while (RD.on && my === RD.tok && RD.i < RD.list.length) {
      const w = RD.list[RD.i]; rdUi(); rdMeta(w);
      const de = await rdClip(w.de).catch(() => null); if (my !== RD.tok) return;
      if (!de) { RD.i++; continue }
      for (const st of ['de', 'sil', 'ru', 'de', 'sil2']) {
        if (!RD.on || my !== RD.tok) { URL.revokeObjectURL(de); return }
        if (st === 'ru') { if (RD.ru && document.visibilityState === 'visible') await rdRu(w.ru); continue }
        await rdAudio(st === 'de' ? de : st === 'sil' ? RD.sil : RD.sil2, st === 'de' ? AU_RATE : 1);
      }
      URL.revokeObjectURL(de); if (my === RD.tok) RD.i++;
    }
    if (my === RD.tok && RD.i >= RD.list.length) { RD.on = false; RD.i = 0; rdUi() }
  }
  function rdStop() { RD.on = false; RD.tok++; try { RD.el && RD.el.pause() } catch (e) { } try { window.speechSynthesis && speechSynthesis.cancel() } catch (e) { } const r = RD.res; RD.res = null; if (r) r() }
  function rdGo(play) { if (play) { if (!RD.el) RD.el = new Audio(); RD.on = true; rdPlay() } else rdStop(); rdUi() }
  function rdJump(d) { const was = RD.on; rdStop(); RD.i = Math.max(0, Math.min(RD.list.length - 1, RD.i + d)); if (was) rdGo(true); else rdUi() }
  const RD_PLAY = '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
  const RD_PAUSE = '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor"/></svg>';
  const RD_PREV = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M6 5h2.4v14H6zM19 5.5v13L9.5 12z" fill="currentColor"/></svg>';
  const RD_NEXT = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M15.6 5H18v14h-2.4zM5 5.5v13l9.5-6.5z" fill="currentColor"/></svg>';
  async function viewRadio() {
    rdStop();
    $('#app').innerHTML = topbar('vk-w', 'Слушать в дороге') + `<div class="loading"><div><img src="img/pip_normal.webp" alt=""><p>Собираю слова…</p></div></div>`;
    let ds; try { ds = await allDecks() } catch (e) { return fail('vk-w-radio') }
    if (location.hash !== '#vk-w-radio') return;
    const td = today(), all = []; for (const lv in ds) for (const w of ds[lv]) { const q = wst(w); if (q) all.push([w, q]) }
    all.sort((a, b) => (a[1].t <= td ? 0 : 1) - (b[1].t <= td ? 0 : 1) || (a[1].s >= LEARNED) - (b[1].s >= LEARNED) || a[1].t - b[1].t);
    RD.list = all.slice(0, 30).map(x => x[0]); RD.i = 0;
    try { RD.pz = +LS.get('dv_rdpz') || 3; RD.ru = LS.get('dv_rdru') !== '0' } catch (e) { }
    if (RD.sil) URL.revokeObjectURL(RD.sil); if (RD.sil2) URL.revokeObjectURL(RD.sil2); RD.sil = rdSil(RD.pz); RD.sil2 = rdSil(1.2);
    if (!RD.list.length) { $('#app').innerHTML = topbar('vk-w', 'Слушать в дороге') + `<div class="empty"><img src="img/pip_normal.webp" alt=""><p>Сначала поучи слова в карточках. Потом Пип будет читать их тебе в дороге.</p><div class="btns"><a class="btn primary" href="${wcHref()}">Учить слова</a></div></div>`; return }
    $('#app').innerHTML = topbar('vk-w', 'Слушать в дороге') + `<div class="vk-rd">
      <div class="vk-rdc"><div class="vk-rdn"></div><div class="vk-rdw" lang="de"></div><div class="vk-rdr"></div></div>
      <div class="vk-rdb"><button class="vk-rdx" type="button" data-rd="prev" aria-label="Предыдущее слово">${RD_PREV}</button><button class="vk-rdp" type="button" data-rd="play"></button><button class="vk-rdx" type="button" data-rd="next" aria-label="Следующее слово">${RD_NEXT}</button></div>
      <div class="vk-rdo"><span>Пауза на повтор</span><div class="vk-rds" role="group" aria-label="Пауза на повтор">${[2, 3, 5].map(v => `<button type="button" data-pz="${v}" class="${v === RD.pz ? 'on' : ''}" aria-pressed="${v === RD.pz}">${v} с</button>`).join('')}</div></div>
      <label class="vk-rdo"><span>Перевод голосом</span><input type="checkbox" id="rdru"${RD.ru ? ' checked' : ''}></label>
      <p class="small muted">Пип говорит слово, ты повторяешь вслух в паузе, потом перевод и слово ещё раз. Сначала слова, которые пора повторить. Можно заблокировать экран: слова будут звучать дальше, а перевод голосом — только при включённом экране.</p></div>`;
    rdUi();
    const c = $('#app .vk-rd');
    $('[data-rd="play"]', c).onclick = () => rdGo(!RD.on);
    $('[data-rd="prev"]', c).onclick = () => rdJump(-1);
    $('[data-rd="next"]', c).onclick = () => rdJump(1);
    $$('[data-pz]', c).forEach(b => b.onclick = () => { RD.pz = +b.dataset.pz; LS.set('dv_rdpz', RD.pz); URL.revokeObjectURL(RD.sil); RD.sil = rdSil(RD.pz); $$('[data-pz]', c).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b) }) });
    $('#rdru', c).onchange = e => { RD.ru = e.target.checked; LS.set('dv_rdru', RD.ru ? '1' : '0') };
    try { if ('mediaSession' in navigator) { const ms = navigator.mediaSession; ms.setActionHandler('play', () => rdGo(true)); ms.setActionHandler('pause', () => rdGo(false)); ms.setActionHandler('nexttrack', () => rdJump(1)); ms.setActionHandler('previoustrack', () => rdJump(-1)) } } catch (e) { }
  }
  addEventListener('hashchange', () => { if (location.hash !== '#vk-w-radio' && (RD.on || RD.res)) rdStop() });
  /* 03.12: работа над ошибками в заданиях экзамена. Неверно решённое возвращается через 1 день, потом через 3; два верных подряд в срок — уходит. dverr:<ник> = {id: {si, n, due, ok}} */
  const MQ_K = () => 'dverr:' + nkey(NICK), MQ_D = [1, 3, 7];
  const mqGet = () => { try { return JSON.parse(LS.get(MQ_K()) || '{}') || {} } catch (e) { return {} } }, mqSet = o => LS.set(MQ_K(), JSON.stringify(o));
  const mqDue = () => { const td = today(); return Object.entries(mqGet()).filter(([, e]) => e && e.due <= td && SECS[e.si]).sort((a, b) => a[1].due - b[1].due).map(([id, e]) => Object.assign({ id: +id }, e)) };
  function mqNote(id, v) {
    if (!NICK || !v || !v.done || !v.t || !/^\d+$/.test(String(id))) return;
    const m = location.hash.match(/^#e-(\d+)-(\d+)$/); if (!m || +m[2] !== +id) return;
    const q = mqGet(), e = q[id], td = today();
    if (v.s < v.t) q[id] = { si: +m[1], n: 0, due: td + 1, ok: 0 };
    else if (e && e.due <= td) { e.ok = (e.ok || 0) + 1; if (e.ok >= 2) delete q[id]; else { e.n = Math.min((e.n || 0) + 1, MQ_D.length - 1); e.due = td + MQ_D[e.n] } }
    else return;
    mqSet(q);
  }
  function mqWrap() { const o = window.save; if (typeof o !== 'function' || o.mq) return; window.save = Object.assign(function (id, v) { const r = o.apply(this, arguments); try { mqNote(id, v) } catch (er) { } try { plNote(id, v) } catch (er) { } try { dayMark() } catch (er) { } return r }, { mq: 1 }) }
  /* vk.js грузится раньше основного скрипта, поэтому save оборачиваем после загрузки страницы */
  addEventListener('DOMContentLoaded', mqWrap); addEventListener('hashchange', mqWrap); setTimeout(mqWrap, 0);
  const mqTitle = (si, id) => { const sc = SECS[si], x = sc && sc.list.find(r => r[0] === id); return x ? x[1] : 'Задание ' + id };
  const secLbl = sc => sc.lv === 'de' ? 'Einbürgerungstest' : `${LV[sc.lv] ? LV[sc.lv].code : String(sc.lv).toUpperCase()} ${sc.exam}, ${sc.name}`;
  function viewMist() {
    const all = Object.entries(mqGet()).filter(([, e]) => e && SECS[e.si]), due = mqDue(), td = today();
    const later = all.filter(([, e]) => e.due > td).sort((a, b) => a[1].due - b[1].due), nd = later.length ? later[0][1].due - td : 0;
    const row = (id, e) => `<a class="item" href="#e-${e.si}-${id}" data-mq><div class="grow"><div class="t">${esc(mqTitle(e.si, +id))}</div><div class="s">${esc(secLbl(SECS[e.si]))}</div></div>${IC.chev}</a>`;
    $('#app').innerHTML = topbar('', 'Работа над ошибками', due.length ? `<span class="cnt">${due.length}</span>` : '')
      + `<p class="small muted" style="margin:0 2px 12px">Задание с ошибкой вернётся через день, потом через 3 дня. Реши его дважды подряд без ошибок, и оно уйдёт из списка.</p>`
      + (due.length ? `<div class="btns" style="margin-bottom:12px"><a class="btn primary" href="#e-${due[0].si}-${due[0].id}" data-mq>${IC.play}Начать, ${due.length} ${ru(due.length, 'задание', 'задания', 'заданий')}</a></div><div class="list">${due.map(x => row(x.id, x)).join('')}</div>`
        : `<div class="empty"><img src="img/${all.length ? 'pip_happy' : 'pip_normal'}.webp" alt=""><p>${all.length ? `На сегодня ошибок нет. Следующие ${nd === 1 ? 'завтра' : `через ${nd} ${ru(nd, 'день', 'дня', 'дней')}`}.` : 'Ошибок пока нет. Если ошибёшься в задании экзамена, оно появится здесь.'}</p></div>`)
      + (later.length ? `<h3 class="vk-mqh">Вернутся позже</h3><div class="list">${later.slice(0, 40).map(([id, e]) => row(id, e)).join('')}</div>` : '');
    $$('[data-mq]').forEach(a => a.addEventListener('click', () => sessionStorage.setItem('dv_mrun', '1')));
    scrollTo(0, 0);
  }
  function mqHook() {
    if (sessionStorage.getItem('dv_mrun') !== '1') return;
    const m = location.hash.match(/^#e-(\d+)-(\d+)$/), res = m && $('#result'); if (!res || !res.children.length || $('.vk-mqn', res)) return;
    const rest = mqDue().filter(x => x.id !== +m[2]);
    res.insertAdjacentHTML('beforeend', rest.length ? `<a class="btn primary vk-mqn" href="#e-${rest[0].si}-${rest[0].id}">Следующая ошибка, осталось ${rest.length}${IC.chev}</a>` : `<a class="btn vk-mqn" href="#vk-mist">Ошибки на сегодня разобраны${IC.chev}</a>`);
  }
  new MutationObserver(() => { try { mqHook() } catch (e) { } }).observe(document.body, { childList: true, subtree: true });
  /* 03.12: слабые места — доля верных ответов по разделам за 2 недели */
  function weakStats() {
    const since = Date.now() - 14 * 864e5, out = [];
    SECS.forEach((sc, si) => { let n = 0, a = 0, b = 0; for (const [id] of sc.list) { const q = P[id]; if (q && q.done && q.t && (q.ts || 0) >= since) { n++; a += q.s; b += q.t } } if (n >= 3 && b) out.push({ si, sc, n, pct: Math.round(a / b * 100) }) });
    return out.sort((x, y) => x.pct - y.pct || y.n - x.n);
  }
  const wkCol = v => v < 60 ? '#d6392a' : v < 80 ? '#9a6a00' : '#1a7a43';   /* 10.12: темнее, чтобы процент читался на белом (контраст от 4.5) */
  function viewWeak() {
    const L = weakStats();
    $('#app').innerHTML = topbar('', 'Слабые места')
      + `<p class="small muted" style="margin:0 2px 12px">Сколько ответов верно в каждом разделе за последние 2 недели. Сверху то, что получается хуже всего.</p>`
      + (L.length ? `<div class="btns" style="margin-bottom:14px"><a class="btn primary" href="#s-${L[0].si}">${IC.play}Тренировать самое слабое</a></div><div class="list">${L.map(x => `<a class="item vk-wk" href="#s-${x.si}"><div class="grow"><div class="vk-wkt"><span class="t">${esc(secLbl(x.sc))}</span><b style="color:${wkCol(x.pct)}">${x.pct}%</b></div><div class="vk-wkb"><i style="width:${Math.max(3, x.pct)}%;background:${wkCol(x.pct)}"></i></div><div class="s">${x.n} ${ru(x.n, 'задание', 'задания', 'заданий')} за 2 недели</div></div></a>`).join('')}</div>`
        : `<div class="empty"><img src="img/pip_normal.webp" alt=""><p>Пока мало данных. Реши хотя бы 3 задания в разделе, и Пип покажет, что получается хуже всего.</p></div>`);
    scrollTo(0, 0);
  }
  function prgTile(after) {
    if (!after || $('#app .vk-prg')) return;
    const has = Object.keys(P).some(k => /^\d+$/.test(k) && P[k] && P[k].done && P[k].t); if (!has) return;
    const d = mqDue().length, w = weakStats()[0];
    after.insertAdjacentHTML('afterend', `<div class="vk-prg"><a class="vk-prgb${d ? ' on' : ''}" href="#vk-mist"><img src="img/ui_review.webp" alt=""><div><b>Работа над ошибками</b><span>${d ? `${d} ${ru(d, 'задание', 'задания', 'заданий')} на сегодня` : 'на сегодня всё'}</span></div></a><a class="vk-prgb" href="#vk-weak"><img src="img/ui_progress.webp" alt=""><div><b>Слабые места</b><span>${w ? `${esc(secLbl(w.sc))}, ${w.pct}%` : 'пока мало данных'}</span></div></a></div>`);
  }
  /* 03.12: нижнее меню на телефоне. Пип по центру продолжает учёбу с того места, где остановился; на Пипе число шагов до конца плана, у «Главной» серия дней */
  const NAV_SHOW = /^(|me|dict|vk-day|vk|vk-w|vk-games|vk-mist|vk-weak|vk-news(-\d{4}-\d\d-\d\d)?|lv-[a-z0-9]+|s-\d+)$/, NAV_LEARN = /^#(e-\d+-\d+|vk-w-[A-Za-z0-9]+-go|vk-(?!w-)[A-Z0-9]+_\d+|g-[a-z]+)$/;
  /* 22.12: последнее занятие. vkrs:<ник> = {h: адрес, ts, tab: вкладка урока, q: {p, h, t, i, ok, w, qs, ts} начатый тест}.
     Закончено (урок пройден, задание решено, круг слов сделан) = кнопка с Пипом снова ведёт по плану */
  const RSK = () => 'vkrs:' + nkey(NICK), RS_L = '(?:A00|A0|A1|A2|B1|B2|C1|GR)', RS_TAB = { words: 'Слова урока', games: 'Игры урока', test: 'Тест урока', exam: 'Задания экзамена' };
  const RS_KEY = new RegExp('^#vk-(' + RS_L + '_\\d{2,3})(?:-(test|jump|g-[a-z]+))?$'), RS_RE = new RegExp('^#(e-\\d+-\\d+|vk-w-(?:A0|A1|A2|B1|B2|C1|all)-go|vk-w-day|vk-mix|vk-' + RS_L + '-(?:b\\d+|gr|final)|vk-' + RS_L + '_\\d{2,3}(?:-(?:test|jump|g-[a-z]+))?)$');
  const rsRaw = () => { if (!NICK) return null; try { return JSON.parse(LS.get(RSK()) || 'null') } catch (e) { return null } };
  const rsSet = o => { if (NICK) LS.set(RSK(), JSON.stringify(o)) };
  const rsBase = h => String(h || '').replace(/[~@].*$/, '');
  const rsQ = pid => { const o = rsRaw(), q = o && o.q; return q && q.p === pid && q.i > 0 && Date.now() - q.ts < 2 * 864e5 && Array.isArray(q.qs) && q.qs.length ? q : null };
  function rsMark() {
    const raw = location.hash, h = rsBase(raw); if (!NICK || !RS_RE.test(h)) return; { const k = (h.match(RS_KEY) || [])[1], e = (h.match(/^#e-\d+-(\d+)$/) || [])[1]; if (k && passed(k) || e && pr(e) && pr(e).done) return } const o = rsRaw() || {}, tb = (raw.match(/~([a-z]+)/) || [])[1];
    if (o.h !== h) { o.h = h; o.tab = ''; o.op = 0 } if (tb) o.tab = tb; o.ts = Date.now(); rsSet(o);
  }
  const rsTab = t => { const o = rsRaw(); if (o && o.h === rsBase(location.hash) && o.tab !== t) { o.tab = t; o.ts = Date.now(); rsSet(o) } };
  const rsEnd = pid => { const o = rsRaw(); if (!o) return; if (pid && o.q && o.q.p === pid) delete o.q; if (o.h === rsBase(location.hash)) o.h = ''; rsSet(o) };
  /* что продолжить: {h, t, s, im} или null. Название урока и задания уточняется, когда загружен указатель курса */
  function rsGet() {
    const o = rsRaw(); if (!o || !o.h || !RS_RE.test(o.h) || Date.now() - (o.ts || 0) > 14 * 864e5) return null;
    const h = o.h, m = h.match(RS_KEY), q = o.q && rsQ(o.q.p), at = q ? `Вопрос ${Math.min(q.i + 1, q.qs.length)} из ${q.qs.length}` : '';
    if (m) {
      const k = m[1], L = BYKEY[k], pp = pr('vp' + k), n = 'урока ' + kLabel(k), ti = L ? L.title : '';
      if (m[2] === 'jump') return q && q.h === h ? { h, t: q.t, s: at, im: 'vk_test' } : null;
      if (passed(k) || L && (!L.has && watched(k) || !o.op && lockOf(L))) return null;
      if (m[2] === 'test' || !m[2] && o.tab === 'test' && q && q.p === 'vq' + k) return { h: '#vk-' + k + '-test', t: 'Тест ' + n, s: q && q.p === 'vq' + k ? at : ti, im: 'vk_test' };
      if (m[2]) return { h, t: 'Игра ' + n, s: ti, im: 'ui_games' };
      const tab = RS_TAB[o.tab] ? o.tab : '', vt = pp && pp.s > 20 && !(L && pp.s >= L.dur - 30) ? 'Видео с ' + fmtT(pp.s - 3) : '';
      return { h: h + (tab ? '~' + tab : o.tab === 'notes' ? '~notes' : ''), t: 'Урок ' + kLabel(k), s: tab ? RS_TAB[tab] : vt || ti, im: 'ic_pipbook', tab };
    }
    const e = h.match(/^#e-(\d+)-(\d+)$/);
    if (e) { const sc = SECS[+e[1]], p = pr(e[2]), r = sc && sc.list && sc.list.find(x => String(x[0]) === e[2]); return !sc || p && p.done ? null : { h, t: r ? r[1] : exTitle(e[2]), s: secLbl(sc), im: SICON[sc.s] || 'vk_test' } }
    if (/-(b\d+|gr|final)$/.test(h)) return q && q.h === h ? { h, t: q.t, s: at, im: 'vk_test' } : null;
    if (h === '#vk-mix') return { h, t: 'Вспомнить пройденное', s: 'Темы и ошибки', im: 'ic_puzzle' };
    const w = h.match(/^#vk-w-(A0|A1|A2|B1|B2|C1)-go$/); return { h, t: w ? 'Слова ' + w[1] : h === '#vk-w-day' ? 'Слова на сегодня' : 'Слова', s: 'Карточки', im: 'ui_review' };
  }
  const rsJump = () => { RSJ = Date.now(); const o = rsRaw(), m = o && o.op && String(o.h).match(RS_KEY); if (m) OPEN1 = m[1] };
  let RSJ = 0;   /* урок открыт кнопкой «Продолжить»: показать ту вкладку, где остановились */
  const rsRow = r => `<a class="vk-rsm" data-rs href="${esc(r.h)}"><img src="img/${esc(r.im)}.webp" alt=""><span class="grow"><i>Последнее занятие</i><b>${esc(r.t)}</b><em>${esc(r.s)}</em></span>${IC.chev}</a>`;
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-rs]')) rsJump() }, true);
  /* секунда видео сохраняется и в момент ухода, а не только раз в 15 секунд */
  const rsVid = () => { const L = YT.key && BYKEY[YT.key]; if (L && YT.live && !VP.ad && YT.cur > 5) { const p = pr('vp' + L.key); if (!p || Math.abs((p.s || 0) - YT.cur) > 2) save('vp' + L.key, { done: 0, s: YT.cur | 0, t: L.dur | 0 }) } };
  addEventListener('hashchange', rsVid, true); addEventListener('pagehide', rsVid); document.addEventListener('visibilitychange', () => { if (document.hidden) rsVid() });
  let NAV, NAV_DUE = 0, NAV_DT = 0;
  const navLL = () => { const h = NICK ? LS.get('dvll:' + nkey(NICK)) : ''; return h && NAV_LEARN.test(h) ? h : '' };
  const navGo = () => { const r = rsGet(); if (r) { rsJump(); return r.h } const c = plCur(plGet()); return c ? c.h : navLL() || wcHref() };
  const navGames = () => { const el = [...document.querySelectorAll('#app .vk-sec')].find(x => /^\s*игры\s*$/i.test((x.querySelector('h2') || x).textContent)); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }) };
  const navExam = () => { const el = $('#app .vk-sec'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }) };
  /* 22.12: кольцо вокруг кнопки с Пипом: сколько шагов плана, столько частей, зелёная = сделано */
  function navRing(po) {
    const b = $('.vk-nfb', NAV), k = po ? po.L.map(x => x.ok ? 1 : 0).join('') : ''; if (b.dataset.k === k) return; b.dataset.k = k; const o = $('.vk-nrg', b); if (o) o.remove();
    const n = k.length, L = n ? 100 / n : 0, g = n > 1 ? 5.5 : 0;
    b.insertAdjacentHTML('afterbegin', `<svg class="vk-nrg" viewBox="0 0 76 76" aria-hidden="true"><circle class="bk" cx="38" cy="38" r="37"/><circle cx="38" cy="40" r="27" fill="#d4a72c"/><circle cx="38" cy="36" r="27" fill="#f5d35c"/>${[...k].map((v, i) => `<circle class="sg${v === '1' ? ' on' : ''}" cx="38" cy="38" r="34" pathLength="100" stroke-dasharray="${(L - g).toFixed(2)} 100" stroke-dashoffset="${(-(i * L + g / 2)).toFixed(2)}" transform="rotate(-90 38 38)"/>`).join('')}</svg>`);
  }
  function navDraw() {
    if (!NAV) {
      NAV = document.createElement('nav'); NAV.className = 'vk-nav'; NAV.setAttribute('aria-label', 'Разделы');
      NAV.innerHTML = `<a class="vk-nt" data-t="home" href="#"><span class="vk-ni"><img src="img/ui_home.webp" alt=""><span class="vk-nfi" hidden><svg viewBox="0 0 24 28" aria-hidden="true"><path d="M12 1.5c1 3.6 3.6 5.4 5.6 8.2 1.9 2.6 3.4 5.3 3.4 8.6 0 5-4 8.7-9 8.7s-9-3.7-9-8.7c0-3.4 1.6-6 3.3-7.9.3 1.9 1.2 3.2 2.5 3.8C8.6 9.3 10 5.2 12 1.5z"/></svg><b></b></span></span>Главная</a>`
        + `<a class="vk-nt" data-t="games" href="#"><span class="vk-ni"><img src="img/ui_games.webp" alt=""></span>Игры</a>`
        + `<a class="vk-nf" data-t="go" href="#" aria-label="Учить по плану на сегодня"><span class="vk-nfb"><img src="img/pip_nav.webp?v=1203h" alt=""><b class="vk-nbd" hidden></b></span><span class="vk-nfl">Начать</span></a>`
        + `<a class="vk-nt" data-t="vk" href="#vk"><span class="vk-ni"><img src="img/ic_pipbook.webp" alt=""></span>Курс</a>`
        + `<a class="vk-nt" data-t="news" href="#vk-news"><span class="vk-ni"><img src="img/ui_news.webp" alt=""></span>Новости</a>`;
      document.body.appendChild(NAV);
      NAV.querySelectorAll('.vk-nt').forEach(a => { const t = a.textContent.trim(); a.setAttribute('aria-label', t); a.title = t });
      $('[data-t="home"]', NAV).onclick = e => { e.preventDefault(); if (location.hash.length > 1) location.hash = ''; else scrollTo({ top: 0, behavior: 'smooth' }) };
      $('[data-t="games"]', NAV).onclick = e => { e.preventDefault(); location.hash = 'vk-games' };
      $('[data-t="go"]', NAV).onclick = e => { e.preventDefault(); location.hash = navGo() };
    }
    const h = location.hash.slice(1), show = !!NICK && NAV_SHOW.test(h);
    NAV.hidden = !show; document.body.classList.toggle('vk-hasnav', show); if (!show) return;
    const t = h === '' ? 'home' : /^gc?-[a-z]/.test(h) || h === 'vk-games' ? 'games' : h === 'vk' ? 'vk' : /^vk-news/.test(h) ? 'news' : h === 'vk-w' || h === 'dict' ? 'go' : '';
    $$('[data-t]', NAV).forEach(a => { const on = a.dataset.t === t; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current') });
    const g = goalGet(), st = g.last >= today() - 1 ? g.st || 0 : 0, fi = $('.vk-nfi', NAV); fi.hidden = !st; $('b', fi).textContent = st;
    const po = plGet(), pn = po ? po.L.filter(x => !x.ok).length : 0; NAV_DUE = pn; const nd = po ? po.L.length - pn : 0, rs = rsGet(), w = rs ? 'Продолжить' : po ? (nd ? 'Продолжить' : 'Начать') : navLL() || wcBegun() ? 'Продолжить' : 'Начать'; $('.vk-nfl', NAV).textContent = w;
    { const f = $('.vk-nf', NAV); f.dataset.rs = rs ? rs.t : ''; f.title = rs ? rs.t + (rs.s ? ', ' + rs.s : '') : '' }
    $('.vk-nf', NAV).setAttribute('aria-label', rs ? `Продолжить: ${rs.t}${rs.s ? ', ' + rs.s : ''}` : po && pn ? `${w} занятие, сделано ${nd} из ${po.L.length}` : w + ' занятие'); navRing(po);
    const bd = $('.vk-nbd', NAV); bd.hidden = !NAV_DUE; bd.textContent = NAV_DUE > 99 ? '99+' : NAV_DUE;
    if (!po && Date.now() - NAV_DT > 20000) { NAV_DT = Date.now(); plEnsure().then(o => { if (o) navDraw() }).catch(() => { }) }
  }
  addEventListener('hashchange', () => { if (NICK && NAV_LEARN.test(location.hash)) LS.set('dvll:' + nkey(NICK), location.hash); rsMark(); if (!/^#(e-\d|vk-mist)/.test(location.hash)) sessionStorage.removeItem('dv_mrun'); navDraw() });
  setTimeout(() => { rsMark(); navDraw() }, 600);
  document.addEventListener('dv:view', navDraw);   /* 22.12: после настройки и входа адрес не меняется, поэтому меню рисуем и при показе экрана */
  let flN = null;   /* сколько было в прошлый раз: на новом верном ответе огонь подрастает */
  const flameHtml = g => { const n = Math.min(g.n, GOAL), on = n >= GOAL, p0 = flN, up = p0 != null && g.n === p0 + 1 && g.n <= GOAL; flN = g.n; if (g.n > GOAL) return '';
    return `<span class="vk-fl${on ? ' on' : ''}${up ? ' up' : ''}" style="--p:${n / GOAL * 100}%;--p0:${(up ? p0 : n) / GOAL * 100}%" title="Дневная цель: ${GOAL} верных ответов"><i class="fm">${on ? '<img src="img/pip_fire.webp" alt="">' : '<img class="g" src="img/ui_streak.webp" alt=""><img class="u" src="img/ui_streak.webp" alt="">'}</i><b>${n}<small> / ${GOAL}</small></b></span>` };
  const ARR_L = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H5M11 5.5 4.5 12l6.5 6.5"/></svg>';
  const ARR_R = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h15M13 5.5l6.5 6.5-6.5 6.5"/></svg>';
  const IC_BOOK = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5.5c3-1.3 6-1.3 9 .8 3-2.1 6-2.1 9-.8V19c-3-1.3-6-1.3-9 .8-3-2.1-6-2.1-9-.8z"/><path d="M12 6.3V19.8"/></svg>';
  const IC_KB = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M7.5 14h9"/></svg>';
  /* «О слове»: всё, что сайт знает о слове, без ИИ (на GitHub-хостинге его нет) */
  function wordSheet(w) {
    const m = wMeta(w), yt = w.lv && w.t != null ? ytAt(w.lv, w.t) : '';
    const ov = mkEl(`<div class="vk-ws" role="dialog" aria-modal="true" aria-label="О слове"><div class="vk-wsb"><button class="iconbtn vk-wsx" type="button" aria-label="Закрыть">${SV_X}</button>
      ${wImg(w)}<div class="fc-w" lang="de">${wDe(w.de)} <button class="vk-say sm" type="button" data-sw aria-label="Озвучить"><img src="img/ui_say.webp" alt=""></button></div>
      <div class="vk-wst">${esc(w.ru)}</div>
      <div class="vk-wsm">${[POSN[w.pos], m].filter(Boolean).map(esc).join(' · ')}</div>
      ${w.ex ? `<div class="vk-wse"><div lang="de">${exDe(w)} <button class="vk-say sm" type="button" data-sx aria-label="Озвучить пример"><img src="img/ui_say.webp" alt=""></button></div><div class="muted">${exRu(w)}</div></div>` : ''}
      ${w.les && w.les.length ? `<div class="vk-wsl"><b>В видеоуроках:</b> ${w.les.slice(0, 8).map(k => `<a href="#vk-${k}">${kLabel(k)}</a>`).join(', ')}</div>` : ''}
      ${yt ? `<a class="btn small" href="${yt}" target="_blank" rel="noopener">Слово в видео на YouTube</a>` : ''}</div></div>`);
    const close = () => { ov.remove(); document.removeEventListener('keydown', esc_, true) }, esc_ = e => { if (e.key === 'Escape') { e.stopPropagation(); close() } };
    ov.onclick = e => { if (e.target === ov || e.target.closest('.vk-wsx') || e.target.closest('a')) close() };
    $$('[data-sw]', ov).forEach(b => b.onclick = () => sayWord(w.de)); $$('[data-sx]', ov).forEach(b => b.onclick = () => sayWord(w.ex));
    document.addEventListener('keydown', esc_, true); document.body.append(ov); try { $('.vk-wsx', ov).focus({ preventScroll: true }) } catch (e) { } }

  /* колода карточек (02.12, 03.12): круг идёт, пока каждое слово не выучено.
     Методика: активное припоминание + повтор внутри круга с растущим шагом + узнавание как ступенька.
     «Не знаю» → карточка «Запомни» → через 3 карточки выбор из 4 вариантов → ещё через 5 снова карточка.
     Слово уходит из круга после 2 верных ответов подряд; ошибка начинает его заново.
     Направление: вперемешку (новое слово в первый раз всегда немецким), или одно из двух.
     Каждые 7 ответов, если в круге уже есть 4 знакомых слова, — сопоставление пар.
     o.rate(w, r): r = 'ok' (знал сразу) | 'fail' (первая ошибка) | 'grad' (выучил после ошибок) → функция отмены или null.
     o.pool: слова для неверных вариантов. o.end(okL, hardL, againFn) → элемент конца круга */
  const FC_GAP_NO = 3, FC_GAP_OK = 5, FC_PAIRS = 7, SWH_N = 40;
  const DIRS = [['mix', 'Вперемешку', 'то немецкое слово, то перевод'], ['de', 'Немецкий → русский', 'видишь слово, вспоминаешь перевод'], ['ru', 'Русский → немецкий', 'видишь перевод, вспоминаешь слово']];
  const IC_INF = '<button class="vk-inf" type="button" aria-label="Как это работает" aria-expanded="false"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5" stroke-linecap="round"/><circle cx="12" cy="7.6" r="1.1" fill="currentColor" stroke="none"/></svg></button>';
  const IC_GEAR = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor"><path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.49.49 0 0 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61zM12 15.6a3.6 3.6 0 1 1 0-7.2 3.6 3.6 0 0 1 0 7.2z"/></svg>', IC_CHK = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  /* 22.12: «определённый артикль (средний род)» = слово и уточнение второй строкой помельче */
  const optT = t => { const m = String(t).match(/^(.{6,}?)\s*\(([^()]{3,})\)$/); return m ? `${esc(m[1])}<small class="opn">${esc(m[2])}</small>` : esc(t) };
  /* слово шире кнопки: шрифт уменьшается до 14 px, и только потом разрешён перенос */
  const optFit = el => $$('.vk-prg .opt', el).forEach(b => { const sp = b.firstElementChild; if (!sp) return; for (let f = 17; sp.scrollWidth > sp.clientWidth + 1; f--) { if (f < 14) { b.classList.add('lw'); break } b.style.fontSize = f + 'px'; if (f === 17) sp.style.display = 'block' } });
  function fcDeck(host, round, o) {
    const hover = matchMedia('(hover:hover)').matches, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    host.innerHTML = `<div class="fc"><div class="fc-top"><span class="fc-cnt no"><b>0</b>Учу</span><span class="fc-pos"></span><span class="fc-cnt ok">Готово<b>0</b></span></div><div class="bar thin"><i style="width:0%"></i></div>
    <div class="fc-stage"></div><p class="fc-hint">${hover ? 'Пробел или клик переворачивает карточку. Стрелка вправо: знаю, влево: не знаю' : 'Нажми на карточку, чтобы перевернуть. Смахни вправо, если знаешь, или влево, если нет'}</p><div class="fc-ctl"><button class="btn fc-no" type="button">Не знаю</button><button class="iconbtn fc-undo" type="button" aria-label="Вернуть прошлую карточку" disabled>${IC.undo}</button><button class="btn go fc-ok" type="button">Знаю</button></div></div>`;
    const box = $('.fc', host), stage = $('.fc-stage', box), pos = $('.fc-pos', box), barI = $('.bar>i', box), cNo = $('.fc-cnt.no b', box), cOk = $('.fc-cnt.ok b', box), hint = $('.fc-hint', box), ctl = $('.fc-ctl', box), bUndo = $('.fc-undo', box);
    const pool = (o.pool && o.pool.length >= 4 ? o.pool : round);
    const mk = (w, seen) => { const fr = !seen && !!(o.fresh && o.fresh(w)); return { w, need: 1, f: 0, mc: false, seen: !!seen, fr, intro: fr } };
    let q = round.map(w => mk(w)), N = q.length, doneL = [], hist = [], card = null, busy = false, drag = null, since = 0, lastDir = '', pairs = false;
    const typing = () => LS.get('dv_wctype') !== '0', autoSay = () => LS.get('dv_wcau') !== '0', prStrict = () => LS.get('dv_wcprs') !== '0';
    /* направление карточки: вперемешку без трёх одинаковых подряд, новое слово в первый раз немецким */
    let streak = 0;
    const pickDir = it => { const m = wcMode(); if (m !== 'mix') return m; if (!it.seen && !it.fr) return 'de';  /* 03.12: слово после знакомства уже видели, можно и «рус → нем» с вводом */
      let d = Math.random() < .5 ? 'de' : 'ru'; if (d === lastDir && streak >= 2) d = d === 'de' ? 'ru' : 'de'; return d };
    const deSide = w => { const m = wMeta(w); return `<div class="fc-w" lang="de">${wDe(w.de)} <button class="vk-say sm" type="button" data-sw aria-label="Озвучить"><img src="img/ui_say.webp" alt=""></button></div>${m ? `<div class="fc-q" lang="de">${esc(m)}</div>` : ''}` };  /* 03.12: озвучка значком рядом со словом, как у примера */
    const swh = () => '';
    const tools = '';  /* «О слове» скрыта 03.12: на карточке и так всё видно */
    const face = (w, dir) => { const ex = w.ex ? `<div class="vk-fex"><div lang="de"><span>${exDe(w)}</span> <button class="vk-say sm" type="button" data-sx aria-label="Озвучить пример"><img src="img/ui_say.webp" alt=""></button></div><div class="muted">${exRu(w)}</div></div>` : '';
      /* пример на лицевой стороне: немецкий при «немецкий → русский», русский при обратном направлении */
      const exF = dir === 'ru' ? (w.exru ? `<div class="vk-fex vk-fexf"><div class="muted">${exRu(w)}</div></div>` : '') : (w.ex ? `<div class="vk-fex vk-fexf"><div lang="de">${exDe(w)}</div></div>` : '');
      const typ = typing() && dir === 'ru' ? `<form class="vk-typ" autocomplete="off"><input class="field" type="text" lang="${dir === 'ru' ? 'de' : 'ru'}" placeholder="Твой ответ" aria-label="Твой ответ" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done"><button class="btn small primary" type="submit">Проверить</button></form><button class="vk-prskip vk-tskip" type="button">Пропустить</button>` : '';
      return dir === 'ru' ? { f: `${POSN[w.pos] ? `<div class="fc-q">${esc(POSN[w.pos])}</div>` : ''}${wImg(w)}<div class="fc-r">${esc(w.ru)}</div>${exF}${typ}<div class="vk-ask">Как по-немецки?</div>`, b: `${swh()}<div class="vk-verd"></div>${wImg(w)}${deSide(w)}<div class="fc-r" style="font-size:19px">${esc(w.ru)}</div>${ex}${mnH(w)}` }
        : { f: `${wImg(w)}${deSide(w)}${exF}${typ}<div class="vk-ask">Что это значит?</div>`, b: `${swh()}<div class="vk-verd"></div>${wImg(w)}<div class="fc-w" lang="de" style="font-size:24px">${wDe(w.de)}</div><div class="fc-r">${esc(w.ru)}</div>${ex}${mnH(w)}` } };
    const upd = () => { const learn = q.filter(x => x.f || x.fr).length; cNo.textContent = learn; cOk.textContent = doneL.length; pos.innerHTML = flameHtml(goalGet()); barI.style.width = (doneL.length / Math.max(1, N) * 100) + '%'; bUndo.disabled = !hist.length };
    const hint0 = hint.textContent;
    const repTag = it => it.f ? `<div class="vk-rep">${it.need > 1 ? 'Трудное слово: ещё 2 раза' : 'Трудное слово: последний раз'}</div>` : '';
    function clearStage() { [...stage.children].forEach(c => { if (!c.classList.contains('out')) c.remove() }) }
    function show(bk) { upd(); box.classList.remove('rev', 'mcq', 'prs', 'typ'); $('.fc-no', box).textContent = 'Не знаю'; hint.textContent = hint0; stage.style.minHeight = ''; clearStage();
      if (!q.length) { finish(); return }
      if (pairs) { pairs = false; if (showPairs()) return }
      const it = q[0]; host._pre = wPre(q.slice(1, 4).map(x => x.w));
      if (it.intro) { showIntro(it); return }
      const dir = pickDir(it); streak = dir === lastDir ? streak + 1 : 1; lastDir = dir; it.dir = dir;
      if (it.mc && showMC(it)) return;
      ctl.hidden = hint.hidden = false; const w = it.w, f = face(w, dir);
      card = mkEl(`<div class="fc-card${bk ? ' back-in' : ''}" tabindex="0" role="button" aria-label="Карточка. Нажми, чтобы перевернуть">${IC_INF}${repTag(it)}<div class="fc-in"><div class="fc-face fc-f">${f.f}</div><div class="fc-face fc-b">${f.b}</div></div><div class="fc-tag" aria-hidden="true"></div></div>`);
      stage.prepend(card); const cd = card; cd._dir = dir;
      cd.flip = () => { const toBack = !cd.classList.contains('flip'); if (toBack && cd._typ && !cd._ans) { const i = $('.vk-typ input', cd); if (i) i.focus({ preventScroll: true }); return } if (toBack) LS.set('dv_swh', String((+LS.get('dv_swh') || 0) + 1)); cd.classList.toggle('flip'); if (toBack && dir === 'ru' && autoSay()) sayWord(w.de) };
      if (dir === 'de' && autoSay()) setTimeout(() => { if (cd === card && !cd.classList.contains('flip')) sayWord(w.de) }, 220);
      $$('[data-sw]', cd).forEach(b => b.onclick = e => { e.stopPropagation(); sayWord(w.de) });
      $$('[data-sx]', cd).forEach(b => b.onclick = e => { e.stopPropagation(); sayWord(w.ex) });
      mnBind(cd, w);
      $$('a', cd).forEach(a => a.onclick = e => e.stopPropagation());
      const fm = $('.vk-typ', cd);
      if (fm) { const inp = $('input', fm); cd._typ = true; box.classList.add('typ'); hint.textContent = 'Напиши слово по-немецки и нажми «Проверить». Не помнишь: «Не знаю»'; cd.setAttribute('aria-label', 'Карточка. Напиши ответ'); inp.addEventListener('keydown', e => e.stopPropagation()); inp.addEventListener('pointerdown', e => e.stopPropagation());
        fm.onsubmit = e => { e.preventDefault(); e.stopPropagation(); if (busy || cd !== card) return; const v = inp.value.trim(); if (!v) { inp.focus(); return }
          const ok = typOk(v, w, dir), vd = $('.vk-verd', cd); inp.blur();
          vd.className = 'vk-verd ' + (ok ? 'ok' : 'bad'); vd.innerHTML = ok ? 'Верно' : `Твой ответ: <s>${esc(v)}</s>`;
          if (ok) { cd._ans = true; cd.flip(); busy = true; setTimeout(() => { busy = false; if (cd === card) answer(true) }, 1100) } else answer(false) };
        $('.vk-tskip', cd).onclick = e => { e.stopPropagation(); skipTyp(cd) };
        if (hover) setTimeout(() => { if (cd === card && !cd.classList.contains('flip')) inp.focus({ preventScroll: true }) }, 60) }
      { const ff = $('.fc-f', cd), ov = () => ff.scrollHeight - ff.clientHeight; if (ov() > 1) cd.classList.add('tight'); if (ov() > 1) stage.style.minHeight = stage.offsetHeight + ov() + 'px' }   /* 22.12: на низком экране поле ввода не обрезается */
      bind(cd) }
    /* выбор из вариантов: узнать слово легче, чем вспомнить, поэтому трудное слово сначала возвращается так */
    function showMC(it) {
      const w = it.w, de = it.dir === 'de', key = x => String((de ? x.ru : x.de) || '').trim(), right = key(w);
      const toks = t => new Set(String(t).toLowerCase().replace(/^(der|die|das|sich)\s+/, '').split(/[^a-zа-яёäöüß]+/).filter(x => x.length > 1)), rt = toks(right), near = t => [...toks(t)].some(x => rt.has(x));
      const cand = pool.filter(x => x !== w && key(x) && key(x) !== right && !near(key(x))), same = cand.filter(x => w.pos && x.pos === w.pos), seen = new Set([right]), opts = [];
      for (const x of shuf(same).concat(shuf(cand))) { const k = key(x); if (seen.has(k)) continue; seen.add(k); opts.push(k); if (opts.length === 3) break }
      if (!opts.length) { it.mc = false; return false }
      const all = shuf(opts.concat([right]));
      ctl.hidden = true; hint.hidden = false; hint.textContent = de ? 'Выбери перевод. Клавиши 1–4.' : 'Выбери немецкое слово. Клавиши 1–4.'; box.classList.add('mcq');
      card = mkEl(`<div class="fc-card mc">${IC_INF}${repTag(it)}<div class="fc-in"><div class="fc-face fc-f">${de ? `${wImg(w)}<div class="fc-w" lang="de">${wDe(w.de)}</div><button class="spk vk-spk" type="button" data-sw><img src="img/ui_say.webp" alt="">Озвучить</button>` : `<div class="fc-r">${esc(w.ru)}</div>`}<div class="fc-q">${de ? 'Что это значит?' : 'Как по-немецки?'}</div>
        <div class="vk-mco">${all.map((t, k) => `<button class="opt" type="button" data-art="no" data-k="${k}"${de ? '' : ' lang="de"'}><kbd>${k + 1}</kbd>${de ? `<span>${optT(t)}</span>` : wDe(t)}</button>`).join('')}</div></div></div></div>`);
      stage.prepend(card); const cd = card; cd.mcPick = k => { if (busy || cd !== card) return; const ok = all[k] === right; busy = true;
        $$('.opt', cd).forEach((b, j) => { b.classList.add('locked'); if (all[j] === right) b.classList.add('right'); else if (j === k) b.classList.add('wrong') });
        setTimeout(() => { busy = false; if (cd !== card) return; grade(ok, true); card = null; show() }, ok ? 650 : 1500) };
      $$('.opt', cd).forEach(b => b.onclick = e => { e.stopPropagation(); cd.mcPick(+b.dataset.k) });
      $$('[data-sw]', cd).forEach(b => b.onclick = e => { e.stopPropagation(); sayWord(w.de) });
      if (de && autoSay()) setTimeout(() => { if (cd === card) sayWord(w.de) }, 220);
      return true }
    /* 03.12 знакомство с новым словом: только что выбранное слово сначала показываем открытым, спросим его позже */
    function showIntro(it) { const w = it.w;
      ctl.hidden = hint.hidden = true; box.classList.add('prs');
      const ex = w.ex ? `<div class="vk-fex"><div lang="de"><span>${exDe(w)}</span> <button class="vk-say sm" type="button" data-sx aria-label="Озвучить пример"><img src="img/ui_say.webp" alt=""></button></div><div class="muted">${exRu(w)}</div></div>` : '';
      card = mkEl(`<div class="vk-int"><div class="vk-inth"><div class="vk-intk">${SV_STAR}Новое слово</div>${mnH(w)}</div>${wImg(w)}${deSide(w)}<div class="fc-r">${esc(w.ru)}</div>${ex}<button class="btn go vk-intgo" type="button">Дальше</button><div class="vk-ints">Это знакомство, отвечать не нужно. Через пару карточек спрошу слово, а если не вспомнишь, оно вернётся ещё раз</div></div>`);
      stage.prepend(card); const cd = card; cd.mcPick = () => { };
      if (autoSay()) setTimeout(() => { if (cd === card) sayWord(w.de) }, 220);
      $$('[data-sw]', cd).forEach(b => b.onclick = e => { e.stopPropagation(); sayWord(w.de) });
      $$('[data-sx]', cd).forEach(b => b.onclick = e => { e.stopPropagation(); sayWord(w.ex) });
      mnBind(cd, w);
      cd.intGo = () => { if (cd !== card) return; it.intro = false; q.shift(); q.splice(Math.min(q.length, FC_GAP_NO), 0, it); card = null; show() };
      $('.vk-intgo', cd).onclick = e => { e.stopPropagation(); cd.intGo() };
      return true }
    /* сопоставление пар: 4 уже встречавшихся слова круга, немецкие слева, переводы справа */
    function showPairs() {
      const seenW = []; const add = w => { if (w && !seenW.includes(w) && w.ru) seenW.push(w) };
      doneL.slice().reverse().forEach(x => add(x.w)); q.filter(x => x.seen).forEach(x => add(x.w));
      const P4 = shuf(seenW.slice(0, 8)).filter((w, i, a) => a.findIndex(x => x.ru === w.ru || x.de === w.de) === i).slice(0, 4);
      if (P4.length < 4) return false;
      const prG = () => L.map((w, i) => `<button class="opt" type="button" data-art="no" data-l="${i}" lang="de"><span>${wDe(w.de)}</span></button><button class="opt" type="button" data-art="no" data-r="${i}"><span>${optT(R[i].ru)}</span></button>`).join('');
      let L = shuf(P4), R = shuf(P4);
      ctl.hidden = true; hint.hidden = false; hint.textContent = 'Найди пары: нажми слово слева, потом его перевод справа'; box.classList.add('prs');
      card = mkEl(`<div class="vk-prs">${IC_INF}<div class="vk-prt">Найди пары</div><div class="vk-prg">${prG()}</div><button class="vk-prskip" type="button">Пропустить</button></div>`);
      stage.prepend(card); optFit(card); const cd = card; cd.mcPick = () => { }; let sel = null, left = 4, miss = 0;
      const next = () => { if (cd !== card) return; card = null; logE('pairs', { miss }); show() };
      cd.onclick = e => { const b = e.target.closest('.opt'); if (e.target.closest('.vk-prskip')) { next(); return } if (!b || b.disabled || busy) return;
        if (b.dataset.l != null) { $$('[data-l]', cd).forEach(x => x.classList.toggle('sel', x === b)); sel = b; sayWord(L[+b.dataset.l].de); return }
        if (!sel) { b.classList.add('wrong'); setTimeout(() => b.classList.remove('wrong'), 450); return }
        const wl = L[+sel.dataset.l], wr = R[+b.dataset.r];
        if (wl === wr) { [sel, b].forEach(x => { x.classList.remove('sel'); x.classList.add('right', 'locked'); x.disabled = true }); sel = null; if (!--left) { goalAdd(); upd(); setTimeout(next, 550) } }
        else { miss++; const s0 = sel; [s0, b].forEach(x => x.classList.add('wrong'));
          /* 03.12 вариант «без ошибок»: после ошибки все пары перемешиваются и собираются заново */
          if (prStrict()) { busy = true; sel = null; setTimeout(() => { if (cd !== card) { busy = false; return }
            /* те же кнопки переезжают на новые места (FLIP), чтобы было видно: слова те же, просто перемешались */
            const g = $('.vk-prg', cd), bs = $$('.opt', g), r0 = new Map(bs.map(x => [x, x.getBoundingClientRect()]));
            const lb = new Map(L.map((w, i) => [w, $(`[data-l="${i}"]`, g)])), rb = new Map(R.map((w, i) => [w, $(`[data-r="${i}"]`, g)])), oL = L, oR = R;
            for (let k = 0; k < 8; k++) { L = shuf(P4); R = shuf(P4); if (L.filter((w, i) => w !== oL[i]).length > 1 && R.filter((w, i) => w !== oR[i]).length > 1) break }
            left = 4; L.forEach((w, i) => { const a = lb.get(w), b = rb.get(R[i]); a.dataset.l = i; b.dataset.r = i; [a, b].forEach(x => { x.className = 'opt'; x.disabled = false; x.style.transition = 'none' }); g.append(a, b) });
            bs.forEach(x => { const a = r0.get(x), b = x.getBoundingClientRect(); x.style.transform = `translate(${a.left - b.left}px,${a.top - b.top}px)`; x.style.zIndex = 2 });
            void g.offsetWidth; const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
            bs.forEach(x => { x.style.transition = rm ? 'none' : 'transform .55s cubic-bezier(.2,.8,.2,1)'; x.style.transform = '' });
            setTimeout(() => { bs.forEach(x => { x.style.transition = ''; x.style.zIndex = '' }); busy = false }, rm ? 0 : 580) }, 700) }
          else setTimeout(() => [s0, b].forEach(x => x.classList.remove('wrong')), 500) } };
      return true }
    /* ответ по слову: обновить очередь круга и прогресс */
    function grade(ok, wasMc) {
      const snap = { q: q.map(x => Object.assign({}, x)), done: doneL.map(x => Object.assign({}, x)) };
      const it = q.shift(); let r = null;
      if (ok) { it.need--; if (!it.seen) r = 'ok'; else if (it.need <= 0 && it.f) r = 'grad' }
      else { if (!it.seen) r = 'fail'; it.f++; it.need = 2; it.mc = true }
      it.seen = true;
      if (ok && it.need <= 0) doneL.push(it);
      else { if (ok) it.mc = false; q.splice(Math.min(q.length, ok ? FC_GAP_OK : FC_GAP_NO), 0, it) }
      const undo = r && o.rate ? o.rate(it.w, r) : null; hist.push({ snap, undo, ok });
      if (ok) goalAdd();
      if (++since >= FC_PAIRS && q.length > 1) { since = 0; pairs = true }
      logE('card', { w: it.w.lv ? it.w.lv + '.' + it.w.n : String(it.w.de).slice(0, 40), ok: ok ? 1 : 0, mc: wasMc ? 1 : 0, f: it.f, d: it.dir });
    }
    function lean(cd, dx) { if (dx > 0 && cd._typ && !cd._ans && !cd._rev) dx = Math.min(22, dx * .2); cd.style.transform = `translateX(${dx}px) rotate(${dx / 22}deg)`; const t = $('.fc-tag', cd); cd.classList.toggle('lean-ok', dx > 24 && !cd._rev); cd.classList.toggle('lean-no', dx < -24 || (!!cd._rev && dx > 24)); t.textContent = cd._rev ? 'Дальше' : dx > 0 ? 'Знаю' : 'Не знаю'; t.style.opacity = Math.min(1, Math.max(0, (Math.abs(dx) - 24) / 70)) }
    function settle(cd) { cd.classList.remove('drag', 'lean-ok', 'lean-no'); cd.style.transform = ''; $('.fc-tag', cd).style.opacity = 0 }
    function bind(cd) {
      cd.addEventListener('pointerdown', e => { if (busy || cd !== card || (e.pointerType === 'mouse' && e.button !== 0) || e.target.closest('a,input,form')) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, on: false, px: e.clientX, pt: e.timeStamp, v: 0, raf: 0 } });
      cd.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; const d = drag, dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (!d.on) { if (Math.abs(dy) > 16 && Math.abs(dy) > Math.abs(dx) * 1.2) { drag = null; return } if (Math.abs(dx) < 7) return; d.on = true; cd.classList.add('drag'); try { cd.setPointerCapture(e.pointerId) } catch (er) { } }
        const dt = e.timeStamp - d.pt; if (dt > 0) { d.v = d.v * .55 + (e.clientX - d.px) / dt * .45; d.px = e.clientX; d.pt = e.timeStamp }
        d.dx = dx; if (!d.raf) d.raf = requestAnimationFrame(() => { d.raf = 0; if (drag === d) lean(cd, d.dx) }) });
      const up = e => { if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; if (d.raf) cancelAnimationFrame(d.raf);
        if (!d.on) { if (e.type === 'pointerup' && !e.target.closest('button,input,form')) cd.flip(); return }
        const far = Math.abs(d.dx) > Math.min(88, cd.offsetWidth * .24), flick = Math.abs(d.v) > .45 && Math.abs(d.dx) > 34 && d.v * d.dx > 0;
        if (e.type === 'pointerup' && (far || flick)) answer(d.dx > 0, d.dx); else settle(cd) };
      cd.addEventListener('pointerup', up); cd.addEventListener('pointercancel', up);
      cd.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); cd.flip() } }) }
    function answer(ok, from) { if (busy || !card || card.mcPick || !q.length) return;
      if (ok && card._typ && !card._ans && !card._rev) { const f = $('.vk-typ', card), i = $('input', f); settle(card); f.classList.remove('no'); void f.offsetWidth; f.classList.add('no'); i.focus({ preventScroll: true }); return }   /* 22.12: свайп вправо и стрелка тоже не проходят без ответа */
      if (card._rev) ok = false;
      else if (!ok && !card.classList.contains('flip')) { const c0 = card; c0._rev = true; settle(c0); c0.dataset.dir = c0._dir || 'de'; c0.classList.add('flip', 'rv'); box.classList.add('rev'); $('.fc-no', box).textContent = 'Дальше'; hint.textContent = 'Запомни перевод. Слово вернётся через пару карточек.'; return }
      busy = true; const cd = card; grade(ok, false);
      cd.classList.remove('drag', 'lean-ok', 'lean-no'); cd.classList.add('out', ok ? 'lean-ok' : 'lean-no'); const t = $('.fc-tag', cd); t.textContent = ok ? 'Знаю' : cd._rev ? 'Дальше' : 'Не знаю'; t.style.opacity = 1;
      const dir = cd._rev && from ? Math.sign(from) : ok ? 1 : -1; cd.style.transform = `translateX(${dir * (innerWidth + 160)}px) rotate(${dir * 16}deg)`; card = null; setTimeout(() => cd.remove(), reduce ? 0 : 260); show(); setTimeout(() => { busy = false }, reduce ? 0 : 110) }
    /* 22.12: пропуск ввода ничего не засчитывает: слово уходит на несколько карточек назад и вернётся с вариантами ответа */
    function skipTyp(cd) { if (busy || cd !== card || !q.length) return; hist.push({ snap: { q: q.map(x => Object.assign({}, x)), done: doneL.map(x => Object.assign({}, x)) }, undo: null, ok: false });
      const it = q.shift(); it.mc = true; q.splice(Math.min(q.length, FC_GAP_OK), 0, it); busy = true;
      cd.classList.add('out'); cd.style.transform = `translateX(${-(innerWidth + 160)}px) rotate(-10deg)`; card = null; setTimeout(() => cd.remove(), reduce ? 0 : 260); show(); setTimeout(() => { busy = false }, reduce ? 0 : 110) }
    function undo() { if (busy || !hist.length) return; stage.innerHTML = ''; card = null; pairs = false; const h = hist.pop(); if (h.undo) h.undo(); q = h.snap.q; doneL = h.snap.done;
      const g = goalGet(); if (h.ok && g.n > 0) { g.n--; LS.set('dv_goal', JSON.stringify(g)) } show(true) }
    function finish() { card = null; ctl.hidden = hint.hidden = true;
      const okL = doneL.filter(x => !x.f).map(x => x.w), hard = doneL.filter(x => x.f).sort((a, b) => b.f - a.f), hardL = hard.map(x => x.w);
      const end = o.end(okL, hardL, () => { q = shuf(hardL).map(w => mk(w, true)); N = q.length; doneL = []; hist = []; show() }); stage.innerHTML = ''; stage.append(end) }
    { const tipOff = () => { $$('.vk-tipb', stage).forEach(x => x.remove()); $$('.vk-inf', stage).forEach(x => { x.classList.remove('on'); x.setAttribute('aria-expanded', 'false') }) };
      stage.addEventListener('click', e => { const b = e.target.closest('.vk-inf'); if (!b) return; e.stopPropagation(); e.preventDefault(); const open = !b.classList.contains('on'); tipOff(); if (!open) return;
        b.classList.add('on'); b.setAttribute('aria-expanded', 'true'); const t = mkEl(`<div class="vk-tipb" role="tooltip"></div>`); t.textContent = hint.textContent; b.after(t) }, true);
      stage.addEventListener('pointerdown', e => { if (e.target.closest('.vk-inf')) { e.stopPropagation(); return } if (!e.target.closest('.vk-tipb')) tipOff() }, true) }
    { const top = $('#app .top'); $$('#app .vk-set').forEach(x => x.remove());
      const set = mkEl(`<span class="vk-set"><button class="iconbtn vk-gear" type="button" aria-label="Настройки карточек" aria-expanded="false" aria-haspopup="true">${IC_GEAR}</button><div class="vk-dmenu" role="menu" aria-label="Настройки карточек" hidden><div class="vk-dmh">Какой стороной показывать</div>${DIRS.map(([k, t, d]) => `<button type="button" data-d="${k}" role="menuitemradio" aria-checked="${wcMode() === k}" class="${wcMode() === k ? 'on' : ''}"><span><b>${t}</b><small>${d}</small></span><i>${IC_CHK}</i></button>`).join('')}<div class="vk-dmh">Звук и проверка</div><button type="button" class="vk-dsw" data-a role="menuitemcheckbox" aria-checked="${autoSay()}"><span><b>Озвучивать слово сразу</b><small>немецкое слово звучит, как только его видно</small></span><i class="sw"></i></button><button type="button" class="vk-dsw" data-t role="menuitemcheckbox" aria-checked="${typing()}"><span><b>Писать немецкое слово</b><small>на карточках «рус → нем» вместо смахивания</small></span><i class="sw"></i></button><button type="button" class="vk-dsw" data-p role="menuitemcheckbox" aria-checked="${prStrict()}"><span><b>Пары без ошибок</b><small>после ошибки все пары перемешиваются, собирать заново</small></span><i class="sw"></i></button></div></span>`);
      if (top) top.append(set); else $('.fc-top', box).append(set);
      const gear = $('.vk-gear', set), menu = $('.vk-dmenu', set);
      const close = () => { menu.hidden = true; gear.setAttribute('aria-expanded', 'false'); gear.classList.remove('on') };
      gear.onclick = e => { e.stopPropagation(); const open = menu.hidden; menu.hidden = !open; gear.setAttribute('aria-expanded', String(open)); gear.classList.toggle('on', open) };
      menu.onclick = e => { e.stopPropagation(); const a = e.target.closest('[data-a]'); if (a) { const on = !autoSay(); LS.set('dv_wcau', on ? '1' : '0'); a.setAttribute('aria-checked', String(on)); return }
        const pz = e.target.closest('[data-p]'); if (pz) { const on = !prStrict(); LS.set('dv_wcprs', on ? '1' : '0'); pz.setAttribute('aria-checked', String(on)); return }
        const t = e.target.closest('[data-t]'); if (t) { const on = !typing(); LS.set('dv_wctype', on ? '1' : '0'); t.setAttribute('aria-checked', String(on)); if (card && !busy && !card.mcPick && !card.classList.contains('flip')) show(); return }
        const b = e.target.closest('[data-d]'); if (!b) return; close(); if (b.dataset.d === wcMode()) return; LS.set('dv_wcdir', b.dataset.d); $$('[data-d]', menu).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)) }); if (card && !busy && !card.mcPick) show() };
      const out = e => { if (!box.isConnected) { set.remove(); document.removeEventListener('pointerdown', out, true); removeEventListener('keydown', esc1); return } if (!menu.hidden && !e.target.closest('.vk-set')) close() };
      const esc1 = e => { if (e.key === 'Escape' && !menu.hidden) close() };
      document.addEventListener('pointerdown', out, true); addEventListener('keydown', esc1) }
    $('.fc-no', box).onclick = () => answer(false); $('.fc-ok', box).onclick = () => answer(true); bUndo.onclick = () => undo();
    document.onkeydown = e => { if (!box.isConnected || e.target.closest('input,textarea') || e.metaKey || e.ctrlKey || e.altKey || !card) return;
      if (card.intGo) { if (e.key === 'Enter' || e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); card.intGo() } return }
      if (card.mcPick) { if (/^[1-4]$/.test(e.key) && $$('.vk-mco .opt', card)[+e.key - 1]) { e.preventDefault(); card.mcPick(+e.key - 1) } return }
      if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); if (e.key === ' ' && document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); card.flip() }
      else if (e.key === 'ArrowRight' || e.key === '2') { e.preventDefault(); answer(true) } else if (e.key === 'ArrowLeft' || e.key === '1') { e.preventDefault(); answer(false) }
      else if (e.key === 'Backspace' || e.key === 'z') { e.preventDefault(); undo() } };
    show();
  }

  /* сортировка перед новым набором (03.12): новое слово тянешь вверх — «Учить», вниз — «Уже знаю».
     «Уже знаю» ставит слово на проверку через 2 недели. done(learnL) получает слова, выбранные учить */
  function wcPick(host, cand, need, done, onPick) {
    let i = 0, hist = [], learn = [], drag = null; const hover = matchMedia('(hover:hover)').matches;
    host.innerHTML = `<div class="vk-pk"><div class="vk-pkh"><b>Выбери новые слова</b><span class="muted small">Знакомые сразу убирай, чтобы не тратить на них время</span></div>
      <button class="vk-pkz up" type="button"><span>${ARR_L.replace('M20 12H5M11 5.5 4.5 12l6.5 6.5', 'M12 20V5M5.5 11 12 4.5l6.5 6.5')}Учить</span><b class="n">0 из ${need}</b></button>
      <div class="vk-pks"></div>
      <button class="vk-pkz dn" type="button"><span>${ARR_L.replace('M20 12H5M11 5.5 4.5 12l6.5 6.5', 'M12 4v15M5.5 13 12 19.5l6.5-6.5')}Уже знаю</span><b class="n">0</b></button>
      <p class="fc-hint">${hover ? 'Стрелка вверх: учить, вниз: уже знаю. Можно нажать на зону' : 'Смахни карточку вверх, чтобы учить, или вниз, если слово уже знаешь'}</p>
      <div class="btns" style="justify-content:center"><button class="iconbtn vk-pku" type="button" aria-label="Вернуть прошлую карточку" disabled>${IC.undo}</button><button class="btn small vk-pkskip" type="button">Пропустить выбор</button></div></div>`;
    const S = $('.vk-pks', host), zU = $('.vk-pkz.up', host), zD = $('.vk-pkz.dn', host), bU = $('.vk-pku', host); let known = 0;
    const upd = () => { if (onPick) onPick(learn); $('.n', zU).textContent = `${learn.length} из ${need}`; $('.n', zD).textContent = known; bU.disabled = !hist.length };
    const end = () => { document.removeEventListener('keydown', kd); done(learn) };
    function draw() { upd(); if (learn.length >= need || i >= cand.length) { end(); return }
      const w = cand[i]; wPre(cand.slice(i + 1, i + 3));
      S.innerHTML = `<div class="vk-pkc" tabindex="0">${wImg(w)}<div class="fc-w" lang="de">${wDe(w.de)} <button class="vk-say sm" type="button" data-sw aria-label="Озвучить"><img src="img/ui_say.webp" alt=""></button></div><div class="fc-r vk-pkr" aria-label="Перевод скрыт, нажми на карточку">${esc(w.ru)}</div>${w.ex ? `<div class="vk-fex"><div lang="de">${exDe(w)}</div></div>` : ''}<div class="fc-tag" aria-hidden="true"></div></div>`;
      const c = $('.vk-pkc', S); $('[data-sw]', c).onclick = e => { e.stopPropagation(); sayWord(w.de) };
      if (LS.get('dv_wcau') !== '0') setTimeout(() => { if (c.isConnected && !c.classList.contains('out')) sayWord(w.de) }, 220);
      c.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; drag = { id: e.pointerId, y: e.clientY, dy: 0 }; try { c.setPointerCapture(e.pointerId) } catch (er) { } c.classList.add('drag') });
      c.addEventListener('pointermove', e => { if (!drag || drag.id !== e.pointerId) return; drag.dy = e.clientY - drag.y; c.style.transform = `translateY(${drag.dy}px)`; const t = $('.fc-tag', c);
        c.classList.toggle('lean-ok', drag.dy < -24); c.classList.toggle('lean-no', drag.dy > 24); t.textContent = drag.dy < 0 ? 'Учить' : 'Уже знаю'; t.style.opacity = Math.min(1, Math.max(0, (Math.abs(drag.dy) - 24) / 60)) });
      const up = e => { if (!drag || drag.id !== e.pointerId) return; const dy = drag.dy; drag = null; c.classList.remove('drag');
        if (Math.abs(dy) > Math.min(80, c.offsetHeight * .3)) put(dy < 0); else { if (Math.abs(dy) < 8 && e.type === 'pointerup') c.classList.toggle('open'); c.style.transform = ''; c.classList.remove('lean-ok', 'lean-no'); $('.fc-tag', c).style.opacity = 0 } };
      c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up) }
    function put(toLearn) { if (i >= cand.length || $('.vk-pkc.out', S)) return; const w = cand[i], id = wid(w), prev = P[id] ? Object.assign({}, P[id]) : null;
      if (toLearn) learn.push(w); else { known++; save(id, { done: 1, s: ivBox(14), t: today() + 14, iv: 14, e: 2.5, lp: 0, k: 1 }) }
      hist.push({ toLearn, id, prev }); logE('pick', { w: w.lv + '.' + w.n, l: toLearn ? 1 : 0 });
      const c = $('.vk-pkc', S); if (c) { c.classList.add('out', toLearn ? 'lean-ok' : 'lean-no'); c.style.transform = `translateY(${toLearn ? -260 : 260}px) scale(.6)` }
      i++; setTimeout(draw, 180) }
    function undoPk() { if (!hist.length) return; const h = hist.pop(); i--; if (h.toLearn) learn.pop(); else { known--; if (h.prev) P[h.id] = Object.assign(h.prev, { ts: Date.now() }); else P[h.id] = { done: 0, s: 0, t: 0, ts: Date.now() }; store.set(P); cloudDirty(h.id) } draw() }
    const kd = e => { if (!host.isConnected) { document.removeEventListener('keydown', kd); return } if (e.target.closest('input,textarea')) return;
      if (e.key === ' ' || e.key === 'Enter') { const c = $('.vk-pkc', S); if (c && !e.target.closest('button')) { e.preventDefault(); c.classList.toggle('open') } } else if (e.key === 'ArrowUp') { e.preventDefault(); put(true) } else if (e.key === 'ArrowDown') { e.preventDefault(); put(false) } else if (e.key === 'Backspace' || e.key === 'z') { e.preventDefault(); undoPk() } };
    document.addEventListener('keydown', kd);
    zU.onclick = () => put(true); zD.onclick = () => put(false); bU.onclick = undoPk;
    $('.vk-pkskip', host).onclick = () => { while (learn.length < need && i < cand.length) { learn.push(cand[i]); i++ } end() };
    draw() }
  /* список трудных слов на экране конца круга */
  const hardHtml = L => L.length ? `<div class="vk-hard"><div class="t">Трудные слова этого круга</div>${L.slice(0, 8).map(w => `<div class="r"><span lang="de">${wDe(w.de)}</span><span class="muted">${esc(w.ru)}</span></div>`).join('')}${L.length > 8 ? `<div class="tiny muted">и ещё ${L.length - 8}</div>` : ''}</div>` : '';
  /* интервальный повтор по SM-2: у слова свой интервал iv (дни) и лёгкость e; знал сразу → iv × e, ошибся → завтра и e меньше */
  const ivBox = iv => iv >= 60 ? 6 : iv >= 30 ? 5 : iv >= 14 ? 4 : iv >= 7 ? 3 : iv >= 3 ? 2 : iv >= 1 ? 1 : 0;

  /* ---------- 03.12: «Вставь слово» и «Слушать» по своим словам ----------
     Слова: те, что ты уже учишь в карточках (сначала те, что пора повторить). Если таких меньше 8, берутся первые слова последнего уровня. */
  async function wcMine() {
    const ds = await allDecks(), all = Object.values(ds).flat();
    const mine = all.filter(w => wst(w)).sort((a, b) => wst(a).t - wst(b).t);
    if (mine.length >= 8) return { words: mine, all, label: 'Твои слова из карточек' };
    const lv = LS.get('vkwclv:' + nkey(NICK)), L = ds[lv] || ds.A1 || ds[Object.keys(ds)[0]] || [];
    return { words: mine.concat(L.filter(w => !wst(w)).slice(0, 30)), all, label: mine.length ? 'Твои слова и первые слова уровня' : 'Первые слова уровня ' + (ds[lv] ? lv : 'A1') };
  }
  /* где в примере стоит само слово: индекс токена или -1 */
  const gapTok = w => { if (!w.ex) return null; const parts = noDot(w.ex).split(/([A-Za-zÄÖÜäöüß]+)/), keys = stemsOf(w.de + ' ' + (w.forms || ''), false);
    if (!keys.length) return null; for (let i = 1; i < parts.length; i += 2) { const f = hlFold(parts[i]); if (keys.some(k => k.x ? f === k.s : f.startsWith(k.s))) return { parts, i } } return null };
  const baseDe = w => String(w.de || '').replace(/^(der|die|das)\s+/, '').replace(/\s*\(.*?\)/g, '').split(/[,;/]/)[0].trim();
  const gapFail = w => { if (!wst(w)) return; const p = wst(w); save(wid(w), { done: 1, s: 0, t: today(), iv: 0, e: Math.max(1.3, (p.e || 2.5) - .2), lp: (p.lp || 0) + 1 }) };

  async function runGap() {
    let src; try { await wcIdx(); src = await wcMine() } catch (e) { return fail('vk-w-gap') }
    if (location.hash !== '#vk-w-gap') return;
    const head = topbar('vk-w', 'Вставь слово');
    const qs = []; for (const w of shuf(src.words)) { if (!w.exru) continue; const g = gapTok(w); if (g && g.parts[g.i].length > 1) qs.push({ w, g }); if (qs.length >= 10) break }
    if (qs.length < 3) { $('#app').innerHTML = head + `<div class="start done"><img src="img/pip_happy.webp" alt=""><h2>Пока мало слов</h2><p class="muted">Пройди пару кругов карточек, и тест соберётся из твоих слов.</p><div class="btns"><a class="btn primary" href="#vk-w">К карточкам</a></div></div>`; return }
    const pool = src.all.filter(w => w.ex);
    const optsFor = (w, ans) => { const fa = hlFold(ans), seen = new Set([fa]), out = [];
      const same = shuf(pool.filter(x => x !== w && x.pos === w.pos && x.lv === w.lv)), any = shuf(pool.filter(x => x !== w && x.pos === w.pos));
      for (const x of same.concat(any)) { if (out.length >= 3) break; const g = gapTok(x); let t = g ? g.parts[g.i] : baseDe(x); if (!t || / /.test(t)) continue;
        if (w.pos !== 'n') t = /^[A-ZÄÖÜ]/.test(ans) ? t[0].toUpperCase() + t.slice(1) : x.pos === 'n' ? t : t[0].toLowerCase() + t.slice(1);
        const f = hlFold(t); if (seen.has(f)) continue; seen.add(f); out.push(t) }
      return shuf(out.concat([ans])) };
    let k = 0, okN = 0; const bad = [];
    auWarm(qs.slice(0, 4).map(q => q.w.ex));
    const show = () => {
      if (location.hash !== '#vk-w-gap') return;
      if (k >= qs.length) return finish();
      const { w, g } = qs[k], ans = g.parts[g.i], opts = optsFor(w, ans);
      const sent = g.parts.map((p, i) => i === g.i ? '<span class="vk-gapb">&nbsp;</span>' : esc(p)).join('');
      $('#app').innerHTML = head + `<div class="vk-gapw"><div class="vk-gpt"><span>${k + 1} / ${qs.length}</span><div class="bar thin"><i style="width:${k / qs.length * 100}%"></i></div></div>
        <div class="vk-gapc">${IC_INF}<div class="vk-ask">Какое слово пропущено?</div><div class="vk-gs" lang="de">${sent}</div>${w.exru ? `<div class="vk-gsr">${esc(noDot(w.exru))}</div>` : ''}</div>
        <div class="vk-gopts">${opts.map((t, j) => `<button class="opt" type="button" data-art="no" data-j="${j}" lang="de"><kbd>${j + 1}</kbd>${esc(t)}</button>`).join('')}</div>
        <div class="vk-gnx" hidden><button class="btn primary block" type="button">Дальше</button></div></div>`;
      const box = $('.vk-gapw'), card = $('.vk-gapc', box), nx = $('.vk-gnx', box); let done = false, tm = 0;
      $('.vk-inf', card).onclick = e => { e.stopPropagation(); const b = e.currentTarget, open = !b.classList.contains('on'); $$('.vk-tipb', card).forEach(x => x.remove()); b.classList.toggle('on', open); if (open) { const t = mkEl('<div class="vk-tipb" role="tooltip"></div>'); t.textContent = 'Выбери слово, которое стоит на месте пропуска. Внизу перевод предложения. Клавиши 1–4.'; b.after(t) } };
      const next = () => { clearTimeout(tm); k++; show() };
      const pick = j => { if (done) return; done = true; const t = opts[j], ok = hlFold(t) === hlFold(ans);
        $$('.vk-gopts .opt', box).forEach((b, i) => { b.classList.add('locked'); b.disabled = true; if (hlFold(opts[i]) === hlFold(ans)) b.classList.add('right'); else if (i === j) b.classList.add('wrong') });
        const gb = $('.vk-gapb', card); gb.textContent = ans; gb.classList.add(ok ? 'ok' : 'no');
        if (ok) { okN++; goalAdd() } else { bad.push(w); gapFail(w) }
        try { window.sayWord(w.ex) } catch (e) { }
        logE('gap', { w: w.lv + '.' + w.n, ok: ok ? 1 : 0 });
        nx.hidden = false; $('button', nx).onclick = next; if (ok) tm = setTimeout(() => { if (location.hash === '#vk-w-gap' && $('.vk-gapw') === box) next() }, 2200) };
      $$('.vk-gopts .opt', box).forEach(b => b.onclick = () => pick(+b.dataset.j));
      document.onkeydown = e => { if (location.hash !== '#vk-w-gap' || !box.isConnected) { document.onkeydown = null; return } if (e.target.closest && e.target.closest('input,textarea')) return; const j = '1234'.indexOf(e.key); if (j >= 0 && j < opts.length) pick(j); else if (e.key === 'Enter' && done) next() };
      scrollTo(0, 0) };
    const finish = () => { document.onkeydown = null;
      $('#app').innerHTML = head + `<div class="start done"><img src="img/${okN === qs.length ? 'pip_fire' : 'pip_happy'}.webp" alt=""><h2>${okN} из ${qs.length} верно</h2>
        ${bad.length ? `<p class="muted">Эти слова вернутся в карточках сегодня:</p><div class="vk-gbad">${bad.map(w => `<div><b lang="de">${wDe(w.de)}</b><span>${esc(w.ru)}</span></div>`).join('')}</div>` : '<p class="muted">Ни одной ошибки.</p>'}
        <div class="btns"><a class="btn primary" href="#vk-w-gap" data-again>Ещё 10</a><a class="btn" href="#vk-w">К карточкам</a></div></div>`;
      $('[data-again]').onclick = e => { e.preventDefault(); runGap() } };
    show();
  }

  /* «Слушать»: слово, пауза, пример, пауза, следующее. Конец звука ловим по аудио-элементу Пипа */
  const sayP = t => new Promise(res => { let started = false, n = 0; try { window.sayWord(t) } catch (e) { return res() }
    const tick = () => { const a = AU.el, playing = a && !a.paused && !a.ended && a.currentTime > 0; if (playing) started = true; n++;
      if ((started && !playing) || (!started && n > 25) || n > 120) return res(); setTimeout(tick, 120) };
    setTimeout(tick, 200) });
  async function runListen() {
    let src; try { await wcIdx(); await wimgLoad(); src = await wcMine() } catch (e) { return fail('vk-w-listen') }
    const H = '#vk-w-listen'; if (location.hash !== H) return;
    const L = shuf(src.words.filter(w => w.ex)).slice(0, 20); let k = 0, on = false, run = 0; if (!L.length) { $('#app').innerHTML = topbar('vk-w', 'Слушать') + '<div class="start done"><img src="img/pip_happy.webp" alt=""><h2>Пока мало слов</h2><p class="muted">Пройди пару кругов карточек, и здесь появятся слова с примерами.</p><div class="btns"><a class="btn primary" href="#vk-w">К карточкам</a></div></div>'; return }
    $('#app').innerHTML = topbar('vk-w', 'Слушать') + `<div class="vk-lsw"><div class="vk-gpt"><span class="n"></span><div class="bar thin"><i></i></div></div><div class="vk-lsc"></div>
      <div class="vk-lsk"><button class="iconbtn" type="button" data-p aria-label="Назад">${IC.back}</button><button class="vk-lsp" type="button" data-play aria-label="Слушать"></button><button class="iconbtn vk-lsn" type="button" data-n aria-label="Дальше">${IC.back}</button></div>
      <p class="vk-lsh">${esc(src.label)} · ${L.length} ${ru(L.length, 'слово', 'слова', 'слов')}. Можно убрать телефон и просто слушать.</p></div>`;
    const box = $('.vk-lsw'), card = $('.vk-lsc', box), bp = $('[data-play]', box);
    const PLAY = '<svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>', PAUSE = '<svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
    const paint = () => { const w = L[k]; $('.n', box).textContent = `${k + 1} / ${L.length}`; $('.bar i', box).style.width = (k / L.length * 100) + '%';
      card.innerHTML = `${wImg(w)}<div class="fc-w" lang="de">${wDe(w.de)}</div><div class="fc-r">${esc(w.ru)}</div><div class="vk-fex"><div lang="de">${exDe(w)}</div>${w.exru ? `<div class="muted">${exRu(w)}</div>` : ''}</div>`;
      bp.innerHTML = on ? PAUSE : PLAY; bp.setAttribute('aria-label', on ? 'Пауза' : 'Слушать'); card.classList.remove('say1', 'say2') };
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const loop = async my => { while (on && my === run && location.hash === H) { const w = L[k]; paint(); auWarm(L.slice(k + 1, k + 3).flatMap(x => [x.de, x.ex]));
        card.classList.add('say1'); await sayP(w.de); if (my !== run || !on) return; await wait(700); if (my !== run || !on) return;
        card.classList.remove('say1'); card.classList.add('say2'); await sayP(w.ex); if (my !== run || !on) return; await wait(1300); if (my !== run || !on) return;
        if (k >= L.length - 1) { on = false; paint(); $('.vk-lsh', box).textContent = 'Круг прослушан, можно послушать ещё раз'; k = 0; return } k++ } };
    const play = v => { on = v; run++; paint(); if (on) loop(run); else { try { AU.el && AU.el.pause() } catch (e) { } try { AU.src && AU.src.stop() } catch (e) { } } };
    bp.onclick = () => play(!on);
    $('[data-n]', box).onclick = () => { k = (k + 1) % L.length; play(on) };
    $('[data-p]', box).onclick = () => { k = (k - 1 + L.length) % L.length; play(on) };
    document.onkeydown = e => { if (location.hash !== H || !box.isConnected) { document.onkeydown = null; return } if (e.target.closest && e.target.closest('input,textarea')) return; if (e.key === ' ') { e.preventDefault(); bp.click() } else if (e.key === 'ArrowRight') $('[data-n]', box).click(); else if (e.key === 'ArrowLeft') $('[data-p]', box).click() };
    addEventListener('hashchange', function off() { if (location.hash !== H) { on = false; run++; try { AU.el && AU.el.pause() } catch (e) { } removeEventListener('hashchange', off) } });
    paint(); scrollTo(0, 0);
  }

  async function runQuick() {
    let ds; try { await wcIdx(); await wimgLoad(); ds = await allDecks() } catch (e) { return fail('vk-w-quick') }
    const H = '#vk-w-quick'; if (location.hash !== H) return;
    const all = Object.values(ds).flat(), byId = new Map(all.map(w => [wid(w), w])), L = sdGet(), R = sdReady(L).filter(x => byId.has(x.id)), head = topbar('vk-w', 'Быстрый повтор');
    if (!R.length) { const nx = sdNext(L), m = nx ? Math.max(1, Math.ceil((nx - Date.now()) / 6e4)) : 0;
      $('#app').innerHTML = head + `<div class="start done"><img src="img/pip_happy.webp" alt=""><h2>${m ? 'Пока рано' : 'На сегодня всё'}</h2><p class="muted">${m ? `Новые слова лучше повторить через ${m} ${ru(m, 'минуту', 'минуты', 'минут')}.` : 'Новые слова вернутся завтра в обычном повторе.'}</p><div class="btns"><a class="btn primary" href="#vk-w">К карточкам</a></div></div>`; return }
    $('#app').innerHTML = head + '<div id="vkfc"></div>'; scrollTo(0, 0);
    const ids = new Set(R.map(x => x.id)); let marked = false;
    const mark = () => { if (marked) return; marked = true; sdSet(sdGet().map(x => ids.has(x.id) ? Object.assign(x, { st: x.st + 1 }) : x)) };
    const words = shuf(R.map(x => byId.get(x.id))); auWarm(words.slice(0, 6).map(w => w.de));
    fcDeck($('#vkfc'), words, { pool: all, end: () => { mark(); const more = sdGet().some(x => ids.has(x.id) && x.st < SD_AT.length);
      return mkEl(`<div class="start done"><img src="img/pip_fire.webp" alt=""><h2>Быстрый повтор пройден</h2><p class="muted">${more ? 'Ещё раз эти слова попрошу примерно через час. Так они держатся дольше.' : 'Завтра эти слова вернутся в обычном повторе.'}</p><div class="btns"><a class="btn primary" href="#vk-w">К карточкам</a></div></div>`) } });
  }

  async function runWC(lv, day) {
    let ds; const dI = day ? (plGet() || { L: [] }).L.find(x => x.k === 'w') : null, nlv = lv || (dI && dI.lv) || ''; try { await wcIdx(); await wimgLoad(); ds = lv ? { [lv]: await wcDeck(lv) } : await allDecks() } catch (e) { return location.hash.startsWith('#vk-w-') ? fail() : undefined }
    const hash = location.hash; if (!hash.startsWith('#vk-w-')) return;
    const all = Object.values(ds).flat(), back = day ? '' : 'vk-w'; if (lv) LS.set('vkwclv:' + nkey(NICK), lv);
    const due = all.filter(isDue).sort((a, b) => wst(a).t - wst(b).t || wst(a).s - wst(b).s);
    if (!lv) { const cap = wcCap(due.length); if (cap < due.length) { due.sort((a, b) => (a.fr || 99999) - (b.fr || 99999)); due.length = cap } }
    let round = due.slice(0, WC_N);
    const PK = 'vkwpk:' + nkey(NICK) + ':' + nlv, byId = new Map(all.map(w => [wid(w), w]));
    let pend = []; try { pend = JSON.parse(LS.get(PK) || '[]').map(id => byId.get(id)).filter(w => w && !wst(w)) } catch (e) { }
    pend = pend.slice(0, Math.max(0, WC_N - round.length)); round = round.concat(pend);
    const pIds = new Set(pend.map(wid)), savePk = L => LS.set(PK, JSON.stringify(pend.concat(L).map(wid)));
    const lim = day ? (dI ? dI.nw - Math.max(0, sdGet().length - dI.sd) : 0) : WC_NEW;
    const nNew = nlv && round.length < WC_N ? Math.max(0, Math.min(lim - pend.length, WC_N - round.length)) : 0, cand = nNew ? (day ? ds[nlv] || [] : all).filter(w => !wst(w) && !pIds.has(wid(w))).slice(0, nNew * 4) : [];
    const head = topbar(back, lv ? lv + ' · карточки' : day ? 'Слова' : 'Повтор слов', lv ? `<a class="btn small vk-wlist" href="#vk-w-${lv}">Список</a>` : '');
    const empty = () => { $('#app').innerHTML = head + `<div class="start done"><img src="img/pip_fire.webp" alt=""><h2>Повторять нечего</h2><p class="muted">Все слова на сегодня повторены. Возьми новые в любом уровне.</p><div class="btns"><a class="btn primary" href="#vk-w">К уровням</a></div></div>`; if (day) plDone('w') };
    if (!round.length && !cand.length && lv) round = shuf(all).slice(0, WC_N);
    if (!round.length && !cand.length) return empty();
    $('#app').innerHTML = head + '<div id="vkfc"></div>'; scrollTo(0, 0);
    if (cand.length) { auWarm(cand.slice(0, 4).map(w => w.de)); await new Promise(res => wcPick($('#vkfc'), cand, nNew, L => { round = round.concat(L); res() }, savePk));
      if (location.hash !== hash) return; if (!round.length) return empty(); scrollTo(0, 0) }
    round = shuf(round); auWarm(round.slice(0, 6).map(w => w.de));
    const rate = (w, r) => { const id = wid(w), prev = P[id] ? Object.assign({}, P[id]) : null, p = wst(w), td = today(); if (!p) sdAdd(id);
      let e = p && p.e || 2.5, iv = p ? (p.iv != null ? p.iv : IV[p.s] || 0) : 0, lp = p && p.lp || 0, t;
      if (r === 'ok') { iv = p ? Math.min(365, Math.max(iv + 1, Math.round(Math.max(iv, 1) * e))) : 1; e = Math.min(3, e + .05); t = td + iv }
      else if (r === 'fail') { e = Math.max(1.3, e - .2); lp++; iv = 0; t = td }
      else { iv = 1; t = td + 1 }
      if (p) wcCapHit(); save(id, { done: 1, s: ivBox(iv), t, iv, e: Math.round(e * 100) / 100, lp });
      return () => { if (prev) P[id] = Object.assign(prev, { ts: Date.now() }); else P[id] = { done: 0, s: 0, t: 0, ts: Date.now() }; store.set(P); cloudDirty(id) } };
    fcDeck($('#vkfc'), round, { rate, pool: all, fresh: w => !wst(w), end: (okL, hardL, again) => { plDone('w'); rsEnd();
      const nH = hardL.length, left = all.filter(isDue).length + (lv ? all.filter(w => !wst(w)).length : 0);
      const end = mkEl(`<div class="start done"><img src="img/pip_happy.webp" alt=""><h2>${nH ? 'Все слова круга выучены' : 'Все слова круга знаешь'}</h2><p class="muted">${sdNext(sdGet()) ? 'Через 15 минут загляни в быстрый повтор новых слов, потом ещё раз через час. Завтра они вернутся в карточках.' : nH ? 'Трудные слова покажу завтра, потом через 3 дня, неделю и дальше. Так они уходят в долгую память.' : 'Знакомые слова вернутся через несколько дней, чтобы не забылись.'}</p><div class="fc-sum"><div class="ok"><b>${okL.length}</b><span>знал сразу</span></div><div class="no"><b>${nH}</b><span>трудных выучил</span></div></div>${hardHtml(hardL)}<div class="btns"></div></div>`);
      const bs = $('.btns', end), add = (t, cls, fn) => { const b = mkEl(`<button class="btn ${cls}" type="button">${t}</button>`); b.onclick = fn; bs.append(b) };
      if (left) add('Следующие карточки', 'primary', () => runWC(lv, day)); if (nH) add('Закрепить трудные', left ? '' : 'primary', again);
      bs.append(mkEl(`<a class="btn" href="#${back}">${lv ? 'Все слова ' + lv : 'К уровням'}</a>`)); return end } });
  }

  /* ---------- styles ---------- */
  /* 03.12 unslop: тексты из index.html без восклицательных знаков и символ ✓ в чипах как иконка */
  { const TX = { 'Раздел пройден!': 'Раздел пройден', 'Ошибок нет. Так держать!': 'Ошибок нет', 'Готово!': 'Готово', 'Без единой ошибки!': 'Без единой ошибки',
      'Все карточки пройдены!': 'Все карточки пройдены', 'Верно!': 'Верно.', 'Все карточки знаешь!': 'Все карточки знаешь', 'Знаешь все карточки круга!': 'Знаешь все карточки круга', 'Привет! Я Пип': 'Привет, я Пип' };
    const fix = root => { if (!root || root.nodeType !== 1) return; const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); const chk = []; let n;
      while ((n = tw.nextNode())) { const t = n.nodeValue, k = t.trim(); if (TX[k]) n.nodeValue = t.replace(k, TX[k]); else if (k === '✓' && n.parentElement && n.parentElement.classList.contains('chip')) chk.push(n) }
      chk.forEach(x => { const sp = x.parentElement; sp.classList.add('vk-gic'); sp.innerHTML = SV_CHK }) };
    const mo = new MutationObserver(ms => { for (const m of ms) m.addedNodes.forEach(fix) });
    const go = () => { const a = document.getElementById('app'); if (!a) return; fix(a); mo.observe(a, { childList: true, subtree: true }) };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go() }
  const css = `
#app .vk-qk{margin-top:12px}#app .vk-qk.on{background:#e3f4e8;box-shadow:inset 0 0 0 2px var(--ok),0 4px 0 var(--ok-edge)}#app div.vk-qk{opacity:.75}
#app .vk-top{margin-top:12px;padding:14px 16px 12px;border-radius:20px;background:var(--panel);box-shadow:inset 0 0 0 2px var(--line)}
#app .vk-top .h{display:flex;justify-content:space-between;align-items:baseline;gap:10px}#app .vk-top .h>b{font-size:16px;font-weight:800}#app .vk-top .h span{font-size:15px;color:var(--muted);font-variant-numeric:tabular-nums;white-space:nowrap}#app .vk-top .h span b{color:var(--text,#1c1b19);font-weight:850}
#app .vk-top .bar{margin:10px 0 6px}#app .vk-top .s{font-size:13px;color:var(--muted)}
#app .vk-mn{display:flex;justify-content:center;width:100%;margin-top:6px}
#app .vk-mna,#app .vk-mnv{display:inline-flex;align-items:center;gap:6px;max-width:100%;border:0;border-radius:12px;padding:6px 10px;background:none;font:inherit;font-size:14px;font-weight:750;line-height:1.35;color:var(--muted);cursor:pointer;text-align:left}
#app .vk-mna:hover{color:var(--text,#1c1b19);background:#f3efe7}#app .vk-mnv{background:#fff4cf;color:#6b5310;font-weight:700}#app .vk-mna svg,#app .vk-mnv svg{flex:none}
#app .vk-mnf{display:flex;gap:8px;width:100%}#app .vk-mnf .field{flex:1;min-width:0;font-size:15px}
#app .vk-pkc{cursor:pointer}#app .vk-pkc .vk-pkr{transition:filter .2s,opacity .2s}#app .vk-pkc:not(.open) .vk-pkr{filter:blur(9px);opacity:.55;user-select:none}
#app .vk-modes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:12px}
#app .vk-mode{display:flex;flex-direction:column;align-items:center;gap:8px;padding:14px 10px 14px;border-radius:20px;background:var(--panel);box-shadow:inset 0 0 0 2px var(--line),0 4px 0 var(--line);text-decoration:none;color:inherit;text-align:center}
#app .vk-mode .im{display:grid;place-items:center;width:100%;height:76px;border-radius:14px;background:var(--t)}#app .vk-mode img{width:56px;height:56px;object-fit:contain}
#app .vk-mode div.tx{display:flex;flex-direction:column;gap:1px;min-width:0;max-width:100%}#app .vk-mode b{font-size:16px;font-weight:800;white-space:nowrap}#app .vk-mode span{font-size:13px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#app .vk-gpt{display:flex;align-items:center;gap:10px;font-size:14px;font-weight:800;color:var(--muted);font-variant-numeric:tabular-nums}#app .vk-gpt .bar{flex:1;margin:0}
#app .vk-gapc{position:relative;margin-top:14px;padding:52px 18px 22px;border-radius:24px;background:var(--panel);box-shadow:inset 0 0 0 2px var(--line),0 4px 0 var(--line);text-align:center}
#app .vk-gapc .vk-ask{position:absolute;top:18px;left:0;right:0;font-size:13px;font-weight:800;text-transform:uppercase;letter-spacing:.05em;color:var(--muted)}
#app .vk-gs{font-size:24px;font-weight:750;line-height:1.5}
#app .vk-gapb{display:inline-block;min-width:90px;border-bottom:3px solid var(--line);color:transparent;line-height:1.15;padding:0 4px}
#app .vk-gapb.ok{color:var(--ok-text);border-color:var(--ok);background:var(--ok-bg);border-radius:6px 6px 0 0}#app .vk-gapb.no{color:var(--warn);border-color:var(--warn-edge);background:var(--warn-bg);border-radius:6px 6px 0 0}
#app .vk-gsr{margin-top:12px;font-size:15px;color:var(--muted);line-height:1.4}
#app .vk-gopts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:16px}
#app .vk-gopts .opt{display:flex;align-items:center;justify-content:center;gap:8px;min-height:58px;padding:10px 12px 11px;text-align:center;font-size:18px;font-weight:800}
#app .vk-gopts .opt kbd{position:static;transform:none;flex:none}
@media(hover:none){#app .vk-gopts .opt kbd{display:none}}
#app .vk-gnx{margin-top:14px}#app .vk-gnx .btn{width:100%}
#app .vk-gbad{display:flex;flex-direction:column;gap:6px;width:100%;max-width:420px;margin:6px auto 4px;text-align:left}#app .vk-gbad div{display:flex;justify-content:space-between;gap:10px;padding:10px 14px;border-radius:14px;background:var(--panel);box-shadow:inset 0 0 0 2px var(--line)}#app .vk-gbad span{color:var(--muted)}
#app .vk-lsc{display:flex;flex-direction:column;align-items:center;gap:10px;margin-top:14px;padding:22px 18px;border-radius:24px;background:var(--panel);box-shadow:inset 0 0 0 2px var(--line),0 4px 0 var(--line);text-align:center;min-height:330px;justify-content:center}
#app .vk-lsc .vk-wim.emo{width:min(150px,44%)}#app .vk-lsc .vk-wim img{max-height:150px}#app .vk-lsc .fc-w{font-size:34px}#app .vk-lsc .fc-r{font-size:19px}
#app .vk-lsc .vk-fex{border-top:0;background:#f6f2ea;border-radius:14px;padding:10px 14px;transition:box-shadow .2s}
#app .vk-lsc .fc-w{transition:color .2s}#app .vk-lsc.say1 .fc-w{color:var(--blue-text)}#app .vk-lsc.say2 .vk-fex{box-shadow:inset 0 0 0 2px var(--blue-text)}
#app .vk-lsk{display:flex;align-items:center;justify-content:center;gap:22px;margin-top:20px}
#app .vk-lsk .vk-lsn svg{transform:scaleX(-1)}
#app .vk-lsp{display:grid;place-items:center;width:72px;height:72px;border:0;border-radius:50%;background:var(--brand);color:#fff;box-shadow:0 4px 0 var(--brand-edge);cursor:pointer;padding:0}
#app .vk-lsh{margin-top:16px;text-align:center;font-size:14px;color:var(--muted)}
#app .g-rue{white-space:pre-line;margin-top:8px;padding-top:8px;border-top:1px dashed color-mix(in srgb,currentColor 25%,transparent);font-size:15px;line-height:1.45;color:var(--muted)}
@media(max-width:640px){#app .vk-bn:not(.vk-grb){display:flex;flex-direction:column;justify-content:flex-start;gap:4px;min-height:0;padding:0 18px 18px;background:#1c1b19}
#app .vk-bn:not(.vk-grb) img{position:relative;order:-1;display:block;top:auto;right:auto;bottom:auto;width:calc(100% + 36px);max-width:none;height:auto;aspect-ratio:auto;height:clamp(150px,46vw,200px);object-fit:cover;object-position:50% 45%;background:url(img/vk_bn_bg.webp) 50% 45%/cover no-repeat;margin:0 -18px 12px;-webkit-mask-image:linear-gradient(180deg,#000 84%,transparent);mask-image:linear-gradient(180deg,#000 84%,transparent)}
#app .vk-bn:not(.vk-grb) .t{font-size:clamp(24px,7vw,30px);min-height:0}
#app .vk-bn:not(.vk-grb) .k{font-size:11px;letter-spacing:.08em}
#app .vk-bn:not(.vk-grb) .s{font-size:14px;-webkit-line-clamp:3}
#app .vk-bn:not(.vk-grb) .rw{margin-top:12px}#app .vk-bn:not(.vk-grb) .cta{height:42px;padding:0 16px}}
#app .vk-hd{container-type:inline-size}
#app .vk-hdt .grow{flex:1 1 auto;min-width:0}#app .vk-hdb{flex:none;white-space:nowrap}
#app .vk-hdt h1,#app .vk-hdt .grow .small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;overflow-wrap:normal}
@container (max-width:540px){#app .vk-hd .vk-hdb{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;width:auto;min-width:56px;max-width:62px;height:64px;padding:5px 5px 6px!important;border-radius:16px}
#app .vk-hd .vk-hdb span{display:block;font-size:10.5px;font-weight:750;line-height:1.08;text-align:center;white-space:normal}
#app .vk-hd .vk-hdb img{width:28px;height:28px;max-width:28px}#app .vk-hdt{gap:8px}}
#app .fc-hint{display:none!important}#app .fc-ctl{margin-top:20px}
#app .vk-inf{position:absolute;top:10px;right:10px;z-index:6;display:grid;place-items:center;width:34px;height:34px;padding:0;border:0;border-radius:50%;background:none;color:#b9b2a5;cursor:pointer;transition:color .15s,background .15s}
#app .vk-inf:hover,#app .vk-inf.on{color:var(--muted);background:#f3efe7}
#app .vk-prs{position:relative}
#app .vk-tipb{position:absolute;top:48px;right:10px;z-index:7;width:min(250px,calc(100% - 20px));padding:10px 12px;border-radius:14px;background:#f6f2ea;box-shadow:inset 0 0 0 2px var(--line);font-size:14px;line-height:1.4;font-weight:600;color:var(--text,#1c1b19);text-align:left;animation:fcIn .16s ease-out;cursor:default}
#app .fc-card:not(.mc) .fc-f .vk-wim.emo{width:min(180px,50%)}#app .fc-card:not(.mc) .fc-f .vk-wim img{max-height:180px}
#app .fc-card:not(.mc) .fc-f .fc-w{font-size:38px}#app .fc-card:not(.mc) .fc-f .fc-r{font-size:30px;font-weight:820}
#app .fc-card .fc-face .vk-fex{border-top:0;background:#f6f2ea;border-radius:14px;padding:10px 14px;max-width:none}
#app .fc-card .vk-ask{position:absolute;top:16px;left:0;right:0;font-size:13px;font-weight:800;text-transform:uppercase;letter-spacing:.05em;color:var(--muted)}
#app .fc-card .vk-typ{max-width:none}
#app .fc-card:not(.mc) .fc-f:has(.vk-ask){padding-top:44px}
#app .vk-set{position:relative;display:inline-flex;flex:none}
#app .vk-gear{color:var(--muted);transition:color .15s}
#app .vk-gear:hover,#app .vk-gear.on{color:var(--text,#1c1b19)}#app .vk-gear svg{transition:transform .3s ease}#app .vk-gear.on svg{transform:rotate(60deg)}
#app .vk-dmenu{position:absolute;top:calc(100% + 10px);right:0;z-index:30;width:min(300px,86vw);background:var(--panel);border-radius:18px;box-shadow:inset 0 0 0 2px var(--line),0 12px 32px rgba(40,30,10,.16);padding:8px;display:flex;flex-direction:column;gap:2px;animation:fcIn .16s ease-out}
#app .vk-dmenu[hidden]{display:none}#app .vk-dmh+button,#app .vk-dmenu button+.vk-dmh{margin-top:2px}#app .vk-dmenu button+.vk-dmh{border-top:1px solid var(--line);padding-top:12px;margin-top:6px}
#app .vk-dmenu .sw{flex:none;position:relative;width:44px;height:26px;border-radius:999px;background:#d9d4ca;transition:background .2s;opacity:1}#app .vk-dmenu .sw::after{content:"";position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:transform .2s}
#app .vk-dsw[aria-checked=true] .sw{background:var(--ok)}#app .vk-dsw[aria-checked=true] .sw::after{transform:translateX(18px)}#app .vk-dmenu button.vk-dsw{background:none}
#app .vk-dmh{font-size:13px;font-weight:800;text-transform:uppercase;letter-spacing:.03em;color:var(--muted);padding:8px 10px 6px;text-align:left}
#app .vk-dmenu button{display:flex;align-items:center;justify-content:space-between;gap:10px;border:0;background:none;border-radius:12px;padding:10px;text-align:left;font:inherit;cursor:pointer;color:inherit}
#app .vk-dmenu button:hover{background:color-mix(in srgb,var(--line) 45%,transparent)}
#app .vk-dmenu button span{display:flex;flex-direction:column;gap:1px}#app .vk-dmenu b{font-size:16px;font-weight:800}#app .vk-dmenu small{font-size:13px;color:var(--muted)}
#app .vk-dmenu i{display:grid;place-items:center;color:var(--ok-text);opacity:0}#app .vk-dmenu button.on i{opacity:1}#app .vk-dmenu button.on{background:var(--ok-bg)}
/* 03.12 карточки по образцу Duocards: стрелки-подсказки, выделенное слово, ввод ответа, пары, сортировка, дневная цель */
.vk-ws .vk-hl,#app .vk-hl{font-weight:850;color:var(--brand-text);background:color-mix(in srgb,var(--brand-bg) 70%,transparent);border-radius:5px;padding:0 2px}
#app .vk-fexf .muted .vk-hl,#app .vk-fex .muted .vk-hl{color:inherit;background:none;text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:3px}
#app .vk-swh{position:absolute;left:0;right:0;top:12px;display:flex;justify-content:space-between;padding:0 16px;pointer-events:none}
#app .vk-swh>div{display:flex;flex-direction:column;align-items:center;gap:2px;font-size:14px;line-height:1.25;width:46%}
#app .vk-swh svg{margin-bottom:4px}#app .vk-swh b{font-weight:850}
#app .vk-swh .l{color:#d9726a}#app .vk-swh .r{color:#5fa86b}
#app .fc-card .fc-b:has(.vk-swh){padding-top:96px}
#app .fc-card.rv .vk-swh{display:none}
#app .vk-verd:empty{display:none}#app .vk-verd{font-weight:850;font-size:15px;padding:4px 12px;border-radius:999px}
#app .vk-verd.ok{background:var(--ok-bg);color:var(--ok-text)}#app .vk-verd.bad{background:var(--warn-bg);color:var(--warn)}#app .vk-verd s{opacity:.8}
#app .fc-card.rv .vk-verd.bad{position:absolute;top:50px;left:50%;transform:translateX(-50%);white-space:nowrap;z-index:3}
#app .fc-card.rv:has(.vk-verd.bad) .fc-b{padding-top:96px}
#app .vk-ftools{display:flex;gap:10px;justify-content:center;margin-top:4px}
#app .vk-ftb{display:inline-flex;align-items:center;gap:6px;border:0;background:var(--blue-bg);color:var(--blue-text);font:inherit;font-size:14px;font-weight:800;padding:7px 14px 6px;border-radius:999px;cursor:pointer}
#app .vk-typ{display:flex;gap:8px;width:100%;max-width:420px;margin-top:4px}#app .vk-typ .field{flex:1 1 auto;min-width:0;font-size:17px;text-align:center}#app .vk-typ .btn{flex:none}
#app .vk-fcx{display:flex;justify-content:center;margin-top:12px}
#app .vk-kb{display:inline-flex;align-items:center;gap:8px;border:0;background:var(--panel);box-shadow:inset 0 0 0 2px var(--line);color:var(--muted);font:inherit;font-size:14px;font-weight:800;padding:8px 14px;border-radius:999px;cursor:pointer}
#app .vk-kb.on{background:var(--blue-bg);color:var(--blue-text);box-shadow:inset 0 0 0 2px var(--blue-text)}
#app .fc-pos{display:inline-flex;align-items:center;gap:8px}
#app .vk-fl{display:inline-flex;align-items:center;gap:4px;padding:2px 9px 2px 3px;border-radius:999px;font-size:13px;font-weight:850;color:#9c4a0a;background:conic-gradient(#ffd7ae var(--p),#f3efe8 0)}
#app .vk-fl img{width:22px;height:22px;object-fit:contain;filter:grayscale(.6);opacity:.75}#app .vk-fl.on img{filter:none;opacity:1}#app .vk-fl b{font-variant-numeric:tabular-nums}
#app .fc.prs .fc-ctl{display:none}
#app .vk-prs{background:var(--panel);border-radius:24px;box-shadow:inset 0 0 0 2px var(--line),0 4px 0 var(--line);padding:18px 14px 16px;text-align:center;animation:fcIn .22s ease-out}
#app .vk-prt{font-weight:850;font-size:18px;margin-bottom:12px}
#app .vk-prg{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-auto-rows:1fr;gap:10px 10px}
#app .vk-prg .opt{box-shadow:inset 0 0 0 2px var(--line),0 4px 0 var(--line);display:flex;align-items:center;justify-content:center;min-height:58px;height:100%;padding:10px 10px 11px;font-size:17px;font-weight:800;line-height:1.25;text-align:center;overflow-wrap:normal;hyphens:manual}#app .vk-prs .vk-prg{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}#app .vk-prg .opt>span{min-width:0;max-width:100%;text-wrap:balance}#app .vk-prg .opt.lw>span{hyphens:auto;overflow-wrap:anywhere}#app .opt .opn{display:block;margin-top:2px;font-size:.8em;font-weight:700;line-height:1.25;color:var(--muted)}#app .opt.locked .opn,#app .opt.right .opn,#app .opt.wrong .opn{color:inherit}

#app .vk-prg .opt.sel{box-shadow:inset 0 0 0 3px var(--blue-text),0 4px 0 var(--line)}
#app .vk-prg .opt.right{opacity:.4;box-shadow:inset 0 0 0 2px var(--ok),0 4px 0 var(--ok-edge)}#app .vk-prg .opt.wrong{box-shadow:inset 0 0 0 3px var(--warn-edge),0 4px 0 var(--warn-edge);background:var(--warn-bg)}
#app .vk-tskip{margin-top:8px}#app .fc-card.tight:not(.mc) .fc-f{gap:8px}#app .fc-card.tight:not(.mc) .fc-f .vk-wim img{max-height:72px}#app .fc-card.tight:not(.mc) .fc-f .vk-wim.emo{width:72px}#app .fc-card.tight:not(.mc) .fc-f .fc-r{font-size:24px}#app .fc-card.tight .vk-tskip{margin-top:0}#app .vk-lockv .btns{flex-direction:column;flex-wrap:nowrap;max-width:420px;margin-inline:auto}#app .vk-lockv .btns>.btn{flex:none;width:100%}#app .vk-lockv .vk-prskip{margin-top:2px}
#app .vk-prskip{margin-top:14px;border:0;background:none;font:inherit;font-size:15px;font-weight:800;color:var(--muted);text-decoration:underline;text-underline-offset:3px;cursor:pointer;padding:6px 10px}
#app .vk-pk{display:flex;flex-direction:column;gap:10px;margin-top:6px}
#app .vk-pkh{display:flex;flex-direction:column;gap:2px;text-align:center}#app .vk-pkh b{font-size:19px}
#app .vk-pkz{display:flex;align-items:center;justify-content:space-between;gap:10px;border:0;border-radius:18px;padding:16px 18px;font:inherit;font-weight:850;font-size:17px;cursor:pointer}
#app .vk-pkz span{display:inline-flex;align-items:center;gap:8px}
#app .vk-pkz.up{background:#dff1e2;color:#27693a;box-shadow:inset 0 0 0 2px #9fd0a8}#app .vk-pkz.dn{background:#ecebe8;color:#6b6760;box-shadow:inset 0 0 0 2px #d5d2cc}
#app .vk-pkz .n{font-variant-numeric:tabular-nums;font-size:15px}
#app .vk-pks{position:relative;min-height:250px}
#app .vk-pkc{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;min-height:250px;padding:18px 16px;text-align:center;border-radius:24px;background:var(--panel);box-shadow:inset 0 0 0 2px var(--line),0 4px 0 var(--line);touch-action:none;user-select:none;-webkit-user-select:none;cursor:grab;transition:transform .2s cubic-bezier(.2,.8,.2,1),opacity .2s;animation:fcIn .2s ease-out}
#app .vk-pkc.drag{transition:none;cursor:grabbing}#app .vk-pkc.out{opacity:0;pointer-events:none}
#app .vk-pkc .vk-wim{width:min(110px,32%)}#app .vk-pkc .vk-wim img{max-height:100px}#app .vk-pkc .fc-w{font-size:26px}
#app .vk-pkc.lean-ok{box-shadow:inset 0 0 0 3px var(--ok),0 4px 0 var(--ok-edge)}#app .vk-pkc.lean-no{box-shadow:inset 0 0 0 3px #bdb9b2,0 4px 0 #bdb9b2}
#app .vk-pkc.lean-ok .fc-tag{background:var(--ok-bg);color:var(--ok-text)}#app .vk-pkc.lean-no .fc-tag{background:#ecebe8;color:#6b6760}
#app .vk-goal{display:flex;align-items:center;gap:14px;margin-top:6px;padding:14px 16px;border-radius:20px;background:#fff4e6;box-shadow:inset 0 0 0 2px #f6d7b0}
#app .vk-gf{flex:none;width:64px;height:64px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(#f08a24 var(--p),#f3e3cf 0)}
#app .vk-gf img{width:52px;height:52px;border-radius:50%;background:#fff4e6;object-fit:contain;padding:4px;box-sizing:border-box;filter:grayscale(.55)}#app .vk-gf.on img{filter:none}
#app .vk-goal .t{font-weight:850;font-size:17px}#app .vk-goal .s{font-size:15px;color:var(--muted);margin-top:2px}#app .vk-goal .s b{color:#9c4a0a}
#app .vk-gst{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:10px}
#app .vk-gst>div{display:flex;flex-direction:column;align-items:center;gap:1px;padding:12px 6px 11px;border-radius:18px;background:var(--gt);box-shadow:inset 0 0 0 2px var(--ge),0 3px 0 var(--ge)}
#app .vk-gst b{font-size:28px;font-weight:900;line-height:1.1;letter-spacing:-.02em;font-variant-numeric:tabular-nums}#app .vk-gst span{font-size:14px;font-weight:750;opacity:.85}
#app .vk-gst .a{--gt:#eaf0fd;--ge:#d3dff8;color:var(--blue-text)}#app .vk-gst .b{--gt:#e6f4ea;--ge:#c9e6d2;color:var(--ok-text)}#app .vk-gst .c{--gt:#fdf0e2;--ge:#f2d8bb;color:#9c4a0a}
#app .vk-gogo{margin-top:12px;width:100%}
.vk-ws{position:fixed;inset:0;z-index:60;background:rgba(20,18,15,.45);display:grid;place-items:center;padding:16px}
.vk-wsb{position:relative;width:min(460px,100%);max-height:86vh;overflow:auto;background:var(--panel,#fff);border-radius:22px;padding:22px 18px 18px;display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center}
.vk-wsx{position:absolute;top:10px;right:10px}.vk-wsb .vk-wim{width:min(120px,36%)}.vk-wsb .fc-w{font-size:26px;display:flex;align-items:center;gap:8px}
.vk-wst{font-size:19px;font-weight:800}.vk-wsm{font-size:14px;color:var(--muted)}.vk-wse{font-size:15px;line-height:1.45;border-top:1px dotted var(--line);padding-top:10px;width:100%}.vk-wsl{font-size:14px}
#app .vk-fexf{margin-top:2px;max-width:100%}#app .vk-fexf div{font-size:16px;line-height:1.35}
#app .gopts .opt .g-ru{display:block;margin-top:6px;font-size:14px;font-weight:600;line-height:1.35;opacity:.8}#app .g-ruw{text-align:center;margin:-4px 0 8px;font-size:17px;font-weight:700;color:var(--muted)}
/* 02.12 карточки: выбор из вариантов, метка трудного слова, трудные слова в конце круга */
#app .fc-card.mc{height:auto;min-height:clamp(360px,56vh,460px);cursor:default;touch-action:auto}
#app .fc-card.mc .fc-in{position:relative;inset:auto}#app .fc-card.mc .fc-face{position:relative;inset:auto;justify-content:flex-start;padding:22px 16px 16px;gap:10px}
#app .fc-card.mc .vk-wim{width:min(120px,34%)}#app .fc-card.mc .vk-wim img{max-height:110px}#app .fc-card.mc .fc-w{font-size:26px}
#app .vk-mco{display:flex;flex-direction:column;gap:10px;width:100%;margin-top:6px;text-align:left}#app .vk-mco .opt{font-size:16px;font-weight:650}
#app .vk-rep{position:absolute;z-index:4;top:10px;left:50%;transform:translateX(-50%);white-space:nowrap;padding:4px 12px;border-radius:999px;background:#fff1d6;color:#8a5300;font-size:13px;font-weight:800;pointer-events:none}
#app .fc-card .vk-rep + .fc-in .fc-f{padding-top:40px}#app .fc-card.mc .vk-rep + .fc-in .fc-face{padding-top:46px}
#app .fc.mcq .fc-ctl{display:none}
#app .vk-hard{width:100%;box-sizing:border-box;margin:14px 0 4px;text-align:left;background:var(--panel);border-radius:16px;box-shadow:inset 0 0 0 2px var(--line);padding:12px 14px}
#app .vk-hard .t{font-weight:800;margin-bottom:6px}#app .vk-hard .r{display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-top:1px solid var(--line)}#app .vk-hard .r span:last-child{text-align:right}
/* админ-панель */
#app .vk-ad-st{grid-template-columns:repeat(3,minmax(0,1fr))}#app .vk-ad-st .bad b{color:var(--warn)}
#app .vk-ad-row{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border:0;background:var(--panel);border-radius:16px;box-shadow:inset 0 0 0 2px var(--line);padding:12px 14px;margin-bottom:8px;font:inherit;color:inherit;cursor:pointer}
#app div.vk-ad-row{cursor:default}#app .vk-ad-row .t{font-weight:800}#app .vk-ad-row .s{font-size:14px;margin-top:2px}#app .vk-ad-row .bad,#app .vk-ad-err{color:var(--warn)}
#app .vk-ad-err pre{white-space:pre-wrap;font-size:11px;line-height:1.35;margin:6px 0 0;color:var(--muted);max-height:160px;overflow:auto}
#app .vk-ad-sess{margin:14px 0 6px;font-weight:800;font-size:14px;color:var(--muted)}
#app .vk-ad-ev{display:flex;gap:8px;align-items:baseline;padding:6px 0;border-top:1px solid var(--line);font-size:14px}#app .vk-ad-ev .tm{flex:none;color:var(--muted);font-variant-numeric:tabular-nums;font-size:12px}
#app .vk-ad-ev .kd{flex:none;font-weight:800;font-size:12px;padding:1px 8px;border-radius:999px;background:var(--panel-2)}#app .vk-ad-ev.k-err .kd,#app .vk-ad-ev.k-fail .kd{background:var(--warn-bg);color:var(--warn)}
#app .vk-ad-ev .pt{color:var(--muted);font-size:12px}#app .vk-ad-ev .grow{min-width:0;overflow-wrap:anywhere}
#app .sec-title .btn.small{float:right;margin-top:-6px}
.vk-h{font-size:22px;margin:2px 2px 0}
/* под кнопкой объёмный край 4px: текст оптически по центру всей кнопки, а не только её лица */
#app .btn{padding-top:14px;padding-bottom:10px}
/* шрифт сайта Nunito; листы заданий (.sheet) остаются на своём Fira Sans */
body{font-family:"Nunito",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif}
/* главная: блок «Словарь» повторял кнопку «Мой словарь» в шапке */
#app .sec-title:has(+ a.item[href="#dict"]),#app .sec-title + a.item[href="#dict"]{display:none}
#app .vk-aerr{display:flex;align-items:center;justify-content:center;gap:6px;margin:10px 0 2px;padding:10px 14px;border-radius:14px;background:#fdecd8;color:#9a3b00;font-weight:800;font-size:15px;text-decoration:none;box-shadow:0 3px 0 #f1c9a0}#app .vk-aerr::before{content:"";width:18px;height:18px;background:url(img/pip_sad.webp) center/contain no-repeat}#app .start.done .btns .vk-aerr{margin:0}
/* артикли везде в своём цвете (der синий, das зелёный, die красный), и после ответа тоже: верный с рамкой и галочкой в углу, неверный с крестиком, остальные бледнеют */
#app button[data-art]{position:relative}
#app button[data-art=der]{background:var(--blue-bg)!important;color:var(--blue-text)!important;box-shadow:0 4px 0 #b6caee!important}
#app button[data-art=das]{background:var(--ok-bg)!important;color:var(--ok-text)!important;box-shadow:0 4px 0 #b3dcbe!important}
#app button[data-art=die]{background:var(--brand-bg)!important;color:var(--brand-text)!important;box-shadow:0 4px 0 #f2beb7!important}
#app button[data-art=der].right{box-shadow:0 4px 0 #b6caee,inset 0 0 0 3px var(--blue-text)!important}#app button[data-art=das].right{box-shadow:0 4px 0 #b3dcbe,inset 0 0 0 3px var(--ok-text)!important}#app button[data-art=die].right{box-shadow:0 4px 0 #f2beb7,inset 0 0 0 3px var(--brand-text)!important}
#app button[data-art].locked:not(.right):not(.wrong){opacity:.4}
#app button[data-art]:is(.right,.wrong)::after{position:absolute;top:-7px;right:-7px;width:24px;height:24px;border-radius:50%;content:"";background:center/14px 14px no-repeat;box-shadow:0 0 0 2px #fff}
#app button[data-art].right::after{background-color:#22a06b;background-image:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23fff' stroke-width='3.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 12.5l4.5 4.5L19 7.5'/%3E%3C/svg%3E\")}#app button[data-art].wrong::after{background-color:#e5484d;background-image:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23fff' stroke-width='3.4' stroke-linecap='round'%3E%3Cpath d='M6.5 6.5l11 11M17.5 6.5l-11 11'/%3E%3C/svg%3E\")}
#app .opt kbd,#app kbd{font-family:inherit;font-weight:800;font-variant-numeric:tabular-nums}#app .opt.wrong kbd{background:var(--warn);color:#fff}
@media(min-width:1000px){#app .top:has(+ .vk-lesson){box-sizing:border-box;width:min(1200px,calc(100vw - 48px));position:relative;left:50%;transform:translateX(-50%);padding-left:0;padding-right:0}}
#app .gimgs figure:has(img[src*="vk/wemo/"]){display:grid;place-items:center;padding:14px 0 4px;background:none}#app .gimgs img[src*="vk/wemo/"]{width:min(200px,58%);height:auto;aspect-ratio:1;object-fit:contain;border-radius:0;box-shadow:none}
#app .fc{--fk:#22a06b;--fk-d:#167a50;--fn:#f2603e;--fn-d:#c9431f}
#app .fc-cnt.ok{color:var(--fk-d)}#app .fc-cnt.ok b{background:var(--fk);color:#fff;box-shadow:none}#app .fc-cnt.no{color:var(--fn-d)}#app .fc-cnt.no b{background:var(--fn);color:#fff;box-shadow:none}
#app .fc-stage{min-height:clamp(360px,56vh,460px)}#app .fc-card{will-change:transform;transition:transform .26s cubic-bezier(.2,.9,.25,1.15),opacity .2s}#app .fc-card.drag{transition:none}
#app .fc-card.out{position:absolute;left:0;right:0;top:0;z-index:3;transition:transform .26s cubic-bezier(.4,0,.8,.5),opacity .26s ease-in}
#app .fc-card.lean-ok .fc-face{box-shadow:0 4px 0 var(--fk-d)}#app .fc-card.lean-no .fc-face{box-shadow:0 4px 0 var(--fn-d)}
#app .fc-tag{font-family:"Nunito",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:36px;font-weight:850;letter-spacing:-.02em;color:#fff}
#app .fc-card.lean-ok .fc-tag{background:var(--fk);color:#fff;box-shadow:0 4px 0 var(--fk-d)}#app .fc-card.lean-no .fc-tag{background:var(--fn);color:#fff;box-shadow:0 4px 0 var(--fn-d)}
#app .fc-card.rv.lean-no .fc-tag{background:#1c1b19;box-shadow:0 4px 0 #000}
#app .fc-ok{background:var(--fk);color:#fff;box-shadow:0 4px 0 var(--fk-d)}#app .fc-no{background:var(--fn);color:#fff;box-shadow:0 4px 0 var(--fn-d)}#app .fc-ok:active,#app .fc-no:active{box-shadow:none}
#app .fc-sum .ok{background:var(--fk);color:#fff}#app .fc-sum .no{background:var(--fn);color:#fff}
#app .fc-card.rv .fc-b{justify-content:flex-start;padding-top:62px;background:#fff6f2;box-shadow:0 4px 0 #f0b6a4}
#app .fc-card.rv .fc-b::before{content:"Запомни это слово";position:absolute;left:0;right:0;top:0;height:44px;display:grid;place-items:center;background:var(--fn);color:#fff;font-family:"Nunito",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:15px;font-weight:800;letter-spacing:.01em}
#app .fc-card.rv[data-dir="de"] .fc-b .fc-r{font-size:30px;font-weight:820;color:var(--fn-d)}#app .fc-card.rv[data-dir="ru"] .fc-b .fc-w{color:var(--fn-d)}
#app .fc-card.rv .fc-b .vk-wim.emo{width:min(104px,32%)}
@media(max-width:470px){#app .vk-hd .vk-hdb{display:flex;flex-direction:column;justify-content:center;gap:2px;width:auto;min-width:56px;max-width:62px;height:64px;padding:5px 5px 6px!important;border-radius:16px}#app .vk-hd .vk-hdb span{display:block;font-size:10.5px;font-weight:750;line-height:1.08;text-align:center;white-space:normal}#app .vk-hd .vk-hdb img{width:28px;height:28px;max-width:28px}#app .vk-hdt{gap:8px}#app .vk-hdt .grow{min-width:0}#app .vk-hdt h1,#app .vk-hdt .grow .small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;overflow-wrap:normal}}@media(max-width:350px){#app .vk-hdt>img{display:none}}
#app .vk-wcb{display:flex;align-items:center;gap:14px;margin-top:12px;padding:12px 14px;border-radius:22px;text-decoration:none;color:#0f3d2a;background:linear-gradient(115deg,#d6f6e3 0%,#9be5c2 100%);box-shadow:0 4px 0 #62bd96}
#app .vk-wcb:active{transform:translateY(4px);box-shadow:none}
.vk-wcc{flex:none;display:flex;flex-direction:column;align-items:center;gap:1px;width:74px;padding:7px 4px 8px;border-radius:12px;background:#fff;box-shadow:0 3px 0 rgba(15,61,42,.22);transform:rotate(-4deg)}
.vk-wcc img{width:38px;height:38px;object-fit:contain}.vk-wcc b{font-size:12px;font-weight:800;line-height:1.15;color:#1c1b19;white-space:nowrap}.vk-wcc i{font-style:normal;font-size:11px;line-height:1.15;color:#6f695e}
.vk-wcb .grow{min-width:0}.vk-wcb .t{font-family:"Nunito",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:clamp(14px,4.4vw,20px);font-weight:800;line-height:1.15;letter-spacing:-.01em;text-wrap:balance}.vk-wcb .s{margin-top:4px;font-size:13.5px;line-height:1.3;color:rgba(15,61,42,.8)}
#app .vk-wcb .btn{flex:none;min-height:42px;padding:8px 14px;font-size:15px}
@media(max-width:350px){.vk-wcc{width:62px}.vk-wcc img{width:32px;height:32px}.vk-wcc b{font-size:11px}.vk-wcc i{font-size:10px}}
@media(max-width:519px){#app .vk-wcb{gap:12px;padding:12px}#app .vk-wcb .btn{display:none}.vk-wcb .s{font-size:13px}.vk-wcb::after{content:"";flex:none;width:9px;height:9px;margin:0 4px 0 -2px;border:solid #0f3d2a;border-width:0 2.5px 2.5px 0;transform:rotate(-45deg)}}
#app .gstat{position:relative;display:inline-grid;place-items:center;gap:0;flex:none;width:48px;height:48px}
#app .gstat img{grid-area:1/1;width:48px;height:48px;content:url(img/ui_streak_n.webp)}
#app .gstat span{grid-area:1/1;position:relative;top:7.5px;font-family:"Nunito",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:17px;font-weight:900;line-height:1;letter-spacing:-.05em;color:#8a2500;text-shadow:0 .04em 0 rgba(255,255,255,.55);font-variant-numeric:normal}
#app .gstat[data-d="2"] span{font-size:14px}#app .gstat[data-d="3"] span{font-size:10.5px;letter-spacing:-.06em}#app .gstat[data-d="4"] span{font-size:8.5px}
#app .gstat span{position:absolute;left:0;top:0;width:47px;height:62.75px;display:grid;place-items:center;text-align:center;letter-spacing:0;text-shadow:none;font-variant-numeric:proportional-nums}#app .gstat[data-d="2"] span{letter-spacing:-.03em}#app .gstat[data-d="3"] span{letter-spacing:-.04em}
#app .top .vk-wlist{flex:none;min-height:42px;padding:6px 12px;font-size:14px;border-radius:14px;text-decoration:none}
 /* 02.12: счётчик в кнопках вместо «· N» */ .vk-badge{display:inline-grid;place-items:center;min-width:24px;height:24px;margin-left:8px;padding:0 7px;border-radius:999px;background:color-mix(in srgb,currentColor 16%,transparent);font-size:13px;font-weight:800;line-height:1;font-variant-numeric:tabular-nums} #app .vk-aerr{gap:10px;padding:8px 14px}#app .vk-aerr::before{width:30px;height:30px}#app .vk-aerr .vk-badge{margin-left:0} /* маленькие кнопки: текст по центру лица кнопки (грань 3 px), а не ниже */ #app .btn.small{padding-top:9px;padding-bottom:7px} #app .btn.small svg{display:block} .vk-wdir button{display:inline-flex;align-items:center;justify-content:center;gap:6px}.vk-wdir .vk-arr{flex:none} .vk-exru{color:var(--muted)} /* счётчик уроков на плитке уровня одной ширины */ #app .xtile .vk-cn{min-width:58px;justify-content:center;align-items:center} @media(max-width:430px){#app .xtile .vk-cn{min-width:68px;justify-content:center!important}} /* «Грамматика в этом тексте»: понятная кнопка «Смотреть здесь» под названием урока */ #app .vk-gx .vk-gc{grid-template-columns:auto minmax(0,1fr)} .vk-gc .vk-gcn{cursor:pointer} #app .vk-gx .vk-gp{display:inline-flex;align-items:center;gap:7px;width:auto;height:auto;margin-top:10px;padding:9px 15px 8px 13px;border-radius:12px;font-size:14px;line-height:1.1;white-space:nowrap} #app .vk-gx .vk-gp svg{margin-left:0;flex:none} /* видео на весь экран без системного режима (iPhone) */ .vk-video.vk-fs{position:fixed!important;inset:0!important;z-index:2147483000;width:auto!important;height:auto!important;aspect-ratio:auto!important;margin:0!important;border-radius:0!important;box-shadow:none!important;background:#000} .vk-video.vk-fs iframe{top:0!important;height:100%!important} html.vk-fsm,html.vk-fsm body{overflow:hidden!important} html.vk-fsm #vk-glass{display:none} .vk-fsx{position:absolute;z-index:40;top:calc(12px + env(safe-area-inset-top,0px));right:calc(12px + env(safe-area-inset-right,0px));width:44px;height:44px;border:0;border-radius:50%;display:grid;place-items:center;background:rgba(0,0,0,.55);color:#fff;cursor:pointer}  #vk-glass{position:fixed;left:0;right:0;top:-170px;height:176px;z-index:29;pointer-events:none;background:rgba(250,247,240,.58);-webkit-backdrop-filter:saturate(1.7) blur(18px);backdrop-filter:saturate(1.7) blur(18px);-webkit-mask-image:linear-gradient(to bottom,#000 calc(100% - 6px),transparent);mask-image:linear-gradient(to bottom,#000 calc(100% - 6px),transparent);transform:translateZ(0)}
/* 02.12: стекло position:fixed — без анимации по прокрутке (в iPhone-Safari она уводила полосу в середину экрана) */
#app .fc.rev .fc-ok{display:none}#app .fc.rev .fc-ctl{display:flex;gap:10px}#app .fc.rev .fc-undo{order:1;flex:none}#app .fc.rev .fc-no{order:2;flex:1 1 auto;background:#1c1b19;color:#fff;box-shadow:0 4px 0 #000}
.vk-mini{border-radius:12px;box-shadow:none}.vk-mini .vk-gvo{z-index:5;gap:8px;font-size:15px}.vk-mini .vk-gvo img{width:64px;height:64px;object-fit:contain}.vk-mini .vk-gvo b{font-size:18px}.vk-mini .vk-gvo span{max-width:30ch;line-height:1.35;opacity:.9}
.vk-mini .vk-gvo .btns{flex-wrap:nowrap;justify-content:center;gap:8px;width:auto}.vk-mini .vk-gvo .btns>.btn{flex:none;width:auto}
@media(max-width:520px){.vk-mini .vk-gvo{gap:4px;padding:8px}.vk-mini .vk-gvo img{display:none}.vk-mini .vk-gvo b{font-size:16px}.vk-mini .vk-gvo span{font-size:12.5px;line-height:1.3;margin-bottom:4px}.vk-mini .vk-gvo .btns>.btn{min-height:36px;padding:6px 11px;font-size:13px}
.vk-mini .vp-bar{padding:22px 10px 4px}.vk-mini .vp-line{font-size:12.5px;line-height:1.25}.vk-mini .vp-subs{max-width:94%;bottom:50px;padding:2px 6px}.vk-mini .vp.idle .vp-subs{bottom:6%}.vk-mini .vp-big{width:56px;height:56px;margin:-28px 0 0 -28px}}
body::before{background:transparent!important}
@media(max-width:430px){#app .xtile .vk-cn{position:static!important;margin:8px 0 0!important;align-self:flex-start;flex-direction:row!important;align-items:baseline!important;gap:5px!important;padding:5px 9px 6px!important}#app .xtile .vk-cn b{font-size:16px!important}#app .xtile .vk-cn span{font-size:9px!important}}
#app .xtile .lg:has(.vk-xlv){gap:.28em;align-items:center;font-size:clamp(17px,6.4vw,30px);height:44px}#app .xtile .lg img.vk-xli{flex:none;height:1.18em!important;width:auto;max-height:none}#app .xtile .lg .vk-xlv{font-family:"Nunito",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:1em;font-weight:850;line-height:1;letter-spacing:-.03em;word-spacing:.14em;white-space:nowrap;position:relative;top:.03em;color:#106028}
.vp-card.out .vp-ry{display:block;-webkit-line-clamp:unset;overflow:visible;max-width:none}
#app .vk-gx{padding:14px 14px 14px;border-radius:20px;background:linear-gradient(180deg,#eef3ff,#dfe9fb);box-shadow:inset 0 0 0 2px #c8d8f5}
.vk-gxh{display:flex;align-items:center;gap:8px;margin:0 2px 4px;font-family:"Nunito",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:16px;font-weight:800;letter-spacing:-.01em;line-height:1.2;color:#1d3a78}.vk-gxh img{width:30px;height:30px;object-fit:contain}
.vk-gc{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:0 12px;margin-top:10px;padding:10px 12px 10px 10px;border-radius:16px;background:var(--panel);box-shadow:0 3px 0 #c8d8f5}
#app .vk-gc .vk-lvi{height:42px;width:auto;max-width:none}
.vk-gck{display:inline-block;font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#2f5fc4;text-decoration:none}
.vk-gcn{display:block;margin-top:2px;font-size:15px;font-weight:750;line-height:1.25;color:var(--text);text-decoration:none}
.vk-gcs{margin-top:3px;font-size:12px;line-height:1.3;color:var(--muted)}
.vk-gp{flex:none;width:46px;height:46px;border:0;border-radius:50%;display:grid;place-items:center;background:#2f5fc4;color:#fff;font-size:17px;font-weight:800;line-height:1;cursor:pointer;box-shadow:0 3px 0 #1d3a78;text-decoration:none}.vk-gp:active{transform:translateY(3px);box-shadow:none}.vk-gp svg{margin-left:2px}
.vk-gc.on .vk-gp{background:#1c1b19;box-shadow:0 3px 0 #000}
.vk-gv{grid-column:1/-1;margin-top:10px}.vk-gvf{position:relative;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:#000}.vk-gvf iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.vk-gvo{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:12px;background:rgba(20,20,20,.88);color:#fff;text-align:center;font-size:17px}.vk-gvo[hidden]{display:none}.vk-gvo .btns{margin:0;justify-content:center}
.vk-gvr{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px 12px;margin-top:8px}.vk-gvm{font-size:13px;font-weight:750;color:#2f5fc4;text-decoration:none}
@media(max-width:400px){#app .lvl:not(.wide) img:not(.vk-lc){height:auto!important;width:min(88px,calc(50vw - 102px))!important}#app .lvl:not(.wide) .tiny{padding:5px 6px 6px!important}#app .lvl:not(.wide) .tiny b{font-size:16px!important}}
#app .xtile{position:relative}#app .xtile .vk-pf{position:absolute;right:10px;bottom:24px;width:58px;height:58px;object-fit:contain;pointer-events:none}
#app p.vk-dash{display:none}#app p.vk-rule{font-size:0;line-height:0;height:0;margin:16px 0;border-top:2px solid var(--line)}#app p.vk-rh{font-weight:800;margin:18px 0 4px}#app p.vk-rh:first-child{margin-top:0}
.vk-wim.emo{width:min(132px,40%)}.vk-wim.emo img{border-radius:0}.vk-wim{width:min(190px,54%)}.vk-wim img{aspect-ratio:auto;max-height:150px;object-fit:contain;background:none}
@media(max-width:640px){
#app .vk-bn{display:grid;grid-template-columns:minmax(0,1fr) 42%;align-content:start;gap:0;min-height:0;padding:16px;background:linear-gradient(90deg,#1c1b19 calc(100% - 190px),rgba(28,27,25,0) calc(100% - 120px)),linear-gradient(180deg,rgba(28,27,25,0) 96px,#1c1b19 134px),url(img/vk_bn_bg.webp) right top/auto 134px no-repeat,#1c1b19}
#app .vk-bn img{height:134px;top:0;right:0}
#app .vk-bn .k,#app .vk-bn .t{grid-column:1}#app .vk-bn .k{font-size:11px;letter-spacing:.08em}#app .vk-bn .t{font-size:24px;min-height:88px}
#app .vk-bn .s,#app .vk-bn .rw{grid-column:1/-1}#app .vk-bn .s{font-size:14px}
}
@media(max-width:470px){#app .vk-hdb{flex:none;display:grid;place-items:center;width:46px;min-width:46px;height:46px;padding:0!important;border-radius:14px}#app .vk-hdb span{display:none}#app .vk-hdb img{width:30px;height:30px;max-width:30px;object-fit:contain}}
.vk-sec{margin:26px 2px 10px}.vk-sec h2{font-family:"Nunito",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:22px;font-weight:800;letter-spacing:-.02em;line-height:1.15}.vk-sec p{margin:3px 0 0;font-size:14px;color:var(--muted)}
.vp.native .vp-click,.vp.native .vp-big,.vp.native .vp-bar,.vp.native .vp-raw{display:none}.vk-video.native iframe{top:0;height:100%}.vp.native .vp-subs{bottom:16%}
.vp-back{position:absolute;top:10px;right:12px;height:30px;padding:0 12px;border:0;border-radius:15px;background:rgba(20,20,20,.72);color:#fff;font:700 13px/1 inherit;cursor:pointer;pointer-events:auto}.vp.native .vp-top{right:150px}
.vp.ad .vp-click,.vp.ad .vp-big{pointer-events:none}.vp.ad .vp-bar,.vp.ad .vp-subs,.vp.ad .vp-skipb,.vp.ad .vp-top{display:none}
.vp-adn{position:absolute;left:50%;top:10px;transform:translateX(-50%);padding:6px 12px;border-radius:14px;background:rgba(20,20,20,.74);font-size:13px;font-weight:700;white-space:nowrap;max-width:92%;overflow:hidden;text-overflow:ellipsis;pointer-events:none}
.spk#say{display:none}
.vk-toast{position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom,0px));transform:translate(-50%,12px);z-index:80;padding:10px 14px;border-radius:12px;background:var(--text);color:var(--bg);font-size:14px;font-weight:650;opacity:0;pointer-events:none;transition:opacity .2s,transform .2s;max-width:calc(100vw - 32px)}.vk-toast.on{opacity:1;transform:translate(-50%,0)}
.vk-ne{display:flex;align-items:center;gap:16px;padding:16px;border-radius:18px;background:radial-gradient(120% 160% at 90% 50%,#4a3712 0,#1c1b19 60%);color:#fff;box-shadow:inset 0 0 0 1.5px #b98a2a}.vk-ne>img{width:96px;height:auto;flex:none}.vk-ne .small{margin:4px 0 12px;color:rgba(255,255,255,.76)}.vk-ne .btn{display:inline-flex}
a.vk-t{text-decoration:none}@media(max-width:420px){.vk-ne>img{width:68px}}
.vk-tls[hidden]{display:none}
#vkdict{margin-bottom:4px}.vk-dlv{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}.vk-dlv:empty{display:none}
.vk-dl{display:inline-flex;align-items:center;gap:8px;padding:8px 14px 8px 10px;border-radius:14px;background:linear-gradient(105deg,color-mix(in srgb,var(--c) 62%,#fff),var(--c));box-shadow:0 3px 0 color-mix(in srgb,var(--c) 80%,#1c1b19);text-decoration:none;color:var(--text);font-size:14px;font-weight:750}.vk-dl img{height:30px;width:auto}
.vk-dmy{display:flex;width:100%}
#app .lvl:not(.wide) .meta:last-of-type{max-width:none!important;width:100%}#app .lvl:not(.wide) .tiny{display:flex;align-self:stretch;width:calc(100% - 44px);margin-bottom:10px}
/* тренировка на странице курса: карточки слов — главная цветная строка, остальное — три короткие плитки */
#app .item.vk-wfeat{padding:16px;background:linear-gradient(110deg,#d3e2ff,#8fb2ff);box-shadow:0 4px 0 #6f93e6}#app .item.vk-wfeat .ic{width:60px;height:60px}
#app .item.vk-wfeat .t{font-family:"Nunito",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:20px;font-weight:800;letter-spacing:-.01em}#app .item.vk-wfeat .s{color:rgba(28,27,25,.74);font-size:14px}
.vk-tr3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:10px}.vk-tr3 .tile{position:relative;align-items:flex-start;gap:4px;padding:14px}.vk-tr3 .tile img{width:44px;height:44px}.vk-tr3 .tile .n{font-size:16px;line-height:1.15}.vk-tr3 .tile .chip{position:absolute;top:12px;right:12px}
@media(max-width:420px){.vk-tr3{gap:8px}.vk-tr3 .tile{padding:12px 10px}.vk-tr3 .tile .n{font-size:14px}}
#app .item.vk-blk{position:relative;overflow:hidden;margin:10px 0 8px;padding:16px;background:radial-gradient(120% 160% at 90% 50%,#4a3712 0,#1c1b19 60%);color:#fff;box-shadow:inset 0 0 0 1.5px #d9a406,0 0 0 4px rgba(255,206,0,.2),0 10px 26px rgba(255,170,0,.38)}
#app .item.vk-blk .ic{width:56px;height:56px}#app .item.vk-blk .t{font-family:"Nunito",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:19px;font-weight:800;letter-spacing:-.01em;color:#fff}#app .item.vk-blk .s{color:#ffd45a}#app .item.vk-blk .r svg{color:#ffd45a}
#app .item.vk-blk::before{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 42%,rgba(255,255,255,.22) 50%,transparent 58%);transform:translateX(-100%);animation:vkshine 3.8s ease-in-out infinite;pointer-events:none}
@keyframes vkshine{0%,55%{transform:translateX(-100%)}100%{transform:translateX(100%)}}
#app .item.vk-blk.done{background:linear-gradient(110deg,#1f9a52,#12693a);box-shadow:0 4px 0 #0c4c29}#app .item.vk-blk.done::before{display:none}#app .item.vk-blk.done .s,#app .item.vk-blk.done .r svg{color:rgba(255,255,255,.82)}
#app .lvl:not(.wide){min-height:214px}
#app .vk-hd{background:linear-gradient(115deg,#ffe36b 0%,#ffc526 100%);box-shadow:0 4px 0 #d9a406}#app .vk-hd .small.muted{color:rgba(28,27,25,.72)}#app .vk-hd .iconbtn,#app .vk-cnt{box-shadow:0 3px 0 rgba(120,84,0,.28)}#app .vk-cnt .ib{background:#fff1bd}
.vp-card{position:relative}.vp-card:has(>.vp-res){overflow:hidden}
.vp-res{position:absolute;inset:0;z-index:3;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:14px 18px;border-radius:inherit;text-align:center;overflow:auto;animation:rise .2s ease-out}
.vp-res.ok{background:var(--ok-bg);color:var(--ok-text)}.vp-res.no{background:var(--warn-bg);color:var(--warn)}
.vp-res>img{width:64px;height:64px;object-fit:contain;flex:none}
.vp-rt{font-family:"Nunito",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:24px;font-weight:800;line-height:1.1;letter-spacing:-.02em}
.vp-ra{font-size:16px;color:var(--text)}.vp-ry{max-width:52ch;font-size:14px;line-height:1.4;color:var(--text);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.vp-rs{font-size:14px;font-weight:750}.vp-rb{flex:none;min-width:min(220px,100%);margin-top:6px;font-variant-numeric:tabular-nums}
.vk-lvi{flex:none;height:40px;width:auto;max-width:none;object-fit:contain}.vk-lvi.big{height:52px}.start>img.vk-lvi{width:auto;height:52px}
#app .lvl:not(.wide) img:not(.vk-lc){height:108px;right:8px;bottom:6px}
@media(max-width:470px){.vk-hdb span{display:none}.vk-hdb{width:44px;padding:0!important;justify-content:center}}
#app .xtile[style*="--c"]{position:relative}#app .xtile .vk-cn{position:absolute;top:16px;right:16px;margin:0;align-items:center;text-align:center}
#app .lvl:not(.wide) .sub{white-space:nowrap;max-width:none!important;width:max-content}
.vk-notes section>.row{align-items:center!important}.vk-notes section>.row h3{margin:0}.vk-notes section>.row .vk-t{flex:none;margin:-4px 0}
.vp-rw{padding:10px 12px;border-radius:12px;background:var(--warn-bg);color:var(--warn)}.vp-rw .muted{color:inherit;opacity:.85;margin-top:2px}.vp-qn .btn{font-variant-numeric:tabular-nums}
/* белые подписи на цветных плитках: белый на светлой плитке не читается, поэтому число и подпись стоят на тёмной плашке */
#app .lvl:not(.wide) .tiny,#app .xtile .vk-cn{align-self:flex-start;display:inline-flex;flex-direction:column;gap:3px;padding:7px 10px 8px;border-radius:12px;background:rgba(28,27,25,.82)}
#app .lvl:not(.wide) .tiny b,#app .xtile .vk-cn b{color:#fff;font-size:18px}
#app .lvl:not(.wide) .tiny span,#app .xtile .vk-cn span{color:rgba(255,255,255,.8);font-size:8px}
#app .lvl:not(.wide) img:not(.vk-lc){z-index:2}#app .lvl:not(.wide) .tiny,#app .xtile .vk-cn{gap:2px;padding:5px 8px 6px;border-radius:10px}
/* подписи плиток уровней: название жирным гротеском, число крупно, слово под числом */
.lvl:not(.wide) .sub,.xtile .xn{font-family:"Nunito",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:16px;font-weight:750;line-height:1.15;letter-spacing:-.01em;color:var(--text)!important}
.vk-cn,.lvl:not(.wide) .tiny{display:flex;flex-direction:column;gap:2px;white-space:normal!important}
.vk-cn b,.lvl:not(.wide) .tiny b{font-family:"Nunito",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:23px;font-weight:800;line-height:1;letter-spacing:-.03em;color:var(--text);font-variant-numeric:tabular-nums}
.vk-cn span,.lvl:not(.wide) .tiny span{font-size:9px;font-weight:750;line-height:1.2;letter-spacing:.05em;text-transform:uppercase;color:rgba(28,27,25,.68)}
.xtile .vk-cn{margin-top:auto}
/* плитки уровней: лёгкий градиент как на заставке автора; полоса прогресса на цветной плитке — белая дорожка, тёмная заливка */
.xtile[style*="--c"],.lvl[href^="#lv-"]:not(.wide){background:linear-gradient(105deg,color-mix(in srgb,var(--c) 62%,#fff),var(--c))!important}
.lvl .bar,.xtile .bar{height:8px;background:rgba(255,255,255,.62)}.lvl .bar>i,.xtile .bar>i{background:#1c1b19;border-radius:999px;min-width:8px}
.lvl .tiny.muted,.xtile .s{color:rgba(28,27,25,.72)}.lvl .sub{color:rgba(28,27,25,.72)}
.vk-cnt .ib{background:var(--panel-2)}
.lvl .code img.vk-lc{position:static;display:block;height:58px;width:auto;max-width:none;margin:-4px 0 0 0}.xtile .lg{height:40px;align-items:flex-start;overflow:visible}.xtile .lg img.vk-lc{max-height:none;height:52px;width:auto;margin:-12px 0 0 0}
/* без обводок по всему сайту (решение пользователя 29.11): у карточек остаётся только нижняя грань; состояния — цветом фона и грани */
.iconbtn,.card,.hero,.player,.reading,details.fold,.result,.gcard,.start,.dw,.stats div,.search input,.field,textarea.ed,.picks input{box-shadow:0 2px 0 var(--line)}
.search input:focus,.field:focus,textarea.ed:focus{box-shadow:inset 0 0 0 2px var(--blue)}
.btn,.opt,.tile,.gtile,.fc-face,.mk-pop{box-shadow:0 4px 0 var(--line)}.btn:active,.opt:active,.tile:active,.gtile:active,.item:active{box-shadow:none}
.btn.primary{box-shadow:0 4px 0 var(--gold-edge)}.btn.go{box-shadow:0 4px 0 var(--ok-edge)}.btn.primary:active,.btn.go:active{box-shadow:none}
.btn.small,.item,details.pickl>summary{box-shadow:0 3px 0 var(--line)}.btn.small.primary{box-shadow:0 3px 0 var(--gold-edge)}.btn.small.go{box-shadow:0 3px 0 var(--ok-edge)}
.item.done{box-shadow:0 3px 0 var(--ok-edge);background:color-mix(in srgb,var(--ok-bg) 45%,#fff)}.item.fail{box-shadow:0 3px 0 var(--warn-edge);background:color-mix(in srgb,var(--warn-bg) 45%,#fff)}
.tabs .on{box-shadow:0 2px 0 var(--line)}.figs img,.gap,.fc-cnt.no b,.fc-cnt.ok b{box-shadow:none}
.gap.sel{box-shadow:0 2px 0 var(--blue)}.gap.right{box-shadow:0 2px 0 var(--ok)}.gap.wrong{box-shadow:0 2px 0 var(--warn-edge)}
.opt.sel{box-shadow:0 4px 0 var(--blue)}.opt.right{box-shadow:0 4px 0 var(--ok-edge)}.opt.wrong{box-shadow:0 4px 0 var(--warn-edge)}
.opt.a-der:not(.right):not(.wrong){box-shadow:0 4px 0 #b6caee}.opt.a-die:not(.right):not(.wrong){box-shadow:0 4px 0 #f2beb7}.opt.a-das:not(.right):not(.wrong){box-shadow:0 4px 0 #b3dcbe}
.fc-no{box-shadow:0 4px 0 var(--warn-edge)}.btn.vk-on{box-shadow:0 3px 0 var(--ok-edge)}
.sheet .player,.sheet .reading,.sheet details.fold{box-shadow:none}.sheet .player{box-shadow:inset 0 0 0 1px var(--pp-rule)}
/* цветные плитки без бежевой обводки: нижняя грань в тон самой плитки; цвета уровней сочнее (правки пользователя 29.11) */
:root{--lv-a1:#cbe35a;--lv-a2:#f4e170;--lv-b1:#6fc0e2;--lv-b2:#7fa2ff}
.lvl,.xtile{box-shadow:0 4px 0 color-mix(in srgb,var(--c,#d9cfb8) 80%,#1c1b19)}.lvl:active,.xtile:active{box-shadow:none}
.lvl[href="#lv-a1"]{--c:var(--lv-a1)}.lvl[href="#lv-a2"]{--c:var(--lv-a2)}.lvl[href="#lv-b1"]{--c:var(--lv-b1)}.lvl[href="#lv-b2"]{--c:var(--lv-b2)}.lvl[href="#lv-de"]{--c:var(--lv-de)}
.vk-hd{display:flex;flex-direction:column;gap:12px;margin-top:6px;padding:14px;border-radius:24px;background:var(--panel-2);box-shadow:0 2px 0 var(--line)}
.vk-hdt{display:flex;align-items:center;gap:12px}.vk-hdt>img{width:56px;height:56px;flex:none;object-fit:contain;animation:breathe 3.2s ease-in-out infinite;transform-origin:50% 90%}
.vk-hdt h1{font-size:22px;line-height:1.15;overflow-wrap:anywhere}.vk-hdt .iconbtn{background:var(--panel)}.vk-hdb{width:auto;display:inline-flex;align-items:center;gap:6px;padding:0 14px 0 8px;font-size:14px;font-weight:750}.vk-hdt .iconbtn img{width:32px;height:32px;object-fit:contain}
.vk-cnt{display:flex;align-items:center;gap:12px;padding:12px;border-radius:18px;background:var(--panel);box-shadow:0 3px 0 var(--line);text-decoration:none;color:inherit;transition:transform .08s}.vk-cnt:active{transform:translateY(3px);box-shadow:0 2px 0 var(--line)}
.vk-cnt .ib{flex:none;display:grid;place-items:center;width:60px;height:60px;border-radius:14px;background:var(--lv-b1)}.vk-cnt .ib img{width:44px;height:44px;object-fit:contain}
.vk-cnt .k{font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--brand-text)}
.vk-cnt .t{font-size:17px;font-weight:780;line-height:1.2;overflow-wrap:anywhere}.vk-cnt .s{font-size:13px;color:var(--muted);margin-top:2px}.vk-cnt .btn{flex:none}
@media(max-width:400px){.vk-hdt>img{width:48px;height:48px}.vk-hdt h1{font-size:20px}.vk-cnt .ib{width:52px;height:52px}}
/* плашка видеокурса на главной: вариант A «кинозал» (выбор пользователя 29.11) */
.vk-bn{grid-column:1/-1;position:relative;display:flex;flex-direction:column;justify-content:center;gap:4px;min-height:168px;padding:22px 300px 22px 26px;border-radius:22px;overflow:hidden;text-decoration:none;color:#fff;background:linear-gradient(90deg,#1c1b19 0,#1c1b19 calc(100% - 350px),rgba(28,27,25,0) calc(100% - 140px)),url(img/vk_bn_bg.webp) right center/auto 100% no-repeat,#1c1b19;box-shadow:inset 0 0 0 1.5px #b98a2a;transition:transform .08s}
.vk-bn:active{transform:translateY(2px)}

.vk-bn img{position:absolute;right:0;top:0;height:100%;width:auto;max-width:none;z-index:1;pointer-events:none}.vk-bn>div{position:relative;z-index:2}
.vk-bn .k{font-size:12px;font-weight:700;line-height:1.2;letter-spacing:.14em;text-transform:uppercase;color:#e0a64a}
.vk-bn .t{font-family:"Nunito",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:clamp(25px,5vw,34px);font-weight:800;line-height:1.04;letter-spacing:-.035em;margin-top:6px;text-wrap:balance}.vk-bn .t em{font-style:normal;color:#ffce00}
.vk-bn .s{font-size:15px;line-height:1.35;margin-top:4px;color:rgba(255,255,255,.72);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.vk-bn .rw{display:flex;align-items:center;gap:10px 14px;margin-top:12px;flex-wrap:wrap}
.vk-bn .cta{display:inline-flex;align-items:center;gap:8px;height:42px;padding:0 16px;border-radius:12px;background:#ffce00;color:#1c1b19;font-weight:800;font-size:15px}
.vk-bn .pr{flex:1;min-width:120px;max-width:220px}.vk-bn .pr i{display:block;height:6px;border-radius:9px;background:rgba(255,255,255,.16);overflow:hidden}.vk-bn .pr b{display:block;height:100%;border-radius:9px;background:#ffce00}.vk-bn .pr small{display:block;font-size:12px;margin-top:5px;color:rgba(255,255,255,.6)}
/* главная (правки пользователя 29.11): текст и полоса не заходят на картинку, полоса прогресса тоньше, тест на гражданство спокойнее, игра «Der, die, das» размером как остальные */
.bar{height:8px;background:rgba(28,27,25,.09);box-shadow:none}.bar>i{background:linear-gradient(90deg,#ffb300,#ffd633);box-shadow:none}.bar.thin{height:6px}
.lvl .bar:has(>i[style*="width:0%"]),.gtile .bar:has(>i[style*="width:0%"]),.xtile .bar:has(>i[style*="width:0%"]){visibility:hidden}
.lvl:not(.wide){justify-content:space-between;gap:8px}.lvl:not(.wide) .meta{max-width:50%!important}.lvl:not(.wide) .sub{max-width:100%!important}.lvl:not(.wide) img{height:calc(var(--ih,440)*.195px);right:4px}.lvl[href="#lv-a2"] img:not(.vk-lc){height:86px}.lvl:not(.wide){min-height:196px}
.lvl.wide:not(.vk-ht){min-height:0;flex-direction:row;flex-wrap:wrap;align-items:center;justify-content:flex-start;gap:4px 20px;padding:12px 104px 12px 16px}
.lvl.wide:not(.vk-ht) .meta{max-width:none!important}.lvl.wide:not(.vk-ht) .meta+.meta{flex:1 1 140px}.lvl.wide:not(.vk-ht) .code.sm{font-size:17px}.lvl.wide:not(.vk-ht) .sub{margin-top:0}
.lvl.wide:not(.vk-ht){min-height:72px}.lvl.wide:not(.vk-ht) img{height:calc(100% - 8px);right:14px;bottom:3px}
.gtile.wide{grid-column:auto;flex-direction:column;align-items:center;text-align:center;gap:8px;padding:12px 12px 16px}.gtile.wide .ib{width:100%;height:96px;min-height:0}.gtile.wide img{width:76px;height:76px}.gtile.wide .tx{align-items:center}.gtile.wide .n{font-size:16px}
.item:has(>.vk-num){padding:0 16px 0 0;overflow:hidden;gap:14px}
.item:has(>.vk-num){position:relative}


.vk-num{flex:none;align-self:stretch;display:flex;flex-direction:column;align-items:center;justify-content:center;width:62px;min-height:66px;background:var(--panel-2);color:var(--text);font:800 26px/1 "Nunito",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;letter-spacing:-.04em;font-variant-numeric:tabular-nums}
.vk-num small{font:700 10px/1 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;letter-spacing:.08em;text-transform:uppercase;opacity:.62;margin-bottom:4px}
.vk-num.l{font-size:21px}.item.done .vk-num{background:var(--ok)!important;color:#fff}.item.fail .vk-num{background:var(--warn-bg)!important;color:var(--warn)}.item.vk-lk .vk-num{color:var(--muted)}
.vk-video:focus-visible{outline:3px solid var(--blue);outline-offset:2px}.vk-video:fullscreen{border-radius:0;aspect-ratio:auto;width:100vw;height:100vh}
.vp{position:absolute;inset:0;z-index:2;--h:360px;color:#fff;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;line-height:1.3;overflow:hidden;-webkit-user-select:none;user-select:none}
.vp [hidden]{display:none!important}
.vp-bar button,.vp-big,.vp-skipb{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;cursor:pointer}
.vp{pointer-events:none}.vp-click,.vp-big,.vp-skipb,.vp-ov,.vp-seek,.vp-row button{pointer-events:auto}.vp-poster{position:absolute;inset:0;width:100%;height:100%;max-width:none;object-fit:cover;pointer-events:none}
.vp-click{position:absolute;inset:0;cursor:pointer}.vp.idle .vp-click{cursor:none}.vp.raw .vp-click,.vp.raw .vp-big{pointer-events:none}
.vp-top{position:absolute;top:12px;left:14px;right:14px;display:flex;gap:8px;align-items:center;transition:opacity .25s;pointer-events:none}
.vp-chip{flex:none;height:28px;padding:0 11px;border-radius:14px;background:rgba(20,20,20,.62);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);font-size:13px;font-weight:700;line-height:28px;white-space:nowrap}
.vp-chip.t{flex:0 1 auto;min-width:0;background:#ffce00;color:#1c1b19;overflow:hidden;text-overflow:ellipsis}
.vp-big{position:absolute;left:50%;top:50%;width:76px;height:76px;margin:-38px 0 0 -38px;border-radius:50%;background:rgba(20,20,20,.62);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);display:grid;place-items:center;transition:transform .12s}.vp-big:hover{transform:scale(1.06)}
.vp-raw{position:absolute;left:50%;top:14%;transform:translateX(-50%);padding:6px 12px;border-radius:14px;background:rgba(20,20,20,.72);font-size:13px;font-weight:700;pointer-events:none;white-space:nowrap}
.vp-subs{position:absolute;left:50%;bottom:calc(74px + 1%);transform:translateX(-50%);width:max-content;max-width:86%;text-align:center;pointer-events:none;transition:bottom .25s;padding:4px 10px}
.vp.idle .vp-subs{bottom:7%}.vp-subs.empty{display:none}
.vp-line{font-family:"Netflix Sans","Helvetica Neue",Helvetica,Arial,sans-serif;font-weight:700;font-size:max(15px,calc(var(--h)*.046));line-height:1.32;letter-spacing:.005em;color:#fff;text-wrap:balance;text-shadow:0 0 2px rgba(0,0,0,.95),0 1px 3px rgba(0,0,0,.9),0 2px 10px rgba(0,0,0,.55)}
.vp-line b{font-weight:700;color:#ffe45c}
.vp-bar{position:absolute;left:0;right:0;bottom:0;padding:36px 14px 8px;background:linear-gradient(to top,rgba(0,0,0,.78),rgba(0,0,0,.42) 55%,transparent);transition:opacity .25s,transform .25s}
.vp.idle .vp-bar,.vp.idle .vp-top{opacity:0;pointer-events:none}.vp.idle .vp-bar{transform:translateY(8px)}
.vp-seek{position:relative;height:18px;cursor:pointer;touch-action:none;outline:none}
.vp-seek .track{position:absolute;left:0;right:0;top:7px;height:4px;border-radius:2px;background:rgba(255,255,255,.26);overflow:hidden;transition:top .12s,height .12s}
.vp-seek:hover .track,.vp-seek.drag .track{top:6px;height:6px}
.vp-seek .fill{position:absolute;left:0;top:0;bottom:0;width:0;background:#e50914}
.vp-seek .oks i{position:absolute;top:0;bottom:0;background:rgba(95,208,142,.6)}
.vp-seek .mks i{position:absolute;top:5px;width:3px;height:8px;margin-left:-1px;background:rgba(0,0,0,.85);pointer-events:none}
.vp-seek .knob{position:absolute;top:9px;left:0;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;background:#e50914;transform:scale(0);transition:transform .12s}
.vp-seek:hover .knob,.vp-seek.drag .knob{transform:scale(1)}
.vp-seek .tip{position:absolute;bottom:22px;transform:translateX(-50%);padding:3px 7px;border-radius:6px;background:rgba(20,20,20,.9);font-size:12px;font-variant-numeric:tabular-nums;opacity:0;pointer-events:none;white-space:nowrap;max-width:min(300px,70vw);overflow:hidden;text-overflow:ellipsis}
.vp-seek:hover .tip,.vp-seek.drag .tip{opacity:1}
.vp-row{display:flex;align-items:center;gap:4px;margin-top:2px;min-width:0}
.vp-row button{width:40px;height:40px;flex:none;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;opacity:.92;transition:background-color .12s,transform .1s}
.vp-row button:hover{background:rgba(255,255,255,.16);opacity:1}.vp-row button:active{transform:scale(.94)}
.vp-row button.txt{width:auto;min-width:44px;padding:0 10px;border-radius:20px;font-size:13px;font-weight:700;font-variant-numeric:tabular-nums}
.vp-row button[aria-pressed="false"]{opacity:.5}.vp-row button[aria-pressed="true"]{color:#ffce00}
.vp-sp{flex:1}.vp-time{margin-left:8px;font-size:13px;font-weight:500;font-variant-numeric:tabular-nums;white-space:nowrap;opacity:.92}
.vp-skipb{position:absolute;right:16px;bottom:84px;min-height:44px;max-width:72%;padding:6px 16px;border-radius:8px;background:rgba(20,20,20,.74);box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.75);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);font-size:15px;font-weight:700;display:flex;align-items:center;flex-wrap:wrap;gap:2px 8px;text-align:left;transition:bottom .25s,background-color .12s,color .12s}
.vp-skipb:hover{background:#fff;color:#111}.vp-skipb small{flex:1 1 100%;font-size:12px;font-weight:500;opacity:.78}.vp.idle .vp-skipb{bottom:24px}
.vp-ov{position:absolute;inset:0;display:grid;place-items:center;padding:12px;background:rgba(12,11,10,.74);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);animation:fade .2s}
.vp-ov.next:not(.out){place-items:end;background:linear-gradient(to left,rgba(12,11,10,.86),rgba(12,11,10,.25) 75%)}.vp-ov.next:not(.out) .vp-card{width:min(440px,100%)}
.vp-hint{font-size:16px;font-weight:700;text-align:center}
.vp-card{width:min(600px,100%);max-height:100%;overflow:auto;display:flex;flex-direction:column;gap:10px;padding:14px 16px;border-radius:18px;background:var(--bg);color:var(--text);font:16px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.4);-webkit-user-select:text;user-select:text}
.vp-card.out{width:100%;max-height:none;margin-top:10px;background:var(--gold-bg);box-shadow:inset 0 0 0 2px var(--gold-edge);animation:rise .25s ease-out}
.vp-qh{display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;text-align:center}.vp-qh b{line-height:1.25}
.vp-qb{display:flex;flex-direction:column;gap:10px}.vp-qb .gword{font-size:24px}.vp-qb .opt{min-height:44px;padding-top:8px;padding-bottom:8px}
.vp-qn:empty{display:none}.vp-qn>.btn{flex:1 1 140px}
.vp-rec{display:flex;flex-direction:column;align-items:flex-start;gap:6px}.vp-rec .vk-t{text-align:left;white-space:normal}
.vp-nx{display:flex;align-items:center;gap:12px;padding:10px;border-radius:12px;background:#181818;color:#fff}
.vp-nx img{width:132px;aspect-ratio:16/9;object-fit:cover;border-radius:8px;flex:none}
.vp-nxl{font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#ffce00}.vp-nxt{font-weight:750;line-height:1.25;margin:2px 0 8px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.vp-nxb{display:flex;gap:8px;flex-wrap:wrap}
.vp-nxgo{position:relative;overflow:hidden;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:158px;min-height:40px;padding:0 14px;border-radius:6px;background:#fff;color:#111;font-size:14px;font-weight:800;text-decoration:none;font-variant-numeric:tabular-nums}
.vp-nxgo span,.vp-nxgo svg{position:relative;z-index:1}.vp-nxgo i{position:absolute;inset:0;width:0;background:#ffce00}.vp-nxgo.run i{animation:vpnx 10s linear forwards}@keyframes vpnx{to{width:100%}}
.vp-nxx{min-height:40px;padding:0 8px;border:0;background:none;color:rgba(255,255,255,.6);font:600 13px/1 inherit;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
@media(max-width:520px){.vp-row button[data-a="back"],.vp-row button[data-a="fwd"]{display:none}.vp-nx img{width:96px}.vp-top .vp-chip:first-child{display:none}}
.vk-tl{margin:0 0 14px;padding:14px 16px}.vk-tlh{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.vk-tlh .grow{min-width:180px}
.vk-tls{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.vk-ti{display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px;padding:10px 0;border-top:1px solid var(--line)}.vk-tls .vk-ti:first-child{border-top:0}
.vk-ti .grow{flex:1 1 180px;min-width:0}.vk-tt{font-weight:720;line-height:1.3;overflow-wrap:anywhere}
.vk-tdot{flex:none;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:var(--panel-2);box-shadow:0 2px 0 var(--line);font-size:13px;font-weight:800;color:var(--muted)}
.vk-ti.ok .vk-tdot{background:var(--ok);color:#fff;box-shadow:none}.vk-ti.ok .vk-tt{color:var(--muted)}.vk-ti.due .vk-tdot{background:var(--gold);color:var(--gold-text);box-shadow:none}
.vk-tq{flex:1 1 100%;padding:12px;border-radius:14px;background:var(--panel-2)}.vk-tq[hidden]{display:none}.vk-tq .opt{background:var(--panel)}
.vk-tqp{font-weight:720;margin:4px 0 10px;line-height:1.35}.vk-tqb{font-size:22px;font-weight:800;margin:0 0 10px}
.vk-tres{font-weight:700;margin-bottom:10px;line-height:1.4}.vk-tres.ok{color:var(--ok-text)}.vk-tres.no{color:var(--warn)}
.vk-skip{display:flex;align-items:center;gap:8px 10px;flex-wrap:wrap;margin:10px 0 0;padding:10px 12px;border-radius:14px;background:var(--ok-bg);color:var(--ok-text);font-size:14px;font-weight:650;animation:rise .25s ease-out}.vk-skip .grow{min-width:160px}
.vk-h{font-family:"Nunito",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:clamp(28px,4.6vw,40px);font-weight:800;line-height:1.04;letter-spacing:-.035em;margin:6px 2px 0;text-wrap:balance}
.vk-goal{margin:8px 2px 12px;font-size:16px;line-height:1.5;max-width:62ch}
.item.vk-blk{background:var(--gold-bg);box-shadow:0 3px 0 var(--gold-edge)}.item.vk-blk .s{color:var(--gold-text)}.item.vk-blk.done{background:var(--ok-bg);box-shadow:0 3px 0 var(--ok-edge)}.item.vk-blk.done .s{color:var(--ok-text)}
.item.vk-wlv{background:var(--blue-bg);box-shadow:0 3px 0 #9dbcf0}.item.vk-wlv .s{color:var(--blue-text)}
.item.vk-lk{background:var(--panel-2);box-shadow:0 2px 0 var(--line)}.item.vk-lk .t,.item.vk-lk .s{opacity:.6}.vk-lock{display:grid;place-items:center;color:var(--muted)}
.vk-okline{color:var(--ok-text);font-weight:650;margin:0}
.vk-ask{margin-top:18px;display:flex;flex-direction:column;gap:12px}.vk-ask .hd{display:flex;align-items:center;gap:12px}.vk-ask .hd img{width:52px;height:52px;object-fit:contain;flex:none}
.vk-alog{display:flex;flex-direction:column;gap:8px}.vk-alog:empty{display:none}
.vk-qm{align-self:flex-end;max-width:85%;background:var(--blue-bg);color:var(--blue-text);border-radius:14px 14px 4px 14px;padding:8px 12px;font-weight:650;font-size:15px;overflow-wrap:anywhere}
.vk-am{align-self:flex-start;max-width:100%;background:var(--panel-2);border-radius:14px 14px 14px 4px;padding:10px 14px;font-size:15px;line-height:1.55;white-space:pre-line;overflow-wrap:anywhere}
.vk-asg{display:flex;flex-wrap:wrap;gap:6px}.vk-asg .chip{border:0;cursor:pointer;font-size:13px;padding:6px 10px}
.vk-aq{display:flex;gap:8px;align-items:stretch}.vk-aq textarea.ed{min-height:50px;height:50px;padding:12px 14px;font-size:16px;resize:none}.vk-aq .btn{flex:none}
.vk-ret{position:fixed;z-index:45;left:50%;transform:translateX(-50%);bottom:calc(16px + env(safe-area-inset-bottom,0px));display:flex;align-items:center;gap:2px;max-width:calc(100vw - 24px);padding:4px;border-radius:999px;background:var(--text);box-shadow:0 8px 24px rgba(28,27,25,.22);animation:rise .25s ease-out}
.vk-ret.up{bottom:calc(92px + env(safe-area-inset-bottom,0px))}
.vk-ret a{display:flex;align-items:center;gap:8px;min-height:40px;padding:0 10px 0 12px;color:var(--bg);font-size:14px;font-weight:760;text-decoration:none;white-space:nowrap;overflow:hidden}.vk-ret a span{overflow:hidden;text-overflow:ellipsis}
.vk-ret button{flex:none;width:36px;height:36px;border:0;border-radius:50%;background:rgba(255,255,255,.12);color:var(--bg);font-size:20px;line-height:1;cursor:pointer}
.vk-say img{width:20px;height:20px;object-fit:contain;pointer-events:none}.vk-say.sm img{width:18px;height:18px}.vk-spk img{width:18px;height:18px;object-fit:contain}.vk-lbtn img{width:18px;height:18px;object-fit:contain;margin-right:4px;filter:invert(1)}
.vk-wbar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:4px}.vk-wbar .tabs{margin:0;flex:0 1 260px}.vk-wbar .tabs button{flex:1 1 0}
.vk-whead{display:flex;gap:14px;align-items:center;margin-top:4px}.vk-whead .vk-lvb{min-width:64px;height:64px;font-size:20px}
.vk-wtools{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:18px 0 10px}.vk-wtools .tabs{margin:0;flex:1 1 300px}.vk-wtools .field{flex:1 1 220px;margin:0}
.vk-wr{align-items:center}.vk-box{width:10px;height:10px;border-radius:50%;flex:none;background:var(--line);align-self:center}.vk-box.b0,.vk-box.b1,.vk-box.b2{background:var(--gold)}.vk-box.b3,.vk-box.b4,.vk-box.b5,.vk-box.b6{background:var(--ok)}
.vk-soon{opacity:.55}.vk-wdir{margin:12px 0 0}.vk-wdir button{flex:1 1 0;min-width:0}
.vk-fex{font-size:15px;line-height:1.4;max-width:440px;padding-top:10px;border-top:1px dotted var(--line);width:100%}.vk-fex>div[lang]{font-weight:700;display:flex;gap:6px;align-items:center;justify-content:center;flex-wrap:wrap}
.vk-say.sm{min-width:32px;height:32px;border-radius:9px}.vk-flk a{white-space:nowrap}
.vk-video{position:relative;aspect-ratio:16/9;border-radius:18px;overflow:hidden;background:#111;box-shadow:0 2px 0 var(--line)}
.vk-video iframe{position:absolute;left:0;top:-80px;width:100%;height:calc(100% + 160px);border:0}
.vk-vbar{margin:6px 4px 0}
.vk-on{background:var(--ok-bg)!important;color:var(--ok-text)!important;box-shadow:0 3px 0 var(--ok-edge)!important}
@media(min-width:1000px){.vk-lesson{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:32px;align-items:start;width:min(1200px,calc(100vw - 48px));position:relative;left:50%;transform:translateX(-50%)}.vk-vcol{position:sticky;top:12px}}.vk-ht{background:var(--lv-b1)}.vk-ht .meta{max-width:calc(100% - 128px)!important}.vk-ht .code{white-space:nowrap}.vk-ht .meta+.meta{margin-top:10px}.vk-ht .sub{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.vk-ht img{height:96px}#vkhome>.tiny{grid-column:1/-1}.gopts.vk-two{grid-template-columns:1fr 1fr}.vk-tabs button{flex:1 1 auto;padding:8px 6px;min-width:0}
.vk-tabs{margin-bottom:14px;position:sticky;top:calc(4px + env(safe-area-inset-top,0px));z-index:15}
.vk-dot{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--brand);color:#fff;font-size:11px;font-weight:800;margin-left:2px}
.vk-sum{background:var(--panel);border-radius:16px;box-shadow:0 2px 0 var(--line);padding:14px 16px;font-size:15px;margin-bottom:12px}
.vk-notes section{padding:4px 0 14px;border-bottom:1px dotted var(--line);margin-bottom:12px}.vk-notes section:last-child{border:0;margin:0}
.vk-notes h3{font-size:17px;margin:0 0 6px;color:var(--pp-navy,var(--text))}
.vk-notes p{margin:0 0 8px;font-size:15px}
.vk-ex{display:flex;align-items:center;gap:8px;padding:6px 0}.vk-ex.card{padding:10px 12px}
.vk-say{border:0;background:var(--panel);box-shadow:0 2px 0 var(--line);border-radius:12px;min-width:40px;height:40px;display:inline-grid;grid-auto-flow:column;place-items:center;gap:4px;cursor:pointer;color:var(--text);flex:none;padding:0 8px;font-weight:700;font-size:14px}
.vk-t{border:0;background:var(--blue-bg);color:var(--blue-text);border-radius:10px;height:32px;padding:0 10px;font-weight:750;font-size:13px;cursor:pointer;flex:none;font-variant-numeric:tabular-nums;white-space:nowrap}
.vk-tbl{border-collapse:collapse;width:100%;max-width:420px;font-size:15px}.vk-tbl td{padding:6px 10px;border-bottom:1px solid var(--line)}.vk-tbl td:first-child{color:var(--muted);width:40%}
.vk-lvb{display:inline-grid;place-items:center;min-width:44px;height:44px;border-radius:12px;font-weight:850;font-size:15px;flex:none;box-shadow:0 2px 0 var(--line)}
.vk-lvb.big{min-width:56px;height:56px;font-size:19px;border-radius:16px}
.vk-lvls{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}@media(min-width:620px){.vk-lvls{grid-template-columns:repeat(3,minmax(0,1fr))}}
.vk-blk .t{font-weight:800}
.vk-stars{color:var(--gold-edge);letter-spacing:1px;font-size:15px}.vk-stars i{font-style:normal;color:var(--line)}
.vk-real .vk-rs{padding:6px 0;border-bottom:1px dotted var(--line);font-size:15px}.vk-real .vk-rs:last-child{border:0}.vk-real .vk-rs a{white-space:nowrap}
.vk-w .w{font-weight:750}.vk-add.on{background:var(--ok-bg);color:var(--ok-text);box-shadow:inset 0 0 0 2px var(--ok)}
.vk-gap{font-size:20px;font-weight:700;text-align:center;line-height:1.4}.vk-blank{display:inline-block;min-width:3.5em;border-bottom:3px solid var(--gold);color:var(--blue-text)}
.vk-qp{font-size:17px;color:var(--text);font-weight:700}
.vk-ru{font-size:18px;font-weight:700;text-align:center}
.vk-line{min-height:58px;display:flex;flex-wrap:wrap;gap:6px;align-content:flex-start;padding:10px;border-radius:14px;background:var(--panel-2);box-shadow:0 2px 0 var(--line)}
.vk-line.ok{background:var(--ok-bg);box-shadow:inset 0 0 0 2px var(--ok)}.vk-line.no{background:var(--warn-bg);box-shadow:inset 0 0 0 2px var(--warn-edge)}
.vk-pool{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
.vk-tile{border:0;border-radius:12px;padding:9px 12px;font-weight:720;font-size:16px;background:var(--panel);box-shadow:0 3px 0 var(--line);cursor:pointer}
.vk-fx{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin:14px 0 6px}.vk-fx .vk-tile{color:inherit}.vk-fx .vk-tile:disabled{cursor:default}.vk-fx .vk-tile.vk-fxbad,.vk-fx .vk-tile.vk-fxbad:disabled{background:var(--warn-bg);color:var(--warn-edge);box-shadow:0 3px 0 var(--warn-edge);text-decoration:line-through 2px}.vk-fx .vk-tile.vk-fxhit,.vk-fx .vk-tile.vk-fxhit:disabled{background:var(--ok-bg);color:var(--ok-text,inherit);box-shadow:0 3px 0 var(--ok-edge);text-decoration:line-through 2px}.vk-fx .vk-tile.vk-fxmiss,.vk-fx .vk-tile.vk-fxmiss:disabled{box-shadow:0 3px 0 var(--warn-edge);outline:2px dashed var(--warn-edge);outline-offset:1px}.vk-fxok{color:var(--ok-edge)}
.vk-bn.vk-grb{min-height:132px;margin-top:12px;padding-right:200px;background:linear-gradient(90deg,#17233f 0,#17233f calc(100% - 230px),#22335c 100%);box-shadow:inset 0 0 0 1.5px #4d6fb8}.vk-bn.vk-grb img{height:76%;top:12%;right:34px}.vk-bn.vk-grb .k{color:#8fb2ff}.vk-bn.vk-grb .t em{color:#ffb15c}.vk-bn.vk-grb .cta{background:#ffb15c}.vk-bn.vk-grb .pr b{background:#ffb15c}
@media(max-width:640px){#app .vk-bn.vk-grb{grid-template-columns:minmax(0,1fr) 32%;background:linear-gradient(90deg,#17233f 0,#17233f 70%,#22335c 100%)}#app .vk-bn.vk-grb img{height:84px;top:12px;right:10px}#app .vk-bn.vk-grb .t{min-height:0}#app .vk-bn.vk-grb .s{grid-column:1;margin-top:8px}#app .vk-bn.vk-grb .rw{margin-top:14px}}
.vk-gri .ic{object-fit:contain}
.vk-tile:active{transform:translateY(3px);box-shadow:0 2px 0 var(--line)}.vk-tile.used{opacity:.25;box-shadow:0 2px 0 var(--line)}
.vk-pairs{display:grid;grid-template-columns:1fr 1fr;gap:10px}.vk-pairs>div{display:flex;flex-direction:column;gap:8px}
.vk-pc{border:0;border-radius:14px;padding:12px 10px;min-height:54px;font-weight:720;font-size:15px;background:var(--panel);box-shadow:0 4px 0 var(--line);cursor:pointer;line-height:1.25;overflow-wrap:anywhere}
.vk-pc.sel{background:var(--blue-bg);box-shadow:0 4px 0 var(--blue),inset 0 0 0 2px var(--blue)}
.vk-pc.done{background:var(--ok-bg);color:var(--ok-text);box-shadow:inset 0 0 0 2px var(--ok);opacity:.55;transition:opacity .3s}
.vk-pc.bad{background:var(--warn-bg);box-shadow:inset 0 0 0 2px var(--warn-edge);animation:shake .35s}
.vk-speed .vk-pair{display:flex;flex-direction:column;align-items:center;gap:6px;padding:14px;border-radius:16px;transition:background .15s}.vk-speed .vk-pair.ok{background:var(--ok-bg)}.vk-speed .vk-pair.no{background:var(--warn-bg)}
.vk-eq{color:var(--muted);font-weight:800}
.vk-timer,.vk-score{font-size:26px;font-weight:850;font-variant-numeric:tabular-nums}.vk-timer.low{color:var(--brand)}
.vk-speed kbd{font:700 12px/1 inherit;opacity:.7;margin-left:4px}.vk-no{background:var(--warn-bg);color:var(--warn);box-shadow:0 4px 0 var(--warn-edge)}
.vk-uml{display:flex;gap:6px}.vk-uml .btn{flex:1;min-height:40px}
.vk-link{margin-top:12px;padding:14px;border-radius:18px;background:var(--blue-bg);box-shadow:inset 0 0 0 2px #c8d8f5}
.vk-lk{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:6px 0}
.vk-ll{display:inline-flex;align-items:center;gap:8px;padding:4px 10px 4px 4px;border-radius:12px;background:var(--panel);text-decoration:none;color:var(--text);font-size:14px;font-weight:650;box-shadow:0 2px 0 var(--line)}
.vk-ll .vk-lvb{min-width:30px;height:30px;font-size:12px;border-radius:9px}
.vk-nav{display:none}
@media(max-width:640px){
.vk-nav{position:fixed;left:0;right:0;bottom:0;z-index:50;display:flex;align-items:flex-end;padding:8px 6px calc(10px + env(safe-area-inset-bottom,0px));background:#fff;border-top:1px solid rgba(28,27,25,.08)}
.vk-nav[hidden]{display:none}

#app .vk-sec{scroll-margin-top:12px}
body.vk-hasnav #app{padding-bottom:calc(104px + env(safe-area-inset-bottom,0px))}
body.vk-hasnav .vk-ret,body.vk-hasnav .vk-toast{bottom:calc(96px + env(safe-area-inset-bottom,0px))}
.vk-nav a{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;gap:4px;padding:2px 0;font-family:"Nunito",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:11px;font-weight:800;line-height:1.1;letter-spacing:.01em;color:#8a8a84;text-decoration:none;-webkit-tap-highlight-color:transparent}
.vk-ni{position:relative;display:grid;place-items:center;width:40px;height:30px}
.vk-ni>img{width:26px;height:26px;object-fit:contain;filter:grayscale(1);opacity:.5;transition:filter .2s,opacity .2s,transform .2s}
.vk-nav a.on{color:#1e1e1e}
.vk-nav a.on .vk-ni>img{filter:none;opacity:1;transform:translateY(-1px)}
.vk-nav a:focus-visible{outline:2.5px solid #2f6fdf;outline-offset:2px;border-radius:12px}
.vk-nfi{position:absolute;top:-6px;right:-10px;display:flex;align-items:center;gap:1px;padding:1px 5px 1px 2px;border-radius:10px;background:#fff;box-shadow:0 0 0 1.5px #ffe0c7;color:#b34a0c;font-size:11.5px;font-weight:900}
.vk-nfi[hidden]{display:none}
.vk-nfi img{width:15px;height:15px;object-fit:contain}
.vk-nf{color:#1e1e1e!important}
.vk-nfb{position:relative;display:grid;place-items:center;width:54px;height:54px;margin-top:-26px;border-radius:50%;background:#f5d35c;box-shadow:0 4px 0 #d4a72c,0 0 0 4px #fff}
.vk-nfb>img{width:52px;height:52px;object-fit:contain}
.vk-nf:active .vk-nfb{transform:translateY(3px);box-shadow:0 1px 0 #d4a72c,0 0 0 4px #fff}
.vk-nbd{position:absolute;top:-4px;right:-8px;min-width:20px;height:20px;padding:0 5px;border-radius:10px;background:#1e1e1e;color:#fff;font-size:11px;font-weight:900;line-height:22px;line-height:20px;text-align:center;box-shadow:0 0 0 2px #fff}
.vk-nbd[hidden]{display:none}
@media(prefers-reduced-motion:reduce){.vk-ni>img{transition:none}}
}
#app .vk-prg{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px}
#app .vk-prgb{display:flex;align-items:center;gap:10px;min-width:0;padding:10px 12px;border-radius:18px;background:var(--panel);box-shadow:inset 0 0 0 2px var(--line);text-decoration:none;color:var(--text)}
#app .vk-prgb img{width:40px;height:40px;object-fit:contain;flex:none}
#app .vk-prgb div{min-width:0}
#app .vk-prgb b{display:block;font-size:15px;font-weight:800;line-height:1.15}
#app .vk-prgb span{display:block;margin-top:2px;font-size:12.5px;line-height:1.25;color:var(--muted)}
#app .vk-prgb.on span{color:#c2410c;font-weight:800}
@media(max-width:400px){#app .vk-prg{grid-template-columns:1fr}}
#app .vk-mqn{display:flex;width:100%;margin-top:12px;justify-content:center}
#app .vk-mqh{margin:20px 2px 8px;font-size:17px;font-weight:800}
#app .vk-wkt{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
#app .vk-wkt b{font-size:16px;font-variant-numeric:tabular-nums}
#app .vk-wkb{height:8px;margin:7px 0 5px;border-radius:4px;background:var(--line);overflow:hidden}
#app .vk-wkb i{display:block;height:100%;border-radius:4px}
.vk-nfl{white-space:nowrap}
.vk-nav .vk-nfi{top:-9px;right:-11px;display:grid;place-items:center;width:24px;height:28px;padding:0;background:none;box-shadow:none;border-radius:0}
.vk-nav .vk-nfi svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.vk-nav .vk-nfi path{fill:#ff7a1a;stroke:#fff;stroke-width:2;stroke-linejoin:round;paint-order:stroke}
.vk-nav .vk-nfi b{position:relative;margin-top:7px;color:#fff;font-size:11.5px;font-weight:900;line-height:1}
.vk-nav{justify-content:space-between;padding-left:14px;padding-right:14px}
.vk-nav a{flex:0 0 auto;min-width:48px}
.vk-nav a .vk-ni>img[src*="ic_pipbook"]{width:30px;height:30px}
#app .vk-hd .vk-hdb{position:relative}
#app .vk-hdc{position:absolute;top:-7px;right:-7px;min-width:22px;height:22px;padding:0 6px;border-radius:11px;background:#1e1e1e;color:#fff;font-size:12px;font-weight:900;line-height:22px;text-align:center;box-shadow:0 0 0 2px #fff}
#app .vk-rd{display:flex;flex-direction:column;gap:14px}
#app .vk-rdc{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:220px;padding:24px 18px;border-radius:24px;background:#bdeed5;color:#0f3d2a;text-align:center}
#app .vk-rdn{font-size:13px;font-weight:800;color:rgba(15,61,42,.7);font-variant-numeric:tabular-nums}
#app .vk-rdw{font-size:clamp(28px,8vw,40px);font-weight:850;line-height:1.15;color:#0f3d2a}
#app .vk-rdr{font-size:18px;line-height:1.3;color:rgba(15,61,42,.85)}
#app .vk-rdb{display:flex;align-items:center;justify-content:center;gap:22px}
#app .vk-rdp{display:grid;place-items:center;width:76px;height:76px;border:0;border-radius:50%;background:#f5d35c;color:#1e1e1e;box-shadow:0 4px 0 #d4a72c;cursor:pointer}
#app .vk-rdp:active{transform:translateY(3px);box-shadow:0 1px 0 #d4a72c}
#app .vk-rdx{display:grid;place-items:center;width:52px;height:52px;border:0;border-radius:50%;background:var(--panel);color:var(--text);box-shadow:inset 0 0 0 2px var(--line);cursor:pointer}
#app .vk-rdp:focus-visible,#app .vk-rdx:focus-visible{outline:2.5px solid #2f6fdf;outline-offset:3px}
#app .vk-rdo{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 14px;border-radius:16px;background:var(--panel);box-shadow:inset 0 0 0 2px var(--line);font-size:15px;font-weight:700}
#app .vk-rdo input{width:22px;height:22px;accent-color:#1f8a4c}
#app .vk-rds{display:flex;gap:4px}
#app .vk-rds button{min-width:46px;height:34px;padding:0 10px;border:0;border-radius:10px;background:transparent;color:var(--muted);font:inherit;font-size:14px;font-weight:800;cursor:pointer}
#app .vk-rds button.on{background:#1e1e1e;color:#fff}
.vk-cnt .grow{min-width:0}
#app .vk-cnt .t{overflow-wrap:break-word;text-wrap:pretty}
@media(max-width:520px){#app .vk-cnt{flex-wrap:wrap}#app .vk-cnt .grow{flex:1 1 0}#app .vk-cnt .btn{flex:1 1 100%;justify-content:center;min-height:44px}}
#app .vk-sec h2{text-transform:uppercase;letter-spacing:.03em;font-size:20px;font-weight:900}
.vk-gsel{display:flex;gap:6px;margin-top:8px}
.vk-gsel button{min-width:44px;height:32px;padding:0 10px;border:0;border-radius:10px;background:rgba(28,27,25,.06);font:inherit;font-size:13px;font-weight:800;color:#55554f;cursor:pointer}
.vk-gsel button.on{background:#1e1e1e;color:#fff}
.vk-back{display:flex;align-items:center;gap:12px;margin:0 0 12px;padding:12px 14px;border-radius:18px;background:#fff6dc;box-shadow:inset 0 0 0 2px #f5d35c}
.vk-back img{width:48px;height:48px;object-fit:contain;flex:none}
.vk-back .t{font-weight:900;font-size:16px}.vk-back .s{font-size:14px;line-height:1.35;color:#55554f}
.vk-back.sm{background:#f7f5f0;box-shadow:inset 0 0 0 1.5px #ece8dc}
.vk-ava{flex:none;display:grid;place-items:center;width:52px;height:52px;border-radius:50%;background:#fff;box-shadow:0 3px 0 rgba(0,0,0,.1);-webkit-tap-highlight-color:transparent}
.vk-ava img{width:32px;height:32px;object-fit:contain}
.vk-ava:active{transform:translateY(2px);box-shadow:0 1px 0 rgba(0,0,0,.1)}
.vk-ava:focus-visible{outline:2.5px solid #2f6fdf;outline-offset:2px}
.vk-ava{position:relative}
#app .vk-hd .vk-ava{width:62px;height:64px;border-radius:16px;box-shadow:0 3px 0 rgba(120,84,0,.28)}
#app .vk-hd .vk-ava>img{width:40px;height:40px}
#app .vk-hd .vk-ava:active{box-shadow:0 1px 0 rgba(120,84,0,.28)}
#app .vk-hdt>.grow{text-align:right}
#app .vk-newsec{margin-top:28px}
#app .vk-hdt>.grow{order:1}#app .vk-hdt>.vk-hdb{order:2}#app .vk-hdt>.vk-ava{order:3}
.vk-avf{position:absolute;right:-10px;top:-16px;width:30px;height:37px;display:grid;place-items:center;pointer-events:none}
.vk-avf img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 0 0 #fff) drop-shadow(0 1.5px 0 rgba(0,0,0,.12))}
.vk-avf b{position:relative;margin-top:11px;color:#7a3000;font-size:13px;font-weight:900;line-height:1}
.vk-nav .vk-nfi{display:none!important}
.vk-isl{margin-top:12px;padding:14px;border-radius:22px;background:#fff;box-shadow:0 3px 0 #e6e1d5}
.vk-isl>summary{list-style:none;cursor:pointer}.vk-isl>summary::-webkit-details-marker{display:none}
.vk-isl .h{display:flex;align-items:center;justify-content:space-between;gap:8px}.vk-isl .h b{font-size:17px;font-weight:900}.vk-isl .h span{font-size:13px;font-weight:800;color:#6b675d;font-variant-numeric:tabular-nums}
.vk-isl .tp{margin-top:2px;font-size:13.5px;color:#66635a}
.vk-isl .dots{display:flex;align-items:center;justify-content:space-between;gap:4px;margin-top:14px;padding:4px 4px 8px}
.vk-mc{flex:none;display:grid;place-items:center;width:42px;height:38px;border-radius:50%;background:var(--c);box-shadow:0 5px 0 var(--d);text-decoration:none;-webkit-tap-highlight-color:transparent}
.vk-mc svg{width:20px;height:20px;stroke:#fff;stroke-width:3.4;fill:none;stroke-linecap:round;stroke-linejoin:round}
.vk-mc b{font-size:16px;font-weight:900;color:var(--c)}
.vk-mc.op{background:#fff;box-shadow:inset 0 0 0 3px var(--c),0 5px 0 var(--d)}
.vk-mc.cur{width:48px;height:42px;outline:3px solid #ffd25a;outline-offset:3px}
.vk-mc.lk{background:#ece8dc;box-shadow:0 5px 0 #d8d2c2}.vk-mc.lk svg{stroke:#b3ab98}
.vk-mc.na{background:#f4f1ea;box-shadow:0 5px 0 #e3ddd0}.vk-mc.na b{color:#b3ab98}
.vk-mc:active{transform:translateY(3px);box-shadow:0 2px 0 var(--d)}
.vk-mc:focus-visible,.vk-mch:focus-visible{outline:2.5px solid #2f6fdf;outline-offset:3px}
.vk-mch{flex:none;position:relative;overflow:hidden;display:grid;place-items:center;width:42px;height:38px;border-radius:12px;background:radial-gradient(120% 160% at 85% 50%,#4a3712 0,#1c1b19 62%);box-shadow:inset 0 0 0 1.5px #d9a406,0 0 0 3px rgba(255,206,0,.2),0 5px 0 #0f0e0d}
.vk-mch::before{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 40%,rgba(255,255,255,.28) 50%,transparent 60%);transform:translateX(-100%);animation:vkshine 3.8s ease-in-out infinite;pointer-events:none}
.vk-mch img{position:relative;width:30px;height:30px;object-fit:contain}
.vk-mch.off{opacity:.55}.vk-mch.off::before{display:none}
.vk-mch.ok{background:linear-gradient(110deg,#1f9a52,#12693a);box-shadow:0 5px 0 #0c4c29}.vk-mch.ok::before{display:none}
@media(prefers-reduced-motion:reduce){.vk-mch::before{animation:none;display:none}}
.vk-isl .cn{margin-top:12px;font-size:14px;line-height:1.35;color:#55544e}.vk-isl .cn b{color:#1e1e1e}
.vk-isl .tg{margin-top:10px;font-size:13px;font-weight:800;color:#2459b8}.vk-isl .tg::after{content:" ▾"}.vk-isl[open] .tg::after{content:" ▴"}
.vk-isl>.list{margin-top:12px}
.vk-isl.dim>:not(.sgs),.vk-isl.dim .sg{opacity:.62}.vk-isl.dim>summary>:not(.dots),.vk-isl.dim .vk-mc{opacity:.62}
.vk-p2{display:flex;align-items:center;gap:14px;padding:16px;border-radius:24px;background:#3b6fd8;color:#fff}
.vk-p2 .av{flex:none;width:84px;height:84px;border-radius:22px;background:#f5d35c;display:grid;place-items:end center;overflow:hidden}
.vk-p2 .av img{width:88px;height:88px;object-fit:contain;margin-bottom:-8px}
.vk-p2 b{display:block;font-size:23px;font-weight:900;line-height:1.15;overflow-wrap:anywhere}.vk-p2>.grow>span{display:block;font-size:13.5px;opacity:.88;margin-top:2px}
.vk-p2 .ch{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.vk-p2 .ch i{font-style:normal;font-size:12.5px;font-weight:900;padding:3px 9px;border-radius:10px;background:rgba(255,255,255,.2)}
.vk-p2x{width:100%;margin-top:12px;display:flex;align-items:center;gap:12px;padding:14px 16px;border:0;border-radius:20px;background:#fff;box-shadow:inset 0 0 0 2px #ece8dc;font:inherit;text-align:left;color:inherit;cursor:pointer}
.vk-p2x img{width:48px;height:48px;object-fit:contain;flex:none}.vk-p2x b{display:block;font-size:17px;font-weight:900}.vk-p2x span{display:block;font-size:13.5px;color:#66635a}
.vk-p2x .d{margin-left:auto;text-align:center;font-weight:900;font-size:24px;line-height:1;color:#b34a0c;font-variant-numeric:tabular-nums}.vk-p2x .d small{display:block;font-size:11px;color:#66635a;font-weight:800;margin-top:2px}
.vk-p2x .go{margin-left:auto;font-weight:900;font-size:14px;color:#2459b8}
.vk-p2f{margin-top:12px;padding:14px 16px;border-radius:20px;background:#fff;box-shadow:inset 0 0 0 2px #ece8dc;display:grid;gap:10px}
.vk-p2f label{display:grid;gap:4px;font-size:13px;font-weight:800;color:#55544e}.vk-p2f select,.vk-p2f input{height:44px;padding:0 12px;border-radius:12px;border:2px solid #ece8dc;font:inherit;font-size:16px;background:#fff}
.vk-p2c{margin-top:12px;padding:14px 16px;border-radius:20px;background:#fff;box-shadow:inset 0 0 0 2px #ece8dc}
.vk-p2c .h{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}.vk-p2c .h b{font-size:16px;font-weight:900}.vk-p2c .h span{display:flex;align-items:center;gap:4px;font-weight:900;color:#b34a0c}.vk-p2c .h img{width:22px;height:22px;object-fit:contain}
.vk-p2c .wk{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;text-align:center;font-size:11px;font-weight:800;color:#6b675d}
.vk-p2c .dd{aspect-ratio:1;border-radius:10px;background:#f1eee6}.vk-p2c .dd.on{background:#ff9a3d}.vk-p2c .dd.td{box-shadow:inset 0 0 0 3px #ff9a3d}.vk-p2c .dd.td:not(.on){background:#fff}.vk-p2c .dd.fu{opacity:.5}
.vk-p2a{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.vk-p2a>div{padding:12px 6px;border-radius:16px;background:#fff;box-shadow:inset 0 0 0 2px #ece8dc;text-align:center}
.vk-p2a img{width:44px;height:44px;object-fit:contain;margin:0 auto 6px;display:block}.vk-p2a b{display:block;font-size:13px;font-weight:900;line-height:1.15}.vk-p2a span{font-size:11.5px;color:#6b675d}
.vk-p2a .off img{filter:grayscale(1);opacity:.4}
#app .vk-hd.vk-hdD{background:none;box-shadow:none;padding:2px 0 0;gap:10px}
#app .vk-hdD .vk-hdt{gap:10px}
.vk-hfl{display:flex;align-items:center;gap:4px;margin-right:auto;font-weight:900;font-size:17px;color:#b34a0c}
.vk-hfl img{width:28px;height:28px;object-fit:contain}.vk-hfl span{font-size:13px;font-weight:800;color:#6b675d;margin-left:2px}
.vk-hfl.off{font-size:13.5px;font-weight:800;color:#6b675d}
#app .vk-hdD .vk-hdb,#app .vk-hdD .vk-ava{position:relative;flex:none;display:grid;place-items:center;width:48px;height:48px;min-width:0;max-width:none;padding:0!important;border-radius:14px;background:#fff;box-shadow:0 3px 0 #e3ddd0}
#app .vk-hdD .vk-hdb img,#app .vk-hdD .vk-ava>img{width:32px;height:32px;max-width:32px;object-fit:contain}
#app .vk-hdD .vk-hdc{background:#1e1e1e}
.vk-psay{display:flex;align-items:flex-end;gap:8px;margin-bottom:2px}
.vk-psay>img{flex:none;width:96px;height:96px;object-fit:contain;margin-bottom:-4px}
.vk-bub{position:relative;flex:1;min-width:0;margin-bottom:16px;padding:12px 16px;border-radius:20px;background:#fff;box-shadow:0 3px 0 #e6e1d5}
.vk-bub::before{content:"";position:absolute;left:-9px;bottom:16px;border:9px solid transparent;border-left:0;border-right-color:#fff}
.vk-bub b{display:block;font-size:20px;font-weight:900;line-height:1.2;overflow-wrap:anywhere}.vk-bub span{display:block;margin-top:2px;font-size:14.5px;font-weight:700;color:#66645e}
#app .vk-hdD .vk-cnt{box-shadow:0 3px 0 #e6e1d5}
@media(max-width:360px){.vk-psay>img{width:76px;height:76px}.vk-hfl span{display:none}}
#app .item.vk-blk.vk-fin:not(.done){padding:20px 18px;background:linear-gradient(135deg,#ffe788 0%,#ffc61f 55%,#f2a100 100%);color:#3a2600;box-shadow:inset 0 0 0 2px rgba(255,255,255,.55),0 5px 0 #c98a00,0 12px 26px rgba(240,160,0,.35)}
#app .item.vk-blk.vk-fin:not(.done) .t{color:#2b1c00;font-size:20px;font-weight:900}#app .item.vk-blk.vk-fin:not(.done) .s{color:#6b4a00}#app .item.vk-blk.vk-fin:not(.done) .r svg{color:#6b4a00}
#app .item.vk-blk.vk-fin .ic{width:68px;height:68px;filter:drop-shadow(0 4px 6px rgba(140,80,0,.35))}
#app .item.vk-blk.vk-fin:not(.done)::before{background:linear-gradient(100deg,transparent 40%,rgba(255,255,255,.6) 50%,transparent 60%)}
.vk-hcard{padding:14px 16px 16px;border-radius:24px;background:#fff;box-shadow:0 3px 0 #e6e1d5}
.vk-hcard .vk-psay{align-items:center;gap:12px;margin:0}
.vk-hcard .vk-psay>img{width:72px;height:72px;margin:-4px 0 -2px -4px}
.vk-hcard .vk-bub{margin:0;padding:0;background:none;box-shadow:none;border-radius:0}.vk-hcard .vk-bub::before{display:none}
#app .vk-hcard .vk-cnt{margin-top:12px;padding:14px 0 0;border-radius:0;background:none;box-shadow:none;border-top:2px solid #f1eee6}
.vk-nav a.vk-nt{font-size:0;gap:0;padding:8px 0 4px}
.vk-nav a.vk-nt .vk-ni>img{transition:transform .2s cubic-bezier(.34,1.56,.64,1),width .2s,height .2s}#app~.vk-nav a.vk-nt.on .vk-ni>img,.vk-nav a.vk-nt.on .vk-ni>img{width:40px;height:40px;transform:translateY(-4px);filter:drop-shadow(0 4px 4px rgba(0,0,0,.16));opacity:1}
.vk-i7 .sgs{display:flex;align-items:center;gap:5px;margin-top:14px}
.vk-i7 .sg{flex:1 1 0;min-width:6px;height:24px;display:flex;align-items:center;-webkit-tap-highlight-color:transparent}
.vk-i7 .sg::before{content:"";flex:1;height:10px;border-radius:5px;background:#ece8dc;transition:transform .15s}
.vk-i7 .sg.ok::before{background:var(--c)}.vk-i7 .sg.cur::before{background:#ffd25a}.vk-i7 .sg:hover::before{transform:scaleY(1.3)}
.vk-i7 .sg:focus-visible{outline:2.5px solid #2f6fdf;outline-offset:2px;border-radius:6px}
.vk-i7 .vk-mch{width:36px;height:34px;margin-left:4px;border-radius:10px}.vk-i7 .vk-mch img{width:24px;height:24px}
.vk-i7 .nx{display:flex;align-items:center;gap:12px;margin-top:14px;color:inherit;text-decoration:none}
.vk-i7 .nx .no{flex:none;width:56px;height:56px;border-radius:16px;display:grid;place-items:center;background:color-mix(in srgb,var(--c) 15%,#fff);color:var(--d);font-size:24px;font-weight:900;font-variant-numeric:tabular-nums}
.vk-i7 .nx .k{font-size:13px;font-weight:800;color:#6b675d}.vk-i7 .nx .t{font-size:16px;font-weight:900;line-height:1.25;overflow-wrap:anywhere}
.vk-ibtn{display:flex;align-items:center;justify-content:center;gap:8px;min-height:48px;margin-top:14px;border-radius:14px;background:var(--c);box-shadow:0 4px 0 var(--d);color:#fff!important;font-weight:900;font-size:16px;text-decoration:none}
.vk-ibtn svg{width:16px;height:16px;fill:currentColor}.vk-ibtn:active{transform:translateY(3px);box-shadow:0 1px 0 var(--d)}
.vk-idone{display:flex;align-items:center;gap:8px;margin-top:12px;font-size:14.5px;font-weight:800;color:var(--d)}.vk-idone svg{width:20px;height:20px;stroke:var(--c);stroke-width:3.4;fill:none;stroke-linecap:round;stroke-linejoin:round}
.vk-i7 .all{margin-top:10px}.vk-i7 .all>summary{list-style:none;cursor:pointer;text-align:center;font-size:13.5px;font-weight:800;color:#2459b8;padding:6px 0}.vk-i7 .all>summary::-webkit-details-marker{display:none}
.vk-i7 .all>summary::after{content:" ▾"}.vk-i7 .all[open]>summary::after{content:" ▴"}.vk-i7 .all>.list{margin-top:8px}
.vk-p2s{position:relative;width:100%;margin-top:14px;display:grid;grid-template-columns:1fr auto;align-items:center;gap:2px 12px;padding:14px 16px;border:0;border-radius:20px;background:#fff;box-shadow:inset 0 0 0 2px #ece8dc;font:inherit;text-align:left;color:inherit;cursor:pointer}
.vk-p2s b{font-size:16px;font-weight:900}.vk-p2s span{grid-column:1;font-size:13px;color:#66635a}
.vk-p2s i{grid-column:2;grid-row:1/3;width:50px;height:30px;border-radius:15px;background:#d6d1c4;position:relative;transition:background .2s}
.vk-p2s i::after{content:"";position:absolute;left:3px;top:3px;width:24px;height:24px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.2);transition:transform .2s}
.vk-p2s[aria-checked="true"] i{background:#58a700}.vk-p2s[aria-checked="true"] i::after{transform:translateX(20px)}
#app .vk-gmb{position:relative;display:flex;align-items:center;gap:8px;margin-top:28px;padding:18px 16px 18px 20px;border-radius:24px;background:#ece6fb;box-shadow:0 4px 0 #cfc3f0;color:#1e1e1e;text-decoration:none;overflow:hidden}
.vk-gmb .k{font-size:13px;font-weight:900;color:#6a4fc9}.vk-gmb .t{font-size:26px;font-weight:900;line-height:1.1;margin-top:2px}.vk-gmb .s{font-size:14px;color:#55544e;margin-top:4px;max-width:180px}
.vk-gmb .go{display:inline-flex;align-items:center;gap:4px;margin-top:12px;padding:9px 14px;border-radius:12px;background:#7c57e0;box-shadow:0 3px 0 #5f40b5;color:#fff;font-weight:900;font-size:14px}.vk-gmb .go svg{width:16px;height:16px}
.vk-gmb .ims{position:relative;flex:none;width:132px;height:120px}
.vk-gmb .ims span{position:absolute;display:grid;place-items:center;width:72px;height:72px;border-radius:20px;background:#fff;box-shadow:0 3px 0 #d9d0f3}
.vk-gmb .ims span:nth-child(1){left:0;top:0;transform:rotate(-6deg)}.vk-gmb .ims span:nth-child(2){right:0;top:12px;transform:rotate(5deg)}.vk-gmb .ims span:nth-child(3){left:30px;bottom:0;transform:rotate(-2deg)}
.vk-gmb .ims img{width:52px;height:52px;object-fit:contain}
.vk-gmb:active{transform:translateY(3px);box-shadow:0 1px 0 #cfc3f0}
#app .lvl:not(.wide) .tiny{width:auto!important;align-self:flex-start!important;white-space:nowrap!important}
@media(min-width:401px){#app .lvl:not(.wide) img:not(.vk-lc){height:auto;width:min(46%,108px);max-height:108px}}
#app .vk-hd .vk-hfl{height:48px;padding:0;margin-right:auto}
#app .vk-hd .vk-hfl.off .vk-hfn{filter:grayscale(1);opacity:.5}#app .vk-hd .vk-hfl i:not(.vk-hfn){font-style:normal;font-size:13.5px;font-weight:800;color:#66635a;margin-left:0}#app .vk-hd .vk-hfl>span{margin-left:0}
#app .lvl .meta>.tiny{display:none!important}
#app .vk-hfn{position:relative;flex:none;width:36px;height:36px;margin-right:-4px;font-style:normal}
#app .vk-hfn img{width:36px;height:36px;object-fit:contain;display:block}
#app .vk-hfn b{position:absolute;left:6.9px;top:13.1px;width:20px;height:20px;display:grid;place-items:center;font-size:13px;font-weight:900;line-height:1;color:#7a3a00;font-variant-numeric:tabular-nums}
#app .vk-hfn[data-d="2"] b{font-size:11.5px;letter-spacing:-.03em}#app .vk-hfn[data-d="3"] b{font-size:9px;letter-spacing:-.05em}
#app .lvl:not(.wide) img:not(.vk-lc){height:auto!important;width:min(62%,118px)!important;max-height:124px;right:6px;bottom:4px}
@media(max-width:400px){#app .lvl:not(.wide) img:not(.vk-lc){width:min(112px,calc(50vw - 74px))!important}}
/* 03.12: серия в шапке пока скрыта */#app .vk-hd .vk-hfl{display:none!important}#app .vk-hd .vk-hdt{justify-content:flex-end}
/* 03.12: все Пипы на плитках уровней одной высоты, плитка выше под надпись в две строки */html body #app .lvl:not(.wide){min-height:0!important;aspect-ratio:1/1.16}html body #app .lvl .code img.vk-lc{height:46px!important}html body #app .lvl:not(.wide) .meta>.sub{width:min-content!important;white-space:normal!important;line-height:1.15}html body #app .lvl:not(.wide) img:not(.vk-lc){width:auto!important;height:108px!important;max-height:none;right:10px!important;bottom:10px!important}@media(max-width:400px){html body #app .lvl:not(.wide){aspect-ratio:1/1.2}}@media(min-width:401px){html body #app .lvl:not(.wide) img:not(.vk-lc){height:146px!important}}
#app .kbd-hint,#app .fc-hint,#app .th-hint,#app p.tiny.muted[hidden]{display:none!important}
/* 03.12: логотип JudioDeutsch слева в шапке */#app .vk-hd .vk-hdt{justify-content:flex-start}#app .vk-logo{margin-right:auto;display:flex;align-items:center;min-width:0}#app .vk-logo img{height:32px;width:auto;max-width:100%;display:block}
#app .vk-exsay{display:inline-grid;place-items:center;width:28px;height:28px;margin:-4px 0 -6px 2px;padding:0;border:0;border-radius:8px;background:none;color:#1e1e1e;vertical-align:middle;cursor:pointer}#app .vk-exnw{white-space:nowrap}#app .vk-exsay:hover{background:#f1ece2}#app .vk-exsay svg{width:16px;height:16px}#app p.small.muted[hidden]{display:none!important}
/* 03.12: видеоплашка на широком экране: фон-сцена уходит в тёмный плавно, без вертикального шва */@media(min-width:641px){#app .vk-bn:not(.vk-grb){background:#1c1b19}#app .vk-bn:not(.vk-grb)::before{content:"";position:absolute;top:0;right:0;bottom:0;aspect-ratio:728/520;background:url(img/vk_bn_bg.webp) center/cover no-repeat;-webkit-mask-image:linear-gradient(90deg,transparent,rgba(0,0,0,.55) 22%,#000 50%);mask-image:linear-gradient(90deg,transparent,rgba(0,0,0,.55) 22%,#000 50%);pointer-events:none}#app .vk-bn:not(.vk-grb)>:not(img){position:relative;z-index:2}}
/* 03.12: плитки уровней со сценой: Пип вписан в сцену (lvlbg_*), сверху плавно в цвет уровня под подписью */html body #app .lvl:not(.wide)[href="#lv-a1"]{background:url(img/lvlbg_a1.webp?v=1203g) 50% 100%/cover no-repeat!important}html body #app .lvl:not(.wide)[href="#lv-a2"]{background:url(img/lvlbg_a2.webp?v=1203g) 50% 100%/cover no-repeat!important}html body #app .lvl:not(.wide)[href="#lv-b1"]{background:url(img/lvlbg_b1.webp?v=1203g) 50% 100%/cover no-repeat!important}html body #app .lvl:not(.wide)[href="#lv-b2"]{background:url(img/lvlbg_b2.webp?v=1203g) 50% 100%/cover no-repeat!important}html body #app .lvl:not(.wide)[href^="#lv-"] img:not(.vk-lc){display:none!important}@media(max-width:400px){html body #app .lvl:not(.wide)[href="#lv-a1"]{background:url(img/lvlbg_a1_m.webp?v=1203g) 50% 100%/cover no-repeat!important}html body #app .lvl:not(.wide)[href="#lv-a2"]{background:url(img/lvlbg_a2_m.webp?v=1203g) 50% 100%/cover no-repeat!important}html body #app .lvl:not(.wide)[href="#lv-b1"]{background:url(img/lvlbg_b1_m.webp?v=1203g) 50% 100%/cover no-repeat!important}html body #app .lvl:not(.wide)[href="#lv-b2"]{background:url(img/lvlbg_b2_m.webp?v=1203g) 50% 100%/cover no-repeat!important}}
/* 03.12: на плитках уровней только крупные буквы, подпись словами скрыта (остаётся для экранного диктора) */html body #app .lvl:not(.wide) .code img.vk-lc{height:66px!important}@media(min-width:401px){html body #app .lvl:not(.wide) .code img.vk-lc{height:74px!important}}html body #app .lvl:not(.wide) .meta>.sub{position:absolute!important;width:1px!important;height:1px!important;overflow:hidden!important;clip:rect(0 0 0 0);white-space:nowrap!important;margin:0;padding:0}
/* 03.12: первый запуск */body.vk-ob-on{overflow:hidden}
/* настройка в стиле «Ночь»: чёрный и золото флага */body.vk-ob-on{background:#151412}
#vk-ob{position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;background:#151412;color:#f6f1e6;color-scheme:dark;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom);overflow:hidden}
#vk-ob>*{width:100%;max-width:480px;margin:0 auto;box-sizing:border-box;position:relative}
#vk-ob>.ob-flag{flex:none;max-width:none;height:5px;background:linear-gradient(90deg,#3a3835 0 33.3%,#dd0000 33.3% 66.6%,#ffce00 66.6%)}
#vk-ob>.ob-art{position:absolute;top:0;bottom:0;left:50%;transform:translateX(-50%);margin:0;overflow:hidden;pointer-events:none}
#vk-ob .ob-ring{position:absolute;right:-150px;bottom:calc(96px + env(safe-area-inset-bottom));width:460px;height:460px;border-radius:50%;background:#1f1d1a}
#vk-ob .ob-pip{position:absolute;right:-58px;bottom:calc(150px + env(safe-area-inset-bottom));width:330px;height:auto;animation:obBob 3.2s ease-in-out infinite}
#vk-ob :focus-visible{outline:3px solid #ffce00;outline-offset:2px}
#vk-ob .ob-top{flex:none;display:flex;align-items:center;gap:14px;min-height:62px;padding:16px 20px 0}
#vk-ob .ob-top.t3{display:grid;grid-template-columns:1fr auto 1fr}
#vk-ob .ob-top.t3 .ob-skip{justify-self:end}
#vk-ob .ob-back{flex:none;width:44px;height:44px;display:grid;place-items:center;border:0;border-radius:14px;background:#1f1d1a;color:#f6f1e6;cursor:pointer}
#vk-ob .ob-bar{flex:1;height:4px;border-radius:2px;background:#2e2b26;overflow:hidden}
#vk-ob .ob-bar i{display:block;width:var(--w);height:100%;border-radius:2px;background:#ffce00;animation:obBar .4s cubic-bezier(.2,.8,.2,1)}
@keyframes obBar{from{width:var(--f)}to{width:var(--w)}}
#vk-ob .ob-cnt{flex:none;font-size:14px;font-weight:800;color:#b5ad9d;font-variant-numeric:tabular-nums}
#vk-ob .ob-dots{display:flex;gap:8px}
#vk-ob .ob-dots i{width:8px;height:8px;border-radius:50%;background:#3a3732}
#vk-ob .ob-dots i.on{background:#ffce00}
#vk-ob .ob-skip{flex:none;height:44px;padding:0 4px;border:0;background:none;color:#b5ad9d;font:inherit;font-size:15px;font-weight:750;cursor:pointer}
#vk-ob .ob-body{flex:1;min-height:0;overflow-y:auto;padding:0 20px 16px;display:flex;flex-direction:column}
#vk-ob .ob-body.in-r{animation:obInR .32s cubic-bezier(.2,.8,.2,1)}
#vk-ob .ob-body.in-l{animation:obInL .32s cubic-bezier(.2,.8,.2,1)}
@keyframes obInR{from{opacity:0;transform:translateX(28px)}to{opacity:1;transform:none}}
@keyframes obInL{from{opacity:0;transform:translateX(-28px)}to{opacity:1;transform:none}}
@keyframes obBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
#vk-ob .ob-h{margin:26px 4px 0;font-size:34px;line-height:1.08;font-weight:900;letter-spacing:-.02em;text-align:left}
#vk-ob .ob-sub{margin:10px 4px 0;font-size:16px;line-height:1.4;color:#b5ad9d;text-align:left}
#vk-ob .ob-foot{flex:none;padding:12px 20px 20px;display:flex;flex-direction:column;gap:4px}
#vk-ob .ob-next{flex:none;width:100%;height:56px;border-radius:18px;font-size:18px;font-weight:850;background:#ffce00;color:#151412;box-shadow:0 4px 0 #b89400}
#vk-ob .ob-next:active{box-shadow:0 0 0 #b89400}
#vk-ob .ob-next:disabled{background:#2e2b26;color:#8b8475;box-shadow:0 4px 0 #23211d;cursor:default;transform:none}
#vk-ob .ob-next:focus-visible{outline-color:#f6f1e6}
#vk-ob .ob-alt{height:44px;border:0;background:none;color:#f6f1e6;font:inherit;font-size:15px;font-weight:750;cursor:pointer;text-decoration:underline;text-underline-offset:3px;text-decoration-color:#5b564c}
#vk-ob .ob-hi{flex:1;padding:0 8px}
#vk-ob .ob-wm{margin:0;padding-top:22px;font-size:17px;font-weight:900;letter-spacing:-.01em}
#vk-ob .ob-wm i{font-style:normal;color:#ffce00}
#vk-ob .ob-hello{margin:52px 0 0;height:88px;display:flex;align-items:flex-end;font-size:92px;line-height:.95;font-weight:900;letter-spacing:-.04em;white-space:nowrap}
#vk-ob .ob-hello span{display:inline-block;transform-origin:0 100%;transition:opacity .26s,transform .26s}
#vk-ob .ob-hello span.out{opacity:0;transform:translateY(-8px)}
#vk-ob .ob-hrow{display:flex;align-items:center;gap:8px;margin-top:24px}
#vk-ob .ob-hpip{flex:none;width:112px;height:112px;margin-left:-8px;animation:obBob 3.2s ease-in-out infinite}
#vk-ob .ob-hrow .ob-hello{flex:1;min-width:0;margin:0;height:66px;align-items:center;font-size:60px}
#vk-ob .ob-hi>.ob-sub{margin:12px 0 0;max-width:none;font-size:18px}
#vk-ob .ob-hi>.ob-in{margin:24px -8px 0}
#vk-ob .ob-inr{display:flex;align-items:center;gap:14px;min-height:72px;padding:10px 16px;position:relative}
#vk-ob .ob-inr+.ob-inr::before{content:"";position:absolute;left:78px;right:0;top:0;height:1px;background:#2e2b26}
#vk-ob .ob-inr img{flex:none;width:48px;height:48px;object-fit:contain}
#vk-ob .ob-inr b{display:block;font-size:18px;font-weight:850}
#vk-ob .ob-inr small{display:block;margin-top:1px;font-size:14px;color:#b5ad9d}
@media(max-height:700px){#vk-ob .ob-hrow{margin-top:14px}#vk-ob .ob-hpip{width:88px;height:88px}#vk-ob .ob-hrow .ob-hello{height:54px;font-size:50px}#vk-ob .ob-hi>.ob-sub{margin-top:8px;font-size:17px}#vk-ob .ob-hi>.ob-in{margin-top:14px}#vk-ob .ob-inr{min-height:60px;padding:8px 16px}#vk-ob .ob-inr img{width:42px;height:42px}#vk-ob .ob-inr+.ob-inr::before{left:72px}}
@media(prefers-reduced-motion:reduce){#vk-ob .ob-hpip{animation:none}}
#vk-ob .ob-hi .ob-sub{margin:18px 0 0;max-width:290px;font-size:19px}
#vk-ob .ob-fin{margin:52px 0 0;font-size:52px;line-height:1;font-weight:900;letter-spacing:-.03em}
#vk-ob .ob-fin span{color:#ffce00;overflow-wrap:anywhere}
#vk-ob .ob-fin.sm{font-size:38px}
#vk-ob .ob-list{flex:none;margin-top:22px;border-radius:20px;background:#1f1d1a;overflow:hidden}
#vk-ob .ob-cell{width:100%;min-height:70px;display:flex;align-items:center;gap:14px;padding:10px 16px;border:0;background:none;text-align:left;font:inherit;color:inherit;cursor:pointer;position:relative;transition:background .15s}
#vk-ob .ob-cell+.ob-cell::before{content:"";position:absolute;left:62px;right:0;top:0;height:1px;background:#2e2b26}
#vk-ob .ob-cell b{display:block;font-size:17px;font-weight:850}
#vk-ob .ob-cell small{display:block;margin-top:1px;font-size:14px;color:#b5ad9d}
#vk-ob .ob-cell.on{background:#2a2618}
#vk-ob .ob-cell:focus-visible{outline-offset:-3px}
#vk-ob .ob-ic{flex:none;width:32px;height:28px;display:grid;place-items:center;color:#b5ad9d;transition:color .15s}
#vk-ob .ob-ic svg{width:28px;height:28px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
#vk-ob .ob-ic.ob-num{font-size:22px;font-weight:900;font-variant-numeric:tabular-nums;letter-spacing:-.02em}
#vk-ob .on>.ob-ic{color:#ffce00}
#vk-ob .ob-ic.ob-gi{width:40px;height:40px}
#vk-ob .ob-gi img{display:block;width:40px;height:40px}
#vk-ob .ob-cell:has(.ob-gi)+.ob-cell::before{left:70px}
#vk-ob .ob-ck{flex:none;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;border:2px solid #4a463e;color:transparent;font-style:normal;transition:background .15s,border-color .15s}
#vk-ob .on>.ob-ck{background:#ffce00;border-color:#ffce00;color:#151412}
/* 22.12: шаг выбора темы */#vk-ob .ob-ths{flex:none;margin-top:22px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
#vk-ob .ob-thc{min-width:0;display:flex;flex-direction:column;gap:0;padding:8px;border:0;border-radius:22px;background:#1f1d1a;box-shadow:inset 0 0 0 2px #2e2b26;font:inherit;color:inherit;text-align:left;cursor:pointer;transition:background .15s,box-shadow .15s}
#vk-ob .ob-thc.on{background:#2a2618;box-shadow:inset 0 0 0 2px #ffce00}
#vk-ob .ob-thp{display:block;width:100%;height:auto;aspect-ratio:39/70;max-height:38vh;object-fit:cover;object-position:50% 0;border-radius:14px}
#vk-ob .ob-thl{display:flex;align-items:center;gap:8px;min-height:48px;padding:6px 4px 0}
#vk-ob .ob-thl img{flex:none;width:32px;height:32px}
#vk-ob .ob-thl b{flex:1;min-width:0;font-size:17px;font-weight:850}
#vk-ob .ob-thl .ob-ck{width:24px;height:24px}
#vk-ob .ob-thc.on .ob-ck{background:#ffce00;border-color:#ffce00;color:#151412}
@media(max-height:600px){#vk-ob .ob-thp{max-height:26vh}}
@media(max-width:389px){#vk-ob .ob-thl{gap:6px}#vk-ob .ob-thl b{font-size:16px}#vk-ob .ob-thl>img{width:26px;height:26px}}
@media(max-width:350px){#vk-ob .ob-thl>img{display:none}}
#vk-ob .ob-lv{flex:none;margin-top:22px;display:grid;grid-template-columns:1fr 1fr;gap:10px}
#vk-ob .ob-lvc{position:relative;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:6px;min-height:86px;padding:12px 16px;border:0;border-radius:18px;background:#1f1d1a;font:inherit;color:inherit;text-align:left;cursor:pointer;transition:background .15s}
#vk-ob .ob-lvc b{font-size:26px;line-height:1;font-weight:900;letter-spacing:-.02em;transition:color .15s}
#vk-ob .ob-lvc small{font-size:14px;color:#b5ad9d}
#vk-ob .ob-lvc .ob-ck{position:absolute;top:12px;right:12px;width:22px;height:22px}
#vk-ob .ob-lvc.on{background:#2a2618}
#vk-ob .ob-lvc.on b{color:#ffce00}
#vk-ob .ob-form{margin-top:22px;display:flex;flex-direction:column}
#vk-ob .flabel{color:#f6f1e6}
#vk-ob .field{margin-bottom:14px;background:#1f1d1a;color:#f6f1e6;box-shadow:inset 0 0 0 2px #2e2b26;caret-color:#ffce00}
#vk-ob .field::placeholder{color:#8b8475;opacity:1}
#vk-ob .field:focus{box-shadow:inset 0 0 0 2px #ffce00}
#vk-ob .field:-webkit-autofill{-webkit-text-fill-color:#f6f1e6;box-shadow:inset 0 0 0 2px #2e2b26,inset 0 0 0 100px #1f1d1a}
#vk-ob .ferr{margin-top:0;color:#ff9d8f}
#vk-ob .ob-note{margin:6px 2px 0;font-size:12px;line-height:1.4;color:#8b8475}
#vk-ob #mail-obentry a.mail-a{color:#f6f1e6;text-decoration:underline;text-underline-offset:3px;text-decoration-color:#5b564c}
#vk-ob .ob-tour{flex:1;padding:18px 4px 8px}
#vk-ob .ob-tpic{width:168px;height:168px;border-radius:50%;background:#1f1d1a;display:grid;place-items:center}
#vk-ob .ob-tim{width:108px;height:108px;object-fit:contain}
#vk-ob .ob-tim.pip{width:124px;height:124px;padding:6px;box-sizing:border-box;border-radius:50%;background:#ffce00}
#vk-ob .ob-tour .ob-h{margin:22px 0 0}
#vk-ob .ob-tour .ob-sub{margin:10px 0 0;font-size:17px}
#vk-ob .ob-menu{flex:none;margin-top:8px}
#vk-ob .ob-mcap{margin:0 0 8px;text-align:center;font-size:13px;font-weight:750;color:#b5ad9d}
#vk-ob .ob-mrow{display:flex;align-items:center;justify-content:space-between;padding:8px 14px;border-radius:22px;background:#1f1d1a}
#vk-ob .ob-mi{width:52px;height:52px;border-radius:16px;display:grid;place-items:center}
#vk-ob .ob-mi img{width:32px;height:32px;object-fit:contain;filter:grayscale(1);opacity:.45}
#vk-ob .ob-mi.mid{border-radius:50%;background:#2e2b26}
#vk-ob .ob-mi.mid img{width:44px;height:44px}
#vk-ob .ob-mi.on{background:#2a2618;box-shadow:inset 0 0 0 2px #ffce00}
#vk-ob .ob-mi.mid.on{background:#ffce00;box-shadow:none}
#vk-ob .ob-mi.on img{filter:none;opacity:1}
@media(hover:hover){#vk-ob .ob-back:hover{background:#2a2723}#vk-ob .ob-cell:not(.on):hover,#vk-ob .ob-lvc:not(.on):hover{background:#24221e}}
@media(max-height:700px){#vk-ob .ob-hello{margin-top:26px;height:70px;font-size:72px}#vk-ob .ob-hi .ob-sub{font-size:17px;margin-top:14px}#vk-ob .ob-pip{width:250px;right:-40px;bottom:calc(142px + env(safe-area-inset-bottom))}#vk-ob .ob-ring{width:380px;right:-130px}#vk-ob .ob-fin{margin-top:26px;font-size:44px}#vk-ob .ob-h{margin-top:14px;font-size:30px}#vk-ob .ob-list,#vk-ob .ob-lv,#vk-ob .ob-form{margin-top:16px}#vk-ob .ob-cell{min-height:58px}#vk-ob .ob-lvc{min-height:74px}#vk-ob .ob-tour{padding-top:6px}#vk-ob .ob-tpic{width:124px;height:124px}#vk-ob .ob-tim{width:80px;height:80px}#vk-ob .ob-tim.pip{width:92px;height:92px}#vk-ob .ob-tour .ob-h{margin-top:14px}}
@media(min-width:560px){#vk-ob .ob-ring{right:0;width:400px;height:400px}#vk-ob .ob-pip{right:36px}}
@media(prefers-reduced-motion:reduce){#vk-ob .ob-body.in-r,#vk-ob .ob-body.in-l,#vk-ob .ob-pip,#vk-ob .ob-bar i{animation:none}}
/* 03.12: плашка «2000 самых частых слов» пока скрыта; у кнопки «Начать» первого экрана нет рамки фокуса при открытии */#app .vk-top{display:none!important}#vk-ob .ob-next:focus:not(:focus-visible){outline:none}
/* 03.12: «Слушать в дороге» пока скрыто */#app a.item[href="#vk-w-radio"]{display:none!important}
/* 03.12: уроки уровня змейкой: блоки по очереди слева направо и справа налево, дорожка за кружками и переход между блоками; на закрытых уроках номер вместо замка */
#app .aerr-ru{margin:-4px 0 10px;text-align:center;font-size:15px;color:#8a8170}
/* 05.12 аудит: зона нажатия у маленьких кнопок, перенос длинных слов */
#app .vk-say.sm{position:relative}#app .vk-say.sm::after,#app .vk-inf::after{content:"";position:absolute;inset:-6px}#app .vk-rdw,#app .vk-gs{overflow-wrap:anywhere}#app .vk-say.sm{min-width:36px;height:36px}#app .vk-inf{min-width:36px;min-height:36px}#app .pbtn,#app .vk-t{min-height:36px}#app .gtile{overflow-wrap:break-word}@media(max-width:340px){#app .vk-road .vk-mc.vk-mc{width:42px;height:38px;box-shadow:0 5px 0 var(--d)}#app .ttl{font-size:.92em}}body:has(#vkret) #app::after{content:"";display:block;height:64px}
/* 04.12: игра «Неправильные глаголы» */
#app .vb-intro{display:flex;gap:14px;align-items:center;background:var(--panel);border-radius:20px;box-shadow:inset 0 0 0 2px var(--line);padding:14px 16px}#app .vb-intro img{width:76px;height:76px;flex:none}#app .vb-intro p{margin:0 0 6px;line-height:1.4}#app .vb-intro p:last-child{margin:0;font-size:14px}
#app .vb-lvs{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin:14px 0 12px}#app .vb-lv{border:0;border-radius:999px;padding:8px 4px;font:inherit;font-weight:750;font-size:14px;white-space:nowrap;background:var(--panel);box-shadow:inset 0 0 0 2px var(--line);color:inherit;cursor:pointer}#app .vb-lv span{color:var(--muted);font-weight:600;margin-left:2px}#app .vb-lv.on{background:var(--text);color:var(--panel);box-shadow:none}#app .vb-lv.on span{color:inherit;opacity:.7}
#app .vb-stat{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}#app .vb-stat div{background:var(--panel);border-radius:16px;box-shadow:inset 0 0 0 2px var(--line);padding:10px 12px;display:flex;flex-direction:column}#app .vb-stat b{font-size:24px;font-variant-numeric:tabular-nums}#app .vb-stat span{font-size:13px;color:var(--muted);line-height:1.25}
#app .vb-btns{margin-top:14px;display:flex;flex-direction:column;gap:10px}#app .vb-btns .btn{width:100%;justify-content:center}#app .vb-step+.vb-step{margin-top:4px}#app .vb-step .gp{margin-bottom:8px}#app .vb-o{grid-template-columns:1fr;gap:8px}#app .vb-o .opt{font-size:17px;text-align:left;padding-left:56px;min-height:48px}@media (min-width:640px){#app .vb-o{grid-template-columns:1fr 1fr}}
#app .vb-tab{display:flex;flex-direction:column;gap:6px;margin-bottom:8px}#app .vb-r{display:flex;flex-direction:column;gap:2px;text-align:left;border:0;border-radius:14px;padding:10px 14px 10px 30px;background:var(--panel);box-shadow:inset 0 0 0 2px var(--line);font:inherit;color:inherit;cursor:pointer;position:relative}#app .vb-r::before{content:"";position:absolute;left:12px;top:17px;width:8px;height:8px;border-radius:50%;background:var(--line)}#app .vb-r.ok::before{background:var(--ok)}#app .vb-r .f{font-size:16px}#app .vb-r .r{font-size:13px;color:var(--muted)}
/* длинный текст на карточке: картинка уменьшается, а не наезжает на слова */
#app .fc-card .fc-face>.vk-wim{flex:0 1 auto;min-height:56px;display:flex;justify-content:center;overflow:hidden}#app .fc-card .fc-face>.vk-wim img{height:100%;width:auto;max-width:100%;object-fit:contain}
#app .vk-road{position:relative;margin-top:22px}
#app .vk-rd{position:absolute;left:0;top:0;overflow:visible;pointer-events:none;z-index:0}
#app .vk-rd path{fill:none;stroke-linecap:round;stroke-linejoin:round}
#app .vk-rd .b{stroke:#e8e1d1;stroke-width:22}
#app .vk-rd .p{stroke:var(--c);stroke-width:22;opacity:.55}
#app .vk-rd .m{stroke:#fffdf8;stroke-width:2.5;stroke-dasharray:2 10}
#app details.vk-isl{position:relative;z-index:auto;margin:0!important;padding:0!important;border-radius:0;background:none!important;box-shadow:none!important}
#app details.vk-isl+details.vk-isl{margin-top:12px!important}
#app .vk-isl.rev .dots{flex-direction:row-reverse}
#app .vk-isl .dots{position:relative;margin-top:10px;padding:24px 30px 30px}#app .vk-road .dots>*{position:relative}
#app .vk-isl .h,#app .vk-isl .tp,#app .vk-isl .cn,#app .vk-isl .tg{margin-left:62px;margin-right:62px}#app .vk-isl>.list{margin-left:40px;margin-right:40px}
#app .vk-isl .h b{font-size:16px}
#app .vk-isl .cn{margin-top:10px}#app .vk-road .vk-isl .tg{margin-top:6px}
#app .vk-road .vk-isl.dim>summary,#app .vk-road .vk-isl.dim .vk-mc,#app .vk-road .vk-mch.off{opacity:1}
#app .vk-road .vk-mch.off{filter:grayscale(.5)}
#app .vk-road .vk-mc{width:52px;height:48px;box-shadow:0 6px 0 var(--d)}
#app .vk-road .vk-mc.op{box-shadow:inset 0 0 0 3px var(--c),0 6px 0 var(--d)}
#app .vk-road .vk-mc.cur{width:60px;height:55px;outline:none}#app .vk-road .vk-mc.cur::after{content:"";position:absolute;inset:-7px -7px -14px;border:3px solid #ffd25a;border-radius:50%;pointer-events:none}#app .vk-road .vk-mc.cur:active::after{inset:-10px -7px -11px}
#app .vk-road .vk-mc b{font-size:20px}#app .vk-road .vk-mc svg{width:25px;height:25px}
#app .vk-road .dots>.vk-mch{position:absolute;right:-12px;z-index:2;width:56px;height:52px;border-radius:16px}
#app .vk-road .rev .dots>.vk-mch{right:auto;left:-12px}
#app .vk-road .vk-mch img{width:40px;height:40px}
#app .vk-road .vk-isl>.list{display:none!important}#app .vk-road details.vk-isl:last-of-type{padding-bottom:64px!important}
#app .vk-road .vk-isl .tg{-webkit-user-select:none;user-select:none}#app .vk-road .vk-isl .tg::after{content:" ›"!important}
#vk-ls{position:fixed;inset:0;z-index:1000;display:flex;align-items:flex-end;justify-content:center}
#vk-ls .bd{position:absolute;inset:0;background:rgba(28,26,22,.42);animation:vklsf .2s ease-out}
#vk-ls .pn{position:relative;width:min(560px,100%);max-height:82vh;overflow:auto;overscroll-behavior:contain;padding:8px 16px calc(18px + env(safe-area-inset-bottom));border-radius:24px 24px 0 0;background:#f8f5ee;animation:vklsu .24s cubic-bezier(.2,.8,.2,1)}
#vk-ls .hd{position:sticky;top:0;z-index:1;display:flex;align-items:center;justify-content:space-between;padding:10px 0 12px;background:#f8f5ee}
#vk-ls .hd b{font-size:18px;font-weight:900}
#vk-ls .x{display:grid;place-items:center;width:40px;height:40px;border:0;border-radius:12px;background:#ece7dc;color:#1e1e1e;cursor:pointer}#vk-ls .x svg{width:20px;height:20px}
#vk-ls.out .pn{transform:translateY(100%);transition:transform .18s ease-in}#vk-ls.out .bd{opacity:0;transition:opacity .18s}
body.vk-ls-on{overflow:hidden}
@keyframes vklsu{from{transform:translateY(100%)}}@keyframes vklsf{from{opacity:0}}
@media(prefers-reduced-motion:reduce){#vk-ls .pn,#vk-ls .bd{animation:none}}
@media(min-width:560px){#app .vk-road .dots{padding-left:60px;padding-right:60px}}
/* 22.12: одна главная кнопка на весь сайт, жёлтая. Зелёная остаётся там, где она значит «верно» */
a.btn.go,.btn.small.go,.btn.go.vk-intgo{background:var(--gold);color:var(--on-gold);box-shadow:0 4px 0 var(--gold-edge)}.btn.small.go{box-shadow:0 3px 0 var(--gold-edge)}a.btn.go:active,.btn.small.go:active,.btn.go.vk-intgo:active{box-shadow:none}
.vk-gmb .go{background:var(--gold);color:var(--on-gold);box-shadow:0 3px 0 var(--gold-edge);min-height:44px;padding:9px 16px;font-size:15px}
.vk-ibtn{background:var(--gold);color:var(--on-gold)!important;box-shadow:0 4px 0 var(--gold-edge)}.vk-ibtn:active{box-shadow:0 1px 0 var(--gold-edge)}
/* 22.12: заголовки следующих блоков на карте читаются так же, как у текущего */
#app .vk-road .vk-isl.dim>summary>:not(.dots){opacity:1}
/* 22.12: план на сегодня */
#app .vk-pl{margin-top:12px;padding-top:12px;border-top:2px solid #f1eee6}
.vk-plh{display:flex;align-items:baseline;justify-content:space-between;gap:12px}.vk-plh b{font-size:18px;font-weight:900}.vk-plh span{font-size:14px;font-weight:700;color:var(--muted);font-variant-numeric:tabular-nums}
.vk-pl ol{list-style:none;margin:6px 0 12px;padding:0}
.vk-pl li a{display:flex;align-items:center;gap:12px;min-height:60px;padding:6px 0;color:inherit;text-decoration:none}
.vk-pl li img{flex:none;width:44px;height:44px;object-fit:contain}
.vk-pl li .grow{min-width:0}.vk-pl li b{display:block;font-size:16px;font-weight:800;line-height:1.25;overflow-wrap:anywhere}
.vk-pl li i{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:1;overflow:hidden;margin-top:1px;font-style:normal;font-size:14px;color:var(--muted)}
.vk-pl li .c{flex:none;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;box-sizing:border-box;border:2.5px solid color-mix(in srgb,currentColor 26%,transparent)}
.vk-pl li .c svg{width:18px;height:18px}
.vk-pl li.cur .c{border-color:var(--gold-edge)}
.vk-pl li.ok .c{background:var(--ok);border-color:transparent;background-clip:border-box;color:#fff}.vk-pl li.ok b{color:var(--muted)}
.vk-pl>.btn{display:flex;justify-content:center;width:100%;box-sizing:border-box}
.vk-pl.wait li{height:44px;margin:16px 0;border-radius:12px;background:#f1eee6}
.vk-plall{display:flex;align-items:center;gap:14px;padding:4px 0 14px}.vk-plall img{flex:none;width:72px;height:72px;object-fit:contain}
.vk-plall b{display:block;font-size:19px;font-weight:900;line-height:1.2}.vk-plall span{display:block;margin-top:4px;font-size:15px;color:var(--muted)}
.vk-pl.all .btn{flex:1 1 130px;justify-content:center;white-space:nowrap}
.vk-plb{display:flex;align-items:center;gap:6px;margin:0 0 12px;padding:10px 14px;border-radius:14px;background:var(--panel);box-shadow:inset 0 0 0 2px var(--line)}
.vk-plb b{flex:1;font-size:15px;font-weight:800;line-height:1.25}
.vk-plb i{flex:none;width:28px;height:8px;border-radius:4px;background:#e2dccc}.vk-plb i.on{background:var(--gold)}
.vk-plb.ok{display:flex;flex-wrap:wrap;align-items:center;gap:10px 12px}.vk-plb.ok img{width:44px;height:44px;object-fit:contain}.vk-plb.ok b{flex:1;font-size:17px}.vk-plb.ok .btn{flex:1 1 100%;justify-content:center}
#app #result>.vk-pln{display:flex;justify-content:center;margin-top:14px}
#app .vk-day .stats,#app .vk-day .vk-p2c{width:100%;box-sizing:border-box;margin-top:4px}#app .vk-day .vk-p2c .dd{max-width:52px;width:100%;margin:0 auto;box-sizing:border-box}
/* 22.12: поиск на главной под приветствием */
#app>.vk-hsr{margin:12px 0}#app>.vk-hsr+#res:not(:empty){margin:0 0 14px}
/* 22.12: всё, что нажимают пальцем, не ниже 40 px */
.vk-vbar a{display:inline-flex;align-items:center;min-height:40px;font-size:14px}
.vk-lesson a.chip,.vk-asg .chip{min-height:40px;padding:8px 14px;font-size:14px}
.vk-asg .chip{cursor:pointer}
#app .tabs button,#app .tabs a{min-height:40px;display:inline-flex;align-items:center;justify-content:center}
#app .vk-t,#app .pbtn{min-height:40px}
#app .vk-goal [data-goaln]{min-height:40px;min-width:48px}
.vk-i7 .sgs{flex-wrap:wrap;row-gap:0}.vk-i7 .sg{flex:1 0 11%;min-width:36px;height:40px}
#app .vk-road .vk-mc.lk,#app .vk-road .vk-mc.na{background:#fff;box-shadow:inset 0 0 0 2px #e4dccb,0 6px 0 #d9d0bd}
#app .vk-road .vk-mc.lk b,#app .vk-road .vk-mc.na b{color:#736b5c}
#app .vk-mc.lk b{color:#736b5c}
/* 03.12: кнопка времени в конспекте не липнет к тексту и краю */
#app .vk-notes section>.row{gap:14px!important;margin-bottom:10px}#app .vk-notes section>.row .vk-t{margin:0 4px 0 0}
.vk-cont .t{font-weight:780}
#app .vk-int{display:flex;flex-direction:column;align-items:center;gap:10px;background:var(--panel);border-radius:24px;box-shadow:inset 0 0 0 2px var(--line),0 4px 0 var(--line);padding:18px 16px 16px;text-align:center;animation:fcIn .22s ease-out}
#app .vk-int{position:relative}
#app .vk-inth{display:flex;flex-direction:column;align-items:center;gap:8px;width:100%}
#app .vk-int .vk-intk{display:inline-flex;align-items:center;gap:6px;padding:6px 14px 6px 12px;border-radius:999px;background:#fff1c2;color:#7a5a07;font-size:14px;font-weight:800;line-height:1.2;box-shadow:inset 0 0 0 1.5px #f2d77a}
#app .vk-int .vk-intk .vk-gi{width:15px;height:15px;color:#e0a100}
#app .vk-inth .vk-mn{margin:0}
#app .vk-inth .vk-mn:has(.vk-mna){position:absolute;top:10px;right:10px;width:auto}
#app .vk-inth .vk-mna{width:40px;height:40px;padding:0;justify-content:center;border-radius:12px;color:#b58a1c;background:#f6f2e8}
#app .vk-inth .vk-mna:hover{background:#efe8d6;color:#8a6510}
#app .vk-inth .vk-mna svg{width:20px;height:20px}
#app .vk-inth .vk-mna span{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
#app .vk-int .vk-wim{width:min(150px,44%)}#app .vk-int .vk-wim img{max-height:150px}
#app .vk-int .fc-r{font-size:22px;font-weight:800}
#app .vk-int .vk-fex{width:100%}
#app .vk-int .vk-intgo{margin-top:6px;width:100%}
#app .vk-int .vk-ints{font-size:13px;color:var(--muted)}
#app .vk-prg.vk-prre{animation:vkprre .35s ease-out}@keyframes vkprre{from{opacity:0;transform:scale(.97)}to{opacity:1;transform:none}}@media(prefers-reduced-motion:reduce){#app .vk-prg.vk-prre{animation:none}}
/* 03.12 баннер курса на телефоне: Пип с телевизором по центру и целиком, текст ниже картинки; «Что это значит?» над картинкой в потоке */
.vk-bn picture{display:contents}
@media(max-width:640px){#app .vk-bn:not(.vk-grb) img{height:auto;aspect-ratio:710/499;object-fit:cover;object-position:50% 50%;background:none;margin:0 -18px 16px;-webkit-mask-image:linear-gradient(180deg,#000 90%,transparent);mask-image:linear-gradient(180deg,#000 90%,transparent)}}
#app .fc-card .fc-face:has(>.vk-ask){justify-content:safe center}
#app .fc-card .fc-face>.vk-ask{position:static;order:-1;margin:0 0 2px}
#app .fc-card:not(.mc) .fc-f:has(.vk-ask){padding-top:20px}#app .fc-card .vk-rep + .fc-in .fc-f:has(.vk-ask){padding-top:40px}
#app .vk-mns{background:#f6f2e8;color:#5a5346;font-weight:650}#app .vk-mns svg{color:#b58a1c}
/* ---------- 03.12 unslop: без капса с разрядкой, без вечной анимации, без свечения и цветных градиентов на плашках ---------- */
.vk-gi{width:1em;height:1em;flex:none;vertical-align:-.14em}.btn .vk-gi,.vk-t .vk-gi,.vk-gic .vk-gi{margin-right:4px}.vk-gic{display:inline-flex;align-items:center;gap:2px}.vk-gic .vk-gi{margin-right:0}
.vk-tdot .vk-gi{width:15px;height:15px;vertical-align:0}.vk-stars .vk-gi{width:15px;height:15px;margin-right:1px}.vk-wsx .vk-gi{width:18px;height:18px}
.sec-title,#app .sec-title{text-transform:none;letter-spacing:0;font-size:16px;font-weight:800;color:var(--text)}
#app .vk-gapc .vk-ask,#app .fc-card .vk-ask{text-transform:none;letter-spacing:0;font-size:15px;font-weight:750}
#app .vk-dmh{text-transform:none;letter-spacing:0;font-size:14px;font-weight:800}
.vk-gck{text-transform:none;letter-spacing:0;font-size:13px}
.vk-cn span,.lvl:not(.wide) .tiny span{text-transform:none;letter-spacing:0;font-size:12px;font-weight:700}
.vk-cnt .k{text-transform:none;letter-spacing:0;font-size:14px}
.vk-bn .k,#app .vk-bn .k,#app .vk-bn:not(.vk-grb) .k{text-transform:none;letter-spacing:0;font-size:14px;font-weight:750}
.vk-num small{text-transform:none;letter-spacing:0;font-family:inherit;font-size:12px;font-weight:750}
.vp-nxl{text-transform:none;letter-spacing:0;font-size:13px}
.hero img,.vk-hdt>img{animation:none}
#app .item.vk-blk.done{background:#1a8a4a;box-shadow:0 4px 0 #0c4c29}
.vk-ne{background:#1c1b19}
#app .vk-hd{background:#ffd447}
#app .vk-wcb{background:#bdeed5}
#app .item.vk-wfeat{background:#b3caff}
#app .vk-gx{background:#e6eefd}
.bar>i{background:#ffc21a}
.vk-dl{background:color-mix(in srgb,var(--c) 82%,#fff)}
.xtile[style*="--c"],.lvl[href^="#lv-"]:not(.wide){background:color-mix(in srgb,var(--c) 82%,#fff)!important}
/* 10.12 полировка: фокус там, где его сбрасывали; зона нажатия не меньше 36 px без смены вида; длинные немецкие слова; контраст номеров уроков и подписей меню */
.vp-seek:focus-visible{outline:3px solid var(--blue);outline-offset:2px;border-radius:6px}
#app .vk-road .vk-mc.cur:focus-visible{outline:2.5px solid #2f6fdf;outline-offset:3px}
#app .vk-mc.op b{color:var(--d)}
.vk-nav a{color:#6f6f69}
#app .vk-exsay,#app .vk-gsel button,.vk-gsel button,#app .vk-rds button,#app .vk-prskip{position:relative}
#app .vk-exsay::after{content:"";position:absolute;inset:-4px}#app .vk-gsel button::after,.vk-gsel button::after,#app .vk-rds button::after,#app .vk-prskip::after{content:"";position:absolute;inset:-2px 0}
#app .vb-lv{min-height:36px}
#app .vk-tile,#app .vk-gopts .opt,#app .vk-mco .opt,#app .vk-h,#app .vk-ex b,#app .vk-tbl td,#app .vk-gap,#app .vk-ru,#app .vk-tqb,#app .vk-tqp,#app .vk-rs,#app .vb-r .f,#app .vk-gcn,#app .vk-gbad b,#app .vk-hard span{overflow-wrap:anywhere}
#app .vk-tbl{max-width:100%}
@media(max-width:360px){.vp-nx img{width:72px}.vp-nx .grow{min-width:0}.vp-nxgo{min-width:0}}
/* 22.12: единый вид. Белая карточка = без рамки, снизу кромка 3px, радиус 20. Цветная подложка = без рамки и кромки.
   Заголовок раздела обычными буквами, счётчик на плитке светлый */
#app .vk-sec{margin:36px 2px 14px}#app .vk-sec h2{text-transform:none;font-size:24px;font-weight:850;letter-spacing:-.02em;line-height:1.15;text-wrap:balance}#app .vk-sec p{margin-top:4px;font-size:15px;line-height:1.4;text-wrap:pretty}
#app .sec-title{margin:30px 2px 12px;font-size:19px;font-weight:850;letter-spacing:-.01em;line-height:1.2;text-transform:none;color:var(--text)}
#app .card,#app .item,#app .start,#app .hero,#app .vk-sum,#app .vk-isl,#app .vk-cnt,#app .vk-p2x,#app .vk-p2s,#app .vk-p2c,#app .vk-p2a>div,#app .vk-prgb,#app .stats>div{border-radius:20px}
#app .card,#app .start,#app .hero,#app .vk-sum,#app .vk-p2x,#app .vk-p2s,#app .vk-p2c,#app .vk-p2a>div,#app .vk-prgb,#app .stats>div,#app .vk-plb{box-shadow:0 3px 0 var(--line)}
/* кнопка занятия в нижнем меню: слово под ней и кольцо шагов вместо чёрной цифры */
.vk-nav .vk-nbd{display:none}.vk-nav a.vk-nf{min-width:84px;gap:18px;padding:2px 0 0}
.vk-nav .vk-nfb,.vk-nav .vk-nf:active .vk-nfb{background:none;box-shadow:none;isolation:isolate}
@media(max-width:640px){.vk-nav .vk-nfb{margin-top:-34px}body.vk-hasnav #app{padding-bottom:calc(120px + env(safe-area-inset-bottom,0px))}body.vk-hasnav .vk-ret,body.vk-hasnav .vk-toast{bottom:calc(116px + env(safe-area-inset-bottom,0px))}}
.vk-nrg{position:absolute;left:-11px;top:-9px;z-index:-1;width:76px;height:76px;pointer-events:none}.vk-nrg .bk{fill:var(--panel)}.vk-nrg .sg{fill:none;stroke:#ddd5c3;stroke-width:4;stroke-linecap:round}.vk-nrg .sg.on{stroke:var(--ok)}
html[data-theme=dark] .vk-nrg .sg:not(.on){stroke:#5a5347}
.vk-nav .vk-nfl{position:relative;font-size:13px;font-weight:850;line-height:1;color:var(--text)}
html[data-theme=dark] #app div.vk-goal,html[data-theme=dark] #app p.vk-goal{background:#2b2118}
#app .vk-gst>*{box-shadow:0 3px 0 var(--ge)}
/* на белой карточке второстепенная кнопка и плитка с числом светло-бежевые, иначе видна только кромка */
#app .vk-day .stats>div,#app .vk-day .vk-p2c{background:var(--panel-2);box-shadow:none}#app .vk-day .vk-p2c .dd:not(.on){background:var(--panel)}
#app :is(.start,.vk-hcard,.card) .btn:not(.primary,.go,.danger,.fc-no,.fc-ok){background:var(--panel-2)}
#app .vk-mode{border-radius:20px;box-shadow:0 4px 0 var(--line)}#app .vk-prgb:active,#app .vk-p2x:active{transform:translateY(3px);box-shadow:none}
#app .vk-prgb{transition:transform .08s}
#app div.vk-goal,#app p.vk-goal{box-shadow:none}
#app .hero .say{padding:0;background:none;box-shadow:none;color:var(--muted)}#app .hero .say::before,#app .hero .say::after{display:none}
#app .lvl:not(.wide) .tiny,#app .xtile .vk-cn{background:rgba(255,255,255,.62)}
#app .lvl:not(.wide) .tiny b,#app .xtile .vk-cn b{color:#1c1b19}#app .lvl:not(.wide) .tiny span,#app .xtile .vk-cn span{color:rgba(28,27,25,.8);font-size:12px!important;letter-spacing:0;text-transform:none}
@media(min-width:360px) and (max-width:640px){#app .vk-prg:has(>.vk-prgb){grid-template-columns:1fr 1fr}#app .vk-prgb{flex-direction:column;align-items:flex-start;gap:6px;padding:12px 14px}}
/* 22.12: карточка с вводом. «Знаю» нет, пока слово не написано */
#app .fc.typ:not(.rev) .fc-ok{display:none}#app .fc.typ:not(.rev) .fc-ctl{display:flex;gap:10px}#app .fc.typ:not(.rev) .fc-undo{order:1;flex:none}#app .fc.typ:not(.rev) .fc-no{order:2;flex:1 1 auto}
.vk-typ.no{animation:shake .36s}
/* 22.12: дневная цель. Огонь разгорается снизу вверх с каждым верным ответом */
#app .vk-fl{gap:7px;padding:5px 13px 5px 8px;border-radius:16px;background:var(--panel);box-shadow:0 3px 0 var(--line);color:var(--text);font-size:18px;font-weight:900;line-height:1}
#app .vk-fl .fm{position:relative;display:block;width:34px;height:36px;transform-origin:50% 92%}
#app .vk-fl .fm img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;filter:none;opacity:1}
#app .vk-fl .fm .g{filter:grayscale(1) brightness(1.35);opacity:.38}
#app .vk-fl .fm .u{clip-path:inset(calc(96% - var(--p)*.92) 0 0 0)}
#app .vk-fl small{font-size:13px;font-weight:800;color:var(--muted)}
#app .vk-fl.on .fm{width:44px;height:44px;margin:-5px 0 -5px -4px}#app .vk-fl.on{background:#ffdf8a;box-shadow:0 3px 0 #dca92f;color:#5c2c05}#app .vk-fl.on small{color:#7a4209}
@media(prefers-reduced-motion:no-preference){
#app .vk-fl .fm{animation:flsway 1.7s ease-in-out infinite}@keyframes flsway{0%,100%{transform:scale(1) rotate(0)}30%{transform:scale(.97,1.05) rotate(-2deg)}65%{transform:scale(1.03,.97) rotate(2deg)}}
#app .vk-fl.up .u{animation:flfill .6s cubic-bezier(.16,.84,.3,1)}@keyframes flfill{from{clip-path:inset(calc(96% - var(--p0)*.92) 0 0 0)}}
#app .vk-fl.up{animation:flpop .46s cubic-bezier(.34,1.56,.64,1)}@keyframes flpop{0%{transform:none}40%{transform:scale(1.16)}100%{transform:none}}
}
/* 22.12: Einbürgerungstest со своей сценой, как плитки уровней */
html body #app .lvl.wide[href="#lv-de"]{position:relative;display:flex;flex-direction:column;flex-wrap:nowrap;align-items:flex-start;justify-content:center;gap:0;min-height:124px;padding:16px 38% 18px 18px;background:#ffc3a8 url(img/lvlbg_de.webp?v=1222b) 100% 50%/cover no-repeat!important;box-shadow:0 4px 0 #dd8a68}
html body #app .lvl.wide[href="#lv-de"]>img{display:none}
html body #app .lvl.wide[href="#lv-de"] .meta{position:static;max-width:none!important;flex:none}
html body #app .lvl.wide[href="#lv-de"] .code{font-size:24px;white-space:nowrap;font-weight:900;letter-spacing:-.02em;line-height:1.1;color:#1c1b19}
html body #app .lvl.wide[href="#lv-de"] .sub{margin-top:4px;font-size:15px;font-weight:700;color:#4d2a1b!important}
html body #app .lvl.wide[href="#lv-de"] .tiny{display:inline-flex;flex-direction:row;align-items:baseline;gap:5px;width:auto;margin:0;padding:7px 12px;border-radius:12px;background:rgba(255,255,255,.62);color:#4d2a1b}
html body #app .lvl.wide[href="#lv-de"] .tiny b{font-size:18px;font-weight:900;color:#1c1b19!important}html body #app .lvl.wide[href="#lv-de"] .tiny span{font-size:13px;font-weight:750;color:#4d2a1b}
html body #app .lvl.wide[href="#lv-de"] .bar{display:none}
html body #app .lvl.wide[href="#lv-de"] .meta+.meta{display:none!important}
html[data-theme=dark] body #app .lvl.wide[href="#lv-de"] :is(.code,.tiny b){color:#1c1b19!important}html[data-theme=dark] body #app .lvl.wide[href="#lv-de"] :is(.sub,.tiny,.tiny span){color:#4d2a1b!important}html[data-theme=dark] body #app .lvl.wide[href="#lv-de"] .tiny{background:rgba(255,255,255,.62)}
html[data-theme=dark] #app .vk-rd .b{stroke:color-mix(in srgb,var(--c) 30%,#24221e)}html[data-theme=dark] #app .vk-rd .m{stroke:rgba(255,255,255,.34)}html[data-theme=dark] #app .vk-isl .pg i:not(.on){background:color-mix(in srgb,var(--c) 22%,#3a3731)}
#app .vk-road .vk-isl.cu .cn{margin-bottom:12px}
/* 22.12 критик, главная: одна шкала кеглей и одно скругление карточек, вторые кнопки белые */
#app .vk-hd .vk-hcard,#app .vk-prgb,#app .vk-gmb,#app .vk-bn{border-radius:22px}#app .vk-psay .vk-hint{font-size:15px}#app .vk-wcb .vk-wcc i{font-size:12px}#app .vk-wcb .t{font-size:18px}#app .vk-wcb .s,#app .vk-wcb .s span{font-size:14px}#app .vk-prgb span{font-size:13px}#app .vk-pl .vk-rsm{margin-top:12px}
html[data-theme=dark] #app .start .bar{background:rgba(255,255,255,.16)!important}html[data-theme=dark] body #app .vk-road .vk-mc:is(.lk,.na,.op) b{color:color-mix(in srgb,var(--c) 45%,#fff)!important}
html[data-theme=dark] #app .vk-bn .pr>i{background:rgba(255,255,255,.2)!important}
@media(max-width:340px){#app .vk-pl .vk-plh b,#app .vk-pl .vk-plh span{white-space:nowrap}#app .vk-pl .vk-plh b{font-size:16px}#app .vk-pl .vk-plh span{font-size:13px}html body #app .lvl.wide[href="#lv-de"] .sub{font-size:13px}html body #app .lvl.wide[href="#lv-de"] .code{font-size:18px}html body #app .lvl.wide[href="#lv-de"]{background-position:88% 50%!important}}
#app .levels>.vk-allc{justify-self:start;width:max-content;color:var(--blue-text);display:inline-flex;align-items:center;min-height:44px;font-size:15px;font-weight:800;text-decoration:none}
@media(max-width:359px){html body #app .lvl.wide[href="#lv-de"]{padding-right:38%}html body #app .lvl.wide[href="#lv-de"] .code{font-size:18px}}
@media(min-width:900px){html body #app .lvl.wide[href="#lv-de"]{min-height:132px;padding:20px 45% 22px 24px}html body #app .lvl.wide[href="#lv-de"] .code{font-size:30px}}
/* 22.12: карта уроков. Дорога и кружки цветом уровня, у каждого отрезка свой предмет, Пип стоит на текущем уроке */
#app .vk-rd .b{stroke:color-mix(in srgb,var(--c) 26%,#f6efe0);stroke-width:26}#app .vk-rd .p{stroke-width:26;opacity:.75}#app .vk-rd .m{stroke:#fff;stroke-width:3;stroke-dasharray:3 11}
#app .vk-isl .hh{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 54px 0 58px}#app .vk-isl .hh .hx{min-width:0}
#app .vk-isl .hh .h,#app .vk-isl .hh .tp,#app .vk-isl .hh .tg{margin-left:0;margin-right:0}#app .vk-isl .hh .h b{font-size:18px;letter-spacing:-.01em}
#app .vk-isl .hh .prp{flex:none;width:78px;height:78px;object-fit:contain}
#app .vk-isl .pg{display:flex;gap:5px;margin-top:8px}#app .vk-isl .pg i{width:18px;height:7px;border-radius:4px;background:color-mix(in srgb,var(--c) 24%,#f1eadb)}#app .vk-isl .pg i.on{background:var(--c)}
#app .vk-road .vk-mc.lk,#app .vk-road .vk-mc.na,#app .vk-road .vk-mc.op{background:#fff;box-shadow:inset 0 0 0 3px color-mix(in srgb,var(--c) 52%,#fff),0 6px 0 color-mix(in srgb,var(--c) 62%,#e9e0cf)}
#app .vk-road .vk-mc.lk b,#app .vk-road .vk-mc.na b,#app .vk-road .vk-mc.op b{color:color-mix(in srgb,var(--d) 84%,#000)}
#app .vk-road .vk-mc:active{transform:translateY(4px)}
#app .vk-road .dots>.vk-mch{background:radial-gradient(120% 160% at 30% 10%,#ffe27a 0,#ffce00 60%);box-shadow:inset 0 0 0 3px #fff3bf,0 6px 0 #d1a400}#app .vk-road .dots>.vk-mch.off{filter:none;opacity:1}
#app .vk-road .dots>.vk-mch.ok{background:linear-gradient(110deg,#4cc67d,#1f9a52);box-shadow:inset 0 0 0 3px #c8f0d6,0 6px 0 #12693a}
#app .vk-road .vk-isl.cu .dots{padding-top:74px}#app .vk-road .vk-mc.cur{z-index:1}
#app .vk-road .vk-mc.cur::before{content:"";position:absolute;left:50%;bottom:calc(100% - 13px);width:72px;height:72px;margin-left:-36px;background:url(img/pip_happy.webp) 50% 100%/contain no-repeat;pointer-events:none;transform-origin:50% 100%}
@media(prefers-reduced-motion:no-preference){#app .vk-road .vk-mc.cur::before{animation:rdpip 2.6s ease-in-out infinite}@keyframes rdpip{0%,64%,100%{transform:none}70%{transform:scale(1.07,.9)}80%{transform:translateY(-13px) scale(.96,1.05)}90%{transform:scale(1.05,.94)}}}
@media(min-width:560px){#app .vk-isl .hh{margin:0 96px}#app .vk-isl .hh .prp{width:104px;height:104px}}
@media(max-width:359px){#app .vk-isl .hh{margin:0 40px 0 44px;gap:8px}#app .vk-isl .hh .prp{width:62px;height:62px}}
/* 22.12: последнее незаконченное занятие над шагами плана */
#app .vk-rsm{display:flex;align-items:center;gap:12px;margin:2px 0 10px;padding:12px;border-radius:16px;background:var(--panel-2);color:var(--text);text-decoration:none}
#app .vk-rsm img{flex:none;width:44px;height:44px;object-fit:contain}
#app .vk-rsm .grow{min-width:0}#app .vk-rsm i{display:block;font-style:normal;font-size:13px;font-weight:750;color:var(--muted);line-height:1.25}
#app .vk-rsm b{display:block;margin:2px 0 1px;font-size:16px;font-weight:850;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#app .vk-rsm em{display:block;font-style:normal;font-size:14px;font-weight:700;line-height:1.25}
#app .vk-rsm svg{flex:none;width:20px;height:20px;color:var(--muted)}
`;
  const st = document.createElement('style'); st.id = 'vk-css'; st.textContent = css; (document.body || document.head).append(st);
  addEventListener('DOMContentLoaded', () => { if (document.body && st.parentNode !== document.body) document.body.append(st) });

  /* ---------- Профиль: ник + пароль, прогресс в базе Supabase (02.12) ----------
     Ник уникален (латиница), пароль хранится в базе только хешем. Вместо кода переноса: вошёл с паролем на любом устройстве — прогресс подтянулся.
     База: course/db/accounts.sql (функции nick_register / nick_login / nick_load / nick_save / nick_delete). В артефакте claude.ai не включается. */
  const ACC = { url: 'https://cyyrzmlcfzrdjjheaydq.supabase.co/rest/v1/rpc/', key: 'sb_publishable_WyMYyrBmdkQDvUz-NLmvHg_np1k3d8p', on: /github\.io$|^localhost$|^127\./.test(location.hostname), claim: '', t: 0, busy: false, again: false };
  const accTokK = n => 'dv_tok:' + nkey(n);
  const accTok = n => { try { return n ? LS.get(accTokK(n)) || '' : '' } catch (e) { return '' } };
  const accRpc = (fn, body, keep) => fetch(ACC.url + fn, { method: 'POST', keepalive: !!keep, headers: { apikey: ACC.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(r => r.ok ? r.json() : { error: 'net' }).catch(() => ({ error: 'net' }));
  /* ключи localStorage одного ника: dvp:<k>, dvd:<k>, dvlast:<k>, vkart:<k>, vklast:<k>, vkwclv:<k>, dvw:<k>:<id> */
  const accKeyRe = k => new RegExp('^([a-z_]+):' + k.replace(/[~.*+?^${}()|[\]\\]/g, '\\$&') + '(:.*)?$');
  function accCollect(n) { const k = nkey(n), re = accKeyRe(k), o = {}; for (const key of Object.keys(localStorage)) { const m = key.match(re); if (m && m[1] !== 'dv_tok') o[m[1] + (m[2] || '')] = localStorage.getItem(key) } return o }
  function accRename(from, to) { const a = nkey(from), b = nkey(to); if (a === b) return; for (const [name, v] of Object.entries(accCollect(from))) { const i = name.indexOf(':'); const key = i < 0 ? name + ':' + b : name.slice(0, i) + ':' + b + name.slice(i); if (localStorage.getItem(key) == null) localStorage.setItem(key, v) } }
  const pj = s => { try { return JSON.parse(s) || {} } catch (e) { return {} } };
  function accMerge(n, srv) { /* серверные данные + локальные: упражнения и слова — по времени, остальное — локальное, если есть */
    if (!srv || typeof srv !== 'object') return 0; const k = nkey(n); let ch = 0;
    for (const [name, sv] of Object.entries(srv)) {
      if (typeof sv !== 'string') continue; const i = name.indexOf(':'); const key = i < 0 ? name + ':' + k : name.slice(0, i) + ':' + k + name.slice(i);
      const lv = localStorage.getItem(key);
      if (lv == null) { localStorage.setItem(key, sv); ch++; continue }
      if (name === 'vkopn') { let A = [], B = []; try { A = JSON.parse(lv || '[]'); B = JSON.parse(sv || '[]') } catch (e) { } const u = [...new Set(A.concat(B))]; if (u.length > A.length) { localStorage.setItem(key, JSON.stringify(u)); ch++ } continue }
      if (name === 'vkrs') { if ((pj(sv).ts || 0) > (pj(lv).ts || 0)) { localStorage.setItem(key, sv); ch++ } continue }
      if (name === 'dvp' || name === 'dvd') { const a = pj(lv), b = pj(sv); let c = 0; for (const [id, v] of Object.entries(b)) { if (!v || typeof v !== 'object') continue; const cur = a[id]; if (!cur || (v.ts || 0) > (cur.ts || 0)) { a[id] = v; c++ } } if (c) { localStorage.setItem(key, JSON.stringify(a)); ch += c } }
    }
    return ch;
  }
  async function accPull(n) { const t = accTok(n); if (!t) return -1; const r = await accRpc('nick_load', { p_nick: n, p_token: t }); if (r.error === 'auth') { LS.del(accTokK(n)); return -1 } if (r.error) { ACC.bad = n; return 0 } if (ACC.bad === n) ACC.bad = '';
    const ch = accMerge(n, r.data && r.data.keys); if (n === NICK) { P = store.get(); W = wstore.get() } return ch }
  async function accPush(keep) { if (!ACC.on || !NICK) return; const t = accTok(NICK); if (!t) return;
    /* 05.12: сервер ещё не прочитан (не было связи): сначала читаем и сливаем, иначе пустой профиль затрёт сохранённый */
    if (ACC.bad === NICK) { if (keep) return; const n0 = NICK; await accPull(n0); if (NICK !== n0) return; if (ACC.bad === n0) { clearTimeout(ACC.t); ACC.t = setTimeout(accPush, 20000); return } }
    if (ACC.busy) { ACC.again = true; return } ACC.busy = true;
    try { const body = { p_nick: NICK, p_token: t, p_data: { v: 1, at: Date.now(), keys: accCollect(NICK) } }; if (keep && new Blob([JSON.stringify(body)]).size > 60000) keep = false;
      const r = await accRpc('nick_save', body, keep); if (r.error === 'auth') LS.del(accTokK(NICK)); else if (r.error && !keep) { clearTimeout(ACC.t); ACC.t = setTimeout(accPush, 20000) } } finally { ACC.busy = false; if (ACC.again) { ACC.again = false; accSoon() } } }
  const accSoon = () => { clearTimeout(ACC.t); ACC.t = setTimeout(accPush, 2500) };
  const ERRS = { taken: 'Этот ник уже занят. Придумай другой или войди, если он твой.', no_nick: 'Такого ника нет. Нажми «Создать профиль».', wrong: 'Неверный пароль.', locked: 'Слишком много попыток. Подожди 10 минут.', bad_nick: 'Ник только латиницей: от 2 до 20 символов, буквы a–z, цифры, _ или -', bad_pass: 'Пароль: от 4 символов.', net: 'Нет связи с сервером. Проверь интернет и попробуй ещё раз.' };
  async function accEnter(n, pass, create) {
    if (!/^[A-Za-z0-9_-]{2,20}$/.test(n)) return { msg: ERRS.bad_nick };
    if ((pass || '').length < 4) return { msg: ERRS.bad_pass };
    const r = await accRpc(create ? 'nick_register' : 'nick_login', { p_nick: n, p_pass: pass }); if (r.error || !r.token) return { msg: ERRS[r.error] || ERRS.net };
    n = r.nick || n;
    if (create && ACC.claim) accRename(ACC.claim, n);   /* прогресс с этого устройства переезжает к новому нику */
    LS.set(accTokK(n), r.token); ACC.claim = '';
    const s = await ACC.signIn0(n); if (s && s.ok === false) return { msg: s.msg || ERRS.net };
    await accPull(n); P = store.get(); W = wstore.get(); accPush(); logE('login', { create: create ? 1 : 0 }); return { ok: true };
  }
  function accViewNick() {
    const L = nicks(), cl = ACC.claim;
    $('#app').innerHTML = `<div class="hero"><img src="img/pip_normal.webp" alt="Пип"><div class="grow"><h1>Привет, я Пип</h1><div class="say" style="margin-top:8px">${cl ? (/^[A-Za-z0-9_-]{2,20}$/.test(cl) ? `Теперь профиль защищается паролем. Придумай пароль для «${esc(cl)}» и нажми «Создать профиль». Прогресс с этого устройства сохранится.` : `Ники теперь только латиницей. Придумай новый ник и пароль, прогресс «${esc(cl)}» с этого устройства перейдёт к нему.`) : 'Войди по нику и паролю. Новый здесь? Придумай ник и пароль и нажми «Создать профиль». Прогресс сохраняется в облаке, его видно на любом устройстве.'}</div></div></div>
  <form class="nickform" id="nf" autocomplete="on">
    <div><label class="flabel" for="nk">Ник</label><input class="field" id="nk" name="username" autocomplete="username" maxlength="20" placeholder="Латиницей, например: anna_b1" autocapitalize="off" spellcheck="false" lang="en" value="${cl && /^[A-Za-z0-9_-]{2,20}$/.test(cl) ? esc(cl) : ''}"></div>
    <div><label class="flabel" for="pw">Пароль</label><input class="field" id="pw" name="password" type="password" autocomplete="current-password" maxlength="100" placeholder="Не меньше 4 символов" enterkeyhint="go"></div>
    <div class="ferr" id="nkerr" role="status"></div>
    <div class="btns"><button class="btn primary" id="nkgo" type="submit">${cl ? 'Создать профиль' : 'Войти'}</button><button class="btn" id="nknew" type="button">${cl ? 'Войти' : 'Создать профиль'}</button></div>
  </form>
  <p class="tiny muted" style="margin:10px 4px 0">Сайт записывает, какие разделы открыты, сколько времени и ошибки, чтобы находить и чинить баги. Пароли и тексты ответов не записываются.</p>
  ${L.length ? `<div class="sec-title">Уже были здесь</div><div class="who">${L.map(n => `<button class="btn small" data-n="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}`;
    const inp = $('#nk'), pw = $('#pw'), err = $('#nkerr'), b1 = $('#nkgo'), b2 = $('#nknew'); (inp.value ? pw : inp).focus(); if (NICKMSG) { err.textContent = NICKMSG; NICKMSG = '' }
    const go = async create => { err.className = 'ferr'; err.textContent = create ? 'Создаю профиль…' : 'Вхожу…'; b1.disabled = b2.disabled = true;
      const r = await accEnter(inp.value.trim(), pw.value, create); b1.disabled = b2.disabled = false; if (!r.ok) { err.textContent = r.msg; return } err.textContent = ''; location.hash = ''; window.route() };
    $('#nf').onsubmit = e => { e.preventDefault(); go(!!cl) }; b2.onclick = () => go(!cl);
    $$('.who .btn', $('#app')).forEach(b => b.onclick = async () => { const n = b.dataset.n;
      if (accTok(n)) { const s = await ACC.signIn0(n); if (s && s.ok === false) { err.textContent = s.msg; return } await accPull(n); P = store.get(); W = wstore.get(); location.hash = ''; window.route(); setTimeout(obMaybe, 400); return }
      ACC.claim = n; accViewNick() });
  }
  /* ---------- первый запуск (03.12): как настройка iPhone. Привет → цель → уровень → слов в день → профиль → короткий тур → готово.
     Показывается только новому человеку: на устройстве нет ника, нет списка «уже были здесь» и dv_onb ≠ 1 ---------- */
  const OB = { i: 0, goal: '', lv: '', n: 10, th: '', login: false, back: 0, hi: 0 };
  const obNeed = () => !NICK && !ACC.claim && !(typeof nicks === 'function' && nicks().length) && LS.get('dv_onb') !== '1';
  const OB_HI = ['Hallo', 'Привет', 'Привіт', 'Hello', 'Cześć', 'Salut', 'Merhaba', 'Ciao'];
  const OB_GOALS = [['exam', 'Сдать экзамен', 'telc, Goethe, ÖSD'], ['work', 'Работа', 'Профессия и общение с коллегами'], ['citizen', 'Гражданство', 'Einbürgerungstest'], ['life', 'Жизнь в Германии', 'Магазин, врач, документы'], ['self', 'Для себя', 'Фильмы, поездки, интерес к языку']];
  const OB_LV = [['A0', 'С нуля'], ['A1', 'Начальный'], ['A2', 'Базовый'], ['B1', 'Средний'], ['B2', 'Выше среднего'], ['C1', 'Продвинутый']];
  const OB_N = [[5, 'Спокойно', '5 слов, около 3 минут'], [10, 'Обычно', '10 слов, около 5 минут'], [20, 'Интенсивно', '20 слов, около 10 минут']];
  /* обзор нижнего меню, по шагу на раздел */
  const OB_TOUR = [['img/ui_home.webp', 'Главная', 'План на сегодня, экзамены по уровням и слова. Отсюда удобно начинать день'], ['img/ui_games.webp', 'Игры', 'Артикли, неправильные глаголы, идиомы. Короткие раунды, когда нет сил на урок'], ['img/pip_nav.webp', 'Кнопка с Пипом', 'Главная кнопка. Одно нажатие, и ты занимаешься по плану на сегодня. Кольцо вокруг неё показывает, сколько шагов уже сделано'], ['img/ic_pipbook.webp', 'Курс', 'Видеоуроки с нуля до C1 и грамматика. После каждого урока короткий тест'], ['img/ui_news.webp', 'Новости', 'Каждую неделю свежий выпуск под твой уровень. Незнакомое слово Пип переведёт и сохранит в «Мои слова»']];
  const OB_TK = ['t0', 't1', 't2', 't3', 't4'];
  const OB_ST = ['hi', 'goal', 'lv', 'n', 'th', 'acc', ...OB_TK, 'done'];
  const OB_CHK = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const OB_BACK = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  function obOpen() { OB.i = 0; OB.login = false; OB.ex = false; document.body.classList.add('vk-ob-on'); obView(1) }
  const obKey = () => 'dvonb:' + nkey(NICK);
  function obMaybe() {
    try {
      if (!NICK || $('#vk-ob') || location.hash.slice(1) !== '' || LS.get(obKey()) === '1') return;
      /* проходил до появления отметки: профиль создан через настройку на этом устройстве */
      if (LS.get('dv_onb') === '1' && LS.get('dv_goaln') && nicks().length <= 1) { LS.set(obKey(), '1'); return }
      const lv = LS.get('vkwclv:' + nkey(NICK)) || ''; OB.lv = OB_LV.some(x => x[0] === lv) ? lv : ''; OB.n = GOAL || 10; OB.goal = '';
      OB.ex = true; OB.login = false; OB.i = OB_ST.indexOf('goal'); document.body.classList.add('vk-ob-on'); obView(1);
    } catch (e) { }
  }
  function obGo(d) {
    let i = OB.i + d;
    if (d > 0 && OB_ST[OB.i] === 'hi' && OB.login) i = OB_ST.indexOf('acc');
    if (d < 0 && OB_ST[OB.i] === 'acc' && OB.login) i = 0;
    if (OB_ST[i] === 'th' && !window.DVTHEME) i += d;   /* 22.12: шаг темы только там, где тема есть */
    if (OB.ex && d > 0 && OB_ST[i] === 'acc') { obApply(); i = OB_ST.indexOf('t0') }
    if (OB.ex && d < 0 && OB_ST[OB.i] === 'goal') return;
    OB.i = Math.max(0, Math.min(OB_ST.length - 1, i)); obView(d);
  }
  function obDone() {
    LS.set('dv_onb', '1'); clearInterval(OB.hi); document.body.classList.remove('vk-ob-on'); const ob = $('#vk-ob'); if (ob) ob.remove();
    OB.ex = false; location.hash = ''; window.route(); setTimeout(obMaybe, 400);
  }
  function obApply() {
    if (!NICK) return;
    LS.set(obKey(), '1');
    if (OB.lv) { LS.set('vkwclv:' + nkey(NICK), OB.lv); LS.set('vklv:' + nkey(NICK), OB.lv) }
    if (OB.goal) LS.set('vkgoal:' + nkey(NICK), OB.goal);
    LS.set('dv_goaln', String(OB.n)); try { GOAL = OB.n } catch (e) { }
    try { logE('onb', { goal: OB.goal, lv: OB.lv, n: OB.n }) } catch (e) { }
  }
  /* стиль «Ночь». Линейные значки целей, число слов вместо значка */
  function obCells(list, cur, key, ic) {
    return `<div class="ob-list" role="radiogroup">${list.map(([v, t, d]) => `<button class="ob-cell${String(cur) === String(v) ? ' on' : ''}" type="button" role="radio" aria-checked="${String(cur) === String(v)}" data-${key}="${v}">${ic ? ic(v) : ''}<span class="grow"><b>${t}</b>${d ? `<small>${d}</small>` : ''}</span><i class="ob-ck">${OB_CHK}</i></button>`).join('')}</div>`;
  }
  function obView(d) {
    const k = OB_ST[OB.i]; clearInterval(OB.hi);
    let ob = $('#vk-ob'); if (!ob) { ob = mkEl('<div id="vk-ob" role="dialog" aria-modal="true" aria-label="Настройка"></div>'); document.body.append(ob) }
    const SU = ['goal', 'lv', 'n', ...(window.DVTHEME ? ['th'] : []), 'acc'], setup = SU.indexOf(k), tour = OB_TK.indexOf(k);
    const back = OB.i > (OB.ex ? 1 : 0) && k !== 'done' && !(tour >= 0 && OB.i === OB_ST.indexOf('t0')) ? `<button class="ob-back" type="button" aria-label="Назад">${OB_BACK}</button>` : '';
    const tot = SU.length - (OB.ex ? 1 : 0), pc = j => Math.round(j / tot * 100) + '%';
    const top = setup >= 0 ? `<div class="ob-top">${back}${OB.login ? '' : `<div class="ob-bar" aria-hidden="true"><i style="--w:${pc(setup + 1)};--f:${pc(d < 0 ? setup + 2 : setup)}"></i></div><span class="ob-cnt">${setup + 1} из ${tot}</span>`}</div>`
      : tour >= 0 ? `<div class="ob-top t3">${back || '<span></span>'}<div class="ob-dots" aria-hidden="true">${OB_TK.map((x, j) => `<i class="${j === tour ? 'on' : ''}"></i>`).join('')}</div><button class="ob-skip" type="button">Пропустить</button></div>` : '';
    const art = k === 'done' ? `<div class="ob-art" aria-hidden="true"><div class="ob-ring"></div><img class="ob-pip" src="img/pip_fire.webp" alt=""></div>` : '';
    const wm = '<p class="ob-wm">Judio<i>Deutsch</i></p>';
    let body = '', next = 'Продолжить', alt = '', ok = true;
    if (k === 'hi') {
      const inr = (im, t, d, a) => `<div class="ob-inr"><img src="img/${im}.webp" alt="" width="48" height="48" decoding="async"><span class="grow"><b${a ? ' ' + a : ''}>${t}</b><small>${d}</small></span></div>`;
      body = `<div class="ob-hi">${wm}<div class="ob-hrow"><img class="ob-hpip" src="img/pip_happy.webp" alt="" width="112" height="112"><div class="ob-hello" aria-live="off"><span>${OB_HI[0]}</span></div></div><p class="ob-sub">Немецкий с Пипом</p><div class="ob-list ob-in">${inr('wc_apple', '6 607 слов', 'Карточки от A0 до C1', 'data-ow')}${inr('lvl_vk', '479 видеоуроков', 'С вопросами и тестами', 'data-ov')}${inr('ob_g_exam', 'Экзамены A1–B2', 'telc, Goethe, ÖSD')}${inr('ui_games', 'Игры', 'Артикли, глаголы, идиомы')}</div></div>`;
      next = 'Начать'; alt = 'У меня уже есть профиль';
    } else if (k === 'goal') {
      body = `<h2 class="ob-h">Для чего тебе немецкий?</h2><p class="ob-sub">Пип подберёт, с чего начать</p>${obCells(OB_GOALS, OB.goal, 'g', v => `<span class="ob-ic ob-gi"><img src="img/ob_g_${v}.webp" alt="" width="40" height="40" decoding="async"></span>`)}`; ok = !!OB.goal;
    } else if (k === 'lv') {
      body = `<h2 class="ob-h">Какой у тебя уровень?</h2><p class="ob-sub">Если не уверен, выбери пониже. Поменять можно в любой момент</p><div class="ob-lv" role="radiogroup">${OB_LV.map(([v, t]) => `<button class="ob-lvc${OB.lv === v ? ' on' : ''}" type="button" role="radio" aria-checked="${OB.lv === v}" data-l="${v}"><b>${v}</b><small>${t}</small><i class="ob-ck">${OB_CHK}</i></button>`).join('')}</div>`; ok = !!OB.lv;
    } else if (k === 'n') {
      body = `<h2 class="ob-h">Сколько слов в день?</h2><p class="ob-sub">Лучше понемногу, но каждый день</p>${obCells(OB_N.map(([v, t, x]) => [v, t, x.split(', ')[1].replace(/^./, c => c.toUpperCase())]), OB.n, 'n', v => `<span class="ob-ic ob-num" aria-hidden="true">${v}</span>`)}`;
    } else if (k === 'th') {
      if (!OB.th) { let v = ''; try { v = localStorage.getItem('dv_theme') } catch (e) { } OB.th = v || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') }
      body = `<h2 class="ob-h">Светлая или тёмная тема?</h2><p class="ob-sub">Поменять можно в любой момент: кнопка с солнцем или луной вверху главной</p><div class="ob-ths" role="radiogroup" aria-label="Тема">${[['light', 'Светлая', 'ui_sun'], ['dark', 'Тёмная', 'ui_moon']].map(([v, t, im]) => `<button class="ob-thc${OB.th === v ? ' on' : ''}" type="button" role="radio" aria-checked="${OB.th === v}" data-th="${v}"><img class="ob-thp" src="img/ob_th_${v}.webp?v=1222" alt="" width="390" height="700"><span class="ob-thl"><img src="img/${im}.webp" alt="" width="32" height="32"><b>${t}</b><i class="ob-ck">${OB_CHK}</i></span></button>`).join('')}</div>`;
    } else if (k === 'acc') {
      const on = ACC.on;
      body = `<h2 class="ob-h">${OB.login ? 'Вход в профиль' : 'Создай профиль'}</h2><p class="ob-sub">${OB.login ? 'Введи свой ник и пароль' : 'Пип сохранит прогресс, и ты продолжишь с любого устройства'}</p>
        <form class="ob-form" id="obf" autocomplete="on"><label class="flabel" for="obn">Ник</label><input class="field" id="obn" name="username" autocomplete="username" maxlength="20" placeholder="Латиницей, например: anna_b1" autocapitalize="off" spellcheck="false" lang="en">
        ${on ? `<label class="flabel" for="obp">Пароль</label><input class="field" id="obp" name="password" type="password" autocomplete="${OB.login ? 'current-password' : 'new-password'}" maxlength="100" placeholder="Не меньше 4 символов" enterkeyhint="go">` : ''}
        <div class="ferr" id="oberr" role="status"></div><button type="submit" hidden></button></form>
        ${on ? '<p class="ob-note">Сайт записывает, какие разделы открыты, сколько времени и ошибки, чтобы находить и чинить баги. Пароли и тексты ответов не записываются.</p>' : ''}`;
      next = OB.login ? 'Войти' : 'Создать профиль'; alt = OB.login ? 'Создать новый профиль' : 'У меня уже есть профиль';
    } else if (tour >= 0) {
      const [im, h, t] = OB_TOUR[tour];
      body = `<div class="ob-tour"><div class="ob-tpic"><img class="ob-tim${tour === 2 ? ' pip' : ''}" src="${im}" alt=""></div><h2 class="ob-h">${h}</h2><p class="ob-sub">${t}</p></div><div class="ob-menu" aria-hidden="true"><p class="ob-mcap">Меню внизу экрана</p><div class="ob-mrow">${OB_TOUR.map((x, j) => `<span class="ob-mi${j === 2 ? ' mid' : ''}${j === tour ? ' on' : ''}"><img src="${x[0]}" alt=""></span>`).join('')}</div></div>`; next = tour === OB_TK.length - 1 ? 'Понятно' : 'Дальше';
    } else if (k === 'done') {
      body = `<div class="ob-hi">${wm}<h2 class="ob-fin${NICK && NICK.length > 9 ? ' sm' : ''}">Всё готово${NICK ? ',<br><span>' + esc(NICK) + '</span>' : ''}</h2><p class="ob-sub">Пип ждёт тебя на главной</p></div>`; next = 'Поехали';
    }
    ob.className = 'ob-' + k;
    ob.innerHTML = `${art}<div class="ob-flag" aria-hidden="true"></div>${top}<div class="ob-body${d ? (d > 0 ? ' in-r' : ' in-l') : ''}">${body}</div><div class="ob-foot"><button class="btn primary ob-next" type="button"${ok ? '' : ' disabled'}>${next}</button>${alt ? `<button class="ob-alt" type="button">${alt}</button>` : ''}</div>`;
    const nb = $('.ob-next', ob), upd = () => { nb.disabled = (k === 'goal' && !OB.goal) || (k === 'lv' && !OB.lv) };
    const bk = $('.ob-back', ob); if (bk) bk.onclick = () => obGo(-1);
    const sk = $('.ob-skip', ob); if (sk) sk.onclick = () => { OB.i = OB_ST.indexOf('done'); obView(1) };
    const pick = (sel, attr, set) => $$(sel, ob).forEach(b => b.onclick = () => { set(b.dataset[attr]); $$(sel, ob).forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)) }); upd() });
    pick('[data-g]', 'g', v => OB.goal = v); pick('[data-l]', 'l', v => OB.lv = v); pick('[data-n]', 'n', v => OB.n = +v); pick('[data-th]', 'th', v => OB.th = v);
    if (k === 'hi') {
      /* длинное приветствие ужимается, чтобы не вылезать за край */
      const sp = $('.ob-hello span', ob), box = sp.parentNode, fit = () => { sp.style.fontSize = ''; const w = box.clientWidth, s = sp.scrollWidth; if (s > w) sp.style.fontSize = Math.floor(w / s * 100) / 100 + 'em' }; let j = 0;
      fit();
      /* числа в списке берутся из данных сайта, чтобы не устаревать */
      const setN = (sel, t) => { const el = OB_ST[OB.i] === 'hi' && $(sel, ob); if (el) el.textContent = t };
      try { wcIdx().then(() => { const n = Object.values(WCI || {}).reduce((x, y) => x + (y.n || 0), 0); if (n) setN('[data-ow]', `${nf(n)} ${ru(n, 'слово', 'слова', 'слов')}`) }).catch(() => { });
        load().then(() => { const n = IX && IX.lessons ? IX.lessons.length : 0; if (n) setN('[data-ov]', `${nf(n)} ${ru(n, 'видеоурок', 'видеоурока', 'видеоуроков')}`) }).catch(() => { }) } catch (e) { }
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) OB.hi = setInterval(() => { j = (j + 1) % OB_HI.length; sp.classList.add('out'); setTimeout(() => { sp.textContent = OB_HI[j]; fit(); sp.classList.remove('out') }, 260) }, 1700);
      $('.ob-alt', ob).onclick = () => { OB.login = true; obGo(1) };
      nb.onclick = () => { OB.login = false; obGo(1) }; return;
    }
    if (k === 'acc') {
      const inp = $('#obn', ob), pw = $('#obp', ob), err = $('#oberr', ob);
      setTimeout(() => inp.focus({ preventScroll: true }), 280);
      const enter = async () => {
        err.className = 'ferr'; err.textContent = OB.login ? 'Вхожу…' : 'Создаю профиль…'; nb.disabled = true;
        let r; const n = inp.value.trim();
        if (ACC.on) r = await accEnter(n, pw.value, !OB.login); else { r = typeof NICK_RE !== 'undefined' && !NICK_RE.test(n) ? { msg: 'Ник только латиницей: от 2 до 20 символов' } : await signIn(n) }
        nb.disabled = false; if (!r || !r.ok) { err.textContent = (r && r.msg) || 'Не получилось. Попробуй ещё раз.'; return }
        err.textContent = ''; if (OB.login) { OB.i = OB_ST.indexOf('done'); obView(1) } else { obApply(); obGo(1) }
      };
      $('#obf', ob).onsubmit = e => { e.preventDefault(); enter() }; nb.onclick = enter;
      $('.ob-alt', ob).onclick = () => { OB.login = !OB.login; obView(0) };
      return;
    }
    nb.onclick = () => { if (k === 'th' && window.DVTHEME) window.DVTHEME.set(OB.th); k === 'done' ? obDone() : obGo(1) };
  }
  /* обзор меню можно открыть ещё раз из профиля */
  window.DVTOUR = () => { OB.ex = true; OB.login = false; OB.i = OB_ST.indexOf('t0'); document.body.classList.add('vk-ob-on'); obView(1) };
  document.addEventListener('dv:view', e => { if (e.detail !== 'me') return; setTimeout(() => { const app = $('#app'); if (!app || location.hash !== '#me' || $('#ob-tour-me')) return; const st = $$('.sec-title', app).pop(); if (!st) return; st.insertAdjacentHTML('beforebegin', '<div id="ob-tour-me"><div class="sec-title">Как тут всё устроено</div><button class="item" type="button" style="width:100%;text-align:left;font:inherit;cursor:pointer"><div class="grow"><div class="t">Обзор разделов</div><div class="s">Пип покажет, что где в нижнем меню</div></div></button></div>'); $('#ob-tour-me button').onclick = () => window.DVTOUR() }, 120) });
  addEventListener('DOMContentLoaded', () => setTimeout(() => {
    const v0 = window.viewNick; window.viewNick = () => obNeed() ? obOpen() : v0();
    if (obNeed() && !$('#vk-ob')) obOpen();
    else if (NICK && !(ACC.on && accTok(NICK))) obMaybe();
    addEventListener('hashchange', () => setTimeout(obMaybe, 300));
  }, 0));
  /* ---------- игры «Значение слова», «Pflege», «Идиомы» (02.12): после ответа под каждым вариантом его перевод, под словом перевод слова.
     Переводы: data/g/<игра>_ru.json {i: {w, o: [...]}} ---------- */
  const GRU = {}, GRU_K = /^#g-(bedeutung|pflege|redewendung|hoeren)-(\d+)$/;
  const gruLoad = k => GRU[k] || (GRU[k] = fetch('data/g/' + k + '_ru.json').then(r => r.ok ? r.json() : {}).catch(() => ({})));
  function gruPaint() {
    const m = location.hash.match(GRU_K); if (!m) return; const opts = $$('#app .gopts .opt'); if (!opts.some(b => b.classList.contains('right'))) return;
    gruLoad(m[1]).then(d => { const t = d[m[2]]; if (!t || location.hash !== m[0]) return;
      opts.forEach(b => { const tr = (t.o || [])[+b.dataset.oi]; if (tr && !$('.g-ru', b)) b.insertAdjacentHTML('beforeend', `<span class="g-ru" lang="ru">${esc(tr)}</span>`) });
      const gw = $('#app .gword'); if (t.w && gw && !$('#app .g-ruw')) gw.insertAdjacentHTML('afterend', `<div class="g-ruw">${esc(t.w)}</div>`);
      /* перевод объяснения под немецким текстом (Hören: A oder B) */
      const ge = $('#gfb .e'); if (t.e && ge && !$('#gfb .g-rue')) { ge.insertAdjacentHTML('afterend', `<div class="g-rue" lang="ru">${esc(t.e)}</div>`); const w = $('#gtrw'); if (w) w.hidden = true } });
  }
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('.gopts .opt') && GRU_K.test(location.hash)) setTimeout(gruPaint, 60) });
  addEventListener('hashchange', () => { const m = location.hash.match(GRU_K); if (m) gruLoad(m[1]) });
  /* ---------- журнал действий (02.12): входы, экраны, время, ошибки — чтобы находить баги. Видит только админ «Judio» (#vk-admin).
     Пачки событий уходят в Supabase (log_events). Сессия = вкладка; после 30 мин без событий начинается новая. ---------- */
  const LOG = { q: [], t: 0, sid: '', last: 0, act: Date.now(), errs: 0 };
  const logNewSid = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).slice(0, 36);
  function logSidInit() { try { const o = JSON.parse(sessionStorage.getItem('dv_sid') || 'null'); if (o && o.id && Date.now() - o.at < 30 * 6e4) { LOG.sid = o.id; LOG.last = o.at; return false } } catch (e) { } LOG.sid = logNewSid(); return true }
  function logE(k, d) {
    if (!ACC.on) return; const now = Date.now();
    if (!LOG.sid || (LOG.last && now - LOG.last > 30 * 6e4)) { if (LOG.q.length) logFlush(); LOG.sid = logNewSid(); if (k !== 'open') LOG.q.push({ k: 'open', p: location.hash.slice(1, 200), d: { again: 1 }, at: now }) }
    LOG.last = now; try { sessionStorage.setItem('dv_sid', JSON.stringify({ id: LOG.sid, at: now })) } catch (e) { }
    LOG.q.push({ k, p: location.hash.slice(1, 200), d: d || null, at: now });
    if (LOG.q.length >= 40 || k === 'err') logFlush(); else if (!LOG.t) LOG.t = setTimeout(logFlush, 15000);
  }
  function logFlush(keep) {
    clearTimeout(LOG.t); LOG.t = 0; if (!LOG.q.length || !ACC.on) return; const now = Date.now(), ev = LOG.q.splice(0, 60).map(e => ({ k: e.k, p: e.p, d: e.d, a: now - e.at }));
    accRpc('log_events', { p_nick: NICK || null, p_token: (NICK && accTok(NICK)) || null, p_sid: LOG.sid, p_ua: String(navigator.userAgent).slice(0, 300), p_events: ev }, keep);
    if (LOG.q.length) LOG.t = setTimeout(logFlush, 1500);
  }
  function logInit() {
    if (!ACC.on) return; const fresh = logSidInit();
    logE(fresh ? 'open' : 'reload', { w: innerWidth, h: innerHeight, pwa: matchMedia('(display-mode: standalone)').matches ? 1 : 0, ref: (() => { try { return document.referrer ? new URL(document.referrer).hostname : '' } catch (e) { return '' } })(), lang: navigator.language });
    addEventListener('hashchange', () => logE('view'));
    ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(t => addEventListener(t, () => { LOG.act = Date.now() }, { passive: true, capture: true }));
    /* активное время: раз в 30 с, если вкладка на экране и человек что-то делал за последние 5 минут (видео и чтение тоже считаются) */
    setInterval(() => { if (document.visibilityState === 'visible' && Date.now() - LOG.act < 5 * 6e4) logE('hb') }, 30000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { logE('hide'); logFlush(true) } else logE('show') });
    addEventListener('pagehide', () => logFlush(true));
    addEventListener('error', e => { if (!e.message || ++LOG.errs > 25) return; logE('err', { m: String(e.message).slice(0, 300), at: String(e.filename || '').split('/').pop().slice(0, 60) + ':' + e.lineno + ':' + e.colno, st: e.error && e.error.stack ? String(e.error.stack).slice(0, 900) : '' }) });
    addEventListener('unhandledrejection', e => { if (++LOG.errs > 25) return; const r = e.reason; logE('err', { m: 'promise: ' + String(r && r.message || r).slice(0, 300), st: r && r.stack ? String(r.stack).slice(0, 900) : '' }) });
  }

  /* ---------- админ-панель: только ник judio (без цифр), проверка ещё и на сервере по токену ---------- */
  const isAdmin = () => ACC.on && !!NICK && nkey(NICK) === 'judio' && !!accTok(NICK);
  const AD = { tab: 'u', data: null };
  const adT = s => { if (!s) return '—'; const d = new Date(s); return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) };
  const adTs = s => new Date(s).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const adAgo = s => { if (!s) return 'не заходил с запуска журнала'; const m = (Date.now() - new Date(s)) / 6e4; return m < 3 ? 'сейчас на сайте' : m < 60 ? Math.round(m) + ' мин назад' : m < 1440 ? Math.round(m / 60) + ' ч назад' : Math.round(m / 1440) + ' дн. назад' };
  const adDur = s => { s = +s || 0; return s < 60 ? (s ? '< 1 мин' : '0 мин') : s < 3600 ? Math.round(s / 60) + ' мин' : Math.floor(s / 3600) + ' ч ' + Math.round(s % 3600 / 60) + ' мин' };
  const adUa = u => { u = u || ''; const os = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Mac OS X/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : /Linux/.test(u) ? 'Linux' : '?';
    const br = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /CriOS|Chrome\//.test(u) ? 'Chrome' : /FxiOS|Firefox\//.test(u) ? 'Firefox' : /Safari\//.test(u) ? 'Safari' : ''; return os + (br ? ' · ' + br : '') };
  const ADK = { open: 'Зашёл', reload: 'Обновил', view: 'Экран', hide: 'Ушёл', show: 'Вернулся', err: 'Ошибка', fail: 'Не загрузилось', login: 'Вход', card: 'Карточка', ex: 'Задание' };
  const adPath = p => p ? '#' + p : 'главная';
  function adEvData(k, d) { if (!d) return '';
    if (k === 'err') return `<div class="vk-ad-err">${esc(d.m || '')}${d.at ? ` <span class="muted">${esc(d.at)}</span>` : ''}${d.st ? `<pre>${esc(d.st)}</pre>` : ''}</div>`;
    if (k === 'card') return `${esc(d.w || '')} · ${d.ok ? 'знал' : 'не знал'}${d.mc ? ' (выбор)' : ''}`;
    if (k === 'open' || k === 'reload') return d.again ? 'новая сессия после паузы' : `${+d.w || 0}×${+d.h || 0}${d.pwa ? ' · как приложение' : ''}${d.ref ? ' · с ' + esc(d.ref) : ''}`;
    if (k === 'ex') return `верно ${+d.r || 0}, ошибок ${+d.w || 0}`;
    if (k === 'login') return d.create ? 'создал профиль' : 'вошёл по паролю';
    return esc(JSON.stringify(d)).slice(0, 200) }
  async function viewAdmin() {
    const app = $('#app'), head = topbar('me', 'Админ-панель', `<button class="btn small" id="adre" type="button">Обновить</button>`);
    if (!isAdmin()) { app.innerHTML = topbar('', 'Админ-панель') + `<div class="empty"><img src="img/pip_sad.webp" alt=""><p>Эта страница только для админа.</p></div>`; return }
    if (!AD.data) app.innerHTML = head + '<p class="muted small" style="margin:14px 4px">Загружаю…</p>';
    const r = await accRpc('admin_overview', { p_nick: NICK, p_token: accTok(NICK) });
    if (location.hash !== '#vk-admin') return;
    if (!r || r.error) { app.innerHTML = head + `<div class="empty"><img src="img/pip_sad.webp" alt=""><p>${r && r.error === 'auth' ? 'Нет доступа: войди заново под ником Judio.' : 'Нет связи с сервером.'}</p></div>`; return }
    AD.data = r; const now = Date.now(), d1 = s => now - new Date(s) < 864e5;
    const U = r.users || [], S = r.sessions || [], E = r.errors || [];
    const online = new Set(S.filter(s => now - new Date(s.t1) < 3 * 6e4).map(s => s.nick || s.sid)).size;
    app.innerHTML = head + `<div class="stats vk-ad-st"><div><b>${nf(U.length)}</b><span>профилей</span></div><div><b>${nf(online)}</b><span>сейчас на сайте</span></div><div><b>${nf(U.filter(u => u.last_seen && d1(u.last_seen)).length)}</b><span>заходили за сутки</span></div><div><b>${nf(S.filter(s => d1(s.t0)).length)}</b><span>сессий за сутки</span></div><div><b>${nf(r.guests || 0)}</b><span>гостевых сессий</span></div><div class="${E.filter(e => d1(e.ts)).length ? 'bad' : ''}"><b>${nf(E.filter(e => d1(e.ts)).length)}</b><span>ошибок за сутки</span></div></div>
    <div class="tabs" id="adtab" style="margin-top:14px"><button data-t="u">Пользователи</button><button data-t="s">Сессии</button><button data-t="e">Ошибки ${E.length ? `(${E.length})` : ''}</button></div>
    <div id="adbody" style="margin-top:12px"></div><div id="adlog"></div>
    <p class="tiny muted" style="margin-top:18px">Время на сайте считается, когда вкладка открыта и человек что-то делал за последние 5 минут. Журнал хранится 90 дней.</p>`;
    $('#adre').onclick = () => viewAdmin();
    const draw = () => { $$('#adtab button').forEach(b => b.classList.toggle('on', b.dataset.t === AD.tab)); const b = $('#adbody');
      if (AD.tab === 'u') b.innerHTML = U.length ? U.map(u => `<button class="vk-ad-row" type="button" data-who="${esc(u.nick)}"><div class="grow"><div class="t">${esc(u.display || u.nick)}${u.nick === 'judio' ? ' <span class="chip">админ</span>' : ''}</div><div class="s">${esc(adAgo(u.last_seen))} · на сайте ${adDur(u.active)} · сессий ${nf(u.sessions || 0)}${u.errs ? ` · <b class="bad">ошибок ${nf(u.errs)}</b>` : ''}</div><div class="s muted">профиль с ${adT(u.created_at)} · прогресс ${Math.round((u.bytes || 0) / 1024)} КБ</div></div><span class="r">${IC.chev}</span></button>`).join('') : '<p class="muted small">Профилей пока нет.</p>';
      if (AD.tab === 's') b.innerHTML = S.length ? S.map(s => `<button class="vk-ad-row" type="button" data-sid="${esc(s.sid)}"><div class="grow"><div class="t">${esc(s.nick || 'гость')} <span class="muted small">${adT(s.t0)}</span></div><div class="s">активно ${adDur(s.active)} из ${adDur((new Date(s.t1) - new Date(s.t0)) / 1000)} · экранов ${nf(s.views || 0)} · ${esc(adUa(s.ua))}${s.errs ? ` · <b class="bad">ошибок ${nf(s.errs)}</b>` : ''}</div></div><span class="r">${IC.chev}</span></button>`).join('') : '<p class="muted small">Сессий пока нет.</p>';
      if (AD.tab === 'e') b.innerHTML = E.length ? E.map(e => `<div class="vk-ad-row"><div class="grow"><div class="t">${esc(e.nick || 'гость')} <span class="muted small">${adT(e.ts)} · ${esc(adPath(e.path))} · ${esc(adUa(e.ua))}</span></div>${adEvData('err', e.data)}<button class="btn small" type="button" data-sid="${esc(e.sid)}" style="margin-top:6px">Что было до ошибки</button></div></div>`).join('') : '<p class="muted small">Ошибок нет.</p>' };
    $('#adtab').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; AD.tab = b.dataset.t; $('#adlog').innerHTML = ''; draw() };
    $('#adbody').onclick = e => { const b = e.target.closest('[data-who],[data-sid]'); if (b) adLog(b.dataset.who || null, b.dataset.sid || null) };
    draw();
  }
  async function adLog(who, sid) {
    const box = $('#adlog'); box.innerHTML = '<p class="muted small">Загружаю журнал…</p>'; box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const r = await accRpc('admin_log', { p_nick: NICK, p_token: accTok(NICK), p_who: who, p_sid: sid, p_limit: 800 });
    if (!Array.isArray(r)) { box.innerHTML = '<p class="muted small">Журнал не загрузился.</p>'; return }
    const ev = r.slice().reverse(), hb = {}; ev.forEach(e => { if (e.kind === 'hb') hb[e.sid] = (hb[e.sid] || 0) + 1 });
    let cur = '', html = '';
    for (const e of ev) { if (e.kind === 'hb') continue;
      if (e.sid !== cur) { cur = e.sid; html += `<div class="vk-ad-sess">Сессия ${adT(e.ts)} · активно ${adDur((hb[e.sid] || 0) * 30)}</div>` }
      html += `<div class="vk-ad-ev k-${esc(e.kind)}"><span class="tm">${adTs(e.ts)}</span><span class="kd">${esc(ADK[e.kind] || e.kind)}</span><span class="grow"><span class="pt">${esc(adPath(e.path))}</span> ${adEvData(e.kind, e.data)}</span></div>` }
    box.innerHTML = `<div class="sec-title">Журнал: ${esc(who || 'сессия ' + sid.slice(0, 8))} <button class="btn small" type="button" id="adx">Закрыть</button></div>${html || '<p class="muted small">Событий нет.</p>'}`;
    $('#adx').onclick = () => { box.innerHTML = '' };
  }
  addEventListener('DOMContentLoaded', () => setTimeout(logInit, 0));

  addEventListener('DOMContentLoaded', () => {
    if (!ACC.on || typeof signIn !== 'function') return;
    ACC.signIn0 = signIn;
    window.signIn = async (n, o) => accTok(n) ? ACC.signIn0(n, o) : { ok: false, msg: 'Войди по нику и паролю.' };
    window.viewNick = accViewNick;
    const del0 = deleteProfile; window.deleteProfile = async () => { const t = accTok(NICK); if (t) await accRpc('nick_delete', { p_nick: NICK, p_token: t }); try { LS.del(accTokK(NICK)) } catch (e) { } return del0() };
    const me0 = viewMe; window.viewMe = () => { me0(); const app = $('#app'); const tt = [...app.querySelectorAll('.sec-title')].find(x => /Перенос/.test(x.textContent));
      if (tt) { let el = tt.nextElementSibling; while (el && !el.classList.contains('sec-title')) { const nx = el.nextElementSibling; el.remove(); el = nx } tt.remove() }
      const sy = $('.sync', app); if (sy && accTok(NICK)) { sy.classList.add('on'); sy.textContent = 'Защищён паролем · сохраняется в облаке' }
      if (isAdmin()) { const a = mkEl(`<a class="item vk-adlink" href="#vk-admin"><img class="ic" src="img/ui_review.webp" alt=""><div class="grow"><div class="t">Админ-панель</div><div class="s">Пользователи, время на сайте, журнал и ошибки</div></div><div class="r">${IC.chev}</div></a>`); if (sy) sy.after(a); else app.prepend(a) } };
    try { const s0 = LS.set; LS.set = (k, v) => { s0(k, v); if (NICK && k !== accTokK(NICK) && accKeyRe(nkey(NICK)).test(k)) accSoon() } } catch (e) { }
    addEventListener('pagehide', () => { if (ACC.t) { clearTimeout(ACC.t); ACC.t = 0; accPush(true) } });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && ACC.t) { clearTimeout(ACC.t); ACC.t = 0; accPush(true) } });
    if (NICK && !accTok(NICK)) { ACC.claim = NICK; NICK = ''; LS.del('dv_nick'); P = {}; W = {}; if ($('#app') && $('#app').children.length) window.route() }   /* старый профиль без пароля: сначала пароль */
    else if (NICK) accPull(NICK).then(ch => { if (ch > 0 && /^(|me|vk|lv-[a-z0-9]+)$/.test(location.hash.slice(1))) window.route() }).catch(() => 0).then(() => setTimeout(obMaybe, 300));
  });

  return { route, homeTile, afterEx, profileStats, load };
})();
