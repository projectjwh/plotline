'use strict';
function masthead(){
  const current=page(),section=({Post:'Forums',Board:'Forums',Title:'Plots',Creator:'Plots',Creators:'Plots',Platform:'Plots',Account:'MY',Profile:'MY',List:'MY',Collections:'MY',Article:'News'})[current]||current;
  const menu=P.menu.length?P.menu.filter(t=>tabs.includes(t)):tabs;
  const label=server?(sample?'Demo catalog':''):'Local preview';
  $('#mast').innerHTML=`<div class="top"><div class="mastInner">
    <a class="logo" href="#Home" aria-label="Plotline home">Plotline<span></span></a>
    <div class="searchField">${icon('search',17)}<input type="search" placeholder="Titles, creators, tags" aria-label="Search titles and creators" autocomplete="off" id="search"><kbd>Alt K</kbd><div id="suggest" hidden></div></div>
    <div class="headActions">
     ${label?btn('about',label,'','previewTag'):''}
     ${connected()?btn('account',face(self())+'<span>'+esc(self())+'</span>'+icon('down',14),'','userbtn','My account'):btn('auth','Sign in','login','login')}
     ${ib('chat','chat','Chats','',S.unread?'dot':'')+ib('notifications','bell','Notifications','',notifications().some(r=>!P.seen.includes(r.id))?'dot':'')+ib('posts','write','Posts and drafts')+ib('more','grid','More menus')}
    </div></div></div>
    <div class="nav"><div class="mastInner"><nav aria-label="Main menu">${menu.map(t=>link(hash(t),t,t===section?'active':'')).join('')}</nav>
     <div class="row navTools">${link('#Calendar',icon('calendar',16)+'<span>Calendar</span>','calendarLink')+ib('settings','sliders','Configure menus')}</div></div></div>`;
  const active=$('nav .active');if(active&&active.offsetLeft>active.parentNode.offsetWidth-80)active.parentNode.scrollLeft=active.offsetLeft-120;
  $('#foot').innerHTML=`<div class="spread wrapRow"><div class="row"><span class="logo">Plotline<span></span></span><small>${server?(sample?'Fictional catalog · Server demo':'Reader community'):'Fictional catalog · Saved in this browser'}</small></div>
   <div class="row wrapRow">${link('#Community','Guidelines')+link('#Research','Research')+btn('about','About','','plain')+ib('top','left','Back to top','','up')}</div></div>`
}
let suggestionId=0,queryTimer;
async function suggest(q){
 const id=++suggestionId,box=$('#suggest');
 if(!q.trim()){box.hidden=true;return}
 let rows=matching(catalog,{q}).slice(0,6);
 if(server&&!sample){const hits=await api('/reader/catalog?limit=6&q='+enc(q));cache(hits.items);rows=hits.items}
 if(id!==suggestionId||!box.isConnected)return;
 const names=unique(rows.flatMap(t=>[t.author,t.artist])).filter(n=>n.toLowerCase().includes(q.toLowerCase()));
 box.innerHTML=rows.map(t=>link(workLink(t.id),cover(t,'thumb')+`<div><h3>${esc(t.title)}</h3><small>${esc(t.author)} · ${esc(t.format)}</small></div>`,'row lineItem')).join('')+
 names.map(n=>link(hash('Creator',n),esc(n)+' · Creator','lineItem')).join('')+
 link(hash('Plots','All',q),'All results for “'+esc(q)+'”','lineItem rose');box.hidden=false
}
actions.about=()=>dialog('About Plotline',`<p>Find webcomics and novels, rate the art and story separately, and join a discussion. Reader features are free.</p>
 ${!server?'<p>This GitHub Pages preview uses fictional titles, sample activity and local profiles. Changes stay in this browser. Anyone using this device can see local profiles and messages.</p>':sample?'<p>This server uses a fictional sample catalog and a dedicated demo database. Use test details only.</p>':'<p>Commercial reports require an active plan. Your ratings stay off your public profile unless you share them.</p>'}
 <div class="menuList">${link('#Community','Community rules')+link('#Research','Research example')+btn('backup','Export library')}</div>`);
