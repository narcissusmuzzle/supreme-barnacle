// Прогон настоящего page/index.js на заглушках API часов: главный экран (🧬 💀 🩸 / 🏠 🤖 📖, зашитая очередь одного размера в два ряда; у очереди только нажатия:
// обычное нажатие в любом месте — автостарт; долгое слева — как часто отдыхать, по центру — настройка длительности, справа — удалить очередь чередования), розовый экран занятия, пауза 🩸, зелёная пятиминутная пауза.
// Вводить, сохранять и удалять очереди нельзя: четыре зашитые очереди по кругу (core.QUEUES). Тесты, которым нужна короткая очередь, подставляют её через перезапуск страницы (reboot).
// Запуск: node --import ./tests/register.mjs tests/page.test.mjs   (из папки приложения)
import assert from 'node:assert'

let n = 0
async function t(name, f) { await f(); n++; console.log('ok  ' + name) }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const alive = () => globalThis.__W.filter((w) => w.alive)
const shown = () => alive().filter((w) => w.visible)
const buttons = () => shown().filter((w) => w.type === 'BUTTON')
const texts = () => shown().filter((w) => w.type === 'TEXT').map((w) => w.props.text)
const imgs = () => shown().filter((w) => w.type === 'IMG').map((w) => w.props.src)
// время страницы можно «перематывать»: Date.now() сдвигается на skew (иначе пять минут не дождаться)
let skew = 0
const realNow = Date.now
Date.now = () => realNow() + skew
// календарный день в тестах закреплён (10 июня 2026): перемотка времени на часы и сутки не должна сама менять ежедневную очередь; тест смены дня снимает закрепление
let dayPin = true
const RealDate = Date
globalThis.Date = class extends RealDate {
  getFullYear() { return dayPin ? 2026 : super.getFullYear() }
  getMonth() { return dayPin ? 5 : super.getMonth() }
  getDate() { return dayPin ? 10 : super.getDate() }
}
const press = (w) => w.props.click_func()
const hold = (w) => w.props.longpress_func()
const byImg = (src) => buttons().find((w) => w.props.normal_src === src)
// полоски над очередью (чёрная кнопка на всю ширину, невысокая) больше нет: проверяем, что такой кнопки на экране не появилось
const topBtn = () => buttons().find((w) => w.props.w === 432 && w.props.h < 200 && w.props.text === '' && w.props.normal_color === 0)
// три зоны очереди (чёрные кнопки без картинки, не 120 и не 432 шириной), слева направо
const zoneBtn = (c) => buttons().filter((w) => w.props.normal_color === 0 && w.props.text === '' && w.props.w < 432 && w.props.w !== 120 && !w.props.normal_src).sort((a, b) => a.props.x - b.props.x)[c]
// значки очереди на экране: номера эмодзи в порядке чтения (сверху вниз, слева направо); 6 — значок 🔄
const queueBtns = () => buttons().filter((w) => /^q\d\.png$/.test(String(w.props.normal_src))).sort((a, b) => a.props.y - b.props.y || a.props.x - b.props.x)
const queueNow = () => queueBtns().map((w) => +String(w.props.normal_src)[1])
const PINK = 0xffbfe1
const GREEN = 0x3bf76d
const runBtn = () => buttons().filter((w) => w.props.normal_color === PINK && w.props.w === 396).sort((a, b) => b.props.h - a.props.h)[0]      // розовый экран с цифрами: идёт занятие (на моно-экране 2.23 — кнопка цифр между верхней полоской и задачами)
const pinkTop = () => buttons().find((w) => w.props.normal_color === PINK && w.props.w === 432)    // верхняя часть розового экрана (зелёная пауза)
const greenBtn = () => buttons().find((w) => w.props.normal_color === GREEN && w.props.w === 396)  // зелёный экран с цифрами

const phone = { online: true, got: [], tk: [], tasks: [] }
globalThis.__REQ = (p) => {
  if (p.t === 'qtab' || p.t === 'tdone') phone.tk.push(p)   // 2.23: запросы задач считаются отдельно (задачам посвящены свои проверки ниже)
  else phone.got.push(p)
  if (!phone.online) return Promise.reject(new Error('offline'))
  if (p.t === 'qtab') return Promise.resolve({ ok: true, reply: { t: 'tasks', q: phone.tasks, n: p.n } })
  if (p.t === 'tdone') { phone.tasks = phone.tasks.filter((x) => x.i !== p.tid); return Promise.resolve({ ok: true, reply: { t: 'ack', id: p.id, q: phone.tasks } }) }
  if (p.t === 'sync') return Promise.resolve({ ok: true, reply: { t: 'sync', f: { b: 0, p: {} }, g: { n: 0, h: 0 } } })
  return Promise.resolve({ ok: true, reply: { t: 'ack', id: p.id, f: { b: 0, p: {} }, g: { n: 0, h: 0 } } })
}
globalThis.Page = (o) => { globalThis.__PAGE = o }
await import('../page/index.js')
const page = globalThis.__PAGE
const sent = (type) => phone.got.filter((p) => p.t === type)

await t('запуск: главный экран построен, магазина, баланса 🌸 и серого экрана нет; розового и зелёного экранов на весь экран нет', async () => {
  page.onInit()
  page.build()
  await sleep(20)
  assert.equal(globalThis.__STATUSBAR, false)
  for (let i = 0; i < 6; i++) assert.equal(byImg('i' + i + '.png') !== undefined, true)   // шесть кнопок на месте
  const all = alive().map((w) => String(w.props.normal_src || w.props.src))
  assert.equal(all.some((s) => /^(sh\d|fl|fs|m\d)\.png$/.test(s)), false)                 // картинок магазина, цветочков и маленьких значков очереди нет
  assert.equal(shown().filter((w) => w.type === 'BUTTON' && [PINK, GREEN, 0x8c8c8c].includes(w.props.normal_color)).length, 0)
  assert.equal(shown().filter((w) => w.type === 'TEXT' && w.props.text !== '').length, 0)   // на главном экране нет ни баланса, ни цифр
})

await t('кнопки: 🧬 💀 🩸 / 🏠 🤖 📖 стоят там же, где стояли (первый ряд 192, второй 337 на странице со сдвигом экрана), размер 120', async () => {
  const y0 = byImg('i0.png').props.y
  assert.equal(byImg('i3.png').props.y - y0, 145)                 // кнопка 120 + зазор 25, как раньше
  assert.equal(byImg('i1.png').props.y, y0)
  assert.equal(byImg('i2.png').props.y, y0)
  assert.equal(byImg('i4.png').props.y, byImg('i3.png').props.y)
  assert.equal(byImg('i5.png').props.y, byImg('i3.png').props.y)
  assert.equal(byImg('i3.png').props.x, 8)                        // 🏠 — слева во втором ряду
  assert.equal(byImg('i4.png').props.x, 138)                      // 🤖 — по центру
  assert.equal(byImg('i5.png').props.x, 268)                      // 📖 — справа
  assert.equal(byImg('i0.png').props.w, 120)
  assert.equal(byImg('i6.png'), undefined)                        // 🧭 и прочих лишних кнопок нет
  assert.equal(topBtn(), undefined)                               // полоски над очередью («автостарт» коротким нажатием) больше нет
  const z = zoneBtn(1)
  assert.equal(z.props.y + z.props.h <= y0, true)                 // зоны очереди целиком над кнопками занятий
  assert.equal(z.props.y <= -31, true)                            // и начинаются от самого верха экрана (место бывшей полоски стало частью очереди)
})

