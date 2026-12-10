using UnityEngine;
using UnityEngine.InputSystem;

namespace BeyondTheSky
{
    /// <summary>
    /// Flugsteuerung der Korvette – eigene Bewegungsrechnung ohne Rigidbody:
    /// passt zum Floating Origin, ist in Tests im Editor laufbar und kollidiert per Sweep.
    ///
    /// Maus: nicken/gieren · W/S: Schubhebel · X: Schub 0 · A/D: seitlich · Leertaste/Strg: hoch/runter
    /// Q/E: rollen · Shift: Boost · V: Flugassistent an/aus · J: Reiseantrieb
    /// </summary>
    [DefaultExecutionOrder(-100)]
    public class ShipController : MonoBehaviour
    {
        public enum CruiseState { Off, Spooling, Active }

        [Header("Normalflug")]
        public float maxSpeed = 220f;
        public float boostSpeed = 420f;
        public float strafeSpeed = 70f;
        public float forwardAccel = 45f;
        public float boostAccel = 110f;
        public float strafeAccel = 30f;

        [Header("Drehen (Grad pro Sekunde)")]
        public float pitchRate = 48f;
        public float yawRate = 38f;
        public float rollRate = 110f;
        public float angularResponse = 4f; // alt, nicht mehr benutzt
        [Tooltip("Sekunden, bis eine Drehung voll angelaufen ist – genauso lange braucht sie zum Abfangen (Trägheit).")]
        public float angularSpinUp = 0.9f;
        public float mouseSensitivity = 0.0035f;

        [Header("Trägheit und Drift")]
        [Tooltip("Wie stark die Steuerdüsen seitliches Rutschen abfangen (m/s²). Klein = langes Driften.")]
        public float driftAccel = 60f;
        [Tooltip("Größte Schräglage des Modells in Kurven (Grad).")]
        public float maxBank = 4f;
        [Tooltip("Das sichtbare Modell, das sich in die Kurve legt.")]
        public Transform bankModel;

        [Header("Reiseantrieb")]
        public float cruiseSpoolTime = 3f;
        [Tooltip("Mindest-Beschleunigung im Reiseflug (m/s²).")]
        public float cruiseAccel = 400f;
        [Tooltip("Wie stark das Schiff im Reiseflug langsamer dreht.")]
        public float cruiseTurnFactor = 0.35f;
        [Tooltip("Mindesttempo, auf das der Reiseantrieb vor Hindernissen und Planeten abbremst.")]
        public float cruiseMinSpeed = 600f;

        [Header("Kollision")]
        public float hullRadius = 5.5f;
        public float hullHalfLength = 20f;
        public float restitution = 0.3f;
        public LayerMask obstacleMask = 1; // Default-Ebene: Asteroiden
        /// <summary>Ebene der Schiffs-Trefferformen (Spieler, Gegner).</summary>
        public const int ShipLayer = 10;
        /// <summary>Aufprall mit dieser Geschwindigkeit (m/s) quer zur Fläche.</summary>
        public event System.Action<float> Impacted;
        private static readonly RaycastHit[] _castHits = new RaycastHit[16];

        [Header("Zustand")]
        public bool controlsEnabled = true;
        public bool flightAssist = true;
        [Tooltip("An: Schub = gewünschtes Tempo (Autopilot, Gegner, geparkt). Aus: Schub beschleunigt nur, ohne Gas gleitet das Schiff weiter.")]
        public bool holdSpeed = true;
        [Range(-0.6f, 1f)] public float throttle;

        public Vector3 Velocity { get; private set; }
        public float Speed => Velocity.magnitude;
        public CruiseState Cruise { get; private set; }
        public float SpoolProgress => Cruise == CruiseState.Spooling ? Mathf.Clamp01(_spool / cruiseSpoolTime) : Cruise == CruiseState.Active ? 1f : 0f;
        public bool Boosting { get; private set; }
        /// <summary>0 … 1 normal, bis 2 im Reiseflug – für Triebwerks-Effekte.</summary>
        public float EngineLevel { get; private set; }
        public Vector2 Stick => _stick;
        public string Message => Time.time < _messageUntil ? _message : null;
        public float LastImpact { get; private set; }
        public float LastImpactTime { get; private set; } = -100f;
        /// <summary>Was den Reiseantrieb gerade bremst (für die Anzeige).</summary>
        public string CruiseLimit { get; private set; }

