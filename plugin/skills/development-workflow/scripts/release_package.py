# Read-only packaging checks for maintainers.
import hashlib
import io
import json
from pathlib import Path
import stat
import subprocess
import zipfile

SCRIPTS = Path(__file__).resolve().parent
GENERATOR = SCRIPTS / "change-site"
ROOT = SCRIPTS.parents[3]
PUBLIC = {".gitignore", ".gitattributes", ".agents/plugins/marketplace.json", "README.md", "AGENTS.md"}
SNAPSHOT = "source-snapshot.json"


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def inspect(repo, advisory=None):
    # Share the same strict inspection used for updates and rollbacks.
    script = '''
    import {inspect,marketplace} from './lifecycle.mjs'
    import {supplyCheck} from './supply-check.mjs'
    import {doctor,readyForOffline} from './runtime-check.mjs'
    import {join} from 'node:path'
    const [,repo,report]=process.argv, root=join(repo,'plugin')
    const dir=join(root,'skills/development-workflow/scripts/change-site')
    marketplace(repo)
    const runtime=doctor(dir)
    console.log(JSON.stringify({candidate:inspect(root),runtime,runtimeReady:readyForOffline(runtime),supply:supplyCheck(dir,report)}))
    '''
    args = ["node", "--input-type=module", "-e", script, str(repo)]
    if advisory:
        args.append(str(Path(advisory).resolve()))
    proc = subprocess.run(args, cwd=GENERATOR, capture_output=True, timeout=90)
    require(proc.returncode == 0, proc.stderr.decode("utf8", "replace")[:1200])
    return json.loads(proc.stdout)


ENGINE = "skills/development-workflow/scripts/change-site/"
GRAMMARS = {"tree-sitter-c_sharp.wasm", "tree-sitter-go.wasm", "tree-sitter-java.wasm", "tree-sitter-kotlin.wasm", "tree-sitter-python.wasm", "tree-sitter-rust.wasm", "tree-sitter-swift.wasm"}


def check_scanner(files):
    descriptor = json.loads(files.get(ENGINE + "scanner-distribution.json", b"{}"))
    require(set(descriptor.get("grammars", {})) == GRAMMARS, "Missing scanner inventory")
    require(set(descriptor.get("runtime", {})) == {"tree-sitter.js", "tree-sitter.wasm"}, "Missing scanner runtime inventory")
    origins = descriptor.get("provenance", {})
    require(set(origins) == GRAMMARS and all(
        item.get("version") and item.get("revision") and item.get("integrity") and item.get("license")
        and item.get("artifact", "").startswith("https://") for item in origins.values()
    ), "Missing scanner component provenance")
    notice = files.get("SCANNER-NOTICES.md")
    require(notice and hashlib.sha256(notice).hexdigest() == descriptor.get("notice"),
            "Missing or changed scanner attribution")
    require(all(ENGINE + leaf in files for leaf in GRAMMARS), "Incomplete scanner grammar set")
    for name, data in files.items():
        if name.endswith(".wasm"):
            require(name.startswith(ENGINE) and name[len(ENGINE):] in GRAMMARS
                    and hashlib.sha256(data).hexdigest() == descriptor["grammars"][name[len(ENGINE):]],
                    "Unknown or modified grammar: " + name)


def payload(repo):
    folder = repo / "plugin"
    paths = {}
    folded = set()
    for file in folder.rglob("*"):
        require(not file.is_symlink() and not getattr(file, "is_junction", lambda: False)(), "Linked file in package")
        if file.is_dir():
            continue
        path = file.relative_to(folder)
        name = path.as_posix()
        require(file.is_file() and file.resolve().is_relative_to(folder.resolve()), "Invalid package path")
        require(not (set(part.lower() for part in path.parts) & {".room", ".genora", ".git", "node_modules", "__pycache__"})
                and not path.name.lower().startswith((".env", ".npmrc"))
                and path.suffix.lower() in {".md", ".json", ".js", ".mjs", ".jsx", ".css", ".png", ".yaml", ".py"}
                or name == "LICENSE" or name in {ENGINE + leaf for leaf in GRAMMARS}, "Unexpected package file: " + name)
        require(name.casefold() not in folded and "\\" not in name and ":" not in name, "Ambiguous path: " + name)
        folded.add(name.casefold())
        paths[name] = file.read_bytes()
    require(".codex-plugin/plugin.json" in paths and SNAPSHOT in paths, "Missing package metadata")
    check_scanner(paths)
    return paths


