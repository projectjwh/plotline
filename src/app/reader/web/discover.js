'use strict';
let featured=0, ratingMode='story', discoverMode='For you', deck=[], historyStack=[], deckFilters={}, plotFilters={}, plotView='Covers', orderBy='rating', trendGroup='theme', trendDays=7, trendSort='posts', trendFilter={}, plotLimit=30, results=0;
const ranked = (items,by='rating') => [...items].sort((a,b)=>by==='title'?a.title.localeCompare(b.title):by==='posts'?b.posts-a.posts||b.stars-a.stars:by==='popular'?b.votes-a.votes||b.stars-a.stars:(b.stars||0)-(a.stars||0)||b.votes-a.votes);
function affinities(t,scope='story'){
  let total=0,weight=0,reason='',best=0;
  for(const [key,r] of Object.entries(S[scope])){
    const b=titleBy(key);if(!b||b.id===t.id)continue;
    const w=(b.theme===t.theme?4:0)+(b.author===t.author?4:0)+(b.format===t.format?1:0)+(b.language===t.language?.6:0)+(b.platform===t.platform?.4:0)+2*b.tags.filter(x=>t.tags.includes(x)).length;
    if(w>0){total+=w*(r/2-3);weight+=w;if(w*(r-6)>best){reason=b.title;best=w*(r-6)}}
  }
  const picked=P.themes.includes(t.theme)||t.tags.some(tag=>P.themes.includes(tag));
  const baseline=t.stars||3.5;
  return {score:total/Math.sqrt(weight+2)+baseline*.6+(picked?4:0),
    prediction:weight?clamp((baseline*5+total+3*weight)/(5+weight),.5,5):null,
    reason:reason?'Because you rated '+reason:picked?'Matches your interests':t.reason||t.theme+' · '+t.language}
}
const blocked=t=>[t.theme,...(t.tags||[])].some(x=>P.excluded.includes(x));
function recommend(source,scope='story'){
  return source.filter(t=>!S[scope][t.id]&&!S.passed.includes(t.id)&&!blocked(t))
    .map(t=>({...t,...affinities(t,scope)})).sort((a,b)=>b.score-a.score)
}
const releases=()=>articles.filter(a=>a.kind==='Release'&&diff(a.date)>=0&&titleBy(a.key)).sort((a,b)=>a.date.localeCompare(b.date));
const stories=()=>articles.filter(a=>a.kind!=='Release').sort((a,b)=>b.date.localeCompare(a.date));
const asWorks=ids=>unique(ids).map(titleBy).filter(Boolean);
const heroPicks=()=>sample?asWorks([0,9,1,2,14,18].map(i=>'demo-'+i)):ranked(catalog).slice(0,6);
function feature(t,home=true){
  const picks=heroPicks(), special=sample&&t.id==='demo-0';
  return `<div class="hero ${home?'spotlight':'detailHero'} ${special?'courier':''}">
    ${special?'':`<div class="panorama">${cover(t,'backdrop')}</div>`}
    <div class="heroText">
    ${home?`<div class="eyebrow"><span></span> Featured <i></i> ${String(featured+1).padStart(2,'0')} / ${String(picks.length).padStart(2,'0')}</div>`:link('#Plots',icon('left',15)+' Plots','backlink')}
    <h1>${esc(t.title)}</h1>
    <div class="row facts"><span>${star(t.stars)}</span>${[t.theme,t.format,t.language].filter(Boolean).map(v=>`<span>${esc(v)}</span>`).join('')}</div>
    <p>${esc(t.synopsis||t.author)}</p>
    <div class="row heroActions">${home?link(workLink(t.id),'View title '+icon('right',16),'btn primary'):link(hash('Board',t.id),icon('chat',17)+' Forum','btn primary')}${saveBtn(t.id)}
    ${home?'':btn('followTitle',S.follows.includes(t.id)?'Following':'Follow',t.id,'ghost')}</div></div>
    ${home?`<div class="heroControl">${ib('feature','left','Previous feature','-1')}
     <div class="steps">${picks.map((b,i)=>btn('slide','',i,i===featured?'here':'','Show '+b.title)).join('')}</div>
     ${ib('feature','right','Next feature','1')}</div>`:''}</div>`
}
function stepHero(delta){
  if(!heroPicks().length)return;
  featured=(featured+Number(delta)+heroPicks().length)%heroPicks().length;
  if($('.spotlight'))$('.spotlight').outerHTML=feature(heroPicks()[featured])
}
actions.feature=stepHero;
actions.slide=i=>stepHero(+i-featured);
actions.scroll=(v,el)=>{const list=el.closest('section').querySelector('.rail');list.scrollBy({left:+v*list.clientWidth*.91,behavior:'smooth'})};
function collectionCard(l){
  return link(hash('List',l.id),`<div class="mosaic">${asWorks(l.items).slice(0,4).map(t=>cover(t)).join('')}</div><h3>${esc(l.name)}</h3><small>${esc(l.owner)} · ${l.items.length} titles</small>`,'card')
}
function newsCard(a){
  const t=titleBy(a.key);
  return link(hash('Article',a.key,a.kind,a.date),`<div class="landscape">${cover(t)}</div><small>${esc(a.source)} · ${pretty(a.date)}</small><h3>${esc(a.headline)}</h3>`,'newsCard')
}
views.Home=async()=>{
  if(!catalog.length)return empty('No works in the catalog yet',link('#Forums','Visit the forums','btn'));
  const best=ranked(catalog),gems=best.filter(t=>t.votes>=3&&t.votes<=50&&t.stars>=3.5);
  let picks=recommend(catalog);
  if(server&&!sample){const more=await api('/reader/catalog?mode=discover');cache(more.items);picks=recommend(asWorks(more.items.map(t=>t.id)))}
  const friends=asWorks(feed.filter(p=>S.people.includes(p.author.name)).map(p=>p.key));
  const recent=asWorks(P.recent);
  return `${feature(heroPicks()[featured]||best[0])}
   <div class="wrap home">
    ${rail('Up next',releases(),a=>card(titleBy(a.key),nextLabel(a.date),a),'#Calendar')}
    ${rail('Continue reading',Object.entries(P.progress).filter(([,v])=>v==='Reading').map(([k])=>titleBy(k)).filter(Boolean),t=>card(t),'#MY/Reading')}
    ${rail('Top comics',best.filter(t=>!isNovel(t)).slice(0,10),(t,i)=>card(t,i+1),'#Plots/Comics')}
    ${rail('Top web novels',best.filter(isNovel).slice(0,10),(t,i)=>card(t,i+1),'#Plots/Novels')}
    ${rail('For you',picks.slice(0,12),t=>card(t,'',null,t.reason),'#Discover')}
    ${rail('Hidden gems',gems,t=>card(t,'',null,num(t.votes)+' ratings'),'#Plots/Gems')}
    ${rail('In your circle',friends,t=>card(t),'#Forums/Following')}
    ${rail('Reader collections',lists.filter(l=>l.items.length),collectionCard,'#Collections','broad')}
    ${feed.length?`<section>${titleRow(link('#Forums','In the forums'+icon('right')))}${forumTable([...feed].sort((a,b)=>b.up-a.up).slice(0,5))}</section>`:''}
    ${rail('News & announcements',stories().slice(0,10),newsCard,'#News','wideRail')}
    ${rail('Creators to follow',group(best,'author').slice(0,10),([who,works])=>creatorTile(who,works),'#Creators','broad')}
    ${rail('Recently viewed',recent,t=>card(t),'#MY/Recent')}
    <section>${titleRow(link('#Trends','Platforms'+icon('right')))}<div class="platforms">${group(best,'platform').map(([name,works])=>link(hash('Platform',name),`<span>${esc(name)}</span><small>${works.length} titles</small>`)).join('')}</div></section>
   </div>`
};
function filters(scope,f){
  const options=k=>unique([...(S.facets?.[k]||[]),...catalog.map(t=>t[k]),...(f[k]?[f[k]]:[])]).sort();
  return `<div class="filterline" data-group="${scope}">
    ${[['format','Format'],['theme','Theme'],['language','Language'],['platform','Platform'],['status','Status']].map(([k,l])=>select(k,options(k),f[k],l,l==='Status'?'Any status':'All '+l.toLowerCase()+'s')).join('')}
    ${btn('resetFilters','Reset',scope,'plain muted')}</div>`
}
function matching(rows,f){
  return rows.filter(t=>Object.entries(f).every(([k,v])=>!v||(k==='q'?[t.title,t.author,t.theme,t.artist,t.platform,...t.tags].join(' ').toLowerCase().includes(v.toLowerCase()):t[k]===v)))
}
function queryFor(f){return new URLSearchParams(Object.entries(f).filter(([k,v])=>v&&['format','theme','platform','language','q'].includes(k)))}
for(const k of ['format','theme','language','platform','status'])changes[k]=async(v,el)=>{
  let scope=el.closest('[data-group]')?.dataset.group;if(!scope)return;
  const f=scope==='deck'?deckFilters:scope==='trends'?trendFilter:plotFilters;f[k]=v;
  if(scope==='deck'){deck=[];historyStack=[]}plotLimit=30;await render()
};
actions.resetFilters=async scope=>{if(scope==='deck'){deckFilters={};deck=[];historyStack=[]}else if(scope==='trends')trendFilter={};else plotFilters={};plotLimit=30;await render()};
const scopeSwitch=()=>choices('scope',[['story','Story'],['cover','Artwork']],ratingMode);
actions.scope=v=>{ratingMode=v;historyStack=[];deck=[];return render()};
async function buildDeck(){
  let source=catalog;
  if(server&&!sample){const rows=await api('/reader/catalog?mode='+(discoverMode==='Shuffle'?'random':'discover')+'&limit=100&scope='+ratingMode+'&'+queryFor(deckFilters));cache(rows.items);source=asWorks(rows.items.map(t=>t.id))}
  deck=recommend(matching(source,deckFilters),ratingMode).map(t=>t.id).filter(k=>!historyStack.some(h=>h.key===k));
  if(discoverMode==='Shuffle')for(let i=deck.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[deck[j],deck[i]]=[deck[i],deck[j]]}
}
views.Discover=async()=>{
  if(!deck.length)await buildDeck();
  const t=titleBy(deck[0]), undo=ib('undo','undo','Undo last choice');
  const how=t?affinities(t,ratingMode):null;
  return `<div class="wrap deckPage">
    <div class="spread">${scopeSwitch()}<div class="row">${choices('deckMode',['For you','Shuffle'],discoverMode)}${ib('deckFilters','sliders','Filter suggestions','',''+(Object.values(deckFilters).some(Boolean)?'is-saved':''))}</div></div>
    ${Object.values(deckFilters).some(Boolean)?`<div class="row mini">${esc(Object.values(deckFilters).filter(Boolean).join(' · '))} ${btn('resetFilters','Clear','deck','plain')}</div>`:''}
    ${t?`<div class="deckItem" data-key="${esc(t.id)}"><div class="swipeZone">${cover(t,'deckCover')}<div class="gesture"></div></div>
     <div class="deckInfo">${link(workLink(t.id),`<h1>${esc(t.title)}${icon('right')}</h1>`)}
      <div class="muted">${esc([t.author,t.format,t.language].join(' · '))}</div>
      <div class="caption">${esc(how.reason)}${how.prediction?' · Predicted ★ '+how.prediction.toFixed(1):''}</div>
      ${stars(t.id,ratingMode,0,'deckRate')}
      <div class="row deckBtns">${btn('swipe',icon('close')+'Pass','passed','ghost')+undo+btn('swipe',icon('saved')+(S.saved.includes(t.id)?'Next':'Save'),'saved','primary')}</div>
    </div></div>`:empty('You’ve reached the end of this selection.',`<div class="row center">${historyStack.length?undo:''}${S.passed.length?btn('revisit','Revisit passes'):''}${btn('resetFilters','All titles','deck','primary')}</div>`)}
    </div>`
};
actions.deckMode=v=>{discoverMode=v;deck=[];historyStack=[];return render()};
actions.deckFilters=()=>dialog('Discover',filters('deck',deckFilters)+btn('close','Show titles','','primary'));
async function advance(kind,score=null){
  if(!needAccount())return;
  const key=deck[0];if(!key)return;
  const before=score?S[kind][key]||0:S[kind].includes(key);
  if(score)await setScore(key,kind,score);
  else if(!before)await choice(kind,key,true);
  historyStack.push({key,kind,before,score});deck.shift();
  await render();toast((score?'★ '+score/2:kind==='passed'?'Passed':before?'Next':'Saved')+' · '+titleBy(key).title)
}
actions.deckRate=v=>{let [key,scope,n]=JSON.parse(v);if(deck[0]===key)return advance(scope,n)};
actions.swipe=kind=>advance(kind);
actions.undo=async()=>{
  const item=historyStack.at(-1);if(!item)return toast('No choice to undo');
  if(item.score)await setScore(item.key,item.kind,item.before);
  else await choice(item.kind,item.key,item.before);
  historyStack.pop();deck=[item.key,...deck.filter(k=>k!==item.key)];await render()
};
actions.revisit=async()=>{if(!needAccount())return;if(server)await api('/reader/revisit','POST');S.passed=[];saveLocal();deck=[];historyStack=[];await render()};

