/* Task 25 — treinamento.html.
 *
 * Mesmas travas do kit.spec.js (checkout sem placeholder, padrão visual medido no
 * browser) e mais as que só esta página tem: as datas da turma, os números do
 * Template Base e o preço com o cupom do _bim_club. O checkout é conferido por
 * atributo, não navegando: rede de terceiro em suíte de smoke é instabilidade
 * importada.
 */
import { test, expect } from '@playwright/test';
import { lerArquivo } from './helpers/suite.js';

const CHECKOUT = 'https://pay.kiwify.com.br/RISJnhi';
const CEREJA = 'rgb(129, 22, 30)';

test.beforeEach(async ({ page }) => { await page.goto('/treinamento.html'); });

test('todo CTA de compra leva ao checkout da Kiwify, em nova aba', async ({ page }) => {
    const ctas = page.locator('[data-checkout]');
    // hero, cartão de preço e CTA final
    await expect(ctas).toHaveCount(3);
    for (const cta of await ctas.all()) {
        await expect(cta).toHaveAttribute('href', CHECKOUT);
        await expect(cta).toHaveAttribute('target', '_blank');
        await expect(cta).toHaveAttribute('rel', /noopener/);
    }
});

test('nenhum botão de compra ficou fora do checkout', async ({ page }) => {
    const html = lerArquivo('treinamento.html');
    expect(html).not.toMatch(/LINK_CHECKOUT/);
    // o material chegou pedindo imagens/*.jpg, pasta que não existe no site
    expect(html).not.toMatch(/src="imagens\//);
    expect(html).not.toMatch(/onerror=/);

    // todo .btn da página que fala em "vaga" é um CTA de compra
    const rotulos = await page.$$eval('a.btn', (as) => as
        .filter((a) => /vaga/i.test(a.textContent))
        .map((a) => ({ texto: a.textContent.trim(), checkout: a.hasAttribute('data-checkout') })));
    expect(rotulos.length).toBe(3);
    for (const r of rotulos) expect(r.checkout, r.texto).toBe(true);
});

test('fontes e cores são as do site', async ({ page }) => {
    const estilo = await page.evaluate(() => {
        const cs = (sel) => getComputedStyle(document.querySelector(sel));
        return {
            h1Fonte: cs('h1').fontFamily,
            h1Cor: cs('h1').color,
            corpoFonte: cs('body').fontFamily,
            fundo: cs('body').backgroundColor,
            texto: cs('body').color,
            label: cs('.label').fontFamily,
            ctaFinal: cs('.cta-final').backgroundColor
        };
    });
    expect(estilo.h1Fonte).toMatch(/^"?Sentient/);
    expect(estilo.h1Cor).toBe(CEREJA);
    expect(estilo.corpoFonte).toMatch(/^"?Inter/);
    expect(estilo.fundo).toBe('rgb(239, 238, 233)');
    expect(estilo.texto).toBe('rgb(76, 79, 55)');
    expect(estilo.label).toMatch(/Neue Haas Grotesk/);
    expect(estilo.ctaFinal).toBe(CEREJA);

    // nenhuma fonte fora do padrão, nenhuma origem de terceiro, nenhuma cor do material
    const html = lerArquivo('treinamento.html');
    expect(html).not.toMatch(/Source\+Serif|Source Serif|fonts\.googleapis/);
    expect(html).not.toMatch(/#7F1620|#663F29|#3A3330/i);
});

test('o detalhe cereja tem o pattern com brilho', async ({ page }) => {
    const pats = page.locator('.problema .modo-tex, .cta-final .modo-tex');
    await expect(pats).toHaveCount(3);
    for (const p of await pats.all()) {
        expect(await p.evaluate((el) => getComputedStyle(el).animationName)).toBe('patShimmer');
    }
    expect(await page.locator('.problema').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(CEREJA);
});

test('o cronograma tem as cinco aulas da turma, aos sábados, e o horário', async ({ page }) => {
    const aulas = page.locator('#cronograma .aula');
    await expect(aulas).toHaveCount(5);
    const esperado = [
        ['07/11', 'Fundamentos'],
        ['14/11', 'Levantamento'],
        ['21/11', 'Criação'],
        ['28/11', 'Informação & Colaboração'],
        ['05/12', 'Documentação & Publicação']
    ];
    for (const [i, [data, nome]] of esperado.entries()) {
        await expect(aulas.nth(i).locator('.step-when')).toHaveText(`${data} · sábado`);
        await expect(aulas.nth(i).locator('h3')).toHaveText(nome);
        // a data escrita na página é mesmo um sábado em 2026
        const [d, m] = data.split('/').map(Number);
        expect(new Date(2026, m - 1, d).getDay(), data).toBe(6);
    }
    await expect(page.locator('.horario strong')).toHaveText(['10h às 12h30', '12h30 às 13h30', '13h30 às 16h']);
});

test('o Template Base mostra os oito números', async ({ page }) => {
    await expect(page.locator('#template .stat-num'))
        .toHaveText(['104', '47', '80', '37', '89', '144', '+40', '1']);
    expect(await page.locator('#template .stat-num').first().evaluate((el) => getComputedStyle(el).color)).toBe(CEREJA);
});

test('preço e cupom do _bim_club batem', async ({ page }) => {
    await expect(page.locator('.preco .por')).toHaveText('R$ 710,00');
    await expect(page.locator('.preco .parcelas')).toContainText('12x');
    await expect(page.locator('.preco .clube')).toContainText('15% de desconto');
    // 710 × 0,85
    await expect(page.locator('.preco .clube')).toContainText('R$ 603,50');
});

test('o acordeão abre uma dúvida por vez', async ({ page }) => {
    const qs = page.locator('.faq-q');
    await expect(qs).toHaveCount(7);
    await qs.nth(0).scrollIntoViewIfNeeded();
    await page.waitForTimeout(900); // espera o reveal da lista assentar

    await qs.nth(0).click();
    await expect(qs.nth(0)).toHaveAttribute('aria-expanded', 'true');
    await expect.poll(() => page.locator('.faq-a').nth(0).evaluate((el) => el.offsetHeight)).toBeGreaterThan(0);

    await qs.nth(1).click();
    await expect(qs.nth(1)).toHaveAttribute('aria-expanded', 'true');
    await expect(qs.nth(0)).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.faq-item.open')).toHaveCount(1);
});

test('os blocos revelam ao entrar em cena', async ({ page }) => {
    // rola aos poucos: o observer só marca o que realmente passou pela tela
    const altura = await page.evaluate(() => document.body.scrollHeight);
    for (let y = 0; y <= altura; y += 400) {
        await page.evaluate((v) => window.scrollTo(0, v), y);
        await page.waitForTimeout(60);
    }
    await page.waitForTimeout(800);

    const total = await page.locator('.reveal').count();
    await expect(page.locator('.reveal.in')).toHaveCount(total);
});

test('todas as imagens carregam de verdade', async ({ page }) => {
    const imgs = page.locator('main img');
    await expect(imgs).toHaveCount(6);
    for (const img of await imgs.all()) {
        await img.scrollIntoViewIfNeeded();
        await expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth > 0),
            { message: await img.getAttribute('src') }).toBe(true);
    }
    for (const src of ['img/treinamento-capa.jpg', 'img/template-base.jpg', 'img/dayana-e-joene.jpg',
        'img/exaluno-1.jpg', 'img/exaluno-2.jpg', 'img/exaluno-3.jpg']) {
        await expect(page.locator(`img[src="${src}"]`)).toHaveCount(1);
    }
});

test('o link secundário do hero leva ao cronograma', async ({ page }) => {
    await page.locator('.hero .tlink').click();
    await expect(page).toHaveURL(/#cronograma$/);
    await expect(page.locator('#cronograma')).toBeInViewport();
});
