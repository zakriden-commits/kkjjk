# -*- coding: utf-8 -*-
"""
Prompter v2 — ВНЕШНИЙ подсказчик для AMAZING ONLINE (AZURE).
Отдельное окно поверх/рядом с игрой. Не читает память игры («Блокнот»).

Установка:  pip install keyboard
Запуск:     python prompter.py

Клавиши:
    F8  — показать/скрыть окно
    F9  — курсор в поиск (вводишь запрос — находит строки гайда)
    колесо мыши — листать
    < > — предыдущий/следующий раздел
"""
import os
import re
import tkinter as tk
from tkinter import font as tkfont

KEY_TOGGLE = "F8"
KEY_SEARCH = "F9"
WIN_ALPHA = 0.93
GUIDE = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                     "amazing-online-azure-full-guide.txt")

BG = "#0e1216"
BG2 = "#161d26"
FG = "#e8edf2"
ACC = "#ffcc00"
DIM = "#7f8c99"
OK = "#7ed957"


def load_guide():
    """Читает гайд, режет на разделы: [(заголовок, текст), ...]"""
    with open(GUIDE, encoding="utf-8") as f:
        raw = f.read()
    parts = re.split(r"(?m)^(РАЗДЕЛ\s+(\d+)\.\s*.+)$", raw)
    # parts: [head, full1, num1, body1, full2, num2, body2, ...]
    sections = []
    if len(parts) > 1 and parts[0].strip():
        sections.append(("ВСТУПЛЕНИЕ", parts[0]))
    i = 1
    while i + 2 <= len(parts) - 1:
        title = re.sub(r"^РАЗДЕЛ\s+\d+\.\s*", "", parts[i]).strip()
        num = parts[i + 1]
        body = parts[i + 2]
        # отрезать хвост-подвал гайда, если есть
        sections.append((f"{num}. {title}", body))
        i += 3
    return sections


