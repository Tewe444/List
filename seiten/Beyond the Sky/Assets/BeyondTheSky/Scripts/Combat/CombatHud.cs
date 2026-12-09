using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>Kampfanzeige: Schild/Hülle, Gegner-Markierungen (auch am Bildrand), Meteoritenwarnung, Zerstörung.</summary>
    public class CombatHud : MonoBehaviour
    {
        public MeteorShower meteors;
        private GUIStyle _style, _center, _big;
        private Texture2D _white;

        private readonly System.Collections.Generic.List<Vector2> _edgeMarks = new System.Collections.Generic.List<Vector2>();

        private void OnGUI()
        {
            PlayerFleet fleet = PlayerFleet.Instance;
            if (fleet == null || fleet.Active == null || GameUI.Blocking || GameUI.Cinematic) return;

            if (!string.IsNullOrEmpty(fleet.DeathText))
            {
                Hud.Label(new Rect(0, Screen.height * 0.4f, Screen.width, 36), $"<color={Hud.AccentHex}><size=24>{fleet.DeathText}</size></color>", Hud.Center);
                Hud.Label(new Rect(0, Screen.height * 0.4f + 38, Screen.width, 24), $"{fleet.RespawnIn:F0} s", Hud.CenterSmall);
                return;
            }

            ShipController ship = fleet.Active;
            var h = ship.GetComponent<ShipHealth>();
            if (h != null)
            {
                float y = Screen.height - 104;
                Hud.Meter(24, y, 180, h.shield / h.maxShield, "Schild", $"{h.shield:F0}", false);
                Hud.Meter(24, y + 30, 180, h.hull / h.maxHull, "Hülle", $"{h.hull:F0}", h.hull / h.maxHull < 0.3f);
            }

            // Meteoritenschauer: eine Zeile, Bernstein
            if (meteors != null && meteors.State != MeteorShower.Phase.Idle)
            {
                string side = MeteorShower.Side(ship, -meteors.Direction);
                string t = meteors.State == MeteorShower.Phase.Warning
                    ? $"Meteoritenschauer in {meteors.PhaseLeft:F0} s  ·  {side}"
                    : $"Meteoritenschauer {side}  ·  noch {meteors.PhaseLeft:F0} s";
                Hud.Label(new Rect(0, Screen.height * 0.17f, Screen.width, 28), $"<color={Hud.AccentHex}>{t}</color>", Hud.Center);
            }

            // Gegner: Eckwinkel im Bild, kleine Rauten am Rand (dicht beieinander = eine Raute)
            Camera cam = Camera.main;
            if (cam == null) return;
            int count = 0;
            _edgeMarks.Clear();
            Color acc = Hud.Accent;
            foreach (EnemyAI e in EnemyAI.Active)
            {
                if (e == null || e.health == null || e.health.Dead) continue;
                count++;
                Vector3 p = e.transform.position;
                float dist = Vector3.Distance(p, ship.transform.position);
                Vector3 sp = cam.WorldToScreenPoint(p);
                bool onScreen = sp.z > 0f && sp.x > 0 && sp.x < Screen.width && sp.y > 0 && sp.y < Screen.height;
                if (onScreen)
                {
                    var c = new Vector2(sp.x, Screen.height - sp.y);
                    Hud.Brackets(c, 16f, acc);
                    Hud.Fill(new Rect(c.x - 16f, c.y - 24f, 32f, 1.5f), Hud.Faint);
                    Hud.Fill(new Rect(c.x - 16f, c.y - 24f, 32f * Mathf.Clamp01(e.health.hull / e.health.maxHull), 1.5f), acc);
                    Hud.Label(new Rect(c.x - 60, c.y + 20, 120, 18), $"<color={Hud.AccentHex}>{dist:F0} m</color>", Hud.CenterSmall);
                }
                else
                {
                    Vector3 dir = cam.transform.InverseTransformDirection((p - cam.transform.position).normalized);
                    Vector2 d2 = new Vector2(dir.x, -dir.y).normalized;
                    Vector2 c = new Vector2(Screen.width, Screen.height) * 0.5f;
                    Vector2 edge = c + d2 * Mathf.Min(c.x, c.y) * 0.85f;
                    bool near = false;
                    foreach (Vector2 m in _edgeMarks) if ((m - edge).sqrMagnitude < 40f * 40f) { near = true; break; }
                    if (near) continue;
                    _edgeMarks.Add(edge);
                    Hud.Label(new Rect(edge.x - 50, edge.y - 10, 100, 20), $"<color={Hud.AccentHex}>◆  {dist / 1000f:F1} km</color>", Hud.CenterSmall);
                }
            }
            if (count > 0)
                Hud.Label(new Rect(Screen.width - 224, Screen.height - 44, 200, 20), $"<color={Hud.AccentHex}>{count}</color>  {(count == 1 ? "Gegner" : "Gegner")}",
                    new GUIStyle(Hud.Small) { alignment = TextAnchor.UpperRight });
        }
    }
}
