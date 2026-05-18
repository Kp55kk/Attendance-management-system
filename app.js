// ===== State =====
let students = JSON.parse(localStorage.getItem('students') || '[]');
let records = JSON.parse(localStorage.getItem('records') || '[]');
let activities = JSON.parse(localStorage.getItem('activities') || '[]');
let editingId = null;
let attendanceState = {};

// ===== DOM Helpers =====
const $ = id => document.getElementById(id);
const today = () => new Date().toISOString().split('T')[0];
const save = () => { localStorage.setItem('students', JSON.stringify(students)); localStorage.setItem('records', JSON.stringify(records)); localStorage.setItem('activities', JSON.stringify(activities)); };

// ===== Init =====
document.addEventListener('DOMContentLoaded', () => {
    $('attendanceDate').value = today();
    $('dateDisplay').textContent = new Date().toLocaleDateString('en-US', { weekday:'long', year:'numeric', month:'long', day:'numeric' });
    setupNav(); setupModal(); setupAttendance(); setupRecords(); setupSearch();
    $('menuToggle').onclick = () => $('sidebar').classList.toggle('open');
    refreshAll();
});

// ===== Navigation =====
function setupNav() {
    document.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', e => {
            e.preventDefault();
            document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
            document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
            link.classList.add('active');
            $('page-' + link.dataset.page).classList.add('active');
            $('sidebar').classList.remove('open');
            if (link.dataset.page === 'dashboard') refreshDashboard();
            if (link.dataset.page === 'reports') refreshReports();
        });
    });
}

// ===== Toast =====
function toast(msg, type = 'success') {
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.innerHTML = `<i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'info-circle'}"></i> ${msg}`;
    $('toastContainer').appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, 3000);
}

function addActivity(text, color = 'blue') {
    activities.unshift({ text, color, time: new Date().toLocaleTimeString('en-US', { hour:'2-digit', minute:'2-digit' }) });
    if (activities.length > 20) activities.pop();
    save();
}

// ===== Modal =====
function setupModal() {
    $('addStudentBtn').onclick = () => openModal();
    $('modalClose').onclick = () => closeModal();
    $('cancelBtn').onclick = () => closeModal();
    $('modalOverlay').onclick = e => { if (e.target === $('modalOverlay')) closeModal(); };
    $('studentForm').onsubmit = e => { e.preventDefault(); saveStudent(); };
}

function openModal(id = null) {
    editingId = id;
    $('modalTitle').textContent = id ? 'Edit Student' : 'Add Student';
    $('saveStudentBtn').textContent = id ? 'Update' : 'Save Student';
    if (id) {
        const s = students.find(s => s.id === id);
        $('studentName').value = s.name; $('studentClass').value = s.class;
        $('studentRoll').value = s.roll; $('studentEmail').value = s.email || '';
    } else {
        $('studentForm').reset();
    }
    $('modalOverlay').classList.add('active');
}

function closeModal() { $('modalOverlay').classList.remove('active'); editingId = null; }

function saveStudent() {
    const data = { name: $('studentName').value.trim(), class: $('studentClass').value.trim(), roll: $('studentRoll').value.trim(), email: $('studentEmail').value.trim() };
    if (!data.name || !data.class || !data.roll) return toast('Fill all required fields', 'error');
    if (editingId) {
        const i = students.findIndex(s => s.id === editingId);
        students[i] = { ...students[i], ...data };
        addActivity(`Updated student: ${data.name}`, 'blue');
        toast('Student updated!');
    } else {
        students.push({ id: Date.now().toString(), ...data });
        addActivity(`Added student: ${data.name}`, 'green');
        toast('Student added!');
    }
    save(); closeModal(); refreshAll();
}

function deleteStudent(id) {
    const s = students.find(s => s.id === id);
    if (!confirm(`Delete ${s.name}?`)) return;
    students = students.filter(s => s.id !== id);
    records = records.filter(r => r.studentId !== id);
    addActivity(`Removed student: ${s.name}`, 'red');
    save(); toast('Student deleted!'); refreshAll();
}

