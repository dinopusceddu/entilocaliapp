import breve from './breve.json';
import lunga from './lunga.json';
import type { Answers, Contract, Question } from './model';

import { resolveReferences } from './references';
// Each group lists the first paragraph of each alternative, then the first common paragraph.
const alternatives = {
  breve:[[22,23,24],[25,26,27],[49,50,51],[52,53,54],[59,60,61],[68,69,70],[76,77,78],
    [82,86,92],[96,97,98],[99,100,101],[102,103,104],[105,106,107,108],[113,118,124],
    [129,130,131],[133,137,142],[146,147,151],[156,157,158],[163,164,167],[179,180,181,182],
    [184,187,191],[201,202,203],[212,213,214],[217,218,219],[223,224,225],[229,230,231],[232,233,234],[256,257,258]],
  lunga:[[74,75,76],[78,79,80],[84,85,86],[244,245,246],[250,251,255],[369,370,371],
    [462,464,470],[482,484,487],[551,553,555],[619,621,627],[677,678,679,680],[703,704,705],[706,707,708]]
};
export const institutions:Record<number,string[]> = {
  3:['cdsPrevidenza','cdsWelfare','cdsProjects'],19:['conditions'],20:['shifts','onCall','holidays','ordinaryNightHoliday'],
  21:['responsibilities'],22:['function','external'],23:['leave'],24:['educationalExtra'],25:['sharedStaff'],
  26:['internalTeaching'],27:['newProgressions'],28:['statutory'],29:['notices'],30:['blindSwitchboard'],
  31:['cdsProjects'],32:['welfare'],33:['organisational','individual','individualPremium'],35:['union']
};
const money=(value:number)=>value.toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:true});
const gap = /…+|\.{2,}|_{2,}/g;
const label = (s:string)=>s.replace(/^Opzione [ABC]\s*[-–:]\s*/i,'');
export function clauses(edition:Contract['edition'],annual:boolean,period:string,dir:boolean,
  answers:Answers,amounts:Record<string,number>,auto:Record<string,string>,ask:(q:Question)=>string,errors:string[]) {
  const selected = lunga.flatMap(original=>{
    const item = (edition==='breve' ? breve.find(a=>a.id===original.id) : original) ?? original;
    const funded = institutions[item.id]?.some(key=>amounts[key]>0);
    if(annual && !funded) return [];
    if(item===original && edition==='breve' && !funded) return [];
    if(!funded && ![1,17,34,36].includes(item.id)){
      ask({key:'include'+item.id,label:item.title,options:['Sì','No'],optional:true,
        hint:institutions[item.id]?'Mantenere la disciplina senza stanziamento nel 2027?':'Inserire la disciplina nel contratto?'});
      if(answers['include'+item.id]==='No') return [];
    }
    return [{...item,funded,source:item===original?'lunga' as const:'breve' as const}];
  });
  const sequence = new Map(selected.map((a,i)=>[a.id,i+1]));
  return selected.map(({id,title,lines,source})=>{
    const short = source==='breve', prefix = short?'B':'L';
    const group = alternatives[source];
    const positions:number[]=[];
    const content:string[]=[];
    const numbers = new Map<number,number>();
    let old=0, current=0;
    const values:Record<number,number>={};
    const active=(i:number)=>auto[prefix+'opt'+i]??answers[prefix+'opt'+i];
    for(const [index,level,raw] of lines as [number,number,string][]){
      if(level===0) old++;
      const question=(q:Question)=>ask({...q,article:id,position:index});
      let text=resolveReferences(raw,short,index,sequence);
      if(short){
        if(index===276 || (index===191 && active(179)!=='B') || (index===192 && active(184)!=='B')
          || (index>=231 && index<=234 && active(229)!=='B')) continue;
        if(index===23){
          const cut=auto.cut??question({key:'cut',label:'La maggiore destinazione allo straordinario comporta una riduzione del Fondo?',options:['Sì','No']});
          text=cut==='Sì'?text.replace(/non comporta.* \/ /,'').replace(']',''):text.split(' / ')[0]+'.';
        }
        if(index===191) text=text.replace('(ultime due / ultime tre)',question({key:'evaluations',label:'Valutazioni disponibili',options:['ultime due','ultime tre']}));

        text=text.replace(/^\(cancellare nel caso di opzione A\) /,'');
      }else{
        if((index===76 && !dir) || (dir && ((index>=77 && index<=79)||(index>=702 && index<=704)))
          || (index>=76 && index<=79 && active(74)!=='B'))continue;
      }
      if(/^\(eventuale\)/i.test(text)){
        if(question({key:prefix+'extra'+index,label:text,options:['Sì','No']})!=='Sì')continue;
        text=text.replace(/^\(eventuale\) /i,'');
      }
      const alt=group.find(g=>index>=g[0] && index<g[g.length-1]);
      if(alt){
        const choices=alt.slice(0,-1);
        if(index===alt[0] && !auto[prefix+'opt'+index])question({
          key:prefix+'opt'+index,label:title,
          options:choices.map((_,j)=>'ABC'[j]),
          choices:choices.map((i,j)=>lines.filter(([n])=>+n>=i && +n<alt[j+1]).map(l=>l[2]).join('\n'))
        });
        const choice=active(alt[0]);
        if(choice!=='ABC'[choices.filter(i=>i<=index).length-1])continue;
        text=label(text);
      }
      if(level===0)numbers.set(old,++current);
      // A budget is not an individual rate. Only ask for the part that cannot be read from the allocation.
      if(!short && index===524){
        const budget=Math.round((amounts.responsibilities??0)*100);
        const fixed=budget ? question({key:'responsibilitiesFixed',type:'number',
          label:'Specifiche responsabilità · totale delle indennità fisse da detrarre (€)',
          hint:'Riparto 2027: € '+money(budget/100)+'. Indicare solo il costo complessivo delle quote fisse, anche zero. Il residuo è calcolato automaticamente.'}) : '0';
        const cents=Math.round(Number(fixed.replace(',','.'))*100);
        if(!Number.isSafeInteger(cents)||cents<0||cents>budget){
          errors.push('Specifiche responsabilità · Gli importi fissi devono rientrare nello stanziamento.');
          auto.L524_0='[da compilare]';
        }else auto.L524_0=money((budget-cents)/100);
      }
      if(short && index===230){
        const other=question({key:'B230_2',type:'number',label:'Welfare · ulteriori finanziamenti esterni al Fondo (€)',
          hint:'Indicare zero in assenza di altri finanziamenti. La quota del Fondo è acquisita dal riparto.'});
        const cents=Math.round(Number(other.replace(',','.'))*100);
        const base=Math.round((amounts.welfare??0)*100);
        auto.B230_1=money(base/100);
        if(!Number.isSafeInteger(cents)||cents<0){
          errors.push('Welfare · Verificare gli ulteriori finanziamenti.');
          auto.B230_2=auto.B230_0='[da compilare]';
        }else {
          auto.B230_2=money(cents/100);
          auto.B230_0=money((base+cents)/100);
        }
      }
      let field=0;
      text=text.replace(/2026[-/]2028/g,period)
        .replace(gap,(_,offset:number)=>{
          const key=prefix+index+'_'+field++;
          if(auto[key]!=null)return auto[key];
          const before=text.slice(0,offset), after=text.slice(offset+_.length);
          const pct=/^\s*%/.test(after);
          const numeric=pct || /(?:euro|n\.|€)\s*$/i.test(before) || /^\s*(?:punti|minuti|ore|giorni|mesi|settimane|turni)\b/i.test(after);
          const context=(before.slice(-80)+' ___ '+after.slice(0,68)).trim();
          const prompt=context==='___' ? (index>=832?'Obiettivo complementare '+(index-831):'Esigenza organizzativa per i turni notturni '+(index-465)) : context;
          const value=question({key,inline:text,label:prompt,type:numeric?'number':'text',hint:title});
          const n=Number(value.replace(',','.'));
          if(numeric && value && (!Number.isFinite(n)||n<0||(pct && n>100))) errors.push(title+' · Verificare il valore numerico.');
          const bounds:Record<string,[number,number]>={
            L418_0:[2,15],B83_0:[2,15],B84_0:[2,15],B85_0:[2,15],
            L480_0:[10.33,13],B103_0:[10.33,13],B72_0:[15,25],L372_0:[15,25],
            B60_0:[0,35],B73_0:[0,30],L376_0:[0,30],B250_0:[0,99.99],L809_0:[0,99.99]
          };
          const range=bounds[key];
          if(range && (n<range[0]||n>range[1]))errors.push(title+' · Indicare un valore compreso tra '+range.join(' e ')+'.');
          if(/^\s*(?:punti|minuti|giorni|mesi|settimane|turni)\b/.test(after) && !Number.isInteger(n))
            errors.push(title+' · Indicare un numero intero.');
          values[index]=n;
          return numeric?value.replace(/^(\d+)\./,'$1,'):value;
        });
      positions.push(index);
      content.push(text.replace(/(?:euro|€)\s+(?=Da verificare\b)/gi,''));
    }
    if(id===27){
      const start=short?(active(184)==='A'?185:188):684;
      if(values[start]+values[start+1]+(values[start+2]||0)!==100 || values[start]<50 || values[start+1]>40)
        errors.push('Differenziali stipendiali · Ripartire 100 punti, almeno 50 per la valutazione e al massimo 40 per l’esperienza.');
    }
    return {title,source:id,positions,lines:content.map(s=>s
      .replace(/(comma )(\d+)(?!\d)(?= del presente articolo)/gi,(all,word,n)=>numbers.has(+n)?word+numbers.get(+n):all))};
  });
}
