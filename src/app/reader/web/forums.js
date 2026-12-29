'use strict';
let forumSort='Latest', forumSearch='', currentBoard, thread, replyTo=null, viewPost='';
const postDate=d=>String(d||'').slice(0,10);
const person=a=>a?.guest?esc(a.name)+' · Guest':userLink(a?.name||'Reader');
const owned=p=>!p?.author?.guest&&p?.author?.name===S.handle;
function forumTable(rows){
  if(!rows.length)return empty('No posts in this view.');
  return `<div class="tableScroll posts"><table><thead><tr><th>Title</th><th>Author</th><th aria-label="Upvotes">▲</th><th aria-label="Downvotes">▼</th><th>Views</th><th>Date</th></tr></thead>
    <tbody>${rows.map(p=>`<tr>
    <td>${link(hash('Post',p.id),`${p.is_notice?'<small class="rose">Pinned </small>':''}<span>${esc(p.title)}</span>${p.comment_count?`<small>[${num(p.comment_count)}]</small>`:''}`,'postLink')}</td>
    <td>${person(p.author)}</td><td>${num(p.up||0)}</td><td>${num(p.down||0)}</td><td>${num(p.views||0)}</td><td>${esc(postDate(p.created_at))}</td></tr>`).join('')}</tbody></table></div>`
}
function sortRows(rows){
  return rows.filter(p=>[p.title,p.author?.name,p.work].join(' ').toLowerCase().includes(forumSearch.toLowerCase()))
   .sort((a,b)=>Number(!!b.is_notice)-Number(!!a.is_notice)||(forumSort==='Top'?b.up-a.up:forumSort==='Replies'?b.comment_count-a.comment_count:forumSort==='Views'?b.views-a.views:String(b.created_at).localeCompare(String(a.created_at))))
}
function forumFilters(){
  return `<div class="spread wrapRow forumFilters">
   <form data-form="forumSearch" class="inlineSearch">${icon('search',16)}<input name="q" placeholder="Find a post or author" aria-label="Search discussions" value="${esc(forumSearch)}"><button>Find</button></form>
   <div class="row">${forumSearch?btn('clearForum','Clear','','plain muted'):''}${select('sortPosts',['Latest','Top','Replies','Views'],forumSort,'Sort discussions')}</div></div>`
}
views.Forums=async(mode='Latest')=>{
  let rows;
  if(server){
    const key=({'Following':'following','Mine':'mine','Replies':'replies','Guides':'guides','Popular':'popular'})[mode]||'all';
    rows=await api('/reader/feed?mode='+key+'&limit=200');
    if(key==='all')feed=rows;
    if(mode==='Following')rows=[...new Map([...rows,...feed.filter(p=>S.people.includes(p.author.name))].map(p=>[p.id,p])).values()]
  }else{
    refreshLocal();
    rows=feed.filter(p=>mode==='Following'?S.follows.includes(p.key)||S.people.includes(p.author.name):mode==='Popular'?p.is_concept:mode==='Mine'?owned(p):mode==='Replies'?owned(p)&&p.comments.some(c=>!c.deleted&&!owned(c)):mode==='Guides'?p.title.startsWith('[Guide]'):true)
  }
  if(mode==='Bookmarks')rows=rows.filter(p=>P.bookmarks.includes(p.id));
  return `<div class="wrap forumWrap">${titleRow('Forums',btn('compose',icon('write')+' New post','','primary'),1)}
    ${navtabs(['Latest','Popular','Following','Guides','Mine','Replies','Bookmarks','Boards'].map(m=>[hash('Forums',m),m]),mode)}
    ${mode==='Boards'?`<div class="tiles">${ranked(catalog,'posts').map(t=>link(hash('Board',t.id),cover(t,'thumb')+esc(t.title),'row lineItem')).join('')}</div>`:
      forumFilters()+forumTable(sortRows(rows))+`<div class="row wrapRow footline">${select('jumpBoard',catalog.map(t=>[t.id,t.title]),'','Open board','Choose a title board')+
        (P.draft.title||P.draft.body?btn('resume','Resume draft','','plain'):'')+link('#Community','Community rules','muted')}</div>`}
    </div>`
};
views.Community=()=>`<article class="wrap prose"><h1>Community rules</h1>
  <h2>Discuss the work</h2><p>Critique the story and the art. Respect fellow readers and creators. No harassment, personal information, impersonation or spam.</p>
  <h2>Keep twists under wraps</h2><p>Avoid spoilers in titles. Use the spoiler switch when writing a post or reply. Check each board’s rules before posting.</p>
  <h2>Moderation</h2><p>Use Report on a post or reply. Board moderators can review reports, remove posts and set local rules. Site administrators appoint moderators.</p>
  <h2>Reactions</h2><p>Positive, mixed and negative votes are separate from posts. You can withdraw a reaction on the title page. Research shows aggregate results after ten responses. It does not include private messages or deleted text.</p>
  ${link('#Forums','Back to forums','btn')}</article>`;
