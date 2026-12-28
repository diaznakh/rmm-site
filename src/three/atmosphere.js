import * as THREE from "three";

/**
 * Soft atmospheric backdrop: warm horizon glow + sparse gold dust particles.
 * Original RMM hospitality look — not a clone of any third-party scene.
 */
export function createAtmosphere(scene) {
  const group = new THREE.Group();
  group.name = "atmosphere";

  // Gradient backdrop plane (custom shader)
  const uniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 1 },
  };

  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 18),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision mediump float;
        varying vec2 vUv;
        uniform float uTime;
        uniform float uIntensity;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }

        void main() {
          vec2 uv = vUv;
          float y = uv.y;
          // Deep warm-obsidian → amber horizon mist
          vec3 top = vec3(0.035, 0.032, 0.028);
          vec3 mid = vec3(0.08, 0.055, 0.03);
          vec3 horizon = vec3(0.42, 0.28, 0.1);
          vec3 col = mix(horizon, mid, smoothstep(0.0, 0.45, y));
          col = mix(col, top, smoothstep(0.35, 1.0, y));

          // Soft vignette
          vec2 c = uv - 0.5;
          float vig = 1.0 - smoothstep(0.35, 0.95, length(c * vec2(1.1, 1.0)));
          col *= mix(0.55, 1.0, vig);

          // Slow grain
          float g = hash(uv * 420.0 + uTime * 0.02) * 0.035;
          col += g;

          // Subtle warm bloom band near horizon
          float band = exp(-pow((y - 0.18) * 6.0, 2.0)) * 0.22;
          col += vec3(0.55, 0.38, 0.12) * band * uIntensity;

          gl_FragColor = vec4(col, 0.98);
        }
      `,
    })
  );
  backdrop.position.z = -6.5;
  group.add(backdrop);

  // Particle dust
  const count = 180;
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 14;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 8;
    positions[i * 3 + 2] = -1.5 - Math.random() * 4;
    speeds[i] = 0.05 + Math.random() * 0.12;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const pMat = new THREE.PointsMaterial({
    color: new THREE.Color("#e8c56a"),
    size: 0.035,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(pGeo, pMat);
  group.add(points);

  // Soft ground glow disc under devices
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(3.2, 48),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color("#c9a227"),
      transparent: true,
      opacity: 0.07,
      depthWrite: false,
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.55;
  group.add(ground);

  scene.add(group);

  return {
    group,
    update(t, intensity = 1) {
      uniforms.uTime.value = t;
      uniforms.uIntensity.value = intensity;
      const pos = pGeo.attributes.position.array;
      for (let i = 0; i < count; i++) {
        pos[i * 3 + 1] += Math.sin(t * speeds[i] + i) * 0.0015;
        if (pos[i * 3 + 1] > 4) pos[i * 3 + 1] = -4;
      }
      pGeo.attributes.position.needsUpdate = true;
    },
    setVisible(v) {
      group.visible = v;
    },
    dispose() {
      scene.remove(group);
      backdrop.geometry.dispose();
      backdrop.material.dispose();
      pGeo.dispose();
      pMat.dispose();
      ground.geometry.dispose();
      ground.material.dispose();
    },
  };
}
