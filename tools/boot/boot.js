/* When the first load does not come (t-130). Source of the inline script in index.html: run tools/boot/make-boot.py after a change.
   Inline and first, because the game's own script may be the very thing that is missing. Plain old JavaScript: nothing compiles it.
   The screen says "press me" (#boot.boot-wait) when a file has failed, or when nothing has moved for a while.
   A press, or the network coming back, first asks whether the site answers, and only then loads the page again:
   without that question a child with no network would land on the browser's own error page. */
(function () {
  /** The game's script is one large file: on a slow line it is long at 0. Pictures come one by one. In ms. */
  var STILL_SCRIPT = 45000, STILL_PICTURES = 20000, ANSWER = 5000, LOOK = 5000, TURN = 1200, ONCE = 'kla.boot-again', PRESSED = 'kla.boot-pressed';
  var failed = false, trying = false, asked = false, still = false, last = '', since = Date.now();
  function part(id) { return document.getElementById(id); }
  function up() { var b = part('boot'); return b && !b.classList.contains('boot-done') ? b : null; }
  function show(name, on) { var b = part('boot'); if (b) b.classList.toggle(name, on); }
  /** The guide hops while the game loads: the hop ends on the ground before he turns to the button. */
  function wait() {
    if (asked || !up()) return;
    asked = true;
    var guide = document.querySelector('.boot-lantern');
    var now = function () { if (asked && up()) show('boot-wait', true); };
    if (!guide || getComputedStyle(guide).animationName === 'none') return now();
    guide.addEventListener('animationiteration', now, { once: true });
    setTimeout(now, 1500);
  }
  function go() { asked = still = false; show('boot-wait', false); }
  function progress() { var g = part('game'); return (g && g.getAttribute('data-boot-progress')) || ''; }
  /** Asks the site for this page. With a saved copy of the game there is no need to ask: it opens without a network. */
  function answers() {
    if (navigator.serviceWorker && navigator.serviceWorker.controller) return Promise.resolve(true);
    var stop = new AbortController(), timer = setTimeout(function () { stop.abort(); }, ANSWER);
    return fetch(location.href, { cache: 'no-store', signal: stop.signal }).then(function (r) { return r.ok; }, function () { return false; }).then(function (ok) { clearTimeout(timer); return ok; });
  }
  function again() {
    if (trying || !up()) return;
    var began = Date.now(), button = part('boot-again');
    trying = true;
    try { sessionStorage.setItem(PRESSED, '1'); } catch { /* it only means small missing pictures keep the game shut */ }
    show('boot-try', true);
    button.setAttribute('aria-busy', 'true');
    answers().then(function (ok) {
      if (ok && up()) return location.reload();
      // The arrow ends on a whole turn, and a "no" that comes at once is still seen as a try.
      setTimeout(function () {
        trying = false;
        show('boot-try', false);
        button.removeAttribute('aria-busy');
      }, TURN - (Date.now() - began) % TURN);
    });
  }
  /** By itself only once a visit: a file that is gone for good must not make the page load for ever. */
  function byItself() {
    try { if (sessionStorage.getItem(ONCE)) return; } catch { return; }
    if (trying || !failed || !up()) return;
    answers().then(function (ok) {
      if (!ok || trying || !up()) return;
      try { sessionStorage.setItem(ONCE, '1'); } catch { return; }
      location.reload();
    });
  }
  /** Noted even before the screen itself is parsed: this script stands above it. The tick shows the button then. */
  function fail() { failed = true; wait(); }
  window.__bootFail = fail;
  /** Part of a file came in: a slow line is not a standstill. (Not a way out of an error: only the next step is.) */
  window.__bootAlive = function () { since = Date.now(); if (still && !failed && !trying) go(); };
  addEventListener('error', function (e) {
    var t = e.target;
    // A file of the page itself (not a picture or a sound the game asks for), or the game's script stopped before the game was there.
    if (t && (t.tagName === 'SCRIPT' || t.tagName === 'LINK')) fail();
    // An error that did not matter: the load goes on, and the button goes with the next step after it.
    else if (t === window) { last = progress(); wait(); }
  }, true);
  addEventListener('online', byItself);
  // Out of sight a load may rest: that time does not count.
  document.addEventListener('visibilitychange', function () { since = Date.now(); });
  var tick = setInterval(function () {
    if (!up() && document.readyState !== 'loading') { clearInterval(look); return clearInterval(tick); }
    var now = progress();
    if (failed) wait();
    else if (now !== last) { last = now; since = Date.now(); if (!trying) go(); }
    else if (!document.hidden && !asked && Date.now() - since > (Number(now) > 0 ? STILL_PICTURES : STILL_SCRIPT)) { still = true; wait(); }
  }, 1000);
  var look = setInterval(byItself, LOOK);
  addEventListener('click', function (e) { if (e.target && e.target.closest && e.target.closest('#boot-again')) again(); });
})();
