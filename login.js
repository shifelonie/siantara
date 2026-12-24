// ==========================================
// SIANTARA - LOGIN & REGISTRASI MULTI ROLE
// File: login.js
// ==========================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// ==========================================
// 1. KONFIGURASI SUPABASE
// ==========================================

const SUPABASE_URL = 'https://psevzqihbvycdovnvarw.supabase.co';
const SUPABASE_KEY = 'sb_publishable_6pRLla-iqrhUi9cX8HHHhw_ahAgGhVh';

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
    }
});

const ALLOWED_SELF_REGISTER_ROLES = ['mahasiswa', 'dosen'];
let isRedirecting = false;

// ==========================================
// 2. DASHBOARD BERDASARKAN ROLE
// ==========================================

function getDashboardByRole(role) {
    const normalizedRole = String(role || '').trim().toLowerCase();

    const dashboards = {
        mahasiswa: 'mahasiswa/dashboard.html',
        dosen: 'dosen/dashboard.html',
        staff: 'staff/dashboard.html'
    };

    return dashboards[normalizedRole] || null;
}

// ==========================================
// 3. HELPER URL & PROFIL PENGGUNA
// ==========================================

function getRedirectUrl() {
    return new URL('./login.html', window.location.href).href;
}

async function getUserProfile(userId) {
    const { data, error } = await supabase
        .from('profil_pengguna')
        .select('id, username, nim, nama, role')
        .eq('id', userId)
        .single();

    if (error) {
        throw error;
    }

    if (!data) {
        throw new Error('Profil pengguna tidak ditemukan.');
    }

    return data;
}

function saveUserProfile(profile) {
    localStorage.setItem('siantara_profile', JSON.stringify(profile));
}

function clearStoredProfile() {
    localStorage.removeItem('siantara_profile');
}

// ==========================================
// 4. HELPER PESAN LOGIN & REGISTRASI
// ==========================================

function showMessage(elementId, message, isSuccess = false) {
    const el = document.getElementById(elementId);

    if (!el) {
        alert(message);
        return;
    }

    el.textContent = message;
    el.classList.toggle('success', isSuccess);
    el.style.display = 'block';
}

function clearMessage(elementId) {
    const el = document.getElementById(elementId);

    if (el) {
        el.textContent = '';
        el.classList.remove('success');
        el.style.display = 'none';
    }
}

async function resolveLoginEmail(identifier) {
    const value = String(identifier || '').trim();

    if (value.includes('@')) {
        return value.toLowerCase();
    }

    const { data, error } = await supabase.rpc('get_login_email_by_nim', {
        p_nim: value
    });

    if (error || !data) {
        throw new Error('NIM tidak terdaftar atau belum terhubung dengan email.');
    }

    return String(data).trim().toLowerCase();
}

// ==========================================
// 5. REDIRECT TERPUSAT SETELAH AUTH
// ==========================================

async function finishAuthAndRedirect(session) {
    if (!session?.user || isRedirecting) {
        return false;
    }

    const profile = await getUserProfile(session.user.id);
    const dashboard = getDashboardByRole(profile.role);

    if (!dashboard) {
        await supabase.auth.signOut();
        clearStoredProfile();
        throw new Error('Role akun tidak dikenal atau tidak memiliki akses.');
    }

    isRedirecting = true;
    saveUserProfile(profile);

    // Bersihkan hash/query auth (#access_token, ?code=...) sebelum redirect
    const cleanUrl = getRedirectUrl();
    window.history.replaceState({}, document.title, cleanUrl);

    const targetUrl = new URL(dashboard, window.location.href).href;
    window.location.replace(targetUrl);
    return true;
}

// ==========================================
// 6. LOGIN
// ==========================================

async function handleLogin(event) {
    event.preventDefault();

    const identifierInput = document.getElementById('loginNim');
    const passwordInput = document.getElementById('loginPassword');
    const loginButton = document.getElementById('loginButton');

    clearMessage('loginError');

    if (!identifierInput || !passwordInput || !loginButton) {
        showMessage('loginError', 'Form login tidak ditemukan.');
        return;
    }

    const identifier = identifierInput.value.trim();
    const password = passwordInput.value;

    if (!identifier || !password) {
        showMessage('loginError', 'Email kampus/NIM dan password wajib diisi.');
        return;
    }

    loginButton.disabled = true;
    loginButton.textContent = 'Memproses login...';

    try {
        const email = await resolveLoginEmail(identifier);

        const { data: authData, error: authError } =
            await supabase.auth.signInWithPassword({
                email,
                password
            });

        if (authError || !authData.session) {
            const msg = authError?.message || 'Email/NIM atau password salah.';
            throw new Error(
                msg.toLowerCase().includes('email not confirmed')
                    ? 'Email belum diverifikasi. Silakan cek kotak masuk email Anda.'
                    : 'Email/NIM atau password salah.'
            );
        }

        await finishAuthAndRedirect(authData.session);
    } catch (error) {
        console.error('Login error:', error);
        isRedirecting = false;

        await supabase.auth.signOut();
        clearStoredProfile();

        showMessage(
            'loginError',
            error.message || 'Login gagal. Silakan coba kembali.'
        );

        loginButton.disabled = false;
        loginButton.textContent = 'Masuk ke SIANTARA';
    }
}

