using System.Collections.Generic;
using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>
    /// Geschoss (Laser, Plasma, Rakete). Prüft pro Schritt die Strecke per Strahl, damit es bei hohem Tempo
    /// nichts durchschlägt. Raketen suchen ihr Ziel selbst.
    /// </summary>
    public class Projectile : MonoBehaviour
    {
        public static readonly List<Projectile> Active = new List<Projectile>();
        public const int HitMask = 1 | (1 << ShipController.ShipLayer); // Asteroiden, Meteore, Schiffe
        private static readonly RaycastHit[] _hits = new RaycastHit[16];
        public int team = -1; // -1 = trifft alles

        /// <summary>Nächster Treffer entlang eines Strahls, der kein Schiff des eigenen Teams ist.</summary>
        public static bool Cast(Vector3 from, Vector3 dir, float dist, int team, out RaycastHit best)
        {
            best = default;
            int n = Physics.RaycastNonAlloc(from, dir, _hits, dist, HitMask, QueryTriggerInteraction.Ignore);
            bool found = false;
            for (int i = 0; i < n; i++)
            {
                if (!Hostile(_hits[i].collider, team)) continue;
                if (!found || _hits[i].distance < best.distance) { best = _hits[i]; found = true; }
            }
            return found;
        }

        /// <summary>Darf ein Schuss dieses Teams diesen Collider treffen?</summary>
        public static bool Hostile(Collider c, int team)
        {
            if (team < 0) return true;
            var h = c.GetComponentInParent<ShipHealth>();
            return h == null || h.team != team;
        }

        public WeaponType type;
        public Vector3 velocity;
        public float damage, splash, life;
        public Color color;
        public Transform target;
        private float _age;
        private float _speedRel;
        private Vector3 _baseVelocity;

        public static Projectile Spawn(WeaponType type, Vector3 pos, Vector3 dir, Vector3 shipVelocity, Transform target,
            int team = -1, float damageScale = 1f, Color tint = default)
        {
            var assets = CombatAssets.Instance;
            if (assets == null) return null;
            WeaponStats s = Weapons.Get(type);
            Vector3 scale = type == WeaponType.Laser ? new Vector3(0.35f, 0.35f, 9f)
                : type == WeaponType.Plasma ? new Vector3(1.6f, 1.6f, 3.2f)
                : new Vector3(0.5f, 0.5f, 2.2f);
            if (tint.maxColorComponent > 0f) s.color = tint;
            GameObject go = assets.MakeGlow(type.ToString(), s.color, scale);
            go.transform.SetPositionAndRotation(pos, Quaternion.LookRotation(dir));
            var p = go.AddComponent<Projectile>();
            p.type = type;
            p.damage = s.damage * damageScale;
            p.team = team;
            p.splash = s.splash;
            p.color = s.color;
            p.target = target;
            p._baseVelocity = shipVelocity;
            if (type == WeaponType.Missile)
            {
                p._speedRel = 80f;
                p.velocity = shipVelocity + dir * p._speedRel;
                p.life = s.range / s.speed + 2f;
            }
            else
            {
                p.velocity = shipVelocity + dir * s.speed;
                p.life = s.range / s.speed;
            }
            Active.Add(p);
            return p;
        }

        private void OnDestroy() => Active.Remove(this);

        private void Update() => Step(Time.deltaTime);

        public void Step(float dt)
        {
            _age += dt;
            if (type == WeaponType.Missile) Steer(dt);

            Vector3 p0 = transform.position;
            Vector3 move = velocity * dt;
            float dist = move.magnitude;
            if (dist > 0f && Cast(p0, move / dist, dist, team, out RaycastHit hit))
            {
                Impact(hit.point, hit.collider);
                return;
            }
            transform.position = p0 + move;
            if (velocity.sqrMagnitude > 1f) transform.rotation = Quaternion.LookRotation(velocity);
            if (_age >= life)
            {
                if (type == WeaponType.Missile) Impact(transform.position, null);
                else CombatAssets.Kill(gameObject);
            }
        }

        private void Steer(float dt)
        {
            WeaponStats s = Weapons.Get(WeaponType.Missile);
            _speedRel = Mathf.Min(s.speed, _speedRel + 420f * dt);
            Vector3 dir = velocity - _baseVelocity;
            dir = dir.sqrMagnitude > 0.01f ? dir.normalized : transform.forward;
            if (target != null && _age > 0.25f)
            {
                Vector3 to = (target.position - transform.position).normalized;
                dir = Vector3.RotateTowards(dir, to, Mathf.Deg2Rad * 140f * dt, 0f);
            }
            velocity = _baseVelocity + dir * _speedRel;
        }

        private void Impact(Vector3 point, Collider direct)
        {
            if (direct != null) Damage(direct, damage, point);
            if (splash > 0f)
            {
                foreach (Collider c in Physics.OverlapSphere(point, splash, HitMask, QueryTriggerInteraction.Ignore))
                {
                    if (c == direct || !Hostile(c, team)) continue;
                    float d = Vector3.Distance(c.ClosestPoint(point), point);
                    Damage(c, damage * 0.6f * (1f - Mathf.Clamp01(d / splash)), point);
                }
            }
            float size = type == WeaponType.Missile ? 30f : type == WeaponType.Plasma ? 12f : 4f;
            if (type == WeaponType.Missile) GameAudio.Play(Sfx.Explosion, point, 0.9f, Random.Range(0.85f, 1f), 120f);
            else if (type == WeaponType.Plasma) GameAudio.Play(Sfx.Explosion, point, 0.5f, 1.35f, 60f);
            else GameAudio.Play(Sfx.Hull, point, 0.2f, 1.5f, 25f);
            FxFlash.Spawn(point, color, size * 0.2f, size, type == WeaponType.Laser ? 0.18f : 0.5f, null, type == WeaponType.Laser ? 0f : size * 4f);
            CombatAssets.Kill(gameObject);
        }

        public static void Damage(Collider c, float amount, Vector3 point)
        {
            if (amount <= 0f) return;
            var d = c.GetComponentInParent<IDamageable>();
            d?.TakeDamage(amount, point);
        }
    }
}
