import * as THREE from "three";

/**
 * Luminous GLSL energy ribbon from phone → KDS tablet.
 * TubeGeometry + additive scrolling pulse + micro-sparks.
 */
export function createTicketPulse() {
  const group = new THREE.Group();
  group.name = "ticketPulse";
  group.visible = false;

  const curve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(-0.6, 0.2, 0.3),
    new THREE.Vector3(-0.1, 1.2, 0.7),
    new THREE.Vector3(0.6, 1.2, 0.7),
    new THREE.Vector3(1.0, 0.3, 0.3)
  );

  const uniforms = {
    uTime: { value: 0 },
    uActive: { value: 0 },
  };

  const tube = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 64, 0.028, 12, false),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec2 vUv;
        uniform float uTime;
        uniform float uActive;

        void main() {
          float flow = fract(vUv.x * 2.0 - uTime * 0.85);
          float pulse = smoothstep(0.0, 0.15, flow) * smoothstep(1.0, 0.55, flow);
          float core = exp(-pow((vUv.y - 0.5) * 5.0, 2.0));
          float edge = pow(core, 1.4);
          vec3 gold = vec3(1.0, 0.82, 0.42);
          vec3 amber = vec3(0.95, 0.48, 0.12);
          vec3 col = mix(amber, gold, pulse) * (0.35 + pulse * 1.4) * edge;
          float alpha = (0.15 + pulse * 0.85) * edge * uActive;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    })
  );
  group.add(tube);

  // Soft outer halo tube
  const halo = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 48, 0.06, 8, false),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color("#c9a227"),
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  group.add(halo);

  // Soft highlights along the ribbon (not dotted-sphere particles)
  const sparkCount = 8;
  const sparkGeo = new THREE.BufferGeometry();
  const sparkPos = new Float32Array(sparkCount * 3);
  sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(
    sparkGeo,
    new THREE.PointsMaterial({
      color: new THREE.Color("#ffe9a8"),
      size: 0.028,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    })
  );
  group.add(sparks);

  let active = false;
  let progress = 0;

  function rebuildTube() {
    tube.geometry.dispose();
    halo.geometry.dispose();
    tube.geometry = new THREE.TubeGeometry(curve, 64, 0.028, 12, false);
    halo.geometry = new THREE.TubeGeometry(curve, 48, 0.06, 8, false);
  }

  return {
    group,
    setEndpoints(from, to) {
      const midY = Math.max(from.y, to.y) + 1.15;
      const midZ = Math.max(from.z, to.z) + 0.65;
      curve.v0.copy(from);
      curve.v1.set(
        THREE.MathUtils.lerp(from.x, to.x, 0.3),
        midY,
        midZ
      );
      curve.v2.set(
        THREE.MathUtils.lerp(from.x, to.x, 0.7),
        midY,
        midZ
      );
      curve.v3.copy(to);
      rebuildTube();
    },
    setActive(v) {
      active = v;
      group.visible = v;
      uniforms.uActive.value = v ? 1 : 0;
      if (!v) progress = 0;
    },
    update(dt, t) {
      if (!active) return;
      uniforms.uTime.value = t;
      progress = (progress + dt * 0.55) % 1;
      const arr = sparkGeo.attributes.position.array;
      for (let i = 0; i < sparkCount; i++) {
        const u = (progress + i / sparkCount) % 1;
        const p = curve.getPoint(u);
        arr[i * 3] = p.x;
        arr[i * 3 + 1] = p.y;
        arr[i * 3 + 2] = p.z;
      }
      sparkGeo.attributes.position.needsUpdate = true;
      sparks.material.opacity = 0.45 + 0.5 * Math.sin(progress * Math.PI * 2);
      halo.material.opacity = 0.08 + 0.1 * Math.sin(t * 2.2);
    },
    dispose() {
      tube.geometry.dispose();
      tube.material.dispose();
      halo.geometry.dispose();
      halo.material.dispose();
      sparkGeo.dispose();
      sparks.material.dispose();
    },
  };
}
