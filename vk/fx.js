/* 22.12: микроанимации. Одна пружина и три длительности на весь сайт, только transform и opacity.
   Ничего не двигается, если в системе включено «уменьшить движение». Состояние сайта этот файл не меняет. */
(() => {
  const RM = matchMedia('(prefers-reduced-motion: reduce)'), off = () => RM.matches || document.hidden || !Element.prototype.animate;
  const OUT = 'cubic-bezier(.16,.84,.3,1)', POP = 'cubic-bezier(.34,1.56,.64,1)';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const go = (el, kf, o) => { try { return el.animate(kf, { easing: OUT, fill: 'backwards', ...o }) } catch (e) { return null } };

  const css = `
@media(prefers-reduced-motion:no-preference){
#app .opt.right{animation:fxok .36s cubic-bezier(.34,1.56,.64,1)}
@keyframes fxok{0%{transform:scale(.97)}55%{transform:scale(1.025)}100%{transform:none}}
.vk-nav a.on .vk-ni>img{animation:fxhop .42s cubic-bezier(.34,1.56,.64,1)}
@keyframes fxhop{0%{transform:none}40%{transform:translateY(-7px) scale(1.06,.98)}100%{transform:translateY(-1px)}}
#app .vk-road .vk-mc.cur::after{animation:fxring 2.2s ease-in-out infinite}
@keyframes fxring{50%{transform:scale(1.07);opacity:.55}}
.vk-pl.wait li{animation:fxwait 1.2s ease-in-out infinite}.vk-pl.wait li:nth-child(2){animation-delay:.12s}.vk-pl.wait li:nth-child(3){animation-delay:.24s}
@keyframes fxwait{50%{opacity:.45}}
#app .lvl img:not(.vk-lc),#app .xtile img.vk-lc,#app .gtile .ib img,#app .vk-mode img,#app .vk-prgb img,.vk-pl li a>img{transition:transform .32s cubic-bezier(.34,1.56,.64,1)}
.btn svg{transition:transform .2s cubic-bezier(.16,.84,.3,1)}
}
@media(hover:hover) and (prefers-reduced-motion:no-preference){
#app .lvl:hover img:not(.vk-lc){transform:scale(1.05)}
#app .xtile:hover img.vk-lc,#app .gtile:hover .ib img,#app .vk-mode:hover img,#app .vk-prgb:hover img,.vk-pl li a:hover>img{transform:translateY(-3px) rotate(-3deg) scale(1.06)}
.btn.primary:hover svg{transform:translateX(3px)}
#app .lvl,#app .xtile,#app .gtile,#app .tile,#app .vk-mode{transition:transform .16s cubic-bezier(.16,.84,.3,1)}
#app .lvl:hover,#app .xtile:hover,#app .gtile:hover,#app .tile:hover,#app .vk-mode:hover{transform:translateY(-3px)}
#app .lvl:active,#app .xtile:active,#app .gtile:active,#app .tile:active,#app .vk-mode:active{transform:translateY(4px);transition-duration:.06s}
}
@media(hover:hover){.vk-pl li a:hover b{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:3px}}
.fx-pill{position:absolute;z-index:0;pointer-events:none;border-radius:11px;background:var(--panel);box-shadow:0 2px 0 var(--line)}
.tabs.fx-mv{position:relative}.tabs.fx-mv>:not(.fx-pill){position:relative;z-index:1}.tabs.fx-mv .on{background:transparent!important;box-shadow:none!important}
#fx-cv{position:fixed;inset:0;width:100%;height:100%;z-index:80;pointer-events:none}
.fx-dot{position:fixed;z-index:70;width:8px;height:8px;margin:-4px 0 0 -4px;border-radius:50%;pointer-events:none}
.vk-hcard .vk-psay>img{cursor:pointer;-webkit-tap-highlight-color:transparent}
`;
  const st = document.createElement('style'); st.id = 'fx-css'; st.textContent = css; (document.body || document.head).append(st);

  /* ---------- вход экрана: блоки поднимаются друг за другом, только те, что видны ---------- */
  let LAST = null;
  const GRID = '.list,.tiles,.gtiles,.vk-lvls,.lvls,.vk-prg,.vk-modes,.stats,.vk-p2a,.vk-cols,.grid';
  function enter(app) {
    const h = location.hash, kids = [...app.children]; if (!kids.length || $('.loading', app)) return;
    if (h === LAST) return; const first = LAST === null; LAST = h; if (off()) return;
    const vh = innerHeight * 1.05, L = [];
    for (const k of kids) {
      if (L.length > 11) break; if (k.classList.contains('top') || !k.offsetHeight) continue;
      const b = k.getBoundingClientRect(); if (b.top > vh || b.bottom < 0) continue;
      const p = getComputedStyle(k).position; if (p === 'fixed' || p === 'sticky' || $('.actions', k)) continue;
      if (k.matches(GRID)) [...k.children].forEach(x => { if (L.length < 12 && x.getBoundingClientRect().top < vh) L.push(x) }); else L.push(k);
    }
    const still = /^#e-|^#vk-[A-Z0-9]+_\d/.test(h);   /* текст задания и урок с видео не ездят, только проявляются */
    L.forEach((el, i) => go(el, still ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: `translateY(${first ? 10 : 16}px)` }, { opacity: 1, transform: 'none' }], { duration: still ? 180 : 320, delay: still ? 0 : Math.min(i * 34, 300) }));
    $$('.bar>i', app).filter(i => i.getBoundingClientRect().top < vh && parseFloat(i.style.width) > 0).slice(0, 8).forEach(i => go(i, [{ width: '0%' }, { width: i.style.width }], { duration: 620, delay: 160 }));
    $$('.vk-p2c .dd.on', app).forEach((d, i) => go(d, [{ transform: 'scale(.3)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, delay: 260 + i * 70, easing: POP }));
    $$('.start.done .stats b,.vk-p2 ~ .stats b', app).slice(0, 6).forEach(count);
    if ($('.vk-day', app)) setTimeout(confetti, 220);
    if (h === '' || h === '#') hopLater();
  }
  /* числа набегают */
  function count(b) {
    const s = b.textContent.trim(), n = +s.replace(/\s/g, ''); if (!/^[\d\s]+$/.test(s) || n < 3) return;
    const t0 = performance.now(), D = 620; b.style.minWidth = b.offsetWidth + 'px';
    const f = t => { if (!b.isConnected) return; const k = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - k, 3); b.textContent = k < 1 ? Math.round(n * e).toLocaleString('ru-RU') : s; if (k < 1) requestAnimationFrame(f) }; requestAnimationFrame(f);
    setTimeout(() => { if (b.isConnected) b.textContent = s }, D + 400);
  }

  /* ---------- план: только что сделанный шаг получает галочку на глазах ---------- */
  const nick = () => { try { return (localStorage.getItem('dv_nick') || '').toLowerCase() } catch (e) { return '' } };
  function plan(pl) {
    const n = $$('li.ok', pl).length, all = pl.classList.contains('all'), K = 'fxpl:' + nick(), day = new Date().toDateString(), v = day + '|' + (all ? 99 : n); let old = '';
    try { old = sessionStorage.getItem(K) || ''; sessionStorage.setItem(K, v) } catch (e) { }
    if (off() || !old || old === v || !old.startsWith(day)) return;
    if (all) { const im = $('.vk-plall img', pl); if (im) go(im, [{ transform: 'scale(.4) rotate(-14deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, delay: 200, easing: POP }); return }
    const was = +old.split('|')[1] || 0; if (n <= was) return;
    const ok = $$('li.ok', pl).slice(-(n - was)); ok.forEach((li, i) => {
      const c = $('.c', li), p = $('path', c), d = 420 + i * 140; go(c, [{ transform: 'scale(.4)' }, { transform: 'none' }], { duration: 420, delay: d, easing: POP });
      if (p) { const len = p.getTotalLength(); p.style.strokeDasharray = len; const a = go(p, [{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 300, delay: d + 120 }); if (a) a.onfinish = () => { p.style.strokeDasharray = '' } }
      setTimeout(() => { if (c.isConnected) burst(c, ['#ffce00', '#1fa055', '#e0301e']) }, d + 160);
    });
  }

  /* ---------- искры и конфетти ---------- */
  function burst(el, cols) {
    if (off()) return; const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; if (y < 0 || y > innerHeight || !r.width) return;
    for (let i = 0; i < 8; i++) {
      const d = document.createElement('i'), a = i / 8 * 6.283 + .3, R = 24 + (i % 3) * 8; d.className = 'fx-dot'; d.style.cssText = `left:${x}px;top:${y}px;background:${cols[i % cols.length]}`; document.body.append(d);
      const an = go(d, [{ transform: 'scale(.2)', opacity: 1 }, { transform: `translate(${Math.cos(a) * R}px,${Math.sin(a) * R}px) scale(1)`, opacity: 1, offset: .6 }, { transform: `translate(${Math.cos(a) * R * 1.25}px,${Math.sin(a) * R * 1.25 + 6}px) scale(0)`, opacity: 0 }], { duration: 520 }); if (an) an.onfinish = () => d.remove(); else d.remove();
    }
  }
  let CV = 0;
  function confetti() {
    if (off() || CV) return; CV = 1; const c = document.createElement('canvas'); c.id = 'fx-cv'; c.setAttribute('aria-hidden', 'true'); document.body.append(c);
    const k = Math.min(2, devicePixelRatio || 1), W = c.width = innerWidth * k, H = c.height = innerHeight * k, g = c.getContext('2d'), C = ['#ffce00', '#e0301e', '#1fa055', '#3b6fd8', '#ff9a3d'], h0 = location.hash;
    const P = Array.from({ length: innerWidth < 700 ? 70 : 120 }, (_, i) => { const L = i % 2, a = (L ? -2.05 : -1.09) + (Math.random() - .5) * .75, v = (.75 + Math.random() * .75) * H * 1.15; return { x: L ? W * 1.02 : -W * .02, y: H * .72, vx: Math.cos(a) * v * .62, vy: Math.sin(a) * v, r: Math.random() * 6, w: (Math.random() - .5) * 14, s: (6 + Math.random() * 6) * k, c: C[i % 5] } });
    let t0 = performance.now(), pt = t0; const end = () => { c.remove(); CV = 0 };
    const f = t => { const dt = Math.min(.033, (t - pt) / 1000), T = (t - t0) / 1000; pt = t; if (T > 2.6 || location.hash !== h0) return end(); g.clearRect(0, 0, W, H); g.globalAlpha = T > 2 ? (2.6 - T) / .6 : 1;
      for (const p of P) { p.vy += H * 1.5 * dt; p.vx *= 1 - 1.1 * dt; if (p.vy > H * .42) p.vy = H * .42; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.w * dt; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.scale(1, Math.cos(p.r * 1.7)); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s * .3, p.s, p.s * .6); g.restore() } requestAnimationFrame(f) };
    requestAnimationFrame(f);
  }

  /* ---------- Пип: подпрыгивает по нажатию и говорит короткую фразу ---------- */
  const SAY = [['Los geht’s!', 'Поехали!'], ['Weiter so!', 'Так держать!'], ['Du schaffst das!', 'У тебя получится!'], ['Super!', 'Отлично!'], ['Schön, dass du da bist!', 'Хорошо, что ты здесь!']]; let si = 0, sT = 0;
  const hop = (el, k) => el && !off() && go(el, [{ transform: 'none' }, { transform: 'scale(1.06,.9)', offset: .18 }, { transform: `translateY(${-14 * k}px) scale(.96,1.06) rotate(-4deg)`, offset: .48 }, { transform: 'scale(1.05,.94)', offset: .8 }, { transform: 'none' }], { duration: 560, easing: 'ease-in-out' });
  let hT = 0; const hopLater = () => { clearTimeout(hT); hT = setTimeout(() => { const b = $('.vk-nfb'), n = $('.vk-nbd'); if (/^#?$/.test(location.hash) && n && !n.hidden && b && b.offsetHeight) hop(b, .55) }, 1900) };
  document.addEventListener('click', e => {
    const im = e.target.closest && e.target.closest('.vk-hcard .vk-psay>img'); if (!im) return; hop(im, 1);
    const h = $('.vk-hcard .vk-hint'); if (!h) return; if (!h.dataset.t) { h.dataset.t = h.textContent; h.style.minHeight = h.offsetHeight + 'px' } const s = SAY[si++ % SAY.length]; h.textContent = `${s[0]} ${s[1]}`; clearTimeout(sT); sT = setTimeout(() => { h.textContent = h.dataset.t; delete h.dataset.t; h.style.minHeight = '' }, 2600);
  });

  /* ---------- вкладки: плашка переезжает к выбранной ---------- */
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.tabs button'), T = b && b.closest('.tabs'), o = T && $('.on', T); if (!o || o === b || off() || $('.fx-pill', T)) return;
    const a = [o.offsetLeft, o.offsetTop, o.offsetWidth, o.offsetHeight];
    requestAnimationFrame(() => {
      const n = T.isConnected && $('.on', T); if (!n || n === o) return; const z = [n.offsetLeft, n.offsetTop, n.offsetWidth, n.offsetHeight], i = document.createElement('i'), px = q => ({ left: q[0] + 'px', top: q[1] + 'px', width: q[2] + 'px', height: q[3] + 'px' });
      i.className = 'fx-pill'; Object.assign(i.style, px(z)); T.classList.add('fx-mv'); T.prepend(i); const end = () => { i.remove(); T.classList.remove('fx-mv') }, an = go(i, [px(a), px(z)], { duration: 240 }); if (an) an.onfinish = an.oncancel = end; else end();
    });
  }, true);

  /* ---------- наблюдение: новый экран, карточка плана, ответ, счётчики ---------- */
  function start() {
    const app = $('#app'); if (!app) return;
    let q = null;
    new MutationObserver(ms => {
      let kids = false;
      for (const m of ms) {
        if (m.type === 'childList') { if (m.target === app) kids = true; m.addedNodes.forEach(n => { if (n.nodeType !== 1) return; const p = n.matches('.vk-pl:not(.wait)') ? n : $('.vk-pl:not(.wait)', n); if (p && !p.dataset.fx) { p.dataset.fx = 1; plan(p) } const ok = n.matches('.vk-okline') ? n : $('.vk-okline', n); if (ok) setTimeout(confetti, 160) }) }
        else if (m.target.classList && m.target.classList.contains('right') && m.target.matches('.opt') && !/(^|\s)right(\s|$)/.test(m.oldValue || '')) { if (!q) { q = []; setTimeout(() => { const L = [...new Set(q)]; q = null; if (L.length === 1 && !(L[0].parentElement && $('.opt.wrong', L[0].parentElement))) burst($('kbd', L[0]) && $('kbd', L[0]).offsetHeight ? $('kbd', L[0]) : L[0], ['#1fa055', '#ffce00', '#7fdc9f']) }, 30) } q.push(m.target) }
      }
      if (kids) enter(app);
    }).observe(app, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    enter(app); { const p = $('.vk-pl:not(.wait)', app); if (p) { p.dataset.fx = 1; plan(p) } }
    const ring = () => {   /* новая зелёная часть кольца дорисовывается */
      const b = $('.vk-nfb'); if (!b) return setTimeout(ring, 800); let k = b.dataset.k || '';
      new MutationObserver(() => {
        const v = b.dataset.k || '', o = k; k = v; if (off() || !o || o.length !== v.length || o === v) return;
        requestAnimationFrame(() => $$('.sg', b).forEach((c, i) => { if (v[i] !== '1' || o[i] === '1') return; const L = c.getAttribute('stroke-dasharray').split(' ')[0]; go(c, [{ strokeDasharray: '0 100' }, { strokeDasharray: L + ' 100' }], { duration: 520, delay: 500 }) }));
        setTimeout(() => hop(b, .55), 700);
      }).observe(b, { attributes: true, attributeFilter: ['data-k'] });
    }; ring();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
