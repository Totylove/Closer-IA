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

Para o primeiro superadmin, o responsável regista-se e confirma o e-mail. No SQL Editor, apenas o administrador do projecto deve inserir o UUID confirmado em `v360_admins` (ver comentário no SQL). Nunca aceitar a função de superadmin a partir do cliente. Antes de tráfego real, configurar URL/Auth redirects, SMTP, MFA do superadmin, recuperação de senha, rate limits, backups, auditoria e testes de carga.

## Vercel
O ficheiro `vercel.json` está preparado para hosting estático. Importar o repositório Totylove/Closer-IA (actualmente público) para uma conta Vercel com plano adequado à finalidade comercial. Não activar subscrições sem autorização. Hobby não autoriza uso comercial; não usar para operação de clientes reais.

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
