# Lanceur UNIQUE WebRTC Call (PowerShell + fenêtre). Remplace tous les anciens lanceurs.
# Une fenêtre : 1) choix (TURN, arrière-plan, accès, navigateur) + options avancées (clés, ports...)  2) progression  3) surveillance du lien public.
# Options en ligne de commande (facultatives) : -Auto (lance sans afficher le choix) -Turn -Background -NoTunnel -Temporary -NoBrowser
param([switch]$NoTunnel, [switch]$NoBrowser, [switch]$Temporary, [switch]$Auto, [switch]$Turn, [switch]$Background, [switch]$Updated)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
# V35.0 : raccourcis globaux Windows (RegisterHotKey). La page publie ses combinaisons au serveur ; le lanceur les
# enregistre auprès de Windows et prévient la page quand l'une est pressée, même si OBS a le premier plan.
if (-not ("WrtcHotkeyWindow" -as [type])) {
  Add-Type -ReferencedAssemblies "System.Windows.Forms.dll" -TypeDefinition @'
using System;
using System.Collections.Concurrent;
using System.Runtime.InteropServices;
using System.Windows.Forms;

public class WrtcHotkeyWindow : NativeWindow {
  public const int WM_HOTKEY = 0x0312;
  private static readonly ConcurrentQueue<int> pressed = new ConcurrentQueue<int>();
  public WrtcHotkeyWindow() { CreateHandle(new CreateParams()); }
  protected override void WndProc(ref Message m) {
    if (m.Msg == WM_HOTKEY) pressed.Enqueue(m.WParam.ToInt32());
    base.WndProc(ref m);
  }
  public static int Take() { int id; return pressed.TryDequeue(out id) ? id : -1; }
  [DllImport("user32.dll", SetLastError = true)] public static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);
  [DllImport("user32.dll", SetLastError = true)] public static extern bool UnregisterHotKey(IntPtr hWnd, int id);
}
'@
}
$script:hotkeyWindow = $null
$script:hotkeyLocal = ""
$script:hotkeyPoll = Get-Date
$script:hotkeyMap = @{}
$script:hotkeySignature = ""
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }
$root = Split-Path -Parent $PSScriptRoot
$logFile = Join-Path $root "launcher.log"
$prefsFile = Join-Path $root "launcher-prefs.json"
$port = 3000
$local = "http://localhost:$port"
$script:closing = $false
$script:go = $false
$script:serverProc = $null
$script:tunnelProc = $null
$script:startedServer = $false
$script:failed = $false
$script:turnRest = @()

function Log($m) { try { Add-Content -Path $logFile -Value ("{0:HH:mm:ss} {1}" -f (Get-Date), $m) -Encoding UTF8 } catch { } }

# ---- Lecture / écriture des fichiers de réglages (JSON sans BOM : Node refuse le BOM) ----
function Read-Json([string]$name) {
  $p = Join-Path $root $name
  if (-not (Test-Path $p)) { return $null }
  try { return (Get-Content $p -Raw -Encoding UTF8 | ConvertFrom-Json) } catch { Log "$name illisible : $_"; return $null }
}
function Write-Json([string]$name, $obj) {
  $p = Join-Path $root $name
  $text = ConvertTo-Json -InputObject $obj -Depth 6
  [IO.File]::WriteAllText($p, $text, (New-Object Text.UTF8Encoding($false)))
}
function Remove-Setting([string]$name) { try { Remove-Item (Join-Path $root $name) -ErrorAction SilentlyContinue } catch { } }
function Prop($o, [string]$n) { if ($null -ne $o -and $null -ne $o.PSObject.Properties[$n]) { return [string]$o.$n }; return "" }

function Load-Prefs {
  $p = @{ tunnel = ""; turn = $false; background = $false; browser = $true; port = 3000; scene = $false }
  try {
    if (Test-Path $prefsFile) {
      $o = Get-Content $prefsFile -Raw -Encoding UTF8 | ConvertFrom-Json
      if ($o.tunnel) { $p.tunnel = [string]$o.tunnel }
      if ($null -ne $o.turn) { $p.turn = [bool]$o.turn }
      if ($null -ne $o.background) { $p.background = [bool]$o.background }
      if ($null -ne $o.browser) { $p.browser = [bool]$o.browser }
      if ($null -ne $o.scene) { $p.scene = [bool]$o.scene }
      if ($o.port -as [int]) { $p.port = [int]$o.port }
    }
  } catch { Log "launcher-prefs.json ignoré : $_" }
  return $p
}

# ---- Fenêtre ----
$colHeader = [Drawing.Color]::FromArgb(24, 38, 66)
$colAccent = [Drawing.Color]::FromArgb(37, 99, 235)
$colBack = [Drawing.Color]::FromArgb(246, 247, 250)
$grey = [Drawing.Color]::FromArgb(100, 106, 118)
$bold = New-Object Drawing.Font("Segoe UI", 9.5, [Drawing.FontStyle]::Bold)
$small = New-Object Drawing.Font("Segoe UI", 8.5)
function Style-Button($b, [bool]$primary) {
  $b.FlatStyle = "Flat"; $b.Cursor = [Windows.Forms.Cursors]::Hand; $b.UseVisualStyleBackColor = $false
  if ($primary) { $b.BackColor = $colAccent; $b.ForeColor = [Drawing.Color]::White; $b.FlatAppearance.BorderSize = 0; $b.Font = $bold }
  else { $b.BackColor = [Drawing.Color]::White; $b.ForeColor = [Drawing.Color]::FromArgb(40, 44, 52); $b.FlatAppearance.BorderColor = [Drawing.Color]::FromArgb(200, 204, 212) }
}
function New-Header([string]$text, [string]$sub) {
  $p = New-Object Windows.Forms.Panel; $p.SetBounds(0, 0, 600, 62); $p.BackColor = $colHeader
  $l1 = New-Object Windows.Forms.Label; $l1.Text = $text; $l1.ForeColor = [Drawing.Color]::White; $l1.BackColor = $colHeader
  $l1.Font = New-Object Drawing.Font("Segoe UI Semibold", 15); $l1.SetBounds(18, 8, 560, 28)
  $l2 = New-Object Windows.Forms.Label; $l2.Text = $sub; $l2.ForeColor = [Drawing.Color]::FromArgb(180, 196, 226); $l2.BackColor = $colHeader
  $l2.SetBounds(20, 36, 560, 20)
  $p.Controls.AddRange(@($l1, $l2))
  return $p
}
$form = New-Object Windows.Forms.Form
$form.Text = "WebRTC Call"
$form.StartPosition = "CenterScreen"
$form.FormBorderStyle = "FixedSingle"
$form.MaximizeBox = $false
$form.Font = New-Object Drawing.Font("Segoe UI", 9)
$form.BackColor = $colBack
$form.ClientSize = New-Object Drawing.Size(600, 400)

# Panneau 1 : choix de lancement
$pnlSetup = New-Object Windows.Forms.Panel
$pnlSetup.SetBounds(0, 0, 600, 400); $pnlSetup.BackColor = $colBack
$hdrSetup = New-Header "WebRTC Call" "Choisis comment lancer le site, puis clique sur Lancer."
$loadInfo = New-Object Windows.Forms.Label
$loadInfo.SetBounds(18, 70, 564, 20); $loadInfo.Text = "Chargement des réglages en cours..."; $loadInfo.ForeColor = [Drawing.Color]::FromArgb(190, 110, 0)

$gbAccess = New-Object Windows.Forms.GroupBox
$gbAccess.Text = "Accès au site"; $gbAccess.SetBounds(16, 96, 568, 80); $gbAccess.Font = $bold
$rbTemp = New-Object Windows.Forms.RadioButton
$rbTemp.SetBounds(16, 24, 540, 22); $rbTemp.Text = "Lien public temporaire (Cloudflare gratuit, change à chaque lancement)"
$rbLocal = New-Object Windows.Forms.RadioButton
$rbLocal.SetBounds(16, 50, 540, 22); $rbLocal.Text = "Local seulement (http://localhost, aucun lien public)"
foreach ($r in @($rbTemp, $rbLocal)) { $r.Font = $form.Font; $r.Cursor = [Windows.Forms.Cursors]::Hand }
$gbAccess.Controls.AddRange(@($rbTemp, $rbLocal))

