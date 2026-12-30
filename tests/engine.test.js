const test=require('node:test'), assert=require('node:assert/strict'),{initial,respond}=require('../engine');
const cases=[
['Olá','Novo',/bem-vindo/i],['Quanto custa?','Interessado',/147/],['Qual é o preço?','Interessado',/147/],['Tem promoção?','Interessado',/147/],['Já tenho um CV antigo','Interessado',/currículo antigo/],['Quero um de raiz','Interessado',/dados/],['Como pago?','Aguardando pagamento',/pagamento/],['M-Pesa','Aguardando pagamento',/pagamento/],['Já paguei','Aguardando verificação',/verificação/],['Enviei comprovativo','Aguardando verificação',/manual/],['Quero falar com humano','Atendimento humano',/encaminhar/],['Tenho reclamação','Atendimento humano',/encaminhar/],['Parar mensagens','Opt-out',/consentimento/],['Não quero mensagens','Opt-out',/consentimento/],['Fazem currículo em inglês?','Interessado',/inglês/],['Quanto tempo demora?','Interessado',/prazo/],['Que modelos têm?','Interessado',/modelos/],['Qual é o horário?','Interessado',/sábado/],['Quais serviços oferecem?','Interessado',/147/],['Quero comprar','Aguardando pagamento',/comprovativo/]];
for(const [q,stage,re] of cases)test(q,()=>{const r=respond(q,initial());assert.equal(r.stage,stage);assert.match(r.text,re)});
test('Preço alterado é reflectido',()=>{const d=initial();d.catalog[0].price=250;assert.match(respond('Quanto custa?',d).text,/250/)});
test('Produto inactivo não é apresentado',()=>{const d=initial();d.catalog[0].active=false;assert.doesNotMatch(respond('Quanto custa?',d).text,/147/)});
test('Pedido desconhecido encaminhado',()=>assert.equal(respond('xyzzy',initial()).stage,'Atendimento humano'));
test('Instâncias de teste independentes',()=>{const a=initial(),b=initial();a.catalog[0].price=300;assert.equal(b.catalog[0].price,147)});

test('Contacto moçambicano válido e autorização explícita',()=>{
 const e=require('../engine');
 for(const n of ['872077272','+258 87 207 7272','00258872077272'])assert.equal(e.mzPhone(n),'258872077272');
 for(const n of ['123','+351872077272','87x2077272','25887207727299'])assert.equal(e.mzPhone(n),'');
 assert.equal(e.eligible({consent:true,contact:'872077272',stage:'Interessado'}),true);
 assert.equal(e.eligible({consent:false,contact:'872077272',stage:'Interessado'}),false);
 assert.equal(e.eligible({consent:true,contact:'872077272',stage:'Opt-out'}),false);
});
test('CSV protege contra fórmulas e preserva aspas',()=>{
 const e=require('../engine'),s=e.leadCSV([{name:'=1+2',contact:'+258 87 207 7272',notes:'Teste "a"'}]);
 assert.match(s,/"'=1\+2"/);assert.match(s,/"'\+258 87 207 7272"/);assert.match(s,/"Teste ""a"""/);
});
test('Seguimento vencido exige consentimento e negociação aberta',()=>{
 const e=require('../engine'),l={consent:true,followup:'2026-12-30',stage:'Interessado'};
 assert.equal(e.isDue(l,'2026-12-31'),true);
 assert.equal(e.isDue({...l,followup:'2027-01-01'},'2026-12-31'),false);
 assert.equal(e.isDue({...l,stage:'Venda concluída'},'2026-12-31'),false);
 assert.equal(e.isDue({...l,consent:false},'2026-12-31'),false);
});
test('Encomendas: total em meticais e quantidade válida',()=>{
 const e=require('../engine');assert.equal(e.orderTotal(147,2),294);assert.equal(e.orderTotal(10.07,3),30.21);assert.throws(()=>e.orderTotal(147,0));assert.throws(()=>e.orderTotal(147,1.5));
});
test('Encomendas: só avança para pago depois de verificação',()=>{
 const e=require('../engine');assert.equal(e.canTransition('Aguardando pagamento','Pago'),false);assert.equal(e.canTransition('Pagamento por verificar','Pago'),true);assert.equal(e.canTransition('Pago','Em produção'),true);assert.equal(e.canTransition('Entregue','Cancelado'),false);assert.equal(e.canTransition('Cancelado','Pago'),false);
});
test('Relatório: exclui pedidos pendentes, cancelados e reembolsados das receitas',()=>{
 const e=require('../engine'),x=e.orderSummary([{status:'Pago',total:147},{status:'Entregue',total:147},{status:'Aguardando pagamento',total:147},{status:'Cancelado',total:147},{status:'Reembolsado',total:147}]);assert.deepEqual(x,{total:5,paid:2,revenue:294,pending:1,delivered:1});
});
test('Central: agrupa mensagens por contacto e detecta opt-out',()=>{
 const e=require('../engine'),rows=[{id:'1',sender:'258871111111',received_at:'2026-12-31T10:00:00Z',reply_status:'manual'},{id:'2',sender:'258871111111',received_at:'2026-12-31T11:00:00Z',reply_status:'opt_out'},{id:'3',sender:'258872222222',received_at:'2026-12-31T09:00:00Z',reply_status:'sent'}];
 const g=e.inboxGroups(rows,{'1':true});assert.equal(g.length,2);assert.equal(g[0].latest.id,'2');assert.equal(g[0].pending,1);assert.equal(g[0].optout,true);assert.equal(g[1].pending,0);
 assert.equal(e.contactKey('87 111 1111'),e.contactKey('+258871111111'));
});
test('Validade manual de subscrição distingue expirada, futura, teste e paga',()=>{
 const e=require('../engine'),p={starts_on:'2026-12-01',ends_on:'2026-12-31',payment_status:'Pago'};
 assert.equal(e.subscriptionState(p,'2026-12-31'),'Válida');
 assert.equal(e.subscriptionState(p,'2027-01-01'),'Expirada');
 assert.equal(e.subscriptionState(p,'2026-11-30'),'Futura');
 assert.equal(e.subscriptionState({...p,payment_status:'Teste'},'2026-12-31'),'Em teste');
 assert.equal(e.subscriptionState({...p,payment_status:'Pendente'},'2026-12-31'),'Pagamento pendente');
 assert.equal(e.subscriptionState({...p,payment_status:'Anulada'},'2026-12-31'),'Anulada');
 assert.equal(e.validPeriod('2026-12-31','2026-12-01'),false);
 assert.equal(e.validPeriod('2026-12-01','2026-12-31'),true);
});
