using System;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace BeyondTheSky
{
    /// <summary>
    /// Floating Origin: Unity rechnet in float und wird ab ein paar Kilometern ungenau.
    /// Entfernt sich der Fokus (Kamera/Schiff) zu weit vom Nullpunkt, wird die ganze Welt
    /// zurückgeschoben und die Verschiebung in <see cref="Origin"/> (double) gemerkt.
    /// </summary>
    [DefaultExecutionOrder(1000)]
    public class FloatingOrigin : MonoBehaviour
    {
        public static FloatingOrigin Instance { get; private set; }

        /// <summary>Weltposition des Unity-Nullpunkts.</summary>
        public static DVec3 Origin { get; private set; } = DVec3.zero;

        /// <summary>Wird nach jeder Verschiebung mit dem Versatz aufgerufen.</summary>
        public static event Action<Vector3> Shifted;

        public Transform focus;

        private void Awake()
        {
            Instance = this;
            Origin = DVec3.zero;
        }

        private void OnDestroy()
        {
            if (Instance == this) Instance = null;
        }

        private void LateUpdate()
        {
            if (focus == null) return;
            Vector3 p = focus.position;
            if (p.sqrMagnitude > UniverseConfig.OriginShiftThreshold * UniverseConfig.OriginShiftThreshold)
                Shift(p);
        }

        public void Shift(Vector3 offset)
        {
            Origin += offset;
            for (int s = 0; s < SceneManager.sceneCount; s++)
            {
                Scene scene = SceneManager.GetSceneAt(s);
                if (!scene.isLoaded) continue;
                foreach (GameObject root in scene.GetRootGameObjects())
                    if (root.GetComponent<IgnoreFloatingOrigin>() == null)
                        root.transform.position -= offset;
            }
            Physics.SyncTransforms();
            Shifted?.Invoke(offset);
        }

        /// <summary>Nur für Werkzeuge (Vorschaubilder, Teleport): Ursprung direkt setzen.</summary>
        public static void SetOrigin(DVec3 origin) => Origin = origin;

        public static Vector3 ToLocal(DVec3 world) => (world - Origin).ToVector3();
        public static DVec3 ToWorld(Vector3 local) => Origin + (DVec3)local;
    }
}
