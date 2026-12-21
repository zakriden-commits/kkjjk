# -*- coding: utf-8 -*-
"""
Prompter — ВНЕШНИЙ подсказчик для AMAZING ONLINE (AZURE).
Работает ОТДЕЛЬНЫМ окном поверх/рядом с игрой.
Не читает память игры, не внедряется в процесс, ничего не меняет в игре —
для лаунчера это просто «Блокнот», т.к. программа вообще не связана с игрой.

Установка:  pip install keyboard
Запуск:     python prompter.py

Горячие клавиши (глобальные, работают при любой активной программе):
    F8  — показать/скрыть подсказку
    F9  — следующий раздел
Если в игре F8/F9 заняты — поменяй их в конфиге ниже.
БЕЗ библиотеки keyboard окно тоже работает (кнопками мыши).
"""

import tkinter as tk

# ===================== КОНФИГ =====================
KEY_TOGGLE = "F8"   # показать/скрыть
KEY_NEXT = "F9"     # следующий раздел
WIN_ALPHA = 0.88    # прозрачность окна (0.0 - 1.0)
# ===================================================

SECTIONS = [
    ("ГОВОРИ ТАК", [
        "Здравия желаю! Сотрудник ППС, звание, ФИО",
        "«Вы задержаны по КоАП 16.__» (назвать причину)",
        "Права: не свидетельствуй против себя",
        "        адвокат из ИВС · обжалование 72 ч",
        "Досмотр -> отдел -> /frac ID -> камера ИВС",
    ]),
    ("АРГУМЕНТЫ", [
        "УИК 13.3   -> +1 месяц срока",
        "УИК 13.8   -> ШИЗО 6 мес (ПОБЕГ)",
        "УИК 13.11  -> ШИЗО 3 мес",
        "КоАП 16.11 -> 150 000",
        "КоАП 17.9  -> 35 000 / 15 сут",
        "УК 38      -> 2 года (побег)",
    ]),
    ("КРАСНЫЕ ЛИНИИ", [
        "Без оснований не задерживать  (Правила 1.1)",
        "Напарник обязателен 10:00-20:00  (1.7)",
        "Наручники - только БЕЗ сопротивления",
        "Дистанция 15 м  (ФЗ УИС 6.3)",
        "Часовой пост не покидает",
    ]),
    ("УСТАВ: ВЫГОВОР КОЛЛЕГЕ", [
        "4.3  грубость / повышение тона",
        "3.7  проверка без оснований",
        "7.1  нарушение формы",
        "9.1  не показал удостоверение",
        "10.1 без напарника",
        "5.2  неподобающий вид",
    ]),
]


class Prompter:
    def __init__(self, root: tk.Tk):
        self.root = root
        self.index = 0
        self.visible = True

        root.title("prompter")
        root.configure(bg="#101418")
        root.attributes("-topmost", True)
        try:
            root.attributes("-alpha", WIN_ALPHA)
        except tk.TclError:
            pass

        # правый нижний угол
        w, h = 560, 330
        sw, sh = root.winfo_screenwidth(), root.winfo_screenheight()
        root.geometry(f"{w}x{h}+{sw - w - 40}+{sh - h - 90}")

        self.header = tk.Label(root, bg="#101418", fg="#ffcc00",
                               font=("Consolas", 16, "bold"), anchor="w")
        self.header.pack(fill="x", padx=12, pady=(10, 4))

        self.body = tk.Label(root, bg="#101418", fg="#ffffff",
                             font=("Consolas", 14, "bold"), justify="left",
                             anchor="nw")
        self.body.pack(fill="both", expand=True, padx=14, pady=4)

        bar = tk.Frame(root, bg="#101418")
        bar.pack(fill="x", padx=12, pady=(4, 10))
        tk.Button(bar, text="<", bg="#1e2733", fg="#fff",
                  font=("Consolas", 12, "bold"),
                  command=self.prev).pack(side="left")
        tk.Button(bar, text=">", bg="#1e2733", fg="#fff",
                  font=("Consolas", 12, "bold"),
                  command=self.next).pack(side="left", padx=6)
        hint = f"{KEY_TOGGLE} - скрыть · {KEY_NEXT} - раздел"
        tk.Label(bar, text=hint, bg="#101418", fg="#7f8c99",
                 font=("Consolas", 10)).pack(side="right")
        tk.Button(bar, text="X", bg="#7a1f1f", fg="#fff",
                  font=("Consolas", 12, "bold"),
                  command=root.destroy).pack(side="right", padx=(0, 8))

        self.render()

    def render(self):
        title, lines = SECTIONS[self.index]
        self.header.config(text=f"F1  |  {title}   ({self.index + 1}/{len(SECTIONS)})")
        self.body.config(text="\n".join(lines))

    def next(self):
        self.index = (self.index + 1) % len(SECTIONS)
        self.render()

    def prev(self):
        self.index = (self.index - 1) % len(SECTIONS)
        self.render()

    def toggle(self):
        if self.visible:
            self.root.withdraw()
        else:
            self.root.deiconify()
            self.root.lift()
        self.visible = not self.visible


def main():
    root = tk.Tk()
    app = Prompter(root)

    # глобальные горячие клавиши (опционально)
    try:
        import keyboard
        keyboard.on_press_key(KEY_TOGGLE, lambda _: root.after(0, app.toggle))
        keyboard.on_press_key(KEY_NEXT, lambda _: root.after(0, app.next))
        print(f"OK: {KEY_TOGGLE} = скрыть/показать, {KEY_NEXT} = следующий раздел")
    except Exception as e:
        print(f"[!] keyboard не установлен ({e}).")
        print("    Установи: pip install keyboard — тогда F8/F9 работают глобально.")
        print("    Без него переключай разделы кнопками < > в окне.")

    root.mainloop()


if __name__ == "__main__":
    main()
