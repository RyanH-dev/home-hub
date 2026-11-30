import { Router } from 'express';
import { google } from 'googleapis';

// Partner A (default) uses GOOGLE_REFRESH_TOKEN. Partner B uses its own
// GOOGLE_REFRESH_TOKEN_B when set (separate accounts); if unset — e.g. a shared
// Google account — Partner B falls back to the main token so both route there.
function refreshTokenFor(partner) {
  return partner === 'b'
    ? (process.env.GOOGLE_REFRESH_TOKEN_B || process.env.GOOGLE_REFRESH_TOKEN)
    : process.env.GOOGLE_REFRESH_TOKEN;
}

function getClient(partner = 'a') {
  const auth = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET
  );
  auth.setCredentials({ refresh_token: refreshTokenFor(partner) });
  return google.tasks({ version: 'v1', auth });
}

const router = Router();

const GROCERY_LIST_TITLE = 'Groceries';
// How far back completed tasks stay visible on the calendar (keeps payload sane
// and the calendar relevant — old finished chores don't clutter past months).
const COMPLETED_WINDOW_MS = 180 * 24 * 60 * 60 * 1000;

function isScopeError(err) {
  const msg = err.message || '';
  return err.code === 403 || msg.includes('insufficient') || msg.includes('scope');
}

// GET /api/tasks — incomplete tasks from all lists, plus recently-completed ones
// (so finished bills like "Rent"/"Xfinity Bill" still appear on their due date).
router.get('/', async (req, res) => {
  if (!process.env.GOOGLE_REFRESH_TOKEN) {
    return res.json({ tasks: [], error: 'GOOGLE_REFRESH_TOKEN not set' });
  }
  try {
    const client = getClient();
    const listsRes = await client.tasklists.list({ maxResults: 20 });
    const lists = listsRes.data.items || [];
    const cutoff = Date.now() - COMPLETED_WINDOW_MS;

    const allTasks = [];
    for (const list of lists) {
      const r = await client.tasks.list({
        tasklist:      list.id,
        showCompleted: true,
        showHidden:    true,   // completed tasks become hidden by default
        showDeleted:   false,
        maxResults:    100,
      });
      for (const t of r.data.items || []) {
        const completed = t.status === 'completed';
        // Completed tasks only matter if dated and recent; drop the rest.
        if (completed && (!t.due || new Date(t.due).getTime() < cutoff)) continue;
        allTasks.push({
          id:        `${list.id}::${t.id}`,
          taskId:    t.id,
          listId:    list.id,
          listName:  list.title,
          title:     t.title || '(No title)',
          due:       t.due   || null,
          notes:     t.notes || null,
          position:  t.position,
          completed,
        });
      }
    }

    // Sort by list, then by position within list
    allTasks.sort((a, b) => {
      if (a.listName !== b.listName) return a.listName.localeCompare(b.listName);
      return (a.position || '').localeCompare(b.position || '');
    });

    res.json({ tasks: allTasks });
  } catch (err) {
    if (isScopeError(err)) return res.json({ tasks: [], error: 'TASKS_SCOPE_MISSING' });
    res.status(500).json({ tasks: [], error: err.message });
  }
});

// POST /api/tasks/grocery — replace the "Groceries" Google Tasks list with the
// supplied item names. Body: { items: string[], partner?: "a"|"b" }.
// Creates the list if missing. Routes to the partner's own Google account.
router.post('/grocery', async (req, res) => {
  const partner = req.body?.partner === 'b' ? 'b' : 'a';
  if (!refreshTokenFor(partner)) {
    const envName = partner === 'b' ? 'GOOGLE_REFRESH_TOKEN_B' : 'GOOGLE_REFRESH_TOKEN';
    return res.status(400).json({ ok: false, error: 'TASKS_NOT_CONNECTED', detail: `${envName} not set` });
  }
  const items = Array.isArray(req.body?.items)
    ? req.body.items.map(s => String(s).trim()).filter(Boolean)
    : [];
  try {
    const client = getClient(partner);

    // Find (or create) the Groceries list
    const lists = (await client.tasklists.list({ maxResults: 50 })).data.items || [];
    let list = lists.find(l => (l.title || '').toLowerCase() === GROCERY_LIST_TITLE.toLowerCase());
    if (!list) {
      list = (await client.tasklists.insert({ requestBody: { title: GROCERY_LIST_TITLE } })).data;
    }

    // Clear whatever is already in it so we don't accumulate duplicates
    const existing = (await client.tasks.list({
      tasklist: list.id, showCompleted: true, showHidden: true, maxResults: 100,
    })).data.items || [];
    for (const t of existing) {
      await client.tasks.delete({ tasklist: list.id, task: t.id });
    }

    // Insert prepends to the top, so reverse to preserve display order
    let count = 0;
    for (const name of [...items].reverse()) {
      await client.tasks.insert({ tasklist: list.id, requestBody: { title: name } });
      count++;
    }

    res.json({ ok: true, count, listName: list.title });
  } catch (err) {
    if (isScopeError(err)) return res.status(403).json({ ok: false, error: 'TASKS_SCOPE_MISSING' });
    res.status(500).json({ ok: false, error: err.message });
  }
});

// PATCH /api/tasks/:taskId — mark complete or reopen
// Body: { listId, status?, partner? }   status defaults to 'completed'
// Routes to the partner's own Google account (defaults to Partner A).
router.patch('/:taskId', async (req, res) => {
  const { taskId } = req.params;
  const { listId, status = 'completed' } = req.body ?? {};
  const partner = req.body?.partner === 'b' ? 'b' : 'a';
  if (!listId) return res.status(400).json({ error: 'listId required' });
  try {
    const client = getClient(partner);
    await client.tasks.patch({
      tasklist:    listId,
      task:        taskId,
      requestBody: { status },
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

export default router;
