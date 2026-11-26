import {createDeskProps} from './desk-props.js';
import {
  Scene, PerspectiveCamera, WebGLRenderer, GLTFLoader, Vector3, Quaternion,
  DirectionalLight, AmbientLight, Mesh, PlaneGeometry, MeshBasicMaterial, Texture, MeshPhysicalMaterial, SRGBColorSpace, ToneMapping,
} from './room-runtime.js';
import {createScreenPicker} from './screen-picker.js';
import {createSplitScreen} from './screen-content.js';
import geometry, {screenPanels} from './screen-geometry.js';
import {inspect, openBook} from './inspect-geometry.js';
import {stops, steamOrigin} from './desk-layout.js';
import {createBookPages} from './book-pages.js';
import {mountMonitorWindows, gammaURL} from './monitor-windows.js';
import {drawSteam} from './steam.js';
import {createStudio} from './studio.js';
import {floorContacts} from './floor-shadows.js';

const $ = (id) => document.getElementById(id);
const viewport = $('viewport');
const tour = $('tour');
const room = viewport.parentElement;
const back = $('back');
const focusControls = $('focus-controls');
const paperLink = $('paper-link');
const paperTurn = $('paper-turn');
const bookPages = createBookPages(() => { redraw = true; });
const windows = mountMonitorWindows(() => back.click());
const orbit = $('orbit');
const pan = $('pan');
const intro = $('intro');
const retry = $('retry');
const home = $('home');
const progress = $('room-progress');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 730px)');
const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
const ease = (t) => t * t * (3 - 2 * t);
const chapters = ['Desk', 'Simulation', 'Projects'];
const lastStop = chapters.length - 1;
const deskProps = createDeskProps();
deskProps.update();
const point = (p) => new Vector3().fromArray(p);
const labels = {Thesis:'thesis book', Notebook:'research notebook', ClockLCD:'clock', CalendarPaper:'calendar', PhotoFrame:'Bremen photo frame'};
const spots = Object.entries({...geometry, ...inspect}).map(([key, coords]) => {
  const corners = coords.map(point);
  const [a,b,c,d] = corners;
  const across = b.clone().sub(a);
  const down = d.clone().sub(a);
  const center = a.clone().add(b).add(c).add(d).multiplyScalar(.25);
  const normal = down.clone().cross(across).normalize();
  const screen = geometry[key] ? createSplitScreen(key, across.length() / down.length(), () => { redraw = true; }, windows.open) : null;
  const title = screen ? (key === 'Plane_Screen.001_0' ? 'Portrait desktop' : 'Ultrawide monitor') :
    labels[key].replace(/^./, char => char.toUpperCase());
  const marker = document.createElement('button');
  marker.className = 'marker';
  marker.hidden = true;
  marker.dataset.label = title;
  marker.setAttribute('aria-label', (key === 'Thesis' ? 'Open ' : 'Inspect ') + title);
  marker.onclick = () => openScreen(key);
  $('markers').append(marker);
  return {key, corners, across, down, center, normal, screen, marker, title};
});
const byKey = new Map(spots.map((spot) => [spot.key, spot]));

let redraw = true;
let view;
let active = null;
let previousFocus;
let scrolling = 0;
let renderedScroll = 0;
let free = false;
let yaw = 0, pitch = 0;
let lookYaw = 0, lookPitch = 0;
let focusYaw = 0, focusPitch = 0, lookFocusYaw = 0, lookFocusPitch = 0;
let focusZoom = 1, lookFocusZoom = 1;
let wideOpened = false;
let zoom = 1, lookZoom = 1;
let panX = 0, panY = 0, lookPanX = 0, lookPanY = 0;
let panning = false;
let returning = false;
let previousFrameTime;
let ready = false;
let size = {width: 1, height: 1};

function loading(status, value) {
  if ($('loader-status').textContent !== status) $('loader-status').textContent = status;
  if (value === undefined) progress.removeAttribute('value');
  else progress.value = value;
  $('loader-percent').textContent = value === undefined ? '' : value + '%';
}

