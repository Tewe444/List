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
        private enum B { None, Stick, Look, Fire, Missile, Boost, Gas, Reverse, Brake, Cruise, Switch, Autopilot, Map, Menu, Camera, Interact, Jump }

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
                return crew != null && crew.enabled && !crew.Seated;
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

        private void OnGUI()
        {
            if (!Visible) return;
            if (_buttons.Count == 0) Layout();
            foreach (var (b, r, label) in _buttons)
            {
                bool on = Held.Contains(b) || (b == B.Gas && _gasLatch) || (b == B.Reverse && _reverseLatch);
                Ring(r, on ? Hud.Accent : new Color(1f, 1f, 1f, 0.35f), on ? 0.35f : 0.18f);
                var st = new GUIStyle(Hud.CenterSmall) { fontSize = Mathf.RoundToInt(Mathf.Clamp(r.width * 0.2f, 11f, 16f)) };
                GUI.Label(r, label, st);
            }
            if (_stickActive)
            {
                float rad = Radius * 1.4f;
                Ring(new Rect(_stickOrigin.x - rad, _stickOrigin.y - rad, rad * 2f, rad * 2f), new Color(1f, 1f, 1f, 0.3f), 0.08f);
                Vector2 k = _stickOrigin + Vector2.ClampMagnitude(_stickPos - _stickOrigin, rad);
                float kr = Radius * 0.45f;
                Ring(new Rect(k.x - kr, k.y - kr, kr * 2f, kr * 2f), new Color(1f, 1f, 1f, 0.6f), 0.3f);
            }
        }

        /// <summary>Runder Knopf: halbtransparente Scheibe (Punkt-Textur) mit hellem Rand.</summary>
        private static void Ring(Rect r, Color edge, float fill)
        {
            Color old = GUI.color;
            GUI.color = new Color(edge.r, edge.g, edge.b, edge.a * 0.9f);
            GUI.DrawTexture(r, GameUI.Dot);
            float i = Mathf.Max(2f, r.width * 0.04f);
            GUI.color = new Color(0.03f, 0.04f, 0.06f, 1f - fill);
            GUI.DrawTexture(new Rect(r.x + i, r.y + i, r.width - 2f * i, r.height - 2f * i), GameUI.Dot);
            GUI.color = old;
        }
    }
}
