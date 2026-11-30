/**
 * Obtain (or refresh) the Google OAuth2 refresh token for Home Hub.
 *
 * The token expires periodically while the OAuth app is in "Testing" mode, so
 * this is run whenever the calendar/tasks go blank with an `invalid_grant`.
 *
 * Usage:
 *   1. GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET must be set in .env, and
 *      http://localhost:3001/callback must be an Authorized Redirect URI in the
 *      Google Cloud Console OAuth2 credentials page.
 *   2. Run:  node scripts/get-token.js
 *   3. Open the printed URL in any browser, sign in with the shared account.
 *   4. Either: the browser redirects back automatically (if it can reach this
 *      machine on :3001) — OR copy the "localhost:3001/callback?..." URL it
 *      lands on (even if it shows "can't be reached") and PASTE IT into this
 *      terminal, then press Enter.
 *   5. The new token is written straight into .env. Restart the server.
 */

import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import readline from 'readline';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENV_PATH  = path.resolve(__dirname, '../.env');
dotenv.config({ path: ENV_PATH });

import { google } from 'googleapis';
import http from 'http';
import { URL } from 'url';

const REDIRECT_URI = 'http://localhost:3001/callback';
const SCOPES = [
  // Full calendar access so the hub can both read events/calendars AND create
  // new events (calendar.readonly alone is read-only).
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/tasks',
];

if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
  console.error('\nError: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set in .env\n');
  process.exit(1);
}

const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  REDIRECT_URI
);

const authUrl = oauth2Client.generateAuthUrl({
  access_type: 'offline',
  prompt: 'consent',
  scope: SCOPES,
});

console.log('\n── Home Hub: Google Auth ──────────────────────────────────────');
console.log('\nStep 1 — Open this URL in a browser and sign in (shared account):\n');
console.log(`  ${authUrl}`);
console.log('\nStep 2 — The browser redirects to http://localhost:3001/callback…');
console.log('         • If this machine is reachable, it completes automatically.');
console.log('         • Otherwise the page shows "can\'t be reached" — just copy');
console.log('           that whole URL from the address bar and paste it below.\n');

// Pull the ?code=… out of a pasted callback URL, or accept a bare code.
function extractCode(input) {
  const s = (input || '').trim();
  if (!s) return null;
  if (s.includes('code=')) {
    try { return new URL(s, REDIRECT_URI).searchParams.get('code'); }
    catch { return (s.match(/[?&]code=([^&\s]+)/) || [])[1] || null; }
  }
  return s; // treat the whole line as the code
}

// Write (or replace) GOOGLE_REFRESH_TOKEN in .env, preserving everything else.
function writeToken(token) {
  let env = '';
  try { env = fs.readFileSync(ENV_PATH, 'utf8'); } catch {}
  const line = `GOOGLE_REFRESH_TOKEN=${token}`;
  env = /^GOOGLE_REFRESH_TOKEN=.*$/m.test(env)
    ? env.replace(/^GOOGLE_REFRESH_TOKEN=.*$/m, line)
    : (env.replace(/\s*$/, '') + `\n${line}\n`);
  fs.writeFileSync(ENV_PATH, env);
}

let done = false;
async function complete(code, res) {
  if (done) return;
  if (!code) {
    console.error('\nNo authorization code found in that input. Try again.\n');
    return;
  }
  done = true;
  try {
    const { tokens } = await oauth2Client.getToken(code);
    if (!tokens.refresh_token) throw new Error('Google did not return a refresh token (try again).');
    writeToken(tokens.refresh_token);
    if (res) {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<!DOCTYPE html><html><body style="font-family:sans-serif;max-width:480px;margin:5rem auto;text-align:center">'
        + '<h2 style="color:#16a34a">✓ Authorized!</h2><p>Token saved to .env on the Pi. You can close this tab.</p></body></html>');
    }
    console.log('\n✓ Success — new refresh token written to .env');
    console.log('\nNow restart the server so it loads the new token:');
    console.log('  pkill -9 -f "node .*server/index.js"   # systemd relaunches it\n');
  } catch (err) {
    done = false; // allow a retry
    if (res) { res.writeHead(500); res.end(`Token exchange failed: ${err.message}`); }
    console.error('\nToken exchange failed:', err.message, '\nPaste the callback URL again, or re-open the sign-in URL.\n');
    return;
  }
  cleanupAndExit();
}

function cleanupAndExit() {
  try { server.close(); } catch {}
  try { rl.close(); } catch {}
  process.exit(0);
}

// Path A — local HTTP server catches the redirect automatically.
const server = http.createServer(async (req, res) => {
  const parsed = new URL(req.url, REDIRECT_URI);
  if (parsed.pathname === '/') { res.writeHead(302, { Location: authUrl }); return res.end(); }
  if (parsed.pathname !== '/callback') { res.writeHead(404); return res.end('Not found'); }
  const error = parsed.searchParams.get('error');
  if (error) { res.writeHead(400); res.end(`OAuth error: ${error}`); console.error(`\nOAuth error: ${error}\n`); return; }
  await complete(parsed.searchParams.get('code'), res);
});
server.on('error', () => {}); // ignore if :3001 is busy; stdin path still works
server.listen(3001, () => console.log('(Listening on http://localhost:3001 for an automatic redirect…)\n'));

// Path B — paste the callback URL / code into the terminal.
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
rl.setPrompt('Paste callback URL (or code) here, then Enter: ');
rl.prompt();
rl.on('line', async (line) => {
  await complete(extractCode(line), null);
  if (!done) rl.prompt();
});
