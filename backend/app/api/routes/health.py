from fastapi import APIRouter

router = APIRouter(tags=["Sistema"])


@router.get("/health")
def health():
    return {"status": "ok", "application": "Instituto Joyce Santos API"}
