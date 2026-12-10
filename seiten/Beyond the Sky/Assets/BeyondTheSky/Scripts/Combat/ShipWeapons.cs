using UnityEngine;
using UnityEngine.InputSystem;

namespace BeyondTheSky
{
    /// <summary>
    /// Waffen eines Schiffs: Modelle an den Halterungen (Hardpoint_1–4), Feuern, Anbau-Menü (H).
    /// Linke Maustaste = Laser/Plasma/Railgun, rechte Maustaste = Raketen. Im Reiseflug gesperrt.
    /// </summary>
    [DefaultExecutionOrder(-50)]
    public class ShipWeapons : MonoBehaviour
    {
        public ShipController ship;
        public Transform[] hardpoints;
        public WeaponType[] loadout = new WeaponType[4];
        public string saveKey = "Ship";
        [Tooltip("Treffpunkt der Waffen vor dem Schiff (m), wenn nichts im Visier ist.")]
        public float convergence = 900f;
        [Tooltip("Schaden der Waffen dieses Schiffs (Gegner schwächer).")]
        public float damageScale = 1f;
        [Tooltip("Farbe der Schüsse (schwarz = Farbe der Waffe).")]
        public Color tint = Color.black;
        /// <summary>Schwenkbare Waffen (Gegner-KI): zielt auf diesen Punkt statt geradeaus.</summary>
        [System.NonSerialized] public bool useAimOverride;
        [System.NonSerialized] public Vector3 aimOverride;
        private int Team => _health != null ? _health.team : -1;
        private ShipHealth _health;

        private GameObject[] _models;
        private Transform[] _muzzles;
        private float[] _cooldown;
        private bool _built;

        public bool MenuOpen { get; private set; }
        public int MenuSelection { get; private set; }
        public Vector3 AimPoint { get; private set; }
        public Transform LockTarget { get; private set; }
        public int ShotsFired { get; private set; }

        private void Start()
        {
            if (!string.IsNullOrEmpty(saveKey)) Load();
            BuildAll();
        }

        // ---------- Ausrüstung ----------

        public void BuildAll()
        {
            int n = hardpoints != null ? hardpoints.Length : 0;
            if (loadout == null || loadout.Length != n) System.Array.Resize(ref loadout, n);
            if (_models != null)
                foreach (GameObject m in _models) if (m != null) CombatAssets.Kill(m);
            _models = new GameObject[n];
            _muzzles = new Transform[n];
            _cooldown = new float[n];
            for (int i = 0; i < n; i++) BuildModel(i);
            _built = true;
        }

        private void BuildModel(int i)
        {
            if (_models[i] != null) CombatAssets.Kill(_models[i]);
            _models[i] = null;
            _muzzles[i] = hardpoints[i];
            var assets = CombatAssets.Instance;
            GameObject src = assets != null ? assets.WeaponModel(loadout[i]) : null;
            if (src == null || hardpoints[i] == null) return;
            GameObject m = Instantiate(src, hardpoints[i]);
            m.name = "Weapon " + loadout[i];
            // Ausrichtung am Schiff, nicht an der Halterung (deren Drehung/Skalierung hängt vom FBX-Export ab)
            m.transform.localPosition = Vector3.zero;
            m.transform.rotation = ship != null ? ship.transform.rotation : hardpoints[i].rotation;
            Vector3 ls = hardpoints[i].lossyScale;
            Vector3 rs = ship != null ? ship.transform.lossyScale : Vector3.one;
            m.transform.localScale = new Vector3(rs.x / ls.x, rs.y / ls.y, rs.z / ls.z);
            foreach (Renderer r in m.GetComponentsInChildren<Renderer>()) r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.On;
            Transform muzzle = m.transform.Find("Muzzle");
            if (muzzle != null) _muzzles[i] = muzzle;
            _models[i] = m;
        }

