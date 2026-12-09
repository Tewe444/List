using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>
    /// Hält die aus dem Seed erzeugten Asteroiden-Formen und die Felsmaterialien.
    /// Statt für jeden Brocken ein eigenes Netz zu bauen, werden wenige Formen
    /// mit Zufallsgröße und -drehung wiederverwendet.
    /// </summary>
    public sealed class AsteroidLibrary
    {
        public readonly Mesh[] meshes;
        public readonly Material[] materials;

        public AsteroidLibrary(ulong seed, int variants, Material[] materials)
        {
            this.materials = materials;
            meshes = new Mesh[variants];
            for (int i = 0; i < variants; i++)
                meshes[i] = AsteroidMeshBuilder.Build(seed, i);
        }

        public int MeshCount => meshes.Length;
        public int MaterialCount => materials != null ? materials.Length : 0;
    }
}
