// @file Draws a robot's sensor from its design (renderRobotSensor): a plate and its packed volumes (domes, prisms or pyramids) in one mesh each, turning together about the joint's axis while it works.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { renderModel_smooth } from './renderModel';
import { renderRobotMotion_tagSensor } from './renderRobotMotion';
import type { RenderRobotSensorDesign } from './renderRobotSensor';

const DOME_SIDES = 14;

/** One sensor, the end of its joint on 0, facing `way`. Its head turns by renderRobotMotion_sense. */
export function renderRobotSensorMesh_build(d: RenderRobotSensorDesign, way: readonly [number, number, number], plate: THREE.Material, volumes: THREE.Material): THREE.Group {
  const unit = new THREE.Group();
  unit.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...way));
  const head = new THREE.Group();
  head.name = 'head (turns)';
  const back = new THREE.Mesh(renderRobotSensorMesh_plate(d), plate);
  back.name = 'plate';
  const one = renderRobotSensorMesh_volume(d);
  const all = new THREE.Mesh(mergeGeometries(d.volumes.map((p) => {
    const g = one.clone().rotateZ(p.angle);
    if (p.lean) g.applyMatrix4(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(-Math.sin(p.toward), Math.cos(p.toward), 0), p.lean));
    return g.translate(p.u, p.v, p.w);
  })), volumes);
  all.name = `${d.count} ${d.orient} ${d.shape}s · ${d.stack}`;
  head.add(back, all);
  unit.add(head);
  renderRobotMotion_tagSensor(head, { type: d.type, spin: d.spin });
  return unit;
}

function renderRobotSensorMesh_plate(d: RenderRobotSensorDesign): THREE.BufferGeometry {
  const shape = new THREE.Shape(d.plate.map(([u, v]) => new THREE.Vector2(u, v)));
  return renderRobotSensorMesh_plain(new THREE.ExtrudeGeometry(shape, { depth: d.thick, bevelEnabled: false }));
}

/** One volume on its base at 0, out of the plate along +z; a lying one along +x, resting on the plate. */
function renderRobotSensorMesh_volume(d: RenderRobotSensorDesign): THREE.BufferGeometry {
  const r = d.size / 2;
  if (d.orient === 'lying') {
    const pyramid = d.shape === 'pyramid';
    const g = pyramid ? new THREE.ConeGeometry(r, d.length, d.sides) : new THREE.CylinderGeometry(r, r, d.length, d.sides);
    // A prism lies on a face: the middle of one ends at the bottom.
    if (!pyramid) g.rotateY(Math.PI / 2 - Math.PI / d.sides);
    g.rotateX(Math.PI / 2).rotateY(Math.PI / 2);
    return renderRobotSensorMesh_plain(g.translate(0, 0, pyramid ? r : r * Math.cos(Math.PI / d.sides)));
  }
  const g = d.shape === 'dome' ? new THREE.SphereGeometry(r, DOME_SIDES, DOME_SIDES / 2, 0, 2 * Math.PI, 0, Math.PI / 2).scale(1, d.length / r, 1)
    : d.shape === 'prism' ? new THREE.CylinderGeometry(r, r, d.length, d.sides).translate(0, d.length / 2, 0)
    : new THREE.ConeGeometry(r, d.length, d.sides).translate(0, d.length / 2, 0);
  return renderRobotSensorMesh_plain(g.rotateX(Math.PI / 2));
}

function renderRobotSensorMesh_plain(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  geometry.clearGroups();
  return renderModel_smooth(geometry);
}
