"""Сервер страницы с 3D-моделью: отдаёт файлы и передаёт вопросы посетителя в Claude API.

    pip install -r requirements.txt
    python server.py                  # http://127.0.0.1:8090

Доступ к API берёт SDK: из переменной ANTHROPIC_API_KEY или из входа `ant auth login`.
В браузер ключ не попадает. Настройки, все необязательные:

    SWITCH_CHAT_MODEL   модель для ответов, по умолчанию claude-haiku-5-5
    SWITCH_HOST         адрес, по умолчанию 127.0.0.1 (только этот компьютер)
    SWITCH_PORT         порт, по умолчанию 8090
"""

import asyncio
import json
import logging
import os
from pathlib import Path
from typing import Literal

import anthropic
import uvicorn
from fastapi import FastAPI
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator
from starlette.middleware.trustedhost import TrustedHostMiddleware

ROOT = Path(__file__).resolve().parent
MODEL = os.environ.get("SWITCH_CHAT_MODEL", "claude-haiku-5-5")
HOST = os.environ.get("SWITCH_HOST", "127.0.0.1")
PORT = int(os.environ.get("SWITCH_PORT", "8090"))
MAX_TOKENS = 8000  # вместе с размышлениями модели
PARALLEL = 4  # сколько вопросов сервер ведёт одновременно

log = logging.getLogger("switch-3d")


def load_data() -> dict:
    """Описания деталей лежат в js/parts.js: это JSON, присвоенный переменной."""
    text = (ROOT / "js" / "parts.js").read_text(encoding="utf-8")
    return json.loads(text[text.index("{") : text.rindex("}") + 1])


DATA = load_data()
PARTS = {part["id"]: part for part in DATA["parts"]}


# Правила и данные для ответа. js/chat.js собирает то же самое, поэтому менять
# текст нужно в обоих местах.
def rows(pairs: list) -> list[str]:
    return [f"{key}: {value}" for key, value in pairs]


def sheet(part: dict) -> str:
    lines = [
        f"Деталь: {part['name']}",
        f"Как определено: {DATA['basis'][part['basis']]}. {part['note']}",
    ]
    if "danger" in part:
        lines.append(f"Опасно: {part['danger']}")
    return "\n".join(lines + rows(part["text"]) + rows(part["specs"]))


def common_brief() -> str:
    """Одинаковая для всех вопросов часть: она попадает в кэш запросов."""
    device = DATA["device"]
    return "\n\n".join(
        [
            "\n".join(DATA["rules"]),
            "\n".join([f"Устройство: {device['name']}", *device["about"], *rows(device["specs"]), device["unseen"]]),
            "Все детали на модели: " + "; ".join(part["name"] for part in DATA["parts"]) + ".",
        ]
    )


def part_brief(part_id: str | None) -> str:
    if part_id is None:
        return "Деталь не выбрана: вопрос об устройстве в целом."
    part = PARTS[part_id]
    near = "\n\n".join(sheet(PARTS[link]) for link in part["links"])
    return f"Сейчас выбрана эта деталь.\n{sheet(part)}\n\nСоседние детали.\n\n{near}"


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=20_000)


class Ask(BaseModel):
    part: str | None = None
    question: str = Field(min_length=1, max_length=1_000)
    history: list[Turn] = Field(default_factory=list, max_length=8)

    @field_validator("part")
    @classmethod
    def known_part(cls, value: str | None) -> str | None:
        if value is not None and value not in PARTS:
            raise ValueError("нет такой детали")
        return value

    @field_validator("history")
    @classmethod
    def pairs(cls, value: list[Turn]) -> list[Turn]:
        if [turn.role for turn in value] != ["user", "assistant"] * (len(value) // 2):
            raise ValueError("история должна состоять из пар вопрос и ответ")
        return value


client = anthropic.AsyncAnthropic()
slots = asyncio.Semaphore(PARALLEL)
app = FastAPI(title="ZyXEL ES-2108", docs_url=None, redoc_url=None, openapi_url=None)
if HOST in ("127.0.0.1", "localhost"):
    # Чужой сайт не сможет обратиться к локальному серверу через подменённое имя
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])


def has_access() -> bool:
    return bool(client.api_key or client.auth_token or client.credentials)


@app.get("/api/status")
async def status() -> dict:
    return {"service": "switch-3d", "model": MODEL, "ready": has_access()}


def error_code(error: Exception) -> str:
    """Код ошибки, по которому страница выбирает понятный текст (js/chat.js)."""
    if isinstance(error, (anthropic.AuthenticationError, anthropic.PermissionDeniedError, anthropic.CredentialsError)):
        return "no_access"
    if isinstance(error, anthropic.NotFoundError):
        return "no_model"
    if isinstance(error, anthropic.RateLimitError):
        return "rate_limited"
    return "upstream_error"


async def answer(ask: Ask):
    """Ответ построчно: {"text": …} по мере появления, в конце {"done": …} или {"error": …}."""

    def line(**event) -> str:
        return json.dumps(event, ensure_ascii=False) + "\n"

    if not has_access():
        yield line(error="no_access")
        return
    system = [
        {"type": "text", "text": common_brief(), "cache_control": {"type": "ephemeral"}},
        {"type": "text", "text": part_brief(ask.part)},
    ]
    messages = [turn.model_dump() for turn in ask.history] + [{"role": "user", "content": ask.question}]
    try:
        async with slots, client.messages.stream(
            model=MODEL,
            max_tokens=MAX_TOKENS,
            system=system,
            messages=messages,
            output_config={"effort": "medium"},
        ) as stream:
            empty = True
            async for text in stream.text_stream:
                empty = False
                yield line(text=text)
            message = await stream.get_final_message()
    except Exception as error:  # ответ уже начат, поэтому об ошибке сообщаем строкой, а не кодом HTTP
        log.warning("Claude API: %s: %s", type(error).__name__, error)
        yield line(error=error_code(error))
        return
    if message.stop_reason == "refusal":
        yield line(error="refused")
    elif empty:
        yield line(error="empty_completion")
    else:
        yield line(done=True, truncated=message.stop_reason == "max_tokens")


@app.post("/api/ask")
async def ask_claude(ask: Ask) -> StreamingResponse:
    return StreamingResponse(answer(ask), media_type="application/x-ndjson", headers={"Cache-Control": "no-store"})


@app.get("/")
async def index() -> FileResponse:
    return FileResponse(ROOT / "index.html")


# Наружу отдаются только файлы страницы, а не вся папка
for folder in ("css", "js", "vendor"):
    app.mount(f"/{folder}", StaticFiles(directory=ROOT / folder), name=folder)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    if not has_access():
        log.warning("Нет доступа к Claude API: страница откроется, но вопросы работать не будут. См. README.md")
    uvicorn.run(app, host=HOST, port=PORT)
