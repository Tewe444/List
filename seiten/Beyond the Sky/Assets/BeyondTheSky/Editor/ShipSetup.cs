using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;

namespace BeyondTheSky.EditorTools
{
    /// <summary>
    /// Richtet die Spieler-Korvette ein: Import des Blender-Modells (Tools/Blender/build_ship.py),
    /// URP-Materialien mit Panel-Textur, Steuerung, Triebwerks-Effekte.
    /// </summary>
    public static class ShipSetup
    {
        public const string ModelPath = "Assets/BeyondTheSky/Models/Corvette.fbx";
        public const string FighterPath = "Assets/BeyondTheSky/Models/Fighter.fbx";
        public const string WeaponsPath = "Assets/BeyondTheSky/Models/Weapons.fbx";
        public const string RaiderPath = "Assets/BeyondTheSky/Models/Raider.fbx";
        private const string FighterTexDir = "Assets/BeyondTheSky/Models/Textures";
        private const string HullAlbedoPath = ProjectSetup.GeneratedDir + "/Hull_Albedo.png";
        private const string HullNormalPath = ProjectSetup.GeneratedDir + "/Hull_Normal.png";

        public static Dictionary<string, Material> CreateMaterials()
        {
            if (!File.Exists(HullAlbedoPath) || !File.Exists(HullNormalPath))
            {
                HullTextureBaker.Bake(2048, 0x5A1F0E11UL, out Color32[] albedo, out Color32[] normal);
                ProjectSetup.WritePng(HullAlbedoPath, albedo);
                ProjectSetup.WritePng(HullNormalPath, normal);
                AssetDatabase.ImportAsset(HullAlbedoPath, ImportAssetOptions.ForceUpdate);
                AssetDatabase.ImportAsset(HullNormalPath, ImportAssetOptions.ForceUpdate);
                ProjectSetup.ConfigureTexture(HullAlbedoPath, false);
                ProjectSetup.ConfigureTexture(HullNormalPath, true);
            }
            var panelAlbedo = AssetDatabase.LoadAssetAtPath<Texture2D>(HullAlbedoPath);
            var panelNormal = AssetDatabase.LoadAssetAtPath<Texture2D>(HullNormalPath);
            Shader lit = Shader.Find("Universal Render Pipeline/Lit");

            var mats = new Dictionary<string, Material>();
            Material Make(string name, Color color, float smooth, float metal, bool panels, Color emission = default)
            {
                string path = $"{ProjectSetup.MaterialDir}/Ship_{name}.mat";
                var m = AssetDatabase.LoadAssetAtPath<Material>(path);
                if (m == null)
                {
                    m = new Material(lit);
                    AssetDatabase.CreateAsset(m, path);
                }
                m.shader = lit;
                m.SetColor("_BaseColor", color);
                m.SetFloat("_Smoothness", smooth);
                m.SetFloat("_Metallic", metal);
                m.SetTexture("_BaseMap", panels ? panelAlbedo : null);
                m.SetTexture("_BumpMap", panels ? panelNormal : null);
                if (panels) m.EnableKeyword("_NORMALMAP"); else m.DisableKeyword("_NORMALMAP");
                m.SetFloat("_BumpScale", 1f);
                if (emission.maxColorComponent > 0f)
                {
                    m.EnableKeyword("_EMISSION");
                    m.SetColor("_EmissionColor", emission);
                    // "None" deutet Unity als "Emission schwarz" und schaltet das Leuchten beim Prüfen wieder ab
                    m.globalIlluminationFlags = MaterialGlobalIlluminationFlags.RealtimeEmissive;
                }
                else
                {
                    m.DisableKeyword("_EMISSION");
                    m.globalIlluminationFlags = MaterialGlobalIlluminationFlags.EmissiveIsBlack;
                }
                m.enableInstancing = true;
                EditorUtility.SetDirty(m);
                mats[name] = m;
                return m;
            }

            Make("Hull", new Color(0.82f, 0.83f, 0.85f), 0.55f, 0.3f, true);
            Make("HullDark", new Color(0.2f, 0.21f, 0.23f), 0.45f, 0.55f, true);
            Make("Trim", new Color(0.95f, 0.42f, 0.08f), 0.5f, 0.2f, true);
            Make("Glass", new Color(0.02f, 0.03f, 0.05f), 0.96f, 0.9f, false);
            // Fensterglas im Innenraum: durchsichtig, leicht bläulich, spiegelt etwas
            Material wg = Make("WindowGlass", new Color(0.6f, 0.75f, 0.9f, 0.1f), 0.97f, 0f, false);
            wg.SetFloat("_Surface", 1f);
            wg.SetFloat("_Blend", 0f);
            wg.SetFloat("_SrcBlend", 5f);   // SrcAlpha
            wg.SetFloat("_DstBlend", 10f);  // OneMinusSrcAlpha
            wg.SetFloat("_SrcBlendAlpha", 1f);
            wg.SetFloat("_DstBlendAlpha", 10f);
            wg.SetFloat("_ZWrite", 0f);
            wg.SetOverrideTag("RenderType", "Transparent");
            wg.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
            wg.renderQueue = 3000;
            EditorUtility.SetDirty(wg);
            Make("EngineGlow", new Color(0.1f, 0.15f, 0.2f), 0.3f, 0f, false, new Color(0.35f, 0.65f, 1f) * 2f);
            Make("NavRed", new Color(0.3f, 0.02f, 0.02f), 0.6f, 0f, false, new Color(1f, 0.08f, 0.04f) * 6f);
            Make("NavGreen", new Color(0.02f, 0.3f, 0.05f), 0.6f, 0f, false, new Color(0.08f, 1f, 0.2f) * 6f);
            // Gegner
            Make("EnemyHull", new Color(0.32f, 0.2f, 0.2f), 0.5f, 0.6f, true);
            Make("EnemyGlow", new Color(0.3f, 0.02f, 0.02f), 0.6f, 0f, false, new Color(1f, 0.08f, 0.05f) * 7f);
            // Innenraum
            Make("InteriorWall", new Color(0.6f, 0.62f, 0.64f), 0.35f, 0.1f, true);
            Make("InteriorFloor", new Color(0.22f, 0.23f, 0.24f), 0.5f, 0.6f, true);
            Make("InteriorTrim", new Color(0.3f, 0.32f, 0.35f), 0.55f, 0.6f, true);
            Make("Screen", new Color(0.02f, 0.05f, 0.08f), 0.9f, 0f, false, new Color(0.25f, 0.65f, 1f) * 1.6f);
            Make("LightStrip", new Color(0.9f, 0.9f, 0.85f), 0.5f, 0f, false, new Color(1f, 0.93f, 0.8f) * 3f);
            Make("Seat", new Color(0.1f, 0.1f, 0.11f), 0.3f, 0f, false);
            Make("Reactor", new Color(0.1f, 0.3f, 0.35f), 0.8f, 0f, false, new Color(0.3f, 0.9f, 1f) * 4f);
            return mats;
        }

