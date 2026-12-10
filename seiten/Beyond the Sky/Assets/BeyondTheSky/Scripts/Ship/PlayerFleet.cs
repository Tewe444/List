using UnityEngine;
using UnityEngine.InputSystem;

namespace BeyondTheSky
{
    /// <summary>
    /// Zwei Schiffe: die Korvette (Mutterschiff zum Herumlaufen, Autopilot) und der Jäger.
    /// N wechselt: Jäger in der Nähe der Korvette → andocken und an Bord gehen; in der Korvette → Jäger starten.
    /// </summary>
    [DefaultExecutionOrder(50)]
    public class PlayerFleet : MonoBehaviour
    {
        public ShipController carrier;
        public ShipController fighter;
        public ShipCamera shipCamera;
        public DebugHud hud;
        public Transform carrierCockpit, fighterCockpit;
        public Vector3 carrierChase = new Vector3(0f, 13f, -64f);
        public Vector3 fighterChase = new Vector3(0f, 7.5f, -42f);
        [Tooltip("Liegeplatz des Jägers auf der Korvette (lokal).")]
        public Vector3 dockLocal = new Vector3(0f, 9f, -8f);
        [Tooltip("Startplatz des Jägers neben der Korvette (lokal).")]
        public Vector3 startLocal = new Vector3(42f, 0f, 6f);
        public float dockRange = 150f;   // so nah muss der Jäger am Andockplatz sein
        public float dockMaxRelSpeed = 60f;
        public bool startInFighter = true;

        public ShipController Active { get; private set; }
        public bool FighterDocked { get; private set; }
        public bool Docking { get; private set; }
        /// <summary>Abstand Jäger – Andockplatz auf der Korvette.</summary>
        public float DockDistance => fighter != null && carrier != null ? Vector3.Distance(fighter.transform.position, carrier.transform.TransformPoint(dockLocal)) : 0f;
        public static PlayerFleet Instance { get; private set; }
        /// <summary>Restzeit bis zum Ersatzschiff nach einer Zerstörung (0 = nichts los).</summary>
        public float RespawnIn => Mathf.Max(0f, _respawnAt - _clock);
        public string DeathText { get; private set; }
        private float _clock, _respawnAt;
        private ShipHealth _dead;

        private void Awake()
        {
            Instance = this;
            if (GetComponent<TravelCutscene>() == null) gameObject.AddComponent<TravelCutscene>();
            if (GetComponent<TouchControls>() == null) gameObject.AddComponent<TouchControls>();
            if (GetComponent<PlanetLanding>() == null) gameObject.AddComponent<PlanetLanding>();
        }

        private void OnEnable()
        {
            Instance = this;
            foreach (ShipController s in new[] { carrier, fighter })
            {
                var h = s != null ? s.GetComponent<ShipHealth>() : null;
                if (h != null) h.Died += OnShipDied;
            }
        }

        private void OnDisable()
        {
            foreach (ShipController s in new[] { carrier, fighter })
            {
                var h = s != null ? s.GetComponent<ShipHealth>() : null;
                if (h != null) h.Died -= OnShipDied;
            }
        }

        /// <summary>Schiff zerstört: Wrack ausblenden, nach 4 s Ersatz an der Korvette.</summary>
        private void OnShipDied(ShipHealth h)
        {
            ShipController s = h.GetComponent<ShipController>();
            s.ResetMotion();
            s.controlsEnabled = false;
            s.ClearInputs();
            _dead = h;
            _respawnAt = _clock + 4f;
            if (s == fighter)
            {
                DeathText = "Jäger zerstört – Ersatzjäger wird auf der Korvette bereitgestellt";
                foreach (Renderer r in fighter.GetComponentsInChildren<Renderer>()) r.enabled = false;
            }
            else DeathText = "Korvette schwer getroffen – Notreparatur läuft";
        }

