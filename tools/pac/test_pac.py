"""Playbook §8 tests for pac.html: layout screenshots at 1280x720, mocked live room
(host + phone in separate contexts), tally, and a PCO regression. Usage:
  PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers python3 test_pac.py /home/claude/crowd-warmup /home/claude/pactest/out
"""
import json, sys, os, threading, http.server, functools, re
from playwright.sync_api import sync_playwright
REPO, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=REPO)
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8765), H)
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:8765/'

DB = {'state': None, 'votes': {}, 'n': 0}
def rpc(route):
    fn = route.request.url.rsplit('/', 1)[-1]
    b = json.loads(route.request.post_data or '{}')
    if fn == 'cw_create_room': return route.fulfill(status=200, body=json.dumps('TEST'), content_type='application/json')
    if fn == 'cw_set_state': DB['n'] += 1; DB['state'] = dict(b['p_state'], _t=DB['n']); return route.fulfill(status=204, body='')
    if fn == 'cw_get_state': return route.fulfill(status=200, body=json.dumps(DB['state']), content_type='application/json')
    if fn == 'cw_join': return route.fulfill(status=204, body='')
    if fn == 'cw_vote':
        st = DB['state'] or {}
        if not st.get('open') or not (0 <= b['p_choice'] < len(st.get('opts', []))):
            return route.fulfill(status=400, body=json.dumps({'message': 'closed or out of range'}))
        DB['votes'].setdefault(b['p_qkey'], {})[b['p_voter']] = b['p_choice']; return route.fulfill(status=204, body='')
    if fn == 'cw_counts':
        v = DB['votes'].get(b['p_qkey'], {}); c = {}
        for ch in v.values(): c[str(ch)] = c.get(str(ch), 0) + 1
        return route.fulfill(status=200, body=json.dumps({'total': len(v), 'counts': c}), content_type='application/json')
    if fn == 'cw_scores': return route.fulfill(status=200, body=json.dumps({'teams': [], 'rounds': 0}), content_type='application/json')
    return route.fulfill(status=404, body='')

