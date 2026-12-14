# Requisitos: Sistema interno da Modo BIM (substituto do Notion)

> Prompt original entregue em 12/12/2026, guardado aqui sem alterações de conteúdo.
> Gerado a partir de uma leitura completa do workspace "Espaço de Modo Bim" no Notion: estrutura de páginas, 39 bancos de dados, esquemas, fórmulas, rollups, ~120 views, botões, automações, templates e permissões.
> Notion: https://app.notion.com/meet?spaceId=40b5a5ea-5c9d-8178-898e-0003ebe773f5
>
> **As decisões de arquitetura deste arquivo foram revistas** em `2026-12-14-sistema-interno-design.md`
> (stack Apps Script + front estático, vídeos no Drive etc.). Onde os dois divergem, vale o design.

---

## 1. Papel e objetivo

Construir o **sistema interno da Modo BIM**, uma consultoria de implantação BIM (Archicad/Revit) com duas sócias, **Day** e **Joe**. O sistema precisa substituir o Notion **sem perda de funcionalidade usada hoje**, reproduzindo exatamente os dados, os cálculos e as telas descritas abaixo, e corrigindo os pontos frágeis listados na seção 9.

Regra de ouro: **se não está neste documento, não construa no MVP.** Se algo aqui estiver ambíguo, pergunte antes de inventar.

---

## 2. Como o Notion é usado hoje (fluxo real)

O workspace é organizado em **Áreas**, cada uma é uma página-painel com views filtradas de bancos centrais:

| Área | Função real | Bancos que usa |
|---|---|---|
| **Home `_modo_bim`** | Painel geral: objetivos/metas, tarefas, clientes e "a Modo em números" (KPIs) | Metas, Tarefas, Clientes, Financeiro, Escritórios |
| **Planejamento** | Gestão de tarefas por semana/mês/pessoa, controle de horas, OKRs | Tarefas, Metas, Objetivos |
| **Clientes** | Operação das implantações: cronograma de fases, ocupação em h/mês, tarefas aguardando cliente | Cronograma clientes, Tarefas, Clientes |
| **Comercial** | Funil completo: Prospecção → Orçamento → Fechamento → Feedback → Recompra | Prospecção, Escritórios, Profissionais, Clientes |
| **Admfin** | Financeiro: caixa, fluxo do mês, a receber, visão mensal/anual, sócias, orçamento 2027, reserva 2028, valor da hora, relatório anual | Financeiro, Valor da hora por mês, Metas da reserva |
| **Marketing** | Calendário editorial de posts, painéis de conteúdo, ideias, métricas Instagram/YouTube | Tarefas (posts), Editoriais, Ideias, Métricas de marketing |
| **Produtos** | Catálogo de produtos/serviços e banco de ideias de produtos | Produtos e Serviços, Ideias de produtos |
| **Lançamentos** | Calendário de lançamentos (view de Tarefas filtrada pela área) | Tarefas |
| **Bim Brains** | **Portal do cliente** (1 página por cliente + 1 modelo), compartilhado com o cliente como convidado com edição | 8 bancos por portal (ver 4.4) |

### Rotina observada
1. **Lead entra** por formulário web externo (integração via API do Notion cria linhas em **Escritórios** ou **Profissionais**; automação seta `Status = Novo`). Prospecção ativa é feita à mão no banco **Prospecção** com link de WhatsApp pré-preenchido.
2. **Orçamento**: o próprio cadastro de Escritório traz um questionário de maturidade BIM, e fórmulas calculam horas estimadas, preço cheio, preço promocional e parcela 6x.
3. **Fechamento**: vira um registro em **Clientes** (dados contratuais) ligado ao orçamento de origem, aos produtos e ao Financeiro.
4. **Implantação**: cada cliente tem **fases** (Onboarding → Diagnóstico → Estruturação → Treinamento → Validação → Encerramento) no banco **Cronograma clientes**, com período, h/mês, responsável e progresso calculado pelas tarefas.
5. **Execução**: **Tarefas** ligadas a cliente, fase, área, meta e editorial; cronômetro com botões **Iniciar/Parar**; horas consolidadas por cliente, fase, pessoa e área.
6. **Portal do cliente** (BIM Brain): o cliente vê em que etapa está, cronograma, pendências dele, envia arquivos, acessa entregáveis, aulas gravadas, gravações das reuniões do piloto, dúvidas, recursos e FAQ.
7. **Financeiro**: todo lançamento (entrada/saída, previsto/realizado) com categoria, cliente, produto, nota fiscal e recorrência alimenta caixa, DRE simplificada, projeções e metas de reserva.
8. **Reunião semanal**: tarefas marcadas "Levar para reunião" formam a **Pauta**; existe atualização semanal do Notion no calendário. Notas de reunião usam o Notion AI Meeting Notes (2 registros, uso marginal).
9. **Pós-venda**: feedback (nota, depoimento, autorização de uso) e recompra (oferecer em, próxima oferta, status).

