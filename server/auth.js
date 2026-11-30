import { google } from 'googleapis';

export function getCalendarClient() {
  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET
  );
  oauth2Client.setCredentials({ refresh_token: process.env.GOOGLE_REFRESH_TOKEN });
  return google.calendar({ version: 'v3', auth: oauth2Client });
}

// Returns all calendars the account can see, with id / name / color.
// Used by GET /api/events/calendars so the user can discover IDs to put in CALENDAR_IDS.
export async function listCalendars() {
  const calendar = getCalendarClient();
  const res = await calendar.calendarList.list({ showHidden: true });
  return (res.data.items || []).map(cal => ({
    id:      cal.id,
    name:    cal.summary || cal.id,
    color:   cal.backgroundColor || '#4F46E5',
    primary: cal.primary ?? false,
  }));
}

// Create an event on the given calendar (defaults to the account's primary).
// title + date (YYYY-MM-DD) required; time (HH:MM) optional. With a time it's a
// 1-hour timed event in the server's local timezone; without, an all-day event.
export async function createEvent({ title, date, time, calendarId = 'primary' }) {
  const calendar = getCalendarClient();
  const pad = n => String(n).padStart(2, '0');
  let start, end;

  if (time) {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const startDt = new Date(`${date}T${time}:00`);          // naive → local
    const endDt   = new Date(startDt.getTime() + 60 * 60 * 1000); // +1 hour
    const fmt = d =>
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
      `T${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
    start = { dateTime: fmt(startDt), timeZone };
    end   = { dateTime: fmt(endDt),   timeZone };
  } else {
    // All-day: Google treats the end date as exclusive, so it's the next day.
    const next = new Date(`${date}T12:00:00`);
    next.setDate(next.getDate() + 1);
    const nextStr = `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`;
    start = { date };
    end   = { date: nextStr };
  }

  const res = await calendar.events.insert({
    calendarId,
    requestBody: { summary: title, start, end },
  });
  return res.data;
}

export async function fetchAllEvents(daysAhead = 30) {
  const calendar = getCalendarClient();
  const now    = new Date();
  const future = new Date(now.getTime() + daysAhead * 24 * 60 * 60 * 1000);

  const calListRes = await calendar.calendarList.list({ showHidden: true });
  let calendars = calListRes.data.items || [];

  // CALENDAR_NAME takes precedence: filter by display name (case-insensitive).
  // Falls back to all calendars if no match, with a console warning.
  // CALENDAR_IDS is used only when CALENDAR_NAME is not set.
  const calName = (process.env.CALENDAR_NAME || '').trim();
  const calIds  = (process.env.CALENDAR_IDS  || '').split(',').map(s => s.trim()).filter(Boolean);

  if (calName) {
    const matched = calendars.filter(
      cal => (cal.summary || '').trim().toLowerCase() === calName.toLowerCase()
    );
    if (matched.length > 0) {
      calendars = matched;
    } else {
      const names = calendars.map(c => `"${c.summary}"`).join(', ');
      console.warn(
        `[calendar] CALENDAR_NAME="${calName}" matched nothing. ` +
        `Available calendars: ${names}. Showing all.`
      );
    }
  } else if (calIds.length > 0) {
    // "primary" is a special alias for the account's main calendar
    calendars = calendars.filter(cal =>
      calIds.includes(cal.id) || (calIds.includes('primary') && cal.primary)
    );
  }

  const allEvents = [];
  for (const cal of calendars) {
    const res = await calendar.events.list({
      calendarId: cal.id,
      timeMin:    now.toISOString(),
      timeMax:    future.toISOString(),
      singleEvents: true,
      orderBy:    'startTime',
      maxResults: 250,
    });
    for (const e of res.data.items || []) {
      allEvents.push({
        id:           `${cal.id}-${e.id}`,
        title:        e.summary || '(No title)',
        start:        e.start.dateTime || e.start.date,
        end:          e.end?.dateTime  || e.end?.date,
        allDay:       !e.start.dateTime,
        calendarName: cal.summary || '',
        color:        cal.backgroundColor || '#4F46E5',
      });
    }
  }

  allEvents.sort((a, b) => new Date(a.start) - new Date(b.start));
  return allEvents;
}
