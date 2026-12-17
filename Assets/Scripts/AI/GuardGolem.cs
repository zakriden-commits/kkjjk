using System.Collections.Generic;
using UnityEngine;

namespace Echoes
{
    /// <summary>Patrolling stone guard: patrols waypoints, chases and hits the player.</summary>
    public class GuardGolem : MonoBehaviour
    {
        public static readonly List<GuardGolem> All = new List<GuardGolem>();

        public bool Dead { get; private set; }

        public float Health = 100f;

        CharacterController cc;
        ProceduralAnimator anim;
        Vector3[] waypoints = new Vector3[0];
        int wpIndex;
        float attackCd;
        float damageFlash;
        Renderer[] renderers;
        Color baseBodyColor;
        Material bodyMat;
        float deathT = -1f;

        public static GuardGolem Create(string name, Vector3 pos, Vector3[] waypoints)
        {
            var go = new GameObject(name);
            go.transform.position = pos;

            var cc = go.AddComponent<CharacterController>();
            cc.center = new Vector3(0f, 0.9f, 0f);
            cc.radius = 0.34f;
            cc.height = 1.75f;
            cc.slopeLimit = 55f;
            cc.stepOffset = 0.35f;

            CharacterRig.Build(go.transform, false);

            var guard = go.AddComponent<GuardGolem>();
            guard.waypoints = waypoints;
            guard.cc = cc;
            guard.anim = go.GetComponentInChildren<ProceduralAnimator>();
            guard.renderers = go.GetComponentsInChildren<Renderer>();
            var torso = go.transform.Find("Visual/Torso");
            if (torso != null)
            {
                var mr = torso.GetComponent<MeshRenderer>();
                if (mr != null)
                {
                    // give this guard its own instance so hit flashes don't affect others
                    guard.bodyMat = new Material(MaterialLibrary.Get("M_DarkStone"));
                    mr.sharedMaterial = guard.bodyMat;
                    guard.baseBodyColor = guard.bodyMat.GetColor("_BaseColor");
                }
            }
            return guard;
        }

        void OnEnable()  { All.Add(this); }
        void OnDisable() { All.Remove(this); }

        void Update()
        {
            var gm = GameManager.I;

            if (deathT >= 0f)
            {
                deathT += Time.deltaTime;
                transform.position += Vector3.down * 0.7f * Time.deltaTime;
                if (deathT > 1.4f) Destroy(gameObject);
                return;
            }

            if (damageFlash > 0f && bodyMat != null)
            {
                damageFlash -= Time.deltaTime * 6f;
                float k = Mathf.Clamp01(damageFlash);
                bodyMat.SetColor("_BaseColor",
                    Color.Lerp(baseBodyColor, Color.white, k));
            }

            if (gm == null || cc == null) return;
            if (gm.State != GameState.Playing || gm.Player == null) return;

            Vector3 playerPos = gm.Player.transform.position;
            Vector3 flat = playerPos - transform.position;
            flat.y = 0f;
            float dist = flat.magnitude;

            bool chase = dist < 12f && HasLineOfSight(playerPos);
            if (dist > 18f) chase = false;

            if (chase)
            {
                if (dist < 2.1f)
                {
                    // attack
                    FaceToward(flat, 14f);
                    if (anim != null) anim.SetLocomotion(0f, cc.isGrounded);

                    attackCd -= Time.deltaTime;
                    Vector3 toPlayer = playerPos - transform.position;
                    toPlayer.y = 0f;
                    if (attackCd <= 0f && toPlayer.sqrMagnitude < 6.5f &&
                        Vector3.Dot(transform.forward, toPlayer.normalized) > 0.2f)
                    {
                        attackCd = 1.25f;
                        if (anim != null) anim.TriggerAttack();
                        RuntimeAudio.Play("swing", 0.4f);
                        if (gm.Player != null && gm.Player.GetComponent<PlayerStats>() != null)
                            gm.Player.GetComponent<PlayerStats>().Damage(12f);
                    }
                }
                else
                {
                    MoveToward(playerPos, 4.4f);
                }
            }
            else
            {
                Patrol();
            }

            ApplyGravity();
        }

        void Patrol()
        {
            if (waypoints == null || waypoints.Length == 0)
            {
                if (anim != null) anim.SetLocomotion(0f, cc.isGrounded);
                return;
            }
            Vector3 wp = waypoints[wpIndex];
            Vector3 flat = wp - transform.position;
            flat.y = 0f;
            if (flat.magnitude < 0.8f)
            {
                wpIndex = (wpIndex + 1) % waypoints.Length;
                if (anim != null) anim.SetLocomotion(0f, cc.isGrounded);
                return;
            }
            MoveToward(wp, 1.7f);
        }

        void MoveToward(Vector3 target, float speed)
        {
            Vector3 dir = target - transform.position;
            dir.y = 0f;
            if (dir.sqrMagnitude < 0.0001f) return;
            dir.Normalize();

            FaceToward(dir, 9f);

            Vector3 motion = dir * speed;
            motion.y = velocityY;
            cc.Move(motion * Time.deltaTime);

            if (anim != null) anim.SetLocomotion(speed / 6.4f, cc.isGrounded);
        }

        float velocityY;

        void ApplyGravity()
        {
            if (cc == null || !cc.enabled) return;
            velocityY -= 22f * Time.deltaTime;
            if (cc.isGrounded && velocityY < 0f) velocityY = -2f;
        }

        void FaceToward(Vector3 flatDir, float turnSpeed)
        {
            if (flatDir.sqrMagnitude < 0.0001f) return;
            float targetYaw = Mathf.Atan2(flatDir.x, flatDir.z) * Mathf.Rad2Deg;
            float y = Mathf.SmoothDampAngle(transform.eulerAngles.y, targetYaw, ref faceVel, 1f / turnSpeed);
            transform.rotation = Quaternion.Euler(0f, y, 0f);
        }
        float faceVel;

        bool HasLineOfSight(Vector3 playerPos)
        {
            Vector3 from = transform.position + Vector3.up * 1.5f;
            Vector3 to = playerPos + Vector3.up * 1.3f;
            Vector3 dir = to - from;
            float dist = dir.magnitude;
            if (dist < 0.01f) return true;
            RaycastHit hit;
            if (Physics.Raycast(from, dir / dist, out hit, dist))
            {
                // blocked by something that is not the player (player layer is ignored by default raycast)
                return false;
            }
            return true;
        }

        public void TakeDamage(float amount)
        {
            if (Dead) return;
            Health -= amount;
            damageFlash = 1f;
            if (Health <= 0f)
            {
                Dead = true;
                RuntimeAudio.Play("hurt", 0.6f);
                if (cc != null) cc.enabled = false;
                var col = GetComponent<Collider>();
                if (col != null) col.enabled = false;
                deathT = 0f;
                if (anim != null) anim.SetLocomotion(0f, false);
            }
            else
            {
                RuntimeAudio.Play("hit", 0.5f);
            }
        }
    }
}
