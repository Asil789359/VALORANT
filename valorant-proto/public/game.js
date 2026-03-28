const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const socket = io();

let playerId = null;
let myPlayer = {};
let remotePlayers = {};
let bullets = [];
let keys = {};
let mouse = { x: 0, y: 0, down: false };
let roomId = 'default';

const MAP_SIZE = 800;
const SPEED = 200; // Client prediction speed

document.getElementById('join').onclick = () => {
  roomId = document.getElementById('roomId').value || 'default';
  socket.emit('join', roomId);
};

socket.on('joined', (data) => {
  playerId = data.id;
  remotePlayers = data.players;
  bullets = data.bullets;
  myPlayer = remotePlayers[playerId];
});

socket.on('playerJoined', (p) => {
  remotePlayers[p.id] = p;
});

socket.on('playerLeft', (id) => {
  delete remotePlayers[id];
});

socket.on('state', (state) => {
  // Server reconciliation + interpolation
  Object.assign(remotePlayers, state.players);
  bullets = state.bullets;
  if (state.players[playerId]) {
    const serverPos = state.players[playerId];
    myPlayer.health = serverPos.health;
    myPlayer.score = serverPos.score;
    // Snap if desync > threshold
    if (Math.hypot(myPlayer.x - serverPos.x, myPlayer.y - serverPos.y) > 50) {
      myPlayer.x = serverPos.x;
      myPlayer.y = serverPos.y;
    }
  }
});

socket.on('correction', (corrected) => {
  myPlayer.x = corrected.x;
  myPlayer.y = corrected.y;
});

// Input
canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = e.clientX - rect.left;
  mouse.y = e.clientY - rect.top;
});

canvas.addEventListener('mousedown', () => mouse.down = true);
canvas.addEventListener('mouseup', () => mouse.down = false);

window.addEventListener('keydown', (e) => keys[e.key.toLowerCase()] = true);
window.addEventListener('keyup', (e) => keys[e.key.toLowerCase()] = false);

function update() {
  if (!playerId) return;

  // Prediction
  const dt = 16; // ~60fps
  if (keys['w']) myPlayer.y = Math.max(0, myPlayer.y - SPEED * dt / 1000);
  if (keys['s']) myPlayer.y = Math.min(MAP_SIZE, myPlayer.y + SPEED * dt / 1000);
  if (keys['a']) myPlayer.x = Math.max(0, myPlayer.x - SPEED * dt / 1000);
  if (keys['d']) myPlayer.x = Math.min(MAP_SIZE, myPlayer.x + SPEED * dt / 1000);

  myPlayer.angle = Math.atan2(mouse.y - 300, mouse.x - 400); // Center aim

  // Send input to server (low latency)
  socket.emit('input', {
    x: myPlayer.x,
    y: myPlayer.y,
    angle: myPlayer.angle,
    shoot: mouse.down,
    timestamp: Date.now()
  });

  document.getElementById('health').textContent = `Health: ${myPlayer.health}`;
  document.getElementById('score').textContent = `Score: ${myPlayer.score}`;
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#222';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Bullets
  ctx.fillStyle = 'yellow';
  bullets.forEach(b => {
    ctx.beginPath();
    ctx.arc(b.x, b.y, 3, 0, Math.PI * 2);
    ctx.fill();
  });

  // Remote players
  Object.entries(remotePlayers).forEach(([id, p]) => {
    if (id === playerId) return;
    ctx.save();
    ctx.translate(400, 300);
    ctx.rotate(p.angle);
    ctx.fillStyle = 'blue';
    ctx.fillRect(-10, -20, 20, 40);
    ctx.fillStyle = 'white';
    ctx.fillRect(-5, -25, 10, 10); // Head
    ctx.restore();

    ctx.fillStyle = 'white';
    ctx.font = '12px Arial';
    ctx.fillText(`${p.score}`, p.x - 400 + 10, p.y - 300 - 10);
  });

  // Local player (green)
  ctx.save();
  ctx.translate(400, 300); // Camera follow
  ctx.translate(-myPlayer.x, -myPlayer.y);
  ctx.translate(400, 300);
  ctx.rotate(myPlayer.angle);
  ctx.fillStyle = 'lime';
  ctx.fillRect(-10, -20, 20, 40);
  ctx.fillStyle = 'white';
  ctx.fillRect(-5, -25, 10, 10);
  ctx.restore();
}

function loop() {
  update();
  render();
  requestAnimationFrame(loop);
}
loop();
