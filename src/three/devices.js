import * as THREE from "three";

const TITANIUM = new THREE.Color("#3a3734");
const BEZEL = new THREE.Color("#0a0a0c");
const GOLD = new THREE.Color("#c4a574");
const GOLD_SOFT = new THREE.Color("#b8925a");

function frameMaterial() {
  return new THREE.MeshStandardMaterial({
    color: TITANIUM,
    metalness: 0.82,
    roughness: 0.28,
    envMapIntensity: 1.15,
  });
}

function goldAccent() {
  return new THREE.MeshStandardMaterial({
    color: GOLD,
    metalness: 1,
    roughness: 0.28,
    envMapIntensity: 1.2,
  });
}

function bezelMaterial() {
  return new THREE.MeshStandardMaterial({
    color: BEZEL,
    metalness: 0.35,
    roughness: 0.55,
    envMapIntensity: 0.35,
  });
}

/** Smooth rounded chassis — luxury extrude with proper bevel. */
function bevelThicknessSafe(depth) {
  return Math.max(0.028, depth * 0.55 + 0.018);
}

function roundedChassis({ width, height, depth, radius }) {
  const shape = new THREE.Shape();
  const w = width / 2;
  const h = height / 2;
  const r = Math.min(radius, w * 0.45, h * 0.45);

  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h);
  shape.quadraticCurveTo(w, -h, w, -h + r);
  shape.lineTo(w, h - r);
  shape.quadraticCurveTo(w, h, w - r, h);
  shape.lineTo(-w + r, h);
  shape.quadraticCurveTo(-w, h, -w, h - r);
  shape.lineTo(-w, -h + r);
  shape.quadraticCurveTo(-w, -h, -w + r, -h);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 8,
    curveSegments: 32,
  });
  geo.center();
  return geo;
}

function makeScreen(width, height, maxAniso) {
  const geo = new THREE.PlaneGeometry(width, height);
  // toneMapped:false keeps UI crisp and bright against dark studio
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.maxAniso = maxAniso;
  return mesh;
}

function applyScreenTexture(screen, tex, maxAniso = 8) {
  if (!tex) return;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  const prev = screen.material.map;
  screen.material.map = tex;
  screen.material.needsUpdate = true;
  if (prev && prev !== tex) prev.dispose();
}

function glassPlate(width, height) {
  // Lightweight specular sheen — no transmission (avoids black screens with alpha canvas)
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.15,
      roughness: 0.12,
      transparent: true,
      opacity: 0.06,
      envMapIntensity: 0.7,
      depthWrite: false,
    })
  );
}

function applyEnv(group, env) {
  group.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((m) => {
      if (m.envMapIntensity != null) {
        m.envMap = env;
        m.needsUpdate = true;
      }
    });
  });
}

/**
 * Precision-machined guest smartphone — ultra-thin titanium + gold chamfer.
 * ~7.5mm visual depth vs height (not a brick).
 */
export function createPhone(texture, maxAniso = 8) {
  const group = new THREE.Group();
  group.name = "phone";

  // Aspect ~19.5:9 phone, depth ~7.5mm scale
  const width = 0.78;
  const height = 1.68;
  const depth = 0.038;
  const bezel = 0.032;

  const body = new THREE.Mesh(
    roundedChassis({ width, height, depth, radius: 0.1 }),
    frameMaterial()
  );
  group.add(body);

  // Sit past bevel so screen is never buried in chassis
  const frontZ = depth / 2 + bevelThicknessSafe(depth);

  // Recessed jet-black inner bezel
  const inset = new THREE.Mesh(
    new THREE.PlaneGeometry(width - 0.028, height - 0.028),
    bezelMaterial()
  );
  inset.position.z = frontZ - 0.006;
  group.add(inset);

  // Hairline champagne-gold chamfer (top edge accent)
  const lip = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.1, 0.006, 0.006),
    goldAccent()
  );
  lip.position.set(0, height / 2 - 0.02, frontZ - 0.01);
  group.add(lip);

  const sideLip = new THREE.Mesh(
    new THREE.BoxGeometry(0.005, height * 0.28, 0.007),
    goldAccent()
  );
  sideLip.position.set(width / 2 + 0.001, 0.08, 0);
  group.add(sideLip);

  const screenW = width - bezel * 2;
  const screenH = height - bezel * 2.15;
  const screen = makeScreen(screenW, screenH, maxAniso);
  screen.position.z = frontZ;
  if (texture) applyScreenTexture(screen, texture, maxAniso);
  group.add(screen);

  const glass = glassPlate(screenW, screenH);
  glass.position.z = frontZ + 0.003;
  group.add(glass);

  // Dynamic Island
  const island = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.016, 0.1, 4, 10),
    new THREE.MeshStandardMaterial({
      color: BEZEL,
      metalness: 0.6,
      roughness: 0.35,
    })
  );
  island.rotation.z = Math.PI / 2;
  island.position.set(0, height / 2 - 0.075, frontZ + 0.003);
  group.add(island);

  group.userData = {
    kind: "phone",
    screen,
    setTexture(tex) {
      applyScreenTexture(screen, tex, maxAniso);
    },
    setEnvMap(env) {
      applyEnv(group, env);
    },
  };

  return group;
}

