// Offline stand-in for the n8ao package (not installable in this workspace).
// N8AOPass renders the scene itself and then applies ambient occlusion, so this
// wrapper does the same: a RenderPass followed by three.js GTAOPass, exposing the
// `configuration` fields studio.js sets.
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
export class N8AOPass extends Pass {
  constructor(scene, camera, width, height) {
    super();
    this.needsSwap = true;
    this.scenePass = new RenderPass(scene, camera);
    this.ao = new GTAOPass(scene, camera, width, height);
    this.ao.output = GTAOPass.OUTPUT.Default;
    const ao = this.ao;
    this.configuration = new Proxy({ aoRadius: 0.2, distanceFalloff: 0.65, intensity: 1 }, {
      set(target, key, value) {
        target[key] = value;
        ao.updateGtaoMaterial({ radius: target.aoRadius * 2.5, distanceFallOff: target.distanceFalloff, scale: 1 });
        ao.blendIntensity = Math.min(1, target.intensity * 0.85);
        return true;
      },
    });
  }
  setSize(width, height) { this.scenePass.setSize(width, height); this.ao.setSize(width, height); }
  render(renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
    this.scenePass.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive); // scene -> readBuffer
    this.ao.renderToScreen = this.renderToScreen;
    this.ao.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);       // readBuffer + AO -> writeBuffer
  }
  dispose() { this.ao.dispose(); }
}
