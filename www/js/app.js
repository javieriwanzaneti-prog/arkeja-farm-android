/* Shared modern fertilizer picker — custom UI over the existing select value. */
function enhanceFertilizerPicker(select){
  if(!select || select.dataset.fertilizerPickerEnhanced==='1') return;
  select.dataset.fertilizerPickerEnhanced='1';
  const wrap=document.createElement('div');
  wrap.className='fert-picker';
  const trigger=document.createElement('button');
  trigger.type='button';
  trigger.className='fert-picker-trigger';
  trigger.setAttribute('aria-haspopup','dialog');
  trigger.setAttribute('aria-expanded','false');
  const updateLabel=()=>{
    const option=[...select.options].find(item=>item.value===select.value);
    trigger.innerHTML='<span>'+esc(option?.textContent||'Pilih produk pupuk')+'</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    trigger.classList.toggle('is-empty',!select.value);
  };
  updateLabel();
  select.insertAdjacentElement('afterend',wrap);
  wrap.appendChild(trigger);
  wrap.appendChild(select);
  select.classList.add('fert-picker-native');
  const close=()=>{
    const layer=document.getElementById('fertilizer-picker-layer');
    if(layer){if(layer._escapeHandler) document.removeEventListener('keydown',layer._escapeHandler);layer.remove();}
    trigger.setAttribute('aria-expanded','false');
  };
  trigger.addEventListener('click',()=>{
    close();
    const layer=document.createElement('div');
    layer.id='fertilizer-picker-layer';
    layer.className='fert-picker-overlay';
    layer.innerHTML='<section class="fert-picker-dialog" role="dialog" aria-modal="true" aria-labelledby="fert-picker-title"><header class="fert-picker-header"><div><small>PILIHAN MASTER DATA</small><h3 id="fert-picker-title">Pilih produk pupuk</h3></div><button type="button" class="fert-picker-close" aria-label="Tutup">×</button></header><div class="fert-picker-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg><input type="search" placeholder="Cari nama pupuk..." aria-label="Cari produk pupuk"></div><div class="fert-picker-options" role="radiogroup" aria-label="Daftar produk pupuk"></div></section>';
    const dialog=layer.querySelector('.fert-picker-dialog');
    const list=layer.querySelector('.fert-picker-options');
    const search=layer.querySelector('input[type="search"]');
    const options=[...select.options].filter(option=>option.value!=='');
    if(!options.length){
      list.innerHTML='<p class="fert-picker-empty">Belum ada produk pupuk di Master Data.</p>';
    }else{
      options.forEach((option,index)=>{
        const label=document.createElement('label');
        label.className='fert-picker-option';
        const radio=document.createElement('input');
        radio.type='radio';radio.name='fert-picker-choice';radio.value=option.value;
        radio.checked=String(option.value)===String(select.value);
        const text=document.createElement('span');text.textContent=option.textContent;
        label.append(radio,text);list.appendChild(label);
        radio.addEventListener('change',()=>{
          select.value=option.value;
          select.dispatchEvent(new Event('change',{bubbles:true}));
          updateLabel();close();trigger.focus();
        });
      });
    }
    layer.querySelector('.fert-picker-close').addEventListener('click',close);
    layer.addEventListener('click',event=>{if(event.target===layer)close();});
    search.addEventListener('input',()=>{
      const query=search.value.trim().toLocaleLowerCase('id-ID');
      list.querySelectorAll('.fert-picker-option').forEach(item=>{
        item.hidden=!item.textContent.toLocaleLowerCase('id-ID').includes(query);
      });
    });
    document.body.appendChild(layer);
    trigger.setAttribute('aria-expanded','true');
    search.focus();
    layer._escapeHandler=event=>{if(event.key==='Escape'){close();trigger.focus();}};
    document.addEventListener('keydown',layer._escapeHandler,{once:true});
  });
}
function observeFertilizerPickers(){
  const scan=root=>{
    if(root.nodeType!==1 && root!==document) return;
    if(root.matches?.('select[data-fertilizer-picker]')) enhanceFertilizerPicker(root);
    root.querySelectorAll?.('select[data-fertilizer-picker]').forEach(enhanceFertilizerPicker);
  };
  scan(document);
  new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(scan))).observe(document.body,{childList:true,subtree:true});
}
observeFertilizerPickers();


/* Shared ZPT picker with concentration status badge. */
function enhanceZptPicker(select){
  if(!select||select.dataset.zptPickerEnhanced==='1')return;
  select.dataset.zptPickerEnhanced='1';
  const wrap=document.createElement('div');wrap.className='zpt-picker';
  const trigger=document.createElement('button');trigger.type='button';trigger.className='zpt-picker-trigger';trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-expanded','false');
  const updateLabel=()=>{
    const option=[...select.options].find(item=>item.value===select.value);
    trigger.innerHTML='<span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    trigger.querySelector('span').textContent=option?.textContent||'Pilih ZPT';
    trigger.classList.toggle('is-empty',!select.value);
  };
  updateLabel();select.insertAdjacentElement('afterend',wrap);wrap.append(trigger,select);select.classList.add('zpt-picker-native');
  const close=()=>{
    const layer=document.getElementById('zpt-picker-layer');
    if(layer){if(layer._escapeHandler)document.removeEventListener('keydown',layer._escapeHandler);layer.remove();}
    trigger.setAttribute('aria-expanded','false');
  };
  trigger.addEventListener('click',()=>{
    close();
    const layer=document.createElement('div');layer.id='zpt-picker-layer';layer.className='zpt-picker-overlay';
    layer.innerHTML='<section class="zpt-picker-dialog" role="dialog" aria-modal="true" aria-labelledby="zpt-picker-title"><header class="zpt-picker-header"><div><small>MASTER DATA ZPT</small><h3 id="zpt-picker-title">Pilih ZPT</h3></div><button type="button" class="zpt-picker-close" aria-label="Tutup">×</button></header><div class="zpt-picker-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg><input type="search" placeholder="Cari nama ZPT..." aria-label="Cari ZPT"></div><div class="zpt-picker-options" role="radiogroup" aria-label="Daftar ZPT"></div></section>';
    const list=layer.querySelector('.zpt-picker-options'),search=layer.querySelector('input[type="search"]');
    const options=[...select.options].filter(option=>option.value!=='');
    if(!options.length)list.innerHTML='<p class="zpt-picker-empty">Belum ada produk ZPT di Master Data.</p>';
    options.forEach(option=>{
      const name=(option.dataset.zptName||option.textContent).trim();
      const concentration=(option.dataset.zptConcentration||'').trim();
      const missing=!concentration||/konsentrasi belum dicatat/i.test(concentration);
      const row=document.createElement('label');row.className='zpt-picker-option';
      const info=document.createElement('span');info.className='zpt-picker-info';
      const title=document.createElement('strong');title.textContent=name;info.appendChild(title);
      if(missing){const badge=document.createElement('small');badge.className='zpt-picker-missing';badge.textContent='Konsentrasi belum dicatat';info.appendChild(badge);}
      else{const meta=document.createElement('small');meta.className='zpt-picker-concentration';meta.textContent=concentration;info.appendChild(meta);}
      const radio=document.createElement('input');radio.type='radio';radio.name='zpt-picker-choice';radio.value=option.value;radio.checked=String(option.value)===String(select.value);
      row.append(info,radio);list.appendChild(row);
      row.dataset.search=(name+' '+concentration).toLocaleLowerCase('id-ID');
      radio.addEventListener('change',()=>{select.value=option.value;select.dispatchEvent(new Event('change',{bubbles:true}));updateLabel();close();trigger.focus();});
    });
    layer.querySelector('.zpt-picker-close').addEventListener('click',close);
    layer.addEventListener('click',event=>{if(event.target===layer)close();});
    search.addEventListener('input',()=>{const q=search.value.trim().toLocaleLowerCase('id-ID');list.querySelectorAll('.zpt-picker-option').forEach(row=>row.hidden=!row.dataset.search.includes(q));});
    document.body.appendChild(layer);trigger.setAttribute('aria-expanded','true');search.focus();
    layer._escapeHandler=event=>{if(event.key==='Escape'){close();trigger.focus();}};
    document.addEventListener('keydown',layer._escapeHandler);
  });
}
function observeZptPickers(){
  const scan=root=>{
    if(root.nodeType!==1&&root!==document)return;
    if(root.matches?.('select[data-zpt-picker]'))enhanceZptPicker(root);
    root.querySelectorAll?.('select[data-zpt-picker]').forEach(enhanceZptPicker);
  };
  scan(document);
  new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(scan))).observe(document.body,{childList:true,subtree:true});
}
observeZptPickers();

/* R9.6.2 — Inventory type and master-product pickers, styled consistently with R9.5/R9.6. */
function enhanceInventoryPicker(select){
  if(!select||select.dataset.inventoryPickerEnhanced==='1')return;
  select.dataset.inventoryPickerEnhanced='1';
  const kind=select.dataset.inventoryPicker;
  const isMaster=kind==='master';
  const wrap=document.createElement('div');wrap.className='zpt-picker';
  const trigger=document.createElement('button');trigger.type='button';trigger.className='zpt-picker-trigger';trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-expanded','false');
  const update=()=>{
    const option=[...select.options].find(item=>item.value===select.value);
    trigger.innerHTML='<span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    trigger.querySelector('span').textContent=option?.textContent||(isMaster?'Pilih master produk':'Pilih jenis barang');
    trigger.classList.toggle('is-empty',!select.value);
  };
  update();select.addEventListener('change',update);select.insertAdjacentElement('afterend',wrap);wrap.append(trigger,select);select.classList.add('zpt-picker-native');
  const layerId='inventory-'+kind+'-picker-layer';
  const close=()=>{const layer=document.getElementById(layerId);if(layer){if(layer._escapeHandler)document.removeEventListener('keydown',layer._escapeHandler);layer.remove();}trigger.setAttribute('aria-expanded','false');};
  trigger.addEventListener('click',()=>{
    close();
    const layer=document.createElement('div');layer.id=layerId;layer.className='zpt-picker-overlay';
    const title=isMaster?'Pilih master produk':'Pilih jenis barang';
    const searchMarkup=isMaster?'<div class="zpt-picker-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg><input type="search" placeholder="Cari nama produk..." aria-label="Cari master produk"></div>':'';
    layer.innerHTML='<section class="zpt-picker-dialog" role="dialog" aria-modal="true"><header class="zpt-picker-header"><div><small>'+(isMaster?'MASTER DATA PRODUK':'KATEGORI INVENTORY')+'</small><h3>'+title+'</h3></div><button type="button" class="zpt-picker-close" aria-label="Tutup">×</button></header>'+searchMarkup+'<div class="zpt-picker-options" role="radiogroup"></div></section>';
    const list=layer.querySelector('.zpt-picker-options'),search=layer.querySelector('input[type="search"]');
    const options=[...select.options].filter(option=>option.value!=='');
    if(!options.length)list.innerHTML='<p class="zpt-picker-empty">'+(isMaster?'Belum ada produk di Master Data.':'Pilihan belum tersedia.')+'</p>';
    options.forEach(option=>{
      const row=document.createElement('label');row.className='zpt-picker-option';
      const info=document.createElement('span');info.className='zpt-picker-info';
      const name=document.createElement('strong');name.textContent=option.dataset.name||option.textContent;info.appendChild(name);
      if(isMaster){const meta=document.createElement('small');meta.className='zpt-picker-concentration';meta.textContent=option.dataset.typeLabel||'Master Produk';info.appendChild(meta);}
      const radio=document.createElement('input');radio.type='radio';radio.name='inventory-'+kind+'-choice';radio.value=option.value;radio.checked=String(option.value)===String(select.value);
      row.append(info,radio);list.appendChild(row);row.dataset.search=(option.textContent+' '+(option.dataset.name||'')+' '+(option.dataset.typeLabel||'')).toLocaleLowerCase('id-ID');
      radio.addEventListener('change',()=>{select.value=option.value;select.dispatchEvent(new Event('change',{bubbles:true}));update();close();trigger.focus();});
    });
    layer.querySelector('.zpt-picker-close').addEventListener('click',close);
    layer.addEventListener('click',event=>{if(event.target===layer)close();});
    if(search){search.addEventListener('input',()=>{const q=search.value.trim().toLocaleLowerCase('id-ID');list.querySelectorAll('.zpt-picker-option').forEach(row=>row.hidden=!row.dataset.search.includes(q));});}
    document.body.appendChild(layer);trigger.setAttribute('aria-expanded','true');if(search)search.focus();
    layer._escapeHandler=event=>{if(event.key==='Escape'){close();trigger.focus();}};document.addEventListener('keydown',layer._escapeHandler);
  });
}
function observeInventoryPickers(){
  const scan=root=>{if(root.nodeType!==1&&root!==document)return;if(root.matches?.('select[data-inventory-picker]'))enhanceInventoryPicker(root);root.querySelectorAll?.('select[data-inventory-picker]').forEach(enhanceInventoryPicker);};
  scan(document);new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(scan))).observe(document.body,{childList:true,subtree:true});
}
observeInventoryPickers();

/* Foto komoditas realistis — satu file WebP per komoditas. */
function cropPhoto(name, sizeClass=''){
  const key=String(name||'').toLocaleLowerCase('id-ID').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
  const items=[
    [/timun|mentimun|ketimun|cucumber/, 'timun'],[/jagung|corn/, 'jagung'],[/terong|terung|eggplant/, 'terong'],
    [/sawi|pakcoy|bok choy|kubis|kol|cabbage|selada|lettuce/, 'sawi'],[/pepaya|papaya/, 'pepaya'],[/semangka|watermelon/, 'semangka'],
    [/kopi|coffee/, 'kopi'],[/bawang merah|shallot/, 'bawang-merah'],[/stroberi|strawberry/, 'stroberi'],
    [/anggur|grape|vitis/, 'anggur'],[/padi|beras|rice/, 'padi'],[/pisang|banana/, 'pisang'],
    [/tomat|tomato/, 'tomat'],[/melon/, 'melon'],[/cabe|cabai|chili|chilli/, 'cabai'],[/wortel|carrot/, 'wortel']
  ];
  const slug=items.find(([pattern])=>pattern.test(key))?.[1];
  if(!slug) return '<span class="commodity-photo-fallback" aria-hidden="true">🌱</span>';
  return '<img class="commodity-photo '+sizeClass+'" src="assets/commodities/'+slug+'.webp?v=1.0.213" alt="Foto tanaman '+esc(name)+'" loading="lazy" decoding="async">';
}

/* Normalisasi berat rencana agar data lama dan snapshot baru terbaca konsisten. */
function plannedFertilizerGrams(item, population=0){
  if(!item) return 0;
  const total=Number(item.gramsTotal);
  if(Number.isFinite(total)&&total>0) return total;
  const planned=Number(item.plannedGrams);
  if(Number.isFinite(planned)&&planned>0) return planned;
  const perPlant=Number(item.gramsPerPlant);
  const plants=Number(population);
  return Number.isFinite(perPlant)&&perPlant>0&&Number.isFinite(plants)&&plants>0 ? perPlant*plants : 0;
}