        // Eingaben (von Tastatur/Maus oder von außen, z. B. Autopilot oder Tests)
        public Vector3 moveInput;   // x seitlich, y hoch/runter, z Schub direkt (nur ohne Flugassistent)
        public Vector3 turnInput;   // x nicken, y gieren, z rollen (-1 … 1)
        public bool boostInput;
        public bool brakeInput;
        /// <summary>Aktuelle Schräglage des Modells (Grad, negativ = nach rechts geneigt).</summary>
        public float Bank => _bank;

        private Vector2 _stick;
        private float _bank, _bankVel;
        private ShipAutopilot _autopilot;
        private bool _autopilotSearched;
        private Vector3 _angularVelocity; // lokal, Grad/s
        private float _spool;
        private string _message;
        private float _messageUntil;

        private void Update()
        {
            if (controlsEnabled && !GameUI.Blocking) ReadInput(Time.deltaTime);
            Simulate(Time.deltaTime);
        }

        // ---------- Eingabe ----------

        private void ReadInput(float dt)
        {
            Keyboard kb = Keyboard.current;
            Mouse mouse = Mouse.current;
            if (kb == null) return;

            if (mouse != null)
            {
                if (mouse.leftButton.wasPressedThisFrame) Cursor.lockState = CursorLockMode.Locked;
                if (kb.escapeKey.wasPressedThisFrame) Cursor.lockState = CursorLockMode.None;
            }
            if (!_autopilotSearched) { _autopilot = GetComponent<ShipAutopilot>(); _autopilotSearched = true; }
            if (_autopilot != null && _autopilot.Active)
            {
                _stick = Vector2.zero; // der Autopilot hat das Steuer
                brakeInput = false;
                return;
            }
            if (mouse != null)
            {
                // Virtueller Steuerknüppel: Mausbewegung lenkt aus, federt langsam zurück
                if (Cursor.lockState == CursorLockMode.Locked)
                    _stick += mouse.delta.ReadValue() * mouseSensitivity * GameSettings.Mouse;
                _stick = Vector2.ClampMagnitude(_stick, 1f);
                _stick = Vector2.Lerp(_stick, Vector2.zero, 1f - Mathf.Exp(-1.6f * dt));
            }
            Vector2 s = _stick.magnitude < 0.04f ? Vector2.zero : _stick;
            Vector2 pad = Pad.LeftStick; // Controller lenkt direkt
            if (pad != Vector2.zero) s = Vector2.ClampMagnitude(s + pad, 1f);

            float roll = Mathf.Clamp((kb.qKey.isPressed ? 1f : 0f) - (kb.eKey.isPressed ? 1f : 0f) + Pad.Roll, -1f, 1f);
            turnInput = new Vector3(-s.y, s.x, roll);

            float side = (kb.dKey.isPressed ? 1f : 0f) - (kb.aKey.isPressed ? 1f : 0f);
            float vert = (kb.spaceKey.isPressed ? 1f : 0f) - (kb.leftCtrlKey.isPressed ? 1f : 0f);
            float push = (kb.wKey.isPressed ? 1f : 0f) - (kb.sKey.isPressed ? 1f : 0f);
            Vector2 rs = Pad.RightStick;
            side = Mathf.Clamp(side + rs.x, -1f, 1f);
            if (Mathf.Abs(rs.y) > 0.5f) push = Mathf.Sign(rs.y);
            moveInput = new Vector3(side, vert, push);

            if (Cruise != CruiseState.Off)
            {
                // Reiseflug: W/S stellen den Schubhebel (Reisetempo)
                throttle = Mathf.Clamp(throttle + push * 0.6f * dt, 0f, 1f);
                if (kb.xKey.wasPressedThisFrame || (Gamepad.current != null && Gamepad.current.buttonEast.wasPressedThisFrame)) throttle = 0f;
                brakeInput = false;
            }
            else
            {
                // Normalflug wie im echten All: Gas beschleunigt, loslassen = weitergleiten, X = mit den Düsen abbremsen
                holdSpeed = false;
                throttle = push > 0f ? 1f : push < 0f ? -0.6f : 0f;
                brakeInput = kb.xKey.isPressed || Pad.Brake;
            }
            boostInput = kb.leftShiftKey.isPressed || Pad.Boost;

            if (kb.vKey.wasPressedThisFrame || Pad.Assist)
            {
                flightAssist = !flightAssist;
                ShowMessage(flightAssist ? "Flugassistent an – Düsen fangen das Driften ab" : "Flugassistent aus – reine Trägheit, nichts wird abgefangen");
            }
            if ((kb.jKey.wasPressedThisFrame || Pad.Cruise) && !PlanetLanding.Busy) ToggleCruise();
        }

