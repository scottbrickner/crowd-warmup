"""Build pac.html (PA catheter primer) from the PCO shell.

    python3 tools/make_pac.py crowd-warmup.html tools/pac-deck.json pac.html

Like make_glycemic.py: copies the PCO deck's shell, menu, keys and live layer, then
- restyles to the Swiss Grid (KECK mode) via tools/pac/pac.css,
- swaps max/build/apply for tools/pac/controller.js (adds wave/level/balloon/tally
  slide types, monitor and curve panels, the patient strip),
- inlines tools/pac/monitor.js (waveforms adapted from pacu-education/pa-catheter).
Don't hand-edit pac.html; edit these files and regenerate.
"""
import json, os, sys
here = os.path.dirname(os.path.abspath(__file__))
src = open(sys.argv[1], encoding='utf-8').read()
deck = json.load(open(sys.argv[2], encoding='utf-8'))
out = sys.argv[3]
rd = lambda n: open(os.path.join(here, 'pac', n), encoding='utf-8').read()
s = src
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:80], s.count(a)); s = s.replace(a, b)

rep('<title>Crowd Warm-Up</title>', '<title>PA Catheter Primer · Keck Critical Care</title>'
    '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
    '<link href="https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@400;600;700;900&family=Montserrat:wght@700;800&family=Oswald:wght@700&display=swap" rel="stylesheet">')
rep('<div class="kick">🩺 Emergency Response</div>', '<div class="kick">%s</div>' % deck['kick'])
rep('<span class="pill">Keck · PCO</span>', '<span class="pill tpill">CORE</span>')
rep('Content: Keck Emergency Response (PCO) — activation per Keck policy; AHA BLS.',
    'Keck Medicine of USC · Critical Care Education · PA catheter primer · Keck SCU 10-404, 10-404A, 10-408 · mock patient · simulated waveforms · not a skill validation')
rep('<div class="card"></div>', '<div class="rail"><div class="eb"></div><div class="ix"></div><div class="tk"></div></div><div class="rdiv"></div><div class="topbar"></div><div class="pstrip"></div><div class="card"></div>')
rep('<div class="hint">Space/→ reveal · ← back · M menu · A all · P phones · S score</div>',
    '<div class="hint">Space/→ reveal · ← back · M menu · A all · P phones</div>')
rep('</style></head>', rd('pac.css') + '</style></head>')

start = s.index('<script>window.DECK=')
end = s.index('</script>', start)
s = s[:start] + '<script>' + rd('monitor.js') + '</script><script>window.DECK=' + json.dumps(deck, ensure_ascii=False) + ';' + s[end:]

a = s.index('  function max(s){'); b = s.index('  function go(k,toEnd)')
s = s[:a] + rd('controller.js') + s[b:]
rep("b.innerHTML='<span class=\"n\">'+(k+1)+' · '+(s.sec||'')+'</span><span class=\"l\">'+s.e+' '+label(s)+'</span>';",
    "b.innerHTML='<span class=\"n\">'+(k+1)+' · '+(s.sec||'')+'</span><span class=\"l\">'+label(s)+'</span>';")
rep('<script src="live.js"></script>', '<script src="live.js?v=3"></script>')
open(out, 'w', encoding='utf-8').write(s)
print('wrote', out, len(s), 'bytes')
