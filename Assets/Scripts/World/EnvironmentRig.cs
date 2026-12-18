using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;
using Fog = UnityEngine.Rendering.HighDefinition.Fog; // avoids clash with UnityEngine.Fog

namespace Echoes
{
    /// <summary>Sun light + global HDRP volume (physical sky, fog, post-processing).</summary>
    public static class EnvironmentRig
    {
        public static void Create()
        {
            CreateSun();
            CreateVolume();
        }

        static void CreateSun()
        {
            var go = new GameObject("Sun (Directional)");
            go.transform.rotation = Quaternion.Euler(48f, -132f, 0f);

            var light = go.AddComponent<Light>();
            light.type = LightType.Directional;
            light.intensity = 100000f;                     // physical sun, lux (HDRP default)
            light.color = new Color(1f, 0.956f, 0.90f);
            light.shadows = LightShadows.Soft;
            light.shadowStrength = 1f;
            light.shadowBias = 0.05f;
            light.shadowNormalBias = 0.4f;

            go.AddComponent<HDAdditionalLightData>();
        }

        static void CreateVolume()
        {
            var go = new GameObject("Environment Volume");
            var volume = go.AddComponent<Volume>();
            volume.isGlobal = true;
            volume.priority = 0f;

            var profile = ScriptableObject.CreateInstance<VolumeProfile>();
            profile.name = "Runtime Environment Profile";
            volume.sharedProfile = profile;

            // Sky: physically based atmosphere, ambient lighting follows the sky.
            var visualEnv = profile.Add<VisualEnvironment>(true);
            visualEnv.skyType.Override(SkySettings.GetUniqueID<PhysicallyBasedSky>());
            visualEnv.skyAmbientMode.Override(SkyAmbientMode.Dynamic);
            profile.Add<PhysicallyBasedSky>(true);

            // Atmospheric fog + volumetric scattering.
            var fog = profile.Add<Fog>(true);
            fog.enabled.Override(true);
            fog.enableVolumetricFog.Override(true);
            fog.meanFreePath.Override(700f);
            fog.anisotropy.Override(0.3f);
            fog.maximumHeight.Override(80f);

            // Post-processing.
            var bloom = profile.Add<Bloom>(true);
            bloom.threshold.Override(1.05f);
            bloom.intensity.Override(0.45f);
            bloom.scatter.Override(0.72f);

            var tonemap = profile.Add<Tonemapping>(true);
            tonemap.mode.Override(TonemappingMode.ACES);

            var color = profile.Add<ColorAdjustments>(true);
            color.contrast.Override(7f);
            color.saturation.Override(4f);

            var vignette = profile.Add<Vignette>(true);
            vignette.intensity.Override(0.22f);
            vignette.smoothness.Override(0.35f);

            var ao = profile.Add<ScreenSpaceAmbientOcclusion>(true);
            ao.intensity.Override(1.1f);
            ao.radius.Override(1.6f);
        }
    }
}
