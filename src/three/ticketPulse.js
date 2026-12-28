import * as THREE from "three";

/**
 * Animated glowing gold ticket-pulse arc from phone → KDS tablet.
 */
export function createTicketPulse() {
  const group = new THREE.Group();
  group.name = "ticketPulse";
  group.visible = false;

  const curve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(-1.1, 0.2, 0.4),
    new THREE.Vector3(-0.3, 1.35, 0.8),
    new THREE.Vector3(0.5, 1.35, 0.8),
    new THREE.Vector3(1.2, 0.35, 0.35)
  );

  const tube = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 48, 0.012, 8, false),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color("#f0d78c"),
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  group.add(tube);

  const beadCount = 7;
  const beads = [];
  const beadGeo = new THREE.SphereGeometry(0.035, 12, 12);
  const beadMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#ffe9a8"),
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  for (let i = 0; i < beadCount; i++) {
    const bead = new THREE.Mesh(beadGeo, beadMat.clone());
    beads.push(bead);
    group.add(bead);
  }

  // Soft glow sprites via larger translucent spheres
  const glowGeo = new THREE.SphereGeometry(0.09, 12, 12);
  const glowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#c9a227"),
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const glow = new THREE.Mesh(glowGeo, glowMat);
  group.add(glow);

  let active = false;
  let progress = 0;

  return {
    group,
    setEndpoints(from, to) {
      const midY = Math.max(from.y, to.y) + 1.05;
      const midZ = Math.max(from.z, to.z) + 0.55;
      curve.v0.copy(from);
      curve.v1.set(
        THREE.MathUtils.lerp(from.x, to.x, 0.28),
        midY,
        midZ
      );
      curve.v2.set(
        THREE.MathUtils.lerp(from.x, to.x, 0.72),
        midY,
        midZ
      );
      curve.v3.copy(to);
      tube.geometry.dispose();
      tube.geometry = new THREE.TubeGeometry(curve, 48, 0.012, 8, false);
    },
    setActive(v) {
      active = v;
      group.visible = v;
      if (!v) progress = 0;
    },
    update(dt) {
      if (!active) return;
      progress = (progress + dt * 0.55) % 1;
      for (let i = 0; i < beadCount; i++) {
        const t = (progress + i / beadCount) % 1;
        const p = curve.getPoint(t);
        beads[i].position.copy(p);
        beads[i].material.opacity = 0.35 + 0.65 * Math.sin(t * Math.PI);
        beads[i].scale.setScalar(0.7 + 0.6 * Math.sin(t * Math.PI));
      }
      const head = curve.getPoint(progress);
      glow.position.copy(head);
      tube.material.opacity = 0.22 + 0.18 * Math.sin(progress * Math.PI * 2);
    },
    dispose() {
      tube.geometry.dispose();
      tube.material.dispose();
      beadGeo.dispose();
      beads.forEach((b) => b.material.dispose());
      glowGeo.dispose();
      glowMat.dispose();
    },
  };
}
