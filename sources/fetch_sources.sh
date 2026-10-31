#!/usr/bin/env bash
# Re-download the source texts. All are public domain / CC-BY (see README.md).
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
curl -sfL -o "$tmp/ru.zip" https://ebible.org/Scriptures/russyn_vpl.zip
curl -sfL -o "$tmp/en.zip" https://ebible.org/Scriptures/eng-kjv_vpl.zip
unzip -p "$tmp/ru.zip" russyn_vpl.txt > russyn_vpl.txt
unzip -p "$tmp/en.zip" eng-kjv_vpl.txt > eng-kjv_vpl.txt
base=https://raw.githubusercontent.com/Copenhagen-Alliance/versification-specification/HEAD/versification-mappings/standard-mappings
curl -sfL -o vrs_rsc.json "$base/rsc.json"
curl -sfL -o vrs_eng.json "$base/eng.json"
curl -sfL -o "$tmp/xref.zip" https://a.openbible.info/data/cross-references.zip
unzip -p "$tmp/xref.zip" cross_references.txt > openbible_cross_references.txt
rm -rf "$tmp"
shasum -a 256 *.txt *.json
