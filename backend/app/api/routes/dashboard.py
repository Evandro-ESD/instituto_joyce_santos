from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends
from postgrest.types import CountMethod
from app.api.dependencies import current_profile

router = APIRouter(prefix="/dashboard", tags=["Painel"])


@router.get("/summary")
def summary(profile=Depends(current_profile)):
    # Retorna contagens reais do banco para o dia atual.
    # Os dados pessoais de clientes não são expostos neste resumo.
    from app.core.supabase import get_admin_client

    start = datetime.now(timezone.utc).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    end = start + timedelta(days=1)
    client = get_admin_client()

    appointments = (
        client.table("appointments")
        .select("id,status", count=CountMethod.exact)
        .gte("starts_at", start.isoformat())
        .lt("starts_at", end.isoformat())
        .execute()
    )
    clients = client.table("clients").select("id", count=CountMethod.exact).execute()
    professionals = (
        client.table("professionals")
        .select("id", count=CountMethod.exact)
        .eq("active", True)
        .execute()
    )

    rows = appointments.data or []
    return {
        "date": start.date().isoformat(),
        "appointments_today": appointments.count or 0,
        "pending_today": sum(1 for row in rows if row.get("status") == "pending"),
        "clients_total": clients.count or 0,
        "professionals_active": professionals.count or 0,
        "user": {
            "id": profile["id"],
            "name": profile["full_name"],
            "role": profile["role"],
        },
    }
