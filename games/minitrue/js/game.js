// ---------- paper
function drawPaperOn(tex,stamped){const {g,c}=tex.userData,w=c.width,h=c.height;g.fillStyle='#ece3cc';g.fillRect(0,0,w,h);
 g.fillStyle='#c8161d';g.font='900 30px "Noto Serif SC","Songti SC","SimSun","Noto Sans SC","PingFang SC","Microsoft YaHei",serif';g.textAlign='center';g.fillText('真理部文件',w/2,40,w-30);g.fillRect(20,56,w-40,3);
 g.fillStyle='#55504488';for(let i=0;i<5;i++)g.fillRect(28,76+i*20,(i===4?.5:1)*(w-56)-Math.random()*20,7);
 g.strokeStyle='#00000018';g.beginPath();g.moveTo(0,h/2);g.lineTo(w,h/2);g.stroke();
 if(stamped){g.save();g.translate(w/2+20,h/2+24);g.rotate(-.18);g.strokeStyle='#d4202a';g.lineWidth=6;g.strokeRect(-56,-24,112,48);g.fillStyle='#d4202a';g.font='900 28px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';g.fillText('违禁',0,10,104);g.restore()}
 tex.needsUpdate=true}
let state='idle';
let tStop=.6;{let best=9;for(let i=0;i<=200;i++){const p=curve.getPointAt(i/200),d=Math.hypot(p.x-.05,p.z+.48);if(d<best){best=d;tStop=i/200}}}
const GAP=.62/L;
let queue=[],leaving=[];
function makePaper(pt){const tex=cvTex(256,190,()=>{});drawPaperOn(tex,false);const g=new T.Group();const m=new T.Mesh(new T.PlaneGeometry(.5,.37),lam(0xffffff,{map:tex}));m.rotation.x=-Math.PI/2;g.add(m);scene.add(g);const p={g,tex,pt};placeP(p);return p}
function placeP(p){const t=Math.min(1,Math.max(0,p.pt)),q=curve.getPointAt(t),d=curve.getTangentAt(t);p.g.position.set(q.x,Y+.012,q.z);p.g.rotation.y=Math.atan2(d.x,d.z)+Math.PI/2}
function dropP(p){scene.remove(p.g);p.tex.dispose()}
function clearPapers(){queue.concat(leaving).forEach(dropP);queue=[];leaving=[]}
function refill(){while(queue.length<3&&idx+queue.length<deck.length){const back=queue.length?queue[queue.length-1].pt:tStop;queue.push(makePaper(Math.max(0,Math.min(back-GAP,tStop-queue.length*GAP)-.04)))}}

// ---------- sound
let ac;function tone(f,d,type='sine',v=.2,f2){if(!ac)return;const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.linearRampToValueAtTime(f2,t+d);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+d)}
function siren(){if(!ac)return;const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;o.type='sawtooth';for(let i=0;i<5;i++){o.frequency.setValueAtTime(600,t+i*.36);o.frequency.linearRampToValueAtTime(1000,t+i*.36+.18);o.frequency.linearRampToValueAtTime(600,t+i*.36+.36)}g.gain.setValueAtTime(.07,t);g.gain.setValueAtTime(.07,t+1.6);g.gain.linearRampToValueAtTime(0,t+1.8);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+1.85)}

// ---------- tweens
const tws=[];const tween=(d,f)=>new Promise(r=>tws.push({d,f,t:0,r}));
const ease=k=>k<.5?2*k*k:1-(-2*k+2)**2/2;
let shake=0,alarmT=0;

