
import { createClient } from
    'https://esm.sh/@supabase/supabase-js@2';

// =============================================
// KONFIGURASI SUPABASE
// =============================================

const SUPABASE_URL =
    'https://psevzqihbvycdovnvarw.supabase.co';

const SUPABASE_KEY =
    'sb_publishable_6pRLla-iqrhUi9cX8HHHhw_ahAgGhVh';

const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

// =============================================
// STATE
// =============================================

let profile = null;
let lecturer = null;

let schedules = [];
let requests = [];
let participants = [];
let students = [];
let grades = [];

const $ = id => document.getElementById(id);

// =============================================
// HELPER
// =============================================

function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    }[char]));
}

function toast(message) {
    const element = $('dosenToast');

    if (!element) return;

    element.textContent = message;
    element.classList.add('show');

    clearTimeout(window.dosenToastTimer);

    window.dosenToastTimer = setTimeout(() => {
        element.classList.remove('show');
    }, 3000);
}

function formatTime(value) {
    return value ? String(value).slice(0, 5) : '-';
}

function formatPlace(schedule) {
    return [
        schedule.gedung,
        schedule.ruangan
    ].filter(Boolean).join(' - ') || '-';
}

function sortSchedules(data) {
    const days = {
        Senin: 1,
        Selasa: 2,
        Rabu: 3,
        Kamis: 4,
        Jumat: 5,
        Sabtu: 6,
        Minggu: 7
    };

    return [...data].sort((a, b) => {
        const dayA = days[a.hari] || 99;
        const dayB = days[b.hari] || 99;

        if (dayA !== dayB) {
            return dayA - dayB;
        }

        return String(a.jam_mulai || '')
            .localeCompare(String(b.jam_mulai || ''));
    });
}

// =============================================
// NAVIGASI
// =============================================

function openPage(pageName) {
    const target = $(`page-${pageName}`);

    if (!target) return;

    document.querySelectorAll('.dosen-dashboard .page')
        .forEach(page => page.classList.remove('active'));

    target.classList.add('active');

    document.querySelectorAll('#navigation [data-page]')
        .forEach(button => {
            button.classList.toggle(
                'active',
                button.dataset.page === pageName
            );
        });

    const labels = {
        dashboard: 'Dashboard',
        students: 'Data Mahasiswa',
        schedules: 'Jadwal Mengajar',
        grades: 'Input Nilai'
    };

    if ($('breadcrumb')) {
        $('breadcrumb').innerHTML =
            `SIANTARA / <b>${labels[pageName]}</b>`;
    }
}

document.addEventListener('click', event => {
    const button = event.target.closest(
        '#navigation button[data-page]'
    );

    if (!button) return;

    openPage(button.dataset.page);
});

// =============================================
// AUTENTIKASI DOSEN
// =============================================

async function loadProfile() {
    const {
        data: { session },
        error: sessionError
    } = await supabase.auth.getSession();

    if (sessionError) throw sessionError;

    if (!session) {
        window.location.replace('../login.html');
        return false;
    }

    const { data, error } = await supabase
        .from('profil_pengguna')
        .select('*')
        .eq('id', session.user.id)
        .single();

    if (error) throw error;

    if (data.role !== 'Dosen') {
        toast('Akun ini bukan akun dosen.');
        return false;
    }

    profile = data;

    const name =
        profile.nama ||
        profile.username ||
        'Dosen';

    if ($('profileName')) {
        $('profileName').textContent = name;
    }

    if ($('profileAvatar')) {
        $('profileAvatar').textContent =
            name.trim().charAt(0).toUpperCase();
    }

    return true;
}

// =============================================
// AMBIL IDENTITAS DOSEN
// =============================================

async function loadLecturerIdentity() {
    const { data, error } = await supabase
        .from('dosen')
        .select('id,nama_dosen,email_login')
        .eq('profil_pengguna_id', profile.id)
        .maybeSingle();

    if (error) throw error;

    if (!data) {
        throw new Error(
            'Data dosen belum terhubung dengan akun ini.'
        );
    }

    lecturer = data;
}

// =============================================
// AMBIL JADWAL KHUSUS DOSEN LOGIN
// =============================================

