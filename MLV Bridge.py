#!/usr/bin/env python3
"""MLV Bridge for DaVinci Resolve.

Run from Resolve's Workspace > Scripts menu. The script:
  1. converts selected MLV clips with MLV App's headless CinemaDNG exporter;
  2. imports the finished CinemaDNG folders into Resolve's current bin.

It can also import already-converted CinemaDNG folders.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

APP_NAME = "MLV Bridge"

MAC_APP_BINARY_CANDIDATES = (
    Path("/Applications/MLV App.app/Contents/MacOS/MLV App"),
    Path.home() / "Applications/MLV App.app/Contents/MacOS/MLV App",
)


# ---------------------------------------------------------------------------
# Small macOS dialogs. Resolve's embedded Python has no Tk or Qt bindings.
# ---------------------------------------------------------------------------


def _applescript_string(text: object) -> str:
    """Quote a value as an AppleScript string, including multi-line text."""
    pieces = []
    for line in str(text).split("\n"):
        line = line.replace("\\", "\\\\").replace('"', '\\"')
        pieces.append('"' + line + '"')
    return " & return & ".join(pieces) if pieces else '""'


def _run_osascript(source: str) -> str:
    result = subprocess.run(
        ["/usr/bin/osascript", "-e", source],
        capture_output=True,
        text=True,
    )
    if result.returncode != 0:
        message = (result.stderr or result.stdout or "AppleScript failed").strip()
        raise RuntimeError(message)
    return result.stdout.strip()


def _alert(message: str, title: str = APP_NAME) -> None:
    _run_osascript(
        "display alert "
        + _applescript_string(title)
        + " message "
        + _applescript_string(message)
        + ' as informational buttons {"OK"} default button "OK"'
    )


def _notify(message: str) -> None:
    try:
        _run_osascript(
            "display notification "
            + _applescript_string(message)
            + " with title "
            + _applescript_string(APP_NAME)
        )
    except (OSError, RuntimeError):
        # Notifications are only a convenience; headless runs may not have
        # access to Notification Center.
        pass


def _choose_action() -> str | None:
    source = (
        'display dialog "What do you want to do?" '
        'buttons {"Cancel", "Import CDNG", "Convert MLV"} '
        'default button "Convert MLV" cancel button "Cancel" '
        'with title "MLV Bridge" '
        'with icon note'
    )
    try:
        result = _run_osascript(
            "set d to " + source + "\nreturn button returned of d"
        )
    except RuntimeError as exc:
        if "User canceled" in str(exc) or "-128" in str(exc):
            return None
        raise
    return result


def _choose_files(prompt: str, multiple: bool = True) -> list[str]:
    extra = " with multiple selections allowed" if multiple else ""
    source = (
        "set chosen to choose file with prompt "
        + _applescript_string(prompt)
        + extra
        + '\nset out to ""\n'
        "repeat with f in chosen\n"
        "  set out to out & POSIX path of f & linefeed\n"
        "end repeat\n"
        "return out"
    )
    output = _run_osascript(source)
    return [line for line in output.splitlines() if line.strip()]


def _choose_folder(prompt: str, default: str | None = None) -> str | None:
    if default:
        Path(default).mkdir(parents=True, exist_ok=True)
        source = (
            "set defaultFolder to POSIX file " + _applescript_string(default) + "\n"
            "set chosen to choose folder with prompt "
            + _applescript_string(prompt)
            + " default location defaultFolder\n"
            "return POSIX path of chosen"
        )
    else:
        source = (
            "set chosen to choose folder with prompt "
            + _applescript_string(prompt)
            + "\nreturn POSIX path of chosen"
        )
    try:
        return _run_osascript(source)
    except RuntimeError as exc:
        if "User canceled" in str(exc) or "-128" in str(exc):
            return None
        raise


def _choose_folders(prompt: str) -> list[str]:
    source = (
        "set chosen to choose folder with prompt "
        + _applescript_string(prompt)
        + " with multiple selections allowed\n"
        "set out to \"\"\n"
        "repeat with f in chosen\n"
        "  set out to out & POSIX path of f & linefeed\n"
        "end repeat\n"
        "return out"
    )
    try:
        output = _run_osascript(source)
    except RuntimeError as exc:
        if "User canceled" in str(exc) or "-128" in str(exc):
            return []
        raise
    return [line for line in output.splitlines() if line.strip()]


# ---------------------------------------------------------------------------
# Configuration and discovery
# ---------------------------------------------------------------------------


def _config_file() -> Path:
    if sys.platform == "darwin":
        base = Path.home() / "Library" / "Application Support" / "MLV Bridge"
    else:
        base = Path.home() / ".config" / "mlv-bridge"
    return base / "config.json"


def _load_config() -> dict:
    config: dict = {}
    # A test/portable config next to the script takes precedence.
    # Resolve executes Scripts-menu entries without defining __file__.
    try:
        local_config = Path(__file__).resolve().with_name("mlv_bridge_config.json")
    except NameError:
        local_config = None
    for path in (local_config, _config_file()):
        if path is None:
            continue
        try:
            if path.is_file():
                config.update(json.loads(path.read_text(encoding="utf-8")))
        except (OSError, ValueError):
            continue
    return config


def _binary_from_app_path(value: str) -> Path:
    path = Path(value).expanduser()
    if path.is_dir() and path.suffix.lower() == ".app":
        return path / "Contents" / "MacOS" / "MLV App"
    return path


def _find_mlv_app(config: dict) -> Path | None:
    candidates: list[str] = []
    if os.environ.get("MLV_APP_BIN"):
        candidates.append(os.environ["MLV_APP_BIN"])
    if config.get("mlv_app"):
        candidates.append(str(config["mlv_app"]))
    candidates.extend(str(p) for p in MAC_APP_BINARY_CANDIDATES)

    for candidate in candidates:
        if not candidate:
            continue
        path = _binary_from_app_path(candidate)
        if path.is_file() and os.access(path, os.X_OK):
            return path
    return None


# ---------------------------------------------------------------------------
# Resolve integration
# ---------------------------------------------------------------------------


def _get_resolve():
    # When run from Resolve's Scripts menu, Resolve injects this global.
    resolve_object = globals().get("resolve")
    if resolve_object is not None:
        return resolve_object
    try:
        import DaVinciResolveScript as dvr_script  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            "Could not connect to DaVinci Resolve. Run this script from "
            "Workspace > Scripts inside Resolve, or use Resolve's built-in "
            "ResolvePython interpreter."
        ) from exc
    resolve_object = dvr_script.scriptapp("Resolve")
    if resolve_object is None:
        raise RuntimeError(
            "Could not connect to DaVinci Resolve. Make sure Resolve is running "
            "and external scripting is enabled."
        )
    return resolve_object


def _import_folders(resolve_object, folders: list[str]) -> list:
    """Import CinemaDNG folders into Resolve's current media pool bin."""
    media_storage = resolve_object.GetMediaStorage()
    # Resolve 21.x accepts MediaStorageItemInfo dictionaries. Older releases
    # accept plain path strings; fall back to those if the dict form fails.
    payload = [{"media": str(Path(folder))} for folder in folders]
    try:
        items = media_storage.AddItemListToMediaPool(payload)
    except TypeError:
        items = media_storage.AddItemListToMediaPool([str(folder) for folder in folders])
    return list(items or [])