// ==========================================
// 7. REGISTRASI AKUN BARU
// ==========================================

async function handleRegister(event) {
    event.preventDefault();

    const nameInput = document.getElementById('regName');
    const nimInput = document.getElementById('regNim');
    const emailInput = document.getElementById('regEmail');
    const roleInput = document.getElementById('regRole');
    const passwordInput = document.getElementById('regPassword');
    const confirmInput = document.getElementById('regConfirmPassword');
    const registerButton = document.getElementById('registerButton');

    clearMessage('registerMessage');

    if (
        !nameInput ||
        !nimInput ||
        !emailInput ||
        !roleInput ||
        !passwordInput ||
        !confirmInput ||
        !registerButton
    ) {
        showMessage('registerMessage', 'Form registrasi tidak ditemukan.');
        return;
    }

    const nama = nameInput.value.trim();
    const nim = nimInput.value.trim();
    const email = emailInput.value.trim().toLowerCase();
    const requestedRole = String(roleInput.value || 'mahasiswa')
        .trim()
        .toLowerCase();
    const password = passwordInput.value;
    const confirmPassword = confirmInput.value;

    if (!nama || !nim || !email) {
        showMessage(
            'registerMessage',
            'Nama lengkap, NIM/NIP, dan email wajib diisi.'
        );
        return;
    }

    if (password.length < 8) {
        showMessage('registerMessage', 'Password minimal 8 karakter.');
        return;
    }

    if (password !== confirmPassword) {
        showMessage('registerMessage', 'Konfirmasi password tidak cocok.');
        return;
    }

    const role = ALLOWED_SELF_REGISTER_ROLES.includes(requestedRole)
        ? (requestedRole === 'dosen' ? 'Dosen' : 'Mahasiswa')
        : 'Mahasiswa';

    registerButton.disabled = true;
    registerButton.textContent = 'Mendaftarkan akun...';

    try {
        const { data: authData, error: authError } = await supabase.auth.signUp({
            email,
            password,
            options: {
                emailRedirectTo: getRedirectUrl(),
                data: {
                    nama,
                    username: nim,
                    nim,
                    role
                }
            }
        });

        if (authError) {
            throw new Error(authError.message || 'Registrasi gagal.');
        }

        const user = authData.user;

        // Jika email confirmation nonaktif dan session langsung terbentuk
        if (user && authData.session) {
            const { error: profileError } = await supabase
                .from('profil_pengguna')
                .upsert(
                    {
                        id: user.id,
                        username: nim,
                        nim,
                        nama,
                        role
                    },
                    { onConflict: 'id' }
                );

            if (profileError) {
                console.warn('Upsert profil_pengguna:', profileError);
            }

            await finishAuthAndRedirect(authData.session);
            return;
        }

        showMessage(
            'registerMessage',
            'Registrasi berhasil! Silakan cek email untuk verifikasi lalu masuk.',
            true
        );

        document.getElementById('registerForm')?.reset();
    } catch (error) {
        console.error('Register error:', error);
        showMessage(
            'registerMessage',
            error.message || 'Registrasi gagal. Silakan coba kembali.'
        );
    } finally {
        registerButton.disabled = false;
        registerButton.textContent = 'Daftar Akun SIANTARA';
    }
}

// ==========================================
// 8. CEK SESSION & CALLBACK VERIFIKASI
// ==========================================

async function checkExistingSession() {
    try {
        const { data, error } = await supabase.auth.getSession();

        if (error || !data.session) {
            return;
        }

        await finishAuthAndRedirect(data.session);
    } catch (error) {
        console.error('Session check error:', error);
        isRedirecting = false;

        await supabase.auth.signOut();
        clearStoredProfile();
    }
}

// ==========================================
// 9. LIHAT / SEMBUNYIKAN PASSWORD
// ==========================================

function setupPasswordToggle() {
    document.querySelectorAll('.toggle-pass').forEach((btn) => {
        btn.addEventListener('click', () => {
            const targetId = btn.dataset.target;
            const input = targetId ? document.getElementById(targetId) : null;
            if (!input) return;

            const isPassword = input.type === 'password';
            input.type = isPassword ? 'text' : 'password';
            btn.textContent = isPassword ? 'Sembunyi' : 'Lihat';
        });
    });
}

// ==========================================
// 10. INISIALISASI
// ==========================================

document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');

    if (loginForm) {
        loginForm.addEventListener('submit', handleLogin);
    }

    if (registerForm) {
        registerForm.addEventListener('submit', handleRegister);
    }

    setupPasswordToggle();
    checkExistingSession();

    supabase.auth.onAuthStateChange(async (event, session) => {
        if (event === 'SIGNED_IN' && session) {
            try {
                await finishAuthAndRedirect(session);
            } catch (error) {
                console.error('Auth state redirect error:', error);
                isRedirecting = false;
                showMessage('loginError', error.message || 'Gagal memuat profil.');
            }
        }
    });
});