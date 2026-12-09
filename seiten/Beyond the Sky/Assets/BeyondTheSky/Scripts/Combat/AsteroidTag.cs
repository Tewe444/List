using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>
    /// Ein Asteroid aus dem Streamer: kennt seine feste Nummer (aus Seed und Lage) und kann zerschossen werden.
    /// Zerstörte Asteroiden merkt sich der Streamer, damit sie nicht wieder auftauchen.
    /// </summary>
    public class AsteroidTag : MonoBehaviour, IDamageable
    {
        public long key;
        public float radius;
        private float _health = -1f;

        public float MaxHealth => 25f * radius + 40f;
        public float Health => _health < 0f ? MaxHealth : _health;
        public bool Destroyed { get; private set; }

        public void TakeDamage(float amount, Vector3 point)
        {
            if (Destroyed) return;
            if (_health < 0f) _health = MaxHealth;
            _health -= amount;
            if (_health <= 0f) Break();
        }

        private void Break()
        {
            Destroyed = true;
            var streamer = UniverseStreamer.Instance;
            if (streamer != null) streamer.MarkDestroyed(key);

            Vector3 p = transform.position;
            FxFlash.Spawn(p, new Color(1f, 0.55f, 0.25f) * 6f, radius * 0.6f, radius * 2.6f, 1.1f, null, radius * 10f);
            GameAudio.Play(radius > 25f ? Sfx.BigExplosion : Sfx.Explosion, p, 1f, Mathf.Clamp(1.25f - radius * 0.01f, 0.6f, 1.2f), 80f + radius * 4f);
            FxFlash.Spawn(p, new Color(1f, 0.9f, 0.7f) * 10f, radius * 0.3f, radius * 1.3f, 0.35f);

            // Brocken: dasselbe Gestein, kleiner, fliegt auseinander
            var mf = GetComponent<MeshFilter>();
            var mr = GetComponent<MeshRenderer>();
            if (Application.isPlaying && mf != null && mr != null)
            {
                int n = Mathf.Clamp(Mathf.RoundToInt(radius / 3f), 4, 10);
                var rng = new SeededRandom((ulong)key ^ 0xB10C5UL);
                for (int i = 0; i < n; i++)
                {
                    var go = new GameObject("Debris");
                    Vector3 dir = rng.OnUnitSphere();
                    go.transform.position = p + dir * radius * 0.5f;
                    go.transform.rotation = rng.Rotation();
                    go.transform.localScale = Vector3.one * radius * rng.Range(0.12f, 0.3f);
                    go.AddComponent<MeshFilter>().sharedMesh = mf.sharedMesh;
                    var r = go.AddComponent<MeshRenderer>();
                    r.sharedMaterial = mr.sharedMaterial;
                    r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
                    var d = go.AddComponent<Debris>();
                    d.velocity = dir * rng.Range(8f, 25f) + rng.OnUnitSphere() * 3f;
                    d.spin = rng.OnUnitSphere() * rng.Range(30f, 120f);
                    d.life = rng.Range(5f, 9f);
                }
            }
            CombatAssets.Kill(gameObject);
        }
    }
}
