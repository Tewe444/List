using System.Collections.Generic;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.Controls;

namespace BeyondTheSky
{
    /// <summary>
    /// Touch-Steuerung fürs Handy: links ein Joystick, der dort entsteht, wo der Daumen aufsetzt,
    /// rechts Knöpfe. Liefert dieselben Eingaben wie der Controller (siehe <see cref="Pad"/>).
    /// Erscheint erst, wenn der Bildschirm berührt wird (oder auf Mobilgeräten).
    /// </summary>
    public class TouchControls : MonoBehaviour
    {
        private enum B { None, Stick, Look, Fire, Missile, Boost, Gas, Reverse, Brake, Cruise, Switch, Autopilot, Map, Menu, Camera, Interact, Jump, Land }

        public static bool Visible { get; private set; }
        public static Vector2 Steer { get; private set; }
        public static Vector2 Look { get; private set; }
        public static float Throttle => _gasLatch ? 1f : _reverseLatch ? -1f : 0f;
        private static readonly HashSet<B> Held = new HashSet<B>(), Tapped = new HashSet<B>();
        private static bool _gasLatch, _reverseLatch;

        public static bool Hold(int b) => Visible && Held.Contains((B)b);
        public static bool Fire => Visible && Held.Contains(B.Fire);
        public static bool Missile => Visible && Held.Contains(B.Missile);
        public static bool Boost => Visible && Held.Contains(B.Boost);
        public static bool Brake => Visible && Held.Contains(B.Brake);
        public static bool CruiseTap => Tapped.Contains(B.Cruise);
        public static bool SwitchTap => Tapped.Contains(B.Switch);
        public static bool AutopilotTap => Tapped.Contains(B.Autopilot);
        public static bool MapTap => Tapped.Contains(B.Map);
        public static bool MenuTap => Tapped.Contains(B.Menu);
        public static bool CameraTap => Tapped.Contains(B.Camera);
        public static bool InteractTap => Tapped.Contains(B.Interact);
        public static bool JumpTap => Tapped.Contains(B.Jump);
        public static bool LandTap => Tapped.Contains(B.Land);

        private readonly Dictionary<int, B> _owner = new Dictionary<int, B>();
        private Vector2 _stickOrigin, _stickPos;
        private bool _stickActive;
        private readonly List<(B b, Rect r, string label)> _buttons = new List<(B, Rect, string)>();

        private static bool Walking
        {
            get
            {
                var fleet = PlayerFleet.Instance;
                var crew = fleet != null && fleet.Active == fleet.carrier ? fleet.carrier.GetComponent<ShipCrew>() : null;
                return (crew != null && crew.enabled && !crew.Seated) || PlanetLanding.Walking;
            }
        }

