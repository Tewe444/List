using System;

namespace BeyondTheSky
{
    /// <summary>Ganzzahlige Sektor-Koordinate. long, damit das All praktisch unendlich ist.</summary>
    public readonly struct SectorCoord : IEquatable<SectorCoord>
    {
        public readonly long x, y, z;

        public SectorCoord(long x, long y, long z)
        {
            this.x = x; this.y = y; this.z = z;
        }

        public static SectorCoord FromWorld(DVec3 p)
        {
            double s = UniverseConfig.SectorSize;
            return new SectorCoord((long)Math.Floor(p.x / s), (long)Math.Floor(p.y / s), (long)Math.Floor(p.z / s));
        }

        /// <summary>Ecke mit den kleinsten Koordinaten.</summary>
        public DVec3 Min
        {
            get
            {
                double s = UniverseConfig.SectorSize;
                return new DVec3(x * s, y * s, z * s);
            }
        }

        public DVec3 Center
        {
            get
            {
                double h = UniverseConfig.SectorSize * 0.5;
                return Min + new DVec3(h, h, h);
            }
        }

        public long SqrDistance(SectorCoord o)
        {
            long dx = x - o.x, dy = y - o.y, dz = z - o.z;
            return dx * dx + dy * dy + dz * dz;
        }

        public bool Equals(SectorCoord o) => x == o.x && y == o.y && z == o.z;
        public override bool Equals(object obj) => obj is SectorCoord o && Equals(o);
        public override int GetHashCode() => HashCode.Combine(x, y, z);
        public override string ToString() => $"[{x}, {y}, {z}]";
    }
}
