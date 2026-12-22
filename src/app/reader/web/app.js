"use strict";
const $ = s => document.querySelector(s);
const main = $("#main"), modal = $("#modal");
const pages = ["Home","Discover","Plots","Trends","Forums","News","Research","MY"];
const esc = s => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const enc = encodeURIComponent;
const fmt = n => n == null ? "—" : n.toLocaleString("en-US");
const btn = (label,act,id="",css="") => `<button type="button" class="${css}" data-act="${act}" data-id="${esc(id)}">${esc(label)}</button>`;
const link = (page,id="") => "#" + page + (id ? "/"+enc(id) : "");
const storage = {
  get(key){try{return sessionStorage.getItem(key)}catch{return null}},
  set(key,value){try{sessionStorage.setItem(key,value)}catch{}}
};
let token=storage.get("plotline.auth")||"", me, page, key, scope="story", mode="discover";
let filters={}, term="", offset=0, renderId=0, expire, undo, gesture, busy=false;
let hidden=(storage.get("plotline.menu")||"").split(",").filter(Boolean);
const cache=new Map();
function remember(rows){for(const t of rows)cache.set(t.id,t);return rows}
async function api(url,method="GET",body){
  const headers={};
  if(token) headers.Authorization="Bearer "+token;
  if(body) headers["Content-Type"]="application/json";
  const r=await fetch(url,{method,headers,body:body?JSON.stringify(body):undefined,cache:"no-store"});
  if(r.status===204)return;
  const data=await r.json().catch(()=>({}));
  if(!r.ok){
    if(r.status===401 && token){token="";storage.set("plotline.auth","");cache.clear();modal.close();await render()}
    throw Error(data.message||data.detail?.[0]?.msg||"Could not complete that action. Please try again.");
  }
  return data;
}
function toast(message,reverse){
  clearTimeout(expire);undo=reverse;
  $("#notice").innerHTML=esc(message)+(reverse?btn("Undo","undo","","plain"):"");
  expire=setTimeout(()=>{$("#notice").innerHTML="";undo=null},5500);
}
function dialog(title,body){
  modal.innerHTML=`<div class="line"><h2>${esc(title)}</h2>${btn("Close","close","","plain")}</div>${body}<p class="accent" role="alert"></p>`;
  if(!modal.open)modal.showModal();
}
function auth(register=false){
  dialog(register?"Create a free account":"Sign in to Plotline",`<form class="stack" id="auth">
    ${register?'<label>Username<input name="handle" autocomplete="username" pattern="[A-Za-z0-9_]{3,24}" required placeholder="Letters, numbers or underscores"></label>':""}
    <label>Email<input name="email" required type="email" autocomplete="email"></label>
    <label>Password<input name="password" minlength="10" placeholder="At least 10 characters" type="password" autocomplete="${register?"new":"current"}-password" required></label>
    <button class="primary">${register?"Create account":"Sign in"}</button>
    ${btn(register?"I have an account":"Create a free account",register?"login":"register","","plain")}</form>`);
}
function menu(){
  $("#nav").innerHTML=pages.filter(p=>!hidden.includes(p)).map(p=>`<a class="${p===page||p==="Plots"&&page==="Title"?"active":""}" href="#${p}">${p}</a>`).join("")+btn("⚙ Menu","menu","","plain");
  $("#account").innerHTML=me.handle?btn(me.handle+" ▾","account","","plain"):btn("Sign in","login","","primary");
  $("#catalogLabel").textContent=me.sample?"Demo catalog · Fictional titles":"";
  $("#rail").innerHTML='<a href="#Discover"><b>✦</b>Discover</a><a href="#MY/saved"><b>☆</b>Saved</a><a href="#Forums"><b>◌</b>Forums</a><a href="#Research"><b>▥</b>Research</a>';
}
function cover(t){
  const i=t.sprite;
  if(Number.isInteger(i)&&i>=0&&i<9)return `<span aria-hidden="true" class="cover art" style="background-image:url(/assets/covers.webp);background-position:${[.45,50,99.55][i%3]}% ${[.45,50,99.55][Math.floor(i/3)]}%"></span>`;
  const img=/^https:\/\//i.test(t.cover||"")?`<img src="${esc(t.cover)}" alt="" loading="lazy" draggable="false">`:"";
  return `<span class="cover" aria-hidden="true" style="background-color:hsl(${t.title.charCodeAt(0)*11%360} 45% 34%)">${esc(t.title.slice(0,1))}${img}</span>`;
}
document.addEventListener("error",e=>{if(e.target.tagName==="IMG")e.target.remove()},true);
const lead=(title,sub="",right="")=>`<div class="line lead"><div><h1>${esc(title)}</h1><small>${esc(sub)}</small></div>${right}</div>`;
const empty=msg=>`<p class="soft">${esc(msg)}</p>`;
const entry=(t,end="›",sub=t.theme+" · "+t.author)=>`<a class="entry" href="${link("Title",t.id)}">${cover(t)}<span><strong>${esc(t.title)}</strong><small>${esc(sub)}</small></span><b>${esc(end)}</b></a>`;
const shelf=items=>`<div class="shelf">${items.map(t=>`<a class="book" href="${link("Title",t.id)}">${cover(t)}<b class="ellipsis">${esc(t.title)}</b><small>${esc(t.theme)}</small></a>`).join("")}</div>`;
const metrics=items=>`<div class="frame metrics">${items.map(([label,v,sub])=>`<div><small>${esc(label)}</small><div class="big">${esc(v)}</div><small>${esc(sub)}</small></div>`).join("")}</div>`;
const chips=(list,active,action)=>`<div class="chips">${list.map(([val,label])=>btn(label,action,val,"chip "+(val===active?"active":""))).join("")}</div>`;
const scopes=()=>chips([["story","Story"],["cover","Artwork"]],scope,"scope");
const saved=id=>me.saved.includes(id);
const saveBtn=id=>btn(saved(id)?"★ Saved":"☆ Save","save",id,saved(id)?"accent":"");
const trackBtn=id=>btn((me.tracking.includes(id)||me.tracked_aliases?.includes(id))?"Stop tracking":"Track","track",id);
const rowsById=ids=>ids.map(id=>cache.get(id)).filter(Boolean);
function stars(id){
  const n=me[scope][id]||0;
  return `<div class="stars" aria-label="Rate ${scope}">${Array.from({length:10},(_,i)=>`<button class="${i<n?"lit":""}" data-act="rate" data-id="${esc(id)}" data-score="${i+1}" title="${(i+1)/2} stars" aria-label="${(i+1)/2} stars">★</button>`).join("")}<b>${n?n/2+" / 5":""}</b></div>`;
}
function controls(){
  return `<div class="filters">${Object.entries(me.facets).map(([name,values])=>`<select aria-label="${name}" data-filter="${name}"><option value="">All ${name}s</option>${values.map(v=>`<option ${filters[name]===v?"selected":""}>${esc(v)}</option>`).join("")}</select>`).join("")}${btn("Reset","reset")}</div>`;
}
async function catalog(opts={}){
  const r=await api("/reader/catalog?"+new URLSearchParams(opts));
  remember(r.items);return r;
}
function personal(){
  const s=me.stats[scope];
  return `<section><div class="line"><h2>My ratings</h2><a href="#MY">View all ›</a></div>
  <div class="soft rule"><div class="line"><b>${s.count} ${scope==="story"?"stories":"covers"}</b><b class="accent">★ ${s.average??"—"}</b></div>
  <small>${s.count?`Median ${s.median} · Weighted ${s.weighted}`:"Your first rating starts your profile."}</small></div></section>`;
}
async function home(){
  const [picks,releases,boards]=await Promise.all([
    catalog({mode:"discover",scope,limit:12}),catalog({mode:"recent",limit:6}),api("/fanboards?kind=title&limit=5")
  ]);
  const featured=picks.items[0]||releases.items[0];
  if(!featured)return lead("Plotline","Your reading shelf")+empty("No new picks right now.")+btn("Revisit skipped","resetPassed");
  const board=boards.find(b=>b.posts>0);
  const posts=board?(await api("/fanboards/"+board.id+"/posts?limit=4")).items:[];
  const topics=[...new Map(picks.items.map(t=>[t.theme,t])).values()].slice(0,5);
  return `<div class="grid"><div>
    <section class="panel home">
      <div class="topics">${topics.map(t=>`<button class="row" data-act="topic" data-id="${esc(t.theme)}">${cover(t)}<span class="ellipsis">${esc(t.theme)}</span></button>`).join("")}</div>
      <div class="stage">
        <a href="${link("Title",featured.id)}" class="visual" aria-label="${esc(featured.title)}">${cover(featured)}</a>
        <div class="info">
          <div class="line"><span class="tag">${me.stats[scope].count?"Picked for you":"Reader spotlight"}</span><small>${esc(featured.format)}</small></div>
          <div><h1><a href="${link("Title",featured.id)}">${esc(featured.title)} ›</a></h1>
          <small>${esc(featured.author)} · ${esc(featured.theme)} · ${esc(featured.platform)}</small></div>
          <p class="copy">${esc(featured.synopsis.slice(0,190))}${featured.synopsis.length>190?"…":""}</p>
          <div class="actions rule">${btn("Start swiping →","discover",featured.id,"primary")}${saveBtn(featured.id)}</div>
          <a href="${link("Title",featured.id)}" class="accent">Rate or discuss this title ›</a>
        </div>
      </div>
    </section>
    <section><div class="line lead"><h2>From the forums</h2><a href="#Forums">All boards ›</a></div>
    ${posts.length?`<div class="soft"><b>${esc(board.name)}</b>${posts.map(threadLink).join("")}</div>`:
      `<div class="soft"><h3>What made you pick up ${esc(featured.title)}?</h3><small>Share a first impression or ask a question.</small><a class="entry accent" href="${link("Title",featured.id)}">Start a discussion ›</a></div>`}
    </section><section><div class="line lead"><h2>${me.sample?"On the shelf":"Recently added"}</h2><a href="#News">All releases ›</a></div>
    ${releases.items.length?shelf(releases.items):empty("No new releases in the latest window.")}</section></div>
    <aside><section><div class="line"><h2>Next reads</h2><a href="#Discover">Discover ›</a></div>
    ${picks.items.slice(1,6).map(t=>entry(t)).join("")||"<small>Rate more stories for fresh picks.</small>"}</section>
    ${personal()}<section><h2>Following</h2>${rowsById(me.follows).slice(0,4).map(t=>entry(t)).join("")||'<small>Follow a title from its story page.</small>'}</section>
    <section><a class="entry" href="#Research"><span><strong>Plotline Research</strong><small>Explore a fictional report</small></span><b>›</b></a></section></aside></div>`;
}
async function discovery(){
  let items=[], total=0, start=0;
  do {
    const batch=await catalog({...filters,mode,scope,limit:30,offset:start});
    items.push(...batch.items.filter(t=>!advanced.has(t.id)));
    total=batch.total;
    start+=batch.items.length;
    if(!batch.items.length)break;
  }while(!items.length&&start<total);
  if(!items.length&&advanced.size){advanced.clear();return discovery()}
  const [t,...rest]=items;
  return lead(page==="Home"?"Discover your next read":"Discover",me.sample?"Sample catalog · Fictional stories and artwork":"Rate stories you’ve read or judge the artwork separately.",
      chips([["discover","For you"],["random","Random"]],mode,"mode"))+
    `<div class="grid"><div>${controls()}
    ${!t?empty("No unrated matches left. Change filters or revisit skipped works.")+btn("Revisit skipped","resetPassed"):
    `<section class="frame stage"><div class="visual" data-swipe="${esc(t.id)}">${cover(t)}</div>
    <div class="info"><div class="line"><span class="tag">${esc(t.theme)}</span><small>${total} unrated</small></div>
    <div><h1><a href="${link("Title",t.id)}">${esc(t.title)} ›</a></h1><small>${esc(t.author)} · ${esc(t.platform)} · ${esc(t.format)}</small></div>
    <p class="copy">${esc(t.synopsis.slice(0,220))}${t.synopsis.length>220?"…":""}</p>
    <div class="rule"><div class="line"><b>Rate this</b>${scopes()}</div>${stars(t.id)}
    <small>Swipe left to pass or right to save. Neither counts as a rating.</small></div>
    <div class="actions">${btn("← Pass","pass",t.id)}${btn(saved(t.id)?"Saved · Next →":"Save →","next",t.id,"primary")}</div>
    </div></section>`}
    <section><div class="line lead"><h2>More to explore</h2><a href="#Plots">All plots ›</a></div>${shelf(rest.slice(0,6))||""}</section>
    </div><aside><section><h2>${mode==="random"?"In the shuffle":me.stats[scope].count?"More for you":"Up next"}</h2>
    <small>${mode==="random"?"A fresh mix of unrated titles":"Based on your "+scope+" ratings and filters"}</small>
    ${rest.slice(0,5).map(x=>entry(x)).join("")||empty("Try another filter.")}</section>
    ${personal()}<section><h2>Saved for later</h2>${rowsById(me.saved).slice(0,3).map(x=>entry(x)).join("")||'<small>Swipe right to start a reading list.</small>'}</section></aside></div>`;
}
function table(items){
  if(!items.length)return empty("No titles here yet.");
  return `<div class="table"><table><thead><tr><th>Title / creator</th><th>Format</th><th>Language</th><th>Platform</th><th>My story rating</th><th>Library</th></tr></thead>
    <tbody>${items.map(t=>`<tr><td>${entry(t,"")}</td><td>${esc(t.format)}</td><td>${esc(t.language)}</td><td>${esc(t.platform)}</td>
    <td>${me.story[t.id]?"★ "+me.story[t.id]/2:"—"}</td><td>${saveBtn(t.id)}</td></tr>`).join("")}</tbody></table></div>`;
}
async function plots(){
  const {items,total}=await catalog({...filters,q:term,offset,mode:page==="News"?"recent":"catalog"});
  return lead(page==="News"?"New listings":term?`Results for “${term}”`:"All plots",page==="News"?(me.sample?"Sample release shelf":"First observed in the latest 30-day window"):total+" titles")+
    controls()+table(items)+`<div class="actions rule">${offset?btn("Previous","prev"):""}${offset+items.length<total?btn("Next","more"):""}</div>`;
}

