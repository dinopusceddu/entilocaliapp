import breve from './breve.json';

// Stable IDs follow the long model. Paragraphs inserted into the short model
// retain their source numbering. Resolve once, before inserting user data.
const shortIds = [0,...breve.map(a=>a.id)];
const corrections:Record<number,number> = {
  38:27,44:26,53:34,62:32,417:34,452:34,617:34,726:29,884:34
};
export function resolveReferences(text:string,short:boolean,p:number,seq:ReadonlyMap<number,number>){
  const has=(id:number)=>seq.has(id);
  if(short){
    if(!has(29)) text=text.replace(/, comprese quelle disciplinate dall'art\. 25 del presente CCDI per i messi notificatori/,'');
    if(!has(3) && p===225) text=text.replace(/^.*?del presente CCDI\. /,'');
  }else{
    if(!has(27)&&p===38) text=text.replace(/, secondo i criteri previsti dall'art\. 26 del presente CCDI/,'');
    if(!has(26)&&p===44) text=text.replace(/ ai sensi dell’art\. 25 del presente CCDI/,'');
    if(!has(32)&&p===62) text=text.replace(/ disciplinato dall’art\. 31 del presente CCDI.*?erogazione\./,'.');
    if(!has(8)&&p===242) text=text.replace(/ individuate ai sensi dell'art\. 8 del presente CCDI/,'');
    if(!has(2)&&p===331) text=text.replace(/ e dall’art\. 2 del presente CCDI dedicato alla formazione/,'');
    if(!has(21)&&p===576) text=text.replace(/ e all'art\. 21 del presente CCDI/,'');
    if(p===627){
      if(!has(16)&&!has(18)) text=text.replace(/si applica quanto previsto.*?fermo restando/,'resta fermo');
      else if(!has(16)) text=text.replace(/dall'art\. 16 .*?, e dall'art\. 18/,"dall'art. 18");
      else if(!has(18)) text=text.replace(/, e dall'art\. 18 del presente CCDI per il raccordo delle risorse finanziarie/,'');
    }
    if(!has(29)&&p===726) text=text.replace(/, come normato nel successivo art\. 28 del presente CCDI/,'');
    if(!has(28)&&p===735) text=text.replace(/ ai sensi dell'art\. 28 e/,' e');
    if(!has(28)&&p===739) text=text.replace(/, l'art\. 28 del presente CCDI/,'');
    if(!has(4)&&p===860) text=text.replace(/ ai sensi dell'art\. 4 del presente CCDI/,'');
    if(!has(33)) text=text.replace(/, secondo i criteri [^,]*?art\. 33 e nell([’'])ambito/,', nell$1ambito');
  }
  text=text.replace(/ di cui all'art\. (?:18|19) del presente CCDI/g,raw=>has(short?21:19)?raw:'')
    .replace(/ di cui all’art\. 2 del presente CCDI/g,raw=>has(2)?raw:'');
  return text.replace(/art\. (\d+)( del presente CCDI|(?= e nell[’']ambito| e individuate annualmente|[.,]))/g,(raw,n,suffix)=>{
    let id:number;
    if(suffix) id=short?(p===237?34:shortIds[+n]):(p===627?+n:corrections[p]??+n);
    else if(short && +n===30 && (p===93||p===274)) id=34;
    else if(!short && +n===28 && p===735) id=28;
    else if(!short && +n===33 && /art\. 33 e nell/.test(text)) id=33;
    else if(!short && +n===33 && [586,646,666,735,743,749,769].includes(p)) id=17;
    else return raw;
    const target=seq.get(id);
    return target?'art. '+target+suffix:'';
  }).replace(/(dagli|negli|gli) artt\. (?:29 e 30|33 e 34)\b/g,(_,prep)=>{
    if(has(33))return prep+' artt. '+seq.get(33)+' e '+seq.get(34);
    return (prep==='dagli'?'dall’':prep==='negli'?'nell’':'l’')+'art. '+seq.get(34);
  });
}
