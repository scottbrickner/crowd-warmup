import json, sys
src = open(sys.argv[1]).read()
deck = json.load(open(sys.argv[2]))
out = sys.argv[3]
s = src
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:80], s.count(a)); s = s.replace(a, b)

rep('<title>Crowd Warm-Up</title>', '<title>Glycemic Management · NO1</title>')
rep('<div class="kick">🩺 Emergency Response</div>', '<div class="kick">%s</div>' % deck['kick'])
rep('<span class="pill">Keck · PCO</span>', '<span class="pill clock" style="display:none"></span><span class="pill">Keck · NO1</span>')
rep('Content: Keck Emergency Response (PCO) — activation per Keck policy; AHA BLS.',
    'Content: ADA Standards of Care 2026 §16 · Keck NASP-19, CP3-402 · fictional patient')
rep('<div class="card"></div>', '<div class="prail"></div><div class="card"></div>')
rep('<div class="hint">Space/→ reveal · ← back · M menu · A all · P phones · S score</div>',
    '<div class="hint">Space/→ reveal · ← back · M menu · A all · P phones · C restart clock</div>')

css = r'''
/* glycemic additions */
.prail{position:absolute;left:56px;top:92px;bottom:104px;width:284px;background:rgba(0,0,0,.24);border:1px solid rgba(255,255,255,.16);border-radius:22px;padding:18px 18px;display:none;flex-direction:column;gap:6px;overflow:hidden}
.hasrail .prail{display:flex}
.hasrail .card{left:356px;padding:24px 30px}
.hasrail .q{font-size:30px}
.hasrail .qe{font-size:50px}
.hasrail .tile{font-size:20px;padding:10px 14px}
.hasrail .th{font-size:54px}
.hasrail .ans{font-size:19px;padding:10px 14px}
.hasrail .tiles{flex:1 1 0;min-height:0;grid-auto-rows:minmax(0,1fr);margin:14px 0 10px;gap:10px}
.hasrail .tile{min-height:0}
.hasrail .fn{font-size:14px;margin-top:6px}
.hasrail .qrow{flex-shrink:0}
.prail .ph{font-size:13px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#ffcc4d}
.prail .pn{font-size:22px;font-weight:900;line-height:1.15}
.prail .pd{font-size:14px;opacity:.8}
.prail .ptime{margin-top:6px;align-self:flex-start;background:#ffcc4d;color:#2a0a12;font-weight:900;font-size:17px;padding:5px 12px;border-radius:999px;transition:all .4s}
.prail .psec{margin-top:8px;font-size:12px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;opacity:.7}
.prail .bgs{display:flex;flex-wrap:wrap;gap:5px}
.prail .bg{display:flex;flex-direction:column;align-items:center;min-width:46px;padding:5px 6px;border-radius:10px;background:rgba(255,255,255,.1);font-weight:900;font-size:18px;line-height:1}
.prail .bg small{font-size:10px;font-weight:700;opacity:.75;margin-top:3px}
.prail .bg.hi{background:rgba(251,191,36,.28);box-shadow:inset 0 0 0 2px #fbbf24}
.prail .bg.lo{background:rgba(248,113,113,.32);box-shadow:inset 0 0 0 2px #f87171}
.prail .bg.last{outline:2px solid #fff}
.prail ul{margin:2px 0 0;padding:0 0 0 18px;font-size:14px;line-height:1.35}
.prail .pnow{font-size:14px;line-height:1.35;background:rgba(255,255,255,.08);border-radius:10px;padding:8px 10px}
.fn{font-size:15px;line-height:1.35;opacity:.85;margin-top:8px}
.cwrong{margin-top:8px;font-size:19px;font-weight:700;background:rgba(248,113,113,.18);border-left:5px solid #f87171;border-radius:12px;padding:8px 14px}
.tile .pct small.csplit{font-size:12px;opacity:.85;white-space:nowrap}
.pill.clock{background:#fff;color:#2a0a12;cursor:pointer}
.pill.clock.due{background:#f87171;color:#fff;animation:pulse 1.2s ease-in-out infinite}
@keyframes pulse{50%{transform:scale(1.08)}}
.cbstat{font-size:17px;font-weight:700;opacity:.9;margin-top:6px}
.hl .ch{opacity:.7;text-transform:none;letter-spacing:0;font-weight:700}
'''
rep('</style></head>', css + '</style></head>')

# deck JSON
start = s.index('<script>window.DECK=')
end = s.index('</script>', start)
s = s[:start] + '<script>window.DECK=' + json.dumps(deck, ensure_ascii=False) + ';' + s[end:]

# controller changes
rep("var card=$('.card'),menu=$('.menu'),mgrid=$('.mgrid');",
    "var card=$('.card'),menu=$('.menu'),mgrid=$('.mgrid'),stage=$('.stage'),prail=$('.prail');")
rep("    if(s.t==='poll'||s.t==='trivia')return 1;",
    "    if(s.hold)return 0;\n    if(s.t==='poll'||s.t==='trivia')return 1;")
