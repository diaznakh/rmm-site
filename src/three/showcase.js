import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

const GLB_URL = "/3d/rmm_scene_v7.glb";
const DRACO_PATH = "/draco/";
const TIMELINE_DURATION = 41.6667;

function clamp01(v) {
  return Math.min(1, Math.max(0, v));
}

function expDamp(current, target, lambda, dt) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/**
 * RMM v7 lakeside showcase: scroll-scrubbed MainCamera + 55 clips, daylight IBL, soft bloom.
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
  renderer.toneMappingExposure = 0.96;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  // Soft golden-hour haze — lakeside daylight, not twilight night.
  scene.fog = new THREE.Fog("#c5d4e8", 45, 180);
  scene.background = new THREE.Color("#9eb6d4");

  const renderCam = new THREE.PerspectiveCamera(56.7, 1, 0.05, 2000);
  renderCam.position.set(-1.35, 1.52, -6.24);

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
  let scrubActions = [];
  let emberAction = null;
  let camDuration = TIMELINE_DURATION;
  let targetProgress = 0;
  let smoothProgress = 0;
  let mainCamera = null;
  let ready = false;
  let disposed = false;
  let raf = 0;

  const hemi = new THREE.HemisphereLight("#b8d8ff", "#4a5a3a", 0.72);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight("#fff1d6", 1.85);
  sun.position.set(22, 32, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.00015;
  sun.shadow.normalBias = 0.02;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 140;
  sun.shadow.camera.left = -45;
  sun.shadow.camera.right = 45;
  sun.shadow.camera.top = 45;
  sun.shadow.camera.bottom = -45;
  scene.add(sun);
  scene.add(sun.target);

  const fill = new THREE.DirectionalLight("#9eb7e8", 0.38);
  fill.position.set(-14, 10, -8);
  scene.add(fill);

  function resize() {
    const w = Math.max(1, canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, canvas.clientHeight || window.innerHeight);
    renderer.setSize(w, h, false);
    renderCam.aspect = w / h;
    renderCam.updateProjectionMatrix();
    if (composer) composer.setSize(w, h);
    if (bloomPass) bloomPass.setSize(w, h);
  }

  /** Daylight polish only — clamp Cycles emissive strengths, never force night colors. */
  function polishMaterials(root) {
    root.traverse((obj) => {
      if (!obj.isMesh) return;

      // Blender fill-light cards / mist planes export as bright grey quads — hide them.
      const objName = obj.name || "";
      if (/^Plane\.003$/i.test(objName)) {
        obj.visible = false;
        return;
      }

      obj.castShadow = true;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        const name = mat.name || "";

        if (/^Material\.006$/i.test(name)) {
          obj.visible = false;
          continue;
        }

        // Untextured Blender placeholders export near-white — tint them into the landscape.
        if (/^Material\.004$/i.test(name)) {
          mat.color?.set("#4f7a38");
          mat.roughness = 0.88;
          mat.metalness = 0.0;
          mat.envMapIntensity = 0.3;
          mat.needsUpdate = true;
        } else if (/^The one(\.\d+)?$/i.test(name)) {
          mat.color?.set("#5c4a32");
          mat.roughness = 0.9;
          mat.metalness = 0.0;
          mat.envMapIntensity = 0.3;
          mat.needsUpdate = true;
        }

        if (/V7_Cloche_RichWarmGold|Cloche_RichWarmGold/i.test(name)) {
          mat.metalness = 0.92;
          mat.roughness = 0.22;
          mat.envMapIntensity = 1.15;
          mat.needsUpdate = true;
        } else if (/V7_HQ_CrispGold|HQ_CrispGold/i.test(name)) {
          mat.envMapIntensity = 1.1;
          if ("emissiveIntensity" in mat) {
            mat.emissiveIntensity = Math.min(mat.emissiveIntensity || 0.4, 0.55);
          }
          mat.needsUpdate = true;
        } else if (/V7_FrostedGlass|FrostedGlass/i.test(name)) {
          if ("transmission" in mat) mat.transmission = Math.max(mat.transmission || 0, 0.92);
          mat.roughness = Math.min(mat.roughness ?? 0.16, 0.16);
          mat.envMapIntensity = 1.05;
          mat.needsUpdate = true;
        } else if (/QRGlowingGold|AmberCoreGlow|GoldenEmberMote/i.test(name)) {
          // Cycles emissiveStrength values (3–8.5) blow out ACES + bloom in daylight.
          mat.emissiveIntensity = Math.min(mat.emissiveIntensity || 1.0, 1.45);
          mat.needsUpdate = true;
        } else if ("emissiveIntensity" in mat && mat.emissiveIntensity > 2) {
          mat.emissiveIntensity = Math.min(mat.emissiveIntensity, 1.35);
          mat.needsUpdate = true;
        }

        if (/^water$/i.test(name)) {
          mat.color?.set("#2f5f6e");
          mat.roughness = 0.08;
          mat.metalness = 0.05;
          mat.envMapIntensity = 1.1;
          mat.needsUpdate = true;
        }
      }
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

    // Subtle live mouse parallax around the scrubbed MainCamera pose.
    const mx = mouseSmooth.x;
    const my = mouseSmooth.y;
    renderCam.translateX(mx * 0.22);
    renderCam.translateY(my * 0.16);
    tmpEuler.set(
      -my * THREE.MathUtils.degToRad(1.8),
      mx * THREE.MathUtils.degToRad(2.0),
      0
    );
    tmpQuat.setFromEuler(tmpEuler);
    renderCam.quaternion.multiply(tmpQuat);
  }

  function tick() {
    if (disposed) return;
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, clock.getDelta());

    mouseSmooth.x = expDamp(mouseSmooth.x, mouseTarget.x, 6.5, dt);
    mouseSmooth.y = expDamp(mouseSmooth.y, mouseTarget.y, 6.5, dt);
    smoothProgress = expDamp(
      smoothProgress,
      targetProgress,
      reduceMotion ? 18 : 5.5,
      dt
    );

    if (ready && mixer && scrubActions.length) {
      const camTime = smoothProgress * camDuration;
      for (const action of scrubActions) {
        action.time = camTime;
      }
      if (emberAction) {
        const emberDur = Math.max(0.001, emberAction.getClip().duration);
        emberAction.time =
          (emberAction.time + dt * (reduceMotion ? 0.2 : 1)) % emberDur;
      }
      mixer.update(0);
      syncCameraFromClip();

      // Keep the sun aimed near the framed lakeside hero cluster.
      sun.target.position.set(
        renderCam.position.x + 4,
        0.5,
        renderCam.position.z - 6
      );
      sun.target.updateMatrixWorld();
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
    // EXT_texture_webp is handled natively by three@0.170 GLTFLoader.

    try {
      const gltf = await gltfLoader.loadAsync(GLB_URL);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const env = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = env.texture;
      scene.environmentIntensity = 0.78;
      roomEnv.dispose?.();
      pmrem.dispose();

      const root = gltf.scene;
      scene.add(root);
      root.traverse((obj) => {
        if (obj.isLight) obj.intensity = 0;
      });
      polishMaterials(root);

      mainCamera =
        root.getObjectByName("MainCamera") ||
        gltf.cameras?.[0] ||
        null;
      if (mainCamera?.isPerspectiveCamera) {
        // Authored vertical FOV is 0.99027 rad (~56.7°).
        renderCam.fov = THREE.MathUtils.radToDeg(0.9902748465538025);
        renderCam.near = mainCamera.near;
        renderCam.far = mainCamera.far;
        renderCam.updateProjectionMatrix();
      }

      mixer = new THREE.AnimationMixer(root);
      scrubActions = [];
      emberAction = null;

      // Play ALL 55 clips: MainCamera + 40 shards + 13 transitions scrubbed;
      // Zone2_RisingEmbers advances with real time so motes keep drifting.
      for (const clip of gltf.animations) {
        const action = mixer.clipAction(clip);
        action.enabled = true;
        action.setEffectiveWeight(1);
        action.play();
        action.paused = true;
        action.time = 0;

        if (clip.name === "Zone2_RisingEmbersAction") {
          emberAction = action;
          continue;
        }

        scrubActions.push(action);
        if (clip.name === "MainCameraAction") {
          camDuration = clip.duration || TIMELINE_DURATION;
        }
      }

      if (!scrubActions.length && gltf.animations[0]) {
        camDuration = gltf.animations[0].duration || TIMELINE_DURATION;
      }

      mixer.update(0);
      syncCameraFromClip();

      const w = Math.max(1, canvas.clientWidth || window.innerWidth);
      const h = Math.max(1, canvas.clientHeight || window.innerHeight);
      composer = new EffectComposer(renderer);
      composer.setSize(w, h);
      composer.addPass(new RenderPass(scene, renderCam));
      // Soft luxury bloom — high threshold so only QR glow / sun highlights bloom.
      bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.22, 0.38, 1.05);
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
