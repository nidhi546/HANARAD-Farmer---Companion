/* Video walkthrough: clickable chapters that seek the video and follow playback. */
(function () {
  'use strict';
  var v = document.getElementById('demo-video'), list = document.getElementById('chapters');
  if (!v || !list) return;
  var btns = Array.prototype.slice.call(list.querySelectorAll('.chapter'));
  var times = btns.map(function (b) { return parseFloat(b.dataset.t); });
  function mark(t) {
    var cur = -1; times.forEach(function (s, i) { if (t >= s - 0.2) cur = i; });
    btns.forEach(function (b, i) { b.classList.toggle('active', i === cur); if (i === cur) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  }
  btns.forEach(function (b) {
    b.addEventListener('click', function () {
      v.currentTime = parseFloat(b.dataset.t);
      var p = v.play(); if (p && p.catch) p.catch(function () { /* autoplay blocked: user can press play */ });
      mark(v.currentTime);
    });
  });
  v.addEventListener('timeupdate', function () { mark(v.currentTime); });
  v.addEventListener('error', function () { if (window.HANARAD) window.HANARAD.toast('The video could not be loaded.'); });
})();
