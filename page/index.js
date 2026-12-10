/**
 * Таймеры занятий (6 штук, 2×3: 🧬 💀 🩸 / 🏠 🤖 📖) и очередь занятий сверху, розовый экран идущего занятия и зелёная пятиминутная пауза.
 * ОЧЕРЕДЬ (2.18) зашита в приложение: ежедневная очередь (core.DAILY: 📖🏠🧬💀🩸), пять занятий; каждый день после 0:00 появляется заново, выполненная исчезает до завтра.
 * Вводить, сохранять и удалять очереди нельзя. Обычное нажатие на занятие запускает бесконечное чередование этого занятия и 🩸 (для 🩸 — 🩸🩸…; после удаления очереди справа долгим нажатием возвращается обычная).
 * Подробности логики — в shared/core.js, места на экране — в shared/layout.js. Свайпов в приложении нет: всё управляется нажатиями.
 * Экран сверху вниз (области нажатия):
 *      1 2 3                 очередь занятий (шесть значков одного размера, 60 px): три зоны от самого верха экрана — слева / по центру / справа
 *                            (границы по столбцам кнопок, x = 133 и 263)
 *      🧬 💀 🩸              первый ряд кнопок занятий
 *      🏠 🤖 📖              второй ряд кнопок занятий
 *  Все области нажатия — три зоны очереди и шесть кнопок занятий.
 *  - ОЧЕРЕДЬ (2.15): ОБЫЧНОЕ нажатие в любом месте очереди (когда ничего не идёт) — АВТОСТАРТ очереди. ДОЛГИЕ: слева — экран «как часто отдыхать»,
 *    по центру — экран настройки длительности (🌴, 🪦, 🩸), справа — удалить очередь чередования. Длинного отдыха (большая 🌴) больше нет.
 *  - Кнопки занятий: ДОЛГОЕ нажатие — запуск занятия (моно-секундомер, весь экран розовый), идущее занятие останавливается нажатием; запуск другого занятия останавливает прежнее
 *    (на телефон уходит пройденное время). Обычное нажатие на кнопку, пока ничего не идёт, ставит очередь чередования этого занятия и 🩸 (без запуска).
 *  - РОЗОВЫЙ ЭКРАН (идёт занятие). Цифры мм:сс, над ними очередь (или 🔄 и эмодзи занятия), под ними эмодзи занятия. Нажатие на ЦИФРЫ — временная пауза 🩸 (повторное
 *    нажатие возвращает занятие). Нажатие на ВЕРХНЮЮ ЧАСТЬ (там, где очередь или 🔄 и эмодзи) — ПЯТИМИНУТНАЯ ПАУЗА: весь экран зелёный, белые цифры 05:00 -> 00:00.
 *    Нажатие на зелёный экран — вернуться к занятию раньше срока; когда пять минут прошли — вибрация, занятие продолжается само с того же места. Долгое нажатие на
 *    любой цветной экран — остановка совсем.
 *  - Автостарт: запускается занятие, которое стоит в очереди первым; когда оно закончится, — следующее и так до конца очереди (и при
 *    погасшем экране). Остановка занятия автостарт выключает, остаток очереди остаётся, следующий запуск продолжит с него.
 *  - Вибрация в режимах: короткая — выбор на экранах настроек / пауза; длиннее — вход на экран настройки и выход.
 *  - Приложение можно закрыть кнопкой часов (на циферблат): таймеры и автостарт продолжают работать (всё считается по меткам времени, будильники
 *    будят службу и приложение в моменты окончания). Свайпы по-прежнему ничего не делают.
 *  - Системная полоска сверху (название и время, 64 px) скрывается (setStatusBarVisible), прокрутка страницы заблокирована
 *    (setScrollLock): весь экран 432×514 — рабочий, ничего не обрезается и не «тянется». Высоту рабочей области и показ полоски
 *    можно поменять на телефоне (поле v в ответе на sync); сохранённые настройки вида остаются в силе.
 *  - Очередь по центру экрана (по CX). Вибрация: при погасшем экране вибрирует служба будильника (app-service/alarm.js),
 *    при включённом — страница (одна длинная сцена).
 */
import { BasePage } from '@zeppos/zml/base-page'
import { createWidget, deleteWidget, getTextLayout, widget, prop, align, text_style, setStatusBarVisible } from '@zos/ui'
import { setScrollLock } from '@zos/page'
import { replace } from '@zos/router'
import { getDeviceInfo } from '@zos/device'
import { Vibrator, VIBRATOR_SCENE_DURATION_LONG } from '@zos/sensor'
import * as sensor from '@zos/sensor'
import { setPageBrightTime, pauseDropWristScreenOff, setWakeUpRelaunch } from '@zos/display'
import { LocalStorage } from '@zos/storage'
import * as inter from '@zos/interaction'
import { set as alarmSet, cancel as alarmCancel } from '@zos/alarm'
import * as core from '../shared/core'
import * as lay from '../shared/layout'
import * as share from '../shared/share'
import * as T from '../shared/tasks'          // 2.23: задачи из «Задач 2» (очередь с телефона) внутри экрана моно-занятия
import * as tlay from '../shared/tlayout'

const SEND_GAP = 15000        // как часто повторять отправку неподтверждённого события
const USE_ALARM = true        // будить приложение будильником, когда промежуток заканчивается при погасшем экране
const KEEP_AWAKE = true       // пока что-то идёт, не гасить экран
// Поля экрана (в координатах 432 px по ширине). Высоту рабочей области лучше менять на телефоне (⚙️ -> «Вид на часах»).
const SCREEN_W = 432
const LEFT = 8                // отступ слева
// размеры и места значков очереди (один ряд до 6 штук, два ряда до 12) — в shared/layout.js
const CELL = 120
const GAP = 10
const ZE = lay.zoneEdges(LEFT, CELL, GAP)   // границы левой / средней / правой зоны экрана (x = 133 и 263)
const QFULL = core.QUEUE_MAX  // сколько занятий помещается в очередь (12)
const Q2_SHIFT = 0            // сдвиг очереди из двух рядов по вертикали, px (минус — выше, плюс — ниже); один ряд не двигается
const SWIPE_EXIT_IDLE = false // true — когда ничего не идёт, свайп вправо выходит из приложения (как у обычных приложений часов)
// Горизонтальный центр видимой области: середина сетки (LEFT + 380/2). Цветные экраны и очередь центруются по нему.
// Если время или сердечки «съезжают» вправо/влево — меняйте это число.
const CX = 198
const OV_W = CX * 2           // ширина части цветного экрана с цифрами (остаток справа — полоса того же цвета)
const WHITE = 0xffffff
const BLACK = 0x000000
const BTN_BLACK = 0x050505
const RED = 0xff4517
const GREEN = 0x3bf76d
const GRAY = 0x8c8c8c
// зелёная пауза на пять минут: весь экран зелёный, цифры белые
// розовый экран идущего занятия и зелёный экран пятиминутной паузы (на весь экран, цифры белые)
const PINK = 0xffbfe1
const OV_FG = { g: WHITE, a: WHITE, t: WHITE, c: WHITE }
const OV_BG = { g: GREEN, a: PINK, t: 0x000000, c: GREEN }   // g — зелёный (пауза, отдых), a — розовый (идёт занятие), t — чёрный (🪦), c — зелёный таймер 🏕️ (60 минут)
const OV_ICON = 90          // эмодзи занятия под цифрами на розовом экране (в полтора раза крупнее значка очереди, картинки o0..o5)
const OV_DIG_HALF = 40      // половина высоты цифр таймера (текст 110 px): от середины экрана до их нижнего края
const OV_KINDS = ['g', 'a', 't', 'c']
const LOOP_IMG = core.COUNT   // номер значка 🔄 среди картинок очереди (q6.png)
const PALM_IMG = core.COUNT + 1   // номер значка 🌴 (отдых) среди картинок очереди (q7.png)
const CAMP_IMG = core.COUNT + 2   // номер значка 🏕️ среди картинок очереди (q8.png): стоят в строке очереди, когда ежедневной очереди нет (2.22)
// 🌴: o7.png — под цифрами на зелёном экране отдыха и на экране настройки длительности, r7.png — в строках экрана «как часто отдыхать»
const SET_DARK = 0x262626     // кнопки выбора длительности (не выбранные)
const SET_HI = 0x2e2e2e       // подсветка выбранной эмодзи на экране настройки

// эмодзи занятий в порядке картинок i0..i5 / q0..q5 / o0..o5 (🧬 💀 🩸 🏠 🤖 📖); q6 — 🔄; приложение-трекер на телефоне по эмодзи понимает занятие
const EMOJI = core.EMOJI

// Хранилище: если часы его не дают (нет разрешения и т.п.), работаем в памяти и показываем причину на экране
let ls = null
const mem = {}
const store = {
  err: '',   // причина последней неудачной записи (пусто, если последняя запись прошла)
  getItem(k, d) {
    try { if (ls) { const v = ls.getItem(k, d); return v === undefined || v === null ? d : v } } catch (e) { fail('getItem ' + e) }
    return k in mem ? mem[k] : d
  },
  /** Записать. Возвращает true, если запись дошла до хранилища часов (ошибка — false, причина в store.err). quiet — не показывать красный экран ошибки (его пишет сам вызывающий). */
  setItem(k, v, quiet) {
    mem[k] = v
    store.err = ''
    if (!ls) { store.err = 'хранилище часов недоступно'; return false }
    try { ls.setItem(k, v); return true } catch (e) {
      store.err = String(e).slice(0, 40)
      if (!quiet) fail('setItem ' + k + ' ' + e)
      return false
    }
  }
}

// Ошибки показываем на экране (а не оставляем чёрный экран): без этого на часах их не увидеть
let failed = 0
function fail(msg) {
  failed++
  try { jlog('ОШИБКА ' + String(msg).slice(0, 60)) } catch (e) { /* не критично */ }
  if (failed > 3) return
  try {
    createWidget(widget.FILL_RECT, { x: 0, y: 0, w: 432, h: 514, color: 0x300000 })
    createWidget(widget.TEXT, {
      x: 12, y: 12 + (failed - 1) * 150, w: 408, h: 140, color: 0xffffff, text_size: 22,
      align_h: align.LEFT, align_v: align.TOP, text_style: text_style.WRAP, text: 'Ошибка ' + failed + ': ' + String(msg).slice(0, 160)
    })
  } catch (e) { /* больше показать нечем */ }
}
function guard(name, f) {
  try { return f() } catch (e) { fail(name + ': ' + e); return undefined }
}

// ---------- Журнал (2.5, с 2.8 — обычный постраничный). Последние записи хранятся в памяти часов и переживают перезагрузку. Запись с «…» на конце — «начали делать»; если дело
// дошло до конца, следом идёт запись о том, что закончили. Если часы перезагрузились посреди дела, последней в журнале останется запись с «…»: при следующем запуске журнал
// покажется сам. Записи с «ОШИБКА» красные. Открыть: свайп вправо на главном экране или долгое нажатие между кнопками занятий (вне ввода очереди). Страницы листаются
// обычным нажатием (сначала самые новые, потом старее и по кругу), выход — долгое нажатие.
const JR_MAX = 80
let jr = []             // записи журнала: «чч:мм:сс что делали»
let jrCrash = false     // прошлый раз оборвалось посреди дела (последняя запись с «…»)
let jrW = null          // виджеты экрана журнала (создаются при первом показе)
let jrOn = false
let jrWriteFail = false // журнал уже сообщил, что не пишется в память (один раз)
function jlog(msg, open) {
  try {
    const d = new Date()
    const two = (n) => (n < 10 ? '0' : '') + n
    jr.push(two(d.getHours()) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds()) + ' ' + String(msg).slice(0, 100) + (open ? ' …' : ''))
    if (jr.length > JR_MAX) jr = jr.slice(jr.length - JR_MAX)
    // quiet: ошибка записи самого журнала не должна снова звать журнал (раньше так могло зациклиться)
    if (!store.setItem('jrn', JSON.stringify(jr), true) && !jrWriteFail) {
      jrWriteFail = true
      jr.push('ОШИБКА журнал не пишется в память: ' + store.err)
    }
  } catch (e) { /* журнал не должен ломать приложение */ }
}

