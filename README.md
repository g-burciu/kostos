# Kostos, with receipt scanning (unofficial fork)

> [!NOTE]
> This is a modified fork of **[Kostos by shynewt](https://github.com/shynewt/kostos)**, an app for splitting group expenses that works offline, is end-to-end encrypted and needs no accounts. It isn't made or supported by the original author.
>
> **If you're looking for Kostos itself, use the [original project](https://github.com/shynewt/kostos) or [kostos.app](https://kostos.app).**

## Why this fork exists

To add receipt scanning for our own household: take a photo of a German or English receipt, check the pre-filled total, date, store and payer, and save the expense. The photo is read on the phone itself and never uploaded.

**To use it:** tap the camera next to the title of a new expense. The first time, it offers to download the scanning files (about 55 MB on iPhone, 70 MB on Android). After that, it also works offline. Settings → Receipt scanning updates or removes the files.

**Status:** works on Android and on an iPhone 15 Pro.

This fork is maintained for personal use, so there are no promises about support or updates.

## Changes from the original

| Version | Based on | Changes |
| --- | --- | --- |
| 3.7.106 (2026-12-31) | [Kostos 3.7.0](https://github.com/shynewt/kostos/releases/tag/v3.7.0) | Nothing runs in the background anymore: the app disconnects once everything is synced, and connects again when it's opened. If the server can't be reached, it tries less often. |
| 3.7.105 (2026-12-29) | [Kostos 3.7.0](https://github.com/shynewt/kostos/releases/tag/v3.7.0) | The date picker opens on the iPhone. Going back from an expense returns to the same place in the list. The card is also found after a very long row of # signs. |
| 3.7.104 (2026-12-28) | [Kostos 3.7.0](https://github.com/shynewt/kostos/releases/tag/v3.7.0) | The camera button is always there and offers the scanning download on the first tap. Item barcodes and a fuel terminal's own number are no longer taken for the card. |
| 3.7.103 (2026-12-27) | [Kostos 3.7.0](https://github.com/shynewt/kostos/releases/tag/v3.7.0) | A more compact expense form: two people fit on one phone screen without scrolling. The note button only shows for expenses that already have a note. With "Fixed ratio" as the default split, a new expense always opens on Shares, even at 1:1. |
| 3.7.102 (2026-12-27) | [Kostos 3.7.0](https://github.com/shynewt/kostos/releases/tag/v3.7.0) | Fixes for the iPhone: the Home Screen app no longer sits underneath the status bar, and scanning many receipts no longer runs out of memory. Card digits are also found when the printed mask is too pale to read. |
| 3.7.101 (2026-12-26) | [Kostos 3.7.0](https://github.com/shynewt/kostos/releases/tag/v3.7.0) | Receipt scanning as an optional download. The payer is found from the card's last digits, which the group shares under Settings → Cards. A new expense with the same amount and date as another gets a note. The server sends cross-origin isolation headers. |
| 3.7.100 (2026-12-26) | [Kostos 3.7.0](https://github.com/shynewt/kostos/releases/tag/v3.7.0) | None, only published from this repo |

Versions keep the major and minor number of the Kostos release they're based on, with a patch number from 100 up.

For features, screenshots and how the encryption and sync work, see the [original README](https://github.com/shynewt/kostos/blob/v3.7.0/README.md).

## Credits and license

Kostos is created by [shynewt](https://github.com/shynewt) and its contributors. Please don't report problems with this fork to them, unless they also happen in the original app.

Scanning uses [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) and its models (Apache-2.0), [OpenCV.js](https://github.com/TechStark/opencv-js) (Apache-2.0) and [ONNX Runtime](https://github.com/microsoft/onnxruntime) (MIT).

Like the original, this fork is licensed under AGPL-3.0-only, see [LICENSE](LICENSE). This repository holds its complete source code.
