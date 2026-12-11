using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>Flug-Anzeige oben links: Tempo, Antrieb, Autopilot, nächster Planet; F2 = Hilfe, F3 = Technik.</summary>
    public class DebugHud : MonoBehaviour
    {
        public Transform focus;
        public FreeFlyCamera flyCamera;
        public UniverseStreamer streamer;
        public ShipController ship;
        public ShipCrew crew;
        public ShipAutopilot autopilot;

        private float _fps;
        public bool showHelp, showDebug;

        private void Update()
        {
            var kb = UnityEngine.InputSystem.Keyboard.current;
            if (kb != null && kb.f2Key.wasPressedThisFrame) showHelp = !showHelp;
            if (kb != null && kb.f3Key.wasPressedThisFrame) showDebug = !showDebug;
            float dt = Time.unscaledDeltaTime;
            if (dt > 0f) _fps = Mathf.Lerp(_fps, 1f / dt, 0.05f);
        }

        private void OnGUI()
        {
            if (GameUI.Blocking || GameUI.Cinematic) return;
            bool walking = crew != null && !crew.Seated && !PlanetLanding.Walking; // draußen zeigt PlanetLanding die Hinweise
            bool flying = ship != null && (ship.controlsEnabled || walking || PlanetLanding.OnSurface);
            Transform f = flying ? ship.transform : flyCamera != null && flyCamera.enabled ? flyCamera.transform : focus;
            if (f == null) return;

            DVec3 w = FloatingOrigin.ToWorld(f.position);
            float spd = flying ? ship.Speed : flyCamera != null ? flyCamera.CurrentSpeed : 0f;

            // Oben links: Tempo groß, darunter höchstens drei ruhige Zeilen
            float x = 24f, y = 18f;
            Hud.Label(new Rect(x, y, 400, 40), FormatSpeed(spd), Hud.Big);
            y += 42f;
            Hud.Label(new Rect(x, y, 900, 20), flying ? ShipLine() : "Freie Kamera", Hud.Small);
            y += 20f;
            string ap = AutopilotLine();
            if (ap.Length > 0) { Hud.Label(new Rect(x, y, 900, 20), ap, Hud.Small); y += 20f; }
            string near = NearestPlanetLine(w);
            if (near.Length > 0) { Hud.Label(new Rect(x, y, 900, 20), $"<color={Hud.FaintHex}>{near}</color>", Hud.Small); y += 20f; }
            if (showDebug)
            {
                float density = streamer != null ? SectorGenerator.FieldDensity(UniverseConfig.Seed, streamer.CurrentSector) : 0f;
                string dbg = $"Seed {UniverseConfig.SeedText} · {_fps:F0} FPS · {w.x / 1000.0:F1} / {w.y / 1000.0:F1} / {w.z / 1000.0:F1} km" +
                             (streamer != null ? $" · Dichte {density:P0} · Sektoren {streamer.LoadedCount} (+{streamer.PendingCount}) · Asteroiden {streamer.AsteroidCount}" : "");
                Hud.Label(new Rect(x, y, 1200, 20), $"<color={Hud.FaintHex}>{dbg}</color>", Hud.Small);
                y += 20f;
            }
            if (showHelp) DrawHelp(x, y + 12f, walking, flying);
            else Hud.Label(new Rect(x, y + 4f, 300, 20), $"<color={Hud.FaintHex}>F2  Tasten</color>", Hud.Small);

            if (!flying) return;
            var c = new Vector2(Screen.width * 0.5f, Screen.height * 0.5f);
            string msg = ship.Message;
            if (msg != null) Hud.Label(new Rect(0, Screen.height * 0.24f, Screen.width, 30), msg, Hud.Center);
            if (walking)
            {
                Hud.Fill(new Rect(c.x - 1.5f, c.y - 1.5f, 3f, 3f), Hud.Dim);
                string prompt = crew.CanSit ? "Platz nehmen" : crew.NearHatch ? (PlanetLanding.OnSurface ? "Nach draußen gehen" : "In den Jäger steigen") : null;
                if (prompt != null) Hud.Label(new Rect(0, c.y + 36, Screen.width, 24), $"<color={Hud.AccentHex}>F</color>   {prompt}", Hud.Center);
                return;
            }
            // Andocken: Hinweis, sobald der Jäger nah genug an der Korvette ist
            PlayerFleet fleet = PlayerFleet.Instance;
            if (PlanetLanding.HudOffer != null)
                Hud.Label(new Rect(0, Screen.height - 170, Screen.width, 24), PlanetLanding.HudOffer, Hud.Center);
            if (PlanetLanding.Busy) return;
            if (fleet != null && fleet.Active == fleet.fighter && !fleet.FighterDocked)
            {
                if (!fleet.Docking && fleet.DockDistance <= fleet.dockRange)
                    Hud.Label(new Rect(0, Screen.height - 140, Screen.width, 24), $"<color={Hud.AccentHex}>N</color>   Andocken", Hud.Center);
                if (!fleet.Docking) Marker(fleet.carrier.transform.position, FormatDist(Vector3.Distance(ship.transform.position, fleet.carrier.transform.position)), MarkerRed);
            }
            // Ziel von der Sternenkarte: bernsteinfarbener Punkt in Richtung des Planeten
            ShipAutopilot tap = autopilot != null ? autopilot : fleet != null && fleet.carrier != null ? fleet.carrier.GetComponent<ShipAutopilot>() : null;
            Camera mc = Camera.main;
            if (tap != null && tap.Target != null && mc != null)
            {
                DVec3 camW = FloatingOrigin.ToWorld(mc.transform.position);
                Vector3 dir = (tap.Target.position - camW).Normalized.ToVector3();
                double surf = System.Math.Max(0.0, tap.Target.DistanceToSurface(FloatingOrigin.ToWorld(ship.transform.position)));
                Marker(mc.transform.position + dir * 1000f, FormatDist(surf), MarkerTarget);
            }
            // Steuerknüppel: kleiner Punkt, wie weit die Maus auslenkt
            Vector2 s = ship.Stick * 120f;
            if (s.sqrMagnitude > 4f) Hud.Fill(new Rect(c.x + s.x - 2f, c.y - s.y - 2f, 4f, 4f), Hud.Faint);
        }

        private void DrawHelp(float x, float y, bool walking, bool flying)
        {
            string[] rows = walking
                ? new[] { "WASD|laufen", "Shift|rennen", "Leertaste|springen", "F|am Pilotensitz hinsetzen, an der Leiter in den Jäger" }
                : flying
                ? new[]
                {
                    "Klick, Maus|Maus fangen, lenken", "W / S|Gas / Gegenschub, loslassen = gleiten", "X|bremsen", "A D, Leertaste Strg|seitlich, hoch, runter",
                    "Q / E|rollen", "Shift|Boost", "J|Reiseantrieb", "V|Flugassistent", "C|Cockpit oder Verfolger",
                    "Linke / rechte Maus|schießen / Raketen", "H|Waffen anbauen", "N|Jäger / Korvette", "M|Sternenkarte",
                    crew != null ? "T / P|Ziel wählen / Autopilot" : null, crew != null ? "F|aufstehen" : null,
                    "Controller|linker Stick lenken, RT schießen, LT Raketen",
                    "|rechter Stick Gas, A Boost, B bremsen, LB RB rollen",
                    "|X Jäger, Y Reise, Steuerkreuz Autopilot, Ziel, Kamera",
                    "Esc|Menü", "F5|speichern", "F9 / F10|Angriff / Meteoritenschauer", "F3|Technik",
                }
                : new[] { "WASD, Q E|fliegen", "Mausrad, 1–7|Tempo", "F1|zurück ins Schiff" };
            int n = 0;
            foreach (string r in rows) if (r != null) n++;
            GUI.Box(new Rect(x - 12, y - 8, 380, n * 20 + 16), GUIContent.none, Hud.Panel);
            foreach (string r in rows)
            {
                if (r == null) continue;
                string[] kv = r.Split('|');
                GUI.Label(new Rect(x, y, 150, 20), kv[0], Hud.Small);
                GUI.Label(new Rect(x + 150, y, 220, 20), $"<color={Hud.FaintHex}>{kv[1]}</color>", Hud.Small);
                y += 20f;
            }
        }

        private string ShipLine()
        {
            string thrust = ship.Cruise != ShipController.CruiseState.Off || ship.holdSpeed ? $"Schub {ship.throttle:P0}"
                : ship.brakeInput ? "bremst" : ship.throttle > 0f ? (ship.Boosting ? "Boost" : "Gas") : ship.throttle < 0f ? "Gegenschub" : "gleitet";
            string mode = ship.Cruise switch
            {
                ShipController.CruiseState.Spooling => $"Reiseantrieb lädt {ship.SpoolProgress:P0}",
                ShipController.CruiseState.Active => "Reiseflug" + (ship.CruiseLimit != null ? $" · gebremst von {ship.CruiseLimit}" : ""),
                _ => "Normalflug",
            };
            return $"{thrust}  ·  {mode}" + (ship.flightAssist ? "" : $"  ·  <color={Hud.AccentHex}>Assistent aus</color>");
        }

        private string AutopilotLine()
        {
            if (autopilot == null || autopilot.Target == null) return autopilot != null && autopilot.Active ? "Autopilot hält Kurs" : "";
            string eta = FormatTime(autopilot.EtaSeconds());
            return autopilot.Active
                ? $"Autopilot  →  {autopilot.Target.name}  ·  {eta}"
                : $"<color={Hud.FaintHex}>Ziel {autopilot.Target.name}  ·  {eta}  ·  P startet</color>";
        }

        private static string FormatTime(double s) =>
            s >= 3600 ? $"{(int)(s / 3600)} h {(int)(s % 3600 / 60)} min" : s >= 60 ? $"{(int)(s / 60)} min" : $"{s:F0} s";

        private static string NearestPlanetLine(DVec3 w)
        {
            if (PlanetLanding.OnSurface && PlanetLanding.Planet != null) return $"{PlanetLanding.Planet.name}  ·  Oberfläche";
            PlanetSystem ps = PlanetSystem.Instance;
            if (ps == null) return "";
            PlanetData p = ps.Nearest(w, out double dist);
            if (p == null) return "";
            return $"{p.name}  ·  {p.TypeName}  ·  {dist / 1000.0:N0} km";
        }

        /// <summary>Bis 10 km in Metern, bis 100 km in Kilometern, darüber in Megametern (1 Mm = 1000 km).</summary>
        private static string FormatDist(double m) =>
            m < 10000 ? $"{m:N0} m" : m < 100000 ? $"{m / 1000:F1} km" : $"{m / 1000000:N2} Mm";

        private static readonly Color MarkerRed = new Color(0.95f, 0.3f, 0.25f, 0.95f);
        private static readonly Color MarkerTarget = new Color(0.94f, 0.71f, 0.35f, 0.95f);

        /// <summary>Kleiner roter Punkt auf der Korvette, darunter die Entfernung. Außerhalb des Bildes: am Rand.</summary>
        private static void Marker(Vector3 world, string dist, Color color)
        {
            Camera cam = Camera.main;
            if (cam == null) return;
            Vector3 sp = cam.WorldToScreenPoint(world);
            var c = new Vector2(sp.x, Screen.height - sp.y);
            const float pad = 40f;
            bool inside = sp.z > 0f && c.x > pad && c.x < Screen.width - pad && c.y > pad && c.y < Screen.height - pad;
            if (!inside)
            {
                Vector3 dir = cam.transform.InverseTransformDirection((world - cam.transform.position).normalized);
                Vector2 d2 = new Vector2(dir.x, -dir.y);
                if (d2.sqrMagnitude < 1e-6f) d2 = Vector2.down;
                d2.Normalize();
                var mid = new Vector2(Screen.width, Screen.height) * 0.5f;
                float sx = (mid.x - pad) / Mathf.Max(Mathf.Abs(d2.x), 1e-4f), sy = (mid.y - pad) / Mathf.Max(Mathf.Abs(d2.y), 1e-4f);
                c = mid + d2 * Mathf.Min(sx, sy);
            }
            Hud.Fill(new Rect(c.x - 2.5f, c.y - 2.5f, 5f, 5f), color);
            Hud.Label(new Rect(c.x - 60f, c.y + 5f, 120f, 18f), dist, Hud.CenterSmall);
        }

        private static string FormatSpeed(float mps) =>
            mps >= 1000f ? $"{mps / 1000f:F2} km/s" : $"{mps:F0} m/s";
    }
}
