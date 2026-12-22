import ExcelJS from 'exceljs';

// Text starting with = + - @ would run as a formula in Excel; prefix it with an apostrophe.
export const safeCell = v => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);
const fmt = (iso, tz) => {
  if (!iso) return '';
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
};
const STATUS = { received: 'Diterima', fixing: 'Sedang diperbaiki', solved: 'Selesai' };

export async function exportReports(items, tz) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Laporan');
  ws.columns = [['Dikirim', 18], ['Layanan', 20], ['Jenis masalah', 22], ['Masalah', 60], ['Nama', 20], ['Status', 18], ['Selesai', 18], ['Kode', 12]].map(([header, width]) => ({ header, width }));
  ws.getRow(1).font = { bold: true };
  for (const r of items) ws.addRow([fmt(r.createdAt, tz), r.service || 'Belum tahu', r.category.id, r.title, r.name, STATUS[r.status], fmt(r.solvedAt, tz), r.code].map(safeCell));
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  return Buffer.from(await wb.xlsx.writeBuffer());
}
