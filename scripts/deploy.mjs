#!/usr/bin/env node
/**
 * Publica script/Code.gs no Apps Script, sempre na MESMA implantação.
 *
 * Task 20: `clasp deploy -i <id>` cria uma versão nova DENTRO da implantação
 * existente, então a URL do Web App não muda e nenhum HTML é tocado.
 *
 * Task 27, nesta ordem:
 *   1. Guardas de git: só master, nada fora de commit em script/, clone em dia
 *      com o origin. Recusa antes de chamar o clasp.
 *   2. Carimbo: gera script/Build.gs com o commit; o doGet passa a devolvê-lo.
 *   3. push + deploy na implantação fixa, descrição "prod01 · <sha> · <data>".
 *   4. Tag anotada backend-v<n> no commit publicado.
 *   5. Conferência no ar: o doGet tem de responder com o commit publicado.
 *   O Build.gs é apagado no fim, mesmo em erro.
 *
 * Uso: npm run deploy
 */
import { rmSync, writeFileSync } from 'node:fs';
import {
    BUILD_GS,
    DEPLOYMENT_ID,
    avaliarGit,
    clasp,
    conferirNoAr,
    descricaoDaVersao,
    estadoDoGit,
    gerarBuildGs,
    git,
    gitOk,
    lerDeploy,
    urlDoEndpoint
} from './lib/backend.mjs';

function falhar(msg) {
    console.error('\n✗ ' + msg + '\n');
    process.exit(1);
}

let url;
try {
    url = urlDoEndpoint();
} catch (e) {
    falhar(e.message);
}

/* 1 · Guardas de git */
let estado;
try {
    estado = estadoDoGit();
} catch (e) {
    falhar(e.message);
}
const { erros, avisos } = avaliarGit(estado);
if (erros.length) {
    falhar('Deploy recusado (task 27 §01):\n\n  ' + erros.join('\n\n  '));
}
avisos.forEach((a) => console.warn('\n⚠ ' + a));

const commitCompleto = git('rev-parse', 'HEAD');
const commit = git('rev-parse', '--short=7', 'HEAD');
const agora = new Date();
const descricao = descricaoDaVersao({ commit, data: agora });

console.log(`\nImplantação alvo: ${DEPLOYMENT_ID}`);
console.log(`Commit: ${commit} (${git('log', '-1', '--format=%s')})`);

/* 2 e 3 · Carimbo, push e deploy */
let versao;
try {
    writeFileSync(BUILD_GS, gerarBuildGs({ commit, commitCompleto, data: agora, branch: estado.branch }));
    clasp('push', '--force');
    // --json (clasp 3): { deploymentId, versionNumber, description }, sem depender do texto.
    const saida = clasp('--json', 'deploy', '-i', DEPLOYMENT_ID, '-d', descricao);
    console.log(saida);

    // O clasp devolve o ID da implantação publicada. Se vier outro, uma
    // implantação nova foi criada e o front está apontando para a antiga.
    const publicado = lerDeploy(saida);
    if (!publicado || publicado.deploymentId !== DEPLOYMENT_ID) {
        throw new Error(
            'O clasp não confirmou o ID esperado na saída acima.\n' +
                '  Confira em Implantar → Gerenciar implantações se a URL continua ' + url
        );
    }
    versao = publicado.versionNumber;
} catch (e) {
    rmSync(BUILD_GS, { force: true });
    falhar(e.message);
}
rmSync(BUILD_GS, { force: true });

console.log(`\n✓ Publicado na mesma implantação, versão ${versao ?? '?'}. A URL não mudou:\n  ${url}`);

/* 4 · Tag */
if (versao == null) {
    console.warn('\n⚠ Não consegui ler o número da versão na saída do clasp; tag não criada. Veja npm run versoes.');
} else {
    const tag = `backend-v${versao}`;
    if (gitOk('rev-parse', '--verify', '--quiet', `refs/tags/${tag}`)) {
        console.warn(`\n⚠ A tag ${tag} já existe; não foi recriada.`);
    } else {
        git('tag', '-a', tag, '-m', descricao, commitCompleto);
        console.log(`✓ Tag ${tag} criada em ${commit}. Ela sobe com git push --follow-tags.`);
    }
}

/* 5 · Conferência no ar */
const conferencia = await conferirNoAr(url, commitCompleto);
if (conferencia.ok) {
    console.log('✓ ' + conferencia.motivo);
} else {
    falhar(
        'O deploy foi feito, mas a conferência no ar falhou:\n  ' + conferencia.motivo +
            '\n  Abra ' + url + ' no navegador e confira o campo "build".'
    );
}