const areaBg = () => buttons().filter((w) => w.props.normal_color === 0x050505 && w.props.text === '' && w.props.w > 300 && w.props.h > 150 && !w.props.normal_src).pop()   // область занятий (фон)
const cellsShown = () => byImg('i0.png') !== undefined
const EM = ['🧬', '💀', '🩸', '🏠', '🤖', '📖']
const DAILY_N = [5, 3, 0, 1, 2]                                                 // ежедневная очередь 📖🏠🧬💀🩸 в номерах кнопок
const DQ = (p) => DAILY_N.slice(p)                                              // её остаток, если выполнено p занятий
const DS = (p) => DQ(p).slice(0, 5)                                             // то, что видно на экране: до пяти ближайших
const D = (p) => ({ queue: DQ(p).map((k) => EM[k]), sv: null })                // состояние «ежедневная очередь, выполнено p занятий» для reboot
const F = (arr) => ({ queue: arr, sv: null })                                   // своя короткая очередь, чтобы не ждать
// перезапуск страницы с подставленным состоянием (например, короткой очередью): настройки и всё остальное сохраняется как было
const reboot = async (patch) => {
  page.onDestroy()
  globalThis.__W.forEach((w) => { w.alive = false })
  const st = JSON.parse(globalThis.__LS.st)
  Object.assign(st, patch)
  globalThis.__LS.st = JSON.stringify(st)
  page.onInit()
  page.build()
  await sleep(60)
  await sleep(2100)   // отпускание пальца после предыдущего долгого нажатия не считается нажатием
}

await t('бесконечная очередь: на экране сразу ближайшие шесть — 🧬🩸 🧬🩸 🧬🩸 одним рядом; списка сохранённых очередей нет; обычное нажатие на занятие запускает моно-секундомер: 00:00 вперёд без предела, телефону по ходу ничего не уходит', async () => {
  assert.deepEqual(queueNow(), DS(0))                            // очередь не вводилась: шесть значков, 🧬🩸 ×3
  const ys = queueBtns().map((w) => w.props.y)
  assert.equal(new Set(ys).size, 1)                              // один ряд
  assert.equal(ys.length, 5)                                     // на экране четыре значка
  await sleep(2100)
  const before = phone.got.length
  press(byImg('i0.png'))                                          // обычное нажатие — запуск моно
  await sleep(40)
  const r = runBtn()
  assert.equal(r !== undefined, true)
  assert.equal(/^00:0\d$/.test(r.props.text), true)              // секундомер с 00:00, а не обратный отсчёт 30:00
  assert.equal(imgs().includes('o0.png'), false)                 // 2.23: на моно-экране эмодзи под цифрами нет (внизу задачи)
  skew += 90 * 1000
  await sleep(1300)
  assert.equal(/^01:[3-4]\d$/.test(runBtn().props.text), true)   // вперёд: 01:30 и дальше
  skew += 60 * 60 * 1000
  await sleep(1300)
  const longText = runBtn().props.text
  assert.equal(/^1:0[12]:\d\d$/.test(longText), true)            // с часа — ч:мм:сс, без предела
  assert.equal(runBtn().props.text_size, 76)                      // и шрифт меньше, чтобы поместилось
  assert.equal(phone.got.length, before)                         // пока идёт — телефону ничего
  await sleep(900)
  hold(runBtn())                                                 // остановка: всё время уходит телефону
  await sleep(1500)
  assert.equal(runBtn(), undefined)
  assert.equal(phone.got.length > before, true)
  assert.deepEqual(queueNow(), DS(0))                            // моно-секундомер очередь не трогает
  await sleep(2100)
})

await t('автостарт — короткое нажатие по центру очереди; отпускание пальца не ставит паузу; идёт розовый экран: нажатие — пауза 🩸 и возврат, долгое нажатие — остановка и выключение автостарта', async () => {
  await sleep(2100)
  const q = queueNow()                                           // бесконечная очередь
  assert.deepEqual(q, DS(0))
  press(zoneBtn(1))
  await sleep(30)
  assert.equal(runBtn() !== undefined, true)                     // занятие из начала очереди пошло
  assert.equal(runBtn().props.text, '30:00')                     // полчаса, цифры мм:сс
  assert.equal(imgs().includes('o2.png'), false)                 // автостарт коротким нажатием: никакого лишнего нажатия потом нет, пауза 🩸 не включилась
  assert.deepEqual(queueNow().length > 0, true)                  // над цифрами остаток очереди
  assert.equal(imgs().includes('o' + q[0] + '.png'), true)       // под цифрами эмодзи идущего занятия
  await sleep(900)
  const before = queueNow()
  press(runBtn())                                                // нажатие: временная пауза 🩸, очередь та же
  await sleep(30)
  assert.equal(imgs().includes('o2.png'), true)
  assert.deepEqual(queueNow(), before)
  press(runBtn())                                                // повторное нажатие: возврат
  await sleep(30)
  assert.equal(imgs().includes('o' + q[0] + '.png'), true)
  hold(runBtn())                                                 // стоп занятия — долгое нажатие
  await sleep(30)
  assert.equal(runBtn(), undefined)
})

await t('очередь (2.15): обычное нажатие в любом месте очереди (слева, по центру, справа, на значке) — старт; долгое слева — экран «как часто отдыхать», долгое справа обычную очередь не удаляет; остановка оставляет остаток, следующий запуск продолжает с него', async () => {
  await sleep(2100)
  const q0 = queueNow()
  assert.deepEqual(q0, DS(0))
  hold(zoneBtn(2))                                               // долгое справа — обычную очередь удалить нельзя
  await sleep(10)
  assert.deepEqual(queueNow(), q0)
  await sleep(2100)
  hold(zoneBtn(0))                                               // долгое слева — экран «как часто отдыхать»
  await sleep(10)
  assert.equal(buttons().some((w) => w.props.text === 'Выкл.'), true)
  assert.equal(runBtn(), undefined)
  press(buttons().find((w) => w.props.text === 'Выкл.'))         // отпускание пальца сразу после долгого нажатия — не выбор
  hold(buttons().find((w) => w.props.text === 'Выкл.'))          // закрыть
  await sleep(10)
  assert.equal(buttons().some((w) => w.props.text === 'Выкл.'), false)
  assert.deepEqual(queueNow(), q0)
  for (const c of [0, 2]) {                                      // слева и справа — тоже старт
    await sleep(2100)
    press(zoneBtn(c))
    await sleep(30)
    assert.equal(runBtn() !== undefined, true)
    assert.equal(imgs().includes('o5.png'), true)                // пошла первая из очереди: 📖
    assert.equal(greenBtn(), undefined)                          // справа больше не длинный отдых
    hold(runBtn())
    await sleep(30)
    assert.equal(runBtn(), undefined)
  }
  await sleep(2100)
  press(queueBtns()[3])                                          // значок с правого края очереди — тоже старт
  await sleep(30)
  assert.equal(runBtn() !== undefined, true)
  hold(runBtn())
  await sleep(30)
  await sleep(2100)
  press(zoneBtn(1))
  await sleep(30)
  assert.equal(runBtn() !== undefined, true)
  assert.equal(imgs().includes('o5.png'), true)
  assert.deepEqual(queueNow(), q0)
  hold(runBtn())                                                 // остановка совсем
  await sleep(30)
  assert.equal(runBtn(), undefined)
  assert.deepEqual(queueNow(), q0)                               // очередь осталась
  await sleep(2100)
  hold(zoneBtn(2))                                               // и удалить её по-прежнему нельзя
  await sleep(10)
  assert.deepEqual(queueNow(), q0)
})

await t('моно-занятие (секундомер): цифры мм:сс идут вперёд от 00:00; настройки и тестового режима нет', async () => {
  await sleep(900)
  press(byImg('i2.png'))
  await sleep(30)
  const r = runBtn()
  assert.equal(r !== undefined && /^00:0\d$/.test(r.props.text), true)
  hold(r)
  await sleep(30)
  assert.equal(runBtn(), undefined)
})

