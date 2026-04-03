from fastapi import APIRouter, Depends

from backend.auth import get_current_user, UserInfo

router = APIRouter(prefix="/auth", tags=["auth"])


@router.get("/me", response_model=UserInfo)
async def get_me(user=Depends(get_current_user)):
    return UserInfo(
        id=str(user.id),
        email=user.email,
        email_confirmed_at=(
            str(user.email_confirmed_at) if user.email_confirmed_at else None
        ),
    )
