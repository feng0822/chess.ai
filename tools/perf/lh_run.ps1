$w = $PSScriptRoot
node "$w\measure.cjs" *> "$w\measure1.txt"
$env:CHROME_PATH = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
$flags = '--headless=new'
npx --yes lighthouse 'https://cultural-sparrow-d5ey9ed15916270-1541635597.tcloudbaseapp.com/index.html' --only-categories=performance --output=json --output-path="$w\lh_tribe.json" --chrome-flags=$flags --quiet *> "$w\lh_tribe.log"
npx --yes lighthouse 'https://feng0822.github.io/chess.ai/' --only-categories=performance --output=json --output-path="$w\lh_chess.json" --chrome-flags=$flags --quiet *> "$w\lh_chess.log"
npx --yes lighthouse 'https://cultural-sparrow-d5ey9ed15916270-1541635597.tcloudbaseapp.com/chess-live.html' --only-categories=performance --output=json --output-path="$w\lh_mirror.json" --chrome-flags=$flags --quiet *> "$w\lh_mirror.log"
'DONE' | Out-File "$w\lh_done.txt" -Encoding utf8