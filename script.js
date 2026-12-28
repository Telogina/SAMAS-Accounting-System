/* SAMAS GAAP Accounting Cycle - browser app
   Supabase tables expected: org_members, organizations, accounts,
   fiscal_periods, journal_entries, journal_lines.
   Demo mode stores data locally in this browser only. */
"use strict";

const SAMAS_CONFIG = {
  url: "https://xeyicelitpelzlcvxrhc.supabase.co",
  anonKey: "sb_publishable_XozwcwwT6hY4ooFVUdAkNw_8UP8nXXK"
};
const $ = id => document.getElementById(id);
const KEY = "SAMAS_GAAP_DEMO_V1";
let db = null, demo = false, user = null, org = null, role = "Administrator";
let accounts = [], entries = [], currentPage = "dashboard", language = "am";
let fiscal = {start:"",end:"",name:""};

const navGroups = [
 ["ዋና ክፍል / OVERVIEW",[
  ["dashboard","🏠","ዳሽቦርድ / Dashboard"]]],
 ["የሒሳብ መዋቅር / SETUP",[
  ["accounts","📚","የሒሳብ ዝርዝር / Chart of Accounts"],
  ["period","📅","የሒሳብ ዘመን / Fiscal Period"],
  ["opening","⚖️","የመነሻ ሒሳቦች / Opening Balances"]]],
 ["የግብይት ዑደት / TRANSACTION CYCLE",[
  ["transactions","🧾","ግብይት መመዝገብ / Transactions"],
  ["journal","✍️","Journal ምዝገባ / General Journal"],
  ["journals","📒","Journal ማጽደቅ / Posting"],
  ["adjustments","🛠️","የማስተካከያ ምዝገባ / Adjustments"],
  ["ledger","📖","General Ledger / ሌጀር"]]],
 ["የሒሳብ ማጠናቀቂያ / PERIOD END",[
  ["unadjusted","🧮","Unadjusted Trial Balance"],
  ["adjusted","☑️","Adjusted Trial Balance"],
  ["closing","🔒","የመዝጊያ ምዝገባ / Closing Entries"],
  ["postclosing","📌","Post-Closing Trial Balance"]]],
 ["የፋይናንስ ሪፖርቶች / FINANCIAL REPORTS",[
  ["income","📈","ገቢና ወጪ / Income Statement"],
  ["balance","🏦","ሀብትና ዕዳ / Balance Sheet"],
  ["equity","🧾","የካፒታል ለውጥ / Changes in Net Assets"],
  ["cashflow","💧","የገንዘብ ፍሰት / Cash Flow"],
  ["cashbook","💵","Cash & Bank Book"],
  ["reports","📊","ሁሉም ሪፖርቶች / Report Center"]]],
 ["ቁጥጥር / CONTROL",[
  ["documents","📎","ማስረጃ ሰነዶች / Documents"],
  ["audit","🔍","የኦዲት ዱካ / Audit Trail"]]]
];

const defaultAccounts = [
 ["1000","ጥሬ ገንዘብ","Cash on Hand","asset","debit"],
 ["1010","ባንክ","Bank","asset","debit"],
 ["1100","ተቀባይ ሂሳብ","Accounts Receivable","asset","debit"],
 ["1200","ቅድሚያ የተከፈለ","Prepaid Expenses","asset","debit"],
 ["1500","ቋሚ ንብረት","Property and Equipment","asset","debit"],
 ["1590","የተጠራቀመ የዋጋ ቅናሽ","Accumulated Depreciation","contra_asset","credit"],
 ["2000","አቅራቢ ዕዳ","Accounts Payable","liability","credit"],
 ["2100","የተከማቸ ወጪ","Accrued Expenses","liability","credit"],
 ["2200","የተቀበለ ቅድመ ገቢ","Unearned Revenue","liability","credit"],
 ["3000","የአባላት ካፒታል","Members' Capital","equity","credit"],
 ["3100","የተጠራቀመ ትርፍ/ትርፍ ቀሪ","Accumulated Surplus","equity","credit"],
 ["3900","የዓመቱ ትርፍ ቀሪ","Current Year Surplus","equity","credit"],
 ["3990","የገቢ ማጠቃለያ","Income Summary","equity","credit"],
 ["4000","የአባልነት ገቢ","Membership Income","revenue","credit"],
 ["4100","ልገሳና ድጋፍ ገቢ","Donation and Grant Income","revenue","credit"],
 ["4200","ሌሎች ገቢዎች","Other Income","revenue","credit"],
 ["5000","የደመወዝ ወጪ","Salary Expense","expense","debit"],
 ["5100","የቢሮ ወጪ","Office Expense","expense","debit"],
 ["5200","የቤት ኪራይ ወጪ","Rent Expense","expense","debit"],
 ["5300","የትራንስፖርት ወጪ","Transport Expense","expense","debit"],
 ["5400","የዋጋ ቅናሽ ወጪ","Depreciation Expense","expense","debit"],
 ["5500","ሌሎች ወጪዎች","Other Expenses","expense","debit"]
].map((a,i)=>({id:"coa-"+a[0],code:a[0],name:a[1],name_en:a[2],type:a[3],normal:a[4],active:true,system:true}));

