import { sides, clamp } from '../surfaces.js';

// Vector paint laid out in fractions of a panel. The same artwork is
// wrapped onto curved surfaces by the showroom and the player's car.
function rectangle(g,color,x,y,w,h) {
  g.fillStyle=color;
  g.fillRect(x,y,w,h);
}
function text(g,word,x,y,height,width,color='#fff',font='bold') {
  g.fillStyle=color;
  g.textAlign='center';
  g.textBaseline='middle';
  g.font=font+' '+height+'px Arial, sans-serif';
  g.fillText(word,x,y,width);
}
function panel(k,draw,point,aspect,n=22,m=8) {
  return k.graphic((g,w,h)=>{ g.scale(w/768,h/768); draw(g); },point,aspect,n,m);
}
export function wordmark(k,point,aspect=8) {
  k.graphic((g,w,h)=>{
    [...'CADILLAC'].forEach((c,i)=>text(g,c,(i+.5)*w/8,h*.524,h*.944,w*.108,'#fafafa','500'));
  },point,aspect,44,10);
}
export function badge(k,point) {
  panel(k,g=>{
    g.transform(1,0,-.49,1,383,0);
    for(const [x,c] of [[0,'#fac524'],[128,'#b6b8bd'],[256,'#ed102f']]) {
      rectangle(g,c,x,0,121,754);
      rectangle(g,'#14151a',x,325,121,107);
    }
  },point,3);
}
function crest(k,point) {
  panel(k,drawCrest,point,2.5);
}
export function drawCrest(g) {
  for(const [scale,c] of [[1,'#f4f6fb'],[.932,'#13151a'],[.8,'#dfe0e2']]) {
    g.save();
    g.translate(384,350);
    g.scale(scale,scale); g.translate(-384,-350);
    g.beginPath(); g.moveTo(0,0); g.lineTo(768,0); g.lineTo(689,531);
    g.lineTo(384,760); g.lineTo(79,531); g.closePath();
    g.fillStyle=c; g.fill();
    if(scale===.8) {
      g.clip();
      for(const [x,y,swap] of [[0,0,0],[391,0,1],[0,391,1],[391,391,0]]) {
        rectangle(g,swap?'#b01423':'#ffba17',x,y,378,378);
        rectangle(g,swap?'#0b49b4':'#11151d',x,y+123,378,129);
        if(swap) rectangle(g,'#f1f1f0',x,y+252,378,67);
      }
    }
    g.restore();
  }
}
const red='#d91c27';
function raceNumber(k,spec,point,backlit=false) {
  const board=panel(k,g=>{
    const imsa=spec.livery===3;
    rectangle(g,red,0,0,768,768);
    rectangle(g,'#fff',0,0,768,155);
    text(g,imsa?'IMSA':'24h   LE MANS',384,81,148,706,'#18375e','italic bold');
    text(g,k.number,384,477,700,711,'#fff','bold');
  },point,1.04,18,16);
  if(board && k.racing && backlit) (spec.numberBoards ??= []).push(board);
}
function category(k,spec,point) {
  panel(k,g=>{
    rectangle(g,'#f7f9fd',0,0,768,768);
    if(spec.livery===3) text(g,'GTP',384,416,722,711,red);
    else {
      text(g,'HYPER',384,202,391,724,red);
      text(g,'CAR',384,581,525,713,red);
    }
  },point,1.23);
}