// ---------- game
// 题库只用本地 data/questions.js，不再从任何服务器下载
// 德语、英语版用 data/questions-i18n.js 里各自的原创题库，不读中文 CSV
const LANG=(window.KoscherI18n&&KoscherI18n.lang)||'zh';
const TR=s=>window.KoscherI18n?KoscherI18n.translate(s):s;
let BANK=((LANG!=='zh'&&typeof QUESTIONS_I18N!=='undefined'&&QUESTIONS_I18N[LANG])||QUESTIONS).map(([t,k,c,d,w])=>({t,k,c,d,w,blank:t==='（白纸）'}));
// 题库：读同一网站上的 data/questions.csv（静态文件，不经过 Supabase）；读不到就继续用 questions.js
// CSV 第一行是列名，至少要有 t,k,c,d,w；可选 status（只用 test 和 live）和 author。k 里多个词用逗号分隔，同一词的版本用 | 分隔
function parseCSV(s){s=s.replace(/^\uFEFF/,'');const rows=[];let row=[],f='',q=false;
 for(let i=0;i<s.length;i++){const c=s[i];
  if(q){if(c==='"'){if(s[i+1]==='"'){f+='"';i++}else q=false}else f+=c}
  else if(c==='"')q=true;
  else if(c===','){row.push(f);f=''}
  else if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;row.push(f);rows.push(row);row=[];f=''}
  else f+=c}
 if(f||row.length){row.push(f);rows.push(row)}
 return rows.filter(r=>r.some(x=>x.trim()))}
(async()=>{try{
 if(LANG!=='zh')return;
 const r=await fetch('data/questions.csv',{cache:'no-cache'});if(!r.ok)return;
 const rows=parseCSV(await r.text());if(rows.length<2)return;
 const H=rows[0].map(h=>h.trim().toLowerCase()),col=n=>H.indexOf(n);
 const iT=col('t'),iK=col('k'),iC=col('c'),iD=col('d'),iW=col('w'),iS=col('status'),iA=col('author');
 if(iT<0||iK<0)return;
 const list=rows.slice(1).filter(x=>x[iT]&&x[iT].trim()&&(iS<0||['test','live'].includes((x[iS]||'').trim()))).map(x=>({
  t:x[iT].trim(),
  k:(x[iK]||'').split(/[,，]/).map(v=>v.trim()).filter(Boolean),
  c:iC<0?'':(x[iC]||'').trim(),
  d:iD<0?2:(+x[iD]||2),
  w:iW<0?1:(x[iW]===''||isNaN(+x[iW])?1:+x[iW]),
  author:iA<0?'':(x[iA]||'').trim()}));
 // 彩蛋题「白纸」：CSV 里 t 写成（白纸），文件上什么字都不显示，正确做法是直接盖章
 list.forEach(q=>{if(q.t==='（白纸）')q.blank=true});
 if(list.length>=30)BANK=list;
}catch(_){}})();
const $=id=>document.getElementById(id);
const KEY='minitrue_ok';
const seen=()=>{try{return new Set(JSON.parse(localStorage.getItem(KEY)||'[]'))}catch(e){return new Set()}};
const remember=t=>{try{const s=seen();s.add(t);localStorage.setItem(KEY,JSON.stringify([...s]))}catch(e){}};
const shuf=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
let deck=[],idx=0,loy=100,ok=0,kills=0,leaks=0,stamps=0,cur=null,sel=new Set(),best=null,t0=0,dur=12000;
// 本轮记录（给本轮复盘用）和审查连号（连续答对，跨轮累计，答错才归零）
let LOG=[],combo=0,rMaxCombo=0;

const COMBO_T={3:'工作态度端正',5:'审查觉悟出众',8:'老大哥点名表扬',10:'荣获「审查标兵」',15:'记个人一等功',20:'你就是真理本身',30:'可批真理部永久编制'};
const COMBO_BREAK=['思想懈怠！','警惕被境外势力入侵！','组织对你很失望。','审查工作要做好！'];
const comboOn=()=>typeof AB_COMBO==='undefined'||AB_COMBO;
function goodTone(){const f=comboOn()?1+Math.min(combo,12)*.05:1;tone(880*f,.12);setTimeout(()=>tone(1320*f,.2),90);if(comboOn()&&combo>=10)setTimeout(()=>tone(1760*f,.25),200)}

function comboHit(msg){combo++;rMaxCombo=Math.max(rMaxCombo,combo);goodTone();if(!comboOn())return msg;
 if(combo>=10)shake=.02;showCombo(true);const ti=COMBO_T[combo];if(ti)return ti+'！';return msg}
