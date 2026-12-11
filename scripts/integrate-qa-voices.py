import os
import re
import glob
import json
import subprocess
from pathlib import Path
from faster_whisper import WhisperModel

ROOT_DIR = Path("/Users/blank/Desktop/shipmate-mvp")
VIDEO_DIR = ROOT_DIR / "qa_recordings"
OUT_DIR = VIDEO_DIR / "voiced"
TEMP_DIR = Path("/tmp/qa_voice_integration")

OUT_DIR.mkdir(parents=True, exist_ok=True)
TEMP_DIR.mkdir(parents=True, exist_ok=True)

VIDEO_SIGNATURES = [
    ("qa_flow_1_standard_sprint.mp4", ["flow 1", "standard sprint", "whatsapp ping", "whatsapp"]),
    ("qa_flow_2_designer_credit.mp4", ["flow 2", "designer credit", "figma versions", "figma"]),
    ("qa_flow_3_triage_cut_scope.mp4", ["flow 3", "cut scope", "cutting oauth", "cut feature"]),
    ("qa_flow_4_triage_snooze.mp4", ["flow 4", "snooze triage", "teammate commuting", "snooze"]),
    ("qa_flow_5_public_privacy.mp4", ["flow 5", "public privacy", "copy submission markdown", "submission markdown"]),
]

def get_duration(filepath):
    out = subprocess.check_output([
        "ffprobe", "-v", "error",
        "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1",
        str(filepath)
    ]).decode().strip()
    return float(out)

def match_audio_to_video(transcript_text):
    lower = transcript_text.lower()
    scores = []
    for vid, keywords in VIDEO_SIGNATURES:
        score = sum(1 for kw in keywords if kw in lower)
        scores.append((score, vid))
    scores.sort(reverse=True)
    if scores[0][0] > 0:
        return scores[0][1]
    return None

