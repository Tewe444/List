using UnityEngine;
using UnityEngine.InputSystem;

namespace BeyondTheSky
{
    /// <summary>
    /// Freie Kamera zum Erkunden des Universums, bis das Schiff in Schritt 4 kommt.
    /// Klick: Maus fangen · Esc: Maus freigeben · WASD: fliegen · Leertaste/Strg: hoch/runter
    /// Q/E: rollen · Shift: ×10 · Mausrad: Tempo · 1–7: Tempo-Stufen (6/7 = sehr schnell zum Planeten-Besuchen)
    /// </summary>
    public class FreeFlyCamera : MonoBehaviour
    {
        public float speed = 60f;
        public float lookSensitivity = 0.12f;
        public float rollSpeed = 70f;

        private Vector3 _velocity;

        public float CurrentSpeed => _velocity.magnitude;

        private static readonly float[] Presets = { 20f, 250f, 2_000f, 10_000f, 100_000f, 1_000_000f, 20_000_000f };

        private void Update()
        {
            Keyboard kb = Keyboard.current;
            Mouse mouse = Mouse.current;
            if (kb == null || mouse == null) return;
            float dt = Time.unscaledDeltaTime;

            if (mouse.leftButton.wasPressedThisFrame && Cursor.lockState != CursorLockMode.Locked)
            {
                Cursor.lockState = CursorLockMode.Locked;
                Cursor.visible = false;
            }
            if (kb.escapeKey.wasPressedThisFrame)
            {
                Cursor.lockState = CursorLockMode.None;
                Cursor.visible = true;
            }

            if (Cursor.lockState == CursorLockMode.Locked)
            {
                Vector2 d = mouse.delta.ReadValue() * lookSensitivity;
                transform.Rotate(-d.y, d.x, 0f, Space.Self);
            }

            float roll = (kb.qKey.isPressed ? 1f : 0f) - (kb.eKey.isPressed ? 1f : 0f);
            if (roll != 0f) transform.Rotate(0f, 0f, roll * rollSpeed * dt, Space.Self);

            float scroll = mouse.scroll.ReadValue().y;
            if (scroll != 0f) speed = Mathf.Clamp(speed * (scroll > 0f ? 1.25f : 0.8f), 2f, 20_000_000f);

            if (kb.digit1Key.wasPressedThisFrame) speed = Presets[0];
            if (kb.digit2Key.wasPressedThisFrame) speed = Presets[1];
            if (kb.digit3Key.wasPressedThisFrame) speed = Presets[2];
            if (kb.digit4Key.wasPressedThisFrame) speed = Presets[3];
            if (kb.digit5Key.wasPressedThisFrame) speed = Presets[4];
            if (kb.digit6Key.wasPressedThisFrame) speed = Presets[5];
            if (kb.digit7Key.wasPressedThisFrame) speed = Presets[6];

            Vector3 input = Vector3.zero;
            if (kb.wKey.isPressed) input += Vector3.forward;
            if (kb.sKey.isPressed) input += Vector3.back;
            if (kb.dKey.isPressed) input += Vector3.right;
            if (kb.aKey.isPressed) input += Vector3.left;
            if (kb.spaceKey.isPressed) input += Vector3.up;
            if (kb.leftCtrlKey.isPressed) input += Vector3.down;

            float mult = kb.leftShiftKey.isPressed ? 10f : 1f;
            Vector3 target = transform.TransformDirection(Vector3.ClampMagnitude(input, 1f)) * speed * mult;
            _velocity = Vector3.Lerp(_velocity, target, 1f - Mathf.Exp(-5f * dt));
            transform.position += _velocity * dt;
        }
    }
}
