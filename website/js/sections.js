/* ─────────────────────────────────────────────────────────────────────────────
   Data-driven sections. Every record comes from data/app-data.js, which is
   generated from the app's own source (see tools/build-site.mjs).
   Mandi · Schemes · Disease library · Languages · FAQ · Helplines · Contact form
   ───────────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';
  var H = window.HANARAD; if (!H || !H.data) return;
  var D = H.data, $ = H.$, $$ = H.$$, esc = H.esc, t = H.t;
  var rupee = new Intl.NumberFormat('en-IN');

  // Staggered children get --d so cards cascade in when a list re-renders.
  function stagger(html, i) { return html.replace('<article', '<article style="--d:' + Math.min(i, 8) * 55 + 'ms"'); }
  var cap = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };

  // The app falls back to English where a locale lacks a string (e.g. hi.json has no scheme text).
  function untranslated(items, pick) {
    var l = H.lang(); if (l === 'en') return false;
    return items.every(function (x) { var o = pick(x); return !o[l] || o[l] === o.en; });
  }
  function note(id, show) {
    var el = $('#' + id); if (!el) return;
    var lang = D.languages.filter(function (x) { return x.code === H.lang(); })[0];
    el.hidden = !show; if (show) el.textContent = 'ℹ️ This content is not translated into ' + lang.sublabel + ' in the app yet, so it is shown in English.';
  }

  // ── Mandi Bhav ────────────────────────────────────────────────────────────
  var market = D.mandi[0].id;
  function marketName(m) { var l = H.lang(); return (l === 'gu' && m.nameGu) || (l === 'hi' && m.nameHi) || m.name; }
  function spark(trend, up) {
    var w = 200, h = 44, mn = Math.min.apply(null, trend), mx = Math.max.apply(null, trend), r = mx - mn || 1;
    var pts = trend.map(function (v, i) { return [(i / (trend.length - 1)) * w, h - 4 - ((v - mn) / r) * (h - 8)]; });
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    var col = up ? 'var(--success)' : 'var(--danger)', last = pts[pts.length - 1];
    return '<svg class="spark" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true"><path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/><circle cx="' + last[0] + '" cy="' + last[1] + '" r="3.5" fill="' + col + '"/></svg>';
  }
  function renderMandi() {
    $('#mandi-markets').innerHTML = D.mandi.map(function (m) {
      return '<button type="button" class="chip" role="tab" aria-selected="' + (m.id === market) + '" data-market="' + m.id + '">' + esc(marketName(m)) + '</button>';
    }).join('');
    var m = D.mandi.filter(function (x) { return x.id === market; })[0];
    $('#mandi-grid').innerHTML = m.crops.map(function (c, i) {
      var diff = c.price - c.prev, pct = (diff / c.prev) * 100, cls = diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat';
      return stagger('<article class="mandi-card"><div class="mandi-top"><span class="ico" aria-hidden="true">' + c.icon + '</span><h3>' + esc(c.name) + '</h3></div>' +
        '<div class="mandi-price">₹' + rupee.format(c.price) + ' <small>/ quintal</small></div>' +
        '<div class="delta ' + cls + '">' + (diff > 0 ? '▲' : diff < 0 ? '▼' : '–') + ' ₹' + rupee.format(Math.abs(diff)) + ' (' + Math.abs(pct).toFixed(1) + '%) vs previous</div>' +
        '<div class="mandi-range">7-day range ₹' + rupee.format(Math.min.apply(null, c.trend)) + ' – ₹' + rupee.format(Math.max.apply(null, c.trend)) + ' · ' + esc(m.district) + '</div>' +
        spark(c.trend, c.trend[c.trend.length - 1] >= c.trend[0]) + '</article>', i);
    }).join('');
  }
  $('#mandi-markets').addEventListener('click', function (e) {
    var b = e.target.closest('[data-market]'); if (!b) return; market = b.dataset.market; renderMandi();
  });

  // ── Government schemes ────────────────────────────────────────────────────
  var CAT = { all: ['📋', 'All'], income: ['💰', 'Income'], insurance: ['🛡️', 'Insurance'], credit: ['💳', 'Credit'], irrigation: ['💧', 'Irrigation'], subsidy: ['🧪', 'Subsidy'] };
  var cat = 'all';
  function renderSchemes() {
    $('#scheme-cats').innerHTML = D.schemeCategories.map(function (c) {
      return '<button type="button" class="chip" aria-pressed="' + (c === cat) + '" data-cat="' + c + '">' + CAT[c][0] + ' ' + CAT[c][1] + '</button>';
    }).join('');
    var list = D.schemes.filter(function (s) { return cat === 'all' || s.category === cat; });
    note('scheme-note', untranslated(D.schemes, function (x) { return x.title; }));
    $('#scheme-count').textContent = list.length + (list.length === 1 ? ' scheme' : ' schemes');
    $('#scheme-grid').innerHTML = list.map(function (s, i) {
      return stagger('<article class="scheme-card" style="--ac:' + s.accent + '"><div class="scheme-head"><span class="scheme-ico" aria-hidden="true">' + s.icon + '</span><div><span class="tag">' + CAT[s.category][1] + '</span><h3>' + esc(t(s.title)) + '</h3></div></div>' +
        '<p>' + esc(t(s.desc)) + '</p><div class="scheme-meta"><div><b>Benefit:</b> ' + esc(t(s.amount)) + '</div><div><b>Eligibility:</b> ' + esc(t(s.eligibility)) + '</div></div>' +
        '<a class="btn btn-outline" href="' + esc(s.link) + '" target="_blank" rel="noopener noreferrer">Official portal ↗</a></article>', i);
    }).join('');
  }
  $('#scheme-cats').addEventListener('click', function (e) {
    var b = e.target.closest('[data-cat]'); if (!b) return; cat = b.dataset.cat; renderSchemes();
  });

  // ── Disease library ───────────────────────────────────────────────────────
  var crop = 'all', openDisease = null;
  function diseaseName(d) { var l = H.lang(); return (l === 'hi' && d.nameHi) || (l === 'gu' && d.nameGu) || d.name; }
  function renderDiseases() {
    var crops = ['all'].concat(D.diseases.map(function (d) { return d.crop; }).filter(function (c, i, a) { return a.indexOf(c) === i; }));
    $('#disease-crops').innerHTML = crops.map(function (c) {
      return '<button type="button" class="chip" aria-pressed="' + (c === crop) + '" data-crop="' + c + '">' + (c === 'all' ? '📋 All crops' : cap(c)) + '</button>';
    }).join('');
    $('#disease-grid').innerHTML = D.diseases.filter(function (d) { return crop === 'all' || d.crop === crop; }).map(function (d, i) {
      var open = openDisease === d.id;
      return stagger('<article class="disease-card' + (open ? ' open' : '') + '"><button type="button" class="disease-btn" aria-expanded="' + open + '" aria-controls="dz-' + d.id + '" data-disease="' + d.id + '">' +
        '<span class="sev ' + d.severity + '">' + d.severity + ' severity</span><span class="chev" aria-hidden="true">⌄</span><h3>' + esc(diseaseName(d)) + '</h3><span class="disease-crop">' + esc(d.crop) + (diseaseName(d) !== d.name ? ' · ' + esc(d.name) : '') + '</span></button>' +
        '<div class="disease-more" id="dz-' + d.id + '"><div><div class="disease-body"><h4>Symptoms</h4><p>' + esc(d.symptoms) + '</p><h4>Treatment</h4><ul>' +
        d.treatments.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul><h4>Common medicines</h4><div>' +
        d.medicines.map(function (x) { return '<span class="med">' + esc(x) + '</span>'; }).join('') + '</div><h4>Prevention</h4><p>' + esc(d.prevention) + '</p></div></div></div></article>', i);
    }).join('');
  }
  $('#disease-crops').addEventListener('click', function (e) {
    var b = e.target.closest('[data-crop]'); if (!b) return; crop = b.dataset.crop; renderDiseases();
  });
  $('#disease-grid').addEventListener('click', function (e) {
    var b = e.target.closest('[data-disease]'); if (!b) return;
    var card = b.closest('.disease-card'), willOpen = !card.classList.contains('open');
    $$('.disease-card.open').forEach(function (c) { c.classList.remove('open'); $('.disease-btn', c).setAttribute('aria-expanded', 'false'); });
    card.classList.toggle('open', willOpen); b.setAttribute('aria-expanded', String(willOpen));
    openDisease = willOpen ? b.dataset.disease : null;
  });

  // ── Languages ─────────────────────────────────────────────────────────────
  function renderLangs() {
    $('#langs-grid').innerHTML = D.languages.map(function (l, i) {
      return '<button type="button" class="lang-card reveal in' + (l.code === H.lang() ? ' active' : '') + '" style="--d:' + i * 60 + 'ms" data-lang="' + l.code + '" aria-pressed="' + (l.code === H.lang()) + '">' +
        '<div class="lang-name">' + esc(l.label) + '</div><div class="lang-sub">' + esc(l.sublabel) + '</div><div class="lang-sample">“' + esc(l.greeting) + '”</div><div class="lang-tag">' + esc(l.tagline) + '</div></button>';
    }).join('');
  }
  $('#langs-grid').addEventListener('click', function (e) {
    var b = e.target.closest('[data-lang]'); if (!b) return;
    var l = D.languages.filter(function (x) { return x.code === b.dataset.lang; })[0];
    H.setLang(l.code); H.toast('Schemes, market, diseases and FAQ are now in ' + l.sublabel);
  });

  // ── FAQ ───────────────────────────────────────────────────────────────────
  var openFaq = -1;
  function renderFaq() {
    note('faq-note', untranslated(D.faq, function (x) { return x.q; }));
    $('#faq').innerHTML = D.faq.map(function (f, i) {
      var o = i === openFaq;
      return '<div class="faq-item' + (o ? ' open' : '') + '"><button type="button" class="faq-q" aria-expanded="' + o + '" aria-controls="fa-' + i + '" data-faq="' + i + '"><span class="ico" aria-hidden="true">' + f.icon + '</span><span>' + esc(t(f.q)) + '</span><span class="chev" aria-hidden="true">⌄</span></button>' +
        '<div class="faq-a" id="fa-' + i + '" role="region"><div><p>' + esc(t(f.a)) + '</p></div></div></div>';
    }).join('');
  }
  $('#faq').addEventListener('click', function (e) {
    var b = e.target.closest('[data-faq]'); if (!b) return;
    var i = +b.dataset.faq; openFaq = openFaq === i ? -1 : i;
    $$('.faq-item', $('#faq')).forEach(function (el, j) { el.classList.toggle('open', j === openFaq); $('.faq-q', el).setAttribute('aria-expanded', String(j === openFaq)); });
  });

  // ── Government helplines (from the app's Expert Help screen) ──────────────
  function renderHelplines() {
    $('#helplines').innerHTML = D.helplines.map(function (h) {
      return '<div class="helpline"><h4>' + esc(t(h.name)) + '</h4><p>' + esc(t(h.desc)) + '</p>' +
        '<a href="tel:' + esc((h.tel || h.number).replace(/[^\d+]/g, '')) + '">📞 ' + esc(h.number) + '</a><small>' + esc(h.hours) + '</small></div>';
    }).join('');
  }

  // ── Contact form (opens the visitor's email client; nothing is stored) ────
  var form = $('#contact-form');
  function fe(id, msg) {
    var p = $('[data-for="' + id + '"]', form), el = $('#' + id); p.textContent = msg; p.hidden = !msg;
    el.classList.toggle('invalid', !!msg); if (msg) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid'); return !msg;
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('#cf-name').value.trim(), email = $('#cf-email').value.trim(), topic = $('#cf-topic').value, msg = $('#cf-msg').value.trim();
    var ok = [
      fe('cf-name', name.length < 2 ? 'Please enter your name.' : ''),
      fe('cf-email', !email ? 'Please enter your email address.' : !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? 'That email address does not look right.' : ''),
      fe('cf-msg', msg.length < 10 ? 'Please write at least 10 characters.' : '')
    ].every(Boolean);
    var status = $('#cf-status'); status.className = 'fine'; status.textContent = '';
    if (!ok) { var first = $('.invalid', form); if (first) first.focus(); return; }
    var btn = $('button[type=submit]', form); btn.classList.add('loading');
    var body = 'Name: ' + name + '\nEmail: ' + email + '\nTopic: ' + topic + '\n\n' + msg;
    var url = 'mailto:support@hanarad.app?subject=' + encodeURIComponent('[Website] ' + topic) + '&body=' + encodeURIComponent(body);
    setTimeout(function () {
      btn.classList.remove('loading');
      window.location.href = url;
      status.className = 'fine ok';
      status.textContent = '✓ Opening your email app. If nothing opens, write to support@hanarad.app directly.';
      H.toast('Opening your email app…');
    }, 450);
  });
  form.addEventListener('input', function (e) { if (e.target.classList.contains('invalid')) fe(e.target.id, ''); });

  // ── Wire language changes and first render ────────────────────────────────
  function renderAll() { renderMandi(); renderSchemes(); renderDiseases(); renderLangs(); renderFaq(); renderHelplines(); }
  H.onLang(renderAll);
  renderAll();
})();
