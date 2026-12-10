using UnityEngine;
using UnityEngine.Rendering;

namespace BeyondTheSky
{
    /// <summary>
    /// Steuert die Atmosphäre des Weltraums: Skybox (Sterne, Milchstraße, Nebel), Sonne,
    /// die Erde in der Ferne und den Weltraumstaub. Richtungen und Farben kommen aus dem Seed.
    /// </summary>
    [DefaultExecutionOrder(-500)]
    public class SpaceEnvironment : MonoBehaviour
    {
        public Material skyboxMaterial;
        public Material dustMaterial;
        [Tooltip("Weltraumstaub um die Kamera (im Schiffsinneren aus).")]
        public bool showDust = true;
        public Light sun;
        public Transform cameraTransform;

        [Header("Erde")]
        [Tooltip("Scheinbarer Radius der Erde am Himmel in Grad.")]
        [Range(0.5f, 10f)] public float earthAngularRadius = 4.5f;
        [Tooltip("Minuten für eine Erdumdrehung (sichtbar beschleunigt).")]
        public float earthDayMinutes = 60f;
        [Range(0f, 40f)] public float earthAxisTilt = 23.4f;

        [Header("Himmel")]
        public float starBrightness = 1f;
        public float nebulaIntensity = 0.35f;
        public float milkyWayIntensity = 0.7f;

        [Header("Weltraumstaub")]
        public int dustParticles = 2500;
        public float dustBoxSize = 160f;
        [Tooltip("Ab dieser Geschwindigkeit (m/s) ist der Staub ausgeblendet.")]
        public float dustFadeSpeed = 600f;

        private Material _sky;
        private Material _dust;
        private Vector3 _earthDir;
        private Quaternion _earthTilt;
        private float _earthSpin;
        private DVec3 _lastCamWorld;
        private bool _hasLast;
        private float _speed;

        public Vector3 SunDirection { get; private set; }
        public Vector3 EarthDirection => _earthDir;

        private static readonly (Color a, Color b)[] NebulaPalettes =
        {
            (new Color(0.08f, 0.35f, 0.55f), new Color(0.55f, 0.1f, 0.38f)), // Blaugrün / Magenta
            (new Color(0.12f, 0.2f, 0.6f),   new Color(0.7f, 0.32f, 0.12f)),  // Blau / Orange
            (new Color(0.35f, 0.12f, 0.55f), new Color(0.1f, 0.45f, 0.5f)),   // Violett / Türkis
            (new Color(0.6f, 0.12f, 0.12f),  new Color(0.15f, 0.25f, 0.6f)),  // Rot / Blau
            (new Color(0.1f, 0.45f, 0.3f),   new Color(0.4f, 0.15f, 0.5f)),   // Grün / Purpur
        };

        private void Start()
        {
            if (cameraTransform == null && Camera.main != null) cameraTransform = Camera.main.transform;
            SetupSky();
            CreateDust();
        }

        /// <summary>Skybox-Material aus dem Seed einrichten (auch für Vorschaubilder im Editor).</summary>
        public void SetupSky()
        {
            if (skyboxMaterial != null)
            {
                _sky = new Material(skyboxMaterial) { name = "SpaceSkybox (Seed)" };
#if UNITY_WEBGL && !UNITY_EDITOR
                if (Application.isPlaying) MakeDome(); else RenderSettings.skybox = _sky;
#else
                RenderSettings.skybox = _sky;
#endif
            }
            ApplySeed(UniverseConfig.Seed);
            UpdateEarth();
        }

