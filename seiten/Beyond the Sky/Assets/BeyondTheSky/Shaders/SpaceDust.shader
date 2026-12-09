// Feiner Weltraumstaub um die Kamera. Die Teilchen liegen in einem Würfel, der sich
// um die Kamera "wickelt" – so gibt es unendlich viel Staub ohne Kosten.
// Zeigt Bewegung an, auch wenn kein Asteroid in der Nähe ist.
Shader "BeyondTheSky/SpaceDust"
{
    Properties
    {
        _Color ("Farbe", Color) = (0.55, 0.6, 0.7, 1)
        _Size ("Größe", Float) = 0.07
        _BoxSize ("Würfelgröße", Float) = 160
    }

    SubShader
    {
        Tags { "Queue" = "Transparent" "RenderType" = "Transparent" "RenderPipeline" = "UniversalPipeline" "IgnoreProjector" = "True" }
        Blend One One
        ZWrite Off
        Cull Off

        Pass
        {
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            float4 _Color;
            float _Size;
            float _BoxSize;
            float4 _DustOffset; // Floating-Origin-Versatz modulo Würfelgröße
            float _DustAlpha;   // wird bei hoher Geschwindigkeit ausgeblendet

            struct Attributes
            {
                float3 positionOS : POSITION; // Zufallswert in [0,1)
                float2 uv : TEXCOORD0;        // Ecke des Quads
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float2 uv : TEXCOORD0;
                float fade : TEXCOORD1;
            };

            Varyings vert(Attributes v)
            {
                Varyings o;
                float3 cam = GetCameraPositionWS();
                float3 rel = (frac(v.positionOS - (cam + _DustOffset.xyz) / _BoxSize) - 0.5) * _BoxSize;
                float3 world = cam + rel;
                float dist = length(rel);

                o.fade = saturate(1.0 - dist / (_BoxSize * 0.5)) * saturate((dist - 1.0) / 4.0) * _DustAlpha;

                float3 viewPos = TransformWorldToView(world);
                viewPos.xy += (v.uv * 2.0 - 1.0) * _Size * (1.0 + dist * 0.01);
                o.positionCS = TransformWViewToHClip(viewPos);
                o.uv = v.uv;
                return o;
            }

            float4 frag(Varyings i) : SV_Target
            {
                float r = length(i.uv * 2.0 - 1.0);
                float a = saturate(1.0 - r);
                a *= a;
                return float4(_Color.rgb * a * i.fade, 0.0);
            }
            ENDHLSL
        }
    }
    Fallback Off
}
