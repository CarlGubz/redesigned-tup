"""
Thin, dependency-free LLM client.

Every provider is called over plain HTTPS with `httpx`, so switching models is a
.env change (LLM_PROVIDER / LLM_MODEL / *_API_KEY) and no SDK upgrades are needed.

Supported LLM_PROVIDER values:
    openai, azure_openai, anthropic, gemini, ollama, openai_compatible, offline
"""
from __future__ import annotations

import logging
from dataclasses import dataclass

import httpx
from django.conf import settings

logger = logging.getLogger(__name__)

DEFAULT_MODELS = {
    "openai": "gpt-4o-mini",
    "anthropic": "claude-haiku-5-5",
    "gemini": "gemini-2.5-flash",
    "ollama": "llama3.1",
    "openai_compatible": "",
    "azure_openai": "",  # Azure uses the deployment name instead
}


class LLMError(Exception):
    pass


class LLMNotConfigured(LLMError):
    pass


@dataclass
class LLMResult:
    text: str
    provider: str
    model: str


Message = dict[str, str]  # {"role": "user" | "assistant", "content": "..."}


def _cfg(key: str):
    return settings.CHATBOT[key]


def _model(provider: str) -> str:
    return _cfg("MODEL") or DEFAULT_MODELS.get(provider, "")


def _post(url: str, *, headers: dict, json: dict, params: dict | None = None) -> dict:
    try:
        resp = httpx.post(url, headers=headers, json=json, params=params, timeout=_cfg("TIMEOUT"))
    except httpx.HTTPError as exc:
        raise LLMError(f"Network error calling LLM: {exc}") from exc
    if resp.status_code >= 400:
        # Never log request bodies/headers (they carry the API key)
        raise LLMError(f"LLM provider returned HTTP {resp.status_code}: {resp.text[:300]}")
    return resp.json()


# ------------------------------- providers -------------------------------- #
def _openai_style(base_url: str, api_key: str, model: str, system: str, messages: list[Message], extra_headers=None) -> str:
    headers = {"Content-Type": "application/json", **(extra_headers or {})}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    data = _post(
        f"{base_url.rstrip('/')}/chat/completions",
        headers=headers,
        json={
            "model": model,
            "messages": [{"role": "system", "content": system}, *messages],
            "temperature": _cfg("TEMPERATURE"),
            "max_tokens": _cfg("MAX_TOKENS"),
        },
    )
    return data["choices"][0]["message"]["content"]


def _openai(system, messages):
    key = _cfg("OPENAI_API_KEY")
    if not key:
        raise LLMNotConfigured("OPENAI_API_KEY is not set")
    return _openai_style(_cfg("OPENAI_BASE_URL"), key, _model("openai"), system, messages)


def _openai_compatible(system, messages):
    base = _cfg("COMPATIBLE_BASE_URL")
    if not base or not _model("openai_compatible"):
        raise LLMNotConfigured("OPENAI_COMPATIBLE_BASE_URL and LLM_MODEL must be set")
    return _openai_style(base, _cfg("COMPATIBLE_API_KEY"), _model("openai_compatible"), system, messages)


def _azure_openai(system, messages):
    key, endpoint, deployment = _cfg("AZURE_OPENAI_API_KEY"), _cfg("AZURE_OPENAI_ENDPOINT"), _cfg("AZURE_OPENAI_DEPLOYMENT")
    if not (key and endpoint and deployment):
        raise LLMNotConfigured("AZURE_OPENAI_API_KEY, AZURE_OPENAI_ENDPOINT and AZURE_OPENAI_DEPLOYMENT must be set")
    data = _post(
        f"{endpoint.rstrip('/')}/openai/deployments/{deployment}/chat/completions",
        params={"api-version": _cfg("AZURE_OPENAI_API_VERSION")},
        headers={"api-key": key, "Content-Type": "application/json"},
        json={
            "messages": [{"role": "system", "content": system}, *messages],
            "temperature": _cfg("TEMPERATURE"),
            "max_tokens": _cfg("MAX_TOKENS"),
        },
    )
    return data["choices"][0]["message"]["content"]


def _anthropic(system, messages):
    key = _cfg("ANTHROPIC_API_KEY")
    if not key:
        raise LLMNotConfigured("ANTHROPIC_API_KEY is not set")
    data = _post(
        f"{_cfg('ANTHROPIC_BASE_URL').rstrip('/')}/v1/messages",
        headers={"x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json"},
        json={
            "model": _model("anthropic"),
            "system": system,
            "messages": messages,
            "max_tokens": _cfg("MAX_TOKENS"),
            "temperature": _cfg("TEMPERATURE"),
        },
    )
    return "".join(block.get("text", "") for block in data.get("content", []) if block.get("type") == "text")


def _gemini(system, messages):
    key = _cfg("GEMINI_API_KEY")
    if not key:
        raise LLMNotConfigured("GEMINI_API_KEY is not set")
    model = _model("gemini")
    data = _post(
        f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
        headers={"x-goog-api-key": key, "Content-Type": "application/json"},
        json={
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": [
                {"role": "model" if m["role"] == "assistant" else "user", "parts": [{"text": m["content"]}]} for m in messages
            ],
            "generationConfig": {"temperature": _cfg("TEMPERATURE"), "maxOutputTokens": _cfg("MAX_TOKENS")},
        },
    )
    parts = data["candidates"][0]["content"]["parts"]
    return "".join(p.get("text", "") for p in parts)


def _ollama(system, messages):
    data = _post(
        f"{_cfg('OLLAMA_BASE_URL').rstrip('/')}/api/chat",
        headers={"Content-Type": "application/json"},
        json={
            "model": _model("ollama"),
            "stream": False,
            "messages": [{"role": "system", "content": system}, *messages],
            "options": {"temperature": _cfg("TEMPERATURE"), "num_predict": _cfg("MAX_TOKENS")},
        },
    )
    return data["message"]["content"]


PROVIDERS = {
    "openai": _openai,
    "openai_compatible": _openai_compatible,
    "azure_openai": _azure_openai,
    "anthropic": _anthropic,
    "gemini": _gemini,
    "ollama": _ollama,
}


def active_provider() -> str:
    return _cfg("PROVIDER")


def generate(system: str, messages: list[Message]) -> LLMResult:
    provider = active_provider()
    if provider == "offline" or provider not in PROVIDERS:
        raise LLMNotConfigured(f"LLM provider '{provider}' is offline or unknown")
    text = PROVIDERS[provider](system, messages).strip()
    if not text:
        raise LLMError("LLM returned an empty response")
    model = _cfg("AZURE_OPENAI_DEPLOYMENT") if provider == "azure_openai" else _model(provider)
    return LLMResult(text=text, provider=provider, model=model)
