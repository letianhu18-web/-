// 光荣榜：优先用你自己的服务器（/api/scores，见 api/scores.js）；连不上就自动退回本机榜（localStorage）。
// 不连原作者的任何服务器。同一署名只保留最佳成绩；「今日榜」只看今天的成绩，「总榜」看全部；可选「真理过滤」把脏话打码
let rT0=performance.now(),round=null,LB=null;
const sbOn=()=>true;
const clean=s=>String(s||'').replace(/[\u0000-\u001f<>&"'`\\]/g,'').trim().slice(0,12);
const SHOW=18;                 // 榜上显示前几名，之后用「⋯」+ 红色的自己
const MASK_DEFAULT=false;      // 「真理过滤」默认是否开启（玩家可在光荣榜里自己切换）
const sameName=(a,b)=>String(a).trim().toLowerCase()===String(b).trim().toLowerCase();

// ---------- 今日榜 / 总榜
let MODE='today';              // 打开光荣榜时默认显示哪个：'today' 或 'all'

// ---------- 真理过滤：命中的字替换成「口」
const MASK_WHOLE=true;         // true：署名里只要命中一个脏词，整个署名都变成口口；false：只把命中的字变口口
const EXTRA_BAD=['操你妈','草泥马','傻逼','傻比','煞笔','沙比','妈的','他妈的','你妈','卧槽','我操','妈逼',
  '屌柒','屌你','你老母','老母','冚家剷','冚家铲','閪','屄','臭化','fuck','shit','bitch','cunt','dick']; // 想加脏话就往这里写
let MASK=MASK_DEFAULT;try{const v=localStorage.getItem('minitrue_mask');if(v!==null)MASK=v==='1'}catch(_){}
let BAD=null;
function badWords(){
  const set=new Set(EXTRA_BAD.map(x=>x.toLowerCase()));
  try{BANK.forEach(q=>q.k.forEach(w=>String(w).split('|').forEach(v=>{v=v.trim().toLowerCase();if(!v)return;
    const ascii=/^[\x00-\x7f]+$/.test(v);if(v.length>=(ascii?4:2))set.add(v)})))}catch(_){}
  return [...set];
}
function mask(name){
  name=String(name);if(!MASK)return name;BAD=BAD||badWords();
  const l=name.toLowerCase(),lo=l.length===name.length?l:name,hit=new Array(name.length).fill(false);
  for(const w of BAD){let i=lo.indexOf(w);while(i>=0){for(let k=i;k<i+w.length;k++)hit[k]=true;i=lo.indexOf(w,i+1)}}
  const X=(typeof LANG==='undefined'||LANG==='zh')?'口':'■';
  if(MASK_WHOLE&&hit.some(Boolean))return X.repeat(name.length);
  let out='';for(let i=0;i<name.length;i++)out+=hit[i]?X:name[i];return out;
}

function boardRound(e){
  round={ok,loy,secs:Math.round((performance.now()-rT0)/100)/10,ending:e.key,sent:false};
  try{$('nick').value=localStorage.getItem('minitrue_name')||''}catch(_){}
  $('subBtn').disabled=false;$('subBtn').textContent='提交成绩上榜';$('subMsg').textContent='';
  $('sub').hidden=!sbOn();$('lbBtn').hidden=!sbOn();
}

// ---------- 本机存储
const STORE='minitrue_board',MAX_ROWS=500;
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const better=(a,b)=>b.ok-a.ok||b.loy-a.loy||a.secs-b.secs;   // 排序：答对多 > 忠诚度高 > 用时短
function loadAll(){try{const a=JSON.parse(localStorage.getItem(STORE)||'[]');return Array.isArray(a)?a.filter(r=>r&&r.name):[]}catch(_){return []}}
function saveRow(r){const a=loadAll();a.push(r);a.sort(better);localStorage.setItem(STORE,JSON.stringify(a.slice(0,MAX_ROWS)))}
function bestList(){   // 当前模式下，每个署名只取最佳一条，已排好序
  const day=today(),seenN=new Set(),out=[];
  loadAll().filter(r=>MODE!=='today'||r.day===day).sort(better).forEach(r=>{const k=String(r.name).trim().toLowerCase();if(!seenN.has(k)){seenN.add(k);out.push(r)}});
  return out;
}
async function rankOf(r){const l=bestList();const i=l.findIndex(x=>sameName(x.name,r.name));return i>=0?i+1:null}
async function getMine(name){return bestList().find(x=>sameName(x.name,name))||null}

// ---------- 你自己的服务器（/api/scores）。连不上就自动退回本机榜，游戏照常玩。
// 光荣榜服务器在 truth-office 那个 Vercel 项目里；本机测试时用同一台测试服务器。
const API_URL=/^(localhost|127\.0\.0\.1)$/.test(location.hostname)?'/api/scores':'https://truth-office.vercel.app/api/scores';
let online=null;   // null=还没试过，true=服务器可用，false=这次打开网页时连不上
async function api(method,q,body){
  const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),6000);
  try{const r=await fetch(API_URL+(q||''),{method,signal:ctl.signal,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
    const j=await r.json().catch(()=>({}));return {status:r.status,j}}
  finally{clearTimeout(t)}
}
function setSource(){const s=document.querySelector('.lbsub');if(s)s.textContent=(online?'全服成绩':'本机成绩')+' · 按答对数、忠诚度、用时排序'}

async function submitScore(){
  if(!round||round.sent)return;
  const name=clean($('nick').value);if(!name){$('subMsg').textContent='先署个名吧，审查员。';return}
  const b=$('subBtn');b.disabled=true;b.textContent='上报中…';
  const rec={name,ok:round.ok,loy:round.loy,secs:round.secs,ending:round.ending};
  try{saveRow(Object.assign({day:today()},rec))}catch(_){}   // 本机始终留一份
  let note='';
  if(online!==false){
    try{const r=await api('POST','',rec);
      if(r.status===200){online=true}
      else if(r.status===400&&r.j.error==='bad_secs'){online=true;note='（快得不像人，服务器拒收，只记在本机）'}
      else if(r.status===429){online=true;note='（提交太频繁，这次只记在本机）'}
      else online=false}
    catch(_){online=false}
  }
  round.sent=true;try{localStorage.setItem('minitrue_name',name)}catch(_){}
  b.textContent='已上报';
  await openBoard(name,true,note);
}

// ---------- 显示
function row(r,rank,me){
  const li=document.createElement('li');if(me)li.className='me';
  if(rank>=100)li.style.gridTemplateColumns='46px 1fr auto';
  li.innerHTML='<i></i><b data-i18n-skip></b><span></span><em></em>';
  li.children[0].textContent=rank;li.children[1].textContent=mask(r.name);
  li.children[2].textContent=`${r.ok}/10 · ${r.secs}秒`;li.children[3].textContent=(ENDINGS[r.ending]||{}).title||'';
  return li;
}
function render(){
  const ol=$('lbList');ol.innerHTML='';const d=LB;if(!d)return;
  if(!d.list.length){ol.innerHTML=`<li class="lbmsg">${MODE==='today'?'今天还没有档案，你可以是今天第一个。':'暂无档案，你可以是第一个。'}</li>`;return}
  d.list.forEach((r,i)=>ol.appendChild(row(r,i+1,d.me&&sameName(r.name,d.me))));
  if(d.mine&&d.rank&&d.rank>SHOW){
    const sep=document.createElement('li');sep.className='lbmsg';sep.textContent='⋯';ol.appendChild(sep);
    ol.appendChild(row(d.mine,d.rank,true));
  }
}
async function localBoard(me){
  const list=bestList().slice(0,SHOW),mine=me?await getMine(me):null;
  return {list,mine,rank:mine?await rankOf(mine):null,me};
}
async function openBoard(me,afterSubmit,note){
  const lb=$('lb'),ol=$('lbList');lb.hidden=false;ol.innerHTML='<li class="lbmsg">调档中…</li>';setTabs();
  try{
    let d=null;
    if(online!==false){
      try{const r=await api('GET',`?mode=${MODE}&me=${encodeURIComponent(me||'')}`);
        if(r.status===200&&Array.isArray(r.j.list)){online=true;d={list:r.j.list,mine:r.j.mine,rank:r.j.rank,me}}else online=false}
      catch(_){online=false}
    }
    if(!d)d=await localBoard(me);
    LB=d;setSource();render();
    if(afterSubmit){const where=(online?'':'本机')+(MODE==='today'?'今日榜':'总榜');
      $('subMsg').textContent=(d.rank?`档案已录入，你在${where}排第 ${d.rank} 名（只计最佳成绩）。`:'档案已录入。')+(note||'')+(online?'':' 服务器暂时连不上，成绩先存在本机。')}
  }catch(_){ol.innerHTML='<li class="lbmsg">档案室暂时打不开。</li>'}
}

// ---------- 今日 / 总榜 切换按钮
let setTabs=()=>{};
(function(){
  const h=document.querySelector('#lb h2');if(!h)return;
  const box=document.createElement('div');box.style.cssText='display:flex;justify-content:center;gap:6px;margin:0 0 8px';
  const mk=(m,txt)=>{const b=document.createElement('button');b.type='button';b.textContent=txt;b.dataset.mode=m;
    b.style.cssText='padding:6px 16px;border:1px solid #ffffff40;border-radius:4px;font:800 14px "Noto Sans SC","PingFang SC","Microsoft YaHei";cursor:pointer';
    b.onclick=()=>{if(MODE===m)return;MODE=m;openBoard(LB&&LB.me||'')};box.appendChild(b);return b};
  const bs=[mk('today','今日榜'),mk('all','总榜')];
  setTabs=()=>bs.forEach(b=>{const on=b.dataset.mode===MODE;b.style.background=on?'#d4202a':'transparent';b.style.color=on?'#fff':'#ecebe6';b.style.borderColor=on?'#d4202a':'#ffffff40'});
  setTabs();h.after(box);
})();

// ---------- 事件 & 真理过滤开关
(function(){
  const sub=document.querySelector('.lbsub');if(!sub)return;
  const b=document.createElement('button');b.id='lbMask';b.type='button';
  b.style.cssText='margin:0 0 10px;padding:6px 12px;border:1px solid #ffffff40;border-radius:4px;background:transparent;color:#ecebe6;font:700 13px "Noto Sans SC","PingFang SC","Microsoft YaHei";cursor:pointer';
  const set=()=>{b.textContent=MASK?'真理过滤：已开启（脏话已口口）':'真理过滤：未开启'};
  b.onclick=()=>{MASK=!MASK;try{localStorage.setItem('minitrue_mask',MASK?'1':'0')}catch(_){}set();render()};
  set();sub.after(b);
})();
$('subBtn').onclick=submitScore;
$('lbBtn').onclick=()=>{let n='';try{n=localStorage.getItem('minitrue_name')||''}catch(_){}openBoard(n)};
$('lbClose').onclick=()=>{$('lb').hidden=true};
$('nick').addEventListener('keydown',e=>{if(e.key==='Enter')submitScore()});