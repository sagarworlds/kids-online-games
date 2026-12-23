/**
 * The picture of the built solar system: the Sun, a ring for each orbit and the planets going round them. It only draws what it is
 * told; the rules are in `logic/sandbox.js`. Screen readers get the same facts from the orbit buttons and the status line, so the
 * picture is hidden from them.
 */
import { svgEl } from '../../../engine/utils/dom.js';
import { prefersReducedMotion } from '../../../engine/utils/motion.js';
import { createSizer, MIN_DIAMETER, MAX_DIAMETER } from '../logic/scale.js';
import { angleAt, zoneAt } from '../logic/sandbox.js';
import { createPlanetArt } from './PlanetArt.js';

// Orbits are drawn evenly spaced so all eight can be seen: to real scale (0.4 to 30 Earth distances) the inner four would be a dot.
const FIRST_RING = 30;
const RING_GAP = 17;
const HALF = FIRST_RING + RING_GAP * 7 + 16;
/** How fast time goes: Mercury goes round in about 3 seconds and Earth in 12, so Neptune hardly moves, which is the point. */
export const DAYS_PER_SECOND = 30;

const radiusOf = (orbit) => FIRST_RING + RING_GAP * orbit;

/**
 * @param {readonly { id: string, color: string, radiusKm: number, distanceAU: number, yearDays: number }[]} planets In orbit order:
 *   their years and distances are those of the orbits, and they are what can be put in them.
 * @returns {{ el: SVGSVGElement, show: (system: (string|null)[]) => void, advance: (dt: number) => void }}
 *   `show` draws a system; `advance` moves time on by `dt` seconds (nothing moves if the player asks for less motion).
 */
export function createSolarSystemView(planets) {
  const still = prefersReducedMotion();
  const sizer = createSizer(planets);
  const svg = svgEl('svg', { class: 'system', viewBox: `${-HALF} ${-HALF} ${HALF * 2} ${HALF * 2}`, 'aria-hidden': 'true', focusable: 'false' });
  planets.forEach((planet, orbit) => {
    if (zoneAt(planet) === 'right') svg.append(svgEl('circle', { class: 'system__water', r: radiusOf(orbit) }));
    svg.append(svgEl('circle', { class: 'system__orbit', r: radiusOf(orbit) }));
  });
  svg.append(svgEl('circle', { class: 'system__sun', r: 15 }));

  /** The drawn planet in each occupied orbit. @type {Map<number, { id: string, node: SVGGElement }>} */
  const bodies = new Map();
  let days = 0;

  const move = () => {
    for (const [orbit, { node }] of bodies) {
      const angle = angleAt(orbit, planets[orbit].yearDays, days);
      // Minus, because the screen's y axis points down and the planets go round anticlockwise seen from above.
      node.setAttribute('transform', `translate(${(radiusOf(orbit) * Math.cos(angle)).toFixed(2)} ${(-radiusOf(orbit) * Math.sin(angle)).toFixed(2)})`);
    }
  };

  const draw = (planet, orbit) => {
    // The same compressed sizes as the line-up, shrunk to fit between two rings.
    const diameter = 7 + (10 * (sizer(planet) - MIN_DIAMETER)) / (MAX_DIAMETER - MIN_DIAMETER);
    const art = createPlanetArt(planet, { diameter });
    art.setAttribute('x', -diameter / 2);
    art.setAttribute('y', -diameter / 2);
    return svgEl('g', { class: 'system__body', 'data-orbit': orbit, 'data-planet': planet.id }, art);
  };

  return {
    el: svg,
    show(system) {
      system.forEach((id, orbit) => {
        const old = bodies.get(orbit);
        if (old?.id === id) return;
        old?.node.remove();
        bodies.delete(orbit);
        if (!id) return;
        const node = draw(planets.find((p) => p.id === id), orbit);
        bodies.set(orbit, { id, node });
        svg.append(node);
      });
      move();
    },
    advance(dt) {
      if (still || bodies.size === 0) return;
      days += dt * DAYS_PER_SECOND;
      move();
    },
  };
}
