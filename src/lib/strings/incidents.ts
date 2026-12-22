// Texts for incidents and planned maintenance (staff and visitor pages).
export const incidentsId = {
  nav: 'Insiden',
  status: { looking: 'Sedang dicek', fixing: 'Sedang diperbaiki', solved: 'Selesai' },
  // The list
  add: 'Insiden baru', plan: 'Rencanakan perawatan', now: 'Sekarang', planned: 'Terencana', earlier: 'Sebelumnya', noneNow: 'Tidak ada insiden sekarang.', pick: 'Pilih insiden di sebelah kiri, atau buat yang baru.',
  back: 'Semua insiden', gone: 'Insiden ini tidak ada atau sudah dihapus.', since: (t: string) => `sejak ${t}`, running: 'Berlangsung', noServices: 'Tanpa layanan',
  minutes: (n: number) => `${n} menit`, hours: (n: number) => `${n} jam`, days: (n: number) => `${n} hari`, period: (a: string, b: string) => `${a} sampai ${b}`,
  // The incident form
  title: 'Judul', titleHint: 'Singkat dan mudah dimengerti, misalnya "SignFlow tidak bisa dibuka".', suggest: (s: string) => `${s} bermasalah`, which: 'Layanan yang mana?', noServiceYet: 'Belum ada layanan. Tambahkan dulu di menu Layanan.',
  first: 'Kabar pertama', firstExample: 'Contoh: Kami sudah tahu masalahnya dan sedang mengeceknya.', nowItIs: 'Sekarang', show: 'Tampilkan ke pengunjung', start: 'Mulai insiden', openIt: 'Buka insiden', starting: 'Menyimpan…', afterStart: 'Setelah insiden dibuat, Anda bisa menghubungkan laporan yang membahas masalah ini.',
  hiddenFrom: 'Tidak tampil di halaman publik. Hanya pelapor yang laporannya Anda hubungkan bisa membacanya.',
  hiddenToo: (s: string) => `${s} tersembunyi dari pengunjung, tetapi judul dan isi yang Anda tulis di sini akan terlihat.`,
  need: { title: 'Tulis judulnya', serviceIds: 'Pilih paling sedikit satu layanan', text: 'Tulis kabarnya', body: 'Teks ini terlalu panjang', day: 'Pilih harinya', from: 'Isi jam mulai', until: 'Isi jam selesai', startsAt: 'Periksa lagi waktu mulainya', endsAt: 'Waktu selesai harus setelah waktu mulai, belum lewat, dan paling lama 14 hari.', same: 'Jam selesai harus berbeda dari jam mulai', past: 'Waktu selesai ini sudah lewat' } as Record<string, string>,
  // One incident
  shown: 'tampil di halaman publik', hidden: 'hanya terlihat oleh pelapor yang terhubung', affected: 'juga mengalaminya', edit: 'Ubah insiden', update: 'Tulis kabar', post: 'Kirim kabar', postClose: 'Kirim dan tutup insiden', posted: 'Kabar terkirim', closed: 'Insiden ditutup', started: 'Dimulai',
  sureClose: (n: number) => `Kabar ini dikirim dan insidennya ditutup. ${n ? `${n} laporan yang terhubung ikut diselesaikan.` : 'Tidak ada laporan yang terhubung.'} Setelah ditutup, insiden tidak bisa menerima kabar lagi.`,
  closedAlready: 'Insiden ini sudah ditutup.', leftover: 'Insiden ini ditutup sebelum kabar Anda terkirim. Ini teks yang belum terkirim:', dropText: 'Buang teks ini',
  reports: 'Laporan tentang ini', reportsText: 'Laporan yang dicentang mendapat kabar dari Anda, dan ikut selesai saat insiden ditutup.', reportsHidden: 'Insiden ini tersembunyi, tetapi pelapor yang laporannya dicentang bisa membaca judul dan semua kabarnya.', noReports: 'Tidak ada laporan terbuka yang bisa dihubungkan.', saving: 'Menyimpan…', open: 'Buka', openReport: (s: string) => `Buka laporan di tab baru: ${s}`,
  delete: 'Hapus insiden', sureDelete: 'Hapus insiden ini beserta semua kabarnya? Laporan yang terhubung tetap ada. Ini tidak bisa dibatalkan.', deleted: 'Insiden dihapus', partOf: 'Bagian dari insiden:',
  // Maintenance
  m: {
    edit: 'Ubah perawatan', back: 'Kembali ke insiden', what: 'Apa yang Anda kerjakan?', day: 'Hari mulai', endDay: 'Hari selesai', endDayHint: 'Kosongkan kalau selesai di hari yang sama atau malam itu juga.', from: 'Dari jam', until: 'Sampai jam', nextDay: 'Selesai keesokan harinya.', notice: 'Apa yang akan dirasakan pengguna?', announce: 'Umumkan', save: 'Simpan perawatan', done: 'Perawatan disimpan',
    preview: 'Yang dilihat pengunjung', previewTitle: 'Judul perawatan', previewTime: 'Hari dan jamnya', notShown: 'Pengunjung tidak melihat apa pun tentang perawatan ini, tetapi status layanan publik tetap berubah menjadi Perawatan.', auto: 'Yang terjadi otomatis', autoEmpty: 'Pilih layanan dan isi jamnya untuk melihat apa yang akan terjadi.',
    autoText: (s: string, _many: boolean, from: string | null, until: string, checked: boolean) => `${from ? `Pukul ${from}` : 'Begitu disimpan'}, status ${s} berubah menjadi Perawatan, dan Anda tidak mendapat pesan gangguan tentangnya. Pukul ${until}, statusnya ${checked ? 'kembali mengikuti pengecekan otomatis' : 'kembali menjadi Normal'}.`,
    byHand: (s: string) => `Status ${s} ditentukan sendiri, jadi tidak berubah otomatis.`,
    end: 'Akhiri sekarang', sureEnd: 'Akhiri perawatan ini sekarang? Status layanannya kembali mengikuti pengecekan otomatis, dan bisa tampil belum diketahui selama beberapa menit.', ended: 'Perawatan diakhiri', delete: 'Hapus perawatan', sureDelete: 'Hapus perawatan ini? Pengunjung tidak akan melihatnya lagi.', sureDeleteNow: 'Perawatan ini sedang berlangsung. Kalau dihapus, perawatannya langsung berakhir dan pengunjung tidak melihatnya lagi.', changed: 'Orang lain mengubah perawatan ini saat Anda mengerjakannya. Simpan lagi untuk mengganti versi mereka, atau buang perubahan Anda.', deleted: 'Perawatan dihapus',
    gone: 'Perawatan ini sudah berakhir atau dihapus, jadi tidak bisa diubah lagi.', runningUntil: (t: string) => `Sedang berlangsung, sampai ${t}`,
  },
  // Visitors
  toStatus: 'Kembali ke status', all: 'Semua kabar', updated: (t: string) => `Diperbarui ${t}`, me: 'Saya juga mengalaminya', mePressed: 'Sudah dicatat', meQuestion: 'Anda juga mengalaminya?', meCount: (n: number) => `${n ? `${n} orang mengalaminya. ` : ''}Anda tidak perlu mengirim laporan.`,
  different: 'Masalahnya berbeda?', report: 'Laporkan', solvedTitle: 'Masalah ini sudah selesai', solvedText: (t: string, d: string) => `Selesai ${t}, setelah ${d}.`, still: 'Masih mengalaminya?', tryFirst: 'Coba ini dulu', partOfReport: 'Laporan Anda termasuk dalam masalah ini', publicGone: 'Halaman ini tidak ada atau sudah tidak ditampilkan.',
};
export const incidentsEn: typeof incidentsId = {
  nav: 'Incidents',
  status: { looking: 'Looking into it', fixing: 'Being fixed', solved: 'Solved' },
  add: 'New incident', plan: 'Plan maintenance', now: 'Now', planned: 'Planned', earlier: 'Earlier', noneNow: 'No incidents right now.', pick: 'Choose an incident on the left, or start a new one.',
  back: 'All incidents', gone: 'This incident does not exist or was deleted.', since: t => `since ${t}`, running: 'Running', noServices: 'No service',
  minutes: n => `${n} ${n === 1 ? 'minute' : 'minutes'}`, hours: n => `${n} ${n === 1 ? 'hour' : 'hours'}`, days: n => `${n} ${n === 1 ? 'day' : 'days'}`, period: (a, b) => `${a} to ${b}`,
  title: 'Title', titleHint: 'Short and easy to understand, such as "SignFlow won\'t open".', suggest: s => `${s} has a problem`, which: 'Which services?', noServiceYet: 'No services yet. Add one under Services first.',
  first: 'First update', firstExample: 'For example: We can see the problem and are looking into it.', nowItIs: 'Now it is', show: 'Show to visitors', start: 'Start incident', openIt: 'Open the incident', starting: 'Saving…', afterStart: 'Once the incident is there, you can connect the reports about this problem.',
  hiddenFrom: 'Not on the public page. Only people whose report you connect can read it.',
  hiddenToo: s => `${s} is hidden from visitors, but they will see the title and text you write here.`,
  need: { title: 'Write a title', serviceIds: 'Choose at least one service', text: 'Write the update', body: 'This text is too long', day: 'Choose the day', from: 'Fill in the start time', until: 'Fill in the end time', startsAt: 'Check the start time again', endsAt: 'The end must be after the start, not in the past, and at most 14 days later.', same: 'The end time must differ from the start time', past: 'This end time has already passed' },
  shown: 'shown on the public page', hidden: 'only seen by people whose report is connected', affected: 'also affected', edit: 'Edit incident', update: 'Post an update', post: 'Post update', postClose: 'Post and close', posted: 'Update posted', closed: 'Incident closed', started: 'Started',
  sureClose: n => `This posts the update and closes the incident. ${n ? `${n} connected ${n === 1 ? 'report is' : 'reports are'} solved with it.` : 'No reports are connected.'} A closed incident takes no more updates.`,
  closedAlready: 'This incident is already closed.', leftover: 'This incident was closed before your update was posted. This is the text that was not posted:', dropText: 'Discard this text',
  reports: 'Reports about this', reportsText: 'Ticked reports get your updates, and are solved when you close the incident.', reportsHidden: 'This incident is hidden, but people whose report is ticked can read its title and all its updates.', noReports: 'There are no open reports to connect.', saving: 'Saving…', open: 'Open', openReport: s => `Open the report in a new tab: ${s}`,
  delete: 'Delete incident', sureDelete: 'Delete this incident and all its updates? Connected reports are kept. This cannot be undone.', deleted: 'Incident deleted', partOf: 'Part of the incident:',
  m: {
    edit: 'Edit maintenance', back: 'Back to incidents', what: 'What are you doing?', day: 'First day', endDay: 'Last day', endDayHint: 'Leave empty if it ends the same day or night.', from: 'From', until: 'Until', nextDay: 'Ends the next day.', notice: 'What will people notice?', announce: 'Announce it', save: 'Save maintenance', done: 'Maintenance saved',
    preview: 'What visitors will see', previewTitle: 'Title of the maintenance', previewTime: 'The day and time', notShown: 'Visitors see nothing about this maintenance, but the status of public services still changes to Maintenance.', auto: 'What happens by itself', autoEmpty: 'Choose the services and times to see what will happen.',
    autoText: (s, many, from, until, checked) => `${from ? `At ${from}` : 'As soon as you save this,'} ${s} ${many ? 'change' : 'changes'} to Maintenance, and you get no "it's down" messages about ${many ? 'them' : 'it'}. At ${until} ${many ? 'they go' : 'it goes'} back to ${checked ? 'automatic checks' : 'Working'}.`,
    byHand: s => `The status of ${s} is set by hand, so it does not change by itself.`,
    end: 'End it now', sureEnd: 'End this maintenance now? Its services go back to automatic checks, and can show as unknown for a few minutes.', ended: 'Maintenance ended', delete: 'Delete maintenance', sureDelete: 'Delete this maintenance? Visitors will no longer see it.', sureDeleteNow: 'This maintenance is going on now. Deleting it ends it right away, and visitors no longer see it.', changed: 'Someone else changed this maintenance while you were working on it. Save again to replace their version, or discard your changes.', deleted: 'Maintenance deleted',
    gone: 'This maintenance has ended or was deleted, so it can no longer be changed.', runningUntil: t => `Going on now, until ${t}`,
  },
  toStatus: 'Back to status', all: 'All updates', updated: t => `Updated ${t}`, me: 'It affects me too', mePressed: 'Noted', meQuestion: 'Do you have this too?', meCount: n => `${n ? `${n} ${n === 1 ? 'person does' : 'people do'}. ` : ''}You don't need to send a report.`,
  different: 'Something different?', report: 'Report it', solvedTitle: 'This problem is solved', solvedText: (t, d) => `Solved ${t}, after ${d}.`, still: 'Still have it?', tryFirst: 'Try this first', partOfReport: 'Your report is about this problem', publicGone: 'This page does not exist or is no longer shown.',
};
