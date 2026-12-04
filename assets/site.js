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

  /* ══════════════════════════════════════════════════════════════
     ROLLIN 앱 계기판 위젯의 웹 이식
     원본(Flutter): dashboard_theme.dart, rpm_led_bar.dart, rpm_scale_widget.dart,
     arc_gauge_widget.dart, metric_widgets.dart(GearWidget), bar_gauge_widget.dart.
     그리기 규칙과 색·임계값은 원본을 따른다.
     ══════════════════════════════════════════════════════════════ */
  var C = {
    ok: '#00E56A', warn: '#FFCC00', danger: '#FF2D2D', edit: '#FF7A00',
    ledRed: '#FF2020', ledYellow: '#FFCC00', ledGreen: '#00E56A', ledOff: '#0F0F0F',
    gray30: '#3A3A3A', gray40: '#444444', white: '#F4F5F7', dim: '#A6A9B1', border: '#333739',
    gearN: '#888899', gearLow: '#FFFFFF', gearHigh: '#2CD4E0'
  };
  var MAX_RPM = 7500, REDLINE = 6800, RPM_WARN = 0.50, RPM_DANGER = 0.75;
  var F_NUM = '"JetBrains Mono Variable",ui-monospace,monospace';

  function rgba(c, a) {
    return 'rgba(' + parseInt(c.slice(1, 3), 16) + ',' + parseInt(c.slice(3, 5), 16) + ',' + parseInt(c.slice(5, 7), 16) + ',' + a + ')';
  }
  /* RacingTheme.rpmPct: 공회전 앵커 400rpm 기준 정규화 */
  function rpmPct(rpm, top) { return top <= 400 ? 0 : clamp((rpm - 400) / (top - 400), 0, 1); }
  /* RacingTheme.gearColor: 레드라인이 단수보다 우선 */
  function gearColor(gear, rpm) {
    if (rpm >= REDLINE) return C.danger;
    if (gear === 0) return C.gearN;
    if (gear <= 2) return C.gearLow;
    if (gear <= 4) return C.ok;
    if (gear <= 6) return C.warn;
    return C.gearHigh;
  }

  /* rpm_led_bar.dart: 스프링 한 스텝(근사 임계감쇠) */
  function stepRpmSpring(display, target, velocity, dt) {
    var accel = (target - display) * 12.0 - velocity * 6.0;
    var v = velocity + accel * dt;
    return { display: clamp(display + v * dt, 0, 1), velocity: v };
  }
  /* rpm_led_bar.dart: 한 칸의 상태. 양끝부터 차서 가운데(레드라인)에서 만난다 */
  function rpmLedCell(i, pct) {
    var d = Math.abs(i - 7), depth = 7 - d;
    return { fill: clamp(pct * 8.0 - depth, 0, 1), band: d <= 1 ? 2 : (d <= 3 ? 1 : 0) };
  }
  var ledBar = $('ledBar'), leds = [];
  for (var li = 0; li < 15; li++) {
    var led = document.createElement('i');
    var band = rpmLedCell(li, 0).band;
    led.className = 'led ' + (li < 7 ? 'l' : (li > 7 ? 'r' : 'c')) + (band === 2 ? ' red' : '');
    led.style.setProperty('--c', band === 2 ? C.ledRed : (band === 1 ? C.ledYellow : C.ledGreen));
    ledBar.appendChild(led);
    leds.push(led);
  }
  function drawLed(pct, redzone, blinkOn) {
    ledBar.classList.toggle('rz', redzone && blinkOn);
    for (var i = 0; i < 15; i++) {
      var cell = rpmLedCell(i, pct), on, part = false;
      if (redzone) on = blinkOn && cell.fill > 0;            /* 레드존: 전체 점멸 */
      else { on = cell.fill >= 0.999; part = cell.fill > 0 && !on; }
      leds[i].classList.toggle('on', on);
      leds[i].style.setProperty('--f', part ? cell.fill.toFixed(3) : '0');
    }
  }

  function fit(cv) {
    var r = cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    var w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    }
    var ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx: ctx, w: w, h: h };
  }

  /* rpm_scale_widget.dart · RpmScalePainter */
  var scaleCv = $('rpmScale');
  function drawScale(rpm) {
    var f = fit(scaleCv), ctx = f.ctx, W = f.w, H = f.h;
    var ceiling = Math.max(MAX_RPM, Math.ceil((REDLINE + 500) / 500) * 500);
    var redFrac = REDLINE / ceiling, fillFrac = clamp(rpm / ceiling, 0, 1);
    var pct = rpmPct(rpm, REDLINE);
    var fillColor = (pct >= RPM_DANGER || rpm >= REDLINE) ? C.danger : (pct >= RPM_WARN ? C.warn : C.ok);
    var labelSize = 12, footer = labelSize + 9;
    var available = Math.max(2, H - footer);
    var width = W - 12, height = available * 0.9;
    var tx = (W - width) / 2, ty = (available - height) / 2;
    var redX = tx + width * redFrac, fillX = tx + width * fillFrac;

    ctx.fillStyle = C.ledOff; ctx.fillRect(tx, ty, width, height);
    ctx.fillStyle = rgba(C.danger, 0.22); ctx.fillRect(redX, ty, tx + width - redX, height);
    ctx.save(); ctx.beginPath(); ctx.rect(redX, ty, tx + width - redX, height); ctx.clip();
    ctx.strokeStyle = rgba(C.danger, 0.25); ctx.lineWidth = 1;
    for (var x = redX - height; x < tx + width; x += 7) {
      ctx.beginPath(); ctx.moveTo(x, ty + height); ctx.lineTo(x + height, ty); ctx.stroke();
    }
    ctx.restore();
    if (fillFrac > 0) {
      ctx.fillStyle = fillColor; ctx.fillRect(tx, ty + 1, Math.min(fillX, redX) - tx, height - 2);
      if (fillX > redX) { ctx.fillStyle = C.danger; ctx.fillRect(redX, ty + 1, fillX - redX, height - 2); }
      ctx.strokeStyle = fillColor; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(fillX, ty); ctx.lineTo(fillX, ty + height); ctx.stroke();
    }
    ctx.strokeStyle = C.border; ctx.lineWidth = 1; ctx.strokeRect(tx + 0.5, ty + 0.5, width - 1, height - 1);
    ctx.strokeStyle = rgba(C.danger, 0.85);
    ctx.beginPath(); ctx.moveTo(redX, ty); ctx.lineTo(redX, ty + height); ctx.stroke();

    var minorStep = width >= 140 ? 500 : 1000;
    var labelStep = clamp(Math.ceil((ceiling / Math.max(2, width / 38)) / 1000), 1, 8) * 1000;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.font = '700 ' + labelSize + 'px ' + F_NUM;
    for (var v = 0; v <= ceiling; v += minorStep) {
      var px = tx + width * v / ceiling, major = v % 1000 === 0, tw = major ? 1.4 : 0.8;
      ctx.fillStyle = px < fillX ? 'rgba(0,0,0,' + (major ? 0.25 : 0.14) + ')' : rgba(C.white, major ? 0.16 : 0.08);
      ctx.fillRect(px - tw / 2, ty, tw, height);
      ctx.strokeStyle = v >= REDLINE ? C.danger : C.dim; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(px, ty + height); ctx.lineTo(px, ty + height + (major ? 4 : 2)); ctx.stroke();
      if (v % labelStep === 0) {
        ctx.fillStyle = v >= REDLINE ? C.danger : C.dim;
        ctx.fillText(String(v / 1000), clamp(px, 5, W - 5), ty + height + 6);
      }
    }
  }

  /* arc_gauge_widget.dart · dialGeometry + _DialPainter */
  var SIN45 = 0.7071067811865476, D_START = 3 * Math.PI / 4, D_SWEEP = 3 * Math.PI / 2;
  function dialGeometry(w, h) {
    var stroke = clamp(Math.min(w, h) * 0.11, 3, 11);
    var rH = (h - stroke - 4) / (1 + SIN45), rW = (w - stroke - 4) / 2;
    var r = Math.max(6, Math.min(rH, rW));
    var extent = r * (1 + SIN45) + stroke;
    var topY = Math.max(1, (h - extent - 2) / 2);
    return { cx: w / 2, cy: topY + stroke / 2 + r, r: r, stroke: stroke };
  }
  function drawDial(d, frac) {
    var f = fit(d.cv), ctx = f.ctx, g = dialGeometry(f.w, f.h);
    if (g.r <= 6) return;
    ctx.lineCap = 'butt'; ctx.lineWidth = g.stroke; ctx.strokeStyle = C.gray30;
    ctx.beginPath(); ctx.arc(g.cx, g.cy, g.r, D_START, D_START + D_SWEEP); ctx.stroke();
    var v = clamp(frac || 0, 0, 1);
    if (v > 0.004) {
      ctx.strokeStyle = d.color;
      ctx.beginPath(); ctx.arc(g.cx, g.cy, g.r, D_START, D_START + D_SWEEP * v); ctx.stroke();
    }
    [0, 0.25, 0.5, 0.75, 1].forEach(function (t) {
      var a = D_START + D_SWEEP * t, inner = g.r - g.stroke / 2 - 1, outer = g.r + g.stroke / 2 + 1;
      ctx.strokeStyle = C.gray40; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(g.cx + inner * Math.cos(a), g.cy + inner * Math.sin(a));
      ctx.lineTo(g.cx + outer * Math.cos(a), g.cy + outer * Math.sin(a));
      ctx.stroke();
    });
    d.val.style.top = g.cy + 'px';
    d.val.style.fontSize = clamp(g.r * 0.4, 14, 24) + 'px';
  }
  var dials = all('[data-dial]').map(function (el) {
    var d = {
      el: el, cv: el.querySelector('canvas'), val: el.querySelector('.dial-v'),
      frac: +el.dataset.frac, value: +el.dataset.value, color: C.ok, shown: 0
    };
    d.val.style.color = d.color;
    return d;
  });
  function dialSet(d, a) {
    d.shown = a;
    drawDial(d, d.frac * a);
    d.val.textContent = Math.round(d.value * a).toLocaleString('en-US');
  }
  function dialRun(d, delay) {
    if (!motionOn) { dialSet(d, 1); return; }
    dialSet(d, 0);
    setTimeout(function () {
      var t0 = null;
      requestAnimationFrame(function stepDial(ts) {
        if (t0 === null) t0 = ts;
        var a = clamp((ts - t0) / 1100, 0, 1);
        dialSet(d, easeOut(a));
        if (a < 1) requestAnimationFrame(stepDial);
      });
    }, delay);
  }

  /* metric_widgets.dart · GearWidget: 보일 때 1단부터 목표 단수까지 변속 */
  function gearSet(el, g) {
    el.style.setProperty('--gc', gearColor(g, 0));
    el.querySelector('.gear-n').textContent = g === 0 ? 'N' : String(g);
  }
  function gearRun(el, delay) {
    var target = +el.dataset.gear;
    if (!motionOn) { gearSet(el, target); return; }
    gearSet(el, 0);
    var g = 0;
    setTimeout(function shift() {
      g++;
      gearSet(el, g);
      if (g < target) setTimeout(shift, 150);
    }, delay + 250);
  }
  all('[data-gear]').forEach(function (el) { gearSet(el, +el.dataset.gear); });

  /* ── 히어로: RPM LED 바 + RPM 눈금으로 보여 주는 레드존 애니메이션 ── */
  var IDLE = 900, PEAK = 7350;
  var revEl = $('rev'), revNum = $('revNum'), revBtn = $('revBtn');
  var rev = { rpm: IDLE, led: rpmPct(IDLE, REDLINE), vel: 0, t0: null, from: IDLE, active: false, raf: 0, prev: 0 };
  function revDraw(ts) {
    var rpm = Math.round(rev.rpm), redzone = rpm >= REDLINE;
    drawLed(rev.led, redzone, Math.floor((ts || 0) / 100) % 2 === 0);     /* 점멸 주기 200ms */
    drawScale(rpm);
    revNum.textContent = (Math.round(rpm / 10) * 10).toLocaleString('en-US');
    revEl.classList.toggle('is-red', redzone);
  }
  /* 변속하듯 한 번 꺾였다가 레드존까지 → 점멸 → 공회전 */
  var A = 340, B = 150, Cc = 460, HOLD = 900, DOWN = 950;
  function revTarget(t) {
    if (t < A) return rev.from + (4700 - rev.from) * easeOut(t / A);
    if (t < A + B) return 4700 + (3300 - 4700) * easeInOut((t - A) / B);
    if (t < A + B + Cc) return 3300 + (PEAK - 3300) * easeOut((t - A - B) / Cc);
    if (t < A + B + Cc + HOLD) return PEAK - 110 + Math.sin((t - A - B - Cc) / 36) * 110;
    if (t < A + B + Cc + HOLD + DOWN) return PEAK + (IDLE - PEAK) * easeInOut((t - A - B - Cc - HOLD) / DOWN);
    return null;
  }
  function revFrame(ts) {
    rev.raf = 0;
    var dt = rev.prev ? clamp((ts - rev.prev) / 1000, 0.001, 0.05) : 0.016;
    rev.prev = ts;
    if (rev.active) {
      if (rev.t0 === null) rev.t0 = ts;
      var target = revTarget(ts - rev.t0);
      if (target === null) { rev.active = false; rev.rpm = IDLE; } else rev.rpm = target;
    }
    var s = stepRpmSpring(rev.led, rpmPct(rev.rpm, REDLINE), rev.vel, dt);
    rev.led = s.display; rev.vel = s.velocity;
    revDraw(ts);
    var settled = Math.abs(rev.vel) < 0.0005 && Math.abs(rpmPct(rev.rpm, REDLINE) - rev.led) < 0.0005;
    if (rev.active || !settled) rev.raf = requestAnimationFrame(revFrame);
    else { rev.led = rpmPct(rev.rpm, REDLINE); revDraw(ts); }
  }
  function revRun() {
    if (!motionOn) {                       /* 움직임을 끈 상태: 레드존을 잠깐 보여 주고 복귀 */
      rev.rpm = PEAK; rev.led = 1; revDraw(0);
      setTimeout(function () { rev.rpm = IDLE; rev.led = rpmPct(IDLE, REDLINE); rev.vel = 0; revDraw(0); }, 700);
      return;
    }
    rev.from = rev.rpm; rev.t0 = null; rev.active = true; rev.prev = 0;
    if (!rev.raf) rev.raf = requestAnimationFrame(revFrame);
  }
  revBtn.addEventListener('click', revRun);

  /* ── 상단 게이지: 스크롤 위치. 레드존에 들어서면 점멸 ── */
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
  function within(el, sel) { return (el.matches(sel) ? [el] : []).concat(all(sel, el)); }
  function reveal(el, delay) {
    el.style.setProperty('--d', delay + 'ms');
    el.classList.add('in');
    all('[data-count]', el).forEach(function (c) { countUp(c, delay + 160); });
    if (el === revEl) setTimeout(revRun, delay + 320);
    dials.forEach(function (d) { if (el.contains(d.el)) dialRun(d, delay + 300); });
    within(el, '[data-gear]').forEach(function (g) { gearRun(g, delay); });
    within(el, '[data-fill]').forEach(function (b) {
      setTimeout(function () { b.classList.add('filled'); }, delay + 220);
    });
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

  /* ── 기록: 분류 고르기와 정렬. 막대·세로 게이지가 보이는 기록 수를 따라간다 ── */
  var list = $('rec');
  var items = [].slice.call(list.children);
  var tabs = all('.tab');
  var count = $('recCount'), sortBtn = $('recSort');
  var recGauge = $('recGauge'), recShown = $('recShown'), monthEls = all('#recMonths .vg');
  var monthMax = 1;
  monthEls.forEach(function (m) {
    var n = items.filter(function (li) { return li.dataset.date.slice(0, 7) === m.dataset.m; }).length;
    monthMax = Math.max(monthMax, n);
  });
  var cat = 'all', order = 'desc';
  function render(byUser) {
    items.sort(function (a, b) {
      var x = a.dataset.date, y = b.dataset.date;
      if (x === y) return 0;
      return (x < y ? -1 : 1) * (order === 'asc' ? 1 : -1);
    });
    var shown = 0, lastMonth = '', perMonth = {};
    items.forEach(function (li) {
      var ok = cat === 'all' || li.dataset.cat === cat;
      li.hidden = !ok;
      list.appendChild(li);
      if (!ok) { li.classList.remove('first'); return; }
      li.style.setProperty('--i', shown);
      shown++;
      var m = li.dataset.date.slice(0, 7);
      perMonth[m] = (perMonth[m] || 0) + 1;
      li.classList.toggle('first', m !== lastMonth);
      lastMonth = m;
      if (byUser) { li.classList.add('in'); if (io) io.unobserve(li); }
    });
    count.innerHTML = '<b>' + shown + '</b>개의 기록';
    sortBtn.textContent = order === 'desc' ? '최신순 ↓' : '오래된 순 ↑';
    recShown.textContent = shown;
    recGauge.style.setProperty('--frac', (shown / items.length).toFixed(3));
    monthEls.forEach(function (m) {
      var n = perMonth[m.dataset.m] || 0;
      m.querySelector('b').textContent = n;
      m.style.setProperty('--frac', (n / monthMax).toFixed(3));
    });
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
  var hideUntilSeen = motionOn && root.classList.contains('js');
  dials.forEach(function (d) { dialSet(d, hideUntilSeen ? 0 : 1); });
  function layout() {
    layoutTop();
    revDraw(0);
    dials.forEach(function (d) { dialSet(d, d.shown); });
  }
  layout();
  var rz = 0;
  window.addEventListener('resize', function () {
    clearTimeout(rz);
    rz = setTimeout(layout, 120);
  });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
})();
