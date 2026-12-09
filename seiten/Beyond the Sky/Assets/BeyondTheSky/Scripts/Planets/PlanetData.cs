using UnityEngine;

namespace BeyondTheSky
{
    public enum PlanetType
    {
        Mars = 0,     // großer roter Wüstenplanet
        Moon = 1,     // grauer Mond mit Mareflächen
        Ice = 2,      // Eisplanet mit Rissen
        Rock = 3,     // brauner Felsplanet
        Lava = 4,     // dunkler Vulkanplanet mit glühenden Spalten
        GasGiant = 5, // Gasriese mit Wolkenbändern, oft mit Ringen
        IceGiant = 6, // blau-türkiser Eisriese
        Ocean = 7,    // Ozeanwelt mit wenigen Inseln und Wolken
        Jungle = 8,   // grüne Dschungelwelt
        Toxic = 9,    // giftgrüne Wolkenwelt
        Desert = 10,  // Wüstenwelt mit Dünen
    }

    /// <summary>Ein Himmelskörper. Position in Weltkoordinaten (Meter, double).</summary>
    public sealed class PlanetData
    {
        public string name;
        public PlanetType type;
        public DVec3 position;
        public double radius;
        public Quaternion rotation = Quaternion.identity; // Achsneigung

        public Color colorA, colorB, colorC;
        public Vector3 noiseOffset;
        public float relief = 1f;
        public float craterAmount = 1f;

        public bool hasAtmosphere;
        public Color atmosphereColor;
        public float atmosphereHeight = 0.04f; // relativ zum Radius

        public bool hasRings;
        public float ringInner = 1.4f, ringOuter = 2.3f; // relativ zum Radius
        public Color ringColorA, ringColorB;
        public float ringSeed;

        // Merkmale: Vulkane (Mars) bzw. Sturm (Gasriesen) und eine Schlucht
        public Vector4 feature1, feature2, feature3; // xyz Richtung, w Stärke
        public Vector4 canyonNormal;                 // Ebene der Schlucht
        public Vector4 canyonDir;                    // Mitte der Schlucht

        public long cellKey; // aus welcher Großzelle (für Entladen); Kernplaneten = long.MinValue

        public GameObject surface;    // Darstellung im Scaled Space
        public GameObject atmosphere;
        public GameObject ring;

        public double DistanceToSurface(DVec3 p) => DVec3.Distance(p, position) - radius;

        /// <summary>Radius inklusive Ringen – für Abstände zwischen Planeten.</summary>
        public double OuterRadius => radius * (hasRings ? ringOuter : 1.0);

        public string TypeName => type switch
        {
            PlanetType.Mars => "Roter Planet",
            PlanetType.Moon => "Mond",
            PlanetType.Ice => "Eisplanet",
            PlanetType.Rock => "Felsplanet",
            PlanetType.Lava => "Lavaplanet",
            PlanetType.GasGiant => "Gasriese",
            PlanetType.IceGiant => "Eisriese",
            PlanetType.Ocean => "Ozeanwelt",
            PlanetType.Jungle => "Dschungelwelt",
            PlanetType.Toxic => "Giftwelt",
            PlanetType.Desert => "Wüstenwelt",
            _ => type.ToString(),
        };
    }
}