function activitySprayRows(activity){
  const rootSnapshot=activity?.sprayRecipeSnapshot;
  const recipeSnapshots=Array.isArray(activity?.sprayRecipes)?activity.sprayRecipes.filter(snapshot=>Array.isArray(snapshot?.items)&&snapshot.items.length):[];
  const nestedSnapshots=(Array.isArray(activity?.products)?activity.products:[]).map(product=>product?.sprayRecipeSnapshot).filter(snapshot=>Array.isArray(snapshot?.items)&&snapshot.items.length);
  const snapshots=Array.isArray(rootSnapshot?.items)&&rootSnapshot.items.length?[rootSnapshot]:(recipeSnapshots.length?recipeSnapshots:nestedSnapshots);
  const source=snapshots.length?snapshots.flatMap(snapshot=>(snapshot.items||[]).map(item=>({...item,_waterVolumeL:snapshot.waterVolumeL}))):(Array.isArray(activity?.products)?activity.products:[]);
  return source.map(item=>{
    const quantity=Number(item.requiredQuantity),unit=String(item.requiredUnit||'').trim();
    if(Number.isFinite(quantity)&&quantity>0&&unit)return {name:item.name||item.productName||'Produk',quantity,unit};
    const dose=Number(item.dosePerLiter),water=Number(item._waterVolumeL??rootSnapshot?.waterVolumeL??recipeSnapshots[0]?.waterVolumeL),doseUnit=String(item.doseUnit||'');
    if(Number.isFinite(dose)&&dose>0&&Number.isFinite(water)&&water>0&&(doseUnit==='g/L'||doseUnit==='ml/L'))return {name:item.name||item.productName||'Produk',quantity:dose*water,unit:doseUnit==='g/L'?'g':'ml'};
    return null;
  }).filter(Boolean);
}

function activityFertilizerRows(activity, fallbackPopulation=0){
  const rows=[];
  const addItems=(items,population)=>{
    (Array.isArray(items)?items:[]).forEach(item=>{
      const grams=plannedFertilizerGrams(item,population);
      if(grams>0) rows.push({name:item.name||item.productName||'Pupuk',grams});
    });
  };
  (Array.isArray(activity?.products)?activity.products:[]).forEach(product=>{
    const snapshot=product.recipeSnapshot;
    if(Array.isArray(snapshot?.items)&&snapshot.items.length){
      addItems(snapshot.items,Number(snapshot.population)>0?snapshot.population:fallbackPopulation);
      return;
    }
    const grams=plannedFertilizerGrams(product,fallbackPopulation);
    if(product.name&&grams>0) rows.push({name:product.name,grams});
  });
  if(!rows.length&&activity?.mixedRecipeSnapshot?.items?.length){
    addItems(activity.mixedRecipeSnapshot.items,Number(activity.mixedRecipeSnapshot.population)>0?activity.mixedRecipeSnapshot.population:fallbackPopulation);
  }
  if(!rows.length&&activity?.dose){
    String(activity.dose).split(/\s*[|;,]\s*/).forEach(part=>{
      const match=part.match(/^(.+?):\s*([\d.,]+)\s*g(?:\s|$)/i);
      if(match&&Number(match[2].replace(',','.'))>0) rows.push({name:match[1].trim(),grams:Number(match[2].replace(',','.'))});
    });
  }
  return rows;
}

