using System.Collections;
using System.IO;
using System.Text;
using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>
    /// Selbsttest des fertigen Spiels (Start mit "-bts-selftest &lt;Ordner&gt;"): klickt sich stumm durch
    /// Hauptmenü, Flug, Kampf, Sternenkarte, Pause und Einstellungen, macht Bildschirmfotos und beendet sich.
    /// Speichert nichts und ändert keine Einstellungen.
    /// </summary>
    public class SelfTest : MonoBehaviour
    {
        public static bool Active { get; private set; }
        private string _dir;
        private int _errors;
        private readonly StringBuilder _report = new StringBuilder();

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
        private static void Boot()
        {
            string[] args = System.Environment.GetCommandLineArgs();
            for (int i = 0; i < args.Length; i++)
            {
                if (args[i] != "-bts-selftest") continue;
                Active = true;
                var go = new GameObject("SelfTest");
                DontDestroyOnLoad(go);
                var t = go.AddComponent<SelfTest>();
                t._dir = i + 1 < args.Length && !args[i + 1].StartsWith("-") ? args[i + 1] : Path.Combine(Application.persistentDataPath, "SelfTest");
                return;
            }
        }

        private void Start()
        {
            Directory.CreateDirectory(_dir);
            Application.logMessageReceived += (msg, stack, type) =>
            {
                if (type == LogType.Error || type == LogType.Exception) { _errors++; Log("FEHLER: " + msg); }
            };
            StartCoroutine(Run());
        }

        private void Log(string s)
        {
            _report.AppendLine($"[{Time.realtimeSinceStartup:F1}s] {s}");
            Debug.Log("[Beyond the Sky] SELBSTTEST " + s);
        }

        private IEnumerator Shot(string name)
        {
            yield return new WaitForEndOfFrame();
            ScreenCapture.CaptureScreenshot(Path.Combine(_dir, name + ".png"));
            yield return new WaitForSecondsRealtime(0.6f);
            Log("Bild " + name);
        }

        private IEnumerator Run()
        {
            yield return new WaitForSecondsRealtime(4f);
            MainMenu menu = MainMenu.Instance;
            Log($"Hauptmenü offen {menu != null && menu.IsOpen && menu.IsMainMenu}, Zeit steht {Time.timeScale == 0f}, Musik {GameAudio.Instance != null && GameAudio.Instance.MusicPlaying}");
            yield return Shot("01_Hauptmenue");

            GameSession.StartNew("SELBSTTEST");
            yield return new WaitForSecondsRealtime(5f);
            PlayerFleet fleet = PlayerFleet.Instance;
            if (fleet == null) { Log("FEHLER: kein Spiel nach Neues Spiel"); Finish(); yield break; }
            fleet.Active.SetVelocity(fleet.Active.transform.forward * 210f); // gleitet mit Schwung (Schub zählt nur bei gedrücktem W)
            yield return new WaitForSecondsRealtime(2f);
            Log($"Spiel läuft: Seed {UniverseConfig.SeedText}, Schiff {fleet.Active.name}, Tempo {fleet.Active.Speed:F0} m/s, Triebwerk hörbar {GameAudio.Instance != null && GameAudio.Instance.EnginePlaying}, Steuerung frei {!GameUI.Blocking && Time.timeScale == 1f}");
            yield return Shot("02_Flug");

            // Kampf: Drohnen holen, Meteoritenwarnung, ein paar Sekunden feuern
            var spawner = FindAnyObjectByType<EnemySpawner>();
            var meteors = FindAnyObjectByType<MeteorShower>();
            if (spawner != null) spawner.SpawnWave(fleet.Active, 2);
            if (meteors != null) meteors.Warn(fleet.Active, 6f);
            int before = GameAudio.PlayCount;
            var weapons = fleet.Active.GetComponent<ShipWeapons>();
            for (float t = 0f; t < 2.5f; t += Time.deltaTime)
            {
                if (weapons != null) weapons.Tick(Time.deltaTime, true, t > 1.8f);
                yield return null;
            }
            yield return Shot("03_Kampf");
            Log($"Kampf: {GameAudio.PlayCount - before} Geräusche abgespielt, Schüsse {(weapons != null ? weapons.ShotsFired : 0)}");

            var map = FindAnyObjectByType<StarMap>();
            if (map != null)
            {
                map.Open();
                yield return new WaitForSecondsRealtime(0.5f);
                yield return Shot("04_Sternenkarte");
                map.Close();
            }

            menu = MainMenu.Instance; // nach dem Neuladen gibt es ein neues Menü
            if (menu != null)
            {
                menu.Open(false);
                yield return new WaitForSecondsRealtime(0.4f);
                yield return Shot("05_Pause");
                menu.ShowSettings(true);
                yield return new WaitForSecondsRealtime(0.4f);
                yield return Shot("06_Einstellungen");
                menu.ShowSettings(false);
                menu.Close();
            }

            fleet.Active.throttle = 0f;
            yield return new WaitForSecondsRealtime(0.5f);
            Finish();
        }

        private void Finish()
        {
            Log($"fertig – Fehler im Log: {_errors}, Geräusche gesamt {GameAudio.PlayCount}, Auflösung {Screen.width}x{Screen.height}");
            File.WriteAllText(Path.Combine(_dir, "selbsttest.txt"), _report.ToString());
            Application.Quit();
        }
    }
}
