"use strict";
/* ---------- Doppelkopf ---------- */
const DKP={A:11,'10':10,K:4,D:3,B:2,'9':0},DKO=['A','10','K','9'];
const d48=()=>{let d=[];for(let k=0;k<2;k++)for(let s=0;s<4;s++)for(let r of ['9','10','B','D','K','A'])d.push({s,r});return d};
const dkT=c=>c.r=='D'||c.r=='B'||c.s==3||(c.s==2&&c.r=='10');
const dkS=c=>c.s==2&&c.r=='10'?100:c.r=='D'?90-c.s:c.r=='B'?80-c.s:c.s==3?70-DKO.indexOf(c.r):4-DKO.indexOf(c.r);
const dkC=c=>dkT(c)?'T':c.s;
const dkLegal=(h,tr)=>{if(!tr.length)return h;let l=dkC(tr[0].c),m=h.filter(c=>dkC(c)==l);return m.length?m:h};
function dkWin(tr){let b=tr[0];for(let k=1;k<tr.length;k++){let x=tr[k].c,y=b.c,xt=dkT(x),yt=dkT(y);if(xt&&!yt)b=tr[k];else if(xt&&yt){if(dkS(x)>dkS(y))b=tr[k]}else if(!xt&&!yt&&x.s==y.s&&dkS(x)>dkS(y))b=tr[k]}return b.w}
function dkApply(a){
 let p=S.P[S.t];if(a.t!='play')return;
 if(S.tr.length==4)S.tr=[];
 let c=p.h[a.i];if(!c||!dkLegal(p.h,S.tr).includes(c))return;
 p.h.splice(a.i,1);S.tr.push({w:S.t,c});if(c.s==0&&c.r=='D')S.rv[S.t]=true;
 if(S.tr.length<4){S.t=(S.t+1)%4;S.mv++;return}
 let w=dkWin(S.tr),pt=S.tr.reduce((x,y)=>x+DKP[y.c.r],0),tw=S.re[w]?'R':'K';
 if(S.re[w])S.rp+=pt;
 S.tr.forEach(x=>{if(x.c.s==3&&x.c.r=='A'&&(S.re[x.w]?'R':'K')!=tw)S.fx[tw]++});
 if(pt>=40)S.dkp[tw]++;
 S.nt++;S.t=w;S.msg=S.P[w].n+' sticht ('+pt+' Augen).';S.mv++;
 if(S.nt==12)dkEnd();
}
function dkEnd(){
 let reP=S.rp,kP=240-reP,reWin=reP>=121,g=1+(reWin?0:1),lp=reWin?kP:reP;
 if(lp<90)g++;if(lp<60)g++;if(lp<30)g++;if(lp==0)g++;
 let V=(reWin?g:-g)+(S.fx.R-S.fx.K)+(S.dkp.R-S.dkp.K),solo=S.re.filter(Boolean).length==1;
 S.sc=S.re.map(r=>r?(solo?3*V:V):-V);
 let o=S.P.map((_,i)=>i).sort((a,b)=>S.sc[b]-S.sc[a]);
 S.out=o.filter(i=>S.sc[i]>0);S.psh=o.filter(i=>S.sc[i]==0);S.los=o.filter(i=>S.sc[i]<0);S.win=o[0];
 S.res='Re '+reP+' : Kontra '+kP+' Augen. '+(reWin?'Re':'Kontra')+' gewinnt'+(solo?' (Solo)':'')+', Spielwert '+Math.abs(V)+'.';S.msg=S.res;S.mv++;
}
const dkLab=i=>(S.re[i]?'Re':'Kontra')+' · '+(S.sc[i]>0?'+':'')+S.sc[i]+' Punkte';
function dkBot(p){
 let h=p.h,tr=S.tr.length==4?[]:S.tr,lg=[...dkLegal(h,tr)],me_=S.t,my=S.re[me_]?'R':'K';
 const pl=c=>({t:'play',i:h.indexOf(c)}),known=i=>S.rv[i]?'R':(S.rv.filter(Boolean).length>=S.re.filter(Boolean).length?'K':null);
 if(!tr.length){
  if(my=='R'){let t=lg.filter(dkT).sort((a,b)=>dkS(b)-dkS(a));if(t.length&&Math.random()<.6)return pl(t[0])}
  let nt=lg.filter(c=>!dkT(c)&&c.r=='A');if(nt.length)return pl(nt[0]);
  return pl(lg.sort((a,b)=>dkS(a)-dkS(b))[0]);
 }
 let w=dkWin(tr),mate=known(w)==my,beats=lg.filter(c=>dkWin([...tr,{w:me_,c}])==me_);
 if(mate)return pl(lg.sort((a,b)=>DKP[b.r]-DKP[a.r])[0]);
 if(beats.length)return pl(beats.sort((a,b)=>dkS(a)-dkS(b))[0]);
 return pl(lg.sort((a,b)=>DKP[a.r]-DKP[b.r]||dkS(a)-dkS(b))[0]);
}
function dkTable(){
 let i=S.P.findIndex((p,k)=>p.v==me&&(k==S.t||S.P.filter(q=>q.v==me).length==1)),m=S.tr.map(x=>`<div class="tc${S.tr.length==4&&dkWin(S.tr)==x.w?' wn':''}"><small>${S.P[x.w].n}</small>${cardH(x.c,-1,true,true)}</div>`).join('');
 return `<div class="mid"><div class="piles">${m}</div><div class="badge">Stich ${Math.min(S.nt+1,12)}/12${i>=0?' · Du: '+(S.re[i]?'Re (Alte)':'Kontra'):''}</div></div>`;
}
/* ---------- Rommé ---------- */
const RR=['A','2','3','4','5','6','7','8','9','10','B','D','K'],rn=c=>RR.indexOf(c.r)+1,rp=c=>c.r=='A'?11:['10','B','D','K'].includes(c.r)?10:+c.r;
function isMeld(cs){
 let n=cs.length;if(n<3)return false;
 if(cs.every(c=>c.r==cs[0].r))return n<=4&&new Set(cs.map(c=>c.s)).size==n;
 if(!cs.every(c=>c.s==cs[0].s))return false;
 let r=cs.map(rn).sort((a,b)=>a-b);const run=a=>a.every((x,i)=>i==0||x==a[i-1]+1);
 return run(r)||(r[0]==1&&run([...r.slice(1),14]));
}
function mShow(cs){let a=[...cs];if(a.every(c=>c.r==a[0].r))return a;a.sort((x,y)=>rn(x)-rn(y));if(a[0].r=='A'&&a.some(c=>c.r=='K')&&!a.some(c=>c.r=='2'))a.push(a.shift());return a}
function romEnd(w){
 let pen=S.P.map(p=>p.h.reduce((x,c)=>x+rp(c),0));S.pen=pen;
 if(w<0)w=pen.indexOf(Math.min(...pen));
 S.out=[w];S.los=S.P.map((_,i)=>i).filter(i=>i!=w).sort((a,b)=>pen[a]-pen[b]);S.win=w;
 S.res=S.P[w].n+' ist fertig.';S.msg=S.res;S.mv++;
}
const romLab=i=>i==S.win?'Gewonnen · '+S.pen[i]+' Minuspunkte':'Minuspunkte '+S.pen[i];
function romApply(a){
 let p=S.P[S.t],n=S.P.length;
 const next=()=>{S.turns++;if(S.turns>=n*50){romEnd(-1);return}S.t=(S.t+1)%n;S.ph='draw';S.ps=0;S.mv++};
 if(S.ph=='draw'){
  if(a.t=='draw'){if(!S.d.length){let t=S.pile.pop();S.d=sh(S.pile);S.pile=[t]}p.h.push(S.d.pop());S.ph='play';S.msg=p.n+' zieht vom Stapel.';S.mv++}
  else if(a.t=='take'&&S.pile.length){let c=S.pile.pop();p.h.push(c);S.ph='play';S.msg=p.n+' nimmt '+nm(c)+' auf.';S.mv++}
  return;
 }
 if(a.t=='meld'){
  let ix=[...new Set(a.i)].filter(i=>p.h[i]),cs=ix.map(i=>p.h[i]);if(!isMeld(cs))return;
  p.h=p.h.filter((_,i)=>!ix.includes(i));S.melds.push({o:S.t,cs,pend:!S.op[S.t]});
  if(!S.op[S.t]){S.ps+=cs.reduce((x,c)=>x+rp(c),0);if(S.ps>=40){S.op[S.t]=true;S.melds.forEach(m=>m.pend=false)}}
  S.msg=p.n+' legt aus: '+mShow(cs).map(nm).join(' ');S.mv++;if(!p.h.length)romEnd(S.t);return;
 }
 if(a.t=='lay'&&S.op[S.t]){
  let c=p.h[a.i],m=S.melds[a.m];if(!c||!m)return;let t=[...m.cs,c];if(!isMeld(t))return;
  m.cs=t;p.h.splice(a.i,1);S.msg=p.n+' legt '+nm(c)+' an.';S.mv++;if(!p.h.length)romEnd(S.t);return;
 }
 if(a.t=='undo'){S.melds.filter(m=>m.pend&&m.o==S.t).forEach(m=>p.h.push(...m.cs));S.melds=S.melds.filter(m=>!(m.pend&&m.o==S.t));S.ps=0;S.mv++;return}
 if(a.t=='disc'){
  if(!S.op[S.t]&&S.ps>0)return;let c=p.h[a.i];if(!c)return;
  p.h.splice(a.i,1);S.pile.push(c);S.msg=p.n+' wirft '+nm(c)+' ab.';
  if(!p.h.length){romEnd(S.t);return}next();
 }
}
function bestMeld(h){
 let best=null;const rec=(st,ch)=>{if(ch.length>=3&&isMeld(ch.map(i=>h[i]))){let pts=ch.reduce((x,i)=>x+rp(h[i]),0);if(!best||pts>best.pts)best={ix:[...ch],pts}}if(ch.length>=7)return;for(let i=st;i<h.length;i++){ch.push(i);rec(i+1,ch);ch.pop()}};
 rec(0,[]);return best;
}
function romBot(p){
 let h=p.h;
 if(S.ph=='draw'){let top=S.pile[S.pile.length-1];if(top){let b=bestMeld([...h,top]);if(b&&b.ix.includes(h.length))return {t:'take'}}return {t:'draw'}}
 let op=S.op[S.t],b=bestMeld(h);
 if(b){
  if(op)return {t:'meld',i:b.ix};
  let rest=[...h],tot=S.ps,bb=b;while(bb){tot+=bb.pts;rest=rest.filter((_,i)=>!bb.ix.includes(i));bb=bestMeld(rest)}
  if(tot>=40)return {t:'meld',i:b.ix};
 }
 if(!op&&S.ps>0)return {t:'undo'};
 if(op)for(let i=0;i<h.length;i++)for(let m=0;m<S.melds.length;m++)if(isMeld([...S.melds[m].cs,h[i]]))return {t:'lay',i,m};
 let sc=h.map((c,i)=>rp(c)-8*(h.some((d,j)=>j!=i&&(d.r==c.r||(d.s==c.s&&Math.abs(rn(d)-rn(c))<=1)))?1:0));
 return {t:'disc',i:sc.indexOf(Math.max(...sc))};
}
function romCtl(){
 let op=S.op[S.t];
 if(S.ph=='draw')return `<button class="b" onclick="act({t:'draw'})">Vom Stapel ziehen</button><button class="b" style="background:var(--mu)" onclick="act({t:'take'})">Ablage aufnehmen</button>`;
 return `<span class="mu">${op?'Eröffnet':'Eröffnung: '+S.ps+'/40 Punkte'}</span><br><button class="b" ${sel.length>=3?'':'disabled'} onclick="act({t:'meld',i:sel})">Auslegen</button><button class="b" ${sel.length==1&&(op||S.ps==0)?'':'disabled'} onclick="act({t:'disc',i:sel[0]})">Abwerfen</button>`+(S.ps>0&&!op?`<button class="b" style="background:var(--mu)" onclick="act({t:'undo'})">Zurücknehmen</button>`:'')+(op?'<br><span class="mu">Eine Karte wählen und auf eine ausgelegte Reihe tippen, um anzulegen.</span>':'');
}
function layOn(m){if(S.P[S.t].v==me&&sel.length==1&&S.ph=='play')act({t:'lay',i:sel[0],m})}
function romTable(cd){
 let top=S.pile[S.pile.length-1],tm=cd&&S.ph=='draw';
 let ml=S.melds.map((m,i)=>`<button class="mrow" onclick="layOn(${i})"><b>${S.P[m.o].n}${m.pend?' (offen)':''}:</b> ${mShow(m.cs).map(mcH).join('')}</button>`).join('');
 return `<div class="mid"><div class="piles"><button class="c big back" ${tm?'':'disabled'} onclick="act({t:'draw'})" aria-label="Karte ziehen">${S.d.length}</button><div class="dis" ${tm?'onclick="act({t:\'take\'})"':''}>${top?cardH(top,-1,true,true):''}</div></div><div class="melds">${ml}</div></div>`;
}
let sg=null,pcode=null,gt=0,hosted={};
const gen5=()=>{const A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';return Array.from({length:5},()=>A[Math.random()*A.length|0]).join('')};
async function roomSig(code){let r=await claude.use('room');if(!r)throw 0;let g=await r.join('kt-'+code.toLowerCase());
 return {pub:o=>g.emit('sig',o),on:f=>g.on('sig',m=>{if(!m.isMe)f(m.data)}),close:()=>g.leave()}}
function ntfySig(code){return new Promise((res,rej)=>{
 let u='https://ntfy.sh/kartentisch-'+code.toLowerCase(),hs=[],es=new EventSource(u+'/sse'),to=setTimeout(()=>{es.close();rej(new Error('timeout'))},6000);
 es.onopen=()=>{clearTimeout(to);res({pub:o=>fetch(u,{method:'POST',body:JSON.stringify(o)}),on:f=>hs.push(f),close:()=>es.close()})};
 es.onmessage=ev=>{try{let m=JSON.parse(ev.data);if(m.event=='message'){let d=JSON.parse(m.message);hs.forEach(f=>f(d))}}catch(x){}};
 es.onerror=()=>{};
})}
async function sigOpen(code){
 if(window.claude&&claude.use){try{return await roomSig(code)}catch(e){}}
 return ntfySig(code);
}
async function hostStart(){
 const put=(c,t)=>{let a=$('#pc'),b=$('#pst');if(a)a.textContent=c;if(b)b.textContent=t},ok_='Gib diesen Code deinen Freunden. Sie tippen ihn unter „Party beitreten“ ein.';
 if(sg&&pcode){put(pcode,ok_);return}
 try{
  pcode=gen5();put('·····','Verbinde mit der Vermittlung …');
  sg=await sigOpen(pcode);
  sg.on(async m=>{
   if(!m||m.to!=='h'||m.k!=='offer'||typeof m.sdp!='string'||m.sdp.length>8000||typeof m.from!='string'||hosted[m.from])return;
   hosted[m.from]=1;
   let x={pc:mk(),n:'Gast '+(peers.length+1),id:'g'+(++gid),open:false};peers.push(x);
   x.pc.ondatachannel=e=>{x.dc=e.channel;hookDc(x)};
   try{await x.pc.setRemoteDescription({type:'offer',sdp:m.sdp});await x.pc.setLocalDescription(await x.pc.createAnswer());await gather(x.pc);sg&&sg.pub({k:'ans',to:m.from,sdp:x.pc.localDescription.sdp})}catch(e){peers=peers.filter(p=>p!==x)}
  });
  put(pcode,ok_);
 }catch(e){pcode=null;sg=null;put('–','Die Vermittlung ist gerade nicht erreichbar. Bitte später noch einmal versuchen.')}
}
function gdc(ch){dc=ch;
 ch.onopen=()=>{if(sg){sg.close();sg=null}glob(['Host'])};
 ch.onclose=()=>{S=null;$('#app').innerHTML='<h2>Verbindung getrennt</h2><button class="b" onclick="menu()">Zum Menü</button>'};
 ch.onmessage=e=>{let m=JSON.parse(e.data);if(m.id)me=m.id;else if(m.lb){S=null;glob(m.lb)}else if(m.st){S=m.st;sel=[];render()}}}
async function joinGo(){
 let c=($('#jc').value||'').toUpperCase().replace(/[^A-Z0-9]/g,''),st=$('#st');
 if(c.length!=5){st.textContent='Bitte den 5-stelligen Code eingeben.';return}
 st.textContent='Suche Party …';me='g';
 try{
  sg=await sigOpen(c);pc=mk();gdc(pc.createDataChannel('g'));
  const from=Math.random().toString(36).slice(2,8);let got=false;
  sg.on(async m=>{if(!m||m.to!==from||m.k!=='ans'||got||typeof m.sdp!='string'||m.sdp.length>8000)return;got=true;st.textContent='Verbinde …';try{await pc.setRemoteDescription({type:'answer',sdp:m.sdp})}catch(e){st.textContent='Verbindung fehlgeschlagen.'}});
  await pc.setLocalDescription(await pc.createOffer());await gather(pc);
  const send=()=>{if(!got&&sg)sg.pub({k:'offer',to:'h',from,sdp:pc.localDescription.sdp})};
  send();let tries=0;clearInterval(gt);
  gt=setInterval(()=>{if(got||!sg||++tries>2){clearInterval(gt);if(!got&&sg)st.textContent='Keine Party mit diesem Code gefunden.';return}send()},4000);
 }catch(e){st.textContent='Die Vermittlung ist gerade nicht erreichbar.'}
}
const mk=()=>new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
const gather=p=>new Promise(r=>{if(p.iceGatheringState=='complete')return r();p.onicegatheringstatechange=()=>p.iceGatheringState=='complete'&&r();setTimeout(r,4000)});
const names=()=>['Host',...peers.filter(x=>x.open).map(x=>x.n)];
function ros(){let r=$('#ros');if(r)r.innerHTML=names().map((n,i)=>`<span class="pl"><span class="av s">${AVs('h',i)}</span><b>${n}</b></span>`).join('')}
function partyUI(){
 me='h';isParty=true;split=false;S=null;sel=[];
 $('#app').innerHTML=`<h2>Party</h2>${bk}
 <div class="box"><b>Wer ist dabei?</b><div id="ros" class="pls"></div></div>
 <div class="box"><b>Dein Party-Code</b><div class="code" id="pc" aria-live="polite">·····</div><p class="mu" id="pst">Verbinde mit der Vermittlung …</p></div>
 
 <div class="box"><b>Nächstes Spiel</b>${gsel()}${rbH()}<label><b>Bots dazu</b>${nsel('bn',0,7)}</label><button class="b" onclick="startParty()">Spiel starten</button><p class="mu" id="er" role="alert">Du als Host wählst das Spiel, jeder spielt am eigenen Gerät.</p></div>`;
 ros();send({lb:names()});hostStart();
}
function hookDc(x,st){
 st=st||(()=>{});
 x.dc.onopen=()=>{x.open=true;x.dc.send(JSON.stringify({id:x.id}));st('✓ verbunden');ros();send({lb:names()})};
 x.dc.onclose=()=>{x.open=false;st('getrennt');ros();if(S)S.P.forEach(p=>{if(p.v==x.id){p.v='b';p.n+=' (Bot)'}});if(S){bc();render()}else send({lb:names()})};
 x.dc.onmessage=e=>{let m=JSON.parse(e.data);if(m.a&&S&&S.win==null&&S.P[S.t].v==x.id&&m.a.seat==S.t){apply(m.a);bc();render()}};
}
function startParty(){
 let hu=peers.filter(x=>x.open),bn=+$('#bn').value,n=1+hu.length+bn;
 cfg.g=rg();cfg.rounds=(cfg.g=='bj'||cfg.g=='poker')&&$('#rn')?+$('#rn').value:1;let [lo,hi]=LIM[cfg.g];
 if(n<lo||n>hi){$('#er').textContent=GN[cfg.g]+' braucht '+lo+' bis '+hi+' Spieler (Host, Gäste, Bots). Jetzt: '+n+'.';return}
 newGame(cfg.g,[{v:'h',n:'Host'},...hu.map(x=>({v:x.id,n:x.n})),...Array.from({length:bn},(_,i)=>({v:'b',n:'Bot '+(i+1)}))]);
 bc();render();
}
function joinUI(){
 me='g';
 $('#app').innerHTML=`<h2>Party beitreten</h2>${bk}
 <div class="box"><label for="jc"><b>Party-Code vom Host</b></label>
 <input id="jc" class="codein" maxlength="5" placeholder="ABCDE" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="Party-Code">
 <button class="b" onclick="joinGo()">Beitreten</button><p class="mu" id="st" role="status"></p></div>
 `;
 let i=$('#jc');i.oninput=()=>{i.value=i.value.toUpperCase().replace(/[^A-Z0-9]/g,'')};i.onkeydown=e=>{if(e.key=='Enter')joinGo()};
}
function glob(n){$('#app').innerHTML=`<h2>Party</h2><p>✓ Verbunden. Der Host wählt das nächste Spiel …</p><div class="pls">${n.map((x,i)=>`<span class="pl"><span class="av s">${AVs('h',i)}</span><b>${x}</b></span>`).join('')}</div>${bk}`}
menu();
