using UnityEngine;
using UnityEngine.Rendering;

namespace Echoes
{
    /// <summary>Helpers for building world geometry out of engine primitives.</summary>
    public static class Primitives
    {
        /// <summary>Create a primitive part under a parent with local placement.</summary>
        public static GameObject Part(PrimitiveType type, string name, Transform parent,
            Vector3 localPos, Vector3 euler, Vector3 scale, Material mat, bool keepCollider = false)
        {
            var go = GameObject.CreatePrimitive(type);
            go.name = name;
            go.transform.SetParent(parent, false);
            go.transform.localPosition = localPos;
            go.transform.localRotation = Quaternion.Euler(euler);
            go.transform.localScale = scale;
            ApplyMaterial(go, mat);
            if (!keepCollider)
            {
                var col = go.GetComponent<Collider>();
                if (col != null) Object.Destroy(col);
            }
            return go;
        }

        /// <summary>Create a world-space box prop.</summary>
        public static GameObject Box(string name, Transform parent, Vector3 worldPos,
            Vector3 euler, Vector3 scale, Material mat, bool keepCollider = true)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Cube);
            go.name = name;
            if (parent != null) go.transform.SetParent(parent, false);
            go.transform.position = worldPos;
            go.transform.rotation = Quaternion.Euler(euler);
            go.transform.localScale = scale;
            ApplyMaterial(go, mat);
            if (!keepCollider)
            {
                var col = go.GetComponent<Collider>();
                if (col != null) Object.Destroy(col);
            }
            return go;
        }

        public static void ApplyMaterial(GameObject go, Material mat)
        {
            if (mat == null) return;
            var r = go.GetComponent<MeshRenderer>();
            if (r == null) r = go.AddComponent<MeshRenderer>();
            r.sharedMaterial = mat;
            r.shadowCastingMode = ShadowCastingMode.On;
            r.receiveShadows = true;
        }

        public static void MakeInvisibleWall(GameObject go)
        {
            var r = go.GetComponent<MeshRenderer>();
            if (r != null) r.enabled = false;
        }
    }
}
