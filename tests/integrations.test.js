const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{stripTypeScriptTypes}=require('node:module'),{webcrypto,createHmac}=require('node:crypto');
function edge(name,values={},fetchImpl=()=>{throw Error('network should not be called')}){
 let handler;const context=vm.createContext({Deno:{env:{get:k=>values[k]},serve:h=>handler=h},fetch:fetchImpl,crypto:webcrypto,Request,Response,URL,URLSearchParams,TextEncoder,TextDecoder,Uint8Array,AbortSignal,console});
 vm.runInContext(stripTypeScriptTypes(fs.readFileSync('supabase/functions/'+name+'/index.ts','utf8')),context);return handler;
}
test('WhatsApp disabled by default',async()=>assert.equal((await edge('v360-whatsapp')(new Request('https://test.invalid'))).status,503));
test('Meta challenge checks verify token',async()=>{
 const h=edge('v360-whatsapp',{V360_WHATSAPP_RECEIVE_ENABLED:'true',META_APP_SECRET:'mock-secret',META_WEBHOOK_VERIFY_TOKEN:'mock-token'});
 const url='https://test.invalid/?hub.mode=subscribe&hub.challenge=12345&hub.verify_token=';
 assert.equal(await (await h(new Request(url+'mock-token'))).text(),'12345');
 assert.equal((await h(new Request(url+'bad'))).status,403);
});
test('Meta refuses invalid signature; maps signed event, deduplicates via upsert',async()=>{
 const calls=[],values={V360_WHATSAPP_RECEIVE_ENABLED:'true',META_APP_SECRET:'mock-secret',META_WEBHOOK_VERIFY_TOKEN:'mock-token',SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'mock-service'};
 const h=edge('v360-whatsapp',values,async(url,opts)=>{calls.push({url,opts});return new Response(url.includes('v360_channels')?'[{"company_id":"test"}]':'',{status:200})});
 const body=JSON.stringify({object:'whatsapp_business_account',entry:[{changes:[{field:'messages',value:{metadata:{phone_number_id:'1234'},messages:[{id:'message-1',from:'258841234567',type:'text',text:{body:'Olá'},timestamp:'1798670000'}]}}]}]});
 assert.equal((await h(new Request('https://test.invalid',{method:'POST',body,headers:{'x-hub-signature-256':'sha256='+'0'.repeat(64)}}))).status,401);
 assert.equal(calls.length,0);
 const sig='sha256='+createHmac('sha256','mock-secret').update(body).digest('hex');
 assert.equal((await h(new Request('https://test.invalid',{method:'POST',body,headers:{'x-hub-signature-256':sig}}))).status,200);
 assert.equal(calls.length,2);assert.match(calls[1].opts.headers.Prefer,/ignore-duplicates/);assert.equal(JSON.parse(calls[1].opts.body)[0].company_id,'test');
});
test('OpenAI disabled by default',async()=>assert.equal((await edge('v360-ai-draft')(new Request('https://test.invalid',{method:'POST',body:'{}'}))).status,503));
test('OpenAI denies unauthenticated request even when enabled',async()=>{
 const h=edge('v360-ai-draft',{V360_AI_ENABLED:'true',OPENAI_API_KEY:'mock',V360_OPENAI_MODEL:'test',V360_AI_GLOBAL_DAILY_LIMIT:'5',V360_AI_COMPANY_DAILY_LIMIT:'2'});
 assert.equal((await h(new Request('https://test.invalid',{method:'POST',body:'{}'}))).status,401);
});
test('OpenAI uses authorization, company isolation, quota and review; no real network',async()=>{
 const calls=[],values={V360_AI_ENABLED:'true',OPENAI_API_KEY:'mock',V360_OPENAI_MODEL:'test',V360_AI_GLOBAL_DAILY_LIMIT:'5',V360_AI_COMPANY_DAILY_LIMIT:'2',SUPABASE_URL:'https://db.invalid',SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'service'};
 const h=edge('v360-ai-draft',values,async(url,opts)=>{calls.push({url,opts});const body=url.includes('/auth/')?'{}':url.includes('v360_workspaces')?'[{"data":{"catalog":[{"active":true,"price":147}],"training":{},"leads":[{"name":"PRIVATE"}]}}]':url.includes('v360_reserve_ai')?'true':'{"output":[{"content":[{"type":"output_text","text":"Currículo 147 MT"}]}]}';return new Response(body,{status:200})});
 const r=await h(new Request('https://test.invalid',{method:'POST',headers:{authorization:'Bearer mock'},body:JSON.stringify({company_id:'b1111111-1111-4111-8111-111111111111',message:'quanto custa?',approved:true})}));
 assert.equal(r.status,200);assert.equal((await r.json()).review_required,true);assert.equal(calls.length,4);assert.doesNotMatch(calls[3].opts.body,/PRIVATE/);assert.equal(JSON.parse(calls[3].opts.body).store,false)
});
