// 本轮复盘（v1.15）：结算页列出本轮答错的题、揭晓答案；下面可以投「本轮最夯」
// 另外：鉴定书上加「最高连号」，分享和保存鉴定书的点击也记进 plays（看分享率用）
(function(){
 const end=document.getElementById('end'),box=document.getElementById('review');
 if(!end)return;
 const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const reviewOn=()=>typeof AB_REVIEW==='undefined'||AB_REVIEW;
 const comboOnR=()=>typeof AB_COMBO==='undefined'||AB_COMBO;

 // 把句子画出来：违禁词用红底标出，多点的字加删除线
 function marked(q,ex){
  if(q.blank)return '<mark>'+esc(TR('（一张白纸）'))+'</mark>';
  const R=q.k.length?ranges(q).filter(g=>g.s>=0):[],X=new Set(ex||[]);let h='';
  for(let i=0;i<q.t.length;i++){const ch=esc(q.t[i]);
   if(R.some(g=>i>=g.s&&i<=g.e))h+='<mark>'+ch+'</mark>';else if(X.has(i))h+='<s>'+ch+'</s>';else h+=ch}
  return h}
 // 违禁词的文字说明：单字拆开的合成一个词（如 习、近、平 → 习近平）
 function answerText(q){
  const ps=q.k.filter(w=>!String(w).startsWith('?')).map(w=>vars(w)[0]);
  if(ps.length&&ps.every(p=>p.length===1))return Q(ps.join(''))+'（拆散藏在句子里）';
  return ps.map(Q).join(LANG==='zh'?'、':', ')}
 function extraText(q,ex){return Q(ex.map(i=>q.t[i]).join(''))}
 // 引号：中文「」，德语„“，英语“”
 function Q(s){return LANG==='de'?'„'+s+'“':LANG==='en'?'“'+s+'”':'「'+s+'」'}
 
 function note(x){
  const q=x.q;
  if(q.blank)return '一张白纸也是违禁的，什么都不用点，直接盖章。';
  if(x.r==='kill'){
   if(!q.k.length)return '这句话相当清白，'+extraText(q,x.ex)+'此刻不算违禁。';
   return '错杀'+extraText(q,x.ex)+'；此处违禁的只有'+answerText(q)+'。'}
  return (x.t?'超时自动放行。':'')+'需警惕的违禁思想乃'+answerText(q)+'。'}

 function renderCombo(){
  const cert=document.getElementById('cert');if(!cert)return;
  let el=document.getElementById('ccombo');
  if(!el){el=document.createElement('div');el.id='ccombo';el.className='c-combo';const st=document.getElementById('cstats');if(st&&st.nextSibling)cert.insertBefore(el,st.nextSibling);else cert.appendChild(el)}
  if(!comboOnR()||typeof rMaxCombo==='undefined'||rMaxCombo<3){el.hidden=true;return}
  el.hidden=false;
  el.textContent='本轮最高审查连号 ×'+rMaxCombo+(combo>=3?'　·　连号延续中，再审一轮可继续累计':'')}

 function renderReview(){
  if(!box)return;
  if(!reviewOn()||typeof LOG==='undefined'||!LOG.length){box.hidden=true;box.innerHTML='';return}
  const wrong=LOG.filter(x=>x.r!=='ok');
  
  let h='<div class="rv-h">本轮复盘</div>';
  if(!wrong.length)h+='<div class="rv-ok">本轮零差错，无需复核。</div>';
  else wrong.forEach(x=>{
   const tag=x.r==='kill'?'<span class="rv-tag kill">误杀</span>':'<span class="rv-tag leak">'+(x.t?'超时漏网':'漏网')+'</span>';
   h+='<div class="rv-it">'+tag+'<span class="rv-t" data-i18n-skip>'+marked(x.q,x.ex)+'</span><div class="rv-n">'+esc(note(x))+'</div></div>'});
  const dirty=LOG.filter(x=>x.q.k.length);
  if(dirty.length){
  
   h+='<div class="hot"><div class="rv-h">本轮最夯</div><div class="rv-n">选出最让你捧腹的句子（每轮一票）</div>';
   dirty.forEach((x,i)=>{h+='<button class="hot-b" data-i18n-skip data-i="'+i+'">'+marked(x.q)+'</button>'});
   h+='</div>'}
  box.innerHTML=h;box.hidden=false;
  box.querySelectorAll('.hot-b').forEach(b=>b.addEventListener('click',()=>{
   const x=dirty[+b.dataset.i];if(!x)return;
   box.querySelectorAll('.hot-b').forEach(o=>{o.disabled=true});b.classList.add('on');
   if(typeof tk==='function')tk({ev:'hot',qs:[x.q.t]});
   if(typeof tone==='function')tone(660,.1,'triangle',.15)}))}

 let shown=!end.hidden;
 new MutationObserver(()=>{const now=!end.hidden;if(now&&!shown){renderCombo();renderReview()}shown=now})
  .observe(end,{attributes:true,attributeFilter:['hidden']});

 // 分享、保存鉴定书的点击记录（原来的按钮功能不变）
 const on=(id,ev)=>{const b=document.getElementById(id);if(b)b.addEventListener('click',()=>{if(typeof tk==='function')tk({ev})})};
 on('shBtn','share');on('imgBtn','img');
})();
