import { useEffect, useState, useRef, useCallback } from 'react';
import { GameState, TurnPhase, coordKey, coordFromKey } from '../../engine/types';
import {
  actionDrawWaste, actionDrawEvent, actionRollDice, actionChooseMode,
  actionMoveUnit, actionEndMovement, actionResolveCombat, actionPlaceEgg,
  actionEvolveUnit, actionEndEvolution, actionEndTurn, actionPlayUseLater,
  checkWinConditions,
} from '../../engine/gameEngine';
import { getValidMoveTargets } from '../../engine/movement';
import { canEvolve, EVOLUTION_COST, EVOLUTION_RESULT } from '../../engine/evolution';
import { playAITurn } from '../../engine/ai';
import Board from './Board';

const PHASE_LABELS: Partial<Record<TurnPhase, string>> = {
  draw_waste: 'Drawing Waste Card…',
  draw_event: 'Drawing Event Card…',
  roll_dice: 'Roll Dice',
  choose_mode: 'Choose Movement Mode',
  move_units: 'Move Units',
  resolve_combat: 'Resolving Combat…',
  egg_placement: 'Placing Egg…',
  evolution: 'Evolution',
  end_turn: 'Ending Turn…',
  game_over: 'Game Over',
  awaiting_choice: 'Awaiting Choice',
  setup: 'Setup',
  spawn_waste: 'Spawning Waste…',
  resolve_event_queue: 'Resolving Events…',
};

const AUTO_PHASES: TurnPhase[] = [
  'draw_waste', 'draw_event', 'resolve_combat', 'egg_placement', 'end_turn',
  'spawn_waste', 'resolve_event_queue',
];

interface Props {
  state: GameState;
  onStateChange: (state: GameState) => void;
  onNewGame: () => void;
}

