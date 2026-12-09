// Leuchtender Atmosphärenring um einen Planeten. Sitzt auf einer etwas größeren Kugel
// (Vorderseiten gerendert) und berechnet pro Pixel, wie nah der Sichtstrahl am Planeten vorbeigeht.
Shader "BeyondTheSky/PlanetAtmosphere"
{
    Properties
    {
        _AtmoColor ("Farbe", Color) = (0.95, 0.6, 0.45, 1)
        _AtmoStrength ("Stärke", Float) = 1
        _AtmoHeight ("Höhe (relativ)", Float) = 0.04
    }

    SubShader
    {
        Tags { "RenderType" = "Transparent" "Queue" = "Transparent-10" "RenderPipeline" = "UniversalPipeline" }
        Blend One One
        ZWrite Off
        Cull Back
        ZTest LEqual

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
                float4 _AtmoColor;
                float _AtmoStrength;
                float _AtmoHeight;
                float4 _PlanetCenter; // xyz Mittelpunkt (Welt), w Radius – pro Frame gesetzt
            CBUFFER_END

            struct Attributes { float4 positionOS : POSITION; };
            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 posWS : TEXCOORD0;
            };

            Varyings vert(Attributes v)
            {
                Varyings o;
                // Objekt ist auf Planetenradius skaliert; Hülle um die Atmosphärenhöhe aufblähen
                o.posWS = TransformObjectToWorld(normalize(v.positionOS.xyz) * (1.0 + _AtmoHeight));
                o.positionCS = TransformWorldToHClip(o.posWS);
                return o;
            }

            float4 frag(Varyings i) : SV_Target
            {
                // alles in Weltkoordinaten, auf Planetenradius normiert
                float R = max(_PlanetCenter.w, 1e-4);
                float3 cam = (GetCameraPositionWS() - _PlanetCenter.xyz) / R;
                float3 dir = normalize(i.posWS - GetCameraPositionWS());

                float b = dot(-cam, dir);
                float3 closest = cam + dir * max(b, 0.0);
                float hgt = length(closest);
                float top = 1.0 + _AtmoHeight;

                float k = 1.0 - saturate((hgt - 1.0) / _AtmoHeight);
                k = k * k * k;
                // Strahl trifft den Planeten: nur leichter Dunst über dem Rand
                if (hgt < 1.0) k = 0.35 * pow(saturate(hgt), 8.0);

                float3 L = GetMainLight().direction;
                float lit = saturate(dot(normalize(closest), L) + 0.3);
                float3 c = _AtmoColor.rgb * k * lit * _AtmoStrength;
                if (any(isnan(c))) c = 0;
                return float4(c, 0.0);
            }
            ENDHLSL
        }
    }
    Fallback Off
}
