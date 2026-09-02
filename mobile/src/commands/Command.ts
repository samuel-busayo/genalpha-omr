// ============================================================
// Command — Command pattern primitive abstraction
// ============================================================

export interface Command<T = void, A = any> { // eslint-disable-line @typescript-eslint/no-explicit-any
  execute(args?: A): Promise<T>;
}
