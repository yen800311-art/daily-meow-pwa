const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],uid=()=>crypto.randomUUID?.()||String(Date.now()+Math.random()),m=n=>'$'+Math.round(+n||0).toLocaleString('zh-TW'),today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`},nowLocal=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}T${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`},month=()=>today().slice(0,7);
const toNum=v=>{const n=Number(String(v??'').replace(/,/g,'').trim());return Number.isFinite(n)?n:0};
const formatNum=v=>{const raw=String(v??'').replace(/,/g,'').trim();if(!raw||raw==='-')return raw;const parts=raw.split('.');parts[0]=parts[0].replace(/\B(?=(\d{3})+(?!\d))/g,',');return parts.join('.')};
function setupNumericInputs(root=document){root.querySelectorAll('input[type="number"]').forEach(el=>{el.type='text';el.inputMode=el.step==='any'?'decimal':'numeric';el.dataset.numeric='1';el.value=formatNum(el.value)});root.querySelectorAll('input[data-numeric]').forEach(el=>{if(el.dataset.numericReady)return;el.dataset.numericReady='1';el.addEventListener('input',()=>{const start=el.selectionStart,old=el.value;const clean=old.replace(/[^0-9.\-]/g,'');const parts=clean.split('.');const normalized=parts.shift()+(parts.length?'.'+parts.join(''):'');el.value=formatNum(normalized);try{const pos=Math.max(0,(start||0)+(el.value.length-old.length));el.setSelectionRange(pos,pos)}catch{}});el.addEventListener('blur',()=>{el.value=formatNum(el.value)})})}
const numericObserver=new MutationObserver(()=>setupNumericInputs(document));
const base={tx:[],assets:[],lots:[],sales:[],s:{income:50000,budget:35000,goal:15000,actual:0,notify:true,cats:[{name:'固定支出',budget:12000,level:1,icon:'🏠'},{name:'餐飲',budget:8000,level:2,icon:'🍱'},{name:'交通',budget:3000,level:2,icon:'🚌'},{name:'娛樂',budget:4000,level:4,icon:'🎀'},{name:'購物',budget:3000,level:5,icon:'🛍️'}],reward:0,rewardMonth:''}};
// v59 multi-ledger storage: the existing v58 data is migrated intact into the first ledger.
const BOOKS_KEY='dailyMeowBooks',ACTIVE_BOOK_KEY='dailyMeowActiveBook',BOOK_DATA_PREFIX='dailyMeowBook:';
function readBooks(){try{const v=JSON.parse(localStorage.getItem(BOOKS_KEY)||'null');return Array.isArray(v)?v:null}catch{return null}}
let books=readBooks();
if(!books||!books.length){
 const oldRaw=localStorage.getItem('dailyMeow'),oldTheme=localStorage.getItem('dailyMeowTheme')||'cute';
 const first={id:'default',name:'我的帳簿',theme:oldTheme};books=[first];
 if(oldRaw)localStorage.setItem(BOOK_DATA_PREFIX+first.id,oldRaw);
 localStorage.setItem(BOOKS_KEY,JSON.stringify(books));localStorage.setItem(ACTIVE_BOOK_KEY,first.id);
}
let activeBookId=localStorage.getItem(ACTIVE_BOOK_KEY)||books[0].id;
if(!books.some(b=>b.id===activeBookId)){activeBookId=books[0].id;localStorage.setItem(ACTIVE_BOOK_KEY,activeBookId)}
let activeBook=books.find(b=>b.id===activeBookId);
let db=(()=>{try{return {...base,...JSON.parse(localStorage.getItem(BOOK_DATA_PREFIX+activeBookId)||localStorage.getItem('dailyMeow')||'{}')}}catch{return structuredClone(base)}})(),kind='expense',spins=0;
// Per-ledger in-app reminder preferences. Migrate the former budget-overrun checkbox.
db.notifications={salary:true,overBudget:db.s?.notify!==false,fixedRecurring:false,...(db.notifications||{})};
db.notificationHistory=Array.isArray(db.notificationHistory)?db.notificationHistory:[];
// v59 savings system: monthly deposits are split into protected accumulated savings,
// excess-savings reserve, and next-month spending reward. Legacy purpose goals remain
// stored untouched for backward compatibility, but are no longer shown as active goals.
db.savings=db.savings&&typeof db.savings==='object'?db.savings:{settlements:[],rewardRate:20};
db.savings.settlements=Array.isArray(db.savings.settlements)?db.savings.settlements:[];
db.savings.rewardRate=Math.max(0,Math.min(50,Number(db.savings.rewardRate??20)));
// Initialize monthSettings before iterating it. Older user data may not contain this field.
db.savings.monthSettings=db.savings.monthSettings&&typeof db.savings.monthSettings==='object'&&!Array.isArray(db.savings.monthSettings)?db.savings.monthSettings:{};
Object.entries(db.savings.monthSettings).forEach(([ym,v])=>{if(v&&typeof v==='object')v.rate=Math.max(0,Math.min(50,Number(v.rate??db.savings.rewardRate)||0));});
db.s.rewardByMonth=db.s.rewardByMonth&&typeof db.s.rewardByMonth==='object'?db.s.rewardByMonth:{};
// v41 資料清理：移除 v40 股票買賣同步到明細帳的紀錄，保留其他手動記帳資料。
const stockSyncCountBefore=Array.isArray(db.tx)?db.tx.length:0;
db.tx=(Array.isArray(db.tx)?db.tx:[]).filter(x=>!(x.stockTradeType==='buy'||x.stockTradeType==='sell'||x.stockTradeId||x.stockAsset));
if(db.tx.length!==stockSyncCountBefore){localStorage.setItem(BOOK_DATA_PREFIX+activeBookId,JSON.stringify(db));localStorage.setItem('dailyMeow',JSON.stringify(db))}
function save(){const raw=JSON.stringify(db);localStorage.setItem(BOOK_DATA_PREFIX+activeBookId,raw);localStorage.setItem('dailyMeow',raw)}
function monthTx(){return db.tx.filter(x=>x.date.slice(0,7)===month())}
const SAVINGS_ENTRY_CATEGORY='存款';
function monthlySavingsEntries(ym=month()){return (db.tx||[]).filter(x=>x.kind==='expense'&&x.cat===SAVINGS_ENTRY_CATEGORY&&String(x.date||'').slice(0,7)===ym).reduce((sum,x)=>sum+Number(x.amount||0),0)}
function spent(){return monthTx().filter(x=>x.kind==='expense'&&x.cat!==SAVINGS_ENTRY_CATEGORY).reduce((a,x)=>a+x.amount,0)}
function monthlyIncome(){return monthTx().filter(x=>x.kind==='income').reduce((a,x)=>a+Number(x.amount||0),0)}
function monthlyAvailable(){return monthlyIncome()-spent()-Number(db.s.goal||0)}
function catSpent(n){if(n===SAVINGS_ENTRY_CATEGORY)return 0;return monthTx().filter(x=>x.kind==='expense'&&x.cat===n).reduce((a,x)=>a+x.amount,0)}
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
function previousMonth(ym=month()){let [y,mo]=ym.split('-').map(Number),d=new Date(y,mo-2,1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`}
function monthSavingsSettings(ym){return db.savings.monthSettings?.[ym]||{goal:Math.max(0,Number(db.s.goal)||0),rate:Math.max(0,Math.min(50,Number(db.savings.rewardRate)||0))}}
function monthKeyNext(ym){const [y,mo]=ym.split('-').map(Number),d=new Date(y,mo,1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`}
function pendingSavingsMonth(){
 const lastClosed=previousMonth(),settled=new Set((db.savings.settlements||[]).map(x=>x.month));
 const recordedMonths=(db.tx||[]).filter(x=>x.kind==='expense'&&x.cat===SAVINGS_ENTRY_CATEGORY&&/^\d{4}-\d{2}/.test(String(x.date||''))).map(x=>String(x.date).slice(0,7));
 const knownMonths=[...settled,...recordedMonths].filter(x=>/^\d{4}-\d{2}$/.test(x)&&x<=lastClosed).sort();
 let cursor=knownMonths[0]||lastClosed;
 while(cursor<=lastClosed){if(!settled.has(cursor))return cursor;cursor=monthKeyNext(cursor)}
 return null;
}
function rewardForMonth(ym){
 const mapped=Number(db.s.rewardByMonth?.[ym]);
 if(Number.isFinite(mapped)&&Object.prototype.hasOwnProperty.call(db.s.rewardByMonth||{},ym))return Math.max(0,mapped);
 return db.s.rewardMonth===ym?Math.max(0,Number(db.s.reward||0)):0;
}
const REWARD_CATEGORY='上月獎勵金';
function ensureRewardCategory(){
 let cat=db.s.cats.find(c=>c.name===REWARD_CATEGORY),changed=false;
 const amount=rewardForMonth(month());
 if(!cat){cat={name:REWARD_CATEGORY,budget:amount,level:5,icon:'🎁',system:true};db.s.cats.push(cat);changed=true;}
 if(Number(cat.budget||0)!==amount||cat.level!==5||cat.system!==true||cat.icon!=='🎁'){cat.budget=amount;cat.level=5;cat.icon='🎁';cat.system=true;changed=true;}
 return changed;
}
ensureRewardCategory();
function budget(){return db.s.cats.reduce((sum,c)=>sum+Math.max(0,Number(c.budget||0)),0)}
function savingsBalances(excludeTxId=null){
 const settlements=db.savings.settlements||[];
 const accumulated=settlements.reduce((sum,x)=>sum+Number(x.baseDeposit||0),0);
 const reserve=settlements.reduce((sum,x)=>sum+Number(x.reserveDeposit||0),0);
 const withdrawals=(db.tx||[]).filter(x=>x.kind==='expense'&&x.funding&&x.id!==excludeTxId);
 const usedReserve=withdrawals.reduce((sum,x)=>sum+Number(x.funding.reserve||0),0);
 const usedAccumulated=withdrawals.reduce((sum,x)=>sum+Number(x.funding.accumulated||0),0);
 return {accumulated:Math.max(0,accumulated-usedAccumulated),reserve:Math.max(0,reserve-usedReserve),total:Math.max(0,accumulated-usedAccumulated)+Math.max(0,reserve-usedReserve)};
}
function rebuildSavingsFunding(){
 let reserveLeft=(db.savings.settlements||[]).reduce((sum,x)=>sum+Number(x.reserveDeposit||0),0);
 let accumulatedLeft=(db.savings.settlements||[]).reduce((sum,x)=>sum+Number(x.baseDeposit||0),0);
 const funded=(db.tx||[]).filter(x=>x.kind==='expense'&&(x.usesSavings||x.funding)).sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))||Number(a.createdAt||0)-Number(b.createdAt||0));
 for(const tx of funded){
  const amount=Math.max(0,Number(tx.amount)||0),reserve=Math.min(amount,reserveLeft);reserveLeft-=reserve;
  const remaining=amount-reserve,accumulated=Math.min(remaining,accumulatedLeft);accumulatedLeft-=accumulated;
  tx.usesSavings=true;tx.funding={reserve,accumulated,general:Math.max(0,remaining-accumulated)};
 }
}
function fundingLabel(f){if(!f)return '';return `超額存款 ${m(f.reserve||0)}｜累積存款 ${m(f.accumulated||0)}｜一般帳戶 ${m(f.general||0)}`}
function fundingDetails(f){if(!f)return '';const parts=[['超額存款',f.reserve],['累積存款',f.accumulated],['一般帳戶補足',f.general]].filter(([,v])=>Number(v)>0);return `<div class="savings-funding-note"><b>存款扣帳｜付款來源</b>${parts.map(([name,value])=>`<div class="savings-funding-line"><span>${name}</span><strong>${m(value)}</strong></div>`).join('')}</div>`}
function settlementDisplayDate(x){const stamp=Number(x.createdAt||x.updatedAt||0);if(stamp){const d=new Date(stamp);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}return `${x.month||''}-月底`}
function savingsDepositRows(){return (db.savings.settlements||[]).flatMap(x=>{const date=settlementDisplayDate(x),rows=[],reserveFromExcess=Number.isFinite(Number(x.reserveFromExcess))?Number(x.reserveFromExcess):Math.max(0,Number(x.reserveDeposit||0)-Number(x.rewardReturned||0));if(Number(x.baseDeposit)>0)rows.push({id:`saving-base-${x.id}`,kind:'savingsDeposit',cat:'累積存款存入',title:`${x.month} 存款結算`,amount:Number(x.baseDeposit),date,depositType:'累積存款'});if(reserveFromExcess>0)rows.push({id:`saving-reserve-${x.id}`,kind:'savingsDeposit',cat:'超額存款存入',title:`${x.month} 存款結算`,amount:reserveFromExcess,date,depositType:'超額存款'});if(Number(x.rewardReturned)>0)rows.push({id:`saving-reward-return-${x.id}`,kind:'savingsDeposit',cat:'未使用獎勵金轉入超額存款',title:`${x.month} 獎勵金結算`,amount:Number(x.rewardReturned),date,depositType:'未使用獎勵金轉入超額存款'});return rows})}
function saveSettlement({ym,goal,actual,rate,createdAt}){
 const target=Math.max(0,Number(goal)||0),paid=Math.max(0,Number(actual)||0),pct=Math.max(0,Math.min(50,Number(rate)||0));
 const baseDeposit=Math.min(target,paid),excess=Math.max(0,paid-target),reward=Math.round(excess*pct/100);
 const rewardBudget=rewardForMonth(ym),rewardUsed=(db.tx||[]).filter(x=>x.kind==='expense'&&x.cat===REWARD_CATEGORY&&String(x.date||'').slice(0,7)===ym).reduce((sum,x)=>sum+Number(x.amount||0),0);
 const rewardReturned=Math.max(0,rewardBudget-rewardUsed),reserveFromExcess=excess-reward,reserveDeposit=reserveFromExcess+rewardReturned;
 const next=(()=>{const [y,mo]=ym.split('-').map(Number),d=new Date(y,mo,1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`})();
 let row=db.savings.settlements.find(x=>x.month===ym);
 if(!row){row={id:uid(),month:ym,createdAt:createdAt||Date.now()};db.savings.settlements.push(row)}
 Object.assign(row,{goal:target,actual:paid,rate:pct,baseDeposit,reserveFromExcess,rewardReturned,reserveDeposit,reward,rewardBudget,rewardUsed,nextMonth:next,updatedAt:Date.now()});
 rebuildSavingsFunding();
 db.s.rewardByMonth=db.s.rewardByMonth||{};db.s.rewardByMonth[next]=reward;
 // Keep the current-month draft and legacy reward fields coherent only when settling this month.
 // Editing an older month must never overwrite the current month's input.
 if(ym===month()){db.s.actual=paid;db.s.reward=reward;db.s.rewardMonth=next;}
 return row;
}
function renderSavings(){
 const balances=savingsBalances();
 const totalAccumulated=(db.savings.settlements||[]).reduce((sum,x)=>sum+Number(x.baseDeposit||0),0);
 const totalReserve=(db.savings.settlements||[]).reduce((sum,x)=>sum+Number(x.reserveDeposit||0),0);
 const used=(db.tx||[]).filter(x=>x.kind==='expense'&&x.funding).reduce((a,x)=>({reserve:a.reserve+Number(x.funding.reserve||0),accumulated:a.accumulated+Number(x.funding.accumulated||0),general:a.general+Number(x.funding.general||0)}),{reserve:0,accumulated:0,general:0});
 const current=db.savings.settlements.find(x=>x.month===month());
 $('#savingsAccumulated').textContent=m(balances.accumulated);
 $('#savingsReserve').textContent=m(balances.reserve);
 const pending=pendingSavingsMonth();
 $('#savingsCurrentStatus').textContent=current?`本月已結算：實際存款 ${m(current.actual)}｜超額 ${m(Math.max(0,current.actual-current.goal))}｜下月獎勵 ${m(current.reward)}`:pending?`${pending} 尚未結算；系統會依月份順序產生結算預覽；較早月份確認後，才能處理下一個月份。`:'本月尚未結算。新增支出分類「存款」的紀錄，金額會自動累加至本月實際存款。';
 $('#saveSettings').textContent=pending?`預覽 ${pending} 結算`:'目前沒有待結算月份';$('#saveSettings').disabled=!pending;
 $('#saveBar').style.width=Math.min(100,(current?.actual??monthlySavingsEntries())/Math.max(1,db.s.goal)*100)+'%';
 $('#goalSet').value=formatNum(db.s.goal);
 $('#actualSet').value=formatNum(monthlySavingsEntries());
 $('#actualSet').readOnly=true;
 $('#rewardRateSet').value=String(db.savings.rewardRate);
 const deposits=(db.savings.settlements||[]).slice().sort((a,b)=>b.month.localeCompare(a.month)).map(x=>`<div class="savings-history-row"><div><b>${esc(x.month)} 存款結算</b><small>實際 ${m(x.actual)}｜目標 ${m(x.goal)}｜獎勵比例 ${x.rate}%</small><small>累積存款 +${m(x.baseDeposit)}｜超額存款 +${m(x.reserveDeposit)}（含未用獎勵 ${m(x.rewardReturned||0)}）｜下月獎勵 ${m(x.reward)}</small></div><button type="button" class="mini" data-edit-settlement="${esc(x.id)}">修改</button></div>`).join('');
 const withdrawals=(db.tx||[]).filter(x=>x.kind==='expense'&&x.funding).slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))).map(x=>`<div class="savings-history-row"><div><b>${esc(String(x.date||'').slice(0,10))}｜${esc(x.cat)} ${m(x.amount)}</b><small>${esc(x.title||'支出')}｜${fundingLabel(x.funding)}</small></div><span class="savings-out">提款</span></div>`).join('');
 $('#savingsHistory').innerHTML=(deposits||'')+(withdrawals||'')||'<p class="hint">尚無存提紀錄。</p>';
 $('#savingsHistorySummary').textContent=`累積存款累計存入 ${m(totalAccumulated)}、已提領 ${m(used.accumulated)}；超額存款累計存入 ${m(totalReserve)}、已提領 ${m(used.reserve)}。`;
}
function openSettlementEditor(id){
 const row=db.savings.settlements.find(x=>x.id===id);if(!row)return;
 modal(`<h3>修改 ${esc(row.month)} 存款結算</h3><p class="hint">修改後會沖回原分配，再依原本結算時的目標及獎勵比例重新計算。</p><label>當月實際存款<input id="settleEditActual" type="number" min="0" value="${row.actual}"></label><p class="hint">存款目標 ${m(row.goal)}｜當時獎勵比例 ${row.rate}%</p><div class="row transaction-edit-actions"><button class="secondary" type="button" id="settleEditCancel">取消</button><button class="primary" type="button" id="settleEditSave">重新計算</button></div>`);
 $('#settleEditCancel').onclick=()=>$('#dlg').close();
 $('#settleEditSave').onclick=()=>{const actual=toNum($('#settleEditActual').value);if(actual<0)return toast('實際存款不能小於 0');saveSettlement({ym:row.month,goal:row.goal,actual,rate:row.rate,createdAt:row.createdAt});save();$('#dlg').close();render();toast('存款結算已重新計算');};
}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function modal(html){$('#modalBody').innerHTML=html;setupNumericInputs($('#modalBody'));$('#dlg').showModal()}
function toast(t){$('#msg').textContent=t}
function closeDrawer(){const d=$('#sideDrawer'),b=$('#drawerBackdrop'),t=$('#menuToggle');if(!d)return;d.classList.remove('open');d.setAttribute('aria-hidden','true');b.hidden=true;t.setAttribute('aria-expanded','false')}
function show(tab){$$('.tab').forEach(x=>x.classList.toggle('show',x.id===tab));$$('nav button').forEach(x=>x.classList.toggle('on',x.dataset.tab===tab));closeDrawer();render()}
$$('nav button').forEach(b=>b.onclick=()=>show(b.dataset.tab));
$('#menuToggle').onclick=()=>{const d=$('#sideDrawer'),b=$('#drawerBackdrop'),t=$('#menuToggle');d.classList.add('open');d.setAttribute('aria-hidden','false');b.hidden=false;t.setAttribute('aria-expanded','true')};
$('#drawerClose').onclick=closeDrawer;$('#drawerBackdrop').onclick=closeDrawer;$('#homeQuick').onclick=()=>{show('home');window.scrollTo({top:0,behavior:'smooth'});};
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
  const categories=kind==='income'?incomeCategories:db.s.cats.map(c=>c.name).concat('其他',SAVINGS_ENTRY_CATEGORY);
  const previous=$('#category').value;
  $('#category').innerHTML=categories.map(name=>`<option value="${esc(name)}">${esc(name)}</option>`).join('');
  if(categories.includes(previous))$('#category').value=previous;
}
$$('.kind').forEach(b=>b.onclick=()=>{
  kind=b.dataset.kind;
  $$('.kind').forEach(x=>x.classList.toggle('active',x===b));
  $('#category').disabled=false;
  fillCats();
  syncSavingsEntryVisibility();
});
$('#date').value=nowLocal();
function syncSavingsEntryVisibility(){const wrap=$('#useSavingsWrap');if(wrap)wrap.hidden=kind!=='expense'||$('#category')?.value===SAVINGS_ENTRY_CATEGORY}
syncSavingsEntryVisibility();
$('#category').addEventListener('change',syncSavingsEntryVisibility);
function openQuickCalculator(){
 let current='0',stored=null,operator=null,replace=true,equation='';
 const fmt=v=>{if(!Number.isFinite(v))return '錯誤';return String(Number(v.toPrecision(12)))};
 const paint=()=>{const out=$('#calcDisplay'),eq=$('#calcExpression');if(out)out.textContent=current;if(eq)eq.textContent=equation||' ';};
 const calculate=(a,b,op)=>op==='+'?a+b:op==='−'?a-b:op==='×'?a*b:op==='÷'?(b===0?NaN:a/b):b;
 modal(`<div class="quick-calculator"><div class="calculator-head"><h3>金額計算機</h3><p class="hint">可連續輸入多筆金額，再按「＝」計算總額。</p></div><div class="calculator-display-wrap"><div id="calcDisplay" class="calculator-display" aria-live="polite">0</div><div id="calcExpression" class="calculator-expression" aria-live="polite"></div></div><div class="calculator-keys"><button type="button" data-calc="clear" class="calc-function">AC</button><button type="button" data-calc="back" class="calc-function">⌫</button><button type="button" data-calc="op" data-value="÷" class="calc-op">÷</button><button type="button" data-calc="op" data-value="×" class="calc-op">×</button><button type="button" data-calc="digit" data-value="7">7</button><button type="button" data-calc="digit" data-value="8">8</button><button type="button" data-calc="digit" data-value="9">9</button><button type="button" data-calc="op" data-value="−" class="calc-op">−</button><button type="button" data-calc="digit" data-value="4">4</button><button type="button" data-calc="digit" data-value="5">5</button><button type="button" data-calc="digit" data-value="6">6</button><button type="button" data-calc="op" data-value="+" class="calc-op">+</button><button type="button" data-calc="digit" data-value="1">1</button><button type="button" data-calc="digit" data-value="2">2</button><button type="button" data-calc="digit" data-value="3">3</button><button type="button" data-calc="equals" class="calc-equals">＝</button><button type="button" data-calc="digit" data-value="0" class="calc-zero">0</button><button type="button" data-calc="dot">.</button></div><div class="calculator-actions"><button type="button" class="secondary" id="calcCancel">取消</button><button type="button" class="primary" id="calcApply">帶入金額</button></div></div>`);
 const keys=$('#modalBody .calculator-keys');
 keys.addEventListener('click',e=>{const b=e.target.closest('button[data-calc]');if(!b)return;const action=b.dataset.calc,val=b.dataset.value;
  if(action==='clear'){current='0';stored=null;operator=null;replace=true;equation='';}
  else if(action==='digit'){current=replace?val:(current==='0'?val:current+val);equation+=val;replace=false;}
  else if(action==='dot'){if(replace){current='0.';equation+='0.';replace=false}else if(!current.includes('.')){current+='.';equation+='.';}}
  else if(action==='back'){if(!replace){current=current.length>1?current.slice(0,-1):'0';equation=equation.slice(0,-1);}}
  else if(action==='op'){const n=Number(current);if(operator&&stored!==null&&!replace){const result=calculate(stored,n,operator);current=fmt(result);stored=Number(current);}else stored=n;operator=val;replace=true;equation+=` ${val} `;}
  else if(action==='equals'){if(operator&&stored!==null){const left=stored,right=Number(current),op=operator;current=fmt(calculate(left,right,op));equation+=` = ${current}`;stored=null;operator=null;replace=true;}}
  paint();
 });
 $('#calcCancel').onclick=()=>$('#dlg').close();
 $('#calcApply').onclick=()=>{const n=Number(current);if(!Number.isFinite(n)||n<0){toast('計算結果無效，請重新輸入');return}$('#amount').value=fmt(n);$('#dlg').close();$('#amount').focus({preventScroll:true});};
}
$('#openCalculator').onclick=openQuickCalculator;
$('#addRecord').onclick=()=>{let title=$('#title').value.trim(),amount=toNum($('#amount').value);if(amount<=0)return toast('請輸入正確金額');let cat=$('#category').value||'其他';const dateValue=$('#date').value||nowLocal();const recurring=['固定支出','固定薪資'].includes(cat);let recurringId=null;if(recurring){db.recurring=Array.isArray(db.recurring)?db.recurring:[];recurringId=uid();db.recurring.push({id:recurringId,title,amount,kind,cat,startDate:dateValue,day:Number(dateValue.slice(8,10))||1});}const tx={id:uid(),title,amount,kind,cat,date:dateValue,createdAt:Date.now(),...(recurring?{recurringId,recurringMonth:dateValue.slice(0,7)}:{})};if(kind==='expense'&&$('#useSavings').checked&&cat!==SAVINGS_ENTRY_CATEGORY)tx.usesSavings=true;db.tx.push(tx);if(tx.usesSavings)rebuildSavingsFunding();save();$('#title').value=$('#amount').value='';$('#date').value=nowLocal();$('#useSavings').checked=false;toast(recurring?'已記錄，之後每月會自動帶入！♡':'記好了！♡');if(kind==='expense'&&cat!==SAVINGS_ENTRY_CATEGORY)checkOver(cat);render()};


function transactionCategories(txKind){
  return txKind==='income'?incomeCategories:db.s.cats.map(c=>c.name).concat('其他',SAVINGS_ENTRY_CATEGORY);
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
    ${tx.kind==='expense'&&tx.cat!==SAVINGS_ENTRY_CATEGORY?`<label class="savings-use-option"><input id="txEditUseSavings" type="checkbox" ${tx.funding?'checked':''}> 使用存款支付（先用超額存款，再用累積存款，不足由一般帳戶補足）</label>`:''}
    <div class="row transaction-edit-actions"><button class="secondary" id="txEditCancel" type="button">取消</button><button class="primary" id="txEditSave" type="button">儲存修改</button></div>
    <p class="hint">修改只會更新這筆紀錄；已建立的每月固定項目設定不會因此改變。</p>`);
  $('#txEditSave').onclick=()=>{
    const title=$('#txEditTitle').value.trim(), amount=toNum($('#txEditAmount').value), cat=$('#txEditCat').value, date=$('#txEditDate').value;
    if(amount<=0||!date){toast('請填寫正確金額及日期');return}
    tx.title=title;tx.amount=amount;tx.cat=cat;tx.date=date;tx.editedAt=Date.now();
    if(tx.kind==='expense'){if(tx.cat===SAVINGS_ENTRY_CATEGORY){delete tx.usesSavings;delete tx.funding;}else if($('#txEditUseSavings')?.checked)tx.usesSavings=true;else{delete tx.usesSavings;delete tx.funding;}rebuildSavingsFunding();}
    save();$('#dlg').close();render();toast('紀錄已修改 ♡');
    if(tx.kind==='expense'&&cat!==SAVINGS_ENTRY_CATEGORY)checkOver(cat);
  };
  $('#txEditCancel').onclick=()=>$('#dlg').close();
}
function deleteTransaction(id){
  const index=db.tx.findIndex(x=>x.id===id);
  if(index<0)return;
  const tx=db.tx[index];
  modal(`<h3>確定刪除這筆紀錄嗎？</h3><p>「${esc(tx.title)}」${tx.kind==='income'?'收入':'支出'} ${m(tx.amount)}</p><p>刪除後無法復原。</p><div class="row delete-confirm-actions"><button class="secondary" id="txDeleteCancel" type="button">取消</button><button class="primary" id="txDeleteConfirm" type="button">確定刪除</button></div>`);
  $('#txDeleteCancel').onclick=()=>$('#dlg').close();
  $('#txDeleteConfirm').onclick=()=>{
    db.tx.splice(index,1);
    rebuildSavingsFunding();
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
function checkOver(cat){let c=db.s.cats.find(x=>x.name===cat),key=month()+cat;if(c&&db.notifications.overBudget&&catSpent(cat)>c.budget&&!db.s.notified?.includes(key)){db.s.notified=[...(db.s.notified||[]),key];save();modal(`<h3>預算小提醒 🌷</h3><p>${esc(cat)}分類已超過本月預算囉。紀錄仍然會保留，我們一起慢慢調整。</p><button class="primary" value="ok">知道了</button>`)}}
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
  const categories=[...new Set([...incomeCategories,...db.s.cats.map(c=>c.name),'其他',...db.tx.map(x=>x.cat).filter(Boolean),'累積存款存入','超額存款存入',SAVINGS_ENTRY_CATEGORY])];
  ledgerCategories=ledgerCategories.filter(name=>categories.includes(name));
  host.innerHTML=categories.map((name,index)=>`<label class="ledger-category-option"><input type="checkbox" data-ledger-category="${esc(name)}" ${ledgerCategories.includes(name)?'checked':''}><span>${esc(name)}</span></label>`).join('');
}
function renderLedger(){
  refreshLedgerCategories();
  const start=$('#ledgerStart')?.value||ledgerRange.start||'';
  const end=$('#ledgerEnd')?.value||ledgerRange.end||'';
  const rows=[...db.tx,...savingsDepositRows()].filter(x=>{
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
  const expenseRows=rows.filter(x=>x.kind==='expense'&&x.cat!==SAVINGS_ENTRY_CATEGORY);
  const depositRows=rows.filter(x=>x.kind==='savingsDeposit'||(x.kind==='expense'&&x.cat===SAVINGS_ENTRY_CATEGORY));
  const income=incomeRows.reduce((sum,x)=>sum+Number(x.amount||0),0);
  const expense=expenseRows.reduce((sum,x)=>sum+Number(x.amount||0),0);
  $('#ledgerIncome').textContent=m(income);
  $('#ledgerExpense').textContent=m(expense);
  $('#ledgerIncomeCount').textContent=String(incomeRows.length);
  $('#ledgerExpenseCount').textContent=String(expenseRows.length);
  const dateLabel=start||end?`${start||'最早紀錄'} 至 ${end||'最新紀錄'}`:'全部日期';
  const categoryLabel=ledgerCategories.length?ledgerCategories.join('、'):'所有分類';
  $('#ledgerFilterHint').textContent=`${categoryLabel}｜${dateLabel}｜收入 ${incomeRows.length} 筆・支出 ${expenseRows.length} 筆・存款存入 ${depositRows.length} 筆`;
  const visibleRows=ledgerShowAll?rows:rows.slice(0,LEDGER_INITIAL_LIMIT);
  $('#ledgerRecords').innerHTML=visibleRows.map(x=>`<details class="transaction-card ledger-record">
    <summary class="ledger-record-summary"><div class="transaction-main"><div class="transaction-heading"><b class="transaction-title">${esc(x.cat)}${x.kind==='savingsDeposit'||(x.kind==='expense'&&x.cat===SAVINGS_ENTRY_CATEGORY)?'　<span class=\"savings-entry-tag\">存款存入</span>':''}</b><span class="transaction-meta">${x.title?`${esc(x.title)} ・ `:''}${esc(x.date||'')}</span></div><strong class="transaction-amount ${x.kind==='income'||x.kind==='savingsDeposit'||(x.kind==='expense'&&x.cat===SAVINGS_ENTRY_CATEGORY)?'income':'expense'}">${x.kind==='expense'&&x.cat!==SAVINGS_ENTRY_CATEGORY?'−':'+'}${m(x.amount)}</strong></div></summary>
    ${x.kind==='savingsDeposit'?`<p class="hint savings-entry-note">資金流向：${esc(x.depositType)}${x.depositType==='超額存款'?'備用金':''}</p>`:x.kind==='expense'&&x.cat===SAVINGS_ENTRY_CATEGORY?'<p class="hint savings-entry-note">本月存款紀錄；結算時統一計入存款分配，不列入支出。</p>':''}${x.funding?fundingDetails(x.funding):''}${x.kind!=='savingsDeposit'?`<div class="row transaction-actions"><button type="button" class="mini" data-edit-tx="${esc(x.id)}">修改</button><button type="button" class="mini" data-delete-tx="${esc(x.id)}">刪除</button></div>`:''}
  </details>`).join('')||'<p class="hint">這個日期期間沒有收入、支出或存款紀錄。</p>';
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
 if(!db.notifications.salary){el.hidden=true;return}
 const next=nextFixedSalary();
 if(!next){el.hidden=true;return}
 const days=dayDiff(today(),next.date);
 if(days<0||days>10){el.hidden=true;return}
 el.hidden=false;
 el.innerHTML=`<strong>💰 加油～快發薪水了！</strong><div class="salary-days">${days===0?'今天就是發薪日！':`還有 ${days} 天`}</div><p class="hint">下一次固定薪資：${next.date}<br>撐下去！快看到薪水了 🐱</p>`;
}
function notificationSettingsMarkup(){
 const rows=[
  ['salary','發薪日提醒','下一次固定薪資日前 10 天，於首頁顯示提醒。'],
  ['overBudget','分類預算超支提醒','分類當月首次超過預算時，顯示提醒。'],
  ['fixedRecurring','固定收入／支出提醒','固定薪資或固定支出預計到期前 3 天內提醒一次。']
 ];
 return `<div class="notification-settings"><h3>通知與提醒</h3><p class="hint">以下都是 App 內提醒，不是手機系統推播；需要開啟 App 才會檢查。</p>${rows.map(([key,title,desc])=>`<label class="notification-row"><span class="notification-copy"><b>${title}</b><small>${desc}</small></span><input type="checkbox" data-notification="${key}" ${db.notifications[key]?'checked':''} aria-label="${title}"></label>`).join('')}<p class="hint">設定會分別保存在目前選取的帳簿中。</p></div>`;
}
function openNotificationSettings(){modal(notificationSettingsMarkup())}
function checkScheduledReminders(){
 const history=db.notificationHistory;
 // Fixed recurring income/expense: remind once per rule/month up to three days before due.
 if(db.notifications.fixedRecurring){
  const upcoming=[];
  for(const r of (db.recurring||[])){
   if(!['固定薪資','固定支出'].includes(r.cat)||!r.startDate)continue;
   const day=Number(r.day)||Number(String(r.startDate).slice(8,10))||1;let [y,mo]=today().slice(0,7).split('-').map(Number);
   for(let i=0;i<2;i++){const yy=y+Math.floor((mo-1+i)/12),mm=(mo-1+i)%12+1,dd=Math.min(day,new Date(yy,mm,0).getDate()),date=`${yy}-${String(mm).padStart(2,'0')}-${String(dd).padStart(2,'0')}`;if(date>=today()){const days=dayDiff(today(),date),key=`fixed:${r.id}:${date.slice(0,7)}`;if(days<=3&&!history.includes(key))upcoming.push({r,date,days,key});break}}
  }
  if(upcoming.length){const x=upcoming[0];history.push(x.key);save();modal(`<h3>固定收支提醒 📅</h3><p>「${esc(x.r.title||x.r.cat)}」${x.days===0?'今天':`還有 ${x.days} 天`}到期，金額 ${m(x.r.amount)}。</p><button class="primary" value="ok">知道了</button>`);return}
 }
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
function render(){if(ensureRewardCategory())save();renderSalaryReminder();renderSavings();renderLedger();let t=monthTx();$('#spent').textContent=m(spent());$('#saved').textContent=m(monthlyIncome());$('#recent').innerHTML=[...t].reverse().slice(0,5).map(x=>`<details class="transaction-card ledger-record"><summary class="ledger-record-summary"><div class="transaction-main"><div class="transaction-heading"><b class="transaction-title">${esc(x.cat)}</b><span class="transaction-meta">${x.title?`${esc(x.title)} ・ `:''}${esc(x.date||'')}</span></div><strong class="transaction-amount ${x.kind==='income'||(x.kind==='expense'&&x.cat===SAVINGS_ENTRY_CATEGORY)?'income':'expense'}">${x.kind==='expense'&&x.cat!==SAVINGS_ENTRY_CATEGORY?'−':'+'}${m(x.amount)}</strong></div></summary>${x.funding?fundingDetails(x.funding):''}<div class="row transaction-actions"><button type="button" class="mini" data-edit-tx="${esc(x.id)}">修改</button><button type="button" class="mini" data-delete-tx="${esc(x.id)}">刪除</button></div></details>`).join('')||'<p class="hint">還沒有紀錄，從上面開始吧！</p>';
const totalOver=spent()>budget();const budgetCard=$('#budgetTotal').closest('.card');budgetCard.classList.toggle('over-budget',totalOver);$('#budgetTotal').textContent=`${m(spent())} / ${m(budget())}`;$('#budgetTotal').classList.toggle('red',totalOver);const totalPct=budget()>0?Math.round(spent()/budget()*100):(spent()>0?100:0);$('#totalBar').style.width=Math.min(100,totalPct)+'%';$('#totalBarPercent').textContent=totalPct+'%';$('#totalBar').classList.toggle('over-budget-fill',totalOver);$('#budgetStatus').classList.toggle('red',totalOver);$('#budgetStatus').innerHTML=totalOver?`⚠️ <b>總預算已超支 ${m(spent()-budget())}</b><br>本月實際支出已超過分類預算總額，請留意後續支出。`:'本月實際支出 / 分類預算總額；預算是上限，省下來就是成果。';
const allocation=calculateBudgetTransfers();
$('#categories').innerHTML=db.s.cats.map(c=>{let v=catSpent(c.name),incoming=allocation.transfers.filter(t=>t.to===c.name).reduce((a,t)=>a+t.amount,0),outgoing=allocation.transfers.filter(t=>t.from===c.name).reduce((a,t)=>a+t.amount,0),effective=Math.max(0,Number(c.budget||0)-outgoing),pct=v/Math.max(1,effective)*100,detail=c.system?`系統自動帶入上月獎勵 ${m(c.budget)}；不可自行修改。`:((incoming||outgoing)?`原始 ${m(c.budget)}｜挪入 ${m(incoming)}｜挪出 ${m(outgoing)}`:`原始預算 ${m(c.budget)}`),shownPct=Math.round(pct),attrs=c.system?'data-system="true"':`role="button" tabindex="0" data-edit="${esc(c.name)}" aria-label="編輯${esc(c.name)}分類預算"`;return `<div class="category ${c.system?'system-category':''}" ${attrs}><div class="line"><span>${c.icon} ${esc(c.name)} <small>第${c.level}級${c.system?'・系統固定':''}</small></span><b class="${v>effective?'red':''}">${m(v)} / ${m(effective)}</b></div><div class="bar category-bar"><i style="width:${Math.min(100,pct)}%;background:${v>effective?'#d96e7b':pct>=80?'#e4b85e':'#df91a6'}"></i><span class="bar-percent">${shownPct}%</span></div><p class="hint">${detail}${v>effective?'<br>尚有超支 '+m(v-effective):''}</p></div>`}).join('');
$('#priority').innerHTML=db.s.cats.filter(c=>c.level>=3).map(c=>c.system?`<div class="priority-row"><span>${esc(c.name)}（系統固定）</span><b>第五級</b></div>`:`<div class="priority-row"><span>${esc(c.name)}</span><select data-level="${esc(c.name)}"><option value="3" ${c.level===3?'selected':''}>第三級</option><option value="4" ${c.level===4?'selected':''}>第四級</option><option value="5" ${c.level===5?'selected':''}>第五級</option></select></div>`).join('');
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
$('#notificationSettings').onclick=openNotificationSettings;
$('#dlg').addEventListener('change',e=>{const key=e.target.dataset.notification;if(!key)return;db.notifications[key]=e.target.checked;if(key==='overBudget')db.s.notify=e.target.checked;save();});
$('#saveSavingsSettings').onclick=()=>{
 const goal=Math.max(0,toNum($('#goalSet').value)),rate=Math.max(0,Math.min(50,toNum($('#rewardRateSet').value)));
 db.s.goal=goal;db.savings.rewardRate=rate;db.savings.monthSettings=db.savings.monthSettings||{};db.savings.monthSettings[month()]={goal,rate};save();render();toast('存款目標與獎勵比例已儲存；獎勵比例上限為 50%');
};
function openMonthlySettlementPreview(ym=pendingSavingsMonth()){
 const nextPending=pendingSavingsMonth();
 if(!ym)return toast('目前沒有待結算月份');
 if(ym!==nextPending)return toast(`請先完成最早未結算月份 ${nextPending}，再結算 ${ym}`);
 if(db.savings.settlements.some(x=>x.month===ym))return toast('該月份已完成結算');
 const settings=monthSavingsSettings(ym),goal=Math.max(0,Number(settings.goal)||0),actual=monthlySavingsEntries(ym);
 let rate=Math.max(0,Math.min(50,Number(settings.rate)||0));
 const rewardBudget=rewardForMonth(ym),rewardUsed=(db.tx||[]).filter(x=>x.kind==='expense'&&x.cat===REWARD_CATEGORY&&String(x.date||'').slice(0,7)===ym).reduce((sum,x)=>sum+Number(x.amount||0),0),rewardReturned=Math.max(0,rewardBudget-rewardUsed);
 const calc=()=>{const baseDeposit=Math.min(goal,actual),excess=Math.max(0,actual-goal),reward=Math.round(excess*rate/100),reserveFromExcess=excess-reward,reserveDeposit=reserveFromExcess+rewardReturned;return {baseDeposit,excess,reward,reserveFromExcess,reserveDeposit}};
 const previewHtml=()=>{const v=calc();return `<div class="settlement-preview-grid"><div><span>本月實際存款</span><b>${m(actual)}</b></div><div><span>存款目標</span><b>${m(goal)}</b></div><div><span>累計存款增加</span><b>${m(v.baseDeposit)}</b></div><div><span>超額存款新增</span><b>${m(v.reserveFromExcess)}</b></div><div><span>未使用獎勵金轉回</span><b>${m(rewardReturned)}</b></div><div><span>超額存款合計增加</span><b>${m(v.reserveDeposit)}</b></div><div><span>獎勵比例（0～50%）</span><input id="settlementRewardRate" class="settlement-rate-input" type="number" inputmode="numeric" min="0" max="50" step="1" value="${rate}" aria-label="獎勵比例（0～50%）"></div><div><span>下月支出獎勵</span><b id="settlementPreviewReward">${m(v.reward)}</b></div></div>`};
 modal(`<h3>${esc(ym)} 存款結算預覽 ♡</h3><p class="hint">以下金額由 ${ym} 的「存款」明細自動加總。直接在下方「獎勵比例」欄位調整；確認後會記住這次選擇，並更新未來月份的預設比例。確認前不會變更存款餘額或下月獎勵預算。</p><div id="settlementPreviewValues">${previewHtml()}</div><p class="hint">本月獎勵金預算 ${m(rewardBudget)}，已使用 ${m(rewardUsed)}，未使用部分轉回超額存款。轉回金額不列入本月新增存款。</p><div class="row transaction-edit-actions"><button class="secondary" type="button" id="settlementPreviewLater">稍後再說</button><button class="primary" type="button" id="settlementPreviewConfirm">確認結算</button></div>`);
 const previewValues=$('#settlementPreviewValues'),rateInput=$('#settlementRewardRate');
 previewValues.addEventListener('input',e=>{if(e.target.id!=='settlementRewardRate')return;rate=Math.max(0,Math.min(50,toNum(e.target.value)));$('#settlementPreviewReward').textContent=m(calc().reward)});
 rateInput.addEventListener('change',()=>{rateInput.value=String(rate);$('#settlementPreviewReward').textContent=m(calc().reward)});
 $('#settlementPreviewLater').onclick=()=>$('#dlg').close();
 $('#settlementPreviewConfirm').onclick=()=>{
  if(db.savings.settlements.some(x=>x.month===ym)){ $('#dlg').close();render();return toast('該月份已完成結算，未重複入帳'); }
  rate=Math.max(0,Math.min(50,toNum(rateInput.value)));
  // Remember this decision as the new default and propagate it to future unsettled month snapshots.
  db.savings.rewardRate=rate;
  db.savings.monthSettings=db.savings.monthSettings||{};
  db.savings.monthSettings[ym]={goal,rate};
  const settledMonths=new Set((db.savings.settlements||[]).map(x=>x.month));
  Object.keys(db.savings.monthSettings).forEach(key=>{if(key>ym&&!settledMonths.has(key)){const prior=db.savings.monthSettings[key]||{};db.savings.monthSettings[key]={...prior,goal:Math.max(0,Number(prior.goal??goal)||0),rate};}});
  const row=saveSettlement({ym,goal,actual,rate});save();$('#dlg').close();render();
  const following=pendingSavingsMonth();
  modal(`<h3>${esc(ym)} 存款結算完成 ♡</h3><p>累計存款增加：<b>${m(row.baseDeposit)}</b></p><p>超額存款增加：<b>${m(row.reserveDeposit)}</b>（含未使用獎勵金 ${m(row.rewardReturned||0)}）</p><p>下月支出獎勵：<b>${m(row.reward)}</b>（${row.rate}%）</p><p class="hint">已將 ${row.rate}% 設為新的預設獎勵比例，未來尚未結算月份會沿用此比例。</p>${following?`<p class="hint">下一個待結算月份為 ${esc(following)}。請依序完成，才能正確計算後續月份的獎勵金。</p><div class="row transaction-edit-actions"><button class="secondary" type="button" id="settlementNextLater">稍後處理</button><button class="primary" type="button" id="settlementNextOpen">預覽 ${esc(following)} 結算</button></div>`:'<button class="primary" value="ok">知道了</button>'}`);
  if(following){$('#settlementNextLater').onclick=()=>$('#dlg').close();$('#settlementNextOpen').onclick=()=>{$('#dlg').close();openMonthlySettlementPreview(following)}}
 };
}
$('#saveSettings').onclick=()=>openMonthlySettlementPreview();
$('#savingsHistory').addEventListener('click',e=>{const btn=e.target.closest('[data-edit-settlement]');if(btn)openSettlementEditor(btn.dataset.editSettlement)});
$('#newCategory').onclick=()=>modal(`<h3>新增分類</h3><label>名稱<input id="cn"></label><label>每月預算<input id="cb" type="number" value="1000"></label><label>優先級<select id="cl"><option value="3">第三級</option><option value="4">第四級</option><option value="5">第五級</option></select></label><button class="primary" id="createCat">建立</button>`);
$('#dlg').addEventListener('click',e=>{if(e.target.id==='createCat'){let n=$('#cn').value.trim();if(!n||n===REWARD_CATEGORY||db.s.cats.some(c=>c.name===n))return;db.s.cats.push({name:n,budget:+toNum($('#cb').value)||0,level:+$('#cl').value,icon:'♡'});save();$('#dlg').close();fillCats();render()}});
function editCategoryCard(target){const card=target.closest('.category[data-edit]');if(!card)return;let n=card.dataset.edit,c=db.s.cats.find(x=>x.name===n);if(!c||c.system)return;modal(`<h3>編輯 ${esc(n)}</h3><label>每月預算<input id="eb" type="number" min="0" value="${c.budget}"></label><button class="primary" id="updateCat">儲存</button>`);$('#updateCat').onclick=()=>{c.budget=Math.max(0,+toNum($('#eb').value)||0);save();$('#dlg').close();render()}}
$('#categories').addEventListener('click',e=>editCategoryCard(e.target));
$('#categories').addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('.category[data-edit]')){e.preventDefault();editCategoryCard(e.target)}});
$('#priority').addEventListener('change',e=>{let n=e.target.dataset.level;if(!n)return;const category=db.s.cats.find(c=>c.name===n);if(!category||category.system)return;category.level=+e.target.value;save();render()});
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
runMonthlyRecurring();fillCats();$('#date').value=nowLocal();$('#ledgerStart').value=ledgerRange.start;$('#ledgerEnd').value=ledgerRange.end;$$('#ledgerMonths button').forEach(b=>b.classList.toggle('active',Number(b.dataset.ledgerMonth)===Number(month().slice(5,7))));setupNumericInputs(document);numericObserver.observe(document.body,{childList:true,subtree:true});render();checkScheduledReminders();if(pendingSavingsMonth()){if(!$('#dlg').open)openMonthlySettlementPreview();else $('#dlg').addEventListener('close',()=>{if(pendingSavingsMonth())openMonthlySettlementPreview()},{once:true})}if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});

// Each ledger stores its own visual theme. Switching ledgers never changes another ledger's theme.
const themeSelect=$('#themeSelect'),bookSelect=$('#bookSelect');
function persistBooks(){localStorage.setItem(BOOKS_KEY,JSON.stringify(books))}
function applyBookTheme(){const theme=activeBook.theme||'cute';document.documentElement.dataset.theme=theme;if(themeSelect)themeSelect.value=theme}
if(themeSelect){applyBookTheme();themeSelect.addEventListener('change',()=>{activeBook.theme=themeSelect.value;persistBooks();applyBookTheme()})}
if(bookSelect){
 const renderBookOptions=()=>{
  bookSelect.innerHTML=books.map(b=>`<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('')
   +'<option value="__add__">＋ 新增帳簿</option><option value="__rename__">✎ 重新命名目前帳簿</option>';
  bookSelect.value=activeBookId;
 };
 renderBookOptions();
 bookSelect.addEventListener('change',()=>{
  const selected=bookSelect.value;
  if(selected==='__rename__'){
   const name=prompt('請輸入新的帳簿名稱',activeBook.name);
   if(name===null){bookSelect.value=activeBookId;return}
   const clean=name.trim();
   if(!clean){alert('帳簿名稱不能空白。');bookSelect.value=activeBookId;return}
   if(books.some(b=>b.id!==activeBookId&&b.name.toLocaleLowerCase()===clean.toLocaleLowerCase())){alert('已有相同名稱的帳簿，請使用其他名稱。');bookSelect.value=activeBookId;return}
   activeBook.name=clean;persistBooks();renderBookOptions();toast('帳簿名稱已更新');return;
  }
  if(selected==='__add__'){
   const name=prompt('請輸入新帳簿名稱');
   if(name===null||!name.trim()){bookSelect.value=activeBookId;return}
   const clean=name.trim();if(books.some(b=>b.name.toLocaleLowerCase()===clean.toLocaleLowerCase())){alert('已有相同名稱的帳簿，請使用其他名稱。');bookSelect.value=activeBookId;return}
   save();const id=uid();books.push({id,name:clean,theme:activeBook.theme||'cute'});localStorage.setItem(BOOK_DATA_PREFIX+id,JSON.stringify(structuredClone(base)));persistBooks();localStorage.setItem(ACTIVE_BOOK_KEY,id);location.reload();return;
  }
  if(selected===activeBookId)return;
  save();localStorage.setItem(ACTIVE_BOOK_KEY,selected);location.reload();
 });
}
// Legacy purpose-goal data is retained untouched for backward compatibility.

