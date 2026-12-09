using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>Gemeinsame Bausteine für Waffen und Effekte (von ProjectSetup in die Szene gesetzt).</summary>
    public class CombatAssets : MonoBehaviour
    {
        public Material glowMaterial;   // additiv, weiche Kugel
        public Material beamMaterial;   // additiv, flach (Railgun-Spur)
        public GameObject weaponModels; // Weapons.fbx: Weapon_Laser, Weapon_Plasma, ...

        private static CombatAssets _instance;
        public static CombatAssets Instance => _instance != null ? _instance : (_instance = FindAnyObjectByType<CombatAssets>());

        private static Mesh _sphere;
        public static Mesh Sphere => _sphere != null ? _sphere : (_sphere = PlanetMesh.UnitSphere(12));

        public GameObject WeaponModel(WeaponType t)
        {
            if (weaponModels == null) return null;
            Transform c = weaponModels.transform.Find("Weapon_" + t);
            return c != null ? c.gameObject : null;
        }

        /// <summary>Leuchtende Kugel/Ellipse als Objekt (Geschoss, Blitz).</summary>
        public GameObject MakeGlow(string name, Color color, Vector3 scale)
        {
            var go = new GameObject(name);
            go.transform.localScale = scale;
            go.AddComponent<MeshFilter>().sharedMesh = Sphere;
            var r = go.AddComponent<MeshRenderer>();
            r.sharedMaterial = glowMaterial;
            r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            r.receiveShadows = false;
            SetColor(r, color);
            return go;
        }

        private static MaterialPropertyBlock _mpb;
        public static void SetColor(Renderer r, Color c)
        {
            _mpb ??= new MaterialPropertyBlock();
            _mpb.SetColor("_Color", c);
            r.SetPropertyBlock(_mpb);
        }

        public static void Kill(GameObject go)
        {
            if (Application.isPlaying) Destroy(go); else DestroyImmediate(go);
        }
    }
}
