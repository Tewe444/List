// Planetenoberfläche: Farbe aus den Eckpunkten, einfaches Sonnenlicht, Dunst in der Ferne.
// Bewusst schlicht (keine int-Rechnung, keine Schleifen): läuft so auch im Browser (WebGL 2).
// Liegt in Resources, damit Shader.Find ihn im fertigen Spiel findet.
Shader "BeyondTheSky/Terrain"
{
    Properties
    {
        _HazeColor ("Dunst (Alpha = Stärke)", Color) = (0.6, 0.7, 0.8, 1)
        _HazeStart ("Dunst ab (m)", Float) = 1500
        _HazeEnd ("Dunst voll (m)", Float) = 11000
        _Ambient ("Umgebungslicht", Color) = (0.2, 0.2, 0.25, 1)
        _SunDir ("Richtung zur Sonne", Vector) = (0.4, 0.8, 0.3, 0)
        _SunColor ("Sonnenlicht", Color) = (1, 0.96, 0.9, 1)
    }
    SubShader
    {
        Tags { "RenderType" = "Opaque" "Queue" = "Geometry" "RenderPipeline" = "UniversalPipeline" }

        Pass
        {
            Tags { "LightMode" = "UniversalForward" }
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.5
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            CBUFFER_START(UnityPerMaterial)
                float4 _HazeColor;
                float _HazeStart;
                float _HazeEnd;
                float4 _Ambient;
                float4 _SunDir;
                float4 _SunColor;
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
                float3 positionWS : TEXCOORD1;
                float4 color : COLOR;
            };

            Varyings vert(Attributes v)
            {
                Varyings o;
                float3 w = TransformObjectToWorld(v.positionOS.xyz);
                o.positionWS = w;
                o.positionCS = TransformWorldToHClip(w);
                o.normalWS = TransformObjectToWorldNormal(v.normalOS);
                o.color = v.color;
                return o;
            }

            half4 frag(Varyings i) : SV_Target
            {
                float3 n = normalize(i.normalWS);
                float3 l = normalize(_SunDir.xyz);
                float diffuse = saturate(dot(n, l));
                float3 light = _SunColor.rgb * diffuse + _Ambient.rgb * (0.65 + 0.35 * n.y);
                float3 col = i.color.rgb * light;
                float d = distance(i.positionWS, _WorldSpaceCameraPos);
                float h = saturate((d - _HazeStart) / max(_HazeEnd - _HazeStart, 1.0));
                h = h * h * (3.0 - 2.0 * h);
                col = lerp(col, _HazeColor.rgb, h * _HazeColor.a);
                return half4(col, 1.0);
            }
            ENDHLSL
        }
    }
}
