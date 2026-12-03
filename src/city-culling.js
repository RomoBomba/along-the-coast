import * as T from 'three';

// Matrices and colours are static in the batches below. Retain their original
// order (also for glass) and keep the original bounding sphere for draw sorting.
const matrix = new T.Matrix4();
const piece = new T.Sphere();
const view = new T.Frustum();
const worldSphere = new T.Sphere();

function rangesFor(mesh) {
  const ranges = [];
  const geometry = mesh.geometry;
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  let last;
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    const e = matrix.elements;
    piece.copy(geometry.boundingSphere).applyMatrix4(matrix);
    // All fronds on one crown have the same pivot. Test the whole crown once.
    if (last && last.x === e[12] && last.y === e[13] && last.z === e[14]) {
      last.end = i + 1;
      last.bound.union(piece);
    } else {
      last = {start:i, end:i + 1, x:e[12], y:e[13], z:e[14], bound:piece.clone()};
      ranges.push(last);
    }
  }
  return ranges;
}

function trackCityBatch(batches, mesh) {
  if (mesh.count < 2) return;
  if (!mesh.boundingSphere) mesh.computeBoundingSphere();
  const batch = {mesh, count:mesh.count, casts:mesh.castShadow, enabled:false};
  batches.add(batch);
  mesh.addEventListener('dispose', () => {
    batches.delete(batch);
    if (batch.shadow) {
      batch.shadow.removeFromParent();
      batch.shadow.dispose();
    }
  });
}

function prepare(batch) {
  const mesh = batch.mesh;
  batch.ranges = rangesFor(mesh);
  batch.matrices = mesh.instanceMatrix.array.slice();
  batch.colors = mesh.instanceColor?.array.slice();
  batch.mainMask = new Uint8Array(batch.ranges.length);
  batch.lightMask = new Uint8Array(batch.ranges.length);
  if (!batch.casts) return;
  const shadow = new T.InstancedMesh(mesh.geometry, mesh.material, batch.count);
  shadow.boundingSphere = mesh.boundingSphere.clone();
  shadow.castShadow = true;
  shadow.count = 0;
  // Zero visible instances in the colour pass. The depth pass uses its own
  // ordered matrices, including trees and vehicles off screen that cast into view.
  shadow.onBeforeShadow = () => { shadow.count = batch.shadowCount; };
  shadow.onAfterShadow = () => { shadow.count = 0; };
  batch.shadow = shadow;
}

function setMode(batch, enabled) {
  if (!batch.matrices) prepare(batch);
  const mesh = batch.mesh;
  if (enabled) {
    batch.mainMask.fill(255);
    batch.lightMask.fill(255);
    mesh.castShadow = false;
    if (batch.shadow) {
      mesh.add(batch.shadow);
      batch.shadow.matrixWorld.copy(mesh.matrixWorld);
    }
  } else {
    batch.shadow?.removeFromParent();
    mesh.castShadow = batch.casts;
    mesh.count = batch.count;
    mesh.instanceMatrix.array.set(batch.matrices);
    mesh.instanceMatrix.needsUpdate = true;
    if (batch.colors) {
      mesh.instanceColor.array.set(batch.colors);
      mesh.instanceColor.needsUpdate = true;
    }
  }
  batch.enabled = enabled;
}

function writeSubset(batch, mesh, mask, colors) {
  let count = 0;
  const target = mesh.instanceMatrix;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const {start,end} = batch.ranges[i];
    target.array.set(batch.matrices.subarray(start * 16,end * 16), count * 16);
    if (colors) mesh.instanceColor.array.set(colors.subarray(start * 3,end * 3), count * 3);
    count += end - start;
  }
  if (count) {
    target.needsUpdate = true;
    if (colors) mesh.instanceColor.needsUpdate = true;
  }
  return count;
}

function installCityCulling(batches, scene, light, enabledHere) {
  let active = false;
  const cameraMatrix = new T.Matrix4();
  scene.onBeforeRender = (renderer, renderedScene, camera) => {
    const enabled = enabledHere();
    if (!enabled && !active) return;
    active = enabled;
    if (enabled) {
      view.setFromProjectionMatrix(cameraMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      light.shadow.updateMatrices(light);
    }
    for (const batch of batches) {
      if (batch.enabled !== enabled) setMode(batch, enabled);
      if (!enabled) continue;
      const mesh = batch.mesh;
      let ancestor = mesh;
      while (ancestor && ancestor.visible) ancestor = ancestor.parent;
      if (ancestor) continue;
      const lightView = light.shadow.getFrustum();
      // Coarse bounds reject whole batches before visiting the crown/car bounds.
      worldSphere.copy(mesh.boundingSphere).applyMatrix4(mesh.matrixWorld);
      const inView = view.intersectsSphere(worldSphere);
      const inLight = batch.casts && lightView.intersectsSphere(worldSphere);
      let mainChanged = false, shadowChanged = false;
      for (let i = 0; i < batch.ranges.length; i++) {
        if (inView || inLight) worldSphere.copy(batch.ranges[i].bound).applyMatrix4(mesh.matrixWorld);
        const main = Number(inView && view.intersectsSphere(worldSphere));
        const shadow = Number(inLight && lightView.intersectsSphere(worldSphere));
        if (main !== batch.mainMask[i]) { batch.mainMask[i] = main; mainChanged = true; }
        if (shadow !== batch.lightMask[i]) { batch.lightMask[i] = shadow; shadowChanged = true; }
      }
      if (mainChanged) mesh.count = writeSubset(batch, mesh, batch.mainMask, batch.colors);
      if (batch.shadow && shadowChanged) {
        batch.shadowCount = writeSubset(batch, batch.shadow, batch.lightMask);
        batch.shadow.visible = batch.shadowCount > 0;
      }
    }
  };
}

export function makeCityCulling() {
  const batches = new Set();
  return {
    track: mesh => trackCityBatch(batches, mesh),
    install: (scene, light, enabledHere) => installCityCulling(batches, scene, light, enabledHere),
  };
}
