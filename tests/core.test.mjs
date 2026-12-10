import assert from 'node:assert'
import * as core from '../shared/core.js'

const T = 1000000   // run=0 означает «не идёт», поэтому время в тестах начинаем не с нуля
const win = () => core.DAILY.slice()   // ежедневная очередь целиком (2.18)
const D0 = new Date(2026, 5, 10, 9, 0, 0).getTime()   // 10 июня 2026, 9:00 по местному времени (тесты смены дня от часового пояса не зависят)
const at = (d, h, m, s) => new Date(2026, 5, d, h, m || 0, s || 0).getTime()
const M = 60000
let n = 0
let bad = 0
function t(name, f) { try { f(); n++; console.log('ok  ' + name) } catch (e) { bad++; console.log('FAIL ' + name + '\n   ' + String(e.message).split('\n').slice(0, 6).join(' ') + '\n   ' + String(e.stack).split('\n').find((l) => l.includes('core.test.mjs'))) } }

t('шесть занятий, длительность занятия всегда полчаса (настройки нет)', () => {
  assert.equal(core.COUNT, 6)
  assert.equal(core.VAL, 30)
  const st = core.newState()
  assert.equal(core.fullMs(st), 30 * M)
  assert.equal(core.valueMs(st), 30 * M)
  assert.equal(core.areaVal, undefined)       // экрана настройки ценности нет
  assert.equal(core.toggleTest, undefined)    // тестового режима нет
  assert.equal(core.TEST_LEN, undefined)
  assert.equal(st.test, undefined)
})

t('моно-занятие — секундомер: считает вперёд от 00:00 без предела, по ходу ничего не происходит и телефону ничего не уходит; при остановке уходит всё время: полные промежутки по 30 минут и остаток', () => {
  const st = core.newState()
  core.toggle(st, 0, T)
  assert.equal(core.monoRunning(st), true)
  assert.equal(core.monoElapsed(st, T), 0)
  assert.equal(core.clockUp(core.monoElapsed(st, T + 29 * M)), '29:00')
  assert.equal(core.process(st, T + 29 * M).events.length, 0)
  const r = core.process(st, T + 30 * M)                  // раньше здесь было событие круга
  assert.equal(r.events.length, 0)
  assert.equal(r.fresh, false)
  assert.equal(st.out.length, 0)
  assert.equal(core.process(st, T + 200 * M).events.length, 0)   // и через три часа — по-прежнему ничего, секундомер идёт
  assert.equal(core.running(st, 0), true)
  assert.equal(core.clockUp(core.monoElapsed(st, T + 200 * M)), '3:20:00')
  assert.deepEqual(core.nextDue(st), [])                  // будильников у моно-занятия нет
  core.stopAll(st, T + 75 * M + 30 * 1000)                // стоп на 1:15:30 — раньше, чем «через три часа» из прошлой строки (время идёт вперёд только сейчас)
  const ev = st.out.filter((e) => e.k === 'b')
  assert.equal(ev.length, 3)                              // два полных промежутка и остаток
  assert.deepEqual(ev.map((e) => e.f), [1, 1, 0])
  assert.deepEqual(ev.map((e) => e.ms), [30 * M, 30 * M, 15 * M + 30 * 1000])
  assert.equal(ev[0].id, 'b0-' + (T + 30 * M))
  assert.equal(ev.reduce((a, e) => a + e.ms, 0), 75 * M + 30 * 1000)   // всё пройденное время передано
  assert.equal(core.running(st, 0), false)
})

t('секундомер: формат (мм:сс до часа, ч:мм:сс с часа), секунды вниз; остановка меньше секунды ничего не шлёт; ровно полный промежуток — одно полное событие', () => {
  assert.equal(core.clockUp(0), '00:00')
  assert.equal(core.clockUp(999), '00:00')
  assert.equal(core.clockUp(1000), '00:01')
  assert.equal(core.clockUp(59 * 1000), '00:59')
  assert.equal(core.clockUp(60 * 1000), '01:00')
  assert.equal(core.clockUp(59 * M + 59 * 1000), '59:59')
  assert.equal(core.clockUp(60 * M), '1:00:00')
  assert.equal(core.clockUp(60 * M + 5 * 1000), '1:00:05')
  assert.equal(core.clockUp(10 * 60 * M + 61 * 1000), '10:01:01')
  assert.equal(core.clockUp(-5), '00:00')
  const a = core.newState()
  core.toggle(a, 1, T)
  core.stopAll(a, T + 500)                                // полсекунды — не отправляем
  assert.equal(a.out.length, 0)
  const b = core.newState()
  core.toggle(b, 1, T)
  core.stopAll(b, T + 30 * M)                             // ровно полчаса
  assert.deepEqual(b.out.map((e) => [e.f, e.ms]), [[1, 30 * M]])
  const c = core.newState()
  core.toggle(c, 1, T)
  core.toggle(c, 4, T + 10 * M)                           // запуск другого занятия останавливает первое: уходят его 10 минут
  assert.deepEqual(c.out.map((e) => [e.i, e.f, e.ms]), [[1, 0, 10 * M]])
  assert.equal(core.monoRunning(c), true)
  assert.equal(c.mono.i, 4)
  // с настройкой длительности занятия: полный промежуток — её значение
  const d = core.newState()
  core.setDur(d, 'w', 20, T)
  core.toggle(d, 0, T)
  core.stopAll(d, T + 50 * M)
  assert.deepEqual(d.out.map((e) => [e.f, e.ms]), [[1, 20 * M], [1, 20 * M], [0, 10 * M]])
})

t('экран был выключен: моно-секундомер идёт сам, время считается по меткам; при остановке уходит всё с настоящими метками полных промежутков', () => {
  const st = core.newState()
  core.toggle(st, 2, T)
  const r = core.process(st, T + 100 * M)           // прошло 3 промежутка и ещё 10 минут: по ходу ничего не уходит
  assert.equal(r.events.length, 0)
  assert.equal(core.clockUp(core.monoElapsed(st, T + 100 * M)), '1:40:00')
  core.stopAll(st, T + 100 * M)
  const ev = st.out.filter((e) => e.k === 'b')
  assert.equal(ev.length, 4)
  assert.equal(ev[2].ts, T + 90 * M)                // метка третьего полного промежутка — настоящая
  assert.deepEqual(ev.map((e) => e.f), [1, 1, 1, 0])
  assert.equal(ev[3].ms, 10 * M)
})

t('стоп: таймер обнуляется, на телефон уходит пройденное время', () => {
  const st = core.newState()
  core.toggle(st, 1, T)
  core.toggle(st, 1, T + 20 * M)                    // нажали ещё раз — стоп
  assert.equal(core.running(st, 1), false)
  assert.equal(st.out.length, 1)
  assert.equal(st.out[0].ms, 20 * M)
  assert.equal(st.out[0].f, 0)
  assert.equal(core.label(st, core.remaining(st, 1, T + 21 * M)), '30')   // снова равен ценности
})

t('стоп раньше секунды ничего не отправляет', () => {
  const st = core.newState()
  core.toggle(st, 1, T)
  core.toggle(st, 1, T + 500)
  assert.equal(st.out.length, 0)
})

t('запуск другого занятия останавливает прежнее и отправляет пройденное', () => {
  const st = core.newState()
  core.toggle(st, 0, T)
  core.toggle(st, 4, T + 12 * M)
  assert.equal(core.running(st, 0), false)
  assert.equal(core.running(st, 4), true)
  assert.equal(st.out.length, 1)
  assert.equal(st.out[0].i, 0)
  assert.equal(st.out[0].ms, 12 * M)
})

t('стоп сначала учитывает завершившийся промежуток', () => {
  const st = core.newState()
  core.toggle(st, 3, T)
  core.toggle(st, 3, T + 40 * M)                    // 30 минут уже прошло, 10 — следующего
  assert.equal(st.out.length, 2)
  assert.equal(st.out[0].f, 1)
  assert.equal(st.out[1].ms, 10 * M)
})

t('подтверждение и повторная отправка', () => {
  const st = core.newState()
  core.toggle(st, 0, T)
  core.stopAll(st, T + 30 * M)                           // моно-секундомер: событие уходит при остановке
  assert.equal(core.due(st, T + 30 * M, 15000).length, 1)
  st.out[0].tried = T + 30 * M
  assert.equal(core.due(st, T + 30 * M + 1000, 15000).length, 0)
  assert.equal(core.due(st, T + 30 * M + 16000, 15000).length, 1)
  assert.equal(core.ack(st, st.out[0].id), true)
  assert.equal(st.out.length, 0)
})

t('сохранение и восстановление (в том числе старое сохранение v3)', () => {
  const st = core.newState()
  core.toggle(st, 1, T + 100)
  const back = core.restore(JSON.stringify(st))
  assert.equal(back.run[1], T + 100)
  // сохранение 1.23.0 с другой ценностью и тестовым режимом: val / test / ta игнорируются, занятие идёт дальше, длительность — полчаса
  const prev = core.restore(JSON.stringify({ v: 7, test: true, ta: T, val: 45, auto: false, run: [0, T, 0, 0, 0, 0], q: { k: '', s: 0, run: 0 }, out: [], queue: [], qs: null, mono: null, hold: null }))
  assert.equal(prev.run[1], T)
  assert.equal(prev.test, undefined)
  assert.equal(core.fullMs(prev), 30 * M)
  const old = core.restore(JSON.stringify({ v: 3, rem: [1, 2, 3, 4, 5, 6, 7, 8, 9], run: [0, 0, T, 0, 0, 0, 0, 0, 0], hold: -1, q: { s: 1, run: T }, out: [{ id: '0-5', i: 0, ts: 5 }] }))
  assert.equal(old.run[2], 0)                      // занятия версий до 6 переставлены — идущее не переносится
  assert.equal(old.q.s, 0)                         // цветные экраны из старых версий отбрасываются
  assert.equal(old.out.length, 1)
  const done = core.restore(JSON.stringify({ v: 4, run: [0, 0, 0, 0, 0, 0], q: { k: 'y', s: 2, run: T } }))
  assert.equal(core.overlayActive(done), false)    // закончившийся таймер из прошлой версии не возвращается
  assert.equal(core.fullMs(core.restore('мусор')), 30 * M)
  assert.equal(core.restore('').test, undefined)
})

t('очередь фиксированная: занятие, запущенное нажатием (моно), очередь не трогает — даже если стоит в ней первым', () => {
  const st = core.newState()
  st.queue = ['🩸', '🧬', '🩸']
  core.toggle(st, 2, T)                                   // 🩸 вручную
  core.process(st, T + 90 * M)                            // полтора часа секундомера
  assert.deepEqual(st.queue, ['🩸', '🧬', '🩸'])
  core.stopAll(st, T + 90 * M)
  assert.equal(st.out.filter(e => e.k === 'b').length, 3) // минуты 🩸 телефону уходят (три полных промежутка)
  assert.deepEqual(st.queue, ['🩸', '🧬', '🩸'])
  assert.equal(st.qs, null)                               // запись очереди не начиналась
})

