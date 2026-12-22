import { store } from './app';

/** The reports opened on this device, newest first. */
export const savedCodes = (): string[] => {
  try { const v = JSON.parse(store.get('codes') ?? '[]'); return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []; } catch { return []; }
};
export const rememberCode = (code: string) => store.set('codes', JSON.stringify([code, ...savedCodes().filter(c => c !== code)].slice(0, 8)));
export const forgetCode = (code: string) => store.set('codes', JSON.stringify(savedCodes().filter(c => c !== code)));
