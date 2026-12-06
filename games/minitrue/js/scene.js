const app=document.getElementById('app');
if(!window.THREE){app.insertAdjacentHTML('beforeend','<div class="err">3D 引擎没能载入，请稍后重新打开。</div>');throw 0}
const T=THREE;
let pixel=false;
const renderer=new T.WebGLRenderer({antialias:false});
app.prepend(renderer.domElement);
const scene=new T.Scene();renderer.setClearColor(0x1c1a16,1);renderer.autoClear=false;scene.fog=new T.Fog(0x1c1a16,5,12);
const cam=new T.PerspectiveCamera(80,9/16,.12,30);
const CAM0=new T.Vector3(.02,1.6,1.32),LOOK=new T.Vector3(.48,.8,-1.9);
cam.position.copy(CAM0);cam.lookAt(LOOK);
function size(){const w=app.clientWidth,h=app.clientHeight;renderer.setPixelRatio(pixel?.38:Math.min(2,devicePixelRatio));renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix()}
addEventListener('resize',size);size();

// ---------- helpers
const lam=(c,o={})=>new T.MeshLambertMaterial(Object.assign({color:c},o));
function cvTex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');draw(g,w,h);const t=new T.CanvasTexture(c);t.magFilter=T.NearestFilter;t.minFilter=T.LinearFilter;t.userData={c,g};return t}
function box(w,h,d,mat,x,y,z){const m=new T.Mesh(new T.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);scene.add(m);return m}
function plane(w,h,mat,x,y,z,ry=0){const m=new T.Mesh(new T.PlaneGeometry(w,h),mat);m.position.set(x,y,z);m.rotation.y=ry;scene.add(m);return m}

// ---------- lights
scene.add(new T.HemisphereLight(0xeadfc4,0x1c1a16,.6));
const tube=new T.PointLight(0xfff1d8,1.0,13,1.6);tube.position.set(0,2.85,-1.8);scene.add(tube);
const key=new T.DirectionalLight(0xffffff,.25);key.position.set(2,4,3);scene.add(key);

// ---------- room
const R=Math.random;
function blob(g,x,y,r,n,col){g.fillStyle=col;for(let i=0;i<n;i++){g.beginPath();g.arc(x+(R()-.5)*r*1.6,y+(R()-.5)*r*1.2,r*(.25+R()*.5),0,7);g.fill()}}
function plasterTex(w,h,panels){return cvTex(w,h,(g)=>{
 g.fillStyle='#857a62';g.fillRect(0,0,w,h);
 for(let i=0;i<6000;i++){g.fillStyle=`rgba(${R()<.5?'0,0,0':'255,245,220'},${R()*.06})`;g.fillRect(R()*w,R()*h,2+R()*3,2+R()*3)}
 for(let i=0;i<34;i++){const x=R()*w,y=h*.18+R()*h*.7,r=20+R()*70;blob(g,x+4,y+4,r*1.1,14,'rgba(70,62,44,.28)');blob(g,x,y,r,16,'rgba(214,204,178,.55)');blob(g,x,y,r*.6,10,'rgba(230,222,200,.35)')}
 for(let i=0;i<14;i++){const x=R()*w,ww=10+R()*40,hh=h*(.2+R()*.5),gr=g.createLinearGradient(0,0,0,hh);gr.addColorStop(0,'rgba(60,50,30,.35)');gr.addColorStop(1,'rgba(60,50,30,0)');g.fillStyle=gr;g.fillRect(x,h*.1,ww,hh)}
 [[0,0],[w,0],[0,h],[w,h*.4]].forEach(([x,y])=>{const rg=g.createRadialGradient(x,y,0,x,y,h*.55);rg.addColorStop(0,'rgba(25,30,20,.6)');rg.addColorStop(1,'rgba(25,30,20,0)');g.fillStyle=rg;g.fillRect(0,0,w,h)});
 g.fillStyle='#3d3527';g.fillRect(0,0,w,h*.07);g.fillStyle='rgba(255,240,210,.12)';g.fillRect(0,h*.07,w,4);
 if(panels){const pw=w/panels;for(let i=0;i<panels;i++){const x=i*pw+pw*.08,y=h*.2,ww=pw*.84,hh=h*.62;g.strokeStyle='rgba(40,34,24,.45)';g.lineWidth=7;g.strokeRect(x+3,y+3,ww,hh);g.strokeStyle='rgba(225,214,186,.35)';g.lineWidth=5;g.strokeRect(x,y,ww,hh)}}
 g.fillStyle='#2e2a22';g.fillRect(0,h*.95,w,h*.05)})}
const wallM=(w,p)=>lam(0xffffff,{map:plasterTex(w,512,p)});
plane(4.4,3.1,wallM(768,3),0,1.55,-6);                    // back
plane(8,3.1,wallM(1024,5),-2.2,1.55,-2,Math.PI/2);         // left
plane(8,3.1,wallM(1024,5),2.2,1.55,-2,-Math.PI/2);         // right
const floorTex=cvTex(512,512,(g,w,h)=>{g.fillStyle='#6a6153';g.fillRect(0,0,w,h);
 for(let i=0;i<9000;i++){g.fillStyle=`rgba(${R()<.5?'20,16,10':'235,225,205'},${R()*.09})`;g.fillRect(R()*w,R()*h,1+R()*2.5,1+R()*2.5)}
 for(let i=0;i<10;i++){const x=R()*w,y=R()*h,r=40+R()*110,rg=g.createRadialGradient(x,y,0,x,y,r);rg.addColorStop(0,'rgba(30,24,16,.32)');rg.addColorStop(1,'rgba(30,24,16,0)');g.fillStyle=rg;g.fillRect(0,0,w,h)}
 g.strokeStyle='rgba(20,16,12,.55)';g.lineWidth=2;g.beginPath();g.moveTo(0,h-2);g.lineTo(w,h-4);g.moveTo(w*.6,0);g.lineTo(w*.56,h);g.stroke()});
floorTex.wrapS=floorTex.wrapT=T.RepeatWrapping;floorTex.repeat.set(2,4);
const fl=new T.Mesh(new T.PlaneGeometry(4.4,9),lam(0xffffff,{map:floorTex}));fl.rotation.x=-Math.PI/2;fl.position.set(0,0,-1.5);scene.add(fl);
const ce=new T.Mesh(new T.PlaneGeometry(4.4,9),lam(0x4a4438));ce.rotation.x=Math.PI/2;ce.position.set(0,3.1,-1.5);scene.add(ce);
box(.18,.05,1.6,new T.MeshBasicMaterial({color:0xfff4dc}),0,3.07,-1.8);   // fluorescent tube
// exit hole in left wall
plane(1.1,1.2,new T.MeshBasicMaterial({color:0x050505}),-2.19,.6,-.45,Math.PI/2);
box(.06,.08,1.2,lam(0x222222),-2.17,1.22,-.45);

