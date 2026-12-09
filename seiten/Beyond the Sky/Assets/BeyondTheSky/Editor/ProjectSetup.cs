using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace BeyondTheSky.EditorTools
{
    /// <summary>
    /// Richtet das Projekt ein: Fels-Texturen backen, Materialien anlegen, Szene "Main" bauen.
    /// Menü: Beyond the Sky → Projekt einrichten. Läuft auch im Batchmode:
    /// Unity.exe -batchmode -projectPath . -executeMethod BeyondTheSky.EditorTools.ProjectSetup.Run -quit
    /// </summary>
    public static class ProjectSetup
    {
        private const string Root = "Assets/BeyondTheSky";
        internal const string GeneratedDir = Root + "/Generated";
        internal const string MaterialDir = Root + "/Materials";
        private const string SettingsDir = Root + "/Settings";
        private const string SceneDir = "Assets/Scenes";
        private const string ScenePath = SceneDir + "/Main.unity";

        private const string AlbedoPath = GeneratedDir + "/Rock_Albedo.png";
        private const string NormalPath = GeneratedDir + "/Rock_Normal.png";
        private const int TextureSize = 2048;

        [MenuItem("Beyond the Sky/Projekt einrichten (Szene neu bauen)")]
        public static void Run()
        {
            foreach (string dir in new[] { GeneratedDir, MaterialDir, SettingsDir, SceneDir })
                Directory.CreateDirectory(dir);
            AssetDatabase.Refresh();

            BakeRockTextures();
            Material[] rocks = CreateRockMaterials();
            VolumeProfile profile = CreateVolumeProfile();
            Material sky = CreateShaderMaterial("SpaceSkybox", "BeyondTheSky/SpaceSkybox");
            Material dust = CreateShaderMaterial("SpaceDust", "BeyondTheSky/SpaceDust");
            Material planet = CreateShaderMaterial("Planet", "BeyondTheSky/Planet");
            Material atmo = CreateShaderMaterial("PlanetAtmosphere", "BeyondTheSky/PlanetAtmosphere");
            Material ring = CreateShaderMaterial("PlanetRing", "BeyondTheSky/PlanetRing");
            Material flame = CreateShaderMaterial("EngineFlame", "BeyondTheSky/EngineFlame");
            _glow = CreateShaderMaterial("Glow", "BeyondTheSky/Glow");
            _beam = CreateShaderMaterial("GlowBeam", "BeyondTheSky/Glow");
            if (_beam != null) { _beam.SetFloat("_Soft", 0f); EditorUtility.SetDirty(_beam); }
            ShipSetup.ConfigureModel(ShipSetup.CreateMaterials());
            NameLayer(PlanetSystem.ScaledLayer, "ScaledSpace");
            NameLayer(InteriorPlayer.ProxyLayer, "InteriorProxy");
            NameLayer(ShipController.ShipLayer, "Ships");
            ConfigurePipeline();
            BuildScene(rocks, profile, sky, dust, planet, atmo, ring, flame);

            PlayerSettings.productName = "Beyond the Sky";
            PlayerSettings.companyName = "RD-Git";
            AssetDatabase.SaveAssets();
            Debug.Log("[Beyond the Sky] Projekt eingerichtet: " + ScenePath);
        }

        /// <summary>Schneller Test der Generierung ohne Grafik: baut Formen und zählt Asteroiden in 7×7×7 Sektoren.</summary>
        [MenuItem("Beyond the Sky/Generierung testen")]
        public static void SelfTest()
        {
            UniverseConfig.SetSeed(UniverseConfig.DefaultSeed);
            var sw = System.Diagnostics.Stopwatch.StartNew();
            var lib = new AsteroidLibrary(UniverseConfig.Seed, 14, new Material[4]);
            long meshMs = sw.ElapsedMilliseconds;

            var spawns = new System.Collections.Generic.List<SectorGenerator.AsteroidSpawn>();
            int total = 0, fields = 0, sectors = 0;
            for (int x = -3; x <= 3; x++)
            for (int y = -3; y <= 3; y++)
            for (int z = -3; z <= 3; z++)
            {
                var c = new SectorCoord(x, y, z);
                SectorGenerator.Generate(UniverseConfig.Seed, c, lib.MeshCount, 4, spawns);
                total += spawns.Count;
                sectors++;
                if (SectorGenerator.FieldDensity(UniverseConfig.Seed, c) > 0f) fields++;
            }

            // Determinismus: zweimal derselbe Sektor muss gleich sein
            var a = new System.Collections.Generic.List<SectorGenerator.AsteroidSpawn>();
            SectorGenerator.Generate(UniverseConfig.Seed, new SectorCoord(1, 0, 2), 14, 4, a);
            SectorGenerator.Generate(UniverseConfig.Seed, new SectorCoord(1, 0, 2), 14, 4, spawns);
            bool same = a.Count == spawns.Count && (a.Count == 0 || a[0].localPosition == spawns[0].localPosition);

            // Verteilung des Feld-Rauschens über einen großen Bereich
            var vals = new System.Collections.Generic.List<double>();
            for (int x = -20; x <= 20; x += 2)
            for (int y = -20; y <= 20; y += 2)
            for (int z = -20; z <= 20; z += 2)
                vals.Add(Noise.Fbm(UniverseConfig.Seed ^ 0xA57E401DUL, x * 0.13, y * 0.13, z * 0.13, 3));
            vals.Sort();
            int wideFields = 0, wideTotal = 0;
            for (int x = -40; x <= 40; x += 3)
            for (int y = -12; y <= 12; y += 3)
            for (int z = -40; z <= 40; z += 3)
            {
                wideTotal++;
                if (SectorGenerator.FieldDensity(UniverseConfig.Seed, new SectorCoord(x, y, z)) > 0f) wideFields++;
            }
            Debug.Log($"[Beyond the Sky] SELFTEST Rauschen p10 {vals[vals.Count / 10]:F3} p50 {vals[vals.Count / 2]:F3} p90 {vals[vals.Count * 9 / 10]:F3}, " +
                      $"Feldanteil weit: {wideFields * 100 / wideTotal} %");

            Debug.Log($"[Beyond the Sky] SELFTEST Formen: {lib.MeshCount} in {meshMs} ms, Dreiecke/Form: {lib.meshes[0].triangles.Length / 3}, " +
                      $"Sektoren: {sectors}, davon Felder: {fields}, Asteroiden: {total}, deterministisch: {same}");
        }

        private static void BakeRockTextures()
        {
            if (File.Exists(AlbedoPath) && File.Exists(NormalPath)) return;

            RockTextureBaker.Bake(TextureSize, 0xA57E401DUL, out Color32[] albedo, out Color32[] normal);
            WritePng(AlbedoPath, albedo);
            WritePng(NormalPath, normal);
            AssetDatabase.ImportAsset(AlbedoPath, ImportAssetOptions.ForceUpdate);
            AssetDatabase.ImportAsset(NormalPath, ImportAssetOptions.ForceUpdate);

            ConfigureTexture(AlbedoPath, false);
            ConfigureTexture(NormalPath, true);
        }

        internal static void WritePng(string path, Color32[] pixels)
        {
            var tex = new Texture2D(TextureSize, TextureSize, TextureFormat.RGBA32, false);
            tex.SetPixels32(pixels);
            tex.Apply();
            File.WriteAllBytes(path, tex.EncodeToPNG());
            Object.DestroyImmediate(tex);
        }

        internal static void ConfigureTexture(string path, bool isNormal)
        {
            var importer = (TextureImporter)AssetImporter.GetAtPath(path);
            importer.textureType = isNormal ? TextureImporterType.NormalMap : TextureImporterType.Default;
            importer.sRGBTexture = !isNormal;
            importer.maxTextureSize = TextureSize;
            importer.anisoLevel = 8;
            importer.wrapMode = TextureWrapMode.Repeat;
            importer.mipmapEnabled = true;
            importer.textureCompression = TextureImporterCompression.CompressedHQ;
            importer.SaveAndReimport();
        }

        private static Material[] CreateRockMaterials()
        {
            var albedo = AssetDatabase.LoadAssetAtPath<Texture2D>(AlbedoPath);
            var normal = AssetDatabase.LoadAssetAtPath<Texture2D>(NormalPath);
            Shader lit = Shader.Find("Universal Render Pipeline/Lit");

            (string name, Color color, float smooth)[] defs =
            {
                ("Rock_Basalt", new Color(0.52f, 0.51f, 0.50f), 0.12f),
                ("Rock_Iron",   new Color(0.62f, 0.44f, 0.31f), 0.22f),
                ("Rock_Carbon", new Color(0.27f, 0.26f, 0.25f), 0.08f),
                ("Rock_Ice",    new Color(0.74f, 0.80f, 0.86f), 0.45f),
            };

            var result = new Material[defs.Length];
            for (int i = 0; i < defs.Length; i++)
            {
                string path = $"{MaterialDir}/{defs[i].name}.mat";
                var mat = AssetDatabase.LoadAssetAtPath<Material>(path);
                if (mat == null)
                {
                    mat = new Material(lit);
                    AssetDatabase.CreateAsset(mat, path);
                }
                mat.shader = lit;
                mat.SetTexture("_BaseMap", albedo);
                mat.SetColor("_BaseColor", defs[i].color);
                mat.SetTexture("_BumpMap", normal);
                mat.SetFloat("_BumpScale", 1.3f);
                mat.EnableKeyword("_NORMALMAP");
                mat.SetFloat("_Smoothness", defs[i].smooth);
                mat.SetFloat("_Metallic", 0f);
                mat.enableInstancing = true;
                EditorUtility.SetDirty(mat);
                result[i] = mat;
            }
            return result;
        }

        private static Material _glow, _beam;

        internal static Material CreateShaderMaterial(string name, string shaderName)
        {
            Shader shader = Shader.Find(shaderName);
            if (shader == null)
            {
                Debug.LogError($"[Beyond the Sky] Shader '{shaderName}' nicht gefunden.");
                return null;
            }
            string path = $"{MaterialDir}/{name}.mat";
            var mat = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (mat == null)
            {
                mat = new Material(shader);
                AssetDatabase.CreateAsset(mat, path);
            }
            mat.shader = shader;
            EditorUtility.SetDirty(mat);
            return mat;
        }

        private static VolumeProfile CreateVolumeProfile()
        {
            string path = SettingsDir + "/SpaceVolumeProfile.asset";
            var profile = AssetDatabase.LoadAssetAtPath<VolumeProfile>(path);
            if (profile != null) return profile;

            profile = ScriptableObject.CreateInstance<VolumeProfile>();
            AssetDatabase.CreateAsset(profile, path);

            var bloom = profile.Add<Bloom>(true);
            bloom.threshold.Override(1.0f);
            bloom.intensity.Override(0.8f);
            bloom.scatter.Override(0.7f);

            var tonemap = profile.Add<Tonemapping>(true);
            tonemap.mode.Override(TonemappingMode.ACES);

            var vignette = profile.Add<Vignette>(true);
            vignette.intensity.Override(0.22f);

            foreach (VolumeComponent c in profile.components)
            {
                c.hideFlags = HideFlags.HideInInspector | HideFlags.HideInHierarchy;
                AssetDatabase.AddObjectToAsset(c, profile);
            }
            EditorUtility.SetDirty(profile);
            return profile;
        }

        private static void ConfigurePipeline()
        {
            // Schatten über größere Entfernung, damit große Asteroiden Schatten werfen
            foreach (RenderPipelineAsset rp in new[] { GraphicsSettings.defaultRenderPipeline, QualitySettings.renderPipeline })
            {
                if (rp is UniversalRenderPipelineAsset urp)
                {
                    urp.shadowDistance = 2500f;
                    urp.shadowCascadeCount = 4;
                    EditorUtility.SetDirty(urp);
                }
            }
        }

        private static void NameLayer(int layer, string name)
        {
            var tagManager = new SerializedObject(AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/TagManager.asset")[0]);
            SerializedProperty layers = tagManager.FindProperty("layers");
            layers.GetArrayElementAtIndex(layer).stringValue = name;
            tagManager.ApplyModifiedProperties();
        }

        private static void BuildScene(Material[] rocks, VolumeProfile profile, Material sky, Material dust, Material planet, Material atmo, Material ring, Material flame)
        {
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

            // Sonne
            var sunGo = new GameObject("Sun");
            var sun = sunGo.AddComponent<Light>();
            sun.type = LightType.Directional;
            sun.intensity = 2.2f;
            sun.color = new Color(1f, 0.96f, 0.9f);
            sun.shadows = LightShadows.Soft;
            sunGo.transform.rotation = Quaternion.Euler(22f, -38f, 0f);

            // Kamera
            var camGo = new GameObject("Main Camera") { tag = "MainCamera" };
            var cam = camGo.AddComponent<Camera>();
            cam.clearFlags = CameraClearFlags.Skybox;
            cam.cullingMask = ~(1 << PlanetSystem.ScaledLayer);
            cam.backgroundColor = Color.black;
            cam.nearClipPlane = 0.5f;
            cam.farClipPlane = 60000f;
            camGo.AddComponent<AudioListener>();
            var camData = camGo.GetComponent<UniversalAdditionalCameraData>();
            if (camData == null) camData = camGo.AddComponent<UniversalAdditionalCameraData>();
            camData.renderPostProcessing = true;
            camData.antialiasing = AntialiasingMode.SubpixelMorphologicalAntiAliasing;
            var fly = camGo.AddComponent<FreeFlyCamera>();
            fly.enabled = false; // nur für F1 (freie Kamera)

            // Spielerschiff (Modell aus Blender) und Kamera daran
            ShipController ship = ShipSetup.BuildShip(flame);       // Korvette (Mutterschiff)
            ShipController fighter = ShipSetup.BuildFighter(flame); // Jäger (Start)
            Transform CockpitOf(ShipController s)
            {
                foreach (Transform t in s.GetComponentsInChildren<Transform>(true))
                    if (t.name == "CockpitCam") return t;
                return null;
            }
            Vector3 dock = ShipSetup.ComputeDock(ship, fighter, -8f);
            var shipCam = camGo.AddComponent<ShipCamera>();
            shipCam.ship = fighter;
            shipCam.freeFly = fly;
            shipCam.cockpit = CockpitOf(fighter);
            shipCam.chaseOffset = new Vector3(0f, 7.5f, -42f);
            fighter.transform.position = new Vector3(42f, 0f, 6f);
            camGo.transform.position = fighter.transform.position + shipCam.chaseOffset;
            camData.renderType = CameraRenderType.Overlay; // zeichnet über die Planeten-Kamera

            // Planeten-Kamera (Scaled Space, 1 Einheit = 1 km) – Basis des Kamera-Stapels mit Skybox
            var scaledRoot = new GameObject("Scaled Space");
            scaledRoot.AddComponent<IgnoreFloatingOrigin>();
            var scaledCamGo = new GameObject("Scaled Space Camera");
            scaledCamGo.AddComponent<IgnoreFloatingOrigin>();
            var scaledCam = scaledCamGo.AddComponent<Camera>();
            scaledCam.clearFlags = CameraClearFlags.Skybox;
            scaledCam.cullingMask = 1 << PlanetSystem.ScaledLayer;
            scaledCam.nearClipPlane = 1f;
            scaledCam.farClipPlane = 1_000_000f;
            scaledCam.depth = -10;
            var scaledData = scaledCamGo.GetComponent<UniversalAdditionalCameraData>();
            if (scaledData == null) scaledData = scaledCamGo.AddComponent<UniversalAdditionalCameraData>();
            scaledData.renderType = CameraRenderType.Base;
            scaledData.renderShadows = false;
            scaledData.renderPostProcessing = true;
            scaledData.antialiasing = AntialiasingMode.SubpixelMorphologicalAntiAliasing;
            scaledData.cameraStack.Add(cam);

            // Nachbearbeitung (Bloom, Tonemapping)
            var volGo = new GameObject("Global Volume");
            var vol = volGo.AddComponent<Volume>();
            vol.isGlobal = true;
            vol.sharedProfile = profile;

            // Spiel
            var game = new GameObject("Game");
            var boot = game.AddComponent<GameBootstrap>();
            boot.asteroidMaterials = rocks;
            boot.playerFocus = ship.transform;
            game.AddComponent<FloatingOrigin>();
            var streamer = game.AddComponent<UniverseStreamer>();
            var planets = game.AddComponent<PlanetSystem>();
            planets.mainCamera = cam;
            planets.scaledCamera = scaledCam;
            planets.scaledRoot = scaledRoot.transform;
            planets.planetMaterial = planet;
            planets.atmosphereMaterial = atmo;
            planets.ringMaterial = ring;
            var hud = game.AddComponent<DebugHud>();
            hud.focus = ship.transform;
            hud.ship = ship;
            hud.crew = ship.GetComponent<ShipCrew>();
            hud.autopilot = ship.GetComponent<ShipAutopilot>();
            hud.flyCamera = fly;

            // Waffen-Bausteine und Schiffswechsel (Jäger ↔ Korvette)
            // Kampf: Gegner-Vorlage, Angriffswellen, Meteoritenschauer, Anzeige
            GameObject raider = ShipSetup.BuildRaiderTemplate(flame);
            raider.transform.SetParent(game.transform, false);
            var spawner = game.AddComponent<EnemySpawner>();
            spawner.raiderTemplate = raider;
            var meteors = game.AddComponent<MeteorShower>();
            meteors.rockMaterials = rocks;
            game.AddComponent<CombatHud>().meteors = meteors;

            // Menü, Speichern, Sternenkarte
            var save = game.AddComponent<SaveSystem>();
            game.AddComponent<MainMenu>().saveSystem = save;
            game.AddComponent<StarMap>();

            // Sound und Musik (Kenney Sci-Fi Sounds + "Observing The Star", beide CC0)
            var audio = game.AddComponent<GameAudio>();
            AudioClip C(string n) => AssetDatabase.LoadAssetAtPath<AudioClip>("Assets/BeyondTheSky/Audio/" + n + ".ogg");
            AudioClip[] Set(string n, int count) { var r = new AudioClip[count]; for (int i = 0; i < count; i++) r[i] = C($"Sfx/{n}_{i:000}"); return r; }
            audio.laser = Set("laserSmall", 5);
            audio.plasma = Set("laserRetro", 5);
            audio.rail = Set("laserLarge", 5);
            audio.explosion = Set("explosionCrunch", 5);
            audio.bigExplosion = Set("lowFrequency_explosion", 2);
            audio.shield = Set("forceField", 5);
            audio.hull = Set("impactMetal", 5);
            audio.missile = C("Sfx/laserLarge_002"); // tief gepitcht = Raketen-Fauchen
            audio.dock = C("Sfx/doorClose_000");
            audio.launch = C("Sfx/doorOpen_000");
            audio.alarm = C("Sfx/computerNoise_000");
            audio.ui = C("Sfx/forceField_002");
            audio.engineLarge = C("Sfx/spaceEngineLarge_000");
            audio.engineSmall = C("Sfx/spaceEngineSmall_000");
            audio.cruise = C("Sfx/engineCircular_000");
            audio.boost = C("Sfx/thrusterFire_000");
            audio.interior = C("Sfx/computerNoise_002");
            audio.music = C("Music/ObservingTheStar");
            int missing = 0;
            foreach (var f in typeof(GameAudio).GetFields())
            {
                if (f.GetValue(audio) is AudioClip c0 && c0 == null) missing++;
                if (f.GetValue(audio) is AudioClip[] arr) foreach (var c1 in arr) if (c1 == null) missing++;
            }
            Debug.Log($"[Beyond the Sky] Sound: {(missing == 0 ? "alle Sounds gefunden" : missing + " Sounds FEHLEN")}");
            var combat = game.AddComponent<CombatAssets>();
            combat.glowMaterial = _glow;
            combat.beamMaterial = _beam;
            combat.weaponModels = AssetDatabase.LoadAssetAtPath<GameObject>(ShipSetup.WeaponsPath);
            var fleet = game.AddComponent<PlayerFleet>();
            fleet.carrier = ship;
            fleet.fighter = fighter;
            fleet.shipCamera = shipCam;
            fleet.hud = hud;
            fleet.carrierCockpit = CockpitOf(ship);
            fleet.fighterCockpit = CockpitOf(fighter);
            fleet.dockLocal = dock;
            fleet.fighterChase = shipCam.chaseOffset;
            hud.ship = fighter;
            hud.focus = fighter.transform;
            hud.crew = null;
            hud.autopilot = null;
            hud.streamer = streamer;

            // Atmosphäre: Skybox, Erde, Sonnenrichtung, Weltraumstaub
            var envGo = new GameObject("Environment");
            var env = envGo.AddComponent<SpaceEnvironment>();
            env.skyboxMaterial = sky;
            env.dustMaterial = dust;
            env.sun = sun;
            env.cameraTransform = camGo.transform;
            var crewComp = ship.GetComponent<ShipCrew>();
            if (crewComp != null)
            {
                crewComp.shipCamera = shipCam;
                crewComp.environment = env;
            }

            RenderSettings.sun = sun;
            RenderSettings.skybox = sky;
            RenderSettings.ambientMode = AmbientMode.Flat;
            RenderSettings.ambientLight = new Color(0.045f, 0.05f, 0.065f);

            EditorSceneManager.SaveScene(scene, ScenePath);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
        }
    }
}
