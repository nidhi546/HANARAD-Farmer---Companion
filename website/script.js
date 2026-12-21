/* ─────────────────────────────────────────────────────────────────────────────
   HANARAD Farmer-Companion — core UI (theme, nav, animations, shared helpers)
   Feature scripts: js/weather.js · js/tools.js · js/sections.js · js/legal.js
   ───────────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  var root = document.documentElement;
  var DATA = window.HANARAD_DATA || null;
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  // ── Shared helpers exposed to the feature scripts ─────────────────────────
  var H = window.HANARAD = {
    data: DATA,
    $: $, $$: $$,
    reduceMotion: reduceMotion,
    esc: function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); },
    store: {
      get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
      set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
    }
  };

  // ── Toast ─────────────────────────────────────────────────────────────────
  var toastEl = $('#toast'), toastTimer;
  H.toast = function (msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 3200);
  };

  // ── Theme (light / dark) — same palettes as the app's THEME / DARK_THEME ──
  var themeBtn = $('#theme-toggle');
  function currentTheme() {
    return root.dataset.theme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  }
  function syncThemeBtn() { if (themeBtn) themeBtn.setAttribute('aria-pressed', String(currentTheme() === 'dark')); }
  if (themeBtn) {
    syncThemeBtn();
    themeBtn.addEventListener('click', function () {
      var next = currentTheme() === 'dark' ? 'light' : 'dark';
      root.dataset.theme = next;
      H.store.set('hanarad-theme', next);
      syncThemeBtn();
    });
  }

  // ── Navbar: scrolled state, progress bar, back-to-top, active link ────────
  var navbar = $('#navbar'), progress = $('#scroll-progress'), toTop = $('#to-top');
  var navLinks = $('#nav-links'), burger = $('#nav-hamburger');
  var sections = $$('main section[id]');
  var anchors = $$('.nav-links a[href^="#"]');
  var ticking = false;

  function onScroll() {
    var y = window.scrollY, max = document.documentElement.scrollHeight - window.innerHeight;
    if (navbar && !navbar.classList.contains('always')) navbar.classList.toggle('scrolled', y > 24 || !$('#home'));
    if (progress) progress.style.transform = 'scaleX(' + (max > 0 ? Math.min(y / max, 1) : 0) + ')';
    if (toTop) { toTop.hidden = false; toTop.classList.toggle('show', y > 700); }
    var line = y + (navbar ? navbar.offsetHeight : 70) + 80, current = '';
    sections.forEach(function (s) { if (s.offsetTop <= line) current = s.id; });
    anchors.forEach(function (a) { a.classList.toggle('active', a.getAttribute('href') === '#' + current); });
    ticking = false;
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();
  if (toTop) toTop.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); });

  // ── Mobile menu ───────────────────────────────────────────────────────────
  function setMenu(open) {
    if (!navLinks || !burger) return;
    navLinks.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', String(open));
  }
  if (burger && navLinks) {
    burger.addEventListener('click', function (e) { e.stopPropagation(); setMenu(!navLinks.classList.contains('open')); });
    navLinks.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
  }
  // Anchor navigation: content above a target can still grow while the smooth scroll runs
  // (async weather data), so re-align once the scroll has settled.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    var id = a && a.getAttribute('href'); if (!id || id.length < 2) return;
    var target = document.querySelector(id); if (!target) return;
    [900, 1800].forEach(function (ms) {
      setTimeout(function () {
        var off = target.getBoundingClientRect().top - (navbar ? navbar.offsetHeight : 70);
        if (Math.abs(off) > 12) window.scrollBy({ top: off, behavior: 'auto' });
      }, ms);
    });
  });
  if (burger && navLinks) {
    document.addEventListener('click', function (e) { if (!navbar.contains(e.target)) setMenu(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { setMenu(false); burger.focus(); } });
    window.addEventListener('resize', function () { if (window.innerWidth > 1080) setMenu(false); });
  }

  // ── Reveal on scroll (staggered) ──────────────────────────────────────────
  var revealObs = ('IntersectionObserver' in window) ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) { en.target.classList.add('in'); revealObs.unobserve(en.target); }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }) : null;

  H.observe = function (el) {
    if (!revealObs) { el.classList.add('in'); return; }
    revealObs.observe(el);
  };
  // Give siblings inside a grid a small stagger so cards cascade in.
  $$('.about-cards, .features-grid, .steps, .contact-grid').forEach(function (grid) {
    $$('.reveal', grid).forEach(function (el, i) { el.style.setProperty('--d', (i % 6) * 70 + 'ms'); });
  });
  $$('.reveal').forEach(H.observe);

  // ── Animated counters ─────────────────────────────────────────────────────
  if (DATA) {
    var live = { modules: DATA.modules.length, schemes: DATA.schemes.length };
    $$('[data-from]').forEach(function (el) {
      var n = live[el.dataset.from]; if (n) el.dataset.count = n;
    });
  }
  function runCounter(el) {
    var target = parseInt(el.dataset.count, 10); if (!target) return;
    if (reduceMotion) { el.textContent = target; return; }
    var t0 = null, dur = 1100;
    el.textContent = '0';
    requestAnimationFrame(function step(ts) {
      if (t0 === null) t0 = ts;
      var p = Math.min((ts - t0) / dur, 1);
      el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step); else el.textContent = target;
    });
  }
  if ('IntersectionObserver' in window) {
    var cObs = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { runCounter(e.target); cObs.unobserve(e.target); } });
    }, { threshold: 0.6 });
    $$('[data-count]').forEach(function (el) { cObs.observe(el); });
  }

  // ── Button ripple (micro-interaction) ─────────────────────────────────────
  document.addEventListener('pointerdown', function (e) {
    var btn = e.target.closest && e.target.closest('.btn');
    if (!btn || reduceMotion) return;
    var r = btn.getBoundingClientRect(), size = Math.max(r.width, r.height);
    var s = document.createElement('span');
    s.className = 'ripple';
    s.style.cssText = 'width:' + size + 'px;height:' + size + 'px;left:' + (e.clientX - r.left - size / 2) + 'px;top:' + (e.clientY - r.top - size / 2) + 'px';
    btn.appendChild(s);
    setTimeout(function () { s.remove(); }, 650);
  });

  // ── Shared content language (schemes, mandi, diseases, FAQ, legal) ────────
  var LANGS = DATA ? DATA.languages : [];
  var lang = H.store.get('hanarad-lang');
  if (!LANGS.some(function (l) { return l.code === lang; })) lang = 'en';
  var listeners = [];
  H.lang = function () { return lang; };
  H.onLang = function (fn) { listeners.push(fn); };
  H.t = function (obj) { return (obj && (obj[lang] || obj.en)) || ''; };
  H.setLang = function (code) {
    if (code === lang || !LANGS.some(function (l) { return l.code === code; })) return;
    lang = code; H.store.set('hanarad-lang', code);
    renderLangSwitches();
    listeners.forEach(function (fn) { fn(code); });
  };
  function renderLangSwitches() {
    $$('[data-lang-switch]').forEach(function (box) {
      box.innerHTML = LANGS.map(function (l) {
        return '<button type="button" class="lang-pill' + (l.code === lang ? ' active' : '') + '" data-lang="' + l.code + '" aria-pressed="' + (l.code === lang) + '">' + H.esc(l.label) + '</button>';
      }).join('');
    });
  }
  document.addEventListener('click', function (e) {
    var p = e.target.closest && e.target.closest('.lang-pill[data-lang]');
    if (p && !p.closest('.legal-lang')) H.setLang(p.dataset.lang);
  });
  renderLangSwitches();

  // ── Console branding ──────────────────────────────────────────────────────
  if (window.console && console.info) console.info('HANARAD Farmer-Companion — Smart Farming, Better Harvest');
})();
