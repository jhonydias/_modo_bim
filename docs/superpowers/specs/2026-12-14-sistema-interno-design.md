# Design: Sistema interno da Modo BIM (substituto do Notion)

**Data:** 14/12/2026 · **Requisitos:** [`2026-12-14-sistema-interno-requisitos.md`](2026-12-14-sistema-interno-requisitos.md)
(o prompt original, com o modelo de dados, as fórmulas e as telas que este design não repete).

Marcações neste documento:
- **[decidido]**: escolhido pelo Jhony na conversa.
- **[proposta]**: decisão do autor do design, que pode ser corrigida.
- **[aberto]**: depende de resposta da Modo BIM (ver §12).

---

## 1. Intenção

Day e Joe operam a Modo BIM inteira no Notion: tarefas e horas, implantações, funil comercial, financeiro, marketing e o portal de cada cliente (BIM Brain). O Notion funciona, mas:
- tem anos e meses escritos à mão em colunas e fórmulas;
- esconde constantes de negócio dentro de fórmulas;
- duplica 8 bancos a cada cliente novo;
- usa uma conta compartilhada;
- guarda dados sensíveis sem controle.

O objetivo é um sistema próprio que faça **tudo o que elas usam hoje, com os mesmos números**, corrija esses pontos e custe praticamente zero para manter no ar.

## 2. Objetivos, não objetivos e anti-objetivos

**Objetivos**
- Paridade de uso com o Notion nas áreas listadas nos requisitos (§2 a §6 de lá).
- Cálculos idênticos aos do Notion, verificáveis por testes com os mesmos números.
- Login individual para Day e Joe e um login por pessoa do cliente no portal.
- Custo fixo de hospedagem zero, deixando o armazenamento de vídeo como único gasto.
- Uso confortável no celular para tarefas e cronômetro.

**Não objetivos (fora do MVP)**
- Editor de páginas livres no estilo Notion, views configuráveis pelo usuário, fórmulas editáveis pelo usuário.
- Integração com prefeitura para NFS-e, APIs do Instagram e YouTube, transcrição de reuniões (até resposta em §12).
- Qualquer coisa que não esteja nos requisitos (regra de ouro do prompt).

**Anti-objetivos (falha mesmo que "funcione")**
- Um cliente conseguir ver dado de outro cliente ou dado interno (financeiro, horas, tarefas).
- Perder ou alterar um número na migração: caixa, horas ou preço diferentes do Notion.
- Ficar lento a ponto de as sócias voltarem ao Notion para registrar tarefa ou hora no celular.
- Reintroduzir ano ou mês fixo em código ou tela.

## 3. Restrições

- **Custo:** usar o nível gratuito do Google ao máximo. **[decidido]**
- **Conta dona:** `modobimcontato@gmail.com`, a mesma do Apps Script dos formulários (deploy com clasp e `.clasprc.json` por projeto, como no site).
- **Cotas de conta Google gratuita** (consumer), que valem para o Apps Script executando como a conta dona:
  - 6 min por execução;
  - 20.000 chamadas de UrlFetch por dia;
  - 100 destinatários de e-mail por dia;
  - 90 min por dia de gatilhos;
  - CacheService com 100 KB por chave e no máximo 6 h.

  Todas folgadas para o volume, que é de centenas de linhas por tabela.
- Fuso `America/Sao_Paulo`, R$, dd/mm/aaaa.
- Quem mantém é o Jhony, que já mantém o site em JS, Apps Script, vitest e Playwright.

## 4. Abordagens consideradas

