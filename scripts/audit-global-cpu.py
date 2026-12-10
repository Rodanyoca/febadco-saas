"""Read-only Windows CPU/RAM sampler. No third-party packages, credentials or HTTP bodies."""
import argparse
import ctypes as c
from ctypes import wintypes as w
import datetime
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import time


class ProcessEntry(c.Structure):
    _fields_ = [("size", w.DWORD), ("usage", w.DWORD), ("pid", w.DWORD),
                ("heap", c.c_size_t), ("module", w.DWORD), ("threads", w.DWORD),
                ("parent", w.DWORD), ("priority", w.LONG), ("flags", w.DWORD),
                ("exe", w.WCHAR * 260)]


class Memory(c.Structure):
    _fields_ = [("length", w.DWORD), ("load", w.DWORD)] + [(name, c.c_ulonglong) for name in
        ["total", "available", "total_page", "available_page", "total_virtual", "available_virtual", "extended"]]


class ProcessMemory(c.Structure):
    _fields_ = [("size", w.DWORD), ("faults", w.DWORD)] + [(name, c.c_size_t) for name in
        ["peak_working", "working", "peak_paged", "paged", "peak_nonpaged", "nonpaged", "pagefile", "peak_pagefile", "private"]]


kernel = c.WinDLL("kernel32", use_last_error=True)
psapi = c.WinDLL("psapi", use_last_error=True)
kernel.CreateToolhelp32Snapshot.argtypes = [w.DWORD, w.DWORD]
kernel.CreateToolhelp32Snapshot.restype = w.HANDLE
kernel.Process32FirstW.argtypes = [w.HANDLE, c.POINTER(ProcessEntry)]
kernel.Process32NextW.argtypes = [w.HANDLE, c.POINTER(ProcessEntry)]
kernel.OpenProcess.argtypes = [w.DWORD, w.BOOL, w.DWORD]
kernel.OpenProcess.restype = w.HANDLE
kernel.CloseHandle.argtypes = [w.HANDLE]
kernel.GetProcessTimes.argtypes = [w.HANDLE] + [c.POINTER(w.FILETIME)] * 4
kernel.GetSystemTimes.argtypes = [c.POINTER(w.FILETIME)] * 3
kernel.GlobalMemoryStatusEx.argtypes = [c.POINTER(Memory)]
psapi.GetProcessMemoryInfo.argtypes = [w.HANDLE, c.POINTER(ProcessMemory), w.DWORD]


def ticks(value):
    return (value.dwHighDateTime << 32) | value.dwLowDateTime


def inventory():
    handle = kernel.CreateToolhelp32Snapshot(2, 0)
    if handle == c.c_void_p(-1).value:
        raise OSError(c.get_last_error(), "Process inventory unavailable")
    entry = ProcessEntry()
    entry.size = c.sizeof(entry)
    result = {}
    try:
        valid = kernel.Process32FirstW(handle, c.byref(entry))
        while valid:
            result[entry.pid] = {"parent": entry.parent, "name": entry.exe.lower()}
            valid = kernel.Process32NextW(handle, c.byref(entry))
    finally:
        kernel.CloseHandle(handle)
    return result


def listeners(port):
    raw = subprocess.check_output(["netstat", "-ano", "-p", "tcp"], timeout=10).decode(errors="replace")
    return {int(match.group(1)) for line in raw.splitlines()
            if (match := re.search(r"^\s*TCP\s+\S+:" + str(port) + r"\s+\S+\s+LISTENING\s+(\d+)\s*$", line))}


def tree(processes, owners):
    roots = set(owners)
    for owner in owners:
        current = owner
        while current in processes:
            parent = processes[current]["parent"]
            if parent in roots or processes.get(parent, {}).get("name") != "node.exe":
                break
            roots.add(parent)
            current = parent
    found = set(roots)
    while True:
        children = {pid for pid, data in processes.items() if data["parent"] in found}
        if children <= found:
            return found & processes.keys()
        found |= children


