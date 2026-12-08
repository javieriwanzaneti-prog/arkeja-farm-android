/* ============ MODUL PEMUPUKAN CAMPURAN ============ */
const MixedFertilizer = {
  // Fungsi untuk merender UI utama di tab Nutrisi
  async render(container, season) {
    const recipes = await getAll('mixed_recipes');
    
    container.innerHTML = `
      <div class="card">
        <div class="section-head">
          <h3>Daftar Resep Campuran</h3>
          <button class="btn small" id="mf-add-recipe">+ Resep Baru</button>
        </div>
        ${recipes.length ? recipes.map(r => `
          <article class="mf-recipe-card">
            <button type="button" class="mf-recipe-open" data-edit-recipe="${esc(r.id)}">
              <span class="mf-recipe-icon">🌱</span><span class="mf-recipe-copy"><strong>${esc(r.name)}</strong><small>${(Array.isArray(r.phases)?r.phases.length:0)} Fase · ${esc(r.note || 'Tanpa catatan')}</small></span><span class="mf-recipe-chevron">›</span>
            </button>
            <div class="mf-recipe-actions"><button class="btn small mf-schedule" data-sch-recipe="${esc(r.id)}">Jadwalkan</button><button class="btn small nutrition-trash" data-del-recipe="${esc(r.id)}" aria-label="Hapus resep">▤</button></div>
          </article>
        `).join('') : '<div class="empty">Belum ada resep. Klik tombol di atas untuk memulai.</div>'}
      </div>
    `;

    $('#mf-add-recipe').onclick = () => this.openRecipeForm(null, container, season);
    
    container.querySelectorAll('[data-sch-recipe]').forEach(b => {
      b.onclick = async () => {
        const recipe = await getOne('mixed_recipes', b.dataset.schRecipe);
        if(recipe) this.scheduleRecipe(recipe, container, season);
      };
    });
    
    container.querySelectorAll('[data-edit-recipe]').forEach(b => {
      b.onclick = async () => {
        const recipe = await getOne('mixed_recipes', b.dataset.editRecipe);
        if(recipe) this.openRecipeForm(recipe, container, season);
      };
    });

    container.querySelectorAll('[data-del-recipe]').forEach(b => {
      b.onclick = () => confirmDialog('Hapus resep ini secara permanen?', async () => {
        await del('mixed_recipes', b.dataset.delRecipe);
        toast('Resep dihapus');
        this.render(container, season);
      });
    });
  },

  // Fungsi untuk membuka form edit/tambah resep
  async openRecipeForm(recipe, mainContainer, season) {
    const isEdit = !!recipe;
    // Clone objek agar tidak langsung mengubah data asli sebelum disimpan
    const currentRecipe = recipe ? JSON.parse(JSON.stringify(recipe)) : {
      id: uid('mfr'),
      name: '',
      note: '',
      phases: [
        { id: uid('mfp'), name: 'Fase 1', hstStart: 0, hstEnd: 0, dosePerPlant: 0, waterPerPlant: 0, population: season ? num(season.population) : 0, items: [] }
      ]
    };

    const fertilizers = await getAll('fertilizers');

    const renderForm = () => {
      const previousBody = document.querySelector('#modal-body');
      const previousScrollTop = previousBody ? previousBody.scrollTop : 0;
      const previousOpenPhases = previousBody ? Array.from(previousBody.querySelectorAll('.mf-phase-card')).map((el, i) => el.open ? i : -1).filter(i => i >= 0) : [0];
      const previousProductScrolls = previousBody ? Array.from(previousBody.querySelectorAll('.mf-product-list')).map(el => [el.dataset.pIdx, el.scrollTop]) : [];
      const active = document.activeElement;
      const focusState = active && previousBody && previousBody.contains(active) ? {
        id: active.id || '', pIdx: active.dataset.pIdx, iIdx: active.dataset.iIdx,
        pInput: active.dataset.pInput, iInput: active.dataset.iInput
      } : null;
      const formHTML = `
        <div class="field">
          <label>Nama Resep</label>
          <input id="mf-name" value="${esc(currentRecipe.name)}" placeholder="Contoh: Pemupukan Generatif Melon">
        </div>
        <div class="field">
          <label>Catatan (Opsional)</label>
          <input id="mf-note" value="${esc(currentRecipe.note)}" placeholder="Contoh: Aplikasi kocor sore hari">
        </div>
        
        <div class="section-head" style="margin-top:20px">
          <h4>Fase & Komposisi</h4>
          <button class="btn small outline" id="mf-add-phase">+ Fase</button>
        </div>
        
        <div id="mf-phase-list">
          ${currentRecipe.phases.map((phase, pIdx) => `
            <details class="card mf-phase-card" ${pIdx===0?'open':''}>
              <summary class="mf-phase-summary"><span><strong>Fase ${pIdx + 1} — ${esc(phase.name||'Belum dinamai')}</strong><small>${esc(phase.hstStart)}–${esc(phase.hstEnd)} ${esc(CropEngine.ageLabel(season))}</small></span><span class="mf-phase-chevron" aria-hidden="true">⌄</span></summary>
              <div class="mf-phase-actions"><button type="button" class="mf-phase-delete" data-del-phase="${pIdx}">Hapus fase</button></div>
              <div class="mf-phase-body">
              <div class="field-row">
                <div class="field"><label>Nama Fase</label><input value="${esc(phase.name)}" data-p-input="name" data-p-idx="${pIdx}"></div>
                <div class="field"><label>${esc(CropEngine.ageLabel(season))} (Awal - Akhir)</label>
                  <div class="mf-hst-range"><input type="number" value="${phase.hstStart}" data-p-input="hstStart" data-p-idx="${pIdx}" aria-label="HST awal"><span>–</span><input type="number" value="${phase.hstEnd}" data-p-input="hstEnd" data-p-idx="${pIdx}" aria-label="HST akhir"></div>
                </div>
              </div>
              
              <div class="field-row" style="margin-top:8px">
                <div class="field"><label>Dosis Campuran (g/tanaman)</label><input type="number" step="0.01" value="${phase.dosePerPlant}" data-p-input="dosePerPlant" data-p-idx="${pIdx}"></div>
                <div class="field"><label>Volume Larutan (ml/tanaman)</label><input type="number" step="0.01" value="${phase.waterPerPlant}" data-p-input="waterPerPlant" data-p-idx="${pIdx}"></div>
              </div>
              <div class="field">
                <label>Populasi Tanaman</label>
                <input type="number" value="${phase.population}" data-p-input="population" data-p-idx="${pIdx}" placeholder="${season ? season.population : '0'}">
              </div>

              <div style="margin-top:12px; background:#fff; padding:10px; border-radius:8px;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                  <span class="tiny" style="font-weight:bold">Komposisi Pupuk</span>
                  <button class="btn small nutrition-add" data-add-item="${pIdx}">+ Pupuk</button>
                </div>
                
                <div class="mf-product-list" data-p-idx="${pIdx}">
                ${phase.items.map((item, iIdx) => `
                  <div class="mf-product-row mf-fertilizer-row">
                    <select data-i-input="fertId" data-fertilizer-picker data-p-idx="${pIdx}" data-i-idx="${iIdx}">
                      <option value="">Pilih produk pupuk</option>
                      ${fertilizers.map(f => `<option value="${esc(f.id)}" ${String(item.fertId) === String(f.id) ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}
                    </select>
                    <div class="mf-fertilizer-ratio"><input type="number" placeholder="Rasio" value="${item.ratio}" data-i-input="ratio" data-p-idx="${pIdx}" data-i-idx="${iIdx}" min="1"></div>
                    <button type="button" class="btn small nutrition-trash" data-del-item="${pIdx}-${iIdx}" aria-label="Hapus pupuk" title="Hapus pupuk">▤</button>
                  </div>
                `).join('')}
                </div>
                
                <div id="mf-calc-res-${pIdx}" style="margin-top:10px; font-size:12px; border-top:1px dashed #ccc; padding-top:10px;"></div>
              </div>
              </div>
            </details>
          `).join('')}
        </div>
        <button class="btn nutrition-cta mf-save-sticky" id="mf-save" style="margin-top:20px">Simpan Resep</button>
      `;

      modal(isEdit ? 'Edit Resep Campuran' : 'Buat Resep Campuran', formHTML, (b, close) => {
        
        // Fungsi untuk menghitung dan me-render hasil kalkulasi secara live
        const updateCalculations = () => {
          currentRecipe.phases.forEach((phase, pIdx) => {
            const el = b.querySelector(`#mf-calc-res-${pIdx}`);
            if (!el) return;
            
            const totalRatio = phase.items.reduce((a, c) => a + num(c.ratio), 0);
            const totalMix = num(phase.dosePerPlant) * num(phase.population);
            const totalWater = (num(phase.waterPerPlant) * num(phase.population)) / 1000;

            if (totalMix <= 0) {
              el.innerHTML = '<span class="muted">Masukkan dosis & populasi untuk melihat kalkulasi.</span>';
              return;
            }

            let html = `<div class="mf-total-highlight"><span>Total Campuran</span><strong>${fmtNum(totalMix, 2)} g</strong><small>Total Air · ${fmtNum(totalWater, 2)} L</small></div>`;
            html += `<div class="mf-composition-list">`;
            phase.items.forEach(item => {
              const fert = fertilizers.find(f => String(f.id) === String(item.fertId));
              if (fert && totalRatio > 0) {
                const reqGram = (num(item.ratio) / totalRatio) * totalMix;
                html += `<div class="mf-composition-item"><span>${esc(fert.name)}</span><strong>${fmtNum(reqGram, 2)} g</strong></div>`;
              }
            });
            html += `</div>`;
            
            // Peringatan ketidakcocokan
            const warnings = NutritionEngine.checkIncompatibility(phase.items.map(i => fertilizers.find(f => String(f.id) === String(i.fertId))?.name).filter(Boolean));
            if (warnings.length) {
              html += `<div style="color:var(--red); font-size:10px; margin-top:6px;">⚠ ${warnings.join('<br>⚠ ')}</div>`;
            }

            el.innerHTML = html;
          });
        };

        // Event listener untuk perubahan input secara langsung (tanpa perlu submit)
        const bindLiveEvents = () => {
          b.querySelectorAll('[data-p-input]').forEach(input => {
            input.oninput = (e) => {
              const pIdx = parseInt(e.target.dataset.pIdx);
              const key = e.target.dataset.pInput;
              currentRecipe.phases[pIdx][key] = e.target.value;
              updateCalculations();
            };
          });

          b.querySelectorAll('[data-i-input]').forEach(input => {
            input.onchange = (e) => {
              const pIdx = parseInt(e.target.dataset.pIdx);
              const iIdx = parseInt(e.target.dataset.iIdx);
              const key = e.target.dataset.iInput;
              currentRecipe.phases[pIdx].items[iIdx][key] = e.target.value;
              updateCalculations();
            };
          });

          b.querySelectorAll('[data-add-item]').forEach(btn => {
            btn.onclick = (e) => {
              const pIdx = parseInt(e.target.dataset.addItem);
              currentRecipe.phases[pIdx].items.push({ fertId: '', ratio: 1 });
              renderForm(); // Re-render form
            };
          });

          b.querySelectorAll('[data-del-item]').forEach(btn => {
            btn.onclick = (e) => {
              const [pIdx, iIdx] = e.target.dataset.delItem.split('-').map(Number);
              currentRecipe.phases[pIdx].items.splice(iIdx, 1);
              renderForm();
            };
          });

          b.querySelectorAll('[data-del-phase]').forEach(btn => {
            btn.onclick = (e) => {
              e.preventDefault();
              e.stopPropagation();
              const pIdx = parseInt(e.currentTarget.dataset.delPhase);
              if (currentRecipe.phases.length <= 1) return toast('Resep minimal memiliki satu fase');
              currentRecipe.phases.splice(pIdx, 1);
              renderForm();
            };
          });
        };

        // --- Simpan Data ---
        b.querySelector('#mf-name').oninput = (e) => currentRecipe.name = e.target.value;
        b.querySelector('#mf-note').oninput = (e) => currentRecipe.note = e.target.value;

        b.querySelector('#mf-add-phase').onclick = () => {
          currentRecipe.phases.push({ id: uid('mfp'), name: 'Fase Baru', hstStart: 0, hstEnd: 0, dosePerPlant: 0, waterPerPlant: 0, population: season ? season.population : 0, items: [] });
          renderForm();
        };

        b.querySelector('#mf-save').onclick = async () => {
          if (!currentRecipe.name || !currentRecipe.name.trim()) return toast('Nama resep wajib diisi');
          if (!Array.isArray(currentRecipe.phases) || !currentRecipe.phases.length) return toast('Resep minimal memiliki satu fase');
          for (const phase of currentRecipe.phases) {
            const hs=Number(phase.hstStart), he=Number(phase.hstEnd);
            if (!phase.name || !Number.isInteger(hs) || !Number.isInteger(he) || hs<0 || he<hs || num(phase.dosePerPlant)<=0 || num(phase.waterPerPlant)<=0 || num(phase.population)<=0) return toast('Setiap fase harus memiliki HST valid, dosis/tanaman, volume air/tanaman, dan populasi lebih dari 0');
            if (!Array.isArray(phase.items) || !phase.items.length || phase.items.some(i=>!i.fertId || num(i.ratio)<=0)) return toast('Setiap fase harus memiliki pupuk dan rasio lebih dari 0');
          }
          try {
            await put('mixed_recipes', currentRecipe);
            close();
            toast('Resep berhasil disimpan');
            MixedFertilizer.render(mainContainer, season);
          } catch(error) { console.error(error); toast('Resep gagal disimpan: '+(error.message||error)); }
        };

        bindLiveEvents();
        updateCalculations();
        b.querySelectorAll('.mf-phase-card').forEach((el, i) => { el.open = previousOpenPhases.includes(i) || (previousOpenPhases.length === 0 && i === 0); });
        b.querySelectorAll('.mf-product-list').forEach(el => { el.scrollTop = Number(previousProductScrolls.find(([p]) => p === el.dataset.pIdx)?.[1] || 0); });
        b.scrollTop = previousScrollTop;
        if (focusState) {
          let target = focusState.id ? b.querySelector('#' + CSS.escape(focusState.id)) : null;
          if (!target && focusState.pInput) target = b.querySelector('[data-p-input="' + focusState.pInput + '"][data-p-idx="' + focusState.pIdx + '"]');
          if (!target && focusState.iInput) target = b.querySelector('[data-i-input="' + focusState.iInput + '"][data-p-idx="' + focusState.pIdx + '"][data-i-idx="' + focusState.iIdx + '"]');
          if (target) target.focus({ preventScroll: true });
        }
      });
    };

    renderForm();
  },

  // Snapshot komposisi fase untuk dipakai jadwal dan Item SOP.
  phaseSnapshot(recipe, phase, fertilizers=[], populationOverride=null) {
    if(!recipe || !phase) return null;
    const items=Array.isArray(phase.items)?phase.items:[];
    const totalRatio=items.reduce((sum,item)=>sum+num(item.ratio),0);
    const dosePerPlant=num(phase.dosePerPlant);
    const configuredPopulation=num(phase.population);
    const requestedPopulation=num(populationOverride);
    // Populasi musim aktif mengalahkan populasi template resep. Ini mencegah
    // total kebutuhan bahan/air memakai populasi dari musim saat resep dibuat.
    const population=requestedPopulation>0?requestedPopulation:configuredPopulation;
    const waterPerPlant=num(phase.waterPerPlant);
    return {
      recipeId:recipe.id, recipeName:recipe.name, phaseId:phase.id||'', phaseName:phase.name||'',
      hstStart:num(phase.hstStart), hstEnd:num(phase.hstEnd), dosePerPlant,
      sourcePopulation:configuredPopulation||null, population, waterPerPlant,
      totalMixGrams:dosePerPlant*population, totalWaterL:waterPerPlant*population/1000,
      items:items.map(item=>{
        const fert=fertilizers.find(f=>String(f.id)===String(item.fertId));
        const ratio=num(item.ratio), share=totalRatio>0?ratio/totalRatio:0;
        return {fertId:item.fertId, productId:fert?('fertilizer:'+String(fert.id)):'', name:fert?.name||item.name||'Pupuk tidak ditemukan', ratio,
          gramsPerPlant:share*dosePerPlant, gramsTotal:share*dosePerPlant*population};
      })
    };
  },

  // Fungsi untuk membuat jadwal pemupukan dari sebuah resep
  async scheduleRecipe(recipe, mainContainer, season) {
    if (!season) return toast('Pilih musim tanam terlebih dahulu');

    const formHTML = `
      <p>Buat jadwal dari resep: <strong>${esc(recipe.name)}</strong></p>
      <div class="field">
        <label>Pilih Fase</label>
        <select id="sch-phase">${recipe.phases.map((p, i) => `<option value="${i}">${esc(p.name)} (${p.hstStart}-${p.hstEnd} ${esc(CropEngine.ageLabel(season))})</option>`).join('')}</select>
      </div>
      <div class="field">
        <label>Tanggal Eksekusi</label>
        <input type="date" id="sch-date" value="${todayISO()}">
      </div>
      <div class="notice green-notice tiny">
        Sistem akan menyimpan *snapshot* perhitungan kebutuhan pupuk dan air ke dalam jadwal. Perubahan resep di masa depan tidak akan mengubah jadwal ini.
      </div>
      <button class="btn" id="sch-save">Buat Jadwal</button>
    `;

    modal('Jadwalkan Pemupukan', formHTML, async (b, close) => {
      b.querySelector('#sch-save').onclick = async () => {
        const phaseIdx = parseInt(b.querySelector('#sch-phase').value);
        const date = b.querySelector('#sch-date').value;
        if(!date) return toast('Tanggal eksekusi wajib diisi');
        const phase = recipe.phases[phaseIdx];
        if(!phase) return toast('Fase resep tidak ditemukan');
        const fertilizers = await getAll('fertilizers');
        const snapshot = this.phaseSnapshot(recipe, phase, fertilizers, season.population);
        if(!snapshot || !snapshot.items.length || snapshot.items.some(x=>x.name==='Pupuk tidak ditemukan')) return toast('Komposisi resep tidak valid atau produk pupuk sudah tidak tersedia');
        if(snapshot.items.some(x=>x.ratio<=0) || snapshot.items.reduce((sum,x)=>sum+x.ratio,0)<=0) return toast('Rasio pupuk harus lebih dari 0');
        const doseString = snapshot.items.map(x=>`${x.name}: ${fmtNum(x.gramsTotal,2)} g`).join(' | ');
        const noteStr = `Total Air: ${fmtNum(snapshot.totalWaterL,2)} L (${fmtNum(snapshot.waterPerPlant,0)} ml/tanaman @ ${fmtNum(snapshot.population,0)} tanaman)`;
        try { await put('activities', {
          id:uid('act'), seasonId:season.id, title:`Pemupukan Campuran: ${recipe.name}`,
          type:'Pemupukan', date, time:'07:00', hst:CropEngine.hstOf(season,date),
          productName:snapshot.items.map(x=>x.name).join(', '), dose:doseString, products:snapshot.items,
          mixedRecipeSnapshot:snapshot, doseActual:'', waterVolume:noteStr,
          note:`Resep: ${recipe.name} | Fase: ${phase.name}`, cost:0,
          status:date<todayISO()?'terlambat':(date===todayISO()?'hariini':'terjadwal'), source:'recipe'
        }); } catch(error) { console.error(error); return toast('Jadwal gagal disimpan: '+(error.message||error)); }

        close();
        toast('Jadwal pemupukan berhasil dibuat');
        Router.go('activity');
      };
    });
  }
};