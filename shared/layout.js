/**
 * Раскладка экрана (чистые функции, без обращений к API часов — проверяются тестами в Node).
 *
 * Рабочая область — прямоугольник 0..H по высоте. Если системная полоска сверху скрыта (setStatusBarVisible(false)),
 * H = весь экран, 514 px. Если полоска есть, система сжимает страницу до 450 px (514 - 64). Свою высоту можно задать
 * на телефоне: LuvU613 -> ⚙️ -> «Вид на часах» (приходит в ответе на «sync», поле v.h).
 */
export const FULL_H = 514
export const MIN_H = 300
export const MAX_H = 600

/** Высота рабочей области: целое от MIN_H до MAX_H, иначе весь экран. */
export function cleanH(h) {
  const n = Math.round(+h)
  return n >= MIN_H && n <= MAX_H ? n : FULL_H
}

/** Высота одной из трёх равных строк экрана (очередь / верхний ряд / нижний ряд). */
export function rowH(h) { return Math.floor(h / 3) }

/**
 * Значки очереди (с 1.23.0 один размер для любого числа): 60 px, шаг 64. До 6 штук — один ряд, от 7 до 12 — два ряда ТОГО ЖЕ размера
 * (раньше второй ряд делал значки мельче, 44 px). Верхний ряд стоит на одном и том же месте и при одном ряду, и при двух; второй ряд —
 * ровно под ним. Ряды делят очередь поровну (7 — 4 + 3, 12 — 6 + 6), читаются слева направо и сверху вниз.
 * Место для двух рядов (Q_BLOCK) занимает то, что раньше занимала строка баланса 🌸 и верх прежнего блока очереди.
 */
export const Q_SIZE = 71       // 2.20: пять значков в строку по ширине сетки кнопок (380 px): 5×71 + 4×6 = 379 (было 80)
export const Q_STEP = 77       // шаг: зазор между значками 6 px (было 9)
export const Q_SHIFT = 15      // 2.17: линия значков стоит на 15 px ниже верха блока очереди
export const Q_SHOW = 5        // 2.20: на экране видны пять ближайших элементов очереди (было четыре)
export const Q_ONE_MAX = 6
export const Q_VGAP = 4
export const Q_BLOCK = 124                      // высота блока очереди (с 2.17 задана числом, прежняя: два ряда по 60 + 4): от неё зависят места кнопок и зоны нажатия — они не менялись
export const OLD_BLOCK = 90                    // высота прежнего блока очереди (до 1.23.0): от неё зависят зазоры, а значит и места кнопок — кнопки стоят там же
export const BTN = 120                         // сторона кнопки занятия
export const MIN_GAP = 6                       // меньше этого зазор между блоками экрана не сжимается

/** Сколько значков в каждом ряду: [n] или [верхний, нижний]. */
export function queueRows(n) {
  if (n <= Q_ONE_MAX) return [n]
  return [Math.ceil(n / 2), Math.floor(n / 2)]
}

/**
 * Места значков очереди по порядку: [{ x, y, s }] (s — размер значка, всегда Q_SIZE). cx — середина экрана по горизонтали,
 * qTop — верх блока очереди высотой Q_BLOCK. Верхний ряд стоит у самого верха блока, второй (если он нужен) — под ним.
 */
export function queuePlaces(n, cx, qTop) {
  const out = []
  if (n <= 0) return out
  const rows = queueRows(n)
  for (let r = 0; r < rows.length; r++) {
    const x0 = queueX0(rows[r], cx, Q_SIZE, Q_STEP)
    for (let j = 0; j < rows[r]; j++) out.push({ x: x0 + j * Q_STEP, y: qTop + Q_SHIFT + r * (Q_SIZE + Q_VGAP), s: Q_SIZE })
  }
  return out
}

/** x левого значка очереди: n значков с шагом step и размером size стоят по центру cx. */
export function queueX0(n, cx, size, step) {
  const k = n > 0 ? n : 1
  return Math.round(cx - ((k - 1) * step + size) / 2)
}

/** Верх блока высотой block, стоящего по вертикали по центру области высотой h (не выше нуля). */
export function centerTop(h, block) { return Math.max(0, Math.round((h - block) / 2)) }

/** Предел сдвига строки по вертикали (пикселей вверх / вниз от обычного положения). */
export const MAX_OFF = 250

/** Сдвиг строки: целое число пикселей от -MAX_OFF до MAX_OFF, мусор — 0 (как раньше). */
export function cleanOff(n) {
  const v = Math.round(+n)
  return isFinite(v) ? Math.max(-MAX_OFF, Math.min(MAX_OFF, v)) : 0
}

