import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  PIECES, initBoard, cloneBoard, pieceColor, pieceType,
  legalMoves, applyMove, isInCheck, hasAnyLegal,
  findKing, getMoveNotation, FILES, toAlg
} from './chess';
import './Board.css';

export default function Board({ socket, roomId, myColor, gameInfo, myName, opponentName, onRematch }) {
  const [board, setBoard] = useState(() => initBoard());
  const [turn, setTurn] = useState('w');
  const [selected, setSelected] = useState(null);
  const [possible, setPossible] = useState([]);
  const [lastMove, setLastMove] = useState(null);
  const [history, setHistory] = useState([]);
  const [capturedW, setCapturedW] = useState([]);
  const [capturedB, setCapturedB] = useState([]);
  const [status, setStatus] = useState('');
  const [promoState, setPromoState] = useState(null); // {fr,fc,tr,tc}
  const [gameOver, setGameOver] = useState(false);
  const [rematchOffered, setRematchOffered] = useState(false);
  const [rematchPending, setRematchPending] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const chatRef = useRef(null);
  const boardRef = useRef({ board, turn, lastMove });

  // Keep ref in sync for socket handler closures
  useEffect(() => { boardRef.current = { board, turn, lastMove }; }, [board, turn, lastMove]);

  const myColorChar = myColor === 'white' ? 'w' : 'b';
  const oppColorChar = myColor === 'white' ? 'b' : 'w';

  // Handle incoming opponent move
  useEffect(() => {
    if (!socket) return;

    socket.on('opponent_move', ({ move }) => {
      const { board: b, lastMove: lm } = boardRef.current;
      const nb = cloneBoard(b);
      const { fr, fc, tr, tc, promoTo } = move;
      const piece = nb[fr][fc];
      const captured = applyMove(nb, [fr, fc, tr, tc], promoTo || null);
      const newLM = [fr, fc, tr, tc];
      setBoard(nb);
      setLastMove(newLM);
      setTurn((t) => (t === 'w' ? 'b' : 'w'));
      if (captured) {
        const col = pieceColor(piece);
        if (col === 'w') setCapturedB((p) => [...p, captured]);
        else setCapturedW((p) => [...p, captured]);
      }
      addMoveLog(getMoveNotation(piece, fr, fc, tr, tc, captured, promoTo), pieceColor(piece));
      checkGameState(nb, myColorChar, newLM);
    });

    socket.on('opponent_disconnected', () => {
      setStatus('Opponent disconnected.');
      setGameOver(true);
    });

    socket.on('game_over', ({ result }) => setStatus(result));

    socket.on('rematch_offered', () => setRematchOffered(true));

    socket.on('rematch_start', () => {
      resetGame();
      onRematch();
    });

    socket.on('chat_message', ({ name, text }) => {
      setChatMessages((m) => [...m, { name, text }]);
    });

    return () => {
      socket.off('opponent_move');
      socket.off('opponent_disconnected');
      socket.off('game_over');
      socket.off('rematch_offered');
      socket.off('rematch_start');
      socket.off('chat_message');
    };
  }, [socket]); // eslint-disable-line

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [chatMessages]);

  function resetGame() {
    setBoard(initBoard());
    setTurn('w');
    setSelected(null);
    setPossible([]);
    setLastMove(null);
    setHistory([]);
    setCapturedW([]);
    setCapturedB([]);
    setStatus('');
    setGameOver(false);
    setPromoState(null);
    setRematchOffered(false);
    setRematchPending(false);
    setChatMessages([]);
  }

  const [moveLog, setMoveLog] = useState([]);

  function addMoveLog(notation, color) {
    setMoveLog((log) => [...log, { notation, color }]);
  }

  function checkGameState(b, currentTurnColor, lm) {
    const inCheck = isInCheck(b, currentTurnColor, lm);
    const hasLegal = hasAnyLegal(b, currentTurnColor, lm);
    if (!hasLegal) {
      const msg = inCheck
        ? `Checkmate — ${currentTurnColor === 'w' ? 'Black' : 'White'} wins!`
        : 'Stalemate — draw!';
      setStatus(msg);
      setGameOver(true);
      if (socket) socket.emit('game_over', { roomId, result: msg });
    } else if (inCheck) {
      setStatus('Check!');
    } else {
      setStatus('');
    }
  }

  function handleCellClick(r, c) {
    if (gameOver || promoState) return;
    if (turn !== myColorChar) return; // not your turn

    const p = board[r][c];

    if (selected) {
      const [sr, sc] = selected;
      const mv = possible.find((m) => m[0] === r && m[1] === c);
      if (mv) {
        const piece = board[sr][sc];
        const isPromo = pieceType(piece) === 'P' && (myColorChar === 'w' ? r === 0 : r === 7);
        if (isPromo) {
          setPromoState({ fr: sr, fc: sc, tr: r, tc: c });
          setSelected(null);
          setPossible([]);
          return;
        }
        executeMove(sr, sc, r, c, null, piece);
        return;
      }
      setSelected(null);
      setPossible([]);
    }

    if (p && pieceColor(p) === myColorChar) {
      setSelected([r, c]);
      setPossible(legalMoves(board, r, c, lastMove));
    }
  }

  function executeMove(fr, fc, tr, tc, promoTo, piece) {
    const nb = cloneBoard(board);
    const captured = applyMove(nb, [fr, fc, tr, tc], promoTo);
    const newLM = [fr, fc, tr, tc];

    setHistory((h) => [...h, { board: cloneBoard(board), turn, lastMove, capturedW: [...capturedW], capturedB: [...capturedB] }]);
    setBoard(nb);
    setLastMove(newLM);
    setTurn((t) => (t === 'w' ? 'b' : 'w'));
    setSelected(null);
    setPossible([]);

    if (captured) {
      if (myColorChar === 'w') setCapturedW((p) => [...p, captured]);
      else setCapturedB((p) => [...p, captured]);
    }

    addMoveLog(getMoveNotation(piece, fr, fc, tr, tc, captured, promoTo), myColorChar);

    if (socket) {
      socket.emit('move', { roomId, move: { fr, fc, tr, tc, promoTo } });
    }

    const oppColor = myColorChar === 'w' ? 'b' : 'w';
    checkGameState(nb, oppColor, newLM);
  }

  function handlePromotion(t) {
    if (!promoState) return;
    const { fr, fc, tr, tc } = promoState;
    const piece = board[fr][fc];
    setPromoState(null);
    executeMove(fr, fc, tr, tc, t, piece);
  }

  function sendChat(e) {
    e.preventDefault();
    if (!chatInput.trim() || !socket) return;
    socket.emit('chat_message', { roomId, text: chatInput.trim() });
    setChatInput('');
  }

  function offerRematch() {
    setRematchPending(true);
    if (socket) socket.emit('offer_rematch', { roomId });
  }

  function acceptRematch() {
    if (socket) socket.emit('accept_rematch', { roomId });
  }

  const isFlipped = myColor === 'black';
  const rows = isFlipped ? [0,1,2,3,4,5,6,7] : [7,6,5,4,3,2,1,0];
  const cols = isFlipped ? [7,6,5,4,3,2,1,0] : [0,1,2,3,4,5,6,7];

  const kingInCheck = isInCheck(board, turn, lastMove) ? findKing(board, turn) : null;

  const opName = myColor === 'white' ? (gameInfo?.black || opponentName || 'Opponent') : (gameInfo?.white || opponentName || 'Opponent');
  const meName = myColor === 'white' ? (gameInfo?.white || myName || 'You') : (gameInfo?.black || myName || 'You');

  return (
    <div className="game-layout">
      <div className="board-section">
        {/* Opponent info */}
        <div className="player-bar opp">
          <div className="player-avatar" style={{ background: myColor === 'white' ? '#2c2c2c' : '#f0d9b5' }}>
            {oppColorChar === 'w' ? '♔' : '♚'}
          </div>
          <div>
            <div className="player-name">{opName}</div>
            <div className="captured-row">
              {(myColor === 'white' ? capturedW : capturedB).map((p, i) => (
                <span key={i} className="cap-piece">{PIECES[p]}</span>
              ))}
            </div>
          </div>
          {turn === oppColorChar && !gameOver && <div className="turn-dot active" />}
        </div>

        {/* Board */}
        <div className="board-wrap">
          {promoState && (
            <div className="promo-overlay">
              <div className="promo-modal">
                <p>Promote pawn to:</p>
                <div className="promo-choices">
                  {['Q','R','B','N'].map((t) => (
                    <button key={t} className="promo-btn" onClick={() => handlePromotion(t)}>
                      {PIECES[myColorChar + t]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="board">
            {rows.map((r) =>
              cols.map((c) => {
                const piece = board[r][c];
                const isLight = (r + c) % 2 === 0;
                const isSel = selected && selected[0] === r && selected[1] === c;
                const isPoss = possible.some((m) => m[0] === r && m[1] === c);
                const isLast = lastMove && ((lastMove[0] === r && lastMove[1] === c) || (lastMove[2] === r && lastMove[3] === c));
                const isCheck = kingInCheck && kingInCheck[0] === r && kingInCheck[1] === c;

                let cls = `cell ${isLight ? 'light' : 'dark'}`;
                if (isSel) cls += ' selected';
                else if (isLast) cls += ' last-move';
                if (isCheck) cls += ' in-check';

                return (
                  <div key={`${r}-${c}`} className={cls} onClick={() => handleCellClick(r, c)}>
                    {isPoss && <div className={`move-dot ${piece ? 'capture-ring' : ''}`} />}
                    {piece && <span className="piece">{PIECES[piece]}</span>}
                    {/* Rank label on leftmost column */}
                    {c === (isFlipped ? 7 : 0) && <span className="rank-label">{8 - r}</span>}
                    {/* File label on bottom row */}
                    {r === (isFlipped ? 0 : 7) && <span className="file-label">{FILES[c]}</span>}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* My info */}
        <div className="player-bar me">
          <div className="player-avatar" style={{ background: myColor === 'white' ? '#f0d9b5' : '#2c2c2c', color: myColor === 'white' ? '#333' : '#eee' }}>
            {myColorChar === 'w' ? '♔' : '♚'}
          </div>
          <div>
            <div className="player-name">{meName} <span className="you-badge">You</span></div>
            <div className="captured-row">
              {(myColor === 'white' ? capturedB : capturedW).map((p, i) => (
                <span key={i} className="cap-piece">{PIECES[p]}</span>
              ))}
            </div>
          </div>
          {turn === myColorChar && !gameOver && <div className="turn-dot active" />}
        </div>

        {/* Status */}
        {status && (
          <div className={`status-bar ${gameOver ? 'game-over' : 'check'}`}>
            {status}
            {gameOver && !rematchPending && !rematchOffered && (
              <button className="btn-rematch" onClick={offerRematch}>Offer Rematch</button>
            )}
            {gameOver && rematchPending && <span className="waiting-rematch">Waiting for opponent…</span>}
            {gameOver && rematchOffered && (
              <button className="btn-rematch" onClick={acceptRematch}>Accept Rematch</button>
            )}
          </div>
        )}

        {/* Turn indicator */}
        {!gameOver && !status && (
          <div className="turn-bar">
            <div className="turn-chip" style={{ background: turn === 'w' ? '#f0d9b5' : '#2c2c2c', color: turn === 'w' ? '#333' : '#eee' }}>
              {turn === myColorChar ? "Your turn" : `${opName}'s turn`}
            </div>
          </div>
        )}
      </div>

      {/* Sidebar: move log + chat */}
      <div className="sidebar">
        <div className="move-log">
          <h3>Moves</h3>
          <div className="moves-grid">
            {moveLog.reduce((acc, entry, i) => {
              if (i % 2 === 0) acc.push([entry]);
              else acc[acc.length - 1].push(entry);
              return acc;
            }, []).map((pair, i) => (
              <div key={i} className="move-pair">
                <span className="move-num">{i + 1}.</span>
                <span className="move-w">{pair[0]?.notation}</span>
                <span className="move-b">{pair[1]?.notation || ''}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="chat">
          <h3>Chat</h3>
          <div className="chat-messages" ref={chatRef}>
            {chatMessages.map((m, i) => (
              <div key={i} className="chat-msg">
                <span className="chat-name">{m.name}:</span> {m.text}
              </div>
            ))}
            {chatMessages.length === 0 && <p className="chat-empty">No messages yet…</p>}
          </div>
          <form className="chat-form" onSubmit={sendChat}>
            <input
              className="chat-input"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Say something…"
              maxLength={200}
            />
            <button type="submit" className="chat-send">Send</button>
          </form>
        </div>
      </div>
    </div>
  );
}