def process_sample(pid):
    handle = kernel.OpenProcess(0x1010, False, pid) or kernel.OpenProcess(0x1000, False, pid)
    if not handle:
        return None
    try:
        created, exited, system, user = [w.FILETIME() for _ in range(4)]
        if not kernel.GetProcessTimes(handle, c.byref(created), c.byref(exited), c.byref(system), c.byref(user)):
            return None
        memory = ProcessMemory()
        memory.size = c.sizeof(memory)
        measured = bool(psapi.GetProcessMemoryInfo(handle, c.byref(memory), memory.size))
        return {"created": ticks(created), "cpu_ms": (ticks(system) + ticks(user)) / 10000,
                "private_mb": memory.private / 1048576 if measured else None,
                "working_mb": memory.working / 1048576 if measured else None}
    finally:
        kernel.CloseHandle(handle)


def system_sample():
    idle, system, user = [w.FILETIME() for _ in range(3)]
    if not kernel.GetSystemTimes(c.byref(idle), c.byref(system), c.byref(user)):
        raise OSError(c.get_last_error(), "System CPU counters unavailable")
    memory = Memory()
    memory.length = c.sizeof(memory)
    if not kernel.GlobalMemoryStatusEx(c.byref(memory)):
        raise OSError(c.get_last_error(), "System memory counters unavailable")
    return {"total": ticks(system) + ticks(user), "idle": ticks(idle),
            "ram_total_mb": memory.total / 1048576, "ram_available_mb": memory.available / 1048576}


