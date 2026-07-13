let currentRoomId = null;
let currentUser = null;
let pendingFile = null;
const socket = io();

async function init() {
  const meRes = await fetch('/api/me');
  if (!meRes.ok) {
    window.location.href = '/';
    return;
  }
  currentUser = await meRes.json();
  document.getElementById('my-username').textContent = currentUser.username;

  await loadRooms();
}

async function loadRooms() {
  const res = await fetch('/api/rooms');
  const rooms = await res.json();
  const list = document.getElementById('room-list');
  list.innerHTML = '';
  rooms.forEach((room, i) => {
    const li = document.createElement('li');
    li.textContent = '# ' + room.name;
    li.dataset.roomId = room.id;
    li.addEventListener('click', () => selectRoom(room.id, room.name));
    list.appendChild(li);
    if (i === 0 && currentRoomId === null) selectRoom(room.id, room.name);
  });
}

async function selectRoom(roomId, roomName) {
  if (currentRoomId !== null) socket.emit('leaveRoom', currentRoomId);
  currentRoomId = roomId;
  document.getElementById('current-room-name').textContent = '# ' + roomName;

  document.querySelectorAll('#room-list li').forEach(li => {
    li.classList.toggle('active', Number(li.dataset.roomId) === roomId);
  });

  socket.emit('joinRoom', roomId);

  const res = await fetch(`/api/rooms/${roomId}/messages`);
  const messages = await res.json();
  const container = document.getElementById('messages');
  container.innerHTML = '';
  messages.forEach(renderMessage);
  container.scrollTop = container.scrollHeight;
}

function renderMessage(msg) {
  const container = document.getElementById('messages');
  const div = document.createElement('div');
  div.className = 'msg' + (msg.user_id === currentUser.id ? ' own' : '');

  const meta = document.createElement('div');
  meta.className = 'meta';
  meta.textContent = msg.username + ' · ' + new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const bubble = document.createElement('div');
  bubble.className = 'bubble';

  if (msg.content) {
    const p = document.createElement('div');
    p.textContent = msg.content;
    bubble.appendChild(p);
  }

  if (msg.file_path) {
    if (msg.file_type && msg.file_type.startsWith('image/')) {
      const img = document.createElement('img');
      img.src = msg.file_path;
      bubble.appendChild(img);
    } else {
      const a = document.createElement('a');
      a.href = msg.file_path;
      a.textContent = '📄 ' + (msg.file_name || 'file');
      a.className = 'file-link';
      a.target = '_blank';
      bubble.appendChild(a);
    }
  }

  div.appendChild(meta);
  div.appendChild(bubble);
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
}

socket.on('newMessage', (msg) => {
  if (msg.room_id === currentRoomId) renderMessage(msg);
});

document.getElementById('message-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = document.getElementById('message-input');
  const content = input.value.trim();
  if (!content && !pendingFile) return;

  let filePath = null, fileName = null, fileType = null;

  if (pendingFile) {
    const formData = new FormData();
    formData.append('file', pendingFile);
    const res = await fetch('/api/upload', { method: 'POST', body: formData });
    const data = await res.json();
    if (res.ok) {
      filePath = data.filePath;
      fileName = data.fileName;
      fileType = data.fileType;
    }
  }

  socket.emit('sendMessage', { roomId: currentRoomId, content, filePath, fileName, fileType });
  input.value = '';
  pendingFile = null;
  document.getElementById('file-preview').classList.add('hidden');
  document.getElementById('file-input').value = '';
});

document.getElementById('attach-btn').addEventListener('click', () => {
  document.getElementById('file-input').click();
});

document.getElementById('file-input').addEventListener('change', (e) => {
  pendingFile = e.target.files[0];
  const preview = document.getElementById('file-preview');
  if (pendingFile) {
    preview.textContent = 'Attached: ' + pendingFile.name;
    preview.classList.remove('hidden');
  }
});

document.getElementById('new-room-btn').addEventListener('click', async () => {
  const name = prompt('Room name:');
  if (!name) return;
  const res = await fetch('/api/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name })
  });
  if (res.ok) await loadRooms();
  else {
    const data = await res.json();
    alert(data.error);
  }
});

document.getElementById('logout-btn').addEventListener('click', async () => {
  await fetch('/api/logout', { method: 'POST' });
  window.location.href = '/';
});

init();
