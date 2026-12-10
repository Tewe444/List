using UnityEngine;
using UnityEngine.InputSystem;

namespace BeyondTheSky
{
    /// <summary>Hauptmenü (beim Start, über dem Weltraum) und Pausenmenü (Esc).</summary>
    [DefaultExecutionOrder(100)]
    public class MainMenu : MonoBehaviour
    {
        public static MainMenu Instance { get; private set; }
        public SaveSystem saveSystem;

        public bool IsOpen { get; private set; }
        public bool IsMainMenu { get; private set; }
        private string _seedText;
        private SaveData _save;
        private string _note;
        private GUIStyle _title, _sub, _label, _button, _field, _small;

        private void Awake()
        {
            Instance = this;
            GameUI.MenuOpen = GameUI.MapOpen = false;
        }

        private void Start()
        {
            _seedText = UniverseConfig.SeedText;
            if (!GameSession.SkipMenu && !Application.isBatchMode) Open(true);
            GameSession.SkipMenu = false;
        }

        public void Open(bool mainMenu)
        {
            IsOpen = true;
            IsMainMenu = mainMenu;
            GameUI.MenuOpen = true;
            Time.timeScale = 0f;
            Cursor.lockState = CursorLockMode.None;
            _save = SaveSystem.Read(SaveSystem.FilePath);
            _note = null;
        }

        public void Close()
        {
            ShowSettings(false);
            IsOpen = false;
            IsMainMenu = false;
            GameUI.MenuOpen = false;
            Time.timeScale = 1f;
        }

        private void Update()
        {
            Keyboard kb = Keyboard.current;
            bool esc = (kb != null && kb.escapeKey.wasPressedThisFrame) || Pad.Menu;
            if (!esc || GameUI.EscConsumedFrame == Time.frameCount) return;
            if (GameUI.MapOpen) return;
            if (_settings) ShowSettings(false);
            else if (!IsOpen) Open(false);
            else if (!IsMainMenu) Close();
        }

        private void Styles()
        {
            if (_title != null) return;
            _title = Hud.Title;
            _sub = new GUIStyle(Hud.CenterSmall) { fontSize = 15 };
            _label = new GUIStyle(Hud.Body) { alignment = TextAnchor.MiddleLeft };
            _small = new GUIStyle(Hud.CenterSmall) { wordWrap = true };
            _small.normal.textColor = Hud.Faint;
            _button = Hud.Button;
            _field = Hud.Field;
        }

        private void OnGUI()
        {
            if (!IsOpen) return;
            Styles();
            GUI.depth = -100;
            GUI.color = new Color(0f, 0.01f, 0.03f, IsMainMenu ? 0.55f : 0.65f);
            GUI.DrawTexture(new Rect(0, 0, Screen.width, Screen.height), GameUI.White);
            GUI.color = Color.white;

            float w = 440f, x = (Screen.width - w) * 0.5f;
            float y = Screen.height * 0.16f;
            GUI.Label(new Rect(0, y, Screen.width, 80), "BEYOND THE SKY", _title);
            GUI.Label(new Rect(0, y + 70, Screen.width, 30), IsMainMenu ? "Ein endloses Universum aus einem einzigen Wort" : "Pause", _sub);
            y += 140f;

            if (_settings)
            {
                SettingsPanel(x - 40, y, w + 80);
                return;
            }

            if (IsMainMenu)
            {
                GUI.Label(new Rect(x, y, w, 26), "Seed  ·  aus diesem Wort entsteht dein Universum", _label);
                y += 30f;
                GUI.SetNextControlName("seed");
                _seedText = GUI.TextField(new Rect(x, y, w - 110, 40), _seedText ?? "", 40, _field);
                if (Btn(new Rect(x + w - 100, y, 100, 40), "Würfeln", _button)) _seedText = RandomSeed();
                y += 56f;
                if (Btn(new Rect(x, y, w, 50), "Neues Spiel", _button)) GameSession.StartNew(_seedText);
                y += 60f;
                GUI.enabled = _save != null;
                string cont = _save != null
                    ? $"Fortsetzen  <size=13><color={Hud.FaintHex}>„{_save.seed}“ · {(int)(_save.playSeconds / 60)} min · {_save.savedAt}</color></size>"
                    : $"Fortsetzen  <size=13><color={Hud.FaintHex}>kein Spielstand</color></size>";
                if (Btn(new Rect(x, y, w, 50), cont, _button)) GameSession.Continue(_save);
                GUI.enabled = true;
                y += 60f;
                if (Btn(new Rect(x, y, w * 0.5f - 5, 44), "Einstellungen", _button)) ShowSettings(true);
                if (Btn(new Rect(x + w * 0.5f + 5, y, w * 0.5f - 5, 44), "Beenden", _button)) GameSession.Quit();
                y += 60f;
                GUI.Label(new Rect(x - 60, y, w + 120, 60),
                    _save != null ? "Ein neues Spiel überschreibt den Spielstand beim nächsten Speichern." :
                    "Gleicher Seed, gleiches Universum. So kannst du deine Welt mit anderen teilen", _small);
                return;
            }

            if (Btn(new Rect(x, y, w, 50), "Weiter", _button)) Close();
            y += 60f;
            if (Btn(new Rect(x, y, w, 50), "Speichern", _button))
                _note = saveSystem != null && saveSystem.SaveNow(false) ? "Gespeichert!" : "Speichern gerade nicht möglich";
            y += 60f;
            if (Btn(new Rect(x, y, w, 44), "Einstellungen", _button)) ShowSettings(true);
            y += 54f;
            if (Btn(new Rect(x, y, w, 50), "Speichern und zum Hauptmenü", _button))
            {
                if (saveSystem != null) saveSystem.SaveNow(false);
                GameSession.BackToMenu();
            }
            y += 60f;
            if (Btn(new Rect(x, y, w, 44), "Speichern und beenden", _button))
            {
                if (saveSystem != null) saveSystem.SaveNow(false);
                GameSession.Quit();
            }
            y += 56f;
            GUI.Label(new Rect(x - 60, y, w + 120, 30), _note ?? $"Seed „{UniverseConfig.SeedText}“ · F5 = schnell speichern · Esc = weiter", _small);
        }

