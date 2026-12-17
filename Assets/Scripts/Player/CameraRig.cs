using UnityEngine;

namespace Echoes
{
    /// <summary>Third-person orbit camera with wall/obstacle collision.</summary>
    public class CameraRig : MonoBehaviour
    {
        public float Yaw { get; private set; }
        public float Pitch { get; private set; } = 18f;
        public float Distance { get; private set; } = 5.2f;

        public Vector3 FlatForward
        {
            get { return Quaternion.Euler(0f, Yaw, 0f) * Vector3.forward; }
        }

        Transform target;
        Camera cam;
        Vector3 smoothPos;
        Vector3 smoothVel;
        bool initialized;
        bool firstFrame = true;

        public static CameraRig Create(Transform player)
        {
            var rigGo = new GameObject("CameraRig");
            var rig = rigGo.AddComponent<CameraRig>();
            rig.Init(player);

            var camGo = new GameObject("Main Camera");
            camGo.transform.SetParent(rigGo.transform, false);
            camGo.tag = "MainCamera";
            var cam = camGo.AddComponent<Camera>();
            cam.fieldOfView = 60f;
            cam.nearClipPlane = 0.3f;
            cam.farClipPlane = 900f;
            cam.allowHDR = true;
            cam.allowMSAA = false;
            camGo.AddComponent<AudioListener>();

            var hdCam = camGo.AddComponent<UnityEngine.Rendering.HighDefinition.HDAdditionalCameraData>();
            hdCam.antialiasing = UnityEngine.Rendering.HighDefinition.HDAdditionalCameraData.AntialiasingMode
                .SubpixelMorphologicalAntiAliasing;

            rig.cam = cam;
            return rig;
        }

        public void Init(Transform player)
        {
            target = player;
            // Face the island centre at start.
            var flat = (Vector3.zero - player.position);
            flat.y = 0f;
            if (flat.sqrMagnitude > 0.01f)
                Yaw = Quaternion.LookRotation(flat).eulerAngles.y;
            initialized = true;
        }

        void LateUpdate()
        {
            if (!initialized || target == null || cam == null) return;

            var gm = GameManager.I;
            if (gm != null && gm.State != GameState.Playing) return;

            // Look input.
            Yaw += Input.GetAxisRaw("Mouse X") * 2.4f;
            Pitch -= Input.GetAxisRaw("Mouse Y") * 2.4f;
            Pitch = Mathf.Clamp(Pitch, -38f, 62f);

            // Zoom.
            float scroll = Input.GetAxisRaw("Mouse ScrollWheel");
            if (Mathf.Abs(scroll) > 0.001f)
                Distance = Mathf.Clamp(Distance - scroll * 4f, 2.2f, 7.5f);

            Vector3 aim = target.position + Vector3.up * 1.5f;
            Quaternion look = Quaternion.Euler(Pitch, Yaw, 0f);
            Vector3 dir = look * Vector3.forward;           // where the camera looks
            Vector3 desired = aim - dir * Distance;         // camera sits behind the aim

            // Collision: pull the camera in front of blocking geometry.
            Vector3 castDir = desired - aim;
            float castDist = castDir.magnitude;
            if (castDist > 0.001f)
            {
                RaycastHit hit;
                if (Physics.SphereCast(aim, 0.22f, castDir / castDist, out hit, castDist))
                    desired = aim + castDir / castDist * Mathf.Max(0.4f, hit.distance - 0.08f);
            }

            if (firstFrame)
            {
                firstFrame = false;
                smoothPos = desired;
                smoothVel = Vector3.zero;
            }
            else
            {
                smoothPos = Vector3.SmoothDamp(smoothPos, desired, ref smoothVel, 0.06f);
            }
            cam.transform.position = smoothPos;

            Vector3 lookAt = aim + dir * 0.5f;
            if ((lookAt - cam.transform.position).sqrMagnitude > 0.0001f)
                cam.transform.rotation = Quaternion.LookRotation(lookAt - cam.transform.position, Vector3.up);
        }
    }
}
