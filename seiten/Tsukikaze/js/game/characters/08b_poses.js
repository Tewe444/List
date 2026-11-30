// =============================================================================
//  08b POSE LIBRARY: stances, weapon movesets, locomotion, activities, cine
//  convention: euler XYZ per joint; shoulder x<0 = arm forward/up,
//  r-shoulder z>0 / l-shoulder z<0 = arm towards body; knee x>0 = bend
// =============================================================================
const RELAX = pose({ rSh: [.05, 0, .08], rEl: [-.18, 0, 0], lSh: [.05, 0, -.08], lEl: [-.18, 0, 0], rWr: [.1, 0, 0], lWr: [.1, 0, 0] });
const GUARD = pose({ rSh: [-.75, 0, .42], rEl: [-1.05, 0, 0], rWr: [.55, 0, -.25], lSh: [-.62, 0, -.5], lEl: [-1.2, 0, 0], lWr: [.3, 0, .3], chest: [0, -.25, 0], hips: [0, .2, 0], head: [0, .05, 0], lHip: [-.25, 0, -.08], rHip: [.2, 0, .08], lKn: [.35, 0, 0], rKn: [.35, 0, 0], hy: -.06 });
const GUARD2H = pose({ rSh: [-.85, 0, .55], rEl: [-1.0, 0, 0], rWr: [.6, 0, -.2], lSh: [-.95, 0, -.25], lEl: [-.85, 0, 0], lWr: [.5, 0, .2], chest: [0, -.2, 0], hips: [0, .15, 0], lHip: [-.3, 0, -.1], rHip: [.25, 0, .1], lKn: [.4, 0, 0], rKn: [.4, 0, 0], hy: -.08 });
const GUARD_SPEAR = pose({ rSh: [-.35, 0, .25], rEl: [-1.3, 0, 0], rWr: [1.2, 0, 0], lSh: [-1.0, 0, -.35], lEl: [-.5, 0, 0], lWr: [.2, 0, 0], chest: [0, -.55, 0], hips: [0, .35, 0], lHip: [-.4, 0, -.1], rHip: [.3, 0, .15], lKn: [.45, 0, 0], rKn: [.4, 0, 0], hy: -.1 });
const GUARD_FIST = pose({ rSh: [-.9, 0, .5], rEl: [-1.9, 0, 0], rWr: [.2, 0, 0], lSh: [-1.1, 0, -.45], lEl: [-1.9, 0, 0], chest: [.1, -.3, 0], hips: [0, .25, 0], lHip: [-.3, 0, -.05], rHip: [.25, 0, .1], lKn: [.4, 0, 0], rKn: [.45, 0, 0], hy: -.08, head: [.15, .2, 0] });
const BLOCK = pose({ rSh: [-1.35, 0, .55], rEl: [-.95, 0, 0], rWr: [.2, -1.3, -1.45], lSh: [-1.25, 0, -.65], lEl: [-1.1, 0, 0], chest: [.1, -.2, 0], lHip: [-.35, 0, 0], rHip: [.3, 0, 0], lKn: [.6, 0, 0], rKn: [.5, 0, 0], hy: -.12 });
const BLOCK_FIST = pose({ rSh: [-1.6, 0, .6], rEl: [-2.2, 0, 0], lSh: [-1.6, 0, -.6], lEl: [-2.2, 0, 0], chest: [.25, 0, 0], head: [.3, 0, 0], lKn: [.5, 0, 0], rKn: [.5, 0, 0], hy: -.1 });
const BOW_AIM = pose({ lSh: [-1.5, 0, -.15], lEl: [0, 0, 0], lWr: [0, 0, -1.4], rSh: [-1.5, 0, .5], rEl: [-1.8, 0, 0], chest: [0, -.6, 0], head: [0, .5, 0], lHip: [-.1, 0, -.1], rHip: [.1, 0, .1] });
const BOW_DRAW = pose({ lSh: [-1.55, 0, -.1], lEl: [0, 0, 0], lWr: [0, 0, -1.4], rSh: [-1.45, 0, 1.15], rEl: [-2.55, 0, 0], chest: [0, -.7, 0], head: [0, .62, 0], lHip: [-.1, 0, -.12], rHip: [.1, 0, .12] });
const GUN_AIM = pose({ rSh: [-1.35, 0, .45], rEl: [-.6, 0, 0], lSh: [-1.45, 0, -.05], lEl: [-.15, 0, 0], chest: [0, -.35, 0], head: [.08, .3, 0], lHip: [-.25, 0, 0], rHip: [.15, 0, 0], lKn: [.2, 0, 0] });
const CARRY_ARMS = pose({ lSh: [-.75, 0, -.15], rSh: [-.75, 0, .15], lEl: [-.9, 0, 0], rEl: [-.9, 0, 0], spine: [.15, 0, 0] });
const RIDE = pose({ lHip: [-1.25, 0, -.45], rHip: [-1.25, 0, .45], lKn: [1.55, 0, 0], rKn: [1.55, 0, 0], lAnk: [-.3, 0, 0], rAnk: [-.3, 0, 0], spine: [.12, 0, 0], rSh: [-.55, 0, .15], rEl: [-1.1, 0, 0], lSh: [-.55, 0, -.15], lEl: [-1.1, 0, 0], hy: -.42 });
const SWIM = pose({ spine: [-.15, 0, 0], head: [-.55, 0, 0], lHip: [.25, 0, 0], rHip: [.25, 0, 0], hy: 0 });
const FALL = pose({ lSh: [-1.4, 0, -1.1], rSh: [-1.4, 0, 1.1], lEl: [-.6, 0, 0], rEl: [-.6, 0, 0], lHip: [-.6, 0, -.1], rHip: [-.2, 0, .1], lKn: [1.0, 0, 0], rKn: [.6, 0, 0], spine: [-.1, 0, 0], head: [-.2, 0, 0] });
const CROUCH = pose({ hy: -.32, lHip: [-.7, 0, 0], rHip: [-.7, 0, 0], lKn: [1.1, 0, 0], rKn: [1.1, 0, 0], lAnk: [-.4, 0, 0], rAnk: [-.4, 0, 0], spine: [.45, 0, 0], head: [-.3, 0, 0] });
const SEIZA = pose({ hy: -.6, lHip: [-1.55, 0, 0], rHip: [-1.55, 0, 0], lKn: [2.7, 0, 0], rKn: [2.7, 0, 0], lAnk: [-.95, 0, 0], rAnk: [-.95, 0, 0], spine: [.05, 0, 0], lSh: [-.4, 0, -.12], rSh: [-.4, 0, .12], lEl: [-.9, 0, .4], rEl: [-.9, 0, -.4] });
const SIT_CROSS = pose({ hy: -.72, lHip: [-1.4, 0, -.9], rHip: [-1.4, 0, .9], lKn: [2.2, 0, 0], rKn: [2.2, 0, 0], spine: [.15, 0, 0], lSh: [-.5, 0, -.2], rSh: [-.5, 0, .2], lEl: [-.8, 0, 0], rEl: [-.8, 0, 0] });
const SIT_STOOL = pose({ hy: -.45, lHip: [-1.45, 0, -.05], rHip: [-1.45, 0, .05], lKn: [1.45, 0, 0], rKn: [1.45, 0, 0], spine: [.1, 0, 0], lSh: [-.5, 0, -.1], rSh: [-.6, 0, .1], lEl: [-.9, 0, 0], rEl: [-1.1, 0, 0] });
const LIE = pose({ hips: [-1.55, 0, 0], hy: -.78, head: [.2, .3, 0], lSh: [.1, 0, -.2], rSh: [.1, 0, .2] });
const POSES = {
  pray: pose({ hy: -.6, lHip: [-1.55, 0, 0], rHip: [-1.55, 0, 0], lKn: [2.7, 0, 0], rKn: [2.7, 0, 0], lAnk: [-.95, 0, 0], rAnk: [-.95, 0, 0], spine: [.2, 0, 0], head: [.45, 0, 0], lSh: [-.95, 0, -.25], rSh: [-.95, 0, .25], lEl: [-1.4, 0, .9], rEl: [-1.4, 0, -.9] }),
  ojigi: pose({ spine: [.35, 0, 0], chest: [.35, 0, 0], head: [.25, 0, 0], lSh: [.1, 0, -.05], rSh: [.1, 0, .05], lHip: [-.15, 0, 0], rHip: [-.15, 0, 0] }),
  wave: pose({ rSh: [-.2, 0, -2.4], rEl: [-1.3, 0, 0], head: [-.05, -.1, 0] }),
  cheer: pose({ rSh: [-2.8, 0, -.2], lSh: [-2.8, 0, .2], rEl: [-.3, 0, 0], lEl: [-.3, 0, 0], head: [-.3, 0, 0] }),
  cower: pose({ hy: -.45, lHip: [-1.2, 0, 0], rHip: [-1.2, 0, 0], lKn: [2.0, 0, 0], rKn: [2.0, 0, 0], spine: [.7, 0, 0], head: [.6, 0, 0], lSh: [-1.8, 0, -.6], rSh: [-1.8, 0, .6], lEl: [-2.2, 0, 0], rEl: [-2.2, 0, 0] }),
  talkA: pose({ rSh: [-.6, 0, .2], rEl: [-1.4, 0, 0], rWr: [.3, 0, 0], head: [0, .1, 0] }),
  talkB: pose({ lSh: [-.5, 0, -.3], lEl: [-1.3, 0, 0], rSh: [-.3, 0, .2], rEl: [-1.1, 0, 0], head: [-.05, -.15, 0] }),
  arms: pose({ rSh: [-.55, 0, .6], rEl: [-1.9, 0, 0], lSh: [-.55, 0, -.6], lEl: [-1.9, 0, 0], head: [-.05, 0, 0] }),
  point: pose({ rSh: [-1.55, 0, -.2], rEl: [-.1, 0, 0], head: [0, -.2, 0], chest: [0, -.2, 0] }),
  drink: pose({ rSh: [-1.2, 0, .5], rEl: [-2.4, 0, 0], head: [-.35, 0, 0] }),
  eat: pose({ rSh: [-.9, 0, .4], rEl: [-2.2, 0, 0], lSh: [-.7, 0, -.4], lEl: [-1.8, 0, 0], head: [.2, 0, 0] }),
  sweep: pose({ spine: [.3, 0, 0], rSh: [-.7, 0, .3], rEl: [-.4, 0, 0], lSh: [-.9, 0, -.1], lEl: [-.8, 0, 0], lKn: [.3, 0, 0], rKn: [.2, 0, 0] }),
  hoe: pose({ spine: [.45, 0, 0], rSh: [-1.0, 0, .3], rEl: [-.5, 0, 0], lSh: [-1.1, 0, -.2], lEl: [-.4, 0, 0], lHip: [-.4, 0, 0], lKn: [.6, 0, 0], rKn: [.3, 0, 0], hy: -.08 }),
  plant: pose({ hy: -.3, spine: [1.1, 0, 0], chest: [.3, 0, 0], head: [-.5, 0, 0], lHip: [-.6, 0, -.15], rHip: [-.3, 0, .15], lKn: [.9, 0, 0], rKn: [.6, 0, 0], rSh: [-1.0, 0, .1], lSh: [-.8, 0, -.1] }),
  hammer: pose({ rSh: [-2.2, 0, .4], rEl: [-1.2, 0, 0], lSh: [-.9, 0, -.4], lEl: [-1.3, 0, 0], spine: [.25, 0, 0], head: [.35, 0, 0] }),
  chop: pose({ rSh: [-2.6, 0, .2], rEl: [-.6, 0, 0], lSh: [-2.6, 0, -.2], lEl: [-.6, 0, 0], spine: [-.1, 0, 0] }),
  carry: pose({ rSh: [-2.6, 0, -.3], rEl: [-2.4, 0, 0], lSh: [-.2, 0, -.1], head: [.05, .15, 0], spine: [.05, 0, .06] }),
  fish: pose({ rSh: [-1.4, 0, .3], rEl: [-.6, 0, 0], lSh: [-1.2, 0, -.2], lEl: [-.7, 0, 0], hy: -.45, lHip: [-1.4, 0, -.1], rHip: [-1.4, 0, .1], lKn: [1.4, 0, 0], rKn: [1.4, 0, 0] }),
  stir: pose({ rSh: [-1.0, 0, .3], rEl: [-1.3, 0, 0], lSh: [-.6, 0, -.3], lEl: [-1.4, 0, 0], spine: [.2, 0, 0], head: [.35, 0, 0] }),
  guard: pose({ rSh: [-.35, 0, .1], rEl: [-1.4, 0, 0], rWr: [1.3, 0, 0], lSh: [.05, 0, -.08], lHip: [0, 0, -.06], rHip: [0, 0, .06] }),
  lean: pose({ spine: [-.12, 0, 0], lSh: [-.3, 0, -.5], rSh: [-.3, 0, .5], lEl: [-1.9, 0, 0], rEl: [-1.9, 0, 0], lHip: [0, 0, -.12], rKn: [.2, 0, 0] }),
  scrub: pose({ hy: -.4, spine: [.9, 0, 0], lHip: [-1.1, 0, 0], rHip: [-1.1, 0, 0], lKn: [1.8, 0, 0], rKn: [1.8, 0, 0], rSh: [-1.1, 0, .2], lSh: [-1.1, 0, -.2] }),
  standoff: pose({ rSh: [-.4, 0, .9], rEl: [-1.4, 0, 0], rWr: [1.3, .3, 0], lSh: [.1, 0, .25], lEl: [-1.1, 0, 0], lHip: [-.4, 0, 0], rHip: [.35, 0, 0], lKn: [.5, 0, 0], rKn: [.4, 0, 0], chest: [.1, -.3, 0], hy: -.1 }),
  kneel: pose({ hy: -.42, lHip: [-1.5, 0, 0], lKn: [1.6, 0, 0], rHip: [.1, 0, 0], rKn: [1.9, 0, 0], rAnk: [-.5, 0, 0], spine: [.2, 0, 0], head: [.3, 0, 0] }),
};
// ------------------------------------------------------------- clip helper
const C = (...keys) => keys;
const K = {
  // ---- katana
  slash1: C([0, GUARD], [.14, pose({ rSh: [-2.7, .3, -.1], rEl: [-.7, 0, 0], rWr: [.5, 0, 0], lSh: [-2.4, 0, -.45], lEl: [-.9, 0, 0], chest: [0, -.55, .1], spine: [-.1, 0, 0], lHip: [-.3, 0, 0], rHip: [.25, 0, 0], lKn: [.3, 0, 0], hy: -.03 })], [.27, pose({ rSh: [-.55, 0, .55], rEl: [-.15, 0, 0], rWr: [1.1, 0, -.2], lSh: [-.45, 0, -.15], lEl: [-.3, 0, 0], chest: [.25, .55, -.1], spine: [.2, 0, 0], lHip: [-.75, 0, 0], rHip: [.45, 0, 0], lKn: [.7, 0, 0], rKn: [.2, 0, 0], hy: -.16 })], [.5, GUARD]),
  slash2: C([0, GUARD], [.12, pose({ rSh: [-1.4, 0, -.9], rEl: [-1.3, 0, 0], rWr: [.3, 1.4, 0], lSh: [-1.2, 0, .3], lEl: [-1.5, 0, 0], chest: [0, .8, 0], hips: [0, .3, 0], lKn: [.3, 0, 0], rKn: [.3, 0, 0], hy: -.06 })], [.25, pose({ rSh: [-1.5, 0, 1.0], rEl: [-.1, 0, 0], rWr: [0, 1.5, 0], lSh: [-1.2, 0, .2], lEl: [-.6, 0, 0], chest: [.1, -.95, 0], hips: [0, -.35, 0], rHip: [-.6, 0, 0], rKn: [.6, 0, 0], lHip: [.3, 0, 0], hy: -.14 })], [.48, GUARD]),
  slash3: C([0, GUARD], [.18, pose({ rSh: [.4, 0, .5], rEl: [-.4, 0, 0], rWr: [-.6, 0, 0], lSh: [.2, 0, -.2], lEl: [-.9, 0, 0], chest: [.4, .4, 0], spine: [.25, 0, 0], lHip: [-.9, 0, 0], lKn: [1.2, 0, 0], rHip: [.4, 0, 0], rKn: [.6, 0, 0], hy: -.3 })], [.34, pose({ rSh: [-3.0, 0, .2], rEl: [-.1, 0, 0], rWr: [.1, 0, 0], lSh: [-2.7, 0, -.2], lEl: [-.3, 0, 0], chest: [-.25, -.3, 0], spine: [-.2, 0, 0], lHip: [-.4, 0, 0], rHip: [.2, 0, 0], hy: .05 })], [.7, GUARD]),
  slash4: C([0, GUARD], [.16, pose({ rSh: [-2.2, 0, -.6], rEl: [-1.0, 0, 0], rWr: [.4, .8, 0], lSh: [-2.0, 0, .1], lEl: [-1.0, 0, 0], chest: [0, .9, 0], hips: [0, .4, 0], hy: -.05 })], [.3, pose({ rSh: [-.8, 0, 1.2], rEl: [-.2, 0, 0], rWr: [.2, 1.2, 0], lSh: [-.7, 0, .4], lEl: [-.4, 0, 0], chest: [.2, -1.1, 0], hips: [0, -.5, 0], lHip: [-.8, 0, 0], lKn: [.8, 0, 0], hy: -.2 })], [.62, GUARD]),
  heavy: C([0, GUARD], [.45, pose({ rSh: [-3.0, .2, 0], rEl: [-.9, 0, 0], rWr: [.4, 0, 0], lSh: [-2.8, 0, -.3], lEl: [-1, 0, 0], chest: [-.15, -.3, 0], spine: [-.15, 0, 0], lHip: [-.6, 0, 0], lKn: [.8, 0, 0], rHip: [.4, 0, 0], rKn: [.6, 0, 0], hy: -.2 })], [.6, pose({ rSh: [-.25, 0, .4], rEl: [-.05, 0, 0], rWr: [1.3, 0, 0], lSh: [-.2, 0, -.2], lEl: [-.2, 0, 0], chest: [.55, 0, 0], spine: [.35, 0, 0], lHip: [-1.1, 0, 0], lKn: [1.2, 0, 0], rHip: [.7, 0, 0], rKn: [.3, 0, 0], hy: -.42 })], [1.0, GUARD]),
  thrust: C([0, GUARD], [.3, pose({ rSh: [-.6, 0, .2], rEl: [-1.9, 0, 0], rWr: [.3, 0, 0], lSh: [-.4, 0, -.2], lEl: [-1.8, 0, 0], chest: [0, -.6, 0], rHip: [.4, 0, 0], lHip: [-.4, 0, 0], lKn: [.6, 0, 0], hy: -.15 })], [.4, pose({ rSh: [-1.55, 0, .25], rEl: [0, 0, 0], rWr: [-.05, 0, 0], lSh: [-1.4, 0, -.15], lEl: [-.2, 0, 0], chest: [.2, .3, 0], spine: [.2, 0, 0], lHip: [-1, 0, 0], lKn: [.9, 0, 0], rHip: [.6, 0, 0], hy: -.3 })], [.75, GUARD]),
  dash: C([0, GUARD], [.1, pose({ rSh: [-.3, 0, 1.1], rEl: [-1.6, 0, 0], rWr: [1.2, .4, 0], lSh: [.2, 0, .3], chest: [.3, .6, 0], spine: [.3, 0, 0], lHip: [-1.0, 0, 0], lKn: [1.0, 0, 0], rHip: [.6, 0, 0], hy: -.3 })], [.22, pose({ rSh: [-1.6, 0, -.6], rEl: [-.1, 0, 0], rWr: [0, -1.2, 0], lSh: [-.2, 0, -.6], chest: [.2, -1.0, 0], spine: [.2, 0, 0], lHip: [-.9, 0, 0], lKn: [.9, 0, 0], rHip: [.5, 0, 0], hy: -.32 })], [.55, GUARD]),
  plunge: C([0, pose({ rSh: [-3.0, 0, .2], rEl: [-1.0, 0, 0], lSh: [-2.8, 0, -.2], lEl: [-1.0, 0, 0], lKn: [1.0, 0, 0], rKn: [1.0, 0, 0], lHip: [-.8, 0, 0], rHip: [-.8, 0, 0] })], [.25, pose({ rSh: [-.4, 0, .3], rEl: [-.1, 0, 0], rWr: [1.4, 0, 0], lSh: [-.3, 0, -.3], chest: [.6, 0, 0], spine: [.4, 0, 0], hy: -.55, lHip: [-1.3, 0, 0], lKn: [2.0, 0, 0], rHip: [-.6, 0, 0], rKn: [1.6, 0, 0] })], [.7, GUARD]),
  // ---- nodachi (two-handed great sword)
  n1: C([0, GUARD2H], [.28, pose({ rSh: [-1.6, 0, -1.3], rEl: [-1.0, 0, 0], lSh: [-1.6, 0, -.6], lEl: [-1.1, 0, 0], chest: [0, 1.1, 0], hips: [0, .5, 0], lKn: [.4, 0, 0], rKn: [.5, 0, 0], hy: -.1 })], [.44, pose({ rSh: [-1.5, 0, 1.2], rEl: [-.2, 0, 0], lSh: [-1.5, 0, .7], lEl: [-.3, 0, 0], chest: [.15, -1.2, 0], hips: [0, -.6, 0], lHip: [-.7, 0, 0], lKn: [.8, 0, 0], hy: -.22 })], [.85, GUARD2H]),
  n2: C([0, GUARD2H], [.3, pose({ rSh: [-2.9, 0, .3], rEl: [-.8, 0, 0], lSh: [-2.9, 0, -.2], lEl: [-.8, 0, 0], chest: [-.2, -.2, 0], hy: -.05 })], [.46, pose({ rSh: [-.3, 0, .5], rEl: [-.1, 0, 0], lSh: [-.3, 0, -.1], lEl: [-.2, 0, 0], chest: [.6, .2, 0], spine: [.35, 0, 0], lHip: [-1.0, 0, 0], lKn: [1.1, 0, 0], hy: -.4 })], [.95, GUARD2H]),
  nHeavy: C([0, GUARD2H], [.55, pose({ rSh: [-1.2, 0, -1.4], rEl: [-1.2, 0, 0], lSh: [-1.2, 0, -.8], lEl: [-1.2, 0, 0], chest: [0, 1.4, 0], hips: [0, .8, 0], hy: -.15 })], [.72, pose({ rSh: [-1.45, 0, 1.3], rEl: [-.1, 0, 0], lSh: [-1.45, 0, .9], chest: [.1, -1.6, 0], hips: [0, -1.2, 0], lHip: [-.6, 0, 0], lKn: [.9, 0, 0], hy: -.25 })], [.9, pose({ rSh: [-1.4, 0, 1.0], lSh: [-1.4, 0, .7], chest: [0, -2.2, 0], hips: [0, -2.0, 0], hy: -.22 })], [1.35, GUARD2H]),
  // ---- spear / naginata
  y1: C([0, GUARD_SPEAR], [.18, pose({ ...GUARD_SPEAR, rEl: [-1.9, 0, 0], rSh: [-.1, 0, .2], chest: [-.1, -.7, 0] })], [.3, pose({ rSh: [-1.3, 0, .1], rEl: [-.1, 0, 0], rWr: [.2, 0, 0], lSh: [-1.4, 0, -.2], lEl: [0, 0, 0], chest: [.25, -.2, 0], spine: [.2, 0, 0], lHip: [-.9, 0, 0], lKn: [.8, 0, 0], rHip: [.5, 0, 0], hy: -.22 })], [.55, GUARD_SPEAR]),
  y2: C([0, GUARD_SPEAR], [.12, pose({ ...GUARD_SPEAR, rEl: [-1.8, 0, 0] })], [.22, pose({ rSh: [-1.25, 0, .1], rEl: [-.15, 0, 0], lSh: [-1.35, 0, -.2], chest: [.2, -.1, 0], lHip: [-.8, 0, 0], lKn: [.7, 0, 0], hy: -.18 })], [.32, pose({ ...GUARD_SPEAR, rEl: [-1.7, 0, 0] })], [.42, pose({ rSh: [-1.3, 0, .1], rEl: [-.1, 0, 0], lSh: [-1.4, 0, -.2], chest: [.25, -.1, 0], lHip: [-.9, 0, 0], lKn: [.8, 0, 0], hy: -.22 })], [.7, GUARD_SPEAR]),
  ySweep: C([0, GUARD_SPEAR], [.25, pose({ rSh: [-1.0, 0, -1.0], rEl: [-.6, 0, 0], lSh: [-1.0, 0, -.3], chest: [0, 1.2, 0], hips: [0, .6, 0], hy: -.1 })], [.42, pose({ rSh: [-1.0, 0, 1.3], rEl: [-.2, 0, 0], lSh: [-1.0, 0, .8], chest: [0, -1.3, 0], hips: [0, -.7, 0], lKn: [.6, 0, 0], hy: -.2 })], [.8, GUARD_SPEAR]),
  yHeavy: C([0, GUARD_SPEAR], [.5, pose({ ...GUARD_SPEAR, rEl: [-2.1, 0, 0], chest: [-.2, -.9, 0], rHip: [.6, 0, 0], hy: -.2 })], [.62, pose({ rSh: [-1.45, 0, .1], rEl: [0, 0, 0], lSh: [-1.5, 0, -.2], chest: [.35, 0, 0], spine: [.3, 0, 0], lHip: [-1.3, 0, 0], lKn: [1.1, 0, 0], rHip: [.8, 0, 0], hy: -.4 })], [1.1, GUARD_SPEAR]),
  // ---- kanabo (club)
  k1: C([0, GUARD2H], [.35, pose({ rSh: [-2.0, 0, -1.2], rEl: [-1.2, 0, 0], lSh: [-2.0, 0, -.7], lEl: [-1.2, 0, 0], chest: [0, 1.0, 0], hy: -.08 })], [.52, pose({ rSh: [-1.2, 0, 1.3], rEl: [-.2, 0, 0], lSh: [-1.2, 0, .8], chest: [.2, -1.1, 0], hips: [0, -.5, 0], lKn: [.8, 0, 0], hy: -.24 })], [1.0, GUARD2H]),
  kHeavy: C([0, GUARD2H], [.7, pose({ rSh: [-3.1, 0, .2], rEl: [-1.1, 0, 0], lSh: [-3.1, 0, -.2], lEl: [-1.1, 0, 0], chest: [-.35, 0, 0], spine: [-.2, 0, 0], hy: 0 })], [.86, pose({ rSh: [-.2, 0, .4], lSh: [-.2, 0, -.1], chest: [.75, 0, 0], spine: [.5, 0, 0], lHip: [-1.2, 0, 0], lKn: [1.4, 0, 0], rHip: [.6, 0, 0], rKn: [.6, 0, 0], hy: -.5 })], [1.5, GUARD2H]),
  // ---- tanto (fast)
  t1: C([0, GUARD], [.08, pose({ ...GUARD, rSh: [-.4, 0, .6], rEl: [-2.0, 0, 0] })], [.16, pose({ rSh: [-1.5, 0, .2], rEl: [-.2, 0, 0], rWr: [-.2, 0, 0], chest: [.2, .4, 0], lHip: [-.6, 0, 0], lKn: [.6, 0, 0], hy: -.15 })], [.32, GUARD]),
  t2: C([0, GUARD], [.08, pose({ ...GUARD, rSh: [-1.6, 0, -.6], rEl: [-1.2, 0, 0] })], [.17, pose({ rSh: [-1.2, 0, 1.0], rEl: [-.3, 0, 0], chest: [.1, -.8, 0], lKn: [.5, 0, 0], hy: -.12 })], [.34, GUARD]),
  // ---- fists
  p1: C([0, GUARD_FIST], [.08, pose({ ...GUARD_FIST, lSh: [-1.55, 0, -.2], lEl: [-.15, 0, 0], chest: [.15, -.45, 0] })], [.24, GUARD_FIST]),
  p2: C([0, GUARD_FIST], [.1, pose({ ...GUARD_FIST, rSh: [-1.55, 0, .25], rEl: [-.1, 0, 0], chest: [.2, .5, 0], hips: [0, .5, 0], rHip: [.3, 0, 0], lHip: [-.5, 0, 0], lKn: [.6, 0, 0] })], [.3, GUARD_FIST]),
  p3: C([0, GUARD_FIST], [.18, pose({ ...GUARD_FIST, rSh: [-.4, 0, .3], rEl: [-2.2, 0, 0], hy: -.2, lKn: [.8, 0, 0], rKn: [.8, 0, 0] })], [.3, pose({ ...GUARD_FIST, rSh: [-2.6, 0, .2], rEl: [-.6, 0, 0], chest: [-.2, .3, 0], hy: .02 })], [.55, GUARD_FIST]),
  kick: C([0, GUARD], [.16, pose({ ...GUARD, rHip: [-1.4, 0, 0], rKn: [1.6, 0, 0], spine: [-.15, 0, 0] })], [.26, pose({ ...GUARD, rHip: [-1.5, 0, 0], rKn: [.1, 0, 0], rAnk: [-.4, 0, 0], spine: [-.25, 0, 0], chest: [-.1, 0, 0] })], [.5, GUARD]),
  // ---- defense / movement
  parried: C([0, BLOCK], [.12, pose({ ...BLOCK, rSh: [-2.4, 0, .4], rEl: [-.4, 0, 0], chest: [-.3, 0, 0], hy: -.05 })], [.8, GUARD]),
  guardBreak: C([0, BLOCK], [.15, pose({ rSh: [-1.8, 0, -.4], lSh: [-1.6, 0, .5], rEl: [-.3, 0, 0], lEl: [-.3, 0, 0], chest: [-.5, -.3, 0], spine: [-.3, 0, 0], head: [-.4, 0, 0], rHip: [-.5, 0, 0], rKn: [.6, 0, 0], hy: -.05 })], [1.2, pose({ chest: [-.2, -.1, 0], rSh: [-.3, 0, .7], lSh: [-.3, 0, -.7] })], [1.5, GUARD]),
  hurt: C([0, GUARD], [.08, pose({ chest: [-.4, .3, 0], spine: [-.3, 0, 0], head: [-.4, 0, 0], rSh: [-.3, 0, .8], lSh: [-.3, 0, -.8], rEl: [-.5, 0, 0], lEl: [-.5, 0, 0], hy: -.08 })], [.4, GUARD]),
  stagger: C([0, GUARD], [.12, pose({ chest: [-.55, -.3, 0], spine: [-.35, 0, 0], head: [-.5, 0, 0], rSh: [.2, 0, 1.2], lSh: [.2, 0, -1.2], rEl: [-.2, 0, 0], lEl: [-.2, 0, 0], rHip: [-.5, 0, 0], rKn: [.6, 0, 0], hy: -.05 })], [1.1, pose({ chest: [-.3, -.2, 0], rSh: [.2, 0, .6], lSh: [.2, 0, -.6] })], [1.4, GUARD]),
  knockdown: C([0, GUARD], [.25, pose({ hips: [-1.2, 0, 0], hy: -.6, spine: [-.3, 0, 0], head: [.5, 0, 0], lSh: [-1.5, 0, -1], rSh: [-1.5, 0, 1], lHip: [-.6, 0, 0], rHip: [-.3, 0, 0], lKn: [.6, 0, 0] })], [1.4, pose({ hips: [-1.45, 0, 0], hy: -.8, head: [.3, .4, 0], lSh: [-.3, 0, -.6], rSh: [-.3, 0, .6] })], [2.1, pose({ hy: -.45, lHip: [-1.4, 0, 0], lKn: [2.0, 0, 0], rHip: [-.3, 0, 0], rKn: [1.8, 0, 0], spine: [.6, 0, 0], rSh: [-.8, 0, .2] })], [2.6, GUARD]),
  roll: C([0, GUARD], [.08, pose({ hips: [.9, 0, 0], spine: [.6, 0, 0], chest: [.4, 0, 0], head: [.4, 0, 0], lHip: [-1.6, 0, 0], rHip: [-1.6, 0, 0], lKn: [2.2, 0, 0], rKn: [2.2, 0, 0], rSh: [-1.4, 0, .3], lSh: [-1.4, 0, -.3], rEl: [-1.5, 0, 0], lEl: [-1.5, 0, 0], hy: -.45 })], [.32, pose({ hips: [TAU - .6, 0, 0], spine: [.6, 0, 0], chest: [.4, 0, 0], head: [.4, 0, 0], lHip: [-1.6, 0, 0], rHip: [-1.6, 0, 0], lKn: [2.2, 0, 0], rKn: [2.2, 0, 0], rSh: [-1.4, 0, .3], lSh: [-1.4, 0, -.3], rEl: [-1.5, 0, 0], lEl: [-1.5, 0, 0], hy: -.45 })], [.5, pose({ ...GUARD, hips: [TAU, 0, 0] })]),
  sidestep: C([0, GUARD], [.1, pose({ ...GUARD, hips: [0, 0, .35], spine: [0, 0, -.25], lHip: [0, 0, -.5], rHip: [0, 0, .2], hy: -.12 })], [.38, GUARD]),
  landRoll: C([0, CROUCH], [.1, pose({ hips: [1.2, 0, 0], spine: [.7, 0, 0], head: [.5, 0, 0], lHip: [-1.7, 0, 0], rHip: [-1.7, 0, 0], lKn: [2.3, 0, 0], rKn: [2.3, 0, 0], hy: -.6 })], [.4, pose({ hips: [TAU - .4, 0, 0], spine: [.5, 0, 0], lHip: [-1.6, 0, 0], rHip: [-1.6, 0, 0], lKn: [2.2, 0, 0], rKn: [2.2, 0, 0], hy: -.5 })], [.62, pose({ ...RELAX, hips: [TAU, 0, 0] })]),
  hardLand: C([0, CROUCH], [.12, pose({ hy: -.55, lHip: [-1.2, 0, 0], rHip: [-1.0, 0, 0], lKn: [2.0, 0, 0], rKn: [1.8, 0, 0], spine: [.7, 0, 0], lSh: [-.4, 0, -.6], rSh: [-.4, 0, .6] })], [.7, RELAX]),
  jump: C([0, RELAX], [.15, pose({ lHip: [-.9, 0, 0], lKn: [1.2, 0, 0], rHip: [.2, 0, 0], rKn: [.4, 0, 0], lSh: [-.8, 0, -.4], rSh: [.4, 0, .4] })]),
  // ---- ranged
  bowshot: C([0, BOW_AIM], [.6, BOW_DRAW], [.66, pose({ ...BOW_AIM, rSh: [-1.4, 0, .9], rEl: [-1.2, 0, 0] })], [.9, BOW_AIM]),
  throw: C([0, GUARD], [.12, pose({ rSh: [-2.6, 0, .4], rEl: [-1.6, 0, 0], chest: [-.1, -.4, 0], lSh: [-1.0, 0, -.3] })], [.22, pose({ rSh: [-1.2, 0, .1], rEl: [-.2, 0, 0], chest: [.2, .4, 0], lSh: [-.5, 0, -.3], lHip: [-.5, 0, 0], lKn: [.5, 0, 0] })], [.45, GUARD]),
  gunfire: C([0, GUN_AIM], [.05, pose({ ...GUN_AIM, rSh: [-1.6, 0, .45], lSh: [-1.7, 0, -.05], chest: [-.15, -.35, 0], head: [-.05, .3, 0] })], [.5, GUN_AIM]),
  reload: C([0, GUN_AIM], [.3, pose({ rSh: [-.6, 0, .2], rEl: [-1.6, 0, 0], lSh: [-1.0, 0, -.3], lEl: [-1.2, 0, 0], head: [.4, 0, 0], chest: [.2, 0, 0] })], [1.2, pose({ rSh: [-1.6, 0, .1], rEl: [-1.0, 0, 0], lSh: [-.6, 0, -.2], lEl: [-1.4, 0, 0], head: [.3, 0, 0] })], [2.0, pose({ rSh: [-.6, 0, .2], rEl: [-1.6, 0, 0], lSh: [-1.0, 0, -.3], lEl: [-1.2, 0, 0], head: [.4, 0, 0] })], [2.6, GUN_AIM]),
  // ---- utility / cine
  heal: C([0, RELAX], [.6, POSES.pray], [1.6, POSES.pray], [2.0, RELAX]),
  sheathe: C([0, GUARD], [.3, pose({ rSh: [-.5, 0, .9], rEl: [-1.7, 0, 0], rWr: [1.2, .5, 0], lSh: [.2, 0, .2], lEl: [-1, 0, 0], chest: [0, .3, 0] })], [.6, RELAX]),
  draw: C([0, RELAX], [.18, pose({ rSh: [-.6, 0, 1.0], rEl: [-1.7, 0, 0], rWr: [1.2, .5, 0], lSh: [.1, 0, .2], lEl: [-1, 0, 0], chest: [0, .3, 0] })], [.38, GUARD]),
  ojigi: C([0, RELAX], [.5, POSES.ojigi], [1.3, POSES.ojigi], [1.8, RELAX]),
  wave: C([0, RELAX], [.3, POSES.wave], [.6, pose({ ...POSES.wave, rSh: [-.2, 0, -2.6] })], [.9, POSES.wave], [1.2, pose({ ...POSES.wave, rSh: [-.2, 0, -2.6] })], [1.6, RELAX]),
  wake: C([0, pose({ hips: [1.45, 0, 0], hy: -.82, lHip: [-.2, 0, 0], rHip: [-.1, 0, 0], rSh: [-2.6, 0, .4], lSh: [-.4, 0, -.3], head: [-.2, .8, 0] })], [1.6, pose({ hips: [.5, 0, 0], hy: -.55, lHip: [-1.6, 0, 0], lKn: [2.4, 0, 0], rHip: [-.6, 0, 0], rKn: [2.4, 0, 0], rSh: [-.6, 0, 0], lSh: [-.6, 0, 0], spine: [.4, 0, 0], head: [-.3, 0, 0] })], [2.8, pose({ lHip: [-1.5, 0, 0], lKn: [2.4, 0, 0], rHip: [.2, 0, 0], rKn: [1.9, 0, 0], rAnk: [-.5, 0, 0], hy: -.5, spine: [.3, 0, 0], rSh: [-.4, 0, .1] })], [4, RELAX]),
  assassin: C([0, GUARD], [.35, pose({ rSh: [-2.9, 0, .3], rEl: [-1.6, 0, 0], rWr: [1.6, 0, 0], lSh: [-1.3, 0, -.2], lEl: [-.6, 0, 0], hy: -.1, lHip: [-.5, 0, 0], lKn: [.6, 0, 0] })], [.55, pose({ rSh: [-1.2, 0, .3], rEl: [-1.3, 0, 0], rWr: [1.9, 0, 0], lSh: [-1.2, 0, -.2], lEl: [-.8, 0, 0], chest: [.5, 0, 0], spine: [.3, 0, 0], hy: -.35, lHip: [-1, 0, 0], lKn: [1.2, 0, 0], rKn: [.7, 0, 0] })], [1.3, pose({ rSh: [-1.2, 0, .3], rEl: [-1.3, 0, 0], rWr: [1.9, 0, 0], lSh: [-1.2, 0, -.2], lEl: [-.8, 0, 0], chest: [.5, 0, 0], spine: [.3, 0, 0], hy: -.35, lHip: [-1, 0, 0], lKn: [1.2, 0, 0], rKn: [.7, 0, 0] })], [1.7, GUARD]),
  victim: C([0, RELAX], [.4, pose({ chest: [-.5, 0, 0], head: [-.7, 0, 0], lSh: [-.4, 0, -.6], rSh: [-.4, 0, .6], lKn: [.4, 0, 0], rKn: [.4, 0, 0], hy: -.08 })], [1.2, pose({ chest: [.3, 0, 0], head: [.6, 0, 0], lSh: [-.2, 0, -.3], rSh: [-.2, 0, .3], lKn: [1.6, 0, 0], rKn: [1.6, 0, 0], lHip: [-.8, 0, 0], rHip: [-.8, 0, 0], hy: -.4 })]),
  standoff: C([0, POSES.standoff]),
  kneelDie: C([0, GUARD], [.5, POSES.kneel], [1.6, pose({ ...POSES.kneel, spine: [.9, 0, 0], head: [.6, 0, 0], lSh: [.2, 0, -.2], rSh: [.2, 0, .2] })]),
};
K.dodge = K.roll;
const MOVESETS = {
  katana: { guard: 'GUARD', light: ['slash1', 'slash2', 'slash3', 'slash4'], heavy: 'heavy', dash: 'dash', air: 'plunge', thrust: 'thrust', hits: { slash1: [.12, .27], slash2: [.11, .25], slash3: [.24, .36], slash4: [.15, .31], heavy: [.48, .62], thrust: [.3, .42], dash: [.1, .24], plunge: [.12, .28] }, part: { slash1: 'head', slash2: 'chest', slash3: 'head', slash4: 'chest', heavy: 'head', thrust: 'chest', dash: 'chest', plunge: 'head' } },
  nodachi: { guard: 'GUARD2H', light: ['n1', 'n2'], heavy: 'nHeavy', dash: 'n1', air: 'n2', thrust: 'n2', hits: { n1: [.28, .46], n2: [.32, .48], nHeavy: [.56, .95] }, part: { n1: 'chest', n2: 'head', nHeavy: 'chest' } },
  spear: { guard: 'GUARD_SPEAR', light: ['y1', 'y2'], heavy: 'yHeavy', dash: 'y1', air: 'y1', thrust: 'y1', sweep: 'ySweep', hits: { y1: [.2, .32], y2: [.14, .44], yHeavy: [.52, .66], ySweep: [.26, .44] }, part: { y1: 'chest', y2: 'chest', yHeavy: 'chest', ySweep: 'leg' } },
  naginata: { guard: 'GUARD_SPEAR', light: ['ySweep', 'y1', 'y2'], heavy: 'yHeavy', dash: 'ySweep', air: 'y1', thrust: 'y1', hits: { y1: [.2, .32], y2: [.14, .44], yHeavy: [.52, .66], ySweep: [.26, .44] }, part: { y1: 'chest', y2: 'chest', yHeavy: 'chest', ySweep: 'leg' } },
  kanabo: { guard: 'GUARD2H', light: ['k1', 'k1'], heavy: 'kHeavy', dash: 'k1', air: 'kHeavy', thrust: 'k1', hits: { k1: [.36, .54], kHeavy: [.72, .9] }, part: { k1: 'chest', kHeavy: 'head' } },
  tanto: { guard: 'GUARD', light: ['t1', 't2', 't1', 't2'], heavy: 'thrust', dash: 't1', air: 'plunge', thrust: 't1', hits: { t1: [.08, .18], t2: [.08, .19], thrust: [.3, .42], plunge: [.12, .28] }, part: { t1: 'chest', t2: 'chest', thrust: 'chest', plunge: 'head' } },
  fists: { guard: 'GUARD_FIST', light: ['p1', 'p2', 'p1', 'p2'], heavy: 'p3', dash: 'p2', air: 'p3', thrust: 'p2', hits: { p1: [.06, .14], p2: [.08, .18], p3: [.24, .34] }, part: { p1: 'head', p2: 'head', p3: 'head' } },
};
const GUARDS = { GUARD, GUARD2H, GUARD_SPEAR, GUARD_FIST };
// procedural locomotion (from the original, extended)
function locoPose(ph, spd, guard, crouch, t, out) {
  const run = clamp(spd - 1, 0, 2) / 2, mv = clamp(spd, 0, 1);
  const p = copyPose(guard || RELAX, out);
  const amp = (.45 + run * .5) * mv, s = Math.sin(ph), c = Math.cos(ph);
  p.lHip[0] += -s * amp; p.rHip[0] += s * amp;
  p.lKn[0] += (.15 + Math.max(0, c) * (1.0 + run * .9)) * mv; p.rKn[0] += (.15 + Math.max(0, -c) * (1.0 + run * .9)) * mv;
  p.lAnk[0] += (s * .3 - .1) * mv; p.rAnk[0] += (-s * .3 - .1) * mv;
  p.hy += (Math.abs(c) * .05 - .035) * mv * (1 + run);
  p.spine[0] += run * .22 + (guard && guard !== RELAX ? .05 : 0); p.hips[1] += s * .12 * mv; p.chest[1] += -s * .18 * mv; p.head[0] -= run * .12;
  if (!guard || guard === RELAX) { p.lSh[0] += s * (.5 + run * .4) * mv; p.rSh[0] += -s * (.5 + run * .4) * mv; p.lEl[0] -= (.2 + run * 1.1) * mv; p.rEl[0] -= (.2 + run * 1.1) * mv; }
  else { p.rSh[0] += -s * .08 * mv; p.lSh[0] += -s * .08 * mv; if (run > .5) { p.rSh[0] = lerp(p.rSh[0], .4 + -s * .5, run - .5); p.rEl[0] = lerp(p.rEl[0], -.6, run - .5); p.rWr[0] = lerp(p.rWr[0], 1.5, run - .5); p.lSh[0] = lerp(p.lSh[0], s * .6, run - .5); p.lEl[0] = lerp(p.lEl[0], -1.2, run - .5); } }
  const br = Math.sin(t * 1.8) * (1 - mv); p.chest[0] += br * .025; p.lSh[2] -= br * .02; p.rSh[2] += br * .02; p.head[0] -= br * .015;
  if (crouch) { p.hy -= .32; p.lHip[0] -= .7; p.rHip[0] -= .7; p.lKn[0] += 1.1; p.rKn[0] += 1.1; p.lAnk[0] -= .4; p.rAnk[0] -= .4; p.spine[0] += .45; p.head[0] -= .3; }
  return p;
}
function swimPose(ph, spd, t, out) {
  const p = copyPose(SWIM, out); const s = Math.sin(ph), c = Math.cos(ph), mv = clamp(spd, .2, 1);
  p.hips[0] = -1.25 * mv - .1; p.spine[0] = .15; p.head[0] = -1.0 * mv; p.hy = -.9;
  p.lSh[0] = -2.2 + s * 1.2 * mv; p.rSh[0] = -2.2 - s * 1.2 * mv; p.lSh[2] = -.4 - Math.max(0, c) * .8; p.rSh[2] = .4 + Math.max(0, -c) * .8; p.lEl[0] = -.5 - Math.max(0, -s) * .8; p.rEl[0] = -.5 - Math.max(0, s) * .8;
  p.lHip[0] = s * .5 * mv; p.rHip[0] = -s * .5 * mv; p.lKn[0] = .3 + Math.max(0, s) * .6; p.rKn[0] = .3 + Math.max(0, -s) * .6;
  if (spd < .2) { p.hips[0] = -.2; p.head[0] = -.3; p.lSh[0] = -1.0 + s * .4; p.rSh[0] = -1.0 - s * .4; p.lSh[2] = -.9; p.rSh[2] = .9; p.lHip[0] = s * .4; p.rHip[0] = -s * .4; p.hy = -.75; }
  return p;
}
