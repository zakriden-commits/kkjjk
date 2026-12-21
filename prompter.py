# -*- coding: utf-8 -*-
"""
Prompter v3 — ВНЕШНИЙ подсказчик для AMAZING ONLINE (AZURE).
Отдельное окно поверх игры («Блокнот», банить не за что).

Установка:  pip install keyboard
Запуск:     python prompter.py  (файл рядом с amazing-online-azure-full-guide.txt)

Клавиши:
    F8  — показать/скрыть окно
    F9  — курсор в поиск (вводишь запрос — находит строки гайда)
    двойной клик по строке со статьёй — окно «что это значит + пример»
    колесо мыши — листать · < > — разделы
"""
import json
import os
import re
import threading
import tkinter as tk
import urllib.request
from tkinter import font as tkfont

KEY_TOGGLE = "F8"
KEY_SEARCH = "F9"
WIN_ALPHA = 0.93
GUIDE = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                     "amazing-online-azure-full-guide.txt")
AI_KEY_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           "ai_key.txt")
AI_URL = "https://api.deepseek.com/chat/completions"
AI_MODEL = "deepseek-chat"
AI_SYSTEM = (
    "Ты — игровой консультант по серверу AZURE игры AMAZING ONLINE. "
    "Игрок — сотрудник ФСИН (старшина/прапорщик). Отвечай ТОЛЬКО по игровым "
    "законам проекта: ФЗ УИС, Внутренний устав УФСИН, Трудовой кодекс, "
    "Региональное постановление №1 (РП №1), Процессуальный кодекс, УИК, "
    "ФЗ № 3-ФЗ, Правила задержаний. Требования: коротко, по пунктам, "
    "с ТОЧНЫМИ номерами статей/пунктов, на русском, без воды. Если в "
    "законах проекта такого нет — честно скажи «нет в законах проекта», "
    "не домысливай. Формат: суть → статья → что делать."
)


def load_ai_key():
    try:
        with open(AI_KEY_FILE, encoding="utf-8") as f:
            k = f.read().strip()
        return k if k.startswith("sk-") else ""
    except OSError:
        return ""

# скрытые разделы (лишнее для ФСИН): 4=УК, 5=КоАП, 7=Судебный кодекс.
# Убрать число из списка — вернётся раздел.
HIDE = {4, 5, 7}

BG = "#0e1216"
BG2 = "#161d26"
FG = "#e8edf2"
ACC = "#ffcc00"
DIM = "#7f8c99"
OK = "#7ed957"