/* ============ App Main ============ */
const App = {
  async init(){
    try {
      // Login Google wajib untuk seluruh penggunaan aplikasi.
      // Tanpa UID Firebase yang terverifikasi, tidak ada database pertanian yang dibuka.
      const accountMode=true;
      const user=window.ArkejaAuthSession?.currentUser;
      if(!user?.uid){
        const native=window.ArkejaGoogleAuthBridge?.isNative===true;
        $('#main-nav').hidden=true;
        $('#season-picker').innerHTML='';
        $('#view').innerHTML=`
          <section class="notice" style="max-width:520px;margin:28px auto;text-align:center">
            <div style="font-size:42px;margin-bottom:12px" aria-hidden="true">🔐</div>
            <h2>Login Google Diperlukan</h2>
            <p>Masuk dengan akun Google untuk menggunakan ARKEJA FARM. Data pertanian hanya dapat dibuka setelah identitas akun Firebase terverifikasi.</p>
            <button class="btn" id="auth-required-signin" type="button" ${native?'':'disabled'} style="margin-top:12px">${native?'Masuk dengan Google':'Login tersedia melalui aplikasi Android'}</button>
            <p id="auth-required-status" class="tiny muted" role="status" aria-live="polite" style="margin-top:12px">${native?'Data lokal tetap tersimpan dan tidak dihapus saat logout.':'Silakan buka ARKEJA FARM melalui aplikasi Android.'}</p>
          </section>`;
        const loginButton=$('#auth-required-signin');
        if(loginButton&&native)loginButton.onclick=async()=>{
          loginButton.disabled=true;
          loginButton.textContent='Menghubungkan akun…';
          const status=$('#auth-required-status');
          try{
            const signedInUser=await window.ArkejaAuthSession.signIn();
            if(!signedInUser?.uid)throw new Error('Firebase belum mengembalikan identitas akun yang valid.');
            status.textContent='Login berhasil. Menyiapkan database akun…';
            location.reload();
          }catch(error){
            console.error('Login Google wajib gagal:',error);
            status.textContent='Login gagal: '+(error?.message||String(error))+'. Silakan coba kembali.';
            loginButton.disabled=false;
            loginButton.textContent='Coba Login Google Lagi';
          }
        };
        return;
      }
      if(accountMode){
        await openDBForAccount(user.uid);
        $('#main-nav').hidden=false;
      }else if(user?.uid&&await isAccountDatabaseReady(user.uid)){
        await openDBForAccount(user.uid);
      }else{
        await openDB();
      }
      // Migrasi LocalStorage lama hanya boleh berjalan pada mode lama.
      // Pada mode akun, sumber global tidak boleh otomatis disalin ke akun mana pun.
      let legacyMigrationBlocked=false;
      let legacyMigrationWarning='';
      if(!accountMode&&!getActiveAccountUid()){
        try{
          const migrationResult=await migrateLegacyLocalStorage();
          legacyMigrationBlocked=!!(migrationResult?.failed||migrationResult?.needsExplicitConversion);
          if(migrationResult?.failed)legacyMigrationWarning=migrationResult.error||'Konversi data lama gagal.';
          else if(migrationResult?.needsExplicitConversion)legacyMigrationWarning='Data lama menunggu konversi eksplisit. Sumber tetap dipertahankan.';
        }catch(migrationError){
          // Data rusak/tidak didukung tidak boleh menghentikan akses ke database
          // yang sudah ada, tetapi juga tidak boleh memicu seed data contoh.
          legacyMigrationBlocked=true;
          legacyMigrationWarning=String(migrationError?.message||migrationError);
          console.error('Migrasi data lama ditahan:',migrationError);
        }
      }
      // Jangan menyisipkan data contoh jika konversi data lama gagal/tertunda.
      // Data sumber tetap tersedia untuk konversi eksplisit atau percobaan ulang.
      if(!legacyMigrationBlocked) await seedIfEmpty();
      // Sinkronisasi notifikasi bersifat tambahan; kegagalannya tidak boleh
      // menghentikan inisialisasi modul utama atau membuat data tidak dapat diakses.
      if(window.ActivityNotifications){
        try { await ActivityNotifications.reconcile(); }
        catch(notificationError){
          console.warn('Sinkronisasi pengingat gagal; aplikasi tetap dijalankan:',notificationError);
        }
      }
      // Pilih musim aktif
      let active = Prefs.get('activeSeasonId', null);
      const availableSeasons=(await getAll('seasons')).filter(row=>row.status!=='diarsipkan'&&!row.archivedAt);
      if(active && !availableSeasons.some(row=>String(row.id)===String(active))) active=null;
      if(!active && availableSeasons.length){ active=availableSeasons[0].id; Prefs.set('activeSeasonId',active); }
      if(!active) Prefs.del('activeSeasonId');
      // Nav clicks
      $$('#main-nav button').forEach(b=>b.onclick = ()=> Router.go(b.dataset.page));
      await this.updateHeader();
      await Router.go('home');
      if(legacyMigrationBlocked)toast('Migrasi data lama ditahan: '+legacyMigrationWarning);
      if('serviceWorker' in navigator){
        try { await navigator.serviceWorker.register('sw.js'); } catch(e){ console.warn('SW:', e); }
      }
    } catch(err){
      console.error('Init error:', err);
      $('#view').innerHTML = `<div class="notice red-notice">Gagal inisialisasi: ${esc(err.message)}</div>`;
    }
  },

  async updateHeader(){
    const today = new Date().toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
    $('#todayLine').innerHTML = `<span class="date-icon" aria-hidden="true">▦</span> ${esc(today)}`;
    const allSeasons = await getAll('seasons');
    const seasons = allSeasons.filter(s=>s.status!=='diarsipkan'&&!s.archivedAt);
    let activeId = Prefs.get('activeSeasonId', null);
    if(!seasons.some(s=>String(s.id)===String(activeId))){activeId=seasons[0]?.id??null;if(activeId===null)Prefs.del('activeSeasonId');else Prefs.set('activeSeasonId',activeId);}
    const picker = $('#season-picker');
    if(seasons.length > 1){
      picker.innerHTML = `<div class="season-select-wrap"><select id="sp-select" aria-label="Pilih komoditas">${seasons.map(s=>`<option value="${s.id}" ${String(s.id)===String(activeId)?'selected':''}>${esc(s.commodityName||s.name)}</option>`).join('')}</select><svg class="season-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></div>`;
      $('#sp-select').onchange = async e => {const target=await getOne('seasons',e.target.value);if(!target||target.status==='diarsipkan'||target.archivedAt){toast('Musim arsip tidak dapat diaktifkan kembali.');await this.updateHeader();return;}Prefs.set('activeSeasonId',e.target.value);await this.updateHeader();await Router.render();};
    } else picker.innerHTML = '';
  },

  /* ============== HOME ============== */
  async renderHome(container, season){
    const s = season;
    const seasons = await getAll('seasons');
    const lands = await getAll('lands');
    const hst = s ? CropEngine.hstOf(s) : 0;
    const ageLabel = s ? CropEngine.ageLabel(s) : 'HST';
    const phase = s ? (await CropEngine.phaseForSeason(s, hst)).name : '—';
    const cropProfile = s ? await CropEngine.getSeasonProfile(s) : null;
    const cycleLabel = ({annual:'Semusim',perennial:'Tahunan / perennial',production:'Siklus produksi berulang'})[cropProfile?.cycleType||'annual'];
    const cycleDays = Math.max(1, num(cropProfile?.lifespanDays)||90);
    const progressPct = s ? Math.min(100, Math.max(0, hst / cycleDays * 100)) : 0;
    const estimatedHarvestDate = (() => {
      if(!s) return '';
      if(s.targetHarvest) return String(s.targetHarvest);
      if(!s.plantingDate) return '';
      const parts=String(s.plantingDate).split('-').map(Number);
      if(parts.length!==3 || parts.some(v=>!Number.isFinite(v))) return '';
      const date=new Date(parts[0],parts[1]-1,parts[2]);
      date.setDate(date.getDate()+cycleDays);
      return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
    })();
    const targetYieldValue = num(s?.targetYieldKg ?? s?.targetYield);
    const targetYieldLabel = targetYieldValue > 0
      ? (targetYieldValue >= 1000 ? fmtNum(targetYieldValue/1000,1)+' ton' : fmtNum(targetYieldValue,1)+' kg')
      : '';
    const acts = s ? await getByIndex('activities','seasonId', s.id) : [];
    const today = todayISO();
    const todayActs = acts.filter(a=>a.date === today && a.status !== 'selesai');
    // Jika tidak ada kegiatan hari ini, tampilkan semua kegiatan pada tanggal mendatang terdekat.
    const upcomingActs = todayActs.length ? [] : acts
      .filter(a=>a.date > today && a.status !== 'selesai')
      .sort((a,b)=>String(a.date).localeCompare(String(b.date)) || num(a.id)-num(b.id));
    const nextUpcomingDate = upcomingActs.length ? upcomingActs[0].date : null;
    const sameDayUpcomingActs = nextUpcomingDate
      ? upcomingActs.filter(a=>a.date === nextUpcomingDate)
      : [];
    const homeActs = todayActs.length ? todayActs : sameDayUpcomingActs;
    const showingUpcoming = !todayActs.length && sameDayUpcomingActs.length > 0;
    const lateActs = acts.filter(a=>a.status==='terlambat' || (a.date < today && a.status !== 'selesai'));
    const fin = s ? await Financial.summary(s.id) : null;
    const harvests = s ? await getByIndex('harvests','seasonId', s.id) : [];
    const totalKg = harvests.reduce((a,h)=>a+num(h.weightKg),0);
    const fertActs = acts.filter(a=>a.type==='Pemupukan');
    const fertDone = fertActs.filter(a=>a.status==='selesai').length;
    const mon = s ? await getByIndex('monitorings','seasonId', s.id) : [];
    const totalDeaths = mon.reduce((sum, record) => sum + Math.max(0, num(record.deaths)), 0);
    const initialPopulation = s ? (Number.isFinite(Number(s.initialPopulation)) && s.initialPopulation !== null ? Number(s.initialPopulation) : num(s.population) + totalDeaths) : 0;
    const activePopulation = s ? num(s.population) : 0;
    const survivalRate = initialPopulation > 0 ? Math.min(100, Math.max(0, activePopulation / initialPopulation * 100)) : null;
    const formatHomeActivityDetail = (a) => {
      const isSpray=a.type==='Penyemprotan'||a.appType==='Semprot'||!!a.sprayRecipeSnapshot||(Array.isArray(a.sprayRecipes)&&a.sprayRecipes.length>0);
      if(!isSpray&&a.type!=='Pemupukan') return '';
      const rows=isSpray?activitySprayRows(a):activityFertilizerRows(a,s?.population||0);
      const list=rows.length
        ? `<ul class="activity-material-list">${rows.map(item=>`<li class="activity-material-row"><span>${esc(item.name)}</span><strong>${isSpray?`${fmtNum(item.quantity,3)} ${esc(item.unit)}`:`${fmtNum(item.grams,2)} g`}</strong></li>`).join('')}</ul>`
        : (a.dose ? `<div class="activity-material-text">${esc(a.dose)}</div>` : '');
      const totalSprayGrams=isSpray?rows.filter(item=>String(item.unit).toLowerCase()==='g').reduce((sum,item)=>sum+Number(item.quantity||0),0):0;
      const total=totalSprayGrams>0?`<div class="activity-total-product">Total produk: <strong>${fmtNum(totalSprayGrams,2)} g</strong></div>`:'';
      const nestedWater=a.sprayRecipeSnapshot?.waterVolumeL??a.sprayRecipes?.[0]?.waterVolumeL??(Array.isArray(a.products)?a.products.find(product=>product?.sprayRecipeSnapshot?.waterVolumeL)?.sprayRecipeSnapshot.waterVolumeL:null);
      const rawWater=String(a.waterVolume||(nestedWater?`${fmtNum(nestedWater,2)} L`:'' )).replace(/^volume air\s*:?\s*/i,'').replace(/\s+air$/i,'').trim();
      const water=rawWater ? `<div class="activity-water"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3s6 6.2 6 11a6 6 0 1 1-12 0c0-4.8 6-11 6-11Z"/><path d="M9.5 15a2.5 2.5 0 0 0 2.5 2.5"/></svg><span>Volume air: ${esc(rawWater)}</span></div>` : '';
      return list+total+water;
    };
    const quickLinks = [
      {icon:'<path d="M3 12h3l2.2-6 4.1 12 2.2-7H21"/>',accent:'accent-blue',label:'Monitoring',route:'monitoring'},
      {icon:'<path d="M12 21V9m0 5c-5 0-7-3-7-7 5 0 7 3 7 7Zm0-3c0-5 3-7 7-7 0 5-2 7-7 7Z"/>',accent:'accent-green',label:'Panen',route:'harvest'},
      {icon:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 9h8M8 13h2m4 0h2M8 17h8"/>',accent:'accent-orange',label:'Keuangan',route:'financial'},
      {icon:'<path d="M12 8V4m-3 4 3-2 3 2M7 10l-3-2m13 2 3-2M7 14H3m18 0h-4M8 18l-2 3m10-3 2 3"/><ellipse cx="12" cy="14" rx="4" ry="5"/>',accent:'accent-red',label:'Hama & Penyakit',route:'pest'},
      {icon:'<path d="M12 3s6 6.2 6 11a6 6 0 1 1-12 0c0-4.8 6-11 6-11Z"/><path d="M9.5 15a2.5 2.5 0 0 0 2.5 2.5"/>',accent:'accent-cyan',label:'Irigasi',route:'irrigation'},
      {icon:'<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h7"/>',accent:'accent-teal',label:'Laporan',route:'reports'}
    ];
    container.innerHTML = `
      <section class="home-intro">
        <div><span class="home-eyebrow">PUSAT KENDALI PERTANIAN</span><p>Pantau kondisi dan kegiatan budidaya Anda.</p></div>
        <button class="btn small outline" data-go="season-form">＋ Musim</button>
      </section>
      ${s ? `
      <section class="season-card home-season">
        <div class="home-season-top">
          <span class="home-eyebrow">Musim Tanam Aktif</span>
          <span class="home-phase">${esc(phase)}</span>
          <span class="hstdot"><small>${esc(ageLabel)}</small>${hst}</span>
        </div>
        <div class="home-season-crop">
          ${cropPhoto(s.commodityName,'commodity-photo-home')}
          <div class="home-crop-identity">
            <h3>${esc(s.commodityName)}</h3>
            <p>${esc(s.varietyName||'Varietas belum diatur')} <span>·</span> ${esc(s.landName||'Lahan belum diatur')}</p>
            <div class="home-season-meta">
              <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5M5.5 9v11h13V9M9 20v-6h6v6"/></svg>${fmtNum(s.area)} m²</span>
              <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-4.4 7-11a7 7 0 1 0-14 0c0 6.6 7 11 7 11Z"/><circle cx="12" cy="10" r="2.2"/></svg>${esc(cycleLabel)}</span>
            </div>
          </div>
        </div>
        <div class="home-metrics home-population-metrics">
          <div class="metric"><span>Populasi awal</span><strong>${fmtNum(initialPopulation)} tanaman</strong></div>
          <div class="metric green">
            <span>Populasi aktif <b class="home-survival">${survivalRate===null?'—':fmtNum(survivalRate,1)+'%'}</b></span>
            <strong>${fmtNum(activePopulation)} tanaman</strong>
          </div>
        </div>
        <div class="home-progress-label"><span>Progres siklus</span><strong>${Math.round(progressPct)}% Selesai</strong></div>
        <div class="home-progress-track"><div class="home-progress-fill" style="width:${progressPct}%"><i></i></div></div>
        <div class="home-season-foot">
          <span><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>Tanam ${fmtDate(s.plantingDate)}</span>
          <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V4m0 1h13l-3 4 3 4H5"/></svg>Est. panen ${estimatedHarvestDate?fmtDate(estimatedHarvestDate):'—'}</span>
          ${targetYieldLabel?'<span class="home-yield-target">Target: '+esc(targetYieldLabel)+'</span>':''}
        </div>
      </section>
      <section class="home-section">
        <div class="section-head"><h3>Ringkasan Operasional</h3><span class="tag">MUSIM AKTIF</span></div>
        <div class="home-metrics">
          <div class="metric"><span>Jumlah lahan</span><strong>${lands.length}</strong></div>
          <div class="metric"><span>Musim tanam</span><strong>${seasons.length}</strong></div>
          <div class="metric"><span>Kegiatan hari ini</span><strong>${todayActs.length}</strong></div>
          <div class="metric ${lateActs.length?'orange':''}"><span>Kegiatan terlambat</span><strong>${lateActs.length}</strong></div>
        </div>
      </section>
      <section class="card home-card">
        <div class="section-head home-activity-section-head"><div class="home-activity-heading"><h3>Aktivitas</h3><span class="home-activity-status ${showingUpcoming?'upcoming':'today'}">${showingUpcoming?'Akan datang':'Hari ini'}</span></div><button class="btn small outline" data-go="activity">Semua</button></div>
        ${homeActs.length ? homeActs.map(a=>`
          <div class="task home-task">
            <div class="home-task-head">
              <div class="task-main">
                <strong>${esc(a.title)}</strong>
                <small class="home-task-subtitle"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 4C10 4 5 8 5 14a6 6 0 0 0 6 6c6 0 9-6 9-16Z"/><path d="M4 21c3-5 7-8 12-11"/></svg>${esc(a.type)} · ${showingUpcoming?fmtDate(a.date):ageLabel+' '+fmtNum(a.hst)}</small>
              </div>
              <span class="badge ${showingUpcoming?'hariini':(a.status==='terlambat'?'terlambat':'hariini')}">${showingUpcoming?'Akan datang':(a.status==='terlambat'?'Terlambat':'Hari ini')}</span>
            </div>
            ${formatHomeActivityDetail(a)}
            <div class="home-task-actions" style="display:flex;justify-content:flex-end;margin-top:10px">
              <button type="button" class="btn small" data-home-realize="${esc(a.id)}">Realisasi</button>
            </div>
          </div>`).join('') : '<div class="home-empty"><span>✓</span><div><strong>Belum ada agenda hari ini</strong><small>Jadwal kegiatan berikutnya yang belum direalisasi akan muncul di sini.</small></div></div>'}
      </section>
      <section class="home-section">
        <div class="section-head"><h3>Progres Pemupukan</h3><button class="text-link" data-go="activity">Lihat jadwal</button></div>
        <div class="card home-fertilizer">
          <div class="home-fert-number"><strong>${fertDone}</strong><span> dari ${fertActs.length} kegiatan selesai</span></div>
          <div class="progress"><div style="width:${fertActs.length?fertDone/fertActs.length*100:0}%"></div></div>
          <div class="home-fert-foot"><span>Belum realisasi</span><strong>${fertActs.length-fertDone}</strong></div>
        </div>
      </section>
      <section class="home-section">
        <div class="section-head"><h3>Produksi & Keuangan</h3><button class="text-link" data-go="financial">Detail keuangan</button></div>
        <div class="home-metrics home-business-metrics">
          <div class="metric green"><span>Total hasil panen</span><strong>${fmtNum(totalKg,1)} kg</strong></div>
          <div class="metric orange"><span>Total biaya</span><strong>${rupiah(fin?.totalCost)}</strong></div>
          <div class="metric green"><span>Estimasi laba</span><strong>${rupiah(fin?.profit)}</strong></div>
          <div class="metric"><span>Catatan monitoring</span><strong>${mon.length}</strong></div>
        </div>
      </section>
      ` : `
      <section class="card home-no-season">
        <div class="emoji">🌱</div><span class="home-eyebrow">MULAI BUDIDAYA</span>
        <h3>Belum ada musim tanam aktif</h3>
        <p>Tambahkan lahan dan musim tanam untuk mulai menggunakan dashboard pertanian.</p>
        <button class="btn" data-go="season-form">＋ Buat Musim Tanam</button>
        <button class="btn secondary" data-go="cultivation">Kelola Lahan</button>
      </section>
      <section class="home-section">
        <div class="home-metrics">
          <div class="metric"><span>Jumlah lahan</span><strong>${lands.length}</strong></div>
          <div class="metric"><span>Musim tanam</span><strong>${seasons.length}</strong></div>
        </div>
      </section>
      `}
      <section class="home-section home-quick-section">
        <div class="section-head"><div><h3>Akses Cepat</h3><small class="muted">Buka modul yang sering digunakan</small></div></div>
        <div class="home-quick-grid">${quickLinks.map(item=>`
          <button class="home-quick-link ${item.accent}" data-go="${item.route}"><span class="menu-icon"><svg viewBox="0 0 24 24" aria-hidden="true">${item.icon}</svg></span><strong>${item.label}</strong><i aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></i></button>
        `).join('')}</div>
      </section>
      <footer>ARKEJA FARM · Open, Telaten, Titen, Bakale Panen</footer>`;
    container.querySelectorAll('[data-go]').forEach(b=>b.onclick = ()=> Router.go(b.dataset.go));
    container.querySelectorAll('[data-home-realize]').forEach(button=>{
      button.onclick = async()=>{ await this.realizeActivity(button.dataset.homeRealize,s); };
    });
  },

  /* ============== CULTIVATION ============== */
  async renderCultivation(container, season){
    const lands = await getAll('lands');
    // Daftar Budidaya hanya menampilkan musim yang masih aktif/non-arsip.
    // Data arsip tetap tersedia melalui halaman Riwayat Musim Tanam.
    const seasons = (await getAll('seasons')).filter(s=>s.status!=='diarsipkan'&&!s.archivedAt);
    container.innerHTML = `
      <h2 class="page-title">Budidaya</h2>
      <p class="subtitle">Lahan, musim tanam, monitoring, irigasi, panen, keuangan, inventory.</p>
      <div class="card cultivation-card">
        <div class="section-head cultivation-section-head"><h3>Lahan</h3><button class="btn small cultivation-add" id="land-add">+ Lahan</button></div>
        ${lands.length ? `
          <div class="land-list-compact" id="land-list-compact">
            ${lands.map((l,index)=>`
              <div class="list-row cultivation-row land-compact-row ${index>=2?'land-row-hidden':''}">
                <div class="land-info">
                  <strong>${esc(l.name)}</strong>
                  <div class="land-meta">
                    <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5v14M4 8h16M20 5v14M8 5v6m8-6v6"/></svg>${fmtNum(l.area)} m²</span>
                    <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 18 6-8 4 5 3-4 5 7H3Z"/><path d="M5 20h14"/></svg>${esc(l.soilType||'—')}</span>
                    <span class="land-ph"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3s6 6 6 11a6 6 0 1 1-12 0c0-5 6-11 6-11Z"/></svg>pH <b>${esc(l.ph||'—')}</b></span>
                  </div>
                </div>
                <div class="land-actions">
                  <button class="btn small cultivation-start" data-land-season="${l.id}">Mulai Musim</button>
                  <details class="land-action-menu"><summary aria-label="Aksi lahan" title="Aksi lahan">⋮</summary><div class="land-action-popover"><button type="button" class="cultivation-delete" data-del-land="${l.id}" aria-label="Hapus lahan ${esc(l.name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 11v5m4-5v5"/></svg>Hapus lahan</button></div></details>
                </div>
              </div>`).join('')}
          </div>
          ${lands.length>2?'<button type="button" class="btn small outline land-toggle" id="land-toggle">Lihat Semua ('+lands.length+')</button>':''}
        ` : '<div class="empty">Belum ada lahan.</div>'}
      </div>
      <div class="card cultivation-card">
        <div class="section-head cultivation-section-head"><h3>Musim Tanam</h3><button class="btn small cultivation-add" id="season-add">+ Musim</button></div>
        ${seasons.length ? seasons.map(s=>`
          <div class="list-row cultivation-row season-cultivation-row">
            <div class="season-cultivation-main">
              <span class="season-thumb">${cropPhoto(s.commodityName,'cultivation-crop-photo')}</span>
              <div class="season-card-info">
                <strong>${esc(s.commodityName)}</strong>
                <div class="season-meta">
                  <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z"/><circle cx="12" cy="9" r="2.3"/></svg>${esc(s.landName)}</span>                  <span><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/></svg>Tanam ${fmtDate(s.plantingDate)}</span>
                  <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21c-5-3-7-7-5-11 2-4 7-5 11-3-1 5-2 10-6 14Z"/><path d="M8 16c2-2 4-4 8-7"/></svg>${esc(s.varietyName||'Varietas belum diatur')}</span>
                  <span class="season-population"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21V9m0 5c-5 0-7-3-7-7 5 0 7 3 7 7Zm0-3c0-5 3-7 7-7 0 5-2 7-7 7Z"/></svg>Populasi <b>${fmtNum(s.population||0)}</b></span>
                </div>
              </div>
            </div>
            <div class="season-card-actions">
              ${s.status==='diarsipkan'||s.archivedAt?'<span class="season-active-badge">Arsip</span>':(String(s.id)===String(Prefs.get('activeSeasonId'))?'<span class="season-active-badge"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>Aktif</span>':`<button class="btn small outline" data-activate="${s.id}">Pilih</button>`)}
              <details class="land-action-menu season-action-menu"><summary aria-label="Aksi musim tanam" title="Aksi musim tanam">⋮</summary><div class="land-action-popover">
                ${s.status==='diarsipkan'||s.archivedAt?'':`<button type="button" class="season-finish-action" data-archive-season="${s.id}">✓ Akhiri Musim</button>`}
                <button type="button" class="cultivation-delete" data-del-season="${s.id}" aria-label="Hapus musim ${esc(s.commodityName||s.name||'')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l-1-13M10 11v5m4-5v5"/></svg>Hapus Musim</button></div></details>
            </div>
          </div>`).join('') : '<div class="empty">Belum ada musim tanam aktif. Musim yang telah diakhiri dapat dilihat melalui Riwayat Musim Tanam.</div>'}
      </div>
      <div class="card cultivation-card">
        <div class="section-head cultivation-section-head"><h3>Riwayat Musim Tanam</h3><button class="btn small outline" data-go="season-history">Buka Arsip</button></div>
        <p class="tiny muted">Musim yang diakhiri tersimpan sebagai arsip permanen baca-saja.</p>
      </div>
      <div class="card cultivation-card">
        <div class="section-head cultivation-section-head"><h3>Menu Budidaya</h3></div>
        <div class="cultivation-menu-grid">
          <button class="cultivation-menu-item accent-blue" data-go="monitoring"><span class="menu-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h3l2.2-6 4.1 12 2.2-7H21"/></svg></span><strong>Monitoring</strong></button>
          <button class="cultivation-menu-item accent-cyan" data-go="irrigation"><span class="menu-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3s6 6.2 6 11a6 6 0 1 1-12 0c0-4.8 6-11 6-11Z"/><path d="M9.5 15a2.5 2.5 0 0 0 2.5 2.5"/></svg></span><strong>Irigasi</strong></button>
          <button class="cultivation-menu-item accent-red" data-go="pest"><span class="menu-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8V4m-3 4 3-2 3 2M7 10l-3-2m13 2 3-2M7 14H3m18 0h-4M8 18l-2 3m10-3 2 3"/><ellipse cx="12" cy="14" rx="4" ry="5"/></svg></span><strong>Hama/Penyakit</strong></button>
          <button class="cultivation-menu-item accent-green" data-go="harvest"><span class="menu-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21V9m0 5c-5 0-7-3-7-7 5 0 7 3 7 7Zm0-3c0-5 3-7 7-7 0 5-2 7-7 7Z"/></svg></span><strong>Panen</strong></button>
          <button class="cultivation-menu-item accent-orange" data-go="financial"><span class="menu-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 9h8M8 13h2m4 0h2M8 17h8"/></svg></span><strong>Keuangan</strong></button>
          <button class="cultivation-menu-item accent-violet" data-go="inventory"><span class="menu-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 8 8-4 8 4-8 4-8-4Z"/><path d="M4 8v9l8 4 8-4V8M12 12v9"/></svg></span><strong>Inventory</strong></button>
          <button class="cultivation-menu-item accent-teal" data-go="reports"><span class="menu-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h7"/></svg></span><strong>Laporan</strong></button>
          <button class="cultivation-menu-item accent-lime" data-go="sop"><span class="menu-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v17H7zM10 8h4M10 12h4M10 16h4"/><path d="m4 7 1 1 2-2"/></svg></span><strong>SOP</strong></button>
        </div>
      </div>
      ${season ? `<div class="card cultivation-active-summary">
        <div class="cultivation-summary-head"><div><small>MUSIM TANAM AKTIF</small><h3>${esc(season.commodityName)}</h3><span>${esc(season.varietyName||'Varietas belum diatur')}</span></div><strong class="cultivation-hst-badge">${esc(CropEngine.ageLabel(season))}<b>${CropEngine.hstOf(season)}</b></strong></div>
        <div class="cultivation-summary-grid">
          <div><small>Komoditas</small><strong>${esc(season.commodityName)}</strong></div>
          <div><small>Varietas</small><strong>${esc(season.varietyName||'—')}</strong></div>
          <div><small>Luas lahan</small><strong>${fmtNum(season.area)} m²</strong></div>
          <div><small>Populasi</small><strong>${fmtNum(season.population||0)} tanaman</strong></div>
        </div>
      </div>` : ''}
      <footer>Pilih musim aktif untuk modul analisis yang akurat.</footer>`;
    container.querySelectorAll('[data-go]').forEach(b=>b.onclick = ()=> Router.go(b.dataset.go));
    container.querySelectorAll('[data-activate]').forEach(b=>b.onclick = async()=>{
      const target=await getOne('seasons',b.dataset.activate);
      if(!target||target.status==='diarsipkan'||target.archivedAt) return toast('Musim arsip tidak dapat diaktifkan kembali.');
      Prefs.set('activeSeasonId', b.dataset.activate); App.updateHeader(); Router.render(); toast('Musim aktif diganti');
    });
    container.querySelectorAll('[data-archive-season]').forEach(b=>b.onclick=event=>{event.preventDefault();event.stopPropagation();b.closest('details')?.removeAttribute('open');App.finishSeason(b.dataset.archiveSeason);});

    // Semua tombol pengelolaan lahan dan musim dipasang setelah daftar dirender.
    const landToggle=container.querySelector('#land-toggle');
    if(landToggle) landToggle.onclick=()=>{
      const list=container.querySelector('#land-list-compact');
      const expanded=list.classList.toggle('is-expanded');
      landToggle.textContent=expanded?'Tampilkan Lebih Sedikit':'Lihat Semua ('+lands.length+')';
    };
    const addLand = container.querySelector('#land-add');
    if(addLand) addLand.onclick = () => App.landForm(container, true);
    const addSeason = container.querySelector('#season-add');
    if(addSeason) addSeason.onclick = () => App.seasonForm(container);
    container.querySelectorAll('[data-land-season]').forEach(btn => {
      btn.onclick = () => App.seasonForm(container, btn.dataset.landSeason);
    });
    container.querySelectorAll('[data-del-land]').forEach(btn=>{
      btn.onclick = event => {
        event.preventDefault();
        event.stopPropagation();
        const id = btn.dataset.delLand;
        if(id !== undefined && id !== '') App.deleteLand(id);
      };
    });
    container.querySelectorAll('[data-del-season]').forEach(btn=>{
      btn.onclick = event => {
        event.preventDefault();
        event.stopPropagation();
        const id = btn.dataset.delSeason;
        if(id !== undefined && id !== '') App.deleteSeason(id);
      };
    });
  },

  async deleteLand(landId){
    try{
      const land = (await getAll('lands')).find(row => String(row.id) === String(landId));
      if(!land) throw new Error('Data lahan tidak ditemukan.');
      const linked = (await getAll('seasons')).filter(row => String(row.landId) === String(land.id));
      const archivedLinked=linked.filter(row=>row.status==='diarsipkan'||row.archivedAt);
      if(archivedLinked.length) throw new Error('Lahan masih memiliki '+archivedLinked.length+' arsip musim tanam. Hapus arsip tersebut secara terpisah dari menu Riwayat Musim Tanam sebelum menghapus lahan.');
      const seasonNames = linked.map(row => row.name || row.commodityName || 'Tanpa nama').join(', ');
      const detail = linked.length
        ? ` Lahan ini memiliki ${linked.length} musim (${seasonNames}). Seluruh musim dan catatan budidaya yang terkait akan ikut dihapus.`
        : ' Lahan ini belum memiliki musim tanam.';
      confirmDialog(`Hapus lahan "${land.name}"?${detail} Penghapusan permanen dan tidak dapat dibatalkan.`, async ()=>{
        try{
          const result = await deleteLandCascade(land.id);
          if(window.ActivityNotifications) await ActivityNotifications.reconcile();
          const activeId = Prefs.get('activeSeasonId', null);
          const remaining = (await getAll('seasons')).filter(row=>row.status!=='diarsipkan'&&!row.archivedAt);
          const activeStillExists = activeId !== null && remaining.some(row => String(row.id) === String(activeId));
          if(!activeStillExists) {
            if(remaining.length) Prefs.set('activeSeasonId', remaining[0].id);
            else Prefs.del('activeSeasonId');
          }
          toast(`Lahan dihapus. ${result.deletedSeasons} musim dan seluruh catatan terkait ikut dihapus.`);
          await App.updateHeader();
          await Router.render();
        }catch(err){ console.error(err); toast('Gagal menghapus lahan: '+(err.message||err)); }
      });
    }catch(err){ console.error(err); toast('Gagal memeriksa lahan: '+(err.message||err)); }
  },

  async finishSeason(seasonId){
    const season=await getOne('seasons',seasonId);
    if(!season) return toast('Musim tanam tidak ditemukan.');
    if(season.status==='diarsipkan'||season.archivedAt) return toast('Musim ini sudah diarsipkan.');
    confirmDialog(`Akhiri musim tanam "${season.name||season.commodityName||'Tanpa nama'}"? Setelah diarsipkan, seluruh data menjadi baca-saja dan musim tidak dapat diaktifkan kembali. Anda tetap dapat melihat atau menghapus arsip.`,async()=>{
      try{
        await archiveSeason(season.id);
        if(String(Prefs.get('activeSeasonId',null))===String(season.id)){
          const remaining=(await getAll('seasons')).filter(row=>row.status!=='diarsipkan'&&!row.archivedAt);
          if(remaining.length) Prefs.set('activeSeasonId',remaining[0].id); else Prefs.del('activeSeasonId');
        }
        if(window.ActivityNotifications) await ActivityNotifications.reconcile();
        toast('Musim berhasil diarsipkan sebagai baca-saja.');
        await App.updateHeader(); await Router.render();
      }catch(error){console.error(error);toast(error.message||'Gagal mengarsipkan musim.');}
    });
  },

  async deleteSeason(seasonId){
    try{
      const season = (await getAll('seasons')).find(row => String(row.id) === String(seasonId));
      if(!season) throw new Error('Data musim tanam tidak ditemukan.');
      confirmDialog(`Hapus musim tanam "${season.name || season.commodityName || 'Tanpa nama'}" beserta seluruh catatan aktivitas, monitoring, OPT, irigasi, panen, biaya, pendapatan, transaksi stok, dan riwayat nutrisi yang terhubung? Penghapusan permanen.`, async ()=>{
        try{
          await deleteSeasonCascade(season.id);
          if(window.ActivityNotifications) await ActivityNotifications.reconcile();
          if(String(Prefs.get('activeSeasonId', null)) === String(season.id)) {
            const remaining = (await getAll('seasons')).filter(row=>row.status!=='diarsipkan'&&!row.archivedAt);
            if(remaining.length) Prefs.set('activeSeasonId', remaining[0].id);
            else Prefs.del('activeSeasonId');
          }
          toast('Musim tanam dan seluruh catatan terkait berhasil dihapus');
          await App.updateHeader();
          if(Router.current==='season-history') await Router.go('season-history');
          else await Router.render();
        }catch(err){ console.error(err); toast('Penghapusan musim gagal: '+(err.message||err)); }
      });
    }catch(err){ console.error(err); toast('Gagal memeriksa musim: '+(err.message||err)); }
  },

  async landForm(container, fromCultivation){
    modal('Tambah Lahan', `
      <div class="field"><label>Nama lahan</label><input id="l-name"></div>
      <div class="field-row">
        <div class="field"><label>Luas (m²)</label><input id="l-area" type="number" value="1000"></div>
        <div class="field"><label>Jenis tanah</label><input id="l-soil" placeholder="Lempung berpasir"></div>
      </div>
      <div class="field-row">
        <div class="field"><label>pH tanah</label><input id="l-ph" type="number" step="0.1" value="6.5"></div>
        <div class="field"><label>EC tanah</label><input id="l-ec" type="number" step="0.01" value="0.8"></div>
      </div>
      <div class="field-row">
        <div class="field"><label>Drainase</label><select id="l-drain"><option>Baik</option><option>Cukup</option><option>Buruk</option></select></div>
        <div class="field"><label>Sumber air</label><input id="l-water" placeholder="Sumur"></div>
      </div>
      <div class="field-row">
        <div class="field"><label>TDS air (ppm)</label><input id="l-tds" type="number" value="400"></div>
        <div class="field"><label>Sistem irigasi</label><select id="l-irr"><option>Fertigasi</option><option>Tetes</option><option>Siram manual</option><option>Genangan</option></select></div>
      </div>
      <div class="field"><label>Foto lahan</label><input id="l-photo" type="file" accept="image/*"><img id="l-preview" class="upload-preview"></div>
      <button class="btn" id="l-save">Simpan</button>`, (b,close)=>{
        const saveButton = b.querySelector('#l-save');
        b.querySelector('#l-photo').onchange = async e=>{
          try{
            const u = await imageToDataURL(e.target.files[0], 900);
            if(u){ const preview=b.querySelector('#l-preview'); preview.src=u; preview.style.display='block'; }
          }catch(error){ console.error(error); toast('Foto lahan gagal diproses.'); }
        };
        saveButton.onclick = async ()=>{
          if(saveButton.disabled) return;
          const name = b.querySelector('#l-name').value.trim();
          const area = Number(b.querySelector('#l-area').value);
          if(!name){ toast('Nama lahan wajib diisi.'); b.querySelector('#l-name').focus(); return; }
          if(!Number.isFinite(area) || area <= 0){ toast('Luas lahan harus lebih dari 0 m².'); b.querySelector('#l-area').focus(); return; }
          saveButton.disabled = true;
          try{
            const photo = b.querySelector('#l-preview').style.display==='block' ? b.querySelector('#l-preview').src : '';
            await put('lands', { id:uid('land'), name, area, soilType:b.querySelector('#l-soil').value,
              ph:num(b.querySelector('#l-ph').value), ec:num(b.querySelector('#l-ec').value),
              drainage:b.querySelector('#l-drain').value, waterSource:b.querySelector('#l-water').value,
              waterTds:num(b.querySelector('#l-tds').value), irrigationSystem:b.querySelector('#l-irr').value, photo });
            close(); toast('Lahan berhasil disimpan');
            await App.updateHeader(); await Router.render();
          }catch(error){
            console.error('Simpan lahan gagal:', error);
            toast('Lahan gagal disimpan: '+(error.message||error));
            saveButton.disabled = false;
          }
        };
      });
  },

  async seasonForm(container, landId){
    const lands = await getAll('lands');
    const coms = await getAll('commodities');
    if(!lands.length){
      container.innerHTML = `<div class="notice">Belum ada lahan. Tambahkan lahan terlebih dahulu.</div>
        <button class="btn" id="go-land">+ Tambah Lahan</button>`;
      $('#go-land').onclick = ()=> App.landForm(container, true); return;
    }
    if(!coms.length){
      container.innerHTML = `<div class="notice">Belum ada data komoditas. Tambahkan komoditas terlebih dahulu melalui Setelan.</div>`;
      return;
    }
    modal('Mulai Musim Tanam', `
      <div class="field"><label>Nama musim</label><input id="s-name" value="Musim ${new Date().getMonth()+1}/${new Date().getFullYear()}"></div>
      <div class="field"><label>Lahan</label><select id="s-land">${lands.map(l=>`<option value="${l.id}" ${String(l.id)===String(landId)?'selected':''}>${esc(l.name)} · ${fmtNum(l.area)} m²</option>`).join('')}</select></div>
      <div class="field"><label>Komoditas</label><select id="s-com">${coms.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></div>
      <div class="field"><label>Varietas</label><select id="s-var"><option value="">— Pilih nanti —</option></select></div>
      <div class="field-row">
        <div class="field"><label>Tanggal semai</label><input id="s-seed" type="date"></div>
        <div class="field"><label>Tanggal tanam</label><input id="s-plant" type="date" value="${todayISO()}"></div>
      </div>
      <div class="field-row">
        <div class="field"><label>Pindah tanam</label><input id="s-trans" type="date"></div>
        <div class="field"><label>Populasi tanaman</label><input id="s-pop" type="number" min="1" step="1" value="1000"></div>
      </div>
      <div class="field" id="s-cycle-wrap"><label>Tanggal awal siklus / pemangkasan</label><input id="s-cycle-start" type="date"><small class="muted">Isi tanggal awal siklus agar HST mengikuti pemangkasan atau awal produksi.</small></div>
      <p class="tiny muted" id="s-age-help">Dasar HST mengikuti profil komoditas.</p>
      <div class="field-row">
        <div class="field"><label>Jarak tanam</label><input id="s-sp" value="40x40 cm"></div>
        <div class="field"><label>Luas efektif (m²)</label><input id="s-eff" type="number" value="800"></div>
      </div>
      <div class="field-row">
        <div class="field"><label>Target panen</label><input id="s-target" value="3.5 kg/tanaman"></div>
        <div class="field"><label>Cuaca</label><select id="s-weather"><option>Kemarau</option><option>Penghujan</option><option>Pancaroba</option></select></div>
      </div>
      <div class="field"><label>Metode budidaya</label><input id="s-method" value="Bedengan + fertigasi"></div>
      <div class="field"><label>SOP (opsional)</label><select id="s-sop"><option value="">— Belum pilih —</option></select></div>
      <button class="btn" id="s-save">Simpan</button>`, async (b,close)=>{
        const allVars = await getAll('varieties');
        const allSops = (await getAll('sops')).filter(s=>s.isTemplate!==true);
        const updateSops = ()=>{
          const comId = b.querySelector('#s-com').value;
          const varId = b.querySelector('#s-var').value;
          const eligible = allSops.filter(s =>
            (!s.commodityId || String(s.commodityId)===String(comId)) &&
            (!s.varietyId || (varId && String(s.varietyId)===String(varId)))
          );
          b.querySelector('#s-sop').innerHTML = '<option value="">— Belum pilih —</option>' +
            eligible.map(s=>`<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
        };
        const updateVars = ()=>{
          const comId = b.querySelector('#s-com').value;
          const selectedProfile=coms.find(c=>String(c.id)===String(comId));
          const ageBasis=selectedProfile?.ageBasis==='cycleStartDate'?'cycleStartDate':'plantingDate';
          b.querySelector('#s-cycle-wrap').style.display=ageBasis==='cycleStartDate'?'block':'none';
          b.querySelector('#s-age-help').textContent=ageBasis==='cycleStartDate'?'HSP dihitung dari tanggal awal siklus/pemangkasan. Tanggal tersebut wajib diisi.':'HST dihitung dari tanggal tanam.';
          b.querySelector('#s-var').innerHTML = '<option value="">— Pilih —</option>' +
            allVars.filter(v=>String(v.commodityId)===String(comId)).map(v=>`<option value="${esc(v.id)}">${esc(v.name)}</option>`).join('');
          updateSops();
        };
        updateVars();
        b.querySelector('#s-com').onchange = updateVars;
        b.querySelector('#s-var').onchange = updateSops;
        b.querySelector('#s-save').onclick = async ()=>{
          const land = lands.find(l=>String(l.id)===String(b.querySelector('#s-land').value));
          const com = coms.find(c=>String(c.id)===String(b.querySelector('#s-com').value));
          const varId = b.querySelector('#s-var').value;
          const varObj = allVars.find(v=>String(v.id)===String(varId));
          const sopId = b.querySelector('#s-sop').value || null;
          if(!land || !com){ toast('Pilih lahan dan komoditas yang valid.'); return; }
          if(varObj && String(varObj.commodityId)!==String(com.id)){toast('Varietas tidak sesuai dengan komoditas yang dipilih.');return;}
          const plantingDate = b.querySelector('#s-plant').value;
          const seedDate=b.querySelector('#s-seed').value, transplantDate=b.querySelector('#s-trans').value;
          const cycleStartDate=b.querySelector('#s-cycle-start').value;
          const population=Number(b.querySelector('#s-pop').value), effectiveArea=Number(b.querySelector('#s-eff').value);
          const validDate=v=>{if(!v)return true;if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const [y,m,d]=v.split('-').map(Number);const dt=new Date(y,m-1,d);return dt.getFullYear()===y&&dt.getMonth()===m-1&&dt.getDate()===d;};
          if(!plantingDate || !validDate(plantingDate) || !validDate(seedDate) || !validDate(transplantDate) || !validDate(cycleStartDate)){toast('Tanggal tanam wajib diisi dengan tanggal yang valid.');return;}
          if(seedDate && seedDate>plantingDate){toast('Tanggal semai tidak boleh setelah tanggal tanam.');return;}
          if(transplantDate && transplantDate<plantingDate){toast('Tanggal pindah tanam tidak boleh sebelum tanggal tanam.');return;}
          if(!Number.isInteger(population) || population<1){toast('Populasi harus bilangan bulat minimal 1 tanaman.');return;}
          if(!Number.isFinite(effectiveArea) || effectiveArea<=0 || effectiveArea>Number(land.area)){toast('Luas efektif harus lebih dari 0 dan tidak boleh melebihi luas lahan.');return;}
          if(cycleStartDate && cycleStartDate>todayISO()){toast('Tanggal awal siklus tidak boleh di masa depan.');return;}
          if(cycleStartDate && cycleStartDate<plantingDate){toast('Tanggal awal siklus tidak boleh sebelum tanggal tanam musim ini.');return;}
          if(!Number.isFinite(Number(land.area)) || Number(land.area)<=0){toast('Luas lahan belum valid. Perbaiki data lahan terlebih dahulu.');return;}
          const profile=await getOne('commodities',com.id);
          if((profile?.ageBasis||'plantingDate')==='cycleStartDate' && !cycleStartDate){toast('Profil komoditas menggunakan awal siklus/pemangkasan. Isi tanggal awal siklus.');return;}
          
          const ageBasis=profile?.ageBasis==='cycleStartDate'?'cycleStartDate':'plantingDate';
          const ageStartDate=ageBasis==='cycleStartDate'?(cycleStartDate||plantingDate):(ageBasis==='transplantDate'?(transplantDate||plantingDate):plantingDate);
          const s = {
            id:uid('season'), name:b.querySelector('#s-name').value.trim(),
            landId:land.id, landName:land.name, area:Number(land.area),
            commodityId:com.id, commodityName:com.name,
            varietyId:varObj?.id||null, varietyName:varObj?.name||'',
            plantingDate, seedDate, transplantDate, cycleStartDate, ageStartDate, ageBasis,
            cropProfileSnapshot:{cycleType:profile?.cycleType||'annual',ageBasis,lifespanDays:profile?.lifespanDays||90,yieldUnit:profile?.yieldUnit||'kg',cultivationSystem:profile?.cultivationSystem||'',phases:clone(profile?.phases||CropEngine.defaultPhases(profile?.lifespanDays||90))},
            population, initialPopulation:population, plantSpacing:b.querySelector('#s-sp').value,
            effectiveArea, targetHarvest:b.querySelector('#s-target').value,
            weather:b.querySelector('#s-weather').value, cultivationMethod:b.querySelector('#s-method').value,
            sopId, status:'aktif', createdAt:todayISO()
          };
          const saveButton = b.querySelector('#s-save');
          if(saveButton.disabled) return;
          saveButton.disabled = true;
          try{
            await put('seasons', s);
            Prefs.set('activeSeasonId', s.id);
            let scheduleMessage = '';
            if(sopId){
              try{
                const added = await SopEngine.generateSchedule(s.id, sopId);
                scheduleMessage = ` + ${added.length} jadwal dari SOP`;
              }catch(scheduleError){
                console.error('Musim tersimpan tetapi pembuatan jadwal SOP gagal:', scheduleError);
                scheduleMessage = ' (musim tersimpan, tetapi jadwal SOP gagal dibuat)';
              }
            }
            close(); toast('Musim tanam berhasil disimpan'+scheduleMessage);
            await App.updateHeader(); await Router.render();
          }catch(error){
            console.error('Simpan musim gagal:', error);
            toast('Musim tanam gagal disimpan: '+(error.message||error));
            saveButton.disabled = false;
          }
        };
      });
  },

  /* ============== NUTRITION ============== */
  async renderNutrition(container, season){
    container.innerHTML = `
      <h2 class="page-title">Nutrisi & Pemupukan</h2>
      <p class="subtitle">Perhitungan PPM, formulasi multi-produk, AB Mix Pro, dan resep campuran.</p>
      <details class="nutrition-help">
        <summary><span aria-hidden="true">ⓘ</span><strong>Petunjuk penggunaan</strong></summary>
        <div class="nutrition-help-body">
          <p><strong>PPM:</strong> pilih pupuk dari Master Data, masukkan berat tiap produk dan volume air, lalu tekan Hitung Total PPM.</p>
          <p><strong>Multi-Produk:</strong> pilih produk yang tersedia dan ikuti target unsur serta petunjuk hasil formulasi.</p>
          <p><strong>AB Mix Pro:</strong> isi komposisi dan target sesuai label bahan. Simpan stok A dan B secara terpisah; jangan mencampur larutan stok pekat secara langsung.</p>
          <p><strong>Campuran:</strong> gunakan resep untuk mengatur rasio bahan dan kebutuhan air per fase. Periksa kompatibilitas sebelum aplikasi.</p>
          <p><strong>Riwayat:</strong> buka tab Riwayat untuk melihat atau menghapus catatan perhitungan yang tersimpan.</p>
          <p class="tiny muted">Hasil perhitungan merupakan estimasi teoritis. Sesuaikan dengan label produk dan verifikasi EC/pH larutan sebelum digunakan.</p>
        </div>
      </details>
      <div class="tabs" role="tablist" aria-label="Menu Nutrisi dan Pemupukan">
        <button type="button" data-tab="ppm" class="active">PPM Pupuk</button>
        <button type="button" data-tab="ppm-zpt">PPM ZPT</button>
        <button type="button" data-tab="multi">Multi-Produk</button>
        <button type="button" data-tab="abmixpro">AB Mix Pro</button>
        <button type="button" data-tab="campuran">Campuran</button>
        <button type="button" data-tab="history">Riwayat</button>
      </div>
      <div id="nut-content"></div>`;
    const show = async (tab)=>{
      container.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('active', x.dataset.tab===tab));
      const el = container.querySelector('#nut-content');
      if(!el) return;
      if(tab==='ppm') await App.renderPpm(el, season);
      else if(tab==='ppm-zpt') await App.renderZptPpm(el, season);
      else if(tab==='multi') await AdvancedNutrition.renderMultiProduct(el, season);
      else if(tab==='abmixpro') await AdvancedNutrition.renderABMix(el, season);
      else if(tab==='campuran') await MixedFertilizer.render(el, season);
      else if(tab==='history') await App.renderNutHistory(el, season);
    };
    container.querySelectorAll('[data-tab]').forEach(b=>b.onclick = ()=>show(b.dataset.tab));
    await show('ppm');
  },

  async renderPpm(container, season){
    const ferts = await getAll('fertilizers');
    let rowCounter = 0;
    const productOptions = () => `<option value="">— Pilih produk pupuk —</option>${ferts.map(f=>`<option value="${esc(f.id)}">${esc(f.name)}</option>`).join('')}`;
    const addRow = (values={}) => {
      const id = ++rowCounter;
      const row = document.createElement('div');
      row.className = 'field-row ppm-product-row';
      row.dataset.ppmRow = String(id);
      row.style.cssText = 'align-items:end; gap:8px; margin-bottom:8px';
      row.innerHTML = `
        <div class="field" style="flex:2"><label>Produk pupuk</label><select data-ppm-product data-fertilizer-picker>${productOptions()}</select></div>
        <div class="field" style="flex:1"><label>Berat</label><div class="nutrition-input-unit"><input data-ppm-grams type="number" min="0.01" step="0.01" value="${values.grams ?? 5}"><span>g</span></div></div>
        <button type="button" class="btn small nutrition-trash" data-ppm-remove aria-label="Hapus produk" title="Hapus produk">▤</button>`;
      row.querySelector('[data-ppm-product]').value = values.fertilizerId ? String(values.fertilizerId) : '';
      row.querySelector('[data-ppm-remove]').onclick = () => {
        if(container.querySelectorAll('.ppm-product-row').length <= 1) return toast('Minimal harus ada satu produk pupuk');
        row.remove();
      };
      $('#ppm-products').appendChild(row);
      return row;
    };

    container.innerHTML = `
      <div class="card">
        <h3>Kalkulator PPM Campuran</h3>
        <p class="muted tiny">Pilih satu atau beberapa pupuk dari Master Data. Masukkan berat masing-masing produk; sistem menjumlahkan kontribusi unsur dari seluruh pupuk.</p>
        ${ferts.length ? `
          <div id="ppm-products"></div>
          <button type="button" class="btn nutrition-add" id="ppm-add">+ Tambah Produk</button>
          <div class="field" style="margin-top:12px"><label>Volume air (liter)</label><input id="ppm-l" type="number" min="0.01" step="0.1" value="1"></div>
          <button class="btn nutrition-cta" id="ppm-go">Hitung Total PPM</button>
          <div id="ppm-out"></div>
        ` : '<div class="notice">Belum ada produk pupuk di Master Data. Tambahkan produk melalui Master Data → Pupuk.</div>'}
      </div>`;
    if(!ferts.length) return;
    addRow();
    $('#ppm-add').onclick = () => addRow();
    $('#ppm-go').onclick = async ()=>{
      const liters = num($('#ppm-l').value);
      const rows = [...container.querySelectorAll('.ppm-product-row')];
      const items = rows.map(row=>({
        fertilizer:ferts.find(f=>String(f.id)===String(row.querySelector('[data-ppm-product]').value)),
        grams:num(row.querySelector('[data-ppm-grams]').value)
      }));
      if(items.some(x=>!x.fertilizer)) return toast('Pilih produk pupuk pada setiap baris');
      if(items.some(x=>x.grams<=0) || liters<=0) return toast('Berat setiap pupuk dan volume air harus lebih dari 0');
      let result;
      try { result = NutritionEngine.ppmFromMixture(items, liters); }
      catch(err){ return toast(err.message || 'Perhitungan PPM gagal'); }
      const nutrientLabels = ['N','P','K','Ca','Mg','S','Fe','Mn','Zn','Cu','B','Mo'];
      const incompatibilities = NutritionEngine.checkIncompatibility(result.products.map(p=>p.name));
      // Sederhanakan rasio berat dengan toleransi pembulatan input 0,01 g.
      // Contoh 285,71 : 142,86 : 35,71 : 35,71 dikenali sebagai 8 : 4 : 1 : 1.
      const ratioWeights = result.products.map(p=>Number(p.grams));
      const gcd = (a,b) => b ? gcd(b,a%b) : a;
      const lcm = (a,b) => Math.abs(a*b)/gcd(a,b);
      const smallestWeight = Math.min(...ratioWeights);
      const rationalParts = ratioWeights.map(weight=>{
        const normalized = weight/smallestWeight;
        let best = {numerator:Math.round(normalized),denominator:1,error:Infinity};
        for(let denominator=1;denominator<=100;denominator++){
          const numerator=Math.max(1,Math.round(normalized*denominator));
          const error=Math.abs(normalized-numerator/denominator);
          if(error<best.error) best={numerator,denominator,error};
          if(error<=0.005) return {numerator,denominator};
        }
        return best;
      });
      const commonDenominator = rationalParts.reduce((value,part)=>lcm(value,part.denominator),1);
      const integerParts = rationalParts.map(part=>part.numerator*(commonDenominator/part.denominator));
      const ratioDivisor = integerParts.reduce((value,weight)=>gcd(value,weight),0) || 1;
      const mixtureRatio = integerParts.map(weight=>String(weight/ratioDivisor)).join(' : ');
      const ratioProductNames = result.products.map(p=>p.name).join(' : ');
      $('#ppm-out').innerHTML = `
        <div class="notice green-notice nutrition-summary"><span>Total bahan</span><strong>${fmtNum(result.totalGrams,2)} g</strong><small>${fmtNum(liters,2)} L larutan · ${fmtNum(result.gramsPerLiter,2)} g/L</small><small class="nutrition-summary-ratio" style="margin-top:6px;padding-top:6px;border-top:1px solid #cfe4d4;line-height:1.5"><b>Rasio pupuk: ${mixtureRatio}</b><br>${esc(ratioProductNames)}</small></div>
        <h4>Komposisi campuran</h4>
        ${result.products.map(p=>`<div class="list-row"><span>${esc(p.name)}</span><strong>${fmtNum(p.grams,2)} g</strong></div>`).join('')}
        <h4 style="margin-top:12px">Kontribusi PPM setiap produk (unsur murni)</h4>
        <div class="table-wrap"><table><thead><tr><th>Produk</th><th>N</th><th>P</th><th>K</th><th>Ca</th><th>Mg</th><th>S</th></tr></thead><tbody>${result.products.map(p=>`<tr><td>${esc(p.name)}</td>${['N','P','K','Ca','Mg','S'].map(k=>`<td>${fmtNum(p.ppm[k],2)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        <h4 style="margin-top:12px">PPM total larutan</h4>
        <div class="grid">${nutrientLabels.map(k=>`<div class="metric"><span>${k}</span><strong>${fmtNum(result.nutrients[k],2)} ppm</strong></div>`).join('')}</div>
        ${incompatibilities.map(w=>`<div class="notice">⚠ ${esc(w)}</div>`).join('')}
        <p class="tiny muted">Konversi otomatis: P₂O₅ → P × 0,4364; K₂O → K × 0,8301; CaO → Ca × 0,7147; MgO → Mg × 0,6030. S dan unsur mikro dianggap sebagai persentase unsur murni sesuai label. PPM merupakan estimasi teoritis, bukan pengukuran EC.</p>${season?'<button type="button" class="btn secondary" id="ppm-save-history">Simpan Riwayat</button>':'<p class="tiny muted">Pilih musim aktif untuk menyimpan riwayat.</p>'}`;
      if(season){
        const saveButton=container.querySelector('#ppm-save-history');
        if(saveButton) saveButton.onclick=async()=>{
          try{
            await NutritionEngine.saveHistory(season.id,{type:'ppm-mixture',liters,products:result.products.map(p=>({fertilizerId:p.fertilizerId,name:p.name,grams:p.grams})),result});
            toast('Riwayat PPM berhasil disimpan.');
            saveButton.disabled=true; saveButton.textContent='Riwayat Tersimpan';
          }catch(err){console.error(err);toast('Gagal menyimpan riwayat: '+(err.message||err));}
        };
      }
    };
  },

  async renderZptPpm(container, season){
    const zpts=await getAll('zpts');
    container.innerHTML=`
      <div class="card">
        <h3>Kalkulator PPM ZPT</h3>
        <p class="muted tiny">Masukkan target PPM bahan aktif dan volume air. Aplikasi menghitung otomatis kebutuhan ml produk berdasarkan konsentrasi yang tersimpan di Master Data → ZPT.</p>
        ${zpts.length?`
          <div id="ppm-zpt-products"></div>
          <button type="button" class="btn nutrition-add" id="ppm-zpt-add">+ Tambah Produk ZPT</button>
          <div class="field" style="margin-top:12px"><label>Volume air</label><div class="nutrition-input-unit"><input id="ppm-zpt-volume" type="number" min="0.01" step="any" value="200"><span>ml</span></div></div>
          <button type="button" class="btn nutrition-cta" id="ppm-zpt-go">Hitung Kebutuhan ZPT</button>
          <div id="ppm-zpt-out"></div>
        `:'<div class="notice">Belum ada produk ZPT di Master Data. Tambahkan melalui Master Data → ZPT.</div>'}
      </div>`;
    if(!zpts.length)return;
    const list=container.querySelector('#ppm-zpt-products');
    const addRow=(defaults={})=>{
      const row=document.createElement('div');
      row.className='field-row ppm-zpt-product-row';
      row.style.cssText='margin-bottom:8px';
      row.innerHTML=`
        <div class="field" style="flex:2"><label>Produk ZPT</label><select data-zpt-product data-zpt-picker><option value="">Pilih ZPT</option>${zpts.map(z=>`<option value="${esc(z.id)}" data-zpt-name="${esc(z.name)}" data-zpt-concentration="${esc(z.concentration||'')}">${esc(z.name)} (${esc(z.concentration||'konsentrasi belum dicatat')})</option>`).join('')}</select></div>
        <div class="field" style="flex:1"><label>Target</label><div class="nutrition-input-unit"><input data-zpt-target type="number" min="0.0001" step="any" value="${defaults.target??10}"><span>ppm</span></div></div>
        <button type="button" class="btn small nutrition-trash" data-zpt-remove aria-label="Hapus ZPT" title="Hapus ZPT">▤</button>`;
      row.querySelector('[data-zpt-product]').value=defaults.zptId?String(defaults.zptId):'';
      row.querySelector('[data-zpt-remove]').onclick=()=>{if(list.children.length<=1)return toast('Minimal satu produk ZPT harus dipilih.');row.remove();};
      list.appendChild(row);
    };
    addRow({zptId:zpts[0]?.id,target:10});
    container.querySelector('#ppm-zpt-add').onclick=()=>addRow();
    container.querySelector('#ppm-zpt-go').onclick=()=>{
      const volumeMl=Number(container.querySelector('#ppm-zpt-volume').value);
      const items=[...list.querySelectorAll('.ppm-zpt-product-row')].map(row=>({
        zpt:zpts.find(z=>String(z.id)===String(row.querySelector('[data-zpt-product]').value)),
        targetPpm:Number(row.querySelector('[data-zpt-target]').value)
      }));
      if(items.some(x=>!x.zpt))return toast('Pilih produk ZPT pada setiap baris.');
      if(items.some(x=>!Number.isFinite(x.targetPpm)||x.targetPpm<=0)||!Number.isFinite(volumeMl)||volumeMl<=0)return toast('Target PPM dan volume air harus lebih dari 0.');
      let result;try{result=NutritionEngine.zptFromTargetPpm(items,volumeMl);}catch(error){return toast(error.message||'Perhitungan PPM ZPT gagal.');}
      const out=container.querySelector('#ppm-zpt-out');
      out.innerHTML=`
        <div class="notice green-notice nutrition-summary"><span>Total kebutuhan produk</span><strong>${fmtNum(result.totalProductMl,4)} ml</strong><small>Untuk ${fmtNum(volumeMl,2)} ml air</small></div>
        <h4>Rincian kebutuhan setiap produk</h4>
        <div class="zpt-result-list">${result.products.map(p=>`<article class="zpt-result-card"><strong>${esc(p.name)}</strong><small>${esc(p.activeIngredient)} · Stok ${fmtNum(p.concentrationValue,4)} ${esc(p.concentrationUnit)} · Target ${fmtNum(p.targetPpm,4)} ppm</small><b>${fmtNum(p.requiredMl,4)} ml</b></article>`).join('')}</div>
        <div class="nutrition-example">💡 Contoh: konsentrasi stok 1.000 ppm, target 10 ppm, volume 200 ml → kebutuhan produk 2 ml.</div>
        <details class="nutrition-help"><summary><span>ⓘ</span> Catatan perhitungan</summary><div class="nutrition-help-body"><p>${esc(result.note)}</p></div></details>
        ${season?'<button type="button" class="btn nutrition-save" id="ppm-zpt-save-history">▣ Simpan Riwayat ZPT</button>':'<p class="tiny muted">Pilih musim aktif untuk menyimpan riwayat.</p>'}`;
      if(season)out.querySelector('#ppm-zpt-save-history').onclick=async()=>{
        try{await NutritionEngine.saveHistory(season.id,{type:'ppm-zpt-target',volumeMl,products:result.products,result});toast('Riwayat PPM ZPT disimpan.');}
        catch(error){toast('Gagal menyimpan riwayat ZPT: '+(error.message||error));}
      };
    };
  },
  async renderAbMix(container, season){
    container.innerHTML = `
      <div class="card">
        <h3>Kalkulator AB Mix</h3>
        <p class="muted tiny">Estimasi massa pupuk untuk stok A/B berdasarkan target ppm larutan kerja dan faktor pengenceran.</p>
        <div class="field-row"><div class="field"><label>Volume stok A (L)</label><input id="ab-vol-a" type="number" value="10"></div><div class="field"><label>Volume stok B (L)</label><input id="ab-vol-b" type="number" value="10"></div></div>
        <div class="field"><label>Faktor pengenceran (contoh 100 untuk 1:100)</label><input id="ab-dilution" type="number" min="1" step="1" value="100"></div>
        <div class="field-row">
          <div class="field"><label>Target N (ppm)</label><input id="ab-n" type="number" value="150"></div>
          <div class="field"><label>Target P (ppm)</label><input id="ab-p" type="number" value="50"></div>
          <div class="field"><label>Target K (ppm)</label><input id="ab-k" type="number" value="200"></div>
        </div>
        <p class="tiny muted">Komposisi Formula A (persen label: N, P₂O₅, K₂O)</p>
        <div class="field-row">
          <div class="field"><label>% N-A</label><input id="ab-na" type="number" value="15"></div>
          <div class="field"><label>% P₂O₅-A</label><input id="ab-pa" type="number" value="0"></div>
          <div class="field"><label>% K₂O-A</label><input id="ab-ka" type="number" value="0"></div>
        </div>
        <p class="tiny muted">Komposisi Formula B (persen label: N, P₂O₅, K₂O)</p>
        <div class="field-row">
          <div class="field"><label>% N-B</label><input id="ab-nb" type="number" value="0"></div>
          <div class="field"><label>% P₂O₅-B</label><input id="ab-pb" type="number" value="20"></div>
          <div class="field"><label>% K₂O-B</label><input id="ab-kb" type="number" value="30"></div>
        </div>
        <button class="btn" id="ab-go">Hitung</button>
        <div id="ab-out"></div>
      </div>`;
    $('#ab-go').onclick = async ()=>{
      const volA = num($('#ab-vol-a').value), volB = num($('#ab-vol-b').value), dilution = num($('#ab-dilution').value);
      const tN = num($('#ab-n').value), tP = num($('#ab-p').value), tK = num($('#ab-k').value);
      const nA = num($('#ab-na').value), pA = num($('#ab-pa').value), kA = num($('#ab-ka').value);      const nB = num($('#ab-nb').value), pB = num($('#ab-pb').value), kB = num($('#ab-kb').value);
      if(volA<=0 || volB<=0 || dilution<=0 || [tN,tP,tK,nA,pA,kA,nB,pB,kB].some(x=>x<0)) return toast('Volume stok dan faktor pengenceran harus > 0; nilai lain tidak boleh negatif');
      try {
        const r = NutritionEngine.abMix({stockVolumeA_L:volA,stockVolumeB_L:volB,dilutionFactor:dilution,targetPpmN:tN,targetPpmP:tP,targetPpmK:tK,
          N_A_pct:nA,P_A_pct:pA,K_A_pct:kA,N_B_pct:nB,P_B_pct:pB,K_B_pct:kB});
        $('#ab-out').innerHTML = `<div class="green-notice notice">Formula A dan B dihitung terpisah. Jangan mencampur stok pekat A dan B secara langsung.</div>
          <div class="grid" style="margin-top:8px">
            <div class="metric"><span>Formula A</span><strong>${r.formulaA_grams===null?'—':r.formulaA_grams.toFixed(2)+' g'}</strong></div>
            <div class="metric"><span>Formula B (total)</span><strong>${r.formulaB_grams.toFixed(2)} g</strong></div>
            <div class="metric"><span>PPM N aktual</span><strong>${r.actual.N.toFixed(1)}</strong></div>
            <div class="metric"><span>PPM P aktual</span><strong>${r.actual.P.toFixed(1)}</strong></div>
            <div class="metric"><span>PPM K aktual</span><strong>${r.actual.K.toFixed(1)}</strong></div>
          </div>
          <p class="tiny muted">Kebutuhan B dihitung dari nilai terbesar antara target P dan K. ${esc(r.note)} Hasil teoretis; validasi EC/pH.</p>
          ${Object.values(r.gap).some(x=>x>0.1)?`<div class="notice">Masih kurang: ${Object.entries(r.gap).filter(([,v])=>v>0.1).map(([k,v])=>`${k} ${v.toFixed(1)} ppm`).join(', ')}</div>`:''}
          ${Object.values(r.excess).some(x=>x>0.1)?`<div class="notice">Berlebih: ${Object.entries(r.excess).filter(([,v])=>v>0.1).map(([k,v])=>`${k} ${v.toFixed(1)} ppm`).join(', ')}</div>`:''}`;
        if(season) NutritionEngine.saveHistory(season.id,{type:'abmix',volA,volB,dilution,targetN:tN,targetP:tP,targetK:tK,result:r}).catch(err=>{console.error(err);toast('Riwayat AB Mix gagal disimpan');});
      } catch(err){ toast(err.message||'Perhitungan AB Mix gagal'); }
    };
  },

  async renderFormulator(container, season){
    const ferts = await getAll('fertilizers');
    container.innerHTML = `
      <div class="card">
        <h3>Formulator Nutrisi (Estimasi 1 Produk)</h3>
        <p class="muted tiny">Menguji satu pupuk dari database terhadap target N-P-K. Untuk kombinasi beberapa pupuk, gunakan Resep Campuran.</p>
        <div class="field-row">
          <div class="field"><label>Target N</label><input id="nf-n" type="number" value="150"></div>
          <div class="field"><label>Target P</label><input id="nf-p" type="number" value="50"></div>
          <div class="field"><label>Target K</label><input id="nf-k" type="number" value="200"></div>
        </div>
        <div class="field"><label>Volume air (L)</label><input id="nf-v" type="number" value="100"></div>
        <button class="btn" id="nf-go">Formulasikan</button>
        <div id="nf-out"></div>
      </div>`;
    $('#nf-go').onclick = async ()=>{
      const target = { N:num($('#nf-n').value), P:num($('#nf-p').value), K:num($('#nf-k').value) };
      const liters = num($('#nf-v').value);
      if(liters<=0 || Object.values(target).some(v=>v<0)) return toast('Volume harus > 0 dan target PPM tidak boleh negatif');
      const res = await NutritionEngine.formulator({ targetPpm:target, liters });
      if(res.error){ $('#nf-out').innerHTML = `<div class="red-notice notice">${esc(res.error)}</div>`; return; }
      const warnings = NutritionEngine.checkIncompatibility(res.products.map(p=>p.name));
      $('#nf-out').innerHTML = `
        <div class="green-notice notice">Hasil kalkulasi untuk ${liters} L air.</div>
        ${res.products.map(p=>`<div class="list-row"><strong>${esc(p.name)}</strong><strong>${p.grams} g</strong></div>`).join('')}
        <h4 style="margin-top:12px">Hasil PPM</h4>
        <div class="grid">
          ${Object.entries(res.nutrients).map(([k,v])=>`<div class="metric"><span>${k}</span><strong>${v} ppm</strong></div>`).join('')}
        </div>
        ${Object.keys(res.gap).length ? `<h4 style="margin-top:10px">Kurang</h4>${Object.entries(res.gap).map(([k,v])=>`<div class="list-row"><span>${k}</span><strong>${v} ppm</strong></div>`).join('')}` : ''}
        ${Object.keys(res.excess).length ? `<h4 style="margin-top:10px">Berlebih</h4>${Object.entries(res.excess).map(([k,v])=>`<div class="list-row"><span>${k}</span><strong>${v} ppm</strong></div>`).join('')}` : ''}
        ${warnings.length ? warnings.map(w=>`<div class="red-notice notice">⚠ ${esc(w)}</div>`).join('') : ''}
        <p class="tiny muted">${esc(res.note)}</p>
        <button class="btn secondary" id="nf-save">Simpan Riwayat</button>`;
      $('#nf-save').onclick = async ()=>{
        if(season){ await NutritionEngine.saveHistory(season.id, { type:'formulator', target, liters, result:res, products:res.products }); toast('Disimpan'); }
      };
    };
  },

  async renderNutHistory(container, season){
    if(!season){ container.innerHTML = '<div class="notice">Pilih musim dulu.</div>'; return; }
    const list=sortBy(await NutritionEngine.history(season.id),'createdAt',-1);
    const labels={'ppm-mixture':'Kalkulator PPM','ppm-zpt-target':'Kalkulator PPM ZPT','multi-product-formula':'Multi-Produk','abmix-multi-product':'AB Mix Pro'};
    const detail=h=>{
      const products=(h.products||[]).map(p=>`<div class="list-row"><span>${esc(p.name||p.product||'Produk')}${p.stock?` <small>Stok ${esc(p.stock)}</small>`:''}</span><strong>${fmtNum(p.grams??p.dose,3)} ${esc(p.unit||'g')}</strong></div>`).join('');
      const target=h.target||h.result?.target||{},actual=h.result?.actual||h.result?.nutrients||{};
      const ppm=Object.keys({...target,...actual}).length?`<h4>Target dan hasil PPM</h4><div class="grid">${[...new Set([...Object.keys(target),...Object.keys(actual)])].map(k=>`<div class="metric"><span>${esc(k)}</span><strong>${fmtNum(actual[k]??0,2)} ppm</strong><small>Target: ${fmtNum(target[k]??0,2)}</small></div>`).join('')}</div>`:'';
      return `<div class="card" style="margin-top:8px"><h4>Detail ${esc(labels[h.type]||h.type||'Nutrisi')}</h4>${h.liters?`<div class="list-row"><span>Volume larutan</span><strong>${fmtNum(h.liters,2)} L</strong></div>`:''}${h.stockVolumeA_L?`<div class="list-row"><span>Volume stok A/B</span><strong>${fmtNum(h.stockVolumeA_L,2)} / ${fmtNum(h.stockVolumeB_L,2)} L</strong></div><div class="list-row"><span>Pengenceran</span><strong>1:${fmtNum(h.dilutionFactor,0)}</strong></div>`:''}${products||'<p class="muted tiny">Rincian produk tidak tersedia pada data ini.</p>'}${ppm}<p class="tiny muted">Disimpan: ${new Date(h.createdAt).toLocaleString('id-ID')}</p></div>`;
    };
    container.innerHTML=`<div class="card"><h3>Riwayat Perhitungan Nutrisi</h3>
      ${list.length?list.map(h=>`<article class="history-row" data-history-row="${esc(h.id)}" data-history-type="${esc(h.type)}"><button type="button" class="history-open" data-history-open="${esc(h.id)}"><span class="history-icon ${h.type==='abmix-multi-product'?'is-orange':''}">${h.type==='abmix-multi-product'?'⚗':h.type==='ppm-zpt-target'?'💧':h.type==='multi-product-formula'?'🧪':'▦'}</span><span class="history-copy"><strong>${esc(labels[h.type]||h.type||'Nutrisi')}</strong><small>▦ ${new Date(h.createdAt).toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'})} · ${new Date(h.createdAt).toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})}</small><small class="history-summary">${h.liters?`Volume: ${fmtNum(h.liters,2)} L`:h.volumeMl?`Volume: ${fmtNum(h.volumeMl,1)} ml`:h.type==='abmix-multi-product'?'Formula Stok A/B':'Ringkasan perhitungan nutrisi'}</small></span><span class="history-chevron">›</span></button><button type="button" class="history-delete" data-history-delete="${esc(h.id)}" aria-label="Hapus riwayat">▤</button><div data-history-detail="${esc(h.id)}" hidden></div></article>`).join(''):'<div class="history-empty"><div class="history-empty-icon">▤</div><strong>Belum ada riwayat perhitungan</strong><p>Yuk, mulai hitung nutrisi pertamamu!</p><button type="button" class="btn nutrition-cta" id="history-start">Buka Kalkulator PPM</button></div>'}
    </div>`;
    container.querySelector('#history-start')?.addEventListener('click',()=>container.querySelector('[data-tab="ppm"]')?.click());
    container.querySelectorAll('[data-history-open]').forEach(btn=>btn.onclick=()=>{
      const id=btn.dataset.historyOpen,box=[...container.querySelectorAll('[data-history-detail]')].find(el=>el.dataset.historyDetail===id),record=list.find(h=>String(h.id)===String(id));
      if(!box||!record)return;
      if(box.hidden){box.innerHTML=detail(record);box.hidden=false;btn.setAttribute('aria-expanded','true');}
      else{box.hidden=true;box.innerHTML='';btn.setAttribute('aria-expanded','false');}
    });
    container.querySelectorAll('[data-history-row]').forEach(row=>row.addEventListener('click',e=>{if(e.target.closest('[data-history-delete]'))return;if(!e.target.closest('[data-history-open]'))row.querySelector('[data-history-open]')?.click();}));
    container.querySelectorAll('[data-history-delete]').forEach(btn=>btn.onclick=()=>{
      const id=btn.dataset.historyDelete;
      const record=list.find(h=>String(h.id)===String(id));
      if(!record) return toast('Riwayat tidak ditemukan.');
      confirmDialog('Hapus riwayat perhitungan nutrisi ini secara permanen?',async()=>{
        btn.disabled=true;
        try{
          await NutritionEngine.deleteHistory(id);
          toast('Riwayat nutrisi berhasil dihapus.');
          await App.renderNutHistory(container,season);
        }catch(err){
          console.error(err);btn.disabled=false;
          toast('Gagal menghapus riwayat: '+(err.message||err));
        }
      });
    });
  },

  /* ============== ACTIVITY ============== */
  async renderActivity(container, season){
    if(!season){ container.innerHTML = '<h2 class="page-title">Aktivitas</h2><div class="notice">Pilih musim dulu di menu Budidaya.</div>'; return; }
    const acts = sortBy(await getByIndex('activities','seasonId', season.id), 'date');
    const sops = (await getAll('sops')).filter(s=>s.isTemplate!==true);
    const fertilizers = await getAll('fertilizers');
    container.innerHTML = `
      <h2 class="page-title">Aktivitas & Jadwal</h2>
      <p class="subtitle">Status kegiatan, realisasi, dan biaya.</p>
      <div class="btn-row">
        <button class="btn" id="act-add">+ Manual</button>
        <button class="btn secondary" id="act-gen" ${sops.length?'':'disabled'}>Generate dari SOP</button>
      </div>
      <div class="tabs activity-tabs">
        <button data-f="all" class="active">Semua <span class="activity-tab-count">${acts.length}</span></button>
        <button data-f="terjadwal">Terjadwal <span class="activity-tab-count">${acts.filter(a=>a.status==='terjadwal').length}</span></button>
        <button data-f="hariini">Hari ini <span class="activity-tab-count">${acts.filter(a=>a.status==='hariini').length}</span></button>
        <button data-f="terlambat">Terlambat <span class="activity-tab-count">${acts.filter(a=>a.status==='terlambat').length}</span></button>
        <button data-f="selesai">Selesai <span class="activity-tab-count">${acts.filter(a=>a.status==='selesai').length}</span></button>
      </div>
      <div id="act-list"></div>`;
    const formatFertilizerDetail = (a) => {
      const hasSprayDetails=(Array.isArray(a.sprayRecipes)&&a.sprayRecipes.length>0)||(Array.isArray(a.products)&&a.products.some(product=>product?.sprayRecipeSnapshot?.items?.length));
      if(!a.dose && !a.waterVolume && !hasSprayDetails) return '';
      const isSpray=a.type==='Penyemprotan'||a.appType==='Semprot'||a.sprayRecipeSnapshot||(Array.isArray(a.sprayRecipes)&&a.sprayRecipes.length>0);
      const rows=isSpray?activitySprayRows(a):activityFertilizerRows(a,season?.population||0);
      const list=rows.length
        ? `<ul class="activity-material-list">${rows.map(item=>`<li class="activity-material-row"><span>${esc(item.name)}</span><strong>${isSpray?`${fmtNum(item.quantity,3)} ${esc(item.unit)}`:`${fmtNum(item.grams,2)} g`}</strong></li>`).join('')}</ul>`
        : (a.dose ? `<div class="activity-material-text">${esc(a.dose)}</div>` : '');
      const nestedWater=a.sprayRecipeSnapshot?.waterVolumeL??a.sprayRecipes?.[0]?.waterVolumeL??(Array.isArray(a.products)?a.products.find(product=>product?.sprayRecipeSnapshot?.waterVolumeL)?.sprayRecipeSnapshot.waterVolumeL:null);
      const rawWater=String(a.waterVolume||(nestedWater?`${fmtNum(nestedWater,2)} L`:'')).replace(/^volume air\\s*:?\\s*/i,'').replace(/\\s+air$/i,'').trim();
      const water=rawWater ? `<div class="activity-water"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3s6 6.2 6 11a6 6 0 1 1-12 0c0-4.8 6-11 6-11Z"/><path d="M9.5 15a2.5 2.5 0 0 0 2.5 2.5"/></svg><span>Volume air: ${esc(rawWater)}</span></div>` : '';
      return list+water;
    };
    const renderList = (f='all')=>{
      const filtered = acts.filter(a=>f==='all' || a.status===f);
      const statusLabel = status => ({selesai:'Selesai',terjadwal:'Terjadwal',hariini:'Hari ini',terlambat:'Terlambat'}[status]||status);
      const statusIcon = status => status==='selesai'?'✓':(status==='terlambat'?'!':'◷');
      $('#act-list').innerHTML = filtered.length ? filtered.map(a=>`
        <article class="card activity-card" data-status="${esc(a.status)}">
          <div class="activity-card-head">
            <div class="activity-card-heading">
              <div class="activity-title-row">
                <strong class="activity-title">${esc(a.title)}</strong>
                <span class="badge activity-status ${esc(a.status)}"><span aria-hidden="true">${statusIcon(a.status)}</span> ${esc(statusLabel(a.status))}</span>
              </div>
              <div class="activity-meta">
                <span><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>${fmtDate(a.date)}</span>
                <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21V9m0 5c-5 0-7-3-7-7 5 0 7 3 7 7Zm0-3c0-5 3-7 7-7 0 5-2 7-7 7Z"/></svg>${CropEngine.ageLabel(season)} ${a.hst}</span>
                <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 4C10 4 5 8 5 14a6 6 0 0 0 6 6c6 0 9-6 9-16Z"/><path d="M4 21c3-5 7-8 12-11"/></svg>${esc(a.type)}</span>
                <div class="activity-meta-tools">
                  ${a.source==='sop'?'<span class="badge activity-source"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/></svg> Dari SOP</span>':''}
                  <button class="activity-delete" type="button" data-del="${a.id}" aria-label="Hapus kegiatan" title="Hapus kegiatan"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3"/></svg></button>
                </div>
              </div>
            </div>
            <div class="activity-card-tools"></div>
          </div>
          ${a.productName||a.dose||a.waterVolume ? `<div class="activity-details">${formatFertilizerDetail(a)}</div>` : ''}
          ${a.realization ? `<div class="activity-realization-meta"><span>📦 <strong>${a.realization.inventoryUsages?.length||0}</strong> item stok digunakan</span></div>`:''}
          <div class="activity-card-foot">
            ${a.status!=='selesai'? `<button class="btn small activity-realize" data-real="${a.id}"><span aria-hidden="true">✓</span> Realisasi</button>`:''}
          </div>
          ${a.note? `<details class="activity-note"><summary>Catatan / estimasi</summary><div class="activity-note-body tiny muted">${esc(a.note)}</div></details>`:''}
        </article>`).join('') : '<div class="empty">Tidak ada kegiatan pada filter ini.</div>';
      container.querySelectorAll('[data-real]').forEach(b=>b.onclick = ()=> App.realizeActivity(b.dataset.real, season));
      container.querySelectorAll('[data-del]').forEach(b=>b.onclick = ()=> confirmDialog('Hapus kegiatan? Jika sudah direalisasikan, stok inventory akan dikembalikan.', async ()=>{
        try{ await deleteActivityCascade(b.dataset.del);
          if(window.ActivityNotifications) await ActivityNotifications.reconcile();
          toast('Kegiatan dihapus; stok inventory disesuaikan'); Router.render(); }
        catch(error){ console.error(error); toast(error.message||'Gagal menghapus kegiatan'); }
      }));
    };
    renderList();
    container.querySelectorAll('[data-f]').forEach(b=>b.onclick = ()=>{
      container.querySelectorAll('[data-f]').forEach(x=>x.classList.toggle('active', x===b));
      renderList(b.dataset.f);
    });
    $('#act-add').onclick = async ()=>{
  const recipes = await getAll('mixed_recipes');
  
  modal('Tambah Kegiatan', `
    <div class="field"><label>Nama kegiatan</label><input id="a-title" placeholder="Contoh: Pemupukan Susulan"></div>
    <div class="field"><label>Jenis</label><select id="a-type">
      <option>Pemupukan</option><option>Penyemprotan</option><option>Penyiraman</option>
      <option>Pemangkasan</option><option>Penyiangan</option><option>Pengendalian OPT</option>
      <option>Monitoring</option><option>Penyerbukan</option><option>Panen</option><option>Lainnya</option>
    </select></div>
    
    <!-- PANEL RESEP CAMPURAN (Tersembunyi secara default) -->
    <div id="a-recipe-panel" class="field" style="display:none; background:var(--green2); padding:10px; border-radius:10px; border:1px solid #cce5ce;">
      <label style="color:var(--green)">Gunakan Resep Campuran (Opsional)</label>
      <select id="a-recipe" style="margin-bottom:8px;">
        <option value="">— Pilih Resep —</option>
        ${recipes.map(r => `<option value="${r.id}">${esc(r.name)}</option>`).join('')}
      </select>
      <div id="a-recipe-phases" style="display:none;">
         <label style="color:var(--green)">Pilih Fase</label>
         <select id="a-phase"></select>
      </div>
    </div>

    <div class="field-row">
      <div class="field"><label>Tanggal</label><input id="a-date" type="date" value="${todayISO()}"></div>
      <div class="field"><label>Jam</label><input id="a-time" type="time" value="07:00"></div>
    </div>
    <div class="field-row">
      <div class="field"><label>Produk</label><input id="a-prod"></div>
      <div class="field"><label>Dosis</label><input id="a-dose"></div>
    </div>
    <div class="field-row">
      <div class="field"><label>Volume air</label><input id="a-water"></div>
      <div class="field"><label>Biaya (Rp)</label><input id="a-cost" type="number" value="0"></div>
    </div>
    <div class="field"><label>Catatan</label><textarea id="a-note"></textarea></div>
    <button class="btn" id="a-save">Simpan</button>`, (b,close)=>{
      
      // Logika menampilkan/menyembunyikan panel resep
const checkTypeVisibility = () => {
  b.querySelector('#a-recipe-panel').style.display = b.querySelector('#a-type').value === 'Pemupukan' ? 'block' : 'none';
};

b.querySelector('#a-type').onchange = checkTypeVisibility;

// Panggil fungsi saat form pertama kali dibuka
checkTypeVisibility();

      // Snapshot resep dipertahankan sampai aktivitas disimpan.
      let selectedRecipeSnapshot = null;
      b.querySelector('#a-type').onchange = () => {
        checkTypeVisibility();
        if(b.querySelector('#a-type').value !== 'Pemupukan'){
          b.querySelector('#a-recipe').value = '';
          b.querySelector('#a-recipe-phases').style.display = 'none';
          selectedRecipeSnapshot = null;
          ['#a-prod','#a-dose','#a-water'].forEach(sel=>{ b.querySelector(sel).readOnly=false; });
        }
      };
      b.querySelector('#a-recipe').onchange = (e) => {
        const rId = e.target.value;
        const phaseSelect = b.querySelector('#a-phase');
        selectedRecipeSnapshot = null;
        if(!rId) {
          b.querySelector('#a-recipe-phases').style.display = 'none';
          ['#a-prod','#a-dose','#a-water'].forEach(sel=>{ b.querySelector(sel).readOnly=false; });
          return;
        }
        const recipe = recipes.find(r => String(r.id) === String(rId));
        if(recipe) {
          phaseSelect.innerHTML = (Array.isArray(recipe.phases)?recipe.phases:[]).map((p, i) => `<option value="${i}">${esc(p.name)} (${p.hstStart}-${p.hstEnd} HST)</option>`).join('');
          b.querySelector('#a-recipe-phases').style.display = 'block';
          ['#a-prod','#a-dose','#a-water'].forEach(sel=>{ b.querySelector(sel).readOnly=true; });
          const applyPhaseData = () => {
            const phase = recipe.phases[Number(phaseSelect.value)];
            if(!phase) return;
            selectedRecipeSnapshot = MixedFertilizer.phaseSnapshot(recipe, phase, fertilizers, season.population);
            if(!selectedRecipeSnapshot) return;
            const snapshot = selectedRecipeSnapshot;
            b.querySelector('#a-title').value = `Pemupukan: ${recipe.name} (${phase.name})`;
            b.querySelector('#a-prod').value = 'Campuran ' + snapshot.items.map(i => i.name).join(' + ');
            b.querySelector('#a-dose').value = snapshot.items.map(i=>`${i.name}: ${fmtNum(i.gramsTotal,2)} g`).join(' | ');
            b.querySelector('#a-water').value = `${snapshot.waterPerPlant} ml/tanaman (Total: ${fmtNum(snapshot.totalWaterL,2)} L)`;
            b.querySelector('#a-note').value = `Fase: ${phase.name} | Rasio: ${phase.items.map(i => i.ratio).join(':')}`;
          };
          phaseSelect.onchange = applyPhaseData;
          applyPhaseData();
        }
      };

      b.querySelector('#a-save').onclick = async ()=>{
        const date = b.querySelector('#a-date').value;
        if(!date) return toast('Tanggal kegiatan wajib diisi');
        const activity = { id:uid('act'), seasonId:season.id, title:b.querySelector('#a-title').value||'Kegiatan',
          type:b.querySelector('#a-type').value, date, time:b.querySelector('#a-time').value,
          hst: Math.max(0,daysBetween(CropEngine.ageStartDate(season), date)), productName:b.querySelector('#a-prod').value,
          dose:b.querySelector('#a-dose').value, waterVolume:b.querySelector('#a-water').value,
          note:b.querySelector('#a-note').value, cost:num(b.querySelector('#a-cost').value),
          status: date < todayISO() ? 'terlambat' : (date===todayISO()?'hariini':'terjadwal'), source:selectedRecipeSnapshot?'recipe':'manual' };
        if(selectedRecipeSnapshot){
          activity.mixedRecipeSnapshot=clone(selectedRecipeSnapshot);
          activity.mixedRecipes=[clone(selectedRecipeSnapshot)];
          activity.products=selectedRecipeSnapshot.items.map(item=>({name:item.name,category:'Pupuk',fertId:item.fertId,ratio:item.ratio,gramsPerPlant:item.gramsPerPlant,gramsTotal:item.gramsTotal}));
        }
        const saveButton=b.querySelector('#a-save'); if(saveButton.disabled) return; saveButton.disabled=true;
        try{
          await put('activities', activity);
          if(window.ActivityNotifications) await ActivityNotifications.reconcile();
          close(); toast('Tersimpan'); Router.render();
        }
        catch(error){ console.error(error); toast('Gagal menyimpan kegiatan: '+(error.message||error)); saveButton.disabled=false; }
      };
    });
    };
    
    $('#act-gen').onclick = ()=> modal('Generate dari SOP', `
      <div class="field"><label>Pilih SOP</label><select id="gen-sop">
        ${sops.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')}
      </select></div>
      <div class="notice">Jadwal yang sudah ada tidak akan diduplikasi.</div>
      <button class="btn" id="gen-go">Generate</button>`, async (b,close)=>{
        b.querySelector('#gen-go').onclick = async ()=>{
          const sopId = b.querySelector('#gen-sop').value;
          if(!sopId) return toast('Pilih SOP');
          const button=b.querySelector('#gen-go');
          if(button.disabled) return;
          button.disabled=true;
          try{
            const added = await SopEngine.generateSchedule(season.id, sopId);
            if(window.ActivityNotifications) await ActivityNotifications.reconcile();
            close();
            if(added.length){
              toast(`${added.length} jadwal berhasil dibuat`);
            }else{
              toast('Tidak ada jadwal baru. Semua kegiatan dari SOP ini mungkin sudah pernah dibuat.');
            }
            Router.render();
          }catch(error){
            console.error('Generate jadwal dari SOP gagal:',error);
            toast('Generate gagal: '+(error?.message||'Terjadi kesalahan saat membuat jadwal.'));
            button.disabled=false;
          }
        };
      });
  },

  async realizeActivity(actId, season){
    const act = await getOne('activities', actId);
    if(!act) return;
    if(act.status==='selesai') return toast('Kegiatan ini sudah direalisasikan');
    const invItems = (await getAll('inventory')).filter(item=>item.active!==false && item.archived!==true);

    // Uraikan produk biasa dan bahan resep campuran menjadi baris pemakaian.
    const planned=[];
    const addRecipeItems=(recipeSnapshot, recipeLabel='Resep campuran')=>{
      (recipeSnapshot?.items||[]).forEach(item=>planned.push({
        name:item.name||'Bahan resep', productName:item.name||recipeLabel,
        fertId:item.fertId??null, productId:item.productId||(item.fertId!==null&&item.fertId!==undefined?ProductMapping.key('fertilizer',item.fertId):''), plannedGrams:plannedFertilizerGrams(item,Number(recipeSnapshot.population)>0?recipeSnapshot.population:season?.population||0),
        dose:item.gramsPerPlant?`${fmtNum(item.gramsPerPlant,3)} g/tanaman`:''
      }));
    };
    const addSprayRecipeItems=(snapshot,recipeLabel='Resep penyemprotan')=>{
      (snapshot?.items||[]).forEach(item=>planned.push({
        name:item.name||recipeLabel,productName:item.name||recipeLabel,
        productId:item.productId||'',plannedQuantity:num(item.requiredQuantity),
        plannedUnit:item.requiredUnit||'',plannedGrams:null,
        dose:`${fmtNum(item.dosePerLiter,3)} ${item.doseUnit} · total ${fmtNum(item.requiredQuantity,3)} ${item.requiredUnit}`
      }));
    };
    if(Array.isArray(act.products) && act.products.length){
      act.products.forEach(product=>{
        if(product.recipeSnapshot?.items?.length) addRecipeItems(product.recipeSnapshot,product.name);
        else if(product.sprayRecipeSnapshot?.items?.length) addSprayRecipeItems(product.sprayRecipeSnapshot,product.name);
        else planned.push({name:product.name||'Produk kegiatan',productName:product.name||'',fertId:product.fertId??null,productId:product.productId||'',plannedGrams:plannedFertilizerGrams(product,season?.population||0)>0?plannedFertilizerGrams(product,season?.population||0):null,plannedQuantity:num(product.requiredQuantity)>0?num(product.requiredQuantity):null,plannedUnit:product.requiredUnit||'',dose:product.dose||(num(product.gramsPerPlant)>0?`${fmtNum(product.gramsPerPlant,3)} g/tanaman`: '')});
      });
    }else if(act.mixedRecipeSnapshot?.items?.length){
      addRecipeItems(act.mixedRecipeSnapshot,act.mixedRecipeSnapshot.recipeName||'Resep campuran');
    }else if(act.sprayRecipeSnapshot?.items?.length){
      addSprayRecipeItems(act.sprayRecipeSnapshot,act.sprayRecipeSnapshot.recipeName||'Resep penyemprotan');
    }else if(act.productName){
      planned.push({name:act.productName,productName:act.productName,plannedGrams:null,dose:act.dose||''});
    }

    const unitForGrams=(grams, unit)=>{
      const u=String(unit||'').trim().toLowerCase();
      try{return UnitConversion.convert(grams,'g',u);}catch(_){return '';}
    };
    const unitForAmount=(amount,fromUnit,toUnit)=>{
      try{return UnitConversion.convert(amount,fromUnit,toUnit);}catch(_){return '';}
    };
    const matchInventory=product=>{
      const key=product.productId||(product.fertId!==null&&product.fertId!==undefined?ProductMapping.key('fertilizer',product.fertId):'');
      if(key){const exact=invItems.find(item=>String(item.productId||'')===String(key));if(exact)return exact;}
      if(product.fertId!==null&&product.fertId!==undefined){const legacy=invItems.filter(item=>String(item.fertilizerId||'')===String(product.fertId));if(legacy.length===1)return legacy[0];}
      const name=String(product.name||'').trim().toLocaleLowerCase('id');
      const matches=invItems.filter(item=>String(item.name||'').trim().toLocaleLowerCase('id')===name);
      return matches.length===1?matches[0]:null;
    };
    const rowHTML=(product,index)=>{
      const matched=matchInventory(product);
      const selected=matched?String(matched.id):'';
      const suggested=matched && num(product.plannedQuantity)>0 ? unitForAmount(num(product.plannedQuantity),product.plannedUnit,matched.unit) : (matched && num(product.plannedGrams)>0 ? unitForGrams(num(product.plannedGrams),matched.unit) : '');
      return `<div class="card" data-real-row data-planned-index="${index}" style="padding:10px;margin:8px 0;border:1px solid var(--border,#ddd)">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;margin-bottom:6px">
          <strong>${esc(product.name||'Pemakaian bahan')}</strong>
          <button type="button" class="btn small danger" data-remove-usage>Hapus</button>
        </div>
        ${product.dose?`<small class="muted">Rencana: ${esc(product.dose)}${num(product.plannedQuantity)>0?` · Total resep ${fmtNum(product.plannedQuantity,3)} ${esc(product.plannedUnit)}`:(num(product.plannedGrams)>0?` · Total resep ${fmtNum(product.plannedGrams,2)} g`: '')}</small>`:''}
        ${!matched?'<div class="tiny muted" style="margin:4px 0;color:#a65b00">Belum ada pemetaan ID otomatis. Pilih barang Inventory secara manual.</div>':''}
        <div class="field"><label>Hubungkan dengan barang inventory</label>
          <select data-usage-inv><option value="">— Tidak mengurangi stok —</option>
            ${invItems.map(item=>`<option value="${esc(item.id)}" ${String(item.id)===selected?'selected':''}>${esc(item.name)} · stok ${fmtNum(item.stock,3)} ${esc(item.unit)}</option>`).join('')}
          </select>
        </div>
        <div class="field-row">
          <div class="field"><label>Jumlah aktual dipakai</label><input data-usage-qty type="number" min="0" step="0.0001" value="${suggested!==''?esc(suggested):''}" placeholder="0"></div>
          <div class="field"><label>Satuan stok (otomatis)</label><input data-usage-unit value="${matched?esc(matched.unit):''}" readonly placeholder="Pilih inventory"></div>
        </div>
        <small class="tiny" data-usage-unit-warning style="display:block;color:#b45309"></small>
      </div>`;
    };
    let rows=planned.length?planned.map(rowHTML).join(''):rowHTML({name:'Pemakaian bahan tambahan',productName:'',plannedGrams:null},0);
    modal('Realisasi Kegiatan', `
      <h3>${esc(act.title)}</h3>
      <p class="subtitle">Catat pemakaian aktual. Stok dan riwayat pergerakan inventory diperbarui bersama dalam satu transaksi. Biaya dicatat terpisah melalui menu Keuangan.</p>
      <div class="field-row">
        <div class="field"><label>Dosis aktual / catatan dosis</label><input id="r-dose" value="${esc(act.dose||'')}"></div>
        <div class="field"><label>Tanggal realisasi</label><input id="r-date" type="date" value="${todayISO()}"></div>
      </div>
      <div class="section-head"><h4>Pemakaian Produk & Pupuk</h4><button type="button" class="btn small secondary" id="r-add-usage">+ Produk</button></div>
      <div id="r-usage-list">${rows}</div>
      <div class="field"><label>Catatan realisasi</label><textarea id="r-note">${esc(act.note||'')}</textarea></div>
      <div class="notice">Barang inventory yang dipilih akan dikurangi sesuai jumlah aktual. Pastikan satuan jumlah sama dengan satuan stok. Jika tidak memilih inventory, aplikasi hanya mencatat realisasi tanpa mengurangi stok.</div>
      <button class="btn" id="r-save">Simpan Realisasi</button>`, async (b,close)=>{
        const list=b.querySelector('#r-usage-list');
        const bindRows=()=>{
          list.querySelectorAll('[data-real-row]').forEach(row=>{
            const select=row.querySelector('[data-usage-inv]');
            const qtyInput=row.querySelector('[data-usage-qty]');
            const unitInput=row.querySelector('[data-usage-unit]');
            select.onchange=()=>{
              const item=invItems.find(x=>String(x.id)===String(select.value));
              unitInput.value=item?.unit||'';
              const source=planned[Number(row.dataset.plannedIndex)];
              const warning=row.querySelector('[data-usage-unit-warning]');
              if(warning) warning.textContent='';
              if(item && source){
                let converted='';
                if(num(source.plannedQuantity)>0) converted=unitForAmount(num(source.plannedQuantity),source.plannedUnit,item.unit);
                else if(num(source.plannedGrams)>0) converted=unitForGrams(num(source.plannedGrams),item.unit);
                if(converted===''){
                  qtyInput.value='';
                  if(warning) warning.textContent=`Satuan rencana (${source.plannedUnit||'g'}) tidak kompatibel dengan satuan stok (${item.unit}). Pilih inventory dengan satuan yang sesuai.`;
                }else qtyInput.value=converted;
              }
            };
            row.querySelector('[data-remove-usage]').onclick=()=>row.remove();
            if(select.value){const item=invItems.find(x=>String(x.id)===String(select.value));unitInput.value=item?.unit||'';}
          });
        };
        bindRows();
        b.querySelector('#r-add-usage').onclick=()=>{
          list.insertAdjacentHTML('beforeend',rowHTML({name:'Produk tambahan',productName:'',plannedGrams:null,dose:''},list.children.length));
          bindRows();
        };
        b.querySelector('#r-save').onclick=async()=>{
          const usages=[];
          for(const row of list.querySelectorAll('[data-real-row]')){
            const invId=row.querySelector('[data-usage-inv]').value;
            const qty=num(row.querySelector('[data-usage-qty]').value);
            if(!invId){ if(qty>0) return toast('Pilih barang inventory untuk jumlah pemakaian yang diisi'); continue; }
            if(qty<=0) return toast('Jumlah aktual untuk inventory yang dipilih harus lebih dari nol');
            const item=invItems.find(x=>String(x.id)===String(invId));
            if(!item) return toast('Barang inventory tidak ditemukan');
            const source=planned[Number(row.dataset.plannedIndex)];
            if(source && num(source.plannedQuantity)>0 && unitForAmount(num(source.plannedQuantity),source.plannedUnit,item.unit)==='') return toast(`Satuan resep ${source.plannedUnit} tidak kompatibel dengan stok ${item.unit} untuk ${source.name}. Pilih barang Inventory dengan satuan yang sesuai.`);
            if(source && num(source.plannedGrams)>0 && unitForGrams(num(source.plannedGrams),item.unit)==='') return toast(`Satuan rencana gram tidak kompatibel dengan stok ${item.unit} untuk ${source.name}.`);
            usages.push({inventoryId:item.id,productId:item.productId||'',qty,unit:item.unit,name:item.name,productName:row.querySelector('strong')?.textContent||item.name});
          }
          const saveButton=b.querySelector('#r-save'); if(saveButton.disabled) return; saveButton.disabled=true;
          try{
            const result=await completeActivityRealization({activityId:act.id,usages,
              date:b.querySelector('#r-date').value||todayISO(),doseActual:b.querySelector('#r-dose').value,
              note:b.querySelector('#r-note').value});
            if(window.ActivityNotifications) await ActivityNotifications.reconcile();
            close();
            toast(`Realisasi tersimpan · stok ${result.transactions} item diperbarui`);
            Router.render();
          }catch(error){
            console.error('Gagal menyimpan realisasi:',error);
            toast(error.message||'Gagal menyimpan realisasi');
            saveButton.disabled=false;
          }
        };
      });
  },

  /* ============== ANALYTICS ============== */
  async renderAnalytics(container, season){
    container.innerHTML = `
      <h2 class="page-title">Analisis</h2>
      <p class="subtitle">Analisis cerdas & laporan.</p>
      <div class="tabs">
        <button data-tab="smart" class="active">Smart Analytics</button>
        <button data-tab="reports">Laporan & Ekspor</button>
      </div>
      <div id="ana-content"></div>`;
    const show = async tab=>{
      container.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('active', x.dataset.tab===tab));
      const el = $('#ana-content');
      if(tab==='smart') Analytics.render(el, season);
      if(tab==='reports') Reports.render(el, season);
    };
    container.querySelectorAll('[data-tab]').forEach(b=>b.onclick = ()=> show(b.dataset.tab));
    await show('smart');
  }
};

/* ============== BOOT ============== */
document.addEventListener('DOMContentLoaded', async ()=>{
  // Wajib memulihkan sesi Firebase sebelum aplikasi menentukan akses database.
  // Kegagalan autentikasi tidak pernah menjadi alasan untuk membuka mode lokal.
  if(window.ArkejaAuthSession){
    try{
      await window.ArkejaAuthSession.initialize();
    }catch(error){
      console.error('Pemulihan sesi Firebase gagal; aplikasi tetap berada di gerbang login:',error);
    }
  }
  await App.init();
});