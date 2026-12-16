"""Regression cases for the offline staged-snapshot verifier."""
import unittest
from verify import check


class VerifyTests(unittest.TestCase):
    def test_private_paths(self):
        for name in (".env", "local/credentials.json", "out/app.apk", "private-core/file.txt"):
            self.assertIn("private-file", check(name, b"synthetic"))
        self.assertEqual(check("README.md", b"synthetic"), set())

    def test_meta_policy(self):
        start = b"<!doctype html><html><head>"
        good = b'<meta name="referrer" content="strict-origin-when-cross-origin"><meta http-equiv="Content-Security-Policy" content="base-uri \'none\'; object-src \'none\'">'
        self.assertIn("page-policy", check("index.html", start + b"</head></html>"))
        self.assertEqual(check("index.html", start + good + b"</head></html>"), set())

    def test_workflow_pinning(self):
        start = b"permissions: {}\njobs:\n  test:\n    steps:\n"
        self.assertIn("action-version", check(".github/workflows/test.yml", start + b"      - uses: actions/checkout@v4\n"))
        self.assertEqual(check(".github/workflows/test.yml", start + b"      - uses: actions/checkout@" + b"a"*40 + b"\n"), set())

    def test_android_policy(self):
        start = b'<manifest xmlns:android="http://schemas.android.com/apk/res/android">'
        end = b"</manifest>"
        path = "app/src/main/AndroidManifest.xml"
        self.assertIn("android-policy", check(path, start + b'<application android:allowBackup="true"/>' + end))
        self.assertEqual(check(path, start + b'<application android:allowBackup="false" android:usesCleartextTraffic="false"/>' + end), set())


if __name__ == "__main__":
    unittest.main()
