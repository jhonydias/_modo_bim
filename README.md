# _modo_bim · Guia de Deploy do Apps Script

## 📋 Passo a passo (10 minutos)

### 1. Criar a planilha
1. Acesse https://sheets.google.com e crie uma planilha em branco.
2. Renomeie para algo como **"Modo BIM — Cadastros"**.
3. **Não precisa** criar a aba `Cadastros` manualmente — o script faz isso automaticamente no primeiro envio.

### 2. Abrir o editor de Apps Script
1. Na planilha, vá em **Extensões → Apps Script**.
2. Vai abrir uma nova aba com um arquivo `Code.gs` vazio.
3. Apague todo o conteúdo padrão.
4. Cole o conteúdo completo do arquivo `Code.gs` que gerei.

### 3. Configurar (opcional, se quiser mudar)
No topo do `Code.gs`, há um objeto `CONFIG` — só ajuste se quiser:
- `ADMIN_EMAIL`: já está como `jhonymarlon@gmail.com`
- `COMPANY_NAME`, `PROTOCOL_PREFIX`, etc.

### 4. Salvar e dar nome ao projeto
1. Clique em **💾 Salvar** (ou `Ctrl+S`).
2. Quando pedir, dê o nome do projeto: **"Modo BIM Backend"**.

### 5. Testar manualmente (recomendado antes de publicar)
1. No editor, no dropdown de funções (em cima, ao lado do botão ▶ Executar), selecione **`testeManual`**.
2. Clique em **▶ Executar**.
3. Vai pedir autorização — aceite (clique em "Avançado" → "Acessar projeto sem confirmar" se aparecer aviso, é normal por ser script seu).
4. Volte à planilha — uma linha de teste deve ter aparecido na aba `Cadastros`, e seu e-mail deve receber a notificação.

> ✅ Se chegou até aqui, está tudo funcionando.

### 6. Publicar como Web App
1. No editor, clique em **Implantar → Nova implantação**.
2. Em "Selecionar tipo" (engrenagem ⚙️), escolha **App da Web**.
3. Preencha:
    - **Descrição**: `v1 — produção`
    - **Executar como**: `Eu (jhonymarlon@gmail.com)`
    - **Quem tem acesso**: `Qualquer pessoa` ⚠️ (importante para o front conseguir chamar)
4. Clique em **Implantar**.
5. **COPIE A URL** que aparece — é algo como:
   ```
   https://script.google.com/macros/s/AKfyc.../exec
   ```

### 7. Conectar o front-end
1. Abra o **`js/config.js`** — é o único lugar do site que guarda o endpoint.
2. Substitua o valor de `ENDPOINT_URL` pela URL que você copiou no passo 6.
3. Salve. As três páginas de formulário (`cadastro.html`, `contrato.html`, `lista-espera.html`)
   leem daí; nenhuma delas tem a URL escrita dentro.
4. Rode `npm run check:endpoint` para confirmar que nada ficou hardcoded.

> Este passo só é necessário **uma vez**, ou ao trocar de projeto Apps Script. Publicações normais
> do backend não mudam a URL — veja abaixo.

### 8. GitHub Pages (desde a task 30)
O site é o repositório `jhonydias/_modo_bim`, branch `master`, no domínio próprio
<https://modobim.com.br> (arquivo `CNAME` e domínio configurado em **Settings → Pages**).

1. **Settings → Pages → Build and deployment → Source: GitHub Actions.** Não use mais
   "Deploy from a branch": ele publica o repositório inteiro (inclusive `script/Code.gs`, `tests/`
   e `docs/`) e não espera os testes.
2. Quem publica é o workflow `site` (`.github/workflows/site.yml`): testes → espera o backend, se o
   push mexeu nele → monta o artefato só com HTML, `img/`, `fonts/`, `js/`, `CNAME`, `robots.txt`,
   `sitemap.xml`, `favicon.svg` e `og-image.png` → publica → `npm run check:deploy -- --rapido`.
3. Arquivo novo na raiz que precise ir para o ar entra na lista do passo "Montar o site" do
   `site.yml`. O `check:deploy` acusa referência quebrada.

---

## 🔧 Como atualizar depois

**Se editar o `script/Code.gs`:**

```bash
npm run deploy
```

Só isso. O script publica o `Code.gs` do repositório e reimplanta **sempre a mesma implantação**,
então **a URL não muda** e nenhum HTML precisa ser tocado. Desde a task 27 ele também:

1. **Recusa publicar** fora do `master`, com mudança não commitada em `script/` (ou em `.clasp.json` /
   `.claspignore`), ou quando o clone está atrás do `origin/master`. O que vai para o ar é sempre um
   commit. Commits locais ainda sem push são permitidos, com aviso: o backend sai antes do push do
   front que depende dele.
2. **Carimba a versão:** gera `script/Build.gs` com o commit (o arquivo sobe para o Apps Script e é
   apagado no fim; nunca vai para o git), descreve a versão como `prod01 · <sha> · <data UTC>` e
   cria a tag `backend-v<n>` no commit. A tag sobe com `git push --follow-tags`.
3. **Confere no ar:** o GET no endpoint passa a devolver `build: { commit, commitCompleto, data, branch }`,
   e o deploy só termina verde se o commit no ar for o publicado.