// ---------- poster on left wall
const posterTex=cvTex(384,486,()=>{});
const almond=(g,cx,cy,w,h)=>{g.beginPath();g.moveTo(cx-w/2,cy);g.quadraticCurveTo(cx,cy-h,cx+w/2,cy-2);g.quadraticCurveTo(cx,cy+h*.8,cx-w/2,cy);g.closePath()};
function drawPoster(dx,dy,red){const {g,c}=posterTex.userData,W=c.width,H=c.height;
 g.fillStyle='#c4241f';g.fillRect(0,0,W,H);
 g.fillStyle='#ead9b0';g.beginPath();g.arc(192,200,152,0,7);g.fill();
 g.fillStyle='#141414';[54,70].forEach(x=>g.fillRect(x,60,6,370));g.fillRect(30,120,120,6);g.fillRect(250,330,110,5);
 g.fillStyle='#c4241f';g.beginPath();g.moveTo(40,300);g.lineTo(360,100);g.lineTo(360,128);g.lineTo(40,328);g.closePath();g.fill();
 // the eye
 const cx=192,cy=200,ew=290,eh=150;
 almond(g,cx,cy,ew,eh);g.fillStyle='#141414';g.fill();
 almond(g,cx,cy,ew-34,eh-40);g.fillStyle='#ead9b0';g.fill();
 g.save();almond(g,cx,cy,ew-34,eh-40);g.clip();
 const px=cx+dx*52,py=cy+dy*14;
 g.fillStyle=red?'#d4202a':'#c4241f';g.beginPath();g.arc(px,py,46,0,7);g.fill();
 g.fillStyle='#141414';g.beginPath();g.arc(px,py,26,0,7);g.fill();
 g.fillStyle='#ead9b0';g.beginPath();g.arc(px-10,py-10,7,0,7);g.fill();
 g.restore();
 g.strokeStyle='#141414';g.lineWidth=12;g.lineCap='butt';[-.9,-.45,0,.45,.9].forEach(k=>{g.beginPath();g.moveTo(cx+k*110,cy-eh*.52+Math.abs(k)*22);g.lineTo(cx+k*140,cy-eh*.52-34+Math.abs(k)*30);g.stroke()});
 g.fillStyle='#141414';[[30,370,30,60],[64,340,22,90],[92,380,40,50],[140,352,26,78],[172,392,60,38],[238,330,24,100],[268,360,40,70],[312,318,22,112],[338,372,30,58]].forEach(([x,y,w,h])=>g.fillRect(x,y,w,h));
 g.fillStyle='#ead9b0';[396,408,420].forEach((y,i)=>g.fillRect(24+i*40,y,150-i*30,3));
 g.fillStyle='#141414';g.fillRect(0,430,W,56);
 g.fillStyle='#ead9b0';g.font='900 38px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';g.textAlign='center';g.fillText('老大哥在看着你',W/2,472,W-30);
 g.fillStyle='#141414';g.font='800 11px sans-serif';g.textAlign='left';g.fillText('MINITRUE  ·  NO. 1984',18,24);g.textAlign='right';g.fillText('WAR IS PEACE',W-18,24);
 posterTex.needsUpdate=true}
let pdx=0,pdy=0;drawPoster(0,0,false);
const bbTex=cvTex(320,400,()=>{});
function drawBB(dx,dy,red){const {g,c}=bbTex.userData,W=c.width,H=c.height;
 g.fillStyle='#0b0b0b';g.fillRect(0,0,W,H);
 // faint lit sliver of face (right cheek / brow)
 const rg=g.createRadialGradient(205,170,10,205,180,150);rg.addColorStop(0,'#8d877b');rg.addColorStop(.45,'#3a3732');rg.addColorStop(1,'rgba(11,11,11,0)');
 g.fillStyle=rg;g.beginPath();g.moveTo(150,110);g.lineTo(300,95);g.lineTo(300,330);g.lineTo(230,320);g.quadraticCurveTo(170,250,150,110);g.fill();
 // nose ridge shadow edge
 g.strokeStyle='rgba(0,0,0,.7)';g.lineWidth=10;g.beginPath();g.moveTo(170,170);g.lineTo(160,250);g.lineTo(185,262);g.stroke();
 // brow furrow lines
 g.strokeStyle='rgba(20,18,15,.55)';g.lineWidth=3;[[160,128,280,122],[165,140,270,136]].forEach(([a,b,c2,d])=>{g.beginPath();g.moveTo(a,b);g.quadraticCurveTo((a+c2)/2,b-6,c2,d);g.stroke()});
 // hat brim: hard black wedge across top
 g.fillStyle='#050505';g.beginPath();g.moveTo(0,0);g.lineTo(W,0);g.lineTo(W,70);g.quadraticCurveTo(170,120,0,150);g.closePath();g.fill();
 g.fillStyle='#1a1a1a';g.beginPath();g.moveTo(0,150);g.quadraticCurveTo(170,120,W,70);g.lineTo(W,78);g.quadraticCurveTo(170,128,0,158);g.fill();
 // collar shadow
 g.fillStyle='#050505';g.beginPath();g.moveTo(0,H);g.lineTo(0,260);g.quadraticCurveTo(140,300,190,330);g.lineTo(W,300);g.lineTo(W,H);g.fill();
 // the single eye
 const ex=215,ey=182;
 g.fillStyle='#1c1a17';g.beginPath();g.ellipse(ex,ey,40,22,-.05,0,7);g.fill();
 g.fillStyle='#e9e3d4';g.beginPath();g.moveTo(ex-34,ey+2);g.quadraticCurveTo(ex,ey-24,ex+34,ey-2);g.quadraticCurveTo(ex,ey+20,ex-34,ey+2);g.fill();
 g.save();g.beginPath();g.moveTo(ex-34,ey+2);g.quadraticCurveTo(ex,ey-24,ex+34,ey-2);g.quadraticCurveTo(ex,ey+20,ex-34,ey+2);g.clip();
 const px=ex+dx*14,py=ey+dy*5;g.fillStyle=red?'#c8161d':'#2a1d14';g.beginPath();g.arc(px,py,13,0,7);g.fill();g.fillStyle='#050505';g.beginPath();g.arc(px,py,7,0,7);g.fill();g.fillStyle='#fff';g.beginPath();g.arc(px-4,py-4,2.5,0,7);g.fill();
 g.fillStyle='rgba(0,0,0,.35)';g.fillRect(ex-40,ey-24,80,10);g.restore();
 g.strokeStyle='#0b0b0b';g.lineWidth=4;g.beginPath();g.moveTo(ex-36,ey+1);g.quadraticCurveTo(ex,ey-26,ex+36,ey-3);g.stroke();
 // caption band
 g.fillStyle='#0b0b0b';g.fillRect(0,H-58,W,58);g.fillStyle='#c8161d';g.fillRect(24,H-56,W-48,2);
 g.fillStyle='#e6e1d2';g.font='900 32px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';g.textAlign='center';g.fillText('老大哥在看着你',W/2,H-18,W-30);
 bbTex.needsUpdate=true}
