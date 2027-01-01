# Third-party notices

## Offline presentation rendering

The desktop application distributes the unmodified WebAssembly build in
[@matbee/libreoffice-converter 2.7.2](https://github.com/matbeedotcom/libreoffice-document-converter/tree/b72a3d584bc28c5111afafcf25def7a24fb5fcb0)
under the [Mozilla Public License 2.0](https://www.mozilla.org/MPL/2.0/).
The linked source repository contains the build scripts for that release.
See also the [LibreOffice sources](https://www.libreoffice.org/download/source-code/)
and [LibreOffice third-party licensing information](https://www.libreoffice.org/licenses/).
These components retain their respective licenses.

The slide worker uses [@hyzyla/pdfium 3.0.1](https://github.com/hyzyla/pdfium)
and [pngjs 7.0.0](https://github.com/pngjs/pngjs), both under the MIT license.
Their licenses ship alongside each module in `app.asar.unpacked/node_modules`.
The PDFium engine and its dependencies are covered by the additional licenses
in `@hyzyla/pdfium/THIRD_PARTY_NOTICES.md`.

## Projector fonts

The desktop and output windows bundle the variable fonts Archivo, Bitter,
League Spartan, Lexend, Nunito and Roboto Condensed from
[Fontsource](https://fontsource.org/). Each font's copyright notice and
SIL Open Font License 1.1 are included in `public/fonts/*-LICENSE.txt`
and shipped in the app's `fonts` directory. The desktop window also bundles
Inter from Fontsource for its small labels, under the same licence.

## Interface font

The interface is set in Helvetica. On a Mac the app uses the computer's own
Helvetica Neue; elsewhere it bundles **TeX Gyre Heros** (regular and bold,
`src/ui/fonts/texgyreheros-*.otf`), the GUST e-foundry's free Helvetica, under
the GUST Font License. The licence and the font's manifest are in
`public/fonts/TEX-GYRE-HEROS-LICENSE.txt`.

## Solar icon artwork

Earlier UI versions used the Bold (filled) style of **Solar**, created by
**480 Design**, through `@solar-icons/react`. The dependency and these notices
are retained; current shared UI controls use original Trilorah Cutout artwork.

- Original artwork: https://www.figma.com/community/file/1166831539721848736
- React package: https://github.com/saoudi-h/solar-icons
- Artwork license: [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/)

Solar artwork used in those versions was resized and colored to match controls,
without changing its path geometry.

## @solar-icons/react code

MIT License

Copyright (c) 2024 Hakim Saoudi

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

The Software may include icons that are licensed under the Creative Commons
Attribution 4.0 International License (CC BY 4.0). Commercial use is allowed,
but attribution is required for the use of these icons. See LICENSE-THIRD-PARTY
for more details.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

## Bible translations in bible.db

Public-domain and downloaded licensed translations retain their own rights. Where each came from,
when it was fetched and a SHA-256 of its rows are recorded in
`electron/data/bible-sources.json` (WEB, BSB, ASV, NKJV, NLT) and
`electron/data/kjv-source.json` (KJV).

- **Berean Standard Bible (BSB)** — dedicated to the public domain on
  30 April 2023; "all uses are freely permitted" (https://berean.bible/terms.htm).
  The Holy Bible, Berean Standard Bible, BSB is produced in cooperation with
  Bible Hub, Discovery Bible, OpenBible.com, and the Berean Bible Translation
  Committee. This text of God's Word has been dedicated to the public domain.
- **American Standard Version (1901)** — public domain
  (https://ebible.org/Scriptures/details.php?id=eng-asv).
- **World English Bible** — public domain (https://worldenglish.bible/).
- **King James Version (1769)** — public domain outside the United Kingdom.

Fetched through bible.helloao.org (eBible's own API) by
`scripts/build-bible-db.mjs`. NKJV and NLT have the separate notices below;
NIV, ESV, NASB and AMP are not downloaded into the bundled database by this builder.

## Downloaded NKJV and NLT

The Bible builder downloads NKJV as a pinned, checksum-verified JSON file from
[thiagobodruk/bible](https://github.com/thiagobodruk/bible/tree/98a52a5439c1cfe566676e8508795834424a5f3a).
It downloads NLT (1996) from SABDA's passage API,
the upstream used by [biblika/biblika-api](https://github.com/biblika/biblika-api/blob/main/api/passage.go).
The old Biblika Heroku endpoint returned 404 when checked on 25 October 2026.
Trilorah's adapter calls the upstream directly and does not run or bundle the Go server.
All 66 books and 1,189 chapters must validate before the builder installs a
translation into `bible.db`. The desktop reads that file locally; it no longer
uses `userData/bibles/biblika-cache.db`. Downloaded translations do not expire.

- NKJV: New King James Version, copyright © 1982 Thomas Nelson.
- NLT: New Living Translation, copyright © 1996 Tyndale Charitable Trust.
  SABDA [identifies its NLT module as the 1996 edition](https://labs.sabda.org/Alkitab).

All rights reserved by the respective translation owners. Biblika's MIT code
license does not license the Bible text. Provider availability does not establish
redistribution rights; publisher/provider terms for a public release remain an
owner review item. The app retains translation initials and copyright attribution.

## Licensed translations through YouVersion

NIV and other Bibles the build's app key is licensed for are read
from the YouVersion Platform API (https://developers.youversion.com), free for
non-commercial apps under the YouVersion Platform Terms of Use. Their text is
never bundled: a chapter is fetched when it is first needed and kept on the
church's computer (`userData/bibles/online-cache.db`) for at most 30 days and
120 chapters per version, and is deleted at once if the key is refused or a
version is no longer licensed. Each version's own copyright line, as YouVersion
supplies it, is shown under its text in the scripture library, and its initials
follow every quotation on the projector. Code: `electron/data/bibleOnline/`.
NKJV/NLT are excluded from the YouVersion catalogue so they do not switch
editions or share cached text with YouVersion.

## @lucasmarkes/hairline

Interactive illustration components in the design gallery. Our bespoke empty-state
illustrations share the library’s theme tokens; their geometry remains original.

MIT License

Copyright (c) 2026 Lucas Marques

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## NDI®

Sender mode and network sound use the NDI® SDK runtime library, shipped inside
the app with the `grandi` package (`libndi.dylib` on macOS,
`Processing.NDI.Lib.x64.dll` on Windows).

NDI® is a registered trademark of Vizrt NDI AB. Copyright (C) 2023-2026 Vizrt
NDI AB. All rights reserved. The NDI SDK licence is at
http://ndi.link/ndisdk_license, and more about NDI at https://ndi.video. The
NDI library's own third-party notices ship beside it as `libndi_licenses.txt`.

## grandi

Node.js bindings for NDI, used to send and receive sound.

- Source: https://github.com/tux-tn/grandi
- License: Apache License 2.0

Copyright (c) 2026 Grandi contributors. Portions Copyright (c) 2018 Streampunk
Media Ltd.

## Offline speech

- [Moonshine Voice](https://github.com/moonshine-ai/moonshine) 0.1.6 and its English streaming models use the [MIT license](https://github.com/moonshine-ai/moonshine/blob/main/docs/license.md). Copyright (c) 2025 Moonshine AI. The upstream license ships with the native libraries under `moonshine-runtime`.
- The offline verse number recognizer uses the [Vosk API](https://github.com/alphacep/vosk-api) from the [0.3.44 distributions](https://pypi.org/project/vosk/0.3.44/#files) and the [vosk-model-small-en-us-0.15 English model](https://alphacephei.com/vosk/models). Both use the Apache License 2.0. See `dist/licenses/Apache-2.0.txt`. The model credits Alpha Cephei Inc, copyright 2020, in `moonshine-runtime/vosk-model-small-en-us-0.15/README`.
- The Windows Vosk distribution includes [MinGW-w64 winpthreads](https://github.com/mingw-w64/mingw-w64/blob/master/mingw-w64-libraries/winpthreads/COPYING) and the GCC support libraries libgcc and libstdc++ under [GPLv3](https://github.com/gcc-mirror/gcc/blob/master/COPYING3) with the [GCC Runtime Library Exception](https://github.com/gcc-mirror/gcc/blob/master/COPYING.RUNTIME).
- [Koffi](https://koffi.dev/) uses the MIT license. See `dist/licenses/Koffi.txt`.
- [ONNX Runtime](https://github.com/microsoft/onnxruntime) uses the MIT license. See `dist/licenses/ONNX-Runtime.txt`.
- [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) uses the Apache License 2.0. See `dist/licenses/Apache-2.0.txt`.
- The optional [Nemotron 3.5 streaming ASR weights](https://huggingface.co/nvidia/nemotron-3.5-asr-streaming-0.6b) are from NVIDIA under OpenMDW 1.1. Trilorah downloads the [560 ms INT8 conversion](https://huggingface.co/csukuangfj2/sherpa-onnx-nemotron-3.5-asr-streaming-0.6b-560ms-int8-2026-06-11) for sherpa-onnx.
- The optional [Whisper weights](https://github.com/openai/whisper) and [whisper.cpp](https://github.com/ggml-org/whisper.cpp) use the MIT license. Downloads come from the [whisper.cpp model repository](https://huggingface.co/ggerganov/whisper.cpp).

## Scripture layout

@chenglou/pretext 1.0.0

```
MIT License

Copyright (c) 2026 Pretext contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

------------------------------------------------------------------------------

Notices of the sources that parts of this package follow or are generated
from.

Chromium: the Han kerning character types and tests, the line break pair table
and the script classes.

Copyright 2015 The Chromium Authors
Copyright 2016 The Chromium Authors
Copyright 2023 The Chromium Authors

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

   * Redistributions of source code must retain the above copyright
notice, this list of conditions and the following disclaimer.
   * Redistributions in binary form must reproduce the above
copyright notice, this list of conditions and the following disclaimer
in the documentation and/or other materials provided with the
distribution.
   * Neither the name of Google LLC nor the names of its
contributors may be used to endorse or promote products derived from
this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

Chromium and WebKit files whose headers carry the license below: two character
ranges of Han kerning and the list of cursive scripts (Chromium), the language
and script lists of the generic font families (WebKit).

Copyright (C) 2014 Google Inc. All rights reserved.
Copyright (c) 2012 Google Inc. All rights reserved.
Copyright (C) 2013 BlackBerry Limited. All rights reserved.
Copyright (C) 2011 Google Inc. All rights reserved.
Copyright (C) 2021 Apple Inc. All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

    * Redistributions of source code must retain the above copyright
notice, this list of conditions and the following disclaimer.
    * Redistributions in binary form must reproduce the above
copyright notice, this list of conditions and the following disclaimer
in the documentation and/or other materials provided with the
distribution.
    * Neither the name of Google Inc. nor the names of its
contributors may be used to endorse or promote products derived from
this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

WebKit: the line break pair table and the scan for break opportunities between
inline text items.

Copyright (C) 2005-2024 Apple Inc. All rights reserved.
Copyright (C) 2011-2024 Google Inc. All rights reserved.
Copyright (C) 2021-2023 Apple Inc. All rights reserved.
Copyright (C) 2018-2026 Apple Inc. All rights reserved.
Copyright (C) 2018-2023 Apple Inc. All rights reserved.
Copyright (C) 2018-2024 Apple Inc. All rights reserved.
Copyright (C) 2014 Google Inc. All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions
are met:
1. Redistributions of source code must retain the above copyright
   notice, this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright
   notice, this list of conditions and the following disclaimer in the
   documentation and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY APPLE INC. AND ITS CONTRIBUTORS ``AS IS''
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO,
THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR
PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL APPLE INC. OR ITS CONTRIBUTORS
BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN
CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF
THE POSSIBILITY OF SUCH DAMAGE.

ICU, in Chromium's and Apple's copies: the rule-based break iterator, the line
and grapheme break rules and the script and bracket properties.

© 2016 and later: Unicode, Inc. and others.
License & terms of use: http://www.unicode.org/copyright.html
Copyright (C) 1999-2016 International Business Machines Corporation
and others. All rights reserved.
Copyright (C) 2016 and later: Unicode, Inc. and others.
Copyright (C) 1999-2016, International Business Machines
Corporation and others.  All Rights Reserved.
Copyright (C) 1999-2014 International Business Machines
Corporation and others.  All Rights Reserved.
Copyright (C) 2005-2016, International Business Machines
Corporation and others.  All Rights Reserved.

ICU4X: the line break iterator, the line break data and the East Asian width
data.

Copyright © 2020-2024 Unicode, Inc.
Portions of ICU4X may have been adapted from ICU4C and/or ICU4J.
ICU 1.8.1 to ICU 57.1 © 1995-2016 International Business Machines Corporation and others.

From ICU's LICENSE file: the Unicode License V3, which ICU4X's LICENSE file
also gives, under its own copyright line above; then the ICU License.

UNICODE LICENSE V3

COPYRIGHT AND PERMISSION NOTICE

Copyright © 2016-2025 Unicode, Inc.

NOTICE TO USER: Carefully read the following legal agreement. BY
DOWNLOADING, INSTALLING, COPYING OR OTHERWISE USING DATA FILES, AND/OR
SOFTWARE, YOU UNEQUIVOCALLY ACCEPT, AND AGREE TO BE BOUND BY, ALL OF THE
TERMS AND CONDITIONS OF THIS AGREEMENT. IF YOU DO NOT AGREE, DO NOT
DOWNLOAD, INSTALL, COPY, DISTRIBUTE OR USE THE DATA FILES OR SOFTWARE.

Permission is hereby granted, free of charge, to any person obtaining a
copy of data files and any associated documentation (the "Data Files") or
software and any associated documentation (the "Software") to deal in the
Data Files or Software without restriction, including without limitation
the rights to use, copy, modify, merge, publish, distribute, and/or sell
copies of the Data Files or Software, and to permit persons to whom the
Data Files or Software are furnished to do so, provided that either (a)
this copyright and permission notice appear with all copies of the Data
Files or Software, or (b) this copyright and permission notice appear in
associated Documentation.

THE DATA FILES AND SOFTWARE ARE PROVIDED "AS IS", WITHOUT WARRANTY OF ANY
KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT OF
THIRD PARTY RIGHTS.

IN NO EVENT SHALL THE COPYRIGHT HOLDER OR HOLDERS INCLUDED IN THIS NOTICE
BE LIABLE FOR ANY CLAIM, OR ANY SPECIAL INDIRECT OR CONSEQUENTIAL DAMAGES,
OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS,
WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION,
ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THE DATA
FILES OR SOFTWARE.

Except as contained in this notice, the name of a copyright holder shall
not be used in advertising or otherwise to promote the sale, use or other
dealings in these Data Files or Software without prior written
authorization of the copyright holder.

SPDX-License-Identifier: Unicode-3.0

ICU License - ICU 1.8.1 to ICU 57.1

COPYRIGHT AND PERMISSION NOTICE

Copyright (c) 1995-2016 International Business Machines Corporation and others
All rights reserved.

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, and/or sell copies of the Software, and to permit persons
to whom the Software is furnished to do so, provided that the above
copyright notice(s) and this permission notice appear in all copies of
the Software and that both the above copyright notice(s) and this
permission notice appear in supporting documentation.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF THIRD PARTY RIGHTS. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR
HOLDERS INCLUDED IN THIS NOTICE BE LIABLE FOR ANY CLAIM, OR ANY
SPECIAL INDIRECT OR CONSEQUENTIAL DAMAGES, OR ANY DAMAGES WHATSOEVER
RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF
CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN
CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

Except as contained in this notice, the name of a copyright holder
shall not be used in advertising or otherwise to promote the sale, use
or other dealings in this Software without prior written authorization
of the copyright holder.

All trademarks and registered trademarks mentioned herein are the
property of their respective owners.
```
