import * as THREE from "three";

/**
 * Cinema-grade Kashmir twilight stage:
 * GLSL sky dome, silhouette mountain ridges, reflective water, fog.
 */
export function createAtmosphere(scene) {
  const group = new THREE.Group();
  group.name = "atmosphere";

  scene.fog = new THREE.FogExp2(0x0a0810, 0.045);
  scene.background = new THREE.Color(0x07060c);

  const skyUniforms = {
    uTime: { value: 0 },
  };

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(42, 64, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec3 vWorld;
        uniform float uTime;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }

        void main() {
          vec3 dir = normalize(vWorld);
          float h = dir.y * 0.5 + 0.5;

          // Deep obsidian-indigo zenith → warm dusk amber/plum horizon
          vec3 zenith = vec3(0.02, 0.025, 0.055);
          vec3 mid = vec3(0.06, 0.04, 0.08);
          vec3 horizon = vec3(0.42, 0.22, 0.14);
          vec3 warmBand = vec3(0.55, 0.32, 0.18);

          vec3 col = mix(horizon, mid, smoothstep(0.0, 0.42, h));
          col = mix(col, zenith, smoothstep(0.38, 1.0, h));

          float band = exp(-pow((h - 0.18) * 7.5, 2.0));
          col += warmBand * band * 0.55;

          // Soft twilight shimmer
          float stars = step(0.997, hash(dir.xz * 180.0 + uTime * 0.01));
          col += vec3(0.85, 0.78, 0.62) * stars * smoothstep(0.35, 0.9, h);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  group.add(sky);

  // Layered procedural mountain ridges (Kashmir / Dal Lake silhouette)
  const ridgeMat = new THREE.MeshStandardMaterial({
    color: 0x0c0a12,
    roughness: 1,
    metalness: 0,
    flatShading: true,
  });

  function makeRidge(z, scaleY, seed) {
    const pts = [];
    const segs = 48;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const x = (t - 0.5) * 38;
      const n =
        Math.sin(t * 9.0 + seed) * 0.55 +
        Math.sin(t * 17.0 + seed * 1.7) * 0.28 +
        Math.sin(t * 31.0 + seed * 0.4) * 0.12;
      pts.push(new THREE.Vector3(x, Math.max(0.05, n) * scaleY, 0));
    }
    const shape = new THREE.Shape();
    shape.moveTo(pts[0].x, -2);
    pts.forEach((p) => shape.lineTo(p.x, p.y));
    shape.lineTo(pts[pts.length - 1].x, -2);
    shape.closePath();
    const mesh = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shape, { depth: 0.6, bevelEnabled: false }),
      ridgeMat.clone()
    );
    mesh.position.z = z;
    mesh.position.y = -1.35;
    mesh.receiveShadow = true;
    return mesh;
  }

  group.add(makeRidge(-14, 2.8, 0.2));
  group.add(makeRidge(-10.5, 2.1, 1.4));
  group.add(makeRidge(-7.8, 1.45, 2.6));

  // Horizon rim light strip behind ridges
  const horizonGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 3.2),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color("#c48a3a"),
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  horizonGlow.position.set(0, -0.2, -16);
  group.add(horizonGlow);

  // Reflective water / obsidian mirror
  const waterUniforms = {
    uTime: { value: 0 },
    uCamPos: { value: new THREE.Vector3() },
  };

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(48, 48, 96, 96),
    new THREE.ShaderMaterial({
      transparent: true,
      uniforms: waterUniforms,
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vWorld;
        varying vec3 vNormalW;

        float ripple(vec2 p) {
          return sin(p.x * 3.2 + uTime * 0.55) * 0.018
               + sin(p.y * 2.4 - uTime * 0.42) * 0.014
               + sin((p.x + p.y) * 5.1 + uTime * 0.7) * 0.008;
        }

        void main() {
          vUv = uv;
          vec3 pos = position;
          pos.z += ripple(uv * 8.0);
          vec4 world = modelMatrix * vec4(pos, 1.0);
          vWorld = world.xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec2 vUv;
        varying vec3 vWorld;
        varying vec3 vNormalW;
        uniform float uTime;
        uniform vec3 uCamPos;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }

        void main() {
          // Procedural normal ripples for Fresnel variation
          float n1 = sin(vUv.x * 28.0 + uTime * 0.6) * cos(vUv.y * 22.0 - uTime * 0.45);
          float n2 = sin((vUv.x + vUv.y) * 40.0 - uTime * 0.8);
          vec3 N = normalize(vNormalW + vec3(n1 * 0.08, 0.0, n2 * 0.08));
          vec3 V = normalize(uCamPos - vWorld);
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);

          // Deep nocturnal Dal Lake — almost black with cool indigo undertone
          vec3 deep = vec3(0.008, 0.01, 0.02);
          vec3 mid = vec3(0.02, 0.022, 0.038);
          vec3 col = mix(deep, mid, fresnel * 0.45);

          // Twilight horizon reflection — restrained plum/amber, not sandy
          vec3 skyRef = mix(
            vec3(0.16, 0.08, 0.07),
            vec3(0.04, 0.035, 0.07),
            clamp(vUv.y * 1.2, 0.0, 1.0)
          );
          col = mix(col, skyRef, fresnel * 0.32);

          // Distant warm lantern reflections across the water
          for (int i = 0; i < 6; i++) {
            float fi = float(i);
            vec2 c = vec2(0.22 + fi * 0.12, 0.48 + sin(fi * 1.9 + uTime * 0.05) * 0.06);
            float d = length((vUv - c) * vec2(1.6, 3.2));
            float glow = exp(-d * d * 55.0) * (0.22 + 0.1 * sin(uTime * 0.7 + fi));
            col += vec3(0.7, 0.45, 0.16) * glow;
          }

          // Hairline specular shimmer
          float spark = step(0.996, hash(vUv * 260.0 + uTime * 0.04));
          col += vec3(0.75, 0.62, 0.38) * spark * fresnel * 0.65;

          float alpha = mix(0.9, 0.98, fresnel);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = -1.55;
  water.receiveShadow = true;
  group.add(water);

  // Soft under-glow pools (very subtle — bloom-friendly lantern hints)
  for (let i = 0; i < 4; i++) {
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(0.4 + i * 0.12, 32),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color("#c9a227"),
        transparent: true,
        opacity: 0.035,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set((i - 1.5) * 2.6, -1.52, -1.4 - i * 0.45);
    group.add(pool);
  }

  // Simulator shockwave ring + ember burst (triggered on ticket fire)
  const shockMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#f0d78c"),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const shockRing = new THREE.Mesh(
    new THREE.RingGeometry(0.2, 0.35, 64),
    shockMat
  );
  shockRing.rotation.x = -Math.PI / 2;
  shockRing.position.set(0.8, -1.48, 0.4);
  shockRing.visible = false;
  group.add(shockRing);

  const emberCount = 28;
  const emberGeo = new THREE.BufferGeometry();
  const emberPos = new Float32Array(emberCount * 3);
  const emberVel = [];
  for (let i = 0; i < emberCount; i++) {
    emberPos[i * 3] = 0;
    emberPos[i * 3 + 1] = -10;
    emberPos[i * 3 + 2] = 0;
    emberVel.push({ x: 0, y: 0, z: 0, life: 0 });
  }
  emberGeo.setAttribute("position", new THREE.BufferAttribute(emberPos, 3));
  const embers = new THREE.Points(
    emberGeo,
    new THREE.PointsMaterial({
      color: new THREE.Color("#ffc857"),
      size: 0.06,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    })
  );
  group.add(embers);

  let shockT = -1;
  let atmosphereDim = 1;

  scene.add(group);

  return {
    group,
    triggerShockwave(origin = { x: 0.8, z: 0.4 }) {
      shockT = 0;
      shockRing.visible = true;
      shockRing.position.x = origin.x;
      shockRing.position.z = origin.z;
      shockRing.scale.setScalar(0.2);
      shockMat.opacity = 0.85;
      embers.material.opacity = 1;
      for (let i = 0; i < emberCount; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 0.6 + Math.random() * 1.4;
        emberPos[i * 3] = origin.x;
        emberPos[i * 3 + 1] = -1.4;
        emberPos[i * 3 + 2] = origin.z;
        emberVel[i] = {
          x: Math.cos(a) * sp * 0.35,
          y: 1.2 + Math.random() * 2.2,
          z: Math.sin(a) * sp * 0.35,
          life: 0.6 + Math.random() * 0.7,
        };
      }
      emberGeo.attributes.position.needsUpdate = true;
    },
    setDim(v) {
      atmosphereDim = THREE.MathUtils.clamp(v, 0.35, 1);
    },
    update(t, camera, dt = 0.016) {
      skyUniforms.uTime.value = t;
      waterUniforms.uTime.value = t;
      if (camera) waterUniforms.uCamPos.value.copy(camera.position);
      horizonGlow.material.opacity = 0.1 + 0.06 * atmosphereDim;

      if (shockT >= 0) {
        shockT += dt;
        const p = Math.min(1, shockT / 1.15);
        shockRing.scale.setScalar(0.2 + p * 6.5);
        shockMat.opacity = (1 - p) * 0.75;
        if (p >= 1) {
          shockT = -1;
          shockRing.visible = false;
          shockMat.opacity = 0;
        }
        let alive = 0;
        for (let i = 0; i < emberCount; i++) {
          const v = emberVel[i];
          if (!v || v.life <= 0) {
            emberPos[i * 3 + 1] = -20;
            continue;
          }
          v.life -= dt;
          emberPos[i * 3] += v.x * dt;
          emberPos[i * 3 + 1] += v.y * dt;
          emberPos[i * 3 + 2] += v.z * dt;
          v.y -= 2.8 * dt;
          alive += 1;
        }
        emberGeo.attributes.position.needsUpdate = true;
        embers.material.opacity = Math.min(1, alive / emberCount) * (1 - Math.max(0, shockT) / 1.4);
      }
    },
    dispose() {
      scene.remove(group);
      scene.fog = null;
      group.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    },
  };
}
