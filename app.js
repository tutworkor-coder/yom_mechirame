// מצב קריאה בלבד: האפליקציה מושכת נתונים מהגיליון ואינה שולחת אליו שינויים.
const SHEET_ID = "1l_ckbZ2aWyhOtYZ6REwT7QU7tZR331sA8OnKwn_SSzQ";
const SHEET_NAME = "גיליון1";
const HEADER_ROW = 8; // שורת הכותרות בקובץ המקורי
const REFRESH_MS = 60_000;

const $ = (id) => document.getElementById(id);
let allItems = [];
let activeCategory = "הכול";

function clean(v){ return String(v ?? "").trim(); }
function cell(row, i){ return clean(row[i]?.f ?? row[i]?.v ?? ""); }

async function loadSheet(){
  $("status").textContent = "מתעדכן מול Google Sheets…";
  $("itemsList").innerHTML = '<div class="loading"><span class="spinner"></span>טוען נתונים מהגיליון…</div>';
  try{
    const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?sheet=${encodeURIComponent(SHEET_NAME)}&range=B${HEADER_ROW}:F&tqx=out:json`;
    const response = await fetch(url, {cache:"no-store"});
    if(!response.ok) throw new Error("לא ניתן לקרוא את הגיליון");
    const raw = await response.text();
    const start = raw.indexOf("{"), end = raw.lastIndexOf("}");
    if(start < 0 || end < start) throw new Error("תשובה לא צפויה מ-Google Sheets");
    const payload = JSON.parse(raw.slice(start,end+1));
    const rows = payload.table?.rows || [];
    // העמודות לפי הטבלה: קטגוריה, פריט/תפקיד, שם, מתנדבים נוספים, הערות.
    allItems = rows.map(r => ({
      category:cell(r.c,0), item:cell(r.c,1), family:cell(r.c,2),
      helpers:cell(r.c,3), notes:cell(r.c,4)
    })).filter(x => x.category || x.item || x.family || x.helpers || x.notes)
      .filter(x => !/^קטגוריה$/i.test(x.category));
    render();
    const now = new Date().toLocaleTimeString("he-IL",{hour:"2-digit",minute:"2-digit"});
    $("status").textContent = `הנתונים עודכנו בשעה ${now}`;
  }catch(err){
    $("status").textContent = "לא ניתן להתחבר לגיליון";
    $("itemsList").innerHTML = `<div class="empty">לא הצלחנו לקרוא את הגיליון כרגע.<br>ייתכן שהגיליון אינו פתוח לצפייה למשתמשים ללא התחברות.<br><br><button class="filter active" onclick="loadSheet()">ניסיון נוסף</button></div>`;
    console.error(err);
  }
}

function render(){
  const preferredOrder = ["☕ שתייה וציוד", "🧁 מאפים ומתוקים", "🍿 חטיפים", "🙌 עזרה במכירה", "💡 רעיונות נוספים"];
  const available = new Set(allItems.map(x=>x.category).filter(Boolean));
  const categories = ["הכול", ...preferredOrder.filter(c=>available.has(c)), ...[...available].filter(c=>!preferredOrder.includes(c))];
  $("categoryFilters").innerHTML = categories.map((c,i)=>`<button class="filter ${c===activeCategory?"active":""}" data-category="${escapeHtml(c)}" aria-pressed="${c===activeCategory}" style="--filter-index:${i}">${escapeHtml(c)}</button>`).join("");
  $("categoryFilters").querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>{activeCategory=b.dataset.category;render()}));

  const assigned = allItems.filter(x=>x.family || x.helpers).length;
  $("assignedCount").textContent = assigned;
  $("waitingCount").textContent = Math.max(0,allItems.length-assigned);
  $("totalCount").textContent = allItems.length;

  const normalize = value => String(value ?? "").toLocaleLowerCase("he")
    .normalize("NFD").replace(/[\u0591-\u05C7]/g, "")
    .replace(/[ךםןףץ]/g, ch => ({"ך":"כ","ם":"מ","ן":"נ","ף":"פ","ץ":"צ"}[ch]))
    .replace(/\s+/g, " ").trim();
  const q = normalize($("searchInput").value);
  const filtered = allItems.filter(x => {
    const nameMatch = q && normalize([x.family,x.helpers].join(" ")).includes(q);
    const categoryMatch = activeCategory === "הכול" || x.category === activeCategory;
    const textMatch = normalize([x.category,x.item,x.family,x.helpers,x.notes].join(" ")).includes(q);
    // חיפוש לפי שם משפחה/הורה מציג את הפריט גם אם מסנן קטגוריה אחר נבחר.
    return nameMatch || (categoryMatch && textMatch);
  }).sort((a,b) => {
    if (!q) return 0;
    const aName = normalize([a.family,a.helpers].join(" ")).includes(q);
    const bName = normalize([b.family,b.helpers].join(" ")).includes(q);
    return Number(bName) - Number(aName);
  });
  $("resultCount").textContent = `${filtered.length} תוצאות`;
  $("itemsList").innerHTML = filtered.length ? filtered.map(x=>`
    <article class="item">
      <div class="item-top"><span class="category">${escapeHtml(x.category)}</span><span class="status ${x.family||x.helpers?"":"waiting"}">${x.family||x.helpers?"שובץ":"ממתין לשיבוץ"}</span></div>
      <h3>${escapeHtml(x.item || "פריט ללא שם")}</h3>
      ${x.family?`<div class="detail ${q && normalize(x.family).includes(q) ? "name-match" : ""}"><b>שם שנרשם:</b> ${escapeHtml(x.family)}${q && normalize(x.family).includes(q) ? '<span class="match-tag">התאמת שם</span>' : ""}</div>`:""}
      ${x.helpers?`<div class="detail"><b>מתנדבים נוספים:</b> ${escapeHtml(x.helpers)}</div>`:""}
      ${x.notes?`<div class="notes">${escapeHtml(x.notes)}</div>`:""}
    </article>`).join("") : '<div class="empty">לא נמצאו פריטים שמתאימים לחיפוש.</div>';
}
function escapeHtml(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}

$("searchInput").addEventListener("input",render);
$("refreshBtn").addEventListener("click",loadSheet);
$("navRefresh").addEventListener("click",loadSheet);
loadSheet();
setInterval(loadSheet,REFRESH_MS);

if("serviceWorker" in navigator) window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(console.warn));
