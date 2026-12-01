import {syncRequest} from './sync.js';
import {icons, types, newStore, dayKey, getDay, entries, total, gold, available, monthly, saveJournal} from './model.js';
import {storedVault, persistVault, newSalt, parseVault, derive, seal, unseal, devicePassword} from './vault.js';

const root = document.querySelector('#root');
const header = document.querySelector('#header-actions');
const dialog = document.querySelector('#dialog');
const toast = document.querySelector('#toast');
const weekdays = ['일','월','화','수','목','금','토'];
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const dateLabel = date => new Intl.DateTimeFormat('en-US',{month:'short',day:'2-digit',weekday:'short',timeZone:'UTC'}).format(new Date(date + 'T12:00:00Z'));
const shelfDate = new Intl.DateTimeFormat('ko-KR',{month:'long',day:'numeric',weekday:'short',timeZone:'UTC'});
const archiveDate = new Intl.DateTimeFormat('ko-KR',{year:'numeric',month:'long',day:'numeric',weekday:'short',timeZone:'UTC'});
const journalQuestions = [
  '오늘 하루에서 다시 떠올리고 싶은 장면은?',
  '오늘의 나에게 고맙다고 말하고 싶은 일은?',
  '생각보다 괜찮았던 순간이 있었나요?',
  '오늘 알게 된 작은 사실은 무엇인가요?',
  '지금 이 기분에 제목을 붙인다면?',
  '오늘 잘 쉬었다고 느낀 순간은 언제였나요?',
  '오늘 마음에 남은 말이나 문장이 있나요?',
  '오늘 덜 신경 써도 됐던 일은 무엇인가요?',
  '내일의 나에게 한 문장을 남긴다면?',
  '오늘 다시 선택해도 똑같이 할 일은 무엇인가요?',
  '오늘 내 기분을 바꿔준 음식이나 음악은?',
  '오늘 작게라도 용기를 낸 순간은 언제였나요?',
  '지금 가장 필요한 건 무엇인가요?',
  '오늘 일어난 일 중 뜻밖에 즐거웠던 건?',
  '오늘의 속도를 한 단어로 표현한다면?',
  '요즘의 나에게 익숙해지고 있는 것은?',
  '내일 하나만 가볍게 시작한다면 무엇을 할까요?',
  '오늘 누구에게 어떤 마음을 전하고 싶었나요?'
];
const number = value => value.toLocaleString('ko-KR');
const produce = icon => `/produce-${Math.max(0,icons.indexOf(icon))}.jpg`;
let store, key, salt, raw, busy = false, toastTimer;
let cloud = {enabled:false,signedIn:false}, revision = 0;
let view = 'market', receiptDate = dayKey(), month = receiptDate.slice(0,7), renderedDay;