export function stripes(k,spec,shell,s,wedge) {
  const {m,surface}=k;
  const flank=(x,y,d=.005)=>shell.side(x,y,s,d);
  const place=(x,y,w,h,d)=>(u,v)=>flank(x+s*w*(u-.5),y+h*v,d);
  const slash=(mat,x,y,len,h,slope)=>surface(mat,39,3,(u,v)=>
    flank(x-len*u+.116*v,y+slope*u+h*v,.006));
  if(k.clay) return;
  if(spec.livery!==2) slash(m.enamel,.667,.383,1.657,.022,.106);
  slash(m.accent,.738,.339,.541,.018,.038);
  slash(m.accent,.628,.308,.479,.009,.032);
  if(spec.livery!==2) slash(m.accent,.363,.462,.726,.013,.056);
  slash(m.accent,.826,.394,.266,.029,.021);
  if(k.low) return;
  // Work backwards from the wedge's physical width to keep independent
  // vertical sides on the number board despite its diagonal rear seam.
  const patch=(x,y,w,h)=>(u,v)=>{
    const px=x+s*(u-.5)*w, py=y+v*h;
    let a=0,b=0;
    for(let j=0;j<4;j++) {
      b=(py-.119)/(.479-.078*a);
      a=(px-.562-.512*b)/(.747-.511*b);
    }
    return wedge(a,b,.01);
  };
  raceNumber(k,spec,patch(1.149,.143,.299,.287),true);
  category(k,spec,patch(.893,.148,.175,.133));
  k.label('MICHELIN',place(2.223,.171,.223,.047,.009),'#fff',4.7,1,'#183e8a');
  panel(k,g=>{
    text(g,'Mobil',282,407,711,555);
    text(g,'o',228,418,697,132,red);
    rectangle(g,'#fff',576,91,186,601);
    text(g,'1',671,409,744,159,'#101219');
  },place(-2.068,.595,.387,.11),3.51);
  k.label('MICHELIN',place(-2.079,.457,.338,.071),'#fff',5,.96,'#143990');
  k.label(spec.livery===3?'IMSA':'WEC',place(-.468,.344,.339,.087),'#172839',3.84,.91,'#fff');
  k.label('dallara',place(2.201,.345,.22,.059,.01),'#ffde85',3.5,.9);
  // Small concentric service marker and the two marks below the class panel.
  const marker=d=>flank(-.938,.314,d);
  k.rod(m.yellow,marker(.008),marker(.014),.025,.025,14);
  k.rod(m.enamel,marker(.014),marker(.017),.014,.014,14);
  for(const x of [.854,.959]) surface(m.yellow,2,2,patch(x,.118,.008,.028));
  if(spec.livery===2) k.label('WHELEN',place(.061,.412,.858,.111,.012),'#fff',8,1);
  panel(k,g=>{
    for(let i=0;i<13;i++) rectangle(g,i%2?'#252933':'#dce0ea',0,i*59,768,59);
    rectangle(g,'#272933',0,0,329,418);
    for(let x=0;x<8;x++) for(let y=0;y<6;y++) rectangle(g,'#e3e7ef',13+x*40,15+y*68,18,31);
  },place(-2.117,.286,.146,.079),1.89);
}
export function markings(k,spec,{deck}) {
  const hood=(x,z,w,h)=>(u,v)=>deck(x-h*v,z+w*(.5-u),.006);
  raceNumber(k,spec,hood(1.771,0,.362,.431));
  category(k,spec,hood(1.783,-.321,.193,.188));
  k.label('HY',hood(1.788,.319,.165,.181),'#fff',.97,.92,red);
  crest(k,hood(2.602,0,.208,.136));
  if(spec.livery===2) k.label('WHELEN',hood(2.044,0,.867,.215),'#fff',4,1);
  else k.label(spec.livery===3?'IMSA':'WEC',hood(1.899,0,.361,.118),'#142358',4,.98,'#fafafa');
  if(spec.livery!==3) for(const s of sides) {
    k.label('24h',hood(1.512,s*.482,.116,.104),'#fff',1.2,.95);
  }
}

// Linear-light fade to graphite behind the door. Also bake the ramp
// into the merged rival shells so the paint survives distance changes.
export function fade(graphic) {
  const {position,color}=graphic.attributes;
  for(let i=0;i<position.count;i++) {
    const u=clamp((position.getX(i)+.241)/1.169);
    const c=.006+.994*u*u*(3-2*u);
    color.setXYZ(i,c,c,c);
  }
}