function comboBreak(){const c=combo;combo=0;showCombo();if(!comboOn()||c<3)return '';return '　'+COMBO_BREAK[Math.random()*COMBO_BREAK.length|0]+'连号×'+c+'归零'}
// 连号印章：答对后盖在文件左下角，跟着文件一起收走；下一份文件出来时不会留着。连对 2 题起出现，10 连起变金色
const COMBO_EL=(()=>{const d=document.getElementById('doc');if(!d)return null;const e=document.createElement('div');e.className='combo';e.hidden=true;e.innerHTML='<b></b><span>审查连号</span>';d.appendChild(e);return e})();
function showCombo(slam){if(!COMBO_EL)return;if(!slam||!comboOn()||combo<2){COMBO_EL.hidden=true;return}
 COMBO_EL.hidden=false;COMBO_EL.querySelector('b').textContent='×'+combo;COMBO_EL.classList.toggle('gold',combo>=10);
 COMBO_EL.classList.remove('slam');void COMBO_EL.offsetWidth;COMBO_EL.classList.add('slam')}
// 每轮政治题数量：最少 POL_MIN 题，最多 POL_MAX 题
const POL_MIN=1,POL_MAX=1;
let RECENT=[];try{RECENT=JSON.parse(localStorage.getItem('minitrue_recent')||'[]')}catch(e){}
function buildDeck(){
 const done=seen(),used=new Set(),rec=new Set(RECENT);let pol=0;const out=[];
 const can=q=>!out.includes(q)&&q.k.every(w=>vars(w).every(v=>!used.has(v.toLowerCase())))&&!(q.c==='政治'&&pol>=POL_MAX);
 const take=(pool,n)=>{for(let i=0;i<n;i++){const P=pool.filter(can);if(!P.length)return;const W=P.map(q=>q.w*(rec.has(q.t)?.02:1)*(done.has(q.t)?.4:1));let r=Math.random()*W.reduce((a,b)=>a+b,0),j=0;while((r-=W[j])>0&&j<P.length-1)j++;const q=P[j];out.push(q);q.k.forEach(w=>vars(w).forEach(v=>used.add(v.toLowerCase())));if(q.c==='政治')pol++}};
 const dirty=BANK.filter(q=>q.k.length),clean=BANK.filter(q=>!q.k.length);
 take(dirty.filter(q=>q.d===1&&q.k.length===1&&q.c!=='政治'),2);
 const first=out.slice();
 const nPol=POL_MIN+Math.floor(Math.random()*(POL_MAX-POL_MIN+1));
 take(dirty.filter(q=>q.c==='政治'),nPol);take(dirty,7-out.length);take(clean,3);
 const deck=first.concat(shuf(out.slice(2)));
 RECENT=RECENT.concat(deck.map(q=>q.t)).slice(-60);try{localStorage.setItem('minitrue_recent',JSON.stringify(RECENT))}catch(e){}
 return deck;
}
const sp=()=>idx<2?1:Math.min(2,1+(idx-1)*.14);
// 违禁词可用「|」写多个可接受的版本，如 "维尼|小熊维尼"：至少选中最短版本的字，且不超出最长版本的范围即算对
const vars=w=>String(w).split('|').filter(Boolean);
// 违禁词前面加「?」表示可选：点了不算误杀，不点也不算漏网。例如「?习,近平」：只点近平、或者连习一起点都算对
function ranges(q){if(q.blank)return [];const lo=q.t.toLowerCase();return q.k.map(w0=>{const opt=String(w0).startsWith('?'),w=opt?String(w0).slice(1):w0;
 const f=vars(w).map(v=>{const s=lo.indexOf(v.toLowerCase());return{s,e:s+v.length-1,n:v.length}}).filter(x=>x.s>=0);
 if(!f.length)return{s:-1,e:-1,ms:-1,me:-1,opt};
 const mn=f.reduce((a,b)=>b.n<a.n?b:a);
 return{s:Math.min(...f.map(x=>x.s)),e:Math.max(...f.map(x=>x.e)),ms:mn.s,me:mn.e,opt}})}
function paintDoc(marks){const t=cur.blank?'':cur.t;let h='',i=0;
 const ch=j=>`<span class="c${sel.has(j)?' sel':''}" data-i="${j}">${t[j].replace(/[<>&]/g,'')}</span>`;
 while(i<t.length){const m=marks.find(m=>m.s===i);if(m){let inner='';for(let j=m.s;j<=m.e;j++)inner+=ch(j);h+=`<span class="g">${inner}<span class="stp ${m.cls||''}">${TR(m.lab||'违禁')}</span></span>`;i=m.e+1}else{h+=ch(i);i++}}
 $('txt').innerHTML=h}
