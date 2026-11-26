import {Color, Mesh, MeshBasicMaterial, PlaneGeometry} from './room-runtime.js';

export function createStudio() {
  const segments = 128;
  const profiles = [[0, 0], [4, 0], [5.5, 0], [7, 0]];
  for (let i = 1; i <= 24; i++) {
    const angle = i * Math.PI / 48;
    profiles.push([7 + 3 * Math.sin(angle), 3 * (1 - Math.cos(angle))]);
  }
  profiles.push([10, 7], [10, 14]);
  const geometry = new PlaneGeometry(1, 1, segments, profiles.length - 1);
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const floor = new Color(0xe4e7eb);
  const wall = new Color(0xf1f3f5);
  const corner = new Color(0xcfd5dd);
  const tone = new Color();
  for (let row = 0; row < profiles.length; row++) {
    const [radius, height] = profiles[row];
    const blend = Math.min(1, height / 4.5);
    const wallBlend = blend * blend * (3 - 2 * blend);
    const bend = Math.max(0, Math.min(1, (radius - 4.5) / 5.5));
    for (let col = 0; col <= segments; col++) {
      const angle = col * Math.PI * 2 / segments;
      const x = Math.cos(angle);
      const z = Math.sin(angle);
      const curve = (Math.abs(x) ** 5 + Math.abs(z) ** 5) ** -.2;
      const crease = Math.abs(Math.sin(2 * angle)) ** 14;
      tone.copy(floor).lerp(wall, wallBlend).lerp(corner, bend * (.11 + .66 * crease));
      const index = row * (segments + 1) + col;
      position.setXYZ(index, radius * curve * x, height - .003, radius * curve * z);
      tone.toArray(colors, index * 3);
    }
  }
  geometry.setAttribute('color', new position.constructor(colors, 3));
  return new Mesh(geometry, new MeshBasicMaterial({side: 1, vertexColors: true, toneMapped: false}));
}