/**
 * Верх предмета высотой size в строке r (0, 1, 2 — три равные трети экрана): по центру своей трети плюс сдвиг off.
 * Предмет не выходит за экран: верх не меньше 0, низ не ниже h.
 */
export function itemY(h, r, size, off) {
  const row = rowH(h)
  const y = row * r + Math.round((row - size) / 2) + cleanOff(off)
  return Math.max(0, Math.min(h - size, y))
}

/**
 * Настройки вида с телефона -> проверенные значения:
 *  h — высота рабочей области, hide — скрыть системную полоску (1 / 0), vib — вибрировать при включённом экране (1 / 0),
 *  y0, y1, y2 — сдвиг трёх строк по вертикали в пикселях (0 — как раньше).
 */
export function cleanView(v) {
  return {
    h: cleanH(v && v.h),
    hide: !v || v.hide === undefined ? 1 : (v.hide ? 1 : 0),
    vib: !v || v.vib === undefined ? 1 : (v.vib ? 1 : 0),
    y0: cleanOff(v && v.y0),
    y1: cleanOff(v && v.y1),
    y2: cleanOff(v && v.y2)
  }
}

/**
 * Три зоны по горизонтали (левая / центр / правая) — как три столбца кнопок занятий. Границы стоят посередине зазоров между столбцами:
 * left — отступ слева, cell — ширина кнопки, gap — зазор. Возвращает [граница 1, граница 2].
 */
export function zoneEdges(left, cell, gap) {
  const half = Math.floor(gap / 2)
  return [left + cell + half, left + 2 * cell + gap + half]
}

/** В какую зону (0 — левая, 1 — центр, 2 — правая) попадает x. */
export function zoneOf(x, edges) {
  return x < edges[0] ? 0 : (x < edges[1] ? 1 : 2)
}

/**
 * Раскладка главного экрана (с версии 1.23.0), сверху вниз: очередь (блок Q_BLOCK — два ряда значков по 60 px), первый ряд кнопок (🧬 💀 🩸),
 * второй ряд кнопок (🏠 🤖 📖). Строки баланса 🌸 больше нет: её место заняла очередь. Кнопки стоят ТАМ ЖЕ, где стояли в 1.22.0
 * (зазоры считаются по прежнему блоку очереди OLD_BLOCK), низ блока очереди — тоже; блок стал выше, поэтому его верх ушёл вверх.
 * Если места не хватает (низкий экран), зазоры очередь-первый ряд и первый-второй ряд сжимаются, но не меньше MIN_GAP.
 * y0 — сдвиг очереди, y1 / y2 — сдвиг первого / второго ряда кнопок (настройки с телефона, 0 — как есть).
 * Возвращает { qTop, b1, b2, qArea: {y, h} }: qArea — область нажатия очереди от самого верха экрана до первого ряда кнопок
 * (три зоны слева / по центру / справа делят её по столбцам кнопок; с 1.24.0 полоски «автостарт» над очередью нет — она стала частью очереди).
 */
export function mainRows(h, y0, y1, y2) {
  const t0 = itemY(h, 0, OLD_BLOCK, 0)
  const o1 = itemY(h, 1, BTN, 0)
  const o2 = itemY(h, 2, BTN, 0)
  let gQ = Math.max(0, Math.floor((o1 - (t0 + OLD_BLOCK)) / 2))   // зазор очередь — первый ряд (как в 1.22.0)
  let gR = Math.max(0, Math.floor((o2 - (o1 + BTN)) / 2))         // зазор первый — второй ряд (как в 1.22.0)
  const bottom = Math.min(h, o2 + BTN)
  const place = () => {
    const b2 = bottom - BTN
    const b1 = b2 - gR - BTN
    const qBot = b1 - gQ
    return { b1: b1, b2: b2, qTop: qBot - Q_BLOCK }
  }
  let p = place()
  for (let guard = 0; guard < 400 && p.qTop < MIN_GAP && (gQ > MIN_GAP || gR > MIN_GAP); guard++) {
    if (gQ >= gR && gQ > MIN_GAP) gQ--
    else if (gR > MIN_GAP) gR--
    else gQ--
    p = place()
  }
  const clampTop = (y, size) => Math.max(0, Math.min(h - size, y))
  const qT = clampTop(p.qTop + cleanOff(y0), Q_BLOCK)
  const r1 = clampTop(p.b1 + cleanOff(y1), BTN)
  const r2 = clampTop(p.b2 + cleanOff(y2), BTN)
  const mid2 = Math.round((qT + Q_BLOCK + r1) / 2)      // граница областей нажатия: очередь / первый ряд кнопок
  return { qTop: qT, b1: r1, b2: r2, qArea: { y: 0, h: Math.max(1, mid2) } }
}

