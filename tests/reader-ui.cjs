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
  const result=url==="/reader"?state:url.startsWith("/reader/catalog")?{items:[book],total:1}:
    url.startsWith("/reader/title")?{work:book,rating:{votes:0},reviews:[]}:
    url.startsWith("/fanboards/by/")?{id:"board"}:url.startsWith("/fanboards?")?[]:
    url.startsWith("/fanboards/")?{items:[]}:url.startsWith("/users/")?{lists:[]}:
    url.startsWith("/lists/")?{name:"Reading",items:[]}:
    url.startsWith("/posts/")?{fanboard:{name:"Novel",ref:book.id},author:{name:"reader"},comments:[],body:"Review",id:"post"}:{};
  return {ok:true,status:200,json:async()=>result};
}
const ctx=vm.createContext({document,location,window:{addEventListener(){},scrollTo(){}},fetch,
  clearTimeout(){},setTimeout(){},URLSearchParams});
const source=fs.readFileSync("src/app/reader/web/app.js","utf8");
const run=js=>vm.runInContext(js,ctx);
(async()=>{
  await run(source);
  for(const hash of ["Home","Discover","Plots","Title/abc%3A1","Forums","Post/1","Trends","Research","News","List/1","MY","MY/saved"]){
    location.hash="#"+hash;
    await run("render()");
    const result=element("#main").innerHTML;
    assert(!result.includes("Try again")&&!result.includes("<Novel")&&result.length>60,hash+" "+result.slice(0,160));
    if(hash==="Discover")assert(result.includes("&lt;Novel")&&result.includes("data-swipe"));
    if(hash==="Research")assert(result.includes("Fictional example")&&result.includes("Viewership"));
  }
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
  console.log("PASS: 12 views, rendering, story/cover ratings, swipes and undo");
})().catch(e=>{console.error(e);process.exitCode=1});