        public void ToggleCruise()
        {
            if (Cruise == CruiseState.Off) EngageCruise();
            else DropCruise("Reiseantrieb aus");
        }

        public void EngageCruise()
        {
            if (Cruise != CruiseState.Off) return;
            if (ObstacleAhead(1500f, out _))
            {
                ShowMessage("Reiseantrieb gesperrt: Hindernis zu nah");
                return;
            }
            Cruise = CruiseState.Spooling;
            _spool = 0f;
            if (throttle < 0.25f) throttle = 0.25f;
            ShowMessage("Reiseantrieb lädt …");
        }

        public void DropCruise(string reason)
        {
            if (Cruise == CruiseState.Off) return;
            Cruise = CruiseState.Off;
            // Austritt: Tempo auf Normalflug begrenzen
            Vector3 fwd = transform.forward;
            float along = Vector3.Dot(Velocity, fwd);
            Velocity = fwd * Mathf.Min(along, maxSpeed) + (Velocity - fwd * along) * 0.2f;
            throttle = Mathf.Min(throttle, 1f);
            ShowMessage(reason);
        }

        public void ShowMessage(string text, float seconds = 3f)
        {
            _message = text;
            _messageUntil = Time.time + seconds;
        }

        /// <summary>Steuereingaben loslassen (z. B. wenn der Pilot aufsteht).</summary>
        /// <summary>Tempo direkt setzen (Start aus dem Mutterschiff).</summary>
        public void SetVelocity(Vector3 v) => Velocity = v;

        public void ClearInputs()
        {
            moveInput = Vector3.zero;
            turnInput = Vector3.zero;
            boostInput = false;
            brakeInput = false;
            _stick = Vector2.zero;
        }

        /// <summary>Alles auf Stillstand (Start, Teleport, Tests).</summary>
        public void ResetMotion()
        {
            Velocity = Vector3.zero;
            _angularVelocity = Vector3.zero;
            _stick = Vector2.zero;
            _bank = _bankVel = 0f;
            if (bankModel != null) bankModel.localRotation = Quaternion.identity;
            Cruise = CruiseState.Off;
            throttle = 0f;
        }

        // ---------- Bewegung ----------

