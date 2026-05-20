from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from app.database import get_db
import sqlite3

from app.routers import transactions
from app.routers import chat
from app.routers import auth

app = FastAPI(
    title="Celengan.ai API",
    description="Backend API untuk AI-Powered Personal Finance Butler",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(transactions.router)
app.include_router(chat.router)
app.include_router(auth.router)

@app.get("/")
def read_root():
    return {
        "status": "online",
        "message": "Selamat datang di API Celengan.ai! Sistem siap memproses data keuanganmu."
    }

# Endpoint Uji Coba untuk mengecek apakah database bisa diakses oleh FastAPI
@app.get("/api/db-check")
def check_database_connection():
    try:
        # Menggunakan context manager get_db()
        with get_db() as conn:
            cursor = conn.cursor()
            # Mencoba mengambil daftar tabel di database SQLite
            cursor.execute("SELECT name FROM sqlite_master WHERE type='table';")
            tables = [row["name"] for row in cursor.fetchall()]
        
        return {
            "database_status": "connected",
            "detected_tables": tables
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Gagal terhubung ke database: {str(e)}")

