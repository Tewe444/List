using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace BeyondTheSky.EditorTools
{
    /// <summary>Vorschaubilder der Planetenoberflächen (Meer, Lava, Eis, Wüste) nach Logs/.</summary>
    public static class SurfacePreview
    {
        [MenuItem("Beyond the Sky/Oberflächen-Vorschau rendern")]
        public static void Run()
        {
            Shot(PlanetType.Ocean, new Color(0.1f, 0.35f, 0.6f), new Color(0.03f, 0.12f, 0.3f), new Color(0.3f, 0.45f, 0.2f), new Color(0.55f, 0.72f, 0.95f));
            Shot(PlanetType.Lava, new Color(0.17f, 0.15f, 0.14f), new Color(0.07f, 0.06f, 0.06f), new Color(1f, 0.45f, 0.08f), new Color(0.35f, 0.16f, 0.1f));
            Shot(PlanetType.Ice, new Color(0.85f, 0.9f, 0.95f), new Color(0.5f, 0.6f, 0.7f), new Color(0.95f, 0.97f, 1f), new Color(0.6f, 0.75f, 0.92f));
            BoatShots();
            Shot(PlanetType.Desert, new Color(0.8f, 0.62f, 0.4f), new Color(0.6f, 0.42f, 0.25f), new Color(0.9f, 0.85f, 0.75f), new Color(0.85f, 0.7f, 0.55f));
        }

        private static void BoatShots()
        {
            EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            var p = new PlanetData { name = "VorschauOcean", type = PlanetType.Ocean, colorA = new Color(0.1f, 0.35f, 0.6f), colorB = new Color(0.03f, 0.12f, 0.3f), colorC = new Color(0.3f, 0.45f, 0.2f), noiseOffset = new Vector3(0.3f, 0.1f, 0.7f), relief = 1f };
            GameObject surf = PlanetSurface.Build(p, out Material mat);
            PlanetSurface.Noise n = PlanetSurface.MakeNoise(p);
            Color sky = new Color(0.55f, 0.72f, 0.95f);
            Light(mat, sky);
            var sun = new GameObject("Sonne").AddComponent<Light>();
            sun.type = LightType.Directional;
            sun.transform.rotation = Quaternion.Euler(34f, 60f, 0f);
            sun.intensity = 1.3f;
            RenderSettings.ambientLight = sky * 0.5f;
            Vector3 at = new Vector3(260f, n.sea, 40f);
            Boat boat = Boat.Spawn(at, Quaternion.Euler(0f, 140f, 0f), 9.81f, surf.transform, n.sea);
            var mats = new System.Collections.Generic.Dictionary<string, Material>();
            foreach (string guid in AssetDatabase.FindAssets("t:Material", new[] { "Assets/BeyondTheSky/Materials" }))
            {
                var m = AssetDatabase.LoadAssetAtPath<Material>(AssetDatabase.GUIDToAssetPath(guid));
                if (m != null) mats[Boat.BaseName(m.name)] = m;
            }
            foreach (var r in boat.GetComponentsInChildren<Renderer>(true))
            {
                Material[] arr = r.sharedMaterials;
                for (int i = 0; i < arr.Length; i++)
                    if (arr[i] != null && mats.TryGetValue(Boat.BaseName(arr[i].name), out Material m)) arr[i] = m;
                r.sharedMaterials = arr;
            }
            boat.SetWings(0f);
            Render(sky, at + new Vector3(-9f, 3.5f, -6f), at + Vector3.up * 0.8f, "Preview_BoatWater.png");
            boat.SetWings(1f);
            boat.transform.position = at + Vector3.up * 40f;
            boat.transform.rotation = Quaternion.Euler(-8f, 140f, -15f);
            Render(sky, at + new Vector3(-10f, 44f, -9f), at + Vector3.up * 40.5f, "Preview_BoatFlight.png");
            Object.DestroyImmediate(boat.gameObject);
            Object.DestroyImmediate(surf);
        }

        private static void Light(Material mat, Color sky)
        {
            Vector3 toSun = Quaternion.Euler(34f, 60f, 0f) * Vector3.back;
            Color skyLin = sky.linear;
            mat.SetVector("_SunDir", toSun);
            mat.SetColor("_SunColor", Color.white);
            mat.SetColor("_Ambient", skyLin * 0.42f);
            mat.SetColor("_HazeColor", new Color(skyLin.r, skyLin.g, skyLin.b, 1f));
            Shader.SetGlobalVector("_SurfSunDir", toSun);
            Shader.SetGlobalColor("_SurfSunColor", Color.white);
            Shader.SetGlobalColor("_SurfAmbient", skyLin * 0.42f);
            Shader.SetGlobalColor("_SurfHaze", new Color(skyLin.r, skyLin.g, skyLin.b, 1f));
            Shader.SetGlobalVector("_SurfHazeRange", new Vector4(mat.GetFloat("_HazeStart"), mat.GetFloat("_HazeEnd"), 0f, 0f));
        }

        private static void Render(Color sky, Vector3 from, Vector3 to, string file)
        {
            var camGo = new GameObject("Kamera");
            var cam = camGo.AddComponent<Camera>();
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = sky;
            cam.farClipPlane = 16000f;
            cam.nearClipPlane = 0.1f;
            cam.fieldOfView = 50f;
            camGo.transform.SetPositionAndRotation(from, Quaternion.LookRotation(to - from));
            var rt = new RenderTexture(1600, 900, 24, RenderTextureFormat.ARGB32);
            cam.targetTexture = rt;
            cam.Render();
            RenderTexture.active = rt;
            var tex = new Texture2D(rt.width, rt.height, TextureFormat.RGB24, false);
            tex.ReadPixels(new Rect(0, 0, rt.width, rt.height), 0, 0);
            tex.Apply();
            File.WriteAllBytes(Path.Combine("Logs", file), tex.EncodeToPNG());
            RenderTexture.active = null;
            cam.targetTexture = null;
            Object.DestroyImmediate(tex);
            Object.DestroyImmediate(camGo);
            rt.Release();
        }

        private static void Shot(PlanetType type, Color a, Color b, Color c, Color sky)
        {
            EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            var p = new PlanetData { name = "Vorschau" + type, type = type, colorA = a, colorB = b, colorC = c, noiseOffset = new Vector3(0.3f, 0.1f, 0.7f), relief = 1f };
            GameObject surf = PlanetSurface.Build(p, out Material mat);

            Vector3 toSun = Quaternion.Euler(34f, 60f, 0f) * Vector3.back;
            Color skyLin = sky.linear;
            mat.SetVector("_SunDir", toSun);
            mat.SetColor("_SunColor", Color.white);
            mat.SetColor("_Ambient", skyLin * 0.42f);
            mat.SetColor("_HazeColor", new Color(skyLin.r, skyLin.g, skyLin.b, 1f));
            Shader.SetGlobalVector("_SurfSunDir", toSun);
            Shader.SetGlobalColor("_SurfSunColor", Color.white);
            Shader.SetGlobalColor("_SurfAmbient", skyLin * 0.42f);
            Shader.SetGlobalColor("_SurfHaze", new Color(skyLin.r, skyLin.g, skyLin.b, 1f));
            Shader.SetGlobalVector("_SurfHazeRange", new Vector4(mat.GetFloat("_HazeStart"), mat.GetFloat("_HazeEnd"), 0f, 0f));

            var camGo = new GameObject("Kamera");
            var cam = camGo.AddComponent<Camera>();
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = sky;
            cam.farClipPlane = 16000f;
            cam.nearClipPlane = 0.3f;
            cam.fieldOfView = 60f;
            camGo.transform.position = new Vector3(0f, 60f, 0f);
            camGo.transform.rotation = Quaternion.Euler(14f, 200f, 0f);

            var rt = new RenderTexture(1600, 900, 24, RenderTextureFormat.ARGB32);
            cam.targetTexture = rt;
            cam.Render();
            RenderTexture.active = rt;
            var tex = new Texture2D(rt.width, rt.height, TextureFormat.RGB24, false);
            tex.ReadPixels(new Rect(0, 0, rt.width, rt.height), 0, 0);
            tex.Apply();
            File.WriteAllBytes(Path.Combine("Logs", $"Preview_Surface{type}.png"), tex.EncodeToPNG());
            RenderTexture.active = null;
            cam.targetTexture = null;
            Object.DestroyImmediate(tex);
            rt.Release();
            Object.DestroyImmediate(surf);
            Debug.Log($"[Beyond the Sky] PREVIEW Oberfläche {type}");
        }
    }
}