drawBB(0,0,false);
plane(1.15,1.45,lam(0xffffff,{map:bbTex}),-.75,1.72,-5.98);
plane(1.15,1.45,lam(0xffffff,{map:posterTex}),2.18,1.75,-2.9,-Math.PI/2);

// ---------- outlet (bank window) on back wall
const OX=1.25;
box(1.5,1.75,.35,lam(0x26292b),OX,1.62,-5.82);
const winTex=cvTex(300,340,(g,w,h)=>{g.fillStyle='#26292b';g.fillRect(0,0,w,h);g.fillStyle='#3a3e41';g.fillRect(8,8,w-16,58);g.fillStyle='#d4202a';g.fillRect(8,62,w-16,6);
 g.fillStyle='#fff';g.font='500 44px sans-serif';g.fillText('4',22,52);g.fillStyle='#d4202a';g.fillRect(56,18,4,40);
 g.fillStyle='#fff';g.font='900 26px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';g.fillText('审查业务',70,40,w-80);g.font='800 12px sans-serif';g.fillText('CENSOR SERVICE',71,58);
 const gr=g.createLinearGradient(0,120,w,h);gr.addColorStop(0,'#dfe8e3');gr.addColorStop(1,'#c7d3cd');g.fillStyle=gr;g.fillRect(16,124,w-32,170);
 g.strokeStyle='#d4202a';g.lineWidth=6;g.beginPath();g.arc(70,196,24,0,7);g.stroke();g.fillStyle='#d4202a';g.beginPath();g.ellipse(70,196,16,9,0,0,7);g.fill();
 g.fillStyle='#3a3d40';g.font='900 34px sans-serif';g.fillText('MINITRUE',104,208);g.font='800 16px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';g.fillText('真  理  部',150,250,w-160);
 g.fillStyle='#0b0c0d';g.fillRect(12,h-34,w-24,26)});
plane(1.5,1.7,lam(0xffffff,{map:winTex}),OX,1.62,-5.64);
const ledTex=cvTex(512,48,()=>{});
const ledMat=new T.MeshBasicMaterial({map:ledTex});
plane(1.32,.13,ledMat,OX,2.06,-5.63);
const LED0='老大哥在看着你　★　战争即和平　★　自由即奴役　★　无知即力量　★　在岗一分钟　尽责六十秒　★　审查无小事　责任大于天　★　';
let ledX=512;let LED=LED0;
function drawLed(){const {g,c}=ledTex.userData;g.fillStyle='#120606';g.fillRect(0,0,c.width,c.height);g.font='900 34px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';g.fillStyle='#ff3b26';g.shadowColor='#ff2a14';g.shadowBlur=8;const tw=g.measureText(LED).width;g.fillText(LED,ledX,37);g.fillText(LED,ledX+tw,37);g.shadowBlur=0;g.fillStyle='#120606';for(let x=0;x<c.width;x+=4)g.fillRect(x,0,1,c.height);for(let y=0;y<c.height;y+=4)g.fillRect(0,y,c.width,1);ledX-=1.6;if(ledX<-tw)ledX+=tw;ledTex.needsUpdate=true}

// ---------- belt along a curve
const Y=.78,BW=.72;
const curve=new T.CatmullRomCurve3([[OX,-5.55],[OX,-4],[1.15,-2.4],[.85,-1.15],[.15,-.5],[-1,-.38],[-2.2,-.42],[-3.6,-.45]].map(([x,z])=>new T.Vector3(x,Y,z)),false,'catmullrom',.5);
const N=160,L=curve.getLength();
const beltTex=cvTex(64,64,(g,w,h)=>{g.fillStyle='#2a2a2a';g.fillRect(0,0,w,h);g.fillStyle='#333';g.fillRect(0,0,w,10);g.fillStyle='#6b3a1a55';g.fillRect(12,30,14,6);g.fillStyle='#ffffff10';g.fillRect(40,14,2,40)});
beltTex.wrapS=beltTex.wrapT=T.RepeatWrapping;
{
 const top=[],uv=[],side=[],idx=[],sidx=[];
 for(let i=0;i<=N;i++){const t=i/N,p=curve.getPointAt(t),d=curve.getTangentAt(t),n=new T.Vector3(-d.z,0,d.x).normalize().multiplyScalar(BW/2);
  const a=p.clone().add(n),b=p.clone().sub(n),v=t*L/.35;
  top.push(a.x,Y,a.z,b.x,Y,b.z);uv.push(0,v,1,v);
  side.push(a.x,Y,a.z,a.x,0,a.z,b.x,Y,b.z,b.x,0,b.z);
  if(i<N){const k=i*2;idx.push(k,k+2,k+1,k+1,k+2,k+3);const s=i*4;sidx.push(s,s+1,s+4,s+1,s+5,s+4,s+2,s+6,s+3,s+3,s+6,s+7)}}
 const g1=new T.BufferGeometry();g1.setAttribute('position',new T.Float32BufferAttribute(top,3));g1.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g1.setIndex(idx);g1.computeVertexNormals();
 scene.add(new T.Mesh(g1,lam(0xffffff,{map:beltTex,side:T.DoubleSide})));
 const g2=new T.BufferGeometry();g2.setAttribute('position',new T.Float32BufferAttribute(side,3));g2.setIndex(sidx);g2.computeVertexNormals();
 scene.add(new T.Mesh(g2,lam(0x161616,{side:T.DoubleSide})));
 // rails
 const rp=[];for(let i=0;i<=N;i++){const t=i/N,p=curve.getPointAt(t),d=curve.getTangentAt(t),n=new T.Vector3(-d.z,0,d.x).normalize().multiplyScalar(BW/2+.03);rp.push(p.clone().add(n).setY(Y+.04),p.clone().sub(n).setY(Y+.04))}
 [0,1].forEach(o=>{const pts=rp.filter((_,i)=>i%2===o);scene.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),N,.025,4,false),lam(0x555a5d)))});
}

