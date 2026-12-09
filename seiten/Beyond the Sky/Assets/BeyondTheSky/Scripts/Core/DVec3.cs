using System;
using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>
    /// Weltposition in doppelter Genauigkeit. Das Universum ist zu groß für float,
    /// deshalb rechnen alle Weltkoordinaten in double und werden erst relativ zum
    /// Floating Origin in Unity-Positionen (float) umgewandelt.
    /// </summary>
    [Serializable]
    public struct DVec3 : IEquatable<DVec3>
    {
        public double x, y, z;

        public static readonly DVec3 zero = new DVec3(0, 0, 0);

        public DVec3(double x, double y, double z)
        {
            this.x = x; this.y = y; this.z = z;
        }

        public double SqrMagnitude => x * x + y * y + z * z;
        public double Magnitude => Math.Sqrt(SqrMagnitude);

        public DVec3 Normalized
        {
            get
            {
                double m = Magnitude;
                return m > 1e-12 ? this / m : zero;
            }
        }

        public static DVec3 operator +(DVec3 a, DVec3 b) => new DVec3(a.x + b.x, a.y + b.y, a.z + b.z);
        public static DVec3 operator -(DVec3 a, DVec3 b) => new DVec3(a.x - b.x, a.y - b.y, a.z - b.z);
        public static DVec3 operator -(DVec3 a) => new DVec3(-a.x, -a.y, -a.z);
        public static DVec3 operator *(DVec3 a, double s) => new DVec3(a.x * s, a.y * s, a.z * s);
        public static DVec3 operator *(double s, DVec3 a) => new DVec3(a.x * s, a.y * s, a.z * s);
        public static DVec3 operator /(DVec3 a, double s) => new DVec3(a.x / s, a.y / s, a.z / s);

        public static implicit operator DVec3(Vector3 v) => new DVec3(v.x, v.y, v.z);

        public Vector3 ToVector3() => new Vector3((float)x, (float)y, (float)z);

        public static double Distance(DVec3 a, DVec3 b) => (a - b).Magnitude;

        public bool Equals(DVec3 o) => x == o.x && y == o.y && z == o.z;
        public override bool Equals(object obj) => obj is DVec3 o && Equals(o);
        public override int GetHashCode() => HashCode.Combine(x, y, z);
        public override string ToString() => $"({x:F1}, {y:F1}, {z:F1})";
    }
}