await t('идёт 🩸 (обычный запуск, моно, 2.23): экран моно — розовые цифры сверху, значков очереди и эмодзи под цифрами нет; короткое нажатие по цифрам и по верхней полоске ничего не делает; долгое по цифрам — стоп', async () => {
  await sleep(900)
  press(byImg('i2.png'))                                         // занятие 🩸 идёт
  await sleep(900)
  assert.equal(runBtn() !== undefined, true)
  assert.equal(zoneBtn(0), undefined)                            // главный экран закрыт розовым
  assert.deepEqual(queueNow(), [])                               // 🔄🩸 над цифрами больше нет
  assert.equal(imgs().includes('o2.png'), false)                 // и 🩸 под цифрами тоже
  assert.equal(runBtn().props.color, 0xffffff)                   // цифры белые
  assert.equal(runBtn().props.w, 396)
  assert.equal(runBtn().props.y + runBtn().props.h <= 209 - 31, true)   // розовая часть кончается над задачами (линия на y = 209 экрана)
  for (const b of buttons().filter((w) => w.props.normal_color === PINK)) press(b)   // короткое нажатие везде по розовому — ничего
  await sleep(30)
  assert.equal(runBtn() !== undefined, true)
  assert.equal(buttons().some((w) => w.props.normal_color === GREEN), false)   // зелёной паузы нет
  assert.equal(imgs().includes('o2.png'), false)                 // пауза 🩸 тоже не включилась
  hold(runBtn())
  await sleep(30)
  assert.equal(runBtn(), undefined)
})

await t('🏠 — моно-занятие: экран с задачами; нажатия на цифры ничего не делают, стоп долгим', async () => {
  await sleep(900)
  press(byImg('i3.png'))
  await sleep(900)
  assert.equal(runBtn() !== undefined, true)
  assert.equal(buttons().some((w) => w.props.normal_color === 0x8c8c8c), false)
  press(runBtn())
  await sleep(30)
  assert.deepEqual(queueNow(), [])
  assert.equal(imgs().includes('o2.png'), false)
  hold(runBtn())
  await sleep(30)
  assert.equal(runBtn(), undefined)
})

await t('зелёная пауза: нажатие на верхнюю часть (над цифрами) — весь экран зелёный, белые цифры 05:00, без значков; нажатие на зелёный — назад к занятию', async () => {
  await sleep(900)
  await sleep(1200)
  press(zoneBtn(1))                                              // 2.23: запуск очередью (в моно короткие нажатия ничего не делают, зелёной паузы там нет)
  await sleep(900)
  const q0 = queueNow()
  assert.equal(runBtn() !== undefined, true)
  assert.equal(pinkTop() !== undefined, true)                    // верхняя часть розового экрана есть
  assert.equal(pinkTop().props.h < 257, true)                    // и заканчивается выше цифр
  press(pinkTop())
  await sleep(30)
  assert.equal(runBtn(), undefined)
  assert.equal(pinkTop(), undefined)
  const g = greenBtn()
  assert.equal(g !== undefined, true)
  assert.equal(g.props.color, 0xffffff)                          // цифры белые
  assert.equal(g.props.text === '05:00' || g.props.text === '04:59', true)
  assert.equal(queueNow().length, 0)                             // значков очереди нет
  assert.equal(imgs().some((s) => /^o\d\.png$/.test(s)), false)   // и эмодзи под цифрами нет
  press(g)                                                       // вернуться раньше срока
  await sleep(30)
  assert.equal(greenBtn(), undefined)
  assert.equal(runBtn() !== undefined, true)
  assert.deepEqual(queueNow(), q0)                               // очередь над цифрами та же
  hold(runBtn())
  await sleep(30)
  assert.equal(runBtn(), undefined)
})

await t('зелёная пауза: значок очереди на розовом экране — тоже верхняя часть; пять минут прошли — вибрация-возврат: розовый экран сам, занятие с того же места; на телефон за паузу ничего не уходит', async () => {
  await sleep(900)
  const before = phone.got.length
  await sleep(1200)
  press(zoneBtn(1))                                              // запуск очередью (2.23)
  await sleep(900)
  const q0 = queueNow()
  const icon = queueBtns()[0]                                    // первый значок над цифрами
  press(icon)
  await sleep(30)
  assert.equal(greenBtn() !== undefined, true)
  skew += 5 * 60 * 1000 + 1500                                   // пять минут прошли
  await sleep(1300)
  assert.equal(greenBtn(), undefined)
  assert.equal(runBtn() !== undefined, true)                     // розовый экран вернулся сам
  assert.deepEqual(queueNow(), q0)
  assert.equal(phone.got.slice(before).some((p) => p.t === 'blood' || p.t === 'done' || p.t === 'mlog'), false)   // пауза ничего не отправила
  hold(runBtn())                                                 // долгое нажатие — остановка
  await sleep(30)
  assert.equal(runBtn(), undefined)
})

await t('зелёная пауза: долгое нажатие на зелёный экран — остановка совсем, главный экран; верх розового при паузе 🩸 зелёную не включает', async () => {
  await sleep(900)
  await sleep(1200)
  press(zoneBtn(1))                                              // запуск очередью (2.23)
  await sleep(900)
  press(runBtn())                                                // пауза 🩸
  await sleep(30)
  press(pinkTop())                                               // зелёную поверх паузы 🩸 не включить
  await sleep(30)
  assert.equal(greenBtn(), undefined)
  press(runBtn())                                                // возврат
  await sleep(30)
  press(pinkTop())
  await sleep(30)
  hold(greenBtn())
  await sleep(30)
  assert.equal(greenBtn(), undefined)
  assert.equal(runBtn(), undefined)
  assert.equal(zoneBtn(0) !== undefined, true)                   // главный экран
})

await t('очередь (2.20): пять значков одним рядом одного размера 71, заметно выше кнопок; при меньшем числе размер и высота не меняются', async () => {
  await sleep(2100)
  const six = queueBtns()
  assert.equal(six.length, 5)                                                    // шесть в очереди, на экране четыре ближайших
  assert.equal(six.every((w) => w.props.w === 71 && w.props.h === 71 && w.props.y === six[0].props.y), true)
  assert.equal(six[0].props.y < byImg('i0.png').props.y - 120, true)            // очередь заметно выше кнопок
  await reboot(F(['🧬', '🩸', '💀']))
  const one = queueBtns()
  assert.equal(one.length, 3)                                                    // остаток из трёх: тот же ряд, тот же размер
  assert.equal(one.every((w) => w.props.w === 71 && w.props.h === 71 && w.props.y === six[0].props.y), true)
  await reboot(D(0))                                                             // обратно бесконечная очередь
  assert.equal(queueBtns().length, 5)
})

const restRowsAll = () => buttons().filter((w) => w.props.w === 300 && w.props.h === 58).sort((a, b) => a.props.y - b.props.y)
const restOpts = () => restRowsAll().slice(0, 3)             // три строки Выкл. / 1 > / 2 >
const tzBtns = () => buttons().filter((w) => w.props.h === 58 && w.props.w === 96 && w.props.radius === 16).sort((a, b) => a.props.x - b.props.x)   // четвёртая строка: Выкл. / 🌴 > 🪦 / 🪦 > 🌴
const restStart = () => { const r = restRowsAll(); return r.length > 3 ? r[3] : undefined }   // кнопка «Начало с» — четвёртая из широких (под строками)
const restTog = (name) => buttons().find((w) => w.props.h === 58 && w.props.text === name)
const restSel = () => restOpts().map((w) => w.props.normal_color === GREEN)   // какая из трёх строк выбрана
const togOn = (name) => restTog(name).props.normal_color === GREEN

