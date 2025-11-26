// 完整最终版脚本：支持可输入下拉（input + datalist），双向实时换算，左右互换，中心国旗显示，筛选，响应式。
// 增加输入上限检查（MAX_INPUT），并修复 number-input 在赋值带千分位逗号时可能导致空白的问题（改为 text 输入）。
// 新增：当用户选择/更改中心货币后，自动将计算器左侧“从”货币设置为该基准货币（并尝试计算）。

(function(){
  const cfgPath = '/js/config.json';

  // DOM
  const centerInput = document.getElementById('center-currency-input');
  const centerOptions = document.getElementById('center-options');
  const centerFlagImg = document.getElementById('center-flag');
  const centerFlagLabel = document.getElementById('center-flag-label');

  const fromInput = document.getElementById('from-currency-input');
  const fromOptions = document.getElementById('from-options');
  const fromAmount = document.getElementById('from-amount');

  const toInput = document.getElementById('to-currency-input');
  const toOptions = document.getElementById('to-options');
  const toAmount = document.getElementById('to-amount');

  const computeBtn = document.getElementById('compute-btn');
  const clearBtn = document.getElementById('clear-btn');
  const swapBtn = document.getElementById('swap-btn');

  const lastUpdateEl = document.getElementById('last-update');
  const baseInfoEl = document.getElementById('base-info');
  const calcMeta = document.getElementById('calc-meta');
  const calcErrorEl = document.getElementById('calc-error');

  const ratesGrid = document.getElementById('rates-grid');
  const searchInput = document.getElementById('rate-search');
  const clearSearchBtn = document.getElementById('clear-search');
  const noResultsEl = document.getElementById('no-results');

  // state
  let config = null;
  let API_KEY = '';
  let rates = {};           // conversion_rates: 1 BASE = rates[CUR]
  let baseCode = 'USD';
  let lastUpdateUTC = '';
  let allCodes = [];

  // maximum allowed input (per single input)
  const MAX_INPUT = 1000000000000; // 1,000,000,000,000

  // mapping currency -> flag (representative country)
  const currencyToFlag = {
    "USD":"us","AED":"ae","AFN":"af","ALL":"al","AMD":"am","ANG":"cw","AOA":"ao","ARS":"ar",
    "AUD":"au","AWG":"aw","AZN":"az","BAM":"ba","BBD":"bb","BDT":"bd","BGN":"bg","BHD":"bh",
    "BIF":"bi","BMD":"bm","BND":"bn","BOB":"bo","BRL":"br","BSD":"bs","BTN":"bt","BWP":"bw",
    "BYN":"by","BZD":"bz","CAD":"ca","CDF":"cd","CHF":"ch","CLF":"cl","CLP":"cl","CNH":"hk",
    "CNY":"cn","COP":"co","CRC":"cr","CUP":"cu","CVE":"cv","CZK":"cz","DJF":"dj","DKK":"dk",
    "DOP":"do","DZD":"dz","EGP":"eg","ERN":"er","ETB":"et","EUR":"eu","FJD":"fj","FKP":"fk",
    "FOK":"fo","GBP":"gb","GEL":"ge","GGP":"gg","GHS":"gh","GIP":"gi","GMD":"gm","GNF":"gn",
    "GTQ":"gt","GYD":"gy","HKD":"hk","HNL":"hn","HRK":"hr","HTG":"ht","HUF":"hu","IDR":"id",
    "ILS":"il","IMP":"im","INR":"in","IQD":"iq","IRR":"ir","ISK":"is","JEP":"je","JMD":"jm",
    "JOD":"jo","JPY":"jp","KES":"ke","KGS":"kg","KHR":"kh","KID":"ki","KMF":"km","KRW":"kr",
    "KWD":"kw","KYD":"ky","KZT":"kz","LAK":"la","LBP":"lb","LKR":"lk","LRD":"lr","LSL":"ls",
    "LYD":"ly","MAD":"ma","MDL":"md","MGA":"mg","MKD":"mk","MMK":"mm","MNT":"mn","MOP":"mo",
    "MRU":"mr","MUR":"mu","MVR":"mv","MWK":"mw","MXN":"mx","MYR":"my","MZN":"mz","NAD":"na",
    "NGN":"ng","NIO":"ni","NOK":"no","NPR":"np","NZD":"nz","OMR":"om","PAB":"pa","PEN":"pe",
    "PGK":"pg","PHP":"ph","PKR":"pk","PLN":"pl","PYG":"py","QAR":"qa","RON":"ro","RSD":"rs",
    "RUB":"ru","RWF":"rw","SAR":"sa","SBD":"sb","SCR":"sc","SDG":"sd","SEK":"se","SGD":"sg",
    "SHP":"sh","SLE":"sl","SLL":"sl","SOS":"so","SRD":"sr","SSP":"ss","STN":"st","SYP":"sy",
    "SZL":"sz","THB":"th","TJS":"tj","TMT":"tm","TND":"tn","TOP":"to","TRY":"tr","TTD":"tt",
    "TVD":"tv","TWD":"tw","TZS":"tz","UAH":"ua","UGX":"ug","UYU":"uy","UZS":"uz","VES":"ve",
    "VND":"vn","VUV":"vu","WST":"ws","YER":"ye","ZAR":"za","ZMW":"zm","ZWG":"zw","ZWL":"zw",
    // multi-country representative mappings
    "XAF":"cm",   // 中非法郎 -> 喀麦隆
    "XOF":"ci",   // 西非法郎 -> 科特迪瓦
    "XPF":"nc",   // CFP -> 新喀里多尼亚
    "XCD":"ag",   // 东加勒比元 -> 安提瓜和巴布达
    "XDR":"us",   // SDR -> 美国（代表性，可替换）
    "XCG":"cw"    // 加勒比盾 -> 库拉索
  };

  // helpers
  function debounce(fn, wait=180){ let t=null; return (...a)=>{ clearTimeout(t); t=setTimeout(()=>fn(...a), wait); }; }

  // load config
  loadConfig(cfgPath).then(cfg=>{
    config = cfg;
    API_KEY = (cfg && cfg.API_KEY) || '';
    if(!API_KEY) { alert('请在 /js/config.json 中配置 API_KEY'); return; }
    initDefaultInputs();
    loadAndRender(baseCode);
  }).catch(err=>{
    console.error('加载 config 失败', err);
    alert('无法加载 /js/config.json');
  });

  // initial default values
  function initDefaultInputs(){
    centerInput.value = baseCode;
    fromInput.value = 'CNY';
    toInput.value = 'USD';
    fromAmount.value = '';
    toAmount.value = '';
  }

  // fetch rates and render
  async function loadAndRender(base){
    try{
      const data = await fetchRates(API_KEY, base);
      if(!data || data.result !== 'success'){ console.error('API error', data); alert('汇率 API 返回错误'); return; }
      rates = data.conversion_rates || {};
      lastUpdateUTC = data.time_last_update_utc || '';
      allCodes = Object.keys(rates).sort((a,b)=> a.localeCompare(b));
      populateDatalists(allCodes);
      // ensure inputs exist in list
      if(!allCodes.includes(centerInput.value.toUpperCase())) centerInput.value = base;
      baseCode = base;
      updateMetaDisplay();
      renderRateCards(rates, base);
      renderCenterFlag();
      // update calc meta and compute if amounts present
      if(fromAmount.value) computeFromTo();
      else if(toAmount.value) computeToFrom();
    }catch(e){
      console.error('loadAndRender error', e);
      alert('获取汇率失败');
    }
  }

  async function fetchRates(apiKey, base){
    const url = `https://v6.exchangerate-api.com/v6/${apiKey}/latest/${encodeURIComponent(base)}`;
    const res = await fetch(url, {cache: "no-store"});
    if(!res.ok) throw new Error('fetch failed ' + res.status);
    return res.json();
  }

  function populateDatalists(codes){
    // populate three datalists
    centerOptions.innerHTML = '';
    fromOptions.innerHTML = '';
    toOptions.innerHTML = '';
    const frag1 = document.createDocumentFragment();
    const frag2 = document.createDocumentFragment();
    const frag3 = document.createDocumentFragment();
    for(const c of codes){
      const o1 = document.createElement('option'); o1.value = c; frag1.appendChild(o1);
      const o2 = document.createElement('option'); o2.value = c; frag2.appendChild(o2);
      const o3 = document.createElement('option'); o3.value = c; frag3.appendChild(o3);
    }
    centerOptions.appendChild(frag1);
    fromOptions.appendChild(frag2);
    toOptions.appendChild(frag3);
  }

  function updateMetaDisplay(){
    lastUpdateEl.textContent = lastUpdateUTC ? `更新时间：${lastUpdateUTC}` : '更新时间：--';
    baseInfoEl.textContent = `基准货币：${baseCode}`;
    updateCalcMeta();
  }

  function renderCenterFlag(){
    const code = (centerInput.value || '').toUpperCase();
    const url = getIconUrlByCode(code);
    centerFlagImg.src = url;
    centerFlagImg.onerror = ()=> { centerFlagImg.onerror = null; centerFlagImg.src = '/icons/xx.svg'; };
    const label = code ? `${code}` : '请选择中心货币';
    centerFlagLabel.textContent = label;
  }

  // compute helpers (prevent recursion)
  let isProgrammaticUpdate = false;

  function formatNumber(num){
    if(num === null || num === undefined || isNaN(num)) return '';
    // don't use toLocaleString with very large precisions that produce scientific notation
    if(Math.abs(num) >= 100) return Number(num.toFixed(2)).toLocaleString();
    if(Math.abs(num) >= 1) return Number(num.toFixed(4)).toLocaleString();
    return Number(num.toFixed(8)).toLocaleString();
  }

  function parseNumber(str){
    if(str === null || str === undefined || str === '') return NaN;
    // remove commas and spaces
    const cleaned = String(str).replace(/[,\s]/g, '');
    return parseFloat(cleaned);
  }

  function showCalcError(msg){
    calcErrorEl.textContent = msg;
    calcErrorEl.hidden = false;
  }
  function clearCalcError(){
    calcErrorEl.textContent = '';
    calcErrorEl.hidden = true;
  }

  // When user edits left amount -> compute right
  function computeFromTo(){
    clearCalcError();
    if(isProgrammaticUpdate) return;
    const fCode = (fromInput.value || '').toUpperCase();
    const tCode = (toInput.value || '').toUpperCase();
    const amtRaw = fromAmount.value;
    const amt = parseNumber(amtRaw);
    if(!rates || !rates[fCode] || !rates[tCode] || isNaN(amt)) {
      // if user typed invalid but numeric, just clear other
      updateCalcMeta();
      return;
    }
    if(Math.abs(amt) > MAX_INPUT){
      showCalcError(`输入超出允许范围，最大允许：${MAX_INPUT.toLocaleString()}`);
      isProgrammaticUpdate = true;
      toAmount.value = '';
      isProgrammaticUpdate = false;
      return;
    }
    const rateFactor = rates[tCode] / rates[fCode];
    const result = amt * rateFactor;
    isProgrammaticUpdate = true;
    toAmount.value = result === 0 ? '0' : formatNumber(result);
    isProgrammaticUpdate = false;
    calcMeta.textContent = `1 ${fCode} = ${formatNumber(rateFactor)} ${tCode}；（1 ${baseCode} = ${formatNumber(rates[tCode])} ${tCode}）`;
  }

  // When user edits right amount -> compute left
  function computeToFrom(){
    clearCalcError();
    if(isProgrammaticUpdate) return;
    const fCode = (fromInput.value || '').toUpperCase();
    const tCode = (toInput.value || '').toUpperCase();
    const amtRaw = toAmount.value;
    const amt = parseNumber(amtRaw);
    if(!rates || !rates[fCode] || !rates[tCode] || isNaN(amt)) {
      updateCalcMeta();
      return;
    }
    if(Math.abs(amt) > MAX_INPUT){
      showCalcError(`输入超出允许范围，最大允许：${MAX_INPUT.toLocaleString()}`);
      isProgrammaticUpdate = true;
      fromAmount.value = '';
      isProgrammaticUpdate = false;
      return;
    }
    const rateFactor = rates[fCode] / rates[tCode];
    const result = amt * rateFactor;
    isProgrammaticUpdate = true;
    fromAmount.value = result === 0 ? '0' : formatNumber(result);
    isProgrammaticUpdate = false;
    calcMeta.textContent = `1 ${tCode} = ${formatNumber(rateFactor)} ${fCode}；（1 ${baseCode} = ${formatNumber(rates[fCode])} ${fCode}）`;
  }

  function updateCalcMeta(){
    const f = (fromInput.value||'').toUpperCase();
    const t = (toInput.value||'').toUpperCase();
    if(!rates || !rates[f] || !rates[t]) { calcMeta.textContent = ''; return; }
    const r_f = rates[f], r_t = rates[t];
    const rate_ft = r_t / r_f;
    calcMeta.textContent = `基于 ${baseCode}：1 ${f} = ${formatNumber(rate_ft)} ${t} （1 ${baseCode} = ${formatNumber(r_t)} ${t}）`;
  }

  // render rate cards
  function renderRateCards(ratesObj, base){
    ratesGrid.innerHTML = '';
    noResultsEl.hidden = true;
    const codes = Object.keys(ratesObj).sort((a,b)=> a.localeCompare(b));
    const frag = document.createDocumentFragment();
    for(const code of codes){
      const rate = ratesObj[code];
      const inv = rate === 0 ? 0 : 1 / rate;

      const card = document.createElement('div');
      card.className = 'rate-card';
      card.dataset.code = code.toUpperCase();

      const flag = document.createElement('div');
      flag.className = 'rate-flag';
      const img = document.createElement('img');
      img.alt = code;
      img.src = getIconUrlByCode(code);
      img.onerror = function(){ this.onerror=null; this.src = '/icons/xx.svg'; };
      flag.appendChild(img);

      const body = document.createElement('div');
      body.className = 'rate-body';
      const codeEl = document.createElement('div');
      codeEl.className = 'code';
      codeEl.textContent = code + (code === base ? ' （基准）' : '');
      const valueEl = document.createElement('div');
      valueEl.className = 'value';
      valueEl.textContent = `1 ${base} = ${formatNumber(rate)} ${code}`;
      const invEl = document.createElement('div');
      invEl.className = 'inverse';
      invEl.textContent = `1 ${code} = ${formatNumber(inv)} ${base}`;

      body.appendChild(codeEl);
      body.appendChild(valueEl);
      body.appendChild(invEl);

      card.appendChild(flag);
      card.appendChild(body);

      frag.appendChild(card);
    }
    ratesGrid.appendChild(frag);
    // apply current filter if any
    const q = (searchInput.value || '').trim().toUpperCase();
    if(q) filterCards(q);
  }

  function getIconUrlByCode(code){
    const c = (code||'').toUpperCase();
    if(currencyToFlag[c]) return `/icons/${currencyToFlag[c].toLowerCase()}.svg`;
    // fallback to first two letters
    const fallback = c.slice(0,2).toLowerCase();
    return `/icons/${fallback}.svg`;
  }

  // filtering cards
  function filterCards(query){
    const q = (query || '').trim().toUpperCase();
    const cards = ratesGrid.querySelectorAll('.rate-card');
    let shown = 0;
    cards.forEach(card=>{
      const code = (card.dataset.code||'').toUpperCase();
      if(!q || code.indexOf(q) !== -1) { card.style.display = ''; shown++; }
      else card.style.display = 'none';
    });
    noResultsEl.hidden = shown > 0;
  }

  // swap currencies and amounts
  function swapCurrencies(){
    const aCode = fromInput.value || '';
    const bCode = toInput.value || '';
    const aAmt = fromAmount.value || '';
    const bAmt = toAmount.value || '';
    fromInput.value = bCode;
    toInput.value = aCode;
    // swap amounts keeping numeric values exact
    isProgrammaticUpdate = true;
    fromAmount.value = bAmt;
    toAmount.value = aAmt;
    isProgrammaticUpdate = false;
    updateCalcMeta();
  }

  // event bindings

  // center input: when user selects a code from datalist (or types exact code), change base and reload
  centerInput.addEventListener('change', async (e)=>{
    clearCalcError();
    const val = (centerInput.value||'').trim().toUpperCase();
    if(!val) return;
    if(val === baseCode) { renderCenterFlag(); return; }
    if(!allCodes.includes(val)){
      alert('无效的中心货币代码：' + val);
      return;
    }
    // change base: fetch new rates
    baseCode = val;
    centerInput.value = val;
    await loadAndRender(val);

    // 新增：自动把计算器的“从”货币设为新基准（并尝试重新计算）
    fromInput.value = baseCode;
    updateCalcMeta();
    if(fromAmount.value) computeFromTo();
  });
  centerInput.addEventListener('input', ()=> { renderCenterFlag(); }); // live preview flag while typing

  // from/to input currency change -> update meta and attempt compute
  fromInput.addEventListener('change', ()=> {
    clearCalcError();
    updateCalcMeta();
    if(fromAmount.value) computeFromTo();
  });
  toInput.addEventListener('change', ()=> {
    clearCalcError();
    updateCalcMeta();
    if(toAmount.value) computeToFrom();
  });

  // amounts: two-way realtime
  fromAmount.addEventListener('input', debounce(()=> {
    clearCalcError();
    computeFromTo();
  }, 80));

  toAmount.addEventListener('input', debounce(()=> {
    clearCalcError();
    computeToFrom();
  }, 80));

  // compute button -> force compute left->right
  computeBtn.addEventListener('click', ()=> computeFromTo());

  clearBtn.addEventListener('click', ()=> {
    fromAmount.value = '';
    toAmount.value = '';
    calcMeta.textContent = '';
    clearCalcError();
  });

  swapBtn.addEventListener('click', ()=> {
    swapCurrencies();
  });

  // search filter box
  searchInput.addEventListener('input', debounce((e)=>{
    filterCards(e.target.value || '');
  }, 120));
  clearSearchBtn.addEventListener('click', ()=> { searchInput.value = ''; filterCards(''); searchInput.focus(); });

  // allow pressing Enter in datalist inputs to confirm selection if valid
  [fromInput, toInput, centerInput].forEach(inp=>{
    inp.addEventListener('blur', ()=> {
      const v = (inp.value||'').trim().toUpperCase();
      if(!v) return;
      if(!allCodes.includes(v)){
        // invalid -> keep for correction
      } else {
        // normalize to uppercase
        inp.value = v;
      }
    });
  });

  // expose debug
  window._currencyApp = { reload: ()=> loadAndRender(baseCode), getRates: ()=> rates };

  // utility: load config
  async function loadConfig(path){
    const res = await fetch(path, {cache:"no-store"});
    if(!res.ok) throw new Error('config.json request failed');
    return res.json();
  }

})();