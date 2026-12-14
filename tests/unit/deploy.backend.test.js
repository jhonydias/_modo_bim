/* Task 27 — deploy seguro, versionado e com rollback.
 *
 * Só as funções puras de scripts/lib/backend.mjs e o doGet com o carimbo.
 * Nada aqui chama git, clasp ou rede.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadGas, respostaJson } from './helpers/loadGas.js';
import {
    ARQUIVOS_NO_APPS_SCRIPT,
    BRANCH_DE_PRODUCAO,
    avaliarDeriva,
    avaliarGit,
    conferirBuild,
    descricaoDaVersao,
    gerarBuildGs,
    lerDeploy,
    lerVersaoPedida
} from '../../scripts/lib/backend.mjs';

const ler = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

const SHA = '0123456789abcdef0123456789abcdef01234567';
const DATA = new Date('2026-12-14T17:30:45.000Z');
const limpo = { branch: BRANCH_DE_PRODUCAO, sujos: [], contemOrigin: true, adiante: [] };

describe('avaliarGit (guardas do item 1)', () => {
    it('master limpo e em dia com o origin: publica sem aviso', () => {
        expect(avaliarGit(limpo)).toEqual({ erros: [], avisos: [] });
    });

    it('recusa fora do master', () => {
        const { erros } = avaliarGit({ ...limpo, branch: 'task-21-performance-seo' });
        expect(erros).toHaveLength(1);
        expect(erros[0]).toContain('task-21-performance-seo');
    });

    it('recusa mudança fora de commit em script/ e lista os arquivos', () => {
        const { erros } = avaliarGit({ ...limpo, sujos: [' M script/Code.gs', '?? script/Novo.gs'] });
        expect(erros).toHaveLength(1);
        expect(erros[0]).toContain('script/Code.gs');
        expect(erros[0]).toContain('script/Novo.gs');
    });

    it('recusa clone atrasado ou divergente do origin', () => {
        const { erros } = avaliarGit({ ...limpo, contemOrigin: false });
        expect(erros).toHaveLength(1);
        expect(erros[0]).toMatch(/git pull/);
    });

    it('commits à frente do origin só geram aviso (backend sai antes do push do front)', () => {
        const r = avaliarGit({ ...limpo, adiante: ['abc1234 feat: x'] });
        expect(r.erros).toEqual([]);
        expect(r.avisos[0]).toContain('abc1234 feat: x');
        expect(r.avisos[0]).toContain('--follow-tags');
    });

    it('acumula todos os motivos de recusa de uma vez', () => {
        const { erros } = avaliarGit({ branch: 'x', sujos: [' M script/Code.gs'], contemOrigin: false, adiante: [] });
        expect(erros).toHaveLength(3);
    });
});

describe('lerDeploy', () => {
    const ID = 'AKfycbyABC-123_x';

    it('lê o JSON do `clasp --json deploy` (clasp 3)', () => {
        const saida = JSON.stringify({ deploymentId: ID, versionNumber: 17, description: 'prod01 · abc' }, null, 2);
        expect(lerDeploy(saida)).toEqual({ deploymentId: ID, versionNumber: 17 });
    });

    it('acha o JSON mesmo com texto do spinner em volta', () => {
        const saida = `- Deploying project...\n{\n  "deploymentId": "${ID}",\n  "versionNumber": 18\n}\r\n`;
        expect(lerDeploy(saida)).toEqual({ deploymentId: ID, versionNumber: 18 });
    });

    it('cai no texto do clasp 3 sem --json: "Deployed <id> @n"', () => {
        expect(lerDeploy(`Deployed ${ID} @19\n`)).toEqual({ deploymentId: ID, versionNumber: 19 });
    });

    it('cai no texto do clasp 2.4: "- <id> @n."', () => {
        expect(lerDeploy(`Created version 12.\n- ${ID} @12.\n`)).toEqual({ deploymentId: ID, versionNumber: 12 });
    });

    it('JSON sem número de versão (implantação @HEAD) não serve', () => {
        expect(lerDeploy(JSON.stringify({ deploymentId: ID }))).toBeNull();
    });

    it('devolve null quando não há deploy na saída', () => {
        expect(lerDeploy('erro qualquer')).toBeNull();
        expect(lerDeploy(undefined)).toBeNull();
    });
});

describe('descricaoDaVersao', () => {
    it('deploy: prod01 · sha · data UTC', () => {
        expect(descricaoDaVersao({ commit: 'abc1234', data: DATA })).toBe('prod01 · abc1234 · 2026-12-14 17:30 UTC');
    });

    it('rollback: diz para qual versão voltou', () => {
        expect(descricaoDaVersao({ data: DATA, rollbackPara: 12 })).toBe('prod01 · rollback para v12 · 2026-12-14 17:30 UTC');
    });
});

describe('gerarBuildGs + doGet (item 2)', () => {
    it('sem Build.gs, o doGet responde build: null', () => {
        const r = respostaJson(loadGas().doGet({}));
        expect(r.status).toBe('ok');
        expect(r.build).toBeNull();
    });

    it('com Build.gs no mesmo projeto, o doGet devolve o carimbo', () => {
        const gas = loadGas();
        // Arquivos .gs do mesmo projeto dividem o escopo global, como scripts
        // separados no mesmo contexto do vm.
        gas.avaliar(gerarBuildGs({ commit: 'abc1234', commitCompleto: SHA, data: DATA, branch: 'master' }));
        const r = respostaJson(gas.doGet({}));
        expect(r.build).toEqual({ commit: 'abc1234', commitCompleto: SHA, data: DATA.toISOString(), branch: 'master' });
    });

    it('o carimbo não quebra os formulários (forms continua igual)', () => {
        const gas = loadGas();
        gas.avaliar(gerarBuildGs({ commit: 'abc1234', commitCompleto: SHA, data: DATA, branch: 'master' }));
        expect(respostaJson(gas.doGet({})).forms).toEqual(['orcamento', 'cadastro', 'lista-espera', 'bcf-pdf']);
    });
});

describe('conferirBuild', () => {
    const resposta = (build) => ({ status: 'ok', build });

    it('ok quando o commit no ar é o publicado (completo ou curto)', () => {
        expect(conferirBuild(resposta({ commit: 'abc1234', commitCompleto: SHA, data: 'x' }), SHA).ok).toBe(true);
        expect(conferirBuild(resposta({ commit: '0123456', data: 'x' }), SHA).ok).toBe(true);
    });

    it('falha e diz os dois commits quando difere', () => {
        const r = conferirBuild(resposta({ commit: 'fffffff', commitCompleto: 'f'.repeat(40), data: 'x' }), SHA);
        expect(r.ok).toBe(false);
        expect(r.motivo).toContain('fffffff');
        expect(r.motivo).toContain('0123456');
    });

    it('versão anterior à task 27: falha marcada como semCarimbo', () => {
        expect(conferirBuild(resposta(null), SHA)).toMatchObject({ ok: false, semCarimbo: true });
    });

    it('resposta que não é do doGet: falha', () => {
        expect(conferirBuild({ success: false }, SHA).ok).toBe(false);
        expect(conferirBuild(null, SHA).ok).toBe(false);
    });
});

describe('lerVersaoPedida (item 4)', () => {
    it('aceita inteiro positivo', () => {
        expect(lerVersaoPedida(['12'])).toBe(12);
    });

    it.each([[[]], [['0']], [['-3']], [['v12']], [['1.5']]])('recusa %j com instrução de uso', (argv) => {
        expect(() => lerVersaoPedida(argv)).toThrow(/npm run rollback -- <n>/);
    });
});

describe('avaliarDeriva (task 29)', () => {
    const build = { commit: 'abc1234', commitCompleto: SHA, data: '2026-12-14T17:56:00.000Z' };

    it('ok quando os arquivos do backend no commit do ar são iguais aos do master', () => {
        expect(avaliarDeriva({ build, commitExiste: true, arquivosDiferentes: [] }).nivel).toBe('ok');
    });

    it('erro, listando os arquivos, quando o master andou no backend sem deploy', () => {
        const r = avaliarDeriva({ build, commitExiste: true, arquivosDiferentes: ['script/Code.gs'] });
        expect(r.nivel).toBe('erro');
        expect(r.mensagem).toContain('script/Code.gs');
        expect(r.mensagem).toContain('npm run deploy');
    });

    it('erro quando o commit do ar não existe no repositório', () => {
        const r = avaliarDeriva({ build, commitExiste: false, arquivosDiferentes: [] });
        expect(r.nivel).toBe('erro');
        expect(r.mensagem).toContain('abc1234');
    });

    it('só aviso para versão sem carimbo (anterior à task 27)', () => {
        expect(avaliarDeriva({ build: null, commitExiste: false, arquivosDiferentes: [] }).nivel).toBe('aviso');
    });

    it('compara exatamente o que o .claspignore deixa subir', () => {
        const liberados = ler('.claspignore').split(/\r?\n/).filter((l) => l.startsWith('!')).map((l) => 'script/' + l.slice(1));
        expect(liberados.filter((f) => f !== 'script/Build.gs').sort()).toEqual([...ARQUIVOS_NO_APPS_SCRIPT].sort());
    });
});

describe('Build.gs: sobe para o Apps Script, nunca para o git', () => {
    it('.claspignore libera Build.gs', () => {
        expect(ler('.claspignore')).toMatch(/^!Build\.gs$/m);
    });

    it('.gitignore ignora script/Build.gs', () => {
        expect(ler('.gitignore')).toMatch(/^\/script\/Build\.gs$/m);
    });
});
