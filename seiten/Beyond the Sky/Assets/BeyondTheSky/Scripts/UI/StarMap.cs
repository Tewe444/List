using UnityEngine;
using UnityEngine.InputSystem;

namespace BeyondTheSky
{
    /// <summary>
    /// Sternenkarte (M): Draufsicht auf die Planetenscheibe. Mausrad = Zoom, Ziehen = verschieben,
    /// Klick auf einen Planeten = Ziel für den Autopiloten der Korvette.
    /// </summary>
    public class StarMap : MonoBehaviour
    {
        public bool IsOpen { get; private set; }
        /// <summary>Kilometer pro Bildpunkt.</summary>
        public double kmPerPixel = 2500.0;
        private DVec3 _panKm;           // Verschiebung der Kartenmitte gegenüber dem Spieler (km)
        private PlanetData _hover;
        private GUIStyle _label, _small, _title;
        private Vector2 _dragStart;
        private bool _dragging;

        private void Update()
        {
            Keyboard kb = Keyboard.current;
            Mouse mouse = Mouse.current;
            if (kb == null) return;
            if (!IsOpen)
            {
                if ((kb.mKey.wasPressedThisFrame || Pad.Map) && !GameUI.MenuOpen && PlayerFleet.Instance != null && PlayerFleet.Instance.RespawnIn <= 0f) Open();
                return;
            }
            if (kb.mKey.wasPressedThisFrame || kb.escapeKey.wasPressedThisFrame || Pad.Map || Pad.Menu)
            {
                if (kb.escapeKey.wasPressedThisFrame || Pad.Menu) GameUI.EscConsumedFrame = Time.frameCount;
                Close();
                return;
            }
            if (mouse == null) return;
            float scroll = mouse.scroll.ReadValue().y;
            if (Mathf.Abs(scroll) > 0.01f)
                kmPerPixel = System.Math.Clamp(kmPerPixel * (scroll > 0 ? 0.8 : 1.25), 20.0, 40000.0);
            if (kb.homeKey.wasPressedThisFrame || kb.spaceKey.wasPressedThisFrame) _panKm = DVec3.zero;
            Vector2 mp = mouse.position.ReadValue();
            if (mouse.rightButton.wasPressedThisFrame || mouse.middleButton.wasPressedThisFrame) { _dragging = true; _dragStart = mp; }
            if (_dragging)
            {
                if (!mouse.rightButton.isPressed && !mouse.middleButton.isPressed) _dragging = false;
                else
                {
                    Vector2 d = mp - _dragStart;
                    _dragStart = mp;
                    _panKm = _panKm - new DVec3(d.x * kmPerPixel, 0, d.y * kmPerPixel);
                }
            }
            if (mouse.leftButton.wasPressedThisFrame && _hover != null) SelectTarget(_hover);
        }

        public void Open()
        {
            IsOpen = true;
            GameUI.MapOpen = true;
            Cursor.lockState = CursorLockMode.None;
            _panKm = DVec3.zero;
        }

        public void Close()
        {
            IsOpen = false;
            GameUI.MapOpen = false;
        }

        public void SelectTarget(PlanetData p)
        {
            PlayerFleet fleet = PlayerFleet.Instance;
            if (fleet == null) return;
            var ap = fleet.carrier.GetComponent<ShipAutopilot>();
            if (ap == null) return;
            ap.SetTarget(p);
            string how = fleet.Active == fleet.carrier ? "P = Autopilot starten" : "auf der Korvette mit P starten";
            fleet.Active.ShowMessage($"Autopilot-Ziel: {p.name} ({p.TypeName}) – {how}");
        }

        /// <summary>Weltposition (m) → Bildschirmpunkt (GUI, y nach unten). Draufsicht: x nach rechts, z nach oben.</summary>
        public Vector2 ToScreen(DVec3 world, DVec3 centerWorld)
        {
            DVec3 d = world - centerWorld;
            return new Vector2(
                (float)(Screen.width * 0.5 + d.x / 1000.0 / kmPerPixel),
                (float)(Screen.height * 0.5 - d.z / 1000.0 / kmPerPixel));
        }

        private static Color TypeColor(PlanetData p) => Color.Lerp(p.colorA, p.colorB, 0.35f);

