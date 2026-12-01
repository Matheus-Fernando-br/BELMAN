# Bellman

Site institucional da **Bellman** — *Technology meets business.* Apresenta a empresa e o seu ecossistema de produtos, **FINC** (gestão financeira e fiscal) e **Obra Fácil** (gestão para a construção civil), com formulário de contato entregue no Telegram.

| Parte | Pasta | Tecnologia | Hospedagem |
| --- | --- | --- | --- |
| Site | [`web/`](web) | Next.js 16 (App Router), React 19, TypeScript, CSS Modules | Vercel |
| API | [`api/`](api) | Node.js 22, Express 5, Zod | Render |

```text
Navegador ──POST /api/contact──▶ API Bellman (Render) ──▶ Telegram Bot API
                                        │
                                        └─(fallback)─▶ relay do portfólio (/api/send-message) ──▶ Telegram
```

O contato usa o mesmo bot do Telegram da Dev Zone. O token existe **somente** no backend; o site recebe apenas a URL pública da API.

## Rodar localmente

```bash
cd api && cp .env.example .env && npm install && npm run dev   # http://localhost:3001/api/health
cd web && cp .env.example .env.local && npm install && npm run dev  # http://localhost:3000
```

Verificações (também rodam no CI): `api: npm test` · `web: npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

## Variáveis de ambiente

**API (Render):** `ALLOWED_ORIGINS` (domínios do site, separados por vírgula), `TELEGRAM_TOKEN` e `TELEGRAM_CHAT_ID` (envio direto, os mesmos da Dev Zone) ou `CONTACT_RELAY_URL` (relay que já possui as credenciais), `NODE_ENV=production`. O modo ativo aparece em `GET /api/health`.

**Site (Vercel):** `NEXT_PUBLIC_API_URL` (URL pública da API) e, opcionalmente, `NEXT_PUBLIC_SITE_URL`.

## Identidade visual

- Logo e assinatura "a project by bellman" vetorizados dos arquivos oficiais ([`web/src/lib/logo-paths.ts`](web/src/lib/logo-paths.ts)); o símbolo de rede é desenhado em SVG ([`Logo.tsx`](web/src/components/Logo.tsx)).
- Abertura animada e hero recriam o vídeo da marca: os nós surgem, as conexões se desenham e o wordmark entra em foco.
- Paleta monocromática (`#000000`, `#FFFFFF`, `#F5F5F5`, `#222222`, `#777777`, `#E5E5E5`), Manrope nos títulos e Inter no texto, tokens em [`globals.css`](web/src/app/globals.css).
- Animações respeitam `prefers-reduced-motion`; o conteúdo continua visível sem JavaScript.

## Bellman Studio (`/studio`)

Central de gestão da holding e dos produtos. Acesso pelo link "Bellman Studio" no rodapé; não existe cadastro público.

- **Código:** `web/src/app/studio` (telas), `web/src/proxy.ts` (protege `/studio`), `web/src/lib/studio` (sessão, permissões, filtro).
- **Banco:** Supabase (projeto `BELLMAN STUDIO`). Migrações em [`web/supabase/migrations`](web/supabase/migrations). Toda tabela tem RLS; papéis `admin` (Sócio/Admin), `collaborator` e `viewer`, com acesso opcional limitado por produto; auditoria automática em `audit_log`.
- **Produtos** vêm da tabela `entities`: um produto novo é cadastrado em Configurações, sem mudar código.
- **Segurança:** login só no servidor (cookies httpOnly), sessão de 12 h, 2FA (TOTP) opcional, bloqueio de 15 min após 5 senhas erradas, senha forte obrigatória.

| Variável (Vercel) | Descrição |
| --- | --- |
| `SUPABASE_URL` | URL do projeto Supabase |
| `SUPABASE_PUBLISHABLE_KEY` | Chave pública do Supabase |
| `SUPABASE_SECRET_KEY` | **Secreta.** Necessária só para enviar convites pelo Studio. Cadastre como *Sensitive* na Vercel. |

### Financeiro (Fase 1)

`/studio/financeiro` (somente Sócio/Admin): visão geral, lançamentos (contas a pagar e a receber com previsto x realizado, comprovante até 4 MB), fluxo de caixa com saldo projetado, resultados por produto com rateio e DRE mês a mês (receita, impostos, despesas por grupo, resultado e margem), orçamento por categoria, recorrentes (geram lançamentos previstos para 6 meses), aportes dos sócios e planejamento (burn rate, runway, margem, ponto de equilíbrio, cenários). Categorias, contas e regras de rateio ficam em Configurações → Financeiro. Valores em centavos; regras de acesso e auditoria no banco ([`0002_finance.sql`](web/supabase/migrations/0002_finance.sql)).

### Integração com os produtos (somente leitura)