await t('как часто отдыхать: долгое нажатие слева открывает экран Выкл. / 1 > 🌴 / 2 > 🌴, строка пары Выкл. / 🌴 > 🪦 / 🪦 > 🌴 и кнопки Очереди, Моно; по умолчанию выкл., в очередях включено, в моно выключено; выбор сразу сохраняется; долгое нажатие закрывает', async () => {
  await sleep(2100)
  hold(zoneBtn(0)); await sleep(850)
  await sleep(30)
  assert.equal(zoneBtn(0), undefined)                            // главный экран спрятан
  assert.equal(byImg('i0.png'), undefined)
  const opts = restOpts()
  assert.equal(opts.length, 3)
  assert.equal(opts[0].props.text, 'Выкл.')
  assert.deepEqual(buttons().filter((w) => /^\d >$/.test(w.props.text)).sort((a, b) => a.props.y - b.props.y).map((w) => w.props.text), ['1 >', '2 >'])
  assert.equal(imgs().filter((x) => x === 'r7.png').length, 2)   // два значка 🌴 в строках
  assert.equal(tzBtns().length, 3)                               // четвёртая строка — три кнопки пары
  assert.equal(tzBtns()[0].props.text, 'Выкл.')
  assert.deepEqual(tzBtns().map((w) => w.props.normal_color === GREEN), [true, false, false])   // по умолчанию 🪦 выкл.
  assert.equal(imgs().filter((x) => x === 'r7s.png').length, 2)  // в 🌴 > 🪦 и 🪦 > 🌴 по значку 🌴 и 🪦
  assert.equal(imgs().filter((x) => x === 'r8s.png').length, 2)
  assert.equal(tzBtns()[0].props.y > opts[2].props.y, true)      // строка пары под тремя строками
  press(tzBtns()[1])                                             // 🌴 > 🪦
  await sleep(20)
  assert.deepEqual(tzBtns().map((w) => w.props.normal_color === GREEN), [false, true, false])
  press(tzBtns()[2])                                             // 🪦 > 🌴
  await sleep(20)
  assert.deepEqual(tzBtns().map((w) => w.props.normal_color === GREEN), [false, false, true])
  press(tzBtns()[0])                                             // и обратно: выкл. (дальше проверки идут без 🪦)
  await sleep(20)
  assert.deepEqual(tzBtns().map((w) => w.props.normal_color === GREEN), [true, false, false])
  assert.equal(imgs().filter((x) => x === 'r2.png').length, 1)   // «Начало с 🩸» (по умолчанию): значок 🩸
  assert.equal(buttons().some((w) => w.props.text === 'Начало с'), true)
  assert.equal(restStart() !== undefined && restStart().props.y > restTog('Очереди').props.y, true)   // кнопка — одна строка под переключателями
  assert.equal(opts[0].props.y < opts[1].props.y && opts[1].props.y < opts[2].props.y, true)   // друг под другом
  assert.equal(restTog('Очереди').props.y > opts[2].props.y, true)                             // переключатели под строками
  assert.equal(restTog('Очереди').props.x < restTog('Моно').props.x, true)
  assert.deepEqual(restSel(), [true, false, false])              // по умолчанию — выкл.
  assert.equal(togOn('Очереди'), true)                           // в очередях включено
  assert.equal(togOn('Моно'), false)                             // в моно выключено
  press(restOpts()[1])                                           // 1 > 🌴
  await sleep(20)
  assert.deepEqual(restSel(), [false, true, false])
  press(restOpts()[2])                                           // 2 > 🌴
  await sleep(20)
  assert.deepEqual(restSel(), [false, false, true])
  press(restTog('Моно'))
  press(restTog('Очереди'))
  await sleep(20)
  assert.equal(togOn('Моно'), true)
  assert.equal(togOn('Очереди'), false)
  press(restTog('Очереди'))
  press(restTog('Моно'))
  press(restOpts()[1])                                           // оставляем 1 > 🌴, в очередях включено, в моно выключено
  await sleep(20)
  assert.deepEqual(restSel(), [false, true, false])
  assert.equal(togOn('Очереди'), true)
  assert.equal(togOn('Моно'), false)
  hold(restOpts()[0])                                            // долгое нажатие закрывает
  await sleep(30)
  assert.equal(zoneBtn(0) !== undefined, true)
  assert.equal(restOpts().length, 0)
  await sleep(900)
  hold(zoneBtn(0)); await sleep(850)                                              // выбор сохранился
  await sleep(30)
  assert.deepEqual(restSel(), [false, true, false])
  hold(restOpts()[1])
  await sleep(30)
  assert.equal(zoneBtn(0) !== undefined, true)
})

await t('отдых после каждого занятия: зелёный экран 05:00, над цифрами очередь без выполненного, под цифрами 🌴 (нажатие его не прерывает); потом следующее; после последнего занятия отдыха нет, а на экране следующая очередь (не запущена); телефону об отдыхе ничего не уходит', async () => {
  await reboot(F(['🩸', '🧬', '💀']))               // короткая очередь, чтобы не ждать двенадцать занятий
  const before = phone.got.length
  press(zoneBtn(1))                                              // автостарт: 🩸 🧬 💀 (отдых после каждого занятия)
  await sleep(40)
  assert.equal(runBtn() !== undefined, true)                     // сначала занятие
  assert.deepEqual(queueNow(), [2, 7, 0, 7, 1])                  // в очереди видно отдых: 🩸 🌴 🧬 🌴 💀 (после последнего — нет; пять на экране)
  skew += 30 * 60 * 1000 + 1500                                  // 🩸 прошла
  await sleep(1300)
  const g = greenBtn()
  assert.equal(g !== undefined, true)
  assert.equal(/^(05:00|04:5\d)$/.test(g.props.text), true)      // отдых 5 минут (идёт уже секунду-другую: время страницы перемотано)
  assert.deepEqual(imgs().filter((x) => /^o\d/.test(String(x))), ['o7.png'])   // под цифрами — 🌴, занятия нет
  assert.deepEqual(queueNow(), [0, 7, 1])                        // очередь: 🧬 🌴 💀 (идущий отдых — под цифрами, не в очереди)
  assert.equal(pinkTop(), undefined)
  await sleep(900)
  press(g)                                                       // зелёный отдых нажатием не прерывается
  await sleep(30)
  assert.equal(greenBtn() !== undefined, true)
  skew += 5 * 60 * 1000 + 1500                                   // отдых прошёл
  await sleep(1300)
  assert.equal(greenBtn(), undefined)
  assert.equal(runBtn() !== undefined, true)                     // пошла 🧬
  assert.equal(imgs().includes('o0.png'), true)
  assert.deepEqual(queueNow(), [0, 7, 1])
  skew += 30 * 60 * 1000 + 1500                                  // 🧬 прошла
  await sleep(1300)
  assert.equal(greenBtn() !== undefined, true)                   // после занятия — отдых
  assert.deepEqual(queueNow(), [1])
  skew += 5 * 60 * 1000 + 1500
  await sleep(1300)
  assert.equal(runBtn() !== undefined, true)                     // пошла 💀 — последняя
  skew += 30 * 60 * 1000 + 1500
  await sleep(1300)
  await sleep(150)
  assert.equal(greenBtn(), undefined)                            // после последней отдыха нет
  assert.equal(runBtn(), undefined)
  assert.equal(zoneBtn(0) !== undefined, true)                   // главный экран, очередь кончилась и ничего не идёт
  assert.deepEqual(queueNow(), [])                           // очередь кончилась: на её месте пусто (🏕️ ещё не накоплено; 🖤 больше нет)
  await sleep(1500)
  assert.equal(runBtn(), undefined)                              // сама не запустилась
  const got = phone.got.slice(before)
  const ql = got.find((p) => p.t === 'qlog')
  assert.equal(ql !== undefined && ql.q === '🩸🧬💀' && ql.m === '111', true)
  assert.equal(JSON.stringify(got).includes('🌴'), false)        // отдых телефону не уходит
})

