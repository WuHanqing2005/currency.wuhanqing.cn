// script.js

const accessKey = "2fca050d0fbb388aa96889ac791ca49c";
const symbols = "CNY,KRW,USD,JPY,GBP";
const apiUrl = `https://data.fixer.io/api/latest?access_key=${accessKey}&symbols=${symbols},EUR`;

let rates = {}; // 全局汇率数据

// DOM 元素
const lastUpdate = document.getElementById("last-update");
const toEurContainer = document.getElementById("to-eur");
const fromEurContainer = document.getElementById("from-eur");

const fromSelect = document.getElementById("from-currency");
const toSelect = document.getElementById("to-currency");
const fromInput = document.getElementById("from-amount");
const toInput = document.getElementById("to-amount");

// 更新汇率数据
async function updateRates() {
  try {
    const response = await fetch(apiUrl);
    const data = await response.json();
    if (!data.success) throw new Error(data.error?.info || "API调用失败");

    rates = data.rates; // 更新全局 rates
    const timestamp = data.timestamp;

    // 更新时间显示
    const updateDate = new Date(timestamp * 1000);
    const formatted = updateDate.toLocaleString("zh-CN", { hour12: false });
    lastUpdate.innerText = `更新时间：${formatted}`;

    // 汇率卡片生成
    const currencies = ["CNY", "KRW", "USD", "JPY", "GBP"];
    const toEurHTML = currencies.map(cur => `
      <div class="rate-card">
        <h3>${cur} → EUR</h3>
        <p>${(1 / rates[cur]).toFixed(6)}</p>
      </div>
    `).join("");
    const fromEurHTML = currencies.map(cur => `
      <div class="rate-card">
        <h3>EUR → ${cur}</h3>
        <p>${rates[cur].toFixed(6)}</p>
      </div>
    `).join("");
    toEurContainer.innerHTML = toEurHTML;
    fromEurContainer.innerHTML = fromEurHTML;

    // 更新换算器（防止刷新汇率后失效）
    computeExchange();

  } catch (err) {
    toEurContainer.innerText =
    fromEurContainer.innerText =
    lastUpdate.innerText =
      "⚠️ 数据获取失败，请检查网络或API Key。";
  }
}

// 换算器核心逻辑
function computeExchange() {
  if (!rates) return;

  const fromCur = fromSelect.value;
  const toCur = toSelect.value;

  const fromVal = parseFloat(fromInput.value);
  const toVal = parseFloat(toInput.value);

  // 判断优先使用哪一侧数值
  let useLeft = false;
  let useRight = false;

  if (!isNaN(fromVal) && fromInput === document.activeElement) useLeft = true;
  else if (!isNaN(toVal) && toInput === document.activeElement) useRight = true;
  else if (!isNaN(fromVal) && isNaN(toVal)) useLeft = true;
  else if (!isNaN(toVal) && isNaN(fromVal)) useRight = true;
  else if (!isNaN(fromVal) && !isNaN(toVal)) useLeft = true; // 默认以左侧为基准

  // 左侧数值 → 更新右侧
  if (useLeft) {
    if (!isNaN(fromVal)) {
      let result;
      if (fromCur === "EUR") result = fromVal * rates[toCur];
      else if (toCur === "EUR") result = fromVal / rates[fromCur];
      else result = fromVal / rates[fromCur] * rates[toCur];
      toInput.value = result.toFixed(4);
    } else {
      toInput.value = "";
    }
  }

  // 右侧数值 → 更新左侧
  if (useRight) {
    if (!isNaN(toVal)) {
      let result;
      if (toCur === "EUR") result = toVal * rates[fromCur];
      else if (fromCur === "EUR") result = toVal / rates[toCur];
      else result = toVal / rates[toCur] * rates[fromCur];
      fromInput.value = result.toFixed(4);
    } else {
      fromInput.value = "";
    }
  }
}

// 绑定事件：输入框变化和下拉列表变化都会实时计算
fromInput.addEventListener("input", computeExchange);
toInput.addEventListener("input", computeExchange);
fromSelect.addEventListener("change", computeExchange);
toSelect.addEventListener("change", computeExchange);

// 初次加载 + 每10分钟刷新汇率
updateRates();
setInterval(updateRates, 10 * 60 * 1000);

// 手动计算按钮
const computeBtn = document.getElementById("compute-btn");
computeBtn.addEventListener("click", computeExchange);

// 清除按钮
const clearBtn = document.getElementById("clear-btn");
clearBtn.addEventListener("click", () => {
  fromInput.value = "";
  toInput.value = "";
});
