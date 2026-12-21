/* Terms & Disclaimer pages: switch the app's own translated legal text (en/hi/gu/tl). */
(function () {
  'use strict';
  var I18N = window.LEGAL_I18N; if (!I18N) return;
  var pills = Array.prototype.slice.call(document.querySelectorAll('.legal-lang .lang-pill'));
  var saved; try { saved = localStorage.getItem('hanarad-lang'); } catch (e) { /* ignore */ }

  function apply(code) {
    document.documentElement.lang = code;
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (el) {
      var v = I18N[code] && I18N[code][el.dataset.i18n]; if (v) el.textContent = v;
    });
    pills.forEach(function (p) { var on = p.dataset.lang === code; p.classList.toggle('active', on); p.setAttribute('aria-pressed', String(on)); });
    try { localStorage.setItem('hanarad-lang', code); } catch (e) { /* ignore */ }
  }
  pills.forEach(function (p) { p.addEventListener('click', function () { apply(p.dataset.lang); }); });
  if (saved && saved !== 'en' && I18N[saved]) apply(saved);
})();
