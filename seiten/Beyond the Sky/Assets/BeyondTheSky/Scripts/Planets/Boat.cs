using System.Collections.Generic;
using UnityEngine;
using UnityEngine.InputSystem;

namespace BeyondTheSky
{
    /// <summary>Gemeinsame Schnittstelle für Fahrzeuge auf der Oberfläche (Rover, Flugboot).</summary>
    public interface IVehicle
    {
        bool Driving { get; }
        float SpeedKmh { get; }
        string Name { get; }
        /// <summary>Zusätzliche Tasten für die Anzeige: "Taste:Text|Taste:Text".</summary>
        string Hint { get; }
        bool CanExit { get; }
        void Enter(Camera cam);
        void Exit();
        Vector3 ExitPoint();
        Transform transform { get; }
        GameObject gameObject { get; }
    }

    /// <summary>
    /// Flugboot für Wasserwelten. Schwimmt (Auftrieb an acht Punkten), fährt mit W/S und A/D,
    /// Shift zündet die Raketen. G klappt die Flügel aus: ab ca. 70 km/h hebt es ab (Leertaste steigen,
    /// C sinken, A/D Kurven). Flügel einklappen in der Luft = Sinkflug zurück aufs Wasser.
    /// </summary>
    [DefaultExecutionOrder(400)]
    public class Boat : MonoBehaviour, IVehicle
    {
        public float mass = 1400f;
        public float waterAccel = 5f, waterMax = 20f;          // ca. 72 km/h
        public float rocketAccel = 11f, rocketMax = 36f;        // mit Shift ca. 130 km/h
        public float flyAccel = 10f, flyMax = 75f, flyBoostMax = 115f;
        public float liftOffSpeed = 20f;                         // m/s

        public bool Driving { get; private set; }
        public float SpeedKmh => _rb != null ? _rb.linearVelocity.magnitude * 3.6f : 0f;
        public string Name => "Flugboot";
        public bool Airborne { get; private set; }
        public bool CanExit => !Airborne;
        public string Hint => _wingTarget > 0.5f
            ? (Airborne ? "Leertaste:Steigen|C:Sinken|G:Flügel ein" : "Shift:Raketen|Leertaste:Abheben|G:Flügel ein")
            : "Shift:Raketen|G:Flügel aus";

        private Rigidbody _rb;
        private Camera _cam;
        private Transform _surface;
        private float _sea, _g = 9.81f;
        private Transform _pivotL, _pivotR;
        private float _wing, _wingTarget;
        private float _th, _st, _boost, _up, _down;
        private float _yaw, _bank;
        private readonly List<Vector3> _floats = new();
        private readonly List<(Renderer r, Transform at, float scale, bool core)> _flames = new();
        private float _flameAmt;
        private Transform _model;
        private Vector3 _camPos;
        private float _camYaw;
        private bool _camInit;
        private const int Layer = 2;

        public static Boat Spawn(Vector3 pos, Quaternion rot, float gravity, Transform surface, float sea)
        {
            var prefab = Resources.Load<GameObject>("Boat/boat");
            if (prefab == null) { Debug.LogWarning("[Beyond the Sky] Boot-Modell fehlt (Resources/Boat)"); return null; }
            var root = new GameObject("Flugboot");
            root.transform.position = pos;
            var model = Instantiate(prefab, root.transform, false);
            model.name = "Modell";
            var b = root.AddComponent<Boat>();
            b._g = gravity;
            b._surface = surface;
            b._sea = sea;
            b._model = model.transform;
            b.Setup();
            root.transform.rotation = rot;
            b._yaw = rot.eulerAngles.y;
            return b;
        }

