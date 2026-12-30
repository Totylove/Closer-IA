// Public Meta webhook: authenticates the provider by HMAC, NOT by a user JWT.
// Inbound storage plus an explicitly gated pilot auto-reply. No outbound calls by default.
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
const normalize=(s:string)=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
const optOut=(body:string)=>/\b(parar|cancelar mensagens|nao quero mensagens|opt.out|remover contacto|descadastrar|stop)\b/.test(normalize(body));
function pilotReply(body:string,data:any){
 const t=normalize(body),p=data?.catalog?.find((x:any)=>x.id==="cv"&&x.active&&Number(x.price)>0);
 if(!p)return null;
 if(/comprovativo|paguei|transferi|recibo|reembolso|reclam|fraude|humano|atendente|responsavel|gerente|insatisfeito/.test(t))return null;
 if(/preco|quanto custa|valor|custa|quanto fica|promoc/.test(t))return "Olá! Sou o assistente automático. "+String(p.name).slice(0,120)+" — "+Number(p.price)+" MT. Já tem um currículo antigo ou pretende criar de raiz?";
 if(/^(ola|oi|bom dia|boa tarde|boa noite)[!. ]*$/.test(t))return "Olá! Sou o assistente automático de currículos. Já tem um CV antigo ou quer criar um de raiz?";
 if(/cv antigo|curriculo antigo|ja tenho|de raiz|nao tenho/.test(t))return "Perfeito! A nossa equipa apresenta os modelos disponíveis e confirma o processo. Pode pedir atendimento humano a qualquer momento.";
 if(/modelo|template|design|exemplo/.test(t))return "A nossa equipa pode apresentar os modelos disponíveis para escolher. Prefere um estilo moderno ou clássico?";
 // Unrecognised messages, contact/payment questions and attachments stay with a human.
 return null;
}
async function replyToNew(database:string,headers:Record<string,string>,phone:string,row:any){
 const patch=async(status:string,text?:string,external?:string)=>{
   const q=new URLSearchParams({external_id:"eq."+row.external_id,company_id:"eq."+row.company_id});
   await fetch(database+"/rest/v1/v360_inbox?"+q,{method:"PATCH",headers,body:JSON.stringify({reply_status:status,...(text?{reply_text:text}:{}),...(external?{reply_external_id:external}:{})})});
 };
 if(row.message_type==="text"&&optOut(row.body)){await patch("opt_out");return}
 // Explicit per-number pilot allowlist and a server-wide kill switch; no marketing templates.
 const token=env("META_WHATSAPP_ACCESS_TOKEN"),version=env("META_GRAPH_API_VERSION");
 if(env("V360_WHATSAPP_AUTOREPLY_ENABLED")!=="true"||phone!==env("V360_WHATSAPP_PILOT_PHONE_ID")||!token||!/^v\d{1,3}\.\d{1,2}$/.test(version))return;
 const age=Date.now()-Date.parse(row.received_at);
 if(row.message_type!=="text"||!Number.isFinite(age)||age< -60000||age>23*3600*1000){await patch("human");return}
 const q=new URLSearchParams({company_id:"eq."+row.company_id,sender:"eq."+row.sender,reply_status:"eq.opt_out",select:"id",limit:"1"});
 const blocked=await fetch(database+"/rest/v1/v360_inbox?"+q,{headers});
 if(!blocked.ok||!Array.isArray(await blocked.clone().json())||(await blocked.json()).length){await patch("skipped");return}
 const wq=new URLSearchParams({company_id:"eq."+row.company_id,select:"data"});
 const workspace=await fetch(database+"/rest/v1/v360_workspaces?"+wq,{headers});
 if(!workspace.ok){await patch("human");return}
 const data=(await workspace.json())[0]?.data,answer=pilotReply(row.body,data);
 if(!answer){await patch("human");return}
 try{
  const response=await fetch("https://graph.facebook.com/"+version+"/"+phone+"/messages",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({messaging_product:"whatsapp",recipient_type:"individual",to:row.sender,type:"text",text:{preview_url:false,body:answer}}),signal:AbortSignal.timeout(8000)});
  if(!response.ok){await patch("failed",answer);return}
  const result=await response.json(),id=result?.messages?.[0]?.id;
  await patch(typeof id==="string"?"sent":"failed",answer,typeof id==="string"?id:undefined);
 }catch{await patch("failed",answer)}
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
       rows.push({...(type==="text"&&optOut(body)?{reply_status:"opt_out"}:{}),company_id:channels[0].company_id,external_id:id,sender,message_type:type,body,received_at:Number.isFinite(time)&&time>0?new Date(time).toISOString():new Date().toISOString()});
     }
     if(rows.length){
       const active=env("V360_WHATSAPP_AUTOREPLY_ENABLED")==="true";
       const write=await fetch(database+"/rest/v1/v360_inbox?on_conflict=external_id",{method:"POST",headers:{...headers,Prefer:"resolution=ignore-duplicates,return="+(active?"representation":"minimal")},body:JSON.stringify(rows)});
       if(!write.ok)return json({error:"database_unavailable"},503);
       // Only newly inserted messages may trigger a reply. No retry after an uncertain send.
       if(active){const inserted=await write.json();if(Array.isArray(inserted)){for(const row of inserted)if(row.company_id===channels[0].company_id&&rows.some(x=>x.external_id===row.external_id))await replyToNew(database,headers,phone,row);}}
     }
   }
   return json({received:true});
 }catch{return json({error:"invalid_or_unavailable"},503)}
});