t('моно-занятие: запись для журнала — число полных получасов × 30; меньше 60 минут не уходит; неполный промежуток не считается', () => {
  const mo = (st) => st.out.filter(e => e.k === 'mo')
  const st = core.newState()
  core.toggle(st, 4, T)                                   // 🤖
  core.process(st, T + 100 * M)                           // три полных по 30
  core.toggle(st, 4, T + 100 * M)                         // стоп
  assert.equal(mo(st).length, 1)
  assert.equal(mo(st)[0].n, 3); assert.equal(mo(st)[0].v, 30); assert.equal(mo(st)[0].ts, T); assert.equal(core.EMOJI[mo(st)[0].i], '🤖')
  const s2 = core.newState()                              // один полный и неполный — 30 < 60, записи нет
  core.toggle(s2, 0, T)
  core.toggle(s2, 0, T + 50 * M)
  assert.equal(mo(s2).length, 0)
  const s3 = core.newState()                              // ровно два круга = 60 — уходит; запуск другого занятия тоже закрывает моно
  core.toggle(s3, 1, T)
  core.process(s3, T + 65 * M)
  core.toggle(s3, 4, T + 65 * M)
  assert.equal(mo(s3).length, 1); assert.equal(mo(s3)[0].n, 2)
  const back = core.newState()                            // идущее моно переживает перезапуск приложения
  core.toggle(back, 2, T)
  const again = core.restore(JSON.stringify(back))
  assert.equal(again.mono.n, 0); assert.equal(again.mono.i, 2)
})

t('очередь хранится вместе с состоянием, чистится от лишнего и не длиннее 12', () => {
  const st = core.newState()
  st.queue = ['🩸', '🏠', '🤖']
  const back = core.restore(JSON.stringify(st))
  assert.deepEqual(back.queue, ['🩸', '🏠', '🤖'])
  assert.deepEqual(core.cleanQueue(['🩸', '🍀', '🔍', 'x', 5, '💀']), ['🩸', '💀'])   // 🍀, 🔍 и мусор не попадают
  assert.deepEqual(core.cleanQueue(['🧭', '🏠']), ['🤖', '🏠'])                     // 🧭 из прежних версий — это 🤖
  assert.equal(core.cleanQueue(new Array(30).fill('🩸')).length, 12)
  assert.deepEqual(core.cleanQueue(undefined), [])
  // события «новая очередь» из версии 15 и «подарок» (до 1.14.0) при загрузке выбрасываются, остальные остаются
  const old = core.newState()
  old.out = [{ id: 'qs-1', k: 'qs', ts: T, q: ['🩸'], tried: 0 }, { id: 'g-1', k: 'g', ts: T, tried: 0 }, { id: 'b0-1', k: 'b', i: 0, ts: T, ms: M, f: 1, x: 0, tried: 0 }]
  const r = core.restore(JSON.stringify(old))
  assert.deepEqual(r.out.map((e) => e.id), ['b0-1'])
})

t('эмодзи занятий: 🧬 💀 🩸 / 🏠 🤖 📖 (🏠 — обычное занятие, 🧭 / 🍀 / 🔍 нет)', () => {
  assert.deepEqual(core.EMOJI, ['🧬', '💀', '🩸', '🏠', '🤖', '📖'])
  assert.equal(core.EMOJI.length, core.COUNT)
  // очередь из версии до 6 (другие эмодзи) при загрузке не годится: берётся бесконечная очередь с начала
  const oldSave = JSON.stringify({ v: 5, val: 45, run: [T, 0, 0, 0, 0, 0], q: { k: '', s: 0, run: 0 }, out: [], queue: ['🧬', '📖'] })
  const back = core.restore(oldSave)
  assert.deepEqual(back.queue, win(0))
})

t('перенос состояния версии 6 (1.22.0): занятия переставлены, серый таймер — это 🏠, события и очередь переписаны, покупки и подарки выброшены', () => {
  const old = {
    v: 6, test: false, auto: false, ta: 0, val: 30, run: [0, 0, 0, 0, T, 0], q: { k: '', s: 0, run: 0 },
    out: [{ id: 'a', k: 'b', i: 3, ts: T, ms: M, f: 1, tried: 0 }, { id: 'b', k: 'b', i: 6, ts: T, ms: M, f: 1, tried: 0 }, { id: 'c', k: 'p', e: '🌴', c: 1, ts: T, tried: 0 },
      { id: 'd', k: 'b', i: 7, ts: T, ms: M, f: 1, tried: 0 }, { id: 'e', k: 'b', i: 4, ts: T, ms: M, f: 1, tried: 0 }],
    queue: ['🧭', '🏠', '🔍', '🤖'], qs: null, mono: { i: 4, t0: T, n: 1, val: 30, x: 0 }, hold: null, fb: 5, fp: {}, sh: null
  }
  const r = core.restore(JSON.stringify(old))
  assert.equal(r.v, core.STATE_V)
  assert.equal(r.run[4], T)                                           // шла 🧭 (теперь 🤖)
  assert.equal(r.mono.i, 4)
  assert.deepEqual(r.out.map((e) => [e.id, core.EMOJI[e.i]]), [['a', '🤖'], ['b', '🏠'], ['e', '🤖']])   // 🤖 было 3, 🏠 было 6, 🧭 -> 🤖; 🍀 / покупка выброшены
  assert.deepEqual(r.queue, win(0))                                   // очередь, введённая вручную, не переносится (автостарта не было): берётся первая зашитая
  assert.deepEqual(core.restore(JSON.stringify({ ...old, auto: true })).queue, win(0))   // и при автостарте старая очередь не переносится
  assert.equal(r.sh, undefined)
  assert.equal(r.fb, undefined)
  const gray = core.restore(JSON.stringify({ ...old, run: [0, 0, 0, 0, 0, 0], q: { k: 'y', s: 1, run: T }, mono: { i: 6, t0: T, n: 0, val: 30, x: 0 } }))
  assert.equal(gray.run[3], T)                                        // идущий серый таймер продолжается как 🏠 с того же места круга
  assert.equal(gray.mono.i, 3)
  assert.equal(gray.q.s, 0)
})

t('автостарт: занятия идут по очереди, каждое один промежуток, в конце очереди автостарт выключается', () => {
  const st = core.newState()
  st.queue = ['🧬', '🩸', '🤖']
  core.startAuto(st, T)
  assert.equal(st.auto, true)
  assert.equal(st.run[0], T)
  assert.equal(core.process(st, T + 29 * M).events.length, 0)
  const r1 = core.process(st, T + 30 * M)
  assert.equal(r1.events.length, 1)
  assert.equal(r1.events[0].i, 0)
  assert.equal(r1.events[0].ms, 30 * M)                     // телефону — полная ценность 🩸
  assert.equal(r1.fresh, true)
  assert.deepEqual(st.queue, ['🩸', '🤖'])
  assert.equal(st.run[0], 0)
  assert.equal(st.run[2], T + 30 * M)                        // следующее началось ровно в момент окончания прежнего
  assert.equal(st.auto, true)
  core.process(st, T + 60 * M)
  assert.equal(st.run[4], T + 60 * M)
  assert.deepEqual(st.queue, ['🤖'])
  const r3 = core.process(st, T + 90 * M)
  assert.equal(r3.events[0].i, 4)
  assert.deepEqual(st.queue, [])                             // очередь кончилась: исчезла до завтра
  assert.equal(st.auto, false)
  assert.equal(core.anyRunning(st), false)                   // ничего не идёт: следующая очередь сама не запускается
  assert.equal(st.out.filter(e => e.k === 'b').length, 3)   // три события занятий (плюс запись очереди «qr», она отдельная)
})

t('автостарт: экран был выключен — пропущенные занятия засчитываются с настоящим временем, лишнего не запускается', () => {
  const st = core.newState()
  st.queue = ['🧬', '🩸', '🤖']
  core.startAuto(st, T)
  const r = core.process(st, T + 100 * M)
  assert.deepEqual(r.events.map((e) => e.i), [0, 2, 4])
  assert.deepEqual(r.events.map((e) => e.ts), [T + 30 * M, T + 60 * M, T + 90 * M])
  assert.equal(r.fresh, false)                               // сигнал подаётся только для свежих событий
  assert.equal(st.auto, false)
  assert.equal(core.anyRunning(st), false)
  // середина очереди: два занятия засчитаны, третье идёт
  const s2 = core.newState()
  s2.queue = ['🧬', '🩸', '🤖']
  core.startAuto(s2, T)
  core.process(s2, T + 70 * M)
  assert.equal(s2.auto, true)
  assert.equal(s2.run[4], T + 60 * M)
  assert.deepEqual(s2.queue, ['🤖'])
})

t('автостарт: стоп занятия (нажатие, другое занятие, остановка совсем) выключает автостарт', () => {
  const mk = () => { const s = core.newState(); s.queue = ['🧬', '🩸', '🤖']; core.startAuto(s, T); return s }
  const a = mk()
  core.toggle(a, 0, T + 10 * M)                              // стоп идущего
  assert.equal(a.auto, false)
  assert.equal(core.anyRunning(a), false)
  assert.deepEqual(a.queue, ['🧬', '🩸', '🤖'])              // очередь не тронута
  assert.equal(a.out.length, 1)                              // пройденное время ушло
  assert.equal(a.out[0].ms, 10 * M)
  const b = mk()
  core.toggle(b, 3, T + 10 * M)                              // другое занятие
  assert.equal(b.auto, false)
  assert.equal(b.run[3], T + 10 * M)
  assert.equal(b.run[0], 0)
})

t('автостарт: включается только когда ничего не идёт и очередь не пуста', () => {
  const a = core.newState()
  a.queue = []                                               // (на деле очередь не бывает пустой, но защита осталась)
  core.startAuto(a, T)
  assert.equal(a.auto, false)                                // очередь пуста
  const b = core.newState()
  b.queue = ['🩸']
  core.toggle(b, 3, T)
  core.startAuto(b, T + M)
  assert.equal(b.auto, false)                                // уже что-то идёт
  assert.equal(b.run[2], 0)
  // «автостарт включён, но ничего не идёт» (битое сохранение) — выключается сам
  const c = core.newState()
  c.auto = true
  core.process(c, T)
  assert.equal(c.auto, false)
})

t('автостарт: будильники — первая граница и сколько их ещё впереди', () => {
  const st = core.newState()
  st.queue = ['🧬', '🩸', '🤖']
  core.startAuto(st, T)
  const d = core.nextDue(st)
  assert.equal(d.length, 3)                                  // границы автостарта названы поимённо: по одной на пункт очереди и на каждый отдых между ними
  assert.equal(d[0].t, T + 30 * M)
  assert.equal(d[0].kind, 'hour')
  assert.equal(d[0].n, 2)                                    // границ три: после первой ещё две
  assert.equal(d[1].t, T + 60 * M); assert.equal(d[1].n, 1)
  assert.equal(d[2].t, T + 90 * M); assert.equal(d[2].n, 0)
  core.process(st, T + 30 * M)
  assert.equal(core.nextDue(st)[0].n, 1)
  assert.equal(core.nextDue(st)[0].t, T + 60 * M)
  // моно-занятие (секундомер) — будильников нет совсем
  const o = core.newState()
  core.toggle(o, 0, T)
  assert.deepEqual(core.nextDue(o), [])
})