async function getBoard(key){
  const t=await getWork(key);
  if(!server)return {id:key,key,name:t.title,editable:local.active===local.profiles[0].handle||local.mods[key]?.includes(self()),rules:local.rules[key]||''};
  const b=await api('/fanboards/by/title/'+enc(key));
  return {...b,key,...await api('/reader/rules/'+enc(b.id))}
}
async function boardView(key,embedded=false,guides=false){
  let board=await getBoard(key);currentBoard=board;
  let rows=server?(await api('/fanboards/'+board.id+'/posts?limit=100')).items:feed.filter(p=>p.key===key);
  if(guides)rows=rows.filter(p=>p.title.startsWith('[Guide]'));
  const t=titleBy(key);
  const contents=`<div class="spread wrapRow heading"><h2>${guides?'Fan guides':link(workLink(key),esc(t.title))}</h2>
    <div class="row wrapRow">${btn('rules','Rules',key,'plain')+((board.editable||S.isAdmin)?btn('moderation','Moderate',key,'ghost'):'')+btn(guides?'guide':'compose',guides?'Write guide':'New post',key,'primary')}</div></div>
   ${forumFilters()+forumTable(sortRows(rows))}`;
  return embedded?contents:`<div class="wrap forumWrap">${link('#Forums','‹ All forums','backlink')}${contents}</div>`
}
views.Board=key=>boardView(key);
actions.clearForum=()=>{forumSearch='';return render()};
changes.sortPosts=v=>{forumSort=v;return render()};
changes.jumpBoard=k=>{if(k){forumSearch='';go(hash('Board',k))}};
forms.forumSearch=d=>{forumSearch=d.q.trim();return render()};
actions.rules=async key=>{
 const b=await getBoard(key);currentBoard=b;
 dialog('Board rules',b.editable?`<form data-form="rules"><textarea name="rules" maxlength="1000" rows="7" placeholder="Add rules for this board">${esc(b.rules)}</textarea><button class="primary">Save rules</button></form>`:
  `<p>${textLines(b.rules||'Please mark spoilers and keep titles spoiler-free.')}</p>${link('#Community','Community rules ›','rose')}`)
};
forms.rules=async d=>{let b=currentBoard;if(server)await api('/reader/rules/'+b.id,'PUT',{rules:d.rules});else{local.rules[b.key]=d.rules;saveLocal()}closePop();toast('Board rules saved')};
function guestFields(nick=true){
  return server&&!S.handle?`${nick?field('Guest name','<input required name="nick" maxlength="20" autocomplete="off">'):''}${field('Guest post password','<input required type="password" name="password" minlength="4" maxlength="128" autocomplete="new-password">')}`:''
}
function compose(key='',prefix='',draft=null,edit=null){
  const target=key||draft?.key||catalog[0]?.id;
  const options=asWorks([target,...catalog.map(t=>t.id)]).map(t=>[t.id,t.title]);
  const body=edit?.body||draft?.body||'';
  dialog(edit?'Edit post':'New post',`<form data-form="compose">
    ${edit?`<input type="hidden" name="edit" value="${esc(edit.id)}">`:field('Board',select('key',options,target,'Title board'))}
    <input name="title" aria-label="Title" placeholder="Title" value="${esc(edit?.title||draft?.title||prefix)}" required maxlength="120" autofocus>
    <textarea name="body" aria-label="Post" rows="7" maxlength="20000" placeholder="What do you think?" required>${esc(body.replace(/^\[Spoiler\]\n/,''))}</textarea>
    <div class="row wrapRow"><label><input type="checkbox" name="spoiler" ${body.startsWith('[Spoiler]')||prefix.startsWith('[Ep.')||draft?.spoiler?'checked':''}> Spoiler</label>
     ${!edit&&((currentBoard?.key===target&&currentBoard?.editable)||S.isAdmin||titleData?.owner&&titleData.work.id===target)?'<label><input name="notice" type="checkbox"> Pin notice</label>':''}
    </div>${guestFields(!edit)}
    <div class="spread">${edit?'':btn('draft','Save draft','','ghost')}<button class="primary">${edit?'Save edit':'Post'}</button></div></form>`,'wide')
}
actions.compose=k=>compose(k);
actions.guide=k=>compose(k,'[Guide] ');
actions.composeEp=k=>compose(k,'[Ep. '+episodeSelected+'] ');
actions.resume=()=>compose('','',P.draft);
actions.editPost=()=>compose(thread.key,'',null,thread);
actions.draft=async()=>{
  if(!needAccount())return;
  const d=Object.fromEntries(new FormData($('form',pop)));P.draft={key:d.key,title:d.title,body:d.body,spoiler:d.spoiler||''};
  await savePrefs();closePop();toast('Draft saved');await render()
};
forms.compose=async d=>{
  if(!d.title.trim()||!d.body.trim())return toast('Add a title and a post');
  const doc={title:d.title.trim(),body:(d.spoiler?'[Spoiler]\n':'')+d.body.trim(),nick:d.nick,password:d.password,notice:!!d.notice};
  let id=d.edit;
  if(server){
    if(id)await api('/posts/'+enc(id),'PATCH',doc);
    else {const b=await getBoard(d.key);id=(await api('/fanboards/'+b.id+'/posts','POST',doc)).id}
  }else if(id){
    const p=local.posts.find(t=>t.id===id);if(!owned(p))throw Error('This post belongs to another reader');
    Object.assign(p,{title:doc.title,body:doc.body})
  }else{
    const board=await getBoard(d.key);id=uid();
    local.posts.unshift({id,key:d.key,title:doc.title,body:doc.body,author:{name:self()},created_at:new Date().toISOString(),views:0,up:0,down:0,comments:[],is_notice:doc.notice&&board.editable});
  }
  if(!d.edit&&P.draft.key===d.key){P.draft={};await savePrefs()}
  saveLocal();await refreshFeed();closePop();viewPost='';go(hash('Post',id))
};
function bodyHTML(body){
  if(body==null)return '<small>Removed</small>';
  return body.startsWith('[Spoiler]\n')?`<details><summary>Show spoiler</summary><p>${textLines(body.slice(10))}</p></details>`:`<p>${textLines(body)}</p>`
}
function reactionRow(item,kind='post'){
  const payload=JSON.stringify([kind,item.id]),mine=owned(item);
  return `<div class="row wrapRow reactions">
   ${btn('up','▲ '+num(item.up||0),payload,'plain','Upvote')+btn('down','▼ '+num(item.down||0),payload,'plain','Downvote')}
   ${kind==='comment'?btn('reply','Reply',item.parent_id||item.id,'plain'):btn('bookmark',P.bookmarks.includes(item.id)?'Bookmarked':'Bookmark',item.id,'plain')}
   ${kind==='post'&&(mine||(!S.handle&&item.author.guest))?btn('editPost','Edit','','plain'):''}
   ${mine||currentBoard?.editable||(!S.handle&&item.author.guest)?btn('removePost','Delete',payload,'plain'):''}
   ${!mine?btn('report','Report',payload,'plain'):''}</div>`
}
function replyItem(c){
  return `<article class="comment ${c.parent_id?'nested':''}"><div class="row">${face(c.author.name)} ${person(c.author)}${c.author.verified_owner?' ✓':''}<small>${pretty(c.created_at,true)}</small></div>${bodyHTML(c.deleted?null:c.body)}${c.deleted?'':reactionRow(c,'comment')}</article>`
}
views.Post=async id=>{
  if(!id)return empty('Discussion unavailable');
  if(server){
    const p=viewPost===id&&thread?.id===id?thread:await api('/posts/'+enc(id));thread={...p,key:p.fanboard.ref};
  }else{
    thread=local.posts.find(p=>p.id===id&&!p.deleted);
    if(!thread)return empty('This post has been removed',link('#Forums','Forums','btn'));
    if(viewPost!==id){thread.views=(thread.views||0)+1;saveLocal();refreshLocal()}
  }
  if(viewPost!==id)replyTo=null;viewPost=id;
  currentBoard=await getBoard(thread.key);
  const p=thread;
  return `<article class="wrap prose discussion">${link(hash('Board',p.key),'‹ '+esc(currentBoard.name),'backlink')}
   <h1>${esc(p.title)}</h1>
   <div class="row wrapRow">${face(p.author.name)}${person(p.author)}${p.author.verified_owner?' ✓':''}<small>${pretty(p.created_at,true)} · ${num(p.views)} views</small>${ib('share','share','Share post','','push')}</div>
   ${bodyHTML(p.body)}${reactionRow(p)}
   <section>${titleRow('Replies · '+p.comments.filter(c=>!c.deleted).length)}
    ${p.comments.filter(c=>!c.parent_id).map(c=>replyItem(c)+p.comments.filter(x=>x.parent_id===c.id).map(replyItem).join('')).join('')}
    <form data-form="reply">${replyTo?btn('reply','Replying to '+esc(p.comments.find(c=>c.id===replyTo)?.author.name)+' ×','','plain'):''}
    <textarea name="body" rows="3" aria-label="Reply" placeholder="Write a reply" required maxlength="5000"></textarea>
    ${guestFields()}<div class="spread"><label><input type="checkbox" name="spoiler">Spoiler</label><button class="primary">Reply</button></div></form>
   </section></article>`
};

