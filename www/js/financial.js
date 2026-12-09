/* ============ Financial ============ */
const Financial = {
  async summary(seasonId){
    const costs = await getByIndex('costs', 'seasonId', seasonId);
    const harvests = await getByIndex('harvests', 'seasonId', seasonId);
    const legacyRows = await getByIndex('revenues', 'seasonId', seasonId);
    const legacyRevenues = legacyRows.filter(r=>{
      const amount=num(r.amount??r.revenue??r.total??r.income??r.value);
      if(!(amount>0)) return false;
      // Hindari menghitung ulang pendapatan lama yang sama dengan transaksi panen.
      return !harvests.some(h=>String(h.date||'')===String(r.date||'') && Math.abs(num(h.revenue||num(h.weightKg)*num(h.pricePerKg))-amount)<0.01);
    });
    const totalCost = costs.reduce((a,c)=>a+num(c.amount),0);
    const harvestRevenue = harvests.reduce((a,h)=>a+num(h.revenue||h.weightKg*h.pricePerKg),0);
    const legacyRevenue = legacyRevenues.reduce((a,r)=>a+num(r.amount??r.revenue??r.total??r.income??r.value),0);
    const totalRevenue = harvestRevenue + legacyRevenue;
    const totalKg = harvests.reduce((a,h)=>a+num(h.weightKg),0);
    const profit = totalRevenue - totalCost;
    const hpp = totalKg>0 ? totalCost/totalKg : null;
    const bepPrice = totalKg>0 ? totalCost/totalKg : null;
    const roi = totalCost>0 ? (profit/totalCost*100) : 0;
    const margin = totalRevenue>0 ? (profit/totalRevenue*100) : 0;
    const byCategory = {};
    costs.forEach(c=>{ byCategory[c.category||'Lainnya'] = (byCategory[c.category||'Lainnya']||0) + num(c.amount); });
    const season = await getOne('seasons', seasonId).catch(()=>null);
    const effectiveArea = num(season?.effectiveArea ?? season?.area);
    const population = num(season?.population);
    const initialPopulation = Number(season?.initialPopulation)>0 ? Number(season.initialPopulation) : population;
    const averageHarvestPrice = totalKg>0 ? harvestRevenue/totalKg : 0;
    const breakEvenKg = averageHarvestPrice>0 ? totalCost/averageHarvestPrice : null;
    const costPerPlant = population>0 ? totalCost/population : null;
    const costPerInitialPlant = initialPopulation>0 ? totalCost/initialPopulation : null;
    const revenuePerPlant = initialPopulation>0 ? totalRevenue/initialPopulation : null;
    const profitPerPlant = initialPopulation>0 ? profit/initialPopulation : null;
    const costPerM2 = effectiveArea>0 ? totalCost/effectiveArea : null;
    const revenuePerM2 = effectiveArea>0 ? totalRevenue/effectiveArea : null;
    const profitPerM2 = effectiveArea>0 ? profit/effectiveArea : null;
    const monthly = {};
    const addMonth = (date, key, amount) => {
      const month=String(date||'').slice(0,7);
      if(!/^\d{4}-\d{2}$/.test(month)) return;
      if(!monthly[month]) monthly[month]={month,cost:0,revenue:0,net:0};
      monthly[month][key]+=num(amount);
    };
    costs.forEach(c=>addMonth(c.date,'cost',c.amount));
    harvests.forEach(h=>addMonth(h.date,'revenue',h.revenue||num(h.weightKg)*num(h.pricePerKg)));
    legacyRevenues.forEach(r=>addMonth(r.date,'revenue',r.amount??r.revenue??r.total??r.income??r.value));
    const monthlyCashflow=Object.values(monthly).sort((a,b)=>a.month.localeCompare(b.month)).map(m=>({...m,net:m.revenue-m.cost}));
    return { totalCost, totalRevenue, harvestRevenue, legacyRevenue, legacyRevenues, totalKg, profit, hpp, bepPrice, roi, margin, byCategory, costs, harvests,
      effectiveArea, population, initialPopulation, averageHarvestPrice, breakEvenKg, costPerPlant, costPerInitialPlant, revenuePerPlant, profitPerPlant, costPerM2, revenuePerM2, profitPerM2, monthlyCashflow };
  },

  async render(container, season){
    const s = season;
    if(!s){ container.innerHTML = '<h2 class="page-title">Keuangan</h2><div class="notice">Pilih musim dulu.</div>'; return; }
    const sum = await this.summary(s.id);
    // Pengeluaran dari musim yang dihapus tetap tersimpan, tetapi tidak
    // dimasukkan ke perhitungan musim aktif agar tidak salah alokasi.
    const detachedCosts = (await getAll('costs')).filter(c=>!c.seasonId && c.seasonDeletedAt);
    // Akumulasi penggunaan pupuk dari realisasi aktual pada musim aktif.
    const activities = await getByIndex('activities','seasonId',s.id);
    const fertilizerUsageMap = new Map();
    activities.filter(a=>a.type==='Pemupukan' && a.realization && Array.isArray(a.realization.inventoryUsages)).forEach(a=>{
      a.realization.inventoryUsages.forEach(u=>{
        const qty=num(u.qty); if(!(qty>0)) return;
        const key=String(u.inventoryId||u.productId||u.name||''); if(!key) return;
        const row=fertilizerUsageMap.get(key)||{name:u.name||u.productName||'Pupuk',qty:0,unit:u.unit||''};
        if(row.unit && u.unit && row.unit!==u.unit) return;
        row.qty+=qty; if(!row.unit) row.unit=u.unit||''; fertilizerUsageMap.set(key,row);
      });
    });
    const fertilizerUsage=[...fertilizerUsageMap.values()].sort((a,b)=>a.name.localeCompare(b.name,'id'));
    const displayCostNote=note=>{
      const text=String(note||'');
      // Format nominal biaya inventory di dalam catatan, meskipun ada teks tambahan.
      return text.replace(/(Biaya bahan dari inventory)\s*(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)/ig,(match,label,raw)=>{
        const amount=Number(raw);
        return Number.isFinite(amount)?label+' '+rupiah(Math.round(amount)):match;
      });
    };
    const categoryTone=category=>{
      const key=String(category||'').toLocaleLowerCase('id-ID');
      if(key.includes('bibit'))return 'seed';
      if(key.includes('pupuk'))return 'fertilizer';
      if(key.includes('pestisida'))return 'pesticide';
      if(key.includes('zpt'))return 'zpt';
      return 'other';
    };
    container.innerHTML = `
      <h2 class="page-title">Keuangan Usaha Tani</h2>
      <p class="subtitle">Biaya, pendapatan, HPP, dan analisis laba.</p>
      <div class="fin-summary-grid">
        <div class="fin-summary-card fin-cost"><span>Total biaya</span><strong class="fin-money">${rupiah(sum.totalCost)}</strong><svg class="fin-summary-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h3M7 3h10"/></svg></div>
        <div class="fin-summary-card fin-revenue"><span>Total pendapatan</span><strong class="fin-money">${rupiah(sum.totalRevenue)}</strong><svg class="fin-summary-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17l6-6 4 4 6-8"/><path d="M14 7h6v6"/></svg></div>
        <div class="fin-summary-card fin-profit ${sum.profit<0?'is-loss':'is-profit'}">
          <span>${sum.profit>=0?'Laba':'Rugi'}</span><strong class="fin-money">${rupiah(sum.profit)}</strong>
          <small class="fin-ratio-badge">ROI ${sum.roi.toFixed(1)}% <i>·</i> Margin ${sum.margin.toFixed(1)}% <i>·</i> HPP ${sum.hpp===null?'Belum tersedia':rupiah(sum.hpp)+'/kg'}</small>
          <svg class="fin-summary-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M5 13l7 7 7-7"/></svg>
        </div>
      </div>
      <div class="card">
        <h3>Analisis Keuangan Lanjutan</h3>
        <div class="grid">
          <div class="metric"><span>Harga jual rata-rata panen</span><strong>${sum.totalKg>0?rupiah(sum.averageHarvestPrice)+'/kg':'—'}</strong></div>
          <div class="metric"><span>BEP volume</span><strong>${sum.breakEvenKg===null?'—':fmtNum(sum.breakEvenKg,2)+' kg'}</strong></div>
          <div class="metric"><span>Biaya per tanaman aktif</span><strong>${sum.costPerPlant===null?'—':rupiah(sum.costPerPlant)}</strong></div>
          <div class="metric"><span>Biaya per tanaman awal</span><strong>${sum.costPerInitialPlant===null?'—':rupiah(sum.costPerInitialPlant)}</strong></div>
          <div class="metric"><span>Laba per m²</span><strong>${sum.profitPerM2===null?'—':rupiah(sum.profitPerM2)}</strong></div>
        </div>
        <p class="tiny muted">HPP per kg baru tersedia setelah ada hasil panen. BEP volume dihitung dari total biaya dibagi harga jual rata-rata transaksi panen. Biaya per tanaman aktif memakai populasi aktif saat ini, sedangkan biaya per tanaman awal memakai populasi awal musim agar dampak kematian tanaman dapat dibandingkan tanpa mengubah riwayat biaya. Biaya per m² menggunakan luas efektif.</p>
        <h4>Arus kas bulanan</h4>
        ${sum.monthlyCashflow.length?sum.monthlyCashflow.map(m=>`<div class="fin-cashflow-row"><strong class="fin-cashflow-month">${esc(m.month)}</strong><div class="fin-cashflow-details"><span class="fin-cash-cost"><b aria-hidden="true">↓</b> Biaya <strong>${rupiah(m.cost)}</strong></span><span class="fin-cash-revenue"><b aria-hidden="true">↑</b> Pendapatan <strong>${rupiah(m.revenue)}</strong></span></div><strong class="fin-cash-net" style="color:${m.net>=0?'var(--green)':'#b45309'}">${rupiah(m.net)}</strong></div>`).join(''):'<div class="empty">Belum ada transaksi bertanggal.</div>'}
      </div>
      <div class="card">
        <h3>Total Penggunaan Pupuk</h3>
        <p class="tiny muted">Akumulasi pemakaian aktual dari realisasi kegiatan pemupukan pada musim ini.</p>
        ${fertilizerUsage.length?fertilizerUsage.map(item=>`<div class="list-row"><strong>${esc(item.name)}</strong><strong>${fmtNum(item.qty,3)} ${esc(item.unit||'—')}</strong></div>`).join(''):'<div class="empty">Belum ada realisasi pemupukan yang menggunakan stok Inventory.</div>'}
      </div>
      <div class="card">
        <div class="section-head"><h3>Biaya</h3><button class="btn small" id="fin-add-cost">+ Biaya</button></div>
        ${sum.costs.length ? sum.costs.map(c=>`
          <div class="list-row">
            <div class="fin-cost-main"><strong>${esc(c.name)}</strong><small>${esc(c.category||'Lainnya')} · ${fmtDate(c.date)}${c.note?` · ${esc(displayCostNote(c.note))}`:''}</small></div>
            <div class="fin-cost-actions"><strong class="fin-amount">${rupiah(c.amount)}</strong>${(c.source==='activity-realization'||c.activityId)?'<span class="fin-source-badge">Otomatis</span>':`<button class="fin-delete-cost" type="button" aria-label="Hapus biaya" data-del-cost="${c.id}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/></svg></button>`}</div>
          </div>`).join('') : '<div class="empty">Belum ada biaya.</div>'}
      </div>
      ${detachedCosts.length ? `<div class="card">
        <h3>Pengeluaran dari Musim yang Dihapus</h3>
        <p class="tiny muted">Transaksi ini tetap dipertahankan sebagai riwayat keuangan, tetapi tidak dimasukkan ke total biaya musim yang sedang dipilih.</p>
        ${detachedCosts.slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))).map(c=>`<div class="list-row"><div class="fin-cost-main"><strong>${esc(c.name||'Pengeluaran')}</strong><small>${esc(c.category||'Lainnya')} · ${fmtDate(c.date)} · Referensi musim sebelumnya</small></div><strong class="fin-amount">${rupiah(c.amount)}</strong></div>`).join('')}
      </div>` : ''}
      <div class="card">
        <h3>Distribusi Biaya</h3>
        ${Object.keys(sum.byCategory).length ? Object.entries(sum.byCategory).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`
          <div class="fin-distribution-row"><div class="fin-distribution-head"><span>${esc(k)}</span><strong>${rupiah(v)}</strong></div>
          <div class="fin-distribution-track"><div class="fin-distribution-fill tone-${categoryTone(k)}" style="width:${sum.totalCost?Math.min(100,v/sum.totalCost*100):0}%"></div></div></div>`).join('') : '<div class="empty">Belum ada data.</div>'}
      </div>
      <div class="card">
        <div class="section-head"><h3>Pendapatan Panen</h3></div>
        <p class="tiny muted">Transaksi panen dicatat melalui menu Panen. Data di sini hanya ringkasan agar pendapatan tidak tercatat dua kali.</p>
        ${sum.harvests.length ? sum.harvests.map(h=>`
          <div class="list-row">
            <div><strong>${fmtDate(h.date)} · ${fmtNum(h.weightKg,1)} kg</strong><small>@ ${rupiah(h.pricePerKg)}/kg · Grade A ${h.gradeA||0} B ${h.gradeB||0} C ${h.gradeC||0}</small></div>
            <div style="display:flex;align-items:center;gap:6px"><strong>${rupiah(h.revenue||h.weightKg*h.pricePerKg)}</strong></div>
          </div>`).join('') : ''}
        ${sum.legacyRevenues.length ? `<h4>Pendapatan lama (kompatibilitas)</h4>${sum.legacyRevenues.map(r=>`<div class="list-row"><div><strong>${esc(r.name||r.description||'Pendapatan lama')}</strong><small>${fmtDate(r.date)} · Data warisan</small></div><strong>${rupiah(r.amount??r.revenue??r.total??r.income??r.value)}</strong></div>`).join('')}` : ''}
        ${sum.harvests.length||sum.legacyRevenues.length?'':'<div class="fin-empty-state"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 18h32l-3 23H11L8 18Z"/><path d="M17 18a7 7 0 0 1 14 0M17 29h14M24 25v9"/></svg><strong>Belum ada panen</strong><span>Data pendapatan akan muncul di sini setelah Anda mencatat panen pertama.</span></div>'}
      </div>`;
    $('#fin-add-cost').onclick = () => modal('Tambah Biaya', `
      <div class="field"><label>Nama</label><input id="fc-name"></div>
      <div class="field"><label>Kategori</label><select id="fc-cat">
        <option>Bibit</option><option>Pupuk</option><option>Pestisida</option><option>ZPT</option>
        <option>Tenaga kerja</option><option>Irigasi</option><option>Transportasi</option>
        <option>Pengemasan</option><option>Modal lain</option></select></div>
      <div class="field"><label>Jumlah (Rp)</label><input id="fc-amt" type="number" min="0"></div>
      <div class="field"><label>Tanggal</label><input id="fc-date" type="date" value="${todayISO()}"></div>
      <button class="btn" id="fc-save">Simpan</button>`, (b,close)=>{
        bindOnce(b.querySelector('#fc-save'), async ()=>{
          await put('costs', { id:uid('cost'), seasonId:s.id, name:b.querySelector('#fc-name').value||'Biaya',
            category:b.querySelector('#fc-cat').value, amount:num(b.querySelector('#fc-amt').value),
            date:b.querySelector('#fc-date').value, note:'' });
          close(); toast('Tersimpan'); Financial.render(container, s);
        });
      });
    container.querySelectorAll('[data-del-cost]').forEach(b=>b.onclick=()=>confirmDialog('Hapus biaya manual?', async ()=>{
      try { await deleteManualCost(b.dataset.delCost); toast('Biaya dihapus'); await Financial.render(container, s); }
      catch(error){ console.error(error); toast(error.message||'Biaya gagal dihapus'); }
    }));
  }
};