#!/bin/bash
# Lädt alle Multiple-Choice-Fragen ausgewählter Kategorien aus Open Trivia DB
out=$1; mkdir -p "$out"
tok=$(curl -s 'https://opentdb.com/api_token.php?command=request' | python3 -c 'import sys,json;print(json.load(sys.stdin)["token"])')
for cat in 10 11 12 13 14 17 18 19 20 21 22 23 24 25 27 28 30; do
  i=0
  while :; do
    sleep 5.5
    r=$(curl -s "https://opentdb.com/api.php?amount=50&category=$cat&type=multiple&encode=url3986&token=$tok")
    code=$(echo "$r" | python3 -c 'import sys,json;print(json.load(sys.stdin)["response_code"])')
    if [ "$code" = "0" ]; then echo "$r" > "$out/c${cat}_$i.json"; i=$((i+1));
    elif [ "$code" = "5" ]; then sleep 6;  # rate limit
    else
      # amount zu groß: kleinere Restmenge holen
      for a in 25 10 5 1; do
        sleep 5.5
        r=$(curl -s "https://opentdb.com/api.php?amount=$a&category=$cat&type=multiple&encode=url3986&token=$tok")
        c2=$(echo "$r" | python3 -c 'import sys,json;print(json.load(sys.stdin)["response_code"])')
        while [ "$c2" = "0" ]; do echo "$r" > "$out/c${cat}_$i.json"; i=$((i+1)); sleep 5.5; r=$(curl -s "https://opentdb.com/api.php?amount=$a&category=$cat&type=multiple&encode=url3986&token=$tok"); c2=$(echo "$r" | python3 -c 'import sys,json;print(json.load(sys.stdin)["response_code"])'); done
      done
      echo "cat $cat: $i pages"; break
    fi
  done
done
echo DONE
