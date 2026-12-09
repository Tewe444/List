using System;
using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>
    /// Startpunkt des Spiels. Setzt den Seed und startet die Universums-Generierung.
    /// Seed ändern: im Inspector am Objekt "Game" oder per Startparameter  -seed MEINSEED
    /// </summary>
    [DefaultExecutionOrder(-1000)]
    public class GameBootstrap : MonoBehaviour
    {
        [Tooltip("Aus diesem Text wird das ganze Universum erzeugt. Gleicher Seed = gleiche Welt.")]
        public string seed = UniverseConfig.DefaultSeed;

        [Tooltip("Anzahl unterschiedlicher Asteroiden-Formen.")]
        [Range(4, 32)] public int asteroidVariants = 14;

        public Material[] asteroidMaterials;
        public Transform playerFocus;

        private void Awake()
        {
            UniverseConfig.SetSeed(GameSession.PendingSeed ?? ReadSeedArgument() ?? seed);
            Debug.Log($"[Beyond the Sky] Seed '{UniverseConfig.SeedText}' → {UniverseConfig.Seed:X16}. " +
                      $"Planeten-Abstand ca. {UniverseConfig.PlanetSpacing / 1e6:F0}.000 km ≈ {UniverseConfig.PlanetHopHours:F1} h Reiseflug.");

            if (playerFocus == null && Camera.main != null) playerFocus = Camera.main.transform;

            var origin = GetComponent<FloatingOrigin>();
            if (origin == null) origin = gameObject.AddComponent<FloatingOrigin>();
            origin.focus = playerFocus;

            // Planeten zuerst, damit der Asteroiden-Streamer sie schon kennt
            var planets = GetComponent<PlanetSystem>();
            if (planets != null)
            {
                planets.Init(playerFocus);
                // Startblick: Richtung Mars, leicht daneben, damit das Asteroidenfeld mit im Bild ist
                if (planets.Planets.Count > 0 && playerFocus != null)
                {
                    Vector3 toMars = (planets.Planets[0].position - FloatingOrigin.ToWorld(playerFocus.position)).Normalized.ToVector3();
                    playerFocus.rotation = Quaternion.LookRotation(toMars, Vector3.up) * Quaternion.Euler(4f, -14f, 0f);
                }
            }

            var library = new AsteroidLibrary(UniverseConfig.Seed, asteroidVariants, asteroidMaterials);

            var streamer = GetComponent<UniverseStreamer>();
            if (streamer == null) streamer = gameObject.AddComponent<UniverseStreamer>();
            streamer.Init(library, playerFocus);
        }

        private static string ReadSeedArgument()
        {
            string[] args = Environment.GetCommandLineArgs();
            for (int i = 0; i < args.Length - 1; i++)
                if (string.Equals(args[i], "-seed", StringComparison.OrdinalIgnoreCase))
                    return args[i + 1];
            return null;
        }
    }
}
