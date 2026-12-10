using UnityEngine;
using UnityEngine.InputSystem;

namespace BeyondTheSky
{
    /// <summary>
    /// Zu Fuß auf einer Planetenoberfläche: WASD / linker Stick laufen, Maus / rechter Stick umsehen,
    /// Shift rennen, Leertaste springen. Schwerkraft je nach Planetengröße. Steuert die Hauptkamera selbst.
    /// </summary>
    [RequireComponent(typeof(CharacterController))]
    [DefaultExecutionOrder(400)]
    public class SurfaceWalker : MonoBehaviour
    {
        public float walkSpeed = 4f;
        public float runSpeed = 8f;
        public float jumpSpeed = 4.5f;
        public float gravity = 9.81f;
        public float eyeHeight = 1.65f;
        public float lookSensitivity = 0.1f;

        public Camera cam;
        public Vector3 respawn;
        private CharacterController _cc;
        private float _pitch, _vy, _bob;

        public static SurfaceWalker Create(Vector3 feet, float yaw, float gravity, Camera cam)
        {
            var go = new GameObject("Spieler (Oberfläche)");
            go.transform.SetPositionAndRotation(feet, Quaternion.Euler(0f, yaw, 0f));
            var cc = go.AddComponent<CharacterController>();
            cc.height = 1.8f;
            cc.radius = 0.35f;
            cc.center = new Vector3(0f, 0.9f, 0f);
            cc.stepOffset = 0.45f;
            cc.slopeLimit = 55f;
            var w = go.AddComponent<SurfaceWalker>();
            w.gravity = gravity;
            w.cam = cam;
            w.respawn = feet;
            return w;
        }

        private void Awake() => _cc = GetComponent<CharacterController>();

        private void Update()
        {
            float dt = Mathf.Min(Time.deltaTime, 0.1f);
            if (dt <= 0f) return;
            Vector2 move = Vector2.zero;
            bool run = false, jump = false;
            Keyboard kb = Keyboard.current;
            Mouse mouse = Mouse.current;
            if (!GameUI.Blocking && !GameUI.Cinematic)
            {
                if (kb != null)
                {
                    if (mouse != null)
                    {
                        if (mouse.leftButton.wasPressedThisFrame && !TouchControls.Visible) Cursor.lockState = CursorLockMode.Locked;
                        if (kb.escapeKey.wasPressedThisFrame) Cursor.lockState = CursorLockMode.None;
                        if (Cursor.lockState == CursorLockMode.Locked)
                        {
                            Vector2 d = mouse.delta.ReadValue() * lookSensitivity * GameSettings.Mouse;
                            transform.Rotate(0f, d.x, 0f, Space.Self);
                            _pitch = Mathf.Clamp(_pitch - d.y, -85f, 85f);
                        }
                    }
                    move += new Vector2((kb.dKey.isPressed || kb.rightArrowKey.isPressed ? 1f : 0f) - (kb.aKey.isPressed || kb.leftArrowKey.isPressed ? 1f : 0f),
                                        (kb.wKey.isPressed || kb.upArrowKey.isPressed ? 1f : 0f) - (kb.sKey.isPressed || kb.downArrowKey.isPressed ? 1f : 0f));
                    run = kb.leftShiftKey.isPressed;
                    jump = kb.spaceKey.wasPressedThisFrame;
                }
                jump |= Pad.Jump;
                Vector2 ls = Pad.LeftStick, look = Pad.RightStick * (140f * dt * GameSettings.Mouse);
                move += ls;
                if (ls.magnitude > 0.9f) run = true;
                transform.Rotate(0f, look.x, 0f, Space.Self);
                _pitch = Mathf.Clamp(_pitch - look.y, -85f, 85f);
            }

            move = Vector2.ClampMagnitude(move, 1f);
            Vector3 horizontal = (transform.right * move.x + transform.forward * move.y) * (run ? runSpeed : walkSpeed);
            if (_cc.isGrounded)
            {
                _vy = -1f;
                if (jump) _vy = jumpSpeed;
            }
            else _vy -= gravity * dt;
            _cc.Move((horizontal + Vector3.up * _vy) * dt);
            _bob += horizontal.magnitude * dt * (_cc.isGrounded ? 1.6f : 0f);

            // Sicherheitsnetz: durch den Boden gefallen
            if (transform.position.y < respawn.y - 400f) { _cc.enabled = false; transform.position = respawn; _cc.enabled = true; _vy = 0f; }
        }

        private void LateUpdate()
        {
            if (cam == null) return;
            float bob = Mathf.Sin(_bob * 2.2f) * 0.035f;
            cam.transform.SetPositionAndRotation(transform.position + Vector3.up * (eyeHeight + bob), transform.rotation * Quaternion.Euler(_pitch, 0f, 0f));
        }
    }
}
