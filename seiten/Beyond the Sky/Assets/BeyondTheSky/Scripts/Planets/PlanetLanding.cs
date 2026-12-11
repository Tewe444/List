using System.Collections.Generic;
using UnityEngine;
using UnityEngine.InputSystem;

namespace BeyondTheSky
{
    /// <summary>
    /// Landen auf Planeten. Nah genug an einem festen Planeten erscheint „L Landen“. Dann stürzt das Schiff
    /// in einer Zwischensequenz auf den Planeten zu (mit WASD / Stick leicht lenkbar), glüht in der
    /// Atmosphäre, alles wird hell – und es fliegt über der Oberfläche an und setzt sanft auf.
    /// Die Oberfläche liegt weit weg vom Weltraum; Asteroiden, Gegner und Planetenanzeige ruhen so lange.
    /// „L Starten“ bringt das Schiff zurück in die Umlaufbahn.
    /// </summary>
    [DefaultExecutionOrder(500)]
    public class PlanetLanding : MonoBehaviour
    {
        private enum Phase { None, Entry, Descent, Landed, Leaving }

        public float entryTime = 9f;
        public float descentTime = 11f;
        public double surfaceOffset = 200_000.0;

        /// <summary>Sequenz läuft oder Schiff steht auf einem Planeten.</summary>
        public static bool Busy { get; private set; }
        public static bool OnSurface { get; private set; }
        public static PlanetData Planet { get; private set; }
        /// <summary>Hinweis für die Anzeige („Landen auf …“ / „Starten“), sonst null.</summary>
        public static string HudOffer { get; private set; }
        /// <summary>Kurzer Text für den Touch-Knopf, sonst null.</summary>
        public static string TouchOffer { get; private set; }
        /// <summary>Gelandet und im Schiff: Aussteigen möglich (Touch-Knopf).</summary>
        public static bool CanExit { get; private set; }
        /// <summary>Spieler läuft zu Fuß auf der Oberfläche.</summary>
        public static bool Walking => _walker != null;
        private static SurfaceWalker _walker;
        private IVehicle _rover;
        public float roverRange = 5.5f;
        private float _nearClip;
        public float boardRange = 16f;

        private Phase _phase;
        private float _t;
        private ShipController _ship;
        private DVec3 _orbitPos;
        private Quaternion _orbitRot, _startRot;
        private Vector3 _toPlanet;
        private double _alt0, _altEnd;
        private float _heatScale;
        private Color _flash, _sky;

        // Oberfläche und gesicherte Einstellungen
        private GameObject _surface;
        private Material _terrainMat;
        private bool _spacePaused, _streamerOn, _spawnerOn, _meteorOn;
        private UniverseStreamer _streamer;
        private EnemySpawner _spawner;
        private MeteorShower _meteor;
        private readonly List<GameObject> _hiddenPlanets = new List<GameObject>();
        private bool _surfaceView;
        private float _farClip;
        private CameraClearFlags _scaledFlags;
        private Color _scaledBg;
        private int _scaledMask;
        private Light _sun;
        private Quaternion _sunRot;

        // Anflug
        private Vector3 _land, _pathDir;
        private float _bottom;
        private Vector2 _steer, _steerVel;
        private Vector3 _camPos;
        private bool _camInit;
        private bool _touched;

        // Hitze
        private GameObject _plasmaOuter, _plasmaInner;
        private float _streakClock;
        private struct Streak { public GameObject go; public Renderer r; public Vector3 local; public float speed, age, life, w; }
        private readonly List<Streak> _streaks = new List<Streak>();

        private float _overlayA;
        private Color _overlayC;
        private GUIStyle _titleStyle, _hintStyle;

        private void Awake()
        {
            Busy = OnSurface = false;
            Planet = null;
            HudOffer = TouchOffer = null;
            CanExit = false;
            _walker = null;
        }

        private void OnDestroy()
        {
            if (Busy) GameUI.Cinematic = false;
            Busy = OnSurface = false;
            HudOffer = TouchOffer = null;
            ClearHeat();
        }

        // ---------- Wann darf man landen? ----------

        private static PlanetData Landable() => Landable(out _);

        /// <summary>Planet, auf dem man jetzt landen kann – sonst null und der Grund.</summary>
        private static PlanetData Landable(out string why)
        {
            why = null;
            var fleet = PlayerFleet.Instance;
            var ps = PlanetSystem.Instance;
            if (fleet == null || ps == null || fleet.Active == null) { why = "Kein Schiff aktiv"; return null; }
            if (fleet.Docking) { why = "Erst fertig andocken"; return null; }
            if (GameUI.Blocking || GameUI.Cinematic) { why = "Nicht während Menü oder Zwischensequenz"; return null; }
            ShipController ship = fleet.Active;
            if (!ship.enabled) { why = "Schiff ist nicht steuerbar"; return null; } // Reiseflug darf laufen, er wird beim Landen beendet
            var crew = ship.GetComponent<ShipCrew>();
            if (crew != null && crew.enabled && !crew.Seated) { why = "Erst am Pilotensitz hinsetzen (F)"; return null; }
            PlanetData p = ps.Nearest(FloatingOrigin.ToWorld(ship.transform.position), out double alt);
            if (p == null) { why = "Kein Planet in der Nähe"; return null; }
            if (p.type == PlanetType.GasGiant || p.type == PlanetType.IceGiant) { why = $"{p.name} ist ein {p.TypeName} – dort gibt es keinen Boden"; return null; }
            var ap = ship.GetComponent<ShipAutopilot>();
            // Der Autopilot hält bei der Ankunft Abstand – von dort aus soll man landen können
            double range = (ap != null ? ap.ArrivalAltitude(p) : p.radius * 0.6 + 2_000_000.0) * 1.3 + 100_000.0;
            range = System.Math.Max(range, 50_000.0); // innerhalb von 50 km immer
            if (alt > range) { why = $"{p.name} ist zu weit weg ({alt / 1000.0:N0} km, Landen ab {range / 1000.0:N0} km)"; return null; }
            return p;
        }

