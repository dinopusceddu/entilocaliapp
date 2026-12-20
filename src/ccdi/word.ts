import { renderOriginal } from './renderOriginal';
import JSZip from 'jszip';
import breve from './breve.docx?url';
import lunga from './lunga.docx?url';
import type { Contract } from './model';

const escape=(s:string)=>s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
export async function word(doc:Contract,template?:Uint8Array){
  const zip=await JSZip.loadAsync(template??await fetch(doc.edition==='breve'?breve:lunga).then(r=>{
    if(!r.ok)throw Error('Modello Word non disponibile');
    return r.arrayBuffer();
  }));
  const xml=await zip.file('word/document.xml')!.async('string');
  if(doc.original){
    const header=zip.file('word/header1.xml');
    if(header){
      const [from,to]=doc.period.split('-');
      const prefix=doc.stage==='Definitivo'?'':doc.stage+' di ';
      const subject=doc.annual?'Accordo economico 2027 · CCDI':'CCDI';
      const text=(await header.async('string')).replace('Bozza di CCDI',prefix+subject)
        .replace('Locali 2026','Locali '+from).replace(' 2028',' '+to);
      zip.file('word/header1.xml',text);
    }
    zip.file('word/document.xml',renderOriginal(xml,doc));
    return zip.generateAsync({type:'uint8array',compression:'DEFLATE'});
  }
  const run=(s:string)=>'<w:r><w:t xml:space="preserve">'+escape(s).replace(/\n/g,'</w:t><w:br/><w:t xml:space="preserve">')+'</w:t></w:r>';
  const p=(s:string,style='Normale',bookmark=0)=>'<w:p><w:pPr><w:pStyle w:val="'+style+'"/><w:numPr><w:numId w:val="0"/></w:numPr></w:pPr>'+
    (bookmark?'<w:bookmarkStart w:id="'+bookmark+'" w:name="Cap'+bookmark+'"/>':'')+run(s)+(bookmark?'<w:bookmarkEnd w:id="'+bookmark+'"/>':'')+'</w:p>';
  const page='<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
  const parts=[p(doc.entity,'Titolo1'),p(doc.title,'Titolo'),p(doc.stage==='Bozza'?'BOZZA DI TRATTATIVA · DATI DA VERIFICARE':doc.stage.toUpperCase(),'Titolo1'),p(doc.opening[0]),p(doc.opening[1]),page,p('Indice','Titolo1')];
  const titles=doc.articles.map((a,i)=>'Art. '+(i+1)+' – '+a.title);
  [...titles,'Allegato A · Fondo 2027'].forEach((t,i)=>parts.push('<w:p><w:hyperlink w:anchor="Cap'+(i+1)+'">'+run(t)+'</w:hyperlink></w:p>'));
  parts.push(page,p('Delegazioni trattanti','Titolo1'),...doc.opening.slice(2).map(s=>p(s)));
  doc.articles.forEach((a,i)=>parts.push(p(titles[i],'Titolo3',i+1),...a.lines.map(s=>p(s))));
  parts.push(page,p('Allegato A · Fondo 2027','Titolo1',titles.length+1),p(doc.entity+' · CCDI '+doc.period+' · '+doc.stage+' · Importi in euro'));
  doc.annex.forEach(({title,rows},i)=>{
    const cols=Math.max(...rows.map(r=>r.length));
    parts.push(p('Art. '+(i+1)+' – '+title,'Titolo3'),
      '<w:tbl><w:tblPr><w:tblStyle w:val="Grigliatabella"/><w:tblW w:w="5000" w:type="pct"/></w:tblPr><w:tblGrid>'+
      ('<w:gridCol w:w="'+Math.floor(8800/cols)+'"/>').repeat(cols)+'</w:tblGrid>',
      ...rows.map(row=>'<w:tr><w:trPr><w:cantSplit/></w:trPr>'+row.map((cell,j)=>'<w:tc><w:tcPr>'+
        (j===0 && row.length<cols?'<w:gridSpan w:val="'+(cols-row.length+1)+'"/>':'')+
        (j===0?'<w:shd w:fill="EEF2F6"/>':'')+'</w:tcPr>'+p(cell)+'</w:tc>').join('')+'</w:tr>'),'</w:tbl>');
  });
  parts.push(p('Sottoscrizioni','Titolo1'),...doc.signatures.flatMap(s=>[p(s),p('Firma ___________________________________')]));
  zip.file('word/document.xml',xml.replace(/<w:body>[\s\S]*?(?=<w:sectPr[ >])/,'<w:body>'+parts.join('')));
  return zip.generateAsync({type:'uint8array',compression:'DEFLATE'});
}