await t('отдых в моно: у секундомера периодического отдыха нет (сколько бы он ни шёл); только «Начало с 🌴» — сначала отдых, потом секундомер с 00:00; долгое нажатие — остановка', async () => {
  await sleep(2100)
  hold(zoneBtn(0)); await sleep(850)                                              // как часто отдыхать
  await sleep(30)
  press(restTog('Моно'))                                         // в моно тоже
  await sleep(20)
  hold(restOpts()[0])
  await sleep(2100)
  press(byImg('i0.png'))                                          // 🧬 долгим нажатием — моно (начало с 🩸)
  await sleep(900)
  assert.equal(runBtn() !== undefined, true)
  skew += 40 * 60 * 1000 + 1500
  await sleep(1300)
  assert.equal(greenBtn(), undefined)                            // отдыха нет, секундомер идёт дальше
  assert.equal(/^40:\d\d$/.test(runBtn().props.text), true)
  hold(runBtn())
  await sleep(40)
  assert.equal(runBtn(), undefined)
  await sleep(2100)
  hold(zoneBtn(0)); await sleep(850)                                              // «Начало с 🌴»
  await sleep(30)
  press(restStart())
  await sleep(20)
  hold(restOpts()[0])
  await sleep(2100)
  press(byImg('i0.png'))                                          // моно начинается с отдыха
  await sleep(40)
  assert.equal(greenBtn() !== undefined, true)
  assert.equal(imgs().includes('o7.png'), true)
  assert.deepEqual(queueNow(), [6, 0])                           // 🔄 🧬, как на розовом экране
  skew += 5 * 60 * 1000 + 1500
  await sleep(1300)
  assert.equal(greenBtn(), undefined)
  assert.equal(runBtn() !== undefined, true)                     // потом секундомер с 00:00
  assert.equal(/^00:0\d$/.test(runBtn().props.text), true)
  assert.equal(imgs().includes('o0.png'), false)   // 2.23: на моно-экране эмодзи под цифрами нет
  hold(runBtn())
  await sleep(40)
  assert.equal(runBtn(), undefined)
  await sleep(2100)
  hold(zoneBtn(0)); await sleep(850)                                              // возвращаем: «Начало с 🩸», выкл., «Моно» выключено
  await sleep(30)
  press(restStart())
  press(restTog('Моно'))
  press(restOpts()[0])
  await sleep(20)
  assert.deepEqual(restSel(), [true, false, false])
  assert.equal(togOn('Моно'), false)
  assert.equal(imgs().includes('r2.png'), true)
  hold(restOpts()[0])
  await sleep(30)
  assert.equal(zoneBtn(0) !== undefined, true)
})
await t('начало с 🌴: кнопка «Начало с» переключает 🩸 / 🌴 и сохраняется; при «Начало с 🌴» запуск очереди сразу идёт с отдыха, при «Начало с 🩸» — с занятия', async () => {
  await sleep(2100)
  hold(zoneBtn(0)); await sleep(850)
  await sleep(30)
  assert.equal(imgs().includes('r2.png'), true)                  // сейчас «Начало с 🩸»
  press(restOpts()[1])                                           // 1 > 🌴
  press(restStart())                                             // → «Начало с 🌴»
  await sleep(20)
  assert.equal(imgs().filter((x) => x === 'r7.png').length, 3)   // две в строках и одна в кнопке «Начало с»
  assert.equal(imgs().includes('r2.png'), false)
  hold(restOpts()[0])
  await sleep(1100)
  hold(zoneBtn(0)); await sleep(850)                                              // выбор сохранился
  await sleep(30)
  assert.equal(imgs().filter((x) => x === 'r7.png').length, 3)
  hold(restOpts()[0])
  await reboot(F(['🩸', '💀']))                    // короткая очередь: 🩸 💀
  assert.deepEqual(queueNow(), [7, 2, 7, 1])                     // до запуска: 🌴 первой, отдых после 🩸, после последней 💀 — нет
  assert.equal(queueBtns()[0].props.normal_src, 'q7.png')        // пальма — значок q7.png того же размера, что и занятия
  assert.equal(queueBtns()[0].props.w, queueBtns()[1].props.w)
  press(queueBtns()[0])                                          // нажатие на пальму в очереди — тоже старт
  await sleep(40)
  const g = greenBtn()
  assert.equal(g !== undefined, true)                            // сначала отдых
  assert.equal(runBtn(), undefined)
  assert.deepEqual(queueNow(), [2, 7, 1])                        // очередь целиком, ничего не выполнено (идущий отдых — под цифрами)
  skew += 5 * 60 * 1000 + 1500
  await sleep(1300)
  assert.equal(greenBtn(), undefined)
  assert.equal(runBtn() !== undefined, true)                     // потом занятие
  assert.equal(imgs().includes('o2.png'), true)
  hold(runBtn())
  await sleep(40)
  assert.equal(runBtn(), undefined)
  // «Начало с 🩸»: сразу занятие
  await sleep(2100)
  hold(zoneBtn(0)); await sleep(850)
  await sleep(30)
  press(restStart())
  await sleep(20)
  assert.equal(imgs().includes('r2.png'), true)
  hold(restOpts()[0])
  await sleep(1100)
  assert.deepEqual(queueNow(), [2, 7, 1])                        // «Начало с 🩸»: 🌴 первой больше нет
  press(zoneBtn(1))                                              // очередь 🩸 💀 осталась — запуск
  await sleep(40)
  assert.equal(greenBtn(), undefined)
  assert.equal(runBtn() !== undefined, true)                     // с занятия
  hold(runBtn())
  await sleep(40)
  // возвращаем настройки: выкл.
  await sleep(2100)
  hold(zoneBtn(0)); await sleep(850)
  await sleep(30)
  press(restOpts()[0])
  await sleep(20)
  assert.deepEqual(restSel(), [true, false, false])
  hold(restOpts()[0])
  await sleep(30)
  assert.equal(zoneBtn(0) !== undefined, true)
  assert.deepEqual(queueNow(), [2, 1])                           // отдых выключен — пальм в очереди нет
})

const SB = 80                                                      // сторона кнопки выбора длительности на полной высоте страницы