        /// <summary>
        /// Browser: Unitys Skybox liegt bei der Planeten-Kamera (Sichtweite 1 Mio.) so weit draußen,
        /// dass WebGL die meisten Würfelseiten wegschneidet. Stattdessen eine Kugel um die Kamera,
        /// die zuerst und ohne Tiefentest gezeichnet wird; Planeten malen danach darüber.
        /// </summary>
        private void MakeDome()
        {
            RenderSettings.skybox = null;
            Camera cam = null;
            foreach (Camera c in Camera.allCameras) if (c.name == "Scaled Space Camera") cam = c;
            if (cam == null) cam = Camera.main;
            if (cam == null) return;
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = Color.black;
            _sky.SetFloat("_Dome", 1f);
            _sky.SetFloat("_ZTest", (float)UnityEngine.Rendering.CompareFunction.Always);
            _sky.renderQueue = 1000;
            var go = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            go.name = "Himmelskugel";
            Destroy(go.GetComponent<Collider>());
            go.layer = cam.gameObject.layer;
            int scaled = PlanetSystem.ScaledLayer;
            if ((cam.cullingMask & (1 << go.layer)) == 0) go.layer = scaled;
            go.transform.SetParent(cam.transform, false);
            go.transform.localScale = Vector3.one * 200f; // weit hinter der Nahgrenze (1), weit vor der Ferngrenze
            var r = go.GetComponent<MeshRenderer>();
            r.sharedMaterial = _sky;
            r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            r.receiveShadows = false;
            // nie wegsortieren: die Planeten-Kamera stellt ihre Nahgrenze bis 500, die Kugel läge sonst "vor" dem Bild
            r.localBounds = new Bounds(Vector3.zero, Vector3.one * 50000f);
        }

        /// <summary>Würfelt Sonne, Erde, Milchstraße und Nebelfarben aus dem Seed.</summary>
        public void ApplySeed(ulong seed)
        {
            SkyLayout.Compute(seed, out Vector3 sunDir, out Vector3 earthDir);
            SunDirection = sunDir;
            _earthDir = earthDir;
            var rng = new SeededRandom(Hash.Combine(seed, 0x5C7B0DUL));
            _earthTilt = Quaternion.AngleAxis(earthAxisTilt, Vector3.Cross(Vector3.up, _earthDir).normalized + Vector3.right * 0.001f);
            _earthSpin = rng.Range(0f, 360f);

            Vector3 mwNormal = rng.OnUnitSphere();
            Vector3 gc = Vector3.Cross(mwNormal, rng.OnUnitSphere()).normalized;
            var palette = NebulaPalettes[rng.Range(0, NebulaPalettes.Length)];

            if (sun != null)
            {
                sun.transform.rotation = Quaternion.LookRotation(-sunDir);
                RenderSettings.sun = sun;
            }

            if (_sky != null)
            {
                _sky.SetVector("_SunDir", sunDir);
                _sky.SetVector("_EarthDir", _earthDir);
                _sky.SetFloat("_EarthRadius", earthAngularRadius * Mathf.Deg2Rad);
                _sky.SetVector("_MilkyNormal", mwNormal);
                _sky.SetVector("_GalacticCenter", gc);
                _sky.SetColor("_NebulaColorA", palette.a);
                _sky.SetColor("_NebulaColorB", palette.b);
                _sky.SetVector("_SeedOffset", new Vector3(rng.Range(0f, 500f), rng.Range(0f, 500f), rng.Range(0f, 500f)));
                _sky.SetInteger("_SeedHash", (int)(uint)(seed & 0x7FFFFFFF));
                _sky.SetFloat("_StarBrightness", starBrightness);
                _sky.SetFloat("_NebulaIntensity", nebulaIntensity);
                _sky.SetFloat("_MilkyWayIntensity", milkyWayIntensity);
            }

            // Umgebungslicht leicht in Nebelfarbe tönen
            RenderSettings.ambientMode = AmbientMode.Flat;
            RenderSettings.ambientLight = Color.Lerp(new Color(0.04f, 0.045f, 0.06f), (palette.a + palette.b) * 0.08f, 0.35f);
        }

        private void Update()
        {
            UpdateEarth();
            UpdateDust();
        }

