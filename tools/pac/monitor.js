/* PAC primer: bedside-monitor panels (IntelliVue-style black screen inside a Swiss Grid card).
   Waveform shapes adapted from Scott's PACU PA catheter page (pacu-education/pa-catheter).
   Simulated, for education only. Mock patient data. */
window.PACMON = (function () {
  var g = function (x, m, s) { return Math.exp(-((x - m) * (x - m)) / (2 * s * s)); };
  var gw = function (x, m, s) { return g(x, m, s) + g(x + 1, m, s) + g(x - 1, m, s); };
  function ecg(p, pvc) {
    if (pvc) return 1.1 * g(p, .22, .028) - 0.55 * g(p, .30, .045) - 0.35 * g(p, .50, .07);
    return .15 * g(p, .10, .022) - .12 * g(p, .185, .007) + 1.0 * g(p, .20, .009) - .25 * g(p, .215, .009) + .3 * g(p, .45, .045);
  }
  function raS(p, mean) { return mean - 1.3 + 2.5 * gw(p, .26, .03) + 1.2 * gw(p, .32, .02) - 1.0 * gw(p, .40, .04) + 2.6 * gw(p, .60, .05) - 0.8 * gw(p, .74, .05); }
  function pawpS(p, mean) { return mean - 1.5 + 3 * gw(p, .34, .035) + .5 * gw(p, .41, .02) + 4.2 * gw(p, .68, .06) - 1 * gw(p, .83, .06); }
  function paN(p) { /* 0..1 PA shape with dicrotic notch */
    var v;
    if (p >= .23 && p < .50) { var u = (p - .23) / .27; v = u < .35 ? 10 + 15 * Math.sin(Math.PI / 2 * u / .35) : 10 + 15 * (1 - .45 * Math.pow((u - .35) / .65, 1.3)); }
    else { var q = p < .23 ? p + 1 : p; v = 10 + 8.25 * Math.exp(-(q - .5) / .18) - 1.6 * g(q, .508, .011) + 1.1 * g(q, .54, .016); }
    return (v - 10) / 15;
  }
  function rvS(p, sys) {
    if (p >= .22 && p < .50) { var u = (p - .22) / .28;
      if (u < .3) return 6 + (sys - 6) * Math.sin(Math.PI / 2 * u / .3);
      if (u < .75) return sys - (sys * .08) * ((u - .3) / .45);
      return 1 + (sys * .92 - 1) * (1 - (u - .75) / .25); }
    var q = p < .22 ? p + 1 : p; return 1 + 4 * ((q - .5) / .72) + 1.2 * g(q, 1.16, .03);
  }
  /* Second-order damping filters (natural freq Hz, damping ratio) */
  var DAMP = { over: { fn: 2.2, z: 1.4 }, under: { fn: 9, z: .08 }, sqopt: { fn: 11, z: .32 }, sqover: { fn: 2.2, z: 1.4 }, squnder: { fn: 9, z: .08 } };
  var LABEL = { ra: 'RA', rv: 'RV', pa: 'PA', pawp: 'PAWP' };

  function nums(c, mode) {
    var o = c.off || 0, s = c.sys, d = c.dia, w = c.pawp;
    var r = function (x) { return Math.round(x); };
    var mean = function (a, b) { return r((a + 2 * b) / 3); };
    switch (mode) {
      case 'ra': return { lab: 'PAP', big: '', mean: r(c.ra + o) };
      case 'rv': case 'rvmig': return { lab: 'PAP', big: r(s + o) + '/' + r(2 + o), mean: r((s + 4) / 3 + o) };
      case 'pawp': return { lab: 'PAWP', big: '', mean: r(w + o) };
      case 'spwedge': return { lab: 'PAP', big: r(w + 3 + o) + '/' + r(w - 2 + o), mean: r(w + o) };
      case 'overwedge': return { lab: 'PAWP', big: '', mean: '— —' };
      case 'over': case 'sqover': return { lab: 'PAP', big: r(s - 7 + o) + '/' + r(d + 4 + o), mean: mean(s - 7 + o, d + 4 + o) };
      case 'under': case 'squnder': return { lab: 'PAP', big: r(s + 8 + o) + '/' + r(d - 3 + o), mean: mean(s + 8 + o, d - 3 + o) };
      default: return { lab: 'PAP', big: r(s + o) + '/' + r(d + o), mean: mean(s + o, d + o) };
    }
  }

  function mount(host, cfg) {
    var c = Object.assign({ mode: 'pa', sys: 46, dia: 24, pawp: 22, ra: 14, hr: 108, scale: 60, off: 0, vol: 0, thr: 1.0, title: 'Distal (PA) channel' }, cfg || {});
    host.innerHTML =
      '<div class="mcard"><div class="meyb"><span class="mt">' + c.title + '</span><span class="mstate"></span></div>' +
      '<div class="scr"><div class="malarm"></div><div class="cw"><canvas></canvas></div>' +
      '<div class="mnum"><div class="nhr"><small>HR</small><b>' + c.hr + '</b></div>' +
      '<div class="npap"><small class="nl">PAP</small><b class="nb"></b><span class="nm"></span></div>' +
      '<div class="nnote">Simulated · education only</div></div></div></div>';
    var cv = host.querySelector('canvas'), ctx = cv.getContext('2d');
    var W = 0, H = 0, t = 0, last = null, prevX = null, prev = null, raf = 0, dead = false;
    var fx = null, fv = 0, DT = 1 / 500, WIN = 5, modeT = 0, curMode = c.mode;
    function size() { var r = cv.parentNode.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; W = r.width; H = r.height; if (!W || !H) return; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); grid(0, W); prevX = null; }
    function sc() { return curMode === 'ra' ? 30 : c.scale; }
    function grid(x0, x1) {
      ctx.save(); ctx.beginPath(); ctx.rect(x0, 0, x1 - x0, H); ctx.clip();
      ctx.fillStyle = '#000'; ctx.fillRect(x0, 0, x1 - x0, H);
      ctx.strokeStyle = '#1d3320'; ctx.setLineDash([3, 5]); ctx.lineWidth = 1; ctx.font = '10px "Source Sans 3",sans-serif'; ctx.fillStyle = '#6f7a70';
      var S = sc(), st = S / 4;
      for (var i = 0; i <= 4; i++) { var v = i * st, y = yP(v); ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); if (x0 < 26) ctx.fillText(String(v), 3, y - 3); }
      ctx.restore();
    }
    function yE(v) { return 14 + H * .22 - v * H * .17; }
    function yP(v) { var top = H * .40, h = H * .56; return top + h - (Math.max(-2, Math.min(sc() * 1.06, v)) / sc()) * h; }
    function rawP(p, n, time) {
      var m = curMode;
      if (m === 'ra') return raS(p, c.ra);
      if (m === 'rv') return rvS(p, c.sys);
      if (m === 'rvmig') return (n % 4 === 3) ? rvS(p, c.sys * .7) : rvS(p, c.sys);
      if (m === 'pawp' || m === 'spwedge') return pawpS(p, c.pawp);
      if (m === 'overwedge') { var tw = modeT % 10; return c.pawp + 16 * (1 - Math.exp(-tw / 2.2)) + .4 * gw(p, .68, .06); }
      if (m === 'balloon') { return c.vol >= c.thr && c.vol <= 1.55 ? pawpS(p, c.pawp) : c.dia + (c.sys - c.dia) * paN(p); }
      if (m === 'sqopt' || m === 'sqover' || m === 'squnder') { var ph = time % 6; if (ph > 2.0 && ph < 2.6) return sc() * .96; }
      return c.dia + (c.sys - c.dia) * paN(p);
    }
    function sample(time) {
      var RR = 60 / c.hr, n = Math.floor(time / RR), p = time / RR - n;
      var pvc = curMode === 'rvmig' && n % 4 === 3;
      var e = ecg(p, pvc), pr = rawP(p, n, time) + (c.off || 0) + 0.9 * Math.sin(2 * Math.PI * time / 4);
      var f = DAMP[curMode];
      if (f) { var w = 2 * Math.PI * f.fn; if (fx === null) { fx = pr; fv = 0; } var a = w * w * (pr - fx) - 2 * f.z * w * fv; fv += a * DT; fx += fv * DT; pr = fx; } else { fx = null; }
      return [e, pr];
    }
    function draw(ts) {
      if (dead) return;
      raf = requestAnimationFrame(draw);
      if (!W) { size(); if (!W) return; }
      var dt = last === null ? 0 : Math.min(.1, (ts - last) / 1000); last = ts;
      var speed = W / WIN, steps = Math.round(dt / DT);
      ctx.lineWidth = 2; ctx.lineJoin = 'round';
      for (var i = 0; i < steps; i++) {
        t += DT; modeT += DT;
        var x = (t % WIN) * speed, s = sample(t);
        if (prevX !== null && x >= prevX) {
          grid(prevX + 1, Math.min(W, x + 14));
          ctx.strokeStyle = '#3BE03B'; ctx.beginPath(); ctx.moveTo(prevX, yE(prev[0])); ctx.lineTo(x, yE(s[0])); ctx.stroke();
          ctx.strokeStyle = curMode === 'ra' ? '#4FA3FF' : '#F2E600'; ctx.beginPath(); ctx.moveTo(prevX, yP(prev[1])); ctx.lineTo(x, yP(s[1])); ctx.stroke();
        }
        prevX = x; prev = s;
      }
    }
    function paint() {
      var m = curMode, nm = nums(c, m === 'balloon' ? (c.vol >= c.thr && c.vol <= 1.55 ? 'pawp' : 'pa') : m === 'sqopt' ? 'pa' : m);
      var np = host.querySelector('.npap');
      np.style.color = m === 'ra' ? '#4FA3FF' : '#F2E600';
      np.querySelector('.nl').textContent = m === 'ra' ? 'CVP' : nm.lab;
      np.querySelector('.nb').textContent = nm.big;
      np.querySelector('.nm').textContent = '(' + nm.mean + ')';
      var al = host.querySelector('.malarm'), msg = '';
      if (m === 'spwedge') msg = '*** PAP Sys Low';
      else if (m === 'rvmig') msg = '*** PAP Dia Low · PVCs';
      else if (m === 'overwedge') msg = 'Balloon ' + (c.vol || .4).toFixed(2) + ' mL · over-wedged';
      al.textContent = msg; al.style.display = msg ? '' : 'none';
      var ms = host.querySelector('.mstate');
      ms.textContent = c.stateLabel || (LABEL[m] ? LABEL[m] + ' waveform' : '');
    }
    var ro = window.ResizeObserver ? new ResizeObserver(function () { size(); }) : null;
    if (ro) ro.observe(cv.parentNode);
    paint(); raf = requestAnimationFrame(draw);
    return {
      cfg: c,
      mode: function (m, label) { if (m && m !== curMode) { curMode = m; modeT = 0; fx = null; grid(0, W); prevX = null; } c.stateLabel = label || ''; paint(); },
      set: function (k, v) { c[k] = v; paint(); },
      destroy: function () { dead = true; cancelAnimationFrame(raf); if (ro) ro.disconnect(); }
    };
  }

  /* Static thermodilution curves (temperature change vs time). */
  function tdCurve(kind, t) {
    var rise = function (t0, tp) { return t < t0 ? 0 : Math.min(1, (t - t0) / tp); };
    switch (kind) {
      case 'normal': return t < .4 ? 0 : t < 1.4 ? Math.sin(Math.PI / 2 * (t - .4)) : Math.exp(-(t - 1.4) / 1.5);
      case 'lowco': return t < .5 ? 0 : t < 2.3 ? 1.25 * Math.sin(Math.PI / 2 * (t - .5) / 1.8) : 1.25 * Math.exp(-(t - 2.3) / 3.6);
      case 'uneven': { var a = t < .4 ? 0 : t < 1.1 ? .55 * Math.sin(Math.PI / 2 * (t - .4) / .7) : t < 1.6 ? .55 - .18 * Math.sin(Math.PI * (t - 1.1) / .5) : t < 2.4 ? .55 + .4 * Math.sin(Math.PI / 2 * (t - 1.6) / .8) : .95 * Math.exp(-(t - 2.4) / 1.6); return a; }
      case 'erratic': case 'erratic2': case 'erratic3': {
        var ph = kind === 'erratic' ? 0 : kind === 'erratic2' ? 1.3 : 2.4;
        var b = t < .5 ? 0 : t < 1.6 ? .8 * Math.sin(Math.PI / 2 * (t - .5) / 1.1) : .8 * Math.exp(-(t - 1.6) / 4.5);
        return b + (t > 1.6 ? .16 * Math.sin(t * 3.1 + ph) * Math.exp(-(t - 1.6) / 9) : 0);
      }
      case 'drift': return (t < .4 ? 0 : t < 1.4 ? Math.sin(Math.PI / 2 * (t - .4)) : Math.exp(-(t - 1.4) / 1.5)) + .03 * Math.max(0, t - 2);
      default: return 0;
    }
  }
  function curves(host, list) {
    host.innerHTML = '<div class="mcard"><div class="meyb"><span class="mt">C.O. trials · bolus thermodilution</span><span class="mstate">Simulated</span></div><div class="cgrid"></div></div>';
    var gridEl = host.querySelector('.cgrid');
    list.forEach(function (k, i) {
      var d = document.createElement('div'); d.className = 'cbox';
      d.innerHTML = '<span class="cl">' + 'ABCD'.charAt(i) + '</span><canvas></canvas>';
      gridEl.appendChild(d);
      var cv = d.querySelector('canvas');
      requestAnimationFrame(function () {
        var r = d.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, W = r.width, H = r.height;
        if (!W) return; cv.width = W * dpr; cv.height = H * dpr; var x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
        x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
        x.strokeStyle = '#1d3320'; x.setLineDash([3, 5]); x.beginPath(); x.moveTo(0, H - 14); x.lineTo(W, H - 14); x.stroke(); x.setLineDash([]);
        x.strokeStyle = '#3BE03B'; x.lineWidth = 2; x.beginPath();
        for (var px = 0; px <= W; px++) { var tt = px / W * 14, v = tdCurve(k, tt), y = H - 14 - v / 1.35 * (H - 30); px ? x.lineTo(px, y) : x.moveTo(px, y); }
        x.stroke();
      });
    });
    return { destroy: function () {} };
  }

  /* PAC port map (SVG). Rows reveal → matching hub highlights. */
  function ports(host) {
    var hubs = [
      ['distal', '#F2C200', 'Distal · PA', 'yellow'],
      ['prox', '#2F7FD8', 'Proximal · RA / injectate', 'blue'],
      ['bal', '#C21E1E', 'Balloon · ≤1.5 mL air', 'red'],
      ['therm', '#7A7A7A', 'Thermistor', 'gray'],
      ['inf', '#B8B8B8', 'Extra infusion lumen', 'white']
    ];
    var svg = '<svg viewBox="0 0 520 330" class="psvg"><rect x="10" y="148" width="150" height="34" rx="6" fill="#efefef" stroke="#ccc"/><text x="22" y="170" font-size="13" fill="#555" font-weight="700">TO PATIENT · SLEEVE</text>';
    hubs.forEach(function (h, i) {
      var y = 34 + i * 64;
      svg += '<g class="hub" data-port="' + h[0] + '"><path d="M160 165 C 230 165, 230 ' + y + ', 300 ' + y + '" stroke="' + h[1] + '" stroke-width="7" fill="none" stroke-linecap="round"/>' +
        '<rect x="300" y="' + (y - 15) + '" width="40" height="30" rx="5" fill="' + h[1] + '" stroke="#555"/>' +
        '<text x="352" y="' + (y + 5) + '" font-size="16" font-weight="700" fill="#222">' + h[2] + '</text></g>';
    });
    svg += '</svg>';
    host.innerHTML = '<div class="mcard light"><div class="meyb"><span class="mt">PA catheter · 5 lumens</span><span class="mstate">Edwards</span></div>' + svg + '</div>';
    return {
      focus: function (id) { host.querySelectorAll('.hub').forEach(function (h) { var on = !id || h.getAttribute('data-port') === id; h.style.opacity = on ? 1 : .22; }); },
      destroy: function () {}
    };
  }
  return { mount: mount, curves: curves, ports: ports };
})();
