# Vendedor360+ | Powered by Closer IA

MVP de atendimento e CRM multiempresa em português de Moçambique (MZN).  
**Não pronto para produção comercial:** OpenAI, WhatsApp e cobrança estão desligados. O simulador é determinístico, não uma integração de IA generativa.

## Experimentar localmente (sem custos)
```sh
python -m http.server 8080
```
Abra http://localhost:8080 e escolha **Experimentar demonstração**. Use somente dados fictícios. Dados da demo são gravados no navegador, não no Supabase. O primeiro catálogo contém o currículo de 147 MT. A demonstração inclui superadmin simulado, catálogo, perguntas frequentes, treino, histórico, CRM e gestão de empresas.

## Supabase
Projecto dedicado existente: Closer IA. Inspeccionar tabelas antes de executar `supabase/schema.sql`; a migração cria somente tabelas prefixadas `v360_`. A chave pública e URL vão em `config.js`; jamais configurar service_role, secret key, tokens Meta ou OpenAI nesse ficheiro. Auth por email/password, registo e confirmação de email. O proprietário cria uma empresa pendente e o superadmin determina plano/estado. Cada empresa tem workspace isolado por RLS. Superadmin gere metadados, mas não pode ler o conteúdo privado de outras empresas. O controlo de revisão impede sobrescrever alterações concorrentes.

Para o primeiro superadmin, o responsável regista-se e confirma o e-mail. No SQL Editor, o administrador do projecto reserva o e-mail em `v360_internal.admin_invites` (ver atualização 0.2); o cargo é concedido apenas quando a conta tem e-mail verificado. Nunca aceitar a função de superadmin a partir do cliente. Antes de tráfego real, configurar URL/Auth redirects, SMTP, teste real do MFA do superadmin, recuperação de senha, rate limits, backups, auditoria e testes de carga.

## Vercel
O ficheiro `vercel.json` está preparado para alojamento estático. Importar o repositório Totylove/Closer-IA (actualmente público) para uma conta Vercel com plano adequado à finalidade comercial. Não activar subscrições sem autorização. Hobby não autoriza uso comercial; não usar para operação de clientes reais.

## Integrações futuras (não activas)
- WhatsApp Cloud API: servidor dedicado, verificação de webhook (assinatura HMAC, challenge), associação segura de número à empresa, deduplicação, consentimento, opt-out, templates e janela de conversa; tokens exclusivamente no servidor.
- OpenAI API: servidor autenticado, carregamento de catálogo sob RLS, limites por empresa e orçamento, respostas validadas, proteção contra prompt injection e confirmação humana de pagamentos.
- M-Pesa/e-Mola: confirmação manual inicialmente; gateway oficial somente após autorização.
- Planos Básico 497 MT/mês + 997 MT setup, Profissional 997 + 2.497 MT, Empresarial 1.997 + 4.997 MT. Preços sugeridos, faturação e quotas ainda não implementadas.

## Testes
```sh
node --test tests/*.test.js
# Teste UI opcional: requer Python Playwright e Chromium instalados
python tests/browser.py
```
Foram aprovados 24 testes do motor local e um teste de navegação simulada, incluindo preços, opt-out, pagamentos e encaminhamento humano.

## Atualização 0.2 — Superadmin e conectores

- `supabase/admin_security.sql`: convite privado de uso único, activado apenas após confirmação do e-mail. A gestão global exige TOTP/AAL2, aplicado também por RLS.
- Para autorizar uma conta nova (após a migração), inserir o e-mail confirmado pelo titular em `v360_internal.admin_invites` via SQL Editor; não colocar endereços pessoais em código público.
- `supabase/integrations.sql`: canais WhatsApp, caixa de entrada, limites de IA. Apenas a equipa autorizada pode criar associações de canais. O proprietário pode ler mensagens da sua empresa; superadmin não lê o conteúdo de outros clientes.
- O webhook `v360-whatsapp` e o endpoint `v360-ai-draft` são publicados no projecto Closer IA como Edge Functions. Ambos recusam operação por padrão; configuração das credenciais e teste real continuam pendentes.
- `v360-whatsapp`: recepção de mensagens e verificação HMAC, encaminhamento por phone_number_id e deduplicação. Não envia mensagens. Configure `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN` e `V360_WHATSAPP_RECEIVE_ENABLED=true` no Dashboard **só depois de verificar a conta e autorizar o tratamento dos dados**. Registe o phone_number_id na tabela v360_channels ligado à empresa e habilite enabled; URL do webhook: https://mhedojwjvlrtshegihci.supabase.co/functions/v1/v360-whatsapp. A ligação Meta, envio, modelos e automações de seguimento não foram activados.
- `v360-ai-draft`: rascunhos revistos por humano; não envia automaticamente mensagens, não usa o CRM ou histórico. Antes de ativar, configure `OPENAI_API_KEY`, `V360_OPENAI_MODEL`, `V360_AI_GLOBAL_DAILY_LIMIT`, `V360_AI_COMPANY_DAILY_LIMIT` e `V360_AI_ENABLED=true` no Dashboard **só com autorização do titular, depois de validar preços e limites de cobrança**. Use orçamento na conta OpenAI; limite de pedidos não equivale a limite monetário. As chamadas têm cap de entrada/saída e só são efectuadas após clique explícito.
- Nunca cole segredos em chats, código ou navegador; use os campos de secrets do serviço. Valide a privacidade, consentimento e retenção de dados, SMTP/redirects, recuperação de palavra-passe, teste TOTP real, piloto e políticas Meta antes de aceitar clientes.
- Testes locais: `node --test tests/*.test.js` (31 testes aprovados, rede simulada para conectores). Não foi realizado teste em navegador real nem envio real.