        private void Setup()
        {
            ApplyMaterials();
            foreach (Transform t in GetComponentsInChildren<Transform>(true)) t.gameObject.layer = Layer;

            // Flügel an die Scharniere hängen
            _pivotL = MakePivot("WingHinge_L", "Wing_L");
            _pivotR = MakePivot("WingHinge_R", "Wing_R");
            ApplyWings();

            // Kollider aus dem Rumpf
            Bounds b = new Bounds(Vector3.zero, Vector3.zero);
            bool any = false;
            foreach (var r in GetComponentsInChildren<Renderer>())
            {
                if (!r.name.StartsWith("Hull") && !r.name.StartsWith("Pod")) continue;
                foreach (Vector3 c in Corners(r.bounds))
                {
                    Vector3 l = transform.InverseTransformPoint(c);
                    if (!any) { b = new Bounds(l, Vector3.zero); any = true; } else b.Encapsulate(l);
                }
            }
            if (!any) b = new Bounds(new Vector3(0f, 0.2f, 0f), new Vector3(2.6f, 1.2f, 8.5f));
            var box = gameObject.AddComponent<BoxCollider>();
            box.center = b.center;
            box.size = new Vector3(b.size.x * 0.92f, b.size.y * 0.85f, b.size.z * 0.95f);

            // Schwimmpunkte unter dem Rumpf
            float y = b.min.y + 0.2f, hz = b.extents.z * 0.75f, hx = b.extents.x * 0.6f;
            foreach (float z in new[] { -hz, 0f, hz })
                foreach (float x in new[] { -hx, hx }) _floats.Add(new Vector3(b.center.x + x, y, b.center.z + z));
            _floats.Add(new Vector3(b.center.x, y + 0.15f, b.center.z + b.extents.z * 0.92f));
            _floats.Add(new Vector3(b.center.x, y, b.center.z - b.extents.z * 0.92f));

            _rb = gameObject.AddComponent<Rigidbody>();
            _rb.mass = mass;
            _rb.useGravity = false;
            _rb.linearDamping = 0.05f;
            _rb.angularDamping = 1.2f;
            _rb.interpolation = RigidbodyInterpolation.Interpolate;
            _rb.collisionDetectionMode = CollisionDetectionMode.ContinuousDynamic;
            _rb.centerOfMass = new Vector3(b.center.x, b.min.y + b.size.y * 0.3f, b.center.z);

            BuildFlames();
        }

        private static IEnumerable<Vector3> Corners(Bounds b)
        {
            for (int i = 0; i < 8; i++)
                yield return b.center + Vector3.Scale(b.extents, new Vector3((i & 1) == 0 ? -1 : 1, (i & 2) == 0 ? -1 : 1, (i & 4) == 0 ? -1 : 1));
        }

        /// <summary>Materialien der Korvette übernehmen (gleiche Namen wie im Blender-Skript).</summary>
        private void ApplyMaterials()
        {
            var mats = new Dictionary<string, Material>();
            var fleet = PlayerFleet.Instance;
            if (fleet != null && fleet.carrier != null)
                foreach (var r in fleet.carrier.GetComponentsInChildren<Renderer>(true))
                    foreach (var m in r.sharedMaterials)
                        if (m != null) mats.TryAdd(BaseName(m.name), m);
            foreach (var r in GetComponentsInChildren<Renderer>(true))
            {
                Material[] arr = r.sharedMaterials;
                for (int i = 0; i < arr.Length; i++)
                {
                    if (arr[i] == null) continue;
                    if (mats.TryGetValue(BaseName(arr[i].name), out Material m)) arr[i] = m;
                }
                r.sharedMaterials = arr;
                r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.On;
            }
        }

        /// <summary>"Ship_Hull (Instance)" bzw. "Hull.001" → "Hull".</summary>
        public static string BaseName(string n)
        {
            int cut = n.IndexOf(' ');
            if (cut > 0) n = n.Substring(0, cut);
            cut = n.IndexOf('.');
            if (cut > 0) n = n.Substring(0, cut);
            return n.StartsWith("Ship_") ? n.Substring(5) : n;
        }

        private Transform MakePivot(string hingeName, string prefix)
        {
            Transform hinge = Find(hingeName);
            if (hinge == null) return null;
            var pivot = new GameObject(hingeName + "_Gelenk").transform;
            pivot.SetParent(transform, false);
            pivot.position = hinge.position;
            pivot.rotation = transform.rotation;
            var parts = new List<Transform>();
            foreach (Transform t in _model.GetComponentsInChildren<Transform>(true))
                if (t.name.StartsWith(prefix) && t != pivot) parts.Add(t);
            foreach (Transform t in parts) t.SetParent(pivot, true);
            return pivot;
        }

        private Transform Find(string name)
        {
            foreach (Transform t in _model.GetComponentsInChildren<Transform>(true))
                if (t.name == name) return t;
            return null;
        }

        private void ApplyWings()
        {
            // nach oben klappen, egal auf welcher Seite der Importer den Flügel abgelegt hat
            float fold = 92f * (1f - Mathf.SmoothStep(0f, 1f, _wing));
            foreach (Transform p in new[] { _pivotL, _pivotR })
                if (p != null) p.localRotation = Quaternion.Euler(0f, 0f, p.localPosition.x >= 0f ? fold : -fold);
        }

