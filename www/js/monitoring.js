/* ============ Monitoring ============ */
const Monitoring = {
  async render(container, season){
    const s = season;
    const records = s ? sortBy(await getByIndex('monitorings','seasonId', s.id), 'date', -1) : [];
    container.innerHTML = `
      <h2 class="page-title">Field Monitoring</h2>
      <p class="subtitle">Catat pertumbuhan tanaman & bandingkan antar periode.</p>
      ${!s ? '<div class="notice">Pilih musim tanam dulu.</div>' : `
      <div class="card">
        <div class="section-head"><h3>Input Pengamatan</h3><span class="tag">${esc(s.commodityName)}</span></div><div class="notice">Populasi aktif saat ini: <strong>${fmtNum(s.population||0)} tanaman</strong>. Catat kematian baru pada pengamatan ini.</div>
        <div class="field-row">
          <div class="field"><label>Tanggal</label><input id="mon-date" type="date" value="${todayISO()}"></div>
          <div class="field"><label>Jumlah sampel</label><input id="mon-n" type="number" value="10" min="1"></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Tinggi rata² (cm)</label><input id="mon-height" type="number" step="0.1"></div>
          <div class="field"><label>Diameter batang (mm)</label><input id="mon-stem" type="number" step="0.1"></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Jumlah daun</label><input id="mon-leaf" type="number"></div>
          <div class="field"><label>Panjang ruas (cm)</label><input id="mon-internode" type="number" step="0.1"></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Jumlah bunga</label><input id="mon-flower" type="number"></div>
          <div class="field"><label>Jumlah buah</label><input id="mon-fruit" type="number"></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Berat buah rata² (g)</label><input id="mon-fruitW" type="number" step="0.1"></div>
          <div class="field"><label>Kondisi daun</label><select id="mon-leafCond"><option>Sehat</option><option>Ada bercak</option><option>Menguning</option><option>Kering</option></select></div>
        </div>
        <div class="field"><label>Kondisi akar (opsional)</label><input id="mon-root"></div>
        <div class="field"><label>Tanaman mati sejak pengamatan sebelumnya</label><input id="mon-deaths" type="number" min="0" step="1" value="0"><small class="muted">Isi jumlah kematian baru pada catatan ini, bukan total kumulatif.</small></div><div class="field"><label>Catatan lapangan</label><textarea id="mon-note"></textarea></div>
        <div class="field"><label>Foto (opsional)</label><input id="mon-photo" type="file" accept="image/*"><img id="mon-preview" class="upload-preview"></div>
        <button class="btn" id="mon-save">Simpan Pengamatan</button>
      </div>
      <div class="card">
        <div class="section-head"><h3>Riwayat</h3><span class="muted tiny">${records.length} catatan</span></div>
        ${records.length ? records.map(r=>`
          <div class="list-row">
            <div>
              <strong>${fmtDate(r.date)} · ${CropEngine.ageLabel(s)} ${r.hst}</strong>
              <small>Tinggi ${r.height??'—'} cm · Daun ${r.leafCount??'—'} · Buah ${r.fruitCount??'—'} · Mati ${fmtNum(r.deaths||0)}</small>
              ${r.photo ? `<div style="margin-top:8px"><img src="${r.photo}" alt="Foto monitoring ${fmtDate(r.date)}" data-photo-view style="display:block;width:112px;height:84px;object-fit:cover;border-radius:8px;cursor:zoom-in;border:1px solid var(--border,#ddd)"><small class="muted tiny">Ketuk foto untuk memperbesar</small></div>`:''}
              ${r.note ? `<div class="tiny muted" style="margin-top:2px">${esc(r.note)}</div>`:''}
            </div>
            <button type="button" class="settings-trash monitoring-history-delete" data-del="${r.id}" aria-label="Hapus pengamatan tanggal ${esc(fmtDate(r.date))}" title="Hapus pengamatan">
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 6h18M8 6V4h8v2m2 0-.9 14H6.9L6 6m4 4v6m4-6v6"/></svg>
            </button>
          </div>`).join('') : '<div class="empty">Belum ada pengamatan.</div>'}
      </div>`}`;
    if(!s) return;
    container.querySelectorAll('[data-photo-view]').forEach(img => {
      img.addEventListener('click', () => {
        const overlay = document.createElement('div');
        overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.88);display:flex;align-items:center;justify-content:center;padding:16px;cursor:zoom-out';
        const fullImage = document.createElement('img');
        fullImage.alt = 'Foto monitoring';
        fullImage.src = img.src;
        fullImage.style.cssText = 'max-width:100%;max-height:100%;object-fit:contain;border-radius:8px';
        overlay.appendChild(fullImage);
        overlay.addEventListener('click', () => overlay.remove());
        document.body.appendChild(overlay);
      });
    });
    $('#mon-photo').onchange = async e => {
      try { const url = await imageToDataURL(e.target.files[0]);
        if(url){ const p=$('#mon-preview'); p.src=url; p.style.display='block'; }
      } catch(error){ console.error(error); toast(error.message||'Foto gagal diproses'); e.target.value=''; }
    };
    bindOnce($('#mon-save'), async () => {
      const date=$('#mon-date').value, samplesRaw=$('#mon-n').value;
      const numericFields=[['Tinggi','#mon-height',false,'height'],['Diameter batang','#mon-stem',false,'stemDia'],['Jumlah daun','#mon-leaf',true,'leafCount'],['Panjang ruas','#mon-internode',false,'internode'],['Jumlah bunga','#mon-flower',true,'flowerCount'],['Jumlah buah','#mon-fruit',true,'fruitCount'],['Berat buah','#mon-fruitW',false,'fruitWeight'],['Tanaman mati','#mon-deaths',true,'deaths']];
      if(!date){toast('Tanggal pengamatan wajib diisi');return;}
      const samples=Number(samplesRaw);
      if(samplesRaw===''||!Number.isInteger(samples)||samples<1){toast('Jumlah sampel harus bilangan bulat minimal 1');return;}
      for(const [label,selector,isInteger] of numericFields){const raw=$(selector).value;if(raw==='')continue;const value=Number(raw);if(!Number.isFinite(value)||value<0||(isInteger&&!Number.isInteger(value))){toast(`${label} harus ${isInteger?'bilangan bulat ':''}≥ 0`);return;}}
      const photo = $('#mon-preview').src && $('#mon-preview').style.display==='block' ? $('#mon-preview').src : '';
      const measuredFields=numericFields.filter(([,selector])=>$(selector).value!=='').map(([, , ,key])=>key);
      const metricValue=selector=>$(selector).value===''?null:Number($(selector).value);
      const rec = {
        id:uid('mon'), seasonId:s.id, date, samples, measuredFields,
        height:metricValue('#mon-height'), stemDia:metricValue('#mon-stem'),
        leafCount:metricValue('#mon-leaf'), internode:metricValue('#mon-internode'), deaths:num($('#mon-deaths').value),
        flowerCount:metricValue('#mon-flower'), fruitCount:metricValue('#mon-fruit'),
        fruitWeight:metricValue('#mon-fruitW'), leafCondition:$('#mon-leafCond').value,
        rootCondition:$('#mon-root').value, note:$('#mon-note').value, photo,
        hst: CropEngine.hstOf(s), ageBasis:s.ageBasis||'plantingDate', ageLabel:CropEngine.ageLabel(s)
      };
      await saveMonitoringRecord(rec); toast('Pengamatan tersimpan; populasi aktif diperbarui'); Router.render();
    });
    container.querySelectorAll('[data-del]').forEach(b=>b.onclick = () => confirmDialog('Hapus catatan ini?', async ()=>{
      await deleteMonitoringRecord(b.dataset.del); toast('Catatan dihapus; populasi aktif dihitung ulang'); Router.render();
    }));
  }
};