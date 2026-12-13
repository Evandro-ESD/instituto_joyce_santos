from datetime import datetime, time, timedelta
from enum import Enum
from zoneinfo import ZoneInfo
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from app.api.dependencies import client_manager
from app.core.supabase import get_admin_client

router = APIRouter(prefix="/appointments", tags=["Agenda"])
TZ = ZoneInfo("America/Sao_Paulo")
ACTIVE_STATUSES = {"pending", "confirmed", "in_progress"}


class AppointmentStatus(str, Enum):
    pending = "pending"
    confirmed = "confirmed"
    in_progress = "in_progress"
    completed = "completed"
    cancelled = "cancelled"
    no_show = "no_show"


class AppointmentInput(BaseModel):
    client_id: str
    professional_id: str
    service_id: str
    starts_at: datetime
    client_notes: Optional[str] = Field(default=None, max_length=2000)


class StatusInput(BaseModel):
    status: AppointmentStatus
    internal_notes: Optional[str] = Field(default=None, max_length=2000)


@router.get("/catalog")
def appointment_catalog(profile=Depends(client_manager)):
    db = get_admin_client()
    clients = (
        db.table("clients")
        .select("id,full_name,phone")
        .order("full_name")
        .limit(500)
        .execute()
        .data
        or []
    )
    professionals = (
        db.table("professionals")
        .select("id,display_name")
        .eq("active", True)
        .order("display_name")
        .execute()
        .data
        or []
    )
    services = (
        db.table("services")
        .select("id,name,duration_minutes,price,buffer_minutes")
        .eq("active", True)
        .order("name")
        .execute()
        .data
        or []
    )
    return {"clients": clients, "professionals": professionals, "services": services}


@router.get("")
def list_appointments(
    start: datetime = Query(...),
    end: datetime = Query(...),
    profile=Depends(client_manager),
):
    start = _aware(start)
    end = _aware(end)
    if end <= start or end - start > timedelta(days=40):
        raise HTTPException(
            status_code=400,
            detail="Intervalo de consulta inválido (máximo de 40 dias).",
        )
    result = (
        get_admin_client()
        .table("appointments")
        .select(
            "id,client_id,professional_id,service_id,starts_at,ends_at,status,price_at_booking,duration_at_booking,client_notes,internal_notes,clients(full_name,phone),professionals(display_name),services(name)"
        )
        .lt("starts_at", end.isoformat())
        .gt("ends_at", start.isoformat())
        .order("starts_at")
        .execute()
    )
    return result.data or []


@router.post("", status_code=status.HTTP_201_CREATED)
def create_appointment(payload: AppointmentInput, profile=Depends(client_manager)):
    db = get_admin_client()
    starts_at = _aware(payload.starts_at)
    now = datetime.now(TZ)
    if starts_at <= now:
        raise HTTPException(status_code=400, detail="Escolha um horário futuro.")

    service_res = (
        db.table("services")
        .select("id,name,duration_minutes,price,buffer_minutes,active")
        .eq("id", payload.service_id)
        .maybe_single()
        .execute()
    )
    professional_res = (
        db.table("professionals")
        .select("id,display_name,active")
        .eq("id", payload.professional_id)
        .maybe_single()
        .execute()
    )
    client_res = (
        db.table("clients")
        .select("id")
        .eq("id", payload.client_id)
        .maybe_single()
        .execute()
    )
    service, professional = service_res.data, professional_res.data
    if not service or not service.get("active"):
        raise HTTPException(
            status_code=404, detail="Serviço não encontrado ou inativo."
        )
    if not professional or not professional.get("active"):
        raise HTTPException(
            status_code=404, detail="Profissional não encontrado ou inativo."
        )
    if not client_res.data:
        raise HTTPException(status_code=404, detail="Cliente não encontrado.")

    relation = (
        db.table("professional_services")
        .select("professional_id")
        .eq("professional_id", payload.professional_id)
        .eq("service_id", payload.service_id)
        .execute()
        .data
        or []
    )
    if not relation:
        raise HTTPException(
            status_code=400,
            detail="Este profissional não está habilitado para o serviço selecionado.",
        )

    duration = int(service["duration_minutes"])
    occupied_minutes = duration + int(service.get("buffer_minutes") or 0)
    ends_at = starts_at + timedelta(minutes=occupied_minutes)
    local_start, local_end = starts_at.astimezone(TZ), ends_at.astimezone(TZ)
    if local_start.date() != local_end.date():
        raise HTTPException(
            status_code=400, detail="O agendamento precisa terminar no mesmo dia."
        )

    weekday = local_start.weekday()
    # Python: Monday=0; schema: Sunday=0.
    schema_weekday = (weekday + 1) % 7
    hours = (
        db.table("working_hours")
        .select("starts_at,ends_at")
        .eq("professional_id", payload.professional_id)
        .eq("weekday", schema_weekday)
        .eq("active", True)
        .execute()
        .data
        or []
    )
    start_clock, end_clock = local_start.time().replace(
        tzinfo=None
    ), local_end.time().replace(tzinfo=None)
    fits = any(
        time.fromisoformat(h["starts_at"]) <= start_clock
        and time.fromisoformat(h["ends_at"]) >= end_clock
        for h in hours
    )
    if not fits:
        raise HTTPException(
            status_code=400,
            detail="O horário está fora do expediente cadastrado deste profissional.",
        )

    time_off = (
        db.table("time_off")
        .select("id")
        .eq("professional_id", payload.professional_id)
        .lt("starts_at", ends_at.isoformat())
        .gt("ends_at", starts_at.isoformat())
        .limit(1)
        .execute()
        .data
        or []
    )
    if time_off:
        raise HTTPException(
            status_code=409, detail="O profissional possui bloqueio neste horário."
        )

    data = {
        "client_id": payload.client_id,
        "professional_id": payload.professional_id,
        "service_id": payload.service_id,
        "starts_at": starts_at.isoformat(),
        "ends_at": ends_at.isoformat(),
        "status": "pending",
        "price_at_booking": service["price"],
        "duration_at_booking": duration,
        "client_notes": payload.client_notes,
        "created_by": profile["id"],
    }
    try:
        created = db.table("appointments").insert(data).execute().data
        if not created:
            raise RuntimeError("Insert sem retorno")
        return created[0]
    except Exception as exc:
        # A constraint de exclusão do PostgreSQL é a última barreira contra corrida entre requisições.
        raise HTTPException(
            status_code=409,
            detail="Este horário acabou de ser ocupado. Atualize a agenda e escolha outro.",
        ) from exc


@router.patch("/{appointment_id}/status")
def update_appointment_status(
    appointment_id: str, payload: StatusInput, profile=Depends(client_manager)
):
    db = get_admin_client()
    changes = {"status": payload.status.value}
    if payload.internal_notes is not None:
        changes["internal_notes"] = payload.internal_notes
    try:
        result = (
            db.table("appointments").update(changes).eq("id", appointment_id).execute()
        )
        if not result.data:
            raise HTTPException(status_code=404, detail="Agendamento não encontrado.")
        return result.data[0]
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=400, detail="Não foi possível atualizar o agendamento."
        ) from exc


def _aware(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=TZ)
    return value.astimezone(TZ)
