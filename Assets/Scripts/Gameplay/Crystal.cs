using UnityEngine;

namespace Echoes
{
    /// <summary>Rotating, pulsing collectable crystal.</summary>
    public class Crystal : MonoBehaviour
    {
        public static int Total;

        Material mat;
        Color baseEmissive;
        float baseY;
        Renderer rend;
        bool collected;

        public static Crystal Create(Vector3 groundPos, float yOffset)
        {
            Total++;
            var go = new GameObject("Crystal_" + Total);
            float h = groundPos.y + yOffset;
            go.transform.position = new Vector3(groundPos.x, h, groundPos.z);

            // pedestal
            Primitives.Part(PrimitiveType.Cylinder, "Pedestal", go.transform,
                new Vector3(0f, -yOffset + 0.25f, 0f), Vector3.zero,
                new Vector3(1.1f, 0.25f, 1.1f), MaterialLibrary.Get("M_Rock"), true);

            var crystalGo = Primitives.Part(PrimitiveType.Sphere, "Shard", go.transform,
                new Vector3(0f, 0.9f, 0f), Vector3.zero,
                new Vector3(0.5f, 1.0f, 0.5f), null);

            var crystal = go.AddComponent<Crystal>();
            crystal.rend = crystalGo.GetComponent<MeshRenderer>();
            crystal.mat = new Material(MaterialLibrary.Get("M_Crystal"));
            crystal.rend.sharedMaterial = crystal.mat;
            crystal.baseEmissive = crystal.mat.GetColor("_EmissiveColor");
            crystal.baseY = go.transform.position.y;
            return crystal;
        }

        void Update()
        {
            if (collected) return;

            var gm = GameManager.I;
            if (gm == null || gm.Player == null || gm.State != GameState.Playing) return;

            // spin + bob
            transform.Rotate(0f, 55f * Time.deltaTime, 0f, Space.World);
            var p = transform.position;
            p.y = baseY + Mathf.Sin(Time.time * 1.8f + baseY) * 0.14f;
            transform.position = p;

            // pulse glow
            if (mat != null)
            {
                float pulse = 0.75f + 0.45f * Mathf.Sin(Time.time * 3.1f + baseY * 2f);
                mat.SetColor("_EmissiveColor", baseEmissive * pulse);
            }

            // pickup
            float d = Vector3.Distance(
                new Vector3(transform.position.x, gm.Player.transform.position.y + 0.8f, transform.position.z),
                gm.Player.transform.position);
            if (d < 1.6f)
            {
                collected = true;
                RuntimeAudio.Play("pickup", 0.8f);
                gm.OnCrystalCollected();
                Destroy(gameObject);
            }
        }
    }
}
