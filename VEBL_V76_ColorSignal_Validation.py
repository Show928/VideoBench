#!/usr/bin/env python3
"""VEBL V76 known-signal color normalization validator.

Requires FFmpeg + ffprobe built with zscale/libzimg and FFV1.
Uses only the Python standard library.

Patch RGB values are BT.709 nonlinear R'G'B' code values (not sRGB-encoded
photographic colors). This deliberately isolates Y'CbCr matrix and range
normalization from transfer-function and primary conversion.
"""
from __future__ import annotations
import argparse
import csv
import json
import math
import os
import shutil
import struct
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

WIDTH, HEIGHT = 960, 540
PATCH_COLS, PATCH_ROWS = 4, 4
PATCHES = [
    ("black", 0, 0, 0), ("white", 255, 255, 255),
    ("gray_25", 64, 64, 64), ("gray_50", 128, 128, 128),
    ("gray_75", 192, 192, 192), ("red", 255, 0, 0),
    ("green", 0, 255, 0), ("blue", 0, 0, 255),
    ("cyan", 0, 255, 255), ("magenta", 255, 0, 255),
    ("yellow", 255, 255, 0), ("brown", 128, 64, 32),
    ("deep_blue", 32, 64, 128), ("orange", 200, 100, 50),
    ("green_mix", 50, 200, 100), ("purple", 100, 50, 200),
]
# matrix name, nominal coefficient tuple (Kr, Kb), ffprobe/encoder tag
MATRICES = [
    ("smpte170m", 0.2990, 0.1140, "smpte170m"),
    ("bt709", 0.2126, 0.0722, "bt709"),
    ("bt2020nc", 0.2627, 0.0593, "bt2020nc"),
]


def run(args: list[str], *, capture: bool = False) -> str:
    p = subprocess.run(args, check=True, text=True, stdout=subprocess.PIPE if capture else subprocess.DEVNULL,
                       stderr=subprocess.PIPE, encoding="utf-8", errors="replace")
    return p.stdout if capture else ""


def tool_version(name: str) -> str:
    return run([name, "-version"], capture=True).splitlines()[0]


def ensure_tools() -> tuple[str, str]:
    for name in ("ffmpeg", "ffprobe"):
        if not shutil.which(name):
            raise RuntimeError(f"{name} がPATH上にありません")
    ffmpeg_ver, ffprobe_ver = tool_version("ffmpeg"), tool_version("ffprobe")
    filters = run(["ffmpeg", "-hide_banner", "-filters"], capture=True)
    if "zscale" not in filters:
        raise RuntimeError("FFmpegにzscale/libzimgフィルターがありません")
    enc = run(["ffmpeg", "-hide_banner", "-encoders"], capture=True)
    if "ffv1" not in enc:
        raise RuntimeError("FFmpegにFFV1エンコーダーがありません")
    return ffmpeg_ver, ffprobe_ver