# ---------- объяснения статей: клик по строке → пример ----------
EXPLAIN = [
    # (ключи через |, текст)
    ("ук 13.3|13.3", "УИК 13.3 — НЕПОВИНОВЕНИЕ законным требованиям сотрудника.\n"
     "Наказание: +1 месяц срока.\n"
     "ПРИМЕР: осуждённый не отходит от камеры после твоего требования "
     "«отойди», игнорирует «прекрати».\n"
     "ДЕЙСТВИЕ: фиксация → доклад /r УИК 13.3."),
    ("ук 13.4|13.4", "УИК 13.4 — ПОВТОРНОЕ неповиновение.\n"
     "Наказание: +2 месяца срока.\n"
     "ПРИМЕР: второй раз за службу игнорирует то же требование.\n"
     "ДЕЙСТВИЕ: фиксация → /r УИК 13.4."),
    ("ук 13.1|13.1", "УИК 13.1 — ОСКОРБЛЕНИЕ представителя власти.\n"
     "Наказание: +1 месяц.\n"
     "ПРИМЕР: в ответ на твоё законное требование — «урод», «иди вон» "
     "с оскорблением.\n"
     "ДЕЙСТВИЕ: фиксация → /r УИК 13.1."),
    ("ук 13.5|13.5", "УИК 13.5 — НАСИЛИЕ в отношении сотрудников ФСИН "
     "и заключённых.\n"
     "Наказание: +2 месяца. Повтор (13.6) — ШИЗО до 3 месяцев.\n"
     "ПРИМЕР: осуждённый толкнул/ударил тебя, схватил за форму.\n"
     "ДЕЙСТВИЕ: физсила/спецсредства (ФЗ УИС ст. 8) → фиксация → "
     "/r УИК 13.5."),
    ("13.11", "УИК 13.11 — незаконное ПРОНИКНОВЕНИЕ на территорию "
     "с ограниченным доступом.\n"
     "Наказание: ШИЗО до 3 месяцев. ПЕРВЫЙ РАЗ — предупреждение; "
     "игнор предупреждения — ШИЗО.\n"
     "ПРИМЕР: гражданин/осуждённый зашёл в жёлтую зону или за ограду.\n"
     "ДЕЙСТВИЕ: «Покиньте территорию» (ФЗ УИС ст. 5, ч. 2, пп. 8) → "
     "фиксация → при игноре ШИЗО."),
    ("УИК 8|ст. 8 уик", "УИК ст. 8 — обязанности осуждённых: являться по "
     "вызову, давать объяснения.\n"
     "ПРИМЕР: вызвали в отдел/на беседу — не приходит.\n"
     "ДЕЙСТВИЕ: повторный вызов → принудительный привод; неисполнение — "
     "ответственность."),
    ("ст. 5 ч. 2 пп. 3|ст. 5, ч. 2, пп. 3|пп. 3", "ФЗ УИС ст. 5, ч. 2, "
     "пп. 3 — ТРЕБОВАТЬ от осуждённых исполнения обязанностей и соблюдения "
     "ПВР.\n"
     "ПРИМЕР: «Прекрати шуметь», «Отойди от камеры», «Не передавай».\n"
     "ДЕЙСТВИЕ: требуй вслух, при отказе — УИК 13.3 (+1 мес)."),
    ("пп. 5", "ФЗ УИС ст. 5, ч. 2, пп. 5 — ДОСМОТР и ОБЫСК осуждённых, "
     "их имущества, ТС + ИЗЫТАЕ запрещённых предметов.\n"
     "ПРИМЕР: обнаружил нычку с запрещённым предметом при обыске.\n"
     "ДЕЙСТВИЕ: изъять → зип-пакет → доклад → начальству. Рапорт: "
     "время, камера, № осуждённого, предмет."),
    ("пп. 8", "ФЗ УИС ст. 5, ч. 2, пп. 8 — не допускать граждан на "
     "территорию или ОБЯЗАТЬ ПОКИНУТЬ её.\n"
     "ПРИМЕР: посторонний в жёлтой зоне у колонии.\n"
     "ДЕЙСТВИЕ: «Покиньте территорию немедленно» → отказ = задержание "
     "(ФЗ 3-ФЗ ст. 13, ч. 1, пп. 3)."),
    ("ст. 6, ч. 1, пп. 3|ст. 6 ч. 1 пп. 3|15 метров|дистанц", 
     "ФЗ УИС ст. 6, ч. 1, пп. 3 — требовать РАЗОЙТИСЬ или ПОКИНУТЬ место "
     "происшествия; требовать ДИСТАНЦИЮ минимум 15 МЕТРОВ от процессуальных "
     "действий. Невыполнение → ЗАДЕРЖИВАТЬ (КоАП).\n"
     "ПРИМЕР: толпа зрителей лезет на осмотр/задержание.\n"
     "ДЕЙСТВИЕ: «Отойдите на 15 метров» → невыполнение → задержание."),
    ("ст. 6, ч. 1, пп. 4|фиксации работы", "ФЗ УИС ст. 6, ч. 1, пп. 4 — "
     "обязательная ФИКСАЦИЯ работы заключённого для снижения срока.\n"
     "ПРИМЕР: осуждённый отработал смену.\n"
     "ДЕЙСТВИЕ: внеси фиксацию — это твои баллы и его снижение срока."),
    ("ст. 7", "ФЗ УИС ст. 7 — ПРИМЕНЕНИЕ ОГНЕСТРЕЛЬНОГО ОРУЖИЯ.\n"
     "Правило: сначала ПРЕДУПРЕДИТЬ (дать время), КРОМЕ случаев, когда "
     "промедление опасно для жизни/здоровья.\n"
     "Основания: защита от насилия/вооружённого нападения; освобождение "
     "захваченных объектов; защита конвоя и территории колонии.\n"
     "ПРИМЕР: толпа осуждённых бьёт тебя → окрик «Стой, стрелять буду!» → "
     "если продолжают — огонь без предупреждения."),
    ("ст. 8", "ФЗ УИС ст. 8 — ФИЗСИЛА и СПЕЦСРЕДСТВА.\n"
     "Физсила: пресечение ПД, задержание, пресечение неповиновения.\n"
     "Спецсредства: защита от нападения, пресечение сопротивления, "
     "побег, конвой, задержание опасных.\n"
     "ПРИМЕР: осуждённый сопротивляется при досмотре → физсила."),
    ("ст. 12", "ФЗ УИС ст. 12 — СВИДАНИЯ (комната свиданий).\n"
     "Кто пускается: медик, ФСБ, администрация ИК, адвокат, ближайшие "
     "родственники, губернатор/вице-губернатор.\n"
     "ЧАСЫ: гражданские и юрпомощь — 10:00–12:45 и 14:15–21:45; "
     "ФСБ/администрация — круглосуточно.\n"
     "ЗАПРЕЩЕНО: спиртное, угрозы, табак/наркота, агрессия, мата, "
     "передача запрещённого (оружие, патроны, еда, средства связи).\n"
     "ПРИМЕР: адвокат в 22:15 → «Время истекло в 21:45, покиньте»."),
    ("ст. 13", "ФЗ УИС ст. 13 — СЛУЖЕБНОЕ УДОСТОВЕРЕНИЕ.\n"
     "При обращении к гражданину: назвать должность, звание, фамилию "
     "(ОСН — позывной), по требованию показать удостоверение, потом "
     "сообщить причину и цель. При ограничении прав — разъяснить причину, "
     "основания и права.\n"
     "ПРИМЕР: министр: «покажи документы» → показываю, называю: "
     "«Старшина [Фамилия], ФСИН»."),
    ("ст. 14", "ФЗ УИС ст. 14 — ПРОПУСКНОЙ РЕЖИМ: удостоверение + цель + "
     "досмотр. Не распространяется на ФСБ/ФСИН/губернатора.\n"
     "ПРИМЕР: человек на КПП → «Удостоверение, цель визита, досмотр»."),
    ("ст. 16", "ФЗ УИС ст. 16 — служебная территория приравнена к ЖЁЛТОЙ "
     "зоне; провокации/неоднократное проникновение → задержание."),
    # --- 3-ФЗ ---
    ("3-фз ст. 11|жёлтая зона", "ФЗ № 3-ФЗ ст. 11 — ЗОНЫ: красная / "
     "жёлтая / зелёная. ЖЁЛТАЯ — зона СЛУЖЕБНОГО ПРОЕЗДА, находиться "
     "только с допуском. Красная — без допуска/сопровождения администратора.\n"
     "ПРИМЕР: посторонний в жёлтой зоне → остановить, потребовать уйти."),
    ("3-фз ст. 13|ст. 13, ч. 1", "ФЗ № 3-ФЗ ст. 13 — при обнаружении "
     "постороннего: 1) остановить и представиться; 2) потребовать покинуть; "
     "3) НЕ УШЁЛ → задержать и передать. При вооружённом нападении — огонь "
     "без предупреждения."),
    ("3-фз ст. 14|ст. 14, ч. 1", "ФЗ № 3-ФЗ ст. 14 — пропускной режим: "
     "удостоверение + цель + досмотр (личный и ТС)."),
    # --- Процессуальный ---
    ("процессуальный ст. 13|ст. 13 ч. 1 п. 1|ст. 13, ч. 1, п. 1",
     "Процессуальный кодекс ст. 13 — ОСНОВАНИЯ ЗАДЕРЖАНИЯ (хотя бы одно): "
     "застыгнут при ПД/преступлении или сразу после; указали потерпевшие/"
     "очевидцы; явные следы; видеофиксация; нормативный документ/указ; "
     "активный розыск; опубликованный приговор; отказ предъявить документы.\n"
     "ПРИМЕР: осуждённый ударил тебя при тебе → «застыгнут при совершении» "
     "→ задержание."),
    ("процессуальный ст. 15|ст. 15", "Процессуальный кодекс ст. 15 — "
     "ОСНОВАНИЯ ОСВОБОЖДЕНИЯ: подозрение не подтвердилось; нарушен кодекс "
     "или конституционные права; незаконность задержания; истёк 1 час.\n"
     "ПРИМЕР: коллега отпустил задержанного без этих оснований = нарушение."),
    ("процессуальный ст. 12|ст. 12", "Процессуальный кодекс ст. 12 — "
     "задержание НЕ БОЛЕЕ 1 ЧАСА с момента фактического задержания. "
     "Передача процессуальных действий — только другому уполномоченному "
     "лицу, с проверкой обоснованности."),
    ("процессуальный ст. 10|ст. 10, ч", "Процессуальный кодекс ст. 10 — "
     "ОБЖАЛОВАНИЕ: 72 часа с момента задержания/вынесения наказания; "
     "жалоба руководителю ведомства — он вправе отменить решение и "
     "привлечь к ответственности."),
    ("процессуальный ст. 3|ст. 3", "Процессуальный кодекс ст. 3 — УВАЖЕНИЕ "
     "чести и достоинства: никто не может быть подвергнут обращению, "
     "унижающему достоинство. Грубость/унижения = нарушение → жалоба "
     "ст. 10."),
    ("процессуальный ст. 14|ст. 14", "Процессуальный кодекс ст. 14 — "
     "СУБЪЕКТЫ ЗАДЕРЖАНИЯ: задерживающие, задержанный, ФСБ (надзор), "
     "нач. ГУ МВД, департамент правительства. Посторонних вправе отогнать "
     "на 15 метров. Надзорные вправе пресекать при нарушении норм."),
    # --- ТК ---
    ("тк ст. 22|тк ст 22|ст. 22 тк", "ТК ст. 22 — МЕРЫ: беседа, лишение "
     "поощрения, переаттестация. ВЗЫСКАНИЯ: замечание, выговор (устный/"
     "с занесением), понижение, отстранение, увольнение."),
    ("тк ст. 23|ст. 23 тк", "ТК ст. 23 — меру определяет руководитель по "
     "тяжести, если не установлена уставом/НПА."),
    ("тк ст. 24|ст. 24 тк", "ТК ст. 24 — ПРИНЦИПЫ: справедливость, "
     "гуманизм, равенство, вина, ПРЕЗУМПЦИЯ НЕВИННОВНОСТИ, законность. "
     "Нельзя привлечь ДВАЖДЫ за один проступок.\n"
     "ПРИМЕР: дают выговор без причины/доказательств → ст. 24 нарушена."),
    ("тк ст. 25|ст. 25 тк", "ТК ст. 25 — ПОРЯДОК: 1) сначала ФИКСАЦИЯ "
     "нарушения и момента уведомления; 2) УВЕДОМЛЕНИЕ с разъяснением "
     "причины; 3) доказательства хранить 2 НЕДЕЛИ; 4) передача "
     "руководителю ТОЛЬКО через реестр.\n"
     "ПРИМЕР: выговор без уведомления → процедура нарушена → обжаловать."),
    ("тк ст. 26|ст. 26 тк", "ТК ст. 26 — СНЯТИЕ выговора: от своей "
     "организации — отработка ≥3 суток; от надзорных (ФСБ, правительство, "
     "суд) — ≥5 суток. Один письменный снимается целиком."),
    ("тк ст. 28|ст. 28 тк", "ТК ст. 28 — ДОПУСТИМЫЕ ПРИЧИНЫ выговора: "
     "«П. X устава» / «Ст. X РП №1» / «Дело N-X» (только ФСБ) / "
     "«Решение суда». Всё иное — незаконная причина.\n"
     "ПРИМЕР: указали «РП №2» или вообще не указали → оспоримо."),
    ("тк ст. 19|ст. 19 тк", "ТК ст. 19 — дисциплинарная ответственность: "
     "неисполнение обязанностей, нарушение уставов/инструкций, неисполнение "
     "актов управления, нарушение законодательства."),
    # --- РП №1 ---
    ("рп №1 ст. 2|ст. 2 рп|рп 1 ст. 2", "РП №1 ст. 2 — НАРУШЕНИЕ АКТОВ "
     "УПРАВЛЕНИЯ: уставы, приказы, указы, распоряжения (письменно и устно).\n"
     "Наказание: замечание → выговор → увольнение.\n"
     "ПРИМЕР: проигнорировал законный приказ начальника.\n"
     "Если деяние НЕ про приказ/устав → статья не подходит (ТК ст. 24)."),
    ("рп №1 ст. 18|ст. 18 рп", "РП №1 ст. 18 — СУБОРДИНАЦИЯ И ОБЩЕНИЕ: "
     "хамство, «ты», повышение тона, агрессия, мат.\n"
     "Наказание: устный выговор, выговор с занесением.\n"
     "ПРИМЕР: коллега/старший кричит на тебя → «Повышение тона — ст. 18»."),
    ("рп №1 ст. 25|ст. 25 рп", "РП №1 ст. 25 — ОБЯЗАТЕЛЬНАЯ ФИКСАЦИЯ: "
     "сотрудники ФСИН фиксируют любые нарушения ПЕРЕД мерами; фиксации "
     "предоставляются по требованию ТОЛЬКО: судье, нач. ГУ МВД, ФСБ или "
     "руководителю своей организации. Срок хранения — 3 дня.\n"
     "ПРИМЕР: министр требует фиксацию → «Передаю через начальство — "
     "ст. 25 РП №1.»"),
    ("рп №1 ст. 21|ст. 21 рп", "РП №1 ст. 21 — СЛУЖЕБНОЕ УДОСТОВЕРЕНИЕ: "
     "предъявлять по первому требованию губернатору, вице-губернатору, "
     "нач. департамента, судье, следователю, ФСБ, руководителю своей "
     "организации — если они привлекают к дисциплинарке.\n"
     "Наказание: выговор."),
    ("рп №1 ст. 4|ст. 4 рп", "РП №1 ст. 4 — ОБЖАЛОВАНИЕ выговора: "
     "в СУДЕБНОМ порядке в течение 14 ДНЕЙ с момента привлечения "
     "(исковые заявления — раздел .589 форума)."),
    ("рп №1 гл. 1, п. 3|гл. 1 п. 3", "РП №1 гл. 1, п. 3 — перед "
     "привлечением к дисциплинарке обязаны ОЗНАКОМИТЬ с причиной и "
     "основанием. Не ознакомили → процедура нарушена → выговор оспорим."),
    ("рп №1 гл. 1, п. 5|гл. 1 п. 5", "РП №1 гл. 1, п. 5 — ЕДИНИЧНОСТЬ: "
     "за одно нарушение — одно наказание. Дисциплинарка ≠ админка, "
     "смешивать нельзя."),
    ("рп №1 ст. 9|ст. 9 рп", "РП №1 ст. 9 — ПРОГУЛ: отсутствие на "
     "рабочем месте 15+ минут или нахождение в местах торговли/отдыха/"
     "не по службе (ферма, порт, рынок).\n"
     "Исключение: покупка адреналина/аптечки на рынке — до 5 минут "
     "(нужен скрин/видео)."),
    ("рп №1 ст. 14|ст. 14 рп", "РП №1 ст. 14 — КОНФЛИКТНЫЕ СИТУАЦИИ: "
     "создавать/провоцировать конфликты с организациями, гражданскими, "
     "коллегами. Наказание: выговор с занесением, увольнение."),
    # --- ВУ ФСИН ---
    ("гл. 3, п. 8|гл. 3 п. 8", "ВУ ФСИН гл. 3, п. 8 — НЕЛЬЗЯ спать и "
     "стоять в AFK на посту и вне раздевалки.\n"
     "ПРИМЕР: коллега спал рядом с Люком 2 минуты → нарушение (порог "
     "30 минут — только для кика админом, не «можно»).\n"
     "Наказание: замечание/выговор (аналог — Устав ОВД ст. 5.11)."),
    ("гл. 9, п. 3|гл. 9 п. 3", "ВУ ФСИН гл. 9, п. 3 — приказ ОБЯЗАТЕЛЕН, "
     "КРОМЕ ЗАВЕДОМО НЕЗАКОННОГО. При явно противоречащем закону приказе "
     "руководствуйся ЗАКОНОМ и уведомь отдавшего/вышестоящего о "
     "неисполнении.\n"
     "ПРИМЕР: приказ «удали доказательства» → «Никак нет, заведомо "
     "незаконен, уведомляю о неисполнении.»"),
    ("гл. 9, п. 7|гл. 9 п. 7", "ВУ ФСИН гл. 9, п. 7 — ЗАПРЕЩЕНО отдавать "
     "приказ, не относящийся к обязанностям или направленный на нарушение "
     "законодательства."),
    ("гл. 9, п. 9|гл. 9 п. 9", "ВУ ФСИН гл. 9, п. 9 — отменить приказ "
     "может ТОЛЬКО отдавший его или вышестоящий."),
    ("гл. 13", "ВУ ФСИН гл. 13 — КАРАУЛЬНАЯ СЛУЖБА: пост не покидать, "
     "пока не сменён (самовольное оставление — преступление). На посту "
     "ЗАПРЕЩЕНО: спать, сидеть, прислоняться, читать, есть, курить, "
     "отвлекаться. Снять с поста — только начальник караула или "
     "вышестоящий. При побеге: «Стой, стрелять буду» → оружие."),
    ("гл. 2, п. 8|гл. 2 п. 8", "ВУ ФСИН гл. 2, п. 8 — выполнять ЗАКОННЫЕ "
     "поручения и распоряжения старшего по званию/должности.\n"
     "ПРИМЕР: прапорщик приказал встать на пост → старшина обязан."),
    ("гл. 10", "ВУ ФСИН гл. 10 — СУБОРДИНАЦИЯ: к старшему «Вы», "
     "«Товарищ звание»; уставные слова: «так точно», «никак нет», "
     "«разрешите», «виноват», «не могу знать»; перед обращением — "
     "«Товарищ звание, разрешите обратиться?»; приветствие старшего — "
     "«Здравия желаю, товарищ [звание]»."),
    ("гл. 8", "ВУ ФСИН гл. 8 — ПОСТРОЕНИЯ: явка по приказу; «Разрешите "
     "встать в строй?»; в строю молча, без телефона и оружия извлечённого; "
     "выход из строя — «Товарищ звание, разрешите обратиться»; порядок "
     "в строю — от старшего к младшему."),
    # --- ФЗ УИС звания/прочее ---
    ("ст. 14 фз уис|звания", "ФЗ УИС ст. 14 — ЗВАНИЯ ФСИН: младший — "
     "сержант, старшина, прапорщик; средний — мл. лейтенант, лейтенант, "
     "капитан; старший — майор, подполковник, полковник; высший — "
     "генерал-майор. При увольнении — «в отставке»."),
    ("ст. 11, ч. 5|условия содержания", "ФЗ УИС ст. 9 — условия "
     "содержания: охрана достоинства, неприкосновенность, предупреждение "
     "насилия, физическое/психическое благополучие, социализация."),
    ("распорядок", "ФЗ УИС ст. 11 — РАСПОРЯДОК: 8:00 подъём; 8:40 "
     "поверка; 10:00–14:20 работа; 14:30–14:45 обед; 14:45–15:45 "
     "свободное; 16:40–21:00 работа; 22:00–8:00 отбой. Учётное время "
     "для требований: 10:00–14:20 и 16:40–21:00."),
    ("удо", "УИК ст. 15 — УДО (условно-досрочное освобождение) — "
     "основания сокращения срока. Смотри Раздел 8 гайда."),
]