let ST = null          // состояние (хранится): таймеры, очередь занятий, неотправленные события
let view = 'main'      // 'main' — занятия и очередь, 'ov' — розовый (занятие) или зелёный (пауза / отдых 🌴) экран на весь экран, 'set' — настройка длительности, 'rest' — как часто отдыхать
let vib = null
let inflight = false
let inflightAt = 0
let syncing = false
let syncAt = 0
let timer = null
let ticks = 0
let lpAt = 0           // когда сработало долгое нажатие (чтобы отпускание пальца не считалось обычным нажатием)
let shown = []         // для каждого квадрата: показана ли кнопка идущего таймера
let lastLabel = []
let lastOv = ''
let lastQ = ''
let idle = []
let runb = []
let qb = []            // qb[k][e] — значок очереди: место k (до 12), эмодзи e (у каждой пары своя кнопка с готовой картинкой; e = 6 — 🔄)
let qCx = []           // середина каждого стоящего на экране значка по x (нужно, чтобы понять, в какой зоне значок)
let zb = []            // три невидимые (чёрные) кнопки-зоны очереди: левая / центр / правая
let areaBtn = null     // чёрный фон области занятий: долгое нажатие по любому месту области (вне кнопок) открывает журнал
let lpZone = -1        // в какой зоне очереди было долгое нажатие и когда (отпускание пальца не должно считаться коротким нажатием по этой зоне)
let lpZoneAt = 0
let SW = null          // виджеты экрана настройки длительности (view 'set')
let RW = null          // виджеты экрана «как часто отдыхать» (view 'rest')
let setSel = 'w'       // что настраивается: 'w' — занятие 🩸, 'r' — отдых 🌴, 'z' — 🪦
let lpCell = -1        // на какой кнопке занятия было долгое нажатие и когда (отпускание пальца не должно считаться нажатием)
let lpCellAt = 0
let me = null          // страница (нужна обработчикам жестов)
let ov = { g: null, a: null, t: null, c: null }     // цветные экраны на весь экран: g — зелёный (пауза, отдых), a — розовый (занятие), t — чёрный (🪦): кнопка с цифрами
let ovS = { g: null, a: null, t: null, c: null }    // и полоса справа от цифр (чтобы цвет закрывал весь экран)
let ovHi = null        // верхняя часть розового экрана (того же цвета, поверх него): нажатие — зелёная пауза на пять минут
let ovPalm = null      // 🌴 под цифрами на зелёном экране отдыха из очереди (o7.png, как значок занятия на розовом)
let ovCamp = null      // 🏕️ под цифрами на зелёном экране таймера 🏕️ (o9.png)
let ovTomb = null      // 🪦 под цифрами на чёрном экране (o8.png)
let ovLoT = null       // низ чёрного экрана 🪦: нажатие — перейти к следующему (как низ зелёного)
let ovLoG = null       // низ зелёного экрана отдыха (всё, что под цифрами, с пальмой): нажатие — прервать отдых досрочно
let ovBot = []         // ovBot[e] — эмодзи идущего занятия под цифрами на розовом экране (картинка, нажатия проходят сквозь неё)
let lastOvI = ''
let ovShownKind = ''   // какой цветной экран сейчас показан (при смене розового на зелёный и обратно экран перекладывается)
let launch = ''        // с каким параметром открыта страница ('alarm' — разбудил будильник)
let G = null           // геометрия
let L = null           // места главного экрана (lay.mainRows): очередь, два ряда кнопок и области нажатия
let LV = { h: 0, hide: 1, vib: 1, y0: 0, y1: 0, y2: 0 }   // вид с телефона: h — высота рабочей области (0 — по размеру экрана), hide — скрыть полоску сверху,
                       // vib — вибрировать при включённом экране, y0/y1/y2 — сдвиг строк (очередь / 🧬💀🩸 / 🏠🤖📖) по вертикали, px
// Положение экрана. Система считает верхние 64 px «полоской» (она скрыта, но страница всё равно начинается ниже), поэтому из 514 px
// на экране видны только 450: нижние 64 обрезаются. Два способа:
//  LIFT = 0  — рабочая высота 450 (всё помещается, верхние 64 px пустые). Проверенный вариант.
//  LIFT = 64 — рабочая высота 514, всё поднято на 64 px вверх (y < 0), чтобы занять и верхние 64 px. Пробный вариант: если часы не рисуют
//              и не принимают нажатия выше начала страницы, верх экрана будет обрезан — тогда вернуть 0.
//
// ===== ВОТ ЭТО ЧИСЛО МЕНЯТЬ, ЧТОБЫ ДВИГАТЬ ВЕСЬ ЭКРАН ПО ВЕРТИКАЛИ =====
// DOWN — на сколько пикселей опустить весь экран от полностью поднятого положения (LIFT = 64).
//   Сверху обрезано — ставьте БОЛЬШЕ (опускает экран вниз). Обрезано снизу — ставьте МЕНЬШЕ (поднимает вверх).
//   0 — как в v16.1-lift64 (поднято на все 64 px), 64 — как обычный архив (LIFT = 0, рабочая высота 450). Допустимо от 0 до 64.
const DOWN = 33
const LIFT = 64 - DOWN
const WORK_H = 450
const DY = -LIFT
let layV = 0           // счётчик перекладок экрана (чтобы очередь перерисовалась на новых местах)

// ---------- 2.23: задачи на экране моно-занятия ----------
// Моно-занятие (запуск обычным нажатием на кнопку занятия, не очередь) — особый розовый экран: сверху (две верхние строки сетки «Задач 2») цифры секундомера на розовом,
// снизу (три нижние строки сетки) три первые задачи вкладки очереди, которая соответствует занятию (core.tabOf = та же вкладка, что раньше открывала отдельное приложение «Задачи 2»).
// Короткое нажатие в любом месте ничего не делает. Долгое по розовому — остановка занятия, долгое по строке задачи — задача выполнена.
// Всё остальное (очередь чередования, зелёный / чёрный экраны, 🌴 🏕️ 🪦) — как в 2.22. Код задач перенесён из «Задач 2» 1.0.10 как есть, имена с префиксом tk.
const TK_DX = -23            // сдвиг списка задач по горизонтали (тот же, что был в «Задачах 2»: SHIFT_X)
const TK_SYNC_RETRY = 15000  // если телефон не ответил — через сколько повторить запрос вкладки, мс
const TK_SEND_GAP = 15000    // как часто повторять отправку неподтверждённого «задача выполнена», мс
const PM_TOP = 38            // верхняя полоска розового (выше списка задач), px: цифры стоят по центру между ней и белой линией над задачами
let inMono = false           // сейчас показан экран моно-занятия с задачами
let pm = null                // виджеты розовой части этого экрана: { top, main, strip }
let TK = null                // состояние задач (хранится под ключом 'tk'): задачи с телефона, неподтверждённые завершения
let tkDyn = []               // виджеты задач на экране (удаляются и создаются заново при любой перерисовке)
let tkMsg = null             // надпись, когда задач нет
let tkInflight = false
let tkInflightAt = 0
let tkSynced = false         // список с телефона уже приходил в это открытие
let tkLinkFail = false       // последний запрос к телефону не удался
let tkSeq = 0                // номер последнего запроса вкладки: ответ на более ранний не применяется
let tkRetry = 0              // когда можно повторить неудавшийся запрос (мс)
let tkListTab = -1           // вкладка, которой принадлежит список, лежащий в TK.tasks (-1 — неизвестно)
const tkWrap = {}            // текст -> строки (одна или две)

function cur() { return ST }

let pubTab = -1          // какая вкладка «Задач 2» уже записана в общее хранилище (-1 — ещё ничего не писали в это открытие)

/** Отдать приложению «Задачи 2» текущую вкладку (2.18): по занятию, которое идёт сейчас. Пишется только при смене (и один раз при каждом открытии). */
function publishTab() {
  try {
    const t = core.tabOf(ST)
    if (t === pubTab) return
    pubTab = t
    share.publish(t, Date.now())
  } catch (e) { /* общее хранилище недоступно — «Таймер» работает как раньше */ }
}

function save() {
  try {
    store.setItem('st', JSON.stringify(ST))
  } catch (e) { /* без сохранения продолжаем работать */ }
  publishTab()   // любое изменение состояния (занятие началось, кончилось, остановлено) проходит через save()
}

/** Команда вибромотору. Возвращает 'ok' или 'E:причина'. */
function vibrate(mode) {
  try {
    if (!vib) vib = new Vibrator()
    vib.start({ mode: mode })
    return 'ok'
  } catch (e) {
    try { vib.setMode({ mode: mode }); vib.start(); return 'ok2' } catch (e2) { return 'E:' + String(e2).slice(0, 24) }
  }
}

/** Вибрация страницы (экран включён): одна длинная сцена, как в версии 10. Если на телефоне выключено — молчим.
 *  При погасшем экране вибрирует служба будильника (app-service/alarm.js) — её этот переключатель не касается. */
function signalHour() {
  if (!LV.vib) return
  vibrate(VIBRATOR_SCENE_DURATION_LONG)
}

/** Короткий отклик в режимах очереди: 'tick' — добавлено занятие / загружена очередь, 'mode' — вход, выход, сохранение, случайная, удаление.
 *  Если нужной вибрации в системе нет или на телефоне выключена вибрация часов — молчим. */
function feedback(kind) {
  if (!LV.vib) return
  const m = kind === 'tick' ? sensor.VIBRATOR_SCENE_SHORT_LIGHT : sensor.VIBRATOR_SCENE_DURATION
  if (m === undefined) return
  vibrate(m)
}

/** Системная полоска сверху и прокрутка: полоска скрыта (если телефон не сказал иначе), прокрутка заблокирована. */
function applyBar() {
  try { setStatusBarVisible(!LV.hide) } catch (e) { /* не квадратный экран — полоски нет */ }
  try { setScrollLock({ lock: true }) } catch (e) { /* не критично */ }
}

function loadView() {
  try {
    const raw = store.getItem('vw', '')
    if (raw) LV = lay.cleanView(JSON.parse(raw))
  } catch (e) { /* вид по умолчанию: весь экран, полоска скрыта */ }
}

function geometry() {
  const base = LIFT ? lay.FULL_H : WORK_H
  let h = base
  try {
    const d = getDeviceInfo()
    if (d && d.height > 0) h = Math.min(d.height, base)
  } catch (e) { /* значения по умолчанию */ }
  if (LV.h > 0) h = LV.h   // высоту задал телефон (⚙️ -> «Вид на часах»)
  // ширина всегда 432 (designWidth приложения): реальная ширина экрана могла быть больше и уводила сетку за край
  L = lay.mainRows(h, LV.y0, LV.y1, LV.y2)
  return { w: SCREEN_W, h: h, cell: CELL, font: Math.round(CELL * 0.5) }
}

/** Кнопка занятия i: ряд 0 — первый ряд кнопок (🧬 💀 🩸), ряд 1 — второй (🏠 🤖 📖); места — lay.mainRows. */
function cellXY(i) {
  const c = i % 3
  const r = Math.floor(i / 3)
  return { x: LEFT + c * (CELL + GAP), y: r === 0 ? L.b1 : L.b2 }
}

