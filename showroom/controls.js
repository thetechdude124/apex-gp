const clamp = (x,a,b) => Math.min(b,Math.max(a,x));

export function controls(studio, onChange) {
  const canvas=studio.renderer.domElement;
  const pointers=new Map();
  let frame=0, previous=0, spinning=false, moved=false;
  function draw(time) {
    frame=0;
    if(spinning) {
      studio.yaw=(studio.yaw+Math.min(time-previous,60)*.017)%360;
      previous=time;
      redraw();
    }
    studio.draw();
  }
  function redraw() {
    if(!frame) frame=requestAnimationFrame(draw);
  }
  function spin(value) {
    spinning=value;
    previous=performance.now();
    if(value && (studio.onboard || studio.focus)) studio.preset('angle');
    if(value) studio.view=null;
    onChange(studio.view,spinning);
    redraw();
  }
  function preset(key) {
    studio.preset(key);
    spin(false);
  }
  function orbit(dx,dy) {
    if (studio.onboard) {
      studio.yaw=clamp(studio.yaw-dx*.51,-89,89);
      studio.lift=clamp(studio.lift+dy*.49,-38,34);
    } else {
      studio.view=null;
      studio.yaw-=dx;
      studio.lift=clamp(studio.lift+dy,-89.99,89.99);
    }
    spin(false);
  }
  function zoom(factor) {
    studio.zoom=clamp(studio.zoom*factor,.68,3.6);
    if(studio.zoom<=1) studio.pan=[0,0];
    redraw();
  }
  function pan(dx,dy) {
    if(studio.onboard) return;
    const lim=.26*studio.zoom;
    studio.pan[0]=clamp(studio.pan[0]+dx/studio.width,-lim,lim);
    studio.pan[1]=clamp(studio.pan[1]+dy/studio.height,-lim,lim);
    redraw();
  }
  function size() {
    if(!canvas.clientWidth || !canvas.clientHeight) return;
    studio.size(canvas.clientWidth,canvas.clientHeight);
    redraw();
  }
  const distance=()=>{
    const [a,b]=pointers.values();
    return Math.hypot(a.x-b.x,a.y-b.y);
  };
  const observer=new ResizeObserver(size);
  observer.observe(canvas);
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.addEventListener('pointerdown',e=>{
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY}); moved=false;
    spin(false);
  });
  canvas.addEventListener('pointermove',e=>{
    const prev=pointers.get(e.pointerId);
    if(!prev) return;
    const dx=e.clientX-prev.x,dy=e.clientY-prev.y;
    const before=pointers.size===2 && distance();
    prev.x=e.clientX; prev.y=e.clientY;
    if(Math.abs(dx)+Math.abs(dy)>0) moved=true;
    if(before) {
      zoom(distance()/before);
      if(studio.zoom>1) pan(dx/2,dy/2);
    } else if(e.shiftKey || e.buttons===2) pan(dx,dy);
    else orbit(dx*.34,dy*.31);
  });
  canvas.addEventListener('lostpointercapture',e=>pointers.delete(e.pointerId));
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    const d=e.deltaY*(e.deltaMode===1?17:1);
    zoom(Math.exp(-clamp(d,-200,200)*.00175));
  },{passive:false});
  const reset=()=>preset(studio.onboard?studio.view:'angle');
  canvas.ondblclick=()=>{ if(!moved) reset(); };
  canvas.onkeydown=e=>{
    const op={
      ArrowLeft:()=>orbit(-10,0), ArrowRight:()=>orbit(10,0), ArrowUp:()=>orbit(0,7), ArrowDown:()=>orbit(0,-7),
      '+':()=>zoom(1.2), '=':()=>zoom(1.2), '-':()=>zoom(1/1.2), Home:reset, End:()=>preset('bottom'),
    }[e.key];
    if(op) { e.preventDefault(); op(); }
  };
  return {
    redraw, size, preset, reset, zoom, spin, toggle:()=>spin(!spinning),
    capture:()=>({yaw:studio.yaw, lift:studio.lift, zoom:studio.zoom, pan:[...studio.pan], view:studio.view, focus:studio.focus}),
    restore:camera=>{
      if(!camera) return;
      const {yaw,lift,zoom,view,pan}=camera;
      if(!Array.isArray(pan) || pan.length!==2 || ![yaw,lift,zoom,...pan].every(Number.isFinite)) return;
      Object.assign(studio,{yaw,lift,zoom,view,focus:camera.focus || null,pan:[...pan]}); spin(false);
    },
  };
}
