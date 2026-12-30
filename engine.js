(function(root){
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const money=n=>new Intl.NumberFormat('pt-MZ',{maximumFractionDigits:2}).format(Number(n))+' MT';
const initial=()=>({catalog:[{id:'cv',name:'Currículo profissional personalizado',price:147,description:'Escolha um modelo, envie o CV antigo ou os seus dados, efectue o pagamento e receba o currículo personalizado.',active:true}],training:{name:'Assistente CV',greeting:'Olá! Seja bem-vindo 😊',tone:'Consultivo, acolhedor e breve; perguntar uma coisa de cada vez.',process:'Solicitar CV antigo ou dados, apresentar modelos, aguardar comprovativo e confirmação humana, depois produzir o currículo.',payment:'Solicite os dados de pagamento ao responsável. Envie o comprovativo para verificação manual.',hours:'Segunda a sábado — horário a confirmar',fallback:'Vou encaminhar a sua questão para a nossa equipa.',faq:[{question:'Fazem currículo em inglês?',answer:'Podemos verificar a disponibilidade com a equipa. Prefere português ou inglês?'},{question:'Quanto tempo demora?',answer:'A equipa confirma o prazo após receber os dados e o pagamento.'}]},leads:[],sessions:[],orders:[]});
function respond(input,data,history=[]){
 const t=norm(input), cfg=data.training, items=data.catalog.filter(x=>x.active), p=items.find(x=>norm(x.name).split(/\s+/).some(w=>w.length>4&&t.includes(w)))||items[0];
 if(/\b(parar|cancelar mensagens|nao quero mensagens|opt.out|remover contacto|descadastrar)\b/.test(t))return {text:'Compreendido. Não enviaremos mais mensagens de seguimento sem novo consentimento.',stage:'Opt-out'};
 if(/comprovativo|ja paguei|paguei|transferi|recibo|confirmar pagamento/.test(t))return {text:'Obrigado. O pagamento ainda precisa de verificação pela equipa. Vou encaminhar o comprovativo para confirmação manual.',stage:'Aguardando verificação'};
 if(/reclam|fraude|devolu|reembolso|humano|atendente|responsavel|gerente|insatisfeito/.test(t))return {text:cfg.fallback+' Um responsável poderá ajudar.',stage:'Atendimento humano'};
 const faq=cfg.faq.find(f=>norm(f.question).replace(/[?]/g,'')===t.replace(/[?]/g,'')|| (norm(f.question).includes('ingles')&&t.includes('ingles')) || (norm(f.question).includes('demora')&&/demora|prazo|entrega/.test(t)));
 if(faq)return {text:faq.answer,stage:'Interessado'};
 if(/preco|quanto custa|valor|promoc|custa|quanto fica|barato|desconto/.test(t)&&p)return {text:p.name+' — '+money(p.price)+'. '+(p.id==='cv'?'Já possui um currículo antigo ou pretende criar de raiz?':'Gostaria de saber mais sobre este serviço?'),stage:'Interessado'};
 if(/m.pesa|emola|e.mola|como pago|pagamento|conta bancaria/.test(t))return {text:cfg.payment,stage:'Aguardando pagamento'};
 if(/modelo|template|design|exemplo|catalogo/.test(t))return {text:'Temos opções de modelos. '+(p?p.name+' — '+money(p.price)+'. ':'')+' A equipa pode apresentar as opções disponíveis para escolher.',stage:'Interessado'};
 if(/cv antigo|curriculo antigo|ja tenho|tenho um|de raiz|nao tenho|dados/.test(t))return {text:p?.id==='cv'?'Perfeito! Pode enviar o currículo antigo ou os dados necessários para criar o novo. Vamos apresentar os modelos para escolher.':'Obrigado! '+cfg.process,stage:'Interessado'};
 if(/horario|abrem|aberto|funcionamento/.test(t))return {text:cfg.hours,stage:'Interessado'};
 if(/quero|comprar|encomendar|contratar|aceito|avancar/.test(t))return {text:cfg.process+' '+cfg.payment,stage:'Aguardando pagamento'};
 if(/^(ola|oi|bom dia|boa tarde|boa noite|hello|hey)[!. ]*$/.test(t))return {text:cfg.greeting+' Em que serviço podemos ajudar?',stage:'Novo'};
 if(/obrigad|valeu/.test(t))return {text:'Com prazer! Se precisar de mais informações, estamos à disposição.',stage:'Interessado'};
 if(/servico|produto|vende|fazem|oferece/.test(t)&&items.length)return {text:items.slice(0,5).map(x=>x.name+' — '+money(x.price)).join('; ')+'. Qual lhe interessa?',stage:'Interessado'};
 return {text:cfg.fallback,stage:'Atendimento humano'};
}
const mzPhone=value=>{const raw=String(value||'').trim();if(!/^\+?[\d\s().-]+$/.test(raw))return '';let n=raw.replace(/\D/g,'');if(n.startsWith('00258'))n=n.slice(2);if(n.length===9)n='258'+n;return /^2588\d{8}$/.test(n)?n:''};
const eligible=lead=>Boolean(lead&&lead.consent&&lead.stage!=='Opt-out'&&mzPhone(lead.contact));
const csvCell=value=>{let s=String(value??'');if(/^[\s]*[=+@-]|^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
const leadCSV=leads=>[['Cliente','Contacto','Estado','Consentimento','Próximo contacto','Notas'],...leads.map(l=>[l.name,l.contact,l.stage,l.consent?'Sim':'Não',l.followup||'',l.notes])].map(row=>row.map(csvCell).join(';')).join('\r\n');
const today=()=>{const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Maputo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return [parts.year,parts.month,parts.day].join('-')};
const isDue=(lead,date=today())=>!!(lead.followup&&lead.followup<=date&&lead.consent&&!['Venda concluída','Perdido','Opt-out'].includes(lead.stage));
const orderStates=['Aguardando pagamento','Pagamento por verificar','Pago','Em produção','Entregue','Cancelado','Reembolsado'];
const transitions={'Aguardando pagamento':['Pagamento por verificar','Cancelado'],'Pagamento por verificar':['Aguardando pagamento','Pago','Cancelado'],'Pago':['Em produção','Entregue','Reembolsado'],'Em produção':['Entregue','Reembolsado'],'Entregue':['Reembolsado'],'Cancelado':[],'Reembolsado':[]};
const orderTotal=(price,quantity)=>{const p=Number(price),q=Number(quantity);if(!Number.isFinite(p)||p<0||p>100000000||!Number.isInteger(q)||q<1||q>1000)throw Error('Preço ou quantidade inválida.');return Math.round(p*100)*q/100};
const canTransition=(old,next)=>Boolean(transitions[old]?.includes(next));
const orderSummary=orders=>{const paid=orders.filter(o=>['Pago','Em produção','Entregue'].includes(o.status));return {total:orders.length,paid:paid.length,revenue:paid.reduce((sum,o)=>sum+Math.round(Number(o.total)*100),0)/100,pending:orders.filter(o=>['Aguardando pagamento','Pagamento por verificar'].includes(o.status)).length,delivered:orders.filter(o=>o.status==='Entregue').length}};
const inboxGroups=(inbox,handled={})=>{
 const groups=new Map();for(const m of inbox){if(!m.sender||!m.id)continue;if(!groups.has(m.sender))groups.set(m.sender,[]);groups.get(m.sender).push(m)}
 return [...groups].map(([sender,messages])=>{messages.sort((a,b)=>Date.parse(b.received_at)-Date.parse(a.received_at));const optout=messages.some(m=>m.reply_status==='opt_out');return {sender,messages,latest:messages[0],pending:messages.filter(m=>!handled[m.id]&&m.reply_status!=='sent').length,optout}}).sort((a,b)=>Date.parse(b.latest.received_at)-Date.parse(a.latest.received_at));
};
const contactKey=v=>mzPhone(v)||String(v||'').replace(/\D/g,'');
const subscriptionState=(period,date=today())=>{if(period.payment_status==='Anulada')return 'Anulada';if(period.ends_on<date)return 'Expirada';if(period.starts_on>date)return 'Futura';return period.payment_status==='Pago'?'Válida':period.payment_status==='Teste'?'Em teste':'Pagamento pendente'};
const validPeriod=(start,end)=>/^\d{4}-\d{2}-\d{2}$/.test(start)&&/^\d{4}-\d{2}-\d{2}$/.test(end)&&!Number.isNaN(Date.parse(start))&&!Number.isNaN(Date.parse(end))&&start<=end;
const exported={initial,respond,money,norm,mzPhone,eligible,leadCSV,isDue,orderStates,orderTotal,canTransition,orderSummary,inboxGroups,contactKey,subscriptionState,validPeriod,today};if(typeof module!=='undefined')module.exports=exported;else root.V360=exported;
})(typeof window==='undefined'?globalThis:window);