/** Область занятий: прямоугольник, в который вписаны все шесть кнопок (на ней долгое нажатие открывает журнал). */
function listArea() {
  let y0 = 1e9
  let y1 = 0
  for (let i = 0; i < core.COUNT; i++) { const p = cellXY(i); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y + G.cell) }
  return { x: LEFT, y: y0, w: 3 * CELL + 2 * GAP, h: y1 - y0 }
}

/** Зона очереди (0 — левая, 1 — центр, 2 — правая): от верха очереди до первого ряда кнопок, по столбцам кнопок. */
function zoneRect(c) {
  const a = c === 0 ? 0 : ZE[c - 1]
  const b = c === 2 ? G.w : ZE[c]
  return { x: a, y: L.qArea.y, w: b - a, h: L.qArea.h }
}

/** Граница верхней части розового экрана: нажатие выше неё (очередь или 🔄 и эмодзи занятия) — зелёная пауза на пять минут, ниже (цифры) — пауза 🩸. */
function ovSplitY() { return lay.ovSplit(G.h, L.qTop, OV_DIG_HALF) }

/** Верх нижней части зелёного экрана отдыха: под цифрами (там пальма) — нажатие прерывает отдых досрочно. */
function ovLowY() { return Math.round(G.h / 2) + OV_DIG_HALF }


function setBtn(b, x, y, w, h, text, color) {
  try { b.setProperty(prop.MORE, { x: x, y: y + DY, w: w, h: h, text: text, color: color }) } catch (e) { /* не критично */ }
}

function setVisible(b, v) {
  try { if (b) b.setProperty(prop.VISIBLE, v) } catch (e) { /* не критично */ }
}

/** Переставить кнопку (картинку не трогаем: её часы не обновляют). */
function moveBtn(b, x, y, w, h) {
  try { if (b) b.setProperty(prop.MORE, { x: x, y: y + DY, w: w, h: h }) } catch (e) { /* не критично */ }
}

/** Очередь, которую сейчас показываем: текущая (остаток зашитой очереди; закончилась — уже следующая). */
function shownQueue() {
  // 2.17: на экране до пяти ближайших элементов (сама очередь и счёт отдыха по-прежнему идут по шести)
  if (view === 'ov' && inMono) return []                        // 2.23: экран моно-занятия — вверху цифры, значков очереди (🔄 и эмодзи) нет
  if (view === 'ov') return core.withRest(ST, core.ovTop(ST)).slice(0, lay.Q_SHOW)   // розовый экран: остаток очереди (с 🌴 там, где будет отдых) либо 🔄 и эмодзи моно-занятия
  const q = core.withRest(ST, ST.queue).slice(0, lay.Q_SHOW)   // главный экран: очередь с 🌴 там, где будет отдых
  if (q.length) return q                                        // ежедневная очередь идёт (или чередование) — она поверх 🏕️
  const c = []                                                  // очередь на сегодня выполнена: накопленные 🏕️ (не больше пяти, до 0:00 следующего дня; нет ни одной — пусто)
  for (let k = 0; k < Math.min(ST.cs || 0, core.CAMP_MAX); k++) c.push(core.CAMP)
  return c
}

/** Значки очереди (на главном экране и над цифрами на розовом): все одного размера (60 px), до 6 — один ряд, 7–12 — два ряда (места считает shared/layout.js).
 *  Картинку на кнопке менять нельзя (часы её не обновляют — все значки были бы одинаковыми), поэтому у каждого места есть по кнопке на каждое эмодзи,
 *  а показывается одна. */
function renderQueue() {
  const items = shownQueue()
  const key = view + '|' + items.join(',') + '|' + layV
  if (key === lastQ) return
  lastQ = key
  const vis = []
  for (let k = 0; k < items.length && vis.length < QFULL; k++) {
    const idx = items[k] === core.LOOP ? LOOP_IMG : (items[k] === core.PALM ? PALM_IMG : (items[k] === core.CAMP ? CAMP_IMG : EMOJI.indexOf(items[k])))   // 🔄 — q6.png, 🌴 — q7.png, 🏕️ — q8.png
    if (idx >= 0) vis.push(idx)
  }
  const places = lay.queuePlaces(vis.length, CX, L.qTop)
  qCx = []
  for (let j = 0; j < places.length; j++) qCx.push(places[j].x + places[j].s / 2)
  for (let j = 0; j < QFULL; j++) {
    for (let e = 0; e <= CAMP_IMG; e++) {
      const on = (view === 'main' || view === 'ov') && j < vis.length && e === vis[j]
      const b = qb[j] && qb[j][e]
      if (on) {
        const pl = places[j]
        moveBtn(b, pl.x, pl.y, pl.s, pl.s)
      }
      setVisible(b, on)
    }
  }
}

/** Переключить экран: показать нужные виджеты, остальные спрятать. */
const APP_VER = '2.23'
const JR_LINES = 11        // строк на экране журнала: заголовок и десять строк записей
const JR_COLS = 40         // знаков в строке экрана: длинная запись переносится на следующие строки
const JR_RED = 0xff6b6b    // цвет записей об ошибках
let jrPage = 0             // страница журнала: 0 — самые новые записи, дальше старее
let jrOpenAt = 0           // когда открыли журнал (отпускание пальца после долгого нажатия не должно листать страницу)

/** Запись журнала → строки экрана (длинная переносится, продолжение с отступом; не больше трёх строк). */
function jrWrap(entry) {
  const out = []
  let t = String(entry).slice(0, 3 * JR_COLS - 4)
  let first = true
  while (t.length > 0) {
    const w = first ? JR_COLS : JR_COLS - 2
    if (t.length <= w) { out.push((first ? '' : '  ') + t); break }
    let cut = t.lastIndexOf(' ', w)
    if (cut < w / 2) cut = w
    out.push((first ? '' : '  ') + t.slice(0, cut))
    t = t.slice(cut).replace(/^ +/, '')
    first = false
  }
  return out.length ? out : ['']
}

/** Записи журнала → страницы по [per] строк. Страница 0 — самые новые записи; запись целиком на одной странице; внутри страницы старые сверху, новые снизу. */
function jrPages(entries, per) {
  const pages = []
  let page = []
  for (let k = entries.length - 1; k >= 0; k--) {
    const err = /ОШИБКА|НЕ сохранена/.test(String(entries[k]))
    const rows = jrWrap(entries[k]).map((t) => ({ t: t, err: err }))
    if (page.length && page.length + rows.length > per) { pages.push(page); page = [] }
    page = rows.concat(page)
  }
  if (page.length || !pages.length) pages.push(page)
  return pages
}

/** Нарисовать текущую страницу журнала. */
function renderJournal() {
  if (!jrW) return
  const h = Math.floor(G.h / JR_LINES)
  const pages = jrPages(jr, JR_LINES - 1)
  if (jrPage >= pages.length) jrPage = 0
  const page = pages[jrPage]
  const head = 'Журнал ' + APP_VER + '  ' + (jrPage + 1) + '/' + pages.length + ' (долго — выход)'
  for (let k = 0; k < JR_LINES; k++) {
    moveBtn(jrW.lines[k], 0, k * h, G.w, h)
    const row = k === 0 ? { t: head, err: false } : page[k - 1]
    setBtn(jrW.lines[k], 0, k * h, G.w, h, row ? row.t : '', k === 0 ? 0xffd27a : (row && row.err ? JR_RED : WHITE))
  }
}

/** Нажатие в журнале — следующая (более старая) страница, после последней снова самая новая. */
function nextJournalPage() {
  if (!jrOn || Date.now() - jrOpenAt < 700) return
  jrPage++
  renderJournal()
}

/** Показать журнал на весь экран: заголовок с номером страницы и десять строк. Нажатие — следующая страница, долгое нажатие или свайп вправо — выход. */
function showJournal() {
  if (jrOn) return
  if (!jrW) {
    jrW = { lines: [] }
    const h = Math.floor(G.h / JR_LINES)
    const next = () => { guard('журнал: страница', () => nextJournalPage()) }
    const close = () => { guard('закрыть журнал', () => hideJournal()) }
    for (let k = 0; k < JR_LINES; k++) {
      jrW.lines.push(createWidget(widget.BUTTON, { x: 0, y: k * h + DY, w: G.w, h: h, text: '', text_size: 18, color: WHITE, normal_color: 0x101010, press_color: 0x202020, radius: 0, click_func: next, longpress_func: close }))
    }
  }
  jrPage = 0
  jrOpenAt = Date.now()
  renderJournal()
  for (let k = 0; k < JR_LINES; k++) setVisible(jrW.lines[k], true)
  jrOn = true
  tkClear()   // 2.23: задачи не должны лежать поверх журнала
}

function hideJournal() {
  if (!jrW) return
  for (let k = 0; k < jrW.lines.length; k++) setVisible(jrW.lines[k], false)
  jrOn = false
  if (inMono) guard('задачи', tkRedraw)   // журнал закрыт — задачи снова рисуются (пока он был открыт, не рисовались, чтобы не лечь поверх)
}

function enterView(v) {
  view = v
  jlog('экран ' + v)
  const wasMono = inMono
  inMono = v === 'ov' && monoMode()
  setVisible(areaBtn, v === 'main')
  for (let i = 0; i < core.COUNT; i++) { setVisible(idle[i], false); setVisible(runb[i], false) }
  shown = []
  lastLabel = []
  lastOv = ''
  lastQ = ''
  renderQueue()
  for (let c = 0; c < zb.length; c++) setVisible(zb[c], v === 'main')
  const k = v === 'ov' ? core.overlayKind(cur()) : ''
  ovShownKind = k
  lastOvI = ''
  for (const c of OV_KINDS) { const on = k === c && !(c === 'a' && inMono); setVisible(ov[c], on); setVisible(ovS[c], on) }   // моно-экран с задачами рисуют свои виджеты (pm)
  setVisible(ovHi, k === 'a' && !inMono)
  if (pm) { setVisible(pm.top, inMono); setVisible(pm.main, inMono); setVisible(pm.strip, inMono) }
  renderOvIcons()
  renderSet()
  renderRest()
  if (inMono && !wasMono) me.tkOpen()
  else if (inMono) tkRedraw()
  else if (wasMono) tkClear()
}

/** Идёт моно-занятие (секундомер) на розовом экране: тут и показываются задачи. */
function monoMode() { return core.overlayKind(cur()) === 'a' && core.monoRunning(cur()) && !cur().hold }   // hold — временная пауза 🩸 внутри занятия: там экран прежний (нажатие возвращает)

/** Перерисовать то, что поменялось. */
function render(now) {
  const st = cur()
  if (view === 'main') {
    for (let i = 0; i < core.COUNT; i++) {
      const isRun = core.running(st, i)
      const mode = isRun ? 'r' : 'i'
      if (shown[i] !== mode) {
        setVisible(idle[i], mode === 'i')
        setVisible(runb[i], mode === 'r')
        shown[i] = mode
        lastLabel[i] = ''
      }
      if (mode === 'r') {
        const text = core.label(st, core.remaining(st, i, now))
        if (text !== lastLabel[i]) {
          const p = cellXY(i)
          setBtn(runb[i], p.x, p.y, G.cell, G.cell, text, WHITE)
          lastLabel[i] = text
        }
      }
    }
  } else if (view === 'ov') {
    if (monoMode() !== inMono) enterView('ov')   // моно-занятие сменилось на очередь или обратно (например, после отдыха): экран перекладывается
    const k = core.overlayKind(st)
    const up = core.monoRunning(st)   // моно-занятие — секундомер (00:00 и вперёд без предела), остальное — обратный отсчёт
    const text = up ? core.clockUp(core.monoElapsed(st, now)) : core.clock(core.ovLeftAny(st, now))
    const tb = inMono && k === 'a' ? pm && pm.main : ov[k]   // на экране моно-занятия цифры — на своей кнопке (между верхней полоской и задачами)
    if (k + text + (inMono ? 'm' : '') !== lastOv && tb) {
      if (tb === (pm && pm.main)) setBtn(tb, 0, PM_TOP, OV_W, PM_H(), text, OV_FG[k])
      else setBtn(tb, 0, 0, OV_W, G.h, text, OV_FG[k])
      try { tb.setProperty(prop.MORE, { text_size: text.length > 5 ? 76 : 110 }) } catch (e) { /* не критично */ }   // «1:05:09» уже не помещается крупным шрифтом
      lastOv = k + text + (inMono ? 'm' : '')
    }
    renderOvIcons()
  }
}

