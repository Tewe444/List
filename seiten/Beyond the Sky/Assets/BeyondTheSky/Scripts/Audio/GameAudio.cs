using UnityEngine;

namespace BeyondTheSky
{
    public enum Sfx { Laser, Plasma, Rail, Missile, Explosion, BigExplosion, Shield, Hull, Dock, Launch, Alarm, Ui }

    /// <summary>
    /// Alle Geräusche: Musik, Triebwerke (folgen Schub, Boost und Reiseflug), Waffen, Treffer, Explosionen,
    /// Alarm und Menü-Klicks. Sounds: Kenney "Sci-Fi Sounds" (CC0), Musik: "Observing The Star" von yd (CC0).
    /// </summary>
    [DefaultExecutionOrder(950)]
    public class GameAudio : MonoBehaviour
    {
        public static GameAudio Instance { get; private set; }
        public static int PlayCount;

        public AudioClip[] laser, plasma, rail, explosion, bigExplosion, shield, hull;
        public AudioClip missile, dock, launch, alarm, ui;
        public AudioClip engineLarge, engineSmall, cruise, boost, interior, music;

        private const int PoolSize = 28;
        private AudioSource[] _pool;
        private int _next;
        private AudioSource _music, _engine, _boost, _cruise, _interior;
        private ShipController _engineShip;

        public bool MusicPlaying => _music != null && _music.isPlaying;
        public bool EnginePlaying => _engine != null && _engine.isPlaying && _engine.volume > 0.01f;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        private static void ResetStatics() { Instance = null; PlayCount = 0; }

        private void Awake()
        {
            Instance = this;
            GameSettings.Load();
            GameSettings.Apply();
            _pool = new AudioSource[PoolSize];
            for (int i = 0; i < PoolSize; i++)
            {
                var go = new GameObject("Sfx" + i);
                go.transform.SetParent(transform, false);
                var s = go.AddComponent<AudioSource>();
                s.playOnAwake = false;
                s.rolloffMode = AudioRolloffMode.Logarithmic;
                s.dopplerLevel = 0f;
                _pool[i] = s;
            }
            _music = Loop("Music", music);
            _engine = Loop("Engine", engineSmall);
            _boost = Loop("Boost", boost);
            _cruise = Loop("Cruise", cruise);
            _interior = Loop("Interior", interior);
            if (_music != null) { _music.volume = 0f; _music.Play(); }
        }

        private void OnDestroy() { if (Instance == this) Instance = null; }

        private AudioSource Loop(string name, AudioClip clip)
        {
            var go = new GameObject(name);
            go.transform.SetParent(transform, false);
            var s = go.AddComponent<AudioSource>();
            s.clip = clip;
            s.loop = true;
            s.playOnAwake = false;
            s.spatialBlend = 0f;
            s.volume = 0f;
            s.ignoreListenerPause = true;
            return s;
        }

        private AudioClip[] Clips(Sfx s) => s switch
        {
            Sfx.Laser => laser, Sfx.Plasma => plasma, Sfx.Rail => rail,
            Sfx.Explosion => explosion, Sfx.BigExplosion => bigExplosion,
            Sfx.Shield => shield, Sfx.Hull => hull,
            Sfx.Missile => new[] { missile }, Sfx.Dock => new[] { dock }, Sfx.Launch => new[] { launch },
            Sfx.Alarm => new[] { alarm }, _ => new[] { ui },
        };

        /// <summary>Geräusch an einer Stelle der Welt (leiser mit der Entfernung).</summary>
        public static void Play(Sfx s, Vector3 position, float volume = 1f, float pitch = 1f, float range = 60f)
        {
            if (Instance == null || !Application.isPlaying) return;
            Instance.PlayInternal(s, position, volume, pitch, range, true);
        }

        /// <summary>Geräusch ohne Ort (Alarm, Menü, Andocken).</summary>
        public static void Play2D(Sfx s, float volume = 1f, float pitch = 1f)
        {
            if (Instance == null || !Application.isPlaying) return;
            Instance.PlayInternal(s, Vector3.zero, volume, pitch, 1f, false);
        }