        /// <summary>Import-Einstellungen: Meter-Maßstab, Materialien auf unsere URP-Materialien umleiten.</summary>
        public static void ConfigureModel(Dictionary<string, Material> mats)
        {
            ConfigureModel(ModelPath, mats);
            ConfigureModel(WeaponsPath, mats);
            ConfigureModel(RaiderPath, mats);
            mats["Fighter"] = CreateFighterMaterial();
            ConfigureModel(FighterPath, mats);
        }

        /// <summary>Material des Jägers aus den Texturen des Original-Modells (Farbe, Normalen, Metall/Glätte).</summary>
        private static Material CreateFighterMaterial()
        {
            string albedo = FighterTexDir + "/Fighter_Albedo.png", normal = FighterTexDir + "/Fighter_Normal.png", ms = FighterTexDir + "/Fighter_MetallicSmooth.png";
            if (File.Exists(albedo)) ProjectSetup.ConfigureTexture(albedo, false);
            if (File.Exists(normal)) ProjectSetup.ConfigureTexture(normal, true);
            if (File.Exists(ms))
            {
                ProjectSetup.ConfigureTexture(ms, false);
                var imp = (TextureImporter)AssetImporter.GetAtPath(ms);
                imp.sRGBTexture = false;
                imp.SaveAndReimport();
            }
            string path = $"{ProjectSetup.MaterialDir}/Ship_Fighter.mat";
            Shader lit = Shader.Find("Universal Render Pipeline/Lit");
            var m = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (m == null)
            {
                m = new Material(lit);
                AssetDatabase.CreateAsset(m, path);
            }
            m.shader = lit;
            m.SetColor("_BaseColor", Color.white);
            m.SetTexture("_BaseMap", AssetDatabase.LoadAssetAtPath<Texture2D>(albedo));
            var nrm = AssetDatabase.LoadAssetAtPath<Texture2D>(normal);
            m.SetTexture("_BumpMap", nrm);
            if (nrm != null) m.EnableKeyword("_NORMALMAP");
            var mst = AssetDatabase.LoadAssetAtPath<Texture2D>(ms);
            m.SetTexture("_MetallicGlossMap", mst);
            if (mst != null) m.EnableKeyword("_METALLICSPECGLOSSMAP");
            m.SetFloat("_Smoothness", 1f);
            m.SetFloat("_SmoothnessTextureChannel", 0f);
            m.SetFloat("_Metallic", 1f);
            m.globalIlluminationFlags = MaterialGlobalIlluminationFlags.EmissiveIsBlack;
            m.enableInstancing = true;
            EditorUtility.SetDirty(m);
            return m;
        }

