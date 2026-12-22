// UI smoke test with a DOM shell. Full HTTP integration is in tests/app/test_reader.py.
const assert=require("node:assert/strict"), vm=require("node:vm"), fs=require("node:fs");
const html={};
function element(id){
  return html[id]??={innerHTML:"",value:"",reset(){},close(){this.open=false},showModal(){this.open=true},focus(){}};
}
const events={}, calls=[];
const document={querySelector:element,addEventListener(k,f){events[k]=f}};
const location={hash:"#Home"};
const book={id:"abc:1",title:'<Novel & "quotes">',author:"Lee",format:"Comic",theme:"Mystery",platform:"Panel",language:"English",synopsis:"A train vanishes.",sprite:0};
const stats={count:0,top:[]};
const state={handle:"Jun",facets:{theme:["Mystery"]},sample:true,plan:"reader",works:[book],passed:[],saved:[],opened:[],tracking:[],follows:[],story:{},cover:{},stats:{story:stats,cover:stats}};
async function fetch(url,options){
  calls.push([url,options.method,JSON.parse(options.body||"null")]);
  const result=url==="/reader"?state:url.startsWith("/reader/charts")?{total:1,items:[book],comics:[book],novels:[],platforms:[{name:"Panel",items:[book],size:1,stars:4,posts:1}],groups:[]}:
    url.startsWith("/reader/updates")?[{key:book.id,kind:"Editorial",work:book,date:"2026-09-24",headline:"New release",body:"Test"}]:
    url.startsWith("/reader/feed")?[]:url.startsWith("/reader/research-catalog")?[book]:
    url==="/reader/report"?{id:book.id,title:book.title,rows:[{date:"2026-09-23",views:100},{date:"2026-09-24",views:200}]}:
    url.startsWith("/reader/catalog")?{items:[book],total:1}:
    url.startsWith("/reader/title")?{work:book,episodes:[2,1],scores:{},updates:[],rating:{votes:0},reviews:[]}:
    url.startsWith("/fanboards/by/")?{id:"board"}:url.startsWith("/fanboards?")?[]:
    url.startsWith("/fanboards/")?{items:[]}:url.startsWith("/users/")?{lists:[]}:
    url.startsWith("/lists/")?{name:"Reading",items:[]}:
    url.startsWith("/posts/")?{fanboard:{name:"Novel",ref:book.id},author:{name:"reader"},comments:[],body:"Review",id:"post"}:{};
  return {ok:true,status:200,json:async()=>result};
}
const ctx=vm.createContext({document,location,window:{addEventListener(){},scrollTo(){}},fetch,
  clearTimeout(){},setTimeout(){},URLSearchParams});
const source=fs.readFileSync("src/app/reader/web/app.js","utf8")+"\n"+fs.readFileSync("src/app/reader/web/portal.js","utf8");
const run=js=>vm.runInContext(js,ctx);
(async()=>{
  await run(source);
  for(const hash of ["Home","Discover","Plots","Title/abc%3A1",...["Episodes/2","History","Audience","Guide","Forums","Credits","News","Research"].map(t=>"Title/abc%3A1/"+t),"Forums","Post/1","Trends","Research","News","List/1","MY","MY/saved"]){
    location.hash="#"+hash;
    await run("render()");
    const result=element("#main").innerHTML;
    assert(!result.includes("Try again")&&!result.includes("<Novel")&&result.length>60,hash+" "+result.slice(0,160));
    if(hash==="Discover")assert(result.includes("&lt;Novel")&&result.includes("data-swipe"));
    if(hash==="Research")assert(result.includes("Fictional example")&&result.includes("Viewership"));
  }
  location.hash="#Research";await run("render()");
  await run("act('business','Campaign')");
  assert(element("#main").innerHTML.includes("Monthly gross scenario"));
  state.plan="tasting";state.cutoff="2026-09-24";await run("render()");
  await run("act('report','abc:1')");
  await run("act('business','Compare')");
  assert(element("#main").innerHTML.includes("&lt;Novel"));
  assert.equal(run("comparisons.length"),1);
  state.cutoff="2026-09-25";await run("render()");
  assert.equal(run("comparisons.length"),0);
  state.plan="reader";await run("render()");
  await run("act('drawer','Calendar')");
  assert(!element("#drawer").hidden);
  await run("act('date','2026-01-31')");
  await run("act('calendarMode','month')");
  await run("act('shift','1')");
  assert.equal(run("calendarDay"),"2026-02-01");
  assert.equal(element("#drawer").innerHTML.match(/data-act="date"/g).length,43);
  await run("act('closeDrawer')");
  assert(element("#drawer").hidden);
  assert(!run('safeSubject({title:"[Ep. 2] Secret"})').includes("Secret"));
  location.hash="#Discover";await run("render()");
  await run("act('scope','cover')");
  await run("act('rate','abc:1','7')");
  assert(calls.some(([url,method,p])=>url==="/reader/choice"&&p.kind==="cover"&&p.score===7));
  await run("act('scope','story')");
  await run("act('rate','abc:1','9')");
  assert(calls.some(([url,method,p])=>url==="/ratings/abc%3A1"&&p.score===9));
  for(const dx of [-100,100]){
    const target={closest(){return {style:{},dataset:{swipe:book.id},setPointerCapture(){}}}};
    events.pointerdown({target,isPrimary:true,clientX:100,clientY:0,pointerId:1});
    events.pointerup({pointerId:1,clientX:100+dx,clientY:3});
    await new Promise(resolve=>setImmediate(resolve));
    assert(calls.some(([url,m,p])=>url==="/reader/choice"&&p.kind===(dx<0?"passed":"saved")&&p.enabled));
    await run("act('undo')");
  }
  console.log("PASS: 20 views, research, expiry, drawers, rendering, story/cover ratings, swipes and undo");
})().catch(e=>{console.error(e);process.exitCode=1});
