#!/usr/bin/env bash
# OPS-043: aynı git ağacının (`git rev-parse HEAD^{tree}`) daha önce başarıyla doğrulandığının kanıtını arar.
#
# Kanıt, doğrulayan iş akışının en sonda yüklediği `<önek>-<ağaç>` adlı artifact'tir (ci.yml `proof-record`,
# e2e-real.yml son adım). Geçerli sayılması için:
#   - artifact'in süresi dolmamış,
#   - yükleyen koşu bu depodan (fork PR'ı değil: head_repository_id == repository_id),
#   - koşu verilen iş akışı dosyasından (`.github/workflows/<ad>.yml`), bitmiş ve sonucu `success`.
# Ağaç aynıysa iş akışı dosyaları dahil bütün içerik aynıdır: kanıtı üreten koşu bugünkü testlerin aynısını koşmuştur.
#
# Kullanım: tree-proof.sh <iş akışı yolu> <artifact adı>
# Çıktı: kanıt varsa koşu kimliği (stdout), çıkış 0; yoksa çıkış 1. GH_TOKEN (actions: read) ve GITHUB_REPOSITORY gerekir.
set -Eeuo pipefail

workflow="${1:?kullanım: tree-proof.sh <iş akışı yolu> <artifact adı>}"
name="${2:?kullanım: tree-proof.sh <iş akışı yolu> <artifact adı>}"
repo="${GITHUB_REPOSITORY:?}"

runs="$(gh api "repos/$repo/actions/artifacts?name=$name&per_page=100" --jq '
  .artifacts[]
  | select(.expired | not)
  | select(.workflow_run.head_repository_id == .workflow_run.repository_id)
  | .workflow_run.id' | sort -u)"

for id in $runs; do
  IFS=$'\t' read -r path state conclusion < <(
    gh api "repos/$repo/actions/runs/$id" --jq '[.path, .status, .conclusion // ""] | @tsv'
  )
  if [ "$path" = "$workflow" ] && [ "$state" = completed ] && [ "$conclusion" = success ]; then
    echo "$id"
    exit 0
  fi
done
exit 1
