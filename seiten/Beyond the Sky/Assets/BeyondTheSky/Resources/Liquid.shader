// Meer, Lava und Eisfläche auf der Planetenoberfläche (eine Ebene auf Meereshöhe).
// _Mode: 0 Wasser, 1 Lava, 2 Eis. Nur float-Rechnung (WebGL/ANGLE verträgt keine int-Verzweigungen).
// Licht und Dunst kommen als globale Werte von PlanetLanding (_Surf...).
Shader "BeyondTheSky/Liquid"
{
    Properties
    {
        _Mode ("Art (0 Wasser, 1 Lava, 2 Eis)", Float) = 0
        _DeepColor ("Tiefe Farbe", Color) = (0.02, 0.1, 0.2, 1)
        _ShallowColor ("Helle Farbe", Color) = (0.1, 0.5, 0.55, 1)
        _GlowColor ("Glut", Color) = (1, 0.45, 0.08, 1)
    }
    SubShader
    {
        Tags { "RenderType" = "Transparent" "Queue" = "Transparent-10" "RenderPipeline" = "UniversalPipeline" }

        Pass
        {
            Tags { "LightMode" = "UniversalForward" }
            Blend SrcAlpha OneMinusSrcAlpha
            ZWrite Off
            Cull Off
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.5
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            CBUFFER_START(UnityPerMaterial)
                float _Mode;
                float4 _DeepColor;
                float4 _ShallowColor;
                float4 _GlowColor;
            CBUFFER_END
            float4 _SurfSunDir;
            float4 _SurfSunColor;
            float4 _SurfAmbient;
            float4 _SurfHaze;
            float4 _SurfHazeRange;

            struct Attributes { float4 positionOS : POSITION; };
            struct Varyings { float4 positionCS : SV_POSITION; float3 positionWS : TEXCOORD0; float3 local : TEXCOORD1; };

            Varyings vert(Attributes v)
            {
                Varyings o;
                o.positionWS = TransformObjectToWorld(v.positionOS.xyz);
                o.positionCS = TransformWorldToHClip(o.positionWS);
                o.local = v.positionOS.xyz;
                return o;
            }

            float Hash(float2 p)
            {
                p = frac(p * float2(123.34, 456.21));
                p += dot(p, p + 45.32);
                return frac(p.x * p.y);
            }

            float VNoise(float2 p)
            {
                float2 i = floor(p), f = frac(p);
                float2 u = f * f * (3.0 - 2.0 * f);
                return lerp(lerp(Hash(i), Hash(i + float2(1, 0)), u.x), lerp(Hash(i + float2(0, 1)), Hash(i + 1.0), u.x), u.y);
            }

            // Wellenhöhe: mehrere bewegte Rauschlagen (keine Streifen wie bei reinen Sinuswellen)
            float WaveH(float2 p, float t)
            {
                return VNoise(p * 0.07 + float2(t * 0.06, t * 0.035)) * 1.0
                     + VNoise(p * 0.21 + float2(-t * 0.09, t * 0.05)) * 0.45
                     + VNoise(p * 0.63 + float2(t * 0.14, -t * 0.12)) * 0.2
                     + VNoise(p * 1.9 + float2(-t * 0.3, -t * 0.22)) * 0.08;
            }

            half4 frag(Varyings i) : SV_Target
            {
                float t = _Time.y;
                float2 p = i.local.xz;
                float wWater = saturate(1.0 - abs(_Mode));
                float wLava = saturate(1.0 - abs(_Mode - 1.0));
                float wIce = saturate(1.0 - abs(_Mode - 2.0));

                float3 V = normalize(_WorldSpaceCameraPos - i.positionWS);
                float3 L = normalize(_SurfSunDir.xyz);
                float dist = distance(i.positionWS, _WorldSpaceCameraPos);
                float fade = saturate(dist / 900.0); // ferne Wellen glätten (kein Flimmern)

                // ---------- Wasser: Wellen aus mehreren Richtungen ----------
                float h0 = WaveH(p, t);
                float2 g = float2(WaveH(p + float2(0.4, 0), t) - h0, WaveH(p + float2(0, 0.4), t) - h0) / 0.4 * 0.9;
                g *= 1.0 - fade * 0.8;
                float3 n = normalize(float3(-g.x, 1.0, -g.y));
                float fres = 0.04 + 0.96 * pow(1.0 - saturate(dot(n, V)), 5.0);
                float3 sky = lerp(_SurfAmbient.rgb * 2.2, _SurfHaze.rgb, _SurfHaze.a);
                float3 body = lerp(_ShallowColor.rgb, _DeepColor.rgb, saturate(dist / 400.0 + 0.35));
                body *= _SurfSunColor.rgb * (0.35 + 0.65 * saturate(L.y)) + _SurfAmbient.rgb;
                float spec = pow(saturate(dot(reflect(-L, n), V)), 260.0) * 5.0 + pow(saturate(dot(reflect(-L, n), V)), 40.0) * 0.25;
                body *= 0.85 + 0.3 * h0 / 1.73; // Wellentäler etwas dunkler
                float3 water = lerp(body, sky, fres * 0.7) + _SurfSunColor.rgb * spec;
                float waterA = lerp(0.78, 1.0, saturate(fres + fade));

                // ---------- Lava: zähe Kruste mit glühenden Rissen ----------
                float a = sin(p.x * 0.05 + sin(p.y * 0.031 + t * 0.07) * 2.0) * sin(p.y * 0.047 + sin(p.x * 0.027 - t * 0.05) * 2.0);
                float b = sin(p.x * 0.23 + t * 0.25 + a * 3.0) * sin(p.y * 0.19 - t * 0.2 + a * 2.0);
                float c = sin(p.x * 0.9 + b * 2.0 + t * 0.6) * sin(p.y * 0.83 - a * 2.0 - t * 0.5);
                float field = abs(a * 0.45 + b * 0.3 + c * 0.1 + (VNoise(p * 0.03 + t * 0.01) - 0.5) * 0.5);
                float heat = 1.0 - smoothstep(0.03, 0.22, field);
                float pulse = 0.85 + 0.15 * sin(t * 1.7 + a * 6.0);
                float3 crust = float3(0.035, 0.028, 0.025) * (_SurfSunColor.rgb * saturate(L.y) + _SurfAmbient.rgb + 0.15);
                float3 hot = _GlowColor.rgb * (1.4 + 1.6 * heat) + float3(0.5, 0.4, 0.15) * heat * heat;
                float3 lava = lerp(crust, hot * pulse, saturate(heat + 0.08));

                // ---------- Eis: glatte, rissige Fläche ----------
                float crack = 1.0 - smoothstep(0.0, 0.04, abs(sin(p.x * 0.11 + sin(p.y * 0.07) * 3.0) * sin(p.y * 0.13 + sin(p.x * 0.05) * 2.5)));
                float3 iceBase = lerp(_ShallowColor.rgb, _DeepColor.rgb, crack * 0.6 + 0.25 * sin(p.x * 0.013) * sin(p.y * 0.017));
                float3 iceLit = iceBase * (_SurfSunColor.rgb * (0.4 + 0.6 * saturate(L.y)) + _SurfAmbient.rgb);
                float iceSpec = pow(saturate(dot(reflect(-L, float3(0, 1, 0)), V)), 60.0) * 0.8;
                float3 ice = lerp(iceLit, sky, fres * 0.35) + _SurfSunColor.rgb * iceSpec;

                float3 col = water * wWater + lava * wLava + ice * wIce;
                float alpha = waterA * wWater + wLava + wIce;

                // Dunst wie beim Gelände
                float hz = saturate((dist - _SurfHazeRange.x) / max(_SurfHazeRange.y - _SurfHazeRange.x, 1.0));
                hz = hz * hz * (3.0 - 2.0 * hz);
                col = lerp(col, _SurfHaze.rgb, hz * _SurfHaze.a * (1.0 - wLava * 0.5));
                return half4(col, alpha);
            }
            ENDHLSL
        }
    }
}