        public void Simulate(float dt)
        {
            if (dt <= 0f) return;
            dt = Mathf.Min(dt, 0.1f);
            Quaternion rot = transform.rotation;

            // Drehen mit Trägheit: Die Steuerdüsen können die Drehung nur begrenzt schnell
            // anwerfen und abfangen. Nach dem Loslassen dreht das Schiff noch kurz weiter,
            // und eine Gegenlenkung muss erst den alten Schwung abbauen.
            float turnScale = Cruise == CruiseState.Active ? cruiseTurnFactor : 1f;
            var maxRate = new Vector3(pitchRate, yawRate, rollRate);
            Vector3 targetRate = Vector3.Scale(turnInput, maxRate) * turnScale;
            Vector3 angAccel = maxRate / Mathf.Max(angularSpinUp, 0.05f);
            _angularVelocity = new Vector3(
                Mathf.MoveTowards(_angularVelocity.x, targetRate.x, angAccel.x * dt),
                Mathf.MoveTowards(_angularVelocity.y, targetRate.y, angAccel.y * dt),
                Mathf.MoveTowards(_angularVelocity.z, targetRate.z, angAccel.z * dt));
            rot *= Quaternion.Euler(_angularVelocity * dt);
            transform.rotation = rot;
            Vector3 fwd = rot * Vector3.forward;

            Boosting = false;
            CruiseLimit = null;
            if (Cruise == CruiseState.Active)
            {
                float target = Mathf.Max(throttle, 0.05f) * (float)UniverseConfig.CruiseSpeed;
                target = Mathf.Min(target, SafeCruiseSpeed(Speed));
                float speed = Mathf.Max(Vector3.Dot(Velocity, fwd), 0f);
                float accel = Mathf.Max(cruiseAccel, Mathf.Abs(target - speed) * 0.4f);
                speed = Mathf.MoveTowards(speed, target, accel * dt);
                Velocity = fwd * speed; // im Reiseflug folgt die Bahn der Nase
                EngineLevel = Mathf.Lerp(EngineLevel, 1.2f + speed / (float)UniverseConfig.CruiseSpeed * 0.8f, 1f - Mathf.Exp(-3f * dt));

                if (ObstacleAhead(Mathf.Max(450f, speed * 0.25f), out _))
                    DropCruise("Notabschaltung: Hindernis voraus");
            }
            else
            {
                // Die Bahn bleibt im Raum liegen (Velocity ist eine Welt-Richtung): Dreht die Nase,
                // fliegt das Schiff erst in die alte Richtung weiter.
                Vector3 local = Quaternion.Inverse(rot) * Velocity;
                Boosting = boostInput && throttle > 0.05f;
                float fwdMax = Boosting ? boostSpeed : maxSpeed;
                float fwdAccel = Boosting ? boostAccel : forwardAccel;

                // Seitlich: A/D bzw. Leertaste/Strg schieben mit den Steuerdüsen.
                // Der Flugassistent fängt seitliches Rutschen ab – aber nur so stark, wie die Düsen
                // schieben können (driftAccel). Was er abfängt, lenkt er in Flugrichtung um,
                // so geht in Kurven kaum Tempo verloren (wie eine Zentripetalkraft).
                var lat = new Vector2(local.x, local.y);
                var strafe = new Vector2(moveInput.x, moveInput.y);
                if (flightAssist)
                {
                    Vector2 newLat = new Vector2(
                        Mathf.MoveTowards(lat.x, strafe.x * strafeSpeed, (strafe.x != 0f ? strafeAccel : driftAccel) * dt),
                        Mathf.MoveTowards(lat.y, strafe.y * strafeSpeed, (strafe.y != 0f ? strafeAccel : driftAccel) * dt));
                    float removed = lat.sqrMagnitude - newLat.sqrMagnitude;
                    if (removed > 0f && local.z > 0f && strafe == Vector2.zero)
                        local.z = Mathf.Sqrt(local.z * local.z + removed * 0.92f);
                    lat = newLat;
                }
                else lat += strafe * strafeAccel * dt;
                local.x = lat.x;
                local.y = lat.y;

                if (holdSpeed)
                {
                    // Bordcomputer hält ein Tempo (Autopilot, Gegner, geparktes Schiff)
                    float zAccel = Mathf.Abs(local.z) > fwdMax * 1.05f ? fwdAccel * 4f : fwdAccel;
                    local.z = Mathf.MoveTowards(local.z, throttle * fwdMax, zAccel * dt);
                }
                else
                {
                    // Kein Bremsen im All: Gas beschleunigt nur, solange es gedrückt ist
                    if (throttle > 0f && local.z < fwdMax) local.z = Mathf.Min(local.z + throttle * fwdAccel * dt, fwdMax);
                    else if (throttle < 0f && local.z > -strafeSpeed) local.z += throttle * fwdAccel * dt;
                    // Nach Boost oder Reiseflug zu schnell: der Assistent nimmt sanft Fahrt raus
                    if (flightAssist && !Boosting && local.z > maxSpeed * 1.02f && throttle >= 0f)
                        local.z = Mathf.MoveTowards(local.z, maxSpeed, forwardAccel * 0.6f * dt);
                }
                if (brakeInput) local = Vector3.MoveTowards(local, Vector3.zero, forwardAccel * 0.8f * dt);
                if (!flightAssist) local = Vector3.ClampMagnitude(local, boostSpeed * 1.5f);
                Velocity = rot * local;
                float drive = Mathf.Max(throttle, 0f);
                if (brakeInput) drive = Mathf.Max(drive, 0.35f);
                EngineLevel = Mathf.Lerp(EngineLevel, drive * (Boosting ? 1.3f : 1f), 1f - Mathf.Exp(-5f * dt));

                if (Cruise == CruiseState.Spooling)
                {
                    _spool += dt;
                    EngineLevel = Mathf.Max(EngineLevel, _spool / cruiseSpoolTime);
                    if (_spool >= cruiseSpoolTime)
                    {
                        Cruise = CruiseState.Active;
                        ShowMessage("Reiseantrieb aktiv");
                    }
                }
            }

            UpdateBank(dt);
            Move(Velocity * dt);
            KeepAbovePlanets();
        }

        /// <summary>
        /// Das sichtbare Modell legt sich in Kurven und beim seitlichen Schieben in die Richtung –
        /// gefedert (etwas unterdämpft), damit es nachschwingt und beim Gegenlenken Zeit braucht.
        /// </summary>
        private void UpdateBank(float dt)
        {
            if (bankModel == null) return;
            float yawFrac = _angularVelocity.y / Mathf.Max(yawRate, 1f);
            float desired = Mathf.Clamp(-(yawFrac + moveInput.x * 0.5f) * maxBank, -maxBank, maxBank);
            const float w0 = 3.2f, zeta = 0.6f;
            _bankVel += (w0 * w0 * (desired - _bank) - 2f * zeta * w0 * _bankVel) * dt;
            _bank += _bankVel * dt;
            bankModel.localRotation = Quaternion.Euler(0f, 0f, _bank);
        }