# ---------------------------------------------------------------------------
# Conversion
# ---------------------------------------------------------------------------


def _convert_one(
    mlv_path: str,
    out_root: str,
    mlv_app: Path,
    receipt: str | None = None,
) -> tuple[bool, str, Path, str]:
    mlv = Path(mlv_path).expanduser().resolve()
    output_root = Path(out_root).expanduser().resolve()
    if not mlv.is_file():
        return False, f"MLV file not found: {mlv}", output_root / mlv.stem, ""
    if mlv.suffix.lower() != ".mlv":
        return False, f"Not an MLV file: {mlv}", output_root / mlv.stem, ""

    output_root.mkdir(parents=True, exist_ok=True)
    log_path = output_root / f"{mlv.stem}.mlv-bridge.log"
    command = [
        str(mlv_app),
        "--batch",
        "--input",
        str(mlv),
        "--output",
        str(output_root),
        "--log",
        str(log_path),
    ]
    if receipt:
        command += ["--receipt", receipt]

    try:
        process = subprocess.run(
            command,
            cwd=str(mlv_app.parent),
            capture_output=True,
            text=True,
        )
    except OSError as exc:
        return False, f"Could not start MLV App: {exc}", output_root / mlv.stem, ""

    clip_folder = output_root / mlv.stem
    dng_frames = list(clip_folder.glob("*.dng")) if clip_folder.is_dir() else []
    details = (process.stderr or process.stdout or "").strip()
    if process.returncode != 0 or not dng_frames:
        if not details:
            details = f"MLV App exited with code {process.returncode}"
        return False, details[-2000:], clip_folder, str(log_path)
    return True, f"{len(dng_frames)} DNG frames", clip_folder, str(log_path)


def _convert_and_import(
    resolve_object,
    files: list[str],
    out_root: str,
    mlv_app: Path,
    receipt: str | None = None,
    notify: bool = True,
) -> tuple[list[str], list[str]]:
    """Convert each MLV, then import successful outputs. Returns (folders, errors)."""
    imported_folders: list[str] = []
    errors: list[str] = []
    for mlv_path in files:
        name = Path(mlv_path).name
        if notify:
            _notify(f"Converting {name} to CinemaDNG…")
        ok, details, clip_folder, log_path = _convert_one(
            mlv_path, out_root, mlv_app, receipt
        )
        if not ok:
            errors.append(f"{name}: {details}")
            continue
        try:
            items = _import_folders(resolve_object, [str(clip_folder)])
        except Exception as exc:  # Resolve API errors are not a fixed Python type
            errors.append(f"{name}: conversion succeeded, but import failed: {exc}")
            imported_folders.append(str(clip_folder))
            continue
        if not items:
            errors.append(
                f"{name}: conversion succeeded and the folder is ready at "
                f"{clip_folder}, but Resolve returned no imported clip."
            )
            imported_folders.append(str(clip_folder))
            continue
        imported_folders.append(str(clip_folder))
    return imported_folders, errors


