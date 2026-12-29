'use strict';
let shelfMode='All',shelfSort='Recent',shelfView='Covers',activityPeriod='All time',calMode='Week',calMine=false,calKind='All',selectedDate=today(),groupSelection='',shelfColumns=['Platform','Story','My rating','Artwork','Status'];
const shelfTabs=['Taste','Rated','Saved','Reading','Completed','Paused','Skipped','Recent','Collections','Following','Activity','Wishlist'];
function statsPage(user,scope,my=true){
  let pairs=Object.entries(user[scope]||{}).map(([key,n])=>[titleBy(key),n/2]).filter(([t])=>t);
  const rated=pairs.sort((a,b)=>b[1]-a[1]),nums=pairs.map(x=>x[1]),count=nums.length;
  const average=avg(nums),hist=histogram(nums.map(x=>x*2)).histogram;
  const mode=count?Object.entries(hist).sort((a,b)=>b[1]-a[1])[0][0]/2:null;
  const byType=group(pairs.map(x=>x[0]),'format');
  const top=group(pairs.flatMap(([t,n])=>[t.theme,...t.tags].filter(Boolean).map(tag=>({tag,n}))),"tag").map(([tag,r])=>[tag,avg(r.map(x=>x.n)),r.length]).sort((a,b)=>b[1]-a[1]||b[2]-a[2]);
  const weights=nums.reduce((s,x)=>s+(x>=4?1:0),0);
  let name=count<4?'First impressions':average>=4.25?'Enthusiastic reader':average>=3.55?'Generous reader':average>=2.9?'Selective reader':'Tough critic';
  return `<div class="stats">
    <div class="spread wrapRow">${scopeSwitch()}${my?btn('preferences','Taste settings','','ghost'):''}</div>
    ${!count?empty('No '+(scope==='cover'?'artwork':'story')+' ratings yet',my?link('#Discover','Start rating','btn primary'):''):`
      <section class="tasteBox">
        <div class="spread"><h2>${name}</h2><small>${weights} of ${count} rated ★ 4 or higher</small></div>
        ${bars(hist)}
        ${metrics([['Ratings',num(count)],['Average',num(average)],['Median',num(median(nums))],['Most frequent',num(mode)],['Weighted',num((average*count+17.5)/(count+5))]])}
        <div class="row center wrapRow">${byType.map(([n,r])=>`<small>${esc(n)} · ${r.length}</small>`).join('')}</div>
      </section>
      ${rail('Top rated',rated.slice(0,10),([t,n])=>card(t,'★ '+n),my?'#MY/Rated':'')}
      <section>${titleRow('Favorite themes')}<div class="cloud">${top.slice(0,16).map(([tag,n,k])=>link(hash('Plots','All',tag),`<span style="font-size:${Math.min(28,10+n*2.2+Math.log2(k)*3)}px">${esc(tag)}</span>`)).join('')}</div></section>
      <div class="twoCol">${[['Authors','author'],['Illustrators','artist'],['Languages','language'],['Genres','theme']].map(([head,k])=>{
        let groups=group(rated.filter(([t])=>t[k]),([t])=>t[k]).sort((a,b)=>b[1].length-a[1].length);
        return groups.length?`<section>${titleRow(head)}${groups.slice(0,6).map(([name,r])=>`<div class="spread lineItem"><span class="row">${cover(r[0][0],'round')+(['author','artist'].includes(k)?creatorLink(name):esc(name))}</span><small>${star(avg(r.map(x=>x[1])))} · ${r.length} titles</small></div>`).join('')}</section>`:''
      }).join('')}</div>`}
    ${my?rail('Recommended for you',recommend(catalog,scope).slice(0,8),t=>card(t,'',null,t.reason),'#Discover'):''}
  </div>`
}
function profileHead(user,my=false){
  let handle=user.handle;
  let common=Object.keys(user.story||{}).filter(k=>S.story[k]);
  let match=common.length?Math.round(100-100*avg(common.map(k=>Math.abs(S.story[k]-user.story[k])))/9):null;
  return `<div class="profileHead">${face(handle,'big')}<div><h1>${esc(handle)}</h1>
    <small>${my?esc(Object.keys(S.story).length+' stories · '+Object.keys(S.cover).length+' artworks · '+num(Object.values(P.minutes).reduce((a,b)=>a+b,0))+' min read'):num(user.ratings??Object.keys(user.story||{}).length)+' ratings'+(match!=null?' · '+match+'% match on '+common.length+' titles':'')}</small>
    ${user.bio?`<p>${esc(user.bio)}</p>`:''}
  </div>
  <div class="row wrapRow">${my?btn('profileSettings','Edit profile')+ib('settings','sliders','Settings'):btn('followPerson',S.people.includes(handle)?'Following':'Follow',handle,'primary')+(S.people.includes(handle)&&S.followers.includes(handle)?btn('chat',icon('chat')+' Chat',handle):'')}</div></div>`
}
function loginPanel(){return empty('Sign in to keep your library',btn('auth','Sign in','login','primary')+' '+btn('auth','Create account','register'))}
function libraryItems(mode){
  switch(mode){
    case 'Rated':return asWorks(Object.keys(S[ratingMode]).reverse());
    case 'Reading':case 'Completed':case 'Paused':return asWorks(Object.keys(P.progress).filter(k=>P.progress[k]===mode));
    case 'Recent':return asWorks(P.recent);
    case 'Saved':return asWorks([...S.saved].reverse());
    case 'Skipped':return asWorks(S.passed);
    case 'Following':return asWorks(S.follows);
    case 'Wishlist':return asWorks(S.wishes.map(w=>w.key));
    default:return []
  }
}
function shelfResults(mode,rows){
  let shown=rows.filter(t=>shelfMode==='All'||t.format===shelfMode);
  if(shelfSort==='Title')shown.sort((a,b)=>a.title.localeCompare(b.title));
  if(shelfSort==='Top rated')shown.sort((a,b)=>(S[ratingMode][b.id]||0)-(S[ratingMode][a.id]||0));
  if(shelfSort==='Recent'&&mode==='Rated')shown.sort((a,b)=>(P.dates[ratingMode+':'+b.id]||'').localeCompare(P.dates[ratingMode+':'+a.id]||''));
  return `<div class="spread wrapRow shelfTools">
   <div class="row wrapRow">${mode==='Rated'?scopeSwitch():''}${select('shelfMode',['All',...unique(catalog.map(t=>t.format))],shelfMode,'Filter format')}<small>${num(shown.length)} titles</small></div>
   <div class="row">${select('shelfSort',['Recent','Top rated','Title'],shelfSort,'Sort shelf')+ib('shelfView','grid','Cover view','Covers',shelfView==='Covers'?'active':'')+ib('shelfView','list','Table view','Table',shelfView==='Table'?'active':'')}</div></div>
   ${shelfView==='Table'?`<div class="columnSettings"><small>Columns</small>${['Format','Platform','Story','Votes','Posts','My rating','Artwork','Theme','Language','Status','Author'].map(col=>`<label><input type="checkbox" data-change="column" value="${esc(col)}" ${shelfColumns.includes(col)?'checked':''}>${esc(col)}</label>`).join('')}</div>`:''}
   ${!shown.length?empty('No titles in this view',link('#Discover','Find a title','btn')):shelfView==='Covers'?grid(shown,t=>card(t,S[ratingMode][t.id]?'★ '+S[ratingMode][t.id]/2:'',null,mode==='Wishlist'?S.wishes.filter(w=>w.key===t.id).map(w=>w.medium).join(' · '):'')):tableWorks(shown,shelfColumns)}
   ${mode==='Skipped'&&rows.length?btn('revisit','Revisit passes','','more'):''}`
}
changes.shelfMode=v=>{shelfMode=v;return render()};
changes.shelfSort=v=>{shelfSort=v;return render()};
changes.column=v=>{shelfColumns=pick(shelfColumns,v);persist('plotline.columns',shelfColumns);return render()};
actions.shelfView=v=>{shelfView=v;return render()};
function activityView(){
  return `<section>${titleRow('Activity',choices('activityPeriod',['This week','All time'],activityPeriod))}
    ${P.activity.filter(r=>activityPeriod==='All time'||diff(r.date)>=-6).map(r=>`<div class="spread lineItem"><div class="row">${cover(titleBy(r.key),'thumb')}<div>${link(workLink(r.key),esc(titleBy(r.key)?.title||r.key))}<small>${esc(r.kind)} · ${esc(r.detail)}</small></div></div><small>${pretty(r.date,true)}</small></div>`).join('')||empty('No activity yet')}
    </section>`
}
actions.activityPeriod=v=>{activityPeriod=v;return render()};
views.MY=async(mode='Taste')=>{
  if(!connected())return loginPanel();
  if(server){
    const lib=await api('/reader/library');
    Object.assign(S,{followers:lib.followers,people:lib.people,unread:lib.unread,lists:lib.lists})
  }else refreshLocal();
  let content=mode==='Taste'?statsPage(S,ratingMode):mode==='Collections'?collectionView():mode==='Activity'?activityView():shelfResults(mode,libraryItems(mode));
  if(mode==='Following')content=`<div class="tiles">${S.people.map(person=>link(hash('Profile',person),face(person)+esc(person),'row lineItem')).join('')}${S.authors.map(name=>creatorTile(name,catalog.filter(t=>t.author===name))).join('')}</div>`+content;
  return `<div class="wrap library">${profileHead({...S,bio:P.bio},true)}
     ${navtabs(shelfTabs.map(m=>[hash('MY',m),m,m]),mode)}
     ${content}</div>`
};
views.Profile=async handle=>{
  if(handle===self()&&connected())return views.MY();
  let u;
  if(server){u=await api('/reader/people/'+enc(handle));cache(u.works)}
  else{
    const reader=local.profiles.find(p=>p.handle===handle);
    const fake=sampleFans.indexOf(handle);
    if(!reader&&fake<0)return empty('Profile unavailable');
    u={handle,bio:reader?.preferences.bio||'',lists:lists.filter(l=>l.owner===handle),ratings:reader?Object.keys(reader.story).length:8};
    if(!reader)u.story=Object.fromEntries(catalog.filter(t=>(t.sprite+fake)%3===0).slice(0,8).map((t,i)=>[t.id,6+(fake+i)%5]));
    else if(reader.preferences.share)Object.assign(u,{story:reader.story,cover:reader.cover})
  }
  const sets=lists.filter(l=>l.owner===handle);
  return `<div class="wrap library">${profileHead(u)}
    ${u.story?statsPage(u,ratingMode,false):''}
    ${rail('Collections',sets,collectionCard,'','broad')}
    <section>${titleRow('Posts')+forumTable(feed.filter(p=>p.author.name===handle&&!p.author.guest))}</section>
    </div>`
};
actions.followPerson=async handle=>{
 if(!needAccount())return;const enabled=!S.people.includes(handle);
 if(server)await api('/reader/people/'+enc(handle),'PUT',{enabled});
 S.people=pick(S.people,handle);saveLocal();await render();toast(enabled?'Following '+handle:'Unfollowed')
};
actions.profileSettings=()=>{
 if(!needAccount())return;
 dialog('Edit profile',`<form data-form="profile">
  ${field('Bio',`<textarea name="bio" rows="4" maxlength="200">${esc(P.bio)}</textarea>`)}
  <label><input type="checkbox" name="share" ${P.share?'checked':''}> Share my ratings on my profile</label>
  <label><input type="checkbox" name="chat" ${P.chat?'checked':''}> Allow messages from mutual followers</label>
  <button class="primary">Save changes</button></form>`)
};
forms.profile=async d=>{P.bio=d.bio.trim();P.share=!!d.share;P.chat=!!d.chat;await savePrefs();closePop();await render()};
actions.preferences=()=>{
 if(!needAccount())return;
 const values=unique(catalog.flatMap(t=>[t.theme,...t.tags])).sort();
 dialog('Taste settings',`<form data-form="taste">${[['themes','More like this'],['excluded','Hide from suggestions']].map(([n,label])=>`<div><h3>${label}</h3><div class="tags">${values.map(v=>`<label><input type="checkbox" name="${n}" value="${esc(v)}" ${P[n].includes(v)?'checked':''}>${esc(v)}</label>`).join('')}</div></div>`).join('')}<button class="primary">Update suggestions</button></form>`,'wide')
};
forms.taste=async(d,form)=>{let data=new FormData(form);P.excluded=data.getAll('excluded').slice(0,40);P.themes=data.getAll('themes').filter(t=>!P.excluded.includes(t)).slice(0,40);await savePrefs();deck=[];historyStack=[];closePop();await render()};

