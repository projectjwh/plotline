'use strict';
let titleData,episodeSelected=null;
const opening=[
  'At 11:55, the clocks on seven apartment blocks blinked in unison and went back to 11:50. Mira pedaled faster. A voice on the radio said, “Courier seventeen. Are you still carrying my letter?”\n\nShe stopped under the last bridge. The sender’s address was the station her father had demolished the year she was born.',
  'A note slipped out of the sleeve. “I owe you a song,” it said. Below the line, in tiny pencil, was the exact time the sun would reach the record-shop window.',
  'The trees began to whisper just before the queen took off her crown. Last year they took the color of her mother’s eyes. This time, someone in the crowd had taught them to speak.',
  'She knew the voice coming through the receiver because it was her own. She knew the date was wrong because she could see all nine moons.',
  'The black cat waited for the archivist to turn the key. On the other side of the door the kitchen still smelled of her grandmother’s bread.',
  'He counted the banners again. Eleven. The snow kept filling in the footprints of the men who had carried them.',
  'Every envelope had a date written in green. At the bottom of the pile, a letter from the following summer was still wet.',
  'The second hand slowed. In the window behind him, a woman stepped out of a photograph and opened her umbrella.',
  'The prince read the stars by looking down. A whole constellation had disappeared beneath the fishing boats.',
  'The start lights turned red. In the glass of her visor, Yuna saw her sister’s number in the lane behind her.',
  'The first apology was addressed to a lemon tree. He began to read aloud, with no one on the path but a sleeping dog.',
  'The singer fastened the fox mask. Across the courtyard another woman made the same careful gesture.',
  'The library was almost dark when the diver heard the first page turn.',
  'He played the first half of the duet to an empty pier. A violin on the hill answered.',
  'The dragon sneezed. For the first time in six weeks, one perfect bun came out of the oven.',
  'The commuter tapped a ticket against the gate. Five miles away, the same gate opened.',
  'At noon the light ran out. That was when she saw the second key.',
  'The groundskeeper agreed to one more inning. By then the stands were full.',
  'The caller asked him to play the same song he would play tomorrow.',
  'She unrolled the map over a bicycle seat. One tree had been marked with both of their initials.',
  'Each feather was heavier than the last. The guard climbed the tower anyway.',
  'His first customer called him by a name he had buried with his father.',
  '“How much butter?” he asked. The baker held up her hands to show him how cold they were.',
  'The paper bird turned east instead of west. For once, she decided to follow.',
  'The ink dried before the king finished speaking. In the other diary, the words had yet to appear.',
  'On the last night before the show, she found a single scarlet thread running through every dress.',
  'The gauge said they had twelve minutes. The stars outside the cabin had already aged a hundred years.'
];
async function detailData(key){
  if(server){
    const d=await api('/reader/title?key='+enc(key));cache([d.work,...d.editions,...d.related]);
    d.work=titleBy(key);d.work.stars=d.rating.weighted?d.rating.weighted/2:null;d.work.votes=d.rating.votes;return d
  }
  const work=await getWork(key),i=work.sprite,scores={},episodes=Array.from({length:42-i},(_,j)=>42-i-j);
  for(const episode of episodes){
    const voted=local.profiles.flatMap(u=>u.episodes.filter(r=>r.key===key&&r.episode===episode).map(x=>x.score));
    const own=S.episodes.find(r=>r.key===key&&r.episode===episode)?.score;
    const counts=[8,9,6+episode%5,...voted];scores[episode]={own,stars:avg(counts)/2,votes:counts.length}
  }
  const reviews=local.profiles.filter(u=>u.reviews[key]).map(u=>({handle:u.handle,score:u.story[key],review:u.reviews[key],updated_at:u.preferences.dates['story:'+key]}));
  reviews.push({handle:sampleFans[(i+3)%9],score:9,review:['The shadows in the first scene tell a second story. I had to go back to the opening panel.','I came for the premise and stayed for the quiet moments between chapters.','It takes its time with the setting, then makes every detail matter.'][i%3],updated_at:addDays(-2)});
  return {work,episodes,scores,rating:histogram(sampleScores(work)),artwork:histogram(sampleScores(work,'cover')),reviews,
    activity:Array.from({length:14},(_,n)=>({date:addDays(-n),votes:4+(i+n*3)%12,stars:(7+(i*2+n*7)%4)/2})),
    related:catalog.filter(b=>b.id!==key&&(b.theme===work.theme||b.author===work.author||b.tags.some(tag=>work.tags.includes(tag)))).slice(0,8),editions:[],
    updates:articles.filter(a=>a.key===key),wishes:Object.fromEntries(['anime','drama','film','game'].map((m,n)=>[m,4+(i*2+n*7)%13+local.profiles.filter(u=>u.wishes.some(w=>w.key===key&&w.medium===m)).length]))}
}
const textLines=s=>esc(s).replaceAll('\n','<br>');
const creatorLink=name=>link(hash('Creator',name),esc(name));
const userLink=name=>link(hash('Profile',name),esc(name));
function publicReviews(d){
  const key=d.work.id;
  return `<section>${titleRow('Reviews',btn('review',S.reviews[key]?'Edit review':'Write review',key,'small'))}
    ${d.reviews.length?`<div class="tiles reviews">${d.reviews.map(r=>`<article><div class="row">${face(r.handle)}<div>${userLink(r.handle)} ${r.owner?'✓':''}<small>${pretty(r.updated_at)}</small></div><span class="push">${star(r.score/2)}</span></div><p>${textLines(r.review)}</p></article>`).join('')}</div>`:empty('No reviews yet')}</section>`
}
function ratingStrip(d){
  const t=d.work,k=t.id,mode=ratingMode,guess=affinities(t,mode).prediction,summary=mode==='cover'?d.artwork:d.rating;
  return `<div class="ratingStrip">
    ${cover(t,'detailCover')}
    <div class="scoreMain">
      ${scopeSwitch()}
      <div class="scoreLine">
        <div><strong>${summary.votes?(summary.weighted/2).toFixed(1):'—'}</strong><small>${num(summary.votes)} ratings</small></div>
        ${guess?`<div class="rose"><strong>${guess.toFixed(1)}</strong><small>Predicted</small></div>`:''}
        ${stars(k,mode,S[mode][k])}
      </div>
      <div class="row wrapRow">
      ${select('progress',['Reading','Paused','Completed'],P.progress[k]||'','Reading status','Set status')}
      ${btn('addList',icon('plus',15)+' Collection',k,'small')+btn('review',icon('write',15)+' Review',k,'small')}
      ${ib('alert','bell',P.alerts.includes(k)?'Disable alerts':'Enable alerts',k,P.alerts.includes(k)?'is-saved':'')+ib('share','share','Share title')}
      </div>
    </div></div>`
}
const factsTable=rows=>`<dl class="factsTable">${rows.filter(([,x])=>x).map(([label,val])=>`<div><dt>${esc(label)}</dt><dd>${val}</dd></div>`).join('')}</dl>`;
function credits(d){
  const t=d.work,external=safeUrl(t.url);
  return `<section>${titleRow('Creators & editions')}
    ${factsTable([['Story',creatorLink(t.author)],['Artwork',t.artist?creatorLink(t.artist):''],['Publisher',esc(t.publisher)],['Format',esc(t.format)],['Language',esc(t.language)],['Platform',link(hash('Platform',t.platform),esc(t.platform))],['Status',esc(t.status)],['First published',esc(t.year)],['Episodes',d.episodes.length?num(d.episodes.length):'']])}
    <div class="row wrapRow">${sample?btn('excerpt',icon('read')+' Read opening',t.id):external?`<a class="btn" href="${esc(external)}" rel="noopener noreferrer" target="_blank">Open on ${esc(t.platform)} ↗</a>`:''}
    ${btn('followAuthor',S.authors.includes(t.author)?'Following creator':'Follow creator',t.author)}
    ${server&&!sample?btn('claim','Claim this work',t.id,'plain muted'):''}</div>
    ${d.editions.length?rail('Other editions',d.editions):''}</section>`
}
function overview(d){
  const t=d.work,k=t.id,next=releases().find(a=>a.key===k),sets=lists.filter(l=>l.items.includes(k));
  return `<section class="intro">
    <div class="row wrapRow">${[t.theme,...t.tags].map(tag=>link(hash('Plots','All',tag),'#'+esc(tag),'chip')).join('')}</div>
    <div class="spread wrapRow"><span>${creatorLink(t.author)} · ${esc(t.platform)}</span>
    ${next?link(hash('Calendar',next.date),icon('calendar')+' '+esc(next.headline)+' · '+pretty(next.date),'btn small'):esc(t.status)}</div>
    <div class="row wrapRow">${sample?btn('excerpt',icon('read')+' Read opening',k,'primary'):safeUrl(t.url)?`<a class="btn primary" href="${esc(safeUrl(t.url))}" target="_blank" rel="noopener noreferrer">Read on ${esc(t.platform)} ↗</a>`:''}
      ${btn('followAuthor',S.authors.includes(t.author)?'Following creator':'Follow creator',t.author,'ghost')+btn('logTime','Log reading',k,'ghost')}</div>
  </section>
  <section>${titleRow('Your reaction',btn('reactionInfo','How it’s used','','plain muted'))}<div class="row wrapRow">
   ${['Negative','Mixed','Positive'].map((s,i)=>btn('reaction',s,i+1,S.reaction[k]===i+1?'active':'')).join('')}</div></section>
  ${publicReviews(d)}
  <section>${titleRow(link(hash('Board',k),'Latest discussions'+icon('right')),btn('compose','New post',k,'small'))}
  ${forumTable(feed.filter(p=>p.key===k).slice(0,6))}</section>
  <section>${titleRow('Which adaptation would you like?')}<div class="row wrapRow">
    ${['Anime','Drama','Film','Game'].map(m=>btn('wish',m+' · '+num(d.wishes[m.toLowerCase()]||0),m.toLowerCase(),S.wishes.some(w=>w.key===k&&w.medium===m.toLowerCase())?'active':'')).join('')}</div></section>
  ${rail('More like this',d.related)}${rail('Collected by readers',sets,collectionCard,'#Collections','broad')}`
}
function episodeView(d,n){
  const k=d.work.id,items=d.episodes;
  if(!items.length)return empty('Episode information is unavailable for this edition.');
  const e=items.includes(Number(n))?Number(n):items[0];episodeSelected=e;
  const score=d.scores[e]||{};
  return `<section>${titleRow('Episode '+e,select('episode',items.map(i=>[i,'Episode '+i]),e,'Choose an episode'))}
    <div class="spread wrapRow"><div>${star(score.stars)} <small>${num(score.votes||0)} ratings</small></div>
    ${stars(k,'episode',score.own,'episodeRate')}</div>
    <div class="spread heading"><h3>Episode discussion</h3>${btn('composeEp','New post',k,'small')}</div>
    ${forumTable(feed.filter(p=>p.key===k&&p.title.startsWith('[Ep. '+e+']')))}
    <div class="tableScroll"><table><thead><tr><th>Episode</th><th>Readers</th><th>Ratings</th><th>Mine</th></tr></thead><tbody>${items.map(i=>`<tr class="${i===e?'selected':''}"><td>${link(hash('Title',k,'Episodes',i),'Episode '+i+' ›')}</td><td>${star(d.scores[i]?.stars)}</td><td>${num(d.scores[i]?.votes||0)}</td><td>${d.scores[i]?.own?star(d.scores[i].own/2):'—'}</td></tr>`).join('')}</tbody></table></div>
    </section>`
}
function historyView(d){
  let data=[...(d.activity||[])].reverse();
  return `<section>${titleRow('Story rating history')}
    ${data.length?lineChart(data,'stars','Daily average',true)+
    `<div class="tableScroll"><table><thead><tr><th>Date</th><th>Story</th><th>Ratings</th></tr></thead><tbody>${d.activity.map(r=>`<tr><td>${pretty(r.date,true)}</td><td>${star(r.stars)}</td><td>${num(r.votes)}</td></tr>`).join('')}</tbody></table></div>`:empty('No reader ratings yet')}
    <small>Ratings grouped by their latest edit date, UTC.</small></section>`
}
function audience(d){
  return `<div class="twoCol">${[['Story',d.rating],['Artwork',d.artwork]].map(([label,r])=>`<section class="pane">${titleRow(label)}${bars(r.histogram)}${metrics([['Average',r.votes?num(r.mean/2):'—'],['Total',num(r.votes)],['Score',r.votes?num(r.weighted/2):'—']])}</section>`).join('')}</div>${publicReviews(d)}`
}
views.Title=async(raw,tab='Overview',n)=>{
  const key=/^\d+$/.test(raw)&&sample?'demo-'+raw:raw;
  const d=await detailData(key);titleData=d;
  if(P.recent[0]!==key){P.recent=[key,...P.recent.filter(x=>x!==key)].slice(0,60);await savePrefs()}
  const panes={Overview:()=>overview(d),Episodes:()=>episodeView(d,n),Ratings:()=>audience(d),History:()=>historyView(d),Forums:()=>boardView(key,true),'Fan guides':()=>boardView(key,true,true),Credits:()=>credits(d),News:()=>d.updates.length?d.updates.map(articleRow).join(''):empty('No news yet'),Research:()=>researchGate(key)};
  return `${feature(d.work,false)}<div class="wrap detail">${ratingStrip(d)}
     ${navtabs(Object.keys(panes).map(k=>[workLink(key,k),k]),tab)}
     ${await (Object.hasOwn(panes,tab)?panes[tab]():panes.Overview())}</div>`
};