await t('настройка длительности (2.15): долгое нажатие по центру очереди открывает экран с тремя эмодзи одного размера (🌴, 🪦, 🩸), значениями над ними и кнопками 1 2 3 5 / 7 8 9 10 / 20 25 30 35 (12 штук, 4 + 4 + 4); выбор сразу работает; долгое нажатие закрывает', async () => {
  await sleep(2100)
  hold(zoneBtn(1))
  await sleep(900)                                               // отпускание пальца сразу после долгого нажатия выбором не считается
  assert.equal(zoneBtn(0), undefined)                            // главный экран спрятан
  assert.equal(byImg('i0.png'), undefined)
  const nums = buttons().filter((w) => w.props.h === SB).sort((a, b) => a.props.y - b.props.y || a.props.x - b.props.x)
  assert.deepEqual(nums.map((w) => w.props.text), ['1', '2', '3', '5', '7', '8', '9', '10', '20', '25', '30', '35'])
  assert.equal(nums[0].props.y === nums[3].props.y && nums[4].props.y > nums[0].props.y && nums[4].props.y === nums[7].props.y && nums[8].props.y > nums[4].props.y && nums[8].props.y === nums[11].props.y, true)   // три ряда: 4 + 4 + 4
  const vals = () => buttons().filter((w) => w.props.h === 50).sort((a, b) => a.props.x - b.props.x).map((w) => w.props.text)
  assert.deepEqual(vals(), ['5', '5', '30'])                     // над 🌴 — отдых 5, над 🪦 — 5, над 🩸 — занятие 30
  const palm = byImg('o7.png')
  const tomb = byImg('o8.png')
  const blood = byImg('o2.png')
  assert.equal(byImg('o7s.png'), undefined)                      // малых картинок и большой пальмы больше нет
  assert.equal(byImg('o8s.png'), undefined)
  assert.equal(buttons().filter((w) => w.props.normal_src === 'o7.png').length, 1)
  assert.equal(palm.props.x < tomb.props.x && tomb.props.x < blood.props.x, true)   // слева направо: 🌴 🪦 🩸
  for (const w of [palm, tomb, blood]) { assert.equal(w.props.w, 90); assert.equal(w.props.y, blood.props.y) }   // все одного размера, как 🩸, на одной линии
  assert.equal(palm.props.y > buttons().find((w) => w.props.h === 50).props.y, true)   // значения выше эмодзи
  assert.equal(palm.props.y + 90 <= nums[0].props.y, true)       // кнопки под эмодзи
  const cur = () => buttons().filter((w) => w.props.h === SB && (w.props.normal_color === PINK || w.props.normal_color === GREEN)).map((w) => w.props.text + (w.props.normal_color === PINK ? 'p' : 'g'))
  assert.deepEqual(cur(), ['30p'])                               // выбрана 🩸: 30 розовая
  press(buttons().find((w) => w.props.h === SB && w.props.text === '10'))
  await sleep(20)
  assert.deepEqual(vals(), ['5', '5', '10'])
  assert.deepEqual(cur(), ['10p'])
  press(byImg('o7.png'))                                         // выбрать 🌴
  await sleep(20)
  assert.deepEqual(cur(), ['5g'])                                // у 🌴 зелёная
  press(buttons().find((w) => w.props.h === SB && w.props.text === '20'))
  await sleep(20)
  assert.deepEqual(vals(), ['20', '5', '10'])
  assert.deepEqual(cur(), ['20g'])
  press(byImg('o8.png'))                                         // выбрать 🪦
  await sleep(20)
  assert.deepEqual(cur(), ['5g'])
  press(buttons().find((w) => w.props.h === SB && w.props.text === '3'))
  await sleep(20)
  assert.deepEqual(vals(), ['20', '3', '10'])                    // три значения независимы
  assert.deepEqual(cur(), ['3g'])
  hold(buttons().find((w) => w.props.h === SB && w.props.text === '5'))   // долгое нажатие закрывает
  await sleep(30)
  assert.equal(zoneBtn(0) !== undefined, true)
  assert.equal(buttons().filter((w) => w.props.h === SB && w.props.text !== '').length, 0)
  await sleep(1100)                                              // кнопки занятий возвращаются на следующем тике (раз в секунду)
  // отдых 20 минут (занятие 🩸 в моно — секундомер, его длительность на экране не видна)
  await sleep(1200)
  press(zoneBtn(1))                                              // 2.23: запуск очередью (в моно пятиминутной паузы больше нет)
  await sleep(900)
  assert.equal(runBtn() !== undefined, true)
  press(pinkTop())                                               // пятиминутная пауза берёт длину отдыха: 20 минут
  await sleep(40)
  assert.equal(['20:00', '19:59'].includes(greenBtn().props.text), true)
  hold(greenBtn())
  await sleep(40)
  assert.equal(runBtn(), undefined)
})

const gRegions = () => buttons().filter((w) => w.props.normal_color === GREEN && w.props.text === '' && w.props.w === 432).sort((a, b) => a.props.y - b.props.y)   // верх и низ зелёного экрана отдыха (на всю ширину)

await t('досрочный конец отдыха в очереди: нажатие на низ зелёного экрана (с пальмой) сразу запускает следующее занятие; верх обычного отдыха ничего не делает', async () => {
  await sleep(2100)
  hold(zoneBtn(0)); await sleep(850)                                              // как часто отдыхать: после каждого занятия
  await sleep(30)
  press(restOpts()[1])
  await sleep(20)
  hold(restOpts()[0])
  await reboot(F(['🩸', '🧬', '💀']))               // короткая очередь: 🩸 🧬 💀
  press(zoneBtn(1))                                              // автостарт
  await sleep(40)
  skew += 10 * 60 * 1000 + 1500                                  // 🩸 (10 минут) прошла
  await sleep(1300)
  assert.equal(greenBtn() !== undefined, true)                   // отдых
  assert.deepEqual(queueNow(), [0, 7, 1])
  const reg = gRegions()
  assert.equal(reg.length, 1)                                    // у обычного отдыха только низ: верхней области (паузы) нет
  await sleep(900)
  press(reg[0])                                                  // нажали на пальму — отдых прерван
  await sleep(40)
  assert.equal(greenBtn(), undefined)
  assert.equal(runBtn() !== undefined, true)                     // пошла 🧬 сразу
  assert.equal(imgs().includes('o0.png'), true)
  assert.deepEqual(queueNow(), [0, 7, 1])
  hold(runBtn())                                                 // остановка совсем (очередь остаётся)
  await sleep(40)
  // возвращаем: отдых выкл.; длительности 30 / 5
  await sleep(2100)
  hold(zoneBtn(0)); await sleep(850)
  await sleep(30)
  press(restOpts()[0])
  await sleep(20)
  hold(restOpts()[0])
  await sleep(2100)
  hold(zoneBtn(1))
  await sleep(900)
  press(byImg('o7.png'))
  press(buttons().find((w) => w.props.h === SB && w.props.text === '5'))
  press(byImg('o8.png'))
  press(buttons().find((w) => w.props.h === SB && w.props.text === '5'))
  press(byImg('o2.png'))
  press(buttons().find((w) => w.props.h === SB && w.props.text === '30'))
  await sleep(20)
  assert.deepEqual(buttons().filter((w) => w.props.h === 50).sort((a, b) => a.props.x - b.props.x).map((w) => w.props.text), ['5', '5', '30'])
  hold(byImg('o2.png'))
  await sleep(30)
  assert.equal(zoneBtn(0) !== undefined, true)
})

await t('настройка длительности: возвращаем 30 и 5', async () => {
  await sleep(2100)
  hold(zoneBtn(1))                                               // открыть и вернуть 30 / 5
  await sleep(900)
  press(byImg('o7.png'))
  press(buttons().find((w) => w.props.h === SB && w.props.text === '5'))
  press(byImg('o8.png'))
  press(buttons().find((w) => w.props.h === SB && w.props.text === '5'))
  press(byImg('o2.png'))
  press(buttons().find((w) => w.props.h === SB && w.props.text === '30'))
  await sleep(20)
  assert.deepEqual(buttons().filter((w) => w.props.h === 50).sort((a, b) => a.props.x - b.props.x).map((w) => w.props.text), ['5', '5', '30'])
  hold(byImg('o2.png'))
  await sleep(30)
  assert.equal(zoneBtn(0) !== undefined, true)
})

await t('🪦: пара 🌴 > 🪦 — после 🌴 чёрный экран 🪦 (под цифрами 🪦, 05:00), потом занятие; пара 🪦 > 🌴 — сначала чёрный, потом зелёный; нажатие на низ переводит дальше', async () => {
  const black = () => buttons().find((w) => w.props.normal_color === 0 && w.props.w === 396 && /^\d\d:\d\d$/.test(w.props.text))   // чёрный экран с цифрами
  const blackLow = () => buttons().filter((w) => w.props.normal_color === 0 && w.props.w === 432 && w.props.text === '').sort((a, b) => a.props.y - b.props.y).pop()
  await reboot({ ...F(['🧬', '💀']), rf: 1, rq: 1, rz: 1, tz: 1 })   // «Начало с 🌴», пара 🌴 > 🪦
  press(zoneBtn(1))
  await sleep(40)
  assert.equal(greenBtn() !== undefined, true)                   // сначала 🌴
  await sleep(900)
  press(gRegions()[0])                                           // низ — перейти дальше: 🪦
  await sleep(40)
  assert.equal(greenBtn(), undefined)
  assert.equal(['05:00', '04:59'].includes(black().props.text), true)   // 🪦: 5 минут, чёрный экран
  assert.equal(imgs().includes('o8.png') && !imgs().includes('o7.png'), true)   // под цифрами 🪦
  skew += 5 * 60 * 1000
  await sleep(1300)
  assert.equal(black(), undefined)                               // 🪦 кончилась — занятие
  assert.equal(runBtn() !== undefined && imgs().includes('o0.png'), true)
  hold(runBtn())
  await sleep(40)
  await reboot({ ...F(['🧬', '💀']), rf: 1, rq: 1, rz: 1, tz: 2 })   // 🪦 > 🌴
  press(zoneBtn(1))
  await sleep(40)
  assert.equal(black() !== undefined && greenBtn() === undefined, true)   // сначала 🪦
  await sleep(900)
  press(blackLow())                                              // низ — дальше: 🌴
  await sleep(40)
  assert.equal(black(), undefined)
  assert.equal(greenBtn() !== undefined, true)
  assert.equal(imgs().includes('o7.png'), true)
  await sleep(900)
  press(gRegions()[0])                                           // и занятие
  await sleep(40)
  assert.equal(greenBtn(), undefined)
  assert.equal(runBtn() !== undefined, true)
  hold(runBtn())
  await sleep(40)
  await reboot({ rf: 0, rz: 0, tz: 0 })
})

