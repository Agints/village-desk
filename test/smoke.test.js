import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';

function startServer() {
  const app = createApp({ dbPath: ':memory:' });
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise((done) => {
            app.locals.db.close();
            server.close(done);
          })
      });
    });
  });
}

test('GET /health returns ok status and connected db', async () => {
  const ctx = await startServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'village-desk-lite');
    assert.equal(body.db, 'connected');
  } finally {
    await ctx.close();
  }
});

test('Resident intake, ticket tracking, department assignment, and CSV export flow', async () => {
  const ctx = await startServer();
  try {
    // 1. Create a new 3-1-1 service request
    const createRes = await fetch(`${ctx.baseUrl}/api/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: 'Sidewalk Hazard',
        title: 'Raised concrete panel by library',
        description: 'Tree roots lifted a sidewalk slab by two inches.',
        location: '300 Civic Way',
        priority: 'high',
        reporter_name: 'Samira Ellis'
      })
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.match(created.ticket_id, /^VD-\d{4}-\d{4}$/);
    assert.equal(created.status, 'open');
    assert.equal(created.department, 'Unassigned');

    // 2. Track the ticket publicly
    const trackRes = await fetch(`${ctx.baseUrl}/api/requests/${created.ticket_id}`);
    assert.equal(trackRes.status, 200);
    const tracked = await trackRes.json();
    assert.equal(tracked.title, 'Raised concrete panel by library');

    // 3. Assign to Public Works and update status
    const patchRes = await fetch(`${ctx.baseUrl}/api/requests/${created.ticket_id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        department: 'Public Works',
        status: 'in_progress',
        staff_notes: 'Inspector dispatched.'
      })
    });
    assert.equal(patchRes.status, 200);
    const updated = await patchRes.json();
    assert.equal(updated.department, 'Public Works');
    assert.equal(updated.status, 'in_progress');
    assert.equal(updated.staff_notes, 'Inspector dispatched.');

    // 4. Export CSV
    const csvRes = await fetch(`${ctx.baseUrl}/api/requests.csv`);
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.headers.get('content-type'), /text\/csv/);
    const csvText = await csvRes.text();
    assert.match(csvText, /ticket_id,category,title/);
    assert.ok(csvText.includes(created.ticket_id));

    // 5. Serve UI shell
    const uiRes = await fetch(`${ctx.baseUrl}/`);
    assert.equal(uiRes.status, 200);
    const html = await uiRes.text();
    assert.ok(html.includes('Village Desk Lite'));
  } finally {
    await ctx.close();
  }
});
