import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

const GLB_URL = "/3d/rmm_master_scene.glb";
const HDR_URL = "/3d/twilight_env.hdr";
const DRACO_PATH = "/draco/";

function clamp01(v) {
  return Math.min(1, Math.max(0, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function expDamp(current, target, lambda, dt) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function stageWeights(p) {
  const s1 = 1 - smoothstep(0.32, 0.4, p);
  const s2 = smoothstep(0.32, 0.4, p) * (1 - smoothstep(0.64, 0.72, p));
  const s3 = smoothstep(0.64, 0.72, p);
  return [s1, s2, s3];
}

/**
 * Real-time Blender GLB showcase: scroll-scrubbed camera, stage morphs, bloom, mouse tilt.
 */
export function createShowcase(canvas, options = {}) {
  const {
    reduceMotion = false,
    onProgress = () => {},
    onReady = () => {},
    onError = () => {},
  } = options;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.82;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2("#141122", 0.012);
  scene.background = new THREE.Color("#141122");

  const renderCam = new THREE.PerspectiveCamera(35, 1, 0.05, 200);
  renderCam.position.set(0, 1.4, 6);

  const clock = new THREE.Clock();
  const mouseTarget = new THREE.Vector2(0, 0);
  const mouseSmooth = new THREE.Vector2(0, 0);
  const tmpEuler = new THREE.Euler(0, 0, 0, "YXZ");
  const tmpQuat = new THREE.Quaternion();
  const basePos = new THREE.Vector3();
  const baseQuat = new THREE.Quaternion();

  let composer = null;
  let bloomPass = null;
  let mixer = null;
  let camAction = null;
  let actActions = [];
  let moteAction = null;
  let camDuration = 10;
  let camTime = 0;
  let targetProgress = 0;
  let smoothProgress = 0;
  let mainCamera = null;
  let orbitRig = null;
  let stageRoots = [];
  let qrCore = null;
  let hqRings = [];
  let waterMat = null;
  let ready = false;
  let disposed = false;
  let raf = 0;

  const goldKey = new THREE.DirectionalLight("#ffd79a", 1.4);
  goldKey.position.set(3.2, 5.5, 2.4);
  goldKey.castShadow = true;
  goldKey.shadow.mapSize.set(1024, 1024);
  goldKey.shadow.bias = -0.0002;
  scene.add(goldKey);

  const coolRim = new THREE.DirectionalLight("#6b7fd7", 0.8);
  coolRim.position.set(-4.2, 3.4, -2.6);
  scene.add(coolRim);

  const heroGlow = new THREE.PointLight("#ffbe6b", 2.2, 12, 2);
  heroGlow.position.set(0, 1.55, 0.35);
  scene.add(heroGlow);

  function resize() {
    const w = Math.max(1, canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, canvas.clientHeight || window.innerHeight);
    renderer.setSize(w, h, false);
    renderCam.aspect = w / h;
    renderCam.updateProjectionMatrix();
    if (composer) composer.setSize(w, h);
    if (bloomPass) bloomPass.setSize(w, h);
  }

  function polishMaterials(root) {
    root.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        const name = mat.name || "";
        if (/brushed.?brass|qr.?brass|ring.?brass|brushed.?gold/i.test(name)) {
          mat.color?.set("#e8b254");
          mat.metalness = 0.94;
          mat.roughness = 0.22;
          mat.envMapIntensity = 1.3;
          if ("emissiveIntensity" in mat) {
            mat.emissiveIntensity = Math.min(mat.emissiveIntensity || 0, 0.55);
          }
          mat.needsUpdate = true;
        } else if (/obsidian/i.test(name)) {
          mat.color?.set("#101014");
          mat.metalness = 0.35;
          mat.roughness = 0.20;
          mat.envMapIntensity = 1.1;
          mat.needsUpdate = true;
        } else if (/dal.?water|dal.?lake/i.test(name)) {
          mat.color?.set("#090b14");
          mat.roughness = 0.08;
          mat.metalness = 0.45;
          mat.envMapIntensity = 0.85;
          mat.needsUpdate = true;
          waterMat = mat;
        } else if (/window.?glow/i.test(name)) {
          // Cabin panes sit close to camera; keep them warm amber instead of clipped white.
          mat.emissiveIntensity = Math.min(mat.emissiveIntensity || 1.0, 0.62);
          mat.needsUpdate = true;
        } else if (/gold.?glow|lantern|qr.?glow|amber|mote|ember/i.test(name)) {
          mat.emissiveIntensity = Math.min(mat.emissiveIntensity || 1.0, 1.35);
          mat.needsUpdate = true;
        } else if ("emissiveIntensity" in mat) {
          mat.emissiveIntensity = Math.min(mat.emissiveIntensity || 0, 1.2);
          mat.needsUpdate = true;
        }
      }
    });
  }

  function applyStageMorph(_p) {
    // Master scene places Acts 1, 2, 3 along X (0, 9, 18) for continuous camera travel.
    stageRoots.forEach((root) => {
      if (!root) return;
      root.visible = true;
    });
  }

  function syncCameraFromClip() {
    if (!mainCamera) return;
    mainCamera.updateWorldMatrix(true, false);
    mainCamera.getWorldPosition(basePos);
    mainCamera.getWorldQuaternion(baseQuat);

    renderCam.position.copy(basePos);
    renderCam.quaternion.copy(baseQuat);
    if (mainCamera.isPerspectiveCamera) {
      renderCam.fov = mainCamera.fov;
      renderCam.near = mainCamera.near;
      renderCam.far = mainCamera.far;
      renderCam.filmGauge = mainCamera.filmGauge;
      renderCam.updateProjectionMatrix();
    }

    // Live mouse reactivity layered on animated MainCamera
    const mx = mouseSmooth.x;
    const my = mouseSmooth.y;
    renderCam.translateX(mx * 0.28);
    renderCam.translateY(my * 0.28);
    tmpEuler.set(
      -my * THREE.MathUtils.degToRad(2.5),
      mx * THREE.MathUtils.degToRad(2.5),
      0
    );
    tmpQuat.setFromEuler(tmpEuler);
    renderCam.quaternion.multiply(tmpQuat);

    // The houseboat is ~6m long and the authored camera sits ~6.5m away,
    // which crops the hull. Dolly back once the camera reaches Act 3.
    const boatFrame = smoothstep(0.74, 0.86, smoothProgress);
    if (boatFrame > 0) {
      renderCam.translateZ(boatFrame * 4.2);
      renderCam.translateY(boatFrame * 0.15);
    }
  }

  function tick() {
    if (disposed) return;
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, clock.getDelta());

    mouseSmooth.x = expDamp(mouseSmooth.x, mouseTarget.x, 6.5, dt);
    mouseSmooth.y = expDamp(mouseSmooth.y, mouseTarget.y, 6.5, dt);
    smoothProgress = expDamp(smoothProgress, targetProgress, reduceMotion ? 18 : 5.5, dt);

    if (ready && mixer && camAction) {
      camTime = smoothProgress * camDuration;
      camAction.time = camTime;
      for (const action of actActions) {
        action.time = camTime;
      }
      if (moteAction) {
        // Advance motes continuously even while camera is scrubbed
        moteAction.time =
          (moteAction.time + dt * (reduceMotion ? 0.25 : 1)) %
          Math.max(0.001, moteAction.getClip().duration);
      }
      mixer.update(0);

      if (qrCore && !reduceMotion) {
        qrCore.rotation.y += dt * 0.35;
      }
      if (!reduceMotion) {
        hqRings.forEach((ring, i) => {
          if (!ring) return;
          ring.rotation.y += dt * (0.18 + i * 0.07) * (i % 2 === 0 ? 1 : -1);
        });
      }
      if (waterMat?.normalMap && !reduceMotion) {
        waterMat.normalMap.offset.x += dt * 0.018;
        waterMat.normalMap.offset.y += dt * 0.011;
      }

      applyStageMorph(smoothProgress);
      syncCameraFromClip();
      // Track hero point light smoothly along the camera's active act zone (X = 0..18)
      heroGlow.position.set(renderCam.position.x, 1.8, 1.2);
      goldKey.position.set(renderCam.position.x + 3.2, 5.5, 2.8);
    }

    if (composer) composer.render();
    else renderer.render(scene, renderCam);
  }

  async function load() {
    const manager = new THREE.LoadingManager();
    manager.onProgress = (_url, loaded, total) => {
      onProgress(total ? loaded / total : 0);
    };

    const draco = new DRACOLoader(manager);
    draco.setDecoderPath(DRACO_PATH);

    const gltfLoader = new GLTFLoader(manager);
    gltfLoader.setDRACOLoader(draco);
    const rgbe = new RGBELoader(manager);

    try {
      const [hdr, gltf] = await Promise.all([
        rgbe.loadAsync(HDR_URL),
        gltfLoader.loadAsync(GLB_URL),
      ]);

      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      const env = pmrem.fromEquirectangular(hdr);
      scene.environment = env.texture;
      scene.background = env.texture;
      scene.environmentIntensity = 0.65;
      scene.backgroundIntensity = 0.75;
      hdr.dispose();
      pmrem.dispose();

      const root = gltf.scene;
      scene.add(root);
      root.traverse((obj) => {
        if (obj.isLight) obj.intensity = 0;
      });
      polishMaterials(root);

      orbitRig = root.getObjectByName("Camera_Orbit_Rig") || null;
      mainCamera =
        root.getObjectByName("rmm_camera") ||
        root.getObjectByName("MainCamera") ||
        gltf.cameras?.[0] ||
        null;
      if (mainCamera?.isPerspectiveCamera) {
        renderCam.fov = mainCamera.fov;
        renderCam.near = mainCamera.near;
        renderCam.far = mainCamera.far;
        renderCam.updateProjectionMatrix();
      }

      stageRoots = [
        root.getObjectByName("Act1_QR_Cube"),
        root.getObjectByName("Act2_Brass_Cloche"),
        root.getObjectByName("Act3_Houseboat"),
      ];
      qrCore = null;
      hqRings = [];

      mixer = new THREE.AnimationMixer(root);
      const camClip =
        gltf.animations.find((a) => a.name === "rmm_camera") ||
        gltf.animations.find((a) => a.name === "MainCameraAction") ||
        gltf.animations.find((a) => /camera/i.test(a.name));
      const moteClip = gltf.animations.find(
        (a) => a.name === "Particles_MotesAction"
      );
      const actClips = ["Act1_QR_Cube", "Act2_Brass_Cloche", "Act3_Houseboat"]
        .map((name) => gltf.animations.find((a) => a.name === name))
        .filter(Boolean);

      if (camClip) {
        camDuration = camClip.duration || 10;
        camAction = mixer.clipAction(camClip);
        camAction.play();
        camAction.paused = true;
        camAction.time = 0;
      }
      actActions = actClips.map((clip) => {
        const action = mixer.clipAction(clip);
        action.play();
        action.paused = true;
        action.time = 0;
        return action;
      });
      if (moteClip) {
        moteAction = mixer.clipAction(moteClip);
        moteAction.play();
        moteAction.paused = true;
        moteAction.time = 0;
      }

      mixer.update(0);
      applyStageMorph(0);
      syncCameraFromClip();

      const w = Math.max(1, canvas.clientWidth || window.innerWidth);
      const h = Math.max(1, canvas.clientHeight || window.innerHeight);
      composer = new EffectComposer(renderer);
      composer.setSize(w, h);
      composer.addPass(new RenderPass(scene, renderCam));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(w, h),
        0.22,
        0.35,
        1.15
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());

      ready = true;
      onProgress(1);
      onReady();
      draco.dispose();
    } catch (err) {
      console.error("[rmm-showcase]", err);
      onError(err);
      draco.dispose();
    }
  }

  function setProgress(p) {
    targetProgress = clamp01(p);
    if (reduceMotion) smoothProgress = targetProgress;
  }

  function setMouse(nx, ny) {
    if (reduceMotion) {
      mouseTarget.set(0, 0);
      return;
    }
    mouseTarget.set(clamp01((nx + 1) / 2) * 2 - 1, clamp01((ny + 1) / 2) * 2 - 1);
    // nx/ny already expected in [-1,1]
    mouseTarget.set(
      Math.max(-1, Math.min(1, nx)),
      Math.max(-1, Math.min(1, ny))
    );
  }

  function dispose() {
    disposed = true;
    cancelAnimationFrame(raf);
    composer?.dispose();
    renderer.dispose();
  }

  resize();
  window.addEventListener("resize", resize, { passive: true });
  raf = requestAnimationFrame(tick);
  void load();

  return {
    setProgress,
    setMouse,
    resize,
    dispose,
    get progress() {
      return smoothProgress;
    },
    get ready() {
      return ready;
    },
  };
}