# ---------------------------------------------------------------------------
# Entry points
# ---------------------------------------------------------------------------


def _interactive(config: dict) -> int:
    try:
        resolve_object = _get_resolve()
        action = _choose_action()
        if action is None or action == "Cancel":
            return 0

        if action == "Import CDNG":
            folders = _choose_folders("Choose CinemaDNG sequence folders to import")
            if not folders:
                return 0
            items = _import_folders(resolve_object, folders)
            if not items:
                _alert(
                    "Resolve did not return an imported clip. Check the Resolve "
                    "console and confirm these are numbered DNG sequence folders.",
                    "MLV Bridge — import incomplete",
                )
                return 1
            _alert(
                f"Imported {len(items)} clip(s) into the current bin.",
                "MLV Bridge — import complete",
            )
            return 0

        mlv_app = _find_mlv_app(config)
        if mlv_app is None:
            _alert(
                "MLV App's headless exporter could not be found.\n\n"
                "Install MLV App in Applications, or set MLV_APP_BIN, or add "
                '"mlv_app" to mlv_bridge_config.json.',
                "MLV Bridge — converter not found",
            )
            return 1

        files = _choose_files("Choose one or more MLV clips")
        if not files:
            return 0
        default_output = str(Path.home() / "Movies" / "MLV Bridge")
        out_root = _choose_folder(
            "Choose where to save the CinemaDNG sequences", default_output
        )
        if not out_root:
            return 0

        _notify("Converting MLV clips…")
        imported, errors = _convert_and_import(
            resolve_object,
            files,
            out_root,
            mlv_app,
            receipt=config.get("receipt"),
        )
        message = f"Imported {len(imported)} of {len(files)} clip(s) into the current bin."
        if imported:
            message += "\n\nCinemaDNG saved in:\n" + out_root
        if errors:
            message += "\n\nProblems:\n" + "\n\n".join(errors[:4])
            if len(errors) > 4:
                message += f"\n…and {len(errors) - 4} more."
        _alert(message, "MLV Bridge — complete" if not errors else "MLV Bridge — check results")
        return 0 if not errors else 1
    except Exception as exc:
        try:
            _alert(str(exc), "MLV Bridge — error")
        except Exception:
            pass
        print(f"[MLV Bridge] ERROR: {exc}", file=sys.stderr)
        return 1


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Convert MLV clips to CinemaDNG and import them into DaVinci Resolve."
    )
    parser.add_argument(
        "--input",
        action="append",
        default=[],
        help="MLV file to convert and import (repeatable).",
    )
    parser.add_argument(
        "--import-only",
        action="append",
        default=[],
        help="Existing CinemaDNG folder to import (repeatable).",
    )
    parser.add_argument("--output-dir", help="Directory for converted CinemaDNG clips.")
    parser.add_argument("--mlv-app", help="Path to MLV App.app or its executable.")
    parser.add_argument("--receipt", help="Optional .marxml receipt for MLV App.")
    parser.add_argument(
        "--non-interactive",
        action="store_true",
        help="Do not show macOS dialogs (for automation).",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    args = _build_parser().parse_args(argv)
    config = _load_config()
    automated = bool(args.input or args.import_only or args.non_interactive)

    if not automated:
        return _interactive(config)

    try:
        resolve_object = _get_resolve()
        if args.import_only and not args.input:
            items = _import_folders(resolve_object, args.import_only)
            print(f"[MLV Bridge] imported={len(items)}")
            return 0 if items else 1

        if not args.output_dir:
            raise RuntimeError("--output-dir is required when converting MLV files")
        mlv_app_value = args.mlv_app or config.get("mlv_app")
        mlv_app = (
            _binary_from_app_path(mlv_app_value)
            if mlv_app_value
            else _find_mlv_app(config)
        )
        if mlv_app is None or not mlv_app.is_file():
            raise RuntimeError("MLV App headless exporter not found; pass --mlv-app")

        imported, errors = _convert_and_import(
            resolve_object,
            args.input,
            args.output_dir,
            mlv_app,
            receipt=args.receipt or config.get("receipt"),
            notify=False,
        )
        for folder in imported:
            print(f"[MLV Bridge] imported={folder}")
        for error in errors:
            print(f"[MLV Bridge] ERROR: {error}", file=sys.stderr)
        print(f"[MLV Bridge] imported_count={len(imported)} errors={len(errors)}")
        return 0 if not errors and len(imported) == len(args.input) + len(args.import_only) else 1
    except Exception as exc:
        print(f"[MLV Bridge] ERROR: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