        private void Respawn()
        {
            ShipHealth h = _dead;
            _dead = null;
            DeathText = null;
            h.Repair();
            if (h.GetComponent<ShipController>() == fighter)
            {
                foreach (Renderer r in fighter.GetComponentsInChildren<Renderer>(true)) r.enabled = true;
                Dock();
                if (Active == fighter) TakeControl(carrier);
                carrier.ShowMessage("Ersatzjäger angedockt – N zum Starten");
            }
            else
            {
                var crew = carrier.GetComponent<ShipCrew>();
                if (Active != carrier || crew == null || crew.Seated) Active.controlsEnabled = true;
                carrier.ShowMessage("Korvette notdürftig repariert");
            }
        }

        private void Start()
        {
            if (carrier == null || fighter == null) return;
            if (startInFighter)
            {
                // Neben die Korvette (die GameBootstrap schon Richtung Mars gedreht hat)
                fighter.transform.SetPositionAndRotation(carrier.transform.TransformPoint(startLocal), carrier.transform.rotation);
                fighter.ResetMotion();
                TakeControl(fighter);
            }
            else
            {
                Dock();
                TakeControl(carrier);
            }
        }

        private void Update()
        {
            _clock += Time.deltaTime;
            if (_dead != null)
            {
                if (_clock >= _respawnAt) Respawn();
                return;
            }
            Keyboard kb = Keyboard.current;
            if (kb == null || Active == null || GameUI.Blocking || !(kb.nKey.wasPressedThisFrame || Pad.Switch)) return;
            if (Docking || !Active.controlsEnabled || PlanetLanding.Busy) return; // beim Andocken, im Menü, beim Herumlaufen, freie Kamera
            Switch();
        }

        /// <summary>Wechsel zwischen Jäger und Korvette (mit Prüfungen und Meldung).</summary>
        public bool Switch()
        {
            if (Active.Cruise != ShipController.CruiseState.Off)
            {
                Active.ShowMessage("Erst den Reiseantrieb beenden (J)");
                return false;
            }
            if (Active == fighter)
            {
                float d = DockDistance;
                if (d > dockRange)
                {
                    fighter.ShowMessage(d >= 1000f ? $"Korvette zu weit weg: {d / 1000f:F1} km · näher als {dockRange:F0} m ranfliegen"
                                                   : $"Korvette zu weit weg: {d:F0} m · näher als {dockRange:F0} m ranfliegen");
                    return false;
                }
                float rel = (fighter.Velocity - carrier.Velocity).magnitude;
                if (rel > dockMaxRelSpeed)
                {
                    fighter.ShowMessage($"Zu schnell zum Andocken: {rel:F0} m/s · unter {dockMaxRelSpeed:F0} m/s abbremsen (X)");
                    return false;
                }
                if (!Application.isPlaying) { Dock(); TakeControl(carrier); return true; } // Editor-Tests: sofort
                StartCoroutine(DockSequence());
                return true;
            }
            Launch();
            fighter.ShowMessage("Jäger gestartet");
            return true;
        }