def main():
    audio_files = sorted(ROOT_DIR.glob("*.mp3"))
    if len(audio_files) != 5:
        raise RuntimeError(f"Expected 5 MP3 files in {ROOT_DIR}, found {len(audio_files)}: {[f.name for f in audio_files]}")

    print("Loading faster-whisper (base)...")
    model = WhisperModel("base", device="cpu", compute_type="int8")

    mappings = []
    used_videos = set()

    print("\n=== STEP 1: TRANSCRIBING & MAPPING AUDIO FILES ===")
    for audio_path in audio_files:
        dur = get_duration(audio_path)
        segments, _ = model.transcribe(str(audio_path), word_timestamps=False)
        seg_list = [{"start": s.start, "end": s.end, "text": s.text.strip()} for s in segments]
        full_text = " ".join(s["text"] for s in seg_list)
        matched_vid = match_audio_to_video(full_text)
        if not matched_vid:
            raise RuntimeError(f"Could not match audio file {audio_path.name} to any video! Transcript: {full_text[:200]}")
        if matched_vid in used_videos:
            raise RuntimeError(f"Duplicate video match {matched_vid} for {audio_path.name}!")
        used_videos.add(matched_vid)
        mappings.append({
            "audio_path": audio_path,
            "audio_dur": dur,
            "video_name": matched_vid,
            "video_path": VIDEO_DIR / matched_vid,
            "segments": seg_list,
        })

    print(f"{'Audio File':<55} | {'Video File':<32} | {'Audio Dur':<10}")
    print("-" * 105)
    for m in sorted(mappings, key=lambda x: x["video_name"]):
        print(f"{m['audio_path'].name:<55} | {m['video_name']:<32} | {m['audio_dur']:>6.1f}s")

    print("\n=== STEP 2 & 3: PACING, SEGMENTING & MUXING ===")
    report = []
    atempo = 0.92

    for m in sorted(mappings, key=lambda x: x["video_name"]):
        vid_name = m["video_name"]
        stem = vid_name.replace(".mp4", "")
        work_dir = TEMP_DIR / stem
        work_dir.mkdir(parents=True, exist_ok=True)

        # 1. Slow down audio gently with atempo=0.92
        slow_audio = work_dir / "slow.wav"
        subprocess.run([
            "ffmpeg", "-y", "-i", str(m["audio_path"]),
            "-filter:a", f"atempo={atempo}",
            "-ar", "48000", "-ac", "1",
            str(slow_audio)
        ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

        slow_dur = get_duration(slow_audio)
        segs = m["segments"]

        # Scale whisper timestamps by 1/atempo
        scaled_segs = []
        for s in segs:
            scaled_segs.append({
                "start": s["start"] / atempo,
                "end": s["end"] / atempo,
                "text": s["text"]
            })

        # Group into ~8-12 natural chunks (merging short adjacent segments)
        chunks = []
        cur_start = scaled_segs[0]["start"]
        cur_end = scaled_segs[0]["end"]
        for s in scaled_segs[1:]:
            if (cur_end - cur_start) < 12.0 and (s["start"] - cur_end) < 1.2:
                cur_end = s["end"]
            else:
                chunks.append((cur_start, cur_end))
                cur_start = s["start"]
                cur_end = s["end"]
        chunks.append((cur_start, cur_end))

        # Extract each chunk with 50ms micro-fades
        chunk_files = []
        for idx, (st, en) in enumerate(chunks):
            dur_c = max(0.2, en - st)
            c_file = work_dir / f"chunk_{idx:02d}.wav"
            fade_out_st = max(0.0, dur_c - 0.05)
            subprocess.run([
                "ffmpeg", "-y",
                "-ss", f"{st:.3f}", "-t", f"{dur_c:.3f}",
                "-i", str(slow_audio),
                "-af", f"afade=t=in:st=0:d=0.05,afade=t=out:st={fade_out_st:.3f}:d=0.05",
                str(c_file)
            ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            chunk_files.append((c_file, dur_c))

        # Distribute chunks across 1200s (00:01.0 to 19:50.0 = 1190s)
        vid_dur = get_duration(m["video_path"])
        target_end = min(1190.0, vid_dur - 10.0)
        total_speech = sum(d for _, d in chunk_files)
        n_chunks = len(chunk_files)

        placements = []
        if n_chunks == 1:
            placements.append((1.0, chunk_files[0][0], chunk_files[0][1]))
        else:
            # First chunk at 1.0s, remaining distributed evenly up to target_end
            avail_gap = max(0.0, (target_end - 1.0) - total_speech)
            gap_per_break = avail_gap / (n_chunks - 1)
            cur_t = 1.0
            for c_file, c_dur in chunk_files:
                placements.append((cur_t, c_file, c_dur))
                cur_t += c_dur + gap_per_break

        final_spoken_end = placements[-1][0] + placements[-1][2]

        # Mix chunks with adelay + loudnorm
        master_audio = work_dir / "master.m4a"
        cmd = ["ffmpeg", "-y"]
        filter_parts = []
        mix_inputs = []
        for i, (start_t, c_file, _) in enumerate(placements):
            cmd.extend(["-i", str(c_file)])
            delay_ms = int(start_t * 1000)
            filter_parts.append(f"[{i}:a]adelay={delay_ms}|{delay_ms}[a{i}]")
            mix_inputs.append(f"[a{i}]")

        mix_str = "".join(mix_inputs) + f"amix=inputs={len(placements)}:dropout_transition=0:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11[aout]"
        cmd.extend([
            "-filter_complex", ";".join(filter_parts) + ";" + mix_str,
            "-map", "[aout]",
            "-t", f"{vid_dur:.2f}",
            "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
            str(master_audio)
        ])
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

        # Mux with original video
        out_video = OUT_DIR / f"{stem}_voiced.mp4"
        subprocess.run([
            "ffmpeg", "-y",
            "-i", str(m["video_path"]),
            "-i", str(master_audio),
            "-c:v", "copy", "-c:a", "copy",
            "-movflags", "+faststart",
            str(out_video)
        ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

        out_dur = get_duration(out_video)
        report.append({
            "video": out_video.name,
            "audio": m["audio_path"].name,
            "atempo": atempo,
            "pauses": max(0, n_chunks - 1),
            "final_spoken_end": final_spoken_end,
            "out_dur": out_dur
        })
        print(f"✅ Muxed {out_video.name} ({out_dur:.1f}s) | {n_chunks} segments | spoken ends at {final_spoken_end:.1f}s")

    print("\n=== STEP 4: FINAL SYNC REPORT ===")
    for r in report:
        print(f"- {r['video']}: audio={r['audio']} | atempo={r['atempo']} | pauses={r['pauses']} | spoken_end={r['final_spoken_end']:.1f}s | total_dur={r['out_dur']:.1f}s")

if __name__ == "__main__":
    main()