$gbOpt = New-Object Windows.Forms.GroupBox
$gbOpt.Text = "Options"; $gbOpt.SetBounds(16, 190, 568, 140); $gbOpt.Font = $bold
$chkTurn = New-Object Windows.Forms.CheckBox
$chkTurn.SetBounds(16, 22, 540, 22); $chkTurn.Text = "Avec TURN (relais forcé)"
$hintTurn = New-Object Windows.Forms.Label
$hintTurn.SetBounds(36, 43, 520, 16); $hintTurn.Text = "Pour les amis bloqués par leur réseau. Repli automatique en connexion directe si le TURN est injoignable."
$chkBg = New-Object Windows.Forms.CheckBox
$chkBg.SetBounds(16, 66, 540, 22); $chkBg.Text = "En arrière-plan"
$hintBg = New-Object Windows.Forms.Label
$hintBg.SetBounds(36, 87, 520, 16); $hintBg.Text = "La fenêtre se cache après le lancement. Le site reste actif (icône près de l'horloge)."
$chkBrowser = New-Object Windows.Forms.CheckBox
$chkBrowser.SetBounds(16, 110, 260, 22); $chkBrowser.Text = "Ouvrir le navigateur une fois prêt"
$chkScene = New-Object Windows.Forms.CheckBox
$chkScene.SetBounds(290, 110, 270, 22); $chkScene.Text = "Ouvrir en mode scène (OBS)"; $chkScene.Font = $form.Font
foreach ($c0 in @($chkTurn, $chkBg, $chkBrowser)) { $c0.Font = $form.Font; $c0.Cursor = [Windows.Forms.Cursors]::Hand }
foreach ($h0 in @($hintTurn, $hintBg)) { $h0.Font = $small; $h0.ForeColor = $grey }
$gbOpt.Controls.AddRange(@($chkTurn, $hintTurn, $chkBg, $hintBg, $chkBrowser))

$btnAdv = New-Object Windows.Forms.Button
$btnAdv.SetBounds(16, 358, 190, 34); $btnAdv.Text = "Options avancées  v"
$btnQuit = New-Object Windows.Forms.Button
$btnQuit.SetBounds(400, 358, 84, 34); $btnQuit.Text = "Quitter"
$btnGo = New-Object Windows.Forms.Button
$btnGo.SetBounds(492, 358, 92, 34); $btnGo.Text = "Lancer"
Style-Button $btnAdv $false; Style-Button $btnQuit $false; Style-Button $btnGo $true
$pnlSetup.Controls.AddRange(@($hdrSetup, $loadInfo, $gbAccess, $gbOpt, $btnAdv, $btnQuit, $btnGo))

# Panneau 1b : options avancées (sous les choix, défilant)
$pnlAdv = New-Object Windows.Forms.Panel
$pnlAdv.SetBounds(0, 400, 600, 300); $pnlAdv.AutoScroll = $true; $pnlAdv.Visible = $false; $pnlAdv.BackColor = $colBack
$advStatus = New-Object Windows.Forms.Label
$advStatus.SetBounds(18, 6, 560, 32); $advStatus.Text = "Chargement des réglages en cours..."
function New-Group([string]$text, [int]$y, [int]$h) {
  $g = New-Object Windows.Forms.GroupBox; $g.Text = $text; $g.Font = $bold; $g.SetBounds(16, $y, 552, $h)
  $pnlAdv.Controls.Add($g)
  return $g
}
function Add-Field($parent, [string]$label, [int]$x, [int]$y, [int]$w, [bool]$secret = $false, [int]$h = 23) {
  $l = New-Object Windows.Forms.Label; $l.Text = $label; $l.Font = $small; $l.ForeColor = $grey; $l.SetBounds($x, $y, $w, 16)
  $t = New-Object Windows.Forms.TextBox; $t.Font = $form.Font; $t.SetBounds($x, $y + 17, $w, $h)
  if ($secret) { $t.UseSystemPasswordChar = $true }
  $parent.Controls.Add($l); $parent.Controls.Add($t)
  return $t
}
$pnlAdv.Controls.Add($advStatus)
$gScene = New-Group "Mode scène" 44 48
$chkScene.SetBounds(14, 20, 520, 22)
$gScene.Controls.Add($chkScene)
$gSrv = New-Group "Serveur" 242 64
$tbPort = Add-Field $gSrv "Port (3000 par défaut)" 14 20 120
$gTurn = New-Group "TURN classique (turn.json)" 314 148
$tbTurnUrls = Add-Field $gTurn "Adresses, une par ligne (ex. turn:free.expressturn.com:3478?transport=udp)" 14 20 524 $false 52
$tbTurnUrls.Multiline = $true
$tbTurnUser = Add-Field $gTurn "Nom d'utilisateur" 14 96 255
$tbTurnPass = Add-Field $gTurn "Mot de passe (credential)" 283 96 255 $true
$gCf = New-Group "TURN Cloudflare (cloudflare-turn.json) - actif dès qu'il est rempli" 470 64
$tbCfKey = Add-Field $gCf "keyId" 14 20 255
$tbCfTok = Add-Field $gCf "apiToken" 283 20 255 $true
$gTun = New-Group "Lien public fixe (tunnel.json)" 98 138
$tbTunTok = Add-Field $gTun "Jeton du tunnel nommé (cloudflaredToken)" 14 20 524 $true
$tbTunUrl = Add-Field $gTun "Adresse publique (https://call.ton-domaine.fr)" 14 62 524
# V35.30 : le choix du lien fixe se fait ici, plus sur l'écran principal.
$rbFixed = New-Object Windows.Forms.CheckBox
$rbFixed.SetBounds(14, 108, 524, 22); $rbFixed.Font = $form.Font; $rbFixed.Cursor = [Windows.Forms.Cursors]::Hand
$rbFixed.Text = "Utiliser mon lien public fixe"
$rbFixed.Add_CheckedChanged({
  if ($rbFixed.Checked) { $rbTemp.Checked = $true; $rbTemp.Text = "Lien public fixe (ton domaine, réglé dans Options avancées)" }
  else { $rbTemp.Text = "Lien public temporaire (Cloudflare gratuit, change à chaque lancement)" }
})
$rbLocal.Add_CheckedChanged({ if ($rbLocal.Checked) { $rbFixed.Checked = $false } })
$gTun.Controls.Add($rbFixed)
$gGif = New-Group "GIF (giphy.json)" 542 64
$tbGiphy = Add-Field $gGif "Clé API Giphy" 14 20 524 $true
function Add-Link($group, $text, $url) {
  $link = New-Object Windows.Forms.LinkLabel
  $link.SetBounds(330, 0, 205, 16); $link.Text = $text; $link.Tag = $url
  $link.add_LinkClicked({ param($s, $e) Start-Process $s.Tag })
  $group.Controls.Add($link); $link.BringToFront()
}
Add-Link $gCf "Créer un compte / obtenir les clés" "https://dash.cloudflare.com/?to=/:account/calls"
Add-Link $gGif "Créer un compte / obtenir la clé" "https://developers.giphy.com/dashboard/"
Add-Link $gTun "Créer mon lien permanent" "https://one.dash.cloudflare.com/"
$gObs = New-Group "Overlay OBS - site de l'hôte (invités seulement)" 614 84
$tbBridge = Add-Field $gObs "Lien du site de l'hôte (https://...). Le lien OBS reste http://localhost:3000/overlay.html#follow=..." 14 20 524
$chkShow = New-Object Windows.Forms.CheckBox
$chkShow.SetBounds(18, 708, 400, 22); $chkShow.Text = "Afficher les mots de passe et clés"; $chkShow.Cursor = [Windows.Forms.Cursors]::Hand
$btnSave = New-Object Windows.Forms.Button
$btnSave.SetBounds(16, 736, 210, 34); $btnSave.Text = "Enregistrer les réglages"
$btnReload = New-Object Windows.Forms.Button
$btnReload.SetBounds(236, 736, 220, 34); $btnReload.Text = "Recharger depuis les fichiers"
Style-Button $btnSave $true; Style-Button $btnReload $false
$spacer = New-Object Windows.Forms.Label
$spacer.SetBounds(16, 778, 100, 10)
$pnlAdv.Controls.AddRange(@($chkShow, $btnSave, $btnReload, $spacer))
$secretBoxes = @($tbTurnPass, $tbCfTok, $tbTunTok, $tbGiphy)
$chkShow.Add_CheckedChanged({ foreach ($b in $secretBoxes) { $b.UseSystemPasswordChar = (-not $chkShow.Checked) } })