export default function GameScreen({ state, onStateChange, onNewGame }: Props) {
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [validTargets, setValidTargets] = useState<Set<string>>(new Set());
  const [evolvedThisTurn, setEvolvedThisTurn] = useState<Set<string>>(new Set());
  const logRef = useRef<HTMLDivElement>(null);

  const currentPlayer = state.players[state.currentPlayerIndex];
  const isAITurn = currentPlayer.type === 'ai';

  // ── Auto-advance auto-phases ──────────────────────────────
  useEffect(() => {
    if (state.phase === 'game_over') return;
    if (isAITurn) return; // AI handles its own phases
    if (!AUTO_PHASES.includes(state.phase)) return;

    const tid = setTimeout(() => {
      let next: GameState;
      switch (state.phase) {
        case 'draw_waste': next = actionDrawWaste(state); break;
        case 'draw_event': next = actionDrawEvent(state); break;
        case 'resolve_combat': next = actionResolveCombat(state); break;
        case 'egg_placement': next = actionPlaceEgg(state); break;
        case 'end_turn':
          next = actionEndTurn(state);
          setEvolvedThisTurn(new Set());
          setSelectedUnitId(null);
          setValidTargets(new Set());
          break;
        default: return;
      }
      onStateChange(next);
    }, 40);
    return () => clearTimeout(tid);
  });

  // ── AI turn driver ────────────────────────────────────────
  useEffect(() => {
    if (!isAITurn) return;
    if (state.phase === 'game_over') return;
    if (state.phase !== 'draw_waste') return;

    const tid = setTimeout(() => {
      const result = playAITurn(state, state.currentPlayerIndex);
      setEvolvedThisTurn(new Set());
      setSelectedUnitId(null);
      setValidTargets(new Set());
      onStateChange(result);
    }, 600);
    return () => clearTimeout(tid);
  }, [state.phase, state.currentPlayerIndex, isAITurn]);

  // ── Scroll action log to bottom ───────────────────────────
  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [state.log.length]);

  // ── Unit selection / movement ─────────────────────────────
  const handleUnitClick = useCallback((unitId: string) => {
    if (state.phase !== 'move_units') return;
    if (isAITurn) return;

    const unit = state.units.find((u) => u.id === unitId);
    if (!unit || !unit.alive) return;
    if (unit.playerId !== state.currentPlayerIndex) return;

    const mode = state.movementMode!;
    // Mode check
    const allowed =
      (mode === 'queen_warrior' && (unit.type === 'queen' || unit.type === 'warrior')) ||
      (mode === 'worker' && (unit.type === 'worker' || unit.type === 'child')) ||
      (mode === 'child' && unit.type === 'child');
    if (!allowed) return;

    if (state.usedDiceCount >= state.keptDice.length) return;

    // Toggle selection
    if (selectedUnitId === unitId) {
      setSelectedUnitId(null);
      setValidTargets(new Set());
      return;
    }

    const rawSteps = state.keptDice[state.usedDiceCount];
    const targets = getValidMoveTargets(unit, rawSteps, state);
    setSelectedUnitId(unitId);
    setValidTargets(targets);
  }, [state, selectedUnitId, isAITurn]);

  const handleCellClick = useCallback((col: number, row: number) => {
    if (!selectedUnitId) return;
    const dest = { col, row };
    const key = coordKey(dest);
    if (!validTargets.has(key)) return;

    const next = actionMoveUnit(state, selectedUnitId, dest);
    onStateChange(next);
    setSelectedUnitId(null);
    setValidTargets(new Set());
  }, [state, selectedUnitId, validTargets]);

  // ── Evolve unit ───────────────────────────────────────────
  const handleEvolve = useCallback((unitId: string) => {
    const next = actionEvolveUnit(state, unitId, evolvedThisTurn);
    if (next !== state) {
      setEvolvedThisTurn((prev) => new Set([...prev, unitId]));
      onStateChange(next);
    }
  }, [state, evolvedThisTurn]);

  // ── Play Use Later card ───────────────────────────────────
  const handlePlayCard = useCallback((cardId: string) => {
    onStateChange(actionPlayUseLater(state, cardId));
  }, [state]);

  // ── Compute evolution candidates ──────────────────────────
  const evoCandidates = state.phase === 'evolution'
    ? state.units.filter((u) => {
        if (!u.alive || u.playerId !== state.currentPlayerIndex) return false;
        if (u.type === 'queen' || u.type === 'warrior') return false;
        return true;
      })
    : [];

  // ── Dice display logic ────────────────────────────────────
  const diceHasMode = state.movementMode !== null;
  const keptSet = new Set(
    diceHasMode
      ? (() => {
          const sorted = [...state.dice].map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v);
          const kept = state.keptDice.length;
          return sorted.slice(0, kept).map((x) => x.i);
        })()
      : []
  );

  return (
    <div className="game-layout">
      {/* ── Board area ── */}
      <div className="game-board-area">
        <Board
          state={state}
          selectedUnitId={selectedUnitId}
          validTargets={validTargets}
          onCellClick={handleCellClick}
          onUnitClick={handleUnitClick}
        />
      </div>

      {/* ── Sidebar ── */}
      <div className="game-sidebar">
        {/* Current player banner */}
        <div className="player-banner">
          <div className="player-badge" style={{ background: currentPlayer.color }}>
            {currentPlayer.name[0].toUpperCase()}
          </div>
          <div className="player-info-text">
            <div className="player-info-name">{currentPlayer.name}</div>
            <div className="player-info-meta">
              Turn {state.turnNumber} · {isAITurn ? 'AI' : 'Human'}
              {!currentPlayer.queenAlive && ' · Queen Dead'}
            </div>
          </div>
          <div className="waste-count" title="Waste">☢ {currentPlayer.waste}</div>
        </div>

        {/* Phase + controls */}
        <div className="sidebar-section">
          <div className={`phase-banner${isAITurn ? ' ai-turn' : ''}`}>
            <strong>{PHASE_LABELS[state.phase] ?? state.phase}</strong>
            {isAITurn && state.phase === 'draw_waste' && ' (AI thinking…)'}
          </div>

          {/* Roll Dice */}
          {state.phase === 'roll_dice' && !isAITurn && (
            <button className="action-btn roll" onClick={() => onStateChange(actionRollDice(state))}>
              🎲 Roll Dice
            </button>
          )}

          {/* Movement mode selection */}
          {state.phase === 'choose_mode' && !isAITurn && (
            <div className="mode-btn-group">
              <button
                className="mode-btn"
                onClick={() => onStateChange(actionChooseMode(state, 'queen_warrior'))}
              >
                <span className="mode-tag">Q/R</span>
                Queen / Warrior — keep 1 die (highest)
              </button>
              <button
                className="mode-btn"
                onClick={() => onStateChange(actionChooseMode(state, 'worker'))}
              >
                <span className="mode-tag">W</span>
                Worker — keep 2 dice
              </button>
              <button
                className="mode-btn"
                onClick={() => onStateChange(actionChooseMode(state, 'child'))}
              >
                <span className="mode-tag">C</span>
                Child — keep all 3 dice
              </button>
            </div>
          )}

          {/* End movement button */}
          {state.phase === 'move_units' && !isAITurn && (
            <button
              className="action-btn green"
              onClick={() => {
                setSelectedUnitId(null);
                setValidTargets(new Set());
                onStateChange(actionEndMovement(state));
              }}
            >
              End Movement
              {state.usedDiceCount < state.keptDice.length && (
                <span style={{ fontSize: 10, opacity: 0.7, marginLeft: 6 }}>
                  ({state.keptDice.length - state.usedDiceCount} dice left)
                </span>
              )}
            </button>
          )}

          {/* Evolution buttons */}
          {state.phase === 'evolution' && !isAITurn && (
            <>
              {evoCandidates.length > 0 && (
                <div style={{ marginBottom: 8 }}>
                  {evoCandidates.map((u) => {
                    const cost = EVOLUTION_COST[u.type as 'egg' | 'child' | 'worker'] ?? 0;
                    const nextType = EVOLUTION_RESULT[u.type as 'egg' | 'child' | 'worker'];
                    const err = canEvolve(state, u.id, evolvedThisTurn);
                    const isFree = state.turnFlags.efficientGrowth === state.currentPlayerIndex;
                    return (
                      <div key={u.id} className="evo-row">
                        <div className="evo-label">
                          <span
                            style={{
                              display: 'inline-block',
                              width: 14,
                              height: 14,
                              borderRadius: '50%',
                              background: state.players[u.playerId].color,
                              marginRight: 5,
                              verticalAlign: 'middle',
                            }}
                          />
                          {u.type} → {nextType}
                        </div>
                        <span className="evo-cost">
                          {isFree ? '(free)' : `☢${cost}`}
                        </span>
                        <button
                          className="evo-btn"
                          disabled={err !== null}
                          onClick={() => handleEvolve(u.id)}
                          title={err?.reason}
                        >
                          Evolve
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
              {evoCandidates.length === 0 && (
                <div style={{ fontSize: 11, color: '#555', marginBottom: 8 }}>
                  No units to evolve.
                </div>
              )}
              <button
                className="action-btn green"
                onClick={() => {
                  setEvolvedThisTurn(new Set());
                  onStateChange(actionEndEvolution(state));
                }}
              >
                End Evolution
              </button>
            </>
          )}
        </div>

        {/* Dice display */}
        {state.dice.length > 0 && (
          <div className="sidebar-section">
            <div className="sidebar-title">Dice</div>
            <div className="dice-row">
              {state.dice.map((d, i) => (
                <div
                  key={i}
                  className={`die${diceHasMode ? (keptSet.has(i) ? ' kept' : ' discarded') : ''}`}
                >
                  {d}
                </div>
              ))}
            </div>
            {state.movementMode && (
              <div style={{ fontSize: 10, color: '#555' }}>
                Mode: {state.movementMode} · Used {state.usedDiceCount}/{state.keptDice.length} kept dice
              </div>
            )}
          </div>
        )}

        {/* Use Later hand */}
        {currentPlayer.useLaterHand.length > 0 && (
          <div className="sidebar-section">
            <div className="sidebar-title">Hand ({currentPlayer.useLaterHand.length}/3)</div>
            <div className="hand-cards">
              {currentPlayer.useLaterHand.map((card) => (
                <div key={card.id} className="hand-card">
                  <span style={{ flex: 1 }}>{card.name}</span>
                  <button
                    className="play-card-btn"
                    onClick={() => handlePlayCard(card.id)}
                    title={card.description}
                  >
                    Play
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* All players overview */}
        <div className="sidebar-section">
          <div className="sidebar-title">Players</div>
          {state.players.map((p) => (
            <div
              key={p.id}
              className={`player-list-item${!p.alive ? ' dead' : ''}${p.id === state.currentPlayerIndex ? ' current-player' : ''}`}
            >
              <div className="player-dot" style={{ background: p.color }} />
              <div className="player-list-name">{p.name}</div>
              <div className="player-list-waste">☢{p.waste}</div>
              <div className="player-list-status">
                {!p.alive ? 'elim' : !p.queenAlive ? 'no♛' : p.type === 'ai' ? 'AI' : ''}
              </div>
            </div>
          ))}
        </div>

        {/* Legend */}
        <div className="sidebar-section">
          <div className="sidebar-title">Legend</div>
          <div className="legend">
            {[
              { sym: 'Q', label: 'Queen' },
              { sym: 'R', label: 'Warrior' },
              { sym: 'W', label: 'Worker' },
              { sym: 'C', label: 'Child' },
              { sym: 'E', label: 'Egg' },
            ].map(({ sym, label }) => (
              <div key={sym} className="legend-item">
                <div className="legend-chip" style={{ background: '#555' }}>{sym}</div>
                {label}
              </div>
            ))}
            <div className="legend-item">
              <div style={{ width: 14, height: 14, background: 'rgba(243,156,18,0.85)', borderRadius: 3, fontSize: 9, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#000' }}>W</div>
              Waste
            </div>
            <div className="legend-item">
              <div style={{ width: 14, height: 4, background: '#e74c3c', borderRadius: 1 }} />
              Wall
            </div>
          </div>
        </div>

        {/* New Game button */}
        <div className="sidebar-section">
          <button className="action-btn primary" onClick={onNewGame}>New Game</button>
        </div>

        {/* Action log */}
        <div className="action-log" ref={logRef}>
          {state.log.map((line, i) => {
            const isLatest = i === state.log.length - 1;
            const isRecent = i >= state.log.length - 5;
            return (
              <div
                key={i}
                className={`log-line${isLatest ? ' latest' : isRecent ? ' recent' : ''}`}
              >
                {line}
              </div>
            );
          })}
        </div>
      </div>

      {/* Game Over overlay */}
      {state.phase === 'game_over' && (
        <div className="gameover-overlay">
          <div className="gameover-card">
            <div className="gameover-title">GAME OVER</div>
            {state.winner !== null && state.winner >= 0 && (
              <div className="gameover-winner" style={{ color: state.players[state.winner]?.color }}>
                {state.players[state.winner]?.name} Wins!
              </div>
            )}
            {state.winner === -1 && (
              <div className="gameover-winner">Draw!</div>
            )}
            <div className="gameover-cond">
              {state.winCondition === 'escape' ? '🏃 Escape Victory' : '⚔️ Survival Victory'}
            </div>
            <button className="action-btn primary" onClick={onNewGame} style={{ width: '100%', marginTop: 8 }}>
              Play Again
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