function notify(message) {
  toast.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.textContent = ''; }, 4800);
}
function modal(title, html) {
  dialog.innerHTML = `<div class="dialog-top"><h2>${title}</h2><button type="button" data-action="close" aria-label="닫기">×</button></div>${html}`;
  if (!dialog.open) dialog.showModal();
}
function button(action, label, extra = '', klass = 'button') {
  return `<button class="${klass}" type="button" data-action="${action}" ${extra}>${label}</button>`;
}
function showEntry() {
  document.body.classList.remove('inside');
  header.innerHTML = '<span class="open"><i></i> OPEN</span>';
  root.innerHTML = `<section class="entrance">
    <div class="entrance-copy"><p class="eyebrow">${dateLabel(dayKey())}</p>
    <h1>Day Mart<span>.</span></h1><p>오늘을 담는 가게</p>
    ${cloud.enabled && !cloud.signedIn ? '<a class="button primary signin" href="/api/sync?action=login">Google로 로그인</a>' : button('unlock', storedVault() ? '오늘의 마트 입장' : '나의 마트 열기', '', 'button primary')}</div><div class="entrance-art" aria-hidden="true"><div class="entrance-orbit"></div><span class="entrance-spark spark-one">✦</span><span class="entrance-spark spark-two">✧</span><div class="bag"><div class="bag-items"><span><img src="/produce-1.jpg" alt=""></span><span><img src="/produce-2.jpg" alt=""></span><span><img src="/produce-0.jpg" alt=""></span></div></div></div>
  </section>`;
}
async function enter(password) {
  if (cloud.enabled && cloud.signedIn) {
    const remote = await syncRequest('records');
    revision = remote.revision;
    if (remote.records) {
      store = remote.records;
      view = 'market';
      receiptDate = dayKey();
      month = receiptDate.slice(0,7);
      if (dialog.open) dialog.close();
      render();
      return;
    }
  }
  raw = storedVault();
  const vault = raw ? parseVault(raw) : null;
  salt = vault?.salt ?? newSalt();
  key = await derive(password || devicePassword(), salt);
  try { store = vault ? await unseal(vault, key) : newStore(); }
  catch {
    key = null;
    if (password) throw new Error('기록 암호를 확인해 주세요.');
    modal('이 브라우저의 기존 기록 열기', `<form data-form="unlock"><label>기존 기록 암호<input name="vaultPassword" type="password" required autofocus></label><p class="form-error" role="alert"></p><button class="button primary">기록 열기</button></form>`);
    return;
  }
  if (password) {
    const deviceKey = await derive(devicePassword(), salt);
    const updated = await seal(store, deviceKey, salt);
    persistVault(updated, raw);
    raw = updated;
    key = deviceKey;
  }
  if (cloud.enabled && cloud.signedIn && raw && !revision) {
    const result = await syncRequest('records','PUT',{revision:0,records:store});
    revision = result.revision;
  }
  view = 'market';
  receiptDate = dayKey();
  month = receiptDate.slice(0,7);
  if (dialog.open) dialog.close();
  render();
}