        private static void ConfigureModel(string modelPath, Dictionary<string, Material> mats)
        {
            var importer = AssetImporter.GetAtPath(modelPath) as ModelImporter;
            if (importer == null)
            {
                Debug.LogError("[Beyond the Sky] Modell fehlt: " + modelPath + " – Blender-Skript in Tools/Blender ausführen.");
                return;
            }
            importer.globalScale = 1f;
            importer.useFileScale = true;
            importer.importCameras = false;
            importer.importLights = false;
            importer.importAnimation = false;
            importer.animationType = ModelImporterAnimationType.None;
            importer.importNormals = ModelImporterNormals.Import;
            importer.importTangents = ModelImporterTangents.CalculateMikk;
            importer.materialImportMode = ModelImporterMaterialImportMode.ImportStandard;
            foreach (var kv in mats)
                importer.AddRemap(new AssetImporter.SourceAssetIdentifier(typeof(Material), kv.Key), kv.Value);
            importer.SaveAndReimport();
        }

        /// <summary>
        /// Innenraum: Lampen im Schiff, unsichtbare Physik-Kopie (Proxy) zum Laufen, Spielfigur, Autopilot.
        /// </summary>
        private static void BuildInterior(Transform root, GameObject inst, ShipController ship, System.Func<string, Transform> find)
        {
            // Lampen (ohne Schatten, kleine Reichweite)
            (string name, Vector3 pos, Color color, float intensity, float range)[] lamps =
            {
                ("Lamp_Engine", new Vector3(0f, 1.2f, -17.5f), new Color(0.45f, 0.85f, 1f), 5f, 9f),
                ("Lamp_CommonA", new Vector3(0f, 1.3f, -11f), new Color(1f, 0.85f, 0.65f), 4.5f, 9f),
                ("Lamp_CommonB", new Vector3(0f, 1.3f, -5f), new Color(1f, 0.85f, 0.65f), 4.5f, 9f),
                ("Lamp_Hall", new Vector3(0f, 1.3f, 0.8f), new Color(1f, 0.9f, 0.75f), 3.5f, 7f),
                ("Lamp_Ramp", new Vector3(0f, 2.8f, 6.5f), new Color(1f, 0.9f, 0.75f), 3f, 7f),
                ("Lamp_Bridge", new Vector3(0f, 3.6f, 12.5f), new Color(0.7f, 0.85f, 1f), 3f, 7f),
            };
            var lampRoot = new GameObject("Interior Lights").transform;
            lampRoot.SetParent(root, false);
            foreach (var l in lamps)
            {
                var go = new GameObject(l.name);
                go.transform.SetParent(lampRoot, false);
                go.transform.localPosition = l.pos;
                var light = go.AddComponent<Light>();
                light.type = LightType.Point;
                light.color = l.color;
                light.intensity = l.intensity;
                light.range = l.range;
                light.shadows = LightShadows.None;
            }

            // Proxy: Kollisions-Kopie des Innenraums, steht still am Nullpunkt (verschiebt sich nicht mit)
            var proxy = new GameObject("Interior Proxy");
            proxy.AddComponent<IgnoreFloatingOrigin>();
            proxy.layer = InteriorPlayer.ProxyLayer;
            int colliders = 0;
            foreach (MeshFilter mf in inst.GetComponentsInChildren<MeshFilter>(true))
            {
                string n = mf.name;
                bool solid = n.StartsWith("Interior_") || n == "Hull"; // Glaskuppel nicht: sie hing über der Rampe auf Kopfhöhe
                if (!solid || mf.sharedMesh == null) continue;
                if (n.Contains("Light") || n.Contains("Screen")) continue;
                Matrix4x4 m = root.worldToLocalMatrix * mf.transform.localToWorldMatrix;
                var c = new GameObject("C_" + n) { layer = InteriorPlayer.ProxyLayer };
                c.transform.SetParent(proxy.transform, false);
                c.transform.localPosition = m.GetColumn(3);
                c.transform.localRotation = m.rotation;
                c.transform.localScale = m.lossyScale;
                c.AddComponent<MeshCollider>().sharedMesh = mf.sharedMesh;
                colliders++;
            }

            var playerGo = new GameObject("Crew Member") { layer = InteriorPlayer.ProxyLayer };
            playerGo.transform.SetParent(proxy.transform, false);
            var cc = playerGo.AddComponent<CharacterController>();
            cc.height = 1.8f;
            cc.radius = 0.32f;
            cc.center = new Vector3(0f, 0.9f, 0f);
            cc.slopeLimit = 40f;
            cc.stepOffset = 0.3f;
            cc.skinWidth = 0.04f;
            var player = playerGo.AddComponent<InteriorPlayer>();
            player.proxyRoot = proxy.transform;

            var autopilot = root.gameObject.AddComponent<ShipAutopilot>();
            autopilot.ship = ship;
            var crew = root.gameObject.AddComponent<ShipCrew>();
            crew.ship = ship;
            crew.autopilot = autopilot;
            crew.player = player;
            Transform seat = find("PilotSeat"), stand = find("BridgeStand");
            if (seat != null) crew.seatLocal = root.InverseTransformPoint(seat.position);
            if (stand != null) crew.standLocal = root.InverseTransformPoint(stand.position);
            Transform hatch = find("FighterHatch");
            if (hatch != null) crew.hatchLocal = root.InverseTransformPoint(hatch.position);
            Debug.Log($"[Beyond the Sky] SCHIFF Innenraum: {colliders} Kollisionsteile, Sitz {crew.seatLocal}, Aufstehpunkt {crew.standLocal}, Jäger-Luke {crew.hatchLocal}");
        }

