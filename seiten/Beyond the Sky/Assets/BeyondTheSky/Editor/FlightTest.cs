using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace BeyondTheSky.EditorTools
{
    /// <summary>
    /// Prüft die Flugsteuerung ohne Spielstart: Normalflug, 60 s Reiseflug (mit Floating-Origin-Verschiebungen),
    /// Anflug auf den Mars (darf nicht unter die Mindesthöhe) und Bremsen vor einem Asteroiden.
    /// </summary>
    public static class FlightTest
    {
        private const float Dt = 1f / 60f;

        [MenuItem("Beyond the Sky/Flugtest")]
        public static void Run()
        {
            if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
            EditorSceneManager.OpenScene("Assets/Scenes/Main.unity");
            UniverseConfig.SetSeed(UniverseConfig.DefaultSeed);
            var fleet = Object.FindAnyObjectByType<PlayerFleet>();
            var ship = fleet != null ? fleet.carrier : Object.FindAnyObjectByType<ShipController>();
            var planets = Object.FindAnyObjectByType<PlanetSystem>();
            var origin = Object.FindAnyObjectByType<FloatingOrigin>();
            planets.Init(ship.transform);
            ship.controlsEnabled = false;
            bool allOk = true;
            PlanetData mars = planets.Planets[0];
            Vector3 awayDir = (-mars.position.Normalized).ToVector3();

            // 1) Normalflug: Vollschub 10 s
            Place(ship, new DVec3(0, 0, 0), awayDir);
            ship.throttle = 1f;
            Step(ship, origin, 10f, out _, out _);
            allOk &= Check($"Normalflug-Tempo {ship.Speed:F0} m/s (Ziel {ship.maxSpeed})", Mathf.Abs(ship.Speed - ship.maxSpeed) < 5f);

            // 2) Reiseflug 60 s
            Place(ship, new DVec3(0, 0, 0), awayDir);
            DVec3 start = FloatingOrigin.ToWorld(ship.transform.position);
            ship.throttle = 1f;
            ship.EngageCruise();
            Step(ship, origin, 60f, out int shifts, out bool nan);
            double km = (FloatingOrigin.ToWorld(ship.transform.position) - start).Magnitude / 1000.0;
            allOk &= Check($"Reiseflug 60 s: {km:F0} km, Tempo {ship.Speed:F0} m/s, Ursprungs-Verschiebungen {shifts}, Zustand {ship.Cruise}",
                km > UniverseConfig.CruiseSpeed * 0.054 && km < UniverseConfig.CruiseSpeed * 0.06 && !nan && shifts > 0 && ship.Cruise == ShipController.CruiseState.Active);
            double marsKm = mars.DistanceToSurface(new DVec3(0, 0, 0)) / 1000.0;
            Debug.Log($"[Beyond the Sky] FLUGTEST Start → Mars: {marsKm:N0} km ≈ {marsKm * 1000.0 / ship.Speed / 60.0:F0} min Reiseflug, " +
                      $"Planet zu Planet ≈ {UniverseConfig.PlanetHopHours:F1} h");

            // 3) Anflug auf den Mars aus 400 km Höhe
            DVec3 up = (DVec3)awayDir * -1.0;
            DVec3 approachStart = mars.position - up * (mars.radius + 400_000.0);
            Place(ship, approachStart, up.ToVector3());
            ship.throttle = 1f;
            ship.EngageCruise();
            double minAlt = double.MaxValue;
            for (int i = 0; i < 120 * 60; i++)
            {
                ship.Simulate(Dt);
                ShiftIfNeeded(ship, origin);
                minAlt = System.Math.Min(minAlt, mars.DistanceToSurface(FloatingOrigin.ToWorld(ship.transform.position)));
            }
            allOk &= Check($"Mars-Anflug: geringste Höhe {minAlt / 1000.0:F1} km (Minimum {planets.minAltitude / 1000.0:F0} km), Zustand {ship.Cruise}",
                minAlt >= planets.minAltitude - 1.0 && minAlt < 60_000.0);

            // 4) Asteroid 20 km voraus: abbremsen, nicht hindurchfliegen
            DVec3 rockWorld = new DVec3(0, 0, 0) + (DVec3)awayDir * 20_000.0;
            Place(ship, new DVec3(0, 0, 0), awayDir);
            var rock = new GameObject("TestAsteroid");
            rock.transform.position = FloatingOrigin.ToLocal(rockWorld);
            rock.AddComponent<SphereCollider>().radius = 150f;
            Physics.SyncTransforms();
            ship.throttle = 1f;
            ship.EngageCruise();
            float minDist = float.MaxValue;
            bool dropped = false;
            for (int i = 0; i < 40 * 60; i++)
            {
                ship.Simulate(Dt);
                ShiftIfNeeded(ship, origin);
                minDist = Mathf.Min(minDist, Vector3.Distance(ship.transform.position, rock.transform.position));
                if (ship.Cruise == ShipController.CruiseState.Off) dropped = true;
            }
            Object.DestroyImmediate(rock);
            allOk &= Check($"Asteroid: geringster Abstand Mitte–Mitte {minDist:F0} m, Reiseantrieb abgeschaltet {dropped}", minDist >= 170f && dropped);

            allOk &= TestInertia(fleet);
            allOk &= TestWeapons(fleet, origin);
            allOk &= TestDocking(fleet);
            allOk &= TestShipCollision(fleet);
            allOk &= TestCombat(fleet);
            allOk &= TestMeteors(fleet);
            allOk &= TestSave(fleet, origin);
            allOk &= TestAutopilot(ship, origin, mars);
            allOk &= TestWalking(ship);

            Debug.Log("[Beyond the Sky] FLUGTEST " + (allOk ? "BESTANDEN" : "FEHLGESCHLAGEN"));
            EditorSceneManager.OpenScene("Assets/Scenes/Main.unity"); // Test-Änderungen verwerfen
            FloatingOrigin.SetOrigin(DVec3.zero);
        }

        /// <summary>Jäger: fliegt, schießt mit Laser und Raketen auf einen Asteroiden, bis der zerbricht.</summary>
        private static bool TestWeapons(PlayerFleet fleet, FloatingOrigin origin)
        {
            if (fleet == null || fleet.fighter == null) return Check("Jäger fehlt", false);
            ShipController f = fleet.fighter;
            var w = f.GetComponent<ShipWeapons>();
            if (w == null) return Check("Jäger hat keine Waffen", false);
            fleet.carrier.transform.position = new Vector3(0f, 0f, -3000f); // aus dem Weg
            Place(f, new DVec3(0, 0, 0), Vector3.forward);
            f.throttle = 1f;
            for (int i = 0; i < 6 * 60; i++) f.Simulate(Dt);
            bool ok = Check($"Jäger-Tempo {f.Speed:F0} m/s (Ziel {f.maxSpeed:F0})", Mathf.Abs(f.Speed - f.maxSpeed) < 5f);

            // Ziel-Asteroid 700 m voraus, Radius 30 m
            var rock = new GameObject("Asteroid");
            rock.transform.position = f.transform.position + f.transform.forward * 700f;
            rock.transform.localScale = Vector3.one * 30f;
            rock.AddComponent<SphereCollider>().radius = 0.8f;
            var tag = rock.AddComponent<AsteroidTag>();
            tag.radius = 30f;
            tag.key = 12345;
            f.throttle = 0f;
            f.ResetMotion();
            w.BuildAll();
            float maxHp = tag.MaxHealth;
            float t = 0f;
            int missiles = 0;
            float minHp = maxHp;
            while (tag != null && !tag.Destroyed && t < 20f)
            {
                Physics.SyncTransforms();
                bool secondary = t > 2f; // erst Laser, dann auch Raketen
                w.Tick(Dt, true, secondary);
                foreach (Projectile p in Projectile.Active.ToArray())
                {
                    if (p == null) continue;
                    if (p.type == WeaponType.Missile && p.target != null) missiles = Mathf.Max(missiles, 1);
                    p.Step(Dt);
                }
                if (tag != null) minHp = Mathf.Min(minHp, tag.Health);
                if (t < 2f && tag != null && t + Dt >= 2f)
                    ok &= Check($"Laser 2 s: {w.ShotsFired} Schüsse, Asteroid {tag.Health:F0}/{maxHp:F0}", tag.Health < maxHp && w.ShotsFired > 10);
                t += Dt;
            }
            bool destroyed = tag == null || tag.Destroyed;
            ok &= Check($"Asteroid zerstört nach {t:F1} s ({w.ShotsFired} Schüsse, Raketen mit Zielerfassung: {missiles > 0})", destroyed && t < 20f && missiles > 0);
            if (rock != null) Object.DestroyImmediate(rock);
            foreach (Projectile p in Projectile.Active.ToArray()) if (p != null) Object.DestroyImmediate(p.gameObject);
            foreach (var fx in Object.FindObjectsByType<FxFlash>(FindObjectsSortMode.None)) Object.DestroyImmediate(fx.gameObject);
            foreach (var fx in Object.FindObjectsByType<FxBeam>(FindObjectsSortMode.None)) Object.DestroyImmediate(fx.gameObject);

            // Im Reiseflug darf nichts schießen
            int before = w.ShotsFired;
            f.EngageCruise();
            for (int i = 0; i < 30; i++) w.Tick(Dt, true, true);
            ok &= Check("Waffen im Reiseflug gesperrt", w.ShotsFired == before);
            f.DropCruise("Test");
            f.ResetMotion();
            return ok;
        }

        private static void StepAll(float dt)
        {
            Physics.SyncTransforms();
            foreach (Projectile p in Projectile.Active.ToArray()) if (p != null) p.Step(dt);
            foreach (Meteor m in Meteor.Active.ToArray()) if (m != null) m.Step(dt);
        }

        private static void CleanFx()
        {
            foreach (Projectile p in Projectile.Active.ToArray()) if (p != null) Object.DestroyImmediate(p.gameObject);
            foreach (Meteor m in Meteor.Active.ToArray()) if (m != null) Object.DestroyImmediate(m.gameObject);
            foreach (var fx in Object.FindObjectsByType<FxFlash>(FindObjectsSortMode.None)) Object.DestroyImmediate(fx.gameObject);
            foreach (var fx in Object.FindObjectsByType<FxBeam>(FindObjectsSortMode.None)) Object.DestroyImmediate(fx.gameObject);
        }

        /// <summary>Jäger rast mit Boost auf die stehende Korvette zu: prallt ab statt durchzufliegen, nimmt Schaden.</summary>
        private static bool TestShipCollision(PlayerFleet fleet)
        {
            ShipController c = fleet.carrier, f = fleet.fighter;
            if (fleet.FighterDocked) fleet.Launch();
            c.ResetMotion(); f.ResetMotion();
            c.transform.SetPositionAndRotation(Vector3.zero, Quaternion.identity);
            f.transform.SetPositionAndRotation(new Vector3(0f, 0f, -400f), Quaternion.identity);
            var h = f.GetComponent<ShipHealth>();
            h.Repair();
            h.Bind();
            float dmg0 = h.TotalDamage;
            f.throttle = 1f;
            float minDist = float.MaxValue, maxImpact = 0f;
            for (int i = 0; i < 6 * 60; i++)
            {
                Physics.SyncTransforms();
                f.boostInput = true;
                f.Simulate(Dt);
                minDist = Mathf.Min(minDist, Vector3.Distance(f.transform.position, c.transform.position));
                maxImpact = Mathf.Max(maxImpact, f.LastImpact);
            }
            f.boostInput = false;
            float dmg = h.TotalDamage - dmg0;
            bool ok = Check($"Jäger gegen Korvette: Aufprall mit {maxImpact:F0} m/s, geringster Abstand Mitte–Mitte {minDist:F1} m (Kontakt ab ≈ 45 m), Schaden {dmg:F0}",
                maxImpact > 100f && minDist > 40f && dmg > 50f);
            f.ResetMotion();
            h.Repair();
            return ok;
        }

        /// <summary>Drohne greift den stehenden Jäger an; danach schießt der Jäger sie ab.</summary>
        private static bool TestCombat(PlayerFleet fleet)
        {
            ShipController f = fleet.fighter;
            var spawner = Object.FindAnyObjectByType<EnemySpawner>();
            if (spawner == null || spawner.raiderTemplate == null) return Check("Gegner-Vorlage fehlt", false);
            fleet.carrier.transform.position = new Vector3(0f, 0f, -20000f);
            f.ResetMotion();
            f.transform.SetPositionAndRotation(Vector3.zero, Quaternion.identity);
            var fh = f.GetComponent<ShipHealth>();
            fh.Repair();
            float dmg0 = fh.TotalDamage;
            var go = Object.Instantiate(spawner.raiderTemplate, new Vector3(300f, 100f, 2500f), Quaternion.LookRotation(Vector3.back));
            go.SetActive(true);
            var ai = go.GetComponent<EnemyAI>();
            var rs = go.GetComponent<ShipController>();
            var rh = go.GetComponent<ShipHealth>();
            ai.target = f;
            rs.ResetMotion();
            bool attacked = false, broke = false;
            float minDist = float.MaxValue, t = 0f;
            for (; t < 45f; t += Dt)
            {
                ai.Step(Dt);
                rs.Simulate(Dt);
                fh.Tick(Dt);
                StepAll(Dt);
                attacked |= ai.Mode == EnemyAI.State.Attack;
                broke |= ai.Mode == EnemyAI.State.Break;
                minDist = Mathf.Min(minDist, Vector3.Distance(rs.transform.position, f.transform.position));
                if (fh.Dead) break;
            }
            float taken = fh.TotalDamage - dmg0;
            bool ok = Check($"Drohne greift an: Angriff {attacked}, Abdrehen {broke}, nächster Abstand {minDist:F0} m, Schaden am Jäger {taken:F0} (in {t:F0} s, {go.GetComponent<ShipWeapons>().ShotsFired} Schüsse der Drohne, zerstört {fh.Dead})",
                attacked && broke && minDist > 15f && taken > 20f);
            CleanFx();

            // Jetzt der Spieler: Jäger dreht immer zur Drohne und feuert Laser + Raketen
            fh.Repair();
            var w = f.GetComponent<ShipWeapons>();
            w.BuildAll();
            for (t = 0f; t < 60f && !rh.Dead; t += Dt)
            {
                ai.Step(Dt);
                rs.Simulate(Dt);
                Vector3 to = rs.transform.position - f.transform.position;
                Vector3 lead = to + (rs.Velocity - f.Velocity) * (to.magnitude / 1500f);
                f.transform.rotation = Quaternion.LookRotation(lead);
                Physics.SyncTransforms();
                w.Tick(Dt, true, true);
                StepAll(Dt);
            }
            ok &= Check($"Jäger schießt die Drohne ab: {(rh.Dead ? "zerstört" : "überlebt")} nach {t:F1} s, {w.ShotsFired} Schüsse", rh.Dead);
            Object.DestroyImmediate(go);
            CleanFx();
            fh.Repair();
            return ok;
        }

        /// <summary>Meteoritenschauer: Meteore fliegen durch, ein direkter Treffer schadet, abgeschossene zerplatzen.</summary>
        private static bool TestMeteors(PlayerFleet fleet)
        {
            ShipController f = fleet.fighter;
            var shower = Object.FindAnyObjectByType<MeteorShower>();
            if (shower == null) return Check("Meteoritenschauer fehlt", false);
            f.ResetMotion();
            f.transform.SetPositionAndRotation(Vector3.zero, Quaternion.identity);
            var fh = f.GetComponent<ShipHealth>();
            fh.Repair();

            shower.Warn(f, 1f);
            float t = 0f;
            int maxAlive = 0;
            float closest = float.MaxValue;
            for (; t < 12f; t += Dt)
            {
                shower.Step(Dt, f);
                StepAll(Dt);
                maxAlive = Mathf.Max(maxAlive, Meteor.Active.Count);
                foreach (Meteor m in Meteor.Active) if (m != null) closest = Mathf.Min(closest, Vector3.Distance(m.transform.position, f.transform.position));
            }
            bool ok = Check($"Schauer: {shower.Spawned} Meteore in 11 s, gleichzeitig bis {maxAlive}, nächster am Schiff {closest:F0} m, Zustand {shower.State}",
                shower.State == MeteorShower.Phase.Active && shower.Spawned > 40 && closest < 800f);
            CleanFx();

            // Direkter Treffer
            fh.Repair();
            Mesh mesh = AsteroidMeshBuilder.Build(1, 0, 12);
            Meteor hit = Meteor.Spawn(new Vector3(0f, 0f, 900f), new Vector3(0f, 0f, -500f), 4f, mesh, null);
            for (t = 0f; t < 4f && hit != null; t += Dt) StepAll(Dt);
            float taken = fh.maxShield + fh.maxHull - fh.shield - fh.hull;
            ok &= Check($"Meteor trifft den Jäger: Schaden {taken:F0}", hit == null && taken > 40f);

            // Abschießen
            fh.Repair();
            var w = f.GetComponent<ShipWeapons>();
            Meteor target = Meteor.Spawn(new Vector3(0f, 0f, 1500f), new Vector3(0f, 0f, -300f), 4f, mesh, null);
            for (t = 0f; t < 4f && target != null; t += Dt)
            {
                Physics.SyncTransforms();
                w.Tick(Dt, true, false);
                StepAll(Dt);
            }
            ok &= Check($"Meteor abgeschossen nach {t:F1} s, Jäger unversehrt {fh.hull >= fh.maxHull}", target == null && fh.hull >= fh.maxHull);
            CleanFx();
            return ok;
        }

        /// <summary>Spielstand: erfassen, als Datei schreiben, lesen, Welt verändern, laden → alles wieder wie vorher.</summary>
        private static bool TestSave(PlayerFleet fleet, FloatingOrigin origin)
        {
            var save = Object.FindAnyObjectByType<SaveSystem>();
            var streamer = Object.FindAnyObjectByType<UniverseStreamer>();
            var planets = PlanetSystem.Instance != null ? PlanetSystem.Instance : Object.FindAnyObjectByType<PlanetSystem>();
            if (save == null || streamer == null) return Check("SaveSystem/Streamer fehlt", false);
            ShipController c = fleet.carrier, f = fleet.fighter;
            if (fleet.FighterDocked) fleet.Launch();
            fleet.TakeControl(f);
            // Weit draußen (mit verschobenem Ursprung), schräg, in Bewegung, beschädigt
            FloatingOrigin.SetOrigin(new DVec3(123_456_789.5, 2_000.25, -98_765_432.75));
            c.ResetMotion(); f.ResetMotion();
            c.transform.SetPositionAndRotation(new Vector3(10f, 20f, 30f), Quaternion.Euler(10f, 70f, 5f));
            f.transform.SetPositionAndRotation(new Vector3(-400f, 50f, 900f), Quaternion.Euler(-20f, 200f, 30f));
            f.SetVelocity(new Vector3(12f, -3f, 250f));
            f.throttle = 0.6f;
            f.GetComponent<ShipHealth>().TakeDamage(170f, f.transform.position);
            streamer.MarkDestroyed(4242L);
            var ap = c.GetComponent<ShipAutopilot>();
            if (planets != null && planets.Planets.Count > 1) ap.SetTarget(planets.Planets[1]);
            DVec3 cw = FloatingOrigin.ToWorld(c.transform.position), fw = FloatingOrigin.ToWorld(f.transform.position);
            float fHull = f.GetComponent<ShipHealth>().hull;

            string path = System.IO.Path.Combine(Application.temporaryCachePath, "bts_test_save.json");
            SaveSystem.Write(save.Capture(), path);
            SaveData d = SaveSystem.Read(path);
            bool fileOk = d != null && d.seed == UniverseConfig.SeedText && d.active == "fighter" && d.destroyedAsteroids.Contains(4242L);

            // Alles durcheinanderbringen, dann laden
            FloatingOrigin.SetOrigin(DVec3.zero);
            c.transform.SetPositionAndRotation(Vector3.zero, Quaternion.identity);
            fleet.Dock();
            fleet.TakeControl(c);
            f.GetComponent<ShipHealth>().Repair();
            ap.SetTarget(null);
            save.Apply(d);

            double ec = DVec3.Distance(FloatingOrigin.ToWorld(c.transform.position), cw);
            double ef = DVec3.Distance(FloatingOrigin.ToWorld(f.transform.position), fw);
            bool restored = ec < 0.05 && ef < 0.05 && !fleet.FighterDocked && fleet.Active == f
                            && Mathf.Abs(f.GetComponent<ShipHealth>().hull - fHull) < 0.01f && (f.Velocity - new Vector3(12f, -3f, 250f)).magnitude < 0.01f
                            && Quaternion.Angle(f.transform.rotation, Quaternion.Euler(-20f, 200f, 30f)) < 0.01f;
            bool apOk = planets == null || planets.Planets.Count < 2 || ap.Target == planets.Planets[1];
            bool ok = Check($"Spielstand: Datei {new System.IO.FileInfo(path).Length / 1024f:F1} KB lesbar {fileOk}, Positionen zurück (Abweichung {ec:F3} / {ef:F3} m), Zustand {restored}, Autopilot-Ziel {apOk}",
                fileOk && restored && apOk);
            System.IO.File.Delete(path);
            FloatingOrigin.SetOrigin(DVec3.zero);
            fleet.Dock();
            fleet.TakeControl(c);
            return ok;
        }

        /// <summary>Andocken auf der Korvette und wieder starten.</summary>
        private static bool TestDocking(PlayerFleet fleet)
        {
            if (fleet == null) return Check("Flotte fehlt", false);
            ShipController c = fleet.carrier, f = fleet.fighter;
            c.ResetMotion(); f.ResetMotion();
            c.transform.SetPositionAndRotation(Vector3.zero, Quaternion.identity);
            f.transform.SetPositionAndRotation(new Vector3(5000f, 0f, 0f), Quaternion.identity);
            fleet.TakeControl(f);
            bool farRefused = !fleet.Switch();
            f.transform.position = new Vector3(120f, 30f, 0f);
            bool docked = fleet.Switch() && fleet.FighterDocked && f.transform.parent == c.transform && fleet.Active == c;
            // mit der Korvette fliegen: Jäger bleibt oben drauf
            c.throttle = 1f;
            for (int i = 0; i < 3 * 60; i++) c.Simulate(Dt);
            float stuck = Vector3.Distance(f.transform.position, c.transform.TransformPoint(fleet.dockLocal));
            c.throttle = 0f;
            bool launched = fleet.Switch() && !fleet.FighterDocked && f.transform.parent == null && fleet.Active == f;
            float rel = (f.Velocity - c.Velocity).magnitude;
            bool ok = Check($"Andocken: zu weit abgelehnt {farRefused}, angedockt {docked}, Abstand zum Liegeplatz im Flug {stuck:F2} m", farRefused && docked && stuck < 0.01f);
            ok &= Check($"Jäger starten: {launched}, Tempo relativ zur Korvette {rel:F1} m/s (nach oben)", launched && rel > 5f && rel < 20f);
            return ok;
        }

        /// <summary>Start weg vom Mars gedreht: Autopilot muss wenden, hinfliegen und rechtzeitig ankommen.</summary>
        private static bool TestAutopilot(ShipController ship, FloatingOrigin origin, PlanetData mars)
        {
            var ap = ship.GetComponent<ShipAutopilot>();
            if (ap == null) return Check("Autopilot fehlt am Schiff", false);
            Vector3 away = (-mars.position.Normalized).ToVector3();
            Place(ship, new DVec3(0, 0, 0), away);
            ap.SetTarget(mars);
            ap.Engage();
            const float dt = 1f / 20f;
            float t = 0f;
            while (ap.Active && t < 90f * 60f)
            {
                ap.Step(dt);
                ship.Simulate(dt);
                ShiftIfNeeded(ship, origin);
                t += dt;
            }
            double alt = mars.DistanceToSurface(FloatingOrigin.ToWorld(ship.transform.position));
            double arrival = ap.ArrivalAltitude(mars);
            return Check($"Autopilot zum Mars: {t / 60f:F0} min, Höhe {alt / 1000.0:N0} km (Ziel {arrival / 1000.0:N0} km), Tempo danach {ship.Speed:F0} m/s, Status '{ap.Status}'",
                !ap.Active && t > 40f * 60f && t < 80f * 60f && alt > arrival * 0.5 && alt <= arrival * 1.01);
        }

        /// <summary>Laufen: vom Pilotensitz die Rampe hinunter aufs Hauptdeck, nicht durch Wände oder Böden.</summary>
        private static bool TestWalking(ShipController ship)
        {
            var crew = ship.GetComponent<ShipCrew>();
            var player = Object.FindAnyObjectByType<InteriorPlayer>();
            if (crew == null || player == null) return Check("Spielfigur fehlt", false);
            var cc = player.GetComponent<CharacterController>();
            cc.enabled = true;
            for (int i = 0; i < 32; i++)
                if (i != InteriorPlayer.ProxyLayer) Physics.IgnoreLayerCollision(InteriorPlayer.ProxyLayer, i, true);

            player.Spawn(crew.standLocal, 180f);
            float minY = float.MaxValue;
            player.scriptedMove = new Vector2(0f, 1f);
            for (int i = 0; i < 14 * 60; i++)
            {
                player.Simulate(Dt, false);
                minY = Mathf.Min(minY, player.FeetLocalPosition.y);
            }
            Vector3 down = player.FeetLocalPosition;
            bool ok = Check($"Laufen Brücke → Hauptdeck: Füße bei {down}, tiefster Punkt {minY:F2} m",
                down.y > -1.7f && down.y < -1.4f && down.z < 2f && minY > -1.7f);

            // Seitlich gegen die Wand
            player.Spawn(new Vector3(0f, -1.55f, -8f), 90f);
            for (int i = 0; i < 5 * 60; i++) player.Simulate(Dt, false);
            Vector3 wall = player.FeetLocalPosition;
            ok &= Check($"Gegen die Seitenwand: x = {wall.x:F2} (Wand bei 4,3)", wall.x < 4.3f && wall.x > 2.5f && wall.y > -1.7f);
            // Zurück nach vorne zum Pilotensitz (Diagnose: kommt man hin, greift F?)
            player.Spawn(new Vector3(0f, -1.55f, -5.5f), 0f);
            player.scriptedMove = new Vector2(0f, 1f);
            for (int i = 0; i < 16 * 60; i++) player.Simulate(Dt, false);
            player.scriptedMove = Vector2.zero;
            Vector3 back = player.FeetLocalPosition;
            Vector3 eye = player.EyeLocalPosition;
            bool canSit = crew.LookingAtSeat();
            ok &= Check($"Zurück zum Pilotensitz: Füße {back}, Abstand Auge–Sitz {(crew.seatLocal - player.EyeLocalPosition).magnitude:F2} m, Platz nehmen möglich {canSit}", canSit);

            // Zur Leiter laufen und in den Jäger steigen
            var fleet = Object.FindAnyObjectByType<PlayerFleet>();
            if (!fleet.FighterDocked) fleet.Dock();
            fleet.TakeControl(ship);
            player.Spawn(crew.hatchLocal + new Vector3(-1.5f, 0.05f, 0f), 90f); // 1,5 m daneben, Blick zur Leiter
            player.scriptedMove = new Vector2(0f, 1f);
            for (int i = 0; i < 60 && !crew.AtHatch(); i++) player.Simulate(Dt, false);
            player.scriptedMove = Vector2.zero;
            bool atHatch = crew.AtHatch();
            bool boarded = atHatch && crew.BoardFighter();
            ok &= Check($"Leiter zum Jäger: erreicht {atHatch}, eingestiegen {boarded}, steuert jetzt {fleet.Active.name}, angedockt {fleet.FighterDocked}",
                boarded && fleet.Active == fleet.fighter && !fleet.FighterDocked);
            fleet.Dock();
            fleet.TakeControl(ship);
            return ok;
        }

        /// <summary>Trägheit: Gleiten ohne Gas, Nachdrehen, Driften in Kurven, Neigen, Bremsen.</summary>
        private static bool TestInertia(PlayerFleet fleet)
        {
            ShipController f = fleet.fighter;
            if (fleet.FighterDocked) fleet.Launch();
            Place(f, new DVec3(0, 0, 0), Vector3.forward);
            f.transform.position = new Vector3(0f, 30000f, 0f); // weit weg von allem
            Physics.SyncTransforms();
            f.holdSpeed = false;
            f.flightAssist = true;
            void Run(float sec) { for (int i = 0; i < sec / Dt; i++) f.Simulate(Dt); }

            f.throttle = 1f; Run(5f);
            float vFull = f.Speed;
            f.throttle = 0f; Run(6f);
            float vCoast = f.Speed;
            bool coast = vFull > f.maxSpeed * 0.95f && vCoast > vFull * 0.98f;

            // Kurve: 1,5 s voll gieren, dann loslassen
            Quaternion r0 = f.transform.rotation;
            f.turnInput = new Vector3(0f, 1f, 0f); Run(1.5f);
            float bankInTurn = f.Bank;
            float yawAtRelease = Quaternion.Angle(r0, f.transform.rotation);
            float lag = Vector3.Angle(f.Velocity, f.transform.forward);
            f.turnInput = Vector3.zero; Run(1.5f);
            float overshoot = Quaternion.Angle(r0, f.transform.rotation) - yawAtRelease;
            Run(4f);
            float lagAfter = Vector3.Angle(f.Velocity, f.transform.forward);
            float vAfterTurn = f.Speed;
            bool turn = lag > 8f && lagAfter < 2f && overshoot > 4f && vAfterTurn > vCoast * 0.85f && bankInTurn < -f.maxBank * 0.4f;

            // Gegenlenken: von voll rechts auf voll links dauert
            f.turnInput = new Vector3(0f, 1f, 0f); Run(1f);
            f.turnInput = new Vector3(0f, -1f, 0f);
            float tFlip = 0f;
            Vector3 lastFwd = f.transform.forward;
            while (tFlip < 3f)
            {
                f.Simulate(Dt); tFlip += Dt;
                Vector3 fw = f.transform.forward;
                if (Vector3.SignedAngle(lastFwd, fw, Vector3.up) < 0f) break; // dreht jetzt nach links
                lastFwd = fw;
            }
            f.turnInput = Vector3.zero; Run(2f);

            f.brakeInput = true; Run(8f);
            float vBraked = f.Speed;
            f.brakeInput = false;
            bool brake = vBraked < 5f;

            bool ok = Check($"Trägheit: Vollgas {vFull:F0} m/s, nach 6 s ohne Gas {vCoast:F0} m/s · Kurve: Bahn hinkt {lag:F0}° hinterher, " +
                            $"dreht nach dem Loslassen {overshoot:F0}° weiter, danach {lagAfter:F1}°, Tempo {vAfterTurn:F0} m/s, Schräglage {bankInTurn:F0}° · " +
                            $"Gegenlenken braucht {tFlip:F2} s · Bremse → {vBraked:F1} m/s",
                coast && turn && tFlip > 0.2f && brake);
            f.holdSpeed = true;
            f.ResetMotion();
            fleet.Dock();
            fleet.TakeControl(fleet.carrier);
            return ok;
        }

        private static void Place(ShipController ship, DVec3 world, Vector3 forward)
        {
            FloatingOrigin.SetOrigin(world);
            ship.ResetMotion();
            ship.transform.SetPositionAndRotation(Vector3.zero, Quaternion.LookRotation(forward));
            Physics.SyncTransforms();
        }

        private static void Step(ShipController ship, FloatingOrigin origin, float seconds, out int shifts, out bool nan)
        {
            shifts = 0;
            nan = false;
            for (int i = 0; i < seconds / Dt; i++)
            {
                ship.Simulate(Dt);
                if (ShiftIfNeeded(ship, origin)) shifts++;
                Vector3 p = ship.transform.position;
                if (float.IsNaN(p.x + p.y + p.z) || float.IsNaN(ship.Speed)) nan = true;
            }
        }

        private static bool ShiftIfNeeded(ShipController ship, FloatingOrigin origin)
        {
            Vector3 p = ship.transform.position;
            if (p.sqrMagnitude < UniverseConfig.OriginShiftThreshold * UniverseConfig.OriginShiftThreshold) return false;
            origin.Shift(p);
            return true;
        }

        private static bool Check(string text, bool ok)
        {
            Debug.Log($"[Beyond the Sky] FLUGTEST {(ok ? "OK  " : "FEHLER")} {text}");
            return ok;
        }
    }
}
