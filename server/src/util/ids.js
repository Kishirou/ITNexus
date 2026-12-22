/** An id from the address, or 0 (never found). MySQL would read "5abc" as 5. */
export const toId = v => (/^\d{1,9}$/.test(String(v)) ? Number(v) : 0);
