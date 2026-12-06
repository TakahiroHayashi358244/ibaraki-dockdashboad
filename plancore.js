/* =====================================================================
   plancore.js — 着車プランの計算の共通部品（PC版 plan.html／スマホの現場ビュー m.html／plan-m.html）
   PC とスマホで数字がずれないよう、HC・LH・処理能力の数え方と、ドックマスタへの反映状況の判定はここだけに書く。
   画面やFirebaseには触らない（データは引数で受け取る）。
   使い方：<script src="plancore.js"></script> を、ページのスクリプトより前に読む。window.PlanCore に入る。
   ===================================================================== */
(function (g) {
  "use strict";

  /* ---------- 文字・数値 ---------- */
  const num = v => { const n = parseFloat(String(v == null ? "" : v).replace(/,/g, "")); return isNaN(n) ? null : n; };
  const keyEnc = k => String(k).replace(/[.#$\[\]\/]/g, "_");
  // 配置ダッシュボードの人のキー（layout・floorMove など）
  const uidEnc = p => String(p.no + "_" + p.name).replace(/[.#$\[\]\/]/g, "_");
  // "8:00" / 0.333（Excelの時刻）/ 8.5 → 時（小数）
  function tnum(v) {
    if (v == null || v === "") return null;
    if (typeof v === "number") return v < 1 ? v * 24 : v;
    const m = String(v).match(/(\d{1,2})\s*[:：]\s*(\d{2})/); if (m) return +m[1] + m[2] / 60;
    const n = parseFloat(v); return isNaN(n) ? null : (n < 1 ? n * 24 : n);
  }

  /* ---------- 休憩（この時間は作業しない） ----------
     breaks: ルールの「休憩」（"12:00-12:45,15:00-15:15"）。未設定・空欄は既定値 */
  const BREAK_DEFAULT = "12:00-12:45,15:00-15:15";
  let brkCache = { src: null, list: [] };
  function breakRanges(breaks) {
    const src = (breaks == null || breaks === "") ? BREAK_DEFAULT : String(breaks);
    if (brkCache.src === src) return brkCache.list;
    const list = [];
    src.split(/[,、\s]+/).forEach(t => {
      const m = String(t).match(/^(\d{1,2}):(\d{2})[-–~〜](\d{1,2}):(\d{2})$/);
      if (!m) return;
      let bs = +m[1] + +m[2] / 60, be = +m[3] + +m[4] / 60;
      if (be <= bs) be += 24;
      list.push([bs, be], [bs + 24, be + 24]);   // 24時をまたぐ勤務にも同じ時刻で効かせる
    });
    brkCache = { src, list };
    return list;
  }
  // s〜e（時。小数可）のうち休憩にあたる長さ
  function breakOv(s, e, breaks) {
    let m = 0;
    breakRanges(breaks).forEach(r => { m += Math.max(0, Math.min(e, r[1]) - Math.max(s, r[0])); });
    return Math.min(m, Math.max(0, e - s));
  }

  /* ---------- 人員（配置ダッシュボードのデータ） ----------
     H = { roster, custom, layout, floorMove, pmaster } */
  function people(H) {
    const list = Array.isArray(H.roster) ? H.roster.filter(Boolean).slice() : [];
    Object.values(H.custom || {}).forEach(c => { if (c && !list.some(p => p.no === c.no)) list.push(c); });
    return list;
  }
  const pmasterOk = pm => !!(pm && ["OUT", "IN", "ICQA"].some(k => Array.isArray(pm[k]) && pm[k].length));
  // いまの配置（"IN|Receive" など。待機・欠勤などはその名前）。工程の一覧に無い配置は待機
  function locOf(p, H) {
    const pm = H.pmaster, L = (H.layout || {})[uidEnc(p)];
    const valid = (pl, sub) => !pmasterOk(pm) || (Array.isArray(pm[pl]) && pm[pl].includes(sub));
    if (L !== undefined && L !== null) {
      if (["WAIT", "ABSENT", "HOLIDAY", "ADMIN", "other"].includes(L)) return L;
      const pt = String(L).split("|");
      return pt.length >= 2 && valid(pt[0], pt[1]) ? pt[0] + "|" + pt[1] : "WAIT";
    }
    return valid(p.section, p.subsec) ? p.section + "|" + p.subsec : "WAIT";
  }
  function floorOf(p, H) { const k = uidEnc(p), fm = H.floorMove || {}; return fm[k] !== undefined ? fm[k] : p.floor; }
  // 数える人：選んだシフトの人だけ、管理者は除く（配置ダッシュボードの配置サマリと同じ）
  const inShift = (p, shift) => !p.admin && p.shift === shift;

  /* ---------- 個人のUPH（過去30日・間接打刻管理 indirect-relay-hfo1 のFCLMデータ） ----------
     処理能力を「配置した人それぞれの UPH × LH」で見る。IN は Receive と Stow の少ない方（ボトルネック）
     Receive＝receive・decant・prep など、Stow＝stow と IN の Fork。それ以外の IN 工程は能力に数えない
     UPH の実績がない人は、その工程の全員の平均（時間で重み付け）で見込む。名前で突き合わせる（配置ダッシュボードと同じ） */
  const PU_API = "https://indirect-relay-hfo1.takahiro884.workers.dev/api/fr/uphall?days=30&k=1540850d9c168e02e13c9c10c06d8bed";
  const PU = { by: new Map(), people: [], fb: {}, ok: false, cache: new Map() };
  const PU_IT = {"髙":"高","﨑":"崎","嵜":"崎","德":"徳","濵":"浜","濱":"浜","邊":"辺","邉":"辺","齋":"斎","齊":"斎","槇":"槙","冨":"富","櫻":"桜","澤":"沢","國":"国","廣":"広","眞":"真","實":"実","惠":"恵","瀨":"瀬"};
  const puNorm = s => String(s || "").normalize("NFKC").replace(/[髙﨑嵜德濵濱邊邉齋齊槇冨櫻澤國廣眞實惠瀨]/g, c => PU_IT[c] || c).replace(/[\s　・.,，]/g, "").toLowerCase();
  const puCo = s => String(s || "").normalize("NFKC").replace(/\s/g, "").toLowerCase();
  const puListeners = [];
  function loadPU() {
    return fetch(PU_API, { cache: "no-store" }).then(r => r.json()).then(j => {
      if (!j || !j.ok) return;
      const m = new Map(), dup = new Set();
      for (const q of j.people || []) for (const n of [q.name, q.alias]) { const k = puNorm(n); if (!k) continue; if (m.has(k) && m.get(k) !== q.cats) dup.add(k); m.set(k, q.cats); }
      dup.forEach(k => m.delete(k));
      PU.by = m; PU.people = j.people || []; PU.cache = new Map(); PU.ok = true;
      for (const k of ["Receive", "Stow"]) { let u = 0, h = 0; for (const q of PU.people) { const c = q.cats && q.cats[k]; if (c && c.uph != null) { u += c.uph * c.hrs; h += c.hrs; } } PU.fb[k] = h > 0 ? u / h : null; }
      puListeners.forEach(f => { try { f(); } catch (e) { console.error(e); } });
    }).catch(e => console.warn("個人UPHの読込に失敗", e));
  }
  let puStarted = false;
  // 個人UPHを読み始める（読めたら onLoad を呼ぶ）。30分ごとに読み直す
  function startPU(onLoad) {
    if (onLoad) puListeners.push(onLoad);
    if (puStarted) return; puStarted = true;
    setTimeout(loadPU, 800); setInterval(loadPU, 30 * 60000);
  }
  function puCats(p) {
    const key = p.name + "|" + p.role;
    if (PU.cache.has(key)) return PU.cache.get(key);
    let c = PU.by.get(puNorm(p.name)) || null;
    if (!c) {   // 外国籍の方：シフト表がフルネーム、打刻監視が呼び名のとき（同じ会社で「・」区切りの最後が一致する1人）
      const a = String(p.name || "").normalize("NFKC").split(/[・･\s　]+/).filter(Boolean), co = puCo(p.role);
      if (a.length > 1 && co) { const last = puNorm(a[a.length - 1]); const hit = PU.people.filter(q => { const qc = puCo(q.company); return qc && (qc.startsWith(co) || co.startsWith(qc)) && puNorm(q.name) === last; }); if (hit.length === 1) c = hit[0].cats; }
    }
    PU.cache.set(key, c);
    return c;
  }
  function inCat(sub) { const s = String(sub || ""); return /fork|stow/i.test(s) ? "Stow" : /receiv|recive|rcv|decant|prep/i.test(s) ? "Receive" : null; }
  // ボトルネック：その日のフロアに Receive・Stow の両方がいれば少ない方、片方しかいなければその工程
  function bott(r, s, hasR, hasS) { return hasR && hasS ? Math.min(r, s) : hasR ? r : hasS ? s : 0; }

  /* ---------- 1人分の能力 ----------
     usePU: 個人UPHで見る（読めていなければ目標UPH）。uphFor(floor, shift): 目標UPH（計画のフロア別UPH → 計画のUPH → 配置ダッシュボードの目標）
     返り値 { lh, uph, cat, est }  est＝実績がなく工程の平均で見込んだ */
  function personCap(p, sub, floor, shift, o) {
    const lh = num(p.lh) > 0 ? num(p.lh) : 0;             // 配置サマリと同じ（未入力は0）
    const pu = o.usePU && PU.ok, cat = pu ? inCat(sub) : null;
    let uph = o.uphFor(floor, p.shift || shift), est = false;
    if (pu) { if (cat) { const c = puCats(p); uph = c && c[cat] ? c[cat].uph : null; if (uph == null) { uph = PU.fb[cat] || 0; est = true; } } else uph = 0; }
    return { lh, uph, cat, est };
  }

  /* ---------- フロアごとの合計（HC・LH・処理能力） ----------
     o = { shift, floors:[名前…], usePU, uphFor(floor, shift), subsecOff:[工程…], each(p, loc, floor, cap) }
     返り値 { sum: {フロア: {hc, lh, cap, capR, capS, nR, nS, estN}}, info: {total, inCnt, offFloor} }
     cap は、個人UPHのときは Receive・Stow のボトルネック、目標UPHのときは LH × UPH の合計 */
  function floorSums(H, o) {
    const sum = {}, info = { total: 0, inCnt: 0, offFloor: 0 };
    const fl = new Set(o.floors || []);
    people(H).filter(p => inShift(p, o.shift)).forEach(p => {
      info.total++;
      const l = locOf(p, H);
      if (!l.startsWith("IN|")) return;
      const sub = l.split("|")[1];
      if ((o.subsecOff || []).includes(sub)) return;
      info.inCnt++;
      const f = floorOf(p, H);
      if (!fl.has(f)) { info.offFloor++; return; }
      const c = personCap(p, sub, f, o.shift, o);
      const sm = sum[f] || (sum[f] = { hc: 0, lh: 0, cap: 0, capR: 0, capS: 0, nR: 0, nS: 0, estN: 0 });
      sm.hc++; sm.lh += c.lh; sm.cap += c.lh * c.uph;
      if (c.cat === "Receive") { sm.capR += c.lh * c.uph; sm.nR++; } else if (c.cat === "Stow") { sm.capS += c.lh * c.uph; sm.nS++; }
      if (c.est) sm.estN++;
      if (o.each) o.each(p, l, f, c);
    });
    if (o.usePU && PU.ok) Object.values(sum).forEach(sm => { sm.cap = bott(sm.capR, sm.capS, sm.nR > 0, sm.nS > 0); });
    return { sum, info };
  }

  /* ---------- ドックマスタへの反映状況 ----------
     ok＝反映済（計画のフロアのドアに入っている）／same＝変更不要（CSVを取り込んだ時点でもう計画のフロアのドア）
     run＝実行中／wait＝待機中／ng＝失敗／no＝未反映／null＝未割当（対象外） */
  const DOOR_TTL = 3 * 3600000;          // 書換え指示の有効期限（IDX側と同じ）
  const DOORSTATE_TTL = 7 * 24 * 3600000; // IDXから届いた「いま入っているドア」を使う期間
  const floorDigit = f => ((String(f).match(/(\d)/) || [])[1] || "");
  // いま入っているドア：IDXから届いた値（7日以内）、無ければCSVを取り込んだときの値
  function curDoor(id, csvDock, doorNow) {
    const v = (doorNow || {})[id];
    if (v && v.door && Date.now() - (v.at || 0) < DOORSTATE_TTL) return String(v.door);
    return csvDock || "";
  }
  // その便への一番新しい書換え指示（3時間以内）
  function latestCmd(id, cmds) {
    let best = null;
    Object.values(cmds || {}).forEach(c => {
      if (!c || c.id !== id || Date.now() - (c.at || 0) > DOOR_TTL) return;
      if (!best || (c.at || 0) > (best.at || 0)) best = c;
    });
    return best;
  }
  function reflectState(id, floor, csvDock, doorNow, cmds) {
    if (!floor) return null;
    const fd = floorDigit(floor), d = curDoor(id, csvDock, doorNow);
    const done = !!(d && fd && String(d)[0] === fd);
    const c = latestCmd(id, cmds);
    if (c && c.state === "running") return "run";
    if (c && c.state === "pending") return "wait";
    if (done && csvDock && String(csvDock)[0] === fd) return "same";
    if (done) return "ok";                     // 実際に計画どおりのフロアのドアなら反映済（古い失敗より優先）
    if (c && c.state === "error") return "ng";
    return "no";
  }

  g.PlanCore = {
    num, keyEnc, uidEnc, tnum,
    BREAK_DEFAULT, breakRanges, breakOv,
    people, pmasterOk, locOf, floorOf, inShift,
    PU, startPU, loadPU, puCats, inCat, bott, personCap, floorSums,
    DOOR_TTL, DOORSTATE_TTL, floorDigit, curDoor, latestCmd, reflectState,
  };
})(window);
