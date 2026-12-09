using UnityEngine;

namespace BeyondTheSky
{
    public enum WeaponType { None, Laser, Plasma, Rail, Missile }

    /// <summary>Werte einer Waffenart.</summary>
    public struct WeaponStats
    {
        public string name;
        public float interval;   // Sekunden zwischen Schüssen
        public float speed;      // Geschosstempo (m/s), 0 = sofort (Railgun)
        public float damage;
        public float splash;     // Explosionsradius (m), 0 = keiner
        public float range;      // m
        public Color color;      // HDR-Farbe des Geschosses
        public bool secondary;   // rechte Maustaste statt linker
    }

    public static class Weapons
    {
        public static readonly WeaponType[] All = { WeaponType.None, WeaponType.Laser, WeaponType.Plasma, WeaponType.Rail, WeaponType.Missile };

        public static WeaponStats Get(WeaponType t)
        {
            switch (t)
            {
                case WeaponType.Laser:
                    return new WeaponStats { name = "Pulslaser", interval = 0.14f, speed = 1500f, damage = 10f, range = 2500f, color = new Color(1f, 0.25f, 0.15f) * 9f };
                case WeaponType.Plasma:
                    return new WeaponStats { name = "Plasmakanone", interval = 0.5f, speed = 700f, damage = 45f, splash = 14f, range = 2200f, color = new Color(0.3f, 1f, 0.45f) * 7f };
                case WeaponType.Rail:
                    return new WeaponStats { name = "Railgun", interval = 1.6f, speed = 0f, damage = 140f, range = 5000f, color = new Color(0.55f, 0.75f, 1f) * 8f };
                case WeaponType.Missile:
                    return new WeaponStats { name = "Raketenwerfer", interval = 1.1f, speed = 900f, damage = 170f, splash = 40f, range = 6000f, color = new Color(1f, 0.6f, 0.2f) * 8f, secondary = true };
                default:
                    return new WeaponStats { name = "– leer –" };
            }
        }
    }

    /// <summary>Alles, was Schaden nehmen kann.</summary>
    public interface IDamageable
    {
        void TakeDamage(float amount, Vector3 point);
    }
}