| | Como é | Prós | Contras |
|---|---|---|---|
| **A. Tudo no Apps Script (HtmlService)** | Telas servidas pelo próprio Apps Script, login pela conta Google do usuário | Mais simples; login nativo | Moldura (iframe) do Google; lento no celular; aviso "criado por outro usuário" no portal do cliente; isolamento de cliente difícil executando como o usuário |
| **B. Front estático + Apps Script como API** | Telas no GitHub Pages; Apps Script só recebe chamadas e lê/grava a planilha | Mesmo padrão que o site já usa (formulários → Apps Script); rápido e responsivo; sem aviso do Google; login único para sócias e clientes | Login próprio a construir (Google Sign-In + sessão); cada chamada leva 0,5 a 2 s |
| **C. Supabase + front estático** | Postgres gratuito com auth e controle de acesso por linha | Isolamento por linha nativo; SQL | Ferramenta nova para manter; plano grátis tem limites e pausa por inatividade |
| *(Original) Java 21 + Spring Boot + Postgres + React* | Do prompt | Robusto | Pesado para 2 usuárias; servidor pago; ops |

**Escolhida: B.** **[decidido]** O padrão é o que o site já usa e o Jhony domina. O desempenho fica aceitável carregando cada módulo numa chamada só. O isolamento de clientes, que a planilha não oferece, fica concentrado numa camada de autorização com testes dedicados (§8).

A camada de dados fica atrás de uma interface de repositório (`listar`, `obter`, `criar`, `atualizar`, `excluir` por entidade). Se um dia a planilha não der conta, trocar por Supabase ou Postgres muda só essa camada.

## 5. Arquitetura

```
┌─────────────────────────┐   fetch POST (text/plain, sem preflight)   ┌──────────────────────────────┐
│ Front estático (SPA)    │ ─────────────────────────────────────────► │ Apps Script "Modo BIM Sistema"│
│ GitHub Pages            │ ◄───────────── JSON ────────────────────── │ doPost: {acao, sessao, dados} │
│ sistema.modobim.com.br  │                                            │  ├ auth / autorização         │
│  • área interna (admin) │                                            │  ├ shared/ (fórmulas puras)   │
│  • portal do cliente    │                                            │  ├ repositórios               │
└──────────┬──────────────┘                                            │  └ gatilhos (backup, D+3)     │
           │ Google Sign-In (GIS) → ID token                           └──┬───────────┬──────────┬────┘
           ▼                                                              │           │          │
   accounts.google.com                                     Planilha "Base"  Planilha "Sensível"  Drive / Calendar
                                                           (1 aba/tabela)   (CPF, CNPJ…)          (arquivos, vídeos, agenda)
   Apps Script dos formulários (já existe, script/Code.gs) ──UrlFetch + segredo──► acao "leads.*"
```

### 5.1 Repositório e build **[proposta]**
- Repositório novo `modo-bim-sistema`, separado do site. Este design e os requisitos mudam para lá quando ele for criado.
- Estrutura:
  - `shared/`: fórmulas e regras puras em JS (ES modules), sem dependência de Google. Fonte única dos cálculos.
  - `shared/schema.js`: definição de todas as entidades (campos, tipos, enums com os textos exatos, relações, campo sensível sim/não). Fonte única para validação no servidor, formulários no front, cabeçalhos das abas e mapeamento da migração.
  - `gas/`: código do Apps Script (roteador, auth, repositórios, gatilhos). O `shared/` entra num bundle com esbuild, porque o Apps Script não tem módulos.
  - `web/`: SPA com Vite + React + TypeScript.
  - `migracao/`: script Node de migração do Notion.
  - `tests/`: vitest (unidade) e Playwright (E2E com a API simulada), como no site.
- **Hospedagem do front:**
  - o GitHub Pages gratuito só publica a partir de um repositório público, e o código-fonte não precisa ficar exposto. Então o repositório é **privado**, e o front sai pelo **Cloudflare Pages** (grátis com repositório privado) em `sistema.modobim.com.br`, o que exige um registro DNS.
  - Alternativa sem serviço novo: uma Action publica só o build num repositório público com Pages.
  - Em qualquer caso, o bundle do front é público por natureza. Por isso nenhuma regra de autorização nem dado vive nele; as constantes de negócio vêm da `config`, pela API.
