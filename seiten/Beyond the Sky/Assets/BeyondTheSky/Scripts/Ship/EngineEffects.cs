using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace BeyondTheSky
{
    /// <summary>
    /// Triebwerks-Flammen und Düsenleuchten, gesteuert vom Schub des Schiffs.
    /// Flammen hängen an den Markierungen Engine_L / Engine_R / Engine_C aus dem Blender-Modell.
    /// </summary>
    public class EngineEffects : MonoBehaviour
    {
        public ShipController ship;
        public Material flameMaterial;
        public Transform[] engines;
        public float[] engineRadius = { 1.5f, 1.5f, 2.1f };
        public Renderer[] glowRenderers;
        public Color glowColor = new Color(0.35f, 0.65f, 1f);
        public Color cruiseColor = new Color(0.75f, 0.55f, 1f);

        private readonly List<Transform> _flames = new List<Transform>();
        private MaterialPropertyBlock _mpb;
        private static Mesh _flameMesh;

        private void Start() => Build();

        private void LateUpdate() => Refresh();

        /// <summary>Flammen anlegen (auch für Vorschaubilder im Editor aufrufbar).</summary>
        public void Build()
        {
            if (_flames.Count > 0) return;
            _mpb = new MaterialPropertyBlock();
            if (_flameMesh == null) _flameMesh = BuildFlameMesh();
            for (int i = 0; i < engines.Length; i++)
            {
                if (engines[i] == null) continue;
                var go = new GameObject("Flame");
                go.transform.SetParent(engines[i], false);
                go.AddComponent<MeshFilter>().sharedMesh = _flameMesh;
                var mr = go.AddComponent<MeshRenderer>();
                mr.sharedMaterial = flameMaterial;
                mr.shadowCastingMode = ShadowCastingMode.Off;
                mr.receiveShadows = false;
                float r = i < engineRadius.Length ? engineRadius[i] : 1.5f;
                go.transform.localScale = new Vector3(r, r, r);
                _flames.Add(go.transform);
            }
        }

        public void Refresh()
        {
            if (ship == null || _mpb == null) return;
            float level = ship.EngineLevel;
            bool cruise = ship.Cruise == ShipController.CruiseState.Active;
            Color c = Color.Lerp(glowColor, cruiseColor, cruise ? 1f : ship.SpoolProgress);
            float flicker = 0.92f + 0.08f * Mathf.PerlinNoise(Time.time * 18f, 0.3f);

            for (int i = 0; i < _flames.Count; i++)
            {
                Transform f = _flames[i];
                float r = i < engineRadius.Length ? engineRadius[i] : 1.5f;
                float length = r * (0.6f + level * 5f) * flicker;
                f.localScale = new Vector3(r, r, Mathf.Max(length, 0.01f));
                f.gameObject.SetActive(level > 0.02f);
                var mr = f.GetComponent<MeshRenderer>();
                mr.GetPropertyBlock(_mpb);
                _mpb.SetColor("_Color", c * (0.4f + Mathf.Min(level, 2f) * 1.2f));
                mr.SetPropertyBlock(_mpb);
            }

            if (glowRenderers != null)
            {
                foreach (Renderer g in glowRenderers)
                {
                    if (g == null) continue;
                    g.GetPropertyBlock(_mpb);
                    _mpb.SetColor("_EmissionColor", c * (0.6f + level * 6f));
                    g.SetPropertyBlock(_mpb);
                }
            }
        }

        /// <summary>Kegel entlang -Z (nach hinten), Länge 1, Radius 1 an der Düse. uv.y = 0 Düse … 1 Spitze.</summary>
        private static Mesh BuildFlameMesh()
        {
            const int segs = 24, rings = 10;
            var verts = new List<Vector3>();
            var uvs = new List<Vector2>();
            var normals = new List<Vector3>();
            var tris = new List<int>();
            for (int r = 0; r <= rings; r++)
            {
                float t = r / (float)rings;
                float radius = Mathf.Lerp(1f, 0.08f, Mathf.Pow(t, 0.6f));
                for (int s = 0; s <= segs; s++)
                {
                    float a = s / (float)segs * Mathf.PI * 2f;
                    var d = new Vector3(Mathf.Cos(a), Mathf.Sin(a), 0f);
                    verts.Add(d * radius + Vector3.back * t);
                    normals.Add(d);
                    uvs.Add(new Vector2(s / (float)segs, t));
                }
            }
            for (int r = 0; r < rings; r++)
            for (int s = 0; s < segs; s++)
            {
                int a = r * (segs + 1) + s, b = a + segs + 1;
                tris.AddRange(new[] { a, b, a + 1, a + 1, b, b + 1 });
            }
            var mesh = new Mesh { name = "EngineFlame" };
            mesh.SetVertices(verts);
            mesh.SetNormals(normals);
            mesh.SetUVs(0, uvs);
            mesh.SetTriangles(tris, 0);
            mesh.bounds = new Bounds(new Vector3(0f, 0f, -0.5f), new Vector3(2.2f, 2.2f, 1.2f));
            return mesh;
        }
    }
}
