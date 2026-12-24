"""Radicle calls no language model (ADR 0052, ADR 0057). Local embedding models are fine."""

import re
from pathlib import Path

import radicle

BACKEND = Path(radicle.__file__).resolve().parent
CLIENTS = re.compile(
    r"^\s*(?:import|from)\s+"
    r"(anthropic|openai|litellm|langchain\w*|llama_index|llama_cpp|ollama|mistralai|cohere|groq|"
    r"google\.generativeai|google\.genai|vertexai|transformers|vllm|instructor|dspy)\b",
    re.MULTILINE,
)
APIS = re.compile(
    r"api\.anthropic\.com|api\.openai\.com|openai\.azure\.com|openrouter\.ai|api\.mistral\.ai|"
    r"api\.cohere\.|api\.groq\.com|generativelanguage\.googleapis\.com|bedrock-runtime|"
    r"/chat/completions|/v1/(?:messages|responses|completions)\b|:11434|"
    r"/api/(?:generate|chat|pull)\b",
)
# The one door to this computer's Ollama: it lists models and asks for embeddings (ADR 0063).
OLLAMA = "platform/services/ollama.py"


def problems(source: str) -> list[str]:
    return [m.group(0).strip() for rule in (CLIENTS, APIS) for m in rule.finditer(source)]


def test_no_module_calls_a_language_model() -> None:
    found = {
        str(path.relative_to(BACKEND)): hits
        for path in sorted(BACKEND.rglob("*.py"))
        if (hits := problems(path.read_text(encoding="utf-8")))
        and str(path.relative_to(BACKEND)) != OLLAMA
    }
    assert not found, f"Radicle never calls a language model (ADR 0052): {found}"


def test_ollama_is_only_asked_for_its_models_and_for_embeddings() -> None:
    source = (BACKEND / OLLAMA).read_text(encoding="utf-8")
    assert set(problems(source)) == {":11434"}
    assert set(re.findall(r"/api/\w+", source)) == {"/api/tags", "/api/embed"}


def test_no_dependency_is_a_model_client() -> None:
    declared = (BACKEND.parent / "pyproject.toml").read_text(encoding="utf-8")
    names = re.findall(r'^\s*"([A-Za-z0-9_.-]+)', declared, re.MULTILINE)
    assert names
    assert not {n.lower() for n in names} & {"anthropic", "openai", "litellm", "ollama", "cohere"}


def test_the_rule_catches_a_client_and_an_api() -> None:
    assert problems("from openai import AsyncOpenAI\n") == ["from openai"]
    assert problems('URL = "https://api.anthropic.com/v1/messages"\n')
    assert problems('await client.post("/api/generate", json=body)\n')
    assert problems("import onnxruntime\nfrom radicle.platform.services import embeddings\n") == []
