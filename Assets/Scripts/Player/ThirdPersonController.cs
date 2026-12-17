using UnityEngine;

namespace Echoes
{
    /// <summary>Camera-relative third-person movement, sprint/jump, melee, interaction.</summary>
    [RequireComponent(typeof(CharacterController))]
    public class ThirdPersonController : MonoBehaviour
    {
        public CameraRig Rig { get; private set; }

        CharacterController cc;
        PlayerStats stats;
        ProceduralAnimator anim;
        Transform visual;

        Vector3 velocity;
        float attackCd;
        float stepTimer;
        float yawVisual;
        bool yawInit;

        public void Init(CameraRig rig)
        {
            Rig = rig;
            cc = GetComponent<CharacterController>();
            stats = GetComponent<PlayerStats>();
            anim = GetComponentInChildren<ProceduralAnimator>();
            var v = transform.Find("Visual");
            if (v != null) visual = v;
        }

        void Update()
        {
            var gm = GameManager.I;
            if (gm == null || Rig == null || cc == null) return;

            if (gm.State == GameState.Reading)
            {
                if (Input.GetKeyDown(KeyCode.E) || Input.GetKeyDown(KeyCode.Escape))
                    gm.CloseLore();
                return;
            }
            if (gm.State != GameState.Playing) return;

            float dt = Time.deltaTime;

            // --- movement input ---
            float h = Input.GetAxisRaw("Horizontal");
            float v = Input.GetAxisRaw("Vertical");
            Vector3 planar = Quaternion.Euler(0f, Rig.Yaw, 0f) * new Vector3(h, 0f, v);
            if (planar.sqrMagnitude > 1f) planar.Normalize();

            bool moving = planar.sqrMagnitude > 0.01f;
            bool wantSprint = Input.GetKey(KeyCode.LeftShift) || Input.GetKey(KeyCode.RightShift);
            bool sprint = wantSprint && moving && stats != null && stats.Stamina > 1f;
            float speed = sprint ? 6.4f : 4.3f;
            if (sprint && stats != null) stats.DrainStamina(15f * dt);

            // gravity + jump
            velocity.y -= 22f * dt;
            if (cc.isGrounded && velocity.y < 0f) velocity.y = -2f;
            if (cc.isGrounded && Input.GetKeyDown(KeyCode.Space))
            {
                if (stats == null || stats.TrySpendStamina(18f))
                    velocity.y = 8.6f;
            }

            Vector3 motion = planar * speed;
            motion.y = velocity.y;
            cc.Move(motion * dt);

            // --- facing (only the visual rotates; the capsule stays axis-aligned) ---
            Vector3 faceDir = moving ? planar.normalized : Rig.FlatForward;
            float targetYaw = Mathf.Atan2(faceDir.x, faceDir.z) * Mathf.Rad2Deg;
            if (!yawInit) { yawVisual = targetYaw; yawInit = true; }
            yawVisual = Mathf.SmoothDampAngle(yawVisual, targetYaw, ref unusedYawVel, 0.10f);
            if (visual != null)
                visual.localRotation = Quaternion.Euler(0f, yawVisual, 0f);

            // --- animator + footsteps ---
            float planarSpeed = new Vector3(motion.x, 0f, motion.z).magnitude;
            if (anim != null) anim.SetLocomotion(planarSpeed / 6.4f, cc.isGrounded);

            if (cc.isGrounded && planarSpeed > 0.6f)
            {
                stepTimer -= dt;
                if (stepTimer <= 0f)
                {
                    stepTimer = sprint ? 0.30f : 0.42f;
                    RuntimeAudio.Play("step", 0.30f);
                }
            }
            else stepTimer = 0.15f;

            // --- melee attack ---
            attackCd -= dt;
            if (attackCd <= 0f && Input.GetMouseButtonDown(0))
            {
                attackCd = 0.55f;
                if (anim != null) anim.TriggerAttack();
                RuntimeAudio.Play("swing", 0.5f);
                TryHit();
            }

            UpdateInteraction();
        }

        float unusedYawVel;

        void TryHit()
        {
            Vector3 centre = transform.position + Vector3.up * 1.05f + Rig.FlatForward * 0.95f;
            var hits = Physics.OverlapSphere(centre, 1.05f);
            foreach (var hit in hits)
            {
                var guard = hit.GetComponentInParent<GuardGolem>();
                if (guard != null && !guard.Dead)
                {
                    guard.TakeDamage(34f);
                    RuntimeAudio.Play("hit", 0.55f);
                    break;
                }
            }
        }

        void UpdateInteraction()
        {
            var gm = GameManager.I;
            if (gm == null || gm.Hud == null) return;

            Interactable best = null;
            float bestDist = 3.0f;
            Vector3 toTarget;

            for (int i = 0; i < Interactable.All.Count; i++)
            {
                var it = Interactable.All[i];
                if (it == null) continue;
                toTarget = it.transform.position - transform.position;
                float d = toTarget.magnitude;
                if (d > bestDist) continue;
                Vector3 flat = toTarget; flat.y = 0f;
                if (flat.sqrMagnitude < 0.0001f) continue;
                if (Vector3.Dot(Rig.FlatForward, flat.normalized) < 0.35f) continue;
                best = it;
                bestDist = d;
            }

            if (best == null)
            {
                gm.Hud.SetPrompt(null);
                return;
            }

            gm.Hud.SetPrompt("[E]  " + best.Prompt);
            if (Input.GetKeyDown(KeyCode.E))
                best.Interact();
        }
    }
}
