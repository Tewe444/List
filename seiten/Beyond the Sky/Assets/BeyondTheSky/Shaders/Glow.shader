// Leuchtende Effekte (Geschosse, Blitze, Railgun-Spur): additiv, mit weichem Rand.
// _Soft = 1: Kugel/Ellipse, Rand blendet aus. _Soft = 0: flach (Linien), Farbe aus Vertexfarbe.
Shader "BeyondTheSky/Glow"
{
    Properties
    {
        _Color ("Farbe", Color) = (1, 1, 1, 1)
        _Soft ("Weicher Rand", Range(0, 1)) = 1
    }

    SubShader
    {
        Tags { "RenderType" = "Transparent" "Queue" = "Transparent" "RenderPipeline" = "UniversalPipeline" }
        Blend One One
        ZWrite Off
        Cull Back

        Pass
        {
            Name "Forward"
            Tags { "LightMode" = "UniversalForward" }

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            CBUFFER_START(UnityPerMaterial)
                float4 _Color;
                float _Soft;
            CBUFFER_END

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS : NORMAL;
                float4 color : COLOR;
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 normalWS : TEXCOORD0;
                float3 viewWS : TEXCOORD1;
                float4 color : COLOR;
            };

            Varyings vert(Attributes v)
            {
                Varyings o;
                float3 pos = TransformObjectToWorld(v.positionOS.xyz);
                o.positionCS = TransformWorldToHClip(pos);
                o.normalWS = TransformObjectToWorldNormal(v.normalOS);
                o.viewWS = GetWorldSpaceViewDir(pos);
                o.color = v.color;
                return o;
            }

            half4 frag(Varyings i) : SV_Target
            {
                float3 n = normalize(i.normalWS + 1e-5);
                float3 vdir = normalize(i.viewWS);
                float facing = saturate(abs(dot(n, vdir)));
                float soft = facing * facing * (0.35 + 0.65 * facing);
                float k = lerp(1.0, soft, _Soft);
                float4 vc = lerp(i.color, float4(1, 1, 1, 1), _Soft);
                return half4(_Color.rgb * vc.rgb * k, 1);
            }
            ENDHLSL
        }
    }
}