// ===== Render Students Table =====
function renderStudents(list = students) {
    const tbody = $('studentsTableBody');
    $('noStudents').style.display = list.length ? 'none' : 'block';
    tbody.innerHTML = list.map(s => `<tr>
        <td style="color:var(--text-muted);font-size:0.8rem">${s.id.slice(-5)}</td>
        <td><strong>${s.name}</strong></td><td>${s.class}</td><td>${s.roll}</td>
        <td style="color:var(--text-muted)">${s.email || '—'}</td>
        <td><button class="btn-icon edit" onclick="openModal('${s.id}')"><i class="fas fa-pen"></i></button>
        <button class="btn-icon delete" onclick="deleteStudent('${s.id}')"><i class="fas fa-trash"></i></button></td>
    </tr>`).join('');
}

// ===== Attendance =====
function setupAttendance() {
    $('attendanceDate').onchange = () => renderAttendanceList();
    $('attendanceClass').onchange = () => renderAttendanceList();
    $('markAllPresent').onclick = () => { Object.keys(attendanceState).forEach(k => attendanceState[k] = 'present'); renderAttendanceList(); };
    $('saveAttendance').onclick = saveAttendanceData;
}

function renderAttendanceList() {
    const cls = $('attendanceClass').value;
    const date = $('attendanceDate').value;
    let list = cls === 'all' ? students : students.filter(s => s.class === cls);
    $('noAttendance').style.display = list.length ? 'none' : 'block';

    // Load existing records for this date
    list.forEach(s => {
        const existing = records.find(r => r.studentId === s.id && r.date === date);
        if (existing && !attendanceState[s.id]) attendanceState[s.id] = existing.status;
        if (!attendanceState[s.id]) attendanceState[s.id] = 'present';
    });

    $('attendanceList').innerHTML = list.map(s => {
        const st = attendanceState[s.id] || 'present';
        return `<div class="attendance-item">
            <div class="student-info"><div class="student-name">${s.name}</div><div class="student-detail">${s.class} · Roll ${s.roll}</div></div>
            <div class="status-toggle">
                <button class="status-btn present ${st==='present'?'active':''}" onclick="setStatus('${s.id}','present')">Present</button>
                <button class="status-btn absent ${st==='absent'?'active':''}" onclick="setStatus('${s.id}','absent')">Absent</button>
                <button class="status-btn late ${st==='late'?'active':''}" onclick="setStatus('${s.id}','late')">Late</button>
            </div></div>`;
    }).join('');
}

function setStatus(id, status) { attendanceState[id] = status; renderAttendanceList(); }

function saveAttendanceData() {
    if (!students.length) return toast('No students to mark', 'error');
    const date = $('attendanceDate').value;
    // Remove old records for this date
    records = records.filter(r => r.date !== date);
    students.forEach(s => {
        records.push({ studentId: s.id, studentName: s.name, class: s.class, date, status: attendanceState[s.id] || 'present' });
    });
    const p = Object.values(attendanceState).filter(v => v === 'present').length;
    addActivity(`Saved attendance for ${date}: ${p}/${students.length} present`, 'green');
    save(); toast('Attendance saved!'); refreshDashboard();
}

// ===== Records =====
function setupRecords() {
    $('recordFrom').value = today();
    $('recordTo').value = today();
    $('filterRecords').onclick = renderRecords;
}

function renderRecords() {
    const from = $('recordFrom').value, to = $('recordTo').value, cls = $('recordClass').value;
    let filtered = records.filter(r => r.date >= from && r.date <= to);
    if (cls !== 'all') filtered = filtered.filter(r => r.class === cls);
    filtered.sort((a, b) => b.date.localeCompare(a.date));
    $('noRecords').style.display = filtered.length ? 'none' : 'block';
    $('recordsTableBody').innerHTML = filtered.map(r => `<tr>
        <td>${r.date}</td><td>${r.studentName}</td><td>${r.class}</td>
        <td><span class="status-badge ${r.status}">${r.status.charAt(0).toUpperCase() + r.status.slice(1)}</span></td>
    </tr>`).join('');
}

