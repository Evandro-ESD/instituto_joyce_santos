from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import get_settings
from app.api.routes import health, dashboard, clients, appointments, management

settings = get_settings()
# Debug apagar
print("URL:", settings.supabase_url)
print("Prefixo da chave:", settings.supabase_anon_key[:15])
print("Tamanho da chave:", len(settings.supabase_anon_key))
# Debug apagar


app = FastAPI(
    title="Instituto Joyce Santos API",
    version="0.1.0",
    description="API administrativa para agenda e gestão do salão.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(health.router, prefix="/api/v1")
app.include_router(dashboard.router, prefix="/api/v1")
app.include_router(clients.router, prefix="/api/v1")
app.include_router(appointments.router, prefix="/api/v1")
app.include_router(management.router, prefix="/api/v1")


@app.get("/")
def root():
    return {"application": "Instituto Joyce Santos", "docs": "/docs"}
