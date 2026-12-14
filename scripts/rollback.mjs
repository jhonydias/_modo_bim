#!/usr/bin/env node
/**
 * Volta a implantação de produção para uma versão que já existe (task 27 §03).
 *
 * `clasp deploy -i <id> -V <n>` aponta a MESMA implantação para a versão <n>:
 * a URL não muda, nenhuma versão nova é criada e o git não é tocado.
 *
 * Uso:
 *   npm run versoes          lista as versões do projeto
 *   npm run rollback -- 12   produção passa a rodar a versão 12
 */
import {
    DEPLOYMENT_ID,
    clasp,
    conferirNoAr,
    descricaoDaVersao,
    git,
    gitOk,
    lerDeploy,
    lerVersaoPedida,
    urlDoEndpoint
} from './lib/backend.mjs';

function falhar(msg) {
    console.error('\n✗ ' + msg + '\n');
    process.exit(1);
}

let versao, url;
try {
    versao = lerVersaoPedida(process.argv.slice(2));
    url = urlDoEndpoint();
} catch (e) {
    falhar(e.message);
}

// Se a versão foi publicada depois da task 27, a tag diz qual commit esperar no ar.
const tag = `backend-v${versao}`;
const commitDaTag = gitOk('rev-parse', '--verify', '--quiet', `refs/tags/${tag}^{commit}`)
    ? git('rev-parse', `refs/tags/${tag}^{commit}`)
    : null;

console.log(`\nImplantação alvo: ${DEPLOYMENT_ID}`);
console.log(`Versão pedida: ${versao}` + (commitDaTag ? ` (tag ${tag}, commit ${commitDaTag.slice(0, 7)})` : ' (sem tag local)'));

let saida;
try {
    saida = clasp('--json', 'deploy', '-i', DEPLOYMENT_ID, '-V', String(versao), '-d', descricaoDaVersao({ data: new Date(), rollbackPara: versao }));
} catch (e) {
    falhar(e.message);
}
console.log(saida);

const publicado = lerDeploy(saida);
if (!publicado || publicado.deploymentId !== DEPLOYMENT_ID || publicado.versionNumber !== versao) {
    falhar(`O clasp não confirmou ${DEPLOYMENT_ID} @${versao} na saída acima. Confira em Implantar → Gerenciar implantações.`);
}
console.log(`\n✓ Produção agora roda a versão ${versao}. A URL não mudou:\n  ${url}`);

if (commitDaTag) {
    const conferencia = await conferirNoAr(url, commitDaTag);
    if (!conferencia.ok) falhar('O rollback foi feito, mas a conferência no ar falhou:\n  ' + conferencia.motivo);
    console.log('✓ ' + conferencia.motivo);
} else {
    console.warn(`\n⚠ Sem a tag ${tag} não há commit para conferir no ar. Abra ${url} e veja o campo "build".`);
}

console.warn(
    '\n⚠ O git não mudou: o próximo npm run deploy publica o master de novo.\n' +
        '  Para manter o rollback, reverta o commit problemático (git revert) antes do próximo deploy.'
);
