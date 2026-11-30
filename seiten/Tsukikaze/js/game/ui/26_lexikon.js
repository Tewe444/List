// =============================================================================
//  26 LEXIKON: the full catalogue inside the game – search everything (people,
//     animals, plants, items, food, places, activities) with picture, use,
//     animations and where to find it. Big menus pause the game and blur it.
// =============================================================================
const LEX = { d: null, q: '', sec: '' };
function lexData() { if (!LEX.d) { try { LEX.d = JSON.parse(document.getElementById('asset-catalog').textContent); } catch (e) { LEX.d = { e: [], intro: {} }; } } return LEX.d; }
const lexNorm = s => (s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[ōō]/g, 'o').replace(/ū/g, 'u');
SCREENS.lexikon = (arg) => {
  const D = lexData(); if (typeof arg === 'string') { LEX.q = arg; LEX.sec = ''; }
  const secs = [...new Set(D.e.map(e => e.s))];
  const input = h('input', { type: 'search', placeholder: 'Suchen … z. B. Reis, Bär, Dango, Staub, Bogen', value: LEX.q, style: 'flex:1;min-width:200px;padding:9px 12px;font-size:16px;background:#1a1612;color:#eee;border:1px solid #6a5a40;border-radius:6px',
    onfocus: () => INPUT.typing = true, onblur: () => INPUT.typing = false, oninput: () => { LEX.q = input.value; draw(); } });
  const chips = h('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;margin:10px 0' });
  const count = h('span', { style: 'color:var(--gold2);margin-left:10px' });
  const grid = h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px;overflow:auto;padding-bottom:60px' });
  const mkChip = (label, val) => h('button', { cls: 'btn small' + (LEX.sec === val ? ' on' : ''), style: LEX.sec === val ? 'border-color:var(--gold2);color:var(--gold2)' : '', onclick: () => { LEX.sec = val; drawChips(); draw(); } }, label);
  const drawChips = () => { chips.innerHTML = ''; chips.appendChild(mkChip('Alles', '')); for (const s of secs) chips.appendChild(mkChip(s, s)); };
  const draw = () => {
    const words = lexNorm(LEX.q).split(/\s+/).filter(Boolean); grid.innerHTML = ''; let n = 0;
    for (const e of D.e) { if (LEX.sec && e.s !== LEX.sec) continue; const hay = lexNorm(e.t + ' ' + e.s + ' ' + e.r.map(r => r.join(' ')).join(' ')); const toks = " " + hay.replace(/[^a-z0-9]+/g, " "); if (words.some(w => !toks.includes(" " + w))) continue; n++;
      if (n > 160) continue; // keep the page light; refine the search to see more
      const card = h('div', { style: 'background:#14110e;border:1px solid #3a3226;border-radius:8px;overflow:hidden' });
      if (e.i) card.appendChild(h('img', { src: e.i, loading: 'lazy', style: 'width:100%;aspect-ratio:3/2;object-fit:cover;display:block' }));
      card.appendChild(h('div', { style: 'padding:8px 10px' }, h('b', { style: 'color:var(--gold2)' }, e.t), h('div', { style: 'font-size:11px;color:#9a8e7e;margin-bottom:4px' }, e.s),
        ...e.r.map(([k, v]) => h('div', { style: 'font-size:12.5px;line-height:1.4;margin-top:3px' }, h('span', { style: 'color:#d86a50' }, k + ': '), v))));
      grid.appendChild(card); }
    count.textContent = n + ' Treffer' + (n > 160 ? ' (die ersten 160 – Suche verfeinern)' : '');
    if (!n) grid.appendChild(h('p', { style: 'color:#9a8e7e' }, 'Nichts gefunden. Versuche ein anderes Wort.'));
  };
  drawChips(); draw(); setTimeout(() => input.focus(), 50);
  return fullScreen('Lexikon', h('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap' }, input, count), chips, grid);
};
// big menus (everything opened as a screen: pause, map, inventory, journal, skills, shop, lexikon …) pause the game and blur it softly
function updateMenuBlur() { const on = G.mode === 'play' && !!UI.screen; const c = $('c'); if (!c) return; const want = on ? 'blur(5px) brightness(.82)' : ''; if (c.style.filter !== want) { c.style.transition = 'filter .25s'; c.style.filter = want; } if (on && !G.paused) G.paused = true; }