t('запись очереди для телефона: уходит один раз — когда очередь выполнена целиком или когда меняют длительность занятия недоделанной', () => {
  const Q = ['📖', '🏠', '📖', '🏠', '📖', '🏠']
  const st = core.newState()
  st.queue = Q.slice()
  core.startAuto(st, T)
  core.process(st, T + 3 * 30 * M + 10 * M)          // три занятия готовы, четвёртое на середине
  assert.equal(st.queue.length, 3)
  assert.equal(st.out.filter(e => e.k === 'qr').length, 0)   // в очереди ещё есть эмодзи — телефону ничего
  core.stopAll(st, T + 3 * 30 * M + 20 * M)
  assert.equal(core.setDur(st, 'w', 20, T + 4 * 30 * M), true)   // длительность поменялась — начатая запись закрывается
  const ev = st.out.find(e => e.k === 'qr')
  assert.equal(ev.ts, T); assert.equal(ev.v, 30)
  assert.equal(ev.q, Q.join('')); assert.equal(ev.m, '111000')
  assert.equal(st.qs, null)
  const st2 = core.newState()
  st2.queue = Q.slice()
  core.startAuto(st2, T)
  core.process(st2, T + 6 * 30 * M)                    // выполнено всё
  const all = st2.out.filter(e => e.k === 'qr')
  assert.equal(all.length, 1); assert.equal(all[0].m, '111111'); assert.equal(all[0].ts, T)
  const st3 = core.newState()
  st3.queue = Q.slice()
  assert.equal(core.setDur(st3, 'w', 20, T), true)    // ничего не выполнено — записи нет
  assert.equal(st3.out.length, 0)
})

t('ежедневная очередь (2.18): 📖🏠🧬💀🩸 — пять занятий; закрытое убирается, новое не добавляется, кончилась — пусто', () => {
  assert.equal(core.VISIBLE, 6)
  assert.deepEqual(core.DAILY, ['📖', '🏠', '🧬', '💀', '🩸'])
  const st = core.newState()
  assert.deepEqual(st.queue, core.DAILY)
  assert.notEqual(st.queue, core.DAILY)                      // копия: сама константа не портится
  assert.equal(st.sv, null)
  assert.equal(st.mp, null)
  assert.equal(core.PATTERN, undefined)                      // бесконечного шаблона больше нет
  core.queueClose(st, 0)
  assert.deepEqual(st.queue, ['🏠', '🧬', '💀', '🩸'])
  for (let k = 0; k < 4; k++) core.queueClose(st, 0)
  assert.deepEqual(st.queue, [])
  assert.equal(core.queueClose(st, 0), null)
  assert.deepEqual(core.DAILY, ['📖', '🏠', '🧬', '💀', '🩸'])
  for (const name of ['setQueue', 'slotSave', 'pickAdd', 'RAND', 'setRandom', 'QUEUES', 'nextQueue']) assert.equal(core[name], undefined)
})

t('ежедневная очередь: автостарт проходит все пять занятий по порядку и кончается; очередь исчезает; запись для телефона одна, пять из пяти; в тот же день не возвращается', () => {
  const st = core.newState()
  core.startAuto(st, D0)
  const evs = core.process(st, D0 + 5 * 30 * M).events
  assert.deepEqual(evs.map((e) => core.EMOJI[e.i]), ['📖', '🏠', '🧬', '💀', '🩸'])
  assert.equal(st.auto, false)
  assert.equal(core.anyRunning(st), false)
  assert.deepEqual(st.queue, [])
  const qr = st.out.filter((e) => e.k === 'qr')
  assert.equal(qr.length, 1)
  assert.equal(qr[0].q, '📖🏠🧬💀🩸')
  assert.equal(qr[0].m, '11111')
  assert.equal(core.startAuto(st, D0 + 6 * 30 * M) !== undefined, true)
  assert.equal(st.auto, false)                               // запускать нечего
  assert.equal(core.process(st, at(10, 23, 59, 59)).rolled, false)
  assert.deepEqual(st.queue, [])                             // до полуночи пусто
})

t('смена дня: в 0:00 ежедневная очередь появляется заново целиком; выполненная вчера не мешает', () => {
  const st = core.newState()
  assert.equal(st.dk, 0)
  core.process(st, D0)
  assert.equal(st.dk, core.dayKey(D0))                       // день запомнен, очередь не тронута
  assert.deepEqual(st.queue, core.DAILY)
  core.startAuto(st, D0)
  core.process(st, D0 + 5 * 30 * M)
  assert.deepEqual(st.queue, [])
  const r = core.process(st, at(11, 0, 0, 1))
  assert.equal(r.rolled, true)
  assert.deepEqual(st.queue, core.DAILY)
  assert.equal(st.dk, core.dayKey(at(11, 12)))
  assert.equal(core.process(st, at(11, 12)).rolled, false)   // в течение дня больше не меняется
  core.startAuto(st, at(11, 12))                             // и снова делается как обычно
  assert.equal(core.activeIdx(st), 5)
})

t('смена дня: недоделанная вчерашняя заменяется новой целиком, а то, что успели, уходит телефону записью очереди', () => {
  const st = core.newState()
  core.process(st, D0)
  core.startAuto(st, D0)
  core.process(st, D0 + 2 * 30 * M + 5 * M)                  // 📖🏠 выполнены, идёт 🧬
  core.stopAll(st, D0 + 2 * 30 * M + 6 * M)
  assert.deepEqual(st.queue, ['🧬', '💀', '🩸'])
  assert.equal(st.out.filter((e) => e.k === 'qr').length, 0)
  const r = core.process(st, at(11, 0, 0, 5))
  assert.equal(r.rolled, true)
  assert.deepEqual(st.queue, core.DAILY)
  const qr = st.out.filter((e) => e.k === 'qr')
  assert.equal(qr.length, 1)
  assert.equal(qr[0].q, '📖🏠🧬💀🩸')
  assert.equal(qr[0].m, '11000')
  assert.equal(st.qs, null)
})

t('смена дня: пока идёт автостарт (в том числе через полночь), очередь не трогаем; новая появляется, когда он закончился', () => {
  const st = core.newState()
  core.process(st, at(10, 22, 0))
  core.startAuto(st, at(10, 23, 0))                          // 📖 до 23:30, 🏠 до 0:00, 🧬 до 0:30 …
  let r = core.process(st, at(11, 0, 5))
  assert.equal(r.rolled, false)
  assert.deepEqual(st.queue, ['🧬', '💀', '🩸'])
  assert.equal(st.auto, true)
  r = core.process(st, at(11, 1, 31))                        // всё доиграло
  assert.equal(st.auto, false)
  assert.deepEqual(st.queue, [])
  assert.equal(r.rolled, false)
  r = core.process(st, at(11, 1, 32))
  assert.equal(r.rolled, true)                               // и только теперь — новая
  assert.deepEqual(st.queue, core.DAILY)
})

t('смена дня: стоит очередь чередования — обновляется отложенная ежедневная; удалили чередование — под ней полная ежедневная', () => {
  const st = core.newState()
  core.process(st, D0)
  core.startAuto(st, D0)
  core.process(st, D0 + 30 * M + 5 * M)
  core.stopAll(st, D0 + 31 * M + 5 * M)                      // выполнено 📖, осталось 🏠🧬💀🩸
  assert.equal(core.setMonoQueue(st, 5, D0 + 2 * 60 * M) !== null, true)
  assert.deepEqual(st.sv, ['🏠', '🧬', '💀', '🩸'])
  const alt = st.queue.slice()
  core.process(st, at(11, 0, 1))
  assert.deepEqual(st.sv, core.DAILY)                        // отложенная — на новый день
  assert.deepEqual(st.queue, alt)                            // чередование на экране как было
  assert.equal(core.dropMonoQueue(st, at(11, 0, 2)), true)
  assert.deepEqual(st.queue, core.DAILY)
  // отложенная пустая (ежедневную выполнили, потом поставили чередование): после удаления очереди нет
  const s2 = core.newState()
  s2.queue = []
  core.setMonoQueue(s2, 2, D0)
  assert.deepEqual(s2.sv, [])
  assert.equal(core.dropMonoQueue(s2, D0 + M), true)
  assert.deepEqual(s2.queue, [])
})

t('перезапуск: остаток и день помнятся; сохранение до 2.18 (без дня) получает полную ежедневную очередь, а идущий автостарт доигрывается по своей', () => {
  const st = core.newState()
  core.process(st, D0)
  core.startAuto(st, D0)
  core.process(st, D0 + 30 * M + 5 * M)
  core.stopAll(st, D0 + 31 * M + 5 * M)
  const back = core.restore(JSON.stringify(st))
  assert.deepEqual(back.queue, ['🏠', '🧬', '💀', '🩸'])
  assert.equal(back.dk, st.dk)
  const old = JSON.parse(JSON.stringify(st))
  delete old.dk
  old.queue = ['🩸', '💀', '🧬', '🩸', '💀', '🩸']          // окно из шести, как хранила 2.16
  assert.deepEqual(core.restore(JSON.stringify(old)).queue, core.DAILY)
  const pausedEmpty = core.newState(); pausedEmpty.dk = core.dayKey(D0); pausedEmpty.queue = []
  const back2 = core.restore(JSON.stringify(pausedEmpty))
  assert.deepEqual(back2.queue, [])                          // выполненная сегодня очередь остаётся пустой и после перезапуска
  assert.equal(back2.dk, core.dayKey(D0))
})

t('ежедневная очередь с отдыхом после каждого занятия: пять занятий и четыре отдыха, после последнего отдыха нет', () => {
  const st = core.newState()
  st.rf = 1
  core.startAuto(st, D0)
  const evs = core.process(st, D0 + 5 * 30 * M + 4 * 5 * M).events
  assert.equal(evs.length, 5)
  assert.equal(st.auto, false)
  assert.deepEqual(st.queue, [])
  assert.equal(core.overlayKind(st), '')
})

