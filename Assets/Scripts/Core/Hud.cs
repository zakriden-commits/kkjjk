using UnityEngine;
using UnityEngine.Events;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace Echoes
{
    /// <summary>Runtime-built HUD: bars, objective, prompts, pause/end/lore panels.</summary>
    public class Hud : MonoBehaviour
    {
        static Font s_font;

        Text objectiveText;
        Text promptText;
        Text toastText;
        Image healthFill;
        Image staminaFill;
        Image damageFlash;
        GameObject pausePanel;
        GameObject endPanel;
        GameObject lorePanel;
        Text endTitle;
        Text endSubtitle;
        Text loreTitle;
        Text loreBody;

        float toastUntil;
        float damageAlpha;

        public Button btnResume { get; private set; }
        public Button btnRestartPause { get; private set; }
        public Button btnQuitPause { get; private set; }
        public Button btnRestartEnd { get; private set; }
        public Button btnQuitEnd { get; private set; }

        public static Font GetFont()
        {
            if (s_font != null) return s_font;
            // OS fonts first: guaranteed full Cyrillic coverage on Windows.
            try { s_font = Font.CreateDynamicFontFromOSFont("Arial", 16); } catch { }
            if (s_font == null) { try { s_font = Font.CreateDynamicFontFromOSFont("Helvetica", 16); } catch { } }
            if (s_font == null) { try { s_font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf"); } catch { } }
            return s_font;
        }

        public static Hud Create()
        {
            if (FindObjectOfType<EventSystem>() == null)
            {
                var es = new GameObject("EventSystem");
                es.AddComponent<EventSystem>();
                es.AddComponent<StandaloneInputModule>();
            }

            var canvasGo = new GameObject("HudCanvas");
            var canvas = canvasGo.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            canvas.sortingOrder = 100;
            var scaler = canvasGo.AddComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1920f, 1080f);
            scaler.matchWidthOrHeight = 0.5f;
            canvasGo.AddComponent<GraphicRaycaster>();

            var hud = canvasGo.AddComponent<Hud>();
            hud.BuildUI(canvasGo.transform);
            return hud;
        }

        void BuildUI(Transform root)
        {
            // objective (top-left)
            var obj = MakeText(root, "Кристаллы: 0 / 5", 30, Color.white, TextAnchor.UpperLeft);
            objectiveText = obj;
            Place(obj.rectTransform, new Vector2(0f, 1f), new Vector2(0f, 1f), new Vector2(0f, 1f),
                new Vector2(30f, -24f), new Vector2(560f, 46f));

            // hint (bottom-right)
            var hint = MakeText(root,
                "WASD — движение   ·   Shift — бег   ·   Пробел — прыжок   ·   ЛКМ — удар   ·   E — действие   ·   Esc — пауза",
                20, new Color(1f, 1f, 1f, 0.72f), TextAnchor.LowerRight);
            Place(hint.rectTransform, new Vector2(1f, 0f), new Vector2(1f, 0f), new Vector2(1f, 0f),
                new Vector2(-30f, 26f), new Vector2(1050f, 60f));

            // health bar
            var hpBg = MakePanel(root, new Vector2(0f, 0f), new Vector2(0f, 0f), new Vector2(0f, 0f),
                new Vector2(30f, 36f), new Vector2(300f, 24f), new Color(0f, 0f, 0f, 0.55f));
            healthFill = MakeStretchFill(hpBg, new Color(0.78f, 0.16f, 0.14f));
            var hpLabel = MakeText(hpBg, "ЗДОРОВЬЕ", 14, new Color(1f, 1f, 1f, 0.85f), TextAnchor.LowerLeft);
            Place(hpLabel.rectTransform, new Vector2(0f, 1f), new Vector2(0f, 1f), new Vector2(0f, 1f),
                new Vector2(4f, -2f), new Vector2(200f, 16f));

            // stamina bar
            var stBg = MakePanel(root, new Vector2(0f, 0f), new Vector2(0f, 0f), new Vector2(0f, 0f),
                new Vector2(30f, 14f), new Vector2(300f, 14f), new Color(0f, 0f, 0f, 0.55f));
            staminaFill = MakeStretchFill(stBg, new Color(0.24f, 0.66f, 0.30f));

            // prompt (bottom-centre)
            var prompt = MakeText(root, "", 28, new Color(1f, 0.95f, 0.75f), TextAnchor.MiddleCenter);
            promptText = prompt;
            prompt.raycastTarget = false;
            Place(prompt.rectTransform, new Vector2(0.5f, 0f), new Vector2(0.5f, 0f), new Vector2(0.5f, 0f),
                new Vector2(0f, 140f), new Vector2(900f, 46f));

            // toast (top-centre)
            var toast = MakeText(root, "", 30, new Color(1f, 0.92f, 0.65f), TextAnchor.MiddleCenter);
            toastText = toast;
            toast.raycastTarget = false;
            Place(toast.rectTransform, new Vector2(0.5f, 1f), new Vector2(0.5f, 1f), new Vector2(0.5f, 1f),
                new Vector2(0f, -150f), new Vector2(1000f, 50f));

            // damage flash
            var flash = MakePanel(root, new Vector2(0f, 0f), new Vector2(1f, 1f), new Vector2(0.5f, 0.5f),
                Vector2.zero, Vector2.zero, new Color(0.75f, 0.05f, 0.05f, 0f));
            damageFlash = flash.GetComponent<Image>();
            damageFlash.raycastTarget = false;

            BuildPausePanel(root);
            BuildEndPanel(root);
            BuildLorePanel(root);
        }

        void BuildPausePanel(Transform root)
        {
            var panel = MakePanel(root, new Vector2(0f, 0f), new Vector2(1f, 1f), new Vector2(0.5f, 0.5f),
                Vector2.zero, Vector2.zero, new Color(0f, 0f, 0f, 0.62f));
            pausePanel = panel.gameObject;

            var title = MakeText(panel, "ПАУЗА", 68, Color.white, TextAnchor.MiddleCenter);
            Place(title.rectTransform, new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                new Vector2(0f, 220f), new Vector2(600f, 90f));

            btnResume = MakeButton(panel, "Продолжить", new Vector2(0f, 80f), new Vector2(360f, 64f));
            btnRestartPause = MakeButton(panel, "Начать заново", new Vector2(0f, 0f), new Vector2(360f, 64f));
            btnQuitPause = MakeButton(panel, "Выход", new Vector2(0f, -80f), new Vector2(360f, 64f));

            pausePanel.SetActive(false);
        }

        void BuildEndPanel(Transform root)
        {
            var panel = MakePanel(root, new Vector2(0f, 0f), new Vector2(1f, 1f), new Vector2(0.5f, 0.5f),
                Vector2.zero, Vector2.zero, new Color(0.02f, 0.03f, 0.05f, 0.72f));
            endPanel = panel.gameObject;

            var title = MakeText(panel, "", 72, Color.white, TextAnchor.MiddleCenter);
            endTitle = title;
            Place(title.rectTransform, new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                new Vector2(0f, 210f), new Vector2(1000f, 100f));

            var sub = MakeText(panel, "", 30, new Color(1f, 1f, 1f, 0.85f), TextAnchor.MiddleCenter);
            endSubtitle = sub;
            Place(sub.rectTransform, new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                new Vector2(0f, 120f), new Vector2(1000f, 50f));

            btnRestartEnd = MakeButton(panel, "Играть снова", new Vector2(0f, 20f), new Vector2(380f, 64f));
            btnQuitEnd = MakeButton(panel, "Выход", new Vector2(0f, -60f), new Vector2(380f, 64f));

            endPanel.SetActive(false);
        }

        void BuildLorePanel(Transform root)
        {
            var dim = MakePanel(root, new Vector2(0f, 0f), new Vector2(1f, 1f), new Vector2(0.5f, 0.5f),
                Vector2.zero, Vector2.zero, new Color(0f, 0f, 0f, 0.45f));

            var panel = MakePanel(dim, new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                Vector2.zero, new Vector2(880f, 470f), new Color(0.05f, 0.05f, 0.07f, 0.96f));
            lorePanel = dim.gameObject;

            var title = MakeText(panel, "", 36, new Color(1f, 0.9f, 0.6f), TextAnchor.UpperCenter);
            loreTitle = title;
            Place(title.rectTransform, new Vector2(0.5f, 1f), new Vector2(0.5f, 1f), new Vector2(0.5f, 1f),
                new Vector2(0f, -28f), new Vector2(820f, 54f));

            var body = MakeText(panel, "", 27, new Color(0.94f, 0.94f, 0.92f), TextAnchor.UpperLeft);
            loreBody = body;
            body.horizontalOverflow = HorizontalWrapMode.Wrap;
            body.verticalOverflow = VerticalWrapMode.Overflow;
            Place(body.rectTransform, new Vector2(0.5f, 1f), new Vector2(0.5f, 1f), new Vector2(0.5f, 1f),
                new Vector2(0f, -100f), new Vector2(790f, 300f));

            var hint = MakeText(panel, "[E] или [Esc] — закрыть", 22, new Color(1f, 1f, 1f, 0.65f),
                TextAnchor.LowerCenter);
            Place(hint.rectTransform, new Vector2(0.5f, 0f), new Vector2(0.5f, 0f), new Vector2(0.5f, 0f),
                new Vector2(0f, 22f), new Vector2(700f, 40f));

            dim.gameObject.SetActive(false);
        }

        void Update()
        {
            if (toastText != null && toastText.text.Length > 0 && Time.unscaledTime > toastUntil)
                toastText.text = "";

            if (damageAlpha > 0f && damageFlash != null)
            {
                damageAlpha = Mathf.Max(0f, damageAlpha - Time.unscaledDeltaTime * 1.4f);
                damageFlash.color = new Color(0.75f, 0.05f, 0.05f, damageAlpha);
            }
        }

        // ------------------------------------------------------------- public API

        public void SetObjective(int have, int need)
        {
            if (objectiveText != null)
                objectiveText.text = "Кристаллы:  " + have + " / " + need;
        }

        public void SetHealth(float pct)
        {
            if (healthFill != null)
                healthFill.rectTransform.anchorMax = new Vector2(Mathf.Clamp01(pct), 1f);
        }

        public void SetStamina(float pct)
        {
            if (staminaFill != null)
                staminaFill.rectTransform.anchorMax = new Vector2(Mathf.Clamp01(pct), 1f);
        }

        public void SetPrompt(string text)
        {
            if (promptText != null) promptText.text = text ?? "";
        }

        public void Toast(string msg)
        {
            if (toastText == null) return;
            toastText.text = msg;
            toastUntil = Time.unscaledTime + 3f;
        }

        public void FlashDamage()
        {
            damageAlpha = 0.5f;
            if (damageFlash != null)
                damageFlash.color = new Color(0.75f, 0.05f, 0.05f, damageAlpha);
        }

        public void ShowPause(bool show)
        {
            if (pausePanel != null) pausePanel.SetActive(show);
        }

        public void ShowEnd(bool win, string subtitle)
        {
            if (endPanel == null) return;
            if (endTitle != null)
            {
                endTitle.text = win ? "ВРАТА ОТКРЫТЫ" : "ПОРАЖЕНИЕ";
                endTitle.color = win ? new Color(0.65f, 1f, 0.85f) : new Color(1f, 0.55f, 0.5f);
            }
            if (endSubtitle != null) endSubtitle.text = subtitle;
            endPanel.SetActive(true);
        }

        public void HideEnd()
        {
            if (endPanel != null) endPanel.SetActive(false);
        }

        public void ShowLore(string title, string body)
        {
            if (lorePanel == null) return;
            SetPrompt(null);
            if (loreTitle != null) loreTitle.text = title;
            if (loreBody != null) loreBody.text = body;
            lorePanel.SetActive(true);
        }

        public void HideLore()
        {
            if (lorePanel != null) lorePanel.SetActive(false);
        }

        public void BindButtons(UnityAction resume, UnityAction restart, UnityAction quit)
        {
            if (btnResume != null) { btnResume.onClick.RemoveAllListeners(); btnResume.onClick.AddListener(resume); }
            if (btnRestartPause != null) { btnRestartPause.onClick.RemoveAllListeners(); btnRestartPause.onClick.AddListener(restart); }
            if (btnQuitPause != null) { btnQuitPause.onClick.RemoveAllListeners(); btnQuitPause.onClick.AddListener(quit); }
            if (btnRestartEnd != null) { btnRestartEnd.onClick.RemoveAllListeners(); btnRestartEnd.onClick.AddListener(restart); }
            if (btnQuitEnd != null) { btnQuitEnd.onClick.RemoveAllListeners(); btnQuitEnd.onClick.AddListener(quit); }
        }

        // ------------------------------------------------------------- ui helpers

        public static Text MakeText(Transform parent, string str, int size, Color color, TextAnchor align)
        {
            var go = new GameObject("Text", typeof(RectTransform));
            go.transform.SetParent(parent, false);
            var t = go.AddComponent<Text>();
            t.font = GetFont();
            t.text = str;
            t.fontSize = size;
            t.color = color;
            t.alignment = align;
            t.horizontalOverflow = HorizontalWrapMode.Overflow;
            t.verticalOverflow = VerticalWrapMode.Overflow;
            t.raycastTarget = false;

            var outline = go.AddComponent<Outline>();
            outline.effectColor = new Color(0f, 0f, 0f, 0.85f);
            outline.effectDistance = new Vector2(1.3f, -1.3f);
            return t;
        }

        public static RectTransform MakePanel(Transform parent, Vector2 aMin, Vector2 aMax,
            Vector2 pivot, Vector2 pos, Vector2 size, Color color)
        {
            var go = new GameObject("Panel", typeof(RectTransform));
            go.transform.SetParent(parent, false);
            var rt = (RectTransform)go.transform;
            rt.anchorMin = aMin;
            rt.anchorMax = aMax;
            rt.pivot = pivot;
            rt.anchoredPosition = pos;
            rt.sizeDelta = size;
            var img = go.AddComponent<Image>();
            img.color = color;
            img.raycastTarget = true;
            return rt;
        }

        public static Image MakeStretchFill(RectTransform parent, Color color)
        {
            var rt = MakePanel(parent, Vector2.zero, Vector2.one, new Vector2(0.5f, 0.5f),
                Vector2.zero, Vector2.zero, color);
            rt.GetComponent<Image>().raycastTarget = false;
            return rt.GetComponent<Image>();
        }

        public static Button MakeButton(Transform parent, string label, Vector2 pos, Vector2 size)
        {
            var rt = MakePanel(parent, new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                new Vector2(0.5f, 0.5f), pos, size, new Color(0.12f, 0.15f, 0.20f, 0.95f));
            var img = rt.GetComponent<Image>();
            var btn = rt.gameObject.AddComponent<Button>();
            btn.targetGraphic = img;
            var colors = btn.colors;
            colors.highlightedColor = new Color(0.24f, 0.34f, 0.48f);
            colors.pressedColor = new Color(0.16f, 0.22f, 0.30f);
            colors.fadeDuration = 0.08f;
            btn.colors = colors;

            var t = MakeText(rt, label, 28, Color.white, TextAnchor.MiddleCenter);
            var trt = t.rectTransform;
            trt.anchorMin = Vector2.zero;
            trt.anchorMax = Vector2.one;
            trt.pivot = new Vector2(0.5f, 0.5f);
            trt.anchoredPosition = Vector2.zero;
            trt.sizeDelta = Vector2.zero;
            t.raycastTarget = false;
            return btn;
        }

        public static void Place(RectTransform rt, Vector2 aMin, Vector2 aMax, Vector2 pivot,
            Vector2 pos, Vector2 size)
        {
            rt.anchorMin = aMin;
            rt.anchorMax = aMax;
            rt.pivot = pivot;
            rt.anchoredPosition = pos;
            rt.sizeDelta = size;
        }
    }
}