        private void UpdateEarth()
        {
            if (_sky == null) return;
            float spinSpeed = 360f / Mathf.Max(1f, earthDayMinutes * 60f);
            _earthSpin += spinSpeed * Time.deltaTime;

            // Erde: Neigung × Drehung um die eigene Achse. Shader braucht Welt → Lokal.
            Quaternion surface = _earthTilt * Quaternion.Euler(0f, _earthSpin, 0f);
            Quaternion clouds = _earthTilt * Quaternion.Euler(0f, _earthSpin * 1.15f + 40f, 0f);
            _sky.SetMatrix("_EarthRotation", Matrix4x4.Rotate(Quaternion.Inverse(surface)));
            _sky.SetMatrix("_CloudRotation", Matrix4x4.Rotate(Quaternion.Inverse(clouds)));
        }

        // ---------- Staub ----------

        private void CreateDust()
        {
            if (dustMaterial == null || cameraTransform == null) return;
            _dust = new Material(dustMaterial) { name = "SpaceDust (Instanz)" };
            _dust.SetFloat("_BoxSize", dustBoxSize);

            var rng = new SeededRandom(Hash.Combine(UniverseConfig.Seed, 0xD057UL));
            int n = Mathf.Max(1, dustParticles);
            var verts = new Vector3[n * 4];
            var uvs = new Vector2[n * 4];
            var tris = new int[n * 6];
            Vector2[] corners = { new Vector2(0, 0), new Vector2(1, 0), new Vector2(1, 1), new Vector2(0, 1) };
            for (int i = 0; i < n; i++)
            {
                var p = new Vector3(rng.Value, rng.Value, rng.Value);
                for (int k = 0; k < 4; k++)
                {
                    verts[i * 4 + k] = p;
                    uvs[i * 4 + k] = corners[k];
                }
                tris[i * 6 + 0] = i * 4 + 0;
                tris[i * 6 + 1] = i * 4 + 1;
                tris[i * 6 + 2] = i * 4 + 2;
                tris[i * 6 + 3] = i * 4 + 0;
                tris[i * 6 + 4] = i * 4 + 2;
                tris[i * 6 + 5] = i * 4 + 3;
            }

            var mesh = new Mesh { name = "SpaceDust" };
            mesh.indexFormat = IndexFormat.UInt32;
            mesh.vertices = verts;
            mesh.uv = uvs;
            mesh.triangles = tris;
            // Die echten Positionen berechnet der Shader – Bounds groß genug, damit nichts weggeschnitten wird
            mesh.bounds = new Bounds(Vector3.zero, Vector3.one * dustBoxSize * 4f);

            var go = new GameObject("Space Dust");
            go.transform.SetParent(cameraTransform, false);
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            var mr = go.AddComponent<MeshRenderer>();
            mr.sharedMaterial = _dust;
            mr.shadowCastingMode = ShadowCastingMode.Off;
            mr.receiveShadows = false;
        }

        private void UpdateDust()
        {
            if (_dust == null || cameraTransform == null) return;

            DVec3 now = FloatingOrigin.ToWorld(cameraTransform.position);
            float dt = Mathf.Max(Time.deltaTime, 1e-4f);
            if (_hasLast) _speed = Mathf.Lerp(_speed, (float)((now - _lastCamWorld).Magnitude / dt), 0.2f);
            _lastCamWorld = now;
            _hasLast = true;

            DVec3 o = FloatingOrigin.Origin;
            double box = dustBoxSize;
            var offset = new Vector3((float)Mod(o.x, box), (float)Mod(o.y, box), (float)Mod(o.z, box));
            _dust.SetVector("_DustOffset", offset);
            _dust.SetFloat("_DustAlpha", showDust ? Mathf.Clamp01(1f - _speed / dustFadeSpeed) : 0f);
        }

        private static double Mod(double a, double m) => a - m * System.Math.Floor(a / m);
    }
}
