using UnityEngine;

namespace BeyondTheSky
{
    /// <summary>Kurzer Lichtblitz: wächst, verblasst, verschwindet (Mündungsfeuer, Treffer, Explosion).</summary>
    public class FxFlash : MonoBehaviour
    {
        public float life = 0.3f, startSize = 1f, endSize = 4f;
        public Color color = Color.white;
        private float _t;
        private Renderer _r;
        private Light _light;
        private float _lightIntensity;

        public static FxFlash Spawn(Vector3 pos, Color color, float startSize, float endSize, float life, Transform parent = null, float lightRange = 0f)
        {
            var assets = CombatAssets.Instance;
            if (assets == null) return null;
            GameObject go = assets.MakeGlow("Flash", color, Vector3.one * startSize);
            go.transform.position = pos;
            if (parent != null) go.transform.SetParent(parent, true);
            var f = go.AddComponent<FxFlash>();
            f.life = life; f.startSize = startSize; f.endSize = endSize; f.color = color;
            f._r = go.GetComponent<Renderer>();
            if (lightRange > 0f)
            {
                f._light = go.AddComponent<Light>();
                f._light.type = LightType.Point;
                f._light.range = lightRange;
                f._light.color = color.linear.maxColorComponent > 0f ? (color / color.maxColorComponent) : Color.white;
                f._light.intensity = f._lightIntensity = 6f;
                f._light.shadows = LightShadows.None;
            }
            return f;
        }

        private void Update()
        {
            _t += Time.deltaTime;
            float k = Mathf.Clamp01(_t / life);
            transform.localScale = Vector3.one * Mathf.Lerp(startSize, endSize, 1f - (1f - k) * (1f - k));
            float fade = (1f - k) * (1f - k);
            if (_r != null) CombatAssets.SetColor(_r, color * fade);
            if (_light != null) _light.intensity = _lightIntensity * fade;
            if (_t >= life) Destroy(gameObject);
        }
    }

    /// <summary>Gesteinsbrocken nach einer Asteroiden-Explosion: fliegt, dreht sich, schrumpft weg.</summary>
    public class Debris : MonoBehaviour
    {
        public Vector3 velocity;
        public Vector3 spin;
        public float life = 6f;
        private float _t;
        private Vector3 _scale;

        private void Start() => _scale = transform.localScale;

        private void Update()
        {
            float dt = Time.deltaTime;
            _t += dt;
            transform.position += velocity * dt;
            transform.Rotate(spin * dt, Space.Self);
            float k = Mathf.Clamp01((_t - life * 0.7f) / (life * 0.3f));
            transform.localScale = _scale * (1f - k);
            if (_t >= life) Destroy(gameObject);
        }
    }

    /// <summary>Railgun-Spur: gerade Linie, die schnell verblasst.</summary>
    public class FxBeam : MonoBehaviour
    {
        private LineRenderer _line;
        private float _t, _life;
        private Color _color;
        private float _width;

        public static void Spawn(Vector3 from, Vector3 to, Color color, float width, float life)
        {
            var assets = CombatAssets.Instance;
            if (assets == null || assets.beamMaterial == null) return;
            // Liegt an der Startposition, damit die Floating-Origin-Verschiebung sie mitnimmt
            var go = new GameObject("Beam");
            go.transform.position = from;
            var line = go.AddComponent<LineRenderer>();
            line.useWorldSpace = false;
            line.positionCount = 2;
            line.SetPosition(0, Vector3.zero);
            line.SetPosition(1, to - from);
            line.sharedMaterial = assets.beamMaterial;
            line.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            line.numCapVertices = 2;
            var b = go.AddComponent<FxBeam>();
            b._line = line; b._life = life; b._color = color; b._width = width;
            b.Apply(0f);
        }

        private void Apply(float k)
        {
            float fade = (1f - k) * (1f - k);
            _line.startColor = _line.endColor = _color * fade;
            _line.widthMultiplier = _width * (1f + k * 2f);
        }

        private void Update()
        {
            _t += Time.deltaTime;
            Apply(Mathf.Clamp01(_t / _life));
            if (_t >= _life) Destroy(gameObject);
        }
    }
}