/** Розовый экран: под цифрами — эмодзи того, что идёт сейчас (над цифрами — очередь или 🔄 + эмодзи, это рисует renderQueue). На зелёном экране — только цифры. */
function renderOvIcons() {
  const k = view === 'ov' ? core.overlayKind(ST) : ''
  const e = k === 'a' && !inMono ? core.activeIdx(ST) : -1   // на моно-экране с задачами эмодзи занятия под цифрами нет
  const palm = k === 'g' && !!ST.q.p   // отдых 🌴 из очереди: под цифрами 🌴, как эмодзи занятия на розовом (пятиминутная пауза — без значка)
  const tomb = k === 't'   // чёрный экран 🪦 (ни паузы сверху, ни пальмы)
  const camp = k === 'c'   // таймер 🏕️: под цифрами 🏕️
  const key = k + '|' + e + '|' + (palm ? 'p' : '') + '|' + layV + '|' + (inMono ? 'm' : '')
  if (key === lastOvI) return
  lastOvI = key
  setVisible(ovLoG, palm)
  for (let j = 0; j < EMOJI.length; j++) setVisible(ovBot[j], j === e)
  setVisible(ovPalm, palm)
  setVisible(ovTomb, tomb)
  setVisible(ovCamp, camp)
  setVisible(ovLoT, tomb)
  // по центру между нижним краем цифр и нижним краем экрана (низ нижнего ряда кнопок)
  const y = Math.round((Math.round(G.h / 2) + OV_DIG_HALF + L.b2 + CELL - OV_ICON) / 2)
  if (e >= 0 && ovBot[e]) moveBtn(ovBot[e], CX - Math.round(OV_ICON / 2), y, OV_ICON, OV_ICON)
  if (palm && ovPalm) moveBtn(ovPalm, CX - Math.round(OV_ICON / 2), y, OV_ICON, OV_ICON)
  if (tomb && ovTomb) moveBtn(ovTomb, CX - Math.round(OV_ICON / 2), y, OV_ICON, OV_ICON)
  if (camp && ovCamp) moveBtn(ovCamp, CX - Math.round(OV_ICON / 2), y, OV_ICON, OV_ICON)
}


/** Экран настройки длительности: места виджетов (lay.setRows) по текущей высоте. */
function layoutSet() {
  if (!SW) return
  const R = lay.setRows(G.h, CX)
  moveBtn(SW.bg, 0, 0, G.w, G.h)
  for (let j = 0; j < 3; j++) {
    moveBtn(SW.hi[j], R.hiX[j], R.hiY, R.hiW, R.hiH)
    moveBtn(SW.emo[j], R.emoX[j], R.emoY[j], R.emoS[j], R.emoS[j])
    moveBtn(SW.val[j], R.valX[j], R.valY, R.valW, R.valH)
  }
  for (let k = 0; k < SW.num.length; k++) {
    const q = R.num[k]
    for (const v of ['d', 'p', 'g']) moveBtn(SW.num[k][v], q.x, q.y, q.w, q.h)
  }
}

/** Экран настройки: над каждой эмодзи её значение (выбранное — белое), выбранная эмодзи подсвечена, на подходящей кнопке выбора цвет (🩸 розовая, 🌴 и 🪦 зелёные). */
function renderSet() {
  if (!SW) return
  const R = lay.setRows(G.h, CX)
  const vis = view === 'set'
  const sel = setSel === 'r' ? 0 : (setSel === 'z' ? 1 : 2)   // 0 — 🌴 (отдых), 1 — 🪦, 2 — 🩸 (занятие)
  const vals = [core.restMin(ST), core.tombMin(ST), core.workMin(ST)]
  setVisible(SW.bg, vis)
  for (let j = 0; j < 3; j++) {
    setVisible(SW.hi[j], vis && j === sel)
    setVisible(SW.emo[j], vis)
    setBtn(SW.val[j], R.valX[j], R.valY, R.valW, R.valH, '' + vals[j], j === sel ? WHITE : GRAY)
    setVisible(SW.val[j], vis)
  }
  for (let k = 0; k < SW.num.length; k++) {
    const on = core.DURS[k] === vals[sel]
    setVisible(SW.num[k].d, vis && !on)
    setVisible(SW.num[k].p, vis && on && sel === 2)
    setVisible(SW.num[k].g, vis && on && sel !== 2)
  }
}

/** Экран «как часто отдыхать»: места виджетов (lay.restRows) по текущей высоте. */
function layoutRest() {
  if (!RW) return
  const R = lay.restRows(G.h, CX)
  moveBtn(RW.bg, 0, 0, G.w, G.h)
  for (let k = 0; k < 3; k++) {
    for (const v of ['d', 'g']) {
      moveBtn(RW.opt[k][v], R.opt[k].x, R.opt[k].y, R.opt[k].w, R.opt[k].h)
      if (k > 0) moveBtn(RW.lab[k][v], R.lab[k].x, R.lab[k].y, R.lab[k].w, R.lab[k].h)
    }
    if (k > 0) moveBtn(RW.ico[k], R.ico[k].x, R.ico[k].y, R.ico[k].s, R.ico[k].s)
  }
  for (let j = 0; j < 3; j++) {
    const q = R.tz[j]
    const z = RW.tz[j]
    for (const v of ['d', 'g']) {
      moveBtn(z[v], q.x, q.y, q.w, q.h)
      if (z.a) moveBtn(z.a[v], q.a.x, q.a.y, q.a.w, q.a.h)
    }
    if (z.l) { moveBtn(z.l, q.l.x, q.l.y, q.l.s, q.l.s); moveBtn(z.r, q.r.x, q.r.y, q.r.s, q.r.s) }
  }
  for (let j = 0; j < 2; j++) for (const v of ['d', 'g']) moveBtn(RW.tog[j][v], R.tog[j].x, R.tog[j].y, R.tog[j].w, R.tog[j].h)
  moveBtn(RW.st, R.st.x, R.st.y, R.st.w, R.st.h)
  moveBtn(RW.stLab, R.stLab.x, R.stLab.y, R.stLab.w, R.stLab.h)
  moveBtn(RW.stIcoA, R.stIco.x, R.stIco.y, R.stIco.s, R.stIco.s)
  moveBtn(RW.stIcoB, R.stIco.x, R.stIco.y, R.stIco.s, R.stIco.s)
}

/** Экран «как часто отдыхать»: выбранная строка (Выкл. / 1 > 🌴 / 2 > 🌴), выбранная кнопка пары (Выкл. / 🌴 > 🪦 / 🪦 > 🌴) и включённые переключатели («Очереди», «Моно») — зелёные, остальное тёмное; ниже кнопка «Начало с» со значком 🩸 (с занятия) или 🌴 (с отдыха). */
function renderRest() {
  if (!RW) return
  const vis = view === 'rest'
  setVisible(RW.bg, vis)
  for (let k = 0; k < 3; k++) {
    const on = ST.rf === k
    setVisible(RW.opt[k].d, vis && !on)
    setVisible(RW.opt[k].g, vis && on)
    if (k > 0) {
      setVisible(RW.lab[k].d, vis && !on)
      setVisible(RW.lab[k].g, vis && on)
      setVisible(RW.ico[k], vis)
    }
  }
  for (let j = 0; j < 3; j++) {   // пара отдыха и 🪦: выбранная кнопка зелёная
    const on = ST.tz === j
    const z = RW.tz[j]
    setVisible(z.d, vis && !on)
    setVisible(z.g, vis && on)
    if (z.a) { setVisible(z.a.d, vis && !on); setVisible(z.a.g, vis && on); setVisible(z.l, vis); setVisible(z.r, vis) }
  }
  const tg = [ST.rq === 1, ST.rn === 1]
  for (let j = 0; j < 2; j++) {
    setVisible(RW.tog[j].d, vis && !tg[j])
    setVisible(RW.tog[j].g, vis && tg[j])
  }
  setVisible(RW.st, vis)   // «Начало с 🩸» / «Начало с 🌴»: одна кнопка, показывает то значение, которое работает
  setVisible(RW.stLab, vis)
  setVisible(RW.stIcoA, vis && ST.rz !== 1)
  setVisible(RW.stIcoB, vis && ST.rz === 1)
}

/** Поставить на места всё, что зависит от высоты рабочей области (после смены вида на телефоне). */
function applyLayout() {
  G = geometry()
  layV++
  for (let i = 0; i < core.COUNT; i++) { const p = cellXY(i); moveBtn(idle[i], p.x, p.y, G.cell, G.cell) }
  { const a = listArea(); moveBtn(areaBtn, a.x, a.y, a.w, a.h) }
  for (let c = 0; c < zb.length; c++) { const z = zoneRect(c); moveBtn(zb[c], z.x, z.y, z.w, z.h) }
  // цветные экраны (у розового сверху — своя часть для зелёной паузы)
  for (const c of OV_KINDS) { moveBtn(ov[c], 0, 0, OV_W, G.h); moveBtn(ovS[c], OV_W, 0, G.w - OV_W, G.h) }
  moveBtn(ovHi, 0, 0, G.w, ovSplitY())
  moveBtn(ovLoG, 0, ovLowY(), G.w, G.h - ovLowY())
  moveBtn(ovLoT, 0, ovLowY(), G.w, G.h - ovLowY())
  layoutSet()
  layoutRest()
  lastLabel = []
  lastOv = ''
  lastQ = ''
  lastOvI = ''
  renderQueue()
  render(Date.now())
}

/** Перезапуск страницы (после смены «скрывать полоску»: рабочая область меняется, всё кладётся заново). */
function reloadPage() {
  try {
    const o = { url: 'page/index' }
    if (launch) o.param = launch
    replace(o)
  } catch (e) { applyLayout() }
}

/** Вид с телефона: { h, hide, vib, y0, y1, y2 }. Сохраняем и применяем; что не поменялось — не трогаем. */
function setView(v) {
  if (!v) return
  const nv = lay.cleanView(v)
  const barChanged = nv.hide !== LV.hide
  const layoutChanged = nv.h !== LV.h || nv.y0 !== LV.y0 || nv.y1 !== LV.y1 || nv.y2 !== LV.y2
  if (!barChanged && !layoutChanged && nv.vib === LV.vib) return
  LV = nv
  try { store.setItem('vw', JSON.stringify(nv)) } catch (e) { /* не критично */ }
  if (!barChanged && !layoutChanged) return   // поменялась только вибрация — перекладывать нечего
  applyBar()
  if (barChanged) reloadPage()
  else applyLayout()
}



// ---------------------------------------------------------------------------------------------------------------------
// 2.23: задачи на экране моно-занятия (перенесено из «Задач 2» 1.0.10). Строки сетки 2, 3, 4 (нижние три); две верхние заняты розовым с цифрами.
// ---------------------------------------------------------------------------------------------------------------------

/** Высота розовой части с цифрами: от верхней полоски PM_TOP до белой линии над первой строкой задач. */
function PM_H() { return tlay.pinkBottom() - PM_TOP }