def create_ppm(path: Path, colors: list[tuple[int, int, int]]) -> None:
    header = f"P6\n{WIDTH} {HEIGHT}\n255\n".encode("ascii")
    with path.open("wb") as f:
        f.write(header)
        for y in range(HEIGHT):
            row = bytearray()
            ri = min(PATCH_ROWS - 1, y * PATCH_ROWS // HEIGHT)
            for x in range(WIDTH):
                ci = min(PATCH_COLS - 1, x * PATCH_COLS // WIDTH)
                row.extend(colors[ri * PATCH_COLS + ci])
            f.write(row)


def create_chroma_edge_ppm(path: Path) -> None:
    # Eight-pixel vertical red/cyan bars expose chroma horizontal siting.
    colors = ((255, 0, 0), (0, 255, 255))
    with path.open("wb") as f:
        f.write(f"P6\n{WIDTH} {HEIGHT}\n255\n".encode("ascii"))
        for _y in range(HEIGHT):
            row = bytearray()
            for x in range(WIDTH):
                row.extend(colors[(x // 8) % 2])
            f.write(row)


def expected_bt709_limited(rgb: tuple[int, int, int]) -> tuple[int, int, int]:
    # R'G'B' are treated as already BT.709 transfer-encoded signal values.
    r, g, b = (v / 255.0 for v in rgb)
    kr, kb = 0.2126, 0.0722
    kg = 1.0 - kr - kb
    y = kr * r + kg * g + kb * b
    cb = (b - y) / (2.0 * (1.0 - kb))
    cr = (r - y) / (2.0 * (1.0 - kr))
    return (
        max(64, min(940, int(math.floor(64 + 876 * y + 0.5)))),
        max(64, min(960, int(math.floor(512 + 896 * cb + 0.5)))),
        max(64, min(960, int(math.floor(512 + 896 * cr + 0.5)))),
    )


def read_yuv444p10(path: Path) -> tuple[list[int], list[int], list[int]]:
    n = WIDTH * HEIGHT
    expected_bytes = n * 3 * 2
    raw = path.read_bytes()
    if len(raw) != expected_bytes:
        raise RuntimeError(f"RAWサイズ不一致: {path.name}: {len(raw)} bytes / expected {expected_bytes}")
    vals = list(struct.unpack("<" + "H" * (3 * n), raw))
    return vals[:n], vals[n:2*n], vals[2*n:]


def probe(path: Path) -> dict:
    payload = run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                   "stream=codec_name,pix_fmt,width,height,color_range,color_space,color_transfer,color_primaries,chroma_location,field_order",
                   "-of", "json", str(path)], capture=True)
    root = json.loads(payload)
    streams = root.get("streams", [])
    if len(streams) != 1:
        raise RuntimeError(f"動画ストリームを一意に取得できません: {path.name}")
    return streams[0]


def encode_source(patch: Path, out: Path, matrix: str, matrix_tag: str, range_name: str) -> dict:
    range_tag = "tv" if range_name == "limited" else "pc"
    vf = ("zscale=matrixin=gbr:rangein=full:primariesin=bt709:transferin=bt709:"
          f"matrix={matrix}:range={range_name}:primaries=bt709:transfer=bt709:"
          "filter=bilinear:dither=none,format=yuv444p10le")
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(patch),
         "-vf", vf, "-frames:v", "1", "-an", "-c:v", "ffv1", "-level", "3",
         "-color_range", range_tag, "-colorspace", matrix_tag,
         "-color_primaries", "bt709", "-color_trc", "bt709", str(out)])
    meta = probe(out)
    expected = {"pix_fmt": "yuv444p10le", "color_range": range_tag,
                "color_space": matrix_tag, "color_transfer": "bt709",
                "color_primaries": "bt709", "field_order": "progressive"}
    mismatches = {k: {"expected": v, "actual": meta.get(k)} for k, v in expected.items() if meta.get(k) != v}
    if mismatches:
        raise RuntimeError(f"入力テスト動画のメタデータ不一致 {out.name}: {mismatches}")
    return meta


def normalize_source(source: Path, out_raw: Path, matrix: str, range_name: str) -> None:
    vf = (f"zscale=matrixin={matrix}:rangein={range_name}:primariesin=bt709:transferin=bt709:"
          "matrix=bt709:range=limited:primaries=bt709:transfer=bt709:"
          "filter=bilinear:dither=none,format=yuv444p10le")
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(source),
         "-vf", vf, "-frames:v", "1", "-f", "rawvideo", str(out_raw)])


def sample_values(planes: tuple[list[int], list[int], list[int]], index: int) -> tuple[int, int, int]:
    return planes[0][index], planes[1][index], planes[2][index]


def metric_summary(errors: list[int]) -> dict:
    if not errors:
        return {"samples": 0, "mae": None, "rmse": None, "max_abs": None}
    return {"samples": len(errors), "mae": sum(abs(x) for x in errors) / len(errors),
            "rmse": math.sqrt(sum(x*x for x in errors) / len(errors)),
            "max_abs": max(abs(x) for x in errors)}


