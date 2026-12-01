# Relatório de implementação: WhatsApp na Belma Studio

Data: 01/12/2026 · Escopo: expansão da aba **Redes Sociais** com o módulo **WhatsApp**, preservando o Instagram.

## Auditoria (fase 1): como estava

- **Redes Sociais** abria uma lista de "workspaces", um por empresa (Bellman, FINC, Obra Fácil). O Instagram de cada empresa vive em `/studio/social/<empresa>/…` (Posts, Calendário, Artes, Automático, Conexão).
- O Instagram usa a Graph API oficial; os tokens ficam cifrados (AES-256-GCM) no banco, e um agendador (Supabase pg_cron a cada 2 min → `/api/studio/social/tick`) gera, desenha e publica os posts.
- Stack: Next.js 16 (App Router, server actions) na Vercel; Supabase (Postgres + RLS + Storage + Vault + pg_cron); permissões por empresa (`studio.can_see_entity`, `can_write`, `is_admin`).
- **Decisão de arquitetura:** a "organização" do SaaS é a **entidade** que o Studio já usa. Assim, isolamento, permissões e auditoria vêm de graça, e uma empresa cliente no futuro é só mais uma entidade.
- **Conflito avaliado:** a raiz `/studio/social` era a lista do Instagram. Ela virou a tela de escolha, e a lista foi para `/studio/social/instagram`. **Os endereços do Instagram por empresa não mudaram.** Os nomes `instagram` e `whatsapp` passam a ser reservados (nenhuma empresa pode ter esse slug; hoje nenhuma tem).
- **Regra da Meta que muda o desenho:** a empresa só pode iniciar conversa pela API com **modelo aprovado**; texto livre só nas 24 h depois que a pessoa escreve. Por isso há três modos de envio claramente separados.

## O que foi implementado

**Tela de escolha (Redes Sociais):** cards WhatsApp e Instagram, com status de conexão. A lista vem de `src/lib/social/platforms.ts`; TikTok e YouTube já estão cadastrados como "em breve" e escondidos (incluir uma rede nova = um item na lista + a pasta da rota).

**Módulo WhatsApp** (`/studio/social/whatsapp/<empresa>`), com as 7 áreas pedidas:

1. **Visão geral:** conexão, contatos ativos/descadastrados, envios do dia e do mês contra os limites, campanhas recentes, atalhos.
2. **Campanhas:** criação (nome, descrição, modo), destinatários (todos, por etiqueta ou um a um), mensagem (do zero ou a partir de modelo, com variáveis), agendamento (API), **pré-visualização por contato** em balão de conversa com navegação e aviso de problemas, "Validar e preparar" (monta a lista final congelada, sem enviar), envio (confirmação digitando ENVIAR na API), pausar/retomar, voltar para editar, duplicar, excluir e status por destinatário.
3. **Contatos:** importação XLSX/CSV com arrastar e soltar, leitura no navegador, detecção automática das colunas e escolha manual, validação de telefone (+55), duplicados (na planilha e já cadastrados), campos vazios, **correção na própria tabela**, consentimento com a origem, etiquetas; cadastro manual; busca e filtros; descadastro manual e por palavra-chave.
4. **Modelos de mensagens:** modelos do Studio por categoria (Convites, Comunicados, Avisos, Divulgação, Cobranças, Lembretes, Personalizadas), com editor (contador, inserir variável, prévia), duplicar e excluir. Independentes das campanhas (a campanha guarda a cópia do texto). Também a lista de **modelos aprovados pela Meta** (sincronizar) e o envio de um modelo novo para aprovação.
5. **Número conectado** ("Conectar WhatsApp"): ícone, status, número, nome da conta, tipo de integração, qualidade, limite, botões Conectar, Testar conexão e Desconectar, dados do webhook, e avisos sobre número e coexistência.
6. **Histórico de envios:** por campanha, com destinatários, enviadas, entregues, lidas, falhas, pendentes e situação; últimas mensagens enviadas e recebidas.
7. **Configurações:** plano (Básico/Profissional/Empresarial, sem cobrança), limites diário e mensal, envios por minuto, país padrão, palavras de descadastro, frase de descadastro.

**Integração oficial (Cloud API, Graph v27.0):** conexão manual com validação só de leitura; token cifrado; fila com limites, ritmo por minuto, novas tentativas em limite de taxa, pausa automática em token inválido; envio de modelo (parâmetros posicionais ou nomeados) e de texto livre na janela de 24 h; webhook com verificação, assinatura HMAC, status que só avançam, mensagens recebidas, descadastro por palavra-chave e eventos repetidos ignorados; erros comuns traduzidos.

**Envio assistido:** link oficial `wa.me` com o texto pronto; abrir a conversa **não** conta como enviado; você marca "enviada" manualmente (e pode desfazer).

## O que já funciona sem a Meta

- Tela de escolha, Instagram (inalterado), contatos e importação, modelos do Studio, campanhas com prévia e validação, **envio assistido completo**, histórico e configurações.

## O que depende da configuração da Meta (você)