function runs(set){const a=[...set].sort((x,y)=>x-y),r=[];for(const i of a){const l=r[r.length-1];if(l&&l.e===i-1)l.e=i;else r.push({s:i,e:i})}return r}
function openDoc(){if(typeof showCombo==='function')showCombo();cur=deck[idx];cur.R=ranges(cur);sel=new Set();paintDoc([]);$('no').textContent=String(1000+Math.random()*8999|0);
 const f=$('foot');f.className='foot';f.textContent='点出违禁字，再点印章；清白就按放行键';$('doc').style.rotate=(Math.random()*2.4-1.2).toFixed(2)+'deg';
 dimT=1;$('doc').classList.add('show');$('bar').style.transform='scaleX(1)';tone(500,.05,'triangle',.08);
 if(BY_EL){const a=maskBy(cur.author);BY_EL.textContent=a?'供稿：'+a+' 同志':''}
 state='review';const fast=(typeof RN!=='undefined'&&RN>=2);dur=fast?(idx<2?10000:Math.max(4500,9000-(idx-1)*700)):(idx<2?13000:Math.max(7000,11000-(idx-1)*500));if(LANG!=='zh')dur=Math.round(dur*18/13);/* 德语、英语版：第一份文件 18 秒（中文 13 秒），后面按同样比例逐份变快 */t0=performance.now()}
// ---------- 供稿人：显示在文件编号旁；署名里的脏字按「真理过滤」变成口
const BY_BAD=['操','逼','屄','屌','肏','你妈','你媽','他妈','他媽','妈的','媽的','鸡巴','雞巴','几把','幾把','傻逼','fuck','shit','dick','cunt','bitch'];
let BY_WORDS=null;
function maskBy(n){n=String(n||'').replace(/[\u0000-\u001f<>&]/g,'').trim().slice(0,16);if(!n)return '';
 if(!BY_WORDS){BY_WORDS=BY_BAD.slice();try{if(typeof badWords==='function')BY_WORDS=BY_WORDS.concat(badWords())}catch(_){}BY_WORDS=BY_WORDS.map(w=>String(w).toLowerCase()).filter(Boolean)}
 const lo=n.toLowerCase(),hit=new Array(n.length).fill(false);
 for(const w of BY_WORDS){let i=lo.indexOf(w);while(i>=0){for(let k=i;k<i+w.length;k++)hit[k]=true;i=lo.indexOf(w,i+1)}}
 let o='';for(let i=0;i<n.length;i++)o+=hit[i]?'口':n[i];return o}
const BY_EL=(()=>{const d=document.querySelector('#doc .docno');if(!d)return null;const s=document.createElement('span');s.className='by';s.style.cssText='margin-left:.8em;opacity:.75';d.appendChild(s);return s})();
function closeDoc(){$('doc').classList.remove('show');dimT=0}
function say(msg,cls){const f=$('foot');f.className='foot '+cls;f.innerHTML='<b></b>';f.firstChild.textContent=msg}
function loseLoy(){loy=Math.max(0,loy-25);const m=$('loy');m.style.width=loy+'%';m.style.background=loy>50?'#2fae5a':loy>25?'#e0a020':'#d4202a';alarm();const d=$('doc');d.classList.remove('shake');void d.offsetWidth;d.classList.add('shake');navigator.vibrate&&navigator.vibrate([90,60,90])}
$('txt').addEventListener('click',e=>{if(LANG!=='zh')return;const c=e.target.closest('.c');if(!c||state!=='review')return;const i=+c.dataset.i;sel.has(i)?sel.delete(i):sel.add(i);c.classList.toggle('sel');tone(320,.05,'square',.06,200)});
// 德语、英语版：按住拖动，像选文字一样标记一段字母。从未标记的字母开始拖是标记，从已标记的开始拖是取消；
// 往回拖范围会缩小，拖出范围的字母恢复原样。单击照旧切换一个字母。拖得快跳过的字母也算在范围里
if(LANG!=='zh'){const T=$('txt');T.style.touchAction='none';T.style.userSelect='none';T.style.webkitUserSelect='none';
 let drag=null;
 const at=e=>{const el=document.elementFromPoint(e.clientX,e.clientY);return el&&el.closest?el.closest('#txt .c'):null};
 const show=i=>{const c=T.querySelector('.c[data-i="'+i+'"]');if(c)c.classList.toggle('sel',sel.has(i))};
 const span=j=>{const a=Math.min(drag.from,j),b=Math.max(drag.from,j),old=drag.to;drag.to=j;
  for(let k=Math.min(a,drag.from,old);k<=Math.max(b,drag.from,old);k++){const inside=k>=a&&k<=b,on=inside?drag.on:drag.base.has(k);if(on)sel.add(k);else sel.delete(k);show(k)}};
 T.addEventListener('pointerdown',e=>{const c=at(e);if(!c||state!=='review')return;e.preventDefault();const i=+c.dataset.i;
  drag={from:i,to:i,on:!sel.has(i),base:new Set(sel)};span(i);tone(320,.05,'square',.06,200);try{T.setPointerCapture(e.pointerId)}catch(_){}});
 T.addEventListener('pointermove',e=>{if(!drag)return;if(state!=='review'){drag=null;return}const c=at(e);if(!c)return;const j=+c.dataset.i;if(j!==drag.to){span(j);tone(320,.04,'square',.04,200)}});
 const end=()=>{drag=null};T.addEventListener('pointerup',end);T.addEventListener('pointercancel',end)}
