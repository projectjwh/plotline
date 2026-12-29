'use strict';
// One interface, two distinct stores. Pages never sends credentials or calls product endpoints.
const server = document.documentElement.dataset.mode === 'server';
const assets = new URL('./', document.currentScript.src);
const $ = (selector, root=document) => root.querySelector(selector);
const $$ = (selector, root=document) => [...root.querySelectorAll(selector)];
const enc = encodeURIComponent;
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])) }
function unpack(s) { try { return decodeURIComponent(s) } catch { return '' } }
const hash = (...parts) => '#'+parts.map(x=>enc(String(x??''))).join('/');
const route = () => (location.hash.slice(1)||'Home').split('/').map(unpack);
const page = () => route()[0];
const num = n => n==null?'—':Number(n).toLocaleString('en-US',{maximumFractionDigits:2});
const unique = xs => [...new Set(xs.filter(x=>x!=null&&x!==''))];
const addDays = (n=0,d=new Date()) => new Date(+new Date(d)+86400000*n).toISOString().slice(0,10);
const today = () => addDays();
const utcDate = d => new Date(String(d).slice(0,10)+'T12:00:00Z');
const pretty = (d,year=false) => d && !isNaN(+utcDate(d)) ? utcDate(d).toLocaleDateString('en-US',{month:'short',day:'numeric',year:year?'numeric':undefined,timeZone:'UTC'}) : '—';
const diff = date => Math.round((utcDate(date)-utcDate(today()))/86400000);
const nextLabel = date => diff(date)===0?'Today':diff(date)===1?'Tomorrow':diff(date)<0?pretty(date):'D−'+diff(date);
const safeUrl = s=>{try{const url=new URL(s);return url.protocol==='https:'&&!url.username&&!url.password?url.href:''}catch{return ''}};
const pick = (a,v,on=!a.includes(v)) => on?unique([...a,v]):a.filter(k=>k!==v);
const uid = () => crypto.randomUUID();
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
const median=a=>{const v=[...a].sort((x,y)=>x-y);return v.length?(v[Math.floor((v.length-1)/2)]+v[Math.floor(v.length/2)])/2:null};
const avg=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const tabs=['Home','Discover','Plots','Trends','Forums','News','Research','MY'];
const actions=Object.create(null), forms=Object.create(null), changes=Object.create(null), views=Object.create(null);
const iconPaths={
  search:'M21 21l-5-5 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',
  saved:'M6 3h12v18l-6-4-6 4Z',check:'M4 12l5 5 11-11',plus:'M12 4v16M4 12h16',
  right:'M9 5l7 7-7 7',left:'M15 5l-7 7 7 7',down:'M5 9l7 7 7-7',close:'M5 5l14 14M5 19L19 5',
  chat:'M21 11a9 8 0 1 1-5 7.2L21 21l-1.6-5.4A8 8 0 0 0 21 11M8 11h.1m3.9 0h.1m3.9 0h.1',
  bell:'M4 17h16l-2-3V9a6 6 0 1 0-12 0v5ZM10 20a2 2 0 0 0 4 0',
  write:'M4 20l4-1L21 6l-3-3L5 16ZM15 6l3 3M3 5h7M3 9h4M13 20h8',
  grid:'M4 4h5v5H4ZM15 4h5v5h-5ZM4 15h5v5H4ZM15 15h5v5h-5Z',
  list:'M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5',
  calendar:'M4 5h16v16H4zM8 3v4m8-4v4M4 11h16M8 15h2m4 0h2',
  undo:'M3 10h11a6 6 0 1 1-1 12M9 4l-6 6 6 6',
  sliders:'M3 7h4m4 0h10M3 17h9m4 0h5M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0M16 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  share:'M12 15V3M7 8l5-5 5 5M5 12H3v9h18v-9h-2',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2',
  read:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5Q16 3 12 6v14',
  play:'M7 4v16l13-8Z',filter:'M4 5h16M7 12h10M10 19h4',shuffle:'M3 6h3c5 0 7 12 12 12h3m-4-4 4 4-4 4M3 18h3q3 0 4-3m4-7q2-2 4-2h3m-4-4 4 4-4 4'
};
function icon(name,size=18) {return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${iconPaths[name]||''}"/></svg>`}
function btn(act,label,value='',cls='',title=''){
  return `<button type="button" data-act="${esc(act)}" data-value="${esc(value)}" class="${esc(cls)}" ${title?'title="'+esc(title)+'" aria-label="'+esc(title)+'"':''}>${label}</button>`
}
const ib=(a,i,label,v='',cls='')=>btn(a,icon(i),v,'icon '+cls,label);
const link=(path,label,cls='')=>`<a href="${esc(path)}" class="${esc(cls)}">${label}</a>`;
const field=(s,ctrl)=>`<label class="field"><span>${esc(s)}</span>${ctrl}</label>`;
const select=(id,values,active,label=id,first=null)=>`<select name="${esc(id)}" aria-label="${esc(label)}" data-change="${esc(id)}">${(first!=null?[['',first],...values]:values).map(x=>{let [v,l]=Array.isArray(x)?x:[x,x];return `<option value="${esc(v)}" ${String(v)===String(active)?'selected':''}>${esc(l)}</option>`}).join('')}</select>`;
const choices=(act,pairs,current)=>`<div class="choices">${pairs.map(x=>{let [value,label]=Array.isArray(x)?x:[x,x];return btn(act,esc(label),value,String(value)===String(current)?'active':'')}).join('')}</div>`;
const navtabs=(pairs,current)=>`<div class="subtabs">${pairs.map(([path,label,value=label])=>link(path,esc(label),current===value?'active':'')).join('')}</div>`;
const titleRow=(title,action='',level=2)=>`<div class="spread heading"><h${level}>${title}</h${level}>${action}</div>`;
const empty=(title,action='')=>`<div class="empty"><p>${esc(title)}</p>${action}</div>`;
const metrics=items=>`<div class="metrics">${items.map(([a,b])=>`<div><small>${esc(a)}</small><strong>${esc(b)}</strong></div>`).join('')}</div>`;
const face = (who='Reader',c='')=>`<span class="avatar ${c}" style="--h:${[...who].reduce((t,l)=>t*7%360+l.charCodeAt(0),0)%360}">${esc(who.slice(0,1).toUpperCase())}</span>`;
const pop=$('#popup');
let timer;
function toast(message) {let n=$('#notice');(pop.open?pop:document.body).append(n);n.textContent=message;n.classList.add('visible');clearTimeout(timer);timer=setTimeout(()=>n.classList.remove('visible'),3400)}
function dialog(title,body,wide=''){
  if(pop.contains($('#notice')))document.body.append($('#notice'));
  pop.className=wide;
  pop.innerHTML=`<div class="spread dhead"><h2 id="dialog-title">${esc(title)}</h2>${ib('close','close','Close')}</div><div class="dbody">${body}</div>`;
  if(!pop.open)pop.showModal();
  pop.scrollTop=0;
  $('[autofocus]',pop)?.focus();
}
const closePop=()=>{if(pop.contains($('#notice')))document.body.append($('#notice'));if(pop.open)pop.close()};
const fail=err=>{if(err?.status===401){sessionStorage.removeItem('plotline.token'); if(server)auth('login')}else toast(err.message||'Could not complete this change')};
const storage=(k,fallback)=>{try{return JSON.parse(localStorage.getItem(k))??fallback}catch{return fallback}};
const persist=(k,x)=>{try{localStorage.setItem(k,JSON.stringify(x))}catch{toast('Storage unavailable. Changes will last for this tab.')}};
const defaultPrefs=()=>({bio:'',share:false,chat:true,themes:[],excluded:[],menu:[],recent:[],progress:{},minutes:{},bookmarks:[],alerts:[],seen:[],dates:{},groups:[],draft:{},thresholds:{},activity:[],revision:0});
const fresh=(handle=null)=>({handle,story:{},cover:{},reviews:{},reaction:{},saved:[],passed:[],tracking:[],opened:[],follows:[],people:[],followers:[],authors:[],lists:[],wishes:[],episodes:[],requested:[],plan:'reader',preferences:defaultPrefs(),unread:0});
const DB='plotline.reader7';
let S=fresh(), P=S.preferences, local, sample=true, catalog=[], visible=[], articles=[], feed=[], lists=[], allWorks=new Map(), remaining=0, navEpoch=0, sampleBooks=[];
const titleBy=k=>allWorks.get(k);
const workLink=(k,tab='')=>tab?hash('Title',k,tab):hash('Title',k);
const isNovel=t=>/novel|fiction/i.test(t.format);
const connected=()=>!server||Boolean(S.handle);
const self=()=>S.handle||'Reader';
function needAccount(){if(connected())return true;auth('login');return false}
function group(items,key){let m=new Map();for(let t of items){let v=typeof key==='function'?key(t):t[key];if(!m.has(v))m.set(v,[]);m.get(v).push(t)}return [...m]}
function cache(rows){for(const item of rows||[]){const t={...allWorks.get(item.id),...item};t.tags=Array.isArray(t.tags)?t.tags:[];allWorks.set(t.id,t)}return rows}
async function api(path,method='GET',body){
  if(!server)throw Error('Accounts require the Plotline server');
  const token=sessionStorage.getItem('plotline.token');
  const headers=token?{Authorization:'Bearer '+token}:{};
  const multi=body instanceof FormData;
  if(body!=null&&!multi)headers['Content-Type']='application/json';
  let r=await fetch(path,{method,headers,body:body==null?undefined:multi?body:JSON.stringify(body),cache:'no-store'});
  if(r.status===204)return null;
  const data=await r.json().catch(()=>({}));
  if(!r.ok)throw Object.assign(Error(data.message||data.detail?.[0]?.msg||'Request failed ('+r.status+')'),{status:r.status});
  return data
}
async function loadSamples(){
  if(sampleBooks.length)return sampleBooks;
  const r=await fetch(new URL('catalog.json',assets));if(!r.ok)throw Error('Could not open the sample catalog');
  sampleBooks=(await r.json()).map(b=>({...b,id:b.comic_id,theme:b.genre,format:b.content_type,group:b.content_type==='Web novel'?'Novels':'Comics'}));
  return sampleBooks
}

const sampleFans=['June','Miro','Ash','Sol','River','Lantern','Sky','Inez','Theo'];
const sampleReplies=['That scene works so differently on a second read.','I kept coming back to the illustration on the first page.','I want to hear the creator’s take.','The last line changes everything.'];
const seedLists=()=>[
  ['Past midnight','June',[0,18,7,15,3]],['Letters and long summers','Miro',[1,6,10,19,22]],
  ['Impossible libraries','Ash',[4,12,2,21]],['A world above the clouds','Sol',[3,23,26,8,20]]
].map(([name,owner,ids],n)=>({name,owner,id:'picks-'+n,public:true,items:ids.map(i=>'demo-'+i),notes:{}}));
function newLocal(){
  const old=storage('plotline.v6',{}), user=fresh('Reader');
  const key=i=>'demo-'+i;
  for(let [a,b] of [['story','story'],['art','cover']])for(let [i,n] of Object.entries(old[a]||{}))if(Number.isInteger(n*2)&&n>0&&n<=5)user[b][key(i)]=n*2;
  for(let k of ['saved','passed'])user[k]=(old[k]||[]).map(key);
  const posts=(old.posts||[]).map(t=>({
    id:String(t.id),key:key(t.book),title:t.title,body:t.body,author:{name:t.author==='You'?'Reader':t.author},
    created_at:t.date,up:t.up,down:t.down,views:t.views,votes:t.vote?{Reader:t.vote==='up'?1:-1}:{},
    comments:(t.replies||[]).map(body=>({id:uid(),author:{name:'Reader'},body,up:0,down:0,created_at:t.date}))
  }));
  for(let t of sampleBooks){
    const i=t.sprite;if(posts.some(p=>p.id===String(i)))continue;
    posts.push({id:String(i),key:t.id,author:{name:sampleFans[i%9]},title:(i%6===4?'[Guide] ':'')+t.prompt,
      body:t.synopsis+'\n\n'+t.prompt,created_at:addDays(-Math.floor(i/2)),up:Math.max(2,95-i*3),down:i%4,views:840-i*23,
      comments:sampleReplies.slice(0,1+(i%4)).map((body,j)=>({id:'reply-'+i+'-'+j,author:{name:sampleFans[(i+j+1)%9]},body,up:j+1,down:0,created_at:addDays(-Math.floor(i/2))}))});
  }
  return {profiles:[user],active:'Reader',posts,messages:[],reports:[],rules:{},mods:{},started:today()}
}
function sampleUpdates(){
  const out=[];
  const leads=['Why the station clock runs five minutes slow','A listening club opens at the record shop','The queen returns to the forest','Orbit Nine sets a finale date','A spoiler-free guide to the archive','The eleven banners are coming to print','Inside the new flower index','A second look at the reflection','How to read the map of the drowned islands'];
  for(let t of sampleBooks){
    let i=t.sprite,notice=[1,3,5,8,12,15,20,23].includes(i);
    out.push({key:t.id,kind:notice?'Notice':'Editorial',headline:leads[i]||t.prompt,source:notice?t.platform:'Plotline desk',body:t.synopsis,date:addDays(-Math.floor(i/2))});
    if(t.status==='Ongoing')out.push({key:t.id,kind:'Release',source:t.platform,headline:i===3?'Finale':'Episode '+(43-i),date:addDays(i)});
  }return out
}
function sampleScores(t,scope='story'){
  const n=t.sprite, target=[9,8,9,9,8,8,9,8,8,9,7,8,9,8,9,7,8,9,8,7,8,9,7,9,8,7,8][n]-(scope==='cover'?(n%3)-1:0);
  let scores=Array.from({length:n%4===3?11+n:64+(n*107)%850},(_,i)=>clamp(target + ((i*7+n)%5)-2-(i%23===0?3:0),1,10));
  return scores.concat(local.profiles.map(u=>u[scope][t.id]).filter(Boolean))
}
function histogram(scores){
  const bins=Array.from({length:10},(_,i)=>scores.filter(n=>n===i+1).length);
  return {votes:scores.length,mean:avg(scores),weighted:scores.length?(scores.reduce((a,b)=>a+b,0)+140)/(scores.length+20):null,histogram:Object.fromEntries(bins.map((n,i)=>[i+1,n]))}
}
function refreshLocal(){
  if(server)return;
  S=local.profiles.find(p=>p.handle===local.active)||local.profiles[0];P=S.preferences;
  S.followers=local.profiles.filter(p=>p.people.includes(S.handle)).map(p=>p.handle);
  S.unread=local.messages.filter(m=>m.recipient===self()&&!m.seen).length;
  lists=[...seedLists(),...local.profiles.flatMap(u=>u.lists.filter(l=>l.public))];
  feed=local.posts.filter(p=>!p.deleted).map(p=>({...p,work:titleBy(p.key)?.title,comment_count:p.comments.filter(c=>!c.deleted).length,
    is_concept:p.up>=10&&p.up/(p.up+p.down)>=.8,updated:p.comments.at(-1)?.created_at||p.created_at}));
  for(let t of catalog){
    const score=histogram(sampleScores(t));t.stars=score.weighted/2;t.votes=score.votes;
    t.posts=feed.filter(p=>p.key===t.id&&diff(p.created_at)>=-6).reduce((a,p)=>a+1+p.comment_count,0)
  }
}
function saveLocal(){if(!server)persist(DB,local)}
let prefsQueue=Promise.resolve();
async function savePrefs(){
  if(!server){saveLocal();return}
  if(!S.handle)return;
  const obj=P;
  const task=async()=>{if(P!==obj)return;const result=await api('/reader/preferences','PUT',obj);obj.revision=result.revision};
  prefsQueue=prefsQueue.catch(()=>{}).then(task);
  return prefsQueue
}
async function activity(kind,key,detail=''){
  P.activity.unshift({kind,key,detail:String(detail),date:new Date().toISOString()});P.activity=P.activity.slice(0,300);
  await savePrefs()
}
async function refreshFeed(){
  if(server)feed=await api('/reader/feed?limit=200');else refreshLocal()
}
async function loadLibrary(){
  if(!server){refreshLocal();return}
  const [state,lib,pub]=await Promise.all([api('/reader'),sessionStorage.getItem('plotline.token')?api('/reader/library'):null,api('/reader/collections')]);
  S={...fresh(),...state,...(lib||{})};P=S.preferences={...defaultPrefs(),...lib?.preferences};
  sample=state.sample;lists=pub;cache(state.works)
}
async function startData(){
  allWorks.clear();
  if(!server){
    await loadSamples();local=storage(DB,null)||newLocal();
    cache(sampleBooks);catalog=sampleBooks.map(t=>titleBy(t.id));articles=sampleUpdates();refreshLocal();saveLocal();
  }else{
    try{await loadLibrary()}catch(e){if(e.status!==401)throw e;sessionStorage.removeItem('plotline.token');await loadLibrary();toast('Session expired. Sign in again.')}
    const [rows,updates]=await Promise.all([api('/reader/charts'),api('/reader/updates'),refreshFeed()]);
    cache([...rows.items,...rows.comics,...rows.novels,...updates.map(r=>r.work).filter(Boolean)]);
    catalog=rows.items.map(t=>titleBy(t.id));remaining=rows.total-catalog.length;articles=updates;
  }
  visible=catalog;
}
async function getWork(key){
  if(!titleBy(key)&&server){let data=await api('/reader/title?key='+enc(key));cache([data.work])}
  const t=titleBy(key);if(!t)throw Error('This title is unavailable');return t
}
async function choice(kind,key,enabled,score=null){
  if(!needAccount())return false;
  if(server)await api('/reader/choice','PUT',{kind,key,enabled,score});
  if(['cover','reaction'].includes(kind)){if(enabled)S[kind][key]=score;else delete S[kind][key]}
  else S[kind]=pick(S[kind],key,enabled);
  saveLocal();return true
}
async function setScore(key,scope,score,review=S.reviews[key]||''){
  if(!needAccount())return false;
  if(scope==='story'){
    if(server){let r=await api('/ratings/'+enc(key),score?'PUT':'DELETE',score?{score,review}:undefined);if(r&&titleBy(key))Object.assign(titleBy(key),{votes:r.votes,stars:r.weighted/2})}
    if(score)S.story[key]=score;else delete S.story[key];
    if(score&&review)S.reviews[key]=review;else delete S.reviews[key]
  }else await choice('cover',key,!!score,score||null);
  if(score)P.dates[scope+':'+key]=new Date().toISOString();else delete P.dates[scope+':'+key];
  refreshLocal();await activity(score?'Rated '+(scope==='cover'?'artwork':'story'):'Cleared rating',key,score?'★ '+score/2:'');
  return true
}
function cover(t,cls='',badge=''){
  if(!t)return '<span class="cover placeholder"></span>';
  let n=t.sprite;
  const inner=badge?`<span class="badge">${esc(badge)}</span>`:'';
  if(sample&&Number.isInteger(n)&&n>=0&&n<27){
    const i=n%9,x=[.45,50,99.55][i%3],y=[.45,50,99.55][Math.floor(i/3)];
    return `<span role="img" aria-label="${esc(t.title)} cover" class="cover sheet${Math.floor(n/9)} ${cls}" style="--x:${x}%;--y:${y}%">${inner}</span>`
  }
  const src=safeUrl(t.cover);
  return `<span class="cover placeholder ${cls}"><span>${esc(t.title)}</span>${src?`<img src="${esc(src)}" loading="lazy" alt="${esc(t.title)}" referrerpolicy="no-referrer">`:''}${inner}</span>`
}
function star(n){return n?`<span class="gold">★</span> ${Number(n).toFixed(1)}`:'Unrated'}
const saveBtn=(k,compact=false)=>btn('save',icon(S.saved.includes(k)?'check':'saved',16)+(compact?'':S.saved.includes(k)?'Saved':'Save'),k,(compact?'icon quick ':'')+(S.saved.includes(k)?'is-saved':''),S.saved.includes(k)?'Remove from saved':'Save to library');
function card(t,tag='',release=null,caption=''){
  if(!t)return '';
  return `<article class="card"><div class="coverFrame">${link(workLink(t.id),cover(t,'',tag))}${saveBtn(t.id,true)}</div>
    ${link(workLink(t.id),`<h3>${esc(t.title)}</h3><div class="byline">${release?esc(pretty(release.date)+' · '+release.headline):star(t.stars)+'<span>·</span>'+esc(t.format)}</div>`)}
    ${caption?`<small class="caption">${esc(caption)}</small>`:''}</article>`
}
const grid=(items,render=t=>card(t),message='No matching titles')=>items.length?`<div class="cards">${items.map(render).join('')}</div>`:empty(message);
function rail(title,rows,render=t=>card(t),path='',type=''){
  if(!rows.length)return '';
  return `<section class="shelf">${titleRow(path?link(path,title+icon('right',17)):title,`<div class="arrows">${ib('scroll','left','Previous titles','-1')+ib('scroll','right','Next titles','1')}</div>`)}<div class="rail ${type}">${rows.map(render).join('')}</div></section>`
}
function stars(key,scope,score=0,act='rate'){
  return `<div class="rating" role="group" aria-label="${scope==='cover'?'Artwork':scope==='story'?'Story':'Episode'} rating">
   <div class="stars" style="--percent:${score*10}%"><span aria-hidden="true">★★★★★</span><div class="fill" aria-hidden="true">★★★★★</div><div class="targets">${Array.from({length:10},(_,i)=>btn(act,'',JSON.stringify([key,scope,i+1]),'',(i+1)/2+' stars')).join('')}</div></div>
   ${score?btn(act,(score/2).toFixed(1)+' ×',JSON.stringify([key,scope,0]),'plain muted','Clear rating'):'<small>Rate</small>'}</div>`
}
function bars(hist){
  const max=Math.max(1,...Object.values(hist||{}));
  return `<div class="hist">${Array.from({length:10},(_,i)=>{let n=hist[i+1]||0;return `<div title="${(i+1)/2} stars · ${n} ratings"><small>${n||''}</small><i class="${n===max?'peak':''}" style="height:${Math.max(2,86*n/max)}px"></i><small>${(i+1)/2}</small></div>`}).join('')}</div>`
}
