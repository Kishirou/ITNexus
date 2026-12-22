import mysql from 'mysql2/promise';

export function createPool(db) {
  return mysql.createPool({
    ...db, connectionLimit: 10, timezone: 'Z', dateStrings: false,
    multipleStatements: false, charset: 'utf8mb4',
  });
}

export async function tx(pool, fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}
