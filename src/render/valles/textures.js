import * as T from 'three';

export function random(seed) {
  return () => ((seed = Math.imul(1664525,seed)+1013904223>>>0) / 4294967296);
}

// One repeatable tile. R holds fine asphalt grit, G smooth changes of turf
// colour, B rounded gravel chips and A groups of overlapping grass blades.
export function aggregate() {
  const r=random(9581), n=512, mask=n-1;
  const bytes=new Uint8Array(n*n*4);
  const lattice=Float32Array.from({length:128*128},r);
  const sample=(x,y)=>lattice[(x&127)+(y&127)*128];
  const ease=t=>t*t*(3-2*t);
  const mix=(a,b,t)=>a+(b-a)*t;
  function noise(x,y) {
    const i=x|0,j=y|0,u=ease(x-i),v=ease(y-j);
    return mix(mix(sample(i,j),sample(i+1,j),u),mix(sample(i,j+1),sample(i+1,j+1),u),v);
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++) {
    const k=4*(x+n*y);
    bytes[k]=r()*255;
    bytes[k+1]=noise(x*.25,y*.25)*255;
    bytes[k+2]=55+r()*65;
    bytes[k+3]=77+r()*78;
  }
  for(let i=0;i<9300;i++) {
    const x=n*r()|0,y=n*r()|0,a=2+r()*3.4,b=1.7+r()*2.6;
    const hue=112+r()*87;
    for(let j=-4;j<=4;j++)for(let k=-5;k<=5;k++) {
      const l=k/a,t=j/b;
      if(l*l+t*t<1)bytes[4*(((x+k)&mask)+n*((y+j)&mask))+2]=hue-38*t-13*l;
    }
  }
  for(let i=0;i<46000;i++) {
    const x=n*r(),y=n*r(),dx=r()*8-4,dy=1+r()*6,value=45+r()*153;
    for(let j=0;j<6;j++) {
      const k=((x+dx*j/6)&mask)+n*((y+dy*j/6)&mask);
      bytes[4*k+3]=value+j*6;
    }
  }
  const tex=new T.DataTexture(bytes,n,n);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;tex.anisotropy=8;tex.needsUpdate=true;
  return tex;
}

// World-space sampling continues across the terrain cut and all the
// separately culled verge tiles. Keep mowing contrast below the tyre marks.
export const turfGLSL=/* glsl */`
  uniform sampler2D turfMap, macroMap;
  vec3 turf(vec2 p) {
    vec2 field=mat2(.84,.54,-.54,.84)*p;
    float broad=texture2D(stone,field/1840.).g-.5;
    float tufts=texture2D(stone,p/226.).g-.5;
    float clumps=texture2D(stone,field/32.).g-.5;
    float blades=texture2D(stone,p/5.2).a-.5;
    float cut=smoothstep(-.45,.45,sin(field.x*.69+.15*broad+.038*tufts))-.5;
    vec3 hue=vec3(1.)+vec3(.34,.185,.055)*broad+vec3(.17,.135,.07)*tufts;
    // real blades: the turf picture read at two sizes, so it holds up under the camera and across a bank
    float fine=dot(texture2D(turfMap,p*.19).rgb,vec3(.3,.5,.2))/.107;
    float mid=dot(texture2D(turfMap,mat2(.8,.6,-.6,.8)*p*.037+.23).rgb,vec3(.3,.5,.2))/.107;
    // lush and thin growth over tens of metres, with dry straw-coloured patches
    float growth=texture2D(macroMap,p*.0083+.37).r, patchy=texture2D(macroMap,mat2(.34,.94,-.94,.34)*p*.061+.11).r;
    float dry=smoothstep(.5,.78,growth*.55+patchy*.45)*.34;
    vec3 c=hue*(1.+.16*cut+.1*clumps)*(.94+.3*broad+.14*tufts);
    c*=mix(1.,fine,.34)*mix(1.,mid,.22)*(.84+.32*(growth*.6+patchy*.4));
    return mix(c,c*vec3(1.32,1.12,.78),dry*.55);
  }
`;
