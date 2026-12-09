using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace BeyondTheSky
{
    /// <summary>
    /// Verwaltet die Himmelskörper und zeichnet sie im "Scaled Space":
    /// Eine eigene Kamera sieht die Planeten im Maßstab 1:1000 (1 Einheit = 1 km), die
    /// Hauptkamera (Overlay) zeichnet alles Nahe darüber. So passen Planeten mit
    /// tausenden Kilometern Radius und Asteroiden in Metern ins selbe Bild.
    /// </summary>
    [DefaultExecutionOrder(1100)] // nach FloatingOrigin, damit die Positionen zum gerenderten Bild passen
    public class PlanetSystem : MonoBehaviour
    {
        public const double Scale = 1000.0;
        public const int ScaledLayer = 8;

        public static PlanetSystem Instance { get; private set; }

        public Camera mainCamera;
        public Camera scaledCamera;
        public Transform scaledRoot;
        public Material planetMaterial;
        public Material atmosphereMaterial;
        public Material ringMaterial;

        [Tooltip("Planeten, die kleiner als so viele Pixel (Radius) erscheinen, werden nicht gezeichnet – der Himmel bleibt frei.")]
        public float minVisiblePixels = 2.5f;

        [Tooltip("Näher als diese Höhe (Meter) kommt man nicht an eine Oberfläche heran.")]
        public double minAltitude = 15_000.0;

        [Tooltip("Asteroiden halten diesen Abstand (Meter) zu Planetenoberflächen.")]
        public double asteroidClearance = 40_000.0;

        private readonly List<PlanetData> _planets = new List<PlanetData>();
        private readonly List<PlanetData> _core = new List<PlanetData>();
        private readonly List<PlanetData> _scratch = new List<PlanetData>();
        private readonly HashSet<long> _loadedCells = new HashSet<long>();
        private readonly List<long> _cellsToDrop = new List<long>();
        private Mesh _sphere;
        private MaterialPropertyBlock _mpb;
        private Transform _focus;
        private bool _hasCell;
        private long _cx, _cy, _cz;

        public IReadOnlyList<PlanetData> Planets => _planets;

        /// <summary>Wechselt, um wen herum Planeten nachgeladen werden (Schiff oder freie Kamera).</summary>
        public void SetFocus(Transform focus) => _focus = focus;

        private void Awake()
        {
            Instance = this;
        }

        private void OnDestroy()
        {
            if (Instance == this) Instance = null;
        }

        public void Init(Transform focus)
        {
            Instance = this;
            _focus = focus;
            if (_sphere == null) _sphere = PlanetMesh.UnitSphere(96);
            if (_mpb == null) _mpb = new MaterialPropertyBlock();

            foreach (PlanetData p in _planets) DestroyVisual(p);
            _planets.Clear();
            _loadedCells.Clear();
            _hasCell = false;

            _core.Clear();
            _core.AddRange(PlanetGenerator.CorePlanets(UniverseConfig.Seed));
            foreach (PlanetData p in _core) AddPlanet(p);

            RefreshNow();
        }

        /// <summary>Zellen nachladen und Planeten positionieren – auch im Editor für Vorschaubilder.</summary>
        public void RefreshNow()
        {
            UpdateCells();
            PlaceAll();
        }

        private void Update()
        {
            if (_focus == null) return;
            UpdateCells();
        }

        private void LateUpdate()
        {
            if (_focus == null) return;
            KeepFocusAboveSurface();
            PlaceAll();
        }

        // ---------- Großzellen mit kleinen Planeten ----------

        private void UpdateCells()
        {
            if (_focus == null) return;
            DVec3 w = FloatingOrigin.ToWorld(_focus.position);
            long cx = (long)System.Math.Floor(w.x / PlanetGenerator.CellSize);
            const long cy = 0; // Planeten liegen in einer flachen Scheibe
            long cz = (long)System.Math.Floor(w.z / PlanetGenerator.CellSize);
            if (_hasCell && cx == _cx && cy == _cy && cz == _cz) return;
            _hasCell = true;
            _cx = cx; _cy = cy; _cz = cz;

            var wanted = new HashSet<long>();
            // ±4 Zonen (ca. 900.000 km): auch ferne große Planeten sind sichtbar
            for (long x = cx - 4; x <= cx + 4; x++)
            for (long y = cy; y <= cy; y++)
            for (long z = cz - 4; z <= cz + 4; z++)
            {
                long key = PlanetGenerator.CellKey(x, y, z);
                wanted.Add(key);
                if (_loadedCells.Contains(key)) continue;
                _loadedCells.Add(key);
                _scratch.Clear();
                PlanetGenerator.CellPlanets(UniverseConfig.Seed, x, y, z, _core, _scratch);
                foreach (PlanetData p in _scratch) AddPlanet(p);
            }

            _cellsToDrop.Clear();
            foreach (long key in _loadedCells)
                if (!wanted.Contains(key)) _cellsToDrop.Add(key);
            foreach (long key in _cellsToDrop)
            {
                _loadedCells.Remove(key);
                for (int i = _planets.Count - 1; i >= 0; i--)
                {
                    if (_planets[i].cellKey != key) continue;
                    DestroyVisual(_planets[i]);
                    _planets.RemoveAt(i);
                }
            }
        }

        // ---------- Darstellung ----------

        private void AddPlanet(PlanetData p)
        {
            _planets.Add(p);
            if (planetMaterial == null) return;

            p.surface = new GameObject($"Planet {p.name}");
            p.surface.layer = ScaledLayer;
            p.surface.transform.SetParent(scaledRoot, false);
            p.surface.transform.localRotation = p.rotation;
            p.surface.AddComponent<MeshFilter>().sharedMesh = _sphere;
            var mr = p.surface.AddComponent<MeshRenderer>();
            mr.sharedMaterial = planetMaterial;
            mr.shadowCastingMode = ShadowCastingMode.Off;
            mr.receiveShadows = false;

            var mpb = new MaterialPropertyBlock();
            mpb.SetColor("_ColorA", p.colorA);
            mpb.SetColor("_ColorB", p.colorB);
            mpb.SetColor("_ColorC", p.colorC);
            mpb.SetFloat("_PlanetType", (float)p.type);
            mpb.SetVector("_NoiseOffset", p.noiseOffset);
            mpb.SetFloat("_Relief", p.relief);
            mpb.SetFloat("_CraterAmount", p.craterAmount);
            mpb.SetColor("_AtmoColor", p.atmosphereColor);
            mpb.SetFloat("_AtmoStrength", p.hasAtmosphere ? 1f : 0f);
            mpb.SetVector("_Feature1", p.feature1);
            mpb.SetVector("_Feature2", p.feature2);
            mpb.SetVector("_Feature3", p.feature3);
            mpb.SetVector("_CanyonNormal", p.canyonNormal);
            mpb.SetVector("_CanyonDir", p.canyonDir);
            mr.SetPropertyBlock(mpb);

            if (p.hasAtmosphere && atmosphereMaterial != null)
            {
                p.atmosphere = new GameObject("Atmosphere");
                p.atmosphere.layer = ScaledLayer;
                p.atmosphere.transform.SetParent(p.surface.transform, false);
                p.atmosphere.AddComponent<MeshFilter>().sharedMesh = _sphere;
                var ar = p.atmosphere.AddComponent<MeshRenderer>();
                ar.sharedMaterial = atmosphereMaterial;
                ar.shadowCastingMode = ShadowCastingMode.Off;
                ar.receiveShadows = false;
                var apb = new MaterialPropertyBlock();
                apb.SetColor("_AtmoColor", p.atmosphereColor);
                apb.SetFloat("_AtmoStrength", 1.3f);
                apb.SetFloat("_AtmoHeight", p.atmosphereHeight);
                ar.SetPropertyBlock(apb);
            }

            if (p.hasRings && ringMaterial != null)
            {
                p.ring = new GameObject("Rings");
                p.ring.layer = ScaledLayer;
                p.ring.transform.SetParent(p.surface.transform, false);
                p.ring.AddComponent<MeshFilter>().sharedMesh = PlanetMesh.Ring(p.ringInner, p.ringOuter);
                var rr = p.ring.AddComponent<MeshRenderer>();
                rr.sharedMaterial = ringMaterial;
                rr.shadowCastingMode = ShadowCastingMode.Off;
                rr.receiveShadows = false;
                var rpb = new MaterialPropertyBlock();
                rpb.SetColor("_RingColorA", p.ringColorA);
                rpb.SetColor("_RingColorB", p.ringColorB);
                rpb.SetFloat("_RingSeed", p.ringSeed);
                rpb.SetFloat("_Opacity", 0.85f);
                rr.SetPropertyBlock(rpb);
            }
        }

        private static void DestroyVisual(PlanetData p)
        {
            if (p.surface == null) return;
            if (Application.isPlaying) Destroy(p.surface);
            else DestroyImmediate(p.surface);
            p.surface = null;
            p.atmosphere = null;
            p.ring = null;
        }

        private void PlaceAll()
        {
            if (mainCamera == null || scaledCamera == null) return;
            DVec3 cam = FloatingOrigin.ToWorld(mainCamera.transform.position);

            if (scaledRoot != null)
            {
                scaledRoot.position = Vector3.zero;
                scaledRoot.rotation = Quaternion.identity;
            }
            scaledCamera.transform.SetPositionAndRotation(Vector3.zero, mainCamera.transform.rotation);
            scaledCamera.fieldOfView = mainCamera.fieldOfView;

            double nearest = double.MaxValue;
            // Pixel pro Radiant (für die Sichtbarkeits-Schwelle)
            float pixelsPerRadian = scaledCamera.pixelHeight * 0.5f / Mathf.Tan(scaledCamera.fieldOfView * 0.5f * Mathf.Deg2Rad);
            foreach (PlanetData p in _planets)
            {
                double centerDist = DVec3.Distance(p.position, cam);
                double surfaceDist = centerDist - p.radius;
                if (surfaceDist < nearest) nearest = surfaceDist;
                if (p.surface == null) continue;

                // Winzige, weit entfernte Planeten nicht als Punkte an den Himmel malen
                float pixels = (float)(p.OuterRadius / System.Math.Max(centerDist, 1.0)) * pixelsPerRadian;
                bool visible = pixels >= minVisiblePixels;
                if (p.surface.activeSelf != visible) p.surface.SetActive(visible);
                if (!visible) continue;

                Vector3 pos = ((p.position - cam) / Scale).ToVector3();
                float r = (float)(p.radius / Scale);
                p.surface.transform.localPosition = pos;
                p.surface.transform.localScale = Vector3.one * r;
                var center = new Vector4(pos.x, pos.y, pos.z, r);
                SetCenter(p.atmosphere, center);
                SetCenter(p.ring, center);
            }

            // Nahebene an den Abstand zur nächsten Oberfläche anpassen (bessere Tiefengenauigkeit)
            float near = (float)(nearest / Scale * 0.3);
            scaledCamera.nearClipPlane = Mathf.Clamp(near, 0.05f, 500f);
            scaledCamera.farClipPlane = 3_000_000f;
        }

        private void SetCenter(GameObject go, Vector4 center)
        {
            if (go == null) return;
            var mr = go.GetComponent<MeshRenderer>();
            mr.GetPropertyBlock(_mpb);
            _mpb.SetVector("_PlanetCenter", center);
            mr.SetPropertyBlock(_mpb);
        }

        private void KeepFocusAboveSurface()
        {
            DVec3 w = FloatingOrigin.ToWorld(_focus.position);
            foreach (PlanetData p in _planets)
            {
                DVec3 rel = w - p.position;
                double d = rel.Magnitude;
                double min = p.radius + minAltitude;
                if (d >= min || d < 1.0) continue;
                DVec3 pushed = p.position + rel / d * min;
                _focus.position = FloatingOrigin.ToLocal(pushed);
                w = pushed;
            }
        }

        // ---------- Abfragen für andere Systeme ----------

        /// <summary>Liegt der Punkt innerhalb eines Planeten (plus Abstand)?</summary>
        public bool IsBlocked(DVec3 p, double margin)
        {
            foreach (PlanetData planet in _planets)
                if (planet.DistanceToSurface(p) < margin) return true;
            return false;
        }

        public PlanetData Nearest(DVec3 p, out double surfaceDistance)
        {
            PlanetData best = null;
            surfaceDistance = double.MaxValue;
            foreach (PlanetData planet in _planets)
            {
                double d = planet.DistanceToSurface(p);
                if (d < surfaceDistance) { surfaceDistance = d; best = planet; }
            }
            return best;
        }
    }
}