function uid(){return (crypto&&crypto.randomUUID)?crypto.randomUUID():"id-"+Date.now()+"-"+Math.random().toString(16).slice(2)}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function num(v){const n=Number(v||0);return Number.isFinite(n)?n:0}
function money(v){return num(v).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})}
function today(){const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
function msg(text,error=false){const t=$("toast");t.textContent=text;t.className="toast show"+(error?" error":"");setTimeout(()=>t.classList.remove("show"),5500)}
function saveLocal(){localStorage.setItem(KEY,JSON.stringify({accounts,entries,fiscal,org}))}
function loadLocal(){try{const x=JSON.parse(localStorage.getItem(KEY)||"{}");accounts=x.accounts||defaultAccounts.map(a=>({...a}));entries=x.entries||[];fiscal=x.fiscal||{start:"",end:"",name:""};org=x.org||{name:"SAMAS Demo Organization"};}catch(e){accounts=defaultAccounts.map(a=>({...a}));entries=[];org={name:"SAMAS Demo Organization"};}}
function typeName(t){return ({asset:"ሀብት / Asset",contra_asset:"የሀብት ቅናሽ / Contra Asset",liability:"ዕዳ / Liability",equity:"ካፒታል / Net Assets",revenue:"ገቢ / Revenue",expense:"ወጪ / Expense"})[t]||t}
function account(id){return accounts.find(a=>a.id===id)}
function accountByCode(code){return accounts.find(a=>a.code===String(code))}
function navLabel(label){return label}
function buildNav(){
 const n=$("mainNav");n.innerHTML="";
 navGroups.forEach(([group,items])=>{
  const h=document.createElement("div");h.className="nav-group";h.textContent=group;n.appendChild(h);
  items.forEach(([id,icon,label])=>{const b=document.createElement("button");b.type="button";b.className="nav-btn";b.dataset.page=id;b.innerHTML=`<span>${icon}</span><span>${esc(label)}</span>`;b.addEventListener("click",()=>openPage(id));n.appendChild(b)});
 });
}
function openPage(id){
 currentPage=id;
 document.querySelectorAll(".nav-btn").forEach(b=>b.classList.toggle("active",b.dataset.page===id));
 renderPage();
 window.scrollTo({top:0,behavior:"smooth"});
}
function pageHead(title,sub=""){
 return `<div class="page-head"><div><h1>${title}</h1><p>${sub}</p></div><div class="page-actions no-print"><button class="secondary" onclick="exportCurrentCSV()">CSV ውሰድ</button><button class="secondary" onclick="window.print()">Print / PDF</button></div></div>`;
}
function panel(title,body){return `<section class="panel"><h2>${title}</h2>${body}</section>`}
function table(headers,rows,empty="ምንም መረጃ የለም / No records"){
 return `<div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${rows||`<tr><td colspan="${headers.length}" class="empty">${empty}</td></tr>`}</tbody></table></div>`;
}
function postedEntries(){return entries.filter(e=>e.status==="posted")}
function allLines(entryList=postedEntries()){return entryList.flatMap(e=>(e.lines||[]).map(l=>({...l,entry:e,account:account(l.account_id)}))).filter(l=>l.account)}
function sumByAccount(lines){
 const m={};lines.forEach(l=>{const a=l.account;if(!m[a.id])m[a.id]={account:a,debit:0,credit:0};m[a.id].debit+=num(l.debit);m[a.id].credit+=num(l.credit)});
 return Object.values(m).map(x=>({...x,balance:x.account.normal==="debit"?x.debit-x.credit:x.credit-x.debit}));
}
function totalsByType(sums,type){return sums.filter(x=>x.account.type===type).reduce((s,x)=>s+x.balance,0)}
function currentProfit(sums){return totalsByType(sums,"revenue")-totalsByType(sums,"expense")}
function currency(){return org?.currency||"ETB"}
function filteredLines(){return allLines().filter(l=>(!fiscal.start||l.entry.date>=fiscal.start)&&(!fiscal.end||l.entry.date<=fiscal.end))}
function renderDashboard(){
 const sums=sumByAccount(filteredLines()),cash=sums.filter(x=>["1000","1010"].includes(x.account.code)).reduce((s,x)=>s+x.balance,0);
 const income=totalsByType(sums,"revenue"),expense=totalsByType(sums,"expense");
 const draft=entries.filter(e=>e.status==="draft").length;
 return pageHead("ዋና ዳሽቦርድ / Dashboard","የሒሳብ ዑደት አጠቃላይ ሁኔታ • Accrual basis & double-entry accounting")+
 `<div class="stats">
 <div class="stat"><span>ጠቅላላ ገቢ / Revenue</span><strong>${money(income)} ${currency()}</strong></div>
 <div class="stat"><span>ጠቅላላ ወጪ / Expenses</span><strong>${money(expense)} ${currency()}</strong></div>
 <div class="stat"><span>ጥሬ ገንዘብና ባንክ / Cash</span><strong>${money(cash)} ${currency()}</strong></div>
 <div class="stat"><span>የዓመቱ ውጤት / Surplus</span><strong>${money(income-expense)} ${currency()}</strong></div></div>`+
 panel("የሒሳብ ዑደት / Accounting Cycle",`<div class="grid3">
 ${["1. ግብይትና ማስረጃ","2. Journal ምዝገባ","3. Posting to Ledger","4. Unadjusted Trial Balance","5. Adjusting Entries","6. Adjusted Trial Balance","7. Financial Statements","8. Closing Entries","9. Post-Closing Trial Balance"].map(x=>`<div class="pill">${x}</div>`).join("")}</div>
 <p class="hint">Draft ምዝገባዎች በሪፖርት አይካተቱም። ሪፖርቶች Posted ግብይቶችን ብቻ ይጠቀማሉ።</p>`) +
 panel("የሚጠበቁ ሥራዎች / Work Queue",`<div class="grid2"><div><strong>${draft}</strong> Draft Journals <button class="linklike" onclick="openPage('journals')">ለማጽደቅ ክፈት →</button></div><div><strong>${accounts.length}</strong> Chart of Accounts <button class="linklike" onclick="openPage('accounts')">ዝርዝር ክፈት →</button></div></div>`);
}
function accountOptions(selected=""){return `<option value="">-- ሂሳብ ይምረጡ / Select --</option>`+accounts.filter(a=>a.active).sort((a,b)=>a.code.localeCompare(b.code)).map(a=>`<option value="${esc(a.id)}" ${a.id===selected?"selected":""}>${esc(a.code)} - ${esc(a.name)} (${esc(a.type)})</option>`).join("")}
function renderAccounts(){
 const rows=accounts.slice().sort((a,b)=>a.code.localeCompare(b.code)).map(a=>`<tr><td>${esc(a.code)}</td><td>${esc(a.name)}</td><td>${esc(a.name_en||"")}</td><td>${esc(typeName(a.type))}</td><td>${esc(a.normal)}</td><td>${a.active?"Active":"Inactive"}</td><td><button class="linklike" onclick="editAccount('${a.id}')">Edit</button></td></tr>`).join("");
 return pageHead("የሒሳብ ዝርዝር / Chart of Accounts","GAAP መሠረት ያለው የሒሳብ ምደባ።")+
 panel("አዲስ ሂሳብ / Add Account",`<form id="accountForm"><input type="hidden" id="editAccountId"><div class="grid3">
 <label>የሂሳብ ኮድ / Code<input id="aCode" required></label>
 <label>የሂሳብ ስም / Name<input id="aName" required></label>
 <label>English Name<input id="aNameEn"></label>
 <label>ምድብ / Type<select id="aType"><option value="asset">Asset</option><option value="contra_asset">Contra Asset</option><option value="liability">Liability</option><option value="equity">Equity / Net Assets</option><option value="revenue">Revenue</option><option value="expense">Expense</option></select></label>
 <label>Normal Balance<select id="aNormal"><option value="debit">Debit</option><option value="credit">Credit</option></select></label>
 <label class="checkline"><input id="aActive" type="checkbox" checked> Active</label></div>
 <div class="form-actions"><button class="primary">ሂሳብ አስቀምጥ / Save</button><button class="secondary" type="reset" onclick="setTimeout(()=>{$('editAccountId').value=''},0)">Clear</button></div></form>`) +
 panel("የሂሳብ ዝርዝር",table(["Code","Account Name","English","Type","Normal","Status","Action"],rows));
}
function editAccount(id){const a=account(id);if(!a)return;$("editAccountId").value=a.id;$("aCode").value=a.code;$("aName").value=a.name;$("aNameEn").value=a.name_en||"";$("aType").value=a.type;$("aNormal").value=a.normal;$("aActive").checked=a.active;window.scrollTo({top:0,behavior:"smooth"})}
function saveAccount(e){e.preventDefault();const id=$("editAccountId").value,code=$("aCode").value.trim();if(accounts.some(a=>a.code===code&&a.id!==id)){msg("ይህ የሂሳብ ኮድ ቀድሞ አለ።",true);return}const a={id:id||uid(),code,name:$("aName").value.trim(),name_en:$("aNameEn").value.trim(),type:$("aType").value,normal:$("aNormal").value,active:$("aActive").checked};if(id)accounts=accounts.map(x=>x.id===id?a:x);else accounts.push(a);saveLocal();renderPage();msg("የሂሳብ ዝርዝሩ ተቀምጧል።")}
function renderPeriod(){return pageHead("የሒሳብ ዘመን / Fiscal Period","የሪፖርት ጊዜን ይወስኑ።")+
 panel("የሒሳብ ዘመን ማዋቀር",`<form id="periodForm"><div class="grid3"><label>የዘመን ስም<input id="periodName" value="${esc(fiscal.name||"")}" placeholder="2019 E.C. / FY 2026"></label><label>መጀመሪያ ቀን<input id="periodStart" type="date" value="${esc(fiscal.start||"")}"></label><label>መጨረሻ ቀን<input id="periodEnd" type="date" value="${esc(fiscal.end||"")}"></label></div><button class="primary">ዘመኑን አስቀምጥ</button> <button type="button" class="secondary" onclick="clearPeriod()">ሁሉንም ጊዜ አሳይ</button></form><p class="hint">የሪፖርት ማጣሪያ ብቻ ነው። የተዘጋ ዘመንን ከመቀየር በፊት የድርጅቱን የውስጥ ፖሊሲ ያረጋግጡ።</p>`) }
function clearPeriod(){fiscal={start:"",end:"",name:""};saveLocal();renderPage()}
function savePeriod(e){e.preventDefault();const start=$("periodStart").value,end=$("periodEnd").value;if(start&&end&&start>end){msg("መጀመሪያ ቀን ከመጨረሻ ቀን መብለጥ የለበትም።",true);return}fiscal={name:$("periodName").value,start,end};saveLocal();msg("የሪፖርት ጊዜ ተቀምጧል።")}
function journalLinesUI(lines=[{},{}]){
 return lines.map((l,i)=>`<tr><td><select class="line-account" required>${accountOptions(l.account_id||"")}</select></td><td><input class="line-debit" type="number" min="0" step="0.01" value="${l.debit||""}" placeholder="0.00"></td><td><input class="line-credit" type="number" min="0" step="0.01" value="${l.credit||""}" placeholder="0.00"></td><td><button class="danger remove-line" type="button">×</button></td></tr>`).join("");
}
function renderJournal(kind="normal"){
 return pageHead(kind==="adjustment"?"የማስተካከያ ምዝገባ / Adjusting Journal":"Journal ምዝገባ / General Journal","በድርብ ምዝገባ መርህ ዴቢት = ክሬዲት መሆን አለበት።")+
 panel("የJournal ሰነድ / Entry Details",`<form id="journalForm" data-kind="${kind}"><div class="grid3">
 <label>ቀን / Date<input id="jDate" type="date" value="${today()}" required></label>
 <label>ማጣቀሻ / Reference<input id="jRef" placeholder="SAMAS-${new Date().getFullYear()}-001"></label>
 <label>ዓይነት / Type<select id="jKind"><option value="normal">General</option><option value="adjustment" ${kind==="adjustment"?"selected":""}>Adjusting</option><option value="opening">Opening</option><option value="closing">Closing</option></select></label></div>
 <label>ማብራሪያ / Description<input id="jDesc" required placeholder="የግብይቱ ማብራሪያ / Narration"></label>
 <div class="table-wrap"><table><thead><tr><th>Account / ሂሳብ</th><th class="num">Debit</th><th class="num">Credit</th><th></th></tr></thead><tbody id="journalRows">${journalLinesUI()}</tbody></table></div>
 <div class="form-actions"><button type="button" class="secondary" id="addLine">+ መስመር ጨምር</button></div>
 <div class="totals"><span>Debit: <b id="debitTotal">0.00</b></span><span>Credit: <b id="creditTotal">0.00</b></span><span>Difference: <b id="difference">0.00</b></span></div>
 <div class="form-actions"><button class="primary">Draft አስቀምጥ / Save Draft</button></div></form>`);
}
function addLine(){const body=$("journalRows"),tr=document.createElement("tr");tr.innerHTML=`<td><select class="line-account" required>${accountOptions()}</select></td><td><input class="line-debit" type="number" min="0" step="0.01"></td><td><input class="line-credit" type="number" min="0" step="0.01"></td><td><button class="danger remove-line" type="button">×</button></td>`;body.appendChild(tr);bindLineEvents()}
function bindLineEvents(){document.querySelectorAll(".line-debit,.line-credit,.line-account").forEach(el=>{el.oninput=calcTotals;el.onchange=calcTotals});document.querySelectorAll(".remove-line").forEach(b=>b.onclick=()=>{if($("journalRows").children.length>2)b.closest("tr").remove();calcTotals()})}
function collectLines(){return [...document.querySelectorAll("#journalRows tr")].map(tr=>({account_id:tr.querySelector(".line-account").value,debit:num(tr.querySelector(".line-debit").value),credit:num(tr.querySelector(".line-credit").value)}))}
function calcTotals(){const lines=collectLines(),d=lines.reduce((s,l)=>s+l.debit,0),c=lines.reduce((s,l)=>s+l.credit,0);if($("debitTotal"))$("debitTotal").textContent=money(d);if($("creditTotal"))$("creditTotal").textContent=money(c);if($("difference"))$("difference").textContent=money(d-c)}
function validateLines(lines){if(lines.length<2)throw Error("ቢያንስ ሁለት የJournal መስመሮች ያስፈልጋሉ።");let d=0,c=0;for(const l of lines){if(!account(l.account_id))throw Error("በሁሉም መስመሮች ሂሳብ ይምረጡ።");if(l.debit<0||l.credit<0||((l.debit>0)&&(l.credit>0))||(!l.debit&&!l.credit))throw Error("የJournal መስመር ዴቢት ወይም ክሬዲት ብቻ መያዝ አለበት።");d+=l.debit;c+=l.credit}if(Math.abs(d-c)>.005)throw Error("Journal አልተመጣጠነም። Debit="+money(d)+" Credit="+money(c));return {d,c}}
async function submitJournal(e){e.preventDefault();try{const lines=collectLines();validateLines(lines);const entry={id:uid(),date:$("jDate").value,ref:$("jRef").value.trim()||"SAMAS-"+Date.now(),description:$("jDesc").value.trim(),kind:$("jKind").value,status:"draft",created_at:new Date().toISOString(),lines};if(!entry.date)throw Error("የግብይት ቀን ያስገቡ።");await persistEntry(entry);entries.unshift(entry);saveLocal();msg("Journal Draft ተቀምጧል። ከPosting በፊት ያረጋግጡ።");openPage("journals")}catch(err){msg(err.message,true)}}
async function persistEntry(e){
 if(demo||!db||!org?.id)return;
 const {data:head,error}=await db.from("journal_entries").insert({organization_id:org.id,fiscal_period_id:org.fiscal_period_id||null,reference_number:e.ref,entry_date:e.date,description:e.description,status:"draft",created_by:user?.id||null}).select().single();
 if(error)throw error;
 const rows=e.lines.map(l=>({organization_id:org.id,journal_entry_id:head.id,account_id:l.account_id,debit:l.debit,credit:l.credit}));
 const {error:le}=await db.from("journal_lines").insert(rows);
 if(le){await db.from("journal_entries").delete().eq("id",head.id);throw le}
 e.id=head.id;
}
async function postEntry(id){const e=entries.find(x=>x.id===id);if(!e)return;try{validateLines(e.lines);if(!confirm("ይህን Journal Post ማድረግ ይፈልጋሉ? Posted ምዝገባ በሪፖርት ይካተታል።"))return;
 if(!demo&&db&&org?.id){let {error}=await db.rpc("samas_post_journal",{p_entry_id:id});if(error){const fallback=await db.from("journal_entries").update({status:"posted"}).eq("id",id).eq("organization_id",org.id);if(fallback.error)throw error}}
 e.status="posted";e.posted_at=new Date().toISOString();saveLocal();msg("Journal Posted ሆኗል።");renderPage()}catch(err){msg("Posting አልተሳካም፦ "+err.message,true)}}
function renderJournals(){const rows=entries.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(e=>`<tr><td>${esc(e.date)}</td><td>${esc(e.ref)}</td><td>${esc(e.description)}</td><td>${esc(e.kind)}</td><td><span class="pill ${e.status}">${e.status}</span></td><td class="num">${money(e.lines.reduce((s,l)=>s+l.debit,0))}</td><td>${e.status==="draft"?`<button onclick="postEntry('${e.id}')">Post</button>`:"Posted"}</td></tr>`).join("");return pageHead("Journal ማጽደቅና Posting","Draft ምዝገባዎችን ይመርምሩ፣ ከዚያ Post ያድርጉ።")+panel("Journal Register",table(["Date","Reference","Description","Type","Status","Amount","Action"],rows))}
function renderTransactions(){return pageHead("ዕለታዊ ግብይቶች / Source Transactions","Receipt, Payment, Credit purchase, Credit income ወደ double-entry Journal ይቀየራሉ።")+
 panel("ግብይት መመዝገብ",`<form id="transactionForm"><div class="grid3"><label>ቀን<input id="tDate" type="date" value="${today()}" required></label><label>የግብይት ዓይነት<select id="tType"><option value="receipt">ገቢ በጥሬ ገንዘብ / Cash Receipt</option><option value="payment">ክፍያ / Cash Payment</option><option value="creditIncome">በዱቤ ገቢ / Credit Income</option><option value="creditExpense">በዱቤ ግዢ / Credit Expense</option></select></label><label>ማጣቀሻ<input id="tRef" placeholder="Receipt/Voucher No."></label></div>
 <div class="grid2"><label>የገንዘብ ሂሳብ / Cash or Bank<select id="tCash">${accountOptions(accountByCode("1000")?.id||"")}</select></label><label>ተቃራኒ ሂሳብ / Counter Account<select id="tCounter">${accountOptions()}</select></label></div>
 <div class="grid2"><label>መጠን / Amount<input id="tAmount" type="number" min="0.01" step="0.01" required></label><label>የተጠያቂ/ተቀባይ ስም<input id="tParty" placeholder="ስም / Payee / Payer"></label></div>
 <label>ማብራሪያ<input id="tDesc" required></label><button class="primary">Journal Draft ፍጠር</button></form><p class="hint">ይህ ምዝገባ Draft Journal ይፈጥራል። ከማስረጃ ጋር አረጋግጠው Post ያድርጉ።</p>`) +
 panel("የቅርብ ግብይቶች",table(["Date","Reference","Description","Status"],entries.slice(0,12).map(e=>`<tr><td>${esc(e.date)}</td><td>${esc(e.ref)}</td><td>${esc(e.description)}</td><td>${e.status}</td></tr>`).join("")))}
async function submitTransaction(e){e.preventDefault();try{const type=$("tType").value,amount=num($("tAmount").value),cash=$("tCash").value,counter=$("tCounter").value;if(amount<=0||!cash||!counter||cash===counter)throw Error("ገንዘቡን፣ ሂሳቦቹን በትክክል ይምረጡ።");let lines;if(type==="receipt")lines=[{account_id:cash,debit:amount,credit:0},{account_id:counter,debit:0,credit:amount}];else if(type==="payment")lines=[{account_id:counter,debit:amount,credit:0},{account_id:cash,debit:0,credit:amount}];else if(type==="creditIncome")lines=[{account_id:counter,debit:amount,credit:0},{account_id:accountByCode("4000")?.id||counter,debit:0,credit:amount}];else lines=[{account_id:accountByCode("5000")?.id||counter,debit:amount,credit:0},{account_id:counter,debit:0,credit:amount}];const entry={id:uid(),date:$("tDate").value,ref:$("tRef").value.trim()||"SRC-"+Date.now(),description:$("tDesc").value+( $("tParty").value?" - "+$("tParty").value:""),kind:"transaction",status:"draft",created_at:new Date().toISOString(),lines};validateLines(lines);await persistEntry(entry);entries.unshift(entry);saveLocal();msg("ግብይቱ Journal Draft ሆኖ ተመዝግቧል።");openPage("journals")}catch(err){msg(err.message,true)}}
function renderOpening(){const rows=entries.filter(e=>e.kind==="opening").map(e=>`<tr><td>${esc(e.date)}</td><td>${esc(e.ref)}</td><td>${e.status}</td><td>${money(e.lines.reduce((s,l)=>s+l.debit,0))}</td></tr>`).join("");return pageHead("የመነሻ ሒሳቦች / Opening Balances","የመነሻ ሀብት፣ ዕዳና ካፒታልን በተመጣጠነ Journal ያስገቡ።")+panel("የመነሻ ምዝገባ","<p>የመነሻ ሒሳብ ለመመዝገብ General Journal ይክፈቱ እና Type = Opening ይምረጡ። Debit እና Credit እኩል ያድርጉ።</p><button onclick=\"openPage('journal');setTimeout(()=>{if($('jKind'))$('jKind').value='opening'},0)\">+ Opening Journal</button>")+panel("የመነሻ ምዝገባ ዝርዝር",table(["Date","Reference","Status","Debit Total"],rows))}
function reportRowsFromSums(sums,filter){return sums.filter(x=>!filter||filter(x))}
function trialReport(sums,title){const rows=sums.map(x=>`<tr><td>${esc(x.account.code)}</td><td>${esc(x.account.name)}</td><td>${money(Math.max(x.debit-x.credit,0))}</td><td>${money(Math.max(x.credit-x.debit,0))}</td></tr>`).join("");const d=sums.reduce((s,x)=>s+Math.max(x.debit-x.credit,0),0),c=sums.reduce((s,x)=>s+Math.max(x.credit-x.debit,0),0);return reportHeader(title)+table(["Code","Account","Debit","Credit"],rows+`<tr class="report-total"><td colspan="2">TOTAL</td><td class="num">${money(d)}</td><td class="num">${money(c)}</td></tr>`)+`<p class="right"><b>Difference: ${money(d-c)} ${currency()}</b></p>`}
function reportHeader(title){return `<div class="report-title"><h2>${esc(org?.name||"SAMAS")}</h2><strong>${title}</strong><p>${fiscal.name?esc(fiscal.name)+" • ":""}${fiscal.start||"All dates"} → ${fiscal.end||"Present"} • ${currency()}</p></div>`}
function renderTB(which){let lines=filteredLines();if(which==="unadjusted")lines=lines.filter(l=>l.entry.kind!=="adjustment"&&l.entry.kind!=="closing");if(which==="adjusted")lines=lines.filter(l=>l.entry.kind!=="closing");if(which==="postclosing")lines=lines.filter(l=>l.entry.kind!=="revenue"&&l.entry.kind!=="expense");const sums=sumByAccount(lines);return pageHead(({unadjusted:"Unadjusted Trial Balance",adjusted:"Adjusted Trial Balance",postclosing:"Post-Closing Trial Balance"})[which],"የዴቢትና ክሬዲት ሚዛን ማረጋገጫ።")+panel("Trial Balance",trialReport(sums,which.toUpperCase().replace("TB","")+" TRIAL BALANCE"))}
function renderLedger(){const lines=filteredLines().sort((a,b)=>a.entry.date.localeCompare(b.entry.date));const rows=lines.map(l=>`<tr><td>${esc(l.entry.date)}</td><td>${esc(l.entry.ref)}</td><td>${esc(l.account.code)} - ${esc(l.account.name)}</td><td>${esc(l.entry.description)}</td><td class="num">${money(l.debit)}</td><td class="num">${money(l.credit)}</td><td>${l.entry.status}</td></tr>`).join("");return pageHead("General Ledger / አጠቃላይ ሌጀር","Posted Journal መስመሮች በሂሳብ እና በቀን።")+panel("Ledger Register",table(["Date","Reference","Account","Description","Debit","Credit","Status"],rows))}
function renderIncome(){const sums=sumByAccount(filteredLines()),rev=sums.filter(x=>x.account.type==="revenue"),exp=sums.filter(x=>x.account.type==="expense"),r=rev.reduce((s,x)=>s+x.balance,0),e=exp.reduce((s,x)=>s+x.balance,0);const rows=[...rev,...exp].map(x=>`<tr><td>${esc(x.account.code)}</td><td>${esc(x.account.name)}</td><td>${x.account.type==="revenue"?"Income":"Expense"}</td><td class="num">${money(x.balance)}</td></tr>`).join("");return pageHead("የገቢና ወጪ መግለጫ / Statement of Activities","Accrual basis • ለተመረጠው የሒሳብ ዘመን።")+panel("Statement of Activities / Income Statement",reportHeader("STATEMENT OF ACTIVITIES")+table(["Code","Account","Class","Amount"],rows+`<tr class="report-total"><td colspan="3">Total Revenue</td><td class="num">${money(r)}</td></tr><tr class="report-total"><td colspan="3">Total Expenses</td><td class="num">${money(e)}</td></tr>`)+`<h2 class="right">Net Surplus / (Deficit): ${money(r-e)} ${currency()}</h2>`)}
function renderBalance(){const sums=sumByAccount(filteredLines()),assets=sums.filter(x=>["asset","contra_asset"].includes(x.account.type)),liabs=sums.filter(x=>x.account.type==="liability"),equity=sums.filter(x=>x.account.type==="equity"),profit=currentProfit(sums);const rows=arr=>arr.map(x=>`<tr><td>${esc(x.account.code)}</td><td>${esc(x.account.name)}</td><td class="num">${money(x.balance)}</td></tr>`).join("");const a=assets.reduce((s,x)=>s+x.balance,0),l=liabs.reduce((s,x)=>s+x.balance,0),q=equity.reduce((s,x)=>s+x.balance,0)+profit;return pageHead("የሀብትና ዕዳ መግለጫ / Statement of Financial Position","Assets = Liabilities + Net Assets/Equity። የዓመቱ ያልተዘጋ ትርፍ በNet Assets ውስጥ ተካትቷል።")+panel("Statement of Financial Position",reportHeader("STATEMENT OF FINANCIAL POSITION")+`<h3>ሀብት / ASSETS</h3>${table(["Code","Account","Balance"],rows(assets)+`<tr class="report-total"><td colspan="2">Total Assets</td><td class="num">${money(a)}</td></tr>`)}<h3>ዕዳ / LIABILITIES</h3>${table(["Code","Account","Balance"],rows(liabs)+`<tr class="report-total"><td colspan="2">Total Liabilities</td><td class="num">${money(l)}</td></tr>`)}<h3>የተጣራ ሀብት / NET ASSETS</h3>${table(["Code","Account","Balance"],rows(equity)+`<tr><td colspan="2">Current Period Surplus / (Deficit)</td><td class="num">${money(profit)}</td></tr><tr class="report-total"><td colspan="2">Total Net Assets</td><td class="num">${money(q)}</td></tr>`)}<h2 class="right">Liabilities + Net Assets: ${money(l+q)}</h2><p class="right"><b>Balance Check (Assets - Liabilities - Net Assets): ${money(a-l-q)}</b></p>`)}
function renderEquity(){const sums=sumByAccount(filteredLines()),eq=sums.filter(x=>x.account.type==="equity"),profit=currentProfit(sums);return pageHead("የተጣራ ሀብት ለውጥ / Changes in Net Assets","Opening balance, contributions, surplus/deficit and closing balance.")+panel("Statement of Changes in Net Assets",reportHeader("STATEMENT OF CHANGES IN NET ASSETS")+table(["Account","Movement"],eq.map(x=>`<tr><td>${esc(x.account.name)}</td><td class="num">${money(x.balance)}</td></tr>`).join("")+`<tr><td>Current Period Surplus / (Deficit)</td><td class="num">${money(profit)}</td></tr><tr class="report-total"><td>Total Net Assets</td><td class="num">${money(eq.reduce((s,x)=>s+x.balance,0)+profit)}</td></tr>`))}
function isCash(a){return ["1000","1010"].includes(a.code)||/cash|bank|ጥሬ ገንዘብ|ባንክ/i.test(a.name+" "+(a.name_en||""))}
function renderCashBook(){const lines=filteredLines().filter(l=>isCash(l.account));let bal=0;const rows=lines.map(l=>{bal+=l.debit-l.credit;return `<tr><td>${esc(l.entry.date)}</td><td>${esc(l.entry.ref)}</td><td>${esc(l.account.name)}</td><td>${esc(l.entry.description)}</td><td class="num">${money(l.debit)}</td><td class="num">${money(l.credit)}</td><td class="num">${money(bal)}</td></tr>`}).join("");return pageHead("Cash & Bank Book / የጥሬ ገንዘብ መዝገብ","Posted cash and bank movements.")+panel("Cash & Bank Book",table(["Date","Ref","Account","Description","Receipt","Payment","Net Movement"],rows))}
function renderCashFlow(){const lines=filteredLines().filter(l=>isCash(l.account));let operating=0,investing=0,financing=0;lines.forEach(l=>{const cashEffect=l.debit-l.credit;const counterparts=(l.entry.lines||[]).filter(x=>x.account_id!==l.account.id).map(x=>account(x.account_id)).filter(Boolean);const types=counterparts.map(a=>a.type);if(types.includes("asset")||types.includes("contra_asset"))investing+=cashEffect;else if(types.includes("equity")||types.includes("liability"))financing+=cashEffect;else operating+=cashEffect});const net=operating+investing+financing;return pageHead("የገንዘብ ፍሰት መግለጫ / Cash Flow","Cash movements classified by counterpart account. Review classifications before external reporting.")+panel("Cash Flow Statement",reportHeader("CASH FLOW STATEMENT")+table(["Category","Net Cash Flow"],`<tr><td>Operating Activities</td><td class="num">${money(operating)}</td></tr><tr><td>Investing Activities</td><td class="num">${money(investing)}</td></tr><tr><td>Financing Activities</td><td class="num">${money(financing)}</td></tr><tr class="report-total"><td>Net Change in Cash</td><td class="num">${money(net)}</td></tr>`)+`<p class="hint">ማስታወሻ፦ የገንዘብ ፍሰት ምደባው በተቃራኒ ሂሳብ ዓይነት ላይ የተመሠረተ ቀላል ምደባ ነው። ለGAAP የመጨረሻ ሪፖርት ግብይቶችን በተገቢው የOperating/Investing/Financing ምድብ ይመርምሩ።</p>`)}
function renderReportCenter(){return pageHead("የፋይናንስ ሪፖርት ማዕከል / Report Center","የሚፈልጉትን ሪፖርት ይክፈቱ፣ CSV ወይም Print/PDF ያድርጉ።")+`<div class="grid2">${[["unadjusted","Unadjusted Trial Balance"],["adjusted","Adjusted Trial Balance"],["postclosing","Post-Closing Trial Balance"],["ledger","General Ledger"],["income","Income Statement"],["balance","Statement of Financial Position"],["equity","Changes in Net Assets"],["cashflow","Cash Flow Statement"],["cashbook","Cash & Bank Book"]].map(([id,t])=>`<section class="panel"><h3>${t}</h3><button onclick="openPage('${id}')">ሪፖርት ክፈት →</button></section>`).join("")}</div>`}
function renderClosing(){const sums=sumByAccount(filteredLines()),rev=sums.filter(x=>x.account.type==="revenue"&&Math.abs(x.balance)>.005),exp=sums.filter(x=>x.account.type==="expense"&&Math.abs(x.balance)>.005);const profit=currentProfit(sums);return pageHead("የመዝጊያ ምዝገባ / Closing Entries","የገቢና ወጪ ሂሳቦችን Income Summary በመጠቀም ወደ Net Assets ያዘጋጁ።")+panel("Closing Process",`<p>ይህ ሂደት ሁሉንም Revenue እና Expense ሂሳቦች ወደ Income Summary ይዘጋል፣ ከዚያ የተጣራ ውጤቱን Accumulated Surplus ላይ ያስተላልፋል።</p><p><b>Current Surplus / (Deficit): ${money(profit)} ${currency()}</b></p><button class="primary" onclick="createClosing()">የመዝጊያ Journal ፍጠር</button><p class="hint">ከዚህ በፊት Adjusted Trial Balance እና Financial Statements ያረጋግጡ። Closing Journal መጀመሪያ Draft ይሆናል።</p>`)+panel("Closing Entries",table(["Date","Reference","Status","Description"],entries.filter(e=>e.kind==="closing").map(e=>`<tr><td>${e.date}</td><td>${esc(e.ref)}</td><td>${e.status}</td><td>${esc(e.description)}</td></tr>`).join("")))}
async function createClosing(){try{if(entries.some(e=>e.kind==="closing"&&e.status==="posted"&&e.date>=(fiscal.start||"0000")))throw Error("በዚህ ጊዜ የተ Post የተደረገ Closing Entry አስቀድሞ አለ።");const incomeSummary=accountByCode("3990"),surplus=accountByCode("3100");if(!incomeSummary||!surplus)throw Error("3990 Income Summary እና 3100 Accumulated Surplus ሂሳቦች ያስፈልጋሉ።");const sums=sumByAccount(filteredLines()),lines=[];sums.filter(x=>x.account.type==="revenue"&&Math.abs(x.balance)>.005).forEach(x=>lines.push({account_id:x.account.id,debit:x.balance,credit:0},{account_id:incomeSummary.id,debit:0,credit:x.balance}));sums.filter(x=>x.account.type==="expense"&&Math.abs(x.balance)>.005).forEach(x=>lines.push({account_id:incomeSummary.id,debit:x.balance,credit:0},{account_id:x.account.id,debit:0,credit:x.balance}));const profit=currentProfit(sums);if(profit>0)lines.push({account_id:incomeSummary.id,debit:profit,credit:0},{account_id:surplus.id,debit:0,credit:profit});else if(profit<0)lines.push({account_id:surplus.id,debit:-profit,credit:0},{account_id:incomeSummary.id,debit:0,credit:-profit});validateLines(lines);const e={id:uid(),date:fiscal.end||today(),ref:"CLOSE-"+Date.now(),description:"Period-end closing entries",kind:"closing",status:"draft",created_at:new Date().toISOString(),lines};await persistEntry(e);entries.unshift(e);saveLocal();msg("Closing Journal Draft ተፈጥሯል። በPosting ምናሌ ይመርምሩ።");openPage("journals")}catch(err){msg(err.message,true)}}
function renderDocuments(){return pageHead("ማስረጃ ሰነዶች / Source Documents","Receipt, invoice, voucher እና supporting documents በአካባቢው ያስቀምጡ።")+panel("ሰነድ ማያያዝ",`<label>የሰነድ ፋይል<input id="docFile" type="file" accept="image/*,.pdf,.txt"></label><label>ማብራሪያ<input id="docDesc"></label><button onclick="saveDocument()">ሰነድ አስቀምጥ</button><p class="hint">Demo ሁኔታ ፋይሉን በስልክ ማህደር ውስጥ አያስቀምጥም፤ የፋይል ስምና መረጃ ብቻ ያስቀምጣል። Cloud Storage ለማዋቀር Supabase Storage bucket እና policy ያስፈልጋሉ።</p><div id="docResult"></div>`)}
function saveDocument(){const f=$("docFile").files[0];if(!f){msg("ሰነድ ይምረጡ።",true);return}const list=JSON.parse(localStorage.getItem(KEY+"_docs")||"[]");list.unshift({name:f.name,size:f.size,description:$("docDesc").value,date:today()});localStorage.setItem(KEY+"_docs",JSON.stringify(list));$("docResult").innerHTML=table(["Date","File","Size","Description"],list.map(x=>`<tr><td>${x.date}</td><td>${esc(x.name)}</td><td>${Math.round(x.size/1024)} KB</td><td>${esc(x.description)}</td></tr>`).join(""));msg("የሰነዱ መረጃ ተቀምጧል።")}
function renderAudit(){const rows=entries.slice().sort((a,b)=>(b.created_at||"").localeCompare(a.created_at||"")).map(e=>`<tr><td>${esc(e.created_at||"")}</td><td>${esc(e.ref)}</td><td>${esc(e.kind)}</td><td>${esc(e.description)}</td><td>${e.status}</td><td>${esc(e.posted_at||"—")}</td></tr>`).join("");return pageHead("የኦዲት ዱካ / Audit Trail","የምዝገባ፣ Draft እና Posting ታሪክ።")+panel("Journal Audit Trail",table(["Created At","Reference","Type","Description","Status","Posted At"],rows))}
function renderPage(){
 const root=$("pageRoot");if(!root)return;
 const renderers={dashboard:renderDashboard,accounts:renderAccounts,period:renderPeriod,opening:renderOpening,transactions:renderTransactions,journal:()=>renderJournal("normal"),adjustments:()=>renderJournal("adjustment"),journals:renderJournals,ledger:renderLedger,unadjusted:()=>renderTB("unadjusted"),adjusted:()=>renderTB("adjusted"),postclosing:()=>renderTB("postclosing"),closing:renderClosing,income:renderIncome,balance:renderBalance,equity:renderEquity,cashflow:renderCashFlow,cashbook:renderCashBook,reports:renderReportCenter,documents:renderDocuments,audit:renderAudit};
 root.innerHTML=(renderers[currentPage]||renderDashboard)()+`<div class="footer">SAMAS © 2026 • Accrual Accounting • Double-entry • Financial Reporting</div>`;
 if(currentPage==="accounts")$("accountForm").addEventListener("submit",saveAccount);
 if(currentPage==="period")$("periodForm").addEventListener("submit",savePeriod);
 if(currentPage==="journal"||currentPage==="adjustments"){$("journalForm").addEventListener("submit",submitJournal);$("addLine").onclick=addLine;bindLineEvents();calcTotals()}
 if(currentPage==="transactions")$("transactionForm").addEventListener("submit",submitTransaction);
}
function exportCurrentCSV(){const lines=filteredLines();let rows=[["Date","Reference","Account Code","Account Name","Description","Debit","Credit"]];lines.forEach(l=>rows.push([l.entry.date,l.entry.ref,l.account.code,l.account.name,l.entry.description,l.debit,l.credit]));const csv="\ufeff"+rows.map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\r\n");const blob=new Blob([csv],{type:"text/csv;charset=utf-8"});download(blob,"SAMAS_Accounting_Ledger.csv")}
function download(blob,name){const a=document.createElement("a"),url=URL.createObjectURL(blob);a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function logout(){if(demo){demo=false;user=null;showLogin()}else if(db)db.auth.signOut().then(()=>showLogin());else showLogin()}
function showLogin(){ $("appView").classList.add("hidden");$("loginView").classList.remove("hidden");}
function showApp(){ $("loginView").classList.add("hidden");$("appView").classList.remove("hidden");$("orgName").textContent=org?.name||"SAMAS";$("userRole").textContent=role;buildNav();openPage("dashboard")}
function startDemo(){demo=true;user={email:"demo@samas.local"};loadLocal();if(!accounts.length)accounts=defaultAccounts.map(a=>({...a}));org=org||{name:"SAMAS Demo Organization",currency:"ETB"};role="Administrator (Demo)";$("connectionState").textContent="● Local Demo";showApp();msg("Demo ሁኔታ ተከፍቷል። መረጃው በዚህ ስልክ ላይ ይቀመጣል።")}
async function login(e){e.preventDefault();const email=$("email").value.trim(),password=$("password").value;if(!window.supabase?.createClient){$("loginMessage").textContent="Supabase ላይብረሪ አልተገኘም። Internet ያረጋግጡ ወይም Demo ይጠቀሙ።";return}try{$("loginBtn").disabled=true;db=window.supabase.createClient(SAMAS_CONFIG.url,SAMAS_CONFIG.anonKey);const {data,error}=await db.auth.signInWithPassword({email,password});if(error)throw error;user=data.user;const {data:mem,error:me}=await db.from("org_members").select("organization_id,role,active,organizations(id,name,name_en,currency)").eq("user_id",user.id).eq("active",true);if(me)throw me;if(!mem?.length)throw Error("የድርጅት አባልነት አልተገኘም።");const m=mem[0];org=Array.isArray(m.organizations)?m.organizations[0]:m.organizations;if(!org)throw Error("የድርጅት መረጃ አልተገኘም።");role=m.role||"Member";const {data:ac,error:ae}=await db.from("accounts").select("*").eq("organization_id",org.id).order("account_code");if(ae)throw ae;accounts=(ac||[]).map(a=>({id:a.id,code:a.account_code,name:a.account_name,name_en:a.account_name_en,type:a.account_type,normal:a.normal_balance,active:a.is_active!==false}));const {data:heads,error:he}=await db.from("journal_entries").select("*").eq("organization_id",org.id).order("entry_date",{ascending:false}).limit(500);if(he)throw he;entries=[];for(const h of heads||[]){const {data:ls,error:le}=await db.from("journal_lines").select("*").eq("journal_entry_id",h.id);if(le)throw le;entries.push({id:h.id,date:h.entry_date,ref:h.reference_number,description:h.description,kind:"normal",status:h.status,created_at:h.created_at,lines:(ls||[]).map(l=>({account_id:l.account_id,debit:num(l.debit),credit:num(l.credit)}))})}demo=false;$("connectionState").textContent="● Supabase Connected";showApp();}catch(err){$("loginMessage").textContent=err.message||"Login አልተሳካም።";}finally{$("loginBtn").disabled=false}}
function bind(){ $("loginForm").addEventListener("submit",login);$("demoBtn").addEventListener("click",startDemo);$("logoutBtn").addEventListener("click",logout);$("languageBtn").addEventListener("click",()=>{language=language==="am"?"en":"am";$("languageBtn").textContent=language==="am"?"English":"አማርኛ";msg("Language selector switched. Some accounting labels remain bilingual.")});}
document.addEventListener("DOMContentLoaded",()=>{bind();});
window.openPage=openPage;window.postEntry=postEntry;window.editAccount=editAccount;window.createClosing=createClosing;window.exportCurrentCSV=exportCurrentCSV;window.saveDocument=saveDocument;window.clearPeriod=clearPeriod;
