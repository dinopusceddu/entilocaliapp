import type { Contract } from './model';
import breve from './breve.json';
import lunga from './lunga.json';

const w='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const nodes=(element:Element,tag:string)=>Array.from(element.getElementsByTagNameNS(w,tag));
const read=(p:Element)=>nodes(p,'t').map(t=>t.textContent).join('');
const setAttribute=(element:Element,key:string,value:string)=>element.setAttributeNS(w,'w:'+key,value);

function formatFinancialTable(table:Element,rows:Element[],values:string[][],short:boolean,create:(tag:string)=>Element){
  const grid=nodes(table,'tblGrid')[0];
  const columns=nodes(grid,'gridCol');
  // Both source editions have a 9,638-twip text area. Reserve space for the values and the cell padding.
  const widths=columns.length===3?[1080,6918,1630]:short?[1080,5278,1900,1370]:[1080,5178,1630,1740];
  columns.forEach((column,index)=>setAttribute(column,'w',String(widths[index])));

  const props=nodes(table,'tblPr')[0];
  const width=nodes(props,'tblW')[0];
  setAttribute(width,'w','9628');
  setAttribute(width,'type','dxa');
  const layout=nodes(props,'tblLayout')[0]??props.insertBefore(create('tblLayout'),nodes(props,'tblLook')[0]);
  setAttribute(layout,'type','fixed');

  rows.forEach((row,index)=>{
    const rowProps=nodes(row,'trPr')[0]??row.insertBefore(create('trPr'),row.firstChild);
    for(const header of nodes(rowProps,'tblHeader'))header.remove();
    if(!nodes(rowProps,'cantSplit').length)rowProps.prepend(create('cantSplit'));
    if(index===0)rowProps.appendChild(create('tblHeader'));

    nodes(row,'tcPr').forEach((cellProps,column)=>{
      const cellWidth=nodes(cellProps,'tcW')[0];
      setAttribute(cellWidth,'w',String(widths[column]));
      setAttribute(cellWidth,'type','dxa');
      const noWrap=nodes(cellProps,'noWrap')[0];
      if(index>0&&column>=2&&/\d/.test(values[index][column])){
        setAttribute(noWrap??cellProps.insertBefore(create('noWrap'),cellWidth.nextSibling),'val','1');
      }else noWrap?.remove();
    });
  });
}

// Keep formatting on both sides of a substitution, including fields split across runs.
function write(p:Element,value:string){
  const before=read(p);
  if(before.trim()===value.trim()&&!nodes(p,'instrText').length)return;
  const texts=nodes(p,'t');
  if(!texts.length){
    const r=p.ownerDocument.createElementNS(w,'w:r');
    const t=p.ownerDocument.createElementNS(w,'w:t');
    r.appendChild(t);
    p.appendChild(r);
    texts.push(t);
  }
  for(const node of [...nodes(p,'instrText'),...nodes(p,'fldChar')])node.remove();
  let start=0,end=0;
  while(start<before.length&&before[start]===value[start])start++;
  while(end<Math.min(before.length,value.length)-start && before[before.length-end-1]===value[value.length-end-1])end++;
  let offset=0,inserted=false;
  for(const t of texts){
    const raw=t.textContent||'';
    const prefix=raw.slice(0,Math.max(0,start-offset));
    const suffix=raw.slice(Math.max(0,before.length-end-offset));
    const change:boolean=!inserted && offset+raw.length>=start;
    t.textContent=prefix+(change?value.slice(start,value.length-end):'')+suffix;
    t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');
    inserted ||= change;
    offset+=raw.length;
  }
}

