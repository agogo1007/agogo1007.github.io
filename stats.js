// Anonymous, cookie-less visit counter (GoatCounter). No personal data, no ads.
(function () {
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://gc.zgo.at/count.js';
  s.setAttribute('data-goatcounter', 'https://adhkari-wird.goatcounter.com/count');
  s.setAttribute('data-goatcounter-settings', JSON.stringify({ no_onload: true }));
  s.onload = function () {
    var standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    var twa = (document.referrer || '').indexOf('android-app://') === 0;
    var mode = twa ? 'app-apk' : standalone ? 'app-installed-pwa' : 'browser';
    window.goatcounter.count({ path: location.pathname || '/' });
    window.goatcounter.count({ path: 'mode-' + mode, title: 'Opened in: ' + mode, event: true });
  };
  document.head.appendChild(s);
  window.addEventListener('appinstalled', function () {
    var t = setInterval(function () {
      if (window.goatcounter && window.goatcounter.count) {
        clearInterval(t);
        window.goatcounter.count({ path: 'pwa-installed', title: 'PWA installed', event: true });
      }
    }, 500);
    setTimeout(function () { clearInterval(t); }, 15000);
  });
})();