async function loadLecturerSchedules() {
    schedules = [];

    // Ambil hanya ID jadwal milik dosen yang login.
    const { data: assignments, error: assignmentError } =
        await supabase
            .from('jadwal_dosen')
            .select('jadwal_kelas_id')
            .eq('dosen_id', lecturer.id);

    if (assignmentError) throw assignmentError;

    const scheduleIds = (assignments || [])
        .map(item => item.jadwal_kelas_id)
        .filter(Boolean);

    if (!scheduleIds.length) {
        renderAll();
        return;
    }

    const { data, error } = await supabase
        .from('jadwal_kelas')
        .select(`
            id,
            kode_mk,
            nama_mk,
            tahun_akademik,
            semester_akademik,
            kelas,
            hari,
            jam_mulai,
            jam_selesai,
            gedung,
            ruangan,
            nama_dosen
        `)
        .in('id', scheduleIds);

    if (error) throw error;

    schedules = sortSchedules(data || []);
}

// =============================================
// PENGAJUAN YANG SESUAI DENGAN DOSEN
// =============================================

async function loadLecturerRequests() {
    const { data, error } = await supabase
        .from('pengajuan')
        .select('*')
        .order('updated_at', { ascending: false });

    if (error) throw error;

    // RLS Supabase sudah membatasi data yang dapat dibaca.
    requests = data || [];
}

// =============================================
// PESERTA KELAS
// =============================================

async function loadParticipants() {
    participants = [];
    students = [];
    grades = [];

    const scheduleIds = schedules.map(item => item.id);

    if (!scheduleIds.length) return;

    const { data, error } = await supabase
        .from('peserta_kelas')
        .select('id,nim,jadwal_kelas_id,status')
        .in('jadwal_kelas_id', scheduleIds)
        .eq('status', 'Terdaftar');

    if (error) throw error;

    participants = data || [];

    const nims = [
        ...new Set(
            participants
                .map(item => item.nim)
                .filter(Boolean)
        )
    ];

    if (!nims.length) return;

    const { data: studentData, error: studentError } =
        await supabase
            .from('mahasiswa')
            .select(`
                nim,
                nama,
                program_studi,
                semester,
                kelas
            `)
            .in('nim', nims);

    if (studentError) throw studentError;

    students = studentData || [];

    const { data: gradeData, error: gradeError } =
        await supabase
            .from('nilai_mahasiswa')
            .select(`
                id,
                nim,
                kode_mk,
                nilai_huruf,
                nilai_angka,
                tahun_akademik,
                semester_akademik
            `)
            .in('nim', nims);

    if (gradeError) throw gradeError;

    grades = gradeData || [];
}

// =============================================
// DATA PESERTA YANG DIGABUNGKAN DENGAN JADWAL
// =============================================

function getStudentRows() {
    return participants.map(participant => {
        const schedule = schedules.find(
            item => item.id === participant.jadwal_kelas_id
        );

        const student = students.find(
            item => item.nim === participant.nim
        );

        if (!schedule || !student) return null;

        const grade = grades.find(item =>
            item.nim === participant.nim &&
            item.kode_mk === schedule.kode_mk &&
            item.tahun_akademik === schedule.tahun_akademik
        );

        return {
            ...participant,
            ...student,
            schedule,
            grade
        };
    }).filter(Boolean);
}

// =============================================
// RENDER JADWAL
// =============================================

function renderSchedules() {
    const body = $('schedulesBody');

    if (!body) return;

    if (!schedules.length) {
        body.innerHTML = `
            <tr>
                <td colspan="8" class="empty">
                    Belum ada jadwal mengajar yang ditugaskan.
                </td>
            </tr>
        `;
        return;
    }

    body.innerHTML = schedules.map((item, index) => `
        <tr>
            <td>${index + 1}</td>
            <td>${escapeHTML(item.kode_mk)}</td>
            <td>${escapeHTML(item.nama_mk)}</td>
            <td>${escapeHTML(item.kelas)}</td>
            <td>${escapeHTML(item.hari)}</td>
            <td>
                ${escapeHTML(formatTime(item.jam_mulai))}
                -
                ${escapeHTML(formatTime(item.jam_selesai))}
            </td>
            <td>${escapeHTML(formatPlace(item))}</td>
            <td>${escapeHTML(item.tahun_akademik)}</td>
        </tr>
    `).join('');
}

// =============================================
// RENDER PENGAJUAN
// =============================================

