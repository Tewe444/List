"use strict";
/* ---------- Party (P2P) ---------- */

/* ---------- Skat ---------- */
const BID=[18,20,22,23,24,27,30,33,35,36,40,44,45,46,48,50,54,55,59,60,63,66,70,72,77,80,84,88,90,96,99,100,108,110,117,120,121,126,130,132,135,140,143,144,150,153,154,156,160,162,165,168,170,171,176,180,185,192,198,204,216,240,264];
const SKB=[12,11,10,9,24,23],SKN=['Kreuz','Pik','Herz','Karo','Grand','Null'],SKR=['A','10','K','D','9','8','7'],NR=['7','8','9','10','B','D','K','A'];
const SKP={A:11,'10':10,K:4,D:3,B:2,'9':0,'8':0,'7':0};
const nb=v=>BID.find(x=>x>v)||0;
const isTr=(c,g=S.gm)=>g!=5&&(c.r=='B'||(g<4&&c.s==g));
const cls=(c,g=S.gm)=>isTr(c,g)?'T':c.s;
function sstr(c,g=S.gm){if(g==5)return NR.indexOf(c.r);if(c.r=='B')return 200-c.s;return (isTr(c,g)?100:0)+7-SKR.indexOf(c.r)}
function legalC(h,tr,g=S.gm){if(!tr.length)return h;let l=cls(tr[0].c,g),m=h.filter(c=>cls(c,g)==l);return m.length?m:h}
function skWin(tr){
 let best=tr[0];
 for(let k=1;k<tr.length;k++){let x=tr[k],bt=isTr(best.c),xt=isTr(x.c);
  if(xt&&!bt)best=x;else if(xt&&bt){if(sstr(x.c)>sstr(best.c))best=x}
  else if(!xt&&!bt&&x.c.s==best.c.s&&sstr(x.c)>sstr(best.c))best=x}
 return best.w;
}
function skStage(){
 let bd=S.bd;
 if(bd.stage==1){bd.stage=2;bd.caller=2;bd.resp=bd.holder;bd.turn='c';bd.say=0;S.t=2;S.mv++;return}
 if(!bd.val){let old=S.P.map(q=>({v:q.v,n:q.n}));newGame('skat',old);S.msg='Alle haben gepasst. Es wird neu gegeben.';return}
 S.dc=bd.holder;S.ph='pick';S.t=S.dc;S.msg=S.P[S.dc].n+' spielt ab '+bd.val+'.';S.mv++;
}
function skApply(a){
 let p=S.P[S.t],bd=S.bd;
 if(S.ph=='bid'){
  if(bd.turn=='c'){
   if(a.t=='bid'&&nb(bd.val)){bd.say=nb(bd.val);bd.turn='r';S.t=bd.resp;S.msg=S.P[bd.caller].n+' sagt '+bd.say+'.';S.mv++;return}
   if(a.t=='pass'){bd.holder=bd.resp;S.msg=p.n+' passt.';skStage()}
  }else{
   if(a.t=='hold'){bd.val=bd.say;bd.turn='c';S.t=bd.caller;S.msg=p.n+' hält '+bd.val+'.';S.mv++;return}
   if(a.t=='pass'){bd.val=bd.say;bd.holder=bd.caller;S.msg=p.n+' passt.';skStage()}
  }
  return;
 }
 if(a.t=='take'&&S.ph=='pick'){p.h.push(...S.sk);S.all=[...p.h];S.sk=[];S.ph='disc';S.msg=p.n+' nimmt den Skat auf.';S.mv++;return}
 if(a.t=='hand'&&S.ph=='pick'){S.hand=1;S.all=[...p.h,...S.sk];S.ph='game';S.msg=p.n+' spielt Hand.';S.mv++;return}
 if(a.t=='disc'&&S.ph=='disc'){let ix=[...new Set(a.i)].filter(i=>p.h[i]);if(ix.length!=2)return;S.skd=ix.map(i=>p.h[i]);p.h=p.h.filter((_,i)=>!ix.includes(i));S.ph='game';S.msg=p.n+' hat gedrückt.';S.mv++;return}
 if(a.t=='game'&&S.ph=='game'&&a.g>=0&&a.g<=5){S.gm=a.g;S.ph='play';S.t=0;S.tr=[];S.msg=p.n+' spielt '+SKN[a.g]+(S.hand?' Hand':'')+'. '+S.P[0].n+' kommt raus.';S.mv++;return}
 if(a.t=='play'&&S.ph=='play'){
  if(S.tr.length==3)S.tr=[];
  let c=p.h[a.i];if(!c||!legalC(p.h,S.tr).includes(c))return;
  p.h.splice(a.i,1);S.tr.push({w:S.t,c});
  if(S.tr.length<3){S.t=(S.t+1)%3;S.mv++;return}
  let w=skWin(S.tr),pt=S.tr.reduce((x,y)=>x+SKP[y.c.r],0);
  S.tk[w].push(...S.tr.map(x=>x.c));S.pts[w]+=pt;S.t=w;S.msg=S.P[w].n+' sticht'+(S.gm==5?'.':' (+'+pt+').');S.mv++;
  if((S.gm==5&&w==S.dc)||S.P.every(q=>!q.h.length))skEnd();
 }
}
function skEnd(){
 let d=S.dc,gm=S.gm,base=SKB[gm],bid=S.bd.val,all=S.all,dp=S.pts[d]+(gm==5?0:S.skd.reduce((x,c)=>x+SKP[c.r],0)),tr=S.tk[d].length/3,won,val,desc,over=false;
 if(gm==5){won=tr==0;val=S.hand?35:23;if(val<bid){won=false;over=true;val=Math.ceil(bid/23)*23}desc='Null'+(S.hand?' Hand':'')}
 else{
  let seq=[0,1,2,3].map(s=>({s,r:'B'}));if(gm<4)SKR.forEach(r=>seq.push({s:gm,r}));
  let has=x=>all.some(c=>c.s==x.s&&c.r==x.r),mit=has(seq[0]),n=0;
  for(const x of seq){if(has(x)==mit)n++;else break}
  let m=n+1+(S.hand?1:0),sn=dp>=90,sw=tr==10;won=dp>=61;
  if(won){if(sn)m++;if(sw)m++}else{if(dp<=30)m++;if(tr==0)m++}
  val=base*m;if(val<bid){won=false;over=true;val=Math.ceil(bid/base)*base}
  desc=SKN[gm]+(S.hand?' Hand':'')+', '+(mit?'mit ':'ohne ')+n+', '+dp+' Augen'+(won&&sn?', Schneider':'')+(won&&sw?', Schwarz':'');
 }
 let oth=[0,1,2].filter(i=>i!=d);
 S.out=won?[d]:oth;S.los=won?oth:[d];S.win=S.out[0];
 S.res=(won?'Gewonnen: ':'Verloren: ')+desc+(over?' (überreizt)':'')+'. '+S.P[d].n+' bekommt '+(won?'+'+val:'−'+2*val)+' Punkte.';
 S.msg=S.res;
}
function sspitz(h,g){let seq=[0,1,2,3].map(s=>({s,r:'B'}));if(g<4)SKR.forEach(r=>seq.push({s:g,r}));let has=x=>h.some(c=>c.s==x.s&&c.r==x.r),mit=has(seq[0]),n=0;for(const x of seq){if(has(x)==mit)n++;else break}return n}
function bestG(h){
 let best={g:0,v:0,sc:-1,ok:false},j=h.filter(c=>c.r=='B').length;
 for(let g=0;g<5;g++){let t=h.filter(c=>isTr(c,g)).length,ac=h.filter(c=>c.r=='A'&&!isTr(c,g)).length,v=SKB[g]*(sspitz(h,g)+1),okk=g==4?j>=3:(t>=6||(t>=5&&j>=2)),sc=t*10+ac*4+(g==4?-6:0)+(okk?30:0);
  if(sc>best.sc)best={g,v,sc,ok:okk}}
 return best;
}
function skBot(p){
 let bd=S.bd;
 if(S.ph=='bid'){let est=(b=>b.ok?b.v:0)(bestG(p.h));
  if(bd.turn=='c')return nb(bd.val)&&nb(bd.val)<=est?{t:'bid'}:{t:'pass'};
  return bd.say<=est?{t:'hold'}:{t:'pass'}}
 if(S.ph=='pick')return {t:'take'};
 if(S.ph=='disc'){let g=bestG(p.h).g,sc=c=>isTr(c,g)?1000+sstr(c,g):(c.r=='A'?500:0)+SKP[c.r]*3+(p.h.filter(x=>x.s==c.s&&!isTr(x,g)).length>2?0:5);
  return {t:'disc',i:p.h.map((c,i)=>i).sort((a,b)=>sc(p.h[a])-sc(p.h[b])).slice(0,2)}}
 if(S.ph=='game')return {t:'game',g:bestG([...p.h,...S.skd]).g};
 let h=p.h,tr=S.tr.length==3?[]:S.tr,lg=[...legalC(h,tr)],me_=S.t,dec=S.dc==me_;
 const pl=c=>({t:'play',i:h.indexOf(c)});
 if(!tr.length){
  if(dec){let t=lg.filter(c=>isTr(c));return pl((t.length?t:lg).sort((a,b)=>sstr(b)-sstr(a))[0])}
  let nt=lg.filter(c=>!isTr(c)&&(c.r=='A'||c.r=='10'));return pl(nt[0]||lg.sort((a,b)=>sstr(a)-sstr(b))[0]);
 }
 let w=skWin(tr),mate=!dec&&w!=S.dc,beats=lg.filter(c=>skWin([...tr,{w:me_,c}])==me_);
 if(mate)return pl(lg.sort((a,b)=>SKP[b.r]-SKP[a.r])[0]);
 if(beats.length)return pl(beats.sort((a,b)=>sstr(a)-sstr(b))[0]);
 return pl(lg.sort((a,b)=>SKP[a.r]-SKP[b.r]||sstr(a)-sstr(b))[0]);
}
function skCtl(){
 let bd=S.bd,B=(t,l,x)=>`<button class="b" ${x||''} onclick="act({t:'${t}'})">${l}</button>`,g='style="background:var(--mu)"';
 if(S.ph=='bid')return bd.turn=='c'?B('bid','Reizen '+nb(bd.val))+B('pass','Passen',g):B('hold','Halten '+bd.say)+B('pass','Passen',g);
 if(S.ph=='pick')return B('take','Skat aufnehmen')+B('hand','Hand spielen',g);
 if(S.ph=='disc')return `<button class="b" ${sel.length==2?'':'disabled'} onclick="act({t:'disc',i:sel})">${sel.length}/2 drücken</button>`;
 if(S.ph=='game')return SKN.map((x,i)=>`<button class="b" onclick="act({t:'game',g:${i}})">${x}</button>`).join('');
 return '';
}
function skTable(){
 let bd=S.bd,m='',t={bid:'Reizen · bisher '+(bd.val||'–'),pick:S.P[S.dc]?.n+' spielt ab '+bd.val,disc:'Skat wird gedrückt',game:'Spiel wird angesagt',play:SKN[S.gm]+(S.hand?' Hand':'')+' · '+(S.P[S.dc]?.n)+' ab '+bd.val}[S.ph]||'';
 if(S.ph=='bid'||S.ph=='pick')m='<div class="c back sk"></div><div class="c back sk"></div>';
 m+=S.tr.map(x=>`<div class="tc${S.tr.length==3&&skWin(S.tr)==x.w?' wn':''}"><small>${S.P[x.w].n}</small>${cardH(x.c,-1,true,true)}</div>`).join('');
 return `<div class="mid"><div class="piles">${m}</div><div class="badge">${t}</div></div>`;
}

