const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);

let historicalData = {};
let currentConverterTOP = {};
let currentConverterBOTTOM = {};
let lan = 'en';

const colorPrimary = "#daaa0a";

const translation = {
  "en" : ["CNB Converter", "Language", "Conversion Date", "Select Target Currency"],
  "cs" : ["CNB Převaděč", "Jazyk", "Datum Konverze", "Zvol měnu"]
}

const formatDate = (d) => d.toISOString().substring(0, 10);

const convert = (value, from, to) => {
  const fromRate = parseFloat(from.rates.at(-1)) / parseFloat(from.unit);
  const toRate   = parseFloat(to.rates.at(-1))   / parseFloat(to.unit);
  return (parseFloat(value) * fromRate / toRate).toFixed(3);
};

const updateGraph = () => {
  const canvas = $("#rateChart");
  const ctx = canvas.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);

  const rates = currentConverterBOTTOM.rates.map(e => parseFloat(e));
  const minValue = Math.min(...rates);
  const maxValue = Math.max(...rates);
  const numOfData = rates.length;

  const pad = { top: 16, right: 12, bottom: 16, left: 12 };
  const chartW = w - pad.left - pad.right;
  const chartH = h - pad.top - pad.bottom;

  const toY = (val) => pad.top + chartH - ((val - minValue) / (maxValue - minValue || 1)) * chartH;

  const step = chartW / numOfData;
  const barWidth = Math.max(2, step * 0.6);

  ctx.clearRect(0, 0, w, h);

  rates.forEach((rate, i) => {
    const x = pad.left + i * step + step / 2 - barWidth / 2;
    const y = toY(rate);
    const barH = (pad.top + chartH) - y;

    ctx.fillStyle = colorPrimary;
    ctx.fillRect(x, y, barWidth, barH);
  });
};

const updateCurrency = () => {
  $('#czkInput').label  = currentConverterTOP.code;
  $('#targetInput').label = currentConverterBOTTOM.code;
  const currentValue = $('#czkInput').value;
  if (currentValue) {
    $('#targetInput').value = convert(currentValue, currentConverterTOP, currentConverterBOTTOM);
  }
  updateGraph()
};

async function fetchRates(lang = lan, history = 25) {
  const dateInput = $('#date').value;
  const endDate   = dateInput ? new Date(dateInput) : new Date();
  const startDate = new Date(endDate);
  startDate.setDate(startDate.getDate() - (history - 1));

  const dates = [];
  for (let i = 0; i < history; i++) {
    const d = new Date(startDate);
    d.setDate(d.getDate() + i);
    dates.push(formatDate(d));
  }

  const responses = await Promise.all(
    dates.map(d =>
      fetch(`http://linedu.vsb.cz/~mor03/TAMZ/cnb_json.php?lang=${lang}&date=${d}`)
        .then(res => res.json())
        .then(json => ({ ...json, fetchedDate: d }))
    )
  );

  const first = responses[0];

  const data = first.data.map(currency => {
    const rates = responses.map(dayResponse => {
      const found = dayResponse.data.find(c => c.code === currency.code);
      return found ? found.rate : null;
    });
    return {
      country_label: currency.country_label,
      curr_label: currency.curr_label,
      unit: currency.unit,
      code: currency.code,
      rates: rates,
      dates: dates,
    };
  });

  historicalData = {
    startDate: formatDate(startDate),
    endDate: formatDate(endDate),
    days: history,
    data: data,
    labels: first.labels,
    lang: first.lang,
    cached: first.cached,
  };

  currentConverterTOP    = historicalData.data.find(d => d.code === (currentConverterTOP?.code    ?? 'EUR'));
  currentConverterBOTTOM = historicalData.data.find(d => d.code === (currentConverterBOTTOM?.code ?? 'USD'));
  
  updateGraph()

  $('#currencySelect').innerHTML = '';

  historicalData.data.forEach(currency => {
    $('#currencySelect').insertAdjacentHTML('beforeend', `
      <ion-select-option value="${currency.code}">
        ${currency.code} - ${currency.country_label} (${currency.rates.at(-1)}${currency.unit == 1 ? '' : ' / ' + currency.unit})
      </ion-select-option>
    `);
  });

  updateCurrency();
  return historicalData;
}

$('#currencySelect').addEventListener('ionChange', (e) => {
  currentConverterBOTTOM = historicalData.data.find(d => d.code === e.detail.value);
  updateCurrency();
});

$('#czkInput').addEventListener('ionInput', (e) => {
  $('#targetInput').value = convert(e.detail.value, currentConverterTOP, currentConverterBOTTOM);
});

$('#targetInput').addEventListener('ionInput', (e) => {
  $('#czkInput').value = convert(e.detail.value, currentConverterBOTTOM, currentConverterTOP);
});

$('#date').addEventListener('ionChange', () => {
  fetchRates(lan);
});

$('#swapBtn').addEventListener('click', () => {
  const tmp = currentConverterBOTTOM;
  currentConverterBOTTOM = currentConverterTOP;
  currentConverterTOP = tmp;
  updateCurrency();
});

document.getElementById('langSelect').addEventListener('ionChange', (e) => {
  lan = e.detail.value;
  fetchRates(lan);
  console.log($("#lang01"));
  $("#lang01").innerHTML = translation[lan][0]
  $("#lang02").innerHTML = translation[lan][1]
  $("#lang03").innerHTML = translation[lan][2]
  $("#lang04").innerHTML = translation[lan][3]
});

fetchRates();