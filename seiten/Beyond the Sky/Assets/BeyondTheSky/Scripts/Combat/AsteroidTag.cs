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
            var mf = GetComponent<MeshFilter>();
            var mr = GetComponent<MeshRenderer>();
            AsteroidBlast.Spawn(p, radius, (ulong)key ^ 0xB10C5UL, mf != null ? mf.sharedMesh : null, mr != null ? mr.sharedMaterial : null);
            CombatAssets.Kill(gameObject);
        }
    }
}