async function change(update) {
  const next = structuredClone(store);
  update(next);
  if (cloud.enabled && cloud.signedIn) {
    try {
      const result = await syncRequest('records','PUT',{revision,records:next});
      revision = result.revision;
    } catch (error) {
      const remote = await syncRequest('records').catch(() => null);
      if (remote?.records && remote.revision !== revision) {
        revision = remote.revision;
        store = remote.records;
        if (dialog.open) dialog.close();
        render();
      }
      throw error;
    }
    store = next;
    if (dialog.open) dialog.close();
    render();
    return;
  }
  const write = async () => {
    const sealed = await seal(next, key, salt);
    persistVault(sealed, raw);
    raw = sealed;
  };
  if (navigator.locks) await navigator.locks.request('day-mart-vault', write);
  else await write();
  store = next;
  if (dialog.open) dialog.close();
  render();
}
const nav = [
  ['market','진열대'],['journal','저널'],['daily','일일 영수증'],
  ['monthly','월간 영수증'],['warehouse','창고'],['settings','설정']
];
function render() {
  if (!store) return showEntry();
  document.body.classList.add('inside');
  renderedDay = dayKey();
  const allRows = Object.values(store.days).flatMap(entries);
  header.innerHTML = `<span class="open"><i></i> OPEN</span><span class="wallet">◉ ${number(total(allRows))} G</span>${cloud.signedIn ? button('logout','로그아웃','','button subtle') : button('lock','잠그기','','button subtle')}`;
  root.innerHTML = `<div class="layout view-${view}"><nav aria-label="마트 메뉴" class="rail">
    <div class="shop-brand" aria-label="Day Mart">Day Mart<span>.</span></div>
    <div class="rail-links">${nav.map(([id, label]) => button('navigate',label,
      `data-id="${id}" ${view === id ? 'aria-current="page"' : ''}`, 'nav-button')).join('')}</div>
    <div class="rail-bottom"><span class="rail-wallet">누적 ${number(total(allRows))}G</span>${cloud.signedIn ? button('logout','로그아웃','','button subtle') : button('lock','잠그기','','button subtle')}</div>
    </nav><div class="page">${({market, warehouse, journal, daily, monthlyPage, settings})[view === 'monthly' ? 'monthlyPage' : view]()}</div></div>`;
}
function productCard(product, day) {
  const id = `data-id="${esc(product.id)}"`;
  const done = day.entries[product.id];
  const skipped = day.skipped.includes(product.id);
  return `<article class="product ${done ? 'product-recorded' : ''}"><button type="button" class="product-main" data-action="record" ${id}>
    <span class="product-art"><img src="${produce(product.icon)}" alt=""></span>
    <span class="product-info"><strong>${esc(product.name)}</strong><span class="product-caption">${esc(product.action || product.goal || types[product.type])}</span><span class="product-meta"><small>${done ? `담았어요 · ${done.gold}G` : skipped ? '휴식' : '10–30G'}</small><span class="product-record-label">${done ? '기록 보기' : '기록하기'}</span></span></span></button>
    <div class="product-tools">${button('pin', day.pinned.includes(product.id) ? '★' : '☆', `${id} aria-label="오늘의 앞줄 ${day.pinned.includes(product.id) ? '해제' : '추가'}"`, 'mini')}
    ${button('edit','···',`${id} aria-label="상품 편집"`,'mini')}</div></article>`;
}
function market() {
  const today = renderedDay;
  const day = getDay(store, today);
  const products = store.products.filter(product => available(product, today));
  const front = products.filter(product => day.pinned.includes(product.id) || product.type === 'today');
  const shelf = products.filter(product => !front.includes(product));
  const rows = entries(day);
  const amount = number(total(rows));
  return `<header class="market-title"><h1>진열대</h1>
    ${button('add','상품 등록', '', 'button primary')}</header>
    <div class="mobile-basket">
      ${button('show-basket',`장바구니 <span>${rows.length}개 · ${amount}G</span>`, '', 'button basket-jump')}
      ${button('checkout','계산대', '', 'button')}
    </div>
    <div class="market-grid"><div class="shelves">
    <section class="shelf-section"><div class="section-head today-head"><div><h2>오늘의 앞줄</h2><time datetime="${today}">${shelfDate.format(new Date(today + 'T12:00:00Z'))}</time></div>${button('add-today','오늘 상품 추가')}</div>
    ${front.length ? `<div class="products">${front.map(p => productCard(p,day)).join('')}</div>` : '<p class="empty">별표로 오늘 집중할 상품을 올려두세요.</p>'}</section>
    <section class="shelf-section"><div class="section-head"><h2>반복 진열 상품</h2></div>
    ${shelf.length ? `<div class="products">${shelf.map(p => productCard(p,day)).join('')}</div>` : '<p class="empty">상품을 등록해 꾸준히 하고 싶은 습관을 진열하세요.</p>'}</section>
    </div><aside class="basket-panel" id="today-basket" aria-labelledby="basket-title" tabindex="-1">
    <div class="basket-heading"><h2 id="basket-title">장바구니 <span>${rows.length}개</span></h2><strong>${amount}<small> G</small></strong></div>
    <div class="bag-display"><div class="bag ${rows.length ? 'filled' : ''}" aria-hidden="true"><div class="bag-items">${rows.slice(0,9).map(row => `<span class="${row.level === 'goal' ? 'full' : 'small'}"><img src="${produce(row.icon)}" alt=""></span>`).join('')}</div></div></div>
    ${rows.length ? '' : '<p class="basket-empty">오늘 해낸 활동을 담아보세요.</p>'}
    ${rows.length ? `<ul class="cart-products" aria-label="담은 상품">${rows.map(row => `<li>
      <img src="${produce(row.icon)}" alt=""><div><strong>${esc(row.name)}</strong><small>${row.gold}G${row.minutes ? ` · ${row.minutes}분` : ''}</small></div>
      ${button('undo','×',`data-id="${esc(row.id)}" data-date="${today}" aria-label="${esc(row.name)} 장바구니에서 빼기"`,'mini')}
    </li>`).join('')}</ul>` : ''}
    ${button('checkout','오늘의 계산대', '', 'button wide basket-checkout')}</aside></div>`;
}

