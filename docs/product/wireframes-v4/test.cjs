// Exercise the built viewer without browser dependencies.
const assert=require('node:assert/strict');
const read=path=>require('fs').readFileSync(__dirname+'/'+path,'utf8');
const bundled=process.argv.includes('--packaged');
const html=read(bundled?'index.html':'Plotline-04.html');
const js=Array.from(html.matchAll(/<script(?: src="([^"]+)")?>([\s\S]*?)<\/script>/g),
 ([,path,body])=>path?read(path):body).join('\n');
const factory=()=>({
 style:{},
 classList:{toggle(name,enable){this[name]=enable}},
 children:[],
 append(...c){this.children.push(...c)},
 replaceChildren(){this.children=[]},
 setAttribute(a,b){this[a]=b},
 close(){this.open=false},
 showModal(){this.open=true}
});
let count=0,tests=0;
for (const mobile of [true,false]){
 const elements=Object.fromEntries([...html.matchAll(/ id="(.*?)"/g)].map(m=>[m[1],factory()]));
 const doc={getElementById:x=>elements[x],createElement:factory};
 const api=new Function('document','window',js+';return {show,screens,images:typeof frames==="undefined"?null:frames,current:()=>key,menus:()=>menu}')(doc,{innerWidth:1440,matchMedia:()=>({matches:mobile}),scrollTo(){},addEventListener(){}});
 const t=mobile?'m':'d';
 assert.equal(api.current(),t+'10');
 assert.equal(elements.root.children.length,5);
 if(!mobile){
  elements.size.onclick();
  assert.equal(elements.root.style.width,'2048px');
  elements.size.onclick();
  assert.equal(elements.root.style.width,'100%');
 }
 elements.hint.onclick();
 assert(elements.root.classList.hints);
 for(const [key,page] of Object.entries(api.screens)){
  if(!key.startsWith(t)||key===t+15)continue;
  const image=page.img||api.images[key];
  const data=Buffer.from(image.split(',')[1],'base64');
  assert.equal(data.readUInt32BE(16),page.width*(mobile?2:1));
  assert.equal(data.readUInt32BE(20),page.height*(mobile?2:1));
  api.show(key);
  assert.equal(elements.root.children[0].children[0].src,image);
  const btns=elements.root.children[0].children.slice(1);
  assert.equal(btns.length,page.hit.length);
  page.hit.forEach(([x,y,w,h,to],i)=>{
   btns[i].onclick();
   if(to===t+'15'){
    assert(elements.dialog.open);elements.cancel.onclick()
   }else assert.equal(api.current(),to);
   count++;
  });
  tests++;
 }
 api.show(t+'10');
 elements.next.onclick();
 assert.equal(api.current(),t+'26');
 elements.back.onclick();
 assert.equal(api.current(),t+'10');
 elements.configure.onclick();
 elements.rows.children[0].children[2].onclick();
 const c=elements.rows.children[2].children[0].children[0];
 c.checked=false;c.onchange();
 elements.apply.onclick();
 assert.deepEqual(api.menus(),[5,10,12,13,14,6]);
 elements.configure.onclick();elements.reset.onclick();elements.apply.onclick();
 assert.equal(api.menus().length,7);
 elements.mob.onclick();elements.pick.value='42';elements.pick.onchange();elements.desk.onclick();
 assert.equal(api.current(),'d26');
}
assert.equal(tests,128);
console.log(tests,'viewer states + 2 menu dialogs,',count,'links tested');
