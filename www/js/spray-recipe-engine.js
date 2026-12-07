/* ============ SPRAY RECIPE ENGINE ============ */
/*
 * Model penyemprotan terpisah dari resep kocor legacy.
 * Dosis disimpan per liter; satuan produk tidak pernah diasumsikan gram.
 */
const SprayRecipeEngine = {
  productTypes:['fertilizer','zpt','pesticide'],
  normalizeUnit(unit){
    const value=String(unit||'').trim().toLowerCase().replace(/\s+/g,'');
    const aliases={gram:'g',grams:'g',gr:'g',kilogram:'kg',kilograms:'kg',mililiter:'ml',milliliter:'ml',milliliters:'ml',liter:'l',litre:'l',litres:'l'};
    const normalized=aliases[value]||value;\n    return normalized==='g/l'?'g/L':normalized==='ml/l'?'ml/L':normalized;
  },
  async catalog(){
    const rows=await ProductMapping.catalog();
    return rows.filter(row=>this.productTypes.includes(row.masterType));
  },
  createPhase(overrides={}){
    return {
      id:uid('mfp'), name:'Fase 1', hstStart:0, hstEnd:0,
      applicationType:'spray', waterVolumeL:0, items:[], ...clone(overrides)
    };
  },
  createItem(overrides={}){
    return {productId:'', productType:'fertilizer', dosePerLiter:0, doseUnit:'g/L', ...clone(overrides)};
  },
  validate(phase, catalog=[]){
    if(!phase||phase.applicationType!=='spray') throw new Error('Jenis aplikasi penyemprotan tidak valid.');
    const water=Number(phase.waterVolumeL);
    if(!Number.isFinite(water)||water<=0) throw new Error('Volume air penyemprotan harus lebih dari 0 liter.');
    if(!Array.isArray(phase.items)||!phase.items.length) throw new Error('Tambahkan minimal satu produk penyemprotan.');
    for(const item of phase.items){
      const dose=Number(item.dosePerLiter);
      if(!this.productTypes.includes(item.productType)) throw new Error('Kategori produk penyemprotan tidak valid.');
      if(!Number.isFinite(dose)||dose<=0) throw new Error('Dosis setiap produk harus lebih dari 0 per liter.');
      const unit=this.normalizeUnit(item.doseUnit);
      const expected=unit==='g/L'?'g/L':unit==='ml/L'?'ml/L':'';
      if(!expected) throw new Error('Satuan dosis harus g/L atau ml/L.');
      const product=catalog.find(row=>String(row.productId)===String(item.productId));
      if(!product||product.masterType!==item.productType) throw new Error('Produk master tidak ditemukan atau kategorinya tidak sesuai.');
    }
    return true;
  },
  calculate(phase, catalog=[]){
    const water=Number(phase?.waterVolumeL)||0;
    return (Array.isArray(phase?.items)?phase.items:[]).map(item=>{
      const unit=this.normalizeUnit(item.doseUnit);
      const dose=Number(item.dosePerLiter)||0;
      const product=catalog.find(row=>String(row.productId)===String(item.productId));
      return {
        productId:item.productId, productType:item.productType,
        name:product?.name||item.name||'Produk tidak ditemukan',
        dosePerLiter:dose, doseUnit:unit,
        waterVolumeL:water, requiredQuantity:dose*water,
        requiredUnit:unit==='g/L'?'g':'ml'
      };
    });
  },
  snapshot(recipe, phase, catalog=[]){
    this.validate(phase,catalog);
    const items=this.calculate(phase,catalog);
    return {
      schemaVersion:1, applicationType:'spray',
      recipeId:recipe?.id||'', recipeName:recipe?.name||'',
      phaseId:phase.id||'', phaseName:phase.name||'',
      hstStart:Number(phase.hstStart)||0, hstEnd:Number(phase.hstEnd)||0,
      waterVolumeL:Number(phase.waterVolumeL),
      items:items.map(item=>({...item}))
    };
  },
  formatDose(item){
    return `${item.name}: ${item.dosePerLiter} ${item.doseUnit} · total ${item.requiredQuantity} ${item.requiredUnit}`;
  }
};
