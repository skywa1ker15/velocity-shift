import { afterEach, describe, expect, it, vi } from 'vitest';
import { crazyGames } from '../../src/platform/crazygames';

function fakeSdk() {
  return {
    init: vi.fn(async () => {}),
    environment: 'crazygames' as const,
    game: {
      gameplayStart: vi.fn(),
      gameplayStop: vi.fn(),
      loadingStart: vi.fn(),
      loadingStop: vi.fn(),
    },
    user: { systemInfo: { device: { type: 'desktop' as const } } },
  };
}

afterEach(() => crazyGames._reset());

describe('CrazyGames bridge', () => {
  it('is a silent no-op with no SDK (every non-CrazyGames build)', async () => {
    await crazyGames.init();
    expect(crazyGames.active).toBe(false);
    expect(crazyGames.deviceType()).toBeNull();
    expect(() => crazyGames.onModeChange('ready', 'playing')).not.toThrow();
  });

  it('maps mode changes to loading and gameplay events, once each', () => {
    const sdk = fakeSdk();
    crazyGames._reset(sdk);
    crazyGames.onModeChange('menu', 'loading');
    crazyGames.onModeChange('loading', 'ready');
    crazyGames.onModeChange('ready', 'playing');
    crazyGames.onModeChange('playing', 'playing');
    crazyGames.onModeChange('playing', 'paused');
    crazyGames.onModeChange('paused', 'playing');
    crazyGames.onModeChange('playing', 'results');
    expect(sdk.game.loadingStart).toHaveBeenCalledTimes(1);
    expect(sdk.game.loadingStop).toHaveBeenCalledTimes(1);
    expect(sdk.game.gameplayStart).toHaveBeenCalledTimes(2);
    expect(sdk.game.gameplayStop).toHaveBeenCalledTimes(2);
  });

  it('never lets an SDK error reach the game', () => {
    const sdk = fakeSdk();
    sdk.game.gameplayStart.mockImplementation(() => {
      throw new Error('boom');
    });
    crazyGames._reset(sdk);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(() => crazyGames.gameplayStart()).not.toThrow();
    warn.mockRestore();
  });

  it('reports CrazyGames device detection when live', () => {
    crazyGames._reset(fakeSdk());
    expect(crazyGames.deviceType()).toBe('desktop');
  });
});