function showRoom() {
  intro.classList.add('leaving');
  intro.inert = true;
  if (motion.matches) intro.hidden = true;
  else window.setTimeout(() => { intro.hidden = true; }, 220);
  document.body.classList.remove('intro-open');
  room.inert = false;
  room.removeAttribute('aria-hidden');
  orbit.hidden = !view.live;
  onResize();
}

retry.onclick = () => location.reload();

home.onclick = (event) => {
  event.preventDefault();
  if (!ready) return;
  if (active) closeScreen();
  if (free) toggleOrbit();
  yaw = pitch = 0;
  scrolling = 0;
  tour.scrollTop = 0;
};

chapters.forEach((label) => {
  const section = document.createElement('section');
  section.setAttribute('aria-label', label);
  tour.append(section);
});

tour.addEventListener('scroll', () => {
  scrolling = clamp(tour.scrollTop / Math.max(1, tour.clientHeight), 0, lastStop);
}, {passive: true});

function toggleOrbit() {
  if (!view?.live || active) return;
  free = !free;
  if (!free) {
    yaw = pitch = 0;
    zoom = 1;
    panX = panY = 0;
    panning = false;
    pan.setAttribute('aria-pressed', 'false');
  }
  room.classList.toggle('orbit', free);
  pan.hidden = !free;
  orbit.setAttribute('aria-pressed', String(free));
  orbit.textContent = free ? 'Return to tour' : 'Free orbit';
  redraw = true;
}
orbit.onclick = toggleOrbit;
pan.onclick = () => {
  panning = !panning;
  pan.setAttribute('aria-pressed', String(panning));
};

const overlays = [tour, $('markers'), orbit, pan];
function openScreen(key) {
  if (!ready || active || returning || !byKey.has(key)) return;
  previousFocus = document.activeElement;
  active = byKey.get(key);

  room.classList.add('screen-focus');
  overlays.forEach((node) => { node.inert = true; });
  focusControls.hidden = false;
  paperLink.hidden = key !== 'Thesis';
  paperTurn.hidden = key !== 'Thesis' && key !== 'Notebook';
  if (!paperTurn.hidden) bookPages.reset(key === 'Notebook' ? 'notes' : 'paper');
  if (key === 'Plane_Screen.002_0' && !wideOpened) {
    windows.open('GammaSTAR', gammaURL, 'right');
    wideOpened = true;
  }
  focusZoom = lookFocusZoom = 1;
  focusYaw = focusPitch = lookFocusYaw = lookFocusPitch = 0;
  viewport.tabIndex = 0;
  viewport.setAttribute('aria-label', active.title + '. Drag to look around. Click outside or press Escape to return.');
  view.focus(active);
  back.focus({preventScroll: true});
  redraw = true;
}

function closeScreen() {
  if (!active) return;
  active = null;
  returning = true;
  focusControls.hidden = true;
  windows.close();
  viewport.tabIndex = -1;
  viewport.setAttribute('aria-label', 'Interactive research room');
  view.focus(null);
  redraw = true;
}

function finishedReturning() {
  if (!returning) return;
  returning = false;
  room.classList.remove('screen-focus');
  overlays.forEach((node) => { node.inert = false; });
  if (!document.body.classList.contains('intro-open')) previousFocus?.focus({preventScroll: true});
}

back.onclick = closeScreen;
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && active) back.click();
  else if (event.target === tour && ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp'].includes(event.key)) {
    event.preventDefault();
    const step = ['ArrowDown','PageDown'].includes(event.key) ? 1 : -1;
    const target = clamp(Math.round(scrolling) + step, 0, lastStop);
    tour.scrollTop = target * tour.clientHeight;
  }
  else if (['Thesis','Notebook'].includes(active?.key) && ['ArrowLeft','ArrowRight'].includes(event.key)) {
    event.preventDefault();
    bookPages.step(event.key === 'ArrowRight' ? 1 : -1);
  } else if (active && event.target === viewport) active.screen?.keydown(event);
});

function onResize() {
  size = {width: viewport.clientWidth, height: viewport.clientHeight};
  view?.resize();
  redraw = true;
}
new ResizeObserver(onResize).observe(viewport);
onResize();