### Volume atual (para dimensionar e migrar)
Financeiro 274 · Tarefas 205 · Prospecção 87 · Arquivos enviados 33+ · Cronograma clientes 48 · Profissionais 40 · Metas 21 · Ideias 21 · Escritórios 12 · Métricas de marketing 11 · Clientes 10 (5 são "Simulação") · Aulas 10 · Entregáveis 9/portal · Áreas 9 · Produtos 8 · Cronograma do portal 6 · BIM Academy 6 · Blocos BIM 5 · Pendências do cliente 4–5 · Objetivos 4 · Valor da hora 4 · Editoriais 2 · Metas da reserva 2 · Reuniões do piloto 1.

Usuários: hoje **uma única conta compartilhada** ("Modo Bim") + convidados de clientes. Responsável é um select de texto (Day / Joe / Day e Joe), não um usuário.

---

## 3. Modelo de dados (replicar 1:1)

Notação: `campo: tipo {opções}`. `fx` = campo calculado (implementar no backend, nunca digitado). `→` = relação. `Σ` = agregação de relação.

### 3.1 Tarefas (núcleo do sistema)
- Tarefa: título
- Status: status {A fazer, Em andamento, Liberado, Aguardando cliente, Arquivado, Concluído} (grupos: a fazer / em andamento / concluído)
- Prioridade: {Alta, Média}
- Responsável: multi {Day, Joe, Day e Joe} → **migrar para relação com usuários**
- Prazo, Prazo original, Início (datetime), Fim (datetime): data
- Horas manuais: número
- Adiamentos: número
- Levar para reunião: boolean
- Links: url
- Fase: {Proposta, Onboarding, Diagnóstico, Estruturação, Treinamento, Validação, Encerramento}
- Formato: multi {Reels, Feed, Stories} (só para tarefas de post)
- → Área, → Clientes, → Metas, → Fase da Implementação (Cronograma clientes), → Editorial
- Objetivo: Σ via Metas
- Botões: **Iniciar** (Início = agora, Fim = vazio) e **Parar** (Fim = agora)
- Templates de criação: "Tarefa Geral" (padrão), "Tarefa Cliente", "Novo Post"
- fx:
  - `Horas (num)` = se Horas manuais vazio: (Fim − Início) em minutos / 60, senão Horas manuais
  - `Duração` = texto "X min" se < 60 min, senão em horas; "—" se sem dados (considera intervalo + horas manuais)
  - `Dias adiada` = max(dias entre Prazo e Prazo original, 0)
  - `Mês` = YYYY-MM do Prazo; flags `Mês atual`, `Semana atual`, `Ano atual` (comparam Prazo com hoje)
  - `Editorial (nome)` = nomes do editorial ou "Sem editorial"

### 3.2 Clientes
- Nome do Escritório: título
- Situação: {Novo, Ativo, Finalizado, Simulação}
- Dados cadastrais/contratuais: Razão social, CNPJ, Endereço, Bairro, CEP, Cidade/UF, Telefone, E-mail, E-mail da nota fiscal, Instagram, Profissão, Nacionalidade, Estado civil {Solteiro(a), Casado(a), União estável, Divorciado(a), Viúvo(a)}, Cargo, Responsável (texto), Representa a empresa como, Nome de quem assina, CPF de quem assina, E-mail de quem assina, Quem assina é o responsável? {Sim, Não}, Nº do contrato, Contrato (url), Horário preferencial, Software Atual multi {Revit, Archicad, AutoCAD, SketchUp}, Consentimento LGPD (bool)
- Pós-venda: Nota do feedback (número), Depoimento (texto), Pode usar o depoimento? (bool), Feedback coletado em (data), Recompra {A oferecer, Oferecido, Recomprou, Sem interesse}, Oferecer em (data), Próxima oferta (texto)
- → Orçamento de origem (Escritórios), → Produtos, → Financeiro, → Tarefas, → Fases da Implementação
- Σ: Receita recebida (Σ Financeiro.Recebido), A receber (Σ Financeiro.A receber), Horas gastas (Σ Tarefas.Horas)
- fx: `Valor real da hora` = Receita recebida / Horas gastas (2 casas)
- Hoje existem colunas **fixas por mês** (`h Nov/26` … `h Ago/27` = Σ das fases, e `Nov/26` … `Ago/27` = toNumber). **Não replicar como colunas**: gerar a matriz cliente × mês dinamicamente (ver 3.3).