t('очередь чередования (2.14, с 2.15 без запуска): нажатое занятие и 🩸 бесконечно (📖🩸📖🩸…, для 🩸 — 🩸🩸🩸…); обычная откладывается и возвращается на то же место после удаления; перезапуск помнит', () => {
  const st = core.newState()
  core.startAuto(st, T)
  core.process(st, T + 3 * 30 * M + 5 * M)                    // 📖🩸💀 выполнены, идёт четвёртое
  core.stopAll(st, T + 3 * 30 * M + 6 * M)
  const rest = st.queue.slice()
  assert.deepEqual(rest, ['💀', '🩸'])                           // ежедневная: 📖🏠🧬 выполнены, осталось 💀🩸
  const t1 = T + 300 * M
  assert.equal(core.setMonoQueue(st, 5, t1) !== null, true)    // нажали 📖
  assert.deepEqual(st.queue, ['📖', '🩸', '📖', '🩸', '📖', '🩸'])   // нажатое стоит первым
  assert.deepEqual(st.mp, ['📖', '🩸'])
  assert.equal(st.auto, false)                                // только поставлена, не запущена
  assert.equal(core.anyRunning(st), false)
  assert.deepEqual(core.nextDue(st), [])
  core.startAuto(st, t1)                                      // запуск — обычным нажатием на очередь
  assert.equal(st.auto, true)
  assert.equal(core.activeIdx(st), 5)
  assert.equal(core.setMonoQueue(st, 0, t1 + M), null)        // пока идёт — другую не поставить
  assert.deepEqual(st.mp, ['📖', '🩸'])
  core.stopAll(st, t1 + 40 * M)                               // 📖 выполнено, 🩸 остановлена посреди: окно сдвинулось на одно, по-прежнему шесть
  assert.deepEqual(st.queue, ['🩸', '📖', '🩸', '📖', '🩸', '📖'])
  assert.equal(st.mqp, 1)
  assert.notEqual(st.sv, null)
  const back = core.restore(JSON.stringify(st))
  assert.deepEqual(back.queue, st.queue)
  assert.deepEqual(back.mp, ['📖', '🩸'])
  assert.equal(back.mqp, 1)
  assert.notEqual(back.sv, null)
  assert.deepEqual(back.sv, rest)                             // отложенный остаток ежедневной тоже помнится
  // нажали 🩸 — заменяет очередь чередования: 🩸🩸🩸…
  assert.equal(core.setMonoQueue(st, 2, t1 + 90 * M) !== null, true)
  assert.deepEqual(st.queue, ['🩸', '🩸', '🩸', '🩸', '🩸', '🩸'])
  assert.deepEqual(st.mp, ['🩸', '🩸'])
  assert.equal(st.auto, false)
  core.startAuto(st, t1 + 90 * M)
  const evs = []
  for (let k = 0; k < 2; k++) evs.push(...core.process(st, t1 + 90 * M + 20 * 30 * M + 5 * M).events)
  assert.equal(evs.length, 20)                                // двадцать подряд, очередь не кончается
  assert.equal(st.auto, true)
  assert.equal(core.anyRunning(st), true)
  assert.equal(st.queue.length, 6)
  assert.notEqual(st.sv, null)
  assert.equal(st.out.filter((e) => e.k === 'qr' && e.q === '🩸'.repeat(6)).length, 3)   // записи для телефона — блоками по шесть
  core.stopAll(st, t1 + 90 * M + 20 * 30 * M + 6 * M)
  assert.equal(core.dropMonoQueue(st, t1 + 400 * M), true)    // удалили: под ней обычная, с того же места
  assert.deepEqual(st.queue, rest)
  assert.equal(st.sv, null)
  assert.equal(st.mp, null)
  assert.equal(st.auto, false)
  assert.equal(core.dropMonoQueue(st, t1 + 401 * M), false)   // обычную очередь удалить нельзя
  // чередование другого занятия: 💀🩸💀🩸…
  assert.equal(core.setMonoQueue(st, 1, t1 + 500 * M) !== null, true)
  assert.deepEqual(st.queue, ['💀', '🩸', '💀', '🩸', '💀', '🩸'])
  core.process(st, t1 + 510 * M)
  assert.equal(core.anyRunning(st), false)                    // само не пошло
  core.startAuto(st, t1 + 500 * M)
  core.process(st, t1 + 500 * M + 7 * 30 * M + 5 * M)
  assert.deepEqual(st.queue, ['🩸', '💀', '🩸', '💀', '🩸', '💀'])   // семь выполнены: окно на месте седьмого, не кончилось
  assert.equal(st.mqp, 1)
})

t('нажатие на экран = временная пауза 🩸: занятие замораживается, автостарт ждёт, возврат с того же места; 🩸 — моно и в журнал от часа', () => {
  // моно 🤖 (ценность 30): 10 минут прошло, нажатие -> 🩸 идёт 65 минут, нажатие -> 🤖 продолжает с 10-й минуты
  const st = core.newState()
  core.toggle(st, 4, T)
  core.tapOverlay(st, T + 10 * M)
  assert.equal(st.run[4], 0)
  assert.equal(st.run[2], T + 10 * M)
  assert.equal(core.overlayKind(st), 'a')
  core.tapOverlay(st, T + 75 * M)
  assert.equal(st.hold, null)
  assert.equal(st.run[2], 0)
  assert.equal(st.run[4], T + 65 * M)                      // 75 - 10: круг продолжается с той же минуты
  assert.equal(core.remaining(st, 4, T + 75 * M), 20 * M)
  const mo = st.out.filter(e => e.k === 'mo')
  assert.equal(mo.length, 1)                               // два полных круга 🩸 по 30 = 60 >= 60
  assert.equal(core.EMOJI[mo[0].i], '🩸')
  assert.equal(mo[0].n, 2)
  assert.equal(st.mono.i, 4)                               // моно 🤖 продолжается
  // автостарт: 🏠 первым — пауза не закрывает его, возврат включает автостарт
  const sa = core.newState()
  sa.queue = ['🏠', '📖']
  core.startAuto(sa, T)
  core.tapOverlay(sa, T + 5 * M)
  assert.equal(sa.auto, false)
  assert.equal(sa.q.s, 0)
  assert.equal(sa.hold.a, 3)                               // 🏠 — обычное занятие, замораживается как все
  core.process(sa, T + 50 * M)                             // 🩸 идёт, очередь не двигается
  assert.deepEqual(sa.queue, ['🏠', '📖'])
  core.tapOverlay(sa, T + 50 * M)
  assert.equal(sa.auto, true)
  assert.equal(sa.run[3], T + 45 * M)
  core.process(sa, T + 75 * M)                             // 🏠 закрылся на 30-й минуте своего круга, пошёл 📖
  assert.deepEqual(sa.queue, ['📖'])
  // 🩸 уже идёт обычным запуском — нажатие ничего не делает; остановить совсем во время паузы отпускает замороженное
  const sb = core.newState()
  core.toggle(sb, 2, T)
  assert.equal(core.tapOverlay(sb, T + M).changed, false)
  const sc = core.newState()
  core.toggle(sc, 4, T)
  core.tapOverlay(sc, T + 10 * M)
  core.stopAll(sc, T + 20 * M)
  assert.equal(sc.hold, null)
  assert.equal(core.anyRunning(sc), false)
  assert.equal(sc.out.filter(e => e.k === 'b' && e.f === 0).length, 2)   // и 🩸, и замороженное 🤖 отправили пройденное
  // перезапуск приложения в паузе ничего не теряет
  const sd = core.newState()
  sd.queue = ['🤖', '📖']
  core.startAuto(sd, T)
  core.tapOverlay(sd, T + 7 * M)
  const sr = core.restore(JSON.stringify(sd))
  assert.equal(sr.hold.a, 4)
  assert.equal(sr.hold.auto, true)
  assert.equal(sr.hold.el, 7 * M)
})


// ===================== ЗЕЛЁНАЯ ПАУЗА НА ПЯТЬ МИНУТ (1.23.0) =====================
t('🏠 — обычное занятие: свой розовый экран, секундомер, событие для 🏠, очередь не трогает (моно)', () => {
  const st = core.newState()
  st.queue = ['🏠', '🧬']
  core.toggle(st, 3, T)
  assert.equal(core.overlayKind(st), 'a')
  assert.equal(core.EMOJI[core.activeIdx(st)], '🏠')
  assert.equal(core.process(st, T + 30 * M).events.length, 0)
  core.stopAll(st, T + 30 * M)
  const ev = st.out.filter((e) => e.k === 'b')
  assert.equal(ev.length, 1)
  assert.equal(core.EMOJI[ev[0].i], '🏠')
  assert.equal(ev[0].ms, 30 * M)
  assert.deepEqual(st.queue, ['🏠', '🧬'])
})

t('пауза: идёт занятие — по нажатию на верх весь экран зелёный, занятие заморожено, цифры 05:00, телефону ничего не уходит', () => {
  const st = core.newState()
  core.toggle(st, 4, T)
  const r = core.startPause(st, T + 10 * M)
  assert.equal(r.changed, true)
  assert.equal(core.overlayKind(st), 'g')
  assert.equal(st.run[4], 0)
  assert.equal(st.hold.el, 10 * M)
  assert.equal(core.clock(core.ovLeftAny(st, T + 10 * M)), '05:00')
  assert.equal(core.clock(core.ovLeftAny(st, T + 12 * M + 1000)), '02:59')
  assert.deepEqual(core.ovTop(st), [])                                   // на зелёном экране очереди и значков нет
  assert.equal(core.activeIdx(st), -1)
  assert.equal(core.anyRunning(st), true)
  assert.equal(st.out.length, 0)
  assert.equal(core.startPause(st, T + 11 * M).changed, false)            // вторая пауза поверх — ничего
  assert.equal(core.tapOverlay(st, T + 11 * M).changed, false)            // нажатие 🩸 на зелёном — ничего
})

t('пауза кончилась (5 минут): само возвращается розовый экран, занятие продолжается с того же места круга, ovDone / ovFresh для вибрации', () => {
  const st = core.newState()
  core.toggle(st, 4, T)
  core.startPause(st, T + 10 * M)
  assert.equal(core.process(st, T + 14 * M + 59000).ovDone, false)
  const r = core.process(st, T + 15 * M + 2000)
  assert.equal(r.ovDone, true); assert.equal(r.ovKind, 'g'); assert.equal(r.ovFresh, true)
  assert.equal(core.overlayKind(st), 'a')
  assert.equal(st.hold, null)
  assert.equal(st.run[4], T + 5 * M)                                      // пауза не засчитана: осталось 20 минут круга, как и было
  assert.equal(core.remaining(st, 4, T + 15 * M), 20 * M)
  assert.equal(st.mono.i, 4)
  assert.equal(st.out.length, 0)
})

t('пауза и закрытое приложение: пауза кончилась давно — моно-секундомер вернулся в момент её конца и идёт дальше; время без паузы не считается', () => {
  const st = core.newState()
  core.toggle(st, 4, T)
  core.startPause(st, T + 10 * M)                          // секундомер встал на 10:00
  const r = core.process(st, T + 100 * M)                  // пауза (до 15-й минуты) кончилась давно
  assert.equal(r.ovDone, true); assert.equal(r.ovFresh, false)
  assert.equal(r.events.length, 0)
  assert.equal(st.run[4], T + 5 * M)                       // занятие вернулось с метки, от которой идут те же 10 минут + дальше
  assert.equal(core.clockUp(core.monoElapsed(st, T + 100 * M)), '1:35:00')   // 10 минут до паузы + 85 минут после неё
  core.stopAll(st, T + 100 * M)
  assert.equal(st.out.filter((e) => e.k === 'b').reduce((a, e) => a + e.ms, 0), 95 * M)
})

t('пауза: нажатие на зелёный экран возвращает занятие раньше срока; долгое — остановка совсем (пройденное шлётся, моно-запись тоже)', () => {
  const st = core.newState()
  core.toggle(st, 0, T)
  core.startPause(st, T + 10 * M)
  const e = core.endPause(st, T + 12 * M)
  assert.equal(e.changed, true)
  assert.equal(core.overlayKind(st), 'a')
  assert.equal(st.run[0], T + 2 * M)                                      // осталось 20 минут
  assert.equal(core.endPause(st, T + 13 * M).changed, false)              // пауза уже кончилась
  const s2 = core.newState()
  core.toggle(s2, 0, T)
  core.startPause(s2, T + 40 * M)                                         // один полный круг и 10 минут
  core.stopAll(s2, T + 42 * M)
  assert.equal(core.overlayKind(s2), '')
  assert.equal(s2.hold, null); assert.equal(s2.q.s, 0)
  assert.deepEqual(s2.out.filter((x) => x.k === 'b').map((x) => [x.f, x.ms / M]), [[1, 30], [0, 10]])
  assert.equal(s2.out.filter((x) => x.k === 'mo').length, 0)              // 30 минут < 60 — в журнал не идёт
})

t('пауза и автостарт: очередь стоит, автостарт возвращается после паузы и идёт по очереди; пауза не закрывает занятие', () => {
  const st = core.newState()
  st.queue = ['🏠', '🤖', '📖']
  core.startAuto(st, T)
  core.startPause(st, T + 10 * M)
  assert.equal(st.auto, false); assert.equal(st.hold.auto, true)
  assert.deepEqual(st.queue, ['🏠', '🤖', '📖'])
  core.process(st, T + 14 * M)
  assert.deepEqual(core.ovTop(st), [])
  core.process(st, T + 16 * M)
  assert.equal(st.auto, true)
  assert.equal(st.run[3], T + 5 * M)
  assert.deepEqual(core.ovTop(st), ['🏠', '🤖', '📖'])                    // розовый: снова остаток очереди
  core.process(st, T + 36 * M)                                            // 🏠 закрылся на 35-й минуте, пошёл 🤖
  assert.deepEqual(st.queue, ['🤖', '📖'])
  assert.equal(st.run[4], T + 35 * M)
})

