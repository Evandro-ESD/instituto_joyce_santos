from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from app.core.supabase import get_auth_client, get_admin_client

bearer_scheme = HTTPBearer(auto_error=False)


# def current_user(
#     credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
# ):
#     if credentials is None:
#         raise HTTPException(
#             status_code=status.HTTP_401_UNAUTHORIZED,
#             detail="Token de acesso não informado.",
#         )
#     try:
#         response = get_auth_client().auth.get_user(credentials.credentials)
#         if not response or not response.user:
#             raise HTTPException(
#                 status_code=status.HTTP_401_UNAUTHORIZED,
#                 detail="Token inválido ou expirado",
#             )
#         user = response.user
#         if user is None:
#             raise ValueError("Usuário não encontrado")
#         return user

#     except HTTPException:
#         raise
#     except Exception as exc:
#         # Registrar o erro real no log do backend.
#         raise HTTPException(
#             status_code=401,
#             detail="Sessão inválida ou expirada.",
#         ) from exc

# Teste temporário
from fastapi import HTTPException


def current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
):
    if credentials is None:
        raise HTTPException(status_code=401, detail="Token de acesso não informado.")

    try:
        response = get_auth_client().auth.get_user(credentials.credentials)

        if not response or not response.user:
            raise HTTPException(status_code=401, detail="Token inválido ou expirado.")

        return response.user

    except HTTPException:
        raise

    except Exception as erro:
        print(f"Erro ao validar sessão Supabase: {erro}")

        raise HTTPException(status_code=401, detail="Sessão inválida ou expirada.")


def current_profile(user=Depends(current_user)):
    try:
        result = (
            get_admin_client()
            .table("profiles")
            .select("id, full_name, role, active")
            .eq("id", user.id)
            .single()
            .execute()
        )
        profile = result.data
        if not profile or not profile.get("active"):
            raise ValueError("Perfil inativo")
        if profile.get("role") not in {"admin", "receptionist", "professional"}:
            raise HTTPException(
                status_code=403, detail="Acesso administrativo não autorizado."
            )
        return profile
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=403, detail="Perfil administrativo não configurado."
        )


def client_manager(profile=Depends(current_profile)):
    if profile.get("role") not in {"admin", "receptionist"}:
        raise HTTPException(
            status_code=403,
            detail="Seu perfil não pode gerenciar cadastros de clientes.",
        )
    return profile


def admin_manager(profile=Depends(current_profile)):
    if profile.get("role") != "admin":
        raise HTTPException(
            status_code=403,
            detail="Somente administradores podem alterar as configurações do instituto.",
        )
    return profile