        private void Update()
        {
            Tapped.Clear();
            Held.Clear();
            Steer = Vector2.zero;
            Look = Vector2.zero;
            Touchscreen ts = Touchscreen.current;
            if (ts == null) { Visible = Application.isMobilePlatform; return; }
            if (!Visible && (Application.isMobilePlatform || ts.primaryTouch.press.isPressed)) Visible = true;
            if (!Visible) return;

            Layout();
            bool walking = Walking;
            bool blocked = GameUI.Blocking || GameUI.Cinematic;
            var seen = new HashSet<int>();
            foreach (TouchControl t in ts.touches)
            {
                if (!t.isInProgress) continue;
                int id = t.touchId.ReadValue();
                seen.Add(id);
                Vector2 p = t.position.ReadValue();
                p.y = Screen.height - p.y; // GUI-Koordinaten
                if (!_owner.TryGetValue(id, out B b))
                {
                    b = HitButton(p);
                    if (b == B.None && !blocked)
                    {
                        if (p.x < Screen.width * 0.5f && !_stickActive) { b = B.Stick; _stickActive = true; _stickOrigin = p; }
                        else if (p.x >= Screen.width * 0.5f) b = B.Look;
                    }
                    _owner[id] = b;
                    if (b != B.None && b != B.Stick && b != B.Look)
                    {
                        Tapped.Add(b);
                        if (b == B.Gas) { _gasLatch = !_gasLatch; _reverseLatch = false; }
                        if (b == B.Reverse) { _reverseLatch = !_reverseLatch; _gasLatch = false; }
                    }
                }
                Held.Add(b);
                if (b == B.Stick)
                {
                    _stickPos = p;
                    float r = Radius * 1.4f;
                    Vector2 d = (p - _stickOrigin) / r;
                    Steer = Vector2.ClampMagnitude(new Vector2(d.x, -d.y), 1f);
                }
                else if (b == B.Look && walking)
                {
                    Vector2 d = t.delta.ReadValue();
                    Look = new Vector2(d.x, d.y) / 10f;
                }
            }
            // beendete Berührungen freigeben
            var gone = new List<int>();
            foreach (var kv in _owner) if (!seen.Contains(kv.Key)) gone.Add(kv.Key);
            foreach (int id in gone)
            {
                if (_owner[id] == B.Stick) _stickActive = false;
                _owner.Remove(id);
            }
            if (walking) { _gasLatch = _reverseLatch = false; }
        }

        private void Awake()
        {
            // Handys haben oft keine Tastatur/Maus: leere Geräte anlegen, damit der restliche Code normal läuft
            if (Keyboard.current == null) InputSystem.AddDevice<Keyboard>();
            if (Mouse.current == null) InputSystem.AddDevice<Mouse>();
        }

        private static float Radius => Mathf.Clamp(Mathf.Min(Screen.width, Screen.height) * 0.075f, 34f, 90f);

        private void Layout()
        {
            _buttons.Clear();
            float r = Radius, w = Screen.width, h = Screen.height;
            Rect C(float x, float y, float rad) => new Rect(x - rad, y - rad, rad * 2f, rad * 2f);
            if (GameUI.Blocking || GameUI.Cinematic)
            {
                if (GameUI.Cinematic) _buttons.Add((B.Menu, C(w - 0.9f * r, 0.9f * r, r * 0.5f), "Menü"));
                return;
            }
            float s = r * 0.5f;
            if (Walking)
            {
                _buttons.Add((B.Interact, C(w - 2.0f * r, h - 2.0f * r, r), "F"));
                _buttons.Add((B.Jump, C(w - 4.3f * r, h - 1.4f * r, r * 0.75f), "Springen"));
            }
            else
            {
                _buttons.Add((B.Fire, C(w - 2.0f * r, h - 2.0f * r, r), "Feuer"));
                _buttons.Add((B.Missile, C(w - 4.4f * r, h - 1.3f * r, r * 0.7f), "Rakete"));
                _buttons.Add((B.Boost, C(w - 1.5f * r, h - 4.4f * r, r * 0.7f), "Boost"));
                _buttons.Add((B.Gas, C(w - 3.9f * r, h - 3.7f * r, r * 0.7f), "Gas"));
                _buttons.Add((B.Reverse, C(w - 6.2f * r, h - 1.1f * r, r * 0.55f), "Zurück"));
                _buttons.Add((B.Brake, C(w - 6.0f * r, h - 3.0f * r, r * 0.55f), "Bremse"));
                if (PlanetLanding.TouchOffer != null) _buttons.Add((B.Land, C(w - 2.7f * r, h - 6.4f * r, r * 0.7f), PlanetLanding.TouchOffer));
                if (PlanetLanding.CanExit) _buttons.Add((B.Interact, C(w - 4.6f * r, h - 6.0f * r, r * 0.6f), "Aussteigen"));
            }
            // obere Leiste rechts
            string[] labels = { "Menü", "Karte", "Kamera", "Auto", "Jäger", "Reise" };
            B[] bs = { B.Menu, B.Map, B.Camera, B.Autopilot, B.Switch, B.Cruise };
            for (int i = 0; i < bs.Length; i++)
            {
                if (Walking && (bs[i] == B.Switch || bs[i] == B.Cruise || bs[i] == B.Camera)) continue;
                _buttons.Add((bs[i], C(w - (0.9f + i * 1.25f) * r, 0.9f * r, s), labels[i]));
            }
        }

