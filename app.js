const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],uid=()=>crypto.randomUUID?.()||String(Date.now()+Math.random()),m=n=>'$'+Math.round(+n||0).toLocaleString('zh-TW'),today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`},nowLocal=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}T${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`},month=()=>today().slice(0,7);
const toNum=v=>{const n=Number(String(v??'').replace(/,/g,'').trim());return Number.isFinite(n)?n:0};
const formatNum=v=>{const raw=String(v??'').replace(/,/g,'').trim();if(!raw||raw==='-')return raw;const parts=raw.split('.');parts[0]=parts[0].replace(/\B(?=(\d{3})+(?!\d))/g,',');return parts.join('.')};
function setupNumericInputs(root=document){root.querySelectorAll('input[type="number"]').forEach(el=>{el.type='text';el.inputMode=el.step==='any'?'decimal':'numeric';el.dataset.numeric='1';el.value=formatNum(el.value)});root.querySelectorAll('input[data-numeric]').forEach(el=>{if(el.dataset.numericReady)return;el.dataset.numericReady='1';el.addEventListener('input',()=>{const start=el.selectionStart,old=el.value;const clean=old.replace(/[^0-9.\-]/g,'');const parts=clean.split('.');const normalized=parts.shift()+(parts.length?'.'+parts.join(''):'');el.value=formatNum(normalized);try{const pos=Math.max(0,(start||0)+(el.value.length-old.length));el.setSelectionRange(pos,pos)}catch{}});el.addEventListener('blur',()=>{el.value=formatNum(el.value)})})}
const numericObserver=new MutationObserver(()=>setupNumericInputs(document));
const base={tx:[],assets:[],lots:[],sales:[],s:{income:50000,budget:35000,goal:15000,actual:0,notify:true,cats:[{name:'固定支出',budget:12000,level:1,icon:'🏠'},{name:'餐飲',budget:8000,level:2,icon:'🍱'},{name:'交通',budget:3000,level:2,icon:'🚌'},{name:'娛樂',budget:4000,level:4,icon:'🎀'},{name:'購物',budget:3000,level:5,icon:'🛍️'}],reward:0,rewardMonth:''}};
let db=(()=>{try{return {...base,...JSON.parse(localStorage.getItem('dailyMeow')||'{}')}}catch{return structuredClone(base)}})(),kind='expense',spins=0;
// v41 資料清理：移除 v40 股票買賣同步到明細帳的紀錄，保留其他手動記帳資料。
const stockSyncCountBefore=Array.isArray(db.tx)?db.tx.length:0;
db.tx=(Array.isArray(db.tx)?db.tx:[]).filter(x=>!(x.stockTradeType==='buy'||x.stockTradeType==='sell'||x.stockTradeId||x.stockAsset));
if(db.tx.length!==stockSyncCountBefore)localStorage.setItem('dailyMeow',JSON.stringify(db));
function save(){localStorage.setItem('dailyMeow',JSON.stringify(db))}
function monthTx(){return db.tx.filter(x=>x.date.slice(0,7)===month())}
function spent(){return monthTx().filter(x=>x.kind==='expense').reduce((a,x)=>a+x.amount,0)}
function monthlyIncome(){return monthTx().filter(x=>x.kind==='income').reduce((a,x)=>a+Number(x.amount||0),0)}
function monthlyAvailable(){return monthlyIncome()-spent()-Number(db.s.goal||0)}
function catSpent(n){return monthTx().filter(x=>x.kind==='expense'&&x.cat===n).reduce((a,x)=>a+x.amount,0)}
// Budget protection and reallocation: donors must be strictly lower priority
// (higher level number). Level 1 and 2 can never fund one another.
function allocateProportionally(items, amount, capacityFn) {
  const total=items.reduce((sum,item)=>sum+capacityFn(item),0);
  if(total<=0||amount<=0)return [];
  const target=Math.min(total,amount);
  let remaining=target;
  return items.map((item,index)=>{
    const capacity=capacityFn(item);
    const value=index===items.length-1?remaining:Math.min(capacity,target*capacity/total);
    remaining-=value;
    return {item,amount:value};
  }).filter(x=>x.amount>0.000001);
}
function calculateBudgetTransfers(){
  const cats=db.s.cats.map(c=>({...c,spent:catSpent(c.name),available:Math.max(0,Number(c.budget||0)),need:Math.max(0,catSpent(c.name)-Number(c.budget||0))}));
  const transfers=[];
  for(let level=1;level<=5;level++){
    const targets=cats.filter(c=>c.level===level&&c.need>0);
    if(!targets.length)continue;
    let remainingNeed=targets.reduce((sum,c)=>sum+c.need,0);
    const donorLevels=[5,4,3].filter(n=>n>level);
    for(const donorLevel of donorLevels){
      if(remainingNeed<=0.000001)break;
      const donors=cats.filter(c=>c.level===donorLevel&&c.available>0);
      const donorTotal=donors.reduce((sum,c)=>sum+c.available,0);
      const take=Math.min(remainingNeed,donorTotal);
      if(take<=0)continue;
      const donorParts=allocateProportionally(donors,take,c=>c.available);
      const targetParts=allocateProportionally(targets, take, c=>c.need);
      donorParts.forEach(dp=>{
        targetParts.forEach(tp=>{
          const amount=take*(dp.amount/take)*(tp.amount/take);
          if(amount>0.000001)transfers.push({from:dp.item.name,to:tp.item.name,amount,fromLevel:donorLevel,toLevel:level});
        });
      });
      donorParts.forEach(dp=>{dp.item.available-=dp.amount});
      targets.forEach(t=>{const funded=targetParts.find(x=>x.item.name===t.name);if(funded)t.need-=funded.amount});
      remainingNeed=targets.reduce((sum,c)=>sum+c.need,0);
    }
  }
  return {transfers, categories:cats.map(c=>({...c,covered:transfers.filter(t=>t.to===c.name).reduce((sum,t)=>sum+t.amount,0)}))};
}
function nextMonth(){let [y,mo]=month().split('-').map(Number);let d=new Date(y,mo,1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')}
function budget(){return db.s.cats.reduce((sum,c)=>sum+Math.max(0,Number(c.budget||0)),0)+(db.s.rewardMonth===month()?Math.max(0,Number(db.s.reward||0)):0)}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function modal(html){$('#modalBody').innerHTML=html;setupNumericInputs($('#modalBody'));$('#dlg').showModal()}
function toast(t){$('#msg').textContent=t}
function show(tab){$$('.tab').forEach(x=>x.classList.toggle('show',x.id===tab));$$('nav button').forEach(x=>x.classList.toggle('on',x.dataset.tab===tab));render()}
$$('nav button').forEach(b=>b.onclick=()=>show(b.dataset.tab));
function setRealizedRange(start,end){
  $('#realizedStart').value=start; $('#realizedEnd').value=end;
  updateRealizedSummary();
}
$$('.quarter-buttons [data-quarter]').forEach(btn=>btn.addEventListener('click',()=>{
  const year=new Date().getFullYear(), q=Number(btn.dataset.quarter);
  const starts=['01-01','04-01','07-01','10-01'], ends=['03-31','06-30','09-30','12-31'];
  setRealizedRange(`${year}-${starts[q-1]}`,`${year}-${ends[q-1]}`);
}));
$('#applyRealizedFilter').onclick=()=>{
  const start=$('#realizedStart').value,end=$('#realizedEnd').value;
  if(start&&end&&start>end){modal(`<h3>日期範圍不正確</h3><p>開始日期不能晚於結束日期。</p><button class="primary" value="ok">知道了</button>`);return}
  updateRealizedSummary();
};
$('#clearRealizedFilter').onclick=()=>setRealizedRange('','');
const incomeCategories=['固定薪資','薪資','獎金','投資','其他'];
// 固定支出／固定薪資：首次記錄後建立每月模板，依原日期自動補入，並以月份鍵避免重複。
function runMonthlyRecurring(){
  db.recurring=Array.isArray(db.recurring)?db.recurring:[];
  const currentMonth=month(), todayDate=today();
  let changed=false;
  for(const rule of db.recurring){
    if(!['固定支出','固定薪資'].includes(rule.cat))continue;
    const startMonth=String(rule.startDate||'').slice(0,7), day=Number(rule.day)||1;
    if(!startMonth)continue;
    let [year,mon]=startMonth.split('-').map(Number);
    while(true){
      mon++; if(mon>12){mon=1;year++;}
      const ym=`${year}-${String(mon).padStart(2,'0')}`;
      if(ym>currentMonth)break;
      const lastDay=new Date(year,mon,0).getDate(), actualDay=Math.min(day,lastDay);
      const datePart=`${ym}-${String(actualDay).padStart(2,'0')}`;
      if(datePart>todayDate)continue;
      const key=ym;
      const exists=db.tx.some(x=>x.recurringId===rule.id&&x.recurringMonth===key)||(Array.isArray(rule.skippedMonths)&&rule.skippedMonths.includes(key));
      if(!exists){
        const time=String(rule.startDate).includes('T')?rule.startDate.slice(11,16):'09:00';
        db.tx.push({id:uid(),title:rule.title,amount:Number(rule.amount)||0,kind:rule.kind,cat:rule.cat,date:`${datePart}T${time}`,createdAt:Date.now(),recurringId:rule.id,recurringMonth:key,autoRecurring:true});
        changed=true;
      }
    }
  }
  if(changed)save();
}
function fillCats(){
  const categories=kind==='income'?incomeCategories:db.s.cats.map(c=>c.name).concat('其他');
  const previous=$('#category').value;
  $('#category').innerHTML=categories.map(name=>`<option value="${esc(name)}">${esc(name)}</option>`).join('');
  if(categories.includes(previous))$('#category').value=previous;
}
$$('.kind').forEach(b=>b.onclick=()=>{
  kind=b.dataset.kind;
  $$('.kind').forEach(x=>x.classList.toggle('active',x===b));
  $('#category').disabled=false;
  fillCats();
});
$('#date').value=nowLocal();
$('#addRecord').onclick=()=>{let title=$('#title').value.trim(),amount=toNum($('#amount').value);if(!title||amount<=0)return toast('請輸入明細與正確金額');let cat=$('#category').value||'其他';const dateValue=$('#date').value||nowLocal();const recurring=['固定支出','固定薪資'].includes(cat);let recurringId=null;if(recurring){db.recurring=Array.isArray(db.recurring)?db.recurring:[];recurringId=uid();db.recurring.push({id:recurringId,title,amount,kind,cat,startDate:dateValue,day:Number(dateValue.slice(8,10))||1});}db.tx.push({id:uid(),title,amount,kind,cat,date:dateValue,createdAt:Date.now(),...(recurring?{recurringId,recurringMonth:dateValue.slice(0,7)}:{})});save();$('#title').value=$('#amount').value='';$('#date').value=nowLocal();toast(recurring?'已記錄，之後每月會自動帶入！♡':'記好了！♡');if(kind==='expense')checkOver(cat);render()};


const transactionPalette=['#D98291','#D69A55','#78A99A','#8D91C8','#B184B8','#6F9FB8','#C28A63','#91A86B','#C47D9E','#7EAAA9','#A68A6D','#9B91B9'];
function transactionCategoryColor(name){
  const value=String(name||'其他');
  let hash=0;
  for(let i=0;i<value.length;i++)hash=(hash*31+value.charCodeAt(i))>>>0;
  return transactionPalette[hash%transactionPalette.length];
}

function transactionCategories(txKind){
  return txKind==='income'?incomeCategories:db.s.cats.map(c=>c.name).concat('其他');
}
function openTransactionEditor(id){
  const tx=db.tx.find(x=>x.id===id);
  if(!tx)return;
  const cats=transactionCategories(tx.kind);
  const dateValue=String(tx.date||nowLocal()).slice(0,16);
  modal(`<h3>修改${tx.kind==='income'?'收入':'支出'}紀錄</h3>
    <label>明細<input id="txEditTitle" value="${esc(tx.title)}"></label>
    <label>金額<input id="txEditAmount" inputmode="decimal" value="${formatNum(tx.amount)}"></label>
    <label>類別<select id="txEditCat">${cats.map(c=>`<option value="${esc(c)}" ${c===tx.cat?'selected':''}>${esc(c)}</option>`).join('')}</select></label>
    <label>日期<input id="txEditDate" type="datetime-local" value="${esc(dateValue)}"></label>
    <div class="row transaction-edit-actions"><button class="secondary" id="txEditCancel" type="button">取消</button><button class="primary" id="txEditSave" type="button">儲存修改</button></div>
    <p class="hint">修改只會更新這筆紀錄；已建立的每月固定項目設定不會因此改變。</p>`);
  $('#txEditSave').onclick=()=>{
    const title=$('#txEditTitle').value.trim(), amount=toNum($('#txEditAmount').value), cat=$('#txEditCat').value, date=$('#txEditDate').value;
    if(!title||amount<=0||!date){toast('請填寫明細、正確金額及日期');return}
    tx.title=title;tx.amount=amount;tx.cat=cat;tx.date=date;tx.editedAt=Date.now();
    save();$('#dlg').close();render();toast('紀錄已修改 ♡');
    if(tx.kind==='expense')checkOver(cat);
  };
  $('#txEditCancel').onclick=()=>$('#dlg').close();
}
function deleteTransaction(id){
  const index=db.tx.findIndex(x=>x.id===id);
  if(index<0)return;
  const tx=db.tx[index];
  modal(`<h3>確定刪除這筆紀錄嗎？</h3><p>「${esc(tx.title)}」${tx.kind==='income'?'收入':'支出'} ${m(tx.amount)}</p><p>刪除後無法復原。</p><div class="row"><button class="secondary" id="txDeleteCancel" type="button">取消</button><button class="primary" id="txDeleteConfirm" type="button">確定刪除</button></div>`);
  $('#txDeleteCancel').onclick=()=>$('#dlg').close();
  $('#txDeleteConfirm').onclick=()=>{
    db.tx.splice(index,1);
    // If this is the original recurring entry, also cancel its future monthly rule.
    if(tx.recurringId&&!tx.autoRecurring){
      db.recurring=(db.recurring||[]).filter(r=>r.id!==tx.recurringId);
    }else if(tx.recurringId&&tx.autoRecurring){
      const rule=(db.recurring||[]).find(r=>r.id===tx.recurringId);
      if(rule){rule.skippedMonths=Array.isArray(rule.skippedMonths)?rule.skippedMonths:[];const ym=String(tx.date||'').slice(0,7);if(ym&&!rule.skippedMonths.includes(ym))rule.skippedMonths.push(ym);}
    }
    save();$('#dlg').close();render();toast('紀錄已刪除');
  };
}
function handleTransactionActions(e){
  const edit=e.target.closest('[data-edit-tx]');
  if(edit){openTransactionEditor(edit.dataset.editTx);return}
  const del=e.target.closest('[data-delete-tx]');
  if(del)deleteTransaction(del.dataset.deleteTx);
}
$('#ledgerRecords').addEventListener('click',handleTransactionActions);
$('#recent').addEventListener('click',handleTransactionActions);
function checkOver(cat){let c=db.s.cats.find(x=>x.name===cat),key=month()+cat;if(c&&db.s.notify&&catSpent(cat)>c.budget&&!db.s.notified?.includes(key)){db.s.notified=[...(db.s.notified||[]),key];save();modal(`<h3>預算小提醒 🌷</h3><p>${esc(cat)}分類已超過本月預算囉。紀錄仍然會保留，我們一起慢慢調整。</p><button class="primary" value="ok">知道了</button>`)}}
function updateRealizedSummary(){
  const start=$('#realizedStart')?.value||'', end=$('#realizedEnd')?.value||'';
  const filtered=db.sales.filter(x=>(!start||x.date>=start)&&(!end||x.date<=end));
  const total=filtered.reduce((sum,x)=>sum+Number(x.net||0),0);
  $('#realized').textContent=(total>=0?'+':'−')+m(Math.abs(total));
  $('#realized').style.color=total>=0?'#638c73':'#c77b87';
  const selected=!!(start||end);
  $('#realizedLabel').textContent=selected?'期間已實現淨損益':'累計已實現淨損益';
  $('#realizedPeriodHint').textContent=selected?`期間內共 ${filtered.length} 筆賣出紀錄`:'不抓行情、不計算未實現損益';
  $('#realizedFilterHint').textContent=selected?`${start||'最早交易'} 至 ${end||'最新交易'}｜共 ${filtered.length} 筆`:'目前顯示全部交易期間';
}

let ledgerRange=(()=>{const [y,mo]=month().split('-').map(Number);return {start:`${y}-${String(mo).padStart(2,'0')}-01`,end:`${y}-${String(mo).padStart(2,'0')}-${String(new Date(y,mo,0).getDate()).padStart(2,'0')}`}})();
let ledgerSort='date-asc';
let ledgerCategories=[];
let ledgerShowAll=false;
const LEDGER_INITIAL_LIMIT=20;
function refreshLedgerCategories(){
  const host=$('#ledgerCategoryOptions');
  if(!host)return;
  const categories=[...new Set([...incomeCategories,...db.s.cats.map(c=>c.name),'其他',...db.tx.map(x=>x.cat).filter(Boolean)])];
  ledgerCategories=ledgerCategories.filter(name=>categories.includes(name));
  host.innerHTML=categories.map((name,index)=>`<label class="ledger-category-option"><input type="checkbox" data-ledger-category="${esc(name)}" ${ledgerCategories.includes(name)?'checked':''}><span>${esc(name)}</span></label>`).join('');
}
function renderLedger(){
  refreshLedgerCategories();
  const start=$('#ledgerStart')?.value||ledgerRange.start||'';
  const end=$('#ledgerEnd')?.value||ledgerRange.end||'';
  const rows=db.tx.filter(x=>{
    const day=String(x.date||'').slice(0,10);
    return (!start||day>=start)&&(!end||day<=end)&&(!ledgerCategories.length||ledgerCategories.includes(x.cat));
  });
  rows.sort((a,b)=>{
    if(ledgerSort==='date-asc')return String(a.date||'').localeCompare(String(b.date||''));
    if(ledgerSort==='edited-desc'){
      const stamp=x=>Number(x.editedAt||x.createdAt||0)||new Date(x.date||0).getTime()||0;
      return stamp(b)-stamp(a);
    }
    return String(b.date||'').localeCompare(String(a.date||''));
  });
  const incomeRows=rows.filter(x=>x.kind==='income');
  const expenseRows=rows.filter(x=>x.kind==='expense');
  const income=incomeRows.reduce((sum,x)=>sum+Number(x.amount||0),0);
  const expense=expenseRows.reduce((sum,x)=>sum+Number(x.amount||0),0);
  $('#ledgerIncome').textContent=m(income);
  $('#ledgerExpense').textContent=m(expense);
  $('#ledgerIncomeCount').textContent=String(incomeRows.length);
  $('#ledgerExpenseCount').textContent=String(expenseRows.length);
  const dateLabel=start||end?`${start||'最早紀錄'} 至 ${end||'最新紀錄'}`:'全部日期';
  const categoryLabel=ledgerCategories.length?ledgerCategories.join('、'):'所有分類';
  $('#ledgerFilterHint').textContent=`${categoryLabel}｜${dateLabel}｜收入 ${incomeRows.length} 筆・支出 ${expenseRows.length} 筆`;
  const visibleRows=ledgerShowAll?rows:rows.slice(0,LEDGER_INITIAL_LIMIT);
  $('#ledgerRecords').innerHTML=visibleRows.map(x=>`<details class="transaction-card ledger-record" style="--transaction-color:${transactionCategoryColor(x.cat)}">
    <summary class="ledger-record-summary"><div class="transaction-main"><div class="transaction-heading"><b class="transaction-title">${esc(x.cat)}</b><span class="transaction-meta">${esc(x.title)} ・ ${esc(x.date||'')}</span></div><strong class="transaction-amount ${x.kind==='income'?'income':'expense'}">${x.kind==='income'?'+':'−'}${m(x.amount)}</strong></div></summary>
    <div class="row transaction-actions"><button type="button" class="mini" data-edit-tx="${esc(x.id)}">修改</button><button type="button" class="mini" data-delete-tx="${esc(x.id)}">刪除</button></div>
  </details>`).join('')||'<p class="hint">這個日期期間沒有收入或支出紀錄。</p>';
  if(rows.length>LEDGER_INITIAL_LIMIT){
    const more=document.createElement('button');
    more.type='button';more.className='secondary ledger-more-toggle';
    more.textContent=ledgerShowAll?'－ 收合明細':'＋ 展開全部（共 '+rows.length+' 筆）';
    more.setAttribute('aria-expanded',String(ledgerShowAll));
    more.addEventListener('click',()=>{ledgerShowAll=!ledgerShowAll;renderLedger();});
    $('#ledgerRecords').append(more);
  }
}
$('#ledgerCategoryOptions').addEventListener('change',e=>{const input=e.target.closest('[data-ledger-category]');if(!input)return;ledgerShowAll=false;const name=input.dataset.ledgerCategory;if(input.checked){if(!ledgerCategories.includes(name))ledgerCategories.push(name)}else{ledgerCategories=ledgerCategories.filter(x=>x!==name)}renderLedger();});
const ledgerSortLabels={'date-asc':'日期：舊到新','date-desc':'日期：新到舊','edited-desc':'編輯日：最新在上'};
$('#ledgerSortToggle').onclick=()=>{const menu=$('#ledgerSortMenu');const open=menu.hidden;menu.hidden=!open;$('#ledgerSortToggle').setAttribute('aria-expanded',String(open));};
$('#ledgerSortMenu').addEventListener('click',e=>{const btn=e.target.closest('[data-ledger-sort]');if(!btn)return;ledgerSort=btn.dataset.ledgerSort;$('#ledgerSortToggle').textContent='排序方式 ▾';$('#ledgerSortMenu').hidden=true;$('#ledgerSortToggle').setAttribute('aria-expanded','false');$$('#ledgerSortMenu button').forEach(b=>b.classList.toggle('active',b===btn));renderLedger();});
$('#ledgerMonths').addEventListener('click',e=>{
  const btn=e.target.closest('[data-ledger-month]');
  if(!btn)return;
  const year=new Date().getFullYear(), monthNum=Number(btn.dataset.ledgerMonth);
  const start=`${year}-${String(monthNum).padStart(2,'0')}-01`;
  const endDay=new Date(year,monthNum,0).getDate();
  const end=`${year}-${String(monthNum).padStart(2,'0')}-${String(endDay).padStart(2,'0')}`;
  ledgerShowAll=false;
  ledgerRange={start,end};
  $('#ledgerStart').value=start;$('#ledgerEnd').value=end;
  $$('#ledgerMonths button').forEach(b=>b.classList.toggle('active',b===btn));
  renderLedger();
});
$('#applyLedgerFilter').onclick=()=>{
  const start=$('#ledgerStart').value,end=$('#ledgerEnd').value;
  if(start&&end&&start>end){modal('<h3>日期範圍不正確</h3><p>開始日期不能晚於結束日期。</p><button class="primary" value="ok">知道了</button>');return}
  ledgerShowAll=false;
  ledgerRange={start,end};
  $$('#ledgerMonths button').forEach(b=>b.classList.remove('active'));
  renderLedger();
};
$('#clearLedgerFilter').onclick=()=>{
  ledgerShowAll=false;
  const [y,mo]=month().split('-').map(Number);
  ledgerRange={start:`${y}-${String(mo).padStart(2,'0')}-01`,end:`${y}-${String(mo).padStart(2,'0')}-${String(new Date(y,mo,0).getDate()).padStart(2,'0')}`};
  $('#ledgerStart').value=ledgerRange.start;$('#ledgerEnd').value=ledgerRange.end;
  ledgerCategories=[];
  $$('#ledgerMonths button').forEach(b=>b.classList.toggle('active',Number(b.dataset.ledgerMonth)===mo));
  ledgerSort='date-asc';$('#ledgerSortToggle').textContent='排序方式 ▾';
  $$('#ledgerSortMenu button').forEach(b=>b.classList.toggle('active',b.dataset.ledgerSort==='date-asc'));
  renderLedger();
};


function dateOnly(v){return new Date(String(v).slice(0,10)+'T00:00:00')}
function dayDiff(a,b){return Math.ceil((dateOnly(b)-dateOnly(a))/86400000)}
function nextFixedSalary(){
 const rules=(db.recurring||[]).filter(r=>r.cat==='固定薪資'&&r.kind==='income'&&r.startDate);
 const todayDate=today(), candidates=[];
 for(const r of rules){
  const d=Number(r.day)||Number(String(r.startDate).slice(8,10))||1;
  let [y,mo]=todayDate.slice(0,7).split('-').map(Number);
  for(let k=0;k<14;k++){
   const yy=y+Math.floor((mo-1+k)/12), mm=(mo-1+k)%12+1;
   const day=Math.min(d,new Date(yy,mm,0).getDate());
   const date=`${yy}-${String(mm).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
   if(date>=todayDate){candidates.push({date,rule:r});break}
  }
 }
 candidates.sort((x,y)=>x.date.localeCompare(y.date));
 return candidates[0]||null;
}
function renderSalaryReminder(){
 const el=$('#salaryReminder'); if(!el)return;
 const next=nextFixedSalary();
 if(!next){el.hidden=true;return}
 const days=dayDiff(today(),next.date);
 if(days<0||days>10){el.hidden=true;return}
 el.hidden=false;
 el.innerHTML=`<strong>💰 加油～快發薪水了！</strong><div class="salary-days">${days===0?'今天就是發薪日！':`還有 ${days} 天`}</div><p class="hint">下一次固定薪資：${next.date}<br>撐下去！快看到薪水了 🐱</p>`;
}
function renderPurposeGoals(){
 const el=$('#purposeGoals');if(!el)return;
 db.purposeGoals=Array.isArray(db.purposeGoals)?db.purposeGoals:[];
 el.innerHTML=db.purposeGoals.map(g=>{
  const remain=Math.max(0,Number(g.target||0)-Number(g.saved||0)), days=Math.max(0,dayDiff(today(),g.deadline)+1);
  const daily=days>0?Math.ceil(remain/days):remain;
  const pct=Math.min(100,Number(g.saved||0)/Math.max(1,Number(g.target||0))*100);
  return `<div class="purpose-goal"><div class="purpose-head"><b>${esc(g.name)}</b><button class="mini" data-goal-edit="${esc(g.id)}">編輯</button><button class="mini" data-goal-delete="${esc(g.id)}">刪除</button></div><strong>${m(g.saved)} / ${m(g.target)}</strong><div class="bar green"><i style="width:${pct}%"></i></div><p class="hint">期限：${esc(g.deadline)}｜剩餘 ${m(remain)}<br>${days>0?`每日建議存 ${m(daily)}（剩 ${days} 天）`:'已到期，停止每日計算'}</p></div>`;
 }).join('')||'<p class="hint">尚未設定目的性預算。</p>';
}
function render(){renderSalaryReminder();renderPurposeGoals();renderLedger();let t=monthTx();$('#spent').textContent=m(spent());$('#saved').textContent=m(monthlyIncome());$('#recent').innerHTML=[...t].reverse().slice(0,5).map(x=>`<details class="transaction-card ledger-record" style="--transaction-color:${transactionCategoryColor(x.cat)}"><summary class="ledger-record-summary"><div class="transaction-main"><div class="transaction-heading"><b class="transaction-title">${esc(x.cat)}</b><span class="transaction-meta">${esc(x.title)} ・ ${esc(x.date||'')}</span></div><strong class="transaction-amount ${x.kind==='income'?'income':'expense'}">${x.kind==='income'?'+':'−'}${m(x.amount)}</strong></div></summary><div class="row transaction-actions"><button type="button" class="mini" data-edit-tx="${esc(x.id)}">修改</button><button type="button" class="mini" data-delete-tx="${esc(x.id)}">刪除</button></div></details>`).join('')||'<p class="hint">還沒有紀錄，從上面開始吧！</p>';
const totalOver=spent()>budget();const budgetCard=$('#budgetTotal').closest('.card');budgetCard.classList.toggle('over-budget',totalOver);$('#budgetTotal').textContent=`${m(spent())} / ${m(budget())}`;$('#budgetTotal').classList.toggle('red',totalOver);$('#totalBar').style.width=Math.min(100,spent()/Math.max(1,budget())*100)+'%';$('#totalBar').classList.toggle('over-budget-fill',totalOver);$('#budgetStatus').classList.toggle('red',totalOver);$('#budgetStatus').innerHTML=totalOver?`⚠️ <b>總預算已超支 ${m(spent()-budget())}</b><br>本月實際支出已超過分類預算總額，請留意後續支出。`:'本月實際支出 / 分類預算總額；預算是上限，省下來就是成果。';
$('#goalView').textContent=m(db.s.goal);$('#actualView').textContent='實際存款 '+m(db.s.actual)+'／目標 '+m(db.s.goal);$('#saveBar').style.width=Math.min(100,db.s.actual/Math.max(1,db.s.goal)*100)+'%';
$('#goalSet').value=formatNum(db.s.goal);$('#actualSet').value=formatNum(db.s.actual);$('#notify').checked=db.s.notify;
const allocation=calculateBudgetTransfers();
$('#categories').innerHTML=db.s.cats.map(c=>{let v=catSpent(c.name),incoming=allocation.transfers.filter(t=>t.to===c.name).reduce((a,t)=>a+t.amount,0),outgoing=allocation.transfers.filter(t=>t.from===c.name).reduce((a,t)=>a+t.amount,0),effective=Math.max(0,Number(c.budget||0)-outgoing),pct=v/Math.max(1,effective)*100,detail=(incoming||outgoing)?`原始 ${m(c.budget)}｜挪入 ${m(incoming)}｜挪出 ${m(outgoing)}`:`原始預算 ${m(c.budget)}`,shownPct=Math.round(pct);return `<div class="category" role="button" tabindex="0" data-edit="${esc(c.name)}" aria-label="編輯${esc(c.name)}分類預算"><div class="line"><span>${c.icon} ${esc(c.name)} <small>第${c.level}級</small></span><b class="${v>effective?'red':''}">${m(v)} / ${m(effective)}</b></div><div class="bar category-bar"><i style="width:${Math.min(100,pct)}%;background:${v>effective?'#d96e7b':pct>=80?'#e4b85e':'#df91a6'}"></i><span class="bar-percent">${shownPct}%</span></div><p class="hint">${detail}${v>effective?'<br>尚有超支 '+m(v-effective):''}</p></div>`}).join('');
$('#priority').innerHTML=db.s.cats.filter(c=>c.level>=3).map(c=>`<div class="priority-row"><span>${esc(c.name)}</span><select data-level="${esc(c.name)}"><option value="3" ${c.level===3?'selected':''}>第三級</option><option value="4" ${c.level===4?'selected':''}>第四級</option><option value="5" ${c.level===5?'selected':''}>第五級</option></select></div>`).join('');
let over=db.s.cats.filter(c=>catSpent(c.name)>c.budget);$('#insight').innerHTML=over.length?'<b>本月支出提醒 ♡</b><br>'+over.map(c=>esc(c.name)+'超支 '+m(catSpent(c.name)-c.budget)).join('、'):'<b>慢慢來就很好 ✿</b><br>目前沒有分類超支。預算不需要花完。';
const transferRows=allocation.transfers.map(t=>`<div class="lot"><span>${esc(t.from)}（第${t.fromLevel}級）→ ${esc(t.to)}（第${t.toLevel}級）</span><b>${m(t.amount)}</b></div>`).join('');
const uncovered=allocation.categories.filter(c=>c.need-c.covered>0.01).map(c=>`<div class="lot"><span>${esc(c.name)} 尚未補足</span><b class="red">${m(c.need-c.covered)}</b></div>`).join('');
$('#allocation').innerHTML=allocation.transfers.length||uncovered
 ? `<b>本月自動挪用試算 ♡</b><p class="hint">只使用優先級較低（級別數字較大）的分類剩餘預算；第一、第二級不互相挪用。</p>${transferRows}${uncovered?'<p class="hint">可挪用額度用完後，以下超支仍保留：</p>'+uncovered:''}`
 : '<b>目前不需要挪用預算 ✿</b><p class="hint">當分類超支時，系統會先試算第五級，再依序使用第四級、第三級；不足的部分會如實保留為超支。</p>';
updateRealizedSummary();
$('#assets').innerHTML=db.assets.map(a=>{
  let lots=db.lots.filter(l=>l.asset===a.id),q=lots.reduce((s,l)=>s+l.qty-l.sold,0);
  const totalCost=lots.reduce((s,l)=>{const remain=Math.max(0,l.qty-l.sold);return s+remain*l.price+(l.qty>0?l.fee*remain/l.qty:0)},0);
  const avgCost=q>0?totalCost/q:0;
  const realizedProfit=db.sales.filter(x=>x.asset===a.id).reduce((s,x)=>s+Number(x.net||0),0);
  return `<div class="asset"><div class="assethead"><span>${esc(a.name)} <small>${esc(a.code)}</small></span><span class="asset-value"><small class="realized-profit-label">已實現損益</small><b>${m(realizedProfit)}</b><button type="button" class="asset-delete-x" data-delete-asset="${a.id}" aria-label="刪除標的" title="刪除標的">×</button></span></div><div class="asset-cost-summary"><span>平均成本 <b>${m(avgCost)}</b></span><span>總成本 <b>${m(totalCost)}</b></span></div><details class="asset-lot-details"><summary>標的成本明細</summary>${lots.filter(l=>l.qty>l.sold).map(l=>`<div class="lot"><span>${l.date} · ${l.qty} 股 × ${m(l.price)}</span><span>剩 ${l.qty-l.sold} 股</span></div>`).join('')}<p class="hint">剩餘 ${q} 股</p></details><button data-buy="${a.id}">＋買進</button><button data-sell="${a.id}">賣出／選成本批次</button><button data-hist="${a.id}">損益紀錄</button></div>`
}).join('')||'<p class="hint">尚未建立標的。</p>';
}
$('#saveSettings').onclick=()=>{db.s.goal=+toNum($('#goalSet').value)||0;db.s.actual=+toNum($('#actualSet').value)||0;db.s.notify=$('#notify').checked;let excess=db.s.actual-db.s.goal;if(excess>0){db.s.reward=Math.round(excess*.2);db.s.rewardMonth=nextMonth();modal(`<h3>太棒了！存款超過目標 ✨</h3><p>超額存款 ${m(excess)}，其中 20%（${m(db.s.reward)}）成為下月一次性獎勵預算。</p><button class="primary" value="ok">收下獎勵</button>`)}else{db.s.reward=0;db.s.rewardMonth='';modal(`<h3>這個月辛苦了 🌷</h3><p>未達存款目標，下個月回到原始支出預算。以下會列出支出超支分類供你檢視。</p><button class="primary" value="ok">知道了</button>`)}save();render()};
$('#newCategory').onclick=()=>modal(`<h3>新增分類</h3><label>名稱<input id="cn"></label><label>每月預算<input id="cb" type="number" value="1000"></label><label>優先級<select id="cl"><option value="3">第三級</option><option value="4">第四級</option><option value="5">第五級</option></select></label><button class="primary" id="createCat">建立</button>`);
$('#dlg').addEventListener('click',e=>{if(e.target.id==='createCat'){let n=$('#cn').value.trim();if(!n||db.s.cats.some(c=>c.name===n))return;db.s.cats.push({name:n,budget:+toNum($('#cb').value)||0,level:+$('#cl').value,icon:'♡'});save();$('#dlg').close();fillCats();render()}});
function editCategoryCard(target){const card=target.closest('.category[data-edit]');if(!card)return;let n=card.dataset.edit,c=db.s.cats.find(x=>x.name===n);if(!c)return;modal(`<h3>編輯 ${esc(n)}</h3><label>每月預算<input id="eb" type="number" min="0" value="${c.budget}"></label><button class="primary" id="updateCat">儲存</button>`);$('#updateCat').onclick=()=>{c.budget=Math.max(0,+toNum($('#eb').value)||0);save();$('#dlg').close();render()}}
$('#categories').addEventListener('click',e=>editCategoryCard(e.target));
$('#categories').addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('.category[data-edit]')){e.preventDefault();editCategoryCard(e.target)}});
$('#priority').addEventListener('change',e=>{let n=e.target.dataset.level;if(!n)return;db.s.cats.find(c=>c.name===n).level=+e.target.value;save();render()});
// 建立標的改用文件層級事件委派，避免分頁切換或舊節點造成按鈕事件遺失。
document.addEventListener('click',function(event){
  const button=event.target.closest('#createAsset');
  if(!button)return;
  event.preventDefault();
  const name=$('#assetName')?.value.trim()||'';
  const code=$('#assetCode')?.value.trim()||'';
  if(!name){toast('請先輸入商品名稱，例如：台積電');$('#assetName')?.focus();return}
  try{
    if(!Array.isArray(db.assets))db.assets=[];
    if(db.assets.some(a=>(a.name||'').trim()===name&&(a.code||'').trim()===code)){
      modal(`<h3>已有重複標的 ♡</h3><p>「${esc(name)}」已經建立過了，不需要重複新增。</p><button class="primary" value="ok">知道了</button>`);
      return;
    }
    db.assets.push({id:uid(),name,code});
    save();
    $('#assetName').value='';
    $('#assetCode').value='';
    render();
    modal(`<h3>建立成功！✿</h3><p>已成功建立標的「${esc(name)}」${code?`（${esc(code)}）`:''}。</p><button class="primary" value="ok">完成</button>`);
  }catch(err){
    console.error('建立標的失敗',err);
    toast('建立失敗：'+(err?.message||'請檢查瀏覽器儲存空間'));
  }
},true);
$('#assets').addEventListener('click', e => {
  const deleteButton=e.target.closest('[data-delete-asset]');
  if(deleteButton){
    const deleteId=deleteButton.dataset.deleteAsset;
    const target=db.assets.find(x=>x.id===deleteId);
    if(!target)return;
    const relatedLots=db.lots.filter(l=>l.asset===deleteId);
    const relatedSales=db.sales.filter(x=>x.asset===deleteId);
    modal(`<h3>確定刪除標的嗎？</h3><p>確定要刪除「${esc(target.name)}」嗎？</p><p>這會一併刪除 ${relatedLots.length} 筆買進成本批次及 ${relatedSales.length} 筆賣出／損益紀錄，且無法復原。</p><div class="row delete-confirm-actions"><button class="secondary" value="cancel">取消</button><button class="primary" type="button" id="confirmDeleteAsset">確定刪除</button></div>`);
    $('#confirmDeleteAsset').onclick=()=>{
      db.assets=db.assets.filter(x=>x.id!==deleteId);
      db.lots=db.lots.filter(x=>x.asset!==deleteId);
      db.sales=db.sales.filter(x=>x.asset!==deleteId);
      save();
      $('#dlg').close();
      render();
      modal(`<h3>刪除成功！✿</h3><p>已成功刪除標的「${esc(target.name)}」，相關買進成本批次及賣出／損益紀錄也已一併刪除。</p><button class="primary" value="ok">完成</button>`);
    };
    return;
  }
  const id = e.target.dataset.buy || e.target.dataset.sell || e.target.dataset.hist;
  if (!id) return;
  const a = db.assets.find(x => x.id === id);
  if (e.target.dataset.buy) {
    modal(`<h3>買進｜${esc(a.name)}</h3><label>日期<input id="bd" type="date" value="${today()}"></label><label>股數<input id="bq" type="number" min="0" step="any"></label><label>每股價格<input id="bp" type="number" min="0" step="any"></label><label>買進費用<input id="bf" type="number" min="0" value="0"></label><button class="primary" id="buyOK">建立成本批次</button>`);
    $('#buyOK').onclick = () => {
      const q=toNum($('#bq').value), price=toNum($('#bp').value);
      if(q<=0 || price<0) return;
      db.lots.push({id:uid(),asset:id,date:$('#bd').value,qty:q,price,fee:+toNum($('#bf').value)||0,sold:0});
      save(); $('#dlg').close(); render();
    };
  } else if (e.target.dataset.sell) {
    const lots=db.lots.filter(l=>l.asset===id && l.qty>l.sold);
    if(!lots.length) return;
    const totalAvailable=lots.reduce((s,l)=>s+l.qty-l.sold,0);
    let selectedLotIds=[];
    modal(`<h3>賣出｜${esc(a.name)}</h3>
      <label>日期<input id="sd" type="date" value="${today()}"></label>
      <label>賣出股數<input id="sq" type="number" min="0" max="${totalAvailable}" step="any" placeholder="先輸入賣出股數"></label>
      <label>每股賣價<input id="sp" type="number" min="0" step="any" placeholder="輸入每股賣價"></label>
      <label>賣出費用合計<input id="sf" type="number" min="0" value="0"></label>
      <p class="hint">先輸入賣出股數，再點選下方要沖銷的買進批次。系統會自動分配股數，不需手動輸入。</p>
      <div id="lotPicker">${lots.map(l=>`<button type="button" class="lot-pick" data-pick-lot="${l.id}"><span>${l.date}｜成本 ${m(l.price)}｜可用 ${l.qty-l.sold} 股</span><b>點選批次</b></button>`).join('')}</div>
      <div id="allocSummary" class="allocation-summary">已選 0 / 0 股</div>
      <button class="primary" id="sellOK" disabled>確認賣出</button>`);
    const updateLotSelection=()=>{
      const requested=toNum($('#sq').value);
      let left=Math.max(0,requested), allocated=0;
      const allocationById={};
      selectedLotIds.forEach(lotId=>{
        const lot=lots.find(x=>x.id===lotId);
        if(!lot)return;
        const available=Math.max(0,lot.qty-lot.sold);
        const amount=Math.min(available,left);
        allocationById[lotId]=amount;
        left-=amount;
        allocated+=amount;
      });
      $$('.lot-pick').forEach(btn=>{
        const lot=lots.find(x=>x.id===btn.dataset.pickLot);
        const amount=allocationById[lot.id]||0;
        btn.classList.toggle('selected',selectedLotIds.includes(lot.id));
        btn.querySelector('b').textContent=selectedLotIds.includes(lot.id)?`沖銷 ${amount} 股`:'點選批次';
        btn.disabled=!selectedLotIds.includes(lot.id) && (requested<=0 || left<=0);
      });
      $('#allocSummary').textContent=`已選 ${allocated} / ${requested||0} 股${left>0?`，尚差 ${left} 股`:''}`;
      $('#sellOK').disabled=!(requested>0 && requested<=totalAvailable && Math.abs(allocated-requested)<1e-7 && toNum($('#sp').value)>0);
      return {allocated,allocationById};
    };
    $('#sq').addEventListener('input',updateLotSelection);
    $('#sp').addEventListener('input',updateLotSelection);
    $('#lotPicker').addEventListener('click',ev=>{
      const btn=ev.target.closest('[data-pick-lot]');
      if(!btn)return;
      const lotId=btn.dataset.pickLot;
      selectedLotIds=selectedLotIds.includes(lotId)?selectedLotIds.filter(x=>x!==lotId):[...selectedLotIds,lotId];
      updateLotSelection();
    });
    $('#sellOK').onclick=()=>{
      const q=toNum($('#sq').value), price=toNum($('#sp').value), fee=toNum($('#sf').value)||0;
      const {allocationById,allocated}=updateLotSelection();
      if(q<=0 || q>totalAvailable || Math.abs(q-allocated)>1e-7 || price<=0)return;
      const alloc=selectedLotIds.map(lotId=>({l:db.lots.find(l=>l.id===lotId),q:allocationById[lotId]||0})).filter(x=>x.q>0);
      if(alloc.some(x=>!x.l || x.q>x.l.qty-x.l.sold))return;
      const cost=alloc.reduce((v,x)=>v+x.q*x.l.price+x.l.fee*x.q/x.l.qty,0);
      const net=q*price-fee-cost;
      alloc.forEach(x=>x.l.sold+=x.q);
      db.sales.push({id:uid(),asset:id,date:$('#sd').value,q,price,fee,cost,net,alloc:alloc.map(x=>({lot:x.l.id,q:x.q}))});
      save(); $('#dlg').close(); render();
      modal(`<h3>交易完成 ✿</h3><p>已沖銷成本 ${m(cost)}</p><h2 style="color:${net>=0?'#638c73':'#c77b87'}">${net>=0?'+':'−'}${m(Math.abs(net))}</h2><p class="hint">已實現淨損益（已扣費用）。</p><button class="primary" value="ok">完成</button>`);
    };
    updateLotSelection();
  } else {
    const sales=db.sales.filter(x=>x.asset===id).slice().reverse();
    modal(`<h3>${esc(a.name)}｜交易損益紀錄</h3>${sales.map(x=>{
      const gross=x.q*x.price;
      const batchDetails=(x.alloc||[]).map(item=>{
        const lot=db.lots.find(l=>l.id===item.lot);
        const lotCost=lot?item.q*lot.price+(lot.qty>0?lot.fee*item.q/lot.qty:0):0;
        return `<div class="sale-batch-row"><span>${lot?esc(lot.date):'買進批次'}｜${lot?m(lot.price):'—'} 元／股 × ${item.q} 股</span><b>${m(lotCost)}</b></div>`;
      }).join('');
      return `<section class="sale-history-card">
        <div class="sale-history-head"><b>${esc(x.date)}</b><strong class="${x.net>=0?'profit':'loss'}">${x.net>=0?'+':'−'}${m(Math.abs(x.net))}</strong></div>
        <div class="sale-history-grid">
          <span>賣出股數</span><b>${x.q} 股</b>
          <span>當時賣價</span><b>${m(x.price)} 元／股</b>
          <span>賣出總額</span><b>${m(gross)}</b>
          <span>沖銷成本</span><b>${m(x.cost)}</b>
          <span>賣出費用</span><b>${m(x.fee||0)}</b>
          <span>已實現淨損益</span><b class="${x.net>=0?'profit':'loss'}">${x.net>=0?'+':'−'}${m(Math.abs(x.net))}</b>
        </div>
        <details class="sale-batch-details"><summary>查看沖銷成本批次（${(x.alloc||[]).length} 筆）</summary>${batchDetails||'<p class="hint">沒有批次明細</p>'}</details>
      </section>`;
    }).join('')||'<p>尚無賣出紀錄</p>'}<button class="primary" value="ok">關閉</button>`);
  }
});
$('#spin').onclick=()=>{let opts=$('#places').value.split('\n').map(x=>x.trim()).filter(Boolean);if(!opts.length){$('#result').textContent='先輸入幾間店家吧！';return}spins++;let choice=opts[Math.floor(Math.random()*opts.length)];$('#rouletteCat').textContent=Math.random()<.7?['🐈','😽','🐾'][Math.floor(Math.random()*3)]:' ';$('#wheel').style.transform=`rotate(${1440+Math.random()*720}deg)`;$('#result').textContent='今天就決定吃：'+choice;if(spins>1)alert(['大哥：還選不出來喔？','癡心：我肚子都餓了啦！','阿噗：再轉一次嘛！'][Math.floor(Math.random()*3)])};
runMonthlyRecurring();fillCats();$('#date').value=nowLocal();$('#ledgerStart').value=ledgerRange.start;$('#ledgerEnd').value=ledgerRange.end;$$('#ledgerMonths button').forEach(b=>b.classList.toggle('active',Number(b.dataset.ledgerMonth)===Number(month().slice(5,7))));setupNumericInputs(document);numericObserver.observe(document.body,{childList:true,subtree:true});render();if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});

// v57 theme selection is presentation-only and persists independently from accounting data.
const themeSelect=$('#themeSelect');
if(themeSelect){
 const theme=localStorage.getItem('dailyMeowTheme')||'cute';
 document.documentElement.dataset.theme=theme;themeSelect.value=theme;
 themeSelect.addEventListener('change',()=>{document.documentElement.dataset.theme=themeSelect.value;localStorage.setItem('dailyMeowTheme',themeSelect.value)});
}
$('#addGoal').onclick=()=>openPurposeGoal();
function openPurposeGoal(existing=null){
 const g=existing||{name:'',target:0,saved:0,deadline:today()};
 modal(`<h3>${existing?'編輯':'新增'}目的性預算</h3><label>目標名稱<input id="pgName" value="${esc(g.name)}" placeholder="例如：旅遊基金"></label><label>目標金額<input id="pgTarget" type="number" min="1" value="${g.target||''}"></label><label>目前已存金額<input id="pgSaved" type="number" min="0" value="${g.saved||0}"></label><label>存款期限<input id="pgDeadline" type="date" value="${esc(g.deadline)}"></label><button class="primary" id="pgSave">儲存目標</button>`);
 $('#pgSave').onclick=()=>{
  const name=$('#pgName').value.trim(),target=toNum($('#pgTarget').value),saved=toNum($('#pgSaved').value),deadline=$('#pgDeadline').value;
  if(!name||target<=0||!deadline)return toast('請填寫名稱、目標金額及期限');
  if(deadline<today())return toast('期限不能早於今天');
  db.purposeGoals=Array.isArray(db.purposeGoals)?db.purposeGoals:[];
  if(existing)Object.assign(existing,{name,target,saved,deadline});else db.purposeGoals.push({id:uid(),name,target,saved,deadline});
  save();$('#dlg').close();render();
 };
}
$('#purposeGoals').addEventListener('click',e=>{
 const edit=e.target.closest('[data-goal-edit]'),del=e.target.closest('[data-goal-delete]');
 if(edit){const g=db.purposeGoals.find(x=>x.id===edit.dataset.goalEdit);if(g)openPurposeGoal(g)}
 if(del){db.purposeGoals=db.purposeGoals.filter(x=>x.id!==del.dataset.goalDelete);save();render()}
});
