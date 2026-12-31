import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type V3 = [number, number, number];

/**
 * Collects simple solids and merges them by material, so a room full of
 * furniture costs one draw call per material instead of one per part.
 */
export class Kit<M extends string> {
  private parts = new Map<M, THREE.BufferGeometry[]>();
  private frame = new THREE.Matrix4();

  /** Runs `build` with positions relative to a place and turn. */
  at(position: V3, turn: number, build: () => void) {
    const before = this.frame.clone();
    this.frame.multiply(new THREE.Matrix4().makeRotationY(turn).setPosition(...position));
    build();
    this.frame.copy(before);
  }

  add(material: M, geometry: THREE.BufferGeometry, position: V3, rotation: V3 = [0, 0, 0]) {
    const solid = geometry.index ? geometry.toNonIndexed() : geometry;
    solid.clearGroups();
    solid.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotation)).setPosition(...position));
    solid.applyMatrix4(this.frame);
    worldUv(solid);
    const list = this.parts.get(material);
    if (list) list.push(solid);
    else this.parts.set(material, [solid]);
  }

  box(material: M, size: V3, position: V3, rotation?: V3) {
    this.add(material, new THREE.BoxGeometry(...size), position, rotation);
  }
  /** A box with softened edges, for anything seen up close. */
  soft(material: M, size: V3, position: V3, radius = 0.02, rotation?: V3) {
    this.add(material, new RoundedBoxGeometry(...size, radius > 0.012 ? 2 : 1, Math.min(radius, Math.min(...size) / 2.01)), position, rotation);
  }
  tube(material: M, radius: number, height: number, position: V3, rotation?: V3, top = radius, sides = 16) {
    this.add(material, new THREE.CylinderGeometry(top, radius, height, sides), position, rotation);
  }
  ball(material: M, radius: number, position: V3, squash: V3 = [1, 1, 1]) {
    const geometry = new THREE.SphereGeometry(radius, 14, 10);
    geometry.scale(...squash);
    this.add(material, geometry, position);
  }

  merge(): { material: M; geometry: THREE.BufferGeometry }[] {
    return [...this.parts].map(([material, parts]) => {
      const geometry = mergeGeometries(parts);
      parts.forEach((part) => part.dispose());
      return { material, geometry };
    });
  }
}

/** Texture coordinates in metres, so wood and carpet keep one scale everywhere. */
function worldUv(geometry: THREE.BufferGeometry) {
  const { position, normal } = geometry.attributes;
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i += 1) {
    const nx = Math.abs(normal.getX(i));
    const ny = Math.abs(normal.getY(i));
    const nz = Math.abs(normal.getZ(i));
    const [u, v] =
      ny >= nx && ny >= nz
        ? [position.getX(i), position.getZ(i)]
        : nx >= nz
          ? [position.getZ(i), position.getY(i)]
          : [position.getX(i), position.getY(i)];
    uv.set([u, v], i * 2);
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}