        /// <summary>
        /// Andocken mit Anflug: Traktorstrahl fasst den Jäger, zieht ihn über den Andockplatz,
        /// richtet ihn aus, senkt ihn ab, Klammern schließen – erst dann wechselt man auf die Korvette.
        /// </summary>
        private System.Collections.IEnumerator DockSequence()
        {
            Docking = true;
            fighter.controlsEnabled = false;
            fighter.ClearInputs();
            fighter.enabled = false;
            var weapons = fighter.GetComponent<ShipWeapons>();
            if (weapons != null) weapons.CloseMenu();
            fighter.ShowMessage("Traktorstrahl erfasst den Jäger");
            GameAudio.Play2D(Sfx.Shield, 0.5f);

            // Bewegung im Raum der Korvette, damit sie weiterfliegen darf
            fighter.transform.SetParent(carrier.transform, true);
            Vector3 p0 = fighter.transform.localPosition;
            Quaternion r0 = fighter.transform.localRotation;
            Vector3 hover = dockLocal + Vector3.up * 7f;
            Color beam = new Color(0.55f, 0.8f, 1f) * 3f;

            float approach = Mathf.Clamp(Vector3.Distance(p0, hover) / 45f, 1.2f, 3.5f);
            float beamTimer = 0f;
            for (float t = 0f; t < approach; t += Time.deltaTime)
            {
                float k = Mathf.SmoothStep(0f, 1f, t / approach);
                fighter.transform.localPosition = Vector3.Lerp(p0, hover, k);
                fighter.transform.localRotation = Quaternion.Slerp(r0, Quaternion.identity, Mathf.SmoothStep(0f, 1f, Mathf.Clamp01(t / approach * 1.3f)));
                beamTimer -= Time.deltaTime;
                if (beamTimer <= 0f)
                {
                    beamTimer = 0.04f;
                    FxBeam.Spawn(carrier.transform.TransformPoint(dockLocal), fighter.transform.position, beam, 0.6f, 0.07f);
                }
                yield return null;
            }
            fighter.ShowMessage("Absenken …");
            const float lower = 1.1f;
            for (float t = 0f; t < lower; t += Time.deltaTime)
            {
                float k = Mathf.SmoothStep(0f, 1f, t / lower);
                fighter.transform.localPosition = Vector3.Lerp(hover, dockLocal, k);
                fighter.transform.localRotation = Quaternion.identity;
                yield return null;
            }
            // Klammern schließen
            Dock();
            Vector3 at = carrier.transform.TransformPoint(dockLocal);
            FxFlash.Spawn(at, new Color(0.6f, 0.85f, 1f) * 4f, 1f, 6f, 0.35f, null, 25f);
            CameraShake.Add(at, 0.35f, 200f);
            fighter.ShowMessage("Verbunden");
            yield return new WaitForSeconds(0.6f);
            TakeControl(carrier);
            carrier.ShowMessage("Angedockt · du bist auf der Korvette");
            Docking = false;
        }

        public void Dock()
        {
            fighter.ResetMotion();
            fighter.controlsEnabled = false;
            fighter.ClearInputs();
            fighter.enabled = false;
            fighter.transform.SetParent(carrier.transform, false);
            fighter.transform.localPosition = dockLocal;
            fighter.transform.localRotation = Quaternion.identity;
            if (!FighterDocked) GameAudio.Play2D(Sfx.Dock, 0.7f);
            FighterDocked = true;
        }

        public void Launch()
        {
            fighter.transform.SetParent(null, true);
            fighter.enabled = true;
            fighter.ResetMotion();
            // nach oben wegschweben, mit dem Tempo der Korvette
            fighter.SetVelocity(carrier.Velocity + carrier.transform.up * 12f);
            if (FighterDocked) GameAudio.Play2D(Sfx.Launch, 0.7f);
            FighterDocked = false;
            var ap = carrier.GetComponent<ShipAutopilot>();
            if (ap == null || !ap.Active) carrier.throttle = 0f; // Korvette bleibt stehen
            TakeControl(fighter);
        }

        public void TakeControl(ShipController ship)
        {
            ShipController other = ship == fighter ? carrier : fighter;
            other.holdSpeed = true; // verlassenes Schiff hält Tempo bzw. parkt
            other.controlsEnabled = false;
            other.ClearInputs();
            var otherWeapons = other.GetComponent<ShipWeapons>();
            if (otherWeapons != null) otherWeapons.CloseMenu();
            ship.controlsEnabled = true;
            Active = ship;

            var crew = carrier.GetComponent<ShipCrew>();
            if (crew != null) crew.enabled = ship == carrier;
            if (shipCamera != null)
                shipCamera.SetShip(ship, ship == fighter ? fighterCockpit : carrierCockpit, ship == fighter ? fighterChase : carrierChase);
            if (hud != null)
            {
                hud.ship = ship;
                hud.focus = ship.transform;
                hud.crew = ship == carrier ? crew : null;
                hud.autopilot = ship.GetComponent<ShipAutopilot>();
            }
        }
    }
}
