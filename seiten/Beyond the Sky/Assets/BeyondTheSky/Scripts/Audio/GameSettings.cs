using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>Lautstärke und Maus-Empfindlichkeit, dauerhaft gespeichert.</summary>
    public static class GameSettings
    {
        public static float Master = 0.8f, Music = 0.6f, Effects = 0.9f, Mouse = 1f;
        /// <summary>Reise-Zwischensequenz mit Zeitraffer (Autopilot + Reiseantrieb). Standard: aus.</summary>
        public static bool TravelCutscene;
        private static bool _loaded;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        private static void ResetStatics() => _loaded = false;

        public static void Load()
        {
            if (_loaded) return;
            _loaded = true;
            Master = PlayerPrefs.GetFloat("BTS_Vol_Master", 0.8f);
            Music = PlayerPrefs.GetFloat("BTS_Vol_Music", 0.6f);
            Effects = PlayerPrefs.GetFloat("BTS_Vol_Effects", 0.9f);
            Mouse = PlayerPrefs.GetFloat("BTS_Mouse", 1f);
            TravelCutscene = PlayerPrefs.GetInt("BTS_TravelCutscene", 0) == 1;
            Apply();
        }

        public static void Save()
        {
            PlayerPrefs.SetFloat("BTS_Vol_Master", Master);
            PlayerPrefs.SetFloat("BTS_Vol_Music", Music);
            PlayerPrefs.SetFloat("BTS_Vol_Effects", Effects);
            PlayerPrefs.SetFloat("BTS_Mouse", Mouse);
            PlayerPrefs.SetInt("BTS_TravelCutscene", TravelCutscene ? 1 : 0);
            PlayerPrefs.Save();
        }

        public static void Apply() => AudioListener.volume = SelfTest.Active ? 0f : Master;
    }
}
