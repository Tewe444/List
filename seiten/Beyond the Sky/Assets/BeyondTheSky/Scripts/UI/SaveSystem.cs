using System;
using System.Collections.Generic;
using System.IO;
using UnityEngine;
using UnityEngine.InputSystem;

namespace BeyondTheSky
{
    [Serializable]
    public class ShipState
    {
        public double x, y, z;
        public Quaternion rotation;
        public Vector3 velocity;
        public float throttle, shield, hull;
    }

    [Serializable]
    public class SaveData
    {
        public int version = 1;
        public string seed;
        public string savedAt;
        public double playSeconds;
        public string active;          // "fighter" oder "carrier"
        public bool fighterDocked;
        public ShipState carrier, fighter;
        public string autopilotTarget;
        public bool autopilotActive;
        public List<long> destroyedAsteroids = new List<long>();
    }

    /// <summary>
    /// Speichert den Spielstand (Datei savegame.json im Benutzerordner des Spiels): automatisch alle 2 Minuten,
    /// beim Beenden und mit F5. Lädt einen Stand, wenn das Hauptmenü "Fortsetzen" gewählt hat.
    /// </summary>
    [DefaultExecutionOrder(60)]
    public class SaveSystem : MonoBehaviour
    {
        public float autosaveInterval = 120f;
        public static string FilePath => Path.Combine(Application.persistentDataPath, "savegame.json");
        public static bool Exists => File.Exists(FilePath);

        public double PlaySeconds { get; private set; }
        public float LastSaveTime { get; private set; } = -100f;
        private float _sinceSave;

        private void Start()
        {
            if (GameSession.PendingLoad != null)
            {
                Apply(GameSession.PendingLoad);
                GameSession.PendingLoad = null;
            }
        }

        private void Update()
        {
            if (GameUI.MenuOpen && MainMenu.Instance != null && MainMenu.Instance.IsMainMenu) return; // Spiel läuft noch nicht
            PlaySeconds += Time.deltaTime;
            _sinceSave += Time.unscaledDeltaTime;
            Keyboard kb = Keyboard.current;
            if (kb != null && kb.f5Key.wasPressedThisFrame) SaveNow(true);
            if (_sinceSave >= autosaveInterval) SaveNow(false);
        }

        private void OnApplicationQuit()
        {
            if (MainMenu.Instance == null || !MainMenu.Instance.IsMainMenu) SaveNow(false);
        }

        public bool SaveNow(bool announce)
        {
            _sinceSave = 0f;
            if (SelfTest.Active) return true; // Selbsttest überschreibt nie den echten Spielstand
            PlayerFleet fleet = PlayerFleet.Instance;
            if (fleet == null || fleet.RespawnIn > 0f) return false; // nicht mitten in einer Explosion
            try
            {
                Write(Capture(), FilePath);
                LastSaveTime = Time.unscaledTime;
                if (announce && fleet.Active != null) fleet.Active.ShowMessage("Spiel gespeichert");
                return true;
            }
            catch (Exception e)
            {
                Debug.LogWarning("[Beyond the Sky] Speichern fehlgeschlagen: " + e.Message);
                return false;
            }
        }

        public static void Write(SaveData d, string path)
        {
            string tmp = path + ".tmp";
            File.WriteAllText(tmp, JsonUtility.ToJson(d, true));
            if (File.Exists(path)) File.Delete(path);
            File.Move(tmp, path); // erst fertig schreiben, dann ersetzen
        }

        public static SaveData Read(string path)
        {
            try
            {
                if (!File.Exists(path)) return null;
                var d = JsonUtility.FromJson<SaveData>(File.ReadAllText(path));
                return d != null && !string.IsNullOrEmpty(d.seed) ? d : null;
            }
            catch (Exception e)
            {
                Debug.LogWarning("[Beyond the Sky] Spielstand unlesbar: " + e.Message);
                return null;
            }
        }

        // ---------- Erfassen / Anwenden ----------

