import { useState } from 'react';
import { GameConfig, PlayerConfig, PlayerType } from '../../engine/types';

const COLORS = ['#e74c3c', '#3498db', '#2ecc71', '#f39c12'];
const COLOR_NAMES = ['Red', 'Blue', 'Green', 'Yellow'];

interface Props {
  onStart: (config: GameConfig) => void;
}

export default function SetupScreen({ onStart }: Props) {
  const [playerCount, setPlayerCount] = useState(2);
  const [playerTypes, setPlayerTypes] = useState<PlayerType[]>(['human', 'human', 'human', 'human']);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 999999).toString());

  function setType(idx: number, type: PlayerType) {
    setPlayerTypes((prev) => prev.map((t, i) => (i === idx ? type : t)));
  }

  function handleStart() {
    const players: PlayerConfig[] = Array.from({ length: playerCount }, (_, i) => ({
      name: `${COLOR_NAMES[i]}`,
      type: playerTypes[i],
    }));
    const seedNum = parseInt(seed, 10);
    onStart({ players, seed: isNaN(seedNum) ? Math.random() * 1e9 | 0 : seedNum });
  }

  function randomizeSeed() {
    setSeed((Math.floor(Math.random() * 999999)).toString());
  }

  return (
    <div className="setup-screen">
      <div className="setup-card">
        <div className="setup-title">CHERNOBYL</div>
        <div className="setup-subtitle">Strategy Board Game</div>

        {/* Player count */}
        <div className="setup-section">
          <div className="setup-label">Number of Players</div>
          <div className="player-count-row">
            {[2, 3, 4].map((n) => (
              <button
                key={n}
                className={`count-btn${playerCount === n ? ' active' : ''}`}
                onClick={() => setPlayerCount(n)}
              >
                {n} Players
              </button>
            ))}
          </div>
        </div>

        {/* Per-player config */}
        <div className="setup-section">
          <div className="setup-label">Player Configuration</div>
          {Array.from({ length: playerCount }, (_, i) => (
            <div className="player-row" key={i}>
              <div
                className="player-color-swatch"
                style={{ background: COLORS[i] }}
              />
              <div className="player-name-label">
                {COLOR_NAMES[i]}
              </div>
              <div className="toggle-row">
                <button
                  className={`toggle-btn${playerTypes[i] === 'human' ? ' active' : ''}`}
                  onClick={() => setType(i, 'human')}
                >
                  Human
                </button>
                <button
                  className={`toggle-btn${playerTypes[i] === 'ai' ? ' active' : ''}`}
                  onClick={() => setType(i, 'ai')}
                >
                  AI
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Seed */}
        <div className="setup-section">
          <div className="setup-label">Random Seed</div>
          <div className="seed-row">
            <input
              className="seed-input"
              type="number"
              value={seed}
              onChange={(e) => setSeed(e.target.value)}
              placeholder="Enter seed..."
            />
            <button className="seed-randomize" onClick={randomizeSeed} title="Randomize seed">
              ↺
            </button>
          </div>
        </div>

        <button className="start-btn" onClick={handleStart}>
          Start Game
        </button>
      </div>
    </div>
  );
}
