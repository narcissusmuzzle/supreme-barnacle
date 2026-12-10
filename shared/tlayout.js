/**
 * Раскладка экрана задач — версия «строки» (чистые функции, без обращений к API часов — проверяются тестами в Node).
 *
 * Экран 432 × 514, фон чёрный. Список занимает по вертикали y = 38…474 (436 px) и разделён на ROWS = 5 равных частей (по 87,2 px) —
 * это пять строк задач. Прокрутки нет: показываются только пять первых задач очереди, один экран. Между строками просвет GAP = 4 px,
 * поэтому сама строка ниже части на этот просвет (83 или 84 px — границы строк округляются до целых).
 * По горизонтали список стоит на x = 26…406 (380 px); общий сдвиг экрана влево (SHIFT_X в page/index.js) и вертикальный (DOWN там же)
 * накладываются на эти координаты уже при рисовании.
 *
 * Строка слева направо: эмодзи вкладки (38 px, вплотную к левому краю, всегда по центру строки по вертикали) и текст до самого правого края списка
 * (минимальный отступ справа — TEXT_PAD_R = 2 px). Цветных полосок (важность, сложность, срочность) с версии 1.0.8 нет. Серого фона у строк нет — фон чёрный.
 * Между строками (всегда все четыре, даже когда задач нет) и над верхней и под нижней строкой (ещё две, всего шесть) — белая линия 2 px по центру просвета на всю ширину списка.
 * Эмодзи из списка (shared/tasks.js: EMOJI) внутри самого текста задачи рисуются маленькими картинками INL_SIZE в строке между кусками текста.
 * Текст — обычный горизонтальный, шрифт 34, одна или две строки: одна строка стоит по центру строки задачи по вертикали, две занимают её почти целиком.
 */
export const SCREEN_W = 432
export const SCREEN_H = 514
export const CARD_X = 26         // левый край списка (без общего сдвига экрана)
export const CARD_W = 380        // ширина списка
export const LIST_TOP = 38       // верх первой строки
export const LIST_BOTTOM = 474   // низ последней строки
export const ROWS = 5            // сколько строк в сетке списка (сетка из «Задач 2»: 5 равных частей)
export const FIRST_ROW = 2       // 2.23: на экране занятия задачи занимают нижние три строки сетки (номера 2, 3, 4); две верхние заняты таймером
export const SHOWN = ROWS - FIRST_ROW   // сколько задач показывается (3)
export const GAP = 4             // просвет между строками
export const TEXT_SIZE = 34      // размер шрифта (шрифт — системный шрифт часов); было 28, +20%
export const LINE_PITCH = 41     // высота одной строки текста (было 34, +20%); две строки = 82 px помещаются в строку задачи высотой 83/84
export const MAX_LINES = 2
export const EMO_SIZE = 38
export const INL_SIZE = 36       // эмодзи внутри текста (картинки i0…i15): под текст размера 34 (было 30 под 28)
export const EMO_PAD = 0         // от левого края списка до эмодзи (отступа нет)
export const TEXT_PAD = 8        // от эмодзи до текста
export const TEXT_PAD_R = 2      // от правого края списка (он же край экрана) до текста: минимальный отступ справа, 2 px
export const DIV_H = 2           // толщина белой линии между строками

// цвета: фон, текст, разделитель
export const BG = 0x000000
export const TEXT_COLOR = 0xf0f0f0
export const DIV_COLOR = 0xffffff

/** Сколько места у списка по высоте. */
export const LIST_H = LIST_BOTTOM - LIST_TOP

/** Верхний край строки i (0…ROWS); rowTop(ROWS) = LIST_BOTTOM. Равные части, границы округляются до целых. */
export function rowTop(i) { return Math.round(LIST_TOP + (i * LIST_H) / ROWS) }

/** Строка задачи i (0…4): верх и высота; высота = часть списка минус просвет. */
export function rowRect(i) {
  const y = rowTop(i)
  return { x: CARD_X, y: y, w: CARD_W, h: rowTop(i + 1) - GAP - y }
}

/** Эмодзи — у левого края, по центру строки по вертикали. */
export function emojiRect(i) {
  const r = rowRect(i)
  return { x: CARD_X + EMO_PAD, y: r.y + Math.round((r.h - EMO_SIZE) / 2), w: EMO_SIZE, h: EMO_SIZE }
}

export function textX() { return CARD_X + EMO_PAD + EMO_SIZE + TEXT_PAD }

/** Ширина виджета текста: от эмодзи до правого края списка (цветных полосок больше нет). */
export function textWidth() { return CARD_X + CARD_W - textX() }

/** Ширина, в которую должен поместиться текст при переносе: до правого края минус минимальный отступ TEXT_PAD_R (2 px). */
export function fitWidth() { return textWidth() - TEXT_PAD_R }

/** Строка текста k (0 или 1) задачи из `lines` строк (1 или 2): весь блок текста стоит по центру строки задачи по вертикали. */
export function lineRect(i, k, lines) {
  const r = rowRect(i)
  const top = r.y + Math.round((r.h - LINE_PITCH * lines) / 2)
  return { x: textX(), y: top + k * LINE_PITCH, w: textWidth(), h: LINE_PITCH }
}

/** Белая линия под строкой i (между строкой i и i + 1), по центру просвета, на всю ширину списка. */
export function dividerRect(i) {
  const r = rowRect(i)
  return { x: CARD_X, y: r.y + r.h + Math.round((GAP - DIV_H) / 2), w: CARD_W, h: DIV_H }
}

/** Линия над самой верхней строкой: так же, как между строками (2 px, между ней и строкой 1 px чёрного), на всю ширину списка. Нижняя линия — dividerRect(ROWS - 1): под последней строкой с тем же зазором. */
export function topDividerRect() {
  return { x: CARD_X, y: LIST_TOP - 1 - DIV_H, w: CARD_W, h: DIV_H }
}

/** Кнопка строки (на всю строку): долгое нажатие — задача выполнена. */
export function mainBtnRect(i) {
  const r = rowRect(i)
  return { x: r.x, y: r.y, w: CARD_W, h: r.h }
}

/** 2.23: низ розовой части (таймер): верх белой линии над первой строкой задач (то есть над строкой FIRST_ROW). Розовый занимает экран от самого верха до сюда. */
export function pinkBottom() { return dividerRect(FIRST_ROW - 1).y }