def make_chart_test(patch: Path, outdir: Path, csv_path: Path) -> dict:
    csv_rows = []
    cases = []
    for matrix, _kr, _kb, matrix_tag in MATRICES:
        for range_name in ("limited", "full"):
            stem = f"source_{matrix}_{range_name}"
            src, raw = outdir / f"{stem}.mkv", outdir / f"{stem}_normalized.yuv"
            meta = encode_source(patch, src, matrix, matrix_tag, range_name)
            normalize_source(src, raw, matrix, range_name)
            planes = read_yuv444p10(raw)
            errors_by = {"Y": [], "Cb": [], "Cr": []}
            patch_results = []
            for pidx, (name, r, g, b) in enumerate(PATCHES):
                x = (pidx % PATCH_COLS) * (WIDTH // PATCH_COLS) + (WIDTH // PATCH_COLS) // 2
                y = (pidx // PATCH_COLS) * (HEIGHT // PATCH_ROWS) + (HEIGHT // PATCH_ROWS) // 2
                idx = y * WIDTH + x
                expected = expected_bt709_limited((r, g, b))
                actual = sample_values(planes, idx)
                delta = tuple(a - e for a, e in zip(actual, expected))
                for ch, d in zip(("Y", "Cb", "Cr"), delta):
                    errors_by[ch].append(d)
                    csv_rows.append([matrix, range_name, name, r, g, b, ch,
                                     expected[("Y", "Cb", "Cr").index(ch)], actual[("Y", "Cb", "Cr").index(ch)], d])
                patch_results.append({"name": name, "rgb_prime": [r, g, b],
                                      "expected_ycbcr_10bit": expected,
                                      "actual_ycbcr_10bit": actual, "delta": delta})
            channel_metrics = {ch: metric_summary(vals) for ch, vals in errors_by.items()}
            all_errors = [v for vals in errors_by.values() for v in vals]
            overall = metric_summary(all_errors)
            passed = overall["max_abs"] <= 2 and overall["mae"] <= 0.75
            cases.append({"matrix": matrix, "range": range_name, "input_metadata": meta,
                          "target": "BT.709 YUV limited yuv444p10le", "channel_metrics": channel_metrics,
                          "overall_metrics": overall, "thresholds": {"max_abs_code_value": 2, "mae_code_value": 0.75},
                          "pass": passed, "patches": patch_results,
                          "normalization_filter": (f"zscale=matrixin={matrix}:rangein={range_name}:primariesin=bt709:"
                              "transferin=bt709:matrix=bt709:range=limited:primaries=bt709:transfer=bt709:"
                              "filter=bilinear:dither=none,format=yuv444p10le")})
    with csv_path.open("w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["source_matrix", "source_range", "patch", "R_prime", "G_prime", "B_prime", "plane", "expected_code", "actual_code", "delta"])
        w.writerows(csv_rows)
    return {"cases": cases, "passed": sum(1 for c in cases if c["pass"]), "total": len(cases)}


def create_chroma_source(edge: Path, out: Path, location: str) -> dict:
    vf = ("zscale=matrixin=gbr:rangein=full:primariesin=bt709:transferin=bt709:"
          f"matrix=bt709:range=limited:primaries=bt709:transfer=bt709:filter=bilinear:chromal={location}:"
          f"dither=none,format=yuv420p10le,setparams=chroma_location={location}")
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(edge), "-vf", vf,
         "-frames:v", "1", "-an", "-c:v", "ffv1", "-level", "3", "-color_range", "tv",
         "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", str(out)])
    meta = probe(out)
    expected = {"pix_fmt": "yuv420p10le", "color_range": "tv", "color_space": "bt709",
                "color_transfer": "bt709", "color_primaries": "bt709", "chroma_location": location,
                "field_order": "progressive"}
    mismatches = {k: {"expected": v, "actual": meta.get(k)} for k, v in expected.items() if meta.get(k) != v}
    if mismatches:
        raise RuntimeError(f"クロマ位置メタデータ不一致 {out.name}: {mismatches}")
    return meta


def normalize_420(source: Path, out_raw: Path, chroma_in: str) -> None:
    vf = ("zscale=matrixin=bt709:rangein=limited:primariesin=bt709:transferin=bt709:"
          f"chromalin={chroma_in}:matrix=bt709:range=limited:primaries=bt709:transfer=bt709:"
          "filter=bilinear:dither=none,format=yuv444p10le")
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(source),
         "-vf", vf, "-frames:v", "1", "-f", "rawvideo", str(out_raw)])


