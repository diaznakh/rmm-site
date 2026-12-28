import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

const GLB_URL = "/3d/rmm_scene_v3.glb";
const HDR_URL = "/3d/twilight_env.hdr";
const DRACO_PATH = "/draco/";

const STAGE1 = "Stage1_QREgg_Root";
const STAGE2 = "Stage2_Cloche_Root";
const STAGE3 = "Stage3_HQCrown_Root";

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
  renderer.toneMappingExposure = 1.0;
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

  const goldKey = new THREE.DirectionalLight(0xffd7a0, 0.95);
  goldKey.position.set(3.2, 5.5, 2.4);
  goldKey.castShadow = true;
  goldKey.shadow.mapSize.set(1024, 1024);
  goldKey.shadow.bias = -0.0002;
  scene.add(goldKey);

  const goldFill = new THREE.PointLight(0xffc978, 8, 16, 2);
  goldFill.position.set(-1.2, 2.2, 2.8);
  scene.add(goldFill);

  const hemi = new THREE.HemisphereLight(0xb8c4ff, 0x1a1420, 0.28);
  scene.add(hemi);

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
        if (name === "BrushedGold" || /brushed.?gold/i.test(name)) {
          mat.color?.set("#f5c16c");
          mat.metalness = 1.0;
          mat.roughness = 0.18;
          mat.envMapIntensity = 1.65;
          mat.needsUpdate = true;
        } else if (name === "SmokedGlassEgg" || /smoked.?glass/i.test(name)) {
          // EffectComposer breaks MeshPhysical transmission sampling — use
          // smoked refractive look via opacity + strong IBL instead.
          if ("transmission" in mat) mat.transmission = 0;
          mat.map = null;
          mat.color?.set("#0c0b0a");
          mat.roughness = 0.045;
          mat.metalness = 0.12;
          mat.envMapIntensity = 2.1;
          mat.transparent = true;
          mat.opacity = 0.16;
          mat.depthWrite = false;
          mat.side = THREE.DoubleSide;
          mat.needsUpdate = true;
        } else if (name === "DalLakeWater" || /dal.?lake/i.test(name)) {
          mat.envMapIntensity = 1.5;
          mat.roughness = 0.06;
          mat.metalness = 0.2;
          mat.needsUpdate = true;
          waterMat = mat;
        } else if (name === "QRGlowingGold" || /qr.?glow/i.test(name)) {
          if (mat.emissive) mat.emissive.set("#f0c56a");
          mat.emissiveIntensity = Math.min(mat.emissiveIntensity || 0.8, 1.1);
          mat.needsUpdate = true;
        } else if (name === "AmberCoreGlow" || /amber/i.test(name)) {
          if (mat.emissive) mat.emissive.set("#ffb24a");
          mat.emissiveIntensity = Math.min(mat.emissiveIntensity || 0.9, 1.2);
          mat.needsUpdate = true;
        } else if (name === "DistantLantern" || /lantern/i.test(name)) {
          if (mat.emissive) mat.emissive.set("#ffcc7a");
          mat.emissiveIntensity = Math.min(mat.emissiveIntensity || 1.2, 1.6);
          mat.needsUpdate = true;
        } else if (name === "GoldenEmberMote" || /mote|ember/i.test(name)) {
          if (mat.emissive) mat.emissive.set("#ffd28a");
          mat.emissiveIntensity = Math.min(mat.emissiveIntensity || 1.2, 1.8);
          mat.needsUpdate = true;
        }
      }
    });
  }

  function applyStageMorph(p) {
    const weights = stageWeights(p);
    stageRoots.forEach((root, i) => {
      if (!root) return;
      const w = weights[i];
      const scale = Math.max(0.001, w);
      root.scale.setScalar(scale);
      // Subtle spin during metamorphosis windows
      const transition =
        i === 0
          ? smoothstep(0.32, 0.4, p)
          : i === 1
            ? Math.max(
                smoothstep(0.32, 0.4, p) * (1 - smoothstep(0.36, 0.42, p)),
                smoothstep(0.64, 0.72, p)
              )
            : smoothstep(0.64, 0.72, p) * (1 - smoothstep(0.72, 0.78, p));
      root.rotation.y = transition * Math.PI * 0.42 * (i % 2 === 0 ? 1 : -1);
      root.visible = w > 0.012;
      // Parent scale does not attenuate three.js lights — gate them explicitly
      root.traverse((obj) => {
        if (!obj.isLight) return;
        if (obj.userData.baseIntensity == null) {
          obj.userData.baseIntensity = obj.intensity;
        }
        obj.intensity = obj.userData.baseIntensity * w;
      });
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
      scene.environmentIntensity = 1.05;
      scene.backgroundIntensity = 0.62;
      hdr.dispose();
      pmrem.dispose();

      const root = gltf.scene;
      scene.add(root);
      polishMaterials(root);

      // Soften Blender-baked helper lights so IBL + bloom stay readable
      for (const name of [
        "Top_SoftHalo",
        "Twilight_SoftSun",
        "Volumetric_GodRay_Spot",
        "Rim_CoolLeft",
        "Rim_WarmRight",
      ]) {
        const light = root.getObjectByName(name);
        if (light?.isLight) {
          light.intensity *= 0.28;
          if ("distance" in light && light.distance > 0) {
            light.distance *= 0.85;
          }
        }
      }

      orbitRig = root.getObjectByName("Camera_Orbit_Rig") || null;
      mainCamera =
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
        root.getObjectByName(STAGE1),
        root.getObjectByName(STAGE2),
        root.getObjectByName(STAGE3),
      ];
      qrCore = root.getObjectByName("QR_ObsidianCore");
      hqRings = [
        root.getObjectByName("HQ_Ring_Inner"),
        root.getObjectByName("HQ_Ring_Mid"),
        root.getObjectByName("HQ_Ring_Outer"),
      ];

      mixer = new THREE.AnimationMixer(root);
      const camClip =
        gltf.animations.find((a) => a.name === "MainCameraAction") ||
        gltf.animations[0];
      const moteClip = gltf.animations.find(
        (a) => a.name === "Particles_MotesAction"
      );

      if (camClip) {
        camDuration = camClip.duration || 10;
        camAction = mixer.clipAction(camClip);
        camAction.play();
        camAction.paused = true;
        camAction.time = 0;
      }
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
      // Soft bloom — high threshold so glass/shells stay readable
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(w, h),
        0.12,
        0.4,
        0.96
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
