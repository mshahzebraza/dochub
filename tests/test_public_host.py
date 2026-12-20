"""Public-host policy check. Run: python3 tests/test_public_host.py"""
import http.client
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

DOCHUB = Path(__file__).resolve().parent.parent / "bin" / "dochub"
PUBLIC = "docs.example.com"


class Hub:
    """A dochub server on a free port with its own scratch data."""

    def __init__(self, **settings):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name).resolve()
        self.registry = self.root / "data" / "registry.json"
        site = self.root / "private-home"
        files = {
            "html/index.html": "<html><body>page</body></html>",
            "html/sub/notes.md": "# Notes",
            "html/.env": "SECRET",
            "html/.git/config": "SECRET",
            "html/a.b/..c/x.txt": "SECRET",
            "list/one.txt": "one",
            "list/deep/two.txt": "two",
            "registered-name.md": "# Single",
            "plan/plan.mdx": "kind: plan",
            "outside.txt": "SECRET",
        }
        for name, text in files.items():
            path = site / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text)
        (site / "html/locked").mkdir(mode=0)  # for any user but root, looking inside raises an error
        docs = [
            ("html", "html", "dir", "mounted"),
            ("list", "list", "dir", "mounted"),
            ("md", "registered-name.md", "md", "mounted"),
            ("plan", "plan", "plan", "mounted"),
            ("plan-as-dir", "plan", "dir", "mounted"),
            ("gone", "no-such-folder", "dir", "mounted"),
            ("old", "html", "dir", "archived"),
        ]
        self.registry.parent.mkdir()
        self.registry.write_text(json.dumps({"version": 1, "docs": [
            {"id": f"o/w/{slug}", "org": "o", "workspace": "w", "slug": slug, "title": f"Registry title {slug}",
             "path": str(site / path), "kind": kind, "status": status, "updated_at": "2026-01-02"}
            for slug, path, kind, status in docs]}))
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            self.port = s.getsockname()[1]
        env = {k: v for k, v in os.environ.items() if not k.startswith("DOCHUB_")}
        env.update(settings, DOCHUB_PORT=str(self.port), DOCHUB_DATA=str(self.registry.parent))
        self.log = open(self.root / "log", "w+")
        self.proc = subprocess.Popen([sys.executable, str(DOCHUB), "_serve"], env=env, stderr=self.log)
        for _ in range(100):
            with socket.socket() as s:
                if s.connect_ex(("127.0.0.1", self.port)) == 0:
                    return
            time.sleep(0.05)
        self.stop()
        raise RuntimeError("dochub did not start")

    def stop(self):
        self.proc.terminate()
        self.proc.wait(10)
        self.log.close()
        self.tmp.cleanup()

    def ask(self, method, path, *hosts, body=None, headers=()):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        conn.putrequest(method, path, skip_host=True)
        for host in hosts:
            conn.putheader("Host", host)
        for name, value in headers:
            conn.putheader(name, value)
        if body is not None:
            conn.putheader("Content-Length", str(len(body)))
        conn.endheaders(body)
        res = conn.getresponse()
        text = res.read().decode("utf-8", "replace")
        conn.close()
        return res.status, text, res.headers


