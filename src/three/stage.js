import * as THREE from "three";
import {
  createPhone,
  createTablet,
  createContactShadow,
  createSoftboxStudio,
} from "./devices.js";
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

function loadTexture(key, maxAniso) {
  if (!key) return Promise.resolve(null);
  if (textureCache.has(key)) return Promise.resolve(textureCache.get(key));
  return new Promise((resolve) => {
    loader.load(
      screenUrl(key),
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = maxAniso;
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
 * Lean studio WebGL stage — phone + tablet only.
 * Direct single-pass render, no EffectComposer / bloom / sky shaders.
 */
export function createStage(canvas, options = {}) {
  const reduceMotion = options.reduceMotion ?? false;
  const isMobile = options.isMobile ?? false;
  const onChapter = options.onChapter ?? (() => {});

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setClearColor(0x000000, 0);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 40);
  camera.position.set(0.15, 0.4, 4.9);

  // Softbox PMREM (tiny virtual studio — not RoomEnvironment)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const studio = createSoftboxStudio();
  const envRT = pmrem.fromScene(studio, 0.04);
  scene.environment = envRT.texture;
  studio.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) o.material.dispose();
  });

  // Studio lights — readable bezels + bright screens (3 directional + ambient)
  const ambient = new THREE.AmbientLight(0x2a2e38, 0.75);
  scene.add(ambient);

  const key = new THREE.DirectionalLight(0xfff0dc, 2.4);
  key.position.set(4.2, 5.0, 4.0);
  scene.add(key);

  const rim = new THREE.DirectionalLight(0xc8d4ff, 1.1);
  rim.position.set(-4.0, 2.2, -2.5);
  scene.add(rim);

  const fill = new THREE.DirectionalLight(0xf0ebe3, 0.7);
  fill.position.set(0.2, -0.5, 4);
  scene.add(fill);

  const contactShadow = createContactShadow();
  scene.add(contactShadow);

  const phone = createPhone(null, maxAniso);
  const tablet = createTablet(null, maxAniso);
  phone.userData.setEnvMap?.(envRT.texture);
  tablet.userData.setEnvMap?.(envRT.texture);
  scene.add(phone);
  scene.add(tablet);

  const pulse = createTicketPulse();
  scene.add(pulse.group);

  let width = 1;
  let height = 1;
  let running = false;
  let visible = true;
  let idle = false;
  let raf = 0;
  let lastTs = performance.now();
  let chapterIndex = -1;
  let scrollT = -0.2;
  let targetScrollT = -0.2;
  let mouse = { x: 0, y: 0 };
  let smoothMouse = { x: 0, y: 0 };
  let currentPhoneKey = null;
  let currentTabletKey = null;
  let disposed = false;
  // Reused vectors — zero per-frame allocations
  const _from = new THREE.Vector3();
  const _to = new THREE.Vector3();

  async function ensureTextures(ch) {
    const [pTex, tTex] = await Promise.all([
      loadTexture(ch.phone, maxAniso),
      loadTexture(ch.tablet, maxAniso),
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

  void ensureTextures(CHAPTERS[0]).catch(() => {});
  void loadTexture("09-kds", maxAniso)
    .then((tex) => {
      if (tex && !disposed) {
        tablet.userData.setTexture(tex);
        currentTabletKey = "09-kds";
      }
    })
    .catch(() => {});
  void loadTexture("14-houseboat-hub", maxAniso).catch(() => {});
  void loadTexture("11-owner", maxAniso).catch(() => {});

  function resize() {
    const parent = canvas.parentElement || canvas;
    width = parent.clientWidth || window.innerWidth;
    height = parent.clientHeight || window.innerHeight;
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height, false);
  }

  function poseAt(t) {
    const ratio = width / Math.max(1, height);
    if (t <= 0) {
      const hero = heroPose(ratio);
      const first = poseForChapter(CHAPTERS[0], ratio);
      const u = THREE.MathUtils.clamp((t + 0.2) / 0.2, 0, 1);
      // Ease hero hold — stay on hero composition longer
      const eased = u * u * (3 - 2 * u);
      return lerpPose(hero, first, eased * 0.85);
    }
    const max = CHAPTERS.length - 1;
    const f = THREE.MathUtils.clamp(t, 0, 1) * max;
    const i0 = Math.floor(f);
    const i1 = Math.min(max, i0 + 1);
    const local = f - i0;
    const s = local * local * (3 - 2 * local);
    return lerpPose(
      poseForChapter(CHAPTERS[i0], ratio),
      poseForChapter(CHAPTERS[i1], ratio),
      s
    );
  }

  function syncChapterFromScroll(t) {
    if (t < 0) {
      if (chapterIndex !== -1) {
        chapterIndex = -1;
        onChapter(-1, null);
      }
      return;
    }
    const idx = Math.round(
      THREE.MathUtils.clamp(t, 0, 1) * (CHAPTERS.length - 1)
    );
    if (idx !== chapterIndex) {
      chapterIndex = idx;
      const ch = CHAPTERS[idx];
      void ensureTextures(ch).catch(() => {});
      if (CHAPTERS[idx + 1]) {
        void ensureTextures(CHAPTERS[idx + 1]).catch(() => {});
      }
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
      // Frame-rate-independent exp damping
      scrollT += (targetScrollT - scrollT) * (1 - Math.exp(-dt * 7));
      smoothMouse.x += (mouse.x - smoothMouse.x) * (1 - Math.exp(-dt * 5));
      smoothMouse.y += (mouse.y - smoothMouse.y) * (1 - Math.exp(-dt * 5));
    }

    syncChapterFromScroll(scrollT);
    const pose = poseAt(scrollT);
    const parallax = reduceMotion || isMobile ? 0 : 1;

    camera.position.set(
      pose.camPos.x + smoothMouse.x * 0.22 * parallax,
      pose.camPos.y + smoothMouse.y * 0.12 * parallax,
      pose.camPos.z
    );
    camera.lookAt(pose.camTarget.x, pose.camTarget.y, pose.camTarget.z);

    applyPose(
      phone,
      {
        x: pose.phonePos.x + smoothMouse.x * 0.08 * parallax,
        y: pose.phonePos.y + smoothMouse.y * 0.05 * parallax,
        z: pose.phonePos.z,
      },
      {
        x: pose.phoneRot.x + smoothMouse.y * 0.08 * parallax,
        y: pose.phoneRot.y + smoothMouse.x * 0.12 * parallax,
        z: pose.phoneRot.z,
      },
      pose.phoneScale
    );

    applyPose(
      tablet,
      {
        x: pose.tabletPos.x + smoothMouse.x * 0.06 * parallax,
        y: pose.tabletPos.y + smoothMouse.y * 0.03 * parallax,
        z: pose.tabletPos.z,
      },
      {
        x: pose.tabletRot.x + smoothMouse.y * 0.05 * parallax,
        y: pose.tabletRot.y - smoothMouse.x * 0.08 * parallax,
        z: pose.tabletRot.z,
      },
      pose.tabletScale
    );

    phone.visible = pose.phoneScale > 0.05;
    tablet.visible = pose.tabletScale > 0.05;

    // Contact shadow under visible devices
    const shadowX =
      (phone.visible ? phone.position.x : 0) * (phone.visible ? 0.55 : 0) +
      (tablet.visible ? tablet.position.x : 0) * (tablet.visible ? 0.45 : 0);
    contactShadow.position.x = shadowX || 1.1;
    contactShadow.material.opacity =
      0.55 * (Number(phone.visible) * 0.5 + Number(tablet.visible) * 0.5 + 0.35);

    const ch = chapterIndex >= 0 ? CHAPTERS[chapterIndex] : null;
    const pulseOn =
      !reduceMotion &&
      Boolean(ch?.pulse) &&
      tablet.visible &&
      phone.visible &&
      pose.tabletScale > 0.35 &&
      pose.phoneScale > 0.35;
    pulse.setActive(pulseOn);
    if (pulseOn) {
      _from.set(
        phone.position.x + 0.1,
        phone.position.y + 0.35,
        phone.position.z + 0.1
      );
      _to.set(
        tablet.position.x - 0.3,
        tablet.position.y + 0.08,
        tablet.position.z + 0.1
      );
      pulse.setEndpoints(_from, _to);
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
    if (visible && !idle && !running) start();
    if (!visible) {
      // Keep loop registered but skip work via visible flag
      lastTs = performance.now();
    }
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
      const wasIdle = idle;
      idle = v;
      if (v && running) {
        stop();
      } else if (!v && wasIdle && visible && !disposed) {
        start();
      }
    },
    getChapterIndex: () => chapterIndex,
    dispose() {
      disposed = true;
      stop();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVis);
      pulse.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}

export { CHAPTERS };
