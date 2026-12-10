using UnityEngine;
using UnityEngine.InputSystem;

namespace BeyondTheSky
{
    /// <summary>
    /// Kamera am Schiff: Verfolgerkamera (weich nachziehend) oder Cockpit.
    /// C: Ansicht wechseln · F1: freie Kamera zum Erkunden (Schiff wartet)
    /// Läuft nach dem Schiff und vor Floating Origin / Planeten-System.
    /// </summary>
    [DefaultExecutionOrder(900)]
    public class ShipCamera : MonoBehaviour
    {
        public enum Mode { Chase, Cockpit, Free, Walk }

        public ShipController ship;
        public Transform cockpit;
        public FreeFlyCamera freeFly;
        public Mode mode = Mode.Chase;
        public InteriorPlayer walker;
        private Mode _seatedMode = Mode.Chase;

        public Vector3 chaseOffset = new Vector3(0f, 13f, -64f);
        public float chasePitch = 7f;
        public float rotationLag = 5f;
        public float baseFov = 60f;

        private Camera _cam;
        private Quaternion _smoothRot;
        private bool _initialized;
        private float _fov;

        private void Start()
        {
            _cam = GetComponent<Camera>();
            Snap();
            ApplyMode();
        }

        /// <summary>Kamera sofort hinter das Schiff setzen (ohne Nachziehen).</summary>
        public void Snap()
        {
            if (ship == null) return;
            _smoothRot = ship.transform.rotation;
            _initialized = true;
            _fov = baseFov;
            Place(0f);
        }

        private void LateUpdate()
        {
            if (ship == null) return;
            Keyboard kb = Keyboard.current;
            if (kb != null && mode != Mode.Walk && !GameUI.Blocking)
            {
                if ((kb.cKey.wasPressedThisFrame || Pad.Camera) && mode != Mode.Free)
                {
                    mode = mode == Mode.Chase ? Mode.Cockpit : Mode.Chase;
                    ApplyMode();
                }
                if (kb.f1Key.wasPressedThisFrame)
                {
                    mode = mode == Mode.Free ? Mode.Chase : Mode.Free;
                    ApplyMode();
                    if (mode != Mode.Free) Snap();
                }
            }
            if (!_initialized) Snap();
            if (_cinematic) { Orbit(Time.deltaTime); return; }
            Place(Time.deltaTime);
        }

        private bool _cinematic;
        private Mode _beforeCinematic;
        private float _orbitAngle;

        /// <summary>Reise-Zwischensequenz: Kamera kreist langsam um das Schiff.</summary>
        public void SetCinematic(bool on)
        {
            if (on == _cinematic || mode == Mode.Walk || mode == Mode.Free) return;
            _cinematic = on;
            if (on)
            {
                _beforeCinematic = mode;
                _orbitAngle = 150f;
                if (mode == Mode.Cockpit) { mode = Mode.Chase; ApplyMode(); }
            }
            else
            {
                mode = _beforeCinematic;
                ApplyMode();
                Snap();
            }
        }

        private void Orbit(float dt)
        {
            _orbitAngle += dt * 9f;
            float dist = chaseOffset.magnitude * 1.5f;
            float elev = 14f + Mathf.Sin(_orbitAngle * 0.05f) * 9f;
            Transform s = ship.transform;
            Vector3 offset = s.rotation * (Quaternion.Euler(elev, _orbitAngle, 0f) * (Vector3.back * dist));
            transform.position = s.position + offset;
            transform.rotation = Quaternion.LookRotation(s.position + s.forward * dist * 0.15f - transform.position, s.up);
            if (_cam != null) _cam.fieldOfView = Mathf.Lerp(_cam.fieldOfView, 48f, 1f - Mathf.Exp(-2f * dt));
        }

        /// <summary>Anderes Schiff steuern (Jäger ↔ Korvette).</summary>
        public void SetShip(ShipController newShip, Transform newCockpit, Vector3 newChaseOffset)
        {
            ship = newShip;
            cockpit = newCockpit;
            chaseOffset = newChaseOffset;
            walker = null;
            if (mode == Mode.Walk) mode = _seatedMode;
            ApplyMode();
            Snap();
        }