        private void BuildFlames()
        {
            var ca = CombatAssets.Instance;
            if (ca == null) return;
            foreach (string e in new[] { "Engine_L", "Engine_R", "Engine_C" })
            {
                Transform at = Find(e);
                if (at == null) continue;
                float s = e == "Engine_C" ? 1.5f : 1f;
                for (int k = 0; k < 2; k++)
                {
                    GameObject go = ca.MakeGlow(k == 1 ? "Raketenkern" : "Raketenflamme", Color.black, Vector3.one);
                    go.layer = Layer;
                    go.transform.SetParent(at, false);
                    var r = go.GetComponent<Renderer>();
                    r.enabled = false;
                    _flames.Add((r, at, s, k == 1));
                }
            }
        }

        /// <summary>Flügel sofort setzen (0 eingeklappt, 1 ausgeklappt) – für Vorschaubilder.</summary>
        public void SetWings(float w) { _wing = _wingTarget = Mathf.Clamp01(w); ApplyWings(); }

        public void Enter(Camera cam)
        {
            Driving = true;
            _cam = cam;
            _camInit = false;
            _yaw = transform.eulerAngles.y;
        }

        public void Exit()
        {
            Driving = false;
            _th = _st = _boost = _up = _down = 0f;
        }

        /// <summary>Auf dem Deck hinter der Kuppel.</summary>
        public Vector3 ExitPoint() => transform.TransformPoint(new Vector3(0f, 1.1f, -2.1f));

        private float WaterY(Vector3 w)
        {
            if (_surface == null) return _sea;
            Vector3 l = _surface.InverseTransformPoint(w);
            float y = _sea - (l.x * l.x + l.z * l.z) / (2f * PlanetSurface.CurveRadius);
            y += 0.07f * Mathf.Sin(Time.time * 1.3f + l.x * 0.11f) + 0.05f * Mathf.Sin(Time.time * 0.9f + l.z * 0.07f); // Dünung
            return _surface.TransformPoint(new Vector3(l.x, y, l.z)).y;
        }

        private void Update()
        {
            if (!Driving || GameUI.Blocking) return;
            Keyboard kb = Keyboard.current;
            float th = 0f, st = 0f;
            bool boost = false, up = false, down = false, toggle = false;
            if (kb != null)
            {
                th = (kb.wKey.isPressed || kb.upArrowKey.isPressed ? 1f : 0f) - (kb.sKey.isPressed || kb.downArrowKey.isPressed ? 1f : 0f);
                st = (kb.dKey.isPressed || kb.rightArrowKey.isPressed ? 1f : 0f) - (kb.aKey.isPressed || kb.leftArrowKey.isPressed ? 1f : 0f);
                boost = kb.leftShiftKey.isPressed;
                up = kb.spaceKey.isPressed;
                down = kb.cKey.isPressed || kb.leftCtrlKey.isPressed;
                toggle = kb.gKey.wasPressedThisFrame;
            }
            Vector2 ls = Pad.LeftStick;
            th = Mathf.Clamp(th + ls.y, -1f, 1f);
            st = Mathf.Clamp(st + ls.x, -1f, 1f);
            boost |= Pad.Boost;
            up |= Pad.Fire;
            down |= Pad.Missile;
            toggle |= Pad.Target;
            _th = th; _st = st; _boost = boost ? 1f : 0f; _up = up ? 1f : 0f; _down = down ? 1f : 0f;

            if (toggle)
            {
                _wingTarget = _wingTarget > 0.5f ? 0f : 1f;
                GameAudio.Play2D(Sfx.Dock, 0.5f, _wingTarget > 0.5f ? 1.3f : 1.0f);
                var ship = PlayerFleet.Instance != null ? PlayerFleet.Instance.Active : null;
                if (ship != null) ship.ShowMessage(_wingTarget > 0.5f ? "Flügel ausgeklappt · Shift und Leertaste zum Abheben" : (Airborne ? "Flügel eingeklappt · Sinkflug" : "Flügel eingeklappt"));
            }
        }

