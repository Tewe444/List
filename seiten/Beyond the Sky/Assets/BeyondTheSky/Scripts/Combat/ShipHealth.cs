using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>Schild und Hülle eines Schiffs. Der Schild lädt sich nach kurzer Pause wieder auf.</summary>
    public class ShipHealth : MonoBehaviour, IDamageable
    {
        public const int PlayerTeam = 0, EnemyTeam = 1;

        public int team = PlayerTeam;
        public float maxShield = 120f, maxHull = 150f;
        public float shieldRegen = 15f, regenDelay = 4f;
        [Tooltip("Größe der Explosion (m).")]
        public float size = 15f;
        public float shield = 120f, hull = 150f;

        public bool Dead { get; private set; }
        public float LastHitTime { get; private set; } = -100f;
        public event System.Action<ShipHealth> Died;

        /// <summary>Gesamter erlittener Schaden (für Anzeige und Tests).</summary>
        public float TotalDamage { get; private set; }

        private ShipController _ship;
        private float _clock;
        private bool _bound;

        private void OnEnable() => Bind();

        /// <summary>Aufprall-Schaden anschließen (läuft auch ohne Play-Modus, z. B. in Tests).</summary>
        public void Bind()
        {
            if (_bound) return;
            _ship = GetComponent<ShipController>();
            if (_ship != null) _ship.Impacted += OnImpact;
            _bound = true;
        }

        private void OnDisable()
        {
            if (_ship != null) _ship.Impacted -= OnImpact;
            _bound = false;
        }

        private void OnImpact(float speed)
        {
            // Leichtes Anstoßen ist harmlos, schnelle Zusammenstöße tun weh
            float dmg = Mathf.Max(0f, speed - 12f) * 2.5f;
            if (dmg > 0f) TakeDamage(dmg, transform.position);
        }

        private void Update() => Tick(Time.deltaTime);

        public void Tick(float dt)
        {
            _clock += dt;
            if (!Dead && _clock - LastHitTime > regenDelay && shield < maxShield)
                shield = Mathf.Min(maxShield, shield + shieldRegen * dt);
        }

        public void TakeDamage(float amount, Vector3 point)
        {
            if (Dead || amount <= 0f) return;
            LastHitTime = _clock;
            TotalDamage += amount;
            float absorbed = Mathf.Min(shield, amount);
            shield -= absorbed;
            float rest = amount - absorbed;
            if (absorbed > 0f) FxFlash.Spawn(point, new Color(0.3f, 0.7f, 1f) * 4f, 1f, 4f + absorbed * 0.05f, 0.25f);
            if (_clock - _lastSound > 0.09f)
            {
                _lastSound = _clock;
                float loud = Mathf.Clamp(0.25f + amount / 80f, 0.25f, 1f);
                if (rest > 0f) GameAudio.Play(Sfx.Hull, point, loud, Random.Range(0.85f, 1.1f), 50f);
                else GameAudio.Play(Sfx.Shield, point, loud * 0.8f, Random.Range(0.95f, 1.15f), 50f);
            }
            if (rest > 0f)
            {
                hull -= rest;
                FxFlash.Spawn(point, new Color(1f, 0.5f, 0.15f) * 6f, 0.5f, 3f, 0.3f);
            }
            if (hull <= 0f) Die();
        }

        private float _lastSound = -1f;

        public void Die()
        {
            if (Dead) return;
            GameAudio.Play(Sfx.BigExplosion, transform.position, 1f, size > 20f ? 0.75f : 1f, 150f + size * 6f);
            Dead = true;
            hull = 0f;
            shield = 0f;
            Vector3 p = transform.position;
            FxFlash.Spawn(p, new Color(1f, 0.55f, 0.2f) * 7f, size * 0.4f, size * 3f, 1.4f, null, size * 12f);
            FxFlash.Spawn(p, new Color(1f, 0.95f, 0.8f) * 12f, size * 0.3f, size * 1.4f, 0.4f);
            if (Application.isPlaying)
            {
                var rng = new SeededRandom((ulong)(Time.frameCount + 1) * 0x9E3779B9UL ^ 0xD1EUL);
                for (int i = 0; i < 8; i++)
                {
                    Vector3 d = rng.OnUnitSphere();
                    FxFlash f = FxFlash.Spawn(p + d * size * 0.4f, new Color(1f, 0.7f, 0.3f) * 5f, size * 0.1f, size * 0.6f, rng.Range(0.6f, 1.4f));
                    if (f != null) f.gameObject.AddComponent<Debris>().velocity = d * rng.Range(20f, 60f);
                }
            }
            Died?.Invoke(this);
        }

        public void Repair()
        {
            Dead = false;
            shield = maxShield;
            hull = maxHull;
        }
    }
}
