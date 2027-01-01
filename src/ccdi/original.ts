import breve from './breveLayout.json';
import lunga from './lungaLayout.json';
import shortArticles from './breve.json';
import { allocationInstitutes } from '../domain/allocation2027';
import type { Contract, Question } from './model';

const common=['','cdsWelfare','cdsProjects','conditions','shifts','onCall','holidays','responsibilities','external','function'];
const education=['educationalExtra','sharedStaff','internalTeaching','newProgressions'];
const keys={
  breve:[...common,...education,'statutory','notices','blindSwitchboard','welfare','organisational','','individual','individualPremium','union','personal'],
  lunga:[...common,'leave',...education,'technical','legal','tax','litigation','sponsor','building','notices','blindSwitchboard','welfare','union','individualPremium','individual','','organisational']
};

export function originalLayout(doc:Contract, amounts:Record<string,number>, values:Record<number,string>,
  external:(number|undefined)[], split:string[][], euro:(n?:number|null)=>string, ask:(q:Question)=>string){
  const short=doc.edition==='breve';
  const layout=short?breve:lunga;
  // Positions follow the same nine articles in both supplied Word documents.
  const current:Record<number,string>={
    7:'L’Ente costituisce il Fondo risorse decentrate per il 2027 con proprio atto ai sensi dell’art. 37 del CCNL Funzioni Locali del 28.10.2026. Le disponibilità per la contrattazione integrativa sono determinate ai sensi dell’art. 38 del medesimo contratto.',
    8:'Gli importi riportati negli articoli 3 e 4 precedono le riduzioni dell’articolo 5. Il totale del Fondo costituito è indicato all’articolo 6.',
    14:'La parte stabile assume come importo unico consolidato il valore della parte stabile del Fondo 2026 certificato dall’organo di revisione. A tale importo si aggiungono, se spettanti e per la sola quota non già compresa, le risorse dell’art. 37, comma 3, del CCNL 28.10.2026:',
    15:'l’incremento di cui alla lettera a), riferito al personale destinatario in servizio al 31 dicembre 2023, nella misura prevista per la tipologia di ente, con decorrenza dal 1° gennaio 2027,',
    16:'le somme trasferite ai Comuni destinatari del riparto di cui all’art. 43, al netto degli oneri riflessi e dell’IRAP, oppure, per gli enti cui si applica la lettera c), l’incremento con decorrenza dal 1° luglio 2027,',
    17:'le somme stanziate ai sensi dell’art. 14, comma 1-bis, del D.L. 25/2025,',
    18:'il valore annuo della RIA e degli assegni ad personam del personale cessato nel 2026, comprensivo della tredicesima,',
    19:'le risorse finanziate da terzi per gli oneri a carico del Fondo riferiti al personale a tempo indeterminato,',
    20:'gli stanziamenti correlati all’incremento stabile della consistenza del personale,',
    21:'le riduzioni stabili delle risorse per il lavoro straordinario, a parità di stanziamento complessivo.',
    22:'Per il 2027 la parte variabile comprende, nei casi previsti dall’art. 37, comma 4, gli stanziamenti autonomi dell’ente, le quote riferite ai monti salari 2018 e 2021, le economie accertate sullo straordinario, le risorse destinate da disposizioni di legge a trattamenti economici del personale e i finanziamenti di terzi per il personale a tempo determinato.',
    23:'Le quote di cui all’art. 37, comma 4, lettere b) e c), sono determinate distintamente entro lo 0,22% del rispettivo monte salari e sono esposte per la sola parte attribuita al Fondo, al netto delle somme destinate agli incarichi di Elevata Qualificazione.',
    29:'Le riduzioni già recepite nella parte stabile certificata del 2026 non sono detratte nuovamente nel 2027.',
    35:'I vincoli di destinazione sono rispettati per ciascuna fonte. Le economie già acquisite nella parte variabile non sono computate tra i residui dell’articolo 7. Le somme per lo straordinario della Polizia Locale restano distinte dagli incentivi per progetti finanziati con i proventi dell’art. 208 del Codice della strada.',
    56:'delle quote dell’indennità di comparto a carico del Fondo, compresi gli incrementi dell’art. 36-bis secondo le relative decorrenze,',
    61:'i residui dei fondi di anni precedenti utilizzabili nel rispetto della disciplina contabile.',
    70:'Le risorse liberate per cessazioni o passaggi di area sono considerate nella determinazione degli impieghi fissi netti. Al Fondo costituito, detratti tali impieghi, si sommano i residui utilizzabili per il 2027.',
    72:'Le risorse per la retribuzione di posizione e di risultato degli incarichi di Elevata Qualificazione sono determinate separatamente dal Fondo ai sensi dell’art. 20 del CCNL 28.10.2026.',
    85:'le altre risorse soggette al limite, comprese quelle del segretario: € …',
    90:'margine disponibile o, se negativo, superamento del limite: € …',
    93:'La verifica per il 2027 considera le risorse soggette al limite secondo l’art. 37, comma 5, del CCNL 28.10.2026 e le esclusioni previste dalle disposizioni applicabili.'
  };
  const paragraphs=layout.annex.map((line,i)=>{
    let text=current[i]??line.replace(/(anno|annualità|Fondo) 2026/g,'$1 2027');
    if([53,54].includes(i))text=text.replace('Art. 59 del CCNL 23.2.2026','Art. 38 del CCNL 28.10.2026');
    if(i===11||i===12){
      if(values[i])return values[i]+text.slice(text.indexOf(' per la '));
      const what=i===11?'risorse stabili':'risorse variabili';
      const number=ask({key:'atto'+i,label:'Numero dell’atto relativo alle '+what});
      const day=ask({key:'data'+i,type:'date',label:'Data dell’atto relativo alle '+what});
      return text.replace('…',()=>number).replace('…',()=>day.split('-').reverse().join('/'));
    }
    if(!text.includes('…'))return text;
    const value=values[i]??ask({key:'allegato'+i,label:text.replace('…',''),type:'number'});
    if(values[i]===euro())return text.replace(/(?:€\s*)?…/,()=>value);
    return text.replace('…',()=>value);
  });
  const tables=layout.tables.map(table=>table.map(row=>[...row]));
  const article=(id:number)=>doc.articles.findIndex(a=>a.source===id)+1;
  const ref=(s:string)=>s.split(/[-/]/).map(n=>article(short?shortArticles[Number(n)-1]?.id:Number(n))).filter(Boolean).join('/')||'—';
  const costs={...amounts};
  // Annual agreements assign a distinct article to each financed institute.
  if(!doc.annual){
    costs.holidays=(costs.holidays||0)+(costs.ordinaryNightHoliday||0);
    delete costs.ordinaryNightHoliday;
  }
  if(!short){
    for(const [name,source,n] of split){
      if(name!==allocationInstitutes.statutory.title)continue;
      const category=[/tecnich/i,/avvocat/i,/imu|tari/i,/tributari/i,/sponsor/i,/sanatori/i].findIndex(re=>re.test(source));
      if(category<0)continue;
      const key=keys.lunga[15+category];
      const amount=Number(n.replace(/\./g,'').replace(',','.'));
      costs[key]=(costs[key]||0)+amount;
      costs.statutory-=amount;
    }
  }
  const total=Object.values(amounts).reduce((a,b)=>a+b,0);
  const percentage=(n:number,base:number)=>base?euro(100*n/base)+' %':'—';
  const distribution=tables[0];
  const last=distribution.pop()!;
  const money=(n?:number)=>n==null?euro(n):'€ '+euro(n);
  const refs:Record<string,string>={};
  if(doc.annual)Object.keys(amounts).forEach((key,i)=>refs[key]=String(i+2));
  distribution.slice(1).forEach((row,i)=>{
    const key=keys[doc.edition][i+1];
    const n=costs[key]||0;
    const referenceKey=!short&&i>=14&&i<=19?'statutory':key;
    row[0]=doc.annual?(refs[referenceKey]||'—'):ref(row[0]);
    row[2]=money(n);
    row[3]=percentage(n,total);
    delete costs[key];
  });
  for(const [key,n] of Object.entries(costs)){
    if(!n)continue;
    const title=allocationInstitutes[key as keyof typeof allocationInstitutes].title;
    distribution.push([refs[key]||String(article(key==='leave'?23:34)),title,money(n),percentage(n,total)]);
  }
  last[2]=money(total);
  distribution.push(last);
  const outside=external.slice(0,tables[1].length-1);
  const base=outside.every(n=>n!=null)?outside.reduce<number>((a,b)=>a+(b??0),0):undefined;
  tables[1].slice(1).forEach((row,i)=>{
    row[0]=doc.annual?'—':ref(row[0]);
    const amount=outside[i];
    row[2]=money(amount);
    if(row.length===4)row[3]=base==null || amount==null?euro():percentage(amount,base);
  });
  return {paragraphs,tables};
}
