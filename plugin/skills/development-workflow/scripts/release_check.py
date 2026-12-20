'''Run with python -B release_check.py from a trusted Genora checkout.'''
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import zipfile

from release_package import ROOT, archive, inspect, inventory, payload, require

GITHUB = "https://github.com/GlennAyden/Genora.git"
CHECKS = ("regression", "legacy", "export", "attribution", "installScripts", "privacy", "firstUser")


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def review_files(path, tree):
    if not path:
        return list(CHECKS)
    review = read(path)
    if review.get("revision") != tree["head"] or review.get("digest") != tree["sha256"]:
        return ["Review is for another revision or content digest"]
    folder = path.resolve().parent
    missing = []
    for key in CHECKS:
        item = review.get("checks", {}).get(key) or {}
        file = folder / item.get("file", "")
        if (item.get("passed") is not True or not file.resolve().is_relative_to(folder)
                or not file.is_file() or file.is_symlink() or not file.stat().st_size
                or hashlib.sha256(file.read_bytes()).hexdigest() != item.get("sha256")):
            missing.append(key)
    return missing


def matrix_status(reports, candidate):
    matched, problems = set(), []
    for report in reports:
        host = report.get("host")
        node = report.get("node", "").lstrip("v")
        target = (report.get("platform"), report.get("arch"), node)
        ok = (report.get("snapshot") == candidate["snapshot"] and report.get("lock") == candidate["lock"]
              and report.get("version") == candidate["version"] and report.get("concurrent", 0) >= 2
              and all(report.get(k) is True for k in ("cold", "repair", "interrupted", "offlineExport", "example")))
        if not ok:
            problems.append("Failed or stale matrix " + str(target))
            continue
        if target[:2] != ("win32", "x64"):
            continue
        if node == "22.12.0":
            matched.add("minimum")
        if (node == "24.16.0" and isinstance(host, dict) and host.get("current") == candidate["version"]
                and host.get("previous") == ("4.2.0" if candidate["version"] in {"4.2.1", "4.3.0", "4.3.1", "4.4.0", "4.5.0"} else "4.0.1")
                and all(host.get(k) is True for k in ("rollback", "resume", "uninstall", "examplePlan"))):
            matched.add("primary")
    return problems + ["Missing matrix " + name for name in sorted({"minimum", "primary"} - matched)]


def blockers(data, tree, matrices, review, github):
    result = []
    if tree.get("byteMismatch"):
        result.append("Checkout bytes differ from Git. Check line endings and filters: " + ", ".join(tree["byteMismatch"]))
    elif not tree["clean"]:
        result.append("Working tree differs from HEAD")
    if not github.get("verified"):
        result.append("GitHub installation unverified for this revision")
    if not data["runtimeReady"]:
        result.append("Studio runtime unavailable")
    supply = data["supply"]
    if not supply.get("total") or supply.get("total") != supply.get("integrity"):
        result.append("Dependency inventory incomplete")
    advisory = supply["advisory"]
    if advisory["status"] != "reported":
        result.append("Advisory " + advisory["status"])
    elif advisory["findings"]["high"] or advisory["findings"]["critical"]:
        result.append("High or critical dependency findings")
    return result + matrix_status(matrices, data["candidate"]) + ["Review: " + k for k in review]


def public_install(branch, codex, tree, candidate):
    # Only install an exact, already reviewed local checkout from the official repository.
    if not branch:
        return {"verified": False}
    require(codex and codex.is_file(), "Supply --codex with an executable path")
    with TemporaryDirectory(prefix="genora-check-") as folder:
        home = Path(folder)
        repo = home / "repo"
        config = home / ".codex"
        config.mkdir()
        env = {k: v for k, v in os.environ.items() if not k.upper().startswith(("CODEX_", "GIT_", "OPENAI_"))}
        env.update(HOME=folder, USERPROFILE=folder, CODEX_HOME=str(config), APPDATA=str(home / "roaming"),
                   LOCALAPPDATA=str(home / "local"), GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1",
                   GIT_TERMINAL_PROMPT="0")
        def call(args):
            return subprocess.check_output(args, env=env, cwd=home, timeout=120, stderr=subprocess.PIPE)

        call(["git", "-c", "credential.helper=", "clone", "--depth=1", "--branch", branch, GITHUB, repo])
        files = payload(repo)
        remote = inventory(repo, files)
        if remote != tree or not tree["clean"]:
            return {"verified": False, "remote": remote["head"], "reason": "Different or uncommitted candidate"}
        for args in (["marketplace", "add", str(repo)], ["add", "genora@genora-local"], ["list", "--marketplace", "genora-local"]):
            call([codex.resolve(), "plugin", *args])
        cache = config / "plugins/cache/genora-local/genora" / candidate["version"]
        installed = {p.relative_to(cache).as_posix(): p.read_bytes() for p in cache.rglob("*") if p.is_file()}
        return {"verified": files == installed, "remote": remote["head"], "files": len(installed)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("artifact", "evidence", "advisory", "codex"):
        parser.add_argument("--" + name, type=Path)
    parser.add_argument("--github-branch")
    parser.add_argument("--matrix", action="append", type=Path, default=[])
    args = parser.parse_args()
    require(bool(args.github_branch) == bool(args.codex), "Provide --github-branch and --codex together")
    data = inspect(ROOT, args.advisory)
    files = payload(ROOT)
    require(b"MIT License" in files.get("LICENSE", b"") and "RELEASE.md" in files and "THIRD-PARTY.md" in files,
            "Missing license, release notes or attribution")
    tree = inventory(ROOT, files)
    package = archive(files, args.artifact)
    candidate = data["candidate"]
    matrices = [read(path) for path in args.matrix]
    review = review_files(args.evidence, tree)
    github = public_install(args.github_branch, args.codex, tree, candidate)
    issues = blockers(data, tree, matrices, review, github)
    require(files == payload(ROOT) and inventory(ROOT, files) == tree, "Inputs changed during verification")
    data["supply"].pop("packages", None)
    print(json.dumps(dict(**data, inventory=tree, archive=package, github=github, matrices=matrices,
                          blockers=issues, decision="blocked" if issues else "awaiting-owner"), indent=2))
    return 1 if issues else 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (ValueError, OSError, KeyError, TypeError, AttributeError, subprocess.SubprocessError, zipfile.BadZipFile) as error:
        print(json.dumps({"decision": "blocked", "error": str(error)}))
        sys.exit(2)
