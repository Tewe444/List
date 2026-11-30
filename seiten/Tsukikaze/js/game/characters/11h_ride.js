// =============================================================================
//  11h riding: animated mounting / dismounting (stirrup, leg swing), gait
//      dependent seat (walk sway, trot posting, gallop two-point), reins
// =============================================================================
(() => {
  const PR = Player.prototype; const _mountOn = PR.mountOn, _dismount = PR.dismount, _ride = PR.ride;
  const sideOf = h => V3(Math.cos(h.yaw), 0, -Math.sin(h.yaw));
  PR.mountOn = function (h) {
    const P = this; if (!h || !h.alive || P.mounting) return;
    const s = sideOf(h); const from = V3(h.pos.x - s.x * .9, 0, h.pos.z - s.z * .9); from.y = groundHeightFast(from.x, from.z, h.pos.y + 1);
    _mountOn.call(P, h); P.mounting = { t: 0, from, dur: .95 }; P.play('mount', 1); P.yaw = h.yaw;
  };
  PR.dismount = function () {
    const P = this, h = P.mount; if (!h) return; if (P.dismounting) return;
    if (h.speedNow > 3 || !h.alive) { _dismount.call(P); P.play('landRoll', 1.1); return; } // jump off a running horse
    P.dismounting = { t: 0, dur: .8, from: P.pos.clone() }; P.play('dismount', 1);
  };
  PR.ride = function (dt, ctl) {
    const P = this, h = P.mount; if (!h) return;
    if (P.mounting) { const M = P.mounting; M.t += dt / M.dur; const k = Math.min(1, M.t); const seat = h.seat(); const e = easeOut(k);
      P.pos.copy(M.from).lerp(seat, e); P.pos.y += Math.sin(k * Math.PI) * .45; P.yaw = h.yaw; h.vel && h.vel.multiplyScalar(.8);
      if (P.ch) PHYS.teleportChar(P.ch, P.pos.x, P.pos.y, P.pos.z); if (k >= 1) P.mounting = null; P.spd = 0; return; }
    if (P.dismounting) { const D = P.dismounting; D.t += dt / D.dur; const k = Math.min(1, D.t); const s = sideOf(h);
      const to = V3(h.pos.x - s.x * 1.2, 0, h.pos.z - s.z * 1.2); to.y = groundHeightFast(to.x, to.z, h.pos.y + 1);
      P.pos.copy(D.from).lerp(to, easeIn(k)); P.pos.y += Math.sin(k * Math.PI) * .25; P.yaw = h.yaw; if (h.vel) h.vel.multiplyScalar(.7);
      if (k >= 1) { P.dismounting = null; _dismount.call(P); } P.spd = 0; return; }
    _ride.call(P, dt, ctl);
  };
  // seat posture by gait: walk = hip sway, trot = rising trot, canter/gallop = forward two-point seat
  PR.ridePose = function (dt) {
    const P = this, h = P.mount; const sp = h.speedNow || 0; const out = P._rideOut || (P._rideOut = copyPose(RIDE, pose({})));
    if (P.mounting || P.dismounting) return RIDE;
    const gk = smoothstep(7, 12, sp); mixPose(RIDE, POSES.rideGallop, gk, out);
    const ph = h.gaitPh * TAU; const walk = 1 - smoothstep(1.5, 4.5, sp), trot = smoothstep(2, 4.5, sp) * (1 - gk);
    out.hips[2] += Math.sin(ph) * .06 * walk * Math.min(1, sp); out.spine[2] -= Math.sin(ph) * .04 * walk * Math.min(1, sp);
    out.hy += Math.max(0, Math.sin(ph * 2)) * .09 * trot; out.lKn[0] -= Math.max(0, Math.sin(ph * 2)) * .3 * trot; out.rKn[0] -= Math.max(0, Math.sin(ph * 2)) * .3 * trot;
    out.hy += Math.sin(ph * 2) * .025 * gk; out.chest[0] += Math.sin(ph * 2 + 1) * .05 * gk;
    // reins: hands follow the horse's head bob, lean into turns, look where you steer
    const rb = Math.sin(ph * 2 + .6) * (.05 + .08 * gk); out.rSh[0] += rb; out.lSh[0] += rb; out.rEl[0] -= rb * .5; out.lEl[0] -= rb * .5;
    const tl = clamp(h.turn || 0, -1, 1); out.spine[2] += tl * .12; out.chest[1] -= tl * .25; out.head[1] -= tl * .35;
    if (sp < .3) { const t = P.t || G.time; out.head[1] += Math.sin(t * .35) * .3; out.chest[1] += Math.sin(t * .35) * .08; out.rSh[0] += .15; out.lSh[0] += .15; }
    return out;
  };
})();
