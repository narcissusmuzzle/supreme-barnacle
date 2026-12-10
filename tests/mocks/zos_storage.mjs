globalThis.__LS = globalThis.__LS || {}
// globalThis.__LS_MODE: 'throw' — запись бросает ошибку (память полна)
export class LocalStorage {
  getItem(k, d) { return k in globalThis.__LS ? globalThis.__LS[k] : d }
  setItem(k, v) {
    const m = globalThis.__LS_MODE
    if (m === 'throw') throw new Error('storage full')
    globalThis.__LS[k] = v
  }
}

// общее хранилище (2.18): то, что «Таймер» отдаёт «Задачам 2»
globalThis.__SHARE = globalThis.__SHARE || { typed: {}, file: {}, mode: '' }   // mode: 'throw' — запись бросает ошибку
export class ShareTypedStorage {
  constructor(scope) { this.scope = scope }
  putInt(k, v) { if (globalThis.__SHARE.mode === 'throw') throw new Error('no share'); (globalThis.__SHARE.typed[this.scope] = globalThis.__SHARE.typed[this.scope] || {})[k] = v; return 0 }
  putInt64(k, v) { return this.putInt(k, v) }
}
export class ShareLocalStorage {
  constructor(file) { this.file = file }
  setItem(k, v) { if (globalThis.__SHARE.mode === 'throw') throw new Error('no share'); (globalThis.__SHARE.file[this.file] = globalThis.__SHARE.file[this.file] || {})[k] = v }
}
