#!/usr/bin/env node
/**
 * Task 29: o Apps Script no ar corresponde ao master?
 *
 * Lê o `build` que o doGet devolve (task 27) e compara os arquivos que sobem
 * para o Apps Script naquele commit com os do origin/master. Só leitura:
 * um GET no endpoint e comandos de git. Nunca chama o doPost nem o clasp.
 *
 * Saída: 0 quando bate (ou versão sem carimbo, só aviso); 1 quando há deriva.
 * No GitHub Actions, as mensagens viram anotações do job.
 *
 * Uso: npm run check:deriva
 */
import {
    ARQUIVOS_NO_APPS_SCRIPT,
    BRANCH_DE_PRODUCAO,
    avaliarDeriva,
    git,
    gitOk,
    urlDoEndpoint
} from './lib/backend.mjs';

const noCi = process.env.GITHUB_ACTIONS === 'true';
const anotar = (nivel, msg) => {
    if (noCi) console.log(`::${nivel === 'erro' ? 'error' : nivel === 'aviso' ? 'warning' : 'notice'}::${msg}`);
    else console.log((nivel === 'ok' ? '✓ ' : nivel === 'aviso' ? '⚠ ' : '✗ ') + msg);
};

const url = urlDoEndpoint();
let build;
try {
    const r = await fetch(`${url}?t=${Date.now()}`, { redirect: 'follow' });
    const corpo = await r.json();
    if (corpo.status !== 'ok') throw new Error('o doGet não respondeu { status: "ok" }');
    build = corpo.build || null;
} catch (e) {
    anotar('erro', 'Não consegui ler o endpoint: ' + e.message);
    process.exit(1);
}

git('fetch', 'origin', BRANCH_DE_PRODUCAO, '--quiet');
const alvo = `origin/${BRANCH_DE_PRODUCAO}`;
const sha = build && (build.commitCompleto || build.commit);
const commitExiste = Boolean(sha) && gitOk('cat-file', '-e', `${sha}^{commit}`);
const arquivosDiferentes =
    build && commitExiste
        ? git('diff', '--name-only', sha, alvo, '--', ...ARQUIVOS_NO_APPS_SCRIPT).split(/\r?\n/).filter(Boolean)
        : [];

const { nivel, mensagem } = avaliarDeriva({ build, commitExiste, arquivosDiferentes });
anotar(nivel, mensagem);
if (nivel === 'erro' && arquivosDiferentes.length) {
    console.log(git('diff', '--stat', sha, alvo, '--', ...ARQUIVOS_NO_APPS_SCRIPT));
}
process.exit(nivel === 'erro' ? 1 : 0);