- Chip/número, portfólio empresarial, app, número registrado na Cloud API, token do usuário do sistema (passos 1 a 6 do guia).
- Variáveis `WHATSAPP_APP_SECRET` e `WHATSAPP_VERIFY_TOKEN` na Vercel e o webhook configurado no app (passo 7).
- Modelos aprovados pela Meta para iniciar conversas (passo 10).
- Forma de pagamento na Central de Cobrança da Meta (para mensagens de modelo).

## O que ficou pendente (por decisão ou por depender de terceiros)

- **Cadastro em 1 clique (Embedded Signup) e coexistência:** dependem da aprovação da Bellman como Tech Provider na Meta. A estrutura está pronta (`method = 'embedded_signup'`), mas o botão não foi criado para não mostrar uma conexão que ainda não funciona.
- **Caixa de entrada (responder conversas pelo Studio):** as mensagens recebidas já são gravadas; a tela de conversa não fazia parte do escopo.
- **Cobrança por plano:** os planos limitam o uso, mas não cobram.
- Mídia (imagem/documento) nas campanhas: hoje as campanhas são de texto e modelos de texto.

## Arquivos

**Criados**
- `docs/WHATSAPP-INTEGRATION.md`, `docs/WHATSAPP-IMPLEMENTATION-REPORT.md`
- `web/supabase/migrations/0016_whatsapp.sql`
- `web/src/lib/social/platforms.ts`
- `web/src/lib/whatsapp/{phone,render,sheet,labels,cloud,engine,server,webhook-signature}.ts`
- `web/src/lib/whatsapp/__tests__/{whatsapp-core,whatsapp-server}.test.ts`
- `web/src/app/api/studio/whatsapp/webhook/route.ts`
- `web/src/app/studio/(app)/social/page.tsx` (nova tela de escolha)
- `web/src/app/studio/(app)/social/whatsapp/page.tsx`
- `web/src/app/studio/(app)/social/whatsapp/[slug]/`: `layout.tsx`, `template.tsx`, `actions.ts`, `ui.tsx`, `Bubble.tsx`, `page.tsx`, `campanhas/{page,CampaignEditor,CampaignControls}.tsx`, `campanhas/[id]/page.tsx`, `contatos/{page,ImportContacts,ContactForm}.tsx`, `modelos/{page,TemplateEditor}.tsx`, `numero/{page,ConnectForm}.tsx`, `historico/page.tsx`, `configuracoes/{page,SettingsForm}.tsx`

**Alterados**
- `web/src/app/studio/(app)/social/page.tsx` → movido para `social/instagram/page.tsx` (só título e caminho de volta mudaram)
- `web/src/app/studio/(app)/social/[slug]/layout.tsx` (só o caminho "Redes Sociais · Instagram" no topo)
- `web/src/components/studio/Shell.tsx` (seletor de empresa entende a área do WhatsApp e a tela de escolha)
- `web/src/app/api/studio/social/tick/route.ts` (roda a fila do WhatsApp em paralelo, isolada)
- `web/src/app/studio/studio.css` (estilos do módulo; listas quebram linha no celular)
- `web/.env.example` (nomes das variáveis, sem valores)
- `README.md` (seção do WhatsApp)

**Migrações:** `0016_whatsapp.sql` (só cria tabelas, índices, regras de acesso e gatilhos; nada é alterado ou apagado). Aplicada no Supabase de produção.

## Testes realizados

- **100 testes automatizados** passando (`npm test`); lint e checagem de tipos sem erros; build de produção ok.
- **Ponta a ponta sem tocar em produção:** banco Supabase local criado do zero com todas as 16 migrações (todas aplicaram sem erro) e um servidor falso da Graph API. Verificado no navegador:
  - escolha de plataforma;
  - Instagram (lista e workspace com as mesmas abas);
  - conexão e teste;
  - importação com validação e correção;
  - modelos e sincronização;
  - campanha assistida (link `wa.me` com "Olá, João!…" e marcação manual);
  - campanha pela API, com o corpo enviado exatamente no formato da Meta e falha registrada com o código;
  - webhook: verificação, assinatura recusada (401), entregue/lida, status que não volta, "Sair" vira descadastro e cancela pendências, evento repetido ignorado;
  - permissões: colaborador sem acesso à Bellman, sem botões de conexão e com configurações só de leitura;
  - telas no celular (390 px, sem rolagem lateral).
- **Nenhum envio real**, nenhuma conta da Meta conectada, nenhum dado fictício gravado em produção.

## Riscos e limitações

- **Limites da Meta:** empresa nova começa com 250 pessoas por 24 h fora da janela de atendimento. O Studio vem com limite diário de 250 para não estourar.
- **Qualidade do número:** denúncias e bloqueios derrubam a qualidade e podem pausar modelos ou o número. Use só contatos que autorizaram.
- **Envio assistido:** o Studio não tem como saber se a mensagem saiu, foi entregue ou lida; só registra o que você confirma.
- **Lidas:** só aparecem quando a pessoa mantém a confirmação de leitura ligada.
- **Interrupção no meio do envio:** o envio não é repetido automaticamente (para não duplicar); a linha pede conferência manual.
- **Preços:** a Meta altera preços a cada trimestre; os valores no guia são da tabela de 01/10/2026.
- **Embedded Signup:** versões v2/v3 descontinuadas em 15/10/2026; quando for implementar, usar v4/v5.
