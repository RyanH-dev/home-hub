# Home Hub

A wall-mounted household dashboard for Raspberry Pi. Shows your Google Calendar, a shared grocery list, and a shared chore list — all on a local touchscreen. No cloud sync except reading your Google Calendar.

---

## Hardware

| Item | Notes |
|------|-------|
| Raspberry Pi 4 or 5 | 4 GB RAM minimum |
| MicroSD card | 16 GB+ (Class 10 / A1) |
| Display | Any HDMI monitor or official Pi touchscreen |
| Power supply | Official Pi USB-C adapter recommended |

Raspberry Pi OS **Bookworm 64-bit** with the desktop environment (not Lite).

---

## 1. Clone and install

```bash
git clone <your-repo-url> ~/home-hub
cd ~/home-hub
npm ci
```

Build the frontend (required before first run and after any client changes):

```bash
npm run build
```

---

## 2. Set up Google Cloud Console

You need OAuth 2.0 credentials so the app can read your Google Calendar.

1. Go to [console.cloud.google.com](https://console.cloud.google.com) and create a new project (e.g. `home-hub`).
2. Enable the **Google Calendar API**: APIs & Services → Library → search "Google Calendar API" → Enable.
3. Create OAuth credentials: APIs & Services → Credentials → **Create Credentials** → **OAuth client ID**.
   - Application type: **Web application**
   - Name: anything (e.g. `Home Hub`)
   - Under **Authorized redirect URIs**, add: `http://localhost:3001/callback`
   - Click **Create**
4. Download or copy the **Client ID** and **Client Secret** — you'll need them in the next step.
5. If your Google account is not added as a test user, go to **OAuth consent screen** → **Test users** → add your Google account email.

---

## 3. Configure your .env

```bash
cp .env.example .env
nano .env
```

Fill in at minimum:

```
GOOGLE_CLIENT_ID=your-client-id-here
GOOGLE_CLIENT_SECRET=your-client-secret-here
GOOGLE_REFRESH_TOKEN=         # leave blank for now — Step 4 fills this in

PARTNER_A_NAME=Alex
PARTNER_B_NAME=Partner B
```

---

## 4. Get a Google refresh token

This is a one-time step. The script opens a local OAuth flow and prints your refresh token.

```bash
node scripts/get-token.js
```

It will print a URL. Open that URL in a browser on the Pi (or any browser, then copy-paste the redirect URL back). After you authorize the app, the terminal prints:

```
GOOGLE_REFRESH_TOKEN=1//0gXxxxx...
```

Paste that value into `.env`.

### Which calendars are shown?

The app filters calendars in this order of precedence:

1. **`CALENDAR_NAME`** (recommended) — matches by display name, case-insensitive:
   ```
   CALENDAR_NAME=Family
   ```
   If no calendar matches, the server logs a warning listing all available names and falls back to showing every calendar.

2. **`CALENDAR_IDS`** — used only when `CALENDAR_NAME` is blank; comma-separated calendar IDs:
   ```
   CALENDAR_IDS=primary,family@group.calendar.google.com
   ```

3. **No filter set** — all calendars the account can see are shown.

Each calendar gets its own color (pulled from Google Calendar settings) shown as a colored left stripe and a name label on each event card.

**Finding your calendar's exact name or ID:** once the app is running and Google is connected, visit:

```
http://localhost:3000/api/events/calendars
```

This returns a JSON list of every accessible calendar with its `id`, `name`, and `color`. If `CALENDAR_NAME=Family` isn't matching, check the `name` field here for the exact spelling.

---

## 5. Set up the phone companion apps

Each partner gets their own phone PWA. Swipe direction on the dashboard determines who receives the item:

| Gesture | Who receives it |
|---------|----------------|
| Swipe **right** → | Partner A's phone |
| Swipe **left** ← | Partner B's phone |

The item flies off in the matching direction and the toast shows the recipient's name.

**Generate a secret token** (prevents other LAN devices from connecting):

```bash
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```

Paste the output into `.env`:

```
NOTIFY_TOKEN=your-generated-token-here
```

**Find the Pi's local IP:**

```bash
hostname -I
```

**Partner A setup:**

1. On Partner A's phone, open `http://<pi-ip>:3000/phone?partner=a` in Safari (iOS) or Chrome (Android)
2. **iOS:** tap Share → Add to Home Screen → Add
3. **Android:** tap the browser menu → Add to Home screen
4. Open from the home screen — the header shows Partner A's name in indigo and **Connected**

**Partner B setup:**

1. On Partner B's phone, open `http://<pi-ip>:3000/phone?partner=b`
2. Add to Home Screen the same way
3. The header shows Partner B's name in rose/coral

The partner names shown in the PWA header match whatever names are set in the Chores tab on the dashboard — change them there and the phone header updates on next load.

**How it works:** Each phone holds a persistent Server-Sent Events connection in its own channel (`?partner=a` or `?partner=b`). The server maintains two separate subscriber sets and broadcasts only to the matching partner. No internet required — everything runs on the Pi.

**If the phone loses connection** (screen locked, app backgrounded), it reconnects automatically with exponential backoff (1 s → 2 s → 4 s → … → 30 s max). Notifications are also cached in `localStorage` per partner so they appear immediately while reconnecting.

---

### Optional: access outside your home network

To use the phone app away from home, run a Cloudflare Tunnel on the Pi (no port-forwarding needed):

```bash
cloudflared tunnel --url http://localhost:3000
```

This gives a public HTTPS URL that proxies to the Pi. See [developers.cloudflare.com/cloudflare-one/connections/connect-networks](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks) for permanent tunnel setup.

---

## 6. Fill in optional SMS (Twilio)

If you want the "Send List" button in Groceries to text the shopping list to your phone:

1. Create a free [Twilio](https://www.twilio.com) account and get a phone number.
2. Install the library: `npm install twilio`
3. Add to `.env`:

```
TWILIO_SID=ACxxxxxxxxxxxx
TWILIO_TOKEN=your-auth-token
TWILIO_FROM=+15005550006
TWILIO_TO=+15005550001
```

Without Twilio, the Send button still works — it formats the list and displays it as text you can share manually.

---

## 6. Running the app

### Development (hot-reload server, no kiosk)

```bash
npm run dev
```

Open `http://localhost:3000` in a browser. The server restarts automatically when you edit backend files. After editing frontend files, re-run `npm run build`.

### Production (systemd + kiosk)

The service file and kiosk script are already written. Install once:

```bash
sudo cp home-hub.service /etc/systemd/system/home-hub.service
sudo systemctl daemon-reload
sudo systemctl enable home-hub
sudo systemctl start home-hub
```

This starts the Express server and launches Chromium in full-screen kiosk mode on every boot. Screen blanking is disabled automatically.

To check status or see logs:

```bash
sudo systemctl status home-hub
journalctl -u home-hub -f
```

To stop or restart:

```bash
sudo systemctl stop home-hub
sudo systemctl restart home-hub
```

---

## 7. Updating the app over SSH

SSH into the Pi from another machine on your network:

```bash
ssh pi@<pi-ip-address>
```

Find the Pi's IP address from your router, or run `hostname -I` on the Pi.

**Pull code changes:**

```bash
cd ~/home-hub
git pull
npm ci
npm run build
sudo systemctl restart home-hub
```

**Edit the grocery or chore list directly** (the app also lets you do this via the UI, but you can edit the JSON files as a fallback):

```bash
nano ~/home-hub/data/groceries.json
nano ~/home-hub/data/chores.json
```

The app polls these files every 30 seconds, so changes appear on the screen without a restart.

---

## API reference

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/events` | Calendar events for the next 90 days |
| GET | `/api/groceries` | All grocery items |
| POST | `/api/groceries` | Add item `{ name, category }` |
| PATCH | `/api/groceries/:id` | Toggle checked |
| DELETE | `/api/groceries/:id` | Remove item |
| GET | `/api/chores` | All chores |
| POST | `/api/chores` | Add chore `{ name, assignee }` |
| PATCH | `/api/chores/:id` | Toggle done |
| DELETE | `/api/chores/:id` | Remove chore |
| POST | `/api/send-list` | Format and SMS the grocery list |
| GET | `/api/settings` | Partner name settings |
| PUT | `/api/settings` | Update partner names |

---

## Data files

All data lives locally in `data/`. Nothing is sent to the cloud.

```
data/
  groceries.json
  chores.json
```

These are created automatically on first run if they don't exist.

---

## Troubleshooting

**Calendar shows no events**
- Check that `GOOGLE_REFRESH_TOKEN` is set in `.env`.
- Re-run `node scripts/get-token.js` if the token is expired or missing.
- Check `journalctl -u home-hub -f` for API errors.

**Chromium doesn't launch / black screen**
- Make sure the Pi is booted into the desktop environment, not the console.
- Confirm `DISPLAY=:0` is correct: run `echo $DISPLAY` in a desktop terminal.
- Try `sudo systemctl restart home-hub` after the desktop has fully loaded.

**"Permission denied" on data files**
- The `data/` directory must be writable by the user running the service (`pi`).
- Fix: `chown -R pi:pi ~/home-hub/data`