O Studio lê métricas e pagamentos dos produtos por um canal **assinado e cifrado** ([`product-link.ts`](web/src/lib/studio/product-link.ts), mesmo protocolo de `backend/src/services/studioLink.js` do Obra Fácil): HMAC-SHA256 com chaves derivadas (HKDF) de um segredo que nunca trafega, anti-replay (horário + nonce) e resposta em AES-256-GCM amarrada ao pedido. Só agregados e códigos pseudônimos; nenhum dado pessoal.

- Sincroniza todo dia às 6h (Vercel Cron → `/api/studio/sync`, protegido por `CRON_SECRET`) e pelo botão "Sincronizar agora" na página do produto.
- Pagamentos aprovados viram receita realizada no Financeiro (idempotente por `external_ref`; estornos cancelam o lançamento).
- Segredos por produto: `STUDIO_SECRET_<SLUG>` (ex.: `STUDIO_SECRET_OBRA_FACIL`), só na Vercel, marcados como *Sensitive*.

### Operações, Desenvolvimento e Vendas (Fases 2 e 3)

- **Operações** (`/studio/operacoes`): agenda dos próximos 30 dias (tarefas, reuniões, contas a pagar/receber, contratos vencendo, posts agendados), tarefas e rotinas (tarefas que se repetem: ao concluir, a próxima é criada pelo banco), processos como "como fazer" ligados às tarefas, clientes e onboarding, reuniões. Migração [`0014`](web/supabase/migrations/0014_operations_routines.sql).
- **Desenvolvimento** (`/studio/desenvolvimento`): em duas partes. **Chamados**: qualquer pessoa do Studio abre uma sugestão de melhoria, problema ou dúvida sobre um sistema, com até 2 imagens (bucket privado `ticket-files`, 5 MB cada); quem abriu vê os próprios chamados e a resposta, Sócio/Admin vê a fila (com o número de abertos no menu), responde, envia para o Backlog e fecha; ao fechar, as imagens são apagadas ([`0015`](web/supabase/migrations/0015_tickets.sql)). **Engenharia**: backlog com anexos, versões com checklist de QA, projetos, infraestrutura e formulários públicos de feedback (`/feedback/<token>`, com anti-spam).
- **Vendas** (`/studio/vendas`): central comercial e de relacionamento em 5 seções: Dashboard comercial, Contatos (empresas, lojas, parceiros, profissionais e prestadores; PF/PJ; ligados à Bellman, FINC, Obra Fácil ou Compartilhado), Contratos e documentos (arquivo no bucket privado `sales-files`, ligado ao contato, com validade), Materiais de divulgação (biblioteca por empresa e finalidade) e Marketing e campanhas. O funil de leads (CRM) e as assinaturas dos produtos continuam acessíveis pelo Dashboard comercial; "Concluir venda" cria cliente, contrato, contas a receber e onboarding (`studio_win_lead`).
- **Planejamento** (`/studio/planejamento`, só Sócio/Admin): simulador com cenários (conservador, realista, otimista e personalizados) para 12, 24 e 36 meses. Preços vêm de `product_plans` (sincronizados do produto, ou cadastrados na página do produto quando não há integração); despesas vêm do Financeiro (média dos 3 últimos meses, por grupo), com rateio das despesas da holding/compartilhadas; impostos por alíquota; distribuição entre sócios com reservas e gratificações. Mostra o caixa de hoje (Financeiro), o menor caixa do período e uma planilha mês a mês (faturamento, impostos, despesas por grupo, entradas e saídas pontuais, lucro e caixa no fim de cada mês) que pode ser baixada para o Excel (.csv). As hipóteses ficam em `planning_scenarios` e nunca alteram os registros oficiais. Migrações [`0012`](web/supabase/migrations/0012_sales_repository.sql) e [`0013`](web/supabase/migrations/0013_planning.sql).
- Migrações [`0005`](web/supabase/migrations/0005_operations_dev.sql), [`0006`](web/supabase/migrations/0006_sales.sql) e [`0008`](web/supabase/migrations/0008_contract_cancel.sql).

## WhatsApp (`/studio/social/whatsapp`)

A aba Redes Sociais abre a escolha entre **WhatsApp** e **Instagram** (o Instagram continua em `/studio/social/<empresa>`, sem mudanças). O WhatsApp de cada empresa tem visão geral, campanhas com pré-visualização por contato, contatos (importação XLSX/CSV com validação), modelos de mensagens, número conectado (API oficial da Meta — Cloud API), histórico e configurações. Envia de dois jeitos: **assistido** (abre a conversa no `wa.me` com o texto pronto; você confirma o envio) ou pela **API oficial** com modelo aprovado. O token fica cifrado no banco; o webhook (`/api/studio/whatsapp/webhook`) exige `WHATSAPP_APP_SECRET` e `WHATSAPP_VERIFY_TOKEN`. Guia completo de configuração, custos e riscos: [`docs/WHATSAPP-INTEGRATION.md`](docs/WHATSAPP-INTEGRATION.md); relatório: [`docs/WHATSAPP-IMPLEMENTATION-REPORT.md`](docs/WHATSAPP-IMPLEMENTATION-REPORT.md). Migração [`0016`](web/supabase/migrations/0016_whatsapp.sql).

