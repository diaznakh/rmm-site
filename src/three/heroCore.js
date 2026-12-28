import * as THREE from "three";

/**
 * Sculptural hospitality core — translucent obsidian prism +
 * internal caustic glow + orbiting brushed-gold rings.
 * Hero-only focal; devices take over in the walkthrough.
 */
export function createHeroCore() {
  const group = new THREE.Group();
  group.name = "heroCore";

  const uniforms = {
    uTime: { value: 0 },
  };

  // Outer faceted prism shell — dark glass, restrained highlights
  const shell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.78, 1),
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#121018"),
      metalness: 0.55,
      roughness: 0.22,
      transmission: 0.32,
      thickness: 0.55,
      ior: 1.5,
      transparent: true,
      opacity: 0.94,
      envMapIntensity: 0.85,
      clearcoat: 0.85,
      clearcoatRoughness: 0.18,
    })
  );
  shell.castShadow = true;
  group.add(shell);

  // Inner luminous core with caustic shader
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.34, 3),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms,
      vertexShader: /* glsl */ `
        varying vec3 vNormal;
        varying vec3 vPos;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec3 vNormal;
        varying vec3 vPos;
        uniform float uTime;

        void main() {
          float fres = pow(1.0 - abs(dot(normalize(vNormal), vec3(0.0, 0.0, 1.0))), 2.2);
          float pulse = 0.5 + 0.35 * sin(uTime * 1.2 + vPos.y * 5.0);
          float caustic = sin(vPos.x * 11.0 + uTime) * sin(vPos.z * 9.0 - uTime * 1.1);
          caustic = caustic * 0.5 + 0.5;
          vec3 gold = vec3(0.78, 0.58, 0.22);
          vec3 amber = vec3(0.55, 0.28, 0.1);
          vec3 col = mix(amber, gold, caustic) * (0.4 + fres * 0.65) * pulse;
          gl_FragColor = vec4(col, 0.72);
        }
      `,
    })
  );
  group.add(core);

  // Soft bloom-friendly point — restrained so only gold ribbons bloom
  const glow = new THREE.PointLight(0xf0d78c, 1.35, 6.5, 2);
  glow.position.set(0, 0, 0);
  group.add(glow);

  // Orbiting brushed-gold rings / filaments
  const ringMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#c9a227"),
    metalness: 1,
    roughness: 0.28,
    envMapIntensity: 1.5,
    emissive: new THREE.Color("#8a6a22"),
    emissiveIntensity: 0.25,
  });

  const rings = [];
  for (let i = 0; i < 3; i++) {
    const torus = new THREE.Mesh(
      new THREE.TorusGeometry(0.98 + i * 0.16, 0.01, 10, 96),
      ringMat
    );
    torus.rotation.x = Math.PI / 2 + (i - 1) * 0.35;
    torus.rotation.y = i * 0.55;
    group.add(torus);
    rings.push(torus);
  }

  // Micro light filaments
  const filamentGeo = new THREE.BufferGeometry();
  const count = 60;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const r = 1.05 + (i % 5) * 0.04;
    positions[i * 3] = Math.cos(a) * r;
    positions[i * 3 + 1] = Math.sin(a * 2) * 0.25;
    positions[i * 3 + 2] = Math.sin(a) * r;
  }
  filamentGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const filaments = new THREE.Points(
    filamentGeo,
    new THREE.PointsMaterial({
      color: new THREE.Color("#ffe9a8"),
      size: 0.025,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    })
  );
  group.add(filaments);

  // Centre-right — clear of the 440px left copy column
  group.position.set(1.95, 0.28, 0.1);

  return {
    group,
    setVisible(v) {
      group.visible = v;
    },
    setOpacity(t) {
      // t 1 = full hero, 0 = hidden
      const s = Math.max(0.001, t);
      group.scale.setScalar(0.72 + s * 0.18);
      group.visible = t > 0.02;
      glow.intensity = 1.35 * t;
      group.position.x = 1.95 + (1 - t) * 0.8;
    },
    update(t) {
      uniforms.uTime.value = t;
      shell.rotation.y = t * 0.12;
      shell.rotation.x = Math.sin(t * 0.2) * 0.08;
      core.rotation.y = -t * 0.25;
      rings.forEach((r, i) => {
        r.rotation.z = t * (0.2 + i * 0.08) * (i % 2 === 0 ? 1 : -1);
      });
      filaments.rotation.y = t * 0.15;
      group.position.y = 0.28 + Math.sin(t * 0.7) * 0.045;
    },
    dispose() {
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