class PublicHost(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.hub = Hub(DOCHUB_PUBLIC_HOST=PUBLIC, DOCHUB_BIND="0.0.0.0")
        cls.addClassCleanup(cls.hub.stop)
        cls.local = f"127.0.0.1:{cls.hub.port}"

    def public(self, method, path, host=PUBLIC, **kw):
        status, text, headers = self.hub.ask(method, path, host, **kw)
        self.assertEqual(headers["X-Robots-Tag"], "noindex", path)
        for private in (str(self.hub.root), "private-home", "registered-name", "no-such-folder",
                        "Registry title", "2026-01-02", "dochub-meta", "/_dochub/comments.js", 'href="/"', "SECRET"):
            self.assertNotIn(private, text, path)
        return status, text, headers

    def test_documents_are_served(self):
        for path, expected in {
            "/d/o/w/html/": "page",
            "/d/o/w/html/index.html": "page",
            "/d/o/w/html/sub/notes.md": "# Notes",
            "/d/o/w/html/sub/notes.md?raw=1": "# Notes",
            "/d/o/w/md/": "# Single",
            "/d/o/w/md/?bare=1": "# Single",
            "/d/o/w/list/": "one.txt",
            "/d/o/w/list/deep/": "two.txt",
            "/_dochub/marked.min.js": "marked",
        }.items():
            status, text, headers = self.public("GET", path)
            self.assertEqual(status, 200, path)
            self.assertIn(expected, text, path)
            head_status, head_text, head_headers = self.public("HEAD", path)
            self.assertEqual((head_status, head_text), (200, ""), path)
            self.assertEqual(head_headers["Content-Length"], headers["Content-Length"], path)
        status, _, headers = self.public("GET", "/d/o/w/list/deep")
        self.assertEqual((status, headers["Location"]), (301, "/d/o/w/list/deep/"))

    def test_host_name_forms(self):
        for host in (PUBLIC.upper(), f"{PUBLIC}:443"):
            self.assertEqual(self.public("GET", "/d/o/w/html/", host)[0], 200, host)
            self.assertEqual(self.public("GET", "/", host)[0], 404, host)

    def test_everything_else_is_the_same_404(self):
        unknown = self.public("GET", "/d/o/w/unknown/")
        self.assertEqual(unknown[0], 404)
        for path in (
            "/", "/index.html", "/o/o/", "/o/o/w/w/", "/api", "/api/", "/api/comments?org=o&workspace=w&slug=html",
            "/_dochub/comments.js", "/_dochub/", "/d/", "/d/o/w/", "/new-route", "/%61pi",
            "/d/o/w/old/", "/d/o/w/gone/", "/d/o/w/plan/", "/d/o/w/plan", "/d/o/w/plan/plan.mdx",
            "/d/o/w/plan-as-dir/", "/d/o/w/plan-as-dir/plan.mdx", "/d/o/w/html/missing",
            "/d/o/w/html/.env", "/d/o/w/html/%2eenv", "/d/o/w/html/.git/config", "/d/o/w/html/%2Egit%2fconfig",
            "/d/o/w/html/.env;x", "/d/o/w/html/a.b/..c/x.txt", "/d/o/w/html/../../../../api",
            "/d/o/w/html/../outside.txt", "/d/o/w/html/%2e%2e/outside.txt", "/d/o/w/html/..%2foutside.txt",
            "/d/o/w/html/%2e%2e%2Foutside.txt", "/d/o/w/html/%252e%252e/outside.txt",
            "/d/o/w/html/%00", "/d/o/w/html/" + "x" * 300, "/d/o/w/html/" + "x/" * 3000,
            "/d/o/w/html/locked/x", "/%2Fd/o/w/html/sub",
        ):
            status, text, _ = self.public("GET", path)
            self.assertEqual((status, text), (404, unknown[1]), path)

    def test_other_methods_are_404_and_change_nothing(self):
        before = self.hub.registry.read_text()
        body = b'{"org":"o","workspace":"w","slug":"html","all":true}'
        for method in ("POST", "PUT", "DELETE", "PATCH", "OPTIONS", "BREW"):
            for path in ("/api/rm", "/api/archive", "/api/plan/open", "/api/comments", "/d/o/w/html/"):
                self.assertEqual(self.public(method, path, body=body)[0], 404, (method, path))
        self.assertEqual(self.hub.registry.read_text(), before)

    def test_refused_before_the_body_is_read(self):
        # The body never arrives, so a server that reads it first would time out here.
        for host, want in ((PUBLIC, 404), ("other.example", 403)):
            status, *_ = self.hub.ask("POST", "/api/rm", host, headers=[("Content-Length", "50")])
            self.assertEqual(status, want)

    def test_other_hosts_are_403(self):
        port = self.hub.port
        for hosts in ((), ("",), ("other.example",), (f"{PUBLIC}.evil.com",), (f"x{PUBLIC}",), (f"{PUBLIC}:x",),
                      ("docsXexample.com",), ("127.0.0.1",), (f"127.0.0.1:{port + 1}",), (PUBLIC, self.local)):
            for method, path in (("GET", "/"), ("GET", "/d/o/w/html/"), ("POST", "/api/rm"), ("HEAD", "/")):
                self.assertEqual(self.hub.ask(method, path, *hosts)[0], 403, (hosts, method, path))

    def test_forwarded_headers_are_ignored(self):
        forwarded = [("X-Forwarded-Host", self.local), ("X-Forwarded-For", "127.0.0.1"), ("Forwarded", f"host={self.local}")]
        self.assertEqual(self.public("GET", "/", headers=forwarded)[0], 404)
        self.assertEqual(self.hub.ask("GET", "/", "other.example", headers=[("X-Forwarded-Host", PUBLIC)])[0], 403)

    def test_local_host_keeps_the_hub(self):
        for host in (self.local, f"localhost:{self.hub.port}"):
            check_full_hub(self, self.hub, host)


class SettingsUnset(unittest.TestCase):
    def test_any_host_gets_the_full_hub(self):
        hub = Hub()
        self.addCleanup(hub.stop)
        for host in (f"127.0.0.1:{hub.port}", PUBLIC, "other.example"):
            check_full_hub(self, hub, host)
        self.assertEqual(hub.ask("GET", "/")[0], 200)  # no Host header


def check_full_hub(test, hub, host):
    status, page, headers = hub.ask("GET", "/d/o/w/html/", host)
    test.assertEqual(status, 200)
    test.assertIsNone(headers["X-Robots-Tag"])
    for part in ("dochub-meta", "/_dochub/comments.js", str(hub.root)):
        test.assertIn(part, page)
    test.assertIn("← hub", hub.ask("GET", "/d/o/w/md/", host)[1])
    test.assertIn(str(hub.root), hub.ask("GET", "/d/o/w/list/", host)[1])
    for method, path, want in (
        ("GET", "/", 200), ("GET", "/api", 200), ("GET", "/o/o/", 200), ("GET", "/_dochub/comments.js", 200),
        ("GET", "/d/o/w/plan/", 200), ("GET", "/d/o/w/html/.env", 200), ("GET", "/d/o/w/old/", 503),
        ("GET", "/d/o/w/html/..%2foutside.txt", 403), ("GET", "/d/o/w/unknown/", 404),
        ("OPTIONS", "/api/rm", 204), ("POST", "/api/nope", 404), ("HEAD", "/", 501), ("PUT", "/", 501),
    ):
        test.assertEqual(hub.ask(method, path, host)[0], want, (host, method, path))


if __name__ == "__main__":
    unittest.main()
