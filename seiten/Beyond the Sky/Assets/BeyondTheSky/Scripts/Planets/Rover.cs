using UnityEngine;
using UnityEngine.InputSystem;

namespace BeyondTheSky
{
    /// <summary>
    /// Fahrbarer Rover mit eigener Federung: jedes Rad tastet per Strahl den Boden ab, Feder und Dämpfer
    /// tragen das Fahrzeug, die Räder federn sichtbar ein und aus. Stabilisierung: Stabilisatoren zwischen
    /// linkem und rechtem Rad, Aufrichten in der Luft, R stellt ein umgekipptes Fahrzeug wieder hin.
    /// W/S bzw. Stick fahren, A/D lenken, Leertaste bremsen, Shift mehr Kraft.
    /// </summary>
    [DefaultExecutionOrder(400)]
    public class Rover : MonoBehaviour, IVehicle
    {
        public float mass = 900f;
        public float travel = 0.45f;        // Federweg nach oben
        public float droop = 0.3f;          // so weit hängt das Rad in der Luft durch
        public float restCompression = 0.18f;
        public float maxSpeed = 19f;        // ca. 70 km/h
        public float accel = 4.5f;
        public float maxSteer = 30f;
        public float grip = 1.1f;

        public bool Driving { get; private set; }
        public string Name => "Rover";
        public string Hint => "R:Aufrichten";
        public bool CanExit => true;
        public float SpeedKmh => _rb != null ? _rb.linearVelocity.magnitude * 3.6f : 0f;

        private class Wheel
        {
            public Transform t;
            public Vector3 mount;        // Radmitte in Ruhe (lokal)
            public Quaternion rest;      // Drehung relativ zum Rover
            public bool front, left;
            public float compression, lastCompression, spin, steer;
            public bool grounded;
            public Vector3 point, normal;
        }

        private Rigidbody _rb;
        private Wheel[] _wheels;
        private float _radius = 0.6f, _gravity = 9.81f, _k, _damp;
        private Camera _cam;
        private float _throttle, _steerIn, _brake, _boost;

        // Boost: eckige Flammen aus den drei Vierecken am Heck
        private readonly System.Collections.Generic.List<(Renderer r, Vector2 size, bool core, int i)> _flames = new();
        private float _flameAmt, _rearZ;
        private Vector3 _camPos;
        private float _camYaw, _lookYaw, _lookPitch;
        private bool _camInit;
        private float _upsideDown;
        private const int Layer = 2; // „Ignore Raycast“: die eigenen Strahlen treffen das Fahrzeug nicht

        public static Rover Spawn(Vector3 pos, Quaternion rot, float gravity)
        {
            var prefab = Resources.Load<GameObject>("Rover/rover");
            if (prefab == null) { Debug.LogWarning("[Beyond the Sky] Rover-Modell fehlt (Resources/Rover)"); return null; }
            var root = new GameObject("Rover");
            root.transform.position = pos; // Aufbau ohne Drehung, dann drehen
            var model = Instantiate(prefab, root.transform, false);
            model.name = "Modell";
            var rover = root.AddComponent<Rover>();
            rover._gravity = gravity;
            if (!rover.Setup(model.transform)) { Destroy(root); return null; }
            root.transform.rotation = rot;
            return rover;
        }

