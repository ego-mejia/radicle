"""Local embedding models (RAD-203): the catalog the admin picks from and the ONNX runner.
Each model Radicle downloads is pinned to a commit of its authors' own repository, with every
file's size and SHA-256, so it is checked before it is used. Vectors are computed on the CPU,
offline; Radicle never calls an LLM for this. Two more run in the computer's own Ollama
(RAD-216, `ollama.py`)."""

import asyncio
import platform
import threading
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Protocol

from radicle.platform.errors import ProblemError

BATCH = 16


@dataclass(frozen=True)
class ModelFile:
    name: str  # where it goes in the model's folder
    path: str  # where it is in the repo
    size: int
    sha256: str
    machine: str | None = None  # "arm64" or "x86_64" when the file depends on the CPU


@dataclass(frozen=True)
class ModelSpec:
    id: str
    name: str
    repo: str
    license: str
    languages: int  # how many languages it was trained on, per its model card
    dims: int
    max_tokens: int
    query_prefix: str
    passage_prefix: str
    revision: str = ""  # pinned commit, so a file never changes under us
    files: tuple[ModelFile, ...] = ()
    ollama: str | None = None  # its name there, when Ollama keeps it and runs it
    ollama_size: int = 0

    def files_here(self) -> list[ModelFile]:
        machine = "arm64" if platform.machine().lower() in ("arm64", "aarch64") else "x86_64"
        return [f for f in self.files if f.machine in (None, machine)]

    @property
    def size(self) -> int:
        return self.ollama_size or sum(f.size for f in self.files_here())


def _e5(
    size: str, revision: str, dims: int, model: tuple[int, str], tok: tuple[int, str]
) -> ModelSpec:
    return ModelSpec(
        id=f"multilingual-e5-{size}",
        name=f"Multilingual E5 {size}",
        repo=f"intfloat/multilingual-e5-{size}",
        revision=revision,
        license="MIT",
        languages=100,
        dims=dims,
        max_tokens=512,
        query_prefix="query: ",
        passage_prefix="passage: ",
        files=(
            ModelFile("model.onnx", "onnx/model.onnx", *model),
            ModelFile("tokenizer.json", "onnx/tokenizer.json", *tok),
        ),
    )


MINILM_REPO = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
CATALOG: dict[str, ModelSpec] = {
    spec.id: spec
    for spec in (
        _e5(
            "small",
            "614241f622f53c4eeff9890bdc4f31cfecc418b3",
            384,
            (470268510, "ca456c06b3a9505ddfd9131408916dd79290368331e7d76bb621f1cba6bc8665"),
            (17082730, "0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39"),
        ),
        _e5(
            "base",
            "d128750597153bb5987e10b1c3493a34e5a4502a",
            768,
            (1110059084, "84a4d426f7e87a6bf5bf195f0bae2c4a7d15f675b23ca96f42fab8326d7a77aa"),
            (17082660, "62c24cdc13d4c9952d63718d6c9fa4c287974249e16b7ade6d5a85e7bbb75626"),
        ),
        ModelSpec(
            id="paraphrase-multilingual-minilm",
            name="Paraphrase multilingual MiniLM",
            repo=MINILM_REPO,
            revision="e8f8c211226b894fcb81acc59f3b34ba3efd5f42",
            license="Apache-2.0",
            languages=50,
            dims=384,
            max_tokens=128,
            query_prefix="",
            passage_prefix="",
            files=(
                ModelFile(
                    "model.onnx",
                    "onnx/model_qint8_arm64.onnx",
                    118412398,
                    "783fea82d71a58179b830a4dbd2d58447e640609e98eedf9ffa12622d375a672",
                    "arm64",
                ),
                ModelFile(
                    "model.onnx",
                    "onnx/model_quint8_avx2.onnx",
                    118453870,
                    "98a01d88b7de996cdea58c32ca71208c09968d143798814b2ea09d3439dc334f",
                    "x86_64",
                ),
                ModelFile(
                    "tokenizer.json",
                    "tokenizer.json",
                    9081518,
                    "2c3387be76557bd40970cec13153b3bbf80407865484b209e655e5e4729076b8",
                ),
            ),
        ),
        ModelSpec(
            id="ollama-qwen3-embedding-4b",
            name="Qwen3 Embedding 4B",
            repo="Qwen/Qwen3-Embedding-4B",
            license="Apache-2.0",
            languages=100,
            dims=1536,  # of its 2560: a vector index takes 2000 at most (ADR 0063)
            max_tokens=32768,
            query_prefix="Instruct: Given a web search query, retrieve relevant passages that "
            "answer the query\nQuery:",
            passage_prefix="",
            ollama="qwen3-embedding:4b",
            ollama_size=2496704041,
        ),
        ModelSpec(
            id="ollama-embeddinggemma",
            name="EmbeddingGemma",
            repo="google/embeddinggemma-300m",
            license="Gemma",
            languages=100,
            dims=768,
            max_tokens=2048,
            query_prefix="task: search result | query: ",
            passage_prefix="title: none | text: ",
            ollama="embeddinggemma",
            ollama_size=621875917,
        ),
    )
}
DEFAULT_MODEL = "multilingual-e5-small"


