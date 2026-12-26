// The wet ledge he stands on is a real mirror: the scene is drawn a second time from below the stone, at a third of the size.
import * as THREE from 'three';

export function createMirror(height) {
  const view = new THREE.PerspectiveCamera(), to = new THREE.Matrix4(), aim = new THREE.Vector3(), eye = new THREE.Vector3(), cut = new THREE.Plane(), q = new THREE.Vector4(), c4 = new THREE.Vector4();
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  const none = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  none.needsUpdate = true;
  const uniforms = { uMirror: { value: none }, uMirrorTo: { value: to }, uMirrorOn: { value: 0 } };
  return {
    uniforms,
    // hidden: whatever lies under the ledge or is too fine to matter in it
    draw(renderer, scene, camera, hidden, on) {
      uniforms.uMirrorOn.value = on ? 1 : 0;
      if (!on) return;
      const w = Math.max(1, Math.round(renderer.domElement.width / 3)), h = Math.max(1, Math.round(renderer.domElement.height / 3));
      if (target.width !== w || target.height !== h) target.setSize(w, h);
      camera.updateMatrixWorld();
      // Everything about the camera, turned over in the plane of the stone
      eye.setFromMatrixPosition(camera.matrixWorld);
      aim.set(0, 0, -1).applyQuaternion(camera.quaternion).add(eye);
      view.position.set(eye.x, 2 * height - eye.y, eye.z);
      view.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      view.up.y *= -1;
      view.lookAt(aim.x, 2 * height - aim.y, aim.z);
      view.up.negate();
      view.lookAt(aim.x, 2 * height - aim.y, aim.z);
      view.near = camera.near; view.far = camera.far;
      view.updateMatrixWorld();
      const P = view.projectionMatrix.copy(camera.projectionMatrix), e = P.elements;
      e[8] *= -1; e[12] *= -1;
      to.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(P).multiply(view.matrixWorldInverse);
      // Start the picture at the stone itself, so nothing below it gets in the way
      cut.normal.set(0, 1, 0); cut.constant = -height;
      cut.applyMatrix4(view.matrixWorldInverse);
      c4.set(cut.normal.x, cut.normal.y, cut.normal.z, cut.constant);
      q.set((Math.sign(c4.x) + e[8]) / e[0], (Math.sign(c4.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
      c4.multiplyScalar(2 / c4.dot(q));
      e[2] = c4.x; e[6] = c4.y; e[10] = c4.z + 1 - 0.002; e[14] = c4.w;
      view.projectionMatrixInverse.copy(P).invert();

      const seen = hidden.map((o) => o.visible), was = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, ask = renderer.shadowMap.needsUpdate;
      hidden.forEach((o) => (o.visible = false));
      uniforms.uMirror.value = none; // a picture cannot be read while it is being drawn
      renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, view);
      renderer.setRenderTarget(was);
      renderer.shadowMap.autoUpdate = auto; renderer.shadowMap.needsUpdate = ask;
      uniforms.uMirror.value = target.texture;
      hidden.forEach((o, i) => (o.visible = seen[i]));
    },
  };
}