        private bool Setup(Transform model)
        {
            Transform Find(string n)
            {
                foreach (Transform c in model.GetComponentsInChildren<Transform>(true)) if (c.name == n) return c;
                return null;
            }
            Transform fl = Find("Wheel_FL"), fr = Find("Wheel_FR"), rl = Find("Wheel_RL"), rr = Find("Wheel_RR");
            if (fl == null || fr == null || rl == null || rr == null) { Debug.LogWarning("[Beyond the Sky] Rover-Räder nicht gefunden"); return false; }

            // Modell so drehen, dass vorne +Z und unten auf Radunterkante liegt
            Vector3 L(Transform t) => transform.InverseTransformPoint(t.position);
            Vector3 fwd = (L(fl) + L(fr) - L(rl) - L(rr)) * 0.5f; fwd.y = 0f;
            model.localRotation = Quaternion.FromToRotation(fwd.normalized, Vector3.forward) * model.localRotation;
            if (L(fl).x > L(fr).x) Debug.LogWarning("[Beyond the Sky] Rover-Räder links/rechts vertauscht");
            var wr = fl.GetComponent<Renderer>();
            if (wr != null) _radius = Mathf.Max(0.2f, wr.bounds.extents.y);
            Vector3 c = (L(fl) + L(fr) + L(rl) + L(rr)) * 0.25f;
            model.localPosition -= new Vector3(c.x, c.y - _radius, c.z); // Radunterkante auf 0

            _wheels = new Wheel[4];
            Transform[] ts = { fl, fr, rl, rr };
            for (int i = 0; i < 4; i++)
                _wheels[i] = new Wheel { t = ts[i], mount = L(ts[i]), rest = Quaternion.Inverse(transform.rotation) * ts[i].rotation, front = i < 2, left = i % 2 == 0 };

            foreach (Transform t in GetComponentsInChildren<Transform>(true)) t.gameObject.layer = Layer;

            // Rumpf-Kollider: nur oberhalb der Radmitten, damit die Räder frei federn
            Bounds b = new Bounds(Vector3.up, Vector3.one);
            bool any = false;
            foreach (var r in GetComponentsInChildren<Renderer>())
            {
                if (r.name.StartsWith("Wheel_")) continue;
                Bounds lb = new Bounds(transform.InverseTransformPoint(r.bounds.center), Vector3.zero);
                Vector3 e = r.bounds.extents;
                lb.Encapsulate(lb.center + e); lb.Encapsulate(lb.center - e);
                if (!any) { b = lb; any = true; } else b.Encapsulate(lb);
            }
            float bottom = _wheels[0].mount.y + 0.1f;
            var box = gameObject.AddComponent<BoxCollider>();
            float top = Mathf.Max(b.max.y, bottom + 0.6f);
            box.center = new Vector3(b.center.x, (bottom + top) * 0.5f, b.center.z);
            box.size = new Vector3(b.size.x * 0.9f, top - bottom, b.size.z * 0.95f);
            BuildFlames(b);

            _rb = gameObject.AddComponent<Rigidbody>();
            _rb.mass = mass;
            _rb.useGravity = false;
            _rb.linearDamping = 0.05f;
            _rb.angularDamping = 0.6f;
            _rb.interpolation = RigidbodyInterpolation.Interpolate;
            _rb.collisionDetectionMode = CollisionDetectionMode.ContinuousDynamic;
            _rb.centerOfMass = new Vector3(0f, _wheels[0].mount.y + 0.15f, 0f);

            _k = mass * _gravity / 4f / restCompression;
            _damp = 2f * Mathf.Sqrt(_k * mass / 4f) * 0.55f;
            _brake = 1f;
            return true;
        }

        public void Enter(Camera cam)
        {
            Driving = true;
            _cam = cam;
            _camInit = false;
            _lookYaw = _lookPitch = 0f;
        }

        public void Exit()
        {
            Driving = false;
            _throttle = _steerIn = 0f;
            _brake = 1f;
        }

        /// <summary>Freier Platz neben dem Fahrer zum Aussteigen.</summary>
        public Vector3 ExitPoint()
        {
            Vector3 p = transform.position - transform.right * 2.8f;
            if (Physics.Raycast(p + Vector3.up * 50f, Vector3.down, out RaycastHit hit, 200f, 1, QueryTriggerInteraction.Ignore)) return hit.point + Vector3.up * 0.05f;
            return p;
        }

        private void Update()
        {
            if (!Driving || GameUI.Blocking) { if (!Driving) { _throttle = 0f; _brake = 1f; } return; }
            Keyboard kb = Keyboard.current;
            float th = 0f, st = 0f;
            bool brake = false, boost = false, flip = false;
            if (kb != null)
            {
                th = (kb.wKey.isPressed || kb.upArrowKey.isPressed ? 1f : 0f) - (kb.sKey.isPressed || kb.downArrowKey.isPressed ? 1f : 0f);
                st = (kb.dKey.isPressed || kb.rightArrowKey.isPressed ? 1f : 0f) - (kb.aKey.isPressed || kb.leftArrowKey.isPressed ? 1f : 0f);
                brake = kb.spaceKey.isPressed;
                boost = kb.leftShiftKey.isPressed;
                flip = kb.rKey.wasPressedThisFrame;
            }
            Vector2 ls = Pad.LeftStick;
            th += ls.y + (Pad.Fire ? 1f : 0f) - (Pad.Missile ? 1f : 0f);
            st += ls.x;
            brake |= Pad.Brake;
            boost |= Pad.Boost;
            _throttle = Mathf.Clamp(th, -1f, 1f);
            _steerIn = Mathf.MoveTowards(_steerIn, Mathf.Clamp(st, -1f, 1f), Time.deltaTime * 3.5f);
            _brake = brake ? 1f : 0f;
            _boost = boost ? 1f : 0f;
            if (flip) Upright();

            // Umsehen: Maus (gesperrt) oder rechter Stick
            Mouse m = Mouse.current;
            if (m != null && kb != null)
            {
                if (m.leftButton.wasPressedThisFrame && !TouchControls.Visible) Cursor.lockState = CursorLockMode.Locked;
                if (Cursor.lockState == CursorLockMode.Locked)
                {
                    Vector2 d = m.delta.ReadValue() * 0.12f * GameSettings.Mouse;
                    _lookYaw += d.x; _lookPitch = Mathf.Clamp(_lookPitch - d.y, -30f, 50f);
                }
            }
            Vector2 rs = Pad.RightStick * (120f * Time.deltaTime);
            _lookYaw += rs.x; _lookPitch = Mathf.Clamp(_lookPitch - rs.y, -30f, 50f);
            if (Mathf.Abs(rs.x) < 0.01f && (m == null || Cursor.lockState != CursorLockMode.Locked)) _lookYaw = Mathf.MoveTowardsAngle(_lookYaw, 0f, Time.deltaTime * 40f);
        }

