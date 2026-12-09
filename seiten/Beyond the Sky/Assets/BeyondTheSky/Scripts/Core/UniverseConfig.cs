namespace BeyondTheSky
{
    /// <summary>
    /// Zentrale Zahlen des Universums. Einheit: 1 Unity-Einheit = 1 Meter.
    ///
    /// Maßstab: Planeten liegen etwa 200.000 km auseinander (jeder in einer eigenen Zone).
    /// Mit dem Reiseantrieb (50 km/s) dauert ein Flug von Planet zu Planet rund eine Stunde.
    /// Das All generiert sich in alle Richtungen endlos weiter.
    /// </summary>
    public static class UniverseConfig
    {
        public const string DefaultSeed = "BEYOND-THE-SKY";

        /// <summary>Kantenlänge eines Sektors (Würfel) in Metern.</summary>
        public const double SectorSize = 5000.0;

        /// <summary>Wie viele Sektoren um den Spieler herum geladen sind.</summary>
        public const int StreamRadius = 2;

        /// <summary>Ab dieser Entfernung zum Unity-Nullpunkt wird die Welt zurückgeschoben.</summary>
        public const float OriginShiftThreshold = 3000f;

        /// <summary>Höchsttempo des Reiseantriebs in m/s (50 km/s).</summary>
        public const double CruiseSpeed = 50_000.0;

        /// <summary>Typischer Abstand zwischen zwei Planeten (Größe einer Planeten-Zone), 200.000 km.</summary>
        public const double PlanetSpacing = 200_000_000.0;

        /// <summary>Typische Flugzeit von Planet zu Planet im Reiseflug (Stunden).</summary>
        public static double PlanetHopHours => PlanetSpacing / CruiseSpeed / 3600.0;

        public static string SeedText { get; private set; } = DefaultSeed;
        public static ulong Seed { get; private set; } = Hash.FromString(DefaultSeed);

        public static void SetSeed(string text)
        {
            if (string.IsNullOrWhiteSpace(text)) text = DefaultSeed;
            SeedText = text.Trim();
            Seed = Hash.FromString(SeedText);
        }
    }
}
