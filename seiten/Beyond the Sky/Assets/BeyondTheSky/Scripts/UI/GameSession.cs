using UnityEngine;
using UnityEngine.SceneManagement;

namespace BeyondTheSky
{
    /// <summary>Was beim (Neu-)Laden der Szene passieren soll: neues Spiel mit Seed, Spielstand laden, oder Hauptmenü.</summary>
    public static class GameSession
    {
        public static string PendingSeed;
        public static SaveData PendingLoad;
        public static bool SkipMenu;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        private static void ResetStatics()
        {
            PendingSeed = null;
            PendingLoad = null;
            SkipMenu = false;
        }

        public static void StartNew(string seed)
        {
            PendingSeed = string.IsNullOrWhiteSpace(seed) ? UniverseConfig.DefaultSeed : seed.Trim();
            PendingLoad = null;
            SkipMenu = true;
            Reload();
        }

        public static void Continue(SaveData data)
        {
            PendingSeed = data.seed;
            PendingLoad = data;
            SkipMenu = true;
            Reload();
        }

        public static void BackToMenu()
        {
            PendingSeed = UniverseConfig.SeedText;
            PendingLoad = null;
            SkipMenu = false;
            Reload();
        }

        private static void Reload()
        {
            Time.timeScale = 1f;
            GameUI.MenuOpen = GameUI.MapOpen = false; // die neue Szene startet ohne offenes Fenster
            SceneManager.LoadScene(SceneManager.GetActiveScene().buildIndex);
        }

        public static void Quit()
        {
#if UNITY_EDITOR
            UnityEditor.EditorApplication.isPlaying = false;
#else
            Application.Quit();
#endif
        }
    }

    /// <summary>Welche Bildschirm-Ebene gerade die Eingabe für sich hat.</summary>
    public static class GameUI
    {
        public static bool MenuOpen, MapOpen;
        public static bool Blocking => MenuOpen || MapOpen;
        /// <summary>Zwischensequenz läuft: Anzeigen ausblenden.</summary>
        public static bool Cinematic;
        /// <summary>In diesem Frame wurde Esc schon von einem Fenster verbraucht (kein Pausenmenü öffnen).</summary>
        public static int EscConsumedFrame = -1;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        private static void ResetStatics()
        {
            MenuOpen = MapOpen = false;
            EscConsumedFrame = -1;
        }

        private static Texture2D _white, _dot;
        public static Texture2D White
        {
            get
            {
                if (_white == null) { _white = new Texture2D(1, 1) { hideFlags = HideFlags.HideAndDontSave }; _white.SetPixel(0, 0, Color.white); _white.Apply(); }
                return _white;
            }
        }

        /// <summary>Weicher Kreis (für Planeten auf der Karte).</summary>
        public static Texture2D Dot
        {
            get
            {
                if (_dot != null) return _dot;
                const int n = 64;
                _dot = new Texture2D(n, n, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp, hideFlags = HideFlags.HideAndDontSave };
                for (int y = 0; y < n; y++)
                for (int x = 0; x < n; x++)
                {
                    float d = new Vector2(x - n / 2f + 0.5f, y - n / 2f + 0.5f).magnitude / (n / 2f);
                    _dot.SetPixel(x, y, new Color(1f, 1f, 1f, Mathf.Clamp01((1f - d) * 12f)));
                }
                _dot.Apply();
                return _dot;
            }
        }
    }
}
