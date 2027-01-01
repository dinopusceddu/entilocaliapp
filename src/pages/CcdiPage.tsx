import React, { useState } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { NavigationScope } from '../domain';
import { APP_VERSION } from '../constants';
import { sameContract } from '../ccdi/model';
import type { Archive, Contract, Phase, Question } from '../ccdi/model';
import { prepare } from '../ccdi/prepare';

const button='rounded-md border bg-white px-3 py-2 text-sm font-semibold text-[#9e0b22] disabled:opacity-50';
const panel='rounded-lg border bg-white p-4 space-y-3';
async function download(doc:Contract){
  const {word}=await import('../ccdi/word');
  const bytes=await word(doc);
  const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}));
  const link=document.createElement('a');
  link.href=url;
  link.download=doc.filename;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
export function CcdiPage(){
  const {state,dispatch,saveState,setScopeAndTab}=useAppContext();
  const fund=state.fundData, data=fund.annualData, store=data.ccdi2027;
  const [consult,setConsult]=useState<Archive["active"]>();
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const mode=(!busy&&fund.metadata?.snapshotStatus!=='OPEN'?consult:undefined)??store?.active??'triennale';
  const record=store?.[mode]??{answers:{},history:[]};
  const {answers,history}=record;
  const stage=(['Ipotesi','Definitivo'].includes(answers.stage)?answers.stage:'Bozza') as Phase;
  const editable=fund.metadata?.snapshotStatus==='OPEN'&&!busy;
  const change=(next:Archive)=>{
    if(!editable)return;
    setNotice('');
    dispatch({type:'UPDATE_ANNUAL_DATA',payload:{ccdi2027:next}});
  };
  const update=(key:string,value:string)=>{
    const next={...answers,[key]:value};
    if(key!=='unchanged')next.unchanged='';
    if(key==='stage'&&value==='Definitivo'&&!next.firma_president0){
      for(const [k,v] of Object.entries(answers))if(/^(members|rsu|union|president)/.test(k))next['firma_'+k]=v;
    }
    change({...store,active:mode,[mode]:{history,answers:next}});
  };
  const [step,setStep]=useState(0);
  const [articleIndex,setArticleIndex]=useState(0);
  const back=()=>void setScopeAndTab(NavigationScope.FONDO,'distribuzioneRisorse');
  if(state.currentYear!==2027)return <p>Il questionario è disponibile per il Fondo 2027.</p>;
  const {document:doc,blockers,errors,questions,allocation,amounts}=prepare(fund,state.calculationResult,mode,answers,stage);
  const last=[...history].reverse().find(r=>r.document.stage==='Ipotesi');
  if(stage==='Definitivo'){
    const hypothesis=prepare(fund,state.calculationResult,mode,answers,'Ipotesi').document;
    if(!last||!sameContract(last.document,hypothesis))errors.push('Archivia l’ipotesi aggiornata prima di predisporre il definitivo.');
  }
  async function save(exportWord=false){
    setBusy(true);
    try{
      const next:Archive={...store,active:mode,[mode]:{answers,history:exportWord?[...history,{date:new Date().toISOString(),version:APP_VERSION,answers,document:doc}]:history}};
      const saved=await saveState({...fund,annualData:{...data,ccdi2027:next}});
      if(!saved.success){setNotice(saved.error||'Salvataggio non riuscito. Riprova.');return;}
      dispatch({type:'UPDATE_ANNUAL_DATA',payload:{ccdi2027:next}});
      setNotice(exportWord?'Revisione archiviata.':'Questionario salvato.');
      if(exportWord)await download(doc);
    }catch{setNotice('Operazione non completata. Verifica le revisioni archiviate e riprova.');}
    finally{setBusy(false);}
  }
  function field(q:Question){
    const attrs={'data-answer':q.key,value:answers[q.key]??(q.key==='stage'?'Bozza':''),onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>)=>update(q.key,e.target.value),
      className:'block w-full rounded-md border p-2 mt-1 text-slate-900 bg-white'};
    const role=q.key.match(/^((?:firma_)?(?:members|rsu|union))(\d+)$/);
    return <div key={q.key} id={'ccdi-'+q.key} className="min-w-0 scroll-mt-32">
      <label className="block font-medium">{q.label}
        {q.hint&&<span className="block whitespace-pre-line text-xs font-normal text-slate-600 my-1">{q.hint}</span>}
        {q.options?<select {...attrs}><option value="">Seleziona…</option>{q.options.map(o=><option key={o}>{o}</option>)}</select>
          :q.type&&q.type!=='text'?<input {...attrs} type={q.type} min={q.type==='number'?0:undefined} step={q.type==='number'?'any':undefined}/>
          :<textarea {...attrs} rows={2}/>}
      </label>
      {role&&+role[2]===Number(answers[role[1]+'Count']||1)-1&&<>
        <button className={button} onClick={()=>update(role[1]+'Count',String(+role[2]+2))}>Aggiungi nominativo</button>
        {+role[2]>0&&<button className={button} onClick={()=>update(role[1]+'Count',role[2])}>Rimuovi ultimo</button>}
      </>}
    </div>;
  }
  const enabled=!!store&&!blockers.length;
  const steps=['Impostazione','Articolato','Compilazione','Sottoscrizione','Verifica'];
  const current=enabled?step:0;
  const include=questions.filter(q=>q.key.startsWith('include'));
  const economic=(q:Question)=>/^(annual|recipients|verification)/.test(q.key);
  const admin=questions.filter(q=>!q.article&&!economic(q)&&!q.key.startsWith('include')&&!['period','edition'].includes(q.key));
  const pending=(q:Question)=>!q.optional&&!answers[q.key]?.trim();
  const work=doc.articles.flatMap((article,index)=>{
    const fields=questions.filter(q=>q.article!=null&&q.article===article.source);
    return fields.length?[{article,index,fields}]:[];
  });
  const active=Math.min(articleIndex,Math.max(0,work.length-1));
  const item=work[active];
  function go(n:number){
    setStep(n);
    document.getElementById('ccdi-start')?.scrollIntoView({block:'start'});
  }
  function articlePage(index:number){
    setArticleIndex(index);
    go(2);
  }
  function line(position:number){
    const related=item.fields.filter(q=>q.position===position);
    const inputs=related.filter(q=>q.inline);
    const source=inputs[0]?.inline;
    const i=item.article.positions!.indexOf(position);
    let next=0;
    return <div key={position} className="space-y-2">
      {related.filter(q=>!q.inline).map(q=>q.choices?
        <fieldset key={q.key} className="space-y-2">
          <legend className="font-semibold">Seleziona il testo da mantenere</legend>
          {q.options!.map((option,j)=><label key={option} className={'flex gap-3 p-3 rounded-lg border cursor-pointer '+(answers[q.key]===option?'border-[#c8102e] bg-rose-50':'border-slate-200')}>
            <input type="radio" name={q.key} value={option} checked={answers[q.key]===option} onChange={()=>update(q.key,option)} className="mt-1 self-start accent-[#c8102e]"/>
            <span className="whitespace-pre-line">{q.choices![j]}</span>
          </label>)}
        </fieldset>:field(q))}
      {source?<p className="leading-9">{source.split(/(…+|\.{2,}|_{2,})/).map((chunk,k)=>{
        if(k%2===0)return chunk;
        const q=inputs[next++];
        if(!q)return chunk;
        return <input key={q.key} aria-label={q.label} data-answer={q.key} value={answers[q.key]??''}
          type={q.type} step="any" onChange={e=>update(q.key,e.target.value)}
          className={'mx-1 rounded border border-slate-300 px-2 py-1 leading-5 focus:border-[#c8102e] '+(q.type==='number'?'w-24':'w-56 max-w-full')}/>;
      })}</p>:i>=0&&<p>{item.article.lines[i]}</p>}
    </div>;
  }
  return <main id="ccdi-start" className="mx-auto max-w-4xl scroll-mt-32 space-y-4 pb-10 text-sm text-slate-900">
    <h1 className="text-xl font-bold">Contrattazione integrativa · Fondo 2027</h1>
    <p>{doc.entity} · Proposta € {(allocation.proposal.allocated/100).toLocaleString('it-IT')} · Concordato € {(allocation.agreed.allocated/100).toLocaleString('it-IT')} <button className="underline text-[#9e0b22]" onClick={back}>Apri Distribuzione</button></p>
    <details className={panel}>
      <summary className="cursor-pointer font-semibold">Importi acquisiti dalla costituzione e dal riparto · {stage==='Bozza'?'Proposta':'Concordato'}</summary>
      <p>Per correggere gli importi apri la sezione di origine. Le modifiche aggiornano il contratto in preparazione.</p>
      {doc.annex.slice(2,7).map(section=><div key={section.title}>
        <h3 className="font-semibold">{section.title}</h3>
        {section.rows.map((row,k)=><p key={k} className="flex flex-wrap justify-between gap-2 border-b py-1">
          <span>{row.slice(0,-1).join(' · ')}</span><strong>{row[row.length-1]}</strong>
        </p>)}
      </div>)}
    </details>
    <nav aria-label="Fasi della contrattazione" className="flex flex-wrap border-b gap-1">
      {steps.map((s,i)=><button key={s} onClick={()=>go(i)} disabled={!enabled&&i!==0} aria-current={current===i?'step':undefined}
        className={'px-3 py-2 font-semibold disabled:opacity-50 '+(current===i?'border-b-2 border-[#c8102e] text-[#c8102e]':'text-slate-600')}>{s}</button>)}
    </nav>
    {current===0&&<>
      {blockers.map(s=><p key={s}>{s}</p>)}
          <fieldset disabled={busy||(!editable&&!store)||(!store&&(!data.riparto2027||!allocation.rows.some(r=>(r.proposed??0)>0)))} className={panel}>
      <legend className="font-bold">Tipo di accordo e durata</legend>
      <label>Accordo<select className="block w-full rounded border p-2" value={store?mode:''} onChange={e=>!editable?setConsult(e.target.value as Archive['active']):change({...store,active:e.target.value as Archive['active']})}>
        <option value="" disabled>Seleziona…</option><option value="triennale">CCDI triennale</option><option value="annuale">Accordo economico annuale 2027</option>
      </select></label>
      <fieldset disabled={!editable}>{store&&questions.filter(q=>['period','edition'].includes(q.key)).map(field)}
      {data.hasDirigenza&&<p>Ente con dirigenza · modello lungo obbligatorio.</p>}
      {store&&field({key:'stage',label:'Fase della trattativa',options:['Bozza','Ipotesi','Definitivo']})}
      </fieldset><p>La bozza utilizza gli importi proposti. Per l’ipotesi e il definitivo occorre completare il riparto concordato.</p>
    </fieldset>

    </>}
    {current===1&&<fieldset disabled={!editable} className={panel}>
      <h2 className="font-bold">Articoli da mantenere</h2>
      {doc.annual?<p>L’accordo comprende le destinazioni economiche del 2027.</p>:<>
        <p>Deseleziona gli articoli che non riguardano l’ente. Le disposizioni generali e gli istituti finanziati sono inclusi automaticamente.</p>
        <div className="grid gap-2 sm:grid-cols-2">{include.map(q=><label key={q.key} className="flex items-start gap-2 rounded border p-2">
          <input type="checkbox" className="mt-1 accent-[#c8102e]" checked={answers[q.key]!=='No'} onChange={e=>update(q.key,e.target.checked?'Sì':'No')}/>{q.label}
        </label>)}</div>
      </>}
      <details><summary>Indice aggiornato · {doc.articles.length} articoli</summary>{doc.articles.map((a,i)=><p key={i}>{i+1}. {a.title}</p>)}</details>
    </fieldset>}
    {current===2&&<fieldset disabled={!editable} className={panel}>
      {doc.annual?questions.filter(economic).map(field):!item?<p>Gli articoli scelti sono già completi.</p>:<>
        <label className="block font-semibold">Articoli con scelte o campi da compilare · {active+1} di {work.length}
          <select value={active} onChange={e=>articlePage(Number(e.target.value))} className="mt-2 block w-full rounded-md border p-2">
            {work.map((w,i)=><option key={i} value={i}>{w.fields.some(pending)?'○':'✓'} Art. {w.index+1} · {w.article.title}</option>)}
          </select>
        </label>
        <progress className="w-full accent-[#c8102e]" max={work.length} value={work.filter(w=>!w.fields.some(pending)).length}/>
        <h2 className="font-bold text-base">Art. {item.index+1} – {item.article.title}</h2>
        {item.article.source===21&&<p className="rounded border bg-slate-50 p-3">
          Specifiche responsabilità · {stage==='Bozza'?'Proposta':'Concordato'} € {(amounts.responsibilities??0).toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:2})}.
          Lo stanziamento complessivo è già nell’Allegato A. Gli importi per singolo incarico sono distinti dal totale.
        </p>}
        {Array.from(new Set(item.fields.map(q=>q.position!))).map(line)}
        <details><summary className="cursor-pointer font-semibold">Leggi l’articolo completo</summary>{item.article.lines.map((s,i)=><p key={i} className="mt-2">{s}</p>)}</details>
      </>}
    </fieldset>}
    {current===3&&<fieldset disabled={!editable} className={panel}>
      <h2 className="font-bold">Delegazioni e atti</h2>
      <div className="grid gap-4 sm:grid-cols-2">{admin.filter(q=>!/^(atto|data|allegato)/.test(q.key)).map(field)}</div>
      <h2 className="font-bold">Allegato A · Estremi e importi da completare</h2>
      <div className="grid gap-4 sm:grid-cols-2">{admin.filter(q=>/^(atto|data|allegato)/.test(q.key)).map(field)}</div>
      {[2,3].map(k=><details key={k}>
        <summary className="cursor-pointer font-semibold">Dettaglio delle risorse {k===2?'stabili':'variabili'}</summary>
        {doc.original?.tables[k].map(([label,value],i)=><div key={i} className="flex justify-between gap-2 border-b py-2">
          <span>{label}</span><strong className="shrink-0">{value}</strong>
        </div>)}
      </details>)}
    </fieldset>}
    {current===4&&<section className={panel}>
      <h2 className="font-bold">{doc.title}</h2>
      {doc.opening.map((s,i)=><p key={i}>{s}</p>)}
      {doc.articles.map((a,i)=><details key={i}><summary className="cursor-pointer font-semibold">Art. {i+1} · {a.title}</summary>{a.lines.map((s,j)=><p key={j} className="my-2">{s}</p>)}</details>)}
      <details><summary>Allegato A · Fondo 2027</summary>{doc.original?.paragraphs.map((s,i)=><p className="my-2" key={i}>{s}</p>)}</details>
      {doc.original?.tables.map((table,i)=><details key={i}><summary>{['Riparto','Risorse esterne','Risorse stabili','Risorse variabili'][i]}</summary>
        <div className="overflow-auto"><table>{/* original rows */}<tbody>{table.map((row,j)=><tr key={j}>{row.map((v,k)=><td key={k} className="border p-2">{v}</td>)}</tr>)}</tbody></table></div>
      </details>)}
      {!!errors.length&&<details open><summary className="font-semibold text-amber-900">Da completare prima della firma</summary>{errors.map(s=>{
        const q=questions.find(x=>x.label===s);
        return <p key={s}>{q?<button className="text-left underline" onClick={()=>q.article?articlePage(work.findIndex(w=>w.article.source===q.article)):go(economic(q)?2:3)}>{s}</button>:s}</p>;
      })}</details>}
    </section>}
    <div className="flex justify-between gap-2">
      <button className={button} disabled={!current} onClick={()=>current===2&&active>0?articlePage(active-1):go(current-1)}>Indietro</button>
      {current<4&&<button className="rounded-md bg-[#c8102e] px-4 py-2 font-semibold text-white disabled:opacity-50" disabled={!enabled} onClick={()=>current===2&&active+1<work.length?articlePage(active+1):go(current+1)}>
        {current===2&&active+1<work.length?'Articolo successivo':steps[current+1]} →</button>}
    </div>
    <div className={panel}>
      {editable?<><button className={button} onClick={()=>void save()}>Salva questionario</button>
        {current===4&&<button className={button} disabled={!enabled||stage!=='Bozza'&&!!errors.length} onClick={()=>void save(true)}>Archivia e scarica {stage} in Word</button>}</>:<p>{busy?'Salvataggio in corso…':'Pratica in consultazione'}</p>}
      <p role="status">{notice}</p>
      {history.length>0&&<h2 className="font-bold">Revisioni archiviate · accordo {mode}</h2>}
      {history.map((r,i)=><button key={i} className={button} onClick={()=>void download(r.document).catch(()=>setNotice('Modello non disponibile. Riprova.'))}>{i+1} · {r.document.stage} · {r.document.period} · {new Date(r.date).toLocaleString('it-IT')}</button>)}
    </div>
  </main>;
}
