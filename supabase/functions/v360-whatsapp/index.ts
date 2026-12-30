// Public Meta webhook: authenticates the provider by HMAC, NOT by a user JWT.
// It stores supported inbound events only. No paid or outbound calls.
const env=(k:string)=>Deno.env.get(k)||"";
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const equal=(a:string,b:string)=>{if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0};
const hex=(b:ArrayBuffer)=>Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,"0")).join("");
async function checkSignature(raw:Uint8Array,signature:string,secret:string){
 if(!/^sha256=[a-f0-9]{64}$/.test(signature))return false;
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const signed=await crypto.subtle.sign("HMAC",key,raw);
 return equal("sha256="+hex(signed),signature);
}
Deno.serve(async(req:Request)=>{
 const secret=env("META_APP_SECRET"),verify=env("META_WEBHOOK_VERIFY_TOKEN");
 if(env("V360_WHATSAPP_RECEIVE_ENABLED")!=="true"||!secret||!verify)return json({status:"disabled"},503);
 const url=new URL(req.url);
 if(req.method==="GET"){
   const challenge=url.searchParams.get("hub.challenge")||"";
   if(url.searchParams.get("hub.mode")==="subscribe"&&equal(url.searchParams.get("hub.verify_token")||"",verify)&&/^\d{1,100}$/.test(challenge))return new Response(challenge,{headers:{"Content-Type":"text/plain"}});
   return json({error:"verification_failed"},403);
 }
 if(req.method!=="POST")return json({error:"method_not_allowed"},405);
 try{
   if(Number(req.headers.get("content-length")||0)>262144)return json({error:"payload_too_large"},413);
   const raw=new Uint8Array(await req.arrayBuffer());
   if(raw.length>262144)return json({error:"payload_too_large"},413);
   if(!await checkSignature(raw,req.headers.get("x-hub-signature-256")||"",secret))return json({error:"invalid_signature"},401);
   const payload=JSON.parse(new TextDecoder().decode(raw));
   if(payload.object!=="whatsapp_business_account")return json({received:true});
   const database=env("SUPABASE_URL"),svc=env("SUPABASE_SERVICE_ROLE_KEY");
   if(!database||!svc)return json({error:"not_configured"},503);
   const headers={apikey:svc,Authorization:"Bearer "+svc,"Content-Type":"application/json"};
   for(const entry of payload.entry||[])for(const change of entry.changes||[]){
     if(change.field!=="messages")continue;
     const val=change.value,phone=String(val?.metadata?.phone_number_id||"");
     if(!/^\d{4,40}$/.test(phone))continue;
     const qs=new URLSearchParams({select:"company_id,v360_companies!inner(status)",phone_number_id:"eq."+phone,enabled:"eq.true","v360_companies.status":"in.(Activa,Teste)"});
     const mappings=await fetch(database+"/rest/v1/v360_channels?"+qs,{headers});
     if(!mappings.ok)return json({error:"database_unavailable"},503);
     const channels=await mappings.json();
     if(channels.length!==1)continue;
     const rows=[];
     for(const m of val.messages||[]){
       const id=String(m.id||""),sender=String(m.from||"");
       if(!id||id.length>255||!/^\d{5,20}$/.test(sender))continue;
       const type=String(m.type||"unknown").slice(0,40);
       const body=type==="text"?String(m.text?.body||"").slice(0,4000):"[Mensagem não textual — requer atendimento humano]";
       const time=Number(m.timestamp)*1000;
       rows.push({company_id:channels[0].company_id,external_id:id,sender,message_type:type,body,received_at:Number.isFinite(time)&&time>0?new Date(time).toISOString():new Date().toISOString()});
     }
     if(rows.length){
       const write=await fetch(database+"/rest/v1/v360_inbox?on_conflict=external_id",{method:"POST",headers:{...headers,Prefer:"resolution=ignore-duplicates,return=minimal"},body:JSON.stringify(rows)});
       if(!write.ok)return json({error:"database_unavailable"},503);
     }
   }
   return json({received:true});
 }catch{return json({error:"invalid_or_unavailable"},503)}
});
