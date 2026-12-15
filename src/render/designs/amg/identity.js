import { PI, sin, cos } from '../surfaces.js';

// The five strokes taper in width. Cut the counters out of the vinyl
// instead of painting their background in the body colour.
export function amgMark(k,at,ink='#fff') {
  if(k.low || k.clay) return;
  k.graphic((g,w,h)=>{
    g.fillStyle=ink;
    g.scale(w/656,h/86);
    g.transform(1,0,-.39,1,33,2);
    for(const [x,width] of [[0,32],[41,25],[75,19],[103,14],[126,9]]) g.fillRect(x,0,width,82);
    const polygon=(...points)=>{
      g.moveTo(points[0],points[1]);
      for(let i=2;i<points.length;i+=2) g.lineTo(points[i],points[i+1]);
      g.closePath();
    };
    g.beginPath();
    polygon(145,82,181,0,271,0,313,82,278,82,269,63,190,63,181,82);
    polygon(199,42,259,42,249,21,209,21);
    polygon(318,82,318,0,368,0,402,50,435,0,484,0,484,82,454,82,454,26,418,82,386,82,349,26,349,82);
    polygon(515,0,621,0,621,21,529,21,523,26,523,56,529,61,592,61,592,50,553,50,553,32,622,32,
      622,82,514,82,499,76,493,62,493,20,499,6);
    g.fill('evenodd');
  },at,7.65,42,9);
}

// Ring and three folded metal blades, each ridge standing proud of
// both facets. Basis axes run right and up as seen from outside.
export function star(k,at,r,backing=true) {
  const {m,surface}=k, point=(a,q,h=0)=>at(r*q*sin(a),r*q*cos(a),r*h);
  const circle=(u,t)=>point(2*PI*u,t);
  if(backing) surface(m.inner,56,2,circle);
  surface(m.chrome,64,10,(u,v)=>point(2*PI*u,.957+.046*cos(2*PI*v),.045+.054*sin(2*PI*v)));
  for(let i=0;i<3;i++) {
    const a=2*PI*i/3;
    for(const s of [-1,1]) surface(s<0?m.chrome:m.metal,6,2,(u,v)=>{
      const x=(.94*u-.075*(1-u)*v), y=s*.136*(1-u)*v;
      return at(r*(x*sin(a)+y*cos(a)),r*(x*cos(a)-y*sin(a)),r*(.042+.083*(1-v)*(1-u)));
    });
  }
}
