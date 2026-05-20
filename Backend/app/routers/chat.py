from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from app.services.sql_agent import ask_financial_assistant

router = APIRouter(
    prefix="/api/chat",
    tags=["Chat Assistant"]
)

# Format JSON yang diharapkan dari user
class ChatRequest(BaseModel):
    message: str
    user_id: int
    history: list[dict] = []

@router.post("/")
async def chat_with_agent(request: ChatRequest):
    """
    Endpoint untuk mengobrol dengan AI Financial Assistant.
    Response bisa berupa teks biasa atau data chart (JSON).
    """
    try:
        result = ask_financial_assistant(request.message, request.user_id, request.history)

        # Jika result adalah dict → ini data chart
        if isinstance(result, dict) and result.get("type") == "chart":
            return {
                "status": "success",
                "type": "chart",
                "data": result
            }

        # Jika result adalah string → jawaban teks biasa
        return {
            "status": "success",
            "type": "text",
            "reply": result
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))