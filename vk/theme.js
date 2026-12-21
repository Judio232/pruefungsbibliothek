/* Тёмная тема (21.12).
   Цвета в стилях сайта записаны буквально, поэтому тема не дублирует правила, а дописывает ночной цвет рядом
   с дневным: #fff превращается в var(--dvL,#fff) var(--dvD,#1f1d1a). Из двух половин всегда работает одна:
     светлая тема      --dvL не задан, --dvD пустой       -> дневной цвет
     тёмная тема       --dvL пустой,   --dvD не задан     -> ночной цвет
     яркая плашка      как в светлой теме (жёлтая кнопка, цветные плитки уровней выглядят как днём)
   Яркая плашка включается в том же правиле, где задан её фон, поэтому перекрытия правил решает сам браузер.
   Базовые цвета тёмной темы лежат в index.html (html[data-theme=dark]).
   Экраны, которые уже нарисованы тёмными (настройка «Ночь»), не трогаем: список в SKIP. */
(() => {
  'use strict';
  const KEY = 'dv_theme', H = document.documentElement;
  const SKIP = /#vk-ob\b|\.vk-ob-on\b|\.dk-pro\.wel|\[data-theme|\.dv-th\b/;
  const N = .035;                 // ниже этой насыщенности цвет считается серым
  const islands = new Map();      // контекст @media -> селекторы правил с ярким фоном
  const propVals = {};            // --имя -> все значения из стилей
  const propRole = {};            // --имя -> где используется: b фон, c текст, e тень, d линия
  const light = {};               // дневные значения базовых переменных
  const dark = {};                // ночные значения базовых переменных (из index.html)
  const seen = new WeakMap();     // style -> текст после замены
  let own = null, started = false;

  /* ---------- цвет ---------- */
  const lin = c => { c /= 255; return c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4) };
  const gam = c => { c = c <= .0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - .055; return Math.round(Math.min(1, Math.max(0, c)) * 255) };
  function toLch(c) {
    const r = lin(c[0]), g = lin(c[1]), b = lin(c[2]);
    const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b),
      m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b),
      s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
    const L = .2104542553 * l + .793617785 * m - .0040720468 * s,
      A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s,
      B = .0259040371 * l + .7827717662 * m - .808675766 * s;
    return [L, Math.hypot(A, B), Math.atan2(B, A)];
  }
  function fromLch(L, C, h) {
    for (let i = 0; ; i++) {
      const A = C * Math.cos(h), B = C * Math.sin(h);
      const l = Math.pow(L + .3963377774 * A + .2158037573 * B, 3),
        m = Math.pow(L - .1055613458 * A - .0638541728 * B, 3),
        s = Math.pow(L - .0894841775 * A - 1.291485548 * B, 3);
      const r = 4.0767416621 * l - 3.3077115913 * m + .2309699292 * s,
        g = -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s,
        b = -.0041960863 * l - .7034186147 * m + 1.707614701 * s;
      if (i > 22 || (Math.min(r, g, b) > -.002 && Math.max(r, g, b) < 1.002)) return [gam(r), gam(g), gam(b)];
      C *= .9;
    }
  }
  function parse(t) {
    t = t.toLowerCase();
    if (t === 'white') return [255, 255, 255, 1];
    if (t === 'black') return [0, 0, 0, 1];
    if (t[0] === '#') {
      let h = t.slice(1);
      if (h.length === 3 || h.length === 4) h = h.replace(/./g, '$&$&');
      if (h.length !== 6 && h.length !== 8) return null;
      const n = i => parseInt(h.substr(i, 2), 16);
      return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
    }
    const m = t.match(/[\d.]+%?/g);
    if (!m || m.length < 3) return null;
    const v = (s, k) => s.endsWith('%') ? parseFloat(s) / 100 * k : parseFloat(s);
    return [v(m[0], 255), v(m[1], 255), v(m[2], 255), m[3] == null ? 1 : v(m[3], 1)];
  }
  const hex2 = n => ('0' + Math.round(n).toString(16)).slice(-2);
  const key = c => hex2(c[0]) + hex2(c[1]) + hex2(c[2]) + (c[3] < 1 ? hex2(c[3] * 255) : '');
  const fmt = (c, a) => a < 1 ? `rgb(${c[0]} ${c[1]} ${c[2]} / ${+a.toFixed(3)})` : '#' + hex2(c[0]) + hex2(c[1]) + hex2(c[2]);
  function at(pts, x) {
    if (x <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      return y0 + (y1 - y0) * (x - x0) / (x1 - x0 || 1);
    }
    return pts[pts.length - 1][1];
  }
  const WARM = 1.5;   // тёплый оттенок серых, как в «Ночи»
  const grey = L => fromLch(L, .008, WARM);
  /* светлота: что было светлой бумагой, становится тёмной поверхностью */
  const BG = [[.6, .42], [.78, .4], [.888, .33], [.93, .295], [.948, .27], [.96, .2], [.985, .19], [.993, .235], [1, .235]];
  const FG = [[0, .96], [.25, .955], [.35, .9], [.45, .82], [.53, .745], [.62, .7], [.72, .72]];
  const ED = [[.6, .46], [.78, .42], [.888, .355], [.93, .33], [.96, .3], [.99, .27], [1, .235]];

  /* фон; solid: один сплошной цвет, а не градиент */
  function mapBg(c, solid) {
    const [L, C, h] = toLch(c), a = c[3];
    if (C < N) {
      if (L >= .6) return grey(at(BG, L));
      if (solid && a === 1 && L >= .1) return grey(L < .3 ? .37 : .38 + (L - .3) * .15);
      return null;
    }
    if (L >= .8 && C < .11) return fromLch(.3 - (L - .8) * .2, Math.min(C + .012, .075), h);
    return null;
  }
  function mapFg(c) {
    const [L, C, h] = toLch(c);
    if (C < N) return L < .72 ? fromLch(at(FG, L), .012, WARM) : null;
    if (L >= .68) return null;
    /* тёмный цветной текст (зелёный на зелёной карточке) ночью почти белый с оттенком, иначе он тусклый */
    const to = Math.min(.92, .74 + (.68 - L) * .45);
    return fromLch(to, to > .85 ? Math.min(C, .06) : C, h);
  }
  /* ink: линия нарисована самим цветом (рамка, стрелка), а не тенью под кнопкой */
  function mapEdge(c, ink) {
    const [L, C, h] = toLch(c), a = c[3];
    if (C < N) {
      if (L >= .6) return a < .5 ? null : grey(at(ED, L));
      return a === 1 && L >= .08 ? grey(.42) : null;
    }
    if (L >= .8 && C < .11) return fromLch(.48, C, h);
    if (ink && a === 1 && L < .5) return fromLch(.66, C, h);
    return null;
  }
  const MAP = { b: c => mapBg(c, false), s: c => mapBg(c, true), c: mapFg, e: c => mapEdge(c, false), d: c => mapEdge(c, true) };

  function role(p) {
    if (p.startsWith('--')) return '';
    if (/^(background|background-color|background-image|text-shadow)$/.test(p)) return 'b';
    if (/^(color|fill|stroke|caret-color|-webkit-text-fill-color|-webkit-text-stroke|-webkit-text-stroke-color|text-decoration|text-decoration-color)$/.test(p)) return 'c';
    if (/^(border|outline|column-rule)/.test(p)) return 'd';
    if (p === 'box-shadow') return 'e';
    return '';
  }
  const TOK = /url\((?:[^()"']|"[^"]*"|'[^']*')*\)|"[^"]*"|'[^']*'|#[0-9a-f]{3,8}\b|rgba?\([^()]*\)|\b(?:white|black)\b/gi;
  const literal = t => !/^(url\(|"|')/i.test(t);

  const both = (day, night) => `var(--dvL,${day}) var(--dvD,${night})`;
  function swap(val, r) {
    return val.replace(TOK, t => {
      if (!literal(t)) return t;
      const c = parse(t);
      if (!c) return t;
      const to = MAP[r](c);
      return to ? both(t, fmt(to, c[3])) : t;
    });
  }
  /* базовые переменные: внутри яркой плашки нужны дневные значения */
  const base = val => val.replace(/var\(\s*(--[\w-]+)\s*\)/g, (t, n) => n in dark && light[n] && dark[n] !== light[n] ? both(`var(--l-${n.slice(2)})`, `var(${n})`) : t);
  /* один сплошной цвет в значении, иначе null */
  function single(val) {
    const v = val.replace(/!important/i, '').trim();
    if (!/^(#[0-9a-f]{3,8}|rgba?\([^()]*\)|white|black)$/i.test(v)) return null;
    return parse(v);
  }
  /* есть ли в фоне яркий цвет, который ночью остаётся как днём */
  function bright(val, depth) {
    const re = /url\((?:[^()"']|"[^"]*"|'[^']*')*\)|#[0-9a-f]{3,8}\b|rgba?\([^()]*\)|\b(?:white|black)\b|var\(\s*(--[\w-]+)/gi;
    let m;
    while ((m = re.exec(val))) {
      if (/^url\(/i.test(m[0])) continue;
      if (m[1]) {
        if (depth > 2) continue;
        if (m[1] in dark) { if (bright(dark[m[1]], 9)) return true; continue }
        for (const v of propVals[m[1]] || []) if (bright(v, depth + 1)) return true;
        continue;
      }
      const c = parse(m[0]);
      if (!c || c[3] < .7) continue;
      const [L, C] = toLch(c);
      if (L >= .62 && C >= N && !(L >= .8 && C < .11)) return true;
    }
    return false;
  }

  /* ---------- разбор стилей ---------- */
  function decls(body) {
    const out = []; let d = 0, q = '', st = 0;
    for (let i = 0; i <= body.length; i++) {
      const ch = body[i];
      if (q) { if (ch === q) q = ''; continue }
      if (ch === '"' || ch === "'") { q = ch; continue }
      if (ch === '(') d++; else if (ch === ')') d--;
      if (i === body.length || (ch === ';' && d <= 0)) { out.push(body.slice(st, i)); st = i + 1 }
    }
    return out;
  }
  function rule(sel, body, ctx) {
    if (SKIP.test(sel) || body.indexOf('--dv') >= 0) return body;
    const kf = ctx.some(c => c.t === 'k');
    const list = decls(body).map(raw => {
      const i = raw.indexOf(':');
      return i < 0 ? { raw } : { raw, head: raw.slice(0, i + 1), prop: raw.slice(0, i).replace(/\/\*[\s\S]*?\*\//g, '').trim().toLowerCase(), val: raw.slice(i + 1) };
    });
    const bg = list.filter(d => d.prop === 'background' || d.prop === 'background-color').pop();
    const solid = bg && single(bg.val);
    let out = list.map(d => {
      if (!d.prop) return d.raw;
      let r = role(d.prop);
      if (r === 'b' && d === bg && solid) r = 's';
      /* свой цвет плашки в переменной (--gt:#eaf0fd): роль берём из того, где переменная используется */
      if (!r && /^--(?!dv|l-)/.test(d.prop) && !(d.prop in dark)) { const u = propRole[d.prop]; if (u && u.size === 1) r = u.has('b') ? 's' : [...u][0] }
      return d.head + base(r ? swap(d.val, r) : d.val);
    }).join(';');
    /* метка плашки: яркий фон включает дневные цвета, любой другой фон возвращает цвета окружения */
    if (bg && !kf) {
      const imp = /!important/i.test(bg.val) ? '!important' : '';
      const on = bright(bg.val, 0);
      if (on) {
        const k = JSON.stringify(ctx.filter(c => c.t === 'g').map(c => c.text));
        if (!islands.has(k)) islands.set(k, new Set());
        islands.get(k).add(sel.replace(/\s+/g, ' '));
      }
      out += (/;\s*$/.test(out) ? '' : ';') + (on ? `--dvL:initial${imp};--dvD: ${imp}` : `--dvL:inherit${imp};--dvD:inherit${imp}`);
    }
    return out;
  }
  function skipTo(css, i) {       // конец комментария или строки
    if (css[i] === '/' && css[i + 1] === '*') { const e = css.indexOf('*/', i + 2); return e < 0 ? css.length : e + 2 }
    const q = css[i]; i++;
    while (i < css.length && css[i] !== q) { if (css[i] === '\\') i++; i++ }
    return i + 1;
  }
  const isSkip = (css, i) => (css[i] === '/' && css[i + 1] === '*') || css[i] === '"' || css[i] === "'";
  function transform(css) {
    let out = '', i = 0, st = 0; const n = css.length, ctx = [];
    while (i < n) {
      if (isSkip(css, i)) { i = skipTo(css, i); continue }
      const ch = css[i];
      if (ch === '{') {
        const pre = css.slice(st, i);
        let p = pre.replace(/\/\*[\s\S]*?\*\//g, '').trim();
        const sc = p.lastIndexOf(';'); if (sc >= 0) p = p.slice(sc + 1).trim();
        if (/^@(media|supports|container|layer|scope)\b/i.test(p)) { ctx.push({ t: 'g', text: p }); out += pre + '{'; st = ++i; continue }
        if (/^@(-webkit-)?keyframes\b/i.test(p)) { ctx.push({ t: 'k' }); out += pre + '{'; st = ++i; continue }
        let j = i + 1, d = 1;
        while (j < n && d) { if (isSkip(css, j)) { j = skipTo(css, j); continue } if (css[j] === '{') d++; else if (css[j] === '}') d--; j++ }
        const body = css.slice(i + 1, j - 1);
        out += pre + '{' + (p[0] === '@' || body.indexOf('{') >= 0 ? body : rule(p, body, ctx)) + '}';
        st = i = j; continue;
      }
      if (ch === '}') { ctx.pop(); out += css.slice(st, i + 1); st = ++i; continue }
      i++;
    }
    return out + css.slice(st);
  }
  function collect(css) {
    let m; const re = /(--[\w-]+)\s*:\s*([^;{}]+)/g;
    while ((m = re.exec(css))) (propVals[m[1]] = propVals[m[1]] || []).push(m[2].trim());
    const use = /([\w-]+)\s*:([^;{}]*var\([^;{}]*)/g;
    while ((m = use.exec(css))) {
      const r = role(m[1].toLowerCase()); if (!r) continue;
      const vr = /var\(\s*(--[\w-]+)/g; let x;
      while ((x = vr.exec(m[2]))) if (!/^--(dv|l-)/.test(x[1])) (propRole[x[1]] = propRole[x[1]] || new Set()).add(r === 'd' ? 'e' : r);
    }
    const blocks = /(^|[}\s,/])(:root|html(\[data-theme=dark\])?)\s*\{([^{}]*)\}/g;
    while ((m = blocks.exec(css))) {
      const to = m[3] ? dark : light, dd = /(--[\w-]+)\s*:\s*([^;{}]+)/g; let x;
      while ((x = dd.exec(m[4]))) to[x[1]] = x[2].trim();
    }
  }

  /* ---------- сборка темы ---------- */
  const EXTRA = `
html[data-theme=dark] body{background:var(--bg);color:var(--text)}
html[data-theme=dark] .vk-nav a:not(.on) .vk-ni>img{filter:grayscale(1) brightness(1.9)}
html[data-theme=dark] #dk-side .dk-nav a:not(.on) img{filter:grayscale(1) brightness(1.9)}
html[data-theme=dark] .nw-lv:not(.on) .nw-lc img{filter:grayscale(1) brightness(1.8)}
img[src*="img/ui_say"]{filter:var(--dvL,none) var(--dvD,invert(1))}
html[data-theme=dark] .vk-p2c .dd:not(.on){background:#3d3931}
html[data-theme=dark] #app .vk-gf img{background:#3a3027}
html[data-theme=dark] [style*="background:#"]{--dvL:initial!important;--dvD: !important}
:where(html[data-theme=dark]) body :where([style*="background:#"]){color:var(--dvL,var(--l-text)) var(--dvD,var(--text))}
`;
  function build() {
    let s = ':root{--dvD: ;';
    for (const k in dark) if (light[k]) s += '--l-' + k.slice(2) + ':' + light[k] + ';';
    s += '}html[data-theme=dark]{--dvL: ;--dvD:initial}';
    /* текст яркой плашки, если свой цвет ей не задан: дневной внутри плашки, обычный вне её */
    for (const [k, set] of islands) {
      const wrap = JSON.parse(k);
      s += wrap.map(w => w + '{').join('') + `:where(html[data-theme=dark]) body :where(${[...set].join(',')}){color:${both('var(--l-text)', 'var(--text)')}}` + wrap.map(() => '}').join('');
    }
    return s + EXTRA;
  }
  function sheets() { return [...document.querySelectorAll('style')].filter(s => s !== own && s.id !== 'dv-th-css' && !s.closest('svg')) }
  function run() {
    const todo = sheets().filter(s => seen.get(s) !== s.textContent);
    if (!todo.length && own) return;
    for (const s of sheets()) collect(s.textContent);
    if (!own) { own = document.createElement('style'); own.id = 'dv-dark'; own.textContent = ':root{--dvD: }'; document.head.append(own) }
    for (const s of todo) { const t = transform(s.textContent); if (t !== s.textContent) s.textContent = t; seen.set(s, s.textContent) }
    own.textContent = build();
    (document.body || document.head).append(own);
  }
  function start() {
    if (started) return run();
    started = true; run();
    const mo = new MutationObserver(ms => { if (ms.some(m => [...m.addedNodes].some(x => x.nodeName === 'STYLE' && x !== own))) run() });
    mo.observe(document.head, { childList: true });
    if (document.body) mo.observe(document.body, { childList: true });
  }

  /* ---------- переключатель ---------- */
  const SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.35 5.35l1.55 1.55M17.1 17.1l1.55 1.55M5.35 18.65l1.55-1.55M17.1 6.9l1.55-1.55"/></svg>';
  const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 14.1A8.6 8.6 0 0 1 9.9 3.8a8.6 8.6 0 1 0 10.3 10.3Z"/></svg>';
  const get = () => H.dataset.theme === 'dark' ? 'dark' : 'light';
  function paint(b) {
    const d = get() === 'dark';
    b.innerHTML = d ? MOON : SUN;
    b.setAttribute('aria-label', d ? 'Тёмная тема. Включить светлую' : 'Светлая тема. Включить тёмную');
    b.title = d ? 'Тёмная тема' : 'Светлая тема';
    b.setAttribute('aria-pressed', d ? 'true' : 'false');
  }
  function set(t) {
    if (t === 'dark') { start(); H.dataset.theme = 'dark' } else delete H.dataset.theme;
    try { localStorage.setItem(KEY, t) } catch (e) { }
    const mt = document.querySelector('meta[name="theme-color"]');
    if (mt) mt.content = t === 'dark' ? '#151412' : '#faf7f0';
    document.querySelectorAll('.dv-th').forEach(paint);
    logos(); tint();
  }
  /* логотип: чёрные буквы на тёмном фоне не видны, ночью берём светлый вариант */
  function logos() {
    const d = get() === 'dark';
    document.querySelectorAll('img[src*="img/logo_jd"]').forEach(im => {
      if (!im.dataset.day) im.dataset.day = im.getAttribute('src');
      const want = d ? 'img/logo_jd_dark.webp?v=1221' : im.dataset.day;
      if (im.getAttribute('src') !== want) im.setAttribute('src', want);
    });
  }
  /* подложки под 3D-иконками: цвет задан в style, ночью нужен тёмный оттенок того же тона */
  function tint() {
    if (get() !== 'dark') return;
    document.querySelectorAll('.gtile .ib:not([data-dvn]),.vk-mode .im:not([data-dvn])').forEach(el => {
      el.dataset.dvn = 1;
      try {
        const c = parse((el.style.backgroundColor || getComputedStyle(el).getPropertyValue('--t')).trim());
        if (!c) return;
        const [, C, h] = toLch(c);
        el.style.setProperty('--dvN', fmt(fromLch(.32, Math.min(Math.max(C * 1.5, .03), .06), h), 1));
      } catch (e) { }
    });
  }
  function button(cls) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'dv-th ' + cls; paint(b);
    b.addEventListener('click', () => { b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); set(get() === 'dark' ? 'light' : 'dark') });
    return b;
  }
  function place() {
    const hd = document.querySelector('#app .vk-hd .vk-hdt');
    if (hd && !hd.querySelector('.dv-th')) { const ref = hd.querySelector('.vk-hdb'); hd.insertBefore(button('iconbtn'), ref || null) }
    const top = document.getElementById('dk-top');
    if (top && !top.querySelector('.dv-th')) { const me = top.querySelector('.dk-me'); top.insertBefore(button('dk-th'), me || null) }
    logos(); tint();
  }
  const css = document.createElement('style'); css.id = 'dv-th-css';
  css.textContent = `
.dv-th{display:grid;place-items:center;flex:none;width:44px;height:44px;padding:0;border:0;border-radius:14px;background:var(--panel);box-shadow:inset 0 0 0 2px var(--line);color:var(--text);cursor:pointer;-webkit-tap-highlight-color:transparent}
.dv-th svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
.dv-th:focus-visible{outline:3px solid var(--blue);outline-offset:2px}
.dv-th.go svg{animation:dv-th .32s cubic-bezier(.2,.9,.3,1.2)}
@keyframes dv-th{from{transform:rotate(-70deg) scale(.5);opacity:0}to{transform:none;opacity:1}}
@media(prefers-reduced-motion:reduce){.dv-th.go svg{animation:none}}
#dk-top .dv-th{width:48px;height:48px;border-radius:16px;margin-left:auto}
#dk-top .dv-th+.dk-me{margin-left:0}
#app .vk-hd .vk-hdt .dv-th{order:2;width:48px;height:48px;box-shadow:0 3px 0 var(--line)}
html[data-theme=dark] .gtile .ib[style*="--dvN"],html[data-theme=dark] #app .vk-mode .im[style*="--dvN"]{background:var(--dvN)!important}
`;
  document.head.append(css);

  if (get() === 'dark') start();
  const mt0 = () => { const mt = document.querySelector('meta[name="theme-color"]'); if (mt && get() === 'dark') mt.content = '#151412' };
  place(); mt0();
  addEventListener('dv:view', () => { place(); mt0() });
  let raf = 0;
  new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; place() }) }).observe(document.body, { childList: true, subtree: true });
  window.DVTHEME = { get, set };
})();
