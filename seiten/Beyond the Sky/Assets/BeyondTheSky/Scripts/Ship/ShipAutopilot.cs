using System.Collections.Generic;
using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>
    /// Autopilot: dreht zum gewählten Planeten, startet den Reiseantrieb und bremst rechtzeitig ab.
    /// Ohne Ziel hält er Kurs und Tempo. Läuft vor der Flugsteuerung und setzt deren Eingaben.
    /// </summary>
    [DefaultExecutionOrder(-200)]
    public class ShipAutopilot : MonoBehaviour
    {
        public ShipController ship;
        [Tooltip("Ziel erreicht, wenn die Höhe über dem Planeten kleiner ist als Radius × dieser Wert + 2.000 km.")]
        public float arrivalRadiusFactor = 0.6f;
        public float turnGain = 2.2f;
        public float alignAngle = 4f;

        public bool Active { get; private set; }
        public PlanetData Target { get; private set; }
        public string Status { get; private set; } = "aus";

        private float _retryCruiseAt;
        private float _clock; // eigene Uhr (läuft auch in Editor-Tests)

        // Nah heran (Planet füllt das Bild, Landen sofort möglich): 40 km plus 2 % des Radius
        public double ArrivalAltitude(PlanetData p) => p.radius * 0.02 + 40_000.0;

        public void Engage()
        {
            if (PlanetLanding.Busy) return;
            Active = true;
            Status = Target != null ? $"fliegt zu {Target.name}" : "hält Kurs";
        }

        public void Disengage()
        {
            if (!Active) return;
            Active = false;
            Status = "aus";
            if (ship != null) ship.ClearInputs();
        }

        public void SetTarget(PlanetData p)
        {
            Target = p;
            if (Active) Engage();
        }

        /// <summary>Nächstes Ziel: Planeten der Entfernung nach durchgehen.</summary>
        public void CycleTarget()
        {
            PlanetSystem ps = PlanetSystem.Instance;
            if (ps == null || ship == null) return;
            DVec3 w = FloatingOrigin.ToWorld(ship.transform.position);
            var list = new List<PlanetData>(ps.Planets);
            list.Sort((a, b) => a.DistanceToSurface(w).CompareTo(b.DistanceToSurface(w)));
            if (list.Count == 0) return;
            int i = Target != null ? list.IndexOf(Target) : -1;
            SetTarget(list[(i + 1) % list.Count]);
        }

        /// <summary>Restflugzeit bis zum Ziel bei Reisetempo (Sekunden).</summary>
        public double EtaSeconds()
        {
            if (Target == null || ship == null) return 0;
            double d = Target.DistanceToSurface(FloatingOrigin.ToWorld(ship.transform.position)) - ArrivalAltitude(Target);
            return System.Math.Max(d, 0) / UniverseConfig.CruiseSpeed;
        }

        private void Update()
        {
            if (ship == null) return;
            if (!Active)
            {
                // Niemand am Steuer und kein Autopilot: nichts drücken
                if (!ship.controlsEnabled) ship.ClearInputs();
                return;
            }
            Step(Time.deltaTime);
        }

        public void Step(float dt)
        {
            _clock += dt;
            if (Target == null)
            {
                // "Kurs halten": nicht lenken, das Schiff gleitet weiter
                ship.turnInput = Vector3.zero;
                ship.moveInput = Vector3.zero;
                return;
            }

            DVec3 w = FloatingOrigin.ToWorld(ship.transform.position);
            double surface = Target.DistanceToSurface(w);
            double arrival = ArrivalAltitude(Target);
            if (surface <= arrival)
            {
                ship.DropCruise($"Ziel erreicht: {Target.name}");
                ship.throttle = 0f;
                ship.turnInput = Vector3.zero;
                Status = $"angekommen bei {Target.name}";
                Active = false;
                return;
            }

            ship.holdSpeed = true; // der Autopilot regelt das Tempo

            // Zum Ziel drehen, Rollen zur Waagerechten
            Vector3 dir = (Target.position - w).Normalized.ToVector3();
            Vector3 local = Quaternion.Inverse(ship.transform.rotation) * dir;
            float angle = Vector3.Angle(Vector3.forward, local);
            Vector3 turn = new Vector3(-local.y, local.x, 0f);
            if (local.z < 0f) turn = new Vector3(turn.x, Mathf.Sign(local.x == 0f ? 1f : local.x), 0f); // Ziel hinten: erst wenden
            Vector3 upLocal = Quaternion.Inverse(ship.transform.rotation) * Vector3.up;
            turn.z = Mathf.Clamp(-upLocal.x * 0.8f, -0.5f, 0.5f);
            ship.turnInput = Vector3.ClampMagnitude(turn * turnGain, 1f);
            ship.moveInput = Vector3.zero;

            // Tempo: rechtzeitig vor der Ankunftshöhe abbremsen (ca. 5 s vorher)
            float wanted = (float)((surface - arrival) / 5.0);
            float throttle = Mathf.Clamp(wanted / (float)UniverseConfig.CruiseSpeed, 0.02f, 1f);

            if (angle < alignAngle)
            {
                ship.throttle = throttle;
                if (ship.Cruise == ShipController.CruiseState.Off && _clock >= _retryCruiseAt)
                {
                    ship.EngageCruise();
                    _retryCruiseAt = _clock + 3f;
                }
                Status = ship.Cruise == ShipController.CruiseState.Active ? $"Reiseflug zu {Target.name}" : $"startet Reiseantrieb ({Target.name})";
            }
            else
            {
                // Grob ausgerichtet bleibt der Reiseflug an, sonst langsam drehen
                if (ship.Cruise == ShipController.CruiseState.Off) ship.throttle = Mathf.Min(ship.throttle, 0.3f);
                else if (angle > 30f) ship.throttle = Mathf.Min(throttle, 0.1f);
                Status = $"dreht zu {Target.name} ({angle:F0}°)";
            }
        }
    }
}
