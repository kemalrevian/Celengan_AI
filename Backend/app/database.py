import sqlite3
from app.config import settings

def get_db():
    """
    Dependency untuk mendapatkan koneksi database SQLite.
    Koneksi akan otomatis ditutup setelah proses selesai oleh FastAPI.
    """
    # Tambahkan argumen check_same_thread=False di sini
    conn = sqlite3.connect(
        settings.DATABASE_URL, 
        check_same_thread=False
    )
    conn.row_factory = sqlite3.Row
    
    try:
        yield conn
    finally:
        conn.close()