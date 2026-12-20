/* Interactive GenSpec model viewer. All dimensions are in model coordinates. */
(() => {
  'use strict';

  const TAU = 2 * Math.PI;
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const subtract = (a, b) => a.map((n, i) => n - b[i]);
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const unit = v => {
    const length = Math.hypot(...v) || 1;
    return v.map(n => n / length);
  };

  function meshBuilder(simple) {
    const positions = [], normals = [], colors = [], palette = new Map();
    const bounds = {min: [Infinity,Infinity,Infinity], max: [-Infinity,-Infinity,-Infinity]};
    function colorOf(hex) {
      if (!palette.has(hex)) {
        let value = String(hex).replace('#','');
        if (value.length === 3) value = value.split('').map(c=>c+c).join('');
        const n = parseInt(value,16);
        palette.set(hex,[(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]);
      }
      return palette.get(hex);
    }
    function triangle(a,b,c,paint,n1,n2=n1,n3=n1) {
      const surface = cross(subtract(b,a),subtract(c,a));
      if (dot(surface,surface) < 1e-17) return;
      if (dot(surface,n1) < 0) { [b,c] = [c,b]; [n2,n3] = [n3,n2]; }
      positions.push(...a,...b,...c);
      normals.push(...n1,...n2,...n3);
      const color = colorOf(paint); colors.push(...color,...color,...color);
      for (const point of [a,b,c]) for(let i=0;i<3;i++){
        bounds.min[i]=Math.min(bounds.min[i],point[i]);
        bounds.max[i]=Math.max(bounds.max[i],point[i]);
      }
    }
    function box(center,size,paint,rotation=[0,0,0]) {
      const [sx,sy,sz] = rotation.map(Math.sin), [cx,cy,cz] = rotation.map(Math.cos);
      function rotate([x,y,z]) {
        const y1=y*cx-z*sx, z1=y*sx+z*cx;
        const x2=x*cy+z1*sy;
        return [x2*cz-y1*sz,x2*sz+y1*cz,-x*sy+z1*cy];
      }
      for(let axis=0;axis<3;axis++) for(const sign of [-1,1]) {
        const face=[];
        for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
          const p=[0,0,0]; p[axis]=sign;p[(axis+1)%3]=u;p[(axis+2)%3]=v;
          face.push(rotate(p.map((n,i)=>n*size[i]/2)).map((n,i)=>n+center[i]));
        }
        const raw=[0,0,0];raw[axis]=sign;const n=rotate(raw);
        triangle(face[0],face[1],face[2],paint,n);
        triangle(face[0],face[2],face[3],paint,n);
      }
    }
    function tube(from,to,radius,paint,count=14,endRadius=radius) {
      const delta=subtract(to,from), length=Math.hypot(...delta);
      if(length<1e-7) return;
      const axis=unit(delta), u=unit(cross(axis,Math.abs(axis[1])<.93?[0,1,0]:[0,0,1]));
      const v=cross(axis,u);
      const steps=simple?Math.min(radius>.35?18:10,count):count;
      const bottom=[],top=[],surface=[];
      for(let i=0;i<steps;i++) {
        const angle=TAU*i/steps;
        const radial=u.map((n,j)=>n*Math.cos(angle)+v[j]*Math.sin(angle));
        surface.push(unit(radial.map((n,j)=>n+axis[j]*(radius-endRadius)/length)));
        bottom.push(from.map((n,j)=>n+radius*radial[j]));
        top.push(to.map((n,j)=>n+endRadius*radial[j]));
      }
      const bottomNormal=axis.map(n=>-n);
      for(let i=0;i<steps;i++) {
        const j=(i+1)%steps;
        triangle(bottom[i],bottom[j],top[j],paint,surface[i],surface[j],surface[j]);
        triangle(bottom[i],top[j],top[i],paint,surface[i],surface[j],surface[i]);
        triangle(from,bottom[i],bottom[j],paint,bottomNormal);
        triangle(to,top[i],top[j],paint,axis);
      }
    }
    function path(points,radius,paint,sides=12) {
      for(let i=1;i<points.length;i++) tube(points[i-1],points[i],radius,paint,sides);
    }
    function sphere(center,radii,paint) {
      if(typeof radii==='number') radii=[radii,radii,radii];
      const rings=simple?5:8, segments=simple?9:16;
      const layer=[];
      for(let j=0;j<=rings;j++) {
        const latitude=Math.PI*j/rings-Math.PI/2, row=[];
        for(let i=0;i<segments;i++) {
          const angle=TAU*i/segments;
          const direction=[Math.cos(latitude)*Math.cos(angle),Math.sin(latitude),Math.cos(latitude)*Math.sin(angle)];
          row.push({p:direction.map((n,k)=>center[k]+n*radii[k]),n:unit(direction.map((n,k)=>n/radii[k]))});
        }
        layer.push(row);
      }
      for(let j=0;j<rings;j++) for(let i=0;i<segments;i++) {
        const h=(i+1)%segments, a=layer[j][i], b=layer[j][h], c=layer[j+1][h], d=layer[j+1][i];
        triangle(a.p,b.p,c.p,paint,a.n,b.n,c.n); triangle(a.p,c.p,d.p,paint,a.n,c.n,d.n);
      }
    }
    return {api:{box,tube,path,sphere},positions,normals,colors,bounds};
  }

  const vertexSource = [
    'precision mediump float;',
    'attribute vec3 aPoint, aNormal, aColor;',
    'uniform vec3 uRight, uUp, uFront, uTarget;',
    'uniform vec2 uScale;',
    'varying vec3 vColor, vNormal, vWorld;',
    'void main() {',
    ' vec3 p=aPoint-uTarget;',
    ' gl_Position=vec4(dot(p,uRight)*uScale.x,dot(p,uUp)*uScale.y,-dot(p,uFront)*0.055,1.0);',
    ' vColor=aColor; vNormal=aNormal; vWorld=aPoint;',
    '}'
  ].join('\n');
  const fragmentSource = [
    'precision mediump float;',
    'varying vec3 vColor, vNormal, vWorld;',
    'uniform vec3 uFront;',
    'uniform float uFloor;',
    'void main(){',
    ' if(uFloor>0.5){',
    '  vec2 p=vWorld.xz;',
    '  float dx=max(0.0,abs(p.x+0.05)-2.78);',
    '  float soft=exp(-dx*dx/0.73-p.y*p.y/1.25);',
    '  float railOffset=abs(p.y)-0.81;',
    '  float rail=exp(-dx*dx/0.11-railOffset*railOffset/0.065);',
    '  gl_FragColor=vec4(0.11,0.16,0.20,0.20*soft+0.21*rail); return;',
    ' }',
    ' vec3 n=normalize(vNormal); vec3 lamp=normalize(vec3(-0.52,0.92,0.57));',
    ' float hemi=0.50+0.19*(n.y*0.5+0.5);',
    ' float diffuse=hemi+0.38*max(0.0,dot(n,lamp))+0.095*max(0.0,dot(n,uFront));',
    ' float spec=pow(max(0.0,dot(n,normalize(lamp+uFront))),32.0);',
    ' float occlusion=0.85+0.15*smoothstep(0.1,1.55,vWorld.y);',
    ' gl_FragColor=vec4(vColor*diffuse*occlusion+vec3(spec*0.13),1.0);',
    '}'
  ].join('\n');

  function startGL(canvas,mesh,gl) {
    const program=gl.createProgram(), shaders=[];
    for(const [type,source] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]){
      const shader=gl.createShader(type); shaders.push(shader);
      gl.shaderSource(shader,source); gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error('Viewer shader unavailable');
      gl.attachShader(program,shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error('Viewer program unavailable');
    gl.useProgram(program);
    const buffers=[], locations={};
    for(const name of ['uRight','uUp','uFront','uTarget','uScale','uFloor']) locations[name]=gl.getUniformLocation(program,name);
    const modelCount=mesh.positions.length/3;
    const floor=[-7,0,-4,7,0,-4,7,0,4,-7,0,-4,7,0,4,-7,0,4];
    for(const [name,values,extra] of [['aPoint',mesh.positions,floor],['aNormal',mesh.normals,Array(18).fill(0)],['aColor',mesh.colors,Array(18).fill(0)]]) {
      const buffer=gl.createBuffer();buffers.push(buffer);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      const data=new Float32Array(values.length+18); data.set(values);data.set(extra,values.length);
      gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
      const index=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index,3,gl.FLOAT,false,0,0);
    }
    return {
      draw(camera){
        gl.viewport(0,0,canvas.width,canvas.height);
        gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.uniform3fv(locations.uRight,camera.right);gl.uniform3fv(locations.uUp,camera.up);
        gl.uniform3fv(locations.uFront,camera.front);gl.uniform3fv(locations.uTarget,camera.target);
        gl.uniform2f(locations.uScale,camera.pixelsPerUnit*2/canvas.width,camera.pixelsPerUnit*2/canvas.height);
        gl.disable(gl.CULL_FACE);gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        gl.uniform1f(locations.uFloor,1);gl.drawArrays(gl.TRIANGLES,modelCount,6);
        gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);
        gl.uniform1f(locations.uFloor,0);gl.drawArrays(gl.TRIANGLES,0,modelCount);
      },
      dispose(){buffers.forEach(b=>gl.deleteBuffer(b));shaders.forEach(s=>gl.deleteShader(s));gl.deleteProgram(program);}
    };
  }

  function startCanvas(canvas,mesh) {
    const ctx=canvas.getContext('2d');if(!ctx) throw Error('Canvas unavailable');
    const {positions,colors,normals}=mesh,faces=[];
    const light=unit([-.52,.92,.57]);
    for(let i=0;i<positions.length;i+=9) {
      const vertices=[0,3,6].map(k=>positions.slice(i+k,i+k+3));
      const n=unit(cross(subtract(vertices[1],vertices[0]),subtract(vertices[2],vertices[0])));
      const mid=[0,1,2].map(k=>(vertices[0][k]+vertices[1][k]+vertices[2][k])/3);
      const smooth=unit([0,1,2].map(k=>normals[i+k]+normals[i+3+k]+normals[i+6+k]));
      const shade=(.50+.19*(smooth[1]*.5+.5)+.38*Math.max(0,dot(smooth,light))+.04)*(.86+.14*clamp(mid[1]/1.55,0,1));
      const rgb=colors.slice(i,i+3).map(n=>Math.round(clamp(n*shade,0,1)*255));
      faces.push({vertices,n,mid,depth:0,paint:'rgb('+rgb.join(',')+')'});
    }
    function shadow(x,z,rx,rz,alpha) {
      ctx.save();ctx.translate(x,z);ctx.scale(rx,rz);
      const gradient=ctx.createRadialGradient(0,0,.2,0,0,1);
      gradient.addColorStop(0,'rgba(24,37,46,'+alpha+')');
      gradient.addColorStop(.65,'rgba(24,37,46,'+alpha*.76+')');
      gradient.addColorStop(1,'rgba(24,37,46,0)');
      ctx.fillStyle=gradient;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
    return {draw({right,up,front,target,pixelsPerUnit:s}){
      const ox=canvas.width/2-dot(target,right)*s, oy=canvas.height/2+dot(target,up)*s;
      ctx.clearRect(0,0,canvas.width,canvas.height);ctx.save();
      ctx.setTransform(right[0]*s,-up[0]*s,right[2]*s,-up[2]*s,ox,oy);
      shadow(0,0,4.2,1.55,.23);shadow(0,.75,3.68,.45,.18);shadow(0,-.75,3.68,.45,.18);ctx.restore();
      const visible=[];
      for(const face of faces) if(dot(face.n,front)>0){face.depth=dot(front,face.mid);visible.push(face);}
      visible.sort((a,b)=>a.depth-b.depth);
      for(const {vertices,paint} of visible) {
        ctx.beginPath();
        const [a,b,c]=vertices;
        ctx.moveTo(ox+dot(a,right)*s,oy-dot(a,up)*s);
        ctx.lineTo(ox+dot(b,right)*s,oy-dot(b,up)*s);ctx.lineTo(ox+dot(c,right)*s,oy-dot(c,up)*s);
        ctx.closePath();ctx.fillStyle=paint;ctx.fill();
      }
    },dispose(){}};
  }

  function cameraFor(canvas,bounds,yaw,pitch) {
    const sin=Math.sin(yaw), cos=Math.cos(yaw), elevation=Math.sin(pitch), horizontal=Math.cos(pitch);
    const right=[cos,0,-sin], front=[sin*horizontal,elevation,cos*horizontal], up=[-sin*elevation,horizontal,-cos*elevation];
    const size=subtract(bounds.max,bounds.min), target=bounds.min.map((p,i)=>p+size[i]/2);
    const width=Math.hypot(size[0],size[2]);
    const height=size[1]*horizontal+(Math.abs(sin)*size[0]+Math.abs(cos)*size[2])*elevation;
    const pixelsPerUnit=Math.min(canvas.width*.92/width,canvas.height*.84/height);
    return {right,up,front,target,pixelsPerUnit};
  }

  window.mountGenViewer=function mountGenViewer(options) {
    let {canvas}=options;
    const {stage,playButton,resetButton,fallback}=options;
    const yawStart=-.53,pitchStart=.235;
    let yaw=yawStart,pitch=pitchStart,frame=0,last=0,rotationSince=0,visible=true,disposed=false,needsDraw=true;
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    let playing=!reduced.matches,drag=null,renderer,bounds,mode;
    const cleanup=[];
    function listen(node,type,handler,opts) {node.addEventListener(type,handler,opts);cleanup.push(()=>node.removeEventListener(type,handler,opts));}
    function factory(simple){
      const mesh=meshBuilder(simple);
      window.buildGenset(mesh.api);
      if(!mesh.positions.length)throw Error('Model is empty');
      bounds=mesh.bounds;return mesh;
    }
    function switchCanvas() {
      const replacement=canvas.cloneNode(false);canvas.replaceWith(replacement);canvas=replacement;
    }
    function imageFallback(){
      stage.dataset.renderer='image';canvas.hidden=true;
      if(fallback)fallback.hidden=false;
      if(playButton)playButton.disabled=true;
      if(resetButton)resetButton.disabled=true;
    }
    try{
      let gl=null;
      try{
        gl=canvas.getContext('webgl',{antialias:true,alpha:true,premultipliedAlpha:true,preserveDrawingBuffer:false,powerPreference:'low-power'});
        if(gl){renderer=startGL(canvas,factory(false),gl);mode='webgl';}
      }catch(error){if(gl)switchCanvas();}
      if(!renderer){renderer=startCanvas(canvas,factory(true));mode='canvas';}
    }catch(error){imageFallback();return {dispose(){},toggle(){},reset(){}};}
    stage.dataset.renderer=mode;
    if(fallback)fallback.hidden=true;
    canvas.hidden=false;canvas.tabIndex=0;canvas.style.touchAction='pan-y';canvas.style.cursor='grab';
    if(!canvas.hasAttribute('aria-label')) canvas.setAttribute('aria-label','Rotatable 3D diesel generator. Drag or use arrow keys to turn. Press Space to pause or resume, or Home to reset.');
    let resize,intersection;
    function syncLabel(){
      if(!playButton)return;
      const label=playButton.querySelector('[data-label]')||playButton;
      label.textContent=playing?'Pause':'Rotate';
      playButton.setAttribute('aria-label',playing?'Pause automatic rotation':'Start automatic rotation');
      playButton.setAttribute('aria-pressed',String(playing));
      stage.dataset.spinning=playing?'true':'false';
    }
    function requestDraw(){
      needsDraw=true;
      if(!frame&&!disposed&&visible&&!document.hidden)frame=requestAnimationFrame(draw);
    }
    function draw(time) {
      frame=0;if(disposed||!visible||document.hidden)return;
      if(last && !needsDraw && mode==='canvas' && time-last<70){frame=requestAnimationFrame(draw);return;}
      if(playing&&last&&time>rotationSince){yaw+=Math.min((time-last)/1000,.105)*.116;}
      last=time;
      const size=canvas.getBoundingClientRect();
      if(size.width<=0||size.height<=0){last=0;return;}
      const dpr=Math.min(window.devicePixelRatio||1,mode==='canvas'?1.35:2);
      const w=Math.round(size.width*dpr),h=Math.round(size.height*dpr);
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      renderer.draw(cameraFor(canvas,bounds,yaw,pitch));
      needsDraw=false;
      if(playing)frame=requestAnimationFrame(draw);
    }
    function spin(value){
      playing=value;last=0;rotationSince=performance.now();syncLabel();requestDraw();
    }
    function toggle(){spin(!playing);}
    function reset(){yaw=yawStart;pitch=pitchStart;spin(false);}
    function press(event){
      if(event.button!==0||!event.isPrimary)return;
      drag={id:event.pointerId,x:event.clientX,y:event.clientY,lastX:event.clientX,lastY:event.clientY,moving:false};
    }
    function move(event){
      if(!drag||drag.id!==event.pointerId)return;
      const dx=event.clientX-drag.lastX,dy=event.clientY-drag.lastY;
      if(!drag.moving) {
        const totalX=Math.abs(event.clientX-drag.x),totalY=Math.abs(event.clientY-drag.y);
        if(Math.max(totalX,totalY)<3)return;
        if(event.pointerType==='touch'&&totalY>totalX){drag=null;return;}
        drag.moving=true;canvas.setPointerCapture(event.pointerId);canvas.style.cursor='grabbing';spin(false);
      }
      drag.lastX=event.clientX;drag.lastY=event.clientY;
      yaw-=dx*.009;pitch=clamp(pitch+dy*.006,.10,.84);requestDraw();
    }
    function release(event){
      if(!drag||event.pointerId!==drag.id)return;
      drag=null;canvas.style.cursor='grab';
      if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);
    }
    function keydown(event){
      if(event.altKey||event.ctrlKey||event.metaKey)return;
      switch(event.key) {
        case 'ArrowLeft': yaw-=.16;break;
        case 'ArrowRight': yaw+=.16;break;
        case 'ArrowUp': pitch=clamp(pitch+.07,.10,.84);break;
        case 'ArrowDown': pitch=clamp(pitch-.07,.10,.84);break;
        case 'Home': event.preventDefault();reset();return;
        case ' ': event.preventDefault();toggle();return;
        default:return;
      }
      event.preventDefault();spin(false);
    }
    function pauseFrames(){if(frame)cancelAnimationFrame(frame);frame=0;last=0;}
    function dispose(){
      disposed=true;pauseFrames();cleanup.forEach(fn=>fn());resize?.disconnect();intersection?.disconnect();renderer.dispose();
    }
    listen(canvas,'pointerdown',press);listen(canvas,'pointermove',move);
    for(const event of ['pointerup','pointercancel','lostpointercapture'])listen(canvas,event,release);
    listen(canvas,'keydown',keydown);
    if(playButton)listen(playButton,'click',toggle);if(resetButton)listen(resetButton,'click',reset);
    if(mode==='webgl')listen(canvas,'webglcontextlost',e=>{e.preventDefault();dispose();switchCanvas();window.mountGenViewer({...options,canvas});},{once:true});
    listen(document,'visibilitychange',()=>{if(document.hidden)pauseFrames();else requestDraw();});
    if(reduced.addEventListener)listen(reduced,'change',()=>{if(reduced.matches)spin(false);});
    if('ResizeObserver' in window){resize=new ResizeObserver(requestDraw);resize.observe(canvas);}else listen(window,'resize',requestDraw);
    if('IntersectionObserver' in window){
      intersection=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(visible)requestDraw();else pauseFrames();});
      intersection.observe(canvas);
    }
    rotationSince=performance.now()+1150;syncLabel();requestDraw();
    return {dispose,toggle,reset};
  };
})();
