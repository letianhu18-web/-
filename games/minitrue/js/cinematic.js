function ending(){
  const n=deck.length,E=ENDINGS;let id;
  if(loy<=0&&stamps===0)id='fish';else if(loy<=0&&kills>leaks)id='101k';else if(loy<=0)id='101l';
  else if(ok===n)id='gold';else if(ok>=n-2)id='ok';else if(ok>=n-4)id='meh';else id='bad';
  const e=Object.assign({key:id,id:id.startsWith('101')?'101':id},E[id]);
  if(!e.tag)e.tag=kills>=2?TAGS.kills:leaks>=2?TAGS.leaks:kills+leaks===1?TAGS.close:'';
  e.inner=(INNER[id]||[]).slice();
  if(leaks>0&&(id==='meh'||id==='bad'||id==='ok')&&INNER.leak)e.inner=e.inner.concat(INNER.leak,INNER.leak);
  return e;
 }
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 // 跳过动画：按下后 CINE_SKIP=true，动画里的声音全部静音，画面立刻收起
 let CINE_SKIP=false;const CINE_CV=[];
 const ctone=(...a)=>{if(!CINE_SKIP)tone(...a)};
 function noiseBurst(dur,vol,f){if(!ac||CINE_SKIP)return;const len=ac.sampleRate*dur,buf=ac.createBuffer(1,len,ac.sampleRate),d=buf.getChannelData(0);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(Math.sin(i/len*Math.PI),2);const src=ac.createBufferSource();src.buffer=buf;const bp=ac.createBiquadFilter();bp.type='bandpass';bp.frequency.value=f||3000;bp.Q.value=2;const g=ac.createGain();g.gain.value=vol;src.connect(bp).connect(g).connect(ac.destination);src.start()}
 const EYE='<svg viewBox="0 0 200 100"><path d="M10 50Q100-10 190 50Q100 110 10 50Z" fill="#111" stroke="#c8161d" stroke-width="5"/><circle cx="100" cy="50" r="26" fill="#c8161d"/><circle cx="100" cy="50" r="12" fill="#000"/></svg>';
 
 function drip(col){
  const cv=document.createElement('canvas');cv.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:13;pointer-events:none';app.appendChild(cv);CINE_CV.push(cv);
  const W=app.clientWidth,H=app.clientHeight,dpr=Math.min(2,devicePixelRatio||1);cv.width=W*dpr;cv.height=H*dpr;const g=cv.getContext('2d');g.scale(dpr,dpr);
  const cols=[];let x=-4;while(x<W){const w=18+Math.random()*36;cols.push({x,w,d:Math.random()*.28,sp:.75+Math.random()*.9,dropped:false});x+=w-3}
  const drops=[];const T0=performance.now(),D=1500;
  ctone(90,1.4,'sine',.22,40);noiseBurst(1.4,.12,380);
  let prev=T0;return new Promise(res=>{function fr(now){const t=(now-T0)/D,dt=Math.min(.05,Math.max(0,(now-prev)/1000));prev=now;g.clearRect(0,0,W,H);g.fillStyle=col;
   const band=H*.1*Math.min(1,t*3);g.fillRect(0,0,W,band+2);
   cols.forEach(c=>{const tt=Math.max(0,t-c.d),r=c.w/2,len=band+H*1.35*Math.pow(tt,1.6)*c.sp+r;
    g.fillStyle=col;g.beginPath();g.moveTo(c.x,0);g.lineTo(c.x,len-r);g.arc(c.x+r,len-r,r,Math.PI,0,true);g.lineTo(c.x+c.w,0);g.closePath();g.fill();
    g.fillStyle='rgba(255,255,255,.16)';g.fillRect(c.x+c.w*.22,band*.6,c.w*.1,Math.max(0,len-r*1.6-band*.6));
    if(!c.dropped&&tt>.25&&Math.random()<.04*dt*60){c.dropped=true;drops.push({x:c.x+r,y:len+6,r:r*.45,v:H*.6})}});
   drops.forEach(d=>{d.v+=H*3*dt;d.y+=d.v*dt;g.fillStyle=col;g.beginPath();g.arc(d.x,d.y,d.r,0,7);g.fill()});
   if(t>=1.3){g.fillStyle=col;g.fillRect(0,0,W,H);res(cv);return}
   requestAnimationFrame(fr)}requestAnimationFrame(fr)})}
 function breathe(n){if(!ac||CINE_SKIP)return;for(let k=0;k<n;k++){const t=ac.currentTime+k*1.1,len=ac.sampleRate,buf=ac.createBuffer(1,len,ac.sampleRate),d=buf.getChannelData(0);for(let i=0;i<len;i++)d[i]=Math.random()*2-1;const src=ac.createBufferSource();src.buffer=buf;const lp=ac.createBiquadFilter();lp.type='lowpass';lp.frequency.value=650;const g=ac.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.22,t+.45);g.gain.linearRampToValueAtTime(0,t+.95);src.connect(lp).connect(g).connect(ac.destination);src.start(t);src.stop(t+1)}}
 async function flood(col,c){const dv=await drip(col);c.style.transition='none';c.style.opacity=1;await sleep(30);
  dv.animate([{opacity:1},{opacity:0}],{duration:700,fill:'forwards'}).finished.then(()=>dv.remove());await sleep(600);c.style.transition='opacity .8s'}
 
 // 结局动画入口：有长动画的结局（101、鱼、金色）右上角显示「跳过」
 async function cinematic(e){
  const c=$('cine');
  if(!(e.id==='101'||e.id==='fish'||e.id==='gold'))return cinePlay(e);
  CINE_SKIP=false;CINE_CV.length=0;
  const btn=document.createElement('button');btn.type='button';btn.textContent='跳过 ▸';
  btn.style.cssText='position:absolute;top:12px;right:12px;z-index:14;min-height:36px;padding:0 14px;border:1px solid #ffffff55;border-radius:18px;background:#000a;color:#ecebe6;font:700 13px "Noto Sans SC",sans-serif;cursor:pointer';
  app.appendChild(btn);
  let skip;const skipP=new Promise(r=>skip=r);
  btn.onclick=()=>{CINE_SKIP=true;skip()};
  await Promise.race([cinePlay(e),skipP]);
  btn.remove();
  if(CINE_SKIP){CINE_CV.forEach(v=>v.remove());CINE_CV.length=0;$('cineIn').innerHTML='';c.hidden=true;c.style.opacity=0;c.style.background=''}
 }
 
 async function cinePlay(e){
  const c=$('cine'),ci=$('cineIn');ci.innerHTML='';c.style.opacity=0;c.hidden=false;c.style.transition='opacity .8s';
  if(e.id==='101'||e.id==='fish'){
   alarm();await sleep(250);await flood('#a8121a',c);
   const eye=document.createElement('div');eye.className='bbeye';eye.innerHTML=EYE;ci.appendChild(eye);await sleep(50);eye.style.opacity=1;ctone(55,1.6,'sine',.25);await sleep(1300);eye.style.opacity=0;await sleep(600);
   if(e.id==='fish'){
    const FISH='<svg viewBox="0 0 300 120" width="100%"><path d="M28 60L0 24L10 60L0 96Z" fill="#141414"/><path d="M138 27L168 12L182 28Z" fill="#141414"/><path d="M22 60C62 22,200 18,284 55C290 60,290 66,282 70C200 100,62 98,22 60Z" fill="#141414"/><path d="M32 63C90 70,200 76,282 66C200 97,64 95,32 63Z" fill="#efece4"/><path d="M226 30C256 32,280 45,286 56C289 64,281 72,270 76C250 82,232 80,226 76C222 60,222 44,226 30Z" fill="#efece4"/><path d="M234 36Q222 58,236 78" stroke="#141414" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M204 82L228 77" stroke="#141414" stroke-width="7" stroke-linecap="round"/><path d="M274 64L288 61" stroke="#141414" stroke-width="3" stroke-linecap="round"/><circle cx="252" cy="49" r="12" fill="#f4f1e8" stroke="#111" stroke-width="3"/><circle cx="252" cy="49" r="8" fill="none" stroke="#8a8a8a" stroke-width="2"/><circle id="fpu" cx="255" cy="48" r="4" fill="#111"/></svg>';
    const f=document.createElement('div');f.className='fish';f.style.cssText='position:absolute;top:44%;left:-260px;width:240px;transform-origin:84% 41%';f.innerHTML=FISH;ci.appendChild(f);
    const W=ci.clientWidth,cx=W/2-120;
    ctone(300,.12,'sine',.08);
    await f.animate([{left:'-260px',translate:'0 0'},{left:(cx*.5)+'px',translate:'0 -10px',offset:.5},{left:cx+'px',translate:'0 0'}],{duration:1600,easing:'ease-out',fill:'forwards'}).finished;
    await sleep(500);
    const pu=f.querySelector('#fpu');pu.setAttribute('cx',252);pu.setAttribute('cy',49);ctone(48,2,'sine',.3);
    await f.animate([{scale:'1'},{scale:'4.2'}],{duration:1700,easing:'cubic-bezier(.6,0,.4,1)',fill:'forwards'}).finished;
    await sleep(700);
    const ln=document.createElement('div');ln.style.cssText=`position:absolute;left:${cx+240*.98}px;top:-10px;width:2px;height:0;background:#d9d6cc`;ci.appendChild(ln);
    f.animate([{scale:'4.2'},{scale:'1'}],{duration:250,fill:'forwards'});await sleep(260);
    const fr=f.getBoundingClientRect(),cr=ci.getBoundingClientRect(),my=fr.top-cr.top+fr.height*.53;
    ctone(1400,.08,'triangle',.08);await ln.animate([{height:'0px'},{height:my+'px'}],{duration:500,easing:'ease-in',fill:'forwards'}).finished;
    ctone(220,.05,'square',.15);await sleep(350);noiseBurst(.35,.3,1200);
    ln.animate([{height:my+'px'},{height:'0px'}],{duration:450,easing:'ease-in',fill:'forwards'});
    await f.animate([{translate:'0 0',rotate:'0deg'},{translate:`0 ${-my-420}px`,rotate:'-35deg'}],{duration:450,easing:'ease-in',fill:'forwards'}).finished;
    await sleep(300)}
   else{
    const DOOR='<svg viewBox="0 0 180 320" width="100%" height="100%" preserveAspectRatio="none"><rect width="180" height="320" fill="#c3161c"/>'+
     '<rect x="0" y="0" width="14" height="320" fill="#b3121a"/><rect x="166" y="0" width="14" height="320" fill="#b3121a"/>'+
     '<rect x="20" y="24" width="140" height="124" fill="none" stroke="#7e0b10" stroke-width="4"/><rect x="22" y="26" width="136" height="120" fill="none" stroke="#e2403f" stroke-width="2"/><rect x="34" y="38" width="112" height="96" fill="#bd1820" stroke="#8a0c12" stroke-width="3"/>'+
     '<rect x="20" y="168" width="140" height="132" fill="none" stroke="#7e0b10" stroke-width="4"/><rect x="22" y="170" width="136" height="128" fill="none" stroke="#e2403f" stroke-width="2"/><rect x="34" y="182" width="112" height="104" fill="#bd1820" stroke="#8a0c12" stroke-width="3"/>'+
     '<rect x="14" y="150" width="152" height="16" fill="#c81b22" stroke="#8a0c12" stroke-width="1.5"/>'+
     '<text x="90" y="104" text-anchor="middle" font-family="Noto Sans SC,Arial Black,sans-serif" font-weight="900" font-size="46" fill="#2a0607" opacity=".85" letter-spacing="2">101</text>'+
     '<rect x="152" y="142" width="12" height="52" rx="6" fill="#b2954a" stroke="#6d5a26" stroke-width="1.5"/><circle cx="158" cy="157" r="4" fill="#e3cc82" stroke="#6d5a26"/><rect x="156.5" y="176" width="3" height="8" fill="#1a1a1a"/>'+
     Array.from({length:70},()=>`<circle cx="${(Math.random()*180).toFixed(1)}" cy="${(296+Math.random()*24).toFixed(1)}" r="${(Math.random()*1.6+.4).toFixed(1)}" fill="#3a1608" opacity=".7"/>`).join('')+
     '<rect width="180" height="320" fill="url(#dg)"/><defs><linearGradient id="dg" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".15"/><stop offset=".5" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient></defs></svg>';
    const W=ci.clientWidth,H=ci.clientHeight,dw=Math.min(W*.46,200),dh=dw*16/9;
    const wrap=document.createElement('div');wrap.style.cssText=`position:absolute;left:${(W-dw)/2-12}px;top:${H*.44-dh/2-12}px;width:${dw+24}px;height:${dh+12}px;perspective:900px;opacity:0;transition:opacity 1s`;
    wrap.innerHTML=`<div style="position:absolute;inset:0;background:#7d0d12;box-shadow:0 0 80px #ff22220f"></div><div class="dop" style="position:absolute;left:12px;top:12px;width:${dw}px;height:${dh}px;background:radial-gradient(ellipse at 50% 60%,#140202,#000 70%);overflow:visible"></div><div class="dleaf" style="position:absolute;left:12px;top:12px;width:${dw}px;height:${dh}px;transform-origin:0 50%;box-shadow:inset -6px 0 10px #0005">${DOOR}</div><div style="position:absolute;left:-40px;right:-40px;bottom:-30px;height:30px;background:radial-gradient(ellipse at 50% 0,#ffffff12,transparent 70%)"></div>`;
    ci.appendChild(wrap);await sleep(50);wrap.style.opacity=1;ctone(55,1.6,'sine',.25);await sleep(1400);
    const leaf=wrap.querySelector('.dleaf');
    noiseBurst(.25,.25,900);ctone(140,.9,'sawtooth',.05,90);
    leaf.animate([{transform:'rotateY(0deg)'},{transform:'rotateY(-8deg)',offset:.25},{transform:'rotateY(-6deg)',offset:.4},{transform:'rotateY(-62deg)'}],{duration:1800,easing:'cubic-bezier(.5,0,.3,1)',fill:'forwards'});
    await sleep(1500);
    // camera push into the doorway
    const ox=12+dw*.68,oy=12+dh*.55;wrap.style.transformOrigin=`${ox}px ${oy}px`;
    breathe(3);
    await wrap.animate([{transform:'scale(1)'},{transform:`scale(${(Math.max(W,H)/dw)*2.6})`}],{duration:2600,easing:'cubic-bezier(.55,0,.75,.4)',fill:'forwards'}).finished;
    const dk=document.createElement('div');dk.style.cssText='position:absolute;inset:0;background:#000';ci.appendChild(dk);wrap.remove();
    const RAT=(c)=>`<svg viewBox="0 0 160 70" width="100%"><path d="M8 52Q-4 40 14 38Q40 36 50 44" stroke="${c}" stroke-width="4" fill="none" stroke-linecap="round"/><ellipse cx="78" cy="44" rx="38" ry="20" fill="${c}"/><path d="M104 30Q132 30 156 46Q132 56 108 56Z" fill="${c}"/><circle cx="110" cy="26" r="9" fill="${c}"/><circle cx="135" cy="40" r="3.2" fill="#ff2a2a"/><circle cx="155" cy="46" r="2" fill="#2a2a2a"/><path d="M68 62l-4 7M92 62l4 7" stroke="${c}" stroke-width="4" stroke-linecap="round"/></svg>`;
    const rats=[];
    for(let i=0;i<9;i++){const r=document.createElement('div');const sc=.5+Math.random()*1.4,dir=Math.random()<.5?1:-1,y=H*(.15+Math.random()*.75);
     r.style.cssText=`position:absolute;top:${y}px;left:0;width:${140*sc}px;transform:scaleX(${dir});opacity:${.5+sc*.3};filter:drop-shadow(0 0 4px #ff222233)`;r.innerHTML=RAT(sc>1.2?'#2b2626':'#1d1a1a');dk.appendChild(r);
     const x0=dir>0?-160*sc:W+20,x1=dir>0?W+20:-160*sc;
     r.animate([{left:x0+'px'},{left:x1+'px'}],{duration:1400+Math.random()*1600,delay:i*260,easing:'linear',fill:'both'});rats.push(r)}
    for(let i=0;i<28;i++){const e=document.createElement('div');e.className='reye';e.style.left=(Math.random()*W)+'px';e.style.top=(Math.random()*H)+'px';e.style.scale=(.6+Math.random()*1.6).toFixed(2);dk.appendChild(e);
     await sleep(i<10?160:70);e.style.opacity=1;e.animate([{opacity:1},{opacity:.1},{opacity:1}],{duration:300,delay:400+Math.random()*1500});noiseBurst(.14,.15+i*.01,2200+Math.random()*3000)}
    breathe(2);
    for(let i=0;i<10;i++){noiseBurst(.13,.3+i*.03,2000+Math.random()*3000);await sleep(100)}
    // one rat lunges at the camera
    const big=document.createElement('div');const FRONT='<svg viewBox="0 0 200 210" width="100%"><defs><filter id="rg"><feGaussianBlur stdDeviation="2.5"/></filter></defs><circle cx="46" cy="52" r="38" fill="#2b2626"/><circle cx="154" cy="52" r="38" fill="#2b2626"/><circle cx="50" cy="56" r="22" fill="#3a2222"/><circle cx="150" cy="56" r="22" fill="#3a2222"/><path d="M38 74Q100 26 162 74Q174 112 124 166Q100 190 76 166Q26 112 38 74Z" fill="#332c2c"/><path d="M60 100L18 90M60 108L16 112M140 100L182 90M140 108L184 112" stroke="#5a5252" stroke-width="2" stroke-linecap="round" transform="translate(0 50)"/><ellipse cx="76" cy="98" rx="11" ry="8" fill="#ff2a2a" filter="url(#rg)"/><ellipse cx="124" cy="98" rx="11" ry="8" fill="#ff2a2a" filter="url(#rg)"/><ellipse cx="76" cy="98" rx="6" ry="4.5" fill="#ff6a5a"/><ellipse cx="124" cy="98" rx="6" ry="4.5" fill="#ff6a5a"/><circle cx="100" cy="168" r="8" fill="#4a2a2a"/><rect x="93" y="176" width="6" height="13" rx="1.5" fill="#e8e2d0"/><rect x="101" y="176" width="6" height="13" rx="1.5" fill="#e8e2d0"/><ellipse cx="66" cy="200" rx="16" ry="9" fill="#2b2626"/><ellipse cx="134" cy="200" rx="16" ry="9" fill="#2b2626"/></svg>';
    big.style.cssText=`position:absolute;left:50%;top:50%;width:200px;translate:-50% -50%`;big.innerHTML=FRONT;dk.appendChild(big);
    ctone(1800,.5,'sawtooth',.08,2600);noiseBurst(.4,.5,3500);
    await big.animate([{scale:'.2',opacity:0},{scale:'.5',opacity:1,offset:.35},{scale:'7',opacity:1}],{duration:650,easing:'ease-in',fill:'forwards'}).finished;
    dk.style.background='#000';big.remove();rats.forEach(r=>r.remove());await sleep(350)}
   const cap=document.createElement('div');cap.className='cine-cap';cap.textContent=e.id==='fish'?'鱼是会被捞起来的':'这里有你最怕的东西';ci.appendChild(cap);await sleep(50);cap.style.opacity=1;await sleep(1300);
  } else if(e.id==='gold'){
   c.style.background='radial-gradient(circle at 50% 42%,#3a2a08,#000 70%)';await flood('#c9a032',c);
   const eye=document.createElement('div');eye.className='bbeye';eye.innerHTML=EYE.replace(/#c8161d/g,'#e0b040');ci.appendChild(eye);await sleep(50);eye.style.opacity=1;
   [523,659,784,1046].forEach((f,i)=>setTimeout(()=>ctone(f,.6,'triangle',.12),i*140));await sleep(1100);
   const cap=document.createElement('div');cap.className='cine-cap';cap.style.color='#f0d080';cap.textContent='老大哥亲自为你颁奖';ci.appendChild(cap);await sleep(50);cap.style.opacity=1;await sleep(1400);
  }
  if(CINE_SKIP)return;
  c.style.opacity=0;await sleep(500);c.hidden=true;c.style.background='';
 }