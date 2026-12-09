using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace BeyondTheSky.EditorTools
{
    /// <summary>Baut die Browser-Version nach Web/ (für die Spieleliste auf der Webseite, GitHub Pages).</summary>
    public static class BuildWebGL
    {
        public const string OutDir = "Web";

        [MenuItem("Beyond the Sky/Browser-Version bauen")]
        public static void Run()
        {
            PlayerSettings.companyName = "Beyond the Sky";
            PlayerSettings.productName = "Beyond the Sky";
            PlayerSettings.SplashScreen.show = false;
            PlayerSettings.runInBackground = true;
            // GitHub Pages schickt keine passenden Kopfzeilen für .gz – der Browser entpackt dann selbst
            PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Gzip;
            PlayerSettings.WebGL.decompressionFallback = true;
            PlayerSettings.WebGL.dataCaching = true;
            PlayerSettings.WebGL.exceptionSupport = WebGLExceptionSupport.None;
            // BTS_SYMBOLS=1: Funktionsnamen extra ausgeben (Fehlersuche bei Abstürzen im Browser)
            PlayerSettings.WebGL.debugSymbolMode = System.Environment.GetEnvironmentVariable("BTS_SYMBOLS") == "1" ? WebGLDebugSymbolMode.External : WebGLDebugSymbolMode.Off;
            // Vollständig erzeugter Code statt geteilter Generics: die geteilten Aufrufe liefen im Browser in eine Endlosschleife (Stack-Überlauf)
            PlayerSettings.SetIl2CppCodeGeneration(UnityEditor.Build.NamedBuildTarget.WebGL, UnityEditor.Build.Il2CppCodeGeneration.OptimizeSpeed);
            PlayerSettings.WebGL.template = "PROJECT:BeyondTheSky"; // eigene Seite: Vollbild, dunkel, eigener Ladebalken

            if (Directory.Exists(OutDir)) Directory.Delete(OutDir, true);
            var options = new BuildPlayerOptions
            {
                scenes = new[] { "Assets/Scenes/Main.unity" },
                locationPathName = OutDir,
                target = BuildTarget.WebGL,
                options = BuildOptions.None,
            };
            BuildReport r = BuildPipeline.BuildPlayer(options);
            if (r.summary.result == BuildResult.Succeeded)
                File.Copy("Assets/BeyondTheSky/Audio/LIZENZEN.txt", Path.Combine(OutDir, "LIZENZEN.txt"), true);
            Debug.Log($"[Beyond the Sky] WEBGL {r.summary.result}: {r.summary.totalSize / (1024f * 1024f):F0} MB, {r.summary.totalErrors} Fehler, {r.summary.totalTime.TotalSeconds:F0} s → {OutDir}");
            if (Application.isBatchMode) EditorApplication.Exit(r.summary.result == BuildResult.Succeeded ? 0 : 1);
        }
    }
}
