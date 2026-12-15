// Real Chromium layout/form checks against synthetic HTTP fixtures; no database.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const http=require('node:http'),{spawn}=require('./python-runtime.cjs'),assert=require('node:assert/strict');
const root=path.join(__dirname,'../frontend');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function readDevToolsPort(portFile){
 const deadline=Date.now()+10000;
 while(Date.now()<deadline){
  try{
   const port=fs.readFileSync(portFile,'utf8').split(/\r?\n/)[0].trim();
   if(/^\d+$/.test(port))return port;
  }catch(error){
   if(!['ENOENT','EBUSY'].includes(error.code))throw error;
  }
  await delay(50);
 }
 throw Error('Chrome did not publish its DevTools port');
}
const product={id:1,name:'BongoraBD Everyday Cotton Shirt',store_name:'BongoraBD Studio',stock:12,image_name:'shirt.svg',variants:[{id:11,size:'M',color:'Olive',price_paisa:125000,stock:6},{id:12,size:'L',color:'Sand',price_paisa:130000,stock:6}]};
let orders=0;
const server=http.createServer(async(req,res)=>{
 res.setHeader('Content-Type','application/json; charset=utf-8');
 if(req.url==='/api/customer/profile'){res.writeHead(401);return res.end('{}')}
 if(req.url.startsWith('/api/product?'))return res.end(JSON.stringify({product}));
 if(req.url==='/api/cart/quote'||req.url==='/api/orders/place'){
  let body='';for await(const chunk of req)body+=chunk;const data=JSON.parse(body);
  const items=data.items.map(i=>({...i,unit_price_paisa:product.variants.find(v=>v.id===i.variant_id).price_paisa,line_total_paisa:product.variants.find(v=>v.id===i.variant_id).price_paisa*i.quantity}));
  const subtotal_paisa=items.reduce((n,i)=>n+i.line_total_paisa,0),shipping_paisa=data.delivery_zone==='dhaka'?6000:12000;
  if(req.url==='/api/orders/place')orders++;
  return res.end(JSON.stringify({items,subtotal_paisa,shipping_paisa,total_paisa:subtotal_paisa+shipping_paisa,order_id:7}));
 }
 if(req.url==='/uploads/shirt.svg'){res.setHeader('Content-Type','image/svg+xml');return res.end('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#eeeedd"/><path d="M30 20 10 35 22 53 30 46V88H70V46L78 53 90 35 70 20 60 25H40Z" fill="#6d7c51"/><path d="M40 24Q50 42 60 24" fill="none" stroke="#c5ceb4" stroke-width="3"/></svg>')}
 const name=req.url.split('?')[0].slice(1)||'cart.html';
 if(!['cart.html','cart.js','cart.css','market.css','orders.html'].includes(name)){res.writeHead(404);return res.end('{}')}
 res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html; charset=utf-8');res.end(fs.readFileSync(path.join(root,name)));
});
(async()=>{
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'bongorabd-browser-'));let chrome,ws;
 try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  chrome=spawn(process.env.BONGORA_CHROMIUM_PATH||(process.platform==='win32'?'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe':'chromium'),['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
  const portFile=path.join(profile,'DevToolsActivePort');
  const port=await readDevToolsPort(portFile);
  const pages=await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(5000)}).then(r=>r.json());
  ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.addEventListener('open',r,{once:true}));
  let seq=0;const pending=new Map();ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){const {resolve,reject}=pending.get(m.id);pending.delete(m.id);m.error?reject(Error(m.error.message)):resolve(m.result)}});
  const send=(method,params={})=>(new Promise((resolve,reject)=>{const id=++seq;const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method))},10000);pending.set(id,{resolve:v=>{clearTimeout(timer);resolve(v)},reject:e=>{clearTimeout(timer);reject(e)}});ws.send(JSON.stringify({id,method,params}))}));
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value};
  await send('Runtime.enable');assert.equal(await evaluate('1+1'),2);
  await send('Page.navigate',{url:base+'/cart.html'});await delay(400);
  await evaluate("localStorage.setItem('bongora_demo_cart',JSON.stringify([{id:1,quantity:1,variant_id:11},{id:1,quantity:2,variant_id:12}]))");
  await send('Page.reload');await delay(600);
  for(const width of [1440,1024,768,390,320]){
   await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:width<500});await delay(100);
   const layout=await evaluate("({width:innerWidth,scroll:document.documentElement.scrollWidth,lines:document.querySelectorAll('.cart-line').length,images:[...document.querySelectorAll('.item-photo img')].every(i=>i.complete&&i.naturalWidth),form:document.querySelector('#place').form.id,ready:!document.querySelector('#place').disabled,total:document.querySelector('#grand').textContent})");
   assert.ok(layout.scroll<=layout.width,JSON.stringify(layout));assert.equal(layout.lines,2);assert.ok(layout.images);assert.equal(layout.form,'checkout');assert.ok(layout.ready);assert.equal(layout.total,'৳3,910.00');
   console.log('PASS: layout, photos, variant rows, totals and form association at '+width+'px');
   if(process.env.BONGORA_PREVIEW&&[1440,390].includes(width)){const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});const output=path.join(profile,'preview-'+width+'.png');fs.writeFileSync(output,Buffer.from(shot.data,'base64'));console.log('Preview: '+output)}
  }
  await evaluate("document.querySelector('#delivery_zone').value='outside';document.querySelector('#delivery_zone').dispatchEvent(new Event('change'))");await delay(250);assert.equal(await evaluate("document.querySelector('#grand').textContent"),'৳3,970.00');
  await evaluate("localStorage.setItem('bongora_demo_cart',JSON.stringify([{id:1,quantity:1,variant_id:999}]))");await send('Page.reload');await delay(400);
  assert.ok(await evaluate("document.querySelector('.cart-error').textContent.match(/option|ভ্যারিয়েন্ট/i)&&document.querySelector('#place').disabled"));
  await evaluate("const s=document.querySelector('select[data-index]');s.value='11';s.dispatchEvent(new Event('change',{bubbles:true}))");await delay(250);assert.ok(await evaluate("!document.querySelector('#place').disabled"));
  await evaluate("const f=document.querySelector('#checkout');f.elements.customer_name.value='Test customer';f.elements.phone.value='01700000000';f.elements.delivery_address.value='Test address Dhaka';window.confirm=()=>true;document.querySelector('#place').click()");await delay(400);
  assert.equal(orders,1);assert.ok((await evaluate('location.href')).includes('/orders.html?placed=7'));
  console.log('PASS: shipping change, invalid variant recovery, external summary button submits and redirects');
 }finally{if(ws)ws.close();if(chrome){if(chrome.exitCode===null){chrome.kill();await Promise.race([new Promise(r=>chrome.once('exit',r)),delay(3000)])}}server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