t('пауза и 🩸-пауза не мешают друг другу: во время 🩸-паузы зелёную не включить; зелёную можно включить на 🩸, идущем обычным запуском', () => {
  const st = core.newState()
  core.toggle(st, 4, T)
  core.tapOverlay(st, T + 5 * M)                                          // 🩸 вместо 🤖
  assert.equal(core.startPause(st, T + 6 * M).changed, false)
  const s2 = core.newState()
  core.toggle(s2, 2, T)
  assert.equal(core.startPause(s2, T + 6 * M).changed, true)
  core.process(s2, T + 12 * M)
  assert.equal(s2.run[2], T + 5 * M)                                       // пауза 6-я — 11-я минуты, круг продолжается с 6-й
  assert.equal(core.startPause(core.newState(), T).changed, false)   // ничего не идёт — паузы нет
})

t('пауза: ровно пять минут; сохранение и восстановление; будильник — только конец паузы (у моно-секундомера конца круга нет)', () => {
  const st = core.newState()
  core.toggle(st, 4, T)
  core.startPause(st, T + 5000)
  assert.equal(core.ovLen(st), 5 * M)
  assert.equal(core.process(st, T + 5 * M + 4999).ovDone, false)
  assert.equal(core.process(st, T + 5 * M + 5000).ovDone, true)
  const s = core.newState()
  core.toggle(s, 4, T)
  core.startPause(s, T + 10 * M)
  const back = core.restore(JSON.stringify(s))
  assert.equal(core.overlayKind(back), 'g')
  assert.equal(back.hold.el, 10 * M); assert.equal(back.hold.z, 1)
  assert.equal(back.mono, null)                                              // моно хранится в паузе, а не в состоянии
  assert.equal(back.hold.mono.i, 4)
  const plan = core.alarmPlan(s, 3)
  const kinds = plan.filter((p) => p.url === 'app-service/alarm').map((p) => p.param.split('|')[0] + '@' + Math.round((+p.param.split('|')[1] * 1000 - T) / M))
  assert.deepEqual(kinds, ['quick@15'])
  const bad = JSON.parse(JSON.stringify(s)); bad.hold = null                  // зелёный экран без замороженного занятия — мусор
  assert.equal(core.overlayKind(core.restore(JSON.stringify(bad))), '')
  // пауза и не секундомер: очередь (автостарт) — как раньше, конец паузы и конец круга
  const q = core.newState()
  q.queue = ['🤖']
  core.startAuto(q, T)
  core.startPause(q, T + 10 * M)
  const kq = core.alarmPlan(q, 3).filter((p) => p.url === 'app-service/alarm').map((p) => p.param.split('|')[0] + '@' + Math.round((+p.param.split('|')[1] * 1000 - T) / M))
  assert.deepEqual(kq.slice(0, 2), ['quick@15', 'hour@35'])
})

const mins = (arr) => arr.map((x) => Math.round((x.ts - T) / M))

t('отдых по расписанию: 🌴 как пункт очереди выбрасывается; по умолчанию отдых выключен, в очередях включён, в моно выключен; настройки принимают только 0–3', () => {
  assert.deepEqual(core.cleanQueue(['🌴', '🩸', 'x', '🌴']), ['🩸'])
  const st = core.newState()
  assert.equal(st.rf, 0)
  assert.equal(st.rq, 1)
  assert.equal(st.rn, 0)
  assert.equal(core.restOn(st, 'q'), false)                      // частота «выкл.»
  assert.equal(core.setRestFreq(st, 4), false)
  assert.equal(core.setRestFreq(st, 1.5), false)
  assert.equal(core.setRestFreq(st, 2), true)
  assert.equal(core.setRestFreq(st, 2), false)                   // то же значение
  assert.equal(core.restOn(st, 'q'), true)
  assert.equal(core.restOn(st, 'm'), false)
  assert.equal(core.toggleRestMode(st, 'm'), true)
  assert.equal(core.restOn(st, 'm'), true)
  assert.equal(core.toggleRestMode(st, 'q'), false)
  assert.equal(core.restOn(st, 'q'), false)
  const back = core.restore(JSON.stringify(st))                  // переживает перезапуск
  assert.equal(back.rf, 2)
  assert.equal(back.rq, 0)
  assert.equal(back.rn, 1)
  const old = core.restore(JSON.stringify({ v: 7, run: [0, 0, 0, 0, 0, 0], q: { k: '', s: 0, run: 0 }, out: [], queue: [] }))   // сохранение 1.28.0: настроек отдыха нет
  assert.equal(old.rf, 0)
  assert.equal(old.rq, 1)
  assert.equal(old.rn, 0)
  const bad = core.restore(JSON.stringify({ v: 7, run: [0, 0, 0, 0, 0, 0], rf: 9, rq: 'x', rn: 7, rc: 50, q: { k: '', s: 0, run: 0 }, out: [], queue: [] }))
  assert.equal(bad.rf, 0)
  assert.equal(bad.rn, 0)
  assert.equal(bad.rc, 0)
})

t('отдых после каждого занятия (1) в очереди: зелёный экран с остатком очереди, потом следующее; после последнего занятия отдыха нет; телефону об отдыхе ничего не уходит', () => {
  const st = core.newState()
  st.queue = ['🧬', '🩸', '📖']
  st.rf = 1
  core.startAuto(st, T)
  assert.equal(core.overlayKind(st), 'a')                        // сначала занятие
  let r = core.process(st, T + 30 * M)
  assert.equal(r.events.length, 1)
  assert.equal(core.overlayKind(st), 'g')                        // после занятия — отдых
  assert.equal(st.q.p, 1)
  assert.equal(st.q.run, T + 30 * M)
  assert.deepEqual(st.queue, ['🩸', '📖'])                       // выполненное убрано, отдых в очереди не стоит
  assert.deepEqual(core.ovTop(st), ['🩸', '📖'])                  // сверху остаток очереди, как у занятия (⏸ над ним рисует страница)
  assert.equal(core.activeIdx(st), -1)                           // снизу — 🌴 (рисует страница)
  assert.equal(core.anyRunning(st), true)
  assert.equal(core.ovLeftAny(st, T + 30 * M), 5 * M)            // по умолчанию отдых 5 минут
  assert.equal(core.endPause(st, T + 31 * M).changed, false)     // нажатие на зелёный экран отдых не прерывает
  assert.equal(core.tapOverlay(st, T + 31 * M).changed, false)
  assert.equal(core.startPause(st, T + 31 * M).changed, false)
  r = core.process(st, T + 35 * M - 1)
  assert.equal(r.ovDone, false)
  r = core.process(st, T + 35 * M)
  assert.equal(r.ovDone, true)
  assert.equal(r.events.length, 0)                               // отдых телефону ничего не шлёт
  assert.equal(st.run[2], T + 35 * M)                            // 🩸 началась в момент конца отдыха
  assert.deepEqual(st.queue, ['🩸', '📖'])
  assert.deepEqual(core.ovTop(st), ['🩸', '📖'])
  r = core.process(st, T + 65 * M)
  assert.equal(core.overlayKind(st), 'g')
  assert.deepEqual(core.ovTop(st), ['📖'])
  core.process(st, T + 70 * M)
  assert.equal(st.run[5], T + 70 * M)
  r = core.process(st, T + 100 * M)                              // 📖 — последнее: после него отдыха нет
  assert.equal(core.overlayKind(st), '')
  assert.equal(st.auto, false)
  assert.equal(core.anyRunning(st), false)
  assert.deepEqual(st.queue, [])                                // дошли до конца очереди — она исчезла до завтра
  assert.equal(st.out.filter((e) => e.k === 'b').length, 3)
  const qr = st.out.find((e) => e.k === 'qr')
  assert.equal(qr.q, '🧬🩸📖')
  assert.equal(qr.m, '111')
  assert.equal(JSON.stringify(st.out).includes('🌴'), false)
  // всё сразу (приложение было закрыто): те же границы
  const c = core.newState()
  c.queue = ['🧬', '🩸', '📖']
  c.rf = 1
  core.startAuto(c, T)
  const rr = core.process(c, T + 200 * M)
  assert.deepEqual(mins(rr.events), [30, 65, 100])
  assert.equal(c.auto, false)
  assert.equal(core.overlayKind(c), '')
})

t('отдых после каждого второго (2) и третьего (3) занятия; счёт идёт с начала очереди; выкл. и «в очередях» выключено — отдыха нет', () => {
  const run = (rf, rq, q) => {
    const st = core.newState()
    st.queue = q.slice()
    st.rf = rf
    st.rq = rq
    core.startAuto(st, T)
    return { st: st, r: core.process(st, T + 400 * M) }
  }
  const five = ['🧬', '💀', '🩸', '🏠', '🤖']
  assert.deepEqual(mins(run(2, 1, five).r.events), [30, 60, 95, 125, 160])    // отдых после 2-го и 4-го
  assert.deepEqual(mins(run(3, 1, five).r.events), [30, 60, 90, 125, 155])    // отдых после 3-го
  assert.deepEqual(mins(run(3, 1, ['🧬', '💀', '🩸']).r.events), [30, 60, 90])   // после последнего отдыха нет
  assert.deepEqual(mins(run(0, 1, five).r.events), [30, 60, 90, 120, 150])    // выкл.
  assert.deepEqual(mins(run(1, 0, five).r.events), [30, 60, 90, 120, 150])    // отдых в очередях выключен
  // по шагам: после 2-го занятия отдых, после 1-го — нет
  const st = core.newState()
  st.queue = five.slice()
  st.rf = 2
  core.startAuto(st, T)
  core.process(st, T + 30 * M)
  assert.equal(core.overlayKind(st), 'a')
  core.process(st, T + 60 * M)
  assert.equal(core.overlayKind(st), 'g')
  assert.equal(st.rc, 0)                                          // счётчик сброшен отдыхом
  core.process(st, T + 65 * M)
  assert.equal(core.overlayKind(st), 'a')
  // длина отдыха настраивается
  const d = core.newState()
  d.queue = ['🧬', '🩸']
  d.rf = 1
  core.setDur(d, 'r', 20, T)
  core.startAuto(d, T)
  core.process(d, T + 30 * M)
  assert.equal(core.ovLeftAny(d, T + 30 * M), 20 * M)
  assert.equal(core.process(d, T + 50 * M - 1).ovDone, false)
  assert.equal(core.process(d, T + 50 * M).ovDone, true)
})

t('отдых в очереди: остановка совсем оставляет очередь; сохранение и перезапуск; мусорное состояние сбрасывается', () => {
  const st = core.newState()
  st.queue = ['🧬', '🩸']
  st.rf = 1
  core.startAuto(st, T)
  core.process(st, T + 30 * M)                                    // отдых идёт
  const back = core.restore(JSON.stringify(st))
  assert.equal(core.overlayKind(back), 'g')
  assert.equal(back.q.p, 1)
  assert.equal(back.auto, true)
  assert.deepEqual(back.queue, ['🩸'])
  const bad1 = JSON.parse(JSON.stringify(st)); bad1.auto = false                      // отдых без автостарта — мусор
  assert.equal(core.overlayKind(core.restore(JSON.stringify(bad1))), '')
  core.stopAll(st, T + 32 * M)
  assert.equal(core.overlayKind(st), '')
  assert.equal(st.auto, false)
  assert.deepEqual(st.queue, ['🩸'])                              // очередь осталась (а после занятия новый автостарт начнёт с неё)
  assert.equal(st.rc, 0)
  assert.equal(st.out.filter((e) => e.k === 'b').length, 1)      // ушло только выполненное занятие
})

