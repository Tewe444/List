// Prozedurale Planetenoberfläche. Alles wird pro Pixel aus 3D-Rauschen berechnet:
// je näher man kommt, desto mehr Detailstufen werden zugeschaltet (bis ~14 Oktaven) –
// die Oberfläche hat also keine feste Texturauflösung.
// Typen: 0 Mars, 1 Mond, 2 Eis, 3 Fels, 4 Lava, 5 Gasriese, 6 Eisriese,
//        7 Ozeanwelt, 8 Dschungelwelt, 9 Giftwelt, 10 Wüstenwelt
Shader "BeyondTheSky/Planet"
{
    Properties
    {
        _ColorA ("Hauptfarbe", Color) = (0.74, 0.4, 0.22, 1)
        _ColorB ("Dunkle Farbe", Color) = (0.36, 0.19, 0.12, 1)
        _ColorC ("Akzent (Eis/Glut)", Color) = (0.95, 0.9, 0.86, 1)
        _PlanetType ("Typ", Float) = 0
        _NoiseOffset ("Rausch-Versatz", Vector) = (0, 0, 0, 0)
        _Relief ("Relief", Float) = 1
        _CraterAmount ("Krater", Float) = 1
        _AtmoColor ("Atmosphäre", Color) = (0.95, 0.6, 0.45, 1)
        _AtmoStrength ("Atmosphären-Stärke", Float) = 0
        _Feature1 ("Vulkan 1", Vector) = (0, 1, 0, 0)
        _Feature2 ("Vulkan 2", Vector) = (0, 1, 0, 0)
        _Feature3 ("Vulkan 3", Vector) = (0, 1, 0, 0)
        _CanyonNormal ("Schlucht-Ebene", Vector) = (0, 1, 0, 0)
        _CanyonDir ("Schlucht-Mitte", Vector) = (1, 0, 0, 0)
    }

    SubShader
    {
        Tags { "RenderType" = "Opaque" "Queue" = "Geometry" "RenderPipeline" = "UniversalPipeline" }

        Pass
        {
            Name "Forward"
            Tags { "LightMode" = "UniversalForward" }

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.5 // 3.5 = auch im Browser (WebGL 2)

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            CBUFFER_START(UnityPerMaterial)
                float4 _ColorA;
                float4 _ColorB;
                float4 _ColorC;
                float _PlanetType;
                float4 _NoiseOffset;
                float _Relief;
                float _CraterAmount;
                float4 _AtmoColor;
                float _AtmoStrength;
                float4 _Feature1;
                float4 _Feature2;
                float4 _Feature3;
                float4 _CanyonNormal;
                float4 _CanyonDir;
            CBUFFER_END

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS : NORMAL;
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 posOS : TEXCOORD0;
                float3 posWS : TEXCOORD1;
            };

            Varyings vert(Attributes v)
            {
                Varyings o;
                o.posWS = TransformObjectToWorld(v.positionOS.xyz);
                o.positionCS = TransformWorldToHClip(o.posWS);
                o.posOS = v.positionOS.xyz;
                return o;
            }

            // ---------- Rauschen ----------

            float Hash13(float3 p3)
            {
                p3 = frac(p3 * 0.1031);
                p3 += dot(p3, p3.zyx + 31.32);
                return frac((p3.x + p3.y) * p3.z);
            }

            float3 Hash33(float3 p3)
            {
                p3 = frac(p3 * float3(0.1031, 0.1030, 0.0973));
                p3 += dot(p3, p3.yxz + 33.33);
                return frac((p3.xxy + p3.yxx) * p3.zyx);
            }

            float ValueNoise(float3 x)
            {
                float3 i = floor(x);
                float3 f = frac(x);
                f = f * f * (3.0 - 2.0 * f);
                return lerp(lerp(lerp(Hash13(i), Hash13(i + float3(1, 0, 0)), f.x),
                                 lerp(Hash13(i + float3(0, 1, 0)), Hash13(i + float3(1, 1, 0)), f.x), f.y),
                            lerp(lerp(Hash13(i + float3(0, 0, 1)), Hash13(i + float3(1, 0, 1)), f.x),
                                 lerp(Hash13(i + float3(0, 1, 1)), Hash13(i + float3(1, 1, 1)), f.x), f.y), f.z);
            }

            // fbm mit gleitender Oktavenzahl (kein Flimmern beim Zuschalten)
            float Fbm(float3 p, float octaves)
            {
                float sum = 0.0, amp = 0.5, norm = 0.0;
                int n = (int)ceil(octaves);
                [loop] for (int i = 0; i < n; i++)
                {
                    float w = saturate(octaves - i);
                    sum += (ValueNoise(p) - 0.5) * amp * w;
                    norm += amp;
                    amp *= 0.5;
                    p = p * 2.02 + float3(13.1, 7.7, 29.3);
                }
                if (norm <= 0.0) return 0.5; // 0 Oktaven: sonst 0/0 = NaN (schwarze Pixel)
                return sum / (norm * 0.5) * 0.5 + 0.5; // ungefähr 0..1
            }

            float Ridged(float3 p, float octaves)
            {
                float sum = 0.0, amp = 0.5, norm = 0.0;
                int n = (int)ceil(octaves);
                [loop] for (int i = 0; i < n; i++)
                {
                    float w = saturate(octaves - i);
                    float r = 1.0 - abs(ValueNoise(p) * 2.0 - 1.0);
                    sum += r * r * amp * w;
                    norm += amp;
                    amp *= 0.5;
                    p = p * 2.03 + float3(3.3, 17.9, 5.1);
                }
                return norm > 0.0 ? sum / norm : 0.5;
            }

            // Ein Krater pro Zelle (oder keiner). Kugel bleibt in ihrer Zelle → nur eine Zelle prüfen.
            float CraterCell(float3 q, float density)
            {
                float3 cell = floor(q);
                float3 h = Hash33(cell + 0.5);
                if (h.x > density) return 0.0;
                float r = lerp(0.14, 0.3, h.y * h.y);
                float3 c = r + (1.0 - 2.0 * r) * Hash33(cell + 17.3);
                float d = length(q - cell - c) / r;
                if (d >= 1.0) return 0.0;
                float bowl = (d * d - 1.0) * 0.7;
                float rd = (d - 0.82) / 0.1;
                float rim = 0.35 * exp(-rd * rd); // kein pow() mit negativer Basis (ergäbe NaN)
                return (bowl + rim) * r;
            }

            float Craters(float3 p, float octaves, float startFreq, float density)
            {
                float sum = 0.0;
                float freq = startFreq;
                int n = (int)ceil(octaves);
                [loop] for (int i = 0; i < n; i++)
                {
                    float w = saturate(octaves - i);
                    sum += CraterCell(p * freq + i * 31.7, density) / freq * w;
                    freq *= 2.1;
                }
                return sum;
            }

            // ---------- Höhe je Planetentyp ----------

            float Height(float3 p, float oct)
            {
                float3 q = p + _NoiseOffset.xyz;
                int type = (int)round(_PlanetType);
                if (type == 5 || type == 6 || type == 9) return 0.0; // Gas- und Wolkenwelten: glatt
                float h = (Fbm(q * 1.6, oct) - 0.5) * 0.06;
                if (type == 7 || type == 8) // Meere flach, nur Land hat Relief
                {
                    float sea = type == 7 ? 0.012 : 0.0;
                    return max(h - sea, 0.0) * _Relief;
                }
                if (type == 10) // Wüste: Dünenfelder und Felsrücken
                {
                    float dunes = sin(dot(q, float3(37.0, 11.0, 23.0)) + Fbm(q * 6.0, min(oct, 6.0)) * 12.0) * 0.0015;
                    return (h * 0.6 + dunes + (Ridged(q * 3.0, oct * 0.8) - 0.5) * 0.012) * _Relief;
                }
                float craterOct = max(0.0, oct - 4.0);

                if (type == 0) // Mars
                {
                    float3 f1 = normalize(_Feature1.xyz), f2 = normalize(_Feature2.xyz), f3 = normalize(_Feature3.xyz);
                    h += _Feature1.w * 0.03 * exp(-pow(acos(saturate(dot(p, f1))) / 0.09, 2.0));
                    h += _Feature2.w * 0.03 * exp(-pow(acos(saturate(dot(p, f2))) / 0.07, 2.0));
                    h += _Feature3.w * 0.03 * exp(-pow(acos(saturate(dot(p, f3))) / 0.06, 2.0));
                    // große Schlucht entlang eines Großkreises, nur auf einer Seite
                    float plane = abs(dot(p, normalize(_CanyonNormal.xyz)));
                    float along = dot(p, normalize(_CanyonDir.xyz));
                    float width = 0.025 + 0.03 * Fbm(q * 7.0, 4);
                    float canyon = (1.0 - smoothstep(width * 0.3, width, plane)) * smoothstep(0.72, 0.85, along);
                    canyon *= 0.5 + 0.5 * Fbm(q * 12.0 + 3.0, 3); // zerklüftete Wände
                    h -= canyon * 0.02 * _CanyonNormal.w;
                    h += Craters(q, craterOct, 7.0, 0.55) * 0.06 * _CraterAmount;
                }
                else if (type == 1) // Mond
                {
                    h += Craters(q, craterOct + 1.0, 5.0, 0.75) * 0.08 * _CraterAmount;
                }
                else if (type == 2) // Eis
                {
                    h -= (1.0 - Ridged(q * 4.0, oct * 0.7)) * 0.004;
                    h += Craters(q, craterOct, 6.0, 0.3) * 0.04 * _CraterAmount;
                }
                else // Fels und Lava
                {
                    h += (Ridged(q * 2.5, oct) - 0.5) * 0.02;
                    h += Craters(q, craterOct, 6.0, 0.5) * 0.06 * _CraterAmount;
                    if (type == 4) h = max(h, -0.0072); // Lavaseen: glatte Oberfläche
                }
                return h * _Relief;
            }

            // ---------- Farbe ----------

            float3 Albedo(float3 p, float h, float oct, out float emission, out float water)
            {
                float3 q = p + _NoiseOffset.xyz;
                int type = (int)round(_PlanetType);
                float lat = abs(p.y);
                float region = Fbm(q * 2.3 + 40.0, min(oct, 6.0));
                float fine = Fbm(q * 40.0 + 7.0, max(0.0, oct - 5.0));
                emission = 0.0;
                water = 0.0;
                float3 col;

                if (type == 0) // Mars: Ocker mit dunklen Regionen, Polkappen
                {
                    col = lerp(_ColorA.rgb, _ColorB.rgb, smoothstep(0.48, 0.62, region));
                    col *= 0.85 + 0.3 * fine;
                    col = lerp(col, _ColorB.rgb * 0.8, saturate(-h * 40.0)); // tiefe Schlucht dunkler
                    float ice = smoothstep(0.86, 0.9, lat + (region - 0.5) * 0.12);
                    col = lerp(col, _ColorC.rgb, ice);
                }
                else if (type == 1) // Mond: Hochland hell, Maria dunkel
                {
                    float maria = smoothstep(0.55, 0.62, Fbm(q * 1.8 + 90.0, min(oct, 6.0)));
                    col = lerp(_ColorA.rgb, _ColorB.rgb, maria);
                    col *= 0.85 + 0.3 * fine;
                    col = lerp(col, _ColorC.rgb, saturate(h * 30.0) * 0.4); // Kraterränder heller
                }
                else if (type == 2) // Eis: weiß-blau, Risse
                {
                    float crack = 1.0 - smoothstep(0.0, 0.02, abs(Fbm(q * 5.0, min(oct, 8.0)) - 0.5));
                    col = lerp(_ColorA.rgb, _ColorC.rgb, region);
                    col = lerp(col, _ColorB.rgb, crack * 0.8);
                    col *= 0.9 + 0.15 * fine;
                    water = 0.3; // Eis glänzt etwas
                }
                else if (type == 3) // Fels
                {
                    col = lerp(_ColorA.rgb, _ColorB.rgb, smoothstep(0.4, 0.65, region));
                    col = lerp(col, _ColorC.rgb, smoothstep(0.55, 0.75, fine) * 0.4);
                }
                else if (type == 4) // Lava: dunkler Basalt, glühende Spalten
                {
                    // erstarrte Basaltkruste, Lavaflüsse in zwei Größen, Lavaseen in den Senken
                    float3 crust = lerp(_ColorB.rgb, _ColorA.rgb, smoothstep(0.3, 0.7, region));
                    crust *= 0.7 + 0.4 * fine;
                    float low = Fbm(q * 1.6, min(oct, 8.0));
                    float lake = smoothstep(0.385, 0.37, low);
                    float shore = smoothstep(0.41, 0.385, low) - lake; // verkohlter Rand um die Seen
                    float c1 = 1.0 - smoothstep(0.0, 0.018, abs(Fbm(q * 4.0, min(oct, 8.0)) - 0.5));
                    float c2 = (1.0 - smoothstep(0.0, 0.01, abs(Fbm(q * 13.0 + 5.0, min(oct, 9.0)) - 0.5))) * smoothstep(0.42, 0.6, region);
                    float floes = smoothstep(0.55, 0.68, Fbm(q * 28.0 + 11.0, min(oct, 9.0))); // Schollen auf den Seen
                    float flow = max(c1, c2 * 0.7);
                    float heat = max(flow, lake * (1.0 - floes * 0.85));
                    col = lerp(crust, crust * 0.25, saturate(max(flow, shore) * 1.5));
                    col = lerp(col, crust * 0.4, lake);
                    emission = heat * (0.75 + 0.6 * Fbm(q * 9.0 + 2.0, 4.0));
                }
                else if (type == 5 || type == 6) // Gas- und Eisriesen: Wolkenbänder mit Wirbeln
                {
                    float warp = Fbm(q * float3(2.5, 7.0, 2.5), min(oct, 7.0)) - 0.5;
                    float y = p.y + warp * (type == 5 ? 0.12 : 0.06);
                    float bands = sin(y * 21.0 + sin(y * 6.0) * 2.0) * 0.5 + 0.5;
                    float fineBands = sin(y * 63.0 + warp * 8.0) * 0.5 + 0.5;
                    float contrast = type == 5 ? 1.0 : 0.45;
                    col = lerp(_ColorA.rgb, _ColorB.rgb, bands * contrast);
                    col = lerp(col, _ColorC.rgb, fineBands * 0.22 * contrast);
                    // großer Sturm
                    float3 sd = normalize(_Feature1.xyz);
                    float sDist = length(p - sd);
                    float storm = exp(-pow(sDist / (0.09 * _Feature1.w + 0.03), 2.0));
                    float swirl = sin(sDist * 90.0 - atan2(dot(p - sd, float3(0, 1, 0)), dot(p - sd, float3(1, 0, 0))) * 3.0) * 0.5 + 0.5;
                    col = lerp(col, lerp(_ColorB.rgb * 1.3, _ColorC.rgb, swirl), storm * 0.85 * contrast);
                    col *= 0.92 + 0.12 * fine;
                }
                else if (type == 9) // Giftwelt: verwirbelte Schwefelwolken
                {
                    float3 w = q * 2.0 + float3(Fbm(q * 3.0, 4.0), Fbm(q * 3.0 + 9.0, 4.0), 0.0) * 1.5;
                    float c = Fbm(w, min(oct, 8.0));
                    col = lerp(_ColorB.rgb, _ColorA.rgb, smoothstep(0.35, 0.7, c));
                    col = lerp(col, _ColorC.rgb, smoothstep(0.68, 0.8, c) * 0.6);
                }
                else // 7 Ozean, 8 Dschungel, 10 Wüste
                {
                    if (type == 10)
                    {
                        col = lerp(_ColorA.rgb, _ColorB.rgb, smoothstep(0.45, 0.7, region));
                        col = lerp(col, _ColorC.rgb, smoothstep(0.72, 0.8, Fbm(q * 5.0 + 3.0, min(oct, 6.0))) * 0.7); // Salzseen
                        col *= 0.88 + 0.24 * fine;
                    }
                    else
                    {
                        // Höhe über/unter dem Meeresspiegel (wie in Height, ohne Abschneiden)
                        float raw = (Fbm(q * 1.6, min(oct, 8.0)) - 0.5) * 0.06 - (type == 7 ? 0.012 : 0.0);
                        float land = smoothstep(0.0, 0.0006, raw);
                        // Wasser: türkis an flachen Küsten, tiefblau draußen
                        float depth = saturate(-raw / 0.018);
                        float3 shallow = lerp(_ColorA.rgb, float3(0.12, 0.62, 0.66), 0.55) * 1.15;
                        float3 deep = _ColorB.rgb * 0.55;
                        float3 sea = lerp(shallow, deep, smoothstep(0.0, 0.6, depth));
                        sea *= 0.92 + 0.12 * region;
                        // Land: Strand, Tiefland, Hochland, Schnee auf Gipfeln
                        float a = saturate(raw / 0.016);
                        float3 low = type == 7 ? _ColorC.rgb : lerp(_ColorA.rgb, _ColorC.rgb, smoothstep(0.5, 0.75, fine));
                        float3 high = float3(0.42, 0.36, 0.28);
                        float3 ground = lerp(low, high, smoothstep(0.35, 0.7, a + (fine - 0.5) * 0.3));
                        ground = lerp(ground, float3(0.78, 0.72, 0.55), 1.0 - smoothstep(0.02, 0.08, a)); // Strand
                        ground = lerp(ground, float3(0.92, 0.94, 0.97), smoothstep(0.78, 0.9, a + lat * 0.35));
                        ground *= 0.85 + 0.3 * fine;
                        col = lerp(sea, ground, land);
                        water = 1.0 - land;
                        float ice = smoothstep(0.84, 0.9, lat + (region - 0.5) * 0.1);
                        col = lerp(col, float3(0.9, 0.93, 0.97), ice);
                        water *= 1.0 - ice;
                    }
                    // Wolkenschicht (nicht bei Wüsten)
                    if (type != 10)
                    {
                        // verwirbelte Wolken mit Bändern nach Breitengrad
                        float3 cw = q * 3.2 + 60.0 + float3(Fbm(q * 2.0 + 5.0, 4.0), Fbm(q * 2.0 + 15.0, 4.0), Fbm(q * 2.0 + 25.0, 4.0)) * 0.9;
                        float cl = Fbm(cw, min(oct, 7.0));
                        cl = smoothstep(0.52, 0.72, cl + 0.06 * sin(p.y * 13.0));
                        col = lerp(col, float3(0.95, 0.96, 0.98), cl * 0.9);
                        water *= 1.0 - cl;
                    }
                }
                return col;
            }

            float4 frag(Varyings i) : SV_Target
            {
                float3 p = normalize(i.posOS);
                float footprint = max(length(fwidth(i.posOS)), 1e-7);
                // Detailstufen nach Pixelgröße: höchste Frequenz ≈ 1 Pixel
                float oct = clamp(log2(1.0 / footprint) - 1.5, 3.0, 14.0);

                float h = Height(p, oct);
                float3 t = normalize(cross(p, abs(p.y) < 0.99 ? float3(0, 1, 0) : float3(1, 0, 0)));
                float3 b = cross(p, t);
                float e = clamp(footprint * 1.5, 2e-6, 0.002);
                float ht = Height(normalize(p + t * e), oct);
                float hb = Height(normalize(p + b * e), oct);
                float3 nOS = normalize(p - (t * (ht - h) + b * (hb - h)) / e);
                // am Rand (schräger Blick, große Pixel) Relief ausblenden – verhindert dunkle Ringe
                nOS = normalize(lerp(nOS, p, saturate(footprint * 40.0)));

                float3 nWS = normalize(TransformObjectToWorldNormal(nOS));
                float3 gWS = normalize(TransformObjectToWorldNormal(p));
                float3 V = normalize(GetCameraPositionWS() - i.posWS);

                Light light = GetMainLight();
                float3 L = light.direction;
                float geo = smoothstep(-0.06, 0.12, dot(gWS, L)); // Tag-Nacht-Grenze der Kugel
                float ndl = saturate(dot(nWS, L));

                float emission, water;
                float3 albedo = Albedo(p, h, oct, emission, water);

                float3 col = albedo * light.color * ndl * geo;
                col += albedo * 0.012; // schwaches Restlicht

                // Glut auf Lavaplaneten, auf der Nachtseite stärker sichtbar
                float3 glow = _ColorC.rgb + float3(0.6, 0.45, 0.15) * saturate(emission - 0.85) * 2.0; // heißer Kern heller
                col += glow * emission * (1.8 - geo * 0.8);

                // Sonnenspiegelung auf Wasser (und schwach auf Eis)
                float3 H = normalize(L + V);
                float nh = saturate(dot(gWS, H));
                float spec = pow(nh, 220.0) * 3.0 + pow(nh, 30.0) * 0.12;
                col += light.color * spec * water * geo;

                // dünner Dunst am Rand
                float rim = pow(1.0 - saturate(dot(gWS, V)), 4.0);
                col += _AtmoColor.rgb * rim * _AtmoStrength * saturate(dot(gWS, L) + 0.35) * 1.2;

                return float4(col, 1.0);
            }
            ENDHLSL
        }
    }
    Fallback Off
}
