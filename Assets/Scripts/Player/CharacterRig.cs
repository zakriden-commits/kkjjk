using UnityEngine;

namespace Echoes
{
    /// <summary>Builds the blocky-golem body out of primitives and wires up the animator.</summary>
    public static class CharacterRig
    {
        /// <summary>Builds the visual body under <paramref name="root"/>.
        /// Returns the animator component.</summary>
        public static ProceduralAnimator Build(Transform root, bool isPlayer)
        {
            var visual = new GameObject("Visual");
            visual.transform.SetParent(root, false);
            Transform vis = visual.transform; // GameObject for AddComponent, Transform for placement

            var body  = MaterialLibrary.Get(isPlayer ? "M_StoneBody" : "M_DarkStone");
            var cloth = MaterialLibrary.Get("M_Cloth");
            var eyes  = MaterialLibrary.Get(isPlayer ? "M_EyeCyan" : "M_EyeRed");

            // Legs (pivot at hip height)
            var legL = Limb(vis, "LegL", new Vector3(-0.17f, 0.78f, 0f), 0.105f, 0.78f, body);
            var legR = Limb(vis, "LegR", new Vector3( 0.17f, 0.78f, 0f), 0.105f, 0.78f, body);

            // Torso
            Primitives.Part(PrimitiveType.Cube, "Torso", vis,
                new Vector3(0f, 1.12f, 0f), Vector3.zero, new Vector3(0.62f, 0.72f, 0.36f),
                isPlayer ? cloth : body);

            // Belt / hip block
            Primitives.Part(PrimitiveType.Cube, "Hips", vis,
                new Vector3(0f, 0.80f, 0f), Vector3.zero, new Vector3(0.50f, 0.22f, 0.32f), body);

            // Head + eyes
            Primitives.Part(PrimitiveType.Cube, "Head", vis,
                new Vector3(0f, 1.66f, 0f), Vector3.zero, new Vector3(0.36f, 0.34f, 0.36f), body);
            Primitives.Part(PrimitiveType.Cube, "EyeL", vis,
                new Vector3(-0.09f, 1.68f, 0.19f), Vector3.zero, new Vector3(0.07f, 0.05f, 0.03f), eyes);
            Primitives.Part(PrimitiveType.Cube, "EyeR", vis,
                new Vector3(0.09f, 1.68f, 0.19f), Vector3.zero, new Vector3(0.07f, 0.05f, 0.03f), eyes);

            // Shoulders
            Primitives.Part(PrimitiveType.Sphere, "ShoulderL", vis,
                new Vector3(-0.40f, 1.42f, 0f), Vector3.zero, new Vector3(0.30f, 0.30f, 0.30f), body);
            Primitives.Part(PrimitiveType.Sphere, "ShoulderR", vis,
                new Vector3(0.40f, 1.42f, 0f), Vector3.zero, new Vector3(0.30f, 0.30f, 0.30f), body);

            // Arms (pivot at shoulder)
            var armL = Limb(vis, "ArmL", new Vector3(-0.42f, 1.42f, 0f), 0.08f, 0.70f, body);
            var armR = Limb(vis, "ArmR", new Vector3(0.42f, 1.42f, 0f), 0.08f, 0.70f, body);

            // Hands
            Primitives.Part(PrimitiveType.Sphere, "HandL", armL,
                new Vector3(0f, -0.72f, 0f), Vector3.zero, new Vector3(0.20f, 0.20f, 0.20f), body);
            Primitives.Part(PrimitiveType.Sphere, "HandR", armR,
                new Vector3(0f, -0.72f, 0f), Vector3.zero, new Vector3(0.20f, 0.20f, 0.20f), body);

            var anim = visual.AddComponent<ProceduralAnimator>();
            anim.Setup(visual.transform, legL, legR, armL, armR);
            return anim;
        }

        static Transform Limb(Transform parent, string name, Vector3 hipPos, float radius, float length, Material mat)
        {
            var pivot = new GameObject(name);
            pivot.transform.SetParent(parent, false);
            pivot.transform.localPosition = hipPos;
            Primitives.Part(PrimitiveType.Cylinder, name + "_Mesh", pivot.transform,
                new Vector3(0f, -length * 0.5f, 0f), Vector3.zero,
                new Vector3(radius * 2f, length * 0.5f, radius * 2f), mat);
            return pivot.transform;
        }
    }

    /// <summary>Simple procedural walk/idle/attack animation for the golem rig.</summary>
    public class ProceduralAnimator : MonoBehaviour
    {
        Transform visual;
        Transform legL, legR, armL, armR;

        float phase;
        float locomotion;      // 0..1
        float attackT;
        bool grounded = true;

        public void Setup(Transform visualRoot, Transform lL, Transform lR, Transform aL, Transform aR)
        {
            visual = visualRoot;
            legL = lL; legR = lR; armL = aL; armR = aR;
        }

        public void SetLocomotion(float speed01, bool isGrounded)
        {
            locomotion = Mathf.Lerp(locomotion, Mathf.Clamp01(speed01), Time.deltaTime * 10f);
            grounded = isGrounded;
        }

        public void TriggerAttack()
        {
            attackT = 0.42f;
        }

        void Update()
        {
            float dt = Time.deltaTime;
            if (attackT > 0f) attackT -= dt;

            float speedFactor = Mathf.Lerp(0.8f, 1.5f, locomotion);
            if (locomotion > 0.03f && grounded)
                phase += dt * 8.5f * speedFactor * locomotion;
            else
                phase = Mathf.Lerp(phase, 0f, dt * 6f);

            float swing = Mathf.Sin(phase) * Mathf.Lerp(3f, 42f, locomotion);
            if (legL != null) legL.localRotation = Quaternion.Euler(swing, 0f, 0f);
            if (legR != null) legR.localRotation = Quaternion.Euler(-swing, 0f, 0f);

            float armSwing = -Mathf.Sin(phase) * Mathf.Lerp(2f, 30f, locomotion);
            float armLRot = armSwing;
            float armRRot = -armSwing;

            if (attackT > 0f)
            {
                float k = 1f - Mathf.Clamp01(attackT / 0.42f);
                float punch = Mathf.Sin(k * Mathf.PI) * 115f;
                armRRot = -punch;
                armLRot = Mathf.Lerp(armLRot, 10f, 0.5f);
            }

            if (armL != null) armL.localRotation = Quaternion.Euler(armLRot, 0f, 0f);
            if (armR != null) armR.localRotation = Quaternion.Euler(armRRot, 0f, 0f);

            if (visual != null)
            {
                float bob = Mathf.Abs(Mathf.Sin(phase)) * Mathf.Lerp(0.005f, 0.035f, locomotion);
                var lp = visual.localPosition;
                lp.y = bob;
                visual.localPosition = lp;
            }
        }
    }
}
