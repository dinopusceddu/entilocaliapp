import assert from 'node:assert/strict';
import { expect } from '@playwright/test';

export const historicalCaseNames = ['Valchiavenna', 'San Colombano', 'Cremona', 'Dirigenza storica'];
const cases = [
  {
    amount: '193.071,32', scope: 'entity', source: 'Allegato B, p. 1, colonna 2016, Totale salario accessorio',
    perimeter: 'Fondo al netto delle voci non soggette al vincolo, più posizioni organizzative e risultato.',
    rows: [
      ['Fondo dipendenti', '105.261,91', 'included', 'Allegato B p. 1, Fondo al netto delle voci non soggette al vincolo'],
      ['Posizioni organizzative e risultato', '87.809,41', 'included', 'Allegato B p. 1, Posizioni organizzative e risultato'],
    ],
    missing: 'Acquisire il dettaglio delle altre componenti se pertinente.',
    current: '207.494,11', adjusted: ['282.294,41', '282.295,41', 'Allegato B contro delibera n. 149 e verbale n. 19. Allegato C da acquisire.'],
  },
  {
    amount: '173.714,48', scope: 'entity', source: 'Determina n. 618, Allegato A p. 3 riga 70 colonna 2016, e verbale n. 30 p. 3',
    perimeter: 'Trattamento accessorio sottoposto a verifica: Fondo dipendenti, posizione e risultato, segretario e straordinario.',
    rows: [], missing: 'Acquisire eventuali integrazioni al dettaglio storico.',
    opening: ['105.773,36', '30 del 06/11/2026', 'Adeguamento di €1.859,50, basi di riparto 0,22% e copertura di bilancio inclusi incentivi, oneri e IRAP.'],
  },
  {
    amount: '2.165.071,00', scope: 'partial', source: 'Determina n. 519 p. 1, premessa 2',
    perimeter: 'Limite storico del Fondo del personale non dirigente costituito nel 2016, richiamato dalla determina.',
    rows: [], missing: 'Acquisire il confronto complessivo aggiornato e le relative esclusioni.',
    currentNotes: 'Stanziamento posizione e risultato 2026 €368.026,00. Impegno straordinario 2026 €200.000,00.',
  },
  {
    amount: '150.000,00', scope: 'entity', source: 'Prospetto sintetico 2016',
    perimeter: 'Ente con dirigenza nel 2016, senza dirigenza nel 2027.',
    missing: 'Recuperare gli estremi di protocollazione.',
    rows: [
      ['Fondo dipendenti', '100.000,00', 'included', 'Riga 1 del prospetto'],
      ['Posizioni organizzative e risultato', '0,00', 'included', 'Zero attestato, riga 2'],
      ['Dirigenza', '50.000,00', 'included', 'Riga 3, dirigenza in servizio nel 2016'],
      ['Segretario', '5.000,00', 'includedElsewhere', 'Quota già compresa nella riga Fondo dipendenti del prospetto sintetico'],
      ['Straordinario ordinario', null, 'notApplicable', 'Attestazione sintetica di inapplicabilità nel 2016'],
    ],
  },
];
const cents = text => Number(text.replaceAll('.', '').replace(',', '.'));

