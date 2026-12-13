from datetime import datetime, time
from typing import Optional
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator, model_validator

from app.api.dependencies import admin_manager
from app.core.supabase import get_admin_client

router = APIRouter(prefix="/management", tags=["Cadastros e configurações"])
TZ = ZoneInfo("America/Sao_Paulo")


class ProfessionalInput(BaseModel):
    display_name: str = Field(min_length=2, max_length=160)
    bio: Optional[str] = Field(default=None, max_length=2000)
    active: bool = True
    service_ids: list[UUID] = Field(default_factory=list)


class CategoryInput(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    description: Optional[str] = Field(default=None, max_length=1000)
    sort_order: int = Field(default=0, ge=0, le=10000)
    active: bool = True


class ServiceInput(BaseModel):
    category_id: Optional[UUID] = None
    name: str = Field(min_length=2, max_length=160)
    description: Optional[str] = Field(default=None, max_length=2000)
    duration_minutes: int = Field(gt=0, le=720)
    price: float = Field(ge=0, le=1000000)
    buffer_minutes: int = Field(default=0, ge=0, le=240)
    active: bool = True


class WorkingHourItem(BaseModel):
    weekday: int = Field(ge=0, le=6)
    starts_at: time
    ends_at: time
    active: bool = True

    @model_validator(mode="after")
    def valid_range(self):
        if self.ends_at <= self.starts_at:
            raise ValueError("O horário final deve ser posterior ao inicial.")
        return self


class WorkingHoursInput(BaseModel):
    hours: list[WorkingHourItem] = Field(max_length=42)


class TimeOffInput(BaseModel):
    professional_id: UUID
    starts_at: datetime
    ends_at: datetime
    reason: Optional[str] = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def valid_range(self):
        if _aware(self.ends_at) <= _aware(self.starts_at):
            raise ValueError("O fim do bloqueio deve ser posterior ao início.")
        return self


def _db_error(message: str, exc: Exception):
    raise HTTPException(status_code=400, detail=message) from exc


def _aware(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=TZ)
    return value.astimezone(TZ)


def _ensure_professional(db, professional_id: str):
    result = db.table("professionals").select("id").eq("id", professional_id).maybe_single().execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Profissional não encontrado.")


@router.get("/professionals")
def list_professionals(profile=Depends(admin_manager)):
    db = get_admin_client()
    rows = db.table("professionals").select("id,display_name,bio,active,created_at").order("display_name").execute().data or []
    links = db.table("professional_services").select("professional_id,service_id").execute().data or []
    by_professional: dict[str, list[str]] = {}
    for link in links:
        by_professional.setdefault(link["professional_id"], []).append(link["service_id"])
    for row in rows:
        row["service_ids"] = by_professional.get(row["id"], [])
    return rows


@router.post("/professionals", status_code=status.HTTP_201_CREATED)
def create_professional(payload: ProfessionalInput, profile=Depends(admin_manager)):
    db = get_admin_client()
    try:
        result = db.table("professionals").insert({"display_name": payload.display_name.strip(), "bio": payload.bio, "active": payload.active}).execute()
        row = result.data[0]
        if payload.service_ids:
            db.table("professional_services").insert([{"professional_id": row["id"], "service_id": str(sid)} for sid in payload.service_ids]).execute()
        return row
    except Exception as exc:
        _db_error("Não foi possível cadastrar o profissional. Confira os dados e serviços selecionados.", exc)


@router.put("/professionals/{professional_id}")
def update_professional(professional_id: UUID, payload: ProfessionalInput, profile=Depends(admin_manager)):
    db = get_admin_client()
    try:
        result = db.table("professionals").update({"display_name": payload.display_name.strip(), "bio": payload.bio, "active": payload.active}).eq("id", str(professional_id)).execute()
        if not result.data:
            raise HTTPException(status_code=404, detail="Profissional não encontrado.")
        db.table("professional_services").delete().eq("professional_id", str(professional_id)).execute()
        if payload.service_ids:
            db.table("professional_services").insert([{"professional_id": str(professional_id), "service_id": str(sid)} for sid in payload.service_ids]).execute()
        return result.data[0]
    except HTTPException:
        raise
    except Exception as exc:
        _db_error("Não foi possível atualizar o profissional.", exc)


@router.get("/categories")
def list_categories(profile=Depends(admin_manager)):
    return get_admin_client().table("service_categories").select("id,name,description,sort_order,active").order("sort_order").order("name").execute().data or []


@router.post("/categories", status_code=status.HTTP_201_CREATED)
def create_category(payload: CategoryInput, profile=Depends(admin_manager)):
    try:
        result = get_admin_client().table("service_categories").insert(payload.model_dump()).execute()
        return result.data[0]
    except Exception as exc:
        _db_error("Não foi possível cadastrar a categoria. Verifique se já existe uma categoria com esse nome.", exc)


@router.put("/categories/{category_id}")
def update_category(category_id: UUID, payload: CategoryInput, profile=Depends(admin_manager)):
    try:
        result = get_admin_client().table("service_categories").update(payload.model_dump()).eq("id", str(category_id)).execute()
        if not result.data:
            raise HTTPException(status_code=404, detail="Categoria não encontrada.")
        return result.data[0]
    except HTTPException:
        raise
    except Exception as exc:
        _db_error("Não foi possível atualizar a categoria.", exc)


@router.get("/services")
def list_services(profile=Depends(admin_manager)):
    return get_admin_client().table("services").select("id,category_id,name,description,duration_minutes,price,buffer_minutes,active,service_categories(name)").order("name").execute().data or []


@router.post("/services", status_code=status.HTTP_201_CREATED)
def create_service(payload: ServiceInput, profile=Depends(admin_manager)):
    try:
        data = payload.model_dump()
        if data["category_id"]:
            data["category_id"] = str(data["category_id"])
        result = get_admin_client().table("services").insert(data).execute()
        return result.data[0]
    except Exception as exc:
        _db_error("Não foi possível cadastrar o serviço.", exc)


@router.put("/services/{service_id}")
def update_service(service_id: UUID, payload: ServiceInput, profile=Depends(admin_manager)):
    try:
        data = payload.model_dump()
        if data["category_id"]:
            data["category_id"] = str(data["category_id"])
        result = get_admin_client().table("services").update(data).eq("id", str(service_id)).execute()
        if not result.data:
            raise HTTPException(status_code=404, detail="Serviço não encontrado.")
        return result.data[0]
    except HTTPException:
        raise
    except Exception as exc:
        _db_error("Não foi possível atualizar o serviço.", exc)


@router.get("/professionals/{professional_id}/working-hours")
def list_working_hours(professional_id: UUID, profile=Depends(admin_manager)):
    db = get_admin_client(); _ensure_professional(db, str(professional_id))
    return db.table("working_hours").select("id,weekday,starts_at,ends_at,active").eq("professional_id", str(professional_id)).order("weekday").order("starts_at").execute().data or []


@router.put("/professionals/{professional_id}/working-hours")
def replace_working_hours(professional_id: UUID, payload: WorkingHoursInput, profile=Depends(admin_manager)):
    db = get_admin_client(); _ensure_professional(db, str(professional_id))
    by_day: dict[int, list[WorkingHourItem]] = {}
    for item in payload.hours:
        by_day.setdefault(item.weekday, []).append(item)
    for day_items in by_day.values():
        ordered = sorted(day_items, key=lambda item: item.starts_at)
        for previous, current in zip(ordered, ordered[1:]):
            if current.starts_at < previous.ends_at:
                raise HTTPException(status_code=400, detail="Existem períodos sobrepostos no mesmo dia.")
    try:
        db.table("working_hours").delete().eq("professional_id", str(professional_id)).execute()
        if not payload.hours:
            return []
        rows = [{"professional_id": str(professional_id), "weekday": h.weekday, "starts_at": h.starts_at.isoformat(), "ends_at": h.ends_at.isoformat(), "active": h.active} for h in payload.hours]
        return db.table("working_hours").insert(rows).execute().data or []
    except Exception as exc:
        _db_error("Não foi possível salvar o expediente.", exc)


@router.get("/time-off")
def list_time_off(profile=Depends(admin_manager)):
    return get_admin_client().table("time_off").select("id,professional_id,starts_at,ends_at,reason,professionals(display_name)").order("starts_at", desc=True).limit(300).execute().data or []


@router.post("/time-off", status_code=status.HTTP_201_CREATED)
def create_time_off(payload: TimeOffInput, profile=Depends(admin_manager)):
    db = get_admin_client(); _ensure_professional(db, str(payload.professional_id))
    starts_at, ends_at = _aware(payload.starts_at), _aware(payload.ends_at)
    try:
        result = db.table("time_off").insert({"professional_id": str(payload.professional_id), "starts_at": starts_at.isoformat(), "ends_at": ends_at.isoformat(), "reason": payload.reason}).execute()
        return result.data[0]
    except Exception as exc:
        _db_error("Não foi possível cadastrar o bloqueio.", exc)


@router.delete("/time-off/{time_off_id}")
def delete_time_off(time_off_id: UUID, profile=Depends(admin_manager)):
    result = get_admin_client().table("time_off").delete().eq("id", str(time_off_id)).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Bloqueio não encontrado.")
    return {"deleted": True}