        public SaveData Capture()
        {
            PlayerFleet fleet = PlayerFleet.Instance != null ? PlayerFleet.Instance : FindAnyObjectByType<PlayerFleet>();
            var d = new SaveData
            {
                seed = UniverseConfig.SeedText,
                savedAt = DateTime.Now.ToString("yyyy-MM-dd HH:mm"),
                playSeconds = PlaySeconds,
                active = fleet.Active == fleet.fighter ? "fighter" : "carrier",
                fighterDocked = fleet.FighterDocked,
                carrier = State(fleet.carrier),
                fighter = State(fleet.fighter),
            };
            var ap = fleet.carrier.GetComponent<ShipAutopilot>();
            if (ap != null && ap.Target != null)
            {
                d.autopilotTarget = ap.Target.name;
                d.autopilotActive = ap.Active;
            }
            var streamer = UniverseStreamer.Instance != null ? UniverseStreamer.Instance : FindAnyObjectByType<UniverseStreamer>();
            if (streamer != null) d.destroyedAsteroids.AddRange(streamer.DestroyedKeys);
            return d;
        }

        private static ShipState State(ShipController s)
        {
            DVec3 w = FloatingOrigin.ToWorld(s.transform.position);
            var h = s.GetComponent<ShipHealth>();
            return new ShipState
            {
                x = w.x, y = w.y, z = w.z,
                rotation = s.transform.rotation,
                velocity = s.Velocity,
                throttle = s.throttle,
                shield = h != null ? h.shield : 0f,
                hull = h != null ? h.hull : 0f,
            };
        }

        public void Apply(SaveData d)
        {
            PlayerFleet fleet = PlayerFleet.Instance != null ? PlayerFleet.Instance : FindAnyObjectByType<PlayerFleet>();
            if (fleet == null || d == null) return;
            PlaySeconds = d.playSeconds;

            var streamer = UniverseStreamer.Instance != null ? UniverseStreamer.Instance : FindAnyObjectByType<UniverseStreamer>();
            if (streamer != null && d.destroyedAsteroids != null)
                foreach (long k in d.destroyedAsteroids) streamer.MarkDestroyed(k);

            // Ursprung zum Spieler legen, dann beide Schiffe setzen
            ShipState main = d.active == "fighter" && !d.fighterDocked ? d.fighter : d.carrier;
            FloatingOrigin.SetOrigin(new DVec3(main.x, main.y, main.z));
            Place(fleet.carrier, d.carrier);
            if (d.fighterDocked) fleet.Dock();
            else
            {
                if (fleet.FighterDocked) fleet.Launch();
                Place(fleet.fighter, d.fighter);
            }
            fleet.TakeControl(d.active == "fighter" && !d.fighterDocked ? fleet.fighter : fleet.carrier);

            var ap = fleet.carrier.GetComponent<ShipAutopilot>();
            if (ap != null && !string.IsNullOrEmpty(d.autopilotTarget) && PlanetSystem.Instance != null)
            {
                foreach (PlanetData p in PlanetSystem.Instance.Planets)
                    if (p.name == d.autopilotTarget) { ap.SetTarget(p); break; }
                if (d.autopilotActive && ap.Target != null) ap.Engage();
            }
            Debug.Log($"[Beyond the Sky] SPIELSTAND geladen: Seed '{d.seed}', {d.savedAt}, {(int)(d.playSeconds / 60)} min gespielt, aktiv {d.active}");
        }

        private static void Place(ShipController s, ShipState st)
        {
            s.ResetMotion();
            s.transform.SetPositionAndRotation(FloatingOrigin.ToLocal(new DVec3(st.x, st.y, st.z)), st.rotation);
            s.SetVelocity(st.velocity);
            s.throttle = st.throttle;
            var h = s.GetComponent<ShipHealth>();
            if (h != null && st.hull > 0f)
            {
                h.Repair();
                h.shield = Mathf.Min(st.shield, h.maxShield);
                h.hull = Mathf.Min(st.hull, h.maxHull);
            }
        }
    }
}