        /// <summary>Kamera in den Kopf der Spielfigur im Schiff.</summary>
        public void SetWalking(InteriorPlayer player)
        {
            if (mode == Mode.Chase || mode == Mode.Cockpit) _seatedMode = mode;
            walker = player;
            mode = Mode.Walk;
            ApplyMode();
        }

        /// <summary>Zurück auf den Pilotensitz (Ansicht wie vor dem Aufstehen).</summary>
        public void SetSeated()
        {
            mode = _seatedMode;
            ApplyMode();
            Snap();
        }

        private void ApplyMode()
        {
            bool free = mode == Mode.Free;
            if (freeFly != null) freeFly.enabled = free;
            if (mode != Mode.Walk) ship.controlsEnabled = !free;
            if (free) ship.ResetMotion();

            // Wer "Spieler-Position" ist, bestimmt Floating Origin und das Nachladen der Welt
            Transform focus = free ? transform : ship.transform;
            if (FloatingOrigin.Instance != null) FloatingOrigin.Instance.focus = focus;
            if (PlanetSystem.Instance != null) PlanetSystem.Instance.SetFocus(focus);
            var streamer = FindAnyObjectByType<UniverseStreamer>();
            if (streamer != null) streamer.SetFocus(focus);

            // Im Cockpit soll das Schiff nicht vor der Nase verschwinden
            if (_cam != null) _cam.nearClipPlane = mode == Mode.Walk ? 0.05f : mode == Mode.Cockpit ? 0.1f : 0.5f;
        }

        private void Place(float dt)
        {
            if (mode == Mode.Free) return;
            Transform s = ship.transform;

            // Sichtfeld weitet sich mit dem Tempo
            float speed01 = Mathf.Clamp01(ship.Speed / ship.boostSpeed);
            float cruise01 = Mathf.Clamp01(ship.Speed / (float)UniverseConfig.CruiseSpeed);
            float targetFov = baseFov + speed01 * 6f + cruise01 * 12f + (ship.Boosting ? 4f : 0f);
            _fov = dt > 0f ? Mathf.Lerp(_fov, targetFov, 1f - Mathf.Exp(-2.5f * dt)) : targetFov;
            if (_cam != null) _cam.fieldOfView = _fov;

            // Leichtes Wackeln bei Aufprall und im Boost
            float shake = Mathf.Clamp01(ship.LastImpact / 60f) * Mathf.Exp(-(Time.time - ship.LastImpactTime) * 3f)
                          + (ship.Boosting ? 0.04f : 0f) + (ship.Cruise == ShipController.CruiseState.Spooling ? 0.06f * ship.SpoolProgress : 0f);
            Vector3 jitter = shake > 0.001f
                ? new Vector3(Mathf.PerlinNoise(Time.time * 25f, 0f) - 0.5f, Mathf.PerlinNoise(0f, Time.time * 25f) - 0.5f, 0f) * shake
                : Vector3.zero;

            if (mode == Mode.Walk && walker != null)
            {
                if (_cam != null) _cam.fieldOfView = 70f;
                transform.SetPositionAndRotation(s.TransformPoint(walker.EyeLocalPosition), s.rotation * walker.EyeLocalRotation);
                return;
            }

            if (mode == Mode.Cockpit && cockpit != null)
            {
                transform.SetPositionAndRotation(cockpit.position, s.rotation * Quaternion.Euler(jitter * 2f));
                return;
            }

            _smoothRot = dt > 0f ? Quaternion.Slerp(_smoothRot, s.rotation, 1f - Mathf.Exp(-rotationLag * dt)) : s.rotation;
            // Position hängt fest am Schiff (kein Zittern bei hohem Tempo), nur die Drehung zieht nach
            transform.position = s.position + _smoothRot * (chaseOffset + jitter * 3f);
            transform.rotation = _smoothRot * Quaternion.Euler(chasePitch, 0f, 0f);
        }
    }
}
