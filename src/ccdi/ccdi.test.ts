import { describe,it,expect } from 'vitest';
import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { createEmptyFundData } from '../domain/emptyFund';
import { FundDataSchema } from '../schemas/fundDataSchemas';
import { deriveCanonicalFundResult } from '../logic/calculation/canonicalFundLedger';
import type { CalculationResult } from '../domain';
import type { Current2027Row } from '../domain/current2027';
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
  const fundEntry={source:'MANUAL',component:'STABLE',art23Treatment:'SUBJECT',status:'VALID',competenceYear:2027} as const;
  const documented=(id:Current2027Row['id'],subject:number):Current2027Row=>({
    id,status:subject===0?'Zero attestato':'Documentato',notApplicable:false,documented:true,
    issues:[],total:subject,subject,excluded:0,hasInput:true
  });
  const notApplicable=(id:Current2027Row['id']):Current2027Row=>({
    id,status:'Inapplicabile',notApplicable:true,documented:false,issues:[],hasInput:false
  });
  const withVerification=(canonicalFund:CalculationResult['canonicalFund'],art23c2:CalculationResult['compliance']['art23c2'])=>{
    const result:Pick<CalculationResult,'canonicalFund'|'compliance'>={canonicalFund,compliance:{checks:[],art23c2}};
    return result as CalculationResult;
  };
  const phaseAnswers={
    period:'2027-2029',reference:'CCDI vigente, articolo 10',signed:'2027-01-05',
    place:'Municipio',day:'2027-03-01',hour:'11:00',president0:'Mario Rossi',rsu0:'Anna Bianchi',union0:'Luca Verdi · FP',
    president0status:'Presente e firmatario',rsu0status:'Presente e firmatario',union0status:'Presente e firmatario',
    attoUnico:'Sì',allegatoExternalPl:'0',allegatoExternalOther:'0',
    annualindividual:'Riparto secondo i criteri del sistema di valutazione.',
    recipientsindividual:'Personale in servizio',verificationindividual:'Liquidazione dopo la valutazione annuale',
    finalDay:'2027-04-04',finalHour:'11:00',firma_president0:'Mario Rossi',firma_rsu0:'Anna Bianchi',firma_union0:'Luca Verdi · FP',
    firma_president0status:'Presente e firmatario',firma_rsu0status:'Presente e firmatario',firma_union0status:'Presente e firmatario',
    pre:'2027-03-01',sent:'2027-03-02',outcome:'Parere favorevole',opinion:'Verbale n. 12',reviewed:'2027-03-20',
    auth:'Deliberazione n. 27',authorized:'2027-03-25',unchanged:'Confermo'
  };
  const contentError='Completare i dati mancanti indicati nell’anteprima.';
  const fundError='Completare la costituzione e la verifica del limite in Controllo dei limiti.';
  for(const edition of ['breve','lunga'] as const){
    it.each(['triennale','annuale'] as const)(edition+' · %s · anteprima e Word espongono i subtotali documentati',async(mode)=>{
      const f=setup();
      const canonicalFund=deriveCanonicalFundResult([
        {...fundEntry,id:'base',operation:'ADDITION',amount:80000},
        {...fundEntry,id:'variable',component:'VARIABLE',operation:'ADDITION',status:'MISSING',amount:null},
        {...fundEntry,id:'cut',operation:'DEDUCTION',status:'UNDETERMINED',amount:null}
      ]);
      const missing:Current2027Row={
        id:'straordinario',status:'Da acquisire',notApplicable:false,documented:false,issues:['Acquisire lo stanziamento'],hasInput:false
      };
      const art23c2:CalculationResult['compliance']['art23c2']={
        status:'UNDETERMINED',comparisonReady:false,isCompliant:false,
        limite:135000,valoreSoggetto:5000,delta:130000,
        review2027:{limitReady:true,forecast:false,issues:[],documentedSubtotal:5000,
          rows:[documented('eq',5000),missing,{...missing,id:'segretario',subject:0},notApplicable('dirigenza')]}
      };
      const result=withVerification(canonicalFund,art23c2);
      const answers={...phaseAnswers,edition};
      const view=prepare(f,result,mode,answers,'Bozza');
      const {document:d}=view;
      const {paragraphs,tables}=d.original!;
      expect(paragraphs[48]).toContain('€ 80.000,00');
      expect(paragraphs[49]).toContain('Da verificare');
      expect(paragraphs[51]).toContain('Da verificare');
      expect(paragraphs[52]).toContain('Da verificare. Subtotale delle poste verificate: € 80.000,00');
      expect(paragraphs[63]).toContain('Da verificare');
      expect(paragraphs[69]).toContain('Da verificare');
      expect(paragraphs[84]).toContain('Da verificare');
      expect(paragraphs[85]).toContain('Da verificare');
      expect(paragraphs[86]).toContain('€ 0,00');
      expect(paragraphs[87]).toContain('Da verificare');
      expect(paragraphs[88]).toContain('Da verificare. Subtotale delle quote documentate: € 5.000,00');
      expect(paragraphs[89]).toContain('€ 135.000,00');
      expect(paragraphs[90]).toContain('Da verificare');
      expect(tables[0].slice(-1)[0][2]).toBe('€ 8.000,00');
      expect(tables[1][2][2]).toBe('Da verificare');
      expect(tables[1][3][2]).toBe('Da verificare');
      expect(view.blockers).toEqual([]);
      expect(d.annex[5].rows).toContainEqual(['Totale','Da verificare']);
      expect(d.annex[8].rows).toContainEqual(['Margine o superamento','Da verificare']);
      const zip=await JSZip.loadAsync(await word(d,readFileSync('src/ccdi/'+edition+'.docx')));
      const xml=await zip.file('word/document.xml')!.async('string');
      const content=new DOMParser().parseFromString(xml,'application/xml').documentElement.textContent?.replace(/\u00a0/g,' ');
      expect(content).toContain('Subtotale delle quote documentate: € 5.000,00');
      expect(content).toContain('€ 135.000,00');
      expect(content).toContain('€ 8.000,00');
      expect(content).not.toContain('€ Da verificare');
      expect(content).not.toContain('130.000,00');
      for(const phase of ['Ipotesi','Definitivo'] as const){
        expect(prepare(f,result,mode,answers,phase).errors).toEqual(expect.arrayContaining([contentError,fundError]));
      }
    },20000);
    it(edition+' · Ipotesi e Definitivo accettano un quadro completo con zeri attestati',()=>{
      const f=setup();
      f.annualData.costituzione2027={adoption:'adopted',enactedTotal:80000,constitutiveAct:'Determina n. 12 del 03/03/2027'};
      f.annualData.utilizzi2027={fixed:{
        progression:{mode:'notApplicable'},allowance:{mode:'notApplicable'},
        nursery:{mode:'notApplicable'},formerVIII:{mode:'notApplicable'}
      }};
      f.annualData.fondoLavoroStraordinario=0;
      f.annualData.straordinario2027={specificNone:true};
      f.annualData.riparto2027!.rows=[{id:'a',institute:'individual',source:'stable',proposed:80000,agreed:80000}];
      const canonicalFund=deriveCanonicalFundResult([{...fundEntry,id:'base',operation:'ADDITION',amount:80000}]);
      const art23c2:CalculationResult['compliance']['art23c2']={
        status:'VALID',comparisonReady:true,isCompliant:true,limite:135000,valoreSoggetto:80000,delta:55000,
        review2027:{limitReady:true,forecast:false,issues:[],documentedSubtotal:80000,
          rows:[documented('dipendente',80000),documented('eq',0),documented('straordinario',0),notApplicable('segretario'),notApplicable('dirigenza')]}
      };
      const result=withVerification(canonicalFund,art23c2);
      const answers={...phaseAnswers,edition};
      for(const phase of ['Ipotesi','Definitivo'] as const){
        const view=prepare(f,result,'annuale',answers,phase);
        expect(view.errors).toEqual([]);
        const {paragraphs,tables}=view.document.original!;
        expect(paragraphs[52]).toContain('€ 80.000,00');
        expect(paragraphs[88]).toContain('€ 80.000,00');
        expect(paragraphs[90]).toContain('€ 55.000,00');
        expect(paragraphs.slice(83,88).every(line=>line.includes('€ 0,00'))).toBe(true);
        expect(tables[1][1][2]).toBe('€ 0,00');
        expect(tables[1][2][2]).toBe('€ 0,00');
        expect(tables[1][3][2]).toBe('€ 0,00');
        expect(tables[1][5][2]).toBe('€ 0,00');
        const incomplete=prepare(f,result,'annuale',{...answers,allegatoExternalOther:''},phase);
        expect(incomplete.errors).toEqual(expect.arrayContaining([
          'Altre risorse per trattamenti accessori fuori dal Fondo (€)',contentError
        ]));
        expect(incomplete.document.original!.tables[1][5][2]).toBe('Da verificare');
      }
      const {document:d,errors}=prepare(f,{...result,compliance:{...result.compliance,
        art23c2:{...art23c2,status:'STALE',comparisonReady:false,isCompliant:false}
      }},'annuale',answers,'Ipotesi');
      expect(errors).toContain(fundError);
      expect(d.original!.paragraphs.slice(82,91).every(line=>line.includes('Da verificare'))).toBe(true);
    });
    it.each(['triennale','annuale'] as const)(edition+' · %s · risorse fuori Fondo in anteprima e nel Word',async(mode)=>{
      const f=setup();
      f.annualData.fondoLavoroStraordinario=3000;
      f.annualData.straordinario2027={specificNone:true};
      f.fondoElevateQualificazioniData.ris_fondoPO2017=4200;
      f.annualData.riparto2027!.rows!.push({id:'c',institute:'cdsPrevidenza',source:'variable',proposed:555,agreed:555});
      const answers={...phaseAnswers,edition,allegatoExternalPl:' 1250,25 ',allegatoExternalOther:'800.75'};
      const view=prepare(f,null,mode,answers,'Bozza');
      const baseline=prepare(f,null,mode,{...phaseAnswers,edition},'Bozza');
      const {document:d}=view;
      const {tables}=d.original!;
      expect(view.questions.filter(q=>q.key.startsWith('allegatoExternal')).map(q=>[q.key,q.type,q.article])).toEqual([
        ['allegatoExternalPl','number',undefined],['allegatoExternalOther','number',undefined]
      ]);
      expect(view.allocation.proposal).toEqual(baseline.allocation.proposal);
      expect(view.allocation.agreed).toEqual(baseline.allocation.agreed);
      expect(d.annex.slice(0,7)).toEqual(baseline.document.annex.slice(0,7));
      expect(d.annex[8]).toEqual(baseline.document.annex[8]);
      expect(tables[0]).toEqual(baseline.document.original!.tables[0]);
      expect(tables[0][tables[0].length-1][2]).toBe('€ 8.555,00');
      expect(tables[1].slice(1).map(row=>row[2])).toEqual(['€ 1.250,25','€ 3.000,00','€ 0,00','€ 4.200,00','€ 800,75']);
      if(edition==='lunga')expect(tables[1][1][3]).toBe('13,51 %');
      const zip=await JSZip.loadAsync(await word(d,readFileSync('src/ccdi/'+edition+'.docx')));
      const xml=new DOMParser().parseFromString(await zip.file('word/document.xml')!.async('string'),'application/xml');
      const annexMark=Array.from(xml.getElementsByTagName('w:bookmarkStart')).slice(-1)[0];
      const annexHeading=annexMark.parentElement!;
      expect(annexHeading.getElementsByTagName('w:pageBreakBefore')).toHaveLength(1);
      expect(Array.from(annexHeading.previousElementSibling!.getElementsByTagName('w:br'))
        .some(br=>br.getAttribute('w:type')==='page')).toBe(false);
      const tablesInWord=Array.from(xml.getElementsByTagName('w:tbl'));
      const rows=Array.from(tablesInWord[1].getElementsByTagName('w:tr'))
        .map(row=>Array.from(row.getElementsByTagName('w:tc')).map(cell=>cell.textContent?.trim()));
      expect(rows.map(row=>row.map(cell=>cell?.replace(/\u00a0/g,' ')))).toEqual(tables[1]);
      expect(rows[1][2]).toBe('€\u00a01.250,25');
      if(edition==='lunga')expect(rows[1][3]).toBe('13,51\u00a0%');
      tablesInWord.slice(0,2).forEach((table,tableIndex)=>{
        const grid=Array.from(table.getElementsByTagName('w:gridCol')).map(column=>column.getAttribute('w:w'));
        const tableWidth=table.getElementsByTagName('w:tblW')[0];
        expect(table.getElementsByTagName('w:tblLayout')).toHaveLength(1);
        expect(table.getElementsByTagName('w:tblLayout')[0].getAttribute('w:type')).toBe('fixed');
        expect(tableWidth.getAttribute('w:type')).toBe('dxa');
        expect(Number(tableWidth.getAttribute('w:w'))).toBe(grid.reduce((sum,width)=>sum+Number(width),0));
        Array.from(table.getElementsByTagName('w:tr')).forEach((row,index)=>{
          expect(row.getElementsByTagName('w:tblHeader')).toHaveLength(index===0?1:0);
          expect(row.getElementsByTagName('w:cantSplit')).toHaveLength(1);
          expect(row.getElementsByTagName('w:tblPrEx')).toHaveLength(0);
          expect(row.getElementsByTagName('w:gridSpan')).toHaveLength(0);
          const cells=Array.from(row.getElementsByTagName('w:tc'));
          expect(cells.map(cell=>cell.getElementsByTagName('w:tcW')[0].getAttribute('w:w'))).toEqual(grid);
          expect(cells.every(cell=>cell.getElementsByTagName('w:tcW')[0].getAttribute('w:type')==='dxa')).toBe(true);
          cells.forEach((cell,column)=>{
            const numeric=index>0&&column>=2&&/\d/.test(tables[tableIndex][index][column]);
            expect(cell.getElementsByTagName('w:noWrap')).toHaveLength(numeric?1:0);
          });
        });
      });
    },20000);
    for (const mode of ['triennale','annuale'] as const) {
      it(edition+' · '+mode+' · N09 nel Word per proposta e concordato', async()=>{
        const f=setup();
        f.annualData.riparto2027!.rows=[
          {id:'a',institute:'responsibilities',source:'stable',proposed:7000,agreed:6000},
          {id:'b',institute:'responsibilities',source:'variable',proposed:3000,agreed:2500},
        ];
        for (const phase of ['Bozza','Ipotesi','Definitivo'] as const) {
          const expected=phase==='Bozza'?'10.000,00':'8.500,00';
          const {document:d}=prepare(f,null,mode,{edition,period:'2027-2029'},phase);
          const zip=await JSZip.loadAsync(await word(d,readFileSync('src/ccdi/'+edition+'.docx')));
          const xml=await zip.file('word/document.xml')!.async('string');
          const rows=(xml.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g)||[]).map(r=>r.replace(/<[^>]+>/g,''));
          const row=rows.find(r=>/specifiche responsabilità/i.test(r));
          expect(row).toContain(expected);
          expect(row).toContain('100,00');
          if(mode==='annuale')expect(xml.replace(/<[^>]+>/g,'')).toContain('euro '+expected);
        }
      },20000);
    }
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
  it.each(['','   ','-1','-0.001','0.001','Infinity','NaN','0x10','90071992547409.92'])(
    'mantiene da verificare gli importi esterni vuoti o non validi (%j)',(value)=>{
      const view=prepare(setup(),null,'annuale',{...phaseAnswers,edition:'lunga',allegatoExternalPl:value,allegatoExternalOther:value},'Ipotesi');
      expect(view.errors).toEqual(expect.arrayContaining([
        'Previdenza complementare e welfare della Polizia Locale fuori dal Fondo (€)',
        'Altre risorse per trattamenti accessori fuori dal Fondo (€)'
      ]));
      const external=view.document.original!.tables[1];
      expect(external[1].slice(2)).toEqual(['Da verificare','Da verificare']);
      expect(external[5].slice(2)).toEqual(['Da verificare','Da verificare']);
    });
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
  it('calcola il residuo N09 senza ripetere lo stanziamento e lo ricalcola a ogni fase',()=>{
    const f=setup();
    f.annualData.riparto2027!.rows=[{id:'a',institute:'responsibilities',source:'stable',proposed:10000,agreed:8500}];
    const answers={edition:'lunga',period:'2027-2029',responsibilitiesFixed:'600',L524_0:'123'};
    const residual=(phase:'Bozza'|'Ipotesi')=>{
      const view=prepare(f,null,'triennale',answers,phase);
      expect(view.questions.some(q=>q.key==='L524_0')).toBe(false);
      return view.document.articles.find(a=>a.source===21)!.lines.find(l=>l.startsWith('La quota residua'));
    };
    expect(residual('Bozza')).toContain('9.400,00');
    expect(residual('Ipotesi')).toContain('7.900,00');
    answers.responsibilitiesFixed='0';
    expect(residual('Bozza')).toContain('10.000,00');
    answers.responsibilitiesFixed='10001';
    expect(residual('Bozza')).toContain('[da compilare]');
  });
  it('riprende incremento e riduzione per straordinario confermati, anche con vecchie risposte discordanti',()=>{
    const f=setup();
    Object.assign(f.annualData,{fondoLavoroStraordinario:15000,incrementoFondoStraordinario:1200,
      straordinario2027:{increment:{ordinaryIncludes:false,agreementVerified:true,confirmed:true}}});
    f.fondoAccessorioDipendenteData.st_riduzioneFondoStraordinario=700;
    for(const edition of ['breve','lunga']){
      const v=prepare(f,null,'triennale',{edition,period:'2027-2029',Bopt22:'A',Lopt74:'A',cut:'No'},'Bozza');
      const text=v.document.articles.find(a=>a.source===4)!.lines.join(' ');
      expect(text).toContain('1.200,00');
      expect(text).toContain('700,00');
      expect(v.questions.filter(q=>['Bopt22','Lopt74','cut','Lopt78','B23_0','L75_0','L79_0'].includes(q.key))).toHaveLength(0);
    }
  });
  it('riporta le quattro decurtazioni della costituzione e il totale senza doppia imputazione',()=>{
    const base={source:'MANUAL',component:'STABLE',art23Treatment:'SUBJECT',status:'VALID',competenceYear:2027} as const;
    const canonicalFund=deriveCanonicalFundResult([
      {...base,id:'base',operation:'ADDITION',amount:20000},
      ...['D.03','D.08','D.04','D.05','D.09'].map((code,i)=>({
        ...base,id:'ART37_CUT:'+i,operation:'DEDUCTION' as const,amount:100*(i+1)+0.01,
        provenance:{code,description:code+' · Test'}
      }))
    ]);
    for(const edition of ['breve','lunga']){
      const v=prepare(setup(),{canonicalFund,compliance:{}} as CalculationResult,'triennale',{edition,period:'2027-2029',allegato39:'999'},'Bozza');
      const lines=v.document.original!.paragraphs;
      ['100,01','200,01','700,02','500,01','1.500,05'].forEach((amount,i)=>expect(lines[39+i]).toContain(amount));
      expect(v.questions.some(q=>/^allegato(39|4[012])$/.test(q.key))).toBe(false);
    }
  });
  it('riusa atto, interim, previdenza e stanziamento welfare',()=>{
    const f=setup();
    f.annualData.costituzione2027={constitutiveAct:'Determina n. 12 del 03/03/2027'};
    f.fondoElevateQualificazioniData.va_art16c5_CCNL2026_maggiorazioneInterim=321;
    f.annualData.riparto2027!.rows=[
      {id:'w',institute:'welfare',source:'stable',proposed:1000},
      {id:'p',institute:'cdsPrevidenza',source:'variable',proposed:3500},
    ];
    for(const edition of ['breve','lunga']){
      const v=prepare(f,null,'triennale',{edition,period:'2027-2029',attoUnico:'Sì',B230_2:'250'},'Bozza');
      const keys=v.questions.map(q=>q.key);
      expect(keys).not.toContain('atto11');
      expect(keys).not.toContain('allegato77');
      expect(v.document.original!.paragraphs[11]).toContain('Determina n. 12 del 03/03/2027');
      expect(v.document.original!.paragraphs[77]).toContain('321,00');
      if(edition==='lunga')expect(v.document.articles.find(a=>a.source===3)!.lines.join(' ')).toContain('3.500,00');
      else expect(v.document.articles.find(a=>a.source===32)!.lines.join(' ')).toContain('1.250,00');
    }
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
    expect(copy.annualData.ccdi2027?.triennale?.history[0].version).toBe('2.2.0');
  });
  it('riapre le risposte esterne e scarica il prospetto lungo archiviato con le righe originali',async()=>{
    const f=setup();
    const legacyAnswers:Answers={...phaseAnswers,edition:'lunga'};
    delete legacyAnswers.allegatoExternalPl;
    delete legacyAnswers.allegatoExternalOther;
    const legacy=prepare(f,null,'annuale',legacyAnswers,'Bozza').document;
    legacy.original!.tables[1]=legacy.original!.tables[1].slice(0,4);
    legacy.original!.tables[1][1][2]='€ 0,00';
    const answers={...legacyAnswers,allegatoExternalPl:'700,10',allegatoExternalOther:'14'};
    f.annualData.ccdi2027={active:'annuale',annuale:{answers,history:[
      {date:'2027-01-01',version:'2.4.1',answers:legacyAnswers,document:legacy}
    ]}};
    const saved=FundDataSchema.parse(f).annualData.ccdi2027!.annuale!;
    expect(saved.answers).toEqual(answers);
    expect(saved.history[0].answers).toEqual(legacyAnswers);
    const current=prepare(f,null,'annuale',saved.answers,'Bozza').document;
    expect(current.original!.tables[1][1][2]).toBe('€ 700,10');
    expect(current.original!.tables[1][5][2]).toBe('€ 14,00');
    const zip=await JSZip.loadAsync(await word(saved.history[0].document,readFileSync('src/ccdi/lunga.docx')));
    const xml=new DOMParser().parseFromString(await zip.file('word/document.xml')!.async('string'),'application/xml');
    const rows=xml.getElementsByTagName('w:tbl')[1].getElementsByTagName('w:tr');
    expect(rows).toHaveLength(4);
    expect(rows[1].textContent).toContain('€\u00a00,00');
  },20000);
});
