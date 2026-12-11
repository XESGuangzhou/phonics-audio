#!/usr/bin/env python3
"""Scan phonics-audio/audio/ and generate audio-manifest.json."""

from __future__ import annotations

import json
import re
import string
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AUDIO_DIR = ROOT / "audio"
MANIFEST_PATH = ROOT / "audio-manifest.json"

# Priority order: MP3 first, then M4A (AAC), WAV, OGG, AAC
EXT_PRIORITY = {
    ".mp3": 0,
    ".m4a": 1,
    ".wav": 2,
    ".ogg": 3,
    ".aac": 4,
}
NAME_PATTERN = re.compile(r"^([A-Za-z])([123])$")


def main() -> None:
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)

    # Pre-populate A-Z with empty slots so missing audio never breaks the UI
    letters: dict[str, dict[str, str | None]] = {
        ch: {"1": None, "2": None, "3": None} for ch in string.ascii_uppercase
    }
    chosen_prio: dict[tuple[str, str], int] = {}

    invalid_files: list[str] = []
    duplicate_warnings: list[str] = []

    for entry in sorted(AUDIO_DIR.iterdir(), key=lambda p: p.name.lower()):
        if not entry.is_file() or entry.name.startswith("."):
            continue
        if entry.suffix.lower() not in EXT_PRIORITY:
            invalid_files.append(entry.name)
            continue

        match = NAME_PATTERN.match(entry.stem)
        if not match:
            invalid_files.append(entry.name)
            continue

        letter = match.group(1).upper()
        slot = match.group(2)
        prio = EXT_PRIORITY[entry.suffix.lower()]
        rel_path = f"audio/{entry.name}"
        key = (letter, slot)

        if key in chosen_prio:
            existing = letters[letter][slot]
            if prio < chosen_prio[key]:
                duplicate_warnings.append(
                    f"重复音频 {letter}{slot}：优先使用 {entry.name}（替代 {existing}）"
                )
                letters[letter][slot] = rel_path
                chosen_prio[key] = prio
            else:
                duplicate_warnings.append(
                    f"重复音频 {letter}{slot}：忽略 {entry.name}（已保留 {existing}）"
                )
        else:
            letters[letter][slot] = rel_path
            chosen_prio[key] = prio

    total_slots = 26 * 3
    found_count = sum(
        1 for slots in letters.values() for val in slots.values() if val is not None
    )
    missing_slots = [
        f"{ch}{slot}"
        for ch, slots in letters.items()
        for slot, val in slots.items()
        if val is None
    ]

    manifest = {
        "version": 1,
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "stats": {
            "total": total_slots,
            "available": found_count,
            "missing": len(missing_slots),
        },
        "letters": letters,
    }

    MANIFEST_PATH.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    print(f"已生成资源清单: {MANIFEST_PATH}")
    print(f"已识别音频: {found_count} / {total_slots}")
    if invalid_files:
        print(f"[提示] 忽略不符合命名规则或格式的文件 ({len(invalid_files)}): {', '.join(invalid_files)}")
    if duplicate_warnings:
        print("[提示] 发现重复文件:")
        for w in duplicate_warnings:
            print(f"  - {w}")
    if missing_slots:
        preview = ", ".join(missing_slots[:12])
        suffix = f" ... 共 {len(missing_slots)} 个" if len(missing_slots) > 12 else ""
        print(f"[提示] 尚未提供的音频槽位: {preview}{suffix}")


if __name__ == "__main__":
    main()
