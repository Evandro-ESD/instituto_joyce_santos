from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field
from app.api.dependencies import client_manager
from app.core.supabase import get_admin_client

router = APIRouter(prefix="/clients", tags=["Clientes"])


class ClientInput(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    phone: str = Field(min_length=8, max_length=30)
    email: Optional[str] = Field(default=None, max_length=254)
    notes: Optional[str] = Field(default=None, max_length=2000)


class ClientUpdate(ClientInput):
    pass


@router.get("")
def list_clients(
    q: str = Query(default="", max_length=100), profile=Depends(client_manager)
):
    query = (
        get_admin_client()
        .table("clients")
        .select("id, full_name, phone, email, notes, created_at")
        .order("full_name")
    )
    if q.strip():
        term = q.strip().replace(",", " ")
        query = query.or_(
            f"full_name.ilike.%{term}%,phone.ilike.%{term}%,email.ilike.%{term}%"
        )
    result = query.limit(200).execute()
    return result.data or []


@router.post("", status_code=status.HTTP_201_CREATED)
def create_client(payload: ClientInput, profile=Depends(client_manager)):
    data = payload.model_dump(exclude_none=True)
    try:
        result = get_admin_client().table("clients").insert(data).execute()
        return result.data[0]
    except Exception as exc:
        raise HTTPException(
            status_code=400, detail="Não foi possível cadastrar o cliente."
        ) from exc


@router.put("/{client_id}")
def update_client(
    client_id: str, payload: ClientUpdate, profile=Depends(client_manager)
):
    try:
        result = (
            get_admin_client()
            .table("clients")
            .update(payload.model_dump())
            .eq("id", client_id)
            .execute()
        )
        if not result.data:
            raise HTTPException(status_code=404, detail="Cliente não encontrado.")
        return result.data[0]
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=400, detail="Não foi possível atualizar o cliente."
        ) from exc
