"use strict";
/* ---------- Bots ---------- */
function blBotShouldCall(p,L){
 if(!L)return false;
 const ownRank=p.h.filter(c=>c.r===L.r).length;
 // Mehr behauptete Karten als insgesamt außerhalb der Bot-Hand existieren können:
 // Das ist ein sicherer Bluff.
 if(L.n+ownRank>4)return true;
 // Die erzwungene einzelne Karo 7 am Spielanfang ist bekannt und wird geglaubt.
 if(L.forced&&L.n===1)return false;
 let chance=0.20+Math.max(0,L.n-1)*0.12+ownRank*0.09;
 if(L.n>=3)chance+=0.14;
 if(L.n+ownRank===4)chance+=0.10;
 if(S.P[L.w]&&!S.P[L.w].h.length)chance+=0.27;
 const stats=S.blStats&&S.blStats[L.w];
 if(stats){
  const total=stats.lies+stats.truths;
  const lieRate=(stats.lies+1)/(total+2);
  chance+=(lieRate-0.5)*0.34;
 }
 // Auch ohne sicheren Beweis sollen Bots gelegentlich anzweifeln.
 chance=Math.max(0.10,Math.min(0.90,chance));
 return Math.random()<chance;
}
function blBotChoose(p){
 if(S.blStart){
  const seven=p.h.findIndex(c=>c.s===3&&c.r==='7');
  if(seven<0)return {ix:[]};
  const ix=[seven];
  p.h.forEach((c,i)=>{if(i!==seven&&c.r==='7'&&Math.random()<0.5)ix.push(i)});
  return {ix};
 }
 let rk=S.need;
 if(S.free){
  // Neue Runde: den Rang ansagen, von dem der Bot die meisten Karten hat.
  const cnt=RK.map(r=>p.h.filter(c=>c.r===r).length);
  const best=Math.max(...cnt);
  const opts=cnt.map((n,i)=>n===best?i:-1).filter(i=>i>=0);
  rk=opts[Math.random()*opts.length|0];
  if(best===0)rk=Math.random()*8|0;
 }
 return {ix:blBotPick(p,rk),rk};
}
function blBotPick(p,rk){
 const rank=RK[rk];
 const matching=p.h.map((c,i)=>c.r===rank?i:-1).filter(i=>i>=0);
 if(matching.length){
  // Meist eine passende Karte, gelegentlich zwei oder drei.
  let amount=1;
  if(matching.length>=2&&Math.random()<0.28)amount=2;
  if(matching.length>=3&&Math.random()<0.07)amount=3;
  let chosen=matching.slice(0,amount);
  // Selten wird eine zusätzliche falsche Karte dazugemischt, um Karten loszuwerden.
  if(chosen.length<4&&p.h.length>chosen.length&&Math.random()<0.12){
   const extra=p.h.map((c,i)=>({c,i})).filter(x=>x.c.r!==rank)
    .sort((a,b)=>blDiscardScore(b.c,p,rk)-blDiscardScore(a.c,p,rk));
   if(extra.length)chosen.push(extra[0].i);
  }
  return chosen.slice(0,4);
 }
 // Keine passende Karte: bluffen, bevorzugt mit Karten, die später weniger nützlich sind.
 const candidates=p.h.map((c,i)=>({c,i})).sort((a,b)=>blDiscardScore(b.c,p,rk)-blDiscardScore(a.c,p,rk));
 const amount=p.h.length>1&&Math.random()<0.13?2:1;
 return candidates.slice(0,amount).map(x=>x.i);
}
function blDiscardScore(c,p,rk){
 const rankIndex=RK.indexOf(c.r),distance=(rankIndex-rk+8)%8;
 const duplicates=p.h.filter(x=>x.r===c.r).length;
 const sameSuit=p.h.filter(x=>x.s===c.s).length;
 const upcomingPenalty=distance===1?1.4:distance===2?0.7:0;
 return duplicates*0.8+sameSuit*0.12-upcomingPenalty+c.s*0.01;
}
function botMove(p){
 let a;
 if(S.g=='skat')return skBot(p);
 if(S.g=='poker')return pkBot(p);
 if(S.g=='rom')return romBot(p);
 if(S.g=='dk')return dkBot(p);
 if(S.g=='bj1'){if(S.ph=='rend')return {t:'next'};return {t:S.stg==0?(bv(p.h)<16?'hit':'stand'):(bv(p.h)<=bv(S.P[S.first].h)&&bv(p.h)<21?'hit':'stand')}}
 if(S.g=='bj'){if(S.ph=='rend')return {t:'next'};let v=bv(p.h),up=bv([S.dl[0]]);return {t:v<15||(v<17&&up>=7)?'hit':'stand'}}
  if(S.g=='bl'){
   const L=S.last;
   if(L&&blBotShouldCall(p,L))a={t:'call'};
   else{const ch=blBotChoose(p);a={t:'play',i:ch.ix};if(ch.rk!==undefined)a.rk=ch.rk}
  }else if(S.pick){let k=[0,0,0,0];p.h.forEach(c=>{if(c.s<4)k[c.s]++});a={t:'pick',c:k.indexOf(Math.max(...k))}}
  else{let ix=p.h.map((c,i)=>ok(c)?i:-1).filter(i=>i>=0);ix.sort((x,y)=>(p.h[x].s==4)-(p.h[y].s==4));a=ix.length?{t:'play',i:ix[0]}:{t:'draw'}}
 return a;
}
function bot(){
 clearTimeout(bt);
 if(!S||S.win!=null||S.P[S.t].v!='b')return;
 bt=setTimeout(()=>{if(!S||S.win!=null||S.P[S.t].v!='b')return;act(botMove(S.P[S.t]))},Math.max(S.pick?600:1100,revUntil-Date.now()+200));
}
const canSkip=()=>me=='h'&&S&&S.win==null&&S.g!='skat'&&S.g!='bj'&&S.g!='bj1'&&S.g!='poker'&&S.g!='rom'&&S.g!='dk'&&S.P.every((p,i)=>p.v=='b'||S.out.includes(i));
function skipBots(){
 if(!canSkip())return;
 clearTimeout(bt);let st=0;
 while(S.win==null&&st++<20000){let p=S.P[S.t];if(p.v!='b')break;let a=botMove(p);a.seat=S.t;apply(a)}
 if(S.win==null){ /* geschummelt: Rest nach Kartenzahl werten */
  let rem=S.P.map((_,i)=>i).filter(i=>!S.out.includes(i)).sort((x,y)=>S.P[x].h.length-S.P[y].h.length),keep=S.g=='bl'?2:1;
  rem.slice(0,rem.length-keep).forEach(i=>S.out.push(i));S.los=rem.slice(rem.length-keep);S.win=S.out[0];
 }
 sel=[];seenRev=S.rev?S.rev.k:null;seenPop=S.pop?S.pop.k:null;rv=S.id;pv={id:S.id,c:S.P.map(p=>p.h.length)};bc();render();
}
function quitAsk(){
 const d=$('#dlg'),prev=document.activeElement,esc=e=>{if(e.key=='Escape')close()};
 const close=()=>{d.hidden=true;d.innerHTML='';document.removeEventListener('keydown',esc);if(prev&&prev.focus)prev.focus()};
 let note=me=='h'?(isParty?'Alle Mitspieler kommen zurück in die Lobby.':''):'Du verlässt die Party.';
 d.innerHTML=`<div class="dl" role="alertdialog" aria-modal="true" aria-labelledby="qt"><h2 id="qt">Spiel quitten?</h2><p>Möchtest du dieses Spiel wirklich quitten?</p>${note?`<p class="mu">${note}</p>`:''}<div class="ac"><button class="b" id="qn" style="background:var(--mu)">Nein, weiterspielen</button><button class="b" id="qy">Ja, quitten</button></div></div>`;
 d.hidden=false;document.addEventListener('keydown',esc);
 $('#qn').onclick=close;$('#qy').onclick=()=>{close();leave()};$('#qn').focus();
}
function act(a){
 a.seat=S.t;sel=[];
 if(me=='h'){apply(a);bc();render()}else if(dc&&dc.readyState=='open')dc.send(JSON.stringify({a}));
}
function send(m){let t=JSON.stringify(m);peers.forEach(x=>x.dc&&x.dc.readyState=='open'&&x.dc.send(t))}
const bc=()=>send({st:S});
let selMv=-2,lsw=0,wlk=null,seenRev=null,seenPop=null,revUntil=0;
const coarse=()=>matchMedia('(pointer:coarse)').matches;
function shake(i){let e=(document.querySelector(`.half[data-i="${S.t}"] .hand`)||document.querySelector('.hand'));e=e&&e.children[i];if(e&&e.animate)e.animate([{translate:'0'},{translate:'-6px'},{translate:'6px'},{translate:'0'}],{duration:220})}
function clk(i,sw){
 if(!sw&&Date.now()-lsw<400)return;
 if(S.P[S.t].v!=me)return;
 if(S.g=='bj'||S.g=='bj1'||S.g=='poker'||(S.g=='rom'&&S.ph!='play'))return;
 const multi=S.g=='bl'||(S.g=='skat'&&S.ph=='disc')||(S.g=='rom'&&S.ph=='play');
 if(S.g=='skat'&&!multi&&S.ph!='play')return;
 // Lüge hat eine eigene Auswahlroutine: Nach dem Pflicht-Eröffnungszug
 // darf jede beliebige Karte gewählt werden – auch eine Karte mit falschem Rang.
 if(S.g=='bl'){
  const hand=S.P[S.t].h;
  if(!Number.isInteger(i)||i<0||i>=hand.length)return;
  if(S.blStart&&hand[i].r!=='7'){shake(i);return}
  const next=sw
   ?(sel.includes(i)?sel:sel.concat(i))
   :(sel.includes(i)?sel.filter(x=>x!==i):sel.concat(i));
  if(next.length>4){render();return}
  sel=next;render();return;
 }
 if(multi){
  let t=sw?(sel.includes(i)?sel:sel.concat(i)):(sel.includes(i)?sel.filter(x=>x!=i):sel.concat(i));
  if(S.g=='skat')t=t.slice(-2);
  sel=t;render();return
 }
 if(S.pick)return;
 if(!ok(S.P[S.t].h[i])){shake(i);return}
 if(!sw&&coarse()&&!sel.includes(i)){sel=[i];render();return}
 act({t:'play',i});
}
async function wl(){try{if(!wlk&&navigator.wakeLock){wlk=await navigator.wakeLock.request('screen');wlk.addEventListener('release',()=>wlk=null)}}catch(e){}}
/* Touch: Karte nach oben wischen = spielen bzw. auswählen */
let dg=null;
document.addEventListener('pointerdown',e=>{let c=e.target.closest&&e.target.closest('.fanh .c');if(!c||!S)return;dg={c,i:[...c.parentNode.children].indexOf(c),y:e.clientY,rot:!!c.closest('.half.rot')}});
document.addEventListener('pointermove',e=>{if(!dg)return;let d=dg.rot?e.clientY-dg.y:dg.y-e.clientY;dg.c.style.translate='0 '+(-Math.max(0,Math.min(d,110)))+'px'});
const endDrag=e=>{if(!dg)return;let d=dg;dg=null;d.c.style.translate='';let dy=d.rot?e.clientY-d.y:d.y-e.y;if(e.type=='pointerup'&&dy>55&&S&&S.win==null&&S.P[S.t].v==me){lsw=Date.now();clk(d.i,true)}};
document.addEventListener('pointerup',endDrag);document.addEventListener('pointercancel',endDrag);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&S&&S.win==null)wl()});
function cardH(c,i,pl,big,go,xs){
 let u=S.g=='uno',cl='c'+(u?' u':'')+(pl?'':' dim')+(go?' go':'')+(sel.includes(i)?' sel':'')+(big?' big':''),a=i>=0?` onclick="clk(${i})"`:' tabindex="-1"',x=xs||'';
 if(u){let l=c.r=='W'?'★':c.r;return `<button class="${cl}" style="--k:${c.s<4?UC[c.s]:'#222'};${x}" ${c.s==4?'data-w="1"':''}${a} aria-label="${nm(c)}"><i>${l}</i><s>${l}</s><i class="br">${l}</i></button>`}
 return `<button class="${cl}${c.s>1?' rd':''}" style="${x}"${a} aria-label="${nm(c)}"><i>${c.r}<br>${SU[c.s]}</i><b>${SU[c.s]}</b><i class="br">${c.r}<br>${SU[c.s]}</i></button>`;
}
const LAY={1:[0,1,0],2:[1,0,1],3:[1,1,1],4:[1,2,1],5:[2,1,2],6:[2,2,2],7:[2,3,2]};
const AC=['#d9433a','#2f6fc4','#2f9a5a','#c8950f'],POS={2:['top'],3:['left','right'],4:['left','top','right']};
function AVs(v,i){let c=AC[i%4];return v=='b'
 ?`<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="20" fill="${c}"/><rect x="9" y="12" width="22" height="16" rx="4" fill="#fff"/><circle cx="15" cy="20" r="2.6" fill="${c}"/><circle cx="25" cy="20" r="2.6" fill="${c}"/><rect x="14" y="31" width="12" height="3" rx="1.5" fill="#fff"/><rect x="19" y="6" width="2" height="6" fill="#fff"/></svg>`
 :`<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="20" fill="${c}"/><circle cx="20" cy="15" r="7" fill="#fff"/><path d="M6 36c1-9 7-12 14-12s13 3 14 12z" fill="#fff"/></svg>`}