        /// <summary>Baut die Korvette (Mutterschiff mit Innenraum) in die offene Szene.</summary>
        public static ShipController BuildShip(Material flameMaterial)
        {
            ShipController ship = BuildFrom("Corvette", ModelPath, flameMaterial, out GameObject inst);
            if (inst == null) return ship;
            BuildInterior(ship.transform, inst, ship, n => FindIn(inst, n));
            AddWeapons(ship, inst, "Corvette", new[] { WeaponType.Rail, WeaponType.Rail, WeaponType.Plasma, WeaponType.Plasma });
            AddHitShape(ship, inst, ShipHealth.PlayerTeam, 400f, 700f, 30f);
            return ship;
        }

        /// <summary>Baut den Jäger (Modell space_fighter.glb über Tools/Blender/import_fighter.py).</summary>
        public static ShipController BuildFighter(Material flameMaterial)
        {
            ShipController ship = BuildFrom("Fighter", FighterPath, flameMaterial, out GameObject inst);
            // wendiger und schneller als die Korvette
            ship.maxSpeed = 300f;
            ship.boostSpeed = 600f;
            ship.forwardAccel = 75f;
            ship.boostAccel = 170f;
            ship.strafeSpeed = 95f;
            ship.strafeAccel = 50f;
            ship.pitchRate = 80f;
            ship.yawRate = 62f;
            ship.rollRate = 170f;
            ship.angularSpinUp = 0.45f;
            ship.driftAccel = 200f;
            ship.maxBank = 24f;
            ship.hullRadius = 4.5f;
            ship.hullHalfLength = 14f;
            var fx = ship.GetComponent<EngineEffects>();
            if (fx != null && inst != null)
            {
                fx.engines = new[] { FindIn(inst, "Engine_C") };
                fx.engineRadius = new[] { 1.15f };
            }
            if (inst != null)
            {
                AddWeapons(ship, inst, "Fighter", new[] { WeaponType.Laser, WeaponType.Laser, WeaponType.Missile, WeaponType.Missile });
                AddHitShape(ship, inst, ShipHealth.PlayerTeam, 120f, 150f, 12f);
            }
            return ship;
        }

