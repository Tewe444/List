// Prozedurale Weltraum-Skybox: wird pro Pixel berechnet, hat also keine feste Auflösung
// und bleibt auch beim Heranzoomen gestochen scharf.
// Enthält: Sterne (drei Schichten, Farbtemperatur), Milchstraße mit Staubbändern,
// farbige Nebel, Sonne mit Korona und die Erde mit Kontinenten, Wolken, Nachtlichtern und Atmosphäre.
// Alle Richtungen und Farben setzt SpaceEnvironment.cs aus dem Seed.
Shader "BeyondTheSky/SpaceSkybox"
{
    Properties
    {
        _StarBrightness ("Sternhelligkeit", Float) = 1
        _NebulaIntensity ("Nebel-Stärke", Float) = 0.35
        _MilkyWayIntensity ("Milchstraßen-Stärke", Float) = 0.7
        _NebulaColorA ("Nebelfarbe A", Color) = (0.1, 0.35, 0.6, 1)
        _NebulaColorB ("Nebelfarbe B", Color) = (0.55, 0.12, 0.4, 1)
        _SunDir ("Sonnenrichtung", Vector) = (0.5, 0.3, 0.8, 0)
        _SunColor ("Sonnenfarbe", Color) = (1, 0.95, 0.88, 1)
        _EarthDir ("Erdrichtung", Vector) = (-0.6, 0.1, 0.8, 0)
        _EarthRadius ("Erde Winkelradius (rad)", Float) = 0.05
        _MilkyNormal ("Milchstraßen-Ebene", Vector) = (0.2, 0.9, 0.3, 0)
        _GalacticCenter ("Galaktisches Zentrum", Vector) = (0.9, -0.2, 0.3, 0)
        _SeedOffset ("Seed-Versatz", Vector) = (0, 0, 0, 0)
        _SeedHash ("Seed-Hash", Integer) = 0
        [HideInInspector] _Dome ("Als Himmelskugel (Browser)", Float) = 0
        [HideInInspector] _ZTest ("ZTest", Float) = 4
    }

    SubShader
    {
        Tags { "Queue" = "Background" "RenderType" = "Background" "PreviewType" = "Skybox" "RenderPipeline" = "UniversalPipeline" }
        Cull Off
        ZWrite Off
        ZTest [_ZTest]

        Pass
        {
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.5 // 3.5 = auch im Browser (WebGL 2)

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            float _StarBrightness;
            float _NebulaIntensity;
            float _MilkyWayIntensity;
            float4 _NebulaColorA;
            float4 _NebulaColorB;
            float4 _SunDir;
            float4 _SunColor;
            float4 _EarthDir;
            float _EarthRadius;
            float4 _MilkyNormal;
            float4 _GalacticCenter;
            float4 _SeedOffset;
            int _SeedHash;
            float _Dome;
            float4x4 _EarthRotation;  // Welt → Erdoberfläche (dreht sich)
            float4x4 _CloudRotation;  // Welt → Wolkenschicht (dreht sich etwas schneller)

            struct Attributes { float4 positionOS : POSITION; };
            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 dir : TEXCOORD0;
            };

            Varyings vert(Attributes v)
            {
                Varyings o;
                o.positionCS = TransformObjectToHClip(v.positionOS.xyz);
                if (_Dome > 0.5)
                {
                    // Himmelskugel um die Kamera (Browser): Richtung aus der Weltlage, keine Tiefen-Tricks
                    o.dir = TransformObjectToWorld(v.positionOS.xyz) - _WorldSpaceCameraPos;
                    // mittlere Tiefe: nie von Nah-/Fernebene abgeschnitten (die Planeten-Kamera verstellt ihre Nahgrenze bis 500)
                    o.positionCS.z = o.positionCS.w * 0.5;
                    return o;
                }
                // Himmel immer ganz nach hinten legen, sonst verdeckt er bei riesigen
                // Sichtweiten (Planeten-Kamera) die Ränder weit entfernter Objekte
                #if UNITY_REVERSED_Z
                    o.positionCS.z = o.positionCS.w * 1e-7;
                #endif
                // OpenGL/Browser: nicht verschieben. Sonst liegt die Schnittkante bei w = 0 und
                // der Browser (ANGLE) wirft alle Würfelseiten weg, die hinter die Kamera reichen.
                o.dir = v.positionOS.xyz;
                return o;
            }

            // ---------- Zufall und Rauschen ----------

            uint Pcg(uint v)
            {
                uint s = v * 747796405u + 2891336453u;
                uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
                return (w >> 22u) ^ w;
            }

            uint HashKey(int3 p)
            {
                return Pcg(asuint(p.x) ^ Pcg(asuint(p.y) ^ Pcg(asuint(p.z) ^ (uint)_SeedHash)));
            }

            float3 Hash33u(int3 p)
            {
                uint a = HashKey(p);
                uint b = Pcg(a);
                uint c = Pcg(b);
                // nur 24 Bit nutzen: sicher positiv und exakt als float darstellbar
                return float3(float(a >> 8u), float(b >> 8u), float(c >> 8u)) * (1.0 / 16777216.0);
            }

            // schneller Float-Hash für Rauschen (ohne sin)
            float Hash13(float3 p3)
            {
                p3 = frac(p3 * 0.1031);
                p3 += dot(p3, p3.zyx + 31.32);
                return frac((p3.x + p3.y) * p3.z);
            }

            float ValueNoise(float3 x)
            {
                float3 i = floor(x);
                float3 f = frac(x);
                f = f * f * (3.0 - 2.0 * f);
                float a = Hash13(i);
                float b = Hash13(i + float3(1, 0, 0));
                float c = Hash13(i + float3(0, 1, 0));
                float d = Hash13(i + float3(1, 1, 0));
                float e = Hash13(i + float3(0, 0, 1));
                float g = Hash13(i + float3(1, 0, 1));
                float h = Hash13(i + float3(0, 1, 1));
                float k = Hash13(i + float3(1, 1, 1));
                return lerp(lerp(lerp(a, b, f.x), lerp(c, d, f.x), f.y),
                            lerp(lerp(e, g, f.x), lerp(h, k, f.x), f.y), f.z);
            }

            float Fbm(float3 p, int octaves)
            {
                float sum = 0.0, amp = 0.5, norm = 0.0;
                [loop] for (int i = 0; i < octaves; i++)
                {
                    sum += ValueNoise(p) * amp;
                    norm += amp;
                    amp *= 0.5;
                    p = p * 2.03 + float3(17.1, 31.7, 7.3);
                }
                return sum / norm;
            }

            // ---------- Sterne ----------
            // Richtung → Würfelseite mit winkeltreuer Verzerrung, damit Sterne überall gleich dicht sind.

            // Ohne int-Seitennummer in Verzweigungen: der Browser-Shaderübersetzer (ANGLE) ordnete sonst
            // alle Seiten der +X-Seite zu, Sterne gab es nur in einem Viereck.
            float FaceCoords(float3 d, out float2 w)
            {
                float3 a = abs(d);
                float face;
                float2 uv;
                if (a.x >= a.y && a.x >= a.z) { face = d.x > 0.0 ? 0.0 : 1.0; uv = d.yz / a.x; }
                else if (a.y >= a.z)          { face = d.y > 0.0 ? 2.0 : 3.0; uv = d.xz / a.y; }
                else                          { face = d.z > 0.0 ? 4.0 : 5.0; uv = d.xy / a.z; }
                w = atan(uv) * (4.0 / PI);
                return face;
            }

            // Richtung zu einem Punkt auf derselben Würfelseite wie d
            float3 FaceToDir(float3 d, float2 w)
            {
                float2 uv = tan(w * (PI / 4.0));
                float3 a = abs(d);
                float3 r;
                if (a.x >= a.y && a.x >= a.z) r = float3(d.x > 0.0 ? 1.0 : -1.0, uv.x, uv.y);
                else if (a.y >= a.z)          r = float3(uv.x, d.y > 0.0 ? 1.0 : -1.0, uv.y);
                else                          r = float3(uv.x, uv.y, d.z > 0.0 ? 1.0 : -1.0);
                return normalize(r);
            }

            float3 StarColor(float t)
            {
                float3 red    = float3(1.0, 0.62, 0.42);
                float3 yellow = float3(1.0, 0.9, 0.75);
                float3 white  = float3(0.95, 0.97, 1.0);
                float3 blue   = float3(0.65, 0.78, 1.0);
                if (t < 0.2) return lerp(red, yellow, t / 0.2);
                if (t < 0.6) return lerp(yellow, white, (t - 0.2) / 0.4);
                return lerp(white, blue, (t - 0.6) / 0.4);
            }

            float3 StarLayer(float3 d, float cells, float probability, float brightness, int layer, float pixelAngle)
            {
                float2 w;
                int face = (int)(FaceCoords(d, w) + 0.5);
                float2 g = (w * 0.5 + 0.5) * cells;
                float2 cell = floor(g);
                int3 key = int3((int)cell.x, (int)cell.y, face * 16 + layer);
                float3 h = Hash33u(key);
                if (h.z > probability) return 0;

                float2 starW = (cell + 0.2 + 0.6 * h.xy) / cells * 2.0 - 1.0;
                float3 sd = FaceToDir(d, starW);
                float dist = length(d - sd);

                float3 h2 = Hash33u(key + int3(7, 3, 101));
                float b = 0.015 + pow(h2.x, 24.0) * 30.0 + pow(h2.y, 6.0) * 0.35; // viele schwache, wenige sehr helle
                float size = max(pixelAngle * 0.55, 0.00018);
                float glow = exp(-dist * dist / (size * size));
                return StarColor(h2.z) * glow * b * brightness;
            }

            // ---------- Erde ----------

            float3 EarthSurface(float3 n, float3 viewToSurface, float3 sunDir)
            {
                float3 ln = mul((float3x3)_EarthRotation, n);
                float3 off = _SeedOffset.xyz * 0.01;

                float cont = Fbm(ln * 1.7 + off, 7);
                float detail = Fbm(ln * 9.0 + off + 3.1, 4);
                float h = cont + (detail - 0.5) * 0.12;
                const float sea = 0.5;
                float lat = abs(ln.y);
                bool land = h > sea;

                float3 col;
                if (!land)
                {
                    float depth = saturate((sea - h) * 7.0);
                    col = lerp(float3(0.04, 0.2, 0.36), float3(0.006, 0.035, 0.12), depth);
                }
                else
                {
                    float e = saturate((h - sea) * 5.0);
                    float dry = Fbm(ln * 3.0 + off + 5.7, 3);
                    float desertMask = smoothstep(0.45, 0.62, dry) * (1.0 - smoothstep(0.35, 0.6, lat));
                    col = lerp(float3(0.07, 0.17, 0.05), float3(0.52, 0.41, 0.25), desertMask);
                    col = lerp(col, float3(0.32, 0.27, 0.22), smoothstep(0.45, 1.0, e));
                }
                float ice = smoothstep(0.8, 0.88, lat + (detail - 0.5) * 0.15);
                col = lerp(col, float3(0.9, 0.93, 0.97), ice);

                float3 cn = mul((float3x3)_CloudRotation, n);
                float cl = Fbm(cn * 3.0 + off + 21.0, 6);
                cl = smoothstep(0.5, 0.7, cl + 0.06 * sin(cn.y * 11.0));

                float ndl = dot(n, sunDir);
                float light = saturate(ndl);
                float3 c = col * (light * 1.5 + 0.01);

                // Sonnenspiegelung auf dem Meer
                if (!land && ice < 0.5)
                {
                    float3 hv = normalize(sunDir - viewToSurface);
                    c += pow(saturate(dot(n, hv)), 90.0) * 1.5 * light * (1.0 - cl);
                }

                c = lerp(c, float3(1, 1, 1) * (light * 1.6 + 0.012), cl * 0.92);

                // Nachtlichter der Städte
                float night = 1.0 - smoothstep(-0.12, 0.05, ndl);
                if (land && ice < 0.3)
                {
                    float city = smoothstep(0.7, 0.92, ValueNoise(ln * 140.0 + off)) * smoothstep(0.45, 0.7, Fbm(ln * 14.0 + off, 2));
                    c += float3(1.0, 0.62, 0.3) * city * night * 1.2 * (1.0 - cl * 0.85);
                }

                // Atmosphäre am Rand
                float rim = pow(1.0 - saturate(dot(n, -viewToSurface)), 3.0);
                c += float3(0.3, 0.55, 1.0) * rim * saturate(ndl + 0.25) * 1.4;
                return c;
            }

            // ---------- Zusammensetzen ----------

            float4 frag(Varyings i) : SV_Target
            {
                float3 d = normalize(i.dir);
                float pixelAngle = length(fwidth(d)) * 0.7071;
                float3 sunDir = normalize(_SunDir.xyz);
                float3 off = _SeedOffset.xyz;

                // Milchstraße
                float3 mwN = normalize(_MilkyNormal.xyz);
                float planeDist = dot(d, mwN);
                float band = exp(-planeDist * planeDist / (0.17 * 0.17));
                float core = pow(saturate(dot(d, normalize(_GalacticCenter.xyz)) * 0.5 + 0.5), 5.0);
                float3 col = 0;

                if (band > 0.01)
                {
                    float glow = band * (0.35 + 1.6 * core) * (0.35 + Fbm(d * 6.0 + off, 4));
                    float lane = smoothstep(0.45, 0.7, Fbm(d * 10.0 + off + 50.0, 4)) * exp(-planeDist * planeDist / (0.06 * 0.06));
                    glow *= 1.0 - 0.85 * lane;
                    col += lerp(float3(0.75, 0.8, 0.95), float3(1.0, 0.85, 0.65), core) * glow * _MilkyWayIntensity * 0.12;
                }

                // Nebel
                float mask = smoothstep(0.52, 0.78, Fbm(d * 0.9 + off + 100.0, 3));
                if (mask > 0.001)
                {
                    float n = Fbm(d * 1.7 + off + 200.0, 5);
                    float detail = Fbm(d * 5.0 + off + 300.0, 3);
                    float3 nc = lerp(_NebulaColorA.rgb, _NebulaColorB.rgb, smoothstep(0.3, 0.7, detail));
                    col += nc * mask * n * n * _NebulaIntensity;
                }

                // Sterne: dichter in der Milchstraße
                float density = 1.0 + band * (2.0 + 3.0 * core);
                col += StarLayer(d, 90.0, 0.35, 1.0, 0, pixelAngle);
                col += StarLayer(d, 260.0, saturate(0.14 * density), 0.4, 1, pixelAngle);
                col += StarLayer(d, 700.0, saturate(0.05 * density), 0.2, 2, pixelAngle);
                col *= _StarBrightness;

                // Sonne
                float cosSun = dot(d, sunDir);
                float sunAngle = sqrt(max(0.0, 2.0 * (1.0 - cosSun)));
                const float sunRadius = 0.0047;
                col += _SunColor.rgb * (smoothstep(sunRadius * 1.15, sunRadius * 0.85, sunAngle) * 60.0
                                        + exp(-sunAngle * 70.0) * 2.0
                                        + exp(-sunAngle * 9.0) * 0.25);

                // Erde (Kugel in Richtung _EarthDir mit Winkelradius _EarthRadius)
                float3 e = normalize(_EarthDir.xyz);
                float R = sin(_EarthRadius);
                float b = dot(d, e);
                if (b > cos(_EarthRadius * 1.25))
                {
                    float disc = b * b - (1.0 - R * R);
                    if (disc > 0.0)
                    {
                        float t = b - sqrt(disc);
                        float3 n = (d * t - e) / R;
                        // weicher Rand gegen Treppen
                        float edge = saturate(disc / (2.0 * R * pixelAngle + 1e-6));
                        col = lerp(col, EarthSurface(n, d, sunDir), edge);
                    }
                    // Atmosphären-Leuchten außerhalb der Scheibe
                    float closest = sqrt(max(0.0, 1.0 - b * b));
                    float atmo = R * 0.07;
                    if (closest > R * 0.98 && closest < R + atmo)
                    {
                        float k = 1.0 - saturate((closest - R) / atmo);
                        float3 nn = normalize(d * b - e);
                        float lit = saturate(dot(nn, sunDir) + 0.3);
                        col += float3(0.3, 0.55, 1.0) * k * k * lit * 1.1;
                    }
                }

                return float4(col, 1.0);
            }
            ENDHLSL
        }
    }
    Fallback Off
}
