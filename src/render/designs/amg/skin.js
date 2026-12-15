import { abs, clamp, mix, sections } from '../surfaces.js';
import { ease } from '../studies/skin.js';

const roll=t=>1-Math.sqrt(1-clamp(t)**2);

const bell=t=>Math.exp(-t*t);

// C190 evolution. Metres from the ground under the CG. The extreme
// stations are the splitter and wing trailing edge (+2.461 / -2.285).
// The roof, not the radio whip, sets the quoted 1.238 m height.
export function amgShell({a,b}) {
  const tail=-2.194, nose=2.315;
  const roof=[.467,-.178,-.853,-1.846,.812,1.238,.767,.555];
  const foil={height:1.127,pitch:.059,span:.966,chord:.327,overhang:.088};
  // Centre, bonnet valley, fender crest, shoulder, half beam, crest position.
  // Leave 4 mm per side for the rolled wheel arch return.
  const station=sections([
    [tail,.818,.807,.786,.706,.981,.712],
    [-2.106,.835,.828,.805,.718,.991,.737],
    [-1.9,.853,.847,.837,.73,1.006,.793],
    [-1.59,.871,.87,.872,.747,1.018,.824],
    [-b,.875,.876,.88,.758,1.0205,.858],
    [-1.015,.863,.867,.868,.751,1.016,.849],
    [-.776,.827,.829,.821,.73,.984,.819],
    [-.464,.81,.808,.79,.692,.947,.776],
    [.156,.8,.796,.78,.679,.938,.765],
    [.49,.788,.785,.781,.683,.954,.778],
    [.747,.772,.76,.797,.709,.988,.786],
    [1.073,.748,.735,.818,.728,1.016,.802],
    [a,.726,.718,.818,.724,1.0205,.805],
    [1.655,.708,.699,.801,.695,1.019,.792],
    [1.924,.683,.676,.773,.651,1.015,.775],
    [2.158,.654,.654,.74,.611,1.008,.759],
    [2.276,.635,.638,.721,.584,1.001,.734],
    [nose,.603,.611,.698,.543,.996,.742],
  ]);
  const width=x=>station(x)[4], edge=x=>station(x)[3];
  const bottom=x=>.087+.069*ease((-x-b-.362)/.44);
  const corners=(x,t)=>{
    const aft=x<0, q=clamp(aft?(-x-b-.374)/(-tail-b-.374):(x-a-.36)/(nose-a-.36));
    const sweep=aft?.147*t*t+.254*roll(t*t):.139*t*t+.229*roll(t*t);
    return x+(aft?1:-1)*q*q*(2-q)*sweep;
  };
  const inlet=(x,z)=>{
    const t=(1.929-x)/.329;
    return ease(t/.86)*ease((1-t)/.105)*ease((.307+.079*t-abs(z))/.079);
  };
  function deck(x,z,d=0) {
    const [mid,valley,peak,shoulder,w,crest]=station(x);
    const t=clamp(abs(z)/w), seam=.443+.086*ease((2.29-x)/1.36);
    let y=t<seam?mix(mid,valley,ease(t/seam)):mix(valley,peak,ease((t-seam)/(crest-seam)));
    y-=(peak-shoulder)*roll((t-crest)/(1-crest));
    const hood=ease((x-.637)/.277)*ease((nose-x)/.255);
    y+=hood*(.034*bell(t/.292)-.012*bell((t-seam)/.056))-.067*inlet(x,z);
    const well=ease((roof[0]+.172*(1-t*t)-x)/.13)*ease((x+1.825)/.193)*ease((.765-abs(z))/.063);
    return [corners(x,t),y+d-.61*well,z];
  }
  // An undercut immediately below the shoulder flows into a much
  // deeper outlet behind the front tyre and disappears at the sill.
  const rear=sections([[.15,.064,.053],[.293,.049,.037],[.414,-.013,.008],
    [.485,-.019,.002],[.551,.009,.006],[.675,.039,.016],[.756,.025,.008],[.818,0,0]]);
  function flank(x,y,s,d=0) {
    const t=clamp((edge(x)-y)/(edge(x)-bottom(x)));
    const end=ease((-x-b-.377)/.54), fore=ease((x-a-.36)/.64);
    const door=ease((a-.351-x)/.253)*ease((x+b-.37)/.361);
    const flute=.063*bell((y-.438-.04*x)/.143)+.067*t*t;
    const [offset,tuck]=rear(y);
    return [corners(x,1)+end*offset*.27*ease(t/.24)-fore*.038*t*t,y,
      s*(width(x)+d-.011*t*t-door*flute*ease(t/.15)-end*tuck*ease(t/.28)-fore*.048*t*t*t)];
  }
  function face(f,z,y,d=0) {
    const x=f?nose:tail, t=clamp(abs(z)/width(x)), h=deck(x,z)[1];
    const v=clamp((h-y)/(h-bottom(x))), side=flank(x,y,1), q=ease((t-.81)/.19);
    const curve=f?.091*(1-Math.exp(-Math.max(0,h-y)/.062))-.093*v*v-.018*bell((y-.287)/.129)*ease((t-.6)/.27)
      :rear(y)[0]*ease((h-y)/.059);
    return [corners(x,t)+mix(curve,side[0]-corners(x,1),q)+(f?1:-1)*d*(1-.82*q),y,
      z*(1-mix(.012*v*v,width(x)-side[2],q)/width(x))+Math.sign(z)*d*q];
  }
  const front=(z,y,d)=>face(true,z,y,d), back=(z,y,d)=>face(false,z,y,d);
  const opening=.678;
  const brow=sections([[0,.557],[.268,.548],[.408,.513],[.496,.459],[.577,.377],[.649,.289],[.674,.236],[opening,.213]]);
  const mouth=z=>brow(abs(z))[0];
  const chin=z=>{
    const t=clamp(abs(z)/opening);
    return .116+.018*t*t+.079*roll((t-.843)/.157);
  };
  const exit=z=>.311+.068*(1-ease((abs(z)-.59)/.183))-.152*ease((abs(z)-.776)/.186);
  return {tail,nose,deck,width,edge,bottom,flank,front,back,roof,foil,mouth,chin,opening,exit};
}