function updateMarker(spot, x, y, visible) {
  spot.marker.hidden = !!active || returning || !visible ||
    x < 24 || x > size.width - 24 || y < 24 || y > size.height - 24;
  spot.marker.style.left = x + 'px';
  spot.marker.style.top = y + 'px';
}

function hitFromEvent(event) {
  const rect = viewport.getBoundingClientRect();
  return view?.pick(event.clientX - rect.left, event.clientY - rect.top);
}

let drag;
viewport.addEventListener('contextmenu', (event) => {
  if (free && !active) event.preventDefault();
});
for (const surface of [tour, viewport]) {
  surface.addEventListener('pointerdown', (event) => {
    if (!ready || returning || drag || event.target === back) return;
    const panDrag = free && !active && (panning || event.shiftKey || event.button === 1 || event.button === 2);
    if (event.button !== 0 && !(panDrag && (event.button === 1 || event.button === 2))) return;
    if (event.button !== 0) event.preventDefault();
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, moved: false, pan: panDrag};
    surface.setPointerCapture(event.pointerId);
  });
  surface.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) {
      if (ready && !returning) {
        const hit = hitFromEvent(event);
        surface.style.cursor = free && !active && (panning || event.shiftKey) ? 'move' : active ? (hit?.spot === active && active.screen?.hit(hit.u, hit.v) ? 'pointer' : 'grab') : (hit ? 'pointer' : 'grab');
      }
      return;
    }
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (!drag.moved && Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < 6) return;
    drag.moved = true;
    if (active) {
      focusYaw = clamp(focusYaw - dx * .0014, -.085, .085);
      focusPitch = clamp(focusPitch - dy * .0014, -.065, .065);
      redraw = true;
    } else if (drag.pan) {
      const gain = clamp(lookZoom * 3 / Math.max(1, size.height), .0008, .009);
      panX = clamp(panX - dx * gain, -1.65, 1.65);
      panY = clamp(panY + dy * gain, -.85, .85);
      redraw = true;
    } else {
      const gain = free ? .004 : .0028;
      yaw = clamp(yaw - dx * gain, free ? -1.4 : -.48, free ? 1.4 : .48);
      pitch = clamp(pitch - dy * gain, free ? -.66 : -.28, free ? .76 : .28);
      redraw = true;
    }
  });
  surface.addEventListener('pointerup', (event) => {
    if (drag?.id !== event.pointerId) return;
    const clicked = !drag.moved && !drag.pan;
    drag = null;
    if (!clicked || returning) return;
    const hit = hitFromEvent(event);
    if (active) {
      if (hit?.spot === active) {
        if (['Thesis','Notebook'].includes(active.key)) bookPages.click(hit.u);
        else active.screen?.click(hit.u, hit.v);
      }
      else if (view.canDismiss?.(event.clientX, event.clientY) !== false) back.click();
    } else if (hit) openScreen(hit.spot.key);
  });
  surface.addEventListener('pointercancel', () => { drag = null; });
}
viewport.addEventListener('dblclick', () => { if (active) back.click(); });
let wheelLast = -Infinity;
room.addEventListener('wheel', (event) => {
  if (!ready || event.ctrlKey) return;
  const delta = event.deltaY * ([1, 16, size.height][event.deltaMode] ?? 1);
  if (!delta || event.target.closest('.monitor-window')) return;
  event.preventDefault();
  if (active) {
    if (active.screen && !event.ctrlKey && active.screen.isDocument?.()) active.screen.wheel(delta * 1.45);
    else {
      focusZoom = clamp(focusZoom * Math.exp(delta * .0011), .80, 1.29);
      redraw = true;
    }
  }
  else if (free) {
    zoom = clamp(zoom * Math.exp(delta * .0017), .20, 4.3);
    redraw = true;
  } else if (!returning) {
    const now = performance.now();
    const direction = Math.sign(delta);
    const gestureGap = event.deltaMode === 0 ? 160 : 90;
    const newGesture = now - wheelLast >= gestureGap;
    wheelLast = now;
    if (!newGesture) return;
    const target = clamp(Math.round(scrolling) + direction, 0, lastStop);
    scrolling = target;
    tour.scrollTop = target * tour.clientHeight;
  }
}, {passive: false});

