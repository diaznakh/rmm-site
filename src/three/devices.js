import * as THREE from "three";

const TITANIUM = new THREE.Color("#2a2724");
const TITANIUM_EDGE = new THREE.Color("#3a3530");
const GOLD = new THREE.Color("#c9a227");
const GOLD_BRIGHT = new THREE.Color("#f0d78c");

function titaniumBody() {
  return new THREE.MeshStandardMaterial({
    color: TITANIUM,
    roughness: 0.42,
    metalness: 0.85,
    envMapIntensity: 1.15,
  });
}

function brushedGold() {
  return new THREE.MeshStandardMaterial({
    color: GOLD,
    roughness: 0.32,
    metalness: 1,
    envMapIntensity: 1.4,
    emissive: new THREE.Color("#4a3a12"),
    emissiveIntensity: 0.08,
  });
}

function roundedShell({ width, height, depth, radius, segments = 12 }) {
  const shape = new THREE.Shape();
  const w = width / 2;
  const h = height / 2;
  const r = Math.min(radius, w, h);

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
    bevelThickness: Math.min(0.01, depth * 0.22),
    bevelSize: Math.min(0.008, depth * 0.18),
    bevelSegments: 3,
    curveSegments: segments,
  });
  geo.center();
  return geo;
}

function makeScreen(width, height) {
  const geo = new THREE.PlaneGeometry(width, height);
  // Tone-mapped + slightly dimmed so UnrealBloom doesn't wash UI screens
  const mat = new THREE.MeshBasicMaterial({
    color: 0xe8e4dc,
    toneMapped: true,
  });
  return new THREE.Mesh(geo, mat);
}

function applyScreenTexture(screen, tex) {
  if (!tex) return;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  const prev = screen.material.map;
  screen.material.map = tex;
  screen.material.needsUpdate = true;
  if (prev && prev !== tex) prev.dispose();
}

function glassOverlay(width, height) {
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0,
      roughness: 0.05,
      transmission: 0.9,
      thickness: 0.02,
      transparent: true,
      opacity: 0.12,
      envMapIntensity: 1.2,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      depthWrite: false,
    })
  );
}

/**
 * Ultra-slim precision guest smartphone — glass + titanium + gold chamfer.
 */
export function createPhone(texture) {
  const group = new THREE.Group();
  group.name = "phone";

  const width = 0.86;
  const height = 1.78;
  const depth = 0.048;
  const bezel = 0.038;

  const body = new THREE.Mesh(
    roundedShell({ width, height, depth, radius: 0.11 }),
    titaniumBody()
  );
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const frontZ = depth / 2 + 0.018;

  // Thin gold chamfer rim (top/bottom only — luxury industrial)
  const edgeMat = brushedGold();
  const edgeTop = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.06, 0.01, 0.01),
    edgeMat
  );
  edgeTop.position.set(0, height / 2 - 0.018, frontZ - 0.008);
  group.add(edgeTop);
  const edgeBot = edgeTop.clone();
  edgeBot.position.y = -height / 2 + 0.018;
  group.add(edgeBot);

  const sideGold = new THREE.Mesh(
    new THREE.BoxGeometry(0.008, height * 0.35, 0.012),
    edgeMat
  );
  sideGold.position.set(width / 2 + 0.001, 0.12, 0);
  group.add(sideGold);

  const screenW = width - bezel * 2;
  const screenH = height - bezel * 2.1;
  const screen = makeScreen(screenW, screenH);
  screen.position.z = frontZ;
  if (texture) applyScreenTexture(screen, texture);
  group.add(screen);

  const glass = glassOverlay(screenW, screenH);
  glass.position.z = frontZ + 0.003;
  group.add(glass);

  const island = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.02, 0.12, 4, 8),
    new THREE.MeshStandardMaterial({
      color: TITANIUM_EDGE,
      roughness: 0.3,
      metalness: 0.9,
    })
  );
  island.rotation.z = Math.PI / 2;
  island.position.set(0, height / 2 - 0.09, frontZ + 0.004);
  group.add(island);

  group.userData = {
    kind: "phone",
    screen,
    setTexture(tex) {
      applyScreenTexture(screen, tex);
    },
    setEnvMap(env) {
      group.traverse((obj) => {
        if (obj.isMesh && obj.material && obj.material.isMeshStandardMaterial) {
          obj.material.envMap = env;
          obj.material.needsUpdate = true;
        }
        if (obj.isMesh && obj.material && obj.material.isMeshPhysicalMaterial) {
          obj.material.envMap = env;
          obj.material.needsUpdate = true;
        }
      });
    },
  };

  return group;
}

/**
 * Ultra-slim kitchen / owner tablet.
 */
export function createTablet(texture) {
  const group = new THREE.Group();
  group.name = "tablet";

  const width = 2.05;
  const height = 1.42;
  const depth = 0.042;
  const bezel = 0.05;

  const body = new THREE.Mesh(
    roundedShell({ width, height, depth, radius: 0.08 }),
    titaniumBody()
  );
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const frontZ = depth / 2 + 0.018;

  const lip = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.08, 0.01, 0.008),
    brushedGold()
  );
  lip.position.set(0, height / 2 - 0.022, frontZ - 0.006);
  group.add(lip);

  const screenW = width - bezel * 2;
  const screenH = height - bezel * 2;
  const screen = makeScreen(screenW, screenH);
  screen.position.z = frontZ;
  if (texture) applyScreenTexture(screen, texture);
  group.add(screen);

  const glass = glassOverlay(screenW, screenH);
  glass.position.z = frontZ + 0.003;
  group.add(glass);

  const cam = new THREE.Mesh(
    new THREE.CircleGeometry(0.016, 16),
    new THREE.MeshStandardMaterial({
      color: GOLD_BRIGHT,
      roughness: 0.2,
      metalness: 1,
      emissive: GOLD,
      emissiveIntensity: 0.2,
    })
  );
  cam.position.set(0, height / 2 - 0.04, frontZ + 0.004);
  group.add(cam);

  group.userData = {
    kind: "tablet",
    screen,
    setTexture(tex) {
      applyScreenTexture(screen, tex);
    },
    setEnvMap(env) {
      group.traverse((obj) => {
        if (obj.isMesh && obj.material && obj.material.envMapIntensity != null) {
          obj.material.envMap = env;
          obj.material.needsUpdate = true;
        }
      });
    },
  };

  return group;
}

export { GOLD };