def load_guide():
    with open(GUIDE, encoding="utf-8") as f:
        raw = f.read()
    parts = re.split(r"(?m)^(РАЗДЕЛ\s+(\d+)\.\s*.+)$", raw)
    sections = []
    if len(parts) > 1 and parts[0].strip():
        sections.append(("ВСТУПЛЕНИЕ", "0", parts[0]))
    i = 1
    while i + 2 <= len(parts) - 1:
        title = re.sub(r"^РАЗДЕЛ\s+\d+\.\s*", "", parts[i]).strip()
        num = parts[i + 1]
        if int(num) not in HIDE:
            sections.append((f"{num}. {title}", num, parts[i + 2]))
        i += 3
    return sections


def find_explain(line):
    low = line.lower()
    for keys, text in EXPLAIN:
        for k in keys.split("|"):
            if k.lower() in low:
                return k, text
    return None


class Prompter:
    def __init__(self, root: tk.Tk):
        self.root = root
        self.sections = load_guide()
        self.idx = 0
        self.visible = True
        self.results_mode = False

        root.title("prompter v3")
        root.configure(bg=BG)
        root.attributes("-topmost", True)
        try:
            root.attributes("-alpha", WIN_ALPHA)
        except tk.TclError:
            pass

        w, h = 1000, 680
        sw, sh = root.winfo_screenwidth(), root.winfo_screenheight()
        root.geometry(f"{w}x{h}+{sw - w - 30}+{sh - h - 50}")

        f_head = tkfont.Font(family="Consolas", size=13, weight="bold")
        f_body = tkfont.Font(family="Consolas", size=12)
        f_side = tkfont.Font(family="Consolas", size=11)
        f_small = tkfont.Font(family="Consolas", size=10)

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

        # ---------- строка ИИ-вопроса ----------
        arow = tk.Frame(root, bg=BG)
        arow.pack(fill="x", padx=10, pady=(2, 2))
        tk.Label(arow, text="ИИ:", bg=BG, fg="#6cb6ff", font=f_small).pack(side="left")
        self.ask = tk.Entry(arow, bg=BG2, fg=FG, insertbackground=FG,
                            font=f_body, relief="flat")
        self.ask.pack(side="left", padx=6, ipady=4, fill="x", expand=True)
        self.ask.bind("<Return>", lambda e: self.ask_ai())
        self.ai_btn = tk.Button(arow, text="Спросить", bg="#1d3a63", fg="#cfe6ff",
                                font=f_small, relief="flat", padx=10,
                                command=self.ask_ai)
        self.ai_btn.pack(side="left")
        self.ai_status = tk.Label(arow, text="", bg=BG, fg=DIM, font=f_small,
                                  width=18, anchor="w")
        self.ai_status.pack(side="left", padx=8)

        body = tk.Frame(root, bg=BG)
        body.pack(fill="both", expand=True, padx=10, pady=4)

        side_wrap = tk.Frame(body, bg=BG, width=270)
        side_wrap.pack(side="left", fill="y")
        side_wrap.pack_propagate(False)
        tk.Label(side_wrap, text="РАЗДЕЛЫ", bg=BG, fg=DIM, font=f_small,
                 anchor="w").pack(fill="x", padx=4, pady=(0, 2))
        self.listbox = tk.Listbox(side_wrap, bg=BG2, fg=FG, selectbackground=ACC,
                                  selectforeground="#000", font=f_side,
                                  relief="flat", activestyle="none",
                                  exportselection=False, highlightthickness=0)
        self.listbox.pack(fill="both", expand=True, padx=4, pady=(0, 6))
        for name, _, _ in self.sections:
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
        self.text.bind("<Double-Button-1>", self.on_double)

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

        bar = tk.Frame(root, bg=BG)
        bar.pack(fill="x", padx=10, pady=(2, 8))
        tk.Button(bar, text="<", bg=BG2, fg=FG, font=f_body, width=3,
                  command=self.prev).pack(side="left")
        tk.Button(bar, text=">", bg=BG2, fg=FG, font=f_body, width=3,
                  command=self.next).pack(side="left", padx=6)
        tk.Button(bar, text="Очистить поиск", bg=BG2, fg=DIM, font=f_small,
                  command=self.clear_search).pack(side="left", padx=10)
        tk.Label(bar, text=f"{KEY_TOGGLE} — скрыть · {KEY_SEARCH} — поиск · "
                           f"двойной клик — ПРИМЕР · поле ИИ — вопрос · "
                           f"колесо — листать",
                 bg=BG, fg=DIM, font=f_small).pack(side="right")
        tk.Button(bar, text="X", bg="#7a1f1f", fg="#fff", font=f_body, width=3,
                  command=root.destroy).pack(side="right", padx=(0, 8))

        self.show_section(0)

    def set_text(self, content):
        self.text.configure(state="normal")
        self.text.delete("1.0", "end")
        self.text.insert("1.0", content)
        self.text.configure(state="disabled")
        self.text.yview_moveto(0)

    def show_section(self, i):
        self.results_mode = False
        self.idx = i % len(self.sections)
        name, _, body = self.sections[self.idx]
        self.header.config(text=f"РАЗДЕЛ: {name}   "
                                f"({self.idx + 1}/{len(self.sections)})")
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

    def on_search(self, _=None):
        q = self.search.get().strip().lower()
        if not q:
            self.clear_search()
            return
        hits = []
        for name, _, body in self.sections:
            for n, line in enumerate(body.splitlines()):
                if q in line.lower():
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

    # ---------- двойной клик: статья → пример ----------
    def on_double(self, ev):
        try:
            idx = self.text.index(f"@{ev.x},{ev.y}")
            line = self.text.get(idx + " linestart", idx + " lineend")
        except tk.TclError:
            return
        found = find_explain(line)
        if not found:
            return
        key, text = found
        win = tk.Toplevel(self.root)
        win.title(f"ПРИМЕР: {key.upper()}")
        win.configure(bg=BG)
        win.attributes("-topmost", True)
        win.geometry("760x480")
        x = self.root.winfo_x() + 60
        y = self.root.winfo_y() + 80
        win.geometry(f"+{x}+{y}")
        tk.Label(win, text=f"▸ {key.upper()}", bg=BG, fg=ACC,
                 font=("Consolas", 14, "bold"), anchor="w",
                 padx=14, pady=8).pack(fill="x")
        t = tk.Text(win, bg=BG2, fg=FG, font=("Consolas", 12),
                    relief="flat", wrap="word", padx=14, pady=10)
        t.pack(fill="both", expand=True, padx=10, pady=(0, 6))
        t.insert("1.0", text)
        t.configure(state="disabled")
        tk.Button(win, text="Закрыть", bg="#7a1f1f", fg="#fff",
                  font=("Consolas", 11, "bold"),
                  command=win.destroy).pack(pady=(0, 10))

    # ---------- ИИ: вопрос → ответ ----------
    def ask_ai(self):
        q = self.ask.get().strip()
        if not q:
            return
        key = load_ai_key()
        if not key:
            self.ai_status.config(text="нет ai_key.txt", fg="#ff6b6b")
            return
        self.ai_btn.config(state="disabled")
        self.ai_status.config(text="думаю...", fg=ACC)
        threading.Thread(target=self._ai_worker, args=(q, key),
                         daemon=True).start()

    def _ai_worker(self, q, key):
        payload = json.dumps({
            "model": AI_MODEL,
            "messages": [{"role": "system", "content": AI_SYSTEM},
                         {"role": "user", "content": q}],
            "stream": False,
        }).encode("utf-8")
        req = urllib.request.Request(
            AI_URL, data=payload,
            headers={"Content-Type": "application/json",
                     "Authorization": f"Bearer {key}"})
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                data = json.loads(r.read().decode("utf-8"))
            answer = data["choices"][0]["message"]["content"]
            self.root.after(0, self._ai_done, answer, None)
        except Exception as e:
            self.root.after(0, self._ai_done, None, str(e))

    def _ai_done(self, answer, err):
        self.ai_btn.config(state="normal")
        if err:
            self.ai_status.config(text="ошибка запроса", fg="#ff6b6b")
            self.show_answer("ОШИБКА ИИ:\n" + err +
                             "\n\nПроверь: 1) ai_key.txt рядом с файлом; "
                             "2) баланс на platform.deepseek.com; "
                             "3) интернет.")
            return
        self.ai_status.config(text="готово", fg=OK)
        self.show_answer(answer)

    def show_answer(self, text):
        win = tk.Toplevel(self.root)
        win.title("ИИ-ответ")
        win.configure(bg=BG)
        win.attributes("-topmost", True)
        win.geometry("820x540")
        x = max(10, self.root.winfo_x() - 40)
        y = max(10, self.root.winfo_y() + 40)
        win.geometry(f"+{x}+{y}")
        tk.Label(win, text="▸ ОТВЕТ ИИ", bg=BG, fg="#6cb6ff",
                 font=("Consolas", 14, "bold"), anchor="w",
                 padx=14, pady=8).pack(fill="x")
        t = tk.Text(win, bg=BG2, fg=FG, font=("Consolas", 12),
                    relief="flat", wrap="word", padx=14, pady=10)
        sb = tk.Scrollbar(win, command=t.yview)
        t.configure(yscrollcommand=sb.set)
        t.pack(side="left", fill="both", expand=True, padx=(10, 0), pady=(0, 10))
        sb.pack(side="right", fill="y", padx=(0, 10), pady=(0, 10))
        t.insert("1.0", text)
        t.configure(state="disabled")

        def wheel(ev):
            if ev.delta:
                t.yview_scroll(int(-1 * (ev.delta / 120)), "units")
            else:
                t.yview_scroll(1 if ev.num == 4 else -1, "units")
        t.bind("<MouseWheel>", wheel)

    # ---------- прочее ----------
    def toggle(self):
        if self.visible:
            self.root.withdraw()
        else:
            self.root.deiconify()
            self.root.lift()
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
        tk.Label(root, text=f"Не найден файл:\n{GUIDE}\n"
                            "Положи prompter.py рядом с гайдом.",
                 bg=BG, fg="#ff6b6b", font=("Consolas", 13),
                 padx=20, pady=20).pack()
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
