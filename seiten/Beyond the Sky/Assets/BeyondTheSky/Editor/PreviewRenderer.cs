using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace BeyondTheSky.EditorTools
{
    /// <summary>
    /// Prüft die eigenen Shader auf Fehler und rendert Vorschaubilder der Szene
    /// (Blick zur Erde, zur Sonne, zur Milchstraße) nach Logs/Preview_*.png.
    /// Batchmode: -executeMethod BeyondTheSky.EditorTools.PreviewRenderer.Run
    /// </summary>
    public static class PreviewRenderer
    {
        [MenuItem("Beyond the Sky/Vorschaubilder rendern")]
        public static void Run()
        {
            foreach (string name in new[] { "BeyondTheSky/SpaceSkybox", "BeyondTheSky/SpaceDust", "BeyondTheSky/Planet", "BeyondTheSky/PlanetAtmosphere" })
            {
                Shader s = Shader.Find(name);
                if (s == null) { Debug.LogError($"[Beyond the Sky] PREVIEW Shader fehlt: {name}"); continue; }
                foreach (ShaderMessage m in ShaderUtil.GetShaderMessages(s))
                    Debug.Log($"[Beyond the Sky] PREVIEW Shader {name}: {m.severity} {m.message} (Zeile {m.line})");
                Debug.Log($"[Beyond the Sky] PREVIEW Shader {name}: Fehler = {ShaderUtil.ShaderHasError(s)}");
            }

            if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
            EditorSceneManager.OpenScene("Assets/Scenes/Main.unity");
            UniverseConfig.SetSeed(UniverseConfig.DefaultSeed);

            var env = Object.FindAnyObjectByType<SpaceEnvironment>();
            var cam = Camera.main;
            if (env == null || cam == null) { Debug.LogError("[Beyond the Sky] PREVIEW Szene unvollständig"); return; }
            env.SetupSky();

            // Ein paar Asteroiden vor die Kamera legen, um Material und Licht zu prüfen
            var boot = Object.FindAnyObjectByType<GameBootstrap>();
            var lib = new AsteroidLibrary(UniverseConfig.Seed, 6, boot.asteroidMaterials);
            var group = new GameObject("PreviewAsteroids");

            var planets = Object.FindAnyObjectByType<PlanetSystem>();
            planets.Init(cam.transform);
            PlanetData mars = planets.Planets[0], moon = planets.Planets[1];
            Debug.Log($"[Beyond the Sky] PREVIEW Planeten geladen: {planets.Planets.Count}");

            Directory.CreateDirectory("Logs");
            Render(planets, cam, (Quaternion.LookRotation(mars.position.Normalized.ToVector3()) * Quaternion.Euler(4f, -14f, 0f)) * Vector3.forward, Vector3.zero, group, lib, "Preview_Start.png", 7f);
            Render(planets, cam, env.EarthDirection, Vector3.zero, group, lib, "Preview_Earth.png", 0f);
            // nah am Mars (8000 km über der Tagseite) und am Mond
            Vector3 marsView = (env.SunDirection * 0.6f + Vector3.Cross(env.SunDirection, Vector3.up).normalized * 0.8f).normalized;
            DVec3 marsCam = mars.position + (DVec3)marsView * (mars.radius + 5_000_000.0);
            Render(planets, cam, (-(DVec3)marsView).ToVector3(), marsCam, group, lib, "Preview_Mars.png", 0f);
            var counts = new System.Collections.Generic.Dictionary<PlanetType, int>();
            foreach (PlanetData pd in planets.Planets) counts[pd.type] = counts.TryGetValue(pd.type, out int c) ? c + 1 : 1;
            Debug.Log("[Beyond the Sky] PREVIEW Typen: " + string.Join(", ", System.Linq.Enumerable.Select(counts, kv => kv.Key + " " + kv.Value)));
            // Ein Gasriese mit Ringen und eine erdähnliche Exo-Welt, schräg von der Tagseite
            PlanetData giant = System.Linq.Enumerable.FirstOrDefault(planets.Planets, x => x.hasRings), exo = System.Linq.Enumerable.FirstOrDefault(planets.Planets, x => x.type == PlanetType.Ocean || x.type == PlanetType.Jungle);
            Vector3 tilt = (env.SunDirection * 0.75f + Vector3.up * 0.35f + Vector3.Cross(env.SunDirection, Vector3.up).normalized * 0.5f).normalized;
            if (giant != null)
                Render(planets, cam, -tilt, giant.position + (DVec3)tilt * (giant.OuterRadius * 2.2), group, lib, "Preview_Giant.png", 0f);
            if (exo != null)
                Render(planets, cam, -tilt, exo.position + (DVec3)tilt * (exo.radius * 3.2), group, lib, "Preview_Exo.png", 0f);
            Debug.Log($"[Beyond the Sky] PREVIEW Riese {giant?.name} {giant?.TypeName}, Exo {exo?.name} {exo?.TypeName}");
            foreach (PlanetType pt in new[] { PlanetType.Lava, PlanetType.Ocean })
            {
                PlanetData w = System.Linq.Enumerable.FirstOrDefault(planets.Planets, x => x.type == pt);
                if (w == null && pt == PlanetType.Lava && moon.surface != null)
                {
                    // Kein Lavaplanet in der Nähe: den Mond für das Vorschaubild umfärben
                    var mr = moon.surface.GetComponent<MeshRenderer>();
                    var mpb = new MaterialPropertyBlock();
                    mr.GetPropertyBlock(mpb);
                    mpb.SetFloat("_PlanetType", (float)PlanetType.Lava);
                    mpb.SetColor("_ColorA", new Color(0.17f, 0.15f, 0.14f));
                    mpb.SetColor("_ColorB", new Color(0.07f, 0.06f, 0.06f));
                    mpb.SetColor("_ColorC", new Color(1f, 0.45f, 0.08f));
                    mr.SetPropertyBlock(mpb);
                    w = moon;
                }
                if (w != null) Render(planets, cam, -tilt, w.position + (DVec3)tilt * (w.radius * 2.6), group, lib, $"Preview_{pt}.png", 0f);
            }
            DVec3 moonCam = moon.position + (DVec3)marsView * (moon.radius + 2_200_000.0);
            Render(planets, cam, (-(DVec3)marsView).ToVector3(), moonCam, group, lib, "Preview_Moon.png", 0f);
            RenderShip(planets, cam, group, lib);
            Object.DestroyImmediate(group);
            EditorSceneManager.OpenScene("Assets/Scenes/Main.unity"); // Test-Änderungen verwerfen
            FloatingOrigin.SetOrigin(DVec3.zero);
        }

        /// <summary>Spielerschiff am Start: Verfolgerkamera, Schrägansicht und Cockpit.</summary>
        private static void RenderShip(PlanetSystem planets, Camera cam, GameObject group, AsteroidLibrary lib)
        {
            var fleet = Object.FindAnyObjectByType<PlayerFleet>(FindObjectsInactive.Include);
            var ship = fleet != null ? fleet.carrier : Object.FindAnyObjectByType<ShipController>(FindObjectsInactive.Include);
            if (ship == null) return;
            if (fleet != null) { fleet.Dock(); fleet.fighter.gameObject.SetActive(true); } // Jäger liegt oben auf der Korvette
            foreach (var wpn in Object.FindObjectsByType<ShipWeapons>(FindObjectsInactive.Include, FindObjectsSortMode.None)) wpn.BuildAll();
            ship.gameObject.SetActive(true);
            var fx = ship.GetComponent<EngineEffects>();
            Quaternion rot = Quaternion.LookRotation(planets.Planets[0].position.Normalized.ToVector3()) * Quaternion.Euler(4f, -14f, 0f);
            DVec3 shipWorld = new DVec3(0, 0, 0);
            // Triebwerke hochfahren
            FloatingOrigin.SetOrigin(shipWorld);
            ship.ResetMotion();
            ship.throttle = 0.8f;
            ship.transform.SetPositionAndRotation(Vector3.zero, rot);
            for (int i = 0; i < 30; i++) ship.Simulate(0.05f);
            if (fx != null) { fx.Build(); fx.Refresh(); }
            Vector3 cockpitLocal = Vector3.zero;
            foreach (Transform t in ship.GetComponentsInChildren<Transform>(true))
                if (t.name == "CockpitCam") cockpitLocal = ship.transform.InverseTransformPoint(t.position);

            void Shot(DVec3 camWorld, Vector3 dir, string file, float near)
            {
                cam.nearClipPlane = near;
                Render(planets, cam, dir, camWorld, group, lib, file, 6f, ship, shipWorld, rot);
            }
            var chase = new Vector3(0f, 13f, -64f);
            Shot(shipWorld + (DVec3)(rot * chase), rot * Quaternion.Euler(7f, 0f, 0f) * Vector3.forward, "Preview_ShipChase.png", 0.5f);
            Vector3 side = rot * new Vector3(-48f, 16f, 42f);
            Shot(shipWorld + (DVec3)side, (-side + rot * Vector3.back * 4f).normalized, "Preview_ShipSide.png", 0.5f);
            Shot(shipWorld + (DVec3)(rot * cockpitLocal), rot * Vector3.forward, "Preview_ShipCockpit.png", 0.1f);
            // Innenraum: hinter dem Pilotensitz nach vorne, vom Gang ins Hauptdeck, Maschinenraum
            Shot(shipWorld + (DVec3)(rot * new Vector3(0.6f, 3.7f, 9.6f)), rot * Quaternion.Euler(12f, -8f, 0f) * Vector3.forward, "Preview_InteriorBridge.png", 0.05f);
            Shot(shipWorld + (DVec3)(rot * new Vector3(1.2f, 0.1f, 2.2f)), rot * Quaternion.Euler(6f, 195f, 0f) * Vector3.forward, "Preview_InteriorDeck.png", 0.05f);
            Shot(shipWorld + (DVec3)(rot * new Vector3(-1.0f, 0.15f, -0.6f)), rot * Quaternion.Euler(-12f, 70f, 0f) * Vector3.forward, "Preview_InteriorWindowR.png", 0.05f);
            Shot(shipWorld + (DVec3)(rot * new Vector3(1.0f, 0.15f, -0.6f)), rot * Quaternion.Euler(-12f, -70f, 0f) * Vector3.forward, "Preview_InteriorWindowL.png", 0.05f);
            Shot(shipWorld + (DVec3)(rot * new Vector3(-0.3f, 2.9f, 9.4f)), rot * Quaternion.Euler(28f, 180f, 0f) * Vector3.forward, "Preview_InteriorRamp.png", 0.05f);
            if (fleet != null) RenderFighter(planets, cam, group, lib, fleet, rot);
            cam.nearClipPlane = 0.5f;
        }

        /// <summary>Jäger: Verfolgeransicht, Waffen von vorne unten, Feuern.</summary>
        private static void RenderFighter(PlanetSystem planets, Camera cam, GameObject group, AsteroidLibrary lib, PlayerFleet fleet, Quaternion rot)
        {
            ShipController f = fleet.fighter;
            f.transform.SetParent(null, true);
            f.enabled = true;
            DVec3 fw = new DVec3(0, 0, 0);
            FloatingOrigin.SetOrigin(fw);
            f.ResetMotion();
            f.throttle = 0.8f;
            f.transform.SetPositionAndRotation(Vector3.zero, rot);
            for (int i = 0; i < 30; i++) f.Simulate(0.05f);
            var fx = f.GetComponent<EngineEffects>();
            if (fx != null) { fx.Build(); fx.Refresh(); }
            var w = f.GetComponent<ShipWeapons>();

            Vector3 chase = fleet.fighterChase;
            DVec3 chaseCam = fw + (DVec3)(rot * chase);
            Vector3 chaseDir = rot * Quaternion.Euler(7f, 0f, 0f) * Vector3.forward;
            cam.nearClipPlane = 0.3f;
            Render(planets, cam, chaseDir, chaseCam, group, lib, "Preview_Fighter.png", 6f, f, fw, rot);
            Vector3 front = rot * new Vector3(24f, -7f, 34f);
            Render(planets, cam, (-front + rot * Vector3.back * 3f).normalized, fw + (DVec3)front, group, lib, "Preview_FighterFront.png", 0f, f, fw, rot);
            Render(planets, cam, chaseDir, chaseCam, group, lib, "Preview_FighterFire.png", 6f, f, fw, rot, () =>
            {
                if (w == null) return;
                f.ResetMotion();
                for (int k = 0; k < 40; k++)
                {
                    w.Tick(1f / 60f, true, k > 20);
                    foreach (Projectile p in Projectile.Active.ToArray()) if (p != null) p.Step(1f / 60f);
                }
            });
            Debug.Log($"[Beyond the Sky] PREVIEW Jäger: {w?.ShotsFired} Schüsse, {Projectile.Active.Count} Geschosse unterwegs");
            foreach (Projectile p in Projectile.Active.ToArray()) if (p != null) Object.DestroyImmediate(p.gameObject);

            // Kampf: drei Drohnen vor dem Jäger feuern, dazu ein Meteoritenschauer
            var spawner = Object.FindAnyObjectByType<EnemySpawner>(FindObjectsInactive.Include);
            var shower = Object.FindAnyObjectByType<MeteorShower>(FindObjectsInactive.Include);
            if (spawner == null || spawner.raiderTemplate == null) return;
            var raiders = new System.Collections.Generic.List<GameObject>();
            Render(planets, cam, chaseDir, chaseCam, group, lib, "Preview_Combat.png", 4f, f, fw, rot, () =>
            {
                Vector3[] offs = { new Vector3(-40f, 18f, 160f), new Vector3(35f, -6f, 220f), new Vector3(90f, 30f, 320f) };
                foreach (Vector3 o in offs)
                {
                    var r = Object.Instantiate(spawner.raiderTemplate, f.transform.TransformPoint(o), Quaternion.identity);
                    r.SetActive(true);
                    r.transform.rotation = Quaternion.LookRotation(f.transform.position - r.transform.position) * Quaternion.Euler(0f, 18f, -25f);
                    var rs = r.GetComponent<ShipController>();
                    rs.ResetMotion();
                    rs.throttle = 1f;
                    for (int k = 0; k < 20; k++) rs.Simulate(0.05f);
                    var rfx = r.GetComponent<EngineEffects>();
                    if (rfx != null) { rfx.Build(); rfx.Refresh(); }
                    var rw = r.GetComponent<ShipWeapons>();
                    rw.BuildAll();
                    for (int k = 0; k < 12; k++) rw.Tick(1f / 60f, true, false);
                    raiders.Add(r);
                }
                foreach (Projectile p in Projectile.Active.ToArray()) if (p != null) for (int k = 0; k < 6; k++) p.Step(1f / 60f);
                if (shower != null)
                {
                    shower.Warn(f, 0f);
                    shower.Step(0.01f, f);
                    for (int k = 0; k < 14; k++) shower.SpawnMeteor(f);
                    foreach (Meteor m in Meteor.Active.ToArray()) if (m != null) m.Step(3.2f);
                }
            });
            // Nahaufnahme einer Drohne (Kamera steht im Ursprung, Drohne 24 m davor)
            Vector3 rd = (rot * new Vector3(0.4f, -0.15f, 1f)).normalized;
            Render(planets, cam, rd, fw + (DVec3)(rot * new Vector3(-80f, 25f, 160f)), group, lib, "Preview_Raider.png", 0f, f, fw, rot, () =>
            {
                foreach (GameObject old in raiders) if (old != null) Object.DestroyImmediate(old);
                foreach (Meteor m in Meteor.Active.ToArray()) if (m != null) Object.DestroyImmediate(m.gameObject);
                var r = Object.Instantiate(spawner.raiderTemplate, rd * 24f, Quaternion.LookRotation(Quaternion.AngleAxis(125f, Vector3.up) * rd) * Quaternion.Euler(-12f, 0f, 20f));
                r.SetActive(true);
                var rs = r.GetComponent<ShipController>();
                rs.ResetMotion();
                rs.throttle = 1f;
                for (int k = 0; k < 20; k++) rs.Simulate(0.0001f);
                var rfx = r.GetComponent<EngineEffects>();
                if (rfx != null) { rfx.Build(); rfx.Refresh(); }
                r.GetComponent<ShipWeapons>().BuildAll();
            });
        }

        private static void Render(PlanetSystem planets, Camera cam, Vector3 dir, DVec3 camWorld, GameObject group, AsteroidLibrary lib, string file, float asteroidCount,
            ShipController ship = null, DVec3 shipWorld = default, Quaternion shipRot = default, System.Action afterPlace = null)
        {
            for (int c = group.transform.childCount - 1; c >= 0; c--) Object.DestroyImmediate(group.transform.GetChild(c).gameObject);
            // Kamera in Weltkoordinaten setzen: Ursprung dorthin legen
            FloatingOrigin.SetOrigin(camWorld);
            foreach (var s in Object.FindObjectsByType<ShipController>(FindObjectsInactive.Include, FindObjectsSortMode.None))
                if (s.transform.parent == null) s.gameObject.SetActive(ship != null && s == ship);
            if (ship != null) ship.transform.SetPositionAndRotation(FloatingOrigin.ToLocal(shipWorld), shipRot);
            afterPlace?.Invoke();
            cam.transform.position = Vector3.zero;
            cam.transform.rotation = Quaternion.LookRotation(dir, Vector3.up);
            cam.fieldOfView = 60f;

            var rng = new SeededRandom(42);
            for (int i = 0; i < asteroidCount; i++)
            {
                var go = new GameObject("A");
                go.transform.SetParent(group.transform);
                Vector3 off = new Vector3(rng.Range(-1f, 1f), rng.Range(-0.5f, 0.5f), 0f) * 260f;
                go.transform.position = cam.transform.TransformPoint(off + Vector3.forward * rng.Range(350f, 900f));
                go.transform.rotation = rng.Rotation();
                go.transform.localScale = Vector3.one * rng.Range(15f, 70f);
                go.AddComponent<MeshFilter>().sharedMesh = lib.meshes[i % lib.MeshCount];
                go.AddComponent<MeshRenderer>().sharedMaterial = lib.materials[i % lib.MaterialCount];
            }

            planets.RefreshNow();
            Camera baseCam = planets.scaledCamera;
            var rt = new RenderTexture(1600, 900, 24, RenderTextureFormat.ARGB32);
            baseCam.targetTexture = rt;
            baseCam.Render();
            RenderTexture.active = rt;
            var tex = new Texture2D(rt.width, rt.height, TextureFormat.RGB24, false);
            tex.ReadPixels(new Rect(0, 0, rt.width, rt.height), 0, 0);
            tex.Apply();
            File.WriteAllBytes(Path.Combine("Logs", file), tex.EncodeToPNG());
            RenderTexture.active = null;
            baseCam.targetTexture = null;
            Object.DestroyImmediate(tex);
            rt.Release();
            Debug.Log($"[Beyond the Sky] PREVIEW gespeichert: Logs/{file}");
        }
    }
}
