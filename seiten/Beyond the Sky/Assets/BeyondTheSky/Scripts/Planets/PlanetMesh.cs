using UnityEngine;
using UnityEngine.Rendering;

namespace BeyondTheSky
{
    /// <summary>Glatte Einheitskugel aus sechs Würfelseiten (für Planeten und Atmosphären).</summary>
    public static class PlanetMesh
    {
        public static Mesh UnitSphere(int resolution)
        {
            Vector3[] faces = { Vector3.right, Vector3.left, Vector3.up, Vector3.down, Vector3.forward, Vector3.back };
            int perFace = (resolution + 1) * (resolution + 1);
            var verts = new Vector3[perFace * 6];
            var tris = new int[resolution * resolution * 6 * 6];
            int v = 0, t = 0;

            foreach (Vector3 n in faces)
            {
                Vector3 a = new Vector3(n.y, n.z, n.x);
                Vector3 b = Vector3.Cross(n, a);
                int start = v;
                for (int y = 0; y <= resolution; y++)
                for (int x = 0; x <= resolution; x++)
                {
                    // tan-Verzerrung für gleichmäßigere Dreiecke
                    float u = Mathf.Tan((x / (float)resolution * 2f - 1f) * Mathf.PI * 0.25f);
                    float w = Mathf.Tan((y / (float)resolution * 2f - 1f) * Mathf.PI * 0.25f);
                    verts[v++] = (n + u * a + w * b).normalized;
                }
                for (int y = 0; y < resolution; y++)
                for (int x = 0; x < resolution; x++)
                {
                    int i = start + y * (resolution + 1) + x;
                    tris[t++] = i; tris[t++] = i + resolution + 1; tris[t++] = i + resolution + 2;
                    tris[t++] = i; tris[t++] = i + resolution + 2; tris[t++] = i + 1;
                }
            }

            // Wicklung prüfen: Außenseite muss sichtbar sein
            Vector3 c = Vector3.Cross(verts[tris[1]] - verts[tris[0]], verts[tris[2]] - verts[tris[0]]);
            if (Vector3.Dot(c, verts[tris[0]]) < 0f)
                for (int i = 0; i < tris.Length; i += 3) (tris[i + 1], tris[i + 2]) = (tris[i + 2], tris[i + 1]);

            var mesh = new Mesh { name = "PlanetSphere", indexFormat = IndexFormat.UInt32 };
            mesh.vertices = verts;
            mesh.normals = verts;
            mesh.triangles = tris;
            mesh.bounds = new Bounds(Vector3.zero, Vector3.one * 2.2f);
            return mesh;
        }

        /// <summary>Flacher Ring in der XZ-Ebene. uv.x läuft von innen (0) nach außen (1).</summary>
        public static Mesh Ring(float inner, float outer, int segments = 256)
        {
            var verts = new Vector3[(segments + 1) * 2];
            var normals = new Vector3[verts.Length];
            var uvs = new Vector2[verts.Length];
            var tris = new int[segments * 6];
            for (int i = 0; i <= segments; i++)
            {
                float a = i / (float)segments * Mathf.PI * 2f;
                var d = new Vector3(Mathf.Cos(a), 0f, Mathf.Sin(a));
                verts[i * 2] = d * inner;
                verts[i * 2 + 1] = d * outer;
                normals[i * 2] = normals[i * 2 + 1] = Vector3.up;
                uvs[i * 2] = new Vector2(0f, i / (float)segments);
                uvs[i * 2 + 1] = new Vector2(1f, i / (float)segments);
            }
            for (int i = 0; i < segments; i++)
            {
                int v = i * 2, t = i * 6;
                tris[t] = v; tris[t + 1] = v + 1; tris[t + 2] = v + 3;
                tris[t + 3] = v; tris[t + 4] = v + 3; tris[t + 5] = v + 2;
            }
            var mesh = new Mesh { name = "PlanetRing" };
            mesh.vertices = verts;
            mesh.normals = normals;
            mesh.uv = uvs;
            mesh.triangles = tris;
            mesh.bounds = new Bounds(Vector3.zero, Vector3.one * (outer * 2.1f));
            return mesh;
        }
    }
}
