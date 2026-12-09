// Triebwerksflamme: additiver Kegel mit hellem Kern, weichem Rand und Flackern.
Shader "BeyondTheSky/EngineFlame"
{
    Properties
    {
        _Color ("Farbe", Color) = (0.4, 0.7, 1, 1)
    }

    SubShader
    {
        Tags { "RenderType" = "Transparent" "Queue" = "Transparent" "RenderPipeline" = "UniversalPipeline" }
        Blend One One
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

            CBUFFER_START(UnityPerMaterial)
                float4 _Color;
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
                float3 normalWS : TEXCOORD0;
                float3 viewWS : TEXCOORD1;
                float2 uv : TEXCOORD2;
            };

            Varyings vert(Attributes v)
            {
                Varyings o;
                float3 posWS = TransformObjectToWorld(v.positionOS.xyz);
                o.positionCS = TransformWorldToHClip(posWS);
                o.normalWS = TransformObjectToWorldNormal(v.normalOS);
                o.viewWS = GetWorldSpaceViewDir(posWS);
                o.uv = v.uv;
                return o;
            }

            float4 frag(Varyings i) : SV_Target
            {
                float t = i.uv.y;
                float facing = abs(dot(normalize(i.normalWS), normalize(i.viewWS)));
                float core = pow(facing, 2.5);
                float along = pow(saturate(1.0 - t), 1.6);
                float pulse = 0.85 + 0.15 * sin(_Time.y * 45.0 + t * 30.0 - i.uv.x * 6.2831);
                float3 hot = lerp(_Color.rgb, float3(1.0, 1.0, 1.0) * max(_Color.r, max(_Color.g, _Color.b)), saturate(1.0 - t * 3.0) * core);
                float3 col = hot * along * (0.25 + 0.75 * core) * pulse;
                return float4(col, 1.0);
            }
            ENDHLSL
        }
    }
    Fallback Off
}
