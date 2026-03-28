const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(express.static('public'));

const MAX_SPEED = 200; // pixels/sec - anti-cheat threshold
const TICK_RATE = 60; // 60Hz server tick
const MAP_SIZE = 800;

let rooms = {}; // {roomId: {players: {}, bullets: [], state: {}}}

function validateMove(player, input) {
  const dx = input.x - player.x;
  const dy = input.y - player.y;
  const dist = Math.sqrt(dx*dx + dy*dy);
  const dt = input.timestamp - player.lastUpdate;
  return dist <= MAX_SPEED * (dt / 1000); // Speed check
}

function createPlayer(id) {
  return {
    id,
    x: Math.random() * MAP_SIZE,
    y: Math.random() * MAP_SIZE,
    health: 100,
    angle: 0,
    lastUpdate: Date.now(),
    score: 0
  };
}

io.on('connection', (socket) => {
  socket.on('join', (roomId) => {
    if (!rooms[roomId]) {
      rooms[roomId] = { players: {}, bullets: [], lastTick: Date.now() };
    }
    socket.join(roomId);
    rooms[roomId].players[socket.id] = createPlayer(socket.id);
    socket.emit('joined', { id: socket.id, players: rooms[roomId].players, bullets: rooms[roomId].bullets });
    socket.to(roomId).emit('playerJoined', rooms[roomId].players[socket.id]);
  });

  socket.on('input', (data) => { // {x, y, shoot: bool, timestamp}
    const roomId = Array.from(socket.rooms)[1];
    if (!roomId || !rooms[roomId] || !rooms[roomId].players[socket.id]) return;

    const player = rooms[roomId].players[socket.id];
    if (!validateMove(player, data)) {
      socket.emit('correction', player); // Anti-cheat reconciliation
      return;
    }

    player.x = data.x;
    player.y = data.y;
    player.angle = data.angle;
    player.lastUpdate = data.timestamp;

    if (data.shoot) {
      rooms[roomId].bullets.push({
        x: player.x,
        y: player.y,
        vx: Math.cos(player.angle) * 500,
        vy: Math.sin(player.angle) * 500,
        owner: socket.id,
        life: 2000
      });
    }
  });

  socket.on('disconnect', () => {
    for (let roomId in rooms) {
      if (rooms[roomId].players[socket.id]) {
        delete rooms[roomId].players[socket.id];
        io.to(roomId).emit('playerLeft', socket.id);
        if (Object.keys(rooms[roomId].players).length === 0) {
          delete rooms[roomId];
        }
        break;
      }
    }
  });
});

// Server tick loop for physics/sync
setInterval(() => {
  for (let roomId in rooms) {
    const room = rooms[roomId];
    // Bullet physics + collision
    for (let i = room.bullets.length - 1; i >= 0; i--) {
      const b = room.bullets[i];
      b.x += b.vx / TICK_RATE;
      b.y += b.vy / TICK_RATE;
      b.life -= 1000 / TICK_RATE;

      if (b.life <= 0 || b.x < 0 || b.x > MAP_SIZE || b.y < 0 || b.y > MAP_SIZE) {
        room.bullets.splice(i, 1);
        continue;
      }

      // Hit detection
      for (let id in room.players) {
        const p = room.players[id];
        if (id !== b.owner && Math.hypot(b.x - p.x, b.y - p.y) < 20) {
          p.health -= 25;
          if (p.health <= 0) {
            p.health = 100;
            p.x = Math.random() * MAP_SIZE;
            p.y = Math.random() * MAP_SIZE;
            room.players[b.owner].score++;
          }
          room.bullets.splice(i, 1);
          break;
        }
      }
    }

    io.to(roomId).emit('state', {
      players: room.players,
      bullets: room.bullets,
      timestamp: Date.now()
    });
  }
}, 1000 / TICK_RATE);

server.listen(3000, () => console.log('Server on http://localhost:3000'));
