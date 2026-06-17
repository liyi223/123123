(function () {
  "use strict";

  const STORAGE_KEY = "jifeng_course_record_v1";
  const ADMIN_HASH = "47476697108fce37d5b881acd57dcd6b5a8af660b2e0fea3e91f4687301e06bc";
  const RETENTION_DAYS = 500;
  const TERM_LABELS = {
    spring: "春季学期",
    summer: "暑假",
    autumn: "秋季学期",
    winter: "寒假",
  };
  const TERM_SLOTS = [
    { value: "fri-night", label: "周五晚上 7:00-9:00" },
    { value: "sat-morning", label: "周六早上 10:00-12:00" },
    { value: "sat-night", label: "周六晚上 7:00-9:00" },
    { value: "sun-morning", label: "周日早上 10:00-12:00" },
  ];

  const defaultState = {
    people: [],
    courses: [
      { id: uid(), name: "一期", price: 800, lessons: 20, gifts: "不送东西" },
      { id: uid(), name: "一期", price: 1200, lessons: 30, gifts: "送T恤或拍子" },
      { id: uid(), name: "半年", price: 2000, lessons: 50, gifts: "送T恤、拍子" },
      { id: uid(), name: "全年", price: 4000, lessons: 100, gifts: "送T恤、拍子、鞋" },
    ],
    attendance: [],
    proofs: [],
  };

  let state = loadState();
  let isAdmin = false;

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));

  const els = {
    adminState: $("#adminState"),
    unlockBtn: $("#unlockBtn"),
    adminDialog: $("#adminDialog"),
    adminForm: $("#adminForm"),
    adminPassword: $("#adminPassword"),
    adminError: $("#adminError"),
    toast: $("#toast"),
    addPersonBtn: $("#addPersonBtn"),
    personDialog: $("#personDialog"),
    personForm: $("#personForm"),
    personModalTitle: $("#personModalTitle"),
    personId: $("#personId"),
    personType: $("#personType"),
    personName: $("#personName"),
    personPhone: $("#personPhone"),
    personCourse: $("#personCourse"),
    personExtraLessons: $("#personExtraLessons"),
    courseSelectWrap: $("#courseSelectWrap"),
    extraLessonsWrap: $("#extraLessonsWrap"),
    personRemark: $("#personRemark"),
    addCourseBtn: $("#addCourseBtn"),
    courseDialog: $("#courseDialog"),
    courseForm: $("#courseForm"),
    courseModalTitle: $("#courseModalTitle"),
    courseId: $("#courseId"),
    courseName: $("#courseName"),
    coursePrice: $("#coursePrice"),
    courseLessons: $("#courseLessons"),
    courseGifts: $("#courseGifts"),
    dailyDate: $("#dailyDate"),
    proofDate: $("#proofDate"),
    termSelect: $("#termSelect"),
    slotSelect: $("#slotSelect"),
    slotWrap: $("#slotWrap"),
    proofPhotos: $("#proofPhotos"),
    saveProofBtn: $("#saveProofBtn"),
    proofHelp: $("#proofHelp"),
    statsSearch: $("#statsSearch"),
  };

  function uid() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function today() {
    return new Date().toISOString().slice(0, 10);
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(defaultState);
      const parsed = JSON.parse(raw);
      return {
        people: Array.isArray(parsed.people) ? parsed.people : [],
        courses: Array.isArray(parsed.courses) && parsed.courses.length ? parsed.courses : structuredClone(defaultState.courses),
        attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
        proofs: Array.isArray(parsed.proofs) ? parsed.proofs : [],
      };
    } catch {
      return structuredClone(defaultState);
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    render();
  }

  function cleanupProofs() {
    const cutoff = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
    const before = state.proofs.length;
    state.proofs = state.proofs.filter((proof) => {
      const stamp = new Date(proof.createdAt || proof.date).getTime();
      return Number.isFinite(stamp) && stamp >= cutoff;
    });
    if (state.proofs.length !== before) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }
  }

  async function sha256(text) {
    const buffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buffer))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  }

  function toast(message) {
    els.toast.textContent = message;
    els.toast.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => els.toast.classList.remove("show"), 1800);
  }

  function requireAdmin() {
    if (isAdmin) return true;
    openDialog(els.adminDialog);
    toast("请先输入管理口令");
    return false;
  }

  function openDialog(dialog) {
    if (typeof dialog.showModal === "function") {
      dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
  }

  function closeDialog(dialog) {
    if (typeof dialog.close === "function") {
      dialog.close();
    } else {
      dialog.removeAttribute("open");
    }
  }

  function setAdminState(unlocked) {
    isAdmin = unlocked;
    document.body.classList.toggle("locked", !isAdmin);
    els.adminState.textContent = isAdmin ? "已解锁管理" : "未解锁管理";
    els.adminState.classList.toggle("unlocked", isAdmin);
    els.unlockBtn.textContent = isAdmin ? "管理已解锁" : "管理解锁";
    $$(".admin-only").forEach((node) => {
      node.disabled = !isAdmin;
      node.title = isAdmin ? "" : "需要管理口令";
    });
  }

  function getCourse(courseId) {
    return state.courses.find((course) => course.id === courseId);
  }

  function getPerson(personId) {
    return state.people.find((person) => person.id === personId);
  }

  function personTotalLessons(person) {
    const course = getCourse(person.courseId);
    return (Number(course?.lessons) || 0) + (Number(person.extraLessons) || 0);
  }

  function personAttendances(personId) {
    return state.attendance
      .filter((item) => item.personId === personId)
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  function proofCountByDate(date) {
    return state.proofs
      .filter((proof) => proof.date === date)
      .reduce((sum, proof) => sum + (proof.photos?.length || 0), 0);
  }

  function render() {
    renderMetrics();
    renderPeople();
    renderCourses();
    renderDaily();
    renderStats();
    renderProofControls();
    renderProofs();
    setAdminState(isAdmin);
  }

  function renderMetrics() {
    const todaysAttendance = state.attendance.filter((item) => item.date === today()).length;
    $("#metricStudents").textContent = state.people.filter((person) => person.type === "student").length;
    $("#metricCoaches").textContent = state.people.filter((person) => person.type === "coach").length;
    $("#metricToday").textContent = todaysAttendance;
    $("#metricProofs").textContent = state.proofs.length;
  }

  function renderPeople() {
    const students = state.people.filter((person) => person.type === "student");
    const coaches = state.people.filter((person) => person.type === "coach");
    $("#studentCount").textContent = `${students.length}人`;
    $("#coachCount").textContent = `${coaches.length}人`;
    $("#studentList").innerHTML = students.map(renderPersonRow).join("");
    $("#coachList").innerHTML = coaches.map(renderPersonRow).join("");
    renderCourseOptions();
  }

  function renderPersonRow(person) {
    const course = getCourse(person.courseId);
    const used = personAttendances(person.id).length;
    const total = person.type === "student" ? personTotalLessons(person) : 0;
    const progress = total ? Math.min(100, Math.round((used / total) * 100)) : 0;
    const courseText =
      person.type === "student"
        ? `<span class="badge">${escapeHtml(course?.name || "未选课程")}</span><span>已上 ${used}/${total || 0} 节</span>`
        : `<span class="badge green">教练</span><span>授课 ${used} 次</span>`;
    const progressHtml =
      person.type === "student"
        ? `<div class="progress" aria-label="课程完成度"><span style="width:${progress}%"></span></div>`
        : "";
    return `
      <article class="person-row">
        <div class="person-main">
          <div>
            <div class="person-name">${escapeHtml(person.name)}</div>
            <div class="meta">
              <span>${person.type === "student" ? "学员" : "教练"}</span>
              ${person.phone ? `<span>${escapeHtml(person.phone)}</span>` : ""}
              ${courseText}
            </div>
            ${person.remark ? `<p class="person-remark">${escapeHtml(person.remark)}</p>` : ""}
            ${progressHtml}
          </div>
        </div>
        <div class="row-actions">
          <button class="ghost-btn admin-only" data-action="edit-person" data-id="${person.id}" type="button">编辑</button>
          <button class="danger-btn admin-only" data-action="delete-person" data-id="${person.id}" type="button">删除</button>
        </div>
      </article>
    `;
  }

  function renderCourses() {
    $("#courseList").innerHTML = state.courses
      .map(
        (course) => `
          <article class="course-card">
            <div class="course-main">
              <div>
                <div class="course-name">${escapeHtml(course.name)}</div>
                <span class="badge">￥${Number(course.price) || 0}</span>
              </div>
              <strong>${Number(course.lessons) || 0}节</strong>
            </div>
            <p>${escapeHtml(course.gifts || "暂无赠送说明")}</p>
            <div class="row-actions">
              <button class="ghost-btn admin-only" data-action="edit-course" data-id="${course.id}" type="button">编辑</button>
              <button class="danger-btn admin-only" data-action="delete-course" data-id="${course.id}" type="button">删除</button>
            </div>
          </article>
        `,
      )
      .join("");
  }

  function renderCourseOptions(selectedId = "") {
    const options = state.courses
      .map((course) => {
        const label = `${course.name}：${course.price}元 / ${course.lessons}节`;
        return `<option value="${course.id}" ${course.id === selectedId ? "selected" : ""}>${escapeHtml(label)}</option>`;
      })
      .join("");
    els.personCourse.innerHTML = `<option value="">未选择课程</option>${options}`;
  }

  function renderDaily() {
    const date = els.dailyDate.value || today();
    const students = state.people.filter((person) => person.type === "student");
    const coaches = state.people.filter((person) => person.type === "coach");
    const signedStudents = state.attendance.filter((item) => item.date === date && item.type === "student").length;
    const signedCoaches = state.attendance.filter((item) => item.date === date && item.type === "coach").length;
    $("#studentSignedCount").textContent = `${signedStudents}次`;
    $("#coachSignedCount").textContent = `${signedCoaches}次`;
    $("#dailyStudents").innerHTML = students.map((person) => renderDailyRow(person, date)).join("");
    $("#dailyCoaches").innerHTML = coaches.map((person) => renderDailyRow(person, date)).join("");
  }

  function renderDailyRow(person, date) {
    const signed = state.attendance.some((item) => item.date === date && item.personId === person.id);
    const count = personAttendances(person.id).length;
    return `
      <article class="daily-row">
        <div class="daily-main">
          <div>
            <div class="person-name">${escapeHtml(person.name)}</div>
            <div class="meta">
              <span>${person.type === "student" ? "累计学习" : "累计授课"} ${count} 次</span>
              ${person.phone ? `<span>${escapeHtml(person.phone)}</span>` : ""}
              <span class="badge ${signed ? "green" : ""}">${signed ? "已签到" : "未签到"}</span>
            </div>
          </div>
          <button
            class="${signed ? "danger-btn" : "primary-btn"} admin-only"
            data-action="${signed ? "cancel-sign" : "sign"}"
            data-id="${person.id}"
            type="button"
          >${signed ? "取消签到" : "签到"}</button>
        </div>
      </article>
    `;
  }

  function renderStats() {
    const keyword = (els.statsSearch.value || "").trim().toLowerCase();
    const people = state.people.filter((person) => {
      const text = `${person.name} ${person.phone || ""} ${person.remark || ""}`.toLowerCase();
      return !keyword || text.includes(keyword);
    });
    $("#statsResults").innerHTML = people.length
      ? people.map(renderStatCard).join("")
      : `<div class="empty-note">没有找到相关人员</div>`;
  }

  function renderStatCard(person) {
    const list = personAttendances(person.id);
    const course = getCourse(person.courseId);
    const total = person.type === "student" ? personTotalLessons(person) : 0;
    const used = list.length;
    const percent = total ? Math.min(100, Math.round((used / total) * 100)) : 0;
    const title = person.type === "student" ? "学习次数" : "授课次数";
    const history = list.length
      ? list
          .map((item) => {
            const count = proofCountByDate(item.date);
            return `
              <div class="history-item">
                <span>${escapeHtml(item.date)}</span>
                <span>${count ? `当天凭证 ${count} 张` : "暂无照片凭证"}</span>
              </div>
            `;
          })
          .join("")
      : `<div class="history-item"><span>暂无签到日期</span><span>暂无凭证</span></div>`;
    const studentExtra =
      person.type === "student"
        ? `
          <div class="progress"><span style="width:${percent}%"></span></div>
          <div class="meta">
            <span>${escapeHtml(course?.name || "未选课程")}</span>
            <span>总课时 ${total} 节</span>
            <span>完成度 ${percent}%</span>
          </div>
        `
        : `<div class="meta"><span>教练授课次数按每日签到累计</span></div>`;
    return `
      <article class="stat-card">
        <div class="stat-head">
          <div>
            <h3>${escapeHtml(person.name)}</h3>
            <div class="meta">
              <span>${person.type === "student" ? "学员" : "教练"}</span>
              ${person.phone ? `<span>${escapeHtml(person.phone)}</span>` : ""}
            </div>
            ${studentExtra}
          </div>
          <div class="stat-number">
            <strong>${used}</strong>
            <span>${title}</span>
          </div>
        </div>
        <div class="history-list">${history}</div>
      </article>
    `;
  }

  function renderProofControls() {
    const term = els.termSelect.value;
    const fixedSlots = term === "spring" || term === "autumn";
    const currentSlot = els.slotSelect.value;
    els.slotWrap.style.display = fixedSlots ? "grid" : "none";
    els.slotSelect.innerHTML = TERM_SLOTS.map((slot) => `<option value="${slot.value}">${slot.label}</option>`).join("");
    if (currentSlot) els.slotSelect.value = currentSlot;
    els.proofHelp.textContent = fixedSlots
      ? "春季、秋季每周四节课，每节课最多上传3张照片。"
      : "暑假、寒假按每天保存授课凭证，每天最多上传3张照片。";
  }

  function renderProofs() {
    const term = els.termSelect.value;
    const date = els.proofDate.value || today();
    const fixedSlots = term === "spring" || term === "autumn";
    const slot = fixedSlots ? els.slotSelect.value : "daily";
    const proofs = state.proofs
      .filter((proof) => proof.term === term && proof.date === date && (!fixedSlots || proof.slot === slot))
      .sort((a, b) => (b.updatedAt || b.createdAt || "").localeCompare(a.updatedAt || a.createdAt || ""));
    $("#proofList").innerHTML = proofs.length
      ? proofs.map(renderProofCard).join("")
      : `<div class="empty-note">当前日期暂无签到凭证</div>`;
  }

  function renderProofCard(proof) {
    const slotLabel = proof.slot === "daily" ? "每日凭证" : TERM_SLOTS.find((slot) => slot.value === proof.slot)?.label || proof.slot;
    const photos = (proof.photos || [])
      .map((src, index) => `<img src="${src}" alt="授课凭证照片 ${index + 1}" />`)
      .join("");
    return `
      <article class="proof-card">
        <div class="proof-card-head">
          <div>
            <strong>${TERM_LABELS[proof.term]} · ${escapeHtml(proof.date)}</strong>
            <div class="meta"><span>${escapeHtml(slotLabel)}</span><span>${proof.photos?.length || 0} 张照片</span></div>
          </div>
          <button class="danger-btn admin-only" data-action="delete-proof" data-id="${proof.id}" type="button">删除</button>
        </div>
        <div class="photo-grid">${photos}</div>
      </article>
    `;
  }

  function openPersonForm(person = null) {
    if (!requireAdmin()) return;
    els.personForm.reset();
    els.personId.value = person?.id || "";
    els.personModalTitle.textContent = person ? "编辑人员" : "新增人员";
    els.personType.value = person?.type || "student";
    els.personName.value = person?.name || "";
    els.personPhone.value = person?.phone || "";
    els.personRemark.value = person?.remark || "";
    els.personExtraLessons.value = Number(person?.extraLessons) || 0;
    renderCourseOptions(person?.courseId || "");
    togglePersonCourseFields();
    openDialog(els.personDialog);
  }

  function openCourseForm(course = null) {
    if (!requireAdmin()) return;
    els.courseForm.reset();
    els.courseId.value = course?.id || "";
    els.courseModalTitle.textContent = course ? "编辑课程" : "新增课程";
    els.courseName.value = course?.name || "";
    els.coursePrice.value = Number(course?.price) || "";
    els.courseLessons.value = Number(course?.lessons) || "";
    els.courseGifts.value = course?.gifts || "";
    openDialog(els.courseDialog);
  }

  function togglePersonCourseFields() {
    const isStudent = els.personType.value === "student";
    els.courseSelectWrap.style.display = isStudent ? "grid" : "none";
    els.extraLessonsWrap.style.display = isStudent ? "grid" : "none";
  }

  function signPerson(personId) {
    if (!requireAdmin()) return;
    const person = getPerson(personId);
    const date = els.dailyDate.value || today();
    if (!person) return;
    const exists = state.attendance.some((item) => item.date === date && item.personId === personId);
    if (exists) {
      toast("当天已经签到");
      return;
    }
    state.attendance.push({
      id: uid(),
      date,
      personId,
      type: person.type,
      courseId: person.courseId || "",
      createdAt: new Date().toISOString(),
    });
    saveState();
    toast("签到成功");
  }

  function cancelSign(personId) {
    if (!requireAdmin()) return;
    const date = els.dailyDate.value || today();
    state.attendance = state.attendance.filter((item) => !(item.date === date && item.personId === personId));
    saveState();
    toast("已取消签到");
  }

  async function resizeImage(file) {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = dataUrl;
    });
    const maxSide = 1280;
    const ratio = Math.min(1, maxSide / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * ratio);
    canvas.height = Math.round(img.height * ratio);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  }

  async function saveProof() {
    if (!requireAdmin()) return;
    const files = Array.from(els.proofPhotos.files || []);
    if (!files.length) {
      toast("请先选择照片");
      return;
    }
    if (files.length > 3) {
      toast("单次最多上传3张照片");
      return;
    }
    els.saveProofBtn.disabled = true;
    els.saveProofBtn.textContent = "保存中...";
    try {
      const term = els.termSelect.value;
      const fixedSlots = term === "spring" || term === "autumn";
      const photos = [];
      for (const file of files) {
        photos.push(await resizeImage(file));
      }
      const date = els.proofDate.value || today();
      const slot = fixedSlots ? els.slotSelect.value : "daily";
      const existing = state.proofs.find((proof) => proof.term === term && proof.date === date && proof.slot === slot);
      if (existing) {
        existing.photos = photos;
        existing.updatedAt = new Date().toISOString();
      } else {
        state.proofs.push({
          id: uid(),
          term,
          date,
          slot,
          photos,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }
      els.proofPhotos.value = "";
      saveState();
      toast(existing ? "凭证已更新" : "凭证已保存");
    } catch {
      toast("照片保存失败，请换小一点的图片");
    } finally {
      els.saveProofBtn.textContent = "保存凭证";
      els.saveProofBtn.disabled = !isAdmin;
    }
  }

  function handleAction(event) {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const { action, id } = button.dataset;
    if (button.classList.contains("admin-only") && !requireAdmin()) return;

    if (action === "edit-person") openPersonForm(getPerson(id));
    if (action === "delete-person" && confirm("确定删除这条人员信息吗？相关签到记录也会删除。")) {
      state.people = state.people.filter((person) => person.id !== id);
      state.attendance = state.attendance.filter((item) => item.personId !== id);
      saveState();
      toast("人员已删除");
    }
    if (action === "edit-course") openCourseForm(getCourse(id));
    if (action === "delete-course" && confirm("确定删除这个课程栏目吗？已选择该课程的学员会变为未选课程。")) {
      state.courses = state.courses.filter((course) => course.id !== id);
      state.people = state.people.map((person) => (person.courseId === id ? { ...person, courseId: "" } : person));
      saveState();
      toast("课程已删除");
    }
    if (action === "sign") signPerson(id);
    if (action === "cancel-sign") cancelSign(id);
    if (action === "delete-proof" && confirm("确定删除这条签到凭证吗？")) {
      state.proofs = state.proofs.filter((proof) => proof.id !== id);
      saveState();
      toast("凭证已删除");
    }
  }

  function bindEvents() {
    $$(".tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        $$(".tab").forEach((item) => item.classList.remove("active"));
        $$(".panel").forEach((panel) => panel.classList.remove("active-panel"));
        tab.classList.add("active");
        $(`#${tab.dataset.tab}`).classList.add("active-panel");
      });
    });

    document.addEventListener("click", handleAction);
    $$(".dialog-close").forEach((button) => {
      button.addEventListener("click", () => closeDialog(button.closest("dialog")));
    });
    els.unlockBtn.addEventListener("click", () => {
      if (isAdmin) {
        setAdminState(false);
        toast("已退出管理");
        return;
      }
      openDialog(els.adminDialog);
    });
    els.addPersonBtn.addEventListener("click", () => openPersonForm());
    els.addCourseBtn.addEventListener("click", () => openCourseForm());
    els.personType.addEventListener("change", togglePersonCourseFields);
    els.dailyDate.addEventListener("change", renderDaily);
    els.statsSearch.addEventListener("input", renderStats);
    els.termSelect.addEventListener("change", render);
    els.proofDate.addEventListener("change", renderProofs);
    els.slotSelect.addEventListener("change", renderProofs);
    els.saveProofBtn.addEventListener("click", saveProof);

    els.adminForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      els.adminError.textContent = "";
      const value = els.adminPassword.value.trim();
      const hash = await sha256(value);
      if (hash === ADMIN_HASH) {
        els.adminPassword.value = "";
        setAdminState(true);
        closeDialog(els.adminDialog);
        toast("管理已解锁");
      } else {
        els.adminError.textContent = "管理口令不正确";
      }
    });

    els.personForm.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!requireAdmin()) return;
      const id = els.personId.value || uid();
      const type = els.personType.value;
      const person = {
        id,
        type,
        name: els.personName.value.trim(),
        phone: els.personPhone.value.trim(),
        courseId: type === "student" ? els.personCourse.value : "",
        extraLessons: type === "student" ? Number(els.personExtraLessons.value) || 0 : 0,
        remark: els.personRemark.value.trim(),
        updatedAt: new Date().toISOString(),
      };
      if (!person.name) {
        toast("请填写姓名");
        return;
      }
      const exists = state.people.some((item) => item.id === id);
      state.people = exists ? state.people.map((item) => (item.id === id ? person : item)) : [person, ...state.people];
      saveState();
      closeDialog(els.personDialog);
      toast(exists ? "人员已更新" : "人员已新增");
    });

    els.courseForm.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!requireAdmin()) return;
      const id = els.courseId.value || uid();
      const course = {
        id,
        name: els.courseName.value.trim(),
        price: Number(els.coursePrice.value) || 0,
        lessons: Number(els.courseLessons.value) || 0,
        gifts: els.courseGifts.value.trim(),
        updatedAt: new Date().toISOString(),
      };
      if (!course.name) {
        toast("请填写课程名称");
        return;
      }
      const exists = state.courses.some((item) => item.id === id);
      state.courses = exists ? state.courses.map((item) => (item.id === id ? course : item)) : [course, ...state.courses];
      saveState();
      closeDialog(els.courseDialog);
      toast(exists ? "课程已更新" : "课程已新增");
    });
  }

  els.dailyDate.value = today();
  els.proofDate.value = today();
  cleanupProofs();
  bindEvents();
  render();
})();