        /// <summary>Vorlage für Piraten-Drohnen (inaktiv in der Szene, der EnemySpawner kopiert sie).</summary>
        public static GameObject BuildRaiderTemplate(Material flameMaterial)
        {
            ShipController ship = BuildFrom("Raider Template", RaiderPath, flameMaterial, out GameObject inst);
            ship.controlsEnabled = false;
            ship.maxSpeed = 270f;
            ship.boostSpeed = 470f;
            ship.forwardAccel = 70f;
            ship.boostAccel = 150f;
            ship.pitchRate = 70f;
            ship.yawRate = 55f;
            ship.rollRate = 150f;
            ship.angularSpinUp = 0.35f;
            ship.driftAccel = 220f;
            ship.maxBank = 22f;
            ship.hullRadius = 2.5f;
            ship.hullHalfLength = 5f;
            var fx = ship.GetComponent<EngineEffects>();
            if (fx != null && inst != null)
            {
                fx.engines = new[] { FindIn(inst, "Engine_C") };
                fx.engineRadius = new[] { 0.9f };
                fx.glowColor = new Color(1f, 0.25f, 0.15f);
                fx.cruiseColor = fx.glowColor;
            }
            if (inst != null)
            {
                AddWeapons(ship, inst, "", new[] { WeaponType.Laser, WeaponType.Laser });
                var w = ship.GetComponent<ShipWeapons>();
                w.damageScale = 0.25f;
                w.tint = new Color(0.85f, 0.25f, 1f) * 8f;
                AddHitShape(ship, inst, ShipHealth.EnemyTeam, 30f, 60f, 8f);
            }
            var ai = ship.gameObject.AddComponent<EnemyAI>();
            ai.ship = ship;
            ai.weapons = ship.GetComponent<ShipWeapons>();
            ai.health = ship.GetComponent<ShipHealth>();
            ship.gameObject.SetActive(false);
            return ship.gameObject;
        }

        /// <summary>
        /// Trefferform: konvexe Kollisionsteile (Ebene "Ships") für alle größeren Außenteile, kinematischer Rigidbody,
        /// dazu Schild und Hülle.
        /// </summary>
        private static void AddHitShape(ShipController ship, GameObject inst, int team, float shield, float hull, float size)
        {
            var rb = ship.gameObject.AddComponent<Rigidbody>();
            rb.isKinematic = true;
            rb.useGravity = false;
            int parts = 0;
            foreach (MeshFilter mf in inst.GetComponentsInChildren<MeshFilter>(true))
            {
                string n = mf.name;
                if (mf.sharedMesh == null || n.StartsWith("Interior_") || n.Contains("Light") || n.Contains("Screen")) continue;
                if (mf.sharedMesh.bounds.size.magnitude * mf.transform.lossyScale.x < 1.5f) continue;
                var c = new GameObject("Hit_" + n) { layer = ShipController.ShipLayer };
                c.transform.SetParent(mf.transform, false);
                var mc = c.AddComponent<MeshCollider>();
                mc.sharedMesh = mf.sharedMesh;
                mc.convex = true;
                parts++;
            }
            var h = ship.gameObject.AddComponent<ShipHealth>();
            h.team = team;
            h.maxShield = h.shield = shield;
            h.maxHull = h.hull = hull;
            h.size = size;
            Debug.Log($"[Beyond the Sky] SCHIFF {ship.name}: {parts} Trefferteile, Schild {shield}, Hülle {hull}");
        }

        private static Transform FindIn(GameObject inst, string n)
        {
            foreach (Transform t in inst.GetComponentsInChildren<Transform>(true))
                if (t.name == n) return t;
            return null;
        }

        private static void AddWeapons(ShipController ship, GameObject inst, string key, WeaponType[] defaults)
        {
            var w = ship.gameObject.AddComponent<ShipWeapons>();
            w.ship = ship;
            w.saveKey = key;
            var hps = new List<Transform>();
            for (int i = 1; i <= 4; i++)
            {
                Transform t = FindIn(inst, "Hardpoint_" + i);
                if (t != null) hps.Add(t);
            }
            w.hardpoints = hps.ToArray();
            w.loadout = new WeaponType[hps.Count];
            for (int i = 0; i < hps.Count && i < defaults.Length; i++) w.loadout[i] = defaults[i];
        }

