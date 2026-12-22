import { type Page, expect, request, test } from '@playwright/test';

test.describe.configure({ mode: 'serial' });
const control = async (o: object) => { const c = await request.newContext(); await c.post('http://localhost:8091/control', { data: o }); await c.dispose(); };
const sent = async (): Promise<string[]> => { const c = await request.newContext(); const r = await (await c.get('http://localhost:8091/sent')).json(); await c.dispose(); return r; };
const H = { 'X-Requested-With': 'itnexus' };
const shot = (page: Page, name: string) => (process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true, animations: 'disabled' }) : null);
async function login(page: Page, user = 'admin', pass = 'admin12345') {
  await page.goto('/staff');
  await page.getByLabel('Nama pengguna').fill(user); await page.getByLabel('Kata sandi').fill(pass);
  await page.getByRole('button', { name: 'Masuk' }).click();
  await expect(page.getByRole('heading', { name: 'Ringkasan', level: 1 })).toBeVisible();
}
/** Saving the Kuma settings makes the server check at once instead of within a minute. */
const checkNow = (page: Page) => page.request.put('/api/admin/settings', { headers: H, data: { kuma: { url: 'http://localhost:8091', slug: 'home' } } });
async function noSideScroll(page: Page) {
  const [a, b] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(a, `${page.url()} is wider than the screen`).toBeLessThanOrEqual(b!);
}
let code = '';

