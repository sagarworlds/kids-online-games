import { createApp } from '../../app/createApp.js';
import { loadJson } from '../../engine/utils/data.js';
import { logError } from '../../engine/utils/errors.js';
import { renderErrorScreen } from '../../engine/ui/ErrorScreen.js';
import { createViewChoice } from '../../engine/three/view.js';
import { openScreen } from '../../engine/three/openView.js';
import { parseLevels } from './logic/levels.js';
import { MapScene } from './scenes/MapScene.js';
import { PuzzleScene } from './scenes/PuzzleScene.js';
import { CompleteScene } from './scenes/CompleteScene.js';
import { EditorScene } from './scenes/EditorScene.js';
import { HandoverScene } from './scenes/HandoverScene.js';
import { FriendDoneScene } from './scenes/FriendDoneScene.js';

/**
 * Composition root for Robot Path: creates the services, loads and validates
 * the level data, and wires the scenes together through a `routes` object so
 * they never import each other.
 */
async function boot() {
  const root = document.getElementById('game-root');
  try {
    const { game, services } = createApp({ slug: 'robot-path', title: 'Robot Path', root });
    const { scenes } = services;

    // A malformed levels.json throws a GameError naming the file and field, and ends up on the friendly error screen.
    const data = await loadJson(new URL('./data/levels.json', import.meta.url), 'levels.json', parseLevels);

    const view = createViewChoice({ storage: services.storage, slug: services.game.slug });
    const puzzle2d = (params) => scenes.replace(new PuzzleScene(services, routes, data), params);
    /**
     * Opens a level in the child's chosen view (see `openScreen`).
     */
    const puzzle = (params) => openScreen({
      view, scenes, where: 'robot-path:puzzle:3d', params,
      load: () => import('./three/Puzzle3DScene.js'),
      make: ({ Puzzle3DScene }) => new Puzzle3DScene(services, routes, data),
      open2d: () => puzzle2d(params),
    });

    /** @type {import('./scenes/RobotScene.js').Routes} */
    const routes = {
      map: () => scenes.replace(new MapScene(services, routes, data)),
      puzzle,
      complete: (params) => scenes.replace(new CompleteScene(services, routes, data), params),
      make: (params) => scenes.replace(new EditorScene(services, routes, data), params),
      handover: (params) => scenes.replace(new HandoverScene(services, routes, data), params),
      friendDone: (params) => scenes.replace(new FriendDoneScene(services, routes, data), params),
      view: { supported: view.supported, mode: view.mode, choose: view.choose },
      fallBack: (params) => { view.fallBack(); puzzle2d(params); },
    };

    routes.map();
    game.start();
  } catch (error) {
    logError(error, 'robot-path:boot');
    renderErrorScreen(root, { homeHref: '../../../index.html' });
  }
}

boot();
