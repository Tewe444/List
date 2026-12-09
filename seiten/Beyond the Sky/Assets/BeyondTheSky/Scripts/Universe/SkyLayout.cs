using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>
    /// Richtungen von Sonne und Erde aus dem Seed. Gemeinsam genutzt von der Skybox
    /// und der Planetenplatzierung (damit z. B. der Mars vom Start aus beleuchtet ist).
    /// </summary>
    public static class SkyLayout
    {
        public static void Compute(ulong seed, out Vector3 sunDir, out Vector3 earthDir)
        {
            var rng = new SeededRandom(Hash.Combine(seed, 0x5C7B0CUL));

            sunDir = rng.OnUnitSphere();
            sunDir.y = Mathf.Abs(sunDir.y) * 0.5f + 0.1f; // Sonne eher etwas oberhalb
            sunDir.Normalize();

            // Erde seitlich zur Sonne, damit man Tag- und Nachtseite sieht
            earthDir = Vector3.forward;
            for (int i = 0; i < 64; i++)
            {
                earthDir = rng.OnUnitSphere();
                float angle = Vector3.Angle(sunDir, earthDir);
                if (angle > 75f && angle < 120f && Mathf.Abs(earthDir.y) < 0.6f) break;
            }
            earthDir.Normalize();
        }
    }
}
