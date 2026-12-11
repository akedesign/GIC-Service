(() => {
  'use strict';
  const model = window.GicWorkQueueModel, P = window.GicPermissions;
  const element = (tag, value, cls) => {
    const node = document.createElement(tag);
    if (value != null) node.textContent = value;
    if (cls) node.className = cls;
    return node;
  };
  const dashboard = document.querySelector('#dashboard-content');
  const progress = document.querySelector('#job-progress-content');

  function panel(title, manager) {
    const section = element('section', null, 'work-queue');
    const header = element('header'), heading = element('h2', title), count = element('span', '…', 'wq-count');
    const body = element('div'), message = element('p', '', 'wq-message');
    heading.append(count);
    header.append(heading);
    section.append(header, body, message);
    message.setAttribute('role', 'status');
    if (manager) progress.querySelector('.jp-summary').after(section);
    else dashboard.querySelector('.welcome').after(section);
    section.hidden = true;
    return {section, header, body, count, message};
  }
  const personal = panel('งานที่รอฉันทำ', false);
  personal.section.classList.add('wq-personal');
  personal.body.className = 'wq-personal-list';
  personal.body.id = 'wq-personal-list';
  const personalLimit = 4;
  const expand = element('button', '', 'wq-expand');
  expand.type = 'button';
  expand.hidden = true;
  expand.setAttribute('aria-controls',personal.body.id);
  expand.setAttribute('aria-expanded','false');
  personal.header.append(expand);
  function togglePersonal(expanded) {
    expand.setAttribute('aria-expanded',String(expanded));
    personal.body.classList.toggle('is-expanded',expanded);
    expand.textContent = expanded ? 'แสดงน้อยลง' : 'ดูเพิ่มอีก ' + (personal.body.childElementCount - personalLimit) + ' งาน';
  }
  expand.onclick = () => togglePersonal(expand.getAttribute('aria-expanded') !== 'true');
  const team = panel('งานที่รอดำเนินการ', true);
  const sort = element('select');
  sort.setAttribute('aria-label', 'เรียงงานที่รอดำเนินการ');
  sort.add(new Option('รอนานที่สุดก่อน', 'oldest'));
  sort.add(new Option('ใกล้กำหนดส่งก่อน', 'due'));
  team.header.append(sort);
  let sequence = 0, page = 1, teamTasks = [];
  const normalized = name => (window.GicAuditPeople?.fullName(name) || String(name || '')).normalize('NFC').trim().toLowerCase();
  function mine(task, actor) {
    if (!P.can(P.moduleForPage(task.entry), 'view', task.record, task.job)) return false;
    if (task.sign) return task.sign.recipient === GicSigning.user();
    if (task.correction) return task.accountId === actor.id;
    if (task.entry === 'audit-plan') return P.canReviewPlan(task.record, task.job);
    if (task.pool) return false;
    if (!P.can(P.moduleForPage(task.entry), 'edit', task.record, task.job)) return false;
    if (task.accountId) return task.accountId === actor.id;
    if (!task.owner) return false;
    const owner = normalized(task.owner);
    const matches = GicAccounts.auditContacts().filter(p => normalized(p.name) === owner);
    if (matches.length) return matches.length === 1 && matches[0].id === actor.id;
    return [actor.auditName, actor.username].some(n => n && normalized(n) === owner);
  }

  function canViewTeam(actor,record,job) {
    return ['Admin','Manager'].includes(actor?.role) && P.can('progress','view',record,job);
  }

  async function openTask(task, manager) {
    const view = manager ? team : personal;
    try {
      const all = await GicSigning.all(), actor = GicAccounts.current();
      const live = model.collect(all).find(t => t.key === task.key && t.record.id === task.record.id &&
        t.slot === task.slot && t.number === task.number && t.entry === task.entry);
      if (!live || !actor || !(manager ? canViewTeam(actor,live.record,live.job) : mine(live,actor))) {
        await refresh();
        view.message.textContent = 'รายการงานเปลี่ยนแล้ว กรุณาตรวจสอบรายการล่าสุด';
        return;
      }
      if (manager && !P.can(P.moduleForPage(live.entry),'view',live.record,live.job)) {
        view.message.textContent = 'คุณไม่มีสิทธิ์เปิดรายละเอียดของงานนี้';
        return;
      }
      if (live.sign && live.sign.recipient === GicSigning.user()) {
        await GicNotifications.open({...live.sign, requestId:live.record.id});
      } else if (!live.job) location.assign('review.html?id=' + encodeURIComponent(live.record.id));
      else if (live.entry === 'status:certificates' || live.entry === 'status:schedule') window.showPage(live.entry);
      else if (live.entry === 'Audit Job') await window.openAuditJob(live.record.id,live.slot);
      else {
        const prior = window.auditPackEntry;
        window.auditPackEntry = live.entry;
        if (!await window.openAuditPack(live.record.id,live.slot,live.tab)) {
          window.auditPackEntry = prior;
          throw Error(document.getElementById('audit-pack-message').textContent || 'เปิดเอกสารไม่สำเร็จ');
        }
      }
    } catch (err) { view.message.textContent = err.message; }
  }
  function openButton(task, manager) {
    const button = element('button', manager ? task.number : 'เปิดเอกสาร', manager ? 'wq-link' : 'wq-open');
    button.type = 'button';
    if (manager) button.title = task.number;
    button.setAttribute('aria-label', 'เปิด ' + task.title + ' ' + task.number);
    button.onclick = () => openTask(task, manager);
    return button;
  }
  function paintPersonal(tasks) {
    personal.body.replaceChildren();
    personal.count.textContent = tasks.length;
    personal.message.textContent = tasks.length ? '' : 'ตอนนี้ไม่มีงานที่รอคุณดำเนินการ';
    for (const group of ['ส่งกลับให้แก้ไข','รอทวนสอบ','งานที่รับผิดชอบ']) {
      const items = tasks.filter(t => t.group === group).sort(model.oldest);
      for (const task of items) {
        const row = element('div',null,'wq-item');
        if (personal.body.childElementCount >= personalLimit) row.classList.add('wq-extra');
        const info = element('div',null,'wq-item-info');
        const heading = element('div',null,'wq-item-heading');
        const tag = element('span',group,'wq-tag');
        tag.dataset.tone = group === 'ส่งกลับให้แก้ไข' ? 'returned' : group === 'รอทวนสอบ' ? 'review' : 'assigned';
        heading.append(tag,element('strong',task.title));
        info.append(heading,element('small',[task.number,task.company].filter(Boolean).join(' · ')));
        if (task.pool) info.append(element('small','คิวกลาง · ' + task.pool));
        row.append(info,openButton(task,false));
        if (task.note) row.append(element('span',task.note,'wq-item-note'));
        personal.body.append(row);
      }
    }
    expand.hidden = tasks.length <= personalLimit;
    togglePersonal(!expand.hidden && expand.getAttribute('aria-expanded') === 'true');
  }
  function paintTeam() {
    team.body.replaceChildren();
    team.count.textContent = teamTasks.length;
    team.message.textContent = teamTasks.length ? '' : 'ยังไม่มีงานค้าง';
    if (!teamTasks.length) return;
    const ordered = teamTasks.slice().sort((a,b) => {
      if (sort.value === 'due') {
        const delta = (a.deadline ?? Infinity) - (b.deadline ?? Infinity);
        if (delta) return delta;
      }
      return model.oldest(a,b);
    });
    const result = GicJobProgress.paginate(ordered,page);
    page = result.page;
    const scroll = element('div',null,'wq-scroll'), table = element('table');
    table.setAttribute('aria-label','งานที่รอดำเนินการ');
    const columns = [
      ['job','เลขงาน'], ['company','บริษัท'], ['stage','ขั้นตอนปัจจุบัน'],
      ['owner','รอที่ใคร'], ['age','รอมาแล้ว'], ['due','กำหนดส่ง']
    ];
    const group = element('colgroup');
    table.append(group);
    const head = table.createTHead().insertRow();
    for (const [key,title] of columns) {
      group.append(element('col',null,'wq-col-' + key));
      const cell = element('th',title);
      cell.scope = 'col';
      head.append(cell);
    }
    const body = table.createTBody();
    const accounts = P.can('users','view') ? GicAccounts.list() : GicAccounts.auditContacts();
    for (const task of result.items) {
      const row = body.insertRow(), identity = row.insertCell();
      identity.append(openButton(task,true));
      const company = element('span',task.company || '—','wq-company');
      company.title = company.textContent;
      row.insertCell().append(company);
      row.insertCell().textContent = task.title;
      const account = task.accountId && accounts.find(a => a.id === task.accountId);
      row.insertCell().textContent = account?.auditName || account?.username || account?.name || task.owner || task.pool || 'ยังไม่ระบุ';
      const days = model.waitDays(task);
      row.insertCell().textContent = days == null ? '—' : days + ' วัน';
      const due = row.insertCell();
      if (task.deadline == null) due.textContent = '—';
      else {
        const remaining = task.deadline - model.dayNumber(Date.now());
        const label = remaining < 0 ? 'เกิน ' + (-remaining) + ' วัน' : remaining === 0 ? 'วันนี้' : remaining === 1 ? 'พรุ่งนี้' : 'อีก ' + remaining + ' วัน';
        due.append(element('span',label,remaining < 0 ? 'wq-overdue' : 'wq-due'));
      }
    }
    scroll.append(table); team.body.append(scroll);
    if (result.pages > 1) {
      const nav = element('nav'); nav.setAttribute('aria-label','หน้างานที่รอดำเนินการ');
      for (const [title,delta] of [['ก่อนหน้า',-1],['ถัดไป',1]]) {
        const button = element('button',title);
        button.type = 'button'; button.disabled = page + delta < 1 || page + delta > result.pages;
        button.onclick = () => {page += delta; paintTeam();};
        if (delta === 1) nav.append(element('span',page + ' / ' + result.pages));
        nav.append(button);
      }
      team.body.append(nav);
    }
  }
  async function refresh() {
    const turn = ++sequence, actor = GicAccounts.current();
    personal.section.hidden = !actor || dashboard.hidden;
    team.section.hidden = progress.hidden || !canViewTeam(actor);
    if (team.section.hidden) {teamTasks = [];team.body.replaceChildren();}
    const view = !personal.section.hidden ? personal : !team.section.hidden ? team : null;
    if (!view) return;
    try {
      const tasks = model.collect(await GicSigning.all());
      if (turn !== sequence || actor.id !== GicAccounts.current()?.id) return;
      if (view === personal) paintPersonal(tasks.filter(task => mine(task,actor)));
      else {teamTasks = tasks.filter(t => P.can('progress','view',t.record,t.job)); paintTeam();}
    } catch (err) {
      if (turn !== sequence) return;
      if (view === personal) expand.hidden = true;
      teamTasks = []; view.body.replaceChildren(); view.count.textContent = '—';
      view.message.textContent = 'โหลดรายการงานไม่สำเร็จ · ' + err.message;
    }
  }
  sort.onchange = () => {page = 1;paintTeam();};
  const observer = new MutationObserver(refresh);
  for (const host of [dashboard,progress]) observer.observe(host,{attributes:true,attributeFilter:['hidden']});
  for (const name of ['gic-sign-change','gic-permissions-change','gic-account-ready','focus','storage']) window.addEventListener(name,refresh);
  setInterval(() => {if (!document.hidden) refresh();},60000);
  refresh();
})();