// ---------- desk (foreground)
const deskTex=cvTex(1024,512,(g,w,h)=>{g.fillStyle='#5d4a39';g.fillRect(0,0,w,h);
 const ph=h/5;for(let p=0;p<5;p++){const y0=p*ph,tone=(R()-.5)*30;g.fillStyle=`rgba(${tone>0?'200,185,160':'30,22,14'},${Math.abs(tone)/140})`;g.fillRect(0,y0,w,ph);
  for(let i=0;i<46;i++){const y=y0+R()*ph;g.strokeStyle=`rgba(${R()<.6?'40,28,18':'175,160,135'},${.08+R()*.16})`;g.lineWidth=.6+R()*2;g.beginPath();g.moveTo(0,y);for(let x=0;x<=w;x+=40)g.lineTo(x,y+Math.sin(x*.01+i)*3+(R()-.5)*2);g.stroke()}
  g.fillStyle='rgba(40,20,8,.75)';g.fillRect(0,y0+ph-3,w,3);g.fillStyle='rgba(255,220,170,.15)';g.fillRect(0,y0+ph,w,2)}
 for(let i=0;i<14;i++){const x=R()*w,y=R()*h,r=30+R()*90,rg=g.createRadialGradient(x,y,0,x,y,r);rg.addColorStop(0,'rgba(50,28,10,.35)');rg.addColorStop(1,'rgba(50,28,10,0)');g.fillStyle=rg;g.fillRect(0,0,w,h)}
 for(let i=0;i<10;i++){const x=R()*w,y=R()*h;g.fillStyle=`rgba(${R()<.5?'30,40,90':'20,20,20'},${.3+R()*.3})`;g.beginPath();g.ellipse(x,y,3+R()*9,2+R()*6,R()*3,0,7);g.fill()}
 for(let i=0;i<900;i++){g.fillStyle=`rgba(190,180,160,${R()*.12})`;g.fillRect(R()*w,R()*h,1+R()*3,1+R()*2)}for(let i=0;i<40;i++){g.fillStyle='rgba(200,190,170,.35)';g.fillRect(R()*w,R()*h,2+R()*8,1+R()*3)}});
const desk=box(2.6,.07,1.0,[lam(0x45372b),lam(0x45372b),lam(0xffffff,{map:deskTex}),lam(0x3a2e24),lam(0x4d3e30),lam(0x45372b)],0,.98,.75);
box(2.6,.07,1.0,lam(0xffffff,{map:deskTex}),0,.98,.75);
box(2.6,.9,.06,lam(0x222120),0,.5,1.23);