- Rotas com hash (`#/tarefas`) e manifest de PWA para instalar no celular. O login dentro do app instalado no iPhone tem risco conhecido (ver §5.3).
- Bibliotecas sugeridas (MIT), ficando a escolha final com o builder:
  - TanStack Table: tabelas e exportação CSV;
  - FullCalendar: calendário;
  - frappe-gantt ou vis-timeline: linha do tempo;
  - Chart.js: gráficos;
  - dnd-kit: quadros kanban.
- Identidade visual: paleta oficial (Cereja #81161E, Cloud Dancer #EFEEE9, Bege, Verde, Militar #5F6245, Marrom) e fontes do site.

### 5.2 API
- Um único `doPost`. O corpo é JSON enviado como `text/plain`, o mesmo truque dos formulários do site para evitar preflight de CORS: `{ acao: "tarefas.listar", sessao: "<token>", dados: {...} }`.
- Resposta `{ ok, dados | erro }`.
- Ações por módulo, por exemplo:
  - `tarefas.listar`, `tarefas.salvar`, `tarefas.iniciar`, `tarefas.parar`;
  - `ocupacao.matriz`;
  - `portal.carregar`, `portal.pendencia.concluir`, `portal.duvida.criar`, `portal.arquivo.enviar`;
  - `leads.criar`;
  - `admin.importar`.
- Cada ação declara quem pode chamá-la (`admin`, `cliente`, `servico`), e o roteador recusa antes de executar.
- Leitura por módulo: `planejamento.carregar` devolve numa chamada tudo o que as telas de Planejamento precisam (tarefas, áreas, clientes resumidos, fases, usuários), já com os campos fx calculados. O front guarda isso em memória e filtra localmente cada view, sem nova chamada por view.

### 5.3 Login e sessão **[proposta]**
1. O front usa o Google Identity Services e obtém um ID token (JWT) do Google.
2. Ação `auth.entrar`:
   - confere o token pelo endpoint `tokeninfo` do Google (`aud` = client ID do projeto, `email_verified`, `exp`);
   - procura o e-mail na aba `usuarios`: papel `admin` ou `cliente`, com `cliente_id` no caso de cliente;
   - e-mail fora da aba recebe recusa.
3. Gera um token de sessão aleatório e grava só o hash dele na aba `sessoes`, com validade de 30 dias. Um cache de 6 h evita ler a planilha a cada chamada. O front guarda o token e envia em toda chamada.
4. Sair invalida a sessão. As admins podem revogar sessões de um usuário.
5. Confere também o `iss` do token.

**Risco a testar na F0:** o popup do Google Sign-In costuma falhar em web app instalado na tela inicial do iOS. O modo redirect exige um endereço que receba POST, e o host estático não oferece isso.
- Testar no iPhone das sócias logo na F0.
- Se falhar, o login acontece no Safari normal e a sessão de 30 dias segue valendo; ou o app não é instalado como standalone.

Consequência: **todo usuário precisa de uma conta Google** (um e-mail corporativo pode virar conta Google sem Gmail). Isso também é exigido pelos vídeos e pastas do Drive (§7), então é coerente. **[aberto: confirmar que os clientes aceitam]**

### 5.4 Dados
- **Planilha "Modo BIM · Base"**: uma aba por entidade. Linha 1 traz os ids dos campos do `schema.js`. Toda linha tem:
  - `id` (UUID);
  - `notion_id`, para a migração e para conferência;
  - `criado_em`, `atualizado_em`, `atualizado_por`.
- Relações e multi-seleções ficam numa célula como array JSON de ids ou valores.
- **Nenhuma fórmula na planilha.** Abas protegidas, editáveis só pela conta dona. Se alguém editar a planilha à mão, o servidor valida contra o schema ao ler e registra o problema.
- **Planilha "Modo BIM · Sensível"**: campos marcados como sensíveis no schema (CPF e CNPJ, estado civil, dados de quem assina, endereço), ligados por `cliente_id`. Só a conta dona acessa; nunca é compartilhada.
  - O Google já criptografa em repouso. Esta separação, mais o log, substitui a "criptografia em repouso" do prompt.
  - Toda leitura e gravação de campo sensível vai para a aba `log_acesso` (quem, quando, qual cliente, qual ação).
- **Aba `config`** (chave/valor tipado), editável na tela de Configurações:
  - motor de preço: 172 h base, +4 h por pessoa acima de 3, +16 h por serviço acima de 2, +60 h se Revit e Archicad, R$ 12.000/172 h, 20% em novembro e o mês da promoção, 6x;
  - capacidade de 60 h/mês por pessoa;
  - follow-up D+3;
  - teto de 5 implementações;
  - os dois textos de WhatsApp por região.
- **Ano de referência e data de corte ficam em cada Meta da reserva**, e não na `config` global. Cada meta já é de um ano (hoje existem 2), e um ano global mudaria em silêncio os números da meta antiga. Por isso:
  - `Custo fixo mensal` e `Projeção` são calculados a partir dos lançamentos com o ano e a data de corte **da meta**;
  - os rótulos "2027" e "2028" saem dos valores da própria meta. **[proposta]**
- **Ids das planilhas** (Base, Sensível, pasta Backups) ficam nas Propriedades do script, não numa aba. Assim uma restauração não depende do arquivo que está sendo trocado.
- **Escrita:** trava global de escrita do script (`LockService`), lê a aba, aplica e grava a linha. Gravação conflitante no mesmo registro: vale a última, e o front recarrega o registro após salvar.
- **Backup diário:** gatilho que copia as duas planilhas para uma pasta "Backups" no Drive, guardando 30 cópias. Restaurar é trocar o id da planilha nas Propriedades do script.
- **Exportação CSV:** no front, a partir da tabela em tela, de qualquer view.

### 5.5 Cálculos (campos fx)
- Todos em `shared/`, como funções puras que recebem `hoje` e a `config` como parâmetros. Nada lê relógio ou constante por conta própria.
- O servidor calcula e anexa os fx ao devolver registros. Os rollups (Σ) são calculados sobre as tabelas já carregadas, o que é barato no volume atual.
- O front importa o mesmo `shared/` só para prévia instantânea em formulários, como o preço do orçamento.
- Ocupação é a função `ocupacao(fase, ano, mes)`, gerando a matriz de qualquer intervalo de meses. Ela inclui os cenários de simulação (§6, F1), marcados como tal.

## 6. Fases (revistas a partir do prompt)

O prompt fazia a migração só na F6. Aqui **cada fase migra os seus bancos**, para que a fase entre em uso de verdade; a F6 fica com o desligamento do Notion. **[proposta]**

| Fase | Escopo |
|---|---|
| **F0 Fundação** | Repositórios; `schema.js`; camada de dados; roteador e autorização; login; `usuarios` (Day, Joe); `config`; backup; deploy (clasp + Pages); componente de tabela com CSV; casca do front. |
| **F1 Operação** | Tarefas (cronômetro, templates Geral/Cliente/Post, todas as views de Planejamento, gráficos de horas e ocupação de 60 h); Clientes sem os campos financeiros e sensíveis; Cronograma clientes (Gantt, quadro, calendário, progresso); matriz de Ocupação com **cenários de capacidade**, que substituem os 5 clientes "Simulação"; Áreas, Metas, Objetivos e Editoriais importados como tabelas simples para as relações de Tarefas funcionarem (as telas de OKR ficam para a F5); migração desses bancos. |
| **F2 Comercial** | Escritórios (questionário e motor de preço), Profissionais, Prospecção (WhatsApp por região, follow-up D+3 com lembrete diário), feedback e recompra em Clientes; **troca da integração dos formulários** (§9); notificação de lead novo por e-mail (opcional). |
| **F3 Financeiro e Admfin** | Lançamentos e todos os fx de 3.7; seletor de mês e de ano no lugar das views fixas; sócias; valor da hora; metas da reserva; rollups financeiros em Clientes e Produtos; dados sensíveis de Clientes; Home com KPIs; relatório anual com as seções de números geradas dos dados e as de texto livre ("Olhando para o próximo ano", comentários das metas) guardadas por ano e editáveis. |
| **F4 Portal do cliente** | Tabelas do portal com `cliente_id`; cronograma derivado do interno; pendências com status único; dúvidas; arquivos e vídeos no Drive; agenda do Calendar; recursos globais; testes de isolamento. |
| **F5 Marketing, Produtos, OKR** | Posts (views de calendário e painéis), Ideias, Ideias de produtos, Métricas com taxa de engajamento, catálogo de Produtos, telas de Objetivos e Metas, Reuniões com pauta. |
| **F6 Desligamento** | Conferência final de números Notion × sistema; Notion só leitura; arquivamento. |

**Convivência com o Notion [aberto]:** a proposta é que, quando uma fase entra no ar, os bancos dela passem a ser editados **só** no sistema, e o Notion daqueles bancos vire somente leitura. Sem sincronização nos dois sentidos.

## 7. Arquivos, vídeos e agenda (F4) **[proposta]**

- **Pasta por cliente no Drive da conta dona**, criada quando o cliente é cadastrado:
  - `Clientes/<nome>/Enviados pelo cliente`: compartilhada como editor com os e-mails do cliente;
  - `Entregáveis` e `Vídeos`: leitor.
- **Envio pelo portal:** o servidor abre uma sessão de *resumable upload* da API do Drive na pasta do cliente, informando a origem do front. O navegador envia o arquivo direto para o Drive, sem passar pelo Apps Script, então não há limite prático de tamanho para um `.pln`.
  - Mandar o arquivo em base64 pelo `doPost` foi descartado: o limite de memória e tempo é incerto.
  - **Spike no início da F4.** Se o CORS da sessão não funcionar, o portal mostra o botão "Abrir pasta para enviar" no Drive.
  - O sistema lista a pasta e o cliente classifica cada arquivo (Tipo e Observação), que é a tabela "Arquivos enviados".
- **Vídeos:** ficam no Drive, compartilhados só com os e-mails do cliente; o Drive converte e transmite.
  - No portal, o vídeo abre no player do Drive numa aba nova. O embed em iframe é opcional: o Safari bloqueia cookies de terceiros, e o vídeo privado não carrega embutido.
  - Isso substitui o "HLS com URL assinada" do prompt. O controle passa a ser o compartilhamento por e-mail; o link sozinho não abre o vídeo.
- **Custo:** cerca de 50 vídeos de 2 h, em 1080p de gravação de tela, dão entre 50 e 150 GB. Isso pede um plano Google One de 200 GB na conta dona; o preço atual precisa ser conferido. É o único custo recorrente do sistema.
- **Agenda:** o serviço avançado do Calendar (Calendar API v3) lê os eventos de uma agenda "Implementações".
  - O `CalendarApp` não expõe o link do Meet (`conferenceData`), por isso o serviço avançado.
  - A agenda precisa ser da conta dona ou estar compartilhada com ela.
  - O cliente de cada evento é identificado por um marcador no título ou na descrição, e o portal mostra data, hora e link do Meet. A regra exata do marcador fica para a F4.
- **Cronograma do portal derivado do interno** **[proposta]**:
  - a F1 já cria em Cronograma clientes os campos `o_que_acontece` (texto para o cliente) e `proximo_passo`;
  - o cliente vê os status internos assim: Planejada → Planejada; Em andamento, Atrasada e Aguardando cliente → Em andamento; Concluída → Concluída;
  - "Onde estamos" mostra a fase em andamento, a data fim dela e o `proximo_passo`.

## 8. Segurança e testes

- **Autorização central:** toda ação de papel `cliente` recebe o `cliente_id` **da sessão**, nunca do corpo da chamada. As ações do portal só leem e gravam linhas daquele `cliente_id`, e só nas tabelas do portal.
- **Teste obrigatório:** para cada ação de cliente, uma sessão do cliente A tenta ler ou alterar dados do cliente B e chamar ações de admin, e precisa ser recusada.
- **Chamada de serviço** (formulários → `leads.criar`): segredo compartilhado nas Propriedades dos dois scripts, comparado em tempo constante.
- **Testes:**
  - vitest para **cada fórmula** de 3.1, 3.3, 3.4, 3.7 e 3.10 com os casos de borda pedidos (vazio, divisão por zero, Treinamento, novembro, virada de ano);
  - repositórios com um falso de `SpreadsheetApp`;
  - isolamento do portal;
  - Playwright nas telas principais com a API simulada.
- **Paridade com o Notion:** na migração de cada fase, um relatório compara os totais do sistema com os do Notion (horas por cliente, caixa hoje, preço de cada orçamento) e falha se diferirem.
  - Os totais do Notion são **recalculados a partir das linhas cruas** exportadas, e não lidos dos rollups pela API. A API corta relações e rollups em 25 referências no objeto da página, e o total vem errado.
  - Fórmulas que dependem de data ("mês atual", preço de novembro) são comparadas com o mesmo `hoje` dos dois lados.

## 9. Formulários do site (F2)

Hoje `script/Code.gs`, o Apps Script dos formulários, grava na planilha e no Notion para 4 tipos:

| `tipo` | Página | Notion hoje | Destino no sistema |
|---|---|---|---|
| `orcamento` | `cadastro.html` | Orçamentos (= Escritórios) | Escritórios, Status Novo |
| `lista-espera` | `lista-espera.html` | Lista de Espera (= Profissionais) | Profissionais, Status Novo |
| `bcf-pdf` | `bcf-para-pdf.html` | Lista de Espera | Profissionais, "Como Conheceu = Conversor BCF" |
| `cadastro` | `contrato.html` | Cadastros | **[aberto]** dados contratuais de um Cliente |

A troca é só no backend dos formulários: `pushNotionPage_` passa a chamar `leads.criar` do sistema. **Nenhum HTML muda.** A gravação na planilha dos formulários e a fila de reenvio continuam iguais. O prompt pedia dois endpoints; o sistema precisa receber os quatro tipos.

## 10. Migração **[proposta]**

- Script Node em `migracao/` (o token do Notion fica em variável de ambiente, nunca no repositório):
  1. lê os bancos pela API oficial;
  2. mapeia campos pelo `schema.js`;
  3. converte "Day", "Joe" e "Day e Joe", e "Pago por: Dayana/Joe", em ids de usuário;
  4. converte relações de ids do Notion para ids novos;
  5. baixa os arquivos anexados e os envia ao Drive;
  6. envia tudo à ação `admin.importar` em lotes, de forma idempotente por `notion_id`.
- Clientes com Situação = Simulação viram cenários de capacidade.
- Os 2 textos de WhatsApp e quaisquer valores de config vêm do Notion para a aba `config`.
- Roda por fase, com o relatório de paridade (§8).

## 11. Desvios em relação ao prompt (resumo)

| Prompt | Este design | Motivo |
|---|---|---|
| Java + Spring + Postgres + React | Apps Script + Planilhas + React estático | Custo zero, stack já dominada **[decidido]** |
| DDL e views SQL | `schema.js` + layout das abas + fx em `shared/` | Não há SQL |
| HLS e URL assinada | Drive compartilhado por e-mail | Grátis e já transmite |
| Criptografia em repouso | Planilha sensível isolada + criptografia do Google + log de acesso | Apps Script não tem cifra nativa prática |
| `POST /leads/escritorio` e `/profissional` | `leads.criar` com 4 tipos, chamado pelo script dos formulários | Os formulários já passam pelo Apps Script |
| Migração só na F6 | Migração por fase, F6 = desligamento | Cada fase precisa de dados reais para entrar em uso |
| — | F0 Fundação | Login, dados e deploy vêm antes da F1 |

## 12. Em aberto

**Respondidas em 14/12/2026:** ver §14.

**Pendente para a F0:** e-mails Google de Day e Joe para a aba `usuarios`.

**Seção 11 do prompt, com a fase que cada uma bloqueia:**

| Pergunta | Bloqueia |
|---|---|
| Cliente edita algo além de pendências, arquivos e dúvidas? | F4 |
| Por quanto tempo os vídeos ficam disponíveis após o encerramento? | F4 (política de remoção de acesso) |
| NFS-e continua manual? | F3 (assumido manual) |
| Métricas de marketing manuais ou por API? | F5 (assumido manual) |
| Quantos usuários do cliente por escritório? | F4 |
| Notas de reunião com transcrição são necessárias? | F5 (assumido: sai) |

**Outras, para as fases seguintes:**
- Os clientes têm (ou aceitam criar) conta Google? (F4; ver §5.3 e §7.)
- O que o `contrato.html` deve gerar no sistema? (F2/F3; ver §9.)

## 13. Para o builder decidir

- Bibliotecas exatas de UI e gráficos.
- Organização interna do React.
- Formato do cache no front.
- Tamanho dos lotes da migração.
- Layout visual de cada tela, dentro da identidade da marca.
- Mensagens de erro.
- Nome das ações da API.

## 14. Decisões de 14/12/2026

1. **Horas de tarefa com mais de uma responsável contam inteiras para cada uma.** **[decidido]**
   - Valem nas views por pessoa: horas por sócia, carga, ocupação de 60 h.
   - **[proposta]** Nos totais por cliente, fase, área e mês, a tarefa conta **uma vez só**, como no Notion. Isso preserva a paridade de "Horas gastas" e do "Valor real da hora".
2. **O cronômetro registra cada sessão.** **[decidido]**
   - Tabela nova `apontamentos` (`tarefa_id`, `usuario_id` de quem clicou, `inicio`, `fim`).
   - Iniciar abre um apontamento; Parar fecha o apontamento aberto da pessoa naquela tarefa.
   - `Horas (num)` = Horas manuais, se preenchidas; senão Σ (fim − início) dos apontamentos fechados.
   - `Início` e `Fim` da tarefa viram derivados (primeiro início, último fim), e as views que usam "sem Fim" continuam funcionando.
   - Na migração, o Início/Fim de cada tarefa do Notion vira um apontamento.
   - **[proposta]** O `usuario_id` do apontamento serve de registro de quem clicou. A soma por pessoa segue a regra do item 1.
3. **Convivência com o Notion:** cada fase, ao entrar no ar, passa a valer só no sistema, e o Notion daquela parte vira só leitura, sem sincronização. **[decidido]** Até a F3, um cliente novo é cadastrado nos dois lugares, porque o Financeiro do Notion precisa ligar a ele.
4. **A conta dona `modobimcontato@gmail.com` é usada por Jhony, Day e Joe.** **[proposta]**
   - As três são justamente as pessoas autorizadas a ver os dados sensíveis, então a planilha sensível continua nessa conta, sem conta nova.
   - A separação em planilha própria protege contra compartilhamento acidental e contra o portal. O `log_acesso` cobre o acesso pelo sistema. O acesso direto pela conta fica no histórico de atividade do Drive.
   - Exigências: verificação em duas etapas na conta. Day e Joe passam a usar o sistema com as contas Google pessoais; a conta dona fica só para administração.
5. **Desconto de novembro pela data do cadastro do lead** (`Data do cadastro`), não pela data de hoje. **[decidido]**
   - **[proposta]** O preço é recalculado enquanto o orçamento é editado. Quando "Mapa apresentado em" é preenchido, horas, preço cheio, preço com promoção e parcela ficam **congelados** em campos próprios. Mudar a `config` depois não altera orçamento já apresentado.
   - Na conferência com o Notion, leads de novembro vão divergir de propósito, porque o Notion aplica o desconto pelo mês de hoje. O relatório de paridade precisa tratar esse caso.
