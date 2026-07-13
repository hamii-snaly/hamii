const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { Server } = require('socket.io');
const db = require('./db');

const PORT = process.env.PORT || 3000;
// Set this in your environment to control who can register an account.
// Only people who know this code can create an account on your chat app.
const INVITE_CODE = process.env.INVITE_CODE || 'changeme';
const SESSION_SECRET = process.env.SESSION_SECRET || 'change-this-secret-in-production';

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const uploadsDir = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const sessionMiddleware = session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 24 * 30 } // 30 days
});
app.use(sessionMiddleware);

// Share session with socket.io
io.engine.use(sessionMiddleware);

function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: 'Not logged in' });
  next();
}

// ---------- File uploads ----------
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, unique + path.extname(file.originalname));
  }
});
const upload = multer({ storage, limits: { fileSize: 15 * 1024 * 1024 } }); // 15MB max

// ---------- Auth routes ----------
app.post('/api/register', (req, res) => {
  const { username, password, inviteCode } = req.body;
  if (!username || !password || !inviteCode) {
    return res.status(400).json({ error: 'Missing fields' });
  }
  if (inviteCode !== INVITE_CODE) {
    return res.status(403).json({ error: 'Invalid invite code' });
  }
  if (username.length < 3 || password.length < 6) {
    return res.status(400).json({ error: 'Username must be 3+ chars, password 6+ chars' });
  }
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existing) return res.status(409).json({ error: 'Username taken' });

  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)')
    .run(username, hash, Date.now());

  req.session.userId = info.lastInsertRowid;
  req.session.username = username;
  res.json({ id: info.lastInsertRowid, username });
});

app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid username or password' });
  }
  req.session.userId = user.id;
  req.session.username = user.username;
  res.json({ id: user.id, username: user.username });
});

app.post('/api/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.get('/api/me', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not logged in' });
  res.json({ id: req.session.userId, username: req.session.username });
});

// ---------- Rooms ----------
app.get('/api/rooms', requireAuth, (req, res) => {
  const rooms = db.prepare('SELECT id, name FROM rooms ORDER BY name').all();
  res.json(rooms);
});

app.post('/api/rooms', requireAuth, (req, res) => {
  const { name } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: 'Room name required' });
  const clean = name.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-').slice(0, 30);
  try {
    const info = db.prepare('INSERT INTO rooms (name, created_by, created_at) VALUES (?, ?, ?)')
      .run(clean, req.session.userId, Date.now());
    res.json({ id: info.lastInsertRowid, name: clean });
  } catch (e) {
    res.status(409).json({ error: 'Room already exists' });
  }
});

app.get('/api/rooms/:id/messages', requireAuth, (req, res) => {
  const messages = db.prepare(
    'SELECT * FROM messages WHERE room_id = ? ORDER BY id ASC LIMIT 200'
  ).all(req.params.id);
  res.json(messages);
});

// ---------- File upload endpoint ----------
app.post('/api/upload', requireAuth, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  res.json({
    filePath: '/uploads/' + req.file.filename,
    fileName: req.file.originalname,
    fileType: req.file.mimetype
  });
});

// ---------- Socket.io real-time messaging ----------
io.on('connection', (socket) => {
  const session = socket.request.session;
  if (!session || !session.userId) {
    socket.disconnect();
    return;
  }

  socket.on('joinRoom', (roomId) => {
    socket.join('room-' + roomId);
  });

  socket.on('leaveRoom', (roomId) => {
    socket.leave('room-' + roomId);
  });

  socket.on('sendMessage', (data) => {
    const { roomId, content, filePath, fileName, fileType } = data;
    if (!roomId || (!content && !filePath)) return;

    const info = db.prepare(
      `INSERT INTO messages (room_id, user_id, username, content, file_path, file_name, file_type, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      roomId,
      session.userId,
      session.username,
      content || null,
      filePath || null,
      fileName || null,
      fileType || null,
      Date.now()
    );

    const message = {
      id: info.lastInsertRowid,
      room_id: roomId,
      user_id: session.userId,
      username: session.username,
      content: content || null,
      file_path: filePath || null,
      file_name: fileName || null,
      file_type: fileType || null,
      created_at: Date.now()
    };

    io.to('room-' + roomId).emit('newMessage', message);
  });
});

server.listen(PORT, () => {
  console.log(`Chat app running on http://localhost:${PORT}`);
  console.log(`Invite code for registration: ${INVITE_CODE}`);
});
