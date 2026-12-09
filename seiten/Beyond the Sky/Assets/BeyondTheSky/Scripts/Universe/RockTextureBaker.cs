using System;
using System.Threading.Tasks;
using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>
    /// Erzeugt kachelbare Fels-Texturen (Farbe + Normal Map) aus Rauschen.
    /// Wird im Editor einmal gebacken und als PNG gespeichert (siehe ProjectSetup).
    /// </summary>
    public static class RockTextureBaker
    {
        public static void Bake(int size, ulong seed, out Color32[] albedo, out Color32[] normal)
        {
            var height = new float[size * size];
            var tone = new float[size * size];
            ulong hSeed = Hash.SplitMix(seed ^ 0xBEEFUL);
            ulong tSeed = Hash.SplitMix(seed ^ 0xCAFEUL);
            ulong pSeed = Hash.SplitMix(seed ^ 0xF00DUL);

            For(0, size, y =>
            {
                for (int x = 0; x < size; x++)
                {
                    double u = x / (double)size, v = y / (double)size;
                    double h = Noise.FbmPeriodic(hSeed, u, v, 8, 8, 0.55);
                    // feine Körnung und kleine Einschläge
                    double grit = Noise.FbmPeriodic(pSeed, u, v, 128, 3, 0.6);
                    height[y * size + x] = (float)(h * 0.8 + grit * 0.2);
                    tone[y * size + x] = (float)Noise.FbmPeriodic(tSeed, u, v, 4, 5, 0.5);
                }
            });

            albedo = new Color32[size * size];
            normal = new Color32[size * size];
            var a = albedo;
            var n = normal;
            const float strength = 6f;

            For(0, size, y =>
            {
                for (int x = 0; x < size; x++)
                {
                    int i = y * size + x;
                    float h = height[i];
                    float t = tone[i] * 0.5f + 0.5f;

                    // neutrales Grau mit hellen Graten und dunklen Senken; Farbe kommt aus dem Material
                    float g = 0.42f + h * 0.35f + (t - 0.5f) * 0.25f;
                    float speck = Hash.ToUnit(Hash.Of(seed, x, y, 0, 77)) < 0.004 ? 0.25f : 0f;
                    g = Mathf.Clamp01(g + speck);
                    float warm = (t - 0.5f) * 0.06f;
                    a[i] = new Color(Mathf.Clamp01(g + warm), g, Mathf.Clamp01(g - warm), 1f);

                    int xl = (x - 1 + size) % size, xr = (x + 1) % size;
                    int yd = (y - 1 + size) % size, yu = (y + 1) % size;
                    float dx = height[y * size + xr] - height[y * size + xl];
                    float dy = height[yu * size + x] - height[yd * size + x];
                    Vector3 nv = new Vector3(-dx * strength, -dy * strength, 1f).normalized;
                    n[i] = new Color(nv.x * 0.5f + 0.5f, nv.y * 0.5f + 0.5f, nv.z * 0.5f + 0.5f, 1f);
                }
            });
        }

        /// <summary>Im Browser (WebGL) gibt es keine Threads – dort wird einfach nacheinander gerechnet.</summary>
        private static void For(int from, int to, System.Action<int> body)
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            for (int i = from; i < to; i++) body(i);
#else
            Parallel.For(from, to, body);
#endif
        }
    }
}