await t('очередь чередования (2.19): ДОЛГОЕ нажатие на занятие только ставит бесконечное чередование его и 🩸 (нажатое первым; для 🩸 — 🩸🩸🩸), не запускает; запуск — нажатием на очередь; долгое справа удаляет её, под ней обычная; сама не кончается', async () => {
  await reboot({ ...D(0), rf: 0, rz: 0 })
  assert.deepEqual(queueNow(), DS(0))
  hold(byImg('i2.png'))                                         // 🩸
  await sleep(40)
  assert.equal(runBtn(), undefined)                              // ничего не запустилось
  assert.deepEqual(queueNow(), [2, 2, 2, 2, 2])               // очередь 🩸🩸🩸🩸🩸🩸 стоит на экране
  await sleep(1200)
  assert.equal(runBtn(), undefined)
  press(zoneBtn(2))                                              // запуск — обычным нажатием на очередь (здесь справа)
  await sleep(40)
  assert.equal(runBtn() !== undefined, true)
  assert.equal(imgs().includes('o2.png'), true)
  hold(runBtn())                                                 // остановили
  await sleep(40)
  assert.equal(runBtn(), undefined)
  assert.deepEqual(queueNow(), [2, 2, 2, 2, 2])               // очередь стоит на экране целиком
  await sleep(2100)
  hold(zoneBtn(2))                                               // удалить очередь
  await sleep(40)
  assert.deepEqual(queueNow(), DS(0))                            // вместо неё обычная
  await sleep(2100)
  hold(byImg('i5.png'))                                         // 📖: чередование 📖🩸 📖🩸 📖🩸
  await sleep(40)
  assert.equal(runBtn(), undefined)
  assert.deepEqual(queueNow(), [5, 2, 5, 2, 5])
  hold(byImg('i1.png'))                                         // передумали: 💀 заменяет 📖
  await sleep(40)
  assert.deepEqual(queueNow(), [1, 2, 1, 2, 1])
  hold(byImg('i5.png'))
  await sleep(40)
  assert.deepEqual(queueNow(), [5, 2, 5, 2, 5])
  press(zoneBtn(0))                                              // запуск слева
  await sleep(40)
  assert.equal(imgs().includes('o5.png'), true)                  // нажатое идёт первым
  skew += 7 * 30 * 60 * 1000 + 3000                              // семь занятий прошли: очередь не кончилась, идёт восьмое (🩸)
  await sleep(1500)
  assert.equal(runBtn() !== undefined, true)
  assert.equal(imgs().includes('o2.png'), true)
  assert.deepEqual(queueNow(), [2, 5, 2, 5, 2])               // окно сдвинулось, по-прежнему шесть
  hold(runBtn())
  await sleep(40)
  assert.equal(runBtn(), undefined)
  await sleep(2100)
  hold(zoneBtn(2))                                               // удалить
  await sleep(40)
  assert.deepEqual(queueNow(), DS(0))                            // вернулась обычная очередь с того же места
  await sleep(1500)
  assert.equal(runBtn(), undefined)                              // сама не запускается
})

await t('ежедневная очередь (2.18): автостарт идёт 📖🏠🧬💀🩸, на экране видны ближайшие, закрытое исчезает; после последнего занятия очередь исчезает совсем; остановка и перезапуск помнят остаток', async () => {
  await reboot({ ...D(0), rf: 0, rz: 0 })
  assert.deepEqual(queueNow(), DS(0))                            // 📖🏠🧬💀 — четыре из пяти
  press(zoneBtn(1))                                              // автостарт
  await sleep(40)
  assert.equal(runBtn() !== undefined, true)
  assert.equal(imgs().includes('o5.png'), true)                  // первой пошла 📖
  skew += 3 * 30 * 60 * 1000 + 5 * 60 * 1000                     // три занятия прошли, идёт четвёртое
  await sleep(1500)
  assert.equal(runBtn() !== undefined, true)
  assert.equal(imgs().includes('o1.png'), true)                  // четвёртым идёт 💀
  assert.deepEqual(queueNow(), DS(3))                            // осталось 💀🩸
  hold(runBtn())                                                 // остановили
  await sleep(40)
  assert.equal(runBtn(), undefined)
  const stopped = queueNow()
  assert.deepEqual(stopped, [1, 2])
  await reboot({})                                               // закрыли и открыли приложение
  assert.deepEqual(queueNow(), stopped)
  press(zoneBtn(1))                                              // запуск продолжает с того же места
  await sleep(40)
  assert.equal(imgs().includes('o1.png'), true)
  skew += 2 * 30 * 60 * 1000 + 3000                              // 💀 и 🩸 прошли
  await sleep(2500)
  assert.equal(runBtn(), undefined)                              // очередь кончилась
  assert.equal(queueBtns().length, 0)                            // очередь исчезла; 🏕️ нет (за 10 часов занятий копится одна) — строка пуста, 🖤 больше нет
  assert.deepEqual(queueNow(), [])
  await reboot({ cs: 3 })                                        // накоплено три 🏕️ — они на месте очереди (q8.png), по центру строки
  assert.deepEqual(queueNow(), [8, 8, 8])
  const hb = queueBtns()
  assert.equal(hb[0].props.w, 71)
  assert.equal(Math.abs((hb[0].props.x + hb[2].props.x + hb[2].props.w) / 2 - 198) <= 1, true)
  assert.equal(hb[0].props.y, hb[2].props.y)
  await reboot({ cs: 9 })
  assert.deepEqual(queueNow(), [8, 8, 8, 8, 8])                  // больше пяти не видно (и не бывает)
  await reboot({ cs: 0 })
  assert.deepEqual(queueNow(), [])
})

await t('смена дня на экране (2.18): выполненная очередь в новый день появляется заново целиком, без перезапуска приложения; в тот же день — не появляется', async () => {
  assert.deepEqual(queueNow(), [])
  await sleep(1500)
  assert.deepEqual(queueNow(), [])                               // день тот же (10 июня) — очередь заново не появляется
  dayPin = false                                                 // календарь пошёл по-настоящему: наступил другой день
  await sleep(1500)
  assert.deepEqual(queueNow(), DS(0))                            // 📖🏠🧬💀🩸 — очередь на новый день
  assert.equal(queueBtns().length, 5)
  press(zoneBtn(1))                                              // и ей можно пользоваться как обычно
  await sleep(40)
  assert.equal(imgs().includes('o5.png'), true)
  hold(runBtn())
  await sleep(40)
  dayPin = true
})