        /// <summary>Höchsttempo im Reiseflug: bremst vor Planeten und Asteroiden rechtzeitig ab.</summary>
        private float SafeCruiseSpeed(float currentSpeed)
        {
            float cap = float.MaxValue;
            PlanetSystem ps = PlanetSystem.Instance;
            if (ps != null)
            {
                DVec3 w = FloatingOrigin.ToWorld(transform.position);
                PlanetData p = ps.Nearest(w, out double surface);
                if (p != null)
                {
                    // Abstand zur Mindesthöhe, in ca. 4 s überbrückt
                    float planetCap = (float)((surface - ps.minAltitude) / 4.0);
                    // Nur bremsen, wenn wir auf den Planeten zufliegen
                    Vector3 toPlanet = (p.position - w).Normalized.ToVector3();
                    if (Vector3.Dot(transform.forward, toPlanet) > 0.2f && planetCap < cap)
                    {
                        cap = planetCap;
                        CruiseLimit = p.name;
                    }
                }
            }
            float look = Mathf.Max(3000f, currentSpeed * 2.5f);
            if (ObstacleAhead(look, out float hitDist))
            {
                float rockCap = hitDist * 0.5f;
                if (rockCap < cap)
                {
                    cap = rockCap;
                    CruiseLimit = "Asteroiden";
                }
            }
            return Mathf.Max(cap, cruiseMinSpeed);
        }

        private bool ObstacleAhead(float distance, out float hitDistance)
        {
            hitDistance = distance;
            if (Physics.SphereCast(transform.position, hullRadius * 4f, transform.forward, out RaycastHit hit, distance,
                    obstacleMask, QueryTriggerInteraction.Ignore))
            {
                hitDistance = hit.distance;
                return true;
            }
            return false;
        }

        /// <summary>Bewegt das Schiff und prallt an Hindernissen ab (Kapsel entlang der Längsachse).</summary>
        private void Move(Vector3 delta)
        {
            float dist = delta.magnitude;
            if (dist < 1e-5f) return;
            Vector3 dir = delta / dist;
            Vector3 axis = transform.forward * hullHalfLength;
            Vector3 p = transform.position;
            bool blocked = Physics.CapsuleCast(p + axis, p - axis, hullRadius, dir, out RaycastHit hit, dist,
                obstacleMask, QueryTriggerInteraction.Ignore);
            // Andere Schiffe (eigene Trefferform und angedockte Schiffe ausgenommen)
            int n = Physics.CapsuleCastNonAlloc(p + axis, p - axis, hullRadius, dir, _castHits, dist,
                1 << ShipLayer, QueryTriggerInteraction.Ignore);
            for (int i = 0; i < n; i++)
            {
                RaycastHit h = _castHits[i];
                if (h.distance <= 0f || h.collider.transform.IsChildOf(transform)) continue;
                if (!blocked || h.distance < hit.distance) { hit = h; blocked = true; }
            }
            if (blocked)
            {
                transform.position = p + dir * Mathf.Max(hit.distance - 0.05f, 0f);
                float vn = Vector3.Dot(Velocity, hit.normal);
                if (vn < 0f)
                {
                    Velocity -= (1f + restitution) * vn * hit.normal;
                    LastImpact = -vn;
                    LastImpactTime = Time.time;
                    Impacted?.Invoke(-vn);
                }
                if (Cruise != CruiseState.Off) DropCruise("Aufprall!");
            }
            else
            {
                transform.position = p + delta;
            }
        }

        private void KeepAbovePlanets()
        {
            PlanetSystem ps = PlanetSystem.Instance;
            if (ps == null) return;
            DVec3 w = FloatingOrigin.ToWorld(transform.position);
            PlanetData p = ps.Nearest(w, out double surface);
            if (p == null || surface >= ps.minAltitude) return;
            DVec3 up = (w - p.position).Normalized;
            transform.position = FloatingOrigin.ToLocal(p.position + up * (p.radius + ps.minAltitude));
            Vector3 n = up.ToVector3();
            float vn = Vector3.Dot(Velocity, n);
            if (vn < 0f) Velocity -= vn * n;
            if (Cruise != CruiseState.Off) DropCruise("Zu nah am Planeten");
        }
    }
}