def audit(seconds, port, stop_when=None, compiler_pid=None, include_browsers=False):
    owners = listeners(port)
    if not owners:
        raise RuntimeError("No server listening on the requested port; no server was started")
    logical = os.cpu_count() or 1
    started = time.monotonic()
    started_ticks = int((time.time() + 11644473600) * 10000000)
    previous = {}
    previous_browsers = {}
    previous_system = system_sample()
    previous_time = started
    samples, observed = [], {}
    while True:
        processes = inventory()
        current = {pid: data for pid in tree(processes, owners) if (data := process_sample(pid))}
        browsers = {pid: data for pid, info in processes.items() if include_browsers and info["name"] in {"chrome.exe", "msedge.exe", "firefox.exe", "brave.exe", "msedgewebview2.exe"} and (data := process_sample(pid))}
        for pid, data in current.items():
            observed[str(pid)] = {"name": processes[pid]["name"], "parent": processes[pid]["parent"]}
        now, machine = time.monotonic(), system_sample()
        if previous:
            elapsed = now - previous_time
            cpu = sum(max(0, data["cpu_ms"] - previous[pid]["cpu_ms"]) if pid in previous and data["created"] == previous[pid]["created"]
                      else data["cpu_ms"] if data["created"] >= started_ticks else 0 for pid, data in current.items())
            total = machine["total"] - previous_system["total"]
            samples.append({"second": round(now - started, 3), "elapsed": round(elapsed, 3),
                            "app_cpu_ms": round(cpu, 3), "app_capacity_pct": round(cpu / (elapsed * 10 * logical), 3),
                            "machine_cpu_pct": round(100 * (1 - (machine["idle"] - previous_system["idle"]) / total), 3) if total else None,
                            "ram_available_mb": round(machine["ram_available_mb"], 1),
                            "app_private_mb": round(sum(data["private_mb"] or 0 for data in current.values()), 1),
                            "app_working_mb": round(sum(data["working_mb"] or 0 for data in current.values()), 1),
                            "process_count": len(current)})
            if compiler_pid:
                compiler = process_sample(compiler_pid)
                samples[-1]["compiler_private_mb"] = round(compiler["private_mb"], 1) if compiler and compiler["private_mb"] is not None else None
            if include_browsers:
                browser_cpu = sum(max(0, data["cpu_ms"] - previous_browsers[pid]["cpu_ms"]) if pid in previous_browsers and data["created"] == previous_browsers[pid]["created"] else data["cpu_ms"] if data["created"] >= started_ticks else 0 for pid, data in browsers.items())
                samples[-1].update({"browsers_cpu_ms": round(browser_cpu, 3), "browsers_capacity_pct": round(browser_cpu / (elapsed * 10 * logical), 3), "browsers_process_count": len(browsers)})
        previous, previous_system, previous_time = current, machine, now
        previous_browsers = browsers
        if now - started >= seconds or (samples and stop_when and stop_when()):
            break
        time.sleep(min(1, seconds - (now - started)))
    duration = sum(item["elapsed"] for item in samples)
    cpu = sum(item["app_cpu_ms"] for item in samples)
    report = {"utc": datetime.datetime.now(datetime.timezone.utc).isoformat(), "port": port,
            "logical_cpus": logical, "ram_total_mb": round(machine["ram_total_mb"], 1), "processes": observed,
            "seconds": round(duration, 3), "app_cpu_ms": round(cpu, 3),
            "app_capacity_pct": round(cpu / (duration * 10 * logical), 3),
            "machine_cpu_pct_mean": round(sum(item["machine_cpu_pct"] * item["elapsed"] for item in samples) / duration, 3),
            "ram_available_mb_min": min(item["ram_available_mb"] for item in samples),
            "app_private_mb_peak": max(item["app_private_mb"] for item in samples),
            "app_working_mb_peak": max(item["app_working_mb"] for item in samples), "samples": samples,
            "limitations": "Read-only native Windows sampling. Application tree = listener, contiguous Node ancestors and descendants; no unrelated processes stopped or inspected for command lines. New/terminated workers between samples may be missed. Capacity is normalized by logical CPU count. User workload and other Windows applications are uncontrolled; not a causal before/after comparison."}
    if include_browsers:
        browser_cpu = sum(item["browsers_cpu_ms"] for item in samples)
        report["browsers"] = {"cpu_ms": round(browser_cpu, 3), "capacity_pct": round(browser_cpu / (duration * 10 * logical), 3), "process_count_peak": max(item["browsers_process_count"] for item in samples), "scope": "All Chrome, Edge, Firefox, Brave and WebView2 processes accessible to the current user, including unrelated tabs/apps. Upper bound only; no claim that all this CPU belongs to FEBADCO. No titles, URLs, cookies or page content read."}
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--seconds", type=int, default=30)
    parser.add_argument("--port", type=int, default=3006)
    parser.add_argument("--label", default="baseline")
    parser.add_argument("--typecheck", action="store_true")
    parser.add_argument("--include-browsers", action="store_true")
    args = parser.parse_args()
    if not 2 <= args.seconds <= 180 or not re.fullmatch(r"[a-z0-9-]+", args.label):
        parser.error("Invalid bounded duration or label")
    if args.typecheck:
        Path("tmp").mkdir(exist_ok=True)
        output = Path("tmp") / ("cpu-typecheck-" + args.label + ".log")
        with output.open("w", encoding="utf-8") as log:
            child = subprocess.Popen([shutil.which("node"), "--max-old-space-size=1536", "node_modules/typescript/bin/tsc", "--noEmit", "--incremental", "false", "--extendedDiagnostics"], stdout=log, stderr=subprocess.STDOUT, creationflags=subprocess.CREATE_NO_WINDOW)
            try:
                report = audit(args.seconds, args.port, lambda: child.poll() is not None, child.pid)
                timed_out = child.poll() is None
                if timed_out:
                    child.kill()
                child.wait(timeout=10)
                created, exited, system, user = [w.FILETIME() for _ in range(4)]
                kernel.GetProcessTimes(w.HANDLE(int(child._handle)), c.byref(created), c.byref(exited), c.byref(system), c.byref(user))
                report["compiler"] = {"exit_code": child.returncode, "timed_out": timed_out, "cpu_ms": round((ticks(system) + ticks(user)) / 10000, 3), "private_mb_peak": max((item.get("compiler_private_mb") or 0 for item in report["samples"]), default=0), "incremental": False, "heap_limit_mb": 1536}
            finally:
                if child.poll() is None:
                    child.kill()
                    child.wait(timeout=10)
        compiler_output = output.read_text(encoding="utf-8", errors="replace")
        report["compiler"]["failure_category"] = "HEAP_LIMIT" if "heap out of memory" in compiler_output else "TIMEOUT" if report["compiler"]["timed_out"] else "TYPECHECK_ERROR" if report["compiler"]["exit_code"] else None
        report["compiler"]["diagnostics"] = [line.strip() for line in compiler_output.splitlines() if re.match(r"^(Files:|Lines of |Identifiers:|Symbols:|Types:|Instantiations:|Memory used:|.* time:)", line)]
    else:
        report = audit(args.seconds, args.port, include_browsers=args.include_browsers)
    target = Path("docs/performance/cpu-global-2026-12-10")
    target.mkdir(parents=True, exist_ok=True)
    (target / (args.label + ".json")).write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({key: value for key, value in report.items() if key not in ("samples", "processes")}))
    if report.get("compiler", {}).get("exit_code"):
        raise SystemExit(1)
