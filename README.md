# Kostos, with receipt scanning (unofficial fork)

> [!NOTE]
> This is a modified fork of **[Kostos by shynewt](https://github.com/shynewt/kostos)**, an app for splitting group expenses that works offline, is end-to-end encrypted and needs no accounts. It isn't made or supported by the original author.
>
> **If you're looking for Kostos itself, use the [original project](https://github.com/shynewt/kostos) or [kostos.app](https://kostos.app).**

## Why this fork exists

To add receipt scanning for our own household: take a photo of a German or English receipt, check the pre-filled total, date, store and payer, and save the expense. The photo is read on the phone itself and never uploaded.

**To use it:** download the scanning files once under Settings → Receipt scanning (about 55 MB on iPhone, 70 MB on Android). After that, a new expense has a "Scan receipt" button, which also works offline.

**Status:** works on Android. Not tested on an iPhone yet.

## Changes from the original

| Version | Based on | Changes |
| --- | --- | --- |
| 3.7.101 (2026-12-26) | [Kostos 3.7.0](https://github.com/shynewt/kostos/releases/tag/v3.7.0) | Receipt scanning as an optional download. The payer is found from the card's last digits, which the group shares under Settings → Cards. A new expense with the same amount and date as another gets a note. The server sends cross-origin isolation headers. |
| 3.7.100 (2026-12-26) | [Kostos 3.7.0](https://github.com/shynewt/kostos/releases/tag/v3.7.0) | None, only published from this repo |

Versions keep the major and minor number of the Kostos release they're based on, with a patch number from 100 up.

For features, screenshots and how the encryption and sync work, see the [original README](https://github.com/shynewt/kostos/blob/v3.7.0/README.md).

## Self-hosting

```yaml
services:
  kostos:
    image: ghcr.io/g-burciu/kostos:3.7.101
    restart: unless-stopped
    ports:
      - "127.0.0.1:8080:8080"
    volumes:
      - kostos-data:/data

volumes:
  kostos-data:
```

Kostos only works over HTTPS (or on `localhost`), so put a reverse proxy with WebSocket support in front of it. The [original instructions](https://github.com/shynewt/kostos/blob/v3.7.0/README.md#self-hosting) apply, with this image name. See also [Running a Kostos server](docs/self-hosting.md).

This fork is maintained for personal use, so there are no promises about support or updates.

## Development

```sh
npm install
npm run sync   # in a separate terminal
npm run dev    # http://localhost:5173
```

Run `npm run check` and `npm test` before committing. To bring in a new Kostos release:

```sh
git remote add upstream https://github.com/shynewt/kostos.git   # once
git fetch upstream --tags
git merge v3.8.0   # the release to merge
```

## Credits and license

Kostos is created by [shynewt](https://github.com/shynewt) and its contributors. Please don't report problems with this fork to them, unless they also happen in the original app.

Scanning uses [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) and its models (Apache-2.0), [OpenCV.js](https://github.com/TechStark/opencv-js) (Apache-2.0) and [ONNX Runtime](https://github.com/microsoft/onnxruntime) (MIT).

Like the original, this fork is licensed under AGPL-3.0-only, see [LICENSE](LICENSE). This repository holds its complete source code.