        private B HitButton(Vector2 p)
        {
            foreach (var (b, r, _) in _buttons)
                if ((p - r.center).sqrMagnitude <= r.width * r.width * 0.3f) return b;
            return B.None;
        }

        // ---------- Aussehen ----------

        private static Texture2D _disc, _ring, _glow;
        private readonly Dictionary<B, float> _press = new Dictionary<B, float>();
        private readonly Dictionary<B, float> _flash = new Dictionary<B, float>();
        private float _idle;

        /// <summary>Weiche, kantenglatte Kreis-Texturen (einmal erzeugt).</summary>
        private static void MakeTextures()
        {
            if (_disc != null) return;
            const int n = 256;
            _disc = New(n); _ring = New(n); _glow = New(n);
            float aa = 1.5f / (n * 0.5f);
            for (int y = 0; y < n; y++)
            for (int x = 0; x < n; x++)
            {
                float d = new Vector2(x - n * 0.5f + 0.5f, y - n * 0.5f + 0.5f).magnitude / (n * 0.5f);
                float disc = Mathf.Clamp01((1f - d) / aa);
                float ring = Mathf.Clamp01((1f - d) / aa) * Mathf.Clamp01((d - 0.9f) / aa);
                float glow = Mathf.Pow(Mathf.Clamp01(1f - d), 2.2f);
                _disc.SetPixel(x, y, new Color(1f, 1f, 1f, disc));
                _ring.SetPixel(x, y, new Color(1f, 1f, 1f, ring));
                _glow.SetPixel(x, y, new Color(1f, 1f, 1f, glow));
            }
            _disc.Apply(); _ring.Apply(); _glow.Apply();
        }

        private static Texture2D New(int n) => new Texture2D(n, n, TextureFormat.RGBA32, false)
            { wrapMode = TextureWrapMode.Clamp, filterMode = FilterMode.Bilinear, hideFlags = HideFlags.HideAndDontSave };

        private static void Draw(Rect r, Texture2D t, Color c)
        {
            Color old = GUI.color;
            GUI.color = c;
            GUI.DrawTexture(r, t);
            GUI.color = old;
        }

        private static Rect Scale(Rect r, float k)
        {
            Vector2 c = r.center;
            return new Rect(c.x - r.width * k * 0.5f, c.y - r.height * k * 0.5f, r.width * k, r.height * k);
        }

