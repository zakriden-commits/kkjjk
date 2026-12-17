using UnityEngine;
using UnityEngine.SceneManagement;

namespace Echoes
{
    public enum GameState { Playing, Paused, Reading, Won, Lost }

    /// <summary>Central game state: objectives, pause, win/lose, scene restart.</summary>
    public class GameManager : MonoBehaviour
    {
        public const int CrystalsNeeded = 5;

        public static GameManager I { get; private set; }

        public GameState State { get; private set; } = GameState.Playing;
        public int Crystals { get; private set; }
        public ThirdPersonController Player { get; private set; }
        public Hud Hud { get; private set; }

        public void Init(Hud hud, ThirdPersonController player)
        {
            I = this;
            Hud = hud;
            Player = player;
            Crystals = 0;
            State = GameState.Playing;
            hud.SetObjective(0, CrystalsNeeded);

            var stats = player != null ? player.GetComponent<PlayerStats>() : null;
            if (stats != null)
            {
                hud.SetHealth(1f);
                hud.SetStamina(1f);
            }

            hud.BindButtons(
                OnClickResume,
                OnClickRestart,
                OnClickQuit);
            ApplyCursor();
        }

        void Update()
        {
            if (I != this) return;

            switch (State)
            {
                case GameState.Playing:
                    if (Input.GetKeyDown(KeyCode.Escape))
                        SetState(GameState.Paused);
                    break;

                case GameState.Reading:
                    // E / Esc handled by the controller (CloseLore)
                    break;

                case GameState.Paused:
                    if (Input.GetKeyDown(KeyCode.Escape))
                        SetState(GameState.Playing);
                    break;

                case GameState.Won:
                case GameState.Lost:
                    if (Input.GetKeyDown(KeyCode.R))
                        Restart();
                    break;
            }
        }

        public void SetState(GameState next)
        {
            State = next;
            Time.timeScale = next == GameState.Paused ? 0f : 1f;
            if (Hud != null)
            {
                Hud.ShowPause(next == GameState.Paused);
                if (next != GameState.Reading) Hud.HideLore();
                if (next == GameState.Playing || next == GameState.Reading) Hud.HideEnd();
            }
            ApplyCursor();
        }

        void ApplyCursor()
        {
            bool locked = State == GameState.Playing;
            Cursor.lockState = locked ? CursorLockMode.Locked : CursorLockMode.None;
            Cursor.visible = !locked;
        }

        // ---- objectives ----

        public void OnCrystalCollected()
        {
            if (State != GameState.Playing) return;
            Crystals++;
            if (Hud != null)
            {
                Hud.SetObjective(Crystals, CrystalsNeeded);
                if (Crystals >= CrystalsNeeded)
                    Hud.Toast("Все кристаллы собраны — врата пробуждены!");
                else
                    Hud.Toast("Кристалл найден  (" + Crystals + "/" + CrystalsNeeded + ")");
            }
        }

        public void RequestPortal()
        {
            if (State != GameState.Playing) return;
            if (Crystals >= CrystalsNeeded)
            {
                RuntimeAudio.Play("portal", 1f);
                State = GameState.Won;
                Time.timeScale = 1f;
                if (Hud != null) Hud.ShowEnd(true, "Собрано кристаллов: " + Crystals + " / " + CrystalsNeeded);
                ApplyCursor();
            }
            else if (Hud != null)
            {
                int left = CrystalsNeeded - Crystals;
                Hud.Toast("Врата спят. Нужно ещё кристаллов: " + left);
                RuntimeAudio.Play("hurt", 0.35f);
            }
        }

        public void OnPlayerDied()
        {
            if (State == GameState.Lost) return;
            State = GameState.Lost;
            Time.timeScale = 1f;
            RuntimeAudio.Play("lose", 0.9f);
            if (Hud != null) Hud.ShowEnd(false, "Стражи одолели вас…  (R — заново)");
            ApplyCursor();
        }

        // ---- lore panel ----

        public void OpenLore(string title, string body)
        {
            if (Hud == null) return;
            State = GameState.Reading;
            Hud.ShowLore(title, body);
            ApplyCursor();
        }

        public void CloseLore()
        {
            if (State != GameState.Reading) return;
            SetState(GameState.Playing);
        }

        // ---- buttons ----

        void OnClickResume()
        {
            if (State == GameState.Paused) SetState(GameState.Playing);
        }

        void OnClickRestart() { Restart(); }

        void OnClickQuit() { Quit(); }

        public void Restart()
        {
            Time.timeScale = 1f;
            Crystal.Total = 0;
            GuardGolem.All.Clear();
            Interactable.All.Clear();
            SceneManager.LoadScene(SceneManager.GetActiveScene().buildIndex);
        }

        public void Quit()
        {
            Time.timeScale = 1f;
#if UNITY_EDITOR
            UnityEditor.EditorApplication.isPlaying = false;
#else
            Application.Quit();
#endif
        }

        void OnDestroy()
        {
            if (I == this) I = null;
        }
    }
}
