<#
    שניר מלך המקלט — publish to GitHub Pages.

    Run this once:   .\publish.ps1
    It is safe to re-run; every step detects work that is already done.

    The only interactive step is the GitHub sign-in, which opens your browser.
#>

[CmdletBinding()]
param(
    # Repository name. Also decides the URL:
    #   snir-hamiklat             -> https://<user>.github.io/snir-hamiklat/
    #   <yourusername>.github.io  -> https://<user>.github.io/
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

<#
    Run a native command without letting PowerShell turn its stderr into a
    terminating error. git and gh both write ordinary progress and "not found"
    messages to stderr, and under $ErrorActionPreference = 'Stop' a redirected
    stderr line would otherwise abort the whole script. Returns the exit code
    and the combined output instead of throwing.
#>
function Native {
    param(
        [Parameter(Mandatory)][string]$Exe,
        [string[]]$Arguments = @()
    )
    # Resolve to the real executable. A bare name like "git" would otherwise
    # resolve to the Git helper function below and recurse forever.
    if (-not (Test-Path -LiteralPath $Exe)) {
        $Exe = (Get-Command $Exe -CommandType Application -ErrorAction Stop |
                Select-Object -First 1).Source
    }
    $previous = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $text = (& $Exe @Arguments 2>&1 | Out-String)
        return [pscustomobject]@{
            Code   = $LASTEXITCODE
            Output = $text.Trim()
            Ok     = ($LASTEXITCODE -eq 0)
        }
    }
    finally { $ErrorActionPreference = $previous }
}

$gitExe = (Get-Command git -CommandType Application -ErrorAction SilentlyContinue |
           Select-Object -First 1).Source
if (-not $gitExe) { throw 'git was not found on PATH.' }

function Git { Native -Exe $gitExe -Arguments $args }

# ---------------------------------------------------------------- gh binary --
$gh = (Get-Command gh -ErrorAction SilentlyContinue).Source
if (-not $gh) {
    $fallback = Join-Path $env:ProgramFiles 'GitHub CLI\gh.exe'
    if (Test-Path $fallback) { $gh = $fallback }
}
if (-not $gh) {
    throw 'GitHub CLI not found. Install it with:  winget install --id GitHub.cli'
}
function Gh { Native -Exe $gh -Arguments $args }

Ok "GitHub CLI: $gh"

# ------------------------------------------------------------------ sign in --
Step 'Checking GitHub sign-in'
if (-not (Gh auth status).Ok) {
    Warn 'Not signed in. A browser window will open - approve the one-time code.'
    # Interactive: must inherit the console, so this one is not wrapped.
    & $gh auth login --hostname github.com --git-protocol https --web --scopes 'repo,workflow'
    if (-not (Gh auth status).Ok) { throw 'GitHub sign-in did not complete.' }
}
Gh auth setup-git | Out-Null

$who = Gh api user --jq .login
if (-not $who.Ok -or -not $who.Output) { throw "Could not read your GitHub username. $($who.Output)" }
$user = $who.Output
Ok "Signed in as $user"

# ------------------------------------------------------------- local commit --
Step 'Checking the local repository'
if (-not (Test-Path '.git')) { Git init -b main | Out-Null }
if ((Git rev-parse --abbrev-ref HEAD).Output -ne 'main') { Git branch -M main | Out-Null }

if ((Git status --porcelain).Output) {
    $pending = (Git status --porcelain).Output -split "`n" | Where-Object { $_ }
    Warn "Committing $($pending.Count) changed file(s):"
    $pending | ForEach-Object { Write-Host "      $($_.Trim())" -ForegroundColor DarkGray }
    Git add -A | Out-Null
    $commit = Git commit -m 'Snir HaMiklat: publish to GitHub Pages' -m 'Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>'
    if (-not $commit.Ok) { throw "Commit failed:`n$($commit.Output)" }
    Ok 'Committed pending changes.'
}
else { Ok 'Working tree already clean.' }

# -------------------------------------------------------------------- repo --
Step "Creating / locating $user/$RepoName"
$exists = (Gh repo view "$user/$RepoName" --json name).Ok

if (-not $exists) {
    $created = Gh repo create $RepoName "--$Visibility" --source . --remote origin --push `
        --description 'Snir HaMiklat - AMIRNET English exam prep (Hebrew PWA)'
    if (-not $created.Ok) { throw "Could not create the repository:`n$($created.Output)" }
    Ok 'Repository created and pushed.'
}
else {
    Ok 'Repository already exists.'
    if ((Git remote).Output -notmatch '(?m)^origin$') {
        Git remote add origin "https://github.com/$user/$RepoName.git" | Out-Null
    }
    else {
        Git remote set-url origin "https://github.com/$user/$RepoName.git" | Out-Null
    }
    $push = Git push -u origin main
    if (-not $push.Ok) { throw "Push failed:`n$($push.Output)" }
    Ok 'Pushed latest commit.'
}

# -------------------------------------------------------------------- pages --
Step 'Enabling GitHub Pages (branch main, folder /)'
$pages = Gh api -X POST "repos/$user/$RepoName/pages" -f 'source[branch]=main' -f 'source[path]=/'
if (-not $pages.Ok) {
    # Already enabled (409), or the source needs correcting.
    $update = Gh api -X PUT "repos/$user/$RepoName/pages" -f 'source[branch]=main' -f 'source[path]=/'
    if (-not $update.Ok -and $pages.Output -notmatch '409|already') {
        Warn 'Could not configure Pages automatically. Enable it manually at:'
        Warn "  https://github.com/$user/$RepoName/settings/pages"
    }
}
Ok 'Pages is configured.'

# ----------------------------------------------------------- wait for build --
Step 'Waiting for the first build (usually under two minutes)'
$url = $null
foreach ($i in 1..40) {
    Start-Sleep -Seconds 6
    $status = (Gh api "repos/$user/$RepoName/pages" --jq .status).Output
    $url = (Gh api "repos/$user/$RepoName/pages" --jq .html_url).Output
    Write-Host "    [$i/40] status=$status" -ForegroundColor DarkGray
    if ($status -eq 'built') { break }
}

# --------------------------------------------------------------- verify URL --
if ($url) {
    Step 'Checking the live site'
    $live = $false
    foreach ($i in 1..10) {
        try {
            if ((Invoke-WebRequest $url -UseBasicParsing -TimeoutSec 10).StatusCode -eq 200) {
                $live = $true; break
            }
        }
        catch { Start-Sleep -Seconds 6 }
    }

    Write-Host ''
    if ($live) { Write-Host '  שניר מלך המקלט is LIVE:' -ForegroundColor Green }
    else { Warn 'Pages is configured but not serving yet - give it a minute, then open:' }
    Write-Host "  $url" -ForegroundColor White
    Write-Host ''
    Write-Host '  On your phone: open the link, then "Add to Home Screen".' -ForegroundColor DarkGray
    Write-Host '  It works offline once loaded. Refresh once after any update.' -ForegroundColor DarkGray
}
else {
    Warn 'Pages has not reported a URL yet. Check:'
    Warn "  https://github.com/$user/$RepoName/settings/pages"
}
