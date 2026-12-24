"""The real ONNX embedder on a hand-made two-word model: a lookup table written as ONNX
protobuf and a word-level tokenizer. Checks pooling, padding and normalization without
downloading anything (RAD-203)."""

import math
import struct
from pathlib import Path

import pytest
from tokenizers import Tokenizer
from tokenizers.models import WordLevel
from tokenizers.pre_tokenizers import Whitespace

from radicle.platform.services import embedder

VOCAB = {"<pad>": 0, "[UNK]": 1, "invoice": 2, "due": 3, "roses": 4, "query": 5, ":": 6}
TABLE = [[0, 0, 0], [0, 0, 1], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 0.1], [0, 0, 0.1]]


def _varint(n: int) -> bytes:
    out = b""
    while True:
        byte, n = n & 0x7F, n >> 7
        out += bytes([byte | (0x80 if n else 0)])
        if not n:
            return out


def _int(field: int, value: int) -> bytes:
    return _varint(field << 3) + _varint(value)


def _msg(field: int, body: bytes | str) -> bytes:
    data = body.encode() if isinstance(body, str) else body
    return _varint(field << 3 | 2) + _varint(len(data)) + data


def _value(name: str, elem: int, dims: list[str | int]) -> bytes:
    shape = b"".join(_msg(1, _int(1, d) if isinstance(d, int) else _msg(2, d)) for d in dims)
    return _msg(1, name) + _msg(2, _msg(1, _int(1, elem) + _msg(2, shape)))


def _model(path: Path) -> None:
    """ModelProto: last_hidden_state = Gather(table, input_ids)."""
    table = struct.pack(f"<{len(TABLE) * 3}f", *[x for row in TABLE for x in row])
    tensor = _int(1, len(TABLE)) + _int(1, 3) + _int(2, 1) + _msg(8, "table") + _msg(9, table)
    node = _msg(1, "table") + _msg(1, "input_ids") + _msg(2, "last_hidden_state")
    graph = (
        _msg(1, node + _msg(4, "Gather"))
        + _msg(2, "tiny")
        + _msg(5, tensor)
        + _msg(11, _value("input_ids", 7, ["b", "s"]))
        + _msg(11, _value("attention_mask", 7, ["b", "s"]))
        + _msg(12, _value("last_hidden_state", 1, ["b", "s", 3]))
    )
    path.write_bytes(_int(1, 8) + _msg(7, graph) + _msg(8, _int(2, 13)))


def _spec() -> embedder.ModelSpec:
    return embedder.ModelSpec(
        id="tiny",
        name="Tiny",
        repo="example/tiny",
        revision="0" * 40,
        license="MIT",
        languages=1,
        dims=3,
        max_tokens=8,
        query_prefix="query: ",
        passage_prefix="",
        files=(
            embedder.ModelFile("model.onnx", "model.onnx", 1, ""),
            embedder.ModelFile("tokenizer.json", "tokenizer.json", 1, ""),
        ),
    )


def test_mean_pooling_ignores_padding_and_vectors_are_unit_length(tmp_path: Path) -> None:
    _model(tmp_path / "model.onnx")
    tokenizer = Tokenizer(WordLevel(VOCAB, unk_token="[UNK]"))
    tokenizer.pre_tokenizer = Whitespace()
    tokenizer.save(tmp_path / "tokenizer.json")
    spec = _spec()
    onnx = embedder.OnnxEmbedder(spec, tmp_path)
    alone, padded = onnx._run(["invoice"]), onnx._run(["invoice", "due due roses x"])
    assert alone[0] == padded[0] == [1.0, 0.0, 0.0]
    assert all(math.isclose(math.hypot(*v), 1.0, abs_tol=1e-6) for v in padded)
    [query] = onnx._run(["query: invoice"])
    assert query[0] > 0.97 and query[2] > 0  # the prefix tokens count, lightly


async def test_missing_files_say_how_to_fix_it(tmp_path: Path) -> None:
    with pytest.raises(embedder.EmbedderUnavailable, match="Download it again"):
        await embedder.OnnxEmbedder(_spec(), tmp_path).embed_queries(["hola"])


def test_the_catalog_is_pinned_and_picks_files_for_this_cpu() -> None:
    assert embedder.DEFAULT_MODEL in embedder.CATALOG
    for spec in (s for s in embedder.CATALOG.values() if not s.ollama):
        assert len(spec.revision) == 40 and all(len(f.sha256) == 64 for f in spec.files)
        assert sorted(f.name for f in spec.files_here()) == ["model.onnx", "tokenizer.json"]
