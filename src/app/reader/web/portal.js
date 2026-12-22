"use strict";
let subtab="",episodeNo=0,focusWork="",medium="",plotSort="rating",rankMode="rating",days="7",group="theme";
let stream="all",shelfTab="recent",calendarMine=false,newsType="All", drawerSerial=0;
let comparisons=[],businessTab="Report",period=365;
const configPages=pages.slice(1,-1);
let order=(storage.get("plotline.order")||"").split(",").filter(x=>configPages.includes(x));
order=[...new Set([...order,...configPages])];
const modeLabels=[["rating","Highest rated"],["posts","Most discussed"],["gems","Hidden gems"]];
const intervals=[["1","Day"],["7","Week"],["30","Month"]];
const tabs=(choices,active,act)=>`<div class="tabline">${choices.map(([id,label])=>btn(label,act,id,active===id?"selected":"")).join("")}</div>`;
const more=(label,href)=>`<a class="more" href="${href}">${esc(label)} <span>›</span></a>`;
const detailLink=(id,tab,ep="")=>link("Title",id)+"/"+enc(tab)+(ep!==""?"/"+enc(ep):"");
const tinyDate=d=>esc((d||"").slice(5,10));
const starsLabel=t=>t.stars==null?"Unrated":"★ "+Number(t.stars).toFixed(2);
const scopedKey=name=>"plotline."+enc(me.handle||"@guest")+"."+name;
const recall=name=>{try{return JSON.parse(storage.get(scopedKey(name))||"[]")}catch{return []}};
const write=(name,value)=>storage.set(scopedKey(name),JSON.stringify(value));
function menu(){
  const selected=({Title:"Plots",Post:"Forums",List:"MY"})[page]||page;
  $("#nav").innerHTML=["Home",...order,"MY"].filter(p=>!hidden.includes(p)).map(p=>
    `<a class="${p===selected?"active":""}" href="#${p}">${p}</a>`).join("")+
    btn("Menu settings","menu","","chip primary")+btn("Release calendar ›","drawer","Calendar","plain dateBtn");
  $("#account").innerHTML=`<div class="row">${me.handle?btn(me.handle+" ▾","account","","plain"):btn("Sign in","login","","primary")}
    ${btn("Alerts","drawer","Alerts","plain tool")}${btn("My posts","drawer","Posts","plain tool")}${btn("▦","menu","","plain")}</div>`;
  $("#catalogLabel").textContent=me.sample?"Demo · Fictional titles and community":"";
  $("#rail").innerHTML=[["‹","Recent"],["▤","Library"],["☆","Saved"],["◎","Feed"],["♢","Alerts"],["▦","Calendar"]]
    .map(([icon,name])=>`<button data-act="drawer" data-id="${name}"><b>${icon}</b>${name}</button>`).join("");
}
function chartQuery(params={}){
  return api("/reader/charts?"+new URLSearchParams({days,...params})).then(r=>{remember(r.items);return r});
}
const feed=(m="all")=>api("/reader/feed?mode="+enc(m));
async function updates(){
  const list=await api("/reader/updates");
  remember(list.map(e=>e.work));
  return list.sort((a,b)=>b.date.localeCompare(a.date));
}
function calendar(events,limit=4,onlyMine=false,from=new Date().toISOString().slice(0,10)){
  const upcoming=events.filter(e=>e.kind==="Release"&&e.date>=from
    &&(!onlyMine||me.follows.includes(e.key))).reverse().slice(0,limit);
  return upcoming.map(e=>`<a class="entry" href="${detailLink(e.key,"Episodes")}">${cover(e.work)}
    <span><strong>${esc(e.work.title)}</strong><small>${esc(e.headline)}</small></span><b>${tinyDate(e.date)}</b></a>`).join("")||empty("No confirmed releases scheduled.");
}
function stories(events,limit=3){
  return events.filter(e=>e.kind!=="Release").slice(0,limit).map(e=>`<a class="bulletin" href="${detailLink(e.key,"News")}">
    <small>${esc(e.source)} · ${tinyDate(e.date)}</small><b>${esc(e.headline)}</b></a>`).join("")||"<small>No new coverage.</small>";
}
function threadRows(rows,limit=5){
  return rows.slice(0,limit).map(p=>`<a class="bulletin" href="${link("Post",p.id)}"><small>${esc(p.work)} · ${esc(p.author.name)} · ${tinyDate(p.updated)}</small>
  <div class="line"><strong class="ellipsis">${esc(safeSubject(p))}</strong><small>${p.comment_count} replies</small></div></a>`).join("")||empty("No posts here yet.");
}
function quickShelf(){
  const works=shelfTab==="recent"?recall("recent"):rowsById(me[shelfTab]);
  return `<section>${tabs([["recent","Recent"],["follows","Following"],["saved","Saved"]],shelfTab,"shelf")}
    ${works.slice(0,5).map(t=>entry(t)).join("")||"<small>Open a title to start your shelf.</small>"}
    ${btn("Show all ›","drawer",shelfTab==="recent"?"Recent":shelfTab==="saved"?"Saved":"Library","plain")}</section>`;
}
function rankColumns(data){
  const value=t=>rankMode==="posts"?t.posts+" posts & replies":starsLabel(t);
  return `<div class="triptych">${[["Webcomics",data.comics],["Web novels",data.novels],["Platforms",data.platforms]].map(([name,rows])=>
    `<div><h3>${name}</h3>${rows.map((t,i)=>`<div class="rankrow"><b>${i+1}</b>${name==="Platforms"?
      `<button class="entry" data-act="platform" data-id="${esc(t.name)}">${cover(t.items[0])}<span><strong>${esc(t.name)}</strong><small>${t.size} listings</small></span><b>${value(t)}</b></button>`:
      entry(t,value(t))}</div>`).join("")||empty("No eligible titles.")}</div>`).join("")}</div>`;
}
function rankControls(){
  return `<div class="line filterRow">${tabs(modeLabels,rankMode,"rank")}${rankMode==="posts"?chips(intervals,days,"days"):""}</div>
  <small>${rankMode==="posts"?"Visible posts and replies in the selected UTC window.":rankMode==="gems"?"Weighted rating of 3.5 or higher with 3–50 reader votes.":"Weighted story ratings. Platform scores average rated listings."}</small>`;
}
function themeCards(groups){
  return `<div class="triptych">${groups.map(g=>`<div class="panel">
    <div class="line"><h3>${esc(g.name)}</h3><small>${g.size} titles</small></div>
    ${g.items.map(t=>entry(t,rankMode==="posts"?t.posts+" contributions":starsLabel(t))).join("")}</div>`).join("")}</div>`;
}
async function home(){
  const overview=chartQuery();
  const [data,ranked,events,posts]=await Promise.all([overview,rankMode==="rating"?overview:chartQuery({order:rankMode}),updates(),feed(stream)]);
  const six=data.items.slice(0,6),t=six.find(x=>x.id===focusWork)||six[0];
  if(!t)return empty("No titles available yet.");
  const p=posts.find(a=>a.key===t.id);
  const briefing=events.filter(e=>e.kind!=="Release");
  return `<div class="overview"><div>
  <div class="coverage"><b>●</b> Webcomics　<b>●</b> Web novels　<b>●</b> Platforms <small>${fmt(data.total)} listings</small></div>
  <div class="frame pulse"><div class="snapshots">${six.map(x=>`<button data-act="focus" data-id="${esc(x.id)}" class="${x.id===t.id?"chosen":""}">
    <div class="row">${cover(x)}<strong class="ellipsis">${esc(x.title)}</strong></div>
    <b>${starsLabel(x)}</b><small>${x.votes} ratings</small></button>`).join("")}</div>
  <div class="line headline">${more(t.title,link("Title",t.id))}<a class="question" href="${p?link("Post",p.id):detailLink(t.id,"Forums")}">${esc(p?safeSubject(p):"Join the discussion")} ›</a></div>
  <div class="spotlight"><a href="${link("Title",t.id)}" aria-label="${esc(t.title)}">${cover(t)}</a>
   <div><h3>${esc(t.author)}</h3><small>${esc(t.format)} · ${esc(t.platform)} · ${esc(t.language)}</small>
   <p class="copy">${esc(t.synopsis.slice(0,230))}</p>
   <div class="actions">${btn("Discover →","discover",t.id,"primary")}${saveBtn(t.id)}</div></div>
   <div class="quickFacts"><h3>Community</h3>
    ${facts([["Reader score",starsLabel(t)],["Ratings",fmt(t.votes)],[`Posts & replies · ${days}d`,t.posts],["Theme",t.theme]])}
    ${more("Episode guide",detailLink(t.id,"Episodes"))}</div></div></div>
  <section class="brief"><h2><span>✦ Briefing</span> ${esc(briefing[0]?.headline||"From your community")}</h2>
  <div class="soft">${briefing.length?esc(briefing[0].body):threadRows(posts,2)}</div>
  <div class="headlines">${stories(briefing.slice(1),3)}</div></section></div>
  <aside><section><h3>${btn("Calendar ›","drawer","Calendar","plain")}</h3><div class="soft">${calendar(events,2)}</div></section>
  <section><h3>${more("Official notices","#News/Notice")}</h3><div class="soft">${stories(events.filter(e=>e.kind==="Notice"))}</div></section>
  ${quickShelf()}</aside></div>
  <section><h2>Community rankings</h2>${rankControls()}${rankColumns(ranked)}</section>
  <section><div class="line"><h2>Today’s discussions</h2>${more("Forums","#Forums")}</div>
  ${tabs(streams,stream,"stream")}<div class="forumGrid frame"><div class="soft">${data.items.slice(0,5).map(x=>entry(x)).join("")}</div>
  <div>${threadRows(posts)}</div><div class="soft"><h3>Most replies</h3>${threadRows(await feed("most"),3)}</div></div></section>
  <section><div class="line lead"><h2>Explore themes</h2>${more("Trends","#Trends")}</div>${themeCards(ranked.groups.slice(0,3))}</section>`;
}
const facts=rows=>`<dl>${rows.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v??"Unconfirmed")}</dd></div>`).join("")}</dl>`;
const streams=[["all","Latest"],["following","Following"],["most","Most replies"],["popular","Fan picks"],["guides","Guides"]];

async function plots(){
  const r=await chartQuery({...filters,q:term,medium,order:plotSort,offset});
  const topics=[["","All titles"],["Comics","Webcomics"],["Novels","Web novels"]];
  const picker=topics.map(([code,title])=>btn(title,"medium",code,code===medium?"picked":"")).join("");
  return `<div class="directory"><aside>${picker}<a href="#Trends">Themes</a><a href="#News">New releases</a><a href="#Research">Research ›</a></aside>
  <div>${lead(term?"Search · "+term:"Plots",fmt(r.total)+" titles",more("Swipe titles","#Discover"))}
  <div class="miniOverview">${r.platforms.slice(0,4).map(g=>`<button class="panel" data-act="platform" data-id="${esc(g.name)}">
    <div class="line"><h3>${esc(g.name)}</h3><small>${g.size} titles</small></div>
    <div class="row rule">${cover(g.items[0])}<span class="ellipsis">${esc(g.items[0].title)}<small>${starsLabel(g.items[0])}</small></span></div></button>`).join("")}</div>
  ${tabs(topics,medium,"medium")}${controls()}${tabs([...modeLabels,["title","A–Z"]],plotSort,"plotSort")}
  ${plotSort==="posts"?chips(intervals,days,"days"):""}
  <div class="table directoryTable"><table><thead><tr><th>Title / Creator</th><th>Rating</th><th>Votes</th><th>Discussion · ${days}d</th>
    <th>Theme</th><th>Format</th><th>Platform</th><th>Language</th><th>Saved</th></tr></thead>
    <tbody>${r.items.map((t,i)=>`<tr><td><div class="rankrow"><b>${offset+i+1}</b>${entry(t,"",t.author)}</div></td><td>${starsLabel(t)}</td>
    <td>${t.votes}</td><td><a href="${detailLink(t.id,"Forums")}">${t.posts}</a></td><td>${esc(t.theme)}</td><td>${esc(t.format)}</td>
    <td>${esc(t.platform)}</td><td>${esc(t.language)}</td><td>${saveBtn(t.id)}</td></tr>`).join("")}</tbody></table></div>
    ${r.total?"":empty("No matching titles. Reset the filters to explore again.")}
    <div class="actions rule">${offset?btn("Previous","prev"):""}${offset+r.items.length<r.total?btn("Next","more"):""}</div></div></div>`;
}
async function trends(){
  const data=await chartQuery({medium,order:rankMode,group});
  return lead("Community trends","Explore the works readers rate and discuss.",more("Commercial research","#Research"))+
    `<div class="line">${tabs([["","All"],["Comics","Webcomics"],["Novels","Web novels"]],medium,"medium")}
    ${chips([["theme","Themes"],["language","Languages"],["platform","Platforms"]],group,"group")}</div>
    ${rankControls()}<section>${data.groups.length?themeCards(data.groups):empty("No titles meet these filters.")}</section>
    <section><h2 class="lead">Rankings</h2>${rankColumns(data)}</section>`;
}
async function news(){
  newsType=key==="Notice"?"Notice":key==="Editorial"?"Editorial":"All";
  const [events,recent]=await Promise.all([updates(),catalog({mode:"recent",limit:12})]);
  const articles=events.filter(e=>e.kind!=="Release"&&(newsType==="All"||newsType===e.kind));
  const [hero,...rest]=articles;
  return lead("News & notices","Coverage and publisher announcements",btn("Release calendar","drawer","Calendar"))+
    tabs([["All","Latest"],["Editorial","Editorial"],["Notice","Official notices"]],newsType,"news")+
    (hero?`<section class="newsGrid"><div>
      <a class="leadStory" href="${detailLink(hero.key,"News")}"><div><span class="tag">${esc(hero.kind)}</span>
      <h1>${esc(hero.headline)}</h1><p class="copy">${esc(hero.body)}</p><small>${esc(hero.source)} · ${esc(hero.date)}</small></div>${cover(hero.work)}</a>
      <div class="triptych">${rest.slice(0,3).map(e=>`<a href="${detailLink(e.key,"News")}">${cover(e.work)}<h3>${esc(e.headline)}</h3><small>${esc(e.source)}</small></a>`).join("")}</div></div>
      <aside><h2>More coverage</h2>${stories(rest.slice(3),10)}</aside></section>`:empty("No sourced articles in this section."))+
    `<section><h2 class="lead">New listings</h2>${shelf(recent.items)}</section>`;
}
async function boards(){
  const [list,picks,data]=await Promise.all([feed(stream),feed("most"),chartQuery({order:"posts"})]);
  const selected=key||list[0]?.key;
  const rows=list.filter(p=>p.key===selected);
  const active=rowsById(me.follows).concat(data.items.filter(t=>!me.follows.includes(t.id))).slice(0,4);
  return lead("Forums","Follow your stories and join their boards.",more("My profile","#MY"))+
    `<div class="miniOverview">${active.map(t=>`<div class="panel">${entry(t)}${threadRows(list.filter(p=>p.key===t.id),2)}</div>`).join("")}</div>
    <section><div class="line"><h2>Browse discussions</h2>${selected?more("Open board & post",detailLink(selected,"Forums")):more("All titles","#Plots")}</div>
    ${tabs(streams,stream,"stream")}
    <div class="forumGrid frame"><div class="soft">${Array.from(new Map(list.map(p=>[p.key,p.work]))).map(([id,name])=>
    `<a class="entry ${id===selected?"picked":""}" href="${link("Forums",id)}">${esc(name)}</a>`).join("")||"No active boards"}</div>
    <div>${threadRows(rows,30)}</div><div class="soft"><h3>Most replies</h3>${threadRows(picks,4)}</div></div></section>
    <section><h2>Latest across titles</h2>${threadRows(list,12)}</section>`;
}
function reactionBox(){
  return `<section class="soft"><h3>How did it land?</h3><small>Optional aggregate research. Stored separately from posts, even if a post is removed. Select again to withdraw.</small>
  <div class="actions rule">${["Negative","Mixed","Positive"].map((label,i)=>btn(label,"react",i+1,me.reaction?.[key]===i+1?"chip active":"chip")).join("")}</div></section>`;
}
function titleCenter(d,board,posts){
  const t=d.work,eps=d.episodes||[],ep=eps.includes(episodeNo)?episodeNo:eps[0];
  const score=d.scores?.[ep];
  const epRows=posts.filter(p=>p.title.startsWith("[Ep. "+ep+"]"));
  const article=e=>`<article class="article"><small>${esc(e.kind)} · ${esc(e.source)} · ${esc(e.date)}</small>
    <h3>${esc(e.headline)}</h3><p class="copy">${esc(e.body)}</p></article>`;
  if(subtab==="Episodes")return !eps.length?empty("No confirmed episode numbers for this edition yet."):
    `<div class="line"><h2>Episode ${ep}</h2>${btn("Discuss episode","episodePost",board.id)}</div>
    <small>Episode ratings are separate from your review of the whole story.</small>
    <div class="actions rule"><label>My score<select id="epScore" data-number="${ep}"><option value="">Unrated</option>
      ${Array.from({length:10},(_,j)=>`<option value="${j+1}" ${score?.own===j+1?"selected":""}>${(j+1)/2} ★</option>`).join("")}</select></label>
      <b>${starsLabel(score||{})} · ${score?.votes||0} votes</b></div>
    <details class="rule"><summary>Show episode discussion · Spoilers through episode ${ep}</summary>
    ${epRows.map(threadLink).join("")||empty("Start the first episode thread.")}</details>
    <div class="table epTable rule"><table><thead><tr><th>Episode</th><th>Community</th><th>My rating</th></tr></thead><tbody>
    ${eps.map(n=>`<tr class="${n===ep?"picked":""}"><td><a href="${detailLink(key,"Episodes",n)}">Episode ${n} ›</a></td><td>${starsLabel(d.scores?.[n]||{})}</td><td>${d.scores?.[n]?.own/2||"—"}</td></tr>`).join("")}</tbody></table></div>`;
  if(subtab==="Forums"||subtab==="Guide"){
    const guide=subtab==="Guide",filtered=guide?posts.filter(p=>p.title.startsWith("[Guide]")):posts;
    return `<div class="line"><h2>${guide?"Fan guides":"Title discussions"}</h2>${btn(guide?"Contribute a guide":"+ Post",guide?"guide":"compose",board.id,"primary")}</div>
    <p class="soft rule">${guide?"Share reading order, character notes or a chapter cross-reference. Cite your edition and flag spoilers.":"Keep spoilers inside marked episode threads."}</p>
    ${filtered.map(threadLink).join("")||empty("Be the first to contribute.")}`;
  }
  if(subtab==="History"){
    const timeline=[
      ...(d.updates||[]).map(e=>({date:e.date,kind:e.kind,title:e.headline,url:detailLink(key,"News")})),
      ...posts.map(p=>({date:p.created_at?.slice(0,10)||"",kind:"Thread",title:safeSubject(p),url:link("Post",p.id)})),
      ...d.reviews.map(r=>({date:r.updated_at?.slice(0,10)||"",kind:"Review",title:r.handle+" · ★ "+r.score/2,url:detailLink(key,"Overview")}))
    ].filter(x=>x.date&&x.date<=new Date().toISOString().slice(0,10)).sort((a,b)=>b.date.localeCompare(a.date));
    return `<h2>Community history</h2><small>Recent posts, reviews and published updates · UTC</small>
      <div class="rule">${timeline.map(x=>`<a class="bulletin" href="${x.url}"><small>${esc(x.date)} · ${esc(x.kind)}</small>${esc(x.title)}</a>`).join("")||empty("No public events yet.")}</div>`;
  }
  if(subtab==="News")return `<h2>Coverage & announcements</h2>${d.updates?.map(article).join("")||empty("No notices from a confirmed source yet.")}`;
  if(subtab==="Credits")return `<h2>Creators & editions</h2>${facts([["Creator",t.author],["Publisher",t.publisher],["Rights holder",null],["Listing",t.id],["Edition language",t.language],["Platform",t.platform]])}
    <h3 class="rule">Confirmed related editions</h3>${d.editions?.map(x=>entry(x)).join("")||empty("No verified links to other listings yet.")}`;
  if(subtab==="Audience"){
    const hist=d.rating.histogram||{};
    return `<h2>Reader ratings</h2><small>Community story votes · Verified owners excluded</small>
      <div class="rule">${metrics([["Votes",d.rating.votes,"Story"],["Average",d.rating.votes?fmt(d.rating.mean/2):"—","Out of five"],["Weighted",d.rating.votes?fmt(d.rating.weighted/2):"—","Out of five"]])}</div>
      <div class="distribution rule">${Array.from({length:10},(_,i)=>10-i).map(n=>`<div class="row"><b>${n/2} ★</b><progress max="${d.rating.votes||1}" value="${hist[n]||0}"></progress><span>${hist[n]||0}</span></div>`).join("")}</div>
      <section class="rule"><h3>Recent reviews</h3>${d.reviews.map(r=>`<article class="post"><b>${esc(r.handle)} · ★ ${r.score/2} ${r.owner?"· Creator":""}</b><p class="copy">${esc(r.review)}</p></article>`).join("")||empty("No public reviews yet.")}</section>`;
  }
  if(subtab==="Research")return `<h2>Title research</h2><p class="copy rule">Viewership, growth, subscription and reader response reports for this work.</p>
    <div class="actions rule">${me.plan==="reader"?more("View a fictional sample","#Research"):btn(me.plan==="tasting"?"Open archive · counts toward daily limit":"Open current report","report",key,"primary")}${me.plan==="full"?trackBtn(key):""}</div>`;
  return `<section><h2>Story overview</h2><p class="copy rule">${esc(t.synopsis||"No synopsis supplied.")}</p>
    <div class="pair rule"><div><h3>Edition</h3>${facts([["Format",t.format],["Theme",t.theme],["Language",t.language],["Status",t.status],["Episodes listed",eps.length||"—"]])}</div>
    <div><h3>My rating</h3><div class="rule">${scopes()}${stars(key)}
    ${me[scope][key]?btn("Remove rating","removeRating",key,"plain"):""}
    ${scope==="story"&&me.story[key]?btn("Write or edit review","review",key,"plain accent"):""}
    <small>Score artwork and story separately.</small></div></div></div></section>
    ${reactionBox()}
    <section><h3>Which adaptation would you like to see?</h3><div class="actions rule">${["Anime","Drama","Film","Game"].map(m=>btn(m,"wish",m.toLowerCase(),"chip")).join("")}</div></section>
    <section><h2>Reader reviews</h2>${d.reviews.map(r=>`<article class="post"><b>${esc(r.handle)} · ★ ${r.score/2} ${r.owner?"· Creator":""}</b><p class="copy">${esc(r.review)}</p></article>`).join("")||"<small>Rate this story to write a review.</small>"}</section>`;
}
let episodeSelected;
async function title(){
  const id=key;
  const [d,board]=await Promise.all([api("/reader/title?key="+enc(id)),api("/fanboards/by/title/"+enc(id))]);
  const [rules,{items}]=await Promise.all([api("/reader/rules/"+board.id),api("/fanboards/"+board.id+"/posts?limit=100")]);
  if(page!=="Title"||key!==id)return "";
  const t=d.work;
  remember([t]);
  write("recent",[t,...recall("recent").filter(x=>x.id!==id)].slice(0,30));
  episodeSelected=d.episodes?.includes(episodeNo)?episodeNo:d.episodes?.[0];
  const sections=[["Overview","Overview"],["Episodes","Episodes"],["Audience","Audience"],["Forums","Forums"],["Guide","Fan guide"],["Credits","Credits"],["History","History"],["News","News"],["Research","Research"]];
  return `<div class="workGrid"><aside class="identity">
    <a class="dim" href="#Plots">‹ Plots / ${esc(t.format)}</a>
    <div class="line rule"><span class="tag">${esc(t.platform)}</span>${saveBtn(id)}</div>
    <div class="row workHead">${cover(t)}<div><small>${esc(t.language)} · ${esc(t.theme)}</small><h2>${esc(t.title)}</h2>
    <b>${d.rating.votes?"★ "+(d.rating.weighted/2).toFixed(2):"Unrated"}</b><small>${d.rating.votes} eligible story votes</small></div></div>
    <div class="actions">${btn(me.follows.includes(id)?"Following":"Follow","follow",id,"primary")}${btn("Add to list","addList",id)}</div>
    <div class="identityFacts"><h3 class="rule">Creators & rights</h3>${facts([["Creator",t.author],["Publisher",t.publisher],["Rights",null],["Platform",t.platform]])}
    <small>Weighted story score · Verified owners excluded</small><h3 class="rule">Related titles</h3>${d.related?.map(x=>entry(x)).join("")||"<small>No matches yet</small>"}</div></aside>
    <div class="workBody"><div class="workTabs">${sections.map(([code,name])=>`<a class="${(subtab||"Overview")===code?"selected":""}" href="${detailLink(id,code)}">${name}</a>`).join("")}</div>
    <div class="workInner">${titleCenter(d,board,items)}</div></div>
    <aside class="discussion"><div class="line"><h3>Latest posts</h3>${btn("+ Write","compose",board.id,"plain accent")}</div>
    ${items.slice(0,5).map(threadLink).join("")||empty("Start a conversation.")}${more("All discussions",detailLink(id,"Forums"))}
    <h3 class="rule">Board guidelines</h3><p class="copy" id="boardRules">${esc(rules.rules||"Respect other fans and mark spoilers.")}</p>
    ${rules.editable?btn("Edit guidelines","rules",board.id):""}
    <h3 class="rule">News & notices</h3>${stories(d.updates||[],2)}</aside></div>`;
}

async function profile(){
  if(!me.handle)return ratingProfile();
  const [base,events,replies,following,owner]=await Promise.all([ratingProfile(),updates(),feed("replies"),feed("following"),api("/users/"+enc(me.handle))]);
  const groups=await Promise.all(owner.lists.slice(0,3).map(l=>api("/lists/"+l.id)));
  const actions=btn("Manage groups","groups","","plain accent");
  return `<div class="mySummary"><div class="line"><h2>MY overview</h2><div class="actions">${btn("My posts","drawer","Posts") }${actions}</div></div>
    <div class="triptych"><div><h3>Following</h3>${threadRows(following,3)}</div>
    <div><h3>Replies to my posts</h3>${threadRows(replies,3)}</div>
    <div><h3>${btn("My calendar ›","drawer","Calendar","plain")}</h3>${calendar(events,4,true)}</div></div></div>
    ${groups.length?`<div class="triptych lists">${groups.map(g=>`<div class="frame"><div class="soft">${more(g.name,link("List",g.id))}</div>
      ${groupItems(g,4)}</div>`).join("")}</div>`:""}${base}`;
}
function groupItems(list,limit,edit=false){
  return list.items.slice(0,limit).map(i=>`<div class="entry"><a class="ellipsis" href="${link("Title",i.title_key)}">${esc(cache.get(i.title_key)?.title||i.note||i.title_key)}</a>
  ${edit?btn("Remove","removeGroupItem",i.title_key,"plain accent"):""}</div>`).join("")||"<small>Use Add to list on a title page.</small>";
}
let selectedGroup="";
async function groups(id=""){
  const {lists}=await api("/users/"+enc(me.handle));
  if(!lists.length)return act("addList","");
  selectedGroup=id||lists[0].id;
  const list=await api("/lists/"+selectedGroup);
  dialog("Manage groups",`<div class="manager"><div>${btn("+ New list","addList","","plain accent")}
    ${lists.map(g=>btn(g.name,"groups",g.id,"entry "+(g.id===selectedGroup?"picked":""))).join("")}</div>
    <div><h3>${esc(list.name)}</h3>${groupItems(list,Infinity,true)}
      <form class="stack rule" id="groupAdd"><label>Add a saved title<select name="title">${rowsById(me.saved).filter(t=>!list.items.some(i=>i.title_key===t.id)).map(t=>`<option value="${esc(t.id)}">${esc(t.title)}</option>`).join("")}</select></label>
      <button>Add</button></form></div></div>`);
}
function closeDrawer(){
  drawerSerial++;$("#drawer").hidden=true;$("#drawer").innerHTML="";
}
let calendarMode="week",calendarDay="";
function dateGrid(events){
  const now=new Date().toISOString().slice(0,10);
  const chosen=new Date((calendarDay||now)+"T00:00:00Z");
  const month=calendarMode==="month";
  const start=new Date(chosen);
  if(month)start.setUTCDate(1);
  start.setUTCDate(start.getUTCDate()-start.getUTCDay());
  const available=new Set(events.filter(e=>e.kind==="Release"&&(!calendarMine||me.follows.includes(e.key))).map(e=>e.date));
  const cell=i=>{
    const date=new Date(+start+i*86400000),iso=date.toISOString().slice(0,10);
    const css=["plain",iso===(calendarDay||now)?"chosen":"",available.has(iso)?"scheduled":""].join(" ");
    return btn(date.getUTCDate(),"date",iso,css);
  };
  const label=chosen.toLocaleDateString("en-US",{timeZone:"UTC",month:"long",year:"numeric"});
  return `<div class="panel calendarBox">
    <div class="line">${btn("Today","date",now,"plain")}${tabs([["week","Week"],["month","Month"]],calendarMode,"calendarMode")}</div>
    <div class="line">${btn("‹","shift","-1","plain")}<b>${label}</b>${btn("›","shift","1","plain")}</div>
    <div class="dates">${Array.from("SMTWTFS",x=>`<small>${x}</small>`).join("")}${Array.from({length:month?42:7},(_,i)=>cell(i)).join("")}</div>
    <small>Dots mark scheduled releases · UTC</small></div>`;
}
async function drawer(id){
  const panel=$("#drawer"),generation=++drawerSerial;
  if(["Library","Saved","Feed","Alerts","Posts"].includes(id)&&!me.handle){closeDrawer();return auth()}
  let body="";
  if(["Library","Saved","Recent"].includes(id)){
    const titles=id==="Recent"?recall("recent"):rowsById(id==="Saved"?me.saved:me.follows);
    body=(id==="Library"?`<div class="actions">${more("Following","#MY/follows")}${btn("Manage lists","groups","","plain")}</div>`:"")+
         (titles.map(t=>entry(t)).join("")||empty("Nothing here yet."));
  }else if(id==="Calendar"){
    const schedule=await updates();
    const cursor=calendarDay||new Date().toISOString().slice(0,10);
    body=`<div class="actions">${btn(calendarMine?"Show all":"Following only","calendarFilter","","chip")}</div>
    ${dateGrid(schedule)}<h3 class="rule">Releases from ${esc(cursor)}</h3><div class="panel rule">${calendar(schedule,60,calendarMine,cursor)}</div>`;
  }else{
    const rows=await feed(id==="Alerts"?"replies":id==="Posts"?"mine":"following");
    body=(id==="Alerts"?"<h3>Replies to my posts</h3>":"")+threadRows(rows,30);
    if(id==="Posts")body+=`<h3 class="rule">Drafts on this tab</h3>${recall("drafts").map(d=>btn(d.title||"Untitled draft","draft",d.board,"entry")).join("")}`;
  }
  if(generation!==drawerSerial)return;
  panel.innerHTML=`<div class="line lead"><h2>${esc(id)}</h2>${btn("Close","closeDrawer","","plain")}</div>${body}`;
  panel.hidden=false;
}
const removeDraft=board=>write("drafts",recall("drafts").filter(d=>d.board!==board));
function composer(board,prefix=""){
  const draft=recall("drafts").find(d=>d.board===board&&d.prefix===prefix);
  dialog(prefix||"Start a discussion",`<form id="compose" class="stack" data-board="${esc(board)}" data-prefix="${esc(prefix)}">
    <label>Subject<input name="title" value="${esc(draft?.title)}" maxlength="${120-prefix.length}" required></label>
    <label>Post<textarea required name="body" maxlength="20000">${esc(draft?.body)}</textarea></label>
    <small>One draft per board, saved in this tab. Keep spoilers out of the subject.</small>
    <button class="primary">Publish post</button></form>`);
}
document.addEventListener("input",e=>{
  const f=e.target.form;
  if(f?.id==="compose"){
    const board=f.dataset.board;
    const d={board,prefix:f.dataset.prefix,title:f.elements.title.value,body:f.elements.body.value};
    write("drafts",[d,...recall("drafts").filter(r=>r.board!==board)].slice(0,10));
  }
});
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeDrawer()});
document.addEventListener("change",e=>{
  if(e.target.id==="epScore"){
    const data={key,episode:Number(e.target.dataset.number),score:Number(e.target.value)||null};
    run(async()=>{
      if(!me.handle){e.target.value="";return auth()}
      try{await api("/reader/episode","PUT",data)}finally{await render()}
    });
  }
});
const safeSubject=p=>/^\[Ep\. \d+\]/.test(p.title)?p.title.split("]")[0]+"] Spoiler discussion":p.title||"Untitled";
function manageMenu(){
  dialog("Menu settings",`<form id="menus" class="stack"><small>Choose your tabs and their order. Home and MY stay available.</small>
    ${order.map(p=>`<div class="line"><label class="row"><input type="checkbox" name="${p}" ${hidden.includes(p)?"":"checked"}>${p}</label>
      <div class="actions">${btn("↑","raise",p)}${btn("↓","lower",p)}</div></div>`).join("")}
    <button class="primary">Apply</button></form>`);
}
async function portalAction(a,id){
  if(a==="raise"||a==="lower"){
    const row=$("#menus input[name='"+id+"']").closest(".line");
    if(a==="raise"&&row.previousElementSibling?.classList.contains("line"))row.previousElementSibling.before(row);
    if(a==="lower"&&row.nextElementSibling?.classList.contains("line"))row.nextElementSibling.after(row);
    return true;
  }
  if(a==="menu")manageMenu();
  else if(a==="drawer")await drawer(id);
  else if(a==="closeDrawer")closeDrawer();
  else if(a==="date"||a==="shift"||a==="calendarMode"){
    if(a==="date")calendarDay=id;
    if(a==="calendarMode")calendarMode=id;
    if(a==="shift"){
      const d=calendarDay?new Date(calendarDay+"T00:00:00Z"):new Date();
      if(calendarMode==="month")d.setUTCMonth(d.getUTCMonth()+Number(id),1);
      else d.setUTCDate(d.getUTCDate()+7*Number(id));
      calendarDay=d.toISOString().slice(0,10);
    }
    await drawer("Calendar");
  }
  else if(a==="calendarFilter"){if(!me.handle){closeDrawer();auth();return true}calendarMine=!calendarMine;await drawer("Calendar")}
  else if(a==="groups"&&me.handle){closeDrawer();await groups(id)}
  else if(a==="removeGroupItem"&&me.handle){
    await api("/lists/"+selectedGroup+"/items/remove","POST",{title_key:id});await groups(selectedGroup);await render();
  }else if(a==="draft"&&me.handle){
    closeDrawer();composer(id,recall("drafts").find(d=>d.board===id)?.prefix);
  }else if(a==="episodePost"||a==="guide"){
    if(me.handle)composer(id,a==="guide"?"[Guide] ":`[Ep. ${episodeSelected}] `);else auth();
  }else if(a==="wish"){
    if(!me.handle)auth();
    else{await api("/wishlist/"+enc(key),"POST",{medium:id});toast("Adaptation wish recorded")}
  }else if(a==="news")await go("News",id);
  else if(a==="platform"){term="";filters={platform:id};medium="";offset=0;await go("Plots")}
  else if(a==="stream"){stream=id;await go(page)}
  else if(a==="focus"){focusWork=id;await render()}
  else if(a==="shelf"){shelfTab=id;await render()}
  else if(a==="rank"){rankMode=id;await render()}
  else if(a==="days"){days=id;offset=0;await render()}
  else if(a==="medium"){medium=id;offset=0;await render()}
  else if(a==="plotSort"){plotSort=id;offset=0;await render()}
  else if(a==="group"){group=id;await render()}
  else return researchAction(a,id);
  return true;
}
async function portalSubmit(form,body){
  if(form.id!=="groupAdd")return false;
  if(!body.title)throw Error("Save a title first or choose one outside this group.");
  await api("/lists/"+selectedGroup+"/items","POST",{title_key:body.title,note:cache.get(body.title)?.title.slice(0,500)});
  await groups(selectedGroup);await render();return true;
}

function windowed(r){
  const since=Date.parse(r.rows.at(-1).date)-(period-1)*86400000;
  return {...r,rows:r.rows.filter(x=>Date.parse(x.date)>=since)};
}
function campaign(r){
  const first=r.rows[0],last=r.rows.at(-1);
  const difference=k=>first!==last&&first[k]!=null&&last[k]!=null?last[k]-first[k]:null;
  const delta=difference("subscribers");
  return `<section class="panel"><h2>${esc(r.title)}</h2>
    <small>${r.sample?"Fictional example":"Platform counters"} · ${esc(first.date)} – ${esc(last.date)} UTC</small>
    <div class="rule">${metrics([["View change",fmt(difference("views")),"Views"],["Like change",fmt(difference("likes")),"Likes"],["Net change",fmt(delta),"Subscribers"]])}</div>
    <h3 class="rule">Campaign planning</h3>
    <p class="copy">These changes compare two observations. Releases, platform promotion and other events can affect the same window. Campaign impact is unknown.</p>
    ${delta>0?`<div class="actions rule"><label>Paid conversion %<input type="number" id="conversion" min="0" max="100" step=".1" value="5"></label>
    <label>Monthly price USD<input type="number" id="price" min="0" step=".01" value="6"></label>
    <div><small>Monthly gross scenario</small><b id="scenario" data-delta="${delta}" class="big">$${fmt(Math.round(delta*30)/100)}</b></div></div>
    <small>Net new subscribers × assumed conversion × monthly price, before churn, fees and tax.</small>`:"<small>Requires positive subscriber change between two reported counts.</small>"}
    ${chart(r.rows)}</section>`;
}
function researchBody(){
  const current=windowed(reportData||sample);
  const tools=tabs([["Report","Report & valuation"],["Campaign","Marketing"],["Compare","Compare"],["Library","Library"]],businessTab,"business");
  let view="";
  if(businessTab==="Report")view=analysis(current);
  if(businessTab==="Campaign")view=campaign(current);
  if(businessTab==="Library")view=`<section><h2>Recently opened reports</h2><small>Up to six reports in this session. The archive resets at midnight UTC.</small>
    ${comparisons.map(t=>btn(t.title+" · "+t.rows.at(-1).date,"reopen",t.id,"entry")).join("")}
    ${btn("Night Courier · Fictional example","sample","","entry")}</section>`;
  if(businessTab==="Compare"){
    const rows=comparisons.length?comparisons.map(windowed):[windowed(sample)];
    view=`<section><h2>Compare reports</h2><small>${comparisons.length?"Open another report to add it here.":"Fictional example · Open reports on a paid plan to compare works."} Charts use independent scales. Platforms may define views differently.</small>
      <div class="table rule"><table><thead><tr><th>Work</th><th>Latest UTC</th><th>Views</th><th>Subscribers</th><th>Modelled midpoint</th></tr></thead><tbody>
      ${rows.map(t=>{const last=t.rows.at(-1);return `<tr><td>${esc(t.title)}</td><td>${esc(last.date)}</td><td>${fmt(last.views)}</td><td>${fmt(last.subscribers)}</td><td>${t.model?.valuation?.mid!=null?"$"+fmt(t.model.valuation.mid):"—"}</td></tr>`}).join("")}
      </tbody></table></div><div class="compareGrid">${rows.map(t=>`<div class="panel"><div class="line"><h3>${esc(t.title)}</h3>${t.id?btn("Remove","forget",t.id,"plain"):""}</div>
      <small>Views · ${esc(t.rows[0].date)} to ${esc(t.rows.at(-1).date)}</small>${chart(t.rows)}</div>`).join("")}</div></section>`;
  }
  return tools+`<div class="line lead">${businessTab!=="Library"?chips([["7","7 days"],["30","30 days"],["90","90 days"],["365","Year"]],String(period),"period"):""}
    ${btn("Print / PDF","print","","plain")}</div>`+view;
}
async function researchAction(a,id){
  if(a==="business")businessTab=id;
  else if(a==="period")period=Number(id);
  else if(a==="print"){window.print();return true}
  else if(a==="forget")comparisons=comparisons.filter(t=>t.id!==id);
  else if(a==="reopen"){reportData=comparisons.find(t=>t.id===id);businessTab="Report"}
  else return false;
  await render();return true;
}
render();
