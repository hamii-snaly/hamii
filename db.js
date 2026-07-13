const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'chat.db'));
db.pragma('journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rooms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  created_by INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  username TEXT NOT NULL,
  content TEXT,
  file_path TEXT,
  file_name TEXT,
  file_type TEXT,
  created_at INTEGER NOT NULL,
  FOREIGN KEY(room_id) REFERENCES rooms(id)
);
`);

// Ensure a default "general" room exists
const generalRoom = db.prepare('SELECT * FROM rooms WHERE name = ?').get('general');
if (!generalRoom) {
  db.prepare('INSERT INTO rooms (name, created_by, created_at) VALUES (?, ?, ?)')
    .run('general', 0, Date.now());
}

module.exports = db;
