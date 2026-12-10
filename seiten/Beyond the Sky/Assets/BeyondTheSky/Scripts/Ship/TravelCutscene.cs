using UnityEngine;
using UnityEngine.InputSystem;

namespace BeyondTheSky
{
    /// <summary>
    /// Reise-Zwischensequenz: Fliegt der Autopilot im Reiseflug zu einem fernen Ziel, kreist die Kamera
    /// um das Schiff und die Reise läuft 1000-mal schneller. Endet bei Ankunft, wenn der Reiseflug
    /// abbricht oder mit der Leertaste.
    /// </summary>
    public class TravelCutscene : MonoBehaviour
    {
        public float timeFactor = 1000f;
        public float minEtaSeconds = 15f;

        public static bool Running { get; private set; }
        private ShipController _ship;
        private ShipAutopilot _ap;
        private PlanetData _skippedTarget;
        private float _t;
        private GUIStyle _style;

        private void OnDisable() => Stop();

        private void Update()
        {
            PlayerFleet fleet = PlayerFleet.Instance;
            ShipController ship = fleet != null ? fleet.Active : null;
            ShipAutopilot ap = ship != null ? ship.GetComponent<ShipAutopilot>() : null;
            var crew = ship != null ? ship.GetComponent<ShipCrew>() : null;
            bool travelling = GameSettings.TravelCutscene && ship != null && ap != null && ap.Active && ap.Target != null && ship.enabled
                              && ship.Cruise == ShipController.CruiseState.Active && (crew == null || !crew.enabled || crew.Seated)
                              && !GameUI.Blocking && !fleet.Docking;
            if (ap != null && ap.Target != _skippedTarget && !(ap.Active)) _skippedTarget = null;

            if (!Running)
            {
                if (travelling && ap.Target != _skippedTarget && ap.EtaSeconds() > minEtaSeconds) Begin(ship, ap);
                return;
            }
            if (!travelling || ship != _ship)
            {
                Stop();
                return;
            }
            Keyboard kb = Keyboard.current;
            if (kb != null && kb.spaceKey.wasPressedThisFrame)
            {
                _skippedTarget = ap.Target;
                Stop();
                return;
            }

            // Zeitraffer: zusätzlich zum normalen Flug (factor - 1)-mal so weit – nie über die Ankunft hinaus
            float dt = Time.deltaTime;
            _t += dt;
            Vector3 v = ship.Velocity;
            float speed = v.magnitude;
            if (speed < 1f) return;
            DVec3 w = FloatingOrigin.ToWorld(ship.transform.position);
            double left = ap.Target.DistanceToSurface(w) - ap.ArrivalAltitude(ap.Target);
            double extra = System.Math.Min(speed * dt * (timeFactor - 1f), System.Math.Max(0.0, left * 0.5));
            if (extra > 0.0)
            {
                // Welt-Nullpunkt verschieben: alles samt Schiff springt gemeinsam weiter, nichts ruckelt
                Vector3 dir = v / speed;
                FloatingOrigin.SetOrigin(FloatingOrigin.Origin + new DVec3(dir.x * extra, dir.y * extra, dir.z * extra));
            }
        }

        private void Begin(ShipController ship, ShipAutopilot ap)
        {
            _ship = ship; _ap = ap; _t = 0f;
            Running = true;
            GameUI.Cinematic = true;
            ShipCamera cam = Camera.main != null ? Camera.main.GetComponent<ShipCamera>() : null;
            if (cam != null) cam.SetCinematic(true);
        }

        private void Stop()
        {
            if (!Running) return;
            Running = false;
            GameUI.Cinematic = false;
            ShipCamera cam = Camera.main != null ? Camera.main.GetComponent<ShipCamera>() : null;
            if (cam != null) cam.SetCinematic(false);
            _ship = null; _ap = null;
        }

        private void OnGUI()
        {
            if (!Running || _ap == null || _ap.Target == null) return;
            float bar = Screen.height * 0.1f * Mathf.Clamp01(_t / 0.8f);
            Hud.Fill(new Rect(0, 0, Screen.width, bar), Color.black);
            Hud.Fill(new Rect(0, Screen.height - bar, Screen.width, bar), Color.black);
            if (_t < 0.6f) return;
            double eta = _ap.EtaSeconds() / timeFactor;
            string time = eta >= 60 ? $"{(int)(eta / 60)} min {(int)(eta % 60)} s" : $"{eta:F0} s";
            Hud.Label(new Rect(0, Screen.height - bar * 0.5f - 22f, Screen.width, 24),
                $"Reise zu {_ap.Target.name}  <color={Hud.FaintHex}>·</color>  <color={Hud.AccentHex}>×{timeFactor:N0}</color>  <color={Hud.FaintHex}>·</color>  Ankunft in {time}", Hud.Center);
            Hud.Label(new Rect(0, Screen.height - bar * 0.5f + 4f, Screen.width, 20), "Leertaste  Sequenz beenden", Hud.CenterSmall);
        }
    }
}