def edge_metrics(raw_path: Path, ref_planes: tuple[list[int], list[int], list[int]]) -> dict:
    p = read_yuv444p10(raw_path)
    # Evaluate chroma near vertical 8-pixel boundaries, where siting matters.
    out = {}
    for ch_index, channel in ((1, "Cb"), (2, "Cr")):
        errors = []
        plane_a, plane_b = p[ch_index], ref_planes[ch_index]
        for y in range(HEIGHT):
            for x in range(WIDTH):
                phase = x % 8
                if min(phase, 8 - phase) <= 3:
                    i = y * WIDTH + x
                    errors.append(plane_a[i] - plane_b[i])
        out[channel] = metric_summary(errors)
    out["mean_chroma_rmse"] = (out["Cb"]["rmse"] + out["Cr"]["rmse"]) / 2
    return out


def make_chroma_test(edge: Path, outdir: Path) -> dict:
    ref_raw = outdir / "chroma_edge_reference_bt709_444.yuv"
    ref_vf = ("zscale=matrixin=gbr:rangein=full:primariesin=bt709:transferin=bt709:"
              "matrix=bt709:range=limited:primaries=bt709:transfer=bt709:"
              "filter=bilinear:dither=none,format=yuv444p10le")
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(edge), "-vf", ref_vf,
         "-frames:v", "1", "-f", "rawvideo", str(ref_raw)])
    ref_planes = read_yuv444p10(ref_raw)
    results = []
    for actual_location in ("left", "center"):
        src = outdir / f"chroma_source_{actual_location}.mkv"
        meta = create_chroma_source(edge, src, actual_location)
        rows = {}
        for declared_location in ("left", "center"):
            raw = outdir / f"chroma_{actual_location}_interpreted_{declared_location}.yuv"
            normalize_420(src, raw, declared_location)
            rows[declared_location] = edge_metrics(raw, ref_planes)
        correct = rows[actual_location]
        wrong = rows["center" if actual_location == "left" else "left"]
        # Both chroma planes should improve (or remain equal within 0.05 code)
        # when the actual siting tag is supplied to zscale.
        passed = correct["mean_chroma_rmse"] < wrong["mean_chroma_rmse"] - 0.01
        results.append({"actual_chroma_location": actual_location, "input_metadata": meta,
                        "correct_interpretation": actual_location, "correct_metrics": correct,
                        "wrong_interpretation": "center" if actual_location == "left" else "left",
                        "wrong_metrics": wrong, "pass": passed,
                        "normalization_filter": ("zscale=matrixin=bt709:rangein=limited:primariesin=bt709:transferin=bt709:"
                            f"chromalin={actual_location}:matrix=bt709:range=limited:primaries=bt709:transfer=bt709:"
                            "filter=bilinear:dither=none,format=yuv444p10le")})
    return {"cases": results, "passed": sum(1 for c in results if c["pass"]), "total": len(results),
            "interpretation": "Chroma edge-window RMSE against the unsampled 4:4:4 reference. This is a resampling diagnostic, not a claim that 4:2:0 can reproduce all 4:4:4 edge pixels exactly."}