// ===== Search =====
function setupSearch() {
    $('globalSearch').oninput = e => {
        const q = e.target.value.toLowerCase();
        if (!q) return renderStudents();
        renderStudents(students.filter(s => s.name.toLowerCase().includes(q) || s.class.toLowerCase().includes(q) || s.roll.includes(q)));
    };
}

// ===== Update Class Dropdowns =====
function updateClassDropdowns() {
    const classes = [...new Set(students.map(s => s.class))].sort();
    ['attendanceClass', 'recordClass'].forEach(id => {
        const el = $(id), val = el.value;
        el.innerHTML = '<option value="all">All Classes</option>' + classes.map(c => `<option value="${c}">${c}</option>`).join('');
        el.value = val || 'all';
    });
}

// ===== Dashboard =====
function refreshDashboard() {
    const d = today();
    const todayRecs = records.filter(r => r.date === d);
    const present = todayRecs.filter(r => r.status === 'present' || r.status === 'late').length;
    const absent = todayRecs.filter(r => r.status === 'absent').length;
    const rate = todayRecs.length ? Math.round((present / todayRecs.length) * 100) : 0;
    animateNum('totalStudents', students.length);
    animateNum('presentToday', present);
    animateNum('absentToday', absent);
    $('attendanceRate').textContent = rate + '%';

    // Activity
    $('activityList').innerHTML = activities.length ? activities.slice(0, 10).map(a =>
        `<div class="activity-item"><span class="activity-dot ${a.color}"></span><span>${a.text}</span><span class="activity-time">${a.time}</span></div>`
    ).join('') : '<p class="empty-state">No recent activity</p>';

    drawWeeklyChart();
}

function animateNum(id, target) {
    const el = $(id); let c = 0;
    const step = Math.max(1, Math.ceil(target / 20));
    const interval = setInterval(() => { c += step; if (c >= target) { c = target; clearInterval(interval); } el.textContent = c; }, 30);
}

// ===== Charts =====
function drawWeeklyChart() {
    const canvas = $('weeklyChart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = rect.width * 2; canvas.height = rect.height * 2;
    ctx.scale(2, 2);
    const w = rect.width, h = rect.height;
    ctx.clearRect(0, 0, w, h);

    // Get last 7 days data
    const days = [];
    for (let i = 6; i >= 0; i--) {
        const d = new Date(); d.setDate(d.getDate() - i);
        const ds = d.toISOString().split('T')[0];
        const dayRecs = records.filter(r => r.date === ds);
        const p = dayRecs.filter(r => r.status === 'present' || r.status === 'late').length;
        days.push({ label: d.toLocaleDateString('en-US', { weekday: 'short' }), present: p, total: dayRecs.length });
    }

    const maxVal = Math.max(students.length, ...days.map(d => d.total), 5);
    const pad = { top: 20, right: 20, bottom: 40, left: 45 };
    const cw = w - pad.left - pad.right, ch = h - pad.top - pad.bottom;
    const barW = cw / days.length * 0.5;

    // Grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
        const y = pad.top + (ch / 4) * i;
        ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(w - pad.right, y); ctx.stroke();
        ctx.fillStyle = '#64748b'; ctx.font = '11px Inter';
        ctx.fillText(Math.round(maxVal - (maxVal / 4) * i), 5, y + 4);
    }

    // Bars
    days.forEach((d, i) => {
        const x = pad.left + (cw / days.length) * i + (cw / days.length - barW) / 2;
        const bh = (d.present / maxVal) * ch;
        const y = pad.top + ch - bh;

        const grad = ctx.createLinearGradient(x, y, x, pad.top + ch);
        grad.addColorStop(0, '#818cf8'); grad.addColorStop(1, '#6366f1');
        ctx.fillStyle = grad;
        roundRect(ctx, x, y, barW, bh, 6);

        ctx.fillStyle = '#94a3b8'; ctx.font = '11px Inter'; ctx.textAlign = 'center';
        ctx.fillText(d.label, x + barW / 2, h - 12);
        if (d.present > 0) { ctx.fillStyle = '#f1f5f9'; ctx.font = 'bold 11px Inter'; ctx.fillText(d.present, x + barW / 2, y - 6); }
    });
}