const threadLink=p=>`<a class="entry" href="${link("Post",p.id)}"><span><strong>${esc(p.title)}</strong><small>${esc(p.author.name)} · ${esc(p.created_at?.slice(0,10))}</small></span><b>${p.comment_count||0} replies</b></a>`;
async function title(){
  const {work:t,rating,reviews}=await api("/reader/title?key="+enc(key));
  remember([t]);
  const board=await api("/fanboards/by/title/"+enc(key));
  const rules=await api("/reader/rules/"+board.id);
  const {items}=await api("/fanboards/"+board.id+"/posts");
  return lead(t.title,t.author+" · "+t.theme+" · "+t.platform,`<div class="actions">${saveBtn(key)}
    ${btn(me.follows.includes(key)?"Following":"Follow","follow",key)}${btn("Add to list","addList",key)}</div>`)+
    `<div class="grid"><div><section class="frame stage"><div class="visual">${cover(t)}</div><div class="info">
    <div class="line"><span class="tag">${esc(t.format)}</span><small>${esc(t.language)}</small></div>
    <h2>${rating.votes?"★ "+(rating.weighted/2).toFixed(2)+" · "+rating.votes+" story ratings":"No community ratings yet"}</h2>
    <small>Weighted community score · Verified owners excluded</small>
    <p class="copy">${esc(t.synopsis)}</p>
    <div class="rule"><div class="line"><b>My rating</b>${scopes()}</div>${stars(key)}
    ${me[scope][key]?btn("Remove rating","removeRating",key,"plain"):""}
    ${scope==="story"&&me.story[key]?btn("Write or edit review","review",key,"plain accent"):""}</div>
    </div></section>
    <section class="soft"><h2>How did it land?</h2><small>Optional feedback for aggregate research. Stored separately from forum posts, even if a post is removed. Select again to withdraw.</small>
    <div class="actions rule">${["Negative","Mixed","Positive"].map((label,i)=>btn(label,"react",i+1,me.reaction?.[key]===i+1?"chip active":"chip")).join("")}</div></section>
    <section><h2>Reader reviews</h2>${reviews.map(r=>`<article class="post"><b>${esc(r.handle)} · ★ ${r.score/2} ${r.owner?"· Creator":""}</b><p class="copy">${esc(r.review)}</p></article>`).join("")||"<small>Rate the story to leave the first review.</small>"}</section>
    </div><aside><section><div class="line"><h2>Latest discussion</h2>${btn("+ Post","compose",board.id,"plain accent")}</div>
    ${items.map(threadLink).join("")||empty("Start a conversation about this title.")}</section><section><h2>Board guidelines</h2><p class="copy rule" id="boardRules">${esc(rules.rules||"Respect other fans and mark spoilers.")}</p>
    ${rules.editable?btn("Edit guidelines","rules",board.id):""}</section><section>
    <h2>Research</h2><small>Viewership, growth and reader response</small>
    <div class="actions rule">${me.plan==="reader"?'<a href="#Research">See sample report ›</a>':btn("Open report","report",key)}${me.plan==="full"?trackBtn(key):""}</div></section></aside></div>`;
}
async function boards(){
  const groups=(await api("/fanboards?kind=title")).filter(g=>g.posts);
  const popular=page==="Trends";
  const featured=groups.find(g=>g.id===key)||groups[0];
  const r=featured?await api("/fanboards/"+featured.id+"/posts?tab="+(popular?"concept":"all")):null;
  const works=(await catalog({mode:"discover",limit:6})).items;
  return lead(popular?"Reader highlights":"Forums",popular?"Fan picks promoted by community voting":"Find a story and join its discussion",'<a class="accent" href="#Plots">Browse titles ›</a>')+
    `<div class="grid"><div><section><div class="line lead"><h2>${esc(featured?.name||"Choose a story below")}</h2>
    ${featured?btn("+ Start discussion","compose",featured.id,"primary"):""}</div>
    ${r?.items.map(threadLink).join("")||empty(popular?"No promoted posts yet. Vote for your favorites in Forums.":"No discussions yet. Open a story to write the first post.")}
    </section><section><h2 class="lead">Explore more stories</h2>${shelf(works)}</section></div>
    <aside><h2>Active boards</h2>${groups.map(g=>`<a class="entry" href="${link(page,g.id)}"><span class="ellipsis">${esc(g.name)}</span><b>›</b></a>`).join("")||"<small>Boards appear after their first post.</small>"}</aside></div>`;
}
function contribution(p,type){
  const ref=type+"/"+p.id;
  if(p.deleted)return empty("This contribution was removed.");
  return `<article class="post"><b>${esc(p.author.name)} ${p.author.verified_owner?"· Verified creator":""}</b>
    <small>${esc(p.created_at?.slice(0,10))}</small><p class="copy">${esc(p.body)}</p>
    <div class="actions">${btn("↑ "+p.up,"up",ref)}${btn("↓ "+p.down,"down",ref)}
    ${btn("Report","flag",ref,"plain")}${btn("Remove","remove",ref,"plain dim")}</div></article>`;
}
async function thread(){
  const p=await api("/posts/"+enc(key));
  return lead(p.title,p.fanboard.name,`<a href="${link("Title",p.fanboard.ref)}">View title ›</a>`)+
    `<div class="grid"><section>${contribution(p,"post")}<h2 class="rule">Replies</h2>${p.comments.map(c=>contribution(c,"comment")).join("")}
    <form id="reply" class="stack rule"><label>Join in<textarea name="body" required maxlength="2000"></textarea></label><button class="primary">Reply</button></form>
    </section><aside><h2>Community rules</h2><p class="copy rule">Discuss the work, respect other fans and mark spoilers. Authors and board moderators can remove contributions. Report abuse for review.</p></aside></div>`;
}
async function profile(){
  if(!me.handle)return lead("MY","Sign in to see your ratings, lists and recommendations.",btn("Sign in","login","","primary"));
  const s=me.stats[scope],tab=key||"ratings";
  const {lists}=await api("/users/"+enc(me.handle));
  const {items}=await catalog({mode:"discover",scope,limit:6});
  const ids=tab==="ratings"?Object.keys(me[scope]).sort((a,b)=>me[scope][b]-me[scope][a]):["saved","passed","follows"].includes(tab)?me[tab]:[];
  return lead(me.handle,"Your personal reading profile",scopes())+
   `<section>${metrics([["Rated",s.count,scope==="story"?"Stories":"Covers"],["Average",fmt(s.average),"Out of five stars"],["Median",fmt(s.median),"Middle score"],["Weighted",fmt(s.weighted),"Five prior votes at 3.5"],["Four stars or more",s.high==null?"—":s.high+"%","Share of ratings"]])}</section>
   <section class="grid"><div><div class="line lead">${chips([["ratings","My ratings"],["saved","Saved"],["follows","Following"],["passed","Skipped"]],tab,"profile")}
   ${tab==="passed"?btn("Revisit all","resetPassed"):""}</div>
   ${rowsById(ids).map(t=>entry(t,tab==="ratings"?"★ "+me[scope][t.id]/2:"›")).join("")||empty("Open Discover to add your first title.")}
   </div><aside><section><h2>Top picks</h2>${rowsById(s.top).map(t=>entry(t,"★ "+me[scope][t.id]/2)).join("")||"<small>Rate a title to get started.</small>"}</section>
   <section><div class="line"><h2>My lists</h2>${btn("+ New","addList","","plain accent")}</div>
   ${lists.map(l=>`<a class="entry" href="${link("List",l.id)}"><b>${esc(l.name)}</b><small>${l.public?"Public":"Private"}</small></a>`).join("")}</section></aside></section>
   <section><h2 class="lead">Unrated picks for you</h2>${shelf(items)}</section>`;
}
async function listPage(){
  const list=await api("/lists/"+enc(key));
  return lead(list.name,"By "+list.owner+(list.public?" · Public":" · Private"),list.public?btn("Copy link","copy"):"")+
    list.items.map(i=>`<div class="line entry"><a href="${link("Title",i.title_key)}">${esc(cache.get(i.title_key)?.title||i.note||i.title_key)}</a>
    ${me.handle===list.owner?btn("Remove","unlist",i.title_key):""}</div>`).join("")+
    '<div class="rule"><a class="accent" href="#Plots">Add titles from Plots ›</a></div>';
}