function tkSave() {
  try { store.setItem('tk', T.serialize(TK), true) } catch (e) { /* без сохранения продолжаем работать */ }
}

let tkEstimate = false     // getTextLayout не работает — считаем ширину приблизительно
function tkMeasureRaw(s) {
  if (!tkEstimate) {
    try {
      const r = getTextLayout(s, { text_size: tlay.TEXT_SIZE, text_width: 4000, wrapped: 0 })
      if (r && typeof r.width === 'number') return r.width
    } catch (e) { /* ниже */ }
    tkEstimate = true
  }
  return s.length * tlay.TEXT_SIZE * 0.56
}
let tkSpaceW = 0
function tkSpaceWidth() {
  if (!tkSpaceW) {
    tkSpaceW = tkMeasureRaw('a a') - tkMeasureRaw('aa')
    if (!(tkSpaceW > 0)) tkSpaceW = tlay.TEXT_SIZE * 0.3
  }
  return tkSpaceW
}
function tkMeasure(s) { return T.lineWidth(s, tkMeasureRaw, tkSpaceWidth()) }
function tkLines(task) {
  let l = tkWrap[task.x]
  if (!l) { l = T.wrapText(task.x, tlay.fitWidth(), tkMeasure); tkWrap[task.x] = l }
  return l
}

function tkClear() {
  for (let k = 0; k < tkDyn.length; k++) {
    try { deleteWidget(tkDyn[k]) } catch (e) { /* уже удалён */ }
  }
  tkDyn = []
  if (tkMsg) {
    try { deleteWidget(tkMsg) } catch (e) { /* уже удалён */ }
    tkMsg = null
  }
}

function tkRect(r, color) {
  tkDyn.push(createWidget(widget.FILL_RECT, { x: r.x + TK_DX, y: r.y + DY, w: r.w, h: r.h, color: color }))
}

/** Строка задачи i сетки (2…4): эмодзи вкладки слева, одна или две строки текста; эмодзи внутри текста — маленькие картинки ti0…ti15. */
function tkDrawRow(i, task, lines) {
  if (task.e >= 0) {
    const r = tlay.emojiRect(i)
    tkDyn.push(createWidget(widget.IMG, { x: r.x + TK_DX, y: r.y + DY, w: r.w, h: r.h, src: 'e' + task.e + '.png' }))
  }
  for (let k = 0; k < lines.length; k++) {
    if (!lines[k]) continue
    const r = tlay.lineRect(i, k, lines.length)
    if (!T.hasEmoji(lines[k])) {
      tkDyn.push(createWidget(widget.TEXT, {
        x: r.x + TK_DX, y: r.y + DY, w: r.w, h: r.h, color: tlay.TEXT_COLOR, text_size: tlay.TEXT_SIZE,
        align_h: align.LEFT, align_v: align.CENTER_V, text: lines[k]
      }))
      continue
    }
    const segs = T.layoutLine(lines[k], tkMeasureRaw, tkSpaceWidth()).segs
    for (let q = 0; q < segs.length; q++) {
      const g = segs[q]
      if (g.e !== undefined) {
        tkDyn.push(createWidget(widget.IMG, {
          x: r.x + g.x + Math.round((T.INL_ADV - tlay.INL_SIZE) / 2) + TK_DX, y: r.y + Math.round((r.h - tlay.INL_SIZE) / 2) + DY,
          w: tlay.INL_SIZE, h: tlay.INL_SIZE, src: 'ti' + g.e + '.png'
        }))
      } else {
        tkDyn.push(createWidget(widget.TEXT, {
          x: r.x + g.x + TK_DX, y: r.y + DY, w: Math.ceil(g.w) + 8, h: r.h, color: tlay.TEXT_COLOR, text_size: tlay.TEXT_SIZE,
          align_h: align.LEFT, align_v: align.CENTER_V, text: g.s
        }))
      }
    }
  }
}

/** Прозрачная кнопка на всю строку: только долгое нажатие — задача выполнена; обычного нажатия нет. */
function tkDrawButton(i, task) {
  const id = task ? task.i : ''
  const m = tlay.mainBtnRect(i)
  tkDyn.push(createWidget(widget.BUTTON, {
    x: m.x + TK_DX, y: m.y + DY, w: m.w, h: m.h, text: '',
    normal_src: 'tz' + m.h + '.png', press_src: 'tp' + m.h + '.png',
    longpress_func: () => { if (id) guard('задача выполнена', () => me.tkDone(id)) }
  }))
}

/** Три строки задач под розовой частью. Рисуется только на экране моно-занятия (и не поверх журнала). */
function tkRedraw() {
  tkClear()
  if (!inMono || jrOn || !TK) return
  const list = T.visibleTasks(T.shownTasks(TK))
  const F = tlay.FIRST_ROW
  for (let k = 0; k < list.length; k++) guard('строка ' + k, () => tkDrawRow(F + k, list[k], tkLines(list[k])))
  if (!list.length) {
    const r = tlay.rowRect(F)
    const text = tkSynced ? 'Очередь задач пуста' : (tkLinkFail ? 'Нет связи с телефоном' : 'Загрузка…')
    tkMsg = createWidget(widget.TEXT, {
      x: r.x + TK_DX, y: r.y + DY, w: r.w, h: r.h, color: 0x8c8c8c, text_size: 34,
      align_h: align.CENTER_H, align_v: align.CENTER_V, text_style: text_style.WRAP, text: text
    })
  }
  // белые линии: над первой строкой задач и под каждой из трёх
  for (let i = F - 1; i < tlay.ROWS; i++) guard('линия ' + i, () => tkRect(tlay.dividerRect(i), tlay.DIV_COLOR))
  for (let k = 0; k < tlay.SHOWN; k++) guard('кнопка ' + k, () => tkDrawButton(F + k, list[k]))
}

/** Новый список с телефона (в ответе на запрос или на событие). */
function tkTake(raw, tab) {
  if (!Array.isArray(raw)) return
  const list = T.cleanTasks(raw)
  if (tab !== undefined) { tkListTab = tab; try { store.setItem('tktab', tab, true) } catch (e) { /* не критично */ } }
  const changed = T.applyTasks(TK, list)
  tkSave()
  if (changed) tkRedraw()
}

/** Будильники на моменты окончания: разбудят службу (вибрация) и приложение, если экран погас.
 *  Ставим только то, чего ещё нет, и снимаем то, что больше не нужно (план — core.alarmPlan: служба на несколько ближайших границ вперёд,
 *  страница на самую ближайшую; отказ системы повторяется на секунду позже — core.applyAlarms). Раньше при каждом открытии страницы
 *  все будильники снимались и ставились заново, и новый будильник мог встать на ту же секунду, что и будильник, который ставила сама
 *  служба, — тогда система отказывала, а старый молча выходил по «поколению»: вибрация пропадала. Теперь служба ничего не ставит и никуда
 *  не «выходит», а отмена идёт по номерам будильников. */
function scheduleAlarms(now) {
  if (!USE_ALARM) return
  let old = []
  try { old = JSON.parse(store.getItem('alarms', '[]')) } catch (e) { old = [] }
  const r = core.applyAlarms(cur(), now, old, {
    set: (url, param, delay) => alarmSet({ url: url, param: param, delay: delay }),
    cancel: (id) => alarmCancel(id)
  })
  try { store.setItem('alarms', JSON.stringify(r.next)) } catch (e) { /* не критично */ }
}

function keepAwake() {
  if (!KEEP_AWAKE || !core.anyRunning(cur())) return
  try { setPageBrightTime({ brightTime: 120000 }) } catch (e) { /* не критично */ }
  try { pauseDropWristScreenOff({ duration: 600000 }) } catch (e) { /* не критично */ }
}

/** Свайпы ничего не открывают и не закрывают (всё делается нажатиями), и из приложения свайпом выйти нельзя: свайп гасится всегда
 *  (SWIPE_EXIT_IDLE = true — когда ничего не идёт и открыт главный экран, свайп вправо выходит, как у обычных приложений часов).
 *  Из приложения выходят кнопкой часов (на циферблат): её приложение больше не перехватывает, и таймеры при этом продолжают идти.
 *  true — «система, не обрабатывай». */
function onSwipe(e) {
  if (jrOn) { if (e === inter.GESTURE_RIGHT) hideJournal(); return true }   // журнал открыт: свайп вправо его закрывает
  if (e === inter.GESTURE_RIGHT && view === 'main' && !core.anyRunning(cur())) { showJournal(); return true }   // свайп вправо на главном экране — журнал самодиагностики
  if (view !== 'main' || core.anyRunning(cur())) return true
  return !SWIPE_EXIT_IDLE
}

/** Гасим свайпы (true — «система, не обрабатывай»). Кнопки часов не трогаем: можно выйти на циферблат, таймеры продолжат работать. */
function blockExit() {
  try {
    inter.onGesture({
      callback: function (e) {
        const swipe = e === inter.GESTURE_RIGHT || e === inter.GESTURE_LEFT || e === inter.GESTURE_UP || e === inter.GESTURE_DOWN
        if (!swipe) return false
        return guard('жест', () => onSwipe(e))
      }
    })
  } catch (e) { /* без обработки жестов */ }
}

/** Сообщение телефону для события из очереди отправки. */
function payloadFor(ev) {
  if (ev.k === 'q') {
    if (ev.i !== undefined) return { t: 'done', id: ev.id, e: EMOJI[ev.i], ts: ev.ts }   // событие из старых версий: час занятия
    return { t: 'qtap', id: ev.id, ts: ev.ts }                                           // событие из старых версий
  }
  if (ev.k === 'qr') return { t: 'qlog', id: ev.id, ts: ev.ts, v: ev.v, q: ev.q, m: ev.m, d: ev.d, x: ev.x ? 1 : 0 }   // записанная очередь целиком (закончена или удалена): второй слой журнала на телефоне
  if (ev.k === 'mo') return { t: 'mlog', id: ev.id, ts: ev.ts, v: ev.v, e: EMOJI[ev.i], n: ev.n, x: ev.x ? 1 : 0 }   // моно-занятие (запуск нажатием): n полных промежутков по v минут, второй слой журнала на телефоне
  if (ev.k === 'b') return { t: 'blood', id: ev.id, e: EMOJI[ev.i], ts: ev.ts, ms: ev.ms, f: ev.f ? 1 : 0 }   // шесть занятий (и 🏠 тоже): минуты ценности 🩸
  return { t: 'done', id: ev.id, e: EMOJI[ev.i], ts: ev.ts }   // событие старого вида (из прошлых версий)
}

