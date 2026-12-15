/* ============ Inventory ============ */
const Inventory = {
  typeIcon(type){
    const icons={
      fertilizer:'<svg viewBox="0 0 32 32"><path d="M7 23c0-5 4-9 9-9s9 4 9 9v3H7z"/><path d="M10 14c1-4 4-6 6-8 3 3 5 6 5 9M12 21h.01M17 18h.01M21 22h.01"/></svg>',
      spray:'<svg viewBox="0 0 32 32"><path d="M12 8h8v5h-8zM14 13v3h-4v11h12V16h-4v-3M16 8V5h7M23 5h3M22 18l4-2M23 22l4 1"/></svg>',
      drop:'<svg viewBox="0 0 32 32"><path d="M16 4S8 14 8 20a8 8 0 0 0 16 0C24 14 16 4 16 4Z"/><path d="M12 21a4 4 0 0 0 4 4"/></svg>',
      seed:'<svg viewBox="0 0 32 32"><path d="M7 24c1-9 7-15 18-16-1 11-7 17-18 16Z"/><path d="M7 24 21 12M15 18l-1-6M18 15l6 1"/></svg>',
      tool:'<svg viewBox="0 0 32 32"><path d="m18 7 7 7-4 4-7-7a7 7 0 0 1-9 9l6-6-3-3-6 6a7 7 0 0 1 9-9l7 7z"/></svg>'
    }; return icons[type]||icons.fertilizer;
  },
  async render(container, season){
    const allItems = await getAll('inventory');
    const items = allItems.filter(i=>i.active!==false && i.archived!==true);
    const archivedItems = allItems.filter(i=>i.active===false || i.archived===true);
    container.innerHTML = `
      <h2 class="page-title">Inventory</h2>
      <p class="subtitle">Stok pupuk, pestisida, ZPT, benih.</p>
      <button class="btn inv-add-button" id="inv-add" style="margin-bottom:10px"><span class="inv-add-icon" aria-hidden="true">+</span>Tambah Barang</button>
      <div class="card">
        <h3>Daftar Stok</h3>
        ${items.length ? items.map(i=>{
          const stock=Number(i.stock)||0, minimum=Number(i.minStock)||0;
          const low=stock<=minimum, near=!low && minimum>0 && stock<=minimum*1.2;
          const stockState=low?'low':near?'near':'healthy';
          const type=String(i.productType||'').toLowerCase();
          const icon=type.includes('pestisida')?'spray':type.includes('zpt')?'drop':type.includes('benih')?'seed':type.includes('peralatan')?'tool':'fertilizer';
          return `
          <div class="inv-item-row">
            <div class="inv-item-icon inv-icon-${icon}" aria-hidden="true">${Inventory.typeIcon(icon)}</div>
            <div class="inv-item-main">
              <div class="inv-item-heading"><strong>${esc(i.name)}</strong>
                <details class="inv-action-menu">
                  <summary aria-label="Aksi untuk ${esc(i.name)}" title="Aksi">⋮</summary>
                  <div class="inv-action-popover">
                    <button type="button" data-map="${i.id}"><span class="inv-menu-symbol">⌖</span>Pemetaan</button>
                    <button type="button" data-tx="${i.id}"><span class="inv-menu-symbol">⇄</span>Transaksi</button>
                    <button type="button" data-archive="${i.id}"><span class="inv-menu-symbol">▣</span>Arsipkan</button>
                  </div>
                </details>
              </div>
              <div class="inv-item-meta"><span class="inv-meta-type">${esc(i.productType||'Barang')}</span>${i.productId?'<span class="inv-meta-master"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.2 9.8 9.8 6.2M5.2 6.2 4 5a2.1 2.1 0 0 0-3 3l2 2a2.1 2.1 0 0 0 3 0l1-1M10.8 9.8 12 11a2.1 2.1 0 0 0 3-3l-2-2a2.1 2.1 0 0 0-3 0l-1 1"/></svg>Master</span>':''}</div>
              <div class="inv-stock-line"><span>Stok saat ini</span><strong class="inv-stock-value ${stockState}">${fmtNum(stock)} <small>${esc(i.unit)}</small></strong></div>
              ${low?'<span class="inv-stock-warning low">Stok di bawah batas minimum</span>':near?'<span class="inv-stock-warning near">Stok mendekati batas minimum</span>':''}
            </div>
          </div>`;
        }).join('') : '<div class="empty">Belum ada item.</div>'}
      </div>
      ${archivedItems.length ? `<div class="card"><h3>Barang Diarsipkan</h3>${archivedItems.map(i=>`<div class="list-row"><div><strong>${esc(i.name)}</strong><small>${esc(i.productType)} · ${esc(i.unit)} · Stok tersisa ${fmtNum(i.stock)} ${esc(i.unit)}</small></div><div style="display:flex;align-items:center;gap:6px"><span class="tag">Arsip</span><button class="btn small secondary" data-unarchive="${i.id}">Pulihkan</button><button class="btn small danger" data-delete-archived="${i.id}">Hapus</button></div></div>`).join('')}</div>` : ''}
      <div class="card">
        <h3>Riwayat Transaksi</h3>
        <div id="inv-tx-list"></div>
      </div>`;
    $('#inv-add').onclick = async () => {
      const catalog=await ProductMapping.catalog();
      modal('Tambah Barang', `
      <div class="field"><label>Nama barang</label><input id="iv-name" placeholder="Masukkan nama barang"></div>
      <div class="field"><label>Jenis barang</label><select id="iv-type" data-inventory-picker="type">
        <option value="Pupuk">Pupuk</option><option value="Pestisida">Pestisida</option><option value="ZPT">ZPT</option><option value="Benih">Benih</option><option value="Peralatan">Peralatan</option><option value="Bahan pendukung">Bahan pendukung</option></select></div>
      <div class="field"><label>Master produk <small class="muted">(opsional)</small></label><select id="iv-product" data-inventory-picker="master"><option value="">Belum dipetakan</option>${catalog.map(p=>{const type=ProductMapping.inventoryType(p.masterType);const label=p.masterType==='fertilizer'?'Pupuk':p.masterType==='pesticide'?'Pestisida':'ZPT';return `<option value="${esc(p.productId)}" data-name="${esc(p.name)}" data-type="${type}" data-type-label="${label}">${esc(p.name)} · ${label}</option>`;}).join('')}</select><small class="muted">Pemetaan berdasarkan ID produk agar identitas tetap akurat.</small></div>
      <div class="field-row">
        <div class="field"><label>Stok awal</label><input id="iv-stock" type="number" step="0.01" value="0"></div>
        <div class="field"><label>Satuan</label><select id="iv-unit"><option value="g">Gram</option><option value="kg" selected>Kg</option><option value="ml">Ml</option></select></div>
      </div>
      <div class="field"><label>Stok min</label><input id="iv-min" type="number" value="0"></div>
      <button class="btn" id="iv-save">Simpan</button>`, (b,close)=>{
        b.querySelector('#iv-product').onchange=()=>{const opt=b.querySelector('#iv-product').selectedOptions[0];if(opt?.dataset.type){b.querySelector('#iv-type').value=opt.dataset.type;b.querySelector('#iv-type').dispatchEvent(new Event('change',{bubbles:true}));}if(opt?.dataset.name)b.querySelector('#iv-name').value=opt.dataset.name;};
        bindOnce(b.querySelector('#iv-save'), async ()=>{
          const save=b.querySelector('#iv-save');
          try { const initialStock=num(b.querySelector('#iv-stock').value); if(initialStock<0)return toast('Stok awal tidak boleh negatif'); const productId=b.querySelector('#iv-product').value||''; await ProductMapping.assertAvailable(productId); await put('inventory', { id:uid('inv'), name:b.querySelector('#iv-name').value||'Item',
            productType:b.querySelector('#iv-type').value, productId, ...(productId?{masterProductType:ProductMapping.split(productId)?.type,masterProductId:ProductMapping.split(productId)?.id}:{}), stock:initialStock,
            unit:b.querySelector('#iv-unit').value||'kg',
            minStock:num(b.querySelector('#iv-min').value), createdAt:todayISO() });
            close(); toast('Tersimpan'); Inventory.render(container, season);
          } catch(error){ console.error(error); toast(error.message||'Gagal menyimpan'); throw error; }
        });
      });
    };
    container.querySelectorAll('[data-archive]').forEach(b=>b.onclick=()=>confirmDialog('Arsipkan barang? Riwayat transaksi dan stok akan tetap dipertahankan.', async ()=>{
      try { const result=await archiveInventoryItem(b.dataset.archive); toast(result.hasHistory?'Barang diarsipkan. Riwayat transaksi tetap tersimpan.':'Barang diarsipkan.'); await Inventory.render(container, season); }
      catch(error){ console.error(error); toast(error.message||'Gagal mengarsipkan barang'); }
    }));
    container.querySelectorAll('[data-delete-archived]').forEach(b=>b.onclick=()=>confirmDialog('Hapus permanen barang arsip ini? Hanya barang yang belum pernah digunakan dan tidak memiliki riwayat yang dapat dihapus.',async()=>{
      try{await deleteArchivedInventoryIfUnused(b.dataset.deleteArchived);toast('Barang berhasil dihapus permanen');await Inventory.render(container,season);}
      catch(error){toast(error.message||'Barang tidak dapat dihapus');}
    }));
    container.querySelectorAll('[data-unarchive]').forEach(b=>b.onclick=()=>confirmDialog('Pulihkan barang dari arsip?', async ()=>{
      try{await restoreInventoryItem(b.dataset.unarchive);toast('Barang dipulihkan');await Inventory.render(container,season);}
      catch(error){console.error(error);toast(error.message||'Gagal memulihkan barang');}
    }));
    container.querySelectorAll('[data-map]').forEach(b=>b.onclick=async()=>{
      const item=await getOne('inventory',b.dataset.map); if(!item) return;
      const catalog=await ProductMapping.catalog();
      modal('Pemetaan Produk: '+item.name, `
        <p class="subtitle">Hubungkan barang Inventory dengan satu identitas Master Produk. Satu produk master hanya boleh dipetakan ke satu barang aktif.</p>
        <div class="field"><label>Master Produk</label><select id="iv-map-product"><option value="">— Hapus pemetaan —</option>${catalog.map(p=>`<option value="${esc(p.productId)}" data-type="${ProductMapping.inventoryType(p.masterType)}" ${String(item.productId||'')===p.productId?'selected':''}>${esc(p.name)} · ${p.masterType==='fertilizer'?'Pupuk':p.masterType==='pesticide'?'Pestisida':'ZPT'}</option>`).join('')}</select></div>
        <button class="btn" id="iv-map-save">Simpan Pemetaan</button>`,(box,close)=>{
          box.querySelector('#iv-map-product').onchange=()=>{const opt=box.querySelector('#iv-map-product').selectedOptions[0];if(opt?.dataset.type)item.productType=opt.dataset.type;};
          box.querySelector('#iv-map-save').onclick=async()=>{
            const productId=box.querySelector('#iv-map-product').value;
            try{
              if(productId) await ProductMapping.linkInventory(item.id,productId);
              else await put('inventory',{...item,productId:'',masterProductType:'',masterProductId:'',fertilizerId:null,mappingUpdatedAt:new Date().toISOString()});
              close();toast('Pemetaan produk tersimpan');await Inventory.render(container,season);
            }catch(error){toast(error.message||'Pemetaan gagal');}
          };
        });
    });
    container.querySelectorAll('[data-tx]').forEach(b=>b.onclick = async ()=>{
      const item = await getOne('inventory', b.dataset.tx);
      if(!item) return;
      modal('Transaksi: '+item.name, `
        <div class="field"><label>Jenis Transaksi</label><select id="tx-type"><option value="in">Stok Masuk</option><option value="out">Stok Keluar</option></select></div>
        <div class="field"><label>Jumlah (${esc(item.unit)})</label><input id="tx-qty" type="number" min="0" step="0.01"></div>
        <div class="field" id="tx-purchase-wrap"><label>Total biaya pembelian stok masuk (Rp)</label><input id="tx-purchase-cost" type="number" min="0" step="1" value="0"><small class="muted">Harga satuan diperbarui dengan rata-rata tertimbang stok lama dan stok masuk.</small></div>
        <div class="field"><label>Tanggal</label><input id="tx-date" type="date" value="${todayISO()}"></div>
        <div class="field"><label>Catatan</label><input id="tx-note"></div>
        <button class="btn" id="tx-save">Proses</button>`, (bb,close)=>{
          bb.querySelector('#tx-type').onchange=()=>{bb.querySelector('#tx-purchase-wrap').style.display=bb.querySelector('#tx-type').value==='in'?'block':'none';};
          bindOnce(bb.querySelector('#tx-save'), async ()=>{
            const t = bb.querySelector('#tx-type').value;
            const qty = num(bb.querySelector('#tx-qty').value);
            if(qty<=0) return toast('Jumlah tidak valid');
            const save=bb.querySelector('#tx-save');
            try { await recordInventoryTransaction({inventoryId:item.id,type:t,qty,purchaseCost:t==='in'?num(bb.querySelector('#tx-purchase-cost').value):0,date:bb.querySelector('#tx-date').value,note:bb.querySelector('#tx-note').value,seasonId:season?season.id:null});
              close(); toast('Transaksi tersimpan'); Inventory.render(container, season);
            } catch(error){ console.error(error); toast(error.message||'Transaksi gagal'); throw error; }
          });
        });
    });
    const allTx = await getAll('inv_tx');
    const invAll = allItems;
    $('#inv-tx-list').innerHTML = allTx.length ? sortBy(allTx, 'date', -1).slice(0,30).map(t=>{
      const it = invAll.find(x=>x.id===t.inventoryId);
      return `<div class="list-row"><div><strong>${esc(it?it.name:'—')}</strong><small>${t.type==='in'?'Masuk':'Keluar'} ${fmtNum(t.qty,2)} · ${fmtDate(t.date)}</small></div><div class="tag ${t.type==='in'?'green':'orange'}">${t.type==='in'?'+':'-'}</div></div>`;
    }).join('') : '<div class="empty">Belum ada transaksi.</div>';
  }
};