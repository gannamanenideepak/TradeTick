"""Application configuration and LangSmith environment initialization."""

import os
from pathlib import Path
from dotenv import load_dotenv
from pydantic_settings import BaseSettings

ROOT_DIR = Path(__file__).resolve().parent.parent
ENV_FILE = ROOT_DIR / ".env"

# Load .env before initializing LangChain / LangSmith
if ENV_FILE.exists():
    load_dotenv(ENV_FILE)


class Settings(BaseSettings):
    """Runtime settings loaded from environment variables or .env."""

    google_api_key: str = ""
    twelvedata_api_key: str = ""
    finnhub_api_key: str = ""
    alpaca_api_key: str = ""
    alpaca_secret_key: str = ""
    alpaca_base_url: str = "https://paper-api.alpaca.markets"

    langsmith_tracing: str = "true"
    langsmith_api_key: str = ""
    langsmith_project: str = "trader-agent"
    langsmith_endpoint: str = "https://api.smith.langchain.com"

    db_path: str = str(ROOT_DIR / "backend" / "data" / "trader_agent.db")
    gemini_model: str = "google_genai:gemini-3.5-flash-lite"

    model_config = {
        "env_file": str(ENV_FILE),
        "env_file_encoding": "utf-8",
        "extra": "ignore",
    }


settings = Settings()


def configure_langsmith() -> bool:
    """Configure LangSmith environment variables before any LangChain calls.

    Returns True if tracing is enabled with a non-empty API key.
    """
    if settings.langsmith_api_key and settings.langsmith_tracing.lower() == "true":
        os.environ["LANGSMITH_TRACING"] = "true"
        os.environ["LANGSMITH_API_KEY"] = settings.langsmith_api_key
        os.environ["LANGSMITH_PROJECT"] = settings.langsmith_project
        os.environ["LANGSMITH_ENDPOINT"] = settings.langsmith_endpoint
        return True
    os.environ["LANGSMITH_TRACING"] = "false"
    return False


LANGSMITH_ENABLED = configure_langsmith()


def get_api_key_status() -> dict[str, dict[str, str | bool]]:
    """Return configuration status (never exposing raw secret values)."""
    return {
        "google_gemini": {
            "configured": bool(settings.google_api_key),
            "env_var": "GOOGLE_API_KEY",
            "url": "https://aistudio.google.com/app/apikey",
        },
        "twelvedata": {
            "configured": bool(settings.twelvedata_api_key),
            "env_var": "TWELVEDATA_API_KEY",
            "url": "https://twelvedata.com/account/api-keys",
        },
        "finnhub": {
            "configured": bool(settings.finnhub_api_key),
            "env_var": "FINNHUB_API_KEY",
            "url": "https://finnhub.io/dashboard",
        },
        "alpaca": {
            "configured": bool(settings.alpaca_api_key and settings.alpaca_secret_key),
            "env_var": "ALPACA_API_KEY / ALPACA_SECRET_KEY",
            "url": "https://app.alpaca.markets/paper/dashboard/overview",
        },
        "langsmith": {
            "configured": bool(settings.langsmith_api_key),
            "env_var": "LANGSMITH_API_KEY",
            "url": "https://smith.langchain.com/settings",
        },
    }