t('отдых и моно-секундомер: у моно периодического отдыха нет (кругов нет); отдых бывает только стартовый («Начало с 🌴»); по умолчанию выкл.', () => {
  const st = core.newState()
  st.rf = 2
  st.rn = 1
  core.toggle(st, 0, T)                                           // 🧬 нажатием — секундомер
  assert.equal(core.overlayKind(st), 'a')
  const r = core.process(st, T + 130 * M)
  assert.equal(r.events.length, 0)
  assert.equal(core.overlayKind(st), 'a')                         // за два с лишним часа никакого отдыха
  assert.equal(core.anyRunning(st), true)
  assert.equal(core.clockUp(core.monoElapsed(st, T + 130 * M)), '2:10:00')
  core.stopAll(st, T + 130 * M)
  assert.equal(st.out.filter((e) => e.k === 'b').length, 5)       // 4 полных и остаток 10 минут
  assert.equal(st.mono, null)
  // сохранение и перезапуск посреди секундомера
  const m = core.newState()
  core.toggle(m, 3, T)
  const back = core.restore(JSON.stringify(m))
  assert.equal(core.monoRunning(back), true)
  assert.equal(back.mono.i, 3)
  assert.equal(core.clockUp(core.monoElapsed(back, T + 61 * M)), '1:01:00')
})

t('отдых: во время 🩸-паузы и 5-минутной паузы расписание не вмешивается; новый запуск сбрасывает счётчик', () => {
  const st = core.newState()
  st.rf = 1
  st.rn = 1
  core.toggle(st, 0, T)
  core.tapOverlay(st, T + 10 * M)                                  // 🩸-пауза: идёт 🩸 как моно, 🧬 заморожена
  core.process(st, T + 45 * M)                                     // 🩸 прошла полный промежуток (с T+10 до T+40)
  assert.equal(core.overlayKind(st), 'a')                          // отдыха нет
  const q = core.newState()
  q.rf = 3
  q.queue = ['🧬', '🩸', '📖', '🏠']
  core.startAuto(q, T)
  core.process(q, T + 30 * M)
  assert.equal(q.rc, 1)
  core.stopAll(q, T + 32 * M)
  core.startAuto(q, T + 40 * M)
  assert.equal(q.rc, 0)
})

t('«Начало с 🌴»: очередь 🏠📖🏠📖🏠📖 при 2 > 🌴 начинается с отдыха и дальше 🌴 после каждых двух; «Начало с 🩸» — с занятий; действует только там, где отдых включён', () => {
  const q = ['🏠', '📖', '🏠', '📖', '🏠', '📖']
  const run = (rf, rq, rz) => {
    const st = core.newState()
    st.queue = q.slice()
    st.rf = rf
    st.rq = rq
    st.rz = rz
    core.startAuto(st, T)
    return { st: st, r: core.process(st, T + 400 * M) }
  }
  assert.deepEqual(mins(run(2, 1, 1).r.events), [35, 65, 100, 130, 165, 195])   // 🌴 🏠📖 🌴 🏠📖 🌴 🏠📖
  assert.deepEqual(mins(run(2, 1, 0).r.events), [30, 60, 95, 125, 160, 190])    // 🏠📖 🌴 🏠📖 🌴 🏠📖
  assert.deepEqual(mins(run(1, 1, 1).r.events), [35, 70, 105, 140, 175, 210])   // 🌴 🏠 🌴 📖 ... после последнего отдыха нет
  assert.deepEqual(mins(run(2, 0, 1).r.events), [30, 60, 90, 120, 150, 180])    // отдых в очередях выключен — «начало с 🌴» не действует
  assert.deepEqual(mins(run(0, 1, 1).r.events), [30, 60, 90, 120, 150, 180])    // отдых выкл.
  // по шагам
  const st = core.newState()
  st.queue = q.slice()
  st.rf = 2
  st.rz = 1
  core.startAuto(st, T)
  assert.equal(core.overlayKind(st), 'g')                          // сразу зелёный экран отдыха
  assert.equal(st.auto, true)
  assert.deepEqual(core.ovTop(st), q)                              // очередь целиком (ещё ничего не выполнено)
  assert.equal(core.anyRunning(st), true)
  assert.equal(core.ovLeftAny(st, T), 5 * M)
  assert.deepEqual(core.nextDue(st).map((d) => Math.round((d.t - T) / M)), [5, 35, 65, 70, 100, 130, 135, 165, 195])
  let r = core.process(st, T + 5 * M)
  assert.equal(r.ovDone, true)
  assert.equal(core.overlayKind(st), 'a')
  assert.equal(st.run[3], T + 5 * M)                               // 🏠 пошла
  assert.equal(r.events.length, 0)
  const fresh = core.newState()
  fresh.queue = q.slice()
  fresh.rf = 2
  fresh.rz = 1
  core.startAuto(fresh, T)
  const back = core.restore(JSON.stringify(fresh))
  assert.equal(core.overlayKind(back), 'g')                        // перезапуск на стартовом отдыхе
  assert.equal(back.rz, 1)
  // переключатель и сохранение
  const k = core.newState()
  assert.equal(k.rz, 0)
  assert.equal(core.toggleRestStart(k), true)
  assert.equal(core.restore(JSON.stringify(k)).rz, 1)
  assert.equal(core.toggleRestStart(k), false)
  assert.equal(core.restore(JSON.stringify({ v: 7, run: [0, 0, 0, 0, 0, 0], rz: 'x', q: { k: '', s: 0, run: 0 }, out: [], queue: [] })).rz, 0)
})

t('«Начало с 🌴» в моно: занятие, запущенное кнопкой, начинается с отдыха, потом секундомер с 00:00; только когда включён отдых (частота не выкл.) и «Моно»', () => {
  const st = core.newState()
  st.rf = 2
  st.rn = 1
  st.rz = 1
  core.toggle(st, 0, T)
  assert.equal(core.overlayKind(st), 'g')                          // сразу отдых
  assert.equal(st.q.m, 0)
  assert.equal(st.run[0], 0)
  assert.deepEqual(core.ovTop(st), ['🔄', '🧬'])
  assert.deepEqual(core.nextDue(st).map((d) => Math.round((d.t - T) / M)), [5])   // один будильник — конец отдыха; у секундомера конца нет
  assert.equal(core.process(st, T + 5 * M - 1).ovDone, false)
  const r = core.process(st, T + 5 * M)
  assert.equal(r.ovDone, true)
  assert.equal(core.overlayKind(st), 'a')
  assert.equal(st.run[0], T + 5 * M)                               // секундомер пошёл с 00:00 после отдыха
  assert.equal(core.clockUp(core.monoElapsed(st, T + 5 * M)), '00:00')
  assert.equal(core.process(st, T + 100 * M).events.length, 0)
  assert.deepEqual(core.nextDue(st), [])
  core.stopAll(st, T + 100 * M)
  assert.equal(st.out.filter((e) => e.k === 'b').reduce((a, e) => a + e.ms, 0), 95 * M)   // отдых в передаваемое время не входит
  assert.equal(st.mono, null)
  // остановка во время стартового отдыха: ничего не уходит
  const z = core.newState()
  z.rf = 1; z.rn = 1; z.rz = 1
  core.toggle(z, 1, T)
  core.stopAll(z, T + 2 * M)
  assert.equal(z.out.length, 0)
  assert.equal(z.mono, null)
  assert.equal(core.overlayKind(z), '')
  // сохранение на стартовом отдыхе
  const k = core.newState()
  k.rf = 1; k.rn = 1; k.rz = 1
  core.toggle(k, 3, T)
  const back = core.restore(JSON.stringify(k))
  assert.equal(core.overlayKind(back), 'g')
  assert.equal(back.q.m, 3)
  assert.equal(back.mono.i, 3)
  const bad = JSON.parse(JSON.stringify(k)); bad.mono = null                           // отдых без моно-занятия — мусор
  assert.equal(core.overlayKind(core.restore(JSON.stringify(bad))), '')
  // «Моно» выключено — начало с 🌴 не действует
  const o = core.newState()
  o.rf = 2
  o.rz = 1
  core.toggle(o, 0, T)
  assert.equal(core.overlayKind(o), 'a')
  // частота «выкл.» — тоже
  const f = core.newState()
  f.rn = 1
  f.rz = 1
  core.toggle(f, 0, T)
  assert.equal(core.overlayKind(f), 'a')
  // на 🩸-паузе (временная пауза занятия) отдыха в начале нет
  const h = core.newState()
  h.rf = 1
  h.rn = 1
  h.rz = 1
  core.toggle(h, 0, T)
  core.process(h, T + 5 * M)
  core.tapOverlay(h, T + 10 * M)
  assert.equal(core.overlayKind(h), 'a')
})

t('длинный отдых убран (2.15): шедший при обновлении закрывается, старые поля ls / lp не читаются; длительности 1 2 3 5 / 7 8 9 10 / 20 25 30 35, старые значения — ближайшие', () => {
  assert.equal(core.startLongRest, undefined)
  assert.equal(core.pauseLongRest, undefined)
  assert.equal(core.setDur(core.newState(), 'l', 30, T), false)
  const old = core.restore(JSON.stringify({ v: 7, run: [0, 0, 0, 0, 0, 0], ls: 30, lp: { left: 5 * M, at: T }, q: { k: 'g', s: 1, run: T, p: 1, l: 1 }, out: [], queue: [] }))
  assert.equal(core.overlayKind(old), '')                         // шёл длинный отдых — после обновления его нет
  assert.equal(old.ls, undefined)
  assert.equal(old.lp, undefined)
  assert.deepEqual(core.nextDue(old), [])
  const m = core.restore(JSON.stringify({ v: 7, run: [0, 0, 0, 0, 0, 0], wk: 60, rs: 15, ts: 40, q: { k: '', s: 0, run: 0 }, out: [], queue: [] }))
  assert.equal(m.wk, 35)                                          // 60 — самое длинное теперь 35
  assert.equal(m.rs, 10)                                          // 15: 10 и 20 одинаково близко — меньшее
  assert.equal(m.ts, 35)
})