        private void BuildFlames(Bounds b)
        {
            var ca = CombatAssets.Instance;
            if (ca == null) return;
            var tmp = GameObject.CreatePrimitive(PrimitiveType.Cube);
            Mesh cube = tmp.GetComponent<MeshFilter>().sharedMesh;
            Destroy(tmp);
            _rearZ = b.min.z;
            float y = b.max.y - 0.58f; // die drei Vierecke sitzen oben am Heck
            for (int i = 0; i < 3; i++)
            {
                float x = b.center.x + (i - 1) * 0.58f;
                for (int k = 0; k < 2; k++)
                {
                    bool core = k == 1;
                    GameObject go = ca.MakeGlow(core ? "Boost-Kern" : "Boost", Color.black, Vector3.one);
                    go.GetComponent<MeshFilter>().sharedMesh = cube;
                    go.layer = Layer;
                    go.transform.SetParent(transform, false);
                    go.transform.localPosition = new Vector3(x, y, _rearZ);
                    var r = go.GetComponent<Renderer>();
                    r.enabled = false;
                    _flames.Add((r, core ? new Vector2(0.26f, 0.22f) : new Vector2(0.44f, 0.38f), core, i));
                }
            }
        }

        private void UpdateFlames()
        {
            if (_flames.Count == 0) return;
            float want = Driving && _boost > 0f ? 1f : 0f;
            _flameAmt = Mathf.MoveTowards(_flameAmt, want, Time.deltaTime * (want > 0f ? 8f : 4f));
            foreach (var f in _flames)
            {
                bool on = _flameAmt > 0.01f;
                if (f.r.enabled != on) f.r.enabled = on;
                if (!on) continue;
                float flick = 1f + 0.18f * Mathf.Sin(Time.time * 47f + f.i * 2.1f) + 0.1f * Mathf.Sin(Time.time * 83f + f.i);
                float len = _flameAmt * flick * (f.core ? 1.1f : 1.9f);
                Transform t = f.r.transform;
                t.localScale = new Vector3(f.size.x, f.size.y, len);
                Vector3 p = t.localPosition;
                t.localPosition = new Vector3(p.x, p.y, _rearZ - len * 0.5f + 0.02f);
                Color c = f.core ? new Color(1f, 0.95f, 0.8f) : new Color(1f, 0.55f, 0.15f);
                CombatAssets.SetColor(f.r, c * (_flameAmt * (f.core ? 2.2f : 1.4f)));
            }
        }

        public void Upright()
        {
            Vector3 f = Vector3.ProjectOnPlane(transform.forward, Vector3.up);
            if (f.sqrMagnitude < 1e-3f) f = Vector3.forward;
            _rb.position += Vector3.up * 1.5f;
            _rb.rotation = Quaternion.LookRotation(f.normalized, Vector3.up);
            _rb.linearVelocity = Vector3.zero;
            _rb.angularVelocity = Vector3.zero;
        }