# Panneau 2 : progression
$pnlRun = New-Object Windows.Forms.Panel
$pnlRun.SetBounds(0, 0, 600, 232); $pnlRun.Visible = $false; $pnlRun.BackColor = $colBack
$hdrRun = New-Header "WebRTC Call" "Démarrage en cours - ne ferme pas cette fenêtre (sauf pour arrêter)."
$bar = New-Object Windows.Forms.ProgressBar
$bar.SetBounds(18, 76, 564, 20); $bar.Minimum = 0; $bar.Maximum = 100; $bar.Style = "Continuous"
$pct = New-Object Windows.Forms.Label
$pct.SetBounds(18, 100, 564, 18); $pct.Text = "0 %"; $pct.ForeColor = $colAccent; $pct.Font = $bold
$status = New-Object Windows.Forms.Label
$status.SetBounds(18, 122, 564, 38); $status.Text = "Démarrage..."
$turnInfo = New-Object Windows.Forms.Label
$turnInfo.SetBounds(18, 160, 564, 18); $turnInfo.ForeColor = $grey; $turnInfo.Font = $small; $turnInfo.Text = ""
$urlBox = New-Object Windows.Forms.TextBox
$urlBox.SetBounds(18, 188, 340, 26); $urlBox.ReadOnly = $true; $urlBox.Text = "(lien public en préparation...)"; $urlBox.BackColor = [Drawing.Color]::White
$copyBtn = New-Object Windows.Forms.Button
$copyBtn.SetBounds(366, 186, 70, 30); $copyBtn.Text = "Copier"
$hideBtn = New-Object Windows.Forms.Button
$hideBtn.SetBounds(442, 186, 76, 30); $hideBtn.Text = "Réduire"
$stopBtn = New-Object Windows.Forms.Button
$stopBtn.SetBounds(524, 186, 60, 30); $stopBtn.Text = "Arrêter"
Style-Button $copyBtn $true; Style-Button $hideBtn $false; Style-Button $stopBtn $false
$pnlRun.Controls.AddRange(@($hdrRun, $bar, $pct, $status, $turnInfo, $urlBox, $copyBtn, $hideBtn, $stopBtn))
$form.Controls.AddRange(@($pnlSetup, $pnlAdv, $pnlRun))