        private void OnGUI()
        {
            if (!Visible) return;
            MakeTextures();
            if (_buttons.Count == 0) Layout();
            float dt = Time.unscaledDeltaTime;
            _idle += dt;
            Color accent = Hud.Accent;

            foreach (var (b, r, label) in _buttons)
            {
                bool held = Held.Contains(b);
                bool latched = (b == B.Gas && _gasLatch) || (b == B.Reverse && _reverseLatch);
                if (Tapped.Contains(b)) { _flash[b] = 1f; Haptics.Tap(b == B.Fire ? 12 : 18); }
                _press.TryGetValue(b, out float pr);
                pr = Mathf.MoveTowards(pr, held ? 1f : 0f, dt * 12f);
                _press[b] = pr;
                _flash.TryGetValue(b, out float fl);
                fl = Mathf.Max(0f, fl - dt * 3f);
                _flash[b] = fl;

                bool main = b == B.Fire || b == B.Interact;
                Color tint = latched || (held && b != B.Menu && b != B.Map) ? accent : Color.white;
                Rect rr = Scale(r, 1f - 0.08f * pr);

                // Leuchten beim Drücken / Einrasten, Welle beim Tippen
                if (pr > 0f || latched) Draw(Scale(rr, 1.7f), _glow, new Color(tint.r, tint.g, tint.b, 0.35f * Mathf.Max(pr, latched ? 0.7f : 0f)));
                if (fl > 0f) Draw(Scale(r, 1f + (1f - fl) * 0.6f), _ring, new Color(tint.r, tint.g, tint.b, fl * 0.6f));

                // Glasscheibe, Rand, innerer Kern
                Draw(rr, _disc, new Color(0.05f, 0.07f, 0.1f, 0.42f + 0.2f * pr));
                Draw(rr, _ring, new Color(tint.r, tint.g, tint.b, latched ? 0.95f : 0.35f + 0.5f * pr));
                if (main) Draw(Scale(rr, 0.78f), _ring, new Color(tint.r, tint.g, tint.b, 0.18f + 0.3f * pr));
                if (latched) Draw(new Rect(rr.center.x - 3f, rr.yMax - rr.height * 0.22f, 6f, 6f), _disc, accent);

                int size = Mathf.RoundToInt(Mathf.Clamp(rr.width * (main ? 0.2f : 0.22f), 11f, 18f));
                var st = new GUIStyle(Hud.CenterSmall) { fontSize = size };
                st.normal.textColor = latched || pr > 0.5f ? new Color(1f, 0.93f, 0.8f) : new Color(0.9f, 0.93f, 0.97f, 0.85f);
                GUI.Label(rr, label, st);
            }

            float rad = Radius * 1.4f;
            if (_stickActive)
            {
                Vector2 o = _stickOrigin, delta = Vector2.ClampMagnitude(_stickPos - _stickOrigin, rad);
                var baseR = new Rect(o.x - rad, o.y - rad, rad * 2f, rad * 2f);
                Draw(baseR, _disc, new Color(0.05f, 0.07f, 0.1f, 0.35f));
                Draw(baseR, _ring, new Color(1f, 1f, 1f, 0.3f));
                Draw(Scale(baseR, 0.5f), _ring, new Color(1f, 1f, 1f, 0.1f));
                // Richtungsleuchten am Rand
                float k = delta.magnitude / rad;
                if (k > 0.05f)
                {
                    Vector2 edge = o + delta.normalized * rad * 0.92f;
                    Draw(new Rect(edge.x - rad * 0.45f, edge.y - rad * 0.45f, rad * 0.9f, rad * 0.9f), _glow, new Color(accent.r, accent.g, accent.b, 0.55f * k));
                }
                float kr = Radius * 0.55f;
                Vector2 kp = o + delta;
                var knob = new Rect(kp.x - kr, kp.y - kr, kr * 2f, kr * 2f);
                Draw(Scale(knob, 1.6f), _glow, new Color(1f, 1f, 1f, 0.15f + 0.2f * k));
                Draw(knob, _disc, new Color(0.85f, 0.9f, 0.97f, 0.55f + 0.25f * k));
                Draw(Scale(knob, 0.55f), _disc, new Color(1f, 1f, 1f, 0.35f));
            }
            else if (!GameUI.Blocking && !GameUI.Cinematic)
            {
                // Hinweis, wo der Daumen hin kann: atmender Geister-Joystick
                float a = 0.12f + 0.06f * Mathf.Sin(_idle * 2.2f);
                Vector2 o = new Vector2(rad * 1.5f, Screen.height - rad * 1.6f);
                var ghost = new Rect(o.x - rad, o.y - rad, rad * 2f, rad * 2f);
                Draw(ghost, _ring, new Color(1f, 1f, 1f, a));
                Draw(Scale(ghost, 0.4f), _disc, new Color(1f, 1f, 1f, a * 0.8f));
                GUI.Label(new Rect(o.x - rad, o.y + rad + 4f, rad * 2f, 18f), Walking ? "laufen" : "lenken", Hud.CenterSmall);
            }
        }
    }
}
