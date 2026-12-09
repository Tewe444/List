using System.Collections.Generic;
using UnityEngine;
using UnityEngine.InputSystem;

namespace BeyondTheSky
{
    /// <summary>
    /// Meteoritenschauer: Warnung mit Richtung, dann rasen eine halbe Minute lang glühende Brocken am Spieler vorbei.
    /// F10 löst sofort einen aus.
    /// </summary>
    public class MeteorShower : MonoBehaviour
    {
        public enum Phase { Idle, Warning, Active }

        public Material[] rockMaterials;
        public float minInterval = 240f, maxInterval = 480f;
        public float warningTime = 15f, duration = 28f, rate = 5f;

        public Phase State { get; private set; }
        public Vector3 Direction { get; private set; }
        public float PhaseLeft => Mathf.Max(0f, _phaseEnd - _clock);
        public int Spawned { get; private set; }

        private float _clock, _phaseEnd, _next, _spawnAcc;
        private SeededRandom _rng;
        private bool _hasRng;
        private static Mesh[] _meshes;

        private void Start()
        {
            _rng = new SeededRandom(UniverseConfig.Seed ^ 0x3E7E0UL);
            _hasRng = true;
            _next = _rng.Range(180f, 300f);
        }

        private void Update()
        {
            PlayerFleet fleet = PlayerFleet.Instance;
            if (fleet == null || fleet.Active == null) return;
            Keyboard kb = Keyboard.current;
            if (kb != null && !GameUI.Blocking && kb.f10Key.wasPressedThisFrame && State == Phase.Idle) Warn(fleet.Active, 5f);
            Step(Time.deltaTime, fleet.Active);
        }

        public void Warn(ShipController player, float lead)
        {
            if (!_hasRng) { _rng = new SeededRandom(UniverseConfig.Seed ^ 0x3E7E0UL); _hasRng = true; }
            GameAudio.Play2D(Sfx.Alarm, 0.6f);
            // Richtung: quer zur Flugrichtung, damit man ausweichen muss
            Vector3 d = _rng.OnUnitSphere();
            d = (d - player.transform.forward * Vector3.Dot(d, player.transform.forward) * 0.7f).normalized;
            Direction = d;
            State = Phase.Warning;
            _phaseEnd = _clock + lead;
        }

        /// <summary>Woher es kommt, in Worten (relativ zum Schiff).</summary>
        public static string Side(ShipController ship, Vector3 from)
        {
            Vector3 l = Quaternion.Inverse(ship.transform.rotation) * from;
            float ax = Mathf.Abs(l.x), ay = Mathf.Abs(l.y), az = Mathf.Abs(l.z);
            if (az >= ax && az >= ay) return l.z > 0 ? "von vorne" : "von hinten";
            if (ax >= ay) return l.x > 0 ? "von rechts" : "von links";
            return l.y > 0 ? "von oben" : "von unten";
        }

        public void Step(float dt, ShipController player)
        {
            _clock += dt;
            switch (State)
            {
                case Phase.Idle:
                    if (player.Cruise == ShipController.CruiseState.Off && _clock >= _next) Warn(player, warningTime);
                    break;
                case Phase.Warning:
                    if (_clock >= _phaseEnd)
                    {
                        State = Phase.Active;
                        _phaseEnd = _clock + duration;
                    }
                    break;
                case Phase.Active:
                    _spawnAcc += dt * rate;
                    while (_spawnAcc >= 1f)
                    {
                        _spawnAcc -= 1f;
                        SpawnMeteor(player);
                    }
                    if (_clock >= _phaseEnd)
                    {
                        State = Phase.Idle;
                        _next = _clock + _rng.Range(minInterval, maxInterval);
                        player.ShowMessage("Meteoritenschauer vorbei");
                    }
                    break;
            }
        }