// 切到别的标签页或接电话时，审查倒计时暂停，回来接着算
let awayAt=0;
document.addEventListener('visibilitychange',()=>{if(document.hidden)awayAt=performance.now();else if(awayAt){if(state==='review')t0+=performance.now()-awayAt;awayAt=0}});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function judgeShow(good){if(good)await wait(550);else{loseLoy();await wait(1200)}}
let holdUntil=0;
function advance(hold){holdUntil=performance.now()+(hold||0);idx++;$('cnt').textContent=idx+'/'+deck.length;
 if(idx>=deck.length||loy<=0){state='end';setTimeout(finish,loy<=0?400:900);return}
 refill();state='feed'}
async function doStamp(){
 if(state!=='review')return;
 if(!sel.size&&!cur.blank){say('先点出要盖章的字！','bad');return}
 state='act';
 const S=[...sel],extras=S.filter(i=>!cur.R.some(g=>i>=g.s&&i<=g.e)),hitAll=cur.R.every(g=>g.opt||S.some(i=>i>=g.ms&&i<=g.me)),good=cur.blank?true:(!extras.length&&hitAll&&cur.k.length>0);
 tone(120,.2,'triangle',.5,40);sel=new Set();stamps++;trackQ(good?'ok':extras.length?'kill':'leak');LOG.push({q:cur,r:good?'ok':extras.length?'kill':'leak',ex:extras});
 if(good){paintDoc(cur.R.filter(g=>!g.opt||S.some(i=>i>=g.s&&i<=g.e)));ok++;remember(cur.t);if(!best||Math.random()<.5)best=cur;say(comboHit(cur.blank?'连一张白纸都没放过。老大哥很满意。':'已和谐。老大哥很满意。'),'good')}
 else{const marks=runs(new Set(extras)).map(m=>({...m,cls:'kill',lab:'误杀'}));
  const miss=cur.R.filter(g=>!g.opt&&!S.some(i=>i>=g.ms&&i<=g.me)).map(g=>({...g,cls:'miss',lab:'漏网'}));
  const hit=cur.R.filter(g=>S.some(i=>i>=g.ms&&i<=g.me));
  paintDoc(marks.concat(hit,miss));
  const cb=comboBreak();if(extras.length){kills++;say((cur.k.length?'你误杀了正经的字！群众投诉 +1':'这是一句清白的话！群众投诉 +1')+cb,'bad')}else{leaks++;best=cur;say('还有漏网之鱼！'+cb,'bad')}}
 await judgeShow(good);
 closeDoc();
 const P=queue.shift();
 const from=STAMP0.clone(),up=from.clone().add(new T.Vector3(0,.4,0)),tgt=P.g.position.clone(),over=tgt.clone().add(new T.Vector3(0,.4,0));
 await tween(.12,k=>stamp.position.lerpVectors(from,up,ease(k)));
 await tween(.18,k=>stamp.position.lerpVectors(up,over,ease(k)));
 await tween(.06,k=>stamp.position.lerpVectors(over,tgt,k*k));
 tone(120,.2,'triangle',.55,40);shake=.03;drawPaperOn(P.tex,true);
 tween(.25,k=>{stamp.position.lerpVectors(tgt,from,ease(k));stamp.position.y+=Math.sin(k*Math.PI)*.3});
 suck(P);advance(700);
}
async function suck(P){
 tone(60,.35,'sawtooth',.05,40);
 await tween(.25,k=>{const e=1-(1-k)**3;mh.position.y=MH_UP*(1-e)});
 tone(110,.12,'triangle',.3,50);shake=.012;mh.position.y=0;
 mh.updateMatrixWorld(true);mouth.getWorldPosition(MOUTH);const P0=P.g.position.clone(),R0=P.g.rotation.y;
 tone(180,.4,'sawtooth',.06,900);mhGlow.intensity=1.2;
 const mid=P0.clone().lerp(MOUTH,.5).add(new T.Vector3(0,.35,0));
 await tween(.3,k=>{const e=k*k;const a=P0.clone().lerp(mid,e),b=mid.clone().lerp(MOUTH,e);P.g.position.copy(a.lerp(b,e));P.g.rotation.y=R0+e*4;P.g.rotation.z=Math.sin(k*30)*.3;P.g.scale.setScalar(1-e*.75)});
 tone(70,.15,'triangle',.4,30);mhGlow.intensity=0;dropP(P);
 tween(.35,k=>{mh.position.y=MH_UP*k*k});
}
async function doPass(timeout){
 if(state!=='review')return;state='act';
 tone(160,.06,'square',.15);
 await tween(.06,k=>{pkey.position.y=.02-.016*k});
 tone(90,.1,'square',.25,50);shake=.012;
 lampM.color.setHex(0x4dff7a);lampGlow.intensity=1.4;
 tween(.1,k=>{pkey.position.y=.004+.016*k});
 const good=!cur.k.length;trackQ((good?'ok':'leak')+(timeout?'_t':''));LOG.push({q:cur,r:good?'ok':'leak',t:!!timeout,ex:[]});
 if(good){ok++;remember(cur.t);paintDoc([]);say(comboHit(timeout?'时间到，自动放行。算你运气好。':'放行正确，一句清白的话。'),'good')}
 else{leaks++;best=cur;paintDoc(cur.R.filter(g=>!g.opt).map(g=>({...g,cls:'miss',lab:'漏网'})));say((cur.blank?'白纸也是违禁的！':timeout?'时间到！违禁内容被自动放行了':'漏网之鱼！违禁内容已流出')+comboBreak(),'bad')}
 await judgeShow(good);
 lampM.color.setHex(0x9a7a4a);lampGlow.intensity=0;
 closeDoc();leaving.push(queue.shift());advance(350);
}
// ---------- 滚动广播：只滚口号
const SLO=(typeof SLOGANS!=='undefined'&&SLOGANS.length)?SLOGANS:['老大哥在看着你'];
function setTicker(){
 const line=shuf(SLO).join('　★　')+'　★　';
 const el=$('tick');el.textContent=line+line;el.style.setProperty('--dur',Math.max(20,line.length*.32)+'s');
 LED=line}
setTicker();
function start(){try{ac=ac||new (window.AudioContext||window.webkitAudioContext)()}catch(e){}
trackStart();if(typeof ticketStart==='function')ticketStart();
 rT0=performance.now();clearPapers();deck=buildDeck();idx=0;LOG=[];rMaxCombo=0;loy=100;ok=0;kills=0;leaks=0;stamps=0;best=null;$('loy').style.width='100%';$('loy').style.background='#2fae5a';
 $('cnt').textContent='0/'+deck.length;setTicker();$('start').hidden=true;$('end').hidden=true;
 for(let k=0;k<3;k++)queue.push(makePaper(Math.max(0,tStop-(k+1)*GAP)));state='feed'}

// 鉴定书底部加上网址，方便截图传播
{const u=document.querySelector('.c-foot');if(u&&location.host)u.innerHTML=u.textContent+'<br>'+location.host}