function seatH(i,pos,me_){
 if(S.g=='poker')return pkSeat(i,pos,me_);
 let p=S.P[i],fu=S.g=='bj'||(S.g=='bj1'&&b1Show(i)),n=fu?bv(p.h):p.h.length,rk=S.out.indexOf(i),b=me_?'':(fu?'<div class="mcs">'+p.h.map(c=>`<i class="mc${c.s>1?' r':''}">${c.r}${SU[c.s]}</i>`).join('')+'</div>':'<div class="fan">'+Array.from({length:Math.min(n,9)},()=>'<i></i>').join('')+'</div>');
 return `<div class="seat ${pos}${i==S.t?' on':''}${rk>=0?' done':''}" data-i="${i}"><div class="ib"><div class="av">${AVs(p.v,i)}<span class="ct">${n}</span></div><div class="np">${p.n}${S.g=='dk'&&S.rv[i]?' · Re':''}${rk>=0&&S.g!='bj1'?' · '+(rk+1)+'.':''}</div>${S.g=='bj1'?lvH(i):''}</div>${b}</div>`;
}
let blRk=null;
function ctlH(tm){
 if(!tm)return '';
 if(S.g=='skat')return skCtl();
 if(S.g=='poker')return pkCtl();
 if(S.g=='rom')return romCtl();
 if(S.g=='bj'||S.g=='bj1')return S.ph=='rend'?`<button class="b" onclick="act({t:'next'})">Nächste Runde</button>`:`<button class="b" onclick="act({t:'hit'})">Karte</button><button class="b" style="background:var(--mu)" onclick="act({t:'stand'})">Halten</button>`;
 if(S.pick)return (S.g=='uno'?UN:SU).map((x,i)=>`<button class="b" onclick="act({t:'pick',c:${i}})">${x}</button>`).join('');
 if(S.g=='bl'){
  const h=S.P[S.t].h;
  const isOpening=!!S.blStart;
  const hasSeven=sel.length>=1&&sel.every(i=>h[i]&&h[i].r==='7')&&sel.some(i=>h[i].s===3);
  const canPlay=sel.length>0&&sel.length<=4&&(!isOpening||hasSeven);
  const action=isOpening?'Karo 7 legen':'Legen';
  const pickRank=!!S.free&&!isOpening;
  const rk=pickRank?(blRk??S.need):S.need;
  const picker=pickRank?`<div class="rkp" role="group" aria-label="Rang ansagen">${RK.map((r,k)=>`<button class="b" style="${k===rk?'':'background:var(--mu)'}" onclick="blRk=${k};render()">${r}</button>`).join('')}</div>`:'';
  return picker+`<button class="b" ${canPlay?'':'disabled'} onclick="act({t:'play',i:sel${pickRank?',rk:'+rk:''}})">${action}${pickRank?' als „'+RK[rk]+'“':''}</button>`
   +(S.last?`<button class="b" style="background:var(--rd);color:#fff" onclick="act({t:'call'})">Lüge! Das stinkt!</button>`:'');
 }
 return `<button class="b" onclick="act({t:'draw'})">Karte ziehen</button>`;
}
function tableH(cd){
 if(S.g=='skat')return skTable();
 if(S.g=='bj')return bjTable();
 if(S.g=='bj1')return b1Table();
 if(S.g=='poker')return pkTable();
 if(S.g=='rom')return romTable(cd);
 if(S.g=='dk')return dkTable();
 let mid,bd='';
 if(S.g=='bl'){
  mid=`<div class="c big back cnt">${S.pile.length}</div>`;
  // Unter der Hauptkarte steht nur die Beschriftung und der aktuell geforderte Rang.
  // Der Rang wird zentral aus S.need gelesen und ist damit für alle Spieler gleich.
  bd=S.free&&!S.blStart?'Neue Runde: Rang frei wählbar':'Karte benötigt: '+RK[S.need];
 }
 else{let old=S.pile.slice(-3,-1).map((c,k)=>`<span class="u" style="transform:rotate(${k?9:-11}deg)">${cardH(c,-1,true,true)}</span>`).join('');
  mid=`<button class="c big back" ${cd?'':'disabled'} onclick="act({t:'draw'})" aria-label="Karte ziehen">${S.dr?'+'+S.dr:''}</button><div class="dis">${old}<span class="u" style="transform:rotate(-2deg)">${cardH(tp(),-1,true,true)}</span></div>`;
  if(S.col!=null)bd=S.g=='uno'?'Farbe: <b>'+UN[S.col]+'</b>':'Gewünscht: <b>'+SU[S.col]+'</b>'}
 return `<div class="mid"><div class="piles">${mid}</div>${bd?`<div class="badge"${S.g=='bl'?' aria-label="Benötigter Rang"':''}>${bd}</div>`:''}</div>`;
}
function handH(hd,tm){
 let free=S.g=='bl'||S.g=='rom'||S.g=='bj'||S.g=='bj1'||S.g=='poker'||(S.g=='skat'&&S.ph!='play'),n=hd.length,cw=innerWidth>=600?70:62,av=Math.min(innerWidth,720)-100,ml=n<2?0:Math.max(-50,Math.min(4,(av-cw)/(n-1)-cw));
 return `<div class="hand fanh" aria-label="Hand">${hd.map((c,k)=>{
  let d=k-(n-1)/2,mr=n<=5?10:n<=9?13:7,r=n<2?0:d*mr/((n-1)/2),y=Math.pow(Math.abs(d),1.6)*(n>9?.7:1.3),pl=!tm||free||(!S.pick&&ok(c));
  return cardH(c,tm?k:-1,pl,false,tm&&!free&&pl,`margin-left:${k?ml.toFixed(0):0}px;--r:${r.toFixed(1)}deg;--y:${y.toFixed(1)}px`)}).join('')}</div>`;
}
function leave(){if(me=='h'&&isParty){S=null;clearTimeout(bt);partyUI()}else menu()}
function again(){newGame(S.g,S.P.map(p=>({v:p.v,n:p.n})));bc();render()}
function panel(i,rot){
 let p=S.P[i],tm=S.t==i;
 return `<div class="half${rot?' rot':''}" data-i="${i}"><div class="ph"><div class="av s">${AVs(p.v,i)}</div><b>${p.n}</b><span class="mu">${p.h.length} Karten</span></div>
 <div class="turn${tm?'':' off'}">${tm?'Du bist dran':'Warten …'}</div>${ctlH(tm)}${handH(p.h,tm)}</div>`;
}
let rv=null,wt=0,pv={id:null,c:[]};
function fly(fr,to,delay){
 if(!fr||!to||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
 let a=fr.getBoundingClientRect(),b=to.getBoundingClientRect(),e=document.createElement('div');
 e.className='c back';e.style.cssText=`position:fixed;left:${a.left+a.width/2-28}px;top:${a.top+a.height/2-41}px;z-index:8;pointer-events:none;margin:0;opacity:0`;
 document.body.appendChild(e);
 let dx=b.left+b.width/2-(a.left+a.width/2),dy=b.top+b.height/2-(a.top+a.height/2),r=(Math.random()*50-25)|0;
 e.animate([{transform:'translate(0,0) rotate(0deg) scale(1)',opacity:1},{transform:`translate(${dx}px,${dy}px) rotate(${r}deg) scale(.75)`,opacity:1}],{duration:520,delay,easing:'cubic-bezier(.2,.7,.3,1)',fill:'both'}).onfinish=()=>e.remove();
}
function anim(vs){
 let c=S.P.map(p=>p.h.length);
 if(pv.id===S.id&&pv.c.length==c.length){
  let pile=document.querySelector('.piles .back'),tp_=document.querySelector('.piles .c:not(.back)')||pile;
  c.forEach((n,i)=>{
   let d=n-pv.c[i],seat=document.querySelector(`[data-i="${i}"]`),hd=(i==vs&&!split)?document.querySelector('.hand'):null;
   if(d>0)for(let j=0;j<Math.min(d,5);j++)fly(pile,hd||seat,j*150);
   else if(d<0&&(S.g=='bl'||split||i!=vs))for(let j=0;j<Math.min(-d,4);j++)fly(seat,S.g=='bl'?pile:tp_,j*120);
  });
 }
 pv={id:S.id,c};
}
function render(){
 const A=$('#app');if(!S)return;
 if(selMv!==S.mv){sel=[];blRk=null;selMv=S.mv}
 if(S.win==null)wl();
 if(S.rev&&seenRev!==S.rev.k){seenRev=S.rev.k;revUntil=Date.now()+4000;showRev(S.rev)}
 if(S.pop&&seenPop!==S.pop.k){seenPop=S.pop.k;showPop()}
 let P=S.P,n=P.length,mine=P.map((p,i)=>i).filter(i=>P[i].v==me),h=me=='h',cnt=P.map(p=>p.h.length);
 if(S.win!=null&&rv===S.id){
  const meForChallenge=mine.length===1?mine[0]:-1;
  if(S.g==='mm'&&meForChallenge>=0&&S.out.includes(meForChallenge)&&window.SkyAchievement)window.SkyAchievement.complete(14);
  pv={id:S.id,c:cnt};
  let w=P[S.win],me_=mine.length==1?mine[0]:-1,ttl=me_>=0?((S.g=='bj'||S.g=='poker')&&S.psh.includes(me_)?'Unentschieden.':S.out.includes(me_)?'Du hast gewonnen!':'Du hast verloren.'):(S.g=='bl'||S.g=='skat'?S.out.map(i=>P[i].n).join(' & ')+' gewinnt!':w.n+' gewinnt!'),shw=me_>=0?me_:S.win,rk=[...S.out,...S.los],li=rk.map((i,k)=>{let ls=S.los.includes(i);return `<li class="${ls?'lose':''}"><span class="rk">${k+1}</span><span class="av s">${AVs(P[i].v,i)}</span><b>${P[i].n}${i==me_&&P[i].n!='Du'?' (du)':''}</b><em>${S.g=='dk'?dkLab(i):S.g=='rom'?romLab(i):S.g=='poker'?pkLab(i):S.g=='bj'?bjLab(i):S.g=='bj1'?'Leben '+S.lv[i]+' · '+(ls?'Verloren':'Gewonnen'):S.g=='skat'?(ls?'Verloren':'Gewonnen'):'Platz '+(k+1)+(ls?' · Verloren':' · Gewonnen')}</em></li>`}).join(''),cf=Array.from({length:30},(_,i)=>`<s style="left:${(i*3.4+Math.random()*3).toFixed(1)}%;background:${AC[i%4]};animation-delay:${(Math.random()*1.5).toFixed(2)}s"></s>`).join('');
  A.innerHTML=`<div class="conf">${cf}</div><div class="ctr"><div class="av big">${AVs(P[shw].v,shw)}</div><h2>${ttl}</h2>${S.res?`<p class="mu">${S.res}</p>`:''}<h3 class="lb">Rangliste</h3><ol class="rank">${li}</ol>`+(h?`<button class="b" onclick="again()">Nochmal</button>`+(isParty?`<button class="b" onclick="S=null;partyUI()">Zurück zur Lobby</button>`:'')+`<button class="b" onclick="menu()">Menü</button>`:`<p class="mu">Der Host entscheidet, wie es weitergeht.</p><button class="b" onclick="menu()">Verlassen</button>`)+`</div>`;return}
 if(h)bot();
 let sus='';
 if(S.win!=null){sus='<div class="sus" role="status"><div>Das Ergebnis steht fest<span class="dots"><i></i><i></i><i></i></span></div></div>';if(!wt)wt=setTimeout(()=>{wt=0;rv=S&&S.id;render()},2600)}
 if(split){
  A.innerHTML=`<div class="split">${panel(1,true)}<div class="board mini"><div class="tk rot">${S.msg}</div>${tableH(false)}<div class="tk">${S.msg}</div><button class="b sm" style="background:#0007;color:#fff" onclick="quitAsk()">Beenden</button></div>${panel(0,false)}</div>${sus}`;anim(0);return}
 let tm=P[S.t].v==me;
 if(mine.length>1&&tm&&mv!=S.mv&&S.win==null&&S.g!='bj'&&S.g!='bj1'){pv={id:S.id,c:cnt};A.innerHTML=`<div class="ctr"><h2>${P[S.t].n} ist dran</h2><p>Gerät übergeben, dann aufdecken.</p><button class="b" onclick="mv=S.mv;render()">Aufdecken</button></div>`;return}
 let vs=tm?S.t:mine[0],who=P[S.t],pos=POS[n]||[];
 let oth=[];for(let k=1;k<n;k++)oth.push((vs+k)%n);
 let [L,T,R]=LAY[oth.length],ls=oth.slice(0,L).reverse(),ts=oth.slice(L,L+T),rs=oth.slice(L+T),mo=S.out.indexOf(vs);
 const sd=(a,c,q)=>a.length?`<div class="${c}">${a.map(i=>seatH(i,q)).join('')}</div>`:'';
 A.innerHTML=`<div class="gh"><b>${GN[S.g]}</b><button class="xb" onclick="quitAsk()" aria-label="Spiel quitten"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
 <div class="board" data-n="${n}" style="grid-template-columns:${L?(S.g=='poker'?98:84):0}px 1fr ${R?(S.g=='poker'?98:84):0}px">${sd(ts,'row top','top')}${sd(ls,'col left','left')}${tableH(tm&&!S.pick)}${sd(rs,'col right','right')}${seatH(vs,'bottom',true)}</div>
 ${S.g=='bl'?'':`<p class="tk">${S.msg}</p>`}
 <div class="dock">${S.g=='bl'?'':`<div class="turn${tm?'':' off'}">${tm?(mine.length>1?who.n+', du bist dran':'Du bist dran'):mo>=0?'Du bist fertig: Platz '+(mo+1)+'. Warte auf die anderen …':who.v=='b'?who.n+' überlegt':'Warten auf '+who.n}${tm||mo>=0?'':'<span class="dots"><i></i><i></i><i></i></span>'}</div>`}${S.g=='bj'||S.g=='bj1'?`<p class="tk">Deine Summe: <b>${bv(P[vs].h)}</b></p>`:''}${ctlH(tm)}${canSkip()?'<button class="b" onclick="skipBots()">Überspringen: Bots zu Ende spielen lassen</button>':''}${handH(P[vs].h,tm)}</div>${sus}`;
 anim(vs);
}

document.addEventListener('change',e=>{if(e.target.name=='gm'){let r=$('#rb');if(r)r.hidden=e.target.value!='bj'&&e.target.value!='poker'}});
function showRev(r){
 let o=document.createElement('div');o.className='rvl';o.setAttribute('role','dialog');o.setAttribute('aria-label','Karten aufgedeckt');
 const who=i=>S.P[i].n,vb=(i,a,b)=>S.P[i].n=='Du'?b:a,taker=r.ok?r.caller:r.liar;
 const claimRank=String(r.r);
 o.innerHTML=`<div class="rvi"><h2>${who(r.caller)} ${vb(r.caller,'ruft','rufst')} „Lüge!“</h2><p>${who(r.liar)} ${vb(r.liar,'hatte','hattest')} ${r.claimedCount||r.cs.length} Karte${(r.claimedCount||r.cs.length)>1?'n':''} als „${claimRank}“ angesagt.</p><p>Aufgedeckte Karten:</p><div class="rvc">${r.cs.map((c,k)=>`<div class="fl"><div class="fi" style="animation-delay:${(.4+k*.25).toFixed(2)}s"><div class="ff ${String(c.r)===claimRank?'okc':'badc'}">${cardH(c,-1,true,true)}</div><div class="fk"><div class="c big back"></div></div></div></div>`).join('')}</div><p class="mu">${r.cs.map(nm).join(' · ')}</p><div class="vd ${r.ok?'good':'bad'}" style="animation-delay:${(.4+r.cs.length*.25+.8).toFixed(2)}s">${r.ok?'Stimmt, das war die Wahrheit!':'Gelogen!'}<br><small>${who(taker)} ${vb(taker,'nimmt','nimmst')} den gesamten Stapel (${r.n} Karten).</small></div></div>`;
 document.body.appendChild(o);const kill=()=>o.remove();o.onclick=kill;setTimeout(kill,4000);
}
function showPop(){
 let o=document.createElement('div');o.className='pop';o.setAttribute('role','status');
 o.innerHTML='<svg viewBox="0 0 48 48" fill="none" stroke="#ffd200" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 16h28M30 8l8 8-8 8"/><path d="M40 32H12M18 24l-8 8 8 8"/></svg><div><b>Richtungswechsel</b></div>';
 document.body.appendChild(o);setTimeout(()=>o.remove(),1500);
}
function craftUI(){
 $('#app').innerHTML=`<div class="noprint"><h2>Sichtschutz</h2>${bk}<p class="mu">Auf A4 drucken (100 %).</p><button class="b" onclick="window.print()">Drucken</button></div><div class="craft">${CRAFT}</div>`;
}
