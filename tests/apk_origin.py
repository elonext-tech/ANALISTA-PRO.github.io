"""Validate the installed app's Pages origin, including older package builds."""
import sys
import zipfile

site = b"https://elonext-tech.github.io/ANALISTA-PRO.github.io/"
obsolete = (b"https://oanalistapro.github.io/", b"https://junhodorval-afk.github.io/")
with zipfile.ZipFile(sys.argv[1]) as archive:
    dex = [archive.read(n) for n in archive.namelist()
           if n.startswith("classes") and n.endswith(".dex")]
    if any(old in block for old in obsolete for block in dex):
        raise SystemExit("APK contém um endereço antigo do Pages")
    if not any(site in block for block in dex):
        raise SystemExit("Endereço do Pages ausente no APK")
print(site.decode())
