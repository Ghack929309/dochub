from fastapi import APIRouter, Depends

from backend.auth import get_current_user, get_supabase_client

router = APIRouter(prefix="/usage", tags=["usage"])


@router.get("")
async def get_usage(user=Depends(get_current_user)):
    supabase = get_supabase_client()

    result = (
        supabase.table("user_usage")
        .select("*")
        .eq("user_id", str(user.id))
        .execute()
    )

    if result.data:
        row = result.data[0]
        return {
            "storage_used": int(row["storage_used"]),
            "document_count": row["document_count"],
            "total_tokens_used": row["total_tokens_used"],
            "total_cost": row["total_cost"],
        }

    return {
        "storage_used": 0,
        "document_count": 0,
        "total_tokens_used": 0,
        "total_cost": 0.0,
    }