rep("""      var lab=s.l||(s.t==='trivia'?'🧠 Guess!':'📱 Vote on your phone');""",
    """      var lab=s.l||(s.t==='trivia'?'📱 Your call':'📱 Vote on your phone');if(s.conf)lab+=' <span class="ch">· then: sure or guessing?</span>';""")
rep("""      if(s.t==='trivia')h+='<div class="ans" data-st="1">✅ '+s.r+'</div>';""",
    """      if(s.callback)h+='<div class="cbstat"></div>';
      if(s.t==='trivia'&&!s.hold){if(s.conf)h+='<div class="cwrong" style="display:none"></div>';h+='<div class="ans" data-st="1">✅ '+s.r+'</div>'}
      if(s.fn)h+='<div class="fn" data-st="1">'+s.fn+'</div>';""")
rep("""    card.innerHTML=h;""", """    card.innerHTML=h;rail(s);""")
rep("""    if(s.t==='trivia'){
      card.querySelectorAll('.tile')""", """    if(s.clock==='start'&&st>=1)ckStart(false);
    tick();
    if(s.t==='trivia'&&!s.hold){
      card.querySelectorAll('.tile')""")
rep("""$('.next').textContent=st<m?""", """$('.next').textContent=s.hold?(i<S.length-1?'Lock & move on ▶':'✅ Section done'):st<m?""")
rep("""    else if((k==='p'||k==='P')&&window.CWLIVE){CWLIVE.toggle()}""",
    """    else if((k==='p'||k==='P')&&window.CWLIVE){CWLIVE.toggle()}
    else if(k==='c'||k==='C'){ckStart(true);tick()}""")

helpers = r'''
  /* Patient rail: the through-line stays on screen. */
  function rail(s){
    var p=s.pt&&D.pts&&D.pts[s.pt];
    stage.classList.toggle('hasrail',!!p);
    if(!p){prail.innerHTML='';return}
    var bg=p.bg.map(function(b,k){var v=b[0],c=v<71?'lo':(v>=180?'hi':'');return '<div class="bg '+c+(k===p.bg.length-1?' last':'')+'">'+v+'<small>'+b[1]+'</small></div>'}).join('');
    prail.innerHTML='<div class="ph">Your patient</div><div class="pn">Ms. R. Vega, 64</div><div class="pd">Type 2 DM · med-surg (non-ICU) · fictional</div>'+
      '<div class="ptime">🕑 '+p.t+'</div><div class="psec">POC BG (mg/dL)</div><div class="bgs">'+bg+'</div>'+
      '<div class="psec">Insulin orders</div><ul>'+p.ord.map(function(o){return '<li>'+o+'</li>'}).join('')+'</ul>'+
      '<div class="psec">Right now</div><div class="pnow">'+p.now+'</div>';
  }
  /* Sim clock: shared across every embed on this laptop via localStorage (same origin). */
  var CK='glyc_clock',ckMem=null,CFG=D.clock||{start:'0200',simMin:15,realMin:8};
  function ckGet(){var c=null;try{c=JSON.parse(localStorage.getItem(CK)||'null')}catch(e){c=ckMem}if(c&&Date.now()-c.t0<2*3600e3)return c;return null}
  function ckStart(force){var o=ckGet();if(!force&&o&&Date.now()-o.t0<3*60000)return;var c={t0:Date.now()};ckMem=c;try{localStorage.setItem(CK,JSON.stringify(c))}catch(e){}}
  function simTime(min){var h=+CFG.start.slice(0,2),m=+CFG.start.slice(2)+Math.floor(min);h=(h+Math.floor(m/60))%24;m=m%60;return ('0'+h).slice(-2)+('0'+m).slice(-2)}
  function tick(){
    var c=ckGet(),chip=$('.clock'),cb=card.querySelector('.cbstat');
    if(!c){chip.style.display='none';if(cb)cb.textContent='⏱️ Sim clock hasn’t started (run the 0200 question, or press C).';return}
    var sim=(Date.now()-c.t0)/(CFG.realMin*60000)*CFG.simMin,due=sim>=CFG.simMin;
    chip.style.display='';chip.classList.toggle('due',due);
    chip.textContent=due?'⏱️ '+simTime(CFG.simMin)+' · recheck due':'⏱️ '+simTime(sim)+' (sped up)';
    if(cb)cb.textContent=due?'⏱️ 15 minutes are up. At the bedside, this is a real 15.':'⏱️ Not 15 yet — '+Math.ceil(CFG.simMin-sim)+' sim min to go. At the bedside, you wait the full 15.';
  }
  setInterval(tick,1000);
  addEventListener('storage',function(e){if(e.key===CK)tick()});
  $('.clock').onclick=function(){ckStart(true);tick()};
'''
rep("  window.DECKAPI={get:", helpers + "  window.DECKAPI={get:")
rep('<script src="live.js"></script>', '<script src="live.js?v=2"></script>')
open(out, 'w').write(s)