        private void FixedUpdate()
        {
            if (_rb == null) return;
            float dt = Time.fixedDeltaTime;
            _wing = Mathf.MoveTowards(_wing, _wingTarget, dt / 1.3f);
            ApplyWings();

            Vector3 v = _rb.linearVelocity;
            Vector3 fwd = transform.forward;
            float vf = Vector3.Dot(v, fwd);
            float m = _rb.mass;

            // Auftrieb im Wasser
            int wet = 0;
            float k = m * _g / (_floats.Count * 0.32f);
            float c = 2f * Mathf.Sqrt(k * m / _floats.Count) * 0.45f;
            foreach (Vector3 lp in _floats)
            {
                Vector3 p = transform.TransformPoint(lp);
                float depth = WaterY(p) - p.y;
                if (depth <= 0f) continue;
                wet++;
                float vy = _rb.GetPointVelocity(p).y;
                _rb.AddForceAtPosition(Vector3.up * (k * Mathf.Min(depth, 0.9f) - c * vy), p);
            }
            bool inWater = wet > 0;
            float above = transform.position.y - WaterY(transform.position);
            bool grounded = !inWater && Physics.Raycast(transform.position + Vector3.up * 0.5f, Vector3.down, 2.2f, 1, QueryTriggerInteraction.Ignore);
            Airborne = !inWater && !grounded && above > 1.5f;
            bool flight = Airborne && _wing > 0.9f;

            if (flight)
            {
                Fly(dt, v, fwd);
                return;
            }
            else
            {
                _rb.AddForce(Vector3.down * _g * m);
                if (inWater)
                {
                    // Wasserwiderstand: seitlich stark, längs schwach
                    Vector3 lv = transform.InverseTransformDirection(v);
                    lv.x *= Mathf.Exp(-2.5f * dt);
                    lv.z *= Mathf.Exp(-0.12f * dt);
                    _rb.linearVelocity = transform.TransformDirection(lv);

                    if (Driving)
                    {
                        float max = _boost > 0f ? rocketMax : waterMax;
                        float acc = _th > 0f ? (_boost > 0f ? rocketAccel : waterAccel) * (1f - Mathf.Clamp01(vf / max)) : _th * 3f;
                        Vector3 flat = Vector3.ProjectOnPlane(fwd, Vector3.up).normalized;
                        _rb.AddForce(flat * acc * m);
                        // Lenken: Gierrate abhängig vom Tempo
                        float turn = _st * 0.9f * Mathf.Clamp(Mathf.Abs(vf) / 6f, 0.25f, 1f) * Mathf.Sign(vf + 0.01f);
                        Vector3 av = _rb.angularVelocity;
                        av.y = Mathf.Lerp(av.y, turn, 1f - Mathf.Exp(-4f * dt));
                        _rb.angularVelocity = av;
                    }
                    // Flügel: Auftrieb ab Abhebetempo, Leertaste zieht die Nase hoch
                    float lift = _wing * Mathf.Clamp01((vf - liftOffSpeed * 0.6f) / (liftOffSpeed * 0.4f)) * (0.8f + 0.5f * _up);
                    if (lift > 0f) _rb.AddForce(Vector3.up * lift * _g * m);
                    if (_wing > 0.9f && vf > liftOffSpeed && _up > 0f) _rb.AddRelativeTorque(Vector3.left * 0.6f * m, ForceMode.Force);
                }
                // aufrecht halten
                Vector3 axis = Vector3.Cross(transform.up, Vector3.up);
                _rb.AddTorque(axis * m * 6f - _rb.angularVelocity * m * 0.6f);
            }

            // Grenzen der Karte: sanft zurücklenken
            if (_surface != null)
            {
                Vector3 l = _surface.InverseTransformPoint(transform.position);
                float r = new Vector2(l.x, l.z).magnitude;
                if (r > PlanetSurface.Extent * 0.75f)
                {
                    Vector3 back = -_surface.TransformDirection(new Vector3(l.x, 0f, l.z)).normalized;
                    _rb.AddForce(back * m * 6f);
                }
            }
            _yaw = transform.eulerAngles.y;
        }

