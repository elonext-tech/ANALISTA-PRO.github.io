"""Offline policy checks for the Android app generated in apk.yml."""
import hashlib
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import textwrap

# Public release 1.13, verified with apksigner and aapt.
SIGNER = "32c81471cfbe6128ced10b9979f766967f20e27f46ec3d9a56ca722c1bbd485f"
APP_SHA1 = "b8f4e1062f0aa923bff67d29a344b155bb0c772a"
LIVE_SHA1 = "1cb34f45417a33e24c20955fece725f4b0f71ec5"
CLIENT = "ed5143e7f7331881b78da997a9d18cb30d4dce3f604b3cce5497dd23360001ec"


def check_navigation():
    workflow = Path(".github/workflows/apk.yml").read_text()
    source = workflow.split("Navigation.java <<'EOF'\n", 1)[1].split("\n          EOF", 1)[0]
    with tempfile.TemporaryDirectory() as tmp:
        Path(tmp, "Navigation.java").write_text(textwrap.dedent(source))
        Path(tmp, "Check.java").write_text("""
package com.analistapro.app;
class Check {
    public static void main(String[] args) {
        String site = Navigation.SITE;
        assert site.equals("https://elonext-tech.github.io/ANALISTA-PRO.github.io/");
        assert !Navigation.official("https://oanalistapro.github.io/ANALISTA-PRO.github.io/");
        assert Navigation.official(site + "?tabela=1&camp=pc-ABC#checklist");
        assert Navigation.official(site + "index.html?checklist=1");
        assert Navigation.official(Navigation.FALLBACK);
        assert !Navigation.official("https://elonext-tech.github.io/outro/");
        assert !Navigation.official("https://example.org/");
        assert !Navigation.official(site.replace("https:", "http:"));
        assert !Navigation.official(site.replace(".io/", ".io:8080/"));
        assert !Navigation.official(site.replace("https://", "https://user@"));
        assert !Navigation.official(null);
        assert Navigation.https(Navigation.parse("https://example.org/"));
        String query = "camp=pc-ABC__01&nome=Final%20A";
        String uri = "intent://live?" + query + "#Intent;scheme=analistapro;package="
                   + Navigation.LIVE_PACKAGE + ";S.browser_fallback_url=https%3A%2F%2Fexample.org;end";
        assert ("analistapro://live?" + query).equals(Navigation.live(uri));
        assert Navigation.live(uri.replace(Navigation.LIVE_PACKAGE, "other.app")) == null;
        assert Navigation.live(uri.replace("camp=", "other=")) == null;
    }
}
""")
        subprocess.run(["javac", "-d", ".", "Navigation.java", "Check.java"], cwd=tmp, check=True)
        subprocess.run(["java", "-ea", "com.analistapro.app.Check"], cwd=tmp, check=True)


def check_client(client):
    if hashlib.sha256(client.encode()).hexdigest() != CLIENT:
        raise SystemExit("Cliente OAuth divergente")


def check_apk(path, code=None, *, live=False):
    tools = Path(os.environ["ANDROID_HOME"], "build-tools", os.getenv("ANDROID_BUILD_TOOLS", "35.0.0"))

    def query(tool, *args):
        return subprocess.check_output([tools / tool, *args, path], text=True)

    result = query("apksigner", "verify", "--print-certs")
    expected_sha1 = LIVE_SHA1 if live else APP_SHA1
    if re.findall(r"Signer #\d+ certificate SHA-1 digest: (\w+)", result) != [expected_sha1]:
        raise SystemExit("Certificado incompatível com o OAuth Android")
    if live:
        manifest = query("aapt", "dump", "badging")
        if not manifest.startswith("package: name='com.analistapro.live' ") or "application-debuggable" in manifest:
            raise SystemExit("Pacote ou variante incorreta do transmissor")
        return
    if re.findall(r"Signer #\d+ certificate SHA-256 digest: (\w+)", result) != [SIGNER]:
        raise SystemExit("Assinatura divergente")
    manifest = query("aapt", "dump", "badging")
    if not manifest.startswith(f"package: name='com.analistapro.app' versionCode='{code}' versionName='1.{code}' "):
        raise SystemExit("Pacote ou versão divergente")
    if ("sdkVersion:'26'" not in manifest or "targetSdkVersion:'35'" not in manifest
            or "application-debuggable" in manifest):
        raise SystemExit("SDK ou variante divergente")
    import zipfile
    with zipfile.ZipFile(path) as apk:
        if "lib/arm64-v8a/libjingle_peerconnection_so.so" not in apk.namelist():
            raise SystemExit("WebRTC ARM64 ausente")
    resources = query("aapt", "dump", "--values", "resources")
    clients = re.findall(r':string/google_web_client_id: t=[^\n]+\n\s+\(string\d*\) "([^"]+)"', resources)
    if len(clients) != 1:
        raise SystemExit("Cliente OAuth ausente ou duplicado")
    check_client(clients[0])


if __name__ == "__main__":
    if len(sys.argv) == 1:
        check_navigation()
        workflow = Path(".github/workflows/apk.yml").read_text()
        assert "new Intent(MainActivity.this, LiveActivity.class)" in workflow
        assert '.setPackage(Navigation.LIVE_PACKAGE)' not in workflow
        assert 'android:name=".LiveService" android:exported="false"' in workflow
        assert 'android:foregroundServiceType="mediaProjection"' in workflow
        src = Path('live-android/LiveService.java').read_text()
        owns = src[src.index('static boolean owns('):].split('\n    }',1)[0] + '}'
        with tempfile.TemporaryDirectory() as tmp:
            Path(tmp,'Owner.java').write_text('class Owner { ' + owns + """
                public static void main(String[] args) {
                    assert owns("abc","pc-abc");
                    assert owns("abc","pc-abc__liga");
                    assert !owns("abc","pc-abcd");
                    assert !owns("abc","pc-abc__");
                    assert !owns("abc","pc-abc__a/b");
                    assert !owns("abc","pc-abc__" + "x".repeat(41));
                    assert !owns(null,"pc-abc");
                }
            }""")
            subprocess.run(["java", "-ea", "Owner.java"], cwd=tmp, check=True)
    elif sys.argv[1:] == ["--oauth-env"]:
        check_client(os.environ.get("GOOGLE_WEB_CLIENT_ID", ""))
    elif len(sys.argv) == 3 and sys.argv[1] == "--live":
        check_apk(sys.argv[2], live=True)
    else:
        apk, expected = sys.argv[1:]
        if int(expected) <= 13:
            raise SystemExit("Versão obsoleta")
        check_apk(apk, int(expected))
