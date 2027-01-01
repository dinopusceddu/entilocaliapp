import { originalLayout } from './original';
import { constitutionReport2027 } from '../logic/calculation/constitutionReport2027';
import type { CalculationResult, FundData } from '../domain';
import { allocationInstitutes } from '../domain/allocation2027';
import { presentArt23Verification } from '../domain/art23Verification';
import type { Current2027Component } from '../domain/current2027';
import { defaultMonetaryPolicy, parseMonetaryValue } from '../domain/monetaryBoundary';
import { resolveAllocation2027 } from '../logic/distribution/allocation2027';
import { resolveEq2027Analysis } from '../logic/calculation/eq2027';
import { resolveOvertime2027 } from '../logic/calculation/overtime2027';
import { clauses } from './clauses';
import type { Answers, Archive, Contract, Phase, Question } from './model';

const pending='Da verificare';
const euro=(n?:number|null)=>n==null?pending:n.toLocaleString('it-IT',{useGrouping:false,minimumFractionDigits:2,maximumFractionDigits:2}).replace(/\B(?=(\d{3})+,)/g,'.');
const money=(n?:number|null)=>n==null?pending:'€ '+euro(n);
const date=(s:string)=>s.split('-').reverse().join('/');
const safe=(s:string)=>s.replace(/[^\p{L}\d-]+/gu,'_');
export function prepare(fund:FundData,result:CalculationResult|null|undefined,mode:Archive['active'],answers:Answers,stage:Phase){
  const annual=mode==='annuale', draft=stage==='Bozza', final=stage==='Definitivo';
  const data=fund.annualData, entity=data.denominazioneEnte?.trim()||'';
  const report=constitutionReport2027(result);
  const detail=(component:string)=>report.report.rows.filter(row=>row.amount && row.status==='VALID' &&
    (component==='DEDUCTION'?row.operation==='DEDUCTION':row.operation==='ADDITION' && row.component===component))
    .map(row=>[row.description,euro(row.amount)]);
  const allocation=resolveAllocation2027(fund,result);
  const {uses,rows}=allocation, check=draft?allocation.proposal:allocation.agreed;
  const eq=resolveEq2027Analysis(data,fund.fondoElevateQualificazioniData||{},fund.fondoAccessorioDipendenteData||{});
  const overtime=resolveOvertime2027(data,fund.fondoAccessorioDipendenteData||{});
  const limit=result?.compliance?.art23c2;
  const verification=presentArt23Verification(result);
  const review=limit?.review2027;
  const current=verification.status==='STALE'?[]:review?.rows??[];
  const limitAmount=verification.ready || (verification.status!=='STALE' && review?.limitReady)?limit?.limite:undefined;
  const comparisonComplete=verification.ready && !verification.forecast;
  const subjectTotal=comparisonComplete?limit?.valoreSoggetto:undefined;
  const margin=comparisonComplete?limit?.delta:undefined;
  const documentedSubtotal=!comparisonComplete && !verification.forecast && verification.status!=='STALE'
    ? review?.documentedSubtotal : undefined;
  const subject=(id:Current2027Component)=>{
    const row=current.find(item=>item.id===id);
    if(row?.notApplicable && !row.issues.length)return 0;
    return row?.documented && !row.evidence?.forecast?row.subject:undefined;
  };
  const exclusions=comparisonComplete && current.length
    ? current.reduce((sum,row)=>sum+Math.round((row.excluded??0)*100),0)/100 : undefined;
  const economicPending=report.report.unresolvedItems.filter(row=>row.economicEffect!==false);
  const gross=(component:'STABLE'|'VARIABLE')=>
    !report.stale && !economicPending.some(row=>row.component===component && row.operation==='ADDITION')
      ? report[component==='STABLE'?'stable':'variable'] ??
        report.report.rows.find(row=>row.component===component && row.operation==='ADDITION' && row.status==='VALID' && row.amount===0)?.amount
      : undefined;
  const stable=gross('STABLE'), variable=gross('VARIABLE');
  const reductions=!report.stale && !economicPending.some(row=>row.operation==='DEDUCTION')
    ? report.reductionAmount ?? report.report.rows.find(row=>row.operation==='DEDUCTION' && row.status==='VALID' && row.amount===0)?.amount
    : undefined;
  const fundTotal=!report.stale && !economicPending.length?report.total:undefined;
  const fundSubtotal=fundTotal==null && !report.stale?report.verifiedEconomicTotal:undefined;
  const fixedTotal=uses.rows.every(row=>row.effective!=null && !row.issues.length)?uses.fixed:undefined;
  const residueTotal=uses.residues.every(row=>!row.issue)?uses.residueTotal:undefined;
  const available=fundTotal!=null && fixedTotal!=null && residueTotal!=null?uses.available:undefined;
  const restricted=fundTotal!=null && residueTotal!=null?uses.restricted:undefined;
  const eqZero=current.some(row=>row.id==='eq' && row.status==='Zero attestato' && !row.evidence?.forecast);
  const eqPosition=eq.posizione??(eqZero?0:undefined);
  const eqResult=eq.risultato??(eqZero?0:undefined);
  const eqTotal=eq.netTotal>0 || eqZero?eq.netTotal:undefined;
  const errors:string[]=[], blockers:string[]=[], questions:Question[]=[];
  const ask=(q:Question)=>{
    questions.push(q);
    const value=answers[q.key]?.trim()||'';
    const valid=value && (q.type!=='time'||/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) && (q.type!=='date'||(/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value)) && (!q.options||q.options.includes(value)) && !/(?:…|_{2,}|\.{3}|\[da compilare\])/i.test(value);
    if(!valid&&!q.optional)errors.push(q.label);
    return valid?value:q.optional?'':'[da compilare]';
  };
  if(Number(data.annoRiferimento)!==2027 || !entity)blockers.push('Selezionare un ente e il Fondo 2027.');
  if(data.hasDirigenza==null)blockers.push('Indicare se l’ente ha personale dirigente nei dati dell’ente.');
  if(!data.riparto2027 || !rows.some(r=>(r.proposed??0)>0))blockers.push('Inserire e salvare la proposta in Distribuzione.');
  const period=ask({key:'period',label:annual?'Triennio del CCDI vigente':'Triennio normativo del CCDI',options:['2026-2028','2027-2029']});
  const edition=data.hasDirigenza?'lunga':ask({key:'edition',label:'Testo di riferimento',options:['breve','lunga']});
  if(period.startsWith('[')||edition.startsWith('['))blockers.push('Completare la scelta del triennio e del modello.');
  const model=edition==='breve'?'breve':'lunga';
  const title=annual?'Accordo economico annuale 2027':'Contratto collettivo decentrato integrativo '+period;
  const opening=['Personale non dirigente · Comparto Funzioni Locali','CCDI '+period+' · Utilizzo del Fondo risorse decentrate 2027'];
  if(annual){
    const ref=ask({key:'reference',label:'Estremi del CCDI vigente e relativi articoli sul riparto'});
    const signed=ask({key:'signed',type:'date',label:'Data di sottoscrizione del CCDI vigente'});
    opening.push('In attuazione del CCDI '+period+' sottoscritto il '+date(signed)+' ('+ref+'), le parti definiscono le sole destinazioni economiche del 2027. Restano ferme le disposizioni normative vigenti.');
  }
  const meta=data.documentMetadata;
  const number=meta?.numeroDetermina?.trim(), issued=meta?.dataDetermina;
  const savedAct=data.costituzione2027?.constitutiveAct?.trim() ||
    (number && issued ? 'Determinazione n. '+number+' del '+date(issued) : '');
  const act=savedAct||[answers.atto11,answers.atto12].filter(Boolean).join(' / ');
  const place=ask({key:'place',label:'Sede della delegazione trattante'});
  const day=ask({key:final?'finalDay':'day',label:final?'Data della sottoscrizione definitiva':'Data della seduta negoziale',type:'date'});
  const time=ask({key:final?'finalHour':'hour',label:'Ora della seduta',type:'time'});
  if(annual && answers.signed>day)errors.push('Verificare la data del CCDI vigente.');
  const signatures:string[]=[];
  const names:string[][]=[];
  for(const [role,name] of Object.entries({president:'Presidente della delegazione di parte pubblica',members:'Altri componenti di parte pubblica',rsu:'RSU',union:'Organizzazioni sindacali'})){
    const group:string[]=[];
    names.push(group);
    const count=Math.max(1,Math.min(50,Number(answers[(final?'firma_':'')+role+'Count'])||1));
    for(let i=0;i<count;i++){
      const key=(final?'firma_':'')+role+i;
      const who=ask({key,label:name+' · nominativo'+(role==='union'?' e sigla':'')+(role==='members'?' (se presente)':''),optional:role==='members'});
      if(!who)continue;
      const presence=ask({key:key+'status',label:name+' · partecipazione',options:['Presente e firmatario','Presente senza firma','Assente']});
      group.push(who);
      opening.push(name+' · '+who+' — '+presence);
      if(presence==='Presente e firmatario')signatures.push(name+' · '+who);
    }
  }
  if(!signatures.some(s=>s.startsWith('Presidente'))||!signatures.some(s=>/^(RSU|Organizzazioni)/.test(s)))errors.push('Individuare i firmatari di entrambe le delegazioni.');
  opening.splice(2,0,'Seduta del '+date(day)+' alle ore '+time+' presso '+place+'.');
  if(verification.forecast || allocation.simulation || !uses.constituted || !verification.isCompliant || result?.canonicalFund?.status!=='VALID')
    errors.push('Completare la costituzione e la verifica del limite in Controllo dei limiti.');
  if(!draft && (!allocation.hasAgreement || rows.some(r=>r.agreed==null && (r.proposed??0)>0)))errors.push('Indicare il concordato su ciascuna proposta, anche quando è pari a zero.');
  if(check.freeBalance!==0 || check.over.length || check.restrictions.some(x=>x.unassigned!==0) ||
    check.allocated!==Math.round((uses.available??0)*100) || check.majorityGap || check.performanceGap)
    errors.push('Verificare quadratura, destinazioni vincolate e quote minime in Distribuzione.');
  errors.push(...allocation.issues.filter(i=>!/(liquidazion|acquisire l’economia|^Proposta ·)/i.test(i.message)).map(i=>i.message));
  const amounts:Record<string,number>={};
  const split:string[][]=[];
  for(const row of rows){
    const amount=draft?row.proposed:row.agreed;
    if(amount==null || amount===0)continue;
    if(amount<0 || !Number.isFinite(amount))errors.push('Correggere gli importi in Distribuzione.');
    const key=row.institute||'legacy';
    if(key==='legacy'||!Object.prototype.hasOwnProperty.call(allocationInstitutes,key)){
      blockers.push('Classificare la voce di riparto in Distribuzione prima di predisporre il contratto.');
      continue;
    }
    amounts[key]=(amounts[key]||0)+amount;
    split.push([allocationInstitutes[key].title,allocation.sources.find(s=>s.id===row.source)?.name||'Da identificare',euro(amount)]);
  }
  const perf=(amounts.individual||0)+(amounts.individualPremium||0)+(amounts.organisational||0);
  const org=perf?Math.round((amounts.organisational||0)*10000/perf)/100:0;
  const percent=(n:number)=>String(n).replace('.',',');
  const auto:Answers={B12_0:entity,L17_0:entity,B20_0:euro(overtime.ordinary),B71_0:euro(eqResult),
    L359_0:euro(eqResult),L397_0:euro(eqTotal),B17_0:euro(amounts.cdsPrevidenza||0),B17_1:euro(amounts.cdsWelfare||0),B17_2:euro(amounts.cdsProjects||0)};
  // The financial decisions are read afresh for every phase and never copied into saved answers.
  if(amounts.welfare>0)auto.Bopt229='B';
  auto.L61_0=auto.B17_0;
  auto.L72_0=euro(overtime.total);
  const increase=data.incrementoFondoStraordinario;
  if(increase!=null && !overtime.incrementIssue && data.straordinario2027?.increment?.confirmed){
    auto.Bopt22=auto.Lopt74=increase>0?'B':'A';
    auto.B23_0=auto.L75_0=euro(increase);
    auto.cut=overtime.fundDeduction>0?'Sì':'No';
    auto.Lopt78=overtime.fundDeduction>0?'B':'A';
    auto.B23_1=auto.L79_0=euro(overtime.fundDeduction);
  }
  const eqCut=fund.fondoElevateQualificazioniData?.ris_incrementoConRiduzioneFondoDipendenti;
  const verifiedEqCuts=report.report.rows.filter(row=>row.operation==='DEDUCTION' && row.status==='VALID'
    && row.description.startsWith('D.08 ')).reduce((sum,row)=>sum+Math.round((row.amount??0)*100),0)/100;
  const eqTransfer=eq.d08FrdAmount>0 ? (verifiedEqCuts>0 && !eqCut ? verifiedEqCuts : undefined) : eqCut;
  if(eqTransfer!=null){
    auto.Bopt76=eqTransfer>0?'B':'A';
    auto.B77_0=auto.B77_1=euro(eqTransfer);
  }
  if(perf){
    auto.B238_0=auto.L803_0=percent(org);
    auto.B239_0=auto.L804_0=percent(Math.round((100-org)*100)/100);
    if(allocation.basis)auto.B236_0=auto.L800_0=percent(Math.round(check.performance*10000/allocation.basis)/100);
    const criteria=fund.distribuzioneRisorseData;
    if(criteria.criteri_percMaggiorazionePremio)auto.B251_0=auto.L810_0=percent(criteria.criteri_percMaggiorazionePremio);
    if(criteria.criteri_percDipendentiBonus)auto.B250_0=auto.L809_0=percent(criteria.criteri_percDipendentiBonus);
  }

  const articles:Contract['articles']=annual?[]:clauses(model,false,period,!!data.hasDirigenza,answers,amounts,auto,ask,errors);
  if(perf && !annual && allocation.art48Applicable){
    const percentValue=(k:string)=>Number((auto[k]||answers[k]||'').replace(',','.'));
    const rate=percentValue(model==='breve'?'B251_0':'L810_0');
    const share=percentValue(model==='breve'?'B250_0':'L809_0');
    const conditional=model==='breve'?answers.Bopt256==='B':answers.goals==='Sì';
    if(rate<(conditional?20:(allocation.personnelCount??0)>10?30:25)||rate>100||!(share>0&&share<100))
      errors.push('Performance · Verificare la misura della maggiorazione e la quota limitata dei beneficiari.');
  }
  if(annual)articles.push({title:'Oggetto e durata',lines:['Il presente accordo disciplina il riparto delle risorse disponibili per l’esercizio 2027 secondo l’Allegato A, parte integrante dell’accordo.']});
  for(const [key,value] of Object.entries(amounts)){
    const spec=allocationInstitutes[key as keyof typeof allocationInstitutes];
    if(!annual)continue;
    const criteria=ask({key:'annual'+key,label:spec.title+' · criteri di attribuzione per il 2027',hint:spec.normativeRef+' · € '+euro(value)});
    const lines=[spec.normativeRef+'. Per il 2027 le parti destinano euro '+euro(value)+'.',criteria];
    if(annual && model==='lunga'){
      lines.push('Destinatari e condizioni di accesso · '+ask({key:'recipients'+key,label:spec.title+' · destinatari e requisiti'}));
      lines.push('Modalità di verifica e liquidazione · '+ask({key:'verification'+key,label:spec.title+' · verifica e liquidazione'}));
    }
    articles.push({title:spec.title,lines});
  }
  if(final){
    const pre=ask({key:'pre',type:'date',label:'Sottoscrizione dell’ipotesi'});
    const sent=ask({key:'sent',type:'date',label:'Trasmissione all’organo di revisione'});
    const outcome=ask({key:'outcome',label:'Controllo dell’organo di revisione',options:['Parere favorevole','Decorso di 15 giorni senza rilievi','Rilievi da risolvere']});
    const opinion=outcome==='Parere favorevole'?ask({key:'opinion',label:'Estremi del parere favorevole'}):'';
    const reviewed=opinion?ask({key:'reviewed',label:'Data del parere',type:'date'}):sent;
    const auth=ask({key:'auth',label:'Estremi della deliberazione di autorizzazione alla firma'});
    const authorized=ask({key:'authorized',label:'Data della deliberazione',type:'date'});
    if(outcome==='Rilievi da risolvere' || answers.day>pre || pre>sent || sent>reviewed || reviewed>authorized || authorized>day ||
      (outcome.startsWith('Decorso') && Date.parse(authorized)-Date.parse(sent)<15*86400000))errors.push('Controllare la sequenza degli atti e risolvere gli eventuali rilievi.');
    if(ask({key:'unchanged',label:'Confermare la conformità del testo all’ipotesi sottoposta a controllo',options:['Confermo','Da verificare']})!=='Confermo')errors.push('Verificare la conformità all’ipotesi.');
    opening.push('Ipotesi del '+date(pre)+', trasmessa il '+date(sent)+'. '+outcome+(opinion?' · '+opinion+' del '+date(reviewed):'')+'. Autorizzazione alla sottoscrizione definitiva · '+auth+' del '+date(authorized)+'.');
  }
  const externalAmount=(key:string,label:string,hint:string)=>{
    const value=ask({key,label,hint,type:'number'});
    if(value==='[da compilare]')return undefined;
    const parsed=parseMonetaryValue(value.replace(',','.'),defaultMonetaryPolicy,key);
    if(parsed.status==='VALID')return parsed.value;
    errors.push(label);
    return undefined;
  };
  const plExternalLabel='Previdenza complementare e welfare della Polizia Locale fuori dal Fondo';
  const otherExternalLabel='Altre risorse per trattamenti accessori fuori dal Fondo';
  const plExternal=externalAmount('allegatoExternalPl',plExternalLabel+' (€)',
    'Indicare la sola quota finanziata fuori dal Fondo, al netto delle somme già comprese nel riparto. Inserire 0 se assente. Usare al massimo due decimali.');
  const otherExternal=externalAmount('allegatoExternalOther',otherExternalLabel+' (€)',
    'Indicare le sole risorse previste dalla legge, al netto delle quote già esposte per Polizia Locale, straordinario ed Elevate Qualificazioni e di quelle comprese nel Fondo. Inserire 0 se assenti. Usare al massimo due decimali.');
  const annex=[
    {title:'Oggetto e fonti',rows:[['Destinazione del Fondo 2027','Artt. 37 e 38 CCNL 28.10.2026']]},
    {title:'Costituzione annuale',rows:[['Determinazione',act]]},
    {title:'Risorse stabili',rows:[...detail('STABLE'),['Parte stabile lorda',euro(stable)],['Parte stabile netta',euro(report.stale?undefined:report.ledger?.stableTotal)]]},
    {title:'Risorse variabili',rows:[...detail('VARIABLE'),['Parte variabile lorda',euro(variable)],['Parte variabile netta',euro(report.stale?undefined:report.ledger?.variableTotal)]]},
    {title:'Riduzioni',rows:[...detail('DEDUCTION'),['Totale decurtazioni già applicate',euro(reductions)]]},
    {title:'Fondo costituito',rows:[['Totale',euro(fundTotal)],...(fundSubtotal==null?[]:[['Subtotale delle poste verificate',euro(fundSubtotal)]]),['Residui',euro(residueTotal)]]},
    {title:'Disponibilità e riparto 2027',rows:[...uses.rows.filter(r=>r.effective).map(r=>[r.title,euro(r.effective)]),
      ['Totale utilizzi fissi',euro(fixedTotal)],['Disponibile',euro(available)],['Di cui vincolato',euro(restricted)],
      ['Istituto','Fonte',draft?'Proposta (€)':'Concordato (€)'],...split,['Totale ripartito',euro(check.allocated/100)],
      ['Partecipanti alla distribuzione',String(data.riparto2027?.performanceParticipants??'Da indicare')]]},
    {title:'Elevate qualificazioni e poste esterne al Fondo',rows:[['Posizione',euro(eqPosition)],['Risultato',euro(eqResult)],['Straordinario',euro(overtime.total)],
      [plExternalLabel,euro(plExternal)],[otherExternalLabel,euro(otherExternal)]]},
    {title:'Verifica del limite dell’art. 23, comma 2, D.Lgs. 75/2017',rows:[
      [verification.forecast?'Limite adeguato · quadro previsionale':'Limite adeguato',euro(limitAmount)],
      ['Trattamento accessorio soggetto',euro(subjectTotal)],['Margine o superamento',euro(margin)],
      ...(documentedSubtotal==null?[]:[['Subtotale delle quote documentate',euro(documentedSubtotal)]])
    ]}
  ];
  const filename=(annual?'Accordo_Economico_':'CCDI_')+safe(entity)+(annual?'_2027_CCDI_':'_')+period+'_'+stage.toUpperCase()+'.docx';
  const document:Contract={title,entity,period,edition:model,stage,annual,opening,articles,annex,signatures,filename};
  const fixed=(kind:string)=>euro(uses.rows.find(row=>row.kind===kind)?.effective);
  const values:Record<number,string>={
    26:'2027',47:'2027',43:euro(reductions),48:euro(stable),49:euro(variable),
    50:euro(stable!=null && variable!=null?report.expenses:undefined),51:euro(reductions),52:euro(fundTotal),63:euro(fundTotal),
    64:fixed('progression'),65:fixed('allowance'),66:fixed('nursery'),67:fixed('formerVIII'),68:fixed('school'),
    69:euro(available),74:euro(eqPosition),75:euro(eqResult),76:euro(eqResult),78:euro(eqTotal),
    82:euro(subject('dipendente')),83:euro(subject('eq')),84:euro(subject('straordinario')),85:euro(subject('segretario')),
    86:euro(subject('dirigenza')),87:euro(exclusions),
    88:euro(subjectTotal),89:euro(limitAmount),90:euro(margin)
  };
  values[77]=euro(eq.compensoInterim);
  const cuts=[0,0,0,0];
  for(const row of report.report.rows){
    if(row.operation!=='DEDUCTION'||row.status!=='VALID'||row.amount==null) continue;
    const code=row.description.match(/^D[.]\d{2}\b/)?.[0];
    const group=code==='D.03'?0:code==='D.08'||code==='D.12'||/st_riduzionePerIncrementoEQ|st_art67c1_decurtazionePO_AP_EntiDirigenza/.test(row.id)?1:
      code==='D.04'||code==='D.05'?2:3;
    cuts[group]+=Math.round(row.amount*100);
  }
  cuts.forEach((c,i)=>values[39+i]=euro(reductions==null ? undefined : c/100));
  if(reductions!=null && cuts.reduce((s,n)=>s+n,0)!==Math.round(reductions*100))
    errors.push('Allegato A · Verificare le decurtazioni nella costituzione del Fondo.');
  if(savedAct){
    const same=ask({key:'attoUnico',label:'L’atto di costituzione comprende sia le risorse stabili sia quelle variabili?',
      hint:savedAct,options:['Sì','No, gli atti sono distinti']});
    if(same!=='No, gli atti sono distinti'){
      values[11]=values[12]=savedAct;
    }
  }
  const additionalOvertime=overtime.total!=null && overtime.ordinary!=null?Math.max(0,overtime.total-overtime.ordinary):undefined;
  const external=[plExternal,overtime.ordinary,additionalOvertime,eqTotal,otherExternal];
  const layout=originalLayout(document,amounts,values,external,split,euro,ask);
  const schedule=(component:'STABLE'|'VARIABLE',total?:number|null)=>{
    const rows=report.report.rows.filter(row=>row.component===component&&row.operation==='ADDITION'
      &&row.status==='VALID'&&row.amount!=null&&row.amount!==0);
    const table=rows.map(row=>{
      const entry=report.ledger?.entries.find(item=>item.id===row.id);
      const origin=entry?.provenance;
      const title=origin&&typeof origin==='object'&&'title' in origin?String(origin.title??''):'';
      const description=[...new Set([row.description,title,row.normativeRef].filter(Boolean))].join(' · ');
      return [description,money(row.amount)];
    });
    const kind=component==='STABLE'?'stabili':'variabili';
    table.push(['Totale risorse '+kind+' prima delle riduzioni',money(total)]);
    return table;
  };
  layout.tables[2]=schedule('STABLE',stable);
  layout.tables[3]=schedule('VARIABLE',variable);
  if(fundSubtotal!=null)layout.paragraphs[52]+='. Subtotale delle poste verificate: '+money(fundSubtotal)+'.';
  layout.paragraphs[61]+=' Residui utilizzabili per il 2027: '+money(residueTotal)+'.';
  layout.paragraphs[68]+='. Totale impieghi fissi: '+money(fixedTotal)+'.';
  layout.paragraphs[69]+='. Di cui risorse vincolate: '+money(restricted)+'.';
  if(documentedSubtotal!=null)layout.paragraphs[88]+='. Subtotale delle quote documentate: '+money(documentedSubtotal)+'.';
  if(verification.forecast)layout.paragraphs[89]+='. Quadro previsionale.';
  const figurative=report.ledger?.entries.find(row=>row.id==='ART60_ART23_FIGURATIVE'&&row.status==='VALID')?.amount;
  if(figurative && subject('dipendente')!=null && !report.subjectPending && fundTotal!=null){
    layout.paragraphs[82]+='. Di cui € '+euro(report.knownSubject-figurative)+
      ' per risorse economiche e € '+euro(figurative)+
      ' per la quota figurativa di cui all’art. 60, comma 2, del CCNL 23.2.2026, computata esclusivamente ai fini del limite.';
  }
  const adjustments=detail('DEDUCTION').map(([label,n])=>label+' (€ '+n+')');
  if(adjustments.length)layout.paragraphs[43]+='. Dettaglio delle riduzioni: '+adjustments.join(', ')+'.';

  document.original={...layout,names,place,day:date(day),hour:time,authorization:final?answers.auth||'':'',
    authorized:final?date(answers.authorized||''):'',silent:final&&!!answers.outcome?.startsWith('Decorso')};
  if(/\[da compilare\]|\bDa verificare\b|"Da indicare"|"Da identificare"|…|\.{3}|_{2,}/i.test(JSON.stringify([articles,opening,layout.paragraphs,layout.tables,annex])))
    errors.push('Completare i dati mancanti indicati nell’anteprima.');
  return {document,questions,errors:[...new Set(errors)],blockers,allocation,amounts};
}
