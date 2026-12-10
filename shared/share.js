/**
 * Публикация текущей вкладки для приложения «Задачи 2» через ОБЩЕЕ хранилище Zepp OS (API_LEVEL 3.0+): «Таймер» пишет, «Задачи 2» читают по appId «Таймера» (1061363).
 * Пишется двумя способами сразу (читатель берёт тот, где время записи новее; так же сделана связь U613 Stat с циферблатом):
 *   1) ShareTypedStorage, группа «u613tab»: целое tab (0…5 — какая вкладка нужна при текущем занятии, см. core.tabOf) и at (время записи, мс);
 *   2) ShareLocalStorage, файл «u613tab.json»: { tab, at }.
 * Любая ошибка глотается: «Таймер» работает как раньше, даже если общее хранилище недоступно.
 */
import { ShareTypedStorage, ShareLocalStorage } from '@zos/storage'

export const SCOPE = 'u613tab'
export const FILE = 'u613tab.json'

/** Записать вкладку. Возвращает '' — всё записано, иначе короткая причина. */
export function publish(tab, at) {
  let errs = ''
  try {
    const st = new ShareTypedStorage(SCOPE)
    st.putInt('tab', tab)
    st.putInt64('at', at)   // последним: читатель считает данные готовыми, когда видит новый at
  } catch (e) { errs += 'typed: ' + String(e).slice(0, 40) + ' ' }
  try {
    const sf = new ShareLocalStorage(FILE)
    sf.setItem('tab', tab)
    sf.setItem('at', at)
  } catch (e) { errs += 'file: ' + String(e).slice(0, 40) }
  return errs
}
