// chess.js — complete chess rules engine

export const PIECES = {
  wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
  bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟',
};

export const pieceColor = (p) => (p ? p[0] : null);
export const pieceType = (p) => (p ? p[1] : null);
export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
export const toAlg = (r, c) => FILES[c] + (8 - r);

export function initBoard() {
  const back = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
  return Array.from({ length: 8 }, (_, r) =>
    Array.from({ length: 8 }, (_, c) => {
      if (r === 0) return 'b' + back[c];
      if (r === 1) return 'bP';
      if (r === 6) return 'wP';
      if (r === 7) return 'w' + back[c];
      return null;
    })
  );
}

export function cloneBoard(b) {
  return b.map((r) => r.slice());
}

export function findKing(b, color) {
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++)
      if (b[r][c] === color + 'K') return [r, c];
  return null;
}

export function isSquareAttacked(b, r, c, byColor, lastMove) {
  for (let fr = 0; fr < 8; fr++)
    for (let fc = 0; fc < 8; fc++) {
      const p = b[fr][fc];
      if (!p || pieceColor(p) !== byColor) continue;
      const moves = rawMoves(b, fr, fc, lastMove, true);
      if (moves.some((m) => m[0] === r && m[1] === c)) return true;
    }
  return false;
}

export function isInCheck(b, color, lastMove) {
  const k = findKing(b, color);
  if (!k) return false;
  return isSquareAttacked(b, k[0], k[1], color === 'w' ? 'b' : 'w', lastMove);
}

export function rawMoves(b, r, c, lastMove, attackOnly = false) {
  const p = b[r][c];
  if (!p) return [];
  const col = pieceColor(p), type = pieceType(p);
  const moves = [];
  const inBounds = (nr, nc) => nr >= 0 && nr < 8 && nc >= 0 && nc < 8;
  const add = (nr, nc) => { if (inBounds(nr, nc)) moves.push([nr, nc]); };

  if (type === 'P') {
    const dir = col === 'w' ? -1 : 1;
    const start = col === 'w' ? 6 : 1;
    if (!attackOnly) {
      if (inBounds(r + dir, c) && !b[r + dir][c]) {
        add(r + dir, c);
        if (r === start && !b[r + dir][c] && !b[r + 2 * dir][c]) add(r + 2 * dir, c);
      }
    }
    for (const dc of [-1, 1]) {
      const nr = r + dir, nc = c + dc;
      if (inBounds(nr, nc) && (attackOnly || (b[nr][nc] && pieceColor(b[nr][nc]) !== col))) add(nr, nc);
    }
    // En passant
    if (!attackOnly && lastMove) {
      const [lr, lc, tr, tc] = lastMove;
      const epRow = col === 'w' ? 3 : 4;
      if (r === epRow && b[tr][tc] && pieceType(b[tr][tc]) === 'P' && Math.abs(lr - tr) === 2) {
        if (tc === c - 1) add(r + dir, c - 1);
        if (tc === c + 1) add(r + dir, c + 1);
      }
    }
  } else if (type === 'N') {
    for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
      const nr = r + dr, nc = c + dc;
      if (inBounds(nr, nc) && (!b[nr][nc] || pieceColor(b[nr][nc]) !== col)) add(nr, nc);
    }
  } else if (type === 'K') {
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nr = r + dr, nc = c + dc;
        if (inBounds(nr, nc) && (!b[nr][nc] || pieceColor(b[nr][nc]) !== col)) add(nr, nc);
      }
    if (!attackOnly) {
      const row = col === 'w' ? 7 : 0;
      if (r === row && c === 4) {
        const opp = col === 'w' ? 'b' : 'w';
        // Kingside
        if (!b[row][5] && !b[row][6] && b[row][7] === col + 'R' && !isSquareAttacked(b, row, 4, opp, lastMove) && !isSquareAttacked(b, row, 5, opp, lastMove)) add(row, 6);
        // Queenside
        if (!b[row][3] && !b[row][2] && !b[row][1] && b[row][0] === col + 'R' && !isSquareAttacked(b, row, 4, opp, lastMove) && !isSquareAttacked(b, row, 3, opp, lastMove)) add(row, 2);
      }
    }
  } else {
    const dirs =
      type === 'R' ? [[0,1],[0,-1],[1,0],[-1,0]] :
      type === 'B' ? [[1,1],[1,-1],[-1,1],[-1,-1]] :
      [[0,1],[0,-1],[1,0],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]];
    for (const [dr, dc] of dirs) {
      let nr = r + dr, nc = c + dc;
      while (inBounds(nr, nc)) {
        if (b[nr][nc]) {
          if (pieceColor(b[nr][nc]) !== col) add(nr, nc);
          break;
        }
        add(nr, nc);
        nr += dr; nc += dc;
      }
    }
  }
  return moves;
}

export function legalMoves(b, r, c, lastMove) {
  const col = pieceColor(b[r][c]);
  return rawMoves(b, r, c, lastMove).filter(([nr, nc]) => {
    const nb = cloneBoard(b);
    applyMove(nb, [r, c, nr, nc]);
    return !isInCheck(nb, col, null);
  });
}

export function applyMove(b, [fr, fc, tr, tc], promoTo = null) {
  const p = b[fr][fc];
  const col = pieceColor(p), type = pieceType(p);
  let captured = b[tr][tc];

  // Castling: move the rook
  if (type === 'K' && Math.abs(tc - fc) === 2) {
    const row = fr;
    const rookFrom = tc > fc ? 7 : 0;
    const rookTo = tc > fc ? 5 : 3;
    b[row][rookTo] = b[row][rookFrom];
    b[row][rookFrom] = null;
  }

  // En passant: remove captured pawn
  if (type === 'P' && fc !== tc && !b[tr][tc]) {
    captured = b[fr][tc];
    b[fr][tc] = null;
  }

  b[tr][tc] = promoTo ? col + promoTo : p;
  b[fr][fc] = null;
  return captured;
}

export function hasAnyLegal(b, color, lastMove) {
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++)
      if (b[r][c] && pieceColor(b[r][c]) === color && legalMoves(b, r, c, lastMove).length) return true;
  return false;
}

export function getMoveNotation(piece, fr, fc, tr, tc, cap, promoTo) {
  const type = pieceType(piece);
  if (type === 'K' && Math.abs(tc - fc) === 2) return tc > fc ? 'O-O' : 'O-O-O';
  let n = type === 'P' ? '' : type;
  if (cap) n += toAlg(fr, fc)[0] + 'x';
  n += toAlg(tr, tc);
  if (promoTo) n += '=' + promoTo;
  return n;
}
