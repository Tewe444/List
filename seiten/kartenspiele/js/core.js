"use strict";
let S=null,me='h',mv=-1,sel=[],P2P=false,pc=null,dc=null,cfg={g:'mm'};
const $=s=>document.querySelector(s);
const SU=['♣','♠','♥','♦'],RK=['7','8','9','10','B','D','K','A'],UR=['0','1','2','3','4','5','6','7','8','9','⊘','⇄','+2','W','+4'];
const UC=['#d9433a','#d8a912','#2f9a5a','#2f6fc4','#333'],UN=['Rot','Gelb','Grün','Blau'];
const GN={mm:'Mau Mau',uno:'Uno',bl:'Lüge – „Das stinkt!“',skat:'Skat',bj:'Blackjack',bj1:'Blackjack Duell (1 gegen 1)',poker:'Poker (Texas Hold’em)',rom:'Rommé',dk:'Doppelkopf'};
const sh=a=>{for(let i=a.length-1;i>0;i--){let j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const CRAFT=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 297"><defs><symbol id="sc" viewBox="0 0 20 20"><circle cx="3.5" cy="5" r="2.4" fill="none" stroke="#000" stroke-width="1.3"/><circle cx="3.5" cy="15" r="2.4" fill="none" stroke="#000" stroke-width="1.3"/><path d="M5.3 6.4 18.5 13.6M5.3 13.6 18.5 6.4" stroke="#000" stroke-width="1.5" stroke-linecap="round"/></symbol></defs><rect width="210" height="297" fill="#fff"/><rect x="10" y="12" width="190" height="95" fill="#dce8f4" stroke="#000" stroke-width=".6"/><line x1="105" y1="107" x2="105" y2="59" stroke="#fff" stroke-width="2.8600000000000003"/><line x1="105" y1="107" x2="105" y2="59" stroke="#000" stroke-width="1.1"/><rect x="10" y="117" width="190" height="95" fill="#dce8f4" stroke="#000" stroke-width=".6"/><line x1="105" y1="117" x2="105" y2="165" stroke="#fff" stroke-width="2.8600000000000003"/><line x1="105" y1="117" x2="105" y2="165" stroke="#000" stroke-width="1.1"/><g transform="translate(105 88) rotate(-90)" opacity=".38"><use href="#sc" x="-17" y="-17" width="34" height="34"/></g><g transform="translate(10.00 224)"><rect width="44" height="64" rx="3" fill="#fff" stroke="#999" stroke-width=".6"/><circle cx="6" cy="6" r="1.6" fill="#000"/><rect x="7" y="20" width="30" height="26" fill="#dce8f4" stroke="#000" stroke-width=".7" stroke-dasharray="2 1.4"/><g transform="translate(14 20) rotate(0)"><circle r="3.8" fill="#fff" stroke="#000" stroke-width=".4"/><use href="#sc" x="-3.25" y="-3.25" width="6.5" height="6.5"/></g><g transform="translate(30 46) rotate(180)"><circle r="3.8" fill="#fff" stroke="#000" stroke-width=".4"/><use href="#sc" x="-3.25" y="-3.25" width="6.5" height="6.5"/></g></g><g transform="translate(58.67 224)"><rect width="44" height="64" rx="3" fill="#fff" stroke="#999" stroke-width=".6"/><circle cx="6" cy="6" r="1.6" fill="#000"/><circle cx="11" cy="6" r="1.6" fill="#000"/><rect x="7" y="14" width="30" height="16" fill="#dce8f4" stroke="#000" stroke-width=".5"/><line x1="22.0" y1="30" x2="22.0" y2="20.08" stroke="#fff" stroke-width="1.8199999999999998"/><line x1="22.0" y1="30" x2="22.0" y2="20.08" stroke="#000" stroke-width="0.7"/><g transform="translate(22 26) rotate(-90)"><circle r="3.8" fill="#fff" stroke="#000" stroke-width=".4"/><use href="#sc" x="-3.25" y="-3.25" width="6.5" height="6.5"/></g><rect x="7" y="40" width="30" height="16" fill="#dce8f4" stroke="#000" stroke-width=".5"/><line x1="22.0" y1="40" x2="22.0" y2="49.92" stroke="#fff" stroke-width="1.8199999999999998"/><line x1="22.0" y1="40" x2="22.0" y2="49.92" stroke="#000" stroke-width="0.7"/><g transform="translate(22 42) rotate(90)"><circle r="3.8" fill="#fff" stroke="#000" stroke-width=".4"/><use href="#sc" x="-3.25" y="-3.25" width="6.5" height="6.5"/></g></g><g transform="translate(107.34 224)"><rect width="44" height="64" rx="3" fill="#fff" stroke="#999" stroke-width=".6"/><circle cx="6" cy="6" r="1.6" fill="#000"/><circle cx="11" cy="6" r="1.6" fill="#000"/><circle cx="16" cy="6" r="1.6" fill="#000"/><rect x="7" y="11" width="30" height="16" fill="#dce8f4" stroke="#000" stroke-width=".5"/><line x1="22.0" y1="27" x2="22.0" y2="17.08" stroke="#fff" stroke-width="1.8199999999999998"/><line x1="22.0" y1="27" x2="22.0" y2="17.08" stroke="#000" stroke-width="0.7"/><rect x="7" y="44" width="30" height="16" fill="#dce8f4" stroke="#000" stroke-width=".5"/><line x1="22.0" y1="44" x2="22.0" y2="53.92" stroke="#fff" stroke-width="1.8199999999999998"/><line x1="22.0" y1="44" x2="22.0" y2="53.92" stroke="#000" stroke-width="0.7"/><path d="M22 29v11M18.5 36.500 22 40.500l3.500-4" fill="none" stroke="#000" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(156.01 224)"><rect width="44" height="64" rx="3" fill="#fff" stroke="#999" stroke-width=".6"/><circle cx="6" cy="6" r="1.6" fill="#000"/><circle cx="11" cy="6" r="1.6" fill="#000"/><circle cx="16" cy="6" r="1.6" fill="#000"/><circle cx="21" cy="6" r="1.6" fill="#000"/><polygon points="12,24 32,34 32,54 12,44" fill="#bcd2e8" stroke="#000" stroke-width=".6"/><polygon points="5,30 39,30 39,52 5,52" fill="#dce8f4" stroke="#000" stroke-width=".6" opacity=".95"/><path d="M29 12l4 4 8-9" fill="none" stroke="#000" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;
const ANBIETER='[Name und Anschrift des Betreibers hier eintragen]';
const GD={mm:'Farbe oder Zahl bedienen. Die 7 lässt den Nächsten 2 Karten ziehen, die 8 setzt aus, der Bube wünscht eine Farbe.',uno:'Farbe oder Zeichen bedienen. Aussetzen, Richtungswechsel, +2 und Joker mischen mit.',rom:'Reihen und Sätze auslegen, Karten anlegen, als Erster alle loswerden. Zwei Kartensätze, ohne Joker.',dk:'Zu viert: Re gegen Kontra, 12 Stiche, Dullen, Damen und Buben als Trumpf. Ohne Ansagen und Soli.',poker:'Texas Hold’em mit Chips: Fold, Check, Call, Raise. Wer am Ende die meisten Chips hat, gewinnt.',bj1:'Eins gegen eins, je 3 Leben. A hat zwei Karten, B eine. A entscheidet zuerst, dann muss B A überbieten, ohne über 21 zu kommen. Wer verliert, verliert ein Leben.',bj:'Gegen die Bank: Karte oder Halten, möglichst nah an 21, ohne drüber zu gehen.',skat:'Zu dritt: Reizen, Skat drücken, Spiel ansagen und 10 Stiche. Mit Buben, Grand und Null.',bl:'Karten verdeckt ablegen und den gefragten Rang ansagen. Wer Schwindel wittert, ruft „Das stinkt!“.'};
const TXT=`<h3>§ 1 Geltungsbereich und Anbieter</h3>
<p>(1) Diese Allgemeinen Geschäftsbedingungen (AGB) gelten für die Nutzung der Webseite „Kartentisch“. Mit deiner Zustimmung werden sie Teil der Nutzung.</p>
<p>(2) Anbieter: ${ANBIETER}. Abweichende Bedingungen von Nutzern gelten nicht.</p>
<h3>§ 2 Leistungsbeschreibung</h3>
<p>(1) Kartentisch bietet kostenlose Kartenspiele im Browser an (Mau Mau, ein Uno-ähnliches Spiel, Lüge („Das stinkt!“), Skat, Blackjack und Poker), lokal an einem Gerät oder online zwischen mehreren Geräten (Party), auch mit Computer-Gegnern (Bots).</p>
<p>(2) Es gibt keine Registrierung, keine Einsätze und keine Gewinne. Glücksspiel um Geld ist ausgeschlossen.</p>
<p>(3) Ein Anspruch auf ständige Verfügbarkeit oder auf bestimmte Spiele besteht nicht.</p>
<h3>§ 3 Regeln für die Nutzung</h3>
<p>(1) Bitte spiele fair. Unzulässig sind Manipulationen der Seite oder des Spielablaufs, automatisierte Zugriffe und jede Nutzung, die andere belästigt oder schädigt.</p>
<p>(2) Online-Codes gibst du nur an Personen weiter, mit denen du spielen möchtest.</p>
<h3>§ 4 Lokale Spiele</h3>
<p>Lokale Spiele laufen vollständig in deinem Browser. Es werden dabei keine Spieldaten gesendet oder gespeichert. Beim Neuladen der Seite ist der Spielstand weg.</p>
<h3>§ 5 Online-Spiele (P2P)</h3>
<p>(1) Party-Spiele verbinden die Geräte direkt miteinander (Peer-to-Peer). Alle Teilnehmer der Party sehen sich gegenseitig. Die Spielzüge laufen nicht über einen Server des Anbieters.</p>
<p>(2) Die ausgetauschten Verbindungscodes enthalten technische Verbindungsdaten, darunter deine IP-Adresse. Dein Mitspieler kann sie einsehen.</p>
<p>(3) Zum Aufbau der Verbindung wird ein öffentlicher STUN-Server von Google (stun.l.google.com) kontaktiert. Dabei wird deine IP-Adresse an Google übermittelt, möglicherweise in die USA. Für den Party-Code wird außerdem ein öffentlicher Vermittlungsdienst (ntfy.sh) bzw. die Echtzeitfunktion der Plattform genutzt, über die kurz Verbindungsdaten samt IP-Adresse laufen. Das geschieht erst, wenn du P2P erlaubst und „Party hosten“ oder „Party beitreten“ wählst.</p>
<p>(4) Das Gerät des Hosts verwaltet das Spiel. Eine Garantie gegen Manipulation durch Mitspieler gibt es nicht.</p>
<p>(5) Lehnst du P2P ab, kannst du weiterhin lokal spielen.</p>
<h3>§ 6 Datenschutz</h3>
<p>(1) Kartentisch setzt keine Cookies, nutzt keine Analyse- oder Werbedienste, speichert nichts in deinem Browser und betreibt keinen eigenen Server für Spieldaten. Deine Zustimmung gilt nur bis zum Neuladen oder Schließen der Seite.</p>
<p>(2) Für die P2P-Verbindung ist die Rechtsgrundlage deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Du kannst sie jederzeit mit Wirkung für die Zukunft widerrufen, indem du die Seite schließt oder neu lädst.</p>
<p>(3) Beim Aufruf der Seite können beim Hosting-Anbieter technische Zugriffsdaten anfallen, auf die der Anbieter keinen Einfluss hat.</p>
<p>(4) Dir stehen die Rechte auf Auskunft, Berichtigung, Löschung, Einschränkung und Widerspruch zu. Du kannst dich bei einer Datenschutz-Aufsichtsbehörde beschweren.</p>
<h3>§ 7 Jugendschutz</h3>
<p>Die Spiele enthalten keine Gewalt und kein Glücksspiel. Wer unter 16 Jahre alt ist, braucht für die P2P-Einwilligung die Zustimmung der Eltern oder Sorgeberechtigten.</p>
<h3>§ 8 Haftung</h3>
<p>(1) Der Anbieter haftet unbeschränkt bei Vorsatz, grober Fahrlässigkeit und bei Verletzung von Leben, Körper oder Gesundheit sowie nach dem Produkthaftungsgesetz.</p>
<p>(2) Bei einfacher Fahrlässigkeit haftet er nur bei Verletzung wesentlicher Vertragspflichten und begrenzt auf den vorhersehbaren, typischen Schaden.</p>
<p>(3) Für Verbindungsabbrüche, Spielfehler und Datenverlust haftet der Anbieter im Rahmen von (1) und (2) nicht.</p>
<h3>§ 9 Änderungen</h3>
<p>Wir können diese AGB anpassen. Bei wesentlichen Änderungen fragen wir vor dem nächsten Spiel erneut nach deiner Zustimmung. Stand: 25. November 2026.</p>
<h3>§ 10 Schlussbestimmungen</h3>
<p>(1) Es gilt deutsches Recht unter Ausschluss des UN-Kaufrechts. Zwingende Verbraucherschutzvorschriften deines Aufenthaltsstaats bleiben unberührt.</p>
<p>(2) Ist eine Klausel unwirksam, bleiben die übrigen wirksam.</p>
<p>(3) Zur Teilnahme an Verfahren vor einer Verbraucherschlichtungsstelle sind wir nicht verpflichtet und nicht bereit.</p>`;
function ask(nP,cb){
 if(!nP||P2P)return cb();
 const d=$('#dlg'),prev=document.activeElement;
 const close=()=>{d.hidden=true;d.innerHTML='';document.removeEventListener('keydown',esc);if(prev&&prev.focus)prev.focus()};
 const esc=e=>{if(e.key=='Escape')close()};
 d.innerHTML=`<div class="dl" role="dialog" aria-modal="true" aria-labelledby="dt">
 <h2 id="dt">Bevor du spielst</h2>
 <div class="sum"><b>Das Wichtigste in Kürze</b><ul>
 <li>Kostenlos, ohne Registrierung und ohne Echtgeld.</li>
 <li>Lokal spielen: Es wird nichts gesendet oder gespeichert.</li>
 <li>Party (P2P): Deine Mitspieler sehen deine IP-Adresse, und ein Google-STUN-Server sowie ein Vermittlungsdienst werden kontaktiert. Nur mit deiner Erlaubnis.</li>
 <li>Du kannst jederzeit widerrufen, indem du die Seite neu lädst.</li></ul></div>
 <div class="agb" tabindex="0" aria-label="Allgemeine Geschäftsbedingungen"><h2>Allgemeine Geschäftsbedingungen</h2>${TXT}</div>
 ${P2P?'':`<label><input type="checkbox" id="cp"> Ich erlaube P2P-Verbindungen für Party-Spiele${nP?' (nötig für diese Auswahl)':' (optional)'}.</label>`}
 <p class="mu" id="er" role="alert"></p>
 <div class="ac"><button class="b" id="no" style="background:var(--mu)">Ablehnen</button><button class="b" id="yes">Zustimmen und weiter</button></div></div>`;
 const agbBlock = d.querySelector('.agb');
 if (agbBlock) agbBlock.remove();
 d.hidden=false;document.addEventListener('keydown',esc);
 $('#no').onclick=close;
 $('#yes').onclick=()=>{
  let p=P2P||!!($('#cp')&&$('#cp').checked);
  if(nP&&!p){$('#er').textContent='Für Party-Spiele brauchen wir deine P2P-Erlaubnis.';return}
  P2P=p;close();cb();
 };
 d.querySelector('input').focus();
}
function d32(){let d=[];for(let s=0;s<4;s++)for(let r of RK)d.push({s,r});return d}
function dU(){let d=[];for(let c=0;c<4;c++){d.push({s:c,r:'0'});for(let i=0;i<2;i++)for(let r of UR.slice(1,13))d.push({s:c,r})}for(let i=0;i<4;i++){d.push({s:4,r:'W'});d.push({s:4,r:'+4'})}return d}
function newGame(g,devs){
 let d=sh(g=='uno'?dU():g=='bj'||g=='poker'?d52():g=='rom'?[...d52(),...d52()]:g=='dk'?d48():d32()),P=devs.map(x=>({n:x.n,v:x.v,h:[]}));
 let k=g=='bl'?Math.floor(32/P.length):g=='uno'?7:g=='skat'?10:g=='bj'?2:g=='rom'?13:g=='dk'?12:5;
 if(g=='bl'){
  // Die Karo 7 wird vor dem Austeilen reserviert, damit sie nie im Reststapel liegt.
  const sevenAt=d.findIndex(c=>c.s===3&&c.r==='7');
  const seven=d.splice(sevenAt,1)[0];
  const starter=Math.floor(Math.random()*P.length);
  P[starter].h.push(seven);
  P.forEach((p,i)=>{for(let j=0;j<k-(i===starter?1:0);j++)p.h.push(d.pop())});
 }else P.forEach(p=>{for(let i=0;i<k;i++)p.h.push(d.pop())});
 S={g,P,d,pile:[],t:0,dir:1,dr:0,col:null,msg:'Los geht’s!',win:null,pick:null,need:0,last:null,mv:0,id:Math.random(),out:[],los:[],dk:null};
 if(g=='skat'){S.sk=d.splice(0);S.ph='bid';S.bd={caller:1,resp:0,val:0,turn:'c',stage:1,say:0,holder:null};S.t=1;S.gm=null;S.dc=null;S.tr=[];S.tk=[[],[],[]];S.pts=[0,0,0];S.skd=[];S.all=[];S.hand=0;S.msg='Reizen: '+P[1].n+' sagt, '+P[0].n+' hört.'}
 else if(g=='bj'){S.rounds=cfg.rounds||1;S.rd=1;S.tot=P.map(()=>0);bjDeal()}
 else if(g=='poker'){S.rounds=cfg.rounds||1;S.chips=P.map(()=>1000);S.hand=0;S.dealer=-1;pkDeal()}
 else if(g=='rom'){S.melds=[];S.op=P.map(()=>false);S.ps=0;S.turns=0;S.ph='draw';S.t=0;S.pile.push(d.pop());S.msg='Karte ziehen oder Ablage aufnehmen.'}
 else if(g=='dk'){S.re=P.map(p=>p.h.some(c=>c.s==0&&c.r=='D'));S.rv=P.map(()=>false);S.tr=[];S.rp=0;S.fx={R:0,K:0};S.dkp={R:0,K:0};S.nt=0;S.ph='play';S.t=0;S.msg='Doppelkopf: '+P[0].n+' kommt raus.'}
 else if(g=='bj1'){S.lv=[3,3];S.rd=1;S.first=0;b1Deal()}
 else if(g=='bl'){
  // Lüge beginnt immer bei der Person mit der Karo 7.
  S.blStart=true;
  S.free=false;
  S.blStats=P.map(()=>({lies:0,truths:0,goodCalls:0,badCalls:0}));
  const starter=P.findIndex(p=>p.h.some(c=>c.s===3&&c.r==='7'));
  S.t=starter>=0?starter:0;
  S.msg=P[S.t].n+' hat die Karo 7 und muss damit beginnen.';
 }
 else if(g!='bl'){let c=d.pop();while(g=='uno'&&isNaN(c.r)){d.unshift(c);c=d.pop()}S.pile.push(c);if(g=='uno')S.col=c.s}
 srt();mv=-1;
}
const ord=c=>S.g=='dk'?(dkT(c)?-dkS(c):100*(c.s+1)-dkS(c)):S.g=='rom'?c.s*100+rn(c):S.g=='skat'?(c.r=='B'?c.s-10:c.s*100+SKR.indexOf(c.r)):S.g=='bl'?RK.indexOf(c.r)*10+c.s:c.s*100+(S.g=='uno'?UR:RK).indexOf(c.r);
function srt(){if(S.g=='bj'||S.g=='bj1'||S.g=='poker')return;S.P.forEach(p=>p.h.sort((a,b)=>ord(a)-ord(b)))}
const nm=c=>S.g=='uno'?(c.s<4?UN[c.s]+' ':'')+c.r:SU[c.s]+c.r;
const tp=()=>S.pile[S.pile.length-1];
function take(p,n){for(let i=0;i<n;i++){if(!S.d.length){let t=S.pile.pop();S.d=sh(S.pile);S.pile=[t]}if(S.d.length)p.h.push(S.d.pop())}}
function ok(c){if(S.g=='dk')return dkLegal(S.P[S.t].h,S.tr.length==4?[]:S.tr).includes(c);
 if(S.g=='skat')return S.ph=='play'&&legalC(S.P[S.t].h,S.tr.length==3?[]:S.tr).includes(c);
 let t=tp();
 if(S.g=='mm')return S.dr?c.r=='7':(c.r=='B'||c.s==(S.col??t.s)||c.r==t.r);
 if(S.dr)return c.r==S.dk;
 return c.s==4||c.s==S.col||c.r==t.r}
function apply(a){
 if(S.win!=null)return;
 if(S.g=='bj'){bjApply(a);return}
 if(S.g=='bj1'){b1Apply(a);return}
 if(S.g=='poker'){pkApply(a);return}
 if(S.g=='rom'){romApply(a);srt();return}
 if(S.g=='dk'){dkApply(a);srt();return}
 if(S.g=='skat'){skApply(a);srt();return}
 let n=S.P.length,p=S.P[S.t];
 const adv=(k=0)=>{let st=1+k;while(st>0){S.t=((S.t+S.dir)%n+n)%n;if(!S.out.includes(S.t))st--}S.mv++};
 const fin=w=>{if(!S.out.includes(w))S.out.push(w);let rem=S.P.map((_,i)=>i).filter(i=>!S.out.includes(i));if(rem.length<=(S.g=='bl'?2:1)){S.los=rem;S.win=S.out[0]}};
 const nx=()=>S.P[((S.t+S.dir)%n+n)%n];
 if(S.g=='bl'){
  if(a.t=='play'){
   // Eingaben strikt prüfen: pro Zug sind höchstens vier verschiedene Karten erlaubt.
   const raw=Array.isArray(a.i)?a.i:[a.i];
   if(!raw.length||raw.length>4)return;
   const ix=[...new Set(raw)];
   if(ix.length!==raw.length||ix.some(i=>!Number.isInteger(i)||i<0||i>=p.h.length))return;
   // Nur der Eröffnungszug ist fest: exakt die echte Karo 7.
   // Danach gibt es bewusst KEINE Prüfung auf den Kartenrang: Bluffen ist erlaubt.
   if(S.blStart&&(!ix.some(i=>p.h[i].s===3&&p.h[i].r==='7')||ix.some(i=>p.h[i].r!=='7')))return;

   // Wer nach einem unangefochtenen Zug keine Karten mehr hat, ist jetzt fertig.
   // Die Person davor bekommt aber zuerst die Gelegenheit, "Das stinkt!" zu rufen.
   let pv=S.last;
   if(pv&&!S.P[pv.w].h.length){
    fin(pv.w);
    S.last=null;
    if(S.win!=null){S.mv++;return}
   }

   // Der angesagte Rang bleibt für die ganze Runde gleich (S.need), bis jemand „Lüge!“ ruft.
   // Nach einer Aufdeckung darf die Startperson den Rang für die neue Runde frei ansagen.
   if(S.free&&!S.blStart){
    const rk=Number.isInteger(a.rk)&&a.rk>=0&&a.rk<8?a.rk:S.need;
    S.need=rk;
   }
   S.free=false;
   const rank=RK[S.need],cs=ix.map(i=>p.h[i]),handBefore=p.h.length,forced=!!S.blStart;
   const pileStart=S.pile.length;
   p.h=p.h.filter((_,i)=>!ix.includes(i));
   S.pile.push(...cs);
   S.last={w:S.t,cs:cs.map(c=>({...c})),r:rank,n:cs.length,pileStart,handBefore,forced};
   S.blStart=false;
   S.msg=p.n+' legt '+cs.length+' Karte'+(cs.length===1?'':'n')+' verdeckt als „'+rank+'“ ab.';
   adv();
  }else if(a.t=='call'&&S.last){
   const L=S.last,liar=S.P[L.w],caller=S.t,pileCount=S.pile.length;
   if(!S.blStats)S.blStats=S.P.map(()=>({lies:0,truths:0,goodCalls:0,badCalls:0}));
   const liarStats=S.blStats[L.w],callerStats=S.blStats[caller];

   // Die Wahrheit wird beim Aufdecken NEU anhand der tatsächlich im Stapel
   // liegenden Karten geprüft. So kann kein veraltetes/cached L.ok ein falsches
   // Ergebnis liefern. Die letzten L.n Karten gehören zum zuletzt angesagten Zug.
   const actualCards=S.pile.slice(-L.n);
   const claimRank=String(L.r);
   const isTruth=L.n>0
     && actualCards.length===L.n
     && actualCards.every(c=>String(c.r)===claimRank)
     && Array.isArray(L.cs)
     && L.cs.length===L.n
     && L.cs.every((c,i)=>String(c.r)===String(actualCards[i].r)&&Number(c.s)===Number(actualCards[i].s));

   S.rev={k:Math.random(),cs:actualCards.map(c=>({...c})),r:claimRank,ok:isTruth,caller,liar:L.w,n:pileCount,claimedCount:L.n};
   if(isTruth){
    liarStats.truths++;
    callerStats.badCalls++;
    p.h.push(...S.pile);
    S.msg=p.n+' lag falsch: Die Karten stimmen. '+p.n+' nimmt den Stapel ('+pileCount+' Karten).';
    if(!liar.h.length)fin(L.w);
   }else{
    liarStats.lies++;
    callerStats.goodCalls++;
    liar.h.push(...S.pile);
    S.msg=liar.n+' hat geschwindelt und nimmt den Stapel ('+pileCount+' Karten).';
   }
   S.pile=[];
   S.last=null;
   S.free=true;
   // Nach der Aufdeckung geht es hinter dem Ankläger weiter – nicht beim Ankläger.
   for(let step=1;step<=n;step++){
    const candidate=(caller+S.dir*step+n*2)%n;
    if(!S.out.includes(candidate)){S.t=candidate;break}
   }
   S.msg+=' '+S.P[S.t].n+' beginnt neu und darf einen beliebigen Rang ansagen.';
   S.mv++;
  }
 }else{
  if(a.t=='play'){
   let c=p.h[a.i];if(!c||S.pick||!ok(c))return;
   p.h.splice(a.i,1);S.pile.push(c);S.msg=p.n+' spielt '+nm(c)+'.';
   if(!p.h.length){
    fin(S.t);if(S.win!=null){S.mv++;return}
    S.msg+=' '+p.n+' ist fertig.';
    if(S.g=='mm'){S.col=c.r=='B'?(Math.random()*4|0):null;if(c.r=='7')S.dr+=2;adv(c.r=='8'?1:0)}
    else{if(c.s<4)S.col=c.s;else{S.col=Math.random()*4|0;if(c.r=='+4'){S.dr+=4;S.dk='+4'}}
     if(c.r=='+2'){S.dr+=2;S.dk='+2'}if(c.r=='⇄'){S.dir*=-1;S.pop={k:Math.random(),ty:'rev'}}
     adv(c.r=='⊘'||(c.r=='⇄'&&n-S.out.length==2)?1:0)}
    srt();return}
   if(S.g=='mm'){S.col=null;if(c.r=='7')S.dr+=2;if(c.r=='B'){S.pick=1;S.mv++;return}adv(c.r=='8'?1:0)}
   else{if(c.s<4)S.col=c.s;
    if(c.s==4){S.pick=c.r;S.mv++;return}
    if(c.r=='⇄'){S.dir*=-1;S.pop={k:Math.random(),ty:'rev'};adv(n-S.out.length==2?1:0)}else if(c.r=='⊘')adv(1);else if(c.r=='+2'){S.dr+=2;S.dk='+2';adv()}else adv()}
  }else if(a.t=='pick'&&S.pick){
   let w=S.pick;S.pick=null;S.col=a.c;S.msg=p.n+' wünscht sich '+(S.g=='mm'?SU[a.c]:UN[a.c])+'.';
   if(w=='+4'){S.dr+=4;S.dk='+4'}adv();
  }else if(a.t=='draw'&&!S.pick){
   let k=S.dr||1;take(p,k);S.msg=p.n+' zieht '+k+'.';S.dr=0;S.dk=null;adv();
  }
 }
 srt();
}

let split=false,peers=[],bt=0,isParty=false,gid=0;
const IS=p=>`<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const ICO={
 local:IS('<circle cx="8" cy="8" r="3"/><path d="M2 20c.5-4 3-6 6-6s5.5 2 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.3c3.3-.5 5.7 1.4 6.5 5.7"/>'),
 party:IS('<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="M11 7.3 6 15.8M13 7.3l5 8.5M7.7 18h8.6"/>'),
 join:IS('<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1"/><path d="M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>'),
 craft:IS('<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.6 7.6 21 17M8.6 16.4 21 7"/>'),
 mm:IS('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M12 15.500c-3-2-4-3.200-4-4.700A2 2 0 0 1 12 9.700a2 2 0 0 1 4 1.100c0 1.500-1 2.700-4 4.700z"/>'),
 uno:IS('<rect x="5" y="3" width="14" height="18" rx="2"/><ellipse cx="12" cy="12" rx="4" ry="6" transform="rotate(30 12 12)"/>'),
 bj:IS('<rect x="3" y="6" width="11" height="15" rx="2"/><rect x="10" y="3" width="11" height="15" rx="2"/>'),
 poker:IS('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.500"/><path d="M12 4v3M12 17v3M4 12h3M17 12h3"/>'),
 skat:IS('<path d="M12 3c-4 4-7 6-7 9a3.500 3.500 0 0 0 6 2c0 2-1 4-2 5h6c-1-1-2-3-2-5a3.500 3.500 0 0 0 6-2c0-3-3-5-7-9z"/>'),
 bl:IS('<path d="M4 5h16v11H11l-4 4v-4H4z"/><path d="M12 8.500v3M12 13.600v.1"/>')};
const LOGO='<svg viewBox="0 0 48 40" width="54" height="45" aria-hidden="true"><g fill="#fff" stroke="#1b3355" stroke-width="1.5"><rect x="6" y="8" width="18" height="26" rx="3" transform="rotate(-18 15 21)"/><rect x="15" y="6" width="18" height="26" rx="3"/><rect x="24" y="8" width="18" height="26" rx="3" transform="rotate(18 33 21)"/></g><path d="M24 23c-3-2-4-3-4-4.500a2 2 0 0 1 4-.600 2 2 0 0 1 4 .600c0 1.500-1 2.500-4 4.500z" fill="#d9433a"/></svg>';
const tl=(ic,t,d,oc)=>`<button class="tile" onclick="${oc}"><span class="ti">${ICO[ic]}</span><span class="tt"><b>${t}</b><span class="d">${d}</span></span></button>`;
const LIM={mm:[2,4],uno:[2,4],bl:[3,8],skat:[3,3],bj:[1,4],bj1:[2,2],poker:[2,6],rom:[2,4],dk:[4,4]};
const rg=()=>document.querySelector('input[name=gm]:checked').value;
const rl=()=>(cfg.rounds||1)==1?'1 (normal)':cfg.rounds;
const rbH=()=>`<label id="rb" class="rbx"${cfg.g=='bj'||cfg.g=='poker'?'':' hidden'}><b>Runden</b><select id="rn">${Array.from({length:10},(_,i)=>`<option value="${i+1}"${(cfg.rounds||1)==i+1?' selected':''}>${i==0?'1 (normal)':i+1}</option>`).join('')}</select></label>`;
const gsel=()=>Object.keys(GN).map(k=>`<label class="opt"><input type="radio" name="gm" value="${k}" ${k==cfg.g?'checked':''}><span>${ICO[k]||ICO.bj}${GN[k]}</span></label>`).join('');
const nsel=(id,a,b)=>`<select id="${id}">${Array.from({length:b-a+1},(_,i)=>`<option>${a+i}</option>`).join('')}</select>`;
const bk='<button class="b sm" style="background:var(--mu)" onclick="menu()">← Zurück</button>';
function closeNet(){if(sg){try{sg.close()}catch(e){}sg=null}pcode=null;hosted={};clearInterval(gt);if(dc){dc.onclose=dc.onmessage=null}peers.forEach(x=>{if(x.dc)x.dc.onclose=x.dc.onmessage=null;try{x.pc.close()}catch(e){}});peers=[];if(pc){try{pc.close()}catch(e){}}pc=dc=null}
function menu(){
 S=null;clearTimeout(bt);closeNet();me='h';sel=[];isParty=false;split=false;
 $('#app').innerHTML=`<div class="hd">${LOGO}<div><h1>Kartentisch</h1><p>Kartenspiele für zu Hause und unterwegs</p></div></div>`
 +tl('local','Lokal &amp; gegen Bots','Ein Gerät, Menschen plus Computer-Gegner.',"ask(false,localUI)")
 +tl('party','Party','Online mit Freunden: Hosten oder per Code beitreten.',"ask(true,partyMenu)")
 +tl('craft','Sichtschutz','Zum Ausdrucken und Basteln: nur Papier und Schere.',"craftUI()");
}
function partyMenu(){
 $('#app').innerHTML=`<div class="hd">${LOGO}<div><h1>Party</h1><p>Online spielen, jeder am eigenen Gerät.</p></div></div><p>${bk}</p>`
 +tl('party','Party hosten','Du bekommst einen 5-stelligen Code und wählst die Spiele aus.',"partyUI()")
 +tl('join','Party beitreten','Gib den 5-stelligen Code deines Hosts ein.',"joinUI()");
}
function localUI(){
 $('#app').innerHTML=`<h2>Lokal &amp; Bots</h2>${bk}
 <div class="box"><b>Spiel</b>${gsel()}</div>
 <div class="box">${rbH()}<label><b>Menschen an diesem Gerät</b>${nsel('ln',1,8)}</label><label><b>Bots</b>${nsel('bn',0,7)}</label>
 <p class="mu">Mau Mau und Uno: 2–4 Spieler, Lüge: 3–8, Skat: genau 3, Blackjack: 1–4 gegen die Bank, Blackjack Duell: genau 2 mit je 3 Leben, Poker: 2–6, Rommé: 2–4 (ohne Joker), Doppelkopf: genau 4. Bei Mau Mau und Uno verliert, wer als Letzter Karten hat. Bei Lüge verlieren die letzten zwei. Bei genau 2 Menschen ohne Bots wird der Bildschirm geteilt: unten du, oben dein Gegenüber (gedreht).</p><button class="b" onclick="startLocal()">Spiel starten</button><p class="mu" id="er" role="alert"></p></div>`;
}
function startLocal(){
 let h=+$('#ln').value,b=+$('#bn').value;
 cfg.g=rg();cfg.rounds=(cfg.g=='bj'||cfg.g=='poker')&&$('#rn')?+$('#rn').value:1;let [lo,hi]=LIM[cfg.g];
 if(h+b<lo||h+b>hi){$('#er').textContent=GN[cfg.g]+' braucht '+lo+' bis '+hi+' Spieler (jetzt: '+(h+b)+').';return}
 isParty=false;split=(h==2&&b==0);
 newGame(cfg.g,[...Array.from({length:h},(_,i)=>({v:'h',n:h==1?'Du':'Spieler '+(i+1)})),...Array.from({length:b},(_,i)=>({v:'b',n:'Bot '+(i+1)}))]);
 render();
}