        /// <summary>Einfaches Flugmodell: Tempo längs der Nase, Auftrieb gegen Schwerkraft, Lage folgt den Tasten.</summary>
        private void Fly(float dt, Vector3 v, Vector3 fwd)
        {
            float s = Vector3.Dot(v, fwd);
            float max = _boost > 0f ? flyBoostMax : flyMax;
            float acc = _th > 0f ? flyAccel * (_boost > 0f ? 1.8f : 1f) : _th < 0f ? -6f : 0f;
            float drag = flyAccel * (s * Mathf.Abs(s)) / (max * max);
            s += (acc - drag) * dt;
            s = Mathf.Max(s, 0f);

            // Restgeschwindigkeit senkrecht (Fallen bei zu wenig Tempo)
            float residual = v.y - fwd.y * s;
            float liftG = Mathf.Clamp01((s - 12f) / 14f);
            residual += (liftG - 1f) * _g * dt;
            residual *= Mathf.Exp(-1.5f * dt * liftG);
            float above = transform.position.y - WaterY(transform.position);
            if (above > 1500f) residual = Mathf.Min(residual, -2f);
            _rb.linearVelocity = fwd * s + Vector3.up * residual;

            // Lage: Steigen/Sinken, Kurven mit Schräglage
            _yaw += _st * 48f * dt * Mathf.Clamp01(s / 20f);
            float pitch = (_up - _down) * 24f;
            if (above > 1400f) pitch = Mathf.Min(pitch, 0f);
            _bank = Mathf.Lerp(_bank, -_st * 38f, 1f - Mathf.Exp(-3f * dt));
            Quaternion target = Quaternion.Euler(-pitch, _yaw, _bank);
            _rb.MoveRotation(Quaternion.Slerp(_rb.rotation, target, 1f - Mathf.Exp(-3f * dt)));
            _rb.angularVelocity = Vector3.zero;
        }

        private void LateUpdate()
        {
            // Raketenflammen
            float want = 0f;
            if (Driving)
            {
                if (Airborne && _wing > 0.9f) want = 0.35f + 0.45f * Mathf.Max(_th, 0f) + 0.4f * _boost;
                else want = _boost * Mathf.Max(_th, 0.3f);
            }
            _flameAmt = Mathf.MoveTowards(_flameAmt, Mathf.Clamp01(want), Time.deltaTime * 5f);
            for (int i = 0; i < _flames.Count; i++)
            {
                var f = _flames[i];
                bool on = _flameAmt > 0.02f;
                if (f.r.enabled != on) f.r.enabled = on;
                if (!on) continue;
                float flick = 1f + 0.15f * Mathf.Sin(Time.time * 53f + i * 1.7f) + 0.08f * Mathf.Sin(Time.time * 91f + i);
                float len = _flameAmt * flick * (f.core ? 1.6f : 3.2f) * f.scale;
                float w = (f.core ? 0.18f : 0.34f) * f.scale * (0.8f + 0.2f * _flameAmt);
                Transform t = f.r.transform;
                t.rotation = transform.rotation;
                t.localScale = new Vector3(w, w, len);
                t.position = f.at.position - transform.forward * (len * 0.5f);
                Color c = f.core ? new Color(0.85f, 0.95f, 1f) : new Color(0.35f, 0.65f, 1f);
                CombatAssets.SetColor(f.r, c * (_flameAmt * (f.core ? 2.4f : 1.6f)));
            }

            if (!Driving || _cam == null) return;
            // Verfolgerkamera: im Flug höher und weiter weg, neigt sich mit
            Vector3 flat = Vector3.ProjectOnPlane(transform.forward, Vector3.up);
            float yaw = flat.sqrMagnitude > 1e-3f ? Quaternion.LookRotation(flat).eulerAngles.y : _camYaw;
            _camYaw = _camInit ? Mathf.LerpAngle(_camYaw, yaw, 1f - Mathf.Exp(-3.5f * Time.deltaTime)) : yaw;
            float pitch = 12f - Mathf.Asin(Mathf.Clamp(transform.forward.y, -1f, 1f)) * Mathf.Rad2Deg * 0.6f;
            float dist = Airborne ? 15f : 11f;
            Quaternion look = Quaternion.Euler(pitch, _camYaw, 0f);
            Vector3 target = transform.position + Vector3.up * 1.8f;
            Vector3 desired = target - look * Vector3.forward * dist;
            float wy = WaterY(desired) + 0.6f;
            if (desired.y < wy) desired.y = wy;
            if (Physics.Linecast(target, desired, out RaycastHit hit, 1, QueryTriggerInteraction.Ignore)) desired = hit.point + hit.normal * 0.3f;
            _camPos = _camInit ? Vector3.Lerp(_camPos, desired, 1f - Mathf.Exp(-9f * Time.deltaTime)) : desired;
            _camInit = true;
            _cam.transform.SetPositionAndRotation(_camPos, Quaternion.LookRotation(target - _camPos, Vector3.up));
        }
    }
}
