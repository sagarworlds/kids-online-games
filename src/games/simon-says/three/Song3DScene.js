import { SongScene } from '../scenes/SongScene.js';
import { createPads3D, layoutAroundPads } from './pads3d.js';

/** Learn a song with 3D pads: the same lesson as the flat one, on the console of 3D pads (see `Play3DScene`). */
export class Song3DScene extends SongScene {
  createPads(options) {
    return createPads3D(options, () => this.routes.view.fallBack());
  }

  layout({ display, cards, pads, controls, note }) {
    return layoutAroundPads(pads, [display, cards, controls, note]);
  }
}