actions.more=()=>dialog('Explore',`<div class="menuList">${[...tabs,'Calendar','Collections','Creators'].map(p=>link(hash(p),p+icon('right',14))).join('')}${btn('findPeople','Find readers')+btn('settings','Configure menus')+btn('about','About Plotline')}</div>`,'drawer');
actions.posts=()=>dialog('Posts and drafts',`<div class="menuList">${btn('compose',icon('write')+' New post')+(P.draft.title||P.draft.body?btn('resume','Draft · '+esc(P.draft.title||'Untitled')):'')+link('#Forums/Mine','My posts')+link('#Forums/Replies','Replies')+link('#Forums/Bookmarks','Bookmarks')}</div>`,'drawer');
actions.close=closePop;actions.skip=()=>$('#main').focus();actions.top=()=>window.scrollTo({top:0,behavior:'smooth'});
actions.share=async()=>{try{await navigator.clipboard.writeText(location.href);toast('Link copied')}catch{dialog('Share',`<input readonly value="${esc(location.href)}" autofocus>`);$('input',pop).select()}};
actions.claim=key=>{
 if(!server||sample)return actions.about();
 if(!needAccount())return;
 dialog('Verify your role',`<form data-form="claim">
  ${field('Claim',select('claim_type',[['title','Title'],['author','Author'],['publisher','Publisher'],['investor_entity','Investment organization']],'title'))}
  ${field('Title ID, name or organization reference',`<input required name="entity_ref" value="${esc(key)}" maxlength="255">`)}
  ${field('Organization name','<input name="entity_name" maxlength="255">')}
  ${field('Role','<input name="role" maxlength="120">')}
  ${field('Private proof · PDF, JPG or PNG','<input type="file" accept="application/pdf,image/jpeg,image/png" name="files" required multiple>')}
  <button class="primary">Submit for review</button></form>`)
};
forms.claim=async(d,form)=>{await api('/claims','POST',new FormData(form));closePop();await render();toast('Submitted for review')};
views.Account=async()=>{
 if(!server)return views.MY();if(!S.handle)return loginPanel();
 const [me,claims]=await Promise.all([api('/me'),api('/claims/mine')]);
 return `<div class="wrap prose">${titleRow('Account',btn('signOut','Sign out'),1)}
  ${profileHead({...S,bio:P.bio},true)}
  <section>${titleRow('Research',btn('plans','Plans'))}<p>${esc(planLabel())}</p></section>
  <section>${titleRow('Role verification',sample?'':btn('claim','Submit claim'))}
  ${claims.map(c=>`<div class="spread lineItem"><div>${esc(c.entity_name||c.entity_ref)}<small>${esc(c.claim_type)}</small></div><span>${esc(c.status)}</span></div>`).join('')||empty('No claims on file')}
    <small>Active roles · ${esc(me.entitlement.personas.join(', ')||'Reader')}</small></section>
    ${S.isAdmin?link('#Admin','Administration ›','btn'):''}</div>`
};
views.Admin=async()=>{
 if(!server||!S.isAdmin)return empty('Administrator access required');
 const [requests,claims,reports]=await Promise.all([api('/reader/requests'),api('/admin/claims'),api('/admin/reports')]);
 return `<div class="wrap prose"><h1>Administration</h1>
 <section>${titleRow('Research requests')}${requests.map(r=>`<div class="spread lineItem"><div>${esc(r.handle)} · ${esc(r.plan)}<small>${esc(r.purpose)} · ${pretty(r.date)}</small></div><div class="row">${btn('grant','Grant',JSON.stringify([r.user_id,r.plan]))+btn('closeRequest','Dismiss',r.user_id)}</div></div>`).join('')||empty('No pending requests')}</section>
 <section>${titleRow('Ownership claims')}${claims.map(c=>`<div class="lineItem">${esc(c.entity_name||c.entity_ref)} · ${esc(c.claim_type)}<div class="row wrapRow">
  ${(c.doc_keys||[]).map(x=>btn('document','Open proof',JSON.stringify([c.id,x.key||x]))).join('')}
  ${btn('decide','Approve',JSON.stringify([c.id,'approve']))+btn('decide','Reject',JSON.stringify([c.id,'reject']))}</div></div>`).join('')||empty('No claims to review')}</section>
 <section>${titleRow('Open reports')}${reports.map(r=>`<div class="lineItem"><p>${esc(r.excerpt)}</p><div class="row">${['dismiss','remove'].map(a=>btn('adminResolve',a==='dismiss'?'Dismiss':'Remove',JSON.stringify([r.target_type,r.target_id,a]))).join('')}</div></div>`).join('')||empty('No open reports')}</section>
 </div>`
};
actions.grant=v=>{let [user_id,plan]=JSON.parse(v);dialog('Grant '+plan+' access?',btn('grantConfirmed','Confirm access',JSON.stringify([user_id,plan]),'primary'))};
actions.grantConfirmed=async v=>{const [user_id,plan]=JSON.parse(v);await api('/admin/grants','POST',{user_id,plan});closePop();await actions.closeRequest(user_id)};
actions.closeRequest=async id=>{await api('/reader/requests/'+enc(id),'DELETE');await render()};
actions.document=async v=>{
 const [id,key]=JSON.parse(v);
 const r=await fetch('/admin/claims/'+enc(id)+'/documents/'+enc(key),{headers:{Authorization:'Bearer '+sessionStorage.getItem('plotline.token')}});
 if(!r.ok)throw Error('Document unavailable');download('proof-'+String(key).replace(/[^a-z0-9_.-]/gi,''),await r.blob(),'application/octet-stream')
};
actions.decide=async v=>{let [id,decision]=JSON.parse(v);await api('/admin/claims/'+enc(id)+'/decision','POST',{decision});await render()};
actions.adminResolve=async v=>{let [target_type,target_id,action]=JSON.parse(v);await api('/admin/reports/resolve','POST',{target_type,target_id,action});await render()};
let keepPosition=false;
function go(url,top=true){
 closePop();if(location.hash===url)return render(top);
 keepPosition=!top;location.hash=url
}
async function render(top=false){
 const epoch=++navEpoch;let [view,...args]=route();
 if(view!=='Post')viewPost='';
 if(view==='Saved'){view='MY';args=['Saved']}
 if(view==='Library'){view='MY';args=['Collections']}
 if(view==='Forum')view='Forums';
 if(view==='Discover'&&args[0]==='Artwork')ratingMode='cover';
 document.title=(view==='Home'?'Plotline':view+' · Plotline');
 const root=$('#main');root.setAttribute('aria-busy','true');
 const positions=top?[]:$$('.rail, .subtabs, .tableScroll',root).map(row=>[row.scrollLeft,row.scrollTop]);
 try{
   const body=await (views[view]||views.Home)(...args);
   if(epoch!==navEpoch)return;
   masthead();root.innerHTML=body;
   if(view==='Title'&&titleData)document.title=titleData.work.title+' · Plotline';
   if(top)window.scrollTo(0,0);
   else $$('.rail, .subtabs, .tableScroll',root).forEach((el,i)=>{if(positions[i]){el.scrollLeft=positions[i][0];el.scrollTop=positions[i][1]}});
   const active=$('.subtabs .active',root);if(active&&active.offsetLeft>active.parentNode.clientWidth)active.parentNode.scrollLeft=active.offsetLeft-110;
   if(top&&view==='Title'&&args[1]&&args[1]!=='Overview')$('.subtabs')?.scrollIntoView({block:'start'});
   if(top&&view==='MY'&&args[0])$('.subtabs')?.scrollIntoView({block:'start'})
 }catch(err){
   if(epoch!==navEpoch)return;
   masthead();root.innerHTML=empty(err.message,link('#Home','Home','btn')+btn('retry','Retry'));
   if(err.status===401)fail(err)
 }finally{if(epoch===navEpoch)root.removeAttribute('aria-busy')}
}
async function boot(){
 try{await startData();shelfColumns=storage('plotline.columns',shelfColumns);await render(true)}
 catch(e){$('#main').innerHTML=empty(e.message,btn('retry','Try again'))}
}
actions.retry=boot;
let running=false;
async function run(fn){
 if(running)return;
 running=true;try{await fn()}catch(e){fail(e)}finally{running=false}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]'),linkEl=e.target.closest('a[href^="#"]');
 if(!e.target.closest('.searchField')&&$('#suggest'))$('#suggest').hidden=true;
 if(b){e.preventDefault();const fn=actions[b.dataset.act];if(fn)run(()=>fn(b.dataset.value||'',b));return}
 if(linkEl&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey){e.preventDefault();go(linkEl.getAttribute('href'));return}
 if(e.target===pop){const r=pop.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closePop()}
});
document.addEventListener('submit',e=>{
 const f=e.target;if(!f.dataset.form)return;e.preventDefault();
 run(async()=>{const button=$('button:not([type=button])',f);if(button)button.disabled=true;
   try{await forms[f.dataset.form](Object.fromEntries(new FormData(f)),f)}finally{if(button)button.disabled=false}})
});
document.addEventListener('change',e=>{
 const el=e.target,fn=changes[el.dataset.change];
 if(fn)run(()=>fn(el.value,el))
});
document.addEventListener('input',e=>{
 if(e.target.id==='search'){clearTimeout(queryTimer);queryTimer=setTimeout(()=>suggest(e.target.value).catch(fail),120)}
});
document.addEventListener('keydown',e=>{
 if(pop.open)return;
 if(e.altKey&&e.key.toLowerCase()==='k'){e.preventDefault();$('#search')?.focus();return}
 if(e.target.id==='search'){
   if(e.key==='Escape'){$('#suggest').hidden=true;e.target.blur()}
   if(e.key==='Enter'){e.preventDefault();go(hash('Plots','All',e.target.value.trim()))}
   if(e.key==='ArrowDown')$('#suggest a')?.focus();
   return
 }
 if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.metaKey||e.altKey||e.ctrlKey||e.shiftKey)return;
 if(page()==='Discover'&&deck.length&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();run(()=>advance(e.key==='ArrowLeft'?'passed':'saved'))}
 if(page()==='Home'&&['ArrowLeft','ArrowRight'].includes(e.key))stepHero(e.key==='ArrowLeft'?-1:1)
});
let pointer=null;
document.addEventListener('pointerdown',e=>{
 const el=e.target.closest('.swipeZone,.spotlight');if(!el||e.target.closest('button,a')||!e.isPrimary)return;
 pointer={el,x:e.clientX,y:e.clientY,id:e.pointerId};el.setPointerCapture(e.pointerId)
});
document.addEventListener('pointermove',e=>{
 if(pointer?.id!==e.pointerId||!pointer.el.matches('.swipeZone'))return;
 const dx=e.clientX-pointer.x,el=pointer.el;el.style.transform='translateX('+dx+'px) rotate('+dx/22+'deg)';
 $('.gesture',el).textContent=Math.abs(dx)>38?(dx>0?'Save':'Pass'):''
});
function releaseGesture(e){
 if(pointer?.id!==e.pointerId)return;
 const {el,x,y}=pointer;pointer=null;const dx=e.clientX-x;
 el.style.transform='';if($('.gesture',el))$('.gesture',el).textContent='';
 if(e.type==='pointercancel'||Math.abs(dx)<60||Math.abs(dx)<Math.abs(e.clientY-y))return;
 if(el.matches('.swipeZone'))run(()=>advance(dx>0?'saved':'passed'));else stepHero(dx<0?1:-1)
}
document.addEventListener('pointerup',releaseGesture);document.addEventListener('pointercancel',releaseGesture);
document.addEventListener('pointerover',e=>{const el=e.target.closest('.targets button');if(el)el.closest('.stars').style.setProperty('--hover',(JSON.parse(el.dataset.value)[2]*10)+'%')});
document.addEventListener('pointerout',e=>{const el=e.target.closest('.targets button');if(el)el.closest('.stars').style.removeProperty('--hover')});
window.addEventListener('hashchange',()=>{closePop();render(!keepPosition);keepPosition=false});
window.addEventListener('storage',e=>{if(!server&&e.key===DB&&!running&&!pop.open){let next=storage(DB,null);if(next&&next.active===self()){local=next;refreshLocal();render()}}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&page()==='Research')render()});
boot();