class EmbedderUnavailable(ProblemError):
    status = 503
    code = "embedder_unavailable"


class Embedder(Protocol):
    """Turns text into unit vectors. Queries and passages differ for models trained that way."""

    key: str
    dims: int

    async def embed_queries(self, texts: Sequence[str]) -> list[list[float]]: ...

    async def embed_passages(self, texts: Sequence[str]) -> list[list[float]]: ...


class OnnxEmbedder:
    """A model run with ONNX Runtime on the CPU: tokenize, run, mean-pool, normalize."""

    def __init__(self, spec: ModelSpec, folder: Path) -> None:
        self.key, self.dims = spec.id, spec.dims
        self._spec, self._folder = spec, folder
        self._session: Any = None
        self._tokenizer: Any = None
        self._options: dict[str, Any] = {}
        self._lock = threading.Lock()

    def _load(self) -> None:
        try:  # Imported here: onnxruntime needs macOS 14, and most requests never embed.
            import onnxruntime
            from tokenizers import Padding, Tokenizer, Truncation
        except (ImportError, OSError) as exc:
            raise EmbedderUnavailable(
                "Local models can't run on this machine (ONNX Runtime needs macOS 14 or a "
                f"64-bit Linux). Search keeps working by words. ({exc})"
            ) from exc
        if not all((self._folder / f.name).exists() for f in self._spec.files_here()):
            raise EmbedderUnavailable(
                f"The files of {self._spec.name} are missing. Download it again in Admin."
            )
        tokenizer = Tokenizer.from_file(self._folder / "tokenizer.json").compile()
        pad = next((t for t in ("<pad>", "[PAD]") if tokenizer.token_to_id(t) is not None), None)
        self._options = {
            "padding": Padding(pad_id=tokenizer.token_to_id(pad) or 0, pad_token=pad)
            if pad
            else Padding(),
            "truncation": Truncation(max_length=self._spec.max_tokens),
        }
        options = onnxruntime.SessionOptions()
        options.intra_op_num_threads = 2
        options.inter_op_num_threads = 1
        self._session = onnxruntime.InferenceSession(
            str(self._folder / "model.onnx"), options, providers=["CPUExecutionProvider"]
        )
        self._tokenizer = tokenizer

    def _run(self, texts: list[str]) -> list[list[float]]:
        import numpy as np

        with self._lock:
            if self._session is None:
                self._load()
            out: list[list[float]] = []
            names = {i.name for i in self._session.get_inputs()}
            for start in range(0, len(texts), BATCH):
                encoded = self._tokenizer.encode_batch(
                    texts[start : start + BATCH], **self._options
                )
                ids = np.array([e.ids for e in encoded], dtype=np.int64)
                mask = np.array([e.attention_mask for e in encoded], dtype=np.int64)
                feed = {"input_ids": ids, "attention_mask": mask}
                if "token_type_ids" in names:
                    feed["token_type_ids"] = np.zeros_like(ids)
                hidden = self._session.run(None, feed)[0]
                weights = mask[..., None].astype(np.float32)
                pooled = (hidden * weights).sum(axis=1) / np.clip(weights.sum(axis=1), 1e-9, None)
                pooled /= np.clip(np.linalg.norm(pooled, axis=1, keepdims=True), 1e-12, None)
                out += pooled.astype(float).tolist()
            return out

    async def embed_queries(self, texts: Sequence[str]) -> list[list[float]]:
        return await asyncio.to_thread(self._run, [self._spec.query_prefix + t for t in texts])

    async def embed_passages(self, texts: Sequence[str]) -> list[list[float]]:
        return await asyncio.to_thread(self._run, [self._spec.passage_prefix + t for t in texts])
