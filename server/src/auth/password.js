import bcrypt from 'bcryptjs';
export const hashPassword = p => bcrypt.hash(p, Number(process.env.BCRYPT_ROUNDS) || 12);
export const checkPassword = (p, hash) => bcrypt.compare(String(p), hash);