## Redes Sociais (`/studio/social`)

Por produto (Obra Fácil, FINC…), 5 abas (Artes só nos produtos com kit visual):

| Aba | Para quê |
| --- | --- |
| **Posts** | Criar um post agora (tema opcional), ver o que está para revisar, agendado e publicado (com alcance e curtidas). Abrir um post: editar legenda, hashtags e textos das imagens, mudar a data, aprovar, pedir para a IA refazer. |
| **Artes** (Obra Fácil e FINC) | Artes avulsas na identidade visual de cada app. Obra Fácil: laranja #F57C00, grafite #2D2D2D, Montserrat, capacete em marca-d'água, faixas diagonais e o slogan. FINC: verde #00924C, grafite #2B2A2C, logo e símbolo oficiais (de finc-seven.vercel.app/marca). Os temas ficam em `shared/social-templates/obra-facil-modelos.ts` (`TEMAS`); para um produto novo, basta um tema e os arquivos da marca. Em todos: 6 modelos (logotipo, foto com frase, título com ícone, número + texto, três itens com ícones, aviso/novidade) em post quadrado, retrato ou story. Prévia na hora e botão **Baixar PNG**; `*asteriscos*` deixam o trecho na cor de destaque. Os posts automáticos desses produtos também saem no kit. Nada é salvo no servidor. |
| **Calendário** | Mês/semana; arrastar um post para outro dia muda a data; “+” cria um post naquele dia. |
| **Automático** | Liga/desliga, dias, horário, carrossel ou imagem única, e se você revisa antes (padrão) ou publica sozinho. Embaixo, o estilo da marca que a IA segue. |
| **Conexão** | O token do Instagram (colar/trocar quando vencer; aviso 10 dias antes) e a chave da IA. Os dois ficam cifrados e nunca voltam para a tela. |

**Como funciona (só imagens, sem servidor extra):** tudo roda na Vercel. A cada 2 minutos o Supabase (pg_cron + pg_net) chama `/api/studio/social/tick` com um token que só existe no Vault do Supabase; ações no Studio também disparam o processamento na hora. A fila (`social_jobs`) cuida de: escrever o texto (Claude, só texto, com lint local e no máximo 1 correção), desenhar as imagens (Satori + resvg + sharp, templates em [`shared/social-templates`](shared/social-templates), sem IA), publicar pela Graph API oficial (cota, espaçamento de 2 min, backoff), conferir/renovar o token todo dia e coletar métricas (24 h, 72 h, 7 dias, depois semanal até 30 dias). Posts automáticos são criados N dias antes do horário e, por padrão, só publicam depois de aprovados.

- **Segurança:** token do Instagram e chave da IA cifrados (AES-256-GCM, chave derivada da `STUDIO_ENCRYPTION_KEY`) no schema `studio_private`, sem acesso do navegador; auditoria sem segredos. Só APIs oficiais da Meta: nada de curtir, seguir, comentar em perfis de terceiros, DM em massa ou login no instagram.com.
- **Quem escreve os textos:** sem chave da Anthropic, uma tarefa agendada do Claude (plano do usuário, sem custo por post) roda de hora em hora, das 7h às 23h, pega os posts em `draft` e grava os textos; o site desenha as imagens em seguida. Com a chave colada em Conexão, o próprio site escreve na hora (cobrado por uso, centavos de dólar por post; o gasto vai para o Financeiro). Vercel e Supabase no plano grátis.
- **Banco:** [`0009_social.sql`](web/supabase/migrations/0009_social.sql) e [`0010_social_simple.sql`](web/supabase/migrations/0010_social_simple.sql). Código: [`web/src/lib/social`](web/src/lib/social) e [`shared/social`](shared/social).
- **Kit visual por produto:** o Obra Fácil tem desenho próprio ([`shared/social-templates/obra-facil.ts`](shared/social-templates/obra-facil.ts)); os posts automáticos dele (carrossel, imagem única e stories) já saem nessa identidade. Os outros produtos seguem os templates genéricos com a paleta do estilo da marca. Para dar kit a outro produto: um desenho novo em `KITS` e o slug em `KIT_SLUGS` ([`obra-facil-modelos.ts`](shared/social-templates/obra-facil-modelos.ts)). Fonte Montserrat (OFL) embutida; ícones do Ionicons (MIT).
- **Vídeo (Reels) fica para depois:** a versão com worker (Remotion, FFmpeg, voz e legendas) está guardada no branch `social-worker-video`.
