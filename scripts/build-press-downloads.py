from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen
from zipfile import BadZipFile, ZIP_DEFLATED, ZipFile
from zlib import error as InvalidCompressedData


ROOT = Path(__file__).resolve().parents[1]
DOWNLOADS = ROOT / "assets" / "downloads"


def read_json(name):
    return json.loads((ROOT / "data" / name).read_text(encoding="utf-8"))


def read_image(source):
    if source.startswith("https://"):
        with urlopen(source, timeout=30) as response:
            data = response.read()
    else:
        data = (ROOT / source).read_bytes()

    # Some Steam filenames have a different extension from the image they serve.
    signatures = (
        (b"\xff\xd8\xff", ".jpg"),
        (b"\x89PNG\r\n\x1a\n", ".png"),
        (b"\x00\x00\x01\x00", ".ico"),
        (b"GIF8", ".gif"),
    )
    for signature, extension in signatures:
        if data.startswith(signature):
            return data, extension
    if data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        return data, ".webp"
    raise ValueError(f"Unrecognized image from {source}")


def screenshot_members(project, snapshot):
    shots = snapshot.get("screenshots", project.get("screenshots"))
    if shots is None:
        sources = [f"assets/art/{project['art']}-{number:02}.webp" for number in range(1, 4)]
    else:
        sources = [shot["full"] for shot in shots]
    return [(f"screenshot-{number:02}", source) for number, source in enumerate(sources, 1)]


def archive_signature(members):
    inputs = [
        (name, source, None if source.startswith("https://") else sha256((ROOT / source).read_bytes()).hexdigest())
        for name, source in members
    ]
    return sha256(json.dumps(inputs).encode()).hexdigest().encode()


def archive_is_current(path, signature, count):
    try:
        with ZipFile(path) as archive:
            return archive.comment == signature and len(archive.infolist()) == count and archive.testzip() is None
    except (FileNotFoundError, BadZipFile, InvalidCompressedData):
        return False


def main():
    projects = read_json("projects.json")
    catalog = read_json("steam.json")
    artwork = read_json("press-artwork.json")
    DOWNLOADS.mkdir(parents=True, exist_ok=True)

    with TemporaryDirectory(dir=DOWNLOADS) as staging, ThreadPoolExecutor(max_workers=8) as pool:
        pending = []
        for project in projects:
            app_id = str(project["appId"])
            galleries = {
                "screenshots": screenshot_members(project, catalog[app_id]),
                "press-kit-artwork": [(image["kind"], image["url"]) for image in artwork.get(app_id, [])],
            }
            for gallery, members in galleries.items():
                if not members:
                    continue
                filename = f"{project['slug']}-{gallery}.zip"
                destination = DOWNLOADS / filename
                signature = archive_signature(members)
                if archive_is_current(destination, signature, len(members)):
                    print(f"Up to date {filename}")
                    continue

                staged = Path(staging) / filename
                images = pool.map(read_image, (source for _, source in members))
                with ZipFile(staged, "w", compression=ZIP_DEFLATED) as archive:
                    for (name, _), (data, extension) in zip(members, images):
                        archive.writestr(f"{name}{extension}", data)
                    archive.comment = signature
                pending.append((staged, destination, len(members)))

        for staged, destination, count in pending:
            staged.replace(destination)
            print(f"Built {destination.name} with {count} images")


if __name__ == "__main__":
    main()
