using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace BeyondTheSky
{
    /// <summary>
    /// Lädt die Sektoren rund um den Fokus und entlädt die, die zu weit weg sind.
    /// Pro Frame wird höchstens ein Sektor gebaut, damit es nicht ruckelt.
    /// </summary>
    public class UniverseStreamer : MonoBehaviour
    {
        private readonly Dictionary<SectorCoord, GameObject> _loaded = new Dictionary<SectorCoord, GameObject>();
        private readonly List<SectorCoord> _queue = new List<SectorCoord>();
        private readonly List<SectorCoord> _toUnload = new List<SectorCoord>();
        private readonly List<SectorGenerator.AsteroidSpawn> _spawns = new List<SectorGenerator.AsteroidSpawn>();

        private AsteroidLibrary _library;
        private Transform _focus;
        private SectorCoord _center;
        private bool _hasCenter;

        public int LoadedCount => _loaded.Count;
        public int PendingCount => _queue.Count;
        public SectorCoord CurrentSector => _center;
        public int AsteroidCount { get; private set; }

        public void SetFocus(Transform focus) => _focus = focus;
        public AsteroidLibrary Library => _library;

        public static UniverseStreamer Instance { get; private set; }
        private readonly HashSet<long> _destroyed = new HashSet<long>();
        public int DestroyedCount => _destroyed.Count;
        public IEnumerable<long> DestroyedKeys => _destroyed;

        private void Awake() => Instance = this;

        /// <summary>Zerstörter Asteroid kommt beim Nachladen nicht wieder.</summary>
        public void MarkDestroyed(long key) => _destroyed.Add(key);

        /// <summary>Feste Nummer eines Asteroiden aus Sektor und Lage (gleich bei jedem Laden).</summary>
        public static long AsteroidKey(SectorCoord c, Vector3 localPosition)
        {
            ulong h = Hash.Of(0xA5D1UL, c.x, c.y, c.z);
            h = Hash.Combine(h, (ulong)Mathf.RoundToInt(localPosition.x * 4f));
            h = Hash.Combine(h, (ulong)Mathf.RoundToInt(localPosition.y * 4f));
            h = Hash.Combine(h, (ulong)Mathf.RoundToInt(localPosition.z * 4f));
            return (long)h;
        }

        [Tooltip("Ab diesem Tempo (m/s) werden keine neuen Asteroiden-Sektoren gebaut – sie würden ohnehin nur vorbeiblitzen.")]
        public float pauseAboveSpeed = 15000f;
        [Tooltip("So viel Platz bleibt beim Nachladen um den Spieler frei (m), damit nichts im Schiff entsteht.")]
        public float focusClearance = 150f;

        [Tooltip("So viele Millisekunden pro Bild dürfen für das Bauen neuer Sektoren verwendet werden.")]
        public float buildBudgetMs = 4f;

        private DVec3 _lastFocusWorld;
        private bool _hasLastFocus;
        private Vector3 _velocity;
        private readonly System.Diagnostics.Stopwatch _watch = new System.Diagnostics.Stopwatch();

        /// <summary>Wird gerade wegen hohen Tempos nichts nachgeladen?</summary>
        public bool Paused { get; private set; }

        public void Init(AsteroidLibrary library, Transform focus)
        {
            _library = library;
            _focus = focus;
            _hasCenter = false;
        }

        private void Update()
        {
            if (_library == null || _focus == null) return;

            DVec3 focusWorld = FloatingOrigin.ToWorld(_focus.position);
            float speed = _hasLastFocus && Time.deltaTime > 0f ? (float)(DVec3.Distance(focusWorld, _lastFocusWorld) / Time.deltaTime) : 0f;
            if (_hasLastFocus && Time.deltaTime > 0f)
                _velocity = Vector3.Lerp(_velocity, (focusWorld - _lastFocusWorld).ToVector3() / Time.deltaTime, 0.2f);
            _lastFocusWorld = focusWorld;
            _hasLastFocus = true;
            bool wasPaused = Paused;
            Paused = speed > pauseAboveSpeed;
            if (wasPaused && !Paused) _hasCenter = false; // nach dem schnellen Flug alles neu einplanen

            SectorCoord center = SectorCoord.FromWorld(focusWorld);
            if (!_hasCenter || !center.Equals(_center))
            {
                _center = center;
                _hasCenter = true;
                Refresh();
            }

            if (Paused) _queue.Clear();
            // Mehrere Sektoren pro Bild, bis das Zeitbudget aufgebraucht ist (mindestens einer)
            _watch.Restart();
            int done = 0;
            while (_queue.Count > 0 && (done == 0 || _watch.Elapsed.TotalMilliseconds < buildBudgetMs))
            {
                SectorCoord next = _queue[0];
                _queue.RemoveAt(0);
                if (_loaded.ContainsKey(next)) continue;
                Build(next);
                done++;
            }
        }

        private void Refresh()
        {
            int r = UniverseConfig.StreamRadius;
            long keep = (long)(r * r) + 1;          // kugelförmiger Ladebereich
            long unloadBeyond = (long)((r + 1) * (r + 1)) + 1; // etwas Luft, damit es an Grenzen nicht flackert

            _queue.Clear();
            for (int dx = -r; dx <= r; dx++)
            for (int dy = -r; dy <= r; dy++)
            for (int dz = -r; dz <= r; dz++)
            {
                if (dx * dx + dy * dy + dz * dz > keep) continue;
                var c = new SectorCoord(_center.x + dx, _center.y + dy, _center.z + dz);
                if (!_loaded.ContainsKey(c)) _queue.Add(c);
            }
            // Zuerst, was in Flugrichtung liegt: Abstand zu dem Punkt, an dem man in ~1,5 s ist
            Vector3 ahead = Vector3.ClampMagnitude(_velocity * 1.5f, (float)(UniverseConfig.SectorSize * r));
            DVec3 aim = _center.Center + new DVec3(ahead.x, ahead.y, ahead.z);
            _queue.Sort((a, b) => DVec3.Distance(a.Center, aim).CompareTo(DVec3.Distance(b.Center, aim)));

            _toUnload.Clear();
            foreach (var kv in _loaded)
                if (kv.Key.SqrDistance(_center) > unloadBeyond) _toUnload.Add(kv.Key);

            foreach (SectorCoord c in _toUnload)
            {
                GameObject go = _loaded[c];
                AsteroidCount -= go.transform.childCount;
                Destroy(go);
                _loaded.Remove(c);
            }
        }

        private void Build(SectorCoord c)
        {
            var root = new GameObject($"Sector {c}");
            root.transform.position = FloatingOrigin.ToLocal(c.Min);
            _loaded[c] = root;

            SectorGenerator.Generate(UniverseConfig.Seed, c, _library.MeshCount, _library.MaterialCount, _spawns);

            // Keine Asteroiden in oder direkt über Planeten
            PlanetSystem planets = PlanetSystem.Instance;
            if (planets != null && planets.IsBlocked(c.Center, UniverseConfig.SectorSize + planets.asteroidClearance))
                _spawns.Clear();

            // Nicht direkt am Spieler entstehen lassen (z. B. nach dem Abbremsen aus dem Reiseflug)
            Vector3 focusLocal = _focus.position - root.transform.position;
            for (int i = _spawns.Count - 1; i >= 0; i--)
            {
                float keepOut = focusClearance + _spawns[i].radius;
                if ((_spawns[i].localPosition - focusLocal).sqrMagnitude < keepOut * keepOut) _spawns.RemoveAt(i);
            }

            int built = 0;
            for (int i = 0; i < _spawns.Count; i++)
            {
                SectorGenerator.AsteroidSpawn s = _spawns[i];
                long key = AsteroidKey(c, s.localPosition);
                if (_destroyed.Contains(key)) continue;
                built++;
                var go = new GameObject("Asteroid");
                go.transform.SetParent(root.transform, false);
                go.transform.localPosition = s.localPosition;
                go.transform.localRotation = s.rotation;
                go.transform.localScale = Vector3.one * s.radius;

                go.AddComponent<MeshFilter>().sharedMesh = _library.meshes[s.meshIndex];
                var mr = go.AddComponent<MeshRenderer>();
                if (_library.MaterialCount > 0) mr.sharedMaterial = _library.materials[s.materialIndex % _library.MaterialCount];
                // Kleine Brocken werfen keine Schatten – spart viel Leistung
                mr.shadowCastingMode = s.radius > 25f ? ShadowCastingMode.On : ShadowCastingMode.Off;

                var col = go.AddComponent<SphereCollider>();
                col.radius = 0.8f;
                var tag = go.AddComponent<AsteroidTag>();
                tag.key = key;
                tag.radius = s.radius;

                if (s.spinSpeed > 0f)
                {
                    var spin = go.AddComponent<Spinner>();
                    spin.axis = s.spinAxis;
                    spin.degreesPerSecond = s.spinSpeed;
                }
            }
            AsteroidCount += built;
        }
    }
}
