/* ============ Riwayat Musim Tanam — arsip permanen baca-saja ============ */
const SeasonHistory = {
  async render(container, params={}){
    const seasons=(await getAll('seasons')).filter(s=>s.status==='diarsipkan'||s.archivedAt)
      .sort((a,b)=>String(b.archivedAt||b.completedDate||'').localeCompare(String(a.archivedAt||a.completedDate||'')));
    const id=params?.id;
    const selected=id!==undefined?seasons.find(s=>String(s.id)===String(id)):null;
    if(id!==undefined&&!selected){
      container.innerHTML='<h2 class="page-title">Arsip Musim Tanam</h2><div class="notice">Arsip tidak ditemukan atau sudah dihapus.</div><button class="btn secondary" id="history-back">Kembali</button>';
      container.querySelector('#history-back').onclick=()=>Router.go('season-history');
      return;
    }
    if(selected){
      const [summary,activities,monitorings,incidences,irrigations]=await Promise.all([
        Financial.summary(selected.id),getByIndex('activities','seasonId',selected.id),
        getByIndex('monitorings','seasonId',selected.id),getByIndex('incidences','seasonId',selected.id),
        getByIndex('irrigations','seasonId',selected.id)
      ]);
      const harvests=summary.harvests||[];
      container.innerHTML=`
        <div class="section-head"><div><h2 class="page-title">Detail Arsip Musim</h2><p class="subtitle">Data ini bersifat permanen baca-saja.</p></div><button class="btn small outline" id="history-back">Kembali</button></div>
        <div class="card season-history-detail">
          <div class="season-history-identity">${cropPhoto(selected.commodityName,'commodity-photo-home')}<div><span class="season-history-badge">ARSIP · BACA-SAJ A</span><h3>${esc(selected.commodityName||selected.name||'Musim Tanam')}</h3><p>${esc(selected.varietyName||'Varietas —')} · ${esc(selected.landName||'Lahan —')}</p></div></div>
          <div class="season-history-grid">
            <div><small>Tanggal tanam</small><strong>${fmtDate(selected.plantingDate)}</strong></div>
            <div><small>Tanggal diarsipkan</small><strong>${fmtDate(selected.completedDate||selected.archivedAt)}</strong></div>
            <div><small>Luas</small><strong>${fmtNum(selected.area)} m²</strong></div>
            <div><small>Populasi awal</small><strong>${fmtNum(selected.initialPopulation||selected.population)} tanaman</strong></div>
          </div>
        </div>
        <div class="grid">
          <div class="metric green"><span>Total panen</span><strong>${fmtNum(summary.totalKg,2)} kg</strong></div>
          <div class="metric"><span>Total transaksi panen</span><strong>${harvests.length}</strong></div>
          <div class="metric orange"><span>Total biaya</span><strong>${rupiah(summary.totalCost)}</strong></div>
          <div class="metric"><span>Total pendapatan</span><strong>${rupiah(summary.totalRevenue)}</strong></div>
          <div class="metric ${summary.profit>=0?'green':'orange'}"><span>${summary.profit>=0?'Laba':'Rugi'}</span><strong>${rupiah(summary.profit)}</strong></div>
        </div>
        <div class="card"><h3>Ringkasan Catatan</h3>
          <div class="list-row"><span>Aktivitas</span><strong>${activities.length}</strong></div>
          <div class="list-row"><span>Monitoring</span><strong>${monitorings.length}</strong></div>
          <div class="list-row"><span>Catatan OPT</span><strong>${incidences.length}</strong></div>
          <div class="list-row"><span>Catatan irigasi</span><strong>${irrigations.length}</strong></div>
        </div>
        <div class="card"><h3>Riwayat Panen</h3>${harvests.length?harvests.map(h=>`<div class="list-row"><div><strong>${fmtDate(h.date)}</strong><small>${fmtNum(h.weightKg,2)} kg</small></div><strong>${rupiah(h.revenue||num(h.weightKg)*num(h.pricePerKg))}</strong></div>`).join(''):'<div class="empty">Belum ada catatan panen.</div>'}</div>
        <div class="notice">Arsip tidak dapat diedit atau diaktifkan kembali. Penghapusan akan menghapus seluruh catatan yang terkait dengan musim ini.</div>
        <button class="btn danger" id="history-delete">Hapus Arsip Permanen</button>`;
      container.querySelector('#history-back').onclick=()=>Router.go('season-history');
      container.querySelector('#history-delete').onclick=()=>App.deleteSeason(selected.id);
      return;
    }
    container.innerHTML=`
      <div class="section-head"><div><h2 class="page-title">Riwayat Musim Tanam</h2><p class="subtitle">Arsip musim yang telah diakhiri. Semua data bersifat baca-saja.</p></div><button class="btn small outline" id="history-cultivation">Budidaya</button></div>
      ${seasons.length?seasons.map(s=>`
        <article class="card season-history-card">
          <div class="season-history-identity">${cropPhoto(s.commodityName,'cultivation-crop-photo')}<div><span class="season-history-badge">ARSIP · BACA-SAJ A</span><h3>${esc(s.commodityName||s.name||'Musim Tanam')}</h3><p>${esc(s.varietyName||'Varietas —')} · ${esc(s.landName||'Lahan —')}</p><small class="muted">Tanam ${fmtDate(s.plantingDate)} · Arsip ${fmtDate(s.completedDate||s.archivedAt)}</small></div></div>
          <button class="btn small" data-history-open="${esc(s.id)}">Lihat Detail</button>
        </article>`).join(''):'<div class="card empty">Belum ada musim tanam yang diarsipkan.</div>'}
      <div class="notice">Musim yang sudah diarsipkan tidak dapat diaktifkan kembali. Anda dapat membuka detail atau menghapus arsip secara permanen.</div>`;
    container.querySelector('#history-cultivation').onclick=()=>Router.go('cultivation');
    container.querySelectorAll('[data-history-open]').forEach(button=>button.onclick=()=>Router.go('season-history',{id:button.dataset.historyOpen}));
  }
};
