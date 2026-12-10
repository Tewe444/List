using UnityEngine;
using UnityEngine.InputSystem;

namespace BeyondTheSky
{
    /// <summary>
    /// Controller (Xbox / PlayStation). Belegung:
    /// linker Stick lenken (zu Fuß: laufen) · rechter Stick Gas/Gegenschub und seitlich (zu Fuß: umsehen)
    /// RT schießen · LT Raketen · LB/RB rollen · A Boost (zu Fuß: springen) · B bremsen
    /// X Jäger/Korvette (zu Fuß: hinsetzen, einsteigen) · Y Reiseantrieb · R3 aufstehen
    /// Steuerkreuz: hoch Autopilot · runter Ziel wählen · links Kamera · rechts Flugassistent
    /// Start Menü · View/Share Sternenkarte
    /// </summary>
    public static class Pad
    {
        public const float DeadZone = 0.18f;
        private static Gamepad G => Gamepad.current;
        public static bool Connected => G != null;

        private static Vector2 Stick(Vector2 v)
        {
            float m = v.magnitude;
            if (m < DeadZone) return Vector2.zero;
            return v / m * Mathf.Clamp01((m - DeadZone) / (1f - DeadZone));
        }

        public static Vector2 LeftStick => Vector2.ClampMagnitude((G != null ? Stick(G.leftStick.ReadValue()) : Vector2.zero) + TouchControls.Steer, 1f);
        /// <summary>Rechter Stick; per Touch: Gas/Zurück-Knopf (y) bzw. Umsehen beim Laufen.</summary>
        public static Vector2 RightStick => (G != null ? Stick(G.rightStick.ReadValue()) : Vector2.zero) + new Vector2(0f, TouchControls.Throttle) + TouchControls.Look;

        public static bool Fire => (G != null && G.rightTrigger.ReadValue() > 0.4f) || TouchControls.Fire;
        public static bool Missile => (G != null && G.leftTrigger.ReadValue() > 0.4f) || TouchControls.Missile;
        public static float Roll => G == null ? 0f : (G.leftShoulder.isPressed ? 1f : 0f) - (G.rightShoulder.isPressed ? 1f : 0f);
        public static bool Boost => (G != null && G.buttonSouth.isPressed) || TouchControls.Boost;
        public static bool Brake => (G != null && G.buttonEast.isPressed) || TouchControls.Brake;

        public static bool Jump => (G != null && G.buttonSouth.wasPressedThisFrame) || TouchControls.JumpTap;
        public static bool Switch => (G != null && G.buttonWest.wasPressedThisFrame) || TouchControls.SwitchTap;
        public static bool Interact => (G != null && G.buttonWest.wasPressedThisFrame) || TouchControls.InteractTap;
        public static bool Cruise => (G != null && G.buttonNorth.wasPressedThisFrame) || TouchControls.CruiseTap;
        public static bool StandUp => (G != null && G.rightStickButton.wasPressedThisFrame) || TouchControls.InteractTap;
        public static bool Autopilot => (G != null && G.dpad.up.wasPressedThisFrame) || TouchControls.AutopilotTap;
        public static bool Target => G != null && G.dpad.down.wasPressedThisFrame;
        public static bool Camera => (G != null && G.dpad.left.wasPressedThisFrame) || TouchControls.CameraTap;
        public static bool Assist => G != null && G.dpad.right.wasPressedThisFrame;
        public static bool Menu => (G != null && G.startButton.wasPressedThisFrame) || TouchControls.MenuTap;
        public static bool Map => (G != null && G.selectButton.wasPressedThisFrame) || TouchControls.MapTap;
    }
}