        public Meteor SpawnMeteor(ShipController player)
        {
            if (_meshes == null)
            {
                _meshes = new Mesh[4];
                for (int i = 0; i < _meshes.Length; i++) _meshes[i] = AsteroidMeshBuilder.Build(UniverseConfig.Seed ^ 0x3E7EUL, i, 16);
            }
            float speed = _rng.Range(380f, 700f);
            // Zielpunkt rund um den Ort, an dem das Schiff gleich sein wird
            Vector3 aim = player.transform.position + player.Velocity * 3f + _rng.InsideUnitSphere() * 600f;
            Vector3 start = aim - Direction * speed * 4f;
            Material mat = rockMaterials != null && rockMaterials.Length > 0 ? rockMaterials[(int)(_rng.Value * rockMaterials.Length) % rockMaterials.Length] : null;
            Spawned++;
            return Meteor.Spawn(start, Direction * speed, _rng.Range(1.5f, 6f), _meshes[(int)(_rng.Value * _meshes.Length) % _meshes.Length], mat);
        }
    }

    /// <summary>Ein Meteor: glühender Kopf mit Schweif. Trifft Schiffe und Asteroiden, lässt sich abschießen.</summary>
    public class Meteor : MonoBehaviour, IDamageable
    {
        public static readonly List<Meteor> Active = new List<Meteor>();

        public Vector3 velocity;
        public float radius, life = 14f;
        private float _hp, _age;
        private static readonly Color Glow = new Color(1f, 0.45f, 0.12f) * 6f;

        public static Meteor Spawn(Vector3 pos, Vector3 velocity, float radius, Mesh mesh, Material mat)
        {
            var assets = CombatAssets.Instance;
            var go = new GameObject("Meteor");
            go.transform.SetPositionAndRotation(pos, Quaternion.LookRotation(velocity));
            go.transform.localScale = Vector3.one * radius;
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            var mr = go.AddComponent<MeshRenderer>();
            mr.sharedMaterial = mat;
            mr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            go.AddComponent<SphereCollider>().radius = 0.9f; // zum Abschießen
            var m = go.AddComponent<Meteor>();
            m.velocity = velocity;
            m.radius = radius;
            m._hp = 15f + radius * 8f;
            if (assets != null)
            {
                // Glut und Schweif (als gestreckte Leuchtform, die Floating Origin mitnimmt)
                GameObject head = assets.MakeGlow("Glut", Glow, Vector3.one * 1.5f);
                head.transform.SetParent(go.transform, false);
                GameObject tail = assets.MakeGlow("Schweif", Glow * 0.5f, new Vector3(0.9f, 0.9f, 14f));
                tail.transform.SetParent(go.transform, false);
                tail.transform.localPosition = new Vector3(0f, 0f, -7f);
            }
            Active.Add(m);
            return m;
        }

        private void OnDestroy() => Active.Remove(this);

        private void Update() => Step(Time.deltaTime);

        public void Step(float dt)
        {
            _age += dt;
            Vector3 p0 = transform.position;
            Vector3 move = velocity * dt;
            float dist = move.magnitude;
            // Eigene Kugel ignorieren: Strahl beginnt vor dem Meteor
            Vector3 dir = velocity.normalized;
            if (dist > 0f && Projectile.Cast(p0 + dir * radius, dir, dist, -1, out RaycastHit hit) && hit.collider.gameObject != gameObject)
            {
                Projectile.Damage(hit.collider, 25f + radius * 12f, hit.point);
                Explode(hit.point);
                return;
            }
            transform.position = p0 + move;
            if (_age > life) CombatAssets.Kill(gameObject);
        }

        public void TakeDamage(float amount, Vector3 point)
        {
            _hp -= amount;
            if (_hp <= 0f) Explode(transform.position);
        }

        private void Explode(Vector3 at)
        {
            FxFlash.Spawn(at, Glow, radius, radius * 5f, 0.6f, null, radius * 10f);
            GameAudio.Play(Sfx.Explosion, at, 0.8f, Random.Range(0.8f, 1.1f), 90f);
            CombatAssets.Kill(gameObject);
        }
    }
}