function collectionView(){
  const ordered=[...S.lists].sort((a,b)=>(P.groups.indexOf(a.id)<0?999:P.groups.indexOf(a.id))-(P.groups.indexOf(b.id)<0?999:P.groups.indexOf(b.id)));
  let selected=ordered.find(l=>l.id===groupSelection)||ordered[0];
  return `<section>${titleRow('Collections',btn('addList','New collection','','primary')+btn('manageLists','Manage'))}
    ${ordered.length?choices('selectGroup',ordered.map(g=>[g.id,g.name+' · '+g.items.length]),selected.id)+
      `<div class="spread"><small>${selected.public?'Public':'Private'}</small>${link(hash('List',selected.id),'Full collection ›','plain')}</div>`+
      shelfResults('Collections',asWorks(selected.items)):
      empty('Create a collection to organize your titles')}
    ${rail('Reader collections',lists.filter(l=>l.items.length&&l.owner!==self()),collectionCard,'#Collections','broad')}</section>`
}
actions.selectGroup=id=>{groupSelection=id;return render()};
views.Collections=()=>`<div class="wrap">${titleRow('Reader collections',btn('addList','New collection','','primary'),1)}
   <div class="tiles">${lists.filter(l=>l.items.length).map(collectionCard).join('')||empty('No public collections yet')}</div></div>`;