        private void Update()
        {
            Keyboard kb = Keyboard.current;
            bool press = (kb != null && kb.lKey.wasPressedThisFrame)
                         || (Gamepad.current != null && Gamepad.current.leftStickButton.wasPressedThisFrame)
                         || TouchControls.LandTap;
            if (GameUI.Blocking) press = false;
            float dt = Time.deltaTime;

            switch (_phase)
            {
                case Phase.None:
                {
                    PlanetData p = Landable(out string why);
                    if (p == null && press && why != null && PlayerFleet.Instance != null && PlayerFleet.Instance.Active != null)
                        PlayerFleet.Instance.Active.ShowMessage("Landen nicht möglich: " + why);
                    HudOffer = p != null ? $"{Key("L")}Landen auf {p.name}" : null;
                    TouchOffer = p != null ? "Landen" : null;
                    if (p != null && press) BeginEntry(p);
                    break;
                }
                case Phase.Landed:
                {
                    Park();
                    bool use = !GameUI.Blocking && ((kb != null && kb.fKey.wasPressedThisFrame) || Pad.Interact);
                    ShipCrew crew = Crew();
                    if (_walker == null && crew != null && !crew.Seated)
                    {
                        // Im Schiff unterwegs: am Sitz startet F, an der Luke geht es nach draußen
                        CanExit = false;
                        TouchOffer = null;
                        HudOffer = null;
                        if (use)
                        {
                            if (crew.CanSit) { crew.SitDown(); _ship.controlsEnabled = false; BeginLeave(); }
                            else if (crew.NearHatch) { crew.player.SetActive(false); ExitShip(); }
                        }
                    }
                    else if (_walker == null)
                    {
                        CanExit = true;
                        HudOffer = GameUI.Blocking ? null : $"{Key("L")}Starten        {Key("F")}{(crew != null ? "Aufstehen" : "Aussteigen")}";
                        TouchOffer = "Starten";
                        if (press) { CanExit = false; BeginLeave(); }
                        else if (use)
                        {
                            if (crew != null) { crew.StandUp(); _ship.controlsEnabled = false; _ship.ShowMessage("Zur Luke gehen, um auszusteigen · am Sitz F = Start"); }
                            else ExitShip();
                        }
                    }
                    else if (_rover != null && _rover.Driving)
                    {
                        CanExit = false;
                        TouchOffer = null;
                        string extra = "";
                        foreach (string part in _rover.Hint.Split('|'))
                        {
                            int c = part.IndexOf(':');
                            if (c > 0) extra += $"        {Key(part.Substring(0, c))}{part.Substring(c + 1)}";
                        }
                        HudOffer = GameUI.Blocking ? null : $"{_rover.SpeedKmh:0} km/h        {Key("F")}Aussteigen{extra}";
                        if (use)
                        {
                            if (_rover.CanExit) LeaveRover();
                            else _ship.ShowMessage("Erst aufs Wasser oder an Land zurück");
                        }
                    }
                    else
                    {
                        CanExit = false;
                        TouchOffer = null;
                        Vector3 d = _walker.transform.position - _ship.transform.position;
                        d.y = 0f;
                        bool near = d.magnitude <= boardRange + _ship.hullHalfLength * 0.5f;
                        bool nearRover = _rover != null && Vector3.Distance(_walker.transform.position, _rover.transform.position) <= (_rover is Boat ? 8f : roverRange);
                        HudOffer = GameUI.Blocking ? null : nearRover ? $"{Key("F")}{_rover.Name} fahren" : near ? $"{Key("F")}Einsteigen" : null;
                        if (use)
                        {
                            if (nearRover) EnterRover();
                            else if (near)
                            {
                                BoardShip();
                                ShipCrew c = Crew();
                                if (c != null) EnterInterior(c); // durch die Luke hinein, zum Sitz laufen
                                else BeginLeave();               // Jäger: einsteigen heißt losfliegen
                            }
                        }
                    }
                    break;
                }
                default:
                    HudOffer = TouchOffer = null;
                    CanExit = false;
                    if (_ship == null) { Abort(); return; }
                    _t += dt;
                    bool skip = kb != null && kb.spaceKey.wasPressedThisFrame;
                    if (_phase == Phase.Entry) StepEntry(dt, skip);
                    else if (_phase == Phase.Descent) StepDescent(dt, skip);
                    else if (_phase == Phase.Leaving) StepLeave(dt, skip);
                    break;
            }
        }

        private void LateUpdate()
        {
            if (_phase == Phase.Entry) CameraEntry();
            else if (_phase == Phase.Descent) CameraDescent();
            else if (_phase == Phase.Leaving) CameraLeave();
            // Die Planetenanzeige ruht: Sternenhimmel trotzdem mit der Kamera drehen
            if (_surfaceView)
            {
                var ps = PlanetSystem.Instance;
                if (ps != null && ps.scaledCamera != null && ps.mainCamera != null)
                {
                    ps.scaledCamera.transform.SetPositionAndRotation(Vector3.zero, ps.mainCamera.transform.rotation);
                    ps.scaledCamera.fieldOfView = ps.mainCamera.fieldOfView;
                }
            }
        }

        // ---------- Eintritt ----------

        private void BeginEntry(PlanetData p)
        {
            var fleet = PlayerFleet.Instance;
            _ship = fleet.Active;
            Planet = p;
            Busy = true;
            _phase = Phase.Entry;
            _t = 0f;
            _touched = false;
            _camInit = false;
            _steer = _steerVel = Vector2.zero;

            var ap = _ship.GetComponent<ShipAutopilot>();
            if (ap != null) ap.Disengage();
            _ship.ResetMotion();
            _ship.ClearInputs();
            _ship.controlsEnabled = false;
            _orbitPos = FloatingOrigin.ToWorld(_ship.transform.position);
            _orbitRot = _startRot = _ship.transform.rotation;
            DVec3 rel = p.position - _orbitPos;
            _toPlanet = rel.Normalized.ToVector3();
            _alt0 = rel.Magnitude - p.radius;
            _altEnd = System.Math.Max(16_000.0, System.Math.Min(30_000.0, _alt0 * 0.7));
            _heatScale = p.hasAtmosphere ? 1f : 0.4f;
            Color atmo = p.atmosphereColor; atmo.a = 1f;
            _sky = p.hasAtmosphere ? Color.Lerp(atmo, Color.white, 0.25f) : Color.black;
            _flash = p.hasAtmosphere ? Color.Lerp(atmo, Color.white, 0.6f) : new Color(0.92f, 0.9f, 0.86f);

            if (fleet.shipCamera != null) fleet.shipCamera.enabled = false;
            GameUI.Cinematic = true;
            PauseSpace();
            GameAudio.Play2D(Sfx.Launch, 0.8f, 0.6f);
        }

