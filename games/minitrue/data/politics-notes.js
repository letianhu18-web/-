// 德语�"�英语版�"始页的�"�政治题背景�"�小栏：外国玩家不�"定知道这些词为�"么�"�中国被审查�"�中文版不显示�"�
// 每�"� [�"禁词, 说明]；和 data/questions-i18n.js 里的政治题对应�"�
const POLITICS_NOTES={
en:{
 title:'Political words: why China bans them',
 intro:'This office censors the way China\'s internet does. One political sentence turns up per round; these are the words behind them.',
 items:[
  ['Xi','Xi Jinping, leader of China since 2012. His name, and anything that sounds like a joke about him, is filtered.'],
  ['Winnie','Winnie the Pooh. Since 2013 memes have compared Xi to the bear, and the name is blocked in many places.'],
  ['Steamed buns','"""Baozi""", a nickname for Xi after he queued for steamed buns at a Beijing shop in 2013.'],
  ['June 4 · 8964 · 1989','4 June 1989: the army cleared the protests on Tiananmen Square in Beijing, killing hundreds or more. The date is wiped from the Chinese internet, even as """8964""" or """May 35""".'],
  ['Tank','"""Tank Man""", who stood alone in front of a column of tanks on 5 June 1989.'],
  ['White paper','Blank white sheets held up in the November 2022 protests against the zero-COVID lockdowns, a protest with nothing written on it.'],
  ['Tibet','Tibetan protests and calls for independence are censored.'],
  ['Falun','Falun Gong, a spiritual movement banned and persecuted since 1999.'],
  ['Mao','Mao Zedong, founder of the People\'s Republic. Jokes and criticism about him are sensitive.'],
  ['Democracy · Revolution','Calls for democracy or political change are filtered, especially around anniversaries.'],
 ]},
de:{
 title:'Politische Wörter: warum China sie verbietet',
 intro:'Diese Abteilung zensiert so wie das chinesische Internet. Pro Runde kommt ein politischer Satz; das steckt hinter den Wörtern.',
 items:[
  ['Xi','Xi Jinping, seit 2012 Chinas Staats- und Parteichef. Sein Name und alles, was wie ein Witz über ihn klingt, wird gefiltert.'],
  ['Winnie','Winnie Puuh. Seit 2013 vergleichen Memes Xi mit dem Bären; der Name ist vielerorts gesperrt.'],
  ['Dampfnudeln','Steht hier für """Baozi""", gedämpfte Teigtaschen: ein Spitzname für Xi, seit er 2013 in Peking in einem Baozi-Laden anstand.'],
  ['4. Juni · 8964 · 1989','Am 4. Juni 1989 räumte die Armee die Proteste auf dem Platz des Himmlischen Friedens in Peking, Hunderte oder mehr starben. Das Datum wird im chinesischen Netz gelöscht, auch als """8964""" oder """35. Mai""".'],
  ['Panzer','Der """Tank Man""", der sich am 5. Juni 1989 allein einer Panzerkolonne in den Weg stellte.'],
  ['Weißes Blatt','Leere weiße Blätter, die im November 2022 bei den Protesten gegen die Null-Covid-Lockdowns hochgehalten wurden: Protest ohne ein einziges Wort.'],
  ['Tibet','Tibetische Proteste und Forderungen nach Unabhängigkeit werden zensiert.'],
  ['Falun','Falun Gong, eine spirituelle Bewegung, seit 1999 verboten und verfolgt.'],
  ['Mao','Mao Zedong, Gründer der Volksrepublik. Witze und Kritik über ihn sind heikel.'],
  ['Demokratie · Revolution','Rufe nach Demokratie oder politischem Wandel werden gefiltert, vor allem um Jahrestage herum.'],
 ]},
};
// 放进�"始页�"�审查员须知�"�下�"�，默认收起
(function(){
 const L=window.KoscherI18n&&KoscherI18n.lang,N=POLITICS_NOTES[L],rules=document.querySelector('#start .rules');
 if(!N||!rules)return;
 const d=document.createElement('details');d.className='polnote';d.setAttribute('data-i18n-skip','');
 const s=document.createElement('summary');s.textContent=N.title;d.appendChild(s);
 const p=document.createElement('p');p.className='pn-intro';p.textContent=N.intro;d.appendChild(p);
 const dl=document.createElement('dl');
 N.items.forEach(([w,t])=>{const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=w;dd.textContent=t;dl.append(dt,dd)});
 d.appendChild(dl);rules.after(d);
})();