**Pelo GitHub Actions (task 28):** um push no `master` que muda `script/Code.gs`,
`script/appsscript.json`, `.clasp.json` ou `.claspignore` dispara o workflow `backend`. Ele roda os
testes e o `check:deriva`. Se o backend no ar já for o do `master` (você publicou localmente antes do
push), para aí. Senão, pede aprovação no environment `apps-script-prod` e roda o mesmo
`npm run deploy`, enviando a tag no fim. Para republicar de propósito: Actions → backend → Run workflow.
Precisa do secret `CLASPRC_JSON` (conteúdo do `.clasprc.json` da conta modobimcontato) dentro desse
environment. O token cai se a senha da conta mudar ou se ficar 6 meses sem uso: refaça o
`npm run login` e atualize o secret.

**Conferir se o ar bate com o repo (task 29):** `npm run check:deriva`. O workflow `deriva` roda isso
todo dia às 08:00 de Brasília.

**Para voltar uma versão:**

```bash
npm run versoes          # lista as versões do projeto
npm run rollback -- 12   # produção passa a rodar a versão 12, na mesma URL
```

O rollback não mexe no git: o próximo `npm run deploy` publica o `master` de novo. Para manter o
rollback, reverta o commit problemático antes do próximo deploy.

Pré-requisitos (uma vez por máquina):

1. `npm install`
2. Habilitar a Apps Script API em <https://script.google.com/home/usersettings>
3. `npm run login`, entrando com **modobimcontato@gmail.com** (a conta dona do script). O token fica em
   `.clasprc.json` na raiz do repo (ignorado pelo git), não no login global do clasp. Assim, outra conta
   logada na máquina não derruba o deploy com `403 The caller does not have permission`.
   `npm run whoami` mostra com qual conta o projeto está logado.

O projeto usa o **clasp 3** (`@google/clasp` 3.4.1, versão exata no `package.json`). O deploy e o
rollback leem a saída `--json` dele (`deploymentId` e `versionNumber`). Ele aceita o `.clasprc.json` no
formato antigo (`token` + `oauth2ClientSettings`) e no novo (`tokens.default`), então o secret
`CLASPRC_JSON` vale nos dois.

> ⚠️ **Nunca use "Implantar → Nova implantação" no editor.** O trecho `AKfyc...` da URL é o **ID da
> implantação**, não o da versão: criar uma implantação nova gera uma **URL nova** e quebra os três
> formulários até alguém editar o `js/config.js`. Foi exatamente esse o problema que a task 20
> resolveu. Se precisar publicar pelo editor, use **Gerenciar implantações → ✏️ → Nova versão**.

**Se editar o `index.html` ou outra página:**
- Faça commit/push no GitHub. O workflow `site` testa, publica (~2 min) e confere o domínio.
  Teste vermelho = nada vai para o ar.

**Comandos disponíveis:**

| comando | o que faz |
|---|---|
| `npm run deploy` | publica `script/Code.gs` na implantação fixa (URL estável), com guardas de git, tag e conferência no ar |
| `npm run versoes` | lista as versões do Apps Script |
| `npm run rollback -- <n>` | aponta a implantação fixa para a versão `<n>` já existente |
| `npm run login` / `npm run whoami` | login do clasp **deste projeto** / qual conta está logada |
| `npm run pull` | traz do Apps Script o código que está no ar, para comparar com o repo |
| `npm run check:endpoint` | falha se alguma página HTML voltar a ter a URL escrita dentro |
| `npm run check:deriva` | confere se o backend no ar é o do `master` |
| `npm run check:deploy` | confere o site publicado (`-- --rapido` pula o Lighthouse; `-- --url <endereço>` para outro domínio) |

---

## 🛡️ Segurança implementada

- **Validação server-side** de CNPJ, CPF, e-mail e CEP (mesmo que o front seja burlado)
- **Rate limiting** por e-mail: máx. 3 cadastros a cada 5 minutos
- **Sanitização** de strings (remove HTML, limita tamanho)
- **Honeypot** no front (campo invisível que bots preenchem → descartado)

---

## 🐛 Troubleshooting

**"Erro 403 / Forbidden" ao testar do front:**
- Você publicou como "Apenas eu" em vez de "Qualquer pessoa". Refaça o passo 6.

**E-mail de notificação não chega:**
- Verifique a caixa de spam.
- O Gmail tem cota diária de 100 e-mails para contas gratuitas (suficiente para v1).

**Linha não aparece na planilha:**
- Veja os logs: no editor Apps Script → **Execuções** (ícone de relógio na barra lateral) → última execução → ver detalhes.

**CORS error no console do navegador:**
- O Apps Script aceita `text/plain` (não `application/json`). O HTML que gerei já está correto, mas se modificar, mantenha `'Content-Type': 'text/plain;charset=utf-8'`.

---

## 📊 Próximas evoluções (v2)

- Dashboard com Google Data Studio plugado na planilha
- Geração automática de PDF do contrato pré-preenchido
- Webhook para WhatsApp (via Twilio ou Z-API)
- Captcha (hCaptcha) se houver muito spam
- Domínio customizado: `cadastro.modobim.com.br`
