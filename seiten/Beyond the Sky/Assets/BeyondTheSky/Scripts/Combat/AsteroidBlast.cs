using System.Collections;
using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>
    /// Große Asteroiden-Explosion in Wellen: greller Kern, Druckwelle, Feuerball aus vielen Glutkugeln,
    /// Funkenregen, glühende Brocken, Nachknall-Explosionen und eine langsam treibende Staubwolke.
    /// </summary>
    public class AsteroidBlast : MonoBehaviour
    {
        private float _r;
        private SeededRandom _rng;
        private Mesh _mesh;
        private Material _mat;

        public static void Spawn(Vector3 pos, float radius, ulong seed, Mesh mesh, Material mat)
        {
            if (!Application.isPlaying || CombatAssets.Instance == null) return;
            var go = new GameObject("AsteroidBlast");
            go.transform.position = pos;
            var b = go.AddComponent<AsteroidBlast>();
            b._r = Mathf.Max(radius, 2f); b._rng = new SeededRandom(seed); b._mesh = mesh; b._mat = mat;
        }

        private IEnumerator Start()
        {
            Vector3 p = transform.position;
            float R = _r;
            var rng = _rng;
            Color hot = new Color(1f, 0.82f, 0.55f), fire = new Color(1f, 0.45f, 0.12f), ember = new Color(1f, 0.25f, 0.05f);

            // 1. Greller Kern und Wucht
            FxFlash.Spawn(p, new Color(1f, 0.95f, 0.88f) * 18f, R * 0.5f, R * 1.8f, 0.22f, null, R * 16f);
            CameraShake.Add(p, Mathf.Clamp(R * 0.05f, 0.35f, 2f), R * 45f);
            GameAudio.Play(Sfx.BigExplosion, p, 1f, Mathf.Clamp(1.1f - R * 0.01f, 0.55f, 1f), 120f + R * 6f);

            // 2. Druckwelle: flache, schnell wachsende Scheibe
            Shockwave.Spawn(p, rng.Rotation(), R * 7f, new Color(1f, 0.7f, 0.4f) * 5f, 0.7f);
            if (R > 10f) Shockwave.Spawn(p, rng.Rotation(), R * 4.5f, new Color(0.8f, 0.85f, 1f) * 3f, 0.5f);

            // 3. Feuerball aus vielen Glutkugeln
            int balls = Mathf.Clamp(Mathf.RoundToInt(R / 2f), 7, 20);
            for (int i = 0; i < balls; i++)
            {
                Vector3 o = rng.OnUnitSphere() * R * rng.Range(0.1f, 0.8f);
                Color c = Color.Lerp(hot, ember, rng.Range(0f, 1f)) * rng.Range(5f, 9f);
                FxFlash.Spawn(p + o, c, R * 0.25f, R * rng.Range(1.1f, 2.3f), rng.Range(0.7f, 1.7f), null, i == 0 ? R * 10f : 0f);
            }

            // 4. Funkenregen
            int sparks = Mathf.Clamp(Mathf.RoundToInt(R * 2.5f), 24, 80);
            for (int i = 0; i < sparks; i++)
            {
                Vector3 v = rng.OnUnitSphere() * R * rng.Range(1.5f, 5f);
                Ember.Spawn(p, v, Mathf.Clamp(R * 0.05f, 0.12f, 1.2f), rng.Range(0.7f, 2.2f));
            }

            // 5. Brocken: große glühen nach, kleine fliegen schnell weg
            if (_mesh != null && _mat != null)
            {
                int big = Mathf.Clamp(Mathf.RoundToInt(R / 2.5f), 6, 16);
                for (int i = 0; i < big; i++) Chunk(p, R, rng.Range(0.1f, 0.3f), rng.Range(0.4f, 1.6f), rng.Range(6f, 11f), true);
                int small = Mathf.Clamp(Mathf.RoundToInt(R), 10, 28);
                for (int i = 0; i < small; i++) Chunk(p, R, rng.Range(0.025f, 0.07f), rng.Range(1.8f, 4f), rng.Range(3f, 6f), rng.Range(0f, 1f) < 0.4f);
            }

            // 6. Nachknall: kleinere Explosionen ringsum
            int pops = R > 15f ? 5 : 3;
            for (int i = 0; i < pops; i++)
            {
                yield return new WaitForSeconds(rng.Range(0.07f, 0.22f));
                Vector3 q = p + rng.OnUnitSphere() * R * rng.Range(0.6f, 1.5f);
                FxFlash.Spawn(q, fire * 7f, R * 0.15f, R * rng.Range(0.6f, 1.1f), 0.55f, null, R * 5f);
                for (int k = 0; k < 6; k++) Ember.Spawn(q, rng.OnUnitSphere() * R * rng.Range(1f, 3f), Mathf.Clamp(R * 0.035f, 0.1f, 0.8f), rng.Range(0.5f, 1.2f));
                GameAudio.Play(Sfx.Explosion, q, 0.45f, rng.Range(1.2f, 1.6f), 60f + R * 3f);
            }

            // 7. Staubwolke: treibt langsam auseinander und verblasst
            int dust = Mathf.Clamp(Mathf.RoundToInt(R / 3f), 5, 12);
            for (int i = 0; i < dust; i++)
            {
                Vector3 o = rng.OnUnitSphere() * R * rng.Range(0.2f, 1f);
                FxFlash.Spawn(p + o, new Color(0.42f, 0.32f, 0.24f) * rng.Range(0.25f, 0.45f), R * 0.8f, R * rng.Range(3f, 5.5f), rng.Range(3f, 5f));
            }
            Destroy(gameObject, 1f);
        }

        private void Chunk(Vector3 p, float R, float size, float speed, float life, bool glowing)
        {
            var go = new GameObject("Debris");
            Vector3 dir = _rng.OnUnitSphere();
            go.transform.position = p + dir * R * 0.4f;
            go.transform.rotation = _rng.Rotation();
            go.transform.localScale = Vector3.one * R * size;
            go.AddComponent<MeshFilter>().sharedMesh = _mesh;
            var r = go.AddComponent<MeshRenderer>();
            r.sharedMaterial = _mat;
            r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            var d = go.AddComponent<Debris>();
            d.velocity = dir * R * speed + _rng.OnUnitSphere() * R * 0.2f;
            d.spin = _rng.OnUnitSphere() * _rng.Range(40f, 220f);
            d.life = life;
            // glühende Hülle, kühlt ab
            if (glowing) FxFlash.Spawn(go.transform.position, new Color(1f, 0.35f, 0.08f) * 3.5f, 1.2f, 1.35f, _rng.Range(1.2f, 2.5f), go.transform);
        }
    }

    /// <summary>Funke: fliegt, zieht einen Strich hinter sich her, kühlt von Gelb nach Rot ab.</summary>
    public class Ember : MonoBehaviour
    {
        private Vector3 _v;
        private float _life, _t, _w;
        private Renderer _r;

        public static void Spawn(Vector3 pos, Vector3 velocity, float width, float life)
        {
            var a = CombatAssets.Instance;
            if (a == null) return;
            GameObject go = a.MakeGlow("Ember", Color.white, Vector3.one * width);
            go.transform.position = pos;
            var e = go.AddComponent<Ember>();
            e._v = velocity; e._life = life; e._w = width; e._r = go.GetComponent<Renderer>();
        }

        private void Update()
        {
            float dt = Time.deltaTime;
            _t += dt;
            float k = Mathf.Clamp01(_t / _life);
            _v *= 1f - 0.9f * dt;
            transform.position += _v * dt;
            float speed = _v.magnitude;
            if (speed > 0.01f) transform.rotation = Quaternion.LookRotation(_v);
            transform.localScale = new Vector3(_w, _w, _w + speed * 0.06f);
            Color c = Color.Lerp(new Color(1f, 0.9f, 0.6f) * 10f, new Color(1f, 0.2f, 0.04f) * 4f, k) * (1f - k);
            CombatAssets.SetColor(_r, c);
            if (_t >= _life) Destroy(gameObject);
        }
    }

    /// <summary>Druckwelle: dünne Scheibe, die schnell aufgeht und verblasst.</summary>
    public class Shockwave : MonoBehaviour
    {
        private float _size, _life, _t;
        private Color _c;
        private Renderer _r;

        public static void Spawn(Vector3 pos, Quaternion rot, float size, Color color, float life)
        {
            var a = CombatAssets.Instance;
            if (a == null) return;
            GameObject go = a.MakeGlow("Shockwave", color, Vector3.zero);
            go.transform.SetPositionAndRotation(pos, rot);
            var s = go.AddComponent<Shockwave>();
            s._size = size; s._life = life; s._c = color; s._r = go.GetComponent<Renderer>();
        }

        private void Update()
        {
            _t += Time.deltaTime;
            float k = Mathf.Clamp01(_t / _life);
            float e = 1f - (1f - k) * (1f - k) * (1f - k);
            float s = _size * e;
            transform.localScale = new Vector3(s, s * 0.02f + 0.05f, s);
            CombatAssets.SetColor(_r, _c * (1f - k) * (1f - k));
            if (_t >= _life) Destroy(gameObject);
        }
    }

    /// <summary>Kamerawackeln bei nahen Explosionen; klingt schnell ab.</summary>
    [DefaultExecutionOrder(10000)]
    public class CameraShake : MonoBehaviour
    {
        private float _amp;
        private Vector3 _applied;

        public static void Add(Vector3 at, float strength, float range)
        {
            Camera cam = Camera.main;
            if (cam == null) return;
            float f = Mathf.Clamp01(1f - Vector3.Distance(cam.transform.position, at) / range);
            if (f <= 0f) return;
            var s = cam.GetComponent<CameraShake>();
            if (s == null) s = cam.gameObject.AddComponent<CameraShake>();
            s._amp = Mathf.Max(s._amp, strength * f * f);
        }

        private void LateUpdate()
        {
            transform.localPosition -= _applied;
            _applied = Vector3.zero;
            if (_amp < 0.005f || Time.timeScale == 0f) return;
            float t = Time.time * 38f;
            _applied = new Vector3(Mathf.PerlinNoise(t, 0.3f) - 0.5f, Mathf.PerlinNoise(0.7f, t) - 0.5f, 0f) * (_amp * 2f);
            transform.localPosition += _applied;
            _amp *= Mathf.Exp(-5f * Time.deltaTime);
        }
    }
}
