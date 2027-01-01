(function(){
  const L = CFG.labels || {};
  const m = boot();
  m.innerHTML = `<div class="card">
    <div class="drop" id="drop"><b>📄 ${esc(L.pick||'')}</b>${esc(L.pickHint||'')}</div>
    <div class="note" id="info"></div>
    <div class="field" style="margin-top:12px"><label>${esc(L.rangeLabel||'')}</label>
      <input type="text" id="range" value="1-3" inputmode="numeric" autocomplete="off">
      <div class="note">${esc(L.rangeHint||'')}</div>
    </div>
    <div class="field"><label>${esc(L.direction||'')}</label>
      <div class="seg" id="dir">
        <button data-v="-90">${esc(L.left90||'')}</button>
        <button data-v="90" class="on">${esc(L.right90||'')}</button>
        <button data-v="180">${esc(L.turn180||'')}</button>
      </div>
    </div>
    <div class="row">
      <button class="btn grad" id="apply">${esc(L.apply||'')}</button>
      <button class="btn ghost" id="reset">${esc(L.reset||'')}</button>
    </div>
    <div class="err" id="err"></div>
  </div>
  <div class="card">
    <div class="result"><div class="lbl">${esc(L.result||'')}</div><div class="big" id="big">—</div><div class="sub" id="sub"></div></div>
  </div>
  <div class="card">
    <h2>${esc(L.preview||'')}</h2>
    <div id="pages"><div class="note">${esc(L.noFile||'')}</div></div>
    <button class="btn grad" id="dl" disabled style="margin-top:10px">${esc(L.savePdf||'')}</button>
  </div>`;
  let state = null, delta = 90;
  function err(msg){ const e = $('#err'); if(!msg){ e.style.display='none'; e.textContent=''; } else { e.style.display='block'; e.textContent = msg; } }
  function parseRange(str, max){
    str = String(str == null ? '' : str).trim();
    if(!str) return Array.from({length:max}, function(_,i){ return i; });
    const seen = {}, res = [];
    for(const raw of str.split(/[,;\s]+/)){
      if(!raw) continue;
      const m = raw.match(/^(\d+)(?:\s*[-–—]\s*(\d+))?$/);
      if(!m) throw new Error((L.badRange||'') + ' “' + raw + '”');
      let a = +m[1], b = m[2] ? +m[2] : a;
      if(a > b){ const t = a; a = b; b = t; }
      if(a < 1 || b > max) throw new Error((L.badRange||'') + ' ' + a + '–' + b + ' / ' + max);
      for(let p = a; p <= b; p++){ const i = p - 1; if(!seen[i]){ seen[i] = 1; res.push(i); } }
    }
    if(!res.length) throw new Error(L.badRange||'');
    return res;
  }
  function render(){
    if(!state) return;
    const html = state.pages.map(function(p, i){
      const final = ((p.base + p.delta) % 360 + 360) % 360;
      const changed = p.delta !== 0;
      return '<div class="fileitem"><span style="font-size:18px">📄</span><span class="n">' + esc(L.page||'') + ' ' + (i + 1) + '</span><span class="badge"' + (changed ? ' style="background:var(--p);color:#fff"' : '') + '>' + p.base + '° → ' + final + '°</span></div>';
    }).join('');
    $('#pages').innerHTML = html;
    const count = state.pages.filter(function(p){ return p.delta !== 0; }).length;
    $('#big').innerHTML = count + '<small> ' + esc(L.rotatedPages||'') + '</small>';
    const angles = Array.from(new Set(state.pages.filter(function(p){ return p.delta !== 0; }).map(function(p){ return ((p.base + p.delta) % 360 + 360) % 360; })));
    $('#sub').textContent = count ? state.pages.length + ' ' + (L.totalPages||'') + ' · ' + (L.angle||'') + ' ' + angles.map(function(a){ return a + '°'; }).join(', ') : (L.noChange||'');
    $('#dl').disabled = count === 0;
  }
  async function loadFile(f){
    err(''); state = null; $('#dl').disabled = true;
    try{
      const buf = await f.arrayBuffer();
      const { PDFDocument } = PDFLib;
      const doc = await PDFDocument.load(buf, {ignoreEncryption:true});
      if(doc.isEncrypted) throw new Error(L.encrypted||'');
      const pages = doc.getPages().map(function(p){
        let base = 0; try{ base = ((p.getRotation().angle % 360) + 360) % 360; }catch(e){}
        return {base: base, delta: 0};
      });
      state = {name: f.name || 'dokumen.pdf', bytes: buf, pages: pages};
      $('#info').textContent = state.name + ' · ' + pages.length + ' ' + (L.totalPages||'');
      render(); $('#big').textContent = '—'; $('#sub').textContent = ''; return true;
    }catch(e){ $('#info').textContent = ''; $('#pages').innerHTML = '<div class="note">' + esc(L.noFile||'') + '</div>'; err((L.badPdf||'') + ' ' + (e.message||e)); return false; }
  }
  function apply(){
    if(!state){ err(L.noFile||''); return; }
    try{
      err('');
      const idxs = parseRange($('#range').value, state.pages.length);
      idxs.forEach(function(i){ state.pages[i].delta = ((state.pages[i].delta + delta) % 360 + 360) % 360; });
      render();
    }catch(e){ err(e.message||e); }
  }
  function reset(){ if(!state) return; state.pages.forEach(function(p){ p.delta = 0; }); err(''); render(); }
  async function save(){
    if(!state){ return; }
    err(''); $('#dl').disabled = true;
    try{
      const { PDFDocument, degrees } = PDFLib;
      const doc = await PDFDocument.load(state.bytes, {ignoreEncryption:true});
      const pages = doc.getPages();
      pages.forEach(function(p, i){
        const st = state.pages[i]; if(!st) return;
        const final = ((st.base + st.delta) % 360 + 360) % 360;
        p.setRotation(degrees(final));
      });
      const b = await doc.save();
      const name = state.name.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]+/g, '-') + '-rotated.pdf';
      saveBlob(new Blob([b], {type:'application/pdf'}), name);
    }catch(e){ err(e.message||e); }
    finally{ $('#dl').disabled = state.pages.filter(function(p){ return p.delta !== 0; }).length === 0; }
  }
  $$('#dir button').forEach(function(b){
    b.onclick = function(){
      $$('#dir button').forEach(function(x){ x.classList.remove('on'); });
      b.classList.add('on'); delta = parseInt(b.dataset.v, 10);
    };
  });
  $('#drop').onclick = function(){ pickFiles('application/pdf', false).then(function(fs){ if(fs.length) loadFile(fs[0]); }); };
  $('#apply').onclick = apply; $('#reset').onclick = reset; $('#dl').onclick = save;
  if(isDemo()){
    (async function(){
      try{
        const { PDFDocument, StandardFonts, rgb } = PDFLib;
        const d = await PDFDocument.create(); const f = await d.embedFont(StandardFonts.HelveticaBold); const fr = await d.embedFont(StandardFonts.Helvetica);
        for(let i = 1; i <= 5; i++){
          const p = d.addPage([595, 842]);
          p.drawText('Dokumen demo - halaman ' + i, {x: 52, y: 760, size: 21, font: f, color: rgb(.12,.2,.4)});
          p.drawText('Putar halaman yang benar-benar miring agar saat dibaca di HP kembali tegak.', {x: 52, y: 726, size: 11, font: fr, color: rgb(.35,.4,.5)});
          p.drawRectangle({x: 52, y: 200, width: 490, height: 450, borderColor: rgb(.75,.8,.92), borderWidth: 1, color: rgb(.97,.98,1)});
        }
        const b = await d.save();
        const ok = await loadFile(new File([b], 'surat-demo.pdf', {type:'application/pdf'}));
        if(ok){ $('#range').value = '1-3'; apply(); }
      }catch(e){ err(String(e.message||e)); }
    })();
  }
})();