        private void OnGUI()
        {
            if (!IsOpen) return;
            PlayerFleet fleet = PlayerFleet.Instance;
            PlanetSystem ps = PlanetSystem.Instance;
            if (fleet == null || ps == null) return;
            _label ??= new GUIStyle(GUI.skin.label) { fontSize = 14, richText = true };
            _small ??= new GUIStyle(_label) { fontSize = 12 };
            _title ??= new GUIStyle(_label) { fontSize = 22 };
            GUI.depth = -50;

            GUI.color = new Color(0.01f, 0.015f, 0.04f, 0.94f);
            GUI.DrawTexture(new Rect(0, 0, Screen.width, Screen.height), GameUI.White);
            GUI.color = Color.white;

            ShipController player = fleet.Active;
            DVec3 me = FloatingOrigin.ToWorld(player.transform.position);
            DVec3 center = me + _panKm * 1000.0;

            // Entfernungsringe um den Spieler
            foreach (double ringKm in new[] { 100_000.0, 250_000.0, 500_000.0, 1_000_000.0 })
            {
                float r = (float)(ringKm / kmPerPixel);
                if (r < 30f || r > Screen.width * 2f) continue;
                Vector2 c0 = ToScreen(me, center);
                Ring(c0, r, new Color(0.3f, 0.45f, 0.7f, 0.25f));
                double h = ringKm * 1000.0 / UniverseConfig.CruiseSpeed / 3600.0;
                GUI.Label(new Rect(c0.x + r * 0.707f + 4, c0.y - r * 0.707f - 10, 220, 20),
                    $"<color=#5a7bb0>{ringKm:N0} km · {(h >= 1 ? $"{h:F1} h" : $"{h * 60:F0} min")}</color>", _small);
            }

            // Planeten
            var ap = fleet.carrier.GetComponent<ShipAutopilot>();
            Vector2 mouse = Event.current.mousePosition;
            _hover = null;
            float best = 14f;
            foreach (PlanetData p in ps.Planets)
            {
                Vector2 sp = ToScreen(p.position, center);
                float r = Mathf.Max(4f, (float)(p.radius / 1000.0 / kmPerPixel));
                if (sp.x < -r - 200 || sp.x > Screen.width + r + 200 || sp.y < -r - 50 || sp.y > Screen.height + r + 50) continue;
                GUI.color = TypeColor(p);
                GUI.DrawTexture(new Rect(sp.x - r, sp.y - r, r * 2, r * 2), GameUI.Dot);
                if (p.hasRings)
                {
                    float rr = Mathf.Max(r + 3f, (float)(p.OuterRadius / 1000.0 / kmPerPixel));
                    Ring(sp, rr, new Color(GUI.color.r, GUI.color.g, GUI.color.b, 0.5f));
                }
                GUI.color = Color.white;
                float md = Vector2.Distance(mouse, sp) - r;
                if (md < best) { best = md; _hover = p; }
                bool isTarget = ap != null && ap.Target == p;
                if (isTarget) Ring(sp, r + 7f, Hud.Accent);
                GUI.Label(new Rect(sp.x + r + 5, sp.y - 9, 260, 20), (isTarget ? "<color=#f0b45a>» " : "<color=#cfe0ff>") + p.name + "</color>", _label);
            }

            // Schiffe
            Vector2 cs = ToScreen(FloatingOrigin.ToWorld(fleet.carrier.transform.position), center);
            if (ap != null && ap.Target != null) Line(cs, ToScreen(ap.Target.position, center), new Color(0.94f, 0.71f, 0.35f, 0.6f));
            Marker(cs, fleet.carrier.transform.forward, new Color(0.5f, 0.85f, 1f), "Korvette", 4f);
            if (!fleet.FighterDocked)
            {
                Vector2 fs = ToScreen(FloatingOrigin.ToWorld(fleet.fighter.transform.position), center);
                Marker(fs, fleet.fighter.transform.forward, new Color(0.7f, 1f, 0.6f), "Jäger", Vector2.Distance(fs, cs) < 30f ? -20f : 4f);
            }

            // Info zum Planeten unter der Maus
            if (_hover != null)
            {
                double dist = DVec3.Distance(me, _hover.position) - _hover.radius;
                double h = dist / UniverseConfig.CruiseSpeed / 3600.0;
                string info = $"<b>{_hover.name}</b> – {_hover.TypeName}\nRadius {_hover.radius / 1000.0:N0} km · Entfernung {dist / 1000.0:N0} km\n" +
                              $"Reiseflug ca. {(h >= 1 ? $"{h:F1} h" : $"{h * 60:F0} min")}  ·  <color=#f0b45a>Klick = Autopilot-Ziel</color>";
                GUI.color = new Color(0, 0, 0, 0.6f);
                GUI.DrawTexture(new Rect(mouse.x + 16, mouse.y + 10, 330, 64), GameUI.White);
                GUI.color = Color.white;
                GUI.Label(new Rect(mouse.x + 22, mouse.y + 12, 320, 62), info, _label);
            }

            GUI.Label(new Rect(20, 16, 800, 30), $"Sternenkarte  <size=14><color=#8aa0c8>Seed „{UniverseConfig.SeedText}“ · Maßstab 1 Punkt = {kmPerPixel:N0} km</color></size>", _title);
            GUI.Label(new Rect(20, Screen.height - 34, 1200, 26),
                "<color=#8aa0c8>Mausrad = Zoom · rechte Maus ziehen = verschieben · Leertaste = zur eigenen Position · Klick auf Planet = Autopilot-Ziel · M = schließen</color>", _label);
        }

        private void Marker(Vector2 p, Vector3 forward, Color c, string label, float labelY)
        {
            Vector2 dir = new Vector2(forward.x, -forward.z);
            if (dir.sqrMagnitude < 1e-4f) dir = Vector2.up;
            dir.Normalize();
            GUI.color = c;
            GUI.DrawTexture(new Rect(p.x - 5, p.y - 5, 10, 10), GameUI.Dot);
            Line(p, p + dir * 18f, c);
            GUI.color = Color.white;
            GUI.Label(new Rect(p.x + 10, p.y + labelY, 120, 20), $"<color=#{ColorUtility.ToHtmlStringRGB(c)}>{label}</color>", _small);
        }

        private static void Line(Vector2 a, Vector2 b, Color c)
        {
            Vector2 d = b - a;
            float len = d.magnitude;
            if (len < 0.5f) return;
            Matrix4x4 m = GUI.matrix;
            GUIUtility.RotateAroundPivot(Mathf.Atan2(d.y, d.x) * Mathf.Rad2Deg, a);
            GUI.color = c;
            GUI.DrawTexture(new Rect(a.x, a.y - 1f, len, 2f), GameUI.White);
            GUI.matrix = m;
            GUI.color = Color.white;
        }

        private static void Ring(Vector2 c, float r, Color col)
        {
            int n = Mathf.Clamp((int)(r * 0.5f), 24, 128);
            Vector2 prev = c + new Vector2(r, 0f);
            for (int i = 1; i <= n; i++)
            {
                float a = i * Mathf.PI * 2f / n;
                Vector2 p = c + new Vector2(Mathf.Cos(a), Mathf.Sin(a)) * r;
                Line(prev, p, col);
                prev = p;
            }
        }
    }
}
