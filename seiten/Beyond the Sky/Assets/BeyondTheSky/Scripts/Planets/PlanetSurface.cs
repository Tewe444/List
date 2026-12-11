using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>
    /// Gelände eines Planeten rund um den Landeplatz (0, 0, 0): Hügel aus Rauschen, Farben aus dem Planeten.
    /// Das Gitter wird zum Rand hin gröber, und der Boden fällt nach außen ab (künstliche Krümmung),
    /// damit der Rand hinter dem Horizont verschwindet.
    /// </summary>
    public static class PlanetSurface
    {
        public const float Extent = 12000f;       // halbe Kantenlänge (m)
        public const float CurveRadius = 50000f;  // künstliche Krümmung
        private const int Cells = 254;            // 255² Eckpunkte passen gerade in 16-Bit-Indizes
        private const float CenterShare = 0.05f;  // Mitte ca. 5 m fein, Rand grob  // Anteil der linearen Verteilung (Mitte fein, Rand grob)

        public struct Noise
        {
            public float ox, oz, relief, pad;
            public float bias;     // Gelände außerhalb des Landeplatzes anheben/absenken (Inseln im Meer)
            public float dunes;    // Dünen (Wüste)
            public int liquid;     // -1 nichts, 0 Wasser, 1 Lava, 2 Eis
            public float sea;      // Höhe der Flüssigkeit
        }

        /// <summary>Material der Meeres-/Lava-/Eisfläche (zum Aufräumen).</summary>
        public static Material LiquidMaterial { get; private set; }
        private static Mesh _liquidMesh;

        public static Noise MakeNoise(PlanetData p)
        {
            uint h = (uint)(p.name != null ? p.name.GetHashCode() : 0) ^ (uint)Mathf.RoundToInt(p.noiseOffset.x * 1000f);
            var rng = new System.Random((int)h);
            var n = new Noise
            {
                ox = (float)rng.NextDouble() * 400f + 50f,
                oz = (float)rng.NextDouble() * 400f + 50f,
                relief = Mathf.Clamp(p.relief, 0.5f, 1.8f),
                liquid = -1,
            };
            switch (p.type)
            {
                case PlanetType.Ocean: n.liquid = 0; n.bias = -45f; n.sea = -3f; break;   // fast nur Meer, der Landeplatz ist eine Insel
                case PlanetType.Jungle: n.liquid = 0; n.bias = -12f; n.sea = -3f; break;  // Seen und Flüsse in den Tälern
                case PlanetType.Toxic: n.liquid = 0; n.bias = -20f; n.sea = -3f; break;   // Säureseen
                case PlanetType.Lava: n.liquid = 1; n.bias = -14f; n.sea = -4f; break;    // Lavaseen
                case PlanetType.Ice: n.liquid = 2; n.bias = -25f; n.sea = -2f; break;     // zugefrorene Seen
                case PlanetType.Desert: n.dunes = 1f; n.relief *= 0.45f; break;
                case PlanetType.Mars: n.dunes = 0.4f; break;
            }
            n.pad = Raw(n, 0f, 0f);
            return n;
        }

        private static float P(in Noise n, float x, float z) => Mathf.PerlinNoise(x + n.ox, z + n.oz);

        private static float Raw(in Noise n, float x, float z)
        {
            float big = P(n, x / 2400f, z / 2400f) - 0.5f;
            float mid = P(n, x / 700f + 17.3f, z / 700f - 3.1f) - 0.5f;
            float ridge = 1f - Mathf.Abs(P(n, x / 1300f + 41f, z / 1300f - 9f) * 2f - 1f);
            float small = P(n, x / 160f - 5f, z / 160f + 3f) - 0.5f;
            float tiny = P(n, x / 38f + 2f, z / 38f + 11f) - 0.5f;
            float rough = 1f - Mathf.Abs(P(n, x / 22f - 7f, z / 22f + 5f) * 2f - 1f);   // kantige Buckel
            float h = (big * 260f + mid * 90f + ridge * ridge * 70f + small * 18f + tiny * 5f + rough * rough * 2.2f) * n.relief;
            if (n.dunes > 0f)
            {
                // lange, geschwungene Dünenkämme mit steiler Leeseite
                float s = Mathf.Repeat(x / 55f + z / 140f + P(n, x / 600f + 3f, z / 600f) * 7f, 1f);
                float dune = s < 0.8f ? s / 0.8f : (1f - s) / 0.2f;
                h += dune * dune * 9f * n.dunes * (0.5f + P(n, x / 900f - 2f, z / 900f + 6f));
            }
            return h;
        }

        /// <summary>Bodenhöhe ohne Krümmung; der Landeplatz in der Mitte ist eben und liegt auf 0.</summary>
        public static float Height(in Noise n, float x, float z)
        {
            float r = Mathf.Sqrt(x * x + z * z);
            float pad = Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(40f, 170f, r));
            return Mathf.Lerp(n.pad, Raw(n, x, z) + n.bias, pad) - n.pad;
        }

        /// <summary>Bodenhöhe mit Krümmung (so wie das Gitter gebaut ist).</summary>
        public static float Ground(in Noise n, float x, float z) => Height(n, x, z) - (x * x + z * z) / (2f * CurveRadius);

        private static float Spread(float u) => Extent * (CenterShare * u + (1f - CenterShare) * u * u * u);

        public static GameObject Build(PlanetData p, out Material material)
        {
            Noise n = MakeNoise(p);
            const int N = Cells + 1;
            var verts = new Vector3[N * N];
            for (int j = 0; j < N; j++)
            {
                float z = Spread(-1f + 2f * j / Cells);
                for (int i = 0; i < N; i++)
                {
                    float x = Spread(-1f + 2f * i / Cells);
                    verts[j * N + i] = new Vector3(x, Ground(n, x, z), z);
                }
            }
            var tris = new int[Cells * Cells * 6];
            int t = 0;
            for (int j = 0; j < Cells; j++)
                for (int i = 0; i < Cells; i++)
                {
                    int a = j * N + i, b = a + 1, c = a + N, d = c + 1;
                    tris[t++] = a; tris[t++] = c; tris[t++] = b;
                    tris[t++] = b; tris[t++] = c; tris[t++] = d;
                }
            var mesh = new Mesh { name = "Oberfläche " + p.name };
            mesh.vertices = verts;
            mesh.triangles = tris;
            mesh.RecalculateNormals();
            mesh.RecalculateBounds();

            // Farben: Täler, Höhen und steile Hänge
            Vector3[] normals = mesh.normals;
            var cols = new Color[verts.Length];
            Color low = p.colorB, high = p.colorA, rock = p.colorC * 0.75f;
            if (p.type == PlanetType.Ocean) { low = new Color(0.45f, 0.5f, 0.3f); high = p.colorC; rock = new Color(0.4f, 0.37f, 0.33f); }
            if (p.type == PlanetType.Jungle) { low = p.colorA * 0.8f; high = p.colorC; rock = new Color(0.38f, 0.34f, 0.28f); }
            Color sand = n.liquid == 1 ? new Color(0.05f, 0.04f, 0.035f) : n.liquid == 2 ? new Color(0.8f, 0.86f, 0.92f) : new Color(0.78f, 0.7f, 0.5f);
            Color seabed = n.liquid == 1 ? new Color(0.03f, 0.02f, 0.02f) : new Color(0.32f, 0.3f, 0.22f);
            bool linear = QualitySettings.activeColorSpace == ColorSpace.Linear;
            for (int k = 0; k < verts.Length; k++)
            {
                Vector3 v = verts[k];
                float hgt = Height(n, v.x, v.z);
                float slope = 1f - normals[k].y;
                Color c = Color.Lerp(low, high, Mathf.InverseLerp(-140f, 180f, hgt));
                c = Color.Lerp(c, rock, Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0.1f, 0.32f, slope)));
                c *= 0.82f + 0.36f * P(n, v.x / 90f + 9f, v.z / 90f - 4f);
                if (n.liquid >= 0)
                {
                    float above = hgt - n.sea;
                    c = Color.Lerp(c, sand, 1f - Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(1f, 6f, above)));   // Strand / verkohlter Rand
                    if (above < 0f) c = Color.Lerp(sand, seabed, Mathf.InverseLerp(0f, -25f, above));
                }
                c.a = 1f;
                cols[k] = linear ? c.linear : c;
            }
            mesh.colors = cols;

            var go = new GameObject("Planetenoberfläche");
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            var mr = go.AddComponent<MeshRenderer>();
            mr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            mr.receiveShadows = false;
            Shader sh = Shader.Find("BeyondTheSky/Terrain");
            if (sh == null) Debug.LogWarning("[Beyond the Sky] Gelände-Shader fehlt");
            material = new Material(sh != null ? sh : Shader.Find("Universal Render Pipeline/Lit"));
            mr.sharedMaterial = material;
            go.AddComponent<MeshCollider>().sharedMesh = mesh;
            if (n.liquid >= 0) BuildLiquid(go.transform, p, n);
            ScatterRocks(go.transform, p, n);
            return go;
        }

        /// <summary>Meer, Lava oder Eis als gekrümmte Fläche auf Meereshöhe.</summary>
        private static void BuildLiquid(Transform parent, PlanetData p, in Noise n)
        {
            const int C = 120, M = C + 1;
            var v = new Vector3[M * M];
            for (int j = 0; j < M; j++)
            {
                float z = Spread(-1f + 2f * j / C);
                for (int i = 0; i < M; i++)
                {
                    float x = Spread(-1f + 2f * i / C);
                    v[j * M + i] = new Vector3(x, n.sea - (x * x + z * z) / (2f * CurveRadius), z);
                }
            }
            var tr = new int[C * C * 6];
            int t = 0;
            for (int j = 0; j < C; j++)
                for (int i = 0; i < C; i++)
                {
                    int a = j * M + i, b = a + 1, c = a + M, d = c + 1;
                    tr[t++] = a; tr[t++] = c; tr[t++] = b;
                    tr[t++] = b; tr[t++] = c; tr[t++] = d;
                }
            if (_liquidMesh != null) Object.Destroy(_liquidMesh);
            _liquidMesh = new Mesh { name = "Flüssigkeit " + p.name, vertices = v, triangles = tr };
            _liquidMesh.RecalculateNormals();
            _liquidMesh.RecalculateBounds();

            var go = new GameObject(n.liquid == 1 ? "Lava" : n.liquid == 2 ? "Eis" : "Meer");
            go.transform.SetParent(parent, false);
            go.AddComponent<MeshFilter>().sharedMesh = _liquidMesh;
            var mr = go.AddComponent<MeshRenderer>();
            mr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            mr.receiveShadows = false;
            Shader sh = Shader.Find("BeyondTheSky/Liquid");
            if (sh == null) { Debug.LogWarning("[Beyond the Sky] Flüssigkeits-Shader fehlt"); return; }
            if (LiquidMaterial != null) Object.Destroy(LiquidMaterial);
            LiquidMaterial = new Material(sh);
            LiquidMaterial.SetFloat("_Mode", n.liquid);
            bool lin = QualitySettings.activeColorSpace == ColorSpace.Linear;
            Color L(Color c) => lin ? c.linear : c;
            if (p.type == PlanetType.Toxic) { LiquidMaterial.SetColor("_DeepColor", L(new Color(0.12f, 0.2f, 0.02f))); LiquidMaterial.SetColor("_ShallowColor", L(new Color(0.55f, 0.75f, 0.1f))); }
            else if (n.liquid == 2) { LiquidMaterial.SetColor("_DeepColor", L(new Color(0.45f, 0.62f, 0.78f))); LiquidMaterial.SetColor("_ShallowColor", L(new Color(0.8f, 0.9f, 0.97f))); }
            else { LiquidMaterial.SetColor("_DeepColor", L(new Color(0.02f, 0.15f, 0.32f))); LiquidMaterial.SetColor("_ShallowColor", L(new Color(0.05f, 0.45f, 0.5f))); }
            LiquidMaterial.SetColor("_GlowColor", L(p.colorC));
            mr.sharedMaterial = LiquidMaterial;
            if (n.liquid == 2) go.AddComponent<MeshCollider>().sharedMesh = _liquidMesh; // auf Eis kann man laufen
        }

        /// <summary>Gibt Meer-Material und -Netz frei.</summary>
        public static void FreeLiquid()
        {
            if (LiquidMaterial != null) Object.Destroy(LiquidMaterial);
            if (_liquidMesh != null) Object.Destroy(_liquidMesh);
            LiquidMaterial = null;
            _liquidMesh = null;
        }

        /// <summary>Felsbrocken aus den Asteroiden-Formen: viele kleine, einige große.</summary>
        private static void ScatterRocks(Transform parent, PlanetData p, in Noise n)
        {
            AsteroidLibrary lib = UniverseStreamer.Instance != null ? UniverseStreamer.Instance.Library : null;
            if (lib == null || lib.MeshCount == 0 || lib.MaterialCount == 0) return;
            var rng = new System.Random((int)(n.ox * 1000f) ^ (int)(n.oz * 7919f));
            float R() => (float)rng.NextDouble();
            var root = new GameObject("Felsen").transform;
            root.SetParent(parent, false);
            const int count = 900;
            for (int i = 0; i < count; i++)
            {
                bool big = i < 14;
                float dist = big ? Mathf.Lerp(150f, 2500f, R()) : 30f + Mathf.Pow(R(), 1.7f) * 2600f; // dichter in der Nähe
                if (dist < 45f) continue; // Landeplatz frei lassen
                float ang = R() * Mathf.PI * 2f;
                float x = Mathf.Cos(ang) * dist, z = Mathf.Sin(ang) * dist;
                if (n.liquid >= 0 && Height(n, x, z) < n.sea + 0.5f) continue; // nichts im Meer
                // kleine Steine gern in Gruppen um größere Buckel
                float size = big ? Mathf.Lerp(8f, 22f, R()) : 0.35f + 5.5f * R() * R() * R();
                var go = new GameObject("Fels");
                go.transform.SetParent(root, false);
                go.transform.localPosition = new Vector3(x, Ground(n, x, z) - size * 0.28f, z);
                go.transform.localRotation = Quaternion.Euler(R() * 360f, R() * 360f, R() * 360f);
                go.transform.localScale = new Vector3(size * Mathf.Lerp(0.8f, 1.3f, R()), size * Mathf.Lerp(0.55f, 0.95f, R()), size * Mathf.Lerp(0.8f, 1.3f, R()));
                go.AddComponent<MeshFilter>().sharedMesh = lib.meshes[rng.Next(lib.MeshCount)];
                var mr = go.AddComponent<MeshRenderer>();
                mr.sharedMaterial = lib.materials[rng.Next(lib.MaterialCount)];
                mr.shadowCastingMode = size > 2f ? UnityEngine.Rendering.ShadowCastingMode.On : UnityEngine.Rendering.ShadowCastingMode.Off;
                if (size > 0.9f) go.AddComponent<SphereCollider>().radius = 0.85f;
            }
        }
    }
}