### 3.3 Cronograma clientes (fases da implantação)
- Fase: título
- Etapa: {0. Onboarding, 1. Diagnóstico, 2. Estruturação, 3. Treinamento, 4. Validação, 5. Encerramento}
- Status: status {Planejada, Em andamento, Aguardando cliente, Atrasada, Concluída}
- Período: intervalo de datas
- Horas/mês: número
- Responsável: multi {Day, Joe}
- Índice de maturidade: % ; Relatório: url ; Observações ; Aguardando o quê: texto
- → Cliente, → Tarefas
- Σ `Progresso` = % de tarefas concluídas
- fx de ocupação por mês (hoje uma coluna por mês Nov/26…Ago/27): `round(Horas/mês × dias do Período dentro do mês / dias do mês)`, **zero quando Etapa = 3. Treinamento**. Implementar como função `ocupacao(fase, mês)` gerando qualquer mês.

### 3.4 Escritórios (orçamentos / leads PJ vindos do formulário)
- Nome Completo: título; Empresa, Telefone, E-mail, Instagram ou site, Protocolo, User Agent (texto), Recebido em (data), Criado em (sistema)
- Status: {Novo, Em negociação, Fechado, Perdido, Sumiu}; Motivo da perda {Preço, Momento/timing, Sem resposta, Escolheu concorrente, Trocou por outra ferramenta, Outro}; Tipo {Novo cliente, Recompra}; Origem {Instagram, Indicação, Prospecção WhatsApp, bim_club, Site, Cliente antigo, Outro}
- Questionário de diagnóstico (selects, manter textos exatos):
  - Produtos e Serviços (multi): Arquitetura / Interiores / Restauro e patrimônio / Urbanismo e paisagismo / Estrutura ou instalações / Gerenciamento e acompanhamento de obra / Outro
  - Software de Interesse (multi): Revit / Archicad / Navisworks / Solibri
  - Pessoas na Migração (nº); Nível da Equipe {Já possui conhecimento, Partirão do zero, Equipe mista, Iniciante}; Nível de Maturidade {A, 1, 2, 3, Já possui conhecimento, Iniciante, Equipe mista}
  - Fundamentos BIM {É visto como um software de desenho em 3D / Sabemos que é mais que software mas não saberíamos explicar / A equipe fala a mesma língua e entende uma exigência BIM / Usamos norma como referência de trabalho (ISO 19650)}
  - Modelagem e Documentação {Copia um projeto antigo / Tem um arquivo base mas cada um ajusta do seu jeito / Tem um template único do escritório}
  - Análise e Quantitativos {Apenas desenho / Tabela de áreas e para por aí / Quantitativos que usamos no orçamento / Quantitativos validados e usados em decisão de projeto}
  - Colaboração e CDE {Cada um no próprio computador / Em pasta compartilhada sem regra de nomes / Em pasta compartilhada com regra que todos seguem}
  - Troca com Complementares {PDF e DWG por e-mail ou WhatsApp / Mandamos IFC de vez em quando / Modelo federado em ambiente compartilhado / Não trabalhamos com complementares}
  - Gestão da Informação {Não existe / Algumas coisas documentadas que nem todos seguem / Existe e a equipe segue}
  - Papel e Liderança {Ninguém específico / Um coordenador acumulando com os projetos / Alguém com esse papel definido}
  - Sintoma · Retrabalho / Sintoma · Pranchas / Sintoma · Interferências: {Nunca, Às vezes, Com frequência}
  - Gargalo Atual, Expectativa com BIM, Observações: texto