# ---- V35.48 : mise à jour depuis le dépôt de update.json, avant tout le reste, avec une petite barre.
# Pas de lien = rien ne s'affiche. Pas d'internet ou déjà à jour = le lancement continue.
function Update-App {
  try {
    $cfg = Join-Path $root "update.json"
    if (-not (Test-Path $cfg)) { return $false }
    if (-not ([string](Get-Content $cfg -Raw -Encoding UTF8 | ConvertFrom-Json).repo).Trim()) { return $false }
    $cmd = Get-Command "node.exe" -ErrorAction SilentlyContinue
    $nodeExe = if ($cmd) { $cmd.Source } else { Join-Path $env:ProgramFiles "nodejs\node.exe" }
    if (-not (Test-Path $nodeExe)) { return $false }

    # Même présentation que l'écran de démarrage du serveur.
    $win = New-Object Windows.Forms.Form
    $win.Text = "WebRTC Call - mise à jour"
    $win.StartPosition = "CenterScreen"
    $win.FormBorderStyle = "FixedSingle"
    $win.ControlBox = $false
    $win.Font = $form.Font
    $win.BackColor = $colBack
    $win.ClientSize = New-Object Drawing.Size(600, 170)
    $header = New-Header "WebRTC Call" "Mise à jour - ne ferme pas cette fenêtre."
    $upBar = New-Object Windows.Forms.ProgressBar
    $upBar.SetBounds(18, 76, 564, 20); $upBar.Style = "Continuous"
    $upPct = New-Object Windows.Forms.Label
    $upPct.SetBounds(18, 100, 564, 18); $upPct.Text = "0 %"; $upPct.ForeColor = $colAccent; $upPct.Font = $bold
    $label = New-Object Windows.Forms.Label
    $label.SetBounds(18, 122, 564, 38); $label.Text = "Recherche d'une mise à jour..."
    $win.Controls.AddRange(@($header, $upBar, $upPct, $label))

    $proc = $null
    try {
      $win.Show(); [Windows.Forms.Application]::DoEvents()
      $info = New-Object Diagnostics.ProcessStartInfo
      $info.FileName = $nodeExe
      $info.Arguments = "`"$(Join-Path $root 'update.js')`""
      $info.WorkingDirectory = $root
      $info.UseShellExecute = $false
      $info.CreateNoWindow = $true
      $info.RedirectStandardOutput = $true
      $info.StandardOutputEncoding = [Text.Encoding]::UTF8
      $proc = [Diagnostics.Process]::Start($info)
      while ($true) {
        $read = $proc.StandardOutput.ReadLineAsync()
        while (-not $read.IsCompleted) { [Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 30 }
        $line = $read.Result
        if ($null -eq $line) { break }
        $part = $line.Split("|")
        if ($part[0] -eq "P") { $upBar.Value = [int]$part[1]; $upPct.Text = "$($part[1]) %"; $label.Text = $part[2] }
        elseif ($part[0] -eq "E") { Log $part[1] }
      }
      $proc.WaitForExit()
      return ($proc.ExitCode -eq 10)
    } finally {
      $win.Close(); $win.Dispose()
    }
  } catch {
    Log "Mise à jour ignorée : $_"
    return $false
  }
}
if (-not $Updated -and (Update-App)) {
  # Des fichiers ont changé (peut-être ce lanceur) : on repart avec la nouvelle version.
  Log "Mise à jour installée : relance du lanceur."
  $again = "-NoProfile -ExecutionPolicy Bypass -STA -WindowStyle Hidden -File `"$PSCommandPath`" -Updated"
  foreach ($name in $PSBoundParameters.Keys) { if ($PSBoundParameters[$name]) { $again += " -$name" } }
  Start-Process -FilePath "powershell.exe" -ArgumentList $again -WindowStyle Hidden
  exit
}


$copyBtn.Add_Click({ if ($urlBox.Text -like "https://*") { [Windows.Forms.Clipboard]::SetText($urlBox.Text); $status.Text = "Lien public copié." } })
$stopBtn.Add_Click({ $form.Close() })
$btnQuit.Add_Click({ $form.Close() })

# ---- Icône près de l'horloge : le site continue de tourner quand la fenêtre est cachée ----
$tray = New-Object Windows.Forms.NotifyIcon
$tray.Icon = [Drawing.SystemIcons]::Application
$tray.Text = "WebRTC Call : en marche"
$trayMenu = New-Object Windows.Forms.ContextMenuStrip
$miShow = $trayMenu.Items.Add("Afficher la fenêtre");     $miShow.Add_Click({ Show-Window })
$miOpen = $trayMenu.Items.Add("Ouvrir le site");           $miOpen.Add_Click({ if ($urlBox.Text -like "https://*") { Start-Process "$($urlBox.Text)/?$(Get-SiteQuery)" } else { Start-Process "$local/?$(Get-SiteQuery)" } })
$miCopy = $trayMenu.Items.Add("Copier le lien public");   $miCopy.Add_Click({ if ($urlBox.Text -like "https://*") { [Windows.Forms.Clipboard]::SetText($urlBox.Text) } })
[void]$trayMenu.Items.Add("-")
$miStop = $trayMenu.Items.Add("Arrêter et quitter");       $miStop.Add_Click({ $form.Close() })
$tray.ContextMenuStrip = $trayMenu
$tray.Add_DoubleClick({ Show-Window })
function Show-Window {
  $tray.Visible = $false
  $form.Show(); $form.WindowState = [Windows.Forms.FormWindowState]::Normal; $form.Activate()
}
function Hide-ToTray {
  $tray.Visible = $true
  $form.Hide()
  try { $tray.ShowBalloonTip(4000, "WebRTC Call", "Le site tourne toujours. Clic droit sur cette icône pour l'arrêter.", [Windows.Forms.ToolTipIcon]::Info) } catch { }
}
$hideBtn.Add_Click({ Hide-ToTray })

function Convert-HotkeyToKey([string]$combo) {
  $parts = @($combo -split '\+')
  if ($parts.Count -lt 2) { return $null }
  $main = $parts[$parts.Count - 1]
  $mods = 0
  for ($i = 0; $i -lt $parts.Count - 1; $i++) {
    switch ($parts[$i]) {
      "Ctrl"  { $mods = $mods -bor 2 }
      "Alt"   { $mods = $mods -bor 1 }
      "Shift" { $mods = $mods -bor 4 }
      "Meta"  { $mods = $mods -bor 8 }
      default { return $null }
    }
  }
  if ($mods -eq 0) { return $null }
  $vk = 0
  if ($main -match '^[A-Z]$') { $vk = [int][char]$main }
  elseif ($main -match '^[0-9]$') { $vk = 0x30 + [int]$main }
  elseif ($main -match '^F([1-9]|1[0-9]|2[0-4])$') { $vk = 0x70 + ([int]$Matches[1] - 1) }
  elseif ($main -match '^(Numpad|Num)([0-9])$') { $vk = 0x60 + [int]$Matches[2] }
  else {
    $keys = @{
      ArrowUp = 0x26; ArrowDown = 0x28; ArrowLeft = 0x25; ArrowRight = 0x27
      Space = 0x20; Enter = 0x0D; Backspace = 0x08; Delete = 0x2E; Insert = 0x2D
      Home = 0x24; End = 0x23; PageUp = 0x21; PageDown = 0x22
      NumpadAdd = 0x6B; NumpadSubtract = 0x6D; NumpadMultiply = 0x6A; NumpadDivide = 0x6F
      NumpadDecimal = 0x6E; NumpadEnter = 0x0D
      Backquote = 0xC0; Minus = 0xBD; Equal = 0xBB; BracketLeft = 0xDB; BracketRight = 0xDD
      Backslash = 0xDC; IntlBackslash = 0xE2; Semicolon = 0xBA; Quote = 0xDE
      Comma = 0xBC; Period = 0xBE; Slash = 0xBF
    }
    if ($keys.ContainsKey($main)) { $vk = [int]$keys[$main] }
  }
  if ($vk -le 0) { return $null }
  # 0x4000 = MOD_NOREPEAT : une seule action tant que la touche reste enfoncée.
  return @{ Modifiers = ($mods -bor 0x4000); Key = $vk }
}
function Update-GlobalHotkeys {
  if (-not $script:hotkeyWindow -or -not $script:hotkeyLocal) { return }
  try {
    $response = Invoke-RestMethod -Uri "$($script:hotkeyLocal)/api/global-shortcuts" -Headers @{ "X-WRTC-Launcher" = "1" } -TimeoutSec 3
    $combos = @($response.combos | Where-Object { $_ })
  } catch { return }
  $signature = ($combos -join "|")
  if ($signature -eq $script:hotkeySignature) { return }
  foreach ($id in @($script:hotkeyMap.Keys)) {
    try { [void][WrtcHotkeyWindow]::UnregisterHotKey($script:hotkeyWindow.Handle, [int]$id) } catch { }
  }
  $script:hotkeyMap = @{}
  $nextId = 0xB000
  foreach ($combo in $combos) {
    $parsed = Convert-HotkeyToKey $combo
    if (-not $parsed) { continue }
    if ([WrtcHotkeyWindow]::RegisterHotKey($script:hotkeyWindow.Handle, $nextId, [uint32]$parsed.Modifiers, [uint32]$parsed.Key)) {
      $script:hotkeyMap[$nextId] = $combo
      $nextId++
    } else {
      Log "Raccourci global impossible (déjà pris par Windows) : $combo"
    }
  }
  $script:hotkeySignature = $signature
  Log ("Raccourcis globaux actifs : {0}" -f $(if ($script:hotkeyMap.Count) { ($script:hotkeyMap.Values -join ", ") } else { "aucun" }))
}
function Send-GlobalHotkey([string]$combo) {
  if (-not $script:hotkeyLocal) { return }
  try {
    $body = @{ combo = $combo } | ConvertTo-Json -Compress
    Invoke-RestMethod -Uri "$($script:hotkeyLocal)/api/global-shortcut" -Method Post -Headers @{ "X-WRTC" = "1" } -ContentType "text/plain" -Body $body -TimeoutSec 3 | Out-Null
  } catch { Log "Envoi du raccourci global impossible : $_" }
}
function Process-GlobalHotkeys {
  if (-not $script:hotkeyWindow) { return }
  while (($hit = [WrtcHotkeyWindow]::Take()) -ge 0) {
    $combo = $script:hotkeyMap[$hit]
    if ($combo) { Send-GlobalHotkey $combo }
  }
  if (((Get-Date) - $script:hotkeyPoll).TotalSeconds -lt 5) { return }
  $script:hotkeyPoll = Get-Date
  Update-GlobalHotkeys
}
# V35.40 : détection automatique des jeux, sans liste à remplir. Un jeu = un programme avec une fenêtre, rangé
# dans un dossier de bibliothèque de jeux ou lancé par un launcher connu.
$script:gameSeen = @{}
$script:gamePoll = [DateTime]::MinValue
$script:gameSent = [DateTime]::MinValue
$script:gameName = ""
$script:pcKey = ""
function Get-PcKey {
  if ($script:pcKey) { return $script:pcKey }
  $file = Join-Path $root "pc-key.json"
  try { $script:pcKey = [string](Get-Content $file -Raw -ErrorAction Stop | ConvertFrom-Json).key } catch { }
  if ($script:pcKey -notmatch '^[a-f0-9]{32}$') {
    $script:pcKey = [Guid]::NewGuid().ToString("N")
    try { [IO.File]::WriteAllText($file, "{`"key`":`"$($script:pcKey)`"}") } catch { }
  }
  return $script:pcKey
}
function Get-GameName([string]$process, [string]$path, [string]$parent, [string]$title) {
  if ($process -match '^(steam|steamwebhelper|LeagueClient|LeagueClientUx.*|RiotClient.*|EpicGamesLauncher|EpicWebHelper|upc|UbisoftConnect|EADesktop|Battle\.net|GalaxyClient|wallpaper32|wallpaper64|vrmonitor|explorer)$') { return "" }
  if ($process -match 'crash|helper|webview|anticheat|redist|setup|updater|unins') { return "" }
  if ($path -match '\\steamapps\\common\\([^\\]+)\\') { return $Matches[1] }
  if ($path -match '\\(Riot Games|Epic Games|Ubisoft Game Launcher\\games|GOG Galaxy\\Games|GOG Games|EA Games|Origin Games|XboxGames)\\([^\\]+)\\') {
    if ($Matches[2] -ne "Launcher" -and $Matches[2] -ne "Riot Client") { return $Matches[2] }
    return ""
  }
  # Jeux protégés (chemin illisible) et jeux rangés ailleurs mais ouverts par un launcher.
  $known = ($process -match '^(VALORANT-Win64-Shipping|League of Legends)$')
  if ($known -or $parent -match '^(steam|EpicGamesLauncher|Battle\.net|upc|EADesktop|GalaxyClient|RiotClientServices)(\.exe)?$') {
    if ($title) { return $title }
    return $process
  }
  return ""
}
function Find-Game {
  $alive = @{}
  $found = ""
  foreach ($p in @(Get-Process | Where-Object { $_.MainWindowHandle -ne 0 })) {
    $alive[$p.Id] = $true
    if (-not $script:gameSeen.ContainsKey($p.Id)) {
      $path = ""; $parent = ""
      try { $path = [string]$p.Path } catch { }
      try {
        $ci = Get-CimInstance Win32_Process -Filter "ProcessId=$($p.Id)" -ErrorAction Stop
        $parent = [string](Get-Process -Id $ci.ParentProcessId -ErrorAction Stop).ProcessName
      } catch { }
      $script:gameSeen[$p.Id] = Get-GameName $p.ProcessName $path $parent ([string]$p.MainWindowTitle)
    }
    if (-not $found -and $script:gameSeen[$p.Id]) { $found = $script:gameSeen[$p.Id] }
  }
  foreach ($id in @($script:gameSeen.Keys)) { if (-not $alive.ContainsKey($id)) { $script:gameSeen.Remove($id) } }
  return $found
}
function Update-GameState {
  if (-not $script:hotkeyLocal -or ((Get-Date) - $script:gamePoll).TotalSeconds -lt 4) { return }
  $script:gamePoll = Get-Date
  try {
    $game = [string](Find-Game)
    # Envoi à chaque changement, et toutes les 15 s (serveur relancé, page ouverte après le jeu).
    if ($game -eq $script:gameName -and ((Get-Date) - $script:gameSent).TotalSeconds -lt 15) { return }
    $json = @{ key = (Get-PcKey); game = $game } | ConvertTo-Json -Compress
    Invoke-RestMethod -Uri "$($script:hotkeyLocal)/api/game-state" -Method Post -Headers @{ "X-WRTC" = "1" } -ContentType "text/plain; charset=utf-8" -Body ([Text.Encoding]::UTF8.GetBytes($json)) -TimeoutSec 3 | Out-Null
    if ($game -ne $script:gameName) { Log $(if ($game) { "Jeu détecté : $game" } else { "Jeu fermé." }) }
    $script:gameName = $game; $script:gameSent = Get-Date
  } catch { }
}
function Get-SiteQuery { "pc=$(Get-PcKey)$(if ($chkScene.Checked) { '&scene=1' })" }
function Pump([int]$ms) {
  $end = (Get-Date).AddMilliseconds($ms)
  while ((Get-Date) -lt $end -and -not $script:closing) { [Windows.Forms.Application]::DoEvents(); Process-GlobalHotkeys; Update-GameState; Start-Sleep -Milliseconds 40 }
  [Windows.Forms.Application]::DoEvents(); Process-GlobalHotkeys
}
function Progress([int]$v, [string]$text) {
  if ($v -gt 100) { $v = 100 }; if ($v -lt 0) { $v = 0 }
  if ($v -lt $bar.Value) { $v = $bar.Value } # la barre ne recule jamais
  $bar.Value = $v; $pct.Text = "$v %"
  if ($text) { $status.Text = $text; Log $text }
  [Windows.Forms.Application]::DoEvents()
}
# Appelée une fois le site lancé : si « arrière-plan » est coché, la fenêtre se cache (le serveur et le tunnel restent actifs).
function Invoke-AutoClose {
  if ($script:closing -or -not $chkBg.Checked) { return }
  $status.Text = "Site lancé : cette fenêtre se cache dans 3 s (le site reste actif)."
  Pump 3000
  if ($script:closing) { return }
  Log "Fenêtre cachée après lancement (le site reste actif, icône près de l'horloge)."
  Hide-ToTray
}
function Stop-All {
  if ($script:hotkeyWindow) {
    foreach ($id in @($script:hotkeyMap.Keys)) {
      try { [void][WrtcHotkeyWindow]::UnregisterHotKey($script:hotkeyWindow.Handle, [int]$id) } catch { }
    }
    $script:hotkeyMap = @{}
    try { $script:hotkeyWindow.DestroyHandle() } catch { }
    $script:hotkeyWindow = $null
  }
  foreach ($p in @($script:tunnelProc, $(if ($script:startedServer) { $script:serverProc } else { $null }))) {
    if ($p -and -not $p.HasExited) { try { & taskkill /PID $p.Id /T /F | Out-Null } catch { } }
  }
}
$form.Add_FormClosing({ $script:closing = $true; Stop-All })
function Fail($msg) {
  $script:failed = $true
  Log "ERREUR : $msg"
  [Windows.Forms.MessageBox]::Show($form, $msg, "WebRTC Call", "OK", "Error") | Out-Null
  $form.Close()
}
function Http-Ok([string]$url, [int]$timeoutSec = 4) {
  try { $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec $timeoutSec; return ($r.StatusCode -eq 200) } catch { return $false }
}
function Read-Shared([string]$path) {
  try {
    $fs = [IO.File]::Open($path, "Open", "Read", "ReadWrite")
    try { $sr = New-Object IO.StreamReader($fs); return $sr.ReadToEnd() } finally { $fs.Dispose() }
  } catch { return "" }
}
function Find-Exe([string]$name, [string[]]$extra) {
  $c = Get-Command $name -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($c) { return $c.Source }
  foreach ($e in $extra) { if ($e -and (Test-Path $e)) { return $e } }
  return $null
}
function Stop-PortOwner([int]$p) {
  try {
    $conns = Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction Stop
    foreach ($c in $conns) {
      try {
        $proc = Get-Process -Id $c.OwningProcess -ErrorAction Stop
        if ($proc.ProcessName -eq "node") { Stop-Process -Id $proc.Id -Force; Log "Ancien serveur arrêté (PID $($proc.Id))." }
        else { Log "Le port $p est utilisé par $($proc.ProcessName) : non arrêté." }
      } catch { Log "Arrêt impossible : $_" }
    }
  } catch { Log "Recherche du serveur sur le port $p impossible : $_" }
}

# ---- Chargement / enregistrement des réglages (avec message visible pendant l'opération) ----
function Set-Busy([bool]$busy, [string]$text) {
  $pnlAdv.Enabled = (-not $busy); $btnGo.Enabled = (-not $busy); $btnAdv.Enabled = (-not $busy)
  $loadInfo.Text = $text
  if ($busy) { $loadInfo.ForeColor = [Drawing.Color]::FromArgb(190, 110, 0); $advStatus.ForeColor = [Drawing.Color]::FromArgb(190, 110, 0); $advStatus.Text = $text }
  else { $loadInfo.ForeColor = [Drawing.Color]::FromArgb(20, 120, 50); $advStatus.ForeColor = [Drawing.Color]::FromArgb(20, 120, 50) }
  [Windows.Forms.Application]::DoEvents()
}
function Refresh-Availability {
  $hasFixed = $false
  $tj = Read-Json "tunnel.json"
  if ($tj -and (Prop $tj "cloudflaredToken") -and ((Prop $tj "publicUrl") -like "https://*")) { $hasFixed = $true }
  $hasTurn = ((Test-Path (Join-Path $root "turn.json")) -or (Test-Path (Join-Path $root "cloudflare-turn.json")) -or [bool]$env:CF_TURN_KEY_ID -or [bool]$env:TURN_SERVERS)
  $rbFixed.Enabled = $hasFixed
  $rbFixed.Text = if ($hasFixed) { "Utiliser mon lien public fixe" } else { "Utiliser mon lien public fixe (remplis les deux champs puis Enregistrer)" }
  if (-not $hasFixed) { $rbFixed.Checked = $false }
  $chkTurn.Enabled = $hasTurn
  $chkTurn.Text = if ($hasTurn) { "Avec TURN (relais forcé pour les amis bloqués par leur réseau)" } else { "Avec TURN (indisponible : aucun TURN configuré dans Options avancées)" }
  if (-not $hasTurn) { $chkTurn.Checked = $false }
}
function Load-Settings {
  Set-Busy $true "Chargement des réglages en cours... (patiente, inutile de relancer)"
  Pump 250
  $found = @(); $absent = @()
  $port2 = (Load-Prefs).port
  $tbPort.Text = "$port2"
  $script:turnRest = @()
  $tbTurnUrls.Text = ""; $tbTurnUser.Text = ""; $tbTurnPass.Text = ""
  $t = Read-Json "turn.json"
  if ($null -ne $t) {
    $arr = @($t | ForEach-Object { $_ })
    if ($arr.Count -gt 0) {
      $first = $arr[0]
      $tbTurnUrls.Text = (@($first.urls) -join "`r`n")
      $tbTurnUser.Text = Prop $first "username"
      $tbTurnPass.Text = Prop $first "credential"
      $script:turnRest = @($arr | Select-Object -Skip 1)
    }
    $found += "turn.json"
  } else { $absent += "turn.json" }
  $c = Read-Json "cloudflare-turn.json"
  if ($c) { $tbCfKey.Text = Prop $c "keyId"; $tbCfTok.Text = Prop $c "apiToken"; $found += "cloudflare-turn.json" } else { $tbCfKey.Text = ""; $tbCfTok.Text = ""; $absent += "cloudflare-turn.json" }
  $tu = Read-Json "tunnel.json"
  if ($tu) { $tbTunTok.Text = Prop $tu "cloudflaredToken"; $tbTunUrl.Text = Prop $tu "publicUrl"; $found += "tunnel.json" } else { $tbTunTok.Text = ""; $tbTunUrl.Text = ""; $absent += "tunnel.json" }
  $g = Read-Json "giphy.json"
  if ($g) { $tbGiphy.Text = Prop $g "apiKey"; $found += "giphy.json" } else { $tbGiphy.Text = ""; $absent += "giphy.json" }
  $b = Read-Json "overlay-server.json"
  if ($b) { $tbBridge.Text = Prop $b "server"; $found += "overlay-server.json" } else { $tbBridge.Text = ""; $absent += "overlay-server.json" }
  Refresh-Availability
  $msg = "Réglages chargés. Trouvés : " + $(if ($found.Count) { $found -join ", " } else { "aucun" }) + ". Absents : " + $(if ($absent.Count) { $absent -join ", " } else { "aucun" }) + "."
  Set-Busy $false $msg
  Log $msg
}
function Save-Settings {
  Set-Busy $true "Enregistrement des réglages en cours... (patiente)"
  Pump 250
  $saved = @(); $errs = @()
  try {
    $urls = @($tbTurnUrls.Lines | ForEach-Object { $_.Trim() } | Where-Object { $_ })
    if ($urls.Count -gt 0) {
      $entry = [ordered]@{ urls = $urls; username = $tbTurnUser.Text.Trim(); credential = $tbTurnPass.Text.Trim() }
      Write-Json "turn.json" @(@($entry) + @($script:turnRest)); $saved += "turn.json"
    } elseif (@($script:turnRest).Count -gt 0) { Write-Json "turn.json" @($script:turnRest); $saved += "turn.json" }
    else { Remove-Setting "turn.json" }
    if ($tbCfKey.Text.Trim() -and $tbCfTok.Text.Trim()) { Write-Json "cloudflare-turn.json" ([ordered]@{ keyId = $tbCfKey.Text.Trim(); apiToken = $tbCfTok.Text.Trim() }); $saved += "cloudflare-turn.json" } else { Remove-Setting "cloudflare-turn.json" }
    if ($tbTunTok.Text.Trim() -and $tbTunUrl.Text.Trim()) { Write-Json "tunnel.json" ([ordered]@{ cloudflaredToken = $tbTunTok.Text.Trim(); publicUrl = $tbTunUrl.Text.Trim().TrimEnd('/') }); $saved += "tunnel.json" } else { Remove-Setting "tunnel.json" }
    if ($tbGiphy.Text.Trim()) { Write-Json "giphy.json" ([ordered]@{ apiKey = $tbGiphy.Text.Trim() }); $saved += "giphy.json" } else { Remove-Setting "giphy.json" }
    if ($tbBridge.Text.Trim()) { Write-Json "overlay-server.json" ([ordered]@{ server = $tbBridge.Text.Trim().TrimEnd('/') }); $saved += "overlay-server.json" } else { Remove-Setting "overlay-server.json" }
  } catch { $errs += "$_"; Log "Enregistrement : $_" }
  Refresh-Availability
  if ($errs.Count) { Set-Busy $false ("Erreur d'enregistrement : " + ($errs -join " ; ")) }
  else { Set-Busy $false ("Réglages enregistrés (" + $(if ($saved.Count) { $saved -join ", " } else { "rien à écrire" }) + "). Pris en compte au prochain démarrage du serveur.") }
}
function Save-Prefs {
  $mode = if ($rbLocal.Checked) { "local" } elseif ($rbFixed.Checked) { "fixed" } else { "temp" }
  $pv = 3000; if ($tbPort.Text.Trim() -as [int]) { $pv = [int]$tbPort.Text.Trim() }
  try { Write-Json "launcher-prefs.json" ([ordered]@{ tunnel = $mode; turn = [bool]$chkTurn.Checked; background = [bool]$chkBg.Checked; browser = [bool]$chkBrowser.Checked; port = $pv; scene = [bool]$chkScene.Checked }) } catch { Log "Préférences non enregistrées : $_" }
}
$script:advOpen = $false
$btnAdv.Add_Click({
  $script:advOpen = (-not $script:advOpen)
  $pnlAdv.Visible = $script:advOpen
  $form.ClientSize = New-Object Drawing.Size(600, $(if ($script:advOpen) { 700 } else { 400 }))
  $wa = [Windows.Forms.Screen]::FromControl($form).WorkingArea
  if ($form.Bottom -gt $wa.Bottom) { $form.Top = [Math]::Max($wa.Top, $wa.Bottom - $form.Height) }
  $btnAdv.Text = if ($script:advOpen) { "Options avancées  ^" } else { "Options avancées  v" }
})
$btnSave.Add_Click({ Save-Settings })
$btnReload.Add_Click({ Load-Settings })
$btnGo.Add_Click({
  $pv = 0
  if (-not ([int]::TryParse($tbPort.Text.Trim(), [ref]$pv)) -or $pv -lt 1 -or $pv -gt 65535) {
    [Windows.Forms.MessageBox]::Show($form, "Le port doit être un nombre entre 1 et 65535 (Options avancées).", "WebRTC Call", "OK", "Warning") | Out-Null
    return
  }
  $script:go = $true
})

# ---- Session 28 : surveillance du lien public (erreurs Cloudflare 1033 / 1016) ----
# 1033 = le tunnel n'est plus connecté (processus cloudflared arrêté, veille du PC, coupure réseau) : le lien est mort.
# On le détecte (processus arrêté OU 3 vérifications ratées d'affilée), on recrée le tunnel, on copie le NOUVEAU lien.
function Start-TunnelProcess([string]$cfExe, [string]$tok, [string]$fixedUrl) {
  if ($script:tunnelProc -and -not $script:tunnelProc.HasExited) { try { & taskkill /PID $script:tunnelProc.Id /T /F | Out-Null } catch { } }
  $tlog = Join-Path $root "tunnel.log"; $tlog2 = Join-Path $root "tunnel-error.log"
  Remove-Item $tlog, $tlog2 -ErrorAction SilentlyContinue
  $args2 = if ($tok) { "tunnel --no-autoupdate run --token $tok" } else { "tunnel --url $local --no-autoupdate" }
  $script:tunnelProc = Start-Process -FilePath $cfExe -ArgumentList $args2 -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardOutput $tlog -RedirectStandardError $tlog2
  $t0 = Get-Date; $url = ""
  while (-not $script:closing -and -not $url) {
    Pump 500
    $text = (Read-Shared $tlog) + (Read-Shared $tlog2)
    if ($tok) { if ($text -match "Registered tunnel connection") { $url = $fixedUrl } }
    elseif ($text -match "https://[a-z0-9-]+\.trycloudflare\.com") { $url = $Matches[0] }
    if ($script:tunnelProc.HasExited) { break }
    if (((Get-Date) - $t0).TotalSeconds -gt 90) { break }
  }
  return $url
}
function Wait-PublicReady([string]$url) {
  $h = ([Uri]$url).Host
  $t1 = Get-Date; $known = $false; $dohFails = 0
  while (-not $script:closing -and -not $known -and $dohFails -lt 3 -and ((Get-Date) - $t1).TotalSeconds -lt 120) {
    Pump 3000
    try { $r = Invoke-RestMethod -Uri "https://1.1.1.1/dns-query?name=$h&type=A" -Headers @{ Accept = "application/dns-json" } -TimeoutSec 6; if ($r.Answer) { $known = $true } } catch { $dohFails++ }
  }
  try { & ipconfig /flushdns | Out-Null } catch { }
  $good = 0
  while (-not $script:closing -and $good -lt 3 -and ((Get-Date) - $t1).TotalSeconds -lt 240) {
    if (Http-Ok "$url/api/version?ts=$([DateTime]::Now.Ticks)" 8) { $good++; Pump 2000 } else { $good = 0; Pump 3000 }
  }
  return ($good -ge 3)
}

# ================= Démarrage =================
$form.Show()
Pump 100
try {
  Log "Démarrage du lanceur unique. Dossier : $root"
  if (-not (Test-Path (Join-Path $root "server.js"))) { Fail "server.js est introuvable dans :`n$root"; return }

  # Choix : réglages mémorisés, puis options de la ligne de commande par-dessus
  Load-Settings
  $prefs = Load-Prefs
  switch ($prefs.tunnel) { "local" { $rbLocal.Checked = $true } "fixed" { $rbTemp.Checked = $true; $rbFixed.Checked = $rbFixed.Enabled } default { $rbTemp.Checked = $true; $rbFixed.Checked = ($rbFixed.Enabled -and -not $prefs.tunnel) } }
  $chkTurn.Checked = ($prefs.turn -and $chkTurn.Enabled)
  $chkBg.Checked = [bool]$prefs.background
  $chkBrowser.Checked = [bool]$prefs.browser
  $chkScene.Checked = [bool]$prefs.scene
  if ($NoTunnel) { $rbLocal.Checked = $true }
  if ($Temporary) { $rbTemp.Checked = $true; $rbFixed.Checked = $false }
  if ($Turn -and $chkTurn.Enabled) { $chkTurn.Checked = $true }
  if ($Background) { $chkBg.Checked = $true }
  if ($NoBrowser) { $chkBrowser.Checked = $false }
  if ($Auto) { $script:go = $true }
  while (-not $script:go -and -not $script:closing) { Pump 100 }
  if ($script:closing) { return }

  # Passage à l'écran de progression
  Save-Prefs
  $useTurn = [bool]$chkTurn.Checked
  $wantBrowser = [bool]$chkBrowser.Checked
  $noTunnelEff = [bool]$rbLocal.Checked
  $temporaryEff = ([bool]$rbTemp.Checked -and -not $rbFixed.Checked)
  $port = [int]$tbPort.Text.Trim()
  $local = "http://localhost:$port"
  $pnlSetup.Visible = $false; $pnlAdv.Visible = $false; $pnlRun.Visible = $true
  $form.ClientSize = New-Object Drawing.Size(600, 232)
  $form.Text = "WebRTC Call - démarrage"
  $turnInfo.Text = if ($useTurn) { "TURN : demandé (vérification après le démarrage du serveur)" } else { "TURN : non demandé (connexion directe d'abord)" }
  Log ("Lancement : tunnel={0} turn={1} arriere-plan={2} port={3}" -f $(if ($noTunnelEff) { "local" } elseif ($temporaryEff) { "temporaire" } else { "fixe" }), $useTurn, [bool]$chkBg.Checked, $port)

  # 1. Node.js
  Progress 3 "Vérification de Node.js..."
  $node = Find-Exe "node.exe" @("$env:ProgramFiles\nodejs\node.exe", "${env:ProgramFiles(x86)}\nodejs\node.exe", "$env:LOCALAPPDATA\Programs\nodejs\node.exe")
  if (-not $node) { Fail "Node.js est introuvable.`n`nInstalle Node.js LTS depuis https://nodejs.org puis relance."; return }
  Progress 12 "Node.js trouvé."

  # 2. Dépendances
  $npmFlag = Join-Path $root "data\npm-a-refaire"
  if ((-not (Test-Path (Join-Path $root "node_modules"))) -or (Test-Path $npmFlag)) {
    Progress 14 "Installation des dépendances (1-2 min)..."
    $npm = Start-Process -FilePath "cmd.exe" -ArgumentList "/c npm install --omit=dev" -WorkingDirectory $root -WindowStyle Hidden -PassThru
    $i = 0
    while (-not $npm.HasExited -and -not $script:closing) { Pump 500; $i++; Progress (14 + [Math]::Min(15, [int]($i / 6))) "" }
    if ($npm.ExitCode -ne 0) { Fail "Échec de npm install. Voir launcher.log."; return }
    Remove-Item $npmFlag -ErrorAction SilentlyContinue
  }
  Progress 30 "Dépendances prêtes."

  # 3. Serveur (le réglage TURN choisi est transmis au serveur par USE_TURN)
  Progress 32 "Démarrage du serveur..."
  $env:SCENE_MODE = $(if ($chkScene.Checked) { "1" } else { "0" })
  $env:PORT = "$port"
  if ($useTurn) { $env:USE_TURN = "1" } else { Remove-Item Env:USE_TURN -ErrorAction SilentlyContinue }
  $reuse = $false
  if (Http-Ok "$local/api/version" 2) {
    $why = ""
    try {
      $ver = Invoke-RestMethod -Uri "$local/api/version" -TimeoutSec 3
      if ($ver.directory -and (([string]$ver.directory).TrimEnd('\').ToLower() -ne $root.TrimEnd('\').ToLower())) { $why = "Il sert un AUTRE dossier : $($ver.directory)" }
      elseif ($null -ne $ver.sceneAllowed -and ([bool]$ver.sceneAllowed -ne [bool]$chkScene.Checked)) { $why = "Il tourne avec un autre réglage du mode scène (fond vert)." }
    } catch { }
    if ($Updated) { $why = "Il tourne encore avec l'ancienne version (une mise à jour vient d'être installée)." }
    if (-not $why) {
      try {
        $ice = Invoke-RestMethod -Uri "$local/ice-config" -TimeoutSec 5
        $srvRelay = ($ice.iceTransportPolicy -eq "relay")
        if ($useTurn -and -not $srvRelay) { $why = "Il tourne SANS relais TURN alors que tu as demandé le TURN." }
        if ((-not $useTurn) -and $srvRelay) { $why = "Il tourne AVEC le relais TURN forcé alors que tu ne l'as pas demandé." }
      } catch { }
    }
    if ($why) {
      $ans = [Windows.Forms.MessageBox]::Show($form, "Un serveur WebRTC tourne déjà sur le port $port.`n$why`n`nLe redémarrer avec les réglages choisis ?", "WebRTC Call", "YesNo", "Question")
      if ($ans -eq "Yes") { Progress 33 "Arrêt de l'ancien serveur..."; Stop-PortOwner $port; Pump 1500 } else { $reuse = $true }
    } else { $reuse = $true }
  }
  if ($reuse) {
    Log "Un serveur répond déjà sur le port $port : réutilisé."
  } else {
    if (Http-Ok "$local/api/version" 2) { Fail "Le port $port est toujours occupé par un autre programme. Ferme-le ou change le port dans Options avancées."; return }
    $script:serverProc = Start-Process -FilePath $node -ArgumentList "`"$(Join-Path $root 'server.js')`"" -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $root "server.log") -RedirectStandardError (Join-Path $root "server-error.log")
    $script:startedServer = $true
    $ok = $false
    for ($i = 0; $i -lt 120 -and -not $script:closing; $i++) {
      Pump 500
      Progress (32 + [Math]::Min(22, [int]($i / 4))) ""
      if ($script:serverProc.HasExited) { break }
      if (Http-Ok "$local/api/version" 2) { $ok = $true; break }
    }
    if (-not $ok) { Fail "Le serveur n'a pas répondu sur $local.`nVoir server.log et launcher.log."; return }
  }
  Progress 56 "Serveur prêt."

  # 3a. Raccourcis globaux : enregistrés auprès de Windows dès que le serveur répond. La page publie la liste
  # de ses combinaisons ; le lanceur la relit toutes les 5 s (changement de raccourci, nouvelle page ouverte).
  $script:hotkeyLocal = $local
  if (-not $script:hotkeyWindow) { $script:hotkeyWindow = New-Object WrtcHotkeyWindow }
  $script:hotkeySignature = ""
  Update-GlobalHotkeys

  # 3b. Contrôle du TURN réellement chargé par le serveur (on l'affiche : plus de doute sur ce qui est actif)
  if ($useTurn) {
    Progress 57 "Chargement du TURN en cours... (peut prendre quelques secondes)"
    $nTurn = 0; $relay = $false; $readOk = $false
    try {
      $ice = Invoke-RestMethod -Uri "$local/ice-config" -TimeoutSec 12
      foreach ($s in @($ice.iceServers)) { foreach ($u in @($s.urls)) { if ([string]$u -match "^turns?:") { $nTurn++ } } }
      $relay = ($ice.iceTransportPolicy -eq "relay"); $readOk = $true
    } catch { Log "Lecture /ice-config : $_" }
    if (-not $readOk) { $turnInfo.Text = "TURN : état illisible (/ice-config ne répond pas)." }
    elseif ($nTurn -eq 0) { $turnInfo.Text = "ATTENTION : TURN demandé mais aucune adresse TURN valide chargée (voir server.log). Connexion directe." }
    else { $turnInfo.Text = "TURN chargé : $nTurn adresse(s)" + $(if ($relay) { ", relais forcé (repli direct automatique si injoignable)." } else { "." }) }
    Log $turnInfo.Text
  }
  Progress 60 "Serveur prêt."

  # 4. Tunnel
  $publicUrl = ""
  $cf = $null
  $token = $null; $fixed = $null
  if ((-not $temporaryEff) -and (-not $noTunnelEff)) {
    $cfg = Read-Json "tunnel.json"
    if ($cfg -and (Prop $cfg "cloudflaredToken") -and ((Prop $cfg "publicUrl") -like "https://*")) { $token = (Prop $cfg "cloudflaredToken").Trim(); $fixed = (Prop $cfg "publicUrl").Trim().TrimEnd('/') }
  }
  if (-not $noTunnelEff) {
    $cf = Find-Exe "cloudflared.exe" @("${env:ProgramFiles(x86)}\cloudflared\cloudflared.exe", "$env:ProgramFiles\cloudflared\cloudflared.exe", "$env:LOCALAPPDATA\cloudflared\cloudflared.exe", "$env:USERPROFILE\cloudflared\cloudflared.exe")
  }
  if ($noTunnelEff -or -not $cf) {
    $urlBox.Text = "(pas de tunnel - partage local seulement)"
    Progress 100 $(if ($noTunnelEff) { "OPÉRATIONNEL en local seulement." } else { "cloudflared introuvable : OPÉRATIONNEL en local seulement." })
    $form.Text = "WebRTC Call - Opérationnel"
    if ($wantBrowser) { Start-Process "$local/?$(Get-SiteQuery)" }
    Invoke-AutoClose
  } else {
    Progress 62 "Ouverture du tunnel Cloudflare..."
    $tlog = Join-Path $root "tunnel.log"; $tlog2 = Join-Path $root "tunnel-error.log"
    Remove-Item $tlog, $tlog2 -ErrorAction SilentlyContinue
    $cfArgs = if ($token) { "tunnel --no-autoupdate run --token $token" } else { "tunnel --url $local --no-autoupdate" }
    $script:tunnelProc = Start-Process -FilePath $cf -ArgumentList $cfArgs -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardOutput $tlog -RedirectStandardError $tlog2
    $t0 = Get-Date
    while (-not $script:closing -and -not $publicUrl) {
      Pump 500
      $elapsed = ((Get-Date) - $t0).TotalSeconds
      Progress (62 + [Math]::Min(16, [int]($elapsed / 2))) ""
      $text = (Read-Shared $tlog) + (Read-Shared $tlog2)
      if ($token) { if ($text -match "Registered tunnel connection") { $publicUrl = $fixed } }
      elseif ($text -match "https://[a-z0-9-]+\.trycloudflare\.com") { $publicUrl = $Matches[0] }
      if ($script:tunnelProc.HasExited) { break }
      if ($elapsed -gt 90) { break }
    }
    if (-not $publicUrl) {
      $urlBox.Text = "(tunnel non démarré)"
      Progress 100 "Tunnel non démarré : OPÉRATIONNEL en local seulement."
      if ($wantBrowser) { Start-Process "$local/?$(Get-SiteQuery)" }
      Invoke-AutoClose
    } else {
      $urlBox.Text = $publicUrl
      Log "Lien public : $publicUrl"
      $hostName = ([Uri]$publicUrl).Host
      # 5. Attente RÉELLE que le lien public réponde (le navigateur ne s'ouvre qu'ensuite). Pas de limite : on patiente.
      Progress 80 "Lien public créé - propagation du DNS (ça peut prendre 30 s à 2 min)..."
      $t1 = Get-Date
      $known = $false; $dohFails = 0
      while (-not $script:closing -and -not $known -and $dohFails -lt 3 -and ((Get-Date) - $t1).TotalSeconds -lt 120) {
        Pump 3000
        $el = [int]((Get-Date) - $t1).TotalSeconds
        Progress (80 + [Math]::Min(8, [int]($el / 8))) "Propagation du DNS... ($el s)"
        try {
          $r = Invoke-RestMethod -Uri "https://1.1.1.1/dns-query?name=$hostName&type=A" -Headers @{ Accept = "application/dns-json" } -TimeoutSec 6
          if ($r.Answer) { $known = $true }
        } catch { $dohFails++ }
      }
      try { & ipconfig /flushdns | Out-Null } catch { }
      $good = 0
      while (-not $script:closing -and $good -lt 3) {
        $el = [int]((Get-Date) - $t1).TotalSeconds
        Progress (88 + [Math]::Min(10, [int](($el - 10) / 12))) "Vérification de l'accès au lien public... ($el s)"
        if (Http-Ok "$publicUrl/api/version?ts=$([DateTime]::Now.Ticks)" 8) { $good++; Pump 2000 } else { $good = 0; Pump 3000 }
      }
      if (-not $script:closing) {
        Progress 99 "Lien public stable - ouverture dans quelques secondes..."
        Pump 5000 # marge : le navigateur a son propre cache DNS
        Progress 100 "OPÉRATIONNEL - le lien public répond."
        $form.Text = "WebRTC Call - Opérationnel"
        try { [Media.SystemSounds]::Asterisk.Play() } catch { }
        if ($wantBrowser) { Start-Process "$local/ouverture.html?to=$([Uri]::EscapeDataString($publicUrl))&$(Get-SiteQuery)" }
        Invoke-AutoClose
      }
    }
  }
  # Reste ouvert : fermer la fenêtre arrête tout. Tant qu'un tunnel existe, on surveille le lien public.
  $fails = 0; $lastCheck = Get-Date
  while (-not $script:closing) {
    Pump 300
    if (-not $publicUrl -or -not $cf -or -not $script:tunnelProc) { continue }
    if (((Get-Date) - $lastCheck).TotalSeconds -lt 20) { continue }
    $lastCheck = Get-Date
    $dead = $script:tunnelProc.HasExited
    if (-not $dead) { if (Http-Ok "$publicUrl/api/version?ts=$([DateTime]::Now.Ticks)" 8) { $fails = 0 } else { $fails++ } }
    if (-not ($dead -or $fails -ge 3)) { continue }
    try {
      Log "Lien public coupé (processus arrêté : $dead, vérifications ratées : $fails) : recréation du tunnel."
      $form.Text = "WebRTC Call - lien coupé, recréation..."
      $status.Text = "Le lien public ne répond plus (erreur Cloudflare 1033). Recréation du tunnel..."
      $newUrl = Start-TunnelProcess $cf $token $fixed
      if ($newUrl -and -not $script:closing) {
        $status.Text = "Nouveau lien créé - vérification de l'accès..."
        [void](Wait-PublicReady $newUrl)
        $publicUrl = $newUrl; $urlBox.Text = $newUrl; $fails = 0
        Log "Nouveau lien public : $newUrl"
        try { [Windows.Forms.Clipboard]::SetText($newUrl) } catch { }
        $status.Text = "NOUVEAU LIEN (copié) : renvoie-le à ton ami, l'ancien ne marche plus."
        $form.Text = "WebRTC Call - NOUVEAU LIEN"
        try { [Media.SystemSounds]::Exclamation.Play() } catch { }
        if ($wantBrowser) { Start-Process "$local/ouverture.html?to=$([Uri]::EscapeDataString($newUrl))&$(Get-SiteQuery)" }
        Show-Window
      } else {
        $status.Text = "Recréation du tunnel impossible : nouvelle tentative dans 20 s..."
      }
    } catch { Log "Recréation du tunnel : $_" }
  }
} catch {
  Log "ERREUR : $_"
  if (-not $script:closing) { Fail "$_" }
} finally {
  Stop-All
  try { $tray.Visible = $false; $tray.Dispose() } catch { }
}
if ($script:failed) { exit 1 }