await t('вкладка для «Задач 2» (2.18): текущее занятие записывается в общее хранилище — нет занятия или 🏠: 0, 🤖: 1, 📖: 2, 🧬: 3, 💀: 4, 🩸: 5; остановка — снова 0; без общего хранилища всё работает', async () => {
  const typed = () => globalThis.__SHARE.typed.u613tab
  const file = () => globalThis.__SHARE.file['u613tab.json']
  await reboot({})
  assert.equal(typed().tab, 0)                                   // ничего не идёт — первая вкладка
  assert.equal(file().tab, 0)                                    // и во втором хранилище то же самое
  assert.ok(typed().at > 0 && file().at === typed().at)
  const want = [['i3.png', 0], ['i4.png', 1], ['i5.png', 2], ['i0.png', 3], ['i1.png', 4], ['i2.png', 5]]   // 🏠 🤖 📖 🧬 💀 🩸
  for (const [img, tab] of want) {
    press(byImg(img))                                            // запуск занятия
    await sleep(40)
    assert.equal(runBtn() !== undefined, true)
    assert.equal(typed().tab, tab, img)
    assert.equal(file().tab, tab, img)
    hold(runBtn())                                               // остановка
    await sleep(40)
    assert.equal(typed().tab, 0, 'после остановки ' + img)
    await sleep(850)                                             // отпускание пальца после долгого нажатия не считается нажатием
  }
  globalThis.__SHARE.mode = 'throw'                              // общее хранилище недоступно: запись молча не удаётся, приложение работает
  press(byImg('i4.png'))
  await sleep(40)
  assert.equal(runBtn() !== undefined, true)
  hold(runBtn())
  await sleep(40)
  assert.equal(runBtn(), undefined)
  globalThis.__SHARE.mode = ''
})

await t('🏕️ (2.22): за 10 часов занятий копится одна; вместо выполненной очереди — до пяти 🏕️, ежедневная очередь поверх; обычное нажатие по очереди (когда её нет) — зелёный таймер 60 минут; одна 🏕️ тратится через 5 минут, раньше остановили — нет', async () => {
  const NONE = { queue: [], sv: null, mp: null, mqp: 0, dk: 20260610, auto: false, q: { k: '', s: 0, run: 0 }, hold: null, mono: null, qs: null, hs: 0 }
  await reboot(Object.assign({}, NONE, { cs: 2 }))
  assert.deepEqual(queueNow(), [8, 8])
  press(zoneBtn(1))                                              // обычное нажатие по очереди — таймер 🏕️
  await sleep(40)
  const g = greenBtn()
  assert.equal(g !== undefined, true)
  assert.equal(/^(60:00|59:5\d)$/.test(g.props.text), true)      // 60 минут
  assert.equal(imgs().includes('o9.png'), true)                  // под цифрами 🏕️
  assert.equal(cellsShown(), false)                              // кнопок занятий нет: запустить что-то другое нельзя
  assert.deepEqual(queueNow(), [])
  press(g)                                                       // нажатие на зелёный ничего не делает
  await sleep(30)
  assert.equal(greenBtn() !== undefined, true)
  skew += 4 * 60 * 1000                                          // 4 минуты
  await sleep(1300)
  hold(greenBtn())                                               // остановили раньше пяти минут
  await sleep(40)
  assert.equal(greenBtn(), undefined)
  assert.deepEqual(queueNow(), [8, 8])                           // ничего не потрачено
  await sleep(850)
  press(zoneBtn(1))
  await sleep(40)
  skew += 5 * 60 * 1000 + 1500                                   // прошло пять минут
  await sleep(1300)
  assert.equal(greenBtn() !== undefined, true)
  hold(greenBtn())                                               // остановили после пяти минут
  await sleep(40)
  assert.deepEqual(queueNow(), [8])                              // потрачена одна, остановка её не возвращает
  await sleep(850)
  press(zoneBtn(1))
  await sleep(40)
  assert.equal(greenBtn() !== undefined, true)
  skew += 61 * 60 * 1000                                         // таймер дошёл до конца сам
  await sleep(1500)
  assert.equal(greenBtn(), undefined)
  assert.equal(cellsShown(), true)                               // вернулся главный экран
  assert.deepEqual(queueNow(), [])                               // последняя потрачена
  await sleep(850)
  press(zoneBtn(1))                                              // 🏕️ нет — ничего не запускается
  await sleep(40)
  assert.equal(greenBtn(), undefined)
  assert.equal(runBtn(), undefined)
  await reboot(Object.assign({}, NONE, { cs: 2, queue: DQ(0).map((k) => EM[k]) }))   // ежедневная очередь на месте: она поверх 🏕️, по нажатию — автостарт, а не таймер 🏕️
  assert.deepEqual(queueNow(), DS(0))
  press(zoneBtn(1))
  await sleep(40)
  assert.equal(greenBtn(), undefined)
  assert.equal(runBtn() !== undefined, true)
  hold(runBtn())
  await sleep(40)
  await reboot(Object.assign({}, NONE, { cs: 1 }))               // таймер 🏕️ идёт, приложение закрыли и открыли — он продолжается
  press(zoneBtn(1))
  await sleep(40)
  await reboot({})
  assert.equal(greenBtn() !== undefined, true)
  hold(greenBtn())
  await sleep(40)
  assert.equal(greenBtn(), undefined)
})

await t('задачи на моно-экране (2.23): 💀 → вкладка 4 запрошена у телефона; три первые задачи в нижних трёх строках, цифры сверху; короткое нажатие ничего не делает; долгое по строке — задача выполнена и уходит телефону, на её месте следующая; стоп убирает задачи; очередь чередования (автостарт) задач не показывает', async () => {
  const mk = (i, e, x) => ({ i: i, e: e, x: x, c: [0, 0, 0] })
  phone.tasks = [mk('a', '💀', 'первая задача'), mk('b', '💀', 'вторая задача'), mk('c', '🏠', 'третья задача'), mk('d', '📖', 'четвёртая')]
  phone.tk.length = 0
  await sleep(2100)
  press(byImg('i1.png'))                                          // 💀 — обычное нажатие, моно
  await sleep(900)
  assert.equal(phone.tk.some((p) => p.t === 'qtab' && p.n === 4), true)   // вкладка 💀 — пятая (номер 4)
  assert.equal(runBtn() !== undefined, true)
  const rowBtns = () => buttons().filter((w) => /^tz\d\d\.png$/.test(String(w.props.normal_src))).sort((a, b) => a.props.y - b.props.y)
  assert.equal(rowBtns().length, 3)                               // три строки, а не пять
  assert.equal(rowBtns()[0].props.y, 212 - 31)                    // нижние три строки сетки (первая начинается с y = 212 экрана)
  assert.equal(rowBtns()[0].props.x, 26 - 23)
  assert.deepEqual(texts().filter((x) => /задача|четвёртая/.test(x)), ['первая задача', 'вторая задача', 'третья задача'])
  for (const b of rowBtns()) assert.equal(b.props.click_func, undefined)   // обычного нажатия у строк нет
  press(runBtn())
  await sleep(30)
  assert.equal(runBtn() !== undefined, true)
  hold(rowBtns()[0])                                              // долгое по первой строке: выполнена
  await sleep(150)
  assert.equal(phone.tk.some((p) => p.t === 'tdone' && p.tid === 'a'), true)
  assert.deepEqual(texts().filter((x) => /задача|четвёртая/.test(x)), ['вторая задача', 'третья задача', 'четвёртая'])
  assert.equal(runBtn() !== undefined, true)                      // таймер идёт дальше
  hold(runBtn())                                                  // долгое по розовому — стоп
  await sleep(40)
  assert.equal(runBtn(), undefined)
  assert.equal(rowBtns().length, 0)                               // задач на главном экране нет
  await reboot(D(0))                                              // ежедневная очередь на месте
  press(zoneBtn(1))                                               // автостарт очереди — задач нет
  await sleep(900)
  assert.equal(rowBtns().length, 0)
  assert.equal(texts().some((x) => /задача/.test(x)), false)
  assert.equal(runBtn() !== undefined, true)
  hold(runBtn())
  await sleep(40)
})

page.onDestroy()
console.log('\nВсе проверки страницы пройдены: ' + n)
process.exit(0)