        private float Heat => _phase == Phase.Entry
            ? Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(1.2f, 4.5f, _t)) * _heatScale
            : _phase == Phase.Descent ? (1f - Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0f, 2.2f, _t))) * _heatScale : 0f;

        private void StepEntry(float dt, bool skip)
        {
            if (skip || _t >= entryTime)
            {
                GoToSurface();
                if (skip) _t = descentTime;
                return;
            }
            float heat = Heat;
            _steer = Vector2.SmoothDamp(_steer, ReadSteer(), ref _steerVel, 0.35f);

            // Eindrehen Richtung Planet, dann Sturz mit leichter Lenkung und Rütteln
            Vector3 up = Vector3.ProjectOnPlane(_startRot * Vector3.up, _toPlanet);
            if (up.sqrMagnitude < 1e-4f) up = Vector3.ProjectOnPlane(Vector3.up, _toPlanet);
            Quaternion dive = Quaternion.LookRotation(_toPlanet, up.normalized);
            float shake = heat * 1.2f;
            Quaternion wobble = Quaternion.Euler(-_steer.y * 12f + Mathf.Sin(_t * 7.1f) * shake, _steer.x * 14f, -_steer.x * 28f + Mathf.Sin(_t * 5.3f) * shake * 1.5f);
            float turn = Mathf.SmoothStep(0f, 1f, Mathf.Clamp01(_t / 2.5f));
            _ship.transform.rotation = Quaternion.Slerp(_startRot, dive * wobble, turn);

            // Sturz: Höhe schrumpft gleichmäßig auf einer Log-Skala – der Planet wächst bildfüllend an
            float s = Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0.6f, entryTime, _t));
            double alt = System.Math.Exp(System.Math.Log(System.Math.Max(_alt0, 1.0)) * (1.0 - s) + System.Math.Log(_altEnd) * s);
            if (_alt0 <= _altEnd) alt = _alt0;
            DVec3 pos = Planet.position - (DVec3)_toPlanet * (Planet.radius + alt);
            _ship.transform.position = FloatingOrigin.ToLocal(pos);

            UpdateHeat(dt, heat);

            // Farbschleier: erst Glut, am Ende hell
            float w = Mathf.InverseLerp(entryTime - 1.4f, entryTime, _t);
            _overlayC = Color.Lerp(new Color(1f, 0.5f, 0.2f), _flash, w);
            _overlayA = Mathf.Lerp(0.13f * heat, 1f, w * w);
        }

        private void CameraEntry()
        {
            Camera cam = MainCam();
            if (cam == null || _ship == null) return;
            Transform s = _ship.transform;
            float dist = ChaseDist();
            Vector3 desired = s.position + s.rotation * (new Vector3(0.5f, 0.32f, -1f) * dist);
            float k = 1f - Mathf.Exp(-5f * Time.deltaTime);
            // Folgt dem Schiff ohne Verzögerung entlang der Sturzbahn (große Strecken pro Bild)
            _camPos = _camInit ? Vector3.Lerp(_camPos - _lastShip + s.position, desired, k) : desired;
            _lastShip = s.position;
            _camInit = true;
            float heat = Heat;
            Vector3 jitter = new Vector3(Mathf.PerlinNoise(_t * 9f, 0.3f) - 0.5f, Mathf.PerlinNoise(1.7f, _t * 9f) - 0.5f, 0f) * heat * 0.9f;
            cam.transform.position = _camPos + s.rotation * jitter;
            cam.transform.rotation = Quaternion.LookRotation(s.position + s.forward * dist * 0.5f - cam.transform.position, s.up);
        }

        private Vector3 _lastShip;

        // ---------- Wechsel zur Oberfläche ----------

        private void GoToSurface()
        {
            ClearHeatStreaks();
            var ps = PlanetSystem.Instance;
            Camera main = MainCam();

            // Oberfläche weit draußen bauen und den Ursprung dorthin legen
            DVec3 anchor = _orbitPos - (DVec3)_toPlanet * surfaceOffset;
            _surface = PlanetSurface.Build(Planet, out _terrainMat);
            _surface.transform.position = FloatingOrigin.ToLocal(anchor);
            if (FloatingOrigin.Instance != null) FloatingOrigin.Instance.Shift(_surface.transform.position);
            Vector3 o = _surface.transform.position; // ≈ 0

            // Himmel: mit Atmosphäre einfarbig, ohne Atmosphäre Sterne; Planeten ausblenden
            if (ps != null)
            {
                Camera sc = ps.scaledCamera;
                if (sc != null)
                {
                    _scaledFlags = sc.clearFlags; _scaledBg = sc.backgroundColor; _scaledMask = sc.cullingMask;
                    if (Planet.hasAtmosphere)
                    {
                        sc.clearFlags = CameraClearFlags.SolidColor;
                        sc.backgroundColor = _sky;
                        sc.cullingMask = 0;
                    }
                }
                _hiddenPlanets.Clear();
                foreach (PlanetData p in ps.Planets)
                    foreach (GameObject g in new[] { p.surface, p.atmosphere, p.ring })
                        if (g != null && g.activeSelf) { g.SetActive(false); _hiddenPlanets.Add(g); }
                ps.enabled = false;
            }
            if (main != null) { _farClip = main.farClipPlane; main.farClipPlane = 16000f; }
            _sun = RenderSettings.sun;
            if (_sun != null) { _sunRot = _sun.transform.rotation; _sun.transform.rotation = Quaternion.Euler(34f, 60f, 0f); }
            _surfaceView = true;
            OnSurface = true;

            if (_terrainMat != null)
            {
                Vector3 toSun = _sun != null ? -_sun.transform.forward : new Vector3(0.4f, 0.8f, 0.3f);
                _terrainMat.SetVector("_SunDir", toSun);
                Color sunCol = _sun != null ? _sun.color * Mathf.Clamp(_sun.intensity, 0.6f, 1.3f) : Color.white;
                _terrainMat.SetColor("_SunColor", sunCol);
                _terrainMat.SetColor("_Ambient", Planet.hasAtmosphere ? _sky * 0.42f : new Color(0.05f, 0.05f, 0.06f));
                Color haze = _sky; haze.a = Planet.hasAtmosphere ? 1f : 0f;
                _terrainMat.SetColor("_HazeColor", haze);
                // dieselben Werte für Meer/Lava/Eis
                Shader.SetGlobalVector("_SurfSunDir", toSun);
                Shader.SetGlobalColor("_SurfSunColor", sunCol);
                Shader.SetGlobalColor("_SurfAmbient", _terrainMat.GetColor("_Ambient"));
                Shader.SetGlobalColor("_SurfHaze", haze);
                Shader.SetGlobalVector("_SurfHazeRange", new Vector4(_terrainMat.GetFloat("_HazeStart"), _terrainMat.GetFloat("_HazeEnd"), 0f, 0f));
            }

            // Anflugbahn: aus Richtung Sonne seitlich, zuletzt senkrecht nach unten
            _pathDir = Quaternion.Euler(0f, 20f, 0f) * Vector3.forward;
            _ship.transform.SetPositionAndRotation(o + Vector3.up * 2000f, Quaternion.LookRotation(_pathDir));
            _bottom = MeasureBottom(_ship);
            _land = o + Vector3.up * _bottom;
            _phase = Phase.Descent;
            _t = 0f;
            _camInit = false;
            Place(0f);
        }

        private static float MeasureBottom(ShipController ship)
        {
            bool any = false;
            Bounds b = default;
            foreach (var r in ship.GetComponentsInChildren<MeshRenderer>())
            {
                if (!r.enabled) continue;
                if (!any) { b = r.bounds; any = true; } else b.Encapsulate(r.bounds);
            }
            return any ? Mathf.Clamp(ship.transform.position.y - b.min.y, 0.5f, 40f) : ship.hullRadius;
        }

        // ---------- Anflug und Aufsetzen ----------

        private Vector3 Bezier(float x)
        {
            Vector3 p0 = _land - _pathDir * 1700f + Vector3.up * 820f;
            Vector3 p1 = _land - _pathDir * 520f + Vector3.up * 360f;
            Vector3 p2 = _land + Vector3.up * 90f;
            Vector3 p3 = _land;
            float u = 1f - x;
            return u * u * u * p0 + 3f * u * u * x * p1 + 3f * u * x * x * p2 + x * x * x * p3;
        }

        private static float Ease(float x) => 1f - Mathf.Pow(1f - Mathf.Clamp01(x), 2.4f);

        private void Place(float x)
        {
            float e = Ease(x);
            Vector3 pos = Bezier(e);
            Vector3 ahead = Bezier(Mathf.Min(1f, e + 0.01f)) - Bezier(Mathf.Max(0f, e - 0.01f));
            Vector3 tangent = ahead.sqrMagnitude > 1e-6f ? ahead.normalized : _pathDir;
            Vector3 right = Vector3.Cross(Vector3.up, _pathDir).normalized;

            // Lenken: seitlich versetzen und kippen, zum Aufsetzen hin immer weniger
            float control = 1f - Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0.45f, 0.85f, x));
            pos += right * _steer.x * 70f * control + Vector3.up * _steer.y * 40f * control;

            float level = Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0.25f, 0.75f, x));
            Vector3 fwd = Vector3.Slerp(tangent, _pathDir, level);
            if (Vector3.Dot(fwd, Vector3.up) < -0.9f) fwd = _pathDir;
            float flare = Mathf.Sin(Mathf.Clamp01(Mathf.InverseLerp(0.7f, 0.97f, x)) * Mathf.PI) * 6f;
            float bank = -_steer.x * 22f * control + Mathf.Sin(_t * 1.7f) * 2f * control;
            Quaternion rot = Quaternion.LookRotation(fwd, Vector3.up) * Quaternion.Euler(-flare - _steer.y * 8f * control, 0f, bank);
            _ship.transform.SetPositionAndRotation(pos, rot);
        }

        private void StepDescent(float dt, bool skip)
        {
            if (skip) _t = descentTime;
            _steer = Vector2.SmoothDamp(_steer, ReadSteer(), ref _steerVel, 0.4f);
            float x = Mathf.Clamp01(_t / descentTime);
            Place(x);
            UpdateHeat(dt, Heat);
            _overlayC = _flash;
            _overlayA = 1f - Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0.15f, 1.9f, _t));

            if (!_touched && x > 0.985f)
            {
                _touched = true;
                Vector3 g = _land - Vector3.up * _bottom;
                Color dust = Color.Lerp(Planet.colorB, Color.white, 0.3f);
                Shockwave.Spawn(g + Vector3.up * 0.6f, Quaternion.LookRotation(Vector3.up), ChaseDist() * 1.2f, dust, 1.6f);
                GameAudio.Play(Sfx.Dock, g, 1f, 0.8f, 200f);
            }
            if (x >= 1f) FinishLanding();
        }

        private void CameraDescent()
        {
            Camera cam = MainCam();
            if (cam == null || _ship == null) return;
            Transform s = _ship.transform;
            float dist = ChaseDist();
            float x = Mathf.Clamp01(_t / descentTime);
            Vector3 right = Vector3.Cross(Vector3.up, _pathDir).normalized;
            // erst hinterher, zum Aufsetzen seitlich herum
            float swing = Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0.55f, 1f, x));
            Vector3 back = Vector3.Slerp(-_pathDir, (right * 0.8f - _pathDir * 0.6f).normalized, swing);
            Vector3 desired = s.position + back * dist * 1.25f + Vector3.up * dist * Mathf.Lerp(0.45f, 0.22f, swing);
            float k = 1f - Mathf.Exp(-3.5f * Time.deltaTime);
            _camPos = _camInit ? Vector3.Lerp(_camPos, desired, k) : desired;
            _camInit = true;
            float heat = Heat;
            Vector3 jitter = new Vector3(Mathf.PerlinNoise(_t * 8f, 0.3f) - 0.5f, Mathf.PerlinNoise(1.7f, _t * 8f) - 0.5f, 0f) * heat * 0.6f;
            cam.transform.position = _camPos + jitter;
            cam.transform.rotation = Quaternion.LookRotation(s.position + Vector3.up * dist * 0.08f - cam.transform.position, Vector3.up);
        }

        private void FinishLanding()
        {
            ClearHeat();
            _phase = Phase.Landed;
            _overlayA = 0f;
            _ship.transform.SetPositionAndRotation(_land, Quaternion.LookRotation(_pathDir, Vector3.up));
            _ship.ResetMotion();
            GameUI.Cinematic = false;
            var fleet = PlayerFleet.Instance;
            if (fleet != null && fleet.shipCamera != null) { fleet.shipCamera.enabled = true; fleet.shipCamera.Snap(); }
            SpawnRover();
            _ship.ShowMessage(_rover != null ? $"Gelandet auf {Planet.name} · {_rover.Name} bereit" : $"Gelandet auf {Planet.name}");
        }

        private void Park()
        {
            if (_ship == null) { Abort(); return; }
            _ship.controlsEnabled = false;
            _ship.SetVelocity(Vector3.zero);
        }

        // ---------- Zurück ins All (einfach; die Abflug-Sequenz folgt später) ----------

        private Vector3 _leaveCam;
        private bool _leaveDust, _cruiseFx;
        private double _altLow;
        private const float LeaveSurface = 8f, LeaveSpace = 5.5f;

        private void BeginLeave()
        {
            _phase = Phase.Leaving;
            _t = 0f;
            _leaveDust = false;
            _cruiseFx = false;
            _camInit = false;
            GameUI.Cinematic = true;
            _overlayC = _flash;
            _overlayA = 0f;
            var fleet = PlayerFleet.Instance;
            if (fleet != null && fleet.shipCamera != null) fleet.shipCamera.enabled = false;
            // Kamera steht am Boden schräg vor dem Schiff und schaut dem Start nach
            float dist = ChaseDist();
            Vector3 right = Vector3.Cross(Vector3.up, _pathDir).normalized;
            _leaveCam = _land + right * dist * 1.7f - _pathDir * dist * 0.9f;
            if (Physics.Raycast(_leaveCam + Vector3.up * 300f, Vector3.down, out RaycastHit hit, 1000f, 1, QueryTriggerInteraction.Ignore)) _leaveCam = hit.point;
            _leaveCam += Vector3.up * 2.5f;
            GameAudio.Play2D(Sfx.Launch, 0.9f, 0.7f);
        }

        private void StepLeave(float dt, bool skip)
        {
            if (OnSurface)
            {
                if (skip) _t = LeaveSurface;
                float t = _t;
                // abheben, schweben, Nase hoch, dann immer schneller nach oben
                float lift = Mathf.SmoothStep(0f, 1f, Mathf.Clamp01(t / 2.6f)) * 35f;
                float climbT = Mathf.Max(0f, t - 3f);
                float climb = 14f * climbT * climbT * climbT;
                float pitch = Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(2.2f, 4.2f, t)) * 68f;
                float shake = Mathf.Clamp01(t / 1.5f) * (1f - Mathf.InverseLerp(5f, 7f, t));
                Vector3 jitter = new Vector3(Mathf.PerlinNoise(t * 3f, 0.2f) - 0.5f, Mathf.PerlinNoise(0.7f, t * 3f) - 0.5f, 0f) * shake * 0.6f;
                Vector3 pos = _land + Vector3.up * (lift + climb) + _pathDir * (6f * climbT * climbT) + jitter;
                Quaternion rot = Quaternion.LookRotation(_pathDir, Vector3.up) * Quaternion.Euler(-pitch, 0f, Mathf.Sin(t * 2.1f) * 1.5f * shake);
                _ship.transform.SetPositionAndRotation(pos, rot);
                if (!_leaveDust && t > 0.4f)
                {
                    _leaveDust = true;
                    Vector3 g = _land - Vector3.up * _bottom;
                    Shockwave.Spawn(g + Vector3.up * 0.6f, Quaternion.LookRotation(Vector3.up), ChaseDist() * 1.6f, Color.Lerp(Planet.colorB, Color.white, 0.3f), 2.2f);
                }
                // durch die Atmosphäre: Glut am Bug, der Himmel wird dunkel
                float heat = Mathf.InverseLerp(4.5f, 6.5f, t) * (1f - Mathf.InverseLerp(7.2f, 8f, t)) * 0.7f * _heatScale;
                UpdateHeat(dt, heat);
                if (Planet.hasAtmosphere)
                {
                    Color sky = Color.Lerp(_sky, Color.black, Mathf.InverseLerp(3.5f, 7.5f, t));
                    var ps = PlanetSystem.Instance;
                    if (ps != null && ps.scaledCamera != null) ps.scaledCamera.backgroundColor = sky;
                    if (_terrainMat != null) _terrainMat.SetColor("_HazeColor", new Color(sky.r, sky.g, sky.b, 1f));
                    Shader.SetGlobalColor("_SurfHaze", new Color(sky.r, sky.g, sky.b, 1f));
                }
                _overlayC = _flash;
                _overlayA = Mathf.InverseLerp(7.1f, 8f, t);
                if (t >= LeaveSurface)
                {
                    RestoreSpace();
                    StartCruiseOut();
                }
                return;
            }

            // Reiseschub: vom Rand der Atmosphäre zurück auf die alte Umlaufbahn
            if (skip) _t = LeaveSpace;
            float s = Mathf.SmoothStep(0f, 1f, Mathf.Clamp01(_t / LeaveSpace));
            double alt = _alt0 > _altLow ? System.Math.Exp(System.Math.Log(_altLow) * (1.0 - s) + System.Math.Log(_alt0) * s) : _alt0;
            Vector3 outDir = -_toPlanet;
            _ship.transform.position = FloatingOrigin.ToLocal(Planet.position + (DVec3)outDir * (Planet.radius + alt));
            Vector3 up = Vector3.ProjectOnPlane(_orbitRot * Vector3.up, outDir);
            if (up.sqrMagnitude < 1e-4f) up = Vector3.ProjectOnPlane(Vector3.up, outDir);
            _ship.transform.rotation = Quaternion.LookRotation(outDir, up.normalized) * Quaternion.Euler(0f, 0f, Mathf.Sin(_t * 1.3f) * 3f);
            UpdateHeat(dt, Mathf.Sin(Mathf.Clamp01(_t / LeaveSpace) * Mathf.PI));
            _overlayC = _flash;
            _overlayA = 1f - Mathf.SmoothStep(0f, 1f, Mathf.Clamp01(_t / 0.9f));
            if (_t >= LeaveSpace)
            {
                ShipController ship = _ship;
                string name = Planet.name;
                ship.ResetMotion();
                End();
                ship.ShowMessage($"Zurück in der Umlaufbahn von {name}");
            }
        }

        private void StartCruiseOut()
        {
            _t = 0f;
            _cruiseFx = true;
            _camInit = false;
            ClearHeat();
            _altLow = System.Math.Max(16_000.0, System.Math.Min(30_000.0, _alt0 * 0.7));
            GameAudio.Play2D(Sfx.Launch, 1f, 1.25f);
        }

        private void CameraLeave()
        {
            Camera cam = MainCam();
            if (cam == null || _ship == null) return;
            if (!OnSurface) { CameraEntry(); return; }
            Transform s = _ship.transform;
            Vector3 toCam = _leaveCam - s.position;
            float d = toCam.magnitude;
            Vector3 p = d > 160f ? s.position + toCam / d * 160f : _leaveCam;
            _camPos = _camInit ? Vector3.Lerp(_camPos, p, 1f - Mathf.Exp(-3f * Time.deltaTime)) : p;
            _camInit = true;
            float shake = Mathf.Clamp01(_t / 1.5f) * (1f - Mathf.InverseLerp(4f, 7f, _t)) * 0.25f;
            cam.transform.position = _camPos + new Vector3(Mathf.PerlinNoise(_t * 11f, 0.1f) - 0.5f, Mathf.PerlinNoise(0.4f, _t * 11f) - 0.5f, 0f) * shake;
            cam.transform.rotation = Quaternion.LookRotation(s.position - cam.transform.position, Vector3.up);
        }

        private void RestoreSpace()
        {
            if (_walker != null) BoardShip();
            if (_rover != null) { Destroy(_rover.gameObject); _rover = null; }
            if (_surface != null)
            {
                var mf = _surface.GetComponent<MeshFilter>();
                if (mf != null) Destroy(mf.sharedMesh);
                Destroy(_surface);
                _surface = null;
            }
            if (_terrainMat != null) { Destroy(_terrainMat); _terrainMat = null; }
            PlanetSurface.FreeLiquid();

            var ps = PlanetSystem.Instance;
            if (_surfaceView)
            {
                if (ps != null && ps.scaledCamera != null)
                {
                    ps.scaledCamera.clearFlags = _scaledFlags;
                    ps.scaledCamera.backgroundColor = _scaledBg;
                    ps.scaledCamera.cullingMask = _scaledMask;
                }
                foreach (GameObject g in _hiddenPlanets) if (g != null) g.SetActive(true);
                _hiddenPlanets.Clear();
                Camera main = MainCam();
                if (main != null && _farClip > 0f) main.farClipPlane = _farClip;
                if (_sun != null) _sun.transform.rotation = _sunRot;
                _surfaceView = false;
            }
            if (ps != null) ps.enabled = true;
            OnSurface = false;

            if (_ship != null)
            {
                _ship.transform.SetPositionAndRotation(FloatingOrigin.ToLocal(_orbitPos), _orbitRot);
                if (FloatingOrigin.Instance != null) FloatingOrigin.Instance.Shift(_ship.transform.position);
                _ship.ResetMotion();
            }
        }

        private void End()
        {
            ClearHeat();
            ResumeSpace();
            _cruiseFx = false;
            _phase = Phase.None;
            Busy = false;
            Planet = null;
            _overlayA = 0f;
            GameUI.Cinematic = false;
            var fleet = PlayerFleet.Instance;
            if (_ship != null) _ship.controlsEnabled = true;
            if (fleet != null && fleet.shipCamera != null) { fleet.shipCamera.enabled = true; fleet.shipCamera.Snap(); }
            _ship = null;
        }

        private void Abort()
        {
            if (OnSurface) RestoreSpace(); else ResumeSpace();
            End();
        }

        // ---------- Aussteigen und Einsteigen ----------

        private static string Key(string k) => $"<color={Hud.AccentHex}>{k}</color>   ";

        private void ExitShip()
        {
            Camera cam = MainCam();
            if (cam == null || _ship == null) return;
            Transform s = _ship.transform;
            Vector3 side = s.position + s.right * (_ship.hullRadius * 1.8f + 4f);
            Vector3 feet = side;
            if (Physics.Raycast(side + Vector3.up * 300f, Vector3.down, out RaycastHit hit, 1000f, 1, QueryTriggerInteraction.Ignore))
                feet = hit.point + Vector3.up * 0.05f;
            float g = Mathf.Clamp((float)(Planet.radius / 6_371_000.0) * 9.81f, 1.6f, 14f);
            var fleet = PlayerFleet.Instance;
            if (fleet != null && fleet.shipCamera != null) fleet.shipCamera.enabled = false;
            _nearClip = cam.nearClipPlane;
            cam.nearClipPlane = 0.05f;
            float yaw = Quaternion.LookRotation(Vector3.ProjectOnPlane(s.right, Vector3.up)).eulerAngles.y - 24f; // Blick nach draußen, zum Rover
            _walker = SurfaceWalker.Create(feet, yaw, g, cam);
            _ship.ShowMessage(g < 3f ? "Ausgestiegen · geringe Schwerkraft" : "Ausgestiegen");
        }

        private ShipCrew Crew()
        {
            var c = _ship != null ? _ship.GetComponent<ShipCrew>() : null;
            return c != null && c.enabled && c.player != null ? c : null;
        }

        private void EnterInterior(ShipCrew c)
        {
            c.player.Spawn(c.hatchLocal, 180f);
            c.player.SetActive(true);
            if (c.shipCamera != null) c.shipCamera.SetWalking(c.player);
            _ship.ShowMessage("Im Schiff · am Pilotensitz F = Start");
        }

        private void EnterRover()
        {
            if (_rover == null || _walker == null) return;
            _walker.gameObject.SetActive(false);
            _rover.Enter(MainCam());
        }

        private void LeaveRover()
        {
            if (_rover == null || _walker == null) return;
            _rover.Exit();
            Vector3 p = _rover.ExitPoint();
            _walker.respawn = p;
            _walker.transform.SetPositionAndRotation(p, Quaternion.Euler(0f, _rover.transform.eulerAngles.y, 0f));
            _walker.gameObject.SetActive(true);
        }

        private void SpawnRover()
        {
            if (_rover != null || _ship == null) return;
            if (Planet.type == PlanetType.Ocean && _surface != null) { SpawnBoat(); if (_rover != null) return; }
            Transform s = _ship.transform;
            Vector3 p = s.position + s.right * (_ship.hullRadius * 2f + 14f) + s.forward * 5f; // auf der Ausstiegsseite
            if (Physics.Raycast(p + Vector3.up * 300f, Vector3.down, out RaycastHit hit, 1000f, 1, QueryTriggerInteraction.Ignore)) p = hit.point;
            float g = Mathf.Clamp((float)(Planet.radius / 6_371_000.0) * 9.81f, 1.6f, 14f);
            _rover = Rover.Spawn(p + Vector3.up * 0.4f, Quaternion.LookRotation(Vector3.ProjectOnPlane(s.forward, Vector3.up)), g);
        }

        /// <summary>Flugboot an der Küste der Landeinsel, Bug zum offenen Meer.</summary>
        private void SpawnBoat()
        {
            PlanetSurface.Noise n = PlanetSurface.MakeNoise(Planet);
            Transform surf = _surface.transform;
            Vector3 ship = surf.InverseTransformPoint(_ship.transform.position);
            Vector3 right = Vector3.ProjectOnPlane(_ship.transform.right, Vector3.up).normalized;
            for (int a = 0; a < 12; a++)
            {
                Vector3 dir = Quaternion.Euler(0f, a * 30f, 0f) * right;
                for (float r = 40f; r < 2000f; r += 3f)
                {
                    float x = ship.x + dir.x * r, z = ship.z + dir.z * r;
                    if (PlanetSurface.Height(n, x, z) > n.sea - 1.1f) continue;
                    float y = n.sea - (x * x + z * z) / (2f * PlanetSurface.CurveRadius);
                    float g = Mathf.Clamp((float)(Planet.radius / 6_371_000.0) * 9.81f, 1.6f, 14f);
                    _rover = Boat.Spawn(surf.TransformPoint(new Vector3(x, y + 0.2f, z)), Quaternion.LookRotation(dir), g, surf, n.sea);
                    return;
                }
            }
        }

        private void BoardShip()
        {
            if (_rover != null && _rover.Driving) _rover.Exit();
            if (_walker != null) Destroy(_walker.gameObject);
            _walker = null;
            Cursor.lockState = CursorLockMode.None;
            Camera cam = MainCam();
            if (cam != null && _nearClip > 0f) cam.nearClipPlane = _nearClip;
            var fleet = PlayerFleet.Instance;
            if (fleet != null && fleet.shipCamera != null) { fleet.shipCamera.enabled = true; fleet.shipCamera.Snap(); }
        }

        // ---------- Weltraum anhalten ----------

        private void PauseSpace()
        {
            if (_spacePaused) return;
            _spacePaused = true;
            _streamer = UniverseStreamer.Instance;
            _spawner = FindAnyObjectByType<EnemySpawner>();
            _meteor = FindAnyObjectByType<MeteorShower>();
            _streamerOn = _streamer != null && _streamer.enabled;
            _spawnerOn = _spawner != null && _spawner.enabled;
            _meteorOn = _meteor != null && _meteor.enabled;
            if (_streamer != null) _streamer.enabled = false;
            if (_spawner != null) _spawner.enabled = false;
            if (_meteor != null) _meteor.enabled = false;
            foreach (var e in FindObjectsByType<EnemyAI>(FindObjectsSortMode.None)) Destroy(e.gameObject);
            foreach (var m in FindObjectsByType<Meteor>(FindObjectsSortMode.None)) Destroy(m.gameObject);
        }

        private void ResumeSpace()
        {
            if (!_spacePaused) return;
            _spacePaused = false;
            if (_streamer != null) _streamer.enabled = _streamerOn;
            if (_spawner != null) _spawner.enabled = _spawnerOn;
            if (_meteor != null) _meteor.enabled = _meteorOn;
        }

        // ---------- Glut ----------

        private void UpdateHeat(float dt, float heat)
        {
            var assets = CombatAssets.Instance;
            if (assets == null || _ship == null) return;
            Transform s = _ship.transform;
            float R = _ship.hullRadius, L = _ship.hullHalfLength;
            float flicker = 0.85f + 0.3f * Mathf.PerlinNoise(_t * 13f, 0.5f);

            if (heat > 0.01f)
            {
                if (_cruiseFx) ClearPlasma(); else {
                if (_plasmaOuter == null) _plasmaOuter = assets.MakeGlow("Hitzeschild", Color.black, Vector3.one);
                if (_plasmaInner == null) _plasmaInner = assets.MakeGlow("Hitzeschild innen", Color.black, Vector3.one);
                float g = 0.6f + 0.4f * heat;
                _plasmaOuter.transform.SetPositionAndRotation(s.position + s.forward * L * 0.95f, s.rotation);
                _plasmaOuter.transform.localScale = new Vector3(R * 4.2f, R * 3.4f, L * 1.7f) * g;
                CombatAssets.SetColor(_plasmaOuter.GetComponent<Renderer>(), new Color(1f, 0.42f, 0.12f) * (1.5f * heat * flicker));
                _plasmaInner.transform.SetPositionAndRotation(s.position + s.forward * L * 1.15f, s.rotation);
                _plasmaInner.transform.localScale = new Vector3(R * 2.2f, R * 1.8f, L * 0.8f) * g;
                CombatAssets.SetColor(_plasmaInner.GetComponent<Renderer>(), new Color(1f, 0.85f, 0.6f) * (1.8f * heat * flicker));
                }

                // Glutstreifen, die am Schiff vorbeiziehen
                _streakClock += dt * heat * 110f;
                while (_streakClock > 1f && _streaks.Count < 160)
                {
                    _streakClock -= 1f;
                    Vector2 d = Random.insideUnitCircle * R * 2.6f;
                    float w = Random.Range(0.12f, 0.3f) * R;
                    var go = assets.MakeGlow("Glut", Color.black, Vector3.one * w);
                    _streaks.Add(new Streak
                    {
                        go = go, r = go.GetComponent<Renderer>(),
                        local = new Vector3(d.x, d.y, L * Random.Range(1.0f, 1.5f)),
                        speed = Random.Range(5f, 9f) * L, age = 0f, life = Random.Range(0.25f, 0.5f), w = w,
                    });
                }
                if (_streakClock > 1f) _streakClock = 0f;
            }
            else ClearPlasma();

            for (int i = _streaks.Count - 1; i >= 0; i--)
            {
                Streak st = _streaks[i];
                st.age += dt;
                if (st.age >= st.life || st.go == null)
                {
                    if (st.go != null) Destroy(st.go);
                    _streaks.RemoveAt(i);
                    continue;
                }
                st.local.z -= st.speed * dt;
                float f = 1f - st.age / st.life;
                st.go.transform.SetPositionAndRotation(s.TransformPoint(st.local), s.rotation);
                st.go.transform.localScale = new Vector3(st.w, st.w, st.w * 9f);
                CombatAssets.SetColor(st.r, (_cruiseFx ? Color.Lerp(new Color(0.35f, 0.55f, 1f), new Color(0.85f, 0.92f, 1f), f) : Color.Lerp(new Color(1f, 0.3f, 0.08f), new Color(1f, 0.8f, 0.5f), f)) * (1.6f * f * Mathf.Max(heat, 0.2f)));
                _streaks[i] = st;
            }
        }

        private void ClearPlasma()
        {
            if (_plasmaOuter != null) Destroy(_plasmaOuter);
            if (_plasmaInner != null) Destroy(_plasmaInner);
            _plasmaOuter = _plasmaInner = null;
        }

        private void ClearHeatStreaks()
        {
            foreach (Streak st in _streaks) if (st.go != null) Destroy(st.go);
            _streaks.Clear();
        }

        private void ClearHeat()
        {
            ClearPlasma();
            ClearHeatStreaks();
        }

        // ---------- Hilfen ----------

        private static Vector2 ReadSteer()
        {
            Vector2 v = Pad.LeftStick;
            Keyboard kb = Keyboard.current;
            if (kb != null)
            {
                v.x += (kb.dKey.isPressed || kb.rightArrowKey.isPressed ? 1f : 0f) - (kb.aKey.isPressed || kb.leftArrowKey.isPressed ? 1f : 0f);
                v.y += (kb.wKey.isPressed || kb.upArrowKey.isPressed ? 1f : 0f) - (kb.sKey.isPressed || kb.downArrowKey.isPressed ? 1f : 0f);
            }
            return Vector2.ClampMagnitude(v, 1f);
        }

        private float ChaseDist()
        {
            var fleet = PlayerFleet.Instance;
            if (fleet == null || _ship == null) return 50f;
            return (_ship == fleet.fighter ? fleet.fighterChase : fleet.carrierChase).magnitude;
        }

        private static Camera MainCam()
        {
            var ps = PlanetSystem.Instance;
            return ps != null && ps.mainCamera != null ? ps.mainCamera : Camera.main;
        }

        private void OnGUI()
        {
            if (_phase == Phase.None || _phase == Phase.Landed) return;
            GUI.depth = -20;
            float w = Screen.width, h = Screen.height;
            if (_overlayA > 0.001f)
            {
                GUI.color = new Color(_overlayC.r, _overlayC.g, _overlayC.b, _overlayA);
                GUI.DrawTexture(new Rect(0, 0, w, h), GameUI.White);
            }
            // Kinobalken
            float bar = h * 0.09f;
            GUI.color = Color.black;
            GUI.DrawTexture(new Rect(0, 0, w, bar), GameUI.White);
            GUI.DrawTexture(new Rect(0, h - bar, w, bar), GameUI.White);
            GUI.color = Color.white;
            if (Planet == null) return;

            _titleStyle ??= new GUIStyle(Hud.Center) { fontSize = 24 };
            _hintStyle ??= new GUIStyle(Hud.CenterSmall);
            bool leaving = _phase == Phase.Leaving;
            float titleA = leaving ? (OnSurface ? Mathf.Clamp01(_t - 0.8f) * Mathf.Clamp01(4.5f - _t) : Mathf.Clamp01(_t - 1f) * Mathf.Clamp01(LeaveSpace - 1f - _t))
                         : _phase == Phase.Entry ? Mathf.Clamp01(_t - 0.8f) * Mathf.Clamp01(entryTime - 1.6f - _t)
                                                 : Mathf.Clamp01(_t - 1.8f) * Mathf.Clamp01(5f - _t);
            if (titleA > 0.01f)
            {
                GUI.color = new Color(1f, 1f, 1f, titleA);
                string title = leaving ? (OnSurface ? "Start" : "Reiseschub  ·  zurück in die Umlaufbahn") : _phase == Phase.Entry ? (Planet.hasAtmosphere ? "Eintritt in die Atmosphäre" : "Sinkflug") : "Anflug auf den Landeplatz";
                Hud.Label(new Rect(0, bar + 24, w, 32), title, _titleStyle);
                Hud.Label(new Rect(0, bar + 56, w, 22), $"{Planet.name}  ·  {Planet.TypeName}", _hintStyle);
                GUI.color = Color.white;
            }
            Hud.Label(new Rect(0, h - bar + bar * 0.5f - 11, w, 22), leaving ? "Leertaste  überspringen" : "Lenken  WASD / Stick    ·    Leertaste  überspringen", _hintStyle);
        }
    }
}