        public void SetWeapon(int i, WeaponType t)
        {
            if (i < 0 || i >= loadout.Length) return;
            if (!_built) BuildAll();
            loadout[i] = t;
            BuildModel(i);
            Save();
        }

        public void CycleWeapon(int i, int dir)
        {
            if (i < 0 || i >= loadout.Length) return;
            int idx = System.Array.IndexOf(Weapons.All, loadout[i]);
            idx = (idx + dir + Weapons.All.Length) % Weapons.All.Length;
            SetWeapon(i, Weapons.All[idx]);
        }

        private void Load()
        {
            string s = PlayerPrefs.GetString("BTS_Loadout_" + saveKey, "");
            string[] parts = s.Split(',');
            for (int i = 0; i < loadout.Length && i < parts.Length; i++)
                if (int.TryParse(parts[i], out int v) && v >= 0 && v < Weapons.All.Length) loadout[i] = (WeaponType)v;
        }

        private void Save()
        {
            if (!Application.isPlaying || string.IsNullOrEmpty(saveKey)) return;
            var parts = new string[loadout.Length];
            for (int i = 0; i < loadout.Length; i++) parts[i] = ((int)loadout[i]).ToString();
            PlayerPrefs.SetString("BTS_Loadout_" + saveKey, string.Join(",", parts));
            PlayerPrefs.Save();
        }

        // ---------- Eingabe ----------

        private void Update()
        {
            if (ship == null) return;
            Keyboard kb = Keyboard.current;
            Mouse mouse = Mouse.current;
            if (MenuOpen)
            {
                MenuInput(kb);
                return;
            }
            if (!ship.controlsEnabled || kb == null || GameUI.Blocking) return;

            if (kb.hKey.wasPressedThisFrame)
            {
                OpenMenu();
                return;
            }
            bool locked = Cursor.lockState == CursorLockMode.Locked;
            bool primary = (locked && mouse != null && mouse.leftButton.isPressed) || Pad.Fire;
            bool secondary = (locked && mouse != null && mouse.rightButton.isPressed) || Pad.Missile;
            Tick(Time.deltaTime, primary, secondary);
        }

        private void OpenMenu()
        {
            if (ship.Cruise != ShipController.CruiseState.Off)
            {
                ship.ShowMessage("Waffen anbauen geht nicht im Reiseflug");
                return;
            }
            MenuOpen = true;
            ship.controlsEnabled = false;
            ship.ClearInputs();
            Cursor.lockState = CursorLockMode.None;
        }

        public void CloseMenu()
        {
            if (!MenuOpen) return;
            MenuOpen = false;
            ship.controlsEnabled = true;
        }

        private void MenuInput(Keyboard kb)
        {
            if (kb == null) return;
            if (kb.escapeKey.wasPressedThisFrame) GameUI.EscConsumedFrame = Time.frameCount;
            if (kb.hKey.wasPressedThisFrame || kb.escapeKey.wasPressedThisFrame || kb.enterKey.wasPressedThisFrame) { CloseMenu(); return; }
            int n = loadout.Length;
            if (kb.upArrowKey.wasPressedThisFrame || kb.wKey.wasPressedThisFrame) MenuSelection = (MenuSelection + n - 1) % n;
            if (kb.downArrowKey.wasPressedThisFrame || kb.sKey.wasPressedThisFrame) MenuSelection = (MenuSelection + 1) % n;
            if (kb.leftArrowKey.wasPressedThisFrame || kb.aKey.wasPressedThisFrame) CycleWeapon(MenuSelection, -1);
            if (kb.rightArrowKey.wasPressedThisFrame || kb.dKey.wasPressedThisFrame) CycleWeapon(MenuSelection, 1);
            Key[] digits = { Key.Digit1, Key.Digit2, Key.Digit3, Key.Digit4, Key.Digit5, Key.Digit6 };
            for (int i = 0; i < n && i < digits.Length; i++)
                if (kb[digits[i]].wasPressedThisFrame) { MenuSelection = i; CycleWeapon(i, 1); }
        }

