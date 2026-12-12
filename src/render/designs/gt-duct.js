import { mix, PI, cos, sin, abs, signedPow } from './surfaces.js';

export function intake(k,map,shape,frame,aspect,edge=.087) {
  // Rolled outer edge, dark return wall and inset radiator screen.
  const ring=(u,r,d)=>map(r*signedPow(cos(2*PI*u),shape),r*signedPow(sin(2*PI*u),shape),d);
  const depth=aspect>3?.037:.025;
  const wall=(mat,a,b,h0,h1)=>k.surface(mat,88,4,(u,v)=>ring(u,mix(a,b,v),mix(h0,h1,v)));
  wall(frame,1.022,1,-.014,depth*.74);
  wall(frame,1,1-edge*.42,depth*.74,depth);
  const inset=k.distant ? .019 : .004;
  wall(k.m.inner,1-edge*.42,1-edge,depth,inset);
  k.surface(k.m.black,80,17,(u,v)=>ring(u,(1-edge)*(1-v),inset));
  if (!k.low) {
    // Clip the honeycomb to the same superellipse as the raised surround.
    k.graphic((g,w,h)=>{
      g.beginPath();
      const signed=t=>Math.sign(t)*abs(t)**shape;
      for(let j=0;j<=162;j++){
        const a=j*2*PI/162;
        g.lineTo(w*(.5+.5*(1-edge)*signed(cos(a))),h*(.5+.5*(1-edge)*signed(sin(a))));
      }
      g.clip();
      const pitch=aspect>2.5?10:21;
      g.strokeStyle='#585e66'; g.lineWidth=pitch*.134; g.beginPath();
      for(let j=0;j<h/pitch+2;j++) for(let i=0;i<w/(pitch*1.73)+2;i++) {
        const x=(i*1.73+(j%2)*.865)*pitch,y=j*1.5*pitch;
        for(let a=0;a<=6;a++) {
          const px=x+pitch*sin(a*PI/3),py=y+pitch*cos(a*PI/3);
          if(a) g.lineTo(px,py); else g.moveTo(px,py);
        }
      }
      g.stroke();
    },(u,t)=>map(2*u-1,2*t-1,.008),aspect,62,22);
  }
  return ring;
}