function renderRequests() {
    const body = $('requestsBody');

    if (!body) return;

    if (!requests.length) {
        body.innerHTML = `
            <tr>
                <td colspan="5" class="empty">
                    Belum ada pengajuan yang berkaitan dengan jadwal Anda.
                </td>
            </tr>
        `;
        return;
    }

    body.innerHTML = requests.map(item => `
        <tr>
            <td>
                ${escapeHTML(item.nama_mahasiswa || item.nim)}
                <br>
                <small>${escapeHTML(item.nim)}</small>
            </td>

            <td>
                ${escapeHTML(item.nama_mk || item.kode_mk)}
                <br>
                <small>${escapeHTML(item.kode_mk)}</small>
            </td>

            <td>${escapeHTML(item.kelas || '-')}</td>

            <td>${escapeHTML(item.jenis_pengajuan || '-')}</td>

            <td>
                <span class="dosen-status">
                    ${escapeHTML(item.status)}
                </span>
            </td>
        </tr>
    `).join('');
}

// =============================================
// FILTER JADWAL MAHASISWA
// =============================================

function populateStudentScheduleFilter() {
    const select = $('studentScheduleFilter');

    if (!select) return;

    select.innerHTML = `
        <option value="">Semua Jadwal Saya</option>
    `;

    schedules.forEach(schedule => {
        const option = document.createElement('option');

        option.value = schedule.id;
        option.textContent =
            `${schedule.kode_mk} - ${schedule.kelas}`;

        select.appendChild(option);
    });
}

// =============================================
// RENDER MAHASISWA
// =============================================

function renderStudents() {
    const body = $('studentsBody');

    if (!body) return;

    const filter = $('studentScheduleFilter')?.value || '';

    const rows = getStudentRows().filter(item =>
        !filter || item.jadwal_kelas_id === filter
    );

    if (!rows.length) {
        body.innerHTML = `
            <tr>
                <td colspan="6" class="empty">
                    Belum ada mahasiswa terdaftar pada kelas Anda.
                </td>
            </tr>
        `;
        return;
    }

    body.innerHTML = rows.map((item, index) => `
        <tr>
            <td>${index + 1}</td>
            <td>${escapeHTML(item.nim)}</td>
            <td>${escapeHTML(item.nama)}</td>
            <td>${escapeHTML(item.schedule.nama_mk)}</td>
            <td>${escapeHTML(item.schedule.kelas)}</td>
            <td>
                ${escapeHTML(item.grade?.nilai_huruf || 'Belum dinilai')}
            </td>
        </tr>
    `).join('');
}

// =============================================
// FORM INPUT NILAI
// =============================================

function populateGradeSchedules() {
    const select = $('gradeSchedule');

    if (!select) return;

    select.innerHTML = `
        <option value="">Pilih jadwal mengajar</option>
    `;

    schedules.forEach(schedule => {
        const option = document.createElement('option');

        option.value = schedule.id;
        option.textContent =
            `${schedule.nama_mk} - Kelas ${schedule.kelas}`;

        select.appendChild(option);
    });
}

function populateGradeStudents() {
    const scheduleId = $('gradeSchedule')?.value;
    const select = $('gradeStudent');

    if (!select) return;

    select.innerHTML = `
        <option value="">Pilih mahasiswa</option>
    `;

    if (!scheduleId) return;

    const rows = getStudentRows().filter(
        item => item.jadwal_kelas_id === scheduleId
    );

    rows.forEach(item => {
        const option = document.createElement('option');

        option.value = item.nim;
        option.textContent =
            `${item.nim} - ${item.nama}`;

        select.appendChild(option);
    });
}

// =============================================
// SIMPAN NILAI MAHASISWA
// =============================================

