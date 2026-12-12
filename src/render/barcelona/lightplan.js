import { length, timing } from '../../sim/barcelona/layout.js';
import { frame, offset, verge } from '../../sim/barcelona/surface.js';

// Positions are in survey metres. Stay outside the catch fence, using the
// building and Principal roof lips where the grandstands flank the grid.
export function lightPlan() {
  const [back,main]=timing.drs;
  const banks=[];
  function add(s,side,zone) {
    const wall=verge(s,side).wall;
    let height=0, d=wall+1.7;
    if(side===-1 && s>3817 && s<4093) { d=wall+2.64; height=23.56; }
    if(side===1 && s>3832 && s<4145) { d=21; height=13.36; }
    const [x,y,z]=offset(frame(s),side*d);
    banks.push({s,side,zone,d,height,x,y,z});
  }
  function span(a,b,spacing,zone) {
    const count=Math.ceil((b-a)/spacing), step=(b-a)/count;
    for(let i=0;i<count;i++) {
      const s=a+step*(i+.5);
      // Leave the overhead trusses, hospitality bridge and timing pylon clear.
      const post=[823,1501,1930,2553,4003,4194].find(u=>Math.abs(u-s)<(u===2553?14:5));
      const u=post ? post+(post===2553?14:6)*Math.sign(s-post||1) : s;
      if(zone) {
        add(u,-1,zone);add(u,1,zone);
      } else {
        let side=i%2?1:-1;
        if(verge(u,side).wall>34 || (u>3416 && u<3769))side=verge(u,-1).wall<verge(u,1).wall?-1:1;
        add(u,side,zone);
      }
    }
  }
  span(0,back.start,48,null);
  span(back.start,back.end,34,'back');
  span(back.end,main.start,46,null);
  span(main.start,main.end,27,'main');
  span(main.end,length,46,null);
  return banks;
}

// Bake the overlapping, directed beams once at load. One filtered lookup
// replaces hundreds of individual lights on the track and static architecture.
// R = cool stadium light, G = warmer garage work lights. B records the
// local road height, so the spill fades out below the roofs and treetops.
export const mapSpan=1536, resolution=768;
export function beamMap(banks) {
  const scale=resolution/mapSpan;
  const values=new Uint8Array(resolution*resolution*4);
  function pool(s,d,along,across,strength,channel=0) {
    const f=frame(s), [x,,z]=offset(f,d);
    const cx=(x+mapSpan/2)*scale-.5,cy=(z+mapSpan/2)*scale-.5;
    const r=Math.ceil(Math.max(along,across)*scale*3);
    for(let j=Math.floor(cy)-r;j<=cy+r;j++)for(let i=Math.floor(cx)-r;i<=cx+r;i++) {
      const a=i-cx,b=j-cy;
      const u=(a*f.dx+b*f.dz)/(scale*along), v=(b*f.dx-a*f.dz)/(scale*across);
      const gain=Math.round(128*strength*Math.exp(-.5*(u*u+v*v)));
      if(!gain)continue;
      const k=4*(j*resolution+i), total=values[k]+values[k+1];
      values[k+2]=Math.round((values[k+2]*total+f.y*6*gain)/(total+gain));
      values[k+channel]=Math.min(255,values[k+channel]+gain);
    }
  }
  for(const {s,zone,side} of banks) {
    // Concentrate the brightest part of the beam on the near half of
    // the tarmac and overlap its edges with the neighbouring fixtures.
    if(zone)pool(s,side*4,zone==='main'?11:13,14,zone==='main'?.52:.46);
    else pool(s,side*3,17,13,.55);
    pool(s,side*8,6,6,.14);
  }
  const pit=timing.pit;
  for(let s=pit.limit;s<=pit.release;s+=10)pool(s,22,4.8,4.4,.71,1);
  for(const s of [pit.split,pit.limit,pit.release])pool(s,s===pit.split?9:pit.lane,10,5,.53,1);
  return values;
}
