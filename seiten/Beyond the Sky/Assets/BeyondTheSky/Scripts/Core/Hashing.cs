using System;
using System.Text;
using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>
    /// Deterministische Hashes. Gleicher Seed + gleiche Koordinate = immer gleiches Ergebnis,
    /// auf jedem Rechner. Bewusst kein UnityEngine.Random und kein string.GetHashCode.
    /// </summary>
    public static class Hash
    {
        public static ulong SplitMix(ulong x)
        {
            x += 0x9E3779B97F4A7C15UL;
            x = (x ^ (x >> 30)) * 0xBF58476D1CE4E5B9UL;
            x = (x ^ (x >> 27)) * 0x94D049BB133111EBUL;
            return x ^ (x >> 31);
        }

        public static ulong Combine(ulong a, ulong b) => SplitMix(a ^ SplitMix(b));

        public static ulong Of(ulong seed, long x, long y, long z, ulong salt = 0)
        {
            ulong h = SplitMix(seed ^ (salt * 0xD6E8FEB86659FD93UL));
            h = Combine(h, (ulong)x);
            h = Combine(h, (ulong)y);
            h = Combine(h, (ulong)z);
            return h;
        }

        /// <summary>FNV-1a über UTF-8, danach SplitMix. Für Text-Seeds.</summary>
        public static ulong FromString(string s)
        {
            ulong h = 0xCBF29CE484222325UL;
            foreach (byte b in Encoding.UTF8.GetBytes(s ?? string.Empty))
            {
                h ^= b;
                h *= 0x100000001B3UL;
            }
            return SplitMix(h);
        }

        /// <summary>Hash auf [0,1).</summary>
        public static double ToUnit(ulong h) => (h >> 11) * (1.0 / 9007199254740992.0);
    }

    /// <summary>Kleiner deterministischer Zufallsgenerator (SplitMix64). Als lokale Variable benutzen.</summary>
    public struct SeededRandom
    {
        private ulong _state;

        public SeededRandom(ulong seed)
        {
            _state = seed == 0 ? 0x2545F4914F6CDD1DUL : seed;
        }

        public ulong NextULong()
        {
            _state += 0x9E3779B97F4A7C15UL;
            ulong z = _state;
            z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9UL;
            z = (z ^ (z >> 27)) * 0x94D049BB133111EBUL;
            return z ^ (z >> 31);
        }

        public double NextDouble() => (NextULong() >> 11) * (1.0 / 9007199254740992.0);
        public float Value => (float)NextDouble();

        public float Range(float min, float max) => min + (max - min) * Value;
        public double Range(double min, double max) => min + (max - min) * NextDouble();

        /// <summary>Ganzzahl in [min, maxExclusive).</summary>
        public int Range(int min, int maxExclusive)
        {
            if (maxExclusive <= min) return min;
            return min + (int)(NextULong() % (ulong)(maxExclusive - min));
        }

        public Vector3 OnUnitSphere()
        {
            float z = Range(-1f, 1f);
            float t = Range(0f, Mathf.PI * 2f);
            float r = Mathf.Sqrt(1f - z * z);
            return new Vector3(r * Mathf.Cos(t), r * Mathf.Sin(t), z);
        }

        public Vector3 InsideUnitSphere() => OnUnitSphere() * Mathf.Pow(Value, 1f / 3f);

        /// <summary>Gleichverteilte Rotation (Shoemake).</summary>
        public Quaternion Rotation()
        {
            float u1 = Value, u2 = Value * Mathf.PI * 2f, u3 = Value * Mathf.PI * 2f;
            float a = Mathf.Sqrt(1f - u1), b = Mathf.Sqrt(u1);
            return new Quaternion(a * Mathf.Sin(u2), a * Mathf.Cos(u2), b * Mathf.Sin(u3), b * Mathf.Cos(u3));
        }
    }

    /// <summary>Deterministisches Value-Noise (3D und kachelbares 2D).</summary>
    public static class Noise
    {
        private static double Lattice(ulong seed, long x, long y, long z) =>
            Hash.ToUnit(Hash.Of(seed, x, y, z)) * 2.0 - 1.0;

        private static double Fade(double t) => t * t * t * (t * (t * 6 - 15) + 10);

        private static double Lerp(double a, double b, double t) => a + (b - a) * t;

        /// <summary>Value-Noise in [-1,1].</summary>
        public static double Value(ulong seed, double x, double y, double z)
        {
            long ix = (long)Math.Floor(x), iy = (long)Math.Floor(y), iz = (long)Math.Floor(z);
            double fx = Fade(x - ix), fy = Fade(y - iy), fz = Fade(z - iz);

            double c000 = Lattice(seed, ix, iy, iz), c100 = Lattice(seed, ix + 1, iy, iz);
            double c010 = Lattice(seed, ix, iy + 1, iz), c110 = Lattice(seed, ix + 1, iy + 1, iz);
            double c001 = Lattice(seed, ix, iy, iz + 1), c101 = Lattice(seed, ix + 1, iy, iz + 1);
            double c011 = Lattice(seed, ix, iy + 1, iz + 1), c111 = Lattice(seed, ix + 1, iy + 1, iz + 1);

            double x00 = Lerp(c000, c100, fx), x10 = Lerp(c010, c110, fx);
            double x01 = Lerp(c001, c101, fx), x11 = Lerp(c011, c111, fx);
            return Lerp(Lerp(x00, x10, fy), Lerp(x01, x11, fy), fz);
        }

        /// <summary>Fraktales Rauschen, ungefähr in [-1,1].</summary>
        public static double Fbm(ulong seed, double x, double y, double z, int octaves, double lacunarity = 2.0, double gain = 0.5)
        {
            double sum = 0, amp = 1, norm = 0;
            for (int i = 0; i < octaves; i++)
            {
                sum += Value(seed + (ulong)i * 1013UL, x, y, z) * amp;
                norm += amp;
                amp *= gain;
                x *= lacunarity; y *= lacunarity; z *= lacunarity;
            }
            return sum / norm;
        }

        /// <summary>Gratartiges Rauschen in [0,1] – gut für Felsrücken und Risse.</summary>
        public static double Ridged(ulong seed, double x, double y, double z, int octaves)
        {
            double sum = 0, amp = 1, norm = 0;
            for (int i = 0; i < octaves; i++)
            {
                double n = 1.0 - Math.Abs(Value(seed + (ulong)i * 7919UL, x, y, z));
                sum += n * n * amp;
                norm += amp;
                amp *= 0.5;
                x *= 2.0; y *= 2.0; z *= 2.0;
            }
            return sum / norm;
        }

        private static long Wrap(long v, long period) => ((v % period) + period) % period;

        /// <summary>Kachelbares 2D-Value-Noise. Periode in Gitterzellen.</summary>
        public static double ValuePeriodic(ulong seed, double x, double y, long period)
        {
            long ix = (long)Math.Floor(x), iy = (long)Math.Floor(y);
            double fx = Fade(x - ix), fy = Fade(y - iy);
            long x0 = Wrap(ix, period), x1 = Wrap(ix + 1, period);
            long y0 = Wrap(iy, period), y1 = Wrap(iy + 1, period);
            double a = Lattice(seed, x0, y0, 0), b = Lattice(seed, x1, y0, 0);
            double c = Lattice(seed, x0, y1, 0), d = Lattice(seed, x1, y1, 0);
            return Lerp(Lerp(a, b, fx), Lerp(c, d, fx), fy);
        }

        /// <summary>Kachelbares fraktales Rauschen. u,v in [0,1).</summary>
        public static double FbmPeriodic(ulong seed, double u, double v, long basePeriod, int octaves, double gain = 0.5)
        {
            double sum = 0, amp = 1, norm = 0;
            long period = basePeriod;
            for (int i = 0; i < octaves; i++)
            {
                sum += ValuePeriodic(seed + (ulong)i * 1013UL, u * period, v * period, period) * amp;
                norm += amp;
                amp *= gain;
                period *= 2;
            }
            return sum / norm;
        }
    }
}
