/* ============ PDF Export — Laporan Tabel Profesional ============
 * Tata letak PDF saja. Sumber data dan seluruh perhitungan tetap berasal
 * dari Reports.gather() dan Financial.summary(); tidak menulis ke database.
 */
const PDFExport = {
  _ascii(value) {
    return String(value ?? '')
      .replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014]/g, '-').replace(/\u2022/g, '-')
      .replace(/\u00A0/g, ' ')
      .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\x20-\x7E]/g, '?');
  },
  _escape(value) {
    return this._ascii(value).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  },
  _date(value) {
    try { return value ? fmtDate(value) : '-'; } catch (_) { return value || '-'; }
  },
  _money(value) {
    try { return rupiah(Number(value) || 0); } catch (_) { return 'Rp ' + (Number(value) || 0); }
  },
  _num(value, digits=2) {
    return value === null || value === undefined || value === '' || !Number.isFinite(Number(value))
      ? '-' : Number(value).toLocaleString('id-ID', {minimumFractionDigits:digits, maximumFractionDigits:digits});
  },
  _wrap(value, maxChars) {
    const raw=this._ascii(value).replace(/\s+/g,' ').trim();
    if(!raw) return ['-'];
    const words=raw.split(' '), lines=[];
    let line='';
    for(const word of words) {
      let remaining=word;
      while(remaining.length>maxChars) {
        if(line){ lines.push(line); line=''; }
        lines.push(remaining.slice(0,maxChars));
        remaining=remaining.slice(maxChars);
      }
      const next=line ? line+' '+remaining : remaining;
      if(next.length>maxChars && line){ lines.push(line); line=remaining; }
      else line=next;
    }
    if(line) lines.push(line);
    return lines;
  },
  create(g) {
    const s=g.season||{}, f=g.financial||{};
    const pages=[];
    let ops=[], y=744, rowIndex=0;
    const PAGE_BOTTOM=72, LEFT=38, RIGHT=557, TABLE_W=RIGHT-LEFT;
    const color=(r,g,b)=>r+' '+g+' '+b;
    const rect=(x,yy,w,h,fill)=>ops.push(fill+' rg '+x+' '+(yy-h)+' '+w+' '+h+' re f');
    const stroke=(x1,y1,x2,y2,shade='0.82 0.88 0.82')=>ops.push(shade+' RG 0.45 w '+x1+' '+y1+' m '+x2+' '+y2+' l S');
    const text=(value,x,yy,size=8,bold=false,shade='0.16 0.22 0.17')=>{
      ops.push(shade+' rg BT '+(bold?'/F2':'/F1')+' '+size+' Tf '+x+' '+yy+' Td ('+this._escape(value)+') Tj ET');
    };
    const startPage=()=>{
      ops=[];
      ops.push('0.965 0.976 0.961 rg 0 0 595 842 re f');
      rect(24,810,547,770,'1 1 1');
      rect(24,810,547,34,'0.12 0.36 0.21');
      text('ARKEJA FARM',40,788,11,true,'1 1 1');
      text('LAPORAN BUDIDAYA',455,788,7,true,'1 1 1');
      stroke(40,64,555,64,'0.82 0.87 0.82');
      y=766; rowIndex=0;
    };
    const finishPage=()=>{ pages.push(ops.join('\n')); };
    const newPage=()=>{ finishPage(); startPage(); };
    const ensure=(height)=>{ if(y-height<PAGE_BOTTOM) newPage(); };
    const section=(title)=>{
      ensure(31);
      y-=8;
      rect(LEFT,y, TABLE_W,20,'0.90 0.95 0.90');
      text(title.toUpperCase(),LEFT+9,y-14,9,true,'0.12 0.36 0.21');
      y-=27;
    };
    const paragraph=(label,value)=>{
      ensure(17);
      text(label,LEFT+5,y,8,true,'0.22 0.32 0.24');
      text(this._ascii(value),LEFT+125,y,8,false);
      y-=16;
    };
    const drawTable=(headers,rows,widths,alignRight=[])=>{
      const widthsSum=widths.reduce((a,b)=>a+b,0);
      const scale=TABLE_W/widthsSum;
      const colWidths=widths.map(w=>w*scale);
      const drawHeader=()=>{
        const h=25;
        rect(LEFT,y,colWidths.reduce((a,b)=>a+b,0),h,'0.12 0.36 0.21');
        let x=LEFT;
        headers.forEach((head,i)=>{
          text(head,x+5,y-16,7.2,true,'1 1 1');
          x+=colWidths[i];
        });
        y-=h;
      };
      drawHeader();
      if(!rows.length) rows=[['Tidak ada data tercatat.',...headers.slice(1).map(()=>'-')]];
      rows.forEach((row)=>{
        const cells=row.map(v=>String(v??'-'));
        const wrapped=cells.map((v,i)=>{
          const available=colWidths[i]-10;
          const chars=Math.max(5,Math.floor(available/(headers.length>5?4.15:4.7)));
          return this._wrap(v,chars);
        });
        const lineCount=Math.max(1,...wrapped.map(a=>a.length));
        const rowH=Math.max(22,lineCount*10+10);
        if(y-rowH<PAGE_BOTTOM){
          newPage();
          drawHeader();
        }
        if(rowIndex%2===1) rect(LEFT,y, TABLE_W,rowH,'0.96 0.98 0.96');
        let x=LEFT;
        wrapped.forEach((lines,i)=>{
          const colW=colWidths[i];
          lines.forEach((line,j)=>{
            const baseline=y-13-j*10;
            const estimated=line.length*4.0;
            const tx=alignRight.includes(i)?x+colW-5-estimated:x+5;
            text(line,Math.max(x+3,tx),baseline,7.1,false,'0.16 0.20 0.17');
          });
          if(i>0) stroke(x,y,x,y-rowH,'0.88 0.91 0.88');
          x+=colW;
        });
        stroke(LEFT,y-rowH,LEFT+TABLE_W,y-rowH,'0.84 0.89 0.84');
        y-=rowH;
        rowIndex++;
      });
      y-=12;
    };

    startPage();
    text('LAPORAN MUSIM BUDIDAYA',LEFT,y,17,true,'0.12 0.36 0.21'); y-=24;
    text(s.name||s.commodityName||'Musim Budidaya',LEFT,y,12,true,'0.20 0.40 0.25'); y-=24;
    paragraph('Komoditas',s.commodityName||'-');
    paragraph('Varietas',s.varietyName||s.variety||'-');
    paragraph('Lahan',s.landName||'-');
    paragraph('Luas / efektif',this._num(s.area)+' m2 / '+this._num(s.effectiveArea??s.area)+' m2');
    paragraph('Populasi',s.population??'-');
    paragraph('Tanggal tanam / umur',this._date(s.plantingDate)+' / '+(typeof CropEngine!=='undefined'?CropEngine.ageLabel(s)+' '+CropEngine.hstOf(s):'-'));
    paragraph('Tanggal laporan',new Date().toLocaleString('id-ID'));

    section('Ringkasan keuangan');
    drawTable(['Indikator','Nilai'],[
      ['Total biaya',this._money(f.totalCost)],
      ['Total pendapatan',this._money(f.totalRevenue)],
      [Number(f.profit)>=0?'Laba':'Rugi',this._money(f.profit)],
      ['ROI / Margin',this._num(f.roi,1)+'% / '+this._num(f.margin,1)+'%'],
      ['HPP aktual per kg',f.hpp==null?'Belum tersedia (belum ada panen)':this._money(f.hpp)],
      ['Harga jual rata-rata panen',this._money(f.averageHarvestPrice)],
      ['BEP volume / Total panen',(f.breakEvenKg==null?'-':this._num(f.breakEvenKg)+' kg')+' / '+this._num(f.totalKg)+' kg'],
      ['Biaya / laba per tanaman',(f.costPerPlant==null?'-':this._money(f.costPerPlant))+' / '+(f.profitPerPlant==null?'-':this._money(f.profitPerPlant))],
      ['Biaya / laba per m2',(f.costPerM2==null?'-':this._money(f.costPerM2))+' / '+(f.profitPerM2==null?'-':this._money(f.profitPerM2))]
    ],[42,58],[1]);

    section('Biaya menurut kategori');
    const categories=Object.entries(f.byCategory||{}).sort((a,b)=>b[1]-a[1]);
    drawTable(['Kategori','Jumlah','Persentase'],categories.map(([k,v])=>[k,this._money(v),this._num(f.totalCost?v/f.totalCost*100:0,1)+'%']),[48,32,20],[1,2]);

    section('Rincian biaya');
    drawTable(['Tanggal','Uraian','Kategori','Jumlah'],(g.costs||[]).map(c=>[
      this._date(c.date),c.name||'Biaya',c.category||'Lainnya',this._money(c.amount)+(c.note?' - '+c.note:'')
    ]),[19,34,21,26],[3]);

    section('Transaksi panen dan pendapatan');
    drawTable(['Tanggal','Berat','Grade A/B/C/Afkir','Harga/kg','Pendapatan'],(g.harvests||[]).map(h=>[
      this._date(h.date),this._num(h.weightKg)+' kg',
      'A '+(h.gradeA??0)+' / B '+(h.gradeB??0)+' / C '+(h.gradeC??0)+' / '+(h.afkir??0),
      this._money(h.pricePerKg),this._money(h.revenue||Number(h.weightKg||0)*Number(h.pricePerKg||0))
    ]),[17,14,29,20,20],[1,3,4]);

    if(f.legacyRevenues?.length){
      section('Pendapatan lama');
      drawTable(['Tanggal','Uraian','Jumlah'],f.legacyRevenues.map(r=>[
        this._date(r.date),r.name||r.description||'Pendapatan lama',this._money(r.amount??r.revenue??r.total??r.income??r.value)
      ]),[22,48,30],[2]);
    }

    section('Arus kas per bulan');
    drawTable(['Bulan','Biaya','Pendapatan','Selisih'],(f.monthlyCashflow||[]).map(m=>[
      m.month,this._money(m.cost),this._money(m.revenue),this._money(m.net)
    ]),[25,25,25,25],[1,2,3]);

    section('Kegiatan budidaya ('+(g.activities||[]).length+')');
    drawTable(['Tanggal','Kegiatan','Status','Dosis'],(g.activities||[]).map(a=>[
      this._date(a.date),a.title||a.name||'Kegiatan',a.status||'-',a.dose||'-'
    ]),[19,37,20,24]);

    section('Riwayat nutrisi dan pemupukan ('+(g.nutritionHistory||[]).length+')');
    drawTable(['Tanggal','Jenis','Produk','Dosis','Volume','Catatan'],(g.nutritionHistory||[]).map(n=>[
      this._date(n.createdAt||n.date),n.type||'-',
      (n.products||[]).map(x=>x.name||x.product||'').filter(Boolean).join(' | ')||n.product||'-',
      (n.products||[]).map(x=>[x.grams??x.dose??'',x.unit||'g'].filter(Boolean).join(' ')).join(' | ')||[n.dose,n.unit].filter(Boolean).join(' ')||'-',
      n.liters!=null?n.liters+' L':'-',
      n.note||n.result?.note||'-'
    ]),[15,13,25,19,10,18]);

    section('Monitoring ('+(g.monitorings||[]).length+')');
    drawTable(['Tanggal','Umur','Tinggi','Diameter','Daun','Bunga','Buah','Kondisi'],(g.monitorings||[]).map(m=>[
      this._date(m.date),m.hst??'-',(m.height??'-')+' cm',m.stemDia??'-',m.leafCount??'-',m.flowerCount??'-',m.fruitCount??'-',m.leafCondition||'-'
    ]),[15,10,13,12,9,9,9,23],[1,2,3,4,5,6]);

    section('Hama dan penyakit ('+(g.incidences||[]).length+')');
    drawTable(['Tanggal','Nama','Jenis','Tingkat','Tindakan'],(g.incidences||[]).map(r=>[
      this._date(r.date),r.name||'OPT',r.type||'-',r.level||'-',r.action||'-'
    ]),[17,20,15,15,33]);

    section('Irigasi ('+(g.irrigations||[]).length+')');
    drawTable(['Tanggal','Volume','Metode','Keterangan'],(g.irrigations||[]).map(r=>[
      this._date(r.date),(r.volume??r.liters??'-')+' L',r.method||'-',r.note||'-'
    ]),[20,20,25,35]);

    ensure(32);
    text('Laporan dibuat otomatis dari data yang tercatat pada ARKEJA FARM.',LEFT,y-4,7,false,'0.40 0.45 0.40');
    finishPage();

    const enc=new TextEncoder(), objects=[];
    const pageIds=pages.map((_,i)=>5+i*2);
    objects[1]='<< /Type /Catalog /Pages 2 0 R >>';
    objects[2]='<< /Type /Pages /Kids ['+pageIds.map(id=>id+' 0 R').join(' ')+'] /Count '+pages.length+' >>';
    objects[3]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
    objects[4]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>';
    pages.forEach((stream,i)=>{
      const pageId=5+i*2, contentId=pageId+1;
      const footer='0.35 0.42 0.35 rg BT /F1 7 Tf 40 43 Td (ARKEJA FARM  |  Halaman '+(i+1)+' dari '+pages.length+') Tj ET';
      const fullStream=stream+'\n'+footer;
      objects[pageId]='<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+contentId+' 0 R >>';
      objects[contentId]='<< /Length '+enc.encode(fullStream).length+' >>\nstream\n'+fullStream+'\nendstream';
    });
    let pdf='%PDF-1.4\n%ARKEJA\n', offsets=[0];
    for(let i=1;i<objects.length;i++){
      offsets[i]=enc.encode(pdf).length;
      pdf+=i+' 0 obj\n'+objects[i]+'\nendobj\n';
    }
    const xref=enc.encode(pdf).length;
    pdf+='xref\n0 '+objects.length+'\n0000000000 65535 f \n';
    for(let i=1;i<objects.length;i++) pdf+=String(offsets[i]).padStart(10,'0')+' 00000 n \n';
    pdf+='trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
    return enc.encode(pdf);
  }
};