t('досрочный конец отдыха (нажатие на пальму): в очереди сразу следующее занятие, в моно занятие продолжается; пятиминутная пауза и не-отдых не прерываются', () => {
  const st = core.newState()
  st.queue = ['🧬', '🩸', '📖']
  st.rf = 1
  core.startAuto(st, T)
  core.process(st, T + 30 * M)                                     // 🧬 прошла, отдых
  assert.equal(core.overlayKind(st), 'g')
  const sk = core.skipRest(st, T + 32 * M)                         // нажали на пальму через 2 минуты
  assert.equal(sk.changed, true)
  assert.equal(core.overlayKind(st), 'a')
  assert.equal(st.run[2], T + 32 * M)                              // 🩸 началась сразу
  assert.deepEqual(st.queue, ['🩸', '📖'])
  assert.equal(st.auto, true)
  assert.equal(st.rc, 0)                                           // счёт после отдыха с нуля
  assert.deepEqual(core.nextDue(st).map((d) => Math.round((d.t - T) / M)), [62, 67, 97])   // 🩸 до 62, отдых до 67, 📖 до 97
  const r = core.process(st, T + 62 * M)                           // 🩸 закончилась, снова отдых
  assert.equal(r.events.length, 1)
  assert.equal(core.overlayKind(st), 'g')
  // моно: стартовый отдых прерван — секундомер идёт с этого момента
  const m = core.newState()
  m.rf = 1
  m.rn = 1
  m.rz = 1
  core.toggle(m, 0, T)
  assert.equal(core.overlayKind(m), 'g')
  core.skipRest(m, T + 3 * M)
  assert.equal(core.overlayKind(m), 'a')
  assert.equal(m.run[0], T + 3 * M)
  assert.equal(core.clockUp(core.monoElapsed(m, T + 3 * M)), '00:00')
  assert.equal(core.clockUp(core.monoElapsed(m, T + 63 * M)), '1:00:00')
  // пятиминутная пауза не прерывается
  const g = core.newState()
  core.toggle(g, 4, T)
  core.startPause(g, T + M)
  assert.equal(core.skipRest(g, T + 2 * M).changed, false)
  assert.equal(core.overlayKind(g), 'g')
  // ничего не идёт — ничего не делает
  assert.equal(core.skipRest(core.newState(), T).changed, false)
  // последнего занятия нет (отдыха после последнего не бывает), но на всякий случай: очередь пуста — автостарт выключается
  const z = core.newState()
  z.queue = ['🧬']
  z.rf = 1
  z.rz = 1
  core.startAuto(z, T)                                             // стартовый отдых
  core.skipRest(z, T + M)
  assert.equal(core.overlayKind(z), 'a')
  assert.equal(z.run[0], T + M)
})

t('отдых: будильники стоят на каждой границе занятия и на каждом конце отдыха, страница — только на первую', () => {
  const st = core.newState()
  st.queue = ['🧬', '🩸', '📖']
  st.rf = 1
  core.startAuto(st, T)
  let d = core.nextDue(st)
  assert.deepEqual(d.map((x) => Math.round((x.t - T) / M)), [30, 35, 65, 70, 100])
  assert.deepEqual(d.map((x) => x.n), [4, 3, 2, 1, 0])
  const plan = core.alarmPlan(st, 12)
  const svc = plan.filter((p) => p.url === 'app-service/alarm').map((p) => Math.round((+p.param.split('|')[1] * 1000 - T) / M))
  assert.deepEqual(svc, [30, 35, 65, 70, 100])
  assert.equal(plan.filter((p) => p.url === 'page/index').length, 1)
  core.process(st, T + 30 * M)                                     // идёт отдых: первой границей стал его конец
  d = core.nextDue(st)
  assert.deepEqual(d.map((x) => Math.round((x.t - T) / M)), [35, 65, 70, 100])
  // по второму занятию: отдых после каждого второго
  const s2 = core.newState()
  s2.queue = ['🧬', '🩸', '📖', '🏠']
  s2.rf = 2
  core.startAuto(s2, T)
  assert.deepEqual(core.nextDue(s2).map((x) => Math.round((x.t - T) / M)), [30, 60, 65, 95, 125])
  // отдых в очередях выключен — границы как у обычной очереди
  s2.rq = 0
  assert.deepEqual(core.nextDue(s2).map((x) => Math.round((x.t - T) / M)), [30, 60, 90, 120])
  // длина отдыха 20 минут
  const s3 = core.newState()
  s3.queue = ['🧬', '🩸']
  s3.rf = 1
  core.setDur(s3, 'r', 20, T)
  core.startAuto(s3, T)
  assert.deepEqual(core.nextDue(s3).map((x) => Math.round((x.t - T) / M)), [30, 50, 80])
  // моно-секундомер: будильников нет; только стартовый отдых даёт одну границу — его конец
  const m = core.newState()
  m.rf = 2
  m.rn = 1
  m.rz = 1
  core.toggle(m, 0, T)
  assert.deepEqual(core.nextDue(m).map((x) => Math.round((x.t - T) / M)), [5])
  core.process(m, T + 5 * M)
  assert.deepEqual(core.nextDue(m), [])
  const o = core.newState()
  core.toggle(o, 0, T)
  assert.deepEqual(core.nextDue(o), [])
})

t('длительность настраивается (1 2 3 5 / 7 8 9 10 / 20 25 30 35): занятие 🩸, отдых 🌴 и 🪦; во время занятия нельзя; кривое значение не принимается; переживает перезапуск', () => {
  assert.deepEqual(core.DURS, [1, 2, 3, 5, 7, 8, 9, 10, 20, 25, 30, 35])
  const st = core.newState()
  assert.equal(core.workMin(st), 30)
  assert.equal(core.restMin(st), 5)
  assert.equal(core.setDur(st, 'w', 35, T), true)
  assert.equal(core.fullMs(st), 35 * M)
  assert.equal(core.valueMs(st), 35 * M)
  assert.equal(core.label(st, core.remaining(st, 0, T)), '35')
  assert.equal(core.setDur(st, 'r', 20, T), true)
  assert.equal(core.ovLen(st), 20 * M)
  assert.equal(core.setDur(st, 'w', 15, T), false)            // не из списка
  assert.equal(core.setDur(st, 'x', 10, T), false)
  assert.equal(core.setDur(st, 'w', 35, T), false)            // то же значение
  assert.equal(core.workMin(st), 35)
  core.toggle(st, 0, T)
  assert.equal(core.setDur(st, 'w', 10, T), false)            // пока идёт занятие — нельзя
  assert.equal(core.setDur(st, 'r', 10, T), false)
  core.toggle(st, 0, T + 1000)
  const back = core.restore(JSON.stringify(st))
  assert.equal(back.wk, 35)
  assert.equal(back.rs, 20)
  const bad = JSON.parse(JSON.stringify(st)); bad.wk = 'мусор'; bad.rs = 'мусор'
  const b2 = core.restore(JSON.stringify(bad))
  assert.equal(b2.wk, 30)
  assert.equal(b2.rs, 5)
  // занятие на 10 минут (очередь): событие раз в 10 минут, на телефон уходит ценность 10 минут; моно-секундомер при остановке делит время на промежутки по 10
  const d = core.newState()
  core.setDur(d, 'w', 10, T)
  d.queue = ['💀']
  core.startAuto(d, T)
  assert.equal(core.label(d, core.remaining(d, 1, T + 3 * M)), '7')
  const r = core.process(d, T + 10 * M)
  assert.equal(r.events.length, 1)
  assert.equal(r.events[0].ms, 10 * M)
  const dm = core.newState()
  core.setDur(dm, 'w', 10, T)
  core.toggle(dm, 1, T)
  assert.equal(dm.mono.val, 10)
  // пятиминутная пауза (нажатие на верх розового экрана) тоже берёт длину отдыха
  const g = core.newState()
  core.setDur(g, 'r', 10, T)
  core.toggle(g, 4, T)
  core.startPause(g, T + M)
  assert.equal(core.ovLeftAny(g, T + M), 10 * M)
  assert.equal(core.process(g, T + 11 * M - 1).ovDone, false)
  assert.equal(core.process(g, T + 11 * M).ovDone, true)
})

t('смена длительности занятия закрывает начатую запись очереди (ценности не смешиваются)', () => {
  const st = core.newState()
  st.queue = ['🧬', '🩸', '🤖']
  core.startAuto(st, T)
  core.process(st, T + 30 * M)                                // первое выполнено, идёт второе
  core.stopAll(st, T + 31 * M)
  assert.equal(st.qs !== null, true)
  assert.equal(core.setDur(st, 'w', 10, T + 32 * M), true)
  assert.equal(st.qs, null)
  const qr = st.out.find((e) => e.k === 'qr')
  assert.equal(qr.v, 30)                                      // в записи — ценность, с которой началась очередь
  assert.equal(qr.m, '100')
})

t('🪦: пара с отдыхом — 🌴 > 🪦 (после отдыха), 🪦 > 🌴 (перед отдыхом), выкл. — только отдых; длительность 🪦 настраивается; сохраняется; нажатие на первую часть переходит ко второй', () => {
  const mk = (tz) => {
    const st = core.newState()
    core.setDur(st, 'w', 10, T); core.setDur(st, 'r', 5, T); core.setDur(st, 'z', 3, T)
    st.rf = 1; st.queue = ['🧬', '💀']
    core.setTombMode(st, tz)
    core.startAuto(st, T)
    return st
  }
  assert.equal(core.tombMin(core.newState()), 5)
  let st = mk(1)                                            // 🧬 10 мин, 🌴 5 мин, 🪦 3 мин, 💀
  core.process(st, T + 10 * M + 1000)
  assert.equal(core.overlayKind(st), 'g')                    // отдых (зелёный)
  core.process(st, T + 15 * M + 1000)
  assert.equal(core.overlayKind(st), 't')                    // потом 🪦 (чёрный), 3 минуты
  assert.equal(core.ovLen(st), 3 * M)
  assert.equal(core.activeIdx(st), -1)
  core.process(st, T + 18 * M + 1000)
  assert.equal(core.overlayKind(st), 'a')                    // и только потом 💀
  assert.equal(core.activeIdx(st), 1)
  st = mk(2)                                                  // 🪦 > 🌴
  core.process(st, T + 10 * M + 1000)
  assert.equal(core.overlayKind(st), 't')
  core.process(st, T + 13 * M + 1000)
  assert.equal(core.overlayKind(st), 'g')
  const back = core.restore(JSON.stringify(st))
  assert.equal(back.tz, 2); assert.equal(back.ts, 3)
  assert.equal(back.q.p, 1); assert.equal(back.q.z, undefined)
  core.process(st, T + 18 * M + 1000)
  assert.equal(core.activeIdx(st), 1)
  st = mk(0)                                                  // выкл.: только отдых
  core.process(st, T + 10 * M + 1000)
  core.process(st, T + 15 * M + 1000)
  assert.equal(core.overlayKind(st), 'a')
  st = mk(1)                                                  // нажатие на отдых: сразу 🪦; на 🪦 — сразу занятие
  core.process(st, T + 11 * M)
  core.skipRest(st, T + 11 * M)
  assert.equal(core.overlayKind(st), 't')
  core.skipRest(st, T + 12 * M)
  assert.equal(core.activeIdx(st), 1)
})

t('отдых в показываемой очереди (2.15): 🌴 там, где он пойдёт; шесть значков; выкл. — без пальм; моно — как есть', () => {
  const P = core.PALM
  const st = core.newState()
  const q = st.queue.slice()                                      // 📖🩸💀🩸🧬🩸
  assert.deepEqual(core.withRest(st, q), q)                       // отдых выключен
  st.rf = 2
  assert.deepEqual(core.withRest(st, q), [q[0], q[1], P, q[2], q[3], P])   // после каждого второго, всего шесть
  st.rf = 1; st.rz = 1
  assert.deepEqual(core.withRest(st, q), [P, q[0], P, q[1], P, q[2]])      // «Начало с 🌴»: первой 🌴
  st.rq = 0
  assert.deepEqual(core.withRest(st, q), q)                       // в очередях отдых выключен
  st.rq = 1; st.rz = 0; st.rf = 2
  core.startAuto(st, T)
  core.process(st, T + 30 * M + 1000)                             // 📖 выполнено, идёт 🩸 (одно с прошлого отдыха)
  assert.equal(st.rc, 1)
  assert.deepEqual(core.withRest(st, st.queue), [st.queue[0], P, st.queue[1], st.queue[2], P, st.queue[3]])
  core.process(st, T + 60 * M + 1000)                             // 🩸 выполнена — идёт отдых: счёт с нуля, идущий отдых в очереди не показан
  assert.equal(core.overlayKind(st), 'g')
  assert.deepEqual(core.withRest(st, core.ovTop(st)), [st.queue[0], st.queue[1], P, st.queue[2]])   // после последнего занятия отдыха нет
  const f = core.newState()
  f.queue = ['🩸', '💀']; f.rf = 1
  assert.deepEqual(core.withRest(f, f.queue), ['🩸', P, '💀'])    // после последнего занятия конечной очереди отдыха нет
  assert.deepEqual(core.withRest(f, [core.LOOP, '🩸']), [core.LOOP, '🩸'])   // моно — как есть
  assert.deepEqual(core.withRest(f, []), [])
})