        // ---------- Feuern ----------

        /// <summary>Ein Schritt: Ziel bestimmen, abkühlen, bei gedrückter Taste schießen. Auch für Tests.</summary>
        public void Tick(float dt, bool primary, bool secondary)
        {
            if (!_built) BuildAll();
            if (_health == null) _health = GetComponent<ShipHealth>();
            Transform s = ship.transform;
            Vector3 fwd = s.forward;
            Vector3 front = s.position + fwd * ship.hullHalfLength;
            AimPoint = useAimOverride ? aimOverride
                : Projectile.Cast(front, fwd, 4000f, Team, out RaycastHit hit) ? hit.point : s.position + fwd * convergence;
            LockTarget = null;
            int n = Physics.SphereCastNonAlloc(front, 35f, fwd, _lockHits, 5000f, Projectile.HitMask, QueryTriggerInteraction.Ignore);
            float best = float.MaxValue;
            for (int k = 0; k < n; k++)
            {
                Collider c = _lockHits[k].collider;
                if (c.transform.IsChildOf(s) || !Projectile.Hostile(c, Team)) continue;
                // Gegner zuerst, dann der Nächste
                float score = _lockHits[k].distance - (c.GetComponentInParent<ShipHealth>() != null ? 10000f : 0f);
                if (score < best) { best = score; var h = c.GetComponentInParent<ShipHealth>(); LockTarget = h != null ? h.transform : c.transform; }
            }

            for (int i = 0; i < _cooldown.Length; i++) _cooldown[i] -= dt;
            if (!primary && !secondary) return;
            if (ship.Cruise != ShipController.CruiseState.Off)
            {
                if (primary || secondary) ship.ShowMessage("Waffen im Reiseflug gesperrt");
                return;
            }
            for (int i = 0; i < loadout.Length; i++)
            {
                WeaponType t = loadout[i];
                if (t == WeaponType.None || _cooldown[i] > 0f) continue;
                WeaponStats st = Weapons.Get(t);
                if (st.secondary ? !secondary : !primary) continue;
                _cooldown[i] = st.interval;
                Fire(i, t, st);
            }
        }

        private static readonly RaycastHit[] _lockHits = new RaycastHit[32];

        private void Fire(int i, WeaponType t, WeaponStats st)
        {
            Transform muzzle = _muzzles[i] != null ? _muzzles[i] : transform;
            Vector3 from = muzzle.position;
            Vector3 dir = (AimPoint - from).normalized;
            if (Vector3.Dot(dir, ship.transform.forward) < 0.9f) dir = ship.transform.forward;
            ShotsFired++;
            GameAudio.Shot(t, from, Team != ShipHealth.PlayerTeam);

            if (t == WeaponType.Rail)
            {
                Vector3 to = from + dir * st.range;
                if (tint.maxColorComponent > 0f) st.color = tint;
                if (Projectile.Cast(from, dir, st.range, Team, out RaycastHit hit))
                {
                    to = hit.point;
                    Projectile.Damage(hit.collider, st.damage * damageScale, hit.point);
                    FxFlash.Spawn(hit.point, st.color, 1f, 9f, 0.4f, null, 40f);
                    GameAudio.Play(Sfx.Explosion, hit.point, 0.45f, 1.4f, 50f);
                }
                FxBeam.Spawn(from, to, st.color, 0.5f, 0.35f);
                FxFlash.Spawn(from, st.color, 0.8f, 3.5f, 0.12f, muzzle);
                return;
            }
            Vector3 launchDir = t == WeaponType.Missile ? (ship.transform.forward - ship.transform.up * 0.15f).normalized : dir;
            Projectile.Spawn(t, from + launchDir * 0.5f, launchDir, ship.Velocity, t == WeaponType.Missile ? LockTarget : null, Team, damageScale, tint);
            if (tint.maxColorComponent > 0f) st.color = tint;
            FxFlash.Spawn(from, st.color, 0.4f, t == WeaponType.Missile ? 3f : 1.8f, 0.07f, muzzle);
        }

