// Planetenringe: prozedurale Ringbänder mit Lücken, beleuchtet von beiden Seiten
// und mit dem Schatten des Planeten darauf.
Shader "BeyondTheSky/PlanetRing"
{
    Properties
    {
        _RingColorA ("Ringfarbe hell", Color) = (0.9, 0.85, 0.75, 1)
        _RingColorB ("Ringfarbe dunkel", Color) = (0.5, 0.45, 0.4, 1)
        _RingSeed ("Seed", Float) = 0
        _Opacity ("Deckkraft", Float) = 0.85
    }

    SubShader
    {
        Tags { "RenderType" = "Transparent" "Queue" = "Transparent-5" "RenderPipeline" = "UniversalPipeline" }
        Blend SrcAlpha OneMinusSrcAlpha
        ZWrite Off
        Cull Off

        Pass
        {
            Name "Forward"
            Tags { "LightMode" = "UniversalForward" }

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            CBUFFER_START(UnityPerMaterial)
                float4 _RingColorA;
                float4 _RingColorB;
                float _RingSeed;
                float _Opacity;
                float4 _PlanetCenter; // xyz Mittelpunkt (Welt), w Radius – pro Frame gesetzt
            CBUFFER_END

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS : NORMAL;
                float2 uv : TEXCOORD0;
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 posWS : TEXCOORD0;
                float3 normalWS : TEXCOORD1;
                float2 uv : TEXCOORD2;
            };

            Varyings vert(Attributes v)
            {
                Varyings o;
                o.posWS = TransformObjectToWorld(v.positionOS.xyz);
                o.positionCS = TransformWorldToHClip(o.posWS);
                o.normalWS = TransformObjectToWorldNormal(v.normalOS);
                o.uv = v.uv;
                return o;
            }

            float Hash11(float x)
            {
                x = frac(x * 0.1031);
                x *= x + 33.33;
                x *= x + x;
                return frac(x);
            }

            float Noise1(float x)
            {
                float i = floor(x);
                float f = frac(x);
                f = f * f * (3.0 - 2.0 * f);
                return lerp(Hash11(i), Hash11(i + 1.0), f);
            }

            float4 frag(Varyings i) : SV_Target
            {
                float r = i.uv.x; // 0 innen … 1 außen
                float s = _RingSeed;

                float bands = Noise1(r * 30.0 + s) * 0.45 + Noise1(r * 120.0 + s * 2.0) * 0.35 + Noise1(r * 520.0 + s * 3.0) * 0.2;
                float gap1 = 1.0 - (1.0 - smoothstep(0.0, 0.012, abs(r - (0.55 + 0.1 * Hash11(s))))) * 0.95; // große Teilung
                float gap2 = 1.0 - (1.0 - smoothstep(0.0, 0.006, abs(r - (0.2 + 0.1 * Hash11(s + 7.0))))) * 0.8;
                float edge = smoothstep(0.0, 0.04, r) * smoothstep(1.0, 0.9, r);
                float density = 0.35 + 0.65 * smoothstep(0.15, 0.75, bands); // dichte Grundschicht + Bänder
                float alpha = saturate(density * gap1 * gap2 * edge * _Opacity);

                float3 col = lerp(_RingColorB.rgb, _RingColorA.rgb, Noise1(r * 55.0 + s * 5.0));

                // Licht: von beiden Seiten etwas sichtbar
                Light light = GetMainLight();
                float3 L = light.direction;
                float ndl = abs(dot(normalize(i.normalWS), L)) * 0.75 + 0.25;

                // Schatten des Planeten auf dem Ring
                float3 toC = _PlanetCenter.xyz - i.posWS;
                float b = dot(toC, L);
                float d2 = dot(toC, toC) - b * b;
                float R = _PlanetCenter.w;
                float shadow = (b > 0.0) ? smoothstep(R * R * 0.96, R * R * 1.04, d2) : 1.0;

                col *= light.color * ndl * (0.12 + 0.88 * shadow);
                return float4(col, alpha);
            }
            ENDHLSL
        }
    }
    Fallback Off
}
