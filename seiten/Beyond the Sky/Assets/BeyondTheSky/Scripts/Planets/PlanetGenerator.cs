using System.Collections.Generic;
using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>
    /// Erzeugt die Himmelskörper aus dem Seed.
    /// Kern: ein großer Mars-ähnlicher Planet ca. 180.000 km vor dem Startpunkt (rund eine Stunde Reiseflug)
    /// mit seinem Mond. Dazu überall Planeten und Exoplaneten (Gasriesen mit Ringen, Eisriesen,
    /// Ozean-, Dschungel-, Gift- und Wüstenwelten) – höchstens einer pro Zone von 200.000 km,
    /// in einer flachen Scheibe, endlos in alle Richtungen. Große Planeten verdrängen Nachbarn.
    /// </summary>
    public static class PlanetGenerator
    {
        public const double CellSize = UniverseConfig.PlanetSpacing; // 200.000 km

        private static readonly string[] Syllables =
        {
            "ka", "ro", "vel", "is", "tar", "nu", "on", "ex", "ia", "mar", "sol", "ve",
            "dra", "lun", "or", "eth", "zan", "qui", "bel", "ty", "ark", "om", "pha", "rel",
        };

        public static List<PlanetData> CorePlanets(ulong seed)
        {
            var rng = new SeededRandom(Hash.Combine(seed, 0x9A7E7UL));
            var list = new List<PlanetData>();

            // Großer roter Planet: vom Start aus überwiegend beleuchtet (Sonne eher im Rücken) und nicht vor der Erde
            SkyLayout.Compute(seed, out Vector3 sunDir, out Vector3 earthDir);
            Vector3 marsDir = Vector3.forward;
            for (int i = 0; i < 128; i++)
            {
                Vector3 d = rng.OnUnitSphere();
                d.y *= 0.35f;
                d.Normalize();
                float toSun = Vector3.Angle(sunDir, d), toEarth = Vector3.Angle(earthDir, d);
                marsDir = d;
                if (toSun > 115f && toSun < 145f && toEarth > 35f) break;
            }
            double marsDist = rng.Range(170_000_000.0, 190_000_000.0);
            var mars = new PlanetData
            {
                name = "Ares",
                type = PlanetType.Mars,
                position = (DVec3)marsDir * marsDist,
                radius = 5_200_000.0,
                colorA = new Color(0.74f, 0.4f, 0.22f),
                colorB = new Color(0.36f, 0.19f, 0.12f),
                colorC = new Color(0.95f, 0.88f, 0.85f),
                noiseOffset = new Vector3(rng.Range(0f, 300f), rng.Range(0f, 300f), rng.Range(0f, 300f)),
                relief = 1.2f,
                craterAmount = 0.8f,
                hasAtmosphere = true,
                atmosphereColor = new Color(0.95f, 0.6f, 0.45f),
                atmosphereHeight = 0.035f,
                feature1 = Feature(ref rng, 0.9f),
                feature2 = Feature(ref rng, 0.6f),
                feature3 = Feature(ref rng, 0.5f),
                cellKey = long.MinValue,
            };
            Vector3 cn = rng.OnUnitSphere();
            Vector3 cd = Vector3.Cross(cn, rng.OnUnitSphere()).normalized;
            mars.canyonNormal = new Vector4(cn.x, cn.y, cn.z, rng.Range(0.6f, 1f));
            mars.canyonDir = new Vector4(cd.x, cd.y, cd.z, 0f);
            list.Add(mars);

            // Mond, seitlich vom Mars und etwas näher am Start
            Vector3 side = Vector3.Cross(marsDir, Vector3.up).normalized * (rng.Value < 0.5f ? 1f : -1f);
            Vector3 moonDir = (side * 0.8f + -marsDir * 0.4f + Vector3.up * rng.Range(-0.2f, 0.3f)).normalized;
            var moon = new PlanetData
            {
                name = "Selene",
                type = PlanetType.Moon,
                position = mars.position + (DVec3)moonDir * rng.Range(55_000_000.0, 70_000_000.0),
                radius = 2_100_000.0,
                colorA = new Color(0.4f, 0.39f, 0.37f),
                colorB = new Color(0.23f, 0.23f, 0.24f),
                colorC = new Color(0.58f, 0.57f, 0.55f),
                noiseOffset = new Vector3(rng.Range(0f, 300f), rng.Range(0f, 300f), rng.Range(0f, 300f)),
                relief = 1f,
                craterAmount = 1.4f,
                cellKey = long.MinValue,
            };
            list.Add(moon);
            return list;
        }

        private static Vector4 Feature(ref SeededRandom rng, float strength)
        {
            Vector3 d = rng.OnUnitSphere();
            d.y *= 0.6f; // Vulkane eher nicht an den Polen
            d.Normalize();
            return new Vector4(d.x, d.y, d.z, strength);
        }

        public static long CellKey(long x, long y, long z) =>
            (long)Hash.Of(0, x, y, z, 0xCE11UL);

        /// <summary>
        /// Planet einer Zone (nur in der Scheibe, cy = 0). Jede Zone hat höchstens einen Kandidaten;
        /// kommt er einem größeren Nachbarn zu nahe, entfällt er. So bleibt es reihenfolgeunabhängig.
        /// </summary>
        public static void CellPlanets(ulong seed, long cx, long cy, long cz, List<PlanetData> core, List<PlanetData> result)
        {
            if (cy != 0) return;
            PlanetData p = Candidate(seed, cx, cz, core);
            if (p == null) return;
            double myPriority = Priority(p, cx, cz);
            for (long dx = -2; dx <= 2; dx++)
            for (long dz = -2; dz <= 2; dz++)
            {
                if (dx == 0 && dz == 0) continue;
                PlanetData q = Candidate(seed, cx + dx, cz + dz, core);
                if (q == null || !Conflicts(p, q)) continue;
                if (Priority(q, cx + dx, cz + dz) > myPriority) return;
            }
            result.Add(p);
        }

        private static PlanetData Candidate(ulong seed, long cx, long cz, List<PlanetData> core)
        {
            var rng = new SeededRandom(Hash.Of(seed, cx, 0, cz, 0x91A7E7UL));
            if (rng.Value < 0.22f) return null; // leere Zone
            var p = MakePlanet(ref rng, PickType(ref rng), CellKey(cx, 0, cz));
            p.position = new DVec3(
                (cx + rng.Range(0.2, 0.8)) * CellSize,
                rng.Range(-0.12, 0.12) * CellSize, // flache Scheibe
                (cz + rng.Range(0.2, 0.8)) * CellSize);

            // Nicht zu nah am Start: große Planeten sollen von dort aus nicht den Himmel füllen
            if (p.position.Magnitude < 120_000_000.0 + p.OuterRadius * 5.0) return null;
            foreach (PlanetData c in core)
                if (Conflicts(p, c)) return null;
            return p;
        }

        private static bool Conflicts(PlanetData a, PlanetData b) =>
            DVec3.Distance(a.position, b.position) < 90_000_000.0 + 3.0 * (a.OuterRadius + b.OuterRadius);

        private static double Priority(PlanetData p, long cx, long cz) =>
            p.OuterRadius + (Hash.Of(0, cx, 0, cz, 0x9810UL) % 1000) * 1e-3;

        // ---------- Typen, Größen, Farben ----------

        private static PlanetType PickType(ref SeededRandom rng)
        {
            float r = rng.Value;
            if (r < 0.10f) return PlanetType.Moon;
            if (r < 0.19f) return PlanetType.Rock;
            if (r < 0.27f) return PlanetType.Ice;
            if (r < 0.34f) return PlanetType.Lava;
            if (r < 0.43f) return PlanetType.Desert;
            if (r < 0.52f) return PlanetType.Ocean;
            if (r < 0.60f) return PlanetType.Jungle;
            if (r < 0.67f) return PlanetType.Toxic;
            if (r < 0.88f) return PlanetType.GasGiant;
            return PlanetType.IceGiant;
        }

        private static PlanetData MakePlanet(ref SeededRandom rng, PlanetType type, long cellKey)
        {
            var p = new PlanetData
            {
                name = MakeName(ref rng),
                type = type,
                noiseOffset = new Vector3(rng.Range(0f, 300f), rng.Range(0f, 300f), rng.Range(0f, 300f)),
                relief = rng.Range(0.7f, 1.4f),
                craterAmount = rng.Range(0.4f, 1.5f),
                rotation = Quaternion.AngleAxis(rng.Range(-28f, 28f), new Vector3(rng.Range(-1f, 1f), 0f, rng.Range(-1f, 1f)).normalized + Vector3.right * 0.01f)
                           * Quaternion.Euler(0f, rng.Range(0f, 360f), 0f),
                cellKey = cellKey,
                ringSeed = rng.Range(0f, 100f),
            };

            switch (type)
            {
                case PlanetType.GasGiant: p.radius = rng.Range(25_000_000.0, 45_000_000.0); p.hasRings = rng.Value < 0.7f; break;
                case PlanetType.IceGiant: p.radius = rng.Range(12_000_000.0, 20_000_000.0); p.hasRings = rng.Value < 0.35f; break;
                case PlanetType.Ocean:
                case PlanetType.Jungle:
                case PlanetType.Toxic:
                case PlanetType.Desert: p.radius = rng.Range(4_000_000.0, 8_000_000.0); break;
                default: p.radius = rng.Range(1_200_000.0, 3_000_000.0); break;
            }
            if (p.hasRings)
            {
                p.ringInner = rng.Range(1.3f, 1.6f);
                p.ringOuter = p.ringInner + rng.Range(0.5f, 1.2f);
            }
            // Sturm auf Gasriesen
            p.feature1 = Feature(ref rng, rng.Range(0.4f, 1f));
            Colorize(p, ref rng);
            return p;
        }

        private static void Colorize(PlanetData p, ref SeededRandom rng)
        {
            float v = rng.Range(-0.08f, 0.08f);
            switch (p.type)
            {
                case PlanetType.Moon:
                    p.colorA = new Color(0.4f + v, 0.39f + v, 0.37f + v);
                    p.colorB = new Color(0.22f, 0.22f, 0.23f);
                    p.colorC = new Color(0.58f, 0.57f, 0.55f);
                    break;
                case PlanetType.Ice:
                    p.colorA = new Color(0.8f, 0.88f, 0.95f);
                    p.colorB = new Color(0.35f + v, 0.55f + v, 0.75f);
                    p.colorC = new Color(0.6f, 0.75f, 0.9f);
                    p.hasAtmosphere = rng.Value < 0.5f;
                    p.atmosphereColor = new Color(0.55f, 0.75f, 1f);
                    p.atmosphereHeight = 0.05f;
                    break;
                case PlanetType.Rock:
                    p.colorA = new Color(0.5f + v, 0.42f + v, 0.33f);
                    p.colorB = new Color(0.24f, 0.2f, 0.17f);
                    p.colorC = new Color(0.68f, 0.6f, 0.5f);
                    break;
                case PlanetType.Lava:
                    p.colorA = new Color(0.17f, 0.15f, 0.14f);
                    p.colorB = new Color(0.07f, 0.06f, 0.06f);
                    p.colorC = new Color(1f, 0.4f + v, 0.08f);
                    p.hasAtmosphere = rng.Value < 0.6f;
                    p.atmosphereColor = new Color(1f, 0.45f, 0.2f);
                    break;
                case PlanetType.Desert:
                    p.colorA = new Color(0.78f, 0.62f + v, 0.4f);
                    p.colorB = new Color(0.5f, 0.33f, 0.2f);
                    p.colorC = new Color(0.92f, 0.88f, 0.8f);
                    p.hasAtmosphere = true;
                    p.atmosphereColor = new Color(1f, 0.8f, 0.55f);
                    p.atmosphereHeight = 0.03f;
                    break;
                case PlanetType.Ocean:
                    p.colorA = new Color(0.02f, 0.1f + v * 0.5f, 0.3f);
                    p.colorB = new Color(0.05f, 0.3f, 0.45f);
                    p.colorC = new Color(0.55f, 0.5f, 0.35f);
                    p.hasAtmosphere = true;
                    p.atmosphereColor = new Color(0.35f, 0.6f, 1f);
                    p.atmosphereHeight = 0.045f;
                    break;
                case PlanetType.Jungle:
                    p.colorA = new Color(0.1f, 0.3f + v, 0.08f);
                    p.colorB = new Color(0.04f, 0.22f, 0.25f);
                    p.colorC = new Color(0.2f, 0.16f, 0.1f);
                    p.hasAtmosphere = true;
                    p.atmosphereColor = new Color(0.45f, 0.85f, 0.75f);
                    p.atmosphereHeight = 0.05f;
                    break;
                case PlanetType.Toxic:
                    p.colorA = new Color(0.6f, 0.65f + v, 0.15f);
                    p.colorB = new Color(0.25f, 0.4f, 0.1f);
                    p.colorC = new Color(0.85f, 0.8f, 0.4f);
                    p.hasAtmosphere = true;
                    p.atmosphereColor = new Color(0.7f, 1f, 0.3f);
                    p.atmosphereHeight = 0.06f;
                    break;
                case PlanetType.GasGiant:
                {
                    (Color a, Color b, Color c)[] palettes =
                    {
                        (new Color(0.85f, 0.75f, 0.58f), new Color(0.6f, 0.4f, 0.25f), new Color(0.95f, 0.92f, 0.85f)), // Jupiter-artig
                        (new Color(0.95f, 0.65f, 0.35f), new Color(0.7f, 0.3f, 0.15f), new Color(1f, 0.9f, 0.7f)),     // orange
                        (new Color(0.75f, 0.7f, 0.55f), new Color(0.55f, 0.5f, 0.35f), new Color(0.9f, 0.85f, 0.65f)), // Saturn-artig
                        (new Color(0.6f, 0.45f, 0.75f), new Color(0.35f, 0.2f, 0.5f), new Color(0.95f, 0.7f, 0.85f)),  // violett (exotisch)
                        (new Color(0.5f, 0.6f, 0.7f), new Color(0.25f, 0.35f, 0.5f), new Color(0.85f, 0.9f, 0.95f)),   // stahlblau
                    };
                    var pal = palettes[rng.Range(0, palettes.Length)];
                    p.colorA = pal.a; p.colorB = pal.b; p.colorC = pal.c;
                    p.hasAtmosphere = true;
                    p.atmosphereColor = Color.Lerp(pal.a, new Color(0.6f, 0.75f, 1f), 0.5f);
                    p.atmosphereHeight = 0.025f;
                    p.ringColorA = Color.Lerp(pal.c, Color.white, 0.3f);
                    p.ringColorB = Color.Lerp(pal.b, new Color(0.5f, 0.45f, 0.4f), 0.5f);
                    break;
                }
                case PlanetType.IceGiant:
                    p.colorA = new Color(0.45f, 0.75f, 0.85f);
                    p.colorB = new Color(0.2f, 0.45f, 0.7f);
                    p.colorC = new Color(0.8f, 0.95f, 1f);
                    p.hasAtmosphere = true;
                    p.atmosphereColor = new Color(0.4f, 0.75f, 1f);
                    p.atmosphereHeight = 0.03f;
                    p.ringColorA = new Color(0.75f, 0.85f, 0.9f);
                    p.ringColorB = new Color(0.35f, 0.45f, 0.55f);
                    break;
            }
        }

        private static string MakeName(ref SeededRandom rng)
        {
            int n = rng.Range(2, 4);
            var sb = new System.Text.StringBuilder();
            for (int i = 0; i < n; i++) sb.Append(Syllables[rng.Range(0, Syllables.Length)]);
            sb[0] = char.ToUpperInvariant(sb[0]);
            if (rng.Value < 0.3f) sb.Append(' ').Append((char)('B' + rng.Range(0, 6)));
            return sb.ToString();
        }
    }
}
