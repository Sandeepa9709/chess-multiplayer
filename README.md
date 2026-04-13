# ♞ Chess Multiplayer

A real-time multiplayer chess game. The creator shares a link — anyone with the link can join and play.

## Features
- Full chess rules (castling, en passant, pawn promotion, check/checkmate, stalemate)
- Shareable room links — just send the URL to your opponent
- Real-time move sync via WebSockets (Socket.io)
- In-game chat
- Rematch with color swap
- Move log (algebraic notation)

---

## Project Structure

```
chess-multiplayer/
├── server/          ← Node.js + Express + Socket.io backend
│   ├── index.js
│   └── package.json
└── client/          ← React frontend
    ├── src/
    │   ├── App.js       (lobby, routing, socket connection)
    │   ├── Board.js     (game UI + socket events)
    │   ├── chess.js     (pure chess engine — no dependencies)
    │   ├── App.css
    │   └── Board.css
    └── package.json
```

---

## Running Locally

### 1. Start the server
```bash
cd server
npm install
npm run dev        # uses nodemon for auto-restart
# Server runs on http://localhost:4000
```

### 2. Start the client
```bash
cd client
npm install
npm start
# React app runs on http://localhost:3000
```

Open two browser tabs to `http://localhost:3000`.  
In tab 1: enter a name → **Create Game** → copy the link.  
In tab 2: paste the link → enter a name → **Join**.

---

## Deploying to Production

### Backend → Render.com (free tier)

1. Push the `server/` folder to a GitHub repository
2. Go to [render.com](https://render.com) → **New Web Service**
3. Connect your repo, set:
   - **Build command:** `npm install`
   - **Start command:** `node index.js`
   - **Environment variable:** `CLIENT_URL` = your frontend URL (see below)
4. Deploy — you'll get a URL like `https://chess-server-xxxx.onrender.com`

### Frontend → Vercel or Netlify (free)

1. In `client/`, create a `.env` file:
   ```
   REACT_APP_SERVER_URL=https://chess-server-xxxx.onrender.com
   ```
2. Build: `npm run build`
3. Deploy the `build/` folder to [Vercel](https://vercel.com) or [Netlify](https://netlify.com)

**Important:** Set the `REACT_APP_SERVER_URL` environment variable in your hosting dashboard too (not just the local `.env` file).

### Alternative: Railway.app (backend + frontend together)

Railway supports monorepos. You can deploy both server and client from the same repo with two services.

---

## Environment Variables

| Variable | Where | Description |
|----------|-------|-------------|
| `PORT` | server | Port to listen on (default: 4000) |
| `CLIENT_URL` | server | Frontend URL for CORS (e.g. `https://mychess.vercel.app`) |
| `REACT_APP_SERVER_URL` | client | Backend WebSocket URL |

---

## How It Works

1. Player 1 clicks **Create Game** → server creates a room with a random 8-char ID → URL updates to `?room=ROOMID`
2. Player 1 shares the URL with Player 2
3. Player 2 opens the link → name is pre-filled with the room code → clicks **Join**
4. Server matches them into the room, assigns White/Black, emits `game_start`
5. Every move is sent to the server via `socket.emit('move', ...)` and relayed to the opponent
6. Rematch swaps colors and resets the board
