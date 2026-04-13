const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');

const app = express();
const server = http.createServer(app);

const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:3000';

const io = new Server(server, {
  cors: {
    origin: [CLIENT_URL, 'http://localhost:3000'],
    methods: ['GET', 'POST'],
  },
});

app.use(cors({ origin: [CLIENT_URL, 'http://localhost:3000'] }));
app.use(express.json());

// In-memory room store
// room: { id, players: [{socketId, color, name}], fen, moves, started, createdAt }
const rooms = new Map();

function createRoom(creatorSocketId, creatorName) {
  const id = uuidv4().slice(0, 8).toUpperCase();
  const room = {
    id,
    players: [{ socketId: creatorSocketId, color: 'white', name: creatorName || 'Player 1' }],
    moves: [],
    started: false,
    createdAt: Date.now(),
  };
  rooms.set(id, room);
  return room;
}

function cleanupOldRooms() {
  const ONE_HOUR = 60 * 60 * 1000;
  for (const [id, room] of rooms.entries()) {
    if (Date.now() - room.createdAt > ONE_HOUR) {
      rooms.delete(id);
    }
  }
}
setInterval(cleanupOldRooms, 10 * 60 * 1000);

// Health check
app.get('/', (req, res) => res.json({ status: 'ok', rooms: rooms.size }));

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  // Creator starts a new room
  socket.on('create_room', ({ name } = {}) => {
    const room = createRoom(socket.id, name);
    socket.join(room.id);
    socket.emit('room_created', {
      roomId: room.id,
      color: 'white',
      name: room.players[0].name,
    });
    console.log(`Room ${room.id} created by ${socket.id}`);
  });

  // Second player joins via link
  socket.on('join_room', ({ roomId, name } = {}) => {
    const room = rooms.get(roomId);

    if (!room) {
      socket.emit('error', { message: 'Room not found. The link may have expired.' });
      return;
    }
    if (room.started) {
      socket.emit('error', { message: 'Game already in progress.' });
      return;
    }
    if (room.players.length >= 2) {
      socket.emit('error', { message: 'Room is full.' });
      return;
    }

    room.players.push({ socketId: socket.id, color: 'black', name: name || 'Player 2' });
    room.started = true;
    socket.join(roomId);

    const [p1, p2] = room.players;

    // Tell the joiner their color and opponent name
    socket.emit('room_joined', {
      roomId,
      color: 'black',
      opponentName: p1.name,
    });

    // Tell the creator the game is starting
    io.to(p1.socketId).emit('opponent_joined', {
      opponentName: p2.name,
    });

    // Broadcast game_start to both
    io.to(roomId).emit('game_start', {
      white: p1.name,
      black: p2.name,
    });

    console.log(`Room ${roomId}: ${p1.name} (white) vs ${p2.name} (black)`);
  });

  // Relay a move to the opponent
  socket.on('move', ({ roomId, move }) => {
    const room = rooms.get(roomId);
    if (!room) return;

    // Verify sender is in the room
    const player = room.players.find((p) => p.socketId === socket.id);
    if (!player) return;

    room.moves.push({ color: player.color, move, ts: Date.now() });

    // Send to everyone else in the room (i.e. opponent)
    socket.to(roomId).emit('opponent_move', { move, color: player.color });
  });

  // Chat message relay
  socket.on('chat_message', ({ roomId, text }) => {
    const room = rooms.get(roomId);
    if (!room) return;
    const player = room.players.find((p) => p.socketId === socket.id);
    if (!player || !text || text.trim().length === 0) return;

    io.to(roomId).emit('chat_message', {
      name: player.name,
      color: player.color,
      text: text.trim().slice(0, 200),
    });
  });

  // Game over notification
  socket.on('game_over', ({ roomId, result }) => {
    const room = rooms.get(roomId);
    if (!room) return;
    io.to(roomId).emit('game_over', { result });
  });

  // Rematch offer
  socket.on('offer_rematch', ({ roomId }) => {
    socket.to(roomId).emit('rematch_offered');
  });

  socket.on('accept_rematch', ({ roomId }) => {
    const room = rooms.get(roomId);
    if (!room) return;
    // Swap colors
    room.players.forEach((p) => {
      p.color = p.color === 'white' ? 'black' : 'white';
    });
    room.moves = [];
    const [p1, p2] = room.players;
    io.to(roomId).emit('rematch_start', {
      white: room.players.find((p) => p.color === 'white').name,
      black: room.players.find((p) => p.color === 'black').name,
    });
    // Tell each player their new color
    room.players.forEach((p) => {
      io.to(p.socketId).emit('your_color', { color: p.color });
    });
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
    for (const [roomId, room] of rooms.entries()) {
      const idx = room.players.findIndex((p) => p.socketId === socket.id);
      if (idx !== -1) {
        const name = room.players[idx].name;
        socket.to(roomId).emit('opponent_disconnected', { name });
        // Keep room alive for 60s in case they reconnect
        setTimeout(() => {
          const r = rooms.get(roomId);
          if (r && !r.players.some((p) => p.socketId !== socket.id)) {
            rooms.delete(roomId);
          }
        }, 60000);
        break;
      }
    }
  });
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`Chess server running on port ${PORT}`);
});
