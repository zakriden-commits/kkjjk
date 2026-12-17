using UnityEngine;

namespace Echoes
{
    /// <summary>Scene entry point: builds the whole game at runtime.</summary>
    public class Bootstrap : MonoBehaviour
    {
        void Awake()
        {
            // After a scene reload the previous GameManager is gone; build again.
            if (GameManager.I != null)
            {
                Destroy(gameObject);
                return;
            }

            Build();
            Destroy(gameObject);
        }

        void Build()
        {
            EnvironmentRig.Create();
            WorldBuilder.Build();

            // --- player ---
            var playerGo = new GameObject("Player");
            float spawnY = TerrainGen.Sample(0f, 30f) + 0.15f;
            playerGo.transform.position = new Vector3(0f, spawnY, 30f);

            var cc = playerGo.AddComponent<CharacterController>();
            cc.center = new Vector3(0f, 0.9f, 0f);
            cc.radius = 0.34f;
            cc.height = 1.75f;
            cc.slopeLimit = 55f;
            cc.stepOffset = 0.35f;

            playerGo.AddComponent<PlayerStats>();
            CharacterRig.Build(playerGo.transform, true);
            var controller = playerGo.AddComponent<ThirdPersonController>();

            // The player must not block the camera collision or its own rays.
            SetLayerRecursively(playerGo, 2); // Ignore Raycast (built-in)

            // --- hud + game state ---
            var hud = Hud.Create();
            var gmGo = new GameObject("GameManager");
            var gm = gmGo.AddComponent<GameManager>();
            gm.Init(hud, controller);

            // --- camera ---
            var rig = CameraRig.Create(playerGo.transform);
            controller.Init(rig);
        }

        static void SetLayerRecursively(GameObject go, int layer)
        {
            go.layer = layer;
            foreach (Transform child in go.transform)
                SetLayerRecursively(child.gameObject, layer);
        }
    }
}
