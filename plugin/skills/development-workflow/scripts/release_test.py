import unittest
import hashlib
import json
from release_check import review_files, blockers
import zipfile
from pathlib import Path
from tempfile import TemporaryDirectory
from release_package import archive, payload, inventory, PUBLIC, git, check_scanner, ENGINE, ROOT, GRAMMARS


class PackageTests(unittest.TestCase):
    def test_scanner_notices_and_assets(self):
        names = ["SCANNER-NOTICES.md", ENGINE + "scanner-distribution.json",
                 *[ENGINE + name for name in GRAMMARS]]
        valid = {name: (ROOT / "plugin" / name).read_bytes() for name in names}
        check_scanner(valid)
        for name in GRAMMARS:
            with self.assertRaises(ValueError):
                check_scanner({**valid, ENGINE + name: b"modified"})
        missing = valid.copy()
        del missing["SCANNER-NOTICES.md"]
        incomplete = valid.copy()
        del incomplete[ENGINE + "tree-sitter-kotlin.wasm"]
        for files in (incomplete, missing, {**valid, "SCANNER-NOTICES.md": b"MIT only"},
                      {**valid, ENGINE + "tree-sitter-python.wasm": b"wrong"},
                      {**valid, ENGINE + "foreign.wasm": b"unknown"},
                      {**valid, ENGINE + "scanner-distribution.json": b"{}"}):
            with self.assertRaises(ValueError):
                check_scanner(files)

    def test_bad_archives(self):
        files = {"entry": b"123"}
        self.assertEqual(archive(files), archive(files))
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "a.zip"
            for key, data in [("../entry", b"123"), ("entry", b"124")]:
                with zipfile.ZipFile(path, "w") as out:
                    out.writestr(key, data)
                with self.assertRaises(ValueError):
                    archive(files, path)
            with zipfile.ZipFile(path, "w") as out:
                out.writestr("entry", b"123")
            path.write_bytes(path.read_bytes().replace(b"123", b"124", 1))
            with self.assertRaises(zipfile.BadZipFile):
                archive(files, path)

    def test_git_clean_can_hide_a_checkout_byte_difference(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name in PUBLIC:
                path = root / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(b"one\ntwo\n")
            (root / ".gitattributes").write_bytes(b"* text eol=lf\n")
            (root / ".gitignore").write_bytes(b"")
            git(root, "init", "-q")
            git(root, "-c", "core.hooksPath=.git/no-hooks", "add", "-f", "--", *sorted(PUBLIC))
            git(root, "-c", "core.hooksPath=.git/no-hooks", "-c", "user.name=Local test",
                "-c", "user.email=local@example.invalid", "commit", "-q", "--no-gpg-sign", "-m", "Fixture")
            self.assertTrue(inventory(root, {})["clean"])
            path = root / "AGENTS.md"
            # Make the clean status deterministic across Git versions and
            # timestamp resolutions, even with different checkout bytes.
            git(root, "update-index", "--assume-unchanged", "--", "AGENTS.md")
            path.write_bytes(b"one\r\ntwo\r\n")
            self.assertEqual(git(root, "show", "HEAD:AGENTS.md"), b"one\ntwo\n")
            self.assertEqual(path.read_bytes(), b"one\r\ntwo\r\n")
            self.assertFalse(git(root, "status", "--porcelain"))
            report = inventory(root, {})
            self.assertFalse(report["clean"])
            self.assertEqual(report["byteMismatch"], ["AGENTS.md"])
            path.write_bytes(b"one\ntwo\n")
            self.assertTrue(inventory(root, {})["clean"])

    def test_internal_data(self):
        with TemporaryDirectory() as tmp:
            repo = Path(tmp)
            for name in [".codex-plugin/plugin.json", "source-snapshot.json", ".room/private.md"]:
                file = repo / "plugin" / name
                file.parent.mkdir(parents=True, exist_ok=True)
                file.write_bytes(b"{}")
            with self.assertRaisesRegex(ValueError, "Unexpected package"):
                payload(repo)



class GateTests(unittest.TestCase):
    def test_evidence_bound_to_files_and_revision(self):
        tree = dict(head="a", sha256="b")
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "review.json"
            log = path.with_name("suite.log")
            log.write_bytes(b"ok")
            evidence = dict(file="suite.log", sha256=hashlib.sha256(b"ok").hexdigest(), passed=True)
            path.write_text(json.dumps(dict(revision="a", digest="b", checks=dict(regression=evidence))))
            self.assertNotIn("regression", review_files(path, tree))
            self.assertIn("legacy", review_files(path, tree))
            self.assertIn("another revision", review_files(path, dict(tree, head="z"))[0])
            log.write_bytes(b"changed")
            self.assertIn("regression", review_files(path, tree))

    def test_upgrade_uses_latest_public_base(self):
        from release_check import matrix_status
        candidate = dict(snapshot="sample", lock="hash", version="4.5.0")
        row = dict(**candidate, cold=True, interrupted=True, repair=True, concurrent=2,
                   example=True, offlineExport=True, platform="win32", arch="x64")
        host = dict(previous="4.2.0", current=candidate["version"], rollback=True, resume=True, uninstall=True, examplePlan=True)
        records = [dict(row, node="v22.12.0"), dict(row, node="v24.16.0", host=host)]
        self.assertFalse(matrix_status(records, candidate))
        host["previous"] = "4.0.1"
        self.assertTrue(matrix_status(records, candidate))

    def test_fail_closed(self):
        candidate = dict(snapshot="a", lock="b", version="4.1.0")
        data = dict(candidate=candidate, runtimeReady=True, supply=dict(total=1, integrity=1,
                    advisory=dict(status="reported", findings=dict(high=0, critical=0))))
        common = dict(**candidate, cold=True, interrupted=True, repair=True, concurrent=2,
                      example=True, offlineExport=True, platform="win32", arch="x64")
        small = dict(common, node="v22.12.0")
        full = dict(common, node="v24.16.0", host=dict(previous="4.0.1", current="4.1.0",
                    rollback=True, resume=True, uninstall=True, examplePlan=True))
        def gate(rows):
            return blockers(data, dict(clean=True), rows, [], dict(verified=True))
        self.assertFalse(gate([small, full]))
        for change in [dict(snapshot="other"), dict(host="skipped"), dict(arch="arm64"), dict(example=False)]:
            self.assertTrue(gate([small, dict(full, **change)]))
        data["supply"]["advisory"]["status"] = "stale"
        self.assertTrue(gate([small, full]))
        data["supply"]["advisory"]["status"] = "reported"
        data["runtimeReady"] = False
        self.assertTrue(gate([small, full]))

if __name__ == "__main__":
    unittest.main()