const sample={title:"Night Courier",sample:true,cutoff:"2026-09-30",
  rows:[68,72,77,83,86,88,94,99,105,110,118,123,125,132,139,145,156,164,170,173,181,184,189,198,202,210,221,234,242,248].map((v,i)=>({
    date:"2026-09-"+String(i+1).padStart(2,"0"),views:v*1000,likes:68*v,subscribers:15*v,comments:2*v
  })),model:{model:"Fictional 2–4× revenue scenario",revenue_annual:{low:72000,mid:90000,high:108000},valuation:{low:144000,mid:270000,high:432000}},sentiment:{positive:745,mixed:225,negative:80},rating_mix:{high:900,middle:250,low:100}};
function chart(rows){
  const vs=rows.map(r=>r.views).filter(Number.isFinite);
  if(!vs.length)return empty("No view counts reported.");
  const hi=Math.max(...vs),lo=Math.min(...vs),span=hi-lo||1;
  const x=i=>66+i*546/Math.max(rows.length-1,1),y=v=>178-(v-lo)*155/span;
  const points=rows.map((r,i)=>r.views==null?null:[x(i),y(r.views)]).filter(Boolean);
  const line=points.map(p=>p.join(",")).join(" ");
  return `<svg class="chart" viewBox="0 0 630 210" role="img" aria-label="Views across ${rows.length} observations">
    <defs><linearGradient id="shade" x2="0" y2="1"><stop stop-color="#ff5666" stop-opacity=".22"/><stop offset="1" stop-color="#ff5666" stop-opacity="0"/></linearGradient></defs>
    ${[0,1,2,3,4].map(i=>`<path d="M66 ${23+i*38.75}H612" stroke="#e6e8eb"/><text font-size="11" fill="#69717a" text-anchor="end" x="61" y="${27+i*38.75}">${fmt(Math.round(hi-span*i/4))}</text>`).join("")}
    <polygon points="${points[0][0]},178 ${line} ${points.at(-1)[0]},178" fill="url(#shade)"/>
    <polyline points="${line}" fill="none" stroke="#ec2337" stroke-width="2"/>
    <circle cx="${points.at(-1)[0]}" cy="${points.at(-1)[1]}" r="3" fill="#ec2337"/>
    <g font-size="11" fill="#69717a"><text x="66" y="199">${esc(rows[0].date)}</text><text x="612" y="199" text-anchor="end">${esc(rows.at(-1).date)}</text></g></svg>`;
}
function analysis(r){
  const revenue=r.model?.revenue_annual;
  const first=r.rows[0],last=r.rows.at(-1), mix=r.rating_mix, band=r.model?.valuation;
  const growth=first.views&&last.views!=null&&first!==last?((last.views/first.views-1)*100).toFixed(1)+"%":"—";
  return `<section><div class="line lead"><div><h2>${esc(r.title)}</h2>
  <small>${r.sample?"Fictional example":"Platform counters"} · Latest observation ${esc(last.date)} UTC</small></div>
  ${r.id&&me.plan==="full"?trackBtn(r.id):""}</div>
  ${metrics([["Views",fmt(last.views),"Cumulative"],["Change",growth,"First to last reading"],["Likes",fmt(last.likes),"Cumulative"],["Subscribers",fmt(last.subscribers),"Reported by platform"]])}
  </section><section class="panel"><h2>Viewership</h2><small>Latest observation per day · ${r.rows.length} readings</small>${chart(r.rows)}
  <div class="pair rule"><div><h3>Reader response</h3>
  ${mix?`<div class="mix">${[mix.high,mix.middle,mix.low].map((n,i)=>`<span style="flex:${n};background:${["#ef293c","#b9bfc7","#2178ef"][i]}"></span>`).join("")}</div>
    <small>4–5 ★ ${fmt(mix.high)} · 2.5–3.5 ★ ${fmt(mix.middle)} · 0.5–2 ★ ${fmt(mix.low)}</small>`:
    "<small>Requires a current report and at least ten eligible story ratings.</small>"}</div>
  <div><h3>Reader sentiment</h3><small>${r.sentiment?fmt(r.sentiment.positive)+" positive · "+fmt(r.sentiment.mixed)+" mixed · "+fmt(r.sentiment.negative)+" negative":"Available from ten explicit reactions on a current report."}</small></div></div>
  <div class="pair rule"><div><h3>Modelled value</h3><small>${band?"$"+fmt(band.low)+" – $"+fmt(band.high)+" · "+esc(r.model.model):"No valuation estimate available for this snapshot."}</small></div>
  <div><h3>Annual revenue scenario</h3><small>${revenue?"$"+fmt(revenue.low)+" – $"+fmt(revenue.high)+" · Modelled, before costs":"No platform revenue model for this snapshot."}</small></div></div></section>
  ${r.id?"":`<section class="soft"><h2>What would a new subscription be worth?</h2>
    <p class="copy">The launch window added 885 subscribers in the last seven days. A campaign ran during that period. Its incremental impact remains unknown.</p>
    <div class="actions rule"><label>Paid conversion %<input type="number" id="conversion" min="0" max="100" value="5"></label>
    <label>Monthly price USD<input type="number" id="price" min="0" step=".01" value="6"></label>
    <div><small>Monthly gross scenario</small><b id="scenario" class="big">$265.50</b></div></div>
    <small>Illustrative assumptions · Before churn, fees and tax</small></section>`}
  <section><details><summary>Daily observations</summary><div class="table"><table><thead><tr><th>Date</th><th>Views</th><th>Likes</th><th>Subscriptions</th><th>Comments</th></tr></thead><tbody>
    ${r.rows.slice().reverse().map(a=>`<tr><td>${esc(a.date)}</td><td>${fmt(a.views)}</td><td>${fmt(a.likes)}</td><td>${fmt(a.subscribers)}</td><td>${fmt(a.comments)}</td></tr>`).join("")}</tbody></table></div></details></section>`;
}
let reportData=null;
async function research(){
  const full=me.plan==="full",free=me.plan==="reader";
  const items=free?[]:await api("/reader/research-catalog?q="+enc(term));
  return lead("Business research",free?"Explore one fictional report at no charge.":full?"Full access · "+me.tracking.length+" of 100 tracked":"Tasting · "+me.opened.length+"/5 works today · Archive date "+me.cutoff,
    free&&!me.handle?btn("Sign in","login"):btn("View sample","sample"))+
    `<div class="grid"><div>${analysis(reportData||sample)}</div><aside>
    ${free?`<section><h2>Research plans</h2><div class="soft rule"><h3>Tasting</h3><p>Five distinct works per UTC day. Data delayed by one calendar year.</p></div>
    <div class="soft rule"><h3>Full</h3><p>Current and historical reports with up to 100 tracked works.</p></div>
    <small>Access is activated by an administrator. Community features are free for everyone.</small></section>`:
    `<section><h2>Open a report</h2><small>${full?"Latest available data":"Repeat views of one title use one slot."}</small>
    <form class="stack rule" id="reports"><input name="q" placeholder="Find a work" aria-label="Report title" value="${esc(term)}"><button>Search catalog</button></form>
    ${items.map(t=>`<button class="entry" data-act="report" data-id="${esc(t.id)}"><span><strong>${esc(t.title)}</strong><small>${esc(t.id)}</small></span><b>›</b></button>`).join("")||empty("No matches")}
    </section>${full?`<section><h2>Tracking</h2>${me.tracking.map(id=>`<div class="line rule">${btn(cache.get(id)?.title||id,"report",id,"plain")}${btn("Remove","track",id,"plain accent")}</div>`).join("")}</section>`:""}`}
    </aside></div>`;
}
async function render(){
  const generation=++renderId;
  try{
    const [route,ref]=location.hash.slice(1).split("/");
    page=route||"Home";key=decodeURIComponent(ref||"");
    if(page!=="Research")reportData=null;
    const state=await api("/reader");
    if(generation!==renderId)return;
    me=state;remember(state.works);menu();
    if(me.plan==="reader"||reportData?.plan!==me.plan||reportData?.day!==me.cutoff)reportData=null;
    const views={Home:home,Discover:discovery,Plots:plots,News:plots,Title:title,Forums:boards,Trends:boards,Post:thread,MY:profile,List:listPage,Research:research};
    const view=Object.hasOwn(views,page)?views[page]:discovery;
    const html=await (typeof view==="function"?view:discovery)();
    if(generation!==renderId)return;
    main.innerHTML=html;
    document.title="Plotline · "+page;
  }catch(e){
    if(renderId===generation)main.innerHTML=empty(e.message)+btn("Try again","retry")+' <a href="#Home">Home</a>';
  }
}