        public static void Shot(WeaponType t, Vector3 at, bool enemy)
        {
            float v = enemy ? 0.55f : 1f;
            switch (t)
            {
                case WeaponType.Laser: Play(Sfx.Laser, at, 0.32f * v, Random.Range(0.95f, 1.1f), 40f); break;
                case WeaponType.Plasma: Play(Sfx.Plasma, at, 0.6f * v, Random.Range(0.55f, 0.65f), 60f); break;
                case WeaponType.Rail: Play(Sfx.Rail, at, 0.85f * v, Random.Range(0.6f, 0.68f), 90f); break;
                case WeaponType.Missile: Play(Sfx.Missile, at, 0.7f * v, Random.Range(0.42f, 0.5f), 60f); break;
            }
        }

        private void PlayInternal(Sfx s, Vector3 pos, float volume, float pitch, float range, bool spatial)
        {
            AudioClip[] clips = Clips(s);
            if (clips == null || clips.Length == 0) return;
            AudioClip clip = clips[Random.Range(0, clips.Length)];
            if (clip == null) return;
            if (spatial)
            {
                Transform l = Listener();
                if (l != null && (pos - l.position).sqrMagnitude > range * range * 400f) return; // viel zu weit weg
            }
            AudioSource src = _pool[_next];
            _next = (_next + 1) % PoolSize;
            src.transform.position = pos;
            src.spatialBlend = spatial ? 0.8f : 0f;
            src.minDistance = range;
            src.maxDistance = range * 20f;
            src.pitch = pitch;
            src.volume = Mathf.Clamp01(volume) * GameSettings.Effects;
            src.clip = clip;
            src.Play();
            PlayCount++;
        }

        private static Transform Listener()
        {
            Camera c = Camera.main;
            return c != null ? c.transform : null;
        }

        private void Update()
        {
            float dt = Time.unscaledDeltaTime;
            bool mainMenu = MainMenu.Instance != null && MainMenu.Instance.IsMainMenu;
            bool paused = GameUI.MenuOpen;
            if (_music != null) _music.volume = Mathf.MoveTowards(_music.volume, GameSettings.Music * (mainMenu ? 0.55f : 0.4f), dt * 0.25f);

            PlayerFleet fleet = PlayerFleet.Instance;
            ShipController ship = fleet != null ? fleet.Active : null;
            bool walking = fleet != null && fleet.shipCamera != null && fleet.shipCamera.mode == ShipCamera.Mode.Walk;
            float fx = GameSettings.Effects * (paused ? 0.25f : 1f) * (mainMenu ? 0f : 1f);

            float eng = 0f, eb = 0f, ec = 0f, pitch = 1f, cPitch = 1f;
            if (ship != null && fleet.RespawnIn <= 0f)
            {
                if (ship != _engineShip)
                {
                    _engineShip = ship;
                    AudioClip want = ship == fleet.carrier ? engineLarge : engineSmall;
                    if (_engine.clip != want) { _engine.clip = want; if (want != null) _engine.Play(); }
                }
                float thr = Mathf.Abs(ship.throttle);
                eng = (0.22f + 0.5f * thr) * (walking ? 0.45f : 1f);
                pitch = 0.8f + 0.35f * thr + (ship.Boosting ? 0.15f : 0f);
                eb = ship.Boosting ? 0.45f : 0f;
                ec = ship.SpoolProgress * 0.5f * (walking ? 0.6f : 1f);
                cPitch = 0.6f + 0.5f * ship.SpoolProgress;
            }
            Fade(_engine, eng * fx, pitch, dt * 1.5f);
            Fade(_boost, eb * fx, 1.1f, dt * 2.5f);
            Fade(_cruise, ec * fx, cPitch, dt * 0.8f);
            Fade(_interior, (walking ? 0.22f : 0f) * fx, 1f, dt);
        }

        private static void Fade(AudioSource s, float target, float pitch, float speed)
        {
            if (s == null || s.clip == null) return;
            s.volume = Mathf.MoveTowards(s.volume, target, speed);
            s.pitch = Mathf.Lerp(s.pitch, pitch, 0.1f);
            if (s.volume > 0.001f && !s.isPlaying) s.Play();
            else if (s.volume <= 0.001f && s.isPlaying) s.Pause();
        }
    }
}