async function saveGrade(event) {
    event.preventDefault();

    const scheduleId = $('gradeSchedule')?.value;
    const nim = $('gradeStudent')?.value;
    const nilai = $('gradeValue')?.value;

    const schedule = schedules.find(
        item => item.id === scheduleId
    );

    if (!schedule || !nim || !nilai) {
        toast('Lengkapi semua data nilai.');
        return;
    }

    // Validasi ulang peserta harus benar-benar berada
    // di jadwal yang ditugaskan kepada dosen ini.
    const participant = participants.find(item =>
        item.nim === nim &&
        item.jadwal_kelas_id === scheduleId &&
        item.status === 'Terdaftar'
    );

    if (!participant) {
        toast('Mahasiswa bukan peserta kelas Anda.');
        return;
    }

    const button = $('saveGradeButton');

    try {
        if (button) {
            button.disabled = true;
            button.textContent = 'Menyimpan...';
        }

        const month = new Date().getMonth() + 1;

        const semesterAkademik =
            month >= 7 ? 'Ganjil' : 'Genap';

        const payload = {
            nim,
            kode_mk: schedule.kode_mk,
            nilai_huruf: nilai,
            tahun_akademik: schedule.tahun_akademik,
            semester_akademik: semesterAkademik
        };

        const { data: existing, error: findError } =
            await supabase
                .from('nilai_mahasiswa')
                .select('id')
                .eq('nim', nim)
                .eq('kode_mk', schedule.kode_mk)
                .eq('tahun_akademik', schedule.tahun_akademik)
                .eq('semester_akademik', semesterAkademik)
                .maybeSingle();

        if (findError) throw findError;

        if (existing) {
            const { error } = await supabase
                .from('nilai_mahasiswa')
                .update({
                    nilai_huruf: nilai
                })
                .eq('id', existing.id);

            if (error) throw error;

        } else {
            const { error } = await supabase
                .from('nilai_mahasiswa')
                .insert(payload);

            if (error) throw error;
        }

        await loadParticipants();
        renderAll();

        $('gradeForm')?.reset();
        populateGradeStudents();

        toast('Nilai berhasil disimpan.');

    } catch (error) {
        console.error('Gagal menyimpan nilai:', error);

        toast(
            error.message ||
            'Gagal menyimpan nilai mahasiswa.'
        );

    } finally {
        if (button) {
            button.disabled = false;
            button.textContent = 'Simpan Nilai';
        }
    }
}

// =============================================
// RENDER RIWAYAT NILAI
// =============================================

function renderGradeHistory() {
    const body = $('gradeHistoryBody');

    if (!body) return;

    const rows = getStudentRows().filter(
        item => item.grade
    );

    if (!rows.length) {
        body.innerHTML = `
            <tr>
                <td colspan="5" class="empty">
                    Belum ada nilai yang dimasukkan.
                </td>
            </tr>
        `;
        return;
    }

    body.innerHTML = rows.map(item => `
        <tr>
            <td>${escapeHTML(item.nim)}</td>
            <td>${escapeHTML(item.nama)}</td>
            <td>${escapeHTML(item.schedule.nama_mk)}</td>
            <td>${escapeHTML(item.schedule.kelas)}</td>
            <td>
                <strong>
                    ${escapeHTML(item.grade.nilai_huruf)}
                </strong>
            </td>
        </tr>
    `).join('');
}

// =============================================
// DASHBOARD STATISTIK
// =============================================

function renderStatistics() {
    const studentRows = getStudentRows();

    const gradeCount = studentRows.filter(
        item => item.grade
    ).length;

    if ($('statSchedules')) {
        $('statSchedules').textContent = schedules.length;
    }

    if ($('statRequests')) {
        $('statRequests').textContent = requests.length;
    }

    if ($('statStudents')) {
        $('statStudents').textContent = studentRows.length;
    }

    if ($('statGrades')) {
        $('statGrades').textContent = gradeCount;
    }
}

// =============================================
// RENDER SEMUA
// =============================================

function renderAll() {
    renderStatistics();
    renderSchedules();
    renderRequests();
    renderStudents();
    renderGradeHistory();

    populateStudentScheduleFilter();
    populateGradeSchedules();
    populateGradeStudents();
}

// =============================================
// INISIALISASI
// =============================================

async function init() {
    try {
        const authorized = await loadProfile();

        if (!authorized) return;

        await loadLecturerIdentity();

        await loadLecturerSchedules();

        await loadLecturerRequests();

        await loadParticipants();

        renderAll();

        $('studentScheduleFilter')?.addEventListener(
            'change',
            renderStudents
        );

        $('gradeSchedule')?.addEventListener(
            'change',
            populateGradeStudents
        );

        $('gradeForm')?.addEventListener(
            'submit',
            saveGrade
        );

        console.log(
            'Dashboard dosen berhasil dimuat:',
            lecturer.nama_dosen,
            schedules.length,
            'jadwal'
        );

    } catch (error) {
        console.error('Gagal memuat dashboard dosen:', error);

        toast(
            error.message ||
            'Dashboard dosen gagal dimuat.'
        );
    }
}

document.addEventListener('DOMContentLoaded', init);
