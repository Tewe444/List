using UnityEngine;
using UnityEngine.InputSystem;

namespace BeyondTheSky
{
    /// <summary>
    /// Die Spielfigur im Schiff. Sie läuft auf einer unsichtbaren, stillstehenden Kopie des Innenraums
    /// ("Interior Proxy"); die Kamera wird daraus ins echte, fliegende Schiff übertragen.
    /// So bleibt das Laufen ruhig – egal wie schnell das Schiff fliegt oder wie es sich dreht.
    /// WASD: laufen · Shift: rennen · Leertaste: springen · Maus: umsehen
    /// </summary>
    [RequireComponent(typeof(CharacterController))]
    public class InteriorPlayer : MonoBehaviour
    {
        public const int ProxyLayer = 9;

        public Transform proxyRoot;
        public float walkSpeed = 3.2f;
        public float runSpeed = 6f;
        public float jumpSpeed = 4.2f;
        public float gravity = 9.81f; // künstliche Schwerkraft an Bord
        public float eyeHeight = 1.65f;
        public float lookSensitivity = 0.1f;

        [Tooltip("Steuerung von außen (Tests): x seitlich, y vorwärts")]
        public Vector2 scriptedMove;

        private CharacterController _cc;
        private float _pitch;
        private float _verticalSpeed;

        public bool Active { get; private set; }

        /// <summary>Augenposition im Schiffs-Koordinatensystem.</summary>
        public Vector3 EyeLocalPosition => ToShip(transform.position + Vector3.up * eyeHeight);

        /// <summary>Blickrichtung im Schiffs-Koordinatensystem.</summary>
        public Quaternion EyeLocalRotation =>
            (proxyRoot != null ? Quaternion.Inverse(proxyRoot.rotation) : Quaternion.identity) * transform.rotation * Quaternion.Euler(_pitch, 0f, 0f);

        public Vector3 FeetLocalPosition => ToShip(transform.position);

        private Vector3 ToShip(Vector3 p) => proxyRoot != null ? proxyRoot.InverseTransformPoint(p) : p;

        private void Awake()
        {
            _cc = GetComponent<CharacterController>();
            // Die Figur stößt nur mit dem Innenraum zusammen, nicht mit Asteroiden draußen
            for (int i = 0; i < 32; i++)
                if (i != ProxyLayer) Physics.IgnoreLayerCollision(ProxyLayer, i, true);
        }

        /// <summary>Figur an eine Stelle im Schiff setzen (Füße, Schiffs-Koordinaten) und mit Blickrichtung drehen.</summary>
        public void Spawn(Vector3 feetLocal, float yawDegrees)
        {
            if (_cc == null) _cc = GetComponent<CharacterController>();
            Vector3 world = proxyRoot != null ? proxyRoot.TransformPoint(feetLocal) : feetLocal;
            _cc.enabled = false;
            transform.SetPositionAndRotation(world, (proxyRoot != null ? proxyRoot.rotation : Quaternion.identity) * Quaternion.Euler(0f, yawDegrees, 0f));
            _cc.enabled = true;
            _pitch = 0f;
            _verticalSpeed = 0f;
            Physics.SyncTransforms();
        }

        public void SetActive(bool active)
        {
            Active = active;
            if (!active) scriptedMove = Vector2.zero;
        }

        private void Update()
        {
            if (!Active) return;
            Simulate(Time.deltaTime, !GameUI.Blocking);
        }

        public void Simulate(float dt, bool readInput)
        {
            if (dt <= 0f) return;
            dt = Mathf.Min(dt, 0.1f);
            Vector2 move = scriptedMove;
            bool run = false, jump = false;

            Keyboard kb = Keyboard.current;
            Mouse mouse = Mouse.current;
            if (readInput && kb != null)
            {
                if (mouse != null)
                {
                    if (mouse.leftButton.wasPressedThisFrame) Cursor.lockState = CursorLockMode.Locked;
                    if (kb.escapeKey.wasPressedThisFrame) Cursor.lockState = CursorLockMode.None;
                    if (Cursor.lockState == CursorLockMode.Locked)
                    {
                        Vector2 d = mouse.delta.ReadValue() * lookSensitivity * GameSettings.Mouse;
                        transform.Rotate(0f, d.x, 0f, Space.Self);
                        _pitch = Mathf.Clamp(_pitch - d.y, -85f, 85f);
                    }
                }
                move += new Vector2((kb.dKey.isPressed ? 1f : 0f) - (kb.aKey.isPressed ? 1f : 0f),
                                    (kb.wKey.isPressed ? 1f : 0f) - (kb.sKey.isPressed ? 1f : 0f));
                run = kb.leftShiftKey.isPressed;
                jump = kb.spaceKey.wasPressedThisFrame || Pad.Jump;
                // Controller: linker Stick laufen (weit gedrückt = rennen), rechter Stick umsehen
                Vector2 ls = Pad.LeftStick, look = Pad.RightStick * (140f * Time.deltaTime * GameSettings.Mouse);
                move += ls;
                if (ls.magnitude > 0.9f) run = true;
                transform.Rotate(0f, look.x, 0f, Space.Self);
                _pitch = Mathf.Clamp(_pitch - look.y, -85f, 85f);
            }

            move = Vector2.ClampMagnitude(move, 1f);
            Vector3 horizontal = (transform.right * move.x + transform.forward * move.y) * (run ? runSpeed : walkSpeed);
            if (_cc.isGrounded)
            {
                _verticalSpeed = -1f; // am Boden halten (auch auf der Rampe)
                if (jump) _verticalSpeed = jumpSpeed;
            }
            else
            {
                _verticalSpeed -= gravity * dt;
            }
            _cc.Move((horizontal + Vector3.up * _verticalSpeed) * dt);

            // Sicherheitsnetz: aus dem Schiff gefallen? Zurück an den Startpunkt
            if (FeetLocalPosition.y < -6f) Spawn(new Vector3(0f, -1.5f, 0f), 0f);
        }
    }
}