// ---------- right-wall slogans
function banner(txt,w,h,bg,fg,size){return cvTex(w,h,(g)=>{g.fillStyle=bg;g.fillRect(0,0,w,h);g.fillStyle='#f3d27a';g.fillRect(0,4,w,3);g.fillRect(0,h-7,w,3);g.fillStyle=fg;g.font=`900 ${size}px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText(txt,w/2,h/2+2)})}
const vt=cvTex(90,360,(g,w,h)=>{g.fillStyle='#ece3cc';g.fillRect(0,0,w,h);g.strokeStyle='#b5121a';g.lineWidth=5;g.strokeRect(6,6,w-12,h-12);g.fillStyle='#b5121a';g.font='900 46px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';g.textAlign='center';if(window.KoscherI18n&&KoscherI18n.lang!=='zh'){const ws=KoscherI18n.translate('老大哥爱你').split(' ');g.font='900 17px sans-serif';const y0=h/2-(ws.length-1)*26;ws.forEach((x,i)=>g.fillText(x,w/2,y0+i*52,w-20))}else [...'老大哥爱你'].forEach((c,i)=>g.fillText(c,w/2,62+i*62))});
plane(.32,1.25,lam(0xffffff,{map:vt}),2.18,1.75,-2.05,-Math.PI/2);

// ---------- memory hole: a weathered pipe with a flat intake
const pipeTex=cvTex(256,256,(g,w,h)=>{g.fillStyle='#6f6c66';g.fillRect(0,0,w,h);
 for(let i=0;i<14;i++){g.fillStyle=`rgba(${R()<.5?'196,160,60':'40,36,32'},${.25+R()*.3})`;g.beginPath();g.ellipse(R()*w,R()*h,10+R()*40,6+R()*24,R()*3,0,7);g.fill()}
 for(let i=0;i<30;i++){g.fillStyle=`rgba(225,225,220,${.2+R()*.35})`;g.fillRect(R()*w,R()*h,4+R()*22,2+R()*6)}
 for(let i=0;i<10;i++){const x=R()*w,gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'rgba(90,50,20,.45)');gr.addColorStop(1,'rgba(90,50,20,0)');g.fillStyle=gr;g.fillRect(x,R()*h*.5,3+R()*6,h*.5)}
 for(let i=0;i<3000;i++){g.fillStyle=`rgba(0,0,0,${R()*.08})`;g.fillRect(R()*w,R()*h,2,2)}
 g.fillStyle='rgba(30,28,25,.6)';[60,190].forEach(y=>g.fillRect(0,y,w,6))});
pipeTex.wrapS=pipeTex.wrapT=T.RepeatWrapping;
const PM=lam(0xffffff,{map:pipeTex}),PMD=lam(0x55524c);
const mh=new T.Group();
const PX=.82,PZ=.05;
const pcurve=new T.CatmullRomCurve3([new T.Vector3(PX+.25,3.2,-1.1),new T.Vector3(PX+.25,2.2,-1.1),new T.Vector3(PX+.2,1.6,-.95),new T.Vector3(PX+.05,1.3,-.7),new T.Vector3(PX-.1,1.2,-.5)]);
const ptube=new T.Mesh(new T.TubeGeometry(pcurve,40,.11,14,false),PM);mh.add(ptube);
[.15,.45].forEach(t=>{const p=pcurve.getPointAt(t),d=pcurve.getTangentAt(t);const r=new T.Mesh(new T.CylinderGeometry(.13,.13,.035,14),PMD);r.position.copy(p);r.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d);mh.add(r)});
// flat flared intake (dust-collector hood, flattened)
const tip=pcurve.getPointAt(1),tdir=pcurve.getTangentAt(1);
const hood=new T.Group();
const hoodGeo=new T.CylinderGeometry(.1,.2,.16,4,1,true);hoodGeo.rotateY(Math.PI/4);
const hoodM=new T.Mesh(hoodGeo,new T.MeshLambertMaterial({color:0x8c8a84,side:T.DoubleSide,map:pipeTex}));hoodM.scale.set(1.5,1,.45);hoodM.rotation.x=-Math.PI/2;hood.add(hoodM);
const lip=new T.Mesh(new T.BoxGeometry(.44,.035,.14),PMD);lip.position.set(0,.0,.08);lip.scale.set(1,1,1);
const rim=new T.Group();[[0,.065,.42,.02],[0,-.065,.42,.02]].forEach(([x,y,w,hh])=>{const m=new T.Mesh(new T.BoxGeometry(w,hh,.02),PMD);m.position.set(x,y,.08);rim.add(m)});[[-.2],[.2]].forEach(([x])=>{const m=new T.Mesh(new T.BoxGeometry(.02,.15,.02),PMD);m.position.set(x,0,.08);rim.add(m)});hood.add(rim);
const holeTex=cvTex(256,96,(g,w,h)=>{g.fillStyle='#050505';g.fillRect(0,0,w,h);g.strokeStyle='#3a3a36';g.lineWidth=3;for(let x=10;x<w;x+=14){g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke()}});
const mouth=new T.Mesh(new T.PlaneGeometry(.38,.11),new T.MeshBasicMaterial({map:holeTex}));mouth.position.set(0,0,.075);hood.add(mouth);
const tagTex=cvTex(256,64,(g,w,h)=>{g.fillStyle='#d9cfae';g.fillRect(0,0,w,h);g.fillStyle='#8a1a1a';g.font='900 34px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';g.textAlign='center';g.fillText('记 忆 洞',w/2,45,w-16)});
const tag=new T.Mesh(new T.PlaneGeometry(.22,.055),lam(0xffffff,{map:tagTex}));tag.position.set(0,.11,.06);hood.add(tag);
hood.position.copy(tip).add(new T.Vector3(-.05,-.02,.08));hood.rotation.set(-.25,-.6,0);
mh.add(hood);
const mhGlow=new T.PointLight(0xff5533,0,1.2,2);mhGlow.position.copy(tip).add(new T.Vector3(-.15,.05,.1));mh.add(mhGlow);
const MH_UP=2.1;mh.position.y=MH_UP;scene.add(mh);
const MOUTH=new T.Vector3();

// ---------- clip board with kraft slips (right wall)
const boardTex=cvTex(720,320,(g,w,h)=>{
 g.fillStyle='#5a3a22';g.fillRect(0,0,w,h);for(let i=0;i<60;i++){g.fillStyle=`rgba(${R()<.5?'30,16,8':'140,90,50'},${.08+R()*.1})`;g.fillRect(0,R()*h,w,1+R()*2)}
 g.fillStyle='#2e1c10';g.fillRect(w*.5,0,4,h);g.fillStyle='#3b2516';g.fillRect(0,0,w,18);g.fillStyle='#d9d2c0';g.fillRect(0,4,w,3);
 const clipC=['#7a4a45','#4d6655','#556178'];
 for(let row=0;row<2;row++)for(let i=0;i<7;i++){if(R()<.12)continue;const x=18+i*100+(R()-.5)*10,y=26+row*148,pw=78+R()*10,ph=110+R()*14;
  if(R()<.5){g.fillStyle='#ece9e0';g.save();g.translate(x+6,y+10);g.rotate((R()-.5)*.1);g.fillRect(0,0,pw,ph*.9);g.fillStyle='rgba(200,90,110,.35)';for(let k=0;k<6;k++)g.fillRect(6,12+k*12,pw-12,2);g.restore()}
  g.save();g.translate(x,y);g.rotate((R()-.5)*.06);g.fillStyle='#c9b184';g.fillRect(0,0,pw,ph);g.fillStyle='rgba(0,0,0,.08)';g.fillRect(0,ph-6,pw,6);
  g.strokeStyle='rgba(40,34,28,.75)';g.lineWidth=1.4;for(let k=0;k<6;k++){let lx=8,ly=30+k*14;g.beginPath();g.moveTo(lx,ly);while(lx<pw-10-R()*20){lx+=3+R()*6;g.lineTo(lx,ly+(R()-.5)*4)}g.stroke()}
  g.restore();
  const cc=clipC[(R()*3)|0];g.fillStyle=cc;g.fillRect(x+pw/2-20,y-12,40,22);g.fillRect(x+pw/2-9,y-20,18,10);g.fillStyle='rgba(255,255,255,.25)';g.fillRect(x+pw/2-18,y-10,36,3);g.fillStyle='#222';g.beginPath();g.arc(x+pw/2,y-14,3,0,7);g.fill()}});
plane(2.2,.98,lam(0xffffff,{map:boardTex}),2.17,1.3,-4.75,-Math.PI/2);

// ---------- filing cabinets on the left wall
const cabTex=cvTex(128,256,(g,w,h)=>{g.fillStyle='#55605a';g.fillRect(0,0,w,h);for(let i=0;i<4;i++){const y=i*h/4;g.fillStyle='#3e4743';g.fillRect(4,y+4,w-8,2);g.fillStyle='#6b766f';g.fillRect(8,y+8,w-16,h/4-12);g.fillStyle='#c9c2a8';g.fillRect(w/2-16,y+22,32,14);g.fillStyle='#222';g.fillRect(w/2-14,y+42,28,6)}});
const cabM=lam(0x4d5752),cabF=lam(0xffffff,{map:cabTex});
[-5.45,-4.8,-4.15,-3.3].forEach((z,i)=>{const h=i===3?1.0:1.35;const m=new T.Mesh(new T.BoxGeometry(.5,h,.6),[cabF,cabM,cabM,cabM,cabM,cabM]);m.position.set(-1.93,h/2,z);scene.add(m);
 if(i!==1)for(let k=0;k<3;k++){const f=box(.32,.05,.24,lam([0xd8c9a0,0xc04a3a,0x5a7a9a][k]),-1.93,h+.025+k*.05,z+(k-1)*.02);f.rotation.y=(Math.random()-.5)*.4}});
box(.35,.5,.25,lam(0xd8c9a0),-1.95,1.6,-4.8).rotation.y=.1;

// ---------- desk clutter (life traces)
const deskY=1.015;
// thermos
{const g=new T.Group(),rd=lam(0xb81d1d);g.add(new T.Mesh(new T.CylinderGeometry(.07,.072,.26,14),rd).translateY(.13));g.add(new T.Mesh(new T.CylinderGeometry(.03,.07,.08,14),rd).translateY(.3));g.add(new T.Mesh(new T.CylinderGeometry(.03,.03,.03,10),lam(0xb8b0a0)).translateY(.355));g.add(new T.Mesh(new T.CylinderGeometry(.022,.026,.03,10),lam(0x6b4a2a)).translateY(.38));const hd=new T.Mesh(new T.BoxGeometry(.02,.14,.04),lam(0xe9d9a8));hd.position.set(.08,.17,0);g.add(hd);g.position.set(.95,deskY,.4);scene.add(g)}
// porcelain mug: one eye + MINITRUE
{const mt=cvTex(512,128,(g,w,h)=>{g.fillStyle='#f1eee6';g.fillRect(0,0,w,h);g.fillStyle='#3b2a22';g.fillRect(0,0,w,9);g.fillStyle='#b8b2a4';g.fillRect(0,h-5,w,5);
  const cx=w/2,cy=58;g.strokeStyle='#c8161d';g.lineWidth=5;g.beginPath();g.arc(cx,cy,30,0,7);g.stroke();
  g.fillStyle='#141414';g.beginPath();g.moveTo(cx-24,cy);g.quadraticCurveTo(cx,cy-22,cx+24,cy);g.quadraticCurveTo(cx,cy+22,cx-24,cy);g.fill();
  g.fillStyle='#f1eee6';g.beginPath();g.moveTo(cx-17,cy);g.quadraticCurveTo(cx,cy-14,cx+17,cy);g.quadraticCurveTo(cx,cy+14,cx-17,cy);g.fill();
  g.fillStyle='#c8161d';g.beginPath();g.arc(cx,cy,7,0,7);g.fill();g.fillStyle='#141414';g.beginPath();g.arc(cx,cy,3.5,0,7);g.fill();
  g.fillStyle='#141414';g.font='900 17px sans-serif';g.textAlign='center';g.fillText('MINITRUE',cx,112);
  g.strokeStyle='#c8161d';g.lineWidth=3;g.beginPath();g.moveTo(cx+40,30);g.lineTo(cx+70,8);g.moveTo(cx-40,86);g.lineTo(cx-72,104);g.stroke()});
 const g=new T.Group();const body=new T.Mesh(new T.CylinderGeometry(.055,.055,.11,20,1,true),lam(0xffffff,{map:mt,side:T.DoubleSide}));body.position.y=.055;body.rotation.y=Math.PI;
 const bottom=new T.Mesh(new T.CircleGeometry(.055,20),lam(0xe9e5da));bottom.rotation.x=-Math.PI/2;bottom.position.y=.002;
 const tea=new T.Mesh(new T.CircleGeometry(.052,18),lam(0x5a3a14));tea.rotation.x=-Math.PI/2;tea.position.y=.092;
 const handle=new T.Mesh(new T.TorusGeometry(.03,.008,6,12,Math.PI),lam(0xf1eee6));handle.rotation.z=-Math.PI/2;handle.position.set(.062,.055,0);
 g.add(body,bottom,tea,handle);g.position.set(.82,deskY,.72);g.rotation.y=-.25;g.scale.setScalar(1.15);scene.add(g)}
const HW={hw2:'assets/notes/hw2.png',hw1:'assets/notes/hw1.png'};
// torn paper notes with washi tape
function tornNote(kind,txt,seed,img){return cvTex(256,256,(g,w,h)=>{
 const pts=[],m=28,J=(a)=>(R()-.5)*a;
 for(let x=m;x<=w-m;x+=8)pts.push([x,m+J(kind==='kraft'?10:7)]);
 for(let y=m;y<=h-m;y+=10)pts.push([w-m+J(4),y]);
 for(let x=w-m;x>=m;x-=7)pts.push([x,h-m+J(12)]);
 for(let y=h-m;y>=m;y-=10)pts.push([m+J(kind==='grid'?2:5),y]);
 g.save();g.beginPath();pts.forEach(([x,y],k)=>k?g.lineTo(x,y):g.moveTo(x,y));g.closePath();
 g.shadowColor='rgba(0,0,0,.35)';g.shadowBlur=6;g.shadowOffsetY=3;
 g.fillStyle={grid:'#e9e7de',lined:'#ede3c9',kraft:'#c4a072',aged:'#e3cfa4'}[kind];g.fill();g.shadowColor='transparent';g.clip();
 for(let k=0;k<500;k++){g.fillStyle=`rgba(110,80,40,${R()*.1})`;g.fillRect(R()*w,R()*h,2+R()*3,2+R()*3)}
 if(kind==='grid'){g.strokeStyle='rgba(90,120,170,.35)';g.lineWidth=1;for(let p=m;p<w;p+=14){g.beginPath();g.moveTo(p,0);g.lineTo(p,h);g.moveTo(0,p);g.lineTo(w,p);g.stroke()}}
 if(kind==='lined'){g.strokeStyle='rgba(120,140,170,.45)';g.lineWidth=1;for(let p=m+30;p<h;p+=20){g.beginPath();g.moveTo(0,p);g.lineTo(w,p);g.stroke()}}
 if(kind==='aged'){const rg=g.createRadialGradient(w/2,h/2,40,w/2,h/2,150);rg.addColorStop(0,'rgba(0,0,0,0)');rg.addColorStop(1,'rgba(150,100,40,.35)');g.fillStyle=rg;g.fillRect(0,0,w,h);g.strokeStyle='rgba(120,90,50,.25)';for(let k=0;k<6;k++){g.beginPath();g.moveTo(R()*w,R()*h);g.lineTo(R()*w,R()*h);g.stroke()}}
 g.restore();
 if(kind==='grid'){g.fillStyle='#1e1d1a';for(let y=m+14;y<h-m;y+=24){g.beginPath();g.arc(m+12,y,4.5,0,7);g.fill()}}
 g.fillStyle='rgba(35,32,40,.88)';g.font='700 27px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';if(img){const sc=Math.min((w-2*m-14)/img.width,(h-2*m-30)/img.height);g.drawImage(img,m+8,m+26,img.width*sc,img.height*sc)}else txt.forEach((t,k)=>g.fillText(t,m+(kind==='grid'?30:18),m+62+k*36));
 g.save();g.translate(w*(.45+R()*.25),m+4);g.rotate(J(.6));const tw=96,th=30;
 g.fillStyle=seed%2?'rgba(200,170,120,.8)':'rgba(222,212,170,.75)';g.beginPath();g.moveTo(-tw/2,-th/2);for(let y=-th/2;y<=th/2;y+=5)g.lineTo(-tw/2+J(5),y);for(let y=th/2;y>=-th/2;y-=5)g.lineTo(tw/2+J(5),y);g.closePath();g.fill();
 if(seed%2){g.strokeStyle='rgba(150,60,50,.35)';g.lineWidth=1;for(let x=-tw/2;x<tw/2;x+=8){g.beginPath();g.moveTo(x,-th/2);g.lineTo(x,th/2);g.stroke()}}
 g.restore()})}
[['grid',[],-.2,.36,.22,'hw2'],['kraft',[],.17,.7,-.18,'hw1']].forEach(([k,t,x,z,r,hw],i)=>{
 const m=new T.Mesh(new T.PlaneGeometry(.25,.25),new T.MeshLambertMaterial({map:tornNote(k,t,i),transparent:true,alphaTest:.05}));m.rotation.x=-Math.PI/2;m.rotation.z=r;m.position.set(x,deskY+.016+i*.004,z);scene.add(m);
 if(hw&&HW[hw]){const im=new Image();im.onload=()=>{m.material.map=tornNote(k,t,i,im);m.material.needsUpdate=true};im.src=HW[hw]}});

// clipboard with stacked yellowed forms
const formTex=(seal)=>cvTex(200,260,(g,w,h)=>{g.fillStyle='#e9e1c9';g.fillRect(0,0,w,h);for(let i=0;i<300;i++){g.fillStyle=`rgba(120,95,50,${R()*.12})`;g.fillRect(R()*w,R()*h,2+R()*4,2+R()*4)}
 g.strokeStyle='rgba(40,40,40,.6)';g.lineWidth=1;g.strokeRect(14,40,w-28,h-90);for(let y=58;y<h-50;y+=10){g.beginPath();g.moveTo(14,y);g.lineTo(w-14,y);g.stroke()}[70,120].forEach(x=>{g.beginPath();g.moveTo(x,40);g.lineTo(x,h-50);g.stroke()});
 g.fillStyle='rgba(30,30,30,.7)';for(let y=52;y<h-52;y+=10){g.fillRect(20,y,30,3);g.fillRect(78,y,26,3);g.fillRect(128,y,40,3)}
 g.fillStyle='rgba(30,30,30,.8)';g.fillRect(40,16,120,8);
 g.strokeStyle='rgba(40,70,160,.75)';g.lineWidth=1.6;for(let k=0;k<5;k++){let x=20,y=h-40+k*0;g.beginPath();g.moveTo(20,64+k*18);for(let j=0;j<10;j++)g.lineTo(20+j*6,64+k*18+(R()-.5)*6);g.stroke()}
 if(seal){g.strokeStyle='rgba(200,30,40,.7)';g.lineWidth=3;g.beginPath();g.arc(w-46,h-36,22,0,7);g.stroke();g.fillStyle='rgba(200,30,40,.7)';g.font='900 16px sans-serif';g.textAlign='center';g.fillText('★',w-46,h-30)}});
{const cb=new T.Group();
 const board=new T.Mesh(new T.BoxGeometry(.36,.008,.46),lam(0x6b4a2a));board.position.y=.004;cb.add(board);
 [0,1,2].forEach(k=>{const p=new T.Mesh(new T.PlaneGeometry(.31,.4),lam(0xffffff,{map:formTex(k===2)}));p.rotation.x=-Math.PI/2;p.rotation.z=(R()-.5)*.12;p.position.set((R()-.5)*.03,.012+k*.007,.02+(R()-.5)*.02);cb.add(p)});
 const clip=new T.Mesh(new T.BoxGeometry(.17,.02,.06),lam(0x8f948f));clip.position.set(0,.04,-.19);cb.add(clip);const hinge=new T.Mesh(new T.CylinderGeometry(.012,.012,.17,8),lam(0x7a7f7a));hinge.rotation.z=Math.PI/2;hinge.position.set(0,.04,-.22);cb.add(hinge);
 const ring=new T.Mesh(new T.TorusGeometry(.022,.006,6,12),lam(0x8f948f));ring.rotation.x=-Math.PI/2;ring.position.set(0,.05,-.245);cb.add(ring);
 cb.position.set(-.42,deskY,1.0);cb.rotation.y=.3;scene.add(cb)}
// glue bottle
{const g=new T.Group();g.add(new T.Mesh(new T.CylinderGeometry(.03,.034,.12,10),new T.MeshLambertMaterial({color:0xf2f2ee,transparent:true,opacity:.9})).translateY(.06));g.add(new T.Mesh(new T.CylinderGeometry(.016,.022,.05,10),lam(0x1f4fc8)).translateY(.145));g.position.set(.66,deskY,.98);scene.add(g)}
// notebook stack with a green cover
{[0x3f6b5a,0xe8e2d2,0x5c7f6a,0xe4ddc8].forEach((c,i)=>{const b=box(.3,.018,.22,lam(c),-.66,deskY+.009+i*.018,.3);b.rotation.y=-.25+(R()-.5)*.15})}
// pen
{const p=new T.Mesh(new T.CylinderGeometry(.006,.006,.16,6),lam(0x1a1a1a));p.rotation.z=Math.PI/2;p.rotation.y=.6;p.position.set(.36,deskY+.006,1.02);scene.add(p)}
// pen holder
{const g=new T.Group();g.add(new T.Mesh(new T.CylinderGeometry(.04,.04,.1,10),lam(0x2a2a2a)).translateY(.05));[0x1d4ed8,0xc8161d,0x111111].forEach((c,i)=>{const p=new T.Mesh(new T.CylinderGeometry(.006,.006,.16,5),lam(c));p.position.set((i-1)*.018,.12,(i%2)*.01);p.rotation.z=(i-1)*.15;g.add(p)});g.position.set(.82,deskY,.48);scene.add(g)}
// nameplate
{const t=cvTex(256,64,(g,w,h)=>{g.fillStyle='#2a2a2a';g.fillRect(0,0,w,h);g.fillStyle='#e9c46a';g.font='900 30px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';g.textAlign='center';g.fillText('审查员 · 第4号',w/2,42,w-16)});
 const m=new T.Mesh(new T.BoxGeometry(.34,.07,.02),[lam(0x222222),lam(0x222222),lam(0x222222),lam(0x222222),lam(0xffffff,{map:t}),lam(0x222222)]);m.position.set(.02,deskY+.035,.86);m.rotation.set(-.35,-.22,0,'YXZ');scene.add(m)}

// ---------- stamp + button
const RED=lam(0xd4202a),DRED=lam(0x8f1218);
const stamp=new T.Group();
{const woodTex=cvTex(128,128,(g,w,h)=>{g.fillStyle='#8a2a12';g.fillRect(0,0,w,h);for(let i=0;i<40;i++){g.strokeStyle=`rgba(${R()<.6?'50,10,4':'200,90,50'},${.15+R()*.25})`;g.lineWidth=1+R()*2;g.beginPath();const y=R()*h;g.moveTo(0,y);for(let x=0;x<=w;x+=16)g.lineTo(x,y+Math.sin(x*.08+i)*4);g.stroke()}const rg=g.createLinearGradient(0,0,w,0);rg.addColorStop(0,'rgba(255,170,120,.0)');rg.addColorStop(.35,'rgba(255,170,120,.25)');rg.addColorStop(.5,'rgba(255,170,120,0)');g.fillStyle=rg;g.fillRect(0,0,w,h)});
 const W=lam(0xffffff,{map:woodTex}),WD=lam(0x6a1e0c);
 const labTex=cvTex(256,64,(g,w,h)=>{g.fillStyle='#8a8f8c';g.fillRect(0,0,w,h);g.fillStyle='#b08a5a';g.fillRect(0,h-12,w,6);g.fillStyle='#efe9dc';g.fillRect(4,8,w-8,h-26);g.fillStyle='#141414';g.font='900 30px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText('违  禁',w/2,27,w-16)});
 const block=new T.Mesh(new T.BoxGeometry(.2,.065,.1),[W,W,W,W,lam(0xffffff,{map:labTex}),W]);block.position.y=.045;
 const rub=new T.Mesh(new T.BoxGeometry(.2,.012,.1),lam(0x222222));rub.position.y=.006;
 const neck=new T.Mesh(new T.CylinderGeometry(.028,.034,.11,12),W);neck.position.y=.13;
 const collar=new T.Mesh(new T.CylinderGeometry(.03,.028,.03,12),WD);collar.position.y=.18;
 const knob=new T.Mesh(new T.CylinderGeometry(.05,.042,.09,12),W);knob.position.y=.235;
 const top=new T.Mesh(new T.SphereGeometry(.05,12,6,0,Math.PI*2,0,Math.PI/2),W);top.scale.y=.4;top.position.y=.28;
 stamp.add(rub,block,neck,collar,knob,top);stamp.rotation.y=-.35}
const STAMP0=new T.Vector3(.36,1.015,.6);stamp.position.copy(STAMP0);stamp.scale.setScalar(1);scene.add(stamp);
const button=new T.Group();
const well=new T.Mesh(new T.BoxGeometry(.14,.004,.14),lam(0x0c0c0c));well.position.set(-.03,.002,.02);button.add(well);
const keyTex=cvTex(128,128,(g,w,h)=>{g.fillStyle='#1c1c1a';g.fillRect(0,0,w,h);g.fillStyle='#2a2a27';g.fillRect(6,6,w-12,h-12);g.fillStyle='#eae4d4';g.font='900 34px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';g.textAlign='center';g.textBaseline='middle';if(window.KoscherI18n&&KoscherI18n.lang!=='zh'){g.font='900 24px sans-serif';g.fillText('放行',w/2,h/2,w-20)}else{g.fillText('放',w/2,h/2-18);g.fillText('行',w/2,h/2+20)}});
const KM=lam(0x1c1c1a);
const pkey=new T.Mesh(new T.BoxGeometry(.12,.04,.12),[KM,KM,lam(0xffffff,{map:keyTex}),KM,KM,KM]);pkey.position.set(-.03,.02,.02);button.add(pkey);
const bez=new T.Mesh(new T.CylinderGeometry(.026,.026,.016,16),lam(0x111111));bez.position.set(.1,.006,-.03);button.add(bez);
const lampM=new T.MeshBasicMaterial({color:0x9a7a4a});const lamp=new T.Mesh(new T.SphereGeometry(.015,12,8,0,Math.PI*2,0,Math.PI/2),lampM);lamp.position.set(.1,.014,-.03);button.add(lamp);
const lampGlow=new T.PointLight(0x33ff66,0,1,2);lampGlow.position.set(.1,.08,-.03);button.add(lampGlow);

button.position.set(-.02,1.015,.55);button.rotation.y=.1;button.scale.setScalar(1.05);scene.add(button);
const ink=new T.Mesh(new T.RingGeometry(.07,.1,16),new T.MeshBasicMaterial({color:0x9e141b,transparent:true,opacity:.35}));ink.rotation.x=-Math.PI/2;ink.position.set(.55,1.016,.42);scene.add(ink);

// ---------- cream outline + hand-drawn "boil" on interactive props
const hulls=[];
function outlineGroup(grp,thick){grp.updateMatrixWorld(true);const ms=[];grp.traverse(o=>{if(o.isMesh&&!o.userData.hull)ms.push(o)});
 ms.forEach(m=>{const h=new T.Mesh(m.geometry,new T.MeshBasicMaterial({color:0xf3ead2,side:T.BackSide}));h.userData.hull=true;m.geometry.computeBoundingBox();const bb=m.geometry.boundingBox,sz=new T.Vector3();bb.getSize(sz);
  const base=new T.Vector3(1+thick/Math.max(sz.x,.01),1+thick/Math.max(sz.y,.01),1+thick/Math.max(sz.z,.01));
  h.scale.copy(base);const c=new T.Vector3();bb.getCenter(c);h.userData={hull:true,base,c};m.add(h);hulls.push(h)})}
let boilT=0;
function boil(dt){boilT+=dt;if(boilT<.11)return;boilT=0;hulls.forEach(h=>{const b=h.userData.base,j=()=>1+(Math.random()-.5)*.05;h.scale.set(1+(b.x-1)*j(),1+(b.y-1)*j(),1+(b.z-1)*j());const c=h.userData.c;h.position.set(c.x*(1-h.scale.x)+(Math.random()-.5)*.003,c.y*(1-h.scale.y)+(Math.random()-.5)*.003,c.z*(1-h.scale.z)+(Math.random()-.5)*.003)})}

outlineGroup(stamp,.018);outlineGroup(button,.018);
stamp.traverse(o=>o.layers.set(1));button.traverse(o=>o.layers.set(1));
// dim veil drawn between the room and the two props
const dimTex=cvTex(4,256,(g,w,h)=>{const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'rgba(0,0,0,.9)');gr.addColorStop(.6,'rgba(0,0,0,.82)');gr.addColorStop(1,'rgba(0,0,0,.6)');g.fillStyle=gr;g.fillRect(0,0,w,h)});dimTex.magFilter=T.LinearFilter;
const dimScene=new T.Scene(),dimCam=new T.OrthographicCamera(-1,1,1,-1,0,1);
const dimMat=new T.MeshBasicMaterial({map:dimTex,transparent:true,opacity:0,depthTest:false});dimScene.add(new T.Mesh(new T.PlaneGeometry(2,2),dimMat));
let dimA=0,dimT=0;
// ---------- beacon hanging from ceiling
const beacon=new T.Group();
const domeM=new T.MeshLambertMaterial({color:0xc81e27,emissive:0x3a0408,transparent:true,opacity:.92});
beacon.add(new T.Mesh(new T.CylinderGeometry(.13,.13,.08,14),lam(0xdddddd)).translateY(-.04));
const dome=new T.Mesh(new T.SphereGeometry(.12,14,10,0,Math.PI*2,0,Math.PI/2),domeM);dome.rotation.x=Math.PI;dome.position.y=-.08;dome.scale.y=1.4;beacon.add(dome);
beacon.add(new T.Mesh(new T.CylinderGeometry(.015,.015,.2),lam(0x333333)).translateY(.1));
beacon.position.set(-.1,2.88,-3.2);beacon.scale.setScalar(2.1);scene.add(beacon);
const spin=new T.Group();beacon.add(spin);spin.position.y=-.16;
const sp1=new T.SpotLight(0xff1a1a,0,9,.5,.4,1),sp2=sp1.clone();
[sp1,sp2].forEach((s,i)=>{const tg=new T.Object3D();tg.position.set(i?-3:3,-1.2,0);spin.add(s,tg);s.target=tg});
const glow=new T.PointLight(0xff2020,0,6,2);beacon.add(glow);glow.position.y=-.2;
