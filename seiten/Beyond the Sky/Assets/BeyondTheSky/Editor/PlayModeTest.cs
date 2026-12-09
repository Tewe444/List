using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace BeyondTheSky.EditorTools
{
    /// <summary>
    /// Echter Spielstart im Editor (auch im Batchmode): wartet 2 s, startet den Reiseantrieb,
    /// protokolliert 15 s lang Tempo, Zustand, Nachlade-Warteschlange und Bildrate, beendet dann Unity.
    /// Aufruf ohne -quit:  Unity -batchmode -projectPath … -executeMethod BeyondTheSky.EditorTools.PlayModeTest.Run
    /// </summary>
    [InitializeOnLoad]
    public static class PlayModeTest
    {
        private const string Flag = "BTS_PlayModeTest";
        private static double _t0 = -1;
        private static int _lastSecond = -1;
        private static int _errors;
        private static bool _cruiseStarted;
        private static bool _docked;
        private static bool _paused;
        private static int _maxPending;
        private static float _minFps = float.MaxValue;

        static PlayModeTest()
        {
            if (SessionState.GetBool(Flag, false)) Subscribe();
        }

        private static bool _subscribed;

        // Mit und ohne Domain-Neuladen beim Spielstart funktionieren
        private static void Subscribe()
        {
            if (_subscribed) return;
            _subscribed = true;
            EditorApplication.update += Tick;
            Application.logMessageReceived += (msg, stack, type) =>
            {
                if (type == LogType.Exception || type == LogType.Error) _errors++;
            };
        }

        [MenuItem("Beyond the Sky/Spieltest (15 s Reiseflug)")]
        public static void Run()
        {
            if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
            EditorSceneManager.OpenScene("Assets/Scenes/Main.unity");
            SessionState.SetBool(Flag, true);
            SessionState.SetFloat("BTS_PlayModeTestStart", (float)EditorApplication.timeSinceStartup);
            Subscribe();
            EditorApplication.EnterPlaymode();
        }

        private static void Tick()
        {
            // Sicherheitsnetz: nie ewig hängen
            if (EditorApplication.timeSinceStartup - SessionState.GetFloat("BTS_PlayModeTestStart", 0f) > 180.0)
                Finish("Zeitüberschreitung", 2);
            if (!EditorApplication.isPlaying) return;
            if (_t0 < 0) _t0 = EditorApplication.timeSinceStartup;
            double t = EditorApplication.timeSinceStartup - _t0;

            var fleet = Object.FindAnyObjectByType<PlayerFleet>();
            var ship = fleet != null ? fleet.carrier : Object.FindAnyObjectByType<ShipController>();
            var menu = Object.FindAnyObjectByType<MainMenu>();
            var map = Object.FindAnyObjectByType<StarMap>();
            if (menu != null && t > 0.5 && !_paused)
            {
                // Pause und Karte kurz öffnen und schließen
                menu.Open(false);
                bool frozen = Time.timeScale == 0f && GameUI.Blocking;
                menu.Close();
                if (map != null) map.Open();
                bool mapBlocks = GameUI.Blocking;
                if (map != null) map.Close();
                Debug.Log($"[Beyond the Sky] SPIELTEST Hauptmenü übersprungen {!menu.IsOpen}, Pause hält an {frozen}, Karte sperrt Eingabe {mapBlocks}, danach frei {!GameUI.Blocking && Time.timeScale == 1f}");
                _paused = true;
            }
            if (fleet != null && t > 1.0 && !_docked)
            {
                // Start im Jäger, dann auf die Korvette wechseln (liegt direkt daneben)
                Debug.Log($"[Beyond the Sky] SPIELTEST aktiv: {fleet.Active?.name}, wechsle → {fleet.Switch()}, jetzt {fleet.Active?.name}, angedockt {fleet.FighterDocked}");
                _docked = true;
            }
            var streamer = Object.FindAnyObjectByType<UniverseStreamer>();
            if (ship == null) { Finish("Kein Schiff in der Szene", 1); return; }

            var crew = ship.GetComponent<ShipCrew>();
            var ap = ship.GetComponent<ShipAutopilot>();
            var player = Object.FindAnyObjectByType<InteriorPlayer>();
            if (t > 2.0 && !_cruiseStarted)
            {
                // Ziel wählen, aufstehen: der Autopilot fliegt, die Figur läuft los
                if (ap != null) ap.CycleTarget();
                if (crew != null) crew.StandUp();
                if (player != null) player.scriptedMove = new Vector2(0f, 1f);
                _cruiseStarted = true;
            }
            int second = (int)t;
            if (second != _lastSecond)
            {
                _lastSecond = second;
                float fps = Time.unscaledDeltaTime > 0f ? 1f / Time.unscaledDeltaTime : 0f;
                int pending = streamer != null ? streamer.PendingCount : -1;
                if (t > 1.0) { _maxPending = Mathf.Max(_maxPending, pending); _minFps = Mathf.Min(_minFps, fps); }
                DVec3 w = FloatingOrigin.ToWorld(ship.transform.position);
                if (ap != null && crew != null && player != null)
                    Debug.Log($"[Beyond the Sky] SPIELTEST t={second}s sitzt {crew.Seated}, Autopilot '{ap.Status}', Figur {player.FeetLocalPosition}");
                Debug.Log($"[Beyond the Sky] SPIELTEST t={second}s Tempo {ship.Speed:F0} m/s, {ship.Cruise}, Weg {w.Magnitude / 1000.0:F1} km, " +
                          $"Warteschlange {pending}, geladen {(streamer != null ? streamer.LoadedCount : -1)}, FPS {fps:F0}, lokale Pos {ship.transform.position.magnitude:F0} m");
            }
            if (t > 17.0)
                Finish($"fertig – Fehler im Log: {_errors}, größte Warteschlange {_maxPending}, kleinste FPS {_minFps:F0}", _errors == 0 ? 0 : 1);
        }

        private static void Finish(string text, int code)
        {
            Debug.Log("[Beyond the Sky] SPIELTEST " + text);
            SessionState.SetBool(Flag, false);
            EditorApplication.update -= Tick;
            EditorApplication.Exit(code);
        }
    }
}
