/* Crowd warm-up: live phone voting (host side).
   Backend: Supabase cw_* RPCs (security definer, host_key gated). */
(function () {
  var SB = 'https://ixzjhchfgicxgaqhmkku.supabase.co/rest/v1/rpc/';
  var KEY = 'sb_publishable_5MEQDil_WX4DGO0SHK099w_mSYoOMYA';
  var JOIN = location.href.replace(/[^/]*$/, '') + 'join.html';
  var D = window.DECK, API = window.DECKAPI;
  var $ = function (s) { return document.querySelector(s); };
  var room = null, curQ = '', lastSent = '', visible = true, cmpCounts = null, cmpKey = '', counts = null, pollT = null, busy = false;

  function rpc(fn, body) {
    return fetch(SB + fn, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) {
        if (!r.ok) return r.text().then(function (t) { var m = t; try { m = JSON.parse(t).message || t; } catch (e) {} throw new Error(m); });
        return r.status === 204 ? null : r.text().then(function (t) { return t ? JSON.parse(t) : null; });
      });
  }
  function save() { try { room ? localStorage.setItem('cw_host', JSON.stringify(room)) : localStorage.removeItem('cw_host'); } catch (e) {} }
  function load() {
    try { var r = JSON.parse(localStorage.getItem('cw_host') || 'null'); if (r && Date.now() - r.at < 4 * 3600e3) return r; } catch (e) {}
    return null;
  }
  function hostKey() {
    var a = new Uint8Array(18);
    (window.crypto || window.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function isVote(s) { return s.t === 'trivia' || !!s.v; }
  var REVEAL = 1;

  function stateFor() {
    var g = API.get(), s = g.s, base = { deck: D.id, kick: D.kick, acc: D.acc, i: g.i, e: s.e };
    if (isVote(s)) {
      var rv = g.st >= REVEAL;
      return Object.assign(base, {
        kind: 'vote', qkey: D.id + ':' + s.k, q: s.q,
        opts: s.o.map(function (o) { return s.t === 'trivia' ? o[1] : o[0] + '  ' + o[1]; }), letters: s.t === 'trivia',
        open: !rv, reveal: rv, answer: s.t === 'trivia' ? s.a : null
      });
    }
    if (s.t === 'title') return Object.assign(base, { kind: 'title', q: s.h });
    return Object.assign(base, { kind: 'hands', q: (s.q || s.h || '').replace(/<[^>]+>/g, '') });
  }

  function sync() {
    if (!room || !visible) { return; }
    var st = stateFor(), js = JSON.stringify(st);
    if (js !== lastSent) {
      lastSent = js;
      rpc('cw_set_state', { p_code: room.code, p_host_key: room.key, p_state: st }).then(function () { setStatus(''); })
        .catch(function (e) { lastSent = ''; setStatus(/not host/.test(e.message) ? 'Room expired — start a new one' : 'Offline — retrying…'); });
    }
    var qk = D.id + ':' + API.get().s.k;
    if (qk !== curQ) { curQ = qk; counts = null; setVotes(isVote(API.get().s) ? 0 : null); }
    paintBars();
  }

  function pollCounts() {
    clearTimeout(pollT);
    pollT = setTimeout(pollCounts, 1500);
    if (!room || busy || !visible) return;
    var s = API.get().s;
    if (!isVote(s)) { setVotes(null); return; }
    if (!lastSent) sync();
    busy = true;
    var qk = D.id + ':' + s.k;
    if (s.cmp && cmpKey !== s.cmp) { cmpKey = s.cmp; cmpCounts = null;
      rpc('cw_counts', { p_code: room.code, p_qkey: D.id + ':' + s.cmp }).then(function (r) { cmpCounts = r; paintBars(); }).catch(function () { cmpKey = ''; }); }
    rpc('cw_counts', { p_code: room.code, p_qkey: qk }).then(function (r) {
      busy = false;
      if (API.get().s.k + '' !== qk.split(':').pop()) return;
      counts = r || { total: 0, counts: {} };
      setVotes(counts.total);
      paintBars();
    }).catch(function () { busy = false; });
  }

  function setVotes(n) {
    var el = $('.votes');
    if (!el) return;
    if (n == null) { el.style.display = 'none'; return; }
    el.style.display = '';
    el.textContent = '📱 ' + n + (n === 1 ? ' vote' : ' votes');
  }
  function setStatus(t) { var el = $('.livestat'); if (el) el.textContent = t; }

  function paintBars() {
    var g = API.get(), tiles = document.querySelectorAll('.card .tile');
    var show = room && isVote(g.s) && g.st >= REVEAL && counts && counts.total > 0;
    tiles.forEach(function (t, k) {
      var f = t.querySelector('.fill'), p = t.querySelector('.pct');
      if (!show) { if (f) f.remove(); if (p) p.remove(); return; }
      var n = (counts.counts && counts.counts[k]) || 0, pct = Math.round(n / counts.total * 100);
      if (!f) { f = document.createElement('div'); f.className = 'fill'; t.insertBefore(f, t.firstChild); }
      if (!p) { p = document.createElement('span'); p.className = 'pct'; t.appendChild(p); }
      requestAnimationFrame(function () { f.style.width = pct + '%'; });
      var was = '';
      if (g.s.cmp && cmpCounts && cmpCounts.total > 0) { was = '<small>was ' + Math.round(((cmpCounts.counts && cmpCounts.counts[k]) || 0) / cmpCounts.total * 100) + '%</small>'; }
      p.innerHTML = pct + '%' + was;
    });
  }

  function showJoin(on) {
    var j = $('.join');
    if (!on) { j.classList.remove('on'); return; }
    var url = JOIN + '?c=' + room.code;
    $('.jcode').textContent = room.code;
    $('.jurl').textContent = JOIN.replace(/^https?:\/\//, '');
    try {
      var qr = qrcode(0, 'M'); qr.addData(url); qr.make();
      $('.jqr').innerHTML = qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
    } catch (e) { $('.jqr').textContent = url; }
    j.classList.add('on');
  }

  function start(fresh) {
    if (room && !fresh) { showJoin(true); return; }
    setStatus('Starting…');
    var key = hostKey();
    rpc('cw_create_room', { p_host_key: key }).then(function (code) {
      room = { code: code, key: key, at: Date.now() }; save(); lastSent = '';
      $('.livepill').style.display = ''; $('.livepill').textContent = '📱 ' + code;
      setStatus(''); sync(); pollCounts(); showJoin(true);
    }).catch(function () {
      setStatus('');
      alert('Couldn’t reach the voting server. Check the Wi-Fi — hands-up still works fine.');
    });
  }

  window.CWLIVE = { sync: sync, toggle: function () { $('.join').classList.contains('on') ? showJoin(false) : start(false); } };
  $('.pbtn').onclick = window.CWLIVE.toggle;
  $('.livepill').onclick = window.CWLIVE.toggle;
  $('.jclose').onclick = function () { showJoin(false); };
  $('.jnew').onclick = function () { start(true); };

  if ('IntersectionObserver' in window) {
    visible = false;
    new IntersectionObserver(function (es) {
      var v = es[es.length - 1].intersectionRatio >= 0.5;
      if (v && !visible) { visible = true; lastSent = ''; sync(); pollCounts(); } else if (!v) visible = false;
    }, { threshold: [0, 0.5, 1] }).observe(document.querySelector('.stage'));
  }
  room = load();
  if (room) { $('.livepill').style.display = ''; $('.livepill').textContent = '📱 ' + room.code; sync(); pollCounts(); }
})();
