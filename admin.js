(() => {
  const login = document.querySelector("#adminLogin");
  const form = document.querySelector("#loginForm");
  const panel = document.querySelector("#adminPanel");
  const error = document.querySelector("#loginError");
  const status = document.querySelector("#statsStatus");
  const refresh = document.querySelector("#refreshStats");
  const logout = document.querySelector("#logout");
  const reset = document.querySelector("#resetStats");
  const fmt = n => Number(n || 0).toLocaleString("ar");
  const safe = v => String(v ?? "—").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function table(id, rows, cols) {
    const el = document.querySelector(id);
    el.innerHTML = rows?.length
      ? '<table><thead><tr>' + cols.map(c => '<th>' + c[0] + '</th>').join("") + '</tr></thead><tbody>' +
        rows.map(r => '<tr>' + cols.map(c => '<td>' + (typeof r[c[1]] === "number" ? fmt(r[c[1]]) : safe(r[c[1]])) + '</td>').join("") + '</tr>').join("") +
        '</tbody></table>'
      : '<p class="muted">لا توجد بيانات بعد.</p>';
  }

  async function load() {
    refresh.disabled = true;
    refresh.textContent = "جارٍ التحديث…";
    status.textContent = "يجري تحميل الإحصاءات";
    try {
      const r = await fetch("/api/admin-stats", { cache: "no-store", credentials: "same-origin" });
      if (r.status === 401) {
        login.hidden = false;
        panel.hidden = true;
        return false;
      }
      if (!r.ok) throw new Error(r.status === 503
        ? "تعذر الوصول إلى بيانات الإحصاءات. تحققي من إعدادات قاعدة البيانات وأسرار الإدارة."
        : "تعذر تحديث الإحصاءات (رمز الاستجابة " + r.status + ").");
      const d = await r.json();
      login.hidden = true;
      panel.hidden = false;
      const t = d.totals || {};
      document.querySelector("#totals").innerHTML = [
        ["مشاهدات الصفحات", t.pageviews],
        ["زوار فريدون", t.visitors],
        ["مرات فتح التجارب", t.experiment_opens],
        ["الأحداث المسجلة", t.events]
      ].map(([label, value]) => '<article class="metric"><span>' + label + '</span><strong>' + fmt(value) + '</strong></article>').join("");
      table("#popularTable", (d.popular || []).map(x => ({
        ...x,
        experiment_title: ((window.EXPERIMENTS || []).find(e => e.id === x.experiment_id) || {}).title || x.experiment_id
      })), [["التجربة", "experiment_title"], ["مرات الفتح", "opens"]]);
      table("#countryTable", d.countries, [["الدولة", "country"], ["زوار فريدون", "visitors"]]);
      table("#cityTable", d.cities, [["المدينة (بموافقة الزائر)", "city"], ["المنطقة / المحافظة", "region"], ["الدولة", "country"], ["زوار فريدون", "visitors"]]);
      table("#deviceTable", d.devices, [["الجهاز", "device"], ["زوار فريدون", "visitors"]]);
      table("#referrerTable", d.referrers, [["مصدر الزيارة", "referrer"], ["الزيارات", "visits"]]);
      table("#dailyTable", d.daily, [["التاريخ", "day"], ["مشاهدات", "views"]]);
      table("#reportsTable", (d.reports || []).map(x => ({date:x.occurred_at, type:(x.page_path||"").startsWith("error:")?"بلاغ عن خطأ":"اقتراح", details:(x.page_path||"").replace(/^(error|suggestion): /,""), experiment:x.experiment_id||"عام"})), [["التاريخ","date"],["النوع","type"],["التجربة","experiment"],["التفاصيل","details"]]);
      const updated = t.last_updated ? new Date(t.last_updated.replace(" ", "T") + "Z").toLocaleString("ar") : "لا توجد زيارات مسجلة بعد";
      status.textContent = "آخر تحديث: " + updated;
      return true;
    } finally {
      refresh.disabled = false;
      refresh.textContent = "تحديث الإحصاءات";
    }
  }

  form.addEventListener("submit", async e => {
    e.preventDefault();
    error.textContent = "";
    const password = document.querySelector("#adminPassword").value;
    try {
      const r = await fetch("/api/admin-login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ password })
      });
      if (!r.ok) {
        error.textContent = r.status === 401 ? "كلمة المرور غير صحيحة." : "تعذر تسجيل الدخول. تحققي من إعدادات أسرار الإدارة.";
        return;
      }
      document.querySelector("#adminPassword").value = "";
      await load();
    } catch {
      error.textContent = "تعذر الاتصال بالخادم. تحققي من اتصال الإنترنت ثم أعيدي المحاولة.";
    }
  });

  refresh.addEventListener("click", () => load().catch(e => { status.textContent = e.message; }));
  reset.addEventListener("click", async () => {
    if (!confirm("هل أنت متأكدة من حذف جميع سجلات الإحصاءات وإعادتها إلى الصفر؟ لا يمكن التراجع عن هذه العملية.")) return;
    reset.disabled = true;
    reset.textContent = "جارٍ تصفير الإحصاءات…";
    status.textContent = "يجري حذف السجلات القديمة";
    try {
      const r = await fetch("/api/admin-reset", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" } });
      if (r.status === 401) throw new Error("انتهت جلسة الإدارة. سجّلي الدخول مجددًا.");
      if (!r.ok) throw new Error("تعذر تصفير الإحصاءات. حاولي مرة أخرى.");
      const result = await r.json();
      status.textContent = "تم حذف " + fmt(result.deleted) + " سجل. أصبحت الإحصاءات صفرًا.";
      await load();
      status.textContent = "تم تصفير الإحصاءات بنجاح. " + status.textContent;
    } catch (e) { status.textContent = e.message; }
    finally { reset.disabled = false; reset.textContent = "إعادة الإحصاءات إلى الصفر"; }
  });

  logout.addEventListener("click", async () => {
    await fetch("/api/admin-logout", { method: "POST", credentials: "same-origin" });
    panel.hidden = true;
    login.hidden = false;
    status.textContent = "";
  });

  load().catch(e => {
    login.hidden = false;
    panel.hidden = true;
    error.textContent = e.message;
  });
})();