async function readList(id){
  let l=S.lists.find(l=>l.id===id)||lists.find(l=>l.id===id);
  if(!l&&server){const res=await api('/lists/'+enc(id));l={...res,items:res.items.map(r=>r.title_key),notes:Object.fromEntries(res.items.map(r=>[r.title_key,r.note]))}}
  if(l&&server){const keys=l.items.filter(k=>!titleBy(k));for(let i=0;i<keys.length;i+=8)await Promise.allSettled(keys.slice(i,i+8).map(getWork))}
  return l
}
views.List=async id=>{
  const l=await readList(id);
  if(!l)return empty('This collection is private or unavailable');
  const mine=S.lists.some(g=>g.id===id);
  return `<div class="wrap">${link('#Collections','‹ Collections','backlink')}
   ${titleRow(esc(l.name),mine?btn('manageLists','Edit collection',id):ib('share','share','Share collection'),1)}
   <div class="muted">${userLink(l.owner)} · ${l.public?'Public':'Private'} · ${l.items.length} titles</div>
   <section>${grid(asWorks(l.items),t=>card(t,'',null,l.notes?.[t.id]))}</section></div>`
};
actions.addList=key=>{
 if(!needAccount())return;
 dialog(key?'Add to collection':'New collection',`<form data-form="list">
   <input type="hidden" name="key" value="${esc(key)}">
   ${key&&S.lists.length?field('Collection',select('listId',S.lists.map(l=>[l.id,l.name]),'','Collection','New collection')):''}
   <div data-newlist>${field('Name','<input name="name" maxlength="120" placeholder="Weekend reads">')}<label><input name="publish" type="checkbox"> Public collection</label></div>
   ${key?field('Note','<input name="note" maxlength="500" placeholder="Optional">'):''}
   <button class="primary">Save</button></form>`)
};
changes.listId=v=>{$('[data-newlist]').hidden=!!v};
async function saveLists(){
 if(server){S.lists=(await api('/reader/library')).lists;lists=await api('/reader/collections')}
 else {saveLocal();refreshLocal()}
}
async function addItem(l,key,note=''){
 if(l.items.includes(key))throw Error('This title is already in the collection');
 if(server)await api('/lists/'+enc(l.id)+'/items','POST',{title_key:key,note});
 l.items.push(key);l.notes||={};l.notes[key]=note
}
forms.list=async d=>{
 let l=S.lists.find(g=>g.id===d.listId);
 if(!l){
   const name=d.name.trim();if(!name)return toast('Choose a name');
   const details={name,public:!!d.publish};
   l={...details,id:server?(await api('/lists','POST',details)).id:uid(),owner:self(),items:[],notes:{}};
   S.lists.unshift(l)
 }
 if(d.key)await addItem(l,d.key,d.note);
 groupSelection=l.id;await saveLists();closePop();await render();toast('Collection saved')
};
let editingList;
actions.manageLists=async id=>{
 if(!needAccount())return;
 if(!S.lists.length)return actions.addList('');
 editingList=S.lists.find(l=>l.id===(id||groupSelection))||S.lists[0];let l=editingList;
 await readList(l.id);
 dialog('Manage collections',`<div class="listAdmin"><div><div class="spread"><h3>Groups</h3>${ib('addList','plus','New group')}</div>
  ${(P.groups.length?unique([...P.groups,...S.lists.map(x=>x.id)]).map(id=>S.lists.find(g=>g.id===id)).filter(Boolean):S.lists).map(g=>`<div class="row">${btn('manageLists',esc(g.name)+' · '+g.items.length,g.id,g.id===l.id?'active':'plain')+btn('groupFirst','↑',g.id,'plain','Move group to top')}</div>`).join('')}</div>
  <div><form data-form="editList"><input required maxlength="120" aria-label="Collection name" name="name" value="${esc(l.name)}">
    <div class="spread"><label><input type="checkbox" name="publish" ${l.public?'checked':''}> Public</label><button>Save name & privacy</button></div></form>
    <div class="row">${select('addListEntry',catalog.filter(t=>!l.items.includes(t.id)).map(t=>[t.id,t.title]),'','Add a title','Add a title')}</div>
    ${l.items.map((k,i)=>`<div class="spread lineItem"><span>${esc(titleBy(k)?.title||k)}</span><div class="row">${i?btn('itemUp','↑',k,'plain','Move title up'):''}${ib('removeItem','close','Remove title',k)}</div></div>`).join('')}
    ${btn('removeList','Delete collection',l.id,'plain rose')}</div></div>`,'wide')
};
actions.groupFirst=async id=>{P.groups=unique([id,...P.groups,...S.lists.map(l=>l.id)]);await savePrefs();await actions.manageLists(editingList.id);await render()};
async function updateList(l,changes){
  if(server)await api('/reader/collections/'+enc(l.id),'PUT',{name:l.name,public:l.public,...changes});
  Object.assign(l,changes);await saveLists();await actions.manageLists(l.id);await render()
}
forms.editList=async d=>{if(!d.name.trim())return toast('Choose a name');await updateList(editingList,{name:d.name.trim(),public:!!d.publish})};
actions.itemUp=async k=>{const a=editingList.items.slice(),i=a.indexOf(k);if(i<1)return;[a[i],a[i-1]]=[a[i-1],a[i]];await updateList(editingList,{items:a})};
changes.addListEntry=async k=>{if(!k)return;await addItem(editingList,k);await saveLists();await actions.manageLists(editingList.id);await render()};
actions.removeItem=async k=>{
 const l=editingList;if(server)await api('/lists/'+enc(l.id)+'/items/remove','POST',{title_key:k});
 l.items=pick(l.items,k,false);delete l.notes[k];await saveLists();await actions.manageLists(l.id);await render()
};
actions.removeList=id=>dialog('Delete this collection?',btn('confirmRemoveList','Delete collection',id,'primary'));
actions.confirmRemoveList=async id=>{
 if(server)await api('/reader/collections/'+enc(id),'DELETE');
 S.lists=S.lists.filter(l=>l.id!==id);P.groups=pick(P.groups,id,false);await savePrefs();await saveLists();closePop();go('#MY/Collections')
};
function releaseRows(rows){
 return rows.map(a=>`<div class="spread lineItem">${link(workLink(a.key),cover(titleBy(a.key),'thumb')+`<div><h3>${esc(titleBy(a.key)?.title||'')}</h3><small>${esc(a.headline)} · ${esc(a.source)}</small></div>`,'row titleLink')}
    <span class="row">${saveBtn(a.key,true)+ib('alert','bell','Toggle release alert',a.key,P.alerts.includes(a.key)?'is-saved':'')}</span></div>`).join('')
}
views.Calendar=(date)=>{
 if(date&&/^\d{4}-\d\d-\d\d$/.test(date)&&!isNaN(+utcDate(date)))selectedDate=date;
 const day=utcDate(selectedDate),month=day.getUTCMonth(),sun=addDays(-day.getUTCDay(),day);
 let first=new Date(Date.UTC(day.getUTCFullYear(),month,1,12));
 const weeks=calMode==='Week'?7:42,start=calMode==='Week'?sun:addDays(-first.getUTCDay(),first);
 const selected=releases().filter(a=>(!calMine||S.alerts?.includes(a.key)||P.alerts.includes(a.key)||S.saved.includes(a.key)||S.follows.includes(a.key))&&(calKind==='All'||titleBy(a.key)?.group===calKind));
 const dated=selected.filter(r=>r.date>=selectedDate&&r.date<addDays(calMode==='Week'?7:31,selectedDate));
 return `<div class="wrap prose calendar">${titleRow('Release calendar',choices('calMode',['Week','Month'],calMode),1)}
   <div class="spread">${choices('calKind',['All','Comics','Novels'],calKind)}${btn('calMine','MY titles','',calMine?'active':'ghost')}</div>
   <section class="pane"><div class="spread">${ib('stepCal','left','Previous','-1')}<h2>${day.toLocaleString('en-US',{month:'long',year:'numeric',timeZone:'UTC'})}</h2>${ib('stepCal','right','Next','1')}</div>
    <div class="calGrid">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=>`<small>${d}</small>`).join('')}
      ${Array.from({length:weeks},(_,i)=>{let d=addDays(i,start);return btn('day',String(Number(d.slice(-2)))+(selected.some(r=>r.date===d)?'<i></i>':''),d,(d===selectedDate?'dayActive':utcDate(d).getUTCMonth()!==month?'shade':'')+(d===today()?' today':''),pretty(d,true))}).join('')}</div></section>
    <div class="spread"><small>From ${pretty(selectedDate,true)}</small>${btn('day','Today',today(),'ghost small')}</div>
    ${group(dated,'date').map(([d,rows])=>`<section>${titleRow(pretty(d),`<small>${nextLabel(d)}</small>`)+releaseRows(rows)}</section>`).join('')||empty('No scheduled releases for this selection')}
    </div>`
};
actions.calMode=v=>{calMode=v;return render()};
actions.calKind=v=>{calKind=v;return render()};
actions.calMine=()=>{if(!needAccount())return;calMine=!calMine;return render()};
actions.day=d=>{selectedDate=d;go(hash('Calendar',d),false)};
actions.stepCal=n=>{const d=utcDate(selectedDate);if(calMode==='Month'){d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+Number(n))}return actions.day(addDays(calMode==='Week'?n*7:0,d))};