- Comercial: Valor da hora (R$), Valor fechado (R$), Parcelas (nº), Vencimento 1ª parcela, Mapa apresentado em, Aceito em (datas); → Produto, → Cliente
- **Motor de preço (fx, replicar exatamente)**:
  - `Horas estimadas = 172 + 4 × max(Pessoas na Migração − 3, 0) + 16 × max(qtd de Produtos e Serviços exceto "Outro" − 2, 0) + (60 se Software de Interesse contém Revit E Archicad)`
  - `Preço cheio = round(Horas estimadas × (Valor da hora ou 12000/172) / 10) × 10`
  - `Preço com promoção = Preço cheio × 0,8 se o mês atual for novembro, senão Preço cheio`
  - `Parcela (6x) = Preço com promoção / 6`
  - `Data do cadastro = Recebido em ou Criado em`; flags `Cadastro do mês`, `Ano atual`
- Automação: ao criar, `Status = Novo`.

### 3.5 Profissionais (leads pessoa física, para treinamentos/cursos)
- Nome Completo: título; E-mail, Telefone, Empresa, Cargo, Cidade, Estado {UFs}, Objetivo, Protocolo, User Agent, Recebido em, Criado em
- Status {Novo, Contato feito, Proposta, Fechado, Perdido, Duplicado}
- Nível BIM {Nunca usei BIM, Iniciante, Menos de 6 meses, De 6 meses a 1 ano, De 1 a 3 anos, Mais de 3 anos, Intermediário}
- Software Atual {AutoCAD, SketchUp, Revit, Archicad}; Software de Interesse {Revit / Navisworks, Archicad, Revit, Ainda não sei}
- Como Conheceu {Instagram, Indicação, Comunidade bim_club, Outro, Evento, LinkedIn}; Veio do BIMClub? {Sim, Não, Não conhecia}
- fx iguais aos de Escritórios (Data do cadastro, Cadastro do mês, Ano atual). Automação: ao criar, `Status = Novo`.

### 3.6 Prospecção (outbound)
- Escritório: título; Status {A contatar, Mensagem enviada, Quer proposta, Sem interesse, Sem resposta}; Prioridade {A, B, C}
- Região {Belém (RMB), Outras cidades}; Cidade {Belém/PA, Ananindeua/PA, Marituba/PA, Castanhal/PA, Manaus/AM, São Luís/MA, Fortaleza/CE, Goiânia/GO, Cuiabá/MT}; Segmento multi {Arquitetura, Interiores, Paisagismo}; Prédio comercial {Sim, Provável, Não, Não confirmado}
- Endereço, Instagram, Site, E-mail, WhatsApp, Observações; Enviado em (data); → Orçamento (Escritórios)
- fx `Abrir conversa` = link `wa.me` com número limpo e **mensagem pré-preenchida que varia por Região** (copiar os dois textos do Notion na migração)
- fx `Follow-up em` = Enviado em + 3 dias

### 3.7 Financeiro (lançamentos)
- Descrição: título; Tipo {Entrada, Saída}; Status {Previsto, Realizado, Atrasado}; Data; Valor (R$)
- Categoria {Implementação, Treinamento, Produtos digitais, Software e ferramentas, Marketing e marca, Materiais do kit, Impostos e taxas, Fatura cartão, Operacional, Reembolso a sócias, Distribuição de lucro, Aporte das sócias, Devolução a cliente, Outros}
- Recorrência {Única, Fixa mensal, Parcelada}; Pago por {Empresa, Dayana, Joe}
- Nota fiscal {A emitir, Emitida, Enviada, Não se aplica}; Nota emitida em; Nº da NFS-e; PDF da nota
- → Cliente, → Produto (Σ Serviço = nome), → Metas da reserva
- Template: 1 template de lançamento
- fx:
  - `Saldo` = −Valor se Saída, senão Valor
  - `Recebido` = Valor se Entrada e Realizado; `A receber` = Valor se Entrada e não Realizado
  - `Contribuição sócia` = +Valor se Aporte das sócias; −Valor se Reembolso a sócias; senão 0
  - `Grupo` (DRE): Reembolso a sócias/Fatura cartão/vazio → "6. A classificar"; Devolução a cliente → "1. Receita"; Entrada (exceto Aporte) → "1. Receita"; Software e ferramentas/Impostos e taxas → "2. Custo fixo"; Materiais do kit/Treinamento/Implementação/Operacional/Produtos digitais → "3. Custo variável"; Marketing e marca → "4. Marketing e marca"; demais (aporte, distribuição) → "5. Sócias"
  - `Custo fixo mensal` = Valor/12 se Saída, ano 2027, categoria fora de {Distribuição de lucro, Reembolso a sócias, Aporte das sócias, Devolução a cliente, Materiais do kit, Implementação, Treinamento} e (Recorrência = Fixa mensal ou categoria Software/Impostos) → **parametrizar o ano**
  - `Projeção 2027` = ±Valor se Data ≤ 31/12/2027 e (Entrada ou Pago por vazio/Empresa ou categoria Distribuição de lucro/Reembolso a sócias) → **parametrizar a data de corte**
  - `Mês` (YYYY-MM), `Mês nome` (MM/YY), `Ano`, flags `Mês atual`, `Ano atual`, `Mês relativo` ("1. Este mês", "2. Próximo mês", …)
