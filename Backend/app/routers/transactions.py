import os
import shutil
# pyrefly: ignore [missing-import]
from fastapi import APIRouter, UploadFile, File, Depends, HTTPException, Query, Form
from app.database import get_db
from app.services.ai_parser import transcribe_audio, parse_transaction_text, parse_receipt_image, classify_voice_intent
from app.services.sql_agent import ask_financial_assistant

# Membuat router khusus untuk transaksi
router = APIRouter(
    prefix="/api/transactions",
    tags=["Transactions"]
)

@router.get("/")
async def get_all_transactions(
    user_id: int = Query(..., description="ID user yang sedang login"),
    month: int = Query(None, description="Bulan (1-12), opsional"),
    year: int = Query(None, description="Tahun, opsional"),
    db=Depends(get_db)
):
    """
    Mengambil semua transaksi milik user tertentu dari database.
    Bisa difilter per bulan dan tahun.
    """
    cursor = db.cursor()
    if month and year:
        cursor.execute(
            """SELECT * FROM transactions 
               WHERE user_id = ? 
               AND strftime('%m', created_at) = ? 
               AND strftime('%Y', created_at) = ?
               ORDER BY created_at DESC""",
            (user_id, f"{month:02d}", str(year))
        )
    else:
        cursor.execute(
            "SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC",
            (user_id,)
        )
    rows = cursor.fetchall()
    transactions = [dict(row) for row in rows]
    return {"status": "success", "data": transactions}

@router.post("/voice")
async def log_transaction_via_voice(file: UploadFile = File(...), user_id: int = Form(...), db=Depends(get_db)):
    """
    Endpoint untuk menerima file suara (Voice Note).
    Mengklasifikasikan intent terlebih dahulu:
    - Jika transaksi → ekstrak data & simpan ke DB
    - Jika pertanyaan → jawab menggunakan SQL agent
    """
    # 1. Simpan file audio sementara
    temp_file_path = f"temp_{file.filename}"
    intent = None  # Inisialisasi agar tidak UnboundLocalError di except block
    try:
        with open(temp_file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        
        # 2. Transkripsi audio → teks menggunakan Whisper
        transcribed_text = transcribe_audio(temp_file_path)
        
        # 3. Klasifikasi intent: apakah ini transaksi atau pertanyaan?
        intent = classify_voice_intent(transcribed_text)
        
        if intent == "transaction":
            # --- ALUR A: Catat transaksi ke database ---
            extracted_data = parse_transaction_text(transcribed_text)
            
            # user_id is already passed from Form
            cursor = db.cursor()
            cursor.execute('''
                INSERT INTO transactions (user_id, amount, type, category, description)
                VALUES (?, ?, ?, ?, ?)
            ''', (
                user_id,
                extracted_data['amount'],
                extracted_data['type'],
                extracted_data['category'],
                extracted_data['description']
            ))
            db.commit()
            
            return {
                "status": "success",
                "intent": "transaction",
                "message": "Transaksi berhasil dicatat oleh Celengan.ai!",
                "transcription": transcribed_text,
                "saved_data": extracted_data
            }
        
        else:
            # --- ALUR B: Jawab pertanyaan menggunakan SQL agent ---
            answer = ask_financial_assistant(transcribed_text, user_id)
            
            if isinstance(answer, dict) and answer.get("type") == "chart":
                return {
                    "status": "success",
                    "intent": "question",
                    "transcription": transcribed_text,
                    "type": "chart",
                    "data": answer
                }
            
            return {
                "status": "success",
                "intent": "question",
                "transcription": transcribed_text,
                "type": "text",
                "reply": answer
            }
        
    except Exception as e:
        if intent == "transaction":
            db.rollback()
        raise HTTPException(status_code=500, detail=str(e))
        
    finally:
        # Bersihkan file audio sementara
        if os.path.exists(temp_file_path):
            os.remove(temp_file_path)

@router.post("/scan")
async def log_transaction_via_receipt(file: UploadFile = File(...), user_id: int = Form(...), db=Depends(get_db)):
    """
    Endpoint untuk menerima foto struk belanja, 
    mengekstrak datanya menggunakan AI Vision, dan menyimpannya ke SQL.
    """
    # 1. Simpan foto sementara
    temp_file_path = f"temp_{file.filename}"
    try:
        with open(temp_file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        
        # 2. Kirim foto ke AI Vision (GPT-4o-mini)
        extracted_data = parse_receipt_image(temp_file_path)
        
        # 3. Simpan ke Database
        cursor = db.cursor()
        
        cursor.execute('''
            INSERT INTO transactions (user_id, amount, type, category, description)
            VALUES (?, ?, ?, ?, ?)
        ''', (
            user_id, 
            extracted_data['amount'], 
            extracted_data['type'], 
            extracted_data['category'], 
            extracted_data['description']
        ))
        
        db.commit()
        
        return {
            "status": "success",
            "message": "Struk berhasil dipindai dan dicatat!",
            "saved_data": extracted_data
        }
        
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))
        
    finally:
        # 4. Hapus foto sementara agar server tidak penuh
        if os.path.exists(temp_file_path):
            os.remove(temp_file_path)