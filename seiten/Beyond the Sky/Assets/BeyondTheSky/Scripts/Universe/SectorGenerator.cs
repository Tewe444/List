using System.Collections.Generic;
using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>
    /// Entscheidet rein aus Seed + Sektor-Koordinate, was in einem Sektor liegt.
    /// Kein Zustand, keine Zufälle außerhalb des Seeds: derselbe Sektor sieht immer gleich aus.
    /// </summary>
    public static class SectorGenerator
    {
        public struct AsteroidSpawn
        {
            /// <summary>Position relativ zur Sektor-Ecke (Min).</summary>
            public Vector3 localPosition;
            public float radius;
            public Quaternion rotation;
            public int meshIndex;
            public int materialIndex;
            public Vector3 spinAxis;
            public float spinSpeed; // Grad pro Sekunde, 0 = keine Drehung
        }

        private const ulong FieldSalt = 0xA57E401DUL;
        private const ulong SectorSalt = 0x5EC7012UL;

        /// <summary>
        /// Dichte eines Asteroidenfelds in [0,1]. Großräumiges Rauschen über die Sektoren
        /// ergibt zusammenhängende Felder von 10–40 km, dazu ein dichteres Band nahe der Ebene y = 0.
        /// </summary>
        public static float FieldDensity(ulong seed, SectorCoord c)
        {
            // n liegt meist zwischen -0,33 und +0,32 (gemessen). Ergibt ~20 % Felder im freien Raum,
            // ~50 % nahe der Ebene y = 0.
            double n = Noise.Fbm(seed ^ FieldSalt, c.x * 0.13, c.y * 0.13, c.z * 0.13, 3);
            double plane = System.Math.Exp(-System.Math.Abs(c.y + 0.5) * 0.35);
            // Rund um den Startpunkt liegt immer ein Asteroidenfeld
            double startDist2 = (double)c.x * c.x + (double)c.y * c.y + (double)c.z * c.z;
            double start = 0.45 * System.Math.Exp(-startDist2 / 10.0);
            double score = n + plane * 0.25 + start - 0.2;
            return Mathf.Clamp01((float)(score * 2.5));
        }

        /// <summary>Um den Startpunkt (Weltursprung) entsteht kein Asteroid – dort wartet das Schiff.</summary>
        public const double StartClearance = 400.0;

        public static void Generate(ulong seed, SectorCoord c, int meshVariants, int materialVariants, List<AsteroidSpawn> result)
        {
            result.Clear();
            var rng = new SeededRandom(Hash.Of(seed, c.x, c.y, c.z, SectorSalt));
            float density = FieldDensity(seed, c);
            float size = (float)UniverseConfig.SectorSize;

            int count;
            if (density > 0f)
                count = Mathf.RoundToInt(density * density * 150f) + rng.Range(6, 18);
            else
                count = rng.Value < 0.3f ? rng.Range(1, 4) : 0; // vereinzelte Brocken im leeren Raum

            if (count == 0) return;

            // Haufen innerhalb des Sektors, damit Felder nicht gleichmäßig verteilt wirken
            int clusterCount = rng.Range(1, 5);
            var clusters = new Vector3[clusterCount];
            var clusterRadius = new float[clusterCount];
            for (int i = 0; i < clusterCount; i++)
            {
                clusters[i] = new Vector3(rng.Range(0.15f, 0.85f), rng.Range(0.15f, 0.85f), rng.Range(0.15f, 0.85f)) * size;
                clusterRadius[i] = rng.Range(500f, 1600f);
            }

            // Leichtes Farbthema pro Sektor: manche Felder eisenhaltig, manche kohlenstoffreich
            int dominantMaterial = rng.Range(0, Mathf.Max(1, materialVariants));

            const float margin = 30f;
            int attempts = count * 3;
            for (int a = 0; a < attempts && result.Count < count; a++)
            {
                // Größe: viele kleine, wenige große, sehr selten ein Riese
                float t = rng.Value;
                float radius = 3f + 240f * t * t * t * t * t;
                if (density > 0.4f && rng.Value < 0.012f) radius = rng.Range(400f, 900f);

                Vector3 pos;
                if (rng.Value < 0.65f)
                {
                    int k = rng.Range(0, clusterCount);
                    pos = clusters[k] + rng.InsideUnitSphere() * clusterRadius[k];
                }
                else
                {
                    pos = new Vector3(rng.Value, rng.Value, rng.Value) * size;
                }

                float m = margin + radius;
                if (m * 2f >= size) continue;
                pos.x = Mathf.Clamp(pos.x, m, size - m);
                pos.y = Mathf.Clamp(pos.y, m, size - m);
                pos.z = Mathf.Clamp(pos.z, m, size - m);

                // Startplatz des Spielerschiffs freihalten
                DVec3 world = c.Min + (DVec3)pos;
                if (world.Magnitude < StartClearance + radius) continue;

                // Überschneidungen vermeiden
                bool overlaps = false;
                for (int i = 0; i < result.Count; i++)
                {
                    float minDist = (result[i].radius + radius) * 1.1f;
                    if ((result[i].localPosition - pos).sqrMagnitude < minDist * minDist) { overlaps = true; break; }
                }
                if (overlaps) continue;

                var spawn = new AsteroidSpawn
                {
                    localPosition = pos,
                    radius = radius,
                    rotation = rng.Rotation(),
                    meshIndex = rng.Range(0, Mathf.Max(1, meshVariants)),
                    materialIndex = rng.Value < 0.7f ? dominantMaterial : rng.Range(0, Mathf.Max(1, materialVariants)),
                    spinAxis = rng.OnUnitSphere(),
                    // Kleine Brocken drehen sich schneller, große kaum
                    spinSpeed = rng.Value < 0.45f ? rng.Range(0.5f, 12f) / Mathf.Sqrt(radius * 0.2f + 1f) : 0f,
                };
                result.Add(spawn);
            }
        }
    }
}
