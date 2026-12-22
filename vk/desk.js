/* 12.12: раскладка для ПК. Слева меню разделов, сверху поиск и профиль, главная в две колонки.
   Включается от 1000px (меню и верх) и от 1280px (правая колонка на главной). В заданиях и уроках меню скрыто, как нижняя панель на телефоне. На телефоне ничего не меняет.
   Свой код не трогает vk.js: читает готовую нижнюю навигацию (.vk-nav) и переставляет блоки главной. */
(() => {
  'use strict';
  const W1 = matchMedia('(min-width:1000px)'), W2 = matchMedia('(min-width:1280px)');
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nick = () => { try { return typeof NICK === 'string' ? NICK : '' } catch (e) { return '' } };
  const ru = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c;
  const NAVI = [['home', '', 'img/ui_home.webp', 'Главная'], ['games', 'vk-games', 'img/ui_games.webp', 'Игры'], ['vk', 'vk', 'img/ic_pipbook.webp', 'Курс'], ['news', 'vk-news', 'img/ui_news.webp', 'Новости'], ['dict', 'dict', 'img/ic_pipdict.webp', 'Словарь'], ['me', 'me', 'img/ui_profile.webp', 'Профиль']];
  const cur = h => h === '' || /^(lv-|ex-|s-\d|e-\d)/.test(h) ? 'home' : /^gc?-[a-z]/.test(h) || /^vk-(games|verb)/.test(h) ? 'games' : /^vk-news/.test(h) ? 'news' : h === 'dict' || /^vk-w/.test(h) ? 'dict' : /^(me|friends|pro|mail)/.test(h) ? 'me' : /^vk($|-)/.test(h) ? 'vk' : '';
  /* блоки главной, которые уходят в правую колонку, по порядку */
  const RIGHT = ['a.vk-wcb', '.vk-newsec', '#nwtile', 'a.vk-gmb'];
  let side, top;

  const css = document.createElement('style');
  css.textContent = `
#dk-side,#dk-top{display:none}
body.dk{padding-left:264px}
body.dk .vk-nav{display:none!important}
body.dk #dk-side{position:fixed;z-index:40;left:0;top:0;bottom:0;width:264px;box-sizing:border-box;display:flex;flex-direction:column;gap:20px;padding:24px 20px;overflow-y:auto;background:#f3eee2;box-shadow:inset -2px 0 0 var(--line)}
#dk-side .dk-logo{display:block;align-self:flex-start;margin:4px 0 4px 8px}
#dk-side .dk-logo img{display:block;height:34px;width:auto}
#dk-side .dk-nav{display:grid;gap:4px}
#dk-side .dk-nav a{display:flex;align-items:center;gap:14px;height:52px;padding:0 14px;border-radius:16px;font-size:17px;font-weight:750;color:#4b463d;text-decoration:none}
#dk-side .dk-nav a img{width:30px;height:30px;object-fit:contain;filter:grayscale(1);opacity:.55}
#dk-side .dk-nav a:hover{background:rgba(255,255,255,.6)}
#dk-side .dk-nav a.on{background:var(--panel);color:var(--text);font-weight:850;box-shadow:inset 0 0 0 2px var(--line),0 4px 0 var(--line)}
#dk-side .dk-nav a.on img{filter:none;opacity:1}
#dk-side .dk-go{display:flex;align-items:center;gap:12px;width:100%;padding:10px 14px 10px 10px;border:0;border-radius:18px;background:#f5d35c;box-shadow:0 4px 0 #d4a72c;font:inherit;color:var(--text);text-align:left;cursor:pointer;transition:transform .08s,box-shadow .08s}
#dk-side .dk-go:active{transform:translateY(4px);box-shadow:0 0 0 #d4a72c}
#dk-side .dk-go img{width:48px;height:48px;flex:none}
#dk-side .dk-go b{display:block;font-size:16px;font-weight:850;line-height:1.15}
#dk-side .dk-go small{display:block;margin-top:2px;font-size:13px;font-weight:650;color:#5b4a12}
#dk-side .dk-pro{margin-top:auto;display:block;padding:16px;border-radius:20px;background:var(--gold-bg);box-shadow:inset 0 0 0 2px var(--gold-edge);color:var(--text);text-decoration:none}
#dk-side .dk-pro[hidden]{display:none}
#dk-side .dk-pr{display:flex;align-items:flex-start;gap:8px}
#dk-side .dk-pr b{font-size:17px;font-weight:850;line-height:1.2}
#dk-side .dk-pr img{width:64px;height:auto;flex:none;margin:-4px -4px 0 auto}
#dk-side .dk-pp{display:block;margin:8px 0 14px;font-size:14px;line-height:1.35;color:#5b4a12}
#dk-side .dk-pro .btn{display:flex;width:100%;box-sizing:border-box}
#dk-side .dk-pro.wel{background:#151412;color:#f6f1e6;box-shadow:0 4px 0 #3a3835}
#dk-side .dk-pro.wel .dk-pp{color:#b5ad9d;margin:10px 0 14px}
#dk-side .dk-pro.wel .btn{background:#ffce00;color:#151412;box-shadow:0 4px 0 #b89400}
#dk-side .dk-wc{display:flex;align-items:center;gap:4px;margin-top:12px;font-variant-numeric:tabular-nums}
#dk-side .dk-wc[hidden]{display:none}
#dk-side .dk-wc i{flex:1;font-style:normal;padding:9px 0;border-radius:10px;background:#1f1d1a;box-shadow:inset 0 0 0 1px #2e2b26;color:#ffce00;font-size:22px;font-weight:900;line-height:1;text-align:center}
#dk-side .dk-wc em{font-style:normal;font-weight:900;color:#8b8475}
body.dk #app #pro-wel{display:none}
body.dk #dk-top{display:flex;align-items:center;gap:16px;height:76px;box-sizing:border-box;padding:0 max(16px,calc((100% - 1176px)/2 + 16px));box-shadow:inset 0 -2px 0 var(--line)}
#dk-top .dk-search{position:relative;flex:0 1 440px;display:flex;align-items:center;gap:10px;height:48px;padding:0 16px;border-radius:16px;background:var(--panel);box-shadow:inset 0 0 0 2px var(--line)}
#dk-top .dk-search:focus-within{box-shadow:inset 0 0 0 2px var(--blue)}
#dk-top .dk-search svg{flex:none;width:20px;height:20px;fill:none;stroke:var(--muted);stroke-width:2.4;stroke-linecap:round}
#dk-top #dk-q{flex:1;min-width:0;height:44px;border:0;outline:0;background:none;font:inherit;font-size:16px;font-weight:650;color:var(--text)}
#dk-top #dk-q::placeholder{color:var(--muted)}
#dk-top #dk-res{position:absolute;z-index:45;left:0;right:0;top:56px;max-height:min(60vh,520px);overflow-y:auto;padding:8px;border-radius:16px;background:var(--panel);box-shadow:inset 0 0 0 2px var(--line),0 4px 0 var(--line)}
#dk-top #dk-res[hidden]{display:none}
#dk-top #dk-res a{display:block;padding:10px 12px;border-radius:12px;color:var(--text);text-decoration:none}
#dk-top #dk-res a:hover,#dk-top #dk-res a:focus-visible{background:var(--bg)}
#dk-top #dk-res b{display:block;font-size:15px;font-weight:800;line-height:1.25}
#dk-top #dk-res span{display:block;margin-top:2px;font-size:13px;color:var(--muted)}
#dk-top #dk-res p{margin:0;padding:10px 12px;font-size:14px;color:var(--muted)}
#dk-top .dk-sp{flex:1}
#dk-top .dk-me{display:flex;align-items:center;gap:10px;height:48px;padding:0 16px 0 6px;border-radius:16px;background:var(--panel);box-shadow:inset 0 0 0 2px var(--line);font-size:16px;font-weight:800;color:var(--text);text-decoration:none;max-width:240px}
#dk-top .dk-me img{width:36px;height:36px;flex:none}
#dk-top .dk-me b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
body.dk.dk-hp #app{padding-top:24px}
body.dk.dk-home #app{display:flow-root;max-width:1176px;padding-right:404px}
body.dk.dk-home #dk-r{float:right;width:340px;margin-right:-372px}
body.dk.dk-home #dk-r>:first-child{margin-top:0}
body.dk.dk-home #dk-r a.vk-wcb{flex-wrap:wrap;gap:14px;padding:16px;margin-top:0}
body.dk.dk-home #dk-r a.vk-wcb .grow{flex:1 1 0;min-width:0}
body.dk.dk-home #dk-r a.vk-wcb .t{font-size:19px}
body.dk.dk-home #dk-r{position:sticky;top:var(--dkt,88px)}
body.dk.dk-home #dk-r a.vk-wcb .btn{background:rgba(255,255,255,.7);box-shadow:0 3px 0 rgba(20,90,55,.22);color:#0d4a2c;display:flex;flex:1 1 100%;width:100%;box-sizing:border-box;min-height:46px;font-size:16px}
body.dk.dk-home #dk-r .nt-mast{font-size:30px}
body.dk.dk-home #dk-r .nt-body{flex-direction:column;gap:12px}
body.dk.dk-home #dk-r .nt-img{width:100%;max-width:none;aspect-ratio:16/9}
body.dk.dk-home #dk-r .nt-h{font-size:21px}
body.dk.dk-home #dk-r a.vk-gmb{margin-top:20px}
body.dk.dk-hp #app .vk-hdD .vk-hdt,body.dk.dk-hp #app .dk-hide{display:none!important}
`;
  document.head.append(css);

  function build() {
    side = document.createElement('aside'); side.id = 'dk-side'; side.setAttribute('aria-label', 'Меню сайта');
    side.innerHTML = `<a class="dk-logo" href="#" aria-label="JudioDeutsch, на главную"><img src="img/logo_jd.webp?v=1203b" alt="JudioDeutsch"></a>
<nav class="dk-nav" aria-label="Разделы">${NAVI.map(([k, h, im, t]) => `<a data-k="${k}" href="#${h}"><img src="${im}" alt="">${t}</a>`).join('')}</nav>
<button class="dk-go" type="button"><img src="img/pip_nav.webp?v=1203h" alt=""><span><b>Продолжить</b><small></small></span></button>
<a class="dk-pro" href="#pro" hidden><span class="dk-pr"><b>Вся библиотека без замков</b><img src="img/pip_normal.webp" alt=""></span><span class="dk-wc" data-wel hidden role="timer" aria-label="Осталось часов, минут и секунд"><i data-u="h">00</i><em>:</em><i data-u="m">00</i><em>:</em><i data-u="s">00</i></span><span class="dk-pp">Все задания экзаменов, карточки B1, B2 и C1, проверка письма</span><span class="btn primary">Подписка</span></a>`;
    document.body.append(side);
    const home = e => { e.preventDefault(); if (location.hash.length > 1) location.hash = ''; else scrollTo({ top: 0, behavior: 'smooth' }) };
    $('.dk-logo', side).onclick = home; $('[data-k="home"]', side).onclick = home;
    $('.dk-go', side).onclick = () => { const a = $('.vk-nav [data-t="go"]'); if (a) a.click(); else location.hash = 'vk-w' };

    top = document.createElement('div'); top.id = 'dk-top';
    top.innerHTML = `<div class="dk-search" role="search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/></svg><input id="dk-q" type="search" placeholder="Поиск по названию" autocomplete="off" aria-label="Поиск заданий по названию"><div id="dk-res" hidden></div></div><span class="dk-sp"></span><a class="dk-me" href="#me" aria-label="Мой профиль"><img src="img/ui_profile.webp" alt=""><b></b></a>`;
    const app = $('#app'); if (app && app.parentNode === document.body) document.body.insertBefore(top, app); else document.body.prepend(top);
    const q = $('#dk-q', top), res = $('#dk-res', top), shut = () => { res.hidden = true; res.innerHTML = '' };
    const sub = s => { try { return (s.lv === 'de' ? 'Einbürgerungstest' : LV[s.lv].code + ' ' + s.exam) + ' · ' + s.name } catch (e) { return s.name || '' } };
    q.oninput = () => {
      const v = q.value.trim().toLowerCase(); if (v.length < 2) { shut(); return }
      const out = []; try { for (const s of SECS) { for (const [id, t] of s.list) { if (t.toLowerCase().includes(v)) { out.push([s, id, t]); if (out.length >= 12) break } } if (out.length >= 12) break } } catch (e) { }
      res.innerHTML = out.length ? out.map(([s, id, t]) => `<a href="#e-${s.idx}-${id}"><b>${esc(t)}</b><span>${esc(sub(s))}</span></a>`).join('') : '<p>Ничего не нашлось</p>'; res.hidden = false;
    };
    q.onkeydown = e => { if (e.key === 'Escape') { q.value = ''; shut() } };
    document.addEventListener('click', e => { if (!res.hidden && !e.target.closest('.dk-search')) shut() });
    addEventListener('hashchange', () => { q.value = ''; shut() });
  }

  /* главная: правая колонка. Блоки приходят не сразу, поэтому порядок держим по списку RIGHT */
  function arrange() {
    const app = $('#app'); if (!app) return;
    const two = document.body.classList.contains('dk-home'); let r = $('#dk-r', app);
    if (document.body.classList.contains('dk-hp')) [...app.children].forEach(x => { if (x.matches('.search,#res') || (x.matches('.sec-title') && /поиск по названию/i.test(x.textContent))) x.classList.add('dk-hide') });
    if (!two) { if (r) { r = null; try { if (typeof route === 'function') route() } catch (e) { } } return }
    if (!r) { r = document.createElement('div'); r.id = 'dk-r'; app.prepend(r) } else if (app.firstElementChild !== r) app.prepend(r);
    /* колонка короче страницы: едет вместе с прокруткой и останавливается, когда виден её низ */
    if (!r._ro) { const r0 = r, fit = () => { if (!r0.isConnected) return removeEventListener('resize', fit); r0.style.setProperty('--dkt', Math.min(88, innerHeight - r0.offsetHeight - 24) + 'px') }; r._ro = new ResizeObserver(fit); r._ro.observe(r); addEventListener('resize', fit) }
    RIGHT.forEach((sel, i) => {
      const el = [...app.children].find(x => x !== r && x.matches(sel)); if (!el) return;
      el.dataset.dk = i; const after = [...r.children].find(x => +x.dataset.dk > i); r.insertBefore(el, after || null);
    });
  }

  function update() {
    const b = document.body, h = location.hash.slice(1), n = nick();
    const on = W1.matches && !!n && !b.classList.contains('vk-ob-on') && (b.classList.contains('vk-hasnav') || /^(pro|friends|mail)(-|$)/.test(h));
    if (on && !side) build();
    if (b.classList.contains('dk') !== on) b.classList.toggle('dk', on);
    const hp = on && h === '', two = hp && W2.matches;
    if (b.classList.contains('dk-hp') !== hp) b.classList.toggle('dk-hp', hp);
    if (b.classList.contains('dk-home') !== two) b.classList.toggle('dk-home', two);
    if (on) {
      const k = cur(h); side.querySelectorAll('.dk-nav a').forEach(a => { const o = a.dataset.k === k; a.classList.toggle('on', o); if (o) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current') });
      const lb = $('.vk-nav .vk-nfl'), bd = $('.vk-nav .vk-nbd'), due = bd && !bd.hidden ? parseInt(bd.textContent, 10) || 0 : 0;
      $('.dk-go b', side).textContent = (lb && lb.textContent.trim()) || 'Продолжить';
      const rs = ($('.vk-nav .vk-nf') || { dataset: {} }).dataset.rs; $('.dk-go small', side).textContent = rs ? rs : due ? `${ru(due, 'Остался', 'Осталось', 'Осталось')} ${due} ${ru(due, 'шаг', 'шага', 'шагов')} на сегодня` : 'Урок или карточки слов';
      let prem = true, wl = 0; try { const s = window.PRO && window.PRO.sub; if (s) { prem = s.until > Date.now(); wl = !prem && s.welcome > Date.now() ? s.welcome : 0 } } catch (e) { }
      $('.dk-pro', side).hidden = prem;
      const pc = $('.dk-pro', side); pc.classList.toggle('wel', !!wl); $('.dk-wc', side).hidden = !wl; $('.dk-pr img', side).src = wl ? 'img/pip_fire.webp' : 'img/pip_normal.webp';
      $('.dk-pr b', side).textContent = wl ? 'Весь сайт открыт' : 'Вся библиотека без замков';
      $('.dk-pp', side).textContent = wl ? 'Первые сутки без замков. Дальше по подписке' : 'Все задания экзаменов, карточки B1, B2 и C1, проверка письма';
      $('.dk-me b', top).textContent = n; try { if (wl && window.PRO.welTick) window.PRO.welTick() } catch (e) { }
    }
    arrange();
  }

  let t = 0; const soon = () => { clearTimeout(t); t = setTimeout(update, 30) };
  document.addEventListener('dv:view', soon); document.addEventListener('dv:sub', soon); addEventListener('hashchange', soon);
  W1.addEventListener('change', soon); W2.addEventListener('change', soon);
  const start = () => {
    new MutationObserver(soon).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    const app = $('#app'); if (app) new MutationObserver(() => { if (document.body.classList.contains('dk-hp')) arrange() }).observe(app, { childList: true });
    update(); setTimeout(update, 1500);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