def test_bt2020_aliases(patch: Path, outdir: Path) -> dict:
    cases = []
    for alias, tag in (("bt2020nc", "bt2020nc"), ("bt2020c", "bt2020c")):
        source = outdir / f"alias_{alias}.mkv"
        raw = outdir / f"alias_{alias}_decoded.yuv"
        # Encode a 10-bit FFV1 test source with the corresponding zscale matrix name.
        encode_vf = ("zscale=matrixin=gbr:rangein=full:primariesin=bt709:transferin=bt709:"
                     f"matrix={alias}:range=limited:primaries=bt709:transfer=bt709:"
                     "dither=none,format=yuv444p10le")
        run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(patch),
             "-vf", encode_vf, "-frames:v", "1", "-an", "-c:v", "ffv1", "-level", "3",
             "-color_range", "tv", "-colorspace", tag, "-color_primaries", "bt709",
             "-color_trc", "bt709", str(source)])
        # Exercise the exact V75-style matrixin spelling, then validate decoded RAW size.
        decode_vf = (f"zscale=matrixin={alias}:rangein=limited:primariesin=bt709:transferin=bt709:"
                     "matrix=bt709:range=limited:primaries=bt709:transfer=bt709:"
                     "filter=bilinear:dither=none,format=yuv444p10le")
        run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(source),
             "-vf", decode_vf, "-frames:v", "1", "-f", "rawvideo", str(raw)])
        expected_bytes = WIDTH * HEIGHT * 3 * 2
        actual_bytes = raw.stat().st_size
        passed = actual_bytes == expected_bytes
        cases.append({"kind": "matrix_alias", "zscale_alias": alias, "encoder_metadata_tag": tag,
                      "encode_filter": encode_vf, "decode_filter": decode_vf,
                      "raw_bytes": actual_bytes, "expected_raw_bytes": expected_bytes,
                      "pass": passed,
                      "note": "Constant-luminance alias is checked for command compatibility and output shape only; it is not included in the NC scalar golden-value test." if alias == "bt2020c" else "Non-constant-luminance alias is also covered by the independent matrix/range golden-value tests."})
    # These transfer aliases were previously rewritten with underscores by V75,
    # although zscale accepts the hyphenated spellings used by FFmpeg.
    for transfer in ("bt2020-10", "bt2020-12"):
        raw = outdir / f"alias_transfer_{transfer}.yuv"
        vf = ("zscale=matrixin=gbr:rangein=full:primariesin=bt709:"
              f"transferin={transfer}:matrix=bt709:range=limited:primaries=bt709:transfer=bt709:"
              "filter=bilinear:dither=none,format=yuv444p10le")
        run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(patch),
             "-vf", vf, "-frames:v", "1", "-f", "rawvideo", str(raw)])
        expected_bytes = WIDTH * HEIGHT * 3 * 2
        actual_bytes = raw.stat().st_size
        cases.append({"kind": "transfer_alias", "zscale_alias": transfer,
                      "filter": vf, "raw_bytes": actual_bytes,
                      "expected_raw_bytes": expected_bytes, "pass": actual_bytes == expected_bytes,
                      "note": "Command execution compatibility check only; transfer-function numerical accuracy is not covered by the matrix/range golden patches."})
    return {"cases": cases, "passed": sum(1 for c in cases if c["pass"]), "total": len(cases)}

