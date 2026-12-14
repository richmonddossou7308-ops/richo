Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$root = Split-Path -Parent $PSScriptRoot
$target = Join-Path $root ".env.local"

$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$bytes = New-Object byte[] 32
$rng.GetBytes($bytes)
$authSecret = [Convert]::ToBase64String($bytes)

$form = New-Object System.Windows.Forms.Form
$form.Text = "Richo — configuration"
$form.FormBorderStyle = "FixedDialog"
$form.MaximizeBox = $false
$form.MinimizeBox = $false
$form.StartPosition = "CenterScreen"
$form.TopMost = $true
$form.ClientSize = New-Object System.Drawing.Size(520, 430)
$form.Font = New-Object System.Drawing.Font("Segoe UI", 10)
$form.BackColor = [System.Drawing.Color]::White

$note = New-Object System.Windows.Forms.Label
$note.Text = "La cle reste sur cet ordinateur, dans .env.local. Elle n'est pas envoyee dans le chat."
$note.Location = New-Object System.Drawing.Point(24, 16)
$note.Size = New-Object System.Drawing.Size(472, 40)
$form.Controls.Add($note)

function Add-Label([string]$text, [int]$y) {
  $label = New-Object System.Windows.Forms.Label
  $label.Text = $text
  $label.Location = New-Object System.Drawing.Point(24, $y)
  $label.AutoSize = $true
  $form.Controls.Add($label)
}

function Add-Box([int]$y, [bool]$secret, [string]$value) {
  $box = New-Object System.Windows.Forms.TextBox
  $box.Location = New-Object System.Drawing.Point(24, $y)
  $box.Size = New-Object System.Drawing.Size(472, 28)
  $box.Text = $value
  if ($secret) { $box.UseSystemPasswordChar = $true }
  $form.Controls.Add($box)
  return $box
}

Add-Label "Cle API Xingchi" 64
$script:keyBox = Add-Box 88 $true ""
Add-Label "URL de base" 128
$script:urlBox = Add-Box 152 $false "https://api.xingchiapi.com/v1"
Add-Label "Modele" 192
$script:modelBox = Add-Box 216 $false "gpt-6.1-sol"
Add-Label "Secret de session (genere, modifiable)" 256
$script:secretBox = Add-Box 280 $false $authSecret

$save = New-Object System.Windows.Forms.Button
$save.Text = "Enregistrer"
$save.Location = New-Object System.Drawing.Point(24, 340)
$save.Size = New-Object System.Drawing.Size(220, 40)
$save.BackColor = [System.Drawing.Color]::FromArgb(83, 70, 230)
$save.ForeColor = [System.Drawing.Color]::White
$save.FlatStyle = "Flat"

$cancel = New-Object System.Windows.Forms.Button
$cancel.Text = "Annuler"
$cancel.Location = New-Object System.Drawing.Point(260, 340)
$cancel.Size = New-Object System.Drawing.Size(140, 40)

$saved = $false
$save.Add_Click({
  if ([string]::IsNullOrWhiteSpace($script:keyBox.Text)) {
    [System.Windows.Forms.MessageBox]::Show("Indiquez la cle Xingchi.", "Richo")
    return
  }
  $lines = @(
    "XINGCHI_API_KEY=$($script:keyBox.Text.Trim())",
    "XINGCHI_BASE_URL=$($script:urlBox.Text.Trim())",
    "XINGCHI_MODEL=$($script:modelBox.Text.Trim())",
    "XINGCHI_ACTOR_AUTHORIZATION=",
    "AUTH_SECRET=$($script:secretBox.Text.Trim())",
    "NEXTAUTH_URL=http://localhost:3000",
    "DATABASE_URL="
  )
  [System.IO.File]::WriteAllLines($target, $lines)
  $script:saved = $true
  $form.Close()
})
$cancel.Add_Click({ $form.Close() })
$form.Controls.Add($save)
$form.Controls.Add($cancel)
$form.AcceptButton = $save
$form.CancelButton = $cancel

[void]$form.ShowDialog()
if ($script:saved) { Write-Output "ENREGISTRE" } else { Write-Output "ANNULE" }
