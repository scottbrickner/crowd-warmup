  /* ===== PAC primer controller (replaces the shell's max/build/apply; go/next/back/menu/keys unchanged) ===== */
  var stage=$('.stage'),pstrip=$('.pstrip'),VIZ=null;
  var SECS=[];ALL.forEach(function(s){if(s.sec&&SECS.indexOf(s.sec)<0)SECS.push(s.sec)});
  function max(s){
    if(s.t==='title'||s.t==='score'||s.t==='tally')return 0;
    if(s.t==='prompt')return s.z?1:0;
    if(s.hold)return 0;
    if(s.t==='poll'||s.t==='trivia')return 1;
    if(s.t==='list'||s.t==='level'||s.t==='balloon'||s.t==='co')return s.rows.length+(s.z?1:0);
    if(s.t==='wave')return s.steps.length;
    return 0;
  }
  window.DECKAPI={get:function(){return {i:i,st:st,s:S[i]}}};
  function label(s){return s.m||(s.q||s.h||'').replace(/<[^>]+>/g,'')}
  function esc(t){return String(t)}

  /* Swiss Grid furniture: rail eyebrow + giant index number, status pill. */
  function furniture(s){
    var k=SECS.indexOf(s.sec);
    $('.rail .eb').textContent=s.sec||'';
    $('.rail .ix').textContent=k<0?'':('0'+k).slice(-2);
    var tp=$('.tpill');tp.textContent=s.pill||'CORE';tp.className='pill tpill'+(s.pill&&s.pill!=='CORE'?' alt':'');
  }
  /* Through-line strip: the patient stays on screen from admit to capstone. */
  function strip(s){
    var p=s.pt&&D.pts&&D.pts[s.pt];
    stage.classList.toggle('haspt',!!p);
    if(!p){pstrip.innerHTML='';return}
    var c=function(l,v,cls){return '<div class="sc '+(cls||'')+'"><small>'+l+'</small><b>'+v+'</b></div>'};
    pstrip.innerHTML='<div class="sid"><b>R.M., 67</b><span>NICM EF 25% · urosepsis · mock patient</span></div>'+
      c('Time',p.t,'tm')+c('MAP',p.map)+c('HR',p.hr)+c('Drips',p.drips,'wide')+c('Lactate',p.lac)+c('PAC',p.pac)+(p.st?c('Status',p.st,'st'):'');
  }
  function killViz(){if(VIZ&&VIZ.destroy)VIZ.destroy();VIZ=null}
  function mountViz(s){
    killViz();
    var host=card.querySelector('.viz');if(!host)return;
    if(s.panel==='ports'){VIZ=PACMON.ports(host);return}
    if(s.curves){VIZ=PACMON.curves(host,s.curves);return}
    if(s.t==='co'){VIZ=PACMON.co(host,Object.assign({},s.co||{}));return}
    if(s.mon){
      var m=Object.assign({},D.mon||{},s.mon);
      if(s.t==='level'){m.mode=m.mode||'pa';m.off=+(0.74*(m.cm||0)).toFixed(1)}
      if(s.t==='balloon'){m.mode='balloon';m.vol=0}
      if(s.t==='wave'&&s.steps&&s.steps.length){m.mode=s.steps[0][0]}
      VIZ=PACMON.mount(host,m);
      if(s.t==='level')levelUI(s,m);
      if(s.t==='balloon')balloonUI(s);
    }
  }
  /* Level: presenter clicks move the transducer; numbers follow. Clicks only, no dragging. */
  function levelUI(s,m){
    var cm=m.cm||0,box=card.querySelector('.ctl');
    function paint(){
      var off=+(0.74*cm).toFixed(1);VIZ.set('off',off);
      box.querySelector('.lv').innerHTML=cm===0?'<b>Level with the phlebostatic axis</b> · reading is true':
        'Transducer <b>'+Math.abs(cm)+' cm '+(cm>0?'below':'above')+'</b> the axis → reads <b>'+(off>0?'+':'')+Math.round(off)+' mmHg</b> '+(cm>0?'too high':'too low');
      box.querySelector('.lv').className='lv'+(cm===0?' ok':' warn');
    }
    box.innerHTML='<div class="lv"></div><div class="cbtns"><button class="btn" data-d="-1">▲ Raise 1 cm</button><button class="btn" data-d="1">▼ Lower 1 cm</button><button class="btn go" data-d="0">Re-level</button></div>';
    box.querySelectorAll('button').forEach(function(b){b.onclick=function(e){e.stopPropagation();var d=+b.getAttribute('data-d');cm=d===0?0:cm+d;paint();b.blur()}});
    paint();
  }
  /* Balloon: 0.25 mL clicks, author-set wedge volume, passive deflation. */
  function balloonUI(s){
    var vol=0,box=card.querySelector('.ctl'),thr=VIZ.cfg.thr,t0=null,tmr=null;
    function paint(){
      VIZ.set('vol',vol);
      var w=vol>=thr&&vol<=1.5,st=box.querySelector('.lv');
      if(vol>1.5){st.className='lv bad';st.innerHTML='⚠ <b>'+vol.toFixed(2)+' mL — over 1.5 mL.</b> Rupture risk. Deflate now.';}
      else if(w){var el=t0?Math.floor((Date.now()-t0)/1000):0;st.className='lv ok';st.innerHTML=el>=12?'<b>Ready for balloon deflation</b> · trace frozen (~12 s)':'<b>…wedging…</b> '+vol.toFixed(2)+' mL · '+el+' s';}
      else{st.className='lv';st.innerHTML=vol?'Inflating… <b>'+vol.toFixed(2)+' mL</b> · still a PA trace':'Balloon down · PA trace · <b>Ready for wedge procedure</b>';}
      box.querySelector('.syr i').style.width=Math.min(100,vol/1.5*100)+'%';
      VIZ.mode('balloon',w?'Wedged · PAWP':'PA waveform');
    }
    box.innerHTML='<div class="lv"></div><div class="syr"><i></i><span>0</span><span>1.5 mL</span></div><div class="cbtns"><button class="btn go" data-a="in">Inflate +0.25 mL</button><button class="btn" data-a="out">Deflate (passive)</button></div>';
    box.querySelector('[data-a=in]').onclick=function(e){e.stopPropagation();vol=Math.round((vol+.25)*100)/100;if(vol>=thr&&!t0)t0=Date.now();paint();this.blur()};
    box.querySelector('[data-a=out]').onclick=function(e){e.stopPropagation();clearInterval(tmr);var b=this;tmr=setInterval(function(){vol=Math.max(0,Math.round((vol-.05)*100)/100);if(vol<thr)t0=null;paint();if(!vol)clearInterval(tmr)},60);b.blur()};
    var tk=setInterval(function(){if(!card.contains(box))return clearInterval(tk);if(t0)paint()},500);
    paint();
  }
  /* Room catch rate: % correct per case decision, from the same anonymous vote counts. No names, no teams. */
  function tally(){
    var box=card.querySelector('.tbars'),keys=S.filter(function(x){return x.t==='trivia'&&x.case});
    if(!window.CWLIVE||!CWLIVE.counts||!CWLIVE.hasRoom()){card.querySelector('.tbig').innerHTML='';box.innerHTML='<div class="bnote">No live room this session — run it with hands: “Who called the spontaneous wedge right?”</div>';return}
    box.innerHTML='<div class="bnote">Counting the room…</div>';
    Promise.all(keys.map(function(x){return CWLIVE.counts(D.id+':'+x.k).then(function(r){return [x,r]},function(){return [x,null]})})).then(function(rs){
      var tot=0,ok=0,sureWrong=0,confTot=0,h='';
      rs.forEach(function(p){
        var x=p[0],r=p[1],n=x.o.length,t=0,c=0,sw=0;
        if(r&&r.counts)Object.keys(r.counts).forEach(function(ch){var v=r.counts[ch],a=(+ch)%n,cf=Math.floor(+ch/n);t+=v;if(a===x.a)c+=v;else if(x.conf&&cf===0)sw+=v});
        tot+=t;ok+=c;sureWrong+=sw;if(x.conf)confTot+=t;
        var pc=t?Math.round(c/t*100):null;
        h+='<div class="trow"><span class="tl">'+label(x)+'</span><span class="tb"><i style="width:'+(pc||0)+'%"></i></span><span class="tp">'+(pc===null?'—':pc+'%')+'</span></div>';
      });
      var big=tot?Math.round(ok/tot*100):null,sw=confTot?Math.round(sureWrong/confTot*100):null;
      card.querySelector('.tbig').innerHTML=big===null?'—':big+'%';
      card.querySelector('.tsw').innerHTML=sw===null?'':'Confidently wrong across the case: <b>'+sw+'%</b> of answers. Room-level only — no names, ever.';
      box.innerHTML=h;
    });
  }
  function build(s){
    killViz();
    var h='',panel=!!(s.mon||s.curves||s.panel||s.t==='co');
    if(s.t==='score'||s.t==='tally'){
      h='<div class="tally"><div class="lh">'+s.h+'</div><div class="tsplit"><div><div class="tbig">—</div><div class="hl">Room catch rate · case decisions</div><div class="tsw"></div></div><div class="tbars"></div></div></div>';
    }else if(s.t==='title'){
      h='<div class="tt"><div class="hl">'+(s.l||'')+'</div><div class="th">'+s.h+'</div><div class="ts">'+(s.s||'')+'</div></div>';
    }else if(s.t==='prompt'){
      h='<div class="pr"><div class="hl">'+(s.l||'Discuss')+'</div><div class="pq">'+s.q+'</div>'+(s.z?'<div class="zing" data-st="1"><b class="ml">So what</b>'+s.z+'</div>':'')+'</div>';
    }else if(s.t==='poll'||s.t==='trivia'){
      var lab=s.l||(s.t==='trivia'?'📱 Your call':'📱 Vote on your phone');if(s.conf)lab+=' <span class="ch">· then: sure or guessing?</span>';
      h='<div class="qrow"><div><div class="hl">'+lab+'</div><div class="q">'+s.q+'</div></div></div>';
      h+='<div class="tiles'+(panel?' one':(s.o.length<=4?' two':''))+'">';
      s.o.forEach(function(o){h+='<div class="tile"><span class="e">'+o[0]+'</span><span>'+o[1]+'</span></div>'});
      h+='</div>';
      if(s.t==='trivia'&&!s.hold){if(s.conf)h+='<div class="cwrong" style="display:none"></div>';h+='<div class="ans" data-st="1"><b class="ml">Answer</b>'+s.r+'</div>'}
      if(s.fn)h+='<div class="fn" data-st="'+(s.hold?0:1)+'">'+s.fn+'</div>';
    }else if(s.t==='list'||s.t==='level'||s.t==='balloon'||s.t==='co'){
      h='<div class="lh">'+s.h+'</div>';
      if(s.t!=='list')h+='<div class="ctl"></div>';
      h+='<div class="rows">';
      s.rows.forEach(function(r,k){h+='<div class="row" data-st="'+(k+1)+'"'+(r[2]?' data-port="'+r[2]+'"':'')+'><span>'+r[0]+'</span><span class="r">'+(r[1]||'')+'</span></div>'});
      h+='</div>';
      if(s.z)h+='<div class="zing" data-st="'+(s.rows.length+1)+'"><b class="ml">So what</b>'+s.z+'</div>';
      if(s.fn)h+='<div class="fn">'+s.fn+'</div>';
    }else if(s.t==='wave'){
      h='<div class="lh">'+s.h+'</div><div class="rows steps">';
      s.steps.forEach(function(r,k){h+='<div class="row" data-st="'+(k+1)+'"><span>'+r[1]+'</span><span class="r">'+(r[2]||'')+'</span></div>'});
      h+='</div>';
      if(s.fn)h+='<div class="fn">'+s.fn+'</div>';
    }
    if(panel)h='<div class="split'+(s.panel==='ports'?' wide':'')+'"><div class="viz"></div><div class="side">'+h+'</div></div>';
    card.innerHTML=h;furniture(s);strip(s);mountViz(s);
    if(s.t==='tally')tally();
    card.classList.remove('anim');void card.offsetWidth;card.classList.add('anim');
  }
  function apply(){
    var s=S[i];
    card.querySelectorAll('[data-st]').forEach(function(e){e.classList.toggle('off',st<+e.getAttribute('data-st'))});
    if(s.t==='trivia'&&!s.hold){
      card.querySelectorAll('.tile').forEach(function(t,k){t.classList.toggle('right',st>=1&&k===s.a);t.classList.toggle('wrong',st>=1&&k!==s.a)});
    }
    if(s.t==='wave'&&VIZ&&VIZ.mode){var stp=s.steps[Math.max(0,Math.min(st,s.steps.length)-1)];VIZ.mode(stp[0],st?stp[3]||'':'')}
    if(s.panel==='ports'&&VIZ){var rw=s.rows[st-1];VIZ.focus(st&&rw?rw[2]:null)}
    var m=max(s);
    $('.next').textContent=s.hold?(i<S.length-1?'Lock & move on ▶':'✅ Done'):st<m?(s.t==='trivia'?'Reveal answer ✅':(s.t==='poll'?'Reveal results 📊':'Reveal ▶')):(i<S.length-1?'Next ▶':((HASPARTS&&PART!=='all')?'✅ Section done':'☰ Menu'));
    $('.all').style.visibility=st<m?'visible':'hidden';
    $('.back').style.visibility=(i||st)?'visible':'hidden';
    $('.count').textContent=(i+1)+' / '+S.length;
    $('.sec').textContent=s.sec||'';
    $('.sec').style.display='none';
    if(window.CWLIVE)CWLIVE.sync();
  }