        private void FixedUpdate()
        {
            if (_rb == null) return;
            float dt = Time.fixedDeltaTime;
            _rb.AddForce(Vector3.down * _gravity, ForceMode.Acceleration);
            Vector3 up = transform.up;
            int grounded = 0;
            float steerAngle = _steerIn * maxSteer * Mathf.Lerp(1f, 0.45f, Mathf.InverseLerp(4f, maxSpeed, _rb.linearVelocity.magnitude));

            foreach (Wheel w in _wheels)
            {
                w.steer = w.front ? steerAngle : 0f;
                Vector3 origin = transform.TransformPoint(w.mount) + up * travel;
                float reach = travel + _radius + droop;
                w.lastCompression = w.compression;
                if (Physics.SphereCast(origin + up * 0.2f, _radius * 0.35f, -up, out RaycastHit hit, reach + 0.2f, 1, QueryTriggerInteraction.Ignore))
                {
                    float dist = hit.distance - 0.2f + _radius * 0.35f;
                    w.compression = Mathf.Clamp(travel + _radius + restCompression - dist, 0f, travel + restCompression);
                    w.grounded = dist < travel + _radius + restCompression + 0.02f;
                    w.point = hit.point;
                    w.normal = hit.normal;
                }
                else { w.compression = 0f; w.grounded = false; }
                if (!w.grounded) continue;
                grounded++;

                float spring = _k * w.compression + _damp * (w.compression - w.lastCompression) / dt;
                spring = Mathf.Max(0f, spring);
                _rb.AddForceAtPosition(up * spring, origin);

                // Reifen: Antrieb, Bremse, Seitenhalt – begrenzt durch die Last auf dem Rad
                Quaternion steerRot = Quaternion.AngleAxis(w.steer, up);
                Vector3 fwd = Vector3.ProjectOnPlane(steerRot * transform.forward, w.normal).normalized;
                Vector3 side = Vector3.Cross(w.normal, fwd).normalized;
                Vector3 v = _rb.GetPointVelocity(w.point);
                float vf = Vector3.Dot(v, fwd), vs = Vector3.Dot(v, side);
                float limit = spring * grip + mass * 0.5f;
                float share = mass / 4f;
                float drive = 0f;
                float speedFactor = 1f - Mathf.Clamp01(Mathf.Abs(vf) / (maxSpeed * (1f + 0.6f * _boost)));
                if (Mathf.Abs(_throttle) > 0.01f && _brake < 0.5f)
                    drive = _throttle * share * accel * (1f + 1.2f * _boost) * (Mathf.Sign(_throttle) == Mathf.Sign(vf) || Mathf.Abs(vf) < 0.5f ? speedFactor : 1.5f);
                else
                    drive = -vf * share * (_brake > 0.5f ? 6f : 0.35f); // bremsen bzw. ausrollen
                Vector3 f = fwd * drive - side * (vs * share * 0.9f / Mathf.Max(dt, 0.005f) * 0.25f);
                if (f.magnitude > limit) f = f.normalized * limit;
                _rb.AddForceAtPosition(f, w.point);
            }

            // Stabilisatoren: links/rechts gleichen sich aus
            for (int a = 0; a < 4; a += 2)
            {
                Wheel l = _wheels[a], r = _wheels[a + 1];
                float diff = (l.compression - r.compression) * _k * 0.6f;
                if (l.grounded) _rb.AddForceAtPosition(up * diff, l.t.position);
                if (r.grounded) _rb.AddForceAtPosition(-up * diff, r.t.position);
            }

            // Aufrichten: in der Luft stark, am Boden sanft
            Vector3 axis = Vector3.Cross(up, Vector3.up);
            float strength = grounded >= 3 ? 0.6f : 4f;
            _rb.AddTorque((axis * strength - _rb.angularVelocity * (grounded >= 3 ? 0f : 0.8f)) * mass, ForceMode.Force);

            // Umgekippt und langsam? Nach kurzer Zeit von selbst aufstellen
            if (up.y < 0.25f && _rb.linearVelocity.magnitude < 2f) _upsideDown += dt; else _upsideDown = 0f;
            if (_upsideDown > 2.5f) { _upsideDown = 0f; Upright(); }
        }

        private void LateUpdate()
        {
            UpdateFlames();
            if (_wheels == null) return;
            Vector3 up = transform.up;
            float speed = Vector3.Dot(_rb.linearVelocity, transform.forward);
            foreach (Wheel w in _wheels)
            {
                float down = travel + restCompression - w.compression - (w.grounded ? 0f : 0f);
                Vector3 center = transform.TransformPoint(w.mount) + up * (travel - down);
                w.spin += speed / _radius * Mathf.Rad2Deg * Time.deltaTime;
                w.t.SetPositionAndRotation(center, transform.rotation * Quaternion.Euler(0f, w.steer, 0f) * Quaternion.Euler(w.spin, 0f, 0f) * w.rest);
            }

            if (!Driving || _cam == null) return;
            // Verfolgerkamera
            Vector3 flat = Vector3.ProjectOnPlane(transform.forward, Vector3.up);
            float yaw = flat.sqrMagnitude > 1e-3f ? Quaternion.LookRotation(flat).eulerAngles.y : _camYaw;
            _camYaw = _camInit ? Mathf.LerpAngle(_camYaw, yaw, 1f - Mathf.Exp(-3f * Time.deltaTime)) : yaw;
            Quaternion look = Quaternion.Euler(14f + _lookPitch, _camYaw + _lookYaw, 0f);
            Vector3 target = transform.position + Vector3.up * 1.6f;
            Vector3 desired = target - look * Vector3.forward * 9f;
            if (Physics.Linecast(target, desired, out RaycastHit hit, 1, QueryTriggerInteraction.Ignore)) desired = hit.point + hit.normal * 0.3f;
            _camPos = _camInit ? Vector3.Lerp(_camPos, desired, 1f - Mathf.Exp(-10f * Time.deltaTime)) : desired;
            _camInit = true;
            _cam.transform.SetPositionAndRotation(_camPos, Quaternion.LookRotation(target - _camPos, Vector3.up));
        }
    }
}