export async function verifyHistorical2016({ entities, openSession, openFund, personnel, wizard, save, readRows, dir }) {
  const before = await readRows();
  for (const [index, fixture] of cases.entries()) {
    const entity = entities[index];
    const page = await openSession();
    await openFund(page, entity);
    await wizard(page);
    await page.getByRole('button', { name: /Avvia la costituzione/ }).click();
    const input = label => page.getByLabel(label);
    await page.getByLabel('Provenienza').selectOption('external');
    if (fixture.opening) {
      await page.getByLabel('Parte stabile proposta').fill(fixture.opening[0]);
      await page.getByLabel('Determina o atto').fill('618 del 09/11/2026');
      await page.getByLabel('Verbale del revisore').fill(fixture.opening[1]);
      await page.getByLabel('Esito del verbale').selectOption('conditional');
      await page.getByLabel('Condizioni del revisore').fill(fixture.opening[2]);
    }
    if (fixture.current || fixture.currentNotes) {
      await page.getByText('Altri dati dei prospetti 2026', { exact: true }).click();
      if (fixture.current) await input('Trattamento accessorio soggetto a verifica (€)').fill(fixture.current);
      if (fixture.currentNotes) await input('Rilievi sul prospetto del limite').fill(fixture.currentNotes);
    }
    await page.getByText('Quadro storico 2016', { exact: true }).click();
    await input('Importo documentato 2016 (€)').fill(fixture.amount);
    await input('Ambito dell’importo documentato').selectOption(fixture.scope);
    await input('Fonte del totale 2016').fill(fixture.source);
    await input('Perimetro documentato 2016').fill(fixture.perimeter);
    await input('Documenti e dati 2016 da acquisire').fill(fixture.missing);
    for (const [label, amount, treatment, source] of fixture.rows) {
      await page.locator('summary').filter({ hasText: new RegExp('^' + label + ' ·') }).click();
      await input('Trattamento · ' + label).selectOption(treatment);
      if (amount !== null) await input(label + ' 2016 (€)').fill(amount);
      await input('Fonte · ' + label).fill(source);
      await input('Motivazione · ' + label).fill(treatment === 'includedElsewhere' ? source : 'Come attestato nella fonte.');
      await page.locator('summary').filter({ hasText: new RegExp('^' + label + ' ·') }).click();
    }
    if (fixture.adjusted) {
      await page.getByText('Riferimenti al prospetto 2026', { exact: true }).click();
      await input('Tetto adeguato da prospetto 2026 (€)').fill(fixture.adjusted[0]);
      await input('Tetto adeguato da altro atto (€)').fill(fixture.adjusted[1]);
      await input('Fonti e rilievi sul tetto adeguato').fill(fixture.adjusted[2]);
    }
    await save(page);
    await page.close();

    const reopened = await openSession();
    await openFund(reopened, entity);
    await personnel(reopened);
    await reopened.getByText('Quadro storico 2016', { exact: true }).click();
    await expect(reopened.getByLabel('Importo documentato 2016 (€)')).toHaveValue(String(cents(fixture.amount)));
    await expect(reopened.getByLabel('Fonte del totale 2016')).toHaveValue(fixture.source);
    await expect(reopened.getByLabel('Documenti e dati 2016 da acquisire')).toHaveValue(fixture.missing);
    if (fixture.scope === 'partial') await expect(reopened.getByText('Base complessiva per il confronto · da acquisire')).toBeVisible();
    if (fixture.rows.length) await expect(reopened.getByText(/Differenza sul dettaglio disponibile/).locator('..')).toContainText('0,00');
    if (fixture.opening) {
      await expect(reopened.getByLabel('Parte stabile proposta')).toHaveValue(String(cents(fixture.opening[0])));
      await expect(reopened.getByLabel('Condizioni del revisore')).toHaveValue(fixture.opening[2]);
    }
    if (fixture.adjusted || fixture.currentNotes) {
      await reopened.getByText('Riferimenti al prospetto 2026', { exact: true }).click();
      if (fixture.adjusted) {
        await expect(reopened.getByText(/soggetto a verifica 2026/)).toContainText('207.494,11');
        await expect(reopened.getByText(/Differenza tra i due tetti/)).toContainText('1,00');
        await expect(reopened.getByLabel('Fonti e rilievi sul tetto adeguato')).toHaveValue(fixture.adjusted[2]);
        if (dir) {
          await reopened.getByText('Quadro storico 2016', { exact: true }).evaluate(node => {
            node.style.scrollMarginTop = '135px';
            node.scrollIntoView({ block: 'start' });
          });
          await reopened.screenshot({path: dir + '/quadro-storico-valchiavenna.png'});
        }
      }
      if (fixture.currentNotes) await expect(reopened.getByText(fixture.currentNotes)).toBeVisible();
    }
    if (index === 3) {
      await expect(reopened.locator('summary').filter({ hasText: /^Dirigenza ·/ })).toContainText('50.000,00');
      await expect(reopened.locator('summary').filter({ hasText: /^Segretario ·/ })).toContainText('Compresa in altra voce');
      await expect(reopened.locator('summary').filter({ hasText: /^Straordinario ordinario ·/ })).toContainText('Inapplicabile');
      await expect(reopened.locator('summary').filter({ hasText: /^Posizioni organizzative e risultato ·/ })).toContainText('Zero attestato');
      await reopened.locator('summary').filter({ hasText: /^Dirigenza ·/ }).click();
      await expect(reopened.getByLabel('Fonte · Dirigenza')).toHaveValue(fixture.rows[2][3]);
    }
    const after = await readRows();
    assert.deepEqual(after.get(entity.id + ':2026'), before.get(entity.id + ':2026'));
    assert.equal(after.get(entity.id + ':2026').fund_data.metadata.snapshotStatus, 'CLOSED');
    assert.equal(after.get(entity.id + ':2027').fund_data.annualData.hasDirigenza, false);
    await reopened.close();
    console.log(historicalCaseNames[index], 'verificato dopo riapertura');
  }
}
