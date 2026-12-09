using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace BeyondTheSky.EditorTools
{
    /// <summary>Baut das fertige Windows-Spiel nach Builds/Windows/BeyondTheSky.exe.</summary>
    public static class BuildWindows
    {
        public const string OutDir = "Builds/Windows";

        [MenuItem("Beyond the Sky/Windows-Spiel bauen")]
        public static void Run()
        {
            PlayerSettings.companyName = "Beyond the Sky";
            PlayerSettings.productName = "Beyond the Sky";
            PlayerSettings.bundleVersion = "1.0";
            PlayerSettings.fullScreenMode = FullScreenMode.FullScreenWindow;
            PlayerSettings.resizableWindow = true;
            PlayerSettings.runInBackground = true;
            PlayerSettings.visibleInBackground = true;
            PlayerSettings.SplashScreen.show = false;
            PlayerSettings.usePlayerLog = true;

            var options = new BuildPlayerOptions
            {
                scenes = new[] { "Assets/Scenes/Main.unity" },
                locationPathName = Path.Combine(OutDir, "BeyondTheSky.exe"),
                target = BuildTarget.StandaloneWindows64,
                options = BuildOptions.None,
            };
            BuildReport r = BuildPipeline.BuildPlayer(options);
            if (r.summary.result == BuildResult.Succeeded)
            {
                File.Copy("Assets/BeyondTheSky/Audio/LIZENZEN.txt", Path.Combine(OutDir, "LIZENZEN.txt"), true);
                string backup = Path.Combine(OutDir, "BeyondTheSky_BackUpThisFolder_ButDontShipItWithYourGame");
                if (Directory.Exists(backup)) Directory.Delete(backup, true); // nur Debug-Daten, gehören nicht ins Spiel
            }
            Debug.Log($"[Beyond the Sky] BUILD {r.summary.result}: {r.summary.totalSize / (1024f * 1024f):F0} MB, {r.summary.totalErrors} Fehler, {r.summary.totalTime.TotalSeconds:F0} s → {options.locationPathName}");
            if (Application.isBatchMode) EditorApplication.Exit(r.summary.result == BuildResult.Succeeded ? 0 : 1);
        }
    }
}
