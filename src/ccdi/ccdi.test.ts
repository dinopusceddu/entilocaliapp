import { describe,it,expect } from 'vitest';
import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { createEmptyFundData } from '../domain/emptyFund';
import { FundDataSchema } from '../schemas/fundDataSchemas';
import { prepare } from './prepare';
import { word } from './word';
import { clauses } from './clauses';
import { sameContract } from './model';
import type { Answers,Question } from './model';

function setup(){
  const f=createEmptyFundData(2027);
  Object.assign(f.annualData,{denominazioneEnte:'Comune di Prova',hasDirigenza:false,
    riparto2027:{performanceParticipants:12,rows:[
      {id:'a',institute:'individual',source:'stable',proposed:7000,agreed:6000},
      {id:'b',institute:'leave',source:'variable',proposed:1000}
    ]}});
  return f;
}
describe('Contrattazione 2027',()=>{
  for(const edition of ['breve','lunga'] as const){
    it(edition+' · il riparto annuale distingue i due articoli sul lavoro festivo',()=>{
      const f=setup();
      f.annualData.riparto2027!.rows=[
        {id:'a',institute:'holidays',source:'stable',proposed:7000},
        {id:'b',institute:'ordinaryNightHoliday',source:'variable',proposed:1000}
      ];
      const d=prepare(f,null,'annuale',{edition,period:'2027-2029'},'Bozza').document;
      const rows=d.original!.tables[0];
      expect(rows.find(r=>r[2]==='€ 7.000,00')?.[0]).toBe('2');
      expect(rows.find(r=>r[2]==='€ 1.000,00')?.[0]).toBe('3');
    });
    it(edition+' · ogni esclusione singola e rimozione cumulativa',()=>{
      const make=(answers:Answers)=>clauses(edition,false,'2027-2029',false,answers,{},{},q=>answers[q.key]??'',[]);
      const full=make({});
      expect(full.length).toBe(edition==='breve'?32:36);
      const optional=full.map(a=>a.source).filter(id=>![1,17,34,36].includes(id));
      for(const omitted of [[],...optional.map(n=>[n]),optional,[3,4,8,16,19,21,26,27,28,29,32,33]]){
        const list=make(Object.fromEntries(omitted.map(n=>['include'+n,'No'])));
        const num=(id:number)=>list.findIndex(a=>a.source===id)+1;
        const targets:Record<number,number>=edition==='breve'?{141:21,208:29,225:3}:
          {38:27,44:26,62:32,242:8,331:2,561:19,576:21,633:2,726:29,739:28,860:4};
        for(const a of list)a.lines.forEach((s,j)=>{
          const p=a.positions[j];
          const refs=Array.from(s.matchAll(/art\. (\d+) del presente CCDI/g),m=>Number(m[1]));
          const expected=edition==='lunga'&&p===627?[16,18]:[targets[p]??34];
          if(refs.length||targets[p]||p===627)expect([...new Set(refs)],p+' '+s).toEqual(expected.map(num).filter(Boolean));
          if((edition==='breve'&&[93,237,274].includes(p))||(edition==='lunga'&&[53,417,452,617,884].includes(p)))
            expect(s).toContain('art. '+num(34));
          for(const pair of s.matchAll(/artt\. (\d+) e (\d+) del presente CCDI/g))
            expect(pair.slice(1).map(Number)).toEqual([num(33),num(34)]);
        });
      }
    });
    for(const removed of [[3],[3,4,8,16,19,21,26,27,28,29,32]])it(edition+' · indice Word dopo esclusione '+removed.join(','),async()=>{
      const answers={edition,period:'2027-2029',...Object.fromEntries(removed.map(n=>['include'+n,'No']))};
      const d=prepare(setup(),null,'triennale',answers,'Bozza').document;
      expect(d.articles.some(a=>removed.includes(a.source!))).toBe(false);
      const zip=await JSZip.loadAsync(await word(d,readFileSync('src/ccdi/'+edition+'.docx')));
      const xml=new DOMParser().parseFromString(await zip.file('word/document.xml')!.async('string'),'application/xml');
      const links=Array.from(xml.getElementsByTagName('w:hyperlink'));
      const marks=Array.from(xml.getElementsByTagName('w:bookmarkStart'));
      expect(links.length).toBe(d.articles.length+1);
      expect(marks.length).toBe(links.length);
      links.forEach((link,i)=>{
        expect(link.getAttribute('w:anchor')).toBe('Articolo'+(i+1));
        expect(marks[i].getAttribute('w:name')).toBe('Articolo'+(i+1));
        if(i<d.articles.length){
          expect(link.textContent?.match(/^Art\. (\d+)/)?.[1]).toBe(String(i+1));
          expect(marks[i].parentNode?.textContent).toBe(link.textContent);
        }
      });
    },20000);
  }
  for(const mode of ['triennale','annuale'] as const)for(const period of ['2026-2028','2027-2029'])
    for(const edition of ['breve','lunga'])for(const stage of ['Bozza','Ipotesi','Definitivo'] as const)
      it([mode,period,edition,stage].join(' '),async()=>{
        const f=setup();
        const view=prepare(f,null,mode,{edition,period},stage);
        const d=view.document;
        expect(d.period).toBe(period);
        expect(d.annex).toHaveLength(9);
        expect(d.articles.some(a=>a.title.includes('durata'))).toBe(true);
        expect(view.questions.some(q=>q.key==='reference')).toBe(mode==='annuale');
        expect(view.errors.length).toBeGreaterThan(0);
        const bytes=await word(d,readFileSync('src/ccdi/'+edition+'.docx'));
        const zip=await JSZip.loadAsync(bytes);
        const xml=await zip.file('word/document.xml')!.async('string');
        const header=await zip.file('word/header1.xml')!.async('string');
        expect(header).toContain('Locali '+period.slice(0,4));
        expect(header).toContain(period.slice(-4));
        expect(xml).toContain(stage==='Bozza'?'7.000,00':'6.000,00');
        expect(xml.match(/<w:tbl>/g)).toHaveLength(4);
        expect(xml).toContain('Allegato A · Fondo 2027');
        expect(xml).not.toContain(period==='2026-2028'?'2027-2029':'2026-2028');
        expect(xml.match(/<w:bookmarkStart /g)).toHaveLength(d.articles.length+1);
      });
  it('conserva il periodo originale e soltanto l’alternativa selezionata',()=>{
    const answers:Answers={Bopt22:'A',Bopt25:'B',B26_0:'servizi demografici',B26_1:'200'};
    const ask=(q:Question)=>answers[q.key]??'';
    const text=clauses('breve',false,'2027-2029',false,answers,{}, {},ask,[]).find(a=>a.source===4)!.lines.join(' ');
    expect(text).toContain('di non destinare ulteriori risorse');
    expect(text).toContain('servizi demografici');
    expect(text).not.toContain('di non elevare');
    expect(text).not.toContain('Opzione');
  });
  it('blocca dirigenza ignota, selezione incompleta e riparto parziale',()=>{
    const f=setup();
    delete f.annualData.hasDirigenza;
    expect(prepare(f,null,'triennale',{},'Bozza').blockers.length).toBeGreaterThan(1);
    f.annualData.hasDirigenza=true;
    const v=prepare(f,null,'triennale',{edition:'breve',period:'2026-2028'},'Ipotesi');
    expect(v.document.edition).toBe('lunga');
    expect(v.errors.join(' ')).toContain('ciascuna proposta');
  });
  it('integra le ferie nella breve e non richiede una doppia disciplina',()=>{
    const answers:Answers={};
    const ask=(q:Question)=>answers[q.key]??'No';
    const a=clauses('breve',false,'2027-2029',false,answers,{leave:1},{},ask,[]);
    expect(a.filter(x=>/ferie/i.test(x.title))).toHaveLength(1);
    expect(JSON.stringify(a)).not.toContain('2026-2028');
  });
  it('conserva una revisione distinta dal riparto corrente anche dopo la validazione',()=>{
    const f=setup(),answers={period:'2027-2029',edition:'breve'};
    const {document}=prepare(f,null,'triennale',answers,'Bozza');
    const reordered=Object.fromEntries(Object.entries(document).reverse()) as typeof document;
    expect(sameContract(reordered,document)).toBe(true);
    expect(sameContract({...document,period:'2026-2028'},document)).toBe(false);
    const history=[{document,date:'2027-01-01',version:'2.2.0',answers}];
    f.annualData.ccdi2027={active:'triennale',triennale:{answers,history}};
    const copy=FundDataSchema.parse(f);
    f.annualData.riparto2027!.rows![0].proposed=1;
    expect(copy.annualData.ccdi2027?.triennale?.history[0].document).toEqual(document);
  });
});