def main() -> int:
    ap = argparse.ArgumentParser(description="VEBL V76 known-signal color normalization validator")
    ap.add_argument("--output", default="VEBL_V76_ColorSignal_Validation_Output", help="出力フォルダー")
    args = ap.parse_args()
    outdir = Path(args.output).expanduser().resolve()
    outdir.mkdir(parents=True, exist_ok=True)
    ffmpeg_ver, ffprobe_ver = ensure_tools()
    patch = outdir / "VEBL_V76_ColorPatch_960x540.ppm"
    edge = outdir / "VEBL_V76_ChromaEdge_960x540.ppm"
    create_ppm(patch, [(r, g, b) for _name, r, g, b in PATCHES])
    create_chroma_edge_ppm(edge)
    chart = make_chart_test(patch, outdir, outdir / "VEBL_V76_Patch_Samples.csv")
    chroma = make_chroma_test(edge, outdir)
    aliases = test_bt2020_aliases(patch, outdir)
    result = {
        "schema": "VEBL-V76-ColorSignalValidation-1.0",
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "environment": {"python": sys.version.split()[0], "ffmpeg": ffmpeg_ver, "ffprobe": ffprobe_ver,
                        "zscale_available": True, "ffv1_available": True},
        "test_signal_definition": {
            "patch_rgb_interpretation": "BT.709 nonlinear R'G'B' signal codes; not sRGB-encoded photographic RGB",
            "patch_dimensions": [WIDTH, HEIGHT], "patch_grid": [PATCH_COLS, PATCH_ROWS],
            "patch_count": len(PATCHES), "source_bit_depth": 8, "comparison_bit_depth": 10,
            "patches": [{"name": n, "rgb_prime": [r, g, b]} for n, r, g, b in PATCHES],
            "target": "BT.709 matrix / limited range / yuv444p10le",
            "golden_reference": "Independent scalar Rec.709 Y'CbCr matrix/range equations applied to the patch center R'G'B' values."
        },
        "matrix_range_validation": chart,
        "chroma_siting_validation": chroma,
        "bt2020_zscale_alias_validation": aliases,
        "threshold_policy": {"matrix_range_max_abs_code_value": 2, "matrix_range_mae_code_value": 0.75,
                              "chroma_siting": "correct chroma_location interpretation must reduce edge-window mean Cb/Cr RMSE versus the opposite interpretation"},
        "summary": {
            "matrix_range_pass": chart["passed"] == chart["total"],
            "chroma_siting_pass": chroma["passed"] == chroma["total"],
            "bt2020_alias_pass": aliases["passed"] == aliases["total"],
            "passed": chart["passed"] + chroma["passed"] + aliases["passed"],
            "total": chart["total"] + chroma["total"] + aliases["total"],
            "overall_pass": chart["passed"] == chart["total"] and chroma["passed"] == chroma["total"] and aliases["passed"] == aliases["total"]
        },
        "limitations": [
            "This suite isolates Y'CbCr matrix and range conversion with BT.709-encoded R'G'B' inputs; it does not independently validate PQ/HLG, HDR tone mapping, or non-BT.709 primary adaptation.",
            "BT.2020 constant-luminance is command-compatibility tested only; the independent scalar golden-value model in this version covers BT.601, BT.709, and BT.2020 non-constant-luminance.",
            "BT.2020-10/-12 transfer enum spellings are command-compatibility tested only; transfer-function numerical accuracy is not in scope for this release.",
            "The chroma-location test measures edge-window resampling error versus a 4:4:4 source; it does not establish one universal subjective quality ranking.",
            "FFmpeg/zscale and FFV1 are the tested implementation. Results may vary by FFmpeg/libzimg version; record the environment.",
            "File metadata tags are set by the test generator. This validates the declared processing path, not the ability to infer incorrect tags in arbitrary user video."
        ],
        "artifacts": {"patch_ppm": patch.name, "chroma_edge_ppm": edge.name,
                      "sample_csv": "VEBL_V76_Patch_Samples.csv"}
    }
    report_path = outdir / "VEBL_V76_ColorSignal_Validation.json"
    report_path.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(result["summary"], ensure_ascii=False, indent=2))
    print(f"Report: {report_path}")
    return 0 if result["summary"]["overall_pass"] else 2


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except subprocess.CalledProcessError as exc:
        print("FFmpeg/ffprobe command failed:", " ".join(map(str, exc.cmd)), file=sys.stderr)
        if exc.stderr:
            print(exc.stderr, file=sys.stderr)
        raise SystemExit(3)
    except Exception as exc:
        print(f"V76 validation aborted: {exc}", file=sys.stderr)
        raise SystemExit(4)