- "Caixa hoje" = Σ Saldo onde Status = Realizado e Pago por ∉ {Dayana, Joe}

### 3.8 Produtos e Serviços
- Nome: título; Tipo {Serviço, Treinamento, Produto digital}; Status {Ativo, Em desenvolvimento, Pausado}; Preço base (R$); Descrição
- → Financeiro, → Orçamentos (Escritórios), → Clientes; Σ Receita total (Σ Saldo), Σ Nº de clientes
- Itens atuais: Diagnóstico BIM, Implementação BIM, Consultoria BIM, Coordenação BIM, Criação de Templates, Criação de Bibliotecas, Treinamento BIM na Prática, Kit de Projeto BIM

### 3.9 Planejamento estratégico
- **Objetivos**: Objetivo (título), Descrição, Ciclo {S1, S2}, → Metas, Σ Progresso = média de Metas.Progresso Métrica
- **Metas**: Meta (título), Status {Planejada, Atingida, Não atingida, Arquivada}, Ciclo {S1, S2}, Data, Métrica (alvo), Alcançado; → Objetivo, → Área, → Tarefas; fx `Progresso Métrica` = Alcançado/Métrica (0 se vazio), `Semestre atual` (ano+S1/S2 da Data = de hoje), `Ano`, `Ano atual`
- **Áreas**: Nome, Criado em, → Objetivos, → Metas (Clientes, Planejamento, Admfin, Marketing, Comercial, Produtos, Lançamentos, Bim Brains)

### 3.10 Admfin auxiliares
- **Valor da hora por mês**: Mês (título), Início do mês, Receita, Custos, Horas registradas, Observação; fx Receita por hora, Custo por hora (2 casas)
- **Metas da reserva**: Meta (título), Meses de reserva, Salário por sócia 2028, Custos novos em 2028 (por mês), Retido por implementação, Retido por R$ de produto; → Lançamentos (Financeiro); Σ Custos fixos 2027 (média/mês) = Σ Custo fixo mensal, Σ Caixa projetado 31/12/27 = Σ Projeção 2027
  - `Custo mensal 2028 = 2 × Salário por sócia + Custos fixos/mês + Custos novos/mês`
  - `Valor da meta = Meses de reserva × Custo mensal 2028`
  - `Falta = max(0, Valor da meta − Caixa projetado)`
  - `Situação = "✅ Meta batida"` se Caixa ≥ Valor da meta, senão `"⏳ Falta vender"`
  - `Implementações (máx. 5) = 0 se Falta ≤ 0, senão min(5, ceil(Falta / Retido por implementação))`
  - `Vender em produtos (R$) = max(0, Falta − Implementações × Retido por implementação) / Retido por R$ de produto`

### 3.11 Marketing
- **Editoriais**: Nome (Conexão e Inspiração, Educação e Autoridade), → Tarefas
- Posts são **Tarefas** com Formato e Editorial preenchidos (template "Novo Post")
- **Ideias** (conteúdo): Ideia, Tema {YouTube, Vídeo Casa Liv, Vídeo (modelo federado), Série Archicad vs Revit, Vídeo OCA, Vídeo ZAEM, Vídeo Hélio, Conteúdo avulso}, Status {Nova, Vale fazer, Virou post, Descartada}, Ano, Obs
- **Ideias de produtos**: Ideia, Tipo {Curso, E-book ou kit, Template, Serviço, Mentoria, Outro}, Origem {Feedback de cliente, Comercial, Ideia nossa, Mercado}, Status {Nova, Vale fazer, Em desenvolvimento, Virou produto, Descartada}, Obs, Criado em
- **Métricas de marketing** (lançamento mensal manual): Mês (título), Canal {Instagram, YouTube, WhatsApp bim_club, Site}, Período, Seguidores/membros, Novos seguidores/membros, Alcance, Visualizações, Visitas ao perfil, Interações, Cliques no link, Leads gerados, Posts publicados, Investimento em anúncio (R$), CTR das miniaturas (%), Duração média (min), Tempo de exibição (h), Observações; → Posts (Tarefas); fx `Taxa de engajamento = Interações/Alcance × 100 (1 casa)`