def archive(files, artifact=None):
    if artifact is None:
        stream = io.BytesIO()
        with zipfile.ZipFile(stream, "w", zipfile.ZIP_DEFLATED) as out:
            for name, data in sorted(files.items()):
                out.writestr(zipfile.ZipInfo(name), data, compress_type=zipfile.ZIP_DEFLATED)
        data = stream.getvalue()
    else:
        require(artifact.stat().st_size < 100 * 1024**2, "Unexpected archive size")
        data = artifact.read_bytes()
    with zipfile.ZipFile(io.BytesIO(data)) as source:
        require(len(source.infolist()) == len(files) and set(source.namelist()) == set(files),
                "ZIP inventory differs from source")
        for entry in source.infolist():
            raw = files[entry.filename]
            require(not stat.S_ISLNK(entry.external_attr >> 16) and not entry.flag_bits & 1 and
                    entry.file_size == len(raw) and source.read(entry) == raw, "ZIP mismatch: " + entry.filename)
    return dict(mode="supplied" if artifact else "memory", files=len(files),
                bytes=len(data), sha256=hashlib.sha256(data).hexdigest())


def git(repo, *args):
    return subprocess.check_output(["git", *args], cwd=repo, timeout=60, stderr=subprocess.PIPE)


def inventory(repo, files):
    expected = {"plugin/" + k: v for k, v in files.items()}
    for key in PUBLIC:
        path = repo / key
        require(path.is_file() and not path.is_symlink() and path.resolve().is_relative_to(repo), "Missing or linked " + key)
        expected[key] = path.read_bytes()
    listed = set(git(repo, "ls-files", "--cached", "--others", "--exclude-standard", "-z").decode().split("\0")) - {""}
    require(listed == expected.keys(), "Review distribution paths: " + str(sorted(listed ^ expected.keys())[:8]))
    head = git(repo, "rev-parse", "HEAD").decode().strip()
    # The tree covers all public files, including documentation outside the plugin.
    changes = git(repo, "status", "--porcelain=v1", "--untracked-files=all", "-z").split(b"\0")
    digest = hashlib.sha256()
    for name, value in sorted(expected.items()):
        digest.update(name.encode() + b"\0" + hashlib.sha256(value).digest())
    tracked = set(git(repo, "ls-files", "-z").decode().split("\0")) - {""}
    result = dict(head=head, files=len(expected), new=len(expected.keys()-tracked),
                  clean=not any(changes), sha256=digest.hexdigest())
    if result["clean"]:
        # Git status accepts line-ending conversion. Distribution hashes cover
        # raw bytes, so compare with the committed blobs before certifying them.
        tree = {}
        for entry in git(repo, "ls-tree", "-rz", "--full-tree", head).split(b"\0"):
            if entry:
                meta, name = entry.split(b"\t", 1)
                tree[name.decode()] = meta.split()[-1].decode()
        algorithm = "sha256" if len(head) == 64 else "sha1"
        mismatches = set(tree) ^ expected.keys()
        for name, raw in expected.items():
            blob = b"blob %d\0" % len(raw) + raw
            if tree.get(name) != hashlib.new(algorithm, blob, usedforsecurity=False).hexdigest():
                mismatches.add(name)
        if mismatches:
            result.update(clean=False, byteMismatch=sorted(mismatches)[:8])
    return result