function tableWorks(rows,cols=['Format','Platform','Story','Votes','Posts','My rating']){
  const values=(t,i)=>({
    Format:esc(t.format),Platform:esc(t.platform),Story:star(t.stars),Votes:num(t.votes),Posts:num(t.posts),
    'My rating':S.story[t.id]?star(S.story[t.id]/2):'—',Artwork:S.cover[t.id]?star(S.cover[t.id]/2):'—',
    Theme:esc(t.theme),Language:esc(t.language),Status:esc(t.status||'—'),Author:esc(t.author)
  });
  return `<div class="tableScroll"><table><thead><tr><th>#</th><th>Title</th>${cols.map(c=>`<th>${esc(c)}</th>`).join('')}<th>Save</th></tr></thead><tbody>${rows.map((t,i)=>`<tr><td>${i+1}</td><td>${link(workLink(t.id),cover(t,'thumb')+esc(t.title),'row titleLink')}</td>${cols.map(c=>`<td>${values(t,i)[c]}</td>`).join('')}<td>${saveBtn(t.id,true)}</td></tr>`).join('')}</tbody></table></div>`
}
let lastPlot='';
views.Plots=async(mode='All',q='')=>{
  if(lastPlot!==hash(mode,q)){plotFilters=q?{q}:{};plotLimit=30;lastPlot=hash(mode,q)}
  const type=['Comics','Novels'].includes(mode)?mode:'';
  const sorter=mode==='Gems'?'gems':orderBy;
  let items;
  if(server&&!sample){
    const pool=[];
    for(let i=0;i<plotLimit;i+=30){
      let data=await api('/reader/charts?order='+(sorter==='popular'?'rating':sorter)+'&medium='+type+'&offset='+i+'&'+queryFor(plotFilters));
      results=data.total;cache(data.items);pool.push(...data.items);
      if(pool.length>=data.total)break
    }
    items=ranked(matching(asWorks(pool.map(t=>t.id)),{status:plotFilters.status}),sorter);
  }else{
    items=ranked(matching(catalog,plotFilters).filter(t=>!type||t.group===type).filter(t=>mode!=='Gems'||(t.votes>=3&&t.votes<=50&&t.stars>=3.5)),sorter);
    results=items.length;items=items.slice(0,plotLimit)
  }
  return `<div class="wrap">
    ${titleRow('Plots',`<div class="row">${ib('plotView','grid','Cover view','Covers',plotView==='Covers'?'active':'')+ib('plotView','list','Table view','Table',plotView==='Table'?'active':'')}</div>`,1)}
    ${navtabs(['All','Comics','Novels','Gems'].map(m=>[hash('Plots',m),m==='Gems'?'Hidden gems':m,m]),mode)}
    <form data-form="plotsQ" class="inlineSearch">${icon('search')}<input name="q" placeholder="Search titles, creators or tags" aria-label="Search plots" value="${esc(plotFilters.q)}"><button>Search</button></form>
    ${filters('plots',plotFilters)}
    <div class="spread heading"><small>${num(results)} titles</small>${mode!=='Gems'?select('orderBy',[['rating','Top rated'],['posts','Most discussed'],...(!server||sample?[['popular','Most ratings']]:[]),['title','Title A–Z']],orderBy,'Sort titles'):''}</div>
    ${items.length?(plotView==='Covers'?grid(items,(t,i)=>card(t,i+1)):tableWorks(items)):empty('No matching titles',btn('resetFilters','Clear filters','plots'))}
    ${results>plotLimit?btn('morePlots','Load more','','more'):''}
    </div>`
};
actions.plotView=value=>{plotView=value;return render()};
actions.morePlots=()=>{plotLimit+=30;return render()};
changes.orderBy=value=>{orderBy=value;plotLimit=30;return render()};
forms.plotsQ=d=>{plotFilters.q=d.q.trim();plotLimit=30;return render()};
function creatorTile(name,works){return link(hash('Creator',name),`<div class="row">${cover(works[0],'round')}<div><h3>${esc(name)}</h3><small>${esc(works[0].title)}</small></div></div>`,'lineItem')}
views.Creators=()=>`<div class="wrap">${titleRow('Creators','',1)}<div class="tiles">${group(catalog,'author').map(([name,works])=>creatorTile(name,works)).join('')}</div></div>`;
views.Creator=async name=>{
  let rows=catalog.filter(t=>t.author===name||t.artist===name);
  if(server&&!sample){const more=await api('/reader/catalog?limit=100&q='+enc(name));cache(more.items);rows=asWorks([...rows,...more.items].map(t=>t.id)).filter(t=>t.author===name||t.artist===name)}
  if(!rows.length)return empty('Creator unavailable');
  return `<div class="wrap"><div class="profileHead">${cover(rows[0],'round big')}<div><small>${rows.some(t=>t.author===name)?'Author':'Illustrator'}</small><h1>${esc(name)}</h1><small>${rows.length} works · ${esc(unique(rows.map(t=>t.theme)).join(' / '))}</small></div>${btn('followAuthor',S.authors.includes(name)?'Following':'Follow',name,'primary')}</div>
   ${titleRow('Works')+grid(rows)}
   <section>${titleRow('Reader discussion')+forumTable(feed.filter(p=>rows.some(t=>t.id===p.key)))}</section></div>`
};
views.Platform=async name=>{
  let works=catalog.filter(t=>t.platform===name);
  if(server&&!sample){const data=await api('/reader/charts?platform='+enc(name));cache(data.items);works=data.items}
  return `<div class="wrap">${titleRow(esc(name),'',1)+grid(ranked(works),(t,i)=>card(t,i+1))}</div>`
};
function groupTile(name,rows,index){
  return `<article class="groupTile"><div class="spread"><h3><span class="muted">${index+1}</span> ${esc(name)}</h3><small>${num(rows.total||rows.length)} titles</small></div>
  ${rows.slice(0,3).map(t=>`<div class="spread">${link(workLink(t.id),cover(t,'thumb')+esc(t.title),'row titleLink')}<small>${trendSort==='posts'?num(t.posts)+' posts':star(t.stars)}</small></div>`).join('')}</article>`
}
views.Trends=async()=>{
  let rows,sets;
  if(server){
    const data=await api('/reader/charts?days='+trendDays+'&order='+trendSort+'&group='+trendGroup+'&'+queryFor(trendFilter));
    cache([...data.items,...data.groups.flatMap(g=>g.items)]);rows=matching(data.items,{status:trendFilter.status});
    sets=trendFilter.status?group(rows,trendGroup):data.groups.map(g=>[g.name,Object.assign(g.items,{total:g.size})])
  }else{
    const since=-(trendDays-1);
    rows=matching(catalog,trendFilter).map(t=>{const posts=feed.filter(p=>p.key===t.id).reduce((n,p)=>n+(diff(p.created_at)>=since?1:0)+p.comments.filter(c=>!c.deleted&&diff(c.created_at)>=since).length,0);return {...t,posts}});
    rows=ranked(rows,trendSort);sets=group(rows,trendGroup);
    const score=set=>trendSort==='posts'?set.reduce((a,t)=>a+t.posts,0):avg(set.map(t=>t.stars).filter(Boolean));
    sets.sort((a,b)=>score(b[1])-score(a[1]))
  }
  return `<div class="wrap">${titleRow('Trends',choices('period',[[1,'Day'],[7,'Week'],[30,'Month']],trendDays),1)}
   <div class="spread wrapRow">${choices('trendGroup',[['theme','Themes'],['language','Languages'],['platform','Platforms']],trendGroup)}${select('trendSort',[['posts','Discussions'],['rating','All-time ratings']],trendSort,'Rank by')}</div>
   ${filters('trends',trendFilter)}
   <div class="tiles">${sets.map(([n,r],i)=>groupTile(n,r,i)).join('')}</div>
   <section>${titleRow(trendSort==='posts'?'Most discussed':'Reader favorites')+tableWorks(rows.slice(0,20),['Theme','Language','Story','Votes','Posts'])}</section>
   <section>${titleRow(link('#Forums','Conversations'+icon('right')))+forumTable(feed.filter(p=>rows.some(t=>t.id===p.key)&&diff(p.updated)>=1-trendDays).slice(0,8))}</section></div>`
};
actions.period=n=>{trendDays=+n;return render()};actions.trendGroup=s=>{trendGroup=s;return render()};changes.trendSort=s=>{trendSort=s;return render()};
function articleRow(a){
  return link(hash('Article',a.key,a.kind,a.date),`<div><small>${esc(a.kind)} · ${pretty(a.date,true)}</small><h3>${esc(a.headline)}</h3><p>${esc(a.body)}</p><small>${esc(a.source)}</small></div><span class="landscape">${cover(titleBy(a.key))}</span>`,'articleRow')
}
views.News=(mode='All')=>{
  const all=stories().filter(a=>mode==='All'||a.kind===mode||(mode==='Following'&&(S.follows.includes(a.key)||S.authors.includes(titleBy(a.key)?.author))));
  return `<div class="wrap prose">${titleRow('News',link('#Calendar',icon('calendar')+' Releases','btn'),1)}
    ${navtabs(['All','Editorial','Notice','Following'].map(t=>[hash('News',t),t==='Notice'?'Official notices':t,t]),mode)}
    ${all.length?all.map(articleRow).join(''):empty('No updates for this selection',link('#News','All news','btn'))}</div>`
};
views.Article=(key,kind,date)=>{
  const a=articles.find(e=>e.key===key&&e.kind===kind&&e.date===date)||articles.find(e=>e.key===key&&e.kind===kind);
  if(!a)return empty('This article is no longer available',link('#News','Back to news','btn'));
  const t=titleBy(key);
  return `<article class="wrap prose">${link('#News',icon('left')+' News','backlink')}<h1>${esc(a.headline)}</h1>
    <div class="muted">${esc(a.source)} · ${pretty(a.date,true)}</div><div class="leadArt landscape">${cover(t)}</div>
    <p class="reading">${esc(a.body)}</p>
    ${sample?`<p class="reading">${esc(t.synopsis===a.body?t.prompt:t.synopsis)}</p>`:''}
    <div class="row">${link(workLink(key),esc(t.title),'btn primary')+link(hash('Board',key),'Join the discussion','btn')}</div>
    <section>${titleRow('More news')+stories().filter(b=>b.key!==key).slice(0,3).map(articleRow).join('')}</section></article>`
};