function roundRect(ctx, x, y, w, h, r) {
    if (h <= 0) return;
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h); ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y); ctx.fill();
}

// ===== Reports =====
function refreshReports() {
    drawMonthlyChart(); drawClassChart(); renderTopAttendees(); renderLowAttendance();
}

function drawMonthlyChart() {
    const canvas = $('monthlyChart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = rect.width * 2; canvas.height = rect.height * 2;
    ctx.scale(2, 2);
    const w = rect.width, h = rect.height;
    ctx.clearRect(0, 0, w, h);

    // Last 30 days
    const data = [];
    for (let i = 29; i >= 0; i--) {
        const d = new Date(); d.setDate(d.getDate() - i);
        const ds = d.toISOString().split('T')[0];
        const dayRecs = records.filter(r => r.date === ds);
        const p = dayRecs.length ? (dayRecs.filter(r => r.status === 'present' || r.status === 'late').length / dayRecs.length) * 100 : null;
        data.push({ date: d.getDate(), value: p });
    }

    const pad = { top: 20, right: 20, bottom: 40, left: 45 };
    const cw = w - pad.left - pad.right, ch = h - pad.top - pad.bottom;
    const pts = data.filter(d => d.value !== null);

    // Grid
    ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
        const y = pad.top + (ch / 4) * i;
        ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(w - pad.right, y); ctx.stroke();
        ctx.fillStyle = '#64748b'; ctx.font = '11px Inter'; ctx.textAlign = 'right';
        ctx.fillText(Math.round(100 - 25 * i) + '%', pad.left - 8, y + 4);
    }

    if (pts.length < 2) { ctx.fillStyle = '#64748b'; ctx.font = '13px Inter'; ctx.textAlign = 'center'; ctx.fillText('Not enough data yet', w/2, h/2); return; }

    // Line
    ctx.beginPath(); ctx.strokeStyle = '#10b981'; ctx.lineWidth = 2.5;
    data.forEach((d, i) => {
        if (d.value === null) return;
        const x = pad.left + (i / 29) * cw, y = pad.top + ch - (d.value / 100) * ch;
        if (data.slice(0, i).every(p => p.value === null)) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Area fill
    const gradient = ctx.createLinearGradient(0, pad.top, 0, pad.top + ch);
    gradient.addColorStop(0, 'rgba(16,185,129,0.2)'); gradient.addColorStop(1, 'rgba(16,185,129,0)');
    ctx.lineTo(pad.left + cw, pad.top + ch); ctx.lineTo(pad.left, pad.top + ch);
    ctx.fillStyle = gradient; ctx.fill();

    // X labels
    ctx.fillStyle = '#64748b'; ctx.font = '10px Inter'; ctx.textAlign = 'center';
    data.forEach((d, i) => { if (i % 5 === 0) ctx.fillText(d.date, pad.left + (i / 29) * cw, h - 12); });
}

function drawClassChart() {
    const canvas = $('classChart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = rect.width * 2; canvas.height = rect.height * 2;
    ctx.scale(2, 2);
    const w = rect.width, h = rect.height;
    ctx.clearRect(0, 0, w, h);

    const classes = [...new Set(students.map(s => s.class))];
    if (!classes.length) { ctx.fillStyle = '#64748b'; ctx.font = '13px Inter'; ctx.textAlign = 'center'; ctx.fillText('No data available', w/2, h/2); return; }

    const colors = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#3b82f6', '#a855f7', '#ec4899'];
    const classData = classes.map((c, i) => {
        const classRecs = records.filter(r => r.class === c);
        const present = classRecs.filter(r => r.status === 'present' || r.status === 'late').length;
        return { name: c, rate: classRecs.length ? Math.round((present / classRecs.length) * 100) : 0, color: colors[i % colors.length] };
    });

    // Horizontal bars
    const pad = { top: 10, right: 60, bottom: 10, left: 80 };
    const barH = Math.min(30, (h - pad.top - pad.bottom) / classes.length - 10);
    classData.forEach((d, i) => {
        const y = pad.top + i * (barH + 12);
        const bw = ((w - pad.left - pad.right) * d.rate) / 100;
        // Label
        ctx.fillStyle = '#94a3b8'; ctx.font = '12px Inter'; ctx.textAlign = 'right';
        ctx.fillText(d.name, pad.left - 10, y + barH / 2 + 4);
        // BG bar
        ctx.fillStyle = 'rgba(255,255,255,0.04)';
        roundRect(ctx, pad.left, y, w - pad.left - pad.right, barH, 6);
        // Value bar
        ctx.fillStyle = d.color;
        roundRect(ctx, pad.left, y, Math.max(bw, 0), barH, 6);
        // Percentage
        ctx.fillStyle = '#f1f5f9'; ctx.font = 'bold 11px Inter'; ctx.textAlign = 'left';
        ctx.fillText(d.rate + '%', pad.left + bw + 8, y + barH / 2 + 4);
    });
}

function renderTopAttendees() {
    if (!students.length) { $('topAttendees').innerHTML = '<p class="empty-state">No data</p>'; return; }
    const stats = students.map(s => {
        const recs = records.filter(r => r.studentId === s.id);
        const p = recs.filter(r => r.status === 'present' || r.status === 'late').length;
        return { ...s, rate: recs.length ? Math.round((p / recs.length) * 100) : 0, total: recs.length };
    }).filter(s => s.total > 0).sort((a, b) => b.rate - a.rate).slice(0, 5);

    $('topAttendees').innerHTML = stats.length ? stats.map((s, i) =>
        `<div class="top-item"><div class="top-rank">${i + 1}</div><div class="top-item-info"><div class="top-item-name">${s.name}</div><div class="top-item-detail">${s.class}</div></div><div class="top-item-value good">${s.rate}%</div></div>`
    ).join('') : '<p class="empty-state">No attendance data yet</p>';
}

function renderLowAttendance() {
    if (!students.length) { $('lowAttendance').innerHTML = '<p class="empty-state">No data</p>'; return; }
    const stats = students.map(s => {
        const recs = records.filter(r => r.studentId === s.id);
        const p = recs.filter(r => r.status === 'present' || r.status === 'late').length;
        return { ...s, rate: recs.length ? Math.round((p / recs.length) * 100) : 0, total: recs.length };
    }).filter(s => s.total > 0 && s.rate < 75).sort((a, b) => a.rate - b.rate).slice(0, 5);

    $('lowAttendance').innerHTML = stats.length ? stats.map((s, i) =>
        `<div class="top-item"><div class="top-rank" style="background:rgba(239,68,68,0.15);color:var(--red)"><i class="fas fa-exclamation"></i></div><div class="top-item-info"><div class="top-item-name">${s.name}</div><div class="top-item-detail">${s.class}</div></div><div class="top-item-value bad">${s.rate}%</div></div>`
    ).join('') : '<p class="empty-state" style="color:var(--green)"><i class="fas fa-check-circle"></i><br>All students have good attendance!</p>';
}

// ===== Refresh All =====
function refreshAll() { updateClassDropdowns(); renderStudents(); renderAttendanceList(); refreshDashboard(); renderRecords(); }

// Resize handler
window.addEventListener('resize', () => { if ($('page-dashboard').classList.contains('active')) drawWeeklyChart(); if ($('page-reports').classList.contains('active')) refreshReports(); });
