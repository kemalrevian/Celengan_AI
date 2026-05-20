from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from app.database import get_db

# Membuat router khusus untuk Autentikasi dan Profil
router = APIRouter(
    prefix="/api/auth",
    tags=["Auth & Profile"]
)

# --- 1. SKEMA DATA (Pydantic) ---
class LoginRequest(BaseModel):
    email: str
    password: str

class RegisterRequest(BaseModel):
    name: str
    email: str
    password: str

class OnboardingRequest(BaseModel):
    user_id: int
    job_status: str
    financial_goal: str
    initial_balance: float

# --- 2. ENDPOINT LOGIN ---
@router.post("/login")
async def login_user(request: LoginRequest, db=Depends(get_db)):
    """
    Mengecek apakah email dan password ada di database.
    (Versi sederhana MVP, di dunia nyata menggunakan JWT Token).
    """
    cursor = db.cursor()
    cursor.execute("SELECT * FROM users WHERE email = ? AND password_hash = ?", 
                   (request.email, request.password))
    user = cursor.fetchone()
    
    if not user:
        raise HTTPException(status_code=401, detail="Email atau password salah nih bro!")
    
    return {
        "status": "success",
        "message": "Login berhasil!",
        "user_data": dict(user) # Mengembalikan data user ke frontend
    }
#Endpoint untuk registrasi
@router.post("/register")
async def register_user(request: RegisterRequest, db=Depends(get_db)):
    """Mendaftarkan pengguna baru ke database"""
    try:
        cursor = db.cursor()
        
        # 1. Cek apakah email sudah dipakai
        cursor.execute("SELECT * FROM users WHERE email = ?", (request.email,))
        if cursor.fetchone():
            raise HTTPException(status_code=400, detail="Email ini udah terdaftar, bro!")
            
        # 2. Masukkan data user baru
        # (Catatan MVP: Kita simpan password langsung. Di dunia nyata wajib di-hash pakai bcrypt)
        cursor.execute('''
            INSERT INTO users (name, email, password_hash)
            VALUES (?, ?, ?)
        ''', (request.name, request.email, request.password))
        
        db.commit()
        return {
            "status": "success",
            "message": "Akun berhasil dibuat! Silakan login."
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))

# --- 3. ENDPOINT ONBOARDING (UPDATE PROFIL) ---
@router.put("/onboarding")
async def save_onboarding_data(request: OnboardingRequest, db=Depends(get_db)):
    """
    Menyimpan data onboarding (pekerjaan, target, saldo awal) ke tabel users.
    """
    try:
        cursor = db.cursor()
        cursor.execute('''
            UPDATE users 
            SET job_status = ?, financial_goal = ?, initial_balance = ?
            WHERE id = ?
        ''', (request.job_status, request.financial_goal, request.initial_balance, request.user_id))
        
        db.commit()
        return {
            "status": "success",
            "message": "Profil berhasil diperbarui! Celengan.ai siap digunakan."
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Gagal update profil: {str(e)}")