t('вкладка для «Задач 2» (2.18): нет занятия — 0; 🏠 0, 🤖 1, 📖 2, 🧬 3, 💀 4, 🩸 5; зелёная пауза и отдых — снова 0', () => {
  const E = core.EMOJI
  const st0 = core.newState()
  assert.equal(core.tabOf(st0), 0)
  const want = { [E[3]]: 0, [E[4]]: 1, [E[5]]: 2, [E[0]]: 3, [E[1]]: 4, [E[2]]: 5 }
  for (let i = 0; i < core.COUNT; i++) {
    const st = core.newState()
    core.toggle(st, i, T)                                         // моно-занятие i идёт
    assert.equal(core.tabOf(st), want[E[i]], E[i])
    core.stopAll(st, T + 1000)
    assert.equal(core.tabOf(st), 0)
  }
  const st = core.newState()
  core.toggle(st, 5, T)
  core.startPause(st, T + 1000)                                   // зелёная пауза: занятие заморожено, ничего не идёт
  assert.equal(core.tabOf(st), 0)
  assert.deepEqual(core.TAB_OF.slice().sort(), [0, 1, 2, 3, 4, 5])
})


// ====================== 🏕️ (2.22) ======================
const H = 60 * M
const done = (st) => { st.queue = []; st.dk = core.dayKey(D0) }   // ежедневная очередь на сегодня выполнена
const bsum = (st) => st.out.filter((e) => e.k === 'b').reduce((a, e) => a + e.ms, 0)

t('🏕️ копятся за каждые 10 часов занятий, которые ушли телефону: и моно, и очередь, и неполные круги; больше пяти не бывает, остаток часов идёт дальше', () => {
  const st = core.newState()
  assert.equal(st.cs, 0)
  core.toggle(st, 2, D0)                         // моно 🩸 (секундомер)
  core.toggle(st, 2, D0 + 3 * H)                 // остановили через три часа
  assert.equal(bsum(st), 3 * H)                  // ровно столько ушло телефону
  assert.equal(st.cs, 0)
  assert.equal(st.hs, 3 * H)                     // копится к следующей
  core.toggle(st, 1, D0 + 3 * H + 1000)
  core.toggle(st, 1, D0 + 3 * H + 1000 + 7 * H - 3 * H)   // ещё четыре часа 💀 — всего семь, ещё не 10
  assert.equal(st.cs, 0)
  core.toggle(st, 0, D0 + 10 * H)
  core.toggle(st, 0, D0 + 13 * H)                // 🧬 ещё три часа — набралось больше 10
  assert.equal(st.cs, 1)
  assert.equal(Math.round((bsum(st) - 10 * H) / 1000), Math.round(st.hs / 1000))   // остаток = всё, что ушло, минус 10 часов (потерь и двойного счёта нет)
  assert.equal(st.hs < 10 * H, true)
  // очередь: автостарт тоже считается (5 занятий по 30 минут = 2,5 часа)
  const q = core.newState()
  core.startAuto(q, D0)
  core.process(q, D0 + 5 * 30 * M + 1000)
  assert.equal(q.queue.length, 0)
  assert.equal(q.hs, 5 * 30 * M)
  // не больше пяти: 60 часов моно — пять, лишнее пропадает; потом счёт идёт дальше
  const m = core.newState()
  core.toggle(m, 2, D0)
  core.toggle(m, 2, D0 + 60 * H)
  assert.equal(m.cs, 5)
  assert.equal(m.hs, 0)
  core.toggle(m, 2, D0 + 61 * H)
  core.toggle(m, 2, D0 + 66 * H)
  assert.equal(m.cs, 5)
  assert.equal(m.hs, 5 * H)
})

t('🏕️: пауза 🩸 и остановленное на паузе занятие тоже считаются; зелёная пауза, отдых 🌴 и сам таймер 🏕️ время не дают', () => {
  const st = core.newState()
  st.rf = 1
  core.toggle(st, 5, D0)                         // 📖 моно
  core.tapOverlay(st, D0 + 40 * M)               // пауза 🩸
  core.tapOverlay(st, D0 + 100 * M)              // назад: 🩸 шла 60 минут
  assert.equal(st.hs, 60 * M)                    // 🩸 засчитана (📖 замороженная ещё впереди)
  core.stopAll(st, D0 + 130 * M)
  assert.equal(st.hs, 60 * M + 40 * M + 30 * M)  // 📖 40 мин до паузы + 30 после
  const g = core.newState()
  core.toggle(g, 2, D0)
  core.startPause(g, D0 + 10 * M)                // зелёная пауза 5 минут: ничего не уходит
  const h0 = g.hs
  core.process(g, D0 + 16 * M)
  assert.equal(g.hs, h0)
  const c = core.newState(); done(c); c.cs = 1
  core.startCamp(c, D0)
  core.process(c, D0 + 61 * M)
  assert.equal(c.hs, 0)                          // таймер 🏕️ время не копит
  assert.equal(c.out.length, 0)
})

t('таймер 🏕️: запускается, только когда ничего не идёт, ежедневной очереди нет и есть хотя бы одна 🏕️', () => {
  const a = core.newState(); a.cs = 2                     // ежедневная очередь есть — запустить нельзя
  assert.equal(core.startCamp(a, D0).changed, false)
  assert.equal(core.overlayKind(a), '')
  const b = core.newState(); done(b)                      // очереди нет, но нет и 🏕️
  assert.equal(core.startCamp(b, D0).changed, false)
  const c = core.newState(); done(c); c.cs = 1
  core.toggle(c, 2, D0)                                    // идёт занятие
  assert.equal(core.startCamp(c, D0 + 1000).changed, false)
  core.stopAll(c, D0 + 2000)
  c.queue = []
  const r = core.startCamp(c, D0 + 3000)
  assert.equal(r.changed, true)
  assert.equal(core.overlayKind(c), 'c')
  assert.equal(core.anyRunning(c), true)                   // другое запустить нельзя (страница прячет кнопки)
  assert.equal(core.startCamp(c, D0 + 4000).changed, false)   // второй раз не запускается
  const w = core.newState(); w.mp = ['🩸', '🩸']; w.sv = []; w.queue = ['🩸', '🩸', '🩸', '🩸', '🩸', '🩸']; w.cs = 1; w.dk = core.dayKey(D0)   // очередь чередования стоит — она поверх, 🏕️ не запустить
  assert.equal(core.startCamp(w, D0).changed, false)
})

t('таймер 🏕️: 60 минут, одна 🏕️ тратится через 5 минут работы; остановили раньше — не тратится; закрытое приложение — по меткам времени', () => {
  const st = core.newState(); done(st); st.cs = 3
  core.startCamp(st, D0)
  assert.equal(core.ovLen(st), 60 * M)
  assert.equal(core.clock(core.ovLeftAny(st, D0)), '60:00')
  core.process(st, D0 + 4 * M + 59 * 1000)
  assert.equal(st.cs, 3)                                   // ещё не потрачена
  core.stopAll(st, D0 + 4 * M + 59 * 1000)                 // остановили раньше пяти минут
  assert.equal(st.cs, 3)
  assert.equal(core.overlayKind(st), '')
  assert.equal(st.out.length, 0)                           // телефону ничего не уходит
  core.startCamp(st, D0 + H)
  core.process(st, D0 + H + 5 * M)
  assert.equal(st.cs, 2)                                   // ровно на пятой минуте
  core.process(st, D0 + H + 30 * M)
  assert.equal(st.cs, 2)                                   // потрачена одна, а не по одной в каждый тик
  core.stopAll(st, D0 + H + 31 * M)                        // остановили после пяти минут — потраченное не возвращается
  assert.equal(st.cs, 2)
  // приложение было закрыто: сразу открыли через два часа — и потрачена одна, и таймер закончился (вибрация не свежая)
  core.startCamp(st, D0 + 3 * H)
  const r = core.process(st, D0 + 5 * H)
  assert.equal(st.cs, 1)
  assert.equal(core.overlayKind(st), '')
  assert.equal(r.ovDone, true)
  assert.equal(r.ovFresh, false)
  // закончился вовремя: вибрация (fresh)
  core.startCamp(st, D0 + 6 * H)
  const r2 = core.process(st, D0 + 7 * H + 2000)
  assert.equal(st.cs, 0)
  assert.equal(r2.ovDone && r2.ovFresh, true)
  assert.equal(core.startCamp(st, D0 + 8 * H).changed, false)   // 🏕️ кончились
})

t('таймер 🏕️: переживает перезапуск; будильник на конец (вибрация при погасшем экране) стоит; вкладка «Задач 2» — первая; в 0:00 новая ежедневная очередь появляется, таймер идёт', () => {
  const st = core.newState(); done(st); st.cs = 2
  core.startCamp(st, D0)
  core.process(st, D0 + 6 * M)
  const back = core.restore(JSON.stringify(st))
  assert.equal(core.overlayKind(back), 'c')
  assert.equal(back.cs, 1)
  assert.equal(back.q.d, 1)
  core.process(back, D0 + 20 * M)
  assert.equal(back.cs, 1)                                  // вторая трата не происходит
  assert.deepEqual(core.nextDue(back).map((d) => d.t), [D0 + 60 * M])
  assert.equal(core.alarmPlan(back, 12).some((a) => a.url === 'app-service/alarm' && a.at === Math.round((D0 + 60 * M) / 1000) + 1), true)
  assert.equal(core.tabOf(back), 0)
  const old = JSON.parse(JSON.stringify(st)); delete old.cs; delete old.hs   // состояние 2.21 без 🏕️ читается как есть
  const r = core.restore(JSON.stringify(old))
  assert.equal(r.cs, 0)
  assert.equal(r.hs, 0)
  const big = core.restore(JSON.stringify(Object.assign(JSON.parse(JSON.stringify(st)), { cs: 9, hs: 99 * H })))
  assert.equal(big.cs, 5)                                   // больше пяти не бывает
  assert.equal(big.hs, 0)
  const mid = core.newState(); done(mid); mid.cs = 1
  core.startCamp(mid, at(10, 23, 50))
  core.process(mid, at(11, 0, 10))                          // наступил новый день посреди таймера
  assert.equal(core.overlayKind(mid), 'c')
  assert.deepEqual(mid.queue, core.DAILY)                   // очередь на новый день уже стоит
  assert.equal(core.startCamp(mid, at(11, 0, 11)).changed, false)
})

if (bad) { console.log('\nПровалено: ' + bad); process.exit(1) }
console.log('\nВсе проверки ядра пройдены: ' + n)