/* ---------- Blackjack ---------- */
function d52(){let d=[];for(let s=0;s<4;s++)for(let r of ['2','3','4','5','6','7','8','9','10','B','D','K','A'])d.push({s,r});return d}
function bv(h){let v=0,a=0;h.forEach(c=>{if(c.r=='A'){a++;v+=11}else v+=['B','D','K'].includes(c.r)?10:+c.r});while(v>21&&a>0){v-=10;a--}return v}
const bnat=h=>h.length==2&&bv(h)==21;
const bsc=h=>{let v=bv(h);return v>21?-1:v+(bnat(h)?.5:0)};
function bjDeal(){S.d=sh(d52());S.P.forEach(p=>{p.h=[S.d.pop(),S.d.pop()]});S.dl=[S.d.pop(),S.d.pop()];S.ph='play';S.t=0;S.psh=[];S.out=[];S.los=[];S.msg='Runde '+S.rd+(S.rounds>1?' von '+S.rounds:'')+': Karte oder Halten?';S.mv++;bjSkip()}
function bjSkip(){let n=S.P.length;while(S.t<n&&bv(S.P[S.t].h)>=21)S.t++;if(S.t>=n){S.t=n-1;bjDealer()}}
function bjDealer(){S.ph='dealer';while(bv(S.dl)<17)S.dl.push(S.d.pop());bjEnd()}
function bjApply(a){
 if(S.ph=='rend'){if(a.t=='next'){S.rd++;bjDeal()}return}
 let p=S.P[S.t];if(S.ph!='play')return;
 if(a.t=='hit'){p.h.push(S.d.pop());let v=bv(p.h);S.msg=p.n+' zieht '+nm(p.h[p.h.length-1])+(v>21?' und ist überkauft.':'.');if(v>=21){S.t++;bjSkip()}S.mv++;return}
 if(a.t=='stand'){S.msg=p.n+' hält bei '+bv(p.h)+'.';S.t++;bjSkip();S.mv++}
}
function bjEnd(){
 let dv=bv(S.dl),dsc=bsc(S.dl),pr=[];
 S.P.forEach((p,i)=>{let v=bv(p.h),sc=bsc(p.h),r=v>21?-1:(dv>21||sc>dsc)?1:sc==dsc?0:-1;S.tot[i]+=r;pr.push(r)});
 let bank='Bank: '+S.dl.map(nm).join(' ')+' = '+(dv>21?'überkauft ('+dv+')':dv)+'.';
 if(S.rd<S.rounds){S.ph='rend';S.t=0;S.msg='Runde '+S.rd+'/'+S.rounds+'. '+bank+' '+S.P.map((p,i)=>p.n+' '+(pr[i]>0?'+1':pr[i]<0?'−1':'±0')).join(', ')+'.';S.mv++;return}
 let W=[],Ps=[],L=[];S.P.forEach((p,i)=>{(S.tot[i]>0?W:S.tot[i]<0?L:Ps).push(i)});
 W.sort((x,y)=>S.tot[y]-S.tot[x]);
 S.psh=Ps;S.out=[...W,...Ps];S.los=L;S.win=S.out.length?S.out[0]:L[0];
 S.res=(S.rounds>1?'Gesamtergebnis nach '+S.rounds+' Runden. Letzte ':'')+bank;S.msg=S.res;
}
const bjLab=i=>{let v=bv(S.P[i].h),t=S.tot[i],st=S.los.includes(i)?'Verloren':S.psh.includes(i)?'Unentschieden':'Gewonnen';return S.rounds>1?'Gesamt '+(t>0?'+':'')+t+' · '+st:'Summe '+(v>21?'überkauft':v)+' · '+st};
function bjTable(){
 let hide=S.ph=='play';
 return `<div class="mid"><div class="piles">${S.dl.map((c,i)=>i==1&&hide?'<div class="c back big"></div>':cardH(c,-1,true,true)).join('')}</div><div class="badge">Bank${hide?'':' · '+bv(S.dl)}${S.rounds>1?' · Runde '+S.rd+'/'+S.rounds:''}</div></div>`;
}
/* ---------- Blackjack Duell ---------- */
function b1Deal(){
 let F=S.first,O=1-F;S.d=sh(d52());
 S.P[F].h=[S.d.pop()];S.P[O].h=[S.d.pop()];S.P[F].h.push(S.d.pop());
 S.ph='play';S.stg=0;S.t=F;S.msg='Runde '+S.rd+': '+S.P[F].n+' hat zwei Karten, '+S.P[O].n+' eine. '+S.P[F].n+' entscheidet zuerst, danach muss '+S.P[O].n+' überbieten.';S.mv++;
}
function b1Step(){if(S.stg==0){let O=1-S.first;if(bv(S.P[S.first].h)>21){b1End();return}S.stg=1;S.t=O;S.msg+=' '+S.P[O].n+' muss jetzt überbieten.'}else b1End()}
const b1Show=i=>S.ph=='rend'||(S.stg==1&&i==S.first);
function b1Apply(a){
 if(S.ph=='rend'){if(a.t=='next'){S.rd++;b1Deal()}return}
 let p=S.P[S.t];
 if(a.t=='hit'){p.h.push(S.d.pop());S.msg=p.n+' zieht eine Karte.';if(bv(p.h)>=21)b1Step();S.mv++;return}
 if(a.t=='stand'){S.msg=p.n+' hält.';b1Step();S.mv++}
}
function b1End(){
 let v=S.P.map(p=>bv(p.h)),sc=S.P.map(p=>bsc(p.h)),ld=sc[0]==sc[1]?-1:sc[0]<sc[1]?0:1;
 let t='Runde '+S.rd+': '+S.P.map((p,i)=>p.n+' '+(v[i]>21?'überkauft':v[i])).join(' gegen ');
 if(ld<0)t+='. Unentschieden, niemand verliert ein Leben.';
 else{S.lv[ld]--;t+='. '+S.P[ld].n+' verliert ein Leben.'}
 if(ld>=0&&S.lv[ld]==0){S.win=1-ld;S.out=[1-ld];S.los=[ld];S.res=t+' '+S.P[ld].n+' hat keine Leben mehr.';S.msg=S.res;S.ph='rend';return}
 S.ph='rend';S.first=1-S.first;S.t=S.first;S.msg=t;S.mv++;
}
const lvH=i=>`<div class="lv" aria-label="${S.lv[i]} Leben">${[0,1,2].map(k=>`<b class="${k<S.lv[i]?'':'x'}"></b>`).join('')}</div>`;
function b1Table(){
 let rend=S.ph=='rend';
 let m=rend?S.P.map((p,i)=>`<div class="rv"><b>${p.n}</b> ${p.h.map(c=>`<i class="mc${c.s>1?' r':''}">${c.r}${SU[c.s]}</i>`).join('')} = ${bv(p.h)>21?'überkauft':bv(p.h)}</div>`).join(''):'<div class="piles"><div class="c back big cnt"></div></div>';
 return `<div class="mid">${m}<div class="badge">Runde ${S.rd}${rend?'':' · '+S.P[S.t].n+' entscheidet'}</div></div>`;
}
/* ---------- Poker (Texas Hold’em) ---------- */
const RV={'2':2,'3':3,'4':4,'5':5,'6':6,'7':7,'8':8,'9':9,'10':10,B:11,D:12,K:13,A:14},PKN=['Hohe Karte','Paar','Zwei Paare','Drilling','Straße','Flush','Full House','Vierling','Straight Flush'];
function e5(cs){
 let r=cs.map(c=>RV[c.r]).sort((a,b)=>b-a),fl=cs.every(c=>c.s==cs[0].s),cnt={};r.forEach(x=>cnt[x]=(cnt[x]||0)+1);
 let g=Object.keys(cnt).map(Number).sort((a,b)=>cnt[b]-cnt[a]||b-a),cn=g.map(x=>cnt[x]),st=0;
 if(g.length==5){if(r[0]-r[4]==4)st=r[0];else if(r[0]==14&&r[1]==5)st=5}
 if(st&&fl)return [8,st];if(cn[0]==4)return [7,...g];if(cn[0]==3&&cn[1]==2)return [6,...g];if(fl)return [5,...r];if(st)return [4,st];
 if(cn[0]==3)return [3,...g];if(cn[0]==2&&cn[1]==2)return [2,...g];if(cn[0]==2)return [1,...g];return [0,...r];
}
const cmp=(a,b)=>{for(let i=0;i<Math.max(a.length,b.length);i++){let d=(a[i]||0)-(b[i]||0);if(d)return d}return 0};
function ev(cs){if(cs.length<=5)return e5(cs);let best=null;const rec=(st,ch)=>{if(ch.length==5){let e=e5(ch);if(!best||cmp(e,best)>0)best=e;return}for(let i=st;i<cs.length;i++)rec(i+1,[...ch,cs[i]])};rec(0,[]);return best}
function pkPost(i,a){a=Math.min(a,S.chips[i]);S.chips[i]-=a;S.bet[i]+=a;S.tc[i]+=a;if(S.chips[i]==0)S.allin[i]=true}
const pkBoard=()=>{if(!S.board.length)S.board=[S.d.pop(),S.d.pop(),S.d.pop()];else S.board.push(S.d.pop())};
function pkDeal(){
 let n=S.P.length,act=S.P.map((_,i)=>i).filter(i=>S.chips[i]>0);
 if(act.length<2){pkFinish();return}
 S.hand++;S.d=sh(d52());S.board=[];S.pot=0;S.stage=0;S.nr=0;
 S.bet=S.P.map(()=>0);S.tc=S.P.map(()=>0);S.acted=S.P.map(()=>false);S.allin=S.P.map(()=>false);
 S.el=S.P.map((_,i)=>S.chips[i]<=0);S.fold=S.el.slice();
 const nx=f=>{for(let s=1;s<=n;s++){let j=(f+s)%n;if(S.chips[j]>0)return j}};
 S.dealer=nx(S.dealer<0?n-1:S.dealer);
 S.P.forEach((p,i)=>{p.h=S.el[i]?[]:[S.d.pop(),S.d.pop()]});
 let sb,bb;if(act.length==2){sb=S.dealer;bb=nx(sb)}else{sb=nx(S.dealer);bb=nx(sb)}
 pkPost(sb,10);pkPost(bb,20);S.cb=Math.max(S.bet[sb],S.bet[bb]);
 S.t=act.length==2?sb:nx(bb);S.ph='bet';S.msg='Hand '+S.hand+'/'+S.rounds+', Blinds 10/20. '+S.P[S.t].n+' ist dran.';S.mv++;
 if(S.allin[S.t])pkNext();
}
function pkNext(){
 let n=S.P.length,alive=S.P.map((_,i)=>i).filter(i=>!S.fold[i]);
 if(alive.length==1){pkWin1(alive[0]);return}
 let ca=alive.filter(i=>!S.allin[i]),done=ca.every(i=>S.acted[i]&&S.bet[i]==S.cb);
 if(!done){for(let s=1;s<=n;s++){let j=(S.t+s)%n;if(ca.includes(j)&&(!S.acted[j]||S.bet[j]<S.cb)){S.t=j;break}}S.mv++;return}
 S.pot+=S.bet.reduce((a,b)=>a+b,0);S.bet=S.bet.map(()=>0);S.cb=0;S.acted=S.acted.map(()=>false);S.nr=0;
 if(S.stage>=3||ca.length<=1){while(S.board.length<5)pkBoard();pkShow();return}
 S.stage++;pkBoard();
 for(let s=1;s<=n;s++){let c=(S.dealer+s)%n;if(ca.includes(c)){S.t=c;break}}
 S.mv++;
}
function pkWin1(i){let t=S.pot+S.bet.reduce((a,b)=>a+b,0);S.chips[i]+=t;S.pot=0;S.bet=S.bet.map(()=>0);S.ph='show';S.t=0;S.msg=S.P[i].n+' gewinnt '+t+', alle anderen haben gefoldet.';S.mv++}
function pkShow(){
 let alive=S.P.map((_,i)=>i).filter(i=>!S.fold[i]),sc={},msg=[];alive.forEach(i=>sc[i]=ev([...S.P[i].h,...S.board]));
 let lv=[...new Set(S.tc.filter(x=>x>0))].sort((a,b)=>a-b),prev=0;
 lv.forEach(L=>{let pot=0;S.tc.forEach(t=>{pot+=Math.min(t,L)-Math.min(t,prev)});prev=L;
  let el=alive.filter(i=>S.tc[i]>=L);if(!el.length)return;
  let best=el.reduce((b,i)=>b==null||cmp(sc[i],sc[b])>0?i:b,null),w=el.filter(i=>cmp(sc[i],sc[best])==0),sh_=Math.floor(pot/w.length);
  w.forEach((i,k)=>{S.chips[i]+=sh_+(k==0?pot-sh_*w.length:0)});
  msg.push(w.map(i=>S.P[i].n).join(' & ')+' gewinnt '+pot+' mit '+PKN[sc[w[0]][0]]);});
 S.pot=0;S.ph='show';S.t=0;S.msg=msg.join('; ')+'.';S.mv++;
}
function pkFinish(){
 let o=S.P.map((_,i)=>i).sort((a,b)=>S.chips[b]-S.chips[a]);
 S.out=o.filter(i=>S.chips[i]>1000);S.psh=o.filter(i=>S.chips[i]==1000);S.los=o.filter(i=>S.chips[i]<1000);
 S.win=S.out.length?S.out[0]:o[0];S.ph='end';S.res='Endstand nach '+S.hand+' Hand'+(S.hand>1?'/Händen':'')+'.';S.msg=S.res;S.mv++;
}
function pkApply(a){
 if(S.ph=='show'){if(a.t=='next'){if(S.hand>=S.rounds||S.chips.filter(c=>c>0).length<2)pkFinish();else pkDeal()}return}
 if(S.ph!='bet')return;
 let p=S.t,need=S.cb-S.bet[p],ch=S.chips[p],nm_=S.P[p].n;
 if(a.t=='fold'){S.fold[p]=true;S.msg=nm_+' foldet.'}
 else if(a.t=='check'){if(need>0)return;S.msg=nm_+' checkt.'}
 else if(a.t=='call'){pkPost(p,need);S.msg=nm_+(need>=ch&&need>0?' geht All-in.':need>0?' callt '+need+'.':' checkt.')}
 else if(a.t=='raise'){let by=Math.max(1,+a.n||20);pkPost(p,Math.min(need+by,ch));if(S.bet[p]>S.cb){S.cb=S.bet[p];S.acted=S.acted.map(()=>false);S.nr++}S.msg=nm_+(S.chips[p]==0?' geht All-in mit ':' erhöht auf ')+S.bet[p]+'.'}
 else return;
 S.acted[p]=true;pkNext();
}
function pkBot(p){
 if(S.ph=='show')return {t:'next'};
 let i=S.t,need=S.cb-S.bet[i],ch=S.chips[i],str,rnd=Math.random();
 if(!S.board.length){let r=p.h.map(c=>RV[c.r]).sort((a,b)=>b-a);str=r[0]==r[1]?.5+r[0]/28:(r[0]+r[1])/56+(p.h[0].s==p.h[1].s?.06:0)+(r[0]-r[1]<=2?.04:0)}
 else{let e=ev([...p.h,...S.board]);str=[.25,.5,.72,.85,.88,.9,.95,.98,1][e[0]];if(e[0]==1&&!p.h.some(c=>RV[c.r]==e[1]))str=.3}
 if(str>.72&&rnd<.7&&ch>need&&(S.nr||0)<3)return {t:'raise',n:str>.9?100:20};
 if(need==0)return {t:'check'};
 return str+(rnd<.08?.3:0)>=.3+.4*need/(ch+need)?{t:'call'}:{t:'fold'};
}
function pkCtl(){
 if(S.ph=='show')return `<button class="b" onclick="act({t:'next'})">${S.hand>=S.rounds||S.chips.filter(c=>c>0).length<2?'Endergebnis':'Nächste Hand'}</button>`;
 let i=S.t,need=S.cb-S.bet[i],ch=S.chips[i],B=(t,l,x,n)=>`<button class="b" ${x||''} onclick="act({t:'${t}'${n?',n:'+n:''}})">${l}</button>`;
 return B('fold','Fold','style="background:var(--mu)"')+(need>0?B('call','Call '+Math.min(need,ch)):B('check','Check'))+(ch>need+20?B('raise','Raise +20','',20):'')+(ch>need+100?B('raise','+100','',100):'')+(ch>need?B('raise','All-in','',ch-need):'');
}
const mcH=c=>`<i class="mc${c.s>1?' r':''}">${c.r}${SU[c.s]}</i>`;
function pkSeat(i,pos,me_){
 let p=S.P[i],show=(S.ph=='show'||S.ph=='end')&&!S.fold[i],cards=me_?'':(show?'<div class="mcs">'+p.h.map(mcH).join('')+'</div>':(p.h.length?'<div class="fan"><i></i><i></i></div>':''));
 return `<div class="seat ${pos}${i==S.t&&S.ph=='bet'?' on':''}${S.fold[i]?' done':''}" data-i="${i}"><div class="ib"><div class="av">${AVs(p.v,i)}<span class="ct">${S.chips[i]}</span></div><div class="np">${p.n}${i==S.dealer?' · D':''}</div><div class="pk">${S.fold[i]?(S.el[i]?'raus':'Fold'):S.bet[i]?'Einsatz '+S.bet[i]:''}</div></div>${cards}</div>`;
}
function pkTable(){
 let bd=S.board.map(c=>cardH(c,-1,true,false,false,'width:46px;height:66px')).join('')+Array.from({length:5-S.board.length},()=>'<div class="c" style="width:46px;height:66px;opacity:.25"></div>').join('');
 return `<div class="mid"><div class="piles">${bd}</div><div class="badge">Pot ${S.pot+S.bet.reduce((a,b)=>a+b,0)} · ${['Preflop','Flop','Turn','River'][Math.min(S.stage,3)]} · Hand ${S.hand}/${S.rounds}</div></div>`;
}
const pkLab=i=>'Chips '+S.chips[i]+' · '+(S.los.includes(i)?'Verloren':S.psh.includes(i)?'Unentschieden':'Gewonnen');
