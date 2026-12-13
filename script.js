/* Аквариум. Вся графика процедурная: Canvas 2D, без библиотек и картинок.
   Анимация на delta time, градиенты кэшированы. */
(function () {
  "use strict";

  var canvas = document.getElementById("tank");
  var ctx = canvas.getContext("2d");

  var W = 1, H = 1, DPR = 1;
  var bgGrad = null, vignette = null;
  var sandLayer = null, causticLayer = null, rayLayer = null, bubbleSprite = null;
  var weeds = [], bubbles = [], fishes = [];

  /* ---------- математика ---------- */

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function rand(a, b) { return a + Math.random() * (b - a); }

  function normAngle(a) {
    while (a > Math.PI) { a -= Math.PI * 2; }
    while (a < -Math.PI) { a += Math.PI * 2; }
    return a;
  }

  function offscreen(w, h) {
    var c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  /* ---------- кэшированные слои ---------- */

  function buildWater(w, h) {
    var g = ctx.createLinearGradient(w * 0.1, 0, w * 0.35, h);
    g.addColorStop(0, "#0c3245");
    g.addColorStop(0.30, "#0d4257");
    g.addColorStop(0.62, "#0a3348");
    g.addColorStop(1, "#03101a");
    return g;
  }

  function buildVignette(w, h) {
    var r0 = Math.min(w, h) * 0.22;
    var r1 = Math.max(w, h) * 0.80;
    var g = ctx.createRadialGradient(w * 0.5, h * 0.48, r0, w * 0.5, h * 0.52, r1);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(0.58, "rgba(0,10,18,0.16)");
    g.addColorStop(1, "rgba(0,6,12,0.70)");
    return g;
  }

  function buildSand(w, h) {
    var c = offscreen(w, h);
    var g = c.getContext("2d");
    var sandH = h * 0.20;
    var top = h - sandH;

    var grd = g.createLinearGradient(0, top - sandH * 0.5, 0, h);
    grd.addColorStop(0, "rgba(216,204,160,0)");
    grd.addColorStop(0.30, "rgba(210,196,148,0.55)");
    grd.addColorStop(0.62, "rgba(186,170,124,0.85)");
    grd.addColorStop(1, "rgba(122,108,78,0.96)");
    g.fillStyle = grd;

    g.beginPath();
    g.moveTo(0, h);
    g.lineTo(0, top + sandH * 0.22);
    var steps = 26;
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      var x = t * w;
      var y = top + sandH * 0.22
        - Math.sin(t * Math.PI * 2.1) * sandH * 0.17
        - Math.sin(t * 7.7 + 1.2) * sandH * 0.05;
      g.lineTo(x, y);
    }
    g.lineTo(w, h);
    g.closePath();
    g.fill();

    for (var k = 0; k < 1100; k++) {
      var px = Math.random() * w;
      var py = top - sandH * 0.12 + Math.random() * (h - top + sandH * 0.14);
      var a = Math.random() * 0.34 + 0.05;
      g.fillStyle = Math.random() > 0.48
        ? "rgba(255,246,214," + a.toFixed(3) + ")"
        : "rgba(92,80,58," + a.toFixed(3) + ")";
      g.fillRect(px, py, Math.random() > 0.72 ? 2 : 1, 1);
    }

    var sh = g.createLinearGradient(0, top + sandH * 0.1, 0, top + sandH * 0.55);
    sh.addColorStop(0, "rgba(4,20,30,0.42)");
    sh.addColorStop(1, "rgba(4,20,30,0)");
    g.fillStyle = sh;
    g.fillRect(0, top + sandH * 0.1, w, sandH * 0.5);

    return c;
  }

  function buildRays(w, h) {
    var c = offscreen(w, h);
    var g = c.getContext("2d");
    g.globalCompositeOperation = "lighter";
    for (var i = 0; i < 5; i++) {
      var x = w * (0.08 + i * 0.22) + rand(-40, 40);
      var topW = w * rand(0.028, 0.062);
      var botW = topW * rand(2.4, 3.6);
      var slant = w * rand(0.06, 0.16);
      var grd = g.createLinearGradient(x, 0, x + slant, h);
      grd.addColorStop(0, "rgba(206,248,255,0.30)");
      grd.addColorStop(0.55, "rgba(150,222,246,0.10)");
      grd.addColorStop(1, "rgba(120,200,235,0)");
      g.fillStyle = grd;
      g.beginPath();
      g.moveTo(x - topW, 0);
      g.lineTo(x + topW, 0);
      g.lineTo(x + slant + botW, h);
      g.lineTo(x + slant - botW, h);
      g.closePath();
      g.fill();
    }
    return c;
  }

  function buildCaustics(w, h) {
    var c = offscreen(w, h);
    var g = c.getContext("2d");
    g.globalCompositeOperation = "lighter";

    for (var i = 0; i < 26; i++) {
      var x = rand(0, w);
      var y = rand(0, h * 0.85);
      var r = rand(w * 0.06, w * 0.20);
      var grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, "rgba(172,236,255,0.15)");
      grd.addColorStop(0.45, "rgba(120,205,240,0.07)");
      grd.addColorStop(1, "rgba(80,170,220,0)");
      g.fillStyle = grd;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }

    g.strokeStyle = "rgba(196,242,255,0.20)";
    g.lineWidth = 1.4;
    g.lineCap = "round";
    for (var j = 0; j < 18; j++) {
      var sx = rand(0, w), sy = rand(0, h * 0.65);
      g.beginPath();
      g.moveTo(sx, sy);
      for (var s = 0; s < 5; s++) {
        sx += rand(-46, 46);
        sy += rand(18, 62);
        g.lineTo(sx, sy);
      }
      g.stroke();
    }
    return c;
  }

  function buildBubbleSprite(size) {
    var c = offscreen(size, size);
    var g = c.getContext("2d");
    var r = size / 2;
    var grd = g.createRadialGradient(r * 0.72, r * 0.66, r * 0.05, r, r, r);
    grd.addColorStop(0, "rgba(255,255,255,0.85)");
    grd.addColorStop(0.32, "rgba(212,246,255,0.28)");
    grd.addColorStop(0.80, "rgba(150,220,240,0.15)");
    grd.addColorStop(1, "rgba(120,200,225,0.02)");
    g.fillStyle = grd;
    g.beginPath();
    g.arc(r, r, r * 0.93, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "rgba(224,250,255,0.34)";
    g.lineWidth = Math.max(1, size * 0.05);
    g.beginPath();
    g.arc(r, r, r * 0.93, 0, Math.PI * 2);
    g.stroke();
    return c;
  }

  /* ---------- водоросли ---------- */

  function buildWeeds(w, h) {
    weeds = [];
    var sandTop = h - h * 0.20;
    var n = Math.max(5, Math.round(w / 115));
    for (var i = 0; i < n; i++) {
      var x = (i + 0.5) * (w / n) + rand(-w * 0.035, w * 0.035);
      var len = rand(h * 0.17, h * 0.42);
      var y = sandTop + rand(h * 0.01, h * 0.07);
      var hue = rand(108, 164);
      var grd = ctx.createLinearGradient(x, y, x, y - len);
      grd.addColorStop(0, "hsla(" + hue.toFixed(0) + ",56%,24%,0.92)");
      grd.addColorStop(0.55, "hsla(" + (hue + 12).toFixed(0) + ",52%,34%,0.74)");
      grd.addColorStop(1, "hsla(" + (hue + 26).toFixed(0) + ",50%,48%,0.16)");
      weeds.push({
        x: x, y: y, len: len, grd: grd,
        seg: 8, phase: rand(0, Math.PI * 2),
        amp: rand(8, 26), lw: rand(3, 8)
      });
    }
  }

  function drawWeed(c, wd, t) {
    var segs = wd.seg;
    c.beginPath();
    c.moveTo(wd.x, wd.y);
    for (var i = 1; i <= segs; i++) {
      var k = i / segs;
      var sway = Math.sin(t * 1.05 + wd.phase + k * 2.3) * wd.amp * k * k;
      var nx = wd.x + sway;
      var ny = wd.y - wd.len * k;
      var cx = wd.x + sway * 0.45;
      var cy = wd.y - wd.len * (k - 0.5);
      c.quadraticCurveTo(cx, cy, nx, ny);
    }
    c.strokeStyle = wd.grd;
    c.lineWidth = wd.lw;
    c.lineCap = "round";
    c.stroke();
  }

  /* ---------- пузырьки ---------- */

  function newBubble(w, h, anywhere) {
    return {
      x: rand(0, w),
      y: anywhere ? rand(0, h) : h - rand(h * 0.02, h * 0.16),
      r: rand(1.4, 6.2),
      vy: rand(14, 48),
      phase: rand(0, Math.PI * 2),
      wob: rand(4, 16),
      a: rand(0.22, 0.78)
    };
  }

  function buildBubbles(w, h) {
    bubbles = [];
    for (var i = 0; i < 34; i++) { bubbles.push(newBubble(w, h, true)); }
  }

  /* ---------- рыба ---------- */

  function buildFishGradients(f) {
    var t = f.thick;

    var bg = ctx.createLinearGradient(0, -t * 1.18, 0, t * 1.24);
    bg.addColorStop(0, "rgba(26,50,70,0.98)");
    bg.addColorStop(0.20, "rgba(84,120,146,0.98)");
    bg.addColorStop(0.42, "rgba(166,194,206,0.98)");
    bg.addColorStop(0.57, "rgba(238,244,246,0.99)");
    bg.addColorStop(0.74, "rgba(222,204,168,1)");
    bg.addColorStop(1, "rgba(250,242,214,1)");
    f.bodyGrad = bg;

    var gl = ctx.createRadialGradient(-f.len * 0.22, -t * 0.58, t * 0.10, -f.len * 0.16, t * 0.08, t * 2.4);
    gl.addColorStop(0, "rgba(255,255,255,0.58)");
    gl.addColorStop(0.42, "rgba(235,250,255,0.15)");
    gl.addColorStop(1, "rgba(255,255,255,0)");
    f.glint = gl;

    var fg = ctx.createLinearGradient(-f.len * 0.02, 0, -f.len * 0.80, 0);
    fg.addColorStop(0, "rgba(214,236,246,0.50)");
    fg.addColorStop(0.55, "rgba(180,214,232,0.26)");
    fg.addColorStop(1, "rgba(150,196,220,0.06)");
    f.finGrad = fg;

    var eg = ctx.createRadialGradient(0, 0, t * 0.02, 0, 0, f.len * 0.055);
    eg.addColorStop(0, "rgba(255,255,255,0.96)");
    eg.addColorStop(0.52, "rgba(198,208,208,0.92)");
    eg.addColorStop(1, "rgba(58,72,82,0.96)");
    f.eyeGrad = eg;
  }

  function makeFish(w, h, sizeK, tint) {
    var len = Math.min(w, h) * 0.34 * sizeK;
    var f = {
      sizeK: sizeK,
      tint: tint,
      len: len,
      thick: len * 0.205,
      x: rand(w * 0.3, w * 0.7),
      y: rand(h * 0.28, h * 0.62),
      heading: rand(0, Math.PI * 2),
      turnRate: 0,
      maxTurn: 1.5,
      speed: len * 0.60,
      target: null,
      bend: 0,
      tailPhase: rand(0, Math.PI * 2),
      tailSpeed: sizeK < 1 ? 1.65 : 1.0,
      waveK: 4.4,
      swayAmp: len * 0.05,
      wiggle: rand(0.85, 1.15)
    };
    buildFishGradients(f);
    return f;
  }

  function pickWander(f, w, h) {
    var a = rand(0, Math.PI * 2);
    var d = rand(Math.min(w, h) * 0.22, Math.min(w, h) * 0.52);
    f.target = {
      x: clamp(f.x + Math.cos(a) * d, w * 0.14, w * 0.86),
      y: clamp(f.y + Math.sin(a) * d, h * 0.16, h * 0.76)
    };
  }

  function updateFish(f, dt, w, h) {
    var pad = f.len * 0.62;
    if (!f.target) { pickWander(f, w, h); }

    var dxT = f.target.x - f.x, dyT = f.target.y - f.y;
    if (Math.sqrt(dxT * dxT + dyT * dyT) < f.len * 0.28) { pickWander(f, w, h); }

    if (f.x < pad || f.x > w - pad || f.y < pad || f.y > h - pad) {
      f.target = {
        x: clamp(w * 0.5 + (f.x - w * 0.5) * 0.18, w * 0.26, w * 0.74),
        y: clamp(h * 0.48 + (f.y - h * 0.48) * 0.18, h * 0.26, h * 0.70)
      };
    }

    var desired = Math.atan2(f.target.y - f.y, f.target.x - f.x);
    var diff = normAngle(desired - f.heading);
    var maxTurn = f.maxTurn * dt;
    var turn = clamp(diff, -maxTurn, maxTurn);
    f.heading = normAngle(f.heading + turn);
    f.turnRate = turn / Math.max(dt, 0.001);

    /* изгиб: хвост отстаёт от поворота -> тело плавно изгибается */
    var bendTarget = -clamp(f.turnRate * 0.42, -1, 1) * f.len * 0.30;
    f.bend = lerp(f.bend, bendTarget, 1 - Math.pow(0.0006, dt));

    var spd = f.speed * f.wiggle * (1 + Math.abs(f.turnRate) * 0.10);
    f.x += Math.cos(f.heading) * spd * dt;
    f.y += Math.sin(f.heading) * spd * dt;

    f.x = clamp(f.x, pad * 0.55, w - pad * 0.55);
    f.y = clamp(f.y, pad * 0.55, h - pad * 0.55);

    f.tailPhase += dt * (7.2 + Math.abs(f.turnRate) * 2.2) * f.tailSpeed;
  }

  /* профиль полуширины тела по параметру s: 0 — нос, 1 — хвостовой стебель */
  function bodyWidth(f, s) {
    var p = Math.sin(Math.PI * Math.pow(s, 0.62));
    return f.thick * (0.16 + 0.84 * p) * (1 - 0.42 * s * s);
  }

  function spineAndOutline(f) {
    var N = 26, spine = [], top = [], bot = [], i;

    for (i = 0; i <= N; i++) {
      var s = i / N;
      var sway = f.swayAmp * Math.pow(s, 1.7) * Math.sin(f.tailPhase - s * f.waveK);
      var bend = f.bend * s * s;
      spine.push({ s: s, x: f.len * 0.45 - s * f.len, y: sway + bend });
    }

    for (i = 0; i <= N; i++) {
      var p = spine[i];
      var a = spine[i > 0 ? i - 1 : 0];
      var b = spine[i < N ? i + 1 : N];
      var tx = b.x - a.x, ty = b.y - a.y;
      var m = Math.sqrt(tx * tx + ty * ty) || 1;
      var nx = -ty / m, ny = tx / m;
      var hw = bodyWidth(f, p.s);
      top.push({ x: p.x + nx * hw, y: p.y + ny * hw });
      bot.push({ x: p.x - nx * hw, y: p.y - ny * hw });
    }

    return { N: N, spine: spine, top: top, bot: bot };
  }

  function drawSmooth(c, pts, startNew) {
    var n = pts.length;
    if (n < 2) { return; }
    if (startNew) {
      c.beginPath();
      c.moveTo(pts[0].x, pts[0].y);
    } else {
      c.lineTo(pts[0].x, pts[0].y);
    }
    if (n === 2) { c.lineTo(pts[1].x, pts[1].y); return; }
    for (var i = 1; i < n - 1; i++) {
      var mx = (pts[i].x + pts[i + 1].x) * 0.5;
      var my = (pts[i].y + pts[i + 1].y) * 0.5;
      c.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    c.lineTo(pts[n - 1].x, pts[n - 1].y);
  }

  function bodyPath(c, o) {
    drawSmooth(c, o.top, true);
    drawSmooth(c, o.bot.slice().reverse(), false);
    c.closePath();
  }

  function drawFish(c, f) {
    var o = spineAndOutline(f);
    var tail = o.spine[o.N];
    var finLen = f.len * 0.34;
    var spread = f.len * 0.19;
    var flap = Math.sin(f.tailPhase - Math.PI * 0.85) * f.len * 0.05;

    c.save();
    c.translate(f.x, f.y);
    c.rotate(f.heading);

    /* --- хвостовой плавник (за телом) --- */
    c.save();
    c.globalAlpha = 0.72;
    c.beginPath();
    c.moveTo(tail.x, tail.y);
    c.bezierCurveTo(
      tail.x - finLen * 0.35, tail.y - spread * 0.45,
      tail.x - finLen * 0.85, tail.y - spread * 0.92,
      tail.x - finLen + flap * 0.35, tail.y - spread + flap
    );
    c.quadraticCurveTo(tail.x - finLen * 0.52, tail.y + flap * 0.45,
      tail.x - finLen + flap * 0.35, tail.y + spread + flap);
    c.bezierCurveTo(
      tail.x - finLen * 0.85, tail.y + spread * 0.92,
      tail.x - finLen * 0.35, tail.y + spread * 0.45,
      tail.x, tail.y
    );
    c.closePath();
    c.fillStyle = f.finGrad;
    c.fill();

    c.strokeStyle = "rgba(226,244,252,0.28)";
    c.lineWidth = Math.max(0.6, f.len * 0.0038);
    for (var r = 0; r < 9; r++) {
      var k = r / 8;
      var tipY = tail.y + lerp(-spread, spread, k) + flap;
      var tipX = tail.x - finLen * (0.84 + 0.11 * Math.sin(k * Math.PI));
      c.beginPath();
      c.moveTo(tail.x, tail.y);
      c.quadraticCurveTo(
        tail.x - finLen * 0.45,
        tail.y + lerp(-spread, spread, k) * 0.55 + flap * 0.5,
        tipX, tipY
      );
      c.stroke();
    }
    c.restore();

    /* --- спинной плавник --- */
    var d0 = Math.round(o.N * 0.26), d1 = Math.round(o.N * 0.66);
    var pA = o.top[d0], pB = o.top[d1];
    var dh = f.len * 0.15;
    var dwave = Math.sin(f.tailPhase * 0.9 + 0.5) * f.len * 0.025;

    c.save();
    c.globalAlpha = 0.60;
    c.beginPath();
    c.moveTo(pA.x, pA.y);
    c.bezierCurveTo(
      pA.x + f.len * 0.03, pA.y - dh * 0.70,
      pA.x - f.len * 0.10, pA.y - dh * 1.05,
      pA.x - f.len * 0.14, pA.y - dh * 0.95 + dwave
    );
    c.bezierCurveTo(
      pA.x - f.len * 0.22, pA.y - dh * 0.85 + dwave,
      pB.x + f.len * 0.05, pB.y - dh * 0.55,
      pB.x, pB.y
    );
    c.closePath();
    c.fillStyle = f.finGrad;
    c.fill();

    c.strokeStyle = "rgba(230,246,255,0.24)";
    c.lineWidth = Math.max(0.6, f.len * 0.0032);
    for (var q = 0; q < 7; q++) {
      var kq = q / 6;
      var bx = lerp(pA.x, pB.x, kq);
      var by = lerp(pA.y, pB.y, kq);
      c.beginPath();
      c.moveTo(bx, by);
      c.lineTo(bx - f.len * 0.05, by - dh * (0.85 - 0.35 * kq) + dwave * (1 - kq));
      c.stroke();
    }
    c.restore();

    /* --- тело --- */
    bodyPath(c, o);
    c.fillStyle = f.bodyGrad;
    c.fill();

    /* --- объёмный блик --- */
    bodyPath(c, o);
    c.fillStyle = f.glint;
    c.fill();

    /* --- тонкий тёмный контур --- */
    bodyPath(c, o);
    c.strokeStyle = "rgba(14,34,48,0.22)";
    c.lineWidth = Math.max(0.8, f.len * 0.005);
    c.lineJoin = "round";
    c.stroke();

    /* --- чешуя: светлые дуги, обрезанные по телу --- */
    c.save();
    bodyPath(c, o);
    c.clip();
    c.strokeStyle = "rgba(255,255,255,0.12)";
    c.lineWidth = Math.max(0.6, f.len * 0.0034);
    for (var row = 0; row < 3; row++) {
      var srow = 0.18 + row * 0.20;
      for (var col = 0; col < 9; col++) {
        var s2 = srow + (col / 9) * 0.55;
        if (s2 > 0.94) { continue; }
        var idx = Math.round(clamp(s2, 0, 1) * o.N);
        var sp = o.spine[idx];
        var hw2 = bodyWidth(f, s2);
        var yo = (row - 1) * hw2 * 0.52;
        c.beginPath();
        c.arc(sp.x, sp.y + yo, hw2 * 0.55, -0.9, 0.9);
        c.stroke();
      }
    }
    c.restore();

    /* --- жаберная линия --- */
    var gi = Math.round(o.N * 0.26);
    var gs = o.spine[gi];
    var gw = bodyWidth(f, 0.26);
    c.beginPath();
    c.moveTo(gs.x + f.len * 0.01, gs.y - gw * 0.85);
    c.quadraticCurveTo(gs.x - f.len * 0.05, gs.y, gs.x + f.len * 0.01, gs.y + gw * 0.85);
    c.strokeStyle = "rgba(24,48,62,0.20)";
    c.lineWidth = Math.max(0.8, f.len * 0.0048);
    c.stroke();

    /* --- грудной плавник (колышется) --- */
    var pi = Math.round(o.N * 0.18);
    var ps = o.spine[pi];
    var pWave = Math.sin(f.tailPhase * 1.7) * 0.5 + 0.5;
    var pw = f.thick * 1.15;

    c.save();
    c.globalAlpha = 0.52;
    c.beginPath();
    c.moveTo(ps.x, ps.y + f.thick * 0.18);
    c.bezierCurveTo(
      ps.x - pw * 0.55, ps.y + pw * (0.45 + pWave * 0.22),
      ps.x - pw * 1.15, ps.y + pw * (0.95 + pWave * 0.18),
      ps.x - pw * 0.72, ps.y + pw * (1.25 + pWave * 0.20)
    );
    c.bezierCurveTo(
      ps.x - pw * 0.30, ps.y + pw * (0.95 + pWave * 0.15),
      ps.x + pw * 0.05, ps.y + pw * 0.55,
      ps.x, ps.y + f.thick * 0.18
    );
    c.closePath();
    c.fillStyle = f.finGrad;
    c.fill();

    c.strokeStyle = "rgba(232,248,255,0.24)";
    c.lineWidth = Math.max(0.6, f.len * 0.003);
    for (var t2 = 0; t2 < 5; t2++) {
      c.beginPath();
      c.moveTo(ps.x, ps.y + f.thick * 0.18);
      c.lineTo(ps.x - pw * (0.35 + t2 * 0.16), ps.y + pw * (0.85 + t2 * 0.10));
      c.stroke();
    }
    c.restore();

    /* --- глаз --- */
    var ex = f.len * 0.30, ey = -f.thick * 0.42, er = f.len * 0.048;
    c.save();
    c.translate(ex, ey);
    c.beginPath();
    c.arc(0, 0, er, 0, Math.PI * 2);
    c.fillStyle = f.eyeGrad;
    c.fill();

    c.beginPath();
    c.arc(er * 0.18, er * 0.06, er * 0.46, 0, Math.PI * 2);
    c.fillStyle = "rgba(12,18,24,0.92)";
    c.fill();

    c.beginPath();
    c.arc(-er * 0.22, -er * 0.30, er * 0.26, 0, Math.PI * 2);
    c.fillStyle = "rgba(255,255,255,0.85)";
    c.fill();
    c.restore();

    c.restore();
  }

  /* ---------- кадр ---------- */

  function render(t) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);

    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.55 + 0.16 * Math.sin(t * 0.6);
    ctx.drawImage(rayLayer, 0, 0, W, H);
    ctx.globalAlpha = 0.45 + 0.18 * Math.sin(t * 0.42 + 1.9);
    ctx.drawImage(causticLayer, Math.sin(t * 0.3) * W * 0.02, Math.sin(t * 0.52) * H * 0.012, W, H);
    ctx.restore();

    ctx.drawImage(sandLayer, 0, 0, W, H);

    for (var i = 0; i < weeds.length; i++) { drawWeed(ctx, weeds[i], t); }

    for (var b = 0; b < bubbles.length; b++) {
      var bb = bubbles[b];
      var wobX = Math.sin(t * 1.4 + bb.phase) * bb.wob;
      ctx.globalAlpha = bb.a;
      ctx.drawImage(bubbleSprite, bb.x + wobX - bb.r, bb.y - bb.r, bb.r * 2, bb.r * 2);
    }
    ctx.globalAlpha = 1;

    for (var fi = 0; fi < fishes.length; fi++) { drawFish(ctx, fishes[fi]); }

    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, W, H);
  }

  function update(dt, t) {
    for (var i = 0; i < fishes.length; i++) { updateFish(fishes[i], dt, W, H); }
    for (var b = 0; b < bubbles.length; b++) {
      var bb = bubbles[b];
      bb.y -= bb.vy * dt;
      bb.x += Math.sin(t * 1.4 + bb.phase) * bb.wob * dt * 0.6;
      if (bb.y < -12) { bubbles[b] = newBubble(W, H, false); }
    }
  }

  var last = 0, simT = 0;

  function frame(now) {
    if (!last) { last = now; }
    var dt = (now - last) / 1000;
    last = now;
    if (!(dt > 0)) { dt = 0; }
    if (dt > 0.05) { dt = 0.05; }
    simT += dt;
    update(dt, simT);
    render(simT);
    requestAnimationFrame(frame);
  }

  /* ---------- размеры и ввод ---------- */

  function resize() {
    var rect = canvas.getBoundingClientRect();
    var oldW = W, oldH = H;
    W = Math.max(320, Math.round(rect.width));
    H = Math.max(320, Math.round(rect.height));

    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);

    bgGrad = buildWater(W, H);
    vignette = buildVignette(W, H);
    sandLayer = buildSand(W, H);
    rayLayer = buildRays(W, H);
    causticLayer = buildCaustics(W, H);
    bubbleSprite = buildBubbleSprite(32);
    buildWeeds(W, H);
    buildBubbles(W, H);

    if (fishes.length === 0) {
      fishes.push(makeFish(W, H, 1.0, 0));
      fishes.push(makeFish(W, H, 0.44, 1));
      fishes.push(makeFish(W, H, 0.33, 1));
    } else {
      var kx = oldW > 1 ? W / oldW : 1;
      var ky = oldH > 1 ? H / oldH : 1;
      for (var i = 0; i < fishes.length; i++) {
        var f = fishes[i];
        f.x = clamp(f.x * kx, 20, W - 20);
        f.y = clamp(f.y * ky, 20, H - 20);
        f.len = Math.min(W, H) * 0.34 * f.sizeK;
        f.thick = f.len * 0.205;
        f.swayAmp = f.len * 0.05;
        f.speed = f.len * 0.60;
        buildFishGradients(f);
      }
    }
  }

  canvas.addEventListener("pointerdown", function (ev) {
    var rect = canvas.getBoundingClientRect();
    var px = (ev.clientX - rect.left) * (W / Math.max(1, rect.width));
    var py = (ev.clientY - rect.top) * (H / Math.max(1, rect.height));
    for (var i = 0; i < fishes.length; i++) {
      var f = fishes[i];
      var o = i * Math.min(W, H) * 0.05;
      f.target = {
        x: clamp(px + o, 30, W - 30),
        y: clamp(py + o, 30, H - 30)
      };
    }
  });

  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange", function () {
    setTimeout(resize, 220);
  });

  resize();
  requestAnimationFrame(frame);
})();