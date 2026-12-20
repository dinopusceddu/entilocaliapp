"""Run with the folder containing the two FP CGIL DOCX originals as argument."""
from pathlib import Path
import json, sys, re
from docx import Document

out = Path("src/ccdi")
out.mkdir(exist_ok=True)
paths = list(Path(sys.argv[1]).rglob("bozza*docx"))
long_doc = Document(next(p for p in paths if "postccnl" in p.name))
for path in paths:
    doc = Document(path)
    short = len(doc.paragraphs) == 375
    assert short or len(doc.paragraphs) == 1004
    name = "breve" if short else "lunga"
    starts = [11,15,19,28,32,36,39,43,47,54,57,62,65,70,74,79,94,110,126,143,153,160,170,205,210,215,220,226,235,261,270,273,277] if short else [16,26,49,70,97,115,152,162,201,240,257,272,285,302,341,358,383,396,412,451,501,544,580,589,615,632,659,715,734,740,747,766,798,849,877,890,899]
    ids = [1,3,4,5,6,7,8,9,10,11,12,13,14,16,17,19,20,21,22,24,25,26,27,28,29,30,31,32,33,34,35,36] if short else list(range(1,37))
    articles = []
    paras = doc.paragraphs
    for a,b,key in zip(starts, starts[1:],ids):
        title = re.sub(r'^Art\.?\s*\d*\s*[-–.:]?\s*','',paras[a].text.strip())
        lines = []
        for i in range(a+1,b):
            para = paras[i]
            text = para.text.strip()
            if not text: continue
            num = para._p.xpath('./w:pPr/w:numPr/w:ilvl/@w:val')
            lines.append([i,int(num[0]) if num else -1,text])
        articles.append(dict(id=key,start=a,title=title,lines=lines))
    (out/(name+'.json')).write_text(json.dumps(articles,ensure_ascii=False,indent=1)+'\n',encoding='utf8')
    layout = dict(annex=[p.text for p in paras[-94:]],
                  tables=[[[cell.text for cell in row.cells] for row in table.rows] for table in doc.tables])
    (out/(name+'Layout.json')).write_text(json.dumps(layout, ensure_ascii=False, indent=2),encoding='utf8')
    from copy import deepcopy
    from docx.oxml.ns import qn
    for i, para in enumerate(paras):
        para._p.set('sourceIndex',str(i))
    if short:
        for i in range(580,589):
            extra=deepcopy(long_doc.paragraphs[i]._p)
            extra.set('sourceIndex',str(i))
            paras[143]._p.addprevious(extra)
    for node in doc._element.body.xpath('./w:sdt|.//w:bookmarkStart|.//w:bookmarkEnd'):
        node.getparent().remove(node)
    doc.core_properties.author=''
    doc.core_properties.last_modified_by=''
    doc.save(out/(name+'.docx'))