## Actualização 0.3 — Atendimento manual sem consumo de API

- CRM responsivo com edição, pesquisa, filtros, datas de seguimento e exportação CSV protegida contra fórmulas.
- Área de atendimento: gera um rascunho determinístico a partir da mensagem e do catálogo; o operador revê, altera e copia. Em conta real, pode abrir o WhatsApp com contacto móvel moçambicano e consentimento registado. A demonstração bloqueia a abertura do WhatsApp. O utilizador deve confirmar manualmente qualquer envio. Opt-out regista a revogação de consentimento e remove seguimentos.
- Não há automação de mensagens, integração Meta activa nem custo adicional de OpenAI. Pagamentos continuam sujeitos a confirmação humana.
- Para o piloto, criar empresa SmartOne — Currículos e aprovar o estado Teste; catálogo e treino são carregados na primeira abertura.

## Actualização 0.4 — Piloto automático (desligado)

Migração `supabase/autoreply.sql` acrescenta estados de resposta na caixa de entrada. O webhook com assinatura HMAC só considera eventos novos; mensagens duplicadas não são reenviadas. Se for autorizada a operação real, configurar as secrets `META_WHATSAPP_ACCESS_TOKEN`, `META_GRAPH_API_VERSION`, `V360_WHATSAPP_PILOT_PHONE_ID` (ID oficial exacto) e, por último, `V360_WHATSAPP_AUTOREPLY_ENABLED=true` apenas após validação da política de preços e do número. O piloto utiliza regras locais, não OpenAI, somente texto recente iniciado pelo cliente; não há templates ou campanhas. Opt-out é respeitado, pagamentos e casos complexos são encaminhados à caixa de entrada, envio de resultado incerto não é repetido automaticamente. O estado enviado significa aceitação pela Graph API e não confirmação de entrega. Para desligar, remover a flag. Antes de piloto real, verificar consentimento, privacidade, monitorização da caixa por humano e testar com um contacto autorizado. Não configurar credenciais em GitHub.

## Actualização 0.5 — Operação comercial, encomendas e seguimentos

- Agenda comercial com seguimentos vencidos e futuros, apenas para contactos com consentimento activo. Rascunhos para envio manual; nenhuma campanha automática.
- Encomendas associadas ao cliente e ao catálogo. Preço fixado no momento do registo, quantidade e total em MZN, histórico de mudança de estado, pagamento e reembolso com confirmação humana, produção e entrega.
- Indicadores de encomendas, valor confirmado manualmente e entrega. Não é uma integração bancária nem contabilidade certificada.
- O campo orders é guardado no workspace existente isolado por empresa; workspaces antigos sem este campo continuam compatíveis. Testes locais não fazem chamadas pagas nem transações reais.

## Actualização 0.6 — Central de atendimento

- Agrupamento das 100 mensagens recentes por contacto, com filtros de pendentes e opt-out, estado da resposta e histórico. Uma conversa revista não implica envio nem entrega.
- Importação explícita para o CRM com consentimento de seguimento desactivado por padrão, sem criar clientes duplicados pelo número. Opt-out bloqueia a preparação de seguimentos na central.
- Preparação de resposta local a partir de mensagem recebida; revisão humana e cópia manual. A demonstração contém três conversas fictícias, não liga ao WhatsApp.
- O backend continua desactivado para envio real até autorização Meta, tokens e verificação. Nenhuma chamada paga.

## Actualização 0.7 — Subscrições manuais

- Registo de períodos por empresa, plano, datas, valor em MZN e estado de pagamento. Confirmar ou anular pendências manualmente; histórico preservado.
- Tabela `v360_subscription_periods` com RLS: proprietário lê apenas a própria empresa; escrita administrativa exige AAL2 e cargo superadmin. Não há eliminação pelo cliente.
- Indicadores administrativos de períodos, pendências e pagamentos confirmados. Os períodos não activam/desactivam empresas, não fazem débito nem são facturas fiscais. Validade é exibida, suspensão continua manual.
- A autenticação do superadmin e integração Meta continuam pendentes. Sem contratação paga e sem mensagens reais de teste.
