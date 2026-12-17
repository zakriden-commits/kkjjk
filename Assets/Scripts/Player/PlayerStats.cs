using UnityEngine;

namespace Echoes
{
    /// <summary>Player health and stamina.</summary>
    public class PlayerStats : MonoBehaviour
    {
        public float MaxHealth = 100f;
        public float Health = 100f;
        public float MaxStamina = 100f;
        public float Stamina = 100f;

        public bool Dead { get; private set; }

        float staminaDelay;

        void Awake()
        {
            Health = MaxHealth;
            Stamina = MaxStamina;
        }

        void Update()
        {
            var gm = GameManager.I;
            if (gm == null || gm.State != GameState.Playing) return;

            if (staminaDelay > 0f)
            {
                staminaDelay -= Time.deltaTime;
            }
            else if (Stamina < MaxStamina)
            {
                Stamina = Mathf.Min(MaxStamina, Stamina + 16f * Time.deltaTime);
                PushHud();
            }
        }

        public void DrainStamina(float amount)
        {
            Stamina = Mathf.Max(0f, Stamina - amount);
            staminaDelay = 0.7f;
            PushHud();
        }

        public bool TrySpendStamina(float amount)
        {
            if (Stamina < amount) return false;
            DrainStamina(amount);
            return true;
        }

        public void Damage(float amount)
        {
            if (Dead) return;
            var gm = GameManager.I;
            if (gm == null || gm.State != GameState.Playing) return;

            Health = Mathf.Max(0f, Health - amount);
            RuntimeAudio.Play("hurt", 0.7f);
            PushHud();
            if (gm.Hud != null) gm.Hud.FlashDamage();

            if (Health <= 0f)
            {
                Dead = true;
                gm.OnPlayerDied();
            }
        }

        public void Heal(float amount)
        {
            if (Dead) return;
            Health = Mathf.Min(MaxHealth, Health + amount);
            PushHud();
        }

        void PushHud()
        {
            var gm = GameManager.I;
            if (gm != null && gm.Hud != null)
            {
                gm.Hud.SetHealth(Health / MaxHealth);
                gm.Hud.SetStamina(Stamina / MaxStamina);
            }
        }
    }
}
