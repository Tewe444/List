namespace BeyondTheSky
{
    /// <summary>Kurzes Vibrieren beim Tippen (Handy-Browser, sonst nichts).</summary>
    public static class Haptics
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        [System.Runtime.InteropServices.DllImport("__Internal")] private static extern void BTS_Vibrate(int ms);
        public static void Tap(int ms) { try { BTS_Vibrate(ms); } catch { } }
#else
        public static void Tap(int ms) { }
#endif
    }
}
