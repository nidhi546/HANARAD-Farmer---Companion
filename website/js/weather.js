/* ─────────────────────────────────────────────────────────────────────────────
   Live weather — same data sources and alert thresholds as the app:
     • Open-Meteo forecast (src/api/powerApi.js → getOpenMeteoForecast)
     • NASA POWER daily point data (powerApi.js → getDailyData)
     • checkAlerts() thresholds (src/utils/helpers.js)
   Also fills the live weather card in the hero phone mockup.
   ───────────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';
  var H = window.HANARAD; if (!H || !H.data) return;
  var $ = H.$, esc = H.esc;

  var DEFAULT = { lat: 23.02, lon: 72.6, name: 'Ahmedabad', admin: 'Gujarat, India' }; // app default (LocationContext)
  var place = DEFAULT;
  var reqId = 0;

  // WMO weather codes → icon + label
  function wmo(code) {
    if (code === 0) return ['☀️', 'Clear sky'];
    if (code <= 2) return ['⛅', 'Partly cloudy'];
    if (code === 3) return ['☁️', 'Overcast'];
    if (code <= 48) return ['🌫️', 'Fog'];
    if (code <= 57) return ['🌦️', 'Drizzle'];
    if (code <= 67) return ['🌧️', 'Rain'];
    if (code <= 77) return ['❄️', 'Snow'];
    if (code <= 82) return ['🌧️', 'Rain showers'];
    if (code <= 86) return ['🌨️', 'Snow showers'];
    return ['⛈️', 'Thunderstorm'];
  }

  // Mirrors checkAlerts(maxTemp, rain, wind, minTemp) in src/utils/helpers.js
  function checkAlerts(maxTemp, rain, wind, minTemp) {
    var a = [];
    if (maxTemp > 42) a.push(['danger', 'heatWaveAlert']);
    if (maxTemp > 40) a.push(['danger', 'extremeHeatAlert']);
    if (rain > 50) a.push(['danger', 'heavyRainAlert']);
    if (minTemp < 4) a.push(['danger', 'frostAlert']);
    if (wind > 10) a.push(['warning', 'strongWindAlert']);
    if (maxTemp > 35) a.push(['warning', 'highTempAlert']);
    if (rain > 20) a.push(['warning', 'moderateRainAlert']);
    return a;
  }

  function fetchJson(url, ms) {
    var ctrl = new AbortController(), timer = setTimeout(function () { ctrl.abort(); }, ms || 15000);
    return fetch(url, { signal: ctrl.signal }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).finally(function () { clearTimeout(timer); });
  }
  function friendly(err) {
    if (err && err.name === 'AbortError') return 'The request timed out. Please check your connection and try again.';
    if (err && /HTTP 4\d\d/.test(err.message)) return 'The weather service rejected that request. Try a different place.';
    return 'Could not reach the weather service. Please check your internet connection and try again.';
  }

  var forecastUrl = function (lat, lon) {
    return 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon +
      '&current=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation,weather_code' +
      '&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,weathercode,wind_speed_10m_max,relative_humidity_2m_max&timezone=auto&forecast_days=7';
  };
  function ymd(d) { return d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2); }
  var nasaUrl = function (lat, lon) {
    var end = new Date(); end.setDate(end.getDate() - 2);
    var start = new Date(); start.setDate(start.getDate() - 12);
    return 'https://power.larc.nasa.gov/api/temporal/daily/point?parameters=T2M_MAX,T2M_MIN,PRECTOTCORR&community=AG&longitude=' +
      lon + '&latitude=' + lat + '&start=' + ymd(start) + '&end=' + ymd(end) + '&format=JSON';
  };

  // ── Hero phone: live card + the app's real module grid ────────────────────
  function renderPhoneModules() {
    var grid = $('#ph-grid'); if (!grid) return;
    grid.innerHTML = H.data.modules.slice(0, 6).map(function (m, i) {
      return '<div class="ph-mod" style="--i:' + i + ';background:' + m.bg + '"><i style="background:' + m.color + '25">' + m.icon + '</i><span>' + esc(m.label.en) + '</span></div>';
    }).join('');
    var g = $('#ph-greet'); if (g) { var h = new Date().getHours(); g.textContent = h < 12 ? 'Good Morning' : h < 17 ? 'Good Afternoon' : 'Good Evening'; }
  }
  function renderPhoneWeather(f, name) {
    var c = f.current, d = f.daily, w = wmo(c.weather_code != null ? c.weather_code : d.weathercode[0]);
    $('#ph-temp').textContent = Math.round(c.temperature_2m) + '°C';
    $('#ph-desc').textContent = w[1];
    $('#ph-icon').textContent = w[0];
    $('#ph-hum').textContent = Math.round(c.relative_humidity_2m) + '%';
    $('#ph-wind').textContent = Math.round(c.wind_speed_10m) + ' km/h';
    $('#ph-rain').textContent = (d.precipitation_sum[0] || 0).toFixed(1) + ' mm';
    $('#ph-loc').textContent = '📍 ' + name;
  }

  // ── Panel rendering ───────────────────────────────────────────────────────
  var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function renderPanel(f, p) {
    var c = f.current, d = f.daily, w = wmo(c.weather_code != null ? c.weather_code : d.weathercode[0]);
    $('#wx-place').textContent = '📍 ' + p.name + (p.admin ? ', ' + p.admin : '');
    $('#wx-temp').textContent = Math.round(c.temperature_2m) + '°C';
    $('#wx-desc').textContent = w[1] + ' · High ' + Math.round(d.temperature_2m_max[0]) + '° / Low ' + Math.round(d.temperature_2m_min[0]) + '°';
    $('#wx-icon').textContent = w[0];
    $('#wx-metrics').innerHTML = [
      ['Humidity', Math.round(c.relative_humidity_2m) + '%'], ['Wind', Math.round(c.wind_speed_10m) + ' km/h'],
      ['Rain today', (d.precipitation_sum[0] || 0).toFixed(1) + ' mm'], ['Max humidity', Math.round(d.relative_humidity_2m_max[0]) + '%']
    ].map(function (m) { return '<div><dt>' + m[0] + '</dt><dd>' + m[1] + '</dd></div>'; }).join('');

    // Days
    $('#wx-days').innerHTML = d.time.map(function (t, i) {
      var dt = new Date(t + 'T00:00:00'), ic = wmo(d.weathercode[i])[0];
      return '<div class="wx-day"><b>' + (i === 0 ? 'Today' : DOW[dt.getDay()]) + '</b><div class="e">' + ic + '</div><div class="hi">' +
        Math.round(d.temperature_2m_max[i]) + '°</div><div class="lo">' + Math.round(d.temperature_2m_min[i]) + '°</div><div class="rn">💧 ' + (d.precipitation_sum[i] || 0).toFixed(1) + ' mm</div></div>';
    }).join('');

    renderAlerts(d);
  }
  function renderAlerts(d) {
    var seen = {}, out = [];
    for (var i = 0; i < Math.min(3, d.time.length); i++) {
      var windMs = (d.wind_speed_10m_max[i] || 0) / 3.6; // Open-Meteo gives km/h; app thresholds are m/s
      checkAlerts(d.temperature_2m_max[i], d.precipitation_sum[i] || 0, windMs, d.temperature_2m_min[i]).forEach(function (a) {
        if (seen[a[1]]) return; seen[a[1]] = 1;
        out.push('<div class="wx-alert ' + a[0] + '">' + esc(H.data.alerts[a[1]].en) + ' <small>(' + (i === 0 ? 'today' : i === 1 ? 'tomorrow' : 'in 2 days') + ')</small></div>');
      });
    }
    $('#wx-alerts').innerHTML = out.length ? out.join('') : '<div class="wx-alert ok">✅ No weather alerts for the next 3 days.</div>';
  }

  function renderHistory(json) {
    var box = $('#wx-hist'), note = $('#wx-hist-note');
    var p = json && json.properties && json.properties.parameter;
    if (!p) throw new Error('no data');
    var days = Object.keys(p.T2M_MAX || {}).sort();
    var rows = days.map(function (k) { return { k: k, hi: p.T2M_MAX[k], lo: p.T2M_MIN[k], rain: p.PRECTOTCORR[k] }; })
      .filter(function (r) { return r.hi > -900 && r.lo > -900; }); // -999 = NASA fill value
    if (!rows.length) { box.innerHTML = '<p class="muted">NASA POWER has no data for this location and period yet.</p>'; return; }
    note.textContent = '(' + rows.length + ' days with data)';

    var W = 640, Ht = 220, pl = 34, pb = 26, pt = 12, n = rows.length, bw = (W - pl) / n;
    var maxRain = Math.max.apply(null, rows.map(function (r) { return Math.max(r.rain, 0); }).concat([5]));
    var tMax = Math.ceil(Math.max.apply(null, rows.map(function (r) { return r.hi; })) / 5) * 5;
    var tMin = Math.floor(Math.min.apply(null, rows.map(function (r) { return r.lo; })) / 5) * 5;
    var cH = Ht - pt - pb;
    var yT = function (v) { return pt + (1 - (v - tMin) / (tMax - tMin || 1)) * cH; };
    var yR = function (v) { return pt + (1 - Math.max(v, 0) / maxRain) * cH; };
    var xC = function (i) { return pl + bw * i + bw / 2; };
    var svg = '<svg viewBox="0 0 ' + W + ' ' + Ht + '" role="img" aria-label="Last days maximum and minimum temperature with rainfall bars">';
    for (var g = 0; g <= 4; g++) {
      var tv = tMin + (tMax - tMin) * g / 4, y = yT(tv);
      svg += '<line x1="' + pl + '" x2="' + W + '" y1="' + y + '" y2="' + y + '" stroke="var(--border)" stroke-dasharray="3 4"/><text x="' + (pl - 6) + '" y="' + (y + 4) + '" text-anchor="end" font-size="11" fill="var(--subtext)">' + Math.round(tv) + '°</text>';
    }
    rows.forEach(function (r, i) {
      var y = yR(r.rain);
      svg += '<rect class="bar" style="animation-delay:' + i * 50 + 'ms" x="' + (xC(i) - bw * 0.28) + '" y="' + y + '" width="' + bw * 0.56 + '" height="' + Math.max(Ht - pb - y, 0) + '" rx="4" fill="var(--info)" opacity=".35"><title>' + r.k + ': ' + r.rain.toFixed(1) + ' mm rain</title></rect>';
      svg += '<text x="' + xC(i) + '" y="' + (Ht - 8) + '" text-anchor="middle" font-size="10.5" fill="var(--subtext)">' + r.k.slice(6) + '</text>';
    });
    var line = function (key, col) {
      return '<path class="line-path" d="' + rows.map(function (r, i) { return (i ? 'L' : 'M') + xC(i).toFixed(1) + ' ' + yT(r[key]).toFixed(1); }).join(' ') + '" fill="none" stroke="' + col + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
        rows.map(function (r, i) { return '<circle cx="' + xC(i).toFixed(1) + '" cy="' + yT(r[key]).toFixed(1) + '" r="3.5" fill="' + col + '"><title>' + r.k + ': ' + r[key].toFixed(1) + '°C</title></circle>'; }).join('');
    };
    svg += line('hi', 'var(--danger)') + line('lo', 'var(--primary)') + '</svg>';
    box.innerHTML = svg + '<div class="legend"><span><i class="dot" style="background:var(--danger)"></i>Max °C</span><span><i class="dot" style="background:var(--primary)"></i>Min °C</span><span><i class="dot" style="background:var(--info);opacity:.5"></i>Rain (mm)</span></div>';
  }

  // ── Load a place ──────────────────────────────────────────────────────────
  function load(p, opts) {
    var id = ++reqId; place = p;
    var loading = $('#wx-loading'), body = $('#wx-body'), err = $('#wx-error');
    err.hidden = true;
    if (!opts || !opts.silent) { loading.hidden = false; body.hidden = true; }

    fetchJson(forecastUrl(p.lat, p.lon)).then(function (f) {
      if (id !== reqId) return;
      renderPhoneWeather(f, p.name);
      renderPanel(f, p);
      loading.hidden = true; body.hidden = false;
      $('#wx-hist').innerHTML = '<div class="wx-loading"><span class="spinner" aria-hidden="true"></span> Loading NASA data…</div>';
      $('#wx-hist-note').textContent = '';
      return fetchJson(nasaUrl(p.lat, p.lon), 25000).then(function (n) { if (id === reqId) renderHistory(n); })
        .catch(function () { if (id === reqId) $('#wx-hist').innerHTML = '<p class="muted">NASA POWER history is unavailable right now. The forecast above is unaffected.</p>'; });
    }).catch(function (e) {
      if (id !== reqId) return;
      loading.hidden = true;
      var phDesc = $('#ph-desc'); if (phDesc) phDesc.textContent = 'Weather unavailable offline';
      var t = $('#ph-temp'); if (t && t.querySelector('.skeleton')) t.textContent = '--°C';
      if (body.hidden) body.hidden = true;
      err.textContent = friendly(e); err.hidden = false;
    });
  }

  // ── Search (Open-Meteo geocoding) ─────────────────────────────────────────
  var form = $('#wx-form'), input = $('#wx-q'), list = $('#wx-results'), geoBtn = $('#wx-geo');
  function showErr(msg) { var e = $('#wx-error'); e.textContent = msg; e.hidden = !msg; }
  function busy(btn, on) { btn.classList.toggle('loading', on); btn.disabled = on; }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var q = input.value.trim(), btn = form.querySelector('button[type=submit]');
    list.hidden = true; showErr('');
    if (q.length < 2) { showErr('Type at least 2 letters of a city or village name.'); input.focus(); return; }
    busy(btn, true);
    fetchJson('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(q) + '&count=6&language=en&format=json', 10000)
      .then(function (r) {
        var hits = r.results || [];
        if (!hits.length) { showErr('No place found for “' + q + '”. Check the spelling or try a nearby town.'); return; }
        if (hits.length === 1) { choose(hits[0]); return; }
        list.innerHTML = hits.map(function (h, i) {
          return '<li><button type="button" data-i="' + i + '"><b>' + esc(h.name) + '</b><small>' + esc([h.admin1, h.country].filter(Boolean).join(', ')) + '</small></button></li>';
        }).join('');
        list.hidden = false;
        list._hits = hits;
        list.querySelector('button').focus();
      })
      .catch(function (e) { showErr(friendly(e)); })
      .finally(function () { busy(btn, false); });
  });
  list.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-i]'); if (!b) return;
    choose(list._hits[+b.dataset.i]);
  });
  function choose(h) {
    list.hidden = true; input.value = h.name;
    load({ lat: h.latitude, lon: h.longitude, name: h.name, admin: [h.admin1, h.country].filter(Boolean).join(', ') });
    H.toast('Showing weather for ' + h.name);
  }

  geoBtn.addEventListener('click', function () {
    showErr(''); list.hidden = true;
    if (!navigator.geolocation) { showErr('Your browser does not support location access. Search for a place instead.'); return; }
    busy(geoBtn, true);
    navigator.geolocation.getCurrentPosition(function (pos) {
      busy(geoBtn, false);
      var lat = +pos.coords.latitude.toFixed(3), lon = +pos.coords.longitude.toFixed(3);
      load({ lat: lat, lon: lon, name: 'Your location', admin: lat + '°, ' + lon + '°' });
    }, function (err) {
      busy(geoBtn, false);
      showErr(err && err.code === 1 ? 'Location permission was denied. You can still search for your place by name.' : 'Could not get your location. Search for your place by name instead.');
    }, { timeout: 12000, maximumAge: 300000 });
  });

  document.addEventListener('click', function (e) { if (!list.hidden && !e.target.closest('.wx-search, .wx-results')) list.hidden = true; });

  renderPhoneModules();
  // Load when the section nears the viewport (or immediately for the hero card).
  load(DEFAULT, { silent: false });
})();
