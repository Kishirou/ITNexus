import { type Browser, type Page, expect, request, test } from '@playwright/test';

test.describe.configure({ mode: 'serial' });
const H = { 'X-Requested-With': 'itnexus' };
const control = async (o: object) => { const c = await request.newContext(); await c.post('http://localhost:8091/control', { data: o }); await c.dispose(); };
const shot = (page: Page, name: string) => (process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/p2-${name}.png`, fullPage: true, animations: 'disabled' }) : null);
const checkNow = (page: Page) => page.request.put('/api/admin/settings', { headers: H, data: { kuma: { url: 'http://localhost:8091', slug: 'home' } } });
async function signedIn(browser: Browser, user = 'admin', pass = 'admin12345') {
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  await page.request.post('/api/auth/login', { headers: H, data: { username: user, password: pass } });
  return page;
}
const byName = async (page: Page, name: string) => (await (await page.request.get('/api/staff/services')).json()).items.find((s: { name: string }) => s.name === name)?.id as number;
let admin: Page; let code = ''; let incident = '';

test.beforeAll(async ({ browser }) => {
  admin = await signedIn(browser);
  await control({}); await checkNow(admin);
  for (const [name, monitorId] of [['SignFlow', 1], ['Gitea', 2]] as const) if (!(await byName(admin, name))) await admin.request.post('/api/admin/services', { headers: H, data: { name, monitorId } });
});

test('an outage becomes an incident with one button, and reports are solved with it', async ({ page }) => {
  const id = await byName(admin, 'SignFlow');
  const r = await page.request.post('/api/public/reports', { headers: H, data: { serviceId: id, category: 'Tidak bisa dibuka', text: 'SignFlow kosong terus', name: 'Rafi' } });
  code = (await r.json()).code;
  await control({ down: ['SignFlow'] }); await checkNow(admin);
  await admin.goto('/staff'); await expect(admin.getByRole('heading', { name: /SignFlow bermasalah sejak/ })).toBeVisible();
  await admin.getByRole('link', { name: 'Mulai insiden' }).click();
  await expect(admin.getByLabel('Judul')).toHaveValue('SignFlow bermasalah');
  await admin.getByLabel('Kabar pertama').fill('Kami sedang mengeceknya.');
  await shot(admin, 'new-incident');
  await admin.getByRole('button', { name: 'Mulai insiden' }).click();
  await expect(admin).toHaveURL(/\/staff\/incidents\/\d+$/); incident = admin.url().split('/').pop()!;
  await admin.getByRole('checkbox', { name: /SignFlow kosong terus/ }).check();
  await admin.getByLabel('Tulis kabar').fill('Databasenya mati. Sedang dinyalakan lagi.');
  await admin.getByRole('button', { name: 'Kirim kabar' }).click();
  await expect(admin.locator('main').getByText('Databasenya mati. Sedang dinyalakan lagi.')).toBeVisible();
  await expect(admin.getByLabel('Tulis kabar')).toHaveValue('');
  await admin.reload(); await expect(admin.getByRole('checkbox', { name: /SignFlow kosong terus/ })).toBeChecked();
  await shot(admin, 'incident-staff');

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'SignFlow bermasalah' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'SignFlow sedang bermasalah' })).toHaveCount(0); // not twice
  await shot(page, 'status');
  await page.getByRole('button', { name: /Saya juga mengalaminya/ }).click();
  await expect(page.getByRole('button', { name: /Sudah dicatat \(1\)/ })).toBeVisible();
  await page.reload(); await expect(page.getByRole('button', { name: /Sudah dicatat \(1\)/ })).toBeVisible();
  await page.getByRole('link', { name: 'Semua kabar' }).click();
  await expect(page.getByText('Kami sedang mengeceknya.')).toBeVisible(); await expect(page.locator('main')).not.toContainText('Fatih'); await shot(page, 'incident');
  await page.goto(`/r/${code}`); await expect(page.getByText('Databasenya mati. Sedang dinyalakan lagi.')).toBeVisible(); await shot(page, 'my-report');

  await admin.getByLabel('Tulis kabar').fill('Sudah normal lagi.');
  await admin.getByRole('button', { name: 'Kirim dan tutup insiden' }).click();
  await expect(admin.getByRole('dialog')).toContainText('1 laporan');
  await admin.getByRole('dialog').getByRole('button', { name: 'Kirim dan tutup insiden' }).click();
  await expect(admin.getByRole('dialog')).toHaveCount(0);
  await page.reload(); await expect(page.locator('li[aria-current=step]')).toContainText('Selesai');
  await page.goto(`/incidents/${incident}`); await expect(page.getByText('Masalah ini sudah selesai')).toBeVisible();
  await control({}); await checkNow(admin);
});

test('text being typed survives when somebody else closes the incident', async ({ browser }) => {
  const id = await byName(admin, 'Gitea');
  const made = await (await admin.request.post('/api/staff/incidents', { headers: H, data: { title: 'Gitea lambat', serviceIds: [id], status: 'looking', text: 'Dicek', isPublic: false, reportIds: [] } })).json();
  const oki = await signedIn(browser, 'oki', 'staff12345');
  await oki.goto(`/staff/incidents/${made.incident.id}`); await oki.getByLabel('Tulis kabar').fill('Kabar yang belum terkirim');
  await expect(oki.getByRole('button', { name: 'Hapus insiden' })).toHaveCount(0);
  await admin.request.post(`/api/staff/incidents/${made.incident.id}/updates`, { headers: H, data: { text: 'Selesai', status: 'solved' } });
  await oki.getByRole('button', { name: 'Kirim kabar' }).click();
  await expect(oki.getByText('Kabar yang belum terkirim')).toBeVisible();
  const anon = await (await browser.newContext()).newPage(); // it was not public
  expect((await anon.request.get(`/api/public/incidents/${made.incident.id}`)).status()).toBe(404);
  await oki.context().close(); await anon.context().close();
});

test('maintenance past midnight, running now, and ending it', async ({ page }) => {
  await admin.goto('/staff/incidents'); await admin.getByRole('link', { name: 'Rencanakan perawatan' }).click();
  await admin.getByLabel('Apa yang Anda kerjakan?').fill('Pembaruan Gitea');
  await admin.getByRole('button', { name: 'Gitea', exact: true }).click();
  const day = new Date(Date.now() + 2 * 86400e3).toISOString().slice(0, 10);
  await admin.getByLabel('Hari mulai').fill(day); await admin.getByLabel('Dari jam').fill('23:00'); await admin.getByLabel('Sampai jam').fill('01:00');
  await admin.getByLabel(/Apa yang akan dirasakan pengguna/).fill('Kode belum bisa dikirim.');
  await shot(admin, 'maintenance');
  await admin.getByRole('button', { name: 'Umumkan' }).click();
  await expect(admin).toHaveURL(/\/staff\/(incidents|maintenance)/);
  const m = (await (await admin.request.get('/api/staff/incidents')).json()).maintenance[0];
  expect((Date.parse(m.endsAt) - Date.parse(m.startsAt)) / 3600e3).toBe(2);
  await page.goto('/'); await expect(page.getByRole('heading', { name: 'Pembaruan Gitea' })).toBeVisible();
  await expect(page.locator('li', { hasText: 'Gitea' }).first()).toContainText('Normal');

  // Start it now
  await admin.request.put(`/api/staff/maintenance/${m.id}`, { headers: H, data: { title: m.title, body: m.body, serviceIds: m.serviceIds, isPublic: true, startsAt: new Date(Date.now() - 60e3).toISOString(), endsAt: new Date(Date.now() + 3600e3).toISOString() } });
  await page.reload(); await expect(page.locator('li', { hasText: 'Gitea' }).first()).toContainText('Perawatan'); await shot(page, 'status-maintenance');
  await admin.goto(`/staff/maintenance/${m.id}`); await admin.getByRole('button', { name: 'Akhiri sekarang' }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Akhiri sekarang' }).click();
  await expect.poll(async () => { await page.reload(); return page.locator('li', { hasText: 'Gitea' }).first().textContent(); }).toContain('Normal');
});

test('maintenance of several days, and typed text is still there after leaving the page', async () => {
  const day = (n: number) => { const d = new Date(Date.now() + n * 86400e3); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  await admin.goto('/staff/maintenance/new');
  await admin.getByLabel('Apa yang Anda kerjakan?').fill('Pindah server');
  await admin.getByRole('button', { name: 'Gitea', exact: true }).click();
  await admin.getByLabel('Hari mulai').fill(day(5)); await admin.getByLabel('Dari jam').fill('08:00'); await admin.getByLabel(/Hari selesai/).fill(day(4)); await admin.getByLabel('Sampai jam').fill('17:00');
  await admin.getByRole('button', { name: 'Umumkan' }).click(); await expect(admin.getByText(/Waktu selesai harus setelah/)).toBeVisible();
  await admin.getByLabel(/Hari selesai/).fill(day(7));
  await admin.getByRole('link', { name: 'Kembali ke insiden' }).click(); await admin.getByRole('link', { name: 'Rencanakan perawatan' }).first().click();
  await expect(admin.getByLabel('Apa yang Anda kerjakan?')).toHaveValue('Pindah server'); await shot(admin, 'maintenance-days');
  await admin.getByRole('button', { name: 'Umumkan' }).click(); await expect(admin).toHaveURL(/\/staff\/incidents/);
  const m = (await (await admin.request.get('/api/staff/incidents')).json()).maintenance.find((x: { title: string }) => x.title === 'Pindah server');
  expect((Date.parse(m.endsAt) - Date.parse(m.startsAt)) / 3600e3).toBe(57);
  // Opened again: the last day is filled in. Someone else changes it meanwhile.
  await admin.goto(`/staff/maintenance/${m.id}`); await expect(admin.getByLabel(/Hari selesai/)).toHaveValue(day(7));
  await admin.request.put(`/api/staff/maintenance/${m.id}`, { headers: H, data: { title: 'Punya Oki', body: null, serviceIds: m.serviceIds, isPublic: true, startsAt: m.startsAt, endsAt: m.endsAt } });
  await admin.getByLabel('Apa yang Anda kerjakan?').fill('Punya saya'); await admin.getByRole('button', { name: 'Simpan perawatan' }).click();
  await expect(admin.getByText(/Orang lain mengubah perawatan ini/)).toBeVisible();
  await admin.getByRole('button', { name: 'Simpan perawatan' }).click(); await expect(admin).toHaveURL(/\/staff\/incidents/);
  await admin.request.delete(`/api/staff/maintenance/${m.id}`, { headers: H });
});

test('two people tick reports of one incident, and an update half written stays', async ({ browser, page }) => {
  const id = await byName(admin, 'Gitea');
  for (const text of ['Laporan satu', 'Laporan dua']) await page.request.post('/api/public/reports', { headers: H, data: { serviceId: id, category: 'Tidak bisa dibuka', text, name: 'Rafi' } });
  const made = await (await admin.request.post('/api/staff/incidents', { headers: H, data: { title: 'Gitea mati', serviceIds: [id], status: 'looking', text: 'Dicek', isPublic: false, reportIds: [] } })).json();
  const url = `/staff/incidents/${made.incident.id}`, oki = await signedIn(browser, 'oki', 'staff12345');
  await admin.goto(url); await oki.goto(url);
  await expect(oki.getByRole('checkbox', { name: /Laporan dua/ })).toBeVisible();
  await admin.getByRole('checkbox', { name: /Laporan satu/ }).check(); await expect(admin.getByText('Insiden ini tersembunyi, tetapi')).toBeVisible();
  await oki.getByRole('checkbox', { name: /Laporan dua/ }).check();
  await expect.poll(async () => (await (await admin.request.get(`/api/staff/incidents/${made.incident.id}`)).json()).incident.reports).toBe(2);
  await admin.getByLabel('Tulis kabar').fill('Belum selesai ditulis'); await shot(admin, 'incident-hidden');
  await admin.getByRole('link', { name: 'Ringkasan' }).first().click(); await expect(admin).toHaveURL(/\/staff$/); await admin.goBack();
  await expect(admin.getByLabel('Tulis kabar')).toHaveValue('Belum selesai ditulis');
  // Deleted meanwhile: the text can still be copied, or thrown away.
  await admin.request.delete(`/api/staff/incidents/${made.incident.id}`, { headers: H });
  await admin.getByRole('button', { name: 'Kirim kabar' }).click();
  await expect(admin.getByText('Belum selesai ditulis')).toBeVisible(); await admin.getByRole('button', { name: 'Buang teks ini' }).click(); await expect(admin.getByText('Belum selesai ditulis')).toHaveCount(0);
  await oki.context().close();
});

test('guides that somebody else changed or deleted keep what was typed', async () => {
  const guide = (id: string) => ({ title: { id, en: '' }, serviceId: null, category: null, isPublic: false, steps: [{ text: { id: 'Satu', en: '' }, pictureId: null }] });
  const add = async (t: string) => (await (await admin.request.post('/api/staff/guides', { headers: H, data: guide(t) })).json()).guide.id as number;
  const a = await add('Panduan A'), title = admin.getByLabel('Judul', { exact: true }), save = admin.getByRole('button', { name: 'Simpan panduan' });
  await admin.goto(`/staff/guides/${a}`); await title.fill('Punya saya');
  await admin.request.put(`/api/staff/guides/${a}`, { headers: H, data: guide('Punya Oki') });
  await save.click(); await expect(admin.getByText(/Orang lain mengubah panduan ini/)).toBeVisible(); await expect(title).toHaveValue('Punya saya');
  await admin.getByRole('button', { name: 'Buang perubahan' }).click(); await admin.getByRole('dialog').getByRole('button', { name: 'Buang perubahan' }).click(); await expect(title).toHaveValue('Punya Oki');
  await title.fill('Teks yang harus selamat'); await admin.request.delete(`/api/staff/guides/${a}`, { headers: H });
  // A new guide is being written too: neither may replace the other.
  await admin.getByRole('link', { name: 'Panduan baru' }).first().click(); await expect(title).toHaveValue(''); await title.fill('Panduan lain');
  await admin.getByRole('link', { name: 'Ringkasan' }).first().click(); await admin.getByRole('link', { name: 'Panduan', exact: true }).first().click();
  await admin.getByRole('link', { name: /Teks yang harus selamat/ }).click();
  await expect(admin.getByText(/sudah dihapus orang lain/)).toBeVisible(); await shot(admin, 'guide-orphan');
  await save.click(); await expect.poll(() => admin.url()).not.toContain(`/guides/${a}`); await expect(title).toHaveValue('Teks yang harus selamat');
  await admin.request.delete(`/api/staff/guides/${admin.url().split('/').pop()}`, { headers: H });
  await admin.getByRole('link', { name: /Panduan baru/ }).last().click(); await expect(title).toHaveValue('Panduan lain');
  await admin.getByRole('button', { name: 'Buang perubahan' }).click(); await admin.getByRole('dialog').getByRole('button', { name: 'Buang perubahan' }).click();
});

test('a guide: draft with a picture, published, suggested, and it helps', async ({ page }) => {
  await admin.goto('/staff/guides'); await admin.getByRole('link', { name: 'Panduan baru' }).click();
  await admin.getByLabel('Judul', { exact: true }).fill('Hapus sandi lama di browser');
  await admin.getByLabel('Layanan', { exact: true }).selectOption({ label: 'Gitea' }); await admin.getByLabel('Sarankan untuk').selectOption({ label: 'Tidak bisa masuk' });
  await admin.getByLabel('Langkah 1', { exact: true }).fill('Buka pengaturan browser.');
  const png = await page.screenshot();
  await admin.getByLabel('Tambah gambar untuk langkah 1').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png });
  await expect(admin).toHaveURL(/\/staff\/guides\/\d+$/);
  await expect(admin.getByLabel('Langkah 1', { exact: true })).toHaveValue('Buka pengaturan browser.');
  await admin.getByRole('button', { name: 'Tambah langkah' }).click(); await admin.getByLabel('Langkah 2', { exact: true }).fill('Hapus sandi Gitea.');
  await admin.getByRole('button', { name: 'Naikkan langkah 2' }).click();
  await expect(admin.getByLabel('Langkah 1', { exact: true })).toHaveValue('Hapus sandi Gitea.');
  await admin.getByRole('button', { name: 'Turunkan langkah 1' }).click();
  const id = admin.url().split('/').pop();
  expect((await page.request.get(`/api/public/guides/${id}`)).status()).toBe(404); // still a draft
  await admin.getByRole('button', { name: 'Tampilkan isian bahasa Inggris' }).click(); await admin.getByLabel('Judul bahasa Inggris').fill('Remove the old password');
  await admin.getByLabel('Tampilkan ke pengunjung').check(); await admin.getByRole('button', { name: 'Simpan panduan' }).click();
  await expect(admin.getByRole('link', { name: 'Lihat sebagai pengunjung' })).toBeVisible(); await shot(admin, 'guide-editor');
  expect((await (await admin.request.get('/api/staff/guides')).json()).items).toHaveLength(1);

  await page.goto('/report'); await page.getByLabel('Apa yang terjadi?').fill('sandi salah'); await page.getByRole('button', { name: 'Gitea', exact: true }).click(); await page.getByRole('button', { name: 'Tidak bisa masuk' }).click();
  await expect(page.getByRole('heading', { name: 'Mungkin ini solusinya' }).first()).toBeVisible(); await shot(page, 'form');
  const [tab] = await Promise.all([page.waitForEvent('popup'), page.getByRole('link', { name: /Hapus sandi lama di browser/ }).first().click()]);
  await expect(page.getByLabel('Apa yang terjadi?')).toHaveValue('sandi salah');
  await expect(tab.getByText('Hapus sandi Gitea.')).toBeVisible(); await expect.poll(() => tab.locator('main img').first().evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await tab.getByRole('button', { name: 'Ya, sudah beres' }).click(); await expect(tab.getByText('Terima kasih, senang bisa membantu.')).toBeVisible(); await shot(tab, 'guide');
  await tab.goto('/guides'); await tab.getByRole('searchbox').fill('password'); await expect(tab.getByRole('link', { name: /Hapus sandi lama/ })).toBeVisible(); await tab.getByRole('searchbox').fill(''); await shot(tab, 'guides');
  await page.goto('/'); await expect(page.getByRole('heading', { name: 'Coba ini dulu' })).toBeVisible();
});

test('the new pages fit a phone, also in dark mode', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, colorScheme: 'dark', storageState: await admin.context().storageState() });
  const page = await ctx.newPage(); const g = (await (await page.request.get('/api/staff/guides')).json()).items[0].id;
  for (const p of ['/', '/guides', `/guides/${g}`, `/incidents/${incident}`, `/r/${code}`, '/report', '/staff/incidents', '/staff/incidents/new', `/staff/incidents/${incident}`, '/staff/maintenance/new', '/staff/guides', '/staff/guides/new', `/staff/guides/${g}`]) {
    await page.goto(p); await page.waitForLoadState('networkidle');
    const [a, b] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(a, p).toBeLessThanOrEqual(b!); await shot(page, `phone${p.replace(/\W+/g, '-').replace(/\d+/g, 'x')}`);
  }
  await ctx.close();
});
