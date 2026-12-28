import * as THREE from "three";
import { createPhone, createTablet } from "./devices.js";
import { createAtmosphere } from "./atmosphere.js";
import { createTicketPulse } from "./ticketPulse.js";
import {
  CHAPTERS,
  poseForChapter,
  heroPose,
  lerpPose,
  screenUrl,
} from "./chapters.js";

const textureCache = new Map();
const loader = new THREE.TextureLoader();

function loadTexture(key) {
  if (!key) return Promise.resolve(null);
  if (textureCache.has(key)) return Promise.resolve(textureCache.get(key));
  return new Promise((resolve) => {
    loader.load(
      screenUrl(key),
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        textureCache.set(key, tex);
        resolve(tex);
      },
      undefined,
      () => resolve(null)
    );
  });
}

function applyPose(obj, pos, rot, scale) {
  obj.position.set(pos.x, pos.y, pos.z);
  obj.rotation.set(rot.x, rot.y, rot.z);
  obj.scale.setScalar(Math.max(0.001, scale));
}

/**
 * Persistent WebGL stage for hero + 13-chapter scroll walkthrough.
 */
export function createStage(canvas, options = {}) {
  const reduceMotion = options.reduceMotion ?? false;
  const isMobile = options.isMobile ?? false;
  const onChapter = options.onChapter ?? (() => {});

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isMobile,
    alpha: true,
    powerPreference: isMobile ? "low-power" : "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = !isMobile;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 40);
  camera.position.set(0, 0.4, 5.2);

  // Lights — warm gold rim + cool fill
  const ambient = new THREE.AmbientLight(0x2a241c, 0.55);
  scene.add(ambient);

  const key = new THREE.DirectionalLight(0xffe6b0, 1.35);
  key.position.set(3.5, 4.5, 3.2);
  key.castShadow = !isMobile;
  if (key.castShadow) {
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 16;
  }
  scene.add(key);

  const rimGold = new THREE.DirectionalLight(0xf0d78c, 1.6);
  rimGold.position.set(-4.5, 2.2, -2.5);
  scene.add(rimGold);

  const rimCool = new THREE.DirectionalLight(0x9eb6ff, 0.45);
  rimCool.position.set(2.5, -1.5, -3);
  scene.add(rimCool);

  const fill = new THREE.PointLight(0xc9a227, 18, 12, 2);
  fill.position.set(0, 1.2, 2.4);
  scene.add(fill);

  const atmosphere = createAtmosphere(scene);
  const pulse = createTicketPulse();
  scene.add(pulse.group);

  const phone = createPhone(null);
  const tablet = createTablet(null);
  scene.add(phone);
  scene.add(tablet);

  let width = 1;
  let height = 1;
  let running = false;
  let visible = true;
  let idle = false;
  let raf = 0;
  let lastTs = performance.now();
  let chapterIndex = 0;
  let scrollT = 0; // -0.15 hero … 0..1 walkthrough
  let targetScrollT = 0;
  let mouse = { x: 0, y: 0 };
  let smoothMouse = { x: 0, y: 0 };
  let currentPhoneKey = null;
  let currentTabletKey = null;
  let disposed = false;

  async function ensureTextures(ch) {
    const [pTex, tTex] = await Promise.all([
      loadTexture(ch.phone),
      loadTexture(ch.tablet),
    ]);
    if (disposed) return;
    if (ch.phone && ch.phone !== currentPhoneKey && pTex) {
      phone.userData.setTexture(pTex);
      currentPhoneKey = ch.phone;
    }
    if (ch.tablet && ch.tablet !== currentTabletKey && tTex) {
      tablet.userData.setTexture(tTex);
      currentTabletKey = ch.tablet;
    }
  }

  // Preload hero + early walkthrough screens (phone + tablet)
  void ensureTextures(CHAPTERS[0]).catch(() => {});
  void loadTexture("01-welcome-hub")
    .then((tex) => {
      if (tex && !disposed) {
        phone.userData.setTexture(tex);
        currentPhoneKey = "01-welcome-hub";
      }
    })
    .catch(() => {});
  void loadTexture("09-kds")
    .then((tex) => {
      if (tex && !disposed) {
        tablet.userData.setTexture(tex);
        currentTabletKey = "09-kds";
      }
    })
    .catch(() => {});
  void loadTexture("14-houseboat-hub").catch(() => {});
  void loadTexture("11-owner").catch(() => {});

  function resize() {
    const parent = canvas.parentElement || canvas;
    width = parent.clientWidth || window.innerWidth;
    height = parent.clientHeight || window.innerHeight;
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
  }

  function poseAt(t) {
    const ratio = width / Math.max(1, height);
    if (t <= 0) {
      // Blend hero → chapter 0 as t approaches 0 from negative
      const hero = heroPose(ratio);
      const first = poseForChapter(CHAPTERS[0], ratio);
      const u = THREE.MathUtils.clamp((t + 0.2) / 0.2, 0, 1);
      return lerpPose(hero, first, u);
    }
    const max = CHAPTERS.length - 1;
    const f = THREE.MathUtils.clamp(t, 0, 1) * max;
    const i0 = Math.floor(f);
    const i1 = Math.min(max, i0 + 1);
    const local = f - i0;
    // Smoothstep between chapters
    const s = local * local * (3 - 2 * local);
    const a = poseForChapter(CHAPTERS[i0], ratio);
    const b = poseForChapter(CHAPTERS[i1], ratio);
    return lerpPose(a, b, s);
  }

  function syncChapterFromScroll(t) {
    if (t < 0) {
      if (chapterIndex !== -1) {
        chapterIndex = -1;
        onChapter(-1, null);
      }
      return;
    }
    const idx = Math.round(THREE.MathUtils.clamp(t, 0, 1) * (CHAPTERS.length - 1));
    if (idx !== chapterIndex) {
      chapterIndex = idx;
      const ch = CHAPTERS[idx];
      void ensureTextures(ch).catch(() => {});
      // Prefetch neighbors
      if (CHAPTERS[idx + 1]) void ensureTextures(CHAPTERS[idx + 1]).catch(() => {});
      onChapter(idx, ch);
    }
  }

  function renderFrame(now) {
    if (!running || disposed) return;
    raf = requestAnimationFrame(renderFrame);
    if (!visible || idle) return;

    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;

    if (reduceMotion) {
      scrollT = targetScrollT;
      smoothMouse.x = 0;
      smoothMouse.y = 0;
    } else {
      scrollT += (targetScrollT - scrollT) * (1 - Math.exp(-dt * 6));
      smoothMouse.x += (mouse.x - smoothMouse.x) * (1 - Math.exp(-dt * 4));
      smoothMouse.y += (mouse.y - smoothMouse.y) * (1 - Math.exp(-dt * 4));
    }

    syncChapterFromScroll(scrollT);
    const pose = poseAt(scrollT);

    // Mouse parallax tilt on devices + camera
    const parallax = reduceMotion || isMobile ? 0 : 1;
    camera.position.set(
      pose.camPos.x + smoothMouse.x * 0.35 * parallax,
      pose.camPos.y + smoothMouse.y * 0.2 * parallax,
      pose.camPos.z
    );
    camera.lookAt(
      pose.camTarget.x,
      pose.camTarget.y,
      pose.camTarget.z
    );

    applyPose(
      phone,
      {
        x: pose.phonePos.x + smoothMouse.x * 0.12 * parallax,
        y: pose.phonePos.y + smoothMouse.y * 0.08 * parallax,
        z: pose.phonePos.z,
      },
      {
        x: pose.phoneRot.x + smoothMouse.y * 0.12 * parallax,
        y: pose.phoneRot.y + smoothMouse.x * 0.2 * parallax,
        z: pose.phoneRot.z,
      },
      pose.phoneScale
    );

    applyPose(
      tablet,
      {
        x: pose.tabletPos.x + smoothMouse.x * 0.08 * parallax,
        y: pose.tabletPos.y + smoothMouse.y * 0.05 * parallax,
        z: pose.tabletPos.z,
      },
      {
        x: pose.tabletRot.x + smoothMouse.y * 0.08 * parallax,
        y: pose.tabletRot.y - smoothMouse.x * 0.12 * parallax,
        z: pose.tabletRot.z,
      },
      pose.tabletScale
    );

    phone.visible = pose.phoneScale > 0.05;
    tablet.visible = pose.tabletScale > 0.05;

    // Gentle idle float
    if (!reduceMotion) {
      const t = now * 0.001;
      phone.position.y += Math.sin(t * 0.9) * 0.015;
      tablet.position.y += Math.sin(t * 0.7 + 1.2) * 0.012;
      atmosphere.update(t, 1);
    }

    // Ticket pulse on order-firing chapters
    const ch =
      chapterIndex >= 0 ? CHAPTERS[chapterIndex] : null;
    const pulseOn = Boolean(ch?.pulse) && !reduceMotion;
    pulse.setActive(pulseOn);
    if (pulseOn) {
      const from = phone.position.clone().add(new THREE.Vector3(0.2, 0.4, 0.2));
      const to = tablet.position.clone().add(new THREE.Vector3(-0.3, 0.2, 0.2));
      pulse.setEndpoints(from, to);
      pulse.update(dt);
    }

    renderer.render(scene, camera);
  }

  function start() {
    if (running || disposed) return;
    running = true;
    lastTs = performance.now();
    raf = requestAnimationFrame(renderFrame);
  }

  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  const onResize = () => resize();
  window.addEventListener("resize", onResize, { passive: true });

  const onVis = () => {
    visible = !document.hidden;
    if (visible && running) lastTs = performance.now();
  };
  document.addEventListener("visibilitychange", onVis);

  resize();
  start();

  return {
    CHAPTERS,
    resize,
    start,
    stop,
    setScrollProgress(t) {
      targetScrollT = t;
    },
    setMouse(nx, ny) {
      mouse.x = nx;
      mouse.y = ny;
    },
    setIdle(v) {
      idle = v;
    },
    getChapterIndex: () => chapterIndex,
    dispose() {
      disposed = true;
      stop();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVis);
      atmosphere.dispose();
      pulse.dispose();
      renderer.dispose();
    },
  };
}

export { CHAPTERS };
