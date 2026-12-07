const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../frontend/cart.js'),'utf8');
const tick=()=>new Promise(r=>setImmediate(r));
async function setup(cart, mode='ok'){
 const nodes={};
 for(const id of ['items','notice','subtotal','checkout','shipping','grand','delivery_zone','retry'])nodes[id]={textContent:'',innerHTML:'',value:'dhaka',handlers:{},closest(){return this.panel||(this.panel={hidden:false})},addEventListener(k,f){this.handlers[k]=f},querySelector(){return this.button||(this.button={disabled:true})},reset(){}};
 nodes.place=nodes.checkout.querySelector();
 const storage=new Map([['bongora_demo_cart',JSON.stringify(cart)]]),session=new Map();
 const store=m=>({getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)});
 const calls=[];let destination;
 const ctx={document:{querySelector:s=>nodes[s.slice(1)]},localStorage:store(storage),sessionStorage:store(session),AbortController,setTimeout,clearTimeout,Uint8Array,crypto:require('node:crypto').webcrypto,FormData:class{*[Symbol.iterator](){yield* Object.entries({customer_name:'Test',phone:'01700000000',delivery_address:'Test address Dhaka',delivery_zone:'dhaka',payment_method:'cod'})}},window:{confirm:()=>true,location:{assign:x=>destination=x}},fetch:async(url,opts)=>{
  calls.push([url,opts]);if(url==='/api/customer/profile')return {ok:false};
  if(mode==='network')throw new Error('Network unavailable');
  if(mode==='json')return {ok:true,json:async()=>{throw new Error('bad json')}};
  if(url.startsWith('/api/product'))return {ok:true,json:async()=>({product:{id:1,name:'Test',stock:10,variants:[{id:11,stock:10,size:'M',price_paisa:10000}]}})};
  return {ok:mode!=='auth',status:mode==='auth'?401:200,json:async()=>({items:[],subtotal_paisa:10000,shipping_paisa:6000,total_paisa:16000,order_id:5})};
 }};
 vm.runInNewContext(source,ctx);await tick();await tick();
 return {nodes,calls,storage,ctx,get destination(){return destination},async select(value){await nodes.items.handlers.change({target:{closest:()=>({dataset:{index:'0'},value})}});await tick();await tick()}};
}
test('old cart variant can be selected and totals recover',async()=>{
 const h=await setup([{id:1,quantity:1}]);assert.match(h.nodes.items.innerHTML,/option|ভ্যারিয়েন্ট/i);assert.match(h.nodes.items.innerHTML,/data-action="remove"/);assert.equal(h.nodes.checkout.querySelector().disabled,true);
 await h.select('11');assert.equal(h.nodes.grand.textContent,'৳160.00');assert.equal(h.nodes.checkout.querySelector().disabled,false);assert.equal(JSON.parse(h.storage.get('bongora_demo_cart'))[0].variant_id,11);
 await h.nodes.checkout.handlers.submit({preventDefault(){}});assert.equal(h.destination,'/orders.html?placed=5');assert.deepEqual(JSON.parse(h.storage.get('bongora_demo_cart')),[]);
});
test('wrong variant remains removable',async()=>{
 const h=await setup([{id:1,quantity:1,variant_id:999}]);assert.match(h.nodes.items.innerHTML,/unavailable|পুরোনো বা ভুল/i);
 h.nodes.items.handlers.click({target:{closest:()=>({dataset:{index:'0',action:'remove'}})}});await tick();assert.equal(h.nodes.grand.textContent,'৳0.00');assert.equal(h.nodes.checkout.querySelector().disabled,true);
});
for(const mode of ['network','json','auth'])test(mode+' error ends loading and preserves removal',async()=>{
 const h=await setup([{id:1,quantity:1,variant_id:11}],mode);assert.doesNotMatch(h.nodes.items.innerHTML,/লোড হচ্ছে/);assert.match(h.nodes.items.innerHTML,/data-action="remove"/);assert.ok(h.nodes.notice.textContent);assert.equal(h.nodes.grand.textContent,'Not verified');assert.equal(h.nodes.checkout.querySelector().disabled,true);
});
test('null entries and invalid variant types do not crash',async()=>{
 const h=await setup([null,{id:1,quantity:1,variant_id:'bad'}]);assert.match(h.nodes.items.innerHTML,/option|ভ্যারিয়েন্ট/i);await h.select('11');assert.equal(h.nodes.grand.textContent,'৳160.00');
});

test('empty cart hides the delivery panel',async()=>{const h=await setup([]);assert.equal(h.nodes.checkout.closest().hidden,true);assert.equal(h.nodes.checkout.querySelector().disabled,true)});