class Prompter:
    def __init__(self, root: tk.Tk):
        self.root = root
        self.sections = load_guide()
        self.idx = 0
        self.visible = True
        self.results_mode = False

        root.title("prompter v2")
        root.configure(bg=BG)
        root.attributes("-topmost", True)
        try:
            root.attributes("-alpha", WIN_ALPHA)
        except tk.TclError:
            pass

        w, h = 980, 660
        sw, sh = root.winfo_screenwidth(), root.winfo_screenheight()
        root.geometry(f"{w}x{h}+{sw - w - 30}+{sh - h - 60}")

        f_head = tkfont.Font(family="Consolas", size=13, weight="bold")
        f_body = tkfont.Font(family="Consolas", size=12)
        f_side = tkfont.Font(family="Consolas", size=11)
        f_small = tkfont.Font(family="Consolas", size=10)

        # ---------- верх: заголовок + поиск ----------
        top = tk.Frame(root, bg=BG)
        top.pack(fill="x", padx=10, pady=(8, 4))
        self.header = tk.Label(top, bg=BG, fg=ACC, font=f_head, anchor="w")
        self.header.pack(side="left")

        sbox = tk.Frame(top, bg=BG)
        sbox.pack(side="right", fill="x", expand=True, padx=(20, 0))
        tk.Label(sbox, text="ПОИСК:", bg=BG, fg=DIM, font=f_small).pack(side="left")
        self.search = tk.Entry(sbox, bg=BG2, fg=FG, insertbackground=FG,
                               font=f_body, relief="flat", width=34)
        self.search.pack(side="left", padx=6, ipady=4, fill="x", expand=True)
        self.search.bind("<KeyRelease>", self.on_search)
        self.search.bind("<Return>", lambda e: self.on_search())
        tk.Button(sbox, text="Найти", bg=BG2, fg=OK, font=f_small,
                  relief="flat", padx=8, command=self.on_search).pack(side="left")

        # ---------- тело: слева разделы, справа текст ----------
        body = tk.Frame(root, bg=BG)
        body.pack(fill="both", expand=True, padx=10, pady=4)

        side_wrap = tk.Frame(body, bg=BG, width=250)
        side_wrap.pack(side="left", fill="y")
        side_wrap.pack_propagate(False)
        tk.Label(side_wrap, text="РАЗДЕЛЫ", bg=BG, fg=DIM, font=f_small,
                 anchor="w").pack(fill="x", padx=4, pady=(0, 2))
        self.listbox = tk.Listbox(side_wrap, bg=BG2, fg=FG, selectbackground=ACC,
                                  selectforeground="#000", font=f_side,
                                  relief="flat", activestyle="none",
                                  exportselection=False, highlightthickness=0)
        self.listbox.pack(fill="both", expand=True, padx=4, pady=(0, 6))
        for name, _ in self.sections:
            self.listbox.insert("end", "  " + name)
        self.listbox.bind("<<ListboxSelect>>", self.on_select)
        self.listbox.selection_set(0)

        text_wrap = tk.Frame(body, bg=BG2)
        text_wrap.pack(side="left", fill="both", expand=True, padx=(6, 0))
        self.text = tk.Text(text_wrap, bg=BG2, fg=FG, font=f_body,
                            relief="flat", wrap="word", padx=14, pady=10,
                            spacing1=1, spacing3=2, state="disabled",
                            cursor="arrow")
        scroll = tk.Scrollbar(text_wrap, command=self.text.yview,
                              bg=BG2, troughcolor=BG2, relief="flat")
        self.text.configure(yscrollcommand=scroll.set)
        scroll.pack(side="right", fill="y")
        self.text.pack(fill="both", expand=True)

        # колесо мыши — листать (везде)
        def wheel(ev):
            if ev.delta:
                self.text.yview_scroll(int(-1 * (ev.delta / 120)), "units")
            else:
                self.text.yview_scroll(1 if ev.num == 4 else -1, "units")
            return "break"
        for wdg in (self.text, self.listbox, root, body, text_wrap):
            wdg.bind("<MouseWheel>", wheel)
            wdg.bind("<Button-4>", wheel)
            wdg.bind("<Button-5>", wheel)

        # ---------- низ ----------
        bar = tk.Frame(root, bg=BG)
        bar.pack(fill="x", padx=10, pady=(2, 8))
        tk.Button(bar, text="<", bg=BG2, fg=FG, font=f_body, width=3,
                  command=self.prev).pack(side="left")
        tk.Button(bar, text=">", bg=BG2, fg=FG, font=f_body, width=3,
                  command=self.next).pack(side="left", padx=6)
        tk.Button(bar, text="Очистить поиск", bg=BG2, fg=DIM, font=f_small,
                  command=self.clear_search).pack(side="left", padx=10)
        tk.Label(bar, text=f"{KEY_TOGGLE} — скрыть · {KEY_SEARCH} — поиск · "
                           f"колесо — листать · разделов: {len(self.sections)}",
                 bg=BG, fg=DIM, font=f_small).pack(side="right")
        tk.Button(bar, text="X", bg="#7a1f1f", fg="#fff", font=f_body, width=3,
                  command=root.destroy).pack(side="right", padx=(0, 8))

        self.show_section(0)

    # ---------- отрисовка ----------
    def set_text(self, content):
        self.text.configure(state="normal")
        self.text.delete("1.0", "end")
        self.text.insert("1.0", content)
        self.text.configure(state="disabled")
        self.text.yview_moveto(0)

    def show_section(self, i):
        self.results_mode = False
        self.idx = i % len(self.sections)
        name, body = self.sections[self.idx]
        self.header.config(text=f"РАЗДЕЛ: {name}   ({self.idx + 1}/{len(self.sections)})")
        self.set_text(body.strip())
        self.listbox.selection_clear(0, "end")
        self.listbox.selection_set(self.idx)
        self.listbox.see(self.idx)

    def on_select(self, _):
        if self.results_mode:
            return
        sel = self.listbox.curselection()
        if sel:
            self.show_section(sel[0])

    def next(self):
        self.show_section(self.idx + 1)

    def prev(self):
        self.show_section(self.idx - 1)

    # ---------- поиск ----------
    def on_search(self, _=None):
        q = self.search.get().strip().lower()
        if not q:
            self.clear_search()
            return
        hits = []
        for name, body in self.sections:
            lines = body.splitlines()
            for n, line in enumerate(lines):
                if q in line.lower():
                    # контекст: сама строка
                    hits.append((name, n + 1, line.rstrip()))
        self.results_mode = True
        if not hits:
            self.header.config(text=f"ПОИСК: «{q}» — ничего не найдено")
            self.set_text("Ничего не найдено.\nПопробуй короче: "
                          "«выговор», «удостоверение», «распорядок», "
                          "«построение», «звание», «адвокат», «арест»...")
            return
        out = [f"НАЙДЕНО «{q}»: {len(hits)} строк\n" + "—" * 60]
        for name, ln, line in hits[:120]:
            out.append(f"[{name} · стр. {ln}]\n{line}\n")
        self.header.config(text=f"ПОИСК: «{q}» — {len(hits)} совпадений (до 120)")
        self.set_text("\n".join(out))

    def clear_search(self):
        self.search.delete(0, "end")
        self.show_section(self.idx)

    # ---------- горячие клавиши ----------
    def toggle(self):
        if self.visible:
            root.withdraw()
        else:
            root.deiconify()
            root.lift()
        self.visible = not self.visible

    def focus_search(self):
        if not self.visible:
            self.toggle()
        self.search.focus_set()
        self.search.selection_range(0, "end")


def main():
    global root
    root = tk.Tk()
    try:
        app = Prompter(root)
    except FileNotFoundError:
        tk.Label(root, text=f"Не найден файл:\n{GUIDE}\nПоложи prompter.py рядом с гайдом.",
                 bg=BG, fg="#ff6b6b", font=("Consolas", 13), padx=20, pady=20).pack()
        root.mainloop()
        return
    try:
        import keyboard
        keyboard.on_press_key(KEY_TOGGLE, lambda _: root.after(0, app.toggle))
        keyboard.on_press_key(KEY_SEARCH, lambda _: root.after(0, app.focus_search))
        print(f"OK: {KEY_TOGGLE} — скрыть/показать, {KEY_SEARCH} — поиск")
    except Exception as e:
        print(f"[!] keyboard не установлен ({e}). pip install keyboard")
    root.mainloop()


if __name__ == "__main__":
    main()