        // ---------- Anzeige ----------

        private void OnGUI()
        {
            if (ship == null || (!ship.controlsEnabled && !MenuOpen) || GameUI.Blocking || GameUI.Cinematic) return;
            Camera cam = Camera.main;

            if (MenuOpen)
            {
                var box = new Rect(Screen.width * 0.5f - 220f, Screen.height * 0.5f - 150f, 440f, 288f);
                GUI.Box(box, GUIContent.none, Hud.Panel);
                GUI.Label(new Rect(box.x + 20, box.y + 16, 400, 24), $"Waffen anbauen  <color={Hud.FaintHex}>{ship.name}</color>", Hud.Body);
                for (int i = 0; i < loadout.Length; i++)
                {
                    float y = box.y + 56 + i * 44;
                    bool sel = i == MenuSelection;
                    if (sel) Hud.Fill(new Rect(box.x + 12, y - 2, 2, 36), Hud.Accent);
                    GUI.Label(new Rect(box.x + 24, y + 6, 160, 24), $"<color={(sel ? "#e0e8f2" : Hud.DimHex)}>Halterung {i + 1}</color>", Hud.Body);
                    if (GUI.Button(new Rect(box.x + 180, y, 36, 32), "<", Hud.Button)) { MenuSelection = i; CycleWeapon(i, -1); }
                    WeaponStats st = Weapons.Get(loadout[i]);
                    GUI.Label(new Rect(box.x + 220, y + 6, 160, 24), st.name, new GUIStyle(Hud.Body) { alignment = TextAnchor.UpperCenter });
                    if (GUI.Button(new Rect(box.x + 384, y, 36, 32), ">", Hud.Button)) { MenuSelection = i; CycleWeapon(i, 1); }
                }
                GUI.Label(new Rect(box.x + 20, box.y + 236, 400, 40),
                    $"<color={Hud.FaintHex}>W/S Halterung · A/D Waffe · 1–4 direkt · H fertig\nLinke Maus: Laser, Plasma, Railgun · rechte Maus: Raketen</color>", Hud.Small);
                return;
            }

            if (cam == null || ship.Cruise != ShipController.CruiseState.Off) return;
            Vector3 sp = cam.WorldToScreenPoint(AimPoint);
            if (sp.z > 0f)
            {
                var c = new Vector2(sp.x, Screen.height - sp.y);
                Hud.Fill(new Rect(c.x - 9f, c.y - 0.75f, 6f, 1.5f), Hud.Text);
                Hud.Fill(new Rect(c.x + 3f, c.y - 0.75f, 6f, 1.5f), Hud.Text);
                Hud.Fill(new Rect(c.x - 0.75f, c.y - 9f, 1.5f, 6f), Hud.Text);
                Hud.Fill(new Rect(c.x - 0.75f, c.y + 3f, 1.5f, 6f), Hud.Text);
            }
            if (LockTarget != null && HasSecondary())
            {
                Vector3 tp = cam.WorldToScreenPoint(LockTarget.position);
                if (tp.z > 0f) Hud.Brackets(new Vector2(tp.x, Screen.height - tp.y), 26f, Hud.Accent, 10f);
            }
            string line = "";
            for (int i = 0; i < loadout.Length; i++)
                if (loadout[i] != WeaponType.None)
                    line += $"<color={(_cooldown != null && _cooldown[i] > 0.05f ? Hud.FaintHex : Hud.DimHex)}>{i + 1}  {Weapons.Get(loadout[i]).name}</color>     ";
            Hud.Label(new Rect(24, Screen.height - 40, 900, 20), line.Length > 0 ? line : $"<color={Hud.DimHex}>Keine Waffen · H anbauen</color>", Hud.Small);
        }

        private bool HasSecondary()
        {
            foreach (WeaponType t in loadout) if (Weapons.Get(t).secondary) return true;
            return false;
        }
    }
}