### 3.12 Reuniões
- Nome da reunião, Participantes, Data (hoje via Notion AI Meeting Notes, 2 registros). No sistema: registro simples de reunião com pauta = tarefas com `Levar para reunião = true`.

---

## 4. Portal do cliente (BIM Brain)

Hoje é uma página por cliente, duplicada de "BIM Brain - Modelo", com **8 bancos copiados por cliente** e compartilhada com o usuário do cliente (leitura e escrita). No sistema: **um único conjunto de tabelas com `cliente_id`** e um login de cliente.

### 4.1 Estrutura da página (manter a ordem)
1. Boas-vindas: "Aqui fica tudo da implementação BIM: em que etapa estamos, o que já foi entregue, as aulas gravadas e os recursos de apoio."
2. **🗓️ Onde estamos**: etapa atual + data fim + próximo passo (derivar do cronograma)
3. **🗓️ Cronograma** (linha do tempo + tabela de etapas)
4. **✅ O que precisamos de vocês** (pendências do cliente)
5. **📅 Agenda da implementação** (hoje: embed de Google Calendar; eventos com link do Meet)
6. **Padrões atuais do escritório**: instruções passo a passo + **📂 Arquivos enviados** pelo cliente (upload)
7. **📦 Entregáveis** em abas: Documentos e arquivos · Aulas do treinamento · Projeto Piloto (Dúvidas + Gravações das reuniões)
8. **🧰 Recursos** em abas: BIM Academy (cursos) · Blocos BIM (sites) · Biblioteca BIM · FAQ
9. **💬 Fale com a Modo BIM** (contatos)

### 4.2 Tabelas do portal
- **Cronograma do portal**: Fase, O que acontece, Período, Status {Planejada, Em andamento, Concluída} → idealmente **derivar de Cronograma clientes** (hoje é digitado duas vezes)
- **O que precisamos de vocês**: Pendência, Etapa {Onboarding, Diagnóstico, Estruturação, Treinamento, Validação}, Prazo, Quem do escritório, Observação, Feito (bool ou status {Não iniciada, Em andamento, Concluído}; as duas versões coexistem, padronizar em status)
- **Arquivos enviados**: Nome, Arquivo, Tipo {Template, Manual ou norma, Nomes e pastas, Pranchas e carimbo, Biblioteca, Organograma, Fluxo de trabalho, Outro}, Observação (criado pelo cliente)
- **Entregáveis**: Entregável, Sobre, Fase {Diagnóstico, Estruturação, Treinamento, Validação, Encerramento}, Tipo {Relatório, Template, Manual, Plano, Projeto Modelo, Showroom}, Status {Em breve, Disponível}, Versão, Data, Ordem, Arquivo, Link
- **Aulas**: Aula, Nº, Módulo {01 Fundamentos, 02 Levantamento, 03 Criação, 04 Informação, 05 Documentação}, Bloco, Resumo, Vídeo, Material (arquivo), Status {Em breve, Disponível}, Data
- **Dúvidas do piloto**: Dúvida, Quem perguntou, Tema {Modelagem, Template, Documentação, Bibliotecas, Outro}, Status {Nova, Vai para a reunião, Respondida}, Resposta, Print (arquivo), Data (criação)
- **Reuniões do piloto**: Reunião, Nº, Data, Gravação, Capa, Tutoriais apresentados, Resultados da equipe
- **Recursos** (conteúdo global, não por cliente): BIM Academy (Curso, Sobre, Link, Gratuito, Plataforma {Escola Virtual Gov, Graphisoft Learn, YouTube, Outro}, Nível {Iniciante, Intermediário, Avançado}, Capa); Blocos BIM (Site, Sobre, Link, Gratuito, Formatos {Archicad (GSM), Revit (RFA), SketchUp, IFC}, Capa); Biblioteca BIM (Título, Autor, Tipo {Artigo, PDF, E-book, Norma}, Resumo, Link, Arquivo, Capa)

