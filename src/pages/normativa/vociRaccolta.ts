import indice from '../../data/normativa/raccolta.toc.json';

const voci = new Map(indice.voci.map(voce => [voce.id, voce]));

export function descriviVoce(id: string) {
  const voce = voci.get(id);
  return voce ? [voce.label, voce.fonte, voce.titolo || voce.titoloSezione].join(' · ') : id;
}
