import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const DEPARTMENTS = [
  'Unassigned',
  'Public Works',
  'Sanitation',
  'Parks & Grounds',
  'Street Lighting',
  'Code Enforcement'
];

export const CATEGORIES = [
  'Pothole / Street Repair',
  'Streetlight Outage',
  'Missed Trash Pickup',
  'Graffiti Removal',
  'Park Maintenance',
  'Sidewalk Hazard',
  'Storm Drain Clog'
];

export const STATUSES = ['open', 'assigned', 'in_progress', 'resolved', 'closed'];
export const PRIORITIES = ['low', 'normal', 'high', 'urgent'];

export function createDatabase(dbPath = ':memory:') {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS service_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      location TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'normal',
      status TEXT NOT NULL DEFAULT 'open',
      department TEXT NOT NULL DEFAULT 'Unassigned',
      reporter_name TEXT DEFAULT '',
      reporter_email TEXT DEFAULT '',
      staff_notes TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  const countRow = db.prepare('SELECT COUNT(*) AS count FROM service_requests').get();
  if (countRow.count === 0) {
    seedRequests(db);
  }

  return db;
}

function seedRequests(db) {
  const now = new Date().toISOString();
  const insert = db.prepare(`
    INSERT INTO service_requests (
      ticket_id, category, title, description, location,
      priority, status, department, reporter_name, reporter_email,
      staff_notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const samples = [
    [
      'VD-2026-0001',
      'Pothole / Street Repair',
      'Deep pothole near crosswalk',
      'Eastbound lane has a 14-inch pothole just before the pedestrian signal.',
      '420 Maplewood Ave',
      'high',
      'in_progress',
      'Public Works',
      'Jordan Rivera',
      'jordan.rivera@example.org',
      'Patch crew scheduled for morning route.',
      now,
      now
    ],
    [
      'VD-2026-0002',
      'Streetlight Outage',
      'Corner street lamp dark for three nights',
      'LED fixture on pole #44 is completely out at the intersection.',
      'Cedar St & 4th Ave',
      'normal',
      'assigned',
      'Street Lighting',
      'Taylor Brooks',
      'taylor.brooks@example.org',
      'Assigned to District 2 electrical crew.',
      now,
      now
    ],
    [
      'VD-2026-0003',
      'Missed Trash Pickup',
      'Curbside recycling bin missed on regular route',
      'Bins were placed out at 6:30 AM and skipped on the south side of the block.',
      '118 Oakridge Terrace',
      'normal',
      'open',
      'Sanitation',
      'Morgan Patel',
      'morgan.patel@example.org',
      '',
      now,
      now
    ],
    [
      'VD-2026-0004',
      'Park Maintenance',
      'Broken picnic bench slat at north shelter',
      'Middle wooden plank is cracked near the playground entrance.',
      'Riverbend Park - North Shelter',
      'low',
      'resolved',
      'Parks & Grounds',
      'Alex Chen',
      'alex.chen@example.org',
      'Replaced bench board and inspected adjacent tables.',
      now,
      now
    ]
  ];

  for (const row of samples) {
    insert.run(...row);
  }
}

export function generateTicketId(db) {
  const year = new Date().getUTCFullYear();
  const row = db.prepare('SELECT MAX(id) AS maxId FROM service_requests').get();
  const next = (row?.maxId || 0) + 1;
  return `VD-${year}-${String(next).padStart(4, '0')}`;
}
