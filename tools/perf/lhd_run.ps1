$w = $PSScriptRoot
$env:CHROME_PATH = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
$flags = '--headless=new'
npx --yes lighthouse 'https://cultural-sparrow-d5ey9ed15916270-1541635597.tcloudbaseapp.com/index.html' --preset=desktop --only-categories=performance --output=json --output-path="$w\lhd_tribe.json" --chrome-flags=$flags --quiet *> "$w\lhd_tribe.log"
npx --yes lighthouse 'https://feng0822.github.io/chess.ai/' --preset=desktop --only-categories=performance --output=json --output-path="$w\lhd_chess.json" --chrome-flags=$flags --quiet *> "$w\lhd_chess.log"
npx --yes lighthouse 'https://cultural-sparrow-d5ey9ed15916270-1541635597.tcloudbaseapp.com/chess-live.html' --preset=desktop --only-categories=performance --output=json --output-path="$w\lhd_mirror.json" --chrome-flags=$flags --quiet *> "$w\lhd_mirror.log"
'DONE' | Out-File "$w\lhd_done.txt" -Encoding utf8