/**
 * Precision-machined KDS / owner tablet — landscape architectural thinness.
 */
export function createTablet(texture, maxAniso = 8) {
  const group = new THREE.Group();
  group.name = "tablet";

  const width = 1.92;
  const height = 1.28;
  const depth = 0.034;
  const bezel = 0.042;

  const body = new THREE.Mesh(
    roundedChassis({ width, height, depth, radius: 0.07 }),
    frameMaterial()
  );
  group.add(body);

  const frontZ = depth / 2 + bevelThicknessSafe(depth);

  const inset = new THREE.Mesh(
    new THREE.PlaneGeometry(width - 0.036, height - 0.036),
    bezelMaterial()
  );
  inset.position.z = frontZ - 0.006;
  group.add(inset);

  const lip = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.12, 0.006, 0.006),
    goldAccent()
  );
  lip.position.set(0, height / 2 - 0.018, frontZ - 0.01);
  group.add(lip);

  const screenW = width - bezel * 2;
  const screenH = height - bezel * 2;
  const screen = makeScreen(screenW, screenH, maxAniso);
  screen.position.z = frontZ;
  if (texture) applyScreenTexture(screen, texture, maxAniso);
  group.add(screen);

  const glass = glassPlate(screenW, screenH);
  glass.position.z = frontZ + 0.003;
  group.add(glass);

  const cam = new THREE.Mesh(
    new THREE.CircleGeometry(0.012, 20),
    new THREE.MeshStandardMaterial({
      color: GOLD_SOFT,
      metalness: 1,
      roughness: 0.22,
    })
  );
  cam.position.set(0, height / 2 - 0.032, frontZ + 0.003);
  group.add(cam);

  group.userData = {
    kind: "tablet",
    screen,
    setTexture(tex) {
      applyScreenTexture(screen, tex, maxAniso);
    },
    setEnvMap(env) {
      applyEnv(group, env);
    },
  };

  return group;
}

/** Soft contact-shadow disc (baked radial canvas — 1 draw call). */
export function createContactShadow() {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.05,
    size / 2,
    size / 2,
    size * 0.48
  );
  g.addColorStop(0, "rgba(0,0,0,0.42)");
  g.addColorStop(0.45, "rgba(0,0,0,0.14)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 2.4),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.92;
  mesh.name = "contactShadow";
  return mesh;
}

/** Tiny softbox studio for PMREM — 3 rect lights, no RoomEnvironment bloat. */
export function createSoftboxStudio() {
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x0c0d12);

  const makeBox = (w, h, color, intensity, pos, rot) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
    );
    m.position.copy(pos);
    m.rotation.set(rot.x, rot.y, rot.z);
    // Boost perceived softbox energy via color brightness
    m.material.color.multiplyScalar(intensity);
    studio.add(m);
  };

  // Warm key softbox
  makeBox(4, 3, 0xffe8c8, 2.2, new THREE.Vector3(3.5, 2.2, 2.5), {
    x: -0.35,
    y: -0.7,
    z: 0,
  });
  // Cool rim
  makeBox(3, 4, 0xc8d4ff, 1.4, new THREE.Vector3(-3.2, 1.5, -1.5), {
    x: 0.2,
    y: 0.9,
    z: 0,
  });
  // Soft fill / floor bounce
  makeBox(5, 5, 0xe8e0d4, 0.7, new THREE.Vector3(0, -2.5, 1), {
    x: Math.PI / 2,
    y: 0,
    z: 0,
  });

  return studio;
}
