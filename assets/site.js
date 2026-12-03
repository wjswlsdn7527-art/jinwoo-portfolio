(function () {
  var root = document.documentElement;
  var KEY = 'jw-motion';
  var motionOn = root.dataset.motion !== 'off';

  function $(id) { return document.getElementById(id); }
  function all(sel, el) { return [].slice.call((el || document).querySelectorAll(sel)); }
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInOut(t) { return t * t * (3 - 2 * t); }

  /* ── 움직임 켜기/끄기 ── */
  var motionBtn = $('motion');
  function applyMotion() {
    root.dataset.motion = motionOn ? 'on' : 'off';
    motionBtn.setAttribute('aria-pressed', motionOn ? 'true' : 'false');
    motionBtn.innerHTML = 'MOTION <b>' + (motionOn ? 'ON' : 'OFF') + '</b>';
  }
  applyMotion();
  motionBtn.addEventListener('click', function () {
    motionOn = !motionOn;
    try { localStorage.setItem(KEY, motionOn ? 'on' : 'off'); } catch (e) {}
    applyMotion();
    if (motionOn) revRun();
  });

  /* ── 사선 세그먼트 막대 ── */
  function build(el, n, redFrom) {
    var f = document.createDocumentFragment();
    for (var i = 0; i < n; i++) {
      var s = document.createElement('i');
      if (i >= redFrom) s.className = 'red';
      f.appendChild(s);
    }
    el.textContent = '';
    el.appendChild(f);
    return el.children;
  }
  function paint(segs, filled) {
    for (var i = 0; i < segs.length; i++) segs[i].classList.toggle('on', i < filled);
  }
  function blink(el) {
    var k = 0;
    clearInterval(el._blink);
    el._blink = setInterval(function () {
      el.classList.toggle('flash');
      if (++k >= 6) { clearInterval(el._blink); el.classList.remove('flash'); }
    }, 110);
  }

  /* ── 상단 게이지: 스크롤 위치. 레드존에 들어서면 점멸 ── */
  var topGauge = $('topGauge'), gauge = $('gauge'), gaugeNum = $('gaugeNum');
  var topSegs = [], wasRed = false, RED_FROM = 0.88;
  function scrollRatio() {
    var max = root.scrollHeight - window.innerHeight;
    return max > 0 ? clamp(window.scrollY / max, 0, 1) : 0;
  }
  function showScroll() {
    var p = scrollRatio();
    paint(topSegs, Math.round(p * topSegs.length));
    gaugeNum.textContent = ('000' + Math.round(p * 100)).slice(-3);
    var isRed = p >= RED_FROM;
    if (isRed && !wasRed && motionOn) blink(topGauge);
    wasRed = isRed;
  }
  function layoutTop() {
    var n = Math.max(24, Math.floor(gauge.clientWidth / 12));
    topSegs = build(gauge, n, Math.round(n * RED_FROM));
    showScroll();
  }
  var ticking = false;
  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { ticking = false; showScroll(); });
  }, { passive: true });

  /* ── 히어로 레드존 게이지 ── */
  var MAX = 8000, RED = 6500, IDLE = 900, PEAK = 7850;
  var revEl = $('rev'), revBar = $('revBar'), revNum = $('revNum'), revBtn = $('revBtn');
  var revSegs = [], revVal = IDLE, revRaf = 0;
  function revDraw(v) {
    revVal = v;
    paint(revSegs, Math.round(v / MAX * revSegs.length));
    revNum.textContent = (Math.round(v / 10) * 10).toLocaleString('en-US');
    revEl.classList.toggle('is-red', v >= RED);
  }
  function layoutRev() {
    var n = clamp(Math.floor(revBar.clientWidth / 17), 18, 72);
    revSegs = build(revBar, n, Math.round(n * RED / MAX));
    revDraw(revVal);
  }
  /* 변속하듯 한 번 꺾였다가 레드존까지 → 점멸 → 공회전 */
  function revRun() {
    cancelAnimationFrame(revRaf);
    revEl.classList.remove('flash');
    if (!motionOn) {
      revDraw(PEAK);
      setTimeout(function () { revDraw(IDLE); }, 600);
      return;
    }
    var from = revVal, t0 = null;
    var A = 340, B = 150, C = 460, HOLD = 780, DOWN = 950;
    function frame(ts) {
      if (t0 === null) t0 = ts;
      var t = ts - t0;
      if (t < A) {
        revDraw(from + (4700 - from) * easeOut(t / A));
      } else if (t < A + B) {
        revDraw(4700 + (3300 - 4700) * easeInOut((t - A) / B));
      } else if (t < A + B + C) {
        revDraw(3300 + (PEAK - 3300) * easeOut((t - A - B) / C));
      } else if (t < A + B + C + HOLD) {
        var h = t - A - B - C;
        revEl.classList.toggle('flash', Math.floor(h / 110) % 2 === 1);
        revDraw(PEAK - 90 + Math.sin(h / 36) * 90);
      } else if (t < A + B + C + HOLD + DOWN) {
        revEl.classList.remove('flash');
        var d = (t - A - B - C - HOLD) / DOWN;
        revDraw(PEAK + (IDLE - PEAK) * easeInOut(d));
      } else {
        revEl.classList.remove('flash');
        revDraw(IDLE);
        return;
      }
      revRaf = requestAnimationFrame(frame);
    }
    revRaf = requestAnimationFrame(frame);
  }
  revBtn.addEventListener('click', revRun);

  /* ── ROLLIN 테스트 막대: 2,028개 중 2,024개 ── */
  var testBar = $('testBar'), testSegs = [], TEST_N = 40;
  var testFilled = Math.floor(TEST_N * 2024 / 2028);
  if (testBar) testSegs = build(testBar, TEST_N, TEST_N + 1);
  function fillTest(delay) {
    if (!testBar) return;
    if (!motionOn) { paint(testSegs, testFilled); return; }
    var t0 = null, DUR = 900;
    setTimeout(function () {
      requestAnimationFrame(function step(ts) {
        if (t0 === null) t0 = ts;
        var a = clamp((ts - t0) / DUR, 0, 1);
        paint(testSegs, Math.round(testFilled * easeOut(a)));
        if (a < 1) requestAnimationFrame(step);
      });
    }, delay);
  }

  /* ── 숫자 올리기 ── */
  function countUp(el, delay) {
    var target = +el.dataset.count;
    var pre = el.dataset.prefix || '', suf = el.dataset.suffix || '';
    var comma = el.hasAttribute('data-comma');
    function put(v) { el.textContent = pre + (comma ? v.toLocaleString('en-US') : v) + suf; }
    if (!motionOn) { put(target); return; }
    put(0);
    var t0 = null, DUR = 700 + Math.min(600, target * 0.4);
    setTimeout(function () {
      requestAnimationFrame(function step(ts) {
        if (t0 === null) t0 = ts;
        var a = clamp((ts - t0) / DUR, 0, 1);
        put(Math.round(target * easeOut(a)));
        if (a < 1) requestAnimationFrame(step);
      });
    }, delay);
  }

  /* ── 등장: 같은 순간에 보이는 위젯끼리 차례를 둠 ── */
  all('[data-a="lamps"] li, [data-a="keys"] li').forEach(function (li) {
    li.style.setProperty('--i', [].indexOf.call(li.parentNode.children, li));
  });
  function reveal(el, delay) {
    el.style.setProperty('--d', delay + 'ms');
    el.classList.add('in');
    all('[data-count]', el).forEach(function (c) { countUp(c, delay + 160); });
    if (el === revEl) setTimeout(revRun, delay + 320);
    if (testBar && el.contains(testBar)) fillTest(delay + 380);
  }
  var targets = all('[data-a]');
  var io = null;
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver(function (entries) {
      var batch = entries.filter(function (e) { return e.isIntersecting; }).map(function (e) { return e.target; });
      batch.sort(function (a, b) { return a.compareDocumentPosition(b) & 4 ? -1 : 1; });
      batch.forEach(function (el, i) {
        io.unobserve(el);
        reveal(el, Math.min(i, 9) * 70);
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -5% 0px' });
    targets.forEach(function (el) { io.observe(el); });
  } else {
    targets.forEach(function (el) { reveal(el, 0); });
  }

  /* ── 현재 섹션 표시 ── */
  var links = all('.nav a');
  if ('IntersectionObserver' in window) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        links.forEach(function (a) {
          if (a.getAttribute('href') === '#' + en.target.id) a.setAttribute('aria-current', 'true');
          else a.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-40% 0px -55% 0px' });
    ['home', 'work', 'about', 'skills', 'record', 'contact'].forEach(function (id) {
      var el = $(id);
      if (el) spy.observe(el);
    });
  }

  /* ── 기록: 분류 고르기와 정렬 ── */
  var list = $('rec');
  var items = [].slice.call(list.children);
  var tabs = all('.tab');
  var count = $('recCount'), sortBtn = $('recSort');
  var cat = 'all', order = 'desc';
  function render(byUser) {
    items.sort(function (a, b) {
      var x = a.dataset.date, y = b.dataset.date;
      if (x === y) return 0;
      return (x < y ? -1 : 1) * (order === 'asc' ? 1 : -1);
    });
    var shown = 0, lastMonth = '';
    items.forEach(function (li) {
      var ok = cat === 'all' || li.dataset.cat === cat;
      li.hidden = !ok;
      list.appendChild(li);
      if (!ok) { li.classList.remove('first'); return; }
      li.style.setProperty('--i', shown);
      shown++;
      var m = li.dataset.date.slice(0, 7);
      li.classList.toggle('first', m !== lastMonth);
      lastMonth = m;
      if (byUser) { li.classList.add('in'); if (io) io.unobserve(li); }
    });
    count.innerHTML = '<b>' + shown + '</b>개의 기록';
    sortBtn.textContent = order === 'desc' ? '최신순 ↓' : '오래된 순 ↑';
    if (byUser) {
      list.classList.remove('re');
      void list.offsetWidth;
      list.classList.add('re');
    }
  }
  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      cat = tab.dataset.cat;
      tabs.forEach(function (t) { t.setAttribute('aria-pressed', t === tab ? 'true' : 'false'); });
      render(true);
    });
  });
  sortBtn.addEventListener('click', function () {
    order = order === 'desc' ? 'asc' : 'desc';
    render(true);
  });
  render(false);

  /* ── 배치 ── */
  function layout() { layoutTop(); layoutRev(); }
  layout();
  var rz = 0;
  window.addEventListener('resize', function () {
    clearTimeout(rz);
    rz = setTimeout(layout, 120);
  });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
})();
