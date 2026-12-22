# ITNexus

A small support site for your own server. Visitors see which services work, report a problem without an account, and follow it with a private code. You answer from a staff page and get a Telegram message when something needs you. The name, logo and colour shown on the site can be changed in Settings.

- The project root is the React frontend (Vite + Tailwind). `npm run build` writes it into `server/public/`.
- `server/`: the Node.js API (Express + MySQL). Tests: `cd server && npm test` (needs a `itnexus_test` database, which the tests empty).
- `e2e/`: browser tests, `npm run build && npm run e2e` (empties the `itnexus_e2e` database).
- `deploy/native/`: the installer, the systemd service and the nightly backup.

## What is in this version (part 1)

- **Status page:** each public service is *Normal*, *Bermasalah*, *Perawatan* or *Belum diketahui*, with one bar per day for 30 days. History starts on the day you install.
- **Reports:** service, kind of problem, text, name (optional) and up to 3 pictures. The visitor gets a private link and a code such as `K7QM-42XD`. Anyone with the code can read that report, so treat it like a key.
- **Conversation:** staff reply, change the status, and keep private notes that visitors never see. The first reply sets *Sedang diperbaiki*. A solved report can be reopened by the visitor for 7 days.
- **Staff pages:** Ringkasan, Laporan (search, Excel export), Layanan, and for admins Pengguna and Pengaturan. The heartbeat in the sidebar is calm when all is well and orange when a service is down.
- **Two roles:** staff answer reports and set a status by hand; admins also manage services, users and settings, and can delete a report.
- Indonesian and English, light and dark mode.

Part 2 will add incidents with "It affects me too", planned maintenance, and guides.

## 1. Install on the server (no Docker)

1. MySQL 8 and Node.js 22 must be there (they are, if Invyt or the guestbook runs on the same server).
2. In the project folder: `npm ci && npm run build`
3. `sudo bash ./deploy/native/install.sh`. It asks for the address, port (default **2002**), MySQL details, Telegram (optional) and the first admin. It installs to `/opt/itnexus`, starts the `itnexus` service and turns on the nightly backup.

To update: pull the new version, build again, and run the same installer. `/etc/itnexus.env` is kept.

Check: `systemctl status itnexus`. Logs: `journalctl -u itnexus -f`.

**Nginx Proxy Manager:** add a proxy host, scheme `http`, forward to `172.30.0.1` port `2002`, with your SSL certificate. When the address in `/etc/itnexus.env` (`PUBLIC_URL`) starts with `https://`, logging in only works through that https address. On plain http everything works too; set `PUBLIC_URL` to the http address.

## 2. Connect Uptime Kuma

ITNexus reads a public Kuma **status page** once a minute, so it needs no Kuma password.

1. In Uptime Kuma: *Status Pages → New Status Page*. Give it a name and a slug, for example `playground`.
2. Add the monitors you want and save. Only monitors on this page can be used in ITNexus.
3. In ITNexus: *Pengaturan → Uptime Kuma*. Address: how the **server** reaches Kuma, usually `http://127.0.0.1:3001`. Status page name: the slug. Press *Tes*, then *Simpan perubahan*.
4. *Layanan → Tambah layanan*, and choose the monitor.

Good to know:
- A service becomes *Bermasalah* after two failed checks in a row, so a short hiccup does not alarm anyone. How fast that is depends on the check interval in Kuma.
- When Kuma does not answer for 5 minutes, services turn *Belum diketahui*. They never stay green by mistake.
- A status set by hand stays until you switch back to automatic. Services without a monitor are always set by hand.
- Kuma remembers its status page for up to 5 minutes, so a monitor you just added can take that long to appear.

## 3. Telegram alerts (optional)

1. In Telegram, open **@BotFather**, send `/newbot`, and copy the token.
2. Send any message to your new bot. A bot cannot write to you first.
3. Get your chat ID: on the server run `curl https://api.telegram.org/botTOKEN/getUpdates` with your token, and look for `"chat":{"id":…}`.
4. `sudo nano /etc/itnexus.env`, fill in `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`, then `sudo systemctl restart itnexus`.
5. *Pengaturan → Telegram → Kirim pesan percobaan*.

Messages hold the service, the reporter's name, a short piece of text and a link; never the pictures or the report's code. If Kuma already sends you Telegram messages about outages, turn off *Layanan bermasalah* here.

## Limits and privacy

- One address can send 10 reports in 10 minutes, and the site takes 200 a day. Wrong codes are limited too.
- Pictures are PNG or JPG. JPG photos are drawn again in the browser first, which removes the hidden place and time.
- Pictures are deleted 90 days after their report is solved. Texts stay until an admin deletes the report.
- ITNexus runs on the same server as your services. When the whole server is off, so is this site.

## Backups

Every night at 03:00 the database, with reports and pictures, goes to `/opt/itnexus/backups` (last 14 days). Run one now: `sudo systemctl start itnexus-backup`. Restore: `zcat FILE.sql.gz | sudo mysql itnexus`. Copy them to another disk too: this folder is lost with the server.

## Development

`cp server/.env.example server/.env`, fill it in, then `cd server && npm ci && npm start` and, in another window, `npm ci && npm run dev`.
