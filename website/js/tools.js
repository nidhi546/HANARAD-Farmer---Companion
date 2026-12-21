/* ─────────────────────────────────────────────────────────────────────────────
   Smart Tools — port of src/screens/SmartToolsScreen.js (same formulas & tables)
   EMI · Fertilizer · Seed · Land converter
   ───────────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';
  var H = window.HANARAD; if (!H) return;
  var $ = H.$, $$ = H.$$, esc = H.esc;
  var panels = $('#tool-panels'); if (!panels) return;

  // Tables copied from SmartToolsScreen.js
  var FERTILIZERS = [
    { name: 'Urea', N: 46, P: 0, K: 0 }, { name: 'DAP', N: 18, P: 46, K: 0 }, { name: 'MOP', N: 0, P: 0, K: 60 },
    { name: 'NPK 12-32-16', N: 12, P: 32, K: 16 }, { name: 'NPK 10-26-26', N: 10, P: 26, K: 26 }, { name: 'SSP', N: 0, P: 16, K: 0 }
  ];
  var CROPS = [
    { name: 'Cotton', row: 60, plant: 60, hole: 2, wt: 10 }, { name: 'Groundnut', row: 30, plant: 10, hole: 1, wt: 0.5 },
    { name: 'Wheat', row: 22, plant: 5, hole: 1, wt: 0.04 }, { name: 'Bajra', row: 45, plant: 15, hole: 2, wt: 0.01 },
    { name: 'Cumin', row: 30, plant: 10, hole: 1, wt: 0.003 }, { name: 'Custom', row: null, plant: null, hole: 1, wt: null }
  ];
  var UNITS = ['Bigha', 'Acre', 'Hectare', 'Sq Ft', 'Sq Meter', 'Guntha'];
  var TO_SQM = { 'Bigha': 2508.38, 'Acre': 4046.86, 'Hectare': 10000, 'Sq Ft': 0.0929, 'Sq Meter': 1, 'Guntha': 101.17 };

  var inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
  var num = new Intl.NumberFormat('en-IN');

  function field(id, label, unit, ph, opts) {
    opts = opts || {};
    return '<div class="field unit-field"><label for="' + id + '">' + label + '</label>' +
      '<input id="' + id + '" name="' + id + '" type="number" inputmode="decimal" min="0" step="any" placeholder="' + ph + '"' + (opts.value ? ' value="' + opts.value + '"' : '') + ' />' +
      (unit ? '<span class="unit" aria-hidden="true">' + unit + '</span>' : '') +
      '<p class="field-error" data-for="' + id + '" hidden></p></div>';
  }
  function actions() {
    return '<div class="tool-actions"><button class="btn btn-primary" type="submit"><span class="btn-label">Calculate</span></button>' +
      '<button class="btn btn-outline" type="reset">Reset</button></div><div class="result-slot" aria-live="polite"></div>';
  }
  function row(label, value, primary) { return '<div class="result-row' + (primary ? ' primary' : '') + '"><span>' + label + '</span><b>' + value + '</b></div>'; }
  function chips(name, items, active) {
    return '<div class="chips" role="group">' + items.map(function (n, i) {
      return '<button type="button" class="chip" data-chip="' + name + '" data-i="' + i + '" aria-pressed="' + (i === active) + '">' + esc(n) + '</button>';
    }).join('') + '</div>';
  }

  var TEMPLATES = {
    emi: function () {
      return '<p class="tool-desc">Calculate monthly loan repayment for tractor, equipment or crop loans.</p><div class="row">' +
        field('emi-p', 'Loan amount', '₹', 'e.g. 100000') + field('emi-r', 'Annual interest rate', '%', 'e.g. 7') + field('emi-n', 'Loan duration', 'months', 'e.g. 36') + '</div>' + actions();
    },
    fertilizer: function () {
      return '<p class="tool-desc">Calculate the quantity of fertilizer needed from your crop\'s nutrient requirement per acre.</p>' +
        field('fe-a', 'Field size', 'acres', 'e.g. 2') + '<span class="label-sm">Select fertilizer</span>' +
        chips('fert', FERTILIZERS.map(function (f) { return f.name; }), 0) +
        '<span class="label-sm">Nutrient required per acre</span><div class="row">' +
        field('fe-n', 'N', 'kg', 'e.g. 40') + field('fe-p', 'P', 'kg', 'e.g. 20') + field('fe-k', 'K', 'kg', 'e.g. 20') + '</div>' + actions();
    },
    seed: function () {
      return '<p class="tool-desc">Estimate seed quantity for your field size and crop spacing.</p>' + field('se-a', 'Field size', 'acres', 'e.g. 1') +
        '<span class="label-sm">Select crop</span>' + chips('crop', CROPS.map(function (c) { return c.name; }), 0) +
        '<div class="row" id="se-custom" hidden>' + field('se-row', 'Row spacing', 'cm', 'e.g. 45') + field('se-plant', 'Plant spacing', 'cm', 'e.g. 15') + field('se-wt', 'Seed weight', 'g', 'e.g. 0.5') + '</div>' +
        field('se-hole', 'Seeds per hole', 'seeds', '1', { value: CROPS[0].hole }) + actions();
    },
    land: function () {
      return '<p class="tool-desc">Convert land area between bigha, acre, hectare, sq ft, sq metre and guntha.</p>' +
        field('la-v', 'Enter area', '', 'e.g. 2.5') + '<span class="label-sm">Convert from</span>' + chips('unit', UNITS, 0) + actions();
    }
  };

  var state = { fert: 0, crop: 0, unit: 0 };

  // Number helpers
  function read(id) { var el = $('#' + id); return el ? el.value.trim() : ''; }
  function err(form, id, msg) {
    var p = $('[data-for="' + id + '"]', form), el = $('#' + id, form);
    if (p) { p.textContent = msg; p.hidden = !msg; }
    if (el) { el.classList.toggle('invalid', !!msg); if (msg) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid'); }
    return !msg;
  }
  /** Returns the number, 0 for an empty optional field, or null (and shows an error) when invalid. */
  function positive(form, id, label, required) {
    var v = read(id), n = parseFloat(v);
    if (v === '') { if (required) { err(form, id, label + ' is required.'); return null; } err(form, id, ''); return 0; }
    if (!isFinite(n) || n < 0) { err(form, id, label + ' must be a positive number.'); return null; }
    if (required && n === 0) { err(form, id, label + ' must be greater than zero.'); return null; }
    err(form, id, ''); return n;
  }
  function show(form, html) { $('.result-slot', form).innerHTML = html ? '<div class="result">' + html + '</div>' : ''; }

  var CALC = {
    emi: function (f) {
      // Interest rate may legitimately be 0 (the app handles R === 0), so it is optional.
      var P = positive(f, 'emi-p', 'Loan amount', true), r = positive(f, 'emi-r', 'Interest rate', false), N = positive(f, 'emi-n', 'Duration', true);
      if (P === null || r === null || N === null) return show(f, '');
      var R = r / 12 / 100, emi = R === 0 ? P / N : (P * R * Math.pow(1 + R, N)) / (Math.pow(1 + R, N) - 1), total = emi * N;
      show(f, row('Monthly EMI', '₹ ' + inr.format(emi), true) + row('Total payment', '₹ ' + num.format(Math.round(total))) + row('Total interest', '₹ ' + num.format(Math.round(total - P))));
    },
    fertilizer: function (f) {
      var a = positive(f, 'fe-a', 'Field size', false), nR = positive(f, 'fe-n', 'N', false), pR = positive(f, 'fe-p', 'P', false), kR = positive(f, 'fe-k', 'K', false);
      if (a === null || nR === null || pR === null || kR === null) return show(f, '');
      a = a || 1; // the app treats an empty field size as 1 acre
      if (!nR && !pR && !kR) { err(f, 'fe-n', 'Enter at least one nutrient (N, P or K).'); return show(f, ''); }
      var fz = FERTILIZERS[state.fert], out = [];
      if (fz.N > 0 && nR > 0) out.push([fz.name + ' (N)', (nR / (fz.N / 100) * a).toFixed(1)]);
      if (fz.P > 0 && pR > 0) out.push([fz.name + ' (P)', (pR / (fz.P / 100) * a).toFixed(1)]);
      if (fz.K > 0 && kR > 0) out.push([fz.name + ' (K)', (kR / (fz.K / 100) * a).toFixed(1)]);
      if (!out.length) return show(f, '<p class="tool-desc" style="margin:12px 0">' + esc(fz.name) + ' (N ' + fz.N + '% · P ' + fz.P + '% · K ' + fz.K + '%) does not supply the nutrients you entered. Pick a different fertilizer.</p>');
      show(f, out.map(function (o, i) { return row(esc(o[0]), o[1] + ' kg', i === 0); }).join(''));
    },
    seed: function (f) {
      var c = CROPS[state.crop], a = positive(f, 'se-a', 'Field size', true), ok = a !== null;
      var rs = c.row, ps = c.plant, sw = c.wt;
      if (c.row === null) {
        rs = positive(f, 'se-row', 'Row spacing', true); ps = positive(f, 'se-plant', 'Plant spacing', true); sw = positive(f, 'se-wt', 'Seed weight', false);
        ok = ok && rs !== null && ps !== null && sw !== null;
      }
      var sh = positive(f, 'se-hole', 'Seeds per hole', false); if (sh === null) ok = false;
      if (!ok) return show(f, '');
      var plants = (a * 4047) / ((rs / 100) * (ps / 100)), seeds = plants * (sh || 1), kg = sw ? (seeds * sw) / 1000 : null;
      show(f, row('Total plants', num.format(Math.ceil(plants)), true) + row('Total seeds', num.format(Math.ceil(seeds))) + (kg !== null ? row('Seed required', kg.toFixed(2) + ' kg') : ''));
    },
    land: function (f) {
      var v = positive(f, 'la-v', 'Area', true); if (v === null) return show(f, '');
      var from = UNITS[state.unit], sqm = v * TO_SQM[from];
      show(f, UNITS.filter(function (u) { return u !== from; }).map(function (u, i) {
        var r = sqm / TO_SQM[u];
        return row(u, r < 0.001 ? r.toFixed(6) : r > 10000 ? num.format(Math.round(r)) : r.toFixed(4), i === 0);
      }).join(''));
    }
  };

  // ── Build panels ──────────────────────────────────────────────────────────
  Object.keys(TEMPLATES).forEach(function (k, i) {
    var p = document.createElement('form');
    p.className = 'tool-panel'; p.id = 'panel-' + k; p.dataset.tool = k; p.noValidate = true;
    p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', 'tab-' + k);
    p.innerHTML = TEMPLATES[k](); p.hidden = i !== 0;
    panels.appendChild(p);
  });

  panels.addEventListener('submit', function (e) { e.preventDefault(); var f = e.target; CALC[f.dataset.tool](f); });
  panels.addEventListener('reset', function (e) {
    var f = e.target; setTimeout(function () {
      $$('.field-error', f).forEach(function (p) { p.hidden = true; }); $$('input', f).forEach(function (i) { i.classList.remove('invalid'); i.removeAttribute('aria-invalid'); });
      show(f, '');
    });
  });
  panels.addEventListener('click', function (e) {
    var c = e.target.closest('.chip[data-chip]'); if (!c) return;
    var f = c.closest('form'), key = { fert: 'fert', crop: 'crop', unit: 'unit' }[c.dataset.chip];
    state[key] = +c.dataset.i;
    $$('.chip', f).forEach(function (b) { b.setAttribute('aria-pressed', String(b === c)); });
    if (key === 'crop') {
      $('#se-custom', f).hidden = CROPS[state.crop].row !== null;
      // The app's table carries a recommended seeds-per-hole per crop but its screen never applies it;
      // pre-fill it here (still editable) so the result reflects the crop.
      $('#se-hole', f).value = CROPS[state.crop].hole;
    }
    // Recalculate if a result is already showing
    if ($('.result', f)) CALC[f.dataset.tool](f);
  });
  // Live-clear an error once the user edits the field
  panels.addEventListener('input', function (e) { var i = e.target; if (i.classList.contains('invalid')) { var f = i.closest('form'); err(f, i.id, ''); } });

  // ── Tabs (click + arrow keys) ─────────────────────────────────────────────
  var tabs = $$('#tool-tabs .tab');
  function select(tab, focus) {
    tabs.forEach(function (t) { var on = t === tab; t.classList.toggle('active', on); t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
    $$('.tool-panel', panels).forEach(function (p) { p.hidden = p.dataset.tool !== tab.dataset.tool; });
    if (focus) tab.focus();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { select(t); });
    t.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
      e.preventDefault(); select(tabs[(i + d + tabs.length) % tabs.length], true);
    });
  });
})();
