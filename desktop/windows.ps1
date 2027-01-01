# Toutes les 2 s : poignées des fenêtres de jeux et de launchers (mêmes règles que le lanceur).
$seen = @{}
$launch = '^(steam|steamwebhelper|LeagueClient|LeagueClientUx.*|RiotClient.*|EpicGamesLauncher|upc|UbisoftConnect|EADesktop|Battle\.net|GalaxyClient)$'
while ($true) {
  $games = @(); $launchers = @()
  foreach ($p in Get-Process | Where-Object { $_.MainWindowHandle -ne 0 }) {
    $h = [string][int64]$p.MainWindowHandle; $n = $p.ProcessName
    if ($n -match $launch) { $launchers += $h; continue }
    if ($n -match 'crash|helper|webview|anticheat|redist|setup|updater|unins|^explorer$|^wallpaper') { continue }
    if (-not $seen.ContainsKey($p.Id)) {
      $path = ""; try { $path = [string]$p.Path } catch {}
      $parent = ""; try { $pp = (Get-CimInstance Win32_Process -Filter "ProcessId=$($p.Id)").ParentProcessId; $parent = (Get-Process -Id $pp -ErrorAction Stop).ProcessName } catch {}
      $seen[$p.Id] = ($path -match '\\(steamapps\\common|Riot Games|Epic Games|Ubisoft Game Launcher\\games|GOG Galaxy\\Games|GOG Games|EA Games|Origin Games|XboxGames)\\') -or
        ($n -match '^(VALORANT-Win64-Shipping|League of Legends)$') -or ($parent -match '^(steam|EpicGamesLauncher|Battle\.net|upc|EADesktop|GalaxyClient|RiotClientServices)$')
    }
    if ($seen[$p.Id]) { $games += $h }
  }
  [Console]::Out.WriteLine((ConvertTo-Json -Compress @{ games = @($games); launchers = @($launchers) }))
  Start-Sleep -Seconds 2
}
