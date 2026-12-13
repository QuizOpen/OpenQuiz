#!/usr/bin/env bash
# Lädt die Quellen für unclear_build.py in festem Stand, damit die Nummern in data/unclear-decisions.txt passen.
# Aufruf: fetch_unclear.sh <leerer Ordner>
set -euo pipefail
out=${1:?Zielordner fehlt}
mkdir -p "$out"/{wwmclone,wwmtv,zepcon,quizzie,obmann}

get() { # <repo> <commit> <pfad im repo> <zieldatei>
  curl -sSfL -o "$4" "https://raw.githubusercontent.com/$1/$2/$3"
}

get sp4c38/WerWirdMillionaer 8e091f339b5e4794425886d25a7f3ddfe01df3be Questions/questions.json "$out/wwmclone/questions.json"
get GerritKainz/wer_wird_millionaer 720bec55147d396ddef2a5f0de101d0284a83662 fragen_antworten2.json "$out/wwmtv/questions.json"
get Zepcon/quiz 094e86584d39d1802c324d3e90c444e95ee20d32 csv/Fragen.csv "$out/zepcon/fragen.csv"

# Dateinamen mit Emoji, darum prozentkodiert
quizzie=b2d8e4a4153e297d603297bebcbfe56e11fce43c
while read -r name file; do
  get bym0/quizzie "$quizzie" "public/questions/$file" "$out/quizzie/$name.json"
done <<'LIST'
physik %E2%9A%9B%EF%B8%8Fphysik-1.json
deutschland %F0%9F%87%A9%F0%9F%87%AAdeutsches-Allgemeinwissen-1.json
geographie %F0%9F%8C%8Egeographie-1.json
astronomie %F0%9F%8C%91astronomie-1.json
kunst %F0%9F%8E%A8kunst-1.json
film %F0%9F%8E%ACfilm-fernsehen-1.json
gaming %F0%9F%8E%AEgaming-1.json
musik %F0%9F%8E%B5musik-1.json
geschichte %F0%9F%8F%9B%EF%B8%8Fgeschichte-1.json
informatik %F0%9F%92%BBinformatik-1.json
literatur %F0%9F%93%9Aliteratur-1.json
allgemein %F0%9F%A5%BCallgemeinwissen-1.json
chemie %F0%9F%A7%AAchemie-1.json
biologie %F0%9F%A7%ACbiologie-1.json
LIST

obmann=57bf53346e89caaabb6a1017382a084495f975ff
for f in 20261006000100_startpaket_fragen 20261006000200_fragen_paket2 20261006000300_fragen_paket3 \
  20261006194703_fragen_paket4 20261006195723_fragen_paket4b 20261007170744_fragen_durchsicht \
  20261007170745_fragen_paket5; do
  get ThomasAchatz/obmanns-kinder "$obmann" "supabase/migrations/$f.sql" "$out/obmann/$f.sql"
done
echo "Quellen in $out"