actions.excerpt=async key=>{
  const t=await getWork(key);if(!sample||!opening[t.sprite])return;
  dialog(t.title,`<div class="excerpt"><div class="landscape">${cover(t)}</div><small>Opening · ${esc(t.author)}</small>
    <p class="reading">${textLines(opening[t.sprite])}</p>
    <div class="row">${btn('reading','Mark as reading',key,'primary')+btn('logTime','Log reading',key)}</div></div>`)
};
actions.rate=async v=>{let [key,mode,n]=JSON.parse(v);if(await setScore(key,mode,n)){deck=[];await render();toast(n?'Saved · ★ '+n/2:'Rating cleared')}};
actions.review=key=>{
  if(!needAccount())return;
  dialog('Review '+(titleBy(key)?.title||''),`<form data-form="review"><input type="hidden" name="key" value="${esc(key)}">
   ${field('Story',select('reviewScore',Array.from({length:10},(_,i)=>[10-i,'★ '+(10-i)/2]),S.story[key]||'','Story rating','Choose a rating').replace('<select','<select required'))}
   <textarea name="review" maxlength="5000" rows="5" placeholder="Your review" aria-label="Your review" autofocus>${esc(S.reviews[key])}</textarea>
   <button class="primary">Save review</button></form>`)
};
forms.review=async d=>{if(!d.reviewScore)return toast('Choose a story rating');if(await setScore(d.key,'story',+d.reviewScore,d.review.trim())){closePop();await render();toast('Review saved')}};
changes.episode=n=>go(hash('Title',titleData.work.id,'Episodes',n));
actions.episodeRate=async v=>{
  if(!needAccount())return;let [key,,n]=JSON.parse(v),episode=episodeSelected;
  if(server)await api('/reader/episode','PUT',{key,episode,score:n||null});
  S.episodes=S.episodes.filter(r=>r.key!==key||r.episode!==episode);
  if(n)S.episodes.push({key,episode,score:n});
  await activity('Episode '+episode,key,n?'★ '+n/2:'Cleared');await render()
};
actions.reactionInfo=()=>dialog('Your reaction',`<p>Only your latest choice counts. Select it again to remove it. Researchers can see a breakdown once at least ten readers respond. Your profile and posts stay separate.</p>`);
actions.reaction=async n=>{const k=titleData.work.id;if(await choice('reaction',k,S.reaction[k]!==+n,+n)){await render();toast(S.reaction[k]?'Reaction saved':'Reaction removed')}};
actions.wish=async m=>{
  if(!needAccount())return;
  const key=titleData.work.id;
  if(S.wishes.some(w=>w.key===key&&w.medium===m))return toast('Already on your adaptation wishlist');
  if(server)await api('/wishlist/'+enc(key),'POST',{medium:m});
  S.wishes.push({key,medium:m});await activity('Wished for '+m,key);await render()
};
async function follow(kind,key){
  if(!needAccount())return;
  let attr=kind==='title'?'follows':'authors',was=S[attr].includes(key);
  if(server)await api('/follows'+(was?'/remove':''),'POST',{target_type:kind,ref:key});
  S[attr]=pick(S[attr],key);saveLocal();await render();toast(was?'Unfollowed':'Following')
}
actions.followTitle=k=>follow('title',k);
actions.followAuthor=k=>follow('author',k);
async function progress(key,status){
  if(!needAccount())return;
  if(status)P.progress[key]=status;else delete P.progress[key];
  await activity(status||'Cleared status',key);closePop();await render()
}
actions.reading=k=>progress(k,'Reading');
changes.progress=v=>progress(titleData.work.id,v);
actions.logTime=key=>{
  if(!needAccount())return;
  dialog('Log reading',`<form data-form="logTime"><input type="hidden" name="key" value="${esc(key)}"><p>${esc(titleBy(key)?.title)}</p>
   ${field('Minutes','<input name="minutes" type="number" required min="1" max="1440" value="15" autofocus>')}
   <button class="primary">Save time</button></form>`)
};
forms.logTime=async d=>{
  const old=P.minutes[d.key]||0;P.minutes[d.key]=old+Number(d.minutes);P.progress[d.key]||='Reading';
  await activity('Read',d.key,d.minutes+' minutes');closePop();await render();toast('Reading time saved')
};
actions.alert=async key=>{
  if(!needAccount())return;P.alerts=pick(P.alerts,key);await savePrefs();closePop();await render();toast(P.alerts.includes(key)?'Release alerts enabled':'Alerts off')
};
actions.save=async key=>{
  const enabled=!S.saved.includes(key);
  if(await choice('saved',key,enabled)){
    await activity(enabled?'Saved':'Unsaved',key);
    $$('button[data-act="save"]').filter(b=>b.dataset.value===key).forEach(b=>b.outerHTML=saveBtn(key,b.classList.contains('quick')));
    if(['MY','Library'].includes(page())&&!pop.open)await render();
    toast(enabled?'Saved to MY':'Removed from saved')
  }
};
