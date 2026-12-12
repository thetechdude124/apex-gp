import { SurfaceSynth } from './surface.js';

class Tyres extends AudioWorkletProcessor {
  constructor() {
    super();
    this.synth = new SurfaceSynth(sampleRate);
    this.port.onmessage = ({ data }) => this.synth.set(data);
  }

  process(inputs, outputs) {
    this.synth.render(outputs[0][0], outputs[0][1]);
    return true;
  }
}

registerProcessor('apex-tyres', Tyres);