function receiptTotal(amount) {
  return `<div class="receipt-total"><span>TOTAL EARNED</span><strong>${number(amount)}G</strong></div>`;
}
function heading(english, title, actions = '') {
  return `<div class="page-heading"><div><p class="eyebrow">${english}</p><h1>${title}</h1></div>${actions}</div>`;
}
function warehouse() {
  const products = [...store.products].sort((a,b) => Number(a.archived) - Number(b.archived));
  return heading('STOCKROOM','창고',button('add','＋ 상품 등록')) + `<div class="paper">${products.length ? products.map(p =>
    `<div class="stock-row"><span>${esc(p.icon)} <strong>${esc(p.name)}</strong><small>${p.archived ? '보관 중' : esc(types[p.type])} · ${esc(p.start)}${p.end ? ' ~ ' + esc(p.end) : ''}</small></span>
    <div>${button('edit','편집',`data-id="${esc(p.id)}"`)} ${button('archive',p.archived ? '다시 진열' : '보관',`data-id="${esc(p.id)}"`)}</div></div>`).join('') : '<p class="muted">등록한 상품이 여기 모여요.</p>'}</div>`;
}
function journalForm(date) {
  const day = getDay(store,date);
  return `<form data-form="journal" data-date="${esc(date)}" class="journal-form">
    <div class="journal-question">
      <div><p class="eyebrow">${date === renderedDay ? '오늘의 질문' : '저널 질문'}</p>
      <p class="question-text" aria-live="polite">${esc(day.question || '무엇을 쓸지 고민된다면 질문을 뽑아보세요.')}</p></div>
      <input type="hidden" name="question" value="${esc(day.question)}">
      ${button('draw-question',day.question ? '다시 뽑기' : '질문 뽑기')}
    </div>
    <label class="journal-lines">${date === renderedDay ? '오늘의 메모' : '저널 메모'}<textarea name="journal" rows="6" maxlength="20000" placeholder="오늘 기억하고 싶은 일을 적어 보세요.">${esc(day.journal)}</textarea></label>
    <label class="journal-quote">영수증에 남길 한 줄<input name="quote" maxlength="240" value="${esc(day.quote)}" placeholder="선택 사항"></label>
    <div class="form-actions"><button class="button primary">저널 저장</button>${button('tomorrow','선택한 문장을 내일 상품으로')}</div>
    <div class="journal-feedback" aria-live="polite"></div></form>`;
}
function dateControl() {
  return `<label class="date-control">날짜<input type="date" id="receipt-date" value="${esc(receiptDate)}" max="${renderedDay}"></label>`;
}
function journal() {
  const dates = Object.keys(store.days).filter(date => store.days[date].journal?.trim()).sort().reverse();
  const list = dates.map(date => {
    const day = store.days[date];
    return button('journal-date',
      `<time datetime="${esc(date)}">${archiveDate.format(new Date(date + 'T12:00:00Z'))}</time><span>${esc(day.journal.replace(/\s+/g,' ').slice(0,110))}</span>`,
      `data-date="${esc(date)}" ${date === receiptDate ? 'aria-current="date"' : ''}`, 'journal-history-row');
  }).join('');
  const date = archiveDate.format(new Date(receiptDate + 'T12:00:00Z'));
  return `<section class="notebook">
    <div class="notebook-sheet">
      <header class="notebook-heading">
        <div class="notebook-title"><time datetime="${esc(receiptDate)}">${date}</time><h1>저널</h1></div>
        ${dateControl()}
      </header>
      ${journalForm(receiptDate)}
    </div>
    <aside class="journal-history notebook-index">
      <h2>저널 모아보기 <small>${dates.length}개</small></h2>
      ${list || '<p class="muted">저널을 저장하면 여기에 날짜별로 모여요.</p>'}
    </aside>
  </section>`;
}
function receiptRows(rows) {
  return rows.length ? rows.map(row => `<div class="receipt-row details"><span><strong>${esc(row.icon)} ${esc(row.name)}</strong>
    <small>${[row.action, row.minutes ? row.minutes + '분' : '', row.note].filter(Boolean).map(esc).join(' · ')}</small></span><strong>${row.gold}G</strong></div>`).join('') : '<p class="muted">이날 담은 상품이 없어요.</p>';
}
function daily() {
  const day = getDay(store, receiptDate);
  const rows = entries(day);
  return heading('CHECKOUT','일일 영수증',dateControl()) + `<div class="checkout-grid"><article class="receipt print-receipt">
    <div class="receipt-brand">DAY MART</div><p class="eyebrow">DAILY RECEIPT · ${esc(receiptDate)}</p>
    ${receiptRows(rows)}${receiptTotal(total(rows))}${day.quote ? `<blockquote>${esc(day.quote)}</blockquote>` : ''}
    <div class="receipt-footer">THANK YOU FOR YOUR DAY<br><span class="receipt-barcode" aria-hidden="true"></span></div>
    ${button('print','인쇄 / PDF', '', 'button wide no-print')}</article>
    <div class="paper no-print">${journalForm(receiptDate)}</div></div>`;
}
function monthlyPage() {
  const report = monthly(store, month);
  const control = `<label class="date-control">월 선택<input type="text" id="month" pattern="[0-9]{4}-[0-9]{2}" aria-label="월 선택, YYYY-MM" placeholder="YYYY-MM" value="${esc(month)}"></label>`;
  return heading('RECEIPT ARCHIVE','월간 영수증',control) + `<article class="receipt print-receipt monthly">
    <div class="receipt-brand">DAY MART</div><p class="eyebrow">MONTHLY RECEIPT · ${esc(month)}</p>
    ${report.dates.filter(date => entries(store.days[date]).length || store.days[date].quote).map(date => `<section><h3>${esc(date)}</h3>${receiptRows(entries(store.days[date]))}
      ${store.days[date].quote ? `<blockquote>${esc(store.days[date].quote)}</blockquote>` : ''}</section>`).join('') || '<p class="muted">이달의 영수증이 아직 비어 있어요.</p>'}
    ${receiptTotal(report.total)}
    ${report.activity.length ? `<h3>이번 달에 담은 것</h3>${report.activity.map(a => `<div class="receipt-row"><span>${esc(a.icon)} ${esc(a.name)}${a.completed ? ' · 프로젝트 완료' : ''}</span><strong>${a.count}회 · ${number(a.minutes)}분</strong></div>`).join('')}` : ''}
    <div class="receipt-footer">THANK YOU FOR YOUR MONTH</div>${button('print','인쇄 / PDF','','button wide no-print')}</article>`;
}
function settings() {
  return heading('MARKET SETTINGS','설정') + `<div class="paper"><h2>기록 보존</h2>
    <p>${cloud.signedIn ? '이 Google 계정의 기록은 연결된 기기에서 동기화돼요.' : '기록은 현재 브라우저와 이 주소에 저장돼요. 주소나 브라우저를 바꾸기 전에 백업을 내려받으세요.'}</p>
    <div class="form-actions">${button('export','백업 내려받기','','button primary')}${button('import','백업에서 복원')}</div></div>`;
}
function productDialog(product = {}) {
  const today = renderedDay;
  const type = product.type || 'regular';
  modal(product.id ? '상품 편집' : '새 상품 등록', `<form data-form="product" data-id="${esc(product.id)}">
    <label>상품 이름<input name="name" required maxlength="80" value="${esc(product.name)}" placeholder="예: 독서" autofocus></label>
    <div class="field-grid"><label>상품 종류<select name="type">${Object.entries(types).map(([value,label]) => `<option value="${value}" ${type === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
    <label>재료<select name="icon">${icons.map(icon => `<option ${icon === product.icon ? 'selected' : ''}>${icon}</option>`).join('')}</select></label></div>
    <label>작게 시작하기 · 10G<input name="small" maxlength="120" value="${esc(product.small)}" placeholder="예: 책 2쪽 읽기"></label>
    <label>오늘의 목표 · 30G<input name="goal" maxlength="120" value="${esc(product.goal)}" placeholder="예: 20분 읽기"></label>
    <label>다음 행동<input name="action" maxlength="120" value="${esc(product.action)}" placeholder="예: 읽을 챕터 고르기"></label>
    <div class="field-grid"><label>진열 시작일<input name="start" type="date" required value="${esc(product.start || today)}"></label>
    <label>종료일 / 프로젝트 마감일<input name="end" type="date" value="${esc(product.end)}"></label></div>
    <fieldset><legend>반복 요일 · 선택하지 않으면 매일</legend><div class="weekdays">${weekdays.map((day,i) =>
      `<label><input type="checkbox" name="weekdays" value="${i}" ${product.weekdays?.includes(i) ? 'checked' : ''}>${day}</label>`).join('')}</div></fieldset>
    <button class="button primary wide">상품 저장</button></form>`);
}
function recordDialog(product) {
  const date = renderedDay;
  const day = getDay(store,date);
  const entry = day.entries[product.id];
  modal(`${esc(product.icon)} ${esc(product.name)}`, `<form data-form="record" data-id="${esc(product.id)}" data-date="${date}">
    <label>오늘 해낸 일<input name="action" maxlength="120" value="${esc(entry?.action ?? product.action)}" placeholder="비워두면 선택한 목표가 기록돼요"></label>
    <label>오늘 누적 시간 (분)<input name="minutes" type="number" min="0" max="1440" step="1" value="${entry?.minutes ?? ''}" placeholder="선택 사항"></label>
    <label>활동 메모<input name="note" maxlength="240" value="${esc(entry?.note)}"></label>
    ${product.type === 'project' ? `<label class="check"><input name="projectDone" type="checkbox" ${entry?.projectDone ? 'checked' : ''}> 프로젝트 완료</label>` : ''}
    <div class="form-actions"><button name="level" value="small" class="button">${entry?.level === 'goal' ? '작게 시작으로 수정' : '작게 시작 · 10G'}</button>
    <button name="level" value="goal" class="button primary">목표 달성 · 30G</button></div>
    <div class="form-actions">${button('skip',day.skipped.includes(product.id) ? '휴식 해제' : '오늘은 쉬기',`data-id="${esc(product.id)}" data-date="${date}"`,'button subtle')}
    ${entry ? button('undo','장바구니에서 빼기',`data-id="${esc(product.id)}" data-date="${date}"`,'button subtle') : ''}</div></form>`);
}
function editableDay(next, date) { return next.days[date] ??= getDay(next,date); }
function lock() {
  if (dialog.open) dialog.close();
  dialog.replaceChildren();
  store = key = salt = raw = null;
  showEntry();
}
function tomorrow() {
  return dayKey(new Date(Date.now() + 86400000));
}
const actions = {
  close: () => dialog.close(),
  unlock: () => enter(),
  lock,
  logout: async () => {
    await syncRequest('logout','POST');
    cloud.signedIn = false;
    lock();
  },
  navigate: ({id}) => { view = id; render(); },
  'journal-date': ({date}) => { receiptDate = date; render(); },
  'journal-receipt': ({date}) => { receiptDate = date; view = 'daily'; render(); },
  'draw-question': (_, target) => {
    const form = target.closest('form');
    const field = form.elements.question;
    const choices = journalQuestions.filter(question => question !== field.value);
    field.value = choices[Math.floor(Math.random() * choices.length)];
    form.querySelector('.question-text').textContent = field.value;
    target.textContent = '다시 뽑기';
  },
  'show-basket': () => document.querySelector('#today-basket')?.focus(),
  checkout: () => { receiptDate = renderedDay; view = 'daily'; render(); },
  add: () => productDialog(),
  'add-today': () => productDialog({type:'today'}),
  edit: ({id}) => productDialog(store.products.find(p => p.id === id)),
  record: ({id}) => recordDialog(store.products.find(p => p.id === id)),
  pin: ({id}) => change(next => {
    const day = editableDay(next,renderedDay);
    day.pinned = day.pinned.includes(id) ? day.pinned.filter(item => item !== id) : [...day.pinned,id];
  }),
  archive: ({id}) => change(next => {
    const product = next.products.find(p => p.id === id);
    product.archived = !product.archived;
  }),
  skip: ({id,date}) => change(next => {
    const day = editableDay(next,date);
    if (day.skipped.includes(id)) day.skipped = day.skipped.filter(item => item !== id);
    else {
      delete day.entries[id];
      day.skipped.push(id);
    }
  }),
  undo: ({id,date}) => change(next => { delete editableDay(next,date).entries[id]; }),
  tomorrow: (_, target) => {
    const selection = window.getSelection()?.toString().trim();
    const form = target.closest('form');
    const area = form.elements.journal;
    const text = area.value.slice(area.selectionStart,area.selectionEnd).trim() || selection || form.elements.quote.value.trim();
    productDialog({type:'today', start:tomorrow(), name:text.slice(0,80)});
  },
  print: () => window.print(),
  export: () => {
    if (!raw && !revision) return notify('먼저 상품이나 저널을 저장해 주세요.');
    const url = URL.createObjectURL(new Blob([JSON.stringify(store)],{type:'application/json'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = `DAY-MART-${dayKey()}.daymart.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  },
  import: () => modal('백업 복원',`<form data-form="import">
    <p>백업으로 현재 기록을 교체해요. 필요한 기존 기록은 먼저 내려받으세요.</p>
    <label>백업 파일<input type="file" name="file" accept=".json,application/json" required></label>
    <label>이전 암호화 백업의 기록 암호 (해당하는 경우)<input type="password" name="password"></label>
    <label class="check"><input type="checkbox" required> 현재 기록을 교체합니다.</label>
    <button class="button primary">복원하기</button></form>`)
};
document.addEventListener('click', async event => {
  const target = event.target.closest('[data-action]');
  if (!target || busy) return;
  busy = true;
  try { await actions[target.dataset.action](target.dataset,target); }
  catch (error) { notify(error.message || '변경을 저장하지 못했어요.'); }
  finally { busy = false; }
});
document.addEventListener('change', event => {
  const {id,value} = event.target;
  if (id === 'receipt-date' && /^\d{4}-\d{2}-\d{2}$/.test(value) && value <= renderedDay) {
    receiptDate = value;
    render();
  }
  if (id === 'month' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
    month = value;
    render();
  }
});
document.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  const form = event.target;
  const data = new FormData(form);
  const value = name => String(data.get(name) ?? '').trim();
  const submit = event.submitter;
  if (submit) submit.disabled = true;
  busy = true;
  try {
    switch (form.dataset.form) {
      case 'unlock': await enter(data.get('vaultPassword')); break;
      case 'product': {
        const id = form.dataset.id || crypto.randomUUID();
        const type = value('type');
        const start = value('start');
        const end = type === 'today' ? start : value('end');
        if (!value('name')) throw new Error('상품 이름을 입력해 주세요.');
        if (end && end < start) throw new Error('종료일은 시작일 이후로 선택해 주세요.');
        await change(next => {
          const previous = next.products.find(p => p.id === id);
          const product = {id,type,start,end,name:value('name'),icon:value('icon'),small:value('small'),goal:value('goal'),
            action:value('action'),weekdays:data.getAll('weekdays').map(Number),archived:previous?.archived ?? false};
          if (previous) Object.assign(previous,product);
          else next.products.push(product);
        });
        notify('상품을 저장했어요.');
        break;
      }
      case 'record': {
        const {id,date} = form.dataset;
        const product = store.products.find(p => p.id === id);
        const level = submit?.value === 'goal' ? 'goal' : 'small';
        await change(next => {
          const day = editableDay(next,date);
          day.skipped = day.skipped.filter(item => item !== id);
          day.entries[id] = {id, level, gold:gold(level), name:product.name, icon:product.icon,
            minutes:Number(value('minutes')) || 0, note:value('note'), projectDone:product.type === 'project' && data.has('projectDone'),
            action:value('action') || (level === 'goal' ? product.goal : product.small)};
        });
        notify('장바구니에 담았어요.');
        break;
      }
      case 'journal': {
        const date = form.dataset.date;
        const journal = value('journal');
        let result;
        if (submit) submit.textContent = '저장 중…';
        try {
          await change(next => {
            result = saveJournal(next,date,{journal,quote:value('quote'),question:value('question')});
          });
        } finally {
          if (submit) submit.textContent = '저널 저장';
        }
        const status = root.querySelector('.journal-feedback');
        if (journal) {
          const update = result.added ? `장바구니에 하루 저널을 담았어요. +${result.gold}G` : `장바구니에 하루 저널이 담겨 있어요. ${result.gold}G`;
          status.innerHTML = `<div><strong>✓ 저널을 저장했어요.</strong><p>${update}</p></div>${button('journal-receipt','영수증 보기',`data-date="${esc(date)}"`)}`;
        } else {
          status.textContent = result.removed ? '변경을 저장하고 자동으로 담긴 하루 저널을 뺐어요.' : '변경을 저장했어요.';
        }
        status.tabIndex = -1;
        status.focus();
        break;
      }
      case 'import': {
        const file = data.get('file');
        if (!file.size || file.size > 8000000) throw new Error('백업 파일 크기를 확인해 주세요.');
        let imported;
        try {
          const content = await file.text();
          const parsed = JSON.parse(content);
          if (Array.isArray(parsed.products) && parsed.version === 1 && parsed.days && typeof parsed.days === 'object') imported = parsed;
          else {
            const vault = parseVault(content);
            imported = await unseal(vault, await derive(data.get('password'),vault.salt));
          }
        } catch { throw new Error('백업 파일과 당시 기록 암호를 확인해 주세요.'); }
        await change(next => Object.assign(next,imported));
        notify('백업을 복원했어요.');
        break;
      }
    }
  } catch (error) {
    const field = form.querySelector('.form-error');
    if (field) field.textContent = error.message;
    else notify(error.message || '변경을 저장하지 못했어요.');
  } finally {
    busy = false;
    if (submit) submit.disabled = false;
  }
});
setInterval(() => {
  if (store && !busy && !dialog.open && view === 'market' && renderedDay !== dayKey()) render();
}, 15000);
async function initialize() {
  const status = await syncRequest('status').catch(() => null);
  if (status) cloud = status;
  showEntry();
  if (cloud.signedIn) {
    try { await enter(); } catch (error) { notify(error.message); }
  }
  const result = new URLSearchParams(location.search).get('login');
  if (result) {
    history.replaceState(null,'',location.pathname);
    const loginMessages = {
      denied:'등록된 Google 계정으로 로그인해 주세요.',
      cancelled:'Google 로그인 승인이 취소됐어요.',
      state:'로그인을 시작한 브라우저에서 다시 시도해 주세요. (연결 확인)',
      client:'Google 로그인 설정을 확인해야 해요. (클라이언트 확인)',
      expired:'Google 로그인 요청이 만료됐거나 이미 사용됐어요. 다시 시도해 주세요.',
      code:'Google 로그인 승인 정보가 도착하지 않았어요.',
      exchange:'Google 로그인 승인 정보를 확인하지 못했어요.',
      identity:'Google 계정 정보를 불러오지 못했어요.'
    };
    const message = Object.hasOwn(loginMessages,result) ? loginMessages[result] : 'Google 로그인에 실패했어요. 다시 시도해 주세요.';
    const error = document.createElement('p');
    error.setAttribute('role','alert');
    error.className = 'form-error';
    error.textContent = message;
    root.querySelector('.entrance-copy').append(error);
  }
}
initialize();