/**
 * Розовый экран занятия: граница между «верхней частью» (очередь или 🔄 и эмодзи занятия) и остальным экраном (цифры). Нажатие выше границы —
 * пятиминутная пауза (зелёный экран), ниже — временная пауза 🩸. Граница стоит посередине между низом блока очереди и верхом цифр
 * (цифры — по центру экрана, digHalf — половина их высоты).
 */
export function ovSplit(h, qTop, digHalf) {
  return Math.round((qTop + Q_BLOCK + (Math.round(h / 2) - digHalf)) / 2)
}

/**
 * Экран настройки длительности (долгое нажатие по центру очереди): сверху три эмодзи одного размера (90 px, с 2.15) — 🌴 (отдых), 🪦 и 🩸 (занятие),
 * над каждой её длительность в минутах, ниже кнопки выбора в три ряда по четыре: 1 2 3 5 / 7 8 9 10 / 20 25 30 35. Всё стоит по центру cx и по вертикали по центру
 * рабочей области (не выше верха экрана, 41 px по странице); если страница невысокая, кнопки выбора уменьшаются (до 56 px), чтобы всё поместилось.
 * Возвращает { valY, valH, valX: [x 🌴, x 🪦, x 🩸], valW, emoY: [y …], emoS: [размер …], emoX: [x …],
 * hiY, hiH, hiX: [x …], hiW, btn — сторона кнопки выбора, num: [{ x, y, w, h } для каждой из двенадцати кнопок] }.
 */
export const SET_BTN = 80      // наибольшая сторона кнопки выбора
export const SET_BTN_MIN = 56  // наименьшая (на невысокой странице)
export const SET_GAP = 8       // зазор между кнопками выбора
export const SET_EMO = 90      // размер всех трёх эмодзи 🌴 🪦 🩸 (картинки o7 / o8 / o2), с 2.15 одинаковый
export const SET_PER_ROW = [4, 4, 4]
export const SET_COL = 116         // шаг между колонками эмодзи (три колонки)
export const SET_COL_W = 104       // ширина колонки: подсветка и значение над эмодзи
export function setRows(h, cx) {
  const valH = 50
  const hiPad = 9
  const fixed = valH + 4 + hiPad + SET_EMO + hiPad + 18
  const nr = SET_PER_ROW.length
  const avail = h - 41 - fixed - 8
  const btn = Math.max(SET_BTN_MIN, Math.min(SET_BTN, Math.floor((avail - (nr - 1) * SET_GAP) / nr)))
  const hc = fixed + nr * btn + (nr - 1) * SET_GAP
  const top = Math.max(41, Math.round((h - hc) / 2))
  const valY = top
  const hiY = valY + valH + 4
  const emoTop = hiY + hiPad
  const row1 = emoTop + SET_EMO + hiPad + 18
  const centers = [cx - SET_COL, cx, cx + SET_COL]   // три колонки: 🌴, 🪦, 🩸
  const emoS = [SET_EMO, SET_EMO, SET_EMO]
  const num = []
  for (let r = 0; r < nr; r++) {
    const n = SET_PER_ROW[r]
    const x0 = Math.round(cx - (n * btn + (n - 1) * SET_GAP) / 2)
    for (let j = 0; j < n; j++) num.push({ x: x0 + j * (btn + SET_GAP), y: row1 + r * (btn + SET_GAP), w: btn, h: btn })
  }
  return {
    valY: valY, valH: valH, valW: SET_COL_W, valX: centers.map((c) => c - SET_COL_W / 2),
    emoY: emoS.map((sz) => emoTop + SET_EMO - sz), emoS: emoS, emoX: centers.map((c, j) => c - emoS[j] / 2),
    hiY: hiY, hiH: SET_EMO + 2 * hiPad, hiW: SET_COL_W, hiX: centers.map((c) => c - SET_COL_W / 2),
    btn: btn, num: num
  }
}