### 4.3 Vídeos (requisito novo)
Aulas e gravações hoje são links externos. Requisito confirmado: **guardar os vídeos da implantação por cliente, cerca de 5 vídeos de 2 h por cliente**. (Original: storage de objeto + HLS com URL assinada. Revisto no design: Drive.)

### 4.4 Permissões do cliente
Cliente vê só o próprio portal. Pode: ler tudo, marcar pendência como feita, enviar arquivos, criar dúvidas. Não vê Financeiro, Tarefas internas, horas nem outros clientes.

---

## 5. Telas e views internas (replicar)

Implementar estas visões; tipos: Tabela, Quadro (kanban), Calendário, Linha do tempo (Gantt), Galeria, Lista, Gráfico (número, coluna, barra, rosca, linha).

**Home**: metas do semestre (galeria: Semestre atual e Status = Planejada); KPIs: Caixa hoje, Recebido no mês, A receber no mês, Clientes ativos, Concluídas na semana, Funil de orçamentos; Despesa por categoria (mês), Receita por categoria, Receitas x Despesas.

**Tarefas/Planejamento**: ☀️ Hoje (Prazo = hoje); ⚠️ Atrasadas (Prazo < hoje e não Concluído/Arquivado); Semana (quadro por Status); Mês (calendário); Day / Joe (mês atual por responsável); 🤝 Por cliente (quadro agrupado por cliente, abertas); 📌 Pauta; 🔁 Adiadas (Adiamentos > 0, ano atual); ⏳ Falta lançar horas (Concluído, sem horas e sem Fim, sem Formato, Prazo ≤ hoje); Sem responsável; Sem fase; 🔗 Sem meta; Aguardando cliente; Vencendo/atrasadas; Áreas (quadro); Tarefas por meta (quadro).
Gráficos de horas: Horas no mês por sócia, Horas por área (mês), Horas por mês, Horas por pessoa (30 dias), Horas por cliente, Horas por fase, Carga por pessoa, Pendências por área, **Ocupação do mês (de 60 h por pessoa)**, Horas semana/mês por pessoa.

**Clientes (operação)**: Cronograma (Gantt, ano atual, não concluídas); Por status (quadro); Calendário; **Ocupação (h/mês)** = matriz fase/cliente × mês com totais; Histórico; quadro por cliente.

**Comercial**: Novos deste mês e Cadastros do mês (Escritórios e Profissionais); Prospecção: Funil (quadro por Status), Lista geral, Belém (RMB), Outras cidades; Orçamentos em andamento (quadro); Clientes; Feedback dos clientes; Recompra (quadro); 🧲 Funil de orçamentos (gráfico).

**Admfin**: Saldo em conta; Este mês / Entradas / Despesas; uma view por mês (Jan…Dez) → **substituir por seletor de mês**; Recebido x a receber por cliente; Parcelas a receber; Histórico por cliente; Receita por produto; Previsto (este mês e próximo); Receitas x Despesas por mês; Resultado por mês (linha); Despesas por mês e categoria; Tabela por mês; Sócias (Aportes a reembolsar, Extrato por sócia); Orçamento 2027 (entradas x saídas, saldo, receita prevista por cliente, Jan/27…Dez/27) → **substituir por seletor de ano**; Reserva 2028 (Metas, Falta para a meta, Caixa projetado); Valor da hora (Este ano, Histórico); **Relatório anual** (hoje página estática com tabelas digitadas: Financeiro, Clientes e implementações, Comercial, Marketing, Metas do 2º semestre, Olhando para o próximo ano) → gerar automaticamente.

**Marketing**: 📅 Cronograma de posts (calendário); Editoriais (quadro); 🎬 Produção e tarefas de mkt (quadro); Painel do mês (Posts do mês, Formatos, Editoriais, Status); Painel do ano (Posts por formato, por editorial, por mês, Status dos posts); Falta formato ou editorial; Ideias (quadro/lista); Métricas Instagram (Visualizações, Novos seguidores, Interações, Cliques, Posts x resultados) e YouTube (Mês a mês, Visualizações, Novos inscritos, Tempo de exibição).

**Produtos**: Catálogo; Ideias de produtos (tabela/quadro).

---

