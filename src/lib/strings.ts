const id = {
  nav: { status: 'Status', mine: 'Laporan saya', main: 'Menu utama', staff: 'Menu petugas', overview: 'Ringkasan', reports: 'Laporan', services: 'Layanan', users: 'Pengguna', settings: 'Pengaturan', publicPage: 'Lihat halaman publik', logout: 'Keluar', openMenu: 'Buka menu', closeMenu: 'Tutup menu' },
  common: { save: 'Simpan', saved: 'Tersimpan', cancel: 'Batal', close: 'Tutup', delete: 'Hapus', loading: 'Memuat…', retry: 'Coba lagi', optional: 'opsional', add: 'Tambah', edit: 'Ubah', notSure: 'Belum tahu', noName: 'Tanpa nama', today: 'hari ini', light: 'Pakai mode terang', dark: 'Pakai mode gelap', language: 'Bahasa' },
  state: { working: 'Normal', problem: 'Bermasalah', maintenance: 'Perawatan', unknown: 'Belum diketahui', none: 'Belum ada data' },
  report: { received: 'Diterima', fixing: 'Sedang diperbaiki', solved: 'Selesai' },
  status: {
    ask: 'Ada masalah apa?', describe: 'Jelaskan masalahnya', example: 'Contoh: SignFlow tidak bisa dibuka', send: 'Laporkan', orPick: 'Atau pilih layanan:',
    allOk: 'Semua layanan normal', some: (ok: number, all: number) => `${ok} dari ${all} layanan normal`, unknown: 'Status layanan belum diketahui', none: 'Belum ada layanan',
    noneText: 'Layanan yang ditambahkan petugas akan muncul di sini.', checked: (t: string) => `Dicek ${t}`, last30: (up: string) => `30 hari terakhir, normal ${up}`, noHistory: '30 hari terakhir, belum ada data',
    down: (s: string) => `${s} sedang bermasalah`, since: (t: string) => `Sejak ${t}`, tell: 'Beri tahu kami', maint: (s: string) => `${s} sedang dalam perawatan`, maintText: 'Layanan ini mungkin belum bisa dipakai.',
    follow: 'Sudah pernah melapor?', followText: 'Buka laporan Anda untuk melihat perkembangan dan membalas.', followLink: 'Buka laporan saya',
  },
  form: {
    title: 'Laporkan masalah', service: 'Layanan yang mana?', kind: 'Masalahnya apa?', text: 'Apa yang terjadi?', shots: 'Gambar layar', shotsHint: 'opsional, paling banyak 3', addShot: 'Tambah gambar', removeShot: 'Hapus gambar',
    name: 'Nama Anda', send: 'Kirim laporan', sending: 'Mengirim…', after: 'Setelah dikirim', afterText: 'Anda mendapat tautan pribadi untuk melihat perkembangan dan membalas. Tidak perlu akun, dan pengunjung lain tidak bisa melihatnya.',
    private: 'Jangan tulis kata sandi di sini.', needKind: 'Pilih jenis masalahnya', needService: 'Pilih layanan, atau "Belum tahu"', needText: 'Ceritakan sedikit lebih banyak', badFile: 'Pakai gambar PNG atau JPG sampai 5 MB.',
    shotFailed: 'Laporan terkirim, tetapi ada gambar yang gagal dikirim. Tambahkan lagi di bawah.',
  },
  mine: {
    title: 'Laporan saya', sent: 'Laporan terkirim', sentAt: (t: string) => `dikirim ${t}`, notYet: 'belum', keep: 'Simpan kode ini', keepText: 'Pakai kode ini untuk membuka halaman ini di perangkat lain. Siapa pun yang punya kodenya bisa membaca laporan Anda.',
    copy: 'Salin tautan pribadi', copied: 'Tautan disalin', other: 'Buka laporan lain', code: 'Kode laporan', open: 'Buka', wrongCode: 'Tidak ada laporan dengan kode itu. Periksa lagi hurufnya.', you: 'Anda', reply: 'Tulis balasan', send: 'Kirim',
    here: 'Dibuka di perangkat ini', forget: 'Lupakan', forgetAll: (c: string) => `Lupakan laporan ${c} di perangkat ini`, still: 'Masih bermasalah?', stillText: 'Tulis apa yang masih salah. Laporan ini akan dibuka lagi.', stillSend: 'Buka lagi laporan', closed: 'Laporan ini sudah lama selesai. Kalau masalahnya muncul lagi, kirim laporan baru.', new: 'Kirim laporan baru', empty: 'Punya kode laporan? Masukkan di sini.', image: 'Gambar layar',
  },
  login: { title: 'Masuk', user: 'Nama pengguna', pass: 'Kata sandi', go: 'Masuk', bad: 'Nama pengguna atau kata sandi salah.', locked: 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.', back: 'Kembali ke halaman status', staffOnly: 'Khusus petugas. Pengunjung tidak perlu masuk.' },
  overview: {
    fine: 'Semua layanan normal', fineText: 'Tidak ada yang perlu diperbaiki sekarang.', down: (n: string, t: string) => `${n} bermasalah sejak ${t}`, downMany: (n: number) => `${n} layanan bermasalah`, unknown: 'Uptime Kuma tidak menjawab', unknownText: 'Status layanan belum bisa dipastikan.', openUnknown: 'Lihat layanan',
    reported: (n: number) => (n ? `${n} laporan terbuka tentang ini.` : 'Belum ada yang melapor.'), see: 'Lihat laporan', waiting: 'Laporan terbuka', noReports: 'Tidak ada laporan terbuka.', all: (n: number) => `Lihat semua (${n})`, today: 'Hari ini', nothing: 'Belum ada kejadian hari ini.',
    start: 'Mulai dengan menambahkan layanan', startText: 'Sambungkan Uptime Kuma di Pengaturan, lalu tambahkan layanan Anda.', startGo: 'Ke Layanan',
    ev: { problem: (s: string) => `${s} bermasalah`, maintenance: (s: string) => `${s} dalam perawatan`, working: (s: string) => `${s} normal lagi`, report: (s: string) => `Laporan baru: ${s}`, solved: (s: string) => `Selesai: ${s}` },
  },
  reports: {
    open: 'Terbuka', solved: 'Selesai', all: 'Semua', search: 'Cari nama, kode, atau kata', export: 'Unduh Excel', none: 'Tidak ada laporan.', pick: 'Pilih laporan di sebelah kiri.', new: 'Baru', newReply: 'Balasan baru', from: (n: string) => `dari ${n}`,
    back: 'Semua laporan', status: 'Status', replyTo: 'Balas', send: 'Kirim balasan', solve: 'Kirim dan selesaikan', note: 'Simpan catatan pribadi', noteLabel: 'Catatan pribadi, hanya petugas', visitor: 'Pelapor', delete: 'Hapus laporan', sureDelete: 'Hapus laporan ini beserta gambar dan balasannya? Ini tidak bisa dibatalkan.', deleted: 'Laporan dihapus', more: 'Berikutnya', prev: 'Sebelumnya', page: (a: number, b: number) => `Halaman ${a} dari ${b}`, gone: 'Laporan ini tidak ada atau sudah dihapus.',
  },
  services: {
    add: 'Tambah layanan', kumaOk: (t: string) => `Uptime Kuma menjawab ${t}`, kumaOff: 'Uptime Kuma belum disambungkan. Atur di Pengaturan, atau tentukan status sendiri.', kumaWait: 'Menunggu jawaban pertama dari Uptime Kuma…',
    kumaErr: { unreachable: 'Uptime Kuma tidak menjawab.', no_page: 'Halaman status Uptime Kuma tidak ditemukan.', not_kuma: 'Alamat itu tidak menjawab seperti Uptime Kuma.', timeout: 'Uptime Kuma terlalu lama menjawab. Periksa nama halaman status dan alamatnya.', empty: 'Halaman status itu kosong atau tidak ada. Tambahkan monitor di Uptime Kuma.' } as Record<string, string>,
    name: 'Nama', desc: 'Keterangan singkat', service: 'Layanan', status: 'Status', by: 'Dicek oleh', open: 'Laporan terbuka', public: 'Publik', yes: 'Ya', no: 'Tidak', kuma: 'Uptime Kuma', hand: 'Ditentukan sendiri', change: 'Ubah', up: (n: string) => `Naikkan ${n}`, downMove: (n: string) => `Turunkan ${n}`,
    monitor: 'Monitor di Uptime Kuma', noMonitor: 'Tidak ada, tentukan sendiri', gone: (n: number) => `Monitor ${n} (tidak ada di halaman status)`, showPublic: 'Tampilkan ke pengunjung', now: 'Status sekarang', auto: 'Otomatis dari Uptime Kuma', manualHint: 'Status yang ditentukan sendiri tetap berlaku sampai dikembalikan ke otomatis.',
    delete: 'Hapus layanan', sureDelete: (n: string) => `Hapus ${n} dan riwayatnya? Laporan tentang layanan ini tetap ada.`, hiddenHint: 'Layanan yang tidak publik tersembunyi dari pengunjung, tetapi Telegram tetap memberi tahu Anda.', none: 'Belum ada layanan. Tambahkan yang pertama.',
  },
  settings: {
    look: 'Tampilan', siteName: 'Nama situs', logo: 'Logo', upload: 'Unggah', removeLogo: 'Hapus logo', logoHint: 'PNG, JPG, atau WebP sampai 1 MB.', color: 'Warna utama', custom: 'Warna lain', tooLight: 'Warna ini terlalu terang: tulisan putih di atasnya sulit dibaca.',
    colors: ['Ungu', 'Biru', 'Hijau', 'Abu gelap', 'Merah'], kuma: 'Uptime Kuma', address: 'Alamat', slug: 'Nama halaman status', slugHint: 'Bagian terakhir dari alamat halaman status di Uptime Kuma.', test: 'Tes', found: (n: number) => `${n} monitor ditemukan`, categories: 'Jenis masalah', catId: 'Indonesia', catEn: 'Inggris (opsional)', addCat: 'Tambah jenis', removeCat: (n: string) => `Hapus ${n}`,
    telegram: 'Telegram', ready: 'Siap', notReady: 'Belum diatur', tgHow: 'Isi TELEGRAM_BOT_TOKEN dan TELEGRAM_CHAT_ID di /etc/itnexus.env, lalu mulai ulang layanannya. Langkahnya ada di README.', tgTest: 'Kirim pesan percobaan', tgSent: 'Pesan terkirim. Cek Telegram Anda.',
    tgErr: { unreachable: 'Server tidak bisa menghubungi Telegram.', bad_token: 'Token bot salah.', bad_chat: 'ID chat salah, atau Anda belum mengirim pesan ke bot.', refused: 'Telegram menolak pesannya.' } as Record<string, string>,
    notify: { report: 'Laporan baru', reply: 'Balasan baru', service: 'Layanan bermasalah atau normal lagi' }, save: 'Simpan perubahan', unsaved: 'Ada perubahan yang belum disimpan.',
  },
  users: { add: 'Tambah pengguna', name: 'Nama', username: 'Nama pengguna', role: 'Peran', staff: 'Petugas', admin: 'Admin', password: 'Kata sandi', newPassword: 'Kata sandi baru', keepPassword: 'Kosongkan kalau tidak diganti.', min8: 'Paling sedikit 8 karakter.', active: 'Boleh masuk', off: 'Nonaktif', you: 'Anda', taken: 'Nama pengguna itu sudah dipakai.', last: 'Harus ada paling sedikit satu admin yang aktif.', roleHint: 'Petugas menjawab laporan dan mengubah status. Admin juga mengatur layanan, pengguna, dan pengaturan.', usernameHint: 'Huruf, angka, titik, - dan _' },
  account: { title: 'Ganti kata sandi', current: 'Kata sandi sekarang', next: 'Kata sandi baru', wrong: 'Kata sandi sekarang salah.', done: 'Kata sandi diganti' },
  errors: { offline: 'Tidak ada sambungan ke server. Coba lagi sebentar.', rate_limited: 'Terlalu banyak percobaan. Tunggu beberapa menit.', busy: 'Terlalu banyak laporan hari ini. Coba lagi besok.', closed: 'Laporan ini sudah lama selesai.', bad_type: 'Pakai gambar PNG atau JPG.', too_large: 'Gambarnya terlalu besar.', too_many: 'Paling banyak 3 gambar.', solved: 'Laporan ini sudah selesai.', changed: 'Daftarnya sudah berubah. Muat ulang halaman.', invalid: 'Periksa lagi isiannya.', forbidden: 'Anda tidak punya akses ke sini.', other: 'Ada yang tidak beres. Coba lagi.' } as Record<string, string>,
};
export type Strings = typeof id;

const en: Strings = {
  nav: { status: 'Status', mine: 'My report', main: 'Main menu', staff: 'Staff menu', overview: 'Overview', reports: 'Reports', services: 'Services', users: 'Users', settings: 'Settings', publicPage: 'See the public page', logout: 'Log out', openMenu: 'Open menu', closeMenu: 'Close menu' },
  common: { save: 'Save', saved: 'Saved', cancel: 'Cancel', close: 'Close', delete: 'Delete', loading: 'Loading…', retry: 'Try again', optional: 'optional', add: 'Add', edit: 'Change', notSure: 'Not sure', noName: 'No name', today: 'today', light: 'Use light mode', dark: 'Use dark mode', language: 'Language' },
  state: { working: 'Working', problem: 'Problem', maintenance: 'Maintenance', unknown: 'Unknown', none: 'No data yet' },
  report: { received: 'Received', fixing: 'Being fixed', solved: 'Solved' },
  status: {
    ask: "What's wrong?", describe: 'Describe the problem', example: "For example: I can't open SignFlow", send: 'Report it', orPick: 'Or choose a service:',
    allOk: 'All services are working', some: (ok, all) => `${ok} of ${all} services are working`, unknown: 'The status is not known right now', none: 'No services yet',
    noneText: 'Services that staff add will show up here.', checked: t => `Checked ${t}`, last30: up => `Last 30 days, working ${up}`, noHistory: 'Last 30 days, no data yet',
    down: s => `${s} has a problem`, since: t => `Since ${t}`, tell: 'Tell us about it', maint: s => `${s} is under maintenance`, maintText: 'You may not be able to use it for now.',
    follow: 'Already sent a report?', followText: 'Open it to see the progress and to reply.', followLink: 'Open my report',
  },
  form: {
    title: 'Report a problem', service: 'Which service?', kind: 'What kind of problem?', text: 'What happened?', shots: 'Screenshots', shotsHint: 'optional, up to 3', addShot: 'Add a picture', removeShot: 'Remove picture',
    name: 'Your name', send: 'Send report', sending: 'Sending…', after: 'After you send it', afterText: "You get a private link to follow the report and reply. No account needed, and other visitors can't see it.",
    private: 'Never write a password here.', needKind: 'Choose the kind of problem', needService: 'Choose a service, or "Not sure"', needText: 'Tell us a little more', badFile: 'Use a PNG or JPG picture up to 5 MB.',
    shotFailed: 'Your report was sent, but a picture was not. Add it again below.',
  },
  mine: {
    title: 'My report', sent: 'Report sent', sentAt: t => `sent ${t}`, notYet: 'not yet', keep: 'Keep your code', keepText: 'Use it to open this page on another device. Anyone with the code can read your report.',
    copy: 'Copy private link', copied: 'Link copied', other: 'Open another report', code: 'Report code', open: 'Open', wrongCode: 'There is no report with that code. Check the letters again.', you: 'You', reply: 'Write a reply', send: 'Send',
    here: 'Opened on this device', forget: 'Forget', forgetAll: c => `Forget report ${c} on this device`, still: 'Still broken?', stillText: 'Write what is still wrong. This opens the report again.', stillSend: 'Open it again', closed: 'This report was solved a while ago. If the problem is back, send a new one.', new: 'Send a new report', empty: 'Have a report code? Enter it here.', image: 'Screenshot',
  },
  login: { title: 'Log in', user: 'Username', pass: 'Password', go: 'Log in', bad: 'Wrong username or password.', locked: 'Too many tries. Try again in 15 minutes.', back: 'Back to the status page', staffOnly: "For staff only. Visitors don't need to log in." },
  overview: {
    fine: 'Everything is working', fineText: 'Nothing needs fixing right now.', down: (n, t) => `${n} has been down since ${t}`, downMany: n => `${n} services have a problem`, unknown: 'Uptime Kuma is not answering', unknownText: 'The status of your services is not certain.', openUnknown: 'See services',
    reported: n => (n ? `${n} open ${n === 1 ? 'report' : 'reports'} about this.` : 'Nobody has reported it yet.'), see: 'See the reports', waiting: 'Open reports', noReports: 'No open reports.', all: n => `See all (${n})`, today: 'Today', nothing: 'Nothing has happened today.',
    start: 'Start by adding your services', startText: 'Connect Uptime Kuma in Settings, then add your services.', startGo: 'Go to Services',
    ev: { problem: s => `${s} has a problem`, maintenance: s => `${s} went into maintenance`, working: s => `${s} is working again`, report: s => `New report: ${s}`, solved: s => `Solved: ${s}` },
  },
  reports: {
    open: 'Open', solved: 'Solved', all: 'All', search: 'Search name, code or words', export: 'Export to Excel', none: 'No reports.', pick: 'Choose a report on the left.', new: 'New', newReply: 'New reply', from: n => `from ${n}`,
    back: 'All reports', status: 'Status', replyTo: 'Reply', send: 'Send reply', solve: 'Send and mark solved', note: 'Save as private note', noteLabel: 'Private note, staff only', visitor: 'Reporter', delete: 'Delete report', sureDelete: 'Delete this report with its pictures and replies? This cannot be undone.', deleted: 'Report deleted', more: 'Next', prev: 'Previous', page: (a, b) => `Page ${a} of ${b}`, gone: 'This report does not exist or was deleted.',
  },
  services: {
    add: 'Add a service', kumaOk: t => `Uptime Kuma answered ${t}`, kumaOff: 'Uptime Kuma is not connected. Set it up in Settings, or set each status by hand.', kumaWait: 'Waiting for the first answer from Uptime Kuma…',
    kumaErr: { unreachable: 'Uptime Kuma is not answering.', no_page: 'That Uptime Kuma status page was not found.', not_kuma: 'That address does not answer like Uptime Kuma.', timeout: 'Uptime Kuma took too long to answer. Check the status page name and the address.', empty: 'That status page is empty or does not exist. Add monitors in Uptime Kuma.' },
    name: 'Name', desc: 'Short description', service: 'Service', status: 'Status', by: 'Checked by', open: 'Open reports', public: 'Public', yes: 'Yes', no: 'No', kuma: 'Uptime Kuma', hand: 'Set by hand', change: 'Change', up: n => `Move ${n} up`, downMove: n => `Move ${n} down`,
    monitor: 'Monitor in Uptime Kuma', noMonitor: 'None, I set it by hand', gone: n => `Monitor ${n} (not on the status page)`, showPublic: 'Show to visitors', now: 'Status now', auto: 'Automatic from Uptime Kuma', manualHint: 'A status set by hand stays until you switch back to automatic.',
    delete: 'Delete service', sureDelete: n => `Delete ${n} and its history? Reports about it are kept.`, hiddenHint: 'Services that are not public stay hidden from visitors, but Telegram still tells you about them.', none: 'No services yet. Add the first one.',
  },
  settings: {
    look: 'Look', siteName: 'Site name', logo: 'Logo', upload: 'Upload', removeLogo: 'Remove logo', logoHint: 'PNG, JPG or WebP up to 1 MB.', color: 'Main colour', custom: 'Another colour', tooLight: 'This colour is too light: white text on it is hard to read.',
    colors: ['Purple', 'Blue', 'Green', 'Charcoal', 'Red'], kuma: 'Uptime Kuma', address: 'Address', slug: 'Status page name', slugHint: 'The last part of the status page address in Uptime Kuma.', test: 'Test', found: n => `${n} monitors found`, categories: 'Problem categories', catId: 'Indonesian', catEn: 'English (optional)', addCat: 'Add a category', removeCat: n => `Remove ${n}`,
    telegram: 'Telegram', ready: 'Ready', notReady: 'Not set up', tgHow: 'Fill in TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in /etc/itnexus.env, then restart the service. The steps are in the README.', tgTest: 'Send a test message', tgSent: 'Message sent. Check your Telegram.',
    tgErr: { unreachable: 'The server could not reach Telegram.', bad_token: 'The bot token is wrong.', bad_chat: 'The chat ID is wrong, or you have not messaged the bot yet.', refused: 'Telegram refused the message.' },
    notify: { report: 'New report', reply: 'New reply', service: 'A service goes down or comes back' }, save: 'Save changes', unsaved: 'You have unsaved changes.',
  },
  users: { add: 'Add a user', name: 'Name', username: 'Username', role: 'Role', staff: 'Staff', admin: 'Admin', password: 'Password', newPassword: 'New password', keepPassword: 'Leave empty to keep the current one.', min8: 'At least 8 characters.', active: 'Can log in', off: 'Turned off', you: 'You', taken: 'That username is taken.', last: 'There must be at least one active admin.', roleHint: 'Staff answer reports and set statuses. Admins also manage services, users and settings.', usernameHint: 'Letters, numbers, dot, - and _' },
  account: { title: 'Change password', current: 'Current password', next: 'New password', wrong: 'The current password is wrong.', done: 'Password changed' },
  errors: { offline: 'No connection to the server. Try again in a moment.', rate_limited: 'Too many tries. Wait a few minutes.', busy: 'Too many reports today. Try again tomorrow.', closed: 'This report was solved a while ago.', bad_type: 'Use a PNG or JPG picture.', too_large: 'The picture is too large.', too_many: 'At most 3 pictures.', solved: 'This report is already solved.', changed: 'The list has changed. Reload the page.', invalid: 'Please check what you filled in.', forbidden: 'You do not have access to this.', other: 'Something went wrong. Try again.' },
};
export const strings: Record<'id' | 'en', Strings> = { id, en };
