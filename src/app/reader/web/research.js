'use strict';
// Only a self-contained fictional illustration ships with Pages. Subscriber
// observations come from authenticated, server-authorized POST requests.
let report=null, reports=[], reportTab='Overview', range=30, metric='views', plotBucket='Daily', labPlan='reader', reportSearch='', reportDay=today();
function resetResearch(){report=null;reports=[];reportTab='Overview';reportSearch='';labPlan='reader';range=30;metric='views';reportDay=today()}
const plan=()=>server?S.plan:labPlan;
function yearAgo(day=today()){
  let d=utcDate(day),month=d.getUTCMonth();d.setUTCFullYear(d.getUTCFullYear()-1);
  if(month!==d.getUTCMonth())d.setUTCDate(0);return addDays(0,d)
}
function receipt(){
  if(server)return S.opened;
  if(S.openDay!==today()){S.openDay=today();S.opened=[];saveLocal()}
  return S.opened
}
function synthetic(i=0,archive=false){
  const date=archive?yearAgo():today();
  const rows=Array.from({length:365},(_,n)=>{
    const day=addDays(n-364,date),k=Math.floor(+utcDate(day)/86400000)-19000;
    const viewers=950000+i*52000+Math.round((70+i*4)*k+(k/4)**1.55+1200*Math.sin(k/9+i)+Math.max(0,n-340)*540);
    return {date:day,views:viewers,likes:Math.round(viewers/(12+i%8)),subscribers:Math.round(viewers/(24+i%12)),comments:Math.round(viewers/(78+i%33))}
  });
  const annual=rows.at(-1).subscribers*3;
  let r={id:'demo-'+i,title:sampleBooks[i]?.title||'Night Courier',cutoff:date,rows,sample:true,illustration:true};
  if(!archive)Object.assign(r,{sentiment:{positive:248+i,mixed:65+i,negative:23},rating_mix:{high:679+i,middle:121,low:46},model:{revenue_annual:{low:annual*.6,mid:annual,high:annual*1.4},valuation:null}});
  return r
}
const usd=v=>v==null?'—':'$'+num(Math.round(v));
const pct=n=>n==null?'—':(n>0?'+':'')+num(n)+'%';
const delta=(rows,k)=>rows.length>=2&&rows[0][k]!=null&&rows.at(-1)[k]!=null?rows.at(-1)[k]-rows[0][k]:null;
const growth=(rows,k)=>delta(rows,k)!=null&&rows[0][k]>0?100*delta(rows,k)/rows[0][k]:null;
function within(r){
 let end=r.rows.at(-1).date;return r.rows.filter(row=>row.date>=addDays(1-range,end))
}
function bucket(rows){
 if(plotBucket==='Daily')return rows;
 return group(rows,r=>plotBucket==='Monthly'?r.date.slice(0,7):addDays(-((utcDate(r.date).getUTCDay()+6)%7),r.date)).map(([,g])=>g.at(-1))
}
function lineChart(rows,key,label,rating=false){
 const values=rows.filter(r=>r[key]!=null&&Number.isFinite(+r[key]));
 if(!values.length)return empty('No reported values for this metric.');
 const nums=values.map(r=>Number(r[key])),low=rating?0:Math.min(...nums),high=rating?5:Math.max(...nums);
 const span=Math.max(1,high-low),start=+utcDate(rows[0].date),duration=(+utcDate(rows.at(-1).date)-start)||86400000;
 const dots=values.map(r=>[22+736*(utcDate(r.date)-start)/duration,184-154*(r[key]-low)/span]);
 const id='fill-'+uid();
 return `<figure class="chart"><div class="spread"><h3>${esc(label)}</h3><span>${num(nums.at(-1))}</span></div>
 <svg viewBox="0 0 780 210" role="img" aria-label="${esc(label)}, ${num(nums[0])} to ${num(nums.at(-1))}">
   <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ff385b" stop-opacity=".27"/><stop offset="1" stop-color="#ff385b" stop-opacity="0"/></linearGradient></defs>
   ${[30,69,107,145,184].map(y=>`<path d="M22 ${y}H758" stroke="#ffffff15"/>`).join('')}
   <polygon points="${dots[0][0]},185 ${dots.join(' ')} ${dots.at(-1)[0]},185" fill="url(#${id})"/>
   <polyline fill="none" stroke="#ff4967" points="${dots.join(' ')}" stroke-width="2.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
   ${dots.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${dots.length<=30?3:2}" fill="#ff4967"><title>${esc(values[i].date)} · ${num(nums[i])}</title></circle>`).join('')}
 </svg><figcaption class="spread"><small>${pretty(rows[0].date,true)}</small><small>Range ${num(low)} – ${num(high)}</small><small>${pretty(rows.at(-1).date,true)}</small></figcaption></figure>`
}
function segments(counts,labels){
 if(!counts)return empty('Fewer than ten eligible responses or no reported data.');
 const total=Object.values(counts).reduce((a,b)=>a+b,0);
 return `<div class="segmentBar">${labels.map(([k])=>`<i style="width:${100*counts[k]/total}%"></i>`).join('')}</div>
   ${metrics(labels.map(([k,l])=>[l,num(counts[k])+' · '+num(100*counts[k]/total)+'%']))}`
}
const measures=[['views','Views'],['subscribers','Subscribers'],['likes','Likes'],['comments','Comments']];
function movement(rows){
 return `<div class="metrics">${measures.map(([k,name])=>`<div><small>${name}</small><strong>${num(rows.at(-1)[k])}</strong><em class="${growth(rows,k)>0?'rose':growth(rows,k)<0?'blue':'muted'}">${pct(growth(rows,k))}</em></div>`).join('')}</div>`
}
function seriesTable(rows){
 return `<div class="tableScroll series"><table><thead><tr><th>Date UTC</th>${measures.map(([,name])=>`<th>${name}</th>`).join('')}</tr></thead>
    <tbody>${[...rows].reverse().map(r=>`<tr><td>${esc(r.date)}</td>${measures.map(([k])=>`<td>${num(r[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
}
function reportOverview(r){
 const rows=within(r),shown=bucket(rows);
 return `${movement(rows)}
    <section><div class="spread wrapRow">${choices('measure',measures,metric)}${select('granularity',['Daily','Weekly','Monthly'],plotBucket,'Group by')}</div>
    ${lineChart(shown,metric,measures.find(([k])=>k===metric)[1])}${seriesTable(shown)}
    <small>${shown.length} observations · Latest reported count per interval. Missing values stay blank.</small></section>
    ${plan()==='tasting'?'':`<div class="twoCol"><section class="pane"><h2>Reader reactions</h2>${segments(r.sentiment,[['positive','Positive'],['mixed','Mixed'],['negative','Negative']])}</section>
      <section class="pane"><h2>Story ratings</h2>${segments(r.rating_mix,[['high','4–5'],['middle','2.5–3.5'],['low','0.5–2']])}</section></div>`}`
}
function marketing(r){
 const rows=within(r),net=delta(rows,'subscribers'),views=delta(rows,'views'),comments=delta(rows,'comments');
 return `<section>${titleRow('Marketing & PR')}
    ${metrics([['Net subscribers',num(net)],['Added views',num(views)],['Comment change',num(comments)],['Likes per 1k views',views>0&&delta(rows,'likes')!=null?num(1000*delta(rows,'likes')/views):'—']])}
    ${lineChart(rows,'subscribers','Subscribers')}
    ${net>0?`<section class="pane"><h2>Campaign scenario</h2>
       <form data-form="scenario" class="wrapRow row">
       <input type="hidden" name="net" value="${net}">
       ${field('Conversion %','<input type="number" min="0" max="100" step=".1" name="conversion" required value="5">')}
       ${field('Monthly price · USD','<input type="number" min="0" max="100000" step=".01" name="price" required value="6">')}
       <button>Calculate</button></form>
       <div id="scenarioResult">${metrics([['New paid readers',num(Math.round(net*.05))],['Monthly gross',usd(net*.05*6)]])}</div>
       <small>Assumes the selected share of net new subscribers converts. Excludes fees, churn and tax.</small></section>`:empty('A scenario needs positive net subscriber growth.')}
    </section>`
}
function valuation(r){
 let v=r.model?.valuation,a=r.model?.revenue_annual;
 return `<section>${titleRow('Valuation & strategy')}
   ${a?metrics([['Annual revenue · low',usd(a.low)],['Modeled midpoint',usd(a.mid)],['High',usd(a.high)]]):empty('No annual revenue model for this work.')}
   ${v?metrics([['Model value · low',usd(v.low)],['Midpoint',usd(v.mid)],['High',usd(v.high)]]):'<p class="muted">No verified transaction multiple is available.</p>'}
   <section class="pane"><h2>What-if valuation</h2>
   <form data-form="valuation" class="row wrapRow">
     ${field('Annual revenue · USD',`<input required name="annual" type="number" step=".01" min="0" max="1000000000000" value="${a?.mid?Math.round(a.mid):''}">`)}
     ${field('Revenue multiple',`<input required name="multiple" type="number" step=".01" min="0" max="1000" placeholder="Enter your assumption" value="${r.illustration?'2.5':''}">`)}
     <button>Calculate</button></form>
     <div id="valuationResult">${r.illustration?metrics([['Illustrative value',usd(a.mid*2.5)]]):''}</div>
     <small>Annual revenue × assumed multiple. This scenario is not an appraisal.</small></section>
     ${r.model?.drivers?factsTable(r.model.drivers.slice(1).map(d=>[d.driver,esc(d.value)])):''}
   </section>`
}
function comparison(){
 const selected=reports;
 return `<section>${titleRow('Compare works',plan()!=='reader'?btn('chooseReport','Add work'):btn('lab','Explore sample plans'))}
    <div class="tableScroll"><table><thead><tr><th>Title</th><th>Last observation</th><th>Views</th><th>Growth</th><th>Subscribers</th><th>Likes</th><th></th></tr></thead><tbody>
      ${selected.map(r=>{let rows=within(r),last=rows.at(-1);return `<tr><td>${btn('reopen',esc(r.title),r.id,'plain')}</td><td>${esc(last.date)}</td><td>${num(last.views)}</td><td>${pct(growth(rows,'views'))}</td><td>${num(last.subscribers)}</td><td>${num(last.likes)}</td><td>${ib('forget','close','Remove comparison',r.id)}</td></tr>`}).join('')}
    </tbody></table></div>
    <small>Platforms can count readers differently. Each chart uses its own scale.</small>
    <div class="twoCol">${selected.map(r=>lineChart(within(r),'views',r.title)).join('')}</div></section>`
}
function researchGate(key){
 if(plan()==='reader')return `<section class="pane"><h2>Research</h2><p>Compare audience growth, subscriber changes and reader reactions.</p>
   <div class="row wrapRow">${link('#Research','View fictional example','btn primary')+btn('plans','Research plans')}</div></section>`;
 return `<section>${btn('openReport','Open report',key,'primary')}</section>`
}

function resetIfDayChanged(){
  if(reportDay!==today()){reports=[];report=null;reportDay=today();reportTab='Overview'}
}
async function validatePlan(){
  resetIfDayChanged();
  if(!server)return;
  const current=await api('/reader');
  if(current.plan!==S.plan||current.cutoff!==S.cutoff||current.handle!==S.handle)resetResearch();
  Object.assign(S,{plan:current.plan,opened:current.opened,tracking:current.tracking,tracked_aliases:current.tracked_aliases,cutoff:current.cutoff})
}
async function requestReport(key){
 await validatePlan();
 if(plan()==='reader')return actions.plans();
 let row;
 if(server){
   row=await api('/reader/report','POST',{key,days:365});
   if(plan()==='tasting')await validatePlan();
 }else{
   const t=titleBy(key);if(!t)throw Error('Title unavailable');
   const opened=receipt();
   if(plan()==='tasting'&&!opened.includes(key)){
      if(opened.length>=5)throw Error('Five works opened today. Resets at midnight UTC.');
      opened.push(key);saveLocal()
   }
   row=synthetic(t.sprite,plan()==='tasting')
 }
 reports=[row,...reports.filter(r=>r.id!==key)].slice(0,10);report=row;
 if(!['Compare','Marketing','Valuation'].includes(reportTab))reportTab='Overview';
 closePop();if(page()==='Research')await render();else go('#Research')
}
function reportOption(rows){
 const maxed=plan()==='tasting'&&receipt().length>=5;
 return rows.map(t=>btn('openReport',esc(t.title)+`<small class="push">${plan()==='tasting'&&receipt().includes(t.id)?'Opened':maxed?'Limit reached':'Open ›'}</small>`,t.id,'row lineItem')).join('')||empty('No matching works')
}
function planLabel(){
 return plan()==='reader'?'Reader':plan()==='tasting'?'Tasting · '+receipt().length+'/5 today':'Full · '+S.tracking.length+'/100 tracked'
}
function reportLibrary(){
 const tracking=asWorks(S.tracking);
 return `<section>${titleRow('Reports opened this session',btn('chooseReport','Open report'))}
    ${reports.map(r=>btn('reopen',esc(r.title)+`<small class="push">${esc(r.cutoff)}</small>`,r.id,'row lineItem')).join('')||empty('No reports opened')}
    ${plan()==='full'?`<section>${titleRow('Tracked works · '+S.tracking.length+'/100')}
      ${tracking.map(t=>`<div class="spread lineItem">${btn('openReport',esc(t.title),t.id,'plain')}<div class="row">
      ${btn('threshold',P.thresholds[t.id]?'≥ '+num(P.thresholds[t.id])+' views':'Set alert',t.id,'small')+btn('track','Remove',t.id,'small')}</div></div>`).join('')||empty('Track a title from its report.')}
      ${tracking.length?btn('checkPortfolio','Check view alerts','','ghost'):''}<div id="portfolioResults"></div></section>`:''}
    </section>`
}
views.Research=async()=>{
 await validatePlan();
 if(plan()==='reader'&&!report){report=synthetic(0);reports=[report];reportTab='Overview'}
 const r=report,tasting=plan()==='tasting',full=plan()==='full';
 const tabsR=['Overview','Marketing',...(!tasting?['Valuation']:[]),...(plan()!=='reader'?['Compare','Library']:[])];
 if(!tabsR.includes(reportTab))reportTab='Overview';
 const tracked=r&&(S.tracking.includes(r.id)||S.tracked_aliases?.includes(r.id));
 const content=reportTab==='Library'?reportLibrary():reportTab==='Compare'?comparison():!r?empty('Choose a work to open a report',btn('chooseReport','Find a work','','primary')):reportTab==='Marketing'?marketing(r):reportTab==='Valuation'?valuation(r):reportOverview(r);
 return `<div class="wrap research">
   <div class="spread wrapRow"><h1>Research</h1><div class="row wrapRow">${btn('plans',esc(planLabel()),'','outlined')+(!server?btn('lab','Simulate plan','','ghost'):plan()==='reader'?btn('plans','Request access','','primary'):'')+(plan()!=='reader'?btn('chooseReport','Open report','','primary'):'')}</div></div>
   ${tasting?`<p class="muted">Archive through ${pretty(server?S.cutoff:yearAgo(),true)} · Resets at 00:00 UTC</p>`:''}
   ${r&&reportTab!=='Library'?`<div class="reportTitle spread wrapRow"><div><div class="eyebrow">${r.sample?'Fictional example':'Warehouse observations'}</div><h2>${esc(r.title)}</h2><small>Through ${pretty(r.cutoff,true)} UTC</small></div>
     <div class="row wrapRow">${full?btn('track',tracked?'Untrack':'Track work',r.id):''}${btn('print','Print / PDF','','small')+btn('exportCSV','CSV','','small')+btn('exportJSON','JSON','','small')}</div></div>`:''}
   <div class="spread wrapRow">${choices('reportTab',tabsR,reportTab)}
   ${reportTab!=='Library'?choices('range',[[7,'7D'],[30,'30D'],[90,'90D'],[365,'1Y']],range):''}</div>
   ${content}
   ${r?`<section class="provenance"><h3>Source & method</h3>
    <p>${r.sample?'All figures in this example are fictional.':esc('Platform observations for '+r.id+'. Latest collection within each reported UTC date.') }
    Growth compares the first and last available counts in the window. ${r.illustration&&!tasting?'Sample annual revenue assumes 5% of subscribers pay $5 monthly.':''}
    ${tasting?'Current sentiment and valuation are excluded.':'Reaction and rating breakdowns cover all eligible responses through the report date.'}</p></section>`:''}
  </div>`
};
actions.lab=()=>{
 if(server)return actions.plans();
 dialog('Fictional research plans',`<p>Try the limits with sample titles. No payment or account changes.</p><div class="menuList">
   ${[['reader','Reader · One example'],['tasting','Tasting · One year behind · 5 works a day'],['full','Full · Current example · Track 100 works']].map(([k,n])=>btn('simulate',n+(k===plan()?' ✓':''),k,'lineItem')).join('')}</div>`)
};
actions.simulate=async value=>{
 if(server||!['reader','tasting','full'].includes(value))return;
 resetResearch();labPlan=value;closePop();
 if(page()==='Research')await render();else go('#Research');
 if(value!=='reader')await actions.chooseReport()
};
actions.plans=()=>{
 dialog('Research plans',`<div class="planCards">
    <article><h3>Reader · Free</h3><p>Rate, review, discuss and organize titles. Explore one fictional report.</p></article>
    <article><h3>Tasting · Paid</h3><p>Up to five distinct works per UTC day. Data ends one calendar year ago.</p></article>
    <article><h3>Full · Paid</h3><p>Latest available reports, comparison, exports and tracking for 100 works.</p></article></div>
    ${!server?btn('lab','Try sample plans','','primary'):!S.handle?btn('auth','Sign in to request access','login','primary'):`<form data-form="requestPlan">
     ${field('Plan',select('plan',[['tasting','Tasting'],['full','Full']],'tasting'))}
     ${field('Use',select('purpose',['Marketing','Publishing','Investment','Research','Regulation'],'Marketing'))}
     <button class="primary">Request access</button><small>${S.requested.length?'Requested · '+esc(S.requested[0].plan):'No charge when you request access.'}</small></form>`}`)
};
forms.requestPlan=async d=>{S.requested=[await api('/reader/requests','POST',d)];closePop();toast('Request received')};
actions.chooseReport=async()=>{
 await validatePlan();if(plan()==='reader')return actions.plans();
 const options=server?await api('/reader/research-catalog'):catalog;
 dialog('Choose a work',`<form class="inlineSearch" data-form="reportQuery"><input required name="q" placeholder="Search titles" aria-label="Search reports" maxlength="120"><button>Find</button></form><div id="reportOptions">${reportOption(options)}</div>`)
};
forms.reportQuery=async d=>{const options=server?await api('/reader/research-catalog?q='+enc(d.q)):matching(catalog,{q:d.q});$('#reportOptions').innerHTML=reportOption(options)};
actions.openReport=requestReport;
actions.reopen=async key=>{await validatePlan();report=reports.find(r=>r.id===key);reportTab='Overview';await render()};
actions.forget=key=>{reports=reports.filter(r=>r.id!==key);if(report?.id===key)report=reports[0]||null;return render()};
actions.track=async key=>{
 await validatePlan();if(plan()!=='full')return actions.plans();
 const enabled=!S.tracking.includes(key)&&!S.tracked_aliases?.includes(key);
 if(enabled&&S.tracking.length>=100)return toast('Tracking is full. Remove one work first.');
 await choice('tracking',key,enabled);if(server)await loadLibrary();await render();toast(enabled?'Tracking enabled':'Tracking stopped')
};
actions.threshold=key=>dialog('View alert',`<form data-form="threshold"><input type="hidden" name="key" value="${esc(key)}">
 ${field('Notify on portfolio check at',`<input type="number" min="0" step="1" required name="target" value="${P.thresholds[key]||0}">`)}<small>Set to zero to clear.</small><button>Save</button></form>`);
forms.threshold=async d=>{P.thresholds[d.key]=+d.target;await savePrefs();closePop();await render()};
actions.checkPortfolio=async()=>{
 await validatePlan();if(plan()!=='full')return;
 const output=[];
 for(const key of S.tracking.filter(k=>P.thresholds[k]>0)){
  try{
    const r=server?await api('/reader/report','POST',{key,days:30}):synthetic(titleBy(key).sprite);
    const n=r.rows.at(-1).views;
    output.push(`<p>${esc(r.title)} · ${num(n)} views · ${n==null?'No data':n>=P.thresholds[key]?'Target reached':'Below target'}</p>`)
  }catch{output.push('<p>One report was unavailable.</p>')}
 }
 if($('#portfolioResults'))$('#portfolioResults').innerHTML=output.join('')||empty('Set a view alert first.')
};
actions.reportTab=t=>{reportTab=t;return render()};actions.range=v=>{range=+v;return render()};
actions.measure=k=>{metric=k;return render()};changes.granularity=v=>{plotBucket=v;return render()};
forms.scenario=d=>{$('#scenarioResult').innerHTML=metrics([['New paid readers',num(Math.round(+d.net*d.conversion/100))],['Monthly gross',usd(+d.net*d.conversion*d.price/100)]])};
forms.valuation=d=>{$('#valuationResult').innerHTML=metrics([['Illustrative value',usd(d.annual*d.multiple)]])};
function download(name,contents,type){
 const url=URL.createObjectURL(new Blob([contents],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)
}
async function safeReport(){
 await validatePlan();if(!report)throw Error('Open a report first');return report
}
actions.print=async()=>{await safeReport();window.print()};
actions.exportCSV=async()=>{
 const r=await safeReport(),rows=bucket(within(r)),keys=['date',...measures.map(([k])=>k)];
 const lines=rows.map(row=>keys.map(k=>k==='date'?row.date:row[k]!=null&&Number.isFinite(Number(row[k]))?Number(row[k]):'').join(','));
 download((r.sample?'fictional-':'')+'plotline-'+r.cutoff+'.csv',[keys.join(','),...lines].join('\r\n'),'text/csv')
};
actions.exportJSON=async()=>{const r=await safeReport();download('plotline-'+r.cutoff+'.json',JSON.stringify({...r,rows:bucket(within(r)),interval:plotBucket},null,2),'application/json')};