function go(route,id=""){
  const h=link(route,id);
  if(location.hash===h)return render();
  location.hash=h;
}
async function run(fn){
  if(busy)return;
  busy=true;
  try{await fn()}catch(e){
    if(modal.open)modal.querySelector('[role="alert"]').textContent=e.message;
    else toast(e.message);
  }finally{busy=false}
}
const choice=(kind,id,enabled,score)=>api("/reader/choice","PUT",{key:id,kind,enabled,score});
const voteStory=(id,score,review)=>api("/ratings/"+enc(id),score?"PUT":"DELETE",score?{score,review}:undefined);
async function rate(id,score){
  const what=scope,previous=me[what][id],review=me.reviews?.[id];
  const apply=n=>what==="story"?voteStory(id,n,review):choice("cover",id,!!n,n);
  await apply(score);
  await render();
  toast(score?`${what==="story"?"Story":"Artwork"} rated ${score/2} ★`:"Rating removed",async()=>{await apply(previous);await render()});
}
async function swipe(id,right){
  const wasSaved=saved(id);
  if(right&&!wasSaved)await choice("saved",id,true);
  if(right)advanced.add(id);
  else await choice("passed",id,true);
  await render();
  toast(right?"Saved for later":"Skipped",async()=>{
    if(right){
      advanced.delete(id);
      if(!wasSaved)await choice("saved",id,false);
    }else await choice("passed",id,false);
    await render();
  });
}
async function act(a,id,score){
  if(a==="retry")return render();
  if(a==="close")return modal.close();
  if(a==="register"||a==="login")return auth(a==="register");
  if(a==="account")return dialog(me.handle,`<div class="stack"><a href="#MY">My profile ›</a>${btn("Sign out","logout")}</div>`);
  if(a==="logout"){
    token="";storage.set("plotline.auth","");modal.close();cache.clear();advanced.clear();
    reportData=null;toast("");main.innerHTML="";return go("Home");
  }
  if(a==="menu")return dialog("Navigation",`<form id="menus" class="stack">${pages.slice(1,-1).map(p=>`<label class="row"><input type="checkbox" name="${p}" ${hidden.includes(p)?"":"checked"}>${p}</label>`).join("")}<button class="primary">Apply</button></form>`);
  if(a==="undo"){const f=undo;toast("");if(f)await f();return}
  if(a==="topic"){filters={theme:id};term="";return go("Plots")}
  if(a==="discover"){filters={};mode="discover";advanced.clear();return go("Discover")}
  if(a==="profile")return go("MY",id);
  if(a==="scope"){scope=id;advanced.clear();return render()}
  if(a==="mode"){mode=id;return render()}
  if(a==="reset"){filters={};offset=0;term="";advanced.clear();$("#search").reset();return render()}
  if(a==="prev"||a==="more"){offset+=a==="prev"?-30:30;window.scrollTo(0,0);return render()}
  if(a==="copy"){await navigator.clipboard.writeText(location.href);return toast("List link copied")}
  if(a==="sample"){reportData=null;return render()}
  if(!me.handle)return auth();
  if(a==="rate"||a==="removeRating")return rate(id,a==="rate"?Number(score):null);
  if(a==="rules")return dialog("Edit board guidelines",`<form class="stack" id="rules" data-board="${esc(id)}"><textarea name="rules" maxlength="1000">${esc($("#boardRules").textContent)}</textarea><button class="primary">Save</button></form>`);
  if(a==="react"){
    await choice("reaction",key,me.reaction[key]!==Number(id),Number(id));
    return render();
  }
  if(a==="save"||a==="track"){
    const kind=a==="save"?"saved":"tracking";
    await choice(kind,id,!(me[kind].includes(id)||kind==="tracking"&&me.tracked_aliases?.includes(id)));
  }else if(a==="follow"){
    await api(me.follows.includes(id)?"/follows/remove":"/follows","POST",{target_type:"title",ref:id});
  }else if(a==="pass"||a==="next")return swipe(id,a==="next");
  else if(a==="resetPassed"){
    await api("/reader/revisit","POST");advanced.clear();
  }else if(a==="review"){
    return dialog("Review the story",`<form class="stack" id="review"><label>Public review<textarea maxlength="5000" name="review">${esc(me.reviews?.[id])}</textarea></label><button class="primary">Save review</button></form>`);
  }else if(a==="compose"){
    return dialog("Start a discussion",`<form id="compose" data-board="${esc(id)}" class="stack"><label>Subject<input name="title" required maxlength="120"></label><label>Post<textarea name="body" required maxlength="20000"></textarea></label><button class="primary">Publish post</button></form>`);
  }else if(a==="up"||a==="down"){
    const [target_type,target_id]=id.split("/");
    await api("/votes","POST",{target_type,target_id,value:a==="up"?1:-1});
  }else if(a==="flag"||a==="remove"){
    return dialog(a==="flag"?"Report for moderation":"Remove this contribution?",`<form class="stack" id="${a}" data-ref="${esc(id)}">
    ${a==="flag"?'<label>Reason<textarea required name="reason" maxlength="300"></textarea></label>':"Only the author or a moderator can remove this."}
    <button class="primary">${a==="flag"?"Send report":"Confirm removal"}</button></form>`);
  }else if(a==="addList"){
    const {lists}=await api("/users/"+enc(me.handle));
    return dialog("Reading lists",`<form class="stack" id="lists" data-work="${esc(id)}">
      <label>List<select name="list"><option value="">Create new</option>${id?lists.map(l=>`<option value="${esc(l.id)}">${esc(l.name)}</option>`).join(""):""}</select></label>
      <label>New list name<input name="name" maxlength="120"></label>
      <label class="row"><input type="checkbox" name="publish">Make new list public</label>
      <button class="primary">Save</button></form>`);
  }else if(a==="unlist"){
    await api("/lists/"+enc(key)+"/items/remove","POST",{title_key:id});
  }else if(a==="report"){
    const r=await api("/reader/report","POST",{key:id,days:365});
    reportData={...r,plan:me.plan,day:me.cutoff};window.scrollTo(0,0);return go("Research");
  }
  await render();
}
async function submit(form){
  const body=Object.fromEntries(new FormData(form));
  const id=form.id;
  if(id==="auth"){
    const r=await api("/auth/"+(body.handle?"register":"login"),"POST",body);
    token=r.token;storage.set("plotline.auth",token);
  }else if(id==="menus"){
    hidden=pages.slice(1,-1).filter(p=>!body[p]);
    storage.set("plotline.menu",hidden.join(","));
  }else if(id==="search"||id==="reports"){
    term=body.q.trim();filters={};offset=0;
    if(id==="reports")return render();
    return go("Plots");
  }else if(id==="rules"){
    await api("/reader/rules/"+form.dataset.board,"PUT",body);
  }else if(id==="review"){
    await voteStory(key,me.story[key],body.review);
  }else if(id==="compose"){
    const p=await api("/fanboards/"+form.dataset.board+"/posts","POST",body);
    modal.close();return go("Post",p.id);
  }else if(id==="reply"){
    if(!me.handle)return auth();
    await api("/posts/"+enc(key)+"/comments","POST",body);
  }else if(id==="flag"||id==="remove"){
    const [target_type,target_id]=form.dataset.ref.split("/");
    if(id==="flag"){await api("/reports","POST",{target_type,target_id,reason:body.reason});toast("Report received")}
    else{
      await api("/"+target_type+"s/"+target_id+"/delete","POST");
      if(target_type==="post"){modal.close();return go("Forums")}
    }
  }else if(id==="lists"){
    const work=form.dataset.work;
    const list=body.list||(await api("/lists","POST",{name:body.name,public:!!body.publish})).id;
    if(work)await api("/lists/"+list+"/items","POST",{title_key:work,note:cache.get(work)?.title.slice(0,500)});
    modal.close();return go("List",list);
  }
  modal.close();await render();
}
const advanced=new Set();
document.addEventListener("click",e=>{
  const b=e.target.closest("[data-act]");
  if(b)run(()=>act(b.dataset.act,b.dataset.id,b.dataset.score));
  if(e.target.closest("a"))modal.close();
});
document.addEventListener("submit",e=>{e.preventDefault();run(()=>submit(e.target))});
document.addEventListener("change",e=>{
  if(e.target.dataset.filter){filters[e.target.dataset.filter]=e.target.value;offset=0;render()}
});
document.addEventListener("input",e=>{
  if(["price","conversion"].includes(e.target.id)){
    const p=$("#price"),c=$("#conversion");
    $("#scenario").textContent=p.value&&c.value&&p.checkValidity()&&c.checkValidity()?"$"+fmt(Math.round(885*p.value*c.value)/100):"—";
  }
});
document.addEventListener("pointerdown",e=>{
  const card=e.target.closest("[data-swipe]");
  if(!card||!e.isPrimary)return;
  card.setPointerCapture(e.pointerId);gesture={card,x:e.clientX,y:e.clientY,p:e.pointerId};
});
document.addEventListener("pointermove",e=>{
  if(gesture?.p!==e.pointerId)return;
  const amount=Math.max(-96,Math.min(96,e.clientX-gesture.x));
  if(Math.abs(amount)>8)gesture.card.style.transform="translateX("+amount+"px) rotate("+(amount/22)+"deg)";
});
document.addEventListener("pointercancel",()=>{if(gesture)gesture.card.style.transform="";gesture=null});
document.addEventListener("pointerup",e=>{
  if(!gesture||gesture.p!==e.pointerId)return;
  const {card,x,y}=gesture;gesture=null;card.style.transform="";
  const dx=e.clientX-x;
  if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(e.clientY-y)*1.5)run(()=>act(dx>0?"next":"pass",card.dataset.swipe));
});
document.addEventListener("keydown",e=>{
  if(e.altKey&&e.key.toLowerCase()==="k"){e.preventDefault();$("#search input").focus()}
});
window.addEventListener("hashchange",()=>{modal.close();offset=0;window.scrollTo(0,0);render()});
render();