        private bool _settings;

        public void ShowSettings(bool on)
        {
            if (!on && _settings && !SelfTest.Active) GameSettings.Save();
            _settings = on;
        }

        private bool Btn(Rect r, string text, GUIStyle style)
        {
            bool b = GUI.Button(r, text, style);
            if (b) GameAudio.Play2D(Sfx.Ui, 0.35f, 1.7f);
            return b;
        }

        private float Slider(ref float y, float x, float w, string label, float value, float min, float max, string shown)
        {
            GUI.Label(new Rect(x, y, 200, 30), label, _label);
            float v = Hud.Slider(new Rect(x + 200, y + 4, w - 290, 22), value, min, max);
            GUI.Label(new Rect(x + w - 70, y, 70, 30), shown, _label);
            y += 42f;
            return v;
        }

        private void SettingsPanel(float x, float y, float w)
        {
            GUI.Label(new Rect(x, y, w, 30), "Einstellungen", _label);
            y += 44f;
            GameSettings.Master = Slider(ref y, x, w, "Lautstärke gesamt", GameSettings.Master, 0f, 1f, $"{GameSettings.Master:P0}");
            GameSettings.Music = Slider(ref y, x, w, "Musik", GameSettings.Music, 0f, 1f, $"{GameSettings.Music:P0}");
            GameSettings.Effects = Slider(ref y, x, w, "Effekte", GameSettings.Effects, 0f, 1f, $"{GameSettings.Effects:P0}");
            GameSettings.Mouse = Slider(ref y, x, w, "Maus-Empfindlichkeit", GameSettings.Mouse, 0.25f, 3f, $"{GameSettings.Mouse:F2}×");
            GameSettings.Apply();
            GUI.Label(new Rect(x, y, 200, 34), "Reise-Zwischensequenz", _label);
            GUI.Label(new Rect(x, y + 22, 260, 20), $"<size=12><color={Hud.FaintHex}>Autopilot + Reiseantrieb, Zeitraffer ×1000</color></size>", _label);
            if (Btn(new Rect(x + 290, y + 4, w - 290, 34), GameSettings.TravelCutscene ? $"<color={Hud.AccentHex}>An</color>" : "Aus", _button))
                GameSettings.TravelCutscene = !GameSettings.TravelCutscene;
            y += 58f;
            if (Btn(new Rect(x, y, w, 46), "Zurück", _button)) ShowSettings(false);
        }

        private static string RandomSeed()
        {
            string[] a = { "ROTER", "STILLER", "FERNER", "KALTER", "WILDER", "LETZTER", "GOLDENER", "DUNKLER", "HELLER", "VERLORENER" };
            string[] b = { "NEBEL", "STERN", "KOMET", "HORIZONT", "ORBIT", "MOND", "STAUB", "RING", "FUNKE", "PULSAR" };
            var r = new System.Random();
            return $"{a[r.Next(a.Length)]}-{b[r.Next(b.Length)]}-{r.Next(10, 99)}";
        }
    }
}
