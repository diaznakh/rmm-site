import * as THREE from "three";

/**
 * Surgical Stripe-style hairline arc: thin gold bezier + one travelling pulse dot.
 * Zero bloom, zero thick tubes.
 */
export function createTicketPulse() {
  const group = new THREE.Group();
  group.name = "ticketPulse";
  group.visible = false;

  const curve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.3, 0.8, 0.2),
    new THREE.Vector3(0.7, 0.8, 0.2),
    new THREE.Vector3(1, 0, 0)
  );

  const linePts = curve.getPoints(48);
  const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
  const line = new THREE.Line(
    lineGeo,
    new THREE.LineBasicMaterial({
      color: new THREE.Color("#c4a574"),
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
  );
  group.add(line);

  const dot = new THREE.Mesh(
    new THREE.SphereGeometry(0.018, 12, 12),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color("#f0e0b8"),
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    })
  );
  group.add(dot);

  let active = false;
  let progress = 0;
  const _p = new THREE.Vector3();

  function rebuild() {
    const pts = curve.getPoints(48);
    line.geometry.setFromPoints(pts);
  }

  return {
    group,
    setEndpoints(from, to) {
      const midY = Math.max(from.y, to.y) + 0.85;
      const midZ = (from.z + to.z) * 0.5 + 0.35;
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
      rebuild();
    },
    setActive(v) {
      active = v;
      group.visible = v;
      if (!v) progress = 0;
    },
    update(dt) {
      if (!active) return;
      progress = (progress + dt * 0.55) % 1;
      curve.getPoint(progress, _p);
      dot.position.copy(_p);
      line.material.opacity = 0.32 + 0.2 * Math.sin(progress * Math.PI);
    },
    dispose() {
      line.geometry.dispose();
      line.material.dispose();
      dot.geometry.dispose();
      dot.material.dispose();
    },
  };
}