function reflectionMap() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#21252d';
  ctx.fillRect(0, 0, 512, 256);
  for (const [x,y,w,h,color] of [[36,62,118,24,'#e6d3bc'],[307,89,54,74,'#bfcfe0']]) {
    const gradient = ctx.createRadialGradient(x+w/2,y+h/2,0,x+w/2,y+h/2,Math.max(w,h)*.65);
    gradient.addColorStop(0, color);
    gradient.addColorStop(.55, '#4f5968');
    gradient.addColorStop(1, '#21252d');
    ctx.fillStyle = gradient;
    ctx.fillRect(x - 22, y - 23, w + 44, h + 46);
  }
  const texture = new Texture(canvas);
  texture.mapping = 303;
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

async function createLiveView() {
  const scene = new Scene();
  const camera = new PerspectiveCamera(28, 1, .065, 1000);
  const renderer = new WebGLRenderer({antialias: true, alpha: true, powerPreference: 'high-performance'});
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ToneMapping;
  renderer.toneMappingExposure = .85;
  scene.background = null;
  const sun = new DirectionalLight(0xffe6ce, 2.28);
  sun.position.set(-1.9, 4, 3.8);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-3.1,right:3.1,top:3.1,bottom:-3.1,far:12});
  sun.shadow.normalBias = .012;
  sun.shadow.bias = -.00035;
  sun.shadow.radius = 5;
  sun.shadow.intensity = .46;
  const fill = new DirectionalLight(0xe4eeff, .69);
  fill.position.set(4, 3, -3);
  scene.add(sun, fill, new AmbientLight(0xf2f5ff, .40));
  const {scene: model} = await new GLTFLoader().loadAsync(
    new URL('./assets/workstation.glb', import.meta.url).href,
    ({loaded, total, lengthComputable}) => {
      if (!lengthComputable || !total) return;
      const percent = Math.min(100, Math.floor(100 * loaded / total));
      loading(percent === 100 ? 'Loading the object textures…' : 'Downloading the desk model…', percent === 100 ? undefined : percent);
    },
  );
  scene.add(model, createStudio());
  model.updateMatrixWorld(true);
  const anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 16);
  model.traverse((object) => {
    if (!object.isMesh) return;
    if (object.name.startsWith('Studio')) {
      object.visible = false;
      return;
    }
    const material = object.material;
    const bakedLighting = material.userData.bakedLighting === true;
    object.castShadow = true;
    object.receiveShadow = !bakedLighting;
    if (bakedLighting) material.toneMapped = false;
    if (material.map) {
      material.map.anisotropy = anisotropy;
      material.map.needsUpdate = true;
    }
  });
  const envMap = reflectionMap();
  scene.environment = envMap;
  const propTextures = Object.entries(deskProps.canvases).map(([name,canvas]) => {
    const surface = model.getObjectByName(name);
    const texture = new Texture(canvas);
    texture.flipY = false;
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = anisotropy;
    texture.needsUpdate = true;
    const lcd = name === 'ClockLCD';
    surface.material = new MeshPhysicalMaterial({
      map:texture, roughness:lcd ? .29 : .87, clearcoat:lcd ? .65 : 0,
      clearcoatRoughness:.30, envMapIntensity:lcd ? .3 : .07,
    });
    return [name,texture];
  });
  const refreshProps = () => {
    const changed = deskProps.update();
    for (const [name,texture] of propTextures) {
      if (changed.includes(name)) texture.needsUpdate=true;
    }
    return changed.length > 0;
  };
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 512;
  shadowCanvas.height = 256;
  const shadowCtx = shadowCanvas.getContext('2d');
  const shadowPixels = shadowCtx.createImageData(shadowCanvas.width, shadowCanvas.height);
  const shadowWidth = 3.5, shadowDepth = 1.88, shadowCenterZ = .38;
  const footprints = [
    [0, .14, 1.05, .43, .14, 0],
    [-.98, .83, .4, .31, .16, 0],
    [1.42, -.07, .19, .14, .15, 0],
    ...floorContacts,
  ];
  for (let row = 0; row < shadowCanvas.height; row++) {
    const z = shadowCenterZ + ((row + .5) / shadowCanvas.height - .5) * shadowDepth;
    for (let col = 0; col < shadowCanvas.width; col++) {
      const x = ((col + .5) / shadowCanvas.width - .5) * shadowWidth;
      let transmission = 1;
      for (const [cx, cz, width, depth, opacity, halfLength] of footprints) {
        const dx = (x - cx) / width;
        const dz = Math.max(0, Math.abs(z - cz) - halfLength) / depth;
        transmission *= 1 - opacity * Math.exp(-dx * dx - dz * dz);
      }
      const offset = (row * shadowCanvas.width + col) * 4;
      shadowPixels.data.set([55, 60, 69, 255 * (1 - transmission)], offset);
    }
  }
  shadowCtx.putImageData(shadowPixels, 0, 0);
  const shadowTexture = new Texture(shadowCanvas);
  shadowTexture.colorSpace = SRGBColorSpace;
  shadowTexture.needsUpdate = true;
  const shadowPlane = new Mesh(new PlaneGeometry(shadowWidth, shadowDepth), new MeshBasicMaterial({
    map: shadowTexture, transparent: true, depthWrite: false, toneMapped: false,
  }));
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, .001, shadowCenterZ);
  scene.add(shadowPlane);

  const steamCanvas = document.createElement('canvas');
  steamCanvas.width = 176;
  steamCanvas.height = 256;
  const steamCtx = steamCanvas.getContext('2d');
  const steamTexture = new Texture(steamCanvas);
  steamTexture.colorSpace = SRGBColorSpace;
  const steam = new Mesh(new PlaneGeometry(.158,.23),new MeshBasicMaterial({
    map: steamTexture, transparent: true, depthWrite: false, toneMapped: false,
  }));
  steam.position.fromArray(steamOrigin);
  steam.position.y += .113;
  scene.add(steam);
  let steamTime = -Infinity;

  for (const spot of spots.filter(({screen}) => screen)) {
    // GLTFLoader strips periods from node names when making animation-safe names.
    const mesh = model.getObjectByName(spot.key.replace('.', ''));
    if (!mesh?.isMesh) throw new Error('Missing monitor surface ' + spot.key);
    spot.mesh = mesh;
    const position = mesh.geometry.getAttribute('position');
    const uv = mesh.geometry.getAttribute('uv');
    const uAxis = spot.across;
    const vAxis = spot.down;
    const uu = uAxis.lengthSq(), vv = vAxis.lengthSq(), uvDot = uAxis.dot(vAxis);
    const determinant = uu * vv - uvDot * uvDot;
    const relative = new Vector3();
    for (let i = 0; i < uv.count; i++) {
      mesh.localToWorld(relative.fromBufferAttribute(position, i)).sub(spot.corners[0]);
      const u = relative.dot(uAxis), v = relative.dot(vAxis);
      uv.setXY(i, (u * vv - v * uvDot) / determinant, (v * uu - u * uvDot) / determinant);
    }
    uv.needsUpdate = true;
    const texture = new Texture(spot.screen.canvas);
    texture.flipY = false;
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = anisotropy;
    // The renderer refreshes dynamic, non-power-of-two canvas maps.
    texture.needsUpdate = true;
    spot.texture = texture;
    mesh.material = new MeshPhysicalMaterial({
      color: 0x14181d, map: texture, emissive: 0xffffff, emissiveMap: texture,
      emissiveIntensity: .88, roughness: .38, metalness: .12, clearcoat: .83,
      clearcoatRoughness: .19, envMap, envMapIntensity: .40, side: mesh.material.side,
    });
  }

  viewport.replaceChildren(renderer.domElement);
  const panelPoints = Object.fromEntries(Object.entries(screenPanels).map(([key,panels]) => [key,panels.map(panel => panel.map(point))]));
  const cast = createScreenPicker(model, spots.filter(spot => spot.mesh).map(spot => spot.mesh));
  const hinge = model.getObjectByName('ThesisHinge');
  const spread = openBook.map(point);
  let opening = 0;
  let bookStarted = 0;
  let bookFrom = 0;
  let bookTo = 0;
  const markerProjection = new Vector3();
  const sample = new PerspectiveCamera();
  const poses = stops.map(([position,quaternion]) => ({
    position: point(position), quaternion: new Quaternion().fromArray(quaternion),
  }));
  const worldUp = new Vector3(0, 1, 0);
  const localRight = new Vector3(1, 0, 0);
  const right = new Vector3();
  const cameraDirection = new Vector3();
  const pivot = new Vector3();
  const roomCenter = new Vector3(-.25,.78,0);
  const rotation = new Quaternion();
  const pitchRotation = new Quaternion();
  const basePos = new Vector3();
  const baseQuat = new Quaternion();
  const offset = new Vector3();
  const panOffset = new Vector3();
  let approach;
  let lastVisibility = 0;
  let updateOcclusion = true;

  function resize() {
    const {width, height} = size;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2.5, Math.sqrt(5600000 / (width * height))));
    renderer.setSize(width, height, false);
  }

  function tourPose(progress) {
    const i = Math.min(lastStop - 1, Math.floor(progress));
    const t = ease(progress - i);
    basePos.lerpVectors(poses[i].position, poses[i+1].position, t);
    baseQuat.slerpQuaternions(poses[i].quaternion, poses[i+1].quaternion, t);
    cameraDirection.set(0, 0, -1).applyQuaternion(baseQuat);
    pivot.copy(basePos).addScaledVector(cameraDirection, basePos.distanceTo(roomCenter));
    rotation.setFromAxisAngle(worldUp, lookYaw);
    right.copy(localRight).applyQuaternion(baseQuat).applyQuaternion(rotation);
    offset.copy(basePos).sub(pivot);
    // Keep the eye above the floor at every zoom level. Limit the angle
    // before rotating so the camera stays pointed at the same pivot.
    const distance = Math.min(offset.length() * lookZoom, 6.5 - Math.hypot(pivot.x, pivot.z));
    const elevation = Math.asin(offset.y / offset.length());
    const minElevation = Math.asin(clamp((.36 - pivot.y) / distance, -1, 1));
    pitchRotation.setFromAxisAngle(right, Math.min(lookPitch, elevation - minElevation));
    rotation.premultiply(pitchRotation);
    offset.applyQuaternion(rotation).setLength(distance);
    basePos.copy(pivot).add(offset);
    baseQuat.premultiply(rotation);
    panOffset.set(lookPanX, lookPanY, 0).applyQuaternion(baseQuat);
    if (basePos.y + panOffset.y < .36) panOffset.y = .36 - basePos.y;
    basePos.add(panOffset);
    const radius = Math.hypot(basePos.x, basePos.z);
    if (radius > 6.5) {
      basePos.x *= 6.5 / radius;
      basePos.z *= 6.5 / radius;
    }
  }

  function focusPose(spot, position, quaternion) {
    const across = spot.key === 'Thesis' ? spread[1].clone().sub(spread[0]) : spot.across;
    const center = spot.key === 'Thesis' ? spread[0].clone().lerp(spread[2], .5) : spot.center;
    const normal = spot.normal.clone();
    const flat = spot.key === 'Thesis' || spot.key === 'Notebook';
    const facing = spot.screen ? normal.dot(camera.position.clone().sub(center)) : flat ? normal.y : normal.z;
    if (facing < 0) normal.negate();
    const fov = narrow.matches ? 47 : 28;
    const heightShare = spot.screen ? .77 : flat ? .47 : .43;
    const widthShare = spot.screen ? .87 : flat ? .60 : .56;
    const fit = Math.max(spot.down.length() / heightShare, across.length() / (camera.aspect * widthShare));
    const distance = Math.max(.10, fit / (2 * Math.tan(fov * Math.PI / 360)));
    sample.up.copy(spot.down).normalize().negate();
    const yaw = lookFocusYaw + (spot.screen ? 0 : flat ? .19 : -.23);
    const pitch = lookFocusPitch + (spot.screen ? 0 : flat ? .54 : -.21);
    normal.applyAxisAngle(sample.up, yaw).applyAxisAngle(across.clone().normalize(), pitch);
    sample.position.copy(center).addScaledVector(normal, distance * lookFocusZoom);
    sample.lookAt(center);
    position.copy(sample.position);
    quaternion.copy(sample.quaternion);
  }

  function focus(spot) {
    updateOcclusion = true;
    bookFrom = opening;
    bookTo = Number(spot?.key === 'Thesis');
    bookStarted = performance.now();
    approach = {
      start: performance.now(), from: camera.position.clone(), rotation: camera.quaternion.clone(),
      fromShift: camera.view?.offsetY ?? 0, to: new Vector3(), target: new Quaternion(), spot,
    };
  }

  function pick(x, y) {
    if (returning || approach && !approach.done) return;
    for (const spot of active?.screen ? [] : active ? [active] : spots.filter(spot => !spot.screen && spot.visible)) {
      const points = (active && spot.key === 'Thesis' ? spread : spot.corners)
        .map(corner => corner.clone().project(camera));
      if (points.some(p => Math.abs(p.z) >= 1)) continue;
      const px = x * 2 / size.width - 1, py = 1 - y * 2 / size.height;
      const crosses = points.map((p,i) => {
        const q = points[(i + 1) % points.length];
        return (q.x-p.x)*(py-p.y) - (q.y-p.y)*(px-p.x);
      });
      if (crosses.every(c => c >= 0) || crosses.every(c => c <= 0)) {
        const left = (points[0].x + points[3].x) / 2;
        const right = (points[1].x + points[2].x) / 2;
        return {spot, u: (px-left)/(right-left)};
      }
    }
    const hit = cast(2 * x / size.width - 1, 1 - 2 * y / size.height, camera);
    const spot = spots.find((item) => item.mesh === hit?.object);
    if (spot && hit.uv) return {spot, u: hit.uv.x, v: hit.uv.y};
  }

  function draw(time, changedScreens, cameraMoving) {
    const animateSteam = !motion.matches && time - steamTime > 42;
    const propsChanged = refreshProps();
    const bookMoving = opening !== bookTo;
    if (bookMoving) {
      const t = motion.matches ? 1 : clamp((time - bookStarted - (bookTo ? 280 : 0)) / 750, 0, 1);
      opening = bookFrom + (bookTo - bookFrom) * ease(t);
      hinge.rotation.z = Math.PI * opening;
      renderer.shadowMap.needsUpdate = true;
    }
    if (!propsChanged && !bookMoving && !redraw && !changedScreens && !cameraMoving && !animateSteam && (!approach || approach.done)) return;
    const {width, height} = size;
    if (!width || !height) return;
    tourPose(renderedScroll);
    camera.fov = narrow.matches ? 47 : 28;
    camera.aspect = width / height;
    const tourShift = narrow.matches ? height * .10 : 0;
    let shift = tourShift;
    if (approach) {
      const t = motion.matches ? 1 : clamp((time - approach.start) / 850, 0, 1);
      const fraction = ease(t);
      if (approach.spot) focusPose(approach.spot, approach.to, approach.target);
      else { approach.to.copy(basePos); approach.target.copy(baseQuat); }
      camera.position.lerpVectors(approach.from, approach.to, fraction);
      camera.quaternion.slerpQuaternions(approach.rotation, approach.target, fraction);
      shift = approach.fromShift + ((approach.spot ? 0 : tourShift) - approach.fromShift) * fraction;
      if (t === 1) {
        approach.done = true;
        if (!approach.spot) {
          approach = null;
          finishedReturning();
        }
      }
    } else {
      camera.position.copy(basePos);
      camera.quaternion.copy(baseQuat);
    }
    camera.setViewOffset(width, height, 0, shift, width, height);
    camera.updateMatrixWorld();
    for (const spot of changedScreens || []) spot.texture.needsUpdate = true;
    if (animateSteam || steamTime === -Infinity) {
      steamCtx.clearRect(0,0,176,256);
      drawSteam(steamCtx,88,252,255,motion.matches ? 0 : time);
      steamTexture.needsUpdate = true;
      steamTime = time;
    }
    steam.quaternion.copy(camera.quaternion);
    renderer.render(scene, camera);

    if (!active && !returning && (cameraMoving || redraw || updateOcclusion || time - lastVisibility > 180)) {
      const recast = updateOcclusion || time - lastVisibility > 66;
      for (const spot of spots) {
        markerProjection.copy(spot.center).project(camera);
        const {x, y, z} = markerProjection;
        const inside = Math.abs(x) < 1 && Math.abs(y) < 1 && Math.abs(z) < 1;
        // Test occlusion at the current camera pose before moving the marker.
        if (recast) spot.visible = inside && (!spot.screen || cast(x, y, camera)?.object === spot.mesh);
        updateMarker(spot, (x + 1) * width / 2, (1 - y) * height / 2, inside && spot.visible);
      }
      if (recast) lastVisibility = time;
      updateOcclusion = false;
    }
  }

  function projectFocus() {
    if (!active || !approach?.done || active.key === 'Thesis' && opening < .999) return;
    const corners = active.key === 'Thesis' ? spread : active.corners;
    return (panelPoints[active.key] ?? [corners]).map(panel => panel.map(corner => {
      const p = corner.clone().project(camera);
      return [(p.x+1)*size.width/2,(1-p.y)*size.height/2];
    }));
  }
  return {live: true, resize, draw, pick, focus, projectFocus, canDismiss: () => !approach || approach.done};
}