        /// <summary>Liegeplatz des Jägers oben auf der Korvette: Strahlen von oben auf die Rumpf-Kollisionsform.</summary>
        public static Vector3 ComputeDock(ShipController carrier, ShipController fighter, float dockZ)
        {
            Physics.SyncTransforms();
            var fb = new Bounds(fighter.transform.position, Vector3.zero);
            foreach (Renderer r in fighter.GetComponentsInChildren<Renderer>()) fb.Encapsulate(r.bounds);
            Vector3 fmin = fighter.transform.InverseTransformPoint(fb.min), fmax = fighter.transform.InverseTransformPoint(fb.max);
            float top = float.NegativeInfinity;
            int mask = 1 << InteriorPlayer.ProxyLayer;
            for (float x = fmin.x; x <= fmax.x; x += 1f)
            for (float z = fmin.z; z <= fmax.z; z += 1f)
            {
                Vector3 local = new Vector3(x, 60f, dockZ + z);
                // Proxy liegt am Nullpunkt in Schiffs-Koordinaten
                if (Physics.Raycast(local, Vector3.down, out RaycastHit hit, 120f, mask))
                    top = Mathf.Max(top, hit.point.y);
            }
            if (float.IsInfinity(top)) top = 6f;
            var dock = new Vector3(0f, top - fmin.y + 0.5f, dockZ);
            Debug.Log($"[Beyond the Sky] SCHIFF Jäger-Liegeplatz auf der Korvette: {dock} (Rumpf oben {top:F2} m)");
            return dock;
        }

        private static ShipController BuildFrom(string rootName, string modelPath, Material flameMaterial, out GameObject inst)
        {
            var model = AssetDatabase.LoadAssetAtPath<GameObject>(modelPath);
            var root = new GameObject(rootName);
            var ship = root.AddComponent<ShipController>();
            inst = null;
            if (model == null) return ship;

            inst = (GameObject)PrefabUtility.InstantiatePrefab(model);
            inst.name = "Model";
            inst.transform.SetParent(root.transform, false);
            ship.bankModel = inst.transform;
            GameObject model0 = inst;
            Transform Find(string n) => FindIn(model0, n);

            // Achsen prüfen: Nase (Cockpit) muss nach +Z zeigen
            Transform cockpit = Find("CockpitCam");
            if (cockpit != null && root.transform.InverseTransformPoint(cockpit.position).z < 0f)
            {
                inst.transform.localRotation = Quaternion.Euler(0f, 180f, 0f);
                Debug.LogWarning("[Beyond the Sky] Schiffsmodell war verkehrt herum – um 180° gedreht.");
            }

            var bounds = new Bounds(root.transform.position, Vector3.zero);
            int tris = 0;
            foreach (MeshRenderer r in inst.GetComponentsInChildren<MeshRenderer>())
            {
                bounds.Encapsulate(r.bounds);
                r.shadowCastingMode = ShadowCastingMode.On;
                var mf = r.GetComponent<MeshFilter>();
                if (mf != null && mf.sharedMesh != null) tris += mf.sharedMesh.triangles.Length / 3;
            }
            Debug.Log($"[Beyond the Sky] SCHIFF {rootName} Größe {bounds.size.x:F1} × {bounds.size.y:F1} × {bounds.size.z:F1} m, " +
                      $"Mitte {bounds.center}, Dreiecke {tris}, Cockpit lokal {(cockpit ? root.transform.InverseTransformPoint(cockpit.position) : Vector3.zero)}");

            var fx = root.AddComponent<EngineEffects>();
            fx.ship = ship;
            fx.flameMaterial = flameMaterial;
            fx.engines = new[] { Find("Engine_L"), Find("Engine_R"), Find("Engine_C") };
            var glows = new List<Renderer>();
            foreach (MeshRenderer r in inst.GetComponentsInChildren<MeshRenderer>())
                if (r.name.Contains("Glow")) glows.Add(r);
            fx.glowRenderers = glows.ToArray();
            return ship;
        }
    }
}
