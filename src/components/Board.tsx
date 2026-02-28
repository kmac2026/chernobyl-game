import { GameState, Wall, Coord, Unit, coordKey } from '../../engine/types';

const COLS = 'ABCDEFGHIJKLM'.split('');
const ROWS = Array.from({ length: 13 }, (_, i) => i + 1);

const UNIT_SYMBOL: Record<string, string> = {
  queen: 'Q',
  warrior: 'R',
  worker: 'W',
  child: 'C',
  egg: 'E',
};

interface Props {
  state: GameState;
  selectedUnitId: string | null;
  validTargets: Set<string>;
  onCellClick: (col: number, row: number) => void;
  onUnitClick: (unitId: string) => void;
}

/** Determine which borders of cell (col,row) are walls */
function getWallBorders(
  walls: Wall[],
  col: number,
  row: number,
): { north: boolean; south: boolean; east: boolean; west: boolean } {
  const result = { north: false, south: false, east: false, west: false };
  for (const w of walls) {
    if (w.orientation === 'horizontal') {
      // blocks movement between row w.anchorRow and row w.anchorRow+1
      // spans cols w.anchorCol and w.anchorCol+1
      if (col >= w.anchorCol && col <= w.anchorCol + 1) {
        if (row === w.anchorRow + 1) result.north = true;
        if (row === w.anchorRow) result.south = true;
      }
    } else {
      // vertical: blocks movement between col w.anchorCol and col w.anchorCol+1
      // spans rows w.anchorRow and w.anchorRow+1
      if (row >= w.anchorRow && row <= w.anchorRow + 1) {
        if (col === w.anchorCol + 1) result.west = true;
        if (col === w.anchorCol) result.east = true;
      }
    }
  }
  return result;
}

function getExitColor(state: GameState, col: number, row: number): string | null {
  for (const p of state.players) {
    if (p.exitPosition.col === col && p.exitPosition.row === row) {
      return p.color;
    }
  }
  return null;
}

export default function Board({ state, selectedUnitId, validTargets, onCellClick, onUnitClick }: Props) {
  const { units, walls, waste, players, currentPlayerIndex } = state;
  const currentPlayer = players[currentPlayerIndex];

  // Build a map: coordKey → units at that position
  const unitMap = new Map<string, Unit[]>();
  for (const u of units) {
    if (!u.alive) continue;
    const key = coordKey(u.position);
    if (!unitMap.has(key)) unitMap.set(key, []);
    unitMap.get(key)!.push(u);
  }

  return (
    <div className="board-wrapper">
      {/* Column headers */}
      <div className="board-header">
        {COLS.map((c) => (
          <div key={c} className="col-label">{c}</div>
        ))}
      </div>

      {/* Rows */}
      {ROWS.map((r, rowIdx) => (
        <div key={r} className="board-grid-row">
          <div className="row-label">{r}</div>
          {COLS.map((_, colIdx) => {
            const key = coordKey({ col: colIdx, row: rowIdx });
            const cellUnits = unitMap.get(key) ?? [];
            const wasteCount = waste[key] ?? 0;
            const borders = getWallBorders(walls, colIdx, rowIdx);
            const isValid = validTargets.has(key);
            const exitColor = getExitColor(state, colIdx, rowIdx);

            // Determine if this cell has a selected unit
            const hasSelected = cellUnits.some((u) => u.id === selectedUnitId);

            let cellClass = 'cell';
            if (exitColor) cellClass += ' exit-cell';
            if (isValid) cellClass += ' valid-move clickable';
            if (hasSelected) cellClass += ' selected-cell';
            if (borders.north) cellClass += ' w-north';
            if (borders.south) cellClass += ' w-south';
            if (borders.east) cellClass += ' w-east';
            if (borders.west) cellClass += ' w-west';
            if (!isValid && cellUnits.some((u) => u.playerId === currentPlayerIndex && u.alive)) {
              cellClass += ' clickable';
            }

            return (
              <div
                key={key}
                className={cellClass}
                onClick={() => {
                  if (isValid) {
                    onCellClick(colIdx, rowIdx);
                  } else if (cellUnits.length > 0) {
                    // Click the top unit
                    const mine = cellUnits.find((u) => u.playerId === currentPlayerIndex);
                    if (mine) onUnitClick(mine.id);
                  }
                }}
              >
                {/* Exit dot */}
                {exitColor && (
                  <div
                    className="exit-dot"
                    style={{ background: exitColor }}
                  />
                )}

                {/* Valid move hint */}
                {isValid && <div className="move-hint" />}

                {/* Units */}
                {cellUnits.length > 0 && (
                  <div className="units-stack">
                    {cellUnits.slice(0, 4).map((u) => {
                      const player = players[u.playerId];
                      const isEgg = u.type === 'egg';
                      const isSelected = u.id === selectedUnitId;
                      return (
                        <div
                          key={u.id}
                          className={`unit-token${isEgg ? ' egg-token' : ''}${isSelected ? ' selected-ring' : ''}`}
                          style={{ background: player.color }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onUnitClick(u.id);
                          }}
                          title={`${player.name}'s ${u.type}`}
                        >
                          {UNIT_SYMBOL[u.type]}
                        </div>
                      );
                    })}
                    {cellUnits.length > 4 && (
                      <div style={{ fontSize: 9, color: '#888' }}>+{cellUnits.length - 4}</div>
                    )}
                  </div>
                )}

                {/* Waste badge */}
                {wasteCount > 0 && (
                  <div className="waste-badge">{wasteCount}</div>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
