import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import Board from './Board';
import './App.css';

const SERVER_URL = process.env.REACT_APP_SERVER_URL || 'http://localhost:4000';

export default function App() {
  const [screen, setScreen] = useState('lobby'); // lobby | waiting | game
  const [playerName, setPlayerName] = useState('');
  const [roomId, setRoomId] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [myColor, setMyColor] = useState('white');
  const [gameInfo, setGameInfo] = useState(null);
  const [error, setError] = useState('');
  const [opponentName, setOpponentName] = useState('');
  const socketRef = useRef(null);

  // Auto-detect room ID from URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const rid = params.get('room');
    if (rid) setJoinCode(rid.toUpperCase());
  }, []);

  function connect() {
    if (socketRef.current) return socketRef.current;
    const socket = io(SERVER_URL, { transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    socket.on('error', ({ message }) => {
      setError(message);
      setScreen('lobby');
    });

    socket.on('room_created', ({ roomId: id, color }) => {
      setRoomId(id);
      setMyColor(color);
      setScreen('waiting');
      // Update URL so user can copy it
      window.history.replaceState(null, '', `?room=${id}`);
    });

    socket.on('opponent_joined', ({ opponentName: name }) => {
      setOpponentName(name);
    });

    socket.on('game_start', (info) => {
      setGameInfo(info);
      setScreen('game');
    });

    socket.on('room_joined', ({ color, opponentName: name }) => {
      setMyColor(color);
      setOpponentName(name);
    });

    socket.on('rematch_start', (info) => {
      setGameInfo(info);
      setScreen('game');
    });

    socket.on('your_color', ({ color }) => {
      setMyColor(color);
    });

    return socket;
  }

  function handleCreate() {
    if (!playerName.trim()) { setError('Please enter your name'); return; }
    setError('');
    const socket = connect();
    socket.emit('create_room', { name: playerName.trim() });
  }

  function handleJoin() {
    if (!playerName.trim()) { setError('Please enter your name'); return; }
    if (!joinCode.trim()) { setError('Please enter a room code'); return; }
    setError('');
    const socket = connect();
    socket.emit('join_room', { roomId: joinCode.trim().toUpperCase(), name: playerName.trim() });
  }

  const shareUrl = roomId ? `${window.location.origin}?room=${roomId}` : '';

  return (
    <div className="app">
      <header className="site-header">
        <span className="logo">♞ Chess</span>
      </header>

      {screen === 'lobby' && (
        <div className="lobby">
          <h1>Play Chess Online</h1>
          <p className="subtitle">Create a game and share the link, or join a friend's game.</p>

          {joinCode && <p className="auto-join-hint">Room <strong>{joinCode}</strong> detected — enter your name and click Join.</p>}

          <div className="card">
            <input
              className="input"
              placeholder="Your name"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (joinCode ? handleJoin() : handleCreate())}
              maxLength={20}
            />
            {error && <p className="error">{error}</p>}
            <div className="btn-row">
              <button className="btn btn-primary" onClick={handleCreate}>Create Game</button>
              <span className="divider">or</span>
              <input
                className="input code-input"
                placeholder="Room code"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                maxLength={8}
              />
              <button className="btn btn-secondary" onClick={handleJoin}>Join</button>
            </div>
          </div>
        </div>
      )}

      {screen === 'waiting' && (
        <div className="lobby">
          <h1>Waiting for opponent…</h1>
          <p className="subtitle">Share this link with your opponent:</p>
          <div className="share-box">
            <span className="share-url">{shareUrl}</span>
            <button className="btn btn-copy" onClick={() => { navigator.clipboard.writeText(shareUrl); }}>Copy link</button>
          </div>
          <p className="room-code-label">Room code: <strong>{roomId}</strong></p>
          <div className="spinner" />
        </div>
      )}

      {screen === 'game' && (
        <Board
          socket={socketRef.current}
          roomId={roomId}
          myColor={myColor}
          gameInfo={gameInfo}
          myName={playerName}
          opponentName={opponentName}
          onRematch={() => setScreen('game')}
        />
      )}
    </div>
  );
}