export function renderOriginal(xml:string,doc:Contract){
  const data=doc.original!;
  const dom=new DOMParser().parseFromString(xml,'application/xml');
  const body=dom.getElementsByTagNameNS(w,'body')[0];
  const short=doc.edition==='breve';
  const base=short?281:910;
  const items=new Map<number,Element>();
  for(const p of Array.from(body.children)){
    if(!p.hasAttribute('sourceIndex'))continue;
    items.set(Number(p.getAttribute('sourceIndex')),p);
    p.removeAttribute('sourceIndex');
  }
  const get=(n:number)=>items.get(n)!;
  const create=(tag:string)=>dom.createElementNS(w,'w:'+tag);
  const paragraph=(s:string,style='Normale')=>{
    const p=create('p'),pr=create('pPr'),name=create('pStyle');
    name.setAttributeNS(w,'w:val',style);
    pr.appendChild(name);
    p.appendChild(pr);
    write(p,s);
    return p;
  };
  const tables=nodes(body,'tbl');
  data.tables.forEach((rows,k)=>{
    const table=tables[k];
    const tr=nodes(table,'tr');
    while(tr.length>rows.length)tr.pop()!.remove();
    while(tr.length<rows.length){
      const extra=tr[1].cloneNode(true) as Element;
      table.insertBefore(extra,tr[tr.length-1]);
      tr.splice(tr.length-1,0,extra);
    }
    if(k<2)formatFinancialTable(table,tr,rows,short,create);
    rows.forEach((row,i)=>nodes(tr[i],'tc').forEach((cell,j)=>{
      const paragraphs=nodes(cell,'p');
      const value=k<2&&i>0&&j>=2?row[j].replace(/^€ (?=\d)/,'€\u00a0').replace(/ (?=%$)/,'\u00a0'):row[j];
      if(read(cell).trim()===value.trim())return;
      if(k>=2){
        const p=paragraph(value);
        const oldStyle=nodes(paragraphs[0],'pPr')[0];
        if(oldStyle)p.firstChild!.replaceWith(oldStyle.cloneNode(true));
        cell.appendChild(p);
        paragraphs.forEach(old=>old.remove());
        return;
      }
      write(paragraphs[0],value);
      paragraphs.slice(1).forEach(p=>p.remove());
    }));
  });
  const title=get(0);
  const heading=read(title).replace(/2026\s*[–/-]\s*2028/,doc.period).replace(/^Bozza di /,
    doc.stage==='Definitivo'?'':doc.stage+' di ');
  write(title,doc.annual?doc.stage+' · '+doc.title+' · CCDI '+doc.period:heading[0].toUpperCase()+heading.slice(1));
  const anchor=dom.createComment('indice');
  get(short?1:4).before(anchor);
  if(short)anchor.before(paragraph('Indice','Titolo2'));
  const entry=(p:Element,s:string,i:number)=>{
    const mark=create('bookmarkStart'),stop=create('bookmarkEnd');
    mark.setAttributeNS(w,'w:id',String(i));
    mark.setAttributeNS(w,'w:name','Articolo'+i);
    stop.setAttributeNS(w,'w:id',String(i));
    p.insertBefore(mark,nodes(p,'r')[0]??null);
    p.appendChild(stop);
    const line=paragraph(s),link=create('hyperlink');
    link.setAttributeNS(w,'w:anchor','Articolo'+i);
    link.appendChild(nodes(line,'r')[0]);
    line.appendChild(link);
    anchor.before(line);
  };
  const start=short?11:16;
  const end=short?276:899;
  const keep=new Set<number>();
  const catalog=short?[...breve,lunga[22]]:lunga;
  if(doc.annual){
    tables[0].before(paragraph('Riparto delle risorse disponibili per il 2027','Titolo2'));
    tables[1].before(paragraph('Risorse esterne al Fondo','Titolo2'));
    for(const text of doc.opening)get(start).before(paragraph(text));
    for(let i=short?1:4;i<start;i++)get(i).remove();
  }else{
    if(!short)write(get(4),read(get(4)).replace(/^Bozza di /,doc.stage==='Definitivo'?'':doc.stage+' di '));
    const first=short?1:5;
    const intro=get(first);
    if(doc.stage!=='Definitivo')intro.remove();
    else{
      const text=data.silent?read(intro).replace(/^.*?\(oppure (.*?)\)/,'$1'):read(intro).replace(/ \(oppure .*?\)/,'');
      write(intro,text.replace('…',()=>data.authorization).replace('…',()=>data.authorized));
    }
    const [president,members,rsu,unions]=data.names;
    const fill=(i:number,pattern:RegExp,value:string)=>{
      const p=get(first+i);
      write(p,read(p).replace(pattern,()=>value));
    };
    fill(1,/… alle ore …/,data.day+' alle ore '+data.hour);
    fill(2,/_+/,president.join(', '));
    if(members.length)fill(3,/\(nomi dei componenti\)/,members.join(', '));
    else get(first+3).remove();
    fill(9,/\(nomi dei componenti\)/,rsu.join(', '));
    for(const name of unions)get(first+5).before(paragraph(name));
    for(let i=5;i<=8;i++)get(first+i).remove();
  }
  doc.articles.forEach((article,i)=>{
    const source=catalog.find(a=>a.id===article.source);
    const header=source?get(source.start):paragraph('','Titolo3');
    const text=source?read(header).replace(/Art\.\s*\d+/i,'Art. '+(i+1)):'Art. '+(i+1)+' – '+article.title;
    write(header,text);
    if(source){
      keep.add(source.start);
      article.positions?.forEach((position,j)=>{
        keep.add(position);
        write(get(position),article.lines[j]);
      });
    }else{
      get(start).before(header,...article.lines.map(line=>paragraph(line)));
    }
    entry(header,text,i+1);
  });
  for(const [i,p] of items){
    if(((i>=start&&i<end)||(short&&i>=580&&i<=588))&&!keep.has(i))p.remove();
  }
  write(get(end),data.place+', lì '+data.day);
  const signers=[/^(Presidente|Altri componenti)/,/^RSU/,/^Organizzazioni/];
  signers.forEach((pattern,i)=>{
    const target=get((short?[277,278,279]:[903,906,908])[i]);
    const lines=doc.signatures.filter(s=>pattern.test(s)).map(s=>s.split(' · ').slice(1).join(' · '));
    write(target,read(target).replace(/…|\(firme\)/,()=>lines.join(', ')));
  });
  data.paragraphs.forEach((text,i)=>write(get(base+i),text));
  const annex=get(base);
  // Keep the page break attached to the heading if the preceding content lands at the page boundary.
  get(base-1).remove();
  nodes(annex,'pPr')[0].appendChild(create('pageBreakBefore'));
  entry(annex,'Allegato A · Fondo 2027',doc.articles.length+1);
  anchor.remove();
  return new XMLSerializer().serializeToString(dom);
}