async function rerenderPost(){saveLocal();await refreshFeed();await render()}
actions.reply=async id=>{replyTo=id||null;await render();$('textarea[name=body]')?.focus()};
forms.reply=async d=>{
  if(!d.body.trim())return;
  const doc={body:(d.spoiler?'[Spoiler]\n':'')+d.body.trim(),parent_id:replyTo,nick:d.nick,password:d.password};
  const c=server?await api('/posts/'+enc(thread.id)+'/comments','POST',doc):{...doc,id:uid(),author:{name:self()},created_at:new Date().toISOString(),up:0,down:0};
  thread.comments.push(c);replyTo=null;await rerenderPost()
};
const currentItem=(kind,id)=>kind==='post'?thread:thread.comments.find(c=>c.id===id);
async function vote(v,value){
  const [kind,id]=JSON.parse(v),item=currentItem(kind,id);
  if(owned(item))return toast('You can’t vote on your own post');
  if(server)Object.assign(item,await api('/votes','POST',{target_type:kind,target_id:id,value}));
  else{
    item.votes||={};const prior=item.votes[self()];
    if(prior)item[prior===1?'up':'down']--;
    if(prior===value)delete item.votes[self()];else {item.votes[self()]=value;item[value===1?'up':'down']++}
  }
  await rerenderPost()
}
actions.up=v=>vote(v,1);actions.down=v=>vote(v,-1);
actions.bookmark=async id=>{if(!needAccount())return;P.bookmarks=pick(P.bookmarks,id);await savePrefs();await render()};
actions.removePost=v=>dialog('Delete this entry?',`<form data-form="deleteEntry"><input type="hidden" name="target" value="${esc(v)}">${guestFields(false)}<button class="primary">Delete</button></form>`);
forms.deleteEntry=async d=>{
  const [kind,id]=JSON.parse(d.target);
  if(server)await api('/'+kind+'s/'+enc(id)+'/delete','POST',{password:d.password});
  const item=currentItem(kind,id);item.deleted=true;item.body=null;saveLocal();closePop();await refreshFeed();
  if(kind==='post')go(hash('Board',thread.key));else await render()
};
actions.report=v=>dialog('Report',`<form data-form="report"><input type="hidden" name="target" value="${esc(v)}"><textarea name="reason" aria-label="Reason" placeholder="What should moderators review?" required maxlength="500" autofocus></textarea><button class="primary">Submit report</button></form>`);
forms.report=async d=>{
 const [kind,id]=JSON.parse(d.target),row={target_id:id,target_type:kind,reason:d.reason};
 if(server)await api('/reports','POST',row);
 else{if(!local.reports.some(r=>r.target_id===id))local.reports.push({...row,key:thread.key,post:thread.id,excerpt:currentItem(kind,id).title||currentItem(kind,id).body});saveLocal()}
 closePop();toast(server?'Report submitted':'Report saved for local review')
};
actions.moderation=async key=>{
  let b=await getBoard(key);if(!b.editable)return;currentBoard=b;
  let rows=server?await api('/reader/boards/'+b.id+'/reports'):local.reports.filter(r=>r.key===key);
  dialog('Board moderation',`<div class="spread">${esc(b.name)}${btn('rules','Edit rules',key)}</div>
    ${rows.map(r=>`<article class="lineItem"><p>${link(hash('Post',r.post),esc(r.excerpt?.slice(0,150)))}</p><div class="row">${['dismiss','remove'].map(a=>btn('resolve',a==='remove'?'Remove':'Dismiss',JSON.stringify([r.target_type,r.target_id,a]),'small')).join('')}</div></article>`).join('')||empty('No open reports')}
    ${S.isAdmin||!server&&self()===local.profiles[0].handle?`<form data-form="moderator">${field('Moderator handle','<input name="handle" required>')}${select('modAction',['Appoint','Remove'],'Appoint')}<button>Update board team</button></form>`:''}`)
};
actions.resolve=async v=>{
 const [target_type,target_id,action]=JSON.parse(v),key=currentBoard.key;
 if(server)await api('/reader/boards/'+currentBoard.id+'/reports','POST',{target_type,target_id,action});
 else{
   const row=local.reports.find(r=>r.target_id===target_id&&r.key===key);if(!row)return;
   let post=local.posts.find(p=>p.id===row.post);
   if(action==='remove'){const item=target_type==='post'?post:post.comments.find(c=>c.id===target_id);item.deleted=true;item.body=null}
   local.reports=local.reports.filter(r=>r!==row);saveLocal()
 }
 await refreshFeed();await render();await actions.moderation(key)
};
forms.moderator=async d=>{
 const key=currentBoard.key,enabled=d.modAction==='Appoint';
 if(server)await api('/reader/boards/'+currentBoard.id+'/moderators','PUT',{handle:d.handle,enabled});
 else{if(!local.profiles.some(p=>p.handle===d.handle))throw Error('Choose an existing local profile');local.mods[key]=pick(local.mods[key]||[],d.handle,enabled);saveLocal()}
 closePop();toast('Board team updated')
};
