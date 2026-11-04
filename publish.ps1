<#
    שניר המקלט — publish to GitHub Pages.

    Run this once:   .\publish.ps1
    It is safe to re-run; every step detects work that is already done.

    The only interactive step is the GitHub sign-in, which opens your browser.
    Nothing is uploaded until you are signed in.
#>

[CmdletBinding()]
param(
    # Repository name. Also decides the URL:
    #   snir-hamiklat               -> https://<user>.github.io/snir-hamiklat/
    #   <yourusername>.github.io    -> https://<user>.github.io/
    [string]$RepoName = 'snir-hamiklat',

    # GitHub Pages on a free account requires a public repository.
    [ValidateSet('public', 'private')]
    [string]$Visibility = 'public'
)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

function Step($m) { Write-Host "`n==> $m" -ForegroundColor Cyan }
function Ok($m) { Write-Host "    $m" -ForegroundColor Green }
function Warn($m) { Write-Host "    $m" -ForegroundColor Yellow }

# ---------------------------------------------------------------- gh binary --
$gh = (Get-Command gh -ErrorAction SilentlyContinue).Source
if (-not $gh) {
    $fallback = Join-Path $env:ProgramFiles 'GitHub CLI\gh.exe'
    if (Test-Path $fallback) { $gh = $fallback }
}
if (-not $gh) {
    throw "GitHub CLI not found. Install it with:  winget install --id GitHub.cli"
}
Ok "GitHub CLI: $gh"

# ------------------------------------------------------------------- sign in --
Step 'Checking GitHub sign-in'
& $gh auth status 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) {
    Warn 'Not signed in. A browser window will open — approve the one-time code.'
    & $gh auth login --hostname github.com --git-protocol https --web --scopes 'repo,workflow'
    if ($LASTEXITCODE -ne 0) { throw 'GitHub sign-in did not complete.' }
}
& $gh auth setup-git 2>&1 | Out-Null
$user = (& $gh api user --jq .login).Trim()
if (-not $user) { throw 'Could not read your GitHub username.' }
Ok "Signed in as $user"

# ------------------------------------------------------------- local commit --
Step 'Checking the local repository'
if (-not (Test-Path '.git')) { git init -b main | Out-Null }
if ((git rev-parse --abbrev-ref HEAD) -ne 'main') { git branch -M main }
if (git status --porcelain) {
    git add -A
    git commit -m 'Snir HaMiklat: publish to GitHub Pages' -m 'Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>' | Out-Null
    Ok 'Committed pending changes.'
}
else { Ok 'Working tree already clean.' }

# ------------------------------------------------------------------- remote --
Step "Creating / locating the repository $user/$RepoName"
$exists = $false
& $gh repo view "$user/$RepoName" 2>&1 | Out-Null
if ($LASTEXITCODE -eq 0) { $exists = $true }

if (-not $exists) {
    & $gh repo create $RepoName "--$Visibility" --source . --remote origin --push `
        --description 'Snir HaMiklat - AMIRNET English exam prep (Hebrew PWA)'
    if ($LASTEXITCODE -ne 0) { throw 'Could not create the repository.' }
    Ok 'Repository created and pushed.'
}
else {
    Ok 'Repository already exists.'
    if (-not (git remote | Select-String -Quiet '^origin$')) {
        git remote add origin "https://github.com/$user/$RepoName.git"
    }
    git push -u origin main
    if ($LASTEXITCODE -ne 0) { throw 'Push failed.' }
    Ok 'Pushed latest commit.'
}

# -------------------------------------------------------------------- pages --
Step 'Enabling GitHub Pages (branch main, folder /)'
& $gh api -X POST "repos/$user/$RepoName/pages" `
    -f 'source[branch]=main' -f 'source[path]=/' 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) {
    # 409 = already enabled. Make sure the source still points at main:/
    & $gh api -X PUT "repos/$user/$RepoName/pages" `
        -f 'source[branch]=main' -f 'source[path]=/' 2>&1 | Out-Null
}
Ok 'Pages is configured.'

# ----------------------------------------------------------- wait for build --
Step 'Waiting for the first build (usually under two minutes)'
$url = $null
foreach ($i in 1..40) {
    Start-Sleep -Seconds 6
    $status = (& $gh api "repos/$user/$RepoName/pages" --jq '.status' 2>$null)
    $url = (& $gh api "repos/$user/$RepoName/pages" --jq '.html_url' 2>$null)
    Write-Host "    [$i/40] status=$status" -ForegroundColor DarkGray
    if ($status -eq 'built') { break }
}

Write-Host ''
if ($url) {
    Write-Host '  שניר המקלט is live:' -ForegroundColor Green
    Write-Host "  $url" -ForegroundColor White
    Write-Host ''
    Write-Host '  Open it on your phone and use "Add to Home Screen" to install it.' -ForegroundColor DarkGray
    Write-Host '  If you see an old version later, pull down to refresh.' -ForegroundColor DarkGray
}
else {
    Warn 'Pages has not reported a URL yet. Check:'
    Warn "  https://github.com/$user/$RepoName/settings/pages"
}