problems = []
with sync_playwright() as p:
    br = p.chromium.launch()
    # ---------- 1. layout pass: every slide, fully revealed ----------
    ctx = br.new_context(viewport={'width': 1280, 'height': 720})
    ctx.route('**/rest/v1/rpc/**', rpc)
    ctx.route(re.compile(r'https://fonts\.(googleapis|gstatic)\.com/.*'), lambda r: r.abort())
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE + 'pac.html'); pg.wait_for_timeout(400)
    n = pg.evaluate('window.DECK.slides.length')
    for k in range(n):
        pg.keyboard.press('a'); pg.wait_for_timeout(900)
        # overflow check: anything inside .card spilling below the card's bottom edge
        ov = pg.evaluate('''()=>{const c=document.querySelector('.card').getBoundingClientRect();let bad=[];
          document.querySelectorAll('.card *').forEach(e=>{const r=e.getBoundingClientRect();if(r.height&&r.bottom>c.bottom+2&&getComputedStyle(e).visibility!=='hidden'&&!e.closest('.off'))bad.push(e.className+':'+Math.round(r.bottom-c.bottom))});
          const sw=[...document.querySelectorAll('.card .tile,.card .row,.card .ans,.card .fn')].filter(e=>e.scrollHeight>e.clientHeight+2).map(e=>e.className);
          return bad.slice(0,4).concat(sw.slice(0,3).map(x=>'clip:'+x))}''')
        if ov: problems.append(f'slide {k+1}: overflow {ov}')
        pg.screenshot(path=f'{OUT}/s{k+1:02d}.png')
        pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(150)
    if errs: problems.append('page errors: ' + '; '.join(errs[:5]))
    # level + balloon interaction
    pg.goto(BASE + 'pac.html'); pg.wait_for_timeout(300)
    idx = pg.evaluate("window.DECK.slides.findIndex(s=>s.t==='level')")
    for _ in range(idx): pg.keyboard.press('ArrowRight'); pg.keyboard.press('a')
    pg.wait_for_timeout(300)
    t0 = pg.inner_text('.ctl .lv'); pg.click('.ctl [data-d="0"]'); pg.wait_for_timeout(300); t1 = pg.inner_text('.ctl .lv')
    if '11 cm below' not in t0 or 'true' not in t1: problems.append(f'level UI: {t0!r} -> {t1!r}')
    pg.screenshot(path=f'{OUT}/x_level_releveled.png')
    idx2 = pg.evaluate("window.DECK.slides.findIndex(s=>s.t==='balloon')")
    for _ in range(idx2 - idx): pg.keyboard.press('ArrowRight'); pg.keyboard.press('a')
    pg.wait_for_timeout(300)
    for _ in range(4): pg.click('.ctl [data-a="in"]')
    pg.wait_for_timeout(1500); b1 = pg.inner_text('.ctl .lv'); pg.screenshot(path=f'{OUT}/x_balloon_wedged.png')
    for _ in range(3): pg.click('.ctl [data-a="in"]')
    pg.wait_for_timeout(200); b2 = pg.inner_text('.ctl .lv')
    pg.click('.ctl [data-a="out"]'); pg.wait_for_timeout(2500); b3 = pg.inner_text('.ctl .lv')
    if 'wedging' not in b1 or 'over 1.5' not in b2 or 'Balloon down' not in b3: problems.append(f'balloon UI: {b1!r} | {b2!r} | {b3!r}')
    ctx.close()

    # ---------- 2. live: host + 3 phones, votes, confidence, tally ----------
    hctx = br.new_context(viewport={'width': 1280, 'height': 720}); hctx.route('**/rest/v1/rpc/**', rpc)
    hctx.route(re.compile(r'https://fonts\.(googleapis|gstatic)\.com/.*'), lambda r: r.abort())
    host = hctx.new_page(); herr = []; host.on('pageerror', lambda e: herr.append(str(e)))
    host.goto(BASE + 'pac.html'); host.wait_for_timeout(300)
    host.keyboard.press('p'); host.wait_for_timeout(600)
    if 'TEST' not in host.inner_text('.jcode'): problems.append('room did not open')
    host.screenshot(path=f'{OUT}/x_join.png'); host.click('.jclose')
    phones = []
    for v in range(3):
        c = br.new_context(viewport={'width': 390, 'height': 760}); c.route('**/rest/v1/rpc/**', rpc)
        ph = c.new_page(); ph.goto(BASE + 'join.html?c=TEST'); phones.append(ph)
    slides = host.evaluate('window.DECK.slides')
    case = [k for k, s in enumerate(slides) if s.get('case')]
    targets = [slides.index(next(s for s in slides if s['k'] == 'pre'))] + case
    for k in targets:
        host.keyboard.press('m'); host.locator('.mi').nth(k).click(); host.wait_for_timeout(2300)
        s = slides[k]; n = len(s['o']); a = s.get('a', 0)
        for j, ph in enumerate(phones):
            btns = ph.locator('.opts button.o')
            if not btns.count(): ph.wait_for_timeout(1500)
            if not btns.count(): problems.append(f'phone {j} saw no options on slide {k+1}'); continue
            pick = a if j == 0 else (a + 1) % n
            btns.nth(pick).click(); ph.wait_for_timeout(250)
            if s.get('conf'):
                ph.locator('button.cb').nth(0 if j < 2 else 1).click(); ph.wait_for_timeout(250)
        if k == case[0]: phones[1].screenshot(path=f'{OUT}/x_phone_vote.png')
        host.wait_for_timeout(1700)
        if not s.get('hold'):
            host.keyboard.press('ArrowRight'); host.wait_for_timeout(2000)
        host.screenshot(path=f'{OUT}/x_live_{k+1:02d}.png')
        if k == case[0]: phones[1].wait_for_timeout(1800); phones[1].screenshot(path=f'{OUT}/x_phone_reveal.png')
    # revote slide with cmp
    pk = next(k for k, s in enumerate(slides) if s.get('cmp'))
    host.keyboard.press('m'); host.locator('.mi').nth(pk).click(); host.wait_for_timeout(2300)
    for j, ph in enumerate(phones):
        b = ph.locator('.opts button.o')
        if b.count(): b.nth(2).click(); ph.wait_for_timeout(200); ph.locator('button.cb').nth(0).click()
    host.wait_for_timeout(1700); host.keyboard.press('ArrowRight'); host.wait_for_timeout(2200)
    host.screenshot(path=f'{OUT}/x_live_revote.png')
    if 'was' not in host.inner_text('.card'): problems.append('revote shows no "was X%"')
    # jump to tally via menu
    ti = next(k for k, s in enumerate(slides) if s['t'] == 'tally')
    host.keyboard.press('m'); host.locator('.mi').nth(ti).click(); host.wait_for_timeout(2500)
    host.screenshot(path=f'{OUT}/x_tally.png')
    tb = host.inner_text('.tbig')
    if tb.strip() in ('—', ''): problems.append('tally empty: ' + host.inner_text('.tbars')[:120])
    problems.append(f'(info) votes recorded per key: { {k: len(v) for k, v in DB["votes"].items()} }  tally={tb!r}')
    if herr: problems.append('host errors: ' + '; '.join(herr[:4]))

    # ---------- 3. regression: PCO + NO1 decks still load with their own rooms/teams ----------
    rctx = br.new_context(viewport={'width': 1280, 'height': 720}); rctx.route('**/rest/v1/rpc/**', rpc)
    rp = rctx.new_page(); rerr = []; rp.on('pageerror', lambda e: rerr.append(str(e)))
    for f in ['crowd-warmup.html', 'glycemic.html#hypo', 'movies-no2.html']:
        rp.goto(BASE + f); rp.wait_for_timeout(500)
        if not rp.inner_text('.card').strip(): problems.append('regression: empty card in ' + f)
    rp.screenshot(path=f'{OUT}/x_regress_glycemic.png')
    if rerr: problems.append('regression errors: ' + '; '.join(rerr[:4]))
    br.close()
print('\n'.join(problems) if problems else 'ALL CHECKS PASSED')
