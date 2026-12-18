using System;
using System.Collections.Generic;
using Echoes;
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;

namespace EchoesTools
{
    /// <summary>First-open project setup: linear colour space, HDRP asset,
    /// build scene list, shared material assets.</summary>
    [InitializeOnLoad]
    public static class ProjectSetup
    {
        const string kPipelinePath = "Assets/Settings/HDRenderPipelineAsset.asset";
        const string kScenePath = "Assets/Scenes/Main.unity";
        const string kTexturesFolder = "Assets/Resources/Textures";
        const string kMaterialsFolder = "Assets/Resources/Materials";

        static ProjectSetup()
        {
            EditorApplication.delayCall += Run;
        }

        [MenuItem("Echoes/Setup Project")]
        public static void RunManual()
        {
            SessionState.EraseBool("Echoes.SetupDone");
            Run();
        }

        static void Run()
        {
            if (SessionState.GetBool("Echoes.SetupDone", false)) return;

            try
            {
                if (PlayerSettings.colorSpace != ColorSpace.Linear)
                    PlayerSettings.colorSpace = ColorSpace.Linear;

                EnsurePipelineAsset();
                EnsureBuildScene();

                // HDRP may not be imported yet on the very first domain reload.
                if (Shader.Find("HDRP/Lit") == null)
                {
                    Debug.LogWarning("[Echoes] HDRP shaders are not ready yet — setup will retry after reload.");
                    return;
                }

                EnsureMaterials();
                AssetDatabase.SaveAssets();
                SessionState.SetBool("Echoes.SetupDone", true);
                Debug.Log("[Echoes] Project setup completed (HDRP asset, linear colour space, materials).");
            }
            catch (Exception e)
            {
                Debug.LogException(e);
            }
        }

        static void EnsurePipelineAsset()
        {
            if (GraphicsSettings.defaultRenderPipeline is HDRenderPipelineAsset)
                return;

            var existing = AssetDatabase.LoadAssetAtPath<HDRenderPipelineAsset>(kPipelinePath);
            if (existing == null)
            {
                if (!AssetDatabase.IsValidFolder("Assets/Settings"))
                    AssetDatabase.CreateFolder("Assets", "Settings");
                existing = ScriptableObject.CreateInstance<HDRenderPipelineAsset>();
                existing.name = "HDRenderPipelineAsset";
                AssetDatabase.CreateAsset(existing, kPipelinePath);
                Debug.Log("[Echoes] Created HDRP asset at " + kPipelinePath);
            }

            GraphicsSettings.defaultRenderPipeline = existing;
            EditorUtility.SetDirty(existing);
        }

        static void EnsureBuildScene()
        {
            var scenes = new List<EditorBuildSettingsScene>(EditorBuildSettings.scenes);
            for (int i = scenes.Count - 1; i >= 0; i--)
                if (scenes[i].path == kScenePath) scenes.RemoveAt(i);
            scenes.Insert(0, new EditorBuildSettingsScene(kScenePath, true));
            EditorBuildSettings.scenes = scenes.ToArray();
        }

        static void EnsureMaterials()
        {
            if (!AssetDatabase.IsValidFolder("Assets/Resources"))
                AssetDatabase.CreateFolder("Assets", "Resources");
            if (!AssetDatabase.IsValidFolder(kMaterialsFolder))
                AssetDatabase.CreateFolder("Assets/Resources", "Materials");

            var shader = Shader.Find("HDRP/Lit");
            int created = 0;

            foreach (var spec in MaterialLibrary.Specs)
            {
                string path = kMaterialsFolder + "/" + spec.name + ".mat";
                if (AssetDatabase.LoadAssetAtPath<Material>(path) != null) continue;

                Texture2D tex = null;
                if (!string.IsNullOrEmpty(spec.tex))
                {
                    tex = AssetDatabase.LoadAssetAtPath<Texture2D>(kTexturesFolder + "/" + spec.tex + ".jpg");
                    if (tex == null)
                        Debug.LogWarning("[Echoes] Texture not found: " + kTexturesFolder + "/" + spec.tex + ".jpg");
                }

                var mat = new Material(shader) { name = spec.name };
                MaterialLibrary.Apply(mat, spec, tex);
                AssetDatabase.CreateAsset(mat, path);
                created++;
            }

            if (created > 0)
                Debug.Log("[Echoes] Created " + created + " material assets in " + kMaterialsFolder);
        }
    }
}
