import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CATEGORIES,
  DEPARTMENTS,
  PRIORITIES,
  STATUSES,
  createDatabase,
  generateTicketId
} from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '../public');

function csvEscape(value) {
  const str = String(value ?? '');
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function createApp({ dbPath = process.env.DB_PATH || ':memory:' } = {}) {
  const app = express();
  const db = createDatabase(dbPath);
  const startedAt = Date.now();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));
  app.use(express.static(PUBLIC_DIR));

  app.get('/health', (_req, res) => {
    const check = db.prepare('SELECT 1 AS ok').get();
    res.json({
      status: check?.ok === 1 ? 'ok' : 'degraded',
      service: 'village-desk-lite',
      version: '1.0.0',
      db: check?.ok === 1 ? 'connected' : 'error',
      uptime_seconds: Math.floor((Date.now() - startedAt) / 1000)
    });
  });

  app.get('/api/meta', (_req, res) => {
    res.json({
      categories: CATEGORIES,
      departments: DEPARTMENTS,
      statuses: STATUSES,
      priorities: PRIORITIES
    });
  });

  app.get('/api/requests', (req, res) => {
    const { status, department, q } = req.query;
    const clauses = [];
    const params = [];

    if (status && STATUSES.includes(String(status))) {
      clauses.push('status = ?');
      params.push(String(status));
    }
    if (department && DEPARTMENTS.includes(String(department))) {
      clauses.push('department = ?');
      params.push(String(department));
    }
    if (q && String(q).trim()) {
      const like = `%${String(q).trim()}%`;
      clauses.push('(ticket_id LIKE ? OR title LIKE ? OR location LIKE ? OR category LIKE ?)');
      params.push(like, like, like, like);
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = db
      .prepare(`SELECT * FROM service_requests ${where} ORDER BY id DESC`)
      .all(...params);

    const summary = db
      .prepare(`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open_count,
          SUM(CASE WHEN status IN ('assigned', 'in_progress') THEN 1 ELSE 0 END) AS active_count,
          SUM(CASE WHEN status IN ('resolved', 'closed') THEN 1 ELSE 0 END) AS resolved_count
        FROM service_requests
      `)
      .get();

    res.json({ requests: rows, summary });
  });

  app.get('/api/requests.csv', (_req, res) => {
    const rows = db.prepare('SELECT * FROM service_requests ORDER BY id DESC').all();
    const headers = [
      'ticket_id',
      'category',
      'title',
      'description',
      'location',
      'priority',
      'status',
      'department',
      'reporter_name',
      'staff_notes',
      'created_at',
      'updated_at'
    ];

    const lines = [headers.join(',')];
    for (const row of rows) {
      lines.push(headers.map((key) => csvEscape(row[key])).join(','));
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="village-desk-requests.csv"');
    res.send(lines.join('\n') + '\n');
  });

  app.get('/api/requests/:ticketId', (req, res) => {
    const ticketId = String(req.params.ticketId || '').trim().toUpperCase();
    const row = db
      .prepare('SELECT * FROM service_requests WHERE UPPER(ticket_id) = ?')
      .get(ticketId);

    if (!row) {
      return res.status(404).json({ error: 'Service request not found' });
    }
    return res.json(row);
  });

  app.post('/api/requests', (req, res) => {
    const {
      category,
      title,
      description,
      location,
      priority = 'normal',
      department = 'Unassigned',
      reporter_name = '',
      reporter_email = ''
    } = req.body || {};

    if (!category || !CATEGORIES.includes(category)) {
      return res.status(400).json({ error: 'Valid category is required' });
    }
    if (!title || String(title).trim().length < 3) {
      return res.status(400).json({ error: 'Title must be at least 3 characters' });
    }
    if (!description || String(description).trim().length < 5) {
      return res.status(400).json({ error: 'Description must be at least 5 characters' });
    }
    if (!location || String(location).trim().length < 3) {
      return res.status(400).json({ error: 'Location is required' });
    }

    const safePriority = PRIORITIES.includes(priority) ? priority : 'normal';
    const safeDepartment = DEPARTMENTS.includes(department) ? department : 'Unassigned';
    const status = safeDepartment === 'Unassigned' ? 'open' : 'assigned';
    const now = new Date().toISOString();
    const ticketId = generateTicketId(db);

    db.prepare(`
      INSERT INTO service_requests (
        ticket_id, category, title, description, location,
        priority, status, department, reporter_name, reporter_email,
        staff_notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)
    `).run(
      ticketId,
      category,
      String(title).trim(),
      String(description).trim(),
      String(location).trim(),
      safePriority,
      status,
      safeDepartment,
      String(reporter_name || '').trim(),
      String(reporter_email || '').trim(),
      now,
      now
    );

    const created = db
      .prepare('SELECT * FROM service_requests WHERE ticket_id = ?')
      .get(ticketId);

    return res.status(201).json(created);
  });

  app.patch('/api/requests/:ticketId', (req, res) => {
    const ticketId = String(req.params.ticketId || '').trim().toUpperCase();
    const existing = db
      .prepare('SELECT * FROM service_requests WHERE UPPER(ticket_id) = ?')
      .get(ticketId);

    if (!existing) {
      return res.status(404).json({ error: 'Service request not found' });
    }

    const { department, status, priority, staff_notes } = req.body || {};

    const nextDepartment =
      department !== undefined
        ? DEPARTMENTS.includes(department)
          ? department
          : null
        : existing.department;

    if (nextDepartment === null) {
      return res.status(400).json({ error: 'Invalid department' });
    }

    const nextStatus =
      status !== undefined
        ? STATUSES.includes(status)
          ? status
          : null
        : existing.status;

    if (nextStatus === null) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const nextPriority =
      priority !== undefined
        ? PRIORITIES.includes(priority)
          ? priority
          : null
        : existing.priority;

    if (nextPriority === null) {
      return res.status(400).json({ error: 'Invalid priority' });
    }

    const nextNotes =
      staff_notes !== undefined ? String(staff_notes).trim() : existing.staff_notes;
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE service_requests
      SET department = ?, status = ?, priority = ?, staff_notes = ?, updated_at = ?
      WHERE id = ?
    `).run(nextDepartment, nextStatus, nextPriority, nextNotes, now, existing.id);

    const updated = db
      .prepare('SELECT * FROM service_requests WHERE id = ?')
      .get(existing.id);

    return res.json(updated);
  });

  app.locals.db = db;
  return app;
}
