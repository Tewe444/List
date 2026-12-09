using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>
    /// Erzeugt eine kachelbare Rumpf-Textur: Panele unterschiedlicher Größe mit Fugen, Nieten
    /// und leichtem Schmutz (Grundfarbe in Graustufen + Normal-Map). Eine Kachel = 8 m.
    /// </summary>
    public static class HullTextureBaker
    {
        public static void Bake(int size, ulong seed, out Color32[] albedo, out Color32[] normal)
        {
            var rng = new SeededRandom(seed);
            var height = new float[size * size];
            var shade = new float[size * size];
            float px = size / 8f; // Pixel pro Meter

            // Reihen und darin Panele unterschiedlicher Breite
            int y0 = 0;
            while (y0 < size)
            {
                int h = Mathf.Min(Mathf.RoundToInt(rng.Range(0.6f, 1.8f) * px), size - y0);
                if (size - (y0 + h) < 0.4f * px) h = size - y0; // kein Mini-Streifen am Ende
                int x0 = rng.Range(0, (int)px);                 // Reihen versetzt
                int covered = 0;
                while (covered < size)
                {
                    int w = Mathf.Min(Mathf.RoundToInt(rng.Range(0.8f, 3.2f) * px), size - covered);
                    if (size - (covered + w) < 0.5f * px) w = size - covered;
                    float tone = 0.9f + rng.Range(-0.05f, 0.05f);
                    if (rng.Value < 0.08f) tone *= 0.82f;                 // einzelne Wartungsklappen dunkler
                    bool rivets = rng.Value < 0.35f;
                    bool vent = rng.Value < 0.05f && w > px && h > px;  // Lüftungsgitter
                    FillPanel(height, shade, size, (x0 + covered) % size, y0, w, h, tone, rivets, vent, px);
                    covered += w;
                }
                y0 += h;
            }

            // Leichter Schmutz, kachelbar
            albedo = new Color32[size * size];
            for (int y = 0; y < size; y++)
            for (int x = 0; x < size; x++)
            {
                int i = y * size + x;
                float u = x / (float)size, v = y / (float)size;
                float grime = (float)(Noise.FbmPeriodic(seed, u, v, 8, 4) * 0.5 + 0.5) * 0.08f
                              + (float)(Noise.FbmPeriodic(seed + 7UL, u, v, 64, 3) * 0.5 + 0.5) * 0.03f;
                float g = Mathf.Clamp01(shade[i] - grime);
                byte b = (byte)(g * 255f);
                albedo[i] = new Color32(b, b, b, 255);
            }

            normal = new Color32[size * size];
            const float strength = 3f;
            for (int y = 0; y < size; y++)
            for (int x = 0; x < size; x++)
            {
                float dx = height[y * size + (x + 1) % size] - height[y * size + (x - 1 + size) % size];
                float dy = height[((y + 1) % size) * size + x] - height[((y - 1 + size) % size) * size + x];
                var n = new Vector3(-dx * strength, -dy * strength, 1f).normalized;
                normal[y * size + x] = new Color32((byte)((n.x * 0.5f + 0.5f) * 255f), (byte)((n.y * 0.5f + 0.5f) * 255f),
                    (byte)((n.z * 0.5f + 0.5f) * 255f), 255);
            }
        }

        private static void FillPanel(float[] height, float[] shade, int size, int x0, int y0, int w, int h,
            float tone, bool rivets, bool vent, float px)
        {
            const int groove = 3;
            int rivetStep = Mathf.Max(8, Mathf.RoundToInt(px * 0.18f));
            int inset = Mathf.RoundToInt(px * 0.06f);
            for (int j = 0; j < h; j++)
            for (int k = 0; k < w; k++)
            {
                int x = (x0 + k) % size, y = y0 + j;
                int i = y * size + x;
                int edge = Mathf.Min(Mathf.Min(k, w - 1 - k), Mathf.Min(j, h - 1 - j));
                float hgt = edge < groove - 1 ? 0f : edge < groove + 1 ? 0.55f : 1f;
                float s = edge < groove - 1 ? tone * 0.45f : tone;

                if (rivets && edge >= inset - 2 && edge <= inset + 2)
                {
                    // Nieten entlang des Randes
                    int along = (k < inset + 3 || k > w - inset - 4) ? j : k;
                    int m = along % rivetStep - rivetStep / 2;
                    int d = edge - inset;
                    if (m * m + d * d <= 4) { hgt = 1.35f; s = tone * 0.85f; }
                }
                if (vent && k > w / 4 && k < w * 3 / 4 && j > h / 3 && j < h * 2 / 3)
                {
                    bool slot = (j / 6) % 2 == 0;
                    hgt = slot ? 0.4f : 1f;
                    s = slot ? tone * 0.35f : tone * 0.8f;
                }
                height[i] = hgt;
                shade[i] = s;
            }
        }
    }
}
