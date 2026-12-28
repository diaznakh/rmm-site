import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { createPhone, createTablet } from "./devices.js";
import { createAtmosphere } from "./atmosphere.js";
import { createTicketPulse } from "./ticketPulse.js";
import { createHeroCore } from "./heroCore.js";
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

/** Subtle vignette + film grain after bloom */
const VignetteGrainShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.42 },
    uGrain: { value: 0.035 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec4 color = texture2D(tDiffuse, vUv);
      float d = distance(vUv, vec2(0.5));
      float vig = smoothstep(0.95, 0.28, d);
      color.rgb *= mix(1.0 - uVignette, 1.0, vig);
      float g = (hash(vUv * vec2(1920.0, 1080.0) + uTime) - 0.5) * uGrain;
      color.rgb += g;
      gl_FragColor = color;
    }
  `,
};

/**
 * Persistent cinema-grade WebGL stage for hero + 13-chapter walkthrough.
 */
export function createStage(canvas, options = {}) {
  const reduceMotion = options.reduceMotion ?? false;
  const isMobile = options.isMobile ?? false;
  const onChapter = options.onChapter ?? (() => {});

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isMobile,
    alpha: false,
    powerPreference: isMobile ? "low-power" : "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = !isMobile;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);
  camera.position.set(0.15, 0.55, 5.1);

  // Studio PBR environment
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;

  // Lights — restrained key + gold rim (screens must stay readable)
  scene.add(new THREE.AmbientLight(0x1c1824, 0.42));

  const key = new THREE.DirectionalLight(0xffe6b0, 1.05);
  key.position.set(4.2, 5.5, 3.5);
  key.castShadow = !isMobile;
  if (key.castShadow) {
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 20;
  }
  scene.add(key);

  const rimGold = new THREE.DirectionalLight(0xf0d78c, 1.15);
  rimGold.position.set(-5.5, 2.8, -3.2);
  scene.add(rimGold);

  const rimCool = new THREE.DirectionalLight(0x6e7cff, 0.4);
  rimCool.position.set(2.8, -0.8, -4);
  scene.add(rimCool);

  const fill = new THREE.PointLight(0xc9a227, 6, 12, 2);
  fill.position.set(1.6, 1.4, 2.4);
  scene.add(fill);

  const atmosphere = createAtmosphere(scene);
  const heroCore = createHeroCore();
  scene.add(heroCore.group);

  const pulse = createTicketPulse();
  scene.add(pulse.group);

  const phone = createPhone(null);
  const tablet = createTablet(null);
  phone.userData.setEnvMap?.(envRT.texture);
  tablet.userData.setEnvMap?.(envRT.texture);
  // Also env for hero shell physical materials
  heroCore.group.traverse((obj) => {
    if (obj.isMesh && obj.material && obj.material.envMapIntensity != null) {
      obj.material.envMap = envRT.texture;
      obj.material.needsUpdate = true;
    }
  });
  scene.add(phone);
  scene.add(tablet);

  // Post-processing
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  // High threshold — only emissive gold ribbons / lanterns bloom cleanly
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(1, 1),
    isMobile ? 0.28 : 0.36,
    0.42,
    0.86
  );
  composer.addPass(bloom);

  const vignettePass = new ShaderPass(VignetteGrainShader);
  vignettePass.uniforms.uVignette.value = isMobile ? 0.28 : 0.38;
  vignettePass.uniforms.uGrain.value = reduceMotion ? 0 : 0.022;
  composer.addPass(vignettePass);
  composer.addPass(new OutputPass());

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
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    composer.setSize(width, height);
    bloom.setSize(width, height);
  }

  function poseAt(t) {
    const ratio = width / Math.max(1, height);
    if (t <= 0) {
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
    const t = now * 0.001;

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
    const parallax = reduceMotion || isMobile ? 0 : 1;

    camera.position.set(
      pose.camPos.x + smoothMouse.x * 0.28 * parallax,
      pose.camPos.y + smoothMouse.y * 0.16 * parallax,
      pose.camPos.z
    );
    camera.lookAt(pose.camTarget.x, pose.camTarget.y, pose.camTarget.z);

    applyPose(
      phone,
      {
        x: pose.phonePos.x + smoothMouse.x * 0.1 * parallax,
        y: pose.phonePos.y + smoothMouse.y * 0.06 * parallax,
        z: pose.phonePos.z,
      },
      {
        x: pose.phoneRot.x + smoothMouse.y * 0.1 * parallax,
        y: pose.phoneRot.y + smoothMouse.x * 0.16 * parallax,
        z: pose.phoneRot.z,
      },
      pose.phoneScale
    );

    applyPose(
      tablet,
      {
        x: pose.tabletPos.x + smoothMouse.x * 0.07 * parallax,
        y: pose.tabletPos.y + smoothMouse.y * 0.04 * parallax,
        z: pose.tabletPos.z,
      },
      {
        x: pose.tabletRot.x + smoothMouse.y * 0.07 * parallax,
        y: pose.tabletRot.y - smoothMouse.x * 0.1 * parallax,
        z: pose.tabletRot.z,
      },
      pose.tabletScale
    );

    phone.visible = pose.phoneScale > 0.05;
    tablet.visible = pose.tabletScale > 0.05;

    const coreT = pose.coreOpacity ?? 0;
    heroCore.setOpacity(coreT);
    if (!reduceMotion) {
      heroCore.update(t);
      atmosphere.update(t, camera, dt);
      if (phone.visible) phone.position.y += Math.sin(t * 0.85) * 0.012;
      if (tablet.visible) tablet.position.y += Math.sin(t * 0.7 + 1.1) * 0.01;
    } else {
      atmosphere.update(0, camera, dt);
    }
    // Narrow / mobile: lift & shrink core into upper half above bottom copy scrim
    if (coreT > 0.02 && width / Math.max(1, height) < 0.72) {
      heroCore.group.position.set(0.15, 1.15, 0);
      heroCore.group.scale.setScalar(0.58 * coreT + 0.001);
    }

    // Drive ribbon from layout, not only discrete chapter index (smooth scroll)
    const pulseOn =
      !reduceMotion &&
      tablet.visible &&
      phone.visible &&
      pose.tabletScale > 0.35 &&
      pose.phoneScale > 0.35;
    pulse.setActive(pulseOn);
    if (pulseOn) {
      const from = phone.position.clone().add(new THREE.Vector3(0.12, 0.4, 0.12));
      const to = tablet.position.clone().add(new THREE.Vector3(-0.35, 0.1, 0.12));
      pulse.setEndpoints(from, to);
      pulse.update(dt, t);
    }

    vignettePass.uniforms.uTime.value = t;
    composer.render();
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
    setAtmosphereDim(v) {
      atmosphere.setDim(v);
    },
    triggerShockwave(origin) {
      atmosphere.triggerShockwave(origin);
    },
    getChapterIndex: () => chapterIndex,
    dispose() {
      disposed = true;
      stop();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVis);
      atmosphere.dispose();
      pulse.dispose();
      heroCore.dispose();
      envRT.dispose();
      pmrem.dispose();
      composer.dispose();
      renderer.dispose();
    },
  };
}

export { CHAPTERS };
