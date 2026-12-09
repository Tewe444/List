using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace BeyondTheSky
{
    /// <summary>
    /// Baut aus dem Seed unregelmäßige Asteroiden: ein Würfel-Kugel-Netz, das mit
    /// fraktalem Rauschen, Graten und Kratern verformt wird. Normalen werden direkt aus
    /// der Formfunktion berechnet, damit an den Würfelkanten keine Lichtkanten entstehen.
    /// Ergebnis ist auf Radius ~1 normiert und wird beim Platzieren skaliert.
    /// </summary>
    public static class AsteroidMeshBuilder
    {
        private struct Crater
        {
            public Vector3 dir;
            public float radius;
            public float depth;
        }

        private sealed class Shape
        {
            public ulong noiseSeed, ridgeSeed;
            public float freq, amp, ridgeAmp;
            public Vector3 stretch;
            public Crater[] craters;

            public float Height(Vector3 d)
            {
                double h = Noise.Fbm(noiseSeed, d.x * freq, d.y * freq, d.z * freq, 5) * amp;
                h += (Noise.Ridged(ridgeSeed, d.x * freq * 2.7, d.y * freq * 2.7, d.z * freq * 2.7, 3) - 0.5) * ridgeAmp;

                for (int i = 0; i < craters.Length; i++)
                {
                    float t = (d - craters[i].dir).magnitude / craters[i].radius;
                    if (t < 1f)
                    {
                        float t2 = t * t;
                        h += craters[i].depth * ((t2 - 1f) + 0.3f * t2 * t2); // Mulde mit Rand
                    }
                    else if (t < 1.6f)
                    {
                        float k = (t - 1f) / 0.6f;
                        h += craters[i].depth * 0.3f * (1f - k) * (1f - k); // Kraterwall läuft aus
                    }
                }
                return (float)h;
            }

            public Vector3 Position(Vector3 dir) => Vector3.Scale(dir * (1f + Height(dir)), stretch);
        }

        private static readonly Vector3[] FaceNormals =
        {
            Vector3.right, Vector3.left, Vector3.up, Vector3.down, Vector3.forward, Vector3.back
        };

        /// <param name="resolution">Unterteilungen pro Würfelseite. 32 ≈ 12.000 Dreiecke.</param>
        public static Mesh Build(ulong seed, int variant, int resolution = 32)
        {
            ulong s = Hash.Combine(seed, (ulong)(variant * 7919 + 11));
            var rng = new SeededRandom(s);

            var shape = new Shape
            {
                noiseSeed = Hash.SplitMix(s ^ 0x1111UL),
                ridgeSeed = Hash.SplitMix(s ^ 0x2222UL),
                freq = rng.Range(0.9f, 1.7f),
                amp = rng.Range(0.22f, 0.42f),
                ridgeAmp = rng.Range(0.04f, 0.12f),
                stretch = new Vector3(rng.Range(0.7f, 1.3f), rng.Range(0.6f, 1.15f), rng.Range(0.75f, 1.35f)),
            };

            int craterCount = rng.Range(5, 16);
            shape.craters = new Crater[craterCount];
            for (int i = 0; i < craterCount; i++)
            {
                float r = rng.Range(0.12f, 0.55f);
                shape.craters[i] = new Crater
                {
                    dir = rng.OnUnitSphere(),
                    radius = r,
                    depth = r * rng.Range(0.15f, 0.32f),
                };
            }

            int vertsPerFace = (resolution + 1) * (resolution + 1);
            var vertices = new List<Vector3>(vertsPerFace * 6);
            var normals = new List<Vector3>(vertsPerFace * 6);
            var uvs = new List<Vector2>(vertsPerFace * 6);
            var triangles = new List<int>(resolution * resolution * 6 * 6);

            float eps = 0.35f / resolution;
            const float uvScale = 2f;

            foreach (Vector3 normal in FaceNormals)
            {
                Vector3 axisA = new Vector3(normal.y, normal.z, normal.x);
                Vector3 axisB = Vector3.Cross(normal, axisA);
                int start = vertices.Count;

                for (int y = 0; y <= resolution; y++)
                {
                    for (int x = 0; x <= resolution; x++)
                    {
                        float u = x / (float)resolution, v = y / (float)resolution;
                        Vector3 dir = CubeToSphere(normal + (2f * u - 1f) * axisA + (2f * v - 1f) * axisB);

                        vertices.Add(shape.Position(dir));
                        normals.Add(NormalAt(shape, dir, eps));
                        uvs.Add(new Vector2(u, v) * uvScale);
                    }
                }

                for (int y = 0; y < resolution; y++)
                {
                    for (int x = 0; x < resolution; x++)
                    {
                        int i = start + y * (resolution + 1) + x;
                        triangles.Add(i);
                        triangles.Add(i + resolution + 1);
                        triangles.Add(i + resolution + 2);
                        triangles.Add(i);
                        triangles.Add(i + resolution + 2);
                        triangles.Add(i + 1);
                    }
                }
            }

            // Auf Radius 1 normieren
            float maxR = 0f;
            foreach (Vector3 p in vertices) maxR = Mathf.Max(maxR, p.magnitude);
            float inv = maxR > 0f ? 1f / maxR : 1f;
            for (int i = 0; i < vertices.Count; i++) vertices[i] *= inv;

            var mesh = new Mesh { name = $"Asteroid_{variant}" };
            if (vertices.Count > 65000) mesh.indexFormat = IndexFormat.UInt32;
            mesh.SetVertices(vertices);
            mesh.SetNormals(normals);
            mesh.SetUVs(0, uvs);
            mesh.SetTriangles(triangles, 0);

            // Dreiecksreihenfolge so drehen, dass die Außenseite sichtbar ist
            if (Vector3.Dot(Vector3.Cross(vertices[triangles[1]] - vertices[triangles[0]],
                                          vertices[triangles[2]] - vertices[triangles[0]]),
                            normals[triangles[0]]) < 0f)
            {
                for (int i = 0; i < triangles.Count; i += 3)
                    (triangles[i + 1], triangles[i + 2]) = (triangles[i + 2], triangles[i + 1]);
                mesh.SetTriangles(triangles, 0);
            }

            mesh.RecalculateTangents();
            mesh.RecalculateBounds();
            return mesh;
        }

        private static Vector3 NormalAt(Shape shape, Vector3 dir, float eps)
        {
            Vector3 helper = Mathf.Abs(dir.y) < 0.95f ? Vector3.up : Vector3.right;
            Vector3 t1 = Vector3.Cross(dir, helper).normalized;
            Vector3 t2 = Vector3.Cross(dir, t1);

            Vector3 a = shape.Position((dir + t1 * eps).normalized) - shape.Position((dir - t1 * eps).normalized);
            Vector3 b = shape.Position((dir + t2 * eps).normalized) - shape.Position((dir - t2 * eps).normalized);
            Vector3 n = Vector3.Cross(a, b).normalized;
            return Vector3.Dot(n, dir) < 0f ? -n : n;
        }

        /// <summary>Gleichmäßigere Abbildung Würfel → Kugel als einfaches Normalisieren.</summary>
        private static Vector3 CubeToSphere(Vector3 p)
        {
            float x2 = p.x * p.x, y2 = p.y * p.y, z2 = p.z * p.z;
            return new Vector3(
                p.x * Mathf.Sqrt(1f - y2 / 2f - z2 / 2f + y2 * z2 / 3f),
                p.y * Mathf.Sqrt(1f - x2 / 2f - z2 / 2f + x2 * z2 / 3f),
                p.z * Mathf.Sqrt(1f - x2 / 2f - y2 / 2f + x2 * y2 / 3f));
        }
    }
}
