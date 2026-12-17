using System.Collections.Generic;
using UnityEngine;

namespace Echoes
{
    /// <summary>Base class for objects the player can activate with E.</summary>
    public abstract class Interactable : MonoBehaviour
    {
        public static readonly List<Interactable> All = new List<Interactable>();

        public abstract string Prompt { get; }
        public abstract void Interact();

        protected virtual void OnEnable()  { All.Add(this); }
        protected virtual void OnDisable() { All.Remove(this); }
    }

    /// <summary>A lore note lying on the table.</summary>
    public class NoteInteractable : Interactable
    {
        public string Title = "Оброненная записка";
        [TextArea(4, 10)]
        public string Body =
            "…стражи просыпаются, когда чужие тропят остров.\n" +
            "Пять кристаллов держат врата в спящем храме. " +
            "Собери их — и путь домой откроется.\n" +
            "Берегись каменных стражей: они не устают, но их удар тяжёл.";

        public override string Prompt { get { return "Прочитать записку"; } }

        public override void Interact()
        {
            var gm = GameManager.I;
            if (gm != null) gm.OpenLore(Title, Body);
        }
    }

    /// <summary>The glowing portal at the north end of the island.</summary>
    public class PortalInteractable : Interactable
    {
        public override string Prompt
        {
            get
            {
                var gm = GameManager.I;
                if (gm != null && gm.Crystals >= GameManager.CrystalsNeeded)
                    return "Войти во врата";
                int left = GameManager.CrystalsNeeded - (gm != null ? gm.Crystals : 0);
                return "Врата спят (нужно ещё " + left + ")";
            }
        }

        public override void Interact()
        {
            var gm = GameManager.I;
            if (gm != null) gm.RequestPortal();
        }
    }

    /// <summary>Restorative shrine (limited cooldown).</summary>
    public class ShrineInteractable : Interactable
    {
        public float Cooldown = 25f;
        float readyAt;

        public override string Prompt
        {
            get
            {
                if (Time.time < readyAt) return "Источник угас (подождите)";
                return "Коснуться источника";
            }
        }

        public override void Interact()
        {
            if (Time.time < readyAt) return;
            var gm = GameManager.I;
            if (gm == null || gm.Player == null) return;
            var stats = gm.Player.GetComponent<PlayerStats>();
            if (stats == null) return;
            stats.Heal(50f);
            readyAt = Time.time + Cooldown;
            RuntimeAudio.Play("heal", 0.7f);
            gm.Hud.Toast("Источник восстановил силы");
        }
    }
}