Page(
  BasePage({
    onInit(p) {
      try { if (!ls) ls = new LocalStorage() } catch (e) { /* ошибка покажется в build */ }
      launch = typeof p === 'string' ? p : ''
      loadView()
      applyBar()   // полоска скрывается до построения экрана, чтобы страница сразу получила весь экран
    },

    build() {
      me = this
      guard('старт', () => { ls = new LocalStorage() })
      loadView()
      applyBar()
      G = guard('экран', geometry)
      guard('открытие', () => setWakeUpRelaunch({ relaunch: true }))   // при включении экрана открывается это приложение
      ST = guard('состояние', () => core.restore(store.getItem('st', ''))) || core.newState()
      pubTab = -1   // новое открытие: вкладку для «Задач 2» записать заново
      TK = guard('задачи: состояние', () => T.restore(store.getItem('tk', ''))) || T.newState()
      for (let k = 0; k < TK.pend.length; k++) TK.pend[k].tried = 0   // новое открытие: неподтверждённые завершения отправляются сразу, а не через TK_SEND_GAP
      tkListTab = guard('задачи: вкладка', () => +store.getItem('tktab', -1))
      if (typeof tkListTab !== 'number' || tkListTab !== tkListTab) tkListTab = -1
      // журнал самодиагностики: если последней осталась запись «…», в прошлый раз часы перезагрузились посреди дела — журнал покажется сам
      try { jr = JSON.parse(store.getItem('jrn', '[]')) } catch (e) { jr = [] }
      if (!Array.isArray(jr)) jr = []
      jrCrash = jr.length > 0 && /…$/.test(String(jr[jr.length - 1]))
      jlog(jrCrash ? 'запуск после обрыва' : 'запуск')
      blockExit()
      shown = []
      lastLabel = []
      idle = []
      runb = []
      qb = []
      zb = []

      // розовый и зелёный экраны на весь экран. Розовый: тап по цифрам — пауза 🩸 и возврат, тап по верхней части — зелёная пауза; зелёный: тап — вернуться к занятию;
      // долгое нажатие на любом — остановка совсем. Создаются ДО значков очереди: значки очереди должны стоять поверх них.
      // Цифры стоят по центру CX (чуть левее середины экрана), справа полоса того же цвета.
      const makeOv = (kind) => {
        guard('таймер ' + kind, () => {
          const exit = () => { guard('выход', () => this.ovExit()) }
          const tap = () => { guard('пауза', () => this.ovTap()) }   // розовый: пауза 🩸 / возврат; зелёный: вернуться к занятию
          const b = createWidget(widget.BUTTON, {
            x: 0, y: 0, w: OV_W, h: G.h, text: '', text_size: 110, color: OV_FG[kind],
            normal_color: OV_BG[kind], press_color: OV_BG[kind], radius: 0,
            click_func: tap,
            longpress_func: exit
          })
          const strip = createWidget(widget.BUTTON, {
            x: OV_W, y: 0, w: G.w - OV_W, h: G.h, text: '',
            normal_color: OV_BG[kind], press_color: OV_BG[kind], radius: 0,
            click_func: tap,
            longpress_func: exit
          })
          setVisible(b, false)
          setVisible(strip, false)
          ov[kind] = b
          ovS[kind] = strip
        })
      }
      makeOv('g')
      makeOv('a')
      makeOv('t')
      makeOv('c')
      // 2.23: розовая часть экрана моно-занятия (цифры секундомера над тремя строками задач): верхняя полоска, цифры между ней и белой линией над задачами, полоса справа.
      // Обычного нажатия нет нигде, долгое — остановка занятия. Видны только на экране моно-занятия (enterView).
      guard('моно-экран', () => {
        const exit = () => { guard('выход', () => this.ovExit()) }
        const mk = (x, y, w, h, text) => {
          const b = createWidget(widget.BUTTON, {
            x: x, y: y + DY, w: w, h: h, text: text, text_size: 110, color: OV_FG.a,
            normal_color: PINK, press_color: PINK, radius: 0,
            click_func: () => {}, longpress_func: exit
          })
          setVisible(b, false)
          return b
        }
        const bot = tlay.pinkBottom()
        pm = { top: mk(0, 0, OV_W, PM_TOP, ''), main: mk(0, PM_TOP, OV_W, bot - PM_TOP, ''), strip: mk(OV_W, 0, G.w - OV_W, bot, '') }
      })
      // верхняя часть розового экрана: того же цвета, лежит поверх него (глазом шва нет); обычное нажатие — зелёная пауза, долгое — остановка
      guard('верх розового', () => {
        ovHi = createWidget(widget.BUTTON, {
          x: 0, y: 0, w: G.w, h: ovSplitY(), text: '', normal_color: PINK, press_color: PINK, radius: 0,
          click_func: () => { guard('пауза', () => this.ovTopTap()) },
          longpress_func: () => { guard('выход', () => this.ovExit()) }
        })
        setVisible(ovHi, false)
      })

      // зелёный экран отдыха: низ (всё под цифрами, с пальмой) — прервать отдых досрочно. Того же цвета, лежит поверх зелёного экрана.
      guard('низ отдыха', () => {
        ovLoG = createWidget(widget.BUTTON, {
          x: 0, y: ovLowY(), w: G.w, h: G.h - ovLowY(), text: '', normal_color: OV_BG.g, press_color: OV_BG.g, radius: 0,
          click_func: () => { guard('конец отдыха', () => this.restSkip()) },
          longpress_func: () => { guard('выход', () => this.ovExit()) }
        })
        setVisible(ovLoG, false)
      })
      guard('низ 🪦', () => {
        ovLoT = createWidget(widget.BUTTON, {
          x: 0, y: ovLowY(), w: G.w, h: G.h - ovLowY(), text: '', normal_color: OV_BG.t, press_color: OV_BG.t, radius: 0,
          click_func: () => { guard('конец 🪦', () => this.restSkip()) },
          longpress_func: () => { guard('выход', () => this.ovExit()) }
        })
        setVisible(ovLoT, false)
      })

      // очередь — три зоны (чёрные кнопки под значками). Долгие нажатия: слева — ввод очереди (повторно — выход), по центру — автостарт очереди, справа — удалить очередь.
      // Короткие: по центру — настройка длительности (когда ничего не идёт), слева во время ввода — добавить 🌴.
      for (let c = 0; c < 3; c++) {
        const cc = c
        guard('зона ' + c, () => {
          const z = zoneRect(c)
          const b = createWidget(widget.BUTTON, {
            x: z.x, y: z.y, w: z.w, h: z.h, text: '', normal_color: BLACK, press_color: BLACK, radius: 0,
            click_func: () => { guard('очередь', () => this.queueTap(cc)) },
            longpress_func: () => { guard('очередь', () => this.queueLong(cc)) }
          })
          setVisible(b, false)
          zb.push(b)
        })
      }

      // значки очереди: значки-кнопки стоят поверх зон, нажатие и долгое нажатие на значок работают как на его зоне (на розовом экране — как на его верхней части).
      // На каждое место по кнопке на каждое эмодзи (картинка на кнопке не меняется), показывается нужная. Все значки одного размера (q0..q5; q6 — 🔄).
      qb = []
      const mk = (k, e) => {
        guard('очередь ' + k + '/' + e, () => {
          const b = createWidget(widget.BUTTON, {
            x: LEFT, y: 0, w: lay.Q_SIZE, h: lay.Q_SIZE, text: '', normal_src: 'q' + e + '.png', press_src: 'q' + e + '.png',
            click_func: () => { guard('очередь', () => this.queueIconTap(k)) },
            longpress_func: () => { guard('очередь', () => this.queueIconLong(k)) }
          })
          setVisible(b, false)
          qb[k][e] = b
        })
      }
      for (let k = 0; k < QFULL; k++) {
        qb.push([])
        for (let e = 0; e < EMOJI.length; e++) mk(k, e)
      }
      mk(0, LOOP_IMG)   // 🔄 (q6.png): первое место очереди из двух значков на экране моно-занятия
      for (let k = 0; k < core.CAMP_MAX; k++) mk(k, CAMP_IMG)   // 🏕️ (q8.png): до пяти значков в строке, когда ежедневной очереди нет
      for (let k = 0; k < core.VISIBLE; k++) mk(k, PALM_IMG)   // 🌴 (q7.png): отдых в очереди, на любом из шести мест
      // эмодзи идущего занятия под цифрами на розовом экране (поверх экрана, но нажатия проходят сквозь него)
      ovBot = []
      for (let e = 0; e < EMOJI.length; e++) {
        guard('значок ' + e, () => {
          const im = createWidget(widget.IMG, { x: CX - Math.round(OV_ICON / 2), y: 0, w: OV_ICON, h: OV_ICON, src: 'o' + e + '.png', enable: false })
          setVisible(im, false)
          ovBot.push(im)
        })
      }
      guard('значок 🪦', () => {
        ovTomb = createWidget(widget.IMG, { x: CX - Math.round(OV_ICON / 2), y: 0, w: OV_ICON, h: OV_ICON, src: 'o8.png', enable: false })
        setVisible(ovTomb, false)
      })
      guard('значок 🌴', () => {
        ovPalm = createWidget(widget.IMG, { x: CX - Math.round(OV_ICON / 2), y: 0, w: OV_ICON, h: OV_ICON, src: 'o7.png', enable: false })
        setVisible(ovPalm, false)
      })

      guard('значок 🏕️', () => {
        ovCamp = createWidget(widget.IMG, { x: CX - Math.round(OV_ICON / 2), y: 0, w: OV_ICON, h: OV_ICON, src: 'o9.png', enable: false })
        setVisible(ovCamp, false)
      })

      guard('область занятий', () => {
        const a = listArea()
        areaBtn = createWidget(widget.BUTTON, {
          x: a.x, y: a.y + DY, w: a.w, h: a.h, text: '', normal_color: BTN_BLACK, press_color: BTN_BLACK, radius: 0,
          click_func: () => {},
          longpress_func: () => { guard('область занятий', () => this.areaLong()) }
        })
      })

      for (let i = 0; i < core.COUNT; i++) {
        const k = i
        guard('кнопка ' + i, () => {
          const p = cellXY(i)
          idle.push(createWidget(widget.BUTTON, {
            x: p.x, y: p.y, w: G.cell, h: G.cell, text: '', normal_src: 'i' + i + '.png', press_src: 'i' + i + '.png',
            click_func: () => { guard('нажатие', () => this.cellTap(k)) },
            longpress_func: () => { guard('долгое', () => this.cellLong(k)) }
          }))
          // идущий таймер: только цифры на чёрном, эмодзи полностью скрыто
          const rb = createWidget(widget.BUTTON, {
            x: p.x, y: p.y, w: G.cell, h: G.cell, text: '30', text_size: G.font, color: WHITE,
            normal_color: BTN_BLACK, press_color: 0x1c1c1c, radius: 0,
            click_func: () => { guard('нажатие', () => this.cellTap(k)) },
            longpress_func: () => { guard('долгое', () => this.cellLong(k)) }
          })
          setVisible(rb, false)
          runb.push(rb)
        })
      }

      // экран настройки длительности (поверх всего, виден только в view 'set'): чёрный фон, три эмодзи одного размера (🌴, 🪦, 🩸) со значениями над ними и кнопки выбора 1 2 3 5 / 7 8 9 10 / 20 25 30 35.
      // Картинку и цвет кнопки менять нельзя, поэтому у каждой кнопки выбора три готовых варианта (обычная / розовая / зелёная), показывается один.
      guard('настройка', () => {
        const R = lay.setRows(G.h, CX)
        const close = () => { guard('закрыть', () => this.setClose()) }
        SW = { bg: null, hi: [], emo: [], val: [], num: [] }
        const hide = (b) => { setVisible(b, false); return b }
        SW.bg = hide(createWidget(widget.BUTTON, {
          x: 0, y: 0, w: G.w, h: G.h, text: '', normal_color: BLACK, press_color: BLACK, radius: 0,
          click_func: () => {}, longpress_func: close
        }))
        for (let j = 0; j < 3; j++) SW.hi.push(hide(createWidget(widget.FILL_RECT, { x: R.hiX[j], y: R.hiY, w: R.hiW, h: R.hiH, radius: 24, color: SET_HI })))
        const emoSrc = ['o7.png', 'o8.png', 'o2.png']   // 🌴, 🪦, 🩸 — все 90 px
        for (let j = 0; j < 3; j++) {
          const sel = j === 0 ? 'r' : (j === 1 ? 'z' : 'w')
          SW.emo.push(hide(createWidget(widget.BUTTON, {
            x: R.emoX[j], y: R.emoY[j], w: R.emoS[j], h: R.emoS[j], text: '', normal_src: emoSrc[j], press_src: emoSrc[j],
            click_func: () => { guard('выбор', () => this.setPick(sel)) }, longpress_func: close
          })))
          SW.val.push(hide(createWidget(widget.BUTTON, {
            x: R.valX[j], y: R.valY, w: R.valW, h: R.valH, text: '', text_size: 44, color: WHITE, normal_color: BLACK, press_color: BLACK, radius: 0, enable: false
          })))
        }
        for (let k = 0; k < core.DURS.length; k++) {
          const q = R.num[k]
          const kk = k
          const mkn = (color, fg) => hide(createWidget(widget.BUTTON, {
            x: q.x, y: q.y, w: q.w, h: q.h, text: '' + core.DURS[k], text_size: 40, color: fg, normal_color: color, press_color: color, radius: 16,
            click_func: () => { guard('длительность', () => this.setNum(kk)) }, longpress_func: close
          }))
          SW.num.push({ d: mkn(SET_DARK, WHITE), p: mkn(PINK, BLACK), g: mkn(GREEN, BLACK) })
        }
      })

      // экран «как часто отдыхать» (поверх всего, виден только в view 'rest'): четыре строки Выкл. / 1 > 🌴 / 2 > 🌴 / 3 > 🌴 и два переключателя «Очереди» и «Моно».
      // Цвет кнопки менять нельзя, поэтому у каждой кнопки два готовых варианта (тёмная / зелёная), показывается один.
      guard('отдых', () => {
        const R = lay.restRows(G.h, CX)
        const close = () => { guard('закрыть', () => this.restClose()) }
        RW = { bg: null, opt: [], lab: [], ico: [], tz: [], tog: [], st: null, stLab: null, stIcoA: null, stIcoB: null }
        const hide = (b) => { setVisible(b, false); return b }
        RW.bg = hide(createWidget(widget.BUTTON, {
          x: 0, y: 0, w: G.w, h: G.h, text: '', normal_color: BLACK, press_color: BLACK, radius: 0,
          click_func: () => {}, longpress_func: close
        }))
        for (let k = 0; k < 3; k++) {
          const q = R.opt[k]
          const kk = k
          const mko = (color, fg) => hide(createWidget(widget.BUTTON, {
            x: q.x, y: q.y, w: q.w, h: q.h, text: k === 0 ? 'Выкл.' : '', text_size: 40, color: fg, normal_color: color, press_color: color, radius: 16,
            click_func: () => { guard('отдых', () => this.restPick(kk)) }, longpress_func: close
          }))
          RW.opt.push({ d: mko(SET_DARK, WHITE), g: mko(GREEN, BLACK) })
        }
        RW.lab.push(null)
        RW.ico.push(null)
        for (let k = 1; k < 3; k++) {
          const q = R.lab[k]
          const mkl = (color, fg) => hide(createWidget(widget.BUTTON, {
            x: q.x, y: q.y, w: q.w, h: q.h, text: k + ' >', text_size: 40, color: fg, normal_color: color, press_color: color, radius: 0, enable: false
          }))
          RW.lab.push({ d: mkl(SET_DARK, WHITE), g: mkl(GREEN, BLACK) })
          RW.ico.push(hide(createWidget(widget.IMG, { x: R.ico[k].x, y: R.ico[k].y, w: R.ico[k].s, h: R.ico[k].s, src: 'r7.png', enable: false })))
        }
        // четвёртая строка — пара отдыха и 🪦: три кнопки Выкл. / 🌴 > 🪦 / 🪦 > 🌴; в двух последних слева значок, посередине «>», справа значок (оба — готовые картинки r7s.png / r8s.png)
        for (let j = 0; j < 3; j++) {
          const q = R.tz[j]
          const jj = j
          const mkz = (color, fg) => hide(createWidget(widget.BUTTON, {
            x: q.x, y: q.y, w: q.w, h: q.h, text: j === 0 ? 'Выкл.' : '', text_size: 30, color: fg, normal_color: color, press_color: color, radius: 16,
            click_func: () => { guard('пара отдыха', () => this.restTomb(jj)) }, longpress_func: close
          }))
          const z = { d: mkz(SET_DARK, WHITE), g: mkz(GREEN, BLACK), a: null, l: null, r: null }
          if (j > 0) {
            const mka = (color, fg) => hide(createWidget(widget.BUTTON, {
              x: q.a.x, y: q.a.y, w: q.a.w, h: q.a.h, text: '>', text_size: 30, color: fg, normal_color: color, press_color: color, radius: 0, enable: false
            }))
            z.a = { d: mka(SET_DARK, WHITE), g: mka(GREEN, BLACK) }
            z.l = hide(createWidget(widget.IMG, { x: q.l.x, y: q.l.y, w: q.l.s, h: q.l.s, src: j === 1 ? 'r7s.png' : 'r8s.png', enable: false }))
            z.r = hide(createWidget(widget.IMG, { x: q.r.x, y: q.r.y, w: q.r.s, h: q.r.s, src: j === 1 ? 'r8s.png' : 'r7s.png', enable: false }))
          }
          RW.tz.push(z)
        }
        for (let j = 0; j < 2; j++) {
          const q = R.tog[j]
          const w = j === 0 ? 'q' : 'm'
          const mkt = (color, fg) => hide(createWidget(widget.BUTTON, {
            x: q.x, y: q.y, w: q.w, h: q.h, text: j === 0 ? 'Очереди' : 'Моно', text_size: 30, color: fg, normal_color: color, press_color: color, radius: 16,
            click_func: () => { guard('отдых', () => this.restTog(w)) }, longpress_func: close
          }))
          RW.tog.push({ d: mkt(SET_DARK, WHITE), g: mkt(GREEN, BLACK) })
        }
        // «Начало с 🩸» / «Начало с 🌴»: одна кнопка во всю ширину; нажатие переключает, значок (🩸 — r2.png, 🌴 — r7.png) показывает, что работает сейчас
        RW.st = hide(createWidget(widget.BUTTON, {
          x: R.st.x, y: R.st.y, w: R.st.w, h: R.st.h, text: '', normal_color: SET_DARK, press_color: SET_DARK, radius: 16,
          click_func: () => { guard('отдых', () => this.restStart()) }, longpress_func: close
        }))
        RW.stLab = hide(createWidget(widget.BUTTON, {
          x: R.stLab.x, y: R.stLab.y, w: R.stLab.w, h: R.stLab.h, text: 'Начало с', text_size: 32, color: WHITE, normal_color: SET_DARK, press_color: SET_DARK, radius: 0, enable: false
        }))
        RW.stIcoA = hide(createWidget(widget.IMG, { x: R.stIco.x, y: R.stIco.y, w: R.stIco.s, h: R.stIco.s, src: 'r2.png', enable: false }))
        RW.stIcoB = hide(createWidget(widget.IMG, { x: R.stIco.x, y: R.stIco.y, w: R.stIco.s, h: R.stIco.s, src: 'r7.png', enable: false }))
      })

      guard('экран старта', () => enterView(core.overlayKind(cur()) ? 'ov' : 'main'))
      if (jrCrash) guard('журнал', () => showJournal())   // в прошлый раз оборвалось посреди дела: показываем, на чём
      if (DY) guard('сдвиг вверх', applyLayout)   // всё, что создано по обычным местам, поднимается на LIFT
      applyBar()   // ещё раз после построения: прокрутка заблокирована при любом размере содержимого
      const now = Date.now()
      guard('запуск', () => this.settle(core.process(cur(), now), now))   // то, что закончилось, пока приложение было закрыто
      if (launch === 'alarm') { try { setPageBrightTime({ brightTime: 20000 }) } catch (e) { /* не критично */ } }
      guard('телефон', () => this.syncPhone())   // при каждом включении экрана приложение открывается заново — это и есть обновление данных
      timer = setInterval(() => { guard('секунда', () => this.tick()) }, 1000)
    },

    onDestroy() {
      if (timer) { clearInterval(timer); timer = null }
      guard('задачи: сохранение', tkSave)
      save()
    },

    /** Всё, что нужно сделать после любого изменения состояния. */
    settle(res, now) {
      if (res.fresh) signalHour()
      if (res.ovDone && res.ovFresh) signalHour()          // конец зелёной паузы — та же вибрация, что в конце занятия
      // экран следует за состоянием: закончившаяся зелёная пауза возвращает розовый экран занятия (приложение остаётся)
      const ok = core.overlayKind(cur())
      if (view === 'ov' && !ok) enterView('main')
      else if (view === 'main' && ok) enterView('ov')
      else if (view === 'ov' && ok !== ovShownKind) enterView('ov')   // розовый <-> зелёный (пятиминутная пауза и возврат)
      save()
      scheduleAlarms(now)
      keepAwake()
      renderQueue()   // в конце промежутка занятие убирается из очереди
      render(now)
      this.sendDue(now)
    },

    tick() {
      const now = Date.now()
      ticks++
      const res = core.process(cur(), now)
      if (TK && TK.pend.length) this.tkSendDue(now)                        // 2.23: выполненные на часах задачи отправляются, пока телефон не подтвердит
      if (inMono && tkLinkFail && now >= tkRetry) this.tkPick(core.tabOf(cur()))   // телефон не ответил — повторить запрос
      if (res.events.length || res.ovDone || res.rolled) {   // rolled: наступил новый день, ежедневная очередь поставлена заново
        this.settle(res, now)
      } else {
        render(now)
        this.sendDue(now)
        if (ticks % 60 === 0) keepAwake()   // постоянного опроса телефона нет (см. build)
      }
    },

    /** Обычное нажатие на кнопку занятия [i]: запуск моно-занятия (секундомер) / стоп. Очередь чередования ставится долгим нажатием (cellLong). */
    cellTap(i) {
      const now = Date.now()
      if (now - lpAt < 800 || view !== 'main') return
      if (i === lpCell && now - lpCellAt < 2000) return   // отпускание пальца после долгого нажатия на этой же кнопке
      this.settle(core.toggle(cur(), i, now), now)
    },

    /** Долгое нажатие на кнопку занятия [i]: ставится очередь чередования этого занятия и 🩸 (📖 → 📖🩸📖🩸…, 🩸 → 🩸🩸🩸…), не запускается: запуск — обычным
     *  нажатием на очередь; обычная очередь отложена и вернётся после удаления. Пока что-то идёт — ничего не происходит. */
    cellLong(i) {
      const now = Date.now()
      lpCell = i
      lpCellAt = now
      if (view !== 'main') return
      if (core.anyRunning(cur())) return
      const r = core.setMonoQueue(cur(), i, now)
      if (r) { this.settle(r, now); feedback('tick') }
    },

    /** Нажатие на значок очереди: на главном экране — то же, что короткое нажатие на зону, в которой стоит значок (queueTap); на розовом экране значок — верхняя часть экрана: зелёная пауза. */
    queueIconTap(k) {
      if (view === 'ov') { this.ovTopTap(); return }
      const cx = qCx[k]
      if (cx === undefined) return
      this.queueTap(lay.zoneOf(cx, ZE))
    },

    /** Короткое нажатие на зону очереди [c], когда ничего не идёт: в любом месте очереди — старт очереди (автостарт). Настройки — долгие нажатия (queueLong). */
    queueTap(c) {
      const now = Date.now()
      if (view !== 'main' || now - lpAt < 800) return
      if (c === lpZone && now - lpZoneAt < 2000) return   // отпускание пальца после долгого нажатия в этой же зоне
      if (core.anyRunning(cur())) return
      this.autoStart()   // старт очереди (автостарт) — по любому месту очереди
    },

    /** Открыть экран настройки длительности (только на главном экране и когда ничего не идёт). */
    setOpen() {
      if (view !== 'main' || core.anyRunning(cur())) return
      enterView('set')
      feedback('mode')
    },

    /** Закрыть экран настройки (долгое нажатие на нём): отпускание пальца потом не считается нажатием на главном экране. */
    setClose() {
      if (view !== 'set') return
      lpAt = Date.now()
      enterView('main')
      feedback('mode')
    },

    /** Открыть экран «как часто отдыхать» (только на главном экране и когда ничего не идёт). */
    restOpen() {
      if (view !== 'main' || core.anyRunning(cur())) return
      enterView('rest')
      feedback('mode')
    },

    /** Закрыть экран «как часто отдыхать» (долгое нажатие на нём): отпускание пальца потом не считается нажатием на главном экране. */
    restClose() {
      if (view !== 'rest') return
      lpAt = Date.now()
      enterView('main')
      feedback('mode')
    },

    /** Выбрать, как часто отдыхать: 0 — выкл., 1 / 2 — после каждого / каждого второго занятия (на экране; «каждого третьего» с 2.10 убрано). Сохраняется сразу; телефону ничего не уходит. */
    restPick(n) {
      if (view !== 'rest' || Date.now() - lpAt < 800) return   // отпускание пальца после долгого нажатия, которое открыло этот экран, — не выбор
      if (core.setRestFreq(ST, n)) save()
      renderRest()
      feedback('tick')
    },

    /** Выбрать пару отдыха и 🪦: 0 — выкл. (только отдых), 1 — 🌴 > 🪦 (сначала отдых, потом 🪦), 2 — 🪦 > 🌴 (сначала 🪦, потом отдых). Сохраняется сразу. */
    restTomb(n) {
      if (view !== 'rest' || Date.now() - lpAt < 800) return   // отпускание пальца после долгого нажатия, которое открыло этот экран, — не выбор
      if (core.setTombMode(ST, n)) save()
      renderRest()
      feedback('tick')
    },

    /** Переключить «Начало с 🩸» (запуск начинается с занятия) / «Начало с 🌴» (с отдыха) — там, где отдых включён (очереди и/или моно). */
    restStart() {
      if (view !== 'rest' || Date.now() - lpAt < 800) return   // отпускание пальца после долгого нажатия, которое открыло этот экран, — не выбор
      core.toggleRestStart(ST)
      save()
      renderRest()
      feedback('tick')
    },

    /** Включить / выключить отдых в очередях ('q') или в моно ('m'). */
    restTog(w) {
      if (view !== 'rest' || Date.now() - lpAt < 800) return   // отпускание пальца после долгого нажатия, которое открыло этот экран, — не выбор
      core.toggleRestMode(ST, w)
      save()
      renderRest()
      feedback('tick')
    },

    /** Выбрать, что настраивается: 'r' — отдых 🌴, 'w' — занятие 🩸. */
    setPick(sel) {
      if (view !== 'set' || Date.now() - lpAt < 800) return   // sel: 'r' — 🌴, 'z' — 🪦, 'w' — 🩸; отпускание пальца после долгого нажатия (оно открыло этот экран) — не выбор
      setSel = sel
      renderSet()
      feedback('tick')
    },

    /** Кнопка выбора k (core.DURS[k] минут) для выбранной эмодзи. Сохраняется сразу; телефону ничего не уходит. */
    setNum(k) {
      if (view !== 'set') return
      const now = Date.now()
      if (now - lpAt < 800) return   // то же: отпускание пальца после долгого нажатия
      if (core.setDur(ST, setSel, core.DURS[k], now)) { save(); this.sendDue(now) }
      renderSet()
      feedback('tick')
    },

    /** Долгое нажатие на значок очереди: то же, что на зону, в которой он стоит (на розовом экране — остановка). */

    queueIconLong(k) {
      if (view === 'ov') { this.ovExit(); return }
      const cx = qCx[k]
      if (cx === undefined) return
      this.queueLong(lay.zoneOf(cx, ZE))
    },

    /** Долгое нажатие на зону очереди: слева (0) — экран «как часто отдыхать», по центру (1) — экран настройки длительности (оба — только когда ничего не идёт); справа — удалить очередь чередования, если она стоит (обычную удалить нельзя).
     *  Зона и время запоминаются всегда: отпускание пальца после долгого нажатия не должно считаться коротким нажатием по этой же зоне. */
    queueLong(c) {
      if (view !== 'main') return
      lpZone = c
      lpZoneAt = Date.now()
      if (c === 2) { if (core.dropMonoQueue(cur(), Date.now())) { this.settle({}, Date.now()) } return }   // справа — удалить моно-очередь (обычную удалить нельзя)
      lpAt = Date.now()   // откроется экран настройки: отпускание пальца не должно считаться нажатием на нём
      if (c === 0) this.restOpen()   // как часто отдыхать
      else this.setOpen()            // длительность занятия и отдыха
    },

    /** Долгое нажатие по области занятий (на кнопке или между кнопками) на главном экране — показать журнал самодиагностики. */
    areaLong() {
      if (view === 'main') showJournal()
    },

    /** Автостарт очереди: запускается занятие, которое стоит в очереди первым; дальше — по порядку, до конца очереди. */
    autoStart() {
      const now = Date.now()
      if (!ST.queue.length) {   // 2.22: ежедневной очереди нет (выполнена до завтра) — нажатие по очереди запускает таймер 🏕️, если есть хотя бы одна
        const r = core.startCamp(cur(), now)
        this.settle(r.res, now)
        return
      }
      this.settle(core.startAuto(cur(), now), now)
    },

    /** Нажатие на розовый или зелёный экран. Розовый (на цифры): временная пауза 🩸 и возврат (core.tapOverlay). Зелёный: пауза кончается раньше срока, занятие
     *  продолжается с того же места (core.endPause). */
    ovTap() {
      const now = Date.now()
      if (view !== 'ov' || now - lpAt < 800) return
      const k = core.overlayKind(cur())
      if (k === 'g') {
        const r = core.endPause(cur(), now)
        this.settle(r.res, now)
        if (r.changed) feedback('tick')
        return
      }
      if (k !== 'a') return
      const r = core.tapOverlay(cur(), now)
      this.settle(r.res, now)
      if (r.changed) feedback('tick')
    },

    /** Нажатие на нижнюю часть зелёного экрана отдыха (с пальмой): отдых прерывается досрочно — в очереди сразу следующее занятие, в моно занятие продолжается. */
    restSkip() {
      const now = Date.now()
      if (view !== 'ov' || now - lpAt < 800 || (core.overlayKind(cur()) !== 'g' && core.overlayKind(cur()) !== 't') || !cur().q.p) return
      const r = core.skipRest(cur(), now)
      this.settle(r.res, now)
      if (r.changed) feedback('tick')
    },

    /** Нажатие на верхнюю часть розового экрана (очередь или 🔄 и эмодзи занятия): зелёная пауза на пять минут (core.startPause). */
    ovTopTap() {
      const now = Date.now()
      if (view !== 'ov' || now - lpAt < 800 || core.overlayKind(cur()) !== 'a') return
      const r = core.startPause(cur(), now)
      this.settle(r.res, now)
      if (r.changed) feedback('tick')
    },

    /** Долгое нажатие на розовый или зелёный экран: остановка совсем. */
    ovExit() {
      const now = Date.now()
      lpAt = now
      const r = core.stopAll(cur(), now)   // занятие шлёт пройденное время (и замороженное при паузе тоже)
      enterView('main')
      this.settle(r.res, now)
    },

    /** Открылся экран моно-занятия: показать, что есть, и запросить у телефона вкладку, соответствующую занятию (core.tabOf; список из памяти показывается, только если он той же вкладки). */
    tkOpen() {
      const n = core.tabOf(cur())
      if (tkListTab !== n && TK.tasks.length) { TK.tasks = []; tkSave() }   // в памяти список другой вкладки — не показываем чужое, пока телефон не ответит
      tkSynced = false
      tkLinkFail = false
      tkRedraw()
      this.tkPick(n)
    },

    /** Запросить у телефона вкладку n (0…5, первая = 0): он запоминает её и отвечает списком задач этой вкладки в её порядке (событие «qtab»). */
    tkPick(n) {
      const my = ++tkSeq
      const miss = () => {
        if (my !== tkSeq) return
        tkLinkFail = true
        tkRetry = Date.now() + TK_SYNC_RETRY
        if (!T.shownTasks(TK).length) guard('задачи', tkRedraw)
      }
      this.request({ method: 'u613.send', params: { t: 'qtab', n: n } })
        .then((res) => {
          if (my !== tkSeq) return           // позже запросили другую вкладку — этот ответ устарел
          const r = res && res.ok ? res.reply : null
          if (r && r.t === 'tasks' && Array.isArray(r.q)) {
            const first = !tkSynced
            tkSynced = true
            tkLinkFail = false
            tkTake(r.q, n)
            if (first && !T.shownTasks(TK).length) guard('задачи', tkRedraw)   // «Загрузка…» → «Очередь задач пуста»
          } else miss()
        })
        .catch(miss)
    },

    /** Долгое нажатие на задачу: задача выполнена. Перерисовка чуть позже, потому что кнопка, на которую нажали, сама удаляется. */
    tkDone(taskId) {
      const now = Date.now()
      lpAt = now
      const id = T.complete(TK, taskId, now)
      if (!id) return
      feedback('tick')
      tkSave()
      setTimeout(() => { guard('задачи', tkRedraw) }, 40)
      this.tkSendDue(now)
    },

    /** Отправить телефону одно неподтверждённое «задача выполнена» (по одному за раз). */
    tkSendDue(now) {
      if (tkInflight && now - tkInflightAt < 30000) return
      const owner = TK
      const d = T.due(owner, now, TK_SEND_GAP)
      if (!d.length) return
      const target = d[0]
      target.tried = now
      tkInflight = true
      tkInflightAt = now
      const id = target.id
      this.request({ method: 'u613.send', params: { t: 'tdone', id: id, tid: target.tid, ts: target.ts } })
        .then((res) => {
          tkInflight = false
          const r = res && res.ok ? res.reply : null
          if (r && r.t === 'ack' && r.id === id) {
            T.ack(owner, id)
            tkSynced = true
            tkLinkFail = false
            if (Array.isArray(r.q)) tkTake(r.q)
            else { tkSave(); guard('задачи', tkRedraw) }
            this.tkSendDue(Date.now())
          }
        })
        .catch(() => { tkInflight = false })
    },

    /** Спросить у телефона вид экрана (поле v в ответе, если телефон его присылает). Очередь занятий с телефоном не сверяется, баланса и цен больше нет. */
    syncPhone(force) {
      const now = Date.now()
      if (!force && syncing && now - syncAt < 30000) return
      syncing = true
      syncAt = now
      this.request({ method: 'u613.send', params: { t: 'sync' } })
        .then((res) => {
          syncing = false
          const r = res && res.ok ? res.reply : null
          if (r && r.v) guard('вид', () => setView(r.v))
        })
        .catch(() => { syncing = false })
    },

    /** Отправить телефону одно неподтверждённое событие (по одному за раз). */
    sendDue(now) {
      if (inflight && now - inflightAt < 30000) return
      const owner = ST
      const d = core.due(owner, now, SEND_GAP)
      if (!d.length) return
      const target = d[0]
      target.tried = now
      inflight = true
      inflightAt = now
      const id = target.id
      this.request({ method: 'u613.send', params: payloadFor(target) })
        .then((res) => {
          inflight = false
          const r = res && res.ok ? res.reply : null
          if (r && r.t === 'ack' && r.id === id) { core.ack(owner, id); save() }
          if (r && r.v) guard('вид', () => setView(r.v))
          if (r && r.t === 'ack' && r.id === id) this.sendDue(Date.now())
        })
        .catch(() => { inflight = false })
    }
  })
)
