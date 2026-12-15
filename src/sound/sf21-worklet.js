// One continuous 720-degree clock. Interpolate phase-aligned pressure
// waves, never the microphone timeline. The V6 orders, gear mesh and final
// drive have independent clocks. Channels 0/1 = engine, 3 = transmission.
const TAU = 2 * Math.PI;
const clamp = x => Math.max(0,Math.min(1,x));
const mix = (a,b,t) => a+(b-a)*t;

class SF21 extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [['rpm',4000],['load',0],['drive',0],['cut',0],['pitch',1],
      ['gearHz',0],['finalHz',0],['regen',0]]
      .map(([name,defaultValue])=>({name,defaultValue,automationRate:'k-rate'}));
  }

  constructor({processorOptions:{bank, seed, start}}) {
    super();
    this.bank=bank;
    this.seed=seed;
    this.phase=this.random()*.5+.5;
    this.hz=start.rpm/120;
    this.load=start.load;
    this.pitch=start.pitch ?? 1;
    this.speed=this.meshHz=this.shaft=this.mesh=this.drive=0;
    this.cut=this.drift=this.rough=this.pulse=this.air=this.low=this.high=0;
    this.spool=this.spoolPhase=this.body=this.resonance=this.rush=this.edge=0;
    this.residual=start.load;
    this.intake=this.plenum=this.overrun=0;
    this.bassHz=2*Math.sin(Math.PI*143/sampleRate);
    this.release=1-Math.exp(-1/(.31*sampleRate));
    this.throat=this.throatAir=this.rolloff=0;
    this.coast=1-Math.exp(-1/(.107*sampleRate));
    this.vowel=this.breath=this.silencer=this.age=this.current=0;
    this.next=1;
    this.rate=26/sampleRate;
    this.spoolUp=1-Math.exp(-1/(1.92*sampleRate));
    this.spoolDown=1-Math.exp(-1/(.38*sampleRate));
    this.slow=1-Math.exp(-TAU*13/sampleRate);
    this.fast=1-Math.exp(-TAU*89/sampleRate);
    this.lo=1-Math.exp(-TAU*420/sampleRate);
    this.hi=1-Math.exp(-TAU*7800/sampleRate);
    // Broadband exhaust resonance measured between the upper orders.
    this.resFreq=Math.min(1.1,2*Math.sin(Math.PI*4440/sampleRate));
    this.induction=Math.min(1,2*Math.sin(Math.PI*1920/sampleRate));
    this.chest=Math.min(.9,2*Math.sin(Math.PI*302/sampleRate));
    this.top=1-Math.exp(-TAU*7650/sampleRate);
    this.muffle=1-Math.exp(-TAU*3800/sampleRate);
    this.mid=1-Math.exp(-TAU*2250/sampleRate);
    this.bodyRate=1-Math.exp(-TAU*128/sampleRate);
    this.cutRate=1-Math.exp(-1/(.003*sampleRate));
    this.shiftTime=1;
    this.down=false;
    this.port.onmessage=({data})=>{
      if(data==='stop') this.dead=true;
      if(data==='sleep') { this.asleep=true; this.shiftTime=1; }
      if(data==='wake') this.asleep=false;
      if(data==='up' || data==='down') {
        this.down=data==='down';
        this.shiftTime=0;
        this.overrun=this.down ? 1:0;
      }
    };
  }

  random() {
    this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0;
    return this.seed/2147483648-1;
  }

  process(inputs,outputs,p) {
    if(this.dead) return false;
    if(this.asleep) return true;
    const [left,right,,gears]=outputs[0], n=left.length;
    const {period,centres,pcm}=this.bank;
    const hz=Math.max(20,Math.min(110,p.rpm[0]/120)), load=clamp(p.load[0]);
    const speed=p.finalHz[0], meshHz=p.gearHz[0], pitch=p.pitch[0];
    const drive=clamp(Math.abs(p.drive[0]));
    const step=1/sampleRate;
    // Slow combustion scatter and faster, correlated pressure variation
    // under boost. More cyclic variation at idle, no periodic modulation.
    const jitter=Math.sqrt(6/this.slow), scatter=Math.sqrt(6/this.fast);
    const slow=this.slow, fast=this.fast;
    const stride=centres.length*period;
    let row=0;
    for(let i=0;i<n;i++) {
      const f=(i+1)/n;
      const t=this.shiftTime, blip=this.down && t<.115 ? Math.sin(Math.PI*t/.115) : 0;
      const demand=clamp(mix(this.load,load,f));
      this.overrun-=this.overrun*this.release;
      const l=this.down && t<.14 ? demand*(1-.53*blip)+.063*blip : demand;
      const idle=clamp((54-hz)/21)*(1-l);
      const rpmHz=mix(this.hz,hz,f)*(1+.029*blip);
      const ratio=mix(this.pitch,pitch,f);
      const noise=this.random();
      // Pressure in the plenum decays across successive downshifts.
      this.residual+=(l-this.residual)*(l>this.residual ? this.fast:this.coast);
      this.drift+=slow*(noise-this.drift);
      this.rough+=fast*(noise-this.rough);
      const wander=this.drift*jitter, rasp=this.rough*scatter;
      // Limit rare coincident pressure and ignition excursions, especially
      // below the lowest recorded band where timing is extrapolated.
      const timingOffset=wander*(.0021+.0035*idle)+rasp*(.0033+.002*(1-l));
      const pulse=rpmHz*(1+Math.min(.034,Math.max(-.034,timingOffset)));
      this.phase+=pulse*ratio*step;
      if(this.phase>=1) this.phase-=1;
      const pos=this.phase*period, ix=pos|0, ix2=(ix+1)&(period-1);
      // Across a fast shift the playhead may cross several band boundaries.
      while(row<centres.length-2 && rpmHz>centres[row+1]) row++;
      while(row>0 && rpmHz<centres[row]) row--;
      const r=clamp((rpmHz-centres[row])/(centres[row+1]-centres[row]));
      const bank=l<.45 ? 0:1, k=bank ? (l-.45)/.55:l/.45;
      // Drift among measured firing patterns over several cycles.
      // Keep the running crank position, even when changing gear.
      this.age+=this.rate;
      if(this.age>=1) {
        this.age-=1;
        this.current=this.next;
        this.next=(this.current+1+Math.floor(3.5*(1+this.random())))&7;
        this.rate=(23+7*this.random())*step;
      }
      const a=(bank+3*this.current)*stride+row*period, b=a+stride;
      const c=(bank+3*this.next)*stride+row*period, d=c+stride;
      const u=pos-ix, t0=this.age*this.age*(3-2*this.age);
      const off=mix(mix(pcm[a+ix],pcm[a+ix2],u),mix(pcm[a+period+ix],pcm[a+period+ix2],u),r);
      const on=mix(mix(pcm[b+ix],pcm[b+ix2],u),mix(pcm[b+period+ix],pcm[b+period+ix2],u),r);
      const off2=mix(mix(pcm[c+ix],pcm[c+ix2],u),mix(pcm[c+period+ix],pcm[c+period+ix2],u),r);
      const on2=mix(mix(pcm[d+ix],pcm[d+ix2],u),mix(pcm[d+period+ix],pcm[d+period+ix2],u),r);
      const wave=mix(mix(off,on,k),mix(off2,on2,k),t0)*(1+.162*t0*(1-t0))/32768;
      // Amplitude-dependent induction hiss and cycle roughness. Two
      // filters remove DC/rumble and keep the bite below the AAC roll-off.
      const breath=this.random();
      this.low+=this.lo*(breath-this.low);
      this.high+=this.hi*(breath-this.high);
      this.body+=this.bodyRate*(breath-this.body);
      this.rush+=this.mid*(breath-this.rush);
      this.air+=this.lo*(wave-this.air);
      const edge=wave-this.air;
      this.resonance+=this.resFreq*(this.high-this.edge-.49*this.resonance);
      this.edge+=this.resFreq*this.resonance;
      this.pulse+=this.fast*(Math.abs(wave)-this.pulse);
      this.breath+=this.induction*(this.rush-this.vowel-.76*this.breath);
      this.vowel+=this.induction*this.breath;
      this.silencer+=this.muffle*(this.high-this.rush-this.silencer);
      this.throatAir+=this.chest*(this.low-this.throat-1.03*this.throatAir);
      this.throat+=this.chest*this.throatAir;
      this.intake+=this.bassHz*(this.body-this.plenum-.87*this.intake);
      this.plenum+=this.bassHz*this.intake;
      const rumble=.197*this.intake*(.6+.4*l);
      const hiss=(.05*(this.low-this.body)+.088*this.throatAir+.081*this.silencer+.051*this.resonance+.149*this.breath)
        *(.729+3.07*this.pulse)*(.68+.47*this.residual+.26*this.overrun);
      // The fine upper line rises through each ignition cut and settles
      // near 5.93 kHz. Shaft speed is not proportional to crank speed.
      this.spool+=(l-this.spool)*(l>this.spool ? this.spoolUp:this.spoolDown);
      this.spoolPhase=(this.spoolPhase+ratio*(2970+3010*this.spool)*step)%1;
      const turbine=.023*this.spool*Math.sin(TAU*this.spoolPhase+.31*rasp);
      const cut=!this.down && t<.023 ? 1 : clamp(p.cut[0]);
      this.cut+=this.cutRate*(cut-this.cut);
      // Load drops much faster than the measured exhaust energy on
      // overrun. Let it decay through the next throttle blip.
      const coast=1+(.29*this.overrun+.16*clamp((106-rpmHz)/26))*(1-l);
      const gain=coast*(1-.47*this.cut)*(1-.19*idle);
      this.rolloff+=this.top*(hiss-this.rolloff);
      const signal=gain*(wave*(.731+.008*wander)+edge*(rasp*.125+.208))
        +(.99-.22*this.cut)*this.rolloff+turbine+rumble;
      // A dog engagement is a short, high, damped ring, never a bass hit.
      const ring=t<.068 ? .022*Math.sin(TAU*t*(this.down?1330:1920))*Math.exp(-t*93) : 0;
      this.shiftTime+=step;
      left[i]=right[i]=1.21*(signal+ring);
      // Two conspicuous parallel lines in the recording at 580 and 870
      // Hz near the end of the straight, plus a much finer high whistle.
      const shaft=mix(this.speed,speed,f), mesh=mix(this.meshHz,meshHz,f);
      const moving=clamp(shaft/120)*clamp(mesh/180);
      const power=moving*(.34+.66*mix(this.drive,drive,f));
      this.shaft=(this.shaft+shaft*ratio*step*(1+.002*wander))%1;
      this.mesh=(this.mesh+mesh*ratio*step)%1;
      const angle=this.shaft*TAU;
      const final=(.014+.026*l)*Math.sin(2*angle)+(.014+.028*l)*Math.sin(3*angle+.45);
      gears[i]=1.21*power*(final*(.86+.08*rasp)+.006*Math.sin(TAU*this.mesh)*(1-this.cut)
        +.004*Math.sin(angle*5+.35*rasp)+.004*p.regen[0]*Math.sin(6*angle));
    }
    this.hz=hz; this.load=load; this.pitch=pitch;
    this.drive=drive; this.speed=speed; this.meshHz=meshHz;
    return true;
  }
}
registerProcessor('apex-sf21',SF21);
