import * as THREE from "three";

const OBSIDIAN = new THREE.Color("#12100e");
const OBSIDIAN_EDGE = new THREE.Color("#1c1814");
const GOLD = new THREE.Color("#c9a227");
const GOLD_BRIGHT = new THREE.Color("#f0d78c");
const METAL = new THREE.Color("#8a7a5a");

function matteBody() {
  return new THREE.MeshStandardMaterial({
    color: OBSIDIAN,
    roughness: 0.72,
    metalness: 0.18,
  });
}

function brushedGold() {
  return new THREE.MeshStandardMaterial({
    color: GOLD,
    roughness: 0.38,
    metalness: 0.92,
  });
}

function roundedShell({ width, height, depth, radius, segments = 10 }) {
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
    bevelThickness: Math.min(0.018, depth * 0.2),
    bevelSize: Math.min(0.014, depth * 0.16),
    bevelSegments: 2,
    curveSegments: segments,
  });
  geo.center();
  return geo;
}

function makeScreen(width, height) {
  const geo = new THREE.PlaneGeometry(width, height);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "screen";
  return mesh;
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

function goldRimStrip(width, y, z) {
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.9, 0.014, 0.02),
    brushedGold()
  );
  strip.position.set(0, y, z);
  return strip;
}

/**
 * Procedural guest smartphone — matte obsidian body, open bezel, crisp screen.
 */
export function createPhone(texture) {
  const group = new THREE.Group();
  group.name = "phone";

  const width = 1.08;
  const height = 2.22;
  const depth = 0.1;
  const bezel = 0.06;

  const body = new THREE.Mesh(
    roundedShell({ width, height, depth, radius: 0.14 }),
    matteBody()
  );
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Sit screen past extruded bevel so textures are never occluded
  const frontZ = depth / 2 + 0.03;
  const edgeMat = brushedGold();
  const edgeTop = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.04, 0.02, 0.016),
    edgeMat
  );
  edgeTop.position.set(0, height / 2 - 0.025, frontZ - 0.01);
  group.add(edgeTop);
  const edgeBot = edgeTop.clone();
  edgeBot.position.y = -height / 2 + 0.025;
  group.add(edgeBot);

  const screenW = width - bezel * 2;
  const screenH = height - bezel * 2.15;
  const screen = makeScreen(screenW, screenH);
  screen.position.z = frontZ;
  if (texture) applyScreenTexture(screen, texture);
  group.add(screen);

  // Subtle glass sheen — additive-ish plane, never covers texture
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(screenW, screenH),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
    })
  );
  glass.position.z = frontZ + 0.004;
  group.add(glass);

  const island = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.028, 0.16, 4, 8),
    new THREE.MeshStandardMaterial({
      color: OBSIDIAN_EDGE,
      roughness: 0.35,
      metalness: 0.7,
    })
  );
  island.rotation.z = Math.PI / 2;
  island.position.set(0, height / 2 - 0.11, frontZ + 0.006);
  group.add(island);

  group.add(goldRimStrip(width, -height / 2 + 0.045, frontZ + 0.002));

  const sideButton = new THREE.Mesh(
    new THREE.BoxGeometry(0.018, 0.2, 0.035),
    brushedGold()
  );
  sideButton.position.set(width / 2 + 0.004, 0.22, 0);
  group.add(sideButton);

  group.userData = {
    kind: "phone",
    screen,
    setTexture(tex) {
      applyScreenTexture(screen, tex);
    },
  };

  return group;
}

/**
 * Kitchen / owner tablet — landscape, brushed-gold accents, open screen.
 */
export function createTablet(texture) {
  const group = new THREE.Group();
  group.name = "tablet";

  const width = 2.55;
  const height = 1.78;
  const depth = 0.085;
  const bezel = 0.075;

  const body = new THREE.Mesh(
    roundedShell({ width, height, depth, radius: 0.1 }),
    matteBody()
  );
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const metalMat = new THREE.MeshStandardMaterial({
    color: METAL,
    roughness: 0.42,
    metalness: 0.85,
  });
  const frontZ = depth / 2 + 0.03;
  const lip = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.06, 0.018, 0.014),
    metalMat
  );
  lip.position.set(0, height / 2 - 0.03, frontZ - 0.01);
  group.add(lip);

  const screenW = width - bezel * 2;
  const screenH = height - bezel * 2;
  const screen = makeScreen(screenW, screenH);
  screen.position.z = frontZ;
  if (texture) applyScreenTexture(screen, texture);
  group.add(screen);

  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(screenW, screenH),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.05,
      depthWrite: false,
    })
  );
  glass.position.z = frontZ + 0.004;
  group.add(glass);

  const cam = new THREE.Mesh(
    new THREE.CircleGeometry(0.022, 16),
    new THREE.MeshStandardMaterial({
      color: GOLD_BRIGHT,
      roughness: 0.25,
      metalness: 0.9,
      emissive: GOLD,
      emissiveIntensity: 0.2,
    })
  );
  cam.position.set(0, height / 2 - 0.055, frontZ + 0.006);
  group.add(cam);

  group.add(goldRimStrip(width, -height / 2 + 0.04, frontZ + 0.002));

  group.userData = {
    kind: "tablet",
    screen,
    setTexture(tex) {
      applyScreenTexture(screen, tex);
    },
  };

  return group;
}

export { GOLD, OBSIDIAN };
