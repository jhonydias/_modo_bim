/**
 * Peças comuns ao deploy e ao rollback do backend Apps Script (tasks 20 e 27).
 *
 * As funções puras (avaliarGit, lerDeploy, descricaoDaVersao, gerarBuildGs,
 * conferirBuild, lerVersaoPedida) não tocam em disco, rede nem processo:
 * são elas que os testes unitários cobrem. As demais (git, clasp,
 * urlDoEndpoint, conferirNoAr) são a casca que fala com o mundo.
 */
import { execFileSync, execSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

export const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

// ID da implantação de produção. Confirmável em Implantar → Gerenciar
// implantações; é o mesmo trecho AKfyc... da URL em js/config.js.
// Nunca use `clasp deploy` sem `-i`, nem "Nova implantação" no editor.
export const DEPLOYMENT_ID = 'AKfycbyRHztm-hPx5A_k4-BCxOQje0Stq-ifz_VGU4u3Z7fbOy2_rAmfWB8vQ0lfvIdbZso';

/** Único branch de onde sai backend de produção. */
export const BRANCH_DE_PRODUCAO = 'master';

/** O que, se estiver diferente do commit, faria o Apps Script receber código fora do git. */
export const CAMINHOS_DO_BACKEND = ['script', '.clasp.json', '.claspignore'];

/** O que de fato sobe para o Apps Script (ver .claspignore), sem contar o Build.gs. */
export const ARQUIVOS_NO_APPS_SCRIPT = ['script/Code.gs', 'script/appsscript.json'];

/** Gerado no deploy, apagado no fim. Ignorado pelo git, liberado no .claspignore. */
export const BUILD_GS = join(RAIZ, 'script', 'Build.gs');

/* Autenticação POR PROJETO: o token fica em .clasprc.json na raiz do repo
 * (ignorado pelo git), não no ~/.clasprc.json global. Ver task 24. */
export const AUTH = join(RAIZ, '.clasprc.json');

/* ============================================================
 *  Funções puras
 * ============================================================ */

/**
 * Decide se o estado do git permite publicar (task 27 §01).
 * @param {{ branch: string, sujos: string[], contemOrigin: boolean, adiante: string[] }} estado
 * @returns {{ erros: string[], avisos: string[] }}
 */
export function avaliarGit({ branch, sujos, contemOrigin, adiante }) {
    const erros = [];
    const avisos = [];

    if (branch !== BRANCH_DE_PRODUCAO) {
        erros.push(`Branch atual é "${branch}". Backend de produção só sai do ${BRANCH_DE_PRODUCAO}.`);
    }
    if (sujos.length) {
        erros.push(
            'Há mudança fora de commit no backend; o Apps Script receberia código que não está no git:\n' +
                sujos.map((l) => '    ' + l).join('\n')
        );
    }
    if (!contemOrigin) {
        erros.push(
            `O origin/${BRANCH_DE_PRODUCAO} tem commits que este clone não tem (clone atrasado ou divergente). ` +
                `Rode git pull --rebase e tente de novo.`
        );
    }
    if (adiante.length) {
        avisos.push(
            `${adiante.length} commit(s) ainda não estão no GitHub. Depois de conferir, rode git push --follow-tags:\n` +
                adiante.map((l) => '    ' + l).join('\n')
        );
    }
    return { erros, avisos };
}

/**
 * Implantação e versão publicadas, a partir da saída do `clasp --json deploy` (3.x):
 *   { "deploymentId": "AKfyc...", "versionNumber": 17, "description": "..." }
 * Se o JSON não vier (spinner misturado, versão diferente do clasp), cai no texto:
 *   3.x  "Deployed AKfyc... @17"
 *   2.x  "Created version 17.\n- AKfyc... @17."
 * @returns {{ deploymentId: string, versionNumber: number } | null}
 */
export function lerDeploy(saida) {
    const texto = String(saida || '');
    const inicio = texto.indexOf('{');
    const fim = texto.lastIndexOf('}');
    if (inicio >= 0 && fim > inicio) {
        try {
            const j = JSON.parse(texto.slice(inicio, fim + 1));
            if (j.deploymentId && Number.isInteger(j.versionNumber)) {
                return { deploymentId: j.deploymentId, versionNumber: j.versionNumber };
            }
        } catch {
            /* segue para o texto */
        }
    }
    const m = texto.match(/(?:Deployed|Redeployed|-)\s+(AKfyc[\w-]+)\s+@(\d+)/);
    return m ? { deploymentId: m[1], versionNumber: Number(m[2]) } : null;
}

/** "2026-12-14 17:30 UTC" */
export function carimboUtc(data) {
    return data.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
}

/**
 * Descrição da versão no Apps Script. Mantém o rótulo "prod01", que é como a
 * implantação de produção sempre foi identificada no editor.
 */
export function descricaoDaVersao({ commit, data, rollbackPara }) {
    if (rollbackPara != null) return `prod01 · rollback para v${rollbackPara} · ${carimboUtc(data)}`;
    return `prod01 · ${commit} · ${carimboUtc(data)}`;
}

/** Conteúdo do script/Build.gs. Só strings vindas do git; JSON.stringify escapa o resto. */
export function gerarBuildGs({ commit, commitCompleto, data, branch }) {
    const build = { commit, commitCompleto, data: data.toISOString(), branch };
    return (
        '/* Gerado por scripts/deploy.mjs (task 27). Não edite e não versione:\n' +
        ' * o deploy recria este arquivo a cada publicação e o apaga no fim. */\n' +
        `const BUILD = ${JSON.stringify(build, null, 4)};\n`
    );
}

/**
 * Confere a resposta do doGet contra o commit esperado.
 * @returns {{ ok: boolean, semCarimbo?: boolean, motivo: string }}
 */
export function conferirBuild(resposta, commitEsperado) {
    if (!resposta || resposta.status !== 'ok') {
        return { ok: false, motivo: 'O doGet não respondeu { status: "ok" }.' };
    }
    if (!resposta.build) {
        return { ok: false, semCarimbo: true, motivo: 'A versão no ar não tem carimbo de build (anterior à task 27).' };
    }
    const noAr = resposta.build.commitCompleto || resposta.build.commit;
    // Aceita SHA curto de um lado e completo do outro.
    const bate = Boolean(noAr && commitEsperado) && (noAr.startsWith(commitEsperado) || commitEsperado.startsWith(noAr));
    if (!bate) {
        return { ok: false, motivo: `No ar está o commit ${resposta.build.commit}; o esperado era ${commitEsperado.slice(0, 7)}.` };
    }
    return { ok: true, motivo: `No ar: commit ${resposta.build.commit}, publicado em ${resposta.build.data}.` };
}

/**
 * Task 29: o backend no ar corresponde ao master?
 * O deploy carimba o HEAD, que pode ser um commit que não mexeu no backend;
 * por isso a pergunta é se os ARQUIVOS no commit do ar são iguais aos do master.
 * @param {{ build: object|null, commitExiste: boolean, arquivosDiferentes: string[] }} estado
 * @returns {{ nivel: 'ok'|'aviso'|'erro', mensagem: string }}
 */
export function avaliarDeriva({ build, commitExiste, arquivosDiferentes }) {
    if (!build) {
        return { nivel: 'aviso', mensagem: 'A versão no ar não tem carimbo de build (anterior à task 27). Rode npm run deploy.' };
    }
    if (!commitExiste) {
        return {
            nivel: 'erro',
            mensagem: `O commit no ar (${build.commit}) não existe no repositório: foi publicado de um commit que nunca chegou ao GitHub.`
        };
    }
    if (arquivosDiferentes.length) {
        return {
            nivel: 'erro',
            mensagem:
                `O backend no ar (commit ${build.commit}, ${build.data}) difere do ${BRANCH_DE_PRODUCAO} em: ` +
                arquivosDiferentes.join(', ') + '. Falta rodar npm run deploy (ou o ar está à frente do repo).'
        };
    }
    return { nivel: 'ok', mensagem: `Backend no ar (commit ${build.commit}, ${build.data}) igual ao ${BRANCH_DE_PRODUCAO}.` };
}

/** `npm run rollback -- 12` → 12. Lança erro legível para qualquer outra coisa. */
export function lerVersaoPedida(argv) {
    const bruto = argv[0];
    if (!/^\d+$/.test(String(bruto || '')) || Number(bruto) < 1) {
        throw new Error('Informe o número da versão: npm run rollback -- <n>  (veja as versões com npm run versoes)');
    }
    return Number(bruto);
}

/* ============================================================
 *  Casca: git, clasp, endpoint
 * ============================================================ */

/** Roda git na raiz e devolve a saída sem a quebra final. Lança em erro.
 *  Só o fim é aparado: o espaço inicial do `status --porcelain` (" M x") faz parte da linha. */
export function git(...args) {
    return execFileSync('git', args, { cwd: RAIZ, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trimEnd();
}

/** true/false para comandos de git que respondem pelo código de saída. */
export function gitOk(...args) {
    return spawnSync('git', args, { cwd: RAIZ, stdio: 'ignore' }).status === 0;
}

/** Lê o estado do git que avaliarGit precisa. Faz fetch do origin. */
export function estadoDoGit() {
    try {
        git('fetch', 'origin', BRANCH_DE_PRODUCAO, '--quiet');
    } catch (e) {
        throw new Error('git fetch origin ' + BRANCH_DE_PRODUCAO + ' falhou. Sem rede não há deploy.\n' + (e.stderr || e.message));
    }
    const linhas = (s) => (s ? s.split(/\r?\n/).filter(Boolean) : []);
    // No GitHub Actions o checkout pode deixar o HEAD destacado ("HEAD"); aí o
    // branch é o do evento. Fora dele, um HEAD destacado continua sendo recusado.
    let branch = git('rev-parse', '--abbrev-ref', 'HEAD');
    if (branch === 'HEAD' && process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_REF_TYPE === 'branch') {
        branch = process.env.GITHUB_REF_NAME;
    }
    return {
        branch,
        sujos: linhas(git('status', '--porcelain', '--untracked-files=all', '--', ...CAMINHOS_DO_BACKEND)),
        contemOrigin: gitOk('merge-base', '--is-ancestor', `origin/${BRANCH_DE_PRODUCAO}`, 'HEAD'),
        adiante: linhas(git('log', '--oneline', `origin/${BRANCH_DE_PRODUCAO}..HEAD`))
    };
}

/**
 * Roda o clasp deste projeto com o login deste projeto. Devolve stdout.
 * Lança (em vez de process.exit) para quem chamou poder limpar o Build.gs.
 */
export function clasp(...args) {
    if (!existsSync(AUTH)) {
        throw new Error(`Sem login deste projeto (${AUTH}).\n  Rode npm run login e entre com a conta dona do Apps Script.`);
    }
    const comando = args.find((a) => !a.startsWith('-')) || args[0];
    args = ['-A', AUTH, ...args];
    console.log('\n$ clasp ' + args.join(' '));
    try {
        // O binário do clasp no Windows é um .cmd, que o Node só executa via
        // shell. Daí execSync com string única: execFileSync + shell:true
        // dispararia DEP0190 a cada publicação.
        const bin = join(RAIZ, 'node_modules', '.bin', 'clasp');
        const cmd = `"${bin}" ` + args.map((a) => (/[\s"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a)).join(' ');
        return execSync(cmd, { cwd: RAIZ, encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'] });
    } catch {
        // O clasp já imprimiu o próprio erro em stderr. Aqui só o checklist de setup.
        throw new Error(
            'O comando clasp ' + comando + ' falhou. Checklist de setup:\n' +
                '  1. npm install\n' +
                '  2. Apps Script API ligada em https://script.google.com/home/usersettings\n' +
                '  3. npm run login  (login deste projeto, com a conta dona do script)\n' +
                '  4. .clasp.json na raiz, com o scriptId e "rootDir": "script"\n' +
                '  Detalhes em tasks/20/task_text.md §02.'
        );
    }
}

/** URL do endpoint em js/config.js, garantindo que é a da implantação fixa. */
export function urlDoEndpoint() {
    const config = readFileSync(join(RAIZ, 'js', 'config.js'), 'utf8');
    const url = (config.match(/https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec/) || [])[0];
    if (!url) throw new Error('Não achei a URL do endpoint em js/config.js.');
    if (!url.includes(DEPLOYMENT_ID)) {
        throw new Error(
            'O DEPLOYMENT_ID de scripts/lib/backend.mjs não bate com a URL de js/config.js.\n' +
                `  config.js:  ${url}\n  backend.mjs: ${DEPLOYMENT_ID}\n  Reconcilie os dois antes de publicar (tasks/20 §02.1).`
        );
    }
    return url;
}

/**
 * GET no doGet até o commit esperado aparecer `seguidas` vezes em sequência.
 * A troca de versão leva segundos para chegar a todos os servidores do Google: em
 * 14/12/2026, logo depois de voltar da v16 para a v17, 1 de 6 leituras ainda veio da v16.
 * Uma leitura certa sozinha não prova que a troca terminou.
 */
export async function conferirNoAr(url, commitEsperado, { tentativas = 12, intervaloMs = 3000, seguidas = 3 } = {}) {
    let ultimo = { ok: false, motivo: 'Sem resposta do endpoint.' };
    let acertos = 0;
    for (let i = 1; i <= tentativas; i++) {
        try {
            const r = await fetch(`${url}?t=${Date.now()}`, { redirect: 'follow' });
            ultimo = conferirBuild(await r.json(), commitEsperado);
            if (ultimo.semCarimbo) return ultimo;
            acertos = ultimo.ok ? acertos + 1 : 0;
            if (acertos >= seguidas) return ultimo;
        } catch (e) {
            acertos = 0;
            ultimo = { ok: false, motivo: 'Falha ao ler o endpoint: ' + e.message };
        }
        if (i < tentativas) await new Promise((ok) => setTimeout(ok, intervaloMs));
    }
    if (ultimo.ok) ultimo = { ok: false, motivo: `O commit esperado apareceu, mas não ${seguidas} vezes seguidas: a troca de versão ainda está propagando.` };
    return ultimo;
}
