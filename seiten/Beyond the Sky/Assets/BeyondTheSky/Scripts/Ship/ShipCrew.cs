using UnityEngine;
using UnityEngine.InputSystem;

namespace BeyondTheSky
{
    /// <summary>
    /// Wechsel zwischen Pilotensitz und Herumlaufen.
    /// Am Steuer:  F = aufstehen (Autopilot übernimmt) · T = Ziel wählen · P = Autopilot an/aus
    /// Im Schiff:  F am Pilotensitz = hinsetzen · F an der Leiter = in den Jäger steigen
    /// </summary>
    public class ShipCrew : MonoBehaviour
    {
        public ShipController ship;
        public ShipAutopilot autopilot;
        public ShipCamera shipCamera;
        public InteriorPlayer player;
        public SpaceEnvironment environment;
        [Tooltip("Pilotensitz und Aufsteh-Punkt in Schiffs-Koordinaten (aus dem Blender-Modell).")]
        public Vector3 seatLocal = new Vector3(0f, 2.5f, 11.45f);
        public Vector3 standLocal = new Vector3(0f, 2.05f, 10.45f);
        public float interactDistance = 2.4f;
        [Tooltip("Fußpunkt an der Leiter zur Jäger-Luke (aus dem Blender-Modell).")]
        public Vector3 hatchLocal = new Vector3(3.55f, -1.6f, -3.5f);

        public bool Seated { get; private set; } = true;
        public bool CanSit { get; private set; }
        public bool NearHatch { get; private set; }

        private void Start()
        {
            if (player != null) player.SetActive(false);
        }

        private void Update()
        {
            Keyboard kb = Keyboard.current;
            if (kb == null || ship == null || GameUI.Blocking) return;
            bool freeCam = shipCamera != null && shipCamera.mode == ShipCamera.Mode.Free;
            if (PlanetLanding.OnSurface)
            {
                // Auf einem Planeten steuert PlanetLanding die Taste F (Sitz = Start, Luke = nach draußen)
                CanSit = !Seated && player != null && player.isActiveAndEnabled && LookingAtSeat();
                NearHatch = !Seated && !CanSit && player != null && player.isActiveAndEnabled && AtHatch();
                return;
            }

            if (Seated)
            {
                if (freeCam) return;
                if ((kb.tKey.wasPressedThisFrame || Pad.Target) && autopilot != null)
                {
                    autopilot.CycleTarget();
                    if (autopilot.Target != null) ship.ShowMessage($"Ziel: {autopilot.Target.name} ({autopilot.Target.TypeName})");
                }
                if ((kb.pKey.wasPressedThisFrame || Pad.Autopilot) && autopilot != null)
                {
                    if (autopilot.Active) { autopilot.Disengage(); ship.ShowMessage("Autopilot aus"); }
                    else { autopilot.Engage(); ship.ShowMessage("Autopilot: " + autopilot.Status); }
                }
                if (kb.fKey.wasPressedThisFrame || Pad.StandUp) StandUp();
            }
            else
            {
                CanSit = LookingAtSeat();
                NearHatch = !CanSit && AtHatch();
                if (kb.fKey.wasPressedThisFrame || Pad.Interact)
                {
                    if (CanSit) SitDown();
                    else if (NearHatch) BoardFighter();
                }
            }
        }

        public bool LookingAtSeat()
        {
            if (player == null) return false;
            Vector3 eye = player.EyeLocalPosition;
            Vector3 toSeat = seatLocal - eye;
            float d = toSeat.magnitude;
            if (d > interactDistance) return false;
            if (d < 1.4f) return true; // direkt daneben: egal wohin man schaut
            Vector3 look = player.EyeLocalRotation * Vector3.forward;
            return Vector3.Dot(look, toSeat.normalized) > 0.25f;
        }

        public bool AtHatch()
        {
            if (player == null) return false;
            Vector3 d = player.FeetLocalPosition - hatchLocal;
            return Mathf.Abs(d.y) < 0.8f && new Vector2(d.x, d.z).magnitude < 1.3f;
        }

        /// <summary>Die Leiter hoch in den angedockten Jäger: man sitzt drin und fliegt los.</summary>
        public bool BoardFighter()
        {
            PlayerFleet fleet = PlayerFleet.Instance != null ? PlayerFleet.Instance : FindAnyObjectByType<PlayerFleet>();
            if (fleet == null || !fleet.FighterDocked) { ship.ShowMessage("Der Jäger ist nicht angedockt"); return false; }
            if (ship.Cruise != ShipController.CruiseState.Off) { ship.ShowMessage("Im Reiseflug kann der Jäger nicht starten"); return false; }
            Seated = true; // zurück in der Korvette sitzt man wieder am Steuer
            CanSit = NearHatch = false;
            player.SetActive(false);
            if (environment != null) environment.showDust = true;
            fleet.Launch();
            fleet.Active.ShowMessage("Im Jäger · N = zurück zur Korvette");
            return true;
        }

        public void StandUp()
        {
            if (!Seated || player == null) return;
            Seated = false;
            ship.controlsEnabled = false;
            ship.ClearInputs();
            if (autopilot != null) autopilot.Engage();
            player.Spawn(standLocal, 180f); // mit Blick nach hinten, Richtung Rampe
            player.SetActive(true);
            if (shipCamera != null) shipCamera.SetWalking(player);
            if (environment != null) environment.showDust = false;
            ship.ShowMessage(autopilot != null ? "Autopilot übernimmt: " + autopilot.Status : "Aufgestanden");
        }

        public void SitDown()
        {
            if (Seated) return;
            Seated = true;
            player.SetActive(false);
            ship.controlsEnabled = true;
            if (autopilot != null && autopilot.Active && autopilot.Target == null) autopilot.Disengage(); // nur "Kurs halten" endet
            if (shipCamera != null) shipCamera.SetSeated();
            if (environment != null) environment.showDust = true;
            ship.ShowMessage(autopilot != null && autopilot.Active ? "Autopilot fliegt weiter (P = aus)" : "Du hast das Steuer");
        }
    }
}
