using UnityEngine;

namespace Echoes
{
    /// <summary>Deterministic value-noise height field for the island.
    /// Used both to build the terrain mesh and to place objects / spawn the player.</summary>
    public static class TerrainGen
    {
        public const float HalfSize = 60f;   // island mesh spans [-60, 60] on X and Z
        public const float WaterLevel = -0.35f;

        static float Hash(int x, int z)
        {
            int h = x * 374761393 + z * 668265263;
            h = (h ^ (h >> 13)) * 1274126177;
            h = h ^ (h >> 16);
            return (h & 0x7fffffff) / (float)0x7fffffff;
        }

        static float ValNoise(float x, float z)
        {
            float xi = Mathf.Floor(x), zi = Mathf.Floor(z);
            float xf = x - xi, zf = z - zi;
            float u = xf * xf * (3f - 2f * xf);
            float v = zf * zf * (3f - 2f * zf);
            int x0 = (int)xi, z0 = (int)zi;
            float a = Hash(x0, z0);
            float b = Hash(x0 + 1, z0);
            float c = Hash(x0, z0 + 1);
            float d = Hash(x0 + 1, z0 + 1);
            return Mathf.Lerp(Mathf.Lerp(a, b, u), Mathf.Lerp(c, d, u), v);
        }

        static float Flatten(float h, float x, float z, float cx, float cz, float radius, float target)
        {
            float d = new Vector2(x - cx, z - cz).magnitude;
            if (d >= radius) return h;
            float k = 1f - Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(radius * 0.35f, radius, d));
            return Mathf.Lerp(h, target, k);
        }

        /// <summary>World height (Y) at (x, z).</summary>
        public static float Sample(float x, float z)
        {
            float baseH = ValNoise(x * 0.016f, z * 0.016f);
            float mid   = ValNoise(x * 0.048f + 13.7f, z * 0.048f + 7.3f);
            float det   = ValNoise(x * 0.115f + 31.1f, z * 0.115f + 5.9f);

            float h = (baseH - 0.42f) * 6.6f
                    + (mid - 0.5f) * 1.9f
                    + (det - 0.5f) * 0.5f;

            // island falloff: land in the middle, steep coast towards the rim
            float r = Mathf.Sqrt(x * x + z * z) / 58f;
            if (r > 0.55f)
            {
                float t = r - 0.55f;
                h -= t * t * 36f;
            }

            // flat pads
            h = Flatten(h, x, z, 0f, 30f, 8f, 1.9f);    // spawn clearing
            h = Flatten(h, x, z, 10f, 8f, 10f, 2.2f);   // house clearing
            h = Flatten(h, x, z, 0f, -34f, 8f, 1.4f);   // portal clearing

            return h;
        }

        /// <summary>Signed distance from point to a polyline in the XZ plane.</summary>
        public static float DistanceToPolyline(float x, float z, Vector2[] pts)
        {
            float best = float.MaxValue;
            for (int i = 0; i < pts.Length - 1; i++)
            {
                Vector2 a = pts[i], b = pts[i + 1];
                Vector2 p = new Vector2(x, z);
                Vector2 ab = b - a;
                float len2 = ab.sqrMagnitude;
                if (len2 < 1e-5f) continue;
                float t = Mathf.Clamp01(Vector2.Dot(p - a, ab) / len2);
                float d = (p - (a + ab * t)).magnitude;
                if (d < best) best = d;
            }
            return best;
        }
    }
}
