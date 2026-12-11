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

  /* PAC port map (SVG) with a catheter-type toggle. Rows reveal → matching hub highlights.
     Port positions per Edwards IFU: proximal injectate 30 cm, RA (VIP) infusion 31 cm, RV infusion 19 cm. */
  function ports(host) {
    var TYPES = {
      td: { n: 'Standard TD + VIP', hubs: ['distal', 'prox', 'inf', 'bal', 'therm'] },
      vipp: { n: 'VIP+ (RV port)', hubs: ['distal', 'prox', 'inf', 'rv', 'bal', 'therm'] },
      ccombo: { n: 'CCOmbo (5W · 4S)', hubs: ['distal', 'prox', 'inf', 'bal', 'therm', 'fil', 'opt'] }
    };
    var H = {
      distal: ['#F2C200', 'Distal · PA (tip)'], prox: ['#2F7FD8', 'Proximal injectate · RA @ 30 cm'], inf: ['#E9E9E9', 'VIP infusion · RA @ 31 cm'],
      rv: ['#7A5BB5', 'RV infusion · RV @ 19 cm'], bal: ['#C21E1E', 'Balloon · ≤1.5 mL air'], therm: ['#7A7A7A', 'Thermistor → CO cable'],
      fil: ['#3E7C8C', 'Thermal filament → CCO cable'], opt: ['#E07B1F', 'Optical module → SvO₂']
    };
    var type = 'td', focusId = null;
    host.innerHTML = '<div class="mcard light"><div class="meyb"><span class="mt">PA catheter · lumens &amp; connectors</span><span class="mstate">Edwards</span></div>' +
      '<div class="ptog"></div><div class="psvgw"></div></div>';
    var tog = host.querySelector('.ptog'), wrap = host.querySelector('.psvgw');
    Object.keys(TYPES).forEach(function (k) { var b = document.createElement('button'); b.textContent = TYPES[k].n; b.setAttribute('data-t', k);
      b.onclick = function (e) { e.stopPropagation(); type = k; focusId = null; draw(); b.blur(); }; tog.appendChild(b); });
    function draw() {
      var hs = TYPES[type].hubs, step = 46, top = 26, Hh = top * 2 + step * (hs.length - 1), cy = Hh / 2;
      var svg = '<svg viewBox="0 0 540 ' + Hh + '" class="psvg"><g class="hub" data-port="intro"><rect x="6" y="' + (cy - 17) + '" width="154" height="34" rx="6" fill="#efefef" stroke="#555"/><text x="16" y="' + (cy + 5) + '" font-size="12" fill="#222" font-weight="700">INTRODUCER · TO PT</text></g>';
      hs.forEach(function (id, i) {
        var y = top + i * step, h = H[id], isNew = (type === 'vipp' && id === 'rv') || (type === 'ccombo' && (id === 'fil' || id === 'opt'));
        svg += '<g class="hub" data-port="' + id + '"><path d="M160 ' + cy + ' C 225 ' + cy + ', 225 ' + y + ', 292 ' + y + '" stroke="' + h[0] + '" stroke-width="6" fill="none" stroke-linecap="round"/>' +
          '<rect x="292" y="' + (y - 13) + '" width="34" height="26" rx="5" fill="' + h[0] + '" stroke="#555"/>' +
          '<text x="336" y="' + (y + 5) + '" font-size="14" font-weight="700" fill="#222">' + h[1] + '</text>' +
          (isNew ? '<text x="300" y="' + (y + 4) + '" font-size="10" font-weight="900" fill="#fff">NEW</text>' : '') + '</g>';
      });
      wrap.innerHTML = svg + '</svg>';
      tog.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-t') === type); });
      apply();
    }
    function apply() { host.querySelectorAll('.hub').forEach(function (h) { var on = !focusId || h.getAttribute('data-port') === focusId; h.style.opacity = on ? 1 : .22; }); }
    draw();
    return { focus: function (id) { focusId = id || null; apply(); }, destroy: function () {} };
  }

  /* Philips-style Right Heart C.O. procedure + Hemo Calc (presenter-driven; scripted trials).
     Values are mock. Comp constant shown is an example: the real one comes from SCU 10-404 Appendix A. */
  function co(host, cfg) {
    var c = Object.assign({ trials: [['normal', 3.4, 21.4], ['uneven', 4.1, 22.0], ['normal', 3.6, 21.7], ['normal', 3.5, 21.9]],
      ht: 69, wt: 78, hr: 116, map: 62, pas: 46, pad: 24, ra: 14, pawp: 22, cc: '0.542' }, cfg || {});
    var bsa = 0.007184 * Math.pow(c.wt, .425) * Math.pow(c.ht * 2.54, .725);
    var T = [], sel = -1, busy = false, view = 'co', saved = null, calcd = false, waitEnd = 0;
    host.innerHTML = '<div class="mcard"><div class="meyb"><span class="mt">IntelliVue · Cardiac Output</span><span class="mstate">Simulated · mock values</span></div><div class="coscr"></div></div>';
    var scr = host.querySelector('.coscr');
    function avg() { var k = T.filter(function (t) { return !t.rej; }); if (!k.length) return null; return k.reduce(function (a, t) { return a + t.v; }, 0) / k.length; }
    function f(x, d) { return x == null ? '— —' : x.toFixed(d); }
    function render() {
      var now = Date.now(), waiting = now < waitEnd, h = '';
      h += '<div class="cohd"><span>' + (view === 'co' ? 'C.O. · Right Heart' : 'Hemo Calc') + '</span><span>Tblood 37.1 °C · CompCt ' + c.cc + '*</span></div>';
      if (view === 'co') {
        h += '<div class="cocv"><canvas></canvas></div><table class="cotb"><tr><th></th>';
        for (var i = 0; i < 5; i++) h += '<th class="' + (i === sel ? 'sel' : '') + (T[i] && T[i].rej ? ' rej' : '') + '" data-i="' + i + '">T' + (i + 1) + '</th>';
        h += '</tr>';
        [['C.O.', function (t) { return f(t.v, 2); }], ['C.I.', function (t) { return f(t.v / bsa, 2); }], ['Tinj', function (t) { return t.ti.toFixed(1); }]].forEach(function (r) {
          h += '<tr><td class="rl">' + r[0] + '</td>';
          for (var i = 0; i < 5; i++) h += '<td class="' + (i === sel ? 'sel' : '') + (T[i] && T[i].rej ? ' rej' : '') + '" data-i="' + i + '">' + (T[i] ? r[1](T[i]) : '') + '</td>';
          h += '</tr>';
        });
        var a = avg();
        h += '</table><div class="coavg">Average <b>' + f(a, 2) + '</b> L/min · C.I. <b>' + f(a == null ? null : a / bsa, 2) + '</b> L/min/m²' + (saved != null ? ' <span class="ok">✓ saved</span>' : '') + '</div>';
        var msg = busy ? 'Measuring… inject smoothly, under 4 s' : waiting ? 'Wait ≥ 1 min between injections (sped up here: ' + Math.ceil((waitEnd - now) / 1000) + ' s)' :
          T.length >= 5 ? 'Maximum of 5 trials reached' : (T.length ? 'Ready for new measurement' : 'Ready for new measurement · end-expiration, 10 mL room temp, blue port');
        h += '<div class="comsg">' + msg + '</div>';
        h += '<div class="cokeys"><button data-k="start"' + (busy || waiting || T.length >= Math.min(5, c.trials.length) ? ' disabled' : '') + '>Start C.O.</button>' +
          '<button data-k="rej"' + (sel < 0 || !T[sel] ? ' disabled' : '') + '>' + (T[sel] && T[sel].rej ? 'Accept trial' : 'Reject trial') + '</button>' +
          '<button data-k="save"' + (!T.length || busy ? ' disabled' : '') + '>Save C.O.</button>' +
          '<button data-k="hemo"' + (saved == null ? ' disabled' : '') + '>Hemo Calc</button></div>';
      } else {
        var cov = saved, ci = cov / bsa, mp = Math.round((c.pas + 2 * c.pad) / 3), sv = cov / c.hr * 1000, svi = sv / bsa;
        var inp = [['HR', c.hr, '/min'], ['ABPm', c.map, 'mmHg'], ['PAP', c.pas + '/' + c.pad + ' (' + mp + ')', 'mmHg'], ['RA (CVP)', c.ra, 'mmHg'], ['PAWP', c.pawp, 'mmHg'], ['C.O.', cov.toFixed(2), 'L/min'], ['Height', c.ht, 'in'], ['Weight (dry)', c.wt, 'kg'], ['BSA (DuBois)', bsa.toFixed(2), 'm²']];
        h += '<div class="hcgrid">' + inp.map(function (x) { return '<div><small>' + x[0] + '</small><b>' + x[1] + '</b><i>' + x[2] + '</i></div>'; }).join('') + '</div>';
        if (calcd) {
          var svr = (c.map - c.ra) * 80 / cov, pvr = (mp - c.pawp) * 80 / cov;
          var out = [['C.I.', ci.toFixed(2), '2.5–4.0', ci < 2.5], ['SV', sv.toFixed(0), '60–100 mL', sv < 60], ['SVI', svi.toFixed(1), '33–47', svi < 33], ['SVR', svr.toFixed(0), '800–1200', svr > 1200 || svr < 800],
            ['SVRI', (svr * bsa).toFixed(0), '1970–2390', false], ['PVR', pvr.toFixed(0), '100–300', pvr > 300], ['PVRI', (pvr * bsa).toFixed(0), '255–285', pvr * bsa > 285], ['LVSWI', (svi * (c.map - c.pawp) * .0136).toFixed(1), '50–62', true], ['RVSWI', (svi * (mp - c.ra) * .0136).toFixed(1), '7.9–9.7', true]];
          h += '<div class="hcout">' + out.map(function (x) { return '<div class="' + (x[3] ? 'ab' : '') + '"><small>' + x[0] + '</small><b>' + x[1] + '</b><i>' + x[2] + '</i></div>'; }).join('') + '</div>';
        }
        h += '<div class="comsg">' + (calcd ? 'Calculation stored · document CO, CI, SVR, PVR, LVSWI, RVSWI + drips running' : 'Verify height and <b>dry</b> weight · MAP, RA and PAWP must be accurate') + '</div>';
        h += '<div class="cokeys"><button data-k="back">C.O.</button><button data-k="calc"' + (calcd ? ' disabled' : '') + '>Perform Calc</button></div>';
      }
      scr.innerHTML = h;
      scr.querySelectorAll('[data-i]').forEach(function (e) { e.onclick = function (ev) { ev.stopPropagation(); var i = +e.getAttribute('data-i'); if (T[i]) { sel = i; render(); } }; });
      scr.querySelectorAll('button').forEach(function (b) { b.onclick = function (ev) { ev.stopPropagation(); act(b.getAttribute('data-k')); b.blur(); }; });
      if (view === 'co') drawCurve();
    }
    function drawCurve() {
      var cv = scr.querySelector('canvas'), box = cv.parentNode.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, W = box.width, H = box.height;
      if (!W) return; cv.width = W * dpr; cv.height = H * dpr; var x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.strokeStyle = '#1d3320'; x.setLineDash([3, 5]); x.beginPath(); x.moveTo(0, H - 8); x.lineTo(W, H - 8); x.stroke(); x.setLineDash([]);
      var t = T[sel >= 0 ? sel : T.length - 1]; if (!t) return;
      x.strokeStyle = t.rej ? '#666' : '#3BE03B'; x.lineWidth = 2; x.beginPath();
      var upto = t.prog == null ? 1 : t.prog;
      for (var px = 0; px <= W * upto; px++) { var tt = px / W * 14, v = tdCurve(t.k, tt), y = H - 8 - v / 1.35 * (H - 16); px ? x.lineTo(px, y) : x.moveTo(px, y); }
      x.stroke();
    }
    function act(k) {
      if (k === 'start' && !busy) {
        var tr = c.trials[T.length]; if (!tr) return;
        var t = { k: tr[0], v: tr[1], ti: tr[2], prog: 0, rej: false }; T.push(t); sel = T.length - 1; busy = true; saved = null;
        var t0 = Date.now(), iv = setInterval(function () { t.prog = Math.min(1, (Date.now() - t0) / 2400); if (t.prog >= 1) { clearInterval(iv); t.prog = null; busy = false; waitEnd = Date.now() + 4000; } render(); }, 60);
        var w = setInterval(function () { if (!scr.isConnected) return clearInterval(w); if (Date.now() < waitEnd + 200) render(); else if (!busy) clearInterval(w); }, 500);
      } else if (k === 'rej' && T[sel]) { T[sel].rej = !T[sel].rej; saved = null; }
      else if (k === 'save') { saved = avg(); }
      else if (k === 'hemo' && saved != null) { view = 'hemo'; calcd = false; }
      else if (k === 'back') { view = 'co'; }
      else if (k === 'calc') { calcd = true; }
      render();
    }
    requestAnimationFrame(render);
    return { destroy: function () { }, act: act };
  }
  return { mount: mount, curves: curves, ports: ports, co: co };
})();
