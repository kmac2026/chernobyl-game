import { useState } from 'react';
import { GameState, GameConfig } from '../engine/types';
import { createInitialState } from '../engine/gameEngine';
import SetupScreen from './components/SetupScreen';
import GameScreen from './components/GameScreen';

export default function App() {
  const [gameState, setGameState] = useState<GameState | null>(null);

  if (!gameState) {
    return (
      <SetupScreen
        onStart={(config: GameConfig) => setGameState(createInitialState(config))}
      />
    );
  }

  return (
    <GameScreen
      state={gameState}
      onStateChange={setGameState}
      onNewGame={() => setGameState(null)}
    />
  );
}
