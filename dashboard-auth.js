// ==========================================
// nama file: dashboard_auth.js
// ==========================================

import { createClient } from
    'https://esm.sh/@supabase/supabase-js@2';

// ==========================================
// KONFIGURASI SUPABASE
// ==========================================

const SUPABASE_URL =
    'https://psevzqihbvycdovnvarw.supabase.co';

const SUPABASE_KEY =
    'sb_publishable_6pRLla-iqrhUi9cX8HHHhw_ahAgGhVh';

const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

// ==========================================
// PENGATURAN ROLE
// ==========================================

const ROLE_DASHBOARD = {
    mahasiswa: '../mahasiswa/dashboard.html',
    staff: '../staff/dashboard.html',
    dosen: '../dosen/dashboard.html'
};

const LOGIN_PAGE = '../login.html';

// ==========================================
// FUNGSI BANTUAN
// ==========================================

function normalizeRole(role) {
    return String(role || '').trim().toLowerCase();
}

function redirectToLogin() {
    localStorage.removeItem('siantara_profile');
    window.location.replace(LOGIN_PAGE);
}

function displayProfile(profile) {
    const nama =
        profile.nama ||
        profile.nama_lengkap ||
        profile.username ||
        profile.nim ||
        'Mahasiswa';

    const role = profile.role || 'Mahasiswa';
    const nim = profile.nim || '-';

    // Simpan profil untuk digunakan siantara.js
    window.siantaraProfile = profile;

    localStorage.setItem(
        'siantara_profile',
        JSON.stringify(profile)
    );

    // Tampilkan identitas mahasiswa
    const elements = {
        profileName: nama,
        profileRole: role,
        sidebarName: nama,
        greeting: nama,
        studentNim: nim
    };

    Object.entries(elements).forEach(([id, value]) => {
        const element = document.getElementById(id);

        if (element) {
            element.textContent = value;
        }
    });

    // Avatar berdasarkan inisial nama
    const initial = nama.charAt(0).toUpperCase();

    ['avatar', 'profileAvatar'].forEach(id => {
        const element = document.getElementById(id);

        if (element) {
            element.textContent = initial;
        }
    });

    // Beritahu siantara.js bahwa profil sudah tersedia
    window.dispatchEvent(
        new CustomEvent('siantara:profile-ready', {
            detail: { profile }
        })
    );
}

// ==========================================
// PROTEKSI DASHBOARD
// ==========================================

async function protectDashboard() {
    try {
        const requiredRole = normalizeRole(
            document.body.dataset.requiredRole
        );

        // Periksa sesi Supabase
        const {
            data: { session },
            error: sessionError
        } = await supabase.auth.getSession();

        if (sessionError) {
            throw sessionError;
        }

        if (!session) {
            redirectToLogin();
            return;
        }

        // Ambil profil pengguna berdasarkan ID Auth
        const { data: profile, error: profileError } =
            await supabase
                .from('profil_pengguna')
                .select('*')
                .eq('id', session.user.id)
                .single();

        if (profileError || !profile) {
            console.error(
                'Gagal mengambil profil:',
                profileError
            );

            await supabase.auth.signOut();
            redirectToLogin();
            return;
        }

        // Periksa kesesuaian role
        const actualRole = normalizeRole(profile.role);

        if (actualRole !== requiredRole) {
            const destination =
                ROLE_DASHBOARD[actualRole];

            if (destination) {
                window.location.replace(destination);
            } else {
                redirectToLogin();
            }

            return;
        }

        // Tampilkan profil
        displayProfile(profile);

        document.body.classList.add(
            'dashboard-authorized'
        );

    } catch (error) {
        console.error(
            'Kesalahan autentikasi:',
            error
        );

        redirectToLogin();
    }
}

// ==========================================
// LOGOUT
// ==========================================

async function logout() {
    const logoutButton =
        document.getElementById('logoutButton');

    if (logoutButton) {
        logoutButton.disabled = true;
        logoutButton.textContent = 'Keluar...';
    }

    try {
        const { error } = await supabase.auth.signOut();

        if (error) {
            throw error;
        }

        localStorage.removeItem('siantara_profile');

        window.location.replace(LOGIN_PAGE);

    } catch (error) {
        console.error('Logout gagal:', error);

        if (logoutButton) {
            logoutButton.disabled = false;
            logoutButton.textContent = 'Logout';
        }

        alert('Logout gagal. Silakan coba kembali.');
    }
}

// ==========================================
// JALANKAN AUTENTIKASI
// ==========================================

document.addEventListener('DOMContentLoaded', () => {
    const logoutButton =
        document.getElementById('logoutButton');

    if (logoutButton) {
        logoutButton.addEventListener('click', logout);
    }

    protectDashboard();
});