using System.Collections.Generic;
using UnityEngine;

namespace Echoes
{
    /// <summary>Recipe for one game material (HDRP/Lit).</summary>
    public class MaterialSpec
    {
        public string name;
        public string tex;          // resource name under Resources/Textures (without extension)
        public Color tint = Color.white;
        public float smooth = 0.3f;
        public float metal = 0f;
        public float tiling = 1f;
        public Color emissive = Color.black;

        public MaterialSpec(string name, string tex = null, Color? tint = null,
            float smooth = 0.3f, float metal = 0f, float tiling = 1f, Color? emissive = null)
        {
            this.name = name;
            this.tex = tex;
            if (tint.HasValue) this.tint = tint.Value;
            this.smooth = smooth;
            this.metal = metal;
            this.tiling = tiling;
            if (emissive.HasValue) this.emissive = emissive.Value;
        }
    }

    /// <summary>All shared materials. Editor setup creates them as assets in
    /// Resources/Materials; at runtime we load them (with a Shader.Find fallback).</summary>
    public static class MaterialLibrary
    {
        static readonly Dictionary<string, Material> cache = new Dictionary<string, Material>();

        public static readonly MaterialSpec[] Specs =
        {
            new MaterialSpec("M_Grass",    "tex_grass",  new Color(0.78f, 0.88f, 0.70f), 0.10f),
            new MaterialSpec("M_Rock",     "tex_rock",   Color.white,                     0.22f),
            new MaterialSpec("M_Cobble",   "tex_cobble", Color.white,                     0.20f),
            new MaterialSpec("M_Wall",     "tex_wall",   Color.white,                     0.15f),
            new MaterialSpec("M_Wood",     "tex_wood",   new Color(0.92f, 0.86f, 0.80f), 0.28f),
            new MaterialSpec("M_Bark",     "tex_wood",   new Color(0.55f, 0.42f, 0.32f), 0.12f, 0f, 1.5f),
            new MaterialSpec("M_Foliage",  "tex_grass",  new Color(0.24f, 0.42f, 0.14f), 0.18f, 0f, 3f),
            new MaterialSpec("M_Water",    null,         new Color(0.02f, 0.07f, 0.11f), 0.95f, 0.35f),
            new MaterialSpec("M_StoneBody","tex_rock",   new Color(0.95f, 0.92f, 0.86f), 0.25f, 0f, 1.2f),
            new MaterialSpec("M_DarkStone","tex_rock",   new Color(0.46f, 0.43f, 0.41f), 0.20f, 0f, 1.2f),
            new MaterialSpec("M_Crystal",  null,         new Color(0.05f, 0.30f, 0.40f), 0.90f, 0.1f, 1f,
                             new Color(0.15f, 1.6f, 2.4f)),
            new MaterialSpec("M_EyeCyan",  null,         Color.black,                     0.90f, 0f, 1f,
                             new Color(0.10f, 1.8f, 2.6f)),
            new MaterialSpec("M_EyeRed",   null,         Color.black,                     0.90f, 0f, 1f,
                             new Color(2.4f, 0.25f, 0.15f)),
            new MaterialSpec("M_Portal",   null,         new Color(0.20f, 0.05f, 0.30f), 1.00f, 0f, 1f,
                             new Color(1.3f, 0.4f, 2.2f)),
            new MaterialSpec("M_LampGlow", null,         Color.black,                     0.90f, 0f, 1f,
                             new Color(2.6f, 1.5f, 0.6f)),
            new MaterialSpec("M_Shrine",   null,         new Color(0.05f, 0.25f, 0.18f), 0.90f, 0f, 1f,
                             new Color(0.25f, 2.0f, 1.1f)),
            new MaterialSpec("M_Dark",     null,         new Color(0.03f, 0.03f, 0.035f), 0.40f),
            new MaterialSpec("M_Cloth",    null,         new Color(0.20f, 0.38f, 0.60f), 0.35f),
            new MaterialSpec("M_Paper",    null,         new Color(0.92f, 0.89f, 0.80f), 0.30f),
        };

        public static Material Get(string name)
        {
            Material m;
            if (cache.TryGetValue(name, out m) && m != null) return m;

            MaterialSpec spec = null;
            for (int i = 0; i < Specs.Length; i++)
            {
                if (Specs[i].name == name) { spec = Specs[i]; break; }
            }
            if (spec == null)
            {
                Debug.LogError("[Echoes] Unknown material: " + name);
                return null;
            }

            m = Resources.Load<Material>("Materials/" + name);
            if (m == null) m = CreateRuntime(spec);
            cache[name] = m;
            return m;
        }

        public static Material CreateRuntime(MaterialSpec spec)
        {
            var shader = Shader.Find("HDRP/Lit");
            if (shader == null)
            {
                Debug.LogError("[Echoes] HDRP/Lit shader not found. Run menu Echoes -> Setup Project.");
                return new Material(Shader.Find("Standard"));
            }
            var m = new Material(shader) { name = spec.name };
            Apply(m, spec, LoadTexture(spec));
            return m;
        }

        public static Texture2D LoadTexture(MaterialSpec spec)
        {
            if (string.IsNullOrEmpty(spec.tex)) return null;
            return Resources.Load<Texture2D>("Textures/" + spec.tex);
        }

        public static void Apply(Material m, MaterialSpec spec, Texture2D tex)
        {
            if (tex != null)
            {
                m.SetTexture("_BaseColorMap", tex);
                m.SetTextureScale("_BaseColorMap", new Vector2(spec.tiling, spec.tiling));
            }
            m.SetColor("_BaseColor", spec.tint);
            m.SetFloat("_Smoothness", spec.smooth);
            m.SetFloat("_Metallic", spec.metal);
            if (spec.emissive.maxColorComponent > 0.001f)
                m.SetColor("_EmissiveColor", spec.emissive);
        }
    }
}
