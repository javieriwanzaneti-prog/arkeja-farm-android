/* ============ UI RESEP PENYEMPROTAN ============ */
(() => {
  const legacyRender=MixedFertilizer.render.bind(MixedFertilizer);
  const legacySchedule=MixedFertilizer.scheduleRecipe.bind(MixedFertilizer);

  MixedFertilizer.render=async function(container,season){
    await legacyRender(container,season);
    const add=container.querySelector('#mf-add-recipe');
    if(add) add.onclick=()=>this.chooseRecipeType(container,season);
    container.querySelectorAll('[data-edit-recipe]').forEach(button=>{
      button.onclick=async()=>{
        const recipe=await getOne('mixed_recipes',button.dataset.editRecipe);
        if(!recipe)return;
        if(recipe.applicationType==='spray') this.openSprayRecipeForm(recipe,container,season);
        else this.openRecipeForm(recipe,container,season);
      };
    });
    container.querySelectorAll('[data-sch-recipe]').forEach(button=>{
      button.onclick=async()=>{
        const recipe=await getOne('mixed_recipes',button.dataset.schRecipe);
        if(recipe) this.scheduleRecipe(recipe,container,season);
      };
    });
  };

  MixedFertilizer.chooseRecipeType=function(container,season){
    modal('Jenis Resep Campuran',`
      <p>Pilih metode aplikasi untuk resep baru.</p>
      <div class="card" style="padding:12px;margin-bottom:10px">
        <strong>🌱 Kocor</strong><p class="tiny muted">Dosis campuran per tanaman, mengikuti format resep lama.</p>
        <button class="btn" id="mf-type-kocor">Buat Resep Kocor</button>
      </div>
      <div class="card" style="padding:12px">
        <strong>💧 Penyemprotan</strong><p class="tiny muted">Campuran Pupuk, ZPT, dan Pestisida dengan dosis per liter.</p>
        <button class="btn" id="mf-type-spray">Buat Resep Penyemprotan</button>
      </div>`,(body,close)=>{
        body.querySelector('#mf-type-kocor').onclick=()=>{close();this.openRecipeForm(null,container,season);};
        body.querySelector('#mf-type-spray').onclick=()=>{close();this.openSprayRecipeForm(null,container,season);};
      });
  };

  MixedFertilizer.openSprayRecipeForm=async function(recipe,container,season){
    const catalog=await SprayRecipeEngine.catalog();
    const current=recipe?clone(recipe):{
      id:uid('spray'),applicationType:'spray',name:'',note:'',
      phases:[SprayRecipeEngine.createPhase({hstStart:0,hstEnd:0,waterVolumeL:100})]
    };
    current.applicationType='spray';
    if(!Array.isArray(current.phases)||!current.phases.length) current.phases=[SprayRecipeEngine.createPhase()];
    const render=()=>{
      const previousBody=document.querySelector('#modal-body');
      const previousScrollTop=previousBody?previousBody.scrollTop:0;
      const previousOpenPhases=previousBody?Array.from(previousBody.querySelectorAll('.mf-phase-card')).map((el,i)=>el.open?i:-1).filter(i=>i>=0):[0];
      const previousProductScrolls=previousBody?Array.from(previousBody.querySelectorAll('.spr-product-list')).map(el=>[el.dataset.p,el.scrollTop]):[];
      const bodyHTML=`
        <div class="field"><label>Nama Resep</label><input id="spr-name" value="${esc(current.name)}" placeholder="Contoh: Nutrisi dan proteksi vegetatif"></div>
        <div class="field"><label>Catatan (Opsional)</label><input id="spr-note" value="${esc(current.note)}"></div>
        <div class="section-head"><h4>Fase & Komposisi Semprot</h4><button class="btn small outline" id="spr-add-phase">+ Fase</button></div>
        <div id="spr-phases">${current.phases.map((phase,pIdx)=>`
          <details class="card mf-phase-card" ${pIdx===0?'open':''}>
            <summary class="mf-phase-summary"><span><strong>Fase ${pIdx+1} — ${esc(phase.name||'Belum dinamai')}</strong><small>${esc(phase.hstStart)}–${esc(phase.hstEnd)} HST</small></span><span>⌄</span></summary>
            <div class="mf-phase-body">
              <div class="field"><label>Nama Fase</label><input data-spr-field="name" data-p="${pIdx}" value="${esc(phase.name||'')}"></div>
              <div class="field-row">
                <div class="field"><label>HST Awal</label><input type="number" min="0" data-spr-field="hstStart" data-p="${pIdx}" value="${num(phase.hstStart)}"></div>
                <div class="field"><label>HST Akhir</label><input type="number" min="0" data-spr-field="hstEnd" data-p="${pIdx}" value="${num(phase.hstEnd)}"></div>
              </div>
              <div class="field"><label>Volume Air (Liter)</label><input type="number" min="0.01" step="0.01" data-spr-field="waterVolumeL" data-p="${pIdx}" value="${num(phase.waterVolumeL)}"></div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin:10px 0"><strong class="tiny">Produk Campuran</strong><button class="btn small nutrition-add" data-spr-add-item="${pIdx}">+ Produk</button></div>
              <div class="spr-product-list" data-p="${pIdx}">
              ${(phase.items||[]).map((item,iIdx)=>`
                <div class="mf-product-row spr-product-row">
                  <select data-spr-item="productId" data-p="${pIdx}" data-i="${iIdx}">
                    <option value="">Pilih produk master</option>
                    ${catalog.map(product=>`<option value="${esc(product.productId)}" ${String(item.productId)===String(product.productId)?'selected':''}>${esc(product.name)} — ${esc(ProductMapping.inventoryType(product.masterType))}</option>`).join('')}
                  </select>
                  <div class="spr-dose-field"><input type="number" min="0.001" step="0.001" placeholder="Dosis/L" data-spr-item="dosePerLiter" data-p="${pIdx}" data-i="${iIdx}" value="${esc(item.dosePerLiter)}"><select data-spr-item="doseUnit" data-p="${pIdx}" data-i="${iIdx}"><option value="g/L" ${item.doseUnit==='g/L'?'selected':''}>g/L</option><option value="ml/L" ${item.doseUnit==='ml/L'?'selected':''}>ml/L</option></select></div>
                  <button type="button" class="btn small nutrition-trash" data-spr-del-item="${pIdx}-${iIdx}" aria-label="Hapus produk">▤</button>
                </div>`).join('')}
              </div>
              <div id="spr-result-${pIdx}" class="spray-result"></div>
              ${current.phases.length>1?`<button type="button" class="btn small secondary" data-spr-del-phase="${pIdx}">Hapus fase</button>`:''}
            </div>
          </details>`).join('')}</div>
        <button class="btn nutrition-cta" id="spr-save" style="margin-top:16px">Simpan Resep Penyemprotan</button>`;
      modal(recipe?'Edit Resep Penyemprotan':'Buat Resep Penyemprotan',bodyHTML,(body,close)=>{
        body.scrollTop=previousScrollTop;
        body.querySelectorAll('.mf-phase-card').forEach((el,i)=>{el.open=previousOpenPhases.includes(i)||(previousOpenPhases.length===0&&i===0);});
        body.querySelectorAll('.spr-product-list').forEach(el=>{el.scrollTop=Number(previousProductScrolls.find(([p])=>p===el.dataset.p)?.[1]||0);});
        body.querySelector('#spr-name').oninput=e=>current.name=e.target.value;
        body.querySelector('#spr-note').oninput=e=>current.note=e.target.value;
        body.querySelectorAll('[data-spr-field]').forEach(input=>input.oninput=e=>{
          const p=current.phases[Number(e.target.dataset.p)],key=e.target.dataset.sprField;
          p[key]=key==='name'?e.target.value:Number(e.target.value);
          if(key==='waterVolumeL') updateResults(body);
        });
        body.querySelectorAll('[data-spr-item]').forEach(input=>input.onchange=()=>{
          const p=current.phases[Number(input.dataset.p)],item=p.items[Number(input.dataset.i)];
          item[input.dataset.sprItem]=input.dataset.sprItem==='dosePerLiter'?Number(input.value):input.value;
          if(input.dataset.sprItem==='productId'){
            const product=catalog.find(x=>x.productId===input.value);
            item.productType=product?.masterType||'';
          }
          updateResults(body);
        });
        body.querySelectorAll('[data-spr-add-item]').forEach(button=>button.onclick=()=>{
          current.phases[Number(button.dataset.sprAddItem)].items.push(SprayRecipeEngine.createItem());
          render();
        });
        body.querySelectorAll('[data-spr-del-item]').forEach(button=>button.onclick=()=>{
          const [p,i]=button.dataset.sprDelItem.split('-').map(Number);
          current.phases[p].items.splice(i,1);render();
        });
        body.querySelectorAll('[data-spr-del-phase]').forEach(button=>button.onclick=()=>{
          current.phases.splice(Number(button.dataset.sprDelPhase),1);render();
        });
        body.querySelector('#spr-add-phase').onclick=()=>{
          const last=current.phases[current.phases.length-1];
          current.phases.push(SprayRecipeEngine.createPhase({name:'Fase '+(current.phases.length+1),hstStart:num(last.hstEnd)+1,hstEnd:num(last.hstEnd)+1,waterVolumeL:num(last.waterVolumeL)}));
          render();
        };
        body.querySelector('#spr-save').onclick=async()=>{
          if(!String(current.name||'').trim())return toast('Nama resep wajib diisi');
          for(const phase of current.phases){
            const start=Number(phase.hstStart),end=Number(phase.hstEnd);
            if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<start)return toast('Rentang HST setiap fase tidak valid');
            try{SprayRecipeEngine.validate(phase,catalog);}catch(error){return toast(error.message);}
          }
          try{await put('mixed_recipes',current);close();toast('Resep penyemprotan berhasil disimpan');MixedFertilizer.render(container,season);}
          catch(error){console.error(error);toast('Resep gagal disimpan: '+(error.message||error));}
        };
        updateResults(body);
      });
    };
    const updateResults=body=>{
      current.phases.forEach((phase,pIdx)=>{
        const target=body.querySelector('#spr-result-'+pIdx);if(!target)return;
        try{
          const rows=SprayRecipeEngine.calculate(phase,catalog);
          target.innerHTML='<strong>Perkiraan kebutuhan produk</strong><div class="mf-composition-list">'+rows.map(row=>`<div class="mf-composition-item"><span>${esc(row.name)}</span><strong>${fmtNum(row.requiredQuantity,3)} ${esc(row.requiredUnit)}</strong></div>`).join('')+'</div><div class="spray-calculation-water"><span>Volume air</span><strong>💧 '+fmtNum(phase.waterVolumeL,2)+' L</strong></div>';
        }catch(error){target.textContent=error.message;}
      });
    };
    render();
  };

  MixedFertilizer.scheduleRecipe=async function(recipe,container,season){
    if(recipe?.applicationType!=='spray')return legacySchedule(recipe,container,season);
    if(!season)return toast('Pilih musim tanam terlebih dahulu');
    const catalog=await SprayRecipeEngine.catalog();
    const bodyHTML=`
      <p>Buat jadwal penyemprotan dari resep <strong>${esc(recipe.name)}</strong>.</p>
      <div class="field"><label>Pilih Fase</label><select id="spr-phase">${recipe.phases.map((p,i)=>`<option value="${i}">${esc(p.name)} (HST ${p.hstStart}–${p.hstEnd})</option>`).join('')}</select></div>
      <div class="field"><label>Tanggal Pelaksanaan</label><input type="date" id="spr-date" value="${todayISO()}"></div>
      <div class="notice green-notice tiny">Jadwal menyimpan snapshot dosis, produk, dan volume air. Perubahan resep setelah jadwal dibuat tidak mengubah jadwal ini.</div>
      <button class="btn" id="spr-schedule-save">Buat Jadwal</button>`;
    modal('Jadwalkan Penyemprotan',bodyHTML,(body,close)=>{
      body.querySelector('#spr-schedule-save').onclick=async()=>{
        const phase=recipe.phases[Number(body.querySelector('#spr-phase').value)];
        const date=body.querySelector('#spr-date').value;
        if(!date)return toast('Tanggal pelaksanaan wajib diisi');
        let snapshot;
        try{snapshot=SprayRecipeEngine.snapshot(recipe,phase,catalog);}
        catch(error){return toast(error.message);}
        const products=snapshot.items.map(item=>({
          name:item.name,productId:item.productId,category:ProductMapping.inventoryType(item.productType),
          dose:`${fmtNum(item.dosePerLiter,3)} ${item.doseUnit}`,
          dosePerLiter:item.dosePerLiter,doseUnit:item.doseUnit,
          requiredQuantity:item.requiredQuantity,requiredUnit:item.requiredUnit
        }));
        try{
          await put('activities',{
            id:uid('act'),seasonId:season.id,title:'Penyemprotan: '+recipe.name,
            type:'Penyemprotan',appType:'Semprot',date,time:'07:00',
            hst:CropEngine.hstOf(season,date),ageBasis:season.ageBasis||'plantingDate',
            ageLabel:CropEngine.ageLabel(season),productName:products.map(x=>x.name).join(', '),
            products,dose:products.map(x=>`${x.name}: ${x.dose} (total ${fmtNum(x.requiredQuantity,3)} ${x.requiredUnit})`).join('; '),
            doseActual:'',waterVolume:`Volume air: ${fmtNum(snapshot.waterVolumeL,2)} L`,
            sprayRecipeSnapshot:snapshot,note:`Resep: ${recipe.name} | Fase: ${phase.name}`,
            cost:0,status:date<todayISO()?'terlambat':(date===todayISO()?'hariini':'terjadwal'),source:'recipe'
          });
        }catch(error){console.error(error);return toast('Jadwal gagal disimpan: '+(error.message||error));}
        close();toast('Jadwal penyemprotan berhasil dibuat');Router.go('activity');
      };
    });
  };
})();