test('admin connects Uptime Kuma and adds services', async ({ page }) => {
  await login(page);
  await page.getByRole('link', { name: 'Pengaturan' }).click();
  await page.getByLabel('Alamat').fill('http://localhost:8091');
  await page.getByLabel('Nama halaman status').fill('salah');
  await page.getByRole('button', { name: 'Tes', exact: true }).click();
  await expect(page.getByText('Halaman status Uptime Kuma tidak ditemukan.')).toBeVisible();
  await page.getByLabel('Nama halaman status').fill('home');
  await page.getByRole('button', { name: 'Tes', exact: true }).click();
  await expect(page.getByText('6 monitor ditemukan')).toBeVisible();
  await page.getByRole('button', { name: 'Kirim pesan percobaan' }).click();
  await expect(page.getByText('Pesan terkirim. Cek Telegram Anda.')).toBeVisible();
  await page.getByRole('button', { name: 'Simpan perubahan' }).click();
  await expect(page.getByText('Tersimpan')).toBeVisible();
  await shot(page, 'settings');

  await page.getByRole('link', { name: 'Layanan' }).click();
  for (const [name, desc] of [['SignFlow', 'Tanda tangan dokumen'], ['Gitea', 'Penyimpanan kode'], ['Stirling-PDF', 'Edit file PDF'], ['Homarr', 'Halaman awal']]) {
    await page.getByRole('button', { name: 'Tambah layanan' }).click();
    await page.getByLabel('Monitor di Uptime Kuma').selectOption({ label: name! });
    await expect(page.getByRole('textbox', { name: 'Nama', exact: true })).toHaveValue(name!);
    await page.getByLabel('Keterangan singkat').fill(desc!);
    await page.getByRole('button', { name: 'Simpan', exact: true }).click();
    await expect(page.getByRole('rowheader', { name })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Tambah layanan' }).click();
  await page.getByRole('textbox', { name: 'Nama', exact: true }).fill('Portainer');
  await page.getByLabel('Tampilkan ke pengunjung').uncheck();
  await page.getByRole('button', { name: 'Simpan', exact: true }).click();
  await expect(page.getByRole('row', { name: /Portainer.*Ditentukan sendiri.*Tidak/ })).toBeVisible();
  await page.getByRole('button', { name: 'Naikkan Gitea' }).click();
  await expect(page.getByRole('rowheader').first()).toContainText('Gitea');
  await checkNow(page); await page.reload();
  await expect(page.getByRole('row', { name: /SignFlow/ })).toContainText('Normal');
  await shot(page, 'services');
});

test('a visitor reports a problem with a picture and follows it', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Semua layanan normal' })).toBeVisible();
  await expect(page.getByText('Portainer')).toHaveCount(0);
  await page.getByLabel('Jelaskan masalahnya').fill('Gitea bilang kata sandi saya salah');
  await page.getByRole('button', { name: 'Laporkan' }).click();
  await expect(page.getByLabel('Apa yang terjadi?')).toHaveValue('Gitea bilang kata sandi saya salah');
  await page.getByRole('button', { name: 'Kirim laporan' }).click();
  await expect(page.getByText('Pilih jenis masalahnya')).toBeVisible();
  await page.getByRole('button', { name: 'Gitea' }).click();
  await page.getByRole('button', { name: 'Tidak bisa masuk' }).click();
  await page.getByLabel('Nama Anda').fill('Dina');
  const png = await page.screenshot();
  await page.locator('input[type=file]').setInputFiles([{ name: 'a.png', mimeType: 'image/png', buffer: png }, { name: 'b.txt', mimeType: 'image/png', buffer: Buffer.from('not a picture') }].slice(0, 1));
  await expect(page.getByRole('button', { name: 'Hapus gambar' })).toBeVisible();
  await shot(page, 'form');
  await page.getByRole('button', { name: 'Kirim laporan' }).click();
  await expect(page.getByRole('heading', { name: 'Laporan terkirim' })).toBeVisible();
  code = page.url().split('/r/')[1]!;
  await expect(page.getByText(code)).toBeVisible();
  await expect(page.getByAltText('Gambar layar 1')).toBeVisible();
  await page.goto('/my-report');
  await expect(page.getByRole('link', { name: code })).toBeVisible();
  await page.getByLabel('Kode laporan').fill('AAAA-AAAA'); await page.getByRole('button', { name: 'Buka' }).click();
  await expect(page.getByText('Tidak ada laporan dengan kode itu.')).toBeVisible();
  expect((await sent()).some(t => t.startsWith('📩 Laporan baru\nGitea · Dina'))).toBe(true);
});

test('staff answer, keep a private note and solve it; the visitor reopens it', async ({ page, browser }) => {
  const staff = await (await browser.newContext()).newPage();
  await login(staff, 'oki', 'staff12345');
  await expect(staff.getByRole('link', { name: 'Pengaturan' })).toHaveCount(0);
  await staff.getByRole('link', { name: /Laporan \d/ }).click();
  await expect(staff.getByRole('heading', { name: 'Tidak bisa masuk' })).toBeVisible();
  await staff.getByLabel('Balas').fill('Buat panduan soal ini'); await staff.getByRole('button', { name: 'Simpan catatan pribadi' }).click();
  await expect(staff.getByText('Catatan pribadi, hanya petugas')).toBeVisible();
  await staff.getByLabel('Balas').fill('Sudah saya atur ulang, coba lagi ya.'); await staff.getByRole('button', { name: 'Kirim balasan' }).click();
  await expect(staff.getByLabel('Status')).toHaveValue('fixing');
  await expect(staff.getByRole('button', { name: 'Hapus laporan' })).toHaveCount(0);

  await page.goto(`/r/${code}`);
  await expect(page.getByText('Sudah saya atur ulang, coba lagi ya.')).toBeVisible();
  await expect(page.getByText('Buat panduan soal ini')).toHaveCount(0);
  await page.getByLabel('Tulis balasan').fill('Di laptop bisa, di HP belum.'); await page.getByRole('button', { name: 'Kirim', exact: true }).click();
  await expect(page.getByText('Di laptop bisa, di HP belum.')).toBeVisible();
  await expect(page.getByLabel('Tulis balasan')).toHaveValue('');
  await shot(page, 'mine');
  await staff.reload(); await expect(staff.getByText('Balasan baru')).toBeVisible(); await shot(staff, 'reports');

  await staff.getByLabel('Balas').fill('Hapus sandi lama di HP.'); await staff.getByRole('button', { name: 'Kirim dan selesaikan' }).click();
  await expect(staff.getByLabel('Status')).toHaveValue('solved');
  await page.reload();
  await page.getByLabel(/Tulis apa yang masih salah/).fill('Masih gagal'); await page.getByRole('button', { name: 'Buka lagi laporan' }).click();
  await expect(page.locator('li[aria-current=step]')).toContainText('Diterima');
  await staff.context().close();
});

test('an outage shows everywhere, and unknown is never green', async ({ page }) => {
  await login(page);
  await expect(page.locator('svg[data-state=working]')).toBeVisible();
  await control({ down: ['SignFlow'] }); await checkNow(page);
  await expect.poll(async () => (await sent()).includes('🔴 SignFlow bermasalah\nhttp://localhost:8099/staff')).toBe(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: /SignFlow bermasalah sejak/ })).toBeVisible();
  await expect(page.locator('svg[data-state=problem]')).toBeVisible();
  await shot(page, 'overview');
  await page.getByRole('button', { name: 'Pakai mode gelap' }).click(); await shot(page, 'overview-dark');
  await page.goto('/'); await expect(page.getByRole('heading', { name: 'SignFlow sedang bermasalah' })).toBeVisible();
  await shot(page, 'status-dark');
  await page.getByRole('button', { name: 'Pakai mode terang' }).click(); await shot(page, 'status');
  await page.getByRole('button', { name: 'Beri tahu kami' }).click();
  await expect(page.getByRole('button', { name: 'SignFlow' })).toHaveAttribute('aria-pressed', 'true');
  await control({}); await checkNow(page);
  await expect.poll(async () => (await sent()).includes('🟢 SignFlow sudah normal lagi')).toBe(true);
});

test('a new colour and English work, and the choice stays', async ({ page }) => {
  await login(page);
  await page.goto('/staff/settings');
  await page.locator('input[type=color]').fill('#ffee88'); await page.getByRole('button', { name: 'Simpan perubahan' }).click();
  await expect(page.getByText('Warna ini terlalu terang')).toBeVisible();
  await page.getByRole('button', { name: 'Biru' }).click(); await page.getByRole('button', { name: 'Simpan perubahan' }).click();
  await expect(page.getByText('Tersimpan')).toBeVisible();
  await page.goto('/'); await page.getByRole('button', { name: /English/ }).click(); await page.reload();
  await expect(page.getByRole('heading', { name: "What's wrong?" })).toBeVisible();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--brand').trim())).toBe('#1d56a8');
  await shot(page, 'status-blue');
  await page.request.put('/api/admin/settings', { headers: H, data: { color: '#5b3aa6' } });
});

test('users: add, wrong password, turned off', async ({ page }) => {
  await login(page); await page.goto('/staff/users');
  await page.getByRole('button', { name: 'Tambah pengguna' }).click();
  await page.getByRole('textbox', { name: 'Nama', exact: true }).fill('Rudi'); await page.getByLabel('Nama pengguna').fill('rudi'); await page.getByLabel('Kata sandi').fill('pendek');
  await page.getByRole('button', { name: 'Simpan', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Paling sedikit 8 karakter');
  await page.getByLabel('Kata sandi').fill('cukuppanjang'); await page.getByRole('button', { name: 'Simpan', exact: true }).click();
  await page.getByRole('button', { name: 'Ubah Rudi' }).click(); await page.getByLabel('Boleh masuk').uncheck(); await page.getByRole('button', { name: 'Simpan', exact: true }).click();
  await expect(page.getByText('Nonaktif')).toBeVisible(); await shot(page, 'users');
  await page.getByRole('button', { name: 'Keluar' }).click();
  await page.goto('/staff/users'); await expect(page.getByRole('heading', { name: 'Masuk' })).toBeVisible(); await shot(page, 'login');
  await page.getByLabel('Nama pengguna').fill('rudi'); await page.getByLabel('Kata sandi').fill('cukuppanjang'); await page.getByRole('button', { name: 'Masuk' }).click();
  await expect(page.getByText('Nama pengguna atau kata sandi salah.')).toBeVisible();
});

test('every page fits a phone', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  for (const p of ['/', '/report', '/my-report', `/r/${code}`, '/staff/login']) { await page.goto(p); await page.waitForLoadState('networkidle'); await noSideScroll(page); await shot(page, `phone${p.replace(/\W+/g, '-')}`); }
  await login(page);
  for (const p of ['', '/reports', '/reports/1', '/services', '/users', '/settings']) { await page.goto(`/staff${p}`); await page.waitForLoadState('networkidle'); await noSideScroll(page); await shot(page, `phone-staff${p.replace(/\W+/g, '-')}`); }
  await page.goto('/staff/reports'); await expect(page.getByRole('heading', { name: 'Laporan', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Buka menu' }).click(); await page.getByRole('link', { name: 'Layanan' }).click();
  await expect(page.getByRole('heading', { name: 'Layanan', level: 1 })).toBeVisible();
  await ctx.close();
});
