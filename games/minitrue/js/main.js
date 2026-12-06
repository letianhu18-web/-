async function finish(){state='idle';clearPapers();
    const e=ending();boardRound(e);trackEnd(e);await cinematic(e);
    $('cno').textContent=String(1000+Math.random()*8999|0);
    $('rank').textContent=e.title;$('ctag').textContent=e.tag||'';$('cverdict').textContent=e.verdict;{const pool=e.inner||[];const ib=$('cinner');ib.innerHTML='<small>档案之外</small>';ib.appendChild(document.createTextNode(pool[Math.random()*pool.length|0]||''));ib.hidden=!pool.length}
    const se=$('cseal');se.innerHTML=e.seal;se.style.color=e.col;se.style.animation='none';void se.offsetWidth;se.style.animation='';
    const st=$('cstats');st.innerHTML='';[['审查',idx+'份'],['误杀',kills+'次'],['放走',leaks+'次']].forEach(([a,b])=>{const d=document.createElement('div');d.innerHTML='<b></b><span></span>';d.firstChild.textContent=b;d.lastChild.textContent=a;st.appendChild(d)});
    const b=best||deck.find(x=>x.k.length);let t=b.t;ranges(b).sort((x,y)=>y.s-x.s).forEach(g=>{t=t.slice(0,g.s)+'■'.repeat(g.e-g.s+1)+t.slice(g.e+1)});
    $('best').textContent=t;$('end').hidden=false;setTimeout(()=>tone(120,.2,'triangle',.5,40),300)}
   $('startBtn').onclick=start;$('again').onclick=start;
   function alarm(){alarmT=2;siren()}
   
   // ---------- input
   const ray=new T.Raycaster(),mouse=new T.Vector2();ray.layers.enableAll();
   renderer.domElement.addEventListener('pointerdown',e=>{
    try{ac=ac||new (window.AudioContext||window.webkitAudioContext)()}catch(_){}
    const r=renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,cam);
    const hit=ray.intersectObjects([stamp,button,beacon],true)[0];if(!hit)return;
    let o=hit.object;while(o.parent&&o.parent!==scene)o=o.parent;
    if(o===stamp)doStamp();else if(o===button)doPass(false);
   });
   
   // ---------- loop
   let last=performance.now(),time=0,lightsSet=false;
   function loop(now){
    const dt=Math.max(0,Math.min(.05,(now-last)/1000));last=now;time+=dt;
    for(let i=tws.length-1;i>=0;i--){const w=tws[i];w.t+=dt;const k=Math.min(1,w.t/w.d);w.f(k);if(k>=1){tws.splice(i,1);w.r()}}
    {const v=3.6*sp()/L*dt;let mv=false;
     queue.forEach((p,i)=>{const tg=tStop-i*GAP;if(p.pt<tg){p.pt=Math.min(tg,p.pt+v);placeP(p);mv=true}});
     leaving=leaving.filter(p=>{p.pt+=v;mv=true;if(p.pt>=1){dropP(p);return false}placeP(p);return true});
     if(mv)beltTex.offset.y-=3.6*sp()*dt/.35;
     if(state==='feed'&&queue[0]&&queue[0].pt>=tStop&&performance.now()>=holdUntil)openDoc()}
    drawLed();boil(dt);
    if(state==='review'){const r=1-(performance.now()-t0)/dur;$('bar').style.transform=`scaleX(${Math.max(0,r)})`;if(r<=0)doPass(true)}
    {let tx=Math.sin(time*.5)*.35,ty=Math.sin(time*.37)*.3;if(state==='review'||state==='act'){tx=.55;ty=.9}if(alarmT>0){tx=Math.sin(time*9)*.9;ty=.2}pdx+=(tx-pdx)*Math.min(1,dt*4);pdy+=(ty-pdy)*Math.min(1,dt*4);drawPoster(pdx,pdy,alarmT>0);drawBB(pdx,pdy,alarmT>0)}
    if(alarmT>0){alarmT-=dt;spin.rotation.y+=dt*9;const on=alarmT>0;sp1.intensity=sp2.intensity=on?3:0;glow.intensity=on?1.4+Math.sin(time*30)*.4:0;domeM.emissive.setHex(on?0xff2a2a:0x3a0408);tube.intensity=on?.35:1;}
    cam.position.copy(CAM0);cam.position.y+=Math.sin(time*1.3)*.006;
    if(shake>0){cam.position.x+=(Math.random()-.5)*shake;cam.position.y+=(Math.random()-.5)*shake;shake*=.85;if(shake<.002)shake=0}
    cam.lookAt(LOOK);
    dimA+=(dimT-dimA)*Math.min(1,dt*7);dimMat.opacity=dimA;
    if(!lightsSet){scene.traverse(o=>{if(o.isLight)o.layers.enableAll()});lightsSet=true}
    const glowK=state==='review'?.5+.5*Math.sin(time*5):0;hulls.forEach(h=>h.material.color.setRGB(.95+.05*glowK,.92-.1*glowK*0,.82-.25*glowK));
    renderer.clear();cam.layers.set(0);renderer.render(scene,cam);
    if(dimA>.01)renderer.render(dimScene,dimCam);
    renderer.clearDepth();cam.layers.set(1);renderer.render(scene,cam);
    requestAnimationFrame(loop);
   }
   requestAnimationFrame(loop);
   
   $('shBtn').onclick=async()=>{const b=$('shBtn'),url=location.origin+'/';
    const txt=TR('我在真理部审查科被评为「'+$('rank').textContent+'」：审查'+idx+'份，误杀'+kills+'次，放走'+leaks+'次。你能比我更忠诚吗？')+'\n'+url;
    try{if(navigator.share){await navigator.share({text:txt});return}}catch(e){if(e&&e.name==='AbortError')return}
    try{await navigator.clipboard.writeText(txt);b.textContent='已复制，去粘贴吧'}catch(_){b.textContent='请截图分享'}
    setTimeout(()=>{b.textContent='分享成绩'},2000)};
   
   // html2canvas 只在点「保存鉴定书」时才加载，省掉首屏 200KB
   let h2cP=null;
   function loadH2C(){if(typeof html2canvas!=='undefined')return Promise.resolve();
    return h2cP=h2cP||new Promise((ok,no)=>{const s=document.createElement('script');s.src='vendor/html2canvas.min.js';s.onload=ok;s.onerror=()=>{h2cP=null;no()};document.head.appendChild(s)})}
   $('imgBtn').onclick=async()=>{const b=$('imgBtn');
    b.textContent='生成中…';
    try{await loadH2C()}catch(_){}
    if(typeof html2canvas==='undefined'){b.textContent='请直接截图';setTimeout(()=>{b.textContent='保存鉴定书'},2000);return}
    try{const cv=await html2canvas($('cert'),{scale:2,backgroundColor:'#0d0d0d',useCORS:true,logging:false});
     const blob=await new Promise(r=>cv.toBlob(r,'image/png'));
     const fname=TR('真理部鉴定书')+'.png',f=new File([blob],fname,{type:'image/png'});
     if(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)&&navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f]});b.textContent='保存鉴定书';return}catch(e){if(e&&e.name==='AbortError'){b.textContent='保存鉴定书';return}}}
     const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=fname;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
     b.textContent='已保存'}catch(e){b.textContent='请直接截图'}
    setTimeout(()=>{b.textContent='保存鉴定书'},2000)};