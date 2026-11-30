// =============================================================================
//  23 ITEM MODELS: every inventory item has its own Blender model (in the hand,
//     dropped, in shops and in the catalogue) – dango skewer, grilled fish,
//     octopus, chestnuts, herbs, pelt, pearl, jade, amulet, letter, key,
//     shuriken, kunai, smoke ball, bomb, firecrackers, star-iron ingot …
// =============================================================================
Object.assign(HAND_MODEL, { dango: 'dango', meat: 'meat', rawmeat: 'meat', tako: 'tako', yakizakana: 'yakizakana', himono: 'himono', kuri_nut: 'kuri_nut', kaki: 'kaki', herb: 'herb', pearl: 'pearl', jade: 'jade', omamori: 'omamori', letter: 'letter', key: 'key', flint: 'flint', ore: 'ore', starore: 'chunk', starIron: 'ingot', wood: 'logs', rope: 'rope_coil', hide: 'hide', scroll: 'scroll', shuriken: 'shuriken', kunai: 'kunai', smoke: 'metsubushi', bomb: 'abura_tsubo', firecracker: 'koishi', fugu: 'fish' });
const ITEM_MODEL = Object.assign({}, HAND_MODEL, { arrows: 'quiver', firearrows: 'quiver' });
const ITEM_TINT = { rawmeat: { coral: 0xc84a4a }, meat: { coral: 0x8a4a2a }, yakizakana: { skin: 0x8a6a3a }, himono: { skin: 0xb89a6a, belly: 0xd8c8a0 }, tai: { skin: 0xd8604a }, saba: { skin: 0x3a6a7a }, aji: { skin: 0x9aa8b4 }, fugu: { skin: 0xb8a060 }, ayu: { skin: 0x8a9a6a },
  starIron: { iron: 0x8a9ab8, ore: 0xc0d0ff }, bomb: { glaze: 0x8a5a3a }, firearrows: { white: 0xe8602a }, jade: { leaf: 0x3a9a6a }, sake: { glaze: 0xe8e0cc }, matcha: { glaze: 0x5a6a4a }, starore: { stone: 0x5a6a8a } };
const FOOD_MODELS = new Set(['cup', 'bowl', 'tokkuri', 'onigiri', 'dango', 'meat', 'tako', 'yakizakana', 'himono', 'kuri_nut', 'kaki', 'herb', 'pearl', 'jade', 'omamori', 'letter', 'key', 'flint', 'ore', 'chunk', 'ingot', 'logs', 'rope_coil', 'hide', 'scroll', 'shuriken', 'kunai', 'smoke', 'bomb', 'firecracker', 'metsubushi', 'abura_tsubo', 'koishi']);
setHandItem = function (P, id) {
  if (P.handModel) { P.handModel.parent && P.handModel.parent.remove(P.handModel); P.handModel = null; }
  P.handItem = id || null; if (!id) return; P.holster(); if (P.weapon) P.weapon.visible = false; if (P.sheath) P.sheath.visible = true;
  const mdl = HAND_MODEL[id]; if (!mdl || !P.rig) return; const m = propMesh(mdl, ITEM_TINT[id] || {}); if (mdl === 'fish') m.scale.setScalar(.32); if (mdl === 'logs') m.scale.setScalar(.6); if (mdl === 'hide') m.scale.setScalar(.7);
  P.rig.hand.r.add(m); P.handModel = m; m.rotation.set(mdl === 'netfold' ? 0 : mdl === 'rod' ? 2.55 : mdl === 'fish' ? 0 : Math.PI - .15, 0, 0); if (FOOD_MODELS.has(mdl)) m.rotation.set(0, 0, 0);
};