/**
 * Экран «как часто отдыхать» (с 1.29.0; обычное нажатие по левому верхнему углу очереди, когда ничего не идёт): четыре строки-варианта друг под другом
 * (Выкл. / 1 > 🌴 / 2 > 🌴 и четвёртая — три кнопки в ряд Выкл. / 🌴 > 🪦 / 🪦 > 🌴, с 2.10), под ними две кнопки-переключателя «Очереди» и «Моно» рядом, ещё ниже — одна кнопка-переключатель «Начало с 🩸» / «Начало с 🌴»
 * (2.1; на всю ширину, одна строка). Всё стоит по центру cx и по вертикали по центру рабочей области (не выше 41 px по странице).
 * Возвращает { opt: [{ x, y, w, h } для каждой из четырёх строк], lab: [{ x, y, w, h } — подпись «1 >» (у «Выкл.» подпись на самой кнопке)],
 * ico: [{ x, y, s } — значок 🌴 справа от подписи], tz: [{ x, y, w, h, l: { x, y, s } — левый значок, a: { x, y, w, h } — «>», r: { x, y, s } — правый значок } для трёх кнопок четвёртой строки], tog: [{ x, y, w, h } — Очереди, Моно], st: { x, y, w, h } — кнопка «Начало с», stLab: { x, y, w, h } — её подпись «Начало с»,
 * stIco: { x, y, s } — значок (🩸 или 🌴) справа от подписи }.
 */
export const REST_W = 300         // ширина строки-варианта (и двух переключателей вместе, и кнопки «Начало с»)
export const REST_H = 58          // высота строки и переключателя
export const REST_GAP = 8         // зазор между строками и между переключателями
export const REST_ICON = 48       // размер значка в строке
export const REST_TZ_ICON = 28    // размер значков в кнопках пары (🌴 > 🪦)
export const REST_TZ_ARROW = 24   // ширина «>» между ними
export function restRows(h, cx) {
  const hc = 6 * REST_H + 3 * REST_GAP + 18 + REST_GAP
  const top = Math.max(41, Math.round((h - hc) / 2))
  const x = Math.round(cx - REST_W / 2)
  const opt = []
  const lab = []
  const ico = []
  const labW = 76
  const sx = Math.round(cx - (labW + 6 + REST_ICON) / 2)   // «1 >» и 🌴 вместе стоят по центру строки
  for (let k = 0; k < 4; k++) {
    const y = top + k * (REST_H + REST_GAP)
    opt.push({ x: x, y: y, w: REST_W, h: REST_H })
    lab.push({ x: sx, y: y, w: labW, h: REST_H })
    ico.push({ x: sx + labW + 6, y: y + Math.round((REST_H - REST_ICON) / 2), s: REST_ICON })
  }
  const ty = top + 4 * (REST_H + REST_GAP) + 10
  const tw = Math.round((REST_W - REST_GAP) / 2)
  const tog = [{ x: x, y: ty, w: tw, h: REST_H }, { x: x + tw + REST_GAP, y: ty, w: REST_W - tw - REST_GAP, h: REST_H }]
  const sy = ty + REST_H + REST_GAP
  // строка пары отдыха и 🪦 (четвёртая строка): три кнопки рядом — Выкл. / 🌴 > 🪦 / 🪦 > 🌴; в двух последних внутри две картинки по краям и «>» между ними
  const tzGap = 6
  const tzW = Math.floor((REST_W - 2 * tzGap) / 3)
  const tzY = top + 3 * (REST_H + REST_GAP)
  const tz = []
  for (let j = 0; j < 3; j++) {
    const bx = x + j * (tzW + tzGap)
    const ix = bx + Math.round((tzW - (2 * REST_TZ_ICON + REST_TZ_ARROW)) / 2)
    tz.push({ x: bx, y: tzY, w: tzW, h: REST_H, l: { x: ix, y: tzY + Math.round((REST_H - REST_TZ_ICON) / 2), s: REST_TZ_ICON }, a: { x: ix + REST_TZ_ICON, y: tzY, w: REST_TZ_ARROW, h: REST_H }, r: { x: ix + REST_TZ_ICON + REST_TZ_ARROW, y: tzY + Math.round((REST_H - REST_TZ_ICON) / 2), s: REST_TZ_ICON } })
  }
  const stLabW = 150
  const ssx = Math.round(cx - (stLabW + 8 + REST_ICON) / 2)   // «Начало с» и значок вместе стоят по центру кнопки
  return {
    opt: opt, lab: lab, ico: ico, tog: tog, tz: tz,
    st: { x: x, y: sy, w: REST_W, h: REST_H },
    stLab: { x: ssx, y: sy, w: stLabW, h: REST_H },
    stIco: { x: ssx + stLabW + 8, y: sy + Math.round((REST_H - REST_ICON) / 2), s: REST_ICON }
  }
}