async function initialize() {
  try {
    view = await createLiveView();
  } catch (error) {
    console.info('Using rendered room views', error.message);
    loading('Preparing the rendered tour…');
    const {createRenderedView} = await import('./rendered-view.js');
    view = await createRenderedView({viewport, spots, byKey, deskProps, size: () => size,
      state: () => ({progress: renderedScroll, yaw: lookYaw, pitch: lookPitch, focusYaw: lookFocusYaw, focusPitch: lookFocusPitch, focusZoom: lookFocusZoom, active, returning}),
      redraw: () => { redraw = true; }, mark: updateMarker, returned: finishedReturning, motion});
  }
  view.resize();
  ready = true;
  $('load').hidden = view.live;
  $('load').textContent = 'Rendered tour';
  $('load').title = 'Live 3D is unavailable in this browser. You can still inspect the desk and use the screens.';
  orbit.disabled = !view.live;
  requestAnimationFrame((time) => {
    tick(time);
    requestAnimationFrame(() => {
      loading('Desk ready', 100);
      showRoom();
    });
  });
}

function tick(time) {
  const dt = Math.min(75, time - (previousFrameTime ?? time - 16));
  previousFrameTime = time;
  const a = motion.matches ? 1 : 1 - Math.exp(-dt / 115);
  const old = [renderedScroll, lookYaw, lookPitch, lookZoom, lookPanX, lookPanY, lookFocusYaw, lookFocusPitch, lookFocusZoom];
  function follow(value, goal) {
    return Math.abs(goal - value) < .0004 ? goal : value + (goal - value) * a;
  }
  renderedScroll = follow(renderedScroll, scrolling);
  lookYaw = follow(lookYaw, yaw);
  lookPitch = follow(lookPitch, pitch);
  lookZoom = follow(lookZoom, zoom);
  lookPanX = follow(lookPanX, panX);
  lookPanY = follow(lookPanY, panY);
  lookFocusYaw = follow(lookFocusYaw, focusYaw);
  lookFocusPitch = follow(lookFocusPitch, focusPitch);
  lookFocusZoom = follow(lookFocusZoom, focusZoom);
  const moving = old.some((value, i) => value !== [renderedScroll, lookYaw, lookPitch, lookZoom, lookPanX, lookPanY, lookFocusYaw, lookFocusPitch, lookFocusZoom][i]);
  const changed = spots.filter(({screen}) => screen?.draw(time));
  view.draw(time, changed.length ? changed : null, moving);
  const panels = view.projectFocus();
  windows.align(panels, !!active?.screen);
  const quad = panels?.[0];
  bookPages.draw(['Thesis','Notebook'].includes(active?.key) ? quad : null, size, time);
  redraw = false;
  requestAnimationFrame(tick);
}

initialize().catch((error) => {
  console.error(error);
  retry.hidden = false;
  loading('The desk could not load.');
  progress.hidden = true;
});