function notifications(){
 const following=articles.filter(a=>P.alerts.includes(a.key)||S.follows.includes(a.key)||S.authors.includes(titleBy(a.key)?.author));
 return [
   ...feed.filter(p=>(owned(p)&&p.comment_count>0)||!owned(p)&&(S.follows.includes(p.key)||S.people.includes(p.author.name)))
    .map(p=>({id:'p:'+p.id+':'+p.comment_count,title:p.title,date:p.updated,url:hash('Post',p.id),kind:owned(p)?'Replies':'Forum'})),
   ...following.map(a=>({id:[a.key,a.kind,a.date].join(':'),title:titleBy(a.key)?.title+' · '+a.headline,date:a.date,url:a.kind==='Release'?hash('Calendar',a.date):hash('Article',a.key,a.kind,a.date),kind:a.kind}))
 ].sort((a,b)=>String(b.date).localeCompare(String(a.date)))
}
actions.notifications=async()=>{
 if(!needAccount())return;
 await refreshFeed();const rows=notifications();
 dialog('Notifications',`<div class="spread">${link('#Calendar','Release calendar ›','rose')}${btn('markRead','Mark all read','','plain muted')}</div>
   ${rows.map(r=>link(r.url,`<small>${P.seen.includes(r.id)?'':'● '}${esc(r.kind)} · ${pretty(r.date)}</small><h3>${esc(r.title)}</h3>`,'lineItem')).join('')||empty('No alerts yet. Follow a title or turn on its bell.')}`,'drawer')
};
actions.markRead=async()=>{P.seen=unique([...notifications().map(r=>r.id),...P.seen]).slice(0,1000);await savePrefs();masthead();await actions.notifications()};
actions.chat=async handle=>{
  if(!needAccount())return;
  if(server){const lib=await api('/reader/library');S.people=lib.people;S.followers=lib.followers;S.unread=lib.unread}else refreshLocal();
  const mm=server?await api('/reader/messages'):local.messages.filter(m=>m.sender===self()||m.recipient===self());
  const mutual=S.people.filter(h=>S.followers.includes(h));
  if(!handle){
    const names=unique([...mm.map(m=>m.sender===self()?m.recipient:m.sender),...mutual]);
    return dialog('Chats',`${names.map(n=>btn('chat',face(n)+esc(n)+`<small class="push">${mm.filter(m=>m.sender===n&&!m.seen).length||''}</small>`,n,'lineItem row')).join('')||empty('Chat with readers who follow you back.',btn('findPeople','Find readers'))}
      <p><small>${server?'Messages are shared with the other reader.':'Local profiles on this browser only.'}</small></p>`,'drawer')
  }
  const conversation=mm.filter(m=>m.sender===handle||m.recipient===handle);
  if(server)await api('/reader/messages/'+enc(handle)+'/seen','POST');
  for(let m of conversation)if(m.recipient===self())m.seen=true;
  S.unread=mm.filter(m=>m.recipient===self()&&!m.seen).length;saveLocal();masthead();
  dialog(handle,`<div class="spread">${btn('chat','‹ Inbox','','plain')+userLink(handle)}</div>
   <div class="messages">${conversation.slice().reverse().map(m=>`<div class="${m.sender===self()?'fromMe':''}"><p>${textLines(m.body)}</p><small>${pretty(m.date)}</small></div>`).join('')}</div>
   ${mutual.includes(handle)&&P.chat?`<form data-form="chat"><input type="hidden" name="handle" value="${esc(handle)}"><textarea autofocus required name="body" maxlength="2000" aria-label="Message" placeholder="Message"></textarea><button class="primary">Send</button></form>`:'<small>Chat is limited to mutual followers with messages enabled.</small>'}`,'drawer');
  const container=$('.messages');if(container)container.scrollTop=container.scrollHeight
};
forms.chat=async d=>{
 if(!d.body.trim())return;
 if(server)await api('/reader/messages/'+enc(d.handle),'POST',{body:d.body});
 else{let other=local.profiles.find(p=>p.handle===d.handle);if(!other?.preferences.chat||!other.people.includes(self())||!S.people.includes(d.handle))throw Error('Chat unavailable');
  local.messages.unshift({sender:self(),recipient:d.handle,date:new Date().toISOString(),seen:false,body:d.body.trim()});saveLocal()}
 await actions.chat(d.handle)
};
actions.findPeople=()=>dialog('Find readers',`<form data-form="findPeople" class="inlineSearch"><input name="query" aria-label="Handle" placeholder="Reader handle" minlength="2" maxlength="24" required autofocus><button>Find</button></form><div id="matches">${!server?local.profiles.filter(p=>p.handle!==self()).map(p=>link(hash('Profile',p.handle),esc(p.handle),'lineItem')).join(''):''}</div>`);
forms.findPeople=async d=>{
 const rows=server?await api('/reader/people?q='+enc(d.query)):[...local.profiles.map(u=>u.handle),...sampleFans].filter(h=>h.toLowerCase().startsWith(d.query.toLowerCase()));
 $('#matches').innerHTML=rows.map(n=>link(hash('Profile',n),face(n)+esc(n),'row lineItem')).join('')||empty('No matching readers')
};
function auth(mode='login'){
 if(!server){
   dialog('Local profiles',`<p><small>Fictional catalog. Anyone using this browser can switch profiles. No passwords or shared accounts.</small></p>
    ${local.profiles.map(p=>btn('switchProfile',face(p.handle)+esc(p.handle)+(p.handle===self()?icon('check'):''),p.handle,'row lineItem')).join('')}
    <form data-form="newProfile">${field('New profile','<input name="handle" pattern="[A-Za-z0-9_]{3,24}" maxlength="24" placeholder="Choose a handle" required>')}<button class="primary">Create profile</button></form>`);
   return
 }
 const reg=mode==='register';
 dialog(reg?'Create account':'Sign in',`<form data-form="login">
  <input type="hidden" name="mode" value="${reg?'register':'login'}">
  ${reg?field('Handle','<input required name="handle" minlength="3" pattern="[A-Za-z0-9_]{3,24}" maxlength="24" placeholder="Letters, digits or underscores">'):''}
  ${field('Email','<input required autofocus name="email" type="email" autocomplete="username">')}
  ${field('Password',`<input required type="password" name="password" autocomplete="${reg?'new':'current'}-password" minlength="10" placeholder="At least 10 characters">`)}
  <button class="primary">${reg?'Create account':'Sign in'}</button>
  ${btn('auth',reg?'Sign in instead':'Create account',reg?'login':'register','plain')}</form>`)
}
actions.auth=auth;
async function resetSession(){
  closePop();deck=[];historyStack=[];viewPost='';thread=null;titleData=null;currentBoard=null;
  ratingMode='story';featured=0;groupSelection='';deckFilters={};plotFilters={};forumSearch='';
  resetResearch();await startData();go('#Home')
}
forms.login=async d=>{
  try{const {token}=await api('/auth/'+d.mode,'POST',{handle:d.handle,email:d.email,password:d.password});sessionStorage.setItem('plotline.token',token);await resetSession();toast('Signed in as '+self())}
  catch(e){toast(e.message)}
};
actions.signOut=async()=>{sessionStorage.removeItem('plotline.token');await resetSession()};
forms.newProfile=async d=>{
 if([...local.profiles.map(p=>p.handle),...sampleFans,'constructor','prototype','__proto__'].some(h=>h.toLowerCase()===d.handle.toLowerCase()))return toast('Handle already in use');
 local.profiles.push(fresh(d.handle));await actions.switchProfile(d.handle)
};
actions.switchProfile=async handle=>{local.active=handle;saveLocal();await resetSession();toast('Using '+handle)};
actions.account=()=>{
 if(!connected())return auth();
 dialog(self(),`<div class="menuList">${[['#MY','My profile'],['#MY/Saved','Saved'],['#MY/Recent','Recently viewed'],['#MY/Reading','Reading'],['#MY/Collections','Collections'],['#Forums/Mine','My posts'],['#Forums/Bookmarks','Bookmarks'],['#Calendar','Release calendar'],['#Research','Research']].map(([p,l])=>link(p,l+icon('right',14))).join('')}
   ${btn('findPeople','Find readers')+btn('settings','Settings')}
   ${server?link('#Account','Account & verification')+(S.isAdmin?link('#Admin','Administration'):'')+btn('signOut','Sign out'):btn('auth','Switch local profile')}
   </div>`,'drawer')
};
actions.settings=()=>{
 const menu=P.menu.length?P.menu:tabs;
 dialog('Settings',`<h3>Navigation</h3><form data-form="settings">
   <div class="menuOrder">${unique([...menu,...tabs]).filter(t=>tabs.includes(t)).map(t=>`<div class="spread"><label><input type="checkbox" name="tab" value="${t}" ${menu.includes(t)?'checked':''} ${t==='Home'?'disabled':''}>${t}</label>${t==='Home'?'':btn('moveMenu','↑','','plain','Move '+t+' up')}</div>`).join('')}</div>
   <button class="primary">Save navigation</button></form><div class="menuList">
   ${btn('preferences','Taste settings')+btn('profileSettings','Profile & privacy')+link('#Community','Community rules')+btn('backup','Export my library')}
   ${!server?btn('auth','Local profiles'):link('#Account','Account & verification')}</div>`,'drawer')
};
actions.moveMenu=(_,b)=>{const item=b.closest('.spread'),prev=item.previousElementSibling;if(prev?.previousElementSibling)prev.before(item)};
forms.settings=async(d,form)=>{
 P.menu=unique(['Home',...new FormData(form).getAll('tab')]);await savePrefs();closePop();masthead();toast('Navigation saved')
};
actions.backup=()=>download('plotline-library.json',JSON.stringify({handle:S.handle,story:S.story,artwork:S.cover,reviews:S.reviews,saved:S.saved,reading:P.progress,minutes:P.minutes,lists:S.lists,episodes:S.episodes},null,2),'application/json');