## 6. Integrações e automações a reproduzir
1. **Endpoints públicos de formulário** (substituem a integração que hoje grava no Notion): `POST /leads/escritorio` e `POST /leads/profissional`, com Protocolo, User Agent e Recebido em; ao criar, `Status = Novo`. O formulário atual (HTML multi-etapas) deve apontar para eles sem mudar a experiência.
2. **Cronômetro** Iniciar/Parar nas tarefas.
3. **Templates** de tarefa (Geral, Cliente, Post) e de lançamento financeiro.
4. **Link de WhatsApp** com mensagem por região na Prospecção; lembrete de follow-up D+3.
5. **Agenda**: integração com Google Calendar (leitura dos eventos da implantação no portal; os eventos semanais internos também estão lá).
6. Notificação interna (e-mail ou WhatsApp) quando chega lead novo, quando cliente cria dúvida ou envia arquivo (hoje não existe; marcar como opcional).

---

## 7. Requisitos não funcionais
- Usuários: Day e Joe (admin), clientes (acesso ao próprio portal). Login individual, fim da conta compartilhada.
- LGPD: CPF, CNPJ, estado civil e dados de assinatura são sensíveis; criptografar em repouso, log de acesso, consentimento já existe no cadastro.
- Fuso America/Sao_Paulo; moeda R$; datas dd/mm/aaaa.
- Responsivo (uso no celular para tarefas e cronômetro).
- Exportação CSV de qualquer tabela; backup diário.
- Volume pequeno (centenas de registros), exceto vídeos.

## 8. Migração
Script de importação via API oficial do Notion (ou export CSV) de todos os bancos acima, preservando relações por ID. Converter Responsável (texto) em usuários, Status/Selects em enums, arquivos do Notion para o storage, e **excluir os clientes com Situação = Simulação** para uma tabela de cenários.

## 9. Correções obrigatórias em relação ao Notion
1. **Anos e meses fixos**: colunas `Nov/26…Ago/27`, `h Nov/26…`, views `Jan…Dez` e `Jan/27…Dez/27`, fórmulas com `2027`, `31/12/27` e `2028` fixos. Tudo vira parâmetro (ano de referência, data de corte) ou cálculo dinâmico.
2. **Constantes escondidas em fórmulas** viram configuração editável: 172 h base, +4 h por pessoa acima de 3, +16 h por serviço acima de 2, +60 h se Revit e Archicad, R$ 12.000/172 h como valor-hora padrão, 20% de desconto em novembro, parcelamento em 6x, capacidade de 60 h/mês por pessoa, follow-up D+3, teto de 5 implementações na reserva.
3. **Portal duplicado por cliente**: unificar tabelas com `cliente_id`; o cronograma do portal deriva do cronograma interno.
4. **Simulações dentro de Clientes**: mover para módulo de cenários de capacidade (cliente hipotético, período, h/mês, responsável) que aparece na matriz de ocupação marcado como simulação.
5. **Responsável como texto** e "Pago por: Dayana/Joe": normalizar para usuários.
6. **Status de pendência** com dois formatos (checkbox e status): padronizar.
7. **Relatório anual** gerado automaticamente a partir dos dados.

## 10. Entregáveis esperados (nesta ordem)
1. Proposta de stack e arquitetura em 1 página, com custos mensais estimados de hospedagem e de armazenamento/streaming de vídeo (~10 clientes × 5 vídeos × 2 h).
2. Modelo de dados completo cobrindo as seções 3 e 4, incluindo os campos fx.
3. Testes unitários para **cada fórmula** das seções 3.1, 3.3, 3.4, 3.7 e 3.10 com casos de borda (campos vazios, divisão por zero, fase de treinamento, novembro).
4. Backlog em fases: **F1** Tarefas + Clientes + Cronograma + Ocupação; **F2** Comercial + endpoints de formulário; **F3** Financeiro + Admfin; **F4** Portal do cliente + vídeos; **F5** Marketing, Produtos, Metas/OKR; **F6** migração e desligamento do Notion.
5. Script de migração do Notion.

## 11. Premissas a confirmar com a Modo BIM
- O portal do cliente precisa de edição pelo cliente além de pendências, arquivos e dúvidas?
- Os vídeos ficam com o cliente após o encerramento? Por quanto tempo devem ficar disponíveis?
- A emissão de NFS-e continua manual ou deve integrar com prefeitura/contador?
- As métricas de marketing continuam manuais ou devem ser puxadas das APIs (Instagram/YouTube)?
- Quantos usuários do cliente acessam o portal por escritório?
- Notas de reunião com transcrição (hoje Notion AI) são necessárias ou podem